"use server";
/* 23 dic (Br-2) · «Creo que me discriminaron» › «Enviar». Solo con sesión y desde nuestra página; la persona sale SIEMPRE de la sesión. El negocio y la propiedad los comprueba
   lib/vivienda-reporte.ts, que abre el caso. Al negocio no se le avisa nada. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import type { ResS } from "@/lib/soporte";
import { reportarDiscriminacion } from "@/lib/vivienda-reporte";

const SIN: ResS = { ok: false, msg: { es: "Entra para enviar tu reporte.", en: "Sign in to send your report." } };
export async function reportarVivienda(x: { negocio: string; item: string | null; texto: string; clave: string | null }): Promise<ResS> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  if (!u) return SIN;
  return reportarDiscriminacion(u.id, { negocio: String(x?.negocio ?? "").slice(0, 80), item: x?.item ? String(x.item).slice(0, 18) : null, texto: String(x?.texto ?? ""), clave: x?.clave ? String(x.clave) : null });
}
