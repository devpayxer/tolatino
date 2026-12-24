-- 1164 · 23 dic · Moderación · sanctions.lift_reason_visible: si el motivo con que se levantó una sanción se escribió para la persona. Falso para todo lo anterior (era una nota del equipo) y para
-- lo que no lo diga; lo pone levantarSanciones (lib/apelaciones.ts), que es quien le avisa a la persona con ese motivo. La persona solo lee lift_reason si está en verdadero.
--
-- compatible: columna nueva con valor fijo (no reescribe la tabla); la app anterior no la escribe y queda en falso. Vuelta atrás: se puede dejar. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table sanctions add column if not exists lift_reason_visible boolean not null default false;
commit;
