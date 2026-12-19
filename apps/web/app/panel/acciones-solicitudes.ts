"use server";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { aceptarEm, responderSolicitud, solicitudesRespondidas, type RespIn, type SolRespondida } from "@/lib/solicitudes";
import type { Res } from "./acciones";
import { ENTORNO } from "@/lib/entorno";

/* Pre-estimados y presupuestos (4e) desde el panel: mandar un rango, «hay que verlo» o «no lo hacemos». Pide «Hoy y
   pedidos» (ord). Queda en la auditoría. */
export async function solicitudResponder(id: string, numero: string, f: RespIn): Promise<Res> {
  if (!(await mismoOrigen())) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  // 9n · La auditoría entra en la misma transacción que la respuesta (guardián auditoriaEnLaTransaccion).
  const r = await responderSolicitud(a.negocio.id, String(numero ?? ""), a.yo.id, f, (c) => c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'solicitud.responder', 'business', $2, $3, null, $4::jsonb)`,
    [a.yo.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ solicitud: numero, respuesta: { rng: "Rango", see: "Hay que verlo", no: "No lo hace", ten: "La tiene", con: "La consigue" }[String(f?.que)] ?? f?.que, desde: f?.lo ?? null, hasta: f?.hi ?? null,
      ...(f?.pz && typeof f.pz === "object" ? { precio: f.pz.precio ?? null, condicion: f.pz.cond ?? null, garantia: f.pz.gar ?? null, dias: f.pz.dias ?? null } : {}) })]));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}

/* Emergencia 24/7 (Hogar y Auto): el primero que acepta la toma (si sigue activo, Pro y con 24/7); se crea la visita «va en camino», sin depósito. */
export async function emergenciaAceptar(id: string, numero: string): Promise<Res & { cita?: string }> {
  if (!(await mismoOrigen())) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const r = await aceptarEm(a.negocio.id, String(numero ?? ""), a.yo.id, ENTORNO, (c, x) => c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'emergencia.aceptar', 'business', $2, $3, null, $4::jsonb)`,
    [a.yo.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ emergencia: numero, cita: x.cita })]));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, cita: r.cita };
}

/* C-2a · «Respondidas»: la página siguiente (cursor answered_at|id). Solo las filas de destino de ESE negocio; pide «Hoy y pedidos» (ord). */
export async function solicitudesRespondidasMas(id: string, cursor: string): Promise<Res & { filas?: SolRespondida[]; sigue?: string | null }> {
  if (!(await mismoOrigen())) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const r = await solicitudesRespondidas(a.negocio.id, typeof cursor === "string" ? cursor : null);
  return { ok: true, filas: r.filas, sigue: r.sigue };
}
