import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { cobrarOperacion } from "./cobros";
import { uuidONulo } from "./llave-sql";
import { deClase } from "./encargos-comun";

/* P-2b (plan docs/diseno/plan/productos-p2b.md) · Las puertas de un encargo con entrega, las mismas para el panel y para el repartidor: no se ofrece, no se
   asigna, no sale y no se entrega si no es su día, no está «Listo» o no se cobró. Lo contesta la base (encargo_motivo_salida, 0552), que además lo exige al
   guardar (operations_encargo_entrega). Lo que no es un encargo con entrega: null, siempre. Guardián encargoConFecha. */
type Bi = { es: string; en: string };
const NO_ES_SU_DIA: Bi = { es: "Es un encargo para otro día: sale en su fecha, cuando está listo.", en: "This special order is for another day: it goes out on its date, once it is ready." };
const MOTIVO: Record<string, Bi> = {
  dia: NO_ES_SU_DIA,
  listo: { es: "Este encargo todavía no está marcado «Listo».", en: "This special order is not marked “Ready” yet." },
  /* S-148 · Lo leen también el repartidor y quien no lleva Cobros: nunca nombra la tarjeta. */
  cobro: { es: "El pago no está confirmado: este encargo todavía no puede salir ni entregarse. Prueba de nuevo en un momento.", en: "The payment is not confirmed: this special order cannot leave or be handed over yet. Try again in a moment." },
};
/* Lo que se le contesta a quien quiere ofrecerlo, tomarlo o asignarlo (null = puede). futuro: la misma regla de reparto-comun (encargoEnSuDiaSql). */
export const noSaleAun = async (c: Pick<PoolClient, "query">, opId: string, futuro: boolean): Promise<Bi | null> => (await motivoSalida(c, opId)) ?? (futuro ? NO_ES_SU_DIA : null);
export async function motivoSalida(c: Pick<PoolClient, "query">, opId: string): Promise<Bi | null> {
  const r = (await c.query<{ m: string | null; clase: string | null }>(`select encargo_motivo_salida($1::bigint) as m, (select e.clase from operation_encargos e where e.operation_id = $1::bigint) as clase`, [opId])).rows[0];
  return r?.m ? deClase(MOTIVO[r.m] ?? NO_ES_SU_DIA, r.clase) : null;
}
/* Antes de «En camino» o «Entregado» (fuera de la transacción del paso): se intenta cobrar lo pendiente. quien: el negocio, o el repartidor que lo lleva.
   Solo un encargo aceptado, en su día y con el cobro todavía retenido. */
export async function cobrarAntesDeSalir(quien: { negocio: string } | { repartidor: string }, numero: string): Promise<void> {
  const neg = "negocio" in quien;
  // El repartidor de un encargo es siempre del equipo de ese negocio (d.business_id = o.business_id): uno independiente no lleva encargos.
  const o = (await qAcceso<{ id: string }>({ sistema: "encargos" },
    `select o.id::text from operations o join operation_encargos e on e.operation_id = o.id where o.number = $1 and o.kind in ('order', 'market_order') and o.status = 'confirmed'
        and ${neg ? "o.business_id = $2" : "exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.business_id = o.business_id and d.user_id = $2::uuid and d.status = 'active')"}
        and (now() at time zone (select timezone from cities where id = o.city_id))::date >= e.fecha and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'held')`,
    [numero, neg ? quien.negocio : uuidONulo(quien.repartidor)])).rows[0];
  if (o) await cobrarOperacion(o.id);
}
export async function sigueSinCobrar(c: PoolClient, opId: string): Promise<boolean> {
  await ponerAcceso(c, { sistema: "encargos" });
  return ((await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' and status = 'held'`, [opId])).rowCount ?? 0) > 0;
}
