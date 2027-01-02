import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { anotarAceptada, cerrarDrive, ejecutarRecobrosDrive, reintentarRecobrosDrive, anotarAbsorbidoAyuda } from "./drive-dinero";
import { CULPA_DE, type Culpa, dentroDelTope as cubreElTope, type Cierre } from "./drive-dinero-calculo";
import {
  aceptarDrive, altaTiendaDrive, cancelarDrive, cotizarDrive, cotizacionVigente, cuentaDrive, ESPERA_MS, INTENTOS, leerEntregaDrive, modoDrive, type DireccionDrive, type EntregaDrive, type EstadoDrive,
  type FalloDrive, type PedidoDrive,
} from "./drive-proveedor";
import { COBRO_ABIERTO, cobroPorAclarar, detPanel, KIND_REPARTO } from "./reparto-comun";
import { CLASE_NOMBRE } from "./drive-clases";
import { usd } from "./dinero-comun";
import { sigla } from "./zona";

/* 9dd-3 (BN, BO, BP y BQ, 11 dic; plan docs/diseno/plan/doordash-drive.md §1, §2.2, §3, §4.7 y §4.8) · El DESPACHO de DoorDash Drive: el RESPALDO del
   repartidor del negocio. Todo apagado tras «reparto.drive» (por ciudad) y la regla del negocio (drive_mode). Lo escribe un modelo y lo revisa otro.
   · Quién lleva (quienLleva, pura): primero el equipo del negocio; si nadie está en línea o nadie acepta, DoorDash (regla «fallback»); con «always», DoorDash
     directo. Sin cobertura de DoorDash, con el costo por encima del tope que cubre el negocio, o si DoorDash no se puede (cocina de casa con la clave de su
     ciudad, alcohol —BQ: NUNCA—, ciudad apagada), el pedido vuelve al PANEL del negocio (el aviso «Nadie tomó el pedido», como hoy).
   · Mandar (mandarDrive): idempotente. La operación se bloquea (FOR UPDATE) y, si ya tiene una entrega viva, se devuelve ESA (50 «Mandar» a la vez dan
     una; además la base tiene un índice único de una viva por pedido). El external_delivery_id lo forma la base. Cotizar → el tope → aceptar con la propina
     del pedido, entera → en la MISMA transacción, la entrega «created» con su precio y el libro (anotarAceptada). Cotización vencida: un intento nuevo
     (dos como mucho). Un 409 de DoorDash nunca inventa otro id: se lee la que existe.
   · Lo que mueve el estado es la LECTURA de la API (sincronizarDrive), nunca el aviso: el webhook solo la despierta. La máquina de la base solo avanza
     (con el único retroceso a «created» cuando DoorDash reasigna el Dasher). Entregado: el pedido se marca entregado, el mercado se cobra (al entregar,
     como con el equipo) y el dinero se cierra (cerrarDrive «entregado»). DoorDash cancela antes de recoger: otro intento o el panel. Después de recoger,
     sin entrega: soporte (lo cierra el equipo: «perdido» o «culpa del cliente»).
   · Cancelar (cancelarEntregaDrive): solo antes de que DoorDash asigne Dasher. Después: 409 cancel_not_allowed y la entrega queda en SOPORTE (§4.7).
     Si la cancelación cancela el pedido, la devolución al cliente la hace cerrarDrive (no se llama además a devolverAlCancelar).
   · El barrido (barridoDrive, cada minuto): las entregas atascadas pidiendo, las activas sin leer en 5 min, las terminadas sin cierre, los «always»
     listos, los «fallback» sin oferta sola pasada la espera de la ciudad, las altas de negocio pendientes y los recobros. Con el corte de DoorDash abierto
     (lib/topes.ts «doordash») no se llama: el pedido sigue en el panel. */

type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
export type Razon = "nadie_en_linea" | "nadie_acepta" | "siempre" | "a_mano";
// Intentos por pedido: el primero, uno más si la cotización vence o DoorDash cancela antes de recoger, y uno de reserva. Nunca más.
export const MAX_INTENTOS = 3;
const VIVO = `status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')`;
/* 9dd-10 · A SU HORA: un pedido programado (comida: ready_at, la hora de estar listo; mercado: scheduled_at, el inicio de la franja que eligió el cliente,
   aunque lo pesaran temprano y su ready_at sea el de «Está listo») va a DoorDash cuando le faltan A_SU_HORA_MIN, nunca antes. La MISMA condición en los
   TRES caminos: el barrido (paso 4) y respaldoDrive (el «nadie» de la oferta sola de repartidor-auto y «Está listo» del mercado), con driveASuHora.
   DoorDash recibe esa hora como pickup_time (pedidoDe, RECOGER: la misma hora) cuando falta más de 10 min. Guardián driveProgramadoASuHora; al revés
   alrevesDriveProgramado; e2e dlv9dd10. */
