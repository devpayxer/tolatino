"use client";
/* USR-HOME · Mi cuenta (diseño «To'Latino Mi cuenta» · homeV): avisos de la cuenta, tu tarjeta de vecino, completa tu
   cuenta, tu semana (pedidos en curso, reservaciones y entrevistas de los próximos 7 días), pendiente de ti, accesos y
   tu cuenta (teléfono), tu apoyo al barrio este mes y, en escritorio, la tarjeta de invitar. Las celdas de la tarjeta de
   vecino (prototipo homeV): RANGO · MONEDAS (5g; sin valor en dinero) · RESEÑAS (el Wallet llega con su fase); sin Comunidad todavía,
   «Únete» lleva a la bienvenida. */
import { useRouter } from "next/navigation";
import type { Resumen } from "@/lib/mi-cuenta";
import type { NegocioMenu } from "@/lib/panel";
import { tagMesa } from "./citas/Citas";
import { diaL, diaHoraL, diaRel, elDia, horaDe } from "./fechas";
import { useAhora } from "@/lib/ahora";
import { filaNegocio } from "./filaNegocio";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "./Marco";
import { tagPed } from "./pedidos/Pedidos";
import { useSalir } from "./useSalir";
import type { ReactNode } from "react";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { useLimpio, useRotulo } from "./limpio/Interruptor";
import { dosIdiomas } from "@/lib/dos-idiomas";

import { usd as money } from "@/lib/dinero-comun";

