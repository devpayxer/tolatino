"use client";
/* Los viajes en el panel (4y-1 · neg-trans-flow.js: el diseño trae «Salidas y asientos»; lo de Hoy se compone con los bloques del panel).
   Hoy: «Viajes que esperan tu respuesta», «Salidas» (cada salida con sus pasajeros, va tarde / salió / llegó / cancelar con motivo)
   y «Vehículo completo». El detalle del viaje: quién, cuántos, maletas, recogida, el dinero retenido; Confirmar (se cobra) ·
   Otra salida (las que tienen cupo) · No hay cupo; confirmado: Abordó / No llegó.
   4y-2: la caja (destinatario descifrado solo aquí; Recogida hecha → Salió del almacén con rastreo → Entregada) y la mudanza (sus
   fotos, recogida y destino; «Mandar el precio cerrado» con monto y qué incluye, vale 48 h; confirmada: Salió · Llegó). */
import { rotuloPago } from "@/lib/como-se-pago";
import { hayQueDevolver, notaAlSoltar, textoPanelCancelar, type DevCuenta } from "@/lib/devolucion-cancelar";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { FilaViaje, SalidaPanel, ViajePanelV } from "@/lib/viajes";
import { notaCobros, segunCobros, tieneCobros } from "./cobros-permiso";
import { viajeAbordo, viajeCancelarSalida, viajeChofer, viajeEnvio, viajeNegocioCancela, viajePasoPriv, viajePedirCambio, viajePrecio, viajeResponder, viajeSalida } from "./acciones-viajes";
import { ayudaCita } from "./Citas";
import type { Ctx, Editor } from "./Panel";
import { diasTxt } from "@/lib/plazo-txt";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Bi = { es: string; en: string };
export type ViajesP = { hoy?: { esperan: FilaViaje[]; salidas: SalidaPanel[]; privados: FilaViaje[]; choferes: { id: string; nombre: string }[] }; det?: ViajePanelV | null };
import { DEVOLVER_CON_COBROS, PRECIO_CON_COBROS } from "@/lib/transporte-comun";
import { leerDolares, malEscrito, numeroDe, tecleo, usd as money, cajaDinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cabezaDe } from "./con-nombre";
const horaL = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const HORAS = Array.from({ length: 18 }, (_, i) => (i + 5) * 60); // = HORAS_PRIV (lib/viajes)
const restan = (ms: number | null) => { if (!ms) return null; const h = (ms - Date.now()) / 36e5; return h > 0 ? Math.max(1, Math.round(h)) : 0; };
const DS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
const dia = (ymd: string, es: boolean) => { const d = new Date(`${ymd}T12:00:00Z`); return `${DS(es)[d.getUTCDay()]} ${es ? `${d.getUTCDate()}/${d.getUTCMonth() + 1}` : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`}`; };
const pax = (x: FilaViaje, E2: (a: string, b: string) => string) => `${x.adults + x.kids} ${x.adults + x.kids === 1 ? E2("pasajero", "passenger") : E2("pasajeros", "passengers")}${x.kids ? E2(` (${x.kids} niño${x.kids > 1 ? "s" : ""})`, ` (${x.kids} child${x.kids > 1 ? "ren" : ""})`) : ""}`;

export function hoyViajes(c: Ctx): Bloque[] {
  const { E2, es } = c, H = c.via?.hoy, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!H) return [];
  const out: Bloque[] = [];
  const fila = (x: FilaViaje): Fila => {
    const h = restan(x.resp);
    const espera = x.st === "change_proposed" || (x.st === "pending" && x.detalle === "precio");
    const que = x.k === "caja" ? E2("envío", "shipment") : x.k === "cotiza" ? E2("mudanza", "move") : pax(x, E2);
    return { key: x.numero, icon: x.k === "priv" ? "truck" : x.k === "caja" ? "bag" : x.k === "cotiza" ? "home" : "users", t: `${x.who} · ${nm(x.svc)}`, s: `${x.numero} · ${dia(x.ymd, es)} · ${horaL(x.m)} · ${que}`,
      tag: espera ? E2("ESPERA AL CLIENTE", "AWAITING CLIENT") : x.st === "pending" ? (x.k === "cotiza" ? (h ? E2(`MANDA EL PRECIO · ${h} H`, `SEND THE PRICE · ${h} H`) : E2("VENCE", "EXPIRES")) : h ? E2(`RESPONDE EN ${h} H`, `REPLY IN ${h} H`) : E2("VENCE", "EXPIRES"))
        : x.pasada ? E2("FALTA MARCAR", "NOT MARKED") : x.detalle === "camino" ? E2("EN CAMINO", "ON THE WAY") : x.detalle === "recogida" ? E2("RECOGIDA", "PICKED UP") : E2("CONFIRMADO", "CONFIRMED"),
      tone: espera ? "ink" : x.st === "pending" || x.pasada ? "action" : "signal", chev: true, onClick: () => c.det(`viaje:${x.numero}`) };
  };
  if (H.esperan.length) out.push({ type: "rows", k: `${E2("VIAJES QUE ESPERAN TU RESPUESTA", "TRIPS AWAITING YOUR REPLY")} · ${H.esperan.length}`, items: H.esperan.map(fila) });
  if (H.salidas.length) out.push({ type: "rows", k: E2("SALIDAS CON PASAJEROS", "DEPARTURES WITH PASSENGERS"), items: H.salidas.map((r): Fila => {
    const n = r.pasajeros.reduce((a, x) => a + x.adults + x.kids, 0);
    return { key: `r${r.run}`, icon: "truck", t: `${nm(r.svc)} · ${dia(r.ymd, es)} · ${horaL(r.m)}`, s: E2(`${n} en la app · ${r.fuera} vendidos fuera · ${Math.max(0, r.total - r.fuera - r.booked)} libres`, `${n} in the app · ${r.fuera} sold outside · ${Math.max(0, r.total - r.fuera - r.booked)} open`),
      tag: r.pasajeros.every((x) => x.pasada) ? E2("FALTA MARCAR", "NOT MARKED") : r.st === "departed" ? E2("EN CAMINO", "ON THE WAY") : r.tarde != null ? E2(`TARDE · ${horaL(r.tarde)}`, `LATE · ${horaL(r.tarde)}`) : E2("PROGRAMADA", "SCHEDULED"), tone: r.pasajeros.every((x) => x.pasada) ? "action" : r.st === "departed" ? "signal" : r.tarde != null ? "action" : "ink", chev: true, onClick: () => c.det(`salida:${r.run}`) };
  }) });
  if (H.privados.length) out.push({ type: "rows", k: E2("VEHÍCULO, ENVÍOS Y MUDANZAS", "VEHICLE, SHIPMENTS AND MOVES"), items: H.privados.map(fila) });
  return out;
}

export function salidaDetalle(c: Ctx, run: string): Sec {
  const { E2, es, ui } = c, r = c.via?.hoy?.salidas.find((z) => z.run === run), nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!r) return { blocks: [{ type: "head", t: E2("Salida", "Departure"), onBack: c.closeDet }, { type: "empty", icon: "truck", t: E2("Esa salida ya no tiene pasajeros", "That departure has no passengers"), s: E2("Puede que ya llegó o se canceló.", "It may have arrived or been cancelled.") }], ed: null };
  const n = r.pasajeros.reduce((a, x) => a + x.adults + x.kids, 0), k = `scx:${run}`, mot = (ui[k] as string | undefined) ?? null, tk = `str:${run}`;
  const out: (Bloque | null)[] = [
    { type: "head", eye: `${E2("SALIDA", "DEPARTURE")} · ${r.st === "departed" ? E2("EN CAMINO", "ON THE WAY") : E2("PROGRAMADA", "SCHEDULED")}`, t: `${dia(r.ymd, es)} · ${horaL(r.m)}`, s: nm(r.svc), onBack: c.closeDet },
    { type: "kv", items: [{ k: E2("ASIENTOS", "SEATS"), v: String(r.total) }, { k: E2("EN LA APP", "IN THE APP"), v: String(n) }, { k: E2("VENDIDOS FUERA", "SOLD OUTSIDE"), v: String(r.fuera) }, { k: E2("LIBRES", "OPEN"), v: String(Math.max(0, r.total - r.fuera - r.booked)) }] },
    r.tarde != null ? { type: "note", tone: "warn", icon: "clock", t: E2(`Avisaste que sale a las ${horaL(r.tarde)}.`, `You said it leaves at ${horaL(r.tarde)}.`) } : null,
    { type: "rows", k: E2("PASAJEROS", "PASSENGERS"), items: r.pasajeros.map((x): Fila => ({ key: x.numero, icon: "users", t: `${x.who} · ${pax(x, E2)}`, s: `${x.numero}${x.childSeat ? E2(" · asiento de niño", " · child seat") : ""}${x.bagsExtra ? E2(` · ${x.bagsExtra} maleta extra`, ` · ${x.bagsExtra} extra bag`) : ""}`,
      tag: x.abordo === "boarded" ? E2("ABORDÓ", "BOARDED") : x.abordo === "noshow" ? E2("NO LLEGÓ", "NO-SHOW") : undefined, tone: x.abordo === "boarded" ? "signal" : x.abordo === "noshow" ? "danger" : "ink", chev: true, onClick: () => c.det(`viaje:${x.numero}`) })) },
  ];
  const CH = c.via?.hoy?.choferes ?? [];
  out.push(CH.length ? { type: "chips", k: E2("CHOFER", "DRIVER"), help: E2("VE LA LISTA DE PASAJEROS EN SU APP", "SEES THE PASSENGER LIST IN THEIR APP"),
      items: [...CH.map((d) => ({ l: d.nombre, v: r.chofer === d.id ? "selected" : "filter", onClick: () => c.run(() => viajeChofer(c.d.id, run, r.chofer === d.id ? null : d.id), r.chofer === d.id ? E2("Quitaste el chofer.", "Driver removed.") : E2(`Listo: ${d.nombre} lleva esta salida.`, `Done: ${d.nombre} drives this departure.`)) }))] }
    : { type: "note", tone: "info", icon: "users", t: E2("Para que tu chofer vea los pasajeros en su teléfono, invítalo en Entrega › Tus repartidores.", "So your driver sees passengers on their phone, invite them in Delivery › Your drivers.") });
  if (r.st === "scheduled") {
    out.push({ type: "acts", items: [
      { l: E2("Salió", "It left"), v: "primary", icon: "truck", off: c.pending, onClick: () => c.run(() => viajeSalida(c.d.id, run, "salio"), E2("Listo: los pasajeros saben que va en camino.", "Done: passengers know it is on the way.")) },
      { l: E2("Va tarde", "Running late"), v: "secondary", icon: "clock", off: c.pending, onClick: () => c.setUi({ [tk]: !ui[tk] }) }] });
    if (ui[tk]) out.push({ type: "chips", k: E2("¿CUÁNTO TARDE?", "HOW LATE?"), help: E2("A CADA PASAJERO LE LLEGA LA NUEVA HORA", "EVERY PASSENGER GETS THE NEW TIME"),
      items: [10, 15, 20, 30, 45, 60].map((m) => ({ l: `${m} min`, v: "filter", onClick: () => c.run(() => viajeSalida(c.d.id, run, "tarde", m), E2("Listo: avisamos la nueva hora.", "Done: we sent the new time."), () => c.setUi({ [tk]: false })) })) });
    const falta = notaCobros(c, r.dinero);
    if (falta) out.push(falta);
    else if (mot == null) out.push({ type: "acts", items: [{ l: E2("Cancelar la salida", "Cancel the departure"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.setUi({ [k]: "" }) }] });
    else {
      out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`A cada pasajero (${n}) le mandamos la devolución de todo su dinero y te decimos si salió. Queda en tu historial. Escribe el motivo: lo ven.`, `We send every passenger (${n}) the refund of all their money and tell you whether it went through. It stays on your record. Write the reason: they see it.`) });
      out.push({ type: "field", k: E2("MOTIVO", "REASON"), val: mot, max: 200, ph: E2("Ej.: la van se dañó", "E.g. the van broke down"), onChange: (v) => c.setUi({ [k]: v.slice(0, 200) }) });
      out.push({ type: "acts", items: [
        { l: E2("Sí, cancelar y devolver", "Yes, cancel and refund"), v: "primary", icon: "close", off: c.pending || mot.trim().length < 4, onClick: () => c.run(() => viajeCancelarSalida(c.d.id, run, mot), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Salida cancelada.", "Departure cancelled.")} ${E2(t.es, t.en)}`; }, () => c.setUi({ [k]: null })) },
        { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [k]: null }) }] });
    }
  }
  if (r.st === "departed") out.push({ type: "acts", items: [{ l: E2("Llegó", "Arrived"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => viajeSalida(c.d.id, run, "llego"), E2("Listo: le pedimos su reseña a cada pasajero.", "Done: we asked every passenger for a review.")) }] });
  return { blocks: out, ed: null };
}

