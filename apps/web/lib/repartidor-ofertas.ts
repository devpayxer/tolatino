import "server-only";
import { calleConDia, FRANJA_REP_SQL, franjaRep, type FranjaRep } from "./pedido-tarde-comun";
import { avisoDeCambio, type AvisoPase } from "./repartidor-pase";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { valor } from "./config";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { COBRO_ABIERTO, COBRO_ESPERA, cobroPorAclarar, detPanel, encargoEnSuDiaSql, KIND_REPARTO, listoParaRepartoSql, NUM_REPARTO, yaSalioSql, totalPagaSql } from "./reparto-comun";
import { empezar as empezarRuta, type RutaToken } from "./ruta";
import { puntoValido } from "./ruta-servidor";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9n · La oferta con cuenta regresiva a los repartidores del negocio (fase9 §6 #21; apps-delivery-checkin.md §1.3 DLV-OFERTA) y lo que el
   repartidor le escribe al cliente (§6 #20: sin llamada directa ni enmascarada, nunca el teléfono del cliente).
   - El negocio ofrece un delivery aceptado y sin repartidor a UNO de sus repartidores o a todos los que están en línea. Vence a los
     `oferta_seg` (Configuración › Repartidor); el servidor dice cuántos segundos quedan (el reloj del teléfono no manda).
   - «Aceptar» es el paso que inicia la ruta: en la misma transacción el pedido pasa a ese repartidor, la oferta se cierra y la ruta en vivo
     empieza (lib/ruta.ts). El primero que acepta se la lleva (la fila de la oferta se bloquea); los demás ven «Ya la tomó otro».
   - Rechazar queda anotado (solo inserción). Si todos los que la vieron la rechazan, o vence, el negocio recibe el aviso.
   - Un repartidor suspendido o baneado no ve ni acepta ofertas (repartidor_sancionado).
   - 9n · El envío del mercado se ofrece igual, cuando el mercado lo marcó «Está listo» (listoParaRepartoSql); el repartidor ve el mercado, la calle,
     cuántos artículos y que ya está pagado con tarjeta (el mercado no cobra efectivo al entregar). */
type Bi = { es: string; en: string };
export type ResO = { ok: true; ruta?: RutaToken | null } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResO => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/;

/* ── Panel: ofrecer ── */
/* 9n-4 · actorId null = la asignación automática (lib/repartidor-auto.ts): la oferta queda sin created_by y el evento es del sistema. */
export async function ofrecer(negocio: string, numero: string, actorId: string | null, driverId: string | null, alGuardar?: AlGuardar): Promise<ResO & { avisos?: { uid: string; vars: Record<string, string | { es: string; en: string }> }[] }> {
  if (!NUM_REPARTO.test(numero) || (driverId !== null && !ID.test(driverId))) return no("Ese pedido no existe.", "That order does not exist.");
  const seg = await valor("oferta_seg");
  return txAuditada(alGuardar, async (c) => {
    const o = (await c.query<{ id: string; status: string; mode: string; stage: string | null; driver: string | null; who: string; city: string; calle: string | null; negocio: string; franja: string | null; listo: boolean; futuro: boolean; enc: boolean; alcohol: boolean; salio: boolean }>(
      `select ${yaSalioSql("o")} as salio, o.id::text, o.status, coalesce(o.mode, 'pickup') as mode, o.stage, o.driver_id::text as driver, coalesce(d.who, 'team') as who, o.city_id as city,
              calle_sin_numero(o.details->'to'->>'street') as calle, b.name as negocio, ${FRANJA_REP_SQL} as franja, ${listoParaRepartoSql("o")} as listo, not (${encargoEnSuDiaSql("o")}) as futuro, exists (select 1 from operation_encargos ee where ee.operation_id = o.id) as enc, o.alcohol
         from operations o join businesses b on b.id = o.business_id left join delivery_settings d on d.business_id = o.business_id
        where o.business_id = $1 and o.number = $2 and o.kind in ${KIND_REPARTO} for update of o`, [negocio, numero])).rows[0];
    if (!o || o.mode !== "delivery" || o.status !== "confirmed" || o.stage === "delivered") return no("Solo se ofrece un delivery aceptado que no se ha entregado.", "Only an accepted, undelivered delivery can be offered.");
    if (!o.listo) return no("El pedido del mercado se ofrece cuando está listo: pesado y con el OK del cliente si hacía falta.", "A market order is offered once it is ready: weighed and with the customer's OK if needed.");
    // P-2b · Un encargo: su día, «Listo» y el cobro hecho (lo mismo que después exige «Recogí»).
    const sale = o.enc ? await (await import("./encargo-salida")).noSaleAun(c, o.id, o.futuro) : null;
    if (sale) return { ok: false, msg: sale };
    if (o.who === "external") return no("Este negocio entrega con una app externa.", "This business delivers with an external app.");
    if (o.driver) return no("Ese pedido ya tiene repartidor.", "That order already has a driver.");
    if (await cobroPorAclarar(c, o.id)) return { ok: false, msg: COBRO_ABIERTO }; // un cobro en efectivo por aclarar: primero se decide
    // repartidor2-6 · Lo que ya salió no se ofrece a todos: se asigna a una persona y ella confirma que lo tiene.
    if (o.salio) return no("Ese pedido ya salió: asígnalo a una persona y confirma cuando lo tenga.", "That order already left: assign it to one person, who confirms once they have it.");
    // 9dd-3 · Un solo reparto: el pedido que ya va por el respaldo (con el pedido bloqueado, como lo bloquea quien lo manda) no se ofrece al equipo.
    if (await (await import("./drive-despacho")).driveVivo(c, o.id, true)) return no("Este pedido ya lo tiene DoorDash.", "DoorDash already has this order.");
    if ((await c.query(`select 1 from delivery_offers where operation_id = $1::bigint and leg_id is null and status = 'open' and expires_at > now()`, [o.id])).rowCount) return no("Ya hay una oferta abierta para ese pedido.", "There is already an open offer for that order.");
    // Una oferta vencida que el barrido todavía no cerró se cierra aquí (una abierta por pedido).
    await c.query(`update delivery_offers set status = 'expired' where operation_id = $1::bigint and leg_id is null and status = 'open'`, [o.id]);
    // 9al-6 · Un pedido con alcohol solo se ofrece a quien tiene su constancia RAMP aprobada y vigente hoy (repartidor_puede_alcohol; la base no deja
    // asignarlo a nadie más: operations_alcohol_repartidor).
    const D = (await c.query<{ id: string; uid: string }>(
      `select id::text, user_id::text as uid from delivery_drivers where business_id = $1 and status = 'active' and user_id is not null and repartidor_sancionado(user_id) is null
          and ($2::bigint is null and online or id = $2::bigint) and (not $3::boolean or repartidor_puede_alcohol(user_id, $1))`, [negocio, driverId, o.alcohol])).rows;
    if (!D.length && o.alcohol) return driverId ? no("Este pedido lleva alcohol y ese repartidor no tiene su constancia RAMP vigente.", "This order has alcohol and that driver has no current RAMP certificate.")
      : no("Este pedido lleva alcohol y ningún repartidor en línea tiene su constancia RAMP vigente.", "This order has alcohol and no online driver has a current RAMP certificate.");
    if (!D.length) return driverId ? no("Ese repartidor no está activo.", "That driver is not active.") : no("Ningún repartidor está en línea ahora. Asígnalo a alguien o márcalo tú.", "No driver is online now. Assign someone or mark it yourself.");
    await c.query(`insert into delivery_offers (operation_id, business_id, city_id, driver_id, expires_at, created_by) values ($1::bigint, $2, $3, $4::bigint, now() + make_interval(secs => $5), $6)`,
      [o.id, negocio, o.city, driverId, seg, actorId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_offer', $4, $2, $3::jsonb)`,
      [o.id, actorId, JSON.stringify(driverId ? { es: "Ofrecido a un repartidor", en: "Offered to a driver" } : { es: `Ofrecido a ${D.length} ${D.length === 1 ? "repartidor en línea" : "repartidores en línea"}`, en: `Offered to ${D.length} online ${D.length === 1 ? "driver" : "drivers"}` }), actorId ? "member" : "system"]);
    return { ok: true, avisos: D.map((d) => ({ uid: d.uid, vars: { negocio: o.negocio, num: numero, calle: calleConDia(o.calle ?? "", o.franja) } })) } as const;
  });
}
/* Panel: la oferta abierta de un pedido (para mostrar «vence en N s» y «Cancelar oferta»). */
export async function ofertaDe(negocio: string, numero: string): Promise<{ id: string; seg: number; a: string | null; rechazos: number } | null> {
  return (await db().query<{ id: string; seg: number; a: string | null; rechazos: number }>(
    `select f.id::text, greatest(0, ceil(extract(epoch from f.expires_at - now())))::int as seg, d.display_name as a,
            (select count(*)::int from delivery_offer_replies r where r.offer_id = f.id) as rechazos
       from delivery_offers f join operations o on o.id = f.operation_id left join delivery_drivers d on d.id = f.driver_id
      where o.business_id = $1 and o.number = $2 and f.leg_id is null and f.status = 'open' and f.expires_at > now()`, [negocio, numero])).rows[0] ?? null;
}
export async function cancelarOferta(negocio: string, numero: string, alGuardar?: AlGuardar): Promise<ResO> {
  return txAuditada(alGuardar, async (c): Promise<ResO> => {
    const r = await c.query(`update delivery_offers f set status = 'cancelled' from operations o where o.id = f.operation_id and o.business_id = $1 and o.number = $2 and f.leg_id is null and f.status = 'open'`, [negocio, String(numero ?? "")]);
    return r.rowCount ? { ok: true } : no("Esa oferta ya no está abierta.", "That offer is no longer open.");
  });
}

/* ── El repartidor: sus ofertas abiertas ── */
/* acordado: lo acordado con ESE negocio por entrega (driver_terms vigentes de su fila del equipo), del servidor; null si no hay (9w-7b, M1: antes la
   pantalla lo buscaba por el nombre del negocio). */
export type OfertaRep = { id: string; numero: string; negocio: { nombre: string; direccion: string | null }; acordado: number | null; calle: string | null; mi: number | null; seg: number;
  total: number; propina: number; efectivo: number | null; items: number; paraTi: boolean; mercado: boolean; encargo: FranjaRep | null };
export async function misOfertas(userId: string): Promise<OfertaRep[]> {
  if (!(await db().query(`select 1 from delivery_drivers where user_id = $1 and status = 'active' limit 1`, [userId])).rowCount) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = await db().query<{ id: string; numero: string; bname: string; baddr: string | null; calle: string | null; mi: number | null; seg: number; total: number; tip: number; pay: string; items: number; para: boolean; merc: boolean; franja: string | null; acordado: number | null }>(
    `select f.id::text, o.number as numero, b.name as bname, b.address as baddr, calle_sin_numero(o.details->'to'->>'street') as calle, (o.details->'to'->>'mi')::float8 as mi, ceil(extract(epoch from f.expires_at - now()))::int as seg,
            (select k.pay_per_delivery_cents from driver_terms k where k.driver_id = d.id and k.accepted_at is not null and k.ended_at is null) as acordado,
            ${totalPagaSql("o")} as total, o.tip_cents as tip, o.pay_mode as pay, o.kind = 'market_order' as merc, ${FRANJA_REP_SQL} as franja,
            (select coalesce(sum(l.qty), 0)::int from operation_lines l where l.operation_id = o.id and (o.kind = 'order' or l.status = 'ok')) as items,
            f.driver_id is not null as para
       from delivery_offers f join delivery_drivers d on d.business_id = f.business_id and d.user_id = $1 and d.status = 'active'
       join operations o on o.id = f.operation_id join businesses b on b.id = f.business_id
      where f.leg_id is null and f.status = 'open' and f.expires_at > now() and o.driver_id is null and repartidor_sancionado($1::uuid) is null and ${listoParaRepartoSql("o")} and ${encargoEnSuDiaSql("o")}
        and (f.driver_id = d.id or (f.driver_id is null and d.online))
        and not exists (select 1 from delivery_offer_replies x where x.offer_id = f.id and x.driver_id = d.id)
        and (not o.alcohol or repartidor_puede_alcohol($1::uuid, f.business_id))
      order by f.expires_at limit 10`, [userId]);
  return r.rows.map((x) => ({ id: x.id, numero: x.numero, negocio: { nombre: x.bname, direccion: x.baddr }, acordado: x.acordado ?? null, calle: x.calle || null, mi: x.mi, seg: Math.max(0, x.seg),
    total: x.total, propina: x.tip, efectivo: x.pay === "entrega" ? x.total : null, items: x.items, paraTi: x.para, mercado: x.merc, encargo: franjaRep(x.franja) }));
}

async function cerrarSiNadie(c: PoolClient, ofertaId: string): Promise<{ negocio: string; numero: string } | null> {
  // Todos los que la podían ver la rechazaron: vence ya y el negocio lo sabe.
  const f = (await c.query<{ negocio: string; numero: string; quedan: number }>(
    `select f.business_id as negocio, o.number as numero,
            (select count(*)::int from delivery_drivers d where d.business_id = f.business_id and d.status = 'active' and (f.driver_id = d.id or (f.driver_id is null and d.online))
                and not exists (select 1 from delivery_offer_replies x where x.offer_id = f.id and x.driver_id = d.id)) as quedan
       from delivery_offers f join operations o on o.id = f.operation_id where f.id = $1::bigint and f.leg_id is null and f.status = 'open'`, [ofertaId])).rows[0];
  if (!f || f.quedan > 0) return null;
  await c.query(`update delivery_offers set status = 'expired' where id = $1::bigint and status = 'open'`, [ofertaId]);
  return { negocio: f.negocio, numero: f.numero };
}

/* «Aceptar»: el paso que inicia la entrega (devuelve el token de la ruta para el teléfono).
   5 dic (9w-12b; revisión de 9w-4) · Un viaje a la vez EN LOS DOS SENTIDOS: quien lleva un Envío o un Mandao (un tramo) no toma un pedido, y al revés. La
   misma pregunta que despacho_aceptar (repartidor_ocupado: tramos y pedidos) con el mismo candado por persona (despacho:<persona>, primero que nada: dos
   toques a la vez, uno a un tramo y otro a un pedido, no se cuelan). Y los candados en el orden de todos (asignarRepartidor, ofrecer): primero el pedido,
   después la oferta; antes era al revés y un «Asignar» del panel a la vez se podía trabar con este toque. Guardián unViajeALaVez. */
export async function aceptarOferta(userId: string, ofertaId: string): Promise<ResO & { cambio?: AvisoPase[]; aviso?: { negocio: string; vars: import("./aviso-dinero").VarsNegocio } }> {
  if (!ID.test(ofertaId) || !UUIDT.test(String(userId))) return no("Esa oferta no existe.", "That offer does not exist.");
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('despacho:' || $1::uuid::text, 0))`, [userId]);
    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_offers where id = $1::bigint and leg_id is null`, [ofertaId])).rows[0]?.op;
    if (!op) return no("Esa oferta no existe.", "That offer does not exist.");
    const o = (await c.query<{ numero: string; driver: string | null; status: string; stage: string | null; listo: boolean; futuro: boolean; enc: boolean; alcohol: boolean; salio: boolean; recoge: boolean }>(
      `select kind = 'order' and coalesce(mode, 'pickup') <> 'delivery' as recoge, ${yaSalioSql("operations")} as salio, number as numero, driver_id::text as driver, status, stage, ${listoParaRepartoSql("operations")} as listo, not (${encargoEnSuDiaSql("operations")}) as futuro,
              exists (select 1 from operation_encargos ee where ee.operation_id = operations.id) as enc, alcohol from operations where id = $1::bigint for update`, [op])).rows[0];
    const f = (await c.query<{ id: string; op: string; negocio: string; driver: string | null; vivo: boolean; status: string }>(
      `select id::text, operation_id::text as op, business_id as negocio, driver_id::text as driver, expires_at > now() as vivo, status from delivery_offers where id = $1::bigint and leg_id is null for update`, [ofertaId])).rows[0];
    if (!f) return no("Esa oferta no existe.", "That offer does not exist.");
    if (f.status === "accepted") return no("Ya la tomó otro repartidor.", "Another driver already took it.");
    if (f.status !== "open" || !f.vivo) return no("Esa oferta ya venció.", "That offer already expired.");
    const d = (await c.query<{ id: string; nombre: string; online: boolean; sancion: string | null }>(
      `select id::text, display_name as nombre, online, repartidor_sancionado(user_id) as sancion from delivery_drivers where business_id = $1 and user_id = $2 and status = 'active'`, [f.negocio, userId])).rows[0];
    if (!d) return no("Ya no estás en ese equipo.", "You are no longer on that team.");
    if (d.sancion) return no("Tu cuenta de repartidor está suspendida.", "Your driver account is suspended.");
    if (f.driver ? f.driver !== d.id : !d.online) return no("Esa oferta no es para ti.", "That offer is not for you.");
    if ((await c.query(`select 1 from delivery_offer_replies where offer_id = $1::bigint and driver_id = $2::bigint`, [f.id, d.id])).rowCount) return no("Ya la rechazaste.", "You already declined it.");
    if ((await c.query<{ x: boolean }>(`select repartidor_ocupado($1::uuid) as x`, [userId])).rows[0]?.x) return no("Ya llevas un viaje. Termínalo primero.", "You already have a trip. Finish it first.");
    // 9al-6 · Con alcohol, solo quien tiene su constancia RAMP vigente HOY (pudo vencer desde que se ofreció). Antes de escribir nada.
    if (o?.alcohol && !(await c.query<{ x: boolean }>(`select repartidor_puede_alcohol($1::uuid, $2) as x`, [userId, f.negocio])).rows[0]?.x)
      return no("Este pedido lleva alcohol y tu constancia RAMP no está vigente.", "This order has alcohol and your RAMP certificate is not current.");
    if (o?.recoge) { await c.query(`update delivery_offers set status = 'cancelled' where id = $1::bigint`, [f.id]); return no("Ese pedido ahora lo recoge el cliente.", "The client is picking that order up now."); } // 1517
    const sale = o?.enc && o.status === "confirmed" ? await (await import("./encargo-salida")).noSaleAun(c, op, o.futuro) : null; // P-2b
    if (sale) return { ok: false, msg: sale };
    if (!o || o.status !== "confirmed" || o.stage === "delivered" || (o.salio && !o.driver) || !o.listo) { await c.query(`update delivery_offers set status = 'cancelled' where id = $1::bigint`, [f.id]); return no("Ese pedido ya no está activo.", "That order is no longer active."); }
    // Un repartidor dijo que ya cobró este pedido: la oferta se cierra y nadie lo toma hasta que el negocio lo decida (la base lo repite).
    if (await cobroPorAclarar(c, op)) { await c.query(`update delivery_offers set status = 'cancelled' where id = $1::bigint`, [f.id]); return { ok: false, msg: COBRO_ESPERA }; }
    if (o.driver) { await c.query(`update delivery_offers set status = 'cancelled' where id = $1::bigint`, [f.id]); return no("Ya la tomó otro repartidor.", "Another driver already took it."); }
    const quien = (await c.query<{ cliente: string; negocio: string }>(`select o.user_id::text as cliente, b.name as negocio from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [f.op])).rows[0]!;
    const cambio = await avisoDeCambio(c, f.op, { ...quien, numero: o.numero, nombre: d.nombre });
    await c.query(`update delivery_offers set status = 'accepted', accepted_driver = $2::bigint where id = $1::bigint`, [f.id, d.id]);
    await c.query(`update operations set driver_id = $2::bigint, updated_at = now() where id = $1::bigint`, [f.op, d.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_assigned', 'member', $2, $3::jsonb), ($1::bigint, 'driver_started', 'member', $2, $4::jsonb)`,
      [f.op, userId, JSON.stringify({ es: `Aceptado por ${d.nombre}`, en: `Accepted by ${d.nombre}` }), JSON.stringify({ es: "El repartidor va por el pedido", en: "The driver is heading to pick it up" })]);
    const ruta = await empezarRuta(c, f.op, userId, "empezar");
    return { ok: true, ruta, cambio, aviso: { negocio: f.negocio, vars: { repartidor: d.nombre, num: o.numero } } } as const;
  });
}
export async function rechazarOferta(userId: string, ofertaId: string, motivo: string): Promise<ResO & { vencio?: { negocio: string; numero: string } }> {
  if (!ID.test(ofertaId)) return no("Esa oferta no existe.", "That offer does not exist.");
  return tx(async (c) => {
    const f = (await c.query<{ id: string; negocio: string; driver: string | null }>(`select id::text, business_id as negocio, driver_id::text as driver from delivery_offers where id = $1::bigint and leg_id is null and status = 'open' for update`, [ofertaId])).rows[0];
    if (!f) return { ok: true } as const; // ya venció o la tomó otro: nada que rechazar
    const d = (await c.query<{ id: string }>(`select id::text from delivery_drivers where business_id = $1 and user_id = $2 and status = 'active'`, [f.negocio, userId])).rows[0];
    if (!d || (f.driver && f.driver !== d.id)) return no("Esa oferta no es para ti.", "That offer is not for you.");
    await c.query(`insert into delivery_offer_replies (offer_id, driver_id, reply, reason) values ($1::bigint, $2::bigint, 'rechazo', $3) on conflict do nothing`, [f.id, d.id, String(motivo ?? "").trim().slice(0, 120) || null]);
    const v = await cerrarSiNadie(c, f.id);
    return { ok: true, ...(v ? { vencio: v } : {}) } as const;
  });
}

