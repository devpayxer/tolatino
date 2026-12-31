import "server-only";
import { soloCobros } from "./aviso-dinero";
import { calleConDia, FRANJA_NUEVA_SQL, FRANJA_REP_SQL, franjaRep, LISTO_AHORA_SQL, type FranjaRep } from "./pedido-tarde-comun";
import { qAcceso } from "./acceso-db";
import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { cobrarOperacion } from "./cobros";
import { cfgSql, valor } from "./config";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { encargoEnSuDiaSql, KIND_REPARTO, empezoSql, llegoSql, NUM_REPARTO, propinaSinEntregar, repartoSql, efectivoNegocioSql, propinaRealSql, efectivoMal, repartirEfectivo, COBRO_ABIERTO, cobroPorAclarar, faltaDeSql, negocioDeSql, NO_COBRES, yaSalioSql, totalPagaSql } from "./reparto-comun";
import type { ResultadoId } from "./alcohol-id";
import { abrirPase, avisoDeCambio, cerrarPasesDe, type AvisoPase } from "./repartidor-pase";
import { empezar as empezarRuta, type RutaToken } from "./ruta";

/* 9n · ¿Tiene una suspensión vigente o un baneo (Super Admin › Repartidores)? Lo decide la base (repartidor_sancionado). */
export async function sancionVigente(userId: string): Promise<"suspension" | "baneo" | null> {
  return (await db().query<{ k: "suspension" | "baneo" | null }>(`select repartidor_sancionado($1::uuid) as k`, [userId])).rows[0]?.k ?? null;
}

/* App To'Latino Repartidor (bloque 2l · plan apps-delivery-checkin.md §1, v1.0 = repartidor del propio negocio).
   El servidor decide: solo el repartidor asignado mueve su pedido, un paso a la vez y en orden; el efectivo cobrado queda
   registrado para el cuadre con el negocio; cada paso queda en la línea de tiempo del pedido (y en la del cliente). */
type Bi = { es: string; en: string };
/* guardado: el paso no se hizo, pero quedó guardado para que alguien lo decida (lib/cobro-tardio.ts): el teléfono ya puede soltarlo. fin: ya no tiene
   remedio (el pedido no es suyo o ya terminó): no se reintenta. Sin efectivo, sale del teléfono; con efectivo, se queda a la vista hasta que la persona lo quite. */
export type ResR = { ok: true } | { ok: false; msg: Bi; guardado?: true; fin?: true };
const no = (es: string, en: string): ResR => ({ ok: false, msg: { es, en } });
import { usd as money } from "./dinero-comun";
const ALFA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I/L: se dicta por teléfono sin confundir
export const VEHICULOS = ["pie", "bici", "moto", "auto", "camioneta"] as const;
export type Vehiculo = (typeof VEHICULOS)[number];

/* ── Panel › Entrega › Tus repartidores ── */
export type RepPanel = { id: string; nombre: string; tel: string; vehiculo: Vehiculo | null; estado: "invited" | "active"; enLinea: boolean; codigo: string | null; vence: string | null;
  // JW · `efectivo` es lo que le entrega al negocio (sin su propina); `propinas`, lo que se quedó en efectivo; `falta`, lo que el cliente no dio y le toca al negocio.
  hoy: { entregas: number; efectivo: number; propinas: number; falta: number; activos: number } };
/* «removed»: ya no está en el equipo, pero ese día cobró efectivo del negocio o todavía debe algo que se decidió. Sale en el corte; en la lista del equipo, no. */
/* 0829 · tarde: el efectivo que decidió una persona: lo de este corte (ya sumado en `hoy`) y, en el de hoy, lo de otros días que sigue por entregar. debe: lo que falta por entregar de eso. */
export type RepCorte = Omit<RepPanel, "estado"> & { estado: RepPanel["estado"] | "removed"; tarde: Array<import("./cobro-tardio").MovTarde>; debe: number };
export async function repartidoresDe(negocio: string): Promise<RepPanel[]> {
  return (await corteDe(negocio)).flatMap((x) => (x.estado === "removed" ? [] : [(({ tarde: _t, debe: _d, ...y }) => ({ ...y, estado: x.estado as RepPanel["estado"] }))(x)]));
}
/* dia (AAAA-MM-DD, en la hora del negocio): el corte de otro día; sin él, hoy. Cada efectivo entra en UN corte: el que quedó al entregar, el día en que se cobró; el que decidió una persona
   (cobro-tardio › efectivoDecidido), el día en que se decide, diciendo de qué día es. Una corrección deja el corte de antes como estaba y suma la diferencia en el suyo. */
const EL_DIA = `coalesce($2::date, (now() at time zone c.timezone)::date)`;
export async function corteDe(negocio: string, dia: string | null = null): Promise<RepCorte[]> {
  const D = dia && /^\d{4}-\d\d-\d\d$/.test(dia) && !Number.isNaN(Date.parse(dia)) ? dia : null;
  const T = await (await import("./cobro-tardio")).efectivoDecidido(negocio, D), de = (id: string) => T.filter((t) => t.repartidor === id);
  const r = await db().query<{ id: string; nombre: string; tel: string; vehiculo: Vehiculo | null; estado: "invited" | "active" | "removed"; online: boolean; codigo: string | null; vence: string | null; entregas: number; efectivo: number; propinas: number; falta: number; activos: number }>(
    `select d.id::text, d.display_name as nombre, d.phone as tel, d.vehicle as vehiculo, d.status as estado, d.online, d.invite_code as codigo,
            case when d.status = 'invited' then to_char(d.invite_expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as vence,
            (select count(*)::int from operations o join cities c on c.id = o.city_id where o.driver_id = d.id and o.kind in ${KIND_REPARTO} and o.status = 'done' and (o.done_at at time zone c.timezone)::date = ${EL_DIA}) as entregas,
            coalesce(ef.efectivo, 0) as efectivo, coalesce(ef.propinas, 0) as propinas, coalesce(ef.falta, 0) as falta,
            (select count(*)::int from operations o where o.driver_id = d.id and o.kind in ${KIND_REPARTO} and o.status = 'confirmed' and ${encargoEnSuDiaSql("o")}) as activos
       from delivery_drivers d left join lateral (select sum(${negocioDeSql("k.dado")})::int as efectivo, sum(k.dado - ${negocioDeSql("k.dado")})::int as propinas, sum(${faltaDeSql("k.dado")})::int as falta
              from operations o join cities c on c.id = o.city_id left join lateral (select x.was_cents as era, true as hay from delivery_late_steps x where x.operation_id = o.id and x.outcome = 'cobro' and x.in_order order by x.resolved_at, x.id limit 1) pr on true
                   cross join lateral (select case when pr.hay then pr.era else o.cash_collected_cents end as dado) k
             where o.driver_id = d.id and o.kind in ${KIND_REPARTO} and k.dado is not null and (o.cash_collected_at at time zone c.timezone)::date = ${EL_DIA}) ef on true
      where d.business_id = $1 and (d.status in ('invited', 'active') or coalesce(ef.efectivo, 0) + coalesce(ef.falta, 0) > 0 or d.id = any($3::bigint[])) order by d.status = 'active' desc, d.status = 'removed', d.display_name`, [negocio, D, [...new Set(T.map((t) => t.repartidor))]]);
  return r.rows.map((x) => {
    const suyo = de(x.id), en = suyo.filter((t) => t.enEsteCorte), mas = (k: "efectivo" | "propina" | "falta") => en.reduce((n, t) => n + t[k], 0);
    return { id: x.id, nombre: x.nombre, tel: x.tel, vehiculo: x.vehiculo, estado: x.estado, enLinea: x.online, codigo: x.estado === "invited" ? x.codigo : null, vence: x.vence,
      hoy: { entregas: x.entregas, efectivo: x.efectivo + mas("efectivo"), propinas: x.propinas + mas("propina"), falta: x.falta + mas("falta"), activos: x.activos },
      tarde: suyo.map(({ repartidor: _r, falta: _f, ...t }) => t), debe: suyo.reduce((n, t) => n + t.debe, 0) };
  });
}

