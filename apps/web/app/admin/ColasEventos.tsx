"use client";
/* 6a · Eventos en el Super Admin (adm-data.js QUEUES evt «Eventos a revisar» 24 h, TPL.evtNo; Super Admin.dc.html secEvt / evtDetail):
   lo que hace falta para decidir un evento nuevo o un cambio que importa (lo publicado y lo que cambia), y las decisiones Aprobar ·
   Pedir cambios · No aprobar (con los motivos de evtNo; el negocio recibe el motivo; no aprobar se puede apelar), Ocultar del módulo /
   Volver a mostrar con motivo. Lo usan Colas (la cola «evt») y la ficha del evento (/admin/eventos/[id]). El servidor decide. */
import { conRed } from "@/lib/con-red";
import { elegirCausa } from "@/lib/causa-oculto";
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import type { EvtAdm } from "@/lib/evt-revision";
import { EVT_NO, diaCorto, dinero, hora, type BorradorEvt, repL } from "@/lib/evt-comun";
import { soltarCongelados } from "./previo-negocio";
import { evtCasoCancela, evtDecidir, evtOcultar, evtOrganizador, evtPagosCongelados, evtPrevioOcultar, liqRetener, liqSoltar, pagoRevisionDejar } from "./acciones-eventos";
import type { Confirmar } from "./Colas";
import type { ResAdm } from "./acciones-colas";
import { horaAdmin } from "@/lib/hora-admin";

/* 9f-4 · E2(español, English) según el idioma de la persona del equipo (quien llama lo pasa con useE2()); sin él, español. */
type EF = (es: string, en: string) => string;
const ES: EF = (es) => es;
const esEn = (E2: EF) => E2("", "x") === "x";
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };
type Ctx = { setConf: (c: Confirmar) => void; abrir: (h: string) => void; negocio: (id: string) => void; puede: { aprobar: boolean; retirar: boolean }; E2?: EF };
const fecha = (d: string, en = false) => horaAdmin(d, en);
const ENTRADA = (E2: EF): Record<string, string> => ({ free: E2("Entrada libre · sin lista", "Free entry · no list"), rsvp: E2("Gratis con RSVP", "Free with RSVP"), tickets: E2("Boletos", "Tickets") });
const CAMPO = (E2: EF): Record<string, string> => ({
  dia: E2("Día", "Day"), h0: E2("Empieza", "Starts"), h1: E2("Termina", "Ends"), puertas: E2("Puertas", "Doors"), donde: E2("Dónde", "Where"),
  lugar: E2("Lugar", "Venue"), dir: E2("Dirección", "Address"), edad: E2("Edad", "Age"), entrada: E2("Entrada", "Entry"),
  boletos: E2("Boletos", "Tickets"), mesas: E2("Mesas", "Tables"), extras: "Extras", rep: E2("Se repite", "Repeats"),
  span: E2("Días seguidos", "Consecutive days"), dh: E2("Horario por día", "Hours per day"), dcap: E2("Aforo por día", "Capacity per day")
});
const bi = (x: { es: string; en?: string }, en: boolean) => (en && x.en ? x.en : x.es);
const valorDe = (d: BorradorEvt, k: string, E2: EF = ES): string => { const en = esEn(E2); return k === "dia" ? diaCorto(d.dia, !en) : k === "h0" ? hora(d.h0) : k === "h1" ? hora(d.h1) : k === "puertas" ? (d.puertas ? E2(`${d.puertas} min antes`, `${d.puertas} min before`) : E2("Al empezar", "At start"))
  : k === "donde" ? (d.donde === "own" ? E2("En su local", "At their venue") : E2("En otro lugar", "Somewhere else")) : k === "lugar" ? d.lugar || "—" : k === "dir" ? d.dir || "—" : k === "edad" ? (d.edad ? `${d.edad}+` : E2("Todas", "All")) : k === "entrada" ? ENTRADA(E2)[d.entrada] ?? d.entrada
  // 6f · La duración: la regla de la serie, los días seguidos, el horario de cada día y el aforo por día.
  : k === "rep" ? (d.rep.k === "none" ? E2("Un día", "One day") : `${repL(d.dia, d.rep, !en)} · ${E2(`${d.rep.n} fechas`, `${d.rep.n} dates`)}`) : k === "span" ? (d.span > 1 ? E2(`${d.span} días`, `${d.span} days`) : E2("Un día", "One day"))
  : k === "dh" ? (d.dh ? d.dh.map((x, i) => `${E2("día", "day")} ${i + 1} ${hora(x.h0)}–${hora(x.h1)}`).join(" · ") : E2("El mismo cada día", "Same every day")) : k === "dcap" ? (d.dcap ? E2(`${d.dcap} personas`, `${d.dcap} people`) : E2("Sin límite", "No limit"))
  : k === "boletos" ? d.boletos.map((b) => `${bi(b.n, en)} ${dinero(b.p)} × ${b.cap}`).join(" · ") || "—" : k === "mesas" ? d.mesas.map((m) => `${bi(m.z, en)} (${m.seats}) ${dinero(m.dep)}`).join(" · ") || "—" : k === "extras" ? d.extras.map((a) => `${bi(a.n, en)} ${dinero(a.p)}`).join(" · ") || "—" : ""; };
