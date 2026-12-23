"use server";
/* El viaje del cliente: cancelar (con la regla de 24 h; visto: lo que la pantalla dijo que se cobra, nunca se cobra más), «No ha llegado», «Llegué bien», aceptar la otra salida o «No me sirve». El servidor decide. */
import { ipCliente, mismoOrigen, yo } from "@/lib/cuenta";
import { aceptarPrecio, rechazarPrecio } from "@/lib/envios";
import { responderCambio } from "@/lib/viajes-cambios";
import { viajeCliente } from "@/lib/viajes";

export async function viajeAccion(numero: string, que: "cancelar" | "aceptar" | "nogracias" | "nollego" | "llegue", visto = 0) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!["cancelar", "aceptar", "nogracias", "nollego", "llegue"].includes(String(que))) return { ok: false as const, msg: { es: "No se pudo.", en: "Could not do it." } };
  return viajeCliente(u.id, String(numero ?? ""), que, Number(visto) || 0);
}

/* El negocio pidió cambiar la hora o el precio de lo confirmado: se contesta el cambio que se vio (id). Sin aceptar, queda como estaba. */
export async function cambioAccion(numero: string, id: string, si: boolean) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return responderCambio(u.id, String(numero ?? ""), String(id ?? ""), si === true);
}

/* La mudanza: aceptar el precio cerrado (versión exacta, con la tarjeta: se retiene y se cobra) o «No, gracias». */
export async function precioAccion(numero: string, que: "aceptar" | "no", version: number, pm: string | null, clave: string) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (que === "no") return rechazarPrecio(u.id, String(numero ?? ""));
  if (que !== "aceptar") return { ok: false as const, msg: { es: "No se pudo.", en: "Could not do it." } };
  // 9w-12l1 (LAUNCH «IP de aceptación falsificable») · La IP que queda con la aceptación es la que puso nginx (X-Real-IP, por ipCliente), nunca la que
  // manda quien pide en X-Forwarded-For. Guardián ipSoloDeNginx.
  const ip = await ipCliente();
  return aceptarPrecio(u.id, String(numero ?? ""), Number(version), pm == null ? null : String(pm), ip, String(clave ?? ""));
}
