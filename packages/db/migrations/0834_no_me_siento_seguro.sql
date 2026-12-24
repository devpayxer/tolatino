-- 0834 · 23 dic · Hogar H-3: «No me siento seguro» durante una visita a casa.
--   · safety_reports: quién lo tocó, en qué cita, de qué lado y con qué caso de Soporte. Uno por persona y cita: tocarlo dos veces no abre dos casos.
--   · Lo ven solo quien reporta y el equipo (RLS, política «persona»). A la otra parte no se le avisa ni se le enseña nada. Solo inserción.
-- compatible: tabla nueva.
-- Vuelta atrás: drop table safety_reports.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists safety_reports (
  id               bigint generated always as identity primary key,
  operation_id     bigint not null references operations (id),
  user_id          uuid not null references users (id),
  city_id          text not null references cities (id),
  side             text not null check (side in ('client', 'member')),
  support_case_id  bigint not null references support_cases (id),
  created_at       timestamptz not null default now(),
  constraint safety_reports_uno unique (operation_id, user_id)
);
create index if not exists safety_reports_persona_idx on safety_reports (user_id);
create index if not exists safety_reports_caso_idx on safety_reports (support_case_id);
revoke update, delete on safety_reports from tolatino_app;

alter table safety_reports enable row level security;
alter table safety_reports force row level security;
drop policy if exists acceso on safety_reports;
create policy acceso on safety_reports to tolatino_app
  using ((select acceso_ve_todo()) or user_id = (select acceso_usuario()))
  with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));

select tolatino_privilegios();
commit;
