-- migrar: sin transaccion, indice concurrente
-- 0452 · Seguridad · S-17 (rev9u, 0259–0263; LAUNCH 0263 M4) · La memoria por contenido de cada subida (lib/fotos-revision.ts › memoriaConReportes)
-- pregunta si ese contenido (sha256) está oculto AHORA por la capa 3 (reportes) y sin decidir: si lo está, la subida nueva queda retenida para una persona.
-- Índice parcial con solo esas filas (las que la capa 3 oculta y nadie decidió todavía: pocas; salen solas al decidirse), por sha256: la pregunta lee
-- a lo sumo unas pocas entradas y nunca recorre media. media es una tabla grande (migracionGrandeSinBloqueo): va concurrente, en su propio archivo sin
-- transacción (migrar.sh lo aplica fuera de begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe media exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists media_oculta_por_reportes_sha on media (sha256)
  where status = 'review' and rev_capa = 'c3' and rev_llave is not null and purged_at is null;
