-- 0280 · Bloque 9w-12b (cierre de 9w-12; LAUNCH «→ 9w-12» del despacho, revisión de 9w-4 y hallazgos de 9w-7): el despacho a escala y sus candados.
-- Sin pantallas. Idempotente; solo expande; nada se borra (estados).
--
-- (1) Los candados en UN orden (candadosDelDespachoEnOrden): primero el TRAMO, después la oferta o la búsqueda. tramo_mover (soltar, reasignar, cancelar)
--     toma el tramo y su trigger cierra las ofertas abiertas y la búsqueda; despacho_aceptar y despacho_rechazar tomaban la oferta y DESPUÉS el tramo, y
--     despacho_vencer y despacho_agotar la oferta o la búsqueda y después el tramo: dos a la vez en sentido contrario se trababan (40P01). Ahora las
--     cuatro leen el tramo de la oferta (o de la búsqueda) sin candado —leg_id no cambia nunca (delivery_offers_tramo_antes, delivery_searches_antes)—,
--     toman el tramo FOR UPDATE y solo después la oferta o la búsqueda, y vuelven a mirar su estado ya con los candados.
-- (2) Tope por llamada (barridoDelDespachoConTope): despacho_vencer y despacho_agotar (y, de la misma clase, despacho_programados) recorren a lo sumo
--     200 por llamada, lo más viejo primero (su índice), y saltan el tramo que otro tiene tomado (skip locked): el barrido llama otra vez mientras
--     salgan llenas, hasta su tope por vuelta; lo demás, la próxima. Una búsqueda abierta de un tramo que ya no busca (no debería haberla) se cierra
--     «cancelled» en vez de quedar delante para siempre.
-- (3) despacho_candidatos partido (candidatosConIndice): el «or p_fase = 'directa'» del filtro de distancia impedía usar el índice GIST de last_geom y
--     cada conectado de la ciudad pasaba por repartidor_sancionado, driver_puede_recibir_indep y repartidor_ocupado. Ahora cada fase es su rama: el
--     equipo del negocio; los independientes cercanos (uno, tres) recorren driver_profiles_punto en orden de cercanía (<->) y miran lo caro SOLO hasta
--     juntar 25; en la vuelta, quien llevó la ida aparte (con las mismas reglas); la reasignación directa sin distancia. Mismo resultado, mismo orden.
--     Medido con miles de conectados por ciudad (informe del encargo 9w-12b).
-- (4) Aceptar vuelve a mirar el interruptor (aceptarMiraElInterruptor): un independiente acepta solo si despacho_indep_permitido sigue diciendo que sí
--     (reparto.independientes de su ciudad, que el tramo pueda ir a independientes y su dinero retenido): apagado con una oferta abierta, ya no se acepta.
-- (5) Los tramos «buscando» sin su búsqueda (buscandoConBusqueda): un tramo que ya buscaba antes de 0271 no tiene delivery_searches (nace al entrar a
--     buscar): la ronda no sabía su plazo y nunca se agotaba. despacho_sin_busqueda le abre la suya (con el plazo de la tarifa, como al entrar a buscar);
--     esta migración la corre una vez y el barrido cada minuto (la red).
-- (6) El latido (latidoDesconecta): si la app se cierra sin decirlo, el repartidor quedaba «en línea» para siempre. El teléfono manda su latido mientras
--     está conectado (repartidor_latido; también cuenta su último punto) y el barrido desconecta a quien pasó despacho_latido_min sin dar señal y no lleva
--     un viaje (con un viaje en curso, su ruta es su señal). Desconectar pasa por driver_profiles_antes: el último punto se borra (y el check
--     driver_profiles_punto_en_linea lo exige).
-- (7) La cola del barrido por cursor: delivery_legs_buscando_cola (searching_at, id) de los que buscan.
-- compatible: la app anterior llama a estas funciones con la misma firma y lo que devuelven tiene la misma forma; aceptar, rechazar, vencer y agotar
-- deciden lo mismo con los candados en otro orden y un tope por llamada (el barrido de la app anterior corre cada minuto y sigue en la próxima);
-- despacho_candidatos da los mismos candidatos en el mismo orden; la columna nueva es nula y nadie de la app anterior la lee ni la escribe; las
-- funciones, el índice, la clave de Configuración y el aviso son nuevos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) y (4) Aceptar: el tramo primero, y el interruptor otra vez ════════════════════
-- UNA sentencia con candado: la persona (candado por persona: no toma dos a la vez con dos filas), el TRAMO y después la oferta (FOR UPDATE: de cincuenta
-- a la vez gana una). La hora es la de la base: vencida es vencida, diga lo que diga el teléfono. Lo que exige se mira OTRA VEZ al aceptar (los papeles
-- pueden vencer entre la oferta y el toque, y el interruptor de la ciudad pudo apagarse). Devuelve el tramo.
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

