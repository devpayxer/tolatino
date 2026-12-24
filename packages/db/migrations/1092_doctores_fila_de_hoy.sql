-- 1092 · 24 dic · Doctores (DO-4): la fila de hoy de una clínica sin cita (lib/salud-fila.ts).
--   Quién apartó un lugar, dónde y para qué servicio es un dato de salud: tabla propia, con RLS, y la fila se borra al pasar el día (GL). El consultorio la enciende; nace apagada.
--
-- compatible: una columna con valor de fábrica, una tabla, su política y dos plantillas nuevas; la app anterior no las nombra. Repetible.
-- Vuelta atrás: drop table health_queue; la columna y las plantillas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table health_settings add column if not exists walk_queue boolean not null default false;

create table if not exists health_queue (
  id          bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  day         date not null,                          -- el día del consultorio
  n           integer not null check (n >= 1),        -- su número de hoy: el lugar en la fila
  user_id     uuid references users (id),             -- null = llegó sin la app: le dieron el número en el mostrador
  item_id     bigint references items (id),
  people      smallint not null default 1 check (people between 1 and 4),
  status      text not null default 'coming' check (status in ('coming', 'here', 'called', 'done', 'gone', 'left')),
  created_at  timestamptz not null default now(),
  near_at     timestamptz,                            -- cuándo se le avisó que falta poco
  called_at   timestamptz,
  unique (business_id, day, n)
);
create unique index if not exists health_queue_una on health_queue (user_id) where status in ('coming', 'here', 'called');
create index if not exists health_queue_user_id_archivo_idx on health_queue (user_id, id);
create index if not exists health_queue_dia on health_queue (day);
create index if not exists health_queue_item on health_queue (item_id);

alter table health_queue enable row level security;
alter table health_queue force row level security;
drop policy if exists acceso on health_queue;
create policy acceso on health_queue to tolatino_app
  using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_turno_cerca', 'crit', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Ya casi te toca","en":"Almost your turn"}',
    '{"es":"Falta poco para tu turno. Abre la app para ver tu lugar.","en":"Your turn is coming up. Open the app to see your place."}'),
  ('sal_turno', 'crit', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Es tu turno","en":"It is your turn"}',
    '{"es":"Te están llamando. Pasa al mostrador.","en":"You are being called. Please go to the front desk."}')
on conflict (key) do nothing;  -- «crit»: quien está en la sala de espera de noche también se entera

select tolatino_privilegios();
commit;