export const A_SU_HORA_MIN = 20;
const RECOGER = `(case when o.kind = 'market_order' and o.scheduled_at is not null then o.scheduled_at + make_interval(mins => o.extra_min) else o.ready_at end)`; // C-4a · con los minutos que pidió el negocio (en comida, ready_at ya los lleva)
const A_SU_HORA = `(o.scheduled_at is null or ${RECOGER} <= now() + make_interval(mins => ${A_SU_HORA_MIN}))`;
export async function driveASuHora(c: Q, opId: string): Promise<boolean> {
  return !!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${A_SU_HORA}`, [opId])).rowCount;
}

/* ── Quién lleva (pura) ── */
export type Lleva = "equipo" | "drive" | "panel";
export type EntradaLleva = {
  modo: "off" | "fallback" | "always";   // la regla de Drive del negocio (off = sin Drive)
  drivePuede: boolean;                    // ciudad encendida, negocio que puede, sin alcohol, con tarjeta y reparto congelado
  equipoEnLinea: boolean;                 // algún repartidor del equipo en línea
  equipoAgoto: boolean;                   // se ofreció y nadie aceptó (rep_auto_intentos) o pasó la espera sin repartidor
  cotizacion?: { cobertura: boolean; dentroDelTope: boolean } | null;  // lo que dijo DoorDash (si ya se cotizó)
};
export function quienLleva(x: EntradaLleva): Lleva {
  const conDrive = x.modo !== "off" && x.drivePuede;
  if (x.cotizacion && (!x.cotizacion.cobertura || !x.cotizacion.dentroDelTope)) return "panel";
  if (conDrive && x.modo === "always") return "drive";
  if (x.equipoEnLinea && !x.equipoAgoto) return "equipo";
  return conDrive ? "drive" : "panel";
}

/* ¿Puede este pedido ir por DoorDash ahora? LA función (9dd-4, plan §5): la usan el checkout (con el carrito, antes de pedir: ofrecer o no la entrega con
   DoorDash, o solo pickup), el despacho (con el pedido, antes de cotizar: mandarDrive, respaldoDrive y cotizarYAceptar, también en el barrido) y el panel
   (por qué este pedido no va con DoorDash). Lo PROHIBIDO lo decide la base, una sola vez (0424 › drive_prohibido: la categoría del negocio en la lista de
   su ciudad, un artículo marcado o de 21+, el valor y la distancia máximos), y la base lo vuelve a exigir al crear la entrega (drive_deliveries_prohibidos):
   aquí solo se pregunta y se dice el motivo en ES/EN. Las cocinas de casa NO son un motivo (BP): las gobierna «reparto.drive_sin_cocinas_casa» dentro de
   drive_puede_negocio. Con el pedido, además lo que exige la base al crear la entrega (0427), dicho antes para no intentar en vano. Con { alCotizar }, solo lo
   que puede cambiar con la entrega ya creada (el negocio y lo prohibido: el equipo pausó, la ciudad cambió su lista o sus límites). */
export type Carrito = { negocio: string; sub: number; millas: number | null; articulos: string[]; libras?: number /* lo que va por peso (mercado) */ };
export type Prohibido = { motivo: "categoria" | "articulo" | "valor" | "distancia" | "peso"; clase: string | null; es: string | null; en: string | null; max?: number };
export type Puede = { ok: true; modo: "fallback" | "always"; espera: number } | { ok: false; motivo: string; msg: Bi; prohibido: Prohibido | null };
/* Por qué DoorDash no lo lleva (panel, despacho) y, con soloPickup, lo que ve el cliente cuando el negocio no tiene forma propia de entregar: «solo para recoger». */
export function motivoProhibido(p: Prohibido, soloPickup = false): Bi {
  const fin = soloPickup ? { es: ": solo para recoger.", en: ": pickup only." } : { es: ": DoorDash no lo lleva.", en: ": DoorDash does not carry it." };
  if (p.motivo === "articulo") {
    const k = (CLASE_NOMBRE as Record<string, Bi>)[p.clase ?? ""] ?? { es: "algo que DoorDash no lleva", en: "something DoorDash does not carry" };
    return { es: `Este pedido lleva ${p.es ?? k.es} (${k.es})${fin.es}`, en: `This order has ${p.en ?? k.en} (${k.en})${fin.en}` };
  }
  if (p.motivo === "valor") return { es: `Este pedido pasa de ${usd(p.max ?? 0)}${fin.es}`, en: `This order is over ${usd(p.max ?? 0)}${fin.en}` };
  if (p.motivo === "distancia") return { es: `La dirección queda a más de ${p.max ?? 0} mi${fin.es}`, en: `The address is more than ${p.max ?? 0} mi away${fin.en}` };
  if (p.motivo === "peso") return { es: `Este pedido pesa más de ${p.max ?? 0} lb${fin.es}`, en: `This order weighs more than ${p.max ?? 0} lb${fin.en}` };
  return { es: "En esta ciudad DoorDash no es para esta categoría de negocio.", en: "In this city DoorDash is not for this kind of business." };
}
const noPuede = (motivo: string, p: Prohibido | null = null): Puede => ({ ok: false, motivo, msg: p ? motivoProhibido(p) : NO[motivo] ?? NO.sin_proveedor!, prohibido: p });
export async function driveSePuede(c: Q, pedido: string | Carrito, o: { alCotizar?: boolean } = {}): Promise<Puede> {
  if (typeof pedido !== "string") {
    // El carrito (al pagar): la regla del negocio en su ciudad encendida y lo prohibido. Los artículos los revisa la base contra el negocio (los de otro no cuentan).
    const ids = [...new Set((Array.isArray(pedido.articulos) ? pedido.articulos : []).filter((x) => typeof x === "string" && /^\d{1,18}$/.test(x)))].slice(0, 200);
    const r = (await c.query<{ modo: "off" | "fallback" | "always" | null; flag: boolean; puede: boolean; espera: number; p: Prohibido | null }>(
      `select (drive_regla_negocio(b.id)).drive_mode as modo, flag_en_ciudad('reparto.drive', b.city_id) as flag, drive_puede_negocio(b.id) as puede,
              (select l.espera_min from drive_limites(b.city_id) l) as espera, coalesce(drive_prohibido(b.id, $2::int, $3::numeric, $4::bigint[]), drive_prohibido_peso($5::numeric)) as p
         from businesses b where b.id = $1`, [pedido.negocio, Number.isSafeInteger(pedido.sub) ? pedido.sub : 0, pedido.millas, ids, Number.isFinite(pedido.libras) ? pedido.libras : null])).rows[0];
    if (!r) return noPuede("no_existe");
    if (!r.flag) return noPuede("apagado");
    if (!r.modo || r.modo === "off") return noPuede("sin_regla");
    if (!r.puede) return noPuede("negocio");
    if (r.p) return noPuede(r.p.motivo, r.p);
    return { ok: true, modo: r.modo, espera: r.espera ?? 0 };
  }
  const r = (await c.query<{ modo: "off" | "fallback" | "always" | null; flag: boolean; puede: boolean; split: boolean; pay: string; equipo: boolean; status: string; mode: string | null; espera: number; p: Prohibido | null }>(
    `select (drive_regla_negocio(o.business_id)).drive_mode as modo, flag_en_ciudad('reparto.drive', o.city_id) as flag, drive_puede_negocio(o.business_id) as puede,
            exists (select 1 from operation_drive_splits s where s.operation_id = o.id) as split, o.pay_mode as pay, o.status, o.mode, o.driver_id is not null as equipo,
            drive_prohibido_op(o.id) as p, (select l.espera_min from drive_limites(o.city_id) l) as espera
       from operations o where o.id = $1::bigint and o.kind in ('order', 'market_order')`, [pedido])).rows[0];
  if (!r) return noPuede("no_existe");
  if (o.alCotizar) {
    if (!r.puede) return noPuede("negocio");
    if (r.p) return noPuede(r.p.motivo, r.p);
    return { ok: true, modo: r.modo === "always" ? "always" : "fallback", espera: r.espera ?? 0 };
  }
  if (!r.flag) return noPuede("apagado");
  if (!r.modo || r.modo === "off" || !r.split) return noPuede("sin_regla");
  if (!r.puede) return noPuede("negocio");
  if (r.p) return noPuede(r.p.motivo, r.p);
  if (r.pay !== "app") return noPuede("sin_tarjeta");
  if (r.mode !== "delivery" || r.status !== "confirmed") return noPuede("estado");
  if (r.equipo) return noPuede("equipo");
  return { ok: true, modo: r.modo, espera: r.espera ?? 0 };
}
/* Checkout (9dd-4, §5.2): «solo para recoger» SOLO cuando el negocio no tiene NINGUNA forma propia de entregar y DoorDash no lleva el carrito por lo que
   trae (artículo, valor o distancia). «Sin forma propia» = eligió «Lo lleva DoorDash siempre» (drive_mode always: no reparte él), sin app externa y sin
   ningún repartidor activo con cuenta. Con «DoorDash si mi equipo no puede» (fallback) el negocio reparte él mismo (con o sin repartidores registrados:
   el dueño también entrega) y NUNCA pierde su entrega por esto: el pedido sale sin DoorDash y con su envío. null = como siempre. */
export async function soloPickupDrive(c: Q, carrito: Carrito, p: Puede): Promise<Bi | null> {
  if (p.ok || !p.prohibido || p.prohibido.motivo === "categoria") return null;
  const sinFormaPropia = !!(await c.query(
    `select 1 from businesses b left join delivery_settings s on s.business_id = b.id
      where b.id = $1 and (drive_regla_negocio(b.id)).drive_mode = 'always' and coalesce(s.who, 'team') = 'team'
        and not exists (select 1 from delivery_drivers x where x.business_id = $1 and x.kind = 'fixed' and x.status = 'active' and x.user_id is not null) limit 1`, [carrito.negocio])).rowCount;
  return sinFormaPropia ? motivoProhibido(p.prohibido, true) : null;
}

/* ── El pedido que va a DoorDash (BO: lo mínimo) ── */
const zipDe = (t: string | null) => /\b(\d{5})(?:-\d{4})?\b/.exec(t ?? "")?.[1] ?? null;
async function pedidoDe(c: Q, entrega: string): Promise<PedidoDrive | null> {
  const r = (await c.query<{ ext: string; numero: string; kind: string; ready: string | null; sub: number; tip: number; n: number; bnombre: string; btel: string | null; bdir: string | null;
    ciudad: string; estado: string; czip: string | null; nombre: string | null; tel: string | null; calle: string | null; apto: string | null; zip: string | null; lugar: string | null; uest: string | null;
    drop: { drop?: string; note?: string } | null; tn: string | null; ts: string | null }>(
    `select d.external_delivery_id as ext, o.number as numero, o.kind, case when ${RECOGER} > now() + interval '10 minutes' then to_char(${RECOGER} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as ready,
            o.subtotal_cents as sub, s.tip_cents as tip, coalesce((select sum(case when l.weight_est is not null then 1 else l.qty end) from operation_lines l where l.operation_id = o.id), 1)::int as n,
            b.name as bnombre, b.phone as btel, b.address as bdir, ci.name as ciudad, ci.state as estado, ci.zips[1] as czip,
            u.first_name as nombre, u.phone as tel, o.details->'to'->>'street' as calle, nullif(o.details->'to'->>'apt', '') as apto, o.details->'to'->>'zip' as zip,
            a.place as lugar, a.state as uest, o.details->'drop' as drop, t.external_business_id as tn, t.external_store_id as ts
       from drive_deliveries d join operations o on o.id = d.operation_id join operation_drive_splits s on s.operation_id = o.id
       join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id
       left join user_addresses a on a.id = uuid_o_nulo(o.details->'to'->>'addressId') and a.user_id = o.user_id
       left join drive_stores t on t.business_id = o.business_id and t.status = 'ok'
      where d.id = $1::bigint`, [entrega])).rows[0];
  if (!r || !r.calle || !r.zip || !r.tel || !r.btel || !r.nombre) return null;
  const bcalle = (r.bdir ?? "").split(",")[0]!.trim();
  if (!bcalle) return null;
  const negocio: DireccionDrive = { calle: bcalle, apto: null, ciudad: r.ciudad, estado: r.estado, zip: zipDe(r.bdir) ?? r.czip ?? r.zip };
  const cliente: DireccionDrive = { calle: r.calle, apto: r.apto, ciudad: r.lugar || r.ciudad, estado: r.uest || r.estado, zip: r.zip };
  return {
    idEntrega: r.ext, numeroPedido: r.numero,
    negocio: { nombre: r.bnombre, telefono: r.btel, direccion: negocio, instrucciones: null },
    cliente: { nombre: r.nombre, telefono: r.tel, direccion: cliente, instrucciones: r.drop?.note ? String(r.drop.note) : null },
    articulos: Math.max(1, Math.min(500, r.n)), subtotalCentavos: r.sub, propinaCentavos: r.tip, sinContacto: r.drop?.drop === "puerta",
    // §4.8: la comida que no se entrega se desecha (no vuelve); el mercado vuelve a la tienda.
    siNoSeEntrega: r.kind === "order" ? "dispose" : "return_to_pickup",
    recogerEn: r.ready, tienda: r.tn && r.ts ? { negocio: r.tn, tienda: r.ts } : null,
  };
}

/* ── Al panel: el aviso de siempre («Nadie tomó el pedido») y la asignación automática para con ese pedido ── */
export async function alPanel(opId: string): Promise<void> {
  const u = (await db().query<{ biz: string; numero: string }>(
    `update operations set details = details || jsonb_build_object('rep_nadie', now()), updated_at = now() where id = $1::bigint and kind in ${KIND_REPARTO} and not (details ? 'rep_nadie')
     returning business_id as biz, number as numero`, [opId])).rows[0];
  if (u) await avisarAlPanel(u.biz, u.numero);
}
/* El aviso de alPanel, solo: para quien pone la marca rep_nadie dentro de su propia transacción (lib/drive-liberar.ts) y avisa después del commit. */
export async function avisarAlPanel(biz: string, numero: string): Promise<void> {
  await (await import("./avisos")).avisarNegocio(biz, "biz_reparto_nadie", { num: numero }, { href: `/panel/${biz}/hoy?det=${detPanel(numero)}`, ref: ["order", numero] }).catch(() => undefined);
}

/* ── Mandar ── */
export type Mandado = { ok: true; entrega: string; estado: string; ya: boolean } | { ok: false; motivo: string; msg: Bi; panel: boolean };
const NO: Record<string, Bi> = {
  apagado: { es: "DoorDash no está encendido en esta ciudad.", en: "DoorDash is not on in this city." },
  sin_regla: { es: "Este negocio no tiene DoorDash de respaldo.", en: "This business has no DoorDash backup." },
  negocio: { es: "Este negocio no puede usar DoorDash.", en: "This business can't use DoorDash." },
  alcohol: { es: "Un pedido con alcohol nunca va por DoorDash.", en: "An order with alcohol never goes through DoorDash." },
  sin_tarjeta: { es: "Solo los pedidos pagados con tarjeta van por DoorDash.", en: "Only card-paid orders go through DoorDash." },
  estado: { es: "El pedido no está listo para salir.", en: "The order isn't ready to go out." },
  equipo: { es: "El pedido ya lo lleva tu equipo.", en: "Your team already has this order." },
  no_existe: { es: "Ese pedido no existe.", en: "That order does not exist." },
  sin_cobertura: { es: "DoorDash no llega a esa dirección ahora.", en: "DoorDash doesn't reach that address right now." },
  tope: { es: "La entrega de DoorDash cuesta más de lo que cubre el negocio.", en: "The DoorDash delivery costs more than the business covers." },
  sin_proveedor: { es: "DoorDash no contestó. El pedido sigue en tu panel.", en: "DoorDash did not answer. The order stays on your dashboard." },
  datos: { es: "Faltan datos del pedido para DoorDash (teléfono o dirección).", en: "The order is missing data for DoorDash (phone or address)." },
  intentos: { es: "DoorDash ya lo intentó dos veces con este pedido.", en: "DoorDash already tried twice with this order." },
  soporte: { es: "DoorDash ya la tiene y no deja cancelarla: pasó a soporte.", en: "DoorDash already has it and won't let it be cancelled: it went to support." },
  cancelada: { es: "La entrega ya estaba cancelada aquí.", en: "The delivery was already cancelled here." },
  ya_recogida: { es: "El Dasher ya recogió este pedido: no se vuelve a pedir. Lo resuelve el equipo de To'Latino.", en: "The Dasher already picked up this order: it won't be requested again. The To'Latino team will resolve it." },
  negocio_cancelo: { es: "El negocio canceló la entrega de DoorDash de este pedido: no se vuelve a mandar sola.", en: "The business cancelled this order's DoorDash delivery: it won't be sent again automatically." },
  // 9dd-4 · Lo prohibido: el texto con el artículo, el valor o la distancia lo arma motivoProhibido; estos son por si llega sin detalle.
  categoria: { es: "En esta ciudad DoorDash no es para esta categoría de negocio.", en: "In this city DoorDash is not for this kind of business." },
  articulo: { es: "Este pedido lleva algo que DoorDash no lleva.", en: "This order has something DoorDash does not carry." },
  valor: { es: "Este pedido pasa del valor máximo para DoorDash.", en: "This order is over the maximum value for DoorDash." },
  peso: { es: "Este pedido pesa más de lo que DoorDash lleva.", en: "This order weighs more than DoorDash carries." },
  distancia: { es: "La dirección queda más lejos de lo que DoorDash lleva.", en: "The address is farther than DoorDash goes." },
};
// Lo prohibido (9dd-4) vuelve al panel con su motivo: nunca se cotiza.
const PROHIBIDO = new Set(["categoria", "articulo", "valor", "distancia", "peso"]);
const falla = (motivo: string, panel: boolean, msg?: Bi): Mandado => ({ ok: false, motivo, msg: msg ?? NO[motivo] ?? NO.sin_proveedor!, panel });

export async function mandarDrive(opId: string, razon: Razon, actorId: string | null = null): Promise<Mandado> {
  if (!/^\d{1,18}$/.test(opId)) return falla("no_existe", false);
  if (modoDrive() === "apagado") return falla("sin_proveedor", true);
  // 25 dic (dinero) · Con un «no» claro del banco no se le pide a nadie. No va al panel como «nadie lo tomó»: en cuanto se paga con otra tarjeta, el barrido lo manda.
  const sinCobro = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ op: opId });
  if (sinCobro) return falla("sin_cobro", false, sinCobro);
  // 1 · La fila (idempotente): el pedido bloqueado; si ya hay una viva, ESA.
  const p = await tx(async (c) => {
    await c.query(`select id from operations where id = $1::bigint for update`, [opId]);
    const viva = (await c.query<{ id: string; status: string }>(`select id::text, status from drive_deliveries where operation_id = $1::bigint and ${VIVO}`, [opId])).rows[0];
    if (viva) return { ya: true as const, id: viva.id, status: viva.status };
    // 0829 · Un cobro en efectivo por aclarar: primero se decide (la base lo repite).
    if (await cobroPorAclarar(c, opId)) return { no: "cobro" as const, msg: COBRO_ABIERTO };
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from drive_deliveries where operation_id = $1::bigint`, [opId])).rows[0]!.n;
    if (n >= MAX_INTENTOS) return { no: "intentos" as const };
    // Revisión 5 (F) · Una entrega que canceló el NEGOCIO no se vuelve a mandar SOLA (el barrido, el respaldo del equipo, otro intento tras DoorDash): solo
    // a mano («Mandar»). El pedido queda en el panel.
    if (razon !== "a_mano" && (await c.query(`select 1 from drive_deliveries where operation_id = $1::bigint and status = 'cancelled' and cancelled_by = 'business'`, [opId])).rowCount)
      return { no: "negocio_cancelo" as const };
    // 23 dic (doordash-culpas, regla 7) · Lo que el Dasher ya recogió no se pide otra vez, tampoco a mano: la comida ya salió y lo resuelve el equipo.
    if ((await c.query(`select 1 from drive_deliveries where operation_id = $1::bigint and picked_up_at is not null`, [opId])).rowCount) return { no: "ya_recogida" as const };
    const ok = await driveSePuede(c, opId);
    if (!ok.ok) return { no: ok.motivo, msg: ok.msg };
    // La ciudad, el negocio, el intento y el external_delivery_id los pone la base (drive_deliveries_antes), que vuelve a exigir todo lo de driveSePuede.
    const id = (await c.query<{ id: string }>(`insert into drive_deliveries (operation_id, status, dispatch_reason, created_by) values ($1::bigint, 'requesting', $2, $3::uuid) returning id::text`,
      [opId, razon, actorId])).rows[0]!.id;
    return { ya: false as const, id, status: "requesting" };
  });
  if ("no" in p) return falla(p.no!, p.no === "intentos" || p.no === "alcohol" || p.no === "negocio" || p.no === "apagado" || p.no === "negocio_cancelo" || p.no === "cobro" || PROHIBIDO.has(p.no!), "msg" in p ? p.msg : undefined);
  if (p.ya) return { ok: true, entrega: p.id, estado: p.status, ya: true };
  return cotizarYAceptar(p.id, opId);
}

