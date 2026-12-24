import "server-only";
import { db } from "./db";
import { limitesDrive } from "./drive-dinero";
import { antesDeAceptar, costoDeCancelar, ejemploDrive, pasoCancelar, type ReglaPantalla } from "./drive-panel-calculo";
import { hora } from "./pedir";

/* 9dd-6 (BN, BP y BS; plan docs/diseno/plan/doordash-drive.md §1.3) · LO QUE LEE EL PANEL DEL NEGOCIO de DoorDash Drive. Solo lectura: nada aquí mueve dinero ni
   despacha (eso es de lib/drive-despacho.ts, lib/drive-dinero.ts y la puerta lib/drive-staff.ts). Todo detrás de «reparto.drive» (apagado de fábrica): con el
   interruptor apagado en la ciudad, estas funciones devuelven null / vacío y el panel queda como antes. Los montos y los textos con montos los pone el
   servidor (guardián drivePrecioDelServidor): la pantalla solo los muestra. */
type Bi = { es: string; en: string };
const hm2m = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };

/* ── Entrega › DoorDash de respaldo ── */
export type DriveAjustes = {
  /* ¿Se puede encender Drive aquí? false = el negocio no lo lleva (lo dice `motivo` si hay uno que contar). */
  puede: boolean; motivo: Bi | null;
  vista: string | null;                                   // la regla que rige ahora (id): lo que vio la pantalla; otra persona que cambie mientras tanto no se pisa
  valores: ReglaPantalla;
  limites: { clienteMin: number; topeMax: number };
  ejemplo: Bi;                                            // la fila kv calculada AQUÍ (BS #3)
  cocinaCasa: boolean; leyes: boolean;                    // BP · declara que cocina en casa; ya aceptó cumplir las leyes de comida de su estado
};
export const DRIVE_DE_FABRICA: ReglaPantalla = { modo: "off", cliente: "fixed", cargo: 300, desde: 0, rebajado: 0, tope: 500 };

export async function driveAjustes(negocio: string): Promise<DriveAjustes | null> {
  const b = (await db().query<{ ciudad: string; on: boolean; puede: boolean; cat: boolean; casa: boolean; sin_casa: boolean; regla: string | null; modo: ReglaPantalla["modo"] | null; cliente: ReglaPantalla["cliente"] | null;
    cargo: number | null; desde: number | null; rebajado: number | null; tope: number | null; fee: number | null; leyes: boolean }>(
    `select b.city_id as ciudad, flag_en_ciudad('reparto.drive', b.city_id) as on, drive_puede_negocio(b.id) as puede, drive_categoria_ok(b.id) as cat, drive_cocina_casa(b.id) as casa,
            flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id) as sin_casa,
            r.id::text as regla, r.drive_mode as modo, r.customer_mode as cliente, r.customer_fee_cents as cargo, r.over_cents as desde, r.reduced_fee_cents as rebajado, r.business_cap_cents as tope,
            d.fee_cents as fee,
            exists (select 1 from audit_entries a where a.action = 'negocio.leyes_comida' and a.target_kind = 'business' and a.target_id = b.id) as leyes
       from businesses b left join delivery_settings d on d.business_id = b.id, lateral drive_regla_negocio(b.id) r
      where b.id = $1`, [negocio])).rows[0];
  if (!b || !b.on) return null;
  const L = await limitesDrive(db(), b.ciudad);
  const lim = { clienteMin: L.clienteMin, topeMax: L.topeMax };
  if (!b.puede || !b.cat) {
    // La cocina de casa con la clave de su ciudad encendida (el Super Admin dijo «no»): se dice. 9dd-4: su familia o subcategoría fuera de la lista de su
    // ciudad (licorería, tabaquería…), también. Lo demás (sin Pedidos, sin productos) no ofrece el bloque.
    const motivo: Bi | null = b.puede && !b.cat ? { es: "En tu ciudad DoorDash no es por ahora para tu tipo de negocio. Tu equipo lleva los pedidos.", en: "In your city DoorDash is not for your kind of business for now. Your team delivers your orders." }
      : b.casa && b.sin_casa ? { es: "En tu ciudad, DoorDash no lleva por ahora pedidos de cocinas de casa. Tu equipo lleva los pedidos.", en: "In your city, DoorDash does not carry home-kitchen orders for now. Your team delivers your orders." } : null;
    return motivo ? { puede: false, motivo, vista: b.regla, valores: DRIVE_DE_FABRICA, limites: lim, ejemplo: { es: "", en: "" }, cocinaCasa: b.casa, leyes: b.leyes } : null;
  }
  // Sin regla guardada: apagado, con el cargo de entrega que ya tiene el negocio (el cliente no ve diferencia entre equipo y DoorDash).
  const v: ReglaPantalla = b.regla
    ? { modo: b.modo!, cliente: b.cliente!, cargo: b.cargo!, desde: b.desde!, rebajado: b.rebajado!, tope: Math.min(b.tope!, L.topeMax) }
    : { ...DRIVE_DE_FABRICA, cargo: Math.max(L.clienteMin, b.fee ?? DRIVE_DE_FABRICA.cargo), tope: Math.min(DRIVE_DE_FABRICA.tope, L.topeMax) };
  return { puede: true, motivo: null, vista: b.regla, valores: v, limites: lim, ejemplo: ejemploDrive(v, L.clienteMin), cocinaCasa: b.casa, leyes: b.leyes };
}

