"use server";
/* Los viajes desde el panel (4y-1): responder (Confirmar · Otra salida · No hay cupo), la salida (va tarde · salió · llegó ·
   cancelar con motivo, devolución completa a todos), Abordó / No llegó y el vehículo completo (salió · llegó). Miembro activo
   con acceso a «Hoy y pedidos» (parte ord). El servidor decide todo y cada paso queda en la línea de tiempo del viaje. */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { asignarChofer } from "@/lib/chofer";
import { mandarPrecio, pasoEnvio } from "@/lib/envios";
import { abordo, cancelarSalida, negocioCancela, pasoSalida, pasoViaje, responderViaje } from "@/lib/viajes";
import { proponerCambio } from "@/lib/viajes-cambios";
import type { DevCuenta, SoltadaVista } from "@/lib/devolucion-cancelar";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
// 9v (quinta tanda) · retenida: la pasarela no soltó todavía la retención que se soltaba (cobros › soltarRetencion): el panel no dice «se liberó».
// 26 nov (LAUNCH (2)) · soltada: también la que Stripe ya había cobrado (devolucion-cancelar › vistaSoltada); el panel la dice con notaAlSoltar.
const r2 = (r: { ok: true; soltada?: SoltadaVista } | { ok: false; msg: { es: string; en: string } }): Res & { soltada?: SoltadaVista } => (r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, mensaje: r.msg });
// 9v · El negocio canceló: la acción también dice lo que pasó con cada devolución (hechas · en camino · no salieron), para que el panel no diga «todos reciben su dinero» sin mirar.
const rDev = (r: { ok: true; devolucion?: DevCuenta } | { ok: false; msg: { es: string; en: string } }, a: Parameters<typeof respuestaSegunCobros>[0]): Res & { devolucion?: DevCuenta } => respuestaSegunCobros(a, r.ok ? { ok: true, devolucion: r.devolucion } : { ok: false, mensaje: r.msg }); // S-148
async function entrar(id: unknown) {
  if (!(await mismoOrigen())) return null;
  if (typeof id !== "string") return null;
  const a = await accesoPanel(id, "ord");
  return a && a.negocio.category_id === "NEG-TRANS" ? a : null;
}

export async function viajeResponder(id: string, numero: string, paso: "confirmar" | "otra" | "nopuedo", run?: string, day?: string, m?: number): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["confirmar", "otra", "nopuedo"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await responderViaje(a.negocio.id, String(numero ?? ""), paso, a.yo.id, paso === "otra" ? { run: run == null ? undefined : String(run), day: day == null ? undefined : String(day), m: m == null ? undefined : Number(m) } : undefined))); // S-148
}
export async function viajeSalida(id: string, run: string, paso: "tarde" | "salio" | "llego", min?: number): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["tarde", "salio", "llego"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await pasoSalida(a.negocio.id, String(run ?? ""), paso, a.yo.id, min == null ? undefined : Number(min))));
}
export async function viajeCancelarSalida(id: string, run: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return rDev(await cancelarSalida(a.negocio.id, String(run ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
export async function viajeNegocioCancela(id: string, numero: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return rDev(await negocioCancela(a.negocio.id, String(numero ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
/* 23 dic (TR-1, regla 9) · Pedir otra hora (o salida) o bajar el precio de lo confirmado: el cliente decide. */
export async function viajePedirCambio(id: string, numero: string, x: { run?: string; day?: string; m?: number; cents?: number; motivo?: string }): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await proponerCambio(a.negocio.id, String(numero ?? ""), { run: x?.run == null ? undefined : String(x.run), day: x?.day == null ? undefined : String(x.day), m: x?.m == null ? undefined : Number(x.m), cents: x?.cents == null ? undefined : Number(x.cents), motivo: String(x?.motivo ?? "") }, a.yo.id, !!(await accesoPanel(id, "pay")))));
}
export async function viajeAbordo(id: string, numero: string, si: boolean): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await abordo(a.negocio.id, String(numero ?? ""), si === true, a.yo.id)));
}
export async function viajePasoPriv(id: string, numero: string, paso: "salio" | "llego"): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["salio", "llego"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await pasoViaje(a.negocio.id, String(numero ?? ""), paso, a.yo.id)));
}

/* 4y-2 · La mudanza: mandar el precio cerrado (vale 48 h). La caja: recogida hecha · salió del almacén (rastreo) · entregada. */
export async function viajePrecio(id: string, numero: string, cents: number, inc: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await mandarPrecio(a.negocio.id, String(numero ?? ""), Number(cents), String(inc ?? ""), a.yo.id)));
}
export async function viajeEnvio(id: string, numero: string, paso: "recogida" | "salio" | "entregada", rastreo?: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["recogida", "salio", "entregada"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await pasoEnvio(a.negocio.id, String(numero ?? ""), paso, a.yo.id, rastreo == null ? undefined : String(rastreo))));
}

/* 4y-3b · El chofer de la salida (un repartidor del equipo); null lo quita. */
export async function viajeChofer(id: string, run: string, chofer: string | null): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await asignarChofer(a.negocio.id, String(run ?? ""), chofer == null ? null : String(chofer), a.yo.id)));
}
