import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import { cfgSql, valor } from "./config";
import { db, tx } from "./db";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { esSuNegocio, susNegocios } from "./su-persona";
import { idioma } from "./idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { bi, cuandoBi, diaCorto, dinero, hora, type Bi } from "./evt-comun";
import { pasarela } from "./pagos/pasarela";
import { diaBi } from "./dos-idiomas";

/* 6e · La liquidación del martes (fase6-eventos.md §3 «Dónde vive el dinero», §6 #2 y #16). El cobro de boletos queda en la plataforma
   (transfer_group = el evento) y al organizador se le transfiere, POR FECHA, el lunes (evt_pago_dia; LAUNCH 877: el día antes del pago al banco del martes) después de que termina:
     lo del organizador = cobrado − devuelto − perdido en disputas − comisión de To'Latino (la que no cedió).
   - Los montos NO salen de este archivo ni de una pantalla: al pasar la liquidación a 'paying' la base los calcula del libro (evt_liq_calc
     sobre payments, refunds, ticket_refund_lines y disputes), descuenta la deuda de ajustes posteriores (evt_liq_deuda) y SOLO deja pasar
     una fecha terminada, con su martes llegado, sin disputas abiertas, sin devoluciones pendientes, sin cobros a medias, sin boletos vivos
     de una fecha cancelada, con la cuenta de cobro habilitada y sin retener, y sin la retención del organizador nuevo (event_settlements_antes).
   - Una transferencia por fecha: la llave de Stripe es la de la liquidación (`evt-liq-<fecha>`, única); los reintentos van con la MISMA
     llave y el MISMO monto (ya fijo en 'paying'); 'paid' una sola vez (where status = 'paying').
   - Retenida: disputa abierta (sale sola al cerrarse), cuenta de cobro pausada o sin habilitar (sale sola), primer evento de un organizador
     nuevo sobre evt_retener_nuevo_cents (caso en Colas «Pagos de eventos retenidos»: la suelta Finanzas) o retenida por To'Latino con motivo.
   - Ajuste después de pagar (una devolución o una disputa perdida de una fecha ya pagada): resta de la siguiente liquidación del organizador;
     si en evt_ajuste_dias no hay otra, se revierte la transferencia (dos pasos, la misma llave en cada reintento; nunca más de lo transferido).
   Todo movimiento de dinero deja su AuditEntry (solo inserción). */
type Q = Pick<PoolClient, "query">;
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: string };
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
async function auditar(c: Q, x: { actor: string | null; action: string; id: string; city: string; after: unknown; reason?: string | null }) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ($1, $2, $3, 'event_settlement', $4, $5, $6::jsonb, $7)`,
    [x.actor ? "staff" : "system", x.actor, x.action, x.id, x.city, JSON.stringify(x.after), x.reason ?? null]);
}
const MOTIVO_HOLD: Record<string, Bi> = {
  // S-46 · El equipo ocultó algo suyo por seguridad: sus pagos de eventos esperan una decisión (lib/frenar.ts).
  seguridad: { es: "To'Latino está revisando tus eventos: tus pagos quedan retenidos hasta terminar.", en: "To'Latino is reviewing your events: your payouts are on hold until the review ends." },
  disputa: { es: "Hay una disputa abierta con el banco de un comprador: sale cuando se cierre.", en: "A buyer's bank dispute is open: it goes out once it closes." },
  nuevo: { es: "Es tu primer evento grande: To'Latino lo revisa antes de pagar.", en: "It is your first large event: To'Latino reviews it before paying." },
  cuenta: { es: "Tu cuenta de cobro no recibe pagos ahora (revísala en Cobros).", en: "Your payout account cannot receive payouts right now (check Payouts)." },
  admin: { es: "To'Latino lo retuvo para revisarlo.", en: "To'Latino held it to review it." },
  // 2 dic (0266) · Una devolución de boletos de esta fecha no llegó a la persona y el equipo la está resolviendo: sale sola cuando quede resuelta.
  // 9 dic (modo por cuenta) · Solo en el sandbox con la clave de prueba de Stripe: los cobros de la fecha y la cuenta que recibe son de lados distintos.
  modo: { es: "Los cobros de esta fecha y tu cuenta de cobro son de modos de prueba distintos (simulador y Stripe): To'Latino lo revisa.", en: "This date's charges and your payout account are in different test modes (simulator and Stripe): To'Latino reviews it." },
  devolucion: { es: "La devolución de un comprador no se completó y la estamos resolviendo: tu pago sale en cuanto quede resuelta.", en: "A buyer's refund didn't go through and we're sorting it out: your payout goes out as soon as it's resolved." },
};

/* 1) Cada fecha terminada con cobros de boletos tiene su liquidación (una por fecha; una fecha cancelada, solo con su cancelación hecha).
   S-72 (1247) · Si el negocio cambió de dueño, una por fecha y por TRAMO: cada boleto es de quien era el dueño al venderse (evt_tramo). */
export async function crearLiquidaciones(): Promise<number> {
  const r = await qAcceso({ sistema: "liquidacion" }, 
    `insert into event_settlements (event_date_id, tramo)
     select d.id, t.tramo from event_dates d join events e on e.id = d.event_id
       cross join lateral (select distinct evt_tramo(o.business_id, o.sent_at) as tramo from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
                            where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = d.id and p.status in ('captured', 'partially_refunded', 'refunded')) t
      where d.ends_at < now() and d.ends_at > now() - interval '180 days'
        and (not exists (select 1 from event_settlements s where s.event_date_id = d.id) or exists (select 1 from business_owner_changes h where h.business_id = e.business_id))
        and not exists (select 1 from event_settlements s where s.event_date_id = d.id and s.tramo = t.tramo)
        and (not (d.status = 'cancelled' or e.status = 'cancelled')
             or exists (select 1 from event_cancellations x where x.event_id = e.id and (x.event_date_id is null or x.event_date_id = d.id) and x.status = 'done'))
      order by d.ends_at, t.tramo limit 500
     on conflict (event_date_id, tramo) do nothing`);
  return r.rowCount ?? 0;
}

/* 2) Las que llegan a su martes: retener con su motivo o pagar. */
export async function liquidar(): Promise<{ pagadas: number; retenidas: number }> {
  // 9t9 · Crear las del día y cada liquidación por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba (solo el registro) y el de crear detenía
  // todo; ahora las demás siguen y la tarea sale fallida diciendo cuál. La selección trae solo las que tienen algo que hacer AHORA (retener con otro motivo
  // o pagar): una retenida por disputa o cuenta, o una que espera devoluciones o cobros a medias, ya no ocupa la tajada de 100 cada martes (con más de 100
  // así, las de detrás no se pagaban nunca). La misma regla que el cuerpo, en el where; lo más atrasado primero.
  const B = new (await import("./barrido-uno")).Fallos("evtLiquidar");
  await B.uno("crear", () => crearLiquidaciones());
  // 2 dic (0266) · «fall»: devoluciones de boletos de la fecha que Stripe dio por fallidas y nadie resolvió (evt_liq_fallidas): el martes espera, retenido
  // con su motivo ('devolucion'), y sale solo al resolverse (devolver otra vez o devuelta por fuera). La base tampoco deja pasar a 'paying' con alguna.
  // Guardián martesMiraFallidas.
  const L = (await qAcceso<{ id: string; st: string; hk: string | null; eid: string; biz: string; city: string; acc: boolean; modo: boolean; nuevo: boolean; seg: boolean; abiertas: number; fall: number; pend: number; held: number; vivos: number }>({ sistema: "evt-liquidacion" },
    `select * from (
       select s.id::text, s.id as n, s.pay_on, s.status as st, s.hold_kind as hk, s.event_id::text as eid, s.business_id as biz, s.city_id as city,
              exists (select 1 from evt_tramo_cuenta(s.event_date_id, s.tramo) a where a.stripe_account_id is not null and a.payouts_enabled and not a.payouts_paused) as acc,
              exists (select 1 from evt_tramo_cuenta(s.event_date_id, s.tramo) a where evt_tramo_otro_lado(s.event_date_id, a.stripe_account_id, s.tramo)) as modo,
              coalesce(evt_tramo_retener_nuevo(s.event_id, s.business_id, s.tramo), false) as nuevo, evt_liq_congelado(s.business_id) as seg, coalesce(k.abiertas, 0) as abiertas, evt_tramo_fallidas(s.event_date_id, s.tramo) as fall, coalesce(k.pendientes, 0) as pend,
              coalesce(k.retenidos, 0) as held, coalesce(k.vivos_cx, 0) as vivos
         from event_settlements s join cities ci on ci.id = s.city_id cross join lateral evt_tramo_calc(s.event_date_id, s.tramo) k
        where (s.status = 'pending' or (s.status = 'held' and (s.hold_kind in ('disputa', 'cuenta', 'devolucion') or s.hold_kind = 'modo')) or (s.status = 'held' and s.hold_kind = 'seguridad')) and s.pay_on <= (now() at time zone ci.timezone)::date) x
      where case when x.seg then 'seguridad' when x.nuevo then 'nuevo' when x.abiertas > 0 then 'disputa' when x.fall > 0 then 'devolucion' when x.modo then 'modo' when not x.acc then 'cuenta' end is not null
              and (x.st <> 'held' or x.hk is distinct from case when x.seg then 'seguridad' when x.nuevo then 'nuevo' when x.abiertas > 0 then 'disputa' when x.fall > 0 then 'devolucion' when x.modo then 'modo' when not x.acc then 'cuenta' end)
         or (not x.seg and not x.nuevo and x.abiertas = 0 and x.fall = 0 and x.acc and not x.modo and x.pend = 0 and x.held = 0 and x.vivos = 0)
      order by x.pay_on, x.n limit 100`)).rows;
  let pagadas = 0, retenidas = 0;
  await B.cada(L, (s) => `liquidacion ${s.id}`, async (s) => {
    // El organizador nuevo: lo suelta una persona (Finanzas) desde Colas; las demás retenciones salen solas.
    // 9 dic (modo por cuenta) · «modo»: los cobros de la fecha son del otro lado que la cuenta que recibe (solo en el sandbox con la clave de prueba).
    const hold = s.seg ? "seguridad" : s.nuevo ? "nuevo" : s.abiertas > 0 ? "disputa" : s.fall > 0 ? "devolucion" : s.modo ? "modo" : !s.acc ? "cuenta" : null;
    if (hold) {
      if (s.st !== "held" || s.hk !== hold) { await retenerAuto(s.id, hold); retenidas++; }
      return;
    }
    if (s.pend > 0 || s.held > 0 || s.vivos > 0) return; // devoluciones o cobros a medias: espera a que terminen (el barrido los acaba)
    // (Revisión de Fable de 4481db6, 4) La carrera: una devolución de la fecha falla entre la selección y el paso a 'paying'; la base lo frena
    // (event_settlements_fallidas, dentro de esta transacción, que se deshace entera). No es un fallo de la tarea: se retiene con su motivo.
    // 9 dic (modo por cuenta) · La otra carrera: la cuenta cambió de lado entre la selección y aquí. Se mira otra vez en la misma transacción, antes de
    // 'paying' (la base tampoco la deja pasar: evt_liq_modo, 0318), y se retiene por «modo».
    let ok = false, modo = false, congelado = false;
    try {
      ok = await tx(async (c) => {
        await ponerAcceso(c, { sistema: "evt-liquidacion" });
        if (s.st === "held") await c.query(`update event_settlements set status = 'pending', hold_kind = null, hold_note = null where id = $1::bigint and status = 'held'`, [s.id]);
        // S-46 · Congelado mientras se armaba la lista: se retiene. Con el candado de las liquidaciones del negocio (el de quien congela) y «for share».
        await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || business_id)) from event_settlements where id = $1::bigint`, [s.id]);
        if ((await c.query(`select 1 from event_organizers o join event_settlements e on e.business_id = o.business_id where e.id = $1::bigint and o.pay_frozen_at is not null for share of o`, [s.id])).rowCount) { congelado = true; return false; }
        if ((await c.query<{ x: boolean }>(`select exists (select 1 from evt_tramo_cuenta(e.event_date_id, e.tramo) a where evt_tramo_otro_lado(e.event_date_id, a.stripe_account_id, e.tramo)) as x from event_settlements e where e.id = $1::bigint`, [s.id])).rows[0]?.x) {
          modo = true;
          return false;
        }
        const u = await c.query(`update event_settlements set status = 'paying' where id = $1::bigint and status = 'pending'`, [s.id]);
        return !!u.rowCount;
      });
    } catch (e) {
      if (!/evt_liq_fallida:/.test(String((e as Error)?.message ?? ""))) throw e;
      await retenerAuto(s.id, "devolucion"); retenidas++;
      return;
    }
    if (modo) { await retenerAuto(s.id, "modo"); retenidas++; return; }
    if (congelado) { await retenerAuto(s.id, "seguridad"); retenidas++; return; }
    if (ok && (await pagarUna(s.id))) pagadas++;
  });
  B.fin();
  return { pagadas, retenidas };
}
/* (Revisión de Fable de 4481db6, 3) Las fechas cuyo martes lleva más de evt_devolucion_alerta_dias (Configuración › Eventos) retenido por una devolución
   de boletos fallida sin resolver: el Inicio del Super Admin lo dice (y la alerta de cada devolución, con sus días). Sin salida automática: decisión del
   fundador (REVISION). */