export const ST_EVT = (E2: EF): Record<string, [string, string]> => ({
  draft: [E2("BORRADOR", "DRAFT"), "neutral"], review: [E2("EN REVISIÓN", "IN REVIEW"), "action"],
  changes: [E2("CAMBIOS PEDIDOS", "CHANGES REQUESTED"), "neutral"], live: [E2("PUBLICADO", "PUBLISHED"), "signal"],
  paused: [E2("VENTA PAUSADA", "SALES PAUSED"), "neutral"], cancelled: [E2("CANCELADO", "CANCELLED"), "danger"],
  rejected: [E2("NO APROBADO", "NOT APPROVED"), "danger"], done: [E2("TERMINÓ", "ENDED"), "neutral"]
});
export const estadoEvt = (st: string, hidden: boolean, pending: string | null, E2: EF = ES): [string, string] => (hidden ? [E2("OCULTO", "HIDDEN"), "danger"] : pending === "review" ? [E2("CAMBIO EN REVISIÓN", "CHANGE IN REVIEW"), "action"] : ST_EVT(E2)[st] ?? [st, "neutral"]);
const LOG = (E2: EF): Record<string, string> => ({
  submitted: E2("Enviado", "Submitted"), resubmitted: E2("Enviado otra vez", "Resubmitted"), approved: E2("Aprobado", "Approved"),
  changes: E2("Cambios pedidos", "Changes requested"), rejected: E2("No aprobado", "Not approved")
});

/* Lo que se ve para decidir. */
export function bloquesEvt(e: EvtAdm, x: Ctx): Bloque[] {
  const E2 = x.E2 ?? ES, en = esEn(E2);
  const B: Bloque[] = [], d = e.d, [tag] = estadoEvt(e.st, !!e.hidden, e.pendiente ? "review" : null, E2);
  if (d.fotos.length) B.push({ type: "photos", k: E2(`CARTEL Y FOTOS · ${d.fotos.length}`, `FLYER AND PHOTOS · ${d.fotos.length}`), cols: 3, items: d.fotos.map((f, i) => ({ key: f.id, bg: `url("${f.url}")`, tag: i === 0 ? E2("CARTEL", "FLYER") : undefined, onClick: () => x.abrir(f.url) })) });
  else B.push({ type: "note", tone: "warn", icon: "image", t: E2("Sin cartel.", "No flyer.") });
  B.push({ type: "kv", cols: 2, items: [{ k: E2("ESTADO", "STATUS"), v: tag }, { k: E2("TIPO", "TYPE"), v: bi(e.fmtL, en) }, { k: E2("CUÁNDO", "WHEN"), v: `${diaCorto(d.dia, !en)} · ${hora(d.h0)} – ${hora(d.h1)}` }, { k: E2("DÓNDE", "WHERE"), v: d.donde === "own" ? E2(`En su local · ${e.ciudad}`, `At their venue · ${e.ciudad}`) : `${d.lugar} · ${d.dir}` },
    { k: E2("ENTRADA", "ENTRY"), v: d.entrada === "tickets" ? `${E2("Boletos", "Tickets")} · ${d.boletos.map((b) => dinero(b.p)).join(" · ")}` : d.entrada === "rsvp" ? `RSVP${d.cupo ? E2(` · cupo ${d.cupo}`, ` · capacity ${d.cupo}`) : E2(" · sin límite", " · no limit")}` : E2("Libre, sin lista", "Free, no list") },
    { k: E2("EDAD", "AGE"), v: d.edad ? E2(`${d.edad}+ · pide ID`, `${d.edad}+ · ID required`) : E2("Todas las edades", "All ages") }, ...(e.generos.length ? [{ k: E2("MÚSICA", "MUSIC"), v: e.generos.map((g) => bi(g, en)).join(" · ") }] : []), { k: E2("VERSIÓN", "VERSION"), v: String(e.version) }] });
  B.push({ type: "note", tone: "ink", icon: "quote", t: `«${e.t.es}»${e.t.en ? ` · EN: «${e.t.en}»` : ""}${e.desc.es ? ` — ${e.desc.es}` : ""}` });
  if (d.lu.length) B.push({ type: "rows", k: E2("PROGRAMA", "LINEUP"), items: d.lu.map((l, i) => ({ key: String(i), icon: "clock", t: `${hora(l.h)} · ${l.who}`, s: bi(l.role, en) || undefined, compact: true, chev: false })) });
  if (d.extras.length || d.mesas.length) B.push({ type: "rows", k: E2("MESAS Y EXTRAS", "TABLES AND EXTRAS"), items: [...d.mesas.map((m, i) => ({ key: `m${i}`, icon: "drink", t: `${bi(m.z, en)} · ${E2(`${m.seats} personas`, `${m.seats} people`)}`, s: E2(`Consumo mínimo ${dinero(m.min)} · depósito ${dinero(m.dep)} · ${m.cap}`, `Minimum spend ${dinero(m.min)} · deposit ${dinero(m.dep)} · ${m.cap}`), compact: true, chev: false })),
    ...d.extras.map((a, i) => ({ key: `a${i}`, icon: "bag", t: `${bi(a.n, en)} · ${dinero(a.p)}`, s: a.kind, compact: true, chev: false }))] });
  if (d.antes.some((b) => b.es)) B.push({ type: "rows", k: E2("ANTES DE IR", "BEFORE YOU GO"), items: d.antes.filter((b) => b.es).map((b, i) => ({ key: String(i), icon: "info", t: bi(b, en), compact: true, chev: false })) });
  // C-016 · Los especiales (salen al instante, sin revisión, tras la revisión de texto): el texto en los dos idiomas y su hora; Ocultar quita el evento entero.
  if (d.esp?.length) B.push({ type: "rows", k: E2(`ESPECIALES · ${d.esp.length}`, `SPECIALS · ${d.esp.length}`), items: d.esp.map((x, i) => ({ key: `e${i}`, icon: "star", t: bi(x.t, en),
    s: `${x.hasta == null ? E2("Toda la noche", "All night") : E2(`Hasta las ${hora(x.hasta)}`, `Until ${hora(x.hasta)}`)}${x.t.en && x.t.en !== x.t.es ? ` · ${en ? `ES: «${x.t.es}»` : `EN: «${x.t.en}»`}` : ""}`, compact: true, chev: false })) });
  if (e.pendiente) {
    B.push({ type: "note", tone: "info", icon: "clock", t: E2("CAMBIO QUE IMPORTA · Mientras decides sigue en vivo la versión publicada. Aprobar aplica el cambio; pedir cambios o no aprobar deja la versión de ahora.", "SIGNIFICANT CHANGE · While you decide, the published version stays live. Approving applies the change; asking for changes or not approving keeps the current version.") });
    B.push({ type: "rows", k: E2("LO QUE CAMBIA", "WHAT CHANGES"), items: e.cambios.map((k) => ({ key: k, icon: "edit", t: CAMPO(E2)[k] ?? k, s: `${valorDe(d, k, E2)} → ${valorDe(e.pendiente!, k, E2)}`, compact: true, chev: false })) });
  }
  if (e.hidden) B.push({ type: "note", tone: "danger", icon: "ban", t: E2(`OCULTO DEL MÓDULO · ${e.hidden}`, `HIDDEN FROM THE MODULE · ${e.hidden}`) });
  if (e.nota && (e.st === "changes" || e.st === "rejected")) B.push({ type: "note", tone: "warn", icon: "warning", t: E2(`MOTIVO ENVIADO AL NEGOCIO · ${e.nota}`, `REASON SENT TO THE BUSINESS · ${e.nota}`) });
  B.push({ type: "rows", k: E2("ORGANIZA", "ORGANIZER"), items: [{ icon: "store", t: e.org.name, s: `${E2(`${e.org.eventos} eventos enviados`, `${e.org.eventos} events submitted`)}${e.org.rechazados ? E2(` · ${e.org.rechazados} no aprobados`, ` · ${e.org.rechazados} not approved`) : ""}${e.origen === "publica" ? E2(" · desde Publica tu evento", " · from Post your event") : ""}`,
    tag: e.org.bloqueado ? E2("BLOQUEADO", "BLOCKED") : e.org.verificado ? E2("VERIFICADO", "VERIFIED") : undefined, tone: e.org.bloqueado ? "danger" : "signal", chev: true, onClick: () => x.negocio(e.org.id) }] });
  if (e.log.length) B.push({ type: "timeline", k: E2("REVISIÓN", "REVIEW"), items: e.log.map((l) => ({ t: LOG(E2)[l.decision] ?? l.decision,
    s: `${l.by === "staff" ? (l.quien ?? E2("Equipo", "Team")) : l.by === "auto" ? E2("Automático · verificado", "Automatic · verified") : E2("El negocio", "The business")} · ${fecha(l.at, en)}${l.nota ? ` · ${l.nota}` : ""}` })) });
  return B;
}

