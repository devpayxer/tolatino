-- 0841 · 23 dic · Hogar H-7, Mi casa: los recordatorios. Como vehicle_reminders (0503), sin millas: una fecha, un ciclo y un aplazamiento; cada ciclo avisa una vez.
--   · kind 'equipo' = la tarea de un equipo (home_equipment_kinds.task); 'propio' = lo que la persona escribió. Uno activo por equipo.
--   · Nada se crea solo: la app lo propone y la persona lo enciende.
--   · Dos ajustes del Super Admin: el interruptor y la hora (del lugar) desde la que se avisa.
-- compatible: tabla nueva y dos ajustes nuevos.
-- Vuelta atrás: drop table home_reminders.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists home_reminders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users (id),
  home_id          uuid not null,
  equipment_id     uuid,
  city_id          text references cities (id),
  kind             text not null check (kind in ('equipo', 'propio')),
  title            jsonb not null check (jsonb_typeof(title) = 'object' and char_length(coalesce(title->>'es', '')) between 1 and 80 and char_length(coalesce(title->>'en', '')) between 1 and 80),
  due_on           date not null,
  every_months     smallint check (every_months between 1 and 120),
  status           text not null default 'activo' check (status in ('activo', 'hecho', 'apagado')),
  cycle            int not null default 0 check (cycle >= 0),
  snooze_until     date,
  notified_cycle   int,
  notified_snooze  date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  removed_at       timestamptz,
  constraint home_reminders_su_casa foreign key (home_id, user_id) references user_homes (id, user_id) on update cascade deferrable initially deferred,
  constraint home_reminders_su_equipo foreign key (equipment_id, home_id) references home_equipment (id, home_id),
  constraint home_reminders_de_equipo check ((kind = 'equipo') = (equipment_id is not null))
);
create unique index if not exists home_reminders_equipo_uno on home_reminders (equipment_id) where status = 'activo' and removed_at is null and equipment_id is not null;
create index if not exists home_reminders_barrido_idx on home_reminders ((coalesce(snooze_until, due_on)))
  where status = 'activo' and removed_at is null and (notified_cycle is distinct from cycle or notified_snooze is distinct from snooze_until); -- lo ya avisado sale del índice
create index if not exists home_reminders_casa_idx on home_reminders (user_id, home_id);
revoke delete on home_reminders from tolatino_app;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('casa_recordatorio', 'tx', 'casa', false, 'nunca', true, false, 'cliente', false, '{"es":"Tu casa: {que}","en":"Your home: {que}"}', '{"es":"Ya toca: {que}.","en":"It is time: {que}."}')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('casa_recordatorios', 0, 1, 1, '{"es":"1 = sí · 0 = no","en":"1 = yes · 0 = no"}', 'hogar_auto', '{"es":"Recordatorios de tu casa","en":"Home reminders"}',
    '{"es":"1 = encendidos, 0 = apagados para todos. Cada persona puede apagarlos en Mi cuenta › Avisos.","en":"1 = on, 0 = off for everyone. Each person can turn them off in My account › Notifications."}', true, null, null, 70),
  ('casa_recordatorio_hora', 7, 21, 10, '{"es":"hora (local)","en":"hour (local)"}', 'hogar_auto', '{"es":"Recordatorios de la casa · a qué hora salen","en":"Home reminders · what hour they go out"}',
    '{"es":"Hora de la ciudad de la persona (7 a 21). Lo que vence de noche espera a esta hora.","en":"Hour in the person''s city (7 to 21). What comes due at night waits for this hour."}', true, null, null, 71)
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
