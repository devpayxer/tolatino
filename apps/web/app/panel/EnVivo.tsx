"use client";
/* A-2 · El panel se entera (docs/diseno/plan/a2-el-panel-se-entera.md, reglas 1 y 4 a 8). Escucha /api/panel/vivo (pieza 1: solo partes y cuentas, nunca datos),
   vuelve a leer la pantalla con refrescar() (lo que se está escribiendo y las hojas abiertas viven en el navegador y no se tocan), suena mientras algo espera
   respuesta y enseña la franja. La conexión vive FUERA del componente: cambiar de sección vuelve a montar el panel y ni se reconecta ni se pierde el sonido.
   Se lee con fetch y no con EventSource porque hay que distinguir 404 (apagado) y 403 (ya no entra: para) de una caída (respaldo cada 15 s).
   El sonido se genera aquí, sin archivos (como la Puerta). La vista del equipo no se conecta ni suena: solo refresca. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { mantenerEncendida } from "@/lib/nativo/pantalla";
import { alCambiarRed, refrescar } from "@/lib/nativo/senal";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Cuentas = Record<string, number>;
type Estado = { partes: string[]; esperan: Cuentas; caido: boolean; fin: boolean; pide: boolean; audio: "ok" | "bloqueado" | "no" };
const VACIO: Estado = { partes: [], esperan: {}, caido: false, fin: false, pide: false, audio: "bloqueado" };
const CADA_SONIDO = 5000, RESPALDO = 15_000, MUDA = 45_000, SIN_RESPUESTA = 12_000;
const LLAVE = "tl-panel-sonido"; // por aparato
const suma = (c: Cuentas) => Object.values(c).reduce((a, b) => a + b, 0);
const aLaVista = () => document.visibilityState === "visible";

let ac: AudioContext | null = null;
function tono() {
  if (!ac || ac.state !== "running") return;
  try {
    for (const [i, f] of [880, 1175].entries()) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.18;
      o.frequency.value = f; g.gain.value = 0.12; o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.15);
    }
  } catch { /* sin sonido no pasa nada: la franja sigue */ }
}

type Tienda = { s: Estado; router: { refresh: () => void }; oyentes: Set<(s: Estado) => void>; activar: () => void; apagar: () => void; parar: () => void; adios: ReturnType<typeof setTimeout> | null };
const tiendas = new Map<string, Tienda>();

