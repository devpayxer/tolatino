-- 1187 · 24 dic · Profesionales · PR-2b H1 · Lo que la persona contesta a las preguntas de su trámite («¿ya tienes fecha de audiencia?») va cifrado con la nota, en op_private: solo lo lee la oficina
-- de esa cita (la misma RLS), y se borra con la nota y al borrar la cuenta (packages/db/mapa-de-datos.json).
--
-- compatible: una columna que admite nulo. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table op_private add column if not exists answers_enc bytea;
alter table op_private drop constraint if exists op_private_respuestas;
alter table op_private add constraint op_private_respuestas check (answers_enc is null or octet_length(answers_enc) between 29 and 9000) not valid;
alter table op_private validate constraint op_private_respuestas;
comment on column op_private.answers_enc is 'Cifrado (lib/cifrado.ts): las respuestas a las preguntas del trámite, con su pregunta. Nunca en operations.customer_answers.';
commit;