/* ── Pedidos › detalle: «Lo lleva DoorDash» ── */
export type DriveVista = {
  estado: string; vivo: boolean;
  dasher: string | null; vehiculo: string | null; llegaLocal: string | null; llegaCliente: string | null; seguimiento: string | null;
  costo: number; costoReal: boolean; cliente: number; cubres: number; propina: number;
  cancelar: { puede: boolean; costo: Bi; soporte: boolean };
  porQue: string | null;                                  // nadie_en_linea · nadie_acepta · siempre · a_mano
  pasos: { t: Bi; at: string; now?: boolean }[];
};
export async function driveDePedido(negocio: string, numero: string): Promise<DriveVista | null> {
  if (!/^(?:M-)?\d{1,12}$/.test(numero)) return null;
  const d = (await db().query<{ status: string; dasher: string | null; vehiculo: string | null; tracking: string | null; fee: number | null; tax: number | null; tip: number | null; qfee: number | null; qtax: number | null;
    cli: number; tip_split: number; soporte: boolean; razon: string | null; creado: string; aceptada: string | null; dasher_at: string | null; recogida: string | null; entregada: string | null; devuelta: string | null; cancelada: string | null;
    pickup_eta: string | null; dropoff_eta: string | null; cancelled_by: string | null }>(
    `select d.status, d.dasher_name as dasher, d.dasher_vehicle as vehiculo, d.tracking_url as tracking, d.fee_cents as fee, d.tax_cents as tax, d.tip_cents as tip, d.quote_fee_cents as qfee, d.quote_tax_cents as qtax,
            coalesce(s.customer_cents, 0) as cli, coalesce(s.tip_cents, 0) as tip_split, d.support_at is not null as soporte, d.dispatch_reason as razon,
            to_char(d.created_at at time zone c.timezone, 'HH24:MI') as creado, to_char(d.accepted_at at time zone c.timezone, 'HH24:MI') as aceptada, to_char(d.dasher_at at time zone c.timezone, 'HH24:MI') as dasher_at,
            to_char(d.picked_up_at at time zone c.timezone, 'HH24:MI') as recogida, to_char(d.delivered_at at time zone c.timezone, 'HH24:MI') as entregada, to_char(d.returned_at at time zone c.timezone, 'HH24:MI') as devuelta,
            to_char(d.cancelled_at at time zone c.timezone, 'HH24:MI') as cancelada, to_char(d.pickup_eta at time zone c.timezone, 'HH24:MI') as pickup_eta, to_char(d.dropoff_eta at time zone c.timezone, 'HH24:MI') as dropoff_eta, d.cancelled_by
       from drive_deliveries d join operations o on o.id = d.operation_id join cities c on c.id = o.city_id left join operation_drive_splits s on s.operation_id = o.id
      where o.business_id = $1 and o.number = $2 and o.kind in ('order', 'market_order') and d.status <> 'quote_rejected' and flag_en_ciudad('reparto.drive', o.city_id)
      order by d.attempt desc limit 1`, [negocio, numero])).rows[0];
  if (!d) return null;
  const costoReal = d.fee != null && d.tax != null, costo = costoReal ? d.fee! + d.tax! : (d.qfee ?? 0) + (d.qtax ?? 0);
  const cancelarPaso = pasoCancelar(d.status);
  const vivo = !["delivered", "returned", "cancelled"].includes(d.status);
  const T = (es: string, en: string, at: string | null | undefined, now = false) => (at ? [{ t: { es, en }, at: hora(hm2m(at)), now }] : []);
  const ultimo = d.status === "cancelled" ? "cancelada" : d.status === "returned" ? "devuelta" : d.status === "delivered" ? "entregada" : null;
  const pasos = [
    ...T("Pedimos el viaje a DoorDash", "We asked DoorDash for the trip", d.creado),
    ...T("DoorDash aceptó el viaje", "DoorDash accepted the trip", d.aceptada),
    ...T(d.dasher ? `Dasher asignado · ${d.dasher}` : "Dasher asignado", d.dasher ? `Dasher assigned · ${d.dasher}` : "Dasher assigned", d.dasher_at),
    ...T("Recogió el pedido", "Picked up the order", d.recogida),
    ...T("Entregado", "Delivered", d.entregada), ...T("Devuelto al local", "Returned to your place", d.devuelta),
    ...T(d.cancelled_by === "business" ? "Cancelado por ti" : d.cancelled_by === "doordash" ? "Cancelado por DoorDash" : "Cancelado", d.cancelled_by === "business" ? "Cancelled by you" : d.cancelled_by === "doordash" ? "Cancelled by DoorDash" : "Cancelled", d.cancelada),
  ];
  if (pasos.length && !ultimo) pasos[pasos.length - 1]!.now = true;
  return {
    estado: d.status, vivo, dasher: d.dasher, vehiculo: d.vehiculo, llegaLocal: d.pickup_eta && vivo && !d.recogida ? hora(hm2m(d.pickup_eta)) : null, llegaCliente: d.dropoff_eta && vivo ? hora(hm2m(d.dropoff_eta)) : null,
    seguimiento: vivo ? d.tracking : null /* el enlace solo mientras el viaje sigue */, costo, costoReal, cliente: d.cli, cubres: Math.max(0, costo - d.cli), propina: d.tip ?? d.tip_split,
    cancelar: { puede: vivo && cancelarPaso !== "recogido" && cancelarPaso !== "final", costo: costoDeCancelar(d.status, costo), soporte: d.soporte }, porQue: d.razon, pasos,
  };
}

