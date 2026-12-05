-- 0288 · Encargo 9w-12h1 (cierre de 9w-12; auditoría de seguridad 9w-12, M5): quien pide no puede ser su propio repartidor.
-- Ataque (verificado al leer 0280): con una tarjeta robada, la persona pide un Mandao con propina (100 % del repartidor), lo acepta con su cuenta de
-- independiente, lo «entrega» (el código lo ve ella misma) y saca el saldo con «Cobrar ahora». DoorDash y Uber bloquean que el repartidor tome su
-- propio pedido.
-- (1) despacho_es_suyo(tramo, persona): la persona es (con cuenta_que_queda, 0246: la misma persona aunque se le haya fusionado otra cuenta) quien
--     pidió el envío (shipments.requested_by), una de sus partes con cuenta (shipment_parties.user_id: la otra persona y el origen, que ven o dicen el
--     código), o el envío es de un negocio suyo (es_su_negocio, 0260: dueña o miembro con algo del panel).
-- (2) despacho_candidatos (la de 0280, igual): las tres ramas de independientes (cerca, ida, directa) la excluyen; el equipo fijo del negocio no (lleva
--     los de su negocio y no cobra por To'Latino). despacho_ofrecer ya exige que cada uno sea candidato, así que tampoco se le reasigna.
-- (3) despacho_aceptar (la de 0280, igual): lo vuelve a mirar con los candados tomados, antes de mover el tramo (una oferta abierta de antes de esta
--     migración tampoco se acepta). Guardián repartidorNoTomaLoSuyo; al revés: alreves9w12h1 y pruebas/e2e/din9w12h1.cjs.
-- (4) La vuelta al origen se cobra (plan §3.6; auditoría del triángulo 9w-12, caso 12): el aviso a quien pidió el Mandao (mandao_vuelta) y el índice de
--     los tramos que vuelven o volvieron (el barrido del Mandao busca la vuelta que el toque no alcanzó a cobrar; son pocos: sin recorrer los tramos).
-- compatible: mismas firmas y misma forma de lo que devuelven; la app anterior las llama igual y solo recibe menos candidatos (nunca el suyo) y, al
-- aceptar lo suyo, un raise «despacho: …» que ya dice en palabras genéricas («No se pudo hacer»). La función nueva, la plantilla y el índice nadie de
-- la app anterior los usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) ¿Es suyo este tramo? ════════════════════
create or replace function despacho_es_suyo(p_leg bigint, p_user uuid) returns boolean language sql stable as $$
  select p_user is not null and coalesce((
    select cuenta_que_queda(p_user) = cuenta_que_queda(s.requested_by)
        or exists (select 1 from shipment_parties p where p.operation_id = s.operation_id and p.user_id is not null
                     and cuenta_que_queda(p.user_id) = cuenta_que_queda(p_user))
        or (s.business_id is not null and es_su_negocio(p_user, array[s.business_id]))
      from delivery_legs x join shipments s on s.operation_id = x.operation_id where x.id = p_leg), false)
$$;

