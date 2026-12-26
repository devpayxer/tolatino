"use client";
/* 8e · La ubicación del repartidor durante una entrega (TLRuta, fase8-apps.md §3.1, §4 8e, §6 #14). El servidor decide cuándo empieza (el token
   llega SOLO con el paso que inicia la entrega o al reanudarla) y cuándo termina (contesta «activa: false»).
   - En To'Latino Repartidor: el plugin nativo TLRuta. Android: un servicio en primer plano de tipo «location» con el aviso fijo («Compartiendo tu
     ubicación con {negocio} y el cliente · Entrega #{num}»), que sigue con la pantalla apagada. iOS: CLLocationManager con
     allowsBackgroundLocationUpdates y el indicador azul del sistema. Permiso «Mientras se usa» (nunca «Siempre»). El nativo manda las posiciones
     SOLO al servidor de la cáscara (nunca a una dirección que diga la página), las guarda sin señal y las sube al volver; se detiene solo si el
     servidor dice que la entrega terminó.
   - En la web: watchPosition mientras la página está abierta (sin pantalla apagada: el navegador no lo permite), con la misma cola y el mismo
     token. En un navegador sin contexto seguro (HTTP) no hay geolocalización: no se comparte y se dice.
   Toda llamada a TLRuta va con .catch o try (guardián pluginViejoNoRompe): una cáscara de antes no lo trae. */
import { plugin } from "./puente";
import { sinRed } from "./senal";

export type TokenRuta = { token: string; numero: string; negocio: string; cadaS: number; minM: number };
export type EstadoRuta = { activo: boolean; entrega: string | null; pendientes: number; ultima: number | null; sinSenal: boolean; via: "app" | "web" | null };
type TLRuta = {
  empezar(o: { token: string; entrega: string; negocio: string; cadaS: number; minM: number; idioma: "es" | "en" }): Promise<{ estado: "ok" | "negado" | "sin_gps" }>;
  detener(): Promise<void>;
  estado(): Promise<{ activo: boolean; entrega?: string; pendientes?: number; ultimaEnviada?: number; sinSenal?: boolean }>;
  permiso(): Promise<{ estado: "concedido" | "negado" | "preguntar" }>;
};

