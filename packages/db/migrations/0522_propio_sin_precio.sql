-- 0522 · 22 dic · Catálogo abierto, arreglo de CA-5 (revisión adversaria; dinero): «sin precio no se vende» también para lo PROPIO del alta.
--   El alta de una categoría con catalog_on (apps/web/lib/onb/alta-catalogo.ts altaCatalogo) crea lo que el dueño escribe a mano («cust») como
--   fila real con su subcategoría y SIN plantilla (template_id nulo), a $0 y sin vender. El disparador items_plantilla_sin_precio de la 0519 solo
--   miraba template_id: un plato o producto propio del alta podía quedar vivo y a la venta a $0. Desde aquí la regla es la de PLATO_VIVO y
--   PRODUCTO_MERCADO_VIVO (apps/web/lib/visible-publico.ts): un plato o producto de una plantilla O de una subcategoría (template_id o
--   subcategory_id no nulos, module 'menu' o 'shop') y sin quitar NO puede quedar vivo y a la venta (status 'live' y sell) con precio 0: se
--   rechaza (check_violation), no se corrige en silencio. Sin depender de catalog_on (como la de plantilla): si la categoría se apaga después,
--   lo suyo a $0 sigue sin venderse.
--   El disparador también corre cuando cambia subcategory_id. El mensaje deja de decir «salió de los sugeridos» (ahora vale para lo propio).
-- compatible: hoy solo el alta de CA-5 escribe items de 'menu' o 'shop' con subcategory_id (el panel no la pone: platoGuardar crea sin ella), y lo
--   crea con sell = false; la app anterior no escribe nada que este disparador rechace (comprobado en la base de pruebas: 0 filas vivas, a la venta,
--   a $0 con subcategoría en 'menu' o 'shop'). Las filas que ya están no se revisan (el disparador solo mira lo que entra o cambia).
-- Vuelta atrás: reponer el disparador y la función de la 0519 (create or replace + drop/create trigger con «new.template_id is not null»). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function items_plantilla_sin_precio() returns trigger language plpgsql as $$
begin
  if new.removed_at is null and new.status = 'live' and new.sell and new.price_cents <= 0 then
    raise exception 'Este producto no tiene precio: no se vende hasta que tenga precio.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists items_plantilla_sin_precio on items;
create trigger items_plantilla_sin_precio before insert or update of status, sell, price_cents, template_id, subcategory_id, module, removed_at on items
  for each row when ((new.template_id is not null or new.subcategory_id is not null) and new.module in ('menu', 'shop')) execute function items_plantilla_sin_precio();

-- Se reemplaza una función y un disparador: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
