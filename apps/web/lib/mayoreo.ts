import { yaEraDeOtro } from "./de-quien";
import { FOTO_ITEM } from "./foto-se-ve";
import "server-only";
import { ABIERTO_MIN, PISO_RELOJ } from "./plazo-negocio";
import { topePersona } from "./tope-persona";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { anotarDevolucionPago, bajarLoRetenido, devDeLaLlave, ejecutarDevolucionPago, registrarRetencion, retenerPedido, soltarSuelta, tarjetaDe, type Retenida } from "./cobros";
import { guardia } from "./guardia-retencion";
import { cfgSql } from "./config";
import { VENTA_DE_HOY, YA_ERA_DE_OTRO } from "./de-quien-sql";
import { CONTROL_OK } from "./visible-publico";
import { db, tx, type AlGuardar } from "./db";
import { dineroAlCancelar, type DevCancelar } from "./devolucion-cancelar";
import { diasEspeciales, rangosDia, type Semana } from "./dias-especiales";
import { sinTasa, usd } from "./dinero-comun";
import { cajasVuelven, cancelarEncargo, cancelarEncargoNegocio, encargoDicho, puedeCancelar } from "./encargos";
import { avisarEncargoCanceladoNegocio, avisarEncargoNuevo, avisarEncargoVencido, avisarPasoEncargo, cancelarEncargoCliente, terminarAceptar, type CobroEncargo } from "./encargos-ciclo";
import { diaTexto, FRANJA_MIN, franjaTexto, horaPared, horasDeEntrega, horasDeRecogida, horaTexto, masDias, momentoTexto } from "./encargos-comun";
import { diaReal } from "./fecha-real";
import { cobrarAntesDeSalir } from "./encargo-salida";
import { reglaCargos } from "./margenes";
import { cargosDe, reglaVistaVale, type ReglaCargos } from "./margenes-calculo";
import { CAJAS_MAX, cambioDeHora, comisionMayor, devolucionDeFalta, empaqueTexto, estadoMayoreo, faltaMinimo, impuestoSeguro, MOTIVOS_CANCELAR, porUnidad, precioCaja, sumar, type Comprador, type Escalon, type EstadoMayoreo, type FormaLocal } from "./mayoreo-comun";
import { elegirOpciones, GRUPOS_MERC_SQL, gruposMerc, opcionesDeLinea, sinOpciones, type ElegidaMerc, type GrupoMerc, type OpcionLinea } from "./merc-opciones";
import { AGOTADO_SQL, QUEDAN_SQL } from "./menu";
import { notaLinea } from "./nota-linea";
import { DETALLES_PARA_NEGOCIO, VE_AL_CLIENTE, VE_LA_CASA } from "./lugar-pedido";
import { textoParteFuera } from "./partes-vivas";
import { base, dirEntrega, topeFree } from "./pedir";
import { EFECTIVA_SQL, SIN_LISTO_SQL } from "./pedido-tarde-comun";

/* P-3 (plan docs/diseno/plan/productos-p3.md, «Los cambios de la revisión») · Mayoreo: el mayorista (NEG-MERC-17) vende por caja.
   - Un pedido de mayoreo es un pedido del mercado (M-…) con operations.mayoreo y su fila en operation_encargos: el ciclo del dinero (cobrar al aceptar, el «no» de
     la tarjeta, reintentar, cancelar, devolver, los barridos) es el de los encargos (lib/encargos-ciclo.ts, lib/encargos.ts). Aquí va lo propio: el precio por
     escalón, el mínimo, las fechas, «Tengo menos», lo que faltó, los pasos a mano y los datos de la factura.
   - Precio, escalón, oferta, impuesto, mínimo, envío, cargos y comisión salen de la base. Lo que la persona vio (el precio de cada línea y el total) solo se
     compara: si no coincide, no se pide ni se retiene.
   - Candados: primero el cobro (payments), después la operación, siempre (tomar()).
   - DF · Con menos cajas el cargo de servicio baja con ellas (cargos_de_lo_recibido, 0557) y nunca sube; lo que falta después de cobrar no lo mueve.
   - operations.total_cents es lo que se pidió y no cambia; con menos cajas, lo que se cobra es details.est_cents (solo baja) y payments.amount_cents.
   - Lo lleva el mayorista: nunca un repartidor ni DoorDash (la base lo rechaza). Guardián mayoreoPrecioDeLaBase. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const NUM = /^M-\d{1,10}$/, ID = /^\d{1,18}$/, NEG = /^[a-z0-9-]{1,80}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NO_ES = no("Ese pedido no existe.", "That order does not exist.");
const CAMBIO = no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
/* Se pide con 3 horas o más de adelanto: el mayorista contesta hasta 2 horas antes y, si tiene menos, el cliente decide hasta 1 hora antes. */
export const ADELANTO_MIN = 180;

/* Lo que rechaza la base, en palabras. null = no es de mayoreo (sigue siendo un error). */
const BASE: Record<string, Bi> = {
  mayoreo_restringido: { es: "El alcohol, el tabaco y otros artículos restringidos no van al por mayor en To’Latino.", en: "Alcohol, tobacco and other restricted items are not sold wholesale on To’Latino." },
  mayoreo_no_es_caja: { es: "Un producto de tu pedido ya no se vende por caja. Revisa tu pedido.", en: "An item in your order is no longer sold by the case. Check your order." },
  mayoreo_tope: { es: "Este pedido pasa del tope para pagar con tarjeta.", en: "This order is over the card limit." },
  mayoreo_cobro: { es: "El cobro de la tarjeta sigue pendiente: el pedido todavía no puede salir ni entregarse. Prueba de nuevo en un momento.", en: "The card charge is still pending: the order cannot leave or be handed over yet. Try again in a moment." },
  mayoreo_negocio: { es: "El mayoreo es para negocios de Mayoristas.", en: "Wholesale is for Wholesaler businesses." },
  mayoreo_peso: { es: "Lo que va por peso, por talla o en plan de pagos no se vende por caja.", en: "Items sold by weight, by size or on layaway cannot be sold by the case." },
  mayoreo_dia: { es: "Para venderlo por caja, el producto lleva existencias fijas, no «cantidad por día».", en: "To sell it by the case, the item needs fixed stock, not a daily quantity." },
  mayoreo_escalon: { es: "El precio por cantidad tiene que ser menor que el de una caja.", en: "The quantity price must be lower than the price of one case." },
  mayoreo_comision: { es: "La comisión del negocio cambió mientras enviabas. Revisa y envía otra vez.", en: "The business’s fee changed while you were sending. Check and send again." },
  mayoreo_plazo: { es: "Ya no da tiempo a que el mayorista conteste. Elige otro día u otra hora.", en: "There is no longer time for the wholesaler to answer. Choose another day or time." },
  mayoreo_pago: { es: "Un pedido con entrega se paga con tarjeta en To’Latino.", en: "A delivery order is paid by card on To’Latino." },
  mayoreo_sube: { es: "Después de pedir, las cajas y el total solo pueden bajar, y antes de aceptar el pedido.", en: "After ordering, the cases and the total can only go down, and only before the order is accepted." },
  mayoreo_fijo: { es: "Eso no cambia en un pedido ya enviado. Actualiza la pantalla.", en: "That cannot change on an order already sent. Refresh the screen." },
  mayoreo_aceptado: { es: "Este pedido ya está aceptado: anota lo que falte con «Faltó algo».", en: "This order is already accepted: record what is missing with “Something was missing”." },
  mayoreo_linea: { es: "La cuenta de un producto cambió. Revisa tu pedido y envíalo otra vez.", en: "The amount for an item changed. Check your order and send it again." },
  mayoreo_aparte: { es: "Lo que se vende por caja va en su propio pedido al por mayor.", en: "Items sold by the case go in their own wholesale order." },
  mayoreo_reparto: { es: "Un pedido al por mayor lo lleva el mayorista, no un repartidor.", en: "A wholesale order is delivered by the wholesaler, not by a driver." },
  encargo_entrega: { es: "Con entrega, el pedido va con tarjeta y con la dirección completa.", en: "For delivery, the order needs a card and the full address." },
  mayoreo_escalon_min: { es: "El primer precio por cantidad va por encima del mínimo de cajas.", en: "The first quantity price must be above the minimum number of cases." },
};
const CAMBIO_ALGO: Bi = { es: "Cambió algo de este pedido. Revísalo y envía otra vez.", en: "Something about this order changed. Check it and send again." };
export function errorMayoreo(e: unknown): Bi | null {
  const x = e as { hint?: string; constraint?: string };
  return (x?.hint && BASE[x.hint]) || (x?.constraint === "item_mayoreo_escalones" ? { es: "Con más cajas, el precio de cada una tiene que bajar.", en: "With more cases, the price of each one has to go down." } : /^(mayoreo|encargo)_/.test(x?.hint ?? "") ? CAMBIO_ALGO : null);
}
/* Un rechazo de la base se contesta con sus palabras; cualquier otro error sigue siendo un error. */
const conTexto = async <T extends { ok: boolean }>(f: () => Promise<T>): Promise<T | No> => { try { return await f(); } catch (e) { const m = errorMayoreo(e); if (m) return { ok: false, msg: m }; throw e; } };

