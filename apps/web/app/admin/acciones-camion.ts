"use server";
/* C-9 · Las paradas de un camión desde el Super Admin (Negocio 360° › Lo que vende): cancelar una con motivo. Permiso, ciudad, «nada tuyo», avisos y registro: lib/camion-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cancelarParadaEquipo } from "@/lib/camion-equipo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function camionCancelarEquipo(negocio: string, parada: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await cancelarParadaEquipo(s, { parada: String(parada), motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2("Parada cancelada. Se devolvió lo cobrado y se avisó a los dos.", "Stop canceled. Charges were refunded and both were told.") };
}
