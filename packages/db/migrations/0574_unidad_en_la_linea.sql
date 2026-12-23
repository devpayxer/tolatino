-- 0574 · 22 dic · CA-7a, porción C (C-a; docs/diseno/plan/ca7a-c.md, regla 7). La línea de un pedido guarda por qué se cobró el plato (por persona, por libra…): el recibo y el
-- panel lo dicen aunque el dueño cambie el plato después.
--   · operation_lines.unit: nula = por unidad (lo de siempre). La copia un disparador al insertar, solo de un plato (module 'menu') cuya unidad no es 'u'; la app no la escribe.
--     Lo de un mercado por libra sigue en weight_est y weight_final (se pesa); un plato por libra va en cantidades enteras.
--
-- compatible: columna nueva nula y un disparador que solo rellena esa columna; la app anterior no la lee ni la escribe. Hoy ningún plato tiene otra unidad que 'u'.
-- Vuelta atrás: drop trigger operation_lines_unidad on operation_lines; la columna puede quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table operation_lines add column if not exists unit text;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'operation_lines'::regclass and conname = 'operation_lines_unit') then
    alter table operation_lines add constraint operation_lines_unit check (unit is null or unit in ('lb', 'hora', 'dia', 'semana', 'mes', 'persona')) not valid;
    alter table operation_lines validate constraint operation_lines_unit;
  end if;
end $$;

create or replace function operation_lines_unidad() returns trigger language plpgsql as $$
begin
  new.unit := (select nullif(i.unit, 'u') from items i where i.id = new.item_id and i.module = 'menu');
  return new;
end $$;
drop trigger if exists operation_lines_unidad on operation_lines;
create trigger operation_lines_unidad before insert on operation_lines for each row when (new.item_id is not null) execute function operation_lines_unidad();

-- Función nueva: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
