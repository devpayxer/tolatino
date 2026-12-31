"use client";
/* Las fiestas en el panel (4v · hueco #3 del plan: el diseño solo trae «Tu herramienta»; compuesto con los bloques del panel).
   Hoy: «Fiestas que esperan tu respuesta» (24 h) y las próximas. El detalle: qué celebran, invitados, dónde y a cuántas millas,
   el depósito, «Otra solicitud para ese día» si choca; Confirmar (ocupa el día y, si se llena, declina solas las demás) ·
   Otra hora · No puedo; confirmada: el acuerdo por escrito, «Cancelar la fecha» con motivo (devolución completa) y, pasada la
   fiesta, «Terminó». */
import { abrirTelefono } from "@/lib/nativo/senal";
import { rotuloPago } from "@/lib/como-se-pago";
import { hayQueDevolver, notaAlSoltar, textoPanelCancelar, type DevCuenta } from "@/lib/devolucion-cancelar";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { diaFiesta, EVT } from "@/lib/fiestas-comun";
import type { FiestaPanelV, FilaFiesta } from "@/lib/fiestas-reservas";
import { notaCobros, segunCobros, tieneCobros } from "./cobros-permiso";
import { fiestaCancelarNeg, fiestaContestar, fiestaLlamar, fiestaLlegue, fiestaNoEstaba, fiestaResponder, fiestaTerminar } from "./acciones-fiesta";
import { ayudaCita } from "./Citas";
import type { Ctx, Editor } from "./Panel";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Bi = { es: string; en: string };
export type FiesPanel = { hoy?: FilaFiesta[]; det?: FiestaPanelV | null };
import { usd as money } from "@/lib/dinero-comun";
import { cabezaDe } from "./con-nombre";
const horaL = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const restan = (ms: number | null) => { if (!ms) return null; const h = (ms - Date.now()) / 36e5; return h > 0 ? Math.max(1, Math.round(h)) : 0; };

export function hoyFiestas(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.fies?.hoy ?? [], nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!L.length) return [];
  const esperan = L.filter((x) => x.st === "pending"), resto = L.filter((x) => x.st !== "pending");
  const fila = (x: FilaFiesta): Fila => {
    const ev = EVT.find((z) => z[0] === x.e), h = restan(x.resp);
    return { key: x.numero, icon: x.visita ? "pin" : "party", t: `${x.who} · ${x.visita ? E2("Visita", "Tour") : ev ? (es ? ev[1] : ev[2]) : nm(x.svc)}${x.g ? ` · ${x.g} ${E2("invitados", "guests")}` : ""}`,
      s: `${x.numero} · ${diaFiesta(x.ymd, es)} · ${horaL(x.m)}${x.mismoDia ? E2(` · otra solicitud ese día`, ` · another request that day`) : ""}`,
      tag: x.st === "pending" ? (h ? E2(`RESPONDE EN ${h} H`, `REPLY IN ${h} H`) : E2("VENCE", "EXPIRES")) : x.st === "change_proposed" ? E2("ESPERA AL CLIENTE", "AWAITING CLIENT") : x.tarde ? E2("TE ESTÁN ESPERANDO", "THEY ARE WAITING") : x.acabo ? E2("¿TERMINÓ?", "DONE?") : x.pasada ? E2("EN CURSO", "IN PROGRESS") : E2("CONFIRMADA", "CONFIRMED"),
      tone: x.st === "pending" ? "action" : x.st === "change_proposed" ? "ink" : x.tarde ? "danger" : "signal", chev: true, onClick: () => c.det(`fiesta:${x.numero}`) };
  };
  const out: Bloque[] = [];
  if (esperan.length) out.push({ type: "rows", k: `${E2("FIESTAS QUE ESPERAN TU RESPUESTA", "PARTIES AWAITING YOUR REPLY")} · ${esperan.length}`, items: esperan.map(fila) });
  if (resto.length) out.push({ type: "rows", k: E2("PRÓXIMAS FIESTAS", "UPCOMING PARTIES"), items: resto.map(fila) });
  return out;
}

