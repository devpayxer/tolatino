"use server";
/* Hogar H-3 · «No me siento seguro»: la sesión decide quién es; el servidor decide si puede (lib/seguridad-cita.ts). La pantalla solo manda el número de la cita. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { reportarSeguridad } from "@/lib/seguridad-cita";
import type { Bi } from "@/lib/confianza-comun";

const NO: Bi = { es: "No se pudo enviar. Si estás en peligro, llama al 911.", en: "It could not be sent. If you are in danger, call 911." };
export async function noMeSientoSeguro(numero: string): Promise<{ ok: true; caso: string } | { ok: false; mensaje: Bi }> {
  const u = (await mismoOrigen()) ? await yo() : null;
  if (!u) return { ok: false, mensaje: NO };
  return reportarSeguridad(u.id, String(numero)).catch(() => ({ ok: false as const, mensaje: NO }));
}
