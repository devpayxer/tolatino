"use client";
/* Pedidos en el panel (Panel v2 · reqRow, Hoy, detBlocks de un pedido, Clientes y Lo que vendes › Pedidos en línea).
   Todo lo decide el servidor (lib/pedidos.ts); aquí solo se arma con los bloques del sistema. */
import { direccionDe } from "@/app/_buscar/ir";
import { nombreVisible } from "@/lib/textos-cuenta";
import { alcoholPedido } from "./AlcoholPanel";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { AjustesPed, DetallePed, Fila as FilaPed, FilaHoy, FiltroPed, pedidosHoy, pedidosLista, TabHoy } from "@/lib/pedidos";
import { menuAjustes } from "./acciones-menu";
import { horaLocal } from "./Menu";
import type { Ayuda } from "@/lib/ayuda";
import { repAsignar, repOfertaCancelar, repOfrecer, repRecogido } from "./acciones-repartidores";
import { cobroDelPedido, cobrosPorDecidir } from "./CobroTardePanel";
import { paseBloques } from "./PasePanel";
import { rutaBloque, type RutaUi } from "./RutaPanel";
import { driveCancelar } from "./acciones-drive";
import type { DriveVista } from "@/lib/drive-panel";
import { ayudaReponer, ayudaResponder, encargoNoEntregado, pedidoCancelar, pedidoEnPersona, pedidoNoEntregado, pedidoDevolver, pedidoAjuste, pedidoPaso, pedidoPedirResena, pedidoSeguimiento, pedidosAjustes, pedidosModulo, pedidosTarjeta } from "./acciones-pedidos";
import { nombreUnidad } from "@/lib/unidad-venta";
import { despuesBloques } from "./FogonVenta";
import type { Ctx, Editor } from "./Panel";
import { ctaPro, siVendePro } from "./pro-cta";
import { tieneCobros } from "./cobros-permiso";
import { grandeNota, minutosBloques } from "./Cocina";
import { clientesTabs, escribirle, hoyMesas } from "./Reservas";
import { filaHoyBloques } from "./FilaHoy";
import { hoyCitas } from "./Citas";
import { conRed } from "@/lib/con-red";
import { abrirLlave, type Llave } from "@/lib/llave-pantalla"; // Seguridad · S-65
import { filaFogonHoy } from "./Fogon";
import { filaPastelesHoy } from "./Pasteles";
import { filaSemanaHoy } from "./Semana";
import { filaAjusteOtroDia, filaOtroDia } from "./Apertura";
import { deClaseT, e2De, esPedido } from "@/lib/encargos-comun";
import { marcadoDe } from "@/lib/pedido-minutos-comun";
import { avisoAceptado, avisoSinPersonal, filaEncargos, fotosPersonal, textosPersonal } from "./Encargos";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { fechaEn } from "@/lib/zona";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CX_ROJO_PCT, type AvisoCx } from "@/lib/cancelaciones-umbral";

export type PedPanel = {
  vivos?: Array<import("@/lib/cerrar-hoy").VivoHoy>; // C-4a · cerró por hoy: los de hoy que siguen vivos
  hoy?: Awaited<ReturnType<typeof pedidosHoy>>; lista?: Awaited<ReturnType<typeof pedidosLista>>; f?: FiltroPed; q?: string;
  det?: DetallePed | null; aj?: AjustesPed;
  queda?: import("@/lib/pedidos").QuedaPed | null; // 28 dic (LU) · la cuenta de lo que le queda al negocio (panel nuevo; solo quien lleva Cobros)
  drv?: import("@/lib/drive-panel").DriveAjustes | null; // 9dd-6 · DoorDash de respaldo en Entrega (null = «reparto.drive» apagado en la ciudad)
  // Ayuda con el pedido: la solicitud del pedido abierto y las que esperan respuesta (Hoy).
  ayuda?: Ayuda | null; ayudas?: (Ayuda & { num: string; quien: string })[];
  alergia?: AlergiaVista | null; // C-6 · la petición de alergia del pedido abierto (solo quien atiende pedidos; null = no trae)
  pausa?: string | null; puedePausa?: boolean; // Hoy: hasta cuándo están en pausa, y si quien mira puede reanudar
  cx?: AvisoCx | null; // BZ · aviso de la tasa de cancelaciones (Hoy): null o ausente = no toca avisar
};
type Sec = { blocks: (Bloque | null)[]; ed: Editor | null; tail?: (Bloque | null)[] };
import { centavosDe, leerDinero, malEscrito, tecleo, usd as money, cajaDinero } from "@/lib/dinero-comun";
import { esNoEntrega } from "@/lib/encargo-no-entregado-comun";
import { tardeBloques } from "./PedidoTarde";
import { alergiaBloques, alergiaLinea, type AlergiaVista } from "./AlergiaPanel";
import { avisoTarde, noEntregaBloques } from "./NoEntrega";
import { dineroAlNegocio, notaAlSoltar, textoPanelCancelar, type DevCancelar, type DevCuenta } from "@/lib/devolucion-cancelar";
import { MOTIVOS_CX_NEG, MOTIVO_CX_NEG_L, OTRO_MAX, OTRO_MIN, motivoAlNegocio, motivoCxNegTexto, SIN_PAGO, type MotivoCxNeg } from "@/lib/pedido-cancelar-comun";
import { verBloque } from "./ver-bloque";
const PAGO_L = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { held: E2("retenido", "held"), captured: E2("cobrado", "charged"), released: E2("liberado", "released"), refunded: E2("devuelto", "refunded"), partially_refunded: E2("devuelto en parte", "partly refunded"), failed: E2("no se pudo cobrar", "could not be charged") }; };
const TG = (E2: Ctx["E2"]): Record<string, [string, string] | undefined> => ({
  ok: [E2("ACEPTADO", "ACCEPTED"), "signal"], ready: [E2("LISTO PARA RECOGER", "READY"), "signal"], out: [E2("EN CAMINO", "ON THE WAY"), "action"], done: [E2("LISTO", "DONE"), "neutral"],
  no: [E2("NO SE PUDO", "DECLINED"), "danger"], exp: [E2("SIN RESPUESTA", "NO REPLY"), "danger"], cx: [E2("CANCELADO", "CANCELLED"), "neutral"],
});

/* Panel nuevo · los minutos marcados en el pedido abierto. Desde Inicio, desde el panel de hoy o con «la hora de siempre», nada: el servidor usa la que ya calculó. */
const minElegido = (c: Ctx, numero: string): number | undefined => {
  const x = c.lim && c.ruta.det === `ped:${numero}` && c.ped?.det?.numero === numero ? c.ped.det.enCuanto : null;
  return x ? ((c.ui[`min:${numero}`] as number | undefined) ?? marcadoDe(x)) || undefined : undefined;
};

/* Responder o mover un pedido; el aviso dice lo que ve el cliente. */
export function paso(c: Ctx, x: Pick<FilaPed, "numero" | "who" | "modo" | "amt" | "encargo">, p: "aceptar" | "rechazar" | "listo" | "encamino" | "entregado", peticion = false, porQue?: { m: string; t: string }) {
  const { E2, es } = c, n = nombreVisible(x.who, es).split(" ")[0];
  const t = { aceptar: E2(`${n} ya lo ve en su pedido.`, `${n} now sees it in their order.`), rechazar: E2(`${n} ya ve que no se pudo.`, `${n} now sees it could not be done.`),
    listo: x.modo === "Delivery" && !x.encargo ? E2("Anotado: la comida está lista y espera al Dasher.", "Noted: the food is ready and waiting for the Dasher.") : x.encargo?.entrega ? deClaseT(E2(`${n} ya ve que su encargo está listo.`, `${n} now sees their special order is ready.`), x.encargo.clase) : E2(`${n} ya ve que está listo para recoger.`, `${n} now sees it is ready for pickup.`), encamino: E2(`${n} ya ve que va en camino.`, `${n} now sees it is on the way.`),
    entregado: E2("Anotado · Entregado.", "Noted · Delivered.") }[p];
  // 9v (sexta tanda) · «Rechazar» con la retención que la pasarela no soltó todavía: se dice, nunca como si se hubiera soltado.
  // 26 nov (LAUNCH (2)) · Y la que Stripe ya había cobrado: r.soltada, con la nota del aviso (devolucion-cancelar › notaAlSoltar).
  c.run(() => pedidoPaso(c.d.id, x.numero, p, peticion, porQue, undefined, p === "aceptar" && !peticion ? minElegido(c, x.numero) : undefined), p === "rechazar" ? (r) => (r?.soltada ? notaAlSoltar(r.soltada, "negocio", E2, { es: `${n} ya ve que no se pudo.`, en: `${n} now sees it could not be done.` }) : t)
    : p === "aceptar" && x.encargo ? (r) => avisoAceptado(c, r?.cobro, money(x.amt), es ? x.encargo!.dia.es : x.encargo!.dia.en, x.encargo!.clase) : t);
}

/* C-7c · Un pastel a la medida ya pagado se entrega con el código de quien lo pidió (o, desde su hora, con su identificación): los mismos campos que un apartado pagado. */
function entregarMedida(c: Ctx, x: FilaPed, R: { agotado: boolean; quedan: number; idYa: boolean }): Bloque[] {
  const { E2 } = c, key = `medC:${x.numero}`, val = (c.ui[key] as string | undefined) ?? "";
  const dar = (a: { codigo?: string; identificacion?: boolean }) => void c.run(() => pedidoPaso(c.d.id, x.numero, "entregado", false, null, a), E2("Listo: entrégaselo.", "Done: hand it over."), () => c.setUi({ [key]: "" }));
  return [...(R.agotado ? [{ type: "note", tone: "warn", icon: "warning", t: E2("El código ya no sirve. Entrégalo solo con su identificación.", "The code no longer works. Hand it over only with their ID.") } as Bloque]
    : [{ type: "field", k: E2("CÓDIGO DE RECOGIDA (4 CIFRAS)", "PICKUP CODE (4 DIGITS)"), val, ph: "0000", im: "numeric", max: 4, onChange: (v: string) => c.setUi({ [key]: v.replace(/\D/g, "").slice(0, 4) }), help: E2(`Pídeselo: lo ve en su pedido. Intentos que quedan: ${R.quedan}.`, `Ask for it: they see it in their order. Tries left: ${R.quedan}.`) } as Bloque,
      { type: "acts", items: [{ l: E2("Entregado", "Delivered"), v: "primary", icon: "check", off: c.pending || val.length !== 4, onClick: () => dar({ codigo: val }) }] } as Bloque]),
    ...(R.idYa ? [{ type: "acts", items: [{ l: E2("No tiene el código: revisé su identificación", "No code: I checked their ID"), v: "secondary", icon: "shield", off: c.pending, onClick: () => dar({ identificacion: true }) }] } as Bloque] : [])];
}

/* 24 dic · Rechazar se confirma en el pedido: dice qué pasa con el dinero y con el cliente, y se puede volver. dueno-7 · Con el motivo, que el cliente lee: la misma lista que al
   cancelar uno aceptado (DoorDash Merchant y Uber Eats Manager lo piden al rechazar). Lo de la entrega sale solo en un delivery. */
function rechazarBloques(c: Ctx, x: FilaPed & { pago?: { estado: string } | null }): Bloque[] {
  const { E2, es } = c, k = `noPed:${x.numero}`, km = `noPedM:${x.numero}`, tarjeta = x.pago?.estado === "held" && tieneCobros(c), h = (c.ui[km] ?? { m: null, t: "" }) as { m: MotivoCxNeg | null; t: string };
  const cerrar = () => c.setUi({ [k]: null, [km]: null }), tOk = h.m !== "otro" || (h.t.trim().length >= OTRO_MIN && h.t.trim().length <= OTRO_MAX);
  const L: Bloque[] = [{ type: "chips", ancla: k, k: E2("¿POR QUÉ NO PUEDES? · LO VE EL CLIENTE", "WHY CAN’T YOU? · THE CLIENT SEES IT"), items: MOTIVOS_CX_NEG.filter((m) => x.modo === "Delivery" || (m !== "sin_reparto" && m !== "fuera_zona"))
      .map((m) => ({ l: es ? MOTIVO_CX_NEG_L[m].es : MOTIVO_CX_NEG_L[m].en, v: h.m === m ? "selected" : "filter", onClick: () => c.setUi({ [km]: { ...h, m } }) })) },
    ...(h.m === "otro" ? [{ type: "field", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: h.t, max: OTRO_MAX, count: `${h.t.length}/${OTRO_MAX}`, ph: E2("Ej.: se fue la luz en la cocina", "E.g. the kitchen lost power"), onChange: (v: string) => c.setUi({ [km]: { ...h, t: v.slice(0, OTRO_MAX) } }) } as Bloque] : []),
    { type: "note", tone: "danger", icon: "warning", t: `${E2("Al rechazar, el cliente lee el motivo y no se puede deshacer.", "When you decline, the client reads the reason and it cannot be undone.")}${tarjeta ? E2(` Se sueltan los ${money(x.amt)} retenidos en su tarjeta: no se le cobra, y su banco puede tardar unos días en mostrarlo.`, ` The ${money(x.amt)} held on their card is released: they are not charged, and their bank may take a few days to show it.`) : ""}` },
    { type: "acts", lim: "pieF", pt: "4px", items: [{ l: E2("Rechazar pedido", "Decline order"), v: "primary", icon: "close", off: c.pending || !h.m || !tOk, onClick: () => { cerrar(); paso(c, x, "rechazar", false, { m: h.m ?? "", t: h.t }); } },
      { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: cerrar }] }];
  return L.map((b) => ({ ...b, lim: b.lim ?? "form" }));
}

/* Fila de un pedido (reqRow): pendiente con Aceptar / Rechazar; los demás con su etiqueta. Abre el detalle. */
export function reqRow(c: Ctx, x: FilaPed, conActs = true): Fila {
  const { E2, es } = c, tg = x.modo === "Delivery" && x.st === "ready" ? ([E2("LISTO PARA LLEVAR", "READY TO GO"), "signal"] as [string, string]) : TG(E2)[x.st];
  return {
    icon: x.encargo ? "calendar" : x.modo === "Delivery" ? "truck" : "bag", t: x.encargo ? `${esPedido(x.encargo.clase) ? E2("Pedido", "Order") : E2("Encargo", "Special order")} #${x.numero}${x.encargo.entrega ? ` · ${E2("Entrega", "Delivery")}` : ""}` : `${E2("Pedido", "Order")} #${x.numero} · ${x.modo === "Delivery" ? "Delivery" : E2("Recoger", "Pickup")}`, s: `${nombreVisible(x.who, es)} · ${es ? x.s.es : x.s.en}${x.trae?.platos.es ? ` · ${es ? x.trae.platos.es : x.trae.platos.en}` : ""}`, r: money(x.amt), key: `ped:${x.numero}`,
    ...(x.trae?.alergia ? { m: x.trae.alergia === "negocio" ? E2("PETICIÓN DE ALERGIA · ÁBRELO PARA CONTESTAR", "ALLERGY REQUEST · OPEN IT TO ANSWER") : E2("PROPUSISTE UN CAMBIO · ESPERA AL CLIENTE", "YOU SUGGESTED A CHANGE · WAITING ON THE CLIENT"), mFg: x.trae.alergia === "negocio" ? "var(--tl-danger)" : "var(--tl-pro-ink)" } : x.trae?.peticion || x.trae?.notaTxt ? { m: [x.trae.peticion && alergiaLinea(c, x.trae.peticion), x.trae.notaTxt && `${E2("NOTA DEL CLIENTE", "CLIENT’S NOTE")}: ${es ? x.trae.notaTxt.es : x.trae.notaTxt.en}`].filter(Boolean).join(" · "), mFg: "var(--tl-danger)" } : x.trae?.nota && x.st === "pend" ? { m: E2("TRAE UNA NOTA · ÁBRELO PARA LEERLA", "HAS A NOTE · OPEN IT TO READ"), mFg: "var(--tl-pro-ink)" } : {}),
    tag: x.vaTarde ? E2("VA TARDE", "RUNNING LATE") : x.grande ? E2("PEDIDO GRANDE", "LARGE ORDER") : x.viaDrive ? "DOORDASH" : tg ? tg[0] : null, tone: x.vaTarde ? "danger" : x.grande ? "action" : x.viaDrive ? "signal" : tg ? tg[1] : "neutral", chev: !conActs || !!x.encargo || !!x.trae?.alergia, onClick: () => c.det(`ped:${x.numero}`),
    // P-2 · Aceptar un encargo cobra todo: se hace en su detalle, que lo dice.
    // C-6 · Con petición de alergia se contesta en el detalle, con la alergia delante.
    acts: conActs && x.st === "pend" && !x.encargo && !x.trae?.alergia ? [{ l: E2("Aceptar", "Accept"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "aceptar") },
      // 24 dic · «Rechazar» no va a un toque pegado a «Aceptar»: abre el pedido y ahí se confirma.
      { l: c.lim ? E2("No puedo", "I can’t") : E2("Rechazar", "Decline"), v: "secondary", icon: null, off: c.pending, onClick: () => { c.setUi({ [`noPed:${x.numero}`]: true }); c.det(`ped:${x.numero}`); verBloque(`noPed:${x.numero}`); } }] : undefined,
    bd: x.st === "pend" ? "1.5px solid var(--tl-ink)" : undefined,
  };
}