/* Cotizar y aceptar UNA entrega que está pidiendo (la que acaba de nacer o la que el barrido rescata). */
async function cotizarYAceptar(entrega: string, opId: string, rescate = false): Promise<Mandado> {
  // 9dd-8 (revisión) · La PAUSA del equipo (0430) y cualquier otro «este negocio ya no puede llevar DoorDash» (drive_puede_negocio) cortan lo que está en vuelo
  // y todavía no se aceptó: la entrega pasa a quote_rejected y el pedido vuelve al equipo del negocio (alPanelSiRechazo), como un rechazo normal. Si ya se
  // le pudo mandar el «aceptar» (hay cuenta anotada: la respuesta se pudo perder), decide la LECTURA de DoorDash: «viva» sigue su curso (lo ya aceptado no
  // se corta), sin respuesta queda pidiendo (el barrido vuelve a preguntar y, pasados 10 min, soltarAtascada) y solo «libre» se rechaza.
  // La cuenta anotada se busca SOLO con el negocio sin Drive, y por external_delivery_id (con índice, como otraCuenta), no en cada cotización.
  const sigue = (await db().query<{ p: boolean; ext: string }>(
    `select drive_puede_negocio(o.business_id) as p, d.external_delivery_id as ext
       from drive_deliveries d join operations o on o.id = d.operation_id where d.id = $1::bigint`, [entrega])).rows[0];
  if (sigue && !sigue.p) {
    const envio = !!(await db().query(`select 1 from drive_events where external_delivery_id = $1 and event_name = 'API_CUENTA' limit 1`, [sigue.ext])).rowCount;
    if (envio) {
      const g = await preguntarDrive(sigue.ext);
      // Viva allá: sigue su curso. Si la lectura no se pudo anotar, NO va al panel (DoorDash la lleva): el barrido vuelve a leerla.
      if (g.es === "viva") return sincronizarDrive(entrega, "api").then((x) => (x ? { ok: true as const, entrega, estado: x, ya: true } : falla("sin_proveedor", false)));
      if (g.es === "sin_respuesta") return falla("sin_proveedor", false);
    }
    return alPanelSiRechazo(entrega, opId, "negocio_no_puede", "negocio");
  }
  // 9dd-4 · Lo PROHIBIDO, también aquí (el barrido rescata entregas pidiendo): si la ciudad cambió su lista o sus límites con la entrega pidiendo, no se cotiza
  // y el pedido vuelve al panel. Si ya se le pudo mandar el «aceptar» (la cuenta anotada), lo que DoorDash tiene sigue su curso (se decidió cuando se podía).
  const pr = await driveSePuede(db(), opId, { alCotizar: true });
  if (!pr.ok && pr.prohibido && !(sigue && (await db().query(`select 1 from drive_events where external_delivery_id = $1 and event_name = 'API_CUENTA' limit 1`, [sigue.ext])).rowCount))
    return alPanelSiRechazo(entrega, opId, pr.motivo, pr.motivo);
  // 25 dic (dinero) · Entre pedirla (mandarDrive ya lo miró) y el rescate del barrido el banco pudo soltar lo retenido: con un «no» claro no se acepta. Queda pidiendo: si se paga con otra
  // tarjeta, el barrido la manda; si no, a los 10 minutos vuelve al panel (soltarAtascada). Si ya se le pudo mandar el «aceptar», sigue su curso.
  if (rescate && !(sigue && (await db().query(`select 1 from drive_events where external_delivery_id = $1 and event_name = 'API_CUENTA' limit 1`, [sigue.ext])).rowCount)) {
    const no = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ op: opId });
    if (no) return falla("sin_cobro", false, no);
  }
  const P = await pedidoDe(db(), entrega);
  if (!P) return alPanelSiRechazo(entrega, opId, "datos", "datos");
  const neg = (await db().query<{ b: string }>(`select business_id as b from operations where id = $1::bigint and kind in ('order', 'market_order')`, [opId])).rows[0]?.b;
  if (neg) await asegurarTienda(neg).catch(() => undefined);
  const q = await cotizarDrive(P);
  if (!q.ok) {
    if (q.estado === 422) return alPanelSiRechazo(entrega, opId, q.motivo ?? "sin_cobertura", "sin_cobertura");
    if (q.estado === 409) return sincronizarDrive(entrega, "api").then((s) => (s ? { ok: true as const, entrega, estado: s, ya: true } : falla("sin_proveedor", true)));
    if (q.estado >= 400 && q.estado < 500 && q.estado !== 429) return alPanelSiRechazo(entrega, opId, q.codigo, "sin_proveedor");
    // Red, 5xx, 429 o el corte abierto: queda pidiendo; el barrido lo reintenta (y, pasado el tiempo, al panel).
    return falla("sin_proveedor", false);
  }
  const s = (await db().query<{ cliente: number; tope: number; tip: number }>(`select customer_cents as cliente, business_cap_cents as tope, tip_cents as tip from operation_drive_splits where operation_id = $1::bigint`, [opId])).rows[0]!;
  const fee = q.dato.cargoCentavos, tax = q.dato.impuestoCentavos ?? 0;
  const cotizada = await db().query(`update drive_deliveries set status = 'quote', quote_fee_cents = $2, quote_tax_cents = $3, quoted_at = now() where id = $1::bigint and status in ('requesting', 'quote')`, [entrega, fee, tax]);
  // Cancelada (o rechazada) aquí mientras se cotizaba: NO se acepta (DoorDash no la llega a tener; aceptar ahora dejaría una huérfana).
  if (!cotizada.rowCount) return falla("cancelada", false);
  if (fee == null) return alPanelSiRechazo(entrega, opId, "respuesta_ilegible", "sin_proveedor");
  // El tope (lo que cubre el negocio, BO): pasarlo nunca se acepta solo (el equipo puede aceptar con cap_override_by; 9dd-6).
  if (!cubreElTope(fee + tax, s.cliente, s.tope)) return alPanelSiRechazo(entrega, opId, "tope", "tope");
  if (!cotizacionVigente(q.dato)) return (await rechazar(entrega, "cotizacion_vencida")) ? mandarDrive(opId, "a_mano") : yaNoPide(entrega);
  // Revisión 6 · La cuenta de DoorDash con la que se acepta, anotada ANTES de aceptar (otraCuenta: si después cambia, un 404 no es «libre»).
  await anotarCuenta(entrega);
  const a = await aceptarDrive(P.idEntrega, { propinaCentavos: s.tip });
  if (!a.ok) {
    if (a.estado === 409) {
      // Ya aceptada allá (un reintento cuya primera respuesta se perdió). Si aquí ya TERMINÓ (cancelada desde el panel entre medias), es huérfana: se deshace.
      if (await terminada(entrega)) { await deshacerAceptada(entrega, opId, P.idEntrega, "aceptada_tras_terminar"); return falla("cancelada", false); }
      return sincronizarDrive(entrega, "api").then((x) => (x ? { ok: true as const, entrega, estado: x, ya: true } : falla("sin_proveedor", true)));
    }
    // Vencida (o cualquier «no» de DoorDash al aceptar): este intento termina; uno nuevo (como mucho MAX_INTENTOS).
    if (a.estado >= 400 && a.estado < 500 && a.estado !== 429) return (await rechazar(entrega, "cotizacion_vencida")) ? mandarDrive(opId, "a_mano") : yaNoPide(entrega);
    return falla("sin_proveedor", false);
  }
  return aceptada(entrega, opId, a.dato);
}

/* Revisión 5 de 9dd-3 · CAPA 3: antes de soltar AQUÍ una entrega a la que se le pudo mandar el «aceptar» (cancelarla, rechazarla o mandar el pedido al
   panel), se pregunta a DoorDash. Lo que decide es su LECTURA (GET): «libre» si allá nunca se aceptó (la lectura dice «quote», o 404 CON el código
   unknown_delivery_id) o ya está cancelada; «viva» si la lectura dice cualquier otro estado; «sin_respuesta» si no se sabe. Un 404 sin ese código (una
   pasarela, una ruta) o cualquier otro 4xx NUNCA se lee como «nunca la aceptó». */
const RED = (): FalloDrive => ({ ok: false, estado: 0, codigo: "red", motivo: null });
type Alla = { es: "libre" } | { es: "viva"; estado: EstadoDrive | null } | { es: "sin_respuesta"; codigo: string };
async function preguntarDrive(ext: string): Promise<Alla> {
  const g = await leerEntregaDrive(ext).catch(RED);
  if (g.ok) return g.dato.estado === "quote" || g.dato.estado === "cancelled" ? { es: "libre" } : { es: "viva", estado: g.dato.estado };
  if (g.estado === 404 && g.codigo === "unknown_delivery_id") {
    // Revisión 6 · Si se aceptó con OTRA cuenta de DoorDash (la llave cambió), el 404 es de la cuenta de ahora: allá puede seguir viva. Soporte con aviso.
    if (await otraCuenta(ext)) { await soporteOtraCuenta(ext); return { es: "viva", estado: null }; }
    return { es: "libre" };
  }
  return { es: "sin_respuesta", codigo: g.codigo };
}
/* Revisión 6 de 9dd-3 · La cuenta (cuentaDrive: huella del developer_id y el key_id) con la que se aceptó cada entrega, en drive_events (solo inserción,
   «API_CUENTA», una por cuenta). otraCuenta: alguna de las anotadas no es la de ahora (o ahora no hay llaves). Las entregas sin anotación (anteriores a
   esta revisión) no se pueden comprobar: cuentan como de la cuenta de ahora. */
