import "server-only";
import { filaCuantos } from "./salud-fila";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
import { conversionFicha } from "./conversion";
import { valor } from "./config";
import { db } from "./db";
import { alDia, OPERACION_DELICADA, RESERVADO, rotuloReservado } from "./delicado-equipo";
import { RESPUESTA_MIN } from "./plazo-negocio";
import { EST_TX, motivoCierreCita, type EstTx } from "./admin-tx";
import { motivoCxNegTexto } from "./pedido-cancelar-comun";
import { citasSinTope } from "./plan";
import { ZONA_CASA } from "./zona";
import { cargosQuitadosSql } from "./reparto-comun";

/* 9n-18 · Negocio 360° › Operación (Super Admin.dc.html, tab 'oper'): cómo trabaja el negocio con lo que le piden. Arriba, 90 días: operaciones,
   cuánto acepta de lo que le piden, en cuánto responde (promedio) y cuántas se cancelaron o no se dieron; 30 días: vistas, contactos (toques en
   su ficha), pedidos o citas y la conversión; las vistas de 7 días; lo que tocan en su ficha; si es Free, lo que le queda del mes. Abajo, sus
   operaciones de 90 días por tipo, de a 8 con cursor, cada una a Transacciones (en una reservada, sin su número, su persona ni su monto, y sin a dónde ir: OPERACION_DELICADA). Lee, no escribe; cifras desde la base (índices por negocio). */
export type FilaOper = { id: string; num: string; k: string; st: EstTx; quien: string; at: string; reservado: boolean; total: number | null; desde: boolean; hasta: number | null; noLlego: boolean; mat: number | null; como: import("./pago-local").ComoPago | null };
export type Oper360 = {
  k90: { ops: number; acepta: number | null; resp: number | null; canc: number; noLlego: number }; // noLlego: citas en que el negocio no llegó (lo marcó el cliente)
  k30: { vistas: number; contactos: number; ops: number; conv: number | null /* null = pocas personas la vieron (lib/conversion.ts) */; vieron: number; pidieron: number };
  dias: { d: string; n: number }[]; toques: { k: string; n: number }[]; free: { quedan: number; cap: number; soloPedidos: boolean } | null;
  cuenta: Record<string, number>; filas: FilaOper[]; siguiente: string | null;
  cx: CxNeg360; tz: string;
  sal: { espera: number; faltas: number; fila: number } | null; // DO-3 · solo Doctores, y solo conteos: quién espera una hora ahora y las faltas marcadas en 90 días
  plazoCita: number | null; // 23 dic · horas para contestar una cita (booking_policies.expires_h, 1 a 48); null = sin reglas de citas
  plazoMin: number; // si son 24 o más (de reloj), las que siempre tiene con el local abierto (plazo_min_abierto_h)
};
/* BX (12 dic) · Las cancelaciones de pedidos YA aceptados que hizo el negocio: su tasa de 30 días (derivada en la base: tasa_cancelacion_negocio, 0433;
   nunca se guarda ni se edita) y las últimas 10 con su motivo, en qué estado estaba, si tenía DoorDash o repartidor propio y quién lo hizo. */
