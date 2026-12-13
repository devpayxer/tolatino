"use server";
/* El pedido del mercado desde el panel (4p): aceptar / no puedo, pesar con la foto de la balanza, «no hay» (quitar o proponer
   un sustituto), mandar el peso al cliente, listo / en camino y lo recogió / entregado. Mismo sitio, miembro activo con
   acceso a «Hoy y pedidos» (parte ord); el servidor decide todo y cada paso queda en la línea de tiempo del pedido. */
import { mismoOrigen } from "@/lib/cuenta";
import { errorDeBaseAlcohol } from "@/lib/alcohol-pantallas";
import { noHay, pasoMercado, pesarLinea, type PasoMerc } from "@/lib/mercado";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";
import type { SoltadaVista } from "@/lib/devolucion-cancelar";

const SIN: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown) { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, "ord") : null; }
// 9v (quinta tanda) · retenida: la pasarela no soltó todavía la retención que se soltaba (cobros › soltarRetencion): el panel no dice «se liberó».
// 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
const r2 = (r: { ok: true; soltada?: SoltadaVista } | { ok: false; msg: { es: string; en: string } }): Res & { soltada?: SoltadaVista } => (r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, mensaje: r.msg });

export async function mercPaso(id: string, numero: string, paso: PasoMerc): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN;
  if (!["aceptar", "rechazar", "mandar", "mas", "listo", "camino", "entregado"].includes(paso)) return { ok: false, mensaje: { es: "Ese paso no existe.", en: "That step does not exist." } };
  // 9al-8 · Un error crudo de la base (alcohol_entrega, sin_revision, alcohol_ramp…) se dice en palabras, nunca tal cual.
  try { return r2(await pasoMercado(a.negocio.id, String(numero ?? ""), paso, a.yo.id)); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, mensaje: m }; throw e; }
}
export async function mercPesar(id: string, numero: string, linea: string, lb: string, foto: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN;
  return r2(await pesarLinea(a.negocio.id, String(numero ?? ""), String(linea ?? ""), Number(String(lb ?? "").replace(",", ".")), String(foto ?? ""), a.yo.id));
}
export async function mercNoHay(id: string, numero: string, linea: string, sustituto: string | null): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN;
  return r2(await noHay(a.negocio.id, String(numero ?? ""), String(linea ?? ""), sustituto == null ? null : String(sustituto), a.yo.id));
}
