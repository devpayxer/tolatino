"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { borrarNinoYa } from "@/lib/ninos-privado";

export async function borrarNinoAccion(numero: string): Promise<{ ok: true } | { ok: false; msg: { es: string; en: string } }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const r = await borrarNinoYa(u.id, String(numero ?? ""));
  return r.ok ? { ok: true } : { ok: false, msg: { es: r.es, en: r.en } };
}
