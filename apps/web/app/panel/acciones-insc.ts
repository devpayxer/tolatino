"use server";
/* Inscripciones desde el panel (4ee · fase4-edu-ninos-deporte.md §4ee): Confirmar · Otro grupo · No hay cupo; empezó / terminó (con
   certificado); cancelar una inscripción o el grupo entero (motivo obligatorio, devolución completa a todos); confirmar la baja de una
   membresía; ofrecer el cupo a la lista de espera; marcar la cuota del plan pagada en la escuela. Miembro activo con acceso a «Hoy y
   pedidos» (parte ord); cancelar con dinero que devolver pide además «Cobros» (parte pay). El servidor decide todo (lib/inscripciones.ts). */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { sigueViniendo } from "@/lib/ninos-sigue";
import { mismoOrigen } from "@/lib/cuenta";
import { cancelarGrupo, cancelarInscNegocio, confirmarBaja, marcarCuota, marcarGrupo, marcarInsc, ofrecerCupo, responderInsc, type PasoInsc } from "@/lib/inscripciones";
import { accesoPanel } from "@/lib/panel";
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
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  return a && ["NEG-EDU", "NEG-NINOS", "NEG-DEPORTE", "NEG-FE"].includes(a.negocio.category_id) ? a : null; // 4ie: Iglesias (fechas y catecismo, $0)
}
export async function inscResponder(id: string, numero: string, paso: PasoInsc, alt?: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["confirmar", "otro", "nohay"].includes(paso)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await responderInsc(a.negocio.id, String(numero ?? ""), paso, a.yo.id, alt == null ? undefined : String(alt)))); // S-148
}
export async function inscMarcar(id: string, numero: string, que: "empezo" | "termino", cert?: boolean): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["empezo", "termino"].includes(que)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await marcarInsc(a.negocio.id, String(numero ?? ""), que, a.yo.id, cert === true)));
}
export async function inscMarcarGrupo(id: string, grupo: string, que: "empezo" | "termino", cert?: boolean): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  if (!["empezo", "termino"].includes(que)) return no("Ese paso no existe.", "That step does not exist.");
  return respuestaSegunCobros(a, r2(await marcarGrupo(a.negocio.id, String(grupo ?? ""), que, a.yo.id, cert === true)));
}
export async function inscCancelarNeg(id: string, numero: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return rDev(await cancelarInscNegocio(a.negocio.id, String(numero ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
export async function inscCancelarGrupo(id: string, grupo: string, motivo: string): Promise<Res & { devolucion?: DevCuenta }> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return rDev(await cancelarGrupo(a.negocio.id, String(grupo ?? ""), String(motivo ?? ""), a.yo.id, !!(await accesoPanel(id, "pay"))), a);
}
export async function inscConfirmarBaja(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await confirmarBaja(a.negocio.id, String(numero ?? ""), a.yo.id)));
}
export async function inscOfrecer(id: string, entrada: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await ofrecerCupo(a.negocio.id, String(entrada ?? ""), a.yo.id)));
}
export async function inscCuota(id: string, numero: string, n: number): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await marcarCuota(a.negocio.id, String(numero ?? ""), Number(n), a.yo.id)));
}
/* Ni-1 · «Sí, sigue viniendo», dicho por el lugar. */
export async function inscSigueNeg(id: string, numero: string): Promise<Res> {
  const a = await entrar(id); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await sigueViniendo({ negocio: a.negocio.id, actor: a.yo.id }, String(numero ?? ""))));
}