-- ════════════════════ (1) Rechazar: el tramo primero ════════════════════
-- Queda anotado (con su motivo) y ESE tramo no se le vuelve a ofrecer. No sanciona, no baja en la fila (last_offer_at no cambia) y no cuenta para
-- desconectar. Si todos los de la oferta la rechazaron, el tramo vuelve a buscar. Devuelve true si volvió a buscar.
create or replace function despacho_rechazar(p_offer bigint, p_user uuid, p_reason text default null) returns boolean language plpgsql as $$
declare f delivery_offers; t delivery_offer_targets; tramo bigint;
begin
  select o.leg_id into tramo from delivery_offers o where o.id = p_offer;
  if tramo is null then raise exception 'despacho: esa oferta no existe'; end if;
  perform 1 from delivery_legs where id = tramo for update;
  select * into f from delivery_offers where id = p_offer for update;
  if f.id is null or f.leg_id is null then raise exception 'despacho: esa oferta no existe'; end if;
  select * into t from delivery_offer_targets where offer_id = f.id and user_id = p_user;
  if t.offer_id is null then raise exception 'despacho: esa oferta no es para ti'; end if;
  if f.status <> 'open' or t.outcome is not null then return false; end if;    -- ya venció, la tomó otro o ya la rechazó: nada que rechazar
  perform set_config('tl.despacho', '1', true);
  update delivery_offer_targets set outcome = 'declined', reason = nullif(left(btrim(coalesce(p_reason, '')), 120), '') where offer_id = f.id and driver_id = t.driver_id;
  if exists (select 1 from delivery_offer_targets x where x.offer_id = f.id and x.outcome is null) then perform set_config('tl.despacho', '', true); return false; end if;
  update delivery_offers set status = 'expired' where id = f.id;
  perform set_config('tl.despacho', '', true);
  perform tramo_mover(f.leg_id, 'searching', null, 'system', null, 'La rechazaron', null, null, null);
  return true;
end $$;