/* FI-1a, P2 · El día de la fiesta. Qué se puede lo dice el servidor (lib/fiestas-dia.ts › puedeEl). La ubicación se pide solo al marcar «Ya llegué» y no se guarda. */
const dondeEstoy = () => new Promise<{ lat: number; lng: number } | null>((si) => {
  if (typeof navigator === "undefined" || !navigator.geolocation) return si(null);
  navigator.geolocation.getCurrentPosition((p) => si({ lat: p.coords.latitude, lng: p.coords.longitude }), () => si(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
});
function elDia(c: Ctx, num: string, h: NonNullable<FiestaPanelV["hoy"]>): Bloque[] {
  const { E2 } = c, out: Bloque[] = [], id = c.d.id;
  if (h.enCaso) return [{ type: "note", tone: "info", icon: "help", t: E2("El equipo de To'Latino está revisando lo que pasó ese día. Te escribe cuando lo decida.", "The To'Latino team is reviewing what happened that day. It will write to you with the decision.") }];
  if (h.decidido) out.push({ type: "note", tone: "ok", icon: "check", t: E2("El equipo ya revisó lo que pasó ese día.", "The team has reviewed what happened that day.") });
  if (h.noEstabaVence && h.siEstaba) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Le preguntamos al cliente si estaba. Si no contesta en su plazo, se cierra con tu política de cancelación.", "We asked the customer whether they were there. If they do not answer in time, it closes under your cancellation policy.") });
  if (h.tarde && !h.decidido && (!h.llego || h.llego === "lejos")) out.push({ type: "note", tone: "danger", icon: "warning", t: h.resp === "no_voy" ? E2("Dijiste que no vas. El cliente puede cancelar sin perder nada.", "You said you are not coming. The customer can cancel without losing anything.") : h.resp === "voy" ? E2("Dijiste que vas en camino. Marca «Ya llegué» al llegar.", "You said you are on the way. Mark “I’m here” when you arrive.")
    : h.tarde === "cerrado" ? E2("El cliente dice que el salón está cerrado u ocupado. Contéstale ya.", "The customer says the venue is closed or taken. Reply now.") : E2("El cliente dice que no has llegado. Contéstale ya.", "The customer says you have not arrived. Reply now.") });
  if (h.llego) out.push({ type: "note", tone: h.llego === "lejos" ? "warn" : "ok", icon: h.llego === "lejos" ? "warning" : "check", t: h.llego === "cerca" ? E2("Marcaste «Ya llegué» en el lugar.", "You marked “I’m here” at the place.") : h.llego === "lejos" ? E2("Marcaste «Ya llegué», pero tu teléfono estaba lejos del lugar: no cuenta como llegada. Márcalo otra vez al llegar.", "You marked “I’m here”, but your phone was far from the place: it does not count as arriving. Mark it again when you get there.")
    : E2("Marcaste «Ya llegué». No se pudo ver dónde estabas: si hay un problema, lo decide el equipo.", "You marked “I’m here”. We could not see where you were: if there is a problem, the team decides.") });
  const acts = [
    ...(h.llegue ? [{ l: E2("Ya llegué", "I’m here"), v: "primary", icon: "pin", off: c.pending, onClick: () => void c.run(async () => fiestaLlegue(id, num, await dondeEstoy()), (r: { donde?: string }) => (r?.donde === "lejos" ? E2("Tu teléfono está lejos del lugar: márcalo otra vez al llegar.", "Your phone is far from the place: mark it again when you get there.") : E2("Listo: el cliente ya lo sabe.", "Done: the customer knows."))) }] : []),
    ...(h.contestar ? [{ l: E2("Voy en camino", "I’m on my way"), v: "secondary", icon: "clock", off: c.pending, onClick: () => void c.run(() => fiestaContestar(id, num, "voy"), E2("Listo: ya lo sabe.", "Done: they know.")) }] : []),
    ...(h.llamar ? [{ l: E2("Llamar al cliente", "Call the customer"), v: "secondary", icon: "phone", off: c.pending, onClick: () => void c.run(() => fiestaLlamar(id, num), undefined, (r: { tel?: string }) => { if (r?.tel) abrirTelefono(r.tel); }) }] : []),
    ...(h.noEstaba ? [{ l: E2("El cliente no estaba", "Customer wasn’t there"), v: "ghost", icon: "close", off: c.pending, onClick: () => void c.run(() => fiestaNoEstaba(id, num), E2("Le preguntamos al cliente. Te avisamos.", "We asked the customer. We will let you know.")) }] : []),
  ];
  if (acts.length) out.push({ type: "acts", items: acts });
  if (h.contestar) {
    const k = `fnv:${num}`;
    out.push({ type: "acts", items: [{ l: c.ui[k] ? E2("Sí, no voy: que cancele", "Yes, I’m not coming") : E2("No voy a llegar", "I can’t make it"), v: "ghost", icon: "close", off: c.pending, onClick: () => (c.ui[k] ? void c.run(() => fiestaContestar(id, num, "no_voy"), E2("Listo: el cliente puede cancelar sin perder nada.", "Done: the customer can cancel without losing anything.")) : c.setUi({ [k]: "1" })) }] });
  }
  if (h.llego && h.llego !== "lejos" && !h.tarde && !h.noEstabaVence && !h.noEstaba && h.min >= 0 && !h.terminar) out.push({ type: "note", tone: "ink", icon: "info", t: E2(`¿No hay nadie? Llama al cliente dos veces, con 5 minutos entre una y otra, y espera ${h.plazos.espera} minutos: ahí sale «El cliente no estaba».`, `Nobody there? Call the customer twice, 5 minutes apart, and wait ${h.plazos.espera} minutes: then “Customer wasn’t there” shows up.`) });
  return out;
}

export function fiestaDetalle(c: Ctx): Sec {
  const { E2, es, ui } = c, x = c.fies?.det, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!x) return { blocks: [{ type: "head", t: E2("Fiesta no encontrada", "Party not found"), onBack: c.closeDet }, { type: "empty", icon: "party", t: E2("Esa fiesta no existe", "That party does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const ev = EVT.find((z) => z[0] === x.e), dia = diaFiesta(x.ymd, es);
  const stL = ({ pending: E2("ESPERA TU RESPUESTA", "AWAITING YOUR REPLY"), change_proposed: E2("PROPUSISTE OTRA HORA", "YOU PROPOSED ANOTHER TIME"), confirmed: E2("CONFIRMADA", "CONFIRMED"), declined: E2("NO PUDISTE", "DECLINED"),
    expired: E2("VENCIÓ", "EXPIRED"), cancelled: E2("CANCELADA", "CANCELLED"), done: E2("TERMINADA", "DONE") } as Record<string, string>)[x.st] ?? x.st.toUpperCase();
  const h = restan(x.resp), resto = Math.max(0, x.tot - x.dep);
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.who, x.numero, { type: "head", eye: `${x.visita ? E2("VISITA AL SALÓN", "VENUE TOUR") : E2("FIESTA", "PARTY")} · ${stL}`, t: x.numero, s: `${x.who} · ${dia} · ${horaL(x.m)}`, onBack: c.closeDet }),
    x.st === "pending" ? { type: "note", tone: "info", icon: "clock", t: h ? (x.dep && x.pay === "held" ? E2(`Responde en ${h} h. Si no, vence y pedimos que se suelte la retención del depósito de su tarjeta.`, `Reply within ${h} h. Otherwise it expires and we ask for the deposit hold to come off their card.`) : E2(`Responde en ${h} h. Si no, vence.`, `Reply within ${h} h. Otherwise it expires.`)) : E2("Está por vencer.", "About to expire.") } : null,
    { type: "kv", items: [
      { k: E2("SERVICIO", "SERVICE"), v: `${nm(x.svc)}${x.k === "unid" && x.qty > 1 ? ` × ${x.qty}` : x.horas ? ` · ${x.horas} h` : ""}` },
      ...(x.visita ? [] : [{ k: E2("CELEBRAN", "CELEBRATING"), v: ev ? (es ? ev[1] : ev[2]) : "—" }, { k: E2("INVITADOS", "GUESTS"), v: x.g ? String(x.g) : "—" }]),
      { k: E2("DÓNDE", "WHERE"), v: !x.donde || x.donde.k === "local" ? E2("En tu local", "At your place") : x.donde.t ? `${x.donde.t}${x.donde.mi != null ? ` · ${x.donde.mi} mi` : ""}` : x.donde.borrada ? E2("Dirección borrada", "Address erased") : x.donde.mi != null ? `${E2("Zona aproximada", "Approximate area")} · ${x.donde.mi} mi` : ["pending", "change_proposed"].includes(x.st) ? E2("La dirección se ve al confirmar", "The address shows once you confirm") : "—" },
      { k: E2("TOTAL", "TOTAL"), v: x.k === "cotiza" ? `${E2("Desde ", "From ")}${money(x.tot)}` : x.tot ? money(x.tot) : E2("Gratis", "Free") },
      { k: E2("DEPÓSITO", "DEPOSIT"), v: x.dep ? segunCobros(c, `${money(x.dep)} · ${rotuloPago(x.st, x.dicho, E2) ?? "—"}`, money(x.dep)) : E2("Sin depósito", "No deposit") },
    ] },
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
  ];
  if (x.otras.length && ["pending", "change_proposed"].includes(x.st)) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Otra solicitud para ese día: ${x.otras.map((o) => `${o.numero} (${o.who}, ${horaL(o.m)}, ${o.st === "confirmed" ? "confirmada" : "esperando"})`).join(" · ")}. Si confirmas y se llena el día, las demás se declinan solas.`, `Another request for that day: ${x.otras.map((o) => `${o.numero} (${o.who}, ${horaL(o.m)}, ${o.st === "confirmed" ? "confirmed" : "waiting"})`).join(" · ")}. If you confirm and the day fills, the others are declined automatically.`) });
  if (x.st === "pending") {
    const otra = ui.fOtra === x.numero;
    out.push({ type: "acts", items: [
      { l: E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending || x.ocupadoManual, onClick: () => c.run(() => fiestaResponder(c.d.id, x.numero, "confirmar"), x.visita ? E2("Visita confirmada.", "Tour confirmed.") : segunCobros(c, E2("Confirmada: la fecha es suya, se cobró el depósito y se mandó el acuerdo.", "Confirmed: the date is theirs, the deposit was charged and the agreement sent."), E2("Confirmada: la fecha es suya y se mandó el acuerdo.", "Confirmed: the date is theirs and the agreement was sent."))) },
      { l: E2("Otra hora", "Another time"), v: "secondary", icon: "clock", off: c.pending || !x.libreHoras.length, onClick: () => c.setUi({ fOtra: otra ? null : x.numero }) },
      { l: E2("No puedo", "I can’t"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => fiestaResponder(c.d.id, x.numero, "nopuedo"), tieneCobros(c) ? (r) => (r?.soltada ? notaAlSoltar(r.soltada, "negocio", E2) : E2("Listo: el cliente sabe y se liberó su depósito.", "Done: the client knows and the deposit was released.")) : E2("Listo: el cliente ya lo sabe.", "Done: the client knows.")) }] });
    if (x.ocupadoManual) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Marcaste ese día como ocupado en tu calendario. Libéralo en Calendario y depósito para confirmar, o usa «No puedo».", "You marked that day as booked in your calendar. Free it in Calendar and deposit to confirm, or use “Can’t”.") });
    if (otra) out.push({ type: "chips", k: E2("¿A QUÉ HORA SÍ PUEDES ESE DÍA?", "WHAT TIME CAN YOU DO THAT DAY?"), help: E2("EL CLIENTE TIENE 24 H PARA ACEPTAR", "THE CLIENT HAS 24 H TO ACCEPT"),
      items: x.libreHoras.map((m) => ({ l: horaL(m), v: "filter", onClick: () => c.run(() => fiestaResponder(c.d.id, x.numero, "otra", m), E2(`Propusiste las ${horaL(m)}.`, `You proposed ${horaL(m)}.`), () => c.setUi({ fOtra: null })) })) });
  }
  if (x.st === "change_proposed" && x.alt != null) out.push({ type: "note", tone: "info", icon: "clock", t: x.dep && x.pay === "held" ? E2(`Propusiste las ${horaL(x.alt)}. Si no le sirve o no contesta en 24 h, pedimos que se suelte la retención del depósito de su tarjeta.`, `You proposed ${horaL(x.alt)}. If it does not work or they do not reply within 24 h, we ask for the deposit hold to come off their card.`) : E2(`Propusiste las ${horaL(x.alt)}. Si no le sirve o no contesta en 24 h, no hay fiesta.`, `You proposed ${horaL(x.alt)}. If it does not work or they do not reply within 24 h, there is no party.`) });
  if (x.st === "confirmed" && !x.visita && x.acuerdo) out.push({ type: "note", tone: "ok", icon: "check", t: E2(`Acuerdo por escrito · versión ${x.acuerdo.v}: total ${money(x.acuerdo.fee)}, depósito ${money(x.acuerdo.credit)}${segunCobros(c, ` (${rotuloPago(x.st, x.dicho, E2) ?? "—"})`, "")}, resto ${money(resto)} que te paga directo. Cancela gratis hasta ${x.cancel} días antes.`, `Written agreement · version ${x.acuerdo.v}: total ${money(x.acuerdo.fee)}, deposit ${money(x.acuerdo.credit)}${segunCobros(c, ` (${rotuloPago(x.st, x.dicho, E2) ?? "—"})`, "")}, rest ${money(resto)} paid to you directly. Free cancellation up to ${x.cancel} days before.`) });
  if (x.hoy) out.push(...elDia(c, x.numero, x.hoy));
  if (x.hoy?.terminar) out.push({ type: "acts", items: [{ l: E2("Terminó", "It’s done"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => fiestaTerminar(c.d.id, x.numero), E2("Listo: le pedimos su reseña.", "Done: we asked for their review.")) }] });
  if (x.st === "confirmed" && !x.pasada) {
    const k = `fcx:${x.numero}`, mot = (ui[k] as string | undefined) ?? null, falta = notaCobros(c, (x as { pideCobros?: boolean }).pideCobros ?? hayQueDevolver({ status: x.st, pay: x.pay }));
    if (falta) out.push(falta);
    else if (mot == null) out.push({ type: "acts", items: [{ l: x.visita ? E2("Cancelar la visita", "Cancel the tour") : E2("Cancelar la fecha", "Cancel the date"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.setUi({ [k]: "" }) }] });
    else {
      out.push({ type: "note", tone: "danger", icon: "warning", t: !tieneCobros(c) ? E2("Queda en tu historial. Escribe el motivo: el cliente lo ve.", "It stays on your record. Write the reason: the client sees it.") : E2("Si cancelas, le mandamos al cliente la devolución completa de su depósito y te decimos si salió. Queda en tu historial. Escribe el motivo: el cliente lo ve.", "If you cancel, we send the client the full refund of their deposit and tell you whether it went through. It stays on your record. Write the reason: the client sees it.") });
      out.push({ type: "field", k: E2("MOTIVO", "REASON"), val: mot, max: 200, ph: E2("Ej.: se nos dañó el aire del salón", "E.g. the venue A/C broke down"), onChange: (v) => c.setUi({ [k]: v.slice(0, 200) }) });
      out.push({ type: "acts", items: [
        { l: segunCobros(c, E2("Sí, cancelar y devolver", "Yes, cancel and refund"), E2("Sí, cancelar", "Yes, cancel")), v: "primary", icon: "close", off: c.pending || mot.trim().length < 4, onClick: () => c.run(() => fiestaCancelarNeg(c.d.id, x.numero, mot), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Cancelada.", "Cancelled.")} ${segunCobros(c, E2(t.es, t.en), "")}`.trim(); }, () => c.setUi({ [k]: null })) },
        { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [k]: null }) }] });
    }
  }
  if (x.motivoNeg) out.push({ type: "note", tone: "ink", icon: "close", t: E2(`Cancelaste: «${x.motivoNeg}».`, `You cancelled: “${x.motivoNeg}”.`) });
  out.push(...ayudaCita(c, x.numero, x.who));
  out.push({ type: "rows", k: E2("LÍNEA DE TIEMPO", "TIMELINE"), items: x.eventos.map((e, i): Fila => ({ key: `e${i}`, icon: "clock", t: e.note ? nm(e.note) : verbo(e.kind, es), s: new Date(e.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), compact: true, chev: false })) });
  return { blocks: out, ed: null };
}
function verbo(k: string, es: boolean) {
  const V: Record<string, [string, string]> = { sent: ["Pidió la fecha", "Requested the date"], accepted: ["Confirmaste", "You confirmed"], declined: ["No pudiste", "You declined"], change_proposed: ["Propusiste otra hora", "You proposed another time"],
    alt_accepted: ["Aceptó la otra hora", "Accepted the other time"], alt_declined: ["No le sirvió la otra hora", "The other time did not work"], expired: ["Venció sin respuesta", "Expired without reply"], cancelled: ["Cancelada", "Cancelled"], done: ["Terminó", "Done"],
    day_case: ["Pasó al equipo de To'Latino", "Sent to the To'Latino team"], payment_captured: ["Se cobró el depósito", "Deposit charged"], payment_released: ["Se liberó el depósito", "Deposit released"], refund: ["Se devolvió el depósito", "Deposit refunded"] };
  const v = V[k]; return v ? v[es ? 0 : 1] : k;
}
