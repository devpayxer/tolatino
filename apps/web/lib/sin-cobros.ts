/* Seguridad · S-148 · Lo del cobro que no sale del servidor para quien no lleva «Cobros»: la tarjeta, si está retenido, cobrado o devuelto, la comisión y lo que dijo el
   banco. Un solo recorte para todos los paneles; el de un pedido de comida, con sus campos, es pedidos › sinLoDeCobros. El total y los precios sí se ven.
   Lo usan la página del panel (lo que manda al abrir algo) y las acciones (lo que contestan). Guardián recorteDeCobros. */
import { hayQueDevolver } from "./devolucion-cancelar";
import type { CobroPlan } from "./plan-cobro-texto";
import { cuentaNoche, type MesaCuenta } from "./noche-comun";
type Bi = { es: string; en: string };

export const llevaCobros = (a: { kind: string; partes: readonly string[] }): boolean => a.kind === "owner" || a.partes.includes("all") || a.partes.includes("pay");

/* Historial: el paso que solo habla del cobro no viaja; en otro paso, la nota que lo nombra se queda sin nota (la pantalla dice el paso con su nombre). */
const PASO_COBRO = /^(payment|refund|dispute|card)_?|^refunded$|^alc_dinero$/, NOTA_COBRO = /\$\s?\d|stripe|tarjeta|banco|devolvi|devoluci|reembols|retenci|retenid/i;
export const historialSinCobros = <T extends { kind: string; note: Bi | null }>(H: T[]): T[] =>
  H.filter((e) => !PASO_COBRO.test(e.kind)).map((e) => (NOTA_COBRO.test(e.note?.es ?? "") ? { ...e, note: null } : e));

/* La nota con que To'Latino cierra un caso puede llevar montos: sin Cobros se lee «To'Latino lo resolvió», sin la nota ni lo devuelto. */
export function ayudaSinCobros<T extends { offer?: number | null; resolution: string | null; refunded?: number; antes?: { resolution: string | null } | null; acuerdo?: { devuelve: number } | null }>(a: T): T {
  return { ...a, resolution: null, ...("offer" in a ? { offer: null } : {}), ...("devolvible" in a ? { devolvible: 0, banco: null, tarjeta: null, tope: 0, retenido: 0 } : {}), ...("mes" in a ? { mes: null } : {}), ...("refunded" in a ? { refunded: 0 } : {}), ...(a.antes ? { antes: { ...a.antes, resolution: null, refunded: 0 } } : {}), ...(a.acuerdo ? { acuerdo: { ...a.acuerdo, devuelve: 0 } } : {}) };
}

/* Una cita. El depósito es un precio y se ve; si se cobró, sigue retenido o volvió, no. Lo que se paga en el local sale de la cuenta de siempre (cita-cuenta: persona y abono), la que lee el
   cliente. Quien renta su silla lo ve todo: es su dinero, en su cuenta. */
type CitaCob = { silla: { mia: boolean } | null; pago: string | null; devuelto: number; tl: { t: Bi; at: Bi; cobro?: true; sin?: Bi }[]; falto: { detenido: boolean; vuelve: boolean } | null;
  cuenta: { cobrado: number; devuelto: number; deposito: number; banco: number; despues: boolean } | null;
  est: { tope: unknown; mas: { sube: number; retiene: number } | null; dinero: { tarjeta: boolean; dep: number; banco: number; objetivo: number; vuelve: number; volvio: number; retenido: number; cobrado: number; liberado: number; pagos: unknown[]; recibo: unknown; cierre: { tarjeta: number; local: number } } } | null };