export type FilaCxNeg = { num: string; k: string; m: { es: string; en: string }; etapa: string | null; drive: boolean; rep: boolean; quien: string; at: string; reservado: boolean };
export type CxNeg360 = { aceptados: number; cancelados: number; tasa: number; citas: number; filas: FilaCxNeg[] }; // citas: citas y visitas aceptadas (ya sumadas en aceptados)
const SOLTADO = `o.status = 'cancelled' and o.cancelled_by = 'business' and o.details ? 'cxNeg'`;
/* 23 dic (admin-avisos-5) · También citas y visitas. El motivo de Salud y Profesionales no sale (como en su línea de tiempo). */
export async function cancelacionesNegocio(id: string): Promise<CxNeg360> {
  const [T, L, C, CL, H, HL] = await Promise.all([
    db().query<{ aceptados: number; cancelados: number }>(`select aceptados, cancelados from tasa_cancelacion_negocio($1, 30)`, [id]),
    db().query<{ res: boolean; num: string; reason: string; reason_text: string | null; stage: string | null; had_drive: boolean; had_driver: boolean; quien: string; at: string; dia: string }>(
      `select ${OPERACION_DELICADA("o")} as res, o.number as num, case when o.cancel_reason = 'sin_pago' then 'sin_pago' else x.reason end as reason, case when o.cancel_reason is distinct from 'sin_pago' then x.reason_text end as reason_text, x.stage, x.had_drive, x.had_driver,
              coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), ''), '—') as quien,
              to_char(x.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(x.created_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia
         from order_business_cancellations x join operations o on o.id = x.operation_id left join users u on u.id = x.actor_id
        where x.business_id = $1 order by x.created_at desc limit 10`, [id]),
    db().query<{ aceptados: number; cancelados: number }>(
      `select count(*)::int as aceptados, count(*) filter (where status = 'cancelled' and cancelled_by = 'business')::int as cancelados
         from operations where business_id = $1 and kind in ('appointment', 'visit') and confirmed_at is not null and sent_at >= now() - interval '30 days'`, [id]),
    db().query<{ res: boolean; num: string; k: string; razon: string | null; motivo: string | null; rub: string | null; quien: string; at: string; dia: string }>(
      `select ${OPERACION_DELICADA("o")} as res, o.number as num, o.kind as k, o.cancel_reason as razon, o.details->>'motivoNeg' as motivo, o.details->>'rubro' as rub,
              coalesce((select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), '') from operation_events e join users u on u.id = uuid_o_nulo(e.actor_id)
                         where e.operation_id = o.id and e.kind in ('cancelled', 'vis_biz_cx') order by e.at desc, e.id desc limit 1), '—') as quien,
              to_char(o.cancelled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(o.cancelled_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia
         from operations o where o.business_id = $1 and o.kind in ('appointment', 'visit') and o.status = 'cancelled' and o.cancelled_by = 'business' and o.confirmed_at is not null
        order by o.cancelled_at desc limit 10`, [id]),
    // TIE-0 · S4 · Los apartados que la tienda soltó ya confirmados (details.cxNeg). «Lo pidió el cliente» se ve en la lista y no cuenta en su tasa.
    db().query<{ aceptados: number; cancelados: number }>(
      `select count(*)::int as aceptados, count(*) filter (where ${SOLTADO} and cancel_reason <> 'cliente_pidio')::int as cancelados
         from operations o where o.business_id = $1 and o.kind = 'hold' and o.confirmed_at is not null and o.sent_at >= now() - interval '30 days'`, [id]),
    db().query<{ res: boolean; num: string; m: string; t: string | null; quien: string; at: string; dia: string }>(
      `select ${OPERACION_DELICADA("o")} as res, o.number as num, o.details->'cxNeg'->>'m' as m, o.details->'cxNeg'->>'t' as t,
              coalesce((select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), '') from operation_events e join users u on u.id = uuid_o_nulo(e.actor_id)
                         where e.operation_id = o.id and e.kind = 'cancelled' order by e.at desc, e.id desc limit 1), '—') as quien,
              to_char(o.cancelled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(o.cancelled_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia
         from operations o where o.business_id = $1 and o.kind = 'hold' and ${SOLTADO} order by o.cancelled_at desc limit 10`, [id]),
  ]);
  const t = T.rows[0], c = C.rows[0]!, h = H.rows[0]!, aceptados = (t?.aceptados ?? 0) + c.aceptados + h.aceptados, cancelados = (t?.cancelados ?? 0) + c.cancelados + h.cancelados;
  const filas: FilaCxNeg[] = [
    ...L.rows.map((r) => ({ num: r.res ? "" : r.num, k: "order", m: r.res ? { ...RESERVADO } : motivoCxNegTexto(r.reason, r.reason_text), etapa: r.stage, drive: r.had_drive, rep: r.had_driver, quien: r.quien, at: r.res ? alDia(r.dia) : r.at, reservado: r.res })),
    ...CL.rows.map((r) => ({ num: r.res ? "" : r.num, k: r.k, m: r.res ? { ...RESERVADO } : motivoCierreCita(r.razon, r.motivo, r.rub), etapa: null, drive: false, rep: false, quien: r.quien, at: r.res ? alDia(r.dia) : r.at, reservado: r.res })),
    ...HL.rows.map((r) => ({ num: r.res ? "" : r.num, k: "hold", m: r.res ? { ...RESERVADO } : motivoCxNegTexto(r.m, r.t), etapa: null, drive: false, rep: false, quien: r.quien, at: r.res ? alDia(r.dia) : r.at, reservado: r.res })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, 10);
  return { aceptados, cancelados, tasa: aceptados ? Math.round((1000 * cancelados) / aceptados) / 10 : 0, citas: c.aceptados, filas };
}
export const GRUPOS_OPER: Record<string, string[]> = {
  ped: ["order", "market_order"], cita: ["appointment", "visit", "enrollment", "party", "trip"], rsv: ["table", "night", "private_event"], bol: ["tickets"], apt: ["hold", "rental", "plan"],
};
const POR = 8;

export async function operacion360(id: string, grupo: string, antes: string | null): Promise<Oper360> {
  const kinds = GRUPOS_OPER[grupo] ?? null, cur = antes && /^\d{1,18}$/.test(antes) ? antes : null;
  const [K, D, T, F, C, L, X, V, P] = await Promise.all([
    db().query<{ ops: number; acepta: number | null; resp: number | null; canc: number; noLlego: number; ops30: number; vistas: number; contactos: number }>(
      `select count(*)::int as ops,
              round(100.0 * count(*) filter (where o.confirmed_at is not null) / nullif(count(*) filter (where o.confirmed_at is not null or o.status in ('declined', 'expired')), 0))::int as acepta,
              round(avg(${RESPUESTA_MIN}) filter (where o.answered_at is not null and o.answered_at >= o.sent_at))::int as resp,
              count(*) filter (where o.status in ('cancelled', 'expired') or o.status_detail = 'noshow')::int as canc,
              count(*) filter (where o.status = 'cancelled' and o.cancel_reason in ('no_llego', 'nadie_vino'))::int as "noLlego",
              count(*) filter (where o.sent_at > now() - interval '30 days')::int as ops30,
              (select coalesce(sum(n), 0)::int from business_views_daily where business_id = $1 and day > (now() at time zone zona_negocio($1))::date - 30) as vistas,
              (select count(*)::int from contact_taps where business_id = $1 and at > now() - interval '30 days') as contactos
         from operations o where o.business_id = $1 and o.sent_at > now() - interval '90 days' and not (o.kind = 'tickets' and o.pay_mode = 'none')`, [id]),
    db().query<{ d: string; n: number }>(
      `select g::date::text as d, coalesce(v.n, 0)::int as n from generate_series((now() at time zone zona_negocio($1))::date - 6, (now() at time zone zona_negocio($1))::date, interval '1 day') g
         left join business_views_daily v on v.business_id = $1 and v.day = g::date order by g`, [id]),
    db().query<{ k: string; n: number }>(`select kind as k, count(*)::int as n from contact_taps where business_id = $1 and at > now() - interval '30 days' group by kind order by n desc limit 6`, [id]),
    db().query<{ plan: string; tz: string; cap: number; usados: number; cat: string | null; pedidos: boolean }>(
      `select coalesce(s.plan, 'free') as plan, c.timezone as tz, b.category_id as cat, 'pedidos' = any(b.modules_on) as pedidos, cfg_int('free_ops_cap') as cap,
              (select count(*)::int from operations o where o.business_id = b.id and o.kind <> 'table' and o.free_quota_month = to_char(now() at time zone c.timezone, 'YYYY-MM')) as usados
         from businesses b join cities c on c.id = b.city_id left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [id]),
    db().query<{ k: string; n: number }>(
      `select o.kind as k, count(*)::int as n from operations o where o.business_id = $1 and o.sent_at > now() - interval '90 days' and not (o.kind = 'tickets' and o.pay_mode = 'none') group by o.kind`, [id]),
    db().query<FilaOper & { quien: string; dia: string }>(
      `select o.id::text, ${OPERACION_DELICADA("o")} as reservado, o.number as num, o.kind as k, ${EST_TX} as st,
              coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1) || '.', '')), ''), 'Cliente') as quien,
              to_char(o.sent_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, to_char(o.sent_at at time zone zona_ciudad(o.city_id), 'YYYY-MM-DD') as dia, case when ${OPERACION_DELICADA("o")} then null when o.details->>'rubro' = 'salud' or (o.kind = 'appointment' and (select b.category_id from businesses b where b.id = o.business_id) = 'NEG-SALUD') then 0 else coalesce(coalesce(${CITA_APROBADO("o")}, case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end), 0) - ${cargosQuitadosSql("o")} end as total, (not ${OPERACION_DELICADA("o")} and ${CITA_DESDE("o")}) as desde, case when not ${OPERACION_DELICADA("o")} then ${CITA_HASTA("o")} end as hasta, o.local_paid as como,
              coalesce(o.status = 'cancelled' and o.cancel_reason in ('no_llego', 'nadie_vino'), false) as "noLlego",
              case when o.kind = 'enrollment' and not ${OPERACION_DELICADA("o")} then coalesce(o.deposit_cents, 0) end as mat -- D8 · de una clase, por la app solo pasa la matrícula
         from operations o left join users u on u.id = o.user_id
        where o.business_id = $1 and o.sent_at > now() - interval '90 days' and not (o.kind = 'tickets' and o.pay_mode = 'none')
          and ($2::text[] is null or o.kind = any($2::text[])) and ($3::bigint is null or o.id < $3::bigint)
        order by o.id desc limit ${POR + 1}`, [id, kinds, cur]),
    cancelacionesNegocio(id),
    conversionFicha(id),
    db().query<{ h: number }>(`select expires_h as h from booking_policies where business_id = $1`, [id]),
  ]);
  // DO-3 · Doctores: solo cuántas; quiénes son no se le enseña al equipo.
  const sal = F.rows[0]?.cat !== "NEG-SALUD" ? null : {
    espera: (await (await import("./salud-espera")).esperasDelConsultorio(id)).reduce((n, x) => n + x.n, 0),
    fila: await filaCuantos(id),
    faltas: (await db().query<{ n: number }>(`select count(*)::int as n from operations o where o.business_id = $1 and o.kind = 'appointment' and o.status_detail = 'noshow' and o.sent_at > now() - interval '90 days'`, [id])).rows[0]!.n,
  };
  const k = K.rows[0]!, f = F.rows[0], cuenta: Record<string, number> = { all: 0 };
  for (const x of C.rows) { cuenta.all! += x.n; for (const [g, ks] of Object.entries(GRUPOS_OPER)) if (ks.includes(x.k)) cuenta[g] = (cuenta[g] ?? 0) + x.n; }
  const mas = L.rows.length > POR, pag = L.rows.slice(0, POR), rot = await rotuloReservado();
  // Seguridad · S-99 · Donde se mira UN negocio, lo reservado va sin la persona y sin su número.
  const filas = pag.map(({ dia, ...y }) => (y.reservado ? { ...y, at: dia } : y)).map((x) => (x.reservado ? { ...x, id: "", num: "", quien: rot, at: alDia(x.at) } : x));
  return {
    k90: { ops: k.ops, acepta: k.acepta, resp: k.resp, canc: k.canc, noLlego: k.noLlego },
    k30: { vistas: k.vistas, contactos: k.contactos, ops: k.ops30, conv: V.conv, vieron: V.vieron, pidieron: V.pidieron },
    dias: D.rows, toques: T.rows, free: f && f.plan !== "pro" && !(citasSinTope(f.cat) && !f.pedidos) ? { quedan: Math.max(0, f.cap - f.usados), cap: f.cap, soloPedidos: citasSinTope(f.cat) } : null,
    cuenta, filas, siguiente: mas ? pag.at(-1)!.id : null, sal, cx: X, tz: f?.tz ?? ZONA_CASA, plazoCita: P.rows[0]?.h ?? null, plazoMin: await valor("plazo_min_abierto_h"),
  };
}
