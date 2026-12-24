"use client";
/* 9w-9 · Super Admin › Repartidores › Tarifas (Tarifas-Admin.dc.html, teléfono y computadora; plan repartidor-envios-mandao.md §6.5). Cinco tarjetas (lo que
   gana el independiente · extras · lo que paga el cliente · Envíos y Mandaos · límites) con pasos de − / + y un punto en lo cambiado; el simulador de
   un viaje; «N cambios sin guardar» → revisar → motivo obligatorio → «Tarifa guardada · ya la ven los repartidores»; e Historial.
   La pantalla NO calcula dinero: el simulador manda lo que se edita a tarifaSimular, que llama a cotizacion_calcular (la cuenta de la base con la que
   cotiza de verdad cotizar_tramo; guardián simuladorEsLaCotizacion). Los pasos solo mueven un valor dentro de los límites que el servidor vuelve a exigir.
   Compuesta con PanelBloques, ConfirmarMotivo y las piezas QtyStepper y Tag del sistema (packages/ui); lo que falta del diseño va a LAUNCH → 9w-10. */
import { conRedAdm } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { CiudadTarifa, Simulado, ValoresTarifa, VistaTarifa } from "@/lib/reparto-tarifas";
import type { ModoPaga, VistaPaga } from "@/lib/reparto-paga";
import { pagaGuardar, tarifaAnular, tarifaGuardar, tarifaMalTiempo, tarifaSimular, type PicoIn, type ZonaIn } from "./acciones-tarifas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { centavosDe, leerDinero, malEscrito, numeroDe, tecleo, cajaDinero, confirmaAlRepetir } from "@/lib/dinero-comun";