function crear(negocio: string, router: Tienda["router"]): Tienda {
  let ctl: AbortController | null = null, reintento: ReturnType<typeof setTimeout> | null = null, respaldo: ReturnType<typeof setInterval> | null = null, junta: ReturnType<typeof setTimeout> | null = null;
  let visto = Date.now(), parado = false, suenaAntes = 0, solosAntes = 0, suena = 0, ultimoTono = 0;
  let soltar: (() => void) | null = null, pidiendo: AbortController | null = null, lider = false, pantalla: Promise<void> = Promise.resolve();
  const guardado = () => { try { return localStorage.getItem(LLAVE) === "1"; } catch { return false; } };
  const T: Tienda = { s: { ...VACIO, pide: guardado() }, router, oyentes: new Set(), activar, apagar, parar, adios: null };
  const poner = (p: Partial<Estado>) => { T.s = { ...T.s, ...p }; for (const f of T.oyentes) f(T.s); ajustar(); };

  /* Un aviso o treinta: un solo refresco. Con la pantalla tapada no se pide: al volver se pone al día. */
  const pedir = () => { if (junta || parado) return; junta = setTimeout(() => { junta = null; if (aLaVista()) refrescar(T.router); }, 250); };

  /* ── Sonido: suena UNA pestaña (Web Locks, por negocio), y solo la que puede sonar y está conectada ── */
  const tocar = () => { if (lider && suena > 0 && Date.now() - ultimoTono >= CADA_SONIDO - 100) { ultimoTono = Date.now(); tono(); } };
  function turno(quiere: boolean) {
    if (quiere && !pidiendo && !soltar) {
      if (!navigator.locks) { lider = true; return; }
      const a = pidiendo = new AbortController();
      void navigator.locks.request(`${LLAVE}:${negocio}`, { signal: a.signal }, () => new Promise<void>((libre) => {
        pidiendo = null;
        if (a.signal.aborted) return libre();
        lider = true; soltar = () => { lider = false; soltar = null; libre(); }; tocar();
      })).catch(() => undefined);
    } else if (!quiere) { lider = false; if (soltar) soltar(); if (pidiendo) { pidiendo.abort(); pidiendo = null; } }
  }
  let encendida = false;
  function ajustar(otraVez = false) {
    const activo = !parado && T.s.pide && T.s.audio === "ok";
    turno(activo && !T.s.caido && T.s.partes.length > 0);
    // La pantalla encendida, solo con el sonido activado. El navegador suelta el candado al tapar la pestaña: al volver se suelta y se pide otra vez.
    if (activo !== encendida || (otraVez && activo)) { encendida = activo; pantalla = pantalla.then(async () => { await mantenerEncendida(false); if (activo) await mantenerEncendida(true); }); }
  }
  const estadoAudio = () => poner({ audio: !ac ? "no" : ac.state === "running" ? "ok" : "bloqueado" });
  let ultimoIntento = 0;
  const despertarAudio = () => { if (T.s.pide && ac && ac.state !== "running") { ultimoIntento = Date.now(); void ac.resume().then(estadoAudio).catch(() => undefined); } };
  /* Una llamada, otra app o el propio aparato pueden callar el audio sin que nadie toque la pantalla (iPhone y iPad): mientras algo espera se intenta otra vez cada 5 s, sin tocar nada.
     Si el navegador exige un toque, no pasa nada: la franja sigue diciendo que no suena. */
  const insistir = () => { if (suena > 0 && !T.s.caido && Date.now() - ultimoIntento >= CADA_SONIDO) despertarAudio(); };
  function abrirAudio() {
    try { if (!ac) ac = new AudioContext(); ac.onstatechange = estadoAudio; void ac.resume().then(estadoAudio).catch(() => undefined); } catch { ac = null; }
    estadoAudio();
  }
  function activar() {
    try { localStorage.setItem(LLAVE, "1"); } catch { /* se recuerda solo mientras esté abierto */ }
    T.s = { ...T.s, pide: true }; ultimoTono = 0; abrirAudio();
    if (ac) void ac.resume().then(() => { if (!suena) tono(); }).catch(() => undefined); // que se oiga cómo suena
  }
  function apagar() { try { localStorage.removeItem(LLAVE); } catch { /* igual */ } poner({ pide: false }); }

  /* ── La conexión ── */
  function morir() { parar(); poner({ fin: true }); }
  /* Lo dice y empieza a refrescar cada 15 s, sin tocar la conexión. */
  function avisarCaida() {
    if (!respaldo) respaldo = setInterval(() => { if (aLaVista()) refrescar(T.router); }, RESPALDO + Math.random() * 3000);
    poner({ caido: true });
  }
  function caer(en = RESPALDO) {
    if (parado) return;
    en += Math.random() * 5000; // si se cayó el servidor, no vuelven todos los paneles a la vez
    ctl?.abort(); ctl = null;
    if (reintento) clearTimeout(reintento);
    const otra = () => { if (aLaVista()) void conectar(); else reintento = setTimeout(otra, RESPALDO); };
    reintento = setTimeout(otra, en);
    avisarCaida();
  }
  function llego(ev: string, d: { partes?: string[]; esperan?: Cuentas; calla?: Cuentas; solos?: Cuentas }) {
    if (ev === "apagada") { morir(); return; }
    if (ev === "cerrada") { morir(); refrescar(T.router); return; } // ya no es de su equipo: la pantalla deja de enseñar lo del negocio en el momento
    if (ev !== "listo" && ev !== "cambio") return;
    if (ev === "listo") { if (respaldo) { clearInterval(respaldo); respaldo = null; } solosAntes = 0; }
    const esperan = d.esperan ?? {}, solos = suma(d.solos ?? {});
    suena = Math.max(0, suma(esperan) - suma(d.calla ?? {}));
    const nuevo = suena > suenaAntes, solo = ev === "cambio" && solos > solosAntes;
    suenaAntes = suena; solosAntes = solos;
    if (nuevo) ultimoTono = 0;
    poner({ esperan, caido: false, ...(ev === "listo" ? { partes: d.partes ?? [] } : {}) });
    if (nuevo) tocar(); else if (solo && lider) { ultimoTono = Date.now(); tono(); } // lo aceptado solo, una vez
    pedir();
  }
  async function conectar() {
    if (parado) return;
    if (reintento) { clearTimeout(reintento); reintento = null; }
    ctl?.abort();
    const a = ctl = new AbortController();
    visto = Date.now();
    let listo = false;
    // Una red que ni contesta ni falla dejaba el panel callado para siempre: si a los 12 s no llegó «listo», se dice y empieza el respaldo. La conexión no se corta:
    // en un teléfono lento todavía puede llegar, y «listo» quita el aviso. Si no llega, `vigila` la abre otra vez.
    const tope = setTimeout(() => { if (a === ctl && !listo && !parado) avisarCaida(); }, SIN_RESPUESTA);
    try {
      const r = await fetch(`/api/panel/vivo?negocio=${encodeURIComponent(negocio)}`, { signal: a.signal, cache: "no-store", headers: { accept: "text/event-stream" } });
      if (a !== ctl) return;
      if (r.status === 404 || r.status === 403 || r.status === 401) { morir(); return; }
      if (!r.ok || !r.body) { caer(Math.max(RESPALDO, Number(r.headers.get("retry-after") ?? 0) * 1000)); return; }
      const lector = r.body.getReader(), dec = new TextDecoder();
      let resto = "";
      for (;;) {
        const { value, done } = await lector.read();
        if (a !== ctl) return;
        if (done) break;
        visto = Date.now();
        const trozos = (resto + dec.decode(value, { stream: true })).split("\n\n");
        resto = trozos.pop() ?? "";
        for (const t of trozos) {
          const ev = /^event: (\w+)$/m.exec(t)?.[1], data = /^data: (.*)$/m.exec(t)?.[1];
          if (!ev || !data) continue;
          if (ev === "listo") listo = true;
          llego(ev, JSON.parse(data));
          if (a !== ctl || parado) return;
        }
      }
      // Se acabó su tiempo (10 min): otra vez, sin decir nada. Si no llegó ni «listo», es una caída.
      if (listo) reintento = setTimeout(() => void conectar(), 500); else caer();
    } catch { if (a === ctl && !a.signal.aborted) caer(); } finally { clearTimeout(tope); }
  }
  const vigila = setInterval(() => { if (!parado && ctl && aLaVista() && Date.now() - visto > MUDA) void conectar(); }, 10_000);
  const sonando = setInterval(() => { insistir(); tocar(); }, 1000);
  const volver = () => {
    if (parado || !aLaVista()) return;
    refrescar(T.router);
    if (T.s.caido || Date.now() - visto > 35_000) void conectar(); // tras dormir, la conexión puede estar muerta sin saberlo
    despertarAudio(); ajustar(true);
  };
  const quitarRed = alCambiarRed((red) => { if (red && !parado) void conectar(); });
  document.addEventListener("visibilitychange", volver);
  // En un teléfono el navegador solo deja sonar al LEVANTAR el dedo (pointerup, click); al bajarlo (pointerdown) no cuenta.
  const TOQUES = ["pointerdown", "pointerup", "click", "keydown"] as const;
  for (const t of TOQUES) document.addEventListener(t, despertarAudio, true);
  function parar() {
    if (parado) return;
    parado = true; ctl?.abort(); ctl = null;
    for (const t of [reintento, junta]) if (t) clearTimeout(t);
    for (const t of [respaldo, vigila, sonando]) if (t) clearInterval(t);
    document.removeEventListener("visibilitychange", volver); quitarRed();
    for (const t of TOQUES) document.removeEventListener(t, despertarAudio, true);
    ajustar();
  }
  if (T.s.pide) abrirAudio();
  void conectar();
  return T;
}

