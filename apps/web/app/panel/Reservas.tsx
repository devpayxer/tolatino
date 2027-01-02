"use client";
/* Reservaciones en el panel (Panel v2 · reqRow k='rsv', detBlocks de una reservación, Clientes y Lo que vendes ›
   Reservaciones: rvsum, evbuy, rvar, mesas por área, grupos, turnos, duración, días sin reservaciones, reglas y «Así lo ve
   el cliente»). La disponibilidad y los estados los decide el servidor (lib/reservas.ts). */
import { abre } from "@/lib/equipo-partes";
import { direccionDe } from "@/app/_buscar/ir";
import { candadoPro, ctaPro, siVendePro } from "./pro-cta";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { FiltroMesa, FilaMesa, MotivoCxMesa, mesaDetalle, mesasPanel, PropVista, rsvAjustes } from "@/lib/reservas";
import { mesaCambio, mesaPaso, mesaPerdonar, mesaProponer, reservasAjustes, reservasBloqueo, reservasModulo } from "./acciones-reservas";
import { mensajeAbrir } from "./acciones-mensajes";
import { evpEnReservaciones } from "./EventoPrivado";
import { filaAjusteBloques } from "./FilaHoy";
import type { EsperanMesa } from "@/lib/mesa-espera";
import type { Ctx, Editor } from "./Panel";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { antesDe, hastaEl, horasTxt, laHora } from "@/lib/plazo-txt";
import { verBloque } from "./ver-bloque";
import { cabezaDe, filaDe } from "./con-nombre";