-- ════════════════════ (1) y (2) Vencer: el tramo primero, 200 por llamada ════════════════════
-- Las ofertas de tramos que pasaron su hora se cierran EN LA BASE y el tramo vuelve a buscar. Quien dejó vencer N ofertas de uno en uno seguidas se
-- desconecta («¿Sigues ahí?»; rechazar corta la racha). La racha es de ESTA conexión (ofertas desde driver_profiles.online_at). A lo sumo 200 por llamada,
-- las vencidas hace más primero (delivery_offers_tramo_vencen); el tramo que otro tiene tomado se salta (lo cierra la próxima). Una fila por oferta
-- cerrada: el tramo y a quién se desconectó.
create or replace function despacho_vencer() returns table (leg_id bigint, desconectado uuid) language plpgsql as $$
declare x record; f delivery_offers; u uuid; n integer := cfg_int('despacho_vencidas_desconectan');
begin
  for x in select o.id as oferta, o.leg_id as tramo from delivery_offers o where o.status = 'open' and o.leg_id is not null and o.expires_at <= now()
            order by o.expires_at, o.id limit 200 loop
    perform 1 from delivery_legs y where y.id = x.tramo for update skip locked;
    if not found then continue; end if;
    select * into f from delivery_offers o where o.id = x.oferta for update;
    if f.status <> 'open' or f.expires_at > now() then continue; end if;
    perform set_config('tl.despacho', '1', true);
    update delivery_offers set status = 'expired' where id = f.id;
    update delivery_offer_targets set outcome = 'expired' where offer_id = f.id and outcome is null;
    perform set_config('tl.despacho', '', true);
    if (select y.status from delivery_legs y where y.id = f.leg_id) = 'offered' then
      perform tramo_mover(f.leg_id, 'searching', null, 'system', null, 'La oferta venció', null, null, null);
    end if;
    leg_id := f.leg_id; desconectado := null;
    if f.phase = 'uno' then
      for u in select t.user_id from delivery_offer_targets t where t.offer_id = f.id and t.outcome = 'expired' loop
        if (select count(*) filter (where z.outcome = 'expired') from (select t2.outcome from delivery_offer_targets t2 join delivery_offers o2 on o2.id = t2.offer_id
              where t2.user_id = u and o2.phase = 'uno' and t2.outcome is not null
                and t2.created_at >= coalesce((select p.online_at from driver_profiles p where p.user_id = u), '-infinity')
              order by t2.created_at desc, t2.offer_id desc limit n) z) = n then
          update driver_profiles set online = false where user_id = u and online;
          if found then desconectado := u; return next; end if;
        end if;
      end loop;
    end if;
    if desconectado is null then return next; end if;
  end loop;
end $$;

-- ════════════════════ (1) y (2) Agotar: el tramo primero, 200 por llamada ════════════════════
-- La búsqueda pasó sus minutos (los de la tarifa) → «no_driver»: la oferta abierta se cancela y el tramo queda sin repartidor. El servidor suelta el dinero
-- retenido (9w-2, sinRepartidor) y avisa. A lo sumo 200 por llamada, la que venció hace más primero (delivery_searches_vencen); el tramo que otro tiene
-- tomado se salta. Una búsqueda abierta de un tramo que ya no busca se cierra «cancelled» (no queda delante para siempre). Devuelve los tramos agotados.
create or replace function despacho_agotar() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record; q delivery_searches; st text;
begin
  for x in select s.id as busqueda, s.leg_id as tramo from delivery_searches s where s.ended_at is null and s.deadline_at <= now()
            order by s.deadline_at, s.id limit 200 loop
    select y.status into st from delivery_legs y where y.id = x.tramo for update skip locked;
    if not found then continue; end if;
    select * into q from delivery_searches s where s.id = x.busqueda for update;
    if q.ended_at is not null then continue; end if;
    if st not in ('searching', 'offered') then
      perform set_config('tl.despacho', '1', true);
      update delivery_searches s set ended_at = now(), outcome = 'cancelled' where s.id = q.id;
      perform set_config('tl.despacho', '', true);
      continue;
    end if;
    perform set_config('tl.despacho', '1', true);
    update delivery_offer_targets t set outcome = 'cancelled' from delivery_offers o where o.id = t.offer_id and o.leg_id = q.leg_id and o.status = 'open' and t.outcome is null;
    update delivery_offers o set status = 'cancelled' where o.leg_id = q.leg_id and o.status = 'open';
    perform set_config('tl.despacho', '', true);
    perform tramo_mover(q.leg_id, 'no_driver', null, 'system', null, 'Nadie lo tomó', null, null, null);
    leg_id := q.leg_id; operation_id := q.operation_id;
    return next;
  end loop;
end $$;

-- ════════════════════ (2) Lo programado, también con su tope ════════════════════
-- La misma clase que vencer y agotar: a las horas pico se abren muchos a la vez. El tramo 1 de lo programado (ventana elegida) empieza a buscar
-- despacho_programado_min antes de la ventana (y no antes), ya cotizado; a lo sumo 200 por llamada, la ventana más cercana primero; el que otro tiene
-- tomado se salta (su candado es el del tramo, como todos).
create or replace function despacho_programados() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record;
begin
  for x in select l.id, l.operation_id from delivery_legs l join shipments s on s.operation_id = l.operation_id
            where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
              and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
            order by s.window_start, l.id limit 200 for update of l skip locked loop
    perform tramo_mover(x.id, 'searching', null, 'system', null, 'Programado: buscamos repartidor antes de la ventana', null, null, null);
    leg_id := x.id; operation_id := x.operation_id;
    return next;
  end loop;
