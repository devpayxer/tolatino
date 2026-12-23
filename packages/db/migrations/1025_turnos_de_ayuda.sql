-- 1025 · 23 dic · Iglesias, Ig-6: el turno para la ayuda de un lugar (docs/diseno/plan/iglesias-completa.md; decisión GV 2). Un apodo y para cuántas personas; nada más.
--   · aid_slots: los cupos de un día de ayuda (aid_times manda en el día y la hora): cada cuántos minutos, cuántos por hora y si están encendidos.
--   · aid_day_state: ese día el lugar cerró o se acabó, desde qué hora, y hasta cuándo eligen primero quienes perdieron su turno. worship_dates sigue siendo solo de misas y cultos.
--   · aid_turns: el turno. No hay columna para apellido, teléfono, documento, dirección, ingresos, estatus, motivo ni notas. purge_at = la fecha del turno + 7.
--   · aid_turn_again: solo para la persona, desde cuándo puede volver y hasta cuándo elige primero.
--   · aid_turn_opens: qué miembro del lugar abrió la lista y cuándo (solo inserción). aid_turn_counts: cuántos turnos hubo un día; de 1 a 4 no se guarda el número.
--   · business_members.aid_list: el permiso propio para abrir la lista, apagado de fábrica para todos.
--   · RLS (packages/db/rls.json, política «turno»): aid_turns y aid_turn_again las leen su dueño y el sistema; el equipo y el negocio, nunca. Lo del negocio pasa por las funciones de 1026.
--   · El interruptor iglesias.turnos, por ciudad, apagado.
-- compatible: tablas nuevas, una columna con valor de fábrica y un interruptor apagado; la app anterior no los usa. Vuelta atrás: apagar el interruptor. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('iglesias.turnos', false, true, 'Ig-6 (GV 2) · Turnos para la ayuda de un lugar. Apagado de fábrica; por ciudad.')
on conflict (key) do nothing;

create table if not exists aid_slots (
  aid_time_id bigint primary key references aid_times (id),
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  slot_min smallint not null default 30 check (slot_min in (15, 20, 30, 60)),
  per_hour smallint not null default 12 check (per_hour between 1 and 240),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aid_slots_enteros check (per_hour * slot_min % 60 = 0)   -- en cada turno cabe un número entero
);
create index if not exists aid_slots_negocio_idx on aid_slots (business_id) where active;

create table if not exists aid_day_state (
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  on_date date not null,                                               -- fecha de la ciudad
  state text not null check (state in ('cerrado', 'acabo', 'abierto')),   -- abierto = se cerró y se volvió a abrir
  from_min smallint not null default 0 check (from_min between 0 and 1439),
  priority_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (business_id, on_date)
);

create table if not exists aid_turns (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  on_date date not null,
  at_min smallint not null check (at_min between 0 and 1439),
  user_id uuid references users (id),                                  -- nulo si lo apuntó el lugar
  nick text not null check (char_length(nick) between 2 and 20 and nick !~ '[0-9@/:]'),
  people smallint not null check (people between 1 and 12),
  status text not null default 'vivo' check (status in ('vivo', 'llego', 'cancelado', 'cerrado', 'vencido')),   -- cerrado = lo soltó el lugar
  notice text check (notice in ('cambio')),                            -- aviso por salir
  notice_at timestamptz,
  reminded_at timestamptz,
  purge_at date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aid_turns_purga check (purge_at = on_date + 7),
  constraint aid_turns_aviso check (notice is null or user_id is not null)
);
create unique index if not exists aid_turns_uno_idx on aid_turns (user_id) where status = 'vivo' and user_id is not null;
create index if not exists aid_turns_dia_idx on aid_turns (business_id, on_date, at_min);
create index if not exists aid_turns_persona_idx on aid_turns (user_id) where user_id is not null;
create index if not exists aid_turns_purga_idx on aid_turns (purge_at);
create index if not exists aid_turns_vivos_idx on aid_turns (on_date) where status = 'vivo';
create index if not exists aid_turns_aviso_idx on aid_turns (notice_at) where notice is not null;

create table if not exists aid_turn_again (
  user_id uuid not null references users (id),
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  again_on date,
  priority_until timestamptz,
  made_at timestamptz not null default now(),
  primary key (user_id, business_id),
  constraint aid_turn_again_algo check (again_on is not null or priority_until is not null),
  constraint aid_turn_again_tope check ((again_on is null or again_on <= (made_at at time zone 'UTC')::date + 31) and (priority_until is null or priority_until <= made_at + interval '24 hours'))
);
create index if not exists aid_turn_again_negocio_idx on aid_turn_again (business_id);

create table if not exists aid_turn_opens (
  id bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  user_id uuid not null references users (id),                         -- quien la abrió (del lugar), nunca de quién es un turno
  what text not null default 'lista' check (what in ('lista', 'imprimir')),
  opened_at timestamptz not null default now()
);
create index if not exists aid_turn_opens_negocio_idx on aid_turn_opens (business_id, opened_at desc);
create index if not exists aid_turn_opens_persona_idx on aid_turn_opens (user_id);

create or replace function aid_turn_opens_solo_insercion() returns trigger language plpgsql as $$
begin raise exception 'aid_turn_opens es solo de inserción'; end $$;
drop trigger if exists aid_turn_opens_solo_insercion on aid_turn_opens;
create trigger aid_turn_opens_solo_insercion before update or delete on aid_turn_opens for each row execute function aid_turn_opens_solo_insercion();

create table if not exists aid_turn_counts (
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  on_date date not null,
  n integer check (n = 0 or n >= 5),                                   -- nulo = de 1 a 4: el número no se guarda
  made_at timestamptz not null default now(),
  primary key (business_id, on_date)
);

alter table business_members add column if not exists aid_list boolean not null default false;
-- Quien deja de estar activo o pierde el panel pierde también este permiso: si vuelve, se lo tienen que dar otra vez.
create or replace function miembro_sin_lista_de_ayuda() returns trigger language plpgsql as $$
begin
  if new.status <> 'active' or new.panel_off_at is not null or new.user_id is distinct from old.user_id then new.aid_list := false; end if;
  return new;
end $$;
drop trigger if exists miembro_sin_lista_de_ayuda on business_members;
create trigger miembro_sin_lista_de_ayuda before update on business_members for each row when (old.aid_list or new.aid_list) execute function miembro_sin_lista_de_ayuda();

alter table aid_turns enable row level security;
alter table aid_turns force row level security;
drop policy if exists acceso on aid_turns;
create policy acceso on aid_turns to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false));
alter table aid_turn_again enable row level security;
alter table aid_turn_again force row level security;
drop policy if exists acceso on aid_turn_again;
create policy acceso on aid_turn_again to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false));

select tolatino_privilegios();
commit;