/* Barrido: las ofertas que vencieron se cierran y el negocio lo sabe (una vez por oferta: el cambio de estado es el candado). */
export async function vencerOfertas(): Promise<number> {
  const r = await db().query<{ negocio: string; numero: string }>(
    `update delivery_offers f set status = 'expired' from operations o where o.id = f.operation_id and f.leg_id is null and f.status = 'open' and f.expires_at <= now()
      returning f.business_id as negocio, o.number as numero`);
  const { avisarNegocio } = await import("./avisos");
  // 27 nov (9t9, los barridos que no son de dinero, 2ª tanda) · Cada aviso por su cuenta (lib/barrido-uno.ts), sin tragar el error: la oferta ya venció
  // arriba, así que un aviso que no sale es un negocio que no se entera; antes se perdía en silencio, ahora la tarea sale fallida diciendo cuál (los
  // de detrás siguen igual).
  await (await import("./barrido-uno")).cadaUno("ofertas", r.rows, (x) => `${x.negocio}:${x.numero}`, async (x) => {
    await avisarNegocio(x.negocio, "biz_oferta_vencio", { num: x.numero }, { href: `/panel/${x.negocio}/hoy?det=${detPanel(x.numero)}`, ref: ["order", x.numero] });
  });
  return r.rowCount ?? 0;
}