// (Revisión de Fable de 35dc2bf) Solo las de las ciudades de quien mira (sin ciudades: todas, como el resto del Super Admin).
export async function retenidasPorDevolucion(s: Pick<Staff, "cities">): Promise<{ n: number; dias: number }> {
  const x = (await db().query<{ n: number; dias: number }>(
    `select count(*)::int as n, ${cfgSql("evt_devolucion_alerta_dias")}::int as dias from event_settlements s
      where s.status = 'held' and s.hold_kind = 'devolucion' and s.held_at <= now() - make_interval(days => ${cfgSql("evt_devolucion_alerta_dias")})
        and (cardinality($1::text[]) = 0 or s.city_id = any($1::text[]))`, [s.cities])).rows[0];
  return { n: Number(x?.n ?? 0), dias: Number(x?.dias ?? 14) };
}
/* S-72 (1247) · Un dueño anterior ya no entra al panel: si su cuenta dejó de recibir pagos, no puede arreglarla solo. El Inicio del Super Admin lo dice con los mismos días. */
export async function retenidasDeAntes(s: Pick<Staff, "cities">): Promise<{ n: number; dias: number }> {
  const x = (await db().query<{ n: number; dias: number }>(
    `select count(*)::int as n, ${cfgSql("evt_devolucion_alerta_dias")}::int as dias from event_settlements s
      where s.status = 'held' and s.hold_kind = 'cuenta' and s.held_at <= now() - make_interval(days => ${cfgSql("evt_devolucion_alerta_dias")}) and not evt_tramo_de_hoy(s.business_id, s.tramo)
        and (cardinality($1::text[]) = 0 or s.city_id = any($1::text[]))`, [s.cities])).rows[0];
  return { n: Number(x?.n ?? 0), dias: Number(x?.dias ?? 14) };
}
async function retenerAuto(id: string, hold: "nuevo" | "seguridad" | "disputa" | "cuenta" | "devolucion" | "modo") {
  const s = await tx(async (c) => {
    const x = (await c.query<{ biz: string; tramo: string; city: string; t: Bi; dia: string; h0: number; eid: string }>(
      `update event_settlements s set status = 'held', hold_kind = $2, hold_note = null, held_at = now(), held_by = null from event_dates d, events e, cities ci
        where s.id = $1::bigint and s.status in ('pending', 'held') and d.id = s.event_date_id and e.id = s.event_id and ci.id = s.city_id
        returning s.business_id as biz, s.tramo::text as tramo, s.city_id as city, e.title as t, d.local_date::text as dia, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0, s.event_id::text as eid`, [id, hold])).rows[0];
    if (!x) return null;
    await auditar(c, { actor: null, action: "evento.liquidacion.retener", id, city: x.city, after: { motivo: MOTIVO_HOLD[hold]!.es } });
    if (hold === "nuevo") await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('evtpago', 'event_settlement', $1, $2, $3, 'alta')
                                         on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [id, x.biz, x.city]);
    return x;
  });
  if (!s) return;
  // 9 dic (modo por cuenta) · «modo» es del sandbox y el organizador no puede arreglarlo: sin aviso (queda en su auditoría y en el panel con su motivo).
  if (hold === "modo") return;
  // S-46 · «seguridad»: el aviso de que se ocultó ya lo dice; no se repite por cada fecha.
  if (hold === "seguridad") return;
  // Un aviso por liquidación y motivo.
  if ((await db().query(`select 1 from notifications where tpl in ('evt_pago_retenido', 'evt_pago_retenido_antes') and ref_kind = 'evt_liq' and ref_id = $1 limit 1`, [`${id}:${hold}`])).rowCount) return;
  await avisarDeSuDinero(s.biz, s.tramo, "evt_pago_retenido", { evento: s.t, cuando: cuandoBi(s.dia, s.h0), motivo: MOTIVO_HOLD[hold]! }, `${id}:${hold}`, hold === "cuenta" ? { motivo: CUENTA_ANTES } : {});
}
/* S-72 (1247) · El aviso del dinero de una liquidación va a quien vendió esos boletos: el negocio, si es del dueño de hoy; si es de uno anterior, a esa persona (sin panel: Soporte). */
const CUENTA_ANTES: Bi = { es: "La cuenta con la que cobrabas en ese negocio no recibe pagos ahora: escríbele a Soporte.", en: "The account you got paid with at that business cannot receive payouts right now: write to Support." };
async function avisarDeSuDinero(biz: string, tramo: string, tpl: "evt_pago" | "evt_pago_retenido", v: import("./aviso-dinero").VarsNegocio, ref: string, antes: Record<string, Bi> = {}): Promise<void> {
  const A = await import("./avisos");
  const x = (await qAcceso<{ hoy: boolean; uid: string | null; n: string }>({ sistema: "liquidacion" }, `select evt_tramo_de_hoy(b.id, $2::bigint) as hoy, evt_tramo_dueno(b.id, $2::bigint)::text as uid, b.name as n from businesses b where b.id = $1`, [biz, tramo])).rows[0];
  if (!x) return;
  if (x.hoy) { await A.avisarNegocio(biz, tpl, v, { href: `/panel/${biz}/cobros`, ref: ["evt_liq", ref] }); return; }
  if (x.uid) await A.avisar(x.uid, `${tpl}_antes`, { ...v, ...antes, negocio: x.n }, { href: "/soporte", ref: ["evt_liq", ref] });
}