/* Hoy: cifras, los que esperan respuesta y la agenda de hoy. */
export function hoyPedidos(c: Ctx): (Bloque | null)[] {
  // Pedidos y reservaciones de mesa juntos: lo que espera respuesta primero (Panel v2 · DASH-HOY).
  // Los pedidos de Comida van en su tablero (hoyTablero: pestañas, búsqueda y filtros); aquí queda lo que espera y la agenda de mesas y citas.
  const { E2, d } = c, H = c.ped?.hoy, M = hoyMesas(c), CI = hoyCitas(c), pend = [...M.pend, ...CI.pend], agenda = [...M.agenda, ...CI.agenda], nAgenda = (H?.nAgenda ?? 0) + agenda.length;
  const cols2 = c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)";
  // Lo que espera respuesta en los bloques propios de cada categoría (fiestas, viajes, mercado) también cuenta aquí:
  // la cifra de arriba es TODO lo que espera al negocio, y «Nada pendiente» solo sale si de verdad no hay nada.
  const otros = (c.fies?.hoy ?? []).filter((x) => x.st === "pending").length + (c.evp?.hoy ?? []).filter((x) => x.st === "pending" || x.detail === "counter" || x.detail === "change_req").length + (c.via?.hoy?.esperan ?? []).filter((x) => x.st === "pending" && x.detalle !== "precio").length + (c.mped?.hoy ?? []).filter((x) => x.st === "pending").length + (c.noc?.hoy?.esperan ?? []).filter((x) => x.st === "pending").length
    + (c.vis?.panel?.esperan ?? []).filter((x) => x.estado === "pending").length // 4ie: visitas y pruebas de manejo
    + (c.ped?.ayudas ?? []).length // un «No me llegó» sin contestar también espera (abajo, en «Ayuda con pedidos»)
    + (c.ins?.panel?.esperan ?? []).filter((x) => x.estado === "pending").length + (c.ins?.panel?.bajas ?? []).length // CAT-15: inscripciones, fechas de iglesia y bajas pedidas
    + (c.citas?.apartados ?? []).filter((x) => x.st === "pending" && !x.encargo).length; // TIE-0 · apartados por confirmar (los encargos ya van en c.enc.pend)
  const nDia = pend.length + (H?.nPend ?? 0) + otros, nMay = (c.mped?.may?.hoy ?? []).filter((x) => x.estado === "espera").length, nPst = c.mped?.pst ?? 0,
    nCoc = cocinaEspera(c), // PAS-1 · un pastel sin precio y una alergia sin contestar también esperan
    nPend = nDia + (c.enc?.pend ?? 0) + (c.enc?.ape?.pend ?? 0) + nMay + nPst + nCoc; // P-2 y P-3 · los encargos, lo pedido al por mayor y los apartados de puesto por contestar también esperan; su plazo es otro (horas)
  const out: (Bloque | null)[] = [{ type: "kpis", lim: "cif", cols: c.desk ? "repeat(4,minmax(0,1fr))" : undefined, items: [
    { k: E2("ESPERAN TU RESPUESTA", "AWAITING YOU"), v: String(nPend), bg: nPend ? "var(--tl-ink)" : undefined, fg: nPend ? "var(--tl-white)" : undefined, bd: nPend ? "none" : undefined, sFg: "rgba(255,255,255,.65)", s: nPend ? E2("responde antes de que venza", "reply before it expires") : undefined },
    { k: E2("HOY EN TU AGENDA", "ON TODAY’S AGENDA"), v: String(nAgenda) },
    c.vendido === null ? { k: E2("VENDIDO HOY", "SOLD TODAY"), v: "—", s: E2("Lo ve quien lleva los cobros", "Whoever handles payouts can see it") } : { k: E2("VENDIDO HOY", "SOLD TODAY"), v: `$${((c.vendido ?? 0) / 100).toFixed(0)}` },
    { k: E2("VISTAS HOY", "VIEWS TODAY"), v: String(d.kpis.viewsToday) },
  ] }];
  out.push(...cobrosPorDecidir(c)); // REP-1 · cobros en efectivo que subieron tarde
  // Con los pedidos en pausa, Hoy lo dice y deja reanudar (antes solo se veía dentro de Menú).
  if (c.ped?.pausa) out.push({ type: "note", tone: "ink", icon: "clock", t: E2(`Pedidos en línea en pausa hasta ${horaLocal(c, c.ped.pausa)}.`, `Online orders paused until ${horaLocal(c, c.ped.pausa)}.`),
    ...(c.ped.puedePausa ? { cta: E2("Reanudar", "Resume"), onCta: () => { c.run(() => menuAjustes(d.id, { pause: null }), E2("Recibes pedidos otra vez.", "Taking orders again.")); } } : {}) });
  // DO-1 (GL-1) · Un consultorio no tiene tope de citas: solo se cuenta lo que vende (si recibe pedidos).
  if (!d.pro && d.citasSinTope) { if (!d.sinTope) out.push({ type: "note", lim: "abajo", tone: d.usadosMes >= d.tope ? "warn" : "info", icon: "star", t: E2(`Free: ${Math.min(d.usadosMes, d.tope)} de ${d.tope} pedidos en línea este mes. Tus citas no tienen límite.`, `Free: ${Math.min(d.usadosMes, d.tope)} of ${d.tope} online orders this month. Your visits have no limit.`) }); }
  else if (!d.pro) out.push({ type: "note", lim: "abajo", tone: "warn", icon: "star", t: d.usadosMes >= d.tope
    ? siVendePro(c, E2(`Free: llegaste a ${d.tope} de ${d.tope} pedidos o citas en línea este mes. Hasta el día 1, los vecinos te llaman o te escriben. Con Pro no hay límite.`, `Free: you reached ${d.tope} of ${d.tope} online orders or bookings this month. Until the 1st, neighbors call or message you. Pro has no limit.`), E2(`Free: llegaste a ${d.tope} de ${d.tope} pedidos o citas en línea este mes. Hasta el día 1, los vecinos te llaman o te escriben.`, `Free: you reached ${d.tope} of ${d.tope} online orders or bookings this month. Until the 1st, neighbors call or message you.`))
    : E2(`Free: ${d.usadosMes} de ${d.tope} pedidos o citas en línea este mes. Al llegar a ${d.tope}, te contactan por teléfono.`, `Free: ${d.usadosMes} of ${d.tope} online orders or bookings this month. After ${d.tope}, clients call you.`) });
  // BZ · Aviso (no pausa nada): cancelaste varios pedidos ya aceptados y la tasa de 30 días pasó del umbral. Lo decide el servidor (cancelaciones-aviso).
  if (c.ped?.cx) { const x = c.ped.cx, t = String(x.tasa).replace(/\.0$/, "");
    out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Cancelaste ${x.cancelados} de ${x.aceptados} pedidos aceptados en los últimos 30 días (${t} %). To’Latino lo revisa cuando pasa del ${CX_ROJO_PCT} %: cancela solo si no queda otra.`,
      `You cancelled ${x.cancelados} of ${x.aceptados} accepted orders in the last 30 days (${t} %). To’Latino reviews it when it goes over ${CX_ROJO_PCT} %: cancel only if there is no other way.`),
      cta: E2("Cómo funciona", "How it works"), onCta: () => window.open("/ayuda/panel-cancelar-pedido-aceptado", "_blank", "noopener") }); }
  out.push(filaOtroDia(c));
  out.push(filaEncargos(c, "hoy")); // P-2 · los encargos se cuentan aparte de los del día
  out.push(filaFogonHoy(c), filaPastelesHoy(c), filaSemanaHoy(c));
  if (nPst) out.push({ type: "rows", k: E2("PUESTOS DEL MERCADO", "MARKET STALLS"), items: [{ icon: "store", t: E2("Apartados en tus puestos", "Reservations at your stalls"), s: E2(`${nPst} ${nPst === 1 ? "espera" : "esperan"} tu respuesta`, `${nPst} waiting for your reply`), tag: E2("POR RESPONDER", "TO ANSWER"), tone: "action", chev: true, bd: "1.5px solid var(--tl-ink)", onClick: () => c.nav(`/panel/${d.id}/hoy/puestos`) }] });
  if (pend.length || (!otros && !H?.nPend && !c.enc?.pend && !c.enc?.ape?.pend && !nMay && !nPst && !nCoc)) out.push({ type: "rows", lim: "espera", k: E2("ESPERAN TU RESPUESTA", "AWAITING YOUR REPLY"), cols: cols2, items: pend });
  if (!nPend) out.push({ type: "empty", lim: "nada", icon: "check", t: E2("Nada pendiente", "Nothing pending"), s: E2("Te avisamos al instante cuando llegue algo.", "We alert you the moment something arrives.") });
  if (H && !c.lim) out.push(...hoyTablero(c)); // en el panel nuevo, Pedidos es su propia pantalla
  out.push(...filaHoyBloques(c).map((b) => b && { ...b, lim: "mesas" })); // C-11a · quien quiere mesa ahora
  if (agenda.length) out.push({ type: "rows", lim: "agenda", k: E2("HOY EN TU AGENDA", "TODAY’S AGENDA"), link: E2("Ver Clientes", "See Clients"), onLink: () => c.go("cli"), cols: cols2, items: agenda });
  return out;
}

/* Hoy › Pedidos (tablero): buscador, pestañas por estado con su número, filtros y «Ver más». Todo lo decide el servidor (pedidosHoy); el estado vive en la
   dirección (h, q, m, l, p, antes), así el refresco en vivo no lo pierde. En el teléfono los filtros van detrás del botón «Filtros». */
let hoyT: number | undefined; // la espera corta del buscador de Hoy (solo se toca en un evento, nunca al pintar en el servidor)
const LLEVA = (E2: Ctx["E2"]): Record<string, string> => ({ equipo: E2("Mi equipo", "My team"), doordash: "DoorDash", ext: E2("App externa", "External app") });
const cocinaEspera = (c: Ctx) => (c.med?.panel.esperan.length ?? 0) + (c.sem?.panel.alergias.length ?? 0);
/* 28 dic (LU) · Panel nuevo › Pedidos: ¿espera algo que no está en la lista? Un encargo, algo para otro día, un «No me llegó», un puesto, lo pedido al por mayor, un pastel sin precio, una alergia o «¿Ya llegaste?» del camión. Con eso la pantalla nunca dice «No hay nada pendiente». */
export const pedidosEsperan = (c: Ctx) => (c.ped?.hoy?.nPend ?? 0) + (c.ped?.ayudas ?? []).length + (c.enc?.pend ?? 0) + (c.enc?.ape?.pend ?? 0) + (c.mped?.may?.hoy ?? []).filter((x) => x.estado === "espera").length + (c.mped?.pst ?? 0) + cocinaEspera(c) + (c.cam?.panel.paradas[0]?.pregunta ? 1 : 0);
export function hoyTablero(c: Ctx): (Bloque | null)[] {
  const { E2, es } = c, H = c.ped?.hoy;
  if (!H) return [];
  const cols2 = c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)";
  const q = (c.ui.hoyQ as string | undefined) ?? H.q;
  const ir = async (p: Partial<{ h: string | null; q: string; m: string | null; l: string | null; p: boolean; antes: string | null }>) => {
    const v = { h: H.h as string | null, q: H.q, m: H.modo, l: H.quien, p: H.prog, antes: null as string | null, ...p };
    const s = new URLSearchParams();
    if (c.ruta.det) s.set("det", c.ruta.det);
    if (v.h) s.set("h", v.h);
    if (v.q.trim()) s.set("q", v.q.trim());
    if (v.m) s.set("m", v.m);
    if (v.l) s.set("l", v.l);
    if (v.p) s.set("p", "1");
    if (v.antes) s.set("antes", v.antes);
    const h = await direccionDe(`/panel/${c.d.id}/hoy${c.lim ? "/pedidos" : ""}`, s, "q", (m) => c.toast(E2(m.es, m.en))); if (h) c.nav(h);
  };
  const activos = (H.modo ? 1 : 0) + (H.quien ? 1 : 0) + (H.prog ? 1 : 0);
  const abierto = c.desk || !!c.ui.hoyFil;
  const out: (Bloque | null)[] = [{ type: "group", k: E2("PEDIDOS", "ORDERS") }];
  // «Por aceptar» nunca queda escondido: si la pestaña, la búsqueda o los filtros dejan fuera pedidos que esperan respuesta (p. ej. llega uno nuevo
  // mientras miras «En cocina» o buscas a otra persona), un aviso arriba lo dice con su número y lleva a «Por aceptar» limpio.
  const fuera = H.nPend - (H.h === "pend" ? H.cuentas.pend : 0);
  if (fuera > 0) out.push({ type: "note", tone: "warn", icon: "bell",
    t: H.h === "pend" ? E2(`${fuera} ${fuera === 1 ? "pedido más espera" : "pedidos más esperan"} tu respuesta fuera de esta búsqueda.`, `${fuera} more ${fuera === 1 ? "order is" : "orders are"} waiting for you outside this search.`)
      : E2(`${fuera} ${fuera === 1 ? "pedido espera" : "pedidos esperan"} tu respuesta.`, `${fuera} ${fuera === 1 ? "order is" : "orders are"} waiting for your reply.`),
    cta: E2("Ver", "See"), onCta: () => { c.setUi({ hoyQ: "" }); clearTimeout(hoyT); ir({ h: "pend", q: "", m: null, l: null, p: false }); } });
  out.push({ type: "search", val: q, ph: c.desk ? E2("Buscar por nombre o número de pedido", "Search by name or order number") : E2("Nombre o número de pedido", "Name or order number"),
    onChange: (v) => { c.setUi({ hoyQ: v.slice(0, 40) }); clearTimeout(hoyT); hoyT = window.setTimeout(() => ir({ h: null, q: v.slice(0, 40) }), 400); },
    onClear: () => { c.setUi({ hoyQ: "" }); clearTimeout(hoyT); ir({ h: null, q: "" }); },
    ...(c.desk ? {} : { link: activos ? `${E2("Filtros", "Filters")} · ${activos}` : E2("Filtros", "Filters"), linkOn: !!c.ui.hoyFil || activos > 0, onLink: () => c.setUi({ hoyFil: !c.ui.hoyFil }) }) });
  const T: [TabHoy, string][] = [["pend", E2("Por aceptar", "To accept")], ["cocina", E2("En cocina", "Cooking")], ["listos", E2("Listos", "Ready")], ["camino", E2("En camino", "On the way")], ["hechos", E2("Hechos hoy", "Done today")]];
  if (H.q) T.unshift(["todos", E2("Todos", "All")]);
  out.push({ type: "tabs", items: T.map(([k, l]) => ({ l, n: String(H.cuentas[k]), on: H.h === k, onClick: () => ir({ h: k }) })) });
  if (abierto) {
    const CH = (l: string, on: boolean, p: Parameters<typeof ir>[0]) => ({ l, v: on ? "selected" : "filter", onClick: () => ir(p) });
    out.push({ type: "chips", items: [
      CH("Delivery", H.modo === "delivery", { m: H.modo === "delivery" ? null : "delivery" }),
      CH(E2("Recoger", "Pickup"), H.modo === "pickup", { m: H.modo === "pickup" ? null : "pickup" }),
      ...(["equipo", ...(H.drive ? ["doordash"] : []), "ext"] as const).map((k) => CH(`${E2("Lo lleva: ", "Carried by: ")}${LLEVA(E2)[k]}`, H.quien === k, { l: H.quien === k ? null : k })),
      CH(E2("Programados", "Scheduled"), H.prog, { p: !H.prog }),
    ] });
  }
  const fila = (x: FilaHoy): Fila => {
    const r = reqRow(c, x), lleva = x.lleva ? ` · ${E2("Lo lleva ", "Carried by ")}${LLEVA(E2)[x.lleva]}` : "";
    const n = nombreVisible(x.who, es); return { ...r, s: `${n}${lleva}${String(r.s ?? "").slice(n.length)}` }; // quién lo lleva va junto al nombre; lo demás de la fila (los platos) se queda
  };
  if (H.filas.length) out.push({ type: "rows", cols: cols2, items: H.filas.map(fila) });
  else out.push({ type: "empty", icon: "bag", t: H.q ? E2("Ningún pedido con ese nombre o número", "No order with that name or number") : E2("Nada aquí", "Nothing here"),
    s: H.q ? E2("Busca en los pedidos de hoy y de las últimas 36 horas.", "Searches today’s orders and the last 36 hours.") : activos ? E2("Quita un filtro para ver más.", "Remove a filter to see more.") : E2("Cuando llegue un pedido, lo ves aquí.", "When an order arrives, you see it here.") });
  if (H.mas || H.desde) out.push({ type: "acts", items: [
    ...(H.mas ? [{ l: E2("Ver más", "See more"), v: "secondary", icon: null, onClick: () => ir({ antes: H.mas }) }] : []),
    ...(H.desde ? [{ l: E2("Volver al inicio", "Back to the top"), v: "secondary", icon: null, onClick: () => ir({ antes: null }) }] : [])] });
  return out;
}

/* Detalle de un pedido (detBlocks): cliente, prometido, pago, nota, platos, total, historial y lo que sigue. */
const MOT_AY = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { falta: E2("Falta algo", "Something is missing"), equivocado: E2("Llegó algo equivocado", "Wrong item"), frio: E2("Llegó frío o mal preparado", "Cold or poorly made"), danado: E2("Llegó dañado o derramado", "Damaged or spilled"), tarde: E2("Llegó tarde", "Arrived late"), nollego: E2("No le llegó", "It never arrived"), nolisto: E2("No estaba listo", "It was not ready"), pago: E2("Problema con el pago", "Payment issue"), otro: E2("Otro problema", "Something else") }; };
const QUIERE_AY = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { reponer: E2("Pide que se lo repongan", "Asks for a replacement"), devolver: E2("Pide que le devuelvan lo de esos platos", "Asks for a refund of those dishes"), avisar: E2("Solo quiere que lo sepan", "Just wants you to know") }; };
/* Hasta cuándo se contesta una ayuda (respond_by), con su día, en la hora de la ciudad del negocio. */
const hastaAyuda = (iso: string, es: boolean, tz: string) => fechaEn(iso, es, tz, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/a\.\s?m\./i, "AM").replace(/p\.\s?m\./i, "PM");
/* Ayuda con el pedido en el detalle (diseño Mi cuenta · solicitud; el negocio responde en las horas de Configuración · ayuda_negocio_h). */
function ayudaBloques(c: Ctx, numero: string): (Bloque | null)[] {
  const { E2, es, d } = c, a = c.ped?.ayuda;
  if (!a) return [];
  const m = MOT_AY(es)[a.reason] ?? MOT_AY(es).otro!, q = a.wants === "devolver" && !a.items.length ? E2("Pide que le devuelvan el dinero del pedido", "Asks for a refund of the order") : QUIERE_AY(es)[a.wants] ?? QUIERE_AY(es).avisar!, txt = (c.ui.ayT as string | undefined) ?? "";
  const out: (Bloque | null)[] = [{ type: "group", k: `${E2("AYUDA CON EL PEDIDO · ", "ORDER HELP · ")}${a.number}` },
    { type: "kv", items: [{ k: E2("QUÉ PASÓ", "WHAT HAPPENED"), v: m }, ...(a.items.length ? [{ k: E2("PLATOS", "DISHES"), v: a.items.map((x) => `${x.q} × ${x.n}`).join(" · ") }] : []), { k: E2("QUÉ QUIERE", "WANTS"), v: q }, ...(a.body ? [{ k: E2("SU NOTA", "THEIR NOTE"), v: a.body }] : [])] }];
  if (a.foto) out.push({ type: "photos", k: E2("SU FOTO", "THEIR PHOTO"), cols: 3, items: [{ key: a.foto, bg: `url("${a.foto}")`, onClick: () => window.open(a.foto!, "_blank", "noopener") }] });
  if (a.status === "open") out.push(
    { type: "note", tone: "warn", icon: "clock", t: E2(`Respóndele antes del ${hastaAyuda(a.vence, true, d.hoy.tz)}. Si no, To’Latino revisa el caso. Si pagó con tarjeta, puedes devolverle dinero desde el pedido; si pagó en el local, la devolución la arreglan ustedes.`, `Reply by ${hastaAyuda(a.vence, false, d.hoy.tz)}. If not, To’Latino reviews the case. If they paid by card, you can refund from the order; if they paid in store, you settle the refund yourselves.`) },
    { type: "field", area: true, rows: 3, max: 500, k: E2("TU RESPUESTA · LA VE EN SU PEDIDO", "YOUR REPLY · SHOWN ON THEIR ORDER"), val: txt, count: `${txt.length}/500`, ph: a.encargo ? E2("Ej. Disculpa. Te devolvemos esa parte o lo acordamos contigo.", "e.g. Sorry. We'll refund that part or work it out with you.") : E2("Ej. Disculpa, te mandamos el plato que faltó en 30 minutos.", "e.g. Sorry, we'll send the missing dish in 30 minutes."), onChange: (v) => c.setUi({ ayT: v.slice(0, 500) }) },
    { type: "acts", items: [{ l: E2("Enviar respuesta", "Send reply"), v: "primary", icon: "check", off: txt.trim().length < 5 || c.pending, onClick: () => c.run(() => ayudaResponder(d.id, numero, txt), E2("Respuesta enviada. La ve en su pedido.", "Reply sent. They see it on their order."), () => c.setUi({ ayT: "" })) },
      // 9n-4 · Reponer sin costo: un pedido nuevo de $0 con esos platos, a la misma dirección; entra aceptado a tu cocina (y al Repartidor).
      ...(a.wants === "reponer" && !a.encargo ? [{ l: E2("Reponer sin costo", "Replace at no cost"), v: "secondary" as const, icon: "bag", off: txt.trim().length < 5 || c.pending,
        onClick: () => c.run(() => ayudaReponer(d.id, numero, txt), (r: { nuevo?: string }) => E2(`Listo: pedido #${r?.nuevo ?? ""} de $0, ya aceptado. El cliente lo sabe.`, `Done: $0 order #${r?.nuevo ?? ""}, already accepted. The client knows.`), () => c.setUi({ ayT: "" })) }] : [])] });
  else out.push({ type: "note", tone: a.status === "resolved" ? "ok" : a.status === "escalated" ? "warn" : "info", icon: a.status === "answered" ? "chat" : "shield",
    t: a.status === "answered" ? (a.reply ? `${E2("Respondiste: ", "You replied: ")}“${a.reply}”` : E2("Respondiste", "You replied")) : a.status === "escalated" ? E2("To’Latino está revisando el caso.", "To’Latino is reviewing the case.") : (a.resolution ? `${E2("To’Latino lo resolvió: ", "To’Latino resolved it: ")}${a.resolution}` : E2("To’Latino lo resolvió", "To’Latino resolved it")) });
  return out;
}

