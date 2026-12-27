-- 1084 · 24 dic · Doctores (DO-3): «Ocultar lo de Doctores en Mi cuenta», para un teléfono que usa más de una persona de la familia. La portada de Mi cuenta deja de nombrar consultorios;
--   todo sigue en Reservas, Pedidos y Mensajes. Lo decide el servidor (lib/mi-cuenta.ts › resumen).
-- compatible: una columna con su valor por omisión (apagado); la app anterior no la usa. Vuelta atrás: se puede dejar puesta.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table users add column if not exists health_hidden boolean not null default false;

commit;
