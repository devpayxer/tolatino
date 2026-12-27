"use server";
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { ajustarFinal, anotarMostrador, mandarEstimado, pedirExtra, plantillas, type Plantilla } from "@/lib/estimados";
import { comoPagoL, esComoPago, type ComoPago } from "@/lib/pago-local";
import type { Res } from "./acciones";

/* Estimado línea por línea (4d) desde el detalle de la cita: mandar el estimado (o una versión nueva), preguntar «algo
   más» con foto y bajar lo final. Pide «Hoy y pedidos» (ord). Todo queda en la auditoría. */
const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}

export async function estimadoMandar(id: string, numero: string, lineas: unknown): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return SIN_ACCESO;
  const r = await mandarEstimado(a.negocio.id, String(numero ?? ""), a.yo.id, lineas, (c) => auditar(c, a, "cita.estimado", { cita: numero, lineas: Array.isArray(lineas) ? lineas.length : 0 }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}

export async function extraPedir(id: string, numero: string, linea: unknown): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return SIN_ACCESO;
  const r = await pedirExtra(a.negocio.id, String(numero ?? ""), a.yo.id, linea, (c) => auditar(c, a, "cita.algo_mas", { cita: numero, que: String((linea as { t?: string } | null)?.t ?? "").slice(0, 90) }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}

export async function finalAjustar(id: string, numero: string, finales: unknown): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return SIN_ACCESO;
  const r = await ajustarFinal(a.negocio.id, String(numero ?? ""), a.yo.id, finales, (c) => auditar(c, a, "cita.lo_final", { cita: numero }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}

/* 24 dic (S-108) · Ya le pagaron en persona, con la cita abierta (nulo: lo quita). `vio` = el monto que decía el botón. */
export async function mostradorAnotar(id: string, numero: string, como: ComoPago | null, vio: number): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return SIN_ACCESO;
  if (como !== null && !esComoPago(como)) return { ok: false, mensaje: { es: "Elige cómo te pagó.", en: "Choose how they paid." } };
  const r = await anotarMostrador(a.negocio.id, String(numero ?? ""), a.yo.id, como, Number(vio), (c) => auditar(c, a, como === null ? "cita.pago_mostrador_quitar" : "cita.pago_mostrador", { cita: numero, monto_cents: Number(vio), ...(como ? { pago: comoPagoL(true)[como] } : {}) }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}

// solo lectura
export async function plantillasEstimado(id: string): Promise<Plantilla[]> {
  const a = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!a) return [];
  return plantillas(a.negocio.category_id);
}