/* 9dd-6 · «Lo lleva DoorDash» en el detalle del pedido (plan doordash-drive.md §1.3): estado en vivo, Dasher, horas, enlace, costo y lo que cubres, línea de tiempo
   y «Cancelar DoorDash» con lo que cuesta según el estado. Los montos y sus textos los pone el servidor (lib/drive-panel.ts). */
const ESTADO_DD = (E2: Ctx["E2"]): Record<string, [string, string]> => ({
  requesting: [E2("Pidiendo el viaje", "Requesting the trip"), "action"], quote: [E2("Pidiendo el viaje", "Requesting the trip"), "action"], created: [E2("Buscando Dasher", "Finding a Dasher"), "action"],
  confirmed: [E2("Dasher asignado", "Dasher assigned"), "signal"], enroute_to_pickup: [E2("Va al local", "Heading to you"), "signal"], arrived_at_pickup: [E2("Llegó al local", "At your place"), "signal"],
  picked_up: [E2("En camino al cliente", "On the way to the customer"), "signal"], enroute_to_dropoff: [E2("En camino al cliente", "On the way to the customer"), "signal"], arrived_at_dropoff: [E2("Llegó con el cliente", "At the customer's door"), "signal"],
  delivered: [E2("Entregado", "Delivered"), "neutral"], enroute_to_return: [E2("Regresando tu pedido", "Bringing your order back"), "danger"], arrived_at_return: [E2("Regresando tu pedido", "Bringing your order back"), "danger"],
  returned: [E2("Devuelto al local", "Returned to your place"), "danger"], cancelled: [E2("Cancelado", "Cancelled"), "neutral"],
});
export function driveDetalle(c: Ctx, numero: string, DR: DriveVista): (Bloque | null)[] {
  const { E2, es } = c, st = ESTADO_DD(E2)[DR.estado] ?? [DR.estado, "neutral"];
  const POR: Record<string, [string, string]> = { nadie_en_linea: ["Nadie de tu equipo estaba en línea", "Nobody on your team was online"], nadie_acepta: ["Nadie de tu equipo aceptó a tiempo", "Nobody on your team accepted in time"],
    siempre: ["Elegiste «Siempre» DoorDash", "You chose “Always” DoorDash"], a_mano: ["Lo mandaste a DoorDash", "It was sent to DoorDash"] };
  const dasher = DR.dasher ? `${DR.dasher}${DR.vehiculo ? ` · ${DR.vehiculo}` : ""}` : null;
  const out: (Bloque | null)[] = [{ type: "group", k: E2("LO LLEVA DOORDASH", "DOORDASH IS DELIVERING IT") },
    { type: "rows", items: [{ icon: "truck", t: st[0], s: dasher ?? E2("Todavía sin Dasher", "No Dasher yet"), tag: DR.vivo ? E2("EN VIVO", "LIVE") : null, tone: st[1], chev: false, compact: true,
      acts: DR.seguimiento ? [{ l: E2("Seguir en el mapa", "Follow on the map"), v: "secondary", icon: "pin", onClick: () => window.open(DR.seguimiento!, "_blank", "noopener,noreferrer") }] : undefined }] },
    { type: "kv", items: [
      ...(DR.llegaLocal ? [{ k: E2("LLEGA A TU LOCAL", "ARRIVES AT YOUR PLACE"), v: DR.llegaLocal }] : []),
      ...(DR.llegaCliente ? [{ k: E2("LLEGA CON EL CLIENTE", "ARRIVES AT THE CUSTOMER"), v: DR.llegaCliente }] : []),
      ...(!tieneCobros(c) ? [] : [{ k: DR.costoReal ? E2("COSTO DEL VIAJE", "TRIP COST") : E2("COSTO ESTIMADO", "ESTIMATED COST"), v: money(DR.costo) },
      { k: E2("EL CLIENTE PAGÓ", "THE CUSTOMER PAID"), v: money(DR.cliente) },
      { k: E2("TÚ CUBRES", "YOU COVER"), v: money(DR.cubres) }]),
      ...(DR.propina ? [{ k: E2("PROPINA", "TIP"), v: `${money(DR.propina)} · ${E2("100 % para el Dasher", "100 % to the Dasher")}` }] : []),
      ...(DR.porQue && POR[DR.porQue] ? [{ k: E2("POR QUÉ", "WHY"), v: es ? POR[DR.porQue]![0] : POR[DR.porQue]![1] }] : []),
    ] }];
  if (DR.pasos.length) out.push({ type: "timeline", k: E2("EL VIAJE", "THE TRIP"), items: DR.pasos.map((p) => ({ t: es ? p.t.es : p.t.en, s: p.at, now: !!p.now })) });
  if (DR.cancelar.soporte && DR.vivo) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("La cancelación está con el equipo de soporte: DoorDash ya tenía un Dasher. Te avisamos cuando se resuelva.", "The cancellation is with the support team: DoorDash already had a Dasher. We will let you know when it is resolved.") });
  if (DR.cancelar.puede) {
    const dueno = c.d.kind === "owner" || c.d.partes.includes("all"), cost = es ? DR.cancelar.costo.es : DR.cancelar.costo.en;
    if (cost) out.push({ type: "note", tone: "warn", icon: "warning", t: `${cost} ${E2("El pedido sigue: lo lleva tu equipo.", "The order stays: your team delivers it.")}` });
    if (dueno) out.push({ type: "acts", items: [{ l: E2("Cancelar DoorDash", "Cancel DoorDash"), v: "secondary", icon: "close", off: c.pending,
      onClick: () => { if (window.confirm(`${E2("¿Cancelar DoorDash?", "Cancel DoorDash?")}\n\n${cost}`)) c.run(() => driveCancelar(c.d.id, numero), E2("DoorDash cancelado. El pedido sigue en tu panel: lo lleva tu equipo.", "DoorDash cancelled. The order stays on your dashboard: your team delivers it.")); } }] });
    else out.push({ type: "note", tone: "ink", t: E2("Solo el dueño cancela el viaje: lo que DoorDash cobre lo paga el negocio.", "Only the owner cancels the trip: what DoorDash charges is paid by the business.") });
  }
  return out;
}

