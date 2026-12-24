import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { NOMBRE, RUTA, VIVA } from "./negocio-se-fue";
import type { Bi } from "./partes-vivas";

/* 23 dic (decisión DE, «lo vivo», subida 2) · Lo que nadie llegó a aceptar cuando una de las partes ya no sigue: el negocio (negocio_se_fue) o la persona (persona_recibe, su
   borrado pedido). Se cancela, su retención se suelta o lo cobrado vuelve, y la otra parte recibe un aviso que no dice por qué. Lo aceptado no se toca: se cumple.
   - «No aceptado»: pendiente o con un cambio propuesto, y confirmed_at vacío. Un cambio sobre algo ya aceptado no entra.
   - Cada una en su transacción: el candado de su motor, el cobro (por id), la operación y, ya bloqueada, se vuelve a mirar. Si aceptarla llegó antes, no se toca; si el negocio
     volvió o la persona se arrepintió, tampoco. Lo cancelado no revive.
   - Repetirlo no cambia nada: la cancelación es una (el estado en el where), la devolución va con la llave de su cobro y se anota en la misma transacción, y el aviso con la suya.
     Si el proceso se corta después, la retención la suelta el barrido de cobros, la devolución la manda el suyo y el aviso lo repite este.
   - Rige siempre, con el interruptor de la base apagado o encendido (lib/partes-vivas.ts).
   La llaman el barrido, suspender o cerrar un negocio y pedir el borrado (la persona o el equipo). Guardián parteQueSeVa; pruebas/e2e/vivo-cierre.cjs. */

type Op = { id: string; numero: string; kind: string; biz: string; uid: string; st: string; det: Record<string, unknown>; ymd: string | null };
type Motor = { candado?: (c: PoolClient, o: Op) => Promise<unknown>; suelta?: (c: PoolClient, o: Op) => Promise<unknown>; despues?: (o: Op) => Promise<unknown> };
const citas = (c: PoolClient, o: Op) => c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [o.biz]);
/* Cada tipo de operación y lo que ocupaba. null: nace confirmada (o la vence su propio pago, los boletos) y nunca espera a que la acepten. */
export const CIERRE: Record<string, Motor | null> = {
  order: { suelta: async (c, o) => (await import("./pedidos")).devolver(c, o.id) },
  market_order: { suelta: async (c, o) => (await import("./mercado")).devolverInventarioMercado(c, o.id) },
  hold: { suelta: async (c, o) => (await import("./apartados")).soltarSinAceptar(c, o.id) },
  appointment: { candado: citas, despues: async (o) => (await import("./citas-flujo")).horaLibre(o.numero) },
  table: {},
  night: { candado: (c, o) => c.query(`select pg_advisory_xact_lock(hashtext('noche:' || $1 || ':' || o.night_date::text || ':' || coalesce(o.details->>'item', ''))) from operations o where o.id = $2::bigint`, [o.biz, o.id]),
    suelta: async (c, o) => (await import("./noche-reservas")).soltarCodigo(c, o.id) },
  party: { candado: (c, o) => c.query(`select pg_advisory_xact_lock(hashtext('fiesta:' || $1 || ':' || coalesce($2::text, '')))`, [o.biz, o.ymd]),
    suelta: (c, o) => c.query(`update party_days set removed_at = now() where operation_id = $1::bigint and removed_at is null`, [o.id]),
    despues: async (o) => (await import("./fiestas")).recalcularFiltrosFiesta(db(), o.biz) },
  private_event: {},
  trip: { suelta: async (c, o) => (await import("./viajes")).soltarAsientos(c, o.id) },
  enrollment: { candado: (c, o) => c.query(`select pg_advisory_xact_lock(hashtext('insc:' || $1))`, [o.biz]), suelta: async (c, o) => (await import("./inscripciones")).soltarCupoVivo(c, { status: o.st, det: o.det }) },
  visit: { candado: (c, o) => c.query(`select pg_advisory_xact_lock(hashtext('ver:' || $1))`, [String((o.st === "change_proposed" ? o.det.alt_group_id : o.det.group_id) ?? o.biz)]),
    suelta: async (c, o) => (await import("./visitas-inm")).soltarHora(c, { status: o.st, det: o.det }) },
  quote: {},
  rental: null, tickets: null, plan: null, shipment: null, mandao: null,
};
const KINDS = Object.keys(CIERRE).filter((k) => CIERRE[k]);
const SIN_ACEPTAR = `o.status in ('pending', 'change_proposed') and o.confirmed_at is null`;
const RAZON = "ya_no_disponible";
const NEUTRO = `(b.category_id = 'NEG-SALUD' or coalesce(o.details->>'rubro' = 'salud', false) or coalesce(o.details->>'neutro' = 'true', false))`;

