-- 0612 · Seguridad · S-95 (24 dic) · Cuánto queda por devolver de un cobro, en un solo lugar (lib/cobro-queda.ts es su puerta en la app).
--   · cobro_devuelto: lo que ya volvió o va de vuelta. cobro_queda: lo que falta. cobro_en_duda: null, 'camino' (se sabrá en minutos) o 'mano' (la mira el equipo): mientras no es null no se
--     fija ningún importe ni se manda nada solo. Corren como su dueño: la cuenta sale entera la pida quien la pida (quien llega a ver el cobro lo decide su consulta).
--   · operations_sobra (0587) las usa: en duda no congela la sobra; la deja esperando (details.sobraEspera) y la fija cita_sobra_fijar, con la misma cuenta, cuando se sepa.
-- compatible: la app anterior sigue leyendo surplus_cents; una sobra que espera es nula, como la de una cita sin sobra, y la fija el barrido de la nueva.
-- Vuelta atrás: volver a crear operations_sobra como en la 0587; las funciones pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cobro_devuelto(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select (greatest(coalesce(p.refunded_cents, 0), coalesce(sum(r.amount_cents) filter (where r.status = 'done'), 0)) + coalesce(sum(r.amount_cents) filter (where r.status = 'pending'), 0))::integer
    from payments p left join refunds r on r.payment_id = p.id where p.id = p_pago group by p.id
$$;
create or replace function cobro_queda(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, p.amount_cents - cobro_devuelto(p.id))::integer from payments p where p.id = p_pago
$$;
create or replace function cobro_en_duda(p_pago bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(r.manual_at is null) then 'camino' else 'mano' end
    from payments p cross join lateral (select p.refunded_cents - coalesce(sum(d.amount_cents), 0) as sin_cerrar from refunds d where d.payment_id = p.id and d.status = 'done') x
    join refunds r on r.payment_id = p.id and r.status = 'pending' and (r.sent_at is not null or r.manual_at is not null)
    -- la resuelta a mano la aclara una persona del equipo: devuelve lo que falte y marca su alerta «Resuelta». Con la alerta puesta, la duda dura hasta ahí (reabrirla vuelve a parar).
    left join lateral (select coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), 'abierta') as ult
                         from money_alerts a where r.manual_at is not null and a.kind = 'refund_stuck' and a.subject_id = 'mano:' || r.id) m on true
   where p.id = p_pago and p.refunded_cents < p.amount_cents
     and case when m.ult = 'resuelta' then false when m.ult is not null then true else r.amount_cents <= x.sin_cerrar end
  having count(*) > 0
$$;

-- Lo que puede devolver una persona del equipo: con una resuelta a mano, ella ya miró en Stripe si es la misma que Stripe enseña, y su tope cuenta el dinero una vez. Si no, cobro_queda.
create or replace function cobro_tope_equipo(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when cobro_en_duda(p.id) = 'mano' then greatest(0, p.amount_cents - greatest(p.refunded_cents, coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('done', 'pending')), 0)))
              else cobro_queda(p.id) end::integer from payments p where p.id = p_pago
$$;

-- Lo cobrado de más de una cita que se cierra con ese total, sin la parte de la rebaja acordada que todavía no salió. Nula mientras alguno de sus cobros esté en duda.
create or replace function cita_sobra(p_op bigint, p_total integer) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(cobro_en_duda(p.id) is not null) then null
              else greatest(0, greatest(0, coalesce(sum(cobro_queda(p.id)), 0) - p_total)
                     - (select coalesce(sum(case when h.agreed_state = 'agreed' then h.agreed_cents
                                                    else greatest(0, coalesce(h.agreed_due_cents, 0) - coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id
                                                           where q.operation_id = p_op and r.status <> 'failed' and split_part(r.idem_key, '-p', 1) = 'ayr-' || h.id), 0)) end), 0)
                          from help_requests h where h.operation_id = p_op and h.agreed_state in ('agreed', 'applied'))) end::integer
    from payments p where p.operation_id = p_op and p.kind in ('deposit', 'estimate', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded')
$$;
create or replace function operations_sobra() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.surplus_cents := cita_sobra(new.id, new.total_cents);
  if new.surplus_cents is null then new.details := new.details || '{"sobraEspera": true}'::jsonb; end if;
  return new;
end $$;
-- La que esperaba: con sus cobros y la cita tomados (en ese orden, el de todos). Da si quedó fijada.
create or replace function cita_sobra_fijar(p_op bigint) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v integer; o operations;
begin
  perform acceso_exigir_sistema('cita_sobra_fijar');
  perform 1 from payments where operation_id = p_op order by id for update;
  select * into o from operations where id = p_op for update;
  if o.id is null or o.surplus_cents is not null or not (o.details ? 'sobraEspera') then return false; end if;
  v := cita_sobra(p_op, o.total_cents);
  if v is null then return false; end if;
  update operations set surplus_cents = v, details = details - 'sobraEspera' where id = p_op;
  return true;
end $$;
revoke execute on function cobro_devuelto(bigint), cobro_queda(bigint), cobro_en_duda(bigint), cobro_tope_equipo(bigint), operations_sobra(), cita_sobra(bigint, integer), cita_sobra_fijar(bigint) from public;
grant execute on function cobro_devuelto(bigint), cobro_queda(bigint), cobro_en_duda(bigint), cobro_tope_equipo(bigint), cita_sobra_fijar(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
