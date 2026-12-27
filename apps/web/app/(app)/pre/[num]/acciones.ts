"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { solicitudCliente } from "@/lib/solicitudes";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import { apartarPieza, type ApartarPiezaIn } from "@/lib/apartados";
import { ENTORNO } from "@/lib/entorno";

/* La persona sobre su solicitud: ya no la necesita, o mandarla otra vez si venció. Una urgencia que saldría más cara de lo que vio vuelve con `precio`; el sí llega con ese rango en `visto`. */
type Bi = { es: string; en: string };
export async function solicitudAccion(numero: string, que: "cancelar" | "reenviar", visto?: { lo: number; hi: number }): Promise<{ ok: true } | { ok: false; msg: Bi; precio?: PrecioCambio }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (que !== "cancelar" && que !== "reenviar") return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  return solicitudCliente(u.id, String(numero ?? ""), que, visto);
}

/* C-2a · «Apartar con este»: aparta la pieza con la respuesta de ese negocio. El precio sale de la respuesta en el servidor; aquí solo llegan la
   solicitud, el negocio, cuándo pasa y la clave de doble toque. */
export async function apartarConEste(f: ApartarPiezaIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!f || typeof f !== "object") return { ok: false, msg: { es: "Revisa tu apartado y vuelve a intentarlo.", en: "Check your hold and try again." } };
  return apartarPieza(u.id, { numero: f.numero, negocio: f.negocio, dia: f.dia, hora: f.hora, nota: f.nota, sms: f.sms, clave: f.clave }, ENTORNO);
}
