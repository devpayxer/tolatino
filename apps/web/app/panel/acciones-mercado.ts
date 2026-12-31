"use server";
/* El pedido del mercado desde el panel (4p): aceptar / no puedo, pesar con la foto de la balanza, «no hay» (quitar o proponer
   un sustituto), mandar el peso al cliente, listo / en camino y lo recogió / entregado. Mismo sitio, miembro activo con
   acceso a «Hoy y pedidos» (parte ord); el servidor decide todo y cada paso queda en la línea de tiempo del pedido. */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import { errorDeBaseAlcohol } from "@/lib/alcohol-pantallas";
import { noHay, pasoMercado, pesarLinea, type PasoMerc } from "@/lib/mercado";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";
import type { ResNoEntregadoPanel } from "./acciones-pedidos";
import type { DevCuenta, SoltadaVista } from "@/lib/devolucion-cancelar";
import { leerDecimal, numeroDe, primerMal } from "@/lib/dinero-comun";

const SIN: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown) { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, "ord") : null; }
// 9v (quinta tanda) · retenida: la pasarela no soltó todavía la retención que se soltaba (cobros › soltarRetencion): el panel no dice «se liberó».
// 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
// S-82 · mensaje: lo que pasó con el dinero al rechazar (soltado, o cobrado y devuelto), para que el panel lo diga.
type Bi = { es: string; en: string };
/* a: quien actúa; sin «Cobros», la respuesta va sin lo del dinero (S-148). */
const r2 = (r: { ok: true; soltada?: SoltadaVista; mensaje?: Bi; neutro?: Bi } | { ok: false; msg: Bi; neutro?: Bi }, a: { kind: string; partes: readonly string[] }): Res & { soltada?: SoltadaVista; mensaje?: { es: string; en: string } } => respuestaSegunCobros<Res & { soltada?: SoltadaVista; mensaje?: Bi }>(a, (r.ok ? { ...(r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }), ...(r.mensaje ? { mensaje: r.mensaje } : {}) } : { ok: false, mensaje: r.msg }), r.neutro);

export async function mercPaso(id: string, numero: string, paso: PasoMerc, motivo?: { m: string; t: string }): Promise<Res & { soltada?: SoltadaVista; mensaje?: { es: string; en: string } }> {
  const a = await entrar(id); if (!a) return SIN;
  if (!["aceptar", "rechazar", "mandar", "mas", "listo", "camino", "entregado"].includes(paso)) return { ok: false, mensaje: { es: "Ese paso no existe.", en: "That step does not exist." } };
  // 9al-8 · Un error crudo de la base (alcohol_entrega, sin_revision, alcohol_ramp…) se dice en palabras, nunca tal cual.
  try { return r2(await pasoMercado(a.negocio.id, String(numero ?? ""), paso, a.yo.id, motivo), a); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, mensaje: m }; throw e; }
}
/* A-1 · «Cancelar pedido» de un pedido del mercado YA ACEPTADO que no ha salido, con motivo. Mueve dinero: el dueño, «todo el panel» o quien tiene «Hoy y
   pedidos» Y «Cobros», como en Comida (acciones-pedidos › pedidoCancelar). Con DoorDash vivo no: primero se cancela el viaje. */
export async function mercCancelarNegocio(id: string, numero: string, motivo: string, texto: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN;
  const dueno = a.kind === "owner" || a.partes.includes("all");
  if (!dueno && !a.partes.includes("pay")) return { ok: false, mensaje: { es: "Cancelar un pedido aceptado devuelve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Cancelling an accepted order refunds money: the owner or someone with “Payouts” does it." } };
  const r = await (await import("@/lib/pedido-cancelar")).cancelarAceptadoNegocio({ negocio: a.negocio.id, numero: String(numero ?? ""), userId: a.yo.id, motivo, texto, puedeDrive: dueno });
  return r.ok ? { ok: true, devolucion: r.devolucion } : { ok: false, mensaje: r.msg };
}
/* A-1 · «No se pudo entregar» de un pedido del mercado que ya salió (lib/encargo-no-entregado.ts decide si se puede y cuánto vuelve). El mismo permiso. */
export async function mercNoEntregado(id: string, numero: string, motivo: string, visto: number): Promise<ResNoEntregadoPanel> {
  const a = await entrar(id); if (!a) return SIN;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return { ok: false, mensaje: { es: "Cerrar un pedido que no se entregó mueve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Closing an undelivered order moves money: the owner or someone with “Payouts” does it." } };
  if (!/^M-\d{1,10}$/.test(String(numero ?? ""))) return { ok: false, mensaje: { es: "Ese pedido no existe.", en: "That order does not exist." } };
  const r = await (await import("@/lib/encargo-no-entregado")).noEntregado({ negocio: a.negocio.id, numero: String(numero), userId: a.yo.id, motivo, visto });
  return r.ok ? { ok: true, devolucion: r.devolucion, dinero: r.dinero } : { ok: false, mensaje: r.msg, ...(r.cambio != null ? { cambio: r.cambio } : {}), ...(r.faltan ? { faltan: r.faltan } : {}) };
}
export async function mercPesar(id: string, numero: string, linea: string, lb: string, foto: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN;
  const mal = primerMal([lb, (t) => leerDecimal(t, { decimales: 3 })]);
  if (mal) return { ok: false, mensaje: mal };
  return r2(await pesarLinea(a.negocio.id, String(numero ?? ""), String(linea ?? ""), numeroDe(lb, (t) => leerDecimal(t, { decimales: 3 }), 0), String(foto ?? ""), a.yo.id), a);
}
export async function mercNoHay(id: string, numero: string, linea: string, sustituto: string | null): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN;
  return r2(await noHay(a.negocio.id, String(numero ?? ""), String(linea ?? ""), sustituto == null ? null : String(sustituto), a.yo.id), a);
}
/* La tarjeta ya no se deja cobrar y el pedido se recoge: se paga en la tienda (lib/otra-tarjeta.ts decide). Suelta la retención: el mismo permiso que cancelar. */
export async function mercEnTienda(id: string, numero: string): Promise<Res & { monto?: number }> {
  const a = await entrar(id); if (!a) return SIN;
  if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return { ok: false, mensaje: { es: "Cobrarle en la tienda quita el pago con tarjeta: lo hace el dueño o quien tiene «Cobros».", en: "Charging at the store removes the card payment: the owner or someone with “Payouts” does it." } };
  const r = await (await import("@/lib/otra-tarjeta")).cobrarEnTienda(a.negocio.id, String(numero ?? ""), a.yo.id);
  return r.ok ? { ok: true, monto: r.monto } : { ok: false, mensaje: r.msg };
}