function unirse(negocio: string, router: Tienda["router"], oir: (s: Estado) => void): () => void {
  let T = tiendas.get(negocio);
  if (!T) tiendas.set(negocio, (T = crear(negocio, router)));
  if (T.adios) { clearTimeout(T.adios); T.adios = null; }
  T.router = router; T.oyentes.add(oir); oir(T.s);
  return () => {
    T.oyentes.delete(oir);
    if (!T.oyentes.size) T.adios = setTimeout(() => { T.parar(); tiendas.delete(negocio); }, 1500);
  };
}

/* «2 pedidos esperan tu respuesta». Con varias clases a la vez, «cosas». */
const NOMBRES: Record<string, [string, string, string, string]> = {
  pedidos: ["pedido", "pedidos", "order", "orders"], mercado: ["pedido", "pedidos", "order", "orders"], encargos: ["encargo", "encargos", "preorder", "preorders"],
  apartados: ["apartado", "apartados", "hold", "holds"], citas: ["cita", "citas", "appointment", "appointments"], mesas: ["mesa", "mesas", "table request", "table requests"],
  noche: ["reserva", "reservas", "booking", "bookings"], fiestas: ["reserva", "reservas", "booking", "bookings"], privados: ["evento privado", "eventos privados", "private event", "private events"],
  viajes: ["viaje", "viajes", "trip", "trips"], inscripciones: ["inscripción", "inscripciones", "enrollment", "enrollments"], visitas: ["visita", "visitas", "visit", "visits"],
  rentas: ["renta", "rentas", "rental", "rentals"], solicitudes: ["solicitud", "solicitudes", "request", "requests"], envios: ["envío", "envíos", "shipment", "shipments"],
};
function frase(esperan: Cuentas, es: boolean): string {
  const con = Object.entries(esperan).filter(([, n]) => n > 0), n = suma(esperan);
  if (!n) return "";
  const nombres = new Set(con.map(([p]) => (NOMBRES[p] ?? ["cosa", "cosas", "item", "items"]).join("|")));
  const [s, ss, en, ens] = (nombres.size === 1 ? [...nombres][0]! : "cosa|cosas|item|items").split("|") as [string, string, string, string];
  return dosIdiomas(es, n === 1 ? `${n} ${s} espera tu respuesta` : `${n} ${ss} esperan tu respuesta`, n === 1 ? `${n} ${en} is waiting for your reply` : `${n} ${ens} are waiting for your reply`);
}

