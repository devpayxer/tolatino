-- 24 dic · Seguridad · S-58 (junta con Bienes Raíces, Br-2). La licencia que hace falta para que una propiedad salga es la misma que se pide para publicarla (lib/inmuebles.ts, faltaLicencia): la de
--   corredor del estado, y solo a quien es agente o administra casas de otros. Una subcategoría que pide otra licencia (hipoteca, avalúo, título) gobierna ese servicio, no las propiedades.
--   La novedad ligada a una propiedad sale solo si la propiedad puede salir, como la de un carro.
-- compatible: mismas firmas. Vuelta atrás: los cuerpos de la 1303.
begin;
set local lock_timeout = '5s';

create or replace function anuncio_permitido(p_business text, p_tipo text, p_at timestamptz default now()) returns boolean language sql stable as $$
  select case p_tipo
    when 'auto' then permiso_para_anunciar(p_business, 'dealer_autos', p_at)
    when 'inm' then not exists (select 1 from businesses b join subcategorias_piden_permiso p on p.subcategory_id = any (b.subcategory_ids) and p.license_need = 'corredor_inmuebles'
                                 where b.id = p_business and not (b.created_at < p.control_at and (p.control_grace_until is null or p_at < p.control_grace_until))
                                   and not permiso_para_anunciar(p_business, p.license_need, p_at))
    else false end
$$;

create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
     and not exists (select 1 from vehicle_listings v where v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto'))
     and not exists (select 1 from property_listings p where p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm'));
end $$;
select tolatino_privilegios();
commit;
