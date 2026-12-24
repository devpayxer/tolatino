-- 1176 · 23 dic · POR-2. El «cada semana» de un Mandao se pagaba siempre con la tarjeta del Mandao del que nació. Ahora puede tener la suya, elegida después:
-- mandao_recurrences.pm (y customer, su cliente de Stripe) mandan sobre las de la plantilla; nulas, como siempre. Lo ya pagado (mandao_orders) no se edita.
--
-- compatible: dos columnas nuevas y nulas. La app anterior no las lee y seguiría con la tarjeta de la plantilla (que, si se quitó, termina el «cada semana» con su
-- aviso, sin cobrar). Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table mandao_recurrences add column if not exists pm text;
alter table mandao_recurrences add column if not exists customer text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'mandao_recurrences_pm' and conrelid = 'mandao_recurrences'::regclass) then
    alter table mandao_recurrences add constraint mandao_recurrences_pm check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$' and (customer is null or pm is not null));
  end if;
end $$;
commit;
