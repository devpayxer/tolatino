-- 1325 · 24 dic · Lo que falta por borrar de una cita (0806) cuenta también las respuestas a las preguntas del trámite (answers_enc, 1187): el índice usa la misma condición que
--   borrarNotas (lib/citas-flujo.ts). Guardián loPrivadoDeLaCita.
-- compatible: solo cambia un índice; la app anterior sigue con el mismo resultado. Vuelta atrás: el índice de la 0806. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
drop index if exists op_private_por_borrar_idx;
create index op_private_por_borrar_idx on op_private (operation_id)
 where (note_enc is not null or answers_enc is not null or patient_enc is not null or patient_age is not null or purge_at is null or coalesce(reason, 'destinatario') <> 'destinatario')
   and coalesce(reason, '') not in ('nino', 'fe', 'casa', 'otro');
commit;