type N = "QtyStepper" | "Tag" | "Button";
const { QtyStepper, Tag, Button } = UI as unknown as Record<N, ComponentType<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
type EF = (es: string, en: string) => string;
type Lim = Record<string, { tipo: "int" | "dec" | "bool"; min: number; max: number }>;
/* Las zonas en edición: el extra y el polígono van como texto (lo que se teclea); se pasan a números y puntos aquí y el servidor los vuelve a validar. */
type ZonaEd = { nombre: string; extra: string; puntos: string };
const zonaEdDe = (z: VistaTarifa["zonas"][number]): ZonaEd => ({ nombre: z.nombre, extra: (z.extraCents / 100).toFixed(2), puntos: z.poligono.map((p) => `${p.lat}, ${p.lng}`).join("\n") });
const HORA_OK = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;
function leerZonas(zs: ZonaEd[]): ZonaIn[] | null {
  const fuera: ZonaIn[] = [];
  for (const z of zs) {
    const extraCents = numeroDe(z.extra, (t) => leerDinero(t, { max: 99.99 }));
    const pts = z.puntos.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(",").map((x) => x.trim()));
    if (!(extraCents >= 0) || z.nombre.trim().length < 2 || pts.length < 3 || pts.some((q) => q.length !== 2 || !/^-?\d{1,3}(?:\.\d+)?$/.test(q[0]!) || !/^-?\d{1,3}(?:\.\d+)?$/.test(q[1]!))) return null;
    fuera.push({ nombre: z.nombre.trim(), extraCents, poligono: pts.map(([a, b]) => ({ lat: Number(a), lng: Number(b) })) });
  }
  return fuera;
}
const picoOk = (p: PicoIn) => p.dias.length > 0 && HORA_OK.test(p.desde) && HORA_OK.test(p.hasta) && p.desde !== p.hasta;
type Campo = { k: string; es: string; en: string; sEs: string; sEn: string; paso: number; f: "$" | "%" | "mi" | "s" | "min" | "n"; sw?: string };
// Los campos del diseño, por tarjeta (la clave es la columna de la tarifa; el paso, lo que mueve un toque).
const TARJETAS: { es: string; en: string; nota?: "cobrar"; filas: Campo[] }[] = [
  { es: "Lo que gana el independiente", en: "What the independent earns", filas: [
    { k: "base_cents", es: "Por entrega", en: "Per delivery", sEs: "Por cada viaje que hace", sEn: "For every trip", paso: 25, f: "$" },
    { k: "per_mile_cents", es: "Por milla", en: "Per mile", sEs: "Todo el viaje: al negocio y a la casa del cliente", sEn: "The whole trip: to the business and to the customer's home", paso: 5, f: "$" },
    { k: "per_minute_cents", es: "Por minuto", en: "Per minute", sEs: "Cuenta desde que recoge", sEn: "Counts from pickup", paso: 1, f: "$", sw: "per_minute_on" },
    { k: "floor_cents", es: "Mínimo por entrega", en: "Minimum per delivery", sEs: "Si la suma da menos, se le paga esto", sEn: "If the sum comes to less, this is what they're paid", paso: 25, f: "$" } ] },
  { es: "Extras", en: "Extras", filas: [
    { k: "peak_cents", es: "Hora pico", en: "Peak hours", sEs: "", sEn: "", paso: 25, f: "$", sw: "peak_on" },
    { k: "zone_cents", es: "Zona con más pedidos", en: "Busy zone", sEs: "", sEn: "", paso: 25, f: "$", sw: "zone_on" },
    { k: "rain_cents", es: "Mal tiempo", en: "Bad weather", sEs: "Lo prendes cuando llueve o nieva", sEn: "You turn it on when it rains or snows", paso: 25, f: "$", sw: "mal_tiempo" } ] },
  { es: "Lo que paga el cliente", en: "What the customer pays", filas: [
    { k: "fee_cents", es: "Cargo de delivery", en: "Delivery fee", sEs: "Hasta las primeras millas", sEn: "Up to the first miles", paso: 25, f: "$" },
    { k: "fee_miles", es: "Millas incluidas", en: "Miles included", sEs: "En el cargo de delivery", sEn: "In the delivery fee", paso: 1, f: "mi" },
    { k: "fee_extra_cents", es: "Por milla extra", en: "Per extra mile", sEs: "Después de las incluidas", sEn: "After the included ones", paso: 5, f: "$" },
    { k: "service_bp", es: "Cargo de servicio", en: "Service fee", sEs: "Del pedido · es lo de To’Latino", sEn: "Of the order · it's To’Latino's share", paso: 100, f: "%" },
    { k: "service_min_cents", es: "Servicio mínimo", en: "Minimum service fee", sEs: "En pedidos chicos", sEn: "On small orders", paso: 25, f: "$" } ] },
  { es: "Envíos y Mandaos", en: "Shipments and Mandaos", filas: [
    { k: "envio_fee_cents", es: "Cargo por envío de negocio", en: "Fee per business shipment", sEs: "Por viaje · se suma a lo que gana el repartidor", sEn: "Per trip · added to what the driver earns", paso: 25, f: "$" },
    { k: "mandao_fee_cents", es: "Cargo por Mandao", en: "Fee per Mandao", sEs: "Por viaje · entre personas", sEn: "Per trip · between people", paso: 25, f: "$" } ] },
  { es: "Cancelar, buscar y el precio que se muestra", en: "Canceling, searching and the price shown", filas: [
    { k: "cancel_cents", es: "Cancelar con repartidor en camino", en: "Cancel with a driver on the way", sEs: "Lo paga quien cancela y va entero al repartidor", sEn: "Paid by whoever cancels and goes entirely to the driver", paso: 25, f: "$" },
    { k: "search_minutes", es: "Minutos de búsqueda", en: "Search minutes", sEs: "Pasados, «nadie lo tomó» y se suelta el cobro", sEn: "After that, “no one took it” and the hold is released", paso: 1, f: "min" },
    { k: "quote_ttl_minutes", es: "Vigencia del precio", en: "Price validity", sEs: "Cuánto vale el precio que ve quien pide antes de pagar", sEn: "How long the price shown to the requester holds before paying", paso: 5, f: "min" } ] },
  { es: "Cobrar ahora", en: "Cash out now", nota: "cobrar", filas: [
    { k: "cashout_fixed_cents", es: "Cargo fijo", en: "Flat fee", sEs: "Hasta el umbral", sEn: "Up to the threshold", paso: 25, f: "$" },
    { k: "cashout_threshold_cents", es: "Umbral", en: "Threshold", sEs: "Hasta aquí el cargo es fijo; después es un porcentaje", sEn: "Up to here the fee is flat; after it, a percentage", paso: 500, f: "$" },
    { k: "cashout_bp", es: "Cargo después del umbral", en: "Fee past the threshold", sEs: "Porcentaje de lo que cobra", sEn: "A percentage of what is cashed out", paso: 25, f: "%" },
    { k: "cashout_min_cents", es: "Mínimo para cobrar", en: "Minimum to cash out", sEs: "Menos que esto no se puede cobrar al momento", sEn: "Less than this can't be cashed out instantly", paso: 100, f: "$" },
    { k: "cashout_per_day", es: "Veces al día", en: "Times per day", sEs: "Cuántos cobros al momento puede pedir cada repartidor", sEn: "How many instant cash-outs each driver can request", paso: 1, f: "n" } ] },
  { es: "Límites", en: "Limits", filas: [
    { k: "max_miles", es: "Distancia máxima", en: "Maximum distance", sEs: "Más lejos no se ofrece a independientes", sEn: "Farther than this isn't offered to independents", paso: 1, f: "mi" },
    { k: "accept_seconds", es: "Tiempo para aceptar", en: "Time to accept", sEs: "Después pasa al siguiente", sEn: "Then it goes to the next one", paso: 5, f: "s" } ] },
];
const NOMBRE: Record<string, (E2: EF) => string> = Object.fromEntries(TARJETAS.flatMap((t) => t.filas.flatMap((c) => [[c.k, (E2: EF) => E2(c.es, c.en)], ...(c.sw && c.sw !== "mal_tiempo" ? [[c.sw, (E2: EF) => E2(c.es, c.en)]] : [])])));
const dec = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const dinero = (c: number) => `$${dec(c / 100)}`;
const DIAS = (E2: (es: string, en: string) => string) => [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")];
const hora12 = (h: string) => { const [a, b] = h.split(":").map(Number) as [number, number]; const x = a % 24; return `${x % 12 === 0 ? 12 : x % 12}${b ? `:${String(b).padStart(2, "0")}` : ""} ${x < 12 ? "AM" : "PM"}`; };

/* Encargo «paga» (BI) · Quién paga el viaje del independiente en los pedidos de la ciudad. Las palabras de cada modo; nada se calcula aquí (el reparto lo
   hace la base al cotizar y lo congela; la pantalla solo elige el modo y escribe el monto, que el servidor pasa a centavos y limita). */
const MODO_PAGA = (E2: EF): Record<ModoPaga, { t: string; s: string }> => ({
  customer: { t: E2("Lo paga el cliente", "The customer pays"), s: E2("El cargo de delivery entero va en la cuenta del cliente. Es lo de fábrica.", "The whole delivery fee goes on the customer's bill. This is the default.") },
  business: { t: E2("Lo paga el negocio", "The business pays"), s: E2("El cliente no paga delivery. El negocio lo ve antes de aceptar y se le resta de lo que le llega el martes.", "The customer pays no delivery fee. The business sees it before accepting and it comes off what it gets on Tuesday.") },
  split: { t: E2("El negocio cubre hasta un monto", "The business covers up to an amount"), s: E2("El negocio paga hasta ese monto de cada viaje y el cliente, lo que pase.", "The business pays up to that amount of each trip and the customer pays the rest.") },
});

export function Tarifas({ ciudades, vista, limites, paga }: { ciudades: CiudadTarifa[]; vista: VistaTarifa; limites: Lim; paga: VistaPaga | null }) {
  const router = useRouter(), w = useAncho(), desk = w >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const guardada = vista.valores, zonaGuardada = vista.zonas.length === 1 ? vista.zonas[0]!.extraCents : null;
  const [R, setR] = useState<ValoresTarifa | null>(guardada), [zona, setZona] = useState<number | null>(zonaGuardada);
  const [mi, setMi] = useState(3), [sub, setSub] = useState(3000), [ex, setEx] = useState({ peak: true, zone: true, rain: false });
  const [sim, setSim] = useState<{ nueva: Simulado; actual: Simulado | null } | null>(null), [simErr, setSimErr] = useState<string | null>(null);
  const [conf, setConf] = useState<Confirmar | null>(null), [revisar, setRevisar] = useState(false), [toast, setToast] = useToast();
  const [pagaSel, setPagaSel] = useState<ModoPaga | null>(null), [topeTxt, setTopeTxt] = useState("");
  // 10 dic (W4) · Los editores de las ventanas de hora pico y de las zonas (en memoria hasta «Revisar y guardar»; null = sin tocar) y la fecha de inicio.
  const [editor, setEditor] = useState<"picos" | "zonas" | null>(null), [picosEd, setPicosEd] = useState<PicoIn[] | null>(null), [zonasEd, setZonasEd] = useState<ZonaEd[] | null>(null);
  const [programar, setProgramar] = useState(false), [desdeTxt, setDesdeTxt] = useState("");
  const seq = useRef(0);
  // El estado que llega del servidor (otra ciudad, o guardado) vuelve a poner el formulario en lo guardado.
  useEffect(() => { setR(vista.valores); setZona(vista.zonas.length === 1 ? vista.zonas[0]!.extraCents : null); setPicosEd(null); setZonasEd(null); setEditor(null); setProgramar(false); setDesdeTxt(""); }, [vista]);
  const rr = R as unknown as Record<string, number | boolean> | null, gg = guardada as unknown as Record<string, number | boolean> | null;
  // El simulador: cada cambio le pregunta al servidor (que llama a la cuenta de la base). El último que se pidió es el que se pinta.
  useEffect(() => {
    if (!R) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await conRedAdm(() => tarifaSimular(vista.ciudad.id, R, { millas: mi, subtotalCents: sub, pico: ex.peak, zona: ex.zone, zonaExtraCents: zona, lluvia: ex.rain, base: vista.ultima }), E2("", "x") === "x");
      if (n !== seq.current) return;
      if (r.ok) { setSim({ nueva: r.nueva, actual: r.actual }); setSimErr(null); } else setSimErr(r.mensaje);
    }, 120);
    return () => clearTimeout(t);
  }, [R, zona, mi, sub, ex, vista.ciudad.id, vista.ultima]);

  const tab = (l: string, href: string, on = false) => ({ l, on, onClick: () => router.push(href) });
  const cab: Bloque[] = [
    { type: "head", eye: E2("SUPER ADMIN · REPARTIDORES", "SUPER ADMIN · DRIVERS"), t: E2("Tarifas de repartidores", "Driver rates"), h1: desk ? 26 : 22,
      s: E2("Lo que gana el repartidor independiente, lo que paga el cliente y lo que queda para To’Latino, por ciudad. Cada cambio pide su motivo y queda en el historial.", "What the independent driver earns, what the customer pays and what is left for To’Latino, by city. Every change asks for a reason and goes in the history.") },
    { type: "tabs", items: [tab(E2("Repartidores", "Drivers"), "/admin/repartidores"), tab(E2("Incidencias", "Incidents"), "/admin/repartidores?tab=incid"), tab(E2("Tarifas", "Rates"), "/admin/repartidores/tarifas", true), tab(E2("Lo que no se manda", "What can't be sent"), "/admin/repartidores/prohibidos"), tab("DoorDash", "/admin/repartidores/doordash")] },
    { type: "chips", items: ciudades.map((c) => ({ l: c.abierta ? c.nombre : E2(`${c.nombre} · pronto`, `${c.nombre} · soon`), v: c.id === vista.ciudad.id ? "selected" : "filter",
      onClick: () => (c.abierta ? router.push(`/admin/repartidores/tarifas?ciudad=${c.id}`) : setToast(E2(`${c.nombre} todavía no está abierta`, `${c.nombre} isn't open yet`))) })) },
  ];
  const pagina = (...b: (Bloque | null | false)[]) => <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={[...cab, ...b]} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;

  if (!R || !guardada || !rr || !gg) return pagina({ type: "empty", icon: "truck", t: E2("Esta ciudad todavía no tiene tarifa", "This city has no rate yet"), s: E2("La tarifa de una ciudad la pone la semilla o su alta; aquí solo se cambia una que ya existe.", "A city's rate comes from the seed or its setup; here you only change one that exists.") });

  // ── Lo cambiado, dicho con palabras (nada se calcula: se comparan y se nombran) ──
  const fmt = (k: string, v: number | boolean | null) => {
    if (typeof v === "boolean") return v ? E2("prendido", "on") : E2("apagado", "off");
    if (v === null) return "—";
    const c = TARJETAS.flatMap((t) => t.filas).find((x) => x.k === k || x.sw === k);
    return !c ? String(v) : c.f === "$" ? dinero(v) : c.f === "%" ? `${v / 100}%` : c.f === "mi" ? `${v} mi` : c.f === "min" ? `${v} min` : c.f === "n" ? `${v}` : `${v} s`;
  };
  const nombre = (k: string) => NOMBRE[k]?.(E2) ?? k;
  const cambios: { k: string; t: string }[] = [];
  for (const k of Object.keys(gg)) if (rr[k] !== gg[k]) cambios.push({ k, t: typeof gg[k] === "boolean" ? `${nombre(k)} · ${fmt(k, rr[k]!)}` : `${nombre(k)} ${fmt(k, gg[k]!)} → ${fmt(k, rr[k]!)}` });
  if (zona !== zonaGuardada && zona !== null) cambios.push({ k: "zone_cents", t: `${E2("Zona con más pedidos", "Busy zone")} ${dinero(zonaGuardada ?? 0)} → ${dinero(zona)}` });
  if (picosEd) cambios.push({ k: "peaks", t: `${E2("Horas pico", "Peak hours")} · ${E2(`${picosEd.length} ${picosEd.length === 1 ? "ventana" : "ventanas"}`, `${picosEd.length} ${picosEd.length === 1 ? "window" : "windows"}`)}` });
  if (zonasEd) cambios.push({ k: "zones", t: `${E2("Zonas", "Zones")} · ${zonasEd.length}` });
  const sucio = cambios.length > 0, puede = vista.puedeCambiar;
  const lim = (k: string) => limites[k] ?? { tipo: "int" as const, min: 0, max: 100000 };
  const mover = (k: string, paso: number) => setR((r) => {
    if (!r) return r;
    const l = lim(k), a = r as unknown as Record<string, number>, n = Math.round((a[k]! + paso) * 100) / 100;
    return { ...r, [k]: Math.min(l.max, Math.max(l.min, n)) } as ValoresTarifa;
  });
  const moverZona = (paso: number) => setZona((z) => Math.min(2000, Math.max(0, (z ?? 0) + paso)));
  const interruptor = (sw: string) => setR((r) => (r ? ({ ...r, [sw]: !(r as unknown as Record<string, boolean>)[sw] } as ValoresTarifa) : r));

  // ── Guardar, anular y mal tiempo: siempre con motivo ──
  const hecho = (m: string) => { setToast(m); setConf(null); setRevisar(false); setPagaSel(null); refrescar(router); };
  const aviso = vista.programada ? E2(`Tus cambios empiezan el ${vista.programada.cuando}, cuando entra la tarifa que ya está programada.`, `Your changes start on ${vista.programada.cuando}, when the already scheduled rate takes effect.`)
    : E2("Se aplica a los pedidos nuevos desde ahora. Los que ya van en camino se pagan como se ofrecieron.", "It applies to new orders from now on. Orders already on their way are paid as they were offered.");
  const guardar = (): Confirmar => ({ titulo: E2(`Guardar la tarifa de ${vista.ciudad.nombre}`, `Save ${vista.ciudad.nombre}'s rate`), cta: E2("Guardar", "Save"), sub: aviso,
    plantillas: [E2("Subió la gasolina", "Gas prices went up"), E2("Más repartidores en línea que pedidos", "More drivers online than orders"), E2("Pocos repartidores para la demanda", "Too few drivers for the demand")],
    nota: "interna", hacer: ((dos) => (m) => dos((ok) => conRedAdm(() => tarifaGuardar(vista.ciudad.id, R, zona !== zonaGuardada ? zona : null, m, vista.ultima, programar && !vista.programada ? desdeTxt : null, vista.programada?.id ?? null, picosEd, zonasEd ? leerZonas(zonasEd) : null, ok), E2("", "x") === "x")))(confirmaAlRepetir()) });
  const alternarMal = (): Confirmar => vista.malTiempo.prendido
    ? { titulo: E2("Apagar el mal tiempo", "Turn off bad weather"), cta: E2("Apagar", "Turn off"), sub: E2("Los viajes que se coticen desde ahora ya no llevan el extra.", "Trips quoted from now on no longer carry the extra."), plantillas: [E2("Ya paró la lluvia", "The rain stopped")], nota: "interna", hacer: (m) => tarifaMalTiempo(vista.ciudad.id, false, "0", m) }
    : { titulo: E2("Prender el mal tiempo", "Turn on bad weather"), cta: E2("Prender", "Turn on"), sub: E2("Suma el extra a los viajes que se coticen desde ahora, hasta la hora que digas (de 1 a 24 horas).", "Adds the extra to trips quoted from now on, until the time you say (1 to 24 hours)."),
      valor: { k: E2("HORAS QUE DURA (1 A 24)", "HOURS IT LASTS (1 TO 24)"), ini: "4", max: 14 }, plantillas: [E2("Nieve en la tarde", "Snow this afternoon"), E2("Lluvia fuerte", "Heavy rain")], nota: "interna", hacer: (m, _e, v) => tarifaMalTiempo(vista.ciudad.id, true, v, m) };
  const anular = (): Confirmar => ({ titulo: E2("Anular la tarifa programada", "Cancel the scheduled rate"), cta: E2("Anular", "Cancel"), peligro: true, sub: E2("No entra en vigor y sigue la que ya valía. Queda en el historial.", "It doesn't take effect and the current one stays. It stays in the history."),
    plantillas: [E2("Se programó por error", "Scheduled by mistake")], nota: "interna", hacer: (m) => tarifaAnular(vista.ciudad.id, vista.programada!.id, m) });

  // ── Quién paga el viaje (encargo «paga»): elegir el modo y, si cubre hasta un monto, cuánto; luego el motivo ──
  const MP = MODO_PAGA(E2), vigente = paga?.vigente ?? null;
  const pagaTexto = (m: ModoPaga, tope: number) => (m === "split" ? E2(`El negocio cubre hasta ${dinero(tope)}`, `The business covers up to ${dinero(tope)}`) : MP[m].t);
  // Hasta que un pedido lo lleve un independiente, esto no cobra ni resta nada: la pantalla lo dice (quien lo encienda quita la nota).
  const pagaAunNo: Bloque = { type: "note", tone: "info", icon: "info", t: E2("Se aplica cuando los pedidos de comida y del mercado los lleven repartidores independientes de To'Latino. Hoy no se cobra ni se resta nada.", "It applies once food and market orders are carried by To'Latino independent drivers. Today nothing is charged or deducted.") };
  const abrirPaga = () => { if (!vigente) return; setPagaSel(vigente.modo); setTopeTxt(vigente.modo === "split" ? dec(vigente.topeCents / 100) : ""); };
  const guardarPaga = (m: ModoPaga): Confirmar => ({ titulo: E2(`Quién paga el viaje en ${vista.ciudad.nombre}`, `Who pays for the trip in ${vista.ciudad.nombre}`), cta: E2("Guardar", "Save"),
    sub: E2("Aplica a los pedidos que se coticen desde ahora. Los pedidos ya hechos se quedan como estaban.", "It applies to orders quoted from now on. Orders already placed stay as they were."),
    plantillas: [E2("Acuerdo con los negocios de la ciudad", "Agreement with the city's businesses"), E2("Promoción de delivery gratis", "Free delivery promotion")], nota: "interna",
    hacer: ((dos) => (mot) => dos((ok) => conRedAdm(() => pagaGuardar(vista.ciudad.id, m, topeTxt, mot, vigente?.id ?? null, ok), E2("", "x") === "x")))(confirmaAlRepetir()) });
  if (pagaSel && !conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <PanelBloques bloques={[
        { type: "head", eye: E2("TARIFAS · QUIÉN PAGA EL VIAJE", "RATES · WHO PAYS FOR THE TRIP"), t: vista.ciudad.nombre, onBack: () => setPagaSel(null), h1: desk ? 26 : 22,
          s: E2("En los pedidos de comida y del mercado que lleva un repartidor independiente. Al repartidor se le paga lo mismo.", "On food and market orders carried by an independent driver. The driver is paid the same.") },
        { type: "chips", k: E2("QUIÉN PAGA", "WHO PAYS"), items: (["customer", "business", "split"] as ModoPaga[]).map((m) => ({ l: MP[m].t, v: pagaSel === m ? "selected" : "filter", onClick: () => setPagaSel(m) })) },
        { type: "note", tone: "info", icon: "info", t: MP[pagaSel].s }, pagaAunNo,
        ...(pagaSel === "split" ? [cajaDinero(E2, { k: E2("LO QUE CUBRE EL NEGOCIO POR VIAJE (DE $0 A $50)", "WHAT THE BUSINESS COVERS PER TRIP ($0 TO $50)"), val: topeTxt, cero: true, max: 50, help: E2("Si el viaje cuesta menos, el negocio paga solo el viaje.", "If the trip costs less, the business pays only the trip."), onChange: (v: string) => setTopeTxt(v) })] : []),
        { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", off: pagaSel === "split" && !(centavosDe(topeTxt) <= 5000), onClick: () => setConf(guardarPaga(pagaSel)) }] },
      ]} />
      <Toast t={toast} desk={desk} />
    </div>);
  // ── Editores (10 dic, W4): las ventanas de hora pico y las zonas, compuestos con los bloques del sistema (chips, campos, filas); lo que falta (un mapa para dibujar el polígono, un selector de horas) va al informe ──
  const abrirEditor = (que: "picos" | "zonas") => {
    if (que === "picos") setPicosEd((p) => p ?? vista.picos.map((x) => ({ dias: [...x.dias], desde: x.desde, hasta: x.hasta })));
    else setZonasEd((z) => z ?? vista.zonas.map(zonaEdDe));
    setEditor(que);
  };
  if (editor === "picos" && picosEd) {
    const D = DIAS(E2), mal = picosEd.some((p) => !picoOk(p));
    const poner = (i: number, f: Partial<PicoIn>) => setPicosEd((a) => (a ?? []).map((p, j) => (j === i ? { ...p, ...f } : p)));
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }} data-editor="picos">
        <PanelBloques bloques={[
          { type: "head", eye: E2("TARIFAS · HORAS PICO", "RATES · PEAK HOURS"), t: vista.ciudad.nombre, onBack: () => setEditor(null), h1: desk ? 26 : 22,
            s: E2("Las ventanas en que se suma el extra de hora pico. Escribe la hora de 24 h (por ejemplo 17:00); una ventana que pasa de la medianoche (22:00 a 02:00) se guarda partida en dos y se ve unida.", "The windows when the peak-hours extra is added. Write the 24-hour time (for example 17:00); a window past midnight (22:00 to 02:00) is saved as two and shown as one.") },
          ...picosEd.flatMap((p, i): Bloque[] => [
            { type: "group", k: E2(`VENTANA ${i + 1}`, `WINDOW ${i + 1}`), first: i === 0 },
            { type: "chips", k: E2("DÍAS", "DAYS"), items: D.map((l, d) => ({ l, v: p.dias.includes(d) ? "selected" : "filter", onClick: () => poner(i, { dias: p.dias.includes(d) ? p.dias.filter((x) => x !== d) : [...p.dias, d].sort((a, b) => a - b) }) })) },
            { type: "field", k: E2("DESDE (HH:MM)", "FROM (HH:MM)"), val: p.desde, onChange: (v: string) => poner(i, { desde: v.slice(0, 5) }), im: "numeric", max: 5, ph: "17:00" },
            { type: "field", k: E2("HASTA (HH:MM)", "TO (HH:MM)"), val: p.hasta, onChange: (v: string) => poner(i, { hasta: v.slice(0, 5) }), im: "numeric", max: 5, ph: "21:00" },
            ...(!picoOk(p) ? [{ type: "note" as const, tone: "warn" as const, icon: "warning", t: E2("Elige al menos un día y escribe las dos horas como 17:00 (distintas).", "Choose at least one day and write both times like 17:00 (different).") }] : []),
            { type: "acts", items: [{ l: E2("Quitar esta ventana", "Remove this window"), v: "secondary", icon: "ban", onClick: () => setPicosEd((a) => (a ?? []).filter((_, j) => j !== i)) }] },
          ]),
          { type: "acts", items: [
            ...(picosEd.length < 12 ? [{ l: E2("Agregar una ventana", "Add a window"), v: "secondary", icon: "plus", onClick: () => setPicosEd((a) => [...(a ?? []), { dias: [5, 6], desde: "17:00", hasta: "21:00" }]) }] : []),
            { l: E2("Listo", "Done"), v: "action", off: mal, onClick: () => setEditor(null) },
            { l: E2("Descartar lo editado", "Discard edits"), v: "secondary", onClick: () => { setPicosEd(null); setEditor(null); } }] },
        ]} />
        <Toast t={toast} desk={desk} />
      </div>);
  }
  if (editor === "zonas" && zonasEd) {
    const mal = leerZonas(zonasEd) === null;
    const poner = (i: number, f: Partial<ZonaEd>) => setZonasEd((a) => (a ?? []).map((z, j) => (j === i ? { ...z, ...f } : z)));
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }} data-editor="zonas">
        <PanelBloques bloques={[
          { type: "head", eye: E2("TARIFAS · ZONAS", "RATES · ZONES"), t: vista.ciudad.nombre, onBack: () => setEditor(null), h1: desk ? 26 : 22,
            s: E2("Cada zona con su propio extra. El contorno son los puntos de las esquinas, uno por línea, como «40.958, -75.972» (latitud, longitud), mínimo 3.", "Each zone with its own extra. The outline is the corner points, one per line, like “40.958, -75.972” (latitude, longitude), at least 3.") },
          ...zonasEd.flatMap((z, i): Bloque[] => [
            { type: "group", k: E2(`ZONA ${i + 1}`, `ZONE ${i + 1}`), first: i === 0 },
            { type: "field", k: E2("NOMBRE", "NAME"), val: z.nombre, onChange: (v: string) => poner(i, { nombre: v.slice(0, 40) }), max: 40 },
            cajaDinero(E2, { k: E2("EXTRA EN DÓLARES (DE 0 A 20)", "EXTRA IN DOLLARS (0 TO 20)"), val: z.extra, cero: true, onChange: (v: string) => poner(i, { extra: v }) }),
            { type: "field", k: E2("CONTORNO (UN PUNTO POR LÍNEA)", "OUTLINE (ONE POINT PER LINE)"), val: z.puntos, onChange: (v: string) => poner(i, { puntos: v.slice(0, 4000) }), area: true, rows: 5 },
            { type: "acts", items: [{ l: E2("Quitar esta zona", "Remove this zone"), v: "secondary", icon: "ban", onClick: () => setZonasEd((a) => (a ?? []).filter((_, j) => j !== i)) }] },
          ]),
          ...(mal ? [{ type: "note" as const, tone: "warn" as const, icon: "warning", t: E2("Cada zona pide un nombre, un extra como 2.50 y al menos 3 puntos «latitud, longitud».", "Each zone needs a name, an extra like 2.50 and at least 3 “latitude, longitude” points.") }] : []),
          { type: "acts", items: [
            ...(zonasEd.length < 8 ? [{ l: E2("Agregar una zona", "Add a zone"), v: "secondary", icon: "plus", onClick: () => setZonasEd((a) => [...(a ?? []), { nombre: "", extra: "2.00", puntos: "" }]) }] : []),
            { l: E2("Listo", "Done"), v: "action", off: mal, onClick: () => setEditor(null) },
            { l: E2("Descartar lo editado", "Discard edits"), v: "secondary", onClick: () => { setZonasEd(null); setEditor(null); } }] },
        ]} />
        <Toast t={toast} desk={desk} />
      </div>);
  }
  if (conf) return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}><ConfirmarMotivo objeto={vista.ciudad.nombre} c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => hecho(r.mensaje ?? E2("Listo.", "Done."))} /><Toast t={toast} desk={desk} /></div>;
  if (revisar) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <PanelBloques bloques={[{ type: "rows", k: E2("LO QUE CAMBIA", "WHAT CHANGES"), items: cambios.map((c) => ({ key: c.k, t: c.t, compact: true })) }, { type: "note", tone: "info", icon: "info", t: aviso },
        ...(vista.programada ? [] : [{ type: "chips" as const, k: E2("CUÁNDO EMPIEZA", "WHEN IT STARTS"), items: [{ l: E2("Desde ahora", "From now"), v: !programar ? "selected" : "filter", onClick: () => setProgramar(false) }, { l: E2("Programarla", "Schedule it"), v: programar ? "selected" : "filter", onClick: () => setProgramar(true) }] },
          ...(programar ? [{ type: "field" as const, k: E2("FECHA Y HORA DE LA CIUDAD (AAAA-MM-DD HH:MM)", "CITY DATE AND TIME (YYYY-MM-DD HH:MM)"), val: desdeTxt, onChange: (v: string) => setDesdeTxt(v.slice(0, 16)), im: "numeric", max: 16, ph: "2026-12-20 14:30", help: E2("Hasta 90 días adelante. La hora es la de la ciudad.", "Up to 90 days ahead. The time is the city's.") }] : [])])]} />
      <ConfirmarMotivo objeto={vista.ciudad.nombre} c={guardar()} desk={desk} onBack={() => setRevisar(false)} onDone={(r) => hecho(r.mensaje ?? E2("Tarifa guardada · ya la ven los repartidores", "Rate saved · drivers see it now"))} />
      <Toast t={toast} desk={desk} />
    </div>);

  // ── Una fila: punto en lo cambiado, nombre, nota, interruptor y paso ──
  const picoTxt = vista.picos.length ? vista.picos.map((p) => `${hora12(p.desde)}–${hora12(p.hasta)}${p.dias.length === 7 ? "" : ` (${p.dias.map((d) => DIAS(E2)[d]).join(", ")})`}`).join(en ? " and " : " y ") : E2("Todavía no hay ventanas de hora pico", "No peak windows yet");
  const zonaTxt = vista.zonas.length ? vista.zonas.map((z) => `${z.nombre}${vista.zonas.length > 1 ? ` +${dinero(z.extraCents)}` : ""}`).join(", ") : E2("Todavía no hay una zona dibujada", "No zone drawn yet");
  const fila = (c: Campo, i: number) => {
    const esZona = c.k === "zone_cents", esLluvia = c.sw === "mal_tiempo";
    const on = esLluvia ? vista.malTiempo.prendido : c.sw ? !!rr[c.sw] : true;
    const valor = esZona ? zona : (rr[c.k] as number);
    const cambiado = esZona ? zona !== zonaGuardada : esLluvia ? rr[c.k] !== gg[c.k] : rr[c.k] !== gg[c.k] || (!!c.sw && rr[c.sw] !== gg[c.sw]);
    const sub = c.k === "peak_cents" ? picoTxt : esZona ? zonaTxt : E2(c.sEs, c.sEn);
    const paso = esZona ? moverZona : (p: number) => mover(c.k, p);
    const sinPaso = esZona && (zona === null || !!zonasEd);
    return (
      <div key={c.k} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "11px 0", borderTop: i ? "1px solid rgba(11,14,18,.07)" : "none" }}>
        <span aria-hidden style={{ width: 6, height: 6, borderRadius: 99, background: cambiado ? "var(--tl-signal)" : "transparent", flex: "none" }} data-cambiado={cambiado ? "1" : "0"} />
        <div style={{ flex: "1 1 90px", minWidth: 0 }}><div style={{ font: "700 14px/1.3 Manrope,sans-serif", color: on ? undefined : "rgba(11,14,18,.6)" }}>{E2(c.es, c.en)}</div>{sub ? <div style={{ marginTop: 2, font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{sub}</div> : null}</div>
        {c.sw ? <button type="button" role="switch" aria-checked={on} aria-label={E2(c.es, c.en)} disabled={esLluvia ? !(on ? vista.puedeApagarMalTiempo : puede) : !puede || (esZona && vista.zonas.length === 0 && !zonasEd?.length)}
          onClick={() => (esLluvia ? setConf(alternarMal()) : interruptor(c.sw!))} style={{ width: 40, height: 24, borderRadius: 99, border: 0, padding: 0, background: on ? "var(--tl-open)" : "rgba(11,14,18,.18)", position: "relative", flex: "none", cursor: (esLluvia && on ? vista.puedeApagarMalTiempo : puede) ? "pointer" : "default", transition: "background .15s" }}>
          <span style={{ position: "absolute", top: 3, left: on ? 19 : 3, width: 18, height: 18, borderRadius: 99, background: "var(--tl-white)", boxShadow: "0 1px 3px rgba(11,14,18,.3)", transition: "left .15s" }} /></button> : null}
        {!sinPaso && valor !== null ? <div style={{ opacity: on || esLluvia ? 1 : 0.7 }}><QtyStepper value={fmt(c.k, valor)} size="sm" decLabel={`${E2(c.es, c.en)} −`} incLabel={`${E2(c.es, c.en)} +`} onDec={() => puede && (on || esLluvia) && paso(-c.paso)} onInc={() => puede && (on || esLluvia) && paso(c.paso)} /></div> : null}
        {puede && (c.k === "peak_cents" || esZona) ? <Button variant="secondary" size="sm" onClick={() => abrirEditor(c.k === "peak_cents" ? "picos" : "zonas")}>{c.k === "peak_cents" ? E2("Ventanas", "Windows") : E2("Zonas", "Zones")}</Button> : null}
      </div>);
  };
  const tarjeta = (t: (typeof TARJETAS)[number]) => (
    <div key={t.es} style={{ background: "var(--tl-white)", borderRadius: 20, border: "1px solid rgba(11,14,18,.08)", padding: "6px 16px 8px" }}>
      <div style={{ padding: "12px 0 6px", font: "800 17px Sora,sans-serif", letterSpacing: "-.02em" }}>{E2(t.es, t.en)}</div>
      {t.filas.map(fila)}
      {t.nota ? <div style={{ padding: "8px 0 6px", borderTop: "1px solid rgba(11,14,18,.07)", font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{E2("Estos montos también piden «Transacciones › aprobar». Se aplican a los cobros que se pidan desde ahora.", "These amounts also need “Transactions › approve”. They apply to cash-outs requested from now on.")}</div> : null}
      {t.es === "Lo que gana el independiente" ? <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderTop: "1px solid rgba(11,14,18,.07)" }}><span style={{ width: 6, height: 6, flex: "none" }} />
        <div style={{ flex: 1 }}><div style={{ font: "700 14px/1.3 Manrope,sans-serif" }}>{E2("Propina", "Tip")}</div><div style={{ marginTop: 2, font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{E2("100% del repartidor", "100% to the driver")}</div></div><Tag tone="signal">{E2("SIEMPRE", "ALWAYS")}</Tag></div> : null}
    </div>);
  const historial = (
    <div style={{ background: "var(--tl-white)", borderRadius: 20, border: "1px solid rgba(11,14,18,.08)", padding: "6px 16px 8px" }}>
      <div style={{ padding: "12px 0 6px", font: "800 17px Sora,sans-serif", letterSpacing: "-.02em" }}>{E2("Historial", "History")}</div>
      {vista.historial.map((h, i) => {
        const que = h.anulada ? E2("Se anuló la tarifa programada", "The scheduled rate was canceled") : h.inicial ? E2(`Tarifa inicial de ${vista.ciudad.nombre}`, `Initial rate for ${vista.ciudad.nombre}`)
          : (h.cambios.length ? h.cambios.slice(0, 2).map((c) => (typeof c.despues === "boolean" ? `${nombre(c.k)} · ${fmt(c.k, c.despues)}` : `${nombre(c.k)} ${fmt(c.k, c.antes)} → ${fmt(c.k, c.despues)}`)).join(" · ") + (h.cambios.length > 2 ? ` · +${h.cambios.length - 2}` : "") : E2("Zona u horas pico", "Zone or peak hours"));
        return (
          <div key={h.id} style={{ display: "flex", gap: 12, padding: "11px 0", borderTop: i ? "1px solid rgba(11,14,18,.07)" : "none" }}>
            <span style={{ width: 28, height: 28, borderRadius: 9, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 10px Sora,sans-serif", flex: "none" }}>{h.quien.slice(0, 2).toUpperCase()}</span>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 13.5px/1.35 Manrope,sans-serif" }}>{que}{h.programada ? <span style={{ marginLeft: 8 }}><Tag tone="signal">{E2("PROGRAMADA", "SCHEDULED")}</Tag></span> : null}</div>
              <div style={{ marginTop: 2, font: "600 12px Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{h.motivo} · {h.quien}</div></div>
            <span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".06em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap" }}>{h.cuando.slice(5)}</span>
          </div>);
      })}
    </div>);
  // ── El simulador: lo que se ve sale de la respuesta de la base ──
  const pill = (on: boolean) => ({ background: on ? "var(--tl-white)" : "rgba(255,255,255,.08)", color: on ? "var(--tl-ink)" : "var(--tl-white)" });
  const chip = (l: string, on: boolean, f: () => void, borde = false) => <button key={l} type="button" aria-pressed={on} onClick={f} style={{ padding: "7px 12px", borderRadius: 999, border: borde ? "1px solid rgba(255,255,255,.25)" : 0, ...pill(on), font: "700 12px Manrope,sans-serif", cursor: "pointer", minHeight: 32 }}>{l}</button>;
  const LIN: Record<string, (l: Simulado["lineas"][number]) => string> = {
    base: () => E2("Por entrega", "Per delivery"), miles: (l) => E2(`Por millas · ${l.miles} mi × ${dinero(l.rate_cents ?? 0)}`, `Per mile · ${l.miles} mi × ${dinero(l.rate_cents ?? 0)}`),
    minutes: (l) => E2(`Por minutos · ${l.minutes} min × ${dinero(l.rate_cents ?? 0)}`, `Per minute · ${l.minutes} min × ${dinero(l.rate_cents ?? 0)}`), peak: () => E2("Hora pico", "Peak hours"),
    zone: () => E2(`Zona ${vista.zonas[0]?.nombre ?? ""}`.trim(), `${vista.zonas[0]?.nombre ?? ""} zone`.trim()), rain: () => E2("Mal tiempo", "Bad weather"), floor: () => E2("Para llegar al mínimo", "To reach the minimum") };
  const n = sim?.nueva, perd = n ? n.margenCents < 0 : false;
  const simulador = (
    <div style={{ background: "var(--tl-ink)", color: "var(--tl-white)", borderRadius: 22, padding: 18, display: "flex", flexDirection: "column", gap: 14 }} data-simulador="1">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".16em", color: "rgba(255,255,255,.6)" }}>{E2("SIMULADOR · UN VIAJE", "SIMULATOR · ONE TRIP")}</span>{sucio ? <span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".1em", color: "var(--tl-pro)" }}>{E2("CON TUS CAMBIOS", "WITH YOUR CHANGES")}</span> : null}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span style={{ font: "600 12px Manrope,sans-serif", color: "rgba(255,255,255,.65)" }}>{E2("Distancia", "Distance")}</span><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[1, 3, 5, 8].map((v) => chip(`${v} mi`, mi === v, () => setMi(v)))}</div></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span style={{ font: "600 12px Manrope,sans-serif", color: "rgba(255,255,255,.65)" }}>{E2("Pedido", "Order")}</span><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[1500, 3000, 5000].map((v) => chip(E2(`Pedido $${v / 100}`, `Order $${v / 100}`), sub === v, () => setSub(v)))}</div></div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {R.peak_on ? chip(`${ex.peak ? "✓ " : ""}${E2("Hora pico", "Peak hours")}`, ex.peak, () => setEx((x) => ({ ...x, peak: !x.peak })), true) : null}
        {R.zone_on && vista.zonas.length ? chip(`${ex.zone ? "✓ " : ""}${E2(`Zona ${vista.zonas[0]!.nombre}`, `${vista.zonas[0]!.nombre} zone`)}`, ex.zone, () => setEx((x) => ({ ...x, zone: !x.zone })), true) : null}
        {chip(`${ex.rain ? "✓ " : ""}${E2("Mal tiempo", "Bad weather")}`, ex.rain, () => setEx((x) => ({ ...x, rain: !x.rain })), true)}
      </div>
      {simErr ? <div role="alert" style={{ font: "600 12.5px Manrope,sans-serif", color: "var(--tl-ds-fde8e6)" }}>{simErr}</div> : null}
      <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.12)" }}>
        <div style={{ font: "700 9px 'JetBrains Mono',monospace", letterSpacing: ".14em", color: "rgba(255,255,255,.6)" }}>{E2("EL REPARTIDOR GANA", "THE DRIVER EARNS")}</div>
        <div style={{ marginTop: 6, display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}><span data-sim="total" style={{ font: "800 34px/1 Sora,sans-serif", letterSpacing: "-.04em" }}>{n ? dinero(n.totalCents) : "—"}</span><span style={{ font: "600 12.5px Manrope,sans-serif", color: "var(--tl-signal)" }}>{E2("+ su propina", "+ their tip")}</span>
          {sucio && sim?.actual ? <span style={{ marginLeft: "auto", font: "700 12px 'JetBrains Mono',monospace", color: "rgba(255,255,255,.55)", textDecoration: "line-through" }}>{dinero(sim.actual.totalCents)}</span> : null}</div>
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 5 }}>{n?.lineas.map((l, i) => <div key={`${l.k}${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, font: "600 12.5px Manrope,sans-serif", color: "rgba(255,255,255,.8)" }}><span>{LIN[l.k]?.(l) ?? l.k}</span><span style={{ fontFamily: "'JetBrains Mono',monospace" }}>{dinero(l.cents)}</span></div>)}</div>
      </div>
      <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.12)", display: "flex", flexDirection: "column", gap: 5, font: "600 12.5px Manrope,sans-serif", color: "rgba(255,255,255,.8)" }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}><span>{E2("El cliente paga de delivery", "The customer pays for delivery")}</span><span data-sim="fee" style={{ fontFamily: "'JetBrains Mono',monospace" }}>{n ? dinero(n.cargoCents) : "—"}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between" }}><span>{E2("Cargo de servicio", "Service fee")}</span><span style={{ fontFamily: "'JetBrains Mono',monospace" }}>{n ? dinero(n.servicioCents) : "—"}</span></div>
      </div>
      <div style={{ padding: "12px 14px", borderRadius: 14, background: perd ? "rgba(192,57,43,.22)" : "rgba(0,229,196,.14)", display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ flex: 1 }}><div style={{ font: "700 9px 'JetBrains Mono',monospace", letterSpacing: ".14em", color: perd ? "var(--tl-ds-fde8e6)" : "var(--tl-signal)" }}>{perd ? E2("TO’LATINO PIERDE", "TO’LATINO LOSES") : E2("TO’LATINO GANA", "TO’LATINO EARNS")}</div>
          <div style={{ marginTop: 4, font: "600 12px Manrope,sans-serif", color: perd ? "var(--tl-ds-fde8e6)" : "var(--tl-signal)" }}>{perd ? E2("En este viaje To’Latino pone dinero", "On this trip To’Latino puts in money") : E2("Lo que queda después de pagarle al repartidor", "What's left after paying the driver")}</div></div>
        <span data-sim="margen" style={{ font: "800 22px Sora,sans-serif", color: perd ? "var(--tl-ds-fde8e6)" : "var(--tl-signal)" }}>{n ? `${perd ? "−" : ""}${dinero(Math.abs(n.margenCents))}` : "—"}</span>
      </div>
    </div>);

  const notas: Bloque[] = [];
  if (!vista.ciudad.abierta) notas.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esta ciudad todavía no está abierta: su tarifa no se edita.", "This city isn't open yet: its rate can't be edited.") });
  if (!vista.ciudad.abierta && vista.malTiempo.prendido && vista.puedeApagarMalTiempo) notas.push({ type: "note", tone: "info", icon: "info", t: E2("El mal tiempo sigue prendido en esta ciudad: aunque no esté abierta, lo puedes apagar.", "Bad weather is still on in this city: even if it isn't open, you can turn it off.") });
  else if (!puede) notas.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol puede ver las tarifas pero no cambiarlas (hace falta «Planes › aprobar»).", "Your role can see the rates but not change them (it needs “Plans › approve”).") });
  if (vista.programada) notas.push({ type: "note", tone: "info", icon: "clock", t: E2(`Hay una tarifa programada para el ${vista.programada.cuando}. Lo que cambies aquí empieza ese día.`, `A rate is scheduled for ${vista.programada.cuando}. What you change here starts that day.`),
    cta: puede ? E2("Anular la programada", "Cancel the scheduled one") : undefined, onCta: puede ? () => setConf(anular()) : undefined });
  const bloquePaga: Bloque[] = !vigente || !paga ? [] : [{ type: "rows", k: E2("QUIÉN PAGA EL VIAJE DEL INDEPENDIENTE · PEDIDOS", "WHO PAYS FOR THE INDEPENDENT'S TRIP · ORDERS"), items: [
    { key: "paga", icon: "truck", t: pagaTexto(vigente.modo, vigente.topeCents), s: vigente.id ? `${MP[vigente.modo].s} · ${vigente.quien ?? "—"} · ${vigente.cuando ?? ""} · ${vigente.motivo ?? ""}` : MP[vigente.modo].s,
      tag: vigente.id ? undefined : E2("DE FÁBRICA", "DEFAULT"), tone: "neutral", chev: paga.puedeCambiar, onClick: paga.puedeCambiar ? abrirPaga : undefined },
    ...paga.historial.slice(1, 4).map((h) => ({ key: `paga-${h.id}`, compact: true, t: `${h.cuando ?? ""} · ${pagaTexto(h.modo, h.topeCents)}`, s: `${h.quien ?? "—"} · ${h.motivo ?? ""}` })),
  ] }, pagaAunNo];
  const cuerpo = (
    <div style={{ display: "grid", gridTemplateColumns: desk ? "minmax(0,1fr) 340px" : "minmax(0,1fr)", gap: 16, alignItems: "start" }}>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>{TARJETAS.map(tarjeta)}{historial}</div>
      <div style={{ minWidth: 0, position: desk ? "sticky" : "static", top: 16, display: "flex", flexDirection: "column", gap: 12 }}>{simulador}</div>
    </div>);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingBottom: sucio ? (desk ? 84 : 150) : 0 }}>
      <PanelBloques bloques={[...cab, ...notas, ...bloquePaga, { type: "pieza", el: cuerpo }]} h1={desk ? 26 : 22} />
      {sucio && puede ? (
        <div role="region" aria-label={E2("Cambios sin guardar", "Unsaved changes")} style={{ position: "fixed", left: 0, right: 0, bottom: desk ? 0 : 74, zIndex: 40, padding: "12px 16px", background: "var(--tl-white)", borderTop: "1px solid rgba(11,14,18,.1)", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 140, font: "700 13.5px Manrope,sans-serif" }}>{E2(`${cambios.length} ${cambios.length === 1 ? "cambio sin guardar" : "cambios sin guardar"}`, `${cambios.length} unsaved ${cambios.length === 1 ? "change" : "changes"}`)}</span>
          <Button variant="ghost" size="md" onClick={() => { setR(guardada); setZona(zonaGuardada); setPicosEd(null); setZonasEd(null); setProgramar(false); setDesdeTxt(""); }}>{E2("Descartar", "Discard")}</Button>
          <Button variant="primary" size="md" onClick={() => setRevisar(true)}>{E2("Revisar y guardar", "Review and save")}</Button>
        </div>) : null}
      <Toast t={toast} desk={desk} />
    </div>);
}