/* La transferencia de una liquidación ya en 'paying' (monto y destino fijos). Idempotente: la misma llave en cada intento.
   21 nov (9t3) · La intención es el paso a 'paying' (paying_at, en su transacción). Pasadas HORAS_LLAVE (23 h; las de lib/cobros) desde ahí, Stripe
   ya no recuerda la llave: preguntar otra vez podría transferir dos veces. Desde ahí nadie la vuelve a mandar (ni el barrido ni otra llamada): el
   equipo de dinero recibe la alerta transfer_stuck (una vez por liquidación) y lo mira en Stripe. */
/* 9t5 (21 nov, 0203) · Pasadas HORAS_LLAVE ya no se manda, pero tampoco se queda 'paying' para siempre: el barrido (o «Preguntar a Stripe ahora» del Super
   Admin) le PREGUNTA a la pasarela (las transferencias del grupo del evento con su metadata: lib/consulta-pasarela.ts) y pagarUna cierra con lo que dijo:
   salió → 'paid' con esa transferencia, por el mismo cierre (cerrarPagada), una vez; nunca llegó (y se mandó con el dato buscable y pasó el margen) → su
   llave vuelve a valer (key_from: el MISMO monto y la MISMA llave, ya fijos; Stripe ya la olvidó y no hay transferencia) y el barrido la manda otra vez;
   sin respuesta o varias → sigue en camino con su alerta transfer_stuck. */
/* S-46 · ¿Están congelados los pagos de este organizador? Con la fila y el candado de las liquidaciones del negocio tomados: quien congela espera, o ya se ve. */
async function sigueCongelado(c: Pick<PoolClient, "query">, id: string): Promise<boolean> {
  const b = (await c.query<{ biz: string }>(`select business_id as biz from event_settlements where id = $1::bigint for update`, [id])).rows[0]?.biz;
  if (!b) return false;
  await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || $1))`, [b]);
  return !!(await c.query<{ x: boolean }>(`select evt_liq_congelado($1) as x`, [b])).rows[0]?.x;
}
const VIEJA_LLAVE = "coalesce(s.key_from, s.paying_at) <= now() - make_interval(hours => $2::int)";
export async function pagarUna(id: string): Promise<boolean> {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  const s = (await db().query<{ id: string; st: string; net: number; dest: string; idem: string; eid: string; fid: string; biz: string; city: string; t: Bi; dia: string; h0: number; vieja: boolean; n: number; err: string | null; nueva: boolean; tramo: string }>(
    `select s.id::text, s.tramo::text as tramo, s.status as st, s.net_cents as net, s.destination as dest, s.idem_key as idem, s.event_id::text as eid, s.event_date_id::text as fid, s.business_id as biz, s.city_id as city,
            e.title as t, d.local_date::text as dia, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
            ${VIEJA_LLAVE} as vieja, s.attempts as n, s.last_error as err, s.sent_at is null and s.transfer_id is null as nueva
       from event_settlements s join events e on e.id = s.event_id join event_dates d on d.id = s.event_date_id join cities ci on ci.id = s.city_id where s.id = $1::bigint`, [id, HORAS_LLAVE_STRIPE])).rows[0];
  if (!s || s.st !== "paying") return s?.st === "paid";
  // S-46 · Los pagos del organizador se congelaron después de quedar en camino: una nunca mandada vuelve a retenida; una ya mandada no se manda otra vez.
  if (s.nueva) {
    const vuelta = await tx(async (c) => {
      if (!(await sigueCongelado(c, id))) return false;
      const u = await c.query(`update event_settlements set status = 'held', hold_kind = 'seguridad', hold_note = null, last_error = null where id = $1::bigint and status = 'paying' and sent_at is null and transfer_id is null`, [id]);
      if (u.rowCount) await auditar(c, { actor: null, action: "evento.liquidacion.retener", id, city: s.city, after: { motivo: MOTIVO_HOLD.seguridad!.es, monto: dinero(s.net), destino: s.dest, origen: "antes de transferir" } });
      return true;
    });
    if (vuelta) return false;
  }
  // 9 dic (modo por cuenta) · Nunca mandada y con cobros del otro lado que la cuenta que recibe (la base ya no deja pasar a 'paying' así: 0318; esto es por
  // una que llegó antes): vuelve a retenida por «modo», con su auditoría, en una transacción. Sin aviso al organizador (no lo puede arreglar).
  if (s.nueva && s.net > 0) {
    const vuelta = await tx(async (c) => {
      if (!(await c.query<{ x: boolean }>(`select evt_tramo_otro_lado($1::bigint, $2::text, $3::bigint) as x`, [s.fid, s.dest, s.tramo])).rows[0]?.x) return null;
      const u = await c.query(`update event_settlements set status = 'held', hold_kind = 'modo', hold_note = null, last_error = 'modo' where id = $1::bigint and status = 'paying' and sent_at is null and transfer_id is null`, [id]);
      if (!u.rowCount) return null;
      await auditar(c, { actor: null, action: "evento.liquidacion.retener", id, city: s.city, after: { motivo: MOTIVO_HOLD.modo!.es, monto: dinero(s.net), destino: s.dest, origen: "antes de transferir" } });
      return true;
    });
    if (vuelta) return false;
  }
  if (s.vieja && s.net > 0) return pagarVieja(s);
  let tr: string | null = null;
  if (s.net > 0) {
    // 9t5 · Que se manda (sent_at) y con qué dato buscable (gateway_ref), ANTES de la llamada y en una sentencia; el dato, solo la primera vez (un reintento
    // de una que salió sin él va sin él: la misma llave con otros parámetros, Stripe la rechaza).
    const m = await tx(async (c) => (await sigueCongelado(c, id)) ? undefined : (await c.query<{ gref: string | null }>(`update event_settlements set gateway_ref = case when sent_at is null then 'event_settlements:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()) where id = $1::bigint and status = 'paying' returning gateway_ref as gref`, [id])).rows[0]);
    if (!m) return false;
    const r = await pasarela.transferir({ centavos: s.net, destino: s.dest, grupo: `evt-${s.eid}`, idem: s.idem, meta: { event_date_id: s.fid, business_id: s.biz, settlement: s.id, ...(m.gref ? { tl_intencion: m.gref } : {}) } }).catch(() => ({ ok: false as const, codigo: "error" }));
    if (!r.ok || !("id" in r) || !r.id) {
      const codigo = ("codigo" in r && r.codigo) || "error";
      // 9 dic (modo por cuenta) · La pasarela la rechazó por «modo» (la cuenta cambió de lado después de mandarla): no transfirió nada; queda en camino con
      // su intento y su auditoría (sistema), y la alerta de las HORAS_LLAVE lo dice en palabras.
      await tx(async (c) => {
        const u = await c.query(`update event_settlements set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'paying'`, [id, codigo]);
        if (u.rowCount && codigo === "modo") await auditar(c, { actor: null, action: "evento.liquidacion.frenada", id, city: s.city, after: { motivo: MOTIVO_HOLD.modo!.es, monto: dinero(s.net), destino: s.dest, origen: "la pasarela" } });
      });
      return false;
    }
    tr = r.id;
  }
  return cerrarPagada(s, tr);
}
type LiqEnCamino = { id: string; net: number; biz: string; tramo: string; city: string; t: Bi; dia: string; h0: number; n: number; err: string | null };
/* El cierre de una liquidación pagada, el mismo para la respuesta de la pasarela y para lo que encontró la consulta: 'paid' una vez (where status =
   'paying') con su auditoría en la misma transacción; después, el aviso al organizador. */
