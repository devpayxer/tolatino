-- 0608 · Seguridad · S-74 (24 dic) · El teléfono de una persona, a un negocio, solo mientras dura (lib/ve-telefono.ts).
--   · tel_negocio_h y tel_empleo_dias: los plazos, dato del Super Admin (Configuración › Negocios).
--   · job_postings.filled_at: desde cuándo está cubierta la vacante. Las cubiertas de antes quedan sin fecha: cerradas.
--   · Índice de disputes por operación (la regla lo mira).
-- Idempotente y compatible: la app anterior no usa nada de esto.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('tel_negocio_h', 0, 168, 48, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"El negocio ve el teléfono del cliente · después de terminar","en":"The business sees the client’s phone · after it ends"}', '{"es":"Horas después de terminar o cancelarse una cita, un pedido o una reserva. Con un reclamo o una disputa abiertos, mientras duren. Después se escriben por Mensajes.","en":"Hours after a booking, order or reservation ends or is cancelled. With an open claim or dispute, for as long as it lasts. After that, they write through Messages."}', true, null, null, 160),
  ('tel_empleo_dias', 0, 90, 30, '{"es":"días","en":"days"}', 'negocios', '{"es":"El negocio ve el teléfono de un candidato · vacante cubierta","en":"The business sees a candidate’s phone · job filled"}', '{"es":"Días después de cubrir la vacante, solo de a quien llamó o invitó a una entrevista. De los demás deja de verse al cerrarla, retirarse o no ser seleccionados.","en":"Days after the job is filled, only for people it called or invited to an interview. For everyone else it stops when the job closes, they withdraw or they are not selected."}', true, null, null, 161)
on conflict (key) do nothing;
alter table job_postings add column if not exists filled_at timestamptz;
create index if not exists disputes_operation_idx on disputes (operation_id);
commit;
