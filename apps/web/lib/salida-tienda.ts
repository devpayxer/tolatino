import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { refDe } from "./cobros";
import { dineroNegocio, seDebe, type Deuda } from "./devolucion-sola";
import type { DevCancelar } from "./devolucion-cancelar";

/* S-82 · Lo común de las salidas de una tienda (apartados, layaway, encargos y lo que salió y no se entregó): quien termina una operación deja escrito, en su misma transacción, que el
   dinero vuelve (lib/devolucion-sola.ts es quien lo devuelve). Orden de candados, siempre: los cobros por id → el plan (layaway) → la operación. pagarCuota toma solo el plan: agrega su cobro y no espera por ninguno. Guardián salidaTiendaDevuelve. */
type Bi = { es: string; en: string };
/* Los cobros de la operación, antes que la operación: quien está cobrando y quien está cerrando se esperan, no se bloquean entre sí. */
export async function tomarCobros(c: PoolClient, op: string): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  await c.query(`select 1 from payments p where p.operation_id = $1::bigint order by p.id for update`, [op]);
}
/* Escribe la deuda si hay algo retenido o cobrado (con los cobros ya tomados); false = no hay dinero del que hablar. `dicha`: la operación sigue viva (pasa a la caja, se envía): el aviso de
   «terminó sin hacerse» sería mentira, así que lo dicen los avisos de siempre de una retención suelta o de una devolución. */
export async function deber(c: PoolClient, x: Deuda & { dicha?: boolean }): Promise<boolean> {
  const { dicha, ...d } = x;
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "cobros" });
  if (!(await c.query(`select 1 from payments p where p.operation_id = $1::bigint and p.status in ('held', 'captured', 'partially_refunded') and (cardinality($2::text[]) = 0 or p.kind = any($2::text[])) limit 1`, [d.opId, d.kinds ?? []])).rowCount) return false;
  await seDebe(c, d);
  if (dicha) await c.query(`update refund_dues set told_at = now() where idem_key = $1 and told_at is null`, [d.idem]);
  return true;
}
/* Al negocio, lo que pasó con el dinero cuando nada más se lo dice (venció sola). La misma llave que usa el barrido: una sola vez. */
export async function decirNegocio(x: { biz: string; kind: string; num: string }, idem: string, L: DevCancelar[]): Promise<void> {
  if (!L.length) return;
  const R = refDe(x.kind, x.num);
  await (await import("./avisos")).avisarNegocio(x.biz, "biz_dev_sola", { num: R.num, dinero: dineroNegocio(L) }, { href: `/panel/${x.biz}/hoy?det=${x.kind === "hold" ? "apt" : x.kind === "market_order" ? "merc" : "ped"}:${x.num}`, ref: R.ref, unaVez: `biz_dev_sola:${idem}` });
}
/* Una frase dentro de otra: con espacio delante. */
export const conEspacio = (t: Bi): Bi => ({ es: t.es ? ` ${t.es.trim()}` : "", en: t.en ? ` ${t.en.trim()}` : "" });
