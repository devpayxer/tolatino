import "server-only";
import { db } from "./db";
import { propinasDelRepartidor } from "./propina-despues";
import { KIND_REPARTO, propinaRealSql, propinaSinEntregar } from "./reparto-comun";
import { EN_REVISION, miSaldo, movimientos, type Movimiento, type Saldo } from "./repartidor-dinero";
import { terminosDeInvitacion, type Periodo, type Terminos } from "./repartidor-terminos";
import { qAcceso } from "./acceso-db";

/* 9w-8 · Lo que leen las pantallas de Ganancias y Cuenta de la app del Repartidor. Solo LEE: ni una cifra se calcula en la pantalla ni se escribe nada
   aquí (el dinero se escribe en lib/repartidor-dinero.ts, 9w-2). Cada consulta lleva el user_id de la sesión: nadie ve lo de otra persona.
   · El saldo, lo disponible y lo retenido salen del LIBRO (driver_ledger → driver_balances, por miSaldo): nunca de sumar movimientos aquí.
   · Hoy y semana son lo que el libro asentó por día (en la hora de su ciudad); lo del repartidor FIJO (le paga su negocio, fuera de la app) NO es un
     asiento: se cuentan sus entregas y propinas y el SERVIDOR dice lo acordado de cada una (9w-12f): lo vigente en driver_terms EN EL MOMENTO de la entrega
     (accepted_at <= entrega < ended_at; lo que se acuerda después no reescribe lo ya entregado) y las entregas sin acuerdo se cuentan aparte. La pantalla
     nunca multiplica entregas por un pago, y esta cuenta no mueve ni asienta dinero: es lo acordado, no un pago hecho.
   · «Cobrar ahora»: el cargo, el mínimo y las veces por día los pone la base (driver_payouts_antes, 0269). La vista previa le pide a LA BASE el cargo de un
     pago de prueba que se deshace al terminar (rollback): no hay una segunda fórmula aquí. Nada de esta vista queda guardado. */
