"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { rentaCliente, type QueCliente } from "@/lib/rentas";

/* La persona sobre su renta: ya no la necesita, un día más, cambiar la tarjeta, o decidir sobre un daño. */
type Bi = { es: string; en: string };
const QUE = new Set<QueCliente>(["cancelar", "dia", "tarjeta", "dano_ok", "dano_no"]);
/* 9t8 · clave: la del toque de «Un día más» (la misma si se repite el mismo intento; el servidor nunca cobra dos días por una clave).
   29 nov (LAUNCH 9q) · verificar: el banco pide autenticar «un día más»: la pantalla abre la hoja y, al confirmar, solo vuelve a leer
   la renta: nunca vuelve a llamar esta acción (con otra clave cobraría otro día; guardián diaMasConToque). */
export async function rentaAccion(numero: string, que: QueCliente, pm?: string, clave?: string, fin?: string): Promise<{ ok: true; ya?: true } | { ok: false; msg: Bi; verificar?: import("@/lib/pagos/pasarela").Verificar }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!QUE.has(que)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  if (que === "dia" && !/^\d{4}-\d{2}-\d{2}$/.test(String(fin ?? ""))) return { ok: false, msg: { es: "Actualiza la pantalla y vuelve a intentarlo.", en: "Refresh the screen and try again." } };
  const r = await rentaCliente(u.id, String(numero ?? ""), que, typeof pm === "string" ? pm : undefined, typeof clave === "string" ? clave : undefined, typeof fin === "string" ? fin : undefined);
  return r.ok ? { ok: true, ...(r.ya ? { ya: true as const } : {}) } : { ok: false, msg: r.msg, ...(r.verificar ? { verificar: r.verificar } : {}) };
}
