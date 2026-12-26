-- 1174 · Seguridad · S-115. Al borrarse una cuenta (30 días) sale todo a su fecha. Solo su teléfono espera si a esa persona se le está devolviendo dinero: es con lo que el equipo
-- la encuentra para dárselo. En cuanto la devolución llega o se resuelve, la siguiente vuelta del barrido saca el teléfono y la purga queda completa.
--   · cuenta_con_devolucion(persona): una devolución en camino, por firmar, por hacer o fallida sin resolver, suya o de sus cuentas fusionadas. Una fallida
--     se resuelve a mano, por fuera, por el banco, con otra o cerrando su alerta (las marcas de lib/dinero-alertas.ts).
--   · users_purga_devolucion: en la purga, el teléfono no se vacía mientras tanto. Lo demás de la fila, sí (nombre, correo, foto…; status «deleted»).
-- compatible: la app anterior solo ve una purga incompleta, que ya sabe repetir. Vuelta atrás: quitar el disparador. No cambia ninguna fila. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ¿Esta alerta de dinero sigue abierta? Lo mismo que lib/dinero-alertas.ts: reabrirla la vuelve a abrir.
create or replace function alerta_dinero_abierta(p_alerta bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select n.action from money_alert_notes n where n.alert_id = p_alerta order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')
$$;

-- Una devolución fallida sigue abierta mientras lo esté alguna alerta suya. Sin alerta propia (la vio quien la hizo, en su pantalla): 90 días, salvo que ya haya otra que la cubra
-- (p_otra). La de pasarela se avisa con «extra_refund_stuck» y su número; la revisión de pasarela solo cuenta mientras está abierta.
create or replace function devolucion_fallida_abierta(p_tabla text, p_id bigint, p_desde timestamptz, p_otra boolean) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare hay boolean := false; x record;
begin
  for x in select a.kind, alerta_dinero_abierta(a.id) as abierta from money_alerts a
            where (a.kind in ('refund_failed', 'refund_stuck') and a.subject_id = case when p_tabla = 'refunds' then p_id::text else p_tabla || ':' || p_id end)
               or (a.kind = 'extra_refund_stuck' and p_tabla = 'gateway_refunds' and a.subject_id = p_id::text)
               or (a.kind = 'gateway_review' and a.subject_id = p_tabla || ':' || p_id) loop
    if x.abierta then return true; end if;
    hay := hay or x.kind <> 'gateway_review';
  end loop;
  return not hay and not p_otra and p_desde > now() - interval '90 days';
end $$;

-- Un dinero que se debe, o que el equipo tiene que decidir si se devuelve, y que solo quedó en una alerta. La alerta nombra la operación, el cobro, la devolución, la deuda, la Ayuda, la
-- entrega de DoorDash, la revisión de seguridad o el plan. Se busca desde lo de la persona, por índice: nunca se recorren las alertas de todos. Una forma nueva se suma aquí (lo pide el guardián).
create or replace function dinero_alerta_de(p_sujeto text) returns text language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select case
    when p_sujeto ~ '^(corta:|revisada:|cancelacion:.*-p)[0-9]+$' then 'pago:' || substring(p_sujeto from '[0-9]+$')
    when p_sujeto ~ '^(sobra|seg-anuncio-op|tope|alc-vuelta):[0-9]+$' or p_sujeto ~ '^cancelacion:(pcx|anx|ccx|drive-vivo)-[0-9]+$' then 'op:' || substring(p_sujeto from '[0-9]+$')
    when p_sujeto ~ '^cancelacion:' then 'num:' || regexp_replace(p_sujeto, '^cancelacion:([a-z]+-)?', '')
    when p_sujeto ~ '^(mano|deuda|rebaja|drive-decidido|seg-plazo):[0-9]+$' then p_sujeto
    when p_sujeto ~ '^disputa:drive-dev-[0-9]+$' then 'drive-decidido:' || substring(p_sujeto from '[0-9]+$')
    when p_sujeto ~ '^plan-visita:[0-9]+(:|$)' then 'plan:' || split_part(p_sujeto, ':', 2)
  end
$$;
create index if not exists money_alerts_de_idx on money_alerts (dinero_alerta_de(subject_id)) where kind = 'refund_stuck';

create or replace function devolucion_solo_en_alerta(p_ids uuid[]) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare de text[];
begin
  de := array(select x.r from operations o cross join lateral (
              select 'op:' || o.id as r union all select 'num:' || o.number
              union all select 'deuda:' || d.id from refund_dues d where d.operation_id = o.id
              union all select 'rebaja:' || h.id from help_requests h where h.operation_id = o.id
              union all select 'drive-decidido:' || e.id from drive_deliveries e where e.operation_id = o.id
              union all select 'seg-plazo:' || v.id from payment_reviews v where v.operation_id = o.id
              union all select 'plan:' || s.id from plan_subscriptions s where s.operation_id = o.id) x where o.user_id = any (p_ids)
          union all select x.r from payments p cross join lateral (
              select 'pago:' || p.id as r union all select 'mano:' || r.id from refunds r where r.payment_id = p.id) x where p.user_id = any (p_ids));
  return exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and dinero_alerta_de(a.subject_id) = any (de) and alerta_dinero_abierta(a.id));
