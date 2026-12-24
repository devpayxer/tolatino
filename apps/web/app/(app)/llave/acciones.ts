"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { darLlave, llaveVista, type Como, type Dada } from "@/lib/llave-servidor";

/* Seguridad · S-65 · La llave de lo que se va a hacer, siempre a nombre de quien tiene la sesión. */
export async function pedirLlave(clase: string, sobre: string, como: Como): Promise<Dada> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const c = como && typeof como === "object" ? { ...(typeof como.no === "string" ? { no: como.no } : {}), ...(como.otro === true ? { otro: true as const } : {}) } : null;
  return darLlave(u.id, String(clase ?? ""), String(sobre ?? ""), c);
}
/* La respuesta llegó a la pantalla. */
export async function verLlave(clave: string): Promise<{ antes: boolean }> {
  if (!(await mismoOrigen())) return { antes: false };
  const u = await yo();
  return u ? llaveVista(u.id, String(clave ?? "")) : { antes: false };
}
