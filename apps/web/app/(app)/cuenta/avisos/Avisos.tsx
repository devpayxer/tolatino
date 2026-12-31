"use client";
/* USR-AVISOS (diseño «To'Latino Mi cuenta» · notifV): lo que siempre te llega, pedidos y reservas, empleos, negocios que
   guardas, correo y horas de silencio. 8c: «En este teléfono» (hueco #8 del plan de la Fase 8: el interruptor de este teléfono o navegador,
   bloqueado → «Abrir Ajustes», no disponible → por qué) y «Tus teléfonos con avisos» (apagar uno); cada tipo vale para el push y el SMS. Comunidad (5i): respuestas y votos, resumen diario y mensajes de vecinos; 18 dic: por tipo y «al teléfono».
   Eventos (6j, grupo `events`): boletos y cambios, recordatorios (a la hora de Configuración) y eventos que guardas; lo crítico (tu boleto,
   una cancelación, un cambio de fecha u hora, el boleto que te mandan) no se apaga.
   Soporte (7i, grupo `support`): lo de tus casos (lo recibimos, te respondieron, quedó resuelto, El Compa te pasó con una persona) no se apaga; el
   horario del equipo sale de Configuración › Soporte. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { avisosDe } from "@/lib/perfil";
import type { Dispositivo } from "@/lib/push/tokens";
import { avisosApagar } from "@/app/_cascara/acciones-avisos";
import { useEsteTelefono } from "@/app/_cascara/useEsteTelefono";
import { webPushPosible } from "@/lib/nativo/avisos";
import { abrirAjustes } from "@/lib/nativo/permisos";
import { esApp } from "@/lib/nativo/puente";
import { avisoGuardar } from "../acciones-perfil";
import type { Alerta } from "@/lib/alertas";
import type { MesaEsperada } from "@/lib/mesa-espera";
import type { EsperaSalud } from "@/lib/salud-espera";
import { alertaQuitar, esperaSaludQuitar, mesaQuitar } from "./acciones-alertas";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLimpio, useRotulo } from "../limpio/Interruptor";

const hora12 = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
type P = Awaited<ReturnType<typeof avisosDe>>;
const fecha = (iso: string, es: boolean, tz: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: tz, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)).replace(/\./g, "").toUpperCase();
export function Avisos({ p, es, yo, horaResumen, horaRecordatorio, horarioEquipo = null, disp = [], alertas = [], mesas = [], horas = [], lugar = null, smsPromo = false }: { horas?: EsperaSalud[]; lugar?: { negocio: string | null; n: number; st: string; href: string } | null; alertas?: Alerta[]; mesas?: MesaEsperada[]; p: P; es: boolean; yo: Yo; horaResumen: number; horaRecordatorio: number; horarioEquipo?: string | null; disp?: Dispositivo[]; smsPromo?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const ui = useCuentaUi(), router = useRouter();
  const [v, setV] = useState(p);
  // 8c · «En este teléfono» (useEsteTelefono: el permiso del sistema o del navegador y si ESTA sesión tiene un token vivo).
  const { est, aqui, tg: tgEste } = useEsteTelefono(es, ui.toast, () => refrescar(router), disp.some((d) => d.este));
  const apagarOtro = (d: Dispositivo) => { void avisosApagar(d.id).then((r) => { ui.toast(r.ok ? E2(`Apagados en ${d.label}.`, `Turned off on ${d.label}.`) : E2("No se pudo.", "Could not.")); refrescar(router); }).catch(() => ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."))); };
  const sinPush = (): string => {
    if (esApp()) return E2("Esta versión de la app todavía no recibe avisos. Te llegan en la campana y por SMS.", "This version of the app does not get notifications yet. You get them in the bell and by SMS.");
    if (typeof window !== "undefined" && !window.isSecureContext) return E2("Los avisos al teléfono necesitan una conexión segura (https). Mientras, te llegan en la campana y por SMS.", "Phone notifications need a secure connection (https). Meanwhile, you get them in the bell and by SMS.");
    if (typeof navigator !== "undefined" && /iPhone|iPad/.test(navigator.userAgent) && !webPushPosible())
      return E2("En iPhone, los avisos llegan cuando agregas To'Latino a tu pantalla de inicio: en Safari, Compartir › Agregar a inicio, y ábrela desde ahí. Mientras, te llegan en la campana y por SMS.",
        "On iPhone, notifications arrive once you add To'Latino to your home screen: in Safari, Share › Add to Home Screen, and open it from there. Meanwhile, you get them in the bell and by SMS.");
    return E2("Este navegador no recibe avisos. Te llegan en la campana y por SMS.", "This browser does not get notifications. You get them in the bell and by SMS.");
  };
  const tg = async (k: keyof P) => {
    const nv = !v[k]; setV({ ...v, [k]: nv });
    const r = await avisoGuardar(k, nv).catch(() => null);
    if (!r?.ok) { setV((x) => ({ ...x, [k]: !nv })); ui.toast(E2("No se pudo guardar. Prueba de nuevo.", "Could not save. Try again.")); }
  };
  const G: [string, [keyof P, string, string][]][] = [
    [E2("PEDIDOS Y RESERVAS", "ORDERS AND BOOKINGS"), [["ord", E2("Cómo va tu pedido", "Order updates"), E2("ACEPTADO · EN CAMINO · LISTO", "ACCEPTED · ON THE WAY · READY")], ["cit", E2("Respuesta a tus reservaciones", "Booking replies"), E2("CONFIRMADA · OTRA HORA · NO PUDO", "CONFIRMED · NEW TIME · DECLINED")]]],
    // 21 dic (mandato D de Auto) · Tu carro: aceite, llantas, inspección, lo que el taller recomendó y los retiros para tu modelo y año. El progreso del
    // taller (te espera tu OK, listo, entregado) llega siempre con tus reservaciones.
    [E2("TU CARRO", "YOUR CAR"), [["veh", E2("Recordatorios de tu carro", "Car reminders"), E2("ACEITE · LLANTAS · INSPECCIÓN · RETIROS", "OIL · TIRES · INSPECTION · RECALLS")]]],
    [E2("TU CASA", "YOUR HOME"), [["casa", E2("Recordatorios de tu casa", "Home reminders"), E2("FILTROS · CALEFACCIÓN · LO QUE TÚ ANOTES", "FILTERS · HEATING · WHAT YOU ADD")]]],
    // 5i · Comunidad (prototipo notifV): respuestas y votos, un resumen al día (a la hora de Configuración) y mensajes de vecinos.
    // 18 dic (0483) · Por tipo, como Facebook e Instagram: comentarios, respuestas y menciones, Me gusta; y si van al teléfono o solo a la campana.
    [E2("COMUNIDAD", "COMMUNITY"), [["comcm", E2("Comentarios en lo que publicas", "Comments on your posts"), E2("AGRUPADOS · «ANA Y 3 MÁS COMENTARON»", "GROUPED · «ANA AND 3 OTHERS COMMENTED»")],
      ["comrs", E2("Respuestas y menciones", "Replies and mentions"), E2("A TUS COMENTARIOS · CUANDO TE NOMBRAN", "TO YOUR COMMENTS · WHEN YOU ARE NAMED")],
      ["comrx", E2("Me gusta y votos", "Likes and votes"), E2("AGRUPADOS · NUNCA UN AVISO POR CADA UNO", "GROUPED · NEVER ONE ALERT EACH")],
      ["com", E2("Lo demás de la Comunidad", "Everything else in the Community"), E2("TE SIRVIÓ · SEGUIDORES · ENCUESTAS · TU RANGO", "HELPED · FOLLOWERS · POLLS · YOUR RANK")],
      ["compush", E2("Avisos de la Comunidad al teléfono", "Community notifications on your phone"), E2("APAGADO: SOLO EN LA CAMPANA", "OFF: ONLY IN THE BELL")],
      ["dig", E2("Un resumen al día en vez de cada aviso", "One daily digest instead of each alert"), E2(`A LAS ${hora12(horaResumen)}`, `AT ${hora12(horaResumen)}`)],
      ["msg", E2("Mensajes de vecinos", "Messages from neighbors"), E2("SOLO DE QUIEN TE SIGUE", "ONLY FROM PEOPLE WHO FOLLOW YOU")]]],
    // 6j · Eventos (grupo `events`): lo que no es crítico de tus boletos y RSVP, los recordatorios y los eventos que guardas.
    [E2("EVENTOS", "EVENTS"), [["evt", E2("Boletos y cambios", "Tickets and changes"), E2("AVISOS DEL ORGANIZADOR · CAMBIO DE PROGRAMA · TU RSVP", "ORGANIZER NOTICES · PROGRAM CHANGES · YOUR RSVP")],
      ["evtR", E2("Recordatorios", "Reminders"), E2(`EL DÍA ANTES Y «¡ES HOY!» · DESDE LAS ${hora12(horaRecordatorio)}`, `THE DAY BEFORE AND «IT'S TODAY!» · FROM ${hora12(horaRecordatorio)}`)],
      ["evtG", E2("Eventos que guardas", "Events you save"), E2("UN DÍA ANTES", "ONE DAY BEFORE")]]],
    [E2("EMPLEOS", "JOBS"), [["emp", E2("Respuesta a tus solicitudes", "Replies to your applications"), E2("VISTA · TE VAN A LLAMAR · ENTREVISTA", "SEEN · THEY WILL CALL · INTERVIEW")]]],
    [E2("TUS RESEÑAS", "YOUR REVIEWS"), [["res", E2("Respuesta a tus reseñas", "Replies to your reviews"), E2("APAGADO: SOLO EN LA CAMPANA", "OFF: ONLY IN THE BELL")]]],
    [E2("NEGOCIOS QUE GUARDAS", "SAVED BUSINESSES"), [["hoy", E2("Lo que traen hoy", "What they have today"), E2("SUS NOVEDADES", "THEIR UPDATES")], ["of", E2("Ofertas", "Deals"), E2("MÁXIMO 1 AL DÍA", "AT MOST 1 A DAY")]]],
    [E2("CORREO", "EMAIL"), [["mailR", E2("Recibos", "Receipts"), E2("DE CADA PEDIDO Y RESERVACIÓN", "FOR EVERY ORDER AND BOOKING")], ["mailW", E2("Resumen semanal del barrio", "Weekly neighborhood digest"), E2("LOS LUNES", "MONDAYS")]]],
    // 9h · Las campañas de Crecimiento: solo a quien lo enciende (apagado de fábrica), nunca de noche y con tope por semana.
    // 10 dic · Con «SMS de promoción» apagado en Configuración (sms_promociones, de fábrica), las Novedades no llegan por SMS: la fila lo dice (lo corta lib/sms).
    [E2("DE TO'LATINO", "FROM TO'LATINO"), [["mkt", E2("Novedades de To'Latino", "To'Latino updates"), smsPromo ? E2("APAGADO DE FÁBRICA · NUNCA DE NOCHE · CON TOPE POR SEMANA", "OFF BY DEFAULT · NEVER AT NIGHT · WEEKLY LIMIT")
      : E2("APAGADO DE FÁBRICA · SIN SMS · NUNCA DE NOCHE · CON TOPE POR SEMANA", "OFF BY DEFAULT · NO TEXTS · NEVER AT NIGHT · WEEKLY LIMIT")]]],
  ];
  const B: Bloque[] = [{ type: "sec", t: E2("EN ESTE TELÉFONO", "ON THIS PHONE"), fs: "14px", mt: "4px" }];
  if (est === "no_disponible") B.push({ type: "note", tone: "warn", ic: "bell", t: E2("Los avisos al teléfono no están disponibles aquí", "Phone notifications are not available here"), s: sinPush() });
  else B.push({ type: "rows", rows: [{ key: "este", ic: "bell", t: E2("Avisos en este teléfono", "Notifications on this phone"),
    s: est === null ? E2("REVISANDO…", "CHECKING…") : aqui ? E2("ENCENDIDOS · TE LLEGAN AL MOMENTO", "ON · THEY REACH YOU RIGHT AWAY") : est === "negado" ? E2("BLOQUEADOS EN ESTE TELÉFONO", "BLOCKED ON THIS PHONE") : E2("APAGADOS · TE LLEGAN EN LA CAMPANA Y POR SMS", "OFF · YOU GET THEM IN THE BELL AND BY SMS"),
    tog: aqui, onTog: tgEste }] });
  if (est === "negado") B.push({ type: "note", tone: "danger", ic: "warning", t: E2("Los avisos están bloqueados para To'Latino", "Notifications are blocked for To'Latino"),
    s: esApp() ? E2("Para recibirlos, enciéndelos en los Ajustes del teléfono, en esta app.", "To get them, turn them on in your phone Settings, under this app.") : E2("Para recibirlos, permítelos en la configuración de este sitio en tu navegador.", "To get them, allow them in this site's settings in your browser."),
    ...(esApp() ? { a: E2("Abrir Ajustes", "Open Settings"), onA: () => { void abrirAjustes(); } } : {}) });
  if (disp.length) B.push({ type: "sec", t: E2("TUS TELÉFONOS CON AVISOS", "YOUR PHONES WITH NOTIFICATIONS"), fs: "14px", mt: "8px" }, { type: "rows", rows: disp.map((d) => ({
    key: d.id, ic: d.platform === "web" ? "globe" : "phone", t: d.label, s: `${E2("DESDE", "SINCE")} ${fecha(d.desde, es, yo.tz)}${d.ultimo ? ` · ${E2("ÚLTIMO AVISO", "LAST NOTICE")} ${fecha(d.ultimo, es, yo.tz)}` : ""}`,
    tag: d.este ? [E2("ESTE", "THIS ONE"), "ok"] as [string, string] : null, acts: [[E2("Apagar", "Turn off"), "secondary", () => apagarOtro(d)]] as [string, string, () => void][] })) });
  B.push({ type: "note", tone: "info", ic: "lock", t: E2("Esto siempre te llega", "You always get these"),
    s: E2("El código para entrar, y lo crítico (una cancelación o un cambio de fecha u hora de tu evento): aunque apagues los avisos en todos tus teléfonos, eso te llega por SMS. Lo demás, si no tienes avisos, te llega por SMS cuando aplica y siempre en la campana.",
      "Your sign-in code, and what is critical (a cancellation or a date or time change of your event): even if you turn notifications off on all your phones, those reach you by SMS. Everything else, without notifications, reaches you by SMS when it applies and always in the bell.") });
  B.push({ type: "note", tone: "info", ic: "bell", t: E2("Qué te llega", "What you get"), s: E2("Cada tipo de abajo vale para los avisos al teléfono y los SMS. Lo de Salud, Soporte y tu cuenta llega sin detalle en la pantalla bloqueada: lo lees al abrirlo.", "Each type below applies to phone notifications and SMS. Health, Support and account notices arrive without details on the lock screen: you read them when you open them.") });
  G.forEach(([t, rows], gi) => {
    B.push({ type: "sec", t, fs: "14px", mt: gi ? "8px" : "4px" }, { type: "rows", rows: rows.map(([k, l, s]) => ({ key: k, t: l, s, tog: v[k], onTog: () => void tg(k) })) });
    // 6j · Lo crítico de Eventos no se apaga (no tiene interruptor).
    if (rows[0]?.[0] === "evt") B.push({ type: "note", tone: "info", ic: "lock", t: E2("Siempre te llega", "You always get these"), s: E2("Tu boleto comprado, devuelto o anulado, el boleto que te mandan, una cortesía, un lugar de la lista de espera, una cancelación o un cambio de fecha u hora, y la propuesta de un evento privado.", "Your ticket bought, refunded or voided, a ticket sent to you, a comp, a waitlist spot, a cancellation or a date or time change, and a private event proposal.") });
  });
  // 7i · Soporte (grupo `support`): lo de tus casos siempre llega (sin interruptor), con el horario del equipo de Configuración.
  B.push({ type: "sec", t: E2("SOPORTE", "SUPPORT"), fs: "14px", mt: "8px" }, { type: "note", tone: "info", ic: "lock", t: E2("Lo de tus casos siempre te llega", "Your case updates always reach you"),
    s: E2(`Cuando recibimos tu caso, cuando te responde el equipo, cuando queda resuelto y cuando El Compa te pasa con una persona. No se apaga.${horarioEquipo ? ` El equipo atiende ${horarioEquipo}.` : ""}`,
      `When we get your case, when the team replies, when it is resolved and when El Compa passes you to a person. It cannot be turned off.${horarioEquipo ? ` The team works ${horarioEquipo}.` : ""}`) });
  // 7h · El Compa por WhatsApp y SMS (§6 #14): apagado de fábrica; solo contesta a TU teléfono verificado y lo que cambia algo se confirma en la app.
  B.push({ type: "sec", t: "EL COMPA", fs: "14px", mt: "8px" }, { type: "rows", rows: [{ key: "cpa", ic: "chat", t: E2("Hablar con El Compa por WhatsApp y SMS", "Talk to El Compa by WhatsApp and SMS"),
    s: E2("SOLO DESDE TU TELÉFONO VERIFICADO · LO QUE CAMBIA ALGO SE CONFIRMA AQUÍ · STOP PARA SALIR", "ONLY FROM YOUR VERIFIED PHONE · ANYTHING THAT CHANGES SOMETHING IS CONFIRMED HERE · STOP TO OPT OUT"), tog: v.cpa, onTog: () => void tg("cpa") }] });
  // 9m · Tus alertas (L336): «Avísame cuando haya» y «Avísame de nuevas vacantes», cada una con «Quitar». 9t · Y las mesas que esperas
  // («Avísame si se libera» de una reservación que no se pudo), con «Quitar» (si ya se te guardó la mesa, la suelta para otra persona).
  B.push({ type: "sec", t: E2("Tus alertas", "Your alerts"), s: E2("TE AVISAMOS UNA VEZ CUANDO HAYA ALGO NUEVO", "WE TELL YOU ONCE WHEN THERE IS SOMETHING NEW"), fs: "14px", mt: "8px" });
  const filasMesa = mesas.map((m) => ({
    key: `mesa-${m.id}`, ic: "restaurant", t: E2(`Mesa en ${m.negocio}`, `Table at ${m.negocio}`),
    s: u(`${es ? m.dia.es : m.dia.en} · ${m.hora} · ${m.p} ${m.p === 1 ? E2("PERSONA", "GUEST") : E2("PERSONAS", "GUESTS")} · ${m.ofrecida ? E2("SE LIBERÓ: TE LA GUARDAMOS", "IT OPENED UP: WE ARE HOLDING IT") : E2("ESPERANDO QUE SE LIBERE", "WAITING FOR IT TO OPEN UP")}`),
    acts: [[E2("Quitar", "Remove"), "secondary", () => void mesaQuitar(m.id).then((r) => { ui.toast(r.ok ? E2("Saliste de la lista de espera.", "You left the waitlist.") : E2("No se pudo.", "Could not.")); refrescar(router); }).catch(() => ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")))]] as [string, string, () => void][],
  }));
  const filasHora = horas.map((h) => ({ // DO-3 · los días llenos que espera en un consultorio; con «Ocultar lo de Doctores», sin su nombre
    key: `hora-${h.id}`, ic: "clock", t: h.negocio ? E2(`Una hora en ${h.negocio}`, `A time at ${h.negocio}`) : E2("Una hora que esperas", "A time you are waiting for"),
    s: u(`${fecha(`${h.ymd}T12:00:00Z`, es, "UTC")} · ${h.tarde ? E2("TE AVISAMOS · SI YA NO HAY HORA, VUELVE A TOCAR EL DÍA", "WE NOTIFIED YOU · IF NO TIME IS LEFT, TAP THE DAY AGAIN") : h.avisada ? E2("SE LIBERÓ UNA HORA: PÍDELA PRONTO", "A TIME OPENED UP: REQUEST IT SOON") : E2("ESPERANDO QUE SE LIBERE", "WAITING FOR IT TO OPEN UP")}`),
    acts: [...(h.avisada ? [[E2("Ver las horas", "See times"), "primary", () => router.push(h.href)]] : []), [E2("Quitar", "Remove"), "secondary", () => void esperaSaludQuitar(h.id).then((r) => { ui.toast(r.ok ? E2("Saliste de la lista de espera.", "You left the waitlist.") : E2("No se pudo.", "Could not.")); refrescar(router); })]] as [string, string, () => void][],
  }));
  if (lugar) filasHora.unshift({ key: "fila-hoy", ic: "clock", t: lugar.negocio ? E2(`Tu número en ${lugar.negocio}: ${lugar.n}`, `Your number at ${lugar.negocio}: ${lugar.n}`) : E2(`Tu número de hoy: ${lugar.n}`, `Your number today: ${lugar.n}`), // DO-4 · la fila de hoy de una clínica sin cita
    s: lugar.st === "called" ? E2("ES TU TURNO: PASA", "IT IS YOUR TURN: COME IN") : E2("EN LA FILA DE HOY", "IN TODAY’S LINE"), acts: [[E2("Ver mi lugar", "See my spot"), "primary", () => router.push(lugar.href)]] });
  B.push(alertas.length || filasMesa.length || filasHora.length ? { type: "rows", rows: filasHora.concat(filasMesa, alertas.map((a) => ({
    key: `al-${a.id}`, ic: a.kind === "vacantes" ? "brief" : "search",
    t: a.kind === "vacantes" ? E2(`Vacantes nuevas en ${a.ciudad}`, `New jobs in ${a.ciudad}`) : E2(`«${a.q}» en ${a.ciudad}`, `“${a.q}” in ${a.ciudad}`),
    s: `${E2("DESDE", "SINCE")} ${u(fecha(a.at, es, yo.tz))}${a.avisada ? E2(" · YA TE AVISAMOS", " · ALREADY NOTIFIED") : ""}`,
    acts: [[E2("Quitar", "Remove"), "secondary", () => void alertaQuitar(a.id).then((r) => { ui.toast(r.ok ? E2("Alerta quitada.", "Alert removed.") : E2("No se pudo.", "Could not.")); refrescar(router); }).catch(() => ui.toast(E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")))]] as [string, string, () => void][],
  }))) } : { type: "note", tone: "info", ic: "search", s: E2("No tienes alertas. En Buscar, «Avísame cuando haya» te avisa cuando llega lo que buscaste; en Empleos, «Avísame de nuevas vacantes»; en una reservación que no se pudo, «Avísame si se libera a esa hora».", "You have no alerts. In Search, “Notify me” tells you when what you searched for arrives; in Jobs, “Notify me of new jobs”; in a reservation that could not be made, “Notify me if it opens up”.") });
  B.push({ type: "sec", t: E2("Horas de silencio", "Quiet hours"), fs: "14px", mt: "8px" }, { type: "rows", rows: [{ ic: "clock", t: E2("De 10 PM a 7 AM", "10 PM to 7 AM"), s: E2("SOLO PASA LO CRÍTICO", "ONLY CRITICAL ONES GET THROUGH"), tog: v.quiet, onTog: () => void tg("quiet") }] });
  if (limpio) {
    /* 31 dic (MJ) · Los grupos y los textos del dibujo; cada interruptor es el mismo de siempre. */
    const sw = (k: keyof P, t: string, d = ""): Fila => ({ key: k, t, lin: [d], tog: v[k] as boolean, onTog: () => void tg(k) }), gr = (t: string, rows: Fila[]): Bloque[] => [{ type: "sec", t }, { type: "rows", rows }], siempre = E2("Siempre", "Always");
    const quita = (r: Fila): Fila => { const a = r.acts ?? [], q = a[a.length - 1]; return { ...r, forma: "cir", acts: undefined, on: a.length > 1 || !/^(Quitar|Remove)$/.test(q?.[0] ?? "") ? a[0]?.[2] : undefined, der: q ? [q[0], q[2]] : undefined }; };
    const mias = [...filasHora, ...filasMesa, ...alertas.map((a) => B.flatMap((b) => (b.type === "rows" ? b.rows : [])).find((r) => r.key === `al-${a.id}`)!)];
    return <Marco es={es} code="USR-AVISOS" back="/cuenta" t={E2("Qué te avisamos", "What we tell you")} s="" yo={yo} ui={ui} blocks={[
      { type: "rows", caja: true, rows: [...(est === "no_disponible" ? [] : [{ key: "este", t: E2("Avisos en este teléfono", "Notifications on this phone"), lin: [est === "negado" ? E2("Bloqueados en este teléfono", "Blocked on this phone") : aqui ? E2("Te llegan al momento", "They reach you right away") : E2("Te llegan en la campana y por SMS", "You get them in the bell and by SMS")], tog: aqui, onTog: tgEste }]),
        { key: "quiet", t: E2("Silencio de 10 PM a 7 AM", "Quiet from 10 PM to 7 AM"), lin: [E2("Solo pasa lo urgente", "Only urgent ones get through")], tog: v.quiet, onTog: () => void tg("quiet") }] },
      ...(est === "no_disponible" ? [{ type: "note" as const, s: sinPush() }] : B.filter((b) => b.type === "note" && b.tone === "danger")),
      ...gr(E2("Pedidos y citas", "Orders and visits"), [sw("ord", E2("Cómo va tu pedido", "How your order is going"), E2("Aceptado, en camino, listo", "Accepted, on the way, ready")), sw("cit", E2("Respuesta a tus citas", "Replies to your visits"), E2("Confirmada, otra hora, no pudo", "Confirmed, another time, could not"))]),
      ...gr(E2("Tu carro y tu casa", "Your car and home"), [sw("veh", E2("Recordatorios de tu carro", "Car reminders"), E2("Aceite, gomas, inspección, retiros", "Oil, tires, inspection, recalls")), sw("casa", E2("Recordatorios de tu casa", "Home reminders"), E2("Filtros, calefacción, lo que anotes", "Filters, heating, what you add"))]),
      ...gr(E2("Comunidad", "Community"), [sw("comcm", E2("Comentarios en lo tuyo", "Comments on yours"), E2("Juntos en un solo aviso", "Together in one notice")), sw("comrs", E2("Respuestas y menciones", "Replies and mentions")), sw("comrx", E2("Me gusta y votos", "Likes and votes"), E2("Juntos en un solo aviso", "Together in one notice")),
        sw("com", E2("Lo demás de Comunidad", "Everything else in Community"), E2("Seguidores, encuestas, tu rango", "Followers, polls, your rank")), sw("msg", E2("Mensajes de vecinos", "Messages from neighbors"), E2("Solo de quien te sigue", "Only from people who follow you")), sw("compush", E2("Comunidad en el teléfono", "Community on your phone"), E2("Apagado: solo en la campana", "Off: only in the bell")),
        sw("dig", E2("Un resumen al día", "One summary a day"), E2(`A las ${hora12(horaResumen)}, en vez de cada aviso`, `At ${hora12(horaResumen)}, instead of each notice`))]),
      ...gr(E2("Eventos y empleos", "Events and jobs"), [{ key: "crit", t: E2("Boletos y cambios", "Tickets and changes"), fijo: siempre }, sw("evt", E2("Avisos del organizador", "Organizer notices"), E2("Programa y tu lugar", "Program and your spot")), sw("evtR", E2("Recordatorio del evento", "Event reminder"), E2("El día antes y el mismo día", "The day before and the same day")), sw("evtG", E2("Eventos que guardas", "Events you save"), E2("Un día antes", "One day before")),
        sw("emp", E2("Respuesta a tus solicitudes", "Replies to your applications"), E2("Vista, te llaman, entrevista", "Seen, they call you, interview"))]),
      ...gr(E2("Negocios que guardas", "Businesses you save"), [sw("hoy", E2("Lo que traen hoy", "What they have today")), sw("of", E2("Ofertas", "Deals"), E2("Una al día, máximo", "One a day at most")), sw("res", E2("Respuesta a tus reseñas", "Replies to your reviews"))]),
      ...gr(E2("Correo", "Email"), [sw("mailR", E2("Recibos", "Receipts"), E2("De cada pedido y cita", "For each order and visit")), sw("mailW", E2("Resumen del barrio", "Neighborhood summary"), E2("Los lunes", "On Mondays")), sw("mkt", E2("Novedades de To'Latino", "To'Latino news"), E2("Nunca de noche", "Never at night"))]),
      ...gr(E2("Soporte", "Support"), [{ key: "casos", t: E2("Lo de tus casos", "Your cases"), fijo: siempre }, sw("cpa", E2("Hablar con El Compa por WhatsApp y SMS", "Talk to El Compa by WhatsApp and SMS"), E2("Solo desde tu teléfono. Con STOP lo apagas", "Only from your phone. Reply STOP to turn it off"))]),
      ...(mias.length ? gr(E2("Tus alertas", "Your alerts"), mias.map(quita)) : []),
      ...(disp.length ? gr(E2("Tus teléfonos con avisos", "Your phones with notifications"), disp.map((d): Fila => ({ key: d.id, ic: "phone", forma: "cir", t: `${d.label.replace(/ · /g, ", ")}${d.este ? E2(", este", ", this one") : ""}`, lin: [d.ultimo ? `${E2("Último aviso", "Last notice")} ${u(fecha(d.ultimo, es, yo.tz)).toLowerCase()}` : null], der: [E2("Apagar", "Turn off"), () => apagarOtro(d)] }))) : []),
      { type: "note", s: E2("El código para entrar y una cancelación o un cambio de tu evento te llegan siempre, por SMS si hace falta. Lo de Salud, Soporte y tu cuenta llega sin detalle en la pantalla bloqueada.", "Your sign-in code and a cancellation or change of your event always reach you, by SMS if needed. Health, Support and account notices arrive without details on the lock screen.") }]} />;
  }
  return <Marco es={es} code="USR-AVISOS" back="/cuenta" t={E2("Avisos", "Notifications")} s={E2("QUÉ TE LLEGA Y CUÁNDO", "WHAT YOU GET AND WHEN")} blocks={B} yo={yo} ui={ui}
    rcards={[{ label: "Avisos · regla", k: E2("NUESTRA REGLA", "OUR RULE"), t: E2("Nunca publicidad por aquí.", "Never ads here."), s: E2("Agrupamos lo que se puede: un aviso con todo, no tres.", "We group what we can: one notification with everything, not three.") }]} />;
}
