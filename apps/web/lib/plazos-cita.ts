/* Los plazos que un negocio puede elegir para contestar una cita (la base admite de 1 a 48). Menos de 24: horas con el local abierto; 24 o más: de reloj, y al menos
   plazo_min_abierto_h con el local abierto. */
export const PLAZOS_CITA_H = [1, 2, 4, 8, 24, 48];
/* Lo que se guarda: entero de 1 a 48; cualquier otra cosa, nulo = se queda como estaba. */
export const plazoCitaH = (x: unknown): number | null => { const n = Number(x); return Number.isInteger(n) && n >= 1 && n <= 48 ? n : null; };
