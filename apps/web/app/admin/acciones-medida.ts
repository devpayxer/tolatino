"use server";
/* C-7c · Cerrar un pedido de precio desde el Super Admin, con motivo (Negocios 360° › Lo que vende). Permisos, ciudad, «nada tuyo», avisos y registro: lib/medida-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { cerrarMedida } from "@/lib/medida-equipo";
import type { ResAdm } from "./acciones-colas";

export async function medidaCerrar(negocio: string, id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await cerrarMedida(s, { id: String(id), motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: E2("Pedido de precio cerrado. Se avisó a los dos, con el motivo.", "Price request closed. Both were told, with the reason.") };
}
