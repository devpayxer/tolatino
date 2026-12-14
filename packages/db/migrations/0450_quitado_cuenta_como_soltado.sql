-- 0450 · Seguridad · S-18 · En la búsqueda de un tramo, «quitado por el negocio o el equipo» cuenta igual que «soltado por el repartidor»: quien lo tuvo
-- y se lo quitaron (reasignarTramo, lib/repartidor-ofertas.ts) no vuelve a recibir ese tramo solo en las rondas siguientes; el negocio o el equipo sí
-- se lo pueden volver a dar a mano (fase «directa»), como con quien lo soltó. Como DoorDash y Uber: a quien se le retira una entrega no se le vuelve a
-- ofrecer la misma.
-- (1) despacho_lo_dejo(tramo, persona): el evento del tramo que lo devolvió a «buscando» fue de esa persona como repartidor (soltó), o del negocio o del
--     equipo con la persona que lo llevaba en el detalle (detail.quitado, que reasignarTramo escribe con tramo_mover bajo el candado del tramo).
-- (2) despacho_candidatos (la de 0288, igual salvo eso): sus tres «no lo soltó» pasan a despacho_lo_dejo (el equipo fijo, los cercanos y quien llevó la
--     ida). Guardián quitadoComoSoltado; al revés: alrevesFijoQuitado.
-- compatible: mismas firmas y misma forma de lo que devuelven; la app anterior no escribe detail.quitado y la búsqueda se porta como antes. La función
-- nueva nadie de la app anterior la usa. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) ¿La persona dejó (o le quitaron) este tramo? ════════════════════
create or replace function despacho_lo_dejo(p_leg bigint, p_user uuid) returns boolean language sql stable as $$
  select exists (select 1 from delivery_leg_events e
                  where e.leg_id = p_leg and e.to_status = 'searching'
                    and ((e.actor_role = 'driver' and e.actor_id = p_user)
                      or (e.actor_role in ('business', 'admin') and e.from_status in ('accepted', 'at_pickup') and e.detail->>'quitado' = p_user::text)))
$$;

-- ════════════════════ (2) Los candidatos: ni quien lo soltó ni a quien se lo quitaron ════════════════════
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
       -- Quien lo soltó, o a quien el negocio o el equipo se lo quitó, no lo vuelve a recibir solo (despacho_lo_dejo; a mano sí se le puede dar).
       and (p_fase = 'directa' or not despacho_lo_dejo(l.id, d.user_id))),
  -- Los independientes cercanos (uno y tres): el índice de puntos en orden de cercanía; lo caro, solo hasta juntar 25.
  cerca as (
    select d.id, d.user_id, d.kind, st_distance(p.last_geom, l.pickup)::integer as metros, p.last_offer_at, coalesce(d.user_id = l.ida, false) as primero
      from l cross join lateral (
        select p.user_id, p.last_geom, p.last_offer_at from driver_profiles p
         where p_fase in ('uno', 'tres') and p.online and p.city_id = l.city_id and p.indep_receiving and p.last_geom is not null
           and p.last_point_at > l.fresco and st_dwithin(p.last_geom, l.pickup, l.radio)
           and exists (select 1 from delivery_drivers d2 where d2.user_id = p.user_id and d2.kind = 'independent' and d2.status = 'active' and d2.city_id = l.city_id and d2.online)
           and not exists (select 1 from delivery_offer_targets t where t.leg_id = l.id and t.user_id = p.user_id and t.outcome = 'declined')
           and not despacho_lo_dejo(l.id, p.user_id)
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
       and not despacho_lo_dejo(l.id, p.user_id)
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

commit;
