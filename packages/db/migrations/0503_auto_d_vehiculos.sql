-- 0503 · 21 dic · Auto, mandato D (la cuenta del dueño del carro), pieza D-1 Base (docs/diseno/plan/auto-d.md con sus 24 cambios de la revisión).
--   · operations.vehicle_id: el vehículo de la persona en su cita (nulo en las que no tienen). Tabla grande: la columna va sola y la FK aparte,
--     «not valid» (la 0505 la valida en su propia transacción). La pertenencia vehículo-persona la comprueba el código al escribir (insert … select …
--     from user_vehicles where id = $ and user_id = $; cambio 3), nunca una FK compuesta ni un disparador inmediato (la fusión mueve tabla por tabla).
--     El relleno de las citas de antes NO va aquí (cambio 14): lo hace el barrido central por tandas (lib/vehiculos.ts rellenarVehiculoCitas).
--   · user_vehicles: casa rodante (r) y tráiler (t) en size y veh_type; checks en dos pasos (not valid aquí, validate en la 0505). Los talleres
--     que ya marcaron «Casa rodante» suman r y t a su compatibilidad (category_attrs.veh).
--   · vehicle_odometer (lecturas de millaje: la persona, el taller al recibir el carro, la cita), vehicle_services («Lo hice yo») y vehicle_reminders
--     (recordatorios por tiempo o millas). SIN RLS, igual que user_vehicles (cambio 1): el aislamiento es «where user_id = sesión» en
--     lib/vehiculos.ts y el guardián vehiculoSoloSuyo. Sin disparador de solo inserción (cambio 2): el odómetro lleva removed_at (la purga y la
--     fusión lo alcanzan) y «solo inserta» lo vigila el guardián en el código. operation_id va como bigint SIN FK a operations (cambio 15: una
--     FK hacia la tabla grande tomaría su candado); source_line_id sí con FK a estimate_lines (no es grande).
--   · Índices de las tablas nuevas (vacías) aquí, normales (cambio 13): los únicos parciales del cambio 18 y el del barrido por next_check_on
--     (cambio 19: lo que llegue primero entre la fecha y las millas estimadas, lo recalcula lib/vehiculos.ts). Cada tabla con su índice por persona
--     (archivoPorPersonaConIndice). El de operations (vehicle_id) va concurrente en la 0504.
--   · relleno_progreso: el avance de un relleno por tandas del barrido (cursor por id; se apaga solo al terminar). Sin datos de personas.
--   · Plantillas de aviso (cambio 22): cita_trabajando, cita_entregada, cita_eta y est_espera como sus hermanas (tx, sin pref, sms «sin_push»);
--     veh_recordatorio y veh_retiro con pref «veh» y sin SMS («nunca»).
--   · Configuración (Hogar y Auto): veh_recordatorios (interruptor), intervalos por omisión con sus límites y la hora local de los avisos del
--     barrido (cambio 16: nunca fuera de 7-21).
--
-- compatible: solo agrega una columna nula, tablas y llaves nuevas, y amplía dos checks; la app anterior no las lee ni las escribe.
-- Vuelta atrás: la app anterior las ignora; pueden quedarse. Para quitarlas: drop constraint operations_vehicle_fk, drop column operations.vehicle_id,
-- drop de las cuatro tablas nuevas, volver los dos checks de user_vehicles a sus listas de antes (si no hay filas r o t) y borrar las seis
-- plantillas y las siete llaves (nadie las usa todavía).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- Casa rodante (r) y tráiler (t).
alter table user_vehicles drop constraint if exists user_vehicles_size_check;
alter table user_vehicles add constraint user_vehicles_size_check check (size in ('c', 's', 'v', 'm', 'd', 'r', 't')) not valid;
alter table user_vehicles drop constraint if exists user_vehicles_veh_type_check;
alter table user_vehicles add constraint user_vehicles_veh_type_check check (veh_type in ('c', 's', 'm', 'd', 'r', 't')) not valid;
-- Los talleres que ya marcaron «Casa rodante» en sus tipos de vehículo (esp.tipos_veh) atienden r y t (lib/catalogo-sub-comun.ts VEH_COMPAT): su lista
-- de compatibilidad (category_attrs.veh) los suma. Solo los que tienen lista (sin lista = atienden todos). Repetible: solo los que aún no los tienen.
update businesses set category_attrs = jsonb_set(category_attrs, '{veh}', (category_attrs->'veh') || '["r", "t"]'::jsonb), updated_at = now()
 where category_attrs->'esp'->'tipos_veh' ? 'rodante' and jsonb_typeof(category_attrs->'veh') = 'array' and not (category_attrs->'veh' ? 'r');