/* Los negocios que se fueron y las personas que piden borrarse: pocos. De ahí a lo suyo sin aceptar, por su índice. */
const BUSCAR = `with ido as materialized (select b.id from cities c join businesses b on b.city_id = c.id and b.status in ('suspended', 'closed')
       union select m.business_id from users u join business_members m on m.user_id = u.id and m.kind = 'owner' where u.delete_at is not null and u.purged_at is null and u.status <> 'merged'),
     fuera as materialized (select i.id from ido i where ($1::text is null or i.id = $1) and $2::uuid is null and negocio_se_fue(i.id)),
     borra as materialized (select u.id from users u where u.delete_at is not null and u.purged_at is null and u.status <> 'merged' and $1::text is null and ($2::uuid is null or u.id = $2)),
     x as (select o.id, o.number, o.kind, o.sent_at from fuera f join operations o on o.business_id = f.id where ${SIN_ACEPTAR}
       union select o.id, o.number, o.kind, o.sent_at from borra p join operations o on o.user_id = p.id where ${SIN_ACEPTAR})
  select x.id::text, x.number as numero from x where x.kind = any($3::text[]) and not (x.id = any($4::bigint[])) order by x.sent_at, x.id limit 50`;

export async function cerrarLoNoAceptado(f: { negocio?: string; persona?: string } = {}): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("partesCierre");
  let n = 0;
  // Un dueño que se borra: lo de su negocio también, si nadie más queda. Desde su propia cuenta va en la misma llamada.
  if (f.persona) for (const m of (await db().query<{ b: string }>(`select business_id as b from business_members where user_id = $1::uuid and kind = 'owner'`, [f.persona])).rows) n += (await B.uno(m.b, () => cerrarLoNoAceptado({ negocio: m.b }))) ?? 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string; numero: string }>(BUSCAR, [f.negocio ?? null, f.persona ?? null, KINDS, vistos])).rows, (x) => x.numero,
    async (x) => { if (await cerrarUna(x.id)) n++; }, { clave: (x) => x.id, tandas: f.negocio || f.persona ? 2 : 20 });
  if (f.persona) await B.uno("mandaos", async () => (await import("./mandao-barrido")).cancelarDeCuentasEnBorrado(f.persona!)); // los demás, el barrido del Mandao
  if (!f.negocio) await B.uno("solicitudes", () => cerrarSolicitudes(f.persona ?? null));
  if (!f.negocio) await B.uno("planes", async () => (await import("./planes")).pararPlanesDe(f.persona ?? null));
  B.fin();
  return n;
}

