-- 0486 · 19 dic · Servicios de Auto por subcategoría, mandato B (la página pública). Los filtros que salen de «Datos de tu especialidad»
-- (businesses.category_attrs->'esp', lo guarda el panel) y los sinónimos de búsqueda de Auto.
--   · filter_options de NEG-AUTO: «Sala de espera» (espera) en EXTRAS, junto a cortesia y tienda; y un grupo nuevo «Qué atiende» con
--     veh-moto, veh-diesel, veh-rv y veh-pesado. Las etiquetas las pone y las quita lib/oficios.ts recalcularFiltros solo cuando su clave está
--     explícita en esp (nada escrito a mano). Al final de sus grupos.
--   · synonyms: polarizado, tintado y tinte → ahumado (Papel ahumado); gomas → llanta; aros → rines; yonke, junker, junkyard y huesera → deshuesadero;
--     remolque y wrecker → grua; mofle → escape; enderezado y «body shop» → hojalateria; hojalateria → choque. Los destinos son palabras ya
--     normalizadas como las deja lib/buscar.ts (sin acentos, minúsculas) y que están en el vocabulario (search_vocab).
--
-- compatible: solo agrega filas (on conflict do nothing); la app anterior lee filter_options y synonyms igual, y una opción sin negocios con la
--   etiqueta solo sale con 0.
-- Vuelta atrás: la app anterior las ignora o las muestra con 0; para quitarlas, active = false en esas filas (nada se borra).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into filter_options (category_id, group_key, group_label, key, label, quick, active, sort) values
  ('NEG-AUTO', 'extras', '{"es": "EXTRAS", "en": "EXTRAS"}', 'espera', '{"es": "Sala de espera", "en": "Waiting room"}', false, true, 15),
  ('NEG-AUTO', 'atiende', '{"es": "Qué atiende", "en": "What they service"}', 'veh-moto', '{"es": "Motos y cuatrimotos", "en": "Motorcycles and ATVs"}', false, true, 19),
  ('NEG-AUTO', 'atiende', '{"es": "Qué atiende", "en": "What they service"}', 'veh-diesel', '{"es": "Diésel", "en": "Diesel"}', false, true, 20),
  ('NEG-AUTO', 'atiende', '{"es": "Qué atiende", "en": "What they service"}', 'veh-rv', '{"es": "Casas rodantes y tráileres", "en": "RVs and trailers"}', false, true, 21),
  ('NEG-AUTO', 'atiende', '{"es": "Qué atiende", "en": "What they service"}', 'veh-pesado', '{"es": "Camión pesado", "en": "Heavy truck"}', false, true, 22)
on conflict (category_id, group_key, key) do nothing;

insert into synonyms (term, lang, target_kind, target, created_by) values
  ('polarizado', 'es', 'query', 'ahumado', 'semilla'), ('tintado', 'es', 'query', 'ahumado', 'semilla'), ('tinte', 'es', 'query', 'ahumado', 'semilla'),
  ('gomas', 'es', 'query', 'llanta', 'semilla'), ('aros', 'es', 'query', 'rines', 'semilla'),
  ('yonke', 'es', 'query', 'deshuesadero', 'semilla'), ('junker', 'es', 'query', 'deshuesadero', 'semilla'), ('junkyard', 'es', 'query', 'deshuesadero', 'semilla'),
  ('huesera', 'es', 'query', 'deshuesadero', 'semilla'),
  ('remolque', 'es', 'query', 'grua', 'semilla'), ('wrecker', 'es', 'query', 'grua', 'semilla'),
  ('mofle', 'es', 'query', 'escape', 'semilla'),
  ('enderezado', 'es', 'query', 'hojalateria', 'semilla'), ('body shop', 'es', 'query', 'hojalateria', 'semilla'), ('hojalateria', 'es', 'query', 'choque', 'semilla')
on conflict (term, lang, target_kind, target) do nothing;

commit;
