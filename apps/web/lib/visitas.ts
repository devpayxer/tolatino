import "server-only";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { ligarCita, usarPre, visitaDeCot } from "./solicitudes";
import { conVisitaCot, cotEnPausa, CASA_COT_FUERA } from "./solicitudes-comun";
import { textoParteFuera } from "./partes-vivas";
import { db } from "./db";
import { CONTROL_OK, CON_PRECIO_CATALOGO } from "./visible-publico";
import { comision, cobrarOperacion, registrarRetencion, soltarSuelta, type Retenida } from "./cobros";
import { contexto, fecha, gente, horaL, huecos, ocupadas, type Ctx, type Hueco, type Persona, type Q } from "./citas";
import { topesDeposito, type OficioPub, type PolPub } from "./oficios-publico";
import { pasarela } from "./pagos/pasarela";
import { bancoPide } from "./pagos/verificacion";
import { askServicio, pidePlacaVin, respuestasDe, vehiculoTexto } from "./catalogo-sub";
import { lugarDe, zonaNegocio, type EntradaLugar, type Lugar } from "./lugar-auto";
import { depositoDe, faltaZip, PRECIO_CAMBIO, precioCambio, REVISA_ZIP, totalSinRecorte } from "./total-servicio";
import { OPCIONES_CAMBIO, mismosNombres, nombresElegidos } from "./opciones-svc";
import { atiendeEnDestino, SIN_PERMISO_AHI } from "./estado-cliente";
import { usd } from "./dinero-comun";
import { fotosListas, anotarEstados } from "./deposito-comun";
import { EN, PLAZO_CITA } from "./plazo-negocio";
import { topeSolicitudes } from "./citas-tope";
import { cantidadPedida, cantidadValida, cobroMinimo, cuantasUnidades, kDeCita, normalizarMedida, paraDeposito, sinContar, porMedida, precioCitaL, puedeNoSaber, seDescuenta, siNoDe, TOTAL_MAX, unidadDe, valeCita, type Cotizado } from "./oficios-texto";
import { tarjetaParaCobrar } from "./tarjeta-viva";
import { PUNTO_CASA, ZONA, type Zona } from "./zona-llega";

/* El Booking de un taller (Auto) o un servicio del hogar (Hogar) — Fase 4 · 4b. Diseño: neg-auto-flow.js (TLAutoFlow,
   APP-NEG-AUTO-BOOKING: Tu carro → Día y hora + cómo te lo devuelven → Revisa y envía) y neg-hogar-flow.js (TLHogarFlow,
   APP-NEG-HOGAR-BOOKING: Tu casa → Franja de llegada de 2 h → Revisa y envía). Usa el motor de citas (agenda de cada
   persona, candado por negocio, depósito retenido antes de guardar) con lo propio: el vehículo o la casa (y si el negocio
   trabaja con ellos), cómo te devuelven el carro, la franja de 2 h y cómo entrar. La operación es una cita (C-48xx). */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export const DIAS_V = 14;
/* n · la cantidad de un servicio por unidad (por goma, por sensor, por eje: unidadDe de lib/oficios-texto.ts); sin unidad, 1. null = no la dijo:
   por medida o por hora vale como «no sé» (el mínimo) y lo final sale del estimado; en lo demás es 1.
   medida · C-2b: la medida de las llantas (normalizarMedida; null = «No la sé»), solo en un servicio por llanta. */
export type PedidoVisita = { svc: string; opts: Record<string, number>; adds: number[]; z: number | null; w: string | null; n?: number | null; medida?: string | null };

/* conPre · E (revisión): con un pre-estimado o presupuesto (enviarVisita lo confirma con usarPre, del mismo servicio y
   en la misma transacción) el precio sale de ahí: el servicio de Auto sin precio propio («cotiza» o por medida) sí se reserva. Sin ellos, CON_PRECIO_CATALOGO (CA-2a: toda categoría con catalog_on). */
async function servicio(c: Q, negocio: string, id: string, conPre = false) {
  return (await c.query<OficioPub & { cat: string }>(
    `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, coalesce(i.svc_kind, 'fijo') as k, i.price_cents as cents, i.duration_min as dur,
            i.svc_attrs as a, i.svc_opts as opts, i.photos[1] as foto, i.is_free as gratis, b.category_id as cat
       from items i join businesses b on b.id = i.business_id
      where i.id = $1::bigint and i.business_id = $2 and ${CONTROL_OK("i")} and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra and (${conPre ? "true" : CON_PRECIO_CATALOGO("i")})`, [id, negocio])).rows[0] ?? null;
}
async function politica(c: Q, negocio: string): Promise<PolPub> {
  return (await c.query<PolPub>(`select auto_approve as auto, response_min as resp, deposit_cents as dep, cancel_free_h as cxh, expires_h as exp, deposit_kinds as kinds, deposit_big_over_cents as "bigOver", deposit_big_cents as big, deposit_min_price_cents as min from booking_policies where business_id = $1`, [negocio])).rows[0]
    ?? { auto: false, resp: 30, dep: 0, cxh: 2, exp: 2, kinds: [], bigOver: null, big: null, min: null };
}

/* Precio y tiempo de lo elegido (el mismo cálculo al mostrar y al enviar). Cada grupo de opciones es obligatorio.
   Cierre de Auto (CT) · La cantidad se valida AQUÍ (la pantalla y el envío pasan por esta función): entero dentro del tope de su unidad, 1 sin unidad;
   si no, no calcula. Cobra (precio + opciones) por unidad × cantidad y los extras una sola vez; la duración no se multiplica. Sin n (una pantalla de
   antes) vale 1.
   H-1a · Por medida cobra el mayor entre eso y el mínimo del servicio, y la línea de la cita es una sola con ese total; por hora, la cita ocupa las horas elegidas. Sin
   cantidad, el mínimo (nose). Un total sobre TOTAL_MAX no calcula: se pide como presupuesto. */