export type RsvPanel = {
  vivas?: FilaMesa[]; lista?: Awaited<ReturnType<typeof mesasPanel>>; f?: FiltroMesa; q?: string; pendPed?: number; pendRsv?: number;
  det?: Awaited<ReturnType<typeof mesaDetalle>>; aj?: Awaited<ReturnType<typeof rsvAjustes>>; esperan?: EsperanMesa[]; fila?: import("@/lib/fila-hoy").FilaPanel | null;
};
type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Paso = "confirmar" | "otra" | "nohay" | "llegaron" | "nollegaron" | "sefueron" | "cancelar" | "sivinieron";
const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const AREAS = [["salon", "Salón", "Dining room", "restaurant"], ["terraza", "Terraza", "Patio", "coffee"], ["barra", "Barra", "Bar", "drink"]] as const;
const SZ = [2, 4, 6, 8] as const;
const MDAY = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const OCC = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { cumple: E2("Cumpleaños", "Birthday"), aniv: E2("Aniversario", "Anniversary"), cita: E2("Cita", "Date night"), neg: E2("Negocios", "Business"), cele: E2("Celebración", "Celebration") }; };
const NEED = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { bebe: E2("Silla para bebé", "High chair"), ruedas: E2("Silla de ruedas", "Wheelchair"), alergia: E2("Alergias", "Allergies"), tranq: E2("Mesa tranquila", "Quiet table") }; };
const masDias = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const TG = (E2: Ctx["E2"]): Record<string, [string, string] | undefined> => ({
  ok: [E2("CONFIRMADA", "CONFIRMED"), "signal"], alt: [E2("OTRA HORA", "NEW TIME"), "action"], in: [E2("SENTADOS", "SEATED"), "action"], done: [E2("TERMINADA", "DONE"), "neutral"],
  nos: [E2("NO LLEGÓ", "NO-SHOW"), "danger"], no: [E2("NO SE PUDO", "DECLINED"), "danger"], exp: [E2("SIN RESPUESTA", "NO REPLY"), "danger"], cx: [E2("CANCELADA", "CANCELLED"), "neutral"],
});
const areaL = (c: Ctx, k: string) => { const a = AREAS.find((z) => z[0] === k); return a ? (c.es ? a[1] : a[2]) : k; };
const diaL = (c: Ctx, ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`), w = MDAY(c.es)[d.getUTCDay()]!, m = MES(c.es)[d.getUTCMonth()]!, num = d.getUTCDate();
  const base = c.es ? `${num} ${m}` : `${m} ${num}`;
  return n === 0 ? `${c.E2("Hoy", "Today")} ${base}` : n === 1 ? `${c.E2("Mañana", "Tomorrow")} ${base}` : `${w} ${base}`;
};

/* Responder o mover una reservación; el aviso dice lo que ve el cliente. */
function paso(c: Ctx, x: { numero: string; who: string }, p: Paso) {
  const { E2 } = c, n = x.who.split(" ")[0];
  const t = {
    confirmar: E2(`${n} ya ve su mesa confirmada.`, `${n} now sees the table confirmed.`), otra: E2(`${n} ya ve la hora que le propones.`, `${n} now sees the time you suggest.`),
    nohay: E2(`${n} ya ve que no hay mesa.`, `${n} now sees there is no table.`), llegaron: E2("Anotado · en su mesa.", "Noted · seated."),
    nollegaron: E2(`Anotado · no llegaron. ${n} ya lo sabe.`, `Noted · no-show. ${n} now knows.`), sefueron: E2("Anotado · mesa libre.", "Noted · table free."), cancelar: "",
    sivinieron: E2(`Corregido: ${n} ya no sale como que no llegó.`, `Corrected: ${n} no longer shows as a no-show.`),
  }[p];
  c.run(() => mesaPaso(c.d.id, x.numero, p), t);
}
/* C-11a · «Escribirle»: abre la conversación con ese cliente (mesa o pedido). Sale solo si el servidor dijo que se puede (permiso «Mensajes», 7 días, sin bloqueo). */
export const escribirle = (c: Ctx, numero: string) => (c.msj?.escribe
  ? { l: c.E2("Escribirle", "Message"), v: "secondary" as const, icon: "chat", off: c.pending, onClick: () => c.run(() => mensajeAbrir(c.d.id, numero), undefined, (r: { hilo: string }) => c.nav(`/panel/${c.d.id}/mensajes?det=msg:${r.hilo}&op=${encodeURIComponent(numero)}`)) } : null);
const MOTIVOS = (E2: Ctx["E2"]): [MotivoCxMesa, string][] => [["cierre", E2("Ese día cerramos", "We are closed that day")], ["error", E2("La mesa no estaba libre", "The table was not free")], ["evento", E2("Evento privado", "Private event")], ["otro", E2("No podemos a esa hora", "We can't at that time")]];
/* C-11a · Cancelar una mesa confirmada: primero por qué (lo lee el cliente) y después «Sí, cancelar». */
function cancelarMesa(c: Ctx, x: { numero: string; who: string }): Bloque[] {
  const { E2 } = c, k = `rsvCx:${x.numero}`, m = c.ui[k] as MotivoCxMesa | "" | null | undefined, n = x.who.split(" ")[0]!, cierra = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("cat");
  if (m == null) return [{ type: "acts", items: [{ l: E2("Cancelar la reservación", "Cancel the reservation"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.setUi({ [k]: "" }) }] }];
  return [
    { type: "chips", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: MOTIVOS(E2).map(([v, l]) => ({ l, v: m === v ? "selected" : "filter", onClick: () => c.setUi({ [k]: v }) })) },
    { type: "note", tone: "warn", icon: "warning", t: E2(`Le avisamos a ${n} al momento y le enseñamos otras mesas. ${m !== "cierre" ? "Esta mesa vuelve a salir en tu página." : cierra ? "Ese día queda cerrado en Reservaciones (lo puedes abrir otra vez); las otras mesas confirmadas de ese día siguen: cancélalas también." : "Pide a quien lleva «Lo que vendes» que cierre ese día en Reservaciones: hasta entonces tu página lo sigue ofreciendo."}`, `We tell ${n} right away and show them other tables. ${m !== "cierre" ? "This table goes back on your page." : cierra ? "That day is closed in Reservations (you can open it again); the other confirmed tables that day stand: cancel them too." : "Ask whoever runs “What you sell” to close that day in Reservations: until then your page keeps offering it."}`) },
    { type: "acts", items: [{ l: E2("Sí, cancelar", "Yes, cancel"), v: "primary", icon: "close", off: c.pending || !m, onClick: () => c.run(() => mesaPaso(c.d.id, x.numero, "cancelar", m), E2(`${n} ya sabe que se canceló.`, `${n} now knows it was cancelled.`), () => c.setUi({ [k]: null })) },
      { l: E2("Volver", "Back"), v: "secondary", icon: null, off: c.pending, onClick: () => c.setUi({ [k]: null }) }] },
  ];
}
/* C-11a · Otro día u otra hora, para una mesa confirmada o una solicitud: se elige el día (empieza en el suyo), una hora con mesa de ese día, y se propone. */
function otraHora(c: Ctx, x: NonNullable<NonNullable<Ctx["rsv"]>["det"]>): Bloque[] {
  const { E2, es } = c, V = x.proponer, D = V?.dias ?? [], k = `rsvHr:${x.numero}`, kd = `rsvDia:${x.numero}`, v = c.ui[k] as number | "" | null | undefined, n = x.quien.split(" ")[0]!, pend = x.st === "pend";
  if (V?.tope) return [{ type: "note", tone: "info", icon: "clock", t: es ? V.tope.es : V.tope.en }];
  if (!V || !D.length) return [];
  if (v == null) return [{ type: "acts", items: [{ l: pend ? E2("Proponer otro día u hora", "Suggest another day or time") : E2("Proponer otra hora", "Suggest another time"), v: "secondary", icon: "calendar", off: c.pending, onClick: () => c.setUi({ [k]: "", [kd]: null }) }] }];
  const d = D.find((z) => z.ymd === c.ui[kd]) ?? D.find((z) => z.ymd >= x.ymd) ?? D[0]!, otro = d.ymd !== x.ymd, h = v !== "" && d.horas.includes(v) ? v : null, dl = diaL(c, d.ymd, d.dia);
  const plazo = otro ? horasTxt(V.plazo, es) : horasTxt(2, es);
  return [
    { type: "chips", k: E2("DÍAS CON MESA", "DAYS WITH A TABLE"), items: D.map((z) => ({ l: diaL(c, z.ymd, z.dia), v: z.ymd === d.ymd ? "selected" : "filter", onClick: () => c.setUi({ [kd]: z.ymd, [k]: "" }) })) },
    { type: "chips", k: E2("HORAS CON MESA ESE DÍA", "TIMES WITH A TABLE THAT DAY"), items: d.horas.map((m) => ({ l: hora(m), v: h === m ? "selected" : "filter", onClick: () => c.setUi({ [k]: m }) })) },
    { type: "note", tone: "info", icon: "calendar", t: pend
      ? E2(`Si ${n} acepta, su mesa queda confirmada. Tiene hasta ${plazo} para contestar, siempre antes de la hora que pidió; si no contesta, la solicitud se cierra. Mientras tanto le guardas la mesa.`, `If ${n} accepts, the table is confirmed. They have up to ${plazo} to reply, always before the time they asked for; otherwise the request closes. Meanwhile you hold the table.`)
      : E2(`Su mesa sigue en pie hasta que ${n} conteste (tiene hasta ${plazo}, siempre antes de su hora). Mientras tanto le guardas las dos.`, `Their table stands until ${n} replies (they have up to ${plazo}, always before their time). Meanwhile you hold both.`) },
    { type: "acts", items: [{ l: h === null ? E2("Elige una hora", "Choose a time") : `${E2("Proponer", "Suggest")} ${hora(h)}${otro ? ` · ${dl}` : ""}`, v: "primary", icon: "check", off: c.pending || h === null, onClick: () => { if (h !== null) c.run(() => mesaProponer(c.d.id, x.numero, { ymd: d.ymd, m: h }), otro ? E2(`${n} ya ve el día y la hora que le propones.`, `${n} now sees the day and time you suggest.`) : E2(`${n} ya ve la hora que le propones.`, `${n} now sees the time you suggest.`), () => c.setUi({ [k]: null, [kd]: null })); } },
      { l: E2("Volver", "Back"), v: "secondary", icon: null, off: c.pending, onClick: () => c.setUi({ [k]: null, [kd]: null }) }] },
  ];
}
/* La hora que propuso el restaurante, con su día cuando es otro: «las 6:00 PM» / «vie 25 dic · 6:00 PM». */
const propuestaL = (c: Ctx, x: { ymd: string }, p: PropVista) => { const t = diaL(c, p.ymd, p.dia); return p.ymd === x.ymd ? (c.es ? laHora(hora(p.h)) : hora(p.h)) : `${c.es ? t.charAt(0).toLowerCase() + t.slice(1) : t} · ${hora(p.h)}`; };
const accionesPend = (c: Ctx, x: { numero: string; who: string }) => [
  { l: c.E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "confirmar") },
  { l: c.E2("Otra hora", "Other time"), v: "secondary", icon: "clock", off: c.pending, onClick: () => paso(c, x, "otra") },
  { l: c.E2("No hay mesa", "No table"), v: "secondary", icon: null, off: c.pending, onClick: () => paso(c, x, "nohay") },
];

/* Fila de una reservación (reqRow k='rsv'): pendiente con Confirmar / Otra hora / No hay mesa; las demás con su etiqueta. */
export function rsvRow(c: Ctx, x: FilaMesa, conActs = true): Fila {
  const { E2, es } = c, tg = x.chg ? [E2("PIDE CAMBIO", "CHANGE ASKED"), "action"] as const : TG(E2)[x.st];
  return filaDe(c, x.who, x.numero, {
    icon: "restaurant", t: `${E2("Reservación", "Reservation")} #${x.numero}`, s: `${x.who} · ${es ? x.s.es : x.s.en}`,
    tag: tg ? tg[0] : null, tone: tg ? tg[1] : "neutral", chev: !conActs || x.chg, onClick: () => c.det(`rsv:${x.numero}`),
    acts: conActs && x.st === "pend" ? accionesPend(c, x) : undefined, bd: x.st === "pend" || x.chg ? "1.5px solid var(--tl-ink)" : undefined,
  });
}
/* C-11a (S12) · Los que tocaron «Avísame si se libera»: cuántos, para qué hora y para cuántas personas. No hay nada que contestar: la mesa que se libera se le ofrece sola al primero. */
const grupos = (E2: Ctx["E2"], n: number) => (n === 1 ? E2("1 espera", "1 waiting") : E2(`${n} esperan`, `${n} waiting`));
export function esperanBloques(c: Ctx): Bloque[] {
  const { E2 } = c, L = c.rsv?.esperan ?? [];
  if (!L.length) return [];
  return [{ type: "rows", k: E2("ESPERAN QUE SE LIBERE UNA MESA", "WAITING FOR A TABLE TO OPEN UP"), items: L.map((x) => ({
    icon: "clock", t: `${diaL(c, x.ymd, x.dia)} · ${hora(x.h)}`, compact: true, chev: false,
    s: [`${x.p} ${x.p === 1 ? E2("persona", "guest") : E2("personas", "guests")}`, x.guardadas ? E2(`${x.guardadas} con la mesa guardada por unos minutos`, `${x.guardadas} with a table held for a few minutes`) : null].filter(Boolean).join(" · "),
    tag: x.esperan ? grupos(E2, x.esperan) : null, tone: "action" as const })) },
    { type: "note", tone: "info", icon: "calendar", t: E2("No tienes que hacer nada: si cancelan una mesa a esa hora o agregas mesas, se la ofrecemos al primero de la fila.", "Nothing to do: if a table at that time is cancelled or you add tables, we offer it to the first in line.") }];
}
/* Para Hoy: las que esperan respuesta y las de hoy (confirmadas, sentados, otra hora propuesta). */
export function hoyMesas(c: Ctx): { pend: Fila[]; agenda: Fila[] } {
  const V = c.rsv?.vivas ?? [];
  return { pend: V.filter((x) => x.st === "pend" || x.chg).map((x) => rsvRow(c, x)), agenda: [...V.filter((x) => x.dia === 0 && ["ok", "in", "alt"].includes(x.st)).map((x) => rsvRow(c, x, false)), ...hoyEsperan(c)] };
}

function hoyEsperan(c: Ctx): Fila[] {
  const { E2 } = c, L = (c.rsv?.esperan ?? []).filter((x) => x.dia === 0 && x.esperan), n = L.reduce((m, x) => m + x.esperan, 0);
  return n ? [{ icon: "clock", t: E2("Esperan que se libere una mesa hoy", "Waiting for a table to open up today"), s: [...new Set(L.map((x) => hora(x.h)))].slice(0, 4).join(" · "), tag: grupos(E2, n), tone: "action", chev: true, onClick: () => c.nav(`/panel/${c.d.id}/clientes?t=rsv`) }] : [];
}

