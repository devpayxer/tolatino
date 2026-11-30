-- 0261 · Lo decidido de una foto por su contenido se lee solo con lo que cuenta (30 nov, LAUNCH 9b «Fotos: la lectura por contenido de `bloqueo`
-- sin tope»). lib/fotos-revision-copia.ts › bloqueo (al restaurar una foto quitada —Negocios 360°, la apelación— y en el barrido de las copias de
-- revisión que nadie ve) lee UNA vez, materializados, los veredictos de ese contenido (sha256): hasta hoy TODOS los publicar/rechazar/ocultar de una
-- persona y de las capas 1, 2 y 3. Un contenido aprobado que suben muchas cuentas deja un «publicar» de la capa 1 por subida, y bloqueo no usa
-- ninguno: de una persona, lo último que decidió; de las capas 1 y 2, solo si alguna lo rechazó; de la capa 3, solo sus «ocultar».
-- El índice parcial photo_reviews_bloqueo_idx (sha256, id desc) where capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar',
-- 'ocultar')) y el MISMO predicado en la CTE (sin él en la consulta el plan no puede usar el índice): lee solo eso. El resultado es el mismo para
-- cualquier entrada (cada parte de bloqueo ya filtraba un subconjunto del predicado; comparado con la versión de antes sobre 29 583 casos sembrados:
-- idénticos). No el predicado del punto («capa = 'persona' or decision in ('rechazar', 'ocultar')»): deja dentro los «rechazar» de la memoria (capa
-- 'memoria'), uno por cada vez que se vuelve a subir un contenido rechazado, que bloqueo tampoco usa.
-- Medido con EXPLAIN (ANALYZE, BUFFERS) en una base desechable con 5 M de veredictos (jit = off, como la base de la app; caché caliente):
--   · un contenido con 1 M de «publicar» de la capa 1 sin persona: 1,0–1,6 s (la tabla entera: 1 M de filas en la CTE, ~81 700 páginas y 5 616 de
--     disco temporal) → 0,07–0,09 ms (0 filas, 9 páginas); con persona (y un rechazo de la capa 1): ~1,03 s → 0,09 ms (2 filas, 10 páginas);
--   · uno rechazado que se volvió a subir 1 M de veces (1 M de «rechazar» de la memoria): 756 ms → 8 ms (1 fila, 10 páginas; el plan estima
--     1 M × 5 % y arranca dos procesos en paralelo: los 8 ms son su arranque); con el predicado del punto, 261 ms (34 889 páginas).
--   El índice: 28 MB con esos 5 M de veredictos (el del punto, 130 MB), 1,2–1,6 s en construirse.
-- photo_reviews_contenido_idx se queda: lo lee la memoria de cada subida (lib/fotos-revision.ts › memoria). Guardián purgaYFusionConIndice (el
-- predicado en la CTE, palabra por palabra, y este índice); al revés alreves9bpurga.
-- Sin «concurrently» (como la 0233, la 0235, la 0252 y la 0257: migracionConTransaccion), con el tope de migracionConTope: si la tabla está ocupada al
-- tomar su candado, falla en segundos sin aplicar nada. Mientras se construye, las subidas esperan para anotar su veredicto (1,2–1,6 s con 5 M; en la
-- fase 9 la tabla nace vacía). Con la tabla grande de verdad, la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists photo_reviews_bloqueo_idx on photo_reviews (sha256, id desc)
  where capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'));

commit;
