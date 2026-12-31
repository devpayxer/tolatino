"use server";
import { respuestaDePedido } from "@/lib/palabra-pedido";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ponerGarantiaCliente } from "@/lib/garantia-plan";
import { citaAyudaCliente, pedirAyudaCita, type AccionAyuda, type AyudaCitaIn } from "@/lib/ayuda-cita";

/* Ayuda con la cita (APP-NEG-CITA-AYUDA): pedirla y responder a lo que dijo el negocio. Solo quien pidió la cita; el
   servidor decide qué se puede pedir y cuánto vuelve a la tarjeta. */
type Bi = { es: string; en: string };
type R = { ok: true; mensaje?: Bi } | { ok: false; msg: Bi };
const NO: R = { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
export async function ayudaCitaPedir(numero: string, p: AyudaCitaIn): Promise<R> {
  if (!(await mismoOrigen())) return NO;
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const r = respuestaDePedido(String(numero ?? ""), await pedirAyudaCita(u.id, String(numero ?? ""), p ?? { reason: "" }));
  return r.ok ? { ok: true } : r;
}
export async function ayudaCitaResponder(numero: string, accion: AccionAyuda, clave: string): Promise<R> {
  if (!(await mismoOrigen())) return NO;
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!["entendido", "aceptar", "revisar", "devuelto", "nodevuelto", "llegaron"].includes(accion)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  const r = respuestaDePedido(String(numero ?? ""), await citaAyudaCliente(u.id, String(numero ?? ""), accion, String(clave ?? "")));
  return r.ok ? { ok: true, mensaje: r.mensaje } : r;
}
/* HGR-3 · «Reservar la visita sin cargo» de una visita de plan: la fecha la pone el servidor (lib/garantia-plan). */
export async function ayudaCitaGarantia(numero: string): Promise<R> {
  if (!(await mismoOrigen())) return NO;
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return ponerGarantiaCliente(u.id, String(numero ?? ""));
}