export function pedidoDetalle(c: Ctx): Sec {
  const { es } = c, x = c.ped?.det, { E2 } = e2De(c.E2, x?.encargo?.clase); // F-1 · un pedido para otro día se dice pedido
  if (!x) return { blocks: [{ type: "head", t: E2("Pedido no encontrado", "Order not found"), onBack: c.closeDet }, { type: "empty", icon: "bag", t: E2("Ese pedido no existe", "That order does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  // P-2 · Un encargo: la fecha manda. Lo que se puede marcar lo dice el servidor (c.enc.det: la agenda de su día).
  const enc = x.encargo, ev = enc ? c.enc?.det ?? null : null, fecha = enc ? `${es ? enc.dia.es : enc.dia.en}, ${enc.hora}` : "";
  const out: (Bloque | null)[] = [
    { type: "head", lim: "cab", eye: `${enc ? E2("ENCARGO", "SPECIAL ORDER") : E2("PEDIDO", "ORDER")} · ${nombreVisible(x.who, es).toUpperCase()}`, t: enc ? `${E2("Encargo", "Special order")} #${x.numero}` : `${E2("Pedido", "Order")} #${x.numero} · ${x.modo === "Delivery" ? "Delivery" : E2("Recoger", "Pickup")}`, s: es ? x.s.es : x.s.en, onBack: c.closeDet },
    { type: "kv", lim: "cab", items: [{ k: E2("CLIENTE", "CLIENT"), v: nombreVisible(x.who, es) }, enc ? { k: E2("PARA", "FOR"), v: `${fecha} · ${enc.entrega ? E2("entrega", "delivery") : E2("recoge", "pickup")}` } : { k: E2("PROMETIDO", "PROMISED"), v: x.entrega?.llega ?? x.listo }, { k: E2("PAGO", "PAYMENT"), v: x.pago && !tieneCobros(c) ? `${E2("En la app", "In the app")}${["held", "failed"].includes(x.pago.estado) ? ` · ${E2("sin confirmar", "not confirmed")}` : ""}` : x.pago ? `${E2("Tarjeta", "Card")}${x.pago.ultimos4 ? ` ·· ${x.pago.ultimos4}` : ""} · ${PAGO_L(es)[x.pago.estado] ?? x.pago.estado}` : x.entrega ? E2("Efectivo al entregar", "Cash on delivery") : enc ? E2("Efectivo al recoger", "Cash at pickup") : E2("En el local", "At the store") }] },
  ];
  // REP-1 · Un cobro en efectivo que subió tarde: arriba, porque el pedido espera esa decisión.
  const cobro = cobroDelPedido(c, x.numero);
  out.push(...cobro.bloques);
  if (c.ped?.alergia) {
    const kA = `alPed:${x.numero}`, n = nombreVisible(x.who, es).split(" ")[0];
    if (c.ui[`noPed:${x.numero}`] && x.st === "pend" && !enc) out.push(...alergiaBloques(c, c.ped.alergia, false, { aceptar: () => undefined, ajustar: () => undefined, rechazar: () => undefined, texto: null, escribir: () => undefined }), ...rechazarBloques(c, x));
    else out.push(...alergiaBloques(c, c.ped.alergia, x.st === "pend", { aceptar: () => paso(c, x, "aceptar", true), rechazar: () => { c.setUi({ [`noPed:${x.numero}`]: true }); verBloque(`noPed:${x.numero}`); },
      texto: (c.ui[kA] as string | null | undefined) ?? null, escribir: (t) => c.setUi({ [kA]: t }),
      ajustar: () => c.run(() => pedidoAjuste(c.d.id, x.numero, String(c.ui[kA] ?? "")), E2(`${n} ya lo ve en su pedido. Te avisamos cuando decida.`, `${n} now sees it in their order. We will tell you when they decide.`), () => c.setUi({ [kA]: null })) }));
  }
  // 25 dic · En todo pedido con tarjeta, no solo en los encargos: aceptado y todavía sin cobrar, o que ya no se deja cobrar.
  const enPie = ["ok", "ready", "out", "done"].includes(x.st);
  if (enPie && x.pago?.estado === "held") out.push({ type: "note", tone: "danger", icon: "warning", t: !tieneCobros(c) ? E2("El pago todavía no está confirmado. Se vuelve a intentar solo; antes de entregarlo, avísale a quien lleva los cobros.", "The payment is not confirmed yet. It is retried automatically; before handing it over, tell whoever handles payments.") : E2(`El cobro de ${money(x.pago.monto)} quedó pendiente: el banco no contestó. Se vuelve a intentar solo; revisa que diga «cobrado» antes de entregarlo.`, `The ${money(x.pago.monto)} charge is pending: the bank did not answer. It is retried automatically; check it says “charged” before handing it over.`) });
  // Lo que no ha salido no sale (el servidor también lo frena: pedido-sin-cobro.ts). Sin el permiso de Cobros se lee qué hacer, sin montos ni lo que dijo el banco.
  const sinCobro = !enc && enPie && x.pago?.estado === "failed" && x.st !== "out" && x.st !== "done", conCobros = tieneCobros(c);
  if (enPie && x.pago?.estado === "failed") out.push({ type: "note", tone: "danger", icon: "warning", t: `${conCobros ? E2(`La tarjeta no se dejó cobrar: no se cobraron los ${money(x.pago.monto)}.`, `The card could not be charged: the ${money(x.pago.monto)} was not collected.`) : E2("El pago no está confirmado.", "The payment is not confirmed.")} ${
    x.st === "done" ? (conCobros ? E2("Ponte de acuerdo con el cliente para cobrarle.", "Work out payment with the customer.") : E2("Avísale a quien lleva los cobros.", "Tell whoever handles payments."))
    : enc ? (conCobros ? E2("El pedido sigue en pie: ponte de acuerdo con el cliente para cobrarle, o cancélalo.", "The order still stands: work out payment with the customer, or cancel it.") : E2("No lo entregues todavía: avísale a quien lleva los cobros.", "Do not hand it over yet: tell whoever handles payments."))
    : x.st === "out" ? E2("El pedido va en camino: ya le pedimos otra tarjeta al cliente.", "The order is on its way: we already asked the client for another card.")
    : `${E2("No lo entregues ni lo envíes todavía: ya le pedimos otra tarjeta al cliente.", "Do not hand it over or send it yet: we already asked the client for another card.")} ${!conCobros ? E2("Avísale a quien lleva los cobros.", "Tell whoever handles payments.")
      : x.sinCobro?.decide ? (x.sinCobro.persona ? E2("Ya pasó el plazo y no la ha puesto. Decide: sigue esperando, cóbrale en persona o cancélalo.", "The time is up and they have not added one. Decide: keep waiting, charge them in person or cancel it.") : E2("Ya pasó el plazo y no la ha puesto. Decide: sigue esperando o cancélalo.", "The time is up and they have not added one. Decide: keep waiting or cancel it."))
      : x.sinCobro?.hasta ? E2(`Tiene hasta las ${x.sinCobro.hasta}; después tú decides.`, `They have until ${x.sinCobro.hasta}; after that you decide.`) : ""}`}` });
  // Pasado el plazo. Esperar no es un botón: la tarjeta del cliente sigue valiendo mientras el pedido esté en pie. Cancelar va abajo, en «Cancelar pedido», con su motivo.
  if (sinCobro && conCobros && x.sinCobro?.decide && x.sinCobro.persona) {
    const kP = `persona:${x.numero}`, dl = x.modo === "Delivery";
    if (!c.ui[kP]) out.push({ type: "acts", items: [{ l: E2("Cobrarle en persona", "Charge them in person"), v: "primary", icon: "dollar", off: c.pending, onClick: () => c.setUi({ [kP]: true }) }] });
    else out.push({ type: "note", tone: "ink", icon: "dollar", t: dl ? E2(`Tu repartidor le cobra ${money(x.sinCobro.enPersona)} en efectivo al entregarlo. Se suelta la tarjeta y el cliente recibe el aviso. No se puede deshacer.`, `Your driver collects ${money(x.sinCobro.enPersona)} in cash on delivery. The card is released and the client is notified. It cannot be undone.`) : E2(`El cliente te paga ${money(x.sinCobro.enPersona)} en el local al recogerlo. Se suelta la tarjeta y recibe el aviso. No se puede deshacer.`, `The client pays you ${money(x.sinCobro.enPersona)} at the store at pickup. The card is released and they are notified. It cannot be undone.`) },
      { type: "acts", items: [{ l: E2("Sí, cobrar en persona", "Yes, charge in person"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => pedidoEnPersona(c.d.id, x.numero), E2("Listo: se paga en persona y ya puede salir.", "Done: it is paid in person and can go out now."), () => c.setUi({ [kP]: null })) }, { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [kP]: null }) }] });
  }
  out.push(avisoTarde(c, x.tarde), ...tardeBloques(c, x)); // S-89 · y lo que pasó su hora sin estar listo, o listo sin recoger
  if (enc && (x.st === "pend" || x.st === "ok" || x.st === "ready" || x.st === "out")) {
    if (ev?.noSalio && !x.otraHora) out.push({ type: "note", tone: "danger", icon: "warning", t: E2("La franja ya pasó y no ha salido. Llama o escribe al cliente: llévalo hoy, entrégalo en tu local o cancélalo y se le devuelve todo.", "The window has passed and it has not left. Call or message the client: take it today, hand it over at your store, or cancel it and they get everything back.") });
    out.push({ type: "note", tone: "ink", icon: "calendar", t: (enc.entrega ? E2(`Entrega el ${fecha}. Lo lleva tu equipo y se entrega en la mano.${ev?.sale ? ` Sale a las ${ev.sale}.` : ""}`, `Delivery on ${fecha}. Your team takes it and hands it over in person.${ev?.sale ? ` Leaves at ${ev.sale}.` : ""}`) : E2(`Se entrega el ${fecha}.`, `Hand it over on ${fecha}.`)) + (enc.futuro && x.st === "ok" && ev ? E2(` La preparación empieza el ${ev.empieza.es}.`, ` Preparation starts ${ev.empieza.en}.`) : "") });
    out.push(avisoSinPersonal(c));
  }
  // Delivery: a dónde, cómo se entrega y qué hacer al llegar (Checkout · cómo entregar), y el teléfono del cliente.
  const ENT = x.entrega;
  if (ENT?.cerca) out.push({ type: "rows", lim: "dir", k: E2("ENTREGA", "DELIVER TO"), items: [{ icon: "home", t: `${ENT.cerca.zip}${ENT.cerca.mi != null ? ` · ${ENT.cerca.mi} mi` : ""}`,
    s: x.st === "pend" ? E2("La dirección completa se ve al aceptar.", "The full address shows once you accept.") : E2("La dirección completa solo se ve mientras el pedido está en curso y hasta un día después de entregarlo.", "The full address only shows while the order is in progress and up to a day after delivery."), chev: false, compact: true }] });
  if (ENT?.to) {
    const AT: Record<string, [string, string]> = { timbre: ["Toca el timbre", "Ring the bell"], noTimbre: ["No toques el timbre", "Don't ring the bell"], llamar: ["Llámame al llegar", "Call me on arrival"], texto: ["Escríbeme al llegar", "Text me on arrival"] };
    out.push({ type: "rows", lim: "dir", k: E2("ENTREGA", "DELIVER TO"), items: [
      { icon: "home", t: `${ENT.to.street}${ENT.to.apt ? `, ${ENT.to.apt}` : ""}`, s: `${ENT.to.zip}${ENT.to.mi != null ? ` · ${ENT.to.mi} mi` : ""}`, chev: false, compact: true,
        acts: [{ l: E2("Cómo llegar", "Directions"), v: "secondary", icon: "pin", onClick: () => abrirComoLlegar({ dir: `${ENT.to!.street}, ${ENT.to!.zip}` }) },
          ...(x.telCliente ? [{ l: E2("Llamar", "Call"), v: "secondary", icon: "phone", onClick: () => { location.href = `tel:${x.telCliente}`; } }] : [])] },
      ...(ENT.drop ? [{ icon: ENT.drop.drop === "puerta" ? "home" : "users", t: ENT.drop.drop === "puerta" ? E2("Dejar en la puerta", "Leave at door") : E2("En la mano", "Hand it to me"),
        s: [ENT.drop.at.map((k) => (c.es ? AT[k]?.[0] : AT[k]?.[1])).filter(Boolean).join(" · "), ENT.drop.note ? `“${ENT.drop.note}”` : ""].filter(Boolean).join(" · ") || undefined, chev: false, compact: true } as Fila] : []),
    ] });
  }
  // S-74 · La calle deja de verse a las 24 horas y el teléfono a las 48 (lib/ve-telefono.ts): entre una y otra se puede llamar.
  else if (x.telCliente) out.push({ type: "acts", lim: "dir", items: [{ l: E2("Llamar al cliente", "Call the customer"), v: "secondary", icon: "phone", onClick: () => { location.href = `tel:${x.telCliente}`; } }] });
  // 8e · Entrega › Despacho: el repartidor en el mapa mientras dura la entrega (lo trae el SSE; RutaPanel.tsx).
  if (x.drive) out.push(...driveDetalle(c, x.numero, x.drive));
  if (ENT && !ENT.ext && !x.drive?.vivo) out.push(rutaBloque(c.ui.ruta as RutaUi | undefined, x.numero, es, x.repartidor?.nombre ?? null));
  if (x.nota) out.push({ type: "note", lim: "nota", tone: "warn", icon: "edit", t: `${E2("Nota del cliente: ", "Client note: ")}${x.nota}` });
  out.push({ type: "rows", lim: "cuenta", k: E2("DETALLE", "DETAIL"), items: [
    ...x.lineas.flatMap((l): Fila[] => {
      const t = `${l.q} × ${es ? l.name.es : l.name.en || l.name.es}`, p = x.personal.filter((y) => y.linea === l.id);
      return [{ icon: "check", ibg: "var(--tl-paper)", ifg: "rgba(11,14,18,.6)", t,
        s: [nombreUnidad(E2, l.unidad), l.opts.map((o) => (es ? o.es : o.en || o.es)).join(" · "), ...textosPersonal(c, p), l.nota ? `“${l.nota}”` : ""].filter(Boolean).join(" · ") || undefined, r: money(l.cents), compact: true, chev: false }, ...fotosPersonal(c, p, t)];
    }),
    { icon: "wallet", t: E2("Total", "Total"), s: [`${E2("platos", "items")} ${money(x.sub)}`, x.entrega ? `${E2("envío", "delivery")} ${money(x.envio)}` : "", x.propina ? `${E2("propina", "tip")} ${money(x.propina)}` : "", x.cupon ? `${E2("cupón", "coupon")} ${x.cupon.code} −${money(x.cupon.cents)}` : "", `${E2("impuestos", "taxes")} ${money(x.tax)}`,
      x.servicio ? E2(`cargo de servicio del cliente ${money(x.servicio)} (de To’Latino, no es tuyo)`, `customer service fee ${money(x.servicio)} (To’Latino’s, not yours)`) : ""].filter(Boolean).join(" · "), r: money(x.amt), compact: true, chev: false },
  ] });
  if (x.tl.length) out.push({ type: "timeline", lim: "fin", k: E2("HISTORIAL", "HISTORY"), items: x.tl.map((t, i) => ({ t: es ? t.t.es : t.t.en, s: t.at, now: i === x.tl.length - 1 }))
    .concat(x.st === "pend" ? [{ t: E2("Tu respuesta", "Your reply"), s: E2("AHORA", "NOW"), future: true } as never] : []) });
  // C-11a · «Escribirle» al cliente, también en el que se recoge (antes solo se podía contestar). Lo cerrado hace más de 7 días, no.
  const msgPed = escribirle(c, x.numero);
  if (msgPed) out.push({ type: "acts", lim: "enlace", items: [msgPed] });
  // 9n-2 · «Pedir reseña» (L248): en un pedido entregado, el negocio le pregunta al cliente «¿Cómo estuvo?». Una vez por pedido.
  if (x.resena) {
    const z = x.resena, n1 = nombreVisible(x.who, es).split(" ")[0];
    out.push({ type: "rows", k: E2("RESEÑA", "REVIEW"), items: [{ icon: "star",
      t: z.hecha ? E2("Ya escribió su reseña", "They already wrote their review") : z.pedida ? E2("Reseña pedida", "Review requested") : E2("Pedir reseña", "Ask for a review"),
      s: z.hecha ? E2("La ves en Tu página › Reseñas.", "You see it in Your page › Reviews.") : z.pedida ? E2(`${n1} recibió «¿Cómo estuvo?». Solo se pide una vez por pedido.`, `${n1} got “How was it?”. It is asked once per order.`)
        : z.motivo ? (es ? z.motivo.es : z.motivo.en) : z.sms ? E2(`${n1} recibe «¿Cómo estuvo?» en su campana y, si no abre la app, por SMS.`, `${n1} gets “How was it?” in their bell and, if they don’t open the app, by SMS.`)
          : E2(`${n1} recibe «¿Cómo estuvo?» en su campana.`, `${n1} gets “How was it?” in their bell.`),
      compact: true, chev: false,
      acts: z.puede ? [{ l: E2("Pedir reseña", "Ask for a review"), v: "secondary", icon: "star", off: c.pending, onClick: () => c.run(() => pedidoPedirResena(c.d.id, x.numero), E2(`Listo: le pedimos la reseña a ${n1}.`, `Done: we asked ${n1} for the review.`)) }] : undefined }] });
  }
  // 9al-7 · Un pedido con alcohol: las revisiones de identificación y, para recoger, «Revisar identificación» en el mostrador (AlcoholPanel.tsx).
  const alc = c.alc?.pedido && c.alc.pedido.numero === x.numero ? c.alc.pedido : null;
  if (alc) out.push(...alcoholPedido(c, alc));
  if (x.grande) out.push(grandeNota(c));
  const row = reqRow(c, x);
  if (row.acts?.length) out.push(...(c.ui[`noPed:${x.numero}`] ? rechazarBloques(c, x) : [{ type: "acts", lim: "pie", pt: "4px", items: row.acts } as Bloque]));
  if (enc && x.st === "pend") {
    // P-2b · Con entrega y hoy sin quien lo lleve: se advierte antes de aceptar (se puede aceptar: hay tiempo de arreglarlo).
    if (x.sinQuien) out.push({ type: "note", tone: "warn", icon: "truck", t: x.sinQuien === "apagada" ? E2("Este encargo es con entrega y hoy no tienes encendida la entrega con tu equipo. Si lo aceptas, enciéndela antes de su día.", "This special order is for delivery and delivery with your team is off today. If you accept it, turn it on before its date.")
      : E2("Este encargo es con entrega y hoy no tienes un repartidor activo en la app. Si lo aceptas, agrégalo antes de su día.", "This special order is for delivery and you have no active driver in the app today. If you accept it, add one before its date."), cta: E2("Entrega", "Delivery"), onCta: () => c.go("dlv") });
    out.push({ type: "note", tone: "info", icon: "card", t: (!tieneCobros(c) ? x.pago ? E2(`El total es ${money(x.amt)} y se paga en la app.`, `The total is ${money(x.amt)}, paid in the app.`) : E2(`Paga ${money(x.amt)} en efectivo al recoger.`, `They pay ${money(x.amt)} in cash at pickup.`) : x.pago
      ? E2(`Al aceptar se cobran ${money(x.amt)} completos a su tarjeta (hoy están retenidos). Si lo rechazas se suelta y no se le cobra nada.`, `Accepting charges the full ${money(x.amt)} to their card (held today). If you decline, it is released and they are not charged.`)
      : E2(`Paga ${money(x.amt)} en efectivo al recoger: no hay nada retenido.`, `They pay ${money(x.amt)} in cash at pickup: nothing is held.`))
      + (enc.responde ? E2(` Responde antes del ${enc.responde.es}; si no, se cancela solo.`, ` Reply before ${enc.responde.en}; otherwise it cancels on its own.`) : "") });
    if (c.ui[`noPed:${x.numero}`]) out.push(...rechazarBloques(c, x));
    else if (!x.trae?.alergia) out.push({ type: "acts", lim: "pie", pt: "4px", items: [{ l: x.pago && tieneCobros(c) ? E2(`Aceptar y cobrar ${money(x.amt)}`, `Accept and charge ${money(x.amt)}`) : E2("Aceptar encargo", "Accept order"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "aceptar") },
      { l: c.lim ? E2("No puedo", "I can’t") : E2("Rechazar", "Decline"), v: "secondary", icon: null, off: c.pending, onClick: () => { c.setUi({ [`noPed:${x.numero}`]: true }); verBloque(`noPed:${x.numero}`); } }] });
  }
  out.push(...minutosBloques(c, x.numero, x.masMin)); // C-4a · aceptado y no listo
  // 9a · Un pedido sin hora de respuesta (respond_by vacío: viejo o de la semilla) decía «antes de las null»: la frase del plazo solo sale con la hora.
  const plazo = x.responde;
  // 9dd-6 · Antes de aceptar: lo que costaría si el pedido cae a DoorDash (la cuenta la hizo el servidor con lo que el cliente ya pagó).
  if (x.st === "pend" && x.driveAntes && (tieneCobros(c) || x.driveAntes.siempre)) out.push({ type: "note", tone: "info", icon: "truck", t: `${es ? x.driveAntes.nota.es : x.driveAntes.nota.en}${x.driveAntes.siempre ? E2(" Lo lleva DoorDash en cuanto lo aceptes.", " DoorDash delivers it as soon as you accept.") : ""}`.trim() });
  // 9dd-4 · Por qué este pedido no va con DoorDash (un artículo que no lleva, el valor, la distancia o tu categoría): lo dice el servidor (driveSePuede).
  if (x.driveNo && !x.drive) out.push({ type: "note", tone: "warn", icon: "truck", t: `${es ? x.driveNo.es : x.driveNo.en} ${E2("Si no lo lleva tu equipo, entrégalo tú o cámbialo a recoger.", "If your team can't take it, deliver it yourself or change it to pickup.")}` });
  if (x.st === "pend" && x.pago && !enc) out.push({ type: "note", tone: "info", t: !tieneCobros(c) ? (plazo
    ? E2(`Se paga en la app. Si no respondes antes de las ${plazo}, el pedido se cancela solo.`, `Paid in the app. If you do not reply by ${plazo}, the order cancels on its own.`)
    : E2("Se paga en la app.", "Paid in the app.")) : plazo
    ? E2(`Pagó con tarjeta: ${money(x.pago.monto)} retenidos. Se cobran cuando aceptas; si no respondes antes de las ${plazo}, se liberan y el pedido se cancela solo.`, `Paid by card: ${money(x.pago.monto)} held. Charged when you accept; if you do not reply by ${plazo}, it is released and the order cancels on its own.`)
    : E2(`Pagó con tarjeta: ${money(x.pago.monto)} retenidos. Se cobran cuando aceptas.`, `Paid by card: ${money(x.pago.monto)} held. Charged when you accept.`) });
  else if (x.st === "pend" && !enc) {
    const corte = plazo ? E2(` Si no respondes antes de las ${plazo}, se cancela solo.`, ` If you do not reply by ${plazo}, it cancels on its own.`) : "";
    out.push({ type: "note", tone: "info", t: (ENT ? E2("Pagan en efectivo al recibir.", "They pay cash on delivery.") : E2("Pagan en el local al recoger.", "They pay at the store at pickup.")) + corte });
  }
  // Despacho (delivery con tu equipo): quién lo lleva. Se asigna a un repartidor activo; el repartidor recibe el aviso.
  // P-2b · El repartidor de un encargo se asigna el día de la entrega, con el encargo «Listo» y cobrado (lo mismo que exige el servidor).
  const encEnt = !!enc?.entrega, aunNo = encEnt && !x.repartidor && x.st !== "out" && !(x.st === "ready" && ev?.puedeSalir);
  if (aunNo && (x.st === "ok" || x.st === "ready" || x.st === "out")) out.push({ type: "note", tone: "info", icon: "truck", t: E2("El repartidor se asigna u ofrece el día de la entrega, con el encargo «Listo».", "The driver is assigned or offered on delivery day, once the special order is “Ready”.") });
  if (cobro.detiene && !x.repartidor) out.push({ type: "note", tone: "warn", icon: "dollar", t: E2("No se puede asignar ni ofrecer hasta que se decida el cobro.", "It can't be assigned or offered until the payment is decided.") });
  if (ENT && !aunNo && x.equipo && !ENT.ext && !x.drive?.vivo && (x.st === "ok" || x.st === "ready" || x.st === "out")) {
    const R = (c.reps ?? []).filter((r) => r.estado === "active").sort((p, q) => Number(q.enLinea) - Number(p.enLinea));
    const k9 = x.rep9n;
    if (x.repartidor) {
      out.push({ type: "rows", lim: "lleva", k: E2("REPARTIDOR", "DRIVER"), items: [{ icon: "truck", t: x.repartidor.nombre, s: x.st === "out" ? E2("Va en camino", "On the way") : E2("Asignado · lo ve en su app", "Assigned · they see it in their app"), chev: false, compact: true,
      acts: x.st !== "out" ? [{ l: E2("Cambiar", "Change"), v: "secondary", off: c.pending, onClick: () => {
        // REP-1 · En efectivo, quien no tiene señal puede haberlo entregado y cobrado sin que se sepa todavía.
        if (!x.pago && !window.confirm(E2(`Este pedido se cobra en efectivo. Si ${x.repartidor!.nombre} no tiene señal, puede que ya lo haya entregado y cobrado: llámale antes. ¿Quitarle el pedido?`, `This order is paid in cash. If ${x.repartidor!.nombre} has no signal, they may already have delivered it and collected: call them first. Take the order away?`))) return;
        c.run(() => repAsignar(c.d.id, x.numero, null), E2("Quitado. Asígnalo a otro.", "Removed. Assign someone else."));
      } }] : undefined }] });
      if (x.st === "out") out.push(...paseBloques(c, x.numero, x.repartidor)); // repartidor2-6 · ya lo tiene en la mano: cambia cuando la otra persona confirma
    }
    // 9n · Una oferta abierta con su cuenta regresiva (el primero que acepta se la lleva); si vence, te llega el aviso.
    else if (k9?.oferta) out.push({ type: "note", lim: "oferta", tone: "info", icon: "clock", t: E2(`Ofrecido ${k9.oferta.a ? `a ${k9.oferta.a}` : "a tus repartidores en línea"} · vence en ${k9.oferta.seg} s${k9.oferta.rechazos ? ` · ${k9.oferta.rechazos} lo rechazaron` : ""}. El primero que acepta va por él.`,
      `Offered ${k9.oferta.a ? `to ${k9.oferta.a}` : "to your online drivers"} · expires in ${k9.oferta.seg} s${k9.oferta.rechazos ? ` · ${k9.oferta.rechazos} declined` : ""}. The first to accept heads there.`),
      cta: E2("Cancelar oferta", "Cancel offer"), onCta: () => c.run(() => repOfertaCancelar(c.d.id, x.numero), E2("Oferta cancelada.", "Offer cancelled.")) });
    else if (R.length && !cobro.detiene) {
      if (R.some((r) => r.enLinea)) out.push({ type: "acts", lim: "ofrece", items: [{ l: E2("Ofrecer a los que están en línea", "Offer to online drivers"), v: "primary", icon: "clock", off: c.pending, onClick: () => c.run(() => repOfrecer(c.d.id, x.numero, null), E2("Ofrecido. Te avisamos cuando alguien lo acepte.", "Offered. We will tell you when someone accepts.")) }] });
      out.push({ type: "rows", lim: "quien", k: E2("¿QUIÉN LO LLEVA?", "WHO TAKES IT?"), items: R.map((r) => ({ key: r.id, icon: "truck", t: r.nombre, s: `${r.enLinea ? E2("en línea", "online") : E2("fuera de línea", "offline")}${r.hoy.activos ? ` · ${r.hoy.activos} ${E2("en curso", "active")}` : ""}`, tag: r.enLinea ? E2("EN LÍNEA", "ONLINE") : null, tone: "signal", chev: false, compact: true,
        acts: [{ l: E2("Asignar", "Assign"), v: "primary", off: c.pending, onClick: () => c.run(() => repAsignar(c.d.id, x.numero, r.id), E2(`Asignado a ${r.nombre}. Ya le llegó el aviso.`, `Assigned to ${r.nombre}. They got the notice.`)) },
          ...(r.enLinea ? [{ l: E2("Ofrecer", "Offer"), v: "secondary", off: c.pending, onClick: () => c.run(() => repOfrecer(c.d.id, x.numero, r.id), E2(`Ofrecido a ${r.nombre}.`, `Offered to ${r.nombre}.`)) }] : [])] })) });
    }
    // 9n · El código de recogida (solo lo ves tú): díselo al repartidor al darle el pedido.
    if (k9?.recogida && x.repartidor && !k9.recogido && x.st !== "out") out.push({ type: "rows", k: E2("CÓDIGO DE RECOGIDA", "PICKUP CODE"), items: [{ icon: "lock", t: k9.recogida, s: E2("Díselo al repartidor cuando le des el pedido. El cliente no lo ve.", "Tell it to the driver when you hand over the order. The customer does not see it."), chev: false, compact: true,
      acts: [{ l: E2("Ya se lo di", "Already handed over"), v: "secondary", off: c.pending, onClick: () => c.run(() => repRecogido(c.d.id, x.numero), E2("Listo: puede marcar «Recogí».", "Done: they can mark “Picked up”.")) }] }] });
    // QA5 · Este aviso era el «else» del código de recogida: salía también con un repartidor asignado y en camino («Sin repartidores en la app» junto a «Juan va en camino»).
    // Solo corresponde cuando no hay repartidor, ni oferta abierta, ni nadie activo del equipo.
    if (!x.repartidor && !k9?.oferta && !R.length) out.push({ type: "note", lim: "nadie", tone: "info", icon: "truck", t: c.comida ? E2("Sin repartidores en la app: invítalos en Delivery, o marca tú «Salió en camino» y «Entregado».", "No drivers in the app: invite them in Delivery, or mark “Out for delivery” and “Delivered” yourself.") : E2("Sin repartidores en la app: invítalos en Entrega, o marca tú «Salió en camino» y «Entregado».", "No drivers in the app: invite them in Delivery, or mark “Out for delivery” and “Delivered” yourself."), cta: c.comida ? "Delivery" : E2("Entrega", "Delivery"), onCta: () => c.go("dlv") });
  }
  // 9n · La prueba de la entrega (foto privada o el código del cliente) y los mensajes del repartidor al cliente.
  if (x.rep9n && (x.rep9n.prueba.length || x.rep9n.mensajes)) {
    const PR: Record<string, [string, string]> = { foto: ["foto", "photo"], codigo: ["código del cliente", "customer code"], negocio: ["marcado por tu equipo", "marked by your team"] };
    out.push({ type: "rows", k: E2("PRUEBA DE ENTREGA", "PROOF OF DELIVERY"), items: [
      ...(x.rep9n.prueba.length ? [{ icon: "image", t: x.rep9n.prueba.map((p) => (PR[p] ?? [p, p])[es ? 0 : 1]).join(" · "), s: E2("Queda como evidencia si el cliente reclama.", "It is kept as evidence if the customer complains."), chev: false, compact: true,
        acts: x.rep9n.foto ? [{ l: E2("Ver foto", "See photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${x.rep9n!.foto}`, "_blank", "noopener") }] : undefined } as Fila] : []),
      ...(x.rep9n.mensajes ? [{ icon: "chat", t: E2(`El repartidor le escribió ${x.rep9n.mensajes} ${x.rep9n.mensajes === 1 ? "vez" : "veces"} al cliente`, `The driver wrote to the customer ${x.rep9n.mensajes} ${x.rep9n.mensajes === 1 ? "time" : "times"}`), chev: false, compact: true } as Fila] : []),
    ] });
  }
  // Tarjeta: devolver dinero (solo el dueño). La comisión baja en proporción; el cliente recibe el aviso.

  const pg = x.pago, pgMax = pg ? Math.max(0, pg.monto - pg.devuelto - pg.banco) : 0, enCobro = !!pg && (pg.estado === "captured" || pg.estado === "partially_refunded") && (c.d.kind === "owner" || c.d.partes.includes("all")), puedeDev = enCobro && !pg!.disputa && pgMax > 0;
  // S-98 · Con una disputa del banco abierta no se ofrece devolver; lo que ya devolvió el banco se dice y no se cuenta otra vez.
  if (enCobro && pg!.disputa) out.push({ type: "note", tone: "warn", icon: "warning", t: E2("El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre.", "The bank has a dispute on this charge: nothing is refunded until it closes.") });
  else if (enCobro && pg!.banco) out.push({ type: "note", tone: "info", icon: "info", t: E2(`El banco ya le devolvió ${money(pg!.banco)} de este cobro al cliente.`, `The bank already returned ${money(pg!.banco)} of this charge to the client.`) });
  if (pg && pg.devuelto) out.push({ type: "note", tone: "info", icon: "dollar", t: E2(`Devueltos ${money(pg.devuelto)} de ${money(pg.monto)} a la tarjeta del cliente.`, `${money(pg.devuelto)} of ${money(pg.monto)} refunded to the client's card.`) });
  const encVivo = !!enc && (x.st === "ok" || x.st === "ready" || x.st === "out"); // P-2 · devolver todo un encargo en pie es cancelarlo (acciones-pedidos › pedidoDevolver)
  // F-3 · De una venta con fecha, para recoger: se entrega en «Quién recoge», con su código. Si su día ya pasó sin marcarlo, se dice aquí qué pasó.
  if (x.fogon?.pasado) { out.push(...despuesBloques(c, { numero: x.numero, quien: nombreVisible(x.who, es), total: x.fogon.total }), ...ayudaBloques(c, x.numero)); return { blocks: out, ed: null }; }
  if (puedeDev && encVivo && !c.ui.dev) out.push({ type: "note", tone: "info", icon: "info", t: x.st === "out" ? E2("«Devolver dinero» es para una parte. Si no se entregó, usa «No se pudo entregar».", "“Refund money” is for a partial amount. If it was not delivered, use “Could not deliver”.") : E2("«Devolver dinero» es para una parte. Para devolver todo, cancela el encargo.", "“Refund money” is for a partial amount. To refund everything, cancel the special order.") });
  if (puedeDev && !c.ui.dev) out.push({ type: "acts", lim: "enlace", items: [{ l: E2("Devolver dinero", "Refund money"), v: "secondary", icon: "dollar", onClick: () => c.setUi({ dev: { n: encVivo ? "" : (pgMax / 100).toFixed(2), m: "", k: abrirLlave("devolucion_pedido", x.numero), visto: pg!.devuelto } }) }] });
  if (puedeDev && c.ui.dev) {
    const dv = c.ui.dev as { n: string; m: string; k: Llave; visto: number }, cents = centavosDe(dv.n, 0), max = pgMax;
    out.push({ type: "group", k: E2("DEVOLVER DINERO", "REFUND MONEY") });
    out.push(cajaDinero(E2, { k: E2(`MONTO · HASTA ${money(max)}`, `AMOUNT · UP TO ${money(max)}`), val: dv.n, cero: false, max: max / 100, onChange: (v: string) => c.setUi({ dev: { ...dv, n: v } }) }));
    out.push({ type: "field", k: E2("MOTIVO · LO VE EL CLIENTE", "REASON · THE CLIENT SEES IT"), val: dv.m, area: true, rows: 2, max: 200, count: `${dv.m.length}/200`, onChange: (v: string) => c.setUi({ dev: { ...dv, m: v.slice(0, 200) } }) });
    out.push({ type: "note", tone: "ink", icon: "info", t: x.fogon ? E2("Vuelve a su tarjeta en 3 a 5 días hábiles. Si ya te lo pagamos, se descuenta de tu próximo pago.", "It goes back to their card in 3 to 5 business days. If we already paid you, it comes off your next payout.") : E2("Vuelve a su tarjeta en 3 a 5 días hábiles. Si ya te pagamos esta semana, se descuenta del próximo martes.", "It goes back to their card in 3 to 5 business days. If we already paid you this week, it comes off next Tuesday.") });
    out.push({ type: "acts", items: [
      { l: cents > 0 && cents <= max ? `${E2("Devolver", "Refund")} ${money(cents)}` : E2("Revisa el monto", "Check the amount"), v: "primary", icon: "check", off: c.pending || !(cents > 0 && cents <= max) || dv.m.trim().length < 3,
        onClick: () => c.run(() => dv.k.mandar((k) => conRed(() => pedidoDevolver(c.d.id, x.numero, cents, dv.m, k, dv.visto), { repetible: true }), (t) => ({ ok: false as const, mensaje: t })), E2("Devuelto. El cliente ya lo sabe.", "Refunded. The client already knows."), () => c.setUi({ dev: null })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ dev: null }) }] });
  }
  // Panel v2 · detBlocks: pickup → Listo para recoger → Entregado; delivery → Salió en camino → Entregado.
  // S-89 · Con DoorDash, «Listo» dice que la comida ya espera: si el Dasher tarda, el retraso no cuenta en la tasa del negocio.
  if (x.drive?.vivo && x.st === "ok" && (!ev || ev.puedeListo)) out.push({ type: "acts", lim: "pie", items: [{ l: E2("La comida está lista", "The food is ready"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "listo") }] });
  if (x.drive?.vivo && (x.st === "ok" || x.st === "ready" || x.st === "out")) out.push({ type: "note", tone: "ink", icon: "truck", t: E2("DoorDash marca «En camino» y «Entregado» solo, con lo que hace el Dasher.", "DoorDash marks “On the way” and “Delivered” on its own, as the Dasher moves.") });
  else if (x.st === "ok" && ev && !ev.puedeListo) out.push({ type: "note", tone: "info", icon: "clock", t: encEnt ? E2(`«Listo» aparece cuando empiece la preparación: ${ev.empieza.es}.`, `“Ready” shows once preparation starts: ${ev.empieza.en}.`) : E2(`«Listo para recoger» aparece cuando empiece la preparación: ${ev.empieza.es}.`, `“Ready for pickup” shows once preparation starts: ${ev.empieza.en}.`) });
  else if (x.st === "ok") out.push({ type: "acts", lim: "pie", items: [encEnt ? { l: E2("Listo", "Ready"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "listo") } : ENT ? { l: E2("Salió en camino", "Out for delivery"), v: "primary", icon: "truck", off: c.pending || sinCobro, onClick: () => paso(c, x, "encamino") }
    : { l: E2("Listo para recoger", "Ready for pickup"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "listo") }] });
  // P-2b · «En camino» solo cuando se puede; si no, se dice por qué.
  if (encEnt && x.st === "ready" && ev) {
    if (ev.puedeSalir) out.push({ type: "acts", lim: "pie", items: [{ l: E2("Salió en camino", "Out for delivery"), v: "primary", icon: "truck", off: c.pending, onClick: () => paso(c, x, "encamino") }] });
    else out.push({ type: "note", tone: "info", icon: "clock", t: ev.cobroPendiente ? E2("No puede salir: el cobro de la tarjeta sigue pendiente.", "It cannot leave: the card charge is still pending.") : E2(`«En camino» aparece el día de su fecha (${fecha}).`, `“On the way” shows on its date (${fecha}).`) });
  }
  if (x.st === "ready" && ev && !ev.puedeEntregar) { if (!encEnt) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`«Entregado» aparece el día de su fecha (${fecha}).`, `“Handed over” shows on its date (${fecha}).`) }); }
  else if (x.fogon && x.st === "ready") out.push({ type: "acts", lim: "pie", items: [{ l: E2("Entregar con su código", "Hand over with their code"), v: "primary", icon: "check", off: c.pending, onClick: () => c.nav(`/panel/${c.d.id}/fogon/${x.fogon!.venta}/recoge?dia=${x.fogon!.dia}`) }] });
  else if (x.medida && x.st === "ready") out.push(...entregarMedida(c, x, x.medida));
  else if (!x.drive?.vivo && (x.st === "ready" || x.st === "out")) out.push({ type: "acts", lim: "pie", items: [{ l: alc && alc.modo !== "delivery" ? E2("Lo recogió", "Picked up") : E2("Entregado", "Delivered"), v: "primary", icon: "check", off: c.pending || sinCobro || (!!alc && alc.modo !== "delivery" && !alc.ok), onClick: () => paso(c, x, "entregado") }] });
  // Con una app externa: el enlace de seguimiento que ve el cliente.
  if (ENT?.ext && (x.st === "ok" || x.st === "out")) {
    const key = `seg:${x.numero}`, val = (c.ui[key] as string | undefined) ?? ENT.seguimiento ?? "";
    out.push({ type: "field", k: E2("ENLACE DE SEGUIMIENTO", "TRACKING LINK"), val, ph: "https://", max: 300, onChange: (v) => c.setUi({ [key]: v }),
      help: ENT.seguimiento ? E2("El cliente ya lo ve en su pedido.", "The client already sees it in their order.") : E2("Pega el enlace de la app externa: el cliente lo ve en su pedido.", "Paste the external app's link: the client sees it in their order.") },
      { type: "acts", items: [{ l: E2("Guardar enlace", "Save link"), v: "secondary", icon: "check", off: c.pending || !val.trim() || val === ENT.seguimiento, onClick: () => c.run(() => pedidoSeguimiento(c.d.id, x.numero, val), E2("Enlace guardado: el cliente ya lo ve.", "Link saved: the client sees it now.")) }] });
  }
  out.push(...noEntregaBloques(c, { numero: x.numero, v: x.noEntrega, cosa: x.encargo && !esPedido(x.encargo.clase) ? "encargo" : "pedido", accion: (m, visto) => (x.encargo ? encargoNoEntregado : pedidoNoEntregado)(c.d.id, x.numero, m, visto) }));
  out.push(...cancelarBloques(c, x));
  out.push(...ayudaBloques(c, x.numero));
  return { blocks: out, ed: null };
}

/* BX (12 dic) · «Cancelar pedido» de un pedido YA aceptado (aceptado, en cocina o listo), con motivo. Como DoorDash Merchant (Issue with order › cancelar con
   motivo de una lista y el aviso de que cuenta en tu tasa), Uber Eats Manager (motivo obligatorio; «otro» con texto) y Grubhub (cancelar seguido pausa al
   restaurante). La hoja dice qué pasa antes de confirmar: devolución completa al cliente, cuenta en tu tasa, DoorDash y el repartidor si aplica.
   Lo decide el servidor (acciones-pedidos › pedidoCancelar · lib/pedido-cancelar.ts); aquí solo se muestra a quien puede: el dueño, «todo el panel» o
   «Hoy y pedidos» + «Cobros»; con DoorDash vivo, solo el dueño. */
function cancelarBloques(c: Ctx, x: DetallePed): (Bloque | null)[] {
  const { E2, es } = c, out: (Bloque | null)[] = [];
  if (x.st === "no" && x.rechazo) { const m = motivoCxNegTexto(x.rechazo.m, x.rechazo.t); out.push({ type: "note", tone: "ink", icon: "close", t: E2(`Lo rechazaste: ${m.es}. El cliente leyó el motivo.`, `You declined it: ${m.en}. The client read the reason.`) }); return out; }
  if (x.st === "cx" && x.cxNeg) {
    const m = motivoAlNegocio(x.cxNeg.m, x.cxNeg.t, tieneCobros(c));
    // M1 · Lo que dice del dinero sale de lo que de verdad pasó (la base), nunca de lo decidido.
    const DIN: Record<string, [string, string]> = {
      efectivo: ["Pagaba en efectivo o en el local: no había dinero que devolver.", "They were paying cash or at the store: there was no money to refund."],
      hecha: ["El cliente ya recibió su dinero de vuelta.", "The client already got their money back."],
      en_camino: ["La devolución al cliente va en camino y se termina sola.", "The refund to the client is on its way and finishes by itself."],
      fallida: ["La devolución al cliente no salió todavía: el equipo de To'Latino la revisa y la resuelve.", "The refund to the client has not gone through yet: the To'Latino team reviews and resolves it."],
      liberada: ["La retención de su tarjeta se soltó: no se le cobró nada.", "The hold on their card was released: they were not charged."],
      retenida: ["La retención de su tarjeta todavía no se suelta: se sigue soltando sola y el equipo de To'Latino tiene el aviso.", "The hold on their card has not been released yet: it keeps being released automatically and the To'Latino team has the alert."],
    };
    // P-2b · Un encargo que salió y no se entregó: cuánto volvió y, si nadie lo recibió, que el envío y la propina se quedaron.
    // Sin Cobros el servidor no manda qué pasó con el dinero: se dice el motivo y que el cliente ya lo sabe, nunca «no se devolvió nada».
    if (!x.cxNeg.dinero) { out.push({ type: "note", tone: "ink", icon: "close", t: esNoEntrega(x.cxNeg.m) ? E2(`No se pudo entregar: ${m.es}. El cliente recibió el aviso.`, `Could not deliver: ${m.en}. The client was notified.`) : E2(`Cancelaste este pedido: ${m.es}. El cliente recibió el aviso con el motivo.`, `You cancelled this order: ${m.en}. The client got the notice with the reason.`) }); return out; }
    if (esNoEntrega(x.cxNeg.m)) {
      const t = dineroAlNegocio({ e: x.cxNeg.monto ? x.cxNeg.dinero as "hecha" | "en_camino" | "fallida" : "nada", monto: x.cxNeg.monto ?? 0 }), nadie = x.cxNeg.m === "enc_nadie";
      out.push({ type: "note", tone: x.cxNeg.dinero === "fallida" ? "warn" : "ink", icon: "close", t: `${E2("No se pudo entregar", "Could not deliver")}: ${es ? m.es : m.en}.${es ? t.es : t.en}${!nadie ? "" : x.cxNeg.monto ? E2(" El envío y la propina no se devolvieron.", " The delivery fee and the tip were not refunded.") : E2(" No se devolvió nada: el pedido se preparó y el viaje se hizo.", " Nothing was refunded: the order was prepared and the trip was made.")} ${E2("El cliente recibió el aviso.", "The client was notified.")}` });
      return out;
    }
    const dn = DIN[x.cxNeg.dinero] ?? DIN.en_camino!;
    out.push({ type: "note", tone: x.cxNeg.dinero === "fallida" || x.cxNeg.dinero === "retenida" ? "warn" : "ink", icon: "close", t: E2(`Cancelaste este pedido: ${m.es}. ${dn[0]} El cliente recibió el aviso con el motivo.`, `You cancelled this order: ${m.en}. ${dn[1]} The client got the notice with the reason.`) });
    return out;
  }
  const dueno = c.d.kind === "owner" || c.d.partes.includes("all"), puede = dueno || (c.d.partes.includes("ord") && c.d.partes.includes("pay"));
  // «En camino» (out) NO: la comida ya salió (Ayuda / soporte). Solo aceptado, en cocina o listo, y sin recoger por el repartidor propio.
  if (!puede || !["ok", "ready"].includes(x.st) || x.rep9n?.recogido) return out;
  if (x.drive?.vivo && !dueno) return out;
  const key = `cxp:${x.numero}`, h = c.ui[key] as { m: MotivoCxNeg | typeof SIN_PAGO | null; t: string } | null | undefined;
  if (!h) { out.push({ type: "acts", lim: "cancela", pt: "4px", items: [{ l: x.encargo && !esPedido(x.encargo.clase) ? E2("Cancelar encargo", "Cancel special order") : E2("Cancelar pedido", "Cancel order"), v: "secondary", icon: "close", off: c.pending, onClick: () => c.setUi({ [key]: { m: x.sinCobro?.decide ? SIN_PAGO : null, t: "" } }) }] }); return out; }
  const pg = x.pago, tarjeta = !!pg && (pg.estado === "held" || pg.estado === "captured" || pg.estado === "partially_refunded"), resta = pg ? money(pg.monto - pg.devuelto) : "";
  const dinero = !tarjeta ? (pg ? pg.estado === "failed" ? E2("La tarjeta no se dejó cobrar: no hay dinero que devolver.", "The card could not be charged: there is no money to refund.") : E2("No queda dinero de la tarjeta por devolver.", "There is no card money left to refund.") : E2("Pagaba en efectivo o en el local: no hay dinero que devolver.", "They were paying cash or at the store: there is no money to refund."))
    : pg!.estado === "held" ? E2(`Soltamos los ${resta} retenidos en su tarjeta: no se le cobra nada.`, `We release the ${resta} held on their card: they are not charged.`)
    : E2(`Le devolvemos todo al cliente (${resta}) a su tarjeta.`, `We refund the client in full (${resta}) to their card.`);
  const sinPago = !!x.sinCobro?.decide; // 25 dic · no puso otra tarjeta a tiempo: ese motivo no cuenta en la tasa
  const partes = [dinero, E2("El cliente recibe el aviso con el motivo.", "The client gets the notice with the reason."),
    x.drive?.vivo ? E2("Cancelamos también el viaje de DoorDash: lo que DoorDash cobre lo paga el negocio. Si ya tiene Dasher, pasa a soporte y el pedido sigue.", "We also cancel the DoorDash trip: what DoorDash charges is paid by the business. If it already has a Dasher, it goes to support and the order stays.") : "",
    x.repartidor ? E2(`${x.repartidor.nombre} deja de verlo en su app y recibe el aviso.`, `${x.repartidor.nombre} stops seeing it in their app and gets the notice.`) : "",
    x.encargo ? E2("Libera su lugar de ese día.", "It frees its place on that day.") : "",
    h.m === SIN_PAGO ? E2("No cuenta en tu tasa de cancelaciones.", "It does not count in your cancellation rate.") : E2("Cuenta en tu tasa de cancelaciones, que ve To'Latino.", "It counts in your cancellation rate, which To'Latino sees.")].filter(Boolean).join(" ");
  const tOk = h.m !== "otro" || (h.t.trim().length >= OTRO_MIN && h.t.trim().length <= OTRO_MAX);
  out.push({ type: "group", lim: "form", k: x.encargo && !esPedido(x.encargo.clase) ? E2("CANCELAR ENCARGO", "CANCEL SPECIAL ORDER") : E2("CANCELAR PEDIDO", "CANCEL ORDER") });
  out.push({ type: "chips", lim: "form", k: E2("¿POR QUÉ? · LO VE EL CLIENTE", "WHY? · THE CLIENT SEES IT"), items: [...(sinPago ? [{ l: E2(motivoAlNegocio(SIN_PAGO, null, true).es, motivoAlNegocio(SIN_PAGO, null, true).en), v: h.m === SIN_PAGO ? "selected" as const : "filter" as const, onClick: () => c.setUi({ [key]: { ...h, m: SIN_PAGO } }) }] : []), ...MOTIVOS_CX_NEG.map((m) => ({ l: es ? MOTIVO_CX_NEG_L[m].es : MOTIVO_CX_NEG_L[m].en, v: h.m === m ? "selected" : "filter", onClick: () => c.setUi({ [key]: { ...h, m } }) }))] });
  if (h.m === "otro") out.push({ type: "field", lim: "form", k: E2("CUÉNTALE EL MOTIVO", "TELL THEM THE REASON"), val: h.t, max: OTRO_MAX, count: `${h.t.length}/${OTRO_MAX}`, ph: E2("Ej.: se fue la luz en la cocina", "E.g. the kitchen lost power"), onChange: (v: string) => c.setUi({ [key]: { ...h, t: v.slice(0, OTRO_MAX) } }) });
  out.push({ type: "note", lim: "form", tone: "danger", icon: "warning", t: partes });
  out.push({ type: "acts", lim: "pieF", items: [
    { l: tarjeta ? E2("Sí, cancelar y devolver", "Yes, cancel and refund") : E2("Sí, cancelar", "Yes, cancel"), v: "primary", icon: "close", off: c.pending || !h.m || !tOk,
      onClick: () => c.run(() => pedidoCancelar(c.d.id, x.numero, h.m ?? "", h.t), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Pedido cancelado.", "Order cancelled.")} ${E2(t.es, t.en)}`; }, () => c.setUi({ [key]: null })) },
    { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [key]: null }) }] });
  return out;
}

/* Clientes › Pedidos: filtro, búsqueda por nombre o número y «Ver más». */
export function clientesBloques(c: Ctx): (Bloque | null)[] {
  const { E2 } = c, L = c.ped?.lista, f = c.ped?.f ?? "all", q = c.ui.cliQ ?? c.ped?.q ?? "";
  const cols2 = c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)";
  const out: (Bloque | null)[] = [{ type: "head", t: E2("Clientes", "Clients"), s: E2("Todo lo que tus clientes te piden, en un solo lugar. Cada uno abre su detalle.", "Everything clients ask of you, in one place. Each opens its detail.") }];
  if (!L || !L.total) {
    if (c.comida?.clientes) out.push(...clientesTabs(c, "ped")); // para volver a las fichas
    out.push({ type: "empty", icon: "users", t: E2("Aún no hay clientes", "No clients yet"), s: E2("Comparte tu página para recibir los primeros.", "Share your page to get the first ones."), cta: E2("Ver mi página", "See my page"), onCta: () => (c.lim ? c.verPagina() : void window.open(`/n/${c.d.id}`, "_blank", "noopener")) });
    return out;
  }
  const ir = async (p: Record<string, string | null>) => {
    const s = new URLSearchParams();
    const v = { f, q: q.trim(), ...p };
    if (v.f && v.f !== "all") s.set("f", v.f);
    if (v.q) s.set("q", v.q);
    if (p.antes) s.set("antes", p.antes);
    if (c.comida?.clientes) s.set("t", "ped"); // sin esto, «Todas» y sin búsqueda volvería a las fichas
    const h = await direccionDe(`/panel/${c.d.id}/clientes`, s, "q", (m) => c.toast(E2(m.es, m.en))); if (h) c.nav(h);
  };
  const pest = clientesTabs(c, "ped");
  out.push(...pest);
  if (!c.comida?.clientes && !pest[0]) out.push({ type: "tabs", items: [{ l: E2("Pedidos", "Orders"), n: L.pend ? String(L.pend) : undefined, on: true, onClick: () => ir({ antes: null }) }] });
  out.push({ type: "search", val: q, ph: E2("Buscar por nombre o número", "Search by name or number"),
    onChange: (v) => { c.setUi({ cliQ: v.slice(0, 40) }); clearTimeout((window as unknown as { _cliT?: number })._cliT); (window as unknown as { _cliT?: number })._cliT = window.setTimeout(() => ir({ q: v.slice(0, 40), antes: null }), 400); },
    onClear: () => { c.setUi({ cliQ: "" }); ir({ q: "", antes: null }); } });
  const FS: [FiltroPed, string][] = [["all", E2("Todas", "All")], ["pend", E2("Esperan tu respuesta", "Awaiting you")], ["cur", E2("Confirmadas y en curso", "Confirmed and ongoing")], ["done", E2("Terminadas", "Done")], ["no", E2("No se pudo", "Declined")]];
  out.push({ type: "chips", items: FS.map(([k, l]) => ({ l: `${l} · ${L.cuentas[k]}`, v: f === k ? "selected" : "filter", onClick: () => ir({ f: k, antes: null }) })) });
  out.push(L.filas.length ? { type: "rows", cols: cols2, items: L.filas.map((x) => reqRow(c, x)) }
    : { type: "empty", icon: "bag", t: q ? E2("Nadie con ese nombre", "Nobody by that name") : E2("Nada aquí", "Nothing here"), s: E2("Cambia el filtro para ver más.", "Change the filter to see more.") });
  if (L.mas) out.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", icon: null, onClick: () => ir({ antes: L.mas }) }] });
  return out;
}

/* Lo que vendes › fila del módulo Pedidos en línea (pedLine). */
export function pedLine(c: Ctx): string {
  const { E2 } = c, a = c.ped?.aj ?? c.mped?.aj;
  if (!a) return "";
  if (a.admOff) return E2("Pausado por To’Latino", "Paused by To’Latino");
  if (!a.on) return E2("Apagado · tu página se ve, pero nadie pide en la app", "Off · your page shows but nobody orders in the app");
  if (c.d.cat === "NEG-MERC") return `${[a.pickup ? E2("Recoger", "Pickup") : "", a.delivery && !a.dlvAdm && !c.mped?.sinEnvio ? E2("Envío", "Delivery") : ""].filter(Boolean).join(E2(" y ", " and ")) || E2("Sin forma de entrega", "No delivery method")} · ${a.card && a.stripe === "enabled" ? E2("tarjeta en la app", "card in the app") : E2("pagan en tu mercado", "they pay at your market")}`;
  if (!(a.pickup && (a.cashP || a.card)) && !(a.delivery && (a.cashD || a.card))) return E2("Sin forma de pago: nadie puede pedir", "No payment method: nobody can order");
  const modos = [a.pickup ? E2("Recoger", "Pickup") : "", a.delivery && !a.dlvAdm ? "Delivery" : ""].filter(Boolean).join(E2(" y ", " and "));
  return `${modos || E2("Sin forma de entrega", "No delivery method")}${E2(" · listo en ", " · ready in ")}${a.prep + a.busy} min${a.auto ? E2(" · aceptas al instante", " · instant accept") : ""}`;
}

/* MER-0b (S1) · «Pedidos en línea» de un mercado, con sus ajustes de verdad: encender y apagar, la tarjeta en la app, y qué falta para que su envío salga. Recoger, el envío, sus franjas y su costo se cambian
   en Tu herramienta (un solo sitio). Lo de Comida (minutos de preparación, aceptar al instante, propina) no aplica: un mercado arma y pesa cada pedido, por franja. */
function pedidosMercBloques(c: Ctx): Sec {
  const { E2, d } = c, a = c.mped?.aj, falta = c.mped?.sinEnvio, cupo = c.mped?.cupo;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Pedidos en línea", "Online orders"), s: E2("Cómo le piden a tu mercado por la app y cómo te pagan.", "How people order from your market in the app and how they pay."), onBack: () => c.go("mod") }];
  if (!a) return { blocks: out, ed: null };
  const stOn = a.stripe === "enabled" || a.stripe === "restricted", card = stOn && a.card;
  if (a.admOff) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Pedidos en línea: tu página se ve, pero nadie puede pedir en la app. Motivo: ${a.admOff}`, `To’Latino paused your Online orders: your page shows but nobody can order in the app. Reason: ${a.admOff}`) });
  else if (!a.on) out.push({ type: "note", tone: "info", icon: "bag", t: E2("Pedidos en línea está apagado: tu página se ve, pero nadie puede pedir en la app.", "Online orders is off: your page shows but nobody can order in the app."), cta: E2("Encender", "Turn on"), onCta: () => c.run(() => pedidosModulo(d.id, true), E2("Pedidos en línea encendido.", "Online orders on.")) });
  if (cupo) out.push({ type: "note", tone: cupo.usados >= cupo.cap ? "warn" : "info", icon: "bag", t: cupo.usados >= cupo.cap ? siVendePro(c, E2(`Este mes ya aceptaste ${cupo.usados} pedidos, el tope de tu plan Gratis. Vuelven a entrar el mes que viene, o con Pro.`, `You already accepted ${cupo.usados} orders this month, the limit of your Free plan. They come in again next month, or with Pro.`), E2(`Este mes ya aceptaste ${cupo.usados} pedidos, el tope de tu plan Gratis. Vuelven a entrar el mes que viene.`, `You already accepted ${cupo.usados} orders this month, the limit of your Free plan. They come in again next month.`)) : E2(`Plan Gratis: ${cupo.usados} de ${cupo.cap} pedidos aceptados este mes.`, `Free plan: ${cupo.usados} of ${cupo.cap} accepted orders this month.`), ...ctaPro(c, E2("Ver Pro", "See Pro")) });
  out.push({ type: "group", k: E2("CÓMO LO RECIBEN", "HOW THEY GET IT") }, { type: "rows", items: [
    { icon: "store", t: E2("Recoger", "Pickup"), s: a.pickup ? E2("Encendido: eligen una franja de 30 minutos.", "On: they pick a 30-minute slot.") : E2("Apagado", "Off"), tag: a.pickup ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "herramienta") },
    { icon: "truck", t: E2("Envío", "Delivery"), s: !a.delivery ? E2("Apagado", "Off") : a.dlvAdm ? E2("Pausado por To’Latino", "Paused by To’Latino") : falta ? E2("Encendido, pero todavía no sale en tu página.", "On, but not showing on your page yet.") : E2(`Hasta ${a.zone} mi · ${a.fee ? mny(a.fee) : "gratis"}`, `Up to ${a.zone} mi · ${a.fee ? mny(a.fee) : "free"}`), tag: a.delivery && !a.dlvAdm && !falta ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "herramienta") }] });
  if (falta) out.push(notaSinEnvio(c, falta));
  out.push({ type: "group", k: E2("CÓMO TE PAGAN", "HOW THEY PAY") }, { type: "rows", items: [
    { icon: "card", t: E2("Tarjeta en la app", "Card in the app"), s: stOn ? E2("Se retiene el estimado y se cobra lo real. El envío se paga siempre con tarjeta.", "The estimate is held and the real total is charged. Delivery is always paid by card.") : a.stripe === "pending" ? E2("Tu cuenta de cobro se está revisando.", "Your payout account is being reviewed.") : E2("Conecta tus cobros para recibir tarjeta y ofrecer envío.", "Connect payouts to take cards and offer delivery."),
      tgOn: card, lock: !stOn, onTg: () => (stOn ? c.run(() => pedidosTarjeta(d.id, !a.card), a.card ? E2("Tarjeta apagada: solo piden para recoger y pagan en tu mercado.", "Card off: they only order pickup and pay at your market.") : E2("Tarjeta encendida.", "Card on.")) : c.go("pay")), ...(stOn ? {} : { onClick: () => c.go("pay") }) },
    { icon: "store", t: E2("En tu mercado, al recoger", "At your market, at pickup"), s: E2("Efectivo o tarjeta en tu caja. En la app no se retiene nada. La app no cobra EBT.", "Cash or card at your register. Nothing is held in the app. The app does not take EBT."), chev: false }] });
  out.push({ type: "group", k: E2("CUÁNDO CONTESTAS", "WHEN YOU ANSWER") }, { type: "rows", items: [{ icon: "clock", t: E2("10 minutos con el mercado abierto", "10 minutes while you are open"), s: E2("Si te piden con el local cerrado, el plazo empieza cuando abres. Si no contestas, el pedido se cancela y se libera lo retenido.", "If they order while you are closed, the time starts when you open. If you do not answer, the order is cancelled and the hold is released."), chev: false }] });
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2("Siempre igual: el cliente cancela gratis mientras no aceptes, y nunca se cobra más de lo retenido sin su OK.", "Always the same: the client cancels for free until you accept, and nothing over the hold is charged without their OK.") });
  if (a.on && !a.admOff) out.push({ type: "acts", items: [{ l: E2("Apagar Pedidos en línea", "Turn off Online orders"), v: "secondary", icon: null, onClick: () => c.run(() => pedidosModulo(d.id, false), E2("Pedidos en línea apagado.", "Online orders off.")) }] });
  return { blocks: out, ed: null };
}
const mny = (n: number) => `$${(n / 100).toFixed(n % 100 ? 2 : 0)}`;
/* MER-0b (D5) · Por qué el envío encendido de un mercado no sale en su página, y qué hacer. */
export function notaSinEnvio(c: Ctx, falta: "tarjeta" | "punto"): Bloque {
  const { E2 } = c;
  return falta === "tarjeta" ? { type: "note", tone: "warn", icon: "card", t: E2("Tu envío está encendido, pero no sale en tu página: se paga con tarjeta y tus cobros todavía no la aceptan. Mientras tanto, solo piden para recoger.", "Your delivery is on but not showing on your page: it is paid by card and your payouts do not take cards yet. Meanwhile, they can only order pickup."), cta: E2("Ir a Cobros", "Go to Payouts"), onCta: () => c.go("pay") }
    : { type: "note", tone: "warn", icon: "pin", t: E2("Tu envío está encendido, pero no sale en tu página: falta el punto de tu mercado en el mapa, y sin él no se puede medir la distancia. Revisa tu dirección en Tu página.", "Your delivery is on but not showing on your page: your market has no point on the map, so distance can’t be measured. Check your address in Your page."), cta: E2("Tu página", "Your page"), onCta: () => c.go("pag") };
}

/* Lo que vendes › Pedidos en línea (pedBlocks): tiempos, cómo aceptas, cómo te pagan y así lo ve el cliente. */
export function pedidosModBloques(c: Ctx): Sec {
  if (c.d.cat === "NEG-MERC") return pedidosMercBloques(c);
  const { E2, d } = c, a = c.ped?.aj, H = c.ped?.hoy;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Pedidos en línea", "Online orders"), s: E2("Cómo te piden por la app: tiempos, cómo aceptas y cómo te pagan.", "How people order in the app: times, how you accept and how they pay."), onBack: () => c.go("mod") }];
  if (!a) return { blocks: out, ed: null };
  if (a.admOff) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Pedidos en línea: tu página se ve, pero nadie puede pedir en la app. Motivo: ${a.admOff}`, `To’Latino paused your Online orders: your page shows but nobody can order in the app. Reason: ${a.admOff}`) });
  else if (!a.on) out.push({ type: "note", tone: "info", icon: "bag", t: E2("Pedidos en línea está apagado: tu página se ve, pero nadie puede pedir en la app.", "Online orders is off: your page shows but nobody can order in the app."), cta: E2("Encender", "Turn on"), onCta: () => c.run(() => pedidosModulo(d.id, true), E2("Pedidos en línea encendido.", "Online orders on.")) });
  const RQ = H?.filas ?? [], nP = H?.nPend ?? 0, nTot = nP + (H?.nAgenda ?? 0);
  if (nTot) out.push({ type: "rows", k: `${E2("PEDIDOS · ", "ORDERS · ")}${nTot}${nP ? E2(` · ${nP} POR ACEPTAR`, ` · ${nP} TO ACCEPT`) : ""}`, link: E2("Ver en Hoy", "See in Today"), onLink: () => c.go("hoy"), items: RQ.slice(0, 5).map((x) => reqRow(c, x)) });
  const M = c.menu?.cfg, pausa = M?.pause ? horaLocal(c, M.pause) : null; // la hora de la ciudad del negocio, no la del teléfono
  const F = c.form("ped:" + d.id, { prep: a.prep, sched: a.sched, auto: a.auto, cashP: a.cashP, cashD: a.cashD, tip: a.tip, card: a.card }), v = F.d, pk = v.prep + a.busy;
  const stOn = a.stripe === "enabled" || a.stripe === "restricted";
  const ext = a.delivery && a.who === "external", extN = a.ext === "doordash" ? "DoorDash" : a.ext === "uber_eats" ? "Uber Eats" : E2("una app externa", "an external app");
  const stT = a.admOff || !a.on ? E2("Hoy no recibes pedidos en la app", "No app orders today") : pausa ? `${E2("En pausa hasta ", "Paused until ")}${pausa}` : d.st.closedToday ? E2("Hoy cierras: no se pide", "Closed today: no orders") : d.st.open ? E2("Recibes pedidos ahora", "Taking orders now") : E2("Cerrado ahora", "Closed now");
  out.push({ type: "group", k: E2("HOY", "TODAY"), first: !nTot }, { type: "rows", items: [{ icon: "clock", t: stT, s: `${E2("Recoger: listo en ", "Pickup ready in ")}${pk} min${a.busy ? E2(` · con +${a.busy} min por mucho trabajo`, ` · with +${a.busy} min busy`) : ""}`, chev: false }] });
  if (pausa) out.push({ type: "note", tone: "ink", icon: "clock", t: E2(`Pedidos en línea en pausa hasta las ${pausa}. Tu menú se sigue viendo.`, `Online orders paused until ${pausa}. Your menu still shows.`), cta: E2("Reanudar", "Resume"), onCta: () => c.run(() => menuAjustes(d.id, { pause: null }), E2("Pedidos en línea otra vez.", "Online orders back on.")) });
  out.push({ type: "rows", items: [{ icon: "bolt", t: E2("Mucho trabajo y último pedido", "Busy and last order"), s: `${a.busy ? `+${a.busy} min` : E2("Tiempo normal", "Normal time")} · ${a.last ? E2(`último pedido ${a.last} min antes de cerrar`, `last order ${a.last} min before closing`) : E2("se pide hasta que cierras", "orders until closing")}${E2(" · en Menú · Horarios", " · in Menu · Hours")}`, onClick: () => c.go("mod", "menu?v=hrs") /* en la dirección: al cambiar de sección el panel se monta de nuevo y lo que vive en ui se pierde */ }] });
  out.push({ type: "group", k: E2("TIEMPOS", "TIMES") });
  out.push({ type: "step", t: E2("Tiempo de preparación", "Prep time"), s: E2(`Recoger: el cliente ve «listo en ${pk} min».`, `Pickup: the client sees “ready in ${pk} min”.`), v: `${v.prep} min`, onM: () => F.set({ prep: Math.max(5, v.prep - 5) }), onP: () => F.set({ prep: Math.min(120, v.prep + 5) }) });
  out.push({ type: "rows", items: [{ icon: "calendar", t: E2("Pedidos programados", "Scheduled orders"), s: v.sched ? E2("El cliente elige una hora de hoy. Antes de abrir, pide para cuando abras.", "The client picks a time today. Before you open, they order for opening time.") : E2("Apagado: solo «lo antes posible» y solo con el local abierto.", "Off: only “as soon as possible” and only while open."), tgOn: v.sched, onTg: () => F.set({ sched: !v.sched }) }] });
  out.push(filaAjusteOtroDia(c)); // F-1
  out.push({ type: "group", k: E2("CÓMO ACEPTAS", "HOW YOU ACCEPT") });
  out.push({ type: "rows", items: [{ icon: "check", t: E2("Aceptar pedidos al instante", "Accept orders instantly"), s: v.auto ? E2("Se aceptan solos mientras estés abierto y sin pausa. Igual llegan a Hoy para prepararlos.", "They are accepted on their own while you are open and not paused. They still arrive in Today.") : E2("Apagado: tú aceptas cada uno. Si no respondes en 10 min, se cancela solo.", "Off: you accept each one. If you do not reply in 10 min, it cancels on its own."), tgOn: v.auto, onTg: () => F.set({ auto: !v.auto }) }] });
  out.push({ type: "group", k: E2("CÓMO TE PAGAN", "HOW THEY PAY") });
  out.push({ type: "rows", items: [
    { icon: "card", t: E2("Tarjeta en la app", "Card in the app"), s: stOn ? E2("Se retiene al pedir y se cobra cuando aceptas.", "Held when ordering, charged when you accept.") : a.stripe === "pending" ? E2("Tu cuenta de cobro se está revisando.", "Your payout account is being reviewed.") : E2("Conecta tus cobros para recibir tarjeta.", "Connect payouts to take cards."),
      tgOn: stOn && !!v.card, lock: !stOn, onTg: () => (stOn ? F.set({ card: !v.card }) : c.go("pay")), ...(stOn ? {} : { onClick: () => c.go("pay") }) },
    ...(a.pickup ? [{ icon: "store", t: E2("Efectivo al recoger", "Cash at pickup"), s: E2("Pagan en tu caja. No se retiene nada.", "They pay at your register. Nothing is held."), tgOn: v.cashP, onTg: () => F.set({ cashP: !v.cashP }) }] : []),
    ...(a.delivery ? [{ icon: "dollar", t: E2("Efectivo al entregar", "Cash on delivery"), s: ext ? E2(`Con ${extN} no se cobra en efectivo: solo con tu equipo.`, `${extN} does not collect cash: only your own team.`) : E2("Cobra tu repartidor y lo cuadras en Entrega.", "Your driver collects and you settle it in Delivery."),
      tgOn: v.cashD && !ext, lock: ext, onTg: () => (ext ? c.go("dlv") : F.set({ cashD: !v.cashD })) }] : []),
  ] });
  if (a.delivery) out.push({ type: "rows", items: [{ icon: "dollar", t: E2("Pedir propina en delivery", "Ask for a tip on delivery"), s: v.tip ? E2("El cliente elige 15, 18 o 20 % u otra cantidad. Es de quien entrega. Con tu equipo: en efectivo se la queda en el momento; con tarjeta llega a ti y tú se la pagas.", "The client picks 15, 18 or 20% or another amount. It belongs to whoever delivers. With your team: in cash they keep it on the spot; by card you receive it and pay it to them.") : E2("Apagado: el pago no pide propina.", "Off: checkout does not ask for a tip."), tgOn: v.tip, onTg: () => F.set({ tip: !v.tip }) }] });
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2(`Siempre igual: ${v.auto ? "" : "el cliente cancela gratis mientras no aceptes. "}En los pedidos que pagan en tu local, To’Latino no cobra nada.`, `Always the same: ${v.auto ? "" : "the client cancels for free until you accept. "}On orders paid at your store, To’Latino takes nothing.`) });
  const conTarjeta = stOn && !!v.card;
  out.push({ type: "rows", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), items: [
    ...(a.pickup ? [["store", E2(`Recoger: listo en ${pk} min.`, `Pickup: ready in ${pk} min.`)]] : []),
    ...(a.delivery ? [["truck", E2(`Delivery: llega en ${pk + a.travel}–${pk + 2 * a.travel} min.`, `Delivery: arrives in ${pk + a.travel}–${pk + 2 * a.travel} min.`)]] : []),
    ["calendar", v.sched ? E2("Puede pedir para más tarde hoy.", "Can order for later today.") : E2("Solo «lo antes posible».", "Only “as soon as possible”.")],
    ...(a.pickup ? [["card", conTarjeta && v.cashP ? E2("Paga con tarjeta en la app o en efectivo al recoger.", "Pays by card in the app or cash at pickup.") : conTarjeta ? E2("Paga con tarjeta en la app.", "Pays by card in the app.") : v.cashP ? E2("Paga en efectivo al recoger.", "Pays cash at pickup.") : E2("No tiene cómo pagar al recoger.", "No way to pay for pickup.")]] : []),
    ...(a.delivery ? [["dollar", conTarjeta ? (v.cashD && !ext ? E2(`Paga con tarjeta en la app o en efectivo al recibir${v.tip ? ", con propina si quiere" : ""}.`, `Pays by card in the app or cash on delivery${v.tip ? ", with a tip if they want" : ""}.`) : E2(`Paga el delivery con tarjeta en la app${v.tip ? ", con propina si quiere" : ""}.`, `Pays for delivery by card in the app${v.tip ? ", with a tip if they want" : ""}.`)) : v.cashD && !ext ? E2(`Paga en efectivo al recibir${v.tip ? ", con propina si quiere" : ""}.`, `Pays cash on delivery${v.tip ? ", with a tip if they want" : ""}.`) : E2("No tiene cómo pagar el delivery.", "No way to pay for delivery.")]] : []),
    v.auto ? ["check", E2("Su pedido queda aceptado al instante.", "Their order is accepted instantly.")] : ["bubble", E2(`${d.name} lo acepta en unos minutos.`, `${d.name} accepts it within minutes.`)],
  ].map(([icon, t]) => ({ icon: icon!, t: t!, compact: true, chev: false })) });
  const faltaP = a.pickup && !v.cashP && !conTarjeta, faltaD = a.delivery && !(v.cashD && !ext) && !conTarjeta;
  if (faltaP || faltaD) out.push({ type: "note", falta: true, tone: "warn", t: `${F.dirty ? E2("Para guardar falta: ", "To save, add: ") : E2("Hoy falta: ", "Missing today: ")}${[faltaP ? E2("cómo te pagan al recoger", "how they pay for pickup") : "", faltaD ? E2("cómo te pagan en delivery", "how they pay for delivery") : ""].filter(Boolean).join(" · ")}.` });
  if (a.on && !a.admOff) out.push({ type: "acts", items: [{ l: E2("Apagar Pedidos en línea", "Turn off Online orders"), v: "secondary", icon: null, onClick: () => c.run(() => pedidosModulo(d.id, false), E2("Pedidos en línea apagado.", "Online orders off.")) }] });
  const ed: Editor = { F, l: E2("Guardar", "Save"), valid: !faltaP && !faltaD, apply: (x: typeof v) => pedidosAjustes(d.id, x), toast: E2("Guardado · el cliente ya lo ve así.", "Saved · clients see it like this now.") };
  return { blocks: out, ed };
}

/* Hoy · «Ayuda con pedidos»: las solicitudes que esperan tu respuesta (en ayuda_negocio_h horas). */
export function hoyAyudas(c: Ctx): Bloque[] {
  const { E2, es, d } = c, L = c.ped?.ayudas ?? [];
  if (!L.length) return [];
  return [{ type: "rows", k: E2("AYUDA CON PEDIDOS", "ORDER HELP"), items: L.map((a) => ({ icon: "help", t: `${a.quien} · ${E2("Pedido", "Order")} #${a.num}`,
    s: `${(MOT_AY(es)[a.reason] ?? MOT_AY(es).otro!)}${a.items.length ? ` · ${a.items.map((x) => `${x.q} × ${x.n}`).join(", ")}` : ""} · ${E2("hasta el", "until")} ${hastaAyuda(a.vence, es, d.hoy.tz)}`, tag: E2("POR RESPONDER", "TO ANSWER"), tone: "action",
    onClick: () => c.nav(`/panel/${d.id}/hoy?det=ped:${a.num}`) })) }];
}
