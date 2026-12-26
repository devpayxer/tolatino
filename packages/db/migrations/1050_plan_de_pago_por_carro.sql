-- 1050 · 24 dic · Venta de Autos, Va-1 (docs/diseno/plan/venta-autos-completa.md D7 y D8; decisión GU). El plan de pago lo dice el dealer: el general de Tu herramienta o el de cada carro.
--   Hasta hoy el enganche nacía en $1,500 y «compre aquí, pague aquí» con $999 + $95 a la semana por 18 meses, sin que nadie los escribiera; y un solo plan servía para todos los carros.
--   · dealer_settings: el enganche y el plan semanal dejan de traer valor de fábrica; vacío = no lo ha dicho y ningún carro lo enseña.
--   · vehicle_listings.plan_*: el plan de ESTE carro (enganche y meses, con su tasa o con su pago a la semana), o «sin plan» (plan_off). Vacío: usa el general.
--   Se quitan los valores de fábrica solo donde se sabe que nadie los escogió: filas que nacieron de un toque del dueño (updated_by), con el valor exacto de fábrica y sin
--   ningún toque a ese dato en la auditoría; el enganche, además, solo si no hay un ejemplo de pago publicado con él.
-- Los pagos los rehace la app por lotes en su primera vuelta. compatible: la app anterior siempre escribe números y donde lea vacío usa los suyos de antes; las columnas nuevas son
--   opcionales y no las nota. Vuelta atrás: puede quedarse. Repetible (la limpieza corre una sola vez: mientras las columnas nuevas no existen).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table dealer_settings alter column itin_down_cents drop default, alter column itin_down_cents drop not null,
  alter column bhph_down_cents drop default, alter column bhph_down_cents drop not null,
  alter column bhph_week_cents drop default, alter column bhph_week_cents drop not null,
  alter column bhph_months drop default, alter column bhph_months drop not null;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'vehicle_listings' and column_name = 'plan_off') then
    alter table vehicle_listings add column plan_off boolean not null default false, add column plan_down_cents integer, add column plan_apr_bp integer, add column plan_week_cents integer, add column plan_months smallint;
    update dealer_settings s set itin_down_cents = null, updated_at = now() where s.itin_down_cents = 150000 and s.updated_by is not null and s.apr_bp is null
      and not exists (select 1 from audit_entries a where a.target_kind = 'business' and a.target_id = s.business_id and a.action = 'autos.herramienta' and a.after ? 'enganche');
    update dealer_settings s set bhph_down_cents = null, bhph_week_cents = null, bhph_months = null, updated_at = now()
     where s.bhph_down_cents = 99900 and s.bhph_week_cents = 9500 and s.bhph_months = 18 and s.updated_by is not null
      and not exists (select 1 from audit_entries a where a.target_kind = 'business' and a.target_id = s.business_id and a.action = 'autos.herramienta' and a.after ?| array['bhphEng', 'bhphSem', 'bhphMeses']);
  end if;
end $$;

alter table vehicle_listings drop constraint if exists vehicle_listings_plan_check;
alter table vehicle_listings add constraint vehicle_listings_plan_check check (
  (plan_down_cents is null and plan_months is null and plan_apr_bp is null and plan_week_cents is null)
  or (not plan_off and plan_down_cents is not null and plan_months is not null and (plan_apr_bp is null) <> (plan_week_cents is null)
      and plan_down_cents between 0 and 50000000 and plan_months between 1 and 120 and coalesce(plan_apr_bp, 0) between 0 and 3000 and coalesce(plan_week_cents, 2500) between 2500 and 100000)) not valid;

comment on column vehicle_listings.plan_off is 'El dealer pidió que este carro no enseñe ningún plan de pago.';
comment on column vehicle_listings.plan_down_cents is 'El plan propio de este carro: enganche y meses con su tasa (plan_apr_bp) o con su pago a la semana (plan_week_cents). Vacío: usa el general del dealer.';
commit;