async function cerrarPagada(s: LiqEnCamino, tr: string | null, porConsulta = false): Promise<boolean> {
  const ok = await tx(async (c) => {
    const u = await c.query(`update event_settlements set status = 'paid', transfer_id = $2, paid_at = now(), last_error = null where id = $1::bigint and status = 'paying'`, [s.id, tr]);
    if (!u.rowCount) return false;
    await auditar(c, { actor: null, action: "evento.liquidacion.pagar", id: s.id, city: s.city, after: { monto: dinero(s.net), transferencia: tr ?? "sin transferencia (neto $0)", ...(porConsulta ? { origen: "consulta a la pasarela" } : {}) } });
    return true;
  });
  if (ok && s.net > 0) await avisarDeSuDinero(s.biz, s.tramo, "evt_pago", { evento: s.t, cuando: cuandoBi(s.dia, s.h0), monto: soloCobros(dinero(s.net), { es: "los pagos", en: "the payment" }) }, s.id);
  return ok;
}
/* 9t5 · Una transferencia de más de HORAS_LLAVE: NUNCA a la pasarela con su llave. Se cierra con el último veredicto de la consulta. */
async function pagarVieja(s: LiqEnCamino): Promise<boolean> {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  const v = await (await import("./consulta-pasarela")).veredicto("event_settlements", s.id);
  if (v?.resultado === "hecho" && v.stripe) return cerrarPagada(s, v.stripe, true);
  if (v?.noLlego) {
    // La llave vuelve a valer desde ahora (una vez: el where pide que la anterior ya haya pasado HORAS_LLAVE) y la auditoría lo dice, en una transacción.
    await tx(async (c) => {
      const u = await c.query(`update event_settlements s set key_from = now(), last_error = 'nunca_llego' where s.id = $1::bigint and s.status = 'paying' and ${VIEJA_LLAVE}`, [s.id, HORAS_LLAVE_STRIPE]);
      if (u.rowCount) await auditar(c, { actor: null, action: "evento.liquidacion.reintentar", id: s.id, city: s.city, after: { monto: dinero(s.net), origen: "consulta a la pasarela", motivo: "la transferencia nunca llegó a Stripe: se manda otra vez con la misma llave" } });
    });
    return false;
  }
  await alertaTransferenciaVieja(s);
  return false;
}
/* 9t5 · Preguntarle a la pasarela por una transferencia de más de HORAS_LLAVE y cerrarla con eso: el barrido, o «Preguntar a Stripe ahora» del Super Admin
   (con su auditoría en la transacción que anota la consulta). La consulta va FUERA de cualquier transacción. */
export async function resolverTransferencia(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: "hecha" | "reabierta" | "sigue" | "ya_no_estaba" }> {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  const K = await import("./consulta-pasarela");
  const s = (await db().query<{ id: string; net: number; eid: string; biz: string; city: string; vieja: boolean }>(
    `select s.id::text, s.net_cents as net, s.event_id::text as eid, s.business_id as biz, s.city_id as city, ${VIEJA_LLAVE} as vieja from event_settlements s where s.id = $1::bigint and s.status = 'paying'`, [id, HORAS_LLAVE_STRIPE])).rows[0];
  if (!s || !s.vieja || s.net <= 0) return { resultado: null, quedo: "ya_no_estaba" };
  // 9t6 · Ya decidida por el equipo (gateway_review: cuál de las transferencias halladas vale): no se vuelve a preguntar; pagarUna cierra con la decisión.
  const resultado = (await K.revisada("event_settlements", s.id)) ? (await K.veredicto("event_settlements", s.id))!.resultado
    : await K.consultar({ tabla: "event_settlements", id: s.id, monto: s.net, ciudad: s.city, negocio: s.biz, grupo: `evt-${s.eid}` }, o);
  await pagarUna(id);
  const f = (await db().query<{ st: string; reabierta: boolean }>(`select s.status as st, not (${VIEJA_LLAVE}) as reabierta from event_settlements s where s.id = $1::bigint`, [id, HORAS_LLAVE_STRIPE])).rows[0];
  const quedo = f?.st === "paid" || f?.st === "reversed" ? "hecha" : f?.reabierta ? "reabierta" : "sigue";
  if (quedo === "hecha") await K.cerrarAlertaSola("transfer_stuck", s.id, { es: `Cerrada sola: la consulta a Stripe dijo que ${K.RESULTADO[resultado].es}.`, en: `Closed by itself: the Stripe query said ${K.RESULTADO[resultado].en}.` });
  return { resultado, quedo };
}

/* 3) Lo que quedó en camino (la app se cortó o Stripe no respondió): se reintenta con la misma llave y el mismo monto MIENTRAS Stripe la recuerda
   (HORAS_LLAVE desde la intención: paying_at de la liquidación, created_at de la reversión). Pasado eso no se pregunta más: una alerta al equipo de
   dinero por transferencia (transfer_stuck) o por reversión (transfer_reversal_stuck), una vez; nunca una segunda transferencia ni reversión. */
export async function repararLiquidaciones(): Promise<number> {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  // 9t5 · Desde que su llave vale (paying_at, o key_from si la consulta dijo que nunca llegó y la llave volvió a valer).
  const L = (await db().query<{ id: string }>(
    `select id::text from event_settlements where status = 'paying' and paying_at < now() - interval '1 minute' and coalesce(key_from, paying_at) > now() - make_interval(hours => $1::int)
      order by paying_at limit 50`, [HORAS_LLAVE_STRIPE])).rows;
  let n = 0;
  // 9t9 · Cada liquidación y cada reversión por su cuenta (lib/barrido-uno.ts): una que falla no deja a las demás (ni a los pasos de después) sin terminar.
  const B = new (await import("./barrido-uno")).Fallos("evtLiquidacionesReparar");
  await B.cada(L, (s) => `liquidacion ${s.id}`, async (s) => { if (await pagarUna(s.id)) n++; });
  // 9t5 · Las viejas: se le pregunta a la pasarela (una vez cada CADA_MIN por liquidación) y pagarUna cierra con lo que dijo, sin llamar a Stripe con una
  // llave de más de HORAS_LLAVE; si no cierra, la alerta transfer_stuck (una vez).
  const LV = (await db().query<{ id: string }>(
    `select s.id::text from event_settlements s left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'event_settlements' and y.subject_id = s.id) g on true
      where s.status = 'paying' and s.net_cents > 0 and coalesce(s.key_from, s.paying_at) <= now() - make_interval(hours => $1::int)
        and (g.ult is null or g.ult <= now() - make_interval(mins => $2::int))
      order by g.ult nulls first, s.paying_at limit 20`, [HORAS_LLAVE_STRIPE, (await import("./consulta-pasarela")).CADA_MIN])).rows;
  await B.cada(LV, (s) => `consulta ${s.id}`, async (s) => { if ((await resolverTransferencia(s.id, { origen: "barrido" })).quedo === "hecha") n++; });
  // Las reversiones pendientes, con su llave, dentro del mismo tiempo (9t7: desde que su llave vale); las viejas, la alerta.
  const R = (await db().query<{ id: string }>(
    `select id::text from event_settlement_reversals where status = 'pending' and manual_at is null and created_at < now() - interval '30 seconds'
        and coalesce(key_from, created_at) > now() - make_interval(hours => $1::int) order by created_at limit 50`, [HORAS_LLAVE_STRIPE])).rows;
  await B.cada(R, (r) => `reversion ${r.id}`, (r) => ejecutarReversion(r.id));
  // 9t7 · Las viejas mandadas con su dato buscable: se le pregunta a la pasarela (una vez cada CADA_MIN por reversión) y se cierran con lo que dijo; las que
  // no cierran, y las anotadas antes de 0206 (sin el dato: nunca se dan por «no llegó»), la alerta transfer_reversal_stuck, una vez.
  const RQ = (await db().query<{ id: string }>(
    `select r.id::text from event_settlement_reversals r left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'event_settlement_reversals' and y.subject_id = r.id) g on true
      where r.status = 'pending' and r.manual_at is null and r.gateway_ref is not null and coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $1::int)
        and (g.ult is null or g.ult <= now() - make_interval(mins => $2::int))
      order by g.ult nulls first, r.created_at limit 20`, [HORAS_LLAVE_STRIPE, (await import("./consulta-pasarela")).CADA_MIN])).rows;
  await B.cada(RQ, (r) => `consulta reversion ${r.id}`, async (r) => { if ((await resolverReversion(r.id, { origen: "barrido" })).quedo === "hecha") n++; });
  const RV = (await db().query<{ id: string }>(
    `select r.id::text from event_settlement_reversals r where r.status = 'pending' and r.manual_at is null and r.gateway_ref is null and coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $1::int)
        and not exists (select 1 from money_alerts a where a.kind = 'transfer_reversal_stuck' and a.subject_id = r.id::text) order by r.created_at limit 50`, [HORAS_LLAVE_STRIPE])).rows;
  await B.cada(RV, (r) => `reversion vieja ${r.id}`, (r) => ejecutarReversion(r.id));
  B.fin();
  return n;
}
/* Las alertas de lo que pasó HORAS_LLAVE en camino (una por liquidación o por reversión: money_alerts es única por tipo y objeto). */
async function alertaTransferenciaVieja(s: { id: string; net: number; biz: string; city: string; n: number; err: string | null; t: Bi; dia: string }) {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  await (await import("./dinero-alertas")).alertar("transfer_stuck", s.id, { monto: s.net, negocio: s.biz, ciudad: s.city, detalle: {
    // 9 dic (modo por cuenta) · «modo» no es «sin respuesta»: no salió porque la cuenta y los cobros son de lados distintos (solo en el sandbox).
    es: s.err === "modo"
      ? `Transferencia de ${dinero(s.net)} al organizador (${s.t.es}, ${s.dia}) sin salir en ${HORAS_LLAVE_STRIPE} h (${s.n} intentos): no se manda porque los cobros de la fecha y la cuenta de cobro del organizador son de lados distintos (simulador y Stripe de prueba). Solo pasa en el sandbox; no salió dinero.`
      : `Transferencia de ${dinero(s.net)} al organizador (${s.t.es}, ${s.dia}) sin respuesta de Stripe en ${HORAS_LLAVE_STRIPE} h (${s.n} intentos, ${s.err ?? "sin motivo"}): ya no se pide otra vez. Mira en Stripe si salió.`,
    en: s.err === "modo"
      ? `Transfer of ${dinero(s.net)} to the organizer (${s.t.en}, ${s.dia}) not sent in ${HORAS_LLAVE_STRIPE} h (${s.n} attempts): it is not sent because the date's charges and the organizer's payout account are on different sides (simulator and Stripe test). It only happens in the sandbox; no money went out.`
      : `Transfer of ${dinero(s.net)} to the organizer (${s.t.en}, ${s.dia}) with no answer from Stripe in ${HORAS_LLAVE_STRIPE} h (${s.n} attempts, ${s.err ?? "no reason"}): it is not requested again. Check in Stripe whether it went out.` } }).catch(() => undefined);
}
/* 9t7 · conDato: se mandó con su dato buscable (el servidor le sigue preguntando a Stripe y la cierra con lo que diga); sin él, se mira en Stripe y se
   resuelve a mano (antes de marcarla, el servidor vuelve a preguntar). */