create table if not exists vehicle_odometer (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users (id),
  vehicle_id    uuid not null references user_vehicles (id),
  city_id       text references cities (id),
  miles         integer not null check (miles between 0 and 2000000),
  at            timestamptz not null default now(),
  source        text not null check (source in ('user', 'taller', 'cita')),
  operation_id  bigint,                                   -- la cita (sin FK: operations es grande)
  created_at    timestamptz not null default now(),
  removed_at    timestamptz
);
create index if not exists vehicle_odometer_user_idx on vehicle_odometer (user_id, id);
create index if not exists vehicle_odometer_veh_idx on vehicle_odometer (vehicle_id, at desc);
create unique index if not exists vehicle_odometer_op_uno on vehicle_odometer (operation_id, source) where operation_id is not null;

create table if not exists vehicle_services (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users (id),
  vehicle_id    uuid not null references user_vehicles (id),
  city_id       text references cities (id),
  done_on       date not null,
  miles         integer check (miles between 0 and 2000000),
  what          jsonb not null check (jsonb_typeof(what) = 'object' and char_length(coalesce(what->>'es', '')) between 1 and 80 and char_length(coalesce(what->>'en', '')) between 1 and 80),
  note          text check (note is null or char_length(note) <= 300),
  created_at    timestamptz not null default now(),
  removed_at    timestamptz
);
create index if not exists vehicle_services_user_idx on vehicle_services (user_id, id);
create index if not exists vehicle_services_veh_idx on vehicle_services (vehicle_id, done_on desc);

create table if not exists vehicle_reminders (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users (id),
  vehicle_id      uuid not null references user_vehicles (id),
  city_id         text references cities (id),
  kind            text not null check (kind in ('aceite', 'rotacion', 'inspeccion', 'recomendado', 'propio')),
  title           jsonb not null check (jsonb_typeof(title) = 'object' and char_length(coalesce(title->>'es', '')) between 1 and 80 and char_length(coalesce(title->>'en', '')) between 1 and 80),
  due_on          date,
  due_miles       integer check (due_miles between 0 and 2000000),
  every_months    smallint check (every_months between 1 and 60),
  every_miles     integer check (every_miles between 100 and 100000),
  source_line_id  bigint references estimate_lines (id),   -- la línea rechazada del estimado (el título va copiado: cambio 11)
  operation_id    bigint,                                  -- la cita que lo hizo nacer (sin FK: operations es grande)
  status          text not null default 'activo' check (status in ('activo', 'hecho', 'apagado')),
  cycle           integer not null default 0 check (cycle >= 0),
  snooze_until    date,
  notified_cycle  integer,
  notified_snooze date,
  next_check_on   date,                                    -- derivado (lib/vehiculos.ts recalcularProximo): lo que llegue primero, fecha o millas
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  removed_at      timestamptz
);
create index if not exists vehicle_reminders_user_idx on vehicle_reminders (user_id, vehicle_id);
create index if not exists vehicle_reminders_barrido_idx on vehicle_reminders (next_check_on) where status = 'activo' and removed_at is null;
create unique index if not exists vehicle_reminders_tipo_uno on vehicle_reminders (vehicle_id, kind) where status = 'activo' and removed_at is null and kind in ('aceite', 'rotacion', 'inspeccion');
create unique index if not exists vehicle_reminders_linea_uno on vehicle_reminders (source_line_id) where source_line_id is not null;

-- El avance de un relleno del barrido (sin datos de personas).
create table if not exists relleno_progreso (
  tarea       text primary key check (tarea ~ '^[a-z_]{3,40}$'),
  desde       bigint not null default 0,
  hecho_at    timestamptz,
  updated_at  timestamptz not null default now()
);
insert into relleno_progreso (tarea) values ('operations_vehicle_id') on conflict (tarea) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('cita_trabajando', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"Empezaron con tu carro","en":"Work on your car started"}',
    '{"es":"{negocio} empezó a trabajar en tu carro.","en":"{negocio} started working on your car."}'),
  ('cita_entregada', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"Tu carro está entregado","en":"Your car was handed over"}',
    '{"es":"{negocio} te entregó tu carro. Cita {num}: {monto}.","en":"{negocio} handed over your car. Booking {num}: {monto}."}'),
  ('cita_eta', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"Listo aprox.","en":"Ready about"}',
    '{"es":"{negocio}: tu carro estará listo aprox. a las {hora}.","en":"{negocio}: your car will be ready about {hora}."}'),
  ('est_espera', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"Te espera tu OK","en":"Waiting for your OK"}',
    '{"es":"{negocio} espera tu OK al estimado de la cita {num}.","en":"{negocio} is waiting for your OK on the estimate for booking {num}."}'),
  ('veh_recordatorio', 'tx', 'veh', false, 'nunca', true, false, 'cliente', false, '{"es":"Tu carro: {que}","en":"Your car: {que}"}',
    '{"es":"Ya toca: {que} de tu {carro}.","en":"It is time: {que} for your {carro}."}'),
  ('veh_retiro', 'tx', 'veh', false, 'nunca', true, false, 'cliente', false, '{"es":"Retiros del fabricante","en":"Manufacturer recalls"}',
    '{"es":"Hay retiros del fabricante para el modelo y año de tu {carro}. Mira qué hacer.","en":"There are manufacturer recalls for the model and year of your {carro}. See what to do."}')
