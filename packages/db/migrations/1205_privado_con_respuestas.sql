-- 1205 · 24 dic (Niños y Deporte · Ni-1) · Las respuestas a las preguntas del servicio en la cita de un niño van con sus demás datos, cifradas (lib/ninos-privado.ts): caben en
-- op_private.note_enc (antes 1400 bytes; las respuestas admiten 8000, la 0487).
-- compatible: solo sube un tope; la app anterior escribe menos.
-- Vuelta atrás: puede quedarse. Nada se borra.
begin;
set local lock_timeout = '5s';
alter table op_private drop constraint if exists op_private_note_enc_check;
alter table op_private add constraint op_private_note_enc_check check (note_enc is null or octet_length(note_enc) between 29 and 9800) not valid;
commit;