async function anotarCuenta(entrega: string): Promise<void> {
  const k = await cuentaDrive();
  if (!k) return;
  await db().query(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body)
                    select city_id, id, external_delivery_id, 'API_CUENTA', encode(sha256(convert_to(id::text || '|cuenta|' || $2, 'UTF8')), 'hex'), 'api', jsonb_build_object('cuenta', $2::text)
                      from drive_deliveries where id = $1::bigint on conflict (idem_key) do nothing`, [entrega, k]);
}
async function otraCuenta(ext: string): Promise<boolean> {
  const k = await cuentaDrive();
  return !!(await db().query(`select 1 from drive_events where external_delivery_id = $1 and event_name = 'API_CUENTA' and ($2::text is null or body->>'cuenta' is distinct from $2) limit 1`, [ext, k])).rowCount;
}
async function soporteOtraCuenta(ext: string): Promise<void> {
  const u = (await db().query<{ id: string }>(`update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = 'otra_cuenta', synced_at = now()
                                                 where external_delivery_id = $1 and ${VIVO} and (support_at is null or support_reason = 'sin_respuesta') returning id::text`, [ext])).rows[0];
  if (u) await avisarSoporteAtascado(u.id).catch(() => undefined);
}
/* Cancelar allá y, si DoorDash no dice «sí», la lectura decide (preguntarDrive). «libre»: allá ya no está viva (cancelada ahora, nunca aceptada o ya
   cancelada antes: el 409 de una ya cancelada no es un fallo). Si no, DoorDash la puede tener: «viva» (la lectura lo dice, o un 409 sin lectura) o
   «sin_respuesta»; `codigo` es lo que dijo la cancelación (para el motivo del soporte). */
type Soltada = { es: "libre" } | { es: "viva" | "sin_respuesta"; codigo: string; motivo: string | null };
async function soltarEnDrive(ext: string): Promise<Soltada> {
  const c = await cancelarDrive(ext).catch(RED);
  if (c.ok) return { es: "libre" };
  const codigo = c.estado === 409 ? "cancel_not_allowed" : c.codigo;
  const g = await preguntarDrive(ext);
  if (g.es === "libre") return g;
  return { es: g.es === "viva" || c.estado === 409 ? "viva" : "sin_respuesta", codigo, motivo: c.motivo };
}

/* Una en SOPORTE nunca (DoorDash la tiene viva; ni un 404 de la lectura la suelta: una llave del otro entorno también da 404). La saca de soporte solo un «sí»
   de DoorDash al cancelar (deshacerAceptada, cancelarEntregaDrive) o su lectura «cancelled»; si no, el barrido avisa al equipo (avisarSoporteAtascado). */
async function rechazar(entrega: string, motivo: string): Promise<boolean> {
  return !!(await db().query(`update drive_deliveries set status = 'quote_rejected', cancel_reason = left($2, 60) where id = $1::bigint and status in ('requesting', 'quote') and support_at is null`, [entrega, motivo])).rowCount;
}
/* Revisión 6 · Rechazar y, SOLO si rechazar tocó la fila, al panel. Si no la tocó (cancelada desde el panel entre medias, o en soporte: DoorDash la puede
   tener), ni panel ni «nadie»: lo dice yaNoPide. */
async function alPanelSiRechazo(entrega: string, opId: string, motivo: string, fallo: string): Promise<Mandado> {
  if (!(await rechazar(entrega, motivo))) return yaNoPide(entrega);
  await alPanel(opId);
  return falla(fallo, true);
}
async function yaNoPide(entrega: string): Promise<Mandado> { return falla((await terminada(entrega)) ? "cancelada" : "soporte", false); }

/* DoorDash aceptó: en UNA transacción la entrega pasa a «created» con su precio y el libro anota el costo y la propina. Si la base no lo deja (el precio
   aceptado pasa el tope, la propina no es la del pedido), DoorDash ya la tiene: se cancela allí (antes del Dasher se puede) y el pedido vuelve al panel. */
async function aceptada(entrega: string, opId: string, e: EntregaDrive): Promise<Mandado> {
  let anotada = false;
  try {
    // Revisión 5 · Solo sobre una que sigue PIDIENDO (requesting/quote). Si entre medias terminó aquí (cancelada desde el panel, rechazada por el barrido),
    // es HUÉRFANA (deshacerAceptada); si otra lectura ya la anotó (sincronizarDrive), es la misma: no se anota dos veces.
    anotada = await tx(async (c) => {
      const u = await c.query(`update drive_deliveries set (status, fee_cents, tax_cents, tip_cents, tracking_url, support_reference, synced_at) = ($2, $3, $4, $5, $6, $7, now())
                      where id = $1::bigint and status in ('requesting', 'quote')`, [entrega, e.estado === "quote" ? "created" : e.estado, e.cargoCentavos, e.impuestoCentavos ?? 0, e.propinaCentavos, e.seguimiento, e.referenciaSoporte]);
      if (!u.rowCount) return false;
      await anotarAceptada(c, entrega);
      return true;
    });
  } catch (x) {
    const h = (x as { hint?: string })?.hint;
    if (!h?.startsWith("drive_")) throw x;
    const z = await deshacerAceptada(entrega, opId, e.idEntrega, h);
    if (z === "soporte") return falla("soporte", false);
    // Aquí ya había terminado (cancelada desde el panel mientras DoorDash aceptaba): ni panel ni «nadie»; el rastro y el aviso los dejó huerfana().
    if (z === "huerfana") return falla("cancelada", false);
    return falla(h === "drive_tope" ? "tope" : "sin_proveedor", true);
  }
  if (!anotada) {
    if (await terminada(entrega)) { await deshacerAceptada(entrega, opId, e.idEntrega, "aceptada_tras_terminar"); return falla("cancelada", false); }
    const s = (await db().query<{ status: string }>(`select status from drive_deliveries where id = $1::bigint`, [entrega])).rows[0]?.status ?? "created";
    return { ok: true, entrega, estado: s, ya: true };
  }
  await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'drive_sent', 'system', $2::jsonb)`,
    [opId, JSON.stringify({ es: "Lo lleva DoorDash", en: "DoorDash is delivering it" })]).catch(() => undefined);
  return { ok: true, entrega, estado: "created", ya: false };
}

/* DoorDash la aceptó y aquí la base no la deja anotar: se cancela allí. SOLO si DoorDash la canceló de verdad, la fila queda «cancelled» y el pedido
   vuelve al panel; si no (409: ya hay Dasher; red o 5xx), DoorDash la sigue teniendo viva: la fila NO se cancela ni el pedido va al panel (sería una
   doble entrega): queda en SOPORTE y el barrido la vuelve a leer (y a intentar cancelar).
   Si aquí la fila YA TERMINÓ (la canceló el panel mientras DoorDash aceptaba; revisión 4 de 9dd-3), ninguno de los dos updates la toca (las dos
   condiciones lo exigen: el soporte solo sobre una VIVA, «cancelled» solo sobre una que pide) y es una HUÉRFANA: huerfana() deja rastro y avisa. */
type Deshecha = "cancelada" | "soporte" | "huerfana";
async function deshacerAceptada(entrega: string, opId: string, ext: string, motivo: string): Promise<Deshecha> {
  const r = await soltarEnDrive(ext);
  if (r.es !== "libre") {
    const s = await db().query(`update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = left($2, 60), synced_at = now() where id = $1::bigint and ${VIVO}`,
      [entrega, `${motivo}:${r.codigo}`]);
    if (!s.rowCount) { await huerfana(entrega, opId, motivo, r); return "huerfana"; }
    return "soporte";
  }
  const c = await db().query(`update drive_deliveries set status = 'cancelled', cancelled_by = 'tolatino', cancel_reason = left($2, 60), synced_at = now() where id = $1::bigint and status in ('requesting', 'quote')`, [entrega, motivo]);
  if (!c.rowCount) { await huerfana(entrega, opId, motivo, r); return "huerfana"; }
  await alPanel(opId);
  return "cancelada";
}

/* HUÉRFANA (revisión 4 de 9dd-3): DoorDash la aceptó y aquí la entrega ya terminó (cancelada desde el panel o rechazada mientras DoorDash aceptaba). Si allá
   se canceló, queda el rastro en el pedido. Si no (409: ya hay Dasher; red), DoorDash puede entregarla y COBRARLA sin que aquí exista: el rastro, la marca
   «huerfana:» en soporte (reintentarHuerfanas vuelve a cancelarla allá cada 5 min durante un día) y el aviso al equipo de dinero de su ciudad AL MOMENTO
   (avisarSoporteAtascado con su id: una vez por entrega). La fila no cambia de estado (sigue terminada) y nada va al panel. */
const huerfanaTexto = (cancelada: boolean): Bi => (cancelada
  ? { es: "DoorDash aceptó la entrega después de cancelarla aquí: se canceló también allá", en: "DoorDash accepted the delivery after it was cancelled here: it was cancelled there too" }
  : { es: "DoorDash aceptó la entrega después de cancelarla aquí y no dejó cancelarla: el equipo la revisa con DoorDash", en: "DoorDash accepted the delivery after it was cancelled here and would not let it be cancelled: the team is checking it with DoorDash" });
async function huerfana(entrega: string, opId: string, motivo: string, r: Soltada): Promise<void> {
  const ev = (kind: string, cancelada: boolean) => db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`,
    [opId, kind, JSON.stringify(huerfanaTexto(cancelada))]);
  if (r.es === "libre") { await ev("drive_huerfana_cancelada", true); return; }
  await db().query(`update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = left($2, 60), synced_at = now() where id = $1::bigint`,
    [entrega, `huerfana:${motivo}:${r.codigo}`]);
  await ev("drive_huerfana", false);
  await avisarSoporteAtascado(entrega).catch(() => undefined);
}
async function terminada(entrega: string): Promise<boolean> {
  return !!(await db().query(`select 1 from drive_deliveries where id = $1::bigint and not (${VIVO})`, [entrega])).rowCount;
}

/* Las huérfanas que DoorDash no dejó cancelar: se vuelve a intentar allá (cada 5 min, durante un día). Con su «sí» (o si su lectura dice que ya está
   cancelada: revisión 5, «ya cancelada» no es un fallo), la marca pasa a «huerfana_cancelada» (deja de reintentarse y de avisar) y el rastro en el pedido. */
export async function reintentarHuerfanas(): Promise<number> {
  const H = (await db().query<{ id: string; op: string; ext: string }>(
    `select id::text, operation_id::text as op, external_delivery_id as ext from drive_deliveries
      where support_at is not null and support_at > now() - interval '24 hours' and support_reason like 'huerfana:%' and coalesce(synced_at, created_at) < now() - interval '5 minutes'
      order by support_at limit 50`)).rows;
  for (const x of H) {
    const r = await soltarEnDrive(x.ext);
    if (r.es !== "libre") { await db().query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [x.id]); continue; }
    await db().query(`update drive_deliveries set support_reason = 'huerfana_cancelada', synced_at = now() where id = $1::bigint and support_reason like 'huerfana:%'`, [x.id]);
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'drive_huerfana_cancelada', 'system', $2::jsonb)`, [x.op, JSON.stringify(huerfanaTexto(true))]);
  }
  return H.length;
}

/* ── El negocio en DoorDash (§2.2): una vez por negocio; si falla, el barrido lo reintenta (sin él la entrega sale igual, con la dirección). ──
   9dd-8 · Decidido: el alta NO mira la pausa del equipo (0430): solo registra la tienda allá, no manda pedidos ni mueve dinero (eso lo frena
   drive_puede_negocio en el despacho y en la base), y al reanudar el negocio no espera a otra alta. */
