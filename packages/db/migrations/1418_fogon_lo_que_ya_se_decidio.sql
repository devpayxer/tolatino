-- 1418 · 27 dic (F-3, revisión de dinero y permisos) · Una ayuda que el negocio ya contestó detiene el pago 24 horas, no para siempre: el mismo plazo que en el resto de la app
--   (pedido-tarde-comun.ts › AYUDA_VIVA_SQL). Si quien pidió la pasa a To'Latino, vuelve a detenerlo; si ya se pagó y se le devuelve, sale del siguiente pago (fogon_anotar_reversas).
--   Lo mismo con una devolución que el equipo resolvió a mano (fuera de la tarjeta): sigue «pending» para siempre, así que ya no detiene el pago, y si ya se había pagado se descuenta (antes no).
-- compatible: solo cambia la función. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
-- Lo que falta por pagarle a un negocio (o a todos), pedido por pedido, y por qué espera. razon null = se paga ya.
create or replace function fogon_por_pagar(p_negocio text default null) returns table (operation_id bigint, business_id text, city_id text, tramo bigint, fecha date, cobrado int, devuelto int, perdido int, comision int, impuesto int, cargos int, neto int, razon text)
language sql stable security definer set search_path = public, pg_temp as $$
  with o as (
    select o.*, e.fecha as dia, evt_tramo(o.business_id, o.sent_at) as tr, p.id as pid, p.stripe_payment_intent as pi, p.amount_cents as amt from operation_encargos e join operations o on o.id = e.operation_id
      join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group like 'fog-%' and p.status in ('captured', 'partially_refunded', 'refunded')
     where e.clase = 'fogon' and (p_negocio is null or e.business_id = p_negocio) and e.fecha > (now() - interval '400 days')::date
       and not exists (select 1 from fogon_liquidacion_pedidos l where l.operation_id = o.id)
       and (o.status in ('confirmed', 'done') or o.status = 'cancelled' and p.status <> 'refunded'))
  select o.id, o.business_id, o.city_id, o.tr, o.dia, m.cobrado, m.devuelto, m.perdido, m.comision, m.impuesto, m.cargos, m.neto,
         case when o.status = 'confirmed' then 'sin_entregar'
              when cobro_en_disputa(o.pid) then 'disputa'
              when exists (select 1 from refunds r where r.payment_id = o.pid and (r.status = 'pending' and r.manual_at is null or r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)))
                or exists (select 1 from refund_dues d where d.operation_id = o.id and d.done_at is null) then 'devolucion'
              when not fogon_terminado(o.id) then 'devolucion'
              when exists (select 1 from help_requests h where h.operation_id = o.id and (h.status in ('open', 'escalated') or h.status = 'answered' and coalesce(h.reply_at, h.updated_at) > now() - interval '24 hours')) then 'reclamo'
              when fogon_frenado(o.business_id) then 'seguridad'
              when greatest(o.dia, (coalesce(o.done_at, o.cancelled_at, o.updated_at) at time zone zona_ciudad(o.city_id))::date) >= (now() at time zone zona_ciudad(o.city_id))::date then 'manana'
              when k.cuenta is null or not k.recibe then 'cuenta'
              when (left(o.pi, 7) = 'pi_sim_') <> (left(k.cuenta, 9) = 'acct_sim_') then 'modo'
              -- Su primera vez y mucho dinero: espera una semana (lo que dura un reclamo) y sale solo.
              when o.dia > (now() - interval '7 days')::date and not exists (select 1 from fogon_liquidaciones l where l.business_id = o.business_id and l.status = 'paid' and l.net_cents > 0 and l.created_at < now() - interval '7 days' and evt_tramo_dueno(o.business_id, l.tramo) is not distinct from evt_tramo_dueno(o.business_id, o.tr))
                   and sum(o.amt) over (partition by o.business_id, o.tr) > cfg_int('evt_retener_nuevo_cents') then 'nuevo'
         end
    from o cross join lateral fogon_dinero(o.id) m left join lateral fogon_cuenta(o.business_id, o.tr) k on true $$;
-- Lo devuelto o perdido después de pagado que todavía no se le descontó, pedido por pedido.
create or replace function fogon_anotar_reversas() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform acceso_exigir_sistema('fogon_anotar_reversas');
  perform pg_advisory_xact_lock(hashtextextended('fogon-reversas', 0));
  with x as (insert into fogon_reversas (liquidacion_id, operation_id, business_id, city_id, tramo, amount_cents)
    select l.id, x.operation_id, x.business_id, x.city_id, l.tramo, x.neto_cents - m.neto - coalesce(v.ya, 0)
      from fogon_liquidacion_pedidos x join fogon_liquidaciones l on l.id = x.liquidacion_id and l.status = 'paid' cross join lateral fogon_dinero(x.operation_id) m
      left join lateral (select sum(y.amount_cents)::int as ya from fogon_reversas y where y.operation_id = x.operation_id) v on true
     where x.created_at > now() - interval '400 days' and x.neto_cents - m.neto - coalesce(v.ya, 0) > 0
       -- Una devolución en camino todavía puede no salir: se espera a que se haga.
       and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = x.operation_id and r.status = 'pending' and r.manual_at is null)
       and exists (select 1 from payments p where p.operation_id = x.operation_id and (p.status <> 'captured' or exists (select 1 from refunds r where r.payment_id = p.id and (r.manual_at is not null or r.outside_at is not null)) or exists (select 1 from disputes d where d.payment_id = p.id)))
  returning 1) select count(*)::int into n from x;
  return n;
end $$;
revoke execute on function fogon_por_pagar(text), fogon_anotar_reversas() from public;
grant execute on function fogon_por_pagar(text), fogon_anotar_reversas() to tolatino_app;
select tolatino_privilegios();
commit;
