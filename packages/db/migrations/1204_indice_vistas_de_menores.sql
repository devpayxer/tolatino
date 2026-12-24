-- migrar: sin transaccion, indice concurrente
-- 1204 · 24 dic (Niños y Deporte · Ni-1) · Super Admin › Sistema › Quién vio datos de un menor.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists audit_entries_menores_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists audit_entries_menores_idx on audit_entries (id desc) where action in ('nino.ver', 'insc.ver_nino', 'cita.ver_nino');