export async function asegurarTienda(negocio: string): Promise<boolean> {
  const b = (await db().query<{ id: string; nombre: string; tel: string | null; dir: string | null; ciudad: string; estado: string; czip: string | null }>(
    `select b.id, b.name as nombre, b.phone as tel, b.address as dir, ci.name as ciudad, ci.state as estado, ci.zips[1] as czip
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  if (!b || !b.tel || !b.dir) return false;
  await db().query(`insert into drive_stores (business_id) values ($1) on conflict (business_id) do nothing`, [b.id]);
  const t = (await db().query<{ n: string; s: string; status: string; tries: number }>(`select external_business_id as n, external_store_id as s, status, tries from drive_stores where business_id = $1`, [b.id])).rows[0]!;
  if (t.status === "ok") return true;
  const r = await altaTiendaDrive({ negocio: t.n, tienda: t.s, nombre: b.nombre, telefono: b.tel,
    direccion: { calle: b.dir.split(",")[0]!.trim(), apto: null, ciudad: b.ciudad, estado: b.estado, zip: zipDe(b.dir) ?? b.czip ?? "00000" } });
  await db().query(`update drive_stores set status = $2, last_code = $3, tries = least(tries + 1, 100) where business_id = $1`, [b.id, r.ok ? "ok" : "failed", r.ok ? null : r.codigo]);
  return r.ok;
}

/* ── Leer y mover (lo único que cambia el estado) ── */
const ANTES_DEL_DASHER = new Set(["requesting", "quote", "created"]);
export async function sincronizarDrive(entrega: string, fuente: "webhook" | "api" | "sweep" = "api"): Promise<string | null> {
  const d0 = (await db().query<{ ext: string; status: string; op: string }>(`select external_delivery_id as ext, status, operation_id::text as op from drive_deliveries where id = $1::bigint`, [entrega])).rows[0];
  if (!d0) return null;
  if (["delivered", "returned", "cancelled", "quote_rejected"].includes(d0.status)) { await cerrarSiFalta(entrega); if (d0.status === "cancelled") await recogidaTardia(entrega); return d0.status; }
  const r = await leerEntregaDrive(d0.ext);
  if (!r.ok) {
    // Revisión 5 (capa 3) · Solo el 404 CON el código unknown_delivery_id dice que DoorDash no la tiene (un 404 de una pasarela o de una ruta, no). Una
    // cotización con el «aceptar» posiblemente en vuelo (de menos de ACEPTANDO_S) tampoco se suelta. rechazar no toca una en soporte.
    if (r.estado === 404 && r.codigo === "unknown_delivery_id" && (await otraCuenta(d0.ext))) await soporteOtraCuenta(d0.ext);
    else if (r.estado === 404 && r.codigo === "unknown_delivery_id" && ANTES_DEL_DASHER.has(d0.status) && d0.status !== "created")
      await db().query(`update drive_deliveries set status = 'quote_rejected', cancel_reason = 'unknown_delivery_id' where id = $1::bigint and support_at is null
                          and (status = 'requesting' or (status = 'quote' and (quoted_at is null or quoted_at <= now() - make_interval(secs => $2::int))))`, [entrega, ACEPTANDO_S]);
    return null;
  }
  const e = r.dato;
  const antes = await tx(async (c): Promise<{ status: string; aceptada: boolean; cancelled_by: string | null } | { rechazo: string }> => {
    const d = (await c.query<{ status: string; aceptada: boolean; cancelled_by: string | null }>(`select status, accepted_at is not null as aceptada, cancelled_by from drive_deliveries where id = $1::bigint for update`, [entrega])).rows[0]!;
    if (!d.aceptada && e.estado !== "quote" && e.estado !== "cancelled") {
      // DoorDash la tiene aceptada y aquí no quedó (un corte entre aceptar y anotar): se anota ahora, con lo que dice la API. Si la base no lo deja (el
      // precio pasa el tope, la propina no es la del pedido), lo mismo que aceptada(): se cancela en DoorDash y el pedido vuelve al panel.
      await c.query(`savepoint anotar`);
      try {
        // Revisión 6 · La que estaba en soporte solo porque DoorDash no contestaba (sin_respuesta) sale de soporte: ya se sabe que la tiene.
        await c.query(`update drive_deliveries set (status, fee_cents, tax_cents, tip_cents) = ('created', $2, $3, $4),
                         support_at = case when support_reason = 'sin_respuesta' then null else support_at end, support_reason = case when support_reason = 'sin_respuesta' then null else support_reason end
                        where id = $1::bigint`, [entrega, e.cargoCentavos, e.impuestoCentavos ?? 0, e.propinaCentavos]);
        await anotarAceptada(c, entrega);
      } catch (x) {
        const h = (x as { hint?: string })?.hint;
        if (!h?.startsWith("drive_")) throw x;
        await c.query(`rollback to savepoint anotar`);
        return { rechazo: h };
      }
    }
    const nuevo = e.estado === "quote" ? null : e.estado;
    // Solo hacia adelante (la base lo vuelve a exigir): un estado viejo o desordenado no mueve nada, solo anota la lectura.
    const avanza = nuevo && nuevo !== d.status && (nuevo === "cancelled" || nuevo === "created" || ordenDe(nuevo) > ordenDe(d.status));
    await c.query(`savepoint mover`);
    try {
      await c.query(`update drive_deliveries set status = case when $2::text is null then status else $2 end, dasher_name = coalesce($3, dasher_name), tracking_url = coalesce($4, tracking_url),
                            support_reference = coalesce($5, support_reference), pickup_eta = coalesce($6::timestamptz, pickup_eta), dropoff_eta = coalesce($7::timestamptz, dropoff_eta),
                            cancelled_by = case when $2 = 'cancelled' then coalesce(cancelled_by, 'doordash') else cancelled_by end,
                            cancel_reason = case when $2 = 'cancelled' then coalesce(cancel_reason, $8) else cancel_reason end,
                            picked_up_at = coalesce(picked_up_at, case when accepted_at is not null or $2 = 'cancelled' then $9::timestamptz end), synced_at = now()
                      where id = $1::bigint`, [entrega, avanza ? nuevo : null, e.dasher, e.seguimiento, e.referenciaSoporte, e.recogidaEstimada, e.entregaEstimada, e.motivoCancelacion, e.recogidaReal]);
    } catch (x) {
      if ((x as { hint?: string })?.hint !== "drive_estado") throw x;
      await c.query(`rollback to savepoint mover`);
      // MER-0b · Se perdió la lectura de «recogido» y la primera que llega ya es la vuelta a la tienda: se anota la recogida y la vuelta, para que la entrega no quede viva.
      const vuelta = avanza && ["enroute_to_return", "arrived_at_return", "returned"].includes(nuevo!) && !!(await c.query(`savepoint vuelta`).then(async () => {
        await c.query(`update drive_deliveries set status = 'picked_up' where id = $1::bigint`, [entrega]);
        return (await c.query(`update drive_deliveries set status = $2, synced_at = now() where id = $1::bigint`, [entrega, nuevo])).rowCount;
      }).catch(async (y) => { if ((y as { hint?: string })?.hint !== "drive_estado") throw y; await c.query(`rollback to savepoint vuelta`); return 0; }));
      if (!vuelta) await c.query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [entrega]);
    }
    await c.query(`insert into drive_events (city_id, delivery_id, external_delivery_id, event_name, idem_key, source, body)
                   select city_id, id, external_delivery_id, 'API_' || upper(status), encode(sha256(convert_to(id::text || '|' || status || '|' || coalesce(dasher_name, ''), 'UTF8')), 'hex'), $2, '{}'::jsonb
                     from drive_deliveries where id = $1::bigint on conflict (idem_key) do nothing`, [entrega, fuente === "sweep" ? "sweep" : "api"]);
    return d;
  });
  if ("rechazo" in antes) return (await deshacerAceptada(entrega, d0.op, d0.ext, antes.rechazo)) === "cancelada" ? "cancelled" : d0.status;
  const ahora = (await db().query<{ status: string; picked: boolean; cancelled_by: string | null }>(`select status, picked_up_at is not null as picked, cancelled_by from drive_deliveries where id = $1::bigint`, [entrega])).rows[0]!;
  if (ahora.status !== antes.status) await efectos(entrega, d0.op, antes.status, ahora.status, ahora.picked, ahora.cancelled_by);
  return ahora.status;
}
const ORDEN: Record<string, number> = { requesting: 0, quote: 0, created: 1, confirmed: 2, enroute_to_pickup: 3, arrived_at_pickup: 4, picked_up: 5, enroute_to_dropoff: 6,
  arrived_at_dropoff: 7, delivered: 8, enroute_to_return: 9, arrived_at_return: 10, returned: 11 };
const ordenDe = (s: string) => ORDEN[s] ?? -1;

/* Lo que pasa en el pedido cuando la entrega cambia (idempotente: cada paso mira si ya está hecho). */
async function efectos(entrega: string, opId: string, antes: string, ahora: string, recogido: boolean, por: string | null): Promise<void> {
  const ev = (kind: string, note: Bi) => db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`, [opId, kind, JSON.stringify(note)]).catch(() => undefined);
  if (ahora === "picked_up" || (ordenDe(ahora) >= 5 && ordenDe(antes) < 5 && ahora !== "cancelled")) {
    const u = await db().query<{ numero: string; merc: boolean }>(`update operations set stage = 'on_the_way', status_detail = case when kind = 'market_order' then 'camino' else status_detail end, updated_at = now()
                                    where id = $1::bigint and status = 'confirmed' and coalesce(stage, '') not in ('on_the_way', 'delivered') returning number as numero, kind = 'market_order' as merc`, [opId]);
    if (u.rows[0]) { await ev("on_the_way", { es: "El Dasher de DoorDash recogió el pedido", en: "The DoorDash Dasher picked up the order" }); await avisarCamino(u.rows[0].numero, u.rows[0].merc); }
  }
  if (ahora === "delivered") {
    const k = (await db().query<{ kind: string }>(`select kind from operations where id = $1::bigint and kind in ('order', 'market_order')`, [opId])).rows[0]?.kind;
    let cerro = false;
    if (k === "market_order") {
      // El mercado se cobra al ENTREGAR, en lib/mercado.ts (como al «Entregado» del repartidor).
      cerro = await (await import("./mercado")).entregadoPorDoorDash(opId);
    } else if (k === "order") {
      cerro = !!(await db().query(`update operations set status = 'done', stage = 'delivered', done_at = now(), updated_at = now() where id = $1::bigint and kind = 'order' and status = 'confirmed'`, [opId])).rowCount;
      if (cerro) {
        await ev("delivered", { es: "Entregado por DoorDash", en: "Delivered by DoorDash" });
        // La comida ya se cobró al aceptar: esto solo repara.
        await (await import("./cobros")).cobrarOperacion(opId).catch(() => undefined);
        await (await import("./correo/recibos")).reciboPedido(opId).catch(() => undefined);
      }
    }
    if (cerro) await (await import("./avisos")).avisarEntregado(opId).catch(() => undefined);
    await cerrarSiFalta(entrega);
    return;
  }
  if (ahora === "returned") {
    // 9dd-10 · Solo el mercado vuelve a la tienda (return_to_pickup; la comida se desecha). El pedido se cierra como DEVUELTO (nunca «Entregado») y se cobra
    // lo real, como en la culpa del cliente (§4.8, BO #4): sin ese cobro el cierre del dinero no puede hacerse (cerrarDrive pide el cobro capturado).
    // El cierre del pedido del mercado y su cobro van DENTRO de cerrarSiFalta (antes de cerrarDrive): un solo camino, también para el barrido.
    await cerrarSiFalta(entrega);
    return;
  }
  if (ahora === "cancelled") {
    if (recogido) {
      // Después de recoger, sin entrega: lo resuelve el equipo («perdido» o «culpa del cliente»), nunca solo.
      await aSoporteTrasRecoger(entrega);
      return;
    }
    if (por === "doordash") {
      // DoorDash la canceló antes de recoger: su cierre (DoorDash no cobra) y otro intento; si no se puede, el panel.
      await cerrarSiFalta(entrega);
      const m = await mandarDrive(opId, "nadie_acepta");
      if (!m.ok && !m.panel) await alPanel(opId);
    }
  }
}
async function avisarCamino(numero: string, merc: boolean) {
  const A = await import("./avisos");
  if (!merc) { await A.avisarPedido(numero, "ord_way").catch(() => undefined); return; }
  const o = (await db().query<{ uid: string; negocio: string }>(`select o.user_id::text as uid, b.name as negocio from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.kind = 'market_order'`, [numero])).rows[0];
  if (o) await A.avisar(o.uid, "merc_camino", { negocio: o.negocio, num: numero }, { ref: ["order", numero] }).catch(() => undefined);
}

/* El cierre del dinero de una entrega terminada, si falta (cerrarDrive no hace nada dos veces). Entregada: «entregado»; devuelta: «culpa_cliente»;
   cancelada por DoorDash antes de recoger: «cancela_doordash». Las demás (cancelada por el negocio o To'Latino) las cierra quien cancela; las de soporte,
   el equipo. Sin cobro capturado todavía (el mercado se cobra al entregar), queda para el barrido.
   9dd-10 (revisión) · ANTES del cierre, el pedido del MERCADO se cierra y se cobra si falta (entregadoPorDoorDash / devueltoPorDoorDash, idempotentes): el
   efecto de «delivered»/«returned» corre una vez, al cambiar el estado; si el proceso cae entre anotar el estado y cerrar el pedido, el barrido (paso 3)
   lo termina aquí. Sin esto el pedido quedaba «en camino», cerrarDrive decía «sin cobro» 7 días y la retención se soltaba sin cobrar. */
const aSoporteTrasRecoger = (entrega: string) => db().query(
  `update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = coalesce(support_reason, 'cancelada_tras_recoger') where id = $1::bigint`, [entrega]);
/* 24 dic · El aviso de que recogió llegó cuando la entrega ya estaba cancelada y cerrada, o con otro viaje en marcha: el equipo de dinero lo sabe, una vez. Lo que no estaba cerrado ya
   pasó a soporte (cerrarSiFalta). */
async function recogidaTardia(entrega: string): Promise<void> {
  const d = (await db().query<{ num: string; total: number; biz: string; city: string }>(
    `select o.number as num, coalesce(o.total_cents, 0)::int as total, d.business_id as biz, d.city_id as city from drive_deliveries d join operations o on o.id = d.operation_id
      where d.id = $1::bigint and d.status = 'cancelled' and d.picked_up_at is not null
        and (exists (select 1 from drive_closures k where k.delivery_id = d.id and k.closing not in ('customer_fault', 'lost')) or exists (select 1 from drive_deliveries x where x.operation_id = d.operation_id and x.id > d.id))`, [entrega])).rows[0];
  if (d) await (await import("./dinero-alertas")).alertar("gateway_review", `drive-recogida-tardia:${entrega}`, { monto: d.total, negocio: d.biz, ciudad: d.city, detalle: {
    es: `DoorDash avisó tarde que ya había recogido el pedido ${d.num}, después de cancelarlo. Puede haber dos viajes o un cierre equivocado: revísalo con DoorDash.`, en: `DoorDash reported late that it had already picked up order ${d.num}, after cancelling it. There may be two trips or a wrong closing: check it with DoorDash.` } }).catch(() => undefined);
}
async function terminarDecidida(entrega: string, negocio: string, kind: string, cierre: Culpa): Promise<void> {
  if (kind === "market_order") await (await import("./mercado")).repararMercado(negocio).catch(() => undefined);
  const a = (await db().query<{ quien: string | null; motivo: string | null }>(
    `select actor_id as quien, reason as motivo from audit_entries where action = 'drive.decidir' and target_kind = 'drive_delivery' and target_id = $1 order by at desc limit 1`, [entrega])).rows[0];
  const r = await cerrarDrive({ entrega, cierre, cobroDoorDash: 0, actorId: a?.quien ?? null, motivo: a?.motivo ?? `DoorDash: ${cierre}` }).catch(() => null);
  if (!r?.ok) await avisarAtascada(entrega, r && !r.ok ? r.msg : null).catch(() => undefined);
}
/* Revisión del 24 dic · Lo decidido que lleva más de una hora sin poder cerrarse (el cobro venció, el banco no contesta, hay una disputa): el equipo de dinero lo sabe, una vez. */
async function avisarAtascada(entrega: string, por: Bi | null): Promise<void> {
  const d = (await db().query<{ num: string; total: number; biz: string; city: string }>(
    `select o.number as num, coalesce(o.total_cents, 0)::int as total, d.business_id as biz, d.city_id as city from drive_deliveries d join operations o on o.id = d.operation_id
      where d.id = $1::bigint and o.done_at < now() - interval '1 hour'`, [entrega])).rows[0];
  if (d) await (await import("./dinero-alertas")).alertar("refund_stuck", `drive-decidido:${entrega}`, { monto: d.total, negocio: d.biz, ciudad: d.city, detalle: {
    es: `El equipo ya decidió qué pasó con el pedido ${d.num} de DoorDash, pero su dinero no se ha podido cerrar. ${por?.es ?? "Revisa el cobro en Stripe."}`, en: `The team already decided what happened to DoorDash order ${d.num}, but its money could not be closed. ${por?.en ?? "Check the charge in Stripe."}` } });
}
/* DoorDash devolvió la comida al negocio porque no pudo entregarla: el pedido termina junto con su cierre (antes se quedaba en curso para siempre). El mercado tiene su camino. */
async function terminarDevuelta(op: string): Promise<void> {
  const n = (await db().query(`update operations set status = 'done', status_detail = 'dd_cliente', done_at = now(), updated_at = now() where id = $1::bigint and kind = 'order' and status = 'confirmed'`, [op])).rowCount;
  if (n) await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'dd_cliente', 'system', $2::jsonb)`,
    [op, JSON.stringify({ es: "DoorDash no pudo entregar el pedido y lo devolvió al negocio", en: "DoorDash could not deliver the order and returned it to the business" })]);
}
async function cerrarSiFalta(entrega: string): Promise<void> {
  const d = (await db().query<{ status: string; cancelled_by: string | null; aceptada: boolean; recogida: boolean; soporte: boolean; cerrada: boolean; op: string; kind: string; detalle: string | null; negocio: string }>(
    `select d.status, d.cancelled_by, d.accepted_at is not null as aceptada, d.picked_up_at is not null as recogida, d.support_at is not null as soporte, exists (select 1 from drive_closures k where k.delivery_id = d.id) as cerrada,
            d.operation_id::text as op, o.kind, o.status_detail as detalle, d.business_id as negocio
       from drive_deliveries d join operations o on o.id = d.operation_id where d.id = $1::bigint`, [entrega])).rows[0];
  if (d && d.kind === "market_order" && (d.status === "delivered" || d.status === "returned")) {
    const M = await import("./mercado");
    if (d.status === "returned") await M.devueltoPorDoorDash(d.op).catch(() => undefined);
    else if (await M.entregadoPorDoorDash(d.op).catch(() => false)) await (await import("./avisos")).avisarEntregado(d.op).catch(() => undefined);
  }
  // 23 dic (doordash-culpas, regla 6) · Lo que el equipo ya decidió se termina con ESA decisión, también en soporte: el cobro del mercado y el cierre (o su devolución, si no se pidió).
  if (d && d.aceptada && CULPA_DE[d.detalle ?? ""]) { await terminarDecidida(entrega, d.negocio, d.kind, CULPA_DE[d.detalle!]!); return; }
  if (!d || d.cerrada || !d.aceptada || d.soporte) return;
  // Cancelada DESPUÉS de recoger: nunca se cierra sola. Si el proceso cayó antes de pasarla a soporte (efectos), pasa aquí.
  if (d.status === "cancelled" && d.recogida) { await aSoporteTrasRecoger(entrega); return; }
  const cierre: Cierre | null = d.status === "delivered" ? "entregado" : d.status === "returned" ? "culpa_cliente" : d.status === "cancelled" && d.cancelled_by === "doordash" ? "cancela_doordash" : null;
  if (!cierre) return;
  if (d.status === "returned" && d.kind === "order") await terminarDevuelta(d.op);
  await cerrarDrive({ entrega, cierre, cobroDoorDash: 0, actorId: null, motivo: `DoorDash: ${cierre}` }).catch(() => undefined);
}

/* ── Cancelar (el negocio o To'Latino) ── */
export type Cancelada = { ok: true; soporte: false } | { ok: false; soporte: boolean; msg: Bi };
/* Revisión 4 de 9dd-3 · Lo más que puede tardar el «aceptar» de DoorDash (INTENTOS de ESPERA_MS con sus esperas entre medias, ≤ 5 s cada una), con margen.
   Mientras una cotización es más nueva que esto, el «aceptar» puede estar en vuelo: la cancelación local NO se hace (si DoorDash acepta justo después, la
   entrega quedaría viva allá y cancelada aquí: DoorDash la entrega y la cobra sin rastro). */
export const ACEPTANDO_S = Math.ceil((INTENTOS * ESPERA_MS + (INTENTOS - 1) * 5_000) / 1000) + 30;
const ACEPTANDO: Bi = { es: "DoorDash está aceptando esta entrega ahora mismo. Prueba otra vez en un minuto.", en: "DoorDash is accepting this delivery right now. Try again in a minute." };
const SIN_RESPUESTA: Bi = { es: "DoorDash no contestó. Prueba otra vez en un momento.", en: "DoorDash did not answer. Try again in a moment." };
export async function cancelarEntregaDrive(x: { opId: string; por: "business" | "tolatino"; actorId: string | null; cancelaPedido: boolean; motivo: string }): Promise<Cancelada> {
  const d = (await db().query<{ id: string; ext: string; status: string; dasher: boolean; soporte: boolean; aceptando: boolean }>(
    `select id::text, external_delivery_id as ext, status, dasher_at is not null as dasher, support_at is not null as soporte,
            coalesce(status = 'quote' and quoted_at > now() - make_interval(secs => $2::int), false) as aceptando
       from drive_deliveries where operation_id = $1::bigint and ${VIVO}`, [x.opId, ACEPTANDO_S])).rows[0];
  if (!d) return { ok: true, soporte: false };
  if (d.status === "requesting" || d.status === "quote") {
    // Revisión 4 · Con el «aceptar» posiblemente en vuelo (una cotización de menos de ACEPTANDO_S), no se cancela aquí: que se intente en un momento. La
    // condición del update lo vuelve a exigir (una que pasa a «quote» entre medias). Pidiendo (requesting) sí: cotizarYAceptar mira que siga pidiendo
    // antes de aceptar (si ya no, no acepta).
    if (d.aceptando && !d.soporte) return { ok: false, soporte: false, msg: ACEPTANDO };
    // En SOPORTE (deshacerAceptada: DoorDash la aceptó, aquí no se pudo anotar y allá no se dejó cancelar) DoorDash la tiene VIVA: marcarla «cancelled» aquí
    // la saca de VIVO (driveVivo falso: el equipo la toma, el barrido la manda otra vez: doble entrega). Se vuelve a cancelar en DoorDash y SOLO si allá
    // salió, «cancelled» aquí; si no, sigue en soporte. La condición support_at is null del update lo vuelve a exigir (una que entra a soporte entre medias).
    if (d.soporte) {
      // Revisión 5 · soltarEnDrive: un 409 de una que DoorDash ya canceló (su lectura dice «cancelled») no la deja en soporte.
      const r = await soltarEnDrive(d.ext);
      if (r.es !== "libre") {
        await db().query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [d.id]);
        return { ok: false, soporte: true, msg: NO.soporte! };
      }
    } else if (d.status === "quote") {
      // Revisión 4 y 5 · Una cotización vieja a la que ya se le mandó el «aceptar» (su respuesta se pudo perder): se pregunta a DoorDash (soltarEnDrive:
      // cancelarla y, si no dice «sí», su lectura). «libre» (cancelada, nunca aceptada —la lectura dice «quote» o 404 unknown_delivery_id— o ya cancelada):
      // se cancela aquí. «viva» (la lectura dice que la tiene, o 409 sin lectura): SOPORTE (el barrido la lee y la anota), nunca «cancelled» aquí. Sin
      // respuesta (un 400, otro 4xx, red, y la lectura tampoco contesta): nada, que se intente otra vez.
      const r = await soltarEnDrive(d.ext);
      if (r.es !== "libre") {
        if (r.es === "sin_respuesta") return { ok: false, soporte: false, msg: SIN_RESPUESTA };
        await db().query(`update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = left($2, 60), synced_at = now() where id = $1::bigint and status in ('requesting', 'quote')`,
          [d.id, `cancelar:${r.motivo ?? r.codigo}`]);
        return { ok: false, soporte: true, msg: NO.soporte! };
      }
    }
    const u = await db().query(`update drive_deliveries set status = 'cancelled', cancelled_by = $2, cancel_reason = 'antes_de_aceptar' where id = $1::bigint and status in ('requesting', 'quote') and (support_at is null or $3)
                                  and ($3 or status = 'requesting' or quoted_at is null or quoted_at <= now() - make_interval(secs => $4::int))`, [d.id, x.por, d.soporte, ACEPTANDO_S]);
    // Nada que cancelar aquí: cambió entre medias (DoorDash la aceptó, o entró a soporte). Si sigue viva, NO se dice «cancelada»: que se intente otra vez.
    if (!u.rowCount && (await driveVivo(db(), x.opId))) return { ok: false, soporte: false, msg: { es: "La entrega de DoorDash cambió mientras la cancelabas. Prueba otra vez.", en: "The DoorDash delivery changed while you were cancelling it. Try again." } };
    return { ok: true, soporte: false };
  }
  const r = await cancelarDrive(d.ext);
  if (!r.ok) {
    if (r.estado === 409) {
      // §4.7: con Dasher asignado DoorDash no deja cancelar por la API: queda en SOPORTE (lo ve el equipo) y el pedido sigue.
      await db().query(`update drive_deliveries set support_at = coalesce(support_at, now()), support_reason = left($2, 60) where id = $1::bigint`, [d.id, r.motivo ?? r.codigo]);
      return { ok: false, soporte: true, msg: { es: "DoorDash ya asignó un Dasher: la cancelación pasa a soporte.", en: "DoorDash already assigned a Dasher: the cancellation goes to support." } };
    }
    return { ok: false, soporte: false, msg: SIN_RESPUESTA };
  }
  await db().query(`update drive_deliveries set status = 'cancelled', cancelled_by = $2, cancel_reason = 'cancelled_by_creator', synced_at = now() where id = $1::bigint and status not in ('delivered', 'returned', 'cancelled')`, [d.id, x.por]);
  // El cierre hace la devolución al cliente si el pedido se cancela (cancelaPedido): quien llama NO llama además a devolverAlCancelar.
  const k = await cerrarDrive({ entrega: d.id, cierre: x.por === "business" ? "cancela_negocio" : "cancela_tolatino", cobroDoorDash: 0, cancelaPedido: x.cancelaPedido, actorId: x.actorId, motivo: x.motivo });
  if (!k.ok) return { ok: false, soporte: false, msg: k.msg };
  return { ok: true, soporte: false };
}

/* ── ¿Tiene el pedido un DoorDash vivo? (el equipo no lo toma; la oferta no sale) ── */
/* 24 dic (doordash-culpas, regla 7) · Lo que el Dasher ya recogió no lo toma nadie más, aunque DoorDash lo haya cancelado: lo decide el equipo. La base lo repite (0861). */
export async function driveRecogido(c: Q, opId: string): Promise<boolean> {
  return !!(await c.query(`select 1 from drive_deliveries where operation_id = $1::bigint and picked_up_at is not null`, [opId])).rowCount;
}
export async function driveVivo(c: Q, opId: string, oRecogido = false): Promise<boolean> {
  if (oRecogido && await driveRecogido(c, opId)) return true; // lo que el Dasher ya recogió tampoco lo toma nadie más, aunque su entrega se haya cancelado
  return !!(await c.query(`select 1 from drive_deliveries where operation_id = $1::bigint and ${VIVO}`, [opId])).rowCount;
}

/* ── «Nadie»: el respaldo. Lo llama el despacho del equipo (repartidor-auto) cuando nadie está en línea o nadie acepta. true = DoorDash lo tomó o lo
   está pidiendo (no se avisa «nadie»); false = sigue lo de siempre (el panel). ── */
export async function respaldoDrive(negocio: string, numero: string, razon: "nadie_en_linea" | "nadie_acepta"): Promise<boolean> {
  const op = (await db().query<{ id: string }>(`select id::text from operations where business_id = $1 and number = $2 and kind in ('order', 'market_order')`, [negocio, numero])).rows[0];
  if (!op) return false;
  const p = await driveSePuede(db(), op.id);
  if (!p.ok) return false;
  // 9dd-10 (revisión) · A SU HORA también aquí (el tercer camino: la oferta sola de repartidor-auto ofrece a rep_programado_min y su «nadie» llega antes
  // de los 20 min): true = DoorDash lo llevará (no se avisa «nadie»); la oferta sola vuelve a pasar cada minuto y a su hora lo manda (o el barrido, paso 4).
  if (!(await driveASuHora(db(), op.id))) return true;
  const m = await mandarDrive(op.id, razon);
  return m.ok || !m.panel;
}

/* ── El barrido (cada minuto; lib/barrido.ts «drive») ── */
export async function barridoDrive(): Promise<number> {
  // 0 · «Por firmar» (9dd-10): lo que ya no se puede firmar sale de la cola y lo que quedó sin aviso lo recibe. Antes de lo demás y también con Drive apagado:
  //     liberar una entrega en soporte no necesita las llaves de DoorDash (lib/drive-firmas.ts).
  const nf = await firmasDelBarrido();
  // Revisión 6 · Sin llaves (apagado) no se puede preguntar a DoorDash: las atascadas pidiendo pasan igual a soporte con aviso (aSoporteSinRespuesta).
  if (modoDrive() === "apagado") return (await aSoporteSinRespuesta(null).catch(() => 0)) + (await reintentarRecobrosDrive());
  let n = nf;
  // 1 · Atascadas pidiendo: menos de 10 min, se reintenta; más, se pregunta a DoorDash y, solo si allá no la tienen, al panel (soltarAtascada). Las de
  // SOPORTE no (DoorDash la tiene viva y no se dejó cancelar): van en 2; salvo las de «sin_respuesta», que se siguen preguntando aquí.
  const P = (await db().query<{ id: string; op: string; ext: string; viejo: boolean }>(
    `select id::text, operation_id::text as op, external_delivery_id as ext, created_at < now() - interval '10 minutes' as viejo from drive_deliveries where status in ('requesting', 'quote') and (support_at is null or support_reason = 'sin_respuesta') and updated_at < now() - interval '1 minute' order by drive_deliveries.id limit 50`)).rows;
  for (const x of P) {
    if (x.viejo) { await soltarAtascada(x.id, x.op, x.ext).catch(() => undefined); n++; continue; }
    await cotizarYAceptar(x.id, x.op, true).catch(() => undefined); n++;
  }
  // 2 · Activas sin leer en 5 min (un aviso perdido): se leen.
  const A = (await db().query<{ id: string }>(
    `select id::text from drive_deliveries where (status not in ('requesting', 'quote', 'quote_rejected', 'delivered', 'returned', 'cancelled') or (status in ('requesting', 'quote') and support_at is not null))
        and coalesce(synced_at, created_at) < now() - interval '5 minutes' order by synced_at nulls first limit 50`)).rows;
  for (const x of A) { await sincronizarDrive(x.id, "sweep").catch(() => undefined); n++; }
  // 3 · Terminadas sin cierre (el mercado: el cobro llega al entregar).
  const C = (await db().query<{ id: string }>(
    `select d.id::text from drive_deliveries d where d.status in ('delivered', 'returned', 'cancelled') and d.accepted_at is not null and d.support_at is null
        and not exists (select 1 from drive_closures k where k.delivery_id = d.id) and d.updated_at > now() - interval '7 days' order by d.id limit 50`)).rows;
  // 3b · Lo decidido por el equipo que quedó a medias: sin cierre, o con el cierre y su devolución sin pedir (una que Stripe dio por fallida cuenta como pedida: esa la ve el equipo de
  //      dinero). Y lo que Ayuda devolvió por culpa de DoorDash sin su nota en el libro.
  const M = (await qAcceso<{ id: string }>({ sistema: "drive" },
    `select d.id::text from drive_deliveries d join operations o on o.id = d.operation_id left join drive_closures k on k.delivery_id = d.id
      where d.status in ('returned', 'cancelled') and d.picked_up_at is not null and o.status = 'done' and o.status_detail in ('dd_perdido', 'dd_cliente')
        and o.updated_at < now() - interval '1 minute' and d.id = (select max(x.id) from drive_deliveries x where x.operation_id = d.operation_id)
        and (k.delivery_id is null or k.customer_refund_cents > coalesce((select sum(r.amount_cents) from payments p join refunds r on r.payment_id = p.id
                where p.operation_id = d.operation_id and split_part(r.idem_key, '~fallida-', 1) = 'drive-dev-' || d.id || '-p' || p.id), 0)
               and exists (select 1 from payments p where p.operation_id = d.operation_id and p.kind in ('full', 'extra') and p.status in ('captured', 'partially_refunded')
                             and cobro_queda(p.id) > 0))
      order by o.done_at < now() - interval '1 day', d.id limit 50`)).rows;
  for (const x of [...C, ...M]) { await cerrarSiFalta(x.id).catch(() => undefined); n++; }
  n += await anotarAbsorbidoAyuda().catch(() => 0);
  // 4 · Los que tocan DoorDash: «always» listos y «fallback» sin oferta sola pasada la espera de la ciudad; sin repartidor, sin Drive vivo, sin «nadie».
  //     Revisión 5 (F) · Ni uno cuya entrega canceló el NEGOCIO (cancelled_by = 'business'): el negocio no quiso DoorDash; el pedido queda en su panel.
  const D = (await db().query<{ id: string; modo: string }>(
    `select o.id::text, (drive_regla_negocio(o.business_id)).drive_mode as modo
       from operations o join operation_drive_splits s on s.operation_id = o.id left join delivery_settings ds on ds.business_id = o.business_id
      where o.kind in ('order', 'market_order') and o.mode = 'delivery' and o.status = 'confirmed' and o.driver_id is null and coalesce(o.stage, '') <> 'delivered'
        and not (o.details ? 'rep_nadie') and flag_en_ciudad('reparto.drive', o.city_id)
        and not exists (select 1 from drive_deliveries d where d.operation_id = o.id and (${VIVO.replace("status", "d.status")} or d.status in ('delivered', 'returned') or d.picked_up_at is not null or (d.status = 'cancelled' and d.cancelled_by = 'business')))
        and (o.kind = 'order' or o.status_detail = 'listo')
        and not exists (select 1 from delivery_offers f where f.operation_id = o.id and f.status = 'open' and f.expires_at > now())
        and ((drive_regla_negocio(o.business_id)).drive_mode = 'always'
             or ((drive_regla_negocio(o.business_id)).drive_mode = 'fallback' and not coalesce(ds.auto_offer, false)
                 and coalesce(o.confirmed_at, o.sent_at) < now() - make_interval(mins => (select l.espera_min from drive_limites(o.city_id) l))))
        and ${A_SU_HORA}
      order by o.id limit 50`)).rows;
  for (const x of D) { const m = await mandarDrive(x.id, x.modo === "always" ? "siempre" : "nadie_acepta").catch(() => null); if (m && !m.ok && m.panel) await alPanel(x.id); n++; }
  // 5 · Altas de negocio pendientes (cada 10 min como mucho, 20 intentos). 9dd-8 · Decidido: también las de un negocio pausado por el equipo (0430). Dar de
  //     alta la tienda en DoorDash no manda ningún pedido ni mueve dinero (eso lo frena drive_puede_negocio) y al reanudar ya está lista.
  const T = (await db().query<{ b: string }>(`select business_id as b from drive_stores where status <> 'ok' and tries < 20 and updated_at < now() - interval '10 minutes' limit 20`)).rows;
  for (const x of T) await asegurarTienda(x.b).catch(() => undefined);
  // 6 · Los recobros pendientes (lib/drive-dinero.ts).
  n += await reintentarRecobrosDrive();
  // 7 · Las huérfanas que DoorDash no dejó cancelar: otra vez a cancelar allá.
  n += await reintentarHuerfanas().catch(() => 0);
  // 8 · Las que llevan más de SOPORTE_HORAS en soporte sin resolverse (y las huérfanas sin aviso): un aviso al equipo, una vez por entrega.
  await avisarSoporteAtascado().catch(() => undefined);
  return n;
}
/* 9dd-10 · El paso de «Por firmar» del barrido. Nunca rompe el barrido. */
async function firmasDelBarrido(): Promise<number> {
  try {
    const { barridoFirmasDrive, FIRMA_HORAS } = await import("./drive-firmas");
    return await barridoFirmasDrive(FIRMA_HORAS);
  } catch (e) { console.error(`[drive] «Por firmar»: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return 0; }
}

