-- 0585 · 22 dic · CA-7a, porción C (C-b; docs/diseno/plan/ca7a-c.md, regla 13; dinero). La línea de un pedido guarda la tasa con la que se cobró, con tres decimales (8.875 %).
--   · operation_lines.tax_pct_exact: la tasa entera, con tres decimales como mucho. operation_lines.tax_pct (dos decimales) sigue: es la misma tasa redondeada y la lee la app
--     anterior. Quien guarda una línea con impuesto escribe las dos con el mismo dato: sin tasa, tax_pct es «not null» y la línea no entra (nunca se guarda un 0 supuesto).
--   · tasa_de_linea(línea): la ÚNICA lectura de la tasa de una línea para calcular o enseñar. Una línea de antes, sin la columna nueva, da su tax_pct, que era su tasa entera.
--   · cities.tax_rate no cambia: es la de lo que no tiene clase, y sigue con dos decimales de porcentaje.
--
-- compatible: columna nueva nula y función nueva; la app anterior no la escribe ni la lee, y las líneas que guarda siguen valiendo con su tax_pct.
-- Vuelta atrás: la app anterior sigue con tax_pct (mientras no haya una regla con tres decimales, es la misma tasa). Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table operation_lines add column if not exists tax_pct_exact numeric;
do $$ begin
  -- Sin validar lo que ya había (es nulo); vale para todo lo que se escriba desde ahora.
  if not exists (select 1 from pg_constraint where conrelid = 'operation_lines'::regclass and conname = 'operation_lines_tasa_exacta') then
    alter table operation_lines add constraint operation_lines_tasa_exacta
      check (tax_pct_exact is null or (tax_pct_exact between 0 and 100 and tax_pct_exact = round(tax_pct_exact, 3) and tax_pct = round(tax_pct_exact, 2))) not valid;
  end if;
end $$;

create or replace function tasa_de_linea(l operation_lines) returns numeric language sql immutable as $$ select coalesce(l.tax_pct_exact, l.tax_pct) $$;
grant execute on function tasa_de_linea(operation_lines) to tolatino_app;

-- Columna y función nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
