"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { anotarme, contestarFila } from "@/lib/fila-hoy";

/* C-11a · La persona y la fila de hoy: anotarse, decir «Voy» y salir. Solo la suya; el servidor lo decide todo (lib/fila-hoy.ts). */
type R = { ok: true } | { ok: false; entrar?: boolean; msg: { es: string; en: string } };
export async function filaAnotar(negocio: string, personas: number): Promise<R> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo.", en: "Could not do it." } };
  const u = await yo();
  if (!u?.first_name) return { ok: false, entrar: true, msg: { es: "Entra para anotarte.", en: "Sign in to join." } };
  return anotarme(u.id, String(negocio ?? ""), Number(personas));
}
export async function filaContestar(id: string, que: "voy" | "salir"): Promise<R> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo.", en: "Could not do it." } };
  const u = await yo();
  if (!u) return { ok: false, entrar: true, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (que !== "voy" && que !== "salir") return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  const r = await contestarFila(u.id, String(id ?? ""), que);
  return r.ok ? { ok: true } : r;
}