export function citaSinCobros<T extends CitaCob>(x: T): T {
  if (x.silla?.mia) return x;
  return { ...x, pago: "nodicho", devuelto: 0, falto: x.falto && { ...x.falto, detenido: false, vuelve: false }, tl: x.tl.filter((e) => !e.cobro || e.sin).map(({ cobro, sin, ...e }) => (cobro && sin ? { ...e, t: sin } : e)),
    cuenta: x.cuenta && { ...x.cuenta, cobrado: 0, devuelto: 0, deposito: 0, banco: 0, despues: false },
    est: x.est && { ...x.est, tope: null, mas: x.est.mas && { sube: x.est.mas.sube, retiene: 0 }, dinero: { ...x.est.dinero, tarjeta: false, dep: 0, banco: 0, objetivo: 0, vuelve: 0, volvio: 0, retenido: 0, cobrado: 0, liberado: 0, pagos: [], recibo: null, cierre: { tarjeta: 0, local: x.est.dinero.cierre.local } } } };
}
/* ¿Este renglón del historial de una cita habla del cobro? */
export const pasoDelCobro = (kind: string, note: Bi | null): boolean => PASO_COBRO.test(kind) || NOTA_CITA.test(note?.es ?? "");
const NOTA_CITA = /stripe|tarjeta|banco|depósito|devolvi|devoluci|devuelt|reembols|retenci|retenid/i;
/* Los planes de Hoy: activo o en pausa, y su precio; ni cuántos cobros lleva, ni si la tarjeta o la cuenta fallan, ni cuándo es el próximo cobro. */
const PLAN_SIN_COBRO = { fijos: true, conFilas: false, prox: null, fallos: 0, reintento: null, revisa: false, pagada: false, espera: false, parado: false };
export const planesSinCobros = <P extends { st: string; cobros: number; fallos: number; banco: boolean; espera: boolean; parado: boolean; cobro: CobroPlan }>(L: P[]): P[] => L.map((p) => ({ ...p, cobro: { ...PLAN_SIN_COBRO, st: p.st }, cobros: 0, fallos: 0, banco: false, espera: false, parado: p.parado || p.espera }));

/* Una inscripción. pideCobros: cancelarla devuelve dinero, así que la cancela quien lleva Cobros; se decide aquí y la pantalla solo lo lee. */
export function inscSinCobros<T extends { estado: string; pago: string | null; dicho: string | null; monto: number; devuelto: number; devolucion: { camino: number; fallida: number }; historial: { at: string; kind: string; note: Bi | null }[] }>(x: T): T & { pideCobros: boolean } {
  return { ...x, pideCobros: hayQueDevolver({ status: x.estado, pay: x.pago, amount: x.monto, refunded: x.devuelto }), pago: null, dicho: null, monto: 0, devuelto: 0, devolucion: { camino: 0, fallida: 0 }, historial: historialSinCobros(x.historial) };
}

/* Las listas de Hoy y de Tu herramienta: cada fila, sin cómo va su pago. */
export function listaInscSinCobros<F extends { pago: string | null }, T extends { esperan: F[]; bajas: F[]; activas: F[] }>(x: T): T {
  const q = (L: F[]) => L.map((f) => ({ ...f, pago: null }));
  return { ...x, esperan: q(x.esperan), bajas: q(x.bajas), activas: q(x.activas) };
}

/* El viaje de DoorDash: dónde va y quién lo lleva sí; lo que cuesta, lo que pagó el cliente, lo que cubre el negocio y lo que cuesta cancelarlo, no. */
export const driveSinCobros = <T extends { costo: number; costoReal: boolean; cliente: number; cubres: number; propina: number; cancelar: { puede: boolean; costo: Bi; soporte: boolean } }>(d: T): T =>
  ({ ...d, costo: 0, costoReal: false, cliente: 0, cubres: 0, propina: 0, cancelar: { ...d.cancelar, costo: { es: "", en: "" } } });

/* La línea de tiempo del mercado y del mayoreo: la misma regla que el historial, con sus campos. */
const pasosSinCobros = <T extends { k: string; t: Bi }>(L: T[]): T[] => L.filter((e) => !PASO_COBRO.test(e.k) && !NOTA_COBRO.test(e.t.es));