async function alertaReversionVieja(r: { id: string; amt: number; biz: string; city: string; n: number; err: string | null }, conDato = false) {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  await (await import("./dinero-alertas")).alertar("transfer_reversal_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: conDato ? {
    es: `Revertir ${dinero(r.amt)} al organizador: sin respuesta de Stripe en ${HORAS_LLAVE_STRIPE} h (${r.n} intentos, ${r.err ?? "sin motivo"}): ya no se pide con esa llave. El servidor le pregunta a Stripe y la cierra con lo que diga.`,
    en: `Reverse ${dinero(r.amt)} from the organizer: no answer from Stripe in ${HORAS_LLAVE_STRIPE} h (${r.n} attempts, ${r.err ?? "no reason"}): it is not requested with that key again. The server asks Stripe and closes it with the answer.` } : {
    es: `Revertir ${dinero(r.amt)} al organizador: sin respuesta de Stripe en ${HORAS_LLAVE_STRIPE} h (${r.n} intentos, ${r.err ?? "sin motivo"}): ya no se pide otra vez. Mira en Stripe si se revirtió y resuélvela a mano (antes de marcarla, el servidor vuelve a preguntar).`,
    en: `Reverse ${dinero(r.amt)} from the organizer: no answer from Stripe in ${HORAS_LLAVE_STRIPE} h (${r.n} attempts, ${r.err ?? "no reason"}): it is not requested again. Check in Stripe whether it was reversed and resolve it by hand (the server asks again before marking it).` } }).catch(() => undefined);
}

/* 4) Ajustes sin liquidación siguiente: si el organizador debe algo de fechas ya pagadas y en evt_ajuste_dias no tuvo otra liquidación (ni
   tiene fechas por delante con cobros), se revierte de sus transferencias más recientes. */
export async function revertirDeudas(): Promise<number> {
  const L = (await qAcceso<{ biz: string; dest: string }>({ sistema: "liquidacion" }, // 24 dic (1144) · por cuenta: cada dueño responde por lo suyo
    `select s.business_id as biz, s.destination as dest from event_settlements s where s.status in ('paid', 'reversed') and s.paid_at < now() - make_interval(days => ${cfgSql("evt_ajuste_dias")})
        and not exists (select 1 from event_settlements z where z.business_id = s.business_id and coalesce(z.destination, (select k.stripe_account_id from evt_tramo_cuenta(z.event_date_id, z.tramo) k)) is not distinct from s.destination and (z.status in ('pending', 'held', 'paying') or z.paid_at >= now() - make_interval(days => ${cfgSql("evt_ajuste_dias")})))
        -- S-72 · Fechas por llegar en las que ESA cuenta ya vendió: su próxima liquidación descuenta la deuda.
        and not exists (select 1 from event_dates d join events e on e.id = d.event_id join operations o on o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = d.id join payments p on p.operation_id = o.id and p.kind = 'full'
                         where e.business_id = s.business_id and d.status = 'scheduled' and d.ends_at > now() and p.transfer_group is not null and p.status in ('captured', 'partially_refunded')
                           and s.destination = (select k.stripe_account_id from evt_tramo_cuenta(d.id, evt_tramo(o.business_id, o.sent_at)) k))
        and evt_liq_deuda_de(s.business_id, s.destination) > 0 group by s.business_id, s.destination order by min(s.paid_at), s.business_id, s.destination limit 50`)).rows;
  let n = 0;
  // 9t9 · Lo más viejo primero (antes sin orden) y cada organizador por su cuenta (lib/barrido-uno.ts): uno que falla no deja a los demás sin su ajuste.
  // 27 nov · Y dentro de un organizador, cada reversión recién anotada por su cuenta (antes un bucle sin aislar: si una lanzaba, las de detrás esperaban a
  // repararLiquidaciones): las demás se mandan en la misma corrida y la tarea sale fallida diciendo cuál.
  const B = new (await import("./barrido-uno")).Fallos("evtAjustes");
  await B.cada(L, (x) => x.biz, async ({ biz, dest }) => {
    const ids = await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || $1))`, [biz]);
      let deuda = (await c.query<{ d: number }>(`select evt_liq_deuda_de($1, $2) as d`, [biz, dest])).rows[0]!.d;
      const S = (await c.query<{ id: string; resto: number; n: number }>(
        `select s.id::text, s.net_cents - coalesce((select sum(r.amount_cents) from event_settlement_reversals r where r.settlement_id = s.id), 0) as resto,
                (select count(*)::int from event_settlement_reversals r where r.settlement_id = s.id) as n
           from event_settlements s where s.business_id = $1 and s.status = 'paid' and s.transfer_id is not null and s.destination = $2 order by s.paid_at desc, s.id desc limit 20`, [biz, dest])).rows;
      const out: string[] = [];
      for (const s of S) {
        if (deuda <= 0) break;
        const q = Math.min(deuda, s.resto);
        if (q <= 0) continue;
        out.push((await c.query<{ id: string }>(`insert into event_settlement_reversals (settlement_id, business_id, city_id, amount_cents, idem_key) values ($1::bigint, '', '', $2, $3) returning id::text`,
          [s.id, q, `evt-rev-${s.id}-${s.n + 1}`])).rows[0]!.id);
        deuda -= q;
      }
      return out;
    });
    await B.cada(ids, (id) => `reversion ${id}`, async (id) => { if (await ejecutarReversion(id)) n++; });
  });
  B.fin();
  return n;
}
/* 9t7 (0206) · Desde que su llave vale: created_at, o key_from si la consulta dijo que nunca llegó y la llave volvió a valer (con OTRA llave: -r<n>). */
const VIEJA_REV = "coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $2::int)";
type Rev = { id: string; st: string; amt: number; idem: string; kn: number; tr: string; sid: string; city: string; net: number; biz: string; mano: boolean; vieja: boolean; n: number; err: string | null; gref: string | null; enviada: boolean; viva: boolean };
const leerRev = async (id: string) => {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  return (await db().query<Rev>(
    `select r.id::text, r.status as st, r.amount_cents as amt, r.idem_key as idem, r.key_n as kn, s.transfer_id as tr, s.id::text as sid, s.city_id as city, s.net_cents as net, r.business_id as biz,
            r.manual_at is not null as mano, ${VIEJA_REV} as vieja, r.attempts as n, r.last_error as err, r.gateway_ref as gref, r.sent_at is not null as enviada,
            s.status in ('paid', 'reversed') and s.transfer_id is not null as viva
       from event_settlement_reversals r join event_settlements s on s.id = r.settlement_id where r.id = $1::bigint`, [id, HORAS_LLAVE_STRIPE])).rows[0];
};
async function ejecutarReversion(id: string): Promise<boolean> {
  const r = await leerRev(id);
  if (!r || r.st !== "pending") return r?.st === "done";
  // 9k · Resuelta a mano (se le cobró al organizador fuera de Stripe): no se vuelve a pedir a Stripe.
  if (r.mano) return false;
  // 9t3 · Una llave de más de HORAS_LLAVE ya no vuelve a Stripe (podría revertir dos veces). 9t7 · Se le pregunta a la pasarela (resolverReversion, desde el
  // barrido); aquí, sin la pasarela, la alerta (una vez) si nadie la cerró.
  if (r.vieja) { await alertaReversionVieja(r, !!r.gref); return false; }
  // 9t7 · Que se manda y con qué dato buscable, ANTES de la llamada y en una sentencia (el dato, solo la primera vez).
  const m = (await db().query<{ gref: string | null }>(`update event_settlement_reversals set gateway_ref = case when sent_at is null then 'event_settlement_reversals:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [id])).rows[0];
  if (!m) return false;
  const { llaveDe } = await import("./cobros");
  const x = await pasarela.revertirTransferencia(r.tr, r.amt, llaveDe(r.idem, r.kn), m.gref ? { tl_intencion: m.gref } : undefined).catch(() => ({ ok: false as const, codigo: "error" }));
  if (!x.ok) { await db().query(`update event_settlement_reversals set attempts = least(10000, attempts + 1), last_error = left($2, 120) where id = $1::bigint and status = 'pending'`, [id, ("codigo" in x && x.codigo) || "error"]); return false; }
  return cerrarReversion(r, ("id" in x && x.id) || null);
}
/* El «sí» de la pasarela (al mandarla, o lo que halló la consulta pasada la llave: 9t7), una vez, con su auditoría en la misma transacción. */
async function cerrarReversion(r: Rev, trr: string | null, porConsulta = false): Promise<boolean> {
  const ok = await tx(async (c) => {
    const u = await c.query(`update event_settlement_reversals set status = 'done', stripe_reversal_id = $2, last_error = null where id = $1::bigint and status = 'pending' and manual_at is null`, [r.id, trr]);
    if (!u.rowCount) return false;
    await c.query(`update event_settlements s set status = 'reversed' where s.id = $1::bigint and s.status = 'paid' and (select coalesce(sum(amount_cents), 0) from event_settlement_reversals where settlement_id = s.id and status = 'done') >= s.net_cents`, [r.sid]);
    await auditar(c, { actor: null, action: "evento.liquidacion.revertir", id: r.sid, city: r.city, after: { monto: dinero(r.amt), motivo: "Ajuste después de pagar sin otra liquidación", ...(porConsulta ? { origen: "consulta a la pasarela", reversion: trr } : {}) } });
    return true;
  });
  if (ok) await (await import("./consulta-pasarela")).cerrarAlertaSola("transfer_reversal_stuck", r.id, { es: `Cerrada sola: Stripe hizo la reversión (${trr ?? "sin id"}).`, en: `Closed by itself: Stripe made the reversal (${trr ?? "no id"}).` });
  return ok;
}
/* 9t7 · Preguntarle a la pasarela por una reversión de más de HORAS_LLAVE y cerrarla con eso: el barrido, «Preguntar a Stripe ahora» o «Elegir cuál vale»
   (con su auditoría en la transacción que anota la consulta). La consulta va FUERA de cualquier transacción. Una reversión de Stripe existe o no (no tiene
   estado «fallida»): la halló → hecha, una vez; nunca llegó (con el dato y pasado el margen) → su llave vuelve a valer con OTRA llave (la liquidación sigue
   pagada: lo que se debe no cambió) y se manda; varias u otro monto → gateway_review; sin respuesta → sigue, con su alerta transfer_reversal_stuck. */
