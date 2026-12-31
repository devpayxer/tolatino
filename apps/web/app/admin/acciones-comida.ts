"use server";
/* C-7 y C-4b · Comida desde el Super Admin: quitar un ajuste mal puesto y devolver una propina de después. Permiso, ciudad, «nada tuyo», avisos y registro: lib/admin-comida.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { devolverPropinaEquipo, quitarAjusteComida } from "@/lib/admin-comida";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function comidaQuitarAjuste(negocio: string, que: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await quitarAjusteComida(s, { negocio: String(negocio), que: String(que), motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2("Quitado. El negocio ya lo sabe y puede volver a ponerlo.", "Removed. The business knows and can set it again.") };
}
export async function propinaDevolver(numero: string, motivo: string, clave: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await devolverPropinaEquipo(s, { numero: String(numero), motivo, clave: String(clave) });
  revalidatePath("/admin/transacciones");
  return r.ok ? { ok: true, mensaje: E2(`Propina devuelta: ${usd(r.cents)}.`, `Tip refunded: ${usd(r.cents)}.`) } : { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
}
