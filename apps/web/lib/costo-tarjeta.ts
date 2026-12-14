import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { costoSim, pasarela } from "./pagos/pasarela";
import { hayAcceso, ponerAcceso, qAcceso } from "@/lib/acceso-db";

/* E1 (LAUNCH 875, §6 #24) · El costo de la tarjeta que To'Latino absorbe cuando devuelve todo (un evento cancelado por el organizador): antes era siempre un
   estimado (2.9 % + 30 ¢ de lo devuelto); ahora es lo que Stripe de verdad se quedó del cobro (balance_transaction.fee, solo «stripe_fee»: Stripe no lo
   devuelve al devolver), guardado en payments.stripe_fee_cents (0321) y nunca editable por nadie (solo lo escribe el servidor, una vez).
   De dónde sale, sin llamadas de más:
   - la conciliación diaria (lib/conciliacion.ts): la lista de PaymentIntents del día ya viene con su cargo; ahora con su balance_transaction expandido
     (pasarela › stripeDelDia) y guardarCostos los escribe todos en una sentencia;
   - al cancelar (lib/evt-cambios.ts › procesarCancelacion), si la conciliación todavía no lo trajo, leerCostoDeOperacion lo pregunta (una llamada, fuera
     de la transacción);
   - si Stripe no contesta o todavía no hay balance_transaction, el estimado de siempre (estimado) y el libro lo dice así.
   En el sandbox el simulador cobra la tarifa estándar de Stripe en EE. UU. (pasarela › costoSim), así que el estimado y el «real» coinciden ahí: la
   diferencia solo se ve con Stripe de verdad (modo prueba). Prueba: pruebas/e2e/stripe9q.cjs. */
export const estimado = costoSim;

/* La conciliación: los costos que vinieron con la lista del día, a los cobros que todavía no lo tienen (una vez: nunca se pisa uno ya guardado). */
export async function guardarCostos(L: { id: string; costo?: number | null }[]): Promise<number> {
  const v = L.filter((x) => typeof x.costo === "number" && Number.isInteger(x.costo) && x.costo >= 0 && /^pi_[A-Za-z0-9_]{3,200}$/.test(x.id));
  if (!v.length) return 0;
  return (await qAcceso({ sistema: "costo-tarjeta" }, 
    `update payments p set stripe_fee_cents = v.fee, stripe_fee_at = now() from unnest($1::text[], $2::int[]) as v(pi, fee)
      where p.stripe_payment_intent = v.pi and p.stripe_fee_cents is null and p.status in ('captured', 'partially_refunded', 'refunded')`,
    [v.map((x) => x.id), v.map((x) => x.costo as number)])).rowCount ?? 0;
}

/* Antes de devolver todo una orden: si su cobro todavía no tiene el costo real, se le pregunta a la pasarela (fuera de la transacción). Nunca lanza: si no
   contesta, el costo queda como estimado. */
export async function leerCostoDeOperacion(op: string): Promise<boolean> {
  try {
    const p = (await qAcceso<{ id: string; pi: string }>({ sistema: "costo-tarjeta" }, 
      `select id::text, stripe_payment_intent as pi from payments where operation_id = $1::bigint and kind = 'full' and stripe_fee_cents is null and stripe_payment_intent is not null
          and status in ('captured', 'partially_refunded', 'refunded')`, [op])).rows[0];
    if (!p) return false;
    const r = await pasarela.costoTarjeta(p.pi);
    if (!r.ok || r.centavos === null) return false;
    return !!(await qAcceso({ sistema: "costo-tarjeta" }, `update payments set stripe_fee_cents = $2, stripe_fee_at = now() where id = $1::bigint and stripe_fee_cents is null`, [p.id, r.centavos])).rowCount;
  } catch { return false; }
}

/* Lo que To'Latino absorbe de la tarjeta al devolver `devuelto` de la orden `op` (en la transacción de la devolución): lo real del cobro en proporción a lo
   devuelto (todo, si se devuelve todo); sin lo real, el estimado de lo devuelto. real: si salió de Stripe. */
export async function costoAbsorbido(c: Pick<PoolClient, "query">, op: string, devuelto: number): Promise<{ centavos: number; real: boolean }> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "costo-tarjeta" }); // Seguridad · S-02 (0471)
  if (devuelto <= 0) return { centavos: 0, real: false };
  const p = (await c.query<{ fee: number | null; amt: number }>(`select stripe_fee_cents as fee, amount_cents as amt from payments where operation_id = $1::bigint and kind = 'full'`, [op])).rows[0];
  if (p && p.fee !== null && p.amt > 0) return { centavos: Math.round(p.fee * Math.min(1, devuelto / p.amt)), real: true };
  return { centavos: estimado(devuelto), real: false };
}
