-- 1101 · Vida Nocturna (docs/diseno/plan/noche-completa.md · No-8 y S9): el programa de cada noche (quién toca, fijo por día o de una fecha, y su
-- evento de To'Latino), «Después de cierta hora» a la hora que elija el local (de 9 PM a 2 AM) y la tarjeta que se recalcula cuando cambian los días
-- especiales. Nada se borra (removed_at). Repetible.
-- compatible: una tabla nueva que la app anterior no lee, un check más ancho (lo que ella escribe sigue valiendo) y dos disparadores que solo piden
-- recalcular la tarjeta.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- Un programa es de una fecha (night) o fijo de un día de la semana (dow), nunca los dos. El de una fecha gana al fijo de ese día (lib/noche.ts).
create table if not exists night_program (
  id bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  night date,
  dow smallint check (dow is null or dow between 0 and 6),
  artist jsonb not null check (jsonb_typeof(artist) = 'object' and char_length(btrim(coalesce(artist->>'es', ''))) between 2 and 60 and char_length(coalesce(artist->>'en', '')) <= 60),
  note jsonb check (note is null or (jsonb_typeof(note) = 'object' and char_length(coalesce(note->>'es', '')) <= 80 and char_length(coalesce(note->>'en', '')) <= 80)),
  event_id bigint references events (id),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check ((night is null) <> (dow is null))
);
create index if not exists night_program_negocio_idx on night_program (business_id) where removed_at is null;
create index if not exists night_program_ciudad_idx on night_program (city_id, night) where removed_at is null;
create unique index if not exists night_program_fecha_unico on night_program (business_id, night) where removed_at is null and night is not null;
create unique index if not exists night_program_dia_unico on night_program (business_id, dow) where removed_at is null and dow is not null;

-- «Después de»: de 9 PM (540) a 2 AM (840), cada 30 minutos. Antes, solo 11 PM o 12 AM.
-- contraer: el check nuevo admite todo lo que admitía el anterior (660 y 720); la app anterior sigue escribiendo igual.
alter table noche_settings drop constraint if exists noche_settings_after_min_check;
alter table noche_settings add constraint noche_settings_after_min_check check (after_min is null or (after_min between 540 and 840 and after_min % 30 = 0));

-- La tarjeta del buscador («Hoy: cover $10…») se deriva de la noche: si el local cambia un día especial o su cierre temporal, el barrido la rehace
-- (derived_night = null), sin esperar a las 6 AM.
create or replace function noche_horario_cambio() returns trigger language plpgsql as $$
begin
  update noche_settings set derived_night = null
   where business_id = (case when tg_table_name = 'businesses' then to_jsonb(new)->>'id' else to_jsonb(new)->>'business_id' end) and derived_night is not null;
  return null;
end $$;
drop trigger if exists noche_dias_especiales on special_hours;
create trigger noche_dias_especiales after insert or update on special_hours for each row execute function noche_horario_cambio();
drop trigger if exists noche_cierre_temporal on businesses;
create trigger noche_cierre_temporal after update of temp_closed_until on businesses for each row
  when (old.temp_closed_until is distinct from new.temp_closed_until) execute function noche_horario_cambio();

select tolatino_privilegios();
commit;
