-- 0508 · 21 dic · Auto, mandato D (D-4, cambio 20 de la revisión de docs/diseno/plan/auto-d.md): el registro propio de los retiros que ya vio cada
-- vehículo, para avisar SOLO lo nuevo (vehicle_recalls se borra y se vuelve a cargar entero cada mes: loaded_at no sirve para decir «nuevo").
--   · vehicle_recall_seen (vehicle_id, campaign): solo inserción. La llave es el vehículo y la campaña (cambio 9: sin user_id, una fusión no la
--     repite). notified = false es la línea base (ya existía cuando se vio: se ve en la tarjeta y no se avisa); true = salió su aviso.
--     Una fila «#año|marca|modelo» marca la línea base de ese modelo y año (un vehículo editado vuelve a tomar la suya, sin avisar).
--   · veh_retiros_corrida: el avance del barrido de retiros (una fila): qué carga de NHTSA va y por dónde va (cursor por id del vehículo). Sin
--     datos de personas.
-- compatible: tablas nuevas que la app anterior no lee. Vuelta atrás: nada que deshacer (la app anterior las ignora). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists vehicle_recall_seen (
  vehicle_id  uuid not null references user_vehicles (id),
  campaign    text not null check (char_length(campaign) between 1 and 40),
  user_id     uuid not null references users (id),
  city_id     text references cities (id),
  notified    boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (vehicle_id, campaign)
);
create index if not exists vehicle_recall_seen_user_idx on vehicle_recall_seen (user_id, vehicle_id);

create table if not exists veh_retiros_corrida (
  id         smallint primary key check (id = 1),
  load_id    bigint not null,
  cursor_id  uuid,
  done_at    timestamptz,
  updated_at timestamptz not null default now()
);

select tolatino_privilegios();
commit;