end $$;

-- plpgsql y no sql: reservation_guarantees nace en la 1281, y una función sql la buscaría al crearse.
create or replace function cuenta_con_devolucion(p_user uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ids uuid[] := array(select f.id from fusionadas_en(p_user) f) || p_user;
begin
  return exists (select 1 from payments p join refunds r on r.payment_id = p.id where p.user_id = any (ids) and r.manual_at is null and r.outside_at is null and r.chargeback_at is null
                    and (r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from refunds g where g.retry_of = r.id)
                      and (evt_liq_fallida_abierta(r.id) or devolucion_fallida_abierta('refunds', r.id, r.created_at, exists (select 1 from refunds g where g.payment_id = r.payment_id and g.id > r.id and g.amount_cents >= r.amount_cents and g.status in ('pending', 'done')))))))
      or exists (select 1 from payments p join support_refunds r on r.payment_id = p.id where p.user_id = any (ids) and r.status = 'pending')
      or exists (select 1 from operations o join refund_dues d on d.operation_id = o.id where o.user_id = any (ids) and d.status = 'open' -- la atascada («stuck») la dice su devolución fallida, arriba
                    and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'deuda:' || d.id and not alerta_dinero_abierta(a.id)))
      or exists (select 1 from leg_charges l join leg_charge_refunds r on r.charge_id = l.id where l.payer_user = any (ids) and r.manual_at is null
                    and (r.status in ('awaiting', 'pending') or (r.status = 'failed' and devolucion_fallida_abierta('leg_charge_refunds', r.id, r.created_at,
                      exists (select 1 from leg_charge_refunds g where g.charge_id = r.charge_id and g.id > r.id and g.amount_cents >= r.amount_cents and g.status in ('awaiting', 'pending', 'done'))))))
      or exists (select 1 from reservation_guarantees g where g.user_id = any (ids) and (g.status = 'owed_back' or (g.status = 'charging' and g.forgiven_at is not null)))
      or exists (select 1 from (select 'offsession_charges' as k, f.id from offsession_charges f where f.payer_user_id = any (ids) union all select 'subscription_charges', s.id from subscription_charges s where s.payer_user_id = any (ids)) c
                    join gateway_refunds r on r.subject_kind = c.k and r.subject_id = c.id where r.manual_at is null
                    and (r.status = 'pending' or (r.status = 'failed' and devolucion_fallida_abierta('gateway_refunds', r.id, r.created_at, exists (select 1 from gateway_refunds g where g.stripe_id = r.stripe_id and g.id > r.id)))))
      or exists (select 1 from sponsorship_payments s join sponsorship_refunds r on r.payment_id = s.id where s.payer_user_id = any (ids) and r.manual_at is null
                    and (r.status = 'pending' or (r.status = 'failed' and devolucion_fallida_abierta('sponsorship_refunds', r.id, r.created_at, exists (select 1 from sponsorship_refunds g where g.payment_id = r.payment_id and g.id > r.id)))))
      or devolucion_solo_en_alerta(ids);
end $$;
create index if not exists sponsorship_refunds_pago_idx on sponsorship_refunds (payment_id);

create or replace function users_purga_devolucion() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if cuenta_con_devolucion(old.id) then new.phone := old.phone; end if;
  return new;
end $$;
drop trigger if exists users_purga_devolucion on users;
create trigger users_purga_devolucion before update of phone on users for each row
  when (current_setting('tl.purga', true) = 'si' and old.phone is not null and new.phone is null) execute function users_purga_devolucion();

revoke execute on function cuenta_con_devolucion(uuid), devolucion_fallida_abierta(text, bigint, timestamptz, boolean), users_purga_devolucion() from public;
revoke execute on function alerta_dinero_abierta(bigint), devolucion_solo_en_alerta(uuid[]) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function cuenta_con_devolucion(uuid), devolucion_solo_en_alerta(uuid[]), alerta_dinero_abierta(bigint) to tolatino_app; end if;
end $$;
select tolatino_privilegios();
commit;
