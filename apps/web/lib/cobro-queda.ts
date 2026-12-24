import type { PoolClient } from "pg";

/* 24 dic (Seguridad · S-95) · Cuánto queda por devolver de un cobro: UNA sola cuenta, la de la base (0612). Nadie resta lo devuelto y lo que va en camino por su lado.
   - En una consulta tuya, con el cobro como «p»: cobro_devuelto(p.id), cobro_queda(p.id) y cobro_en_duda(p.id).
   - Suelta: quedaDe(c, pago), con el cobro ya bloqueado si vas a mover dinero.
   `duda` no nula: todavía no se sabe con certeza cuánto queda. No se fija ningún importe ni se manda nada: «camino» se resuelve sola en minutos (contesta EN_DUDA y vuelve a mirar en
   otra vuelta); «mano» la mira el equipo de dinero. `queda` es entonces lo mínimo seguro.
   `equipo`: hasta cuánto puede devolver una persona del equipo (con «mano», ella ya miró Stripe). `camino`: hay alguna sin terminar.
   Guardián unaSolaCuentaDeLoDevuelto; al revés alrevesUnaSolaCuentaDeLoDevuelto; prueba devolver-lo-justo. */
export type Duda = "camino" | "mano" | null;
export async function quedaDe(c: Pick<PoolClient, "query">, pago: string): Promise<{ devuelto: number; queda: number; duda: Duda; equipo: number; camino: boolean }> {
  return (await c.query<{ devuelto: number; queda: number; duda: Duda; equipo: number; camino: boolean }>(`select cobro_devuelto($1::bigint) as devuelto, cobro_queda($1::bigint) as queda, cobro_en_duda($1::bigint) as duda,
    cobro_tope_equipo($1::bigint) as equipo, exists (select 1 from refunds r where r.payment_id = $1::bigint and r.status = 'pending' and r.manual_at is null) as camino`, [pago])).rows[0]!;
}
export const EN_DUDA = { es: "Hay una devolución de este cobro en camino y Stripe todavía no la confirma. Prueba en unos minutos: así vuelve exactamente lo que falta.",
  en: "A refund for this charge is on its way and Stripe has not confirmed it yet. Try again in a few minutes, so exactly what is left goes back." };
export const EN_DUDA_MANO = { es: "Una devolución de este cobro se resolvió a mano y hay que confirmar cuánto volvió. El equipo de To'Latino lo revisa.",
  en: "A refund for this charge was settled by hand and the amount returned must be confirmed. The To'Latino team is reviewing it." };
export const msgDuda = (d: Duda) => (d === "mano" ? EN_DUDA_MANO : EN_DUDA);
