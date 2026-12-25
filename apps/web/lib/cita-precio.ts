/* Seguridad · S-107 · El precio de una cita, en una lista: lo mismo que precioDe (lib/oficios-texto.ts) dentro de una consulta. `o` es operations.
   Abierto = details.desde y ningún estimado contestado todavía (uno mandado no es un precio aprobado); el tope del rango, details.hasta. Se escribe con precioCitaL.
   Con un estimado o «Algo más» contestado y sin cerrar, el total es lo aprobado: CITA_APROBADO (cita_total_final, la misma cuenta del cierre); null en lo demás. */
const CONTESTADO = (o: string): string => `exists (select 1 from estimates ce where ce.operation_id = ${o}.id and ce.status = 'answered')`;
export const CITA_DESDE = (o: string): string => `(coalesce(${o}.details->>'desde', '') = 'true' and not ${CONTESTADO(o)})`;
export const CITA_HASTA = (o: string): string => `case when ${CITA_DESDE(o)} and ${o}.details->>'hasta' ~ '^[1-9][0-9]{0,8}$' then (${o}.details->>'hasta')::int end`;
export const CITA_APROBADO = (o: string): string => `case when ${o}.kind = 'appointment' and ${o}.status <> 'done' and ${CONTESTADO(o)} then (select ct.total from cita_total_final(${o}.id) ct) end`;
/* Auto y Hogar, sin un precio que cerrar: lo mismo que sinPrecio (lib/oficios-texto.ts) con ningún estimado contestado. */
export const SIN_PRECIO = (o: string): string => `(coalesce(${o}.details->>'rubro', '') in ('auto', 'hogar') and (${CITA_DESDE(o)} or (coalesce(${o}.details->>'nose', '') = 'true' and not ${CONTESTADO(o)})))`;