export function calcularVisita(s: OficioPub, q: PedidoVisita, tam: string | null) {
  const a = s.a ?? {}, u = unidadDe(s), nose = q.n == null && puedeNoSaber(u), n: unknown = cuantasUnidades(s, q.n);
  if (!cantidadValida(s, n)) return null;
  let cents = s.cents, dur = s.dur ?? 60;
  const cambios: number[] = [];
  if (a.sz) { const i = tam ? (tam === "c" ? 0 : tam === "v" ? 2 : 1) : q.z; if (i == null || !a.sz[i]) return null; cents = a.sz[i]!; }
  const ol: { g: Bi; o: Bi; p: number }[] = [];
  for (const [gi, g] of (s.opts ?? []).entries()) { const o = g.o[q.opts[String(gi)] ?? -1]; if (!o) return null; cambios.push(o.p); dur += o.m; ol.push({ g: g.t, o: o.n, p: o.p }); }
  // Ningún total se recorta a $0 (lib/total-servicio.ts): si las opciones restan el precio entero o más, no hay total y no se reserva.
  const unit = totalSinRecorte(cents, cambios);
  if (unit === null) return null;
  const al: { n: Bi; cents: number; m: number }[] = [];
  for (const i of [...new Set(q.adds)]) { const x = a.x?.[i]; if (!x) return null; dur += x.m; al.push({ n: x.n, cents: x.p, m: x.m }); }
  if (u === "hora") dur += n * 60 - (s.dur ?? 60);
  const base = Math.max(unit * n, cobroMinimo(s)), linea = porMedida(u) ? { n: 1, unit: base } : { n, unit };
  if (al.reduce((t, x) => t + x.cents, base) > TOTAL_MAX) return null;
  const total = totalSinRecorte(base, al.map((x) => x.cents));
  if (total === null) return null;
  return { cents: total, unit, n, u, nose, min: base > unit * n, linea, dur: Math.max(15, Math.min(600, dur)), ol, al };
}

const extrasDe = (c: { al: { cents: number }[] }): number => c.al.reduce((t, x) => t + x.cents, 0), opsDe = (c: { ol: { p: number }[] }): number[] => c.ol.map((o) => o.p);
/* Se mira cuando calcularVisita no dio total: ya eligió todo (opciones, tamaño y extras), así que el precio del servicio está mal puesto, no le falta nada a quien reserva. */
const valeN = (s: OficioPub, q: PedidoVisita) => cantidadValida(s, cuantasUnidades(s, q.n));
const sinTotal = (s: OficioPub, q: PedidoVisita, tam: string | null) => valeN(s, q) && (s.opts ?? []).every((g, gi) => !!g.o[q.opts[String(gi)] ?? -1]) && (!s.a?.sz || !!tam || q.z != null) && q.adds.every((i) => !!s.a?.x?.[i]);
const MUY_GRANDE = ["Para un trabajo de ese tamaño, pide un presupuesto.", "For a job that size, request a quote."] as const;
/* Con pre-estimado o presupuesto la cantidad por medida o por hora no la pone la persona: sale de la visita. */
const sinCantidad = (s: OficioPub, q: PedidoVisita, ya: boolean): PedidoVisita => (ya && puedeNoSaber(unidadDe(s)) ? { ...q, n: null } : q);
const SIN_TOTAL = ["Con esas opciones este servicio no tiene un precio válido. Elige otra o pregúntale al negocio.", "With those options this service has no valid price. Pick another one or ask the business."] as const;

/* Auto C1 · A domicilio: Hogar siempre, y Auto cuando el SERVICIO se hace donde está el carro (svc_attrs.w = 'dom'). Una sola regla para la franja
   de 2 h, la agenda y el «elige otra franja», en la pantalla (horasVisita) y al enviar (enviarVisita). */
const aDomicilio = (rubro: "auto" | "hogar", s: OficioPub) => rubro === "hogar" || (rubro === "auto" && s.a?.w === "dom");
/* La franja que ocupa en la agenda: a domicilio = franja de 2 h (llega dentro); Auto en el taller = lo que dura (si lo deja o tarda días,
   se reserva la hora de entrega de 30 min y el trabajo sigue en el taller — decisión reversible, plan 4b, pregunta #4). */
function ocupa(rubro: "auto" | "hogar", s: OficioPub, dur: number, w: string | null, tr = false) {
  if (!tr && aDomicilio(rubro, s) && s.k === "hora") return Math.max(120, dur); // H-1a · por hora, la agenda guarda las horas pedidas
  if (tr || aDomicilio(rubro, s)) return 120;
  if (s.a?.days || w === "deja" || s.a?.w === "deja") return 30;
  return dur;
}
/* C-2b · Un servicio con «precio según la medida» (svc_attrs.pm) no se reserva directo: se pregunta el precio primero (llantas por medida, lib/solicitudes.ts).
   Solo entra con un pre-estimado o presupuesto (conPre); enviarVisita lo confirma con usarPre, del mismo servicio. */
const PM = "pm" as const;
async function preparar(c: Q, negocio: string, q: PedidoVisita, conPre: boolean) {
  const x = await contexto(c, negocio, ["NEG-AUTO", "NEG-HOGAR"]);
  if (!x || !ID.test(q.svc)) return null;
  const s = await servicio(c, negocio, q.svc, conPre);
  if (!s || s.a?.walk || ["grua", "emer", "plan"].includes(s.k)) return null;
  if (s.a?.pm && !conPre) return PM;
  const rubro = s.cat === "NEG-AUTO" ? "auto" as const : "hogar" as const;
  const G = (await gente(c, x)).filter((p) => p.recibe);
  return { x, s, rubro, G, occ: await ocupadas(c, x, null, true) };
}
/* Hogar: franjas de 2 h que empiezan en hora par (8–10, 10–12…), como el diseño (nextWin). */
export const franjas = (L: Hueco[]) => L.filter((h) => h.m % 120 === 0);
/* Los 14 días, las horas del día elegido y, si no le queda ninguna, el siguiente día con una libre. La misma cuenta al reservar y al cambiar de hora (lib/visitas-cambio.ts). */
export function armarDias(hoy: string, L: (k: number) => Hueco[], i0: number): Pick<HorasVisita, "dias" | "sl" | "sig"> {
  const i = Math.max(0, Math.min(DIAS_V - 1, Math.floor(i0) || 0));
  const dias = Array.from({ length: DIAS_V }, (_, k) => { const ymd = fecha(hoy, k); return { i: k, ymd, dow: new Date(`${ymd}T12:00:00Z`).getUTCDay(), num: String(Number(ymd.slice(8))), off: !L(k).some((h) => h.free) }; });
  const sl = L(i).map((h) => ({ ...h, who: undefined }));
  let sig: HorasVisita["sig"] = null;
  if (!sl.some((h) => h.free)) for (let k = i + 1; k < DIAS_V && !sig; k++) { const h = L(k).find((z) => z.free); if (h) sig = { i: k, m: h.m }; }
  return { dias, sl, sig };
}

