"use client";
/* 9w-11 · El link de la otra persona (diseño R-002: Envio-Link.dc.html, teléfono). Sin sesión. Quién lo manda, qué es, confirmar dirección y hora si se la
   dejaron, el código, el repartidor (nombre corto y carro, solo con el tramo en curso), el estado y, al final de un Mandao, invitar a bajar la app. No
   muestra teléfonos, ni la dirección del otro, ni el precio si no le toca pagar (todo eso lo recorta el servidor, lib/reparto-envios.ts › vistaLink). Se
   pone al día solo mientras el viaje sigue. Compuesto con las piezas del sistema (Icon, Button, Chip, Tag, OrderTracker). */
import { abrirTelefono, refrescar, sinRed } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ComponentType, type CSSProperties } from "react";
import { DireccionCampo, type ValorDir } from "@/app/_dir/DireccionCampo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import type { Estado, VistaLink } from "@/lib/reparto-envios";
import { lkAbrir, lkConfirmar, lkLlamar as lkLlamarSinRed } from "./acciones";
// QA4 · Sin conexión una acción del servidor lanza y la pantalla caía: «Llamar» devuelve el «no» de siempre con palabras claras.
const lkLlamar = async (...a: Parameters<typeof lkLlamarSinRed>): ReturnType<typeof lkLlamarSinRed> => { try { return await lkLlamarSinRed(...a); } catch { return { ok: false, msg: { es: "No hay conexión. Intenta otra vez.", en: "No connection. Try again." } }; } };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, Tag, OrderTracker } = UI as unknown as Record<"Icon" | "Button" | "Chip" | "Tag" | "OrderTracker", ComponentType<any>>;
const MONO = "'JetBrains Mono',monospace", SORA = "Sora,sans-serif", LINE = "1px solid var(--tl-line)";
const K: CSSProperties = { font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-text-3)" };
const caja: CSSProperties = { background: "var(--tl-white)", borderRadius: 18, border: "1px solid var(--tl-line-strong)", padding: "4px 14px" };
const input: CSSProperties = { height: 46, minHeight: 44, borderRadius: 13, border: "1px solid var(--tl-line-strong)", padding: "0 14px", font: "600 14px Manrope,sans-serif", width: "100%", boxSizing: "border-box", color: "var(--tl-ink)", background: "var(--tl-white)" };
const TERMINAL: Estado[] = ["delivered", "returned", "cancelled"];
const VENTANAS = [10, 12, 14, 16];
const ventana = (h: number) => `${h % 12 || 12}${h < 12 ? " AM" : ""}–${(h + 2) % 12 || 12} ${h + 2 < 12 ? "AM" : "PM"}`;
/* El día y la hora son los de la ciudad del envío (v.tz, del servidor). */
const isoEn = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
const horaEn = (tz: string, d: Date = new Date()) => Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: tz }).format(d)) % 24;
const ini = (n: string) => n.split(/\s+/).map((x) => x[0] ?? "").join("").slice(0, 2).toUpperCase();