end $$;

-- ════════════════════ (3) Los candidatos, cada fase con su índice ════════════════════
-- Los candidatos de una fase, en el orden de la base (el servidor los reordena por llegada real, OSRM, y equidad). Nadie que haya rechazado ESTE tramo;
-- nadie ocupado; nadie suspendido.
--   fijo:    los fijos del negocio, activos, en línea (con «receiving»).
--   uno:     independientes con papeles (driver_puede_recibir_indep), en línea, de la ciudad, con su último punto fresco y dentro del radio de la tarifa,
--            que no la han visto en esta búsqueda.
--   tres:    lo mismo, aunque ya la hayan visto (no la rechazaron ni la soltaron): los más cercanos a la vez.
--   directa: el negocio o el equipo reasigna a alguien en concreto: un fijo del negocio o un independiente con papeles, en línea.
-- `primero`: en la vuelta (tramo 2), quien llevó la ida.
-- 9w-12b · Cada rama aparte: la de los cercanos recorre driver_profiles_punto (GIST, solo en línea) en orden de cercanía y mira lo caro (papeles, sanción,
-- ocupado, si ya la vio) solo hasta juntar 25; nunca la ciudad entera. Quien llevó la ida, con las mismas reglas, aunque no esté entre los 25.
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
       and driver_puede_recibir_indep(p.user_id)),
  -- La reasignación directa a un independiente: en línea y con papeles, sin distancia (quien reasigna lo eligió).
  directa as (
    select d.id, d.user_id, d.kind, case when p.last_geom is null then null else st_distance(p.last_geom, l.pickup)::integer end as metros, p.last_offer_at,
           coalesce(d.user_id = l.ida, false) as primero
      from l join driver_profiles p on p.city_id = l.city_id and p.online and p.indep_receiving
      join delivery_drivers d on d.user_id = p.user_id and d.kind = 'independent' and d.status = 'active' and d.city_id = l.city_id and d.online
     where p_fase = 'directa'
       and repartidor_sancionado(p.user_id) is null and not repartidor_ocupado(p.user_id)
       and driver_puede_recibir_indep(p.user_id)),
  todos as (
    select distinct on (c.id) c.id, c.user_id, c.kind, c.metros, c.last_offer_at, c.primero
      from (select * from fijos union all select * from cerca union all select * from ida union all select * from directa) c
     order by c.id, c.primero desc)
  select c.id, c.user_id, c.kind, c.metros, c.last_offer_at, c.primero from todos c
   order by c.primero desc, c.metros nulls last, c.last_offer_at nulls first, c.id
   limit case when p_fase in ('uno', 'tres') then 10 else 100 end
$$;

-- ════════════════════ (5) Los tramos «buscando» sin su búsqueda ════════════════════
-- Un tramo que ya buscaba antes de 0271 (o por cualquier camino que se saltó delivery_legs_despacho) no tiene su búsqueda abierta: la ronda no sabe su
-- plazo y nunca se agota. Se le abre la suya con el plazo de la tarifa vigente, como al entrar a buscar (delivery_legs_despacho). A lo sumo 200 por llamada;
-- el tramo que otro tiene tomado se salta. Devuelve los tramos.
create index if not exists delivery_legs_buscando_cola on delivery_legs (searching_at, id) where status = 'searching';
create or replace function despacho_sin_busqueda() returns table (leg_id bigint) language plpgsql as $$
declare x record; r delivery_rates;
begin
  for x in select y.id as tramo, y.operation_id as op, y.city_id as ciudad from delivery_legs y
            where y.status = 'searching' and not exists (select 1 from delivery_searches q where q.leg_id = y.id and q.ended_at is null)
            order by y.searching_at, y.id limit 200 for update of y skip locked loop
    r := reparto_tarifa_vigente(x.ciudad);
    perform set_config('tl.despacho', '1', true);
    insert into delivery_searches (leg_id, operation_id, city_id, rate_id, deadline_at)
    values (x.tramo, x.op, x.ciudad, r.id, now() + make_interval(mins => coalesce(r.search_minutes, 15)));
    perform set_config('tl.despacho', '', true);
    leg_id := x.tramo;
    return next;
  end loop;