/* ── Las reglas del negocio ── */
export type EstadoMayorista = "confirmado" | "pendiente" | "quitada";
export type AjustesMayoreo = { on: boolean; minimo: number; soloNegocios: boolean; app: boolean; efectivo: boolean; tarjetaLocal: boolean };
export type ReglasMayoreo = AjustesMayoreo & { esMayorista: boolean; disponible: boolean; ciudad: string; estado: string | null; tz: string; tope: number; responderH: number; diasMax: number; cancelarH: number; confirmacion: EstadoMayorista | null; bp: number /* la comisión de un pedido hecho ahora */; bpConfirmado: number /* la que paga con la confirmación */; ahora: string };
export async function reglasMayoreo(c: Q, negocio: string): Promise<ReglasMayoreo | null> {
  if (!NEG.test(negocio)) return null;
  return (await c.query<ReglasMayoreo>(
    `select coalesce(s.enabled, false) as on, coalesce(s.min_cents, 0) as minimo, coalesce(s.solo_negocios, false) as "soloNegocios", coalesce(s.paga_app, true) as app, coalesce(s.local_efectivo, true) as efectivo,
            coalesce(s.local_tarjeta, false) as "tarjetaLocal", es_mayorista(b.id) as "esMayorista", flag_en_ciudad('mercados.mayoreo', b.city_id) as disponible, b.city_id as ciudad, ci.state as estado, ci.timezone as tz,
            ${cfgSql("mayoreo_tope_cents")}::int as tope, ${cfgSql("mayoreo_responder_h")}::int as "responderH", ${cfgSql("mayoreo_dias_max")}::int as "diasMax", ${cfgSql("mayoreo_cancelar_h")}::int as "cancelarH",
            mayorista_estado(b.id) as confirmacion, mayoreo_comision_bp(b.id) as bp, mayoreo_comision_de(b.id, true) as "bpConfirmado", to_char(now() at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as ahora
       from businesses b join cities ci on ci.id = b.city_id left join mayoreo_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0] ?? null;
}
/* S-89 (docs/diseno/plan/s89-mayoreo.md, regla 10) · Quien dejó sin recoger varios pedidos al por mayor (Configuración: 3 en 90 días): cuántos fueron. 0 = no llega. Lo ve quien compra antes de
   enviar y el mayorista antes de aceptar, que tiene que decir que lo sabe. Solo el número: ni con qué mayorista ni qué era. */
export type SinRecogerAntes = { veces: number; dias: number };
export async function sinRecogerAntes(c: Q, userId: string): Promise<SinRecogerAntes | null> {
  const x = (await c.query<SinRecogerAntes & { tope: number }>(`select count(o.id)::int as veces, z.dias, z.tope from (select ${cfgSql("mayoreo_no_recogido_dias")}::int as dias, ${cfgSql("mayoreo_no_recogido_veces")}::int as tope) z
      left join operations o on o.user_id = $1::uuid and o.mayoreo and o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and o.cancelled_at > now() - make_interval(days => z.dias) group by z.dias, z.tope`, [userId])).rows[0]!;
  return x.veces >= x.tope ? { veces: x.veces, dias: x.dias } : null;
}
const FALTA_SABER = (x: SinRecogerAntes) => no(`Este cliente dejó sin recoger ${x.veces} pedidos al por mayor en ${x.dias} días. Dinos que lo sabes antes de aceptar.`, `This customer left ${x.veces} wholesale orders uncollected in ${x.dias} days. Confirm you know before accepting.`);
const vende = (r: ReglasMayoreo | null): r is ReglasMayoreo => !!r && r.on && r.esMayorista && r.disponible;

/* ── Los días y las horas: de hoy a los días de Configuración, con el horario, los días especiales y el cupo por franja del mercado ── */
export type DiaMayoreo = { fecha: string; recoger: string[]; entrega: string[] };
type Base = NonNullable<Awaited<ReturnType<typeof base>>>;
async function dias(c: Q, r: ReglasMayoreo, b: Base): Promise<DiaMayoreo[]> {
  const [hoy = "", h = "00:00"] = r.ahora.split(" "), ya = Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const H = (await c.query<Semana[number]>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [b.id])).rows;
  const de = await diasEspeciales(c as PoolClient, b.id, masDias(hoy, -1), r.diasMax + 2);
  const cap = (await c.query<{ n: number }>(`select slot_cap as n from retail_settings where business_id = $1`, [b.id])).rows[0]?.n ?? 6;
  const U = (await c.query<{ d: string; v: string; mode: string; n: number }>(
    `select (o.scheduled_at at time zone $2)::date::text as d, to_char(o.scheduled_at at time zone $2, 'HH24:MI') as v, o.mode, count(*)::int as n from operations o
      where o.business_id = $1 and o.kind = 'market_order' and o.status in ('pending', 'confirmed') and o.scheduled_at > now() - interval '1 hour' group by 1, 2, 3`, [b.id, r.tz])).rows;
  const out: DiaMayoreo[] = [];
  for (let i = 0; i <= r.diasMax; i++) {
    const f = masDias(hoy, i), R = rangosDia(H, de, f), A = rangosDia(H, de, masDias(f, -1)), salto = cambioDeHora(r.tz, new Date(), f);
    const cabe = (modo: string) => (m: number) => i * 1440 + m - ya - salto >= ADELANTO_MIN && !(i === 0 && b.cerrado) && (U.find((u) => u.d === f && u.v === horaTexto(m) && u.mode === modo)?.n ?? 0) < cap;
    out.push({ fecha: f, recoger: b.pickup ? horasDeRecogida(R, A).filter(cabe("pickup")).map(horaTexto) : [], entrega: b.delivery ? horasDeEntrega(R, A, b.travel_min, b.last_delivery_min).filter(cabe("delivery")).map(horaTexto) : [] });
  }
  return out;
}

/* ── Los productos por caja, con el precio de la base ── */
type Fila = { id: string; name: Bi; lista: number; oferta: number | null; tax: number | null /* sin tasa: no se vende */; foto: string | null; stk: string; left: number; puede: boolean; g: unknown; empaque: string; trae: number; unidad: Bi; sueltas: boolean; min: number; escalones: Escalon[] };
const leerCajas = async (c: Q, negocio: string, tz: string, userId: string | null, ids: string[] | null) => (await c.query<Fila>(
  `select i.id::text, i.name, i.price_cents as lista, oferta_precio(i.id, $3::uuid) as oferta, tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id))::float as tax, ${FOTO_ITEM("i")} as foto,
          i.stock_mode as stk, ${QUEDAN_SQL("i", "$2")} as left,
          (i.sell and not i.in_store_only and i.status = 'live' and i.stock_mode <> 'day' and i.age_min = 0 and i.alcohol_class is null and i.restricted is null and not ${AGOTADO_SQL("i", "$2")}) as puede,
          ${GRUPOS_MERC_SQL("i")} as g, m.empaque, m.trae::float as trae, m.unidad, m.sueltas, m.min_cajas as min, m.escalones
     from items i join item_mayoreo m on m.item_id = i.id and m.enabled
    where i.business_id = $1 and i.module = 'shop' and i.removed_at is null and ${CONTROL_OK("i")} and ($4::bigint[] is null or i.id = any($4::bigint[])) order by i.sort, i.id limit 300${ids ? " for update of i" : ""}`, [negocio, tz, userId, ids])).rows;

export type CajaVista = { id: string; nombre: Bi; foto: string | null; cents: number; oferta: number | null; was: number | null /* el precio de siempre, solo cuando la oferta en vivo lo baja */; escalones: Escalon[]; porUnidad: number; empaque: string; trae: number; unidad: Bi; sueltas: boolean; min: number; tax: number | null;
  quedan: number | null; puede: boolean; grupos: GrupoMerc[] };
export type CatalogoMayoreo = { negocio: { id: string; nombre: string; dir: string }; minimo: number; minimoEntrega: number; soloNegocios: boolean; tieneComprador: boolean; tope: number; lleno: boolean /* Gratis que llegó a su tope del mes: las cajas se ven y no se arma un pedido que se va a rechazar */; productos: CajaVista[]; dias: DiaMayoreo[];
  formas: { tarjeta: boolean; efectivo: boolean; tarjetaLocal: boolean }; recoger: boolean; entrega: { on: boolean; fee: number; gratis: number; motivo: Bi | null; dir: { id: string; label: string; street: string } | null }; cargos: ReglaCargos; responderH: number; cancelarH: number; tz: string /* la del mayorista: las horas de la franja son suyas */; sinRecoger: SinRecogerAntes | null };
/* Lo que necesita la ficha del mayorista y su carrito. null = ese negocio no vende al por mayor ahora. */
export async function catalogoMayoreo(negocio: string, userId: string | null): Promise<CatalogoMayoreo | null> {
  const c = db(), r = await reglasMayoreo(c, negocio);
  if (!vende(r)) return null;
  const b = await base(c, negocio);
  if (!tomaPedidos(b)) return null;
  const L = await leerCajas(c, negocio, r.tz, userId, null), T = await tarjetaDe(negocio), E = userId && b.delivery ? await entrega(c, userId, b, r, null) : null;
  const comp = userId ? await compradorDe(userId) : null, t = b.plan === "pro" ? null : await topeFree(c, b.id, b.mes, "market_order"), lleno = !!t && t.usados >= t.cap; // la misma cuenta que al enviar
  return {
    lleno,
    negocio: { id: b.id, nombre: b.name, dir: b.casa ? "" : b.address ?? "" }, minimo: r.minimo, minimoEntrega: Math.max(r.minimo, b.min_order_cents), soloNegocios: r.soloNegocios, tieneComprador: !!comp && (!r.soloNegocios || !!comp.giro), tope: r.tope,
    productos: L.map((x) => { const grupos = gruposMerc(x.g), p = precioCaja(x.lista, x.escalones, x.min, x.oferta).cents;
      return { id: x.id, nombre: x.name, foto: x.foto, cents: x.lista, oferta: x.oferta != null && x.oferta < x.lista ? x.oferta : null, was: x.oferta != null && x.oferta < x.lista ? x.lista : null, escalones: x.escalones, porUnidad: porUnidad(p, x.trae), empaque: x.empaque, trae: x.trae, unidad: x.unidad, sueltas: x.sueltas, min: x.min, tax: x.tax,
        quedan: x.stk === "none" ? null : x.left, puede: x.puede && x.tax !== null && !sinOpciones(grupos) && (x.stk === "none" || x.left >= x.min) && !lleno, grupos }; }),
    dias: await dias(c, r, b), formas: { tarjeta: r.app && T.on, efectivo: r.efectivo, tarjetaLocal: r.tarjetaLocal }, recoger: b.pickup,
    entrega: { on: b.delivery && r.app && T.on, fee: b.fee_cents, gratis: b.free_over_cents, motivo: E && !E.ok ? E.msg : null, dir: E?.ok ? { id: E.dir.id, label: E.dir.label, street: E.dir.street } : null },
    cargos: await reglaCargos(c, r.ciudad), responderH: r.responderH, cancelarH: r.cancelarH, tz: r.tz, sinRecoger: userId ? await sinRecogerAntes(c, userId) : null,
  };
}
const tomaPedidos = (b: Base | null): b is Base => !!b && b.cat === "NEG-MERC" && (b.mods ?? []).includes("pedidos") && !(b.off ?? {}).menu && !(b.off ?? {}).pedidos;

/* La dirección: en el mapa, dentro de la zona y en el mismo estado que el mayorista. En otro estado, solo recoger. */
type Dir = NonNullable<Awaited<ReturnType<typeof dirEntrega>>>;
async function entrega(c: Q, userId: string, b: Base, r: ReglasMayoreo, id: string | null): Promise<{ ok: true; dir: Dir } | No> {
  const d = await dirEntrega(c as PoolClient, userId, b.id, b.zone_mi, id);
  if (!d || (id && d.id !== id)) return no("Agrega la dirección a donde te lo llevan.", "Add the address to deliver to.");
  if (d.mi == null) return no("No encontramos tu dirección en el mapa. Revísala en Mis direcciones, o recoge en el local.", "We couldn't find your address on the map. Check it in My addresses, or pick up at the store.");
  const est = (await c.query<{ e: string | null }>(`select coalesce(a.state, ci.state) as e from user_addresses a left join cities ci on ci.id = a.city_id where a.id = $1::uuid and a.user_id = $2::uuid`, [d.id, userId])).rows[0]?.e ?? null;
  if (!est) return no("A tu dirección le falta el estado. Complétala en Mis direcciones, o recoge en el local.", "Your address is missing its state. Complete it in My addresses, or pick up at the store.");
  if (!r.estado || est !== r.estado) return no("Tu dirección queda en otro estado: este pedido se recoge en el local.", "Your address is in another state: this order is picked up at the store.");
  if (!d.dentro) return no(`Tu dirección queda a ${d.mi} mi y el mayorista lleva hasta ${b.zone_mi} mi. Recoge en el local.`, `Your address is ${d.mi} mi away and the wholesaler delivers up to ${b.zone_mi} mi. Pick up at the store.`);
  return { ok: true, dir: d };
}

/* ── Quien compra: los datos de su negocio, solo suyos ── */
export async function compradorDe(userId: string): Promise<Comprador | null> {
  return UUID.test(userId) ? (await qAcceso<Comprador>({ usuario: userId }, `select nombre, giro, telefono, calle, ciudad, estado, zip from compradores where user_id = $1::uuid`, [userId])).rows[0] ?? null : null;
}
const linea = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max + 1) : "");
export async function guardarComprador(userId: string, x: unknown): Promise<{ ok: true } | (No & { campo?: keyof Comprador })> {
  const v = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, mal = (campo: keyof Comprador, es: string, en: string) => ({ ...no(es, en), campo });
  const nombre = linea(v.nombre, 80), giro = linea(v.giro, 60), calle = linea(v.calle, 120), ciudad = linea(v.ciudad, 60), estado = linea(v.estado, 2).toUpperCase(), zip = linea(v.zip, 5), t = linea(v.telefono, 20).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (nombre.length < 2 || nombre.length > 80) return mal("nombre", "Escribe el nombre de tu negocio (2 a 80 letras).", "Enter your business name (2 to 80 characters).");
  if (giro && (giro.length < 2 || giro.length > 60)) return mal("giro", "Di qué hace tu negocio en 2 a 60 letras.", "Say what your business does in 2 to 60 characters.");
  if (t && !/^[2-9]\d{9}$/.test(t)) return mal("telefono", "Revisa el teléfono: 10 números.", "Check the phone: 10 digits.");
  if (calle.length < 4 || calle.length > 120) return mal("calle", "Escribe la dirección de tu negocio.", "Enter your business address.");
  if (ciudad.length < 2 || ciudad.length > 60) return mal("ciudad", "Escribe la ciudad.", "Enter the city.");
  if (!/^[A-Z]{2}$/.test(estado)) return mal("estado", "Elige el estado.", "Choose the state.");
  if (!/^\d{5}$/.test(zip)) return mal("zip", "El código postal son 5 números.", "The ZIP code is 5 digits.");
  await qAcceso({ usuario: userId }, `insert into compradores (user_id, nombre, giro, telefono, calle, ciudad, estado, zip) values ($1::uuid, $2, nullif($3, ''), $4, $5, $6, $7, $8)
    on conflict (user_id) do update set nombre = excluded.nombre, giro = excluded.giro, telefono = excluded.telefono, calle = excluded.calle, ciudad = excluded.ciudad, estado = excluded.estado, zip = excluded.zip, updated_at = now()`,
    [userId, nombre, giro, t ? `+1${t}` : null, calle, ciudad, estado, zip]);
  return { ok: true };
}

/* «Quitar mis datos»: se borra lo guardado para los próximos pedidos. Lo que ya va en un pedido se queda en ese pedido (su factura). */
export async function quitarComprador(userId: string): Promise<{ ok: true }> {
  if (UUID.test(userId)) await qAcceso({ usuario: userId }, `delete from compradores where user_id = $1::uuid`, [userId]);
  return { ok: true };
}

/* ── Enviar el pedido ── */
export type LineaMayoreoIn = { item: string; q: number; visto: number /* centavos de UNA caja que vio, con sus opciones: solo se compara */; ch?: Record<string, number[]>; k?: Record<string, string[]>; c?: Record<string, number[]>; nota?: string };
export type MayoreoIn = { negocio: string; clave: string; lineas: LineaMayoreoIn[]; modo: "pickup" | "delivery"; fecha: string; hora: string; pago: { tipo: "tarjeta"; pm: string } | { tipo: "local"; forma: FormaLocal }; direccion?: string | null;
  regla: string | null /* la regla de cargos que vio */; total: number /* el total que vio: solo se compara */; ordenCompra?: string; nota?: string };
export type MayoreoOut = { ok: true; numero: string } | (No & { linea?: number; precio?: { item: string; cents: number }[]; total?: number; fecha?: true; tarjeta?: true; comprador?: true; entrar?: true; cargos?: true; verificar?: import("./pagos/pasarela").Verificar });
class Alto extends Error { constructor(readonly r: Exclude<MayoreoOut, { ok: true }>) { super("mayoreo"); } }
const alto = (es: string, en: string, x: Partial<Omit<Exclude<MayoreoOut, { ok: true }>, "ok" | "msg">> = {}): never => { throw new Alto({ ...no(es, en), ...x }); };

export async function crearPedidoMayoreo(userId: string, p: MayoreoIn, entorno: string): Promise<MayoreoOut> {
  if (!p || typeof p !== "object" || !NEG.test(String(p.negocio ?? ""))) return no("Ese mayorista no existe.", "That wholesaler does not exist.");
  if (typeof p.clave !== "string" || !UUID.test(p.clave)) return no("No se pudo enviar. Prueba de nuevo.", "Could not send. Try again.");
  const lineas = Array.isArray(p.lineas) ? p.lineas.slice(0, 31) : [];
  if (!lineas.length) return no("Tu pedido está vacío.", "Your order is empty.");
  if (lineas.length > 30) return no("Tu pedido tiene demasiadas líneas.", "Your order has too many lines.");
  const modo = p.modo === "delivery" ? "delivery" : "pickup", fecha = String(p.fecha ?? ""), hora = String(p.hora ?? "");
  if (!diaReal(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return { ...no("Elige el día y la hora.", "Pick the day and time."), fecha: true };
  const conTarjeta = p.pago?.tipo === "tarjeta", pm = p.pago?.tipo === "tarjeta" && /^pm_[A-Za-z0-9_]{3,80}$/.test(String(p.pago.pm ?? "")) ? p.pago.pm : null, forma = p.pago?.tipo === "local" ? p.pago.forma : null;
  if (conTarjeta && !pm) return { ...no("Elige con qué tarjeta pagas.", "Choose the card you pay with."), tarjeta: true };
  if (!conTarjeta && forma !== "efectivo" && forma !== "tarjeta") return no("Elige cómo pagas.", "Choose how you pay.");
  if (!conTarjeta && modo === "delivery") return no("La entrega se paga con tarjeta en To’Latino. Para pagar en el local, elige recoger.", "Delivery is paid by card on To’Latino. To pay at the store, choose pickup.");
  const orden = linea(p.ordenCompra, 30), nota = notaLinea(p.nota);
  if (orden && !/^[\p{L}\p{N} #./_-]{1,30}$/u.test(orden)) return no("El número de tu orden lleva hasta 30 letras y números.", "Your order number takes up to 30 letters and digits.");
  if (!nota.ok) return { ok: false, msg: nota.msg };
  const T = conTarjeta ? await tarjetaDe(p.negocio) : null;
  if (conTarjeta && !T?.on) return { ...no("Este mayorista no está cobrando con tarjeta ahora.", "This wholesaler is not taking cards right now."), tarjeta: true };
  const c = await db().connect();
  const gd = guardia(c);
  try {
    await c.query("begin");
    await ponerAcceso(c, { sistema: "mayoreo" });
    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [p.negocio]);
    const ya = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2`, [userId, p.clave])).rows[0];
    if (ya) { await c.query("rollback"); return { ok: true, numero: ya.number }; }
    { const cb = await llaveCambiada(c, userId, p.clave, "mercado", `may:${p.negocio}`); if (cb) { await c.query("rollback"); return no(cb.es, cb.en); } } // Seguridad · S-65
    const r = await reglasMayoreo(c, p.negocio), b = await base(c, p.negocio);
    if (!vende(r) || !tomaPedidos(b)) return alto("Este negocio no toma pedidos al por mayor en To’Latino ahora.", "This business is not taking wholesale orders on To’Latino now.");
    const tope = await topePersona(c, userId, b, "market_order", { conDeposito: conTarjeta }); // la persona, después del negocio y antes de los productos; con tarjeta va retenido el total
    if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }
    if (modo === "pickup" ? !b.pickup : !b.delivery) alto(modo === "pickup" ? "Este mayorista no tiene recogida ahora." : "Este mayorista no hace entregas ahora. Recoge en el local.", modo === "pickup" ? "This wholesaler has no pickup now." : "This wholesaler is not delivering now. Pick up at the store.");
    if (conTarjeta ? !r.app : forma === "efectivo" ? !r.efectivo : !r.tarjetaLocal) alto("Este mayorista no recibe esa forma de pago. Elige otra.", "This wholesaler does not take that payment method. Choose another.");
    // El mismo tope que el pedido normal (cuentan los aceptados). Solo se mira al enviar: uno ya enviado se puede aceptar aunque el mes pase del tope.
    if (b.plan !== "pro") { const t = await topeFree(c, b.id, b.mes, "market_order"); if (t.usados >= t.cap) alto("Este mayorista no toma más pedidos en línea este mes. Ve directo.", "This wholesaler takes no more online orders this month. Walk in."); }
    const comp = (await c.query<Comprador>(`select nombre, giro, telefono, calle, ciudad, estado, zip from compradores where user_id = $1::uuid`, [userId])).rows[0] ?? null;
    if (r.soloNegocios && !comp?.giro) alto("Este mayorista vende solo a negocios. Completa los datos del tuyo y sigue.", "This wholesaler sells to businesses only. Fill in yours and continue.", { comprador: true });
    const d = (await dias(c, r, b)).find((x) => x.fecha === fecha);
    if (!d || !(modo === "pickup" ? d.recoger : d.entrega).includes(hora)) alto("Esa hora ya no está. Elige otra.", "That time is no longer available. Pick another.", { fecha: true });

    // Los productos, con candado: precio, escalón, oferta e impuesto de la base. El escalón y las existencias miran TODAS las cajas del producto, sumando sus líneas.
    const ids = [...new Set(lineas.map((l) => String(l?.item ?? "")).filter((x) => ID.test(x)))], I = await leerCajas(c, b.id, r.tz, userId, ids), cajas = new Map<string, number>();
    const L: { it: Fila; q: number; unit: number; escalon: number | null; ops: ElegidaMerc[]; nota: string | null }[] = [], cambio: { item: string; cents: number }[] = [];
    for (const [n, l] of lineas.entries()) {
      const q = l?.q, it = I.find((x) => x.id === String(l?.item ?? ""));
      if (!it) return alto("Un producto de tu pedido ya no se vende por caja. Revisa tu pedido.", "An item in your order is no longer sold by the case. Check your order.", { linea: n });
      if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > CAJAS_MAX) alto(`Revisa la cantidad de «${it.name.es}»: de 1 a ${CAJAS_MAX}.`, `Check the quantity of “${it.name.en || it.name.es}”: 1 to ${CAJAS_MAX}.`, { linea: n });
      cajas.set(it.id, (cajas.get(it.id) ?? 0) + q);
    }
    for (const [n, l] of lineas.entries()) {
      const it = I.find((x) => x.id === String(l.item))!, G = gruposMerc(it.g), son = cajas.get(it.id)!, es = it.name.es, en = it.name.en || es;
      if (it.tax === null) throw new Alto({ ok: false, msg: sinTasa(it.name), linea: n }); // Porción C (regla 12) · sin tasa no se vende, y nunca se cuenta como 0
      if (!it.puede || sinOpciones(G)) alto(`«${es}» no se puede pedir ahora. Quítalo de tu pedido.`, `“${en}” cannot be ordered now. Remove it from your order.`, { linea: n });
      if (son < it.min) { const e = empaqueTexto(it.empaque, it.min); alto(`«${es}» se vende desde ${it.min} ${e.es}.`, `“${en}” is sold from ${it.min} ${e.en}.`, { linea: n }); }
      if (son > CAJAS_MAX) alto(`De «${es}» se piden hasta ${CAJAS_MAX} por pedido.`, `“${en}”: up to ${CAJAS_MAX} per order.`, { linea: n });
      if (it.stk !== "none" && it.left < son) alto(`«${es}»: solo quedan ${it.left}.`, `“${en}”: only ${it.left} left.`, { linea: n });
      const E = elegirOpciones(it.name, G, { ...l, item: it.id, ch: l.ch ?? {} });
      if (!E.ok) throw new Alto({ ok: false, msg: E.msg, linea: n });
      const x = notaLinea(l.nota);
      if (!x.ok) throw new Alto({ ok: false, msg: x.msg, linea: n });
      const pr = precioCaja(it.lista, it.escalones, son, it.oferta), unit = pr.cents + E.extra;
      if (l.visto !== unit) cambio.push({ item: it.id, cents: unit });
      L.push({ it, q: l.q, unit, escalon: pr.escalon, ops: E.ops, nota: x.nota });
    }
    const { sub, tax } = sumar(L.map((x) => ({ q: x.q, unit: x.unit, tax: x.it.tax })));
    const minimo = modo === "delivery" ? Math.max(r.minimo, b.min_order_cents) : r.minimo, falta = faltaMinimo(sub, minimo);
    if (falta) alto(`El pedido mínimo es ${usd(minimo)}: te faltan ${usd(falta)}.`, `The minimum order is ${usd(minimo)}: add ${usd(falta)}.`);
    let envio = 0, to: Record<string, unknown> | null = null;
    if (modo === "delivery") {
      const e = await entrega(c, userId, b, r, typeof p.direccion === "string" && UUID.test(p.direccion) ? p.direccion : null);
      if (!e.ok) throw new Alto(e);
      envio = b.free_over_cents && sub >= b.free_over_cents ? 0 : b.fee_cents;
      to = { label: e.dir.label, street: e.dir.street, apt: e.dir.apt, zip: e.dir.zip, mi: e.dir.mi, addressId: e.dir.id };
    }
    const RC = await reglaCargos(c, b.city), K = cargosDe(RC, sub, conTarjeta), est = sub + tax + envio + K.servicio + K.pequeno;
    if (cambio.length) alto("El precio de un producto cambió. Revisa el total antes de enviar.", "The price of an item changed. Check the total before you place the order.", { precio: cambio, total: est });
    if (conTarjeta && !reglaVistaVale(p.regla, RC.regla)) alto("El cargo de servicio cambió. Revisa el total antes de enviar.", "The service fee changed. Check the total before you place the order.", { cargos: true, total: est });
    if (p.total !== est) alto("El total cambió. Revísalo antes de enviar.", "The total changed. Check it before you place the order.", { total: est });
    // El tope se mide sobre lo que se retiene.
    if (conTarjeta && est > r.tope) alto(`Con tarjeta se paga hasta ${usd(r.tope)} por pedido y este suma ${usd(est)}. ${modo === "delivery" || !(r.efectivo || r.tarjetaLocal) ? "Quita algunas cajas." : "Quita algunas cajas o paga al recoger en el local."}`,
      `Cards take up to ${usd(r.tope)} per order and this one is ${usd(est)}. ${modo === "delivery" || !(r.efectivo || r.tarjetaLocal) ? "Remove some cases." : "Remove some cases or pay at pickup at the store."}`, { tarjeta: true });

    const num = `M-${(await c.query<{ n: string }>(`select nextval('market_seq')::text as n`)).rows[0]!.n}`;
    let ret: Awaited<ReturnType<typeof retenerPedido>> | null = null;
    if (conTarjeta) {
      ret = await retenerPedido({ negocio: b.id, cuenta: T!.cuenta!, clave: p.clave, total: est, subtotal: sub, pm: pm!, userId, numero: num, tipo: "merc", regla: RC.regla, cargos: K.servicio + K.pequeno, bp: r.bp }, c);
      if (!ret.ok) throw new Alto({ ok: false, msg: ret.mensaje, tarjeta: true });
      const suya: Retenida = { pi: ret.pi, que: { es: "Pedido al por mayor (se retuvo y no se guardó)", en: "Wholesale order (held and not saved)" }, monto: est, persona: userId, negocio: b.id, ciudad: b.city, llave: ret.llave };
      if (ret.estado === "accion") {
        // 3-D Secure: la pantalla verifica y vuelve a enviar con la misma clave.
        await c.query("rollback");
        const v = (await import("./pagos/verificacion")).pideVerificar(ret);
        if (v) return { ...no("Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía.", "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet."), tarjeta: true, ...v };
        await soltarSuelta(ret.pi, suya);
        return { ...no("Tu banco pide una verificación extra. Prueba con otra tarjeta.", "Your bank asks for an extra verification. Try another card."), tarjeta: true };
      }
      await gd.tomar(suya);
    }
    const op = (await c.query<{ id: string }>(
      `insert into operations (number, kind, mayoreo, mayoreo_bp, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, customer_note, subtotal_cents, tax_cents, total_cents, pay_mode, respond_by, answer_from, free_quota_month,
                               client_key, is_test, details, delivery_cents, service_fee_cents, small_order_fee_cents, margin_rule_id)
       select $1, 'market_order', true, $2, $3, $4, $5, 'pending', 'sent', $6, z.para, z.para, $7, $8, $9, $10, $11, pn.vence, pn.abre, $13, $14, $15, $16::jsonb, $17, $18, $19, $20::bigint
         from (select ($21::date + $22::time) at time zone $23 as para) z cross join lateral plazo_negocio($4, now(), ${ABIERTO_MIN("$12")}, least(z.para - interval '2 hours', cita_tope_envio(now())), ${PISO_RELOJ("$12")}, true) pn returning id::text`,
      [num, r.bp, b.city, b.id, userId, modo, nota.nota, sub, tax, est, conTarjeta ? "app" : "local", r.responderH, b.plan === "pro" ? null : b.mes, p.clave, entorno !== "produccion",
        JSON.stringify({ mayoreo: true, est_cents: est, ...(modo === "delivery" ? { to } : { address: b.address }), ...(forma ? { pago_local: forma } : {}) }), envio, K.servicio, K.pequeno, conTarjeta ? RC.regla : null, fecha, hora, r.tz])).rows[0]!;
    for (const x of L) {
      const l = (await c.query<{ id: string }>(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options, instructions) values ($1, $2, $3::jsonb, $4, $5, $6, round($7::numeric, 2), $7::numeric, $8::jsonb, $9) returning id::text`,
        [op.id, x.it.id, JSON.stringify({ es: x.it.name.es, en: x.it.name.en || x.it.name.es }), x.q, x.unit, x.unit * x.q, x.it.tax, JSON.stringify(x.ops), x.nota])).rows[0]!;
      await c.query(`insert into operation_line_mayoreo (line_id, operation_id, empaque, trae, unidad, lista_cents, escalon, q_pedida) values ($1::bigint, $2::bigint, $3, $4, $5::jsonb, $6, $7, $8)`,
        [l.id, op.id, x.it.empaque, x.it.trae, JSON.stringify(x.it.unidad), x.it.lista, x.escalon, x.q]);
    }
    await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo, mayoreo)
      select id, business_id, city_id, $2::date, scheduled_at - make_interval(hours => $3::int), scheduled_at - make_interval(hours => $3::int), mode, true from operations where id = $1::bigint`, [op.id, fecha, r.cancelarH]);
    if (comp || orden) await c.query(`insert into operation_comprador (operation_id, nombre, giro, telefono, calle, ciudad, estado, zip, orden_compra) values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, nullif($9, ''))`,
      [op.id, comp?.nombre ?? null, comp?.giro ?? null, comp?.telefono ?? null, comp?.calle ?? null, comp?.ciudad ?? null, comp?.estado ?? null, comp?.zip ?? null, orden]);
    if (ret?.ok) await registrarRetencion(c, { opId: op.id, userId, negocio: b.id, city: b.city, total: est, comision: ret.comision, servicio: ret.servicio, r: ret, pm: pm ?? undefined });
    for (const x of I) if (x.stk === "qty") await c.query(`update items set stock_left = greatest(0, stock_left - $2::int), updated_at = now() where id = $1::bigint`, [x.id, cajas.get(x.id) ?? 0]);
    await ev(c, op.id, "sent", "user", userId, conTarjeta ? { es: `Se retuvieron ${usd(est)}; se cobran cuando el mayorista acepte`, en: `${usd(est)} held; charged when the wholesaler accepts` } : { es: "Paga en el local al recoger", en: "Pays at the store at pickup" });
    await cerrarLlave(c, userId, p.clave, "mercado", `may:${p.negocio}`, { numero: num }); // Seguridad · S-65
    await gd.guardar();
    await avisarEncargoNuevo(num).catch(() => undefined);
    return { ok: true, numero: num };
  } catch (e) {
    await gd.fallo();
    if (e instanceof Alto) return e.r;
    const m = errorMayoreo(e);
    if (m) return { ok: false, msg: m };
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE · lo retenido ya se soltó
    throw e;
  } finally { c.release(); }
}
const ev = (c: Q, op: string, kind: string, actor: "user" | "member" | "system", quien: string | null, note: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4::uuid, $5::jsonb)`, [op, kind, actor, quien, JSON.stringify(note)]);

/* ── El candado: primero el cobro, después la operación. Lo que se mira, con la hora de después de esperar ── */
type Op = { id: string; numero: string; status: string; stage: string | null; detalle: string | null; modo: string; pago: string; uid: string; biz: string; aTiempo: boolean; enSuDia: boolean; envio: number; bp: number; est: number; hecho: Date | null };
async function tomar(c: PoolClient, numero: string, f: { negocio: string } | { userId: string } | { sistema: true }): Promise<Op | null> {
  await ponerAcceso(c, { sistema: "mayoreo" });
  const id = NUM.test(numero) ? (await c.query<{ id: string }>(`select id::text from operations where number = $1 and mayoreo and ($2::text is null or business_id = $2) and ($3::uuid is null or user_id = $3::uuid)`,
    [numero, "negocio" in f ? f.negocio : null, "userId" in f ? f.userId : null])).rows[0]?.id : null;
  if (!id) return null;
  await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update`, [id]);
  await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
  return (await c.query<Op>(
    `select o.id::text, o.number as numero, o.status, o.stage, o.status_detail as detalle, o.mode as modo, o.pay_mode as pago, o.user_id::text as uid, o.business_id as biz, o.respond_by > clock_timestamp() as "aTiempo",
            (clock_timestamp() at time zone ci.timezone)::date >= e.fecha as "enSuDia", o.delivery_cents as envio, o.mayoreo_bp as bp,
            coalesce((o.details->>'est_cents')::int, o.total_cents) as est, o.done_at as hecho
       from operations o join operation_encargos e on e.operation_id = o.id join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [id])).rows[0] ?? null;
}
type LineaDb = { id: string; nombre: Bi; q: number; unit: number; tax: number; st: string; pedida: number; propuesta: number | null; falta: number; empaque: string };
const lineasDe = async (c: Q, op: string) => (await c.query<LineaDb>(
  `select l.id::text, l.name as nombre, l.qty as q, l.unit_price_cents as unit, tasa_de_linea(l)::float8 as tax, l.status as st, m.q_pedida as pedida, m.q_propuesta as propuesta, m.q_falta as falta, m.empaque
     from operation_lines l join operation_line_mayoreo m on m.line_id = l.id where l.operation_id = $1::bigint order by l.id`, [op])).rows;
/* El total con otras cantidades: las cajas y su impuesto, el envío que ya vio y los cargos sobre lo que recibe (la base: cargos_de_lo_recibido). */
const totalCon = async (c: Q, o: Pick<Op, "id" | "envio">, L: LineaDb[], q: (l: LineaDb) => number) => {
  const s = sumar(L.map((l) => ({ q: q(l), unit: l.unit, tax: l.tax })));
  const cargos = (await c.query<{ n: number }>(`select k.servicio + k.pequeno as n from operations o cross join lateral cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, $2::int) k where o.id = $1::bigint`, [o.id, s.sub])).rows[0]!.n;
  if (cargos == null) throw new Error(`mayoreo: el pedido ${o.id} no encuentra su regla de cargos`);
  return { sub: s.sub, cargos, total: s.sub + s.tax + o.envio + cargos };
};

/* ── El mayorista ── */
export type PasoMayoreo = "aceptar" | "rechazar" | "armar" | "listo" | "salio" | "entregado";
export type PasoOut = { ok: true; cobro?: CobroEncargo } | No;
export async function pasoMayoreo(negocio: string, numero: string, paso: PasoMayoreo, actorId: string, alGuardar?: AlGuardar, sabe = false /* que sabe lo de los pedidos sin recoger */): Promise<PasoOut> {
  if (!NUM.test(numero)) return NO_ES;
  await vencerMayoreo({ numero });
  if (paso === "salio" || paso === "entregado") await cobrarAntesDeSalir({ negocio }, numero);
  let op = "";
  try {
    const r = await tx(async (c): Promise<PasoOut> => {
      const o = await tomar(c, numero, { negocio });
      if (!o) return NO_ES;
      op = o.id;
      const pon = async (status: string, stage: string | null, kind: string, t: Bi) => {
        await c.query(`update operations set status = $2, stage = $3, answered_at = case when $4 in ('aceptar', 'rechazar') then now() else answered_at end, confirmed_at = case when $4 = 'aceptar' then now() else confirmed_at end,
            ready_at = case when $4 = 'listo' then now() else ready_at end, done_at = case when $4 = 'entregado' then now() else done_at end, status_detail = case when $4 = 'entregado' then 'done' else status_detail end, updated_at = now() where id = $1::bigint`, [o.id, status, stage, paso]);
        await ev(c, o.id, kind, "member", actorId, t); await alGuardar?.(c);
        return { ok: true as const };
      };
      if (paso === "aceptar" || paso === "rechazar") {
        if (o.status !== "pending" || !o.aTiempo) return CAMBIO;
        const antes = paso === "aceptar" && !sabe ? await sinRecogerAntes(c, o.uid) : null;
        if (antes) return FALTA_SABER(antes);
        if (paso === "aceptar") return o.detalle === "menos" ? no("Ya le dijiste que tienes menos: espera su respuesta.", "You already said you have fewer: wait for their answer.")
          : pon("confirmed", "accepted", "accepted", { es: "Aceptado", en: "Accepted" });
        await cajasVuelven(c, o.id);
        return pon("declined", o.stage, "declined", { es: "El mayorista no puede", en: "The wholesaler cannot" });
      }
      if (o.status !== "confirmed") return CAMBIO;
      if (paso === "armar") return o.stage === "accepted" ? pon("confirmed", "preparing", "preparing", { es: "Armando el pedido", en: "Packing the order" }) : CAMBIO;
      if (paso === "listo") return o.stage === "accepted" || o.stage === "preparing" ? pon("confirmed", "ready", "ready", { es: "Armado", en: "Packed" }) : CAMBIO;
      if (paso === "salio") {
        if (o.modo !== "delivery" || o.stage !== "ready") return CAMBIO;
        if (!o.enSuDia) return no("Este pedido es para otro día: sale en su fecha.", "This order is for another day: it leaves on its date.");
        return pon("confirmed", "on_the_way", "on_the_way", { es: "Salió · lo lleva el mayorista", en: "Left · the wholesaler delivers it" });
      }
      if (o.stage !== (o.modo === "delivery" ? "on_the_way" : "ready")) return o.modo === "delivery" ? no("Primero márcalo «Salió».", "Mark it “Left” first.") : no("Primero márcalo armado.", "Mark it packed first.");
      return pon("done", o.modo === "delivery" ? "delivered" : "picked_up", o.modo === "delivery" ? "delivered" : "picked_up", o.modo === "delivery" ? { es: "Entregado", en: "Delivered" } : { es: "Lo recogió", en: "Picked up" });
    });
    if (!r.ok) return r;
  } catch (e) { const m = errorMayoreo(e); if (m) return { ok: false, msg: m }; throw e; }
  if (paso === "aceptar") return { ok: true, cobro: await terminarAceptar(op) };
  if (paso === "rechazar") await avisarPasoEncargo(numero, "ord_no");
  if (paso === "listo") await avisarPasoEncargo(numero, "ord_ready");
  if (paso === "salio") await avisarPasoEncargo(numero, "ord_way");
  return { ok: true };
}

/* «Tengo menos», solo al contestar y una vez: qué cajas hay de cada línea (0 = nada). El cliente ve el nuevo total y decide; sin su «sí», vence y se suelta. El
   precio de cada caja sigue siendo el que vio, aunque con menos cajas ya no alcance el escalón. */
export async function proponerMenos(negocio: string, numero: string, hay: { linea: string; q: number }[], actorId: string, alGuardar?: AlGuardar, sabe = false): Promise<{ ok: true; total: number } | No> {
  await vencerMayoreo({ numero });
  const r = await conTexto(() => tx(async (c): Promise<{ ok: true; total: number; id: string } | No> => {
    const o = await tomar(c, numero, { negocio });
    if (!o) return NO_ES;
    if (o.status !== "pending" || !o.aTiempo || o.detalle === "menos") return CAMBIO;
    const antes = sabe ? null : await sinRecogerAntes(c, o.uid); // «Tengo menos» también es aceptar: con el «sí» del cliente el pedido queda en pie
    if (antes) return FALTA_SABER(antes);
    const L = await lineasDe(c, o.id), Q = new Map((Array.isArray(hay) ? hay : []).map((x) => [String(x?.linea ?? ""), x?.q]));
    for (const k of Q.keys()) if (!L.some((l) => l.id === k)) return no("Esa línea no existe.", "That line does not exist.");
    const q = (l: LineaDb) => (Q.has(l.id) ? Q.get(l.id)! : l.pedida);
    for (const l of L) if (typeof q(l) !== "number" || !Number.isInteger(q(l)) || q(l) < 0 || q(l) > l.pedida) return no(`De «${l.nombre.es}» pidieron ${l.pedida}: pon cuántas tienes, de 0 a ${l.pedida}.`, `They ordered ${l.pedida} of “${l.nombre.en}”: enter how many you have, 0 to ${l.pedida}.`);
    if (L.every((l) => q(l) === l.pedida)) return no("Baja la cantidad de lo que no tienes, o acepta el pedido.", "Lower the quantity of what you do not have, or accept the order.");
    if (L.every((l) => q(l) === 0)) return no("Si no tienes nada de lo que pidió, contesta que no puedes.", "If you have none of it, answer that you cannot.");
    const t = (await totalCon(c, o, L, q)).total;
    for (const l of L) await c.query(`update operation_line_mayoreo set q_propuesta = $2 where line_id = $1::bigint`, [l.id, q(l)]);
    await c.query(`update operations set status_detail = 'menos', answered_at = now(), respond_by = least(now() + make_interval(hours => ${cfgSql("mayoreo_responder_h")}::int), scheduled_at - interval '1 hour'),
      details = details || jsonb_build_object('menos_cents', $2::int), updated_at = now() where id = $1::bigint`, [o.id, t]);
    await ev(c, o.id, "fewer_proposed", "member", actorId, { es: `Hay menos cajas · nuevo total ${usd(t)}`, en: `Fewer cases · new total ${usd(t)}` });
    await alGuardar?.(c);
    return { ok: true, total: t, id: o.id };
  }));
  if (!r.ok) return r;
  await avisar(r.id, "may_menos", { monto: usd(r.total) });
  return { ok: true, total: r.total };
}
/* La respuesta del cliente. «Sí»: las líneas, lo que se cobra y la comisión bajan a la vez, y se acepta y se cobra. «No»: se cancela, se suelta y vuelve al
   inventario lo que de verdad había. visto: el total nuevo que vio. */
export async function decidirMenos(userId: string, numero: string, si: boolean, visto: number): Promise<{ ok: true; cobro?: CobroEncargo; devolucion?: DevCancelar } | No> {
  if (!NUM.test(numero)) return NO_ES;
  await vencerMayoreo({ numero });
  if (!si) {
    if (!(await esMayoreo(numero))) return NO_ES;
    const r = await conTexto(() => cancelarEncargo(userId, numero, "menos")); // si la pregunta sigue abierta lo decide el motor, con la fila tomada
    if (!r.ok) return "msg" in r ? r : CAMBIO;
    await avisar(r.opId, "biz_may_menos_no", {}); await avisar(r.opId, "may_cx", { dinero: dineroAlCancelar(r.devolucion) });
    await encargoDicho(r.opId);
    return { ok: true, devolucion: r.devolucion };
  }
  const r = await conTexto(() => tx(async (c): Promise<{ ok: true; id: string } | No> => {
    await ponerAcceso(c, { sistema: "mayoreo" });
    const o = await tomar(c, numero, { userId });
    if (!o) return NO_ES;
    if (o.status !== "pending" || !o.aTiempo || o.detalle !== "menos") return CAMBIO;
    const L = await lineasDe(c, o.id), t = await totalCon(c, o, L, (l) => l.propuesta ?? l.pedida);
    if (visto !== t.total) return no("El total cambió. Revísalo y contesta otra vez.", "The total changed. Check it and answer again.");
    for (const l of L) {
      if (l.propuesta === 0) await c.query(`update operation_lines set status = 'out' where id = $1::bigint`, [l.id]);
      else if (l.propuesta != null && l.propuesta < l.q) await c.query(`update operation_lines set qty = $2, line_total_cents = unit_price_cents * $2 where id = $1::bigint`, [l.id, l.propuesta]);
    }
    await bajarLoRetenido(c, o.id, t.total, comisionMayor(t.sub, o.bp) + t.cargos, t.cargos);
    await c.query(`update operations set status = 'confirmed', stage = 'accepted', status_detail = null, confirmed_at = now(), details = details || jsonb_build_object('est_cents', $2::int), updated_at = now() where id = $1::bigint`, [o.id, t.total]);
    await ev(c, o.id, "fewer_accepted", "user", userId, { es: `Aceptó con menos cajas · ${usd(t.total)}`, en: `Accepted with fewer cases · ${usd(t.total)}` });
    return { ok: true, id: o.id };
  })).catch((e: unknown): No => { const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; throw e; }); // Decisión DE · aceptar exige a las dos partes
  if (!r.ok) return r;
  const cobro = await terminarAceptar(r.id);
  if (cobro !== "rechazada" && cobro !== "cancelado") await avisar(r.id, "biz_may_menos_ok", {});
  return { ok: true, cobro };
}

/* Lo que ya se devolvió de un cobro sin decir de qué línea era: todo menos las faltas anotadas (mfal-). p = el cobro. */
const APARTE_SQL = `coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done') and r.idem_key not like 'mfal-%'), 0)::int`;
/* Después de aceptar faltó algo: vuelve lo de esas cajas y su impuesto, una vez por línea (llave mfal-<línea>). Lo que faltó no vuelve al inventario. Si falta
   todo antes de entregar, se cancela; si ya se marcó entregado, vuelve todo lo cobrado. Nunca vuelve más de lo que sigue cobrado; y si a este pedido ya se le devolvió dinero por otro
   lado (la ayuda o el equipo, que no lo anotan por línea), quien lo marca tiene que haberlo visto (aparte: esos centavos), o se le dice y no se mueve nada. Pagando en el local no hay nada que devolver: solo baja lo que debe. */
export async function faltoMayoreo(negocio: string, numero: string, lineaId: string, cajas: number, actorId: string, alGuardar?: AlGuardar, aparte = 0): Promise<{ ok: true; monto: number; devolucion: DevCancelar | null } | No> {
  if (!ID.test(String(lineaId))) return no("Esa línea no existe.", "That line does not exist.");
  const llave = `mfal-${lineaId}`;
  const r = await conTexto(() => tx(async (c): Promise<{ ok: true; id: string; monto: number; pid: string | null; ref: string | null; que: Bi; app: boolean } | No> => {
    await ponerAcceso(c, { sistema: "mayoreo" });
    const o = await tomar(c, numero, { negocio });
    if (!o) return NO_ES;
    const viejo = o.hecho && Date.now() - o.hecho.getTime() > 7 * 86400_000;
    if (o.status !== "confirmed" && (o.status !== "done" || o.pago !== "app" || viejo)) return CAMBIO;
    // 1 ene · Ya entregado y vendido por quien tenía antes el negocio: ese dinero es suyo. En marcha sí: lo prepara y lo cuenta quien está hoy.
    if (o.status === "done" && !(await c.query<{ deHoy: boolean }>(`select ${VENTA_DE_HOY("v")} as "deHoy" from operations o cross join lateral (select o.business_id, o.id as operation_id) v where o.id = $1::bigint`, [o.id])).rows[0]?.deHoy) return no("Este pedido lo vendió el dueño anterior y el dinero es suyo: si el cliente pide ayuda, lo decide To'Latino.", "The previous owner sold this order and the money is theirs: if the customer asks for help, To'Latino decides.");
    const L = await lineasDe(c, o.id), l = L.find((x) => x.id === lineaId && x.st === "ok");
    if (!l) return no("Esa línea no existe.", "That line does not exist.");
    if (l.falta) return no("Lo que faltó de esa línea ya se anotó.", "What was missing on that line is already recorded.");
    if (typeof cajas !== "number" || !Number.isInteger(cajas) || cajas < 1 || cajas > l.q) return no(`Pon cuántas faltaron: de 1 a ${l.q}.`, `Enter how many were missing: 1 to ${l.q}.`);
    const todo = L.filter((x) => x.st === "ok").every((x) => (x.id === l.id ? cajas : x.falta) === x.q);
    if (todo && o.status !== "done") return no("Si falta todo, cancela el pedido: se le devuelve completo.", "If everything is missing, cancel the order: it is fully refunded.");
    let monto = devolucionDeFalta(l, cajas);
    const e = empaqueTexto(l.empaque, cajas), que = { es: `${cajas} ${e.es} de ${l.nombre.es}`, en: `${cajas} ${e.en} of ${l.nombre.en}` };
    let pid: string | null = null, ref: string | null = null;
    if (o.pago === "app") {
      const p = (await c.query<{ id: string; st: string }>(`select id::text, status as st from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id])).rows[0];
      if (!p || p.st === "held") return { ok: false, msg: { es: "El cobro de la tarjeta sigue pendiente. Prueba de nuevo en un momento.", en: "The card charge is still pending. Try again in a moment." } };
      // Ya entregado y no llegó nada: vuelve todo lo que sigue cobrado, con el envío y los cargos (como el mercado cuando no se vendió nada).
      if (todo) monto = (await c.query<{ n: number }>(`select cobro_queda(p.id) as n from payments p where p.id = $1::bigint`, [p.id])).rows[0]!.n;
      else {
        const z = (await c.query<{ queda: number; aparte: number }>(`select cobro_queda(p.id) as queda, ${APARTE_SQL} as aparte from payments p where p.id = $1::bigint`, [p.id])).rows[0]!;
        if (z.aparte !== aparte) return no(`A este pedido ya se le devolvieron ${usd(z.aparte)} aparte. Si fue por estas cajas, no las marques; si no, actualiza la pantalla y márcalas.`, `This order already got ${usd(z.aparte)} back separately. If it was for these cases, do not mark them; if not, refresh the screen and mark them.`);
        monto = Math.min(monto, z.queda);
      }
      const d = monto <= 0 ? null : await anotarDevolucionPago(c, { paymentId: p.id, centavos: monto, por: "business", actorId, motivo: `Faltó en el pedido ${o.numero}: ${que.es}`.slice(0, 200), idem: llave, nadieMira: true });
      if (d && !d.ok) return { ok: false, msg: d.msg };
      if (d) { pid = p.id; ref = d.id; }
    }
    await c.query(`update operation_line_mayoreo set q_falta = $2 where line_id = $1::bigint`, [l.id, cajas]);
    await ev(c, o.id, "missing", "member", actorId, { es: `Faltó: ${que.es} · ${usd(monto)}`, en: `Missing: ${que.en} · ${usd(monto)}` });
    await alGuardar?.(c);
    return { ok: true, id: o.id, monto, pid, ref, que, app: o.pago === "app" };
  }));
  if (!r.ok) return r;
  if (r.ref) await ejecutarDevolucionPago(r.ref, { nadieMira: true });
  const dev = r.pid ? await devDeLaLlave(r.pid, llave) : null;
  await avisar(r.id, "may_falta", { que: r.que, dinero: dev ? dineroAlCancelar(dev) : r.app ? { es: "Ya se te había devuelto todo lo cobrado.", en: "Everything charged had already been refunded to you." } : { es: `Pagas ${usd(r.monto)} menos al recoger.`, en: `You pay ${usd(r.monto)} less at pickup.` } }, `may_falta:${lineaId}`);
  return { ok: true, monto: r.monto, devolucion: dev };
}

/* ── Cancelar: el motor de los encargos, con la misma llave ── */
const esMayoreo = async (numero: string) => NUM.test(numero) && !!(await db().query(`select 1 from operations where number = $1 and mayoreo`, [numero])).rowCount;
export async function cancelarMayoreo(userId: string, numero: string): Promise<{ ok: true; devolucion: DevCancelar } | No> {
  if (!(await esMayoreo(numero))) return NO_ES;
  const r = await conTexto(() => cancelarEncargoCliente(userId, numero, null));
  return r.ok ? r : "msg" in r ? r : no("Este pedido ya no lo puedes cancelar desde aquí: ya lo están armando o falta muy poco. Habla con el negocio.", "You can no longer cancel this order from here: it is being packed or it is too close. Talk to the business.");
}
export async function cancelarMayoreoNegocio(negocio: string, numero: string, motivo: string, actorId: string, alGuardar?: AlGuardar): Promise<{ ok: true; devolucion: DevCancelar } | No> {
  const m = Object.hasOwn(MOTIVOS_CANCELAR, motivo) ? MOTIVOS_CANCELAR[motivo] : undefined;
  if (!m) return no("Elige por qué lo cancelas.", "Choose why you are cancelling.");
  if (!(await esMayoreo(numero))) return NO_ES;
  const r = await conTexto(() => cancelarEncargoNegocio({ negocio, numero, actorId, motivo: m.es, alGuardar }));
  if (!r.ok) return "msg" in r ? r : CAMBIO;
  await avisarEncargoCanceladoNegocio(r.opId, m, r.devolucion);
  return { ok: true, devolucion: r.devolucion };
}

/* ── Vencer: el mayorista no contestó, o el cliente no dijo que sí a menos cajas. Se suelta y vuelve lo que de verdad había ── */
export async function vencerMayoreo(f: { numero?: string } = {}): Promise<number> {
  const L = (await db().query<{ n: string }>(`select number as n from operations where kind = 'market_order' and mayoreo and status = 'pending' and respond_by <= now() and ($1::text is null or number = $1) order by respond_by, id limit 100`, [f.numero ?? null])).rows;
  let n = 0;
  if (L.length) await (await import("./barrido-uno")).cadaUno("mayoreo.vencer", L, (x) => x.n, async (x) => {
    const id = await tx(async (c) => {
      const o = await tomar(c, x.n, { sistema: true });
      if (!o || o.status !== "pending" || o.aTiempo) return null;
      await c.query(`update operations set status = 'expired', updated_at = now() where id = $1::bigint`, [o.id]);
      await cajasVuelven(c, o.id);
      await ev(c, o.id, "expired", "system", null, o.detalle === "menos" ? { es: "El cliente no contestó a tiempo", en: "The client did not answer in time" } : { es: "El mayorista no contestó a tiempo", en: "The wholesaler did not answer in time" });
      return o.id;
    });
    if (id) { n++; await avisarEncargoVencido(id); }
  });
  return n;
}

/* Los avisos que solo tiene el mayoreo; los demás los manda el ciclo de los encargos con su texto de mayoreo. */
async function avisar(opId: string, tpl: `biz_${string}`, x: import("./aviso-dinero").VarsNegocio, llave?: string): Promise<void>;
async function avisar(opId: string, tpl: `may_${string}`, x: Record<string, string | Bi>, llave?: string): Promise<void>;
async function avisar(opId: string, tpl: string, x: import("./aviso-dinero").VarsNegocio | Record<string, string | Bi>, llave = `${tpl}:${opId}`): Promise<void> {
  const o = (await db().query<{ num: string; uid: string; biz: string; negocio: string; cliente: string; fecha: string; hora: string; responde: string | null; modo: string }>(
    `select o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, coalesce(u.first_name, '') as cliente, e.fecha::text as fecha, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hora,
            to_char(o.respond_by at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as responde, o.mode as modo
       from operations o join operation_encargos e on e.operation_id = o.id join businesses b on b.id = o.business_id join users u on u.id = o.user_id join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [opId])).rows[0];
  if (!o) return;
  const v = { negocio: o.negocio, cliente: o.cliente, num: o.num, dia: diaTexto(o.fecha), hora: horaPared(o.hora), franja: franjaTexto(o.hora), ...(o.responde ? { responde: momentoTexto(o.responde) } : {}), ...x }, A = await import("./avisos");
  if (tpl.startsWith("biz_")) await A.avisarNegocio(o.biz, tpl, v, { href: `/panel/${o.biz}/hoy?det=merc:${o.num}`, ref: ["order", o.num], unaVez: llave });
  else await A.avisar(o.uid, tpl, v, { href: `/mercado/${o.num}`, ref: ["order", o.num], unaVez: llave });
}

/* ── Ver ── */
export type QuienVe = { userId: string } | { negocio: string; equipo?: boolean /* el equipo mirando el panel: sin el nombre, la dirección ni los datos de quien compra, ni las notas */ };
export type LineaMayoreo = { id: string; nombre: Bi; opciones: OpcionLinea[]; nota: string | null; empaque: string; trae: number; unidad: Bi; pedidas: number; propuestas: number | null; faltaron: number; cajas: number; unidades: number; precio: number; lista: number; escalon: number | null; porUnidad: number; total: number; impuesto: number; tax: number };
export type PagoMayoreo = { forma: "tarjeta" | "local"; local: FormaLocal | null; estado: "retenido" | "cobrado" | "suelto" | "en_local" | "nodicho" /* sin Cobros (sin-cobros) */; tarjeta: string | null; cobrado: number; devuelto: number; porDevolver: number; aparte: number /* lo devuelto o en camino que no es una falta anotada */ };
export type MayoreoVista = {
  numero: string; estado: EstadoMayoreo; modo: string; fecha: string; hora: string; responde: string | null; cancelable: { puede: boolean; hasta: string } | null; negocio: { id: string; nombre: string; dir: string; tel: string | null }; cliente: string | null; dir: { street: string; apt: string | null; zip: string } | null;
  comprador: (Partial<Comprador> & { ordenCompra: string | null }) | null; lineas: LineaMayoreo[]; subtotal: number; impuesto: number; envio: number; servicio: number; pequeno: number; total: number; totalPedido: number; totalMenos: number | null; pago: PagoMayoreo; sinRecoger: SinRecogerAntes | null /* solo mientras espera respuesta */; nota: string | null; eventos: { k: string; at: string; t: Bi }[]; sinConfirmar?: boolean /* sin Cobros: aceptado y el pago sin confirmar (sin-cobros) */ };
/* La calle de la entrega: a quien pidió, siempre; al mayorista, solo cuando toca (lib/lugar-pedido.ts); al equipo mirando el panel, nunca. */
const VE_LA_ENTREGA = `($2::uuid is not null or (not $4::boolean and ${VE_AL_CLIENTE("o")}))`;
/* El pedido, para la persona que lo hizo o para ESE mayorista. Los datos del comprador pasan por la regla de la base (operation_comprador): nadie más los lee. */
export async function vistaMayoreo(numero: string, quien: QuienVe): Promise<MayoreoVista | null> {
  if (!NUM.test(numero)) return null;
  await vencerMayoreo({ numero });
  if ("negocio" in quien && (await yaEraDeOtro(quien.negocio, numero))) return null;
  const acc = "userId" in quien ? { usuario: quien.userId } : { negocio: quien.negocio };
  const equipo = "negocio" in quien && !!quien.equipo;
  const o = (await db().query<{ id: string; status: string; stage: string | null; detalle: string | null; modo: string; fecha: string; hora: string; responde: string | null; bid: string; bname: string; addr: string | null; tel: string | null; cliente: string | null; uid: string; det: Record<string, unknown>; veTel: boolean;
    envio: number; servicio: number; pequeno: number; pedido: number; pago: string; nota: string | null }>(
    `select o.id::text, o.status, o.stage, o.status_detail as detalle, o.mode as modo, e.fecha::text as fecha, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hora, to_char(o.respond_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as responde, b.id as bid, b.name as bname,
            case when b.works_from_home and not ${VE_LA_CASA("o")} then null else b.address end as addr, b.phone as tel, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as cliente, o.user_id::text as uid, ${DETALLES_PARA_NEGOCIO("o", VE_LA_ENTREGA)} as det, ${VE_LA_ENTREGA} as "veTel",
            o.delivery_cents as envio, g.servicio, g.pequeno, o.total_cents as pedido, o.pay_mode as pago, o.customer_note as nota
       from operations o join operation_encargos e on e.operation_id = o.id join businesses b on b.id = o.business_id join users u on u.id = o.user_id join cities ci on ci.id = o.city_id cross join lateral mayoreo_cargos(o.id) g
      where o.number = $1 and o.mayoreo and ($2::uuid is null or o.user_id = $2::uuid) and ($3::text is null or o.business_id = $3)`, [numero, "userId" in quien ? quien.userId : null, "negocio" in quien ? quien.negocio : null, equipo])).rows[0];
  if (!o) return null;
  const L = (await db().query<LineaDb & { trae: number; unidad: Bi; lista: number; escalon: number | null; ops: unknown; nota: string | null }>(
    `select l.id::text, l.name as nombre, l.qty as q, l.unit_price_cents as unit, tasa_de_linea(l)::float8 as tax, l.status as st, m.q_pedida as pedida, m.q_propuesta as propuesta, m.q_falta as falta, m.empaque, m.trae::float as trae, m.unidad, m.lista_cents as lista, m.escalon, l.options as ops, l.instructions as nota
       from operation_lines l join operation_line_mayoreo m on m.line_id = l.id where l.operation_id = $1::bigint order by l.id`, [o.id])).rows;
  const lineas = L.map((l): LineaMayoreo => { const cajas = l.st === "ok" ? l.q - l.falta : 0, total = cajas * l.unit;
    return { id: l.id, nombre: l.nombre, opciones: opcionesDeLinea(l.ops), nota: equipo ? null : l.nota, empaque: l.empaque, trae: l.trae, unidad: l.unidad, pedidas: l.pedida, propuestas: l.propuesta, faltaron: l.falta, cajas, unidades: cajas * l.trae, precio: l.unit, lista: l.lista, escalon: l.escalon, porUnidad: porUnidad(l.unit, l.trae), total, impuesto: impuestoSeguro(total, l.tax), tax: l.tax }; });
  const [P, C, E] = await Promise.all([
    qAcceso<{ st: string; monto: number; dev: number; pend: number; aparte: number; tarj: string | null }>(acc, `select p.status as st, p.amount_cents as monto, p.refunded_cents as dev, case when p.card_last4 is null then null else upper(p.card_brand) || ' ·· ' || p.card_last4 end as tarj,
        (cobro_devuelto(p.id) - p.refunded_cents)::int as pend, ${APARTE_SQL} as aparte from payments p where p.operation_id = $1::bigint and p.kind = 'full' order by p.id desc limit 1`, [o.id]),
    qAcceso<Partial<Comprador> & { ordenCompra: string | null }>(acc, `select nombre, giro, case when $4::boolean then telefono end as telefono, case when $3::boolean then calle end as calle, ciudad, estado, zip, orden_compra as "ordenCompra" from operation_comprador where operation_id = $1::bigint and not $2::boolean`,
      [o.id, equipo, "userId" in quien || o.status === "confirmed" || o.status === "done", o.veTel]) /* al mayorista: el teléfono, mientras toca (lib/lugar-pedido.ts); la calle, con el pedido aceptado y después (va en la factura) */,
    db().query<{ k: string; at: string; t: Bi }>(`select kind as k, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, coalesce(note, '{"es":"","en":""}'::jsonb) as t from operation_events where operation_id = $1::bigint order by operation_events.id`, [o.id])]);
  const p = P.rows[0], cobrado = !!p && ["captured", "partially_refunded", "refunded"].includes(p.st), subtotal = lineas.reduce((a, l) => a + l.total, 0), nada = !lineas.some((l) => l.cajas > 0) /* faltó todo: tampoco debe el envío ni los cargos (mayoreo_cuenta) */, impuesto = lineas.reduce((a, l) => a + l.impuesto, 0);
  const to = o.det.to as { street?: string; apt?: string | null; zip?: string } | undefined, can = "userId" in quien && (o.status === "pending" || o.status === "confirmed") ? await puedeCancelar(db(), o.id, quien.userId) : null;
  return {
    numero, estado: estadoMayoreo(o.status, o.stage, o.detalle), modo: o.modo, fecha: o.fecha, hora: o.hora, responde: o.status === "pending" ? o.responde : null, cancelable: can && { puede: can.puede, hasta: can.hasta },
    negocio: { id: o.bid, nombre: o.bname, dir: o.addr ?? "", tel: o.tel }, cliente: equipo ? null : o.cliente, dir: !equipo && to?.street ? { street: to.street, apt: to.apt ?? null, zip: to.zip ?? "" } : null, comprador: C.rows[0] ?? null, lineas,
    subtotal, impuesto, envio: nada ? 0 : o.envio, servicio: nada ? 0 : o.servicio, pequeno: nada ? 0 : o.pequeno, total: nada ? 0 : subtotal + impuesto + o.envio + o.servicio + o.pequeno, totalPedido: o.pedido, totalMenos: o.detalle === "menos" && o.status === "pending" ? Number(o.det.menos_cents) : null,
    pago: { forma: o.pago === "app" ? "tarjeta" : "local", local: o.pago === "app" ? null : (o.det.pago_local as FormaLocal) ?? null, estado: o.pago !== "app" ? "en_local" : cobrado ? "cobrado" : p?.st === "held" ? "retenido" : "suelto", tarjeta: p?.tarj ?? null, cobrado: cobrado ? p.monto : 0, devuelto: p?.dev ?? 0, porDevolver: p?.pend ?? 0, aparte: p?.aparte ?? 0 },
    sinRecoger: o.status === "pending" ? await sinRecogerAntes(db(), o.uid) : null, nota: equipo ? null : o.nota, eventos: E.rows };
}

/* Los datos de la factura (la página y el PDF los pinta otra pieza): solo de un pedido aceptado. Del comprador lleva su nombre, su dirección y su número de orden; nunca su teléfono. La factura dice lo que se entregó, lo que faltó, lo cobrado y lo
   devuelto; lo que se paga en el local, dicho así: nunca como cobrado por To'Latino. */
export type FacturaMayoreo = { numero: string; pedido: string /* el día en que se pidió */; fecha: string /* el día en que se recoge o se entrega */; modo: MayoreoVista["modo"]; vendedor: MayoreoVista["negocio"]; comprador: { nombre: string; giro: string | null; dir: string | null; ordenCompra: string | null }; lineas: LineaMayoreo[]; subtotal: number; impuesto: number; envio: number; cargos: number; total: number; pago: PagoMayoreo; pagoTexto: Bi; cancelado: boolean };
export async function facturaMayoreo(numero: string, quien: QuienVe): Promise<FacturaMayoreo | null> {
  const v = await vistaMayoreo(numero, quien);
  if (!v || !(["aceptado", "armando", "listo", "camino", "entregado"].includes(v.estado) || (v.estado === "cancelado" && v.pago.cobrado > 0))) return null;
  const k = v.comprador, dir = k?.calle ? `${k.calle}, ${k.ciudad}, ${k.estado} ${k.zip}` : v.dir ? [v.dir.street, v.dir.apt, v.dir.zip].filter(Boolean).join(", ") : null, g = v.pago;
  const pedido = (await db().query<{ d: string }>(`select fecha_en_ciudad(o.city_id, o.sent_at)::text as d from operations o where o.number = $1 and o.mayoreo`, [v.numero])).rows[0]!.d;
  return { numero, pedido, fecha: v.fecha, modo: v.modo, vendedor: v.negocio, comprador: { nombre: k?.nombre ?? v.cliente ?? "", giro: k?.giro ?? null, dir, ordenCompra: k?.ordenCompra ?? null }, lineas: v.lineas.filter((l) => l.cajas > 0 || l.faltaron > 0),
    subtotal: v.subtotal, impuesto: v.impuesto, envio: v.envio, cargos: v.servicio + v.pequeno, total: v.total, pago: g, cancelado: v.estado === "cancelado",
    pagoTexto: g.forma === "local" ? (g.local === "tarjeta" ? { es: "Se paga con tarjeta en el local, al recoger", en: "Paid by card at the store, at pickup" } : { es: "Se paga en efectivo en el local, al recoger", en: "Paid in cash at the store, at pickup" })
      : g.estado === "cobrado" ? { es: `Cobrado ${usd(g.cobrado)} en ${g.tarjeta ?? "tarjeta"}${g.devuelto ? ` · devuelto ${usd(g.devuelto)}` : ""}`, en: `Charged ${usd(g.cobrado)} to ${g.tarjeta ?? "card"}${g.devuelto ? ` · refunded ${usd(g.devuelto)}` : ""}` }
      : { es: "Cobro de la tarjeta pendiente", en: "Card charge pending" } };
}

/* ── El panel ── */
export type FilaMayoreo = { numero: string; quien: string; estado: EstadoMayoreo; modo: string; fecha: string; hora: string; cajas: number; total: number; local: boolean; responde: string | null; sinCobrar: boolean; tarde: boolean /* S-89 · pasó su hora sin estar armado o sin salir */ };
/* Lo que espera respuesta, lo aceptado por fecha y lo entregado de los últimos 7 días. equipo: el equipo mirando el panel, sin el nombre de quien compra. */
export async function mayoreoPanel(negocio: string, equipo: boolean): Promise<FilaMayoreo[]> {
  return (await qAcceso<Omit<FilaMayoreo, "estado"> & { status: string; stage: string | null; detalle: string | null }>({ negocio },
    `select o.number as numero, case when $2::boolean then '' else coalesce((select k.nombre from operation_comprador k where k.operation_id = o.id), nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '') end as quien, o.status, o.stage, (${SIN_LISTO_SQL} and now() >= ${EFECTIVA_SQL}) as tarde, o.status_detail as detalle, o.mode as modo,
            e.fecha::text as fecha, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hora, (select coalesce(sum(case when l.status = 'ok' then l.qty - m.q_falta else 0 end), 0)::int from operation_lines l join operation_line_mayoreo m on m.line_id = l.id where l.operation_id = o.id) as cajas,
            mayoreo_debe(o.id) as total, o.pay_mode = 'local' as local, case when o.status = 'pending' then to_char(o.respond_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as responde,
            exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'held') and o.status = 'confirmed' as "sinCobrar"
       from operation_encargos e join operations o on o.id = e.operation_id join users u on u.id = o.user_id join cities ci on ci.id = o.city_id
      where e.business_id = $1 and e.mayoreo and (o.status in ('pending', 'confirmed') or o.status = 'done' and o.done_at > now() - interval '7 days' and not ${YA_ERA_DE_OTRO()})
      order by o.status = 'pending' desc, o.status = 'done', o.scheduled_at, o.id limit 200`, [negocio, equipo !== false /* sin decirlo, tampoco sale */])).rows.map(({ status, stage, detalle, ...x }) => ({ ...x, estado: estadoMayoreo(status, stage, detalle) }));
}
export type ProductoPanel = { id: string; nombre: Bi; cents: number; mayoreo: { on: boolean; empaque: string; trae: number; unidad: Bi; sueltas: boolean; min: number; escalones: Escalon[] } | null; no: Bi | null };
/* Los productos del mayorista con su caja (o por qué ese no puede ir por caja). */
export async function productosMayoreo(negocio: string): Promise<ProductoPanel[]> {
  return (await db().query<Omit<ProductoPanel, "no"> & { rest: boolean; peso: boolean; dia: boolean }>(
    `select i.id::text, i.name as nombre, i.price_cents as cents, case when m.item_id is not null then jsonb_build_object('on', m.enabled, 'empaque', m.empaque, 'trae', m.trae, 'unidad', m.unidad, 'sueltas', m.sueltas, 'min', m.min_cajas, 'escalones', m.escalones) end as mayoreo,
            (i.age_min > 0 or i.alcohol_class is not null or i.restricted is not null) as rest, coalesce(i.shop_kind, 'unid') in ('peso', 'talla', 'plan', 'serv') as peso, i.stock_mode = 'day' as dia
       from items i left join item_mayoreo m on m.item_id = i.id where i.business_id = $1 and i.module = 'shop' and i.removed_at is null order by i.sort, i.id limit 500`, [negocio])).rows
    .map(({ rest, peso, dia, ...x }) => ({ ...x, no: rest ? BASE.mayoreo_restringido! : peso ? BASE.mayoreo_peso! : dia ? BASE.mayoreo_dia! : null }));
}
export { FRANJA_MIN };