export function EnvioLink({ es, token, v, porAbrir = false, llamarEn, espera = null }: { es: boolean; token: string; v: VistaLink | null; porAbrir?: boolean; llamarEn: string[]; espera?: { es: string; en: string } | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), [pend, start] = useTransition();
  const [dir, setDir] = useState<ValorDir>({ calle: "", zip: "", lugar: null, estado: null, origen: null, pin: null, calidad: null });
  const [apto, setApto] = useState(""), [notas, setNotas] = useState(""), [dia, setDia] = useState(""), [hora, setHora] = useState(0), [aviso, setAviso] = useState(""), [err, setErr] = useState("");
  const tramo = v ? v.tramos.find((t) => !TERMINAL.includes(t.estado)) ?? v.tramos[v.tramos.length - 1] ?? null : null;
  const vivo = !!v && !!tramo && !TERMINAL.includes(tramo.estado);
  useEffect(() => {
    if (!vivo) return;
    const i = setInterval(() => { if (document.visibilityState === "visible") refrescar(router); }, 3000);
    return () => clearInterval(i);
  }, [vivo, router]);
  // 9w-12c · El link libre se ata desde AQUÍ (el navegador de la persona, con la página a la vista), nunca con el GET: una vista previa no lo gasta.
  const [abriendo, setAbriendo] = useState(porAbrir && !v), [noAbre, setNoAbre] = useState(false), [esperar, setEsperar] = useState(espera);
  useEffect(() => {
    if (!abriendo) return;
    let hecho = false;
    const abrir = () => {
      if (hecho || document.visibilityState !== "visible") return;
      hecho = true;
      void lkAbrir(token).then((r) => { if (r.ok) refrescar(router); else { setNoAbre(true); if (r.espera) setEsperar(r.espera); } }).catch(() => setNoAbre(true)).finally(() => setAbriendo(false));
    };
    abrir();
    document.addEventListener("visibilitychange", abrir);
    return () => document.removeEventListener("visibilitychange", abrir);
  }, [abriendo, token, router]);
  const toast = (t: string) => { setAviso(t); window.setTimeout(() => setAviso(""), 3200); };
  // 9w-12o1 (B8) · El PIN del último «Llamar» (lo da el servidor): junto al botón, por si To'Latino lo pide al marcar.
  const [pinLl, setPinLl] = useState<{ tramo: string; pin: string } | null>(null);
  const marco = (kids: React.ReactNode) => <main data-pantalla="envio-link" style={{ minHeight: "100dvh", background: "var(--tl-paper)", color: "var(--tl-ink)", fontFamily: "Manrope,sans-serif" }}><div style={{ maxWidth: 480, margin: "0 auto", padding: "20px 16px 40px", display: "flex", flexDirection: "column", gap: 12 }}>{kids}</div></main>;

  if (!v && porAbrir && !noAbre) return marco(<div data-estado="abriendo" style={{ ...caja, padding: 24, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
    <Icon name="clock" size={30} color="var(--tl-text-3)" /><h1 style={{ margin: 0, font: `800 20px ${SORA}` }}>{E2("Abriendo tu link…", "Opening your link…")}</h1>
    <p style={{ margin: 0, font: "600 13.5px/1.5 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Este link queda guardado en este teléfono.", "This link stays saved on this phone.")}</p></div>);
  // 9w-12j3 · El tope por conexión (lib/link-ip.ts) lo dice tal cual: no es que el link no sirva, es que esta conexión intentó demasiado.
  if (!v && esperar) return marco(<div data-estado="espera" style={{ ...caja, padding: 24, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
    <Icon name="clock" size={30} color="var(--tl-text-3)" /><h1 style={{ margin: 0, font: `800 20px ${SORA}` }}>{E2("Espera antes de intentar otra vez", "Wait before trying again")}</h1>
    <p style={{ margin: 0, font: "600 13.5px/1.5 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{es ? esperar.es : esperar.en}</p></div>);
  if (!v || !tramo) return marco(<div data-estado="no-abre" style={{ ...caja, padding: 24, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
    <Icon name="lock" size={30} color="var(--tl-text-3)" /><h1 style={{ margin: 0, font: `800 20px ${SORA}` }}>{E2("Este link ya no abre", "This link no longer opens")}</h1>
    <p style={{ margin: 0, font: "600 13.5px/1.5 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Pídele a quien te lo mandó que te lo vuelva a enviar.", "Ask whoever sent it to you to send it again.")}</p></div>);

  const mandao = v.servicio === "mandao";
  const cosa = v.que.charAt(0).toLowerCase() + v.que.slice(1);
  // 9w-12i3 (LAUNCH «El link de "Compartir" dice "sale para tu casa" a quien solo sigue el envío») · Quién mira lo dice el servidor (v.papel): quien solo
  // sigue («Compartir») no entrega ni recibe y tiene sus propias palabras (SIGUE); la de «De una persona a otra» (origin) es quien entrega.
  const sigo = v.papel === "follow";
  const mio = (l: typeof tramo.recogida) => !sigo && (v.papel === "origin" ? l.quien === "origen" : l.quien === "otra");
  const entrego = mio(tramo.recogida);                     // la persona del link es quien entrega (el repartidor pasa por ella)
  const recibo = mio(tramo.entrega);                       // …o quien recibe
  const propio = (entrego ? tramo.recogida : tramo.entrega);
  const e = tramo.estado, esperando = e === "waiting_counterpart";
  const nombreDe = (l: typeof tramo.recogida) => (l.quien === "negocio" ? l.nombre ?? v.de : l.quien === "otra" ? E2("tu casa", "your place") : `${l.nombre ?? v.de}`);
  const dr = tramo.repartidor?.nombre ?? E2("El repartidor", "The driver");
  const T: Record<string, [string, string]> = mandao ? {
    waiting_counterpart: entrego ? [E2(`${v.de} pidió recoger ${cosa} en tu casa`, `${v.de} asked to pick up ${cosa} at your place`), E2("Un repartidor de To’Latino pasa por ti y se lo lleva.", "A To’Latino driver comes to you and takes it.")] : [E2(`${v.de} te mandó ${cosa}`, `${v.de} sent you ${cosa}`), E2("Confirma dónde y cuándo te lo llevamos.", "Confirm where and when we bring it.")],
    scheduled: [E2("Programado", "Scheduled"), entrego ? E2("El repartidor pasa por tu casa en ese horario.", "The driver comes by at that time.") : E2("Te avisamos cuando salga.", "We'll let you know when it leaves.")],
    searching: [E2("Buscando repartidor", "Finding a driver"), E2("En unos minutos te decimos quién va.", "In a few minutes we'll tell you who's coming.")], offered: [E2("Buscando repartidor", "Finding a driver"), E2("En unos minutos te decimos quién va.", "In a few minutes we'll tell you who's coming.")], no_driver: [E2("Nadie lo tomó", "No one took it"), E2("No encontramos repartidor para este Mandao.", "We couldn't find a driver for this Mandao.")],
    accepted: entrego ? [E2(`${dr} va a tu casa`, `${dr} is heading to your place`), E2(`Ten listo: ${cosa}.`, `Have it ready: ${cosa}.`)] : [E2(`${dr} va a recogerlo`, `${dr} is going to pick it up`), E2("Después sale para tu casa.", "Then it heads to your place.")],
    at_pickup: entrego ? [E2(`${dr} llegó`, `${dr} arrived`), E2("Entrégale lo que mandas. Él te enseña el código del Mandao.", "Hand over what you're sending. They show you the Mandao code.")] : [E2(`${dr} lo está recogiendo`, `${dr} is picking it up`), E2("Ya casi sale para tu casa.", "It'll head to your place soon.")],
    picked_up: entrego ? [E2(`${dr} ya lo lleva`, `${dr} is on the way`), E2("Gracias por tenerlo listo.", "Thanks for having it ready.")] : [E2(`${dr} va en camino`, `${dr} is on the way`), E2("Ten listo tu código.", "Have your code ready.")],
    at_dropoff: recibo ? [E2(`${dr} llegó`, `${dr} arrived`), E2("Dale tu código para recibirlo.", "Give them your code to receive it.")] : [E2(`${dr} llegó`, `${dr} arrived`), E2("Ya casi.", "Almost there.")],
    delivered: entrego ? [E2("¡Listo!", "All set!"), E2("Ya lo recibieron.", "They've received it.")] : [E2("¡Recibido!", "Received!"), E2(`${v.de} ya sabe que lo recibiste.`, `${v.de} knows you got it.`)],
    returning: [E2("Va de vuelta", "On the way back"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")], returned: [E2("Devuelto", "Returned"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")], cancelled: [E2("Mandao cancelado", "Mandao cancelled"), E2(`${v.de} canceló este Mandao.`, `${v.de} cancelled this Mandao.`)],
  } : {
    waiting_counterpart: [E2(`${v.de} te manda ${cosa}`, `${v.de} is sending you ${cosa}`), E2("Confirma dónde y cuándo.", "Confirm where and when.")], scheduled: [E2("Programado", "Scheduled"), E2("Te avisamos cuando salga.", "We'll let you know when it leaves.")],
    searching: [E2("Buscando repartidor", "Finding a driver"), E2("En unos minutos te decimos quién va.", "In a few minutes we'll tell you who's coming.")], offered: [E2("Buscando repartidor", "Finding a driver"), ""], no_driver: [E2("Nadie lo tomó", "No one took it"), E2("No encontramos repartidor para este envío.", "We couldn't find a driver for this delivery.")],
    accepted: [E2(`${dr} va por tu pedido`, `${dr} is going for your order`), ""], at_pickup: [E2(`${dr} lo está recogiendo`, `${dr} is picking it up`), ""], picked_up: [E2(`${dr} va en camino`, `${dr} is on the way`), E2("Ten listo tu código.", "Have your code ready.")],
    at_dropoff: [E2(`${dr} llegó`, `${dr} arrived`), E2("Dale tu código.", "Give them your code.")], delivered: [E2("¡Entregado!", "Delivered!"), E2("¡Gracias!", "Thank you!")], returning: [E2("Va de vuelta", "On the way back"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")], returned: [E2("Devuelto", "Returned"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")], cancelled: [E2("Envío cancelado", "Delivery cancelled"), E2(`${v.de} canceló este envío. No se te cobró nada.`, `${v.de} cancelled this delivery. You weren't charged.`)] };
  const algo = mandao ? E2("este Mandao", "this Mandao") : E2("este envío", "this delivery");
  const SIGUE: Record<string, [string, string]> = {
    waiting_counterpart: [E2("Esperando la confirmación", "Waiting for confirmation"), E2("Cuando confirmen dónde y cuándo, aquí ves cada paso.", "Once they confirm where and when, you'll see each step here.")],
    scheduled: [E2("Programado", "Scheduled"), E2("Aquí ves cuando salga.", "You'll see here when it leaves.")],
    searching: [E2("Buscando repartidor", "Finding a driver"), E2("En unos minutos ves quién va.", "In a few minutes you'll see who's going.")], offered: [E2("Buscando repartidor", "Finding a driver"), E2("En unos minutos ves quién va.", "In a few minutes you'll see who's going.")],
    no_driver: [E2("Nadie lo tomó", "No one took it"), E2(`No encontramos repartidor para ${algo}.`, `We couldn't find a driver for ${algo}.`)],
    accepted: [E2(`${dr} va a recogerlo`, `${dr} is going to pick it up`), E2("Después lo lleva a la entrega.", "Then takes it to the drop-off.")],
    at_pickup: [E2(`${dr} lo está recogiendo`, `${dr} is picking it up`), E2("Ya casi sale para la entrega.", "It'll head to the drop-off soon.")],
    picked_up: [E2(`${dr} va en camino`, `${dr} is on the way`), E2("Lo lleva a la entrega.", "Taking it to the drop-off.")],
    at_dropoff: [E2(`${dr} llegó a la entrega`, `${dr} arrived at the drop-off`), E2("Ya casi.", "Almost there.")],
    delivered: [E2("¡Entregado!", "Delivered!"), E2("Ya lo recibieron.", "They've received it.")],
    returning: [E2("Va de vuelta", "On the way back"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")], returned: [E2("Devuelto", "Returned"), E2("Nadie lo recibió en la entrega.", "No one received it at the drop-off.")],
    cancelled: [mandao ? E2("Mandao cancelado", "Mandao cancelled") : E2("Envío cancelado", "Delivery cancelled"), E2(`${v.de} canceló ${algo}.`, `${v.de} cancelled ${algo}.`)] };
  // COD (QA de Mandao) · Lo que de verdad pasó, dicho a cada parte (como DoorDash/Uber): el código bloqueado (tramo.bloqueo, del servidor; nunca el código) y quién
  // canceló (tramo.cancelo: el papel, nunca la persona). Antes el link decía «Dale tu código» sin código y «{de} canceló» aunque lo cancelara el repartidor o el
  // equipo. Guardián codigoBloqueadoSeDice.
  const bloq = !sigo && ["at_dropoff", "returning", "returned"].includes(e) ? tramo.bloqueo ?? null : null;
  const cancelo = e === "cancelled" ? tramo.cancelo ?? null : null;
  const POR_BLOQUEO: [string, string] | null = !bloq ? null : e === "at_dropoff" ? (bloq === "agotado"
    ? [E2("El código se volvió a bloquear", "The code locked again"), recibo
      ? E2(`Ya no se puede abrir otra vez. ${dr} lo lleva de vuelta a donde lo recogió; habla con ${v.de} para mandarlo otra vez.`, `It can't be opened a second time. ${dr} takes it back to where it was picked up; talk to ${v.de} to send it again.`)
      : E2(`Ya no se puede abrir otra vez. ${dr} lo lleva de vuelta a donde lo recogió.`, `It can't be opened a second time. ${dr} takes it back to where it was picked up.`)]
    : [E2("El código se bloqueó", "The code is locked"), recibo
      ? E2(`Se escribió mal 5 veces y se bloqueó para cuidar tu envío. ${dr} le pide a nuestro equipo desde su app que lo abra (se abre una sola vez); cuando se abra, tu código vuelve a salir aquí.${llamarEn.includes(tramo.id) ? ` Si quieres hablar con ${dr}, llámale desde aquí.` : ""}`, `It was entered wrong 5 times and locked to protect your delivery. ${dr} asks our team from their app to open it (it opens only once); when it opens, your code shows here again.${llamarEn.includes(tramo.id) ? ` To talk to ${dr}, call them from here.` : ""}`)
      : E2(`Se escribió mal 5 veces y se bloqueó para cuidar el envío. ${dr} le pide a nuestro equipo desde su app que lo abra y, mientras, espera en la entrega.`, `It was entered wrong 5 times and locked to protect the delivery. ${dr} asks our team from their app to open it and waits at the drop-off meanwhile.`)])
    : [e === "returning" ? E2("Va de vuelta", "On the way back") : E2("Devuelto", "Returned"), E2("El código de entrega se bloqueó por intentos equivocados y no se pudo entregar.", "The delivery code locked after wrong tries and it couldn't be delivered.")];
  const POR_CANCELO: Record<string, string> = { driver: E2(`El repartidor no pudo recogerlo y se canceló. Nuestro equipo lo revisa.`, `The driver couldn't pick it up and it was cancelled. Our team is reviewing it.`),
    admin: E2(`Nuestro equipo canceló ${algo}.`, `Our team cancelled ${algo}.`), system: E2(`${algo.charAt(0).toUpperCase()}${algo.slice(1)} se canceló.`, `${algo.charAt(0).toUpperCase()}${algo.slice(1)} was cancelled.`), counterpart: E2(`${algo.charAt(0).toUpperCase()}${algo.slice(1)} se canceló.`, `${algo.charAt(0).toUpperCase()}${algo.slice(1)} was cancelled.`) };
  if (POR_BLOQUEO) T[e] = POR_BLOQUEO;
  const LAS = sigo ? SIGUE : T, canc = LAS.cancelled;
  if (cancelo && POR_CANCELO[cancelo] && canc) LAS.cancelled = [canc[0], `${POR_CANCELO[cancelo]}${!sigo && !mandao ? E2(" No se te cobró nada.", " You weren't charged.") : ""}`];
  const [titulo, sub] = (sigo ? SIGUE[e] : T[e]) ?? [E2("En curso", "In progress"), ""];
  const tono = e === "cancelled" || e === "no_driver" || e === "returned" || (bloq && e === "at_dropoff") ? "danger" : e === "delivered" ? "signal" : e === "scheduled" ? "ink" : "action";
  const etiqueta: Record<string, string> = { waiting_counterpart: E2("CONFIRMA", "CONFIRM"), scheduled: E2("PROGRAMADO", "SCHEDULED"), searching: E2("EN CURSO", "IN PROGRESS"), offered: E2("EN CURSO", "IN PROGRESS"), no_driver: E2("SIN REPARTIDOR", "NO DRIVER"), accepted: E2("EN CURSO", "IN PROGRESS"), at_pickup: E2("EN CURSO", "IN PROGRESS"), picked_up: E2("EN CURSO", "IN PROGRESS"), at_dropoff: E2("EN CURSO", "IN PROGRESS"), delivered: E2("ENTREGADO", "DELIVERED"), returning: E2("DE VUELTA", "RETURNING"), returned: E2("DEVUELTO", "RETURNED"), cancelled: E2("CANCELADO", "CANCELLED") };
  const cur = ({ waiting_counterpart: 0, scheduled: 1, searching: 1, offered: 1, no_driver: 1, accepted: 2, at_pickup: 2, picked_up: 3, at_dropoff: 3, delivered: 4, returning: 3, returned: 4, cancelled: -1 } as Record<string, number>)[e] ?? 0;
  const pasos = [E2("Confirmado", "Confirmed"), e === "searching" || e === "offered" ? E2("Buscando repartidor", "Finding a driver") : E2("Repartidor", "Driver"), sigo ? E2("Recogido", "Picked up") : entrego ? E2("Recogido en tu casa", "Picked up at your place") : E2(`Recogido en ${nombreDe(tramo.recogida)}`, `Picked up at ${nombreDe(tramo.recogida)}`), e === "returning" || e === "returned" ? E2("Devuelto", "Returned") : entrego ? E2(`Entregado a ${tramo.entrega.nombre ?? v.de}`, `Delivered to ${tramo.entrega.nombre ?? v.de}`) : E2("Entregado", "Delivered")].map((label, j) => ({ label, time: "", state: j < cur ? "done" : j === cur ? "current" : "todo" }));

  const puedeAdir = v.puedoActuar && esperando, faltaDir = puedeAdir && !propio.completa && !propio.calle ? true : puedeAdir && !tramo.entrega.completa && !tramo.recogida.completa;
  const faltaHora = puedeAdir && v.cuando === "counterpart" && !v.ventana;
  // 9w-12h2 (M3) · Solo los días hasta donde llega la hora de un Mandao (ventanaHasta, del servidor: 6 días desde que se pidió); el último, solo sus horas antes.
  const tope = v.ventanaHasta ? new Date(v.ventanaHasta) : null, topeDia = tope ? isoEn(tope, v.tz) : null, topeH = tope ? horaEn(v.tz, tope) : 24;
  const dias = Array.from({ length: 4 }, (_, i) => { const d = new Date(Date.now() + i * 86400000); return { iso: isoEn(d, v.tz), l: i === 0 ? E2("Hoy", "Today") : i === 1 ? E2("Mañana", "Tomorrow") : new Intl.DateTimeFormat(es ? "es-US" : "en-US", { weekday: "short", day: "numeric", timeZone: v.tz }).format(d) }; })
    .filter((d) => !topeDia || d.iso <= topeDia);
  const ahora = horaEn(v.tz);
  // QA4 · Solo ventanas que todavía se pueden escoger (hoy, las de después de ahora; el último día, las de antes del tope): un día sin ninguna no se ofrece
  // (antes «Hoy» a las 10 PM dejaba cuatro horas que no hacían nada al tocarlas).
  const hoyIso = isoEn(new Date(), v.tz), horas = (iso: string) => VENTANAS.filter((h) => (iso !== hoyIso || h > ahora) && (iso !== topeDia || h < topeH)), diasOk = dias.filter((d) => horas(d.iso).length);
  const lugarOk = !faltaDir || (!!dir.calle && !!(dir.pin ?? dir.origen));
  const listo = lugarOk && (!faltaHora || (!!dia && !!hora));
  const confirmar = () => {
    setErr("");
    start(async () => {
      const p = dir.pin ?? dir.origen;
      // QA4 · Sin conexión (o un fallo del servidor) la acción lanza: se dice, no se cae la pantalla.
      const r = await lkConfirmar(token, { ...(faltaDir && p ? { calle: dir.calle, apto, zip: dir.zip, notas, lat: p[0], lng: p[1] } : {}), ...(faltaHora ? { dia, hora } : {}) }).catch(() => null);
      if (!r) { setErr(sinRed() ? E2("No hay conexión. Revisa tu internet y vuelve a tocar Confirmar.", "No connection. Check your internet and tap Confirm again.") : E2("No se pudo. Prueba de nuevo.", "That didn't work. Try again.")); return; }
      if (r.ok) { toast(E2("¡Listo! Te avisamos", "All set! We'll let you know")); refrescar(router); } else setErr(es ? r.msg.es : r.msg.en);
    });
  };
  const cuandoVa = v.ventana ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: v.tz }).format(new Date(v.ventana.desde)) : v.cuando === "counterpart" ? (sigo ? E2("Por confirmar", "To be confirmed") : E2("Tú escoges", "You choose")) : E2("Lo antes posible", "As soon as possible");
  // Quien solo sigue ve la ventana y nada más de lo que va ni de dónde (el servidor ya no se lo manda: vistaSeguir).
  const filas = sigo ? [["clock", E2("Cuándo", "When"), cuandoVa]] : ([["pin", entrego ? E2("Recoger en", "Pick up at") : E2("Entregar en", "Deliver to"), propio.completa ? `${propio.completa.calle}${propio.completa.apto ? `, ${propio.completa.apto}` : ""}` : propio.calle ?? "—"],
    ["clock", E2("Cuándo", "When"), cuandoVa],
    ["bag", E2("Qué va", "What's inside"), v.que]] as string[][]);
  return marco(
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span aria-hidden style={{ width: 42, height: 42, borderRadius: 14, background: "var(--tl-ink)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: `800 13px ${SORA}`, flex: "none" }}>{ini(v.de)}</span>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "800 15px Manrope,sans-serif" }}>{v.de}</div><div style={{ ...K, fontSize: 9, marginTop: 2 }}>{mandao ? E2("MANDAO CON TO’LATINO", "MANDAO WITH TO’LATINO") : E2("ENVÍO CON TO’LATINO", "DELIVERY WITH TO’LATINO")}</div></div>
        <Tag tone={tono}>{bloq && e === "at_dropoff" ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : etiqueta[e]}</Tag></div>
      <div><h1 style={{ margin: 0, font: `800 24px/1.2 ${SORA}`, letterSpacing: "-.03em" }}>{titulo}</h1>{sub ? <p style={{ margin: "4px 0 0", font: "600 13.5px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{sub}</p> : null}</div>
      {puedeAdir ? <div style={{ display: "flex", flexDirection: "column", gap: 10 }} data-seccion="confirmar">
        <div style={{ ...caja, padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}><span style={{ width: 36, height: 36, borderRadius: 11, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", flex: "none" }}><Icon name="bag" size={18} /></span><span style={{ font: "700 14px Manrope,sans-serif" }}>{v.que}</span></div>
        {faltaDir ? <>
          <div style={K}>{entrego ? E2("¿DÓNDE LO RECOGEMOS?", "WHERE DO WE PICK IT UP?") : E2("¿DÓNDE TE LO LLEVAMOS?", "WHERE DO WE BRING IT?")}</div>
          <DireccionCampo es={es} v={dir} onV={setDir} etiqueta={E2("Calle y número", "Street and number")} />
          <input style={input} aria-label={E2("Apartamento", "Apartment")} placeholder={E2("Apto (opcional)", "Apt (optional)")} value={apto} maxLength={20} onChange={(x) => setApto(x.target.value)} />
          <input style={input} aria-label={E2("Para el repartidor", "For the driver")} placeholder={E2("Para el repartidor: timbre, portón…", "For the driver: doorbell, gate…")} value={notas} maxLength={160} onChange={(x) => setNotas(x.target.value)} /></> : null}
        {faltaHora ? <>
          <div style={K}>{E2("¿CUÁNDO TE QUEDA BIEN?", "WHEN WORKS FOR YOU?")}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{diasOk.map((d) => <Chip key={d.iso} variant={dia === d.iso ? "selected" : "filter"} onClick={() => { setDia(d.iso); if (!horas(d.iso).includes(hora)) setHora(0); }}>{d.l}</Chip>)}</div>
          {!diasOk.length ? <div role="alert" style={{ padding: "12px 14px", borderRadius: 14, background: "var(--tl-danger-tint)", color: "var(--tl-danger)", font: "700 13px Manrope,sans-serif" }}>{E2("Ya pasó el tiempo para escoger la hora. Pide que te manden el Mandao otra vez.", "The time to pick a time has passed. Ask them to send you the Mandao again.")}</div> : null}
          {dia ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{horas(dia).map((h) => <Chip key={h} variant={hora === h ? "selected" : "filter"} onClick={() => setHora(h)}>{ventana(h)}</Chip>)}</div> : null}</> : null}
        {!faltaDir && !faltaHora ? <div style={{ ...caja, padding: "12px 14px", display: "flex", gap: 10, alignItems: "center", font: "700 13.5px Manrope,sans-serif" }}><Icon name="pin" size={16} />{propio.completa ? `${propio.completa.calle}${propio.completa.apto ? `, ${propio.completa.apto}` : ""}` : propio.calle}</div> : null}
        {v.soyQuienPaga && tramo.precioCents != null ? <div style={{ ...caja, display: "flex", justifyContent: "space-between", padding: "12px 14px", font: "700 14px Manrope,sans-serif" }}><span>{E2("Envío", "Delivery")}</span><span style={{ fontFamily: MONO }}>{usd(tramo.precioCents)}</span></div> : null}
        {err ? <div role="alert" style={{ padding: "12px 14px", borderRadius: 14, background: "var(--tl-danger-tint)", color: "var(--tl-danger)", font: "700 13px Manrope,sans-serif" }}>{err}</div> : null}
        {/* Sin ningún día que ofrecer basta el aviso rojo de arriba: no se pide algo que ya no se puede hacer. */}
        {!listo && !(faltaHora && !diasOk.length) ? <div data-te-falta="" style={{ textAlign: "center", font: "700 12.5px Manrope,sans-serif", color: "var(--tl-pro-ink)" }}>{`${E2("Falta: ", "Still needed: ")}${[!lugarOk ? E2("elige tu calle de la lista", "pick your street from the list") : "", faltaHora && !dia ? E2("el día", "the day") : "", faltaHora && !hora ? E2("la hora", "the time") : ""].filter(Boolean).join(" · ")}`}</div> : null}
        <div style={{ display: "flex" }}><Button variant="primary" size="lg" block disabled={!listo || pend} onClick={confirmar}>{E2("Confirmar", "Confirm")}</Button></div></div> : null}
      {!esperando && vivo ? <>
        {tramo.codigo ? <div style={{ padding: "14px 16px", borderRadius: 18, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", alignItems: "center", gap: 12 }} data-codigo="link"><span style={{ flex: 1 }}><span style={{ display: "block", ...K, color: "rgba(255,255,255,.7)" }}>{E2("TU CÓDIGO", "YOUR CODE")}</span><span style={{ display: "block", marginTop: 4, font: `800 30px ${MONO}`, letterSpacing: ".12em" }}>{tramo.codigo}</span></span><span style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(255,255,255,.75)", maxWidth: 140 }}>{E2("Dáselo al repartidor cuando llegue", "Give it to the driver when they arrive")}</span></div>
          : entrego && ["accepted", "at_pickup"].includes(e) ? <div style={{ padding: "14px 16px", borderRadius: 18, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", alignItems: "center", gap: 12 }} data-codigo="link"><span style={{ flex: 1 }}><span style={{ display: "block", ...K, color: "rgba(255,255,255,.7)" }}>{E2("EL REPARTIDOR TE ENSEÑA", "THE DRIVER SHOWS YOU")}</span><span style={{ display: "block", marginTop: 4, font: `800 22px ${MONO}`, letterSpacing: ".08em" }}>{v.numero}</span></span><span style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(255,255,255,.75)", maxWidth: 140 }}>{E2("Entrégale solo si coincide", "Hand it over only if it matches")}</span></div> : null}
        {tramo.repartidor ? <div style={{ ...caja, padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 42, height: 42, borderRadius: 14, background: "var(--tl-ds-f1efea)", display: "grid", placeItems: "center", font: `800 13px ${SORA}`, flex: "none" }}>{ini(tramo.repartidor.nombre)}</span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "800 15px Manrope,sans-serif" }}>{tramo.repartidor.nombre}</span>{tramo.repartidor.vehiculo ? <span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{tramo.repartidor.vehiculo}</span> : null}{tramo.repartidor.calif != null ? <span data-calif style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2, font: "700 12px Manrope,sans-serif", color: "var(--tl-text-2)" }}><Icon name="star" size={12} />{tramo.repartidor.calif.toFixed(1)}</span> : null}</span>
          {llamarEn.includes(tramo.id) && pinLl?.tramo === tramo.id ? <span data-pin-llamada title={E2(`PIN de esta llamada: ${pinLl.pin}. Márcalo si te lo piden.`, `PIN for this call: ${pinLl.pin}. Enter it if asked.`)}><Tag tone="neutral">{`PIN ${pinLl.pin}`}</Tag></span> : null}
          {llamarEn.includes(tramo.id) ? <button type="button" aria-label={E2("Llamar", "Call")} onClick={() => start(async () => { const r = await lkLlamar(token, tramo.id); if (r.ok) { setPinLl({ tramo: tramo.id, pin: r.pin }); toast(E2(`PIN de esta llamada: ${r.pin}. Márcalo si te lo piden.`, `PIN for this call: ${r.pin}. Enter it if asked.`)); abrirTelefono(r.numero); } else toast(es ? r.msg.es : r.msg.en); })} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: "var(--tl-fill)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="phone" size={16} /></button> : null}</div> : null}</> : null}
      {/* 9w-12l1 (C-7; plan §5.3) · La foto al recoger (la misma pieza que el seguimiento de quien pide): solo la parte del link, nunca «Compartir». */}
      {!sigo && !esperando && (v.fotos ?? []).includes(tramo.seq) ? <div style={{ ...caja, padding: "10px 14px", display: "flex", gap: 12, alignItems: "center" }} data-seccion="foto-recogida">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/envio/${token}/foto?tramo=${tramo.seq}`} alt={E2("Foto al recoger", "Photo at pickup")} width={54} height={54} style={{ width: 54, height: 54, borderRadius: 11, objectFit: "cover", flex: "none", background: "var(--tl-mint-soft)" }} /><span><span style={{ display: "block", font: "800 14px Manrope,sans-serif" }}>{E2("Foto al recoger", "Photo at pickup")}</span><span style={{ display: "block", marginTop: 2, font: "600 12px Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("El repartidor la tomó al recoger", "The driver took it at pickup")}</span></span></div> : null}
      {!esperando && e !== "cancelled" ? <OrderTracker steps={pasos} /> : null}
      {!esperando ? <div style={caja}>{filas.map(([ic, k, val], i) => <div key={k} style={{ display: "flex", gap: 12, padding: "12px 0", borderTop: i ? LINE : "none" }}><Icon name={ic!} size={16} color="var(--tl-text-3)" /><span style={{ minWidth: 0 }}><span style={{ display: "block", ...K, fontSize: 9 }}>{(k ?? "").toUpperCase()}</span><span style={{ display: "block", marginTop: 2, font: "700 14px Manrope,sans-serif", overflowWrap: "anywhere" }}>{val}</span></span></div>)}</div> : null}
      {mandao && (e === "delivered" || e === "returned") ? <div style={{ ...caja, padding: 16, display: "flex", flexDirection: "column", gap: 8 }} data-seccion="invitar"><div style={{ font: `800 16px ${SORA}` }}>{E2("¿Tú también quieres mandar algo?", "Want to send something too?")}</div><div style={{ font: "600 13px/1.45 Manrope,sans-serif", color: "var(--tl-text-3)" }}>{E2("Comida, llaves, papeles, un regalo… Con Mandao lo llevamos por ti.", "Food, keys, papers, a gift… With Mandao we carry it for you.")}</div><a href="/" style={{ textDecoration: "none", display: "flex" }}><Button variant="secondary" size="md" block>{E2("Bajar To’Latino", "Get To’Latino")}</Button></a></div> : null}
      {aviso ? <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", bottom: 40, transform: "translateX(-50%)", zIndex: 90, padding: "11px 16px", borderRadius: 999, background: "var(--tl-ink)", color: "var(--tl-white)", font: "700 12.5px Manrope,sans-serif", maxWidth: "92vw", textAlign: "center" }}>{aviso}</div> : null}
    </>
  );
}
