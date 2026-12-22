-- 0603 · Carril Servicios (S-2) · Belleza: la edad por servicio y las marcas que esperaban su columna (0535). No borra nada y se puede correr dos veces.
-- La edad la exige edadMinima (apps/web/lib/catalogo-sub.ts), la única puerta: la mayor entre la del sugerido y la de la subcategoría. Por eso Belleza entra
-- en catalog_age_ready en la misma migración. Las 43 filas salen de packages/db/catalogo/belleza.json (marcas_en_espera). Belleza sigue apagada.
begin;
insert into catalog_age_ready (category_id) values ('NEG-BELL') on conflict (category_id) do nothing;
with d(sub, k, edad, m) as (values
  ('NEG-BELL-06', 'balayage', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-06', 'decoloracion_completa', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-06', 'ombre', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-06', 'colores_fantasia', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-06', 'correccion_de_color', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-07', 'box_braids', 0, array['deposito']::text[]),
  ('NEG-BELL-07', 'knotless_braids', 0, array['deposito']::text[]),
  ('NEG-BELL-07', 'twists_senegaleses', 0, array['deposito']::text[]),
  ('NEG-BELL-07', 'tejido_sew_in', 0, array['deposito']::text[]),
  ('NEG-BELL-07', 'extensiones_de_cinta_tape_in', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-08', 'alisado_quimico_relaxer', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-11', 'tinte_de_peluca', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-12', 'peinado_de_novia_con_prueba', 0, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-12', 'peinado_de_quinceanera', 0, array['deposito']::text[]),
  ('NEG-BELL-12', 'retoque_durante_el_evento', 0, array['domicilio']::text[]),
  ('NEG-BELL-13', 'maquillaje_de_novia_con_prueba', 0, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-13', 'maquillaje_de_quinceanera', 0, array['deposito']::text[]),
  ('NEG-BELL-19', 'consulta_de_microblading', 18, '{}'::text[]),
  ('NEG-BELL-19', 'microblading', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-19', 'retoque_de_microblading', 18, array['deposito']::text[]),
  ('NEG-BELL-19', 'cejas_en_polvo', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-30', 'consulta_de_moldeamiento_corporal', 0, array['consulta_previa']::text[]),
  ('NEG-BELL-32', 'tatuaje_pequeno', 18, array['deposito']::text[]),
  ('NEG-BELL-32', 'tatuaje_de_letras_y_nombres', 18, array['deposito']::text[]),
  ('NEG-BELL-32', 'tatuaje_por_tamano', 18, array['deposito']::text[]),
  ('NEG-BELL-32', 'consulta_de_diseno', 18, '{}'::text[]),
  ('NEG-BELL-32', 'retoque_de_tatuaje', 18, '{}'::text[]),
  ('NEG-BELL-34', 'cartilago', 18, '{}'::text[]),
  ('NEG-BELL-34', 'nariz', 18, '{}'::text[]),
  ('NEG-BELL-34', 'ombligo', 18, '{}'::text[]),
  ('NEG-BELL-34', 'septum', 18, '{}'::text[]),
  ('NEG-BELL-34', 'ceja', 18, '{}'::text[]),
  ('NEG-BELL-34', 'labio', 18, '{}'::text[]),
  ('NEG-BELL-34', 'lengua', 18, '{}'::text[]),
  ('NEG-BELL-35', 'cejas_en_polvo', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'microblading', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'cejas_combinadas', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'labios_con_color', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'delineado_de_labios', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'delineado_de_ojos', 18, array['deposito','consulta_previa']::text[]),
  ('NEG-BELL-35', 'retoque_de_microblading', 18, array['deposito']::text[]),
  ('NEG-BELL-35', 'retoque_de_maquillaje_permanente', 18, array['deposito']::text[]),
  ('NEG-BELL-35', 'consulta_y_prueba_de_color', 18, '{}'::text[])
)
update service_templates t set age_min = greatest(t.age_min, d.edad::smallint), marks = coalesce((select array_agg(distinct x order by x) from unnest(t.marks || d.m) x), '{}'), updated_at = now()
  from d where t.subcategory_id = d.sub and t.key = d.k
   and (t.age_min < d.edad or not t.marks @> d.m);
commit;
