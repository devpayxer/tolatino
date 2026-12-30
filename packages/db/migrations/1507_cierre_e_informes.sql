-- 1507 · 31 dic 2026 · C-4b y C-12 (docs/diseno/plan/comida-parte-4.md, reglas D1, D2 e I1). El cierre del día y los informes salen de los pedidos: aquí solo va la hora a la que empieza el día.
-- compatible: una columna con valor fijo, una función de lectura y dos interruptores apagados.
-- Vuelta atrás: apagar los interruptores. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table menu_settings add column if not exists dia_empieza smallint not null default 4;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'menu_settings_dia_empieza') then
    alter table menu_settings add constraint menu_settings_dia_empieza check (dia_empieza between 0 and 10);
  end if;
end $$;
comment on column menu_settings.dia_empieza is 'A qué hora (del negocio) empieza su día para el cierre y los informes: lo de después de medianoche cuenta en la noche anterior.';

-- Lo cobrado con tarjeta de un pedido (sin su propina de después). Corre como su dueño (payments tiene RLS): solo la llama la app, que ya miró el negocio.
create or replace function pedido_cobrado(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(y.amount_cents), 0)::int from payments y where y.operation_id = p_op and y.kind = 'full' and y.status in ('captured', 'partially_refunded', 'refunded') $$;
revoke execute on function pedido_cobrado(bigint) from public;
grant execute on function pedido_cobrado(bigint) to tolatino_app;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.cierre', false, true, 'C-4b · El cierre del día de un negocio de Comida, sacado de sus pedidos. Para todos los planes. Por ciudad.'),
  ('comida.informes', false, true, 'C-12 · Informes por hora, día y canal para negocios de Comida con Pro. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
