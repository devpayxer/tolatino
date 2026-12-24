-- 0611 · 24 dic · Una consulta del banco (warning) que se cerró sin contracargo se guardaba como disputa perdida. Hacia adelante ya no; esto deja corregir las de antes
--   (lib/disputas › revisarConsultas: lee su estado en Stripe, una vez por disputa).
--   · checked_at: ya se le preguntó al banco. inquiry_closed_at: era una consulta; solo entonces una «perdida» pasa a «ganada», una vez y sin vuelta.
--   · refunds_por_fuera: la devolución fallida que se dio por pagada por el banco vuelve a quedar sin resolver.
-- Idempotente y compatible con la app anterior: solo agrega.
-- compatible: la app anterior nunca pasa una disputa cerrada a otro estado ni quita la marca del banco, así que las dos funciones le responden igual; el check solo admite un valor más.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table disputes add column if not exists checked_at timestamptz;
alter table disputes add column if not exists inquiry_closed_at timestamptz;
create index if not exists disputes_por_revisar_idx on disputes (id) where status = 'lost' and checked_at is null;
alter table sim_disputes drop constraint if exists sim_disputes_status_check;
alter table sim_disputes add constraint sim_disputes_status_check check (status in ('needs_response', 'under_review', 'won', 'lost', 'warning_closed')) not valid;
create or replace function disputes_terminal() returns trigger language plpgsql as $$
begin
  if old.status = 'lost' and new.status = 'won' and old.inquiry_closed_at is null and new.inquiry_closed_at is not null then return new; end if;
  if old.status in ('won', 'lost', 'accepted') and new.status is distinct from old.status then
    raise exception 'disputa_terminal: una disputa cerrada (%) no cambia de estado', old.status;
  end if;
  return new;
end $$;
create or replace function refunds_por_fuera() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.outside_at := null; new.outside_by := null; new.outside_note := null; new.chargeback_at := null; new.chargeback_dispute_id := null;
    -- La devolución de otra vez de una que ya se pagó por fuera: refunds_otra_vez ya tomó la fallida for update; aquí se relee (lo confirmado).
    if new.retry_of is not null and exists (select 1 from refunds f where f.id = new.retry_of and f.outside_at is not null) then
      raise exception 'por_fuera: esa devolución ya se pagó por fuera; no se devuelve otra vez';
    end if;
    if new.retry_of is not null and exists (select 1 from refunds f where f.id = new.retry_of and f.chargeback_at is not null) then
      raise exception 'por_banco: el banco ya se la devolvió a la persona (disputa); no se devuelve otra vez';
    end if;
    return new;
  end if;
  -- (3) Lo del banco: una vez, la pone la base (trigger de disputes) y nunca cambia; con ella, ni por fuera ni deja de estar fallida.
  if old.chargeback_at is not null then
    -- 0611 · La disputa era una consulta que el banco cerró sin quitar dinero: la persona no lo tiene y la devolución vuelve a estar fallida y sin resolver. Solo se quita la marca del banco.
    if new.chargeback_at is null and new.chargeback_dispute_id is null and new.status = 'failed' and (new.manual_at, new.outside_at, new.outside_by) is not distinct from (old.manual_at, old.outside_at, old.outside_by)
       and exists (select 1 from disputes d where d.id = old.chargeback_dispute_id and d.status = 'won' and d.inquiry_closed_at is not null) then return new; end if;
    if (new.chargeback_at, new.chargeback_dispute_id) is distinct from (old.chargeback_at, old.chargeback_dispute_id) then raise exception 'por_banco: lo del banco no cambia'; end if;
    if new.status <> 'failed' or new.manual_at is not null or new.outside_at is not null or new.outside_by is not null then raise exception 'por_banco: el banco ya se la devolvió; se queda así'; end if;
    return new;
  end if;
  if new.chargeback_dispute_id is not null or new.chargeback_at is not null then
    if new.chargeback_dispute_id is null or old.status <> 'failed' or new.status <> 'failed' or old.manual_at is not null or old.outside_at is not null or new.outside_by is not null
       or exists (select 1 from refunds x where x.retry_of = old.id)
       or not exists (select 1 from disputes d where d.id = new.chargeback_dispute_id and d.payment_id = old.payment_id and d.status in ('lost', 'accepted'))
       or (select coalesce(sum(x.amount_cents), 0) from refunds x where x.payment_id = old.payment_id and x.chargeback_at is not null and x.id <> old.id) + old.amount_cents
          > (select coalesce(sum(d.amount_cents), 0) from disputes d where d.payment_id = old.payment_id and d.status in ('lost', 'accepted')) then
      raise exception 'por_banco: solo la última fallida sin resolver de ese cobro, y sin pasar de lo que suman sus disputas perdidas o aceptadas';
    end if;
    new.chargeback_at := now();
    return new;
  end if;
  if old.outside_at is not null then
    if (new.outside_at, new.outside_by, new.outside_note) is distinct from (old.outside_at, old.outside_by, old.outside_note) then raise exception 'por_fuera: lo de por fuera no cambia'; end if;
    if new.status <> 'failed' or new.manual_at is not null then raise exception 'por_fuera: una devuelta por fuera se queda así'; end if;
    return new;
  end if;
  if new.outside_at is not null or new.outside_by is not null or new.outside_note is not null then
    if old.status <> 'failed' or new.status <> 'failed' or old.manual_at is not null or new.manual_at is not null then
      raise exception 'por_fuera: solo una devolución que Stripe dio por fallida (y sin resolver a mano)';
    end if;
    if new.outside_by is null or new.outside_note is null then raise exception 'por_fuera: con quién y con nota'; end if;
    if exists (select 1 from refunds x where x.retry_of = old.id) then raise exception 'por_fuera: ya se devolvió otra vez desde su alerta; se resuelve la última'; end if;
    if not exists (select 1 from ticket_refund_lines l where l.refund_id = coalesce(old.lines_of, old.id)) then raise exception 'por_fuera: solo devoluciones de boletos'; end if;
    -- (Revisión de Fable de d46aac2, M1) Con una disputa ABIERTA en ese cobro, no: si se pierde, el banco ya le devuelve a la persona (le llegaría dos veces).
    -- Como refunds_otra_vez (0209). Con la disputa perdida o aceptada sí (lo que el banco no cubrió).
    if exists (select 1 from disputes d where d.payment_id = old.payment_id and d.status in ('needs_response', 'under_review')) then
      raise exception 'por_fuera: el cobro tiene una disputa abierta con el banco; se espera a que se cierre';
    end if;
    new.outside_at := now();
  end if;
  return new;
end $$;
commit;
