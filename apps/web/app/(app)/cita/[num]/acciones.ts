"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { cambiarFija, diasFija, visitaPlanCliente, type DiasFija, type QueVisita } from "@/lib/plan-botones";
import { citaCliente, type QueCliente } from "@/lib/citas-flujo";
import { decidirEstimado, decidirExtra } from "@/lib/estimados";
import { ipCliente } from "@/lib/cuenta";
import { casoCliente, decidirTotal } from "@/lib/total-escrito";
import { proximaQuitar } from "@/lib/salud-proxima";
import type { SoltadaVista } from "@/lib/devolucion-cancelar";

/* El cliente sobre su cita (APP-NEG-CITA): cancelar, aceptar la otra hora o no, avisar que llega tarde. Solo quien la
   pidió; el servidor decide el depósito (devolver, liberar o se queda). */
type Bi = { es: string; en: string };
const QUE = new Set<QueCliente>(["sehizo", "cancelar", "nollego", "aceptar", "nogracias", "tarde", "recibi", "sinseguro"]);
export async function citaAccion(numero: string, que: QueCliente, extra?: number, visto?: number): Promise<{ ok: true; soltada?: SoltadaVista } | { ok: false; msg: Bi; cargo?: number }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!QUE.has(que)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  const r = await citaCliente(u.id, String(numero ?? ""), que, Number(extra), "user", visto); // visto: lo que la pantalla dijo que se perdía (S-62)
  if (!r.ok && r.cargo != null) return { ok: false, msg: r.msg, cargo: r.cargo }; // cancelar ya no cuesta lo que se dijo: la hoja lo enseña y se decide otra vez
  // 9v (sexta tanda) · soltada (26 nov: antes retenida): la retención que la pasarela no soltó todavía o que Stripe ya había cobrado (cobros › soltarRetencion); la pantalla lo dice.
  return r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, msg: r.msg };
}

/* KG + JP · Una visita de su plan: usarla el mes que viene, cancelarla tarde sabiendo qué pasa, ir a cambiar el día, o que vuelva lo pagado si el plan ya está cancelado. */
const QUE_PLAN = new Set(["mes", "tarde", "cambiar", "devolver"]);
export async function visitaPlanAccion(numero: string, que: QueVisita, visto?: "repone" | "cuenta" | "revisa"): Promise<{ ok: true; dicho: Bi | null } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!QUE_PLAN.has(que)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  return visitaPlanCliente(u.id, String(numero ?? ""), que, visto === "repone" || visto === "cuenta" || visto === "revisa" ? visto : undefined);
}

/* Meses fijos · Los días que puede tener la visita, y cambiarla (plan-botones › cambiarFija). */
export async function diasFijaAccion(numero: string): Promise<DiasFija> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  return u ? diasFija(u.id, String(numero ?? "")) : { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
}
export async function cambiarFijaAccion(numero: string, ymd: string, m: number): Promise<{ ok: true; dicho: Bi } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  return u ? cambiarFija(u.id, String(numero ?? ""), String(ymd ?? ""), Number(m)) : { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
}

/* DO-3 · Doctores: la persona quita cuándo volver; no se le avisa. */
export async function proximaNo(numero: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return proximaQuitar(u.id, String(numero ?? ""));
}

// Lo que la pantalla enseñó (versión y monto). Un valor raro cuenta como otro número: el servidor no lo da por bueno.
const entero = (v: unknown): number | undefined => (v == null ? undefined : Number.isInteger(v) ? (v as number) : -1);
/* 25 dic (Hogar) · Con el tope del estado, la pantalla dice también lo que vuelve, lo que se suelta y lo que se paga en persona. */
type VioTope = { vuelve?: number; suelta?: number; persona?: number };
const deTope = (v?: VioTope) => ({ vuelve: entero(v?.vuelve), suelta: entero(v?.suelta), persona: entero(v?.persona) });
/* Estimado línea por línea (4d): aprueba las líneas que quiere (se retiene solo eso) y responde «algo más». */
export async function estimadoDecidir(numero: string, ids: string[], pm: string | null, vioMinimo?: boolean, vio?: { v?: number; retiene?: number } & VioTope): Promise<{ ok: true } | { ok: false; msg: Bi; tarjeta?: boolean; cambio?: boolean }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const r = await decidirEstimado(u.id, String(numero ?? ""), ids, typeof pm === "string" ? pm : null, vioMinimo === true, { v: entero(vio?.v), retiene: entero(vio?.retiene), ...deTope(vio) }); // la pantalla dice con qué regla enseñó el total (0733)
  return r.ok ? { ok: true } : r;
}
export async function extraDecidir(numero: string, si: boolean, pm: string | null, vio?: { retiene?: number; linea?: string } & VioTope): Promise<{ ok: true } | { ok: false; msg: Bi; tarjeta?: boolean; cambio?: boolean }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const r = await decidirExtra(u.id, String(numero ?? ""), si === true, typeof pm === "string" ? pm : null, { retiene: entero(vio?.retiene), ...deTope(vio), linea: typeof vio?.linea === "string" ? vio.linea : undefined });
  return r.ok ? { ok: true } : r;
}

/* «El total, por escrito» (4l-2): aceptar (con los extras que quieras) o no contratar. Queda tu acuerdo con hora, versión e IP. */
export async function totalDecidir(numero: string, acepta: boolean, version: number, extras: number[]): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return decidirTotal(u.id, String(numero ?? ""), acepta === true, Number(version), Array.isArray(extras) ? extras : [], await ipCliente());
}

/* PR-1 · Cerrar el trámite (o la consulta que espera su total) y «Sí estuve». */
export async function casoAccion(numero: string, que: "cerrar" | "siestuve", x?: { m?: string; copia?: boolean }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return casoCliente(u.id, String(numero ?? ""), que, x && typeof x === "object" ? { m: String(x.m ?? ""), copia: x.copia === true } : undefined);
}
