-- F-1 · Tres arreglos de la revisión de dinero (26 dic) sobre el inventario apartado de la 1390:
--   · la comida que ya se hizo y nadie recogió o no llegó no vuelve a la venta (el dinero sigue su regla de siempre);
--   · el día de un apartado es el del inventario, que cambia a las 6 AM: la 1 AM del domingo es del turno del sábado;
--   · los productos se toman con «for no key update»: no se traban con las líneas de otro pedido que se está guardando.
begin;
-- compatible: misma firma y los mismos errores; la app anterior la llama igual y solo cambia el día al que se anota lo apartado de madrugada
create or replace function apartar_para_otro_dia(p_op bigint, p_item bigint, p_cant integer) returns void language plpgsql as $$
declare i items; e operation_encargos; dia date;
begin
  select * into e from operation_encargos where operation_id = p_op and clase = 'apertura';
  if not found then raise exception 'apartar: no es un pedido para otro día' using hint = 'encargo_forma'; end if;
  select (o.scheduled_at at time zone c.timezone - interval '6 hours')::date into dia from operations o join cities c on c.id = o.city_id where o.id = p_op;
  select * into i from items where id = p_item and business_id = e.business_id for no key update;
  if not found then raise exception 'apartar: el producto no es de ese negocio' using hint = 'encargo_forma'; end if;
  if i.stock_mode = 'none' then return; end if;
  if (case when i.stock_mode = 'day' then i.stock_par - apartado_del_dia(p_item, dia) else i.stock_left end) < p_cant then
    raise exception 'apartar: no alcanza' using hint = 'apartado_agotado';
  end if;
  insert into operation_apartados (operation_id, item_id, business_id, city_id, fecha, modo, cant) values (p_op, p_item, e.business_id, e.city_id, dia, i.stock_mode, p_cant);
  if i.stock_mode = 'qty' then update items set stock_left = stock_left - p_cant, updated_at = now() where id = p_item; end if;
end $$;
-- compatible: es de un disparador y no devuelve nada a la app; la anterior cancela igual y solo deja de volver lo que ya se cocinó
create or replace function operations_apartado_vuelve() returns trigger language plpgsql as $$
begin
  if coalesce(new.cancel_reason, '') in ('no_recogido', 'enc_nadie', 'enc_no_llevado') then return null; end if; -- ya se cocinó
  perform 1 from items where id in (select item_id from operation_apartados where operation_id = new.id and vuelto_at is null) order by id for no key update;
  with v as (update operation_apartados set vuelto_at = now() where operation_id = new.id and vuelto_at is null returning item_id, cant, modo, fecha)
  update items i set stock_left = least(9999, i.stock_left + v.cant), updated_at = now() from v
   where i.id = v.item_id and i.stock_mode = v.modo and (v.modo = 'qty' or i.stock_day = v.fecha);
  return null;
end $$;
commit;