export async function invitarRepartidor(negocio: string, actorId: string, nombre: string, tel: string, alGuardar?: AlGuardar): Promise<{ ok: true; codigo: string } | { ok: false; msg: Bi }> {
  const n = String(nombre ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (n.length < 2) return { ok: false, msg: { es: "Escribe su nombre.", en: "Write their name." } };
  const hoy = (await db().query<{ n: number }>(`select count(*)::int as n from delivery_drivers where business_id = $1 and created_at > now() - interval '1 day'`, [negocio])).rows[0]!.n;
  if (hoy >= 15) return { ok: false, msg: { es: "Invitaste a muchos repartidores hoy. Prueba mañana.", en: "You invited many drivers today. Try tomorrow." } };
  for (let i = 0; i < 5; i++) {
    const codigo = Array.from({ length: 6 }, () => ALFA[randomInt(ALFA.length)]).join("");
    try {
      // Cada intento es su propia transacción (un código repetido la deshace entera) y la auditoría de quien invita va dentro.
      await tx(async (c) => {
        await c.query(`insert into delivery_drivers (business_id, display_name, phone, invite_code, invite_expires_at, invited_by) values ($1, $2, $3, $4, now() + interval '7 days', $5)`, [negocio, n, tel, codigo, actorId]);
        await alGuardar?.(c);
      });
      return { ok: true, codigo };
    } catch (e) {
      const c = e as { code?: string; constraint?: string };
      if (c.code === "23505" && c.constraint === "delivery_drivers_tel_idx") return { ok: false, msg: { es: "Ese teléfono ya está en tus repartidores.", en: "That phone is already one of your drivers." } };
      if (c.code !== "23505") throw e;
    }
  }
  return { ok: false, msg: { es: "No se pudo crear el código. Prueba de nuevo.", en: "Could not create the code. Try again." } };
}

export async function quitarRepartidor(negocio: string, id: string, motivo: string, alGuardar?: AlGuardar): Promise<ResR> {
  if (!/^\d{1,18}$/.test(id)) return no("Ese repartidor no existe.", "That driver does not exist.");
  return txAuditada(alGuardar, async (c) => {
    // El candado de la persona (despacho:<uid>) primero, como «Asignar» y como quien confirma un pase: si no, sacarla justo cuando confirma traba a los dos.
    const uid = (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint and business_id = $2`, [id, negocio])).rows[0]?.uid;
    if (uid) await c.query(`select pg_advisory_xact_lock(hashtextextended('despacho:' || $1::uuid::text, 0))`, [uid]);
    const d = (await c.query<{ id: string }>(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = $3, online = false, invite_code = null where id = $1::bigint and business_id = $2 and status <> 'removed' returning id::text`, [id, negocio, String(motivo ?? "").slice(0, 200) || null])).rows[0];
    if (!d) return no("Ese repartidor ya no está.", "That driver is no longer there.");
    // Lo que tenía asignado y no entregó vuelve a «sin repartidor» para que el negocio lo asigne a otro.
    await c.query(`update operations set driver_id = null where driver_id = $1::bigint and kind in ${KIND_REPARTO} and status = 'confirmed'`, [id]);
    // 4y-3b: y las salidas de Transporte que todavía no salieron (el negocio pone otro chofer).
    await c.query(`update trip_runs set driver_id = null, updated_at = now() where driver_id = $1::bigint and status = 'scheduled'`, [id]);
    await cerrarPasesDe(c, id); // repartidor2-6: lo que le iban a pasar
    return { ok: true } as const;
  });
}

/* Despacho: asignar (o quitar) el repartidor de un pedido de delivery con tu equipo. 9n: también el envío del mercado, que se asigna cuando el
   mercado lo marcó «Está listo» (pesado y con el OK del cliente si hacía falta); quitarlo se puede hasta que se entrega (si el repartidor no puede
   terminarlo, el mercado lo termina él mismo). */
