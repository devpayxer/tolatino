"use client";
/* USR-HOME · Mi cuenta (diseño «To'Latino Mi cuenta» · homeV): avisos de la cuenta, tu tarjeta de vecino, completa tu
   cuenta, tu semana (pedidos en curso, reservaciones y entrevistas de los próximos 7 días), pendiente de ti, accesos y
   tu cuenta (teléfono), tu apoyo al barrio este mes y, en escritorio, la tarjeta de invitar. Las celdas de la tarjeta de
   vecino (prototipo homeV): RANGO · MONEDAS (5g; sin valor en dinero) · RESEÑAS (el Wallet llega con su fase); sin Comunidad todavía,
   «Únete» lleva a la bienvenida. */
import { useRouter } from "next/navigation";
import type { Resumen } from "@/lib/mi-cuenta";
import { tagMesa } from "./citas/Citas";
import { diaRel, horaDe } from "./fechas";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "./Marco";
import { tagPed } from "./pedidos/Pedidos";
import { useSalir } from "./useSalir";
import { dosIdiomas } from "@/lib/dos-idiomas";

import { usd as money } from "@/lib/dinero-comun";

export function Inicio({ es, yo, r, dirs, ciudad, nick, nombre, negocio, sanciones, borrar, com, soporte, repartir = false, puesto = null, turnos = false }: {
  puesto?: { n: number; pendientes: number } | null;
  es: boolean; yo: Yo; r: Resumen; dirs: number; ciudad: string | null; nick: string | null; nombre: string; negocio: { id: string; name: string } | null;
  sanciones: { kind: string; reason: string; hasta: string | null }[]; borrar: string | null; com: { rango: number; nombre: { es: string; en: string }; monedas: number } | null;
  soporte: { abiertos: number; horario: string; compa?: boolean }; repartir?: boolean; turnos?: boolean;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi(), ir = (h: string) => router.push(h);
  const dia = (d: string) => new Date(d).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: "America/New_York" });
  const salir = useSalir(es, ui);
  const c = r.cnt, city = ciudad ?? "Hazleton, PA";
  const B: Bloque[] = [];
  if (borrar) B.push({ type: "note", tone: "danger", ic: "warning", t: E2(`Tu cuenta se borra el ${dia(borrar)}`, `Your account will be deleted on ${dia(borrar)}`), s: E2("Si cambias de idea, cancélalo antes de esa fecha en Ajustes.", "If you change your mind, cancel before then in Settings."), a: E2("Ver", "View"), onA: () => ir("/cuenta/ajustes/borrar") });
  // 5d · Cada sanción lleva a «Avisos de moderación», donde se ve su efecto y se apela (14 días).
  for (const x of sanciones) B.push({ type: "note", tone: "danger", ic: "warning", s: x.kind === "adv" ? E2(`To’Latino te mandó una advertencia: ${x.reason}.`, `To’Latino sent you a warning: ${x.reason}.`) : E2(`No puedes publicar hasta el ${dia(x.hasta!)}: ${x.reason}.`, `You can’t post until ${dia(x.hasta!)}: ${x.reason}.`), a: E2("Ver y apelar", "View and appeal"), onA: () => ir("/cuenta/moderacion") });
  B.push({ type: "hero", name: nombre, nick: nick ?? undefined, photo: c.foto ?? undefined, ini: yo.ini, city: city.toUpperCase(), badge: yo.badge, onMe: () => ir("/cuenta/perfil"),
    cells: [{ label: E2("RANGO", "RANK"), value: com ? `${com.rango} · ${es ? com.nombre.es : com.nombre.en}` : E2("Únete", "Join"), color: "var(--tl-white)", onClick: () => ir(com ? "/comunidad/rango" : "/comunidad") },
      { label: E2("MONEDAS", "COINS"), value: com ? com.monedas.toLocaleString("en-US") : "0", color: "var(--tl-pro)", onClick: () => ir(com ? "/comunidad/monedas" : "/comunidad") },
      { label: E2("RESEÑAS", "REVIEWS"), value: String(c.resenas), color: "var(--tl-signal)", onClick: () => ir("/cuenta/resenas") }] });
  // 27 dic · Quien tiene negocio lo ve de primero, en teléfono y computadora (antes, la última fila y solo en el teléfono).
  if (negocio) B.push({ type: "rows", rows: [{ ic: "store", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: negocio.name, s: E2("TU NEGOCIO · ABRIR MI PANEL", "YOUR BUSINESS · OPEN MY DASHBOARD"), chev: true, on: () => ir(`/panel/${negocio.id}/hoy`) }] });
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
    ...(negocio ? [] : [{ ic: "store", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: E2("Publica tu negocio", "List your business"), s: E2("PRO 30 DÍAS GRATIS · SIN TARJETA", "PRO FREE FOR 30 DAYS · NO CARD"), chev: true, on: () => ir("/publica") }]),
    ...(repartir ? [filaRepartir] : []),
    ...(puesto ? [{ ic: "store", t: puesto.n ? E2("Mi puesto", "My stall") : E2("Tengo un código de puesto", "I have a stall code"), s: puesto.pendientes ? E2(`${puesto.pendientes} APARTADOS POR CONTESTAR`, `${puesto.pendientes} RESERVATIONS TO ANSWER`) : E2("MERCADO DE AGRICULTORES", "FARMERS MARKET"), chev: true, on: () => ir("/puesto") }] : []),
    { ic: "close", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)", t: E2("Cerrar sesión", "Sign out"), on: () => ui.setHoja({ title: E2("¿Cerrar sesión?", "Sign out?"), sub: E2("Para volver a entrar te pedimos tu teléfono.", "To sign back in we ask for your phone."), yes: E2("Cerrar sesión", "Sign out"), onYes: salir }) },
  ] }] });
  if (repartir) B.push({ type: "desk", b: [{ type: "rows", rows: [filaRepartir] }] });
  return <Marco es={es} code="USR-HOME" home t={E2("Mi cuenta", "My account")} s={`${city}${E2(" · MI CIUDAD", " · MY CITY")}`.toUpperCase()} blocks={B} yo={yo} ui={ui}
    act={{ l: E2("Mi perfil", "My profile"), ic: "users", on: () => ir("/cuenta/perfil") }}
    rcards={[{ label: "Mi cuenta · invita", k: E2("INVITA VECINOS", "INVITE NEIGHBORS"), t: E2("Tu enlace para invitar", "Your invite link"), s: E2("Comparte To’Latino con tus vecinos de " + city + ".", "Share To’Latino with your neighbors in " + city + "."), cta: E2("Invitar", "Invite"), onCta: () => ir("/cuenta/invitar") }]} />;
}