type Bi = { es: string; en: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

export type Resumen = { pago: number; propinas: number; total: number; viajes: number };
export type PagoEnCamino = { id: string; monto: number; cargo: number; clase: "weekly" | "instant"; estado: "created" | "in_transit"; banco: string | null; desde: string };
export type PagoFallido = { id: string; monto: number; cuando: string };
export type FuenteNegocio = { id: string; nombre: string; entregas: number; propinas: number; acordadoCents: number | null; periodo: Periodo | null; acordadoSemanaCents: number; sinAcuerdoSemana: number };
export type ViajeG = { id: string; numero: string; cuando: string; estado: "delivered" | "returned"; fuente: "tolatino" | "negocio"; negocio: string | null; pagoCents: number | null; propinaCents: number; reclamoCents: number };
export type Ganancias = {
  conLibro: boolean; saldo: Saldo | null;
  hoy: Resumen; semana: Resumen; dias: { dia: string; centavos: number; pct: number; hoy: boolean }[]; totalDias: number;
  // `conAcuerdo`: tiene lo acordado vigente con algún negocio. `acordado*` lo suma el servidor (lo vigente al entregar); `sinAcuerdo*`, las entregas que no lo tenían.
  entregasFijo: { hoy: number; semana: number; propinasHoy: number; propinasSemana: number; conAcuerdo: boolean; acordadoHoy: number; acordadoSemana: number; sinAcuerdoHoy: number; sinAcuerdoSemana: number };
  enCamino: PagoEnCamino[]; fallido: PagoFallido | null;
  negocios: FuenteNegocio[]; viajes: ViajeG[]; viajesTotal: number;
  movs: { filas: Movimiento[]; siguiente: string | null };
};
const CERO: Resumen = { pago: 0, propinas: 0, total: 0, viajes: 0 };

export async function misGananciasLibro(userId: string): Promise<Ganancias> {
  if (!UUID.test(String(userId))) throw new Error("sin sesión");
  const H = (await qAcceso<{ z: string; hoy: string; lunes: string; conperfil: boolean }>({ usuario: userId }, 
    `select coalesce(c.timezone, 'America/New_York') as z, to_char((now() at time zone coalesce(c.timezone, 'America/New_York'))::date, 'YYYY-MM-DD') as hoy,
            to_char(date_trunc('week', now() at time zone coalesce(c.timezone, 'America/New_York'))::date, 'YYYY-MM-DD') as lunes, p.user_id is not null and (p.indep_status <> 'none' or exists (select 1 from driver_ledger l where l.user_id = p.user_id) or exists (select 1 from driver_stripe_accounts a where a.user_id = p.user_id)) as conperfil
       from (select 1) x left join driver_profiles p on p.user_id = $1::uuid left join cities c on c.id = p.city_id`, [userId])).rows[0]!;
  const [saldo, porDia, enCamino, fallido, fijoOps, fijoTramos, fuentes, viajes, viajesTotal, movs] = await Promise.all([
    H.conperfil ? miSaldo(userId) : Promise.resolve(null),
    // Lo que el libro asentó por día (7 días y hoy): lo que ganó por el viaje (entrega, vuelta, cancelación) y las propinas, y los viajes distintos.
    db().query<{ dia: string; pago: number; propinas: number; viajes: number }>(
      `select to_char((l.created_at at time zone $2), 'YYYY-MM-DD') as dia,
              coalesce(sum(l.amount_cents) filter (where l.kind in ('delivery_pay', 'return_pay', 'cancel_pay')), 0)::int as pago,
              coalesce(sum(l.amount_cents) filter (where l.kind = 'tip'), 0)::int as propinas,
              count(distinct l.leg_id) filter (where l.kind in ('delivery_pay', 'return_pay'))::int as viajes
         from driver_ledger l where l.user_id = $1::uuid and l.kind in ('delivery_pay', 'return_pay', 'cancel_pay', 'tip') and l.created_at >= now() - interval '9 days'
        group by 1`, [userId, H.z]),
    qAcceso<PagoEnCamino>({ usuario: userId }, 
      `select p.id::text, p.amount_cents as monto, case when p.fee_waived_at is null then p.fee_cents else 0 end as cargo, p.kind as clase, p.status as estado, a.bank_last4 as banco, ${ISO("p.created_at")} as desde
         from driver_payouts p left join driver_stripe_accounts a on a.user_id = p.user_id where p.user_id = $1::uuid and p.status in ('created', 'in_transit') order by p.created_at desc, p.id desc limit 5`, [userId]),
    db().query<PagoFallido>(
      `select p.id::text, p.amount_cents as monto, ${ISO("p.failed_at")} as cuando from driver_payouts p
        where p.user_id = $1::uuid and p.status in ('failed', 'reversed') and p.failed_at > now() - interval '14 days'
          and not exists (select 1 from driver_payouts q where q.user_id = p.user_id and q.status = 'paid' and q.created_at > p.created_at)
        order by p.failed_at desc, p.id desc limit 1`, [userId]),
    // El repartidor FIJO: solo cuenta (le paga su negocio, fuera de la app). Pedidos del negocio entregados en los últimos 9 días, por negocio y día.
    db().query<{ id: string; dia: string; entregas: number; propinas: number; acordado: number; sin: number }>(
      `select d.business_id as id, to_char((o.done_at at time zone c.timezone), 'YYYY-MM-DD') as dia, count(*)::int as entregas, coalesce(sum(${propinaRealSql()}), 0)::int as propinas,
              coalesce(sum(k.pay_per_delivery_cents), 0)::int as acordado, (count(*) filter (where k.pay_per_delivery_cents is null))::int as sin
         from operations o join delivery_drivers d on d.id = o.driver_id join cities c on c.id = o.city_id
         left join lateral (select x.pay_per_delivery_cents from driver_terms x where x.driver_id = d.id and x.accepted_at is not null and x.accepted_at <= o.done_at
                               and (x.ended_at is null or x.ended_at > o.done_at) order by x.accepted_at desc, x.id desc limit 1) k on true
        where d.user_id = $1::uuid and d.kind = 'fixed' and o.kind in ${KIND_REPARTO} and o.status = 'done' and o.done_at >= now() - interval '9 days' group by 1, 2`, [userId]),
    // …y los viajes (Envío, Mandao) que llevó por su negocio, sin contar dos veces el pedido que ya salió arriba.
    db().query<{ id: string; dia: string; entregas: number; acordado: number; sin: number }>(
      `select d.business_id as id, to_char((coalesce(l.returned_at, l.delivered_at) at time zone c.timezone), 'YYYY-MM-DD') as dia, count(*)::int as entregas,
              coalesce(sum(k.pay_per_delivery_cents), 0)::int as acordado, (count(*) filter (where k.pay_per_delivery_cents is null))::int as sin
         from delivery_legs l join delivery_drivers d on d.id = l.driver_id join cities c on c.id = l.city_id
         left join lateral (select x.pay_per_delivery_cents from driver_terms x where x.driver_id = d.id and x.accepted_at is not null and x.accepted_at <= coalesce(l.returned_at, l.delivered_at)
                               and (x.ended_at is null or x.ended_at > coalesce(l.returned_at, l.delivered_at)) order by x.accepted_at desc, x.id desc limit 1) k on true
        where d.user_id = $1::uuid and d.kind = 'fixed' and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '9 days'
          and not exists (select 1 from operations o where o.id = l.operation_id and o.driver_id = l.driver_id and o.status = 'done' and o.kind in ${KIND_REPARTO}) group by 1, 2`, [userId]),
    // Los negocios donde es fijo (con lo acordado vigente, si hay).
    db().query<{ id: string; nombre: string; pago: number | null; periodo: Periodo | null }>(
      `select d.business_id as id, b.name as nombre, t.pay_per_delivery_cents as pago, t.pay_period as periodo
         from delivery_drivers d join businesses b on b.id = d.business_id
         left join lateral (select x.pay_per_delivery_cents, x.pay_period from driver_terms x where x.driver_id = d.id and x.business_id = d.business_id and x.accepted_at is not null and x.ended_at is null
                             order by x.accepted_at desc, x.id desc limit 1) t on true
        where d.user_id = $1::uuid and d.kind = 'fixed' and d.status = 'active' order by b.name`, [userId]),
    viajesDe(userId, 10),
    viajesContados(userId),
    movimientos({ yo: userId }, userId, null, 5),
  ]);
  // P-2b · La propina de un encargo que llevó y nadie recibió se quedó cobrada: es suya. No cuenta como entrega ni como algo sin acordar.
  fijoOps.rows.push(...(await db().query<{ id: string; dia: string; entregas: number; propinas: number; acordado: number; sin: number }>(
    `select d.business_id as id, to_char((o.cancelled_at at time zone c.timezone), 'YYYY-MM-DD') as dia, 0 as entregas, coalesce(sum(o.tip_cents), 0)::int as propinas, 0 as acordado, 0 as sin
       from operations o join delivery_drivers d on d.id = o.driver_id join cities c on c.id = o.city_id
      where d.user_id = $1::uuid and d.kind = 'fixed' and o.kind in ${KIND_REPARTO} and ${propinaSinEntregar} and o.cancelled_at >= now() - interval '9 days' group by 1, 2`, [userId])).rows);
  // C-7a · La propina que alguien dejó después, el día en que se cobró: entera suya; no cuenta como entrega (lib/propina-despues.ts).
  fijoOps.rows.push(...(await propinasDelRepartidor(userId)).map((x) => ({ ...x, entregas: 0, acordado: 0, sin: 0 })));
  const dias = new Map(porDia.rows.map((r) => [r.dia, r]));
  const suma = (desde: string): Resumen => porDia.rows.filter((r) => r.dia >= desde && r.dia <= H.hoy).reduce((a, r) => ({ pago: a.pago + r.pago, propinas: a.propinas + r.propinas, total: a.total + r.pago + r.propinas, viajes: a.viajes + r.viajes }), { ...CERO });
  // Los últimos 7 días, de más viejo a hoy (un día sin nada vale 0).
  const base = new Date(`${H.hoy}T12:00:00Z`);
  const siete = Array.from({ length: 7 }, (_, i) => { const d = new Date(base.getTime() - (6 - i) * 86400000).toISOString().slice(0, 10); const r = dias.get(d); return { dia: d, centavos: r ? r.pago + r.propinas : 0, hoy: d === H.hoy }; });
  const tope = Math.max(...siete.map((x) => x.centavos), 0), totalDias = siete.reduce((a, x) => a + x.centavos, 0);
  const barras = siete.map((x) => ({ ...x, pct: x.centavos > 0 && tope > 0 ? Math.max(6, Math.round((x.centavos * 100) / tope)) : 0 }));
  const cuenta = (desde: string) => {
    const en = [...fijoOps.rows, ...fijoTramos.rows].filter((r) => r.dia >= desde && r.dia <= H.hoy);
    return { e: en.reduce((a, r) => a + r.entregas, 0), a: en.reduce((a, r) => a + r.acordado, 0), s: en.reduce((a, r) => a + r.sin, 0),
      p: fijoOps.rows.filter((r) => r.dia >= desde && r.dia <= H.hoy).reduce((a, r) => a + r.propinas, 0) };
  };
  const hoyF = cuenta(H.hoy), semF = cuenta(H.lunes);
  const negocios = fuentes.rows.map((f): FuenteNegocio => {
    const mios = [...fijoOps.rows, ...fijoTramos.rows].filter((r) => r.id === f.id && r.dia >= H.lunes && r.dia <= H.hoy);
    return { id: f.id, nombre: f.nombre, entregas: mios.reduce((a, r) => a + r.entregas, 0), propinas: fijoOps.rows.filter((r) => r.id === f.id && r.dia >= H.lunes && r.dia <= H.hoy).reduce((a, r) => a + r.propinas, 0),
      acordadoCents: f.pago, periodo: f.periodo, acordadoSemanaCents: mios.reduce((a, r) => a + r.acordado, 0), sinAcuerdoSemana: mios.reduce((a, r) => a + r.sin, 0) };
  });
  return { conLibro: H.conperfil, saldo, hoy: suma(H.hoy), semana: suma(H.lunes), dias: barras, totalDias, entregasFijo: { hoy: hoyF.e, semana: semF.e, propinasHoy: hoyF.p, propinasSemana: semF.p, conAcuerdo: fuentes.rows.some((f) => f.pago != null),
      acordadoHoy: hoyF.a, acordadoSemana: semF.a, sinAcuerdoHoy: hoyF.s, sinAcuerdoSemana: semF.s },
    enCamino: enCamino.rows, fallido: fallido.rows[0] ?? null, negocios, viajes, viajesTotal, movs: movs ?? { filas: [], siguiente: null } };
}

/* Los viajes (tramos) que llevó, del más nuevo al más viejo. Al independiente: lo que su libro asentó por ese viaje (sin asiento, «por confirmar»: null);
   al fijo: nada (le paga su negocio). */
export async function viajesDe(userId: string, tope = 10): Promise<ViajeG[]> {
  if (!UUID.test(String(userId))) return [];
  const n = Math.min(Math.max(1, Math.floor(tope)), 50);
  return (await db().query<ViajeG>(
    `select l.id::text, o.number as numero, ${ISO("coalesce(l.returned_at, l.delivered_at)")} as cuando, l.status as estado, case when d.kind = 'independent' then 'tolatino' else 'negocio' end as fuente, b.name as negocio,
            case when d.kind = 'independent' then (select sum(g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind in ('delivery_pay', 'return_pay', 'cancel_pay')) end as "pagoCents",
            case when d.kind = 'independent' then coalesce((select sum(g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'tip'), 0) else 0 end as "propinaCents",
            case when d.kind = 'independent' then coalesce((select sum(-g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'clawback'), 0) else 0 end as "reclamoCents"
       from delivery_legs l join delivery_drivers d on d.id = l.driver_id join operations o on o.id = l.operation_id left join businesses b on b.id = d.business_id
      where d.user_id = $1::uuid and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days' order by coalesce(l.returned_at, l.delivered_at) desc, l.id desc limit $2`, [userId, n])).rows;
}

/* 9w-12j4 · La lista completa de viajes por cursor (la pantalla «Viajes», con «Ver más» como Movimientos): la MISMA ventana de 90 días y el MISMO filtro que
   viajesDe y viajesContados, orden (cuándo, id) descendente y cursor «cuándo con microsegundos|id». Nada se escribe; solo los del user_id de la sesión.
   Guardián viajesPaginaPorCursor. */
const SELECT_VIAJE = `l.id::text, o.number as numero, ${ISO("coalesce(l.returned_at, l.delivered_at)")} as cuando, l.status as estado, case when d.kind = 'independent' then 'tolatino' else 'negocio' end as fuente, b.name as negocio,
            case when d.kind = 'independent' then (select sum(g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind in ('delivery_pay', 'return_pay', 'cancel_pay')) end as "pagoCents",
            case when d.kind = 'independent' then coalesce((select sum(g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'tip'), 0) else 0 end as "propinaCents",
            case when d.kind = 'independent' then coalesce((select sum(-g.amount_cents)::int from driver_ledger g where g.leg_id = l.id and g.user_id = d.user_id and g.kind = 'clawback'), 0) else 0 end as "reclamoCents"`;
export async function viajesPagina(userId: string, cursor: string | null, tope = 30): Promise<{ filas: ViajeG[]; siguiente: string | null }> {
  if (!UUID.test(String(userId))) return { filas: [], siguiente: null };
  const n = Math.min(Math.max(1, Math.floor(tope)), 100);
  const c = cursor && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z\|[0-9]{1,18}$/.test(cursor) ? cursor.split("|") : null;
  const r = (await db().query<ViajeG & { k: string }>(
    `select ${SELECT_VIAJE}, to_char(coalesce(l.returned_at, l.delivered_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || l.id as k
       from delivery_legs l join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent') join operations o on o.id = l.operation_id left join businesses b on b.id = d.business_id
      where d.user_id = $1::uuid and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days'
        and ($2::timestamptz is null or (coalesce(l.returned_at, l.delivered_at), l.id) < ($2::timestamptz, $3::bigint))
      order by coalesce(l.returned_at, l.delivered_at) desc, l.id desc limit $4`, [userId, c?.[0] ?? null, c?.[1] ?? null, n + 1])).rows;
  return { filas: r.slice(0, n).map(({ k: _k, ...x }) => x), siguiente: r.length > n ? r[n - 1]!.k : null };
}

/* 9w-12i4 · «VIAJES · N» es el TOTAL de la ventana (90 días, la misma de viajesDe), no los 10 que caben en pantalla: una consulta de conteo aparte (una sola,
   con el mismo filtro que la lista; nunca se cuenta la lista ya cortada). Guardián viajesContadosSonElTotal. */
export async function viajesContados(userId: string): Promise<number> {
  if (!UUID.test(String(userId))) return 0;
  return (await db().query<{ n: number }>(
    `select count(*)::int as n from delivery_legs l join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent')
      where d.user_id = $1::uuid and l.status in ('delivered', 'returned') and coalesce(l.returned_at, l.delivered_at) >= now() - interval '90 days'`, [userId])).rows[0]?.n ?? 0;
}

/* ════════ «Cobrar ahora» ════════ */
export type VistaCobro =
  | { ok: true; monto: number; cargo: number; total: number; disponible: number; banco: string | null }
  | { ok: false; razon: "apagado" | "sin_cuenta" | "sin_instante" | "pausa" | "revision" | "minimo" | "veces" | "sin_saldo" | "otra"; msg: Bi; minimoCents?: number };
const TEXTO: Record<Exclude<Extract<VistaCobro, { ok: false }>["razon"], "minimo" | "sin_saldo" | "otra">, Bi> = {
  apagado: { es: "Esto todavía no está disponible en tu ciudad.", en: "This is not available in your city yet." },
  pausa: { es: "Tus pagos están en pausa. Escríbenos desde Ayuda.", en: "Your payouts are paused. Write to us from Help." },
  revision: EN_REVISION,
  sin_instante: { es: "Tu cuenta todavía no admite cobrar al momento. Agrega una tarjeta de débito en Cobros.", en: "Your account does not support instant cash out yet. Add a debit card in Payouts." },
  sin_cuenta: { es: "Conecta tu cuenta de pagos para cobrar.", en: "Connect your payout account to cash out." },
  veces: { es: "Ya cobraste las veces que se puede hoy. Mañana puedes otra vez, o espera el pago del lunes.", en: "You already cashed out as many times as allowed today. Try again tomorrow, or wait for Monday's payout." },
};
/* Lo máximo que puede cobrar ahora y lo que costaría, o por qué no. Un solo SELECT de driver_cobro_ahora (0274, stable: no escribe nada), que usa la MISMA
   fórmula del cargo que el disparador de driver_payouts (driver_cobro_cargo). Aquí no hay una segunda fórmula ni una escritura. Sin tarifa en su ciudad
   (sin_tarifa) es lo mismo que apagado para la persona: «Cobrar ahora» no está disponible ahí. */
export async function vistaCobrarAhora(userId: string): Promise<VistaCobro> {
  if (!UUID.test(String(userId))) return { ok: false, razon: "otra", msg: { es: "No se pudo ver. Intenta otra vez.", en: "Could not check. Try again." } };
  const s = await miSaldo(userId);
  if (!s) return { ok: false, razon: "sin_cuenta", msg: TEXTO.sin_cuenta };
  const f = (await qAcceso<{ razon: string | null; monto: number | null; cargo: number | null; disponible: string; minimo: number | null }>({ usuario: userId }, 
    `select razon, monto, cargo, disponible::text, minimo from driver_cobro_ahora($1::uuid)`, [userId])).rows[0];
  if (!f) return { ok: false, razon: "otra", msg: { es: "No se pudo ver. Intenta otra vez.", en: "Could not check. Try again." } };
  if (f.razon === "sin_saldo") return { ok: false, razon: "sin_saldo", msg: { es: "No tienes saldo disponible para cobrar ahora.", en: "You have no available balance to cash out now." } };
  if (f.razon === "minimo") return { ok: false, razon: "minimo", minimoCents: f.minimo ?? undefined, msg: { es: "Tu saldo disponible todavía no llega al mínimo para cobrar ahora.", en: "Your available balance has not reached the minimum to cash out now." } };
  const razon = f.razon === "sin_tarifa" ? "apagado" : f.razon;
  if (razon) { const t = (TEXTO as Record<string, Bi>)[razon]; return t ? { ok: false, razon: razon as keyof typeof TEXTO, msg: t } : { ok: false, razon: "otra", msg: { es: "No se pudo ver. Intenta otra vez.", en: "Could not check. Try again." } }; }
  if (f.monto == null || f.cargo == null) return { ok: false, razon: "otra", msg: { es: "No se pudo ver. Intenta otra vez.", en: "Could not check. Try again." } };
  return { ok: true, monto: f.monto, cargo: f.cargo, total: f.monto + f.cargo, disponible: Number(f.disponible), banco: s.cuenta?.banco ?? null };
}

/* ════════ Movimientos con cursor (la pantalla «Movimientos») ════════ */
export async function misMovimientos(userId: string, cursor: string | null): Promise<{ filas: Movimiento[]; siguiente: string | null }> {
  return (await movimientos({ yo: userId }, userId, cursor, 30)) ?? { filas: [], siguiente: null };
}

/* ════════ Cuenta ════════ */
/* Lo que el negocio le propone a quien trae su código, ANTES de entrar al equipo (solo con el teléfono de su sesión: otro teléfono no ve nada). */
export type InvitacionVista = { negocio: string; terminos: Terminos };
export async function invitacionConTerminos(tel: string, codigo: string): Promise<InvitacionVista | null> {
  const t = await terminosDeInvitacion(String(tel ?? ""), String(codigo ?? ""));
  if (!t) return null;
  const n = (await db().query<{ nombre: string }>(`select name as nombre from businesses where id = $1`, [t.negocio])).rows[0];
  return n ? { negocio: n.nombre, terminos: t } : null;
}
/* Su perfil de independiente (para «Dónde trabajo»): estado y vehículo. null si no tiene. */
export type PerfilRep = { estado: string; vehiculo: string | null; nombre: string };
export async function miPerfilRep(userId: string): Promise<PerfilRep | null> {
  if (!UUID.test(String(userId))) return null;
  return (await qAcceso<PerfilRep>({ usuario: userId }, `select driver_indep_visible(user_id) as estado, vehicle_kind as vehiculo, display_name as nombre from driver_profiles where user_id = $1::uuid`, [userId])).rows[0] ?? null;
}