/* Una operación. true = la canceló esta llamada. */
export async function cerrarUna(id: string): Promise<boolean> {
  const hecho = await tx(async (c) => {
    const o0 = await leer(c, id);
    const M = o0 && CIERRE[o0.kind];
    if (!o0 || !M) return null;
    await M.candado?.(c, o0);
    await ponerAcceso(c, { sistema: "cobros" });
    const P = (await c.query<{ id: string }>(`select id::text from payments where operation_id = $1::bigint order by payments.id for update`, [id])).rows;
    await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
    // Con todo tomado, se mira otra vez: el estado y si de verdad falta una de las partes.
    const o = (await c.query<{ ok: boolean }>(`select ${SIN_ACEPTAR} and (negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) as ok from operations o where o.id = $1::bigint`, [id])).rows[0]?.ok ? await leer(c, id) : null;
    if (!o) return null;
    await M.suelta?.(c, o);
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'system', cancelled_at = now(), cancel_reason = $2, respond_by = null, updated_at = now() where id = $1::bigint and status = $3`, [id, RAZON, o.st]);
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [id]);
    await c.query(`update written_totals set status = 'expired' where operation_id = $1::bigint and status = 'sent'`, [id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [id, JSON.stringify({ es: "No llegó a confirmarse y se canceló sola", en: "It was not confirmed and was cancelled automatically" })]);
    // Lo que ya estuviera cobrado vuelve entero: anotado aquí, con el cobro tomado. Si algo de ese cobro ya va en camino, no se anota otra.
    const D: string[] = [], cob = await import("./cobros");
    for (const p of P) {
      const q = (await c.query<{ falta: number }>(`select p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0)::int as falta
          from payments p where p.id = $1::bigint and p.status in ('captured', 'partially_refunded') and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))`, [p.id])).rows[0];
      if (!q || q.falta <= 0) continue;
      const a = await cob.anotarDevolucionPago(c, { paymentId: p.id, centavos: q.falta, por: "policy", actorId: null, motivo: "No llegó a confirmarse", idem: llave(p.id), nadieMira: true });
      if (!a.ok) throw new Error(`la devolución de ${o.numero} no se pudo anotar: ${a.msg.es}`); // nada queda a medias: se repite en la siguiente vuelta
      D.push(a.id);
    }
    return { o, D };
  });
  if (!hecho) return false;
  const cob = await import("./cobros"), { o, D } = hecho;
  for (const d of D) await cob.ejecutarDevolucionPago(d, { nadieMira: true }).catch((e) => console.error(`[cierre] ${o.numero}: la devolución la retoma el barrido`, e));
  const s = await cob.soltarRetencion(id, { es: "No llegó a confirmarse", en: "It was not confirmed" }).catch((e) => { console.error(`[cierre] ${o.numero}: la retención la suelta el barrido`, e); return null; });
  if (s?.e === "retenida") console.warn(`[cierre] ${o.numero}: la pasarela todavía no soltó la retención; el barrido la repite y el aviso dice que está en camino`);
  await avisarCierre(id);
  await CIERRE[o.kind]?.despues?.(o)?.catch?.((e: unknown) => console.error(`[cierre] ${o.numero}: después de cancelar`, e));
  return true;
}
const llave = (pid: string) => `cierre-${pid}`;
const leer = async (c: PoolClient, id: string) => (await c.query<Op>(
  `select o.id::text, o.number as numero, o.kind, o.business_id as biz, o.user_id::text as uid, o.status as st, coalesce(o.details, '{}'::jsonb) as det, (o.scheduled_at at time zone ci.timezone)::date::text as ymd
     from operations o left join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [id])).rows[0] ?? null;

/* Lo que de verdad pasó con el dinero, leído de la base (así el aviso que se repite dice lo mismo): lo soltado, lo que sigue retenido, lo devuelto o en camino. */
async function dineroDe(id: string): Promise<Bi> {
  const DC = await import("./devolucion-cancelar"), cob = await import("./cobros"), { qAcceso } = await import("./acceso-db");
  const L: Array<import("./devolucion-cancelar").DevCancelar> = [];
  for (const p of (await qAcceso<{ id: string; st: string; monto: number }>({ sistema: "cobros" }, `select id::text, status as st, amount_cents as monto from payments where operation_id = $1::bigint and amount_cents > 0 order by payments.id`, [id])).rows)
    if (p.st === "released") L.push({ e: "liberada", monto: p.monto });
    else if (p.st === "held") L.push({ e: "retenida", monto: p.monto });
    else if (["captured", "partially_refunded", "refunded"].includes(p.st)) L.push((await cob.devDeLaLlave(p.id, llave(p.id))) ?? { e: p.st === "refunded" ? "hecha" : "cobrada", monto: p.st === "refunded" ? 0 : p.monto });
  return DC.dineroAlCancelarVarios(L);
}
/* A quien sigue: al cliente si el negocio se fue (con su dinero), al negocio si se fue la persona. Nunca por qué. Uno por operación y destinatario. */
async function avisarCierre(id: string): Promise<void> {
  const x = (await db().query<{ numero: string; kind: string; biz: string; uid: string; negocio: string; neutro: boolean; ido: boolean; borra: boolean }>(
    `select o.number as numero, o.kind, o.business_id as biz, o.user_id::text as uid, b.name as negocio, ${NEUTRO} as neutro, negocio_se_fue(o.business_id) as ido, not persona_recibe(o.user_id) as borra
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.cancel_reason = $2`, [id, RAZON])).rows[0];
  if (!x) return;
  const A = await import("./avisos"), cosa = NOMBRE[x.kind] ?? { es: "Solicitud", en: "Request" }, unaVez = `cierre:${id}`;
  if (x.ido || !x.borra) await A.avisar(x.uid, x.neutro ? "sal_cierre" : "cierre_cliente", x.neutro ? {} : { negocio: x.negocio, cosa, numero: x.numero, dinero: await dineroDe(id) }, { href: `${RUTA[x.kind] ?? "/cuenta"}/${x.numero}`, ref: [x.kind, x.numero], unaVez });
  if (!x.ido) await A.avisarNegocio(x.biz, x.neutro ? "biz_sal_cierre" : "biz_cierre", x.neutro ? {} : { cosa, numero: x.numero }, { href: `/panel/${x.biz}/hoy`, ref: [x.kind, x.numero], unaVez });
}