/* Revisión 5 (capa 3) · Una entrega atascada pidiendo más de 10 min. Antes de soltarla aquí y mandar el pedido al panel se LEE en DoorDash (un «aceptar» cuya
   respuesta se perdió la deja viva allá; pasados 10 min ya no hay ninguno en vuelo: la cotización vence a los 5). «libre» (la lectura dice «quote» o
   «cancelled», o 404 unknown_delivery_id): rechazada y al panel. «viva»: DoorDash la está llevando; se anota por la lectura (sincronizarDrive, que también
   deshace lo que la base no deja anotar) y el pedido NO va al panel. Sin respuesta: el barrido vuelve a preguntar cada minuto y, pasados
   SIN_RESPUESTA_MIN desde que nació la entrega, la pasa a SOPORTE con aviso al equipo al momento (aSoporteSinRespuesta): el pedido nunca queda sin nadie y
   sin aviso. Se sigue preguntando: si DoorDash contesta que no la tiene, se suelta y va al panel; si la tiene, se anota y sale de soporte. */
export const SIN_RESPUESTA_MIN = 30;
export async function soltarAtascada(entrega: string, opId: string, ext: string): Promise<void> {
  const g = await preguntarDrive(ext);
  if (g.es === "sin_respuesta") {
    await db().query(`update drive_deliveries set synced_at = now() where id = $1::bigint`, [entrega]);
    await aSoporteSinRespuesta(entrega);
    return;
  }
  if (g.es === "viva") { await sincronizarDrive(entrega, "sweep"); return; }
  const u = await db().query(`update drive_deliveries set status = 'quote_rejected', cancel_reason = 'sin_respuesta' where id = $1::bigint and status in ('requesting', 'quote')
                                and (support_at is null or support_reason = 'sin_respuesta')`, [entrega]);
  if (u.rowCount) await alPanel(opId);
}
/* Revisión 6 · Las que siguen pidiendo sin soporte más de SIN_RESPUESTA_MIN desde que nacieron (created_at: siempre está y no cambia; quoted_at falta en las
   que no se llegaron a cotizar) y DoorDash no contesta (o no hay llaves): a SOPORTE «sin_respuesta», sin soltarlas, y aviso al equipo al momento. */
