"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { direccionBien } from "@/lib/urgencia-reclamo";

/* 24 dic · La persona contesta «La dirección está bien» a quien dejó su urgencia diciendo que estaba mal. */
export async function urgenciaDireccionBien(numero: string): Promise<{ ok: true } | { ok: false; msg: { es: string; en: string } }> {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? direccionBien(u.id, String(numero ?? "")) : { ok: false, msg: { es: "Entra a tu cuenta.", en: "Sign in to your account." } };
}
