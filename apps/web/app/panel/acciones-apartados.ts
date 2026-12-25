"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { llevaCobros, respuestaSegunCobros } from "@/lib/sin-cobros";
import { apartadoNegocio, type QueNegocioApt } from "@/lib/apartados";

import type { DevCancelar } from "@/lib/devolucion-cancelar";

type Bi = { es: string; en: string };
/* P-1 · «Lo recogió» de un pagado en línea también dice qué pasó con el cobro: cobrado o pendiente (la pasarela no contestó); y en un «no», caja (la tarjeta no pasó:
   cuánto se cobra en la caja antes de entregarlo) o agotado (el código ya no sirve: queda «Revisé su identificación»). */
export type ResApartadoPanel = { ok: true; cobro?: "cobrado" | "pendiente"; monto?: number; devolucion?: DevCancelar; dinero?: Bi; ya?: true } | { ok: false; mensaje: Bi; caja?: { monto: number }; agotado?: true };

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
  if (!r.ok) return { ok: false, mensaje: (!llevaCobros(x) && r.neutro) || r.msg, ...(r.caja ? { caja: r.caja } : {}), ...(r.agotado ? { agotado: true as const } : {}) };
  // P-2 · «Lo tengo» de un encargo también dice su cobro (al confirmar se cobra todo), y cancelarlo, qué pasó con la devolución.
  return respuestaSegunCobros(x, { ok: true, ...(r.cobro ? { cobro: r.cobro, monto: r.monto } : {}), ...(r.devolucion ? { devolucion: r.devolucion } : {}), ...(r.dinero ? { dinero: r.dinero } : {}), ...(r.dicho ? { dicho: r.dicho } : {}), ...(r.ya ? { ya: true as const } : {}) });
}
/* A-1 · «No se pudo entregar» de un envío de la tienda que ya salió: solo «No pudimos llevarlo», con todo de vuelta (lib/encargo-no-entregado.ts decide). Mueve
   dinero: el dueño, «todo el panel» o quien tiene «Hoy y pedidos» Y «Cobros». */
export async function apartadoNoEntregado(id: string, numero: string, motivo: string, visto: number): Promise<{ ok: true; devolucion: DevCancelar; dinero?: Bi } | { ok: false; mensaje: Bi; cambio?: number }> {
  if (!(await mismoOrigen())) return SIN;
  const x = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!x) return SIN;
  if (x.kind !== "owner" && !x.partes.includes("all") && !x.partes.includes("pay")) return { ok: false, mensaje: { es: "Cerrar un envío que no se entregó mueve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Closing an undelivered shipment moves money: the owner or someone with “Payouts” does it." } };
  if (!/^A-\d{1,10}$/.test(String(numero ?? ""))) return { ok: false, mensaje: { es: "Ese apartado no existe.", en: "That hold does not exist." } };
  const r = await (await import("@/lib/encargo-no-entregado")).noEntregado({ negocio: x.negocio.id, numero: String(numero), userId: x.yo.id, motivo, visto });
  return r.ok ? { ok: true, devolucion: r.devolucion, ...(r.dinero ? { dinero: r.dinero } : {}) } : { ok: false, mensaje: r.msg, ...(r.cambio != null ? { cambio: r.cambio } : {}) };
}
/* TIE-0 · S4 · Soltar un apartado ya confirmado, con su motivo (lib/apartado-soltar.ts decide). Sin dinero en la app basta «Hoy y pedidos»; con dinero, además
   «Cobros» (o el dueño, o todo el panel): lo mira el servidor con los candados puestos. */
export async function apartadoSoltar(id: string, numero: string, motivo: string, texto: string, faltan: string[]): Promise<{ ok: true; dinero: Bi; vuelven: number; quedan: number } | { ok: false; mensaje: Bi }> {
  if (!(await mismoOrigen())) return SIN;
  const x = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!x) return SIN;
  const cobros = x.kind === "owner" || x.partes.includes("all") || x.partes.includes("pay");
  const r = await (await import("@/lib/apartado-soltar")).soltarApartadoNegocio({ negocio: x.negocio.id, userId: x.yo.id, cobros, numero: String(numero ?? ""), motivo, texto, faltan }, (c) => c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'apartado.soltar', 'business', $2, $3, null, $4::jsonb)`,
    [x.yo.id, x.negocio.id, x.negocio.city_id, JSON.stringify({ apartado: String(numero), motivo: String(motivo) })]));
  return r.ok ? r : { ok: false, mensaje: r.msg };
}