async function aSoporteSinRespuesta(soloEntrega: string | null): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `update drive_deliveries set support_at = now(), support_reason = 'sin_respuesta', synced_at = now()
      where status in ('requesting', 'quote') and support_at is null and created_at < now() - make_interval(mins => $1::int) and ($2::bigint is null or id = $2::bigint)
      returning id::text`, [SIN_RESPUESTA_MIN, soloEntrega])).rows;
  for (const x of L) await avisarSoporteAtascado(x.id).catch(() => undefined);
  return L.length;
}

/* Soporte atascado: una entrega en SOPORTE (DoorDash la tiene viva y no se dejó cancelar, o cancelada después de recoger sin su cierre) que pasa de
   SOPORTE_HORAS sin resolverse. El aviso «din_aviso» (9dd-9: sin el «Míralo en Planes › Ingresos» de din_alerta; su enlace lleva al pedido) al equipo de dinero de su ciudad (Admin y Finanzas; el mismo de dinero-alertas y repartidor-dinero),
   UNA vez por entrega: la marca es el propio aviso (ref drive_soporte:<entrega>, o drive_huerfana:<entrega> la huérfana —revisión 5: su propia marca, no
   la de las 24 h—; índice notifications_ref_idx). El barrido central corre con su candado
   (un solo trabajador). Las HUÉRFANAS (revisión 4: aquí terminadas, vivas allá) avisan sin esperar: huerfana() la llama con su id al momento y, si no
   había a quién, el barrido la vuelve a intentar. Devuelve cuántas avisó. */