export type HorasVisita = { dias: { i: number; ymd: string; dow: number; num: string; off: boolean }[]; sl: Hueco[]; sig: { i: number; m: number } | null; dur: number; cents: number | null; rubro: "auto" | "hogar";
  dom: boolean }; // Auto C1 · franjas de 2 h (a domicilio: Hogar o Auto donde está el carro)
/* C-2b · ¿El pre que trae la persona es un traslado SUYO (modo «tr»)? Su cita va a recoger el carro: franja de 2 h y los dos lugares de la solicitud. */
export async function esTraslado(c: Q, userId: string | null, pre: string | null | undefined): Promise<boolean> {
  if (!userId || typeof pre !== "string" || !/^Q-\d{1,10}$/.test(pre)) return false;
  return !!(await c.query(`select 1 from service_requests where user_id = $1 and number = $2 and mode = 'tr' and rubro = 'auto'`, [userId, pre])).rowCount;
}
export async function horasVisita(negocio: string, q0: PedidoVisita, i0: number, tam: string | null, conPre = false, tr = false, visita: number | null = null, cot: Cotizado | null = null): Promise<HorasVisita | null> {
  // La cantidad, con Number() y Math.trunc (nunca el objeto crudo); calcularVisita decide si vale.
  const q1: PedidoVisita = { ...q0, n: cantidadPedida(q0?.n) };
  const c = db(), P = await preparar(c, negocio, q1, conPre);
  if (!P || P === PM || !P.G.length) return null;
  const q = sinCantidad(P.s, q1, conPre);
  if (cotEnPausa(P.s.k, !!P.x.off.cot, conPre)) return null; // S-107 (AUT-84)
  P.s = conVisitaCot(P.s, visita); // H-2 · con un presupuesto de Hogar, la visita cuesta lo que se comparó
  if (visita != null) q.n = q1.n; // y es una sola: la cantidad no depende de cómo se cobre hoy el servicio
  const calc = calcularVisita(P.s, q, tam);
  if (!calc && !valeN(P.s, q)) return null; // una cantidad que no vale no trae horas ni total (como un pedido que no vale)
  if (!calc && sinTotal(P.s, q, tam)) return null;
  const dur = ocupa(P.rubro, P.s, calc?.dur ?? 60, q.w, tr && P.rubro === "auto");
  const dom = aDomicilio(P.rubro, P.s) || (tr && P.rubro === "auto"), L = (k: number) => { const h = huecos(P.x, P.G, k, dur, 0, P.occ); return dom ? franjas(h) : h; };
  return { ...armarDias(P.x.hoy, L, i0), dur: calc?.dur ?? dur, cents: calc ? valeCita(P.s, calc.cents, extrasDe(calc), cot, opsDe(calc)).total : null, rubro: P.rubro, dom };
}

/* ── Enviar ── */
export type VisitaIn = PedidoVisita & { vistoGratis?: boolean; vistoSiNo?: number; /* «gratis si lo arreglan»: lo que dijo que se paga si no */ visto?: { total: number; dep: number; u?: string | null; o?: string[]; hasta?: number | null } | null; // H-1a · lo que la pantalla enseñó (o · H-2: los nombres de lo elegido; hasta · S-107: el tope del rango)
  i: number; m: number; nota?: string; sms?: boolean; pm?: string | null; clave: string; fotos?: string[];
  luces?: string[]; area?: string | null; acceso?: "casa" | "llave" | null; accesoNota?: string; landlord?: boolean; piezas?: boolean;
  pre?: string | null; // 4e: reservar con un pre-estimado o un presupuesto (P-/Q-)
  warr?: string | null; // 9n-4: la visita de garantía a $0 de una ayuda aceptada («que vuelva sin cargo»): el número de la solicitud (H-…)
  // B3 · Con perfil de subcategoría: las respuestas a las preguntas del servicio, por posición (la pregunta la pone el servidor), y «va por seguro».
  resp?: string[]; seguro?: boolean | null;
  // Auto C1 · Servicio a domicilio: dónde está el carro (una dirección guardada suya o una nueva). El servidor la resuelve y mira la zona del negocio.
  lugar?: EntradaLugar | null;
};
export type AccesoIn = Pick<VisitaIn, "acceso" | "accesoNota" | "landlord">;
/* Cómo se entra a la casa, tal como se guarda en la cita: si la persona va a estar, no se copia. */
export const accesoDe = (f: AccesoIn, guardada?: string | null) => ({ acceso: f.acceso === "llave" ? "llave" as const : "casa" as const, accesoNota: f.acceso === "llave" ? (String(f.accesoNota ?? "").trim() || String(guardada ?? "")).trim().slice(0, 120) || null : null });
/* «No: dejo cómo entrar» sin decir cómo no vale: de ese aviso depende si el depósito vuelve. */
export const FALTA_ENTRAR: Bi = { es: "Escribe cómo entrar, o elige «Sí, estaré en casa».", en: "Write how to get in, or choose “Yes, I will be home”." };
export const faltaEntrar = (f: AccesoIn, guardada?: string | null): boolean => f.acceso === "llave" && !accesoDe(f, guardada).accesoNota;
type Res = { ok: true; numero: string; st: "pend" | "ok" } | { ok: false; msg: Bi; tarjeta?: true; hora?: true; precio?: true; verificar?: import("./pagos/pasarela").Verificar };
const no = (es: string, en: string, extra?: { tarjeta?: true; hora?: true; precio?: true }): Res => ({ ok: false, msg: { es, en }, ...extra });
const LUCES = ["ce", "bat", "temp", "abs", "oil", "tpms"]; // diseño LIGHTS
const AREAS = ["cocina", "bano", "sotano", "cuarto", "sala", "afuera", "toda"]; // diseño AREAS