export async function asignarRepartidor(negocio: string, numero: string, driverId: string | null, actorId: string, alGuardar?: AlGuardar): Promise<ResR & { aviso?: { uid: string; vars: Record<string, string | Bi> }; avisos?: AvisoPase[]; pendiente?: true }> {
  if (!NUM_REPARTO.test(numero) || (driverId !== null && !/^\d{1,18}$/.test(driverId))) return no("Ese pedido no existe.", "That order does not exist.");
  const quitado: AvisoPase[] = [];
  const r = await txAuditada(alGuardar, async (c): Promise<Awaited<ReturnType<typeof asignarRepartidor>>> => {
    // 5 dic (9w-12b) · Un viaje a la vez en los dos sentidos: el candado por persona del despacho (despacho:<persona>) ANTES que el del pedido, como
    // despacho_aceptar y aceptarOferta (si no, «Asignar» y el toque de «Aceptar» de esa persona se podrían trabar). Guardián unViajeALaVez.
    const quien = driverId === null ? null : (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint and business_id = $2`, [driverId, negocio])).rows[0]?.uid ?? null;
    if (quien) await c.query(`select pg_advisory_xact_lock(hashtextextended('despacho:' || $1::uuid::text, 0))`, [quien]);
    const o = (await c.query<{ id: string; status: string; mode: string; who: string; stage: string | null; calle: string | null; negocio: string; franja: string | null; kind: string; detail: string | null; drv: string | null; alcohol: boolean; futuro: boolean; enc: boolean; ciudad: string; salio: boolean; antes: string | null; cliente: string }>(
      `select o.id::text, o.status, coalesce(o.mode, 'pickup') as mode, coalesce(d.who, 'team') as who, o.stage, o.city_id as ciudad, o.user_id::text as cliente, ${yaSalioSql("o")} as salio,
              (select a.user_id::text from delivery_drivers a where a.id = o.driver_id) as antes, o.details->'to'->>'street' as calle, b.name as negocio, ${FRANJA_REP_SQL} as franja,
              o.kind, o.status_detail as detail, o.driver_id::text as drv, o.alcohol, not (${encargoEnSuDiaSql("o")}) as futuro, exists (select 1 from operation_encargos ee where ee.operation_id = o.id) as enc
         from operations o join businesses b on b.id = o.business_id left join delivery_settings d on d.business_id = o.business_id
        where o.business_id = $1 and o.number = $2 and o.kind in ${KIND_REPARTO} for update of o`, [negocio, numero])).rows[0];
    if (!o) return no("Ese pedido no existe.", "That order does not exist.");
    if (o.mode !== "delivery" || o.status !== "confirmed" || o.stage === "delivered") return no("Solo se asigna un delivery aceptado que no se ha entregado.", "Only an accepted, undelivered delivery can be assigned.");
    if (o.who === "external") return no("Este negocio entrega con una app externa.", "This business delivers with an external app.");
    // Un cobro en efectivo por aclarar: primero se decide qué pasó (la base lo repite: operations_cobro_abierto). Quitar al repartidor sí se puede.
    if (driverId !== null && (await cobroPorAclarar(c, o.id))) return { ok: false, msg: COBRO_ABIERTO } as const;
    // 9dd-3 · Un solo reparto: el pedido que va por DoorDash no se asigna al equipo (la base también lo impide: operations_un_solo_reparto).
    if (driverId !== null && (await (await import("./drive-despacho")).driveVivo(c, o.id, true))) return no("Este pedido ya lo tiene DoorDash.", "DoorDash already has this order.");
    // repartidor2-6 · Ya salió: cambia de manos solo cuando la persona nueva confirma que lo tiene (lib/repartidor-pase.ts). Si nadie lo lleva, se lo pide el negocio desde el local.
    if (driverId !== null && o.drv === driverId) return { ok: true } as const;
    if (driverId !== null && o.salio && o.drv) return no("Ese pedido ya lo recogió su repartidor: usa «Pasar a otro repartidor».", "That order was already picked up by its driver: use “Hand to another driver”.");
    if (driverId !== null && o.salio) {
      const p = await abrirPase(c, { op: o.id, numero, negocio, nombreNegocio: o.negocio, ciudad: o.ciudad, de: null, para: driverId, razon: "negocio", donde: null, alcohol: o.alcohol, actorId });
      return p.ok ? { ok: true, pendiente: true, avisos: p.avisos } as const : p;
    }
    if (driverId !== null && o.kind === "market_order" && o.detail !== "listo") return no("El pedido del mercado se asigna cuando está listo: pesado y con el OK del cliente si hacía falta.", "A market order is assigned once it is ready: weighed and with the customer's OK if needed.");
    // P-2b · Un encargo se asigna en su día, «Listo» y cobrado (quitar al repartidor se puede siempre).
    const sale = driverId !== null && o.enc ? await (await import("./encargo-salida")).noSaleAun(c, o.id, o.futuro) : null;
    if (sale) return { ok: false, msg: sale } as const;
    if (driverId === null) {
      await c.query(`update operations set driver_id = null, updated_at = now() where id = $1::bigint`, [o.id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'driver_unassigned', 'member', $2)`, [o.id, actorId]);
      if (o.antes) quitado.push({ a: "persona", id: o.antes, tpl: "drv_quitado", vars: { negocio: o.negocio, num: numero }, numero });
      return { ok: true } as const;
    }
    const d = (await c.query<{ nombre: string; uid: string | null; sancion: string | null }>(`select display_name as nombre, user_id::text as uid, repartidor_sancionado(user_id) as sancion from delivery_drivers where id = $1::bigint and business_id = $2 and status = 'active'`, [driverId, negocio])).rows[0];
    if (!d) return no("Ese repartidor no está activo.", "That driver is not active.");
    if (d.sancion) return no("To'Latino suspendió a ese repartidor: asígnalo a otro.", "To'Latino suspended that driver: assign someone else.");
    // 9al-6 · Un pedido con alcohol solo lo lleva un repartidor con su constancia RAMP vigente (la base lo repite: operations_alcohol_repartidor).
    if (o.alcohol && !(d.uid && (await c.query<{ x: boolean }>(`select repartidor_puede_alcohol($1::uuid, $2) as x`, [d.uid, negocio])).rows[0]?.x))
      return no("Este pedido lleva alcohol y ese repartidor no tiene su constancia RAMP vigente: asígnalo a otro.", "This order has alcohol and that driver has no current RAMP certificate: assign someone else.");
    // La misma pregunta que el despacho de los tramos (repartidor_ocupado: un tramo en curso o un pedido sin entregar). Sin lotes (plan §1.2).
    if (d.uid && o.drv !== driverId && (await c.query<{ x: boolean }>(`select repartidor_ocupado($1::uuid) as x`, [d.uid])).rows[0]?.x)
      return no("Ese repartidor ya lleva un viaje: asígnalo a otro o espera a que termine.", "That driver is already on a trip: assign someone else or wait until they finish.");
    // 9n · Asignar a mano cierra la oferta abierta del pedido (nadie más la puede aceptar).
    await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o.id]);
    const cliente = await avisoDeCambio(c, o.id, { cliente: o.cliente, negocio: o.negocio, numero, nombre: d.nombre });
    await c.query(`update operations set driver_id = $2::bigint, updated_at = now() where id = $1::bigint`, [o.id, driverId]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_assigned', 'member', $2, $3::jsonb)`,
      [o.id, actorId, JSON.stringify({ es: `Asignado a ${d.nombre}`, en: `Assigned to ${d.nombre}` })]);
    // Otra persona lo llevaba: lo saben ella y el cliente.
    const cambio: AvisoPase[] = [...cliente,
      ...(o.antes ? [{ a: "persona" as const, id: o.antes, tpl: "drv_quitado", vars: { negocio: o.negocio, num: numero }, numero }] : [])];
    return { ok: true, avisos: cambio, ...(d.uid ? { aviso: { uid: d.uid, vars: { negocio: o.negocio, num: numero, calle: calleConDia(o.calle ?? "", o.franja) } } } : {}) } as const;
  });
  return r.ok && quitado.length ? { ...r, avisos: quitado } : r;
}

/* ── La app del repartidor ── */
export type MiRep = { id: string; negocio: { id: string; nombre: string; tel: string | null }; vehiculo: Vehiculo | null; enLinea: boolean };
export async function misEquipos(userId: string): Promise<MiRep[]> {
  return (await db().query<{ id: string; nid: string; nnombre: string; ntel: string | null; vehiculo: Vehiculo | null; online: boolean }>(
    `select d.id::text, b.id as nid, b.name as nnombre, b.phone as ntel, d.vehicle as vehiculo, d.online from delivery_drivers d join businesses b on b.id = d.business_id
      where d.user_id = $1 and d.status = 'active' and d.kind = 'fixed' order by d.accepted_at`, [userId])).rows.map((x) => ({ id: x.id, negocio: { id: x.nid, nombre: x.nnombre, tel: x.ntel }, vehiculo: x.vehiculo, enLinea: x.online }));
}