export const SOPORTE_HORAS = 24;
export async function avisarSoporteAtascado(soloEntrega: string | null = null): Promise<number> {
  const L = (await db().query<{ id: string; ciudad: string; numero: string; desde: string; at: Date; tz: string; huerfana: boolean; razon: string | null }>(
    `select d.id::text, d.city_id as ciudad, o.number as numero, to_char(d.support_at at time zone ci.timezone, 'YYYY-MM-DD HH24:MI') as desde, d.support_at as at, ci.timezone as tz,
            d.support_reason like 'huerfana:%' as huerfana, d.support_reason as razon
       from drive_deliveries d join operations o on o.id = d.operation_id join cities ci on ci.id = d.city_id
      where d.support_at is not null and ($2::bigint is null or d.id = $2::bigint)
        and ((d.support_at < now() - make_interval(hours => $1::int)
              and (${VIVO.replace("status", "d.status")} or (d.accepted_at is not null and not exists (select 1 from drive_closures k where k.delivery_id = d.id))))
             or d.support_reason like 'huerfana:%'
             or (d.support_reason in ('sin_respuesta', 'otra_cuenta') and ${VIVO.replace("status", "d.status")}))
        and not exists (select 1 from notifications n where n.ref_kind = (case when d.support_reason like 'huerfana:%' then 'drive_huerfana' else 'drive_soporte' end) and n.ref_id = d.id::text)
        and exists (select 1 from staff_members e where e.status = 'active' and e.role = any(array['admin', 'finanzas']) and (cardinality(coalesce(e.cities, '{}'::text[])) = 0 or d.city_id = any(e.cities)))
      order by d.support_at limit 50`, [SOPORTE_HORAS, soloEntrega])).rows;
  let n = 0;
  for (const x of L) {
    const ids = (await db().query<{ id: string }>(
      `select m.user_id::text as id from staff_members m where m.status = 'active' and m.role in ('admin', 'finanzas')
          and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $1::text = any(m.cities))`, [x.ciudad])).rows.map((r) => r.id);
    if (!ids.length) continue;
    // 9dd-9 (LAUNCH «menores del aviso» y «aviso doble huerfana() + barrido») · UNA vez por entrega aunque huerfana() y el barrido lleguen a la vez: con el
    // candado de esa entrega se vuelve a mirar la marca (el aviso ya escrito por el otro) y se avisa dentro; el otro espera y ya la ve.
    const marca = x.huerfana ? "drive_huerfana" : "drive_soporte";
    // OA · La hora de la entrega es la de su ciudad; la sigla, solo si su reloj difiere del de la casa.
    const s = sigla(x.at, x.tz), desde = s ? `${x.desde} ${s}` : x.desde;
    if (await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`drive_aviso:${marca}:${x.id}`]);
      if ((await c.query(`select 1 from notifications n where n.ref_kind = $1 and n.ref_id = $2 limit 1`, [marca, x.id])).rowCount) return true;
      await (await import("./avisos")).avisarMuchos(ids, "din_aviso", x.razon === "sin_respuesta"
      ? { es: { que: "una entrega de DoorDash sin respuesta", detalle: `DoorDash no contesta sobre la entrega del pedido ${x.numero} desde hace más de ${SIN_RESPUESTA_MIN} min (desde ${desde}): puede tenerla o no, y el pedido no vuelve solo al panel. Revísala con DoorDash; si contesta que no la tiene, se suelta sola` },
          en: { que: "a DoorDash delivery with no answer", detalle: `DoorDash has not answered about the delivery for order ${x.numero} for more than ${SIN_RESPUESTA_MIN} min (since ${desde}): it may or may not have it, and the order does not go back to the dashboard by itself. Check it with DoorDash; if it answers that it does not have it, it is released by itself` } }
      : x.razon === "otra_cuenta"
      ? { es: { que: "una entrega de DoorDash de otra cuenta", detalle: `La entrega del pedido ${x.numero} se aceptó con otra cuenta o llave de DoorDash y la de ahora no la encuentra (desde ${desde}): puede seguir viva en la otra. Revísala en esa cuenta antes de mover el pedido` },
          en: { que: "a DoorDash delivery from another account", detalle: `The delivery for order ${x.numero} was accepted with another DoorDash account or key and the current one cannot find it (since ${desde}): it may still be live in the other one. Check it in that account before moving the order` } }
      : x.huerfana
      ? { es: { que: "una entrega de DoorDash cancelada aquí y viva en DoorDash", detalle: `La entrega del pedido ${x.numero} se canceló aquí mientras DoorDash la aceptaba y DoorDash no dejó cancelarla (desde ${desde}): puede entregarla y cobrarla. Cancélala con DoorDash por soporte` },
          en: { que: "a DoorDash delivery cancelled here and live at DoorDash", detalle: `The delivery for order ${x.numero} was cancelled here while DoorDash was accepting it and DoorDash would not let it be cancelled (since ${desde}): it may deliver and charge it. Cancel it with DoorDash support` } }
      : { es: { que: "una entrega de DoorDash atascada en soporte", detalle: `La entrega del pedido ${x.numero} lleva más de ${SOPORTE_HORAS} h en soporte (desde ${desde}): DoorDash la tiene y no se resolvió sola. Revísala con DoorDash antes de mover el pedido` },
          en: { que: "a DoorDash delivery stuck in support", detalle: `The delivery for order ${x.numero} has been in support for more than ${SOPORTE_HORAS} h (since ${desde}): DoorDash has it and it did not resolve by itself. Check it with DoorDash before moving the order` } },
      { href: `/admin/transacciones?q=${encodeURIComponent(x.numero)}`, ref: [x.huerfana ? "drive_huerfana" : "drive_soporte", x.id] });
      return false;
    })) continue;
    n++;
  }
  return n;
}

/* Un cierre manual (el equipo; lib/drive-staff.ts exige el permiso): lo que DoorDash no cerró solo. */
export async function recobrosDe(opId: string) { return ejecutarRecobrosDrive(opId); }
export type { EstadoDrive };