/* Un pedido del mercado. pideOk: el total pasa lo que el cliente aprobó; con él, la pantalla ofrece pedir su OK sin saber cuánto hay retenido. */
type TotalesM = { ret: number; cobrado: number; liberado: number; tarjeta: string | null; pendiente: boolean; noSale: boolean; mas: number; extra: number; retenido: number; devuelto: number; caida: boolean };
export function mercadoSinCobros<T extends { t: TotalesM; okEspera: unknown; eventos: { k: string; at: string; t: Bi }[]; okMas: number | null }>(x: T): T & { pideOk: boolean } {
  return { ...x, pideOk: x.t.mas > 0, okMas: x.okMas == null ? null : 0, okEspera: null, noEntrega: null, sinCobroTienda: false, tiendaNo: null, eventos: pasosSinCobros(x.eventos),
    t: { ...x.t, ret: 0, cobrado: 0, liberado: 0, tarjeta: null, pendiente: false, noSale: false, mas: 0, extra: 0, retenido: 0, devuelto: 0, caida: false } };
}

/* Un pedido al por mayor. sinConfirmar: ya aceptado y la tarjeta todavía no se deja cobrar; no se entrega. */
type PagoM = { forma: string; estado: string; tarjeta: string | null; cobrado: number; devuelto: number; porDevolver: number; aparte: number };
const pagoMayoreoSinCobros = <G extends PagoM>(g: G): G => ({ ...g, estado: g.forma === "local" ? "en_local" : "nodicho", tarjeta: null, cobrado: 0, devuelto: 0, porDevolver: 0, aparte: 0 });
export function mayoreoSinCobros<T extends { estado: string; pago: PagoM; eventos: { k: string; at: string; t: Bi }[] }>(x: T): T & { sinConfirmar: boolean } {
  return { ...x, sinConfirmar: x.pago.estado === "retenido" && ["aceptado", "armando", "listo", "camino"].includes(x.estado), pago: pagoMayoreoSinCobros(x.pago), eventos: pasosSinCobros(x.eventos) };
}
/* Su factura: los renglones y el total enteros; de la forma de pago, solo si fue en la app o en el local. */
export function facturaSinCobros<T extends { pago: PagoM; pagoTexto: Bi }>(f: T): T {
  return { ...f, pago: pagoMayoreoSinCobros(f.pago), pagoTexto: f.pago.forma === "local" ? f.pagoTexto : { es: "Con tarjeta, en la app", en: "By card, in the app" } };
}

/* Un apartado, un envío, un encargo o un plan de la tienda. noEntregar: el pago de un encargo no está confirmado (pendiente, o ya se devolvió entero): se decide aquí y
   con él se apagan «Está listo» y «Entregar». Del plan quedan el total, el abono y el próximo pago, que es lo que se cobra en la tienda. */
const SIN_COBRO = { ret: 0, cob: 0, dev: 0, camino: 0, lib: 0, mal: 0 };
type PlanM = { st: string; pagado: number; enApp: number; enTienda: number; falta: number; siguiente: { st: string } | null; pagos: unknown[]; atrasoDias: number; puedeCancelarTienda: boolean; siCancela: { cargo: number; app: number; tienda: number }; cargoAlCobrar: number; abonoMuerto: boolean; cancelado: { cargo: number } | null };
type AptM = { st: string; retenido: number | null; cobrado: number | null; tarjeta: string | null; pago: { st: string; monto: number; devuelto: number } | null; cobro: object; plan: PlanM | null; encargo: { cobro: string | null; sinCobro: boolean; puedeListo: boolean; puedeEntregar: boolean } | null };
export function apartadoSinCobros<T extends AptM>(x: T): T & { noEntregar: boolean } {
  const e = x.encargo, p = x.plan, noEntregar = !!e && x.st === "confirmed" && (e.cobro !== "cobrado" || (x.cobrado != null && x.cobrado - (x.pago?.devuelto ?? 0) <= 0));
  return { ...x, noEntregar, retenido: null, cobrado: null, tarjeta: null, pago: null, cobro: SIN_COBRO, noEntrega: null,
    encargo: e && { ...e, cobro: null, sinCobro: false, puedeListo: e.puedeListo && !noEntregar, puedeEntregar: e.puedeEntregar && !noEntregar },
    plan: p && { ...p, st: p.st === "late" ? "active" : p.st, pagado: 0, enApp: 0, enTienda: 0, falta: 0, siguiente: p.siguiente && { ...p.siguiente, st: "due" }, pagos: [], atrasoDias: 0, puedeCancelarTienda: false, siCancela: { cargo: 0, app: 0, tienda: 0 }, cargoAlCobrar: 0, abonoMuerto: false, cancelado: null } } as T & { noEntregar: boolean };
}
/* Su lista de Hoy: cada fila, sin cómo va su cobro ni si el plan va atrasado. */
export const apartadosSinCobros = <F extends { cobro: object; plan: string | null }>(L: F[]): F[] => L.map((f) => ({ ...f, cobro: SIN_COBRO, plan: f.plan === "late" ? "active" : f.plan }));