/* 9t7 · Para «Resolver a mano» (lib/devolucion-consulta.ts › antesDeAMano): la reversión que sigue pendiente (sin resolver a mano), lo que se le pregunta a
   la pasarela, y su cierre si Stripe dice que salió (el mismo cierre, una vez). */
export async function reversionParaConsulta(id: string): Promise<{ amt: number; city: string; biz: string; tr: string } | null> {
  const r = await leerRev(id);
  return r && r.st === "pending" && !r.mano && r.tr ? { amt: r.amt, city: r.city, biz: r.biz, tr: r.tr } : null;
}
export async function cerrarReversionPorConsulta(id: string, trr: string): Promise<boolean> {
  const r = await leerRev(id);
  return !!r && r.st === "pending" && !r.mano && (await cerrarReversion(r, trr, true));
}
export async function resolverReversion(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: "hecha" | "reabierta" | "sigue" | "ya_no_estaba" }> {
  const { HORAS_LLAVE_STRIPE } = await import("./cobros");
  const K = await import("./consulta-pasarela");
  const r = await leerRev(id);
  if (!r || r.st !== "pending" || r.mano || !r.enviada || !r.vieja) return { resultado: null, quedo: "ya_no_estaba" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("event_settlement_reversals", id))) return { resultado: null, quedo: "sigue" };
  // Ya decidida por el equipo (gateway_review: cuál de las halladas vale): no se vuelve a preguntar; se cierra con la decisión.
  const resultado = (await K.revisada("event_settlement_reversals", id)) ? (await K.veredicto("event_settlement_reversals", id))!.resultado
    : await K.consultar({ tabla: "event_settlement_reversals", id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "reversal", objeto: r.tr }, o);
  const v = await K.veredicto("event_settlement_reversals", id);
  let quedo: "hecha" | "reabierta" | "sigue" = "sigue";
  if (v?.resultado === "hecho" && v.stripe) quedo = (await cerrarReversion(r, v.stripe, true)) ? "hecha" : "sigue";
  else if (v?.noLlego && r.viva) {
    // La llave vuelve a valer desde ahora, con OTRA llave (key_n), una vez (el where pide que la anterior ya haya pasado HORAS_LLAVE), con su auditoría.
    const u = await tx(async (c) => {
      const x = await c.query(`update event_settlement_reversals r set key_from = now(), key_n = r.key_n + 1, last_error = 'nunca_llego' where r.id = $1::bigint and r.status = 'pending' and r.manual_at is null and ${VIEJA_REV}`, [id, HORAS_LLAVE_STRIPE]);
      if (x.rowCount) await auditar(c, { actor: null, action: "evento.liquidacion.revertir_otra_vez", id: r.sid, city: r.city, after: { monto: dinero(r.amt), origen: "consulta a la pasarela", motivo: "la reversión nunca llegó a Stripe: se manda otra vez con otra llave" } });
      return !!x.rowCount;
    });
    if (u) quedo = (await ejecutarReversion(id)) ? "hecha" : "reabierta";
  }
  if (quedo === "sigue") await alertaReversionVieja(r, true);
  return { resultado, quedo };
}