export async function enviarVisita(userId: string, negocio: string, f: VisitaIn, entorno: string): Promise<Res> {
  // 24 dic · La visita sin cargo de una garantía no pasa por aquí: sale de la cita original, no de la lista de precios (lib/visita-garantia.ts).
  if (f?.warr) return (await import("./visita-garantia")).enviarGarantia(userId, negocio, { ...f, warr: String(f.warr) }, entorno);
  if (!UUID.test(String(f?.clave)) || !ID.test(String(f?.svc))) return no("Revisa tu cita y vuelve a intentarlo.", "Check your booking and try again.");
  const q: PedidoVisita = { svc: String(f.svc), opts: {}, adds: (Array.isArray(f.adds) ? f.adds : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 6), z: f.z == null ? null : Math.round(Number(f.z)), w: ["espera", "deja"].includes(String(f.w)) ? String(f.w) : null,
    // La cantidad sale de Number() con Math.trunc (nunca del objeto crudo); calcularVisita la valida (NaN, 0 o una fuera del tope no calculan).
    n: cantidadPedida(f.n) };
  // C-2b · La medida de las llantas, normalizada a NNN/NNRNN (la regla de la base); vacía o «No la sé» = null; otra cosa se rechaza.
  const medida = normalizarMedida(f.medida);
  if (medida === false) return no("Revisa la medida de tus llantas: está en el costado (por ejemplo, 225/65R17).", "Check your tire size: it is on the sidewall (for example, 225/65R17).");
  for (const [k, v] of Object.entries(f.opts && typeof f.opts === "object" ? f.opts : {})) if (/^[0-2]$/.test(k) && Number.isInteger(v) && v >= 0 && v < 6) q.opts[k] = v;
  const nota = String(f.nota ?? "").trim().slice(0, 400);
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  const m = Math.floor(Number(f.m)), i = Math.floor(Number(f.i));
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS_V)) return no("Elige día y hora.", "Choose day and time.");
  const fotos = Array.isArray(f.fotos) ? [...new Set(f.fotos.map(String).filter((x) => UUID.test(x)))] : [];
  if (fotos.length > 6) return no("Hasta 6 fotos.", "Up to 6 photos.");
  const c = await db().connect();
  let retenido: Retenida | null = null, mandado = false; // mandado: ya se pidió guardar la cita (si falla después, no se sabe si quedó)
  try {
    await c.query("begin");
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number, st: ya.status === "confirmed" ? "ok" : "pend" }; }
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    // 24 dic · Otra vez con el candado: el doble toque que esperaba encuentra la cita del primero y no toca su retención.
    const yaD = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (yaD) { await c.query("rollback"); return { ok: true, numero: yaD.number, st: yaD.status === "confirmed" ? "ok" : "pend" }; }
    // Un servicio pm entra solo con un pre-estimado o presupuesto (usarPre lo confirma, del mismo servicio).
    const P = await preparar(c, negocio, q, !!f.pre);
    if (P === PM) { await c.query("rollback"); return no("Pregunta el precio primero: depende de la medida de tus llantas.", "Ask for the price first: it depends on your tire size."); }
    if (!P) { await c.query("rollback"); return no("Ese servicio no se reserva en línea.", "That service is not booked online."); }
    // H-2 · Con un presupuesto de Hogar se cobra la visita que la persona vio y comparó, no el precio que el servicio tenga ahora.
    const deCot = f.pre ? await visitaDeCot(c, userId, f.pre, negocio, P.s.id) : null, visitaCot = deCot?.visita ?? null;
    if (cotEnPausa(P.s.k, !!P.x.off.cot, !!f.pre)) { await c.query("rollback"); return no(`${P.x.name} tiene las cotizaciones en pausa: llama al negocio.`, `${P.x.name} has quotes on pause: call the business.`); }
    const { x, rubro } = P, s = conVisitaCot(P.s, visitaCot);
    const cambio = precioCambio(f.vistoGratis, s);
    if (cambio) { await c.query("rollback"); return no(cambio.es, cambio.en, { precio: true }); }
    // C-2b · Con un traslado (pre de modo «tr»), la cita va a recoger el carro: franja de 2 h y los dos lugares SOLO de la solicitud (cambio 9).
    const trPre = rubro === "auto" && (await esTraslado(c, userId, f.pre));
    const dom = (rubro === "auto" && s.a?.w === "dom") || trPre;
    const off = await puedeVisita(c, x);
    if (off) { await c.query("rollback"); return off === "tope" ? no(`${x.name} no recibe más citas en línea este mes. Llama para pedir tu cita.`, `${x.name} takes no more online bookings this month. Call to book.`) : no(`${x.name} no toma citas en línea por ahora: llama al negocio.`, `${x.name} is not taking online bookings right now: call the business.`); }
    // El vehículo o la casa: suyos, y que el negocio trabaje con ellos (el servidor decide, no la pantalla).
    // B3 · Lo que pide el perfil de la subcategoría del servicio (del servidor: items.subcategory_id y template_id). Sin perfil, como antes.
    const A = await askServicio(negocio, s.id, c), pideVeh = A?.ask.veh ?? "req";
    const R = respuestasDe(f.resp, A?.preguntas ?? []);
    if (!R.ok) { await c.query("rollback"); return { ok: false, msg: R.msg }; }
    // 23 dic · Con una cotización o un pre-estimado, el negocio ya vio lo que la persona mandó al pedirlo (usarPre lo confirma más abajo y sus fotos van en la cita): no se piden otra vez.
    if (A?.ask.fotos === "req" && !fotos.length && !f.pre) { await c.query("rollback"); return no("Agrega al menos una foto.", "Add at least one photo."); }
    const attrs = (await c.query<{ at: Record<string, unknown>; fv: string[]; zone: number | null }>(`select category_attrs as at, filter_values as fv, service_radius_mi as zone from businesses where id = $1`, [negocio])).rows[0]!;
    let veh: { id: string; t: string; y: string; md: string; size: string; make: string; mileage: number | null; plate: string | null; vin: string | null } | null = null, casa: { id: string; dir: string; tenure: string; access: string | null; zona: Zona } | null = null;
    if (rubro === "auto" && pideVeh !== "no") {
      // AUT-16 · Con una cotización, la cita es del carro que se cotizó, aunque ahora el principal sea otro: su precio es de ese.
      const vehPre = f.pre ? (await c.query<{ v: string | null }>(`select vehicle_id::text as v from service_requests where user_id = $1 and number = $2`, [userId, String(f.pre)])).rows[0]?.v ?? null : null;
      veh = (await c.query<{ id: string; t: string; y: string; md: string; size: string; make: string; mileage: number | null; plate: string | null; vin: string | null }>(`select id::text, year::text as y, model as md, size, make, mileage, plate, vin from user_vehicles where user_id = $1 and removed_at is null and ($2::uuid is null or id = $2::uuid) order by is_default desc, created_at desc limit 1`, [userId, vehPre])).rows[0] ?? null;
      if (!veh && vehPre) { await c.query("rollback"); return no("El carro que te cotizaron ya no está en Mis vehículos. Pide otra cotización para el que vas a llevar.", "The car this quote was for is no longer in My vehicles. Request a new quote for the one you are bringing."); }
      if (veh) veh.t = vehiculoTexto(veh.y, veh.make, veh.md);
      if (!veh && pideVeh === "req") { await c.query("rollback"); return no("Agrega tu vehículo.", "Add your vehicle."); }
    }
    if (veh) {
      const cls = veh.size === "v" ? "s" : veh.size, V = attrs.at?.veh as string[] | undefined, MK = attrs.at?.mk as string[] | undefined;
      if ((V && !V.includes(cls)) || (MK && veh.make !== "otra" && !MK.includes(veh.make))) { await c.query("rollback"); return no(`${x.name} no trabaja con tu vehículo.`, `${x.name} does not work on your vehicle.`); }
    } else if (rubro === "hogar") {
      // HGR-60 · Con una cotización, la visita va a la casa que se cotizó, aunque ahora la principal sea otra: su precio es de esa.
      const casaPre = f.pre ? (await c.query<{ h: string | null }>(`select home_id::text as h from service_requests where user_id = $1 and number = $2`, [userId, String(f.pre)])).rows[0]?.h ?? null : null;
      casa = (await c.query<{ id: string; dir: string; tenure: string; access: string | null; zona: Zona }>(
        `select h.id::text, concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip) as dir, h.tenure, h.access_note as access,
                ${ZONA("b", PUNTO_CASA("a"))} as zona
           from user_homes h join user_addresses a on a.id = h.address_id join businesses b on b.id = $2
          where h.user_id = $1 and h.removed_at is null and a.removed_at is null and ($3::uuid is null or h.id = $3::uuid) order by h.is_default desc, h.created_at desc limit 1`, [userId, negocio, casaPre])).rows[0] ?? null;
      if (!casa && casaPre) { await c.query("rollback"); return no(CASA_COT_FUERA.es, CASA_COT_FUERA.en); }
      if (!casa) { await c.query("rollback"); return no("Agrega tu casa.", "Add your home."); }
      if (casa.zona === "fuera") { await c.query("rollback"); return no(`Tu casa queda fuera de la zona de ${x.name}.`, `Your home is outside ${x.name}'s area.`); }
      const fv = attrs.fv ?? [];
      if (casa.tenure === "inq" && (fv.includes("dueno") || fv.includes("land")) && !fv.includes("inq")) { await c.query("rollback"); return no(`${x.name} solo trabaja con dueños de casa.`, `${x.name} only works with homeowners.`); }
      if (casa.tenure === "inq" && !f.landlord) { await c.query("rollback"); return no("Confirma que tienes el permiso de tu landlord.", "Confirm you have your landlord's permission."); }
      if (faltaEntrar(f, casa.access)) { await c.query("rollback"); return no(FALTA_ENTRAR.es, FALTA_ENTRAR.en); }
    }
    // Sin vehículo guardado (perfil «opcional» o «no se pide»): el tamaño sale de lo que eligió en la pantalla (z), con el mismo cálculo.
    if (rubro === "auto" && !veh && s.a?.sz && (q.z == null || !s.a.sz[q.z])) { await c.query("rollback"); return no("Elige el tamaño de tu vehículo.", "Choose your vehicle size."); }
    // Y la misma compatibilidad por tipo de vehículo del negocio: el tamaño (0 carro, 1 SUV o pickup, 2 van) se traduce a su clase.
    if (rubro === "auto" && !veh && q.z != null) {
      const tam = (["c", "s", "v"] as const)[q.z], cls = tam === "v" ? "s" : tam, V = attrs.at?.veh as string[] | undefined;
      if (cls && V && !V.includes(cls)) { await c.query("rollback"); return no(`${x.name} no trabaja con tu vehículo.`, `${x.name} does not work on your vehicle.`); }
    }
    // La copia de placa y VIN va en la cita solo si el perfil del servicio los pide y el vehículo los tiene (el negocio no lee el vehículo en vivo).
    const pv = veh && pidePlacaVin(A) ? { plate: veh.plate, vin: veh.vin } : { plate: null, vin: null };
    const qc = sinCantidad(s, q, !!f.pre), calc = calcularVisita(s, qc, veh?.size ?? null);
    if (!calc && sinTotal(s, qc, veh?.size ?? null)) { const m2 = puedeNoSaber(unidadDe(s)) ? MUY_GRANDE : SIN_TOTAL; await c.query("rollback"); return no(m2[0], m2[1]); }
    if (!calc) { await c.query("rollback"); return no(valeN(s, qc) ? "Elige las opciones del servicio." : "Revisa la cantidad.", valeN(s, qc) ? "Choose the service options." : "Check the quantity."); }
    // S-107 · Lo que vale la cita (valeCita, la misma cuenta de la pantalla): con cotización, lo cotizado y los extras; el depósito, la línea y el total salen de aquí.
    const vale = valeCita(s, calc.cents, extrasDe(calc), deCot?.cot, opsDe(calc)), sd = paraDeposito(s, vale);
    if (vale.cot) Object.assign(calc, { cents: vale.total, linea: { n: 1, unit: vale.total - extrasDe(calc) }, min: false, nose: calc.nose && vale.abierto, u: sinContar(calc.u, true) });
    if (rubro === "auto" && s.a?.w === "ambos" && !q.w) { await c.query("rollback"); return no("Elige si esperas o lo dejas.", "Choose whether you wait or drop it off."); }
    const dur = ocupa(rubro, s, calc.dur, q.w, trPre);
    const enFranja = aDomicilio(rubro, s) || trPre, L = huecos(x, P.G, i, dur, 0, P.occ), h = (enFranja ? franjas(L) : L).find((z) => z.m === m);
    if (!h?.free || !h.who) { await c.query("rollback"); return no(enFranja ? "Esa franja ya no está libre. Elige otra." : "Esa hora ya no está libre. Elige otra.", enFranja ? "That window is no longer open. Pick another." : "That time is no longer open. Pick another.", { hora: true }); }
    const quien: Persona = P.G.find((p) => p.id === h.who)!;
    const pol = await politica(c, negocio);
    // DG · El tope del depósito en el estado del negocio y en el de la casa (deposit_rules): la misma cuenta que vio el cliente.
    const topes = await topesDeposito(c, negocio, casa?.id ?? null);
    if (quien.cuenta && faltaZip(pol, sd, calc.cents, topes)) { await c.query("rollback"); return no(REVISA_ZIP.es, REVISA_ZIP.en); }
    const dep = quien.cuenta ? depositoDe(pol, sd, calc.cents, topes) : 0;
    const tope = await topeSolicitudes(c, userId, x, dep > 0);
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    // H-1a · Se reserva lo que la persona vio: otro total, o más depósito, y no se reserva (la pantalla enseña el nuevo). Por medida o por hora, una pantalla que no lo manda es vieja.
    // H-2 · Y la misma unidad: 500 pie² no se vuelven 500 yardas porque el total dé igual.
    const monto = calc.cents, visto = f.visto && Number.isInteger(f.visto.total) && Number.isInteger(f.visto.dep) ? f.visto : null;
    const otroTope = (vale.cot || visto?.hasta !== undefined) && (visto?.hasta ?? null) !== vale.hasta, L2 = (es: boolean) => precioCitaL(monto, { desde: vale.abierto, hasta: vale.hasta }, es);
    if (visto ? visto.total !== monto || otroTope || dep > visto.dep || (visto.u !== undefined && visto.u !== calc.u) : puedeNoSaber(calc.u) || !!vale.cot) {
      await c.query("rollback");
      return no(`El precio cambió: ahora es ${L2(true)}${dep ? `, con ${usd(dep)} de depósito` : ""}. Revísalo y vuelve a enviar.`, `The price changed: it is now ${L2(false)}${dep ? `, with a ${usd(dep)} deposit` : ""}. Check it and send again.`, { precio: true });
    }
    // 24 dic · «Gratis si lo arreglan» se queda como se vio al reservar. Una pantalla que no dijo el «si no» del diagnóstico no lo compromete.
    const visita = calc.cents - calc.al.reduce((t, a) => t + a.cents, 0), siHoy = siNoDe(s, visita), siNo = f.vistoSiNo == null && s.k === "diag" ? 0 : siHoy;
    if (f.vistoSiNo != null && f.vistoSiNo !== siHoy) { await c.query("rollback"); return no(`Cambió cuánto pagas si no haces el arreglo${siHoy ? `: ahora son ${usd(siHoy)}` : ""}. Revísalo y vuelve a enviar.`, `What you pay if you skip the repair changed${siHoy ? `: it is now ${usd(siHoy)}` : ""}. Check it and send again.`, { precio: true }); }
    // H-2 (pieza 4) · Y lo mismo que eligió, por su nombre: opciones y extras viajan por posición, y otra en ese lugar con el mismo precio no se reserva sin verla. En Hogar, una
    // pantalla que no manda los nombres de sus opciones es vieja.
    if ((visto?.o !== undefined ? !mismosNombres(visto.o, nombresElegidos(calc.ol, calc.al)) : rubro === "hogar" && calc.ol.length > 0)) { await c.query("rollback"); return no(OPCIONES_CAMBIO.es, OPCIONES_CAMBIO.en, { precio: true }); }
    // Al instante solo si se sabe que llega a esa casa: sin la ubicación del negocio o de la casa, la cita queda como solicitud y la confirma él.
    const auto = pol.auto && (!casa || casa.zona === "dentro"), ymd = fecha(x.hoy, i);
    const numero = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    // Lo que puede rechazar la cita va ANTES de retener la tarjeta (B3): respuestas, fotos obligatorias y el pre-estimado. Si una foto desaparece entre
    // subirla y enviar, se sigue soltando la retención como siempre (más abajo).
    const pre = f.pre ? await usarPre(c, userId, String(f.pre), negocio, s.id) : null;
    if (f.pre && !pre) { await c.query("rollback"); return no("Ese pre-estimado ya no está vigente. Pídelo otra vez o reserva sin él.", "That pre-estimate is no longer valid. Ask again or book without it."); }
    if (pre && JSON.stringify(pre.cot ?? null) !== JSON.stringify(deCot?.cot ?? null)) { await c.query("rollback"); return no(PRECIO_CAMBIO.es, PRECIO_CAMBIO.en, { precio: true }); }
    if (pre && pre.visita !== visitaCot) { await c.query("rollback"); return no("El negocio cambió su respuesta mientras reservabas. Vuelve a tu solicitud y revísala.", "The business changed its reply while you were booking. Go back to your request and check it."); }
    // Auto C1 · A domicilio: dónde está el carro, ANTES de retener la tarjeta. Lo que manda el cliente pasa por lugarDe (suya o nueva, dentro de la zona del
    // negocio); si no manda nada y reserva con su pre-estimado a domicilio, viaja el lugar del pre-estimado (ya revisado con este negocio). Va en las columnas
    // de la cita, nunca dentro de details.
    let lugar: Lugar | null = null;
    if (dom) {
      // Un traslado: origen y destino salen solo de la solicitud (lo que mande la pantalla en f.lugar se ignora). Cambiar el origen = pedir otra solicitud.
      if (trPre) { if (!pre?.tr || !pre.lugar?.dest) { await c.query("rollback"); return no("Ese traslado ya no está vigente. Pídelo otra vez.", "That transport request is no longer valid. Ask again."); } lugar = pre.lugar; }
      else if (f.lugar) { const l = await lugarDe(c, userId, f.lugar, negocio); if (!l.ok) { await c.query("rollback"); return { ok: false, msg: l.msg }; } lugar = l.lugar; }
      else if (pre?.lugar) lugar = pre.lugar;
      else { await c.query("rollback"); return no("Dinos dónde está tu carro.", "Tell us where your car is."); }
      // El lugar que trae la cotización o el traslado se revisó al pedirla: si el negocio ya no tiene su punto en el mapa, no va a domicilio (lib/lugar-auto.ts zonaNegocio).
      if (lugar && !f.lugar) { const z = await zonaNegocio(c, negocio, lugar.lat, lugar.lng); if (!z.ok && z.fuera === false) { await c.query("rollback"); return { ok: false, msg: z.msg }; } }
    }
    // CA-7a (P4) · El servicio va a la dirección del cliente: si pide permiso, también lo pide el estado de esa dirección. Antes de retener la tarjeta.
    const destino = casa ? { casa: casa.id } : lugar ? { texto: lugar.texto } : null;
    if (destino && !(await atiendeEnDestino(c, s.id, destino))) { await c.query("rollback"); return no(SIN_PERMISO_AHI.es, SIN_PERMISO_AHI.en); }
    // 24 dic · Las fotos se miran y se bloquean ANTES de retener: la que ya no está no deja una retención a medias.
    if (!(await fotosListas(c, userId, fotos))) {
      await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again.");
    }
    let ret: Awaited<ReturnType<typeof pasarela.retener>> | null = null, fee = 0;
    if (dep > 0) {
      const pm = typeof f.pm === "string" && /^pm_[A-Za-z0-9_]{3,200}$/.test(f.pm) ? f.pm : null;
      if (!pm) { await c.query("rollback"); return no("Elige la tarjeta para el depósito.", "Choose the card for the deposit.", { tarjeta: true }); }
      fee = Math.min(await comision(c, "cita", dep), dep);
      const tv = await tarjetaParaCobrar(userId, pm);
      if (!tv.ok) { await c.query("rollback"); return no(tv.mensaje.es, tv.mensaje.en); }
      const cliente = await pasarela.cliente(userId, pm).catch(() => null);
      // La llave es la del intento con su tarjeta y su metadata no cambia entre intentos (como en Belleza, lib/citas.ts).
      ret = await pasarela.retener({ centavos: dep, comision: fee, destino: quien.cuenta!, pm, cliente, pago: `visita-${f.clave}-`, idem: `visita-${f.clave}-${pm.slice(-24)}`, usuario: { id: userId, negocio: x.id, ciudad: x.city }, meta: { booking_key: f.clave, business_id: x.id } });
      if (!ret.ok) { await c.query("rollback"); return no(ret.mensaje.es, ret.mensaje.en, { tarjeta: true }); }
      retenido = { pi: ret.pi, que: { es: `Visita ${numero} (se retuvo el depósito y no se guardó)`, en: `Visit ${numero} (deposit held and not saved)` }, monto: dep, persona: userId, negocio: x.id, ciudad: x.city, llave: `visita-${f.clave}-${pm.slice(-24)}` };
      if (ret.estado === "accion") { await c.query("rollback"); const r0 = retenido; retenido = null; return bancoPide(ret, r0); }
      await c.query("savepoint retenida"); // 24 dic · un fallo de aquí en adelante no suelta el candado del negocio: la retención se suelta antes de que otro envío pueda tomarla
    }
    // Con un pre-estimado o un presupuesto (ya revisado arriba): queda en la cita (y se compara con el estimado). Sin «qué le pasa» en el perfil, sin luces.
    const luces = A?.ask.sintomas === false ? [] : (Array.isArray(f.luces) ? f.luces : []).map(String).filter((z) => LUCES.includes(z)).slice(0, 8);
    const area = AREAS.includes(String(f.area)) ? String(f.area) : null;
    const det = {
      ...(auto && dep > 0 ? { depPorDecir: "nuevo" } : {}), // lo que se le dice del depósito sale del cobro (lib/cita-deposito.ts)
      ...(s.gratis && !calc.cents && !pre ? { gratis: true } : {}), // CZ · el negocio lo marcó «Gratis»: la cita, el panel y Transacciones lo dicen así
      ...(pre ? { pre: { num: pre.num, lo: pre.lo, hi: pre.hi, ...(pre.visita != null ? { visita: pre.visita } : {}) }, preFotos: pre.fotos } : {}),
      ...(vale.abierto ? { desde: true, ...(vale.hasta != null ? { hasta: vale.hasta } : {}) } : {}), // S-107 · un precio abierto no es un total: todos leen esto (precioDe) y sin estimado no se termina
      svc: s.name, svcId: s.id, k: kDeCita(rubro, s.k, vale), ...(seDescuenta(s.k) ? { siNo } : {}), ...(calc.u ? { n: calc.n, u: calc.u } : {}), ...(calc.nose ? { nose: true } : {}), ...(calc.min ? { min: true } : {}), ...(calc.u === "goma" && medida ? { medida } : {}), opts: calc.ol, adds: calc.al.map((a) => ({ name: a.n, cents: a.cents })), sel: q.opts, rubro, sms: f.sms !== false,
      ...(veh ? { veh: { id: veh.id, t: veh.t, size: veh.size, mi: veh.mileage } } : {}),
      ...(rubro === "auto" ? { w: dom ? "dom" : q.w ?? s.a?.w ?? "espera", luces, piezas: !!f.piezas } : {}),
      ...(dom ? { dom: true } : {}),
      ...(A?.ask.seguro && typeof f.seguro === "boolean" ? { seguro: f.seguro } : {}),
      ...(casa ? { casa: { id: casa.id, dir: casa.dir, tenure: casa.tenure }, win: m + 120, area, ...accesoDe(f, casa.access), landlord: casa.tenure === "inq" ? true : null, piezas: !!f.piezas } : {}),
    };
    const op = (await c.query<{ id: string }>(
      `${PLAZO_CITA("$3", EN("$7", "$8", "$9"))}
       insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details,
                               subtotal_cents, total_cents, deposit_cents, pay_mode, respond_by, answer_from, answer_h, confirmed_at, answered_at, free_quota_month, client_key, is_test, customer_answers, customer_plate, customer_vin,
                               address_text, address_ref, address_geom, tow_dest, dest_geom)
       values ($1, 'appointment', $2, $3, $4, $5, $6, ($7::date + make_interval(mins => $8::int)) at time zone $9, $10, 0, nullif($11, ''), $12::jsonb,
               $13, $13, $14, $15, case when $6 = 'pending' then (select vence from z) end, case when $6 = 'pending' then (select abre from z) end, case when $6 = 'pending' then (select horas from z) end,
               case when $6 = 'confirmed' then now() end, case when $6 = 'confirmed' then now() end, $16, $17, $18, $19::jsonb, $20, $21,
               $22, $23, case when $24::float8 is not null then st_setsrid(st_point($24::float8, $25::float8), 4326)::geography end,
               $26, case when $27::float8 is not null then st_setsrid(st_point($27::float8, $28::float8), 4326)::geography end) returning id::text`,
      [numero, x.city, x.id, userId, quien.id, auto ? "confirmed" : "pending", ymd, m, x.tz, dur, nota, JSON.stringify(det), calc.cents, dep, dep > 0 ? "app" : "local", x.plan === "pro" ? null : x.mes, f.clave, entorno !== "produccion", R.v ? JSON.stringify(R.v) : null, pv.plate, pv.vin,
       lugar?.texto ?? null, lugar?.ref ?? null, lugar?.lng ?? null, lugar?.lat ?? null, lugar?.dest?.texto ?? null, lugar?.dest?.lng ?? null, lugar?.dest?.lat ?? null])).rows[0]!.id;
    await anotarEstados(c, op); // el tope del estado al aprobar mira los de este momento
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2, $3::jsonb, $6::int, $4::int, $4::int * $6::int, 0, $5::jsonb)`,
      [op, s.id, JSON.stringify(s.name), calc.linea.unit, JSON.stringify(calc.ol.map((o) => ({ g: o.g, o: o.o, cents: o.p }))), calc.linea.n]);
    for (const a of calc.al) await c.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2::jsonb, 1, $3, $3, 0, '[]'::jsonb)`, [op, JSON.stringify(a.n), a.cents]);
    if (ret?.ok) await registrarRetencion(c, { opId: op, userId, negocio: x.id, city: x.city, total: dep, comision: fee, r: ret, pm: f.pm ?? undefined, kind: "deposit" });
    if (fotos.length) {
      const ok = await c.query(`update media set owner_kind = 'appointment', owner_id = $1, sort = array_position($3::uuid[], id)
                                 where id = any($3::uuid[]) and uploaded_by = $2 and owner_kind = 'user' and status = 'visible'`, [op, userId, fotos]);
      if (ok.rowCount !== fotos.length) { if (retenido) { await c.query("rollback to savepoint retenida"); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; } await c.query("rollback"); return no("Una de las fotos ya no está. Súbela otra vez.", "One of the photos is gone. Upload it again."); }
    }
    // C-2b · La medida queda también en SU vehículo (el de esta cita, de esta persona), en la misma transacción.
    if (veh && calc.u === "goma" && medida) await c.query(`update user_vehicles set tire_size = $3, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`, [veh.id, userId, medida]);
    // 21 dic (mandato D, cambio 3) · La cita guarda SU vehículo (operations.vehicle_id): solo si ese id es de esta persona, comprobado en la misma consulta.
    if (veh) await c.query(`update operations o set vehicle_id = v.id from user_vehicles v where o.id = $1::bigint and v.id = $2::uuid and v.user_id = $3 and v.removed_at is null`, [op, veh.id, userId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero }); // Seguridad · S-65
    mandado = true;
    await c.query("commit");
    retenido = null;
    if (auto && dep > 0) await cobrarOperacion(op);
    if (pre) await ligarCita(pre.num, numero).catch(() => undefined);
    return { ok: true, numero, st: auto ? "ok" : "pend" };
  } catch (e) {
    // Se retuvo y la cita no se guardó: se suelta con el candado del negocio todavía puesto, así el doble toque que espera retiene de nuevo.
    if (retenido && !mandado) { await c.query("rollback to savepoint retenida").catch(() => undefined); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; }
    await c.query("rollback").catch(() => undefined);
    if (retenido) await soltarSuelta(retenido.pi, retenido); // falló al guardar: primero se mira si la cita quedó
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally {
    c.release();
  }
}
export async function puedeVisita(c: Q, x: Ctx): Promise<"pausa" | "tope" | "apagado" | null> {
  if (!x.mods.includes("citas")) return "apagado";
  if (x.off.citas || x.off.svc) return "pausa";
  if (x.plan === "pro") return null;
  const r = (await c.query<{ cap: number; usados: number }>(
    `select cfg_int('free_ops_cap') as cap,
            (select count(*)::int from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2) as usados`, [x.id, x.mes])).rows[0];
  return r && r.usados >= r.cap ? "tope" : null;
}
export { horaL };
