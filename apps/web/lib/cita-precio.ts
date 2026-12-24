/* Seguridad · S-107 · El precio de una cita, en una lista: lo mismo que precioDe (lib/oficios-texto.ts) dentro de una consulta. `o` es operations.
   Abierto = details.desde y ningún estimado todavía (con uno, manda el estimado); el tope del rango, details.hasta. Se escribe con precioCitaL. */
export const CITA_DESDE = (o: string): string => `(coalesce(${o}.details->>'desde', '') = 'true' and not exists (select 1 from estimates ce where ce.operation_id = ${o}.id))`;
export const CITA_HASTA = (o: string): string => `case when ${CITA_DESDE(o)} and ${o}.details->>'hasta' ~ '^[1-9][0-9]{0,8}$' then (${o}.details->>'hasta')::int end`;