export async function aceptarInvitacion(userId: string, tel: string, codigo: string, vehiculo: string): Promise<ResR & { negocio?: string }> {
  const k = String(codigo ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (k.length !== 6) return no("El código tiene 6 letras y números.", "The code has 6 letters and numbers.");
  if (!(VEHICULOS as readonly string[]).includes(vehiculo)) return no("Elige cómo repartes.", "Choose how you deliver.");
  // Tope de intentos por persona: no se adivinan códigos.
  const intentos = (await db().query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'repartidor.codigo_malo' and at > now() - interval '1 hour'`, [userId])).rows[0]!.n;
  if (intentos >= 8) return no("Muchos intentos. Espera una hora o pídele al negocio un código nuevo.", "Too many tries. Wait an hour or ask the business for a new code.");
  if ((await sancionVigente(userId)) === "baneo") return no("Tu cuenta no puede repartir en To'Latino.", "Your account cannot deliver on To'Latino.");
  return tx(async (c) => {
    const d = (await c.query<{ id: string; phone: string; vivo: boolean; negocio: string; city: string }>(
      `select d.id::text, d.phone, d.invite_expires_at > now() as vivo, d.business_id as negocio, b.city_id as city from delivery_drivers d join businesses b on b.id = d.business_id
        where d.invite_code = $1 and d.status = 'invited' and d.kind = 'fixed' for update of d`, [k])).rows[0];
    const malo = async () => { await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, after) values ('user', $1, 'repartidor.codigo_malo', 'driver', '{}'::jsonb)`, [userId]); };
    if (!d) { await malo(); return no("Ese código no existe o ya se usó. Pídele al negocio uno nuevo.", "That code does not exist or was already used. Ask the business for a new one."); }
    if (!d.vivo) return no("Ese código venció. Pídele al negocio uno nuevo.", "That code expired. Ask the business for a new one.");
    if (d.phone !== tel) { await malo(); return no("Ese código es para otro teléfono. Entra con el número que le diste al negocio.", "That code is for another phone. Sign in with the number you gave the business."); }
    await c.query(`update delivery_drivers set user_id = $2, status = 'active', vehicle = $3, invite_code = null, accepted_at = now() where id = $1::bigint`, [d.id, userId, vehiculo]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'repartidor.aceptar', 'business', $2, $3, $4::jsonb)`,
      [userId, d.negocio, d.city, JSON.stringify({ vehiculo })]);
    return { ok: true, negocio: d.negocio } as const;
  });
}

export async function enLinea(userId: string, id: string, on: boolean): Promise<ResR> {
  // 9w-7b (M8) · Un id que no es de una fila («», texto) se rechaza en palabras, antes de la base (antes caía con un error de tipo de la base).
  if (!/^\d{1,18}$/.test(String(id))) return no("Ya no estás en ese equipo.", "You are no longer on that team.");
  // 9n · Con una suspensión o un baneo vigentes (Super Admin › Repartidores) no se pone en línea; apagarse siempre se puede.
  if (on && (await sancionVigente(userId))) return no("Tu cuenta de repartidor está suspendida. Te avisamos el motivo por mensaje.", "Your driver account is suspended. We sent you the reason.");
  const r = await db().query(`update delivery_drivers set online = $3, online_at = case when $3 then now() else online_at end where id = $1::bigint and user_id = $2 and status = 'active'`, [id, userId, !!on]);
  return r.rowCount ? { ok: true } : no("Ya no estás en ese equipo.", "You are no longer on that team.");
}

export type EntregaRep = {
  // 9n · Sin teléfono del cliente (§6 #20, guardián sinTelefonoAlRepartidor): se le escribe por la app o se llama al negocio.
  numero: string; negocio: { id: string; nombre: string; direccion: string | null; tel: string | null }; cliente: string; mercado: boolean;
  encargo: FranjaRep | null; // P-2b · un encargo con fecha: a qué hora empieza su franja y, si no es hoy, qué día (franjaRepTexto); nunca lo personalizado
  calle: string | null; apto: string | null; zip: string | null; mi: number | null; entrega: { drop: string; at: string[]; note: string } | null;
  lineas: { q: number; name: Bi; lb: number | null }[]; total: number; propina: number; efectivo: number | null; pagado: boolean; sinCobrar: boolean /* con tarjeta y todavía sin cobrar */; espera: boolean /* 25 dic · la tarjeta no se dejó cobrar y no ha salido: que espere (pedido-sin-cobro) */;
  stage: string; status: string; listo: string | null; llega: string | null; llegue: boolean; at: string; empezo: boolean;
  // 9n · Lo que pide el negocio: código de recogida (que el negocio te dice) y prueba de entrega (foto o el código que te dice el cliente).
  pideRecogida: boolean; recogido: boolean; pidePrueba: boolean; pruebaUbicacion: boolean; codigoAgotado: boolean; mensajes: number; foto: boolean;
  cobrado: number | null; // JW · ya entregado: lo que el cliente dio en efectivo (no el total)
  delCliente: { kind: string; body: string | null }[]; // 9w-con · lo que el cliente le escribió (llave de frase o texto), lo más nuevo primero
  /* 9al-6 · Lleva alcohol: se revisa la identificación en la puerta (nunca se deja en la puerta: entrega.drop siempre «mano»); revisionOk = hay una
     revisión «ok» de ESTE repartidor sin un «no» después (la base decide al «Entregado»); vuelta = ya avisó que vuelve con él a la tienda. */
  recibe: { nombre: string; telefono: string | null; nota: string | null } | null; // C-7a · es para otra persona
  alcohol: boolean; revisionOk: boolean; vuelta: boolean;
  cobroPorAclarar: boolean; // 0829 · otra persona ya marcó el cobro y el negocio lo aclara: no se le pide cobrar (efectivo: null, sin estar pagado)
};
const ESTADO_SQL = repartoSql("o"); // 9n · el pedido de comida y el envío del mercado
/* Las entregas de hoy del repartidor: activas primero (con lo necesario para entregar) y las terminadas de hoy. */
export async function misEntregas(userId: string, numero?: string): Promise<EntregaRep[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type FilaEntrega = { cobrado: number | null; number: string; bid: string; bname: string; baddr: string | null; btel: string | null; first_name: string | null; last_name: string | null; det: Record<string, any>;
    total_cents: number; tip_cents: number; pay_mode: string; pay_status: string | null; stage: string | null; status: string; listo: string | null; at: string; llegue: boolean; empezo: boolean; lineas: { q: number; name: Bi; lb: number | string | null }[];
    mercado: boolean; franja: string | null; enc_franja: string | null; pide_rec: boolean; recogido: boolean; pide_prueba: boolean; agotado: boolean; mensajes: number; foto: boolean; del_cliente: { kind: string; body: string | null }[];
    alcohol: boolean; rev_ok: boolean; vuelta: boolean; pide_ubic: boolean; enc: boolean; aclarar: boolean };
  const r = await qAcceso<FilaEntrega>({ usuario: userId },
    `select o.number, b.id as bid, b.name as bname, b.address as baddr, b.phone as btel, u.first_name, u.last_name, o.details as det, ${totalPagaSql("o")} as total_cents, o.tip_cents, o.pay_mode, o.pay_status, o.stage, o.status, o.cash_collected_cents as cobrado,
            coalesce(ds.pickup_code, false) as pide_rec, dc.recogido_at is not null as recogido, (coalesce(ds.proof, false) or o.kind = 'market_order') as pide_prueba,
            coalesce(dc.intentos, 0) >= ${cfgSql("entrega_codigo_intentos")} as agotado, o.kind = 'market_order' as mercado,
            case when o.kind = 'market_order' or exists (select 1 from operation_encargos ee where ee.operation_id = o.id) then to_char(coalesce(${FRANJA_NUEVA_SQL}, o.scheduled_at + make_interval(mins => o.extra_min)) at time zone c.timezone, 'HH24:MI') end as franja, ${FRANJA_REP_SQL} as enc_franja,
            (select count(*)::int from delivery_messages m where m.operation_id = o.id and m.sender = 'driver') as mensajes,
            (select coalesce(json_agg(json_build_object('kind', k.kind, 'body', k.body) order by k.id), '[]') from (select kind, body, id from delivery_messages where operation_id = o.id and sender = 'client' order by id desc limit 5) k) as del_cliente,
            exists (select 1 from delivery_proofs p where p.operation_id = o.id and p.kind = 'foto') as foto,
            to_char(${LISTO_AHORA_SQL} at time zone c.timezone, 'HH24:MI') as listo, to_char(coalesce(o.done_at, o.confirmed_at, o.sent_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            ${llegoSql("o", "d.user_id")} as llegue,
            ${empezoSql("o")} as empezo,
            o.alcohol, o.alcohol and alcohol_revision_ok(o.id, d.user_id) is not null as rev_ok, ubicacion_con_senales(o.id, d.user_id) as pide_ubic, op_cobro_por_aclarar(o.id) as aclarar, exists (select 1 from operation_encargos ee where ee.operation_id = o.id) as enc,
            o.alcohol and exists (select 1 from operation_events e where e.operation_id = o.id and e.kind = 'alc_vuelta') as vuelta,
            coalesce((select json_agg(json_build_object('q', l.qty, 'name', l.name, 'lb', coalesce(l.weight_final, l.weight_est)) order by l.id) from operation_lines l
                       where l.operation_id = o.id and (o.kind = 'order' or l.status = 'ok')), '[]') as lineas
       from operations o join delivery_drivers d on d.id = o.driver_id join businesses b on b.id = o.business_id join users u on u.id = o.user_id join cities c on c.id = o.city_id
            left join delivery_settings ds on ds.business_id = o.business_id left join delivery_codes dc on dc.operation_id = o.id
      where d.user_id = $1 and d.status = 'active' and ${ESTADO_SQL} and ($2::text is null or o.number = $2)
        and (o.status = 'confirmed' and ${encargoEnSuDiaSql("o")} or (o.status = 'done' and (o.done_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date))
      order by (o.status = 'confirmed') desc, o.ready_at nulls last, o.id desc limit 50`, [userId, numero ?? null]);
  const h = (v: string | null) => { if (!v) return null; const [a = 0, m = 0] = v.split(":").map(Number); return `${a % 12 || 12}:${String(m).padStart(2, "0")} ${a < 12 ? "AM" : "PM"}`; };
  // C-7a · Para otra persona: a quién buscar y su teléfono, solo mientras lo lleva.
  const otra = r.rows.some((x) => x.status === "confirmed" && !x.mercado) ? await (await import("./recibe-otra")).recibeDelReparto(userId) : new Map<string, { nombre: string; telefono: string | null; nota: string | null }>();
  const espera = r.rows.some((x) => x.status === "confirmed" && x.pay_mode === "app") ? await (await import("./pedido-sin-cobro")).esperanPago(userId) : new Set<string>();
  return r.rows.map((x) => {
    const to = x.det?.to ?? {}, eta = x.det?.eta, win = x.mercado && x.franja && typeof x.det?.window_end === "string" ? `${h(x.franja)}–${h(x.det.window_end)}` : null; // 9n · la franja que eligió el cliente del mercado
    const encargo = franjaRep(x.enc_franja);
    return {
      numero: x.number, mercado: x.mercado, encargo, negocio: { id: x.bid, nombre: x.bname, direccion: x.baddr, tel: x.btel }, cliente: [x.first_name, x.last_name ? `${x.last_name[0]}.` : ""].filter(Boolean).join(" ") || "—",
      calle: to.street ?? null, apto: to.apt ?? null, zip: to.zip ?? null, mi: to.mi ?? null,
      entrega: x.det?.drop ? (x.alcohol ? { ...x.det.drop, drop: "mano" } : x.det.drop) : null,
      lineas: x.lineas.map((l) => ({ q: l.q, name: l.name, lb: l.lb == null ? null : Number(l.lb) })), total: x.total_cents, propina: x.tip_cents, efectivo: x.pay_mode === "entrega" && !x.aclarar ? x.total_cents : null, cobroPorAclarar: x.aclarar, pagado: x.pay_mode === "app", sinCobrar: x.pay_mode === "app" && !x.mercado && ["held", "released"].includes(x.pay_status ?? ""),
      espera: espera.has(x.number), recibe: otra.get(x.number) ?? null,
      stage: x.stage ?? "accepted", status: x.status, listo: h(x.listo), llega: win ?? (eta ? `${h(`${Math.floor(eta.d1 / 60)}:${eta.d1 % 60}`)}–${h(`${Math.floor(eta.d2 / 60)}:${eta.d2 % 60}`)}` : null),
      llegue: x.llegue, at: x.at, empezo: x.empezo,
      pideRecogida: x.pide_rec, recogido: x.recogido, pidePrueba: x.pide_prueba || x.pide_ubic, pruebaUbicacion: x.pide_ubic, ...(x.enc ? { pidePrueba: true } : {}), /* P-2b · un encargo, siempre */ codigoAgotado: x.agotado, mensajes: x.mensajes, foto: x.foto,
      cobrado: x.cobrado, delCliente: x.del_cliente, alcohol: x.alcohol, revisionOk: x.rev_ok, vuelta: x.vuelta,
    };
  });
}

/* KU (25 dic) · Lo que llevaba un repartidor fijo y se canceló hace poco porque no se pudo cobrar: Inicio y Pedidos dicen que ya no hay que entregarlo y que su pago lo ve con el negocio, que es
   quien le paga. Al independiente no se le dice eso (kind). Solo el número y el negocio: nada del cobro ni de quien pidió. */
export async function misCanceladosSinPago(userId: string): Promise<{ n: string; neg: string }[]> {
  return (await db().query<{ n: string; neg: string }>(`select o.number as n, b.name as neg from operations o join delivery_drivers d on d.id = o.driver_id join businesses b on b.id = o.business_id
      where d.user_id = $1::uuid and d.kind = 'fixed' and d.status = 'active' and o.kind in ${KIND_REPARTO} and ${ESTADO_SQL} and o.status = 'cancelled' and o.cancel_reason = 'sin_pago' and o.cancelled_at > now() - interval '3 hours' order by o.cancelled_at desc, o.id desc limit 5`, [userId])).rows;
}

/* Un paso del repartidor: «Voy por el pedido» (opcional) → «Recogí, voy en camino» → «Llegué» → «Entregado» (con el efectivo cobrado si toca).
   8e · El paso que inicia la entrega («Voy por el pedido», o «Recogí» si no se tocó antes) abre la ruta en vivo y devuelve el token del teléfono
   (lib/ruta.ts): ningún otro camino la abre. El negocio la ve desde ahí; el cliente, desde «Recogí». «Entregado» (o cancelar, o quitar el
   repartidor) la cierra en la base (trigger operations_ruta).
   9n · El envío del mercado: «Recogí» solo cuando el mercado lo marcó «Está listo»; siempre con prueba (foto o el código del cliente; la base la
   vuelve a exigir); al «Entregado» se cobra lo real y se libera el resto (liquidarMercado, idempotente: si el cliente ya lo aprobó, no cobra otra vez). */
export type PasoRep = "empezar" | "recogi" | "llegue" | "entregado";
/* 9n · La prueba que trae el paso: el código que te dicen (de recogida en «Recogí», del cliente en «Entregado») o la foto ya subida
   (/api/repartidor/foto, id del media). El servidor la compara; nunca le manda los códigos al teléfono. */
export type PruebaRep = { codigo?: string; foto?: string; hora?: string }; // hora: la del teléfono cuando lo tocó (ISO); se guarda con un cobro tardío, no decide nada
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function pasoRepartidor(userId: string, numero: string, paso: PasoRep, efectivo?: number, prueba: PruebaRep = {}, yaCobro = false): Promise<ResR & { aviso?: { tpl: string; numero: string }; op?: string; ruta?: RutaToken | null }> {
  if (!NUM_REPARTO.test(numero) || !["empezar", "recogi", "llegue", "entregado"].includes(paso)) return no("Ese pedido no existe.", "That order does not exist.");
  const codigo = String(prueba.codigo ?? "").replace(/\D/g, "").slice(0, 4), foto = UUID.test(String(prueba.foto ?? "")) ? String(prueba.foto) : null;
  const maxIntentos = await valor("entrega_codigo_intentos");
  let incidente: string | null = null;
  if (paso === "recogi") { const m = await (await import("./pedido-sin-cobro")).noSaleSinCobro({ repartidor: userId, numero }); if (m) return { ok: false, msg: m }; } // 25 dic (dinero) · la tarjeta ya no se deja cobrar: no sale
  let tarde: { id: string; nuevo: boolean } | null = null; // el cobro que quedó por aclarar
  const r = await tx(async (c: PoolClient) => {
    const leer = async () => (await c.query<{ id: string; status: string; stage: string | null; pay: string; total: number; tip: number; did: string; city: string; negocio: string; pide_rec: boolean; pide_prueba: boolean; merc: boolean; detail: string | null; alcohol: boolean; senales: boolean; enc: boolean }>(
      `select o.id::text, o.status, o.stage, o.pay_mode as pay, ${totalPagaSql("o")} as total, o.tip_cents as tip, d.id::text as did, o.city_id as city, o.business_id as negocio,
              coalesce(ds.pickup_code, false) as pide_rec, (coalesce(ds.proof, false) or o.kind = 'market_order') as pide_prueba, o.kind = 'market_order' as merc, o.status_detail as detail, o.alcohol,
              ubicacion_con_senales(o.id, d.user_id) as senales, exists (select 1 from operation_encargos ee where ee.operation_id = o.id) as enc
         from operations o join delivery_drivers d on d.id = o.driver_id left join delivery_settings ds on ds.business_id = o.business_id
        where o.number = $2 and d.user_id = $1 and d.status = 'active' and ${ESTADO_SQL} for update of o`, [userId, numero])).rows[0];
    const noEsTuyo: Bi = { es: "Este pedido ya no es tuyo. Pregúntale al negocio.", en: "This order is no longer yours. Ask the business." };
    // «Entregado» que ya no se puede hacer: se guarda lo que dijo (lib/cobro-tardio.ts) o, si nunca tuvo el pedido, se dice que no es suyo.
    const guardar = async (op: string) => {
      const g = await (await import("./cobro-tardio")).guardarTarde(c, { userId, op, efectivo, hora: prueba.hora ?? null });
      if (g.ok && g.hecho) return { ok: true } as const; // es el mismo efectivo que ya quedó en el pedido
      if (g.ok) tarde = { id: g.id, nuevo: g.nuevo };
      return g.ok ? { ok: false, guardado: true, msg: g.msg } as const : { ok: false, msg: g.msg ?? noEsTuyo, ...(g.espera ? {} : { fin: true as const }) } as const;
    };
    let o = await leer();
    if (!o) {
      // Quizá lo cambiaron de repartidor mientras este paso esperaba: con el pedido bloqueado por su número se lee otra vez, en otra consulta.
      const op = await (await import("./cobro-tardio")).tomarSuyo(c, userId, numero);
      if (!op) return { ok: false, msg: noEsTuyo, fin: true } as const;
      o = await leer();
      if (!o) return paso === "entregado" ? guardar(op) : { ok: false, msg: noEsTuyo, fin: true } as const;
    }
    const ya = ((paso === "recogi" || paso === "empezar") && o.stage === "on_the_way") || (paso === "entregado" && o.status === "done");
    // El panel (u otro) ya lo cerró: si este efectivo no quedó en el pedido, no se contesta «listo» sin guardarlo.
    if (paso === "entregado" && o.status === "done" && o.pay === "entrega" && efectivo != null) {
      const dejado = (await c.query<{ n: number | null }>(`select cash_collected_cents as n from operations where id = $1::bigint`, [o.id])).rows[0];
      if (dejado?.n !== Number(efectivo)) return guardar(o.id);
    }
    if (ya) return { ok: true } as const; // sin señal: el mismo paso que llega dos veces no hace nada
    if (o.status !== "confirmed") return paso === "entregado" ? guardar(o.id) : { ok: false, msg: { es: "Este pedido ya no está activo.", en: "This order is no longer active." }, fin: true } as const;
    // P-2b · Un encargo: las mismas puertas que el panel (su día, «Listo» y cobrado), antes de escribir nada. La base las repite (0552).
    if (o.enc && paso !== "llegue") { const m = await (await import("./encargo-salida")).motivoSalida(c, o.id); if (m) return { ok: false, msg: m, encargo: true } as const; }
    // 9al-6 · El alcohol sale de la tienda solo con quien puede llevarlo HOY (su constancia RAMP vence sola a mitad de turno: lo que ya salió se termina).
    if (o.alcohol && (paso === "empezar" || paso === "recogi") && !(await c.query<{ x: boolean }>(`select repartidor_puede_alcohol($1::uuid, $2) as x`, [userId, o.negocio])).rows[0]?.x)
      return no("Este pedido lleva alcohol y tu constancia RAMP no está vigente. Pídele al negocio que lo pase a otro repartidor.", "This order has alcohol and your RAMP certificate is not current. Ask the business to give it to another driver.");
    const ev = (kind: string, note?: Bi) => c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, 'member', $3, $4::jsonb)`, [o.id, kind, userId, note ? JSON.stringify(note) : null]);
    if (paso === "empezar") {
      const dos = await c.query(`select 1 from operations o where o.id = $1::bigint and ${empezoSql("o")}`, [o.id]);
      if (!dos.rowCount) await ev("driver_started", { es: "El repartidor va por el pedido", en: "The driver is heading to pick it up" });
      return { ok: true, ruta: await empezarRuta(c, o.id, userId, "empezar") } as const;
    }
    if (paso === "recogi") {
      if (o.merc && o.detail !== "listo") return no("El mercado todavía no lo marca listo. Espera a que te lo den.", "The market has not marked it ready yet. Wait until they hand it to you.");
      // 9n · Código de recogida: el negocio te lo dice al darte el pedido (o confirma en su panel que lo recogiste).
      if (o.pide_rec) {
        const k = (await c.query<{ recogida: string; n: number; ok: boolean }>(`select recogida, recogida_intentos as n, recogido_at is not null as ok from delivery_codes where operation_id = $1::bigint for update`, [o.id])).rows[0];
        if (k && !k.ok) {
          if (k.n >= maxIntentos) return no("Muchos intentos con el código. Pídele al negocio que confirme en su panel que te lo dio.", "Too many tries with the code. Ask the business to confirm in its dashboard that it handed it to you.");
          if (!codigo || codigo !== k.recogida) {
            if (codigo) await c.query(`update delivery_codes set recogida_intentos = recogida_intentos + 1 where operation_id = $1::bigint`, [o.id]);
            return no(codigo ? "Ese no es el código de recogida. Pídeselo al negocio." : "Escribe el código de recogida que te da el negocio.", codigo ? "That is not the pickup code. Ask the business for it." : "Type the pickup code the business gives you.");
          }
          await c.query(`update delivery_codes set recogido_at = now() where operation_id = $1::bigint`, [o.id]);
        }
      }
      await c.query(`update operations set stage = 'on_the_way', status_detail = case when kind = 'market_order' then 'camino' else status_detail end, updated_at = now() where id = $1::bigint`, [o.id]);
      await ev("on_the_way", { es: "El repartidor recogió el pedido", en: "The driver picked up the order" });
      return { ok: true, aviso: { tpl: o.merc ? "merc_camino" : "ord_way", numero }, ruta: await empezarRuta(c, o.id, userId, "recogi") } as const;
    }
    if (o.stage !== "on_the_way") return no("Primero toca «Recogí, voy en camino».", "First tap “Picked up, on my way”.");
    if (paso === "llegue") {
      const dos = await c.query(`select 1 from operations o where o.id = $1::bigint and ${llegoSql("o", "$2::uuid")}`, [o.id, userId]);
      if (dos.rowCount) return { ok: true } as const;
      await ev("driver_arrived", { es: "El repartidor llegó", en: "The driver arrived" });
      return { ok: true, aviso: { tpl: o.merc ? "merc_here" : "ord_here", numero } } as const;
    }
    // 9al-6 · Con alcohol, ANTES de confirmar el efectivo y de anotar la prueba (como DoorDash: primero la identificación), en la MISMA transacción: la
    // revisión «ok» de ESTE repartidor, reciente, con su ubicación y cerca de la dirección (la base lo decide: alcohol_entrega_motivo; sin ubicación o
    // lejos, no). Nunca «dejar en la puerta». El disparador operations_alcohol_entregado lo repite.
    if (o.alcohol) { const m = await (await import("./alcohol-entrega")).motivoEntrega(c, o.id); if (m) return { ok: false, msg: m } as const; }
    // 0829 · Otra persona ya marcó este cobro: sin monto, se le dice que no cobre y puede volver a intentarlo cuando el negocio lo aclare; si dice que cobró, su cobro se guarda al lado del otro.
    if (o.pay === "entrega" && (await cobroPorAclarar(c, o.id))) return efectivo == null ? { ok: false, msg: NO_COBRES } as const : guardar(o.id);
    // Entregado: en efectivo, el repartidor dice cuánto le dieron (JW: el total, menos o más) y el servidor lo reparte con LA cuenta (repartirEfectivo).
    const dado = o.pay === "entrega" ? Number(efectivo) : null;
    const mal = dado === null ? null : efectivoMal(efectivo, o.total, money);
    if (mal) return no(mal.es, mal.en);
    const ef = dado === null ? null : repartirEfectivo(dado, o.total, o.tip);
    // 9n · Prueba de entrega (guardián entregaConPrueba): la foto que subiste de ESTE pedido, o el código que te dice el cliente. La base vuelve a
    // exigirla (trigger operations_prueba) si el negocio la pide.
    let probada = false;
    if (foto) {
      const m = await c.query(`select 1 from media where id = $1::uuid and owner_kind = 'delivery' and owner_id = $2 and uploaded_by = $3 and private and status = 'visible'
          and not exists (select 1 from operation_events e where e.operation_id = entero_o_nulo(media.owner_id) and e.kind = 'driver_nobody' and e.note->>'foto' = media.id::text)`, [foto, o.id, userId]); // A-1 · la foto de «Nadie abre» no prueba una entrega
      if (!m.rowCount) return no("No encontramos tu foto. Tómala otra vez.", "We could not find your photo. Take it again.");
      await c.query(`insert into delivery_proofs (operation_id, city_id, kind, media_id, driver_id, actor_id) values ($1::bigint, $2, 'foto', $3::uuid, $4::bigint, $5) on conflict (operation_id, kind) do nothing`, [o.id, o.city, foto, o.did, userId]);
      probada = true;
    } else if (codigo) {
      const k = (await c.query<{ cliente: string; n: number }>(`select cliente, intentos as n from delivery_codes where operation_id = $1::bigint for update`, [o.id])).rows[0];
      if (!k || k.n >= maxIntentos) return no("El código ya no sirve para este pedido. Toma la foto de la entrega.", "The code no longer works for this order. Take the delivery photo.");
      if (codigo !== k.cliente) {
        const n = (await c.query<{ n: number }>(`update delivery_codes set intentos = intentos + 1 where operation_id = $1::bigint returning intentos as n`, [o.id])).rows[0]!.n;
        if (n >= maxIntentos) {
          // Al agotarse, queda una incidencia para el equipo (Super Admin › Repartidores) y la entrega se prueba con foto.
          incidente = (await c.query<{ id: string }>(
            `insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note) values ($1::bigint, $2, $3::bigint, $4, $5, 'codigo', $6::jsonb)
             on conflict (operation_id, kind) where operation_id is not null and status = 'open' do nothing returning id::text`,
            [o.id, userId, o.did, o.negocio, o.city, JSON.stringify({ es: `El código del cliente falló ${n} veces en el pedido #${numero}.`, en: `The customer code failed ${n} times on order #${numero}.` })])).rows[0]?.id ?? null;
          return { ok: false, msg: { es: "El código no coincide y ya no sirve. Toma la foto de la entrega.", en: "The code does not match and no longer works. Take the delivery photo." } } as const;
        }
        return { ok: false, msg: { es: `Ese no es el código del cliente. Te quedan ${maxIntentos - n} intentos.`, en: `That is not the customer's code. ${maxIntentos - n} tries left.` } } as const;
      }
      await c.query(`insert into delivery_proofs (operation_id, city_id, kind, driver_id, actor_id) values ($1::bigint, $2, 'codigo', $3::bigint, $4) on conflict (operation_id, kind) do nothing`, [o.id, o.city, o.did, userId]);
      probada = true;
    }
    // Seguridad · S-10 · Con señales de ubicación de esta entrega (lib/ubicacion-senales.ts), la prueba es obligatoria aunque el negocio no la pida; la base
    // lo vuelve a exigir (operations_prueba, 0463).
    if (o.senales && !probada) return no("Para cerrar esta entrega, toma la foto de la entrega o escribe el código que te dice el cliente.", "To close this delivery, take the delivery photo or type the code the customer gives you.");
    if (o.enc && !probada) return { ok: false, msg: { es: "Este pedido se entrega en la mano: escribe el código que te dice el cliente o toma la foto de la entrega.", en: "This order is handed over in person: type the code the customer gives you or take the delivery photo." } } as const;
    if (o.pide_prueba && !probada) return no("El negocio pide prueba: toma la foto de la entrega o escribe el código que te dice el cliente.", "The business asks for proof: take the delivery photo or type the code the customer gives you.");
    await cerrarEntrega(c, o, dado, ef, (nota) => ev("delivered", nota));
    return { ok: true, op: o.id, merc: o.merc, ...(ef?.falta ? { falto: { negocio: o.negocio, falta: ef.falta } } : {}) } as const;
  });
  if (tarde) await (await import("./cobro-tardio")).avisarTarde((tarde as { id: string }).id, (tarde as { nuevo: boolean }).nuevo);
  // P-2b · Un encargo que no pasó por el cobro pendiente: se intenta cobrar una vez y se prueba de nuevo (lo demás no hace ninguna consulta de más).
  if (!r.ok && "encargo" in r && !yaCobro && (paso === "recogi" || paso === "entregado")) {
    await (await import("./encargo-salida")).cobrarAntesDeSalir({ repartidor: userId }, numero);
    return pasoRepartidor(userId, numero, paso, efectivo, prueba, true);
  }
  if (incidente) await (await import("./repartidor-admin")).incidenciaACola(incidente).catch(() => undefined);
  // 9n · El envío del mercado se cobra AQUÍ: lo real (nunca más de lo retenido) y se libera el resto. Idempotente (solo los cobros retenidos): si el
  // cliente ya tocó «Está bien, cobrar», no cobra otra vez. Si la pasarela falla, repararMercado lo reintenta.
  const merc = r.ok && "merc" in r && r.merc === true;
  if (merc && "op" in r && r.op) await (await import("./mercado")).liquidarMercado(r.op as string).catch(() => undefined);
  else if (r.ok && "op" in r && r.op) await cobrarOperacion(r.op as string).catch(() => undefined); // comida con tarjeta: ya se cobró al aceptar; esto solo repara
  if (r.ok && "op" in r && r.op) await avisarCierre(r.op as string, numero, merc, "falto" in r ? r.falto as Falto : null);
  return r;
}
/* El cierre de una entrega, uno solo: lo usan el paso «Entregado» y la decisión de un cobro que subió tarde (lib/cobro-tardio.ts). Con el pedido bloqueado y todo ya comprobado
   por quien llama. `dado`: lo que el cliente dio en efectivo (null: ya estaba pagado). Guarda lo que dieron, no el total. */
