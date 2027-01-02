"use client";
/* 9w-11 · Mandao (diseño R-002: Mandao-App.dc.html, teléfono y computadora): inicio, asistente de 5 pasos y seguimiento. Compuesto con las piezas del
   sistema (Icon, Button, Chip, Tag, OrderTracker). La pantalla NUNCA calcula el precio ni el total: enseña la cotización que dice el servidor
   (guardián mandaoPrecioDelServidor); El Compa solo prellena el asistente (guardián compaSoloPrellena): quien paga es la persona, en el último paso.
   Una pieza del tablero sin equivalente en el sistema (el mapa dibujado del seguimiento, el chat con el repartidor) no se inventa: queda en LAUNCH. */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { abrirTelefono, refrescar, sinRed } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { DireccionCampo, type ValorDir } from "@/app/_dir/DireccionCampo";
import { GenteHoja } from "./GenteHoja";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { prellenarMandao } from "@/lib/mandao-compa";
import { useLlave } from "../llave/useLlave"; // Seguridad · S-65
import { usd } from "@/lib/dinero-comun";
import { MetodoPago, tarjetaL, type Tarjeta } from "../pago/MetodoPago";
import { useVerificacion } from "../pago/Verificacion";
import * as ACC from "./acciones";
import type { Bi, Cot, Entrada, FilaMandao, Fase, Gente, Inicio, Seguimiento, Tipo } from "./tipos";

/* QA4 · Sin conexión (o un fallo del servidor) una acción del servidor LANZA: sin atrapar, la pantalla entera caía en «Application error» y se perdía lo escrito.
   Cada acción pasa por `sin`: si lanza, devuelve el «no» de siempre ({ ok: false, msg }) con palabras claras, y la pantalla lo dice donde ya dice los demás. Pedir
   sigue siendo seguro: al volver a tocar sale la MISMA clave (el mismo Mandao, nunca dos cobros). */
const SIN_RED = { ok: false as const, msg: { es: "No hay conexión. Revisa tu internet y vuelve a intentarlo.", en: "No connection. Check your internet and try again." } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FALLO = { ok: false as const, msg: { es: "No se pudo. Prueba de nuevo.", en: "That didn't work. Try again." } };
// Solo un fallo de red de verdad (sin conexión) dice «No hay conexión»; un error del servidor dice «No se pudo». La clave de pedir no cambia en ninguno de los dos.
const sin = <A extends any[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => { try { return await f(...a); } catch { return (sinRed() ? SIN_RED : FALLO) as unknown as R; } };
const mAgregarGente = sin(ACC.mAgregarGente), mEditarGente = sin(ACC.mEditarGente), mQuitarGente = sin(ACC.mQuitarGente), mCalificar = sin(ACC.mCalificar), mCancelar = sin(ACC.mCancelar), mCompartir = sin(ACC.mCompartir), mCotizar = sin(ACC.mCotizar), mLlamar = sin(ACC.mLlamar), mPedir = sin(ACC.mPedir), mProgramar = sin(ACC.mProgramar),
  mQuitarSemana = sin(ACC.mQuitarSemana), mReenviar = sin(ACC.mReenviar), mReintentar = sin(ACC.mReintentar), mRepetir = sin(ACC.mRepetir), mRepetirSemana = sin(ACC.mRepetirSemana), mRevocarLink = sin(ACC.mRevocarLink);

type N = "Icon" | "Button" | "Chip" | "Tag" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, Tag, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const MONO = "'JetBrains Mono',monospace", SORA = "Sora,sans-serif";
const LINE = "1px solid var(--tl-line)";
const K: CSSProperties = { font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-text-3)" };
const card = (on = false): CSSProperties => ({ background: "var(--tl-white)", borderRadius: 18, border: on ? "1.5px solid var(--tl-ink)" : "1px solid var(--tl-line-strong)", textAlign: "left", cursor: "pointer", color: "var(--tl-ink)", font: "inherit", width: "100%", minHeight: 44 });
const input: CSSProperties = { height: 46, minHeight: 44, borderRadius: 13, border: "1px solid var(--tl-line-strong)", padding: "0 14px", font: "600 14px Manrope,sans-serif", width: "100%", boxSizing: "border-box", color: "var(--tl-ink)", background: "var(--tl-white)" };
const TIPS = [0, 200, 300, 500];
const DIAS = 4, VENTANAS = [10, 12, 14, 16];
const TIPOS: { k: Tipo; icon: string; bg: string }[] = [{ k: "send", icon: "share", bg: "var(--tl-ink)" }, { k: "fetch", icon: "home", bg: "var(--tl-action)" }, { k: "between", icon: "users", bg: "var(--tl-open)" }];
const CATS = (E2: (a: string, b: string) => string): [string, string, string][] => [["comida", E2("Comida casera", "Home cooking"), "restaurant"], ["llaves", E2("Llaves", "Keys"), "key"], ["documentos", E2("Documentos", "Documents"), "folder"], ["ropa", E2("Ropa", "Clothes"), "bag"], ["regalo", E2("Regalo", "Gift"), "party"], ["otro", E2("Otro", "Other"), "more"]];
const REGLA_ICON: Record<string, string> = { efectivo: "dollar", armas: "warning", drogas: "ban", medicinas: "medical", alcohol: "drink", animales: "heart", peso: "scale" };

type W = {
  paso: 0 | 1 | 2 | 3 | 4; tipo: Tipo; para: string | null; nuevoOn: boolean; nuevo: { nombre: string; telefono: string } | null; de: string | null; direccion: Entrada["direccion"]; dirVal: ValorDir;
  categoria: string; que: string; tamano: Entrada["tamano"]; fotoId: string | null; acepto: boolean; cuando: Entrada["cuando"]; dia: string; hora: number; vuelta: boolean; semana: boolean; propinaCents: number; pm: string | null; nota: string;
};
const dirVacia: ValorDir = { calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null };
const w0 = (tipo: Tipo | null, para: string | null): W => ({ paso: tipo ? 1 : 0, tipo: tipo ?? "send", para, nuevoOn: false, nuevo: null, de: null, direccion: "guardada", dirVal: dirVacia, categoria: "", que: "", tamano: "bag",
  fotoId: null, acepto: false, cuando: "asap", dia: "", hora: 12, vuelta: false, semana: false, propinaCents: 300, pm: null, nota: "" });
const fmtDia = (d: Date, es: boolean, i: number, tz: string) => i === 0 ? (es ? "Hoy" : "Today") : i === 1 ? (es ? "Mañana" : "Tomorrow") : new Intl.DateTimeFormat(es ? "es-US" : "en-US", { weekday: "short", day: "numeric", timeZone: tz }).format(d);
const diaLargo = (iso: string, es: boolean) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)) : "");
/* «Hoy», «Mañana» y la hora de ahora son de la ciudad del viaje (`tz`, del servidor), nunca del teléfono. */
const isoEn = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
const horaEn = (tz: string) => Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).format(new Date())) % 24;
// Revisión de 9w-12j1 · `min`: el largo de la ventana (2 horas; «Programarlo» lo trae del servidor con su tope de Configuración).
const ventana = (h: number, min = 120) => { const f = h * 60 + min, fh = Math.floor(f / 60), fm = f % 60; return `${h % 12 || 12}${h < 12 ? " AM" : ""}–${fh % 12 || 12}${fm ? `:${String(fm).padStart(2, "0")}` : ""} ${fh < 12 ? "AM" : "PM"}`; };
const ini = (n: string) => n.split(/\s+/).map((x) => x[0] ?? "").join("").slice(0, 2).toUpperCase();