/* Detalle de una reservación (detBlocks k='rsv'). */
export function rsvDetalle(c: Ctx): Sec {
  const { E2, es } = c, x = c.rsv?.det;
  if (!x) return { blocks: [{ type: "head", t: E2("Reservación no encontrada", "Reservation not found"), onBack: c.closeDet }, { type: "empty", icon: "restaurant", t: E2("Esa reservación no existe", "That reservation does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const P = `${x.p} ${x.p === 1 ? E2("persona", "guest") : E2("personas", "guests")}`, cuando = `${diaL(c, x.ymd, x.dia)} · ${hora(x.h)}`, who = { numero: x.numero, who: x.quien };
  const tg = TG(E2)[x.st];
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.quien, x.numero, { type: "head", eye: `${E2("RESERVACIÓN", "RESERVATION")} · ${x.quien.toUpperCase()}`, t: `${E2("Reservación", "Reservation")} #${x.numero}`, s: `${cuando} · ${P} · ${areaL(c, x.area)}${tg ? ` · ${tg[0]}` : x.st === "pend" ? E2(" · POR CONFIRMAR", " · TO CONFIRM") : ""}`, onBack: c.closeDet }),
    { type: "kv", items: [{ k: E2("CLIENTE", "CLIENT"), v: x.otro ? `${x.otro} (${E2("reservó", "booked by")} ${x.quien})` : x.quien }, { k: E2("CUÁNDO", "WHEN"), v: cuando }, { k: E2("PERSONAS", "GUESTS"), v: String(x.p) }, { k: E2("ÁREA", "AREA"), v: areaL(c, x.area) }] },
  ];
  // 9n-2 · Su historial con tu negocio (L271): cuántas veces no llegó en el último año; solo lo de tu negocio.
  if (x.historial && (x.historial.nos > 0 || x.historial.vino > 0)) out.push({ type: "note", tone: x.historial.nos > 0 ? "warn" : "info", icon: "clock",
    t: x.historial.nos > 0
      ? E2(`En el último año no llegó ${x.historial.nos} ${x.historial.nos === 1 ? "vez" : "veces"} a tu negocio${x.historial.vino ? ` y vino ${x.historial.vino}` : ""}.`, `In the last year they did not show up ${x.historial.nos} ${x.historial.nos === 1 ? "time" : "times"} at your business${x.historial.vino ? ` and came ${x.historial.vino}` : ""}.`)
      : E2(`Ya vino ${x.historial.vino} ${x.historial.vino === 1 ? "vez" : "veces"} en el último año. Nunca dejó la mesa vacía.`, `They came ${x.historial.vino} ${x.historial.vino === 1 ? "time" : "times"} in the last year. Never a no-show.`) });
  if (x.tarde) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Avisó que llega ${x.tarde} min tarde. Le guardas la mesa ${x.hold} min después de la hora.`, `They said they will be ${x.tarde} min late. You hold the table ${x.hold} min past the time.`) });
  if (x.nota) out.push({ type: "note", tone: "warn", icon: "edit", t: `${E2("Nota del cliente: ", "Client note: ")}${x.nota}` });
  const extra = [x.occ ? { icon: "star", t: E2("Ocasión", "Occasion"), s: OCC(es)[x.occ] } : null, x.needs.length ? { icon: "users", t: E2("Necesitan", "Needs"), s: x.needs.map((k) => (NEED(es)[k])).join(" · ") } : null]
    .filter(Boolean).map((r) => ({ ...r!, compact: true, chev: false } as Fila));
  if (extra.length) out.push({ type: "rows", k: E2("DETALLE", "DETAIL"), items: extra });
  if (x.st === "alt" && x.alt) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Propusiste ${propuestaL(c, x, x.alt)} · ${areaL(c, x.alt.area)}. El cliente tiene ${hastaEl(x.alt.hasta, true)} para responder; si no, la solicitud se cierra.`, `You proposed ${propuestaL(c, x, x.alt)} · ${areaL(c, x.alt.area)}. The client has ${hastaEl(x.alt.hasta, false)} to reply; otherwise the request closes.`) });
  if (x.chg?.st === "pend") {
    // El cliente pidió cambiar su reservación confirmada (compuesto: el diseño no trae este lado). La actual sigue en pie.
    const n = x.quien.split(" ")[0], PC = `${x.chg.p} ${x.chg.p === 1 ? E2("persona", "guest") : E2("personas", "guests")}`;
    const min1 = (t: string) => (es ? t.charAt(0).toLowerCase() + t.slice(1) : t), nuevo = `${min1(diaL(c, x.chg.ymd, x.chg.dia))} · ${hora(x.chg.h)}`, actual = min1(cuando);
    out.push({ type: "note", tone: "warn", icon: "calendar", t: E2(
      `${n} pide cambiarla a ${nuevo} · ${PC} · ${areaL(c, x.chg.area)}. Si no puedes, su reservación de ${actual} sigue en pie.${x.chg.hasta ? ` Responde ${antesDe(x.chg.hasta, true)}.` : ""}`,
      `${n} asks to move it to ${diaL(c, x.chg.ymd, x.chg.dia)} · ${hora(x.chg.h)} · ${PC} · ${areaL(c, x.chg.area)}. If you can't, the ${cuando} reservation stands.${x.chg.hasta ? ` Reply ${antesDe(x.chg.hasta, false)}.` : ""}`) });
    out.push({ type: "acts", pt: "4px", items: [
      { l: E2("Aceptar el cambio", "Accept the change"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => mesaCambio(c.d.id, x.numero, "aceptar"), E2(`${n} ya ve su mesa nueva.`, `${n} now sees the new table.`)) },
      { l: E2("No se puede", "Can't"), v: "secondary", icon: null, off: c.pending, onClick: () => c.run(() => mesaCambio(c.d.id, x.numero, "rechazar"), E2(`${n} ya sabe que su reservación sigue como estaba.`, `${n} now knows the reservation stays as it was.`)) }] });
  }
  out.push(...garantiaMesa(c, x));
  if (x.tl.length) out.push({ type: "timeline", k: E2("HISTORIAL", "HISTORY"), items: x.tl.map((t, i) => ({ t: es ? t.t.es : t.t.en, s: t.at, now: i === x.tl.length - 1 && x.st !== "pend" }))
    .concat(x.st === "pend" ? [{ t: E2("Tu respuesta", "Your reply"), s: E2("AHORA", "NOW"), now: false, future: true } as never] : []) });
  if (x.st === "pend") {
    out.push({ type: "acts", pt: "4px", items: accionesPend(c, who) }, ...otraHora(c, x));
    out.push({ type: "note", tone: "info", t: E2(`${x.gar ? "" : "Sin depósito. "}«Otra hora» le propone la hora libre más cercana de ese día. Si no respondes ${x.responde ? antesDe(x.responde, true) : "a tiempo"}, se cierra sola.`, `${x.gar ? "" : "No deposit. "}“Other time” suggests the nearest free time that day. If you do not reply ${x.responde ? antesDe(x.responde, false) : "in time"}, it closes on its own.`) });
  }
  const yaPuede = x.minutosFaltan < -x.hold; // minutosFaltan redondea hacia abajo: con «<» el botón nunca se enciende antes que el servidor
  if (x.st === "ok" && x.dia <= 0) out.push({ type: "acts", items: [
    { l: E2("Llegaron · en su mesa", "Arrived · seated"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, who, "llegaron") },
    { l: E2("No llegaron", "No-show"), v: "secondary", icon: null, off: c.pending || !yaPuede, onClick: () => paso(c, who, "nollegaron") }] });
  if (x.st === "ok" && x.dia <= 0 && !yaPuede) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`«No llegaron» se puede marcar desde las ${hora(x.h + x.hold)} (le guardas la mesa ${x.hold} min).`, `“No-show” can be marked from ${hora(x.h + x.hold)} (you hold the table ${x.hold} min).`) });
  if (x.st === "in") out.push({ type: "acts", items: [{ l: E2("Se fueron · mesa libre", "Left · table free"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, who, "sefueron") }] });
  // C-11a · «No llegaron» se corrige (un toque de más, o el cliente dice que sí vino) durante 7 días.
  if (x.st === "nos" && x.corrige) {
    if (x.siFuimos === "dicho") out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${x.quien.split(" ")[0]} dice que sí vino. Si fue así, corrígelo; si no, escríbele.`, `${x.quien.split(" ")[0]} says they did come. If so, correct it; if not, message them.`) });
    out.push({ type: "acts", items: [{ l: E2("Sí vinieron", "They did come"), v: x.siFuimos === "dicho" ? "primary" : "secondary", icon: "check", off: c.pending, onClick: () => paso(c, who, "sivinieron") }] });
  }
  const msg = escribirle(c, x.numero);
  if (msg) out.push({ type: "acts", items: [msg] });
  if (x.prop) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Le propusiste pasarla a ${propuestaL(c, x, x.prop)} · ${areaL(c, x.prop.area)}. Tiene ${hastaEl(x.prop.hasta, true)} para contestar; mientras tanto, su mesa sigue en pie.`, `You suggested moving it to ${propuestaL(c, x, x.prop)} · ${areaL(c, x.prop.area)}. They have ${hastaEl(x.prop.hasta, false)} to reply; meanwhile, their table stands.`) });
  if (x.st === "ok") out.push(...otraHora(c, x));
  if (x.st === "ok" && !yaPuede) out.push(...cancelarMesa(c, who));
  return { blocks: out, ed: null };
}

