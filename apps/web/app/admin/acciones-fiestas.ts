"use server";
/* FI-1a, P3 · Super Admin › Transacciones: cancelar o cerrar una fiesta. Todo lo decide lib/fiestas-equipo.ts › equipoFiesta (permiso, ciudad, nunca lo suyo, motivo y auditoría). */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { contar, sinDevoluciones, textoPanelCancelar } from "@/lib/devolucion-cancelar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { equipoFiesta, type QueEquipo } from "@/lib/fiestas-equipo";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function fiestaEquipo(numero: string, que: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cancela ni cierra fiestas.", "Your role does not cancel or close parties.") };
  const r = await equipoFiesta(s, String(numero ?? ""), String(que ?? "") as QueEquipo, String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/transacciones");
  if (que === "cerrar") return { ok: true, mensaje: E2("Fiesta cerrada. Quedó en la auditoría.", "Party closed. It's in the audit log.") };
  const d = r.dev ? textoPanelCancelar(contar(sinDevoluciones(), r.dev)) : { es: "El depósito se queda con el negocio.", en: "The business keeps the deposit." };
  return { ok: true, mensaje: E2(`Fiesta cancelada. ${d.es} Quedó en la auditoría.`, `Party cancelled. ${d.en} It's in the audit log.`) };
}