/* ── Super Admin › Liquidaciones de eventos: retener con motivo / soltar (Finanzas, tx:aprobar). ── */
const MIA = (yo: string) => `coalesce(evt_tramo_dueno(s.business_id, s.tramo) = cuenta_que_queda(${yo}::uuid), false)`; // ¿la vendió esta persona?
const CIUD = "(cardinality($2::text[]) = 0 or s.city_id = any($2::text[]))";
export async function retenerLiquidacion(s: Staff, id: string, motivo: string): Promise<Res> {
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: "Esa liquidación no existe." };
  const m = String(motivo ?? "").trim().slice(0, 300);
  if (m.length < 4) return { ok: false, msg: "Escribe el motivo." };
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await tx(async (c) => {
    const x = (await c.query<{ city: string; st: string; biz: string; tramo: string; hk: string | null; mia: boolean }>(`select ${MIA("$3")} as mia, s.tramo::text as tramo, s.city_id as city, s.status as st, s.business_id as biz, s.hold_kind as hk from event_settlements s where s.id = $1::bigint and ${CIUD} for update`, [id, s.cities, s.id])).rows[0];
    if (!x) return "Esa liquidación no existe.";
    // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni retener ni soltar la liquidación de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.biz)) return E2("Esta liquidación es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la decide otra persona del equipo.", "This payout is for a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    // S-72 · Ni la de boletos que vendió esa persona cuando el negocio era suyo.
    if (x.mia) return E2("Son boletos que vendiste cuando el negocio era tuyo: la decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it.");
    if (!["pending", "held"].includes(x.st)) return "Ya se pagó o va en camino: no se retiene.";
    if (x.st === "held" && x.hk === "admin") return "Ya está retenida por To'Latino.";
    await c.query(`update event_settlements set status = 'held', hold_kind = 'admin', hold_note = $2, held_at = now(), held_by = $3 where id = $1::bigint`, [id, m, s.id]);
    await c.query(`update queue_items set status = 'decided', decision = 'retener', reason = $3, decided_by = $2, decided_at = now() where queue = 'evtpago' and subject_kind = 'event_settlement' and subject_id = $1 and status = 'open'`, [id, s.id, m]);
    await auditar(c, { actor: s.id, action: "evento.liquidacion.retener", id, city: x.city, after: { estado: "retenida por To'Latino" }, reason: m });
    return `ok:${x.tramo}:${x.biz}`;
  });
  if (!r.startsWith("ok:")) return { ok: false, msg: r };
  const [, tramo, biz] = r.split(":") as [string, string, string], d = await datosAviso(id);
  if (d) await avisarDeSuDinero(biz, tramo, "evt_pago_retenido", { evento: d.t, cuando: d.cuando, motivo: { es: `${MOTIVO_HOLD.admin!.es} ${m}.`, en: `${MOTIVO_HOLD.admin!.en} ${m}.` } }, `${id}:admin`);
  return { ok: true };
}
/* S-46 · Las liquidaciones sin pagar de un organizador congelado (lib/frenar.ts) pasan a «retenida» con su motivo, para que se vea sin esperar al martes. */
export async function retenerCongeladas(negocio: string): Promise<number> {
  const L = (await db().query<{ id: string }>(`select id::text from event_settlements where business_id = $1 and evt_liq_congelado($1) and (status = 'pending' or (status = 'held' and hold_kind in ('disputa', 'cuenta', 'devolucion', 'modo'))) order by event_settlements.id`, [negocio])).rows;
  for (const x of L) await retenerAuto(x.id, "seguridad");
  return L.length;
}
export async function soltarLiquidacion(s: Staff, id: string, motivo: string): Promise<Res> {
  if (!/^\d{1,18}$/.test(id)) return { ok: false, msg: "Esa liquidación no existe." };
  const m = String(motivo ?? "").trim().slice(0, 300);
  if (m.length < 4) return { ok: false, msg: "Escribe el motivo." };
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await tx(async (c) => {
    const x = (await c.query<{ city: string; st: string; hk: string | null; biz: string; mia: boolean; hoy: boolean }>(`select ${MIA("$3")} as mia, evt_tramo_de_hoy(s.business_id, s.tramo) as hoy, s.city_id as city, s.status as st, s.hold_kind as hk, s.business_id as biz from event_settlements s where s.id = $1::bigint and ${CIUD} for update`, [id, s.cities, s.id])).rows[0];
    if (!x) return "Esa liquidación no existe.";
    // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni retener ni soltar la liquidación de su propio negocio. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, x.biz)) return E2("Esta liquidación es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la decide otra persona del equipo.", "This payout is for a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    // S-72 · Ni la de boletos que vendió esa persona cuando el negocio era suyo.
    if (x.mia) return E2("Son boletos que vendiste cuando el negocio era tuyo: la decide otra persona del equipo.", "You sold these tickets while the business was yours: another team member decides it.");
    if (x.st !== "held") return "No está retenida.";
    // S-46 · Con los pagos congelados por seguridad, se sueltan todos juntos y en un solo lugar (abajo, lib/frenar.ts); una suelta no saldría: la base no la paga.
    if (x.hk === "seguridad") return `congelados:${x.biz}`;
    if ((await c.query<{ x: boolean }>(`select evt_liq_congelado($1) as x`, [x.biz])).rows[0]?.x) return E2("Los pagos de eventos de este organizador están congelados por seguridad: primero se sueltan esos.", "This organizer’s event payouts are frozen for safety: release those first.");
    if (x.hk === "disputa" || x.hk === "cuenta") return "Esta retención sale sola cuando se cierre la disputa o la cuenta reciba pagos.";
    if (x.hk === "modo") return E2("Esta retención sale sola cuando los cobros de la fecha y la cuenta del organizador sean del mismo lado (simulador o Stripe).", "This hold releases on its own when the date’s charges and the organizer’s account are on the same side (simulator or Stripe).");
    // (Revisión de Fable de 4481db6, 2) La de una devolución fallida no se suelta a mano (diría «soltada» y el martes la volvería a retener; la base no la
    // deja pagar): sale sola al resolver la devolución desde su alerta. Guardián martesMiraFallidas.
    if (x.hk === "devolucion") return E2("Esta retención sale sola al resolver la devolución (Devolver otra vez o Devuelta por fuera, en Planes › Ingresos › Alertas).", "This hold releases on its own when the refund is resolved (Refund again or Refunded outside, in Plans › Revenue › Alerts).");
    await c.query(`update event_settlements set status = 'pending', hold_kind = null, hold_note = null, released_at = now(), released_by = $2, release_note = $3, cleared_nuevo = cleared_nuevo or $4::boolean where id = $1::bigint`, [id, s.id, m, x.hk === "nuevo"]);
    // El primer evento grande ya lo miró Confianza: sus siguientes eventos no se retienen por eso.
    // S-72 · Lo de un dueño anterior queda en su liquidación (cleared_nuevo): no le da confianza al de hoy.
    if (x.hk === "nuevo" && x.hoy) await c.query(`insert into event_organizers (business_id, city_id, payout_cleared_at, payout_cleared_by, payout_cleared_note) values ($1, $2, now(), $3, $4)
                                         on conflict (business_id) do update set payout_cleared_at = now(), payout_cleared_by = $3, payout_cleared_note = $4`, [x.biz, x.city, s.id, m]);
    await c.query(`update queue_items set status = 'decided', decision = 'soltar', reason = $3, decided_by = $2, decided_at = now() where queue = 'evtpago' and subject_kind = 'event_settlement' and subject_id = $1 and status = 'open'`, [id, s.id, m]);
    await auditar(c, { actor: s.id, action: "evento.liquidacion.soltar", id, city: x.city, after: { estado: "pendiente: sale en el siguiente barrido" }, reason: m });
    return "ok";
  });
  if (r.startsWith("congelados:")) { const z = await (await import("./frenar")).soltarPagosEvt(s, r.slice(11), m); return z.err ? { ok: false, msg: z.err } : { ok: true }; }
  return r === "ok" ? { ok: true } : { ok: false, msg: r };
}
async function datosAviso(id: string) {
  const r = (await db().query<{ t: Bi; ymd: string; h: string }>(
    `select e.title as t, to_char(d.starts_at at time zone ci.timezone, 'YYYY-MM-DD') as ymd, to_char(d.starts_at at time zone ci.timezone, 'FMHH12:MI AM') as h from event_settlements s join events e on e.id = s.event_id join event_dates d on d.id = s.event_date_id join cities ci on ci.id = s.city_id where s.id = $1::bigint`, [id])).rows[0];
  return r ? { t: r.t, cuando: { es: `${diaBi(r.ymd).es} ${r.h}`, en: `${diaBi(r.ymd).en} ${r.h}` } as Bi } : null;
}

/* ── Lo que ve el organizador (Panel › la ficha › DINERO DEL EVENTO y Panel › Cobros › PAGOS DE EVENTOS) ── */
export type FilaLiq = {
  /* S-72 · dueno: el nombre de quien vendió, solo si no es el dueño de hoy (solo lo ve el equipo). k: una fecha puede tener dos filas. */
  k: string; dueno: string | null; id: string | null; fecha: string; evento: Bi; eid: string; dia: string; h0: number; st: "proxima" | "pendiente" | "retenida" | "pagando" | "pagada" | "revertida";
  motivo: Bi | null; payOn: string; bruto: number; comision: number; devuelto: number; disputa: number; base: number; descontado: number; neto: number; pagada: string | null; cancelada: boolean;
};
/* 9n-6 · pagoDia: el día de la semana en que se TRANSFIERE (evt_pago_dia, ISO 1 = lunes); las pantallas lo dicen con diaSemanaTxt (lib/plazo-txt.ts).
   E1 (LAUNCH 877, decisión del fundador 10 dic) · bancoDia: el día en que eso llega al banco del organizador (pagos_banco_dia, el martes): la transferencia
   sale el día ANTES (0322 lo impone en la base), así el pago semanal al banco nunca espera una semana. */
const NOMBRE = (uid: string) => `(select /* pantalla */ coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Dueño anterior') from users u where u.id = ${uid})`;
export type LiqPanel = { filas: FilaLiq[]; deuda: number; pagoDia: number; bancoDia: number };
export async function liquidacionesPanel(negocio: string, eventoId: string | null, todas = false): Promise<LiqPanel> {
  // S-72 (1247) · Una fila por fecha y tramo. El panel solo enseña lo que se vendió con el dueño de hoy; el equipo (todas) lo ve todo y de quién es.
  const r = (await db().query<{ id: string | null; fid: string; t: Bi; eid: string; dia: string; h0: number; st: string | null; hk: string | null; hn: string | null; pay_on: string; gross: number; fee: number; refunded: number; disputed: number; base: number; carry: number; net: number; paid: string | null; cx: boolean;
    kg: number; kf: number; kr: number; kd: number; kb: number; tramo: string; dueno: string | null }>(
    `select s.id::text, d.id::text as fid, t.tramo::text as tramo, case when $3::boolean and not evt_tramo_de_hoy(e.business_id, t.tramo) then ${NOMBRE("evt_tramo_dueno(e.business_id, t.tramo)")} end as dueno, e.title as t, e.id::text as eid, d.local_date::text as dia,
            (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
            s.status as st, s.hold_kind as hk, s.hold_note as hn, coalesce(s.pay_on, evt_pago_dia(evt_noche_de(d.ends_at, ci.timezone)))::text as pay_on,
            s.gross_cents as gross, s.fee_cents as fee, s.refunded_cents as refunded, s.disputed_cents as disputed, s.base_cents as base, s.carry_cents as carry, s.net_cents as net,
            ${ISO("s.paid_at")} as paid, d.status = 'cancelled' or e.status = 'cancelled' as cx,
            k.gross as kg, k.fee as kf, k.refunded as kr, k.disputed as kd, k.base as kb
       from event_dates d join events e on e.id = d.event_id join cities ci on ci.id = d.city_id
       cross join lateral (select distinct evt_tramo(o.business_id, o.sent_at) as tramo from operations o where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = d.id
                           union select y.tramo from event_settlements y where y.event_date_id = d.id) t
       left join event_settlements s on s.event_date_id = d.id and s.tramo = t.tramo
       cross join lateral evt_tramo_calc(d.id, t.tramo) k
      where e.business_id = $1 and ($2::bigint is null or e.id = $2::bigint) and e.entry = 'tickets' and ($3::boolean or evt_tramo_de_hoy(e.business_id, t.tramo))
        and (s.id is not null or (k.gross > 0 and d.ends_at > now() - interval '180 days'
             and ((d.status = 'scheduled' and e.status in ('live', 'paused')) or exists (select 1 from event_cancellations x where x.event_id = e.id and (x.event_date_id is null or x.event_date_id = d.id)))))
      -- 6j · Primero las fechas que ya pasaron (su dinero está en camino o pagado; la más reciente arriba) y después las próximas.
      order by (d.starts_at > now()), d.starts_at desc, t.tramo limit 60`, [negocio, eventoId, todas])).rows;
  const deuda = (await db().query<{ d: number }>(`select evt_liq_deuda_de($1, (select k.cuenta from negocio_cuenta_cobro($1) k)) as d`, [negocio])).rows[0]?.d ?? 0;
  return {
    deuda, pagoDia: await valor("evt_pago_dia"), bancoDia: await valor("pagos_banco_dia"),
    filas: r.map((x): FilaLiq => {
      const fijo = x.st === "paying" || x.st === "paid" || x.st === "reversed";
      const st: FilaLiq["st"] = !x.st ? "proxima" : x.st === "pending" ? "pendiente" : x.st === "held" ? "retenida" : x.st === "paying" ? "pagando" : x.st === "paid" ? "pagada" : "revertida";
      return { k: `${x.fid}-${x.tramo}`, dueno: x.dueno, id: x.id, fecha: x.fid, evento: x.t, eid: x.eid, dia: x.dia, h0: x.h0, st, motivo: x.hk ? (x.hk === "admin" && x.hn ? { es: `${MOTIVO_HOLD.admin!.es} ${x.hn}.`, en: `${MOTIVO_HOLD.admin!.en} ${x.hn}.` } : MOTIVO_HOLD[x.hk] ?? null) : null,
        payOn: x.pay_on, bruto: fijo ? x.gross : x.kg, comision: fijo ? x.fee : x.kf, devuelto: fijo ? x.refunded : x.kr, disputa: fijo ? x.disputed : x.kd, base: fijo ? x.base : x.kb, descontado: fijo ? x.carry : 0,
        neto: fijo ? x.net : x.kb, pagada: x.paid, cancelada: x.cx };
    }),
  };
}

