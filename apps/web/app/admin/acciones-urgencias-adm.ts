"use server";
import { staff } from "@/lib/admin";
import { mismoOrigen } from "@/lib/cuenta";
import { quitarPausa } from "@/lib/urgencia-reclamo";

/* 24 dic · El equipo quita la pausa de urgencias de un negocio (Colas › aprobar, con motivo y en el registro). */
export async function urgenciaQuitarPausa(negocio: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: { es: string; en: string } }> {
  const s = (await mismoOrigen()) ? await staff() : null;
  return s ? quitarPausa(s, String(negocio ?? ""), String(motivo ?? "")) : { ok: false, msg: { es: "No tienes ese permiso.", en: "You do not have that permission." } };
}