/* Una renta. El precio, el precio del depósito y lo que se le pide por los días tarde o por un daño (lo escribe quien atiende) se ven; si pasó la tarjeta, si está retenido, qué se descontó o qué
   dijo el banco, no. sinConfirmar: el pago no está confirmado; noEntregar: además hay algo en camino y «La recogió» se apaga. Se deciden aquí; al ejecutar, los decide otra vez rentas › rentaNegocio. */
type RentaCob = { st: string; banco: { que: string } | null; cardFailed: boolean; vuelta: { st: string } | null; dmgSt: string | null; lateSt: string | null };
const yaPedido = (s: string | null) => (s === null || ["asked", "disputed", "waived"].includes(s) ? s : "accepted");
const rentaSin = <T extends RentaCob>(x: T) => { const noEntregar = x.st === "held" && (!!x.banco || (!!x.vuelta && x.vuelta.st !== "hecha")); return { noEntregar, sinConfirmar: noEntregar || (x.st === "held" && x.cardFailed) }; };
export function rentaSinCobros<T extends RentaCob>(x: T): T & { sinConfirmar: boolean; noEntregar: boolean } {
  return { ...x, ...rentaSin(x), banco: null, cardFailed: false, vuelta: null, tarjeta: null, sinTarjeta: false, depSt: "nodicho", depCobrado: 0, cobro: null, perdido: false, sinDep: false, fijo: null, cambiaTarjeta: false,
    dmgSt: yaPedido(x.dmgSt), lateSt: yaPedido(x.lateSt) };
}
/* Su lista de Hoy: la misma decisión, sin decir por qué. */
export const rentasSinCobros = <F extends { st: string; banco: boolean; cardFailed: boolean; dmgSt: string | null; lateSt: string | null }>(L: F[]): (F & { sinConfirmar: boolean })[] =>
  L.map((x) => ({ ...x, sinConfirmar: x.st === "held" && (x.banco || x.cardFailed), banco: false, cardFailed: false, dmgSt: yaPedido(x.dmgSt), lateSt: yaPedido(x.lateSt) as F["lateSt"] }));