/* Las solicitudes de precio de la persona: sin dinero. Se cancelan como si ella las cancelara; quien iba a contestar deja de verlas. */
async function cerrarSolicitudes(persona: string | null): Promise<void> {
  await tx(async (c) => {
    const L = (await c.query<{ id: string }>(`update service_requests r set status = 'cancelled', updated_at = now() from users u where u.id = r.user_id and u.delete_at is not null and u.purged_at is null
        and ($1::uuid is null or u.id = $1) and r.status in ('sent', 'answered') returning r.id::text`, [persona])).rows;
    if (L.length) await c.query(`update request_targets set status = 'cancelled' where request_id = any($1::bigint[]) and status in ('sent', 'rng', 'see', 'ten', 'con')`, [L.map((x) => x.id)]);
  });
}

/* El barrido: lo que falte por cerrar y, de lo cerrado en el último día, el aviso que no llegó a salir (su llave: nunca dos), si la otra parte sigue sin estar. */
export async function barrerCierres(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("partesCierre");
  await B.uno("cerrar", () => cerrarLoNoAceptado());
  await B.cada((await db().query<{ id: string }>(`select o.id::text from operations o where o.kind = any($2::text[]) and o.cancel_reason in ('ya_no_disponible', 'plan_no_dada') and o.cancel_reason = $1 and o.cancelled_at > now() - interval '1 day' and o.cancelled_at < now() - interval '1 minute'
      and not exists (select 1 from notifications a where a.tpl in ('cierre_cliente', 'sal_cierre', 'biz_cierre', 'biz_sal_cierre') and a.ref_kind = o.kind and a.ref_id = o.number and a.created_at >= o.cancelled_at) and (negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) order by o.cancelled_at, o.id limit 200`, [RAZON, KINDS])).rows, (x) => x.id, (x) => avisarCierre(x.id));
  B.fin();
}

/* 24 dic (subida 2, pantallas) · Qué va a pasar si ese negocio se suspende o esa persona se borra, ANTES de confirmarlo (Super Admin). Solo lee, con las mismas reglas que después
   lo cierran (SIN_ACEPTAR, CIERRE, VIVA y lo que está en disputa no se devuelve); son totales, en una sola consulta. Entra también el negocio que se queda sin dueño con ese borrado.
   - El Mandao programado de quien se borra se cancela y suelta lo retenido (mandao-cliente › cancelarSiBorra); la renta que nadie recogió la cancela solo el negocio que se va, y no
     si su cobro va en camino (rentas › noRecogida): la de quien se borra sigue apartada. Aunque estén confirmados, cuentan donde les toca.
   - El dinero de los tramos (Mandao y envíos) vive en leg_charges, no en payments: se suma aquí también. */
