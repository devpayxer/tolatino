import "server-only";
import { qAcceso } from "./acceso-db";
import { devolverAlCancelar } from "./cobros";
import type { DevCancelar } from "./devolucion-cancelar";

/* Fiestas (lib/fiestas-*.ts): su depósito vuelve entero; lo retenido se suelta y, si ya estaba cobrado, se devuelve con la misma llave. Las citas van por la puerta común (devolucion-sola.ts). */
type Deposito = { id: string; pay: string | null; pid: string | null; amount: number | null; refunded: number | null };
type ParaDevolver = { actorId: string | null; motivo: string; idem: string; por: "business" | "policy" };
export async function devolverTodo(o: Deposito, x: ParaDevolver): Promise<DevCancelar> {
  const d = await devolverAlCancelar(o, x);
  return d.e === "cobrada" ? devolverLoCobrado(o.id, x) : d;
}
export async function devolverLoCobrado(id: string, x: ParaDevolver): Promise<DevCancelar> {
  const p = (await qAcceso<Deposito>({ sistema: "cobros" },
    `select operation_id::text as id, status as pay, id::text as pid, amount_cents as amount, refunded_cents as refunded from payments where operation_id = $1::bigint and kind = 'deposit' order by payments.id desc limit 1`, [id])).rows[0];
  return p ? devolverAlCancelar(p, x) : { e: "nada", monto: 0 };
}