/* ── Super Admin › Liquidaciones de eventos ── */
export type FilaLiqAdm = { id: string; negocio: string; bizId: string; evento: string; eid: string; dia: string; ciudad: string; st: string; hk: string | null; hn: string | null; payOn: string; bruto: number; comision: number; devuelto: number; disputa: number; neto: number; base: number; descontado: number; transfer: string | null; pagada: string | null; intentos: number; error: string | null;
  /* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Es de un negocio suyo: la pantalla no ofrece «Retener» ni «Soltar» (las dos lo exigen). */
  suyo?: boolean;
  /* S-72 · Quien vendió esos boletos, si no es el dueño de hoy: el dinero le llega a esa persona. */
  dueno: string | null };
export async function liquidacionesAdmin(s: Staff, st: string | null, q: string) {
  const est = st && ["pending", "held", "paying", "paid", "reversed"].includes(st) ? st : null, qq = String(q ?? "").trim().slice(0, 60);
  const [L, K, mios] = await Promise.all([
    db().query<FilaLiqAdm>(
      `select s.id::text, ${MIA("$4")} as suyo, case when not evt_tramo_de_hoy(s.business_id, s.tramo) then ${NOMBRE("evt_tramo_dueno(s.business_id, s.tramo)")} end as dueno, b.name as negocio, b.id as "bizId", e.title->>'es' as evento, e.id::text as eid, d.local_date::text as dia, ci.name as ciudad, s.status as st, s.hold_kind as hk, s.hold_note as hn,
              s.pay_on::text as "payOn", case when s.status in ('paying', 'paid', 'reversed') then s.gross_cents else k.gross end as bruto, case when s.status in ('paying', 'paid', 'reversed') then s.fee_cents else k.fee end as comision,
              case when s.status in ('paying', 'paid', 'reversed') then s.refunded_cents else k.refunded end as devuelto, case when s.status in ('paying', 'paid', 'reversed') then s.disputed_cents else k.disputed end as disputa,
              case when s.status in ('paying', 'paid', 'reversed') then s.net_cents else k.base end as neto, case when s.status in ('paying', 'paid', 'reversed') then s.base_cents else k.base end as base, s.carry_cents as descontado,
              s.transfer_id as transfer, ${ISO("s.paid_at")} as pagada, s.attempts as intentos, s.last_error as error
         from event_settlements s join events e on e.id = s.event_id join event_dates d on d.id = s.event_date_id join businesses b on b.id = s.business_id join cities ci on ci.id = s.city_id
         cross join lateral evt_tramo_calc(s.event_date_id, s.tramo) k
        where ${CIUD} and ($1::text is null or s.status = $1) and ($3 = '' or b.name ilike '%' || $3 || '%' or e.title->>'es' ilike '%' || $3 || '%')
        order by (s.status = 'held') desc, s.pay_on desc, s.id desc limit 200`, [est, s.cities, qq, s.id]),
    db().query<{ martes: number; nM: number; held: number; nH: number; pagado: number; nP: number; deuda: number }>(
      `select coalesce(sum((evt_tramo_calc(s.event_date_id, s.tramo)).base) filter (where s.status = 'pending'), 0)::int as martes, count(*) filter (where s.status = 'pending')::int as "nM",
              coalesce(sum((evt_tramo_calc(s.event_date_id, s.tramo)).base) filter (where s.status = 'held'), 0)::int as held, count(*) filter (where s.status = 'held')::int as "nH",
              coalesce(sum(s.net_cents) filter (where s.status in ('paid', 'reversed') and s.paid_at > now() - interval '30 days'), 0)::int as pagado,
              count(*) filter (where s.status in ('paid', 'reversed') and s.paid_at > now() - interval '30 days')::int as "nP",
              coalesce((select sum(evt_liq_deuda_de(z.business_id, z.destination)) from (select distinct business_id, destination from event_settlements y where (cardinality($1::text[]) = 0 or y.city_id = any($1::text[])) and y.status in ('paid', 'reversed')) z), 0)::int as deuda
         from event_settlements s where (cardinality($1::text[]) = 0 or s.city_id = any($1::text[]))`, [s.cities]),
    // 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Sus negocios, una vez por página: «suyo» por fila. Guardián equipoNoActuaSobreSuNegocio.
    susNegocios(db(), s.id),
  ]);
  return { filas: L.rows.map((x) => ({ ...x, suyo: !!x.suyo || mios.has(x.bizId) })), kpi: K.rows[0]!, pagoDia: await valor("evt_pago_dia") };
}
export type LiqAdmin = Awaited<ReturnType<typeof liquidacionesAdmin>>;
/* CSV (como Ingresos, 2s): una fila por liquidación, montos en dólares; lo escribe lib/csv.ts. */
export const CSV_LIQ = ["Liquidación", "Negocio", "Evento", "Fecha", "Ciudad", "Estado", "Motivo", "Se paga", "Bruto", "Comisión", "Devuelto", "Disputas", "Del organizador", "Descontado", "Transferido", "Transferencia", "Pagada", "Dueño anterior"];
export function liquidacionesCsv(filas: FilaLiqAdm[]): string[][] {
  const m = (x: number) => (x / 100).toFixed(2);
  return filas.map((x) => [x.id, x.negocio, x.evento, x.dia, x.ciudad, x.st, x.hk ?? "", x.payOn, m(x.bruto), m(x.comision), m(x.devuelto), m(x.disputa), m(x.base), m(x.descontado), m(x.st === "paid" || x.st === "reversed" || x.st === "paying" ? x.neto : 0), x.transfer ?? "", x.pagada ?? "", x.dueno ?? ""]);
}
/* El caso de la cola «Pagos de eventos retenidos» (primer evento grande de un organizador nuevo). */
export async function casoLiquidacion(id: string) {
  if (!/^\d{1,18}$/.test(id)) return null;
  const x = (await qAcceso<{ id: string; negocio: string; biz: string; evento: string; eid: string; dia: string; st: string; hk: string | null; bruto: number; neto: number; ordenes: number; devuelto: number; disputas: number; desde: string; eventos: number; verificado: boolean; dueno: string | null }>({ sistema: "liquidacion" }, 
    `select s.id::text, case when not evt_tramo_de_hoy(s.business_id, s.tramo) then ${NOMBRE("evt_tramo_dueno(s.business_id, s.tramo)")} end as dueno, b.name as negocio, b.id as biz, e.title->>'es' as evento, e.id::text as eid, d.local_date::text as dia, s.status as st, s.hold_kind as hk, k.gross as bruto, k.base as neto,
            (select count(*)::int from operations o where o.kind = 'tickets' and o.pay_mode = 'app' and (o.details->>'event_date_id')::bigint = d.id and evt_tramo(o.business_id, o.sent_at) = s.tramo) as ordenes, k.refunded as devuelto,
            (select count(*)::int from disputes z join payments p on p.id = z.payment_id join operations o on o.id = p.operation_id where p.transfer_group = 'evt-' || e.id and evt_tramo(o.business_id, o.sent_at) = s.tramo) as disputas,
            to_char(b.created_at at time zone zona_negocio(b.id), 'YYYY-MM-DD') as desde, (select count(*)::int from events y where y.business_id = b.id and y.status not in ('draft', 'rejected')) as eventos,
            exists (select 1 from event_organizers o where o.business_id = b.id and o.verified_at is not null) as verificado
       from event_settlements s join events e on e.id = s.event_id join event_dates d on d.id = s.event_date_id join businesses b on b.id = s.business_id cross join lateral evt_tramo_calc(s.event_date_id, s.tramo) k
      where s.id = $1::bigint`, [id])).rows[0];
  return x ?? null;
}
export const liqFecha = (dia: string, h0: number, es: boolean) => `${diaCorto(dia, es)} · ${hora(h0)}`;
export const liqBi = bi;