type Falto = { negocio: string; falta: number };
async function cerrarEntrega(c: Pick<PoolClient, "query">, o: { id: string }, dado: number | null, ef: ReturnType<typeof repartirEfectivo> | null, ev: (nota: Bi) => Promise<unknown>): Promise<void> {
  await c.query(`update operations set status = 'done', stage = 'delivered', status_detail = case when kind = 'market_order' then 'done' else status_detail end, done_at = now(), cash_collected_cents = case when pay_mode = 'entrega' then $2::int end,
                          cash_collected_at = case when pay_mode = 'entrega' then now() end, updated_at = now() where id = $1::bigint`, [o.id, dado]);
  await ev(notaCierre(dado, ef));
}
const notaCierre = (dado: number | null, ef: ReturnType<typeof repartirEfectivo> | null): Bi => (ef ? { es: `Entregado · cobró ${money(dado!)} en efectivo · al negocio ${money(ef.negocio)}${ef.falta ? ` (faltaron ${money(ef.falta)})` : ""} · propina ${money(ef.propina)}`,
  en: `Delivered · collected ${money(dado!)} cash · to the business ${money(ef.negocio)}${ef.falta ? ` (${money(ef.falta)} short)` : ""} · tip ${money(ef.propina)}` } : { es: "Entregado por el repartidor", en: "Delivered by the driver" });