end $$;
-- Los que hoy haya (en el sandbox no hay; antes de producción, por si acaso), de 200 en 200.
do $sb$ begin
  loop exit when (select count(*) from despacho_sin_busqueda()) = 0; end loop;
end $sb$;

-- ════════════════════ (6) El latido ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('despacho_latido_min', 5, 240, 30, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Repartidor · minutos sin señal de su app que lo desconectan","en":"Driver · minutes without a signal from their app that take them offline"}',
    '{"es":"Mientras está conectado, la app manda una señal cada minuto (y su ubicación). Si pasa este tiempo sin ninguna y no lleva un viaje, se le desconecta con un aviso: la app se cerró o se quedó sin conexión.","en":"While online, the app sends a signal every minute (and its location). If this much time passes without any and they are not on a trip, they are taken offline with a notice: the app was closed or lost its connection."}', true, null, null, 1014)
on conflict (key) do nothing;

alter table driver_profiles add column if not exists last_seen_at timestamptz;
-- La señal más reciente de cada conectado (su latido, su último punto o el momento en que se conectó), para el barrido.
create index if not exists driver_profiles_latido on driver_profiles
  (greatest(coalesce(last_seen_at, '-infinity'::timestamptz), coalesce(last_point_at, '-infinity'::timestamptz), coalesce(online_at, '-infinity'::timestamptz)), user_id) where online;

-- El latido del teléfono: solo la hora (nunca un punto), solo en línea y a lo sumo una escritura cada 30 segundos. Devuelve si sigue en línea (si el barrido
-- ya lo desconectó, la app lo sabe y lo enseña).
create or replace function repartidor_latido(u uuid) returns boolean language plpgsql as $$
begin
  update driver_profiles set last_seen_at = now() where user_id = u and online and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
  return exists (select 1 from driver_profiles p where p.user_id = u and p.online);
end $$;

-- El barrido: quien pasó despacho_latido_min sin latido, sin punto y desde que se conectó, y no lleva un viaje (con un viaje en curso su ruta es su señal,
-- lib/ruta.ts), se desconecta. Desconectar borra su último punto (driver_profiles_antes) y sus filas de equipo lo siguen (driver_profiles_filas). A lo
-- sumo 200 por llamada, lo más viejo primero (driver_profiles_latido); quien otro tiene tomado se salta. Devuelve a quién (para su aviso).
create or replace function despacho_sin_latido() returns table (persona uuid) language plpgsql as $$
declare x record; corte timestamptz := now() - make_interval(mins => cfg_int('despacho_latido_min'));   -- una vez, no por fila
begin
  for x in select p.user_id as u from driver_profiles p
            where p.online
              and greatest(coalesce(p.last_seen_at, '-infinity'::timestamptz), coalesce(p.last_point_at, '-infinity'::timestamptz), coalesce(p.online_at, '-infinity'::timestamptz)) < corte
              and not repartidor_ocupado(p.user_id)
            order by greatest(coalesce(p.last_seen_at, '-infinity'::timestamptz), coalesce(p.last_point_at, '-infinity'::timestamptz), coalesce(p.online_at, '-infinity'::timestamptz)), p.user_id
            limit 200 for update of p skip locked loop
    update driver_profiles p set online = false where p.user_id = x.u and p.online;
    if found then persona := x.u; return next; end if;
  end loop;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_sin_latido', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Te desconectamos","en":"We took you offline"}',
    '{"es":"Tu app dejó de responder por {min} minutos y no llevabas un viaje. Conéctate otra vez cuando quieras recibir pedidos.","en":"Your app stopped responding for {min} minutes and you were not on a trip. Go online again when you want to receive orders."}')
on conflict (key) do nothing;

commit;
