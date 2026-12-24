import "server-only";
import { qAcceso } from "./acceso-db";
import type { DevCancelar } from "./devolucion-cancelar";

/* 24 dic (cierre de Comida) · Al cliente: si el negocio ya había devuelto una parte y después el pedido se cancela, «Te devolvimos $11.75» (lo último) chocaba con la
   etiqueta «DEVUELTO $14.25» (todo). Aquí se le pone el total a la frase de lo hecho. Solo lee, y solo lo que ya salió (refunded_cents, y lo que el equipo resolvió a mano, que no entra ahí): con algo todavía en camino, que
   se dice aparte, o con dos cobros devueltos por separado, no se toca nada. */
export async function conLoYaDevuelto(opId: string, L: DevCancelar[]): Promise<DevCancelar[]> {
  const H = L.filter((d) => d.e === "hecha" && d.monto > 0);
  if (H.length !== 1) return L;
  const total = Number((await qAcceso<{ n: number }>({ sistema: "cobros" }, `select coalesce(sum(p.refunded_cents + (select coalesce(sum(r.amount_cents), 0) from refunds r where r.payment_id = p.id and r.manual_at is not null and r.status <> 'done')), 0)::int as n
       from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra')`, [opId])).rows[0]?.n ?? 0);
  return total > H[0]!.monto ? L.map((d) => (d === H[0] ? { ...d, total } : d)) : L;
}
