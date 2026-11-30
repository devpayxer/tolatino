-- 0263 · Lo que decidió una PERSONA de una foto se recuerda sin ventana (30 nov, LAUNCH «Fotos: la aprobación de una persona se pierde detrás de 50
-- veredictos de modelos»). lib/fotos-revision.ts › memoria (en CADA subida de una foto pública y en cada retenida del barrido) leía los 50 veredictos
-- más nuevos que cuentan de ese contenido (capa 1, capa 2 o una persona) y memoriaDe los decidía con «una persona manda». Si una persona aprobaba un
-- contenido para A (apelación ganada) y después 50 cuentas lo subían y la capa 1 o 2 lo rechazaba cada vez, la aprobación salía de la ventana y A
-- volvía a recibir «rechazada»; lib/fotos-revision-copia.ts › bloqueo, que mira toda la historia, sí veía a la persona: las dos decían distinto.
-- Ahora la memoria lee aparte, sin ventana, lo de una persona: su última decisión (publicar o rechazar) por este índice, y si alguna persona lo aprobó
-- para quien lo sube por el segundo (con el MISMO «where»); la ventana de 50 queda solo para los modelos (capa 1 y 2, por photo_reviews_memoria_idx de
-- la 0262, que la implica). Los dos son chicos: solo los veredictos de una persona (una apelación o un caso de Medios marcados cada uno).
-- La consulta, con la técnica de la 0262 (rango «>= (select $1::text) and <= (select $1::text)», «order by sha256, id desc», «limit»): el plan no
-- puede elegir la llave primaria. Medido con EXPLAIN (ANALYZE, BUFFERS) en LAUNCH (jit = off, como la 0133). Guardián purgaYFusionConIndice.
-- Sin «concurrently» (como la 0233, la 0235, la 0252, la 0257 y la 0262: migracionConTransaccion), con el tope de migracionConTope: si la tabla está
-- ocupada al tomar su candado, falla en segundos sin aplicar nada. Mientras se construye, las escrituras de veredictos esperan (en la fase 9 la tabla
-- nace vacía); con la tabla grande de verdad, la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»).
-- compatible: solo dos índices nuevos (no únicos y sin condición que valide nada): la app anterior lee y escribe photo_reviews exactamente igual (su
-- memoria sigue con la ventana de 50 hasta que la nueva la reemplaza; durante el despliegue las dos conviven y la anterior solo decide distinto en el
-- caso que esta arregla).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists photo_reviews_memoria_persona_idx on photo_reviews (sha256, id desc)
  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');
create index if not exists photo_reviews_memoria_persona_quien_idx on photo_reviews (sha256, uploader_id)
  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');

commit;