/* Lo que sigue al cierre, después de guardar: el recibo, lo que le faltó al negocio y «tu pedido llegó» (una vez por pedido). */
async function avisarCierre(op: string, numero: string, merc: boolean, falto: Falto | null): Promise<void> {
  if (!merc) await (await import("./correo/recibos")).reciboPedido(op); // 2q: recibo por correo
  // JW · Al negocio le faltó efectivo: se entera en el momento y de qué pedido, no solo en la suma del corte.
  if (falto) { const f = falto;
    await (await import("./avisos")).avisarNegocio(f.negocio, "biz_dlv_falta", { num: numero, monto: soloCobros(money(f.falta), { es: "billetes", en: "some cash" }) }, { href: `/panel/${f.negocio}/hoy?det=ped:${numero}`, ref: ["order", numero] }).catch(() => undefined); }
  await (await import("./avisos")).avisarEntregado(op); // 9l: «Tu pedido llegó»
}
export { avisarCierre, cerrarEntrega };

/* 9al-6 · El pedido del mercado con alcohol que VOLVIÓ a la tienda sin ID (lib/alcohol-entrega.ts › devueltoSinId, la otra salida del «Entregado» del
   repartidor): como al entregar, se cobra lo real y se libera el resto (idempotente); el alcohol vuelve después por devolución. Solo ese caso: un pedido
   del mercado con alcohol, cerrado (done) como devuelto; cualquier otro no se liquida por aquí (mercadoConRepartidor manda en lo demás). */