/* S-46 · Lo que el equipo lee antes de confirmar «Seguridad o posible estafa»: a cuántas personas se les devuelve y cuánto dinero. */
const previoSeguridad = (id: string, E2: EF) => async (causa: string | null) => {
  if (causa !== "seguridad") return null;
  const p = await conRed(() => evtPrevioOcultar(id));
  if (!p || "sinRed" in p) throw new Error("previo");
  const usd = `$${(p.centavos / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return [p.personas ? E2(`Se cancela y se devuelve ${usd} a ${p.personas} ${p.personas === 1 ? "persona" : "personas"}. No se puede deshacer.`, `It is cancelled and ${usd} is refunded to ${p.personas} ${p.personas === 1 ? "person" : "people"}. This can’t be undone.`) : E2("Nadie tiene un boleto pagado por devolver. Si el evento no ha empezado, se cancela y no se puede deshacer.", "No one has a paid ticket to refund. If the event has not started, it is cancelled and this can’t be undone."),
    p.empezadas ? E2(`${p.empezadas} ${p.empezadas === 1 ? "orden es" : "órdenes son"} de fechas que ya empezaron o ya pasaron: no se devuelven solas, quedan en Colas.`, `${p.empezadas} ${p.empezadas === 1 ? "order is" : "orders are"} for dates that already started or happened: they are not refunded automatically and stay in Queues.`) : "",
    E2("Los pagos de eventos del organizador quedan congelados.", "The organizer’s event payouts are frozen.")].filter(Boolean).join(" ");
};

/* Las decisiones. */
export function accionesEvt(e: EvtAdm, x: Ctx): Acc[] {
  const E2 = x.E2 ?? ES, en = esEn(E2);
  const A: Acc[] = [], porDecidir = e.st === "review" || !!e.pendiente;
  const razones = { label: E2("MOTIVO", "REASON"), items: EVT_NO.map((r) => ({ k: r.k, l: en ? r.en : r.es })) };
  const plantNo = EVT_NO.filter((r) => r.k !== "otro").map((r) => (en ? r.en : r.es));
  // La plantilla de la razón elegida, en cualquiera de los dos idiomas, va vacía (el servidor pone su texto).
  const propio = (m: string, k: string | null) => { const r = EVT_NO.find((z) => z.k === k); return m === r?.es || m === r?.en ? "" : m; };
  if (porDecidir && x.puede.aprobar) A.push(
    { l: E2("Aprobar", "Approve"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: e.pendiente ? E2("¿Se aprueba el cambio?", "Approve the change?") : E2("¿Se publica?", "Publish it?"), sub: e.pendiente ? E2("El cambio pasa a la versión publicada y el negocio recibe el aviso.", "The change goes to the published version and the business is notified.") : E2("Sale en Eventos y en su página; el negocio recibe el aviso.", "It shows in Events and on their page; the business is notified."), cta: E2("Aprobar", "Approve"), plantillas: [E2("Cumple las reglas", "Follows the rules"), E2("Revisado: fecha, lugar y edad claros", "Reviewed: date, venue and age are clear")], nota: "persona", hacer: (m) => evtDecidir(e.id, "aprobar", null, m) }) },
    { l: E2("Pedir cambios", "Ask for changes"), icon: "edit", onClick: () => x.setConf({ titulo: E2("¿Qué tiene que cambiar?", "What needs to change?"), sub: E2("El negocio recibe el motivo tal cual y lo vuelve a enviar.", "The business gets the reason as written and resubmits."), elegir: razones, plantillas: plantNo, cta: E2("Pedir cambios", "Ask for changes"), nota: "persona", hacer: (m, k) => evtDecidir(e.id, "cambios", k, propio(m, k)) }) },
    { l: E2("No aprobar", "Don't approve"), v: "danger", icon: "close", onClick: () => x.setConf({ titulo: e.pendiente ? E2("¿Por qué no se aprueba el cambio?", "Why isn't the change approved?") : E2("¿Por qué no se aprueba?", "Why isn't it approved?"), sub: e.pendiente ? E2("Sigue en vivo la versión publicada. El negocio recibe el motivo.", "The published version stays live. The business gets the reason.") : E2("No se publica. El negocio recibe el motivo y puede apelar; la apelación la decide otra persona.", "It isn't published. The business gets the reason and can appeal; another person decides the appeal."), peligro: true, elegir: razones, plantillas: plantNo, cta: E2("No aprobar", "Don't approve"), nota: "persona", hacer: (m, k) => evtDecidir(e.id, "rechazar", k, propio(m, k)) }) });
  // S-46 · Oculto por otra cosa y resultó ser una estafa: pasa a seguridad, con lo mismo que ocultarlo así desde el principio.
  if (x.puede.retirar && e.hidden && e.causa !== "seguridad" && e.st !== "draft") A.push({ l: E2("Es por seguridad", "It is for safety"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2(`«${e.t.es}» · seguridad o posible estafa`, `“${e.t.en || e.t.es}” · safety or possible scam`),
    sub: E2("Ya está oculto. Además se cancela lo que no ha empezado, se devuelve completo y se congelan los pagos de eventos del organizador. El organizador ve el motivo y puede apelar.", "It is already hidden. What has not started is also cancelled and fully refunded, and the organizer’s event payouts are frozen. The organizer sees the reason and can appeal."), peligro: true, cta: E2("Pasar a seguridad", "Move to safety"), previo: () => previoSeguridad(e.id, E2)("seguridad"),
    plantillas: [E2("Evento falso o engañoso", "Fake or misleading event"), E2("Reportes de vecinos", "Neighbor reports")], nota: "persona", hacer: (m) => evtOcultar(e.id, true, m, "seguridad") }) });
  if (x.puede.retirar && e.st !== "draft") A.push(e.hidden
    ? { l: E2("Volver a mostrar", "Show again"), icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué vuelve?", "Why is it back?"), plantillas: [E2("No rompe las reglas", "Doesn't break the rules"), E2("El organizador lo corrigió", "The organizer fixed it"), E2("Apelación aceptada", "Appeal accepted")], cta: E2("Mostrar", "Show"), nota: "interna", hacer: (m) => evtOcultar(e.id, false, m) }) }
    : { l: E2("Ocultar del módulo", "Hide from the module"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2(`Ocultar «${e.t.es}»`, `Hide “${e.t.en || e.t.es}”`), sub: E2("Sale de Eventos y de su página. El organizador recibe el motivo y puede apelar; su panel dice «OCULTO POR TO’LATINO».", "It leaves Events and its page. The organizer gets the reason and can appeal; their dashboard says “HIDDEN BY TO’LATINO”."), peligro: true, plantillas: plantNo.concat([E2("Reportes de vecinos", "Neighbor reports"), E2("Evento falso o engañoso", "Fake or misleading event")]), cta: E2("Ocultar", "Hide"), previo: previoSeguridad(e.id, E2), elegir: elegirCausa(E2), nota: "persona", hacer: (m, k) => evtOcultar(e.id, true, m, k) }) });
  return A;
}

/* Organizador: verificar (publica sin revisión previa) y bloquear (no publica; aviso con motivo y apelación). */
export function accionesOrg(o: { id: string; name: string; verificado: boolean; bloqueado: string | null }, x: Pick<Ctx, "setConf" | "puede" | "E2">): Acc[] {
  const E2 = x.E2 ?? ES;
  const A: Acc[] = [];
  if (x.puede.aprobar && !o.bloqueado) A.push(o.verificado
    ? { l: E2("Quitar verificado", "Remove verified"), icon: "close", onClick: () => x.setConf({ titulo: E2(`¿Por qué ${o.name} vuelve a pasar por revisión?`, `Why does ${o.name} go back to review?`), plantillas: [E2("Un evento suyo tuvo reportes", "One of their events was reported"), E2("Cambió el dueño", "The owner changed"), E2("Revisión de Confianza", "Trust review")], nota: "interna", hacer: (m) => evtOrganizador(o.id, "quitar_verificado", m) }) }
    : { l: E2("Verificar", "Verify"), v: "action", icon: "verified", onClick: () => x.setConf({ titulo: E2(`Verificar a ${o.name}`, `Verify ${o.name}`), sub: E2("Sus eventos se publican al enviarlos, sin revisión previa (la auto-moderación sigue).", "Their events publish on submission, without prior review (auto-moderation still applies)."), plantillas: [E2("Varios eventos aprobados sin problemas", "Several events approved without issues"), E2("Organizador conocido de la ciudad", "Well-known organizer in the city")], nota: "interna", hacer: (m) => evtOrganizador(o.id, "verificar", m) }) });
  if (x.puede.retirar) A.push(o.bloqueado
    ? { l: E2("Permitir publicar", "Allow publishing"), icon: "check", onClick: () => x.setConf({ titulo: E2(`¿Por qué ${o.name} vuelve a publicar?`, `Why can ${o.name} publish again?`), plantillas: [E2("Apelación aceptada", "Appeal accepted"), E2("Se resolvió con el dueño", "Resolved with the owner")], nota: "interna", hacer: (m) => evtOrganizador(o.id, "desbloquear", m) }) }
    : { l: E2("Bloquear publicación", "Block publishing"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2(`¿Por qué se bloquea a ${o.name}?`, `Why is ${o.name} blocked?`), sub: E2("No puede enviar ni publicar eventos. Recibe el motivo y puede apelar; la apelación la decide otra persona.", "They can't submit or publish events. They get the reason and can appeal; another person decides the appeal."), peligro: true, plantillas: [E2("Eventos falsos o engañosos", "Fake or misleading events"), E2("Canceló varios eventos con boletos vendidos", "Cancelled several events with tickets sold"), E2("Reportes de vecinos que coinciden", "Matching neighbor reports")], nota: "persona", hacer: (m) => evtOrganizador(o.id, "bloquear", m) }) });
  return A;
}

/* En Colas: título y cuerpo del caso «evt». */
export function tituloEventos(k: Caso, E2: EF = ES): string | null {
  if (k.queue === "evt" && "evt" in k) return k.evt ? `${k.evt.pendiente ? E2("Cambio · ", "Change · ") : ""}${k.evt.t.es}` : E2("Evento", "Event");
  if (k.queue === "evtcx") return E2(`Organizador que cancela · ${k.negocio?.name ?? ""}`, `Organizer who cancels · ${k.negocio?.name ?? ""}`);
  if (k.queue === "evtpago" && "congelado" in k) return E2(`Pagos congelados · ${k.negocio?.name ?? ""}`, `Frozen payouts · ${k.negocio?.name ?? ""}`);
  if (k.queue === "evtpago") return E2(`Pago de evento retenido · ${k.negocio?.name ?? ""}`, `Held event payout · ${k.negocio?.name ?? ""}`);
  return null;
}
export function cuerpoEventos(k: Caso, x: Omit<Ctx, "puede">): { bloques: Bloque[]; acts: Acc[] } | null {
  const E2 = x.E2 ?? ES, en = esEn(E2);
  const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
  // 6e · Organizadores que cancelan (§6 #24): cada cancelación del plazo con lo devuelto y el costo de la tarjeta que puso To'Latino.
  if (k.queue === "evtcx" && "evtcx" in k && k.evtcx) {
    const g = k.evtcx, MOT: Record<string, string> = { clima: E2("Mal tiempo", "Bad weather"), artista: E2("El artista no puede venir", "The artist can't come"), local: E2("Problema en el local", "Problem at the venue"), planes: E2("Cambio de planes", "Change of plans"), admin: "To'Latino" };
    const bloques: Bloque[] = [
      { type: "kv", cols: 3, items: [{ k: E2("CANCELACIONES", "CANCELLATIONS"), v: String(g.L.length), fg: "var(--tl-pro-ink)" }, { k: E2("DEVUELTO", "REFUNDED"), v: usd(g.L.reduce((a, c) => a + c.devuelto, 0)) }, { k: E2("COSTO DE TARJETA (TO'LATINO)", "CARD COST (TO'LATINO)"), v: usd(g.L.reduce((a, c) => a + c.costo, 0)) }] },
      { type: "rows", k: E2("CADA CANCELACIÓN", "EACH CANCELLATION"), items: g.L.map((c, i) => ({ key: String(i), icon: "ban", t: `${c.t}${c.scope === "date" ? E2(" · una fecha", " · one date") : ""}`, s: `${fecha(c.at, en)} · ${MOT[c.motivo] ?? c.motivo} · ${E2(`${c.ordenes} órdenes · devuelto ${usd(c.devuelto)}`, `${c.ordenes} orders · refunded ${usd(c.devuelto)}`)}`, compact: true, chev: true, onClick: () => x.abrir(`/admin/eventos/${c.eid}`) })) },
      ...(g.bloqueado ? [{ type: "note", tone: "danger", icon: "ban", t: E2(`YA BLOQUEADO · ${g.bloqueado}`, `ALREADY BLOCKED · ${g.bloqueado}`) } as Bloque] : []),
    ];
    const acts: Acc[] = !k.puedeDecidir ? [] : [
      ...(g.puedeBloquear && !g.bloqueado ? [{ l: E2("Bloquear publicación", "Block publishing"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2("¿Por qué se bloquea?", "Why is it blocked?"), sub: E2("No puede enviar ni publicar eventos. Recibe el motivo y puede apelar; la apelación la decide otra persona.", "They can't submit or publish events. They get the reason and can appeal; another person decides the appeal."), peligro: true, cta: E2("Bloquear", "Block"),
        plantillas: [E2("Cancela eventos seguidos: la gente compra y se queda sin evento.", "Keeps cancelling events: people buy and are left without an event."), E2("Anuncia eventos que no hace.", "Announces events they don't hold.")], nota: "persona", hacer: (m) => evtCasoCancela(k.id, true, m) }) }] : []),
      { l: E2("Revisado, sin cambios", "Reviewed, no changes"), icon: "check", onClick: () => x.setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; si vuelve a cancelar en el plazo, se abre otro.", "The case closes; if they cancel again within the window, a new one opens."), cta: E2("Cerrar el caso", "Close the case"),
        plantillas: [E2("Cada cancelación tiene una razón razonable (clima, el artista).", "Each cancellation has a reasonable cause (weather, the artist)."), E2("Hablamos con el organizador.", "We talked to the organizer."), E2("A todos se les devolvió completo.", "Everyone got a full refund.")], nota: "interna", hacer: (m) => evtCasoCancela(k.id, false, m) }) },
    ];
    return { bloques, acts };
  }
  // S-46 · Pagos de eventos congelados por seguridad: qué se ocultó, cómo van las devoluciones y lo que toca mirar a mano.
  if (k.queue === "evtpago" && "congelado" in k) {
    const g = k.congelado;
    if (!g) return { bloques: [{ type: "empty", icon: "wallet", t: E2("Ese negocio ya no está", "That business is gone"), s: E2("No hay nada que decidir.", "There is nothing to decide.") }], acts: [] };
    const rotPago = (z: { numero: string; ref: string | null }) => (z.ref == null ? z.numero : E2(`Reservado${z.ref ? ` · cobro ${z.ref}` : ""}`, `Private${z.ref ? ` · payment ${z.ref}` : ""}`)); // S-99
    const manual = g.eventos.flatMap((v) => v.empezadas.map((z) => ({ ...z, eid: v.eid, t: v.t })));
    const bloques: Bloque[] = [
      { type: "note", tone: "danger", icon: "lock", t: g.desde ? `${E2("CONGELADOS", "FROZEN")} · ${fecha(g.desde, en)}${g.quien ? ` · ${g.quien}` : ""}${g.motivo ? ` · ${g.motivo}` : ""}` : E2("Los pagos de este negocio ya no están congelados.", "This business’s payouts are no longer frozen.") },
      ...(g.eventos.length || g.retenido.fechas ? [{ type: "kv", cols: 2, items: [{ k: E2("RETENIDO AL ORGANIZADOR", "HELD FROM THE ORGANIZER"), v: usd(g.retenido.centavos), fg: "var(--tl-pro-ink)" }, { k: E2("FECHAS YA PASADAS", "PAST DATES"), v: String(g.retenido.fechas) }] } as Bloque] : []),
      ...(g.retenido.camino ? [{ type: "note", tone: "danger", icon: "clock", t: E2(`${g.retenido.camino} ya iban en camino al congelar: no se mandan otra vez. Mira en Stripe si llegaron.`, `${g.retenido.camino} were already on their way when frozen: they are not sent again. Check in Stripe whether they arrived.`) } as Bloque] : []),
      ...(g.negocioFrenado ? [{ type: "kv", cols: 2, items: [{ k: E2("CANCELADO SIN RECIBIR", "CANCELLED, NOT RECEIVED"), v: String(g.negocioFrenado.canceladas) }, { k: E2("PERSONAS", "PEOPLE"), v: String(g.negocioFrenado.personas) }] } as Bloque,
        ...(g.negocioFrenado.gente.length ? [{ type: "note", tone: "ink", icon: "users", t: `${E2("PERSONAS DEL EQUIPO CON SU CUENTA CONGELADA", "TEAM MEMBERS WITH A FROZEN ACCOUNT")} · ${g.negocioFrenado.gente.join(", ")}` } as Bloque] : []),
        ...(g.negocioFrenado.faltan ? [{ type: "note", tone: "warn", icon: "clock", t: E2(`Faltan ${g.negocioFrenado.faltan} por terminar de devolver o de avisar: siguen solas.`, `${g.negocioFrenado.faltan} still to be refunded or notified: they continue on their own.`) } as Bloque] : []),
        ...(g.negocioFrenado.fallidas ? [{ type: "note", tone: "danger", icon: "warning", t: E2(`${g.negocioFrenado.fallidas} ${g.negocioFrenado.fallidas === 1 ? "devolución no salió" : "devoluciones no salieron"}: Planes › Ingresos › Alertas.`, `${g.negocioFrenado.fallidas} ${g.negocioFrenado.fallidas === 1 ? "refund" : "refunds"} failed: Plans › Revenue › Alerts.`) } as Bloque] : []),
        ...(g.negocioFrenado.revisar.length ? [{ type: "note", tone: g.negocioFrenado.revisar.some((z) => z.vencida) ? "danger" : "warn", icon: "clock", t: E2("A cada persona se le dijo para cuándo le contestamos. Devuelve en Transacciones o deja el pago como está.", "Each customer was told when we will answer. Refund in Transactions or leave the payment as it is.") } as Bloque,
          { type: "rows", k: E2("PAGOS POR DECIDIR · 24 HORAS", "PAYMENTS TO DECIDE · 24 HOURS"), items: g.negocioFrenado.revisar.map((z) => ({ key: z.numero, icon: z.vencida ? "warning" : "clock", t: rotPago(z), s: `${E2(`Cobrado ${usd(z.monto)}`, `${usd(z.monto)} charged`)} · ${z.vencida ? E2("plazo vencido", "deadline passed") : E2(`contestar antes de ${fecha(z.vence, en)}`, `answer before ${fecha(z.vence, en)}`)}`, compact: true, chev: true, onClick: () => x.abrir(z.ref == null ? `/admin/transacciones?q=${encodeURIComponent(z.numero)}` : `/admin/negocios/${g.negocio}?tab=din`) })) } as Bloque] : []),
        ...(g.negocioFrenado.empezadas.length ? [{ type: "rows", k: E2("YA EMPEZÓ O SE ENTREGÓ · SE MIRA UNA POR UNA", "ALREADY STARTED OR DELIVERED · REVIEWED ONE BY ONE"), items: g.negocioFrenado.empezadas.map((z) => ({ key: z.numero, icon: "search", t: rotPago(z), s: z.monto ? E2(`Cobrado ${usd(z.monto)}`, `${usd(z.monto)} charged`) : E2("Visita de un plan", "Plan visit"), compact: true, chev: true, onClick: () => x.abrir(z.ref == null ? `/admin/transacciones?q=${encodeURIComponent(z.numero)}` : `/admin/negocios/${g.negocio}?tab=din`) })) } as Bloque] : [])] : []),
      ...(g.eventos.length ? [{ type: "rows", k: E2("OCULTOS POR SEGURIDAD", "HIDDEN FOR SAFETY"), items: g.eventos.map((v) => ({ key: v.eid, icon: v.fallidas || v.faltan ? "clock" : "check", t: v.t, s: `${E2(`${v.ordenes} órdenes devueltas · ${usd(v.devuelto)}`, `${v.ordenes} orders refunded · ${usd(v.devuelto)}`)}${v.faltan ? E2(` · faltan ${v.faltan}, siguen solas`, ` · ${v.faltan} to go, they continue on their own`) : ""}${v.fallidas ? E2(` · ${v.fallidas} no salieron: Planes › Ingresos › Alertas`, ` · ${v.fallidas} failed: Plans › Revenue › Alerts`) : ""}`, compact: true, chev: true, onClick: () => x.abrir(`/admin/eventos/${v.eid}`) })) } as Bloque] : []),
      ...(manual.length ? [{ type: "rows", k: E2("YA EMPEZÓ O YA PASÓ · SE MIRA CASO POR CASO", "ALREADY STARTED OR HAPPENED · REVIEWED CASE BY CASE"), items: manual.map((z) => ({ key: `${z.eid}-${z.dia}`, icon: "search", t: `${z.t} · ${z.dia}`, s: E2(`${z.ordenes} ${z.ordenes === 1 ? "orden" : "órdenes"} · cobrado ${usd(z.bruto)} · sin pagar al organizador`, `${z.ordenes} ${z.ordenes === 1 ? "order" : "orders"} · ${usd(z.bruto)} charged · not paid to the organizer`), compact: true, chev: true, onClick: () => x.abrir(`/admin/eventos/${z.eid}`) })) } as Bloque] : []),
      { type: "note", tone: "info", icon: "info", t: E2("Soltar vuelve a pagarle lo que no se devolvió, en su día. Volver a mostrar el negocio, el evento o la persona no suelta los pagos.", "Releasing resumes paying what was not refunded, on its day. Showing the business, the event or the person again does not release the payouts.") },
    ];
    const acts: Acc[] = !(g.desde && "puedeSoltar" in k && k.puedeSoltar) ? [] : [
      ...(g.negocioFrenado?.revisar ?? []).slice(0, 6).map((z) => ({ l: E2(`Dejar ${rotPago(z)} como está`, `Leave ${rotPago(z)} as is`), icon: "check", onClick: () => x.setConf({ titulo: E2(`${rotPago(z)} se queda como está`, `${rotPago(z)} stays as it is`), sub: E2("No se devuelve nada. La persona recibe la respuesta, sin tu motivo. Para devolverlo, ábrelo en Transacciones.", "Nothing is refunded. The customer gets the answer, without your reason. To refund it, open it in Transactions."), cta: E2("Dejar como está", "Leave as is"), plantillas: [E2("Lo recibió completo", "They received it in full"), E2("Se aclaró con la persona", "Cleared up with the customer")], nota: "interna", hacer: (m: string) => pagoRevisionDejar(g.negocio, z.numero, m) }) }) as Acc),
      ...soltarCongelados(E2, g.negocio, g.nombre, g.organizador || !!g.negocioFrenado?.todo, (g.negocioFrenado?.gente ?? []).join(", "), x.setConf),
      { l: E2("Mantener congelados", "Keep frozen"), v: "danger", icon: "lock", onClick: () => x.setConf({ titulo: E2("¿Por qué siguen congelados?", "Why do they stay frozen?"), sub: E2("El caso se cierra y los pagos siguen congelados. Se sueltan desde la ficha 360° del negocio › Dinero.", "The case closes and the payouts stay frozen. Release them from the business 360° › Money."), peligro: true, cta: E2("Mantener", "Keep"), plantillas: [E2("Estafa confirmada", "Confirmed scam"), E2("Faltan devoluciones por decidir", "Refunds still to be decided")], nota: "interna", hacer: (m) => evtPagosCongelados(g.negocio, false, m) }) }];
    return { bloques, acts };
  }
  // 6e · Pagos de eventos retenidos (§6 #16): la liquidación del primer evento grande y el historial del organizador.
  if (k.queue === "evtpago" && "evtpago" in k) {
    const p = k.evtpago;
    if (!p) return { bloques: [{ type: "empty", icon: "wallet", t: E2("Esa liquidación ya no está", "That payout is gone"), s: E2("Se soltó o se decidió.", "It was released or decided.") }], acts: [] };
    const bloques: Bloque[] = [
      { type: "kv", cols: 2, items: [{ k: E2("EVENTO", "EVENT"), v: `${p.evento} · ${p.dia}` }, { k: E2("BRUTO", "GROSS"), v: usd(p.bruto) }, { k: E2("LE TOCA AL ORGANIZADOR", "ORGANIZER'S SHARE"), v: usd(p.neto), fg: "var(--tl-open-text)" }, { k: E2("ÓRDENES", "ORDERS"), v: String(p.ordenes) },
        { k: E2("DEVUELTO", "REFUNDED"), v: usd(p.devuelto) }, { k: E2("DISPUTAS DEL EVENTO", "EVENT DISPUTES"), v: String(p.disputas) }, { k: E2("EN TO'LATINO DESDE", "ON TO'LATINO SINCE"), v: p.desde }, { k: E2("EVENTOS ENVIADOS", "EVENTS SUBMITTED"), v: `${p.eventos}${p.verificado ? E2(" · verificado", " · verified") : ""}` }] },
      ...(p.dueno ? [{ type: "note", tone: "warn", icon: "wallet", t: E2(`Estos boletos los vendió ${p.dueno}, dueño anterior: el pago es suyo y soltarlo no le da confianza al dueño de hoy.`, `${p.dueno}, the previous owner, sold these tickets: the payout is theirs, and releasing it doesn’t clear today’s owner.`) } as Bloque] : []),
      { type: "note", tone: "info", icon: "info", t: E2("Mira que el evento haya pasado (fotos, reseñas, que nadie reclame) antes de soltar. Retener deja el pago guardado con tu motivo: el organizador lo ve en Cobros.", "Check that the event took place (photos, reviews, no complaints) before releasing. Holding keeps the payout with your reason: the organizer sees it in Payouts.") },
    ];
    const ok = "puedeSoltar" in k && !!k.puedeSoltar && p.st === "held";
    const acts: Acc[] = [{ l: E2("Ficha del evento", "Event page"), icon: "search", onClick: () => x.abrir(`/admin/eventos/${p.eid}`) },
      ...(ok ? [{ l: E2("Soltar el pago", "Release the payout"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2(`Soltar · ${p.negocio}`, `Release · ${p.negocio}`), sub: E2("Se paga en el siguiente barrido; sus próximos eventos ya no se retienen por ser nuevo.", "It pays on the next sweep; their next events are no longer held for being new."), cta: E2("Soltar", "Release"), plantillas: [E2("El evento pasó sin problemas", "The event went fine"), E2("Organizador conocido de la ciudad", "Well-known organizer in the city")], nota: "interna", hacer: (m) => liqSoltar(p.id, m) }) },
        { l: E2("Mantener retenido", "Keep on hold"), v: "danger", icon: "lock", onClick: () => x.setConf({ titulo: E2("¿Por qué sigue retenido?", "Why does it stay on hold?"), sub: E2("Queda retenido por To'Latino con tu motivo; se suelta desde Liquidaciones.", "To'Latino holds it with your reason; it's released from Payouts."), peligro: true, cta: E2("Mantener", "Keep"), plantillas: [E2("Reclamos de compradores", "Buyer complaints"), E2("El evento no pasó como se anunció", "The event didn't happen as announced")], nota: "persona", hacer: (m) => liqRetener(p.id, m) }) }] : [])];
    return { bloques, acts };
  }
  if (k.queue !== "evt" || !("evt" in k)) return null;
  const e = k.evt;
  if (!e) return { bloques: [{ type: "empty", icon: "ticket", t: E2("Ese evento ya no está", "That event is gone"), s: E2("Se decidió o el negocio lo retiró.", "It was decided or the business withdrew it.") }], acts: [] };
  const puede = { aprobar: "puedeEvt" in k && !!k.puedeEvt, retirar: false };
  const bloques: Bloque[] = [{ type: "note", tone: "ink", icon: "ticket", t: `${e.pendiente ? E2("Es un cambio que importa: mientras, sigue en vivo la versión publicada.", "It's a significant change: meanwhile, the published version stays live.") : E2("Es un evento nuevo.", "It's a new event.")}` }, ...bloquesEvt(e, { ...x, puede })];
  return { bloques, acts: [{ l: E2("Ficha del evento", "Event page"), icon: "search", onClick: () => x.abrir(`/admin/eventos/${e.id}`) }, ...accionesEvt(e, { ...x, puede })] };
}
export type { ResAdm };

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