/* Un evento privado: lo acordado (total, precio del depósito y lo que paga en el local) sí; qué pasó con el cobro, la comisión y lo que le llega al negocio, no. */
type PasoE = { kind: string; note: Bi | null };
export function evpSinCobros<T extends { st: string; dicho: string | null; pago: { st: string | null; monto: number; devuelto: number; comision: number }; devolucion: { camino: number; fallida: number }; perdio: boolean; eventos: PasoE[] }>(x: T): T & { pideCobros: boolean } {
  return { ...x, pideCobros: hayQueDevolver({ status: x.st, pay: x.pago.st, amount: x.pago.monto, refunded: x.pago.devuelto }), dicho: null, pago: { st: null, monto: 0, devuelto: 0, comision: 0 }, devolucion: { camino: 0, fallida: 0 }, perdio: false, eventos: historialSinCobros(x.eventos) };
}
/* Una fecha de fiesta y un viaje: el mismo recorte. */
export function reservaSinCobros<T extends { st: string; dicho: string | null; pay: string | null; eventos: PasoE[] }>(x: T): T & { pideCobros: boolean } {
  return { ...x, pideCobros: hayQueDevolver({ status: x.st, pay: x.pay }), dicho: null, pay: null, eventos: historialSinCobros(x.eventos) };
}
/* Una mesa o una lista de noche. resta: lo que pagan en el local, con la misma cuenta que lee el cliente (noche-comun › cuentaNoche). */
export function nocheSinCobros<T extends { st: string; dep: number; dicho: string | null; pay: string | null; mesa: MesaCuenta | null; linea: PasoE[] }>(x: T): T & { pideCobros: boolean; resta: number | null } {
  return { ...x, pideCobros: hayQueDevolver({ status: x.st, pay: x.pay }), resta: x.mesa ? cuentaNoche(x.mesa, x.pay === "captured" ? x.dep : 0).resta : null, dicho: null, pay: null, linea: historialSinCobros(x.linea) };
}
export function listaNocheSinCobros<F extends { pay: string | null }, T extends { dudas: F[]; esperan: F[]; mesas: F[]; lista: F[] }>(x: T): T {
  const q = (L: F[]) => L.map((f) => ({ ...f, pay: null }));
  return { ...x, dudas: q(x.dudas), esperan: q(x.esperan), mesas: q(x.mesas), lista: q(x.lista) };
}

/* Una mesa con tarjeta en garantía: de cuánto es y cuándo se cobraría (lo acordado) sí; en qué va el cargo, qué dijo el banco y lo devuelto, no. quita: si todavía se puede quitar el cargo sin
   devolver dinero (lo decide aquí el servidor y, al ejecutar, otra vez mesa-garantia › perdonarGarantia). */
export function mesaSinCobros<G extends { st: string; causa: unknown; razon: unknown; devuelto: number; tarjeta: string; cobraDesde: unknown }, T extends { gar: G | null; tl: { cobro?: true }[] }>(x: T): T {
  const g = x.gar;
  return { ...x, gar: g && { ...g, st: "nodicho", quita: ["due", "disputed", "charging"].includes(g.st), causa: null, razon: null, devuelto: 0, tarjeta: "", cobraDesde: null }, tl: x.tl.filter((e) => !e.cobro) };
}

/* Lo que se le contesta cuando algo no se pudo y el motivo es del cobro: qué hacer, sin decir qué pasó con la tarjeta. */
const DEL_COBRO = /stripe|tarjeta|\bbanco\b|disputa|retenid|retenci[oó]n|se (?:liber|solt)ó (?:el depósito|la matrícula)|reembols|cobr|su dinero/i;
export const SIN_CONFIRMAR: Bi = { es: "Ahora mismo no se puede: el pago no está confirmado. Vuelve a intentarlo en unos minutos; si sigue igual, avísale al dueño o a quien lleva «Cobros».", en: "This cannot be done right now: the payment is not confirmed. Try again in a few minutes; if it stays the same, let the owner or whoever handles “Payouts” know." };
const hablaDelCobro = (s: string) => DEL_COBRO.test(s.replace(/«Cobros[^»]*»|permiso de Cobros|^Escribe cuánto se cobra/g, "")), primera = (s: string) => s.split(/(?<=\.)\s/)[0]!;
/* Si la primera frase no habla del cobro («Ya no está apartada: no la entregues.»), queda ella; si el mensaje dice con qué botón seguir, se dice; si no, el texto de siempre. */
export function mensajeSinCobros(x: Bi): Bi {
  // «venció y se liberó el depósito.»: lo que pasó (venció) se dice; lo del depósito se corta.
  const m = { es: x.es.replace(/ y se (?:liber|solt)ó (?:el depósito|la matrícula)(?=\.)/, ""), en: x.en.replace(/ and the (?:deposit|fee) was released(?=\.)/, "") };
  if (!hablaDelCobro(m.es)) return m.es === x.es ? x : m; // el mismo objeto si no cambió: quien llama lo compara
  if (!hablaDelCobro(primera(m.es))) return { es: primera(m.es), en: primera(m.en) };
  const es = m.es.match(/\busa («[^»]+»)/i)?.[1], en = m.en.match(/\buse (“[^”]+”)/i)?.[1];
  return es && en ? { es: `El pago no está confirmado, así que no se puede aceptar. Usa ${es}: el cliente puede pedirlo otra vez.`, en: `The payment is not confirmed, so it cannot be accepted. Use ${en}: the client can request it again.` } : SIN_CONFIRMAR;
}