export type Previo = { cancela: number; suelta: number; vuelve: number; sigue: number; sigueCobrado: number; sigueRetenido: number; disputas: number; planes: number; solicitudes: number; negocios: number };
export async function previoDeIrse(equipo: string, f: { negocio: string } | { persona: string }): Promise<Previo> {
  const { qAcceso } = await import("./acceso-db"), persona = "persona" in f ? f.persona : null;
  const suyos = persona ? (await db().query<{ b: string }>(
    `select m.business_id as b from business_members m join businesses b on b.id = m.business_id and b.status <> 'merged' where m.user_id = $1::uuid and m.kind = 'owner' and m.status = 'active'
        and not exists (select 1 from business_members z where z.business_id = m.business_id and z.kind = 'owner' and z.status = 'active' and z.user_id is not null and z.user_id <> m.user_id and persona_recibe(z.user_id))`, [persona])).rows.map((x) => x.b) : [(f as { negocio: string }).negocio];
  const r = (await qAcceso<Omit<Previo, "negocios">>({ equipo },
    `with x as materialized (select o.id from operations o where o.business_id = any($1::text[]) and o.status in ('pending', 'change_proposed', 'confirmed')
         union select o.id from operations o where o.user_id = $2::uuid and o.status in ('pending', 'change_proposed', 'confirmed')),
       c as materialized (select o.id, coalesce(o.kind = any($3::text[]) and ${SIN_ACEPTAR}, false)
             or (o.business_id = any($1::text[]) and exists (select 1 from rentals r where r.operation_id = o.id and r.status = 'held'
                   and not exists (select 1 from offsession_charges q where q.kind = 'renta' and q.ref_id = r.id::text and q.status = 'pending')))
             or (o.user_id = $2::uuid and o.kind = 'mandao' and o.status = 'confirmed' and exists (select 1 from delivery_legs l where l.operation_id = o.id and l.seq = 1 and l.status = 'scheduled')
                 and not exists (select 1 from delivery_legs l where l.operation_id = o.id and l.status not in ('scheduled', 'waiting_counterpart', 'cancelled'))) as cae,
             (${VIVA} and o.kind <> 'plan') or (o.kind in ('shipment', 'mandao') and o.status = 'confirmed') or exists (select 1 from rentals r where r.operation_id = o.id and r.status = 'held') as vive from x join operations o on o.id = x.id),
       p as materialized (select c.cae, c.vive, p.status = 'held' as retenido, p.amount_cents as monto,
             case when p.status in ('captured', 'partially_refunded') then greatest(0, p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0)) else 0 end::int as queda,
             exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) as disputa, false as tramo from c join payments p on p.operation_id = c.id
         union all select c.cae, c.vive, k.status = 'held', k.amount_cents,
             case when k.status in ('captured', 'partially_refunded') then greatest(0, k.amount_cents - k.refunded_cents - coalesce((select sum(r.amount_cents) from leg_charge_refunds r where r.charge_id = k.id and r.status = 'pending'), 0)) else 0 end::int,
             false, true from c join delivery_legs l on l.operation_id = c.id join leg_charges k on k.leg_id = l.id)
     select (select count(*)::int from c where cae) as cancela, (select count(*)::int from c where vive and not cae) as sigue,
            coalesce((select sum(monto) from p where cae and retenido), 0)::int as suelta, coalesce((select sum(queda) from p where cae and not disputa and not tramo), 0)::int as vuelve,
            coalesce((select sum(queda) from p where vive and not cae), 0)::int as "sigueCobrado", coalesce((select sum(monto) from p where vive and not cae and retenido), 0)::int as "sigueRetenido",
            (select count(*)::int from disputes d join payments p on p.id = d.payment_id where d.status in ('needs_response', 'under_review') and (p.business_id = any($1::text[]) or p.user_id = $2::uuid)) as disputas,
            (select count(*)::int from plan_subscriptions s where s.status = 'active' and (s.business_id = any($1::text[]) or s.user_id = $2::uuid)) as planes,
            (select count(*)::int from service_requests r where r.user_id = $2::uuid and r.status in ('sent', 'answered')) as solicitudes`, [suyos, persona, KINDS])).rows[0]!;
  return { ...r, negocios: persona ? suyos.length : 0 };
}