/* C-11a · La garantía de esta mesa: cuánto es, en qué va y «Quitar el cargo» (nunca la tarjeta del cliente). */
function garantiaMesa(c: Ctx, x: NonNullable<NonNullable<Ctx["rsv"]>["det"]>): Bloque[] {
  const { E2 } = c, g = x.gar;
  if (!g) return [];
  const cobros = c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay"); // devolver lo cobrado es de quien maneja Cobros (lo decide el servidor)
  const m = usd(g.monto), n = x.quien.split(" ")[0];
  const [tone, t]: ["info" | "warn", string] = !cobros ? ["info", E2(`Garantía de ${m} (${x.p} ${x.p === 1 ? "persona" : "personas"}). Solo se cobra si no llegan o si cancelan después de ${hastaEl(g.gratisHasta, true).replace(/^hasta /, "")}.`, `Guarantee of ${m} (${x.p} ${x.p === 1 ? "guest" : "guests"}). It is only charged if they do not show up or cancel after ${hastaEl(g.gratisHasta, false).replace(/^until /, "")}.`)]
    : g.st === "active" ? ["info", E2(`Garantía de ${m} (${x.p} ${x.p === 1 ? "persona" : "personas"}). No se ha cobrado nada: solo se cobra si no llegan o si cancelan después de ${hastaEl(g.gratisHasta, true).replace(/^hasta /, "")}.`, `Guarantee of ${m} (${x.p} ${x.p === 1 ? "guest" : "guests"}). Nothing was charged: only if they do not show up or cancel after ${hastaEl(g.gratisHasta, false).replace(/^until /, "")}.`)]
    : g.st === "due" ? ["warn", E2(`Garantía de ${m}: ${n} tiene 48 horas para contestar.${g.cobraDesde ? ` No se cobra ${antesDe(g.cobraDesde, true)}.` : ""}`, `Guarantee of ${m}: ${n} has 48 hours to reply.${g.cobraDesde ? ` It is not charged ${antesDe(g.cobraDesde, false)}.` : ""}`)]
    : g.st === "disputed" ? ["warn", E2(`${n} no está de acuerdo con el cargo de ${m}. Está detenido mientras lo mira To’Latino. Si tiene razón, quítalo tú.`, `${n} disagrees with the ${m} charge. It is on hold while To’Latino reviews it. If they are right, remove it yourself.`)]
    : g.st === "charging" ? ["info", E2(`Se está cobrando la garantía de ${m}.`, `The ${m} guarantee is being charged.`)]
    : g.st === "charged" ? ["info", E2(`Se cobró la garantía de ${m}.${g.devuelto ? ` To’Latino devolvió ${usd(g.devuelto)} al cliente.` : ""} Va en tu próximo pago.`, `The ${m} guarantee was charged.${g.devuelto ? ` To’Latino refunded ${usd(g.devuelto)} to the customer.` : ""} It goes in your next payout.`)]
    : g.st === "failed" ? ["warn", E2(`El banco no aceptó el cargo de ${m}. No se vuelve a intentar.`, `The bank declined the ${m} charge. It is not tried again.`)]
    : g.st === "owed_back" ? ["info", E2(`La garantía de ${m} va de vuelta completa al cliente.`, `The ${m} guarantee is on its way back in full to the client.`)]
    : g.st === "refunded" ? ["info", E2(`La garantía de ${m} se devolvió completa.`, `The ${m} guarantee was refunded in full.`)]
    : ["info", E2("Garantía sin cargo.", "Guarantee released with no charge.")];
  const quita = !cobros ? !!(g as { quita?: boolean }).quita : g.st === "due" || g.st === "disputed" || g.st === "charging" || g.st === "charged", cobrada = g.st === "charged";
  return [{ type: "note", tone, icon: "card", t },
    ...(quita ? [{ type: "acts" as const, items: [{ l: cobrada ? E2(`Devolver ${usd(g.monto - g.devuelto)}`, `Refund ${usd(g.monto - g.devuelto)}`) : E2("Quitar el cargo", "Remove the charge"), v: "secondary" as const, icon: null, off: c.pending,
      onClick: () => c.run(() => mesaPerdonar(c.d.id, x.numero), cobrada ? E2(`${n} recibe ${usd(g.monto - g.devuelto)} de vuelta.`, `${n} gets ${usd(g.monto - g.devuelto)} back.`) : E2(`Quitaste el cargo. ${n} ya lo sabe.`, `You removed the charge. ${n} has been told.`)) }] }] : [])];
}

/* Clientes · pestañas Pedidos / Reservaciones (con cuántas esperan respuesta). */
export function clientesTabs(c: Ctx, on: "ped" | "rsv" | "cli"): (Bloque | null)[] {
  const { E2 } = c, R = c.rsv, fichas = !!c.comida?.clientes, hayR = !!R && R.pendRsv !== undefined;
  const n = (k: number | undefined) => (k ? String(k) : undefined), ped = on === "rsv" ? R?.pendPed : c.ped?.lista?.pend ?? R?.pendPed;
  const dentro: Bloque | null = hayR ? { type: "tabs", items: [
    { l: E2("Pedidos", "Orders"), n: n(ped), on: on === "ped", onClick: () => c.nav(`/panel/${c.d.id}/clientes${fichas ? "?t=ped" : ""}`) },
    { l: E2("Reservaciones", "Reservations"), n: n(R!.pendRsv), on: on === "rsv", onClick: () => c.nav(`/panel/${c.d.id}/clientes?t=rsv`) },
  ] } : null;
  if (!fichas) return [dentro];
  // Comida, panel nuevo: las fichas primero, las reseñas (viven en Tu página) y al final las solicitudes, con lo de siempre dentro.
  const arriba: Bloque = { type: "tabs", items: [
    { l: E2("Clientes", "Clients"), on: on === "cli", onClick: () => c.nav(`/panel/${c.d.id}/clientes`) },
    ...(abre(c.d, "page") ? [{ l: E2("Reseñas", "Reviews"), on: false, onClick: () => c.go("pag", "resenas") }] : []),
    ...(abre(c.d, "ord") ? [{ l: E2("Solicitudes", "Requests"), n: n((ped ?? 0) + (R?.pendRsv ?? 0)), on: on !== "cli", onClick: () => c.nav(`/panel/${c.d.id}/clientes?t=ped`) }] : []),
  ] };
  return on === "cli" ? [arriba] : [arriba, dentro];
}
export function clientesMesas(c: Ctx): (Bloque | null)[] {
  const { E2 } = c, L = c.rsv?.lista, f = c.rsv?.f ?? "all", q = c.ui.cliQ ?? c.rsv?.q ?? "";
  const cols2 = c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)";
  const out: (Bloque | null)[] = [{ type: "head", t: E2("Clientes", "Clients"), s: E2("Todo lo que tus clientes te piden, en un solo lugar. Cada uno abre su detalle.", "Everything clients ask of you, in one place. Each opens its detail.") }, ...clientesTabs(c, "rsv")];
  const ir = async (p: Record<string, string | null>) => {
    const s = new URLSearchParams({ t: "rsv" }), v = { f, q: q.trim(), ...p };
    if (v.f && v.f !== "all") s.set("f", v.f);
    if (v.q) s.set("q", v.q);
    if (p.antes) s.set("antes", p.antes);
    const h = await direccionDe(`/panel/${c.d.id}/clientes`, s, "q", (m) => c.toast(E2(m.es, m.en))); if (h) c.nav(h);
  };
  if (!q) out.push(...esperanBloques(c));
  if (!L || !L.cuentas || (!L.cuentas.all && !q)) {
    out.push({ type: "empty", icon: "restaurant", t: E2("Aún no hay reservaciones", "No reservations yet"), s: E2("Cuando alguien reserve una mesa desde tu página, aparece aquí.", "When someone books a table from your page, it shows up here.") });
    return out;
  }
  out.push({ type: "search", val: q, ph: E2("Buscar por nombre o número", "Search by name or number"),
    onChange: (v) => { c.setUi({ cliQ: v.slice(0, 40) }); clearTimeout((window as unknown as { _cliT?: number })._cliT); (window as unknown as { _cliT?: number })._cliT = window.setTimeout(() => ir({ q: v.slice(0, 40), antes: null }), 400); },
    onClear: () => { c.setUi({ cliQ: "" }); ir({ q: "", antes: null }); } });
  const FS: [FiltroMesa, string][] = [["all", E2("Todas", "All")], ["pend", E2("Esperan tu respuesta", "Awaiting you")], ["cur", E2("Confirmadas y en curso", "Confirmed and ongoing")], ["done", E2("Terminadas", "Done")], ["no", E2("No se pudo", "Declined")]];
  out.push({ type: "chips", items: FS.map(([k, l]) => ({ l: `${l} · ${L.cuentas![k]}`, v: f === k ? "selected" : "filter", onClick: () => ir({ f: k, antes: null }) })) });
  out.push(L.filas.length ? { type: "rows", cols: cols2, items: L.filas.map((x) => rsvRow(c, x)) }
    : { type: "empty", icon: "restaurant", t: q ? E2("Nadie con ese nombre", "Nobody by that name") : E2("Nada aquí", "Nothing here"), s: E2("Cambia el filtro para ver más.", "Change the filter to see more.") });
  if (L.mas) out.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", icon: null, onClick: () => ir({ antes: L.mas }) }] });
  return out;
}