/* ── La web: la misma cola y el mismo token, mientras la página está abierta ── */
type P = { t: number; lat: number; lng: number; acc: number | null; vel: number | null; rumbo: number | null };
let web: { tok: TokenRuta; mira: number; cola: P[]; ultima: number | null; envio: ReturnType<typeof setInterval>; ult: P | null } | null = null;
const MAX_COLA = 600;
const dist = (a: P, b: P) => { const r = (g: number) => (g * Math.PI) / 180, d1 = r(b.lat - a.lat), d2 = r(b.lng - a.lng);
  const h = Math.sin(d1 / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(d2 / 2) ** 2; return 12742017.6 * Math.asin(Math.min(1, Math.sqrt(h))); };

/* Anchos (16 nov) · La hora de una lectura del GPS en la web. Safari (WebKit) la da en MICROsegundos (1794858617795000) donde Chrome da
   milisegundos: el servidor la tomaba por imposible y rechazaba TODAS las posiciones del repartidor en el iPhone. Se acepta la del navegador
   solo si cae a ±10 min de ahora (en ms o, si viene en µs, dividida entre 1000); si no, la hora del teléfono al recibirla. Guardián horaDePosicion. */
export function horaPosicion(ts: number, ahora = Date.now()): number {
  if (!Number.isFinite(ts) || ts <= 0) return ahora;
  for (const t of [ts, Math.round(ts / 1000)]) if (Math.abs(t - ahora) <= 600_000) return t;
  return ahora;
}

async function subirWeb(): Promise<void> {
  const w = web;
  if (!w || !w.cola.length || sinRed()) return;
  const lote = w.cola.slice(0, 60);
  try {
    const r = await fetch("/api/ruta/posicion", { method: "POST", credentials: "omit", cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${w.tok.token}` }, body: JSON.stringify({ fuente: "web", p: lote }) });
    if (r.status === 429) return;
    const j = (await r.json().catch(() => ({}))) as { activa?: boolean; cadaS?: number; minM?: number };
    if (web !== w) return;
    if (r.status === 401 || r.status === 410 || j.activa === false) { pararWeb(); return; } // terminó: deja de compartir
    w.cola.splice(0, lote.length); w.ultima = Date.now();
  } catch { /* sin señal: queda en la cola */ }
}
function pararWeb() {
  if (!web) return;
  try { navigator.geolocation.clearWatch(web.mira); } catch { /* ya no miraba */ }
  clearInterval(web.envio); web = null;
}
function empezarWeb(t: TokenRuta): "ok" | "sin_gps" {
  if (typeof navigator === "undefined" || !navigator.geolocation || (typeof window !== "undefined" && !window.isSecureContext)) return "sin_gps";
  if (web?.tok.numero === t.numero) { web.tok = t; return "ok"; }
  pararWeb();
  const tomar = (g: GeolocationPosition) => {
    const p: P = { t: horaPosicion(g.timestamp), lat: g.coords.latitude, lng: g.coords.longitude, acc: Number.isFinite(g.coords.accuracy) ? Math.min(500, g.coords.accuracy) : null,
      vel: g.coords.speed != null && Number.isFinite(g.coords.speed) ? g.coords.speed : null, rumbo: g.coords.heading != null && Number.isFinite(g.coords.heading) ? g.coords.heading % 360 : null };
    // Cada ubic_cada_s o si se movió ubic_min_m (lo mismo que el nativo).
    if (w.ult && p.t - w.ult.t < w.tok.cadaS * 1000 && dist(w.ult, p) < w.tok.minM) return;
    w.ult = p; w.cola.push(p); if (w.cola.length > MAX_COLA) w.cola.splice(0, w.cola.length - MAX_COLA);
  };
  /* Anchos (18 nov) · Safari a veces da UNA lectura (vieja, de cuando abrió la página: el servidor la descarta por anterior a la entrega) y
     watchPosition no vuelve a avisar mientras el teléfono no se mueva lo bastante. Si en dos intervalos no llegó una lectura nueva, se pide
     una fresca (maximumAge 0): el repartidor sigue en el mapa del cliente aunque el navegador se duerma el GPS. */
  const cada = Math.max(5, t.cadaS) * 1000;
  const w = { tok: t, mira: 0, cola: [] as P[], ultima: null as number | null, ult: null as P | null, envio: setInterval(() => {
    if (!w.ult || Date.now() - w.ult.t > 2 * cada) {
      try { navigator.geolocation.getCurrentPosition(tomar, () => undefined, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }); } catch { /* sin GPS ahora */ }
    }
    void subirWeb();
  }, cada) };
  // Sin permiso no hay nada que mandar: se deja de compartir (antes quedaba diciendo «Compartiendo» para siempre).
  w.mira = navigator.geolocation.watchPosition(tomar, (e) => { if (e.code === 1 && web === w) pararWeb(); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  web = w;
  void subirWeb();
  return "ok";
}

/* 26 dic · La huella del token con el que ESTA página empezó a compartir (nunca el token: con la huella no se puede mandar una posición). Con ella, al recargar o reabrir la app, el
   servidor sabe que es la misma y le da otro al momento; otra pestaña u otro teléfono no la tiene. En la app, de la app; en la web, de esa pestaña. */
const LLAVE_PREVIA = "tl_ruta_previa";
const cajon = (): Storage | null => { try { return plugin<TLRuta>("TLRuta") ? window.localStorage : window.sessionStorage; } catch { return null; } };
const previas = (): [string, string][] => { try { const x: unknown = JSON.parse(cajon()?.getItem(LLAVE_PREVIA) ?? "[]"); return Array.isArray(x) ? (x as [string, string][]) : []; } catch { return []; } };
/* Se guarda nada más recibir el token, antes de la hoja del permiso: el servidor ya anuló el anterior. Una por entrega, las 5 últimas. */
export async function guardarPrevia(t: TokenRuta): Promise<void> {
  try { const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t.token))), h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    cajon()?.setItem(LLAVE_PREVIA, JSON.stringify([...previas().filter((x) => x[0] !== t.numero), [t.numero, h]].slice(-5))); } catch { /* sin almacén: espera el rato, o toca «Compartir» */ }
}
export function rutaPrevia(numero: string): string | null { return previas().find((x) => x[0] === numero)?.[1] ?? null; }
/* ¿Podría compartir esta página ahora mismo? Se mira ANTES de pedir el token: quien no puede no se lo lleva de quien sí. */
export async function puedeCompartir(): Promise<true | "negado" | "sin_gps"> {
  const p = await permisoRuta();
  if (p) return p === "negado" ? "negado" : true;
  if (typeof navigator === "undefined" || !navigator.geolocation || !window.isSecureContext) return "sin_gps";
  return new Promise((ok) => navigator.geolocation.getCurrentPosition(() => ok(true), (e) => ok(e.code === 1 ? "negado" : "sin_gps"), { enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 }));
}

/* ¿Es un teléfono (o una tableta)? La app, o un navegador que se maneja con el dedo. Si no se sabe, cuenta como computadora. */
export function esTelefono(): boolean {
  if (plugin<TLRuta>("TLRuta")) return true;
  try { return navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches; } catch { return false; }
}

/* Empezar a compartir con el token que dio el servidor (después de la hoja previa del permiso). */
export async function compartirRuta(t: TokenRuta, es: boolean): Promise<"ok" | "negado" | "sin_gps"> {
  const n = plugin<TLRuta>("TLRuta");
  if (!n) return empezarWeb(t);
  try { return (await n.empezar({ token: t.token, entrega: t.numero, negocio: t.negocio, cadaS: t.cadaS, minM: t.minM, idioma: es ? "es" : "en" })).estado ?? "ok"; }
  catch { return empezarWeb(t); } // una cáscara de antes sin TLRuta: lo que se pueda desde la página
}
/* Dejar de compartir (al marcar «Entregado», o si el servidor ya no tiene la entrega activa). */
export async function dejarDeCompartir(): Promise<void> {
  pararWeb();
  const n = plugin<TLRuta>("TLRuta");
  if (!n) return;
  await n.detener().catch(() => undefined);
}
export async function estadoRuta(): Promise<EstadoRuta> {
  const n = plugin<TLRuta>("TLRuta");
  if (!n) return estadoWeb();
  try { const e = await n.estado(); return { activo: !!e.activo, entrega: e.entrega ?? null, pendientes: e.pendientes ?? 0, ultima: e.ultimaEnviada ?? null, sinSenal: !!e.sinSenal, via: "app" }; }
  catch { return estadoWeb(); } // una cáscara de antes: lo de la web
}
function estadoWeb(): EstadoRuta {
  return { activo: !!web, entrega: web?.tok.numero ?? null, pendientes: web?.cola.length ?? 0, ultima: web?.ultima ?? null, sinSenal: sinRed(), via: web ? "web" : null };
}
/* El permiso de ubicación del sistema para la app (la hoja previa sale antes de que el sistema pregunte). null = en la web (lo dice el navegador). */
export async function permisoRuta(): Promise<"concedido" | "negado" | "preguntar" | null> {
  const n = plugin<TLRuta>("TLRuta");
  if (!n) return null;
  try { return (await n.permiso()).estado; } catch { return null; }
}
