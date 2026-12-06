-- 0301 · Encargo 9w-12m2. (1) Los intentos de «Llegué» / «Nadie recibe» / «Devuelto» rechazados por la geocerca (lejos del lugar o sin su ubicación) se
-- guardan para que el Super Admin los vea en el detalle del envío: la base los rechaza con una excepción (que deshace lo que se escribiera en esa misma
-- sentencia), así que los anota la app justo después, en una sentencia aparte. SOLO inserción. NO guarda posición ni distancia (solo la clase de «no», el paso
-- y el radio que regía), así que no hay posición que purgar; el id de la persona queda como en delivery_leg_contacts (auditoría). Un mismo tramo, paso y
-- clase no se anota más de una vez por minuto (quien toca diez veces seguidas no llena la tabla).
-- (2) Dos avisos nuevos para quien tiene un «Cada semana» que el equipo pausó o terminó (texto fijo; el motivo interno no sale nunca).
-- compatible: tabla y claves nuevas; la app anterior no las usa y nada de lo anterior las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

create table if not exists delivery_geo_fallos (
  id            bigint generated always as identity primary key,
  leg_id        bigint not null references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  driver_id     bigint not null references delivery_drivers (id),
  actor_id      uuid not null references users (id),
  step          text not null check (step in ('at_pickup', 'at_dropoff', 'returning', 'returned')),
  reason        text not null check (reason in ('lejos', 'sin_ubicacion')),
  radius_m      integer check (radius_m is null or radius_m between 1 and 100000),
  at            timestamptz not null default now()
);
create index if not exists delivery_geo_fallos_tramo on delivery_geo_fallos (leg_id, id desc);
create index if not exists delivery_geo_fallos_ciudad on delivery_geo_fallos (city_id, at desc, id desc);
drop trigger if exists delivery_geo_fallos_inmutable on delivery_geo_fallos;
create trigger delivery_geo_fallos_inmutable before update or delete on delivery_geo_fallos for each row execute function envio_solo_insercion();
drop trigger if exists delivery_geo_fallos_sin_truncate on delivery_geo_fallos;
create trigger delivery_geo_fallos_sin_truncate before truncate on delivery_geo_fallos for each statement execute function envio_solo_insercion();

-- Anotar un intento rechazado. Solo el repartidor de ESE tramo (p_user) y un paso con geocerca; sin su tramo no escribe nada. Devuelve cuántas filas escribió (0 o 1).
create or replace function tramo_anotar_fuera(p_leg bigint, p_user uuid, p_step text, p_reason text, p_radius integer) returns integer language plpgsql as $$
declare l delivery_legs; d delivery_drivers; n integer := 0;
begin
  if p_step not in ('at_pickup', 'at_dropoff', 'returning', 'returned') or p_reason not in ('lejos', 'sin_ubicacion') then return 0; end if;
  -- Con el tramo bloqueado (dos toques a la vez no se pasan del tope ni del «uno por minuto»).
  select * into l from delivery_legs where id = p_leg for update;
  if not found or l.driver_id is null then return 0; end if;
  select * into d from delivery_drivers dd where dd.id = l.driver_id and (dd.business_id is not null or dd.kind = 'independent');   -- fijo o independiente: el tramo manda
  if d.user_id is distinct from p_user then return 0; end if;
  -- Tope total por tramo (como delivery_leg_contacts, 0290): pasado, no se anota más.
  if (select count(*) from delivery_geo_fallos f where f.leg_id = l.id) >= 50 then return 0; end if;
  with ins as (
    insert into delivery_geo_fallos (leg_id, operation_id, city_id, driver_id, actor_id, step, reason, radius_m)
    select l.id, l.operation_id, l.city_id, d.id, p_user, p_step, p_reason, case when p_radius between 1 and 100000 then p_radius end
     where not exists (select 1 from delivery_geo_fallos f where f.leg_id = l.id and f.step = p_step and f.reason = p_reason and f.at > now() - interval '1 minute')
    returning 1)
  select count(*)::int into n from ins;
  return n;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_semana_pausa', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao de cada semana quedó en pausa","en":"Your weekly Mandao was paused"}',
    '{"es":"Nuestro equipo puso en pausa tu Mandao de cada semana ({que}). No se te cobra nada mientras esté en pausa. Si tienes dudas, escríbenos desde Soporte.","en":"Our team paused your weekly Mandao ({que}). You are not charged while it is paused. If you have questions, write to us from Support."}'),
  ('mandao_semana_fin', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao de cada semana terminó","en":"Your weekly Mandao ended"}',
    '{"es":"Nuestro equipo terminó tu Mandao de cada semana ({que}). No se te cobra nada más por él. Si lo quieres, pide el Mandao otra vez y marca «Repetir cada semana». Si tienes dudas, escríbenos desde Soporte.","en":"Our team ended your weekly Mandao ({que}). You will not be charged for it anymore. If you want it, order the Mandao again and tick «Repeat every week». If you have questions, write to us from Support."}')
on conflict (key) do nothing;

commit;
