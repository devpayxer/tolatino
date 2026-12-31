"use server";
/* C-8a y C-8b · Catering, chef, barra sin alcohol y camión para un evento, desde el panel. Mismo sitio, miembro activo del negocio, y su parte: los ajustes van con «Lo que vendes» (cat); contestar y
   cancelar, con «Hoy y pedidos» (ord). Lo que manda el panel son líneas y textos: el total, el impuesto, el depósito y el plazo los calcula la base. Cancelar con dinero de por medio pide además «Cobros». */
import { mismoOrigen } from "@/lib/cuenta";
import { cancelarCateringNegocio, guardarAjustesCatering, noPuedoCatering, proponerCatering, quienVa, type AjustesIn, type PropuestaIn } from "@/lib/catering-panel";
import { terminarSemanaNegocio } from "@/lib/chef-semana";
import { accesoPanel } from "@/lib/panel";
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const r2 = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });
async function entrar(id: unknown, parte: "ord" | "cat") { if (!(await mismoOrigen())) return null; return typeof id === "string" ? accesoPanel(id, parte) : null; }

export async function cateringGuardar(id: string, clase: string, p: AjustesIn): Promise<Res> {
  const a = await entrar(id, "cat"); if (!a) return SIN_ACCESO;
  if (!p || typeof p !== "object") return no("Revisa los números.", "Check the numbers.");
  return r2(await guardarAjustesCatering(a.negocio.id, a.yo.id, String(clase ?? ""), p));
}
export async function cateringProponer(id: string, numero: string, p: PropuestaIn): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  if (!p || typeof p !== "object") return no("Revisa la propuesta.", "Check the proposal.");
  return respuestaSegunCobros(a, r2(await proponerCatering(a.negocio.id, String(numero ?? ""), a.yo.id, p)));
}
export async function cateringNoPuedo(id: string, numero: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await noPuedoCatering(a.negocio.id, String(numero ?? ""), a.yo.id, String(motivo ?? ""))));
}
export async function cateringCancelarNeg(id: string, numero: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await cancelarCateringNegocio(a.negocio.id, String(numero ?? ""), a.yo.id, String(motivo ?? ""), !!(await accesoPanel(id, "pay")))));
}
/* C19 · Quién va a la casa. */
export async function cateringQuienVa(id: string, numero: string, miembro: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return r2(await quienVa(a.negocio.id, String(numero ?? ""), a.yo.id, String(miembro ?? "")));
}
export async function chefTerminarNeg(id: string, plan: string, motivo: string): Promise<Res> {
  const a = await entrar(id, "ord"); if (!a) return SIN_ACCESO;
  return respuestaSegunCobros(a, r2(await terminarSemanaNegocio(a.negocio.id, String(plan ?? ""), a.yo.id, String(motivo ?? ""), !!(await accesoPanel(id, "pay")))));
}
