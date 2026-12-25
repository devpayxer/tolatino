import type { PoolClient } from "pg";

/* 24 dic (Seguridad · S-95) · Cuánto queda por devolver de un cobro: UNA sola cuenta, la de la base (0612). Nadie resta lo devuelto y lo que va en camino por su lado.
   - En una consulta tuya, con el cobro como «p»: cobro_devuelto(p.id), cobro_queda(p.id) y cobro_en_duda(p.id).
   - Suelta: quedaDe(c, pago), con el cobro ya bloqueado si vas a mover dinero.
   `duda` no nula: todavía no se sabe con certeza cuánto queda. No se fija ningún importe ni se manda nada: «camino» se resuelve sola en minutos (contesta EN_DUDA y vuelve a mirar en
   otra vuelta); «mano» la mira el equipo de dinero. `queda` es entonces lo mínimo seguro.
   S-98 (0617) · `disputa`: el banco tiene una abierta; no sale nada hasta que la cierre. `banco`: lo que el banco ya le devolvió a quien pagó; `queda` y `equipo` ya lo descuentan.
   `equipo`: hasta cuánto puede devolver una persona del equipo (con «mano», ella ya miró Stripe). `camino`: hay alguna sin terminar.
   Guardián unaSolaCuentaDeLoDevuelto; al revés alrevesUnaSolaCuentaDeLoDevuelto; prueba devolver-lo-justo. */
export type Duda = "camino" | "mano" | null;
export async function quedaDe(c: Pick<PoolClient, "query">, pago: string): Promise<{ devuelto: number; queda: number; duda: Duda; equipo: number; camino: boolean; disputa: boolean; banco: number }> {
  return (await c.query<{ devuelto: number; queda: number; duda: Duda; equipo: number; camino: boolean; disputa: boolean; banco: number }>(`select cobro_devuelto($1::bigint) as devuelto, cobro_queda($1::bigint) as queda, cobro_en_duda($1::bigint) as duda,
    cobro_tope_equipo($1::bigint) as equipo, cobro_en_disputa($1::bigint) as disputa, cobro_al_banco($1::bigint) as banco, exists (select 1 from refunds r where r.payment_id = $1::bigint and r.status = 'pending' and r.manual_at is null) as camino`, [pago])).rows[0]!;
}
export const EN_DUDA = { es: "Hay una devolución de este cobro en camino y Stripe todavía no la confirma. Prueba en unos minutos: así vuelve exactamente lo que falta.",
  en: "A refund for this charge is on its way and Stripe has not confirmed it yet. Try again in a few minutes, so exactly what is left goes back." };
export const EN_DUDA_MANO = { es: "Una devolución de este cobro se resolvió a mano y hay que confirmar cuánto volvió. El equipo de To'Latino lo revisa.",
  en: "A refund for this charge was settled by hand and the amount returned must be confirmed. The To'Latino team is reviewing it." };
export const msgDuda = (d: Duda) => (d === "mano" ? EN_DUDA_MANO : EN_DUDA);
/* S-98 · Con una disputa: lo dice igual toda vía (Soporte, Colas, Ayuda, Transacciones, el panel). */
export const EN_DISPUTA = { es: "El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre.",
  en: "The bank has a dispute on this charge: nothing is refunded until it closes." };
export const DEL_BANCO = { es: "El banco ya le devolvió este cobro a quien pagó: no se devuelve otra vez.", en: "The bank already returned this charge to the payer: it is not refunded again." };
/* 25 dic (S-123) · Lo devuelto de un cobro, contando a la que se va a mandar, para mirar si cabe después de lo que dio el banco. Con una resuelta a mano que Stripe ya refleja,
   cobro_devuelto la suma dos veces (en refunded_cents y como pendiente) y frenaba lo que el equipo sí puede devolver: en ese caso, la cuenta de cobro_tope_equipo, y solo para la que pidió una persona del equipo (las del sistema siguen con la más estricta). `r`: el alias de refunds. */
export const DEVUELTO_AL_MANDAR = (r: string) => `(case when ${r}.initiated_by = 'admin' and cobro_en_duda(${r}.payment_id) = 'mano' then (select greatest(q.refunded_cents, coalesce((select sum(z.amount_cents) from refunds z where z.payment_id = q.id and z.status in ('done', 'pending')), 0)) from payments q where q.id = ${r}.payment_id) else cobro_devuelto(${r}.payment_id) end)`;
