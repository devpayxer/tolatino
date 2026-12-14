-- 0448 · Seguridad · S-09 · Una línea de pedido que ya es de alcohol lo sigue siendo: la base lo cuida por sí sola.
-- La clase de alcohol y los mililitros de cada línea los copia de su artículo operation_lines_alcohol (0442) al crear la línea, y de ahí salen la
-- decisión de venta (operation_lines_alcohol_venta), la entrega con revisión de ID (0443) y el conteo de los devueltos. Desde aquí, una vez que la
-- línea tiene clase de alcohol, ni su clase ni sus mililitros cambian por un cambio directo (vaciarlos, ponerlos en nulo u otro valor): ni la app ni
-- nadie, el dueño incluido (como operations_alcohol_no_se_quita de 0440 y operations_alcohol_congelar de 0442). Lo legítimo no los toca: crear la
-- línea (insert), su cantidad, su estado (out, removed, ok: la máquina de estados del pedido y la cancelación), returned_at y el peso.
-- Mismo patrón que Postgres recomienda para «columna inmutable tras un estado»: disparador BEFORE UPDATE OF las columnas, con WHEN para no costar
-- nada en las demás escrituras, que rechaza con su código (23514) y su pista (alc_congelado, la que ya lee la app).
-- compatible: solo una función y un disparador nuevos; la app anterior nunca cambia alcohol_class ni alcohol_ml de una línea (grep «update
-- operation_lines»: status, variant, weight_final, returned_at). Vuelta atrás: drop trigger operation_lines_alcohol_no_se_quita on operation_lines;
-- drop function operation_lines_alcohol_no_se_quita(). Nada de datos cambia. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function operation_lines_alcohol_no_se_quita() returns trigger language plpgsql as $$
begin
  if old.alcohol_class is not null
     and (new.alcohol_class is distinct from old.alcohol_class or new.alcohol_ml is distinct from old.alcohol_ml) then
    raise exception 'alcohol: una línea con alcohol conserva su clase y sus ml / an alcohol line keeps its class and ml'
      using errcode = '23514', hint = 'alc_congelado';
  end if;
  return new;
end $$;
drop trigger if exists operation_lines_alcohol_no_se_quita on operation_lines;
-- «of item_id» también: operation_lines_alcohol vuelve a copiar la clase del artículo nuevo, y este disparador (que corre después: orden alfabético)
-- ve ese resultado.
create trigger operation_lines_alcohol_no_se_quita before update of alcohol_class, alcohol_ml, item_id on operation_lines for each row
  when (old.alcohol_class is not null) execute function operation_lines_alcohol_no_se_quita();

-- El disparador no lo llama nadie suelto.
revoke execute on function operation_lines_alcohol_no_se_quita() from public;

select tolatino_privilegios();

commit;
