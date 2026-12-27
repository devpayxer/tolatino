"use server";
/* C-10 · Comida por semana desde el Super Admin (Negocios 360° › Lo que vende): ver un plan (sin nombres ni platos) y, con motivo, saltar la próxima, terminar el plan o devolver. Permisos, ciudad,
   «nada tuyo», avisos y registro: lib/semana-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff, type Staff } from "@/lib/admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { devolverSemanaEquipo, devolverUna, saltarProxima, terminarPlanEquipo, unPlanAdmin, type UnPlanAdmin } from "@/lib/semana-equipo";
import type { ResAdm } from "./acciones-colas";

export async function semanaPlanVer(negocio: string, id: string): Promise<UnPlanAdmin | null> {
  const s = await staff();
  if (!s || !s.puede("neg", "ver")) return null;
  const p = await unPlanAdmin(s, String(id));
  return p && p.negocio === String(negocio) ? p : null;
}
type R = { ok: true } | { ok: false; msg: { es: string; en: string } };
async function hacer(negocio: string, f: (s: Staff) => Promise<R>, bien: { es: string; en: string }): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await f(s);
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2(bien.es, bien.en) };
}
export async function semanaSaltarPlan(negocio: string, plan: string, motivo: string): Promise<ResAdm> {
  return hacer(negocio, (s) => saltarProxima(s, { plan: String(plan), motivo }), { es: "Semana saltada: no se le cobra. Se avisó a los dos.", en: "Week skipped: they won’t be charged. Both were told." });
}
export async function semanaTerminarPlan(negocio: string, plan: string, motivo: string): Promise<ResAdm> {
  return hacer(negocio, (s) => terminarPlanEquipo(s, { plan: String(plan), motivo }), { es: "Plan terminado. Se avisa a los dos.", en: "Plan ended. Both will be told." });
}
export async function semanaDevolverPersona(negocio: string, caja: string, motivo: string): Promise<ResAdm> {
  return hacer(negocio, (s) => devolverUna(s, { caja: String(caja), motivo }), { es: "Devuelto. Se avisó a los dos.", en: "Refunded. Both were told." });
}
export async function semanaDevolverTodo(negocio: string, semana: string, motivo: string): Promise<ResAdm> {
  return hacer(negocio, (s) => devolverSemanaEquipo(s, { semana: String(semana), motivo }), { es: "Semana cancelada. Lo cobrado vuelve a cada persona; si algún pago está en disputa, lo decide el banco.", en: "Week cancelled. What was charged goes back to each person; if a payment is in dispute, the bank decides." });
}
