import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { ABIERTO, alDia, llaveOperacion, OPERACION_DELICADA, puedeAbrirCaso, rotuloReservado } from "./delicado-equipo";
import { qAcceso } from "./acceso-db";
import { DEV_NEGOCIO } from "./cobros";
import { EN_SILLA, PAGO_DE_SILLA } from "./dinero-silla";
import { pasarela } from "./pagos/pasarela";
import { esSuNegocio } from "./su-persona";

/* ADM-NEG · 360° › Dinero (Super Admin.dc.html, pestaña «din»): cobrado, retenido, devuelto y comisión (90 días); la cuenta
   de cobro (Stripe), los pagos semanales al banco y la pausa; el plan con sus facturas; los últimos cobros con tarjeta.
   Todo de lectura: las acciones están en app/admin/acciones-dinero.ts y acciones-planes.ts. */
export type Dinero = Awaited<ReturnType<typeof datosDinero>>;
export async function datosDinero(s: Staff, negocio: string) {
  const suyo = await esSuNegocio(db(), s.id, negocio);
  const [pausas, k, cta, sem, sub, fac, L] = await Promise.all([
    // Por qué están en pausa los envíos al banco: cada causa abierta con su fecha (la del equipo, además, quién y por qué).
    import("./pagos-banco").then((m) => m.pausasDe(negocio)),
    qAcceso<{ cobrado: number; retenido: number; devuelto: number; comision: number; n: number; sillas: number }>({ equipo: s.id }, /* S-118 · lo de quien renta una silla está en su cuenta: no suma en lo del negocio; se dice aparte */
      `select coalesce(sum(amount_cents) filter (where status in ('captured', 'partially_refunded', 'refunded')), 0)::int as cobrado,
              coalesce(sum(amount_cents) filter (where status = 'held'), 0)::int as retenido,
              coalesce(sum(refunded_cents), 0)::int as devuelto,
              coalesce(sum(fee_cents::bigint * (amount_cents - refunded_cents) / amount_cents) filter (where status in ('captured', 'partially_refunded')), 0)::int as comision,
              count(*) filter (where status in ('captured', 'partially_refunded', 'refunded'))::int as n,
              (select coalesce(sum(z.amount_cents), 0)::int from payments z where z.business_id = $1 and z.created_at > now() - interval '90 days' and z.status in ('captured', 'partially_refunded', 'refunded') and ${PAGO_DE_SILLA("z.operation_id")}) as sillas
         from payments p where business_id = $1 and created_at > now() - interval '90 days' and not ${PAGO_DE_SILLA("p.operation_id")}`, [negocio]),
    qAcceso<{ estado: string; banco: string | null; pide: string[]; pausado: boolean; motivo: string | null; desde: string | null; quien: string | null; sim: boolean; acct: string }>({ equipo: s.id },
      `select a.status as estado, a.bank_last4 as banco, a.requirements as pide, a.payouts_paused as pausado, a.paused_reason as motivo,
              to_char(a.paused_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, a.simulated as sim, a.stripe_account_id as acct,
              (select coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Equipo') from users u where u.id = a.paused_by) as quien
         from stripe_accounts a where a.business_id = $1`, [negocio]),
    /* Pagos semanales: lo cobrado de cada semana (lunes a domingo, hora de la ciudad) menos devoluciones y comisión sale al
       banco el martes siguiente. Las últimas 6 semanas y la que corre. */
    qAcceso<{ ini: string; martes: string; neto: number; n: number }>({ equipo: s.id }, 
      `with c as (select timezone as tz from cities where id = (select city_id from businesses where id = $1))
       select to_char(date_trunc('week', p.captured_at at time zone c.tz), 'YYYY-MM-DD') as ini,
              to_char((date_trunc('week', p.captured_at at time zone c.tz) + interval '8 days') at time zone c.tz at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as martes,
              sum(p.amount_cents - p.refunded_cents - p.fee_cents::bigint * (p.amount_cents - p.refunded_cents) / p.amount_cents)::int as neto, count(*)::int as n
         from payments p, c where p.business_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and p.captured_at > now() - interval '50 days' and not ${PAGO_DE_SILLA("p.operation_id")}
          -- 24 dic (1144) · Solo lo que le llega al dueño de hoy: ni lo cobrado con la cuenta de uno anterior ni los boletos que vendió (1247).
          and not cuenta_de_dueno_anterior($1, p.cuenta_cobro) and evt_tramo_de_hoy($1, (select evt_tramo($1, o.sent_at) from operations o where o.id = p.operation_id and p.transfer_group is not null))
        group by 1, 2 order by 1 desc limit 7`, [negocio]),
    db().query<{ estado: string; ciclo: string; precio: number | null; fin: string | null; intentos: number; desde: string; usada: boolean }>(
      `select status as estado, cycle as ciclo, price_cents as precio, failed_attempts as intentos, trial_started_at is not null as usada,
              to_char(coalesce(case status when 'trial' then trial_ends_at when 'courtesy' then courtesy_until when 'past_due' then next_attempt_at when 'ended' then ended_at else current_period_end end) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fin,
              to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde
         from subscriptions where business_id = $1`, [negocio]),
    db().query<{ id: string; kind: string; monto: number | null; at: string; intento: number | null; actor: string | null }>(
      `select e.id::text, e.kind, e.amount_cents as monto, to_char(e.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, (e.note ->> 'intento')::int as intento,
              (select coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Equipo') from users u join staff_members m on m.user_id = u.id where u.id = e.actor_id limit 1) as actor
         from subscription_events e where e.business_id = $1 and e.kind in ('charged', 'failed', 'trial_extended', 'courtesy', 'courtesy_removed', 'ended')
        order by e.at desc, e.id desc limit 12`, [negocio]),
    qAcceso<{ op: string; num: string; quien: string; monto: number; comision: number; devuelto: number; estado: string; at: string; tarjeta: string | null; disputa: string | null; silla: string | null; ref: string; tapado: boolean }>({ equipo: s.id }, 
      `select o.id::text as op, p.id::text as ref, ${OPERACION_DELICADA("o")} and not ${ABIERTO("operation", "$2", "o.id::text")} as tapado, o.number as num, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien,
              p.amount_cents as monto, coalesce((p.fee_cents::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0) - coalesce(p.service_cents, 0)::bigint * (p.amount_cents - ${DEV_NEGOCIO("p")}) / nullif(p.amount_cents, 0))::int, 0) as comision, p.refunded_cents as devuelto, p.status as estado,
              to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
              case when p.card_brand is not null and p.card_last4 is not null then upper(p.card_brand) || ' ·· ' || p.card_last4 end as tarjeta,
              (select d.status from disputes d where d.payment_id = p.id order by d.id desc limit 1) as disputa, case when ${EN_SILLA("o", "m")} then coalesce(m.display_name, '—') end as silla
         from payments p join operations o on o.id = p.operation_id join users u on u.id = p.user_id left join business_members m on m.id = o.member_id
        where p.business_id = $1 order by p.id desc limit 12`, [negocio, s.id]),
  ]);
  const rot = await rotuloReservado();
  const ahora = Date.now(), c = cta.rows[0] ?? null;
  const pagos = sem.rows.filter((w) => w.neto > 0).map((w) => {
    const t = new Date(w.martes).getTime();
    return { martes: w.martes, monto: w.neto, n: w.n, st: c?.pausado && t > ahora - 7 * 86_400_000 ? "hold" : t > ahora ? "next" : "sent" } as const;
  });
  // 9dd-8 · Lo de DoorDash de este negocio (costo, cubierto, recobrado, pendiente y la pausa); null = sin Drive en su ciudad ni pedidos con Drive: la pestaña queda como era.
  const drive = await (await import("./drive-admin")).driveDeNegocio(s, negocio);
  const tz = (await db().query<{ tz: string }>(`select zona_negocio($1) as tz`, [negocio])).rows[0]!.tz;
  return {
    tz,
    modo: c ? pasarela.modoDe(c.acct) : pasarela.modo(), // 9 dic (modo por cuenta) · el de SU cuenta
    drive,
    mayorista: await (await import("./mayoristas-admin")).mayoristaDe(negocio), // P-3 · null: no es mayorista
    congelado: (await qAcceso<{ todo: boolean; gente: string[] }>({ equipo: s.id }, `select exists (select 1 from payout_holds h where h.business_id = $1 and h.cause = 'seguridad' and h.released_at is null) or exists (select 1 from event_organizers o where o.business_id = $1 and o.pay_frozen_at is not null) as todo,
      array(select coalesce(m.display_name, '—') from business_members m where m.business_id = $1 and m.pay_frozen_at is not null order by m.id) as gente`, [negocio])).rows[0]!, // S-46 · por seguridad: el negocio, sus eventos o alguien de su equipo
    kpi: k.rows[0]!,
    cuenta: c, anteriores: await (await import("./cuenta-cobro-dueno")).cuentasAnteriores(s.id, negocio), // 24 dic (1144) · las de dueños anteriores
    pausas,
    pagos,
    sub: sub.rows[0] ?? null,
    facturas: fac.rows,
    // Seguridad · S-99 · Un cobro reservado se cuadra por su referencia y su monto: ni la persona, ni el número, ni la tarjeta, ni la hora (lib/delicado-equipo.ts).
    cobros: L.rows.map(({ tapado, ...x }) => (tapado ? { ...x, op: puedeAbrirCaso(s, "operation") ? llaveOperacion(x.op) : "", num: "", quien: rot, tarjeta: null, at: alDia(x.at), reservado: true } : { ...x, reservado: false })),
    // 30 nov (0260) · Su propio negocio: ni pausar los pagos ni tocar su plan (pagosPausar y las de Planes lo exigen). Guardián equipoNoActuaSobreSuNegocio.
    puede: suyo ? { pausar: false, planE: false, planA: false } : { pausar: s.puede("tx", "aprobar"), planE: s.puede("plan", "editar"), planA: s.puede("plan", "aprobar") },
  };
}