on conflict (key) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('veh_recordatorios', 0, 1, 1, '{"es":"1 = sí · 0 = no","en":"1 = yes · 0 = no"}', 'hogar_auto', '{"es":"Recordatorios de tu carro","en":"Car reminders"}',
    '{"es":"1 = encendidos, 0 = apagados para todos. Cada persona puede apagarlos en Mi cuenta › Avisos.","en":"1 = on, 0 = off for everyone. Each person can turn them off in My account › Notifications."}', true, null, null, 60),
  ('veh_int_aceite_m', 1, 24, 6, '{"es":"meses","en":"months"}', 'hogar_auto', '{"es":"Cambio de aceite · cada cuántos meses","en":"Oil change · every how many months"}',
    '{"es":"Lo que llegue primero: estos meses o las millas.","en":"Whichever comes first: these months or the miles."}', true, null, null, 61),
  ('veh_int_aceite_mi', 1000, 20000, 5000, '{"es":"millas","en":"miles"}', 'hogar_auto', '{"es":"Cambio de aceite · cada cuántas millas","en":"Oil change · every how many miles"}',
    '{"es":"Lo que llegue primero: estas millas o los meses.","en":"Whichever comes first: these miles or the months."}', true, null, null, 62),
  ('veh_int_rot_m', 1, 24, 6, '{"es":"meses","en":"months"}', 'hogar_auto', '{"es":"Rotación de llantas · cada cuántos meses","en":"Tire rotation · every how many months"}',
    '{"es":"Lo que llegue primero: estos meses o las millas.","en":"Whichever comes first: these months or the miles."}', true, null, null, 63),
  ('veh_int_rot_mi', 1000, 20000, 6000, '{"es":"millas","en":"miles"}', 'hogar_auto', '{"es":"Rotación de llantas · cada cuántas millas","en":"Tire rotation · every how many miles"}',
    '{"es":"Lo que llegue primero: estas millas o los meses.","en":"Whichever comes first: these miles or the months."}', true, null, null, 64),
  ('veh_int_insp_m', 6, 24, 12, '{"es":"meses","en":"months"}', 'hogar_auto', '{"es":"Inspección del estado · cada cuántos meses","en":"State inspection · every how many months"}',
    '{"es":"En Pennsylvania, una vez al año.","en":"In Pennsylvania, once a year."}', true, null, null, 65),
  ('veh_recordatorio_hora', 7, 21, 10, '{"es":"hora (local)","en":"hour (local)"}', 'hogar_auto', '{"es":"Recordatorios del carro · a qué hora salen","en":"Car reminders · what hour they go out"}',
    '{"es":"Hora de la ciudad de la persona (7 a 21). Lo que vence de noche espera a esta hora.","en":"Hour in the person''s city (7 to 21). What comes due at night waits for this hour."}', true, null, null, 66)
on conflict (key) do nothing;

-- La cita guarda el vehículo (columna sola; la FK aparte y «not valid»). AL FINAL (revisión de D, hallazgo 6): el «add column» toma ACCESS EXCLUSIVE sobre
-- operations hasta el commit; aquí ese candado dura solo estas dos sentencias (nada después espera otro candado mientras pedidos, citas y cobros hacen
-- cola), y con un tope de espera más corto (2 s): si choca, la migración entera se deshace y migrar.sh la reintenta.
set local lock_timeout = '2s';
alter table operations add column if not exists vehicle_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_vehicle_fk') then
    alter table operations add constraint operations_vehicle_fk foreign key (vehicle_id) references user_vehicles (id) not valid;
  end if;
end $$;

select tolatino_privilegios();
commit;
