"use server";
/* DO-4 · La fila de hoy de una clínica sin cita, lo que hace la persona. El servidor decide si está abierta, el número y si el lugar es suyo. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { apartar, comoVa, moverLugar, type FilaRes } from "@/lib/salud-fila";

const RECARGA: FilaRes = { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
export async function apartarLugar(negocio: string, svc: string, personas: number): Promise<FilaRes> {
  if (!(await mismoOrigen())) return RECARGA;
  const u = await yo();
  if (!u?.first_name) return { ok: false, entrar: true };
  return apartar(u.id, String(negocio ?? ""), String(svc ?? ""), Number(personas));
}
// solo lectura
export async function lugarComoVa(negocio: string) {
  const u = await yo();
  return u ? comoVa(u.id, String(negocio ?? "")) : null;
}
export async function lugarMover(id: string, que: "llegue" | "nove"): Promise<FilaRes> {
  if (!(await mismoOrigen())) return RECARGA;
  const u = await yo();
  if (!u) return { ok: false, entrar: true };
  return moverLugar(u.id, String(id ?? ""), que === "llegue" ? "llegue" : "nove");
}
