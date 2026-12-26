-- Seguridad · S-123 · Boletos de una fecha que ya no se hace, con el cobro en disputa: lo que dio el banco y lo que devuelve To'Latino suman lo que se debe, una sola vez.
--   (1) refunds_banco_libre(cobro): lo que el banco devolvió de ese cobro y todavía no cubrió ninguna devolución fallida; cobro_tras_banco(cobro): lo que falta de él.
--   (2) refunds_otra_vez (la de 0822): además, el resto de una fallida que el banco cubrió en parte, solo por el sistema y con la llave de la disputa (evtdsp-<disputa>-parte).
--   (3) refunds_al_banco (la de 0471): cuenta con (1).
--       Y si entre el banco y lo ya devuelto la persona lo tiene todo, la fallida que siga abierta se cierra sola: no se puede volver a pagar y no retiene la liquidación para siempre.
--   (4) refunds_por_fuera (la de 0611): una fallida que el banco cubrió en parte no se marca pagada por fuera por más de lo que falta. De cancelación o cambio de fecha lo decide la primera de su cadena; de las
--       demás, si a la orden no le queda ningún boleto (lo que falta se devuelve desde el caso).
-- compatible: la app anterior no escribe evtdsp-…-parte; (3) da lo mismo si no hay restos; (4) solo rechaza el caso en que se pagaría de más.
-- Vuelta atrás: volver a crear refunds_otra_vez() como en 0822, refunds_al_banco(bigint) como en 0471 y refunds_por_fuera() como en 0611, y después drop function refunds_banco_libre(bigint), cobro_tras_banco(bigint), cobro_sin_boletos(bigint).
begin;

create or replace function refunds_banco_libre(pid bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted')), 0)
                   - coalesce((select sum(x.amount_cents) from refunds x where x.payment_id = pid and x.chargeback_at is not null), 0)
                   - coalesce((select sum(f.amount_cents - y.amount_cents) from refunds y join refunds f on f.id = y.retry_of where y.payment_id = pid and y.amount_cents < f.amount_cents), 0))::int
