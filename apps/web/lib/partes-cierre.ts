import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { avisarSuDinero, dicho, dineroCliente, saldar, seDebe } from "./devolucion-sola";
import { NOMBRE, RUTA } from "./negocio-se-fue";

/* 23 dic (decisión DE, «lo vivo», subida 2) · Lo que nadie llegó a aceptar cuando una de las partes ya no sigue: el negocio (negocio_se_fue) o la persona (persona_recibe, su
   borrado pedido). Se cancela, su retención se suelta o lo cobrado vuelve, y la otra parte recibe un aviso que no dice por qué. Lo aceptado no se toca: se cumple.
   - «No aceptado»: pendiente o con un cambio propuesto, y confirmed_at vacío. Un cambio sobre algo ya aceptado no entra.
   - Cada una en su transacción: el candado de su motor, el cobro (por id), la operación y, ya bloqueada, se vuelve a mirar. Si aceptarla llegó antes, no se toca; si el negocio
     volvió o la persona se arrepintió, tampoco. Lo cancelado no revive.
   - Repetirlo no cambia nada: la cancelación es una (el estado en el where), lo que se debe devolver se escribe en la misma transacción (lib/devolucion-sola.ts), y el aviso lleva su llave.
     Si el proceso se corta después, el dinero lo termina el barrido de las deudas y el aviso lo repite este.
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
    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [id]);
    await c.query(`select 1 from operations where id = $1::bigint for update`, [id]);
    // Con todo tomado, se mira otra vez: el estado y si de verdad falta una de las partes.
    const o = (await c.query<{ ok: boolean }>(`select ${SIN_ACEPTAR} and (negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)) as ok from operations o where o.id = $1::bigint`, [id])).rows[0]?.ok ? await leer(c, id) : null;
    if (!o) return null;
    await M.suelta?.(c, o);
    await c.query(`update operations set status = 'cancelled', status_detail = null, cancelled_by = 'system', cancelled_at = now(), cancel_reason = $2, respond_by = null, updated_at = now() where id = $1::bigint and status = $3`, [id, RAZON, o.st]);
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [id]);
    await c.query(`update written_totals set status = 'expired' where operation_id = $1::bigint and status = 'sent'`, [id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'cancelled', 'system', $2::jsonb)`, [id, JSON.stringify({ es: "No llegó a confirmarse y se canceló sola", en: "It was not confirmed and was cancelled automatically" })]);
    // Todo lo pagado o retenido vuelve: se escribe aquí, con el cobro tomado. saldar lo mueve después de guardar, también si Stripe ya había cobrado lo que creíamos retenido.
    await seDebe(c, { opId: id, idem: llave(id), motivo: { es: "No llegó a confirmarse", en: "It was not confirmed" }, por: "policy", actorId: null });
    return o;
  });
  if (!hecho) return false;
  const o = hecho;
  await saldar(llave(id)).catch((e) => console.error(`[cierre] ${o.numero}: su dinero lo sigue el barrido`, String((e as Error)?.message ?? e).slice(0, 200)));
  await avisarCierre(id);
  await CIERRE[o.kind]?.despues?.(o)?.catch?.((e: unknown) => console.error(`[cierre] ${o.numero}: después de cancelar`, e));
  return true;
}
const llave = (op: string) => `cierre-op-${op}`; // la de su deuda (lib/devolucion-sola.ts): una por operación, y cada cobro con la suya
const leer = async (c: PoolClient, id: string) => (await c.query<Op>(
  `select o.id::text, o.number as numero, o.kind, o.business_id as biz, o.user_id::text as uid, o.status as st, coalesce(o.details, '{}'::jsonb) as det, (o.scheduled_at at time zone ci.timezone)::date::text as ymd
     from operations o left join cities ci on ci.id = o.city_id where o.id = $1::bigint`, [id])).rows[0] ?? null;

/* A quien sigue: al cliente si el negocio se fue (con su dinero), al negocio si se fue la persona. Nunca por qué. Uno por operación y destinatario. */
async function avisarCierre(id: string): Promise<void> {
  const x = (await db().query<{ numero: string; kind: string; biz: string; uid: string; negocio: string; neutro: boolean; ido: boolean; borra: boolean }>(
    `select o.number as numero, o.kind, o.business_id as biz, o.user_id::text as uid, b.name as negocio, ${NEUTRO} as neutro, negocio_se_fue(o.business_id) as ido, not persona_recibe(o.user_id) as borra
       from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.cancel_reason = $2`, [id, RAZON])).rows[0];
  if (!x) return;
  const A = await import("./avisos"), cosa = NOMBRE[x.kind] ?? { es: "Solicitud", en: "Request" }, unaVez = `cierre:${id}`;
  const uno = !(x.ido || !x.borra) || await A.avisar(x.uid, x.neutro ? "sal_cierre" : "cierre_cliente", x.neutro ? {} : { negocio: x.negocio, cosa, numero: x.numero, dinero: dineroCliente(await saldar(llave(id))) }, { href: `${RUTA[x.kind] ?? "/cuenta"}/${x.numero}`, ref: [x.kind, x.numero], unaVez });
  const otro = x.ido || await A.avisarNegocio(x.biz, x.neutro ? "biz_sal_cierre" : "biz_cierre", x.neutro ? {} : { cosa, numero: x.numero }, { href: `/panel/${x.biz}/hoy`, ref: [x.kind, x.numero], unaVez });
  if (uno !== false && otro !== false) await dicho(llave(id)); // el barrido de las deudas no lo repite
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
  // Quien pagó siempre lo sabe: si la otra parte volvió, o pasó el día, y su aviso no llegó a salir, recibe el de su dinero (en Salud, el neutro).
  await B.cada((await db().query<{ id: string; uid: string; num: string; kind: string; neutro: boolean }>(`select o.id::text, o.user_id::text as uid, o.number as num, o.kind, ${NEUTRO} as neutro from refund_dues d join operations o on o.id = d.operation_id join businesses b on b.id = o.business_id
      where d.told_at is null and d.idem_key = 'cierre-op-' || o.id::text and d.created_at between now() - interval '3 days' and now() - interval '5 minutes' and (o.cancelled_at < now() - interval '1 day' or not (negocio_se_fue(o.business_id) or not persona_recibe(o.user_id)))
        and not exists (select 1 from notifications a where a.user_id = o.user_id and a.tpl in ('cierre_cliente', 'sal_cierre') and a.ref_kind = o.kind and a.ref_id = o.number) order by d.id limit 200`)).rows, (x) => x.num, async (x) => {
    const k = llave(x.id), L = await saldar(k);
    if (!L.length || (x.neutro ? (await (await import("./avisos")).avisar(x.uid, "sal_cierre", {}, { href: `${RUTA[x.kind] ?? "/cuenta"}/${x.num}`, ref: [x.kind, x.num], unaVez: `cierre:${x.id}` })) !== false : await avisarSuDinero(k, L))) await dicho(k);
  });
  B.fin();
}
