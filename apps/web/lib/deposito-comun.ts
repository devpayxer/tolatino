/* 24 dic (dinero) · Cómo se dice el depósito de una operación. Sin importaciones: la usan el servidor y las pruebas.
   CAPTURA_TERMINAL · Lo que Stripe contesta a una captura cuando el intento ya no se deja cobrar (nunca más: cancelado, sin tarjeta, la autorización venció). */
export const CAPTURA_TERMINAL = new Set(["canceled", "requires_payment_method", "charge_expired_for_capture", "no_existe"]);
export const CAPTURA_TERMINAL_SQL = `('canceled', 'requires_payment_method', 'charge_expired_for_capture', 'no_existe')`; // los mismos, para una consulta fija (guardián pedidoCobroDicho)
/* Con la operación aceptada, lo retenido que ya no se deja cobrar no se cobró ni se va a cobrar: se dice «failed» (no se cobró), nunca «retenido». En lo demás, lo que dice la base.
   25 dic · También cuando fue la pasarela la que canceló la retención de algo aceptado (stripe-eventos la deja «released» con ese código): no se soltó por gusto, no se cobró. */
export const pagoDicho = (operacion: string, pago: string | null, codigo: string | null): string | null =>
  (pago === "held" || pago === "released") && ["confirmed", "done"].includes(operacion) && CAPTURA_TERMINAL.has(codigo ?? "") ? "failed" : pago;
export const depositoCobrado = (pago: string | null): boolean => pago === "captured" || pago === "partially_refunded" || pago === "refunded";
/* 24 dic · Antes de retener: las fotos que lleva la cita siguen siendo de la persona y están a la vista. Se bloquean hasta guardar la cita (la que ya no está no deja una retención a medias).
   La foto va a la cita, que es privada: la ven la persona y el negocio. */
export async function fotosListas(c: { query: (sql: string, v: unknown[]) => Promise<{ rowCount: number | null }> }, userId: string, fotos: string[]): Promise<boolean> {
  return !fotos.length || (await c.query(`select id from media where id = any($1::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible' for update`, [fotos, userId])).rowCount === fotos.length;
}
/* Al retener, el «no» que no deja nada en la tarjeta (el banco dijo que no, o no se le llegó a preguntar) y el «no se sabe». Solo con el primero se dice que no se cobró nada. */
type NoRetuvo = { codigo: string; mensaje: { es: string; en: string }; sinSaber?: true };
export const nadaSalio = (r: NoRetuvo): boolean => !r.sinSaber && !["sin_respuesta", "red", "otro_monto"].includes(r.codigo);
export const alNoRetener = (r: NoRetuvo, mas: { es: string; en: string }): { es: string; en: string } => (nadaSalio(r) ? { es: `${r.mensaje.es} ${mas.es}`, en: `${r.mensaje.en} ${mas.en}` } : r.mensaje);

/* 25 dic (Hogar) · El estado del negocio y el de la casa, guardados en la cita al nacer, en su transacción: el tope del estado al aprobar (deposito-tope.ts) mira estos, no los de hoy.
   La llama todo motor que crea una cita de Hogar. Guardián topeAntesDeTerminar. */
export async function anotarEstados(c: { query: (t: string, p?: unknown[]) => Promise<unknown> }, opId: string): Promise<void> {
  await c.query(`update operations o set details = o.details || jsonb_build_object('estados', jsonb_build_object('neg', estado_negocio(o.business_id),
      'casa', (select coalesce(a.state, estado_de_zip(a.zip)) from user_homes h join user_addresses a on a.id = h.address_id where h.id = uuid_o_nulo(o.details#>>'{casa,id}') and h.user_id = o.user_id)))
    where o.id = $1::bigint and o.kind = 'appointment' and o.details->>'rubro' = 'hogar' and not o.details ? 'estados'`, [opId]);
}
