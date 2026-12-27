-- 1091 · 24 dic · Doctores (DO-3): la lista de espera de un día lleno (lib/salud-espera.ts).
--   Quién espera, en qué consultorio, por cuál servicio y qué día: es un dato de salud. Tabla propia, con RLS, y la fila se borra al pasar el día (GL).
--
-- compatible: una tabla, su política y una plantilla nuevas; la app anterior no las nombra. Repetible.
-- Vuelta atrás: drop table health_waits; la plantilla puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists health_waits (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users (id),
  business_id text not null references businesses (id),
  item_id     bigint not null references items (id),
  member_id   uuid references business_members (id),   -- null = con cualquiera
  day         date not null,
  asked_at    timestamptz not null default now(),
  notified_at timestamptz,
  checked_at  timestamptz,                            -- la última vez que el barrido miró ese día (para ir por turnos)
  unique (user_id, business_id, day)
);
create index if not exists health_waits_fila on health_waits (business_id, day, asked_at);
create index if not exists health_waits_dia on health_waits (day);
create index if not exists health_waits_item on health_waits (item_id);
create index if not exists health_waits_member on health_waits (member_id) where member_id is not null;
create index if not exists health_waits_user_id_archivo_idx on health_waits (user_id, id);

alter table health_waits enable row level security;
alter table health_waits force row level security;
drop policy if exists acceso on health_waits;
create policy acceso on health_waits to tolatino_app
  using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_hora_libre', 'tx', 'cit', false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Se liberó una hora","en":"A time opened up"}',
    '{"es":"Se liberó una hora el día que esperabas. Entra pronto para pedirla.","en":"A time opened up on the day you were waiting for. Open the app soon to request it."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
