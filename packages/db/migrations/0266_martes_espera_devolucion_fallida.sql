-- 0266 · El martes del organizador espera a que se resuelva una devolución de boletos que falló, y «Devuelta por fuera» (2 dic; LAUNCH «Dinero por clase: lo
-- que queda después de 9t8», (j), revisión de Fable de d20d5a8). Idempotente; solo expande; nada se borra (estados).
--
-- (1) Una devolución de boletos que Stripe dio por fallida y nadie resolvió (ni «Devolver otra vez» —0209— ni «Devuelta por fuera») NO deja pagarle al
--     organizador el martes de esa fecha. Caso: fecha cancelada, devolución total, Stripe la da por fallida antes del martes → se pagaba el neto entero de
--     un evento que no ocurrió. evt_liq_fallidas(fecha) las cuenta (la cadena de «otra vez»: solo la última sin resolver cuenta); un trigger nuevo en
--     event_settlements no deja pasar a 'paying' con alguna; lib/evt-liquidacion › liquidar la retiene con su motivo (hold_kind 'devolucion', sale sola
--     al resolverse). La regla de 0110 (event_settlements_antes) no se toca.
-- (2) «Devuelta por fuera»: el equipo le pagó a la persona por otro medio. La fallida se queda 'failed' (su historia) y anota cuándo, quién y por qué
--     (outside_at/_by/_note: una vez, nunca cambian; la base pone la hora). Solo la última de la cadena (sin devolución de otra vez), solo de boletos y
--     nunca después: una que se pagó por fuera ya no se devuelve otra vez (y al revés), con el mismo candado que «otra vez» (refunds_otra_vez toma la fila
--     de la fallida for update; este trigger corre después, alfabético, y relee). evt_liq_calc la cuenta como devuelta (y su comisión cedida), así que el
--     organizador la debe igual que si se hubiera devuelto otra vez (evt_liq_deuda / revertirDeudas).
-- (3) (Revisión de Fable de 4481db6) La que el banco ya le devolvió a la persona: una disputa PERDIDA o ACEPTADA sobre ese cobro, por al menos lo que falló,
--     la resuelve sin marca falsa de «por fuera»: chargeback_dispute_id/chargeback_at (la base las pone en el trigger de disputes, una vez, con su AuditEntry de sistema;
--     nunca cambian). evt_liq_calc ya cuenta la disputa perdida (lo del organizador no cambia). No se devuelve otra vez ni se marca por fuera después.
--     (Revisión de Fable de 35dc2bf) Por SUMA y en los dos órdenes: refunds_al_banco(cobro) resuelve las fallidas sin resolver de ese cobro, de la más
--     vieja a la más nueva, mientras lo ya resuelto por el banco en ese cobro más la fila no pase de lo que suman sus disputas perdidas o aceptadas; corre al
--     cerrarse una disputa Y al pasar una devolución a 'failed' (la disputa pudo cerrarse antes). Con el candado del cobro. Una disputa cerrada (ganada,
--     perdida o aceptada) ya no cambia de estado en la base (disputes_terminal; antes solo lo cuidaba lib/disputas).
-- (4) evt_devolucion_alerta_dias (Configuración › Eventos, 14): una retención 'devolucion' de más de esos días sale en el Inicio del Super Admin y en la alerta.
-- compatible: columnas nuevas que admiten null (outside_*, chargeback_*), un trigger nuevo en disputes que solo escribe esas columnas y la auditoría, una clave de
-- configuración nueva (la app anterior no las escribe; el trigger nuevo solo las mira), funciones nuevas, evt_liq_calc con la misma
-- firma y el check de hold_kind solo se ensancha (la app anterior nunca escribe 'devolucion'); el trigger de 'paying' solo frena un pago que con la app
-- anterior también debía esperar (la anterior lo reintenta en el barrido siguiente y no cambia nada).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (2) Devuelta por fuera ──
alter table refunds add column if not exists outside_at timestamptz;
alter table refunds add column if not exists outside_by uuid;
alter table refunds add column if not exists outside_note text;
alter table refunds drop constraint if exists refunds_outside_by_fkey;
alter table refunds add constraint refunds_outside_by_fkey foreign key (outside_by) references users (id) not valid;
alter table refunds drop constraint if exists refunds_outside_note_check;
alter table refunds add constraint refunds_outside_note_check check (outside_note is null or char_length(outside_note) between 4 and 300) not valid;
alter table refunds add column if not exists chargeback_at timestamptz;
alter table refunds add column if not exists chargeback_dispute_id bigint;
alter table refunds drop constraint if exists refunds_chargeback_dispute_id_fkey;
alter table refunds add constraint refunds_chargeback_dispute_id_fkey foreign key (chargeback_dispute_id) references disputes (id) not valid;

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
drop trigger if exists refunds_por_fuera on refunds;
create trigger refunds_por_fuera before insert or update on refunds for each row execute function refunds_por_fuera();