-- ════════════════════ (3) Aceptar: lo suyo, no ════════════════════
create or replace function despacho_aceptar(p_offer bigint, p_user uuid) returns bigint language plpgsql as $$
declare f delivery_offers; t delivery_offer_targets; d delivery_drivers; l delivery_legs; tramo bigint;
begin
  if p_user is null then raise exception 'despacho: quién acepta'; end if;
  perform pg_advisory_xact_lock(hashtextextended('despacho:' || p_user::text, 0));
  -- El tramo de la oferta (no cambia nunca), sin candado; después los candados en el orden de todos: el tramo, la oferta.
  select o.leg_id into tramo from delivery_offers o where o.id = p_offer;
  if tramo is null then raise exception 'despacho: esa oferta no existe'; end if;
  select * into l from delivery_legs where id = tramo for update;
  select * into f from delivery_offers where id = p_offer for update;
  if f.id is null or f.leg_id is null then raise exception 'despacho: esa oferta no existe'; end if;
  -- La que esta misma persona tomó y después se le quitó (reasignada) o soltó: «ya no está», no «la tomó otro».
  if f.status = 'accepted' and exists (select 1 from delivery_drivers x where x.id = f.accepted_driver and x.user_id = p_user) then raise exception 'despacho: ese pedido ya no está'; end if;
  if f.status = 'accepted' then raise exception 'despacho: ya la tomó otro repartidor'; end if;
  if f.status = 'cancelled' then raise exception 'despacho: ese pedido ya no está'; end if;
  if f.status <> 'open' then raise exception 'despacho: la oferta venció'; end if;
  select * into t from delivery_offer_targets where offer_id = f.id and user_id = p_user;
  if t.offer_id is null then raise exception 'despacho: esa oferta no es para ti'; end if;
  if t.outcome is not null then raise exception 'despacho: ya la rechazaste'; end if;
  select * into d from delivery_drivers where id = t.driver_id;
  if d.status <> 'active' or not d.online or repartidor_sancionado(p_user) is not null then raise exception 'despacho: no estás disponible para recibir'; end if;
  if d.kind = 'independent' and not driver_puede_recibir_indep(p_user) then raise exception 'despacho: tus papeles no están al día'; end if;
  -- 0288 (M5) · Un independiente nunca lleva lo suyo: ni lo que pidió (su cuenta o una fusionada con ella), ni lo que va a recibir o entregar
  -- con su cuenta, ni lo de un negocio suyo. Antes de mover el tramo (repartidorNoTomaLoSuyo).
  if d.kind = 'independent' and despacho_es_suyo(l.id, p_user) then raise exception 'despacho: ese envío es tuyo (no lo puedes llevar)'; end if;
  -- El interruptor reparto.independientes de la ciudad (y que el tramo siga pudiendo ir a independientes, con su dinero retenido): apagado, ya no se acepta.
  if d.kind = 'independent' and not coalesce(despacho_indep_permitido(l.id), false) then raise exception 'despacho: ese pedido ya no está (los viajes independientes no están abiertos)'; end if;
  if repartidor_ocupado(p_user) then raise exception 'despacho: ya llevas un viaje'; end if;
  if l.status <> 'offered' then raise exception 'despacho: ese pedido ya no está'; end if;
  -- Con los candados ya tomados (esperar uno no alarga la oferta), el reloj de la base: vencida es vencida, diga lo que diga el teléfono.
  if f.expires_at <= clock_timestamp() then raise exception 'despacho: la oferta venció'; end if;
  perform set_config('tl.despacho', '1', true);
  update delivery_offers set status = 'accepted', accepted_driver = d.id where id = f.id;
  update delivery_offer_targets set outcome = case when driver_id = d.id then 'accepted' else 'lost' end where offer_id = f.id and outcome is null;
  perform set_config('tl.despacho', '', true);
  perform set_config('tl.despacho_aceptar', '1', true);
  perform tramo_mover(l.id, 'accepted', p_user, 'driver', null, null, null, d.id, null);
  perform set_config('tl.despacho_aceptar', '', true);
  return l.id;
end $$;