$$;
-- Lo que le falta a la persona de un cobro después de lo devuelto, de lo que dio el banco y del cargo de lo que canceló ella (ese no se le debe, tampoco si esa devolución falló).
create or replace function cobro_tras_banco(pid bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, p.amount_cents - cobro_devuelto(p.id) - coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')), 0)
                   - coalesce((select sum(l.fee_kept_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id where r.payment_id = p.id), 0))::int from payments p where p.id = pid
$$;
-- La orden de ese cobro no tiene ningún boleto que valga (ni usado): lo que falte de él es todo de la persona.
create or replace function cobro_sin_boletos(pid bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from payments p join tickets t on t.operation_id = p.operation_id and t.kind = 'paid' and t.status in ('valid', 'used') where p.id = pid)
$$;
revoke execute on function refunds_banco_libre(bigint), cobro_tras_banco(bigint), cobro_sin_boletos(bigint) from public;
do $$ begin if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function refunds_banco_libre(bigint), cobro_tras_banco(bigint), cobro_sin_boletos(bigint) to tolatino_app; end if; end $$;

create or replace function refunds_otra_vez() returns trigger language plpgsql as $$
declare f refunds;
begin
  if tg_op = 'INSERT' then
    new.lines_of := null;
    if new.retry_of is null then return new; end if;
    -- Con candado: «Resolver a mano» sobre la misma fila espera a que esto termine (o esto espera y ve su manual_at). Orden de candados de toda devolución
    -- nueva: el cobro (anotarDevolucionPago y refunds_tope) y DESPUÉS la fallida; «Resolver a mano» toma solo la fila de la devolución, nunca el cobro.
    select * into f from refunds where id = new.retry_of for update;
    if not found then raise exception 'otra_vez: esa devolución no existe'; end if;
    if f.status <> 'failed' or f.manual_at is not null then raise exception 'otra_vez: solo una devolución que Stripe dio por fallida (y sin resolver a mano)'; end if;
    -- Seguridad · S-123 · El resto de una cuyo cobro el banco devolvió EN PARTE: solo el sistema, con la llave de esa disputa ya cerrada, sin otra abierta, y nunca más que la fallida
    -- menos lo que dio el banco. Todo lo demás sigue igual: mismo monto, y con lo del banco de por medio no.
    if new.actor_id is null and new.initiated_by = 'policy' and new.idem_key ~ '^evtdsp-[0-9]{1,18}-parte$' and f.payment_id = new.payment_id
       and new.amount_cents > 0 and new.amount_cents <= f.amount_cents - refunds_banco_libre(new.payment_id)
       and exists (select 1 from ticket_refund_lines l where l.refund_id = coalesce(f.lines_of, f.id))
       and exists (select 1 from disputes d where d.id = split_part(new.idem_key, '-', 2)::bigint and d.payment_id = new.payment_id and d.status in ('won', 'lost', 'accepted'))
       and exists (select 1 from disputes d where d.payment_id = new.payment_id and d.status in ('lost', 'accepted'))
       and not exists (select 1 from disputes d where d.payment_id = new.payment_id and d.status in ('needs_response', 'under_review')) then
      new.lines_of := coalesce(f.lines_of, f.id);
      return new;
    end if;
    if f.payment_id <> new.payment_id or f.amount_cents <> new.amount_cents then raise exception 'otra_vez: del mismo cobro y por el mismo monto'; end if;
    -- Una persona del equipo, siempre; el sistema, solo la de una disputa ganada de ese mismo cobro, con la llave de esa disputa.
    if not (new.actor_id is null and new.initiated_by = 'policy' and new.idem_key ~ '^evtdsp-[0-9]{1,18}$'
            and exists (select 1 from disputes d where d.id = split_part(new.idem_key, '-', 2)::bigint and d.payment_id = new.payment_id and d.status = 'won')) then
      if new.initiated_by <> 'admin' or new.actor_id is null then raise exception 'otra_vez: la pide una persona del equipo'; end if;
    end if;
    new.lines_of := coalesce(f.lines_of, f.id);
    if not exists (select 1 from ticket_refund_lines l where l.refund_id = new.lines_of) then raise exception 'otra_vez: solo devoluciones de boletos'; end if;
    if exists (select 1 from disputes d where d.payment_id = new.payment_id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) then
      raise exception 'otra_vez: el cobro tiene una disputa con el banco';
    end if;
    return new;
  end if;
  if (new.retry_of, new.lines_of) is distinct from (old.retry_of, old.lines_of) then raise exception 'otra_vez: de cuál es no cambia'; end if;
  -- Una que ya se devolvió otra vez (en camino o hecha) no se resuelve a mano: sería pagar dos veces. (dinero_a_mano, 0199, ya no deja marcar a mano una
  -- fallida; esto lo dice aunque esa regla cambie.)
  if new.manual_at is not null and old.manual_at is null and exists (select 1 from refunds x where x.retry_of = old.id and x.status in ('pending', 'done')) then
    raise exception 'otra_vez_a_mano: ya se devolvió otra vez desde su alerta; no se resuelve a mano';
  end if;
  if old.status = 'failed' and new.status <> 'failed' and exists (select 1 from refunds x where x.retry_of = old.id) then
    raise exception 'otra_vez: ya se devolvió otra vez; la fallida sigue fallida';
  end if;
  return new;
end $$;

create or replace function refunds_al_banco(pid bigint) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare tope int; usado int; did bigint; dst text; ciudad text; r record; n int := 0;
begin
  perform acceso_exigir_pago(pid, 'refunds_al_banco');
  if pid is null then return 0; end if;
  select p.city_id into ciudad from payments p where p.id = pid for update;
  select coalesce(sum(d.amount_cents), 0)::int into tope from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted');
  if tope = 0 then return 0; end if;
  select d.id, d.status into did, dst from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted') order by d.closed_at desc nulls last, d.id desc limit 1;
  -- S-123 · Lo del banco que ya cubrió algo: fallidas enteras y la parte de una fallida cuyo resto devolvió To'Latino. Así el resto que falla no se da por pagado con ese mismo dinero.
  select coalesce(sum(x.amount_cents), 0)::int into usado from refunds x where x.payment_id = pid and x.chargeback_at is not null;
  usado := greatest(usado, tope - refunds_banco_libre(pid));
  for r in select x.id, x.amount_cents from refunds x where x.payment_id = pid and x.status = 'failed' and evt_liq_fallida_abierta(x.id) order by x.created_at, x.id loop
    exit when usado + r.amount_cents > tope;
    -- (Revisión de Fable de d46aac2, M2) Si alguien la resolvió mientras esperaba su fila (por fuera, a mano), se omite: el cierre de la disputa no se cae.
    update refunds set chargeback_dispute_id = did where id = r.id and outside_at is null and manual_at is null and chargeback_at is null;
    continue when not found;
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
    values ('system', null, 'dinero.devolucion.devuelta_por_el_banco', 'refund', r.id::text, ciudad,
            jsonb_build_object('disputa', did, 'monto_cents', r.amount_cents, 'estado', 'devuelta por el banco (disputa ' || case when dst = 'lost' then 'perdida' else 'aceptada' end || ')'),
            'El banco ya le devolvió el dinero a la persona por una disputa sobre ese cobro.');
    usado := usado + r.amount_cents; n := n + 1;
  end loop;
  -- S-123 · La persona ya lo tiene todo (el banco + lo devuelto, sin nada en camino ni otra disputa abierta): la fallida que siga abierta queda resuelta.
  if cobro_tras_banco(pid) = 0 and not exists (select 1 from refunds x where x.payment_id = pid and x.status = 'pending' and x.manual_at is null) and cobro_en_duda(pid) is null
     and not exists (select 1 from disputes d where d.payment_id = pid and d.status in ('needs_response', 'under_review')) then
    for r in select x.id, x.amount_cents from refunds x where x.payment_id = pid and x.status = 'failed' and evt_liq_fallida_abierta(x.id) order by x.id loop
      update refunds set chargeback_dispute_id = did where id = r.id and outside_at is null and manual_at is null and chargeback_at is null;
      if found then
        insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
        values ('system', null, 'dinero.devolucion.ya_la_tiene', 'refund', r.id::text, ciudad, jsonb_build_object('disputa', did, 'monto_cents', r.amount_cents, 'estado', 'cubierta por el banco y lo ya devuelto'),
                'Entre lo que dio el banco y lo que ya se le devolvió, la persona tiene todo el dinero de ese cobro.');
        n := n + 1;
      end if;
    end loop;
  end if;
  return n;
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
  -- S-123 · Además de lo que cabe en lo del banco (abajo): la última fallida de un cobro del que a la persona ya no le falta nada.
  if new.chargeback_dispute_id is not null and old.status = 'failed' and new.status = 'failed' and old.manual_at is null and new.manual_at is null and old.outside_at is null and new.outside_by is null
     and not exists (select 1 from refunds x where x.retry_of = old.id) and cobro_tras_banco(old.payment_id) = 0
     and not exists (select 1 from refunds x where x.payment_id = old.payment_id and x.status = 'pending' and x.manual_at is null) and cobro_en_duda(old.payment_id) is null
     and exists (select 1 from disputes d where d.id = new.chargeback_dispute_id and d.payment_id = old.payment_id and d.status in ('lost', 'accepted')) then
    new.chargeback_at := now();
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
    -- S-123 · El banco ya dio una parte: por fuera no se paga más de lo que falta. De cancelación o cambio de fecha lo manda solo el sistema; las demás, el equipo desde el caso.
    if (exists (select 1 from refunds h where h.id = coalesce(old.lines_of, old.id) and h.initiated_by in ('event_cancelled', 'event_moved')) or cobro_sin_boletos(old.payment_id))
       and old.amount_cents > cobro_tras_banco(old.payment_id)
       and exists (select 1 from disputes d where d.payment_id = old.payment_id and d.status in ('lost', 'accepted')) then
      raise exception 'por_fuera: el banco ya devolvió una parte; solo se devuelve lo que falta';
    end if;
    new.outside_at := now();
  end if;
  return new;
end $$;

revoke execute on function refunds_al_banco(bigint) from public;
do $$ begin if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function refunds_al_banco(bigint) to tolatino_app; end if; end $$;

select tolatino_privilegios();
commit;