/* ── Escribirle al cliente (dentro de la app; sin teléfonos) ── */
export const FRASES: Record<"afuera" | "puerta" | "direccion" | "cinco", Bi> = {
  afuera: { es: "Llegué, estoy afuera.", en: "I'm here, I'm outside." },
  puerta: { es: "Estoy en la puerta, ¿me abres?", en: "I'm at the door, can you open?" },
  direccion: { es: "No encuentro la dirección. ¿Me das una referencia en el chat del pedido?", en: "I can't find the address. Can you give me a landmark in the order?" },
  cinco: { es: "Voy en camino, llego en unos 5 minutos.", en: "On my way, about 5 minutes out." },
};
/* Un texto libre corto: sin teléfonos, correos ni enlaces (que nadie cambie el número por aquí). */
export const textoLimpio = (t: string) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (s.length < 2) return null;
  if ((s.match(/\d/g) ?? []).length >= 7 || /@|https?:|www\.|\.com\b/i.test(s)) return null;
  return s;
};
export async function escribirCliente(userId: string, numero: string, kind: string, texto: string): Promise<ResO & { aviso?: { uid: string; vars: Record<string, string> } }> {
  if (!NUM_REPARTO.test(numero) || !(kind in FRASES || kind === "texto")) return no("Elige qué decirle.", "Choose what to say.");
  const body = kind === "texto" ? textoLimpio(texto) : null;
  if (kind === "texto" && !body) return no("Escribe un mensaje corto, sin números de teléfono ni enlaces.", "Write a short message, without phone numbers or links.");
  const max = await valor("rep_mensajes_max");
  return txAcceso({ usuario: userId }, async (c) => {
    const o = (await c.query<{ id: string; city: string; did: string; nombre: string; uid: string }>(
      `select o.id::text, o.city_id as city, d.id::text as did, d.display_name as nombre, o.user_id::text as uid from operations o join delivery_drivers d on d.id = o.driver_id
        where o.number = $2 and d.user_id = $1 and d.status = 'active' and o.kind in ${KIND_REPARTO} and o.status = 'confirmed' for update of o`, [userId, numero])).rows[0];
    if (!o) return no("Este pedido ya no es tuyo.", "This order is no longer yours.");
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from delivery_messages where operation_id = $1::bigint and sender = 'driver'`, [o.id])).rows[0]!.n;
    if (n >= max) return no("Ya le escribiste varias veces. Si no responde, avísale al negocio.", "You already wrote several times. If they do not answer, tell the business.");
    await c.query(`insert into delivery_messages (operation_id, city_id, driver_id, kind, body) values ($1::bigint, $2, $3::bigint, $4, $5)`, [o.id, o.city, o.did, kind, body]);
    const f = kind === "texto" ? { es: body!, en: body! } : FRASES[kind as keyof typeof FRASES];
    return { ok: true, aviso: { uid: o.uid, vars: { repartidor: o.nombre.split(" ")[0] ?? o.nombre, texto: f.es, texto_en: f.en } } } as const;
  });
}
/* El pedido del cliente: lo que le escribió su repartidor (el cliente solo ve los de SU pedido: lo filtra quien llama por user_id). */
export async function mensajesDelPedido(opId: string, quien: Acceso): Promise<{ t: Bi; at: string; de: string | null }[]> {
  // Seguridad · S-02 · delivery_messages tiene RLS: quien llama declara al cliente del pedido o a su negocio.
  const r = await qAcceso<{ kind: string; body: string | null; at: string; de: string | null }>(quien,
    `select kind, body, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            (select nullif(split_part(d.display_name, ' ', 1), '') from delivery_drivers d where d.id = delivery_messages.driver_id) as de
       from delivery_messages where operation_id = $1::bigint and sender = 'driver' order by at`, [opId]);
  return r.rows.map((x) => ({ t: x.kind === "texto" ? { es: x.body ?? "", en: x.body ?? "" } : FRASES[x.kind as keyof typeof FRASES] ?? { es: "", en: "" }, at: x.at, de: x.de }));
}

/* ════════════════════ 9w-4 · El despacho por tramos (plan repartidor-envios-mandao.md §4; migración 0271) ════════════════════
   TODO lo decide la base (despacho_fase, despacho_candidatos, despacho_ofrecer, despacho_aceptar, despacho_rechazar, despacho_vencer, despacho_agotar):
   aquí solo se ordena a los candidatos por llegada real (OSRM, lib/ruta-servidor.ts › llegadas) y equidad, y se avisa. Sin pantallas (9w-7).
   · Fases: los fijos del negocio primero (a todos los en línea a la vez), luego independientes de uno en uno, luego a los más cercanos a la vez; al pasar
     los minutos de búsqueda de la tarifa, «nadie lo tomó»: el dinero retenido se suelta (9w-2) y se avisa. Sin flota externa (sinFlotaExterna).
   · Un independiente solo recibe si driver_puede_recibir_indep (independienteConPapeles). Aceptar es una sentencia con candado (tramoUnSoloDueno) y la
     hora que manda es la de la base (ofertaVenceEnServidor). Rechazar no sanciona (rechazarNoSanciona). La posición: solo el último punto
     (posicionSinHistorial).
   · Aceptar EXIGE conexión: un toque encolado sin conexión no acepta. Los pasos encolados del viaje van por reparto-envios › moverTramo con la hora del
     teléfono; si el tramo ya es de otro, la base lo rechaza («ese viaje no es tuyo») y aquí se dice en palabras. */
const UUIDT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Bien<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi };
type AvisoRep = { uid: string; vars: Record<string, string> };
const nd = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });

/* Lo que dice la base (sus raise «despacho: …» y «tramo: …»), en palabras. Nunca el error crudo. */
function enPalabras(e: unknown): Bi {
  const m = String((e as Error)?.message ?? e);
  const T: [RegExp, string, string][] = [
    [/ya la tomó otro/, "Ya la tomó otro repartidor.", "Another driver already took it."],
    // 9w-12h1 (0288, M5) · Un independiente nunca lleva lo suyo (lo que pidió, lo que recibe o lo de un negocio suyo).
    [/ese envío es tuyo/, "Ese envío es tuyo: no lo puedes llevar tú.", "That delivery is yours: you can't deliver it yourself."],
    [/ese pedido ya no está|no está buscando/, "Ese pedido ya no está.", "That order is no longer available."],
    [/la oferta venció/, "Esa oferta ya venció.", "That offer already expired."],
    [/no es para ti|esa oferta no existe/, "Esa oferta no es para ti.", "That offer is not for you."],
    [/ya la rechazaste/, "Ya la rechazaste.", "You already declined it."],
    [/tus papeles no están al día/, "Tus papeles no están al día: revisa tus documentos en Cuenta.", "Your paperwork is not up to date: check your documents in Account."],
    [/no estás disponible/, "Conéctate para recibir pedidos.", "Go online to receive orders."],
    [/ya llevas un viaje|uno_en_curso/, "Ya llevas un viaje. Termínalo primero.", "You already have a trip. Finish it first."],
    [/ese viaje no es tuyo/, "Este viaje ya no es tuyo: se le pasó a otro repartidor.", "This trip is no longer yours: it went to another driver."],
    [/soltarlo antes de recoger lleva su motivo/, "Escribe por qué lo sueltas.", "Write why you are releasing it."],
    [/paso inválido \((picked_up|at_dropoff|returning) → searching\)/, "Con el pedido recogido ya no se suelta: usa «Problema» para hablar con soporte.", "Once picked up it cannot be released: use \"Problem\" to talk to support."],
    [/hora del teléfono fuera de rango/, "La hora de tu teléfono no está bien. Ponla en automático e intenta otra vez.", "Your phone's time is off. Set it to automatic and try again."],
    [/reasignar es del negocio|reasigna a su equipo|a una persona/, "Ese repartidor no se puede elegir aquí.", "That driver cannot be chosen here."],
    [/no puede recibir este tramo|no puede ir a un independiente/, "Esa persona no puede recibir este viaje ahora.", "That person cannot receive this trip now."],
    [/ya no puedes mover este viaje/, "Tu cuenta de repartidor ya no puede seguir con este viaje: soporte te llama para terminarlo.", "Your driver account can no longer continue this trip: support will call you to finish it."],
    [/ese viaje ya se cobró/, "Ese viaje ya se cobró: habla con soporte para dejarlo.", "That trip was already charged: talk to support to leave it."],
    [/la búsqueda se agotó/, "La búsqueda ya terminó.", "The search already ended."],
  ];
  for (const [re, es, en] of T) if (re.test(m)) return { es, en };
  return { es: "No se pudo hacer. Intenta otra vez.", en: "It could not be done. Try again." };
}
async function atrapa<T extends { ok: boolean }>(f: () => Promise<T>): Promise<T | { ok: false; msg: Bi }> {
  try { return await f(); } catch (e) { return { ok: false, msg: enPalabras(e) }; }
}
/* 5 dic (9w-12b; revisión de 9w-4) · Los candados del despacho van en UN orden (primero el tramo, después la oferta o la búsqueda: 0280), así que dos a la
   vez no se traban. Si aun así la base corta una por trabarse (40P01: otro camino que no conocemos), se intenta UNA vez más (la transacción cortada ya se
   deshizo entera) y, si vuelve a pasar, se dice en palabras. Guardián candadosDelDespachoEnOrden. */
async function unaVezMasSiSeTraba<T>(f: () => Promise<T>): Promise<T> {
  try { return await f(); } catch (e) { if ((e as { code?: string })?.code === "40P01") return f(); throw e; }
}

/* ── El repartidor: conectado y su último punto ── */
/* Conectarse o desconectarse (la app del repartidor, 9w-7). Desconectado, la base borra su punto (driver_profiles_antes). Con una suspensión no se queda
   en línea (la base lo impone). */
export async function conectar(userId: string, on: boolean): Promise<Bien<{ enLinea: boolean }>> {
  if (!UUIDT.test(String(userId))) return nd("Entra a tu cuenta.", "Sign in to your account.");
  const r = (await db().query<{ on: boolean }>(`update driver_profiles set online = $2 where user_id = $1::uuid returning online as on`, [userId, on === true])).rows[0];
  if (!r) return nd("Primero completa tu perfil de repartidor.", "First complete your driver profile.");
  if (on && !r.on) return nd("Tu cuenta de repartidor está suspendida.", "Your driver account is suspended.");
  return { ok: true, enLinea: r.on };
}
/* 5 dic (9w-12b) · El latido: mientras está conectado, el teléfono lo manda cada minuto (además de su punto, que también cuenta). Si la app se cierra sin
   decirlo, el barrido lo desconecta pasado despacho_latido_min sin ninguna señal y sin un viaje en curso (despacho_sin_latido; al desconectarse la base
   borra su último punto). Solo la hora, nunca un punto (repartidor_latido). Devuelve si sigue en línea: si el barrido ya lo desconectó, la app lo enseña.
   Guardián latidoDesconecta. */
export async function latido(userId: string): Promise<Bien<{ enLinea: boolean }>> {
  if (!UUIDT.test(String(userId))) return nd("Entra a tu cuenta.", "Sign in to your account.");
  const r = await db().query<{ on: boolean }>(`select repartidor_latido($1::uuid) as on`, [userId]).then((x) => x.rows[0]?.on ?? false, () => null);
  if (r === null) return nd("No pudimos avisar que sigues conectado.", "We could not confirm you are still online.");
  return { ok: true, enLinea: r };
}
/* El punto que manda el teléfono cada tanto (conectado y sin pedido). Se guarda SOLO el último (repartidor_punto: un update, nunca un historial); con un
   tramo en curso sigue lo de lib/ruta.ts. Desconectado no se guarda nada. */
export async function miPunto(userId: string, p: { lat: number; lng: number }): Promise<Bien> {
  if (!UUIDT.test(String(userId)) || !puntoValido(p)) return nd("No pudimos leer tu ubicación.", "We could not read your location.");
  const r = await db().query<{ ok: boolean }>(`select repartidor_punto($1::uuid, $2, $3) as ok`, [userId, p.lat, p.lng]).then((x) => x.rows[0]!.ok, () => null);
  if (r === null) return nd("No pudimos leer tu ubicación.", "We could not read your location.");
  return r ? { ok: true } : nd("Conéctate para compartir tu ubicación.", "Go online to share your location.");
}

/* ── El orden: llegada real y equidad ── */
export type Candidato = { driver: string; uid: string; kind: "fixed" | "independent"; metros: number | null; ultima: string | null; primero: boolean; eta: number | null };
/* Quien llegue antes primero; con llegadas PAREJAS (a menos de 2 minutos de la más rápida), quien lleva más sin recibir oferta (last_offer_at; nunca =
   primero), y después los demás por llegada. En la vuelta, quien llevó la ida va delante. Sin OSRM (eta null), lo mismo con la distancia que mide la base
   (parejos: a menos de 1 km del más cercano), detrás de los que tienen llegada. Puro: lo prueba el al revés. */
export const PAREJO_SEG = 120, PAREJO_M = 1000;
export function ordenarCandidatos(c: Candidato[]): Candidato[] {
  const t = (x: Candidato) => (x.ultima ? Date.parse(x.ultima) : 0);
  const porMedida = (L: Candidato[], m: (x: Candidato) => number, umbral: number) => {
    if (!L.length) return [];
    const min = Math.min(...L.map(m));
    const parejos = L.filter((x) => m(x) <= min + umbral).sort((a, b) => t(a) - t(b) || m(a) - m(b) || Number(a.driver) - Number(b.driver));
    const lejos = L.filter((x) => m(x) > min + umbral).sort((a, b) => m(a) - m(b) || t(a) - t(b) || Number(a.driver) - Number(b.driver));
    return [...parejos, ...lejos];
  };
  const grupo = (L: Candidato[]) => [...porMedida(L.filter((x) => x.eta != null), (x) => x.eta!, PAREJO_SEG),
    ...porMedida(L.filter((x) => x.eta == null), (x) => x.metros ?? Number.MAX_SAFE_INTEGER, PAREJO_M)];
  return [...grupo(c.filter((x) => x.primero)), ...grupo(c.filter((x) => !x.primero))];
}

/* 5 dic (9w-12b; revisión de 9w-4) · La llegada (OSRM) en UNA corrida del barrido (o en una ronda suelta): con su tope de llamadas, su caché por punto (el
   mismo repartidor y la misma recogida, a ~11 m, no se vuelven a pedir en la corrida) y, si OSRM falla UNA vez (o no está), el resto de la corrida sigue
   con la distancia en línea recta que mide la base, sin volver a esperar su tiempo en cada ronda. Si a una ronda le falta la llegada de alguno y ya no se
   puede pedir, ordena a TODOS por distancia (nunca unos por llegada y otros por distancia). Guardián osrmUnaVezPorCorrida. */
export const LLEGADAS_TOPE = 60;
export type Llegadas = { caido: boolean; llamadas: number; tope: number; cache: Map<string, number | null> };
export const nuevasLlegadas = (tope = LLEGADAS_TOPE): Llegadas => ({ caido: false, llamadas: 0, tope, cache: new Map() });
const clavePunto = (p: { lat: number; lng: number }) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
export async function llegadasDeCorrida(ll: Llegadas, origenes: { lat: number; lng: number }[], destino: { lat: number; lng: number }): Promise<(number | null)[] | null> {
  const k = origenes.map((o) => `${clavePunto(o)}>${clavePunto(destino)}`);
  const faltan = [...new Map(k.map((x, i) => [x, i] as const).filter(([x]) => !ll.cache.has(x))).values()];
  if (faltan.length) {
    if (ll.caido || ll.llamadas >= ll.tope) return null;
    ll.llamadas++;
    const r = await (await import("./ruta-servidor")).llegadas(faltan.map((i) => origenes[i]!), destino);
    if (!r) { ll.caido = true; return null; }
    faltan.forEach((i, j) => ll.cache.set(k[i]!, r[j] ?? null));
  }
  return k.map((x) => ll.cache.get(x) ?? null);
}

/* Una ronda: la fase que toca, sus candidatos (la base), el orden (aquí) y la oferta (la base la crea si cada uno sigue siendo candidato). Devuelve la
   oferta y a quién avisar, o la fase si no hay a quién ofrecer ('espera', 'agotada'). `ll`: la llegada de la corrida (el barrido la comparte entre rondas). */
const DESPACHO = { sistema: "despacho" } as const;
export async function ronda(legId: string, ll: Llegadas = nuevasLlegadas()): Promise<{ oferta: string; avisos: AvisoRep[] } | { fase: string | null }> {
  if (!ID.test(String(legId))) return { fase: null };
  // Seguridad · S-20 (0449): el despacho lee los papeles de cada candidato; lo declara como el sistema (ronda la llama el barrido y el pedido nuevo).
  const fase = (await qAcceso<{ f: string | null }>(DESPACHO, `select despacho_fase($1::bigint) as f`, [legId])).rows[0]?.f ?? null;
  if (!fase || fase === "espera" || fase === "agotada") return { fase };
  const C = (await qAcceso<Candidato & { plat: number; plng: number }>(DESPACHO,
    `select c.driver_id::text as driver, c.user_id::text as uid, c.kind, c.metros, ${ISO8("c.ultima_oferta")} as ultima, c.primero, null::int as eta,
            st_y(l.pickup::geometry) as plat, st_x(l.pickup::geometry) as plng
       from despacho_candidatos($1::bigint, $2) c join delivery_legs l on l.id = $1::bigint`, [legId, fase])).rows;
  if (!C.length) return { fase: "espera" };
  let elegidos: Candidato[];
  if (fase === "fijo") elegidos = C;   // el equipo del negocio: a todos los en línea a la vez (como 0144)
  else {
    // La llegada real (OSRM) desde el último punto de cada uno (lib/ruta.ts lo lee; nunca sale). Sin OSRM o sin punto: la distancia de la base.
    const pts = await (await import("./ruta")).puntosDeRepartidores(C.map((x) => x.uid));
    const conPunto = C.filter((x) => pts.has(x.uid));
    const etas = conPunto.length ? await llegadasDeCorrida(ll, conPunto.map((x) => pts.get(x.uid)!), { lat: C[0]!.plat, lng: C[0]!.plng }) : null;
    if (etas) conPunto.forEach((x, i) => { x.eta = etas[i] ?? null; });
    const orden = ordenarCandidatos(C);
    elegidos = fase === "uno" ? orden.slice(0, 1) : orden.slice(0, await valor("despacho_ronda_n"));
  }
  const r = await atrapa(async () => ({ ok: true as const, id: (await qAcceso<{ id: string }>(DESPACHO,
    `select despacho_ofrecer($1::bigint, $2, $3::bigint[], $4::int[])::text as id`, [legId, fase, elegidos.map((x) => x.driver), elegidos.map((x) => x.eta)])).rows[0]!.id }));
  if (!r.ok) return { fase };   // otro proceso ofreció a la vez, o alguien dejó de ser candidato: la próxima vuelta del barrido lo reintenta
  return { oferta: r.id, avisos: await avisosDeOferta(r.id) };
}
const ISO8 = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/* Lo que dice el aviso de una oferta: cuánto paga, millas y la calle de la recogida (sin número). Una consulta. */
async function avisosDeOferta(ofertaId: string): Promise<AvisoRep[]> {
  return (await db().query<{ uid: string; pago: string; millas: string; calle: string; seg: string }>(
    `select t.user_id::text as uid, coalesce('$' || to_char(${PAGO_SQL} / 100.0, 'FM9990.00'), '') as pago, coalesce(q.trip_miles::text, '') as millas,
            coalesce(case when l.pickup_kind = 'business' then calle_sin_numero(b.address) else (select calle_sin_numero(p.street) from shipment_parties p where p.id = l.pickup_party_id) end, '') as calle,
            greatest(0, ceil(extract(epoch from o.expires_at - clock_timestamp())))::int::text as seg
       from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id join delivery_legs l on l.id = t.leg_id join shipments s on s.operation_id = l.operation_id
       left join businesses b on b.id = s.business_id left join delivery_quotes q on q.id = l.quote_id join delivery_drivers d on d.id = t.driver_id
      where t.offer_id = $1::bigint`, [ofertaId])).rows.map((x) => ({ uid: x.uid, vars: { pago: x.pago, millas: x.millas, calle: x.calle, seg: x.seg } }));
}
/* Lo que paga el tramo a ESE repartidor: el independiente, la cotización (9w-1); el fijo, lo acordado con su negocio (driver_terms vigentes), o nada.
   Lo usan la oferta, su aviso y la pantalla del viaje (app/repartidor/turno.ts › miViaje): UN criterio (guardián viajeSoloDelRepartidor). */
export const PAGO_SQL = `case when d.kind = 'independent' then q.driver_pay_cents
  else (select k.pay_per_delivery_cents from driver_terms k where k.driver_id = d.id and k.accepted_at is not null and k.ended_at is null) end`;

/* Abrir la búsqueda de un tramo ya cotizado (lo llaman Envíos y Mandao, 9w-10 y 9w-11, con el cobro ya retenido; y el barrido con lo programado) y dar la
   primera ronda. */
export async function buscarRepartidor(legId: string): Promise<Bien<{ oferta: string | null }>> {
  if (!ID.test(String(legId))) return nd("Ese viaje no existe.", "That trip doesn't exist.");
  const est = (await db().query<{ s: string }>(`select status as s from delivery_legs where id = $1::bigint`, [legId])).rows[0]?.s;
  if (!est) return nd("Ese viaje no existe.", "That trip doesn't exist.");
  if (est !== "searching") {
    const m = await atrapa(async () => { await db().query(`select (tramo_mover($1::bigint, 'searching', null, 'system')).id`, [legId]); return { ok: true as const }; });
    if (!m.ok) return m;
  }
  const r = await ronda(legId);
  if ("oferta" in r) await avisarOferta(r.avisos, legId);
  return { ok: true, oferta: "oferta" in r ? r.oferta : null };
}
async function avisarOferta(avisos: AvisoRep[], legId: string) {
  const { avisar } = await import("./avisos");
  for (const a of avisos) await avisar(a.uid, "drv_oferta_tramo", a.vars, { href: "/repartidor", ref: ["leg", legId] }).catch(() => undefined);
}

/* ── El repartidor: sus ofertas de tramos ── */
/* Lo que ve ANTES de aceptar (lista blanca, plan §5.2): cuánto le paga y de quién, millas, la calle de cada punto sin el número, qué es y su tamaño, si es
   ida o vuelta, y los segundos que quedan SEGÚN EL SERVIDOR. Ni la dirección completa, ni nombres, ni teléfonos. Una consulta. */
export type OfertaTramo = { id: string; tramo: string; numero: string; servicio: "envio" | "mandao"; que: string; tamano: string; marcas: string[];
  pago: { cents: number | null; de: "tolatino" | "negocio" }; millas: number | null; recogida: string | null; entrega: string | null; vuelta: { seq: number; de: number }; seg: number; aTodos: boolean };
export async function misOfertasTramo(userId: string): Promise<OfertaTramo[]> {
  if (!UUIDT.test(String(userId))) return [];
  const LUGAR = (k: string, pid: string) => `case when ${k} = 'business' then calle_sin_numero(b.address) else (select calle_sin_numero(p.street) from shipment_parties p where p.id = ${pid}) end`;
  return (await db().query<OfertaTramo>(
    `select o.id::text, l.id::text as tramo, op.number as numero, s.service as servicio, s.what as que, s.size as tamano, s.marks as marcas,
            jsonb_build_object('cents', ${PAGO_SQL}, 'de', case when d.kind = 'independent' then 'tolatino' else 'negocio' end) as pago,
            q.trip_miles::float8 as millas, ${LUGAR("l.pickup_kind", "l.pickup_party_id")} as recogida, ${LUGAR("l.dropoff_kind", "l.dropoff_party_id")} as entrega,
            jsonb_build_object('seq', l.seq, 'de', case when s.back then 2 else 1 end) as vuelta,
            greatest(0, ceil(extract(epoch from o.expires_at - clock_timestamp())))::int as seg, o.phase in ('fijo', 'tres') as "aTodos"
       from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id join delivery_drivers d on d.id = t.driver_id
       join delivery_legs l on l.id = t.leg_id join shipments s on s.operation_id = l.operation_id join operations op on op.id = s.operation_id
       left join businesses b on b.id = s.business_id left join delivery_quotes q on q.id = l.quote_id
      where t.user_id = $1::uuid and t.outcome is null and o.status = 'open' and o.expires_at > clock_timestamp() and l.status = 'offered'
      order by o.expires_at limit 10`, [userId])).rows;
}

/* «Aceptar»: exige conexión (un toque encolado sin conexión no acepta: la oferta pudo vencer o ser de otro). La base decide todo con su candado y su
   hora; el teléfono no manda ninguna. */
export async function aceptarTramo(userId: string, ofertaId: string, o: { encolado?: boolean } = {}): Promise<Bien<{ tramo: string }>> {
  if (o.encolado) return nd("Para aceptar un pedido necesitas conexión.", "You need a connection to accept an order.");
  if (!UUIDT.test(String(userId)) || !ID.test(String(ofertaId))) return nd("Esa oferta no existe.", "That offer does not exist.");
  return atrapa(() => unaVezMasSiSeTraba(async () => ({ ok: true as const, tramo: (await qAcceso<{ t: string }>({ usuario: userId }, `select despacho_aceptar($1::bigint, $2::uuid)::text as t`, [ofertaId, userId])).rows[0]!.t })));
}
/* «Rechazar»: anotado con su motivo; ese tramo no se le vuelve a ofrecer. NO sanciona ni baja en la fila. Si todos la rechazaron, sigue la ronda. */
export async function rechazarTramo(userId: string, ofertaId: string, motivo: string): Promise<Bien> {
  if (!UUIDT.test(String(userId)) || !ID.test(String(ofertaId))) return nd("Esa oferta no existe.", "That offer does not exist.");
  const r = await atrapa(async () => ({ ok: true as const, vuelve: (await db().query<{ v: boolean }>(
    `select despacho_rechazar($1::bigint, $2::uuid, $3) as v`, [ofertaId, userId, String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || null])).rows[0]!.v }));
  if (!r.ok) return r;
  if (r.vuelve) await siguiente((await db().query<{ l: string }>(`select leg_id::text as l from delivery_offers where id = $1::bigint`, [ofertaId])).rows[0]!.l);
  return { ok: true };
}
async function siguiente(legId: string) {
  const r = await ronda(legId);
  if ("oferta" in r) await avisarOferta(r.avisos, legId);
}

/* «Soltar» el tramo ANTES de recoger, con su motivo (queda en su línea de tiempo y en su historial; cuenta para sanciones si se repite: 9w-9 lo enseña).
   Después de recoger no se suelta (la base no tiene ese paso): «Problema» → soporte. Vuelve a buscar sin él (no se le ofrece otra vez: queda como
   rechazado para ese tramo). */
export async function soltarTramo(userId: string, legId: string, motivo: string, horaTelefono: string | null = null): Promise<Bien> {
  if (!UUIDT.test(String(userId)) || !ID.test(String(legId))) return nd("Ese viaje no existe.", "That trip doesn't exist.");
  const nota = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (nota.length < 3) return nd("Escribe por qué lo sueltas.", "Write why you are releasing it.");
  const hora = horaTelefono && !Number.isNaN(new Date(horaTelefono).getTime()) ? new Date(horaTelefono).toISOString() : null;
  const r = await atrapa(() => unaVezMasSiSeTraba(async () => { await db().query(`select (tramo_mover($1::bigint, 'searching', $2::uuid, 'driver', $3::timestamptz, $4)).id`, [legId, userId, hora, nota]); return { ok: true as const }; }));
  if (r.ok) await siguiente(legId);
  return r;
}

/* Quitar y reasignar: el negocio (sus Envíos, a su equipo) o el Super Admin (con permiso de Transacciones y en su ciudad), con motivo y auditoría. Sin «a»,
   el tramo vuelve a buscar; con «a», se le ofrece a esa persona (que acepta o no: nadie queda asignado sin aceptar). Después de recoger, no.
   4 dic (revisión de 9w-4, A5) · El equipo no actúa sobre lo suyo: ni se da un tramo a sí mismo, ni se lo quita, ni toca un envío que pidió su persona o
   un negocio suyo (esSuPersona / esSuNegocio, antes de escribir; guardián equipoNoActuaSobreSuNegocio). */
const PASO_ES: Record<string, string> = { searching: "Buscando repartidor", offered: "Ofrecido", accepted: "Aceptado", at_pickup: "En la recogida" };
/* 5 dic (9w-9c; lo cazó el encargo de pantallas) · Solo se quita un tramo en esos pasos (los que la máquina de estados deja volver a «buscando»:
   tramo_paso_valido, 0270). Antes, un tramo ya recogido (o terminado) contestaba «bien» sin moverse. El estado se lee CON candado dentro de la
   transacción (otro paso no se cuela entre la lectura y la escritura) y, si no es uno de estos, se dice por qué. Guardián reasignarSoloQuitable. */
const QUITABLE = new Set(Object.keys(PASO_ES));
const NO_QUITABLE: Record<string, { es: string; en: string }> = {
  picked_up: { es: "Ese viaje ya se recogió: ya no se le puede quitar al repartidor.", en: "That trip was already picked up: it can no longer be taken from the driver." },
  at_dropoff: { es: "Ese viaje ya se recogió: ya no se le puede quitar al repartidor.", en: "That trip was already picked up: it can no longer be taken from the driver." },
  returning: { es: "Ese viaje ya se recogió: ya no se le puede quitar al repartidor.", en: "That trip was already picked up: it can no longer be taken from the driver." },
};
export async function reasignarTramo(quien: { userId: string; negocio?: string | null; staff?: Staff | null }, legId: string, motivo: string, a: string | null = null): Promise<Bien<{ oferta: string | null }>> {
  if (!UUIDT.test(String(quien.userId)) || !ID.test(String(legId)) || (a !== null && !ID.test(a))) return nd("Ese viaje no existe.", "That trip doesn't exist.");
  const nota = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (nota.length < 3) return nd("Escribe el motivo.", "Write the reason.");
  const l = (await db().query<{ ciudad: string; negocio: string | null; drv: string | null; numero: string; pide: string; repartidor: string | null; destino: string | null }>(
    `select l.city_id as ciudad, s.business_id as negocio, l.driver_id::text as drv, o.number as numero, s.requested_by::text as pide,
            (select d.user_id::text from delivery_drivers d where d.id = l.driver_id) as repartidor, (select d.user_id::text from delivery_drivers d where d.id = $2::bigint) as destino
       from delivery_legs l join shipments s on s.operation_id = l.operation_id join operations o on o.id = l.operation_id where l.id = $1::bigint`, [legId, a])).rows[0];
  const papel = quien.staff ? "admin" : "business";
  const puede = !!l && (quien.staff ? quien.staff.puede("tx", "aprobar") && (!quien.staff.cities.length || quien.staff.cities.includes(l.ciudad)) : !!quien.negocio && l.negocio === quien.negocio);
  if (!l || !puede) return nd("Ese viaje no existe.", "That trip doesn't exist.");
  const r = await atrapa(() => unaVezMasSiSeTraba(() => tx(async (c): Promise<Bien<{ oferta: string | null }>> => {
    const estado = (await c.query<{ status: string }>(`select status from delivery_legs where id = $1::bigint for update`, [legId])).rows[0]?.status ?? "";
    if (!QUITABLE.has(estado)) {
      const m = NO_QUITABLE[estado] ?? { es: "Ese viaje ya terminó o todavía no busca repartidor: no hay nada que quitar.", en: "That trip already ended or is not looking for a driver yet: there is nothing to take away." };
      return nd(m.es, m.en);
    }
    if (quien.staff) {
      if (await esSuPersona(c, quien.userId, l.pide, l.repartidor, l.destino)) return nd("En ese viaje está tu cuenta (lo pidió, lo lleva o se lo darías): lo decide otra persona del equipo.", "Your account is part of that trip (it requested it, delivers it or would get it): another team member decides it.");
      if (await esSuNegocio(c, quien.userId, l.negocio)) return nd("Ese viaje es de un negocio tuyo: lo decide otra persona del equipo.", "That trip belongs to a business of yours: another team member decides it.");
    }
    // Seguridad · S-18 · Quien lo llevaba queda en el evento (detail.quitado, leído bajo el candado): en las rondas siguientes cuenta como si lo hubiera soltado
    // (despacho_lo_dejo, 0450). Guardián quitadoComoSoltado.
    if (["accepted", "at_pickup"].includes(estado)) await c.query(`select (tramo_mover($1::bigint, 'searching', $2::uuid, $3, null, $4,
        (select jsonb_build_object('quitado', d.user_id) from delivery_legs x join delivery_drivers d on d.id = x.driver_id where x.id = $1::bigint))).id`, [legId, quien.userId, papel, nota]);
    if (a) await ponerAcceso(c, DESPACHO);   // Seguridad · S-20 (0449): ofrecer revisa los papeles de esa persona
    const oferta = a ? (await c.query<{ id: string }>(`select despacho_ofrecer($1::bigint, 'directa', array[$2::bigint], null, $3::uuid, $4, $5)::text as id`, [legId, a, quien.userId, papel, nota])).rows[0]!.id : null;
    if (quien.staff) await auditar(c, { actor: quien.userId, action: "reparto.reasignar", targetKind: "delivery_leg", targetId: legId, city: l.ciudad, before: { repartidor: l.drv, paso: PASO_ES[estado] ?? "—" }, after: { a }, reason: nota });
    return { ok: true as const, oferta };
  })));
  if (!r.ok) return r;
  if (r.oferta) await avisarOferta(await avisosDeOferta(r.oferta), legId);
  else await siguiente(legId);
  return r;
}

/* ── El barrido (cada minuto) ──
   1. Lo programado empieza a buscar despacho_programado_min antes de su ventana (y quien pidió lo sabe).
   2. Las ofertas vencidas se cierran EN LA BASE; quien dejó vencer varias seguidas queda desconectado con «¿Sigues ahí?».
   3. Las búsquedas que pasaron sus minutos: «nadie lo tomó»: se suelta el dinero retenido del tramo (9w-2) y se avisa a quien pidió (y al negocio).
   4. «Nadie lo tomó» con dinero que sigue retenido (el proceso murió antes de soltarlo, o Stripe no contestó): se vuelve a soltar, cada minuto, hasta
      sus vueltas (sinRepartidorDetalle). El aviso «se soltó» sale SOLO cuando de verdad se soltó (o no había nada retenido); si se deja de intentar sin
      soltarse, el aviso dice que el equipo lo revisa (y el equipo tiene su alerta hold_stuck).
   5. La red: un tramo en curso cuyo repartidor ya no puede (quitado, suspendido, baneado) vuelve a buscar (despacho_sin_dueno).
   6. (9w-12b) La red de la búsqueda: un tramo «buscando» sin su búsqueda abierta (de antes de 0271) recibe la suya, con su plazo (despacho_sin_busqueda).
   7. (9w-12b) El latido: quien pasó despacho_latido_min sin señal de su app y sin un viaje queda desconectado, con su aviso (despacho_sin_latido).
   8. Cada tramo buscando sin oferta abierta: su siguiente ronda.
   Cada paso y cada tramo por su cuenta (lib/barrido-uno.ts): uno que lanza no corta a los demás.
   5 dic (9w-12b; LAUNCH 9w-12, el barrido a escala) · Nada recorre todo de una vez: las funciones de la base hacen a lo sumo BARRIDO_TANDA por llamada (lo
   más viejo primero) y aquí se llaman otra vez mientras salgan llenas, hasta BARRIDO_TANDAS; las rondas van por tandas con CURSOR (searching_at, id;
   índice delivery_legs_buscando_cola), con un tope de tiempo por corrida (BARRIDO_SEG, para no pisar la del minuto siguiente) y UNA llegada por corrida
   (llegadasDeCorrida: tope de llamadas a OSRM, caché por punto y, si OSRM falla, distancia en línea recta el resto de la corrida). Lo que no cupo, la
   próxima corrida (otra vez lo más viejo primero). Guardianes barridoDelDespachoConTope y osrmUnaVezPorCorrida. */
/* 5 dic (9w-9c; revisión de 9w-4) · El historial de posición INDIRECTO vence con la ruta: el punto de cada paso de un tramo (delivery_leg_events.geom) y la
   llegada estimada de cada oferta (delivery_offer_targets.eta_s) se vacían a los ubic_retener_dias (posicion_indirecta_purgar, 0276; las filas quedan). Por
   tandas, como la purga de las cotizaciones. La llama el barrido («posicionIndirecta»). Guardián posicionSinHistorial. */
export async function purgarPosicionIndirecta(): Promise<number> {
  let total = 0;
  for (let i = 0; i < 20; i++) { const n = (await db().query<{ n: number }>(`select posicion_indirecta_purgar(5000) as n`)).rows[0]?.n ?? 0; total += n; if (n < 5000) break; }
  return total;
}

/* 9w-12j4 (LAUNCH «El barrido sinRepartidorDetalle corre sin candado», 9w-12i4) · Soltar lo retenido de UN tramo (sinRepartidorDetalle, que habla con Stripe y
   cuenta las vueltas en failure_code) con el candado de ESE tramo: el barrido (cada minuto) y quien cancela o vuelve a buscar (el equipo) ya no lo sueltan a la vez
   (dos a la vez contaban dos vueltas por una y se pisaban las marcas «soltar:n»). Candado de SESIÓN de Postgres tomado y soltado en la MISMA conexión (patrón de
   suscripcion.ts › conCandado: si el desbloqueo fuera por otra conexión del pool, el candado quedaría tomado en la primera). Si otro lo tiene, se espera hasta
   SOLTAR_ESPERA_MS (lo que el otro suelta, este lo encuentra ya soltado y no hace nada); si pasa el plazo NO se pisa: se dice lo que queda retenido (quedan, sin
   «deja») y el barrido del minuto siguiente lo vuelve a intentar. Una conexión cuyo desbloqueo falló se destruye (nunca vuelve al pool con el candado puesto).
   Revisión de Opus (9w-12j4) · (a) CUALQUIER consulta por c que falla (el try del candado incluido: un candado de sesión NO se suelta con un error ni con un rollback)
   deja la conexión «rota»: no se sabe si el candado quedó tomado, así que se destruye en vez de volver al pool; también si el desbloqueo dice que no lo tenía.
   (b) De sesión y no de transacción (pg_try_advisory_xact_lock): lo protegido NO es una transacción (habla con Stripe y escribe por el pool en varias consultas
   sueltas); uno de transacción obligaría a tener c «idle in transaction» mientras Stripe contesta. (c) `esperaMs`: quien atiende a una persona (una petición web)
   puede esperar menos; el barrido, SOLTAR_ESPERA_MS. Mientras espera tiene UNA conexión del pool (la de su candado). Guardián soltarConCandadoDeTramo.
   9w-12k1 · Es el ÚNICO camino a sinRepartidorDetalle: también lo usan repartidor-dinero.ts (sinRepartidor, resolverCobroTramo y el barrido de pagos
   «cancelados», con la espera del barrido), mandao-barrido.ts › trasDevolver y mandao-cliente.ts (cada cancelación y «nadie lo tomó»), estos dos con
   SOLTAR_ESPERA_WEB_MS. Nadie lo llama dentro de una transacción. */
export const SOLTAR_ESPERA_MS = 15_000, SOLTAR_ESPERA_WEB_MS = 5_000;
/* 9w-12m1 (LAUNCH «Cada llamada con candado de tramo ocupa 2 conexiones del pool», 9w-12j4) · Mientras tiene el candado, cada llamada ocupa la conexión del
   candado y, para lo que hace adentro (sinRepartidorDetalle: sus consultas van por el pool, una a la vez), otra más. Con 10 a la vez el pool (10, lib/db.ts)
   se quedaba sin conexiones: todas esperaban la segunda y fallaban a los 3 s. Ahora a lo sumo CANDADO_TRAMO_MAX llamadas a la vez en este proceso (el pool
   es por proceso): las demás esperan su turno SIN tomar conexión, dentro de la misma espera acotada; si no les toca a tiempo, no sueltan nada y dicen lo que
   queda (como cuando otro tiene el candado) y el barrido lo vuelve a intentar. 2 × CANDADO_TRAMO_MAX deja siempre conexiones al resto de la app. Guardián
   candadoDeTramoConCupo. */
export const CANDADO_TRAMO_MAX = 3;
let candadosEnUso = 0;
const enEspera: (() => void)[] = [];
async function cupoDeCandado(fin: number): Promise<boolean> {
  while (candadosEnUso >= CANDADO_TRAMO_MAX) {
    const ms = fin - Date.now();
    if (ms <= 0) return false;
    await new Promise<void>((listo) => {
      const turno = () => { clearTimeout(t); listo(); };
      const t = setTimeout(() => { const i = enEspera.indexOf(turno); if (i >= 0) enEspera.splice(i, 1); listo(); }, ms);
      enEspera.push(turno);
    });
  }
  candadosEnUso++;
  return true;
}
function soltarCupo(): void {
  candadosEnUso = Math.max(0, candadosEnUso - 1);
  enEspera.shift()?.();
}
/* Lo que queda retenido de un tramo (sin candado ni conexión propia): lo que dice quien no alcanzó su turno. */
async function retenidoDelTramo(t: string): Promise<number> {
  return (await db().query<{ n: number }>(`select count(*)::int as n from leg_charges k where k.leg_id = $1::bigint and k.status in ('held', 'pending') and k.pi is not null`, [t])).rows[0]?.n ?? 0;
}
export async function soltarTramoConCandado(tramo: string | number, o: { esperaMs?: number } = {}): Promise<{ soltados: number; quedan: number; deja: boolean }> {
  const RD = await import("./repartidor-dinero");
  const t = String(tramo);
  if (!ID.test(t)) return RD.sinRepartidorDetalle(t);
  const llave = `soltar-tramo:${t}`, espera = Math.min(Math.max(0, Math.floor(Number(o.esperaMs ?? SOLTAR_ESPERA_MS) || 0)), SOLTAR_ESPERA_MS);
  const fin = Date.now() + espera;
  if (!(await cupoDeCandado(fin))) {
    const sinTurno = await retenidoDelTramo(t);
    console.error(`[despacho] soltar ${t}: ${CANDADO_TRAMO_MAX} tramos ya se están soltando hace más de ${espera / 1000} s; se deja para la próxima vuelta (quedan ${sinTurno})`);
    return { soltados: 0, quedan: sinTurno, deja: false };
  }
  try {
    const c = await db().connect();
    let tomado = false, roto = false;
    const rota = (e: unknown): never => { roto = true; throw e; };
    try {
      for (;;) {
        tomado = !!(await c.query<{ ok: boolean }>(`select pg_try_advisory_lock(hashtextextended($1, 0)) as ok`, [llave]).catch(rota)).rows[0]?.ok;
        if (tomado || Date.now() >= fin) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      if (!tomado) {
        const quedan = (await c.query<{ n: number }>(`select count(*)::int as n from leg_charges k where k.leg_id = $1::bigint and k.status in ('held', 'pending') and k.pi is not null`, [t]).catch(rota)).rows[0]?.n ?? 0;
        console.error(`[despacho] soltar ${t}: otro lo está soltando hace más de ${espera / 1000} s; se deja para la próxima vuelta (quedan ${quedan})`);
        return { soltados: 0, quedan, deja: false };
      }
      return await RD.sinRepartidorDetalle(t);
    } finally {
      if (tomado && !roto) {
        const suelto = await c.query<{ ok: boolean }>(`select pg_advisory_unlock(hashtextextended($1, 0)) as ok`, [llave]).then((r) => r.rows[0]?.ok === true, () => false);
        if (!suelto) roto = true;
      }
      c.release(roto || undefined);
    }
  } finally { soltarCupo(); }
}

export const BARRIDO_TANDA = 200, BARRIDO_TANDAS = 5, BARRIDO_RONDAS = 10, BARRIDO_SEG = 40;
export async function barrerDespacho(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("despacho");
  const { avisar, avisarNegocio } = await import("./avisos");
  const RD = await import("./repartidor-dinero");
  const tiempoFin = Date.now() + BARRIDO_SEG * 1000;   // el tope de tiempo de ESTA corrida (no un corta-circuito)
  // Una función de la base con su tope (BARRIDO_TANDA por llamada): otra llamada mientras salga llena, hasta BARRIDO_TANDAS; lo demás, la próxima corrida.
  const porLlamadas = async <T extends object>(paso: string, q: () => Promise<{ rows: T[] }>): Promise<T[]> => {
    const todo: T[] = [];
    for (let i = 0; i < BARRIDO_TANDAS; i++) {
      const r = await B.uno(i ? `${paso} ${i + 1}` : paso, async () => (await q()).rows);
      if (!r) break;
      todo.push(...r);
      if (r.length < BARRIDO_TANDA) break;
    }
    return todo;
  };
  // 9w-12i1 (plan §3.6, «la vuelta que nadie toma») · Si el tramo que se agotó es la vuelta de un pedido cuya ida YA se entregó (vuelta: seq > 1 con un
  // tramo anterior entregado), el aviso habla SOLO de la vuelta: la ida se cobró y se queda cobrada (env_nadie diría «No te cobramos», que no es verdad).
  const nadie = async (x: { leg: string; uid: string; num: string; biz: string | null; vuelta: boolean }, d: { quedan: number; deja: boolean }) => {
    if (d.quedan > 0 && !d.deja) return;     // sigue retenido y el barrido lo vuelve a soltar: el aviso, cuando se sepa
    const ret = d.quedan > 0, v = x.vuelta === true;
    if (x.biz) await avisarNegocio(x.biz, v && ret ? "biz_env_nadie_vuelta_retenido" : v ? "biz_env_nadie_vuelta" : ret ? "biz_env_nadie_retenido" : "biz_env_nadie", { num: x.num }, { href: `/panel/${x.biz}/hoy`, ref: ["leg", x.leg], unaVez: `env_nadie:${x.leg}` });
    else await avisar(x.uid, v && ret ? "env_nadie_vuelta_retenido" : v ? "env_nadie_vuelta" : ret ? "env_nadie_retenido" : "env_nadie", { num: x.num }, { href: "/avisos", ref: ["leg", x.leg], unaVez: `env_nadie:${x.leg}` });
    // 9w-12l1 (B-3; plan §3.6 «se avisa a quien pidió y a la otra persona») · De un Mandao, también a la otra persona y a quien entrega (por SMS, una vez por
    // cada «nadie lo tomó»; nunca lanza). Guardián mandaoNadieALaOtra.
    if (!x.biz && /^MD-/.test(x.num)) await import("./mandao-cliente").then((m) => m.avisarNadieALaOtra(x.leg)).catch((e) => console.error(`[despacho] nadie, aviso del Mandao ${x.num}:`, (e as Error)?.message));
  };
  const ES_VUELTA = (id: string) => `(select l2.seq > 1 and exists (select 1 from delivery_legs p where p.operation_id = l2.operation_id and p.seq < l2.seq and p.status = 'delivered') from delivery_legs l2 where l2.id = ${id} limit 1) as vuelta`;
  const DE_QUIEN = `join shipments s on s.operation_id = x.operation_id join operations o on o.id = x.operation_id`;
  const P = await porLlamadas("programados", () => db().query<{ leg: string; uid: string; num: string }>(
    `select x.leg_id::text as leg, s.requested_by::text as uid, o.number as num from despacho_programados() x ${DE_QUIEN}`));
  await B.cada(P, (x) => `programado ${x.leg}`, async (x) => { await avisar(x.uid, "env_buscando", { num: x.num }, { href: "/avisos", ref: ["leg", x.leg], unaVez: `env_buscando:${x.leg}` }); });
  // 9w-12o1 · La ida que esperó la verificación de su vuelta salió con la ventana corrida: el aviso con la hora nueva (una vez; la base anota avisado).
  await B.uno("idasCorridas", async () => (await import("./mandao-cliente")).avisarIdasCorridas());
  const V = await porLlamadas("vencer", () => db().query<{ leg: string; u: string | null }>(`select leg_id::text as leg, desconectado::text as u from despacho_vencer()`));
  const n = await valor("despacho_vencidas_desconectan");
  await B.cada(V.filter((x) => x.u), (x) => `sigues ${x.u}`, async (x) => { await avisar(x.u!, "drv_sigues_ahi", { n: String(n) }, { href: "/repartidor" }); });
  const A = await porLlamadas("agotar", () => db().query<{ leg: string; uid: string; num: string; biz: string | null; vuelta: boolean }>(
    `select x.leg_id::text as leg, s.requested_by::text as uid, o.number as num, s.business_id as biz, ${ES_VUELTA("x.leg_id")} from despacho_agotar() x ${DE_QUIEN}`));
  await B.cada(A, (x) => `nadie ${x.leg}`, async (x) => { await nadie(x, await soltarTramoConCandado(x.leg)); });
  // A1 (revisión de 9w-4) · Lo retenido que Stripe no soltó en la vuelta anterior se vuelve a intentar aquí (idempotente: failure_code cuenta las vueltas).
  const R = (await B.uno("retenidos", async () => (await db().query<{ leg: string; uid: string; num: string; biz: string | null; vuelta: boolean }>(
    `select x.id::text as leg, s.requested_by::text as uid, o.number as num, s.business_id as biz, ${ES_VUELTA("x.id")} from delivery_legs x ${DE_QUIEN} where x.id = any($1::bigint[]) order by x.id`,
    [await RD.tramosPorSoltar()])).rows)) ?? [];
  await B.cada(R.filter((x) => !A.some((a) => a.leg === x.leg)), (x) => `retenido ${x.leg}`, async (x) => { await nadie(x, await soltarTramoConCandado(x.leg)); });
  const H = (await B.uno("sinDueno", async () => (await db().query<{ leg: string }>(`select leg_id::text as leg from despacho_sin_dueno()`)).rows)) ?? [];
  const SB = await porLlamadas("sinBusqueda", () => db().query<{ leg: string }>(`select leg_id::text as leg from despacho_sin_busqueda()`));
  const SL = await porLlamadas("sinLatido", () => db().query<{ u: string }>(`select persona::text as u from despacho_sin_latido()`));
  if (SL.length) {
    const min = await valor("despacho_latido_min");
    await B.cada(SL, (x) => `latido ${x.u}`, async (x) => { await avisar(x.u, "drv_sin_latido", { min: String(min) }, { href: "/repartidor" }); });
  }
  // Las rondas, por tandas con cursor (lo que lleva más rato buscando primero) y UNA llegada para toda la corrida.
  const ll = nuevasLlegadas();
  let ofertas = 0, rondas = 0, cursor: { at: string; id: string } | null = null;
  for (let t = 0; t < BARRIDO_RONDAS && Date.now() < tiempoFin; t++) {
    const L = await B.uno(t ? `buscando ${t + 1}` : "buscando", async () => (await db().query<{ leg: string; at: string }>(
      `select l.id::text as leg, l.searching_at::text as at from delivery_legs l
        where l.status = 'searching' and ($1::timestamptz is null or (l.searching_at, l.id) > ($1::timestamptz, $2::bigint))
        order by l.searching_at, l.id limit $3`, [cursor?.at ?? null, cursor?.id ?? null, BARRIDO_TANDA])).rows);
    if (!L?.length) break;
    for (const x of L) {
      if (Date.now() >= tiempoFin) break;
      rondas++;
      await B.uno(`ronda ${x.leg}`, async () => { const r = await ronda(x.leg, ll); if ("oferta" in r) { ofertas++; await avisarOferta(r.avisos, x.leg); } });
    }
    if (L.length < BARRIDO_TANDA) break;
    const u = L[L.length - 1]!;
    cursor = { at: u.at, id: u.leg };
  }
  if (ll.caido) console.error(`[barrido] despacho · OSRM no contestó: ${rondas} rondas ordenadas por distancia en línea recta`);
  B.fin();
  return P.length + V.length + A.length + R.length + H.length + SB.length + SL.length + ofertas;
}
