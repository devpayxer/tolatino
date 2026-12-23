-- Seguridad · S-36 · Lo privado de una inscripción (lib/ninos-privado.ts, lib/inscripciones.ts).
-- (1) op_private admite el motivo 'otro': la nota de «Para otra persona» en Cursos y Deporte, cifrada como la de Iglesias y la del niño.
-- (2) Un índice parcial para el barrido: lo que falta por borrar. El de lo que falta por cifrar va aparte, concurrente (0820).
-- Repetible: dos veces deja lo mismo.
-- compatible: el check solo agrega 'otro'
-- Vuelta atrás (la app anterior funciona con esto puesto; solo si hiciera falta quitarlo, y sin filas con motivo 'otro'):
--   begin; drop index if exists op_private_insc_por_borrar_idx;
--   alter table op_private drop constraint op_private_reason_check; alter table op_private add constraint op_private_reason_check check (reason in
--   ('nuevo','seguimiento','receta','papeles','chequeo','primera','caso','carta','fecha','destinatario','nino','casa','fe')); commit;
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table op_private drop constraint if exists op_private_reason_check;
alter table op_private add constraint op_private_reason_check
  check (reason in ('nuevo', 'seguimiento', 'receta', 'papeles', 'chequeo', 'primera', 'caso', 'carta', 'fecha', 'destinatario', 'nino', 'casa', 'fe', 'otro'));

create index if not exists op_private_insc_por_borrar_idx on op_private (operation_id) where reason in ('nino', 'fe', 'otro') and note_enc is not null;

commit;
