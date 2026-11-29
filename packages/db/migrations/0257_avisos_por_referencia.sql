-- 0257 · Los avisos se leen por su referencia con un índice (29 nov, LAUNCH 9b «Llaves de texto, lo que quedó fuera del punto (2)», punto (b)).
-- La app pregunta «¿ya se mandó el aviso de ESTO?» por (ref_kind, ref_id) sin persona: el barrido de las cancelaciones busca los cambios de fecha cuyo
-- aviso se cortó (lib/evt-cambios.ts, `not exists … n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text`, en CADA vuelta), yaAvisados (quiénes ya
-- recibieron el aviso de un cambio o una cancelación), el boleto comprado (boletos.ts), el pago retenido (evt-liquidacion.ts), el certificado de un pase
-- (pases/certificado.ts), la alerta de un respaldo (sistema/despliegues.ts) y la de una llave que vence (sistema/salud.ts). notifications solo tenía
-- índices por persona, por fecha y el de las campañas abiertas (0138: (ref_id) where ref_kind = 'campaign' and read_at is not null): cada una de esas
-- lecturas recorría la tabla entera. Medido con 2 M de avisos (EXPLAIN ANALYZE, BUFFERS; base desechable): el barrido, 102–107 ms y 43 mil páginas
-- (unión hash contra todos los avisos de ese tipo, con dos trabajadores en paralelo; lineal con la tabla) → 0,5 ms y 140 páginas (una búsqueda por
-- índice por cambio); cada «¿ya se mandó?», 92–100 ms → 0,03–0,07 ms. El índice: 29 MB con 2 M de avisos, 2,8 s en construirse.
-- (ref_kind, ref_id) con «where ref_kind is not null»: toda lectura por referencia dice `ref_kind = …`, que lo cumple aunque el tipo llegue como
-- parámetro (yaAvisados: también en el plan genérico; un «where ref_kind <> 'campaign'» se medía 5 MB más chico pero con un parámetro solo lo
-- usa el plan a medida). Las campañas siguen con el suyo (cuenta las abiertas sin ir a la tabla). Guardián avisoPorReferenciaConIndice.
-- Sin «concurrently» (como la 0233, la 0235 y la 0252: migracionConTransaccion), con el tope de migracionConTope: si la tabla está ocupada al tomar su
-- candado, falla en segundos sin aplicar nada. Mientras se construye, las escrituras de avisos esperan (2,8 s con 2 M de avisos; en la fase 9 la tabla
-- nace vacía). Con la tabla grande de verdad, la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists notifications_ref_idx on notifications (ref_kind, ref_id) where ref_kind is not null;

commit;