type Props = { negocio: string; es: boolean; enHoy: boolean; soloVer: boolean; onVer: ((parte: "hoy" | "env") => void) | null };

export function EnVivo(p: Props) {
  return p.soloVer ? <Equipo /> : <Vivo {...p} />;
}

/* La vista del equipo de To'Latino: se refresca cada 15 s con la pantalla a la vista. No abre la conexión y nunca suena. */
function Equipo() {
  const router = useRouter();
  useEffect(() => {
    const leer = () => { if (aLaVista()) refrescar(router); }, t = setInterval(leer, RESPALDO);
    document.addEventListener("visibilitychange", leer);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", leer); };
  }, [router]);
  return null;
}

function Vivo({ negocio, es, enHoy, onVer }: Props) {
  const router = useRouter();
  const [s, setS] = useState<Estado>(() => tiendas.get(negocio)?.s ?? VACIO);
  useEffect(() => unirse(negocio, router, setS), [negocio, router]);
  if (s.fin || (!s.partes.length && !s.caido)) return null; // caído antes de saber qué ve: al menos se dice
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), tienda = () => tiendas.get(negocio);
  const espera = s.caido ? "" : frase(s.esperan, es), soloEnvios = Object.entries(s.esperan).every(([k, n]) => !n || k === "envios");
  const activar = () => tienda()?.activar();
  const sonido: Bloque = s.audio === "no" && s.pide ? { type: "note", tone: "warn", icon: "warning", t: E2("Este navegador no puede sonar: mira la pantalla.", "This browser cannot play sound: keep an eye on the screen.") }
    : !s.pide ? { type: "note", tone: "info", icon: "bell", t: E2("Sonido de avisos apagado en este aparato.", "Alert sound is off on this device."), cta: E2("Activar", "Turn on"), onCta: activar }
    : s.audio !== "ok" ? { type: "note", tone: "warn", icon: "warning", t: E2("El navegador bloqueó el sonido: ahora no suena.", "The browser blocked the sound: it is silent for now."), cta: E2("Activar sonido", "Enable sound"), onCta: activar }
    : { type: "note", tone: "ok", icon: "bell", t: E2("Sonido de avisos activado.", "Alert sound is on."), cta: E2("Apagar", "Turn off"), onCta: () => tienda()?.apagar() };
  // La nota del sonido vive en «Hoy»; en las demás secciones solo estorba, salvo que algo espere respuesta y no vaya a sonar.
  const callado = !s.pide || s.audio !== "ok";
  const bloques: (Bloque | null)[] = [
    espera ? { type: "note", tone: "warn", icon: "clock", t: espera, ...(onVer ? { cta: E2("Ver", "View"), onCta: () => onVer(soloEnvios ? "env" : "hoy") } : {}) } : null,
    s.caido ? { type: "note", tone: "warn", icon: "warning", t: E2("Sin conexión en vivo. El panel se actualiza cada 15 segundos y no suena.", "Live connection lost. The dashboard updates every 15 seconds and stays silent.") } : null,
    s.partes.length && (enHoy || (espera && callado)) ? sonido : null,
  ];
  return (
    <div data-franja style={bloques.some(Boolean) ? { minWidth: 0, display: "flex", flexDirection: "column", gap: 8 } : { display: "contents" }}>
      {/* El lector de pantalla oye la frase cuando cambia, no con cada sonido. */}
      <span role="status" aria-live="polite" className="sr-only">{espera}</span>
      <PanelBloques bloques={bloques} />
    </div>);
}
