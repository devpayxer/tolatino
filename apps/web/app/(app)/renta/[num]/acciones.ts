"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { leerEntero } from "@/lib/dinero-comun";
import { rentaCliente, rentaVolvi, type QueCliente } from "@/lib/rentas";

/* La persona sobre su renta: ya no la necesita, un día más, cambiar la tarjeta, decidir sobre un daño o sobre los días tarde, decir que ya la devolvió (S-86), o contestar si se la
   entregan antes de su día (S-70: clave = la propuesta que vio). */
type Bi = { es: string; en: string };
const QUE = new Set<QueCliente>(["cancelar", "dia", "tarjeta", "dano_ok", "dano_no", "tarde_ok", "tarde_no", "adelanto_si", "adelanto_no"]);
/* S-86 · visto: en «Está bien» a la cuenta de los días tarde, los centavos que la pantalla enseñó; el motor los compara (montoVisto). */
/* 9t8 · clave: la del toque de «Un día más» (la misma si se repite el mismo intento; el servidor nunca cobra dos días por una clave).
   29 nov (LAUNCH 9q) · verificar: el banco pide autenticar «un día más»: la pantalla abre la hoja y, al confirmar, solo vuelve a leer
   la renta: nunca vuelve a llamar esta acción (con otra clave cobraría otro día; guardián diaMasConToque). */
export async function rentaAccion(numero: string, que: QueCliente, pm?: string, clave?: string, visto?: number, fin?: string): Promise<{ ok: true; ya?: true } | { ok: false; msg: Bi; verificar?: import("@/lib/pagos/pasarela").Verificar }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!QUE.has(que)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  if (que === "dia" && !/^\d{4}-\d{2}-\d{2}$/.test(String(fin ?? ""))) return { ok: false, msg: { es: "Actualiza la pantalla y vuelve a intentarlo.", en: "Refresh the screen and try again." } };
  const r = await rentaCliente(u.id, String(numero ?? ""), que, typeof pm === "string" ? pm : undefined, typeof clave === "string" ? clave : undefined, { total: visto }, typeof fin === "string" ? fin : undefined);
  return r.ok ? { ok: true, ...(r.ya ? { ya: true as const } : {}) } : { ok: false, msg: r.msg, ...(r.verificar ? { verificar: r.verificar } : {}) };
}
/* Seguridad · S-86 · «Ya la devolví»: con la foto (de media, subida por la misma persona) y, en vehículos, las millas del tablero si las escribe. El día y la hora los pone el servidor. */
export async function rentaDevuelta(numero: string, foto: string, millas: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const m = String(millas ?? "").trim(), leidas = leerEntero(m, { min: 0, max: 9_999_999 });
  const r = await rentaVolvi(u.id, String(numero ?? ""), { foto: String(foto ?? ""), millas: m === "" ? null : leidas.ok ? leidas.v : NaN });
  return r.ok ? { ok: true } : { ok: false, msg: r.msg };
}
