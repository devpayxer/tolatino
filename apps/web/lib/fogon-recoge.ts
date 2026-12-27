import "server-only";
import type { PoolClient } from "pg";
import { valor } from "./config";
import type { Recoge } from "./pedidos";

/* F-2 (plan docs/diseno/plan/fogon-f2.md, regla 11) · Entregar al recoger un pedido del Fogón: el código de 4 cifras de quien pidió, o su identificación desde la hora que eligió. El mismo cuadro y la misma
   cuenta de intentos que un apartado pagado de Tiendas (apartados.ts › entregarPagado). Va dentro de la transacción de «Entregado», con el pedido tomado; el código que no es queda contado. */
type No = { ok: false; msg: { es: string; en: string }; codigo: "pide" | "agotado" };
const no = (codigo: No["codigo"], es: string, en: string): No => ({ ok: false, msg: { es, en }, codigo });
export async function recogerConCodigo(c: PoolClient, op: string, x: Recoge | undefined): Promise<No | null> {
  const con = x?.identificacion === true ? "identificacion" : "codigo", codigo = String(x?.codigo ?? "").replace(/\D/g, "").slice(0, 8), max = await valor("entrega_codigo_intentos");
  if (con === "identificacion") {
    if (!(await c.query(`select 1 from operations where id = $1::bigint and scheduled_at <= clock_timestamp()`, [op])).rowCount) return no("pide", "Con identificación se entrega desde la hora que eligió. Antes, pide su código.", "With ID you can hand it over from the time they chose. Before that, ask for the code.");
  } else {
    if (!codigo) return no("pide", "Pide el código de 4 cifras: el cliente lo ve en su pedido.", "Ask for the 4-digit code: the customer sees it in their order.");
    const k = (await c.query<{ cliente: string; n: number }>(`select cliente, intentos as n from delivery_codes where operation_id = $1::bigint for update`, [op])).rows[0];
    const AGOTADO = no("agotado", "El código ya no sirve. Revisa su identificación.", "The code no longer works. Check their ID.");
    if (!k || k.n >= max) return AGOTADO;
    if (codigo !== k.cliente) {
      const n = (await c.query<{ n: number }>(`update delivery_codes set intentos = intentos + 1 where operation_id = $1::bigint returning intentos as n`, [op])).rows[0]!.n, q = max - n;
      return q <= 0 ? AGOTADO : no("pide", `Ese no es su código. Te ${q === 1 ? "queda 1 intento" : `quedan ${q} intentos`}.`, `That is not their code. ${q} ${q === 1 ? "try" : "tries"} left.`);
    }
  }
  await c.query(`update operations set details = details || jsonb_build_object('recogido_con', $2::text) where id = $1::bigint`, [op, con]);
  return null;
}