/* Pedidos › antes de aceptar: lo que costaría si el pedido cae a DoorDash, con lo que el cliente ya pagó (congelado al pedir). null = el pedido no va por Drive. */
export async function driveAntesDeAceptar(negocio: string, numero: string): Promise<{ nota: Bi; siempre: boolean } | null> {
  if (!/^(?:M-)?\d{1,12}$/.test(numero)) return null;
  const r = (await db().query<{ cli: number; tope: number; modo: string; mi: number | null; vivo: boolean }>(
    `select s.customer_cents as cli, least(s.business_cap_cents, l.tope_max) as tope, r.drive_mode as modo, nullif(o.details->'to'->>'mi', '')::float8 as mi,
            flag_en_ciudad('reparto.drive', o.city_id) and drive_puede_negocio(o.business_id) as vivo
       from operations o join operation_drive_splits s on s.operation_id = o.id join business_drive_rules r on r.id = s.rule_id, lateral drive_limites(o.city_id) l
      where o.business_id = $1 and o.number = $2 and o.kind in ('order', 'market_order') and o.status = 'pending' and o.mode = 'delivery'`, [negocio, numero])).rows[0];
  if (!r || !r.vivo || r.modo === "off") return null;
  return { nota: antesDeAceptar(r.mi, r.cli, r.tope), siempre: r.modo === "always" };
}

