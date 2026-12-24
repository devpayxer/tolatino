"use server";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Los puestos en el panel del mercado de agricultores. Los puestos, su lista, sus vendedores y los ajustes: miembro con
   «Lo que vendes» (parte cat). Contestar apartados, «No voy» y «Hoy no abrimos»: miembro con «Hoy y pedidos» (parte ord). Mismo sitio; el servidor decide
   (lib/puestos.ts) y cada cambio deja su línea en la auditoría, en la misma transacción. */
import { mismoOrigen, normalizarTelefono } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Bi } from "@/lib/puestos-comun";
import { anularInvitacion, guardarAjustes, guardarMiPuesto, guardarProducto, guardarPuesto, hayProducto, hoyNoAbrimos, invitarVendedor, noVoy, pasoApartado, quitarProducto, quitarPuesto, quitarVendedor, renovarLista, siVoy, type AjustesPuestos, type PasoApartado, type ProductoIn, type ProgramasIn, type PuestoIn, type Quien, type ResP } from "@/lib/puestos";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const entrar = async (id: unknown, parte: "cat" | "ord"): Promise<Acceso | null> => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, parte) : null);
/* El mercado y quién lo hace salen de su acceso al panel, nunca de la pantalla. */
type Extra = { id?: string; codigo?: string; n?: number; cancelados?: number };
async function hacer(negocio: unknown, parte: "cat" | "ord", f: (q: Extract<Quien, { negocio: string }>) => Promise<ResP & Extra>): Promise<Res & Extra> {
  const a = await entrar(negocio, parte);
  if (!a) return SIN_ACCESO;
  const r = await f({ negocio: a.negocio.id, actor: a.yo.id });
  return r.ok ? r : { ok: false, mensaje: r.msg, ...(r.confirma ? { confirma: r.confirma } : {}) };
}

export async function puestosAjustes(negocio: string, x: AjustesPuestos): Promise<Res> { return hacer(negocio, "cat", (q) => guardarAjustes(q.negocio, q.actor, x)); }
export async function puestosGuardar(negocio: string, id: string | null, x: PuestoIn): Promise<Res & { id?: string }> { return hacer(negocio, "cat", (q) => guardarPuesto(q.negocio, q.actor, id, x)); }
export async function puestosFicha(negocio: string, id: string, x: { vende: Bi; foto: string | null; pagos: string[]; programas: ProgramasIn; confirmar?: boolean }): Promise<Res> { return hacer(negocio, "cat", (q) => guardarMiPuesto(q, id, x)); }
export async function puestosQuitar(negocio: string, id: string): Promise<Res & { cancelados?: number }> { return hacer(negocio, "cat", (q) => quitarPuesto(q.negocio, q.actor, id)); }
export async function puestosInvitar(negocio: string, id: string, nombre: string, tel: string): Promise<Res & { codigo?: string }> {
  return hacer(negocio, "cat", (q) => invitarVendedor(q.negocio, q.actor, id, nombre, normalizarTelefono(String(tel ?? "")) ?? ""));
}
export async function puestosAnularInvitacion(negocio: string, id: string): Promise<Res> { return hacer(negocio, "cat", (q) => anularInvitacion(q.negocio, q.actor, id)); }
export async function puestosQuitarVendedor(negocio: string, id: string): Promise<Res> { return hacer(negocio, "cat", (q) => quitarVendedor(q.negocio, q.actor, id)); }
export async function puestosProducto(negocio: string, id: string, producto: string | null, x: ProductoIn): Promise<Res & { id?: string }> { return hacer(negocio, "cat", (q) => guardarProducto(q, id, producto, x)); }
export async function puestosHay(negocio: string, id: string, producto: string, hay: boolean): Promise<Res> { return hacer(negocio, "cat", (q) => hayProducto(q, id, producto, hay === true)); }
export async function puestosQuitarProducto(negocio: string, id: string, producto: string): Promise<Res> { return hacer(negocio, "cat", (q) => quitarProducto(q, id, producto)); }
export async function puestosRenovar(negocio: string, id: string): Promise<Res & { n?: number }> { return hacer(negocio, "cat", (q) => renovarLista(q, id)); }
export async function puestosPaso(negocio: string, id: string, numero: string, paso: PasoApartado, motivo?: string): Promise<Res> { return hacer(negocio, "ord", (q) => pasoApartado(q, id, numero, paso, motivo)); }
export async function puestosNoVa(negocio: string, id: string, fecha: string): Promise<Res & { cancelados?: number }> { return hacer(negocio, "ord", (q) => noVoy(q, id, String(fecha ?? ""))); }
export async function puestosSiVa(negocio: string, id: string, fecha: string): Promise<Res> { return hacer(negocio, "ord", (q) => siVoy(q, id, String(fecha ?? ""))); }
export async function puestosNoAbrimos(negocio: string, fecha: string, motivo: "clima" | "cerrado"): Promise<Res & { cancelados?: number }> { return hacer(negocio, "ord", (q) => hoyNoAbrimos(q.negocio, q.actor, String(fecha ?? ""), motivo)); }
