"use server";
/* C-8a y C-8b · Cancelar un evento con comida desde el Super Admin, con motivo (Negocios 360° › Lo que vende). Permisos, ciudad, «nada tuyo», dinero, avisos y registro: lib/catering-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cancelarCateringEquipo, pausaSemanaEquipo } from "@/lib/catering-equipo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function cateringCancelar(negocio: string, numero: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await cancelarCateringEquipo(s, { numero, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2("Evento cancelado. Lo que se había pagado vuelve entero y se avisó a los dos.", "Event cancelled. Everything that was paid goes back and both were told.") };
}
export async function chefPausaEquipo(negocio: string, plan: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await pausaSemanaEquipo(s, { id: plan, pausar: pausar === true, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: pausar === true ? E2("Plan en pausa. Las visitas que faltaban se cancelaron y vuelve lo pagado.", "Plan on hold. Pending visits were cancelled and payments go back.") : E2("Listo. La persona decide si sigue.", "Done. The customer decides whether to continue.") };
}
