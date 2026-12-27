-- 0604 · 23 dic · Belleza (B-0): el buscador entiende cómo se pide en la calle. «Me quiero tapar las canas» devolvía un techador (canas completaba canaletas y nadie ofrecía «canas»).
-- Solo suma (lib/buscar.ts añade el sinónimo a la palabra, no la reemplaza) y cada destino es una palabra del nombre de una subcategoría o de un sugerido de Belleza.
-- Todas van a «tinte y mechas» (el nombre entero): «tinte» solo ya lleva a papel ahumado (0486) y «mechas» sola completa «mechanic»; con cualquiera de las dos salía un taller.
-- compatible: agrega filas; la app anterior las lee igual. Vuelta atrás: active = false en esas filas (nada se borra). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into synonyms (term, lang, target_kind, target, created_by) values
  ('tapar las canas', 'es', 'query', 'tinte y mechas', 'semilla'), ('taparme las canas', 'es', 'query', 'tinte y mechas', 'semilla'), ('cubrir canas', 'es', 'query', 'tinte y mechas', 'semilla'),
  ('cubrir las canas', 'es', 'query', 'tinte y mechas', 'semilla'), ('canas', 'es', 'query', 'tinte y mechas', 'semilla'), ('gray coverage', 'en', 'query', 'coloring', 'semilla'),
  ('rayitos', 'es', 'query', 'tinte y mechas', 'semilla'), ('balayage', 'es', 'query', 'tinte y mechas', 'semilla'), ('highlights', 'es', 'query', 'tinte y mechas', 'semilla'),
  ('alaciado', 'es', 'query', 'alisados', 'semilla'), ('alisado', 'es', 'query', 'alisados', 'semilla'),
  ('acrilicas', 'es', 'query', 'acrilico', 'semilla'), ('unas postizas', 'es', 'query', 'acrilico', 'semilla'),
  ('crespo', 'es', 'query', 'rizos', 'semilla'), ('colochos', 'es', 'query', 'rizos', 'semilla'), ('curly', 'es', 'query', 'rizos', 'semilla'),
  ('estetica', 'es', 'query', 'salon de belleza', 'semilla'), ('waxing', 'es', 'query', 'cera', 'semilla'), ('threading', 'es', 'query', 'hilo', 'semilla'),
  ('piercing', 'es', 'query', 'perforaciones', 'semilla'), ('tattoo', 'es', 'query', 'tatuajes', 'semilla'), ('massage', 'es', 'query', 'masajes', 'semilla'), ('sobador', 'es', 'query', 'masajes', 'semilla')
on conflict (term, lang, target_kind, target) do nothing;

commit;
