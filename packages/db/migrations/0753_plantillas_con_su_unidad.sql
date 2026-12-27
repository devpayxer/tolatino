-- 0753 · 23 dic · Hogar H-2, pieza 3 (docs/diseno/plan/hogar-2.md) · Cada servicio sugerido por medida dice su unidad, y los borradores que ya nacieron de él también.
-- La 0752 (generada de packages/db/catalogo/hogar.json, versión 2) solo inserta lo que falta: lo ya cargado se corrige aquí.
--   1. Las 26 plantillas por medida llevan su unidad. Solo las que no la tienen: lo que puso el Super Admin se queda.
--   2. Los dos zócalos (09 y 12), «por pie lineal» en su nombre y a precio cerrado, pasan a cobrarse por pie lineal. Solo si el Super Admin no los tocó.
--   3. Las subcategorías donde se usan las unidades nuevas admiten «por medida»: 09 carpintería, 24 canaletas y 31 cercas (pie lineal), 23 techos (cuadro) y 34 jardinería (yarda).
--      Sin esto la plantilla desaparecería del alta y el panel diría «Esa forma de cobrar no va con esta especialidad».
--   4. Los borradores del alta (de una plantilla, sin precio, sin vender y sin unidad) toman la de su plantilla: si no, el editor no sabría cuál es. Los de zócalos que ya
--      nacieron a precio cerrado se quedan como están.
--   5. Un servicio por medida con precio y sin unidad se cobraba por pie²: se queda escrito así. Nadie cambia de unidad solo.
--   6. Los que ya tienen precio en otra unidad que la de su plantilla no se cambian: se listan en el registro de la migración para revisarlos con su dueño.
--
-- compatible: datos. Ningún servicio publicado cambia de unidad. Mientras el servidor cambia de versión, la app anterior no puede abrir en su editor un borrador o un
--   sugerido con unidad «punto» o «pie» (no conoce esas claves); reservar sigue igual. Repetible.
-- Vuelta atrás: antes de volver a la app anterior, poner sell = false en los servicios con u en (pie, cuadro, yarda, punto), porque ella los cobraría por pie², y quitar la u
--   nueva de las plantillas y de los borradores sin precio.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

update service_templates t set attrs = t.attrs || jsonb_build_object('u', x.u), updated_at = now()
  from (values
    ('NEG-HOGAR-05', 'luces_empotradas_recessed', 'punto'),
    ('NEG-HOGAR-11', 'piso_de_ceramica_o_porcelanato', 'pie2'),
    ('NEG-HOGAR-11', 'retiro_de_piso_viejo', 'pie2'),
    ('NEG-HOGAR-11', 'cambio_de_lechada_grout', 'pie2'),
    ('NEG-HOGAR-11', 'nivelado_de_base_para_piso', 'pie2'),
    ('NEG-HOGAR-12', 'vinil_de_lujo_o_laminado', 'pie2'),
    ('NEG-HOGAR-12', 'lijado_y_acabado_de_madera', 'pie2'),
    ('NEG-HOGAR-12', 'piso_de_madera_solida_o_de_ingenieria', 'pie2'),
    ('NEG-HOGAR-12', 'retiro_de_piso_viejo', 'pie2'),
    ('NEG-HOGAR-12', 'nivelado_de_base_para_piso', 'pie2'),
    ('NEG-HOGAR-14', 'pintura_de_cuarto', 'cuarto'),
    ('NEG-HOGAR-14', 'pintura_de_techo', 'cuarto'),
    ('NEG-HOGAR-14', 'retiro_de_papel_tapiz', 'pie2'),
    ('NEG-HOGAR-15', 'tinte_y_sellado_de_terraza_deck', 'pie2'),
    ('NEG-HOGAR-16', 'nivelado_de_pared_skim_coat', 'pie2'),
    ('NEG-HOGAR-16', 'tablaroca_nueva_en_cuarto', 'pie2'),
    ('NEG-HOGAR-20', 'luces_empotradas_recessed', 'punto'),
    ('NEG-HOGAR-17', 'sellado_de_concreto', 'pie2'),
    ('NEG-HOGAR-32', 'tinte_y_sellado_de_terraza_deck', 'pie2'),
    ('NEG-HOGAR-33', 'sellado_de_entrada_de_concreto', 'pie2'),
    ('NEG-HOGAR-13', 'limpieza_de_alfombra_por_cuarto', 'cuarto'),
    ('NEG-HOGAR-13', 'manchas_y_olores_de_mascotas', 'cuarto'),
    ('NEG-HOGAR-48', 'empaque_por_cuarto', 'cuarto'),
    ('NEG-HOGAR-48', 'desempaque_y_acomodo', 'cuarto'),
    ('NEG-HOGAR-55', 'cableado_de_red_por_salida', 'punto'),
    ('NEG-HOGAR-55', 'salida_de_cable_coaxial_por_salida', 'punto')
  ) as x(sub, key, u)
 where t.subcategory_id = x.sub and t.key = x.key and t.svc_kind = 'area' and not (t.attrs ? 'u');

update service_templates set svc_kind = 'area', attrs = attrs || '{"u":"pie"}'::jsonb, updated_at = now()
 where subcategory_id in ('NEG-HOGAR-09', 'NEG-HOGAR-12') and key = 'zocalos_y_molduras_por_pie_lineal' and svc_kind = 'fijo' and not (attrs ? 'u') and updated_by is null;

update subcategory_profiles set kinds = kinds || array['area']::text[], updated_at = now()
 where subcategory_id in ('NEG-HOGAR-09', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-31', 'NEG-HOGAR-34') and not ('area' = any(kinds));

update items i set svc_attrs = coalesce(i.svc_attrs, '{}'::jsonb) || jsonb_build_object('u', t.attrs->'u')
  from service_templates t
 where t.id = i.template_id and t.svc_kind = 'area' and t.attrs ? 'u' and i.module = 'svc' and i.svc_kind = 'area' and not (coalesce(i.svc_attrs, '{}'::jsonb) ? 'u')
   and coalesce(i.price_cents, 0) = 0 and not i.sell and i.removed_at is null;

update items set svc_attrs = coalesce(svc_attrs, '{}'::jsonb) || '{"u":"pie2"}'::jsonb
 where module = 'svc' and svc_kind = 'area' and not (coalesce(svc_attrs, '{}'::jsonb) ? 'u') and price_cents > 0;

do $$
declare r record; n int := 0;
begin
  for r in select i.id, i.business_id, i.svc_attrs->>'u' as tiene, t.attrs->>'u' as sugiere from items i join service_templates t on t.id = i.template_id
            where i.module = 'svc' and i.svc_kind = 'area' and t.svc_kind = 'area' and i.price_cents > 0 and i.removed_at is null and i.svc_attrs->>'u' is distinct from t.attrs->>'u' order by i.id
  loop
    n := n + 1;
    if n <= 200 then raise notice 'revisar unidad · servicio % de %: cobra por %, su plantilla dice %', r.id, r.business_id, r.tiene, r.sugiere; end if;
  end loop;
  raise notice 'revisar unidad · % servicios con precio en otra unidad que la de su plantilla', n;
end $$;

commit;
