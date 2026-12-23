-- 0751 · 23 dic · Hogar H-2, pieza 3 · Valida la regla de la 0750 (service_templates_attrs_valores), sin frenar las escrituras.
-- compatible: no cambia nada. Repetible: una regla ya validada se queda igual.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table service_templates validate constraint service_templates_attrs_valores;
commit;