export function Inicio({ es, yo, r, dirs, ciudad, nick, nombre, negocios, sanciones, borrar, com, soporte, repartir = false, puesto = null, turnos = false, dib, negs = {}, tarjetas = null }: {
  dib?: Partial<Record<"pedidos" | "citas" | "boletos" | "guardados" | "resenas" | "empleos" | "mensajes" | "cotizaciones" | "apoyo" | "moto" | "taller", ReactNode>>; negs?: Record<string, { n: string; f: string | null }>; tarjetas?: number | null; // las ilustraciones del dibujo nuevo (solo con cliente.limpio)
  puesto?: { n: number; pendientes: number } | null;
  es: boolean; yo: Yo; r: Resumen; dirs: number; ciudad: string | null; nick: string | null; nombre: string; negocios: NegocioMenu[];
  sanciones: { kind: string; reason: string; hasta: string | null }[]; borrar: string | null; com: { rango: number; nombre: { es: string; en: string }; monedas: number } | null;
  soporte: { abiertos: number; horario: string; compa?: boolean }; repartir?: boolean; turnos?: boolean;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi(), ir = (h: string) => router.push(h);
  const dia = (d: string) => new Date(d).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: "America/New_York" });
  const salir = useSalir(es, ui);
  const limpio = useLimpio(), u = useRotulo(), ahora = useAhora();
  const c = r.cnt, city = ciudad ?? "Hazleton, PA";
  const B: Bloque[] = [];
  if (borrar) B.push({ type: "note", tone: "danger", ic: "warning", t: E2(`Tu cuenta se borra el ${dia(borrar)}`, `Your account will be deleted on ${dia(borrar)}`), s: E2("Si cambias de idea, cancélalo antes de esa fecha en Ajustes.", "If you change your mind, cancel before then in Settings."), a: E2("Ver", "View"), onA: () => ir("/cuenta/ajustes/borrar") });
  // 5d · Cada sanción lleva a «Avisos de moderación», donde se ve su efecto y se apela (14 días).
  for (const x of sanciones) B.push({ type: "note", tone: "danger", ic: "warning", s: x.kind === "adv" ? E2(`To’Latino te mandó una advertencia: ${x.reason}.`, `To’Latino sent you a warning: ${x.reason}.`) : E2(`No puedes publicar hasta el ${dia(x.hasta!)}: ${x.reason}.`, `You can’t post until ${dia(x.hasta!)}: ${x.reason}.`), a: E2("Ver y apelar", "View and appeal"), onA: () => ir("/cuenta/moderacion") });
  B.push({ type: "hero", name: nombre, nick: nick ?? undefined, photo: c.foto ?? undefined, ini: yo.ini, city: u(city), badge: yo.badge, onMe: () => ir("/cuenta/perfil"),
    cells: [{ label: E2("RANGO", "RANK"), value: com ? `${com.rango} · ${es ? com.nombre.es : com.nombre.en}` : E2("Únete", "Join"), color: "var(--tl-white)", onClick: () => ir(com ? "/comunidad/rango" : "/comunidad") },
      { label: E2("MONEDAS", "COINS"), value: com ? com.monedas.toLocaleString("en-US") : "0", color: "var(--tl-pro)", onClick: () => ir(com ? "/comunidad/monedas" : "/comunidad") },
      { label: E2("RESEÑAS", "REVIEWS"), value: String(c.resenas), color: "var(--tl-signal)", onClick: () => ir("/cuenta/resenas") }] });
  // 27 dic · Quien tiene negocio lo ve de primero, en teléfono y computadora (antes, la última fila y solo en el teléfono).
  if (negocios.length) B.push({ type: "rows", rows: negocios.map((n) => filaNegocio(es, n, ir)) });
  // Completa tu cuenta (lo que ya se puede completar).
  const cp: [string, boolean, string | null][] = [[E2("Teléfono verificado", "Phone verified"), true, null], [E2("Tu nombre", "Your name"), !!nombre, "/cuenta/perfil"], [E2("Tu foto", "Your photo"), !!c.foto, "/cuenta/perfil"], [E2("Correo para tus recibos", "Email for receipts"), !!c.email, "/cuenta/perfil"]];
  const hechos = cp.filter((x) => x[1]).length;
  if (hechos < cp.length) B.push({ type: "prog", k: E2("COMPLETA TU CUENTA", "COMPLETE YOUR ACCOUNT"), al: E2("Agregar", "Add"), t: E2(`Te faltan ${cp.length - hechos} cosas para que los vecinos y negocios te conozcan.`, `${cp.length - hechos} things left so neighbors and businesses know you.`),
    items: cp.map(([label, done, href]) => ({ label, done, onClick: !done && href ? () => ir(href) : undefined })) });
  // 21 dic (Auto D-3, cambio 23) · Tu carro en el taller: mientras dure (en el taller, espera tu OK o listo para recoger), con la hora «Listo aprox.» si el taller la puso.
  if (r.taller.length) B.push({ type: "sec", t: E2("Tu carro en el taller", "Your car at the shop"), s: E2("SIGUE EL PROGRESO EN VIVO", "FOLLOW THE PROGRESS LIVE") }, { type: "rows", rows: r.taller.map((x): Fila => {
    const tg = tagMesa((x.st === "ready" ? "listo" : x.st === "est" || x.st === "xtra" ? "espera" : "taller") as never, es);
    return { ic: "wrench", ibg: "rgba(75,55,245,.1)", t: x.t, x: x.st === "ready" ? E2("Pasa por tu carro.", "Come pick up your car.") : x.st === "est" || x.st === "xtra" ? E2("Revisa lo que encontraron: nada se hace sin tu OK.", "Review what they found: nothing is done without your OK.")
      : x.eta && x.st !== "ready" ? E2(`Listo aprox. ${x.dia === 0 ? "" : `${diaRel(x.dia, x.eta, x.tz, es)} `}${horaDe(x.eta, x.tz, es)}`, `Ready about ${x.dia === 0 ? "" : `${diaRel(x.dia, x.eta, x.tz, es)} `}${horaDe(x.eta, x.tz, es)}`) : E2("Trabajando en tu carro.", "Working on your car."),
      tag: tg, onClick: () => ir(`/cita/${x.num}`) } as Fila; }) });
  // Tu semana.
  B.push({ type: "sec", t: E2("Tu semana", "Your week"), s: E2("PEDIDOS, RESERVAS, EVENTOS Y ENTREVISTAS EN ORDEN", "ORDERS, BOOKINGS, EVENTS AND INTERVIEWS IN ORDER"), a: r.agenda.some((x) => x.kind === "mesa" || x.kind === "cita") ? E2("Ver reservas", "See bookings") : undefined, onA: () => ir("/cuenta/citas") });
  B.push(r.agenda.length ? { type: "agenda", items: r.agenda.slice(0, 6).map((x) => {
    if (x.kind === "ped") { const tg = tagPed(x.st as never, "pickup", es);
      // P-2 · Un encargo futuro sale con su día y su hora, nunca «ahora».
      const despues = x.dia > 0 || Date.parse(x.at) > Date.now(); return { day: despues ? diaRel(x.dia, x.at, x.tz, es) : E2("HOY", "TODAY"), today: x.dia === 0, time: despues ? horaDe(x.at, x.tz, es) : E2("AHORA", "NOW"), title: `${x.t}${despues && !x.extra ? E2(" · tu encargo", " · your special order") : E2(" · tu pedido", " · your order")}`, meta: E2("SIGUE EL ESTADO EN VIVO", "TRACK IT LIVE"), tag: tg[0], tone: tg[1], dot: "var(--tl-action)", onClick: () => ir(x.href) }; }
    // 6j · Tus boletos (por fecha), tus RSVP y tu evento privado confirmado de los próximos 7 días.
    if (x.kind === "bol") return { day: diaRel(x.dia, x.at, x.tz, es), today: x.dia === 0, time: horaDe(x.at, x.tz, es), title: `${(!es && x.ten) || x.t}${E2(` · ${x.extra} ${x.extra === 1 ? "boleto" : "boletos"}`, ` · ${x.extra} ${x.extra === 1 ? "ticket" : "tickets"}`)}`,
      meta: E2("TU QR ESTÁ EN BOLETOS · FUNCIONA SIN SEÑAL", "YOUR QR IS IN TICKETS · WORKS WITHOUT SIGNAL"), tag: E2("BOLETOS", "TICKETS"), tone: "signal", dot: "var(--tl-open)", onClick: () => ir(x.href) };
    if (x.kind === "rsvp") return { day: diaRel(x.dia, x.at, x.tz, es), today: x.dia === 0, time: horaDe(x.at, x.tz, es), title: `${(!es && x.ten) || x.t}${E2(` · ${x.extra} ${x.extra === 1 ? "persona" : "personas"}`, ` · ${x.extra} ${x.extra === 1 ? "person" : "people"}`)}`,
      meta: E2("VAS · RSVP", "GOING · RSVP"), tag: "RSVP", tone: "signal", dot: "var(--tl-open)", onClick: () => ir(x.href) };
    if (x.kind === "evp") return { day: diaRel(x.dia, x.at, x.tz, es), today: x.dia === 0, time: horaDe(x.at, x.tz, es), title: `${x.t}${E2(` · evento privado para ${x.extra}`, ` · private event for ${x.extra}`)}`,
      meta: E2("CONFIRMADO · DEPÓSITO PAGADO", "CONFIRMED · DEPOSIT PAID"), tag: E2("CONFIRMADO", "CONFIRMED"), tone: "signal", dot: "var(--tl-open)", onClick: () => ir(x.href) };
    if (x.kind === "iv") return { day: diaRel(x.dia, x.at, x.tz, es), today: x.dia === 0, time: horaDe(x.at, x.tz, es), title: `${x.t}${E2(" · entrevista", " · interview")}`, meta: x.st === "ok" ? E2("CONFIRMADA", "CONFIRMED") : E2("CONFÍRMALA EN TU SOLICITUD", "CONFIRM IT IN YOUR APPLICATION"), tag: E2("ENTREVISTA", "INTERVIEW"), tone: "signal", dot: x.st === "ok" ? "var(--tl-open)" : "var(--tl-pro)", onClick: () => ir(x.href) };
    const tg = tagMesa(x.st as never, es);
    return { day: diaRel(x.dia, x.at, x.tz, es), today: x.dia === 0, time: horaDe(x.at, x.tz, es), title: x.kind === "cita" ? (!es && x.ten) || x.t : `${x.t}${E2(` · mesa para ${x.extra}`, ` · table for ${x.extra}`)}`, meta: x.kind === "cita" && x.extra === 1 ? E2("NO ACEPTAN TU SEGURO · DECIDE", "INSURANCE NOT ACCEPTED · DECIDE") : x.st === "pend" ? E2("SOLICITUD ENVIADA · ESPERANDO RESPUESTA", "REQUEST SENT · WAITING FOR A REPLY") : x.st === "alt" ? E2("TE PROPONEN OTRA HORA", "THEY PROPOSE ANOTHER TIME") : "",
      tag: tg[0], tone: tg[1], dot: x.st === "pend" || x.st === "alt" ? "var(--tl-pro)" : "var(--tl-open)", onClick: () => ir(x.href) };
  }) } : c.ocultas ? { type: "empty", ic: "calendar", t: E2("Lo que viene está en tus accesos", "What's next is in your shortcuts"), s: E2("Ábrelo en Reservas, Pedidos o Boletos.", "Open it in Bookings, Orders or Tickets.") }
    : { type: "empty", ic: "calendar", t: E2("Tu semana está libre", "Your week is free"), s: E2("Cuando pidas, reserves o compres boletos, lo ves aquí en orden.", "When you order, book or buy tickets, it shows here in order."), cta: E2("Explorar negocios", "Explore businesses"), onCta: () => ir("/negocios") });
  // Pendiente de ti.
  const pend: Fila[] = r.pend.map((p) => p.kind === "salc" ? { ic: "clock", ibg: "rgba(75,55,245,.1)", t: E2("Una reserva espera tu respuesta", "A booking is waiting for your reply"), s: E2("ÁBRELA EN RESERVAS", "OPEN IT IN BOOKINGS"), chev: true, on: () => ir(p.href) }
    : p.kind === "salm" ? { ic: "chat", ibg: "rgba(75,55,245,.1)", t: E2("Tienes un mensaje nuevo", "You have a new message"), s: E2("ÁBRELO EN MENSAJES", "OPEN IT IN MESSAGES"), chev: true, on: () => ir(p.href) }
    : p.kind === "msg" ? { ic: "chat", ibg: "rgba(75,55,245,.1)", t: E2(`${p.t} te escribió`, `${p.t} wrote to you`), x: p.extra ? `“${p.extra}”` : undefined, tag: [E2("NUEVO", "NEW"), "action"] as [string, string], chev: true, on: () => ir(p.href) }
    : p.kind === "alt" && p.extra === "seg" ? { ic: "insurance", ibg: "rgba(75,55,245,.1)", t: E2(`${p.t} no acepta tu seguro`, `${p.t} does not take your insurance`), s: E2("CITA · ÁBRELA PARA DECIDIR", "APPOINTMENT · OPEN IT TO DECIDE"), chev: true, on: () => ir(p.href) }
    : p.kind === "alt" ? { ic: "clock", ibg: "rgba(75,55,245,.1)", t: E2(`${p.t} te propone otra hora`, `${p.t} proposes another time`), s: p.href.startsWith("/cita/") ? E2("CITA · ÁBRELA PARA DECIDIR", "APPOINTMENT · OPEN IT TO DECIDE") : E2("RESERVACIÓN · ÁBRELA PARA DECIDIR", "BOOKING · OPEN IT TO DECIDE"), chev: true, on: () => ir(p.href) }
    : p.kind === "iv" ? { ic: "calendar", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: E2(`${p.t} te invita a una entrevista`, `${p.t} invites you to an interview`), s: `${p.extra ?? ""} · ${diaRel(99, p.at, p.tz, es)} · ${horaDe(p.at, p.tz, es)}`.toUpperCase(), x: E2("Confírmala o llama si necesitas otra hora.", "Confirm it or call if you need another time."), chev: true, on: () => ir(p.href) }
    : p.kind === "esp" ? { ic: "clock", ibg: "rgba(255,176,32,.16)", ifg: "var(--tl-pro-ink)", t: E2(`${p.t} todavía no responde`, `${p.t} has not replied yet`), s: `${diaRel(99, p.at, p.tz, es)} · ${horaDe(p.at, p.tz, es)} · ${p.extra ? E2(`MESA PARA ${p.extra}`, `TABLE FOR ${p.extra}`) : E2("CITA", "APPOINTMENT")}`.toUpperCase(), x: E2("Solicitud enviada · esperando respuesta", "Request sent · waiting for a reply"), chev: true, on: () => ir(p.href) }
    : { ic: "star", ibg: "rgba(255,176,32,.16)", ifg: "var(--tl-pro-ink)", t: E2(`¿Cómo te fue en ${p.t}?`, `How was ${p.t}?`), s: (p.extra === "table" ? E2("TU RESERVACIÓN", "YOUR BOOKING") : p.extra === "appointment" ? E2("TU CITA", "YOUR APPOINTMENT") : E2("TU PEDIDO", "YOUR ORDER")), acts: [[E2("Escribir reseña", "Write review"), "primary", () => ir(p.href)]] });
  if (pend.length) B.push({ type: "sec", t: E2("Pendiente de ti", "Waiting on you"), s: `${pend.length}${pend.length === 1 ? E2(" COSA", " THING") : E2(" COSAS", " THINGS")}` }, { type: "rows", rows: pend });
  // Accesos (teléfono).
  B.push({ type: "tel", b: [{ type: "tiles", cols: "repeat(3,minmax(0,1fr))", tiles: [
    { l: E2("Pedidos", "Orders"), ic: "bag", n: c.curso, on: () => ir("/cuenta/pedidos") }, { l: E2("Reservas", "Bookings"), ic: "calendar", n: c.proximas, on: () => ir("/cuenta/citas") },
    { l: E2("Boletos", "Tickets"), ic: "ticket", on: () => ir("/cuenta/boletos") }, { l: E2("Guardados", "Saved"), ic: "heart", on: () => ir("/cuenta/guardados") },
    { l: E2("Reseñas", "Reviews"), ic: "star", on: () => ir("/cuenta/resenas") }, { l: E2("Empleos", "Jobs"), ic: "brief", n: c.solicitudes, on: () => ir("/cuenta/empleos") },
    { l: E2("Direcciones", "Addresses"), ic: "home", on: () => ir("/cuenta/direcciones") },
    { l: E2("Mis cotizaciones", "My quotes"), ic: "dollar", n: c.cotizadas, on: () => ir("/cuenta/cotizaciones") },
  ] }] });
  // 9w-10 · «Reparte con To'Latino»: la entrada al alta del repartidor independiente (solo con el interruptor de su ciudad encendido). Teléfono: con las demás filas de abajo; computadora: aparte.
  const filaRepartir = { ic: "bag", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: E2("Reparte con To'Latino", "Deliver with To'Latino"), s: E2("TÚ DECIDES CUÁNDO · LA PROPINA ES 100 % TUYA", "YOU CHOOSE WHEN · TIPS ARE 100% YOURS"), chev: true, on: () => ir("/repartidor") };
  const m = r.mes;
  B.push({ type: "stats", k: E2("TU APOYO AL BARRIO · ESTE MES", "YOUR LOCAL SUPPORT · THIS MONTH"),
    t: m.gasto ? E2(`Dejaste ${money(m.gasto)} en ${m.negocios} ${m.negocios === 1 ? "negocio latino" : "negocios latinos"}.`, `You spent ${money(m.gasto)} at ${m.negocios} Latino ${m.negocios === 1 ? "business" : "businesses"}.`) : m.reservas ? E2(`Este mes llevas ${m.reservas} ${m.reservas === 1 ? "reserva" : "reservas"} en tu barrio.`, `${m.reservas} ${m.reservas === 1 ? "booking" : "bookings"} in your neighborhood this month.`) : E2("Este mes todavía no pides ni reservas.", "No orders or bookings yet this month."),
    cells: [{ v: String(m.pedidos), l: E2("PEDIDOS", "ORDERS") }, { v: String(m.reservas), l: E2("RESERVAS", "BOOKINGS") }, { v: String(m.resenas), l: E2("RESEÑAS", "REVIEWS") }] });
  B.push({ type: "tel", b: [{ type: "sec", t: E2("Tu cuenta", "Your account") }, { type: "rows", rows: [
    { ic: "users", t: E2("Perfil", "Profile"), s: E2("NOMBRE, FOTO, CORREO", "NAME, PHOTO, EMAIL"), chev: true, on: () => ir("/cuenta/perfil") },
    { ic: "pin", t: E2("Direcciones", "Addresses"), s: `${dirs}${E2(" GUARDADAS", " SAVED")}`, chev: true, on: () => ir("/cuenta/direcciones") },
    { ic: "home", t: E2("Mi casa", "My home"), s: E2("EQUIPOS, GARANTÍAS Y LO QUE TOCA", "EQUIPMENT, WARRANTIES AND WHAT IS DUE"), chev: true, on: () => ir("/cuenta/casas") },
    { ic: "car", t: E2("Mis vehículos", "My vehicles"), s: E2("TUS CARROS, SU HISTORIAL Y SUS RECORDATORIOS", "YOUR CARS, THEIR HISTORY AND REMINDERS"), chev: true, on: () => ir("/cuenta/vehiculos") },
    { ic: "insurance", t: E2("Mis seguros", "My insurance"), s: E2("PARA SABER SI LO ACEPTAN Y CUÁNTO PAGAS", "TO KNOW IF IT IS TAKEN AND WHAT YOU PAY"), chev: true, on: () => ir("/cuenta/seguros") },
    ...(turnos ? [{ ic: "clock", t: E2("Mis turnos", "My turns"), s: E2("LOS QUE APARTASTE, SOLO PARA TI", "THE ONES YOU BOOKED, ONLY FOR YOU"), chev: true, on: () => ir("/cuenta/turnos") }] : []),
    { ic: "bell", t: E2("Avisos", "Notifications"), s: E2("QUÉ TE LLEGA Y CUÁNDO", "WHAT YOU GET AND WHEN"), chev: true, on: () => ir("/cuenta/avisos") },
    { ic: "shield", t: E2("Ajustes", "Settings"), s: E2("IDIOMA · MI CIUDAD · PRIVACIDAD", "LANGUAGE · MY CITY · PRIVACY"), chev: true, on: () => ir("/cuenta/ajustes") },
    { ic: "share", t: E2("Invita vecinos", "Invite neighbors"), s: E2("TU ENLACE PARA INVITAR", "YOUR INVITE LINK"), chev: true, on: () => ir("/cuenta/invitar") },
    { ic: "help", t: E2("Ayuda", "Help"), s: E2("CENTRO DE AYUDA · ES / EN", "HELP CENTER · ES / EN"), chev: true, on: () => ir("/ayuda") },
    // 7b · Ayuda y soporte (MEM 850: «N CASOS ABIERTOS»): los casos con To'Latino; el horario sale de Configuración.
    { ic: "chat", t: E2("Ayuda y soporte", "Help and support"), s: `${soporte.abiertos ? `${soporte.abiertos} ${soporte.abiertos === 1 ? E2("CASO ABIERTO", "OPEN CASE") : E2("CASOS ABIERTOS", "OPEN CASES")} · ` : ""}${soporte.compa ? E2("EL COMPA · IA AL INSTANTE · ", "EL COMPA · AI RIGHT AWAY · ") : ""}${E2("EN ESPAÑOL · ", "IN SPANISH · ")}${soporte.horario.toUpperCase()}`, chev: true, on: () => ir("/soporte") },
  ] }, { type: "rows", rows: [
    ...(negocios.some((n) => n.dueno) ? [] : [{ ic: "store", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: E2("Publica tu negocio", "List your business"), s: E2("PRO 30 DÍAS GRATIS · SIN TARJETA", "PRO FREE FOR 30 DAYS · NO CARD"), chev: true, on: () => ir("/publica") }]),
    ...(repartir ? [filaRepartir] : []),
    ...(puesto ? [{ ic: "store", t: puesto.n ? E2("Mi puesto", "My stall") : E2("Tengo un código de puesto", "I have a stall code"), s: puesto.pendientes ? E2(`${puesto.pendientes} APARTADOS POR CONTESTAR`, `${puesto.pendientes} RESERVATIONS TO ANSWER`) : E2("MERCADO DE AGRICULTORES", "FARMERS MARKET"), chev: true, on: () => ir("/puesto") }] : []),
    { ic: "close", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Cerrar sesión", "Sign out"), on: () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir }) },
  ] }] });
  if (repartir) B.push({ type: "desk", b: [{ type: "rows", rows: [filaRepartir] }] });
  if (limpio) {
    /* 31 dic (MJ) · El orden y los textos del dibujo: tú, lo que falta, lo que está pasando, los accesos, lo que te espera, tu semana, tu apoyo, tu cuenta y tu negocio.
       Los avisos de la cuenta van de primero. */
    const N = (b: string, t = "") => negs[b]?.n ?? t, menor = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
    const L: Bloque[] = [];
    if (borrar) L.push({ type: "note", tone: "danger", t: E2(`Tu cuenta se borra el ${dia(borrar)}`, `Your account is deleted on ${dia(borrar)}`), s: E2("Si cambias de idea, cancélalo antes.", "If you change your mind, cancel it before then."), a: E2("No borrar mi cuenta", "Keep my account"), onA: () => ir("/cuenta/ajustes/borrar") });
    L.push(...B.filter((b) => b.type === "note").slice(borrar ? 1 : 0, (borrar ? 1 : 0) + sanciones.length));
    L.push({ type: "hero", name: nombre, photo: c.foto ?? undefined, ini: yo.ini, city: `${city.replace(/, [A-Z]{2}$/, "")}${E2(", teléfono verificado", ", phone verified")}`, onMe: () => ir("/cuenta/perfil"),
      cells: [{ label: E2("Rango", "Rank"), value: com ? (es ? com.nombre.es : com.nombre.en) : E2("Únete", "Join"), onClick: () => ir(com ? "/comunidad/rango" : "/comunidad") },
        { label: E2("Monedas", "Coins"), value: com ? com.monedas.toLocaleString("en-US") : "0", onClick: () => ir(com ? "/comunidad/monedas" : "/comunidad") },
        { label: E2("Reseñas", "Reviews"), value: String(c.resenas), onClick: () => ir("/cuenta/resenas") }] } as Bloque);
    if (hechos < cp.length) L.push({ type: "prog", k: E2("Completa tu cuenta", "Complete your account"), t: "", items: cp.map(([label, done, href]) => ({ label, done, onClick: !done && href ? () => ir(href) : undefined })) } as Bloque);
    const luego = (x: Resumen["agenda"][number]) => x.dia > 0 || Date.parse(x.at) > ahora;
    const enCurso = r.agenda.filter((x) => x.kind === "ped" && !luego(x));
    /* El dibujo pinta UNA tarjeta del pedido y UNA del carro: el que va en camino o el que pide algo, primero; los demás salen en «Tu semana». */
    const vivos = [enCurso.find((x) => x.st === "camino") ?? enCurso[0]].filter((x) => !!x), carro = r.taller.find((x) => x.st === "est" || x.st === "xtra") ?? r.taller.find((x) => x.st === "ready") ?? r.taller[0];
    const tarjeta = (key: string, d: ReactNode, t: string, s2: string, h: string, tl = false) => <button key={key} type="button" className="cl-vivo" data-tl={tl ? "" : undefined} onClick={() => ir(h)}><span aria-hidden="true">{d}</span><span className="cl-rt"><b>{t}</b><small>{s2}</small></span><Ic n="sig" s={20} /></button>;
    if (vivos.length || carro) L.push({ type: "pieza", el: <div className="cl-vivos">
      {vivos.map((x) => tarjeta(x.href, dib?.moto, x.st === "camino" ? E2("Tu pedido va en camino", "Your order is on the way") : E2("Tu pedido está en curso", "Your order is in progress"), x.t, x.href))}
      {(carro ? [carro] : []).map((x) => tarjeta(x.num, dib?.taller, x.st === "ready" ? E2("Tu carro está listo", "Your car is ready") : x.st === "est" || x.st === "xtra" ? E2("Tu carro espera tu sí", "Your car needs your OK") : E2("Trabajando en tu carro", "Working on your car"),
        `${x.t}${x.eta && x.st !== "ready" ? `, ${E2("listo", "ready")} ${x.dia === 0 ? "" : `${elDia(diaL(x.eta, x.tz, es, ahora, true), es)} `}${E2("a las", "at")} ${horaDe(x.eta, x.tz, es)}` : ""}`, `/cita/${x.num}`, true))}</div> });
    const tile = (k: keyof NonNullable<typeof dib>, l: string, ic: string, h: string) => ({ l, ic, dib: dib?.[k], on: () => ir(h) });
    const fila = (ic: string, t: string, s2: string, h: string): Fila => ({ key: h, ic, t, lin: [s2], forma: "cir", chev: true, on: () => ir(h) });
    L.push({ type: "tiles", cols: "", tiles: [
      tile("pedidos", E2("Pedidos", "Orders"), "bag", "/cuenta/pedidos"), tile("citas", E2("Reservas", "Bookings"), "calendar", "/cuenta/citas"), tile("boletos", E2("Boletos", "Tickets"), "ticket", "/cuenta/boletos"),
      tile("guardados", E2("Guardados", "Saved"), "heart", "/cuenta/guardados"), tile("resenas", E2("Reseñas", "Reviews"), "star", "/cuenta/resenas"), tile("empleos", E2("Empleos", "Jobs"), "brief", "/cuenta/empleos"),
      tile("mensajes", E2("Mensajes", "Messages"), "chat", "/cuenta/mensajes"), tile("cotizaciones", E2("Cotizaciones", "Quotes"), "dollar", "/cuenta/cotizaciones"),
    ] });
    // «Todavía no responde» no pide nada de la persona: sigue en Reservas y en «Tu semana».
    const espera = r.pend.filter((p) => p.kind !== "esp").map((p, i): Fila => {
      const que = p.kind === "salc" ? [E2("Una reserva espera tu respuesta", "A booking is waiting for your reply"), "", E2("Ábrela en Reservas", "Open it in Bookings")] : p.kind === "salm" ? [E2("Tienes un mensaje nuevo", "You have a new message"), "", E2("Ábrelo en Mensajes", "Open it in Messages")]
        : p.kind === "msg" ? [E2("Te escribió", "Wrote to you"), p.t, p.extra ?? ""] : p.kind === "alt" && p.extra === "seg" ? [E2("No acepta tu seguro", "Does not take your insurance"), p.t, E2("Escoge qué hacer con tu cita", "Choose what to do with your visit")]
        : p.kind === "alt" ? [E2("Te proponen otra hora", "They propose another time"), p.t, diaHoraL(p.at, p.tz, es, ahora)] : p.kind === "iv" ? [E2("Te invitan a una entrevista", "You are invited to an interview"), p.t, diaHoraL(p.at, p.tz, es, ahora)]
        : [E2(`¿Cómo te fue ${elDia(diaL(p.at, p.tz, true, ahora, true).replace(/^(lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d+$/, "$1"), true)}?`, `How was it ${/^(today|yesterday)$/.test(diaL(p.at, p.tz, false, ahora, true)) ? "" : "on "}${diaL(p.at, p.tz, false, ahora, true)}?`), p.t, p.extra === "table" ? E2("Tu mesa", "Your table") : p.extra === "appointment" ? E2("Tu cita", "Your appointment") : E2("Tu pedido", "Your order")];
      return { key: `${p.kind}-${p.biz}-${i}`, forma: "cir", ...(p.biz ? { ph: negs[p.biz]?.f ?? null, ini: p.t.slice(0, 1) } : { ic: p.kind === "salm" ? "chat" : "clock" }), t: que[0]!, lin: [que[1], que[2] && que[2].length > 70 ? `${que[2].slice(0, 70).trimEnd()}…` : que[2]],
        ver: p.kind === "iv" ? E2("Confirmar", "Confirm") : p.kind === "rev" ? E2("Opinar", "Review") : E2("Ver", "View"), on: () => ir(p.href) }; });
    if (espera.length) L.push({ type: "rows", titulo: E2("Te espera", "Waiting on you"), tope: 4, rows: espera });
    const sem = r.agenda.filter((x) => !vivos.includes(x)).sort((a, b) => Math.max(a.dia, 0) - Math.max(b.dia, 0) || a.at.localeCompare(b.at)).slice(0, 6).map((x) => {
      const hora = horaDe(x.at, x.tz, es), nm = N(x.biz, x.t), tit = ((!es && x.ten) || x.t).replace(/ → /g, E2(" a ", " to "));
      const v = enCurso.includes(x) ? [E2("Tu pedido", "Your order"), nm, x.st === "camino" ? E2("En camino", "On the way") : E2("En curso", "In progress")] : x.kind === "ped" ? [x.extra ? E2("Tu pedido", "Your order") : E2("Tu encargo", "Your special order"), nm, hora]
        : x.kind === "bol" ? [tit, nm, `${x.extra} ${x.extra === 1 ? E2("boleto", "ticket") : E2("boletos", "tickets")}, ${hora}`] : x.kind === "rsvp" ? [tit, nm, `${x.extra} ${x.extra === 1 ? E2("persona", "person") : E2("personas", "people")}, ${hora}`]
        : x.kind === "evp" ? [E2("Tu evento privado", "Your private event"), nm, `${x.extra} ${E2("personas", "people")}, ${hora}`] : x.kind === "iv" ? [E2("Entrevista", "Interview"), nm, `${hora}, ${x.st === "ok" ? E2("confirmada", "confirmed") : E2("falta que confirmes", "you still need to confirm")}`]
        : [x.kind === "mesa" ? E2(`Mesa para ${x.extra}`, `Table for ${x.extra}`) : tit.startsWith(`${nm} · `) ? tit.slice(nm.length + 3) : tit === nm ? E2("Tu cita", "Your appointment") : tit, nm,
          x.st === "taller" ? E2("En el taller", "At the shop") : x.st === "listo" ? E2("Está listo", "It is ready") : x.st === "espera" ? E2("Esperan tu OK", "Waiting for your OK") : x.st === "in" ? E2("En curso", "In progress")
            : `${hora}${x.kind === "cita" && x.extra === 1 ? E2(", no acepta tu seguro", ", does not take your insurance") : x.st === "pend" ? E2(", esperando respuesta", ", waiting for a reply") : x.st === "alt" ? E2(", te proponen otra", ", they propose another") : ""}`];
      return { day: x.dia <= 0 ? E2("Hoy", "Today") : diaL(x.at, x.tz, es, ahora), today: x.dia === 0, title: v[0]!, meta: v[1]!, time: v[2]!, tag: "", tone: "", dot: "", onClick: () => ir(x.href) };
    });
    L.push({ type: "sec", t: E2("Tu semana", "Your week") }, sem.length ? { type: "agenda", items: sem } : c.ocultas || vivos.length ? { type: "note", s: c.ocultas ? E2("Lo que viene está en Reservas, Pedidos o Boletos.", "What's next is in Bookings, Orders or Tickets.") : E2("Nada más por ahora.", "Nothing else for now.") }
      : { type: "empty", ic: "calendar", t: E2("Tu semana está libre", "Your week is free"), s: "", cta: E2("Ver negocios", "See businesses"), onCta: () => ir("/negocios") });
    const pl = (n: number, a: string, b: string, a2: string, b2: string) => `${n} ${n === 1 ? E2(a, a2) : E2(b, b2)}`;
    L.push({ type: "stats", cells: [], dib: dib?.apoyo, t: m.gasto ? E2(`${money(m.gasto)} en el barrio`, `${money(m.gasto)} in the neighborhood`) : E2("Tu apoyo al barrio", "Your local support"),
      k: m.pedidos || m.reservas ? E2(`Este mes ${m.negocios ? `compraste en ${pl(m.negocios, "negocio latino", "negocios latinos", "", "")}` : "llevas"}${m.negocios ? ":" : ""} ${pl(m.pedidos, "pedido", "pedidos", "", "")} y ${pl(m.reservas, "reserva", "reservas", "", "")}.`,
        `This month${m.negocios ? ` you bought from ${pl(m.negocios, "", "", "Latino business", "Latino businesses")}:` : ":"} ${pl(m.pedidos, "", "", "order", "orders")} and ${pl(m.reservas, "", "", "booking", "bookings")}.`) : E2("Este mes todavía no pides ni reservas.", "No orders or bookings yet this month.") });
    L.push({ type: "sec", t: E2("Tu cuenta", "Your account") }, { type: "rows", dos: true, rows: [
      fila("me", E2("Perfil", "Profile"), E2("Nombre, foto y correo", "Name, photo and email"), "/cuenta/perfil"),
      fila("card", E2("Pagos", "Payments"), tarjetas === null ? E2("Tus tarjetas y movimientos", "Your cards and activity") : pl(tarjetas, "tarjeta guardada", "tarjetas guardadas", "saved card", "saved cards"), "/cuenta/pagos"),
      fila("pin", E2("Direcciones", "Addresses"), pl(dirs, "guardada", "guardadas", "saved", "saved"), "/cuenta/direcciones"),
      fila("home", E2("Mi casa", "My home"), E2("Equipos, garantías y lo que toca", "Equipment, warranties and what is due"), "/cuenta/casas"),
      fila("car", E2("Mis vehículos", "My vehicles"), E2("Historial y recordatorios", "History and reminders"), "/cuenta/vehiculos"),
      fila("insurance", E2("Mis seguros", "My insurance"), E2("Para saber si lo aceptan", "To know if they take it"), "/cuenta/seguros"),
      ...(turnos ? [fila("clock", E2("Mis turnos", "My turns"), E2("Los que apartaste, solo para ti", "The ones you booked, only for you"), "/cuenta/turnos")] : []),
      fila("smile", E2("Vecinos", "Neighbors"), E2("A quién sigues y quién te sigue", "Who you follow and who follows you"), "/cuenta/vecinos"),
      fila("bell", E2("Avisos", "Notifications"), E2("Qué te llega y cuándo", "What you get and when"), "/cuenta/avisos"),
      fila("sliders", E2("Ajustes", "Settings"), E2("Idioma, ciudad y privacidad", "Language, city and privacy"), "/cuenta/ajustes"),
      fila("share", E2("Invita vecinos", "Invite neighbors"), E2("Tu enlace para invitar", "Your invite link"), "/cuenta/invitar"),
      fila("help", E2("Ayuda", "Help"), soporte.compa ? E2("El Compa y nuestro equipo", "El Compa and our team") : E2("Nuestro equipo", "Our team"), "/ayuda"),
      ...(soporte.abiertos ? [fila("chat", E2("Tus casos con soporte", "Your support cases"), pl(soporte.abiertos, "abierto", "abiertos", "open", "open"), "/soporte")] : []),
    ] });
    const mio = negocios.some((n) => n.dueno);
    L.push({ type: "sec", t: E2("Tu negocio", "Your business") }, { type: "rows", rows: [
      ...negocios.map((n): Fila => ({ key: `neg-${n.id}`, ic: "store", forma: "cir", t: n.dueno ? E2("Abrir mi panel", "Open my dashboard") : E2("Abrir el panel", "Open the dashboard"), lin: [n.dueno ? n.name : `${n.name}, ${menor(E2("Eres del equipo", "You’re on the team"))}`], neo: true, chev: true, on: () => ir(`/panel/${n.id}`) })),
      fila("plus", mio ? E2("Publica otro negocio", "List another business") : E2("Publica tu negocio", "List your business"), E2("Pro, 30 días gratis, sin tarjeta", "Pro, free for 30 days, no card"), "/publica"),
      ...(repartir ? [fila("truck", E2("Reparte con To'Latino", "Deliver with To'Latino"), E2("Tú decides cuándo. La propina es toda tuya", "You choose when. Tips are all yours"), "/repartidor")] : []),
      ...(puesto ? [fila("ticket", puesto.n ? E2("Mi puesto", "My stall") : E2("Tengo un código de puesto", "I have a stall code"), puesto.pendientes ? E2(`${puesto.pendientes} apartados por contestar`, `${puesto.pendientes} reservations to answer`) : E2("Mercado de agricultores", "Farmers market"), "/puesto")] : []),
    ] });
    L.push({ type: "acts", btns: [[E2("Cerrar sesión", "Sign out"), "secondary", "", () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir })]] });
    return <Marco es={es} code="USR-HOME" home t={E2("Mi cuenta", "My account")} s="" blocks={L} yo={yo} ui={ui} />;
  }
  return <Marco es={es} code="USR-HOME" home t={E2("Mi cuenta", "My account")} s={`${city}${E2(" · MI CIUDAD", " · MY CITY")}`.toUpperCase()} blocks={B} yo={yo} ui={ui}
    act={{ l: E2("Mi perfil", "My profile"), ic: "users", on: () => ir("/cuenta/perfil") }}
    rcards={[{ label: "Mi cuenta · invita", k: E2("INVITA VECINOS", "INVITE NEIGHBORS"), t: E2("Tu enlace para invitar", "Your invite link"), s: E2("Comparte To’Latino con tus vecinos de " + city + ".", "Share To’Latino with your neighbors in " + city + "."), cta: E2("Invitar", "Invite"), onCta: () => ir("/cuenta/invitar") }]} />;
}
