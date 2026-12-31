-- 1388 · 26 dic · novedad_permitida (si una oferta o novedad ligada a un artículo puede salir), con las reglas de los tres trabajos que la escribieron: el permiso de su clase (0533), la
--   especialidad a tiempo (1263), el carro con la licencia del dealer (1303) y la propiedad con la suya (1304). La 1304 se aplica después de la 1263 y no traía la suya.
--   Quien la cambie, parte de aquí.
-- compatible: misma firma y misma forma de respuesta. Vuelta atrás: la función de la 1304. Repetible.
begin;
set local lock_timeout = '5s';
create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
     and especialidad_a_tiempo(p_item)
     and not exists (select 1 from vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto'))
     and not exists (select 1 from property_listings p where p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm'));
end $$;
select tolatino_privilegios();
commit;
