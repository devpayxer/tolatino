-- 0854 · 23 dic · C-6, pieza 6 (docs/diseno/plan/c6-menu-y-alergias.md, regla 11). «Libra y media»: un plato del menú que va por libra (module 'menu', unit 'lb') se vende de a 1, 1/2 o 1/4.
--   · items.lb_step: de a cuánto lo vende el negocio. 1 = libras enteras, lo de siempre. Solo dice algo en lo que va por libra; en lo demás se queda en 1.
--   · operation_lines.lb: las libras que pidió el cliente en esa línea (hasta 50, en cuartos; el mismo tope que LB_MAX en lib/linea-menu.ts). Nula = la línea no va así: todo lo de antes.
--     El total de la línea lo da cuentaLinea, (precio + opciones) × libras redondeado una vez, y se cobra eso: sin báscula ni ajuste después.
--   · Por qué no se usan weight_est ni weight_final: son del mercado (peso estimado, y el real con foto de la balanza). final_cents (0065) vuelve a calcular lo cobrado en cuanto hay
--     weight_final, y aquí nada se pesa. unit (0574) sigue diciendo solo por qué se cobró; la pone su disparador.
-- compatible: una columna con valor fijo y otra nula; la app anterior no las lee ni las escribe. Ninguna fila vieja cambia.
-- Vuelta atrás: apagar menu_completo; las columnas pueden quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table items add column if not exists lb_step numeric(3, 2) not null default 1;
alter table operation_lines add column if not exists lb numeric(6, 2);
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'items'::regclass and conname = 'items_lb_step') then
    alter table items add constraint items_lb_step check (lb_step in (1, 0.5, 0.25)) not valid;
    alter table items validate constraint items_lb_step;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'operation_lines'::regclass and conname = 'operation_lines_lb') then
    alter table operation_lines add constraint operation_lines_lb check (lb is null or (lb > 0 and lb <= 50 and mod(lb, 0.25) = 0)) not valid;
    alter table operation_lines validate constraint operation_lines_lb;
  end if;
end $$;

commit;
