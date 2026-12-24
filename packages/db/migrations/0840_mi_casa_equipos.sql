-- 0840 · 23 dic · Hogar H-7, Mi casa: los equipos de la casa y «Lo hice yo».
--   · home_equipment_kinds: qué equipos hay y cada cuántos meses se suele revisar cada uno (dato, no código; nulo = no se propone nada).
--   · home_equipment: los de una casa de la persona. Sin número de serie. Quitar no borra (removed_at).
--   · home_services: lo que la persona anotó (lo hizo ella o alguien fuera de To'Latino).
--   La llave (casa, persona) se comprueba al cerrar la transacción: fusionar dos cuentas mueve cada tabla por su lado.
--   Son datos personales sin RLS, como los del vehículo: el aislamiento es el código (lib/mi-casa.ts, guardián casaSoloSuya).
-- compatible: tablas nuevas, un control al nacer un plan (que ya se cumple) y una restricción única sobre user_homes que ya se cumple (id es la llave).
-- Vuelta atrás: drop trigger plan_subscriptions_casa_viva on plan_subscriptions; drop table home_services, home_equipment, home_equipment_kinds.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create unique index if not exists user_homes_id_persona on user_homes (id, user_id);

-- El día de hoy donde vive la persona (la hora del este si no ha dicho su ciudad).
create or replace function hoy_de_persona(p_user uuid) returns date language sql stable as $$
  select (now() at time zone coalesce((select ci.timezone from users u join cities ci on ci.id = u.home_city_id where u.id = p_user), 'America/New_York'))::date
$$;

create table if not exists home_equipment_kinds (
  key           text primary key check (key ~ '^[a-z_]{2,30}$'),
  name          jsonb not null check (coalesce(name->>'es', '') <> '' and coalesce(name->>'en', '') <> ''),
  task          jsonb check (task is null or coalesce(task->>'es', '') <> '' and coalesce(task->>'en', '') <> ''),
  every_months  smallint check (every_months between 1 and 120),
  busca         text,
  sort          smallint not null default 100,
  active        boolean not null default true,
  constraint home_equipment_kinds_tarea check ((task is null) = (every_months is null))
);
insert into home_equipment_kinds (key, name, task, every_months, busca, sort) values
  ('calefaccion', '{"es":"Calefacción","en":"Heating"}', '{"es":"Revisar la calefacción","en":"Check the heating"}', 12, 'calefacción', 10),
  ('aire', '{"es":"Aire acondicionado","en":"Air conditioner"}', '{"es":"Revisar el aire acondicionado","en":"Check the air conditioner"}', 12, 'aire acondicionado', 20),
  ('filtro', '{"es":"Filtro de aire","en":"Air filter"}', '{"es":"Cambiar el filtro de aire","en":"Change the air filter"}', 3, 'aire acondicionado', 30),
  ('calentador', '{"es":"Calentador de agua","en":"Water heater"}', '{"es":"Revisar el calentador de agua","en":"Check the water heater"}', 12, 'calentador de agua', 40),
  ('detector', '{"es":"Detector de humo o gas","en":"Smoke or gas detector"}', '{"es":"Probar el detector y sus baterías","en":"Test the detector and its batteries"}', 6, 'electricista', 50),
  ('refrigerador', '{"es":"Refrigerador","en":"Refrigerator"}', null, null, 'reparación de electrodomésticos', 60),
  ('estufa', '{"es":"Estufa u horno","en":"Stove or oven"}', null, null, 'reparación de electrodomésticos', 70),
  ('lavaplatos', '{"es":"Lavaplatos","en":"Dishwasher"}', null, null, 'reparación de electrodomésticos', 80),
  ('lavadora', '{"es":"Lavadora","en":"Washer"}', null, null, 'reparación de electrodomésticos', 90),
  ('secadora', '{"es":"Secadora","en":"Dryer"}', '{"es":"Limpiar el ducto de la secadora","en":"Clean the dryer vent"}', 12, 'limpieza de ductos', 100),
  ('bomba', '{"es":"Bomba de agua o de sótano","en":"Well or sump pump"}', '{"es":"Probar la bomba","en":"Test the pump"}', 12, 'plomero', 110),
  ('techo', '{"es":"Techo y canaletas","en":"Roof and gutters"}', '{"es":"Limpiar las canaletas","en":"Clean the gutters"}', 6, 'canaletas', 120),
  ('chimenea', '{"es":"Chimenea","en":"Chimney"}', '{"es":"Revisar y limpiar la chimenea","en":"Inspect and clean the chimney"}', 12, 'chimenea', 130),
  ('puerta_garaje', '{"es":"Puerta del garaje","en":"Garage door"}', null, null, 'puerta de garaje', 140),
  ('otro', '{"es":"Otro","en":"Other"}', null, null, null, 900)
on conflict (key) do update set name = excluded.name, task = excluded.task, every_months = excluded.every_months, busca = excluded.busca, sort = excluded.sort;

create table if not exists home_equipment (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users (id),
  home_id         uuid not null,
  city_id         text references cities (id),
  kind            text not null references home_equipment_kinds (key),
  name            text check (char_length(name) between 1 and 60),
  brand           text check (char_length(brand) between 1 and 40),
  model           text check (char_length(model) between 1 and 40),
  year            smallint check (year between 1950 and 2100),
  warranty_until  date,
  note            text check (char_length(note) <= 300),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  removed_at      timestamptz,
  constraint home_equipment_su_casa foreign key (home_id, user_id) references user_homes (id, user_id) deferrable initially deferred
);
create index if not exists home_equipment_casa_idx on home_equipment (user_id, home_id) where removed_at is null;
create index if not exists home_equipment_persona_idx on home_equipment (user_id, id); -- exportar, fusionar y borrar la cuenta
create unique index if not exists home_equipment_id_casa on home_equipment (id, home_id);

create table if not exists home_services (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users (id),
  home_id       uuid not null,
  equipment_id  uuid,
  city_id       text references cities (id),
  done_on       date not null,
  what          text not null check (char_length(what) between 1 and 80),
  cost_cents    int check (cost_cents between 0 and 100000000),
  note          text check (char_length(note) <= 300),
  created_at    timestamptz not null default now(),
  removed_at    timestamptz,
  constraint home_services_su_casa foreign key (home_id, user_id) references user_homes (id, user_id) deferrable initially deferred,
  constraint home_services_su_equipo foreign key (equipment_id, home_id) references home_equipment (id, home_id)
);
create index if not exists home_services_casa_idx on home_services (home_id, done_on desc, id desc) where removed_at is null;
create index if not exists home_services_persona_idx on home_services (user_id, id);
revoke delete on home_equipment, home_services from tolatino_app;

-- Un plan no nace en una casa que se está quitando: el alta del plan bloquea la casa y quitarCasa (lib/mi-casa.ts) la espera y ve el plan.
create or replace function plan_casa_viva() returns trigger language plpgsql as $$
begin
  if new.home_id is not null then
    perform 1 from user_homes where id = new.home_id and user_id = new.user_id and removed_at is null for share;
    if not found then raise exception 'plan_casa_quitada' using errcode = '23514', constraint = 'plan_casa_viva'; end if;
  end if;
  return new;
end $$;
drop trigger if exists plan_subscriptions_casa_viva on plan_subscriptions;
create trigger plan_subscriptions_casa_viva before insert on plan_subscriptions for each row execute function plan_casa_viva();

select tolatino_privilegios();
commit;