-- ── (1) Las fallidas sin resolver de una fecha, y el martes que las espera ──
-- LA regla de «fallida de boletos sin resolver» (una sola: la usan el martes, la alerta —sin «Resuelta» a secas— y la pantalla).
create or replace function evt_liq_fallida_abierta(rid bigint) returns boolean language sql stable as $$
  select exists (select 1 from refunds r
                  where r.id = rid and r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null
                    and not exists (select 1 from refunds y where y.retry_of = r.id)
                    and exists (select 1 from ticket_refund_lines l where l.refund_id = coalesce(r.lines_of, r.id)))
$$;

create or replace function evt_liq_fallidas(fid bigint) returns integer language sql stable as $$
  select count(*)::int
    from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null join refunds r on r.payment_id = p.id
   where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and r.status = 'failed' and evt_liq_fallida_abierta(r.id)
$$;

-- (3) La disputa perdida o aceptada: el banco ya le devolvió a la persona. refunds_al_banco(cobro): con el candado del cobro, las fallidas de boletos sin
--     resolver de ese cobro, de la más vieja a la más nueva, MIENTRAS lo ya resuelto por el banco en ese cobro + la fila no pase de lo que suman sus
--     disputas perdidas o aceptadas; cada una con su AuditEntry de sistema (insert-only). Corre al cerrarse la disputa y al pasar una devolución a 'failed'.
create or replace function refunds_al_banco(pid bigint) returns integer language plpgsql as $$
declare tope int; usado int; did bigint; dst text; ciudad text; r record; n int := 0;
begin
  if pid is null then return 0; end if;
  select p.city_id into ciudad from payments p where p.id = pid for update;
  select coalesce(sum(d.amount_cents), 0)::int into tope from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted');
  if tope = 0 then return 0; end if;
  select d.id, d.status into did, dst from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted') order by d.closed_at desc nulls last, d.id desc limit 1;
  select coalesce(sum(x.amount_cents), 0)::int into usado from refunds x where x.payment_id = pid and x.chargeback_at is not null;
  for r in select x.id, x.amount_cents from refunds x where x.payment_id = pid and x.status = 'failed' and evt_liq_fallida_abierta(x.id) order by x.created_at, x.id loop
    exit when usado + r.amount_cents > tope;
    -- (Revisión de Fable de d46aac2, M2) Si alguien la resolvió mientras esperaba su fila (por fuera, a mano), se salta: el cierre de la disputa no se cae.
    update refunds set chargeback_dispute_id = did where id = r.id and outside_at is null and manual_at is null and chargeback_at is null;
    continue when not found;
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
    values ('system', null, 'dinero.devolucion.devuelta_por_el_banco', 'refund', r.id::text, ciudad,
            jsonb_build_object('disputa', did, 'monto_cents', r.amount_cents, 'estado', 'devuelta por el banco (disputa ' || case when dst = 'lost' then 'perdida' else 'aceptada' end || ')'),
            'El banco ya le devolvió el dinero a la persona por una disputa sobre ese cobro.');
    usado := usado + r.amount_cents; n := n + 1;
  end loop;
  return n;
end $$;

create or replace function disputes_devuelve_fallidas() returns trigger language plpgsql as $$
begin
  if new.payment_id is null or new.status not in ('lost', 'accepted') or (tg_op = 'UPDATE' and old.status in ('lost', 'accepted')) then return new; end if;
  perform refunds_al_banco(new.payment_id);
  return new;
end $$;
drop trigger if exists disputes_devuelve_fallidas on disputes;
create trigger disputes_devuelve_fallidas after insert or update of status on disputes for each row execute function disputes_devuelve_fallidas();

