"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { apartadoNegocio, type QueNegocioApt } from "@/lib/apartados";

import type { DevCancelar } from "@/lib/devolucion-cancelar";

type Bi = { es: string; en: string };
/* P-1 · «Lo recogió» de un pagado en línea también dice qué pasó con el cobro: cobrado o pendiente (la pasarela no contestó); y en un «no», caja (la tarjeta no pasó:
   cuánto se cobra en la caja antes de entregarlo) o agotado (el código ya no sirve: queda «Revisé su identificación»). */
export type ResApartadoPanel = { ok: true; cobro?: "cobrado" | "pendiente"; monto?: number; devolucion?: DevCancelar } | { ok: false; mensaje: Bi; caja?: { monto: number }; agotado?: true };

/* Apartados (4f-3) desde el panel: lo tengo, falta uno, no lo tengo, lo recogió. Pide «Hoy y pedidos» (ord). Auditoría. */
const SIN = { ok: false as const, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const QUE = new Set(["tengo", "no", "recogio", "falta", "talla", "enviado", "entregado", "pagoTienda", "cancelarPlan", "listo", "cancelarEncargo"]);
export async function apartadoAccionPanel(id: string, numero: string, a: QueNegocioApt): Promise<ResApartadoPanel> {
  if (!(await mismoOrigen())) return SIN;
  const x = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!x) return SIN;
  if (!a || !QUE.has(String(a.que))) return { ok: false, mensaje: { es: "Esa acción no existe.", en: "That action does not exist." } };
  // P-2 (como BX en Comida) · Cancelar algo ya cobrado devuelve dinero: el dueño, «todo el panel» o quien tiene «Hoy y pedidos» Y «Cobros».
  if ((a.que === "cancelarEncargo" || a.que === "cancelarPlan") && x.kind !== "owner" && !x.partes.includes("all") && !x.partes.includes("pay"))
    return { ok: false, mensaje: { es: "Cancelarlo devuelve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Cancelling it refunds money: the owner or someone with “Payouts” does it." } };
  // P-1 · La auditoría dice si se entregó con identificación; nunca lleva el código que se escribió.
  // 9n · La auditoría entra en la misma transacción que el paso del apartado (guardián auditoriaEnLaTransaccion).
  const r = await apartadoNegocio(x.negocio.id, String(numero ?? ""), a, x.yo.id, (c) => c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [x.yo.id, `apartado.${a.que}`, x.negocio.id, x.negocio.city_id, JSON.stringify({ apartado: numero, ...(a.que === "recogio" && a.identificacion === true ? { con: "identificacion" } : {}) })]));
  if (!r.ok) return { ok: false, mensaje: r.msg, ...(r.caja ? { caja: r.caja } : {}), ...(r.agotado ? { agotado: true as const } : {}) };
  // P-2 · «Lo tengo» de un encargo también dice su cobro (al confirmar se cobra todo), y cancelarlo, qué pasó con la devolución.
  return { ok: true, ...(r.cobro ? { cobro: r.cobro, monto: r.monto } : {}), ...(r.devolucion ? { devolucion: r.devolucion } : {}) };
}
