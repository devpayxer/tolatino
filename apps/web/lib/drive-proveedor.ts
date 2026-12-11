import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ENTORNO } from "./entorno";
import { llave, llaveYa } from "./llaves-proveedores";
import { origenDePruebas } from "./origen-pruebas";
import { estadoCorte, resultadoCorte } from "./topes";

/* 9dd-1 (BN, 11 dic; plan docs/diseno/plan/doordash-drive.md §2 y §3) · EL ÚNICO archivo que habla con DoorDash Drive (API v2, leída en su referencia
   oficial el 11 dic). Solo servidor. El resto de la app no arma cuerpos ni lee respuestas de DoorDash: llama a estas funciones.
   · Autenticación: JWT HS256 (cabecera { alg, typ, "dd-ver": "DD-JWT-V1" }; cuerpo { aud: "doordash", iss: developer_id, kid: key_id, iat, exp }) firmado
     con el signing_secret DECODIFICADO de base64url; vida 5 min (la API admite hasta 30) y se renueva 60 s antes. Las tres llaves llegan del llavero
     (Super Admin › Sistema › Integraciones › Proveedores › DoorDash) o del entorno, por el ÚNICO lector (llaves-proveedores.ts). Nunca se escriben.
   · Modo: «drive» con las tres; «apagado» sin alguna (nada se llama). CANDADO: en producción no existe simulador (TOLATINO_DRIVE_SIMULADOR=1 lanza) y la
     dirección de pruebas (DOORDASH_API_BASE, PROHIBIDA en producción) solo cambia el ORIGEN con TOLATINO_ENTORNO=pruebas y local (origenDePruebas).
   · Datos mínimos (BO): a DoorDash solo van el nombre de pila, el teléfono y la dirección de entrega del cliente, «N artículos» (nunca los platos), el
     número del pedido, lo del negocio (nombre, dirección, teléfono público, instrucciones), el subtotal y la propina. El cuerpo se arma en una lista
     blanca (cuerpoEntrega) y la respuesta y los avisos se leen en otra (leerEntrega, leerWebhookDrive). Guardián driveSimuladorAislado.
   · Idempotencia: external_delivery_id lo forma el servidor (idEntrega); DoorDash contesta 409 si se repite. Un 409 no es «otra entrega»: quien llama
     lee la que existe (leerEntregaDrive) y nunca inventa otro id a ciegas.
   · Reintentos (patrón oficial): 4xx no (salvo 429); 429 espera ≥ 1 s; 5xx o red, espera exponencial con azar entre 1 y 5 s; 3 intentos en total.
     Cada intento con su tiempo de espera (8 s). Corta-circuito COMPARTIDO entre procesos (lib/topes.ts, «doordash»): un 429 o 3 fallos 5xx/red seguidos
     lo abren 60 s (no se llama; el despacho va al panel); pasado el minuto, un proceso prueba una vez.
   · Avisos (webhooks): DoorDash no firma el cuerpo; manda en «Authorization» el texto que se escribió en el portal (Basic Auth). autorizacionDrive lo
     compara entero con DOORDASH_WEBHOOK_AUTH en tiempo constante; sin llave, nada entra. El aviso nunca mueve nada por sí solo (9dd-3: se vuelve a
     leer la entrega por la API). */
export type ModoDrive = "drive" | "apagado";
if (ENTORNO === "produccion" && process.env.TOLATINO_DRIVE_SIMULADOR === "1") throw new Error("CANDADO: el simulador de DoorDash Drive no puede existir en producción.");
const API_DD = () => origenDePruebas(process.env.DOORDASH_API_BASE)?.origin ?? "https://openapi.doordash.com";

export const VIDA_JWT_S = 300;
export const VALIDEZ_COTIZACION_MS = 5 * 60_000;
// La cotización vale 5 min desde que DoorDash la dio; el servidor la da por vencida 30 s antes (la red y el reloj).
export const MARGEN_COTIZACION_MS = 30_000;
export const INTENTOS = 3;
export const ESPERA_MS = 8_000;
export const CIRCUITO_MS = 60_000;
export const FALLAS_PARA_CORTAR = 3;