/* S-151 · Un evento: lo vendido, los precios, el aforo y quién compró sí se ven; lo cobrado, la comisión, lo devuelto y lo que llega, no. Los pagos por fecha ni se leen. */
export function ventasSinCobros<T extends { dinero: unknown; compradores: { devuelto: number | null; estado: unknown }[] }>(x: T): T {
  return { ...x, dinero: null, compradores: x.compradores.map((b) => ({ ...b, devuelto: null, estado: null })) };
}
/* Lo de después de comprar: cortesías y transferencias sí; las devoluciones no, y de una ayuda no se dice qué pasó con su pago. */
export const despuesSinCobros = <T extends { devoluciones: unknown[]; ayudas: { motivo: string }[] }>(x: T): T => ({ ...x, devoluciones: [], ayudas: x.ayudas.map((a) => ({ ...a, motivo: "" })) });
/* Los cambios del evento: las fechas y cuánta gente va; ni lo cobrado de cada una ni lo que se devolvió al cancelar. */
export function cambiosSinCobros<T extends { fechas: { monto: number | null }[]; cancelacion: { st: string; ordenes: number; devuelto: number | null; pendientes: number } | null }>(x: T): T {
  return { ...x, fechas: x.fechas.map((f) => ({ ...f, monto: null })), cancelacion: x.cancelacion && { ...x.cancelacion, st: "done", ordenes: 0, devuelto: null, pendientes: 0 } };
}
/* S-151 · El detalle de un envío: los tramos y cómo van, sin lo que costó cada viaje. Lo que se le cobra al cliente por el trabajo y el valor declarado son del encargo y se quedan. */
export const envioSinCobros = <T extends { tramos: { precioCents: number | null }[] }>(x: T): T => ({ ...x, tramos: x.tramos.map((t) => ({ ...t, precioCents: null })) });

/* La respuesta de una acción: sin Cobros, solo que se hizo. La pantalla dice entonces algo neutro (cobros-permiso › segunCobros), nunca que se cobró ni que se soltó.
   neutro: lo que sí hay que decirle aunque no lleve Cobros (que el pedido se cerró, o por qué no se pudo), ya sin lo del dinero. */
export function respuestaSegunCobros<R extends { ok: boolean }>(a: { kind: string; partes: readonly string[] }, r: R, neutro?: Bi): R {
  if (llevaCobros(a)) return r;
  if (!r.ok) { const m = neutro ?? ("mensaje" in r && r.mensaje ? mensajeSinCobros(r.mensaje as Bi) : null); return m ? { ...r, mensaje: m } : r; }
  const { soltada: _s, cobro: _c, monto: _i, devolucion: _d, dinero: _n, dicho: _h, mensaje: _m, ...x } = r as R & { soltada?: unknown; cobro?: unknown; monto?: unknown; dicho?: unknown; devolucion?: unknown; dinero?: unknown; mensaje?: unknown };
  return { ...x, ...(neutro ? { mensaje: neutro } : {}) } as unknown as R;
}

/* C-10 · La comida por semana: sin decir qué pagos faltan. */
export const semanaSinCobros = <T extends { porCobrar: number }>(x: T): T => ({ ...x, porCobrar: 0 });
export const semanasSinCobros = <T extends { semanas: { porCobrar: number }[] }>(x: T): T => ({ ...x, semanas: x.semanas.map(semanaSinCobros) });
