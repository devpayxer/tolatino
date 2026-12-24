-- 0825 · 23 dic · Seguridad · S-46 · Cuándo cerró el equipo de To'Latino una solicitud de empleo, al ocultar su vacante por seguridad.
--   · cut_at: la fecha. Con ella el negocio deja de recibir los datos de quien aplicó (lib/solicitante.ts) y la persona lee que la vacante ya no está disponible.
--   · La escribe solo cortarSolicitudes (lib/jobs.ts). No se vacía si la vacante vuelve a mostrarse: la persona puede volver a aplicar.
--
-- compatible: una columna nueva y vacía que la app anterior no lee ni escribe. Repetible.
-- Vuelta atrás: la columna puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table job_applications add column if not exists cut_at timestamptz;
commit;