export async function liquidarVueltaMercado(opId: string): Promise<boolean> {
  const o = (await db().query<{ ok: boolean }>(
    `select (kind = 'market_order' and alcohol and status = 'done' and status_detail = 'devuelto') as ok from operations where id = $1::bigint`, [opId])).rows[0];
  if (!o?.ok) return false;
  await (await import("./mercado")).liquidarMercado(opId);
  return true;
}

/* Problemas (hoja): queda en el pedido y le llega al negocio. */
export const PROBLEMAS: Record<string, Bi> = {
  noresponde: { es: "El cliente no responde", en: "Customer not answering" }, direccion: { es: "La dirección está mal", en: "Wrong address" },
  demora: { es: "El negocio se está tardando", en: "The business is running late" }, incompleto: { es: "El pedido está incompleto", en: "Order is incomplete" },
  accidente: { es: "Tuve un accidente o un problema con el vehículo", en: "Accident or vehicle problem" }, otro: { es: "Otro problema", en: "Something else" },
};
/* 9al-6 · «No se puede entregar» de un pedido con alcohol: los 7 resultados de la revisión de la identificación que no entregan (lib/alcohol-id.ts). Elegir
   uno exige que la revisión que ESTE repartidor registró diga lo mismo; queda en el pedido, el negocio recibe biz_alc_vuelve y el repartidor vuelve a la
   tienda con el pedido (lib/alcohol-entrega.ts › volverConAlcohol). */
