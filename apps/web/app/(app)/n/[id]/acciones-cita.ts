"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ENTORNO } from "@/lib/entorno";
import { entradaLugar } from "@/lib/lugar-auto";
import { alertaDe, alertaHora, avisarCitaNueva, enviarCita, horasCita, idCita, proximas, type CitaIn } from "@/lib/citas";
import { avisarCambioPedido, avisarCitaMovida } from "@/lib/citas-flujo";
import { plazoAntesDeEnviar, type PlazoCita } from "@/lib/plazo-negocio";
import { conSiglasDe } from "@/lib/zona-servidor";

/* Pedir hora desde la ficha (pestaña Servicios → hoja → Booking). Ver las horas no pide cuenta; enviar sí. El servidor
   recalcula precio, duración, depósito y si la hora sigue libre: el cliente solo muestra. */
type Bi = { es: string; en: string };
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NO_ORIGEN: Bi = { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." };
const limpio = (q: { svc?: unknown; opts?: unknown; adds?: unknown; con?: unknown; i?: unknown }) => ({
  svc: String(q?.svc ?? ""), con: q?.con == null ? "any" : UUID.test(String(q.con)) ? String(q.con) : q.con === "any" ? "any" : "", i: Math.max(0, Math.min(13, Math.floor(Number(q?.i)) || 0)),
  opts: Object.fromEntries(Object.entries(q?.opts && typeof q.opts === "object" ? (q.opts as Record<string, unknown>) : {}).filter(([k, v]) => /^[0-2]$/.test(k) && Number.isInteger(v)).map(([k, v]) => [k, Number(v)])),
  adds: Array.isArray(q?.adds) ? q.adds.map(String).filter((a) => /^\d{1,18}$/.test(a)).slice(0, 10) : [],
});

// solo lectura
export async function horasDeCita(negocio: string, q: { svc: string; opts: Record<string, number>; adds: string[]; con: string; i: number }, cambiar?: string | null) {
  if (typeof negocio !== "string" || !ID.test(negocio)) return null;
  // Al cambiar una cita propia, su hora actual no cuenta como ocupada (solo si es de quien pregunta).
  let sin: string | null = null;
  if (typeof cambiar === "string" && /^C-\d{1,10}$/.test(cambiar)) { const u = await yo(); if (u) sin = await idCita(u.id, cambiar); }
  return horasCita(negocio, limpio(q), sin);
}

/* 23 dic (Hogar H-1b, regla 6) · Hasta cuándo contestaría el negocio si se envía ahora, cuándo abre y si quizá no alcance a confirmar: para decirlo ANTES de enviar, en las cinco categorías que
   dan citas. i y m: el día (0 = hoy) y los minutos de la hora elegida; sin ellos, todavía no la eligió. `cambiar`: la cita propia que se está moviendo. */
// solo lectura
export async function plazoDeCita(negocio: string, i?: number | null, m?: number | null, cambiar?: string | null): Promise<PlazoCita | null> {
  if (typeof negocio !== "string" || !ID.test(negocio)) return null;
  const dia = Number(i), min = Number(m), hora = i != null && m != null && Number.isInteger(dia) && dia >= 0 && dia <= 60 && Number.isInteger(min) && min >= 0 && min < 1440;
  const persona = await yo(), u = typeof cambiar === "string" && /^C-\d{1,10}$/.test(cambiar) ? persona : null;
  return conSiglasDe(await plazoAntesDeEnviar(negocio, hora ? dia : null, hora ? min : null, u ? { userId: u.id, numero: cambiar! } : null), negocio, persona?.id);
}

// solo lectura
export async function proximasHoras(negocio: string, dur?: number) {
  if (typeof negocio !== "string" || !ID.test(negocio)) return {};
  return proximas(negocio, Math.max(10, Math.min(480, Math.floor(Number(dur)) || 40)));
}

export async function pedirCita(negocio: string, f: CitaIn): Promise<{ ok: true; numero: string; st: "pend" | "ok"; cambio?: "pend" } | { ok: false; msg: Bi; entrar?: true; tarjeta?: true; hora?: true; persona?: true; lugar?: true }> {
  if (!(await mismoOrigen())) return { ok: false, msg: NO_ORIGEN };
  const u = await yo();
  if (!u?.first_name) return { ok: false, entrar: true, msg: { es: "Entra para pedir tu cita.", en: "Sign in to book." } };
  if (typeof negocio !== "string" || !ID.test(negocio) || !f || typeof f !== "object") return { ok: false, msg: { es: "Ese negocio no existe.", en: "That business does not exist." } };
  const r = await enviarCita(u.id, negocio, { ...f, ...limpio(f), donde: f.donde === "dom" ? "dom" : f.donde === "local" ? "local" : undefined, lugar: entradaLugar(f.lugar), cambiar: typeof f.cambiar === "string" && /^C-\d{1,10}$/.test(f.cambiar) ? f.cambiar : null }, ENTORNO);
  if (r.ok && r.cambio) await avisarCambioPedido(r.numero).catch(() => undefined);
  else if (r.ok && r.movida) await avisarCitaMovida(r.numero).catch(() => undefined);
  else if (r.ok && !f.cambiar) await avisarCitaNueva(r.numero, u.first_name).catch(() => undefined);
  return r;
}

export async function avisameHora(negocio: string, con: string, i: number, on: boolean): Promise<{ ok: boolean; on: boolean; entrar?: true; msg?: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, on: !on };
  const u = await yo();
  if (!u?.first_name) return { ok: false, on: false, entrar: true };
  if (typeof negocio !== "string" || !ID.test(negocio)) return { ok: false, on: !on };
  const r = await alertaHora(u.id, negocio, String(con ?? ""), Number(i), !!on);
  return { ok: !r.msg, ...r };
}

// solo lectura
export async function avisameEstado(negocio: string, con: string, i: number) {
  const u = await yo();
  if (!u || typeof negocio !== "string" || !ID.test(negocio)) return false;
  return alertaDe(u.id, negocio, String(con ?? ""), Number(i));
}