export function modoDrive(): ModoDrive {
  return llaveYa("DOORDASH_DEVELOPER_ID") && llaveYa("DOORDASH_KEY_ID") && llaveYa("DOORDASH_SIGNING_SECRET") ? "drive" : "apagado";
}

/* ── JWT ── */
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
type Firma = { huella: string; jwt: string; vence: number };
// El JWT del proceso (no es un tope: es la firma vigente, la misma para todas las llamadas de este proceso hasta que venza).
type Estado = { firma: Firma | null };
const G = globalThis as typeof globalThis & { __tlDrive?: Estado };
const E: Estado = (G.__tlDrive ??= { firma: null });

export function firmarJwt(dev: string, kid: string, secreto: string, ahoraS: number = Math.floor(Date.now() / 1000)): string | null {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(secreto)) return null;
  const k = Buffer.from(secreto.replace(/=+$/, ""), "base64url");
  if (k.length < 16) return null;
  const cab = b64u(JSON.stringify({ alg: "HS256", typ: "JWT", "dd-ver": "DD-JWT-V1" }));
  const cue = b64u(JSON.stringify({ aud: "doordash", iss: dev, kid, iat: ahoraS, exp: ahoraS + VIDA_JWT_S }));
  return `${cab}.${cue}.${b64u(createHmac("sha256", k).update(`${cab}.${cue}`).digest())}`;
}
async function jwt(): Promise<string | null> {
  const dev = await llave("DOORDASH_DEVELOPER_ID"), kid = await llave("DOORDASH_KEY_ID"), sec = await llave("DOORDASH_SIGNING_SECRET");
  if (!dev || !kid || !sec) return null;
  const h = createHash("sha256").update(`${dev}\n${kid}\n${sec}`).digest("hex"), ahora = Date.now();
  if (E.firma && E.firma.huella === h && E.firma.vence - 60_000 > ahora) return E.firma.jwt;
  const t = firmarJwt(dev, kid, sec, Math.floor(ahora / 1000));
  E.firma = t ? { huella: h, jwt: t, vence: ahora + VIDA_JWT_S * 1000 } : null;
  return t;
}

/* ── Llamar ── */
export type FalloDrive = { ok: false; estado: number; codigo: string; motivo: string | null };
type Respuesta = { ok: true; estado: number; cuerpo: unknown } | FalloDrive;
const CODIGO = /^[a-z_]{2,60}$/;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const esperaReintento = (intento: number, azar: number = Math.random()) => Math.min(5_000, 1_000 * 2 ** (intento - 1) + Math.floor(azar * 1_000));
function falloDe(estado: number, j: unknown): FalloDrive {
  const o = (j && typeof j === "object" ? j : {}) as { code?: unknown; reason?: unknown; field_errors?: unknown };
  const codigo = typeof o.code === "string" && CODIGO.test(o.code) ? o.code : `http_${estado}`;
  const motivo = typeof o.reason === "string" && CODIGO.test(o.reason) ? o.reason : null;
  return { ok: false, estado, codigo, motivo };
}
async function pedir(metodo: "GET" | "POST" | "PATCH" | "PUT", ruta: string, cuerpo?: Record<string, unknown>, o: { reintentar?: boolean } = {}): Promise<Respuesta> {
  const t = await jwt();
  if (!t) return { ok: false, estado: 0, codigo: "sin_llaves", motivo: null };
  if ((await estadoCorte("doordash", CIRCUITO_MS)) === "abierto") return { ok: false, estado: 0, codigo: "circuito", motivo: null };
  const tope = o.reintentar === false ? 1 : INTENTOS;
  let ultimo: FalloDrive = { ok: false, estado: 0, codigo: "sin_conexion", motivo: null };
  for (let i = 1; i <= tope; i++) {
    try {
      const r = await fetch(`${API_DD()}${ruta}`, {
        method: metodo, headers: { authorization: `Bearer ${t}`, "content-type": "application/json", accept: "application/json" },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(ESPERA_MS), redirect: "error",
      });
      const j = await r.json().catch(() => null);
      if (r.ok) { await resultadoCorte("doordash", true, FALLAS_PARA_CORTAR); return { ok: true, estado: r.status, cuerpo: j }; }
      ultimo = falloDe(r.status, j);
      // 429: el límite de la cuenta (~300 por 60 s): no se reintenta y se corta al momento.
      if (r.status === 429) { await resultadoCorte("doordash", false, 1); return ultimo; }
      // Otro 4xx: DoorDash contestó (está arriba); el error es del pedido y no se reintenta.
      if (r.status < 500) { await resultadoCorte("doordash", true, FALLAS_PARA_CORTAR); return ultimo; }
    } catch { ultimo = { ok: false, estado: 0, codigo: "sin_conexion", motivo: null }; }
    // 5xx o red: suma una falla seguida (a las 3, el corte se abre) y, si queda intento, espera.
    await resultadoCorte("doordash", false, FALLAS_PARA_CORTAR);
    if (i < tope) await dormir(esperaReintento(i));
  }
  return ultimo;
}
/* Olvida el JWT de este proceso (rotar la llave en el llavero lo hace solo: la huella cambia; las pruebas lo llaman para empezar de cero). */
export function reiniciarDrive(): void { E.firma = null; }

