-- 0276 · Encargo 9w-9c (revisión de 9w-4) · El historial de posición INDIRECTO del repartidor también vence. Del repartidor conectado se guarda solo su
-- último punto (driver_profiles.last_geom) y la ruta de un pedido vence a los ubic_retener_dias (delivery_positions, 0128). Pero dos columnas más dicen
-- dónde estaba: delivery_leg_events.geom (el punto de cada paso de un tramo: «Recogí», «Llegué», «Entregado») y delivery_offer_targets.eta_s (la llegada
-- estimada desde su punto cuando se le ofreció). Desde hoy siguen el MISMO plazo (ubic_retener_dias, 14 días por defecto, Configuración › Apps):
-- (1) delivery_leg_events_antes: la tabla sigue siendo solo de inserción; lo único que se deja es vaciar el punto (geom → null) UNA vez, desde
--     posicion_indirecta_purgar (su marca tl.posicion_purga), de un evento de hace más de ubic_retener_dias, sin tocar nada más (el paso, quién, cuándo,
--     la nota y el detalle quedan: son la evidencia de una disputa). Reemplaza a envio_solo_insercion en el trigger delivery_leg_events_inmutable.
-- (2) delivery_offer_targets_antes: la misma de 0271 con UNA diferencia: con la marca tl.posicion_purga deja vaciar eta_s (y nada más) de una fila de hace
--     más de ubic_retener_dias. A quién se le ofreció, qué pasó y su motivo quedan.
-- (3) posicion_indirecta_purgar(lim): por tandas (lim por tabla), lo vencido de las dos; la llama el barrido (lib/barrido.ts › «posicionIndirecta»).
-- (4) Índices parciales de lo que falta purgar (se vacían solos a medida que la purga avanza).
-- compatible: la app anterior no actualiza ninguna de las dos tablas (solo el despacho, con su marca, anota el resultado); el despacho, la oferta y el
-- tramo escriben igual. Solo cambia que, pasado el plazo, el punto y la llegada estimada quedan vacíos. Nada se borra: las filas quedan (estados).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function delivery_leg_events_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('tl.posicion_purga', true) = '1' and old.geom is not null and new.geom is null
     and old.at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
     and (to_jsonb(new) - 'geom') = (to_jsonb(old) - 'geom') then return new; end if;
  raise exception '% es solo de inserción', tg_table_name;
end $$;
drop trigger if exists delivery_leg_events_inmutable on delivery_leg_events;
create trigger delivery_leg_events_inmutable before update or delete on delivery_leg_events for each row execute function delivery_leg_events_antes();

create or replace function delivery_offer_targets_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_offer_targets: nada se borra'; end if;
  -- La purga del plazo (posicion_indirecta_purgar): solo la llegada estimada, una vez, de una oferta de hace más de ubic_retener_dias.
  if tg_op = 'UPDATE' and current_setting('tl.posicion_purga', true) = '1' and old.eta_s is not null and new.eta_s is null
     and old.created_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
     and (to_jsonb(new) - 'eta_s') = (to_jsonb(old) - 'eta_s') then return new; end if;
  if current_setting('tl.despacho', true) is distinct from '1' then raise exception 'delivery_offer_targets: lo escribe el despacho'; end if;
  if tg_op = 'INSERT' then new.created_at := now(); new.outcome := null; new.decided_at := null; new.reason := null; return new; end if;
  if (new.offer_id, new.driver_id, new.user_id, new.leg_id, new.city_id, new.eta_s, new.created_at) is distinct from
     (old.offer_id, old.driver_id, old.user_id, old.leg_id, old.city_id, old.eta_s, old.created_at) or old.outcome is not null or new.outcome is null then
    raise exception 'delivery_offer_targets: solo se anota el resultado, una vez';
  end if;
  new.decided_at := now();
  return new;
end $$;

create index if not exists delivery_leg_events_punto_por_purgar on delivery_leg_events (at) where geom is not null;
create index if not exists delivery_offer_targets_eta_por_purgar on delivery_offer_targets (created_at) where eta_s is not null;

create or replace function posicion_indirecta_purgar(lim integer default 5000) returns integer language plpgsql as $$
declare n integer; m integer;
begin
  perform set_config('tl.posicion_purga', '1', true);
  with v as (select id from delivery_leg_events where geom is not null and at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
              order by at limit lim for update skip locked),
       u as (update delivery_leg_events e set geom = null from v where e.id = v.id returning 1)
  select count(*) into n from u;
  with v as (select offer_id, driver_id from delivery_offer_targets where eta_s is not null and created_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
              order by created_at limit lim for update skip locked),
       u as (update delivery_offer_targets t set eta_s = null from v where t.offer_id = v.offer_id and t.driver_id = v.driver_id returning 1)
  select count(*) into m from u;
  perform set_config('tl.posicion_purga', '', true);
  return n + m;
end $$;

commit;