-- ════════════════════ (2) Los candidatos: nunca quien lo pidió ════════════════════
create or replace function despacho_candidatos(p_leg bigint, p_fase text)
returns table (driver_id bigint, user_id uuid, kind text, metros integer, ultima_oferta timestamptz, primero boolean) language sql stable as $$
  with l as (
    select x.id, x.city_id, x.operation_id, x.seq, x.pickup, s.business_id as neg,
           coalesce((select r.max_miles from reparto_tarifa_vigente(x.city_id) r), 8) * 1609.344 as radio,
           now() - make_interval(secs => cfg_int('despacho_punto_seg')) as fresco,
           (select q.id from delivery_searches q where q.leg_id = x.id and q.ended_at is null) as busq,
           (select d1.user_id from delivery_legs u join delivery_drivers d1 on d1.id = u.driver_id
             where u.operation_id = x.operation_id and u.seq = 1 and x.seq = 2 and u.status = 'delivered') as ida
      from delivery_legs x join shipments s on s.operation_id = x.operation_id
     where x.id = p_leg and x.status = 'searching'),
  -- El equipo del negocio (fijo y directa): los pocos de un negocio, por su fila.
  fijos as (
    select d.id, d.user_id, d.kind, case when p.last_geom is null then null else st_distance(p.last_geom, l.pickup)::integer end as metros, p.last_offer_at,
           coalesce(d.user_id = l.ida, false) as primero
      from l join delivery_drivers d on d.kind = 'fixed' and d.business_id = l.neg
      left join driver_profiles p on p.user_id = d.user_id
     where p_fase in ('fijo', 'directa') and d.status = 'active' and d.online and d.receiving and d.user_id is not null
       and repartidor_sancionado(d.user_id) is null and not repartidor_ocupado(d.user_id)
       and (p_fase = 'directa' or not exists (select 1 from delivery_offer_targets t where t.leg_id = l.id and t.user_id = d.user_id and t.outcome = 'declined'))
       -- Quien lo soltó (antes de recoger) no lo vuelve a recibir solo: su evento de soltar lo dice (el negocio o el equipo sí se lo pueden reasignar).
       and (p_fase = 'directa' or not exists (select 1 from delivery_leg_events e where e.leg_id = l.id and e.actor_id = d.user_id and e.actor_role = 'driver' and e.to_status = 'searching'))),
  -- Los independientes cercanos (uno y tres): el índice de puntos en orden de cercanía; lo caro, solo hasta juntar 25.
  cerca as (
    select d.id, d.user_id, d.kind, st_distance(p.last_geom, l.pickup)::integer as metros, p.last_offer_at, coalesce(d.user_id = l.ida, false) as primero
      from l cross join lateral (
        select p.user_id, p.last_geom, p.last_offer_at from driver_profiles p
         where p_fase in ('uno', 'tres') and p.online and p.city_id = l.city_id and p.indep_receiving and p.last_geom is not null
           and p.last_point_at > l.fresco and st_dwithin(p.last_geom, l.pickup, l.radio)
           and exists (select 1 from delivery_drivers d2 where d2.user_id = p.user_id and d2.kind = 'independent' and d2.status = 'active' and d2.city_id = l.city_id and d2.online)
           and not exists (select 1 from delivery_offer_targets t where t.leg_id = l.id and t.user_id = p.user_id and t.outcome = 'declined')
           and not exists (select 1 from delivery_leg_events e where e.leg_id = l.id and e.actor_id = p.user_id and e.actor_role = 'driver' and e.to_status = 'searching')
           and (p_fase <> 'uno' or not exists (select 1 from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id where t.leg_id = l.id and t.user_id = p.user_id and o.search_id = l.busq))
           and repartidor_sancionado(p.user_id) is null and not repartidor_ocupado(p.user_id)
           and driver_puede_recibir_indep(p.user_id)
           and not despacho_es_suyo(l.id, p.user_id)
         order by p.last_geom <-> l.pickup
         limit 25) p
      join delivery_drivers d on d.user_id = p.user_id and d.kind = 'independent' and d.status = 'active'),
  -- En la vuelta, quien llevó la ida (uno y tres), con las MISMAS reglas, aunque no esté entre los 25 más cercanos.
  ida as (
    select d.id, d.user_id, d.kind, st_distance(p.last_geom, l.pickup)::integer as metros, p.last_offer_at, true as primero
      from l join driver_profiles p on p.user_id = l.ida
      join delivery_drivers d on d.user_id = p.user_id and d.kind = 'independent' and d.status = 'active' and d.city_id = l.city_id and d.online
     where p_fase in ('uno', 'tres') and p.online and p.city_id = l.city_id and p.indep_receiving and p.last_geom is not null
       and p.last_point_at > l.fresco and st_dwithin(p.last_geom, l.pickup, l.radio)
       and not exists (select 1 from delivery_offer_targets t where t.leg_id = l.id and t.user_id = p.user_id and t.outcome = 'declined')
       and not exists (select 1 from delivery_leg_events e where e.leg_id = l.id and e.actor_id = p.user_id and e.actor_role = 'driver' and e.to_status = 'searching')
       and (p_fase <> 'uno' or not exists (select 1 from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id where t.leg_id = l.id and t.user_id = p.user_id and o.search_id = l.busq))
       and repartidor_sancionado(p.user_id) is null and not repartidor_ocupado(p.user_id)
       and driver_puede_recibir_indep(p.user_id)
       and not despacho_es_suyo(l.id, p.user_id)),
  -- La reasignación directa a un independiente: en línea y con papeles, sin distancia (quien reasigna lo eligió).
  directa as (
    select d.id, d.user_id, d.kind, case when p.last_geom is null then null else st_distance(p.last_geom, l.pickup)::integer end as metros, p.last_offer_at,
           coalesce(d.user_id = l.ida, false) as primero
      from l join driver_profiles p on p.city_id = l.city_id and p.online and p.indep_receiving
      join delivery_drivers d on d.user_id = p.user_id and d.kind = 'independent' and d.status = 'active' and d.city_id = l.city_id and d.online
     where p_fase = 'directa'
       and repartidor_sancionado(p.user_id) is null and not repartidor_ocupado(p.user_id)
       and driver_puede_recibir_indep(p.user_id)
       and not despacho_es_suyo(l.id, p.user_id)),
  todos as (
    select distinct on (c.id) c.id, c.user_id, c.kind, c.metros, c.last_offer_at, c.primero
      from (select * from fijos union all select * from cerca union all select * from ida union all select * from directa) c
     order by c.id, c.primero desc)
  select c.id, c.user_id, c.kind, c.metros, c.last_offer_at, c.primero from todos c
   order by c.primero desc, c.metros nulls last, c.last_offer_at nulls first, c.id
   limit case when p_fase in ('uno', 'tres') then 10 else 100 end
$$;

-- ════════════════════ (4) La vuelta al origen ════════════════════
create index if not exists delivery_legs_vuelta on delivery_legs (status_at, id) where status in ('returning', 'returned');
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_vuelta', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao regresó","en":"Your Mandao came back"}', '{"es":"Nadie recibió tu Mandao {numero}: el repartidor esperó 5 minutos y lo devolvió al lugar de recogida. Se cobró la vuelta, {monto}, entera para el repartidor.","en":"Nobody received your Mandao {numero}: the driver waited 5 minutes and took it back to the pickup place. The return trip, {monto}, was charged, all for the driver."}')
on conflict (key) do nothing;

commit;