/* ── Lo que sale (lista blanca, BO) ── */
export type DireccionDrive = { calle: string; apto: string | null; ciudad: string; estado: string; zip: string };
export type PedidoDrive = {
  idEntrega: string;                 // external_delivery_id, formado por el servidor (idEntrega)
  numeroPedido: string;              // lo que dice el Dasher al recoger
  negocio: { nombre: string; telefono: string; direccion: DireccionDrive; instrucciones: string | null };
  cliente: { nombre: string; telefono: string; direccion: DireccionDrive; instrucciones: string | null };
  articulos: number;                 // «N artículos»: nunca los platos
  subtotalCentavos: number;          // order_value (sin impuestos, propina ni cargos)
  propinaCentavos: number;           // 100 % para el Dasher (plan §4.6)
  sinContacto: boolean;
  siNoSeEntrega: "dispose" | "return_to_pickup";
  recogerEn: string | null;          // ISO; null = cuanto antes
};
export const ID_ENTREGA = /^tl-(?:q-)?[a-z0-9-]{3,80}$/;
export const idEntrega = (ciudad: string, pedido: string | number, intento: number, prueba = false) =>
  `tl-${prueba ? "q-" : ""}${String(ciudad).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${String(pedido).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.trunc(intento)}`;
const TEL = /^\+1\d{10}$/;
const linea = (d: DireccionDrive) => [d.apto ? `${d.calle} ${d.apto}` : d.calle, d.ciudad, `${d.estado} ${d.zip}`].join(", ");
const nombrePila = (s: string) => String(s ?? "").trim().split(/\s+/)[0]?.slice(0, 40) ?? "";
const texto = (s: string | null, n: number) => (s ? String(s).replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, n) : undefined);
const centavos = (n: number) => (Number.isSafeInteger(n) && n >= 0 && n <= 10_000_000 ? n : null);

export function cuerpoEntrega(p: PedidoDrive): Record<string, unknown> | null {
  if (!ID_ENTREGA.test(p.idEntrega) || !TEL.test(p.cliente.telefono) || !TEL.test(p.negocio.telefono)) return null;
  const sub = centavos(p.subtotalCentavos), tip = centavos(p.propinaCentavos), n = Math.trunc(p.articulos);
  if (sub === null || tip === null || !(n >= 1 && n <= 500)) return null;
  const nombre = nombrePila(p.cliente.nombre);
  if (!nombre) return null;
  const c = p.cliente.direccion;
  return {
    external_delivery_id: p.idEntrega,
    locale: "es-US",
    pickup_address: linea(p.negocio.direccion),
    pickup_business_name: texto(p.negocio.nombre, 80),
    pickup_phone_number: p.negocio.telefono,
    pickup_instructions: texto(p.negocio.instrucciones, 280),
    pickup_reference_tag: texto(`Pedido ${p.numeroPedido}`, 40),
    dropoff_address: linea(c),
    dropoff_address_components: { street_address: c.calle, sub_premise: c.apto ?? undefined, city: c.ciudad, state: c.estado, zip_code: c.zip, country: "US" },
    dropoff_contact_given_name: nombre,
    dropoff_phone_number: p.cliente.telefono,
    dropoff_instructions: texto(p.cliente.instrucciones, 280),
    // Los avisos al cliente los da To'Latino (en su idioma): DoorDash no le manda los suyos (BO: menos datos y un solo canal).
    dropoff_contact_send_notifications: false,
    contactless_dropoff: p.sinContacto,
    action_if_undeliverable: p.siNoSeEntrega,
    order_value: sub,
    tip,
    items: [{ name: `${n} ${n === 1 ? "artículo" : "artículos"}`, quantity: n }],
    ...(p.recogerEn ? { pickup_time: p.recogerEn } : {}),
  };
}