/* Lo que vendes › fila del módulo Reservaciones. */
export function rsvLine(c: Ctx): string {
  const { E2 } = c, a = c.rsv?.aj;
  if (!a) return "";
  if (!a.pro) return siVendePro(c, E2("Pro · la gente reserva mesa desde tu página", "Pro · people book a table from your page"));
  if (a.admOff) return E2("Pausadas por To’Latino", "Paused by To’Latino");
  if (!a.on) return E2("Apagadas · no salen en tu página", "Off · not on your page");
  const on = AREAS.filter(([k]) => a.s.areas[k]?.on && SZ.some((z) => (a.s.areas[k]!.t[z] ?? 0) > 0));
  const mesas = on.reduce((n, [k]) => n + SZ.reduce((m, z) => m + (a.s.areas[k]!.t[z] ?? 0), 0), 0);
  return `${on.map((z) => (c.es ? z[1] : z[2])).join(" · ")} · ${mesas} ${E2("mesas", "tables")}${a.s.auto ? E2(" · se confirman solas", " · auto-confirmed") : E2(" · confirmas tú", " · you confirm")}`;
}

/* Lo que vendes › Reservaciones (Panel v2 · k='rsv'). */
type FormR = {
  ar: Record<string, { on: boolean; t: Record<number, number> }>; join: boolean; joinMax: number; walk: number; dur: number; days: number[];
  sv: Record<"almuerzo" | "cena", { on: boolean; f: number; t: number }>; auto: boolean; tol: number; cxH: number; minH: number; maxD: number; resp: number; gOn: boolean; gMonto: number; gDesde: number;
};
export function reservasModBloques(c: Ctx): Sec {
  const { E2, es, d } = c, a = c.rsv?.aj;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Reservaciones", "Reservations"), s: E2("Mesas, turnos y reglas: la gente reserva desde tu página y tú confirmas.", "Tables, shifts and rules: people book from your page and you confirm."), onBack: () => c.go("mod") }];
  if (!a) return { blocks: out, ed: null };
  if (!a.pro) {
    out.push(candadoPro(c, E2("Reservaciones es de Pro", "Reservations is Pro"), E2("Con Pro, la gente reserva mesa desde tu página: eliges tus mesas, turnos y reglas, y confirmas cada una.", "With Pro, people book a table from your page: you set your tables, shifts and rules, and confirm each one.")));
    return { blocks: out, ed: null };
  }
  const s0 = a.s, abiertos = new Set(a.abiertos);
  const base: FormR = {
    ar: Object.fromEntries(AREAS.map(([k]) => [k, { on: !!s0.areas[k]?.on, t: Object.fromEntries(SZ.map((z) => [z, s0.areas[k]?.t[z] ?? 0])) }])), join: s0.join, joinMax: s0.joinMax, walk: s0.walk, dur: s0.dur,
    days: s0.days ?? [...abiertos], sv: { almuerzo: { ...s0.periods.almuerzo! }, cena: { ...s0.periods.cena! } }, auto: s0.auto, tol: s0.hold, cxH: s0.cxH, minH: s0.minH, maxD: s0.maxD, resp: s0.reply, gOn: s0.gar.on, gMonto: s0.gar.monto, gDesde: s0.gar.desde,
  };
  const F = c.form<FormR>(`rsv:${d.id}`, base), v = F.d;
  const tot = (k: string) => SZ.reduce((n, z) => n + (+v.ar[k]!.t[z]! || 0), 0), seats = (k: string) => SZ.reduce((n, z) => n + z * (+v.ar[k]!.t[z]! || 0), 0);
  const onA = AREAS.filter(([k]) => v.ar[k]!.on && tot(k) > 0), allT = onA.reduce((n, [k]) => n + tot(k), 0);
  const big = onA.length ? Math.max(...onA.map(([k]) => Math.max(...SZ.filter((z) => +v.ar[k]!.t[z]! > 0)))) : 0, mx = v.join ? Math.max(big, v.joinMax) : big;
  const setA = (k: string, p: Partial<FormR["ar"][string]>) => F.set({ ar: { ...v.ar, [k]: { ...v.ar[k]!, ...p } } });
  const setT = (k: string, z: number, n: number) => setA(k, { t: { ...v.ar[k]!.t, [z]: Math.max(0, Math.min(40, n)) } });
  const durL = (m: number) => (m === 60 ? E2("1 hora", "1 hour") : m === 120 ? E2("2 horas", "2 hours") : "1 h 30 min");
  const hl = (h: number) => (h === 24 ? E2("1 día", "1 day") : `${h} ${h === 1 ? E2("hora", "hour") : E2("horas", "hours")}`);
  const svOn = (["almuerzo", "cena"] as const).filter((z) => v.sv[z].on);

  if (a.admOff) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Reservaciones: la pestaña no sale en tu página. Motivo: ${a.admOff}`, `To’Latino paused your Reservations: the tab does not show on your page. Reason: ${a.admOff}`) });
  else if (!a.on) out.push({ type: "note", tone: "info", icon: "restaurant", t: E2("Reservaciones está apagado: la pestaña no sale en tu página.", "Reservations is off: the tab does not show on your page."), cta: E2("Encender", "Turn on"), onCta: () => c.guardaHorario(() => reservasModulo(d.id, true), E2("Reservaciones encendido.", "Reservations on.")) });

  // Resumen de hoy (rvsum).
  const V = c.rsv?.vivas ?? [], nP = V.filter((x) => x.st === "pend").length, hoyR = V.filter((x) => x.dia === 0 && ["pend", "ok", "in", "alt"].includes(x.st));
  const pplT = a.hoyP, seatT = onA.reduce((n, [k]) => n + seats(k), 0), pc = seatT ? Math.min(100, Math.round((pplT / seatT) * 100)) : 0;
  const blk0 = a.blk.find((b) => b.dia === 0 && b.period === "all" && b.area === "all");
  const noToday = a.cerradoHoy || !abiertos.has(a.dow) || !v.days.includes(a.dow) || !svOn.length || !!blk0;
  const stS = a.admOff ? E2("Pausadas por To’Latino", "Paused by To’Latino") : !a.on ? E2("Apagadas: no salen en tu página", "Off: not on your page")
    : noToday ? `${E2("Hoy no se reserva", "No bookings today")}${blk0 ? E2(" · día cerrado", " · day closed") : !abiertos.has(a.dow) || a.cerradoHoy ? E2(" · cierras hoy", " · closed today") : ""}`
    : svOn.map((z) => `${z === "almuerzo" ? E2("Almuerzo ", "Lunch ") : E2("Cena ", "Dinner ")}${hora(v.sv[z].f)}–${hora(v.sv[z].t)}`).join(" · ");
  const [, mm, dd] = a.hoy.split("-").map(Number);
  out.push({ type: "rvsum", icon: "restaurant", t: `${E2("Hoy", "Today")} · ${es ? `${MDAY(es)[a.dow]!.toLowerCase()} ${dd} ${MES(es)[mm! - 1]!}` : `${MDAY(es)[a.dow]!} ${MES(es)[mm! - 1]!} ${dd}`}`, s: stS,
    tag: a.admOff ? E2("PAUSADAS", "PAUSED") : !a.on ? E2("APAGADAS", "OFF") : noToday ? E2("CERRADO", "CLOSED") : nP ? `${nP}${E2(" POR CONFIRMAR", " TO CONFIRM")}` : E2("ABIERTAS", "OPEN"),
    tone: a.admOff || !a.on ? "danger" : noToday ? "neutral" : nP ? "action" : "signal",
    progT: `${pplT}${E2(" personas hoy de ", " guests today of ")}${seatT}${E2(" lugares", " seats")}`, progR: `${pc} %`, pct: `${Math.max(pplT ? 3 : 0, pc)}%`, barC: pc >= 85 ? "var(--tl-pro)" : "var(--tl-open)",
    stats: [
      { k: E2("POR CONFIRMAR", "TO CONFIRM"), v: String(nP), s: v.auto ? E2("se confirman solas", "auto-confirmed") : `${E2("respondes en ", "reply in ")}${v.resp} min`, fg: nP ? "var(--tl-action)" : undefined },
      { k: E2("HOY", "TODAY"), v: String(hoyR.length), s: hoyR.length === 1 ? E2("reservación", "booking") : E2("reservaciones", "bookings") },
      { k: E2("MESAS", "TABLES"), v: String(allT), s: v.walk ? `${v.walk}${E2(" sin reservar", " kept free")}` : E2("todas se reservan", "all bookable") },
    ],
    tools: [
      { icon: "search", l: c.lim ? E2("Ver mi página", "View my page") : E2("Ver página", "View page"), onClick: () => (c.lim ? c.verPagina("rsv") : void window.open(`/n/${d.id}?tab=rsv`, "_blank", "noopener")) },
      { icon: "ban", l: E2("Cerrar un día", "Close a day"), onClick: () => { c.setUi({ rsvBk: c.ui.rsvBk ?? { d: 1, sv: "all", ar: "all" } }); verBloque("rsv-blk"); } },
      { icon: "home", l: E2("Ver en Hoy", "See in Today"), onClick: () => c.go("hoy") },
    ] });

  // Reservaciones que esperan y las próximas (evbuy).
  if (V.length) {
    const SO = [...V].sort((p, q) => (p.st === "pend" ? 0 : 1) - (q.st === "pend" ? 0 : 1));
    out.push({ type: "group", k: `${E2("RESERVACIONES", "RESERVATIONS")}${nP ? E2(` · ${nP} POR CONFIRMAR`, ` · ${nP} TO CONFIRM`) : ""}`, link: E2("Ver en Hoy", "See in Today"), onLink: () => c.go("hoy") });
    out.push({ type: "evbuy", items: SO.slice(0, 6).map((x) => {
      const pend = x.st === "pend", tg = TG(E2)[x.st], key = `rvBx:${x.numero}`, open = pend ? c.ui[key] !== "c" : c.ui[key] === "o";
      const hace = x.hace < 60 ? E2(`HACE ${x.hace} MIN`, `${x.hace} MIN AGO`) : E2(`HACE ${Math.floor(x.hace / 60)} H`, `${Math.floor(x.hace / 60)} H AGO`);
      const extras = [x.occ ? (OCC(es)[x.occ]) : null, ...x.needs.map((k) => (NEED(es)[k]))].filter(Boolean) as string[];
      const dia = diaL(c, x.ymd, x.dia);
      return {
        key: x.numero, ini: x.who.split(" ").filter(Boolean).slice(0, 2).map((z) => z[0]).join("").toUpperCase(), pend, n: x.who, m: pend ? `${E2("SOLICITUD", "REQUEST")} · ${hace}` : `#${x.numero}`,
        total: hora(x.h), tag: tg ? tg[0] : E2("POR CONFIRMAR", "TO CONFIRM"), tone: tg ? tg[1] : "action", dim: ["no", "nos", "done", "cx", "exp"].includes(x.st), open,
        onClick: () => c.setUi({ [key]: open ? (pend ? "c" : null) : "o" }),
        lines: [{ icon: "calendar", l: dia.charAt(0).toUpperCase() + dia.slice(1) }, { icon: "users", l: `${x.p} ${x.p === 1 ? E2("persona", "guest") : E2("personas", "guests")}` }, { icon: "pin", l: areaL(c, x.area), tone: "action" as const },
          ...extras.map((l) => ({ icon: "star", l, tone: "pro" as const }))],
        det: [{ l: E2("Cuándo", "When"), v: `${dia} · ${hora(x.h)}` }, { l: E2("Personas", "Guests"), v: String(x.p) }, { l: E2("Área", "Area"), v: areaL(c, x.area) },
          ...(x.nota ? [{ l: E2("Nota", "Note"), v: x.nota }] : []), { l: E2("Pidió", "Requested"), v: hace.toLowerCase() }],
        acts: [...(pend ? accionesPend(c, x) : []), { l: E2("Abrir ficha", "Open details"), v: "secondary", icon: "chevronRight", onClick: () => c.det(`rsv:${x.numero}`) }],
      };
    }) });
  }

  out.push(...esperanBloques(c), ...filaAjusteBloques(c));

  // Mesas por área (rvar + mesas por tamaño).
  out.push({ type: "group", k: E2("MESAS POR ÁREA", "TABLES BY AREA"), first: !V.length });
  const abierta = c.ui.rsvA !== undefined ? c.ui.rsvA : onA[0]?.[0] ?? null;
  for (const [k, lEs, lEn, ic] of AREAS) {
    const A = v.ar[k]!, n = tot(k), open = A.on && abierta === k;
    const chips = SZ.filter((z) => +A.t[z]! > 0).map((z) => ({ l: `${A.t[z]} ${A.t[z] === 1 ? E2("mesa de", "table for") : E2("mesas de", "tables for")} ${z}` }));
    out.push({ type: "rvar", icon: ic, t: es ? lEs : lEn, on: A.on, open,
      s: A.on ? (n ? `${n} ${n === 1 ? E2("mesa", "table") : E2("mesas", "tables")} · ${seats(k)} ${E2("personas", "guests")}` : E2("Sin mesas: no sale para reservar. Agrégalas.", "No tables: not offered. Add some.")) : E2("No se reserva en esta área.", "Not offered for booking."),
      onTg: () => { setA(k, { on: !A.on }); c.setUi({ rsvA: A.on ? null : k }); },
      onClick: () => { if (!A.on) { setA(k, { on: true }); c.setUi({ rsvA: k }); return; } c.setUi({ rsvA: open ? null : k }); },
      chips, editL: open ? E2("Listo", "Done") : chips.length ? E2("Cambiar", "Change") : E2("Agregar mesas", "Add tables") });
    if (open) for (const z of SZ) out.push({ type: "step", t: `${E2("Mesas de ", "Tables for ")}${z}`, v: String(+A.t[z]! || 0), onM: () => setT(k, z, (+A.t[z]! || 0) - 1), onP: () => setT(k, z, (+A.t[z]! || 0) + 1) });
  }
  if (allT > 1) out.push({ type: "step", t: E2("Mesas que no se reservan", "Tables kept unbooked"), s: E2("Quedan libres para los que llegan sin reservación.", "Left free for walk-ins."), v: String(v.walk), onM: () => F.set({ walk: Math.max(0, v.walk - 1) }), onP: () => F.set({ walk: Math.min(allT - 1, v.walk + 1) }) });

  // Grupos.
  out.push({ type: "group", k: E2("GRUPOS", "GROUPS") }, { type: "rows", items: [{ icon: "users", t: E2("Juntamos mesas", "We join tables"),
    s: v.join ? E2(`Para grupos más grandes que tu mesa más grande (${big}).`, `For groups bigger than your largest table (${big}).`) : E2(`Apagado: reservan grupos de hasta ${big}, tu mesa más grande.`, `Off: groups of up to ${big}, your largest table.`),
    tgOn: v.join, onTg: () => F.set({ join: !v.join }), chev: false }] });
  if (v.join) out.push({ type: "step", t: E2("Grupos de hasta", "Groups up to"), s: E2(`Para ${mx + 1} o más, el cliente pide un evento privado.`, `For ${mx + 1} or more, the client requests a private event.`), v: `${v.joinMax} ${E2("personas", "guests")}`,
    onM: () => F.set({ joinMax: Math.max(Math.max(2, big), v.joinMax - 1) }), onP: () => F.set({ joinMax: Math.min(20, v.joinMax + 1) }) });

  // 6i · Evento privado: para los grupos que pasan del máximo (abre sus ajustes).
  out.push(...evpEnReservaciones(c));
  // Cuándo se reserva: días y turnos.
  out.push({ type: "group", k: E2("CUÁNDO SE RESERVA", "WHEN PEOPLE CAN BOOK") }, { type: "chips", k: E2("DÍAS", "DAYS"), items: [1, 2, 3, 4, 5, 6, 0].map((z) => {
    const on = v.days.includes(z); return { l: MDAY(es)[z]!, v: on ? "selected" : "filter", onClick: () => F.set({ days: on ? v.days.filter((y) => y !== z) : [...v.days, z].sort() }) }; }) });
  const cerrados = v.days.filter((z) => !abiertos.has(z));
  if (cerrados.length && abiertos.size) out.push({ type: "note", tone: "warn", t: E2(`Tu horario dice que cierras ${cerrados.map((z) => MDAY(true)[z]!.toLowerCase()).join(", ")}: ese día no sale para reservar.`, `Your hours say you are closed on ${cerrados.map((z) => MDAY(false)[z]!).join(", ")}: no bookings that day.`) });
  const H = a.horas, dn = (L: number[]) => L.map((z) => (es ? MDAY(es)[z]!.toLowerCase() : MDAY(es)[z]!)).join(", ");
  for (const k of ["almuerzo", "cena"] as const) {
    const t = v.sv[k], set = (p: Partial<typeof t>) => F.set({ sv: { ...v.sv, [k]: { ...t, ...p } } });
    out.push({ type: "rows", items: [{ icon: "clock", t: k === "almuerzo" ? E2("Almuerzo", "Lunch") : E2("Cena", "Dinner"), s: t.on ? `${E2("Mesas de ", "Tables from ")}${hora(t.f)}${E2(" a ", " to ")}${hora(t.t)}` : E2("No se reserva en este turno.", "No bookings in this shift."), tgOn: t.on, onTg: () => set({ on: !t.on }), chev: false }] });
    if (!t.on) continue;
    out.push({ type: "step", t: E2("Primera mesa", "First table"), v: hora(t.f), onM: () => set({ f: Math.max(360, t.f - 30) }), onP: () => set({ f: Math.min(t.t, t.f + 30) }) },
      { type: "step", t: E2("Última mesa", "Last table"), v: hora(t.t), onM: () => set({ t: Math.max(t.f, t.t - 30) }), onP: () => set({ t: Math.min(1410, t.t + 30) }) });
    // Avisos con el horario del negocio: la última mesa tiene que caber antes de cerrar.
    const RD = v.days.filter((z) => H[z]), lastOk = (z: number) => H[z]![1] - v.dur;
    const cut = RD.filter((z) => t.t > lastOk(z)), early = RD.filter((z) => t.f < H[z]![0]), none = RD.length > 0 && RD.every((z) => t.f > lastOk(z) || t.t < H[z]![0]);
    if (none) out.push({ type: "note", tone: "warn", t: E2("Con tu horario, este turno no sale ningún día. Revisa sus horas o tu horario.", "With your hours, this shift shows on no day. Check its times or your hours.") });
    else {
      if (cut.length) {
        const g = new Map<number, number[]>(); for (const z of cut) g.set(lastOk(z), [...(g.get(lastOk(z)) ?? []), z]);
        out.push({ type: "note", tone: "info", icon: "clock", t: [...g].map(([lo, L]) => E2(`El ${dn(L)} cierras a las ${hora(lo + v.dur)}: con ${durL(v.dur)} por mesa, la última sale a las ${hora(lo)}.`, `On ${dn(L)} you close at ${hora(lo + v.dur)}: with ${durL(v.dur)} per table, the last one is at ${hora(lo)}.`)).join(" ") });
      }
      if (early.length) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`El ${dn(early)} abres después de la primera mesa: las de antes no salen.`, `On ${dn(early)} you open after the first table: earlier ones do not show.`) });
    }
  }
  if (v.sv.almuerzo.on && v.sv.cena.on && v.sv.cena.f <= v.sv.almuerzo.t) out.push({ type: "note", tone: "warn", t: E2("Los turnos se cruzan: la cena empieza antes de la última mesa del almuerzo.", "Shifts overlap: dinner starts before the last lunch table.") });
  out.push({ type: "chips", k: E2("CADA RESERVACIÓN DURA", "EACH BOOKING LASTS"), help: E2("LUEGO LA MESA SE LIBERA", "THEN THE TABLE FREES UP"), items: [60, 90, 120].map((m) => ({ l: durL(m), v: v.dur === m ? "selected" : "filter", onClick: () => F.set({ dur: m }) })) });

  // Días sin reservaciones: se guardan al instante (no esperan a «Guardar»).
  const bk = c.ui.rsvBk as { d: number; sv: string; ar: string } | null | undefined;
  const svL = (x: string) => (x === "all" ? E2("Todo el día", "All day") : x === "almuerzo" ? E2("Almuerzo", "Lunch") : E2("Cena", "Dinner"));
  const arL = (x: string) => (x === "all" ? E2("todas las áreas", "all areas") : areaL(c, x));
  out.push({ type: "group", ancla: "rsv-blk", k: E2("DÍAS SIN RESERVACIONES", "DAYS WITHOUT BOOKINGS"), link: bk ? E2("Cancelar", "Cancel") : E2("Agregar", "Add"), onLink: () => c.setUi({ rsvBk: bk ? null : { d: 1, sv: "all", ar: "all" } }) });
  if (a.blk.length) out.push({ type: "rows", items: a.blk.map((b) => ({ key: b.id, icon: "ban", ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)", compact: true, chev: false, t: diaL(c, b.day, b.dia), s: `${svL(b.period)} · ${arL(b.area)}`,
    acts: [{ l: E2("Quitar", "Remove"), v: "soft", icon: "trash", off: c.pending, onClick: () => c.guardaHorario(() => reservasBloqueo(d.id, { quitar: b.id }), E2("Se abrió otra vez para reservar.", "Open for booking again.")) }] })) });
  else if (!bk) out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Para un evento privado, un feriado o mal tiempo en la terraza: cierra un día, un turno o un área.", "For a private event, a holiday or bad weather on the patio: close a day, a shift or an area.") });
  if (bk) {
    const setK = (p: Partial<typeof bk>) => c.setUi({ rsvBk: { ...bk, ...p } });
    out.push({ type: "chips", k: E2("DÍA", "DAY"), items: Array.from({ length: Math.min(30, v.maxD) }, (_, n) => ({ l: diaL(c, masDias(a.hoy, n), n), v: bk.d === n ? "selected" : "filter", onClick: () => setK({ d: n }) })) });
    out.push({ type: "chips", k: E2("TURNO", "SHIFT"), items: ["all", ...svOn].map((x) => ({ l: svL(x), v: bk.sv === x ? "selected" : "filter", onClick: () => setK({ sv: x }) })) });
    if (onA.length > 1) out.push({ type: "chips", k: E2("ÁREA", "AREA"), items: ["all", ...onA.map((z) => z[0])].map((x) => ({ l: x === "all" ? E2("Todas", "All") : areaL(c, x), v: bk.ar === x ? "selected" : "filter", onClick: () => setK({ ar: x }) })) });
    out.push({ type: "acts", items: [{ l: `${E2("Cerrar ", "Close ")}${diaL(c, masDias(a.hoy, bk.d), bk.d).toLowerCase()}`, v: "primary", icon: "ban", off: c.pending,
      onClick: () => c.guardaHorario(() => reservasBloqueo(d.id, { dia: masDias(a.hoy, bk.d), turno: bk.sv, area: bk.ar }), E2("Cerrado para reservar. Tu página ya no lo ofrece.", "Closed for booking. Your page no longer offers it."), () => c.setUi({ rsvBk: null }), true) }] });
  }

  // Reglas.
  const chips = (k: string, key: keyof FormR, ops: [number, string][], help?: string): Bloque => ({ type: "chips", k, help, items: ops.map(([n, l]) => ({ l, v: v[key] === n ? "selected" : "filter", onClick: () => F.set({ [key]: n } as Partial<FormR>) })) });
  out.push({ type: "group", k: E2("REGLAS", "RULES") }, { type: "rows", items: [{ icon: "check", t: E2("Confirmar al instante si hay mesa", "Confirm instantly if a table is free"),
    s: v.auto ? E2("El cliente recibe la mesa confirmada sin esperar tu respuesta.", "The client gets the table confirmed without waiting for you.") : E2("Apagado: tú confirmas cada una. Recomendado.", "Off: you confirm each one. Recommended."), tgOn: v.auto, onTg: () => F.set({ auto: !v.auto }), chev: false }] },
    chips(E2("TE GUARDAN LA MESA", "TABLE HELD FOR"), "tol", [[10, "10 min"], [15, "15 min"], [20, "20 min"], [30, "30 min"]], E2("DESPUÉS DE LA HORA", "PAST THE TIME")),
    chips(E2("AVISO PARA CANCELAR O CAMBIAR", "NOTICE TO CANCEL OR CHANGE"), "cxH", [[1, E2("1 h antes", "1 h before")], [2, E2("2 h antes", "2 h before")], [4, E2("4 h antes", "4 h before")], [24, E2("1 día antes", "1 day before")]], v.gOn && a.garPuede ? E2("DESPUÉS ES TARDÍA · CON GARANTÍA, HAY CARGO", "AFTER THAT IT IS LATE · CHARGED IF GUARANTEED") : E2("DESPUÉS ES TARDÍA · SIN CARGO", "AFTER THAT IT IS LATE · NO CHARGE")),
    chips(E2("RESERVAN CON AL MENOS", "BOOKED AT LEAST"), "minH", [[1, E2("1 h antes", "1 h ahead")], [2, E2("2 h antes", "2 h ahead")], [24, E2("1 día antes", "1 day ahead")]]),
    chips(E2("HASTA CUÁNTO ANTES", "HOW FAR AHEAD"), "maxD", [[7, E2("1 semana", "1 week")], [14, E2("2 semanas", "2 weeks")], [30, E2("1 mes", "1 month")]]));
  if (!v.auto) out.push(chips(E2("RESPONDES EN UNOS", "YOU REPLY IN ABOUT"), "resp", [[10, "10 min"], [15, "15 min"], [30, "30 min"]], E2("LO VE EL CLIENTE", "THE CLIENT SEES IT")));
  // C-11a · Tarjeta en garantía: solo si To'Latino la abrió en su ciudad (o si quedó activada, para poder apagarla).
  const gOk = a.garPuede && (a.garTarjeta || v.gOn);
  if (a.garPuede || v.gOn) {
    out.push({ type: "group", k: E2("TARJETA EN GARANTÍA", "CARD AS A GUARANTEE") }, { type: "rows", items: [{ icon: "card", t: E2("Pedir una tarjeta a los grupos grandes", "Ask larger groups for a card"),
      s: !gOk ? E2("Primero activa el pago con tarjeta en Cobros.", "First turn on card payments in Payments.") : v.gOn ? E2("No se cobra al reservar. Solo si no llegan o cancelan tarde, y 48 horas después de avisarles.", "Nothing is charged when booking. Only if they do not show up or cancel late, and 48 hours after telling them.") : E2("Apagada: las mesas se reservan sin tarjeta.", "Off: tables are booked without a card."),
      tgOn: v.gOn, onTg: () => { if (gOk || v.gOn) F.set({ gOn: !v.gOn }); else c.toast(E2("Primero activa el pago con tarjeta en Cobros.", "First turn on card payments in Payments.")); }, chev: false }] });
    if (v.gOn) out.push(chips(E2("CUÁNTO POR PERSONA", "HOW MUCH PER PERSON"), "gMonto", [500, 1000, 1500, 2000, 2500].map((n) => [n, `$${n / 100}`] as [number, string]), E2("HASTA $25", "UP TO $25")),
      chips(E2("DESDE CUÁNTAS PERSONAS", "FROM HOW MANY GUESTS"), "gDesde", [[1, E2("Todas las mesas", "Every table")], [4, "4"], [6, "6"], [8, "8"], [10, "10"]]),
      { type: "note", tone: "info", icon: "info", t: E2("Si tú cancelas, cambias la hora o marcas «Sí vinieron», no hay cargo. También puedes quitar el cargo cuando quieras, y si ya se cobró, se devuelve completo. «No llegaron» cuenta solo si lo marcas en las 48 horas siguientes a la reservación.", "If you cancel, change the time or mark “They did come”, there is no charge. You can also remove the charge at any time, and if it was already charged, it is refunded in full. “No-show” only counts if you mark it within 48 hours of the reservation.") });
  }
  out.push({ type: "rows", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), items: ([
    ["users", E2(`Grupos de 1 a ${mx}. Más, como evento privado.`, `Groups of 1 to ${mx}. More, as a private event.`)],
    ["dollar", v.gOn && gOk ? E2(`${v.gDesde > 1 ? `Desde ${v.gDesde} personas, se` : "Se"} pide una tarjeta en garantía: $${v.gMonto / 100} por persona, solo si no llegan o cancelan tarde.`, `${v.gDesde > 1 ? `From ${v.gDesde} guests, a` : "A"} card is kept as a guarantee: $${v.gMonto / 100} per person, only if they do not show up or cancel late.`) : E2("Sin depósito ni cargo por reservar.", "No deposit or charge to book.")],
    ["clock", E2(`Te guardan la mesa ${v.tol} minutos después de la hora.`, `They hold your table ${v.tol} minutes past the time.`)],
    ["calendar", E2(`Cambiar o cancelar: gratis hasta ${hl(v.cxH)} antes.`, `Change or cancel for free up to ${hl(v.cxH)} before.`)],
    ["restaurant", E2(`La mesa es tuya por ${durL(v.dur)}.`, `The table is yours for ${durL(v.dur)}.`)],
    v.auto ? ["check", E2("Si hay mesa, queda confirmada al instante.", "If a table is free, it is confirmed instantly.")] : ["bubble", E2(`${d.name} responde en unos ${v.resp} min.`, `${d.name} replies in about ${v.resp} min.`)],
    ...(a.blk.length ? [["ban", E2(`${a.blk.length} ${a.blk.length === 1 ? "día cerrado" : "días cerrados"} para reservar.`, `${a.blk.length} ${a.blk.length === 1 ? "day" : "days"} closed for booking.`)]] : []),
  ] as [string, string][]).map(([icon, t]) => ({ icon, t, compact: true, chev: false })) });
  const miss = [allT ? null : E2("mesas en al menos un área", "tables in at least one area"), svOn.length ? null : E2("al menos un turno", "at least one shift"), v.days.length ? null : E2("al menos un día", "at least one day")].filter(Boolean);
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: `${E2("Para guardar falta: ", "To save, add: ")}${miss.join(" · ")}.` });
  if (a.on && !a.admOff) out.push({ type: "acts", items: [{ l: E2("Apagar Reservaciones", "Turn off Reservations"), v: "secondary", icon: null, onClick: () => c.guardaHorario(() => reservasModulo(d.id, false), E2("Reservaciones apagado.", "Reservations off.")) }] });
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid: !miss.length, apply: (x: FormR) => reservasAjustes(d.id, { ...x, joinMax: Math.max(big || 2, Math.min(20, x.joinMax)), walk: Math.max(0, Math.min(Math.max(0, allT - 1), x.walk)) }),
    toast: E2("Guardado · el cliente ya lo ve así.", "Saved · clients see it like this now."), onDone: () => c.setUi({ rsvA: undefined, rsvBk: null }) };
  return { blocks: out, ed };
}