function Titulo({ t, s, atras, es }: { t: string; s: string; atras?: () => void; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      {atras ? <button type="button" aria-label={E2("Atrás", "Back")} onClick={atras} style={{ width: 44, height: 44, borderRadius: 12, border: 0, background: "var(--tl-fill)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="chevronLeft" size={17} stroke-width={2.2} /></button> : null}
      <div style={{ flex: 1, minWidth: 0 }}><h1 style={{ margin: 0, font: `800 22px/1.1 ${SORA}`, letterSpacing: "-.035em" }}>{t}</h1><div style={{ marginTop: 3, ...K, fontSize: 9, color: "var(--tl-text-3)" }}>{s}</div></div>
    </div>
  );
}

/* ───────── Piezas (fuera de Mandao: definidas dentro, React las vuelve a montar en cada render y se pierde el foco; guardián sinComponenteAnidado) ───────── */
const Nota = ({ children, tono = "info" }: { children: ReactNode; tono?: "info" | "danger" | "ok" }) => (
  <div role={tono === "danger" ? "alert" : "status"} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "12px 14px", borderRadius: 14, background: tono === "danger" ? "var(--tl-danger-tint)" : tono === "ok" ? "var(--tl-signal-tint)" : "var(--tl-fill)", color: tono === "danger" ? "var(--tl-danger)" : "var(--tl-ink)", font: "600 12.5px/1.45 Manrope,sans-serif" }}>
    <Icon name={tono === "danger" ? "warning" : "shield"} size={16} /><span>{children}</span></div>
);
const Opcion = ({ on, icon, t, s, click }: { on: boolean; icon: string; t: string; s?: string; click: () => void }) => (
  <button type="button" aria-pressed={on} onClick={click} style={{ ...card(on), padding: "13px 14px", display: "flex", gap: 12, alignItems: "center" }}>
    <Icon name={icon} size={18} /><span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif" }}>{t}</span>{s ? <span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{s}</span> : null}</span>
    <span aria-hidden style={{ width: 20, height: 20, borderRadius: 99, flex: "none", border: on ? "6px solid var(--tl-ink)" : "1.5px solid var(--tl-line-strong)" }} /></button>
);
const Interruptor = ({ t, s, on, click }: { t: string; s: string; on: boolean; click: () => void }) => (
  // QA4 · Toda la fila enciende o apaga (antes solo el interruptor de 52 px: tocar el texto no hacía nada y parecía roto).
  <div role="presentation" onClick={click} style={{ ...card(), cursor: "pointer", padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
    <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif" }}>{t}</span><span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{s}</span></span>
    <button type="button" role="switch" aria-checked={on} aria-label={t} onClick={(e) => { e.stopPropagation(); click(); }} style={{ width: 52, height: 44, border: 0, background: "transparent", padding: 0, cursor: "pointer", flex: "none", display: "grid", placeItems: "center" }}>
      <span style={{ width: 42, height: 24, borderRadius: 99, background: on ? "var(--tl-open)" : "var(--tl-line-strong)", position: "relative", display: "block" }}><span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: 99, background: "var(--tl-white)", transition: "left .2s" }} /></span></button></div>
);
const PersonaFila = ({ g, on, click, off, sub }: { g: Gente; on: boolean; click: () => void; off?: boolean; sub: string }) => (
  <button type="button" aria-pressed={on} disabled={off} onClick={click} style={{ ...card(on), padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", opacity: off ? 0.5 : 1, cursor: off ? "default" : "pointer" }}>
    <span style={{ width: 40, height: 40, borderRadius: 13, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", flex: "none", font: `800 12px ${SORA}` }}>{ini(g.apodo || g.nombre)}</span>
    <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif" }}>{g.apodo || g.nombre}{g.apodo && g.apodo !== g.nombre.split(" ")[0] ? ` · ${g.nombre}` : ""}</span><span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: off ? "var(--tl-danger)" : "var(--tl-text-3)" }}>{sub}</span></span>
    <span aria-hidden style={{ width: 20, height: 20, borderRadius: 99, flex: "none", border: on ? "6px solid var(--tl-ink)" : "1.5px solid var(--tl-line-strong)" }} /></button>
);

export function Mandao({ es, inicio, seguir, noExiste }: { es: boolean; nombre: string; inicio: Inicio; seguir: Seguimiento | null; noExiste: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ancho = useAncho(), desk = ancho >= 900, [pend, start] = useTransition();
  const [w, setW] = useState<W | null>(null), [hojaPago, setHojaPago] = useState(false), [tarjetas, setTarjetas] = useState<Tarjeta[]>(inicio.pago?.tarjetas ?? []), [aviso, setAviso] = useState(""), [reglas, setReglas] = useState(false), [compa, setCompa] = useState("");
  const [cot, setCot] = useState<Cot | null>(null), [cotizando, setCotizando] = useState(false), [subiendo, setSubiendo] = useState(false), [errPedido, setErrPedido] = useState("");
  const llave = useLlave("mandao", "nuevo", es, true), clave = llave.clave; // Seguridad · S-65
  const fotoRef = useRef<HTMLInputElement>(null);
  const [gente, setGente] = useState<Gente[]>(inicio.gente), [hoja, setHoja] = useState<null | "nueva" | string>(null), [editando, setEditando] = useState(false);
  useEffect(() => setGente(inicio.gente), [inicio.gente]);
  const dire = inicio.miDireccion;
  const toast = (t: string) => { setAviso(t); window.setTimeout(() => setAviso(""), 3200); };
  const al = useCallback((a: Partial<W>) => setW((x) => (x ? { ...x, ...a } : x)), []);
  // Calificar (seguimiento): aquí y no en la vista, para que el aviso que devuelve calificarMandao (la propina no se cobró) sobreviva al toast y al
  // refrescar(router); se limpia al cambiar de Mandao.
  const [est, setEst] = useState(0), [prop, setProp] = useState(0), [conf, setConf] = useState(false), [avisoProp, setAvisoProp] = useState<string | null>(null);
  // 9w-12o1 (B8) · El PIN del último «Llamar» (lo da el servidor): junto al botón, por si To'Latino lo pide al marcar.
  const [pinLl, setPinLl] = useState<{ tramo: string; pin: string } | null>(null);
  // 9w-12i2 · «Nadie lo tomó» (la hoja de «Programarlo»: día y hora, como en el paso 4), «Quitar el link» (su confirmación) y el último «no» del dinero.
  const [prog, setProg] = useState<{ dia: string; hora: number } | null>(null), [quitar, setQuitar] = useState(false), [errOtra, setErrOtra] = useState<string | null>(null);
  const V = useVerificacion(es, inicio.pago?.modo, inicio.pago?.pk);
  const numSeg = seguir?.numero ?? null;
  useEffect(() => { setEst(0); setProp(0); setConf(false); setAvisoProp(null); setProg(null); setQuitar(false); setErrOtra(null); }, [numSeg]);

  // El seguimiento se pone al día solo (el servidor es quien sabe): una vez cada 3 s mientras la persona lo mira y el viaje sigue.
  const vivo = !!seguir && !["entregado", "devuelto", "cancelado"].includes(seguir.fase);
  useEffect(() => {
    if (!vivo) return;
    const i = setInterval(() => { if (document.visibilityState === "visible") refrescar(router); }, 3000);
    return () => clearInterval(i);
  }, [vivo, router]);

  /* ───────── El Compa: solo prepara ───────── */
  const preguntarCompa = (t: string) => {
    const b = prellenarMandao(t, gente.map((g) => ({ id: g.id, nombre: g.nombre, apodo: g.apodo })));
    if (!b) { toast(E2("Cuéntame qué quieres mandar y a quién.", "Tell me what you want to send and to whom.")); return; }
    const x = w0(b.tipo, b.gente);
    if (b.gente) x.direccion = gente.find((g) => g.id === b.gente)?.conDireccion ? "guardada" : "laPone";
    x.paso = b.paso; x.vuelta = b.vuelta;
    if (b.categoria) { x.categoria = b.categoria; x.que = b.que || CATS(E2).find((c) => c[0] === b.categoria)?.[1] || ""; }
    void llave.lista(); setCot(null); setW(x); setCompa("");
    toast(b.gente ? E2("El Compa lo preparó. Revísalo y paga tú.", "El Compa got it ready. Review it and pay yourself.") : E2("¿Para quién es?", "Who is it for?"));
  };

  /* ───────── La cotización (del servidor) ───────── */
  const lista = inicio.lista;
  const entrada = useCallback((x: W, c: Cot | null): Entrada => ({ tipo: x.tipo, para: x.para ?? "", de: x.de, direccion: x.direccion,
    otra: x.dirVal.calle && (x.dirVal.pin ?? x.dirVal.origen) ? { calle: x.dirVal.calle, apto: "", zip: x.dirVal.zip, notas: "", lat: (x.dirVal.pin ?? x.dirVal.origen)![0], lng: (x.dirVal.pin ?? x.dirVal.origen)![1] } : null,
    categoria: x.categoria, que: x.que, tamano: x.tamano, fotoId: x.fotoId, acepto: x.acepto, lista: lista?.id ?? "", cuando: x.cuando, dia: x.dia, hora: x.hora, vuelta: x.vuelta, semana: x.semana, propinaCents: x.propinaCents, clave: clave.current,
    pm: x.pm ?? "", cotizaciones: c && c.ok ? c.cotizaciones : [], totalVistoCents: c && c.ok ? c.totalVistoCents : 0, topeVistoCents: c && c.ok && c.tope ? c.tope.cents : null, sinSmsVisto: c && c.ok && c.sinSms ? c.sinSms.es : null, nota: x.nota }), [lista]);
  const clavesCot = w ? JSON.stringify([w.tipo, w.para, w.de, w.direccion, w.dirVal.calle, w.dirVal.pin, w.dirVal.origen, w.vuelta, w.propinaCents, w.paso >= 1]) : "";
  useEffect(() => {
    if (!w || w.paso < 1 || !w.para || (w.tipo === "between" && !w.de)) { setCot(null); return; }
    if (w.direccion === "otra" && !(w.dirVal.calle && (w.dirVal.pin ?? w.dirVal.origen))) { setCot(null); return; }
    let vivoCot = true; setCotizando(true);
    const t = window.setTimeout(() => {
      void mCotizar(entrada(w, null)).then((c) => { if (vivoCot) setCot(c); }).catch(() => { if (vivoCot) setCot({ ok: false, msg: { es: "No pudimos calcular el viaje. Intenta otra vez.", en: "We couldn't work out the trip. Try again." } }); }).finally(() => { if (vivoCot) setCotizando(false); });
    }, 200);
    return () => { vivoCot = false; window.clearTimeout(t); };
  }, [clavesCot]); // eslint-disable-line react-hooks/exhaustive-deps
  const lejos = !!cot && !cot.ok && !!cot.lejos;

  /* ───────── Pedir ───────── */
  const pedir = () => {
    if (!w || !lista || !cot || !cot.ok) return;
    setErrPedido("");
    start(async () => {
      const sinLlave = await llave.lista(); if (sinLlave) { setErrPedido(llave.dice(sinLlave)); return; }
      const r = await mPedir(entrada(w, cot));
      // 9w-12j1 · El banco pide verificar: la hoja del banco y, confirmada, se vuelve a pedir con la MISMA clave (el mismo Mandao; nunca dos cobros).
      if (V.pide(r, pedir)) return;
      if (!(await llave.contesto(r, r.ok ? `/mandao?n=${encodeURIComponent(r.numero)}` : null))) return;
      if (r.ok) { setW(null); setCot(null); if (r.linkNo) toast(es ? r.linkNo.es : r.linkNo.en); router.push(`/mandao?n=${encodeURIComponent(r.numero)}`); return; }
      setErrPedido(es ? r.msg.es : r.msg.en);
      if (r.precioCambio) setCot(r.precioCambio);
    });
  };
  // Un contacto nuevo se agrega a «tu gente» al seguir (el servidor guarda su teléfono cifrado y nunca lo devuelve).
  const agregarNuevo = () => {
    if (!w?.nuevo) return;
    start(async () => {
      const r = await mAgregarGente(w.nuevo!.nombre, "", w.nuevo!.telefono);
      if (!r.ok) { toast(es ? r.msg.es : r.msg.en); return; }
      setGente((L) => (L.some((g) => g.id === r.id) ? L : [...L, { id: r.id, nombre: w.nuevo!.nombre.trim(), apodo: w.nuevo!.nombre.trim().split(" ")[0] ?? "", comoLeDices: "", tel: "", calle: null, conDireccion: false, lejos: false, dir: null }]));
      setW((x) => (x ? { ...x, para: r.id, nuevoOn: false, nuevo: null, paso: 2 } : x)); refrescar(router);
    });
  };
  const elegirFoto = async (f: File | undefined) => {
    if (!f) return; setSubiendo(true);
    const fd = new FormData(); fd.append("foto", f);
    const r = await fetch("/api/mandao/foto", { method: "POST", body: fd }).then((x) => x.json() as Promise<{ ok: boolean; id?: string; mensaje?: { es: string; en: string } }>).catch(() => null); setSubiendo(false);
    if (r?.ok && r.id) al({ fotoId: r.id }); else toast(es ? (r?.mensaje?.es ?? "La foto no se pudo subir. Tómala otra vez.") : (r?.mensaje?.en ?? "The photo couldn't be uploaded. Take it again."));
  };

  const subG = (g: Gente) => (g.conDireccion ? (g.calle ?? "") : E2("Pone su dirección en el link", "Adds their address in the link")) + (g.lejos ? E2(" · muy lejos", " · too far") : "");

  /* ───────── La lista «Tus Mandaos» ───────── */
  const FASE: Record<Fase, [string, string]> = { esperando: [E2("Esperando que confirme", "Waiting for them to confirm"), "action"], programado: [E2("Programado", "Scheduled"), "action"], buscando: [E2("Buscando repartidor", "Finding a driver"), "action"], recogiendo: [E2("Recogiendo", "Picking up"), "action"],
    en_camino: [E2("En camino", "On the way"), "action"], volviendo: [E2("Va de vuelta", "On the way back"), "action"], sin_repartidor: [E2("Nadie lo tomó", "No driver took it"), "danger"],
    entregado: [E2("Entregado", "Delivered"), "signal"], devuelto: [E2("Devuelto", "Returned"), "danger"], cancelado: [E2("Cancelado", "Cancelled"), "danger"] };
  const fila = (f: FilaMandao) => (
    <button key={f.numero} type="button" onClick={() => router.push(`/mandao?n=${encodeURIComponent(f.numero)}`)} style={{ ...card(), padding: "13px 14px", display: "flex", gap: 12, alignItems: "center" }}>
      <span style={{ width: 40, height: 40, borderRadius: 13, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", flex: "none", font: `800 12px ${SORA}` }}>{ini(f.para ?? f.que)}</span>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif", overflowWrap: "anywhere" }}>{f.que}{f.para ? ` · ${f.para}` : ""}</span>
        <span style={{ display: "block", marginTop: 3, font: "600 11.5px Manrope,sans-serif", color: FASE[f.fase][1] === "signal" ? "var(--tl-open-text)" : FASE[f.fase][1] === "danger" ? "var(--tl-danger)" : "var(--tl-action)" }}>{FASE[f.fase][0]}</span></span>
      {f.cobro.k === "monto" ? <span style={{ font: `800 13px ${MONO}`, flex: "none" }}>{es ? f.cobro.es : f.cobro.en}</span> : <span data-sin-cobro={f.cobro.k} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-text-3)", flex: "none" }}>{es ? f.cobro.es : f.cobro.en}</span>}</button>
  );
  const listas = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }} data-seccion="tus-mandaos">
      <div style={K}>{E2("TUS MANDAOS", "YOUR MANDAOS")}</div>
      {inicio.enCurso.length ? <><div style={{ ...K, color: "var(--tl-ink)" }}>{E2("EN CURSO", "IN PROGRESS")}</div>{inicio.enCurso.map(fila)}</> : <div style={{ font: "600 13px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Nada en curso. Lo que pidas aparece aquí.", "Nothing in progress. What you order shows up here.")}</div>}
      {inicio.semanas.length ? <><div style={K}>{E2("CADA SEMANA", "EVERY WEEK")}</div>{inicio.semanas.map((s) => (
        <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 16, background: "var(--tl-white)", border: LINE, minHeight: 44 }}>
          <span aria-hidden style={{ width: 34, height: 34, borderRadius: 11, background: "var(--tl-open)", display: "grid", placeItems: "center", flex: "none", color: "var(--tl-white)", font: `800 13px ${SORA}` }}>↻</span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 13.5px Manrope,sans-serif", overflowWrap: "anywhere" }}>{s.que}</span><span style={{ display: "block", marginTop: 2, font: "600 11.5px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{es ? s.cuando.es : s.cuando.en}</span></span>
          <button type="button" onClick={() => start(async () => { const r = await mQuitarSemana(s.id); toast(r.ok ? E2("Ya no se repite", "It no longer repeats") : es ? r.msg.es : r.msg.en); refrescar(router); })} style={{ minWidth: 44, minHeight: 44, border: 0, background: "transparent", font: "700 12px Manrope,sans-serif", color: "var(--tl-danger)", cursor: "pointer" }}>{E2("Quitar", "Remove")}</button></div>))}</> : null}
      {inicio.anteriores.length ? <><div style={K}>{E2("ANTERIORES", "PREVIOUS")}</div>{inicio.anteriores.map(fila)}</> : null}
      {inicio.siguiente ? <button type="button" onClick={() => router.push(`/mandao?antes=${encodeURIComponent(inicio.siguiente!)}`)} style={{ ...card(), padding: 12, textAlign: "center", font: "700 13px Manrope,sans-serif" }}>{E2("Ver más", "See more")}</button> : null}
    </div>
  );

  /* ───────── Inicio ───────── */
  const iniciar = (t: Tipo | null, g: string | null) => { void llave.lista(); setCot(null); setErrPedido(""); setW(w0(t, g)); };
  const home = () => inicio.pronto ? (
    // 9dd-5 · Mandao es de la segunda etapa del reparto: con la etapa 1 solo se dice que llega pronto (el servidor ni lee tu gente ni tus Mandaos).
    <Nota>{E2("Mandao llega pronto. Todavía no está disponible.", "Mandao is coming soon. It is not available yet.")}</Nota>
  ) : (
    <>
      <div style={{ padding: 16, borderRadius: 22, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}><span aria-hidden style={{ width: 30, height: 30, borderRadius: 10, background: "var(--tl-brand)", display: "grid", placeItems: "center", font: `800 11px ${SORA}` }}>C</span><span style={{ font: `800 15px ${SORA}`, letterSpacing: "-.02em" }}>{E2("Dile al Compa", "Tell El Compa")}</span></div>
        <form onSubmit={(e) => { e.preventDefault(); preguntarCompa(compa); }} style={{ display: "flex", gap: 8 }}>
          <input value={compa} onChange={(e) => setCompa(e.target.value)} aria-label={E2("Dile al Compa", "Tell El Compa")} placeholder={E2("Mándale el sancocho a abuela y que traigan el táper", "Send grandma the sancocho and have the container brought back")} style={{ flex: 1, minWidth: 0, height: 46, borderRadius: 13, border: 0, padding: "0 14px", font: "600 14px Manrope,sans-serif", color: "var(--tl-white)", background: "rgba(255,255,255,.1)" }} />
          <button type="submit" aria-label={E2("Preparar", "Prepare")} style={{ width: 46, height: 46, borderRadius: 13, border: 0, background: "var(--tl-white)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="right" size={18} color="var(--tl-ink)" stroke-width={2.2} /></button></form>
        <div style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(255,255,255,.7)" }}>{E2("El Compa solo lo prepara: tú revisas y pagas.", "El Compa only gets it ready: you review and pay.")}</div>
      </div>
      {noExiste ? <Nota tono="danger">{E2("No encontramos ese Mandao. Puede que ya no esté o que no sea tuyo.", "We couldn't find that Mandao. It may be gone, or it isn't yours.")}</Nota> : null}
      {!inicio.encendido ? <Nota>{E2(`Mandao todavía no está disponible en ${inicio.ciudad}.`, `Mandao isn't available in ${inicio.ciudad} yet.`)}</Nota> : null}
      {TIPOS.map((t) => { const L = { send: [E2("Mandar algo", "Send something"), E2("Comida, llaves, papeles… a quien quieras", "Food, keys, papers… to anyone you like")], fetch: [E2("Que me traigan algo", "Have something brought to me"), E2("De casa de alguien a la tuya", "From someone's home to yours")], between: [E2("De una persona a otra", "From one person to another"), E2("Ej. de casa de Mami a la de Tía Rosa", "E.g. from Mom's home to Aunt Rosa's")] }[t.k];
        return (
          <button key={t.k} type="button" disabled={!inicio.encendido} onClick={() => iniciar(t.k, null)} style={{ ...card(), padding: "15px 16px", display: "flex", gap: 14, alignItems: "center", opacity: inicio.encendido ? 1 : 0.5 }}>
            <span style={{ width: 46, height: 46, borderRadius: 15, background: t.bg, display: "grid", placeItems: "center", flex: "none" }}><Icon name={t.icon} size={21} color="var(--tl-white)" /></span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: `800 16px/1.25 ${SORA}`, letterSpacing: "-.02em" }}>{L[0]}</span><span style={{ display: "block", marginTop: 3, font: "600 12.5px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{L[1]}</span></span>
            <Icon name="chevronRight" size={16} color="var(--tl-text-3)" /></button>); })}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><div style={K}>{E2("TU GENTE", "YOUR PEOPLE")}</div>
        {gente.length ? <button type="button" onClick={() => setEditando((x) => !x)} aria-pressed={editando} style={{ minHeight: 44, minWidth: 44, border: 0, background: "transparent", font: "700 13px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer", marginLeft: "auto" }}>{editando ? E2("Listo", "Done") : E2("Editar", "Edit")}</button> : null}
        <button type="button" onClick={() => setHoja("nueva")} style={{ minHeight: 44, minWidth: 44, border: 0, background: "transparent", font: "700 13px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer", marginLeft: gente.length ? 0 : "auto" }}>{E2("Agregar", "Add")}</button></div>
      {gente.length ? <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>{gente.map((g) => (
        <button key={g.id} type="button" disabled={!editando && !inicio.encendido} onClick={() => (editando ? setHoja(g.id) : iniciar("send", g.id))} aria-label={editando ? E2(`Editar a ${g.apodo || g.nombre}`, `Edit ${g.apodo || g.nombre}`) : E2(`Mandarle algo a ${g.apodo || g.nombre}`, `Send ${g.apodo || g.nombre} something`)} style={{ flex: "none", width: 78, minHeight: 44, border: 0, background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, color: "var(--tl-ink)" }}>
          <span style={{ width: 52, height: 52, borderRadius: 18, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", font: `800 14px ${SORA}` }}>{ini(g.apodo || g.nombre)}</span>
          <span style={{ font: "700 12px Manrope,sans-serif", maxWidth: 76, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.apodo || g.nombre.split(" ")[0]}</span></button>))}</div>
        : <div style={{ font: "600 13px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Agrega a tu mamá, a tu abuela, a quien más mandas cosas.", "Add your mom, your grandma, whoever you send things to most.")}</div>}
      {!desk ? listas() : null}
    </>
  );

  /* ───────── Asistente ───────── */
  const titulos = [E2("¿Qué quieres hacer?", "What do you want to do?"), w?.tipo === "send" ? E2("¿Para quién?", "Who is it for?") : w?.tipo === "fetch" ? E2("¿De quién?", "From whom?") : E2("¿De quién para quién?", "From whom to whom?"), E2("¿Qué es?", "What is it?"), E2("¿Cuándo?", "When?"), E2("Revisa y paga", "Review and pay")];
  const otro = w ? gente.find((g) => g.id === w.para) : undefined;
  const f = w?.nuevoOn && w.nuevo ? (w.nuevo.nombre.trim().split(" ")[0] || E2("la persona", "the person")) : (otro?.apodo || otro?.nombre.split(" ")[0] || E2("la persona", "the person"));
  const necesitaFoto = w?.tipo === "send";
  const dirOk = !!w && (w.direccion === "laPone" || (w.direccion === "guardada" && !!otro?.conDireccion) || (w.direccion === "otra" && !!w.dirVal.calle && !!(w.dirVal.pin ?? w.dirVal.origen)));
  const nuevoOk = !!w?.nuevoOn && !!w.nuevo && w.nuevo.nombre.trim().length >= 2 && w.nuevo.telefono.replace(/\D/g, "").length >= 10;
  const quienOk = !!w && (w.tipo === "between" ? !!(w.de && w.para && w.de !== w.para && gente.find((g) => g.id === w.de)?.conDireccion) : nuevoOk || (!!w.para && dirOk));
  const sinSms = cot && cot.ok && cot.sinSms ? <div role="alert" data-sin-sms><Nota tono="danger">{es ? cot.sinSms.es : cot.sinSms.en}</Nota></div> : null;
  const quienCompleto = quienOk && !lejos && (w?.tipo === "between" || !!dire) && (nuevoOk || !cot || cot.ok);
  const listo = w ? [true, quienCompleto, w.que.trim().length >= 2 && !!w.categoria && w.acepto && (!necesitaFoto || !!w.fotoId), w.cuando !== "later" || (!!w.dia && !!w.hora), !!cot && cot.ok && !cotizando && !!w.pm] : [];
  // Con «Seguir» o «Pedir» apagado, la barra dice lo primero que falta en ese paso.
  const faltaPaso = !w || listo[w.paso] ? "" : w.paso === 1
    ? (w.tipo === "between" && !quienOk ? E2("elige quién manda y quién recibe", "pick who sends and who receives") : w.tipo !== "between" && w.nuevoOn && !nuevoOk ? E2("el nombre y el teléfono (10 números)", "the name and phone (10 digits)")
      : w.tipo !== "between" && !w.nuevoOn && !w.para ? E2("elige a la persona", "pick the person") : w.tipo !== "between" && !w.nuevoOn && !dirOk ? E2("la dirección", "the address")
      : lejos ? E2("una dirección que esté cerca", "an address that is close enough") : cot && !cot.ok ? E2("el precio del viaje", "the trip price") : E2("tu dirección guardada", "your saved address"))
    : w.paso === 2 ? (w.que.trim().length < 2 ? E2("escribe qué es", "write what it is") : !w.categoria ? E2("elige la categoría", "pick the category") : necesitaFoto && !w.fotoId ? E2("la foto de lo que mandas", "a photo of what you are sending") : E2("acepta las reglas de lo que no se manda", "accept the rules about what cannot be sent"))
    : w.paso === 3 ? E2("el día y la hora", "the day and time")
    : cotizando ? E2("el precio: se está calculando", "the price: working it out") : !cot || !cot.ok ? E2("el precio del viaje", "the trip price") : E2("la tarjeta", "the card");
  const cuandoTxt = !w ? "" : w.cuando === "asap" ? E2("Ahora", "Now") : w.cuando === "counterpart" ? E2(`${f} escoge la hora`, `${f} picks the time`) : `${diaLargo(w.dia, es)} · ${ventana(w.hora)}`;
  const asistente = () => {
    if (!w) return null;
    const dias = Array.from({ length: DIAS }, (_, i) => { const d = new Date(Date.now() + i * 86400000); return { i, iso: isoEn(d, inicio.tz), l: fmtDia(d, es, i, inicio.tz) }; });
    const hoyIso = dias[0]!.iso, ahora = horaEn(inicio.tz);
    // QA4 · Solo ventanas que todavía no pasaron: hoy, las de después de ahora; si hoy ya no queda ninguna, «Programar» empieza mañana (antes proponía «hoy 12–2 PM» ya pasada).
    const validas = (iso: string) => VENTANAS.filter((h) => iso !== hoyIso || h > ahora);
    const gentePara = gente.filter((g) => g.id !== (w.tipo === "between" ? w.de : null));
    return (
      <>
        <h2 style={{ margin: 0, font: `800 20px ${SORA}`, letterSpacing: "-.03em" }}>{titulos[w.paso]}</h2>
        {w.paso === 0 ? TIPOS.map((t) => (
          <button key={t.k} type="button" onClick={() => al({ tipo: t.k, paso: 1 })} style={{ ...card(w.tipo === t.k), padding: "15px 16px", display: "flex", gap: 14, alignItems: "center" }}>
            <span style={{ width: 46, height: 46, borderRadius: 15, background: t.bg, display: "grid", placeItems: "center", flex: "none" }}><Icon name={t.icon} size={21} color="var(--tl-white)" /></span>
            <span style={{ flex: 1 }}><span style={{ display: "block", font: `800 16px ${SORA}` }}>{{ send: E2("Mandar algo", "Send something"), fetch: E2("Que me traigan algo", "Have something brought to me"), between: E2("De una persona a otra", "From one person to another") }[t.k]}</span></span></button>)) : null}
        {w.paso === 1 ? (
          <>
            {w.tipo === "between" ? <>
              <div style={K}>{E2("¿DE QUIÉN?", "FROM WHOM?")}</div>
              {gente.filter((g) => g.id !== w.para).map((g) => <PersonaFila key={`d${g.id}`} g={g} on={w.de === g.id} off={!g.conDireccion} sub={g.conDireccion ? (g.calle ?? "") : E2("Sin dirección guardada", "No saved address")} click={() => al({ de: g.id })} />)}
              <div style={K}>{E2("¿PARA QUIÉN?", "FOR WHOM?")}</div>
              {gentePara.map((g) => <PersonaFila key={`p${g.id}`} g={g} on={w.para === g.id} sub={subG(g)} click={() => al({ para: g.id, direccion: g.conDireccion ? "guardada" : "laPone" })} />)}
            </> : <>
              {gente.map((g) => <PersonaFila key={g.id} g={g} on={w.para === g.id && !w.nuevoOn} sub={subG(g)} click={() => al({ para: g.id, nuevo: null, nuevoOn: false, direccion: g.conDireccion ? "guardada" : "laPone" })} />)}
              <button type="button" aria-pressed={w.nuevoOn} onClick={() => al({ nuevoOn: true, para: null, nuevo: w.nuevo ?? { nombre: "", telefono: "" }, direccion: "laPone" })} style={{ ...card(w.nuevoOn), padding: "12px 14px", display: "flex", gap: 12, alignItems: "center" }}>
                <span style={{ width: 40, height: 40, borderRadius: 13, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", flex: "none", font: `800 18px ${SORA}` }}>+</span>
                <span style={{ flex: 1 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif" }}>{E2("Contacto nuevo", "New contact")}</span><span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Nombre y teléfono", "Name and phone")}</span></span></button>
              {w.nuevoOn && w.nuevo ? <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <input style={input} aria-label={E2("Nombre", "Name")} placeholder={E2("Nombre", "Name")} value={w.nuevo.nombre} onChange={(e) => al({ nuevo: { ...w.nuevo!, nombre: e.target.value } })} />
                <input style={input} aria-label={E2("Teléfono", "Phone")} placeholder={E2("Teléfono", "Phone")} inputMode="tel" value={w.nuevo.telefono} onChange={(e) => al({ nuevo: { ...w.nuevo!, telefono: e.target.value } })} /></div> : null}
              {(w.para && !w.nuevoOn) || w.nuevoOn ? <>
                <div style={K}>{w.tipo === "fetch" ? E2("¿DÓNDE LO RECOGEMOS?", "WHERE DO WE PICK IT UP?") : E2("¿DÓNDE SE LO LLEVAMOS?", "WHERE DO WE TAKE IT?")}</div>
                {otro?.conDireccion ? <Opcion on={w.direccion === "guardada"} icon="home" t={otro.calle ?? ""} s={E2("Su dirección guardada", "Their saved address")} click={() => al({ direccion: "guardada" })} /> : null}
                <Opcion on={w.direccion === "laPone"} icon="share" t={E2(`Que ${f} la ponga`, `Have ${f} add it`)} s={E2("Le mandamos un link por mensaje de texto", "We text them a link")} click={() => al({ direccion: "laPone" })} />
                <Opcion on={w.direccion === "otra"} icon="pin" t={E2("Escribir otra dirección", "Enter another address")} click={() => al({ direccion: "otra" })} />
                {w.direccion === "otra" ? <DireccionCampo es={es} v={w.dirVal} onV={(v) => al({ dirVal: v })} etiqueta={E2("Calle, número y apartamento", "Street, number and apartment")} /> : null}
              </> : null}
            </>}
            {!dire && w.tipo !== "between" ? <Nota tono="danger">{E2("Para esto necesitas tu dirección guardada.", "You need your saved address for this.")} <a href={`/cuenta/direcciones?volver=${encodeURIComponent("/mandao")}`} style={{ color: "inherit", fontWeight: 800 }}>{E2("Agregar mi dirección", "Add my address")}</a></Nota> : null}
            {sinSms}
            {cot && cot.ok ? <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderRadius: 14, background: "var(--tl-ds-f1efea)", color: "var(--tl-ink)", font: "700 13px Manrope,sans-serif" }} data-cotizacion="viaje">
              <Icon name="pin" size={16} /><span>{cot.sinPrecio ? E2(`El precio sale cuando ${f} ponga su dirección${cot.tope ? ` · como máximo ${usd(cot.tope.cents)}` : ""}`, `The price is set once ${f} adds their address${cot.tope ? ` · at most ${usd(cot.tope.cents)}` : ""}`) : E2(`${cot.millas ?? "—"} mi · ${cot.viajeCents != null ? usd(cot.viajeCents) : "—"} el viaje`, `${cot.millas ?? "—"} mi · ${cot.viajeCents != null ? usd(cot.viajeCents) : "—"} the trip`)}</span></div>
              : cot && !cot.ok ? <div role="alert" ref={verAviso} data-cotizacion="lejos" style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderRadius: 14, background: "var(--tl-danger-tint)", color: "var(--tl-danger)", font: "700 13px Manrope,sans-serif" }}><Icon name="warning" size={16} /><span>{cot.lejos ? E2(`Muy lejos para un Mandao · ${cot.lejos.millas} mi (hasta ${cot.lejos.max} mi)`, `Too far for a Mandao · ${cot.lejos.millas} mi (up to ${cot.lejos.max} mi)`) : es ? cot.msg.es : cot.msg.en}</span></div>
              : cotizando ? <div style={{ font: "600 12.5px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Calculando el viaje…", "Working out the trip…")}</div> : null}
          </>) : null}
        {w.paso === 2 ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>{CATS(E2).map(([k, a, ic]) => (
              <button key={k} type="button" aria-pressed={w.categoria === k} onClick={() => al({ categoria: k, que: k === "otro" ? "" : a })} style={{ ...card(w.categoria === k), padding: "12px 6px", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, borderRadius: 16 }}>
                <Icon name={ic} size={20} /><span style={{ font: "700 12px Manrope,sans-serif", textAlign: "center" }}>{a}</span></button>))}</div>
            <input style={input} aria-label={E2("Qué es", "What is it")} placeholder={E2("Qué es", "What is it")} value={w.que} maxLength={80} onChange={(e) => al({ que: e.target.value })} />
            <input style={input} aria-label={E2("Detalle para el repartidor", "Note for the driver")} placeholder={E2("Detalle para el repartidor (opcional)", "Note for the driver (optional)")} value={w.nota} maxLength={200} onChange={(e) => al({ nota: e.target.value })} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{([["envelope", "Sobre", "Envelope"], ["bag", "Bolsa", "Bag"], ["box", "Caja", "Box"], ["large", "Grande", "Large"]] as const).map(([k, a, b]) => <Chip key={k} variant={w.tamano === k ? "selected" : "filter"} onClick={() => al({ tamano: k })}>{es ? a : b}</Chip>)}</div>
            {necesitaFoto ? <>
              <input ref={fotoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void elegirFoto(e.target.files?.[0])} aria-label={E2("Foto de lo que mandas", "Photo of what you're sending")} />
              <button type="button" onClick={() => fotoRef.current?.click()} style={{ ...card(!!w.fotoId), padding: "13px 14px", display: "flex", gap: 12, alignItems: "center" }}>
                <span style={{ width: 36, height: 36, borderRadius: 11, background: w.fotoId ? "var(--tl-open)" : "var(--tl-ink)", display: "grid", placeItems: "center", flex: "none" }}><Icon name={w.fotoId ? "check" : "image"} size={18} color="var(--tl-white)" /></span>
                <span style={{ font: "700 14px Manrope,sans-serif" }}>{subiendo ? E2("Subiendo…", "Uploading…") : w.fotoId ? E2("Foto lista · toca para repetir", "Photo ready · tap to retake") : E2("Toma una foto de lo que mandas", "Take a photo of what you're sending")}</span></button></> : null}
            <button type="button" role="checkbox" aria-checked={w.acepto} onClick={() => al({ acepto: !w.acepto })} style={{ ...card(w.acepto), padding: "12px 14px", display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span aria-hidden style={{ width: 22, height: 22, borderRadius: 7, flex: "none", marginTop: 1, border: w.acepto ? 0 : "1.5px solid var(--tl-line-strong)", background: w.acepto ? "var(--tl-ink)" : "var(--tl-white)", display: "grid", placeItems: "center" }}>{w.acepto ? <Icon name="check" size={13} color="var(--tl-white)" stroke-width={3} /> : null}</span>
              <span style={{ font: "600 13px/1.45 Manrope,sans-serif" }}>{E2("Acepto: no mando dinero, armas, drogas, medicinas controladas, alcohol ni animales. ", "I agree: I'm not sending cash, weapons, drugs, controlled medicine, alcohol or animals. ")}<span role="link" tabIndex={0} onClick={(e) => { e.stopPropagation(); setReglas(true); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); setReglas(true); } }} style={{ fontWeight: 800, textDecoration: "underline" }}>{E2("Ver la lista", "See the list")}</span></span></button>
          </>) : null}
        {w.paso === 3 ? (
          <>
            <Opcion on={w.cuando === "asap"} icon="bolt" t={E2("Ahora", "Now")} s={E2("Un repartidor llega en unos 15 min", "A driver arrives in about 15 min")} click={() => al({ cuando: "asap", semana: false })} />
            <Opcion on={w.cuando === "later"} icon="calendar" t={E2("Programar", "Schedule")} s={E2("Escoge el día y la hora", "Pick the day and time")} click={() => { const d = w.dia && validas(w.dia).length ? w.dia : dias.find((x) => validas(x.iso).length)?.iso ?? dias[0]!.iso; al({ cuando: "later", dia: d, hora: validas(d).includes(w.hora) ? w.hora : validas(d)[0] ?? 0 }); }} />
            {w.tipo !== "send" || w.direccion !== "guardada" || true ? <Opcion on={w.cuando === "counterpart"} icon="share" t={E2(`Que ${f} escoja la hora`, `Have ${f} pick the time`)} s={E2("En el link que le mandamos", "In the link we send them")} click={() => al({ cuando: "counterpart", semana: false })} /> : null}
            {w.cuando === "later" ? <>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{dias.filter((d) => validas(d.iso).length).map((d) => <Chip key={d.iso} variant={w.dia === d.iso ? "selected" : "filter"} onClick={() => al({ dia: d.iso, hora: validas(d.iso).includes(w.hora) ? w.hora : 0 })}>{d.l}</Chip>)}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{VENTANAS.filter((h) => !w.dia || validas(w.dia).includes(h)).map((h) => <Chip key={h} variant={w.hora === h ? "selected" : "filter"} onClick={() => al({ hora: h })}>{ventana(h)}</Chip>)}</div></> : null}
            <Interruptor t={E2("Que traigan algo de vuelta", "Have something brought back")} s={w.categoria === "comida" ? E2("El táper · se cobra la vuelta", "The container · the return trip is charged") : E2("Se cobra la vuelta", "The return trip is charged")} on={w.vuelta} click={() => al({ vuelta: !w.vuelta })} />
            {w.cuando === "later" ? <Interruptor t={E2("Repetir cada semana", "Repeat every week")} s={`${E2("Cada semana el mismo día", "Every week on the same day")} · ${ventana(w.hora)}`} on={w.semana} click={() => al({ semana: !w.semana })} /> : null}
          </>) : null}
        {w.paso === 4 ? (
          <>
            <div style={{ ...card(), cursor: "default", padding: "4px 14px" }}>{([[E2("Qué haces", "What you're doing"), { send: E2("Mandar algo", "Send something"), fetch: E2("Que me traigan algo", "Have something brought to me"), between: E2("De una persona a otra", "From one person to another") }[w.tipo], 0, "share"],
              [w.tipo === "fetch" ? E2("De", "From") : E2("Para", "For"), w.tipo === "between" ? `${gente.find((g) => g.id === w.de)?.apodo ?? ""} → ${otro?.apodo ?? ""}` : f + (w.direccion === "laPone" ? E2(" · pone su dirección", " · adds their address") : ""), 1, "users"],
              [E2("Qué es", "What it is"), w.que, 2, "bag"], [E2("Cuándo", "When"), cuandoTxt + (w.vuelta ? E2(" · con vuelta", " · with return") : "") + (w.semana ? E2(" · cada semana", " · every week") : ""), 3, "clock"]] as [string, string, 0 | 1 | 2 | 3, string][]).map(([k, v, p, ic], i) => (
              <div key={k} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderTop: i ? LINE : "none" }}><Icon name={ic} size={16} color="var(--tl-text-3)" />
                <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", ...K, fontSize: 9 }}>{k.toUpperCase()}</span><span style={{ display: "block", marginTop: 2, font: "700 14px Manrope,sans-serif", overflowWrap: "anywhere" }}>{v}</span></span>
                <button type="button" onClick={() => al({ paso: p })} style={{ minHeight: 44, minWidth: 44, border: 0, background: "transparent", font: "700 12px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{E2("Cambiar", "Change")}</button></div>))}</div>
            <div style={{ ...card(), cursor: "default", padding: "4px 14px" }} data-seccion="desglose">{cot && cot.ok ? cot.lineas.map((l, i) => (
              <div key={l.k + i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "11px 0", borderTop: i ? LINE : "none", alignItems: "baseline" }}>
                <span><span style={{ font: `${l.k === "total" ? 800 : 600} 14px Manrope,sans-serif` }}>{es ? l.es : l.en}</span>{l.sub ? <span style={{ display: "block", marginTop: 2, font: "600 11.5px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{es ? l.sub.es : l.sub.en}</span> : null}</span>
                <span style={{ font: `${l.k === "total" ? 800 : 600} 14px ${MONO}` }}>{usd(l.cents)}</span></div>)) : <div style={{ padding: "14px 0", font: "600 13px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{cot && !cot.ok ? (es ? cot.msg.es : cot.msg.en) : E2("Calculando el precio…", "Working out the price…")}</div>}</div>
            <div style={K}>{E2("PROPINA PARA EL REPARTIDOR · 100% SUYA", "TIP FOR THE DRIVER · 100% THEIRS")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>{TIPS.map((v) => <button key={v} type="button" aria-pressed={w.propinaCents === v} onClick={() => al({ propinaCents: v })} style={{ minHeight: 44, borderRadius: 14, cursor: "pointer", font: "800 14px Manrope,sans-serif", border: w.propinaCents === v ? "1.5px solid var(--tl-ink)" : "1px solid var(--tl-line-strong)", background: w.propinaCents === v ? "var(--tl-ink)" : "var(--tl-white)", color: w.propinaCents === v ? "var(--tl-white)" : "var(--tl-ink)" }}>{v ? usd(v) : "No"}</button>)}</div>
            <button type="button" onClick={() => setHojaPago(true)} aria-label={E2("Cambiar la tarjeta", "Change the card")} style={{ ...card(true), padding: "12px 14px", display: "flex", gap: 10, alignItems: "center", font: "700 13px Manrope,sans-serif" }}><Icon name="card" size={15} /><span style={{ flex: 1 }}>{pm ? tarjetaL(pm) : E2("Agregar una tarjeta", "Add a card")}</span><span style={{ color: "var(--tl-action)" }}>{E2("Cambiar", "Change")}</span></button>
            <Nota>{inicio.cancelGratisMin > 0 ? E2(`Mandao no asegura lo que mandas. Cancelar es gratis hasta ${inicio.cancelGratisMin} min después de que un repartidor acepta, y mientras no vaya hacia la recogida.`, `Mandao doesn't insure what you send. Canceling is free until ${inicio.cancelGratisMin} min after a driver accepts, and while they aren't heading to the pickup.`)
              : E2("Mandao no asegura lo que mandas. Cancelar es gratis hasta que un repartidor acepta y mientras no vaya hacia la recogida.", "Mandao doesn't insure what you send. Canceling is free until a driver accepts and while they aren't heading to the pickup.")}</Nota>
            {sinSms}
            {errPedido && !(cot && cot.ok && cot.sinSms && errPedido === (es ? cot.sinSms.es : cot.sinSms.en)) ? <div role="alert" ref={verAviso}><Nota tono="danger">{errPedido}</Nota></div> : null}
          </>) : null}
      </>
    );
  };
  const pm = w ? tarjetas.find((t) => t.pm === w.pm) ?? null : null;
  useEffect(() => { if (w && !w.pm && tarjetas.length) al({ pm: (tarjetas.find((t) => t.def) ?? tarjetas[0])?.pm ?? "" }); }, [w?.paso, tarjetas.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const siguienteL = !w ? "" : w.paso < 4 ? E2("Seguir", "Continue") : !cot || !cot.ok ? E2("Pedir Mandao", "Order Mandao") : cot.tope ? E2(`Mandar link · hasta ${usd(cot.tope.conPropinaCents)}`, `Send link · up to ${usd(cot.tope.conPropinaCents)}`) : w.direccion === "laPone" || w.cuando === "counterpart" ? E2(`Pagar ${usd(cot.totalVistoCents)} y mandar link`, `Pay ${usd(cot.totalVistoCents)} and send link`) : w.cuando === "later" ? E2(`Programar · ${usd(cot.totalVistoCents)}`, `Schedule · ${usd(cot.totalVistoCents)}`) : E2(`Pedir Mandao · ${usd(cot.totalVistoCents)}`, `Order Mandao · ${usd(cot.totalVistoCents)}`);

  /* 9w-12i2 · «Programarlo» (nadie lo tomó): el día y la hora con las mismas piezas del paso 4 (Chip), hasta el día que deja el servidor; el precio, el suyo. */
  const programarHoja = (s: Seguimiento, ov: { cents: number; precio: string; hastaDia: string; ventanaMin: number }) => {
    if (!prog) return null;
    const dias = Array.from({ length: DIAS }, (_, i) => { const d = new Date(Date.now() + i * 86400000); return { i, iso: isoEn(d, (seguir?.tz ?? inicio.tz)), l: fmtDia(d, es, i, (seguir?.tz ?? inicio.tz)) }; }).filter((d) => d.iso <= ov.hastaDia);
    const hoyIso = isoEn(new Date(), (seguir?.tz ?? inicio.tz)), ahora = horaEn((seguir?.tz ?? inicio.tz));
    const vale = (dia: string, h: number) => dia !== hoyIso || h > ahora;
    const enviar = () => start(async () => { setErrOtra(null); const r = await mProgramar(s.numero, prog.dia, prog.hora, ov.cents); if (V.pide(r, enviar)) return; if (r.ok) { setProg(null); toast(E2("Quedó programado", "It's scheduled")); } else { setProg(null); setErrOtra(es ? r.msg.es : r.msg.en); } refrescar(router); });
    return (
      <div role="dialog" aria-modal="true" aria-label={E2("Programarlo", "Schedule it")} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.5)", display: "grid", placeItems: desk ? "center" : "end center" }} onClick={() => setProg(null)}>
        <div onClick={(e) => e.stopPropagation()} style={{ width: "min(440px,100%)", background: "var(--tl-white)", borderRadius: desk ? 22 : "22px 22px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }}>
          <div style={{ font: `800 18px ${SORA}` }}>{E2("¿Cuándo lo buscamos otra vez?", "When should we look again?")}</div>
          <div style={K}>{E2("DÍA", "DAY")}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{dias.map((d) => <Chip key={d.iso} variant={prog.dia === d.iso ? "selected" : "filter"} onClick={() => setProg({ dia: d.iso, hora: vale(d.iso, prog.hora) ? prog.hora : 0 })}>{d.l}</Chip>)}</div>
          <div style={K}>{E2("HORA", "TIME")}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{VENTANAS.filter((h) => !prog.dia || vale(prog.dia, h)).map((h) => <Chip key={h} variant={prog.hora === h ? "selected" : "filter"} onClick={() => setProg({ ...prog, hora: h })}>{ventana(h, ov.ventanaMin)}</Chip>)}</div>
          <Nota>{E2(`Se retiene ${ov.precio} en tu tarjeta, lo mismo que pagaste. Si nadie lo toma, se suelta.`, `${ov.precio} is held on your card, the same you paid. If no one takes it, it's released.`)}</Nota>
          <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={pend || !prog.dia || !prog.hora} onClick={enviar}>{E2(`Programar · ${ov.precio}`, `Schedule · ${ov.precio}`)}</Button></div>
          <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={() => setProg(null)}>{E2("Ahora no", "Not now")}</Button></div></div></div>
    );
  };

  /* ───────── Seguimiento ───────── */
  const seguirVista = (s: Seguimiento) => {
    const L = (x: Bi) => (es ? x.es : x.en), pq = L(s.paraQuien), dq = L(s.deQuien), ql = s.paraTi ? dq : pq, dd = L(s.deDonde), hd = L(s.haciaDonde);
    const tag: Record<Fase, string> = { esperando: E2("ESPERANDO", "WAITING"), programado: E2("PROGRAMADO", "SCHEDULED"), buscando: E2("BUSCANDO", "FINDING"), recogiendo: E2("RECOGIENDO", "PICKING UP"), en_camino: E2("EN CAMINO", "ON THE WAY"), volviendo: E2("VOLVIENDO", "RETURNING"), sin_repartidor: E2("SIN REPARTIDOR", "NO DRIVER"), entregado: E2("ENTREGADO", "DELIVERED"), devuelto: E2("DEVUELTO", "RETURNED"), cancelado: E2("CANCELADO", "CANCELLED") };
    const tono = FASE[s.fase][1] === "danger" ? "danger" : FASE[s.fase][1] === "signal" ? "signal" : s.fase === "programado" ? "ink" : "action";
    const titulo: Record<Fase, string> = { esperando: E2(`Esperando que ${ql} confirme`, `Waiting for ${ql} to confirm`), programado: E2("Programado", "Scheduled"), buscando: E2("Buscando repartidor", "Finding a driver"),
      recogiendo: s.repartidor ? E2(`${s.repartidor.nombre} va a recoger`, `${s.repartidor.nombre} is going to pick up`) : E2("Van a recoger", "Pickup on the way"), en_camino: E2("En camino", "On the way"), volviendo: E2(`Va de vuelta a ${dd}`, `On the way back to ${dd}`), devuelto: E2(`Volvió a ${dd}`, `Back at ${dd}`),
      sin_repartidor: E2("Nadie lo tomó", "No driver took it"), entregado: s.tipo === "fetch" || s.paraTi ? E2("¡Ya lo tienes!", "You've got it!") : E2(`¡${pq} ya lo recibió!`, `${pq} got it!`), cancelado: E2("Mandao cancelado", "Mandao cancelled") };
    // 9w-12i2 · El link que no salió (o que ya no abre) se dice con sus palabras, y «Reenviar link» queda.
    // 9w-12j1 · Lo que de verdad pasó con el SMS del link: «Le llegó» solo si el proveedor lo confirmó; si falló, linkNo lo dice («Reenviar link»).
    const sub: Record<Fase, string> = { esperando: s.linkNo ? L(s.linkNo) : s.linkVivo ? (s.linkSms === "entregado" ? E2("Le llegó el link por mensaje", "The link reached them by text")
      : s.linkSms === "sin_proveedor" ? E2("Su link está listo; el mensaje sale en cuanto se pueda", "Their link is ready; the text goes out as soon as it can") : E2("Le mandamos el link por mensaje", "We sent them the link by text")) : E2("Su link ya no abre. Toca «Reenviar link» para mandarle uno nuevo.", "Their link no longer opens. Tap «Resend link» to send a new one."), programado: s.cuando ? (es ? s.cuando.es : s.cuando.en) : "", buscando: E2("Se lo ofrecemos a los repartidores cercanos", "We're offering it to nearby drivers"),
      recogiendo: "", en_camino: "", volviendo: E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off."), devuelto: E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off."),
      // 9w-12h2 · Nadie lo tomó: no se sigue buscando. Lo que pasó con lo retenido, con las palabras del aviso (env_nadie / env_nadie_retenido).
      sin_repartidor: s.soltando && !s.retenido ? E2("No encontramos repartidor. Estamos soltando lo que se retuvo en tu tarjeta: en unos minutos queda libre.", "We could not find a driver. We are releasing the hold on your card: it will be free in a few minutes.")
        : s.retenido ? E2("No encontramos repartidor. Lo que se retuvo en tu tarjeta todavía no se soltó: nuestro equipo ya lo está revisando.", "We could not find a driver. The hold on your card has not been released yet: our team is already looking into it.")
        : E2("No encontramos repartidor. No te cobramos: lo que se retuvo se soltó.", "We could not find a driver. You were not charged: the hold was released."),
      entregado: "", cancelado: s.pagado ? E2("Mira abajo lo que se cobró", "See below what was charged") : E2("No se te cobró nada.", "You weren't charged.") };
    // COD (QA de Mandao) · El código de entrega bloqueado (s.bloqueo, del servidor; nunca el código) y quién canceló (s.cancelo): lo que de verdad pasó, como lo ven
    // quien recibe (su link) y el repartidor. Antes decía «En camino» con el código bloqueado. Guardián codigoBloqueadoSeDice.
    const rp = s.repartidor?.nombre ?? E2("El repartidor", "The driver");
    const bloq = s.fase === "en_camino" ? s.bloqueo : null;
    if (bloq === "bloqueado") { titulo.en_camino = E2("El código se bloqueó", "The code is locked"); sub.en_camino = s.paraTi
      ? E2(`Se escribió mal 5 veces y se bloqueó para cuidar tu Mandao. Nuestro equipo puede abrirlo una vez; cuando se abra, tu código vuelve a salir aquí. Si necesitas ayuda, escríbenos.`, `It was entered wrong 5 times and locked to protect your Mandao. Our team can open it once; when it opens, your code shows here again. If you need help, write to us.`)
      : E2(`Se escribió mal 5 veces y se bloqueó para cuidar tu Mandao. Nuestro equipo puede abrirlo una vez; mientras, ${rp} espera en la entrega. ${ql} lo ve en su link. Si necesitas ayuda, escríbenos.`, `It was entered wrong 5 times and locked to protect your Mandao. Our team can open it once; meanwhile, ${rp} waits at the drop-off. ${ql} sees this on their link. If you need help, write to us.`); }
    if (bloq === "agotado") { titulo.en_camino = E2("El código se volvió a bloquear", "The code locked again"); sub.en_camino = E2(`Ya no se puede abrir otra vez: ${rp} lo lleva de vuelta a ${dd}.`, `It can't be opened a second time: ${rp} takes it back to ${dd}.`); }
    if ((s.fase === "volviendo" || s.fase === "devuelto") && s.bloqueo) sub[s.fase] = E2("El código de entrega se bloqueó por intentos equivocados y no se pudo entregar.", "The delivery code locked after wrong tries and it couldn't be delivered.");
    const CANCELO: Record<string, string> = { driver: E2("El repartidor no pudo recogerlo y se canceló; nuestro equipo lo revisa.", "The driver couldn't pick it up and it was cancelled; our team is reviewing it."),
      admin: E2("Nuestro equipo lo canceló.", "Our team cancelled it."), requester: E2("Lo cancelaste.", "You cancelled it."), system: E2("Se canceló automáticamente.", "It was cancelled automatically.") };
    if (s.fase === "cancelado" && s.cancelo && CANCELO[s.cancelo]) sub.cancelado = `${CANCELO[s.cancelo]} ${sub.cancelado}`;
    const cur = { esperando: 0, programado: 1, buscando: 1, sin_repartidor: 1, recogiendo: 2, en_camino: 3, volviendo: 3, entregado: 4, devuelto: 4, cancelado: -1 }[s.fase];
    const volvio = s.fase === "volviendo" || s.fase === "devuelto";
    const pasos = [s.link ? E2(`${ql} confirma`, `${ql} confirms`) : E2("Pagado", "Paid"), s.fase === "buscando" ? E2("Buscando repartidor", "Finding a driver") : E2("Repartidor", "Driver"), E2(`Recogido en ${dd}`, `Picked up at ${dd}`), volvio ? E2(`Devuelto a ${dd}`, `Returned to ${dd}`) : E2(`Entregado a ${hd}`, `Delivered to ${hd}`)].map((label, j) => ({ label, time: "", state: j < cur ? "done" : j === cur ? "current" : "todo" }));
    const acciones: { l: string; ic: string; v: string; on: () => void; ancho?: boolean }[] = [];
    // 9w-12l1 (B-1) · El link lleva el código de quien recibe: si no salió o su SMS falló, «Reenviar link» también fuera de «esperando».
    if ((s.fase === "esperando" && s.link) || (s.fase !== "esperando" && s.linkNo)) acciones.push({ l: E2("Reenviar link", "Resend link"), ic: "share", v: "secondary", on: () => start(async () => { const r = await mReenviar(s.numero); toast(r.ok ? (r.papel === "origin" ? E2("Link reenviado a quien entrega", "Link resent to the person handing it over") : E2(`Link reenviado a ${ql}`, `Link resent to ${ql}`)) : es ? r.msg.es : r.msg.en); }) });
    if (s.fase === "esperando" && s.linkVivo) acciones.push({ l: E2("Quitar el link", "Remove the link"), ic: "close", v: "ghost", on: () => setQuitar(true) });
    // 9w-12i2 · Nadie lo tomó: «Intentar de nuevo» (el mismo precio que pagó, del servidor) y «Programarlo» (la ida).
    const ov = s.otraVez && "cents" in s.otraVez ? s.otraVez : null;
    const reintentar = () => start(async () => { setErrOtra(null); const r = await mReintentar(s.numero, ov?.cents ?? 0); if (V.pide(r, reintentar)) return; if (r.ok) { toast(E2("Buscamos repartidor otra vez", "We're looking for a driver again")); refrescar(router); } else { setErrOtra(L(r.msg)); refrescar(router); } });
    if (s.fase === "sin_repartidor" && ov) acciones.push({ l: E2(`Intentar de nuevo · ${ov.precio}`, `Try again · ${ov.precio}`), ic: "bolt", v: "primary", on: reintentar, ancho: true });
    if (s.fase === "sin_repartidor" && ov?.programar) acciones.push({ l: E2("Programarlo", "Schedule it"), ic: "calendar", v: "secondary", on: () => { setErrOtra(null); setProg({ dia: "", hora: 0 }); } });
    if (!["entregado", "devuelto", "cancelado"].includes(s.fase)) acciones.push({ l: E2("Compartir", "Share"), ic: "share", v: "secondary", on: () => start(async () => { const r = await mCompartir(s.numero); if (r.ok) { try { await navigator.clipboard.writeText(`${window.location.origin}${r.ruta}`); } catch { /* el aviso lo dice igual */ } toast(E2("Link de seguimiento copiado", "Tracking link copied")); } else toast(es ? r.msg.es : r.msg.en); }) });
    // COD · Con el código bloqueado: «Escríbenos» (Soporte, el tema de un pedido) además de llamar al repartidor desde su tarjeta.
    if (bloq) acciones.push({ l: E2("Escríbenos", "Write to us"), ic: "chat", v: "primary", on: () => router.push("/soporte?nuevo=1&tema=pedido"), ancho: true });
    if (s.cancelar) acciones.push({ l: s.cancelar.cargo ? E2(`Cancelar · ${s.cancelar.cargo}`, `Cancel · ${s.cancelar.cargo}`) : E2("Cancelar", "Cancel"), ic: "close", v: "ghost", on: () => setConf(true) });
    if (["entregado", "devuelto", "cancelado"].includes(s.fase)) acciones.push({ l: E2("Repetir este Mandao", "Repeat this Mandao"), ic: "plus", v: "primary", on: () => start(async () => {
      const r = await mRepetir(s.numero); if (!r.ok) { toast(es ? r.msg.es : r.msg.en); return; }
      const b = r.borrador, x = w0(b.tipo as Tipo, b.para); x.paso = 2; x.de = b.de; x.categoria = b.categoria; x.que = b.que; x.tamano = b.tamano as W["tamano"]; x.vuelta = b.vuelta; x.nota = b.nota;
      x.direccion = gente.find((g) => g.id === b.para)?.conDireccion ? "guardada" : "laPone"; void llave.lista(); setCot(null); setW(x); }) });
    if (s.puedeSemana) acciones.push({ l: E2("Repetir cada semana", "Repeat every week"), ic: "calendar", v: "secondary", on: () => start(async () => { const r = await mRepetirSemana(s.numero); toast(r.ok ? E2("Quedó cada semana", "Set for every week") : es ? r.msg.es : r.msg.en); refrescar(router); }) });
    return (
      <>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Tag tone={bloq ? "danger" : tono}>{bloq ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : tag[s.fase]}</Tag>{s.vuelta && s.fase !== "cancelado" ? <Tag tone="neutral">{s.tramo === 1 ? E2("IDA · 1 DE 2", "OUT · 1 OF 2") : E2("VUELTA · 2 DE 2", "RETURN · 2 OF 2")}</Tag> : null}</div>
        <div><div style={{ font: `800 22px/1.2 ${SORA}`, letterSpacing: "-.03em" }}>{titulo[s.fase]}</div>{sub[s.fase] ? <div style={{ marginTop: 4, font: "600 13px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{sub[s.fase]}</div> : null}</div>
        {s.codigo ? <div style={{ padding: "14px 16px", borderRadius: 18, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", alignItems: "center", gap: 12 }} data-codigo="mandao">
          <span style={{ flex: 1 }}><span style={{ display: "block", ...K, color: "rgba(255,255,255,.7)" }}>{s.codigo.mio ? E2("TU CÓDIGO", "YOUR CODE") : E2("EL REPARTIDOR TE ENSEÑA", "THE DRIVER SHOWS YOU")}</span><span style={{ display: "block", marginTop: 4, font: `800 30px ${MONO}`, letterSpacing: ".12em" }}>{s.codigo.texto}</span></span>
          <span style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(255,255,255,.75)", maxWidth: 140 }}>{s.codigo.mio ? E2("Dáselo al repartidor cuando llegue", "Give it to the driver when they arrive") : E2("Entrégale solo si coincide", "Hand it over only if it matches")}</span></div> : null}
        {s.repartidor ? <div style={{ ...card(), cursor: "default", padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 42, height: 42, borderRadius: 14, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", font: `800 13px ${SORA}`, flex: "none" }}>{ini(s.repartidor.nombre)}</span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "800 15px Manrope,sans-serif" }}>{s.repartidor.nombre}</span>{s.repartidor.vehiculo ? <span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{s.repartidor.vehiculo}</span> : null}{s.repartidor.calif != null ? <span data-calif style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2, font: "700 12px Manrope,sans-serif", color: "var(--tl-text-2)" }}><Icon name="star" size={12} />{s.repartidor.calif.toFixed(1)}</span> : null}</span>
          {s.llamar && s.tramoId && pinLl?.tramo === s.tramoId ? <span data-pin-llamada title={E2(`PIN de esta llamada: ${pinLl.pin}. Márcalo si te lo piden.`, `PIN for this call: ${pinLl.pin}. Enter it if asked.`)}><Tag tone="neutral">{`PIN ${pinLl.pin}`}</Tag></span> : null}
          {s.llamar && s.tramoId ? <button type="button" aria-label={E2("Llamar", "Call")} onClick={() => start(async () => { const r = await mLlamar(s.tramoId!); if (r.ok) { setPinLl({ tramo: s.tramoId!, pin: r.pin }); toast(E2(`PIN de esta llamada: ${r.pin}. Márcalo si te lo piden.`, `PIN for this call: ${r.pin}. Enter it if asked.`)); abrirTelefono(r.numero); } else toast(es ? r.msg.es : r.msg.en); })} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: "var(--tl-fill)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="phone" size={16} /></button> : null}</div> : null}
        {avisoProp ? <Nota tono="danger">{avisoProp}</Nota> : null}
        {s.linkNo && s.fase !== "esperando" ? <Nota tono="danger">{L(s.linkNo)}</Nota> : null}
        {s.origenLlego && !["entregado", "devuelto", "cancelado"].includes(s.fase) ? <Nota tono="ok">{E2("Le llegó el link a quien entrega: ya puede seguir el envío.", "The link reached the person handing it over: they can follow the delivery now.")}</Nota> : null}
        {errOtra && (s.fase === "sin_repartidor" || s.fase === "cancelado") ? <div role="alert" ref={verAviso}><Nota tono="danger">{errOtra}</Nota></div> : null}
        {s.fase === "sin_repartidor" && s.otraVez && "no" in s.otraVez ? <Nota tono="danger">{L(s.otraVez.no)}</Nota> : null}
        {s.puedeCalificar ? <div style={{ ...card(), cursor: "default", padding: 16, display: "flex", flexDirection: "column", gap: 12 }} data-seccion="calificar">
          <div style={{ font: `800 16px ${SORA}` }}>{E2(`¿Cómo te fue con ${s.repartidor?.nombre ?? "el repartidor"}?`, `How was it with ${s.repartidor?.nombre ?? "the driver"}?`)}</div>
          <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={E2(`${n} estrellas`, `${n} stars`)} aria-pressed={est === n} onClick={() => setEst(n)} style={{ width: 48, height: 48, border: 0, background: "transparent", cursor: "pointer" }}><Icon name="star" size={34} color={n <= est ? "var(--tl-pro)" : "var(--tl-line-strong)"} fill={n <= est ? "var(--tl-pro)" : "none"} /></button>)}</div>
          <div style={K}>{E2("MÁS PROPINA · 100% SUYA", "MORE TIP · 100% THEIRS")}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>{TIPS.map((v) => <button key={v} type="button" aria-pressed={prop === v} onClick={() => setProp(v)} style={{ minHeight: 44, borderRadius: 14, cursor: "pointer", font: "800 14px Manrope,sans-serif", border: prop === v ? "1.5px solid var(--tl-ink)" : "1px solid var(--tl-line-strong)", background: prop === v ? "var(--tl-ink)" : "var(--tl-white)", color: prop === v ? "var(--tl-white)" : "var(--tl-ink)" }}>{v ? `+${usd(v)}` : "No"}</button>)}</div>
          <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={!est || pend} onClick={() => start(async () => { const r = await mCalificar(s.numero, est, prop); if (r.ok && r.aviso) setAvisoProp(es ? r.aviso.es : r.aviso.en); toast(r.ok ? E2("¡Gracias!", "Thank you!") : es ? r.msg.es : r.msg.en); refrescar(router); })}>{prop ? E2(`Enviar · +${usd(prop)}`, `Send · +${usd(prop)}`) : E2("Enviar", "Send")}</Button></div></div> : null}
        {s.calificado ? <div style={{ ...card(), cursor: "default", padding: "14px 16px", font: "700 13.5px/1.45 Manrope,sans-serif" }}>{E2(`Calificaste con ${s.calificado.estrellas} estrellas.`, `You rated it ${s.calificado.estrellas} stars.`)}{s.propinas ? ` ${es ? s.propinas.es : s.propinas.en}` : ""}</div> : null}
        {s.fase !== "cancelado" ? <OrderTracker steps={pasos} /> : null}
        {s.foto ? <div style={{ ...card(), cursor: "default", padding: "10px 14px", display: "flex", gap: 12, alignItems: "center" }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s.foto} alt={E2("Foto al recoger", "Photo at pickup")} width={54} height={54} style={{ width: 54, height: 54, borderRadius: 11, objectFit: "cover", flex: "none", background: "var(--tl-mint-soft)" }} /><span><span style={{ display: "block", font: "800 14px Manrope,sans-serif" }}>{E2("Foto al recoger", "Photo at pickup")}</span><span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("El repartidor la tomó al recoger", "The driver took it at pickup")}</span></span></div> : null}
        <div style={{ ...card(), cursor: "default", padding: "4px 14px" }}>{([["pin", E2("De", "From"), dq], ["home", E2("Para", "To"), pq], ["bag", E2("Qué es", "What it is"), s.que + (s.nota ? ` · ${s.nota}` : "")], ...(s.pagado ? [["card", E2("Pagaste", "You paid"), s.pagado + (s.propina ? E2(` · incluye ${s.propina} de propina`, ` · includes ${s.propina} tip`) : "")]] : [])] as string[][]).map(([ic, k, v], i) => (
          <div key={k} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", borderTop: i ? LINE : "none" }}><Icon name={ic} size={16} color="var(--tl-text-3)" /><span style={{ minWidth: 0 }}><span style={{ display: "block", ...K, fontSize: 9 }}>{(k ?? "").toUpperCase()}</span><span style={{ display: "block", marginTop: 2, font: "700 14px Manrope,sans-serif", overflowWrap: "anywhere" }}>{v}</span></span></div>))}</div>
        {acciones.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>{acciones.map((a) => <div key={a.l} style={a.ancho ? { gridColumn: "1 / -1" } : undefined}><Button variant={a.v} size="md" icon={a.ic} block disabled={pend} onClick={a.on}>{a.l}</Button></div>)}</div> : null}
        {conf ? <div role="dialog" aria-modal="true" aria-label={E2("Cancelar el Mandao", "Cancel the Mandao")} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.5)", display: "grid", placeItems: "end center" }} onClick={() => setConf(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(440px,100%)", background: "var(--tl-white)", borderRadius: "22px 22px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ font: `800 18px ${SORA}` }}>{E2("¿Cancelar este Mandao?", "Cancel this Mandao?")}</div>
            <div style={{ font: "600 13px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{s.cancelar?.cargo ? E2(`Un repartidor ya lo aceptó: ${s.cancelar.cargo} son para él y el resto se te devuelve.`, `A driver already accepted: ${s.cancelar.cargo} goes to them and the rest is refunded.`) : s.cancelarPorQue ? `${L(s.cancelarPorQue)} ${E2("Ahora se te devuelve todo.", "Right now you get everything back.")}` : E2("Es gratis: se te devuelve todo.", "It's free: you get everything back.")}</div>
            <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={pend} onClick={() => start(async () => { const r = await mCancelar(s.numero, s.cancelar?.cargoCents ?? 0); setConf(false); toast(es ? r.msg.es : r.msg.en); refrescar(router); })}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div>
            <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={() => setConf(false)}>{E2("No, seguir", "No, keep it")}</Button></div></div></div> : null}
        {quitar ? <div role="dialog" aria-modal="true" aria-label={E2("Quitar el link", "Remove the link")} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.5)", display: "grid", placeItems: desk ? "center" : "end center" }} onClick={() => setQuitar(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(440px,100%)", background: "var(--tl-white)", borderRadius: desk ? 22 : "22px 22px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 12, boxSizing: "border-box" }}>
            <div style={{ font: `800 18px ${SORA}` }}>{E2(`¿Quitar el link de ${ql}?`, `Remove ${ql}'s link?`)}</div>
            <div style={{ font: "600 13px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Deja de abrir al momento. El Mandao sigue esperando: con «Reenviar link» le mandas uno nuevo.", "It stops opening right away. The Mandao keeps waiting: «Resend link» sends them a new one.")}</div>
            <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={pend} onClick={() => start(async () => { const r = await mRevocarLink(s.numero); setQuitar(false); toast(r.ok ? E2("Link quitado", "Link removed") : L(r.msg)); refrescar(router); })}>{E2("Sí, quitar el link", "Yes, remove the link")}</Button></div>
            <div style={{ display: "flex" }}><Button variant="secondary" size="lg" block onClick={() => setQuitar(false)}>{E2("No, dejarlo", "No, keep it")}</Button></div></div></div> : null}
        {prog && ov ? programarHoja(s, ov) : null}
      </>
    );
  };

  /* ───────── Marco ───────── */
  const modo = w ? "asistente" : seguir ? "seguir" : "inicio";
  const atras = w ? () => (w.paso > 0 ? al({ paso: (w.paso - 1) as W["paso"] }) : setW(null)) : seguir ? () => volverA(router, "/mandao") : undefined;
  const sig = () => { if (!w) return; if (w.paso === 1 && w.nuevoOn) { agregarNuevo(); return; } if (w.paso < 4) al({ paso: (w.paso + 1) as W["paso"] }); else pedir(); };
  return (
    <div data-pantalla={`mandao-${modo}${w ? `-${w.paso + 1}` : ""}`} style={{ background: "var(--tl-paper)", color: "var(--tl-ink)", minHeight: "100%", fontFamily: "Manrope,sans-serif", display: "flex", flexDirection: "column" }}>
      <div style={{ background: "var(--tl-white)", borderBottom: LINE, padding: desk ? "16px 24px 14px" : "14px 16px 12px" }}>
        <Titulo es={es} atras={atras} t={w ? E2("Nuevo Mandao", "New Mandao") : seguir ? `Mandao ${seguir.numero}` : "Mandao"} s={w ? E2(`PASO ${w.paso + 1} DE 5`, `STEP ${w.paso + 1} OF 5`) : seguir ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: seguir.tz }).format(new Date(seguir.creado)).toUpperCase() : E2("LO LLEVAMOS POR TI", "WE CARRY IT FOR YOU")} />
        {w ? <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4 }}>{[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ height: 4, borderRadius: 9, background: i <= w.paso ? "var(--tl-ink)" : "var(--tl-line-strong)" }} />)}</div> : null}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: desk && modo !== "asistente" ? "minmax(0,1fr) 360px" : "minmax(0,1fr)", justifyContent: "center", maxWidth: desk ? 1120 : undefined, width: "100%", margin: "0 auto" }}>
        <div style={{ padding: desk ? "24px" : "16px", display: "flex", flexDirection: "column", gap: 12, maxWidth: desk ? 640 : undefined, width: "100%", boxSizing: "border-box", margin: desk && modo === "asistente" ? "0 auto" : undefined }}>
          {modo === "inicio" ? home() : modo === "asistente" ? asistente() : seguir ? seguirVista(seguir) : null}
          {w ? <div style={{ position: "sticky", bottom: 0, padding: "10px 0 6px", background: "var(--tl-paper)" }}>
            {faltaPaso ? <div data-te-falta="" style={{ marginBottom: 8, textAlign: "center", font: "700 12.5px Manrope,sans-serif", color: "var(--tl-pro-ink)" }}>{`${E2("Falta: ", "Still needed: ")}${faltaPaso}`}</div> : null}
            <div style={{ display: "flex", gap: 10 }}>
            {w.paso > 0 ? <div style={{ flex: 1 }}><Button variant="secondary" size="lg" block onClick={atras}>{E2("Atrás", "Back")}</Button></div> : null}
            <div style={{ flex: 2 }}><Button variant="primary" size="lg" block disabled={!listo[w.paso] || pend} onClick={sig}>{siguienteL}</Button></div></div></div> : null}
        </div>
        {desk && modo !== "asistente" && !inicio.pronto ? <div style={{ padding: "24px 24px 24px 0" }}>{listas()}</div> : null}
      </div>
      {hojaPago && inicio.pago ? <MetodoPago es={es} tarjetas={tarjetas} sel={w?.pm ?? null} declinada={null} modo={inicio.pago.modo} pk={inicio.pago.pk} nota={E2("Para tu Mandao. Se cobra al pedir.", "For your Mandao. Charged when you order.")} guardarSiempre onClose={() => setHojaPago(false)}
        onUsar={(t, nueva) => { if (nueva && !tarjetas.some((x) => x.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); al({ pm: t.pm }); setHojaPago(false); }} /> : null}
      {hoja ? <GenteHoja key={hoja} es={es} desk={desk} persona={hoja === "nueva" ? null : gente.find((g) => g.id === hoja) ?? null} ocupado={pend} onClose={() => setHoja(null)}
        onGuardar={async (d) => {
          if (hoja === "nueva") {
            const r = await mAgregarGente(d.nombre, d.apodo, d.telefono, d.lugar);
            if (r.ok) { setHoja(null); toast(r.yaEstaba ? E2("Ya estaba en tu gente (mismo teléfono)", "Already in your people (same phone)") : E2("Agregado a tu gente", "Added to your people")); refrescar(router); return { ok: true as const }; }
            return r;
          }
          const r = await mEditarGente(hoja, d.apodo, d.lugar);
          if (r.ok) { setHoja(null); toast(E2("Guardado", "Saved")); refrescar(router); }
          return r;
        }}
        onQuitar={async () => { const r = await mQuitarGente(hoja); if (r.ok) { setHoja(null); setEditando(false); toast(E2("Quitado de tu gente", "Removed from your people")); refrescar(router); } return r; }} /> : null}
      {reglas && lista ? <div role="dialog" aria-modal="true" aria-label={E2("Lo que no se puede mandar", "What can't be sent")} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.5)", display: "grid", placeItems: desk ? "center" : "end center" }} onClick={() => setReglas(false)}>
        <div onClick={(e) => e.stopPropagation()} style={{ width: "min(440px,100%)", background: "var(--tl-white)", borderRadius: desk ? 22 : "22px 22px 0 0", padding: 20, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}><div style={{ font: `800 18px ${SORA}` }}>{E2("Lo que no se puede mandar", "What can't be sent")}</div>
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => setReglas(false)} style={{ width: 44, height: 44, borderRadius: 12, border: 0, background: "var(--tl-fill)", cursor: "pointer", display: "grid", placeItems: "center" }}><Icon name="close" size={15} stroke-width={2.2} /></button></div>
          {lista.items.map((r) => <div key={r.k} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: LINE, font: "700 14px Manrope,sans-serif" }}><Icon name={REGLA_ICON[r.k] ?? "ban"} size={17} color="var(--tl-danger)" />{es ? r.es : r.en}</div>)}</div></div> : null}
      {llave.hoja}
      {V.hoja}
      {aviso ? <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", bottom: 96, transform: "translateX(-50%)", zIndex: 90, padding: "11px 16px", borderRadius: 999, background: "var(--tl-ink)", color: "var(--tl-white)", font: "700 12.5px Manrope,sans-serif", maxWidth: "92vw", textAlign: "center" }}>{aviso}</div> : null}
    </div>
  );
}