/* 9dd-4 (§5) · Pedidos › detalle: POR QUÉ este pedido no va con DoorDash (un artículo que DoorDash no lleva, el valor, la distancia o la categoría del negocio),
   con la misma función que el despacho (driveSePuede). Solo si el negocio tiene DoorDash encendido, el pedido es con entrega y todavía no tiene una
   entrega de DoorDash. null = nada que decir. */
export async function drivePorQueNo(negocio: string, numero: string): Promise<Bi | null> {
  if (!/^(?:M-)?\d{1,12}$/.test(numero)) return null;
  const o = (await db().query<{ id: string }>(
    `select o.id::text from operations o, lateral drive_regla_negocio(o.business_id) r
      where o.business_id = $1 and o.number = $2 and o.kind in ('order', 'market_order') and o.mode = 'delivery' and o.status in ('pending', 'confirmed')
        and flag_en_ciudad('reparto.drive', o.city_id) and r.id is not null and r.drive_mode <> 'off'
        and not exists (select 1 from drive_deliveries d where d.operation_id = o.id)`, [negocio, numero])).rows[0];
  if (!o) return null;
  const p = await (await import("./drive-despacho")).driveSePuede(db(), o.id, { alCotizar: true });
  return !p.ok && p.prohibido ? p.msg : null;
}

/* ── Cobros › la semana ── */
export type DriveSemana = { n: number; cubierto: number; devuelto: number; propina: number; deuda: number };
export async function driveDeLaSemana(negocio: string): Promise<DriveSemana | null> {
  const r = (await db().query<{ on: boolean; n: number; cubierto: number; devuelto: number; propina: number; deuda: number }>(
    `with c as (select timezone as tz, id as ciudad from cities where id = (select city_id from businesses where id = $1)),
          w as (select date_trunc('week', now() at time zone c.tz) as ini from c),
          x as (select r.delivery_id, r.kind, r.amount_cents from drive_recoveries r, c, w where r.business_id = $1 and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id)) and r.created_at at time zone c.tz >= w.ini),
          v as (select d.id, greatest(0, d.fee_cents + d.tax_cents - coalesce(s.customer_cents, 0)) as n, coalesce(d.tip_cents, 0) as tip
                  from drive_deliveries d left join operation_drive_splits s on s.operation_id = d.operation_id
                 where d.id in (select delivery_id from x where kind in ('reverse', 'carry')))
     select (select flag_en_ciudad('reparto.drive', c.ciudad) from c) as on, (select count(*) from v)::int as n, coalesce((select sum(n) from v), 0)::int as cubierto,
            coalesce((select sum(amount_cents) from x where kind = 'return'), 0)::int as devuelto, coalesce((select sum(tip) from v), 0)::int as propina,
            coalesce((select sum(case kind when 'carry' then amount_cents when 'carry_settled' then -amount_cents else 0 end) from x), 0)::int as deuda`, [negocio])).rows[0];
  if (!r || !r.on) return null; // con «reparto.drive» apagado, Cobros queda como siempre (la prueba pan9dd6 lo exige)
  return { n: r.n, cubierto: r.cubierto, devuelto: r.devuelto, propina: r.propina, deuda: r.deuda };
}

/* ── El alta (BP): cocina de casa y la línea de las leyes de comida ── */
/* ¿Declaró que cocina en casa y todavía no aceptó la línea? (Lo usa la pantalla de Entrega antes de encender DoorDash.) */
export async function faltaLeyes(negocio: string, c: Pick<import("pg").PoolClient, "query"> = db()): Promise<boolean> {
  return !!(await c.query(
    `select 1 from businesses b where b.id = $1 and drive_cocina_casa(b.id)
        and not exists (select 1 from audit_entries a where a.action = 'negocio.leyes_comida' and a.target_kind = 'business' and a.target_id = b.id)`, [negocio])).rowCount;
}