export function viajeDetalle(c: Ctx): Sec {
  const { E2, es, ui } = c, x = c.via?.det, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!x) return { blocks: [{ type: "head", t: E2("Viaje no encontrado", "Trip not found"), onBack: c.closeDet }, { type: "empty", icon: "truck", t: E2("Ese viaje no existe", "That trip does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const stL = ({ pending: E2("ESPERA TU RESPUESTA", "AWAITING YOUR REPLY"), change_proposed: E2("PROPUSISTE OTRA SALIDA", "YOU PROPOSED ANOTHER DEPARTURE"), confirmed: x.detalle === "camino" ? E2("EN CAMINO", "ON THE WAY") : E2("CONFIRMADO", "CONFIRMED"),
    declined: E2("NO HABÍA CUPO", "NO ROOM"), expired: E2("VENCIÓ", "EXPIRED"), cancelled: E2("CANCELADO", "CANCELLED"), done: E2("LLEGÓ", "ARRIVED") } as Record<string, string>)[x.st] ?? x.st.toUpperCase();
  const h = restan(x.resp), payL = rotuloPago(x.st, x.dicho, E2) ?? "—";
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.who, x.numero, { type: "head", eye: `${x.k === "priv" ? E2("VEHÍCULO COMPLETO", "WHOLE VEHICLE") : x.k === "caja" ? E2("ENVÍO DE CAJA", "BOX SHIPMENT") : x.k === "cotiza" ? E2("MUDANZA", "MOVE") : E2("ASIENTO", "SEAT")} · ${stL}`, t: x.numero, s: `${x.who} · ${dia(x.ymd, es)} · ${horaL(x.m)}`, onBack: c.closeDet }),
    x.st === "pending" && x.k === "cotiza" ? (x.precio ? null : { type: "note", tone: "info", icon: "clock", t: h ? E2(`Manda el precio cerrado en ${h} h. Si no, vence. No se cobra nada hasta que el cliente lo acepte.`, `Send the fixed price within ${h} h. Otherwise it expires. Nothing is charged until the client accepts it.`) : E2("Está por vencer.", "About to expire.") })
      : x.st === "pending" ? { type: "note", tone: "info", icon: "clock", t: h ? (x.tot && x.pay === "held" ? E2(`Responde en ${h} h. Si no, vence y pedimos que se suelte la retención de su tarjeta.`, `Reply within ${h} h. Otherwise it expires and we ask for the hold to come off their card.`) : E2(`Responde en ${h} h. Si no, vence.`, `Reply within ${h} h. Otherwise it expires.`)) : E2("Está por vencer.", "About to expire.") } : null,
    { type: "kv", items: [
      { k: E2("SERVICIO", "SERVICE"), v: nm(x.svc) },
      ...(x.k === "caja" ? [{ k: E2("CAJAS", "BOXES"), v: String(x.boxes) }, ...(x.dest ? [{ k: E2("DESTINATARIO", "RECIPIENT"), v: `${x.dest.nombre} · ${x.dest.tel}` }, { k: E2("ENTREGA EN", "DELIVER TO"), v: `${x.dest.dir}, ${x.dest.prov}${x.dest.ref ? ` (${x.dest.ref})` : ""}` }] : x.espera ? [{ k: E2("ENTREGA EN", "DELIVER TO"), v: `${x.prov ? `${x.prov} · ` : ""}${E2("La dirección se ve al confirmar", "The address shows once you confirm")}` }] : []), ...(x.rastreo ? [{ k: E2("RASTREO", "TRACKING"), v: x.rastreo }] : [])]
        : x.k === "cotiza" ? (x.drop || x.espera ? [{ k: E2("VA A", "GOES TO"), v: x.espera ? x.drop ? `${E2("Zona aproximada", "Approximate area")} · ${x.drop}` : E2("La dirección se ve al confirmar", "The address shows once you confirm") : x.drop! }] : []) : [{ k: E2("PASAJEROS", "PASSENGERS"), v: `${pax(x, E2)}${x.childSeat ? E2(" · asiento de niño", " · child seat") : ""}` }]),
      ...(x.bagsExtra ? [{ k: E2("MALETAS EXTRA", "EXTRA BAGS"), v: String(x.bagsExtra) }] : []),
      ...(x.pickup || x.espera ? [{ k: E2("RECOGIDA", "PICKUP"), v: x.pickup ?? (x.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${x.millas} mi` : E2("La dirección se ve al confirmar", "The address shows once you confirm")) }] : []),
      x.k === "cotiza" && !x.precio ? { k: E2("PRECIO CERRADO", "FIXED PRICE"), v: E2("Lo mandas tú, con las fotos", "You send it, from the photos") }
        : x.k === "cotiza" && x.precio && x.st === "pending" ? { k: E2("PRECIO CERRADO", "FIXED PRICE"), v: `${money(x.precio.cents)} · ${E2(`versión ${x.precio.v}`, `version ${x.precio.v}`)} · ${E2("espera al cliente", "awaiting client")}` }
        : { k: E2("PRECIO CERRADO", "FIXED PRICE"), v: x.k !== "cotiza" && !x.tot ? E2("Gratis", "Free") : segunCobros(c, `${money(x.tot)} · ${payL}`, money(x.tot)) },
    ] },
    x.k === "cotiza" && x.fotos.length ? { type: "photos", k: E2("SUS FOTOS", "THEIR PHOTOS"), cols: 3, items: x.fotos.map((u) => ({ bg: `url("${u}")`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) } : null,
    x.k === "caja" && x.dest ? { type: "note", tone: "info", icon: "lock", t: E2(`El destinatario es privado: solo lo ven tú y el cliente, para entregar la caja. Se borra a los ${diasTxt(x.destDias, true)} de entregada.`, `The recipient is private: only you and the client see it, to deliver the box. It is deleted ${diasTxt(x.destDias, false)} after delivery.`) } : null,
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
  ];
  if (x.st === "pending" && x.k === "cotiza") {
    const kM = `vpm:${x.numero}`, kI = `vpi:${x.numero}`, monto = (ui[kM] as string | undefined) ?? "", inc = (ui[kI] as string | undefined) ?? (x.precio?.inc ?? "");
    const cents = numeroDe(monto, leerDolares);
    if (x.precio) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Mandaste ${money(x.precio.cents)} (versión ${x.precio.v}). Vale 48 h. Si lo cambias, el cliente ve la versión nueva.`, `You sent ${money(x.precio.cents)} (version ${x.precio.v}). Valid for 48 h. If you change it, the client sees the new version.`) });
    out.push(cajaDinero(E2, { k: E2("PRECIO CERRADO (DÓLARES)", "FIXED PRICE (DOLLARS)"), val: monto, cero: false, enteros: true, ph: "650", onChange: (v) => c.setUi({ [kM]: v }) }));
    out.push({ type: "field", k: E2("QUÉ INCLUYE", "WHAT IT INCLUDES"), val: inc, max: 200, ph: E2("Camión, 3 personas, mantas y peajes", "Truck, 3 people, blankets and tolls"), onChange: (v) => c.setUi({ [kI]: v.slice(0, 200) }) });
    out.push({ type: "acts", items: [
      { l: x.precio ? E2("Mandar precio nuevo", "Send new price") : E2("Mandar el precio cerrado", "Send the fixed price"), v: "primary", icon: "dollar", off: c.pending || !(cents >= 2000) || inc.trim().length < 4, onClick: () => c.run(() => viajePrecio(c.d.id, x.numero, cents, inc), E2("Precio mandado: el cliente tiene 48 h para aceptarlo.", "Price sent: the client has 48 h to accept it."), () => c.setUi({ [kM]: "" })) },
      { l: E2("No lo hacemos", "We don’t do it"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => viajeResponder(c.d.id, x.numero, "nopuedo"), segunCobros(c, E2("Listo: el cliente sabe. No se cobró nada.", "Done: the client knows. Nothing was charged."), E2("Listo: el cliente ya lo sabe.", "Done: the client knows."))) }] });
  }
  if (x.st === "pending" && x.k !== "cotiza") {
    const otra = ui.vOtra === x.numero;
    out.push({ type: "acts", items: [
      { l: E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => viajeResponder(c.d.id, x.numero, "confirmar"), segunCobros(c, E2("Confirmado: se cobró el viaje.", "Confirmed: the trip was charged."), E2("Confirmado.", "Confirmed."))) },
      { l: x.k === "asiento" ? E2("Otra salida", "Another departure") : E2("Otra hora", "Another time"), v: "secondary", icon: "clock", off: c.pending || (x.k === "asiento" && !x.otras.length), onClick: () => c.setUi({ vOtra: otra ? null : x.numero }) },
      { l: E2("No hay cupo", "No room"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => viajeResponder(c.d.id, x.numero, "nopuedo"), tieneCobros(c) ? (r) => (r?.soltada ? notaAlSoltar(r.soltada, "negocio", E2) : E2("Listo: el cliente sabe y se liberó su dinero.", "Done: the client knows and the money was released.")) : E2("Listo: el cliente ya lo sabe.", "Done: the client knows.")) }] });
    if (otra && x.k !== "asiento") out.push({ type: "chips", k: E2(`¿A QUÉ HORA SÍ PUEDES EL ${dia(x.ymd, es).toUpperCase()}?`, `WHAT TIME CAN YOU DO ${dia(x.ymd, es).toUpperCase()}?`), help: E2("EL CLIENTE TIENE 24 H PARA ACEPTAR", "THE CLIENT HAS 24 H TO ACCEPT"),
      items: HORAS.filter((m) => m !== x.m && Math.abs(m - x.m) <= 240).map((m) => ({ l: horaL(m), v: "filter", onClick: () => c.run(() => viajeResponder(c.d.id, x.numero, "otra", undefined, x.ymd, m), E2(`Propusiste las ${horaL(m)}.`, `You proposed ${horaL(m)}.`), () => c.setUi({ vOtra: null })) })) });
    if (otra && x.k === "asiento") out.push({ type: "chips", k: E2("¿EN QUÉ SALIDA SÍ CABEN?", "WHICH DEPARTURE HAS ROOM?"), help: E2("EL CLIENTE TIENE 24 H PARA ACEPTAR", "THE CLIENT HAS 24 H TO ACCEPT"),
      items: x.otras.map((o) => ({ l: `${dia(o.ymd, es)} · ${horaL(o.m)} · ${o.quedan} ${E2("libres", "open")}`, v: "filter", onClick: () => c.run(() => viajeResponder(c.d.id, x.numero, "otra", o.run), E2(`Propusiste ${dia(o.ymd, es)} a las ${horaL(o.m)}.`, `You proposed ${dia(o.ymd, es)} at ${horaL(o.m)}.`), () => c.setUi({ vOtra: null })) })) });
  }
  if (x.st === "change_proposed" && x.alt) out.push({ type: "note", tone: "info", icon: "clock", t: x.tot && x.pay === "held" ? E2(`Propusiste ${dia(x.alt.ymd, es)} a las ${horaL(x.alt.m)}. Si no le sirve o no contesta, pedimos que se suelte la retención de su tarjeta.`, `You proposed ${dia(x.alt.ymd, es)} at ${horaL(x.alt.m)}. If it does not work or they do not reply, we ask for the hold to come off their card.`) : E2(`Propusiste ${dia(x.alt.ymd, es)} a las ${horaL(x.alt.m)}. Si no le sirve o no contesta, no hay viaje.`, `You proposed ${dia(x.alt.ymd, es)} at ${horaL(x.alt.m)}. If it does not work or they do not reply, there is no trip.`) });
  if (x.st === "confirmed" && x.k === "asiento" && x.run) out.push({ type: "acts", items: [
    { l: E2("Abordó", "Boarded"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => viajeAbordo(c.d.id, x.numero, true), E2("Marcado: abordó.", "Marked: boarded.")) },
    { l: E2("No llegó", "No-show"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => viajeAbordo(c.d.id, x.numero, false), segunCobros(c, E2("Marcado: no llegó. El cobro no cambia.", "Marked: no-show. The charge does not change."), E2("Marcado: no llegó.", "Marked: no-show."))) }] });
  if (x.st === "confirmed" && x.k === "caja") {
    const kR = `vtr:${x.numero}`, code = (ui[kR] as string | undefined) ?? "";
    if (!x.detalle) out.push({ type: "acts", items: [{ l: E2("Recogida hecha", "Picked up"), v: "primary", icon: "bag", off: c.pending, onClick: () => c.run(() => viajeEnvio(c.d.id, x.numero, "recogida"), E2("Listo: el cliente sabe que la recogiste.", "Done: the client knows you picked it up.")) }] });
    if (x.detalle === "recogida") {
      out.push({ type: "field", k: E2("NÚMERO DE RASTREO", "TRACKING NUMBER"), val: code, max: 40, ph: "QC-12345", onChange: (v) => c.setUi({ [kR]: v.replace(/[^A-Za-z0-9-]/g, "").slice(0, 40) }) });
      out.push({ type: "acts", items: [{ l: E2("Salió del almacén", "Left the warehouse"), v: "primary", icon: "truck", off: c.pending || code.length < 4, onClick: () => c.run(() => viajeEnvio(c.d.id, x.numero, "salio", code), E2("Listo: le mandamos el rastreo al cliente.", "Done: we sent the tracking to the client."), () => c.setUi({ [kR]: "" })) }] });
    }
    if (x.detalle === "camino") out.push({ type: "acts", items: [{ l: E2("Entregada", "Delivered"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => viajeEnvio(c.d.id, x.numero, "entregada"), E2("Listo: le pedimos su reseña.", "Done: we asked for their review.")) }] });
  }
  if (x.st === "confirmed" && (x.k === "priv" || x.k === "cotiza")) out.push({ type: "acts", items: [x.detalle === "camino"
    ? { l: E2("Llegó", "Arrived"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => viajePasoPriv(c.d.id, x.numero, "llego"), E2("Listo: le pedimos su reseña.", "Done: we asked for their review.")) }
    : { l: E2("Salió", "It left"), v: "primary", icon: "truck", off: c.pending, onClick: () => c.run(() => viajePasoPriv(c.d.id, x.numero, "salio"), E2("Listo: el cliente sabe que va en camino.", "Done: the client knows it is on the way.")) }] });
  if (x.cambio) out.push({ type: "note", tone: "info", icon: "clock", t: x.cambio.cents != null ? E2(`Le pediste bajar el precio a ${money(x.cambio.cents)}. Hasta que acepte, manda lo acordado.`, `You asked to lower the price to ${money(x.cambio.cents)}. Until they accept, what was agreed stands.`) : E2(`Le pediste cambiar a ${dia(x.cambio.ymd ?? x.ymd, es)} a las ${horaL(x.cambio.m ?? x.m)}. Hasta que acepte, manda lo acordado.`, `You asked to change to ${dia(x.cambio.ymd ?? x.ymd, es)} at ${horaL(x.cambio.m ?? x.m)}. Until they accept, what was agreed stands.`) });
  out.push(...cambiarOCancelar(c, x));
  out.push(...ayudaCita(c, x.numero, x.who));
  out.push({ type: "rows", k: E2("LÍNEA DE TIEMPO", "TIMELINE"), items: x.eventos.map((e, i): Fila => ({ key: `e${i}`, icon: "clock", t: e.note ? nm(e.note) : verbo(e.kind, es), s: new Date(e.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), compact: true, chev: false })) });
  return { blocks: out, ed: null };
}
/* 23 dic (TR-1, reglas 1 y 9) · Lo confirmado: pedir otra hora o bajar el precio (decide el cliente) y cancelar con motivo (vuelve todo). */
function cambiarOCancelar(c: Ctx, x: ViajePanelV): (Bloque | null)[] {
  const { E2, es, ui } = c, kQ = `vq:${x.numero}`, kM = `vqm:${x.numero}`, kD = `vqd:${x.numero}`, kP = `vqp:${x.numero}`, que = (ui[kQ] as string | undefined) ?? null, mot = (ui[kM] as string | undefined) ?? "", out: (Bloque | null)[] = [];
  const cerrar = () => c.setUi({ [kQ]: null, [kM]: "", [kD]: null, [kP]: "", [`vqe:${x.numero}`]: "" }), cambia = x.puede.cambiar && !x.cambio, precio = cambia && x.tot > 100, cobros = tieneCobros(c);
  const pide = x.puede.cancelar && !cobros && !!(x as { pideCobros?: boolean }).pideCobros, cancela = x.puede.cancelar && !pide; // S-148 · con dinero que devolver lo cancela quien lleva Cobros: lo decide el servidor
  if ((precio && !cobros) || pide) out.push({ type: "note", tone: "info", icon: "shield", t: pide ? E2(DEVOLVER_CON_COBROS.es, DEVOLVER_CON_COBROS.en) : E2(PRECIO_CON_COBROS.es, PRECIO_CON_COBROS.en) }); // Seguridad · S-122
  if (!cambia && !cancela) return out;
  if (!que || (que === "cx" && !cancela) || (que === "precio" && !cobros)) return [...out, { type: "acts", items: [
    ...(cambia ? [{ l: x.k === "asiento" ? E2("Cambiar la salida", "Change the departure") : E2("Cambiar la hora", "Change the time"), v: "secondary" as const, icon: "clock" as const, off: c.pending || (x.k === "asiento" && !x.otras.length), onClick: () => c.setUi({ [kQ]: "hora" }) }] : []),
    ...(precio && cobros ? [{ l: E2("Bajar el precio", "Lower the price"), v: "secondary" as const, icon: "dollar" as const, off: c.pending, onClick: () => c.setUi({ [kQ]: "precio" }) }] : []),
    ...(cancela ? [{ l: E2("Cancelar", "Cancel"), v: "ghost" as const, icon: "close" as const, off: c.pending, onClick: () => c.setUi({ [kQ]: "cx" }) }] : [])] }];
  const pedido = E2("Listo: se lo preguntamos a tu cliente.", "Done: we asked your customer."), sinMot = mot.trim().length < 4, volver = { l: E2("No, volver", "No, go back"), v: "ghost" as const, off: c.pending, onClick: cerrar };
  out.push(que === "cx" ? { type: "note", tone: "danger", icon: "warning", t: x.tot && tieneCobros(c) ? E2("Pedimos que vuelva a tu cliente todo lo que pagó. Ve el motivo.", "We request that everything your customer paid goes back. They see the reason.") : E2("Tu cliente ve el motivo.", "Your customer sees the reason.") }
    : { type: "note", tone: "info", icon: "users", t: E2("Tu cliente decide. Si no acepta, queda como está.", "Your customer decides. If they do not accept, it stays as it is.") });
  out.push({ type: "field", k: E2("MOTIVO", "REASON"), val: mot, max: 200, ph: que === "cx" ? E2("Ej.: la van se dañó", "E.g. the van broke down") : E2("Ej.: hay nieve en la ruta", "E.g. snow on the route"), onChange: (v) => c.setUi({ [kM]: v.slice(0, 200) }) });
  if (que === "cx") out.push({ type: "acts", items: [{ l: segunCobros(c, E2("Sí, cancelar y devolver", "Yes, cancel and refund"), E2("Sí, cancelar", "Yes, cancel")), v: "primary", icon: "close", off: c.pending || sinMot, onClick: () => c.run(() => viajeNegocioCancela(c.d.id, x.numero, mot), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Cancelado.", "Cancelled.")} ${x.tot && tieneCobros(c) ? E2(t.es, t.en) : ""}`.trim(); }, cerrar) }, volver] });
  else if (que === "precio") {
    const v = (ui[kP] as string | undefined) ?? "", cents = numeroDe(v, leerDolares, 0);
    out.push(cajaDinero(E2, { k: E2(`PRECIO NUEVO · HOY ${money(x.tot)}`, `NEW PRICE · NOW ${money(x.tot)}`), val: v, cero: false, enteros: true, onChange: (t) => c.setUi({ [kP]: t }) }));
    out.push({ type: "acts", items: [{ l: E2("Pedir el cambio", "Ask for the change"), v: "primary", icon: "check", off: c.pending || sinMot || !(cents >= 100 && cents < x.tot), onClick: () => c.run(() => viajePedirCambio(c.d.id, x.numero, { cents, motivo: mot }), pedido, cerrar) }, volver] });
  } else {
    // Se elige y después se pide: nada sale al tocar una hora.
    const kE = `vqe:${x.numero}`, el = (ui[kE] as string | undefined) ?? "", elegir = (v: string) => c.setUi({ [kE]: v });
    let z: { run?: string; day?: string; m?: number } | null = null;
    if (x.k === "asiento") {
      out.push({ type: "chips", k: E2("¿A QUÉ SALIDA?", "TO WHICH DEPARTURE?"), items: x.otras.map((o) => ({ l: `${dia(o.ymd, es)} · ${horaL(o.m)}`, v: el === o.run ? "selected" as const : "filter" as const, onClick: () => elegir(o.run) })) });
      if (x.otras.some((o) => o.run === el)) z = { run: el };
    } else {
      const d0 = (ui[kD] as string | undefined) ?? x.ymd, dias = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${x.hoy}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
      out.push({ type: "chips", k: E2("DÍA", "DAY"), items: dias.map((d) => ({ l: dia(d, es), v: d === d0 ? "selected" as const : "filter" as const, onClick: () => c.setUi({ [kD]: d }) })) });
      const H = HORAS.filter((m) => !(d0 === x.ymd && m === x.m));
      out.push({ type: "chips", k: E2("HORA", "TIME"), items: H.map((m) => ({ l: horaL(m), v: el === String(m) ? "selected" as const : "filter" as const, onClick: () => elegir(String(m)) })) });
      if (H.some((m) => String(m) === el)) z = { day: d0, m: Number(el) };
    }
    const va = z;
    out.push({ type: "acts", items: [{ l: E2("Pedir el cambio", "Ask for the change"), v: "primary", icon: "check", off: c.pending || sinMot || !va, onClick: () => c.run(() => viajePedirCambio(c.d.id, x.numero, { ...va, motivo: mot }), pedido, cerrar) }, volver] });
  }
  return out;
}
function verbo(k: string, es: boolean) {
  const V: Record<string, [string, string]> = { sent: ["Reservó", "Booked"], accepted: ["Confirmaste", "You confirmed"], declined: ["No había cupo", "No room"], change_proposed: ["Propusiste otra salida", "You proposed another departure"],
    alt_accepted: ["Aceptó la otra salida", "Accepted the other departure"], quote_sent: ["Mandaste el precio", "You sent the price"], quote_ok: ["Aceptó el precio cerrado", "Accepted the fixed price"], quote_no: ["No aceptó el precio", "Declined the price"],
    box_picked: ["Recogida hecha", "Picked up"], box_departed: ["Salió del almacén", "Left the warehouse"], box_delivered: ["Entregada", "Delivered"], alt_declined: ["No le sirvió la otra salida", "The other departure did not work"], expired: ["Venció sin respuesta", "Expired without reply"], cancelled: ["Cancelado", "Cancelled"],
    run_departed: ["Salió", "Left"], run_arrived: ["Llegó", "Arrived"], run_late: ["Va tarde", "Running late"], run_cancelled: ["Cancelaste la salida", "You cancelled the departure"], boarded: ["Abordó", "Boarded"], noshow: ["No llegó", "No-show"],
    payment_captured: ["Se cobró", "Charged"], payment_released: ["Se liberó el dinero", "Money released"], refund: ["Se devolvió el dinero", "Money refunded"], change_asked: ["Pediste un cambio", "You asked for a change"], change_ok: ["Aceptó el cambio", "Accepted the change"], change_kept: ["No aceptó el cambio", "Did not accept the change"], help: ["Pidió ayuda", "Asked for help"] };
  const v = V[k]; return v ? v[es ? 0 : 1] : k;
}
