-- 0262 · La memoria por contenido de las fotos, por su propio índice (30 nov, LAUNCH «Fotos: memoria() a escala»). lib/fotos-revision.ts › memoria corre
-- en CADA subida de una foto pública (y en cada retenida del barrido): lee los veredictos que miraron ese contenido (capa 1, capa 2 o una persona; ni la
-- memoria, ni la capa 3, ni la 4, ni «retener» ni «ocultar»), del más nuevo al más viejo, hasta 50. En photo_reviews_contenido_idx (sha256, id) las filas
-- que no cuentan quedan en medio: con 1 M de «rechazar» de la memoria para un contenido (alguien que vuelve a subir lo rechazado una y otra vez), llegar
-- a las que cuentan es pasar por ese millón; y el plan, que cree poco selectivo el filtro de un contenido que tanto se sube, elegía la llave primaria
-- hacia atrás y recorría la tabla entera. Este índice tiene SOLO los veredictos que cuentan, en el orden en que se leen.
-- Medido (EXPLAIN ANALYZE, BUFFERS; base desechable, jit = off como la 0133) con 3,5 M de veredictos (1 M de «rechazar» de la memoria para X, 1 M de
-- «publicar» de la capa 1 para Y): X, 0,96–1,19 s y 102 mil páginas (3,5 M de filas quitadas por el filtro) → 0,06 ms y 5 páginas; Y, 0,10 → 0,07 ms (50
-- filas, 8 páginas); un contenido normal, 0,09–0,18 → 0,04–0,05 ms. Con 5 M, X tardaba 2,0–2,4 s. Este índice solo NO bastaba (con «sha256 = $1 … order
-- by id desc» el plan seguía en la llave: 1,07 s): la consulta pasa a un rango con el contenido como subconsulta y «order by sha256, id desc», un orden
-- que la llave no da (guardián purgaYFusionConIndice). El «where» de esa consulta implica el de este índice (mismas listas, en el mismo orden).
-- 201 MB con 2 M de veredictos que cuentan (de 3,5 M), 3,9 s en construirse.
-- Sin «concurrently» (como la 0233, la 0235, la 0252 y la 0257: migracionConTransaccion), con el tope de migracionConTope: si la tabla está ocupada al
-- tomar su candado, falla en segundos sin aplicar nada. Mientras se construye, las escrituras de veredictos esperan (en la fase 9 la tabla nace vacía);
-- con la tabla grande de verdad, la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe photo_reviews exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists photo_reviews_memoria_idx on photo_reviews (sha256, id desc)
  where sha256 is not null and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona');

commit;