-- La devolución que pasa a 'failed' DESPUÉS de que la disputa se cerró: la misma regla.
create or replace function refunds_fallida_al_banco() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from 'failed' then perform refunds_al_banco(new.payment_id); end if;
  return new;
end $$;
drop trigger if exists refunds_fallida_al_banco on refunds;
create trigger refunds_fallida_al_banco after insert or update of status on refunds for each row when (new.status = 'failed') execute function refunds_fallida_al_banco();

-- Una disputa cerrada (ganada, perdida o aceptada) no cambia de estado.
create or replace function disputes_terminal() returns trigger language plpgsql as $$
begin
  if old.status in ('won', 'lost', 'accepted') and new.status is distinct from old.status then
    raise exception 'disputa_terminal: una disputa cerrada (%) no cambia de estado', old.status;
  end if;
  return new;
end $$;
drop trigger if exists disputes_terminal on disputes;
create trigger disputes_terminal before update of status on disputes for each row execute function disputes_terminal();

create or replace function event_settlements_fallidas() returns trigger language plpgsql as $$
begin
  if new.status = 'paying' and old.status is distinct from 'paying' and evt_liq_fallidas(new.event_date_id) > 0 then
    raise exception 'evt_liq_fallida: una devolución de boletos de esta fecha falló y nadie la resolvió (devolver otra vez o devuelta por fuera)';
  end if;
  return new;
end $$;
drop trigger if exists event_settlements_fallidas on event_settlements;
create trigger event_settlements_fallidas before update on event_settlements for each row execute function event_settlements_fallidas();

alter table event_settlements drop constraint if exists event_settlements_hold_kind_check;
alter table event_settlements add constraint event_settlements_hold_kind_check check (hold_kind in ('disputa', 'nuevo', 'admin', 'cuenta', 'devolucion')) not valid;

-- ── El libro del organizador: la devuelta por fuera cuenta como devuelta (y la comisión cedida en sus boletos). Lo demás, igual que 0209. ──
create or replace function evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)
language sql stable as $$
  with p as (
    select p.id, p.amount_cents as amt, p.fee_cents as fc, p.status, o.id as op
      from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid
  ), x as (
    select p.amt, p.fc,
           coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and (r.status in ('pending', 'done') or (r.status = 'failed' and r.outside_at is not null))), 0) as dev,
           coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status in ('pending', 'done')), 0)
           + coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status = 'failed'
                        and (r.outside_at is not null
                             or exists (select 1 from refunds y where y.lines_of = r.id and (y.status in ('pending', 'done') or (y.status = 'failed' and y.outside_at is not null))))), 0) as waived,
           coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')), 0) as lost
      from p where p.status in ('captured', 'partially_refunded', 'refunded')
  ), y as (
    select amt, dev, least(lost, greatest(0, amt - dev)) as lost2,
           case when lost > 0 then 0 else least(greatest(0, fc - waived), greatest(0, amt - dev)) end as fee2
      from x
  )
  select coalesce(sum(amt), 0)::int, coalesce(sum(fee2), 0)::int, coalesce(sum(dev), 0)::int, coalesce(sum(lost2), 0)::int,
         coalesce(sum(greatest(0, amt - dev - lost2 - fee2)), 0)::int,
         (select count(*)::int from disputes d join p on p.id = d.payment_id where d.status in ('needs_response', 'under_review')),
         (select count(*)::int from refunds r join p on p.id = r.payment_id where r.status = 'pending'),
         (select count(*)::int from p where p.status = 'held'),
         (select count(*)::int from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id
           where t.event_date_id = fid and t.kind = 'paid' and t.status in ('valid', 'used') and (d.status = 'cancelled' or e.status = 'cancelled'))
    from y
$$;

-- (4) Configuración › Eventos: a partir de cuántos días una retención 'devolucion' sale en el Inicio del Super Admin y en su alerta.
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('evt_devolucion_alerta_dias', 1, 90, 14, '{"es":"días","en":"days"}', 'eventos', '{"es":"Avisar de un pago retenido por una devolución desde","en":"Flag a payout held by a refund after"}',
    '{"es":"Si el pago de una fecha lleva estos días retenido porque una devolución de boletos falló y nadie la resolvió, sale en el Inicio del Super Admin y en su alerta del dinero.","en":"If a date''s payout has been held this many days because a ticket refund failed and nobody resolved it, it shows on the Super Admin Home and on its money alert."}', true, null, null, 103)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

commit;
