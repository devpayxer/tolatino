-- 1020 · 23 dic · Iglesias, Ig-1 e Ig-4 (docs/diseno/plan/iglesias-completa.md; decisión GV). Lo que la página dice sale solo si el lugar lo contestó, y los
-- horarios dicen la verdad del día:
--   · fe_settings.answers: lo que el lugar contestó en el panel (clave → respuesta). Lo que no está aquí no se contesta por él: la página dice «Pregúntales».
--   · fe_settings.sched_checked_on: el día en que el lugar puso o confirmó sus horarios («Actualizado el…»).
--   · fe_settings.stream_url: el enlace a su transmisión (solo sitios de video; nunca un enlace para dar: decisión GV 1). Sin reproductor propio.
--   · worship_times.end_min: la hora de fin, opcional (más de 1440 = termina pasada la medianoche).
--   · worship_dates: lo de una fecha (Semana Santa, Navidad): se suma a lo de siempre, lo reemplaza o dice que ese día no hay.
--   · aid_times: cuándo se da la ayuda (despensa, ropa) en un lugar que además tiene misas o cultos. Un lugar de solo ayuda usa su horario de siempre.
-- compatible: solo agrega columnas con valor de fábrica y dos tablas nuevas; el código anterior sigue leyendo lo suyo. Vuelta atrás: quitarlas. Repetible;
-- nada se borra (removed_at).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table fe_settings add column if not exists answers jsonb not null default '{}'::jsonb;
alter table fe_settings add column if not exists sched_checked_on date;
alter table fe_settings add column if not exists stream_url text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fe_settings_answers_ok') then
    alter table fe_settings add constraint fe_settings_answers_ok check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 2000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'fe_settings_stream_ok') then
    alter table fe_settings add constraint fe_settings_stream_ok check (stream_url is null or (stream_url ~ '^https://' and char_length(stream_url) <= 300));
  end if;
end $$;
-- «Sin papeles» era un sí del lugar: queda contestado. Un «no» de fábrica no lo contestó nadie.
update fe_settings set answers = answers || '{"papeles":"no"}'::jsonb where sinid and not answers ? 'papeles';
-- «Cada cuánto»: solo lo que el lugar cambió. «Una vez por semana» era el valor de fábrica y no se sabe si alguien lo eligió: queda sin contestar.
update fe_settings set answers = answers || jsonb_build_object('freq', freq) where freq <> 'semana' and not answers ? 'freq';

alter table worship_times add column if not exists end_min smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'worship_times_fin_ok') then
    alter table worship_times add constraint worship_times_fin_ok check (end_min is null or (end_min > start_min and end_min <= start_min + 720));
  end if;
end $$;

create table if not exists worship_dates (
  id bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  on_date date not null,                                             -- fecha de la ciudad
  mode text not null check (mode in ('suma', 'solo', 'sin')),        -- además de lo de siempre · solo esto ese día · ese día no hay
  start_min smallint check (start_min between 0 and 1439),
  end_min smallint,
  label jsonb not null check (char_length(label->>'es') between 2 and 40 and char_length(coalesce(label->>'en', '')) <= 40),
  lang text not null default 'es' check (lang in ('es', 'en', 'bil', 'otro')),
  kind text not null default 'culto' check (kind in ('misa', 'culto', 'grupo', 'oracion')),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint worship_dates_hora_ok check ((mode = 'sin') = (start_min is null) and (end_min is null or (start_min is not null and end_min > start_min and end_min <= start_min + 720)))
);
create index if not exists worship_dates_negocio_idx on worship_dates (business_id, on_date) where removed_at is null;
create index if not exists worship_dates_ciudad_idx on worship_dates (city_id, on_date) where removed_at is null;
create unique index if not exists worship_dates_uno_idx on worship_dates (business_id, on_date, coalesce(start_min, -1), kind) where removed_at is null;

create table if not exists aid_times (
  id bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  city_id text not null references cities (id),
  what text not null check (what in ('despensa', 'ropa')),
  dow smallint not null check (dow between 0 and 6),                 -- 0 = domingo
  start_min smallint not null check (start_min between 0 and 1439),
  end_min smallint not null check (end_min between 1 and 1440),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint aid_times_orden check (end_min > start_min)
);
create index if not exists aid_times_negocio_idx on aid_times (business_id) where removed_at is null;
create index if not exists aid_times_ciudad_idx on aid_times (city_id, what, dow) where removed_at is null;
create unique index if not exists aid_times_uno_idx on aid_times (business_id, what, dow, start_min) where removed_at is null;

select tolatino_privilegios();
commit;
