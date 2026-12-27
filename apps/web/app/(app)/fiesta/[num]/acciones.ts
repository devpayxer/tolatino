"use server";
/* La fiesta del cliente: cancelar (con la regla que aplica y lo que la pantalla dijo que se pierde), aceptar la otra hora o «No me sirve». El servidor decide. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { diaCliente, QUE_DIA, type QueDia } from "@/lib/fiestas-dia";
import { fiestaCliente, type QueFiesta } from "@/lib/fiestas-reservas";

export async function fiestaAccion(numero: string, que: QueFiesta, cargo?: number) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!["cancelar", "aceptar", "nogracias"].includes(String(que))) return { ok: false as const, msg: { es: "No se pudo.", en: "Could not do it." } };
  return fiestaCliente(u.id, String(numero ?? ""), que, cargo);
}

/* El día de la fiesta (lib/fiestas-dia.ts): no han llegado, ya está todo bien, cancelar porque no llegaron, que lo revise el equipo, sí estaba, terminó. */
export async function fiestaDiaAccion(numero: string, que: QueDia) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!QUE_DIA.includes(que)) return { ok: false as const, msg: { es: "No se pudo.", en: "Could not do it." } };
  return diaCliente(u.id, String(numero ?? ""), que);
}
