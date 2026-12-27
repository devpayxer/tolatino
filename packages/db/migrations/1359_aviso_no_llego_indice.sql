-- migrar: sin transaccion, indice concurrente
-- 1359 · 24 dic · S-121 · El barrido de los avisos de «No llegó» de Doctores (1358) los busca por su fecha.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists notifications_nollego_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notifications_nollego_idx on notifications (created_at) where tpl in ('sal_cita_noshow', 'sal_cita_noshow_fix', 'sal_sifui_ok', 'biz_sal_sifui_ok');
