-- 0848 · 24 dic · Hogar H-3: «No me siento seguro» suena en el teléfono del equipo, y si nadie toma el caso pasa a la siguiente persona.
--   · staff_duty: quién está de guardia y desde cuándo (se pone y se quita en Super Admin › Soporte, con auditoría). Una fila abierta por persona; nada se borra.
--   · safety_pages: cada llamada (caso, ronda, a quién). Solo inserción: dos barridos a la vez hacen una sola ronda.
--   · guardia_llama(caso): a quién le toca ahora. Primero cada persona de guardia, por orden de entrada; cuando ya se llamó a todas (o no hay nadie de guardia), a todo el equipo que puede atender.
--     Puede atender: activa, con sop:editar y en esa ciudad. Nunca quien abrió el caso ni quien es la otra parte (caso_reservado, 0844).
--   · Lo usa lib/guardia.ts. Los minutos entre rondas son un dato (seguridad_guardia_min).
-- compatible: dos tablas, una función, un aviso y un ajuste nuevos.
-- Vuelta atrás: apagar el barrido «guardia»; las tablas pueden quedarse. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists staff_duty (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references users (id),
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  constraint staff_duty_orden check (ended_at is null or ended_at >= started_at)
);
create unique index if not exists staff_duty_abierta on staff_duty (user_id) where ended_at is null;

create table if not exists safety_pages (
  id               bigint generated always as identity primary key,
  support_case_id  bigint not null references support_cases (id),
  city_id          text not null references cities (id),
  round            smallint not null check (round between 1 and 100),
  staff_ids        uuid[] not null check (cardinality(staff_ids) >= 1),
  created_at       timestamptz not null default now(),
  constraint safety_pages_una unique (support_case_id, round)
);
create index if not exists safety_pages_reciente_idx on safety_pages (created_at);
revoke update, delete on safety_pages from tolatino_app;
revoke delete on staff_duty from tolatino_app;

alter table staff_duty enable row level security;
alter table staff_duty force row level security;
drop policy if exists acceso on staff_duty;
create policy acceso on staff_duty to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
alter table safety_pages enable row level security;
alter table safety_pages force row level security;
drop policy if exists acceso on safety_pages;
create policy acceso on safety_pages to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

create or replace function guardia_llama(p_caso bigint) returns uuid[] language sql stable as $$
  with puede as (
    select m.user_id, d.started_at
      from support_cases c
      join staff_members m on m.status = 'active' and (cardinality(m.cities) = 0 or c.city_id = any (m.cities))
       and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'sop' and p.action = 'editar' and p.allowed)
      left join staff_duty d on d.user_id = m.user_id and d.ended_at is null
     where c.id = p_caso and cuenta_que_queda(m.user_id) is distinct from cuenta_que_queda(c.user_id) and not caso_reservado(c.id, m.user_id)),
  sigue as (
    select g.user_id from puede g where g.started_at is not null
       and not exists (select 1 from safety_pages s where s.support_case_id = p_caso and g.user_id = any (s.staff_ids)) order by g.started_at, g.user_id limit 1)
  select coalesce((select array[x.user_id] from sigue x), (select array_agg(y.user_id order by y.user_id) from puede y))
$$;
alter function guardia_llama(bigint) security definer set search_path = public, pg_temp;
revoke execute on function guardia_llama(bigint) from public;
grant execute on function guardia_llama(bigint) to tolatino_app;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('seguridad_guardia_min', 2, 30, 5, '{"es":"minutos","en":"minutes"}', 'soporte', '{"es":"Guardia de seguridad · cuánto espera antes de llamar a la siguiente persona","en":"Safety duty · how long before calling the next person"}',
    '{"es":"Cuando alguien toca «No me siento seguro» en una visita, el aviso suena a quien está de guardia. Si nadie toma el caso en este tiempo, suena a la siguiente persona.","en":"When someone taps «I don''t feel safe» during a visit, the alert goes to whoever is on duty. If nobody takes the case in this time, it goes to the next person."}', true, null, null, 90)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('sop_seguridad', 'crit', null, true, 'siempre', true, false, 'cliente', true, '{"es":"Alguien no se siente seguro","en":"Someone does not feel safe"}',
   '{"es":"Durante una visita en {ciudad}. Abre el caso {num} y tómalo ahora.","en":"During a visit in {ciudad}. Open case {num} and take it now."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
