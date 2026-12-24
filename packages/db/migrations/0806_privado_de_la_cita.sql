-- 0806 · Seguridad · S-36 · Lo privado de una cita se guarda y se borra junto (lib/citas-flujo.ts borrarNotas, con sp_notas_purga_dias).
-- (1) op_private gana el sitio del nombre del paciente cuando es otra persona: patient_enc, siempre cifrado (AES-256-GCM, lib/cifrado.ts), y de su edad
--     solo «menor» o «adulto» (patient_age). La RLS de op_private (0391) es por fila: cubre también estas columnas, sin política ni permiso nuevos.
-- (2) El índice de lo que falta por borrar: lo de las inscripciones (niño, iglesia, otra persona) y la casa tiene su plazo y su barrido, y queda fuera; una fila sale de él al borrarse.
-- Idempotente: dos veces deja lo mismo.
-- compatible: dos columnas que aceptan nulo y un índice no único; la app anterior no las nombra y lee y escribe op_private igual.
-- Vuelta atrás (la app anterior funciona con ellas puestas; solo si hiciera falta quitarlas, sin nombres guardados):
--   begin; drop index if exists op_private_por_borrar_idx; alter table op_private drop column if exists patient_age, drop column if exists patient_enc; commit;
begin;
set local lock_timeout = '5s';

alter table op_private add column if not exists patient_enc bytea;
alter table op_private add column if not exists patient_age text;

alter table op_private drop constraint if exists op_private_patient_enc_check;
alter table op_private add constraint op_private_patient_enc_check check (patient_enc is null or (octet_length(patient_enc) >= 29 and octet_length(patient_enc) <= 400));
alter table op_private drop constraint if exists op_private_patient_age_check;
alter table op_private add constraint op_private_patient_age_check check (patient_age is null or patient_age in ('menor', 'adulto'));

drop index if exists op_private_por_borrar_idx;
create index op_private_por_borrar_idx on op_private (operation_id)
 where (note_enc is not null or patient_enc is not null or patient_age is not null or purge_at is null or coalesce(reason, 'destinatario') <> 'destinatario')
   and coalesce(reason, '') not in ('nino', 'fe', 'casa', 'otro');

comment on column op_private.patient_enc is 'Nombre del paciente cuando es otra persona: cifrado (AES-256-GCM). Se borra con la nota y el motivo (sp_notas_purga_dias).';
comment on column op_private.patient_age is 'Edad del paciente: solo menor o adulto. Se borra con el nombre.';

commit;
