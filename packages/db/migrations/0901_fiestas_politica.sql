-- 0901 · 23 dic · FI-1a (D5) · La política de cancelación de Fiestas la elige el negocio entre tres con nombre, y el plazo sale de Configuración, no del código.
--   · fiesta_settings.cancel_policy: flexible, normal o firme. Lo que hay hoy (30 días para todos) queda en normal. cancel_full_days deja de leerse.
--   · fiesta_cancel_rules, por estado y siempre dato (decisión DG): hasta cuántos días antes puede quedarse el negocio con el depósito en ese estado. Sin fila, o apagada, rige
--     el plazo de flexible. Nace vacía: la llena el abogado estado por estado. Sin negocio ni persona: es ley, no datos de nadie.
--   · fiesta_plazo(negocio, estado del lugar): UNA cuenta para la ficha, la reserva, el panel y lo que guarda el servidor al pedir. Mandan el estado del negocio y el del lugar
--     de la fiesta: el plazo más corto. p_lugar nulo = es en el local del negocio; vacío = es en otra parte y no se sabe el estado (rige flexible).
-- compatible: una columna con valor de fábrica, una tabla y una función nuevas, y filas de configuración; la app anterior sigue leyendo cancel_full_days.
-- Vuelta atrás: ninguna hace falta; lo nuevo puede quedarse sin que nadie lo lea.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table fiesta_settings add column if not exists cancel_policy text not null default 'normal';
alter table fiesta_settings drop constraint if exists fiesta_settings_cancel_policy;
alter table fiesta_settings add constraint fiesta_settings_cancel_policy check (cancel_policy in ('flexible', 'normal', 'firme'));

create table if not exists fiesta_cancel_rules (
  scope       text primary key check (scope ~ '^[A-Z]{2}$'),
  max_days    smallint not null check (max_days between 0 and 365),
  status      text not null default 'off' check (status in ('on', 'off')),
  source      text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references users (id)
);
create index if not exists fiesta_cancel_rules_updated_by_idx on fiesta_cancel_rules (updated_by);

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('fiesta_flexible_d', 1, 30, 7, '{"es":"días","en":"days"}', 'negocios', '{"es":"Fiestas · plazo de la política Flexible","en":"Parties · Flexible policy window"}',
    '{"es":"Hasta cuántos días antes se cancela gratis con la política Flexible. También rige en un estado sin regla cargada.","en":"How many days before the event cancelling is free under the Flexible policy. It also applies in a state with no rule loaded."}', 80),
  ('fiesta_normal_d', 7, 90, 30, '{"es":"días","en":"days"}', 'negocios', '{"es":"Fiestas · plazo de la política Normal","en":"Parties · Standard policy window"}',
    '{"es":"Hasta cuántos días antes se cancela gratis con la política Normal. Lo ya pedido no cambia.","en":"How many days before the event cancelling is free under the Standard policy. Existing requests do not change."}', 81),
  ('fiesta_firme_d', 14, 180, 60, '{"es":"días","en":"days"}', 'negocios', '{"es":"Fiestas · plazo de la política Firme","en":"Parties · Firm policy window"}',
    '{"es":"Hasta cuántos días antes se cancela gratis con la política Firme. Lo ya pedido no cambia.","en":"How many days before the event cancelling is free under the Firm policy. Existing requests do not change."}', 82),
  ('fiesta_arrepentirse_h', 0, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Fiestas · rato para arrepentirse","en":"Parties · time to change your mind"}',
    '{"es":"Horas desde que el negocio confirma en que el cliente cancela gratis, si faltan más días que los de la política Flexible. En 0, no hay.","en":"Hours after the business confirms when the customer cancels for free, if more days are left than the Flexible window. At 0 there is none."}', 83)
on conflict (key) do nothing;

create or replace function fiesta_plazo(p_biz text, p_lugar text default null) returns table (elegida text, dias int, dias_elegida int, limitada boolean) language sql stable as $$
  with p as (
    select coalesce(s.cancel_policy, 'normal') as pol, ci.state as neg, cfg_int('fiesta_flexible_d')::int as flex,
           case coalesce(s.cancel_policy, 'normal') when 'flexible' then cfg_int('fiesta_flexible_d') when 'firme' then cfg_int('fiesta_firme_d') else cfg_int('fiesta_normal_d') end::int as suyo
      from businesses b join cities ci on ci.id = b.city_id left join fiesta_settings s on s.business_id = b.id
     where b.id = p_biz),
  -- Cada estado que toca: con su regla encendida, hasta lo que ella deja; sin ella, el plazo de flexible.
  e as (
    select min(coalesce(r.max_days::int, p.flex)) as tope
      from p cross join lateral (select p.neg as st union all select p_lugar where p_lugar is not null) x left join fiesta_cancel_rules r on r.scope = x.st and r.status = 'on')
  select p.pol, least(p.suyo, e.tope), p.suyo, e.tope < p.suyo from p, e
$$;

-- Tabla y función nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio). Las reglas de los estados las lee; cambian por migración.
select tolatino_privilegios();
revoke insert, update, delete on fiesta_cancel_rules from tolatino_app;
commit;