/* ── Lo que entra (lista blanca) ── */
export const ESTADOS_DRIVE = ["quote", "created", "confirmed", "enroute_to_pickup", "arrived_at_pickup", "picked_up", "enroute_to_dropoff", "arrived_at_dropoff",
  "delivered", "enroute_to_return", "arrived_at_return", "returned", "cancelled"] as const;
export type EstadoDrive = (typeof ESTADOS_DRIVE)[number];
export type EntregaDrive = {
  idEntrega: string; estado: EstadoDrive; cargoCentavos: number | null; impuestoCentavos: number | null; propinaCentavos: number | null; moneda: string | null;
  seguimiento: string | null; referenciaSoporte: string | null; dasher: string | null; recogidaEstimada: string | null; entregaEstimada: string | null;
  motivoCancelacion: string | null; fotoEntrega: string | null;
};
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const iso = (x: unknown) => (typeof x === "string" && ISO.test(x) ? x : null);
const entero = (x: unknown) => (typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? x : null);
// Un enlace de DoorDash por https (en pruebas, también el del simulador local).
const enlace = (x: unknown) => {
  if (typeof x !== "string" || x.length > 600) return null;
  try { const u = new URL(x); return (u.protocol === "https:" && /(^|\.)doordash\.com$/.test(u.hostname)) || (origenDePruebas(process.env.DOORDASH_API_BASE) && u.origin === API_DD()) ? u.toString() : null; } catch { return null; }
};
export function leerEntrega(j: unknown): EntregaDrive | null {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  const id = typeof o.external_delivery_id === "string" && ID_ENTREGA.test(o.external_delivery_id) ? o.external_delivery_id : null;
  const est = (ESTADOS_DRIVE as readonly string[]).includes(String(o.delivery_status)) ? (o.delivery_status as EstadoDrive) : null;
  if (!id || !est) return null;
  return {
    idEntrega: id, estado: est, cargoCentavos: entero(o.fee), impuestoCentavos: entero(o.tax), propinaCentavos: entero(o.tip),
    moneda: typeof o.currency === "string" && /^[A-Z]{3}$/.test(o.currency.toUpperCase()) ? o.currency.toUpperCase() : null,
    seguimiento: enlace(o.tracking_url), referenciaSoporte: typeof o.support_reference === "string" && /^[A-Za-z0-9-]{1,60}$/.test(o.support_reference) ? o.support_reference : null,
    // «John D.»: nombre de pila e inicial (lo que DoorDash da). Nunca su teléfono.
    dasher: typeof o.dasher_name === "string" && /^[\p{L}][\p{L}' .-]{0,39}$/u.test(o.dasher_name) ? o.dasher_name : null,
    recogidaEstimada: iso(o.pickup_time_estimated), entregaEstimada: iso(o.dropoff_time_estimated),
    motivoCancelacion: typeof o.cancellation_reason === "string" && CODIGO.test(o.cancellation_reason) ? o.cancellation_reason : null,
    fotoEntrega: enlace(o.dropoff_verification_image_url),
  };
}

export type Cotizacion = EntregaDrive & { venceEn: number };
export type ResultadoDrive<T> = { ok: true; dato: T } | FalloDrive;
const conEntrega = <T>(r: Respuesta, f: (e: EntregaDrive) => T): ResultadoDrive<T> => {
  if (!r.ok) return r;
  const e = leerEntrega(r.cuerpo);
  return e ? { ok: true, dato: f(e) } : { ok: false, estado: r.estado, codigo: "respuesta_ilegible", motivo: null };
};

/* Cotizar: POST /drive/v2/quotes. La respuesta NO trae vencimiento: vale 5 min desde que llegó (lo cuenta el servidor). 422 = sin cobertura u otro
   motivo (motivo: distance_too_long, pickup_address_not_in_coverage, delivery_address_not_in_coverage, outside_of_delivery_time). */
export async function cotizarDrive(p: PedidoDrive): Promise<ResultadoDrive<Cotizacion>> {
  const b = cuerpoEntrega(p);
  if (!b) return { ok: false, estado: 0, codigo: "pedido_incompleto", motivo: null };
  const r = await pedir("POST", "/drive/v2/quotes", b);
  const llego = Date.now();
  return conEntrega(r, (e) => ({ ...e, venceEn: llego + VALIDEZ_COTIZACION_MS - MARGEN_COTIZACION_MS }));
}
export const cotizacionVigente = (c: { venceEn: number }, ahora: number = Date.now()) => ahora < c.venceEn;

/* Aceptar: POST /drive/v2/quotes/{id}/accept con la propina del pedido (y el teléfono, si cambió). Dos veces = 409 duplicate_delivery_id: quien llama
   lee la entrega que ya existe; una cotización vencida da error y se recotiza (nunca se acepta). */
export async function aceptarDrive(id: string, o: { propinaCentavos: number; telefono?: string }): Promise<ResultadoDrive<EntregaDrive>> {
  const tip = centavos(o.propinaCentavos);
  if (!ID_ENTREGA.test(id) || tip === null || (o.telefono !== undefined && !TEL.test(o.telefono))) return { ok: false, estado: 0, codigo: "pedido_incompleto", motivo: null };
  return conEntrega(await pedir("POST", `/drive/v2/quotes/${id}/accept`, { tip, ...(o.telefono ? { dropoff_phone_number: o.telefono } : {}) }), (e) => e);
}

/* Leer: GET /drive/v2/deliveries/{id} (404 unknown_delivery_id si no existe). Es lo que mueve el estado: el aviso solo despierta esta lectura. */
export async function leerEntregaDrive(id: string): Promise<ResultadoDrive<EntregaDrive>> {
  if (!ID_ENTREGA.test(id)) return { ok: false, estado: 0, codigo: "id_invalido", motivo: null };
  return conEntrega(await pedir("GET", `/drive/v2/deliveries/${id}`), (e) => e);
}

/* Propina antes de recoger (PATCH). Después de recoger DoorDash no la deja cambiar (409 con delivery_picked_up, update_window_closed…): no hay propina
   posterior con Drive (plan §4.6). */
export async function cambiarPropinaDrive(id: string, propinaCentavos: number): Promise<ResultadoDrive<EntregaDrive>> {
  const tip = centavos(propinaCentavos);
  if (!ID_ENTREGA.test(id) || tip === null) return { ok: false, estado: 0, codigo: "pedido_incompleto", motivo: null };
  return conEntrega(await pedir("PATCH", `/drive/v2/deliveries/${id}`, { tip }), (e) => e);
}

/* Cancelar: PUT /drive/v2/deliveries/{id}/cancel. Solo antes de que se asigne un Dasher; después, 409 cancel_not_allowed (motivo
   cancellation_window_closed, delivery_picked_up…) y se cancela por soporte de DoorDash (plan §4.7). Un PUT repetido no crea nada: no se reintenta. */
export async function cancelarDrive(id: string): Promise<ResultadoDrive<EntregaDrive>> {
  if (!ID_ENTREGA.test(id)) return { ok: false, estado: 0, codigo: "id_invalido", motivo: null };
  return conEntrega(await pedir("PUT", `/drive/v2/deliveries/${id}/cancel`, undefined, { reintentar: false }), (e) => e);
}

/* ── Avisos (webhooks) ── */
export const EVENTOS_DRIVE = ["DASHER_CONFIRMED", "DASHER_CONFIRMED_PICKUP_ARRIVAL", "DASHER_PICKED_UP", "DASHER_CONFIRMED_DROPOFF_ARRIVAL", "DASHER_DROPPED_OFF",
  "DELIVERY_CANCELLED", "DELIVERY_RETURN_INITIALIZED", "DASHER_CONFIRMED_RETURN_ARRIVAL", "DELIVERY_RETURNED", "DELIVERY_BATCHED"] as const;
/* El «Authorization» del aviso, entero, contra DOORDASH_WEBHOOK_AUTH, en tiempo constante (por sus huellas: mismo largo siempre). Sin llave: no. */
export async function autorizacionDrive(h: string | null): Promise<boolean> {
  const k = await llave("DOORDASH_WEBHOOK_AUTH");
  if (!k || !h) return false;
  const a = createHash("sha256").update(h, "utf8").digest(), b = createHash("sha256").update(k, "utf8").digest();
  return timingSafeEqual(a, b);
}
export type AvisoDrive = { evento: string; conocido: boolean; idEntrega: string; creado: string; motivoCancelacion: string | null; llave: string };
/* Lo único que se toma del aviso: el evento, el id de la entrega, su hora y el motivo de cancelación; y su llave de idempotencia (DoorDash manda cada
   evento hasta 3 veces y sin id propio: sha256 de id|evento|hora). */
export function leerWebhookDrive(crudo: unknown): AvisoDrive | null {
  if (!crudo || typeof crudo !== "object") return null;
  const o = crudo as Record<string, unknown>;
  const ev = typeof o.event_name === "string" && /^[A-Z_]{3,60}$/.test(o.event_name) ? o.event_name : null;
  const id = typeof o.external_delivery_id === "string" && ID_ENTREGA.test(o.external_delivery_id) ? o.external_delivery_id : null;
  const creado = iso(o.created_at);
  if (!ev || !id || !creado) return null;
  return {
    evento: ev, conocido: (EVENTOS_DRIVE as readonly string[]).includes(ev), idEntrega: id, creado,
    motivoCancelacion: typeof o.cancellation_reason === "string" && CODIGO.test(o.cancellation_reason) ? o.cancellation_reason : null,
    llave: createHash("sha256").update(`${id}|${ev}|${creado}`, "utf8").digest("hex"),
  };
}

/* ── «Probar» (Integraciones › Proveedores › DoorDash): las tres de la llave juntas, con la lectura de una entrega que no existe (no crea ni cuesta).
   404 = la llave sirve (DoorDash la aceptó y no encontró la entrega); 401 = rechazada; 403 = sin permiso. Un solo intento, sin circuito. */
export async function probarDoordash(): Promise<{ ok: boolean; resultado: string }> {
  const t = await jwt();
  if (!t) {
    // Las tres están pero el secreto no firma (no es base64url): rechazada; si falta alguna, se dice.
    const completas = !!(await llave("DOORDASH_DEVELOPER_ID")) && !!(await llave("DOORDASH_KEY_ID")) && !!(await llave("DOORDASH_SIGNING_SECRET"));
    return { ok: false, resultado: completas ? "rechazada" : "falta_trio_dd" };
  }
  try {
    const r = await fetch(`${API_DD()}/drive/v2/deliveries/tl-probar-0`, { headers: { authorization: `Bearer ${t}`, accept: "application/json" }, signal: AbortSignal.timeout(ESPERA_MS), redirect: "error" });
    if (r.status === 404) return { ok: true, resultado: "sirve" };
    if (r.status === 401) return { ok: false, resultado: "rechazada" };
    if (r.status === 403) return { ok: false, resultado: "sin_permiso" };
    return { ok: r.ok, resultado: r.ok ? "sirve" : `http_${r.status}` };
  } catch { return { ok: false, resultado: "sin_conexion" }; }
}