export const PROBLEMAS_ALCOHOL: Record<Exclude<ResultadoId, "ok">, Bi> = {
  sin_id: { es: "No tiene identificación", en: "No ID" }, menor: { es: "Tiene menos de 21 años", en: "Under 21" },
  id_vencida: { es: "La identificación está vencida", en: "The ID is expired" }, no_coincide: { es: "La persona o el nombre no coinciden", en: "The person or name does not match" },
  tomado: { es: "Se ve bajo los efectos del alcohol", en: "Appears intoxicated" }, se_nego: { es: "No quiso mostrar la identificación", en: "Would not show ID" },
  no_esta: { es: "No estaba la persona del pedido", en: "The person who ordered was not there" },
};
export async function problemaRepartidor(userId: string, numero: string, motivo: string, nota: string): Promise<ResR & { aviso?: { negocio: string; vars: import("./aviso-dinero").VarsNegocio }; tpl?: string }> {
  if (NUM_REPARTO.test(numero) && Object.hasOwn(PROBLEMAS_ALCOHOL, motivo)) {
    const v = await (await import("./alcohol-entrega")).volverConAlcohol(userId, numero, motivo as ResultadoId);
    return v.ok ? { ok: true, ...(v.aviso ? { aviso: v.aviso, tpl: "biz_alc_vuelve" } : {}) } : v;
  }
  if (!NUM_REPARTO.test(numero) || !PROBLEMAS[motivo]) return no("Elige qué pasó.", "Choose what happened.");
  const o = (await db().query<{ id: string; negocio: string; rep: string }>(
    `select o.id::text, o.business_id as negocio, d.display_name as rep from operations o join delivery_drivers d on d.id = o.driver_id
      where o.number = $2 and d.user_id = $1 and d.status = 'active' and o.status = 'confirmed' and ${ESTADO_SQL}`, [userId, numero])).rows[0];
  if (!o) return no("Este pedido ya no es tuyo.", "This order is no longer yours.");
  const n = String(nota ?? "").trim().slice(0, 200), m = PROBLEMAS[motivo]!;
  await db().query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'driver_issue', 'member', $2, $3::jsonb)`,
    [o.id, userId, JSON.stringify({ es: `Problema: ${m.es}${n ? ` · “${n}”` : ""}`, en: `Problem: ${m.en}${n ? ` · “${n}”` : ""}` })]);
  // 9n · Un accidente le llega también al equipo de To'Latino (Super Admin › Repartidores › Incidencias, cola «entrega»).
  if (motivo === "accidente") {
    const inc = (await db().query<{ id: string }>(
      `insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
       select o.id, $2, o.driver_id, o.business_id, o.city_id, 'accidente', $3::jsonb from operations o where o.id = $1::bigint
       on conflict (operation_id, kind) where operation_id is not null and status = 'open' do nothing returning id::text`,
      [o.id, userId, JSON.stringify({ es: `Accidente o problema con el vehículo en el pedido #${numero}${n ? `: “${n}”` : ""}.`, en: `Accident or vehicle problem on order #${numero}${n ? `: “${n}”` : ""}.` })])).rows[0];
    if (inc) await (await import("./repartidor-admin")).incidenciaACola(inc.id, true).catch(() => undefined);
  }

  return { ok: true, aviso: { negocio: o.negocio, vars: { repartidor: o.rep, num: numero, motivo: { es: m.es.toLowerCase(), en: m.en.toLowerCase() } } } };
}

/* Ganancias (repartidor del negocio: solo registro): entregas, propinas y efectivo por día, 14 días. */
export async function misGanancias(userId: string) {
  return (await db().query<{ dia: string; entregas: number; propinas: number; efectivo: number }>(
    `select to_char((coalesce(o.done_at, o.cancelled_at) at time zone c.timezone)::date, 'YYYY-MM-DD') as dia, (count(*) filter (where o.status = 'done'))::int as entregas, coalesce(sum(${propinaRealSql()}), 0)::int as propinas, coalesce(sum(${efectivoNegocioSql()}), 0)::int as efectivo
       from operations o join delivery_drivers d on d.id = o.driver_id join cities c on c.id = o.city_id
      where d.user_id = $1 and o.kind in ${KIND_REPARTO} and (o.status = 'done' and o.done_at > now() - interval '14 days' or ${propinaSinEntregar} and o.cancelled_at > now() - interval '14 days')
      group by 1 order by 1 desc`, [userId])).rows;
}

/* Salir de un equipo (perfil del repartidor). Solo una fila de fijo: dejar de ser independiente es del perfil (driver_profiles), no de aquí. */
export async function salirEquipo(userId: string, id: string): Promise<ResR> {
  if (!/^\d{1,18}$/.test(String(id))) return no("Ya no estás en ese equipo.", "You are no longer on that team.");   // 9w-7b (M8)
  const act = (await db().query<{ n: number }>(`select count(*)::int as n from operations o join delivery_drivers d on d.id = o.driver_id where d.id = $1::bigint and d.user_id = $2 and o.status = 'confirmed'`, [id, userId])).rows[0]!.n;
  if (act) return no("Tienes entregas activas. Termínalas o pídele al negocio que las pase a otro.", "You have active deliveries. Finish them or ask the business to reassign them.");
  const r = await db().query(`update delivery_drivers set status = 'removed', removed_at = now(), removed_reason = 'salió', online = false where id = $1::bigint and user_id = $2 and status = 'active' and kind = 'fixed'`, [id, userId]);
  if (r.rowCount) await cerrarPasesDe(db(), id);
  return r.rowCount ? { ok: true } : no("Ya no estás en ese equipo.", "You are no longer on that team.");
}
