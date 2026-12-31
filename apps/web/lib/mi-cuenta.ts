import "server-only";
import { PLAN_COBRO_SQL } from "./planes";
import { qAcceso, txAcceso } from "./acceso-db";
import { FOTO_ITEM, FOTO_NEG } from "./foto-se-ve";
import { QUEDA_PRECIO } from "./fotos-privadas";
import { vencerCitas } from "./citas-flujo";
import { db } from "./db";
import { sinBloqueos } from "./comunidad";
import { COBRO_SQL, type Cobro } from "./como-se-pago";
import { MERC_REAL_SQL } from "./merc-real";
import { misPlatosGuardados } from "./platos-guardados";
import { vencer } from "./pedidos";
import { vencerMesas } from "./reservas";
import { EN_PAUSA } from "./visitas-inm";
import { CONTROL_OK, NOVEDAD_CONTROL_OK, SUBS_A_LA_VISTA } from "./visible-publico";
import { ESTADO_SOL } from "./solicitante";
import { A_DOMICILIO } from "./ayuda-etapa";
import { cargosQuitadosSql, totalPagaSql } from "./reparto-comun";

/* Mi cuenta (diseño «To'Latino Mi cuenta»: homeV, ordersV, citasV): lo de la persona, del servidor. Fechas al navegador en
   ISO con Z y la zona de la ciudad para mostrarlas. Listas con cursor (sent_at, id). Solo lo de quien pregunta. */
type Bi = { es: string; en: string };
const ISO = (x: string) => `to_char((${x}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const FOTO = FOTO_NEG("b");

/* ── Pedidos ── */
export type FiltroPed = "todo" | "curso" | "hechos" | "cx";
export type EstPed = "curso" | "camino" | "hecho" | "dev" | "cx" | "no" | "exp";
export type MiPedido = { num: string; biz: string; bname: string; foto: string | null; plato: string | null /* la foto del primer plato que la tiene */; mode: "pickup" | "delivery"; st: EstPed; total: number; at: string; tz: string; mes: string; items: string[]; nItems: number; rev: boolean; merc: boolean; para: string | null /* P-2 · la fecha de un encargo (AAAA-MM-DD) */; otro: boolean /* F-1 · esa fecha es de un pedido para otro día, no de un encargo */; pm: string /* pay_mode */; cobro: Cobro; aceptado: boolean; may: boolean /* al por mayor */; real: number | null /* mercado: el total ya pesado */ };
const EST_PED = `case when o.status in ('pending', 'confirmed') and coalesce(o.stage, '') not in ('delivered', 'picked_up') then (case when o.stage = 'on_the_way' then 'camino' else 'curso' end)
  when o.status = 'done' and o.status_detail = 'devuelto' then 'dev' when o.status = 'done' or o.stage in ('delivered', 'picked_up') then 'hecho' when o.status = 'declined' then 'no' when o.status = 'expired' then 'exp' else 'cx' end`;
const F_PED: Record<FiltroPed, string> = {
  todo: "true", curso: `(${EST_PED}) in ('curso', 'camino')`, hechos: `(${EST_PED}) in ('hecho', 'dev')`, cx: `(${EST_PED}) in ('cx', 'no', 'exp')`,
};
export async function misPedidos(userId: string, f: FiltroPed, antes: string | null, lang: "es" | "en") {
  await vencer({ userId });
  const cur = antes && /^\d{1,18}$/.test(antes) ? antes : null;
  const [L, n] = await Promise.all([
    // A-2 · D1 · Cómo se paga sale de los cobros (payments tiene RLS: quién pide, declarado), en la misma consulta de la página.
    txAcceso({ usuario: userId }, (t) => t.query<MiPedido>(
      `select o.number as num, o.business_id as biz, b.name as bname, ${FOTO} as foto, coalesce(o.mode, 'pickup') as mode, ${EST_PED} as st, case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end - ${cargosQuitadosSql("o")} as total,
              ${ISO("o.sent_at")} as at, c.timezone as tz, to_char(o.sent_at at time zone c.timezone, 'YYYY-MM') as mes,
              coalesce((select array_agg(case when l.qty > 1 then l.qty || ' × ' else '' end || coalesce(linea_nombre(l.item_id, l.name, l.operation_id)->>$4, linea_nombre(l.item_id, l.name, l.operation_id)->>'es') order by l.id) from operation_lines l where l.operation_id = o.id), '{}') as items,
              (select f.u from (select l.id, ${FOTO_ITEM("i")} as u from operation_lines l join items i on i.id = l.item_id where l.operation_id = o.id and ${CONTROL_OK("i")}) f where f.u is not null order by f.id limit 1) as plato,
              (select coalesce(sum(l.qty), 0)::int from operation_lines l where l.operation_id = o.id) as "nItems",
              exists (select 1 from reviews r where r.business_id = o.business_id and r.user_id = o.user_id and r.status <> 'removed') as rev, o.id::text as k, o.kind = 'market_order' as merc,
              (select e.fecha::text from operation_encargos e where e.operation_id = o.id) as para, exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase in ('apertura', 'fogon', 'semana', 'parada')) as otro,
              o.pay_mode as pm, ${COBRO_SQL} as cobro, o.status = 'confirmed' as aceptado, o.mayoreo as may, ${MERC_REAL_SQL} as real
         from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
        where o.user_id = $1 and o.kind in ('order', 'market_order') and ${F_PED[f]} and ($2::bigint is null or o.id < $2::bigint)
        order by o.id desc limit $3`, [userId, cur, 31, lang])),
    db().query<{ todo: number; curso: number; hechos: number; cx: number }>(
      `select count(*)::int as todo, count(*) filter (where ${F_PED.curso})::int as curso, count(*) filter (where ${F_PED.hechos})::int as hechos, count(*) filter (where ${F_PED.cx})::int as cx
         from operations o where o.user_id = $1 and o.kind in ('order', 'market_order')`, [userId]),
  ]);
  const rows = L.rows as (MiPedido & { k: string })[], mas = rows.length > 30;
  return { filas: rows.slice(0, 30).map(({ k: _k, ...x }) => x), sig: mas ? rows[29]!.k : null, n: n.rows[0]! };
}
export type MisPedidos = Awaited<ReturnType<typeof misPedidos>>;

/* ── Citas y reservas (hoy: mesas; las citas de belleza, salud y autos llegan con sus fases) ── */
export type EstMesa = "pend" | "alt" | "ok" | "in" | "taller" | "espera" | "listo" | "rev" | "done" | "nadie" | "nos" | "no" | "exp" | "sm" | "cx"; // sm (22 dic): una cita que se cerró sin que nadie la marcara · 21 dic (Auto D-3, cambio 23): taller · espera · listo = el carro en el taller · 27 dic: rev = terminaron en tu casa (o donde está tu carro) y falta que lo confirmes; nadie = fueron y no había nadie. «En el taller» y «Pasa por tu carro» son solo del carro que está en el local
export type MiReserva = { num: string; biz: string; bname: string; foto: string | null; st: EstMesa; at: string; tz: string; dia: number; p: number; area: string; rev: boolean; up: boolean;
  cita: boolean; decide: boolean /* su seguro no se acepta: falta que la persona escoja */; plan: boolean; svc: { es: string; en: string } | null; con: string | null; fiesta: boolean; viaje: boolean; noche: boolean; privado: boolean }; // noche (4nc): N-… · cita (Belleza): el servicio y con quién · fiesta (4v): F-… · viaje (4y): V-…
const EN_LOCAL = `(coalesce(o.details->>'rubro', '') = 'auto' and coalesce(o.details->>'dom', '') <> 'true')`;
const EST_MESA = `case when o.status = 'pending' then 'pend' when o.status = 'change_proposed' then 'alt' when o.status = 'confirmed' then (case when o.status_detail in ('seated', 'live') then 'in' when o.kind = 'appointment' and o.status_detail in ('in', 'work') then (case when ${EN_LOCAL} then 'taller' else 'in' end) when o.kind = 'appointment' and o.status_detail in ('est', 'xtra') then 'espera' when o.kind = 'appointment' and o.status_detail = 'ready' then (case when ${EN_LOCAL} then 'listo' else 'rev' end) else 'ok' end)
  when o.status = 'done' then (case when o.status_detail = 'noshow' then (case when o.kind = 'appointment' and ${A_DOMICILIO} then 'nadie' else 'nos' end) else 'done' end) when o.status = 'declined' then 'no' when o.status = 'expired' and o.status_detail = 'sinmarcar' then 'sm' when o.status = 'expired' then 'exp' else 'cx' end`;
/* 21 dic (Auto D-3, cambio 23) · Un carro que duerme en el taller (cita de ayer, hoy en trabajo) sigue en «próximas» mientras esté en el taller, no cae a «pasadas». */
const UP_MESA = `(o.status in ('pending', 'change_proposed', 'confirmed') and ((o.scheduled_at at time zone c.timezone)::date >= (now() at time zone c.timezone)::date
  or (o.kind = 'appointment' and o.status = 'change_proposed') -- espera su respuesta a otra hora, aunque el día pedido ya pasó
  or (o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('in', 'est', 'work', 'xtra', 'ready'))))`;
export async function misReservas(userId: string, f: "up" | "past", antes: string | null) {
  await Promise.all([vencerMesas({ userId }), vencerCitas({ userId }), import("./fiestas-reservas").then((F) => F.barrerFiestas({ userId })), import("./viajes").then((V) => V.barrerViajes({ userId })), import("./noche-reservas").then((N) => N.vencerNoche({ userId })), import("./inscripciones").then((I) => I.vencerInsc({ userId })), import("./visitas-inm").then((V) => V.barrerVisitas({ userId })), import("./evento-privado").then((E) => E.vencerEvp({ userId }))]);
  const cur = antes && /^\d{1,18}$/.test(antes) ? antes : null;
  const [L, n] = await Promise.all([
    db().query<MiReserva & { k: string }>(
      `select o.number as num, o.business_id as biz, b.name as bname, ${FOTO} as foto, ${EST_MESA} as st, ${ISO("o.scheduled_at")} as at, c.timezone as tz,
              ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int as dia, o.party_size as p, o.details ? 'plan' as plan, coalesce(o.details->>'area', 'salon') as area,
              exists (select 1 from reviews r where r.business_id = o.business_id and r.user_id = o.user_id and r.status <> 'removed') as rev, ${UP_MESA} as up, o.id::text as k,
              o.kind in ('appointment', 'party', 'trip', 'night', 'private_event') as cita, o.kind = 'party' as fiesta, o.kind = 'trip' as viaje, o.kind = 'night' as noche, o.kind = 'private_event' as privado, (o.kind = 'appointment' and o.status = 'pending' and coalesce(o.status_detail, '') = 'seg') as decide, case when o.kind = 'private_event' then jsonb_build_object('es', 'Evento privado', 'en', 'Private event') else o.details->'svc' end as svc, (select split_part(m.display_name, ' ', 1) from business_members m where m.id = o.member_id) as con
         from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
        where o.user_id = $1 and o.kind in ('table', 'appointment', 'party', 'trip', 'night', 'private_event') and (${f === "up" ? UP_MESA : `not ${UP_MESA}`}) and ($2::bigint is null or o.id < $2::bigint)
        order by ${f === "up" ? "o.scheduled_at asc, o.id desc" : "o.id desc"} limit 31`, [userId, f === "up" ? null : cur]),
    db().query<{ up: number; past: number }>(
      `select count(*) filter (where ${UP_MESA})::int as up, count(*) filter (where not ${UP_MESA})::int as past
         from operations o join cities c on c.id = o.city_id where o.user_id = $1 and o.kind in ('table', 'appointment', 'party', 'trip', 'night', 'private_event')`, [userId]),
  ]);
  const mas = f === "past" && L.rows.length > 30;
  return { filas: L.rows.slice(0, 30).map(({ k: _k, ...x }) => x), sig: mas ? L.rows[29]!.k : null, n: n.rows[0]! };
}
export type MisReservas = Awaited<ReturnType<typeof misReservas>>;

/* ── Resumen (USR-HOME) ── */
/* 6j · «Tu semana» también con tus boletos (por fecha, cuántos tienes), tus RSVP y tu evento privado confirmado. `ten` = el nombre del evento
   en inglés (el de lo demás es el del negocio). */
export type Agenda = { kind: "ped" | "mesa" | "cita" | "iv" | "bol" | "rsvp" | "evp"; at: string; tz: string; dia: number; t: string; ten: string | null; biz: string; st: string; href: string; extra: number };
/* 24 dic (Doctores · DO-3) · «Ocultar lo de Doctores en Mi cuenta» (Privacidad; users.health_hidden): la portada no enseña sus citas, pedidos, eventos ni mensajes con consultorios (una entrevista de trabajo sí: no es salud). Lo decide la base: el nombre ni sale de aquí. Lo que espera
   una respuesta sale sin nombre («salc», «salm») y lleva a Reservas o a Mensajes. */
const OCULTO = `(b.category_id = 'NEG-SALUD' and (select health_hidden from users where id = $1))`;
export async function resumen(userId: string) {
  await Promise.all([vencer({ userId }), vencerMesas({ userId }), vencerCitas({ userId })]);
  const q = db();
  const [ag, pend, mes, cnt, taller] = await Promise.all([
    // Tu semana: pedidos en curso, reservaciones y citas de los próximos 7 días y entrevistas. Las citas, con los mismos estados de /cuenta/citas (EST_MESA y
    // UP_MESA); su título lleva el servicio (t en español, ten en inglés).
    q.query<Agenda>(
      `(select 'ped' as kind, case when e.fecha is null then ${ISO("o.sent_at")} else ${ISO("o.scheduled_at + make_interval(mins => o.extra_min)")} end as at, c.timezone as tz, coalesce(e.fecha - (now() at time zone c.timezone)::date, 0)::int as dia, b.name as t, null::text as ten, o.business_id as biz, ${EST_PED} as st, case o.kind when 'market_order' then '/mercado/' when 'hold' then '/apartado/' else '/pedido/' end || o.number as href, case when e.clase in ('apertura', 'fogon', 'semana', 'parada') then 1 else 0 end as extra
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id left join operation_encargos e on e.operation_id = o.id
         where o.user_id = $1 and not ${OCULTO} and (o.kind in ('order', 'market_order') or o.kind = 'hold' and e.fecha is not null) and o.status in ('pending', 'confirmed') and coalesce(o.stage, '') not in ('delivered', 'picked_up')
           and (e.fecha is null or e.fecha < (now() at time zone c.timezone)::date + 8) order by o.id desc limit 3)
       union all
       (select 'mesa', ${ISO("o.scheduled_at")}, c.timezone, ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int, b.name, null, o.business_id, ${EST_MESA},
               '/reserva/' || o.number, o.party_size
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
         where o.user_id = $1 and not ${OCULTO} and o.kind = 'table' and ${UP_MESA} and o.scheduled_at < now() + interval '8 days' order by o.scheduled_at limit 6)
       union all
       (select 'cita', ${ISO("o.scheduled_at")}, c.timezone, ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int,
               concat_ws(' · ', b.name, o.details->'svc'->>'es'), concat_ws(' · ', b.name, coalesce(nullif(o.details->'svc'->>'en', ''), o.details->'svc'->>'es')), o.business_id, ${EST_MESA},
               '/cita/' || o.number, (o.status = 'pending' and coalesce(o.status_detail, '') = 'seg')::int
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
         where o.user_id = $1 and not ${OCULTO} and o.kind = 'appointment' and ${UP_MESA} and o.scheduled_at < now() + interval '8 days' order by o.scheduled_at limit 6)
       union all
       (select 'iv', ${ISO("a.interview_at")}, c.timezone, ((a.interview_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int, b.name, null, a.business_id,
               case when a.interview_confirmed then 'ok' else 'pend' end, '/solicitud/' || a.number, 0
          from job_applications a join businesses b on b.id = a.business_id join cities c on c.id = a.city_id
         where a.user_id = $1 and a.status = 'interview' and a.interview_at > now() and a.interview_at < now() + interval '8 days' order by a.interview_at limit 3)
       union all
       (select 'bol', ${ISO("d.starts_at")}, c.timezone, (d.local_date - (now() at time zone c.timezone)::date)::int, e.title->>'es', nullif(e.title->>'en', ''), e.business_id, 'ok', '/cuenta/boletos', count(*)::int
          from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = t.event_id join businesses b on b.id = e.business_id join cities c on c.id = d.city_id
         where t.holder_user_id = $1 and not ${OCULTO} and t.status = 'valid' and d.status = 'scheduled' and d.ends_at > now() and d.starts_at < now() + interval '8 days'
         group by d.id, d.starts_at, c.timezone, d.local_date, e.title, e.business_id order by d.starts_at limit 4)
       union all
       (select 'rsvp', ${ISO("d.starts_at")}, c.timezone, (d.local_date - (now() at time zone c.timezone)::date)::int, e.title->>'es', nullif(e.title->>'en', ''), e.business_id, 'ok', '/eventos/' || e.slug || '?fecha=' || d.id, r.party::int
          from rsvps r join event_dates d on d.id = r.event_date_id join events e on e.id = r.event_id join businesses b on b.id = e.business_id join cities c on c.id = d.city_id
         where r.user_id = $1 and not ${OCULTO} and r.status = 'going' and d.status = 'scheduled' and d.ends_at > now() and d.starts_at < now() + interval '8 days' order by d.starts_at limit 3)
       union all
       (select 'evp', ${ISO("o.scheduled_at")}, c.timezone, ((o.scheduled_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int, b.name, null, o.business_id, 'ok', '/privado/' || o.number, o.party_size
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
         where o.user_id = $1 and not ${OCULTO} and o.kind = 'private_event' and o.status = 'confirmed' and o.scheduled_at > now() and o.scheduled_at < now() + interval '8 days' order by o.scheduled_at limit 2)`, [userId]),
    // Pendiente de ti: respuestas que esperan a la persona y reseñas por escribir (lo terminado en 14 días, sin reseña).
    // Seguridad · S-02 · chat_threads tiene RLS: la persona, lo suyo.
    qAcceso<{ kind: "alt" | "iv" | "esp" | "rev" | "msg" | "salc" | "salm"; t: string; biz: string; href: string; at: string; tz: string; extra: string | null }>({ usuario: userId },
      `(select 'alt' as kind, b.name as t, o.business_id as biz, case o.kind when 'appointment' then '/cita/' else '/reserva/' end || o.number as href, ${ISO("o.scheduled_at")} as at, c.timezone as tz, case when o.status = 'pending' then 'seg' end as extra
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id where o.user_id = $1 and not ${OCULTO} and o.kind in ('table', 'appointment') and (o.status = 'change_proposed' or o.kind = 'appointment' and o.status = 'pending' and o.status_detail = 'seg') order by o.scheduled_at limit 3)
       union all
       (select 'salc', '', '', '/cuenta/citas', '', '', null from operations o join businesses b on b.id = o.business_id where o.user_id = $1 and ${OCULTO} and o.kind = 'appointment' and (o.status = 'change_proposed' or o.status = 'pending' and o.status_detail = 'seg') limit 1)
       union all
       (select 'salm', '', '', '/cuenta/mensajes', '', '', null from chat_threads t join businesses b on b.id = t.business_id where t.user_id = $1 and ${OCULTO} and t.user_unread > 0 limit 1)
       union all
       (select 'iv', b.name, a.business_id, '/solicitud/' || a.number, ${ISO("a.interview_at")}, c.timezone, j.title->>'es'
          from job_applications a join businesses b on b.id = a.business_id join cities c on c.id = a.city_id join job_postings j on j.id = a.job_id
         where a.user_id = $1 and a.status = 'interview' and not a.interview_confirmed and a.interview_at > now() limit 3)
       union all
       (select 'msg', b.name, t.business_id, '/cuenta/mensajes/' || t.business_id || '?de=msj', ${ISO("t.last_at")}, c.timezone,
              case when t.last_from <> 'system' then t.last_text when (select lang from users where id = $1) = 'en' then split_part(t.last_text, ' · ', 2) else split_part(t.last_text, ' · ', 1) end
          from chat_threads t join businesses b on b.id = t.business_id join cities c on c.id = b.city_id where t.user_id = $1 and not ${OCULTO} and t.user_unread > 0 order by t.last_at desc limit 3)
       union all
       (select 'esp', b.name, o.business_id, case o.kind when 'appointment' then '/cita/' else '/reserva/' end || o.number, ${ISO("o.scheduled_at")}, c.timezone, case when o.kind = 'table' then o.party_size::text end
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id where o.user_id = $1 and not ${OCULTO} and o.kind in ('table', 'appointment') and o.status = 'pending' and coalesce(o.status_detail, '') <> 'seg' order by o.scheduled_at limit 3)
       union all
       (select distinct on (o.business_id) 'rev', b.name, o.business_id, case o.kind when 'appointment' then '/cita/' || o.number else '/n/' || o.business_id || '/resena' end, ${ISO("coalesce(o.done_at, o.updated_at)")}, c.timezone, o.kind
          from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
         where o.user_id = $1 and not ${OCULTO} and o.kind in ('order', 'table', 'appointment') and o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow' and coalesce(o.done_at, o.updated_at) > now() - interval '14 days'
           and not exists (select 1 from reviews r where r.business_id = o.business_id and r.user_id = $1 and r.status <> 'removed')
         order by o.business_id, o.id desc limit 3)`, [userId]),
    // Tu apoyo al barrio · este mes (mes de la ciudad de la persona).
    q.query<{ gasto: number; negocios: number; pedidos: number; reservas: number; resenas: number }>(
      `with m as (select date_trunc('month', now() at time zone coalesce((select c.timezone from users u join cities c on c.id = u.home_city_id where u.id = $1), 'America/New_York')) as d)
       select coalesce(sum(${totalPagaSql("o")}) filter (where o.kind = 'order' and (o.status = 'done' or o.stage in ('delivered', 'picked_up'))), 0)::int as gasto,
              count(distinct o.business_id) filter (where (o.kind = 'order' and (o.status = 'done' or o.stage in ('delivered', 'picked_up'))) or (o.kind in ('table', 'appointment') and o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow'))::int as negocios,
              count(*) filter (where o.kind = 'order' and o.status not in ('declined', 'expired', 'cancelled'))::int as pedidos,
              count(*) filter (where o.kind in ('table', 'appointment') and o.status not in ('declined', 'expired', 'cancelled'))::int as reservas,
              (select count(*)::int from reviews r where r.user_id = $1 and r.status <> 'removed' and r.created_at >= (select d from m)) as resenas
         from operations o join cities c on c.id = o.city_id where o.user_id = $1 and o.kind in ('order', 'table', 'appointment') and (o.sent_at at time zone c.timezone) >= (select d from m)`, [userId]),
    // Tarjeta de vecino y accesos.
    q.query<{ resenas: number; guardados: number; sigues: number; curso: number; proximas: number; solicitudes: number; cotizadas: number; ocultas: boolean; foto: string | null; email: string | null }>(
      `select (select count(*)::int from reviews where user_id = $1 and status <> 'removed') as resenas,
              (select count(*)::int from favorites where user_id = $1) + (select count(*)::int from job_saves where user_id = $1) + (select count(*)::int from post_saves where user_id = $1) + (select count(*)::int from item_saves where user_id = $1 and removed_at is null) as guardados,
              (select count(*)::int from follows where follower_user_id = $1 and ended_at is null) as sigues,
              (select count(*)::int from operations o where o.user_id = $1 and o.kind = 'order' and o.status in ('pending', 'confirmed') and coalesce(o.stage, '') not in ('delivered', 'picked_up')) as curso,
              (select count(*)::int from operations o join cities c on c.id = o.city_id where o.user_id = $1 and o.kind in ('table', 'appointment') and ${UP_MESA}) as proximas,
              (select count(*)::int from job_applications where user_id = $1 and status in ('sent', 'seen', 'contact', 'interview')) as solicitudes,
              -- Mis cotizaciones con respuesta: el mismo estado «respuestas» de lib/mis-solicitudes.ts.
              (select count(*)::int from service_requests r where r.user_id = $1 and r.mode in ('pre', 'em', 'pq', 'pz', 'tr')
                  and (r.status = 'answered' and (${QUEDA_PRECIO} or (r.respond_by > now() and exists (select 1 from request_targets x where x.request_id = r.id and x.status = 'sent')))
                    or r.status = 'sent' and r.respond_by > now() and exists (select 1 from request_targets x where x.request_id = r.id and (x.answered_at is not null or x.status = 'used')))) as cotizadas,
              (exists (select 1 from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id where o.user_id = $1 and ${OCULTO} and (o.kind in ('table', 'appointment', 'private_event') and ${UP_MESA} and o.scheduled_at < now() + interval '8 days'
                    or o.kind in ('order', 'market_order', 'hold') and o.status in ('pending', 'confirmed') and coalesce(o.stage, '') not in ('delivered', 'picked_up')))
                or exists (select 1 from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = t.event_id join businesses b on b.id = e.business_id where t.holder_user_id = $1 and ${OCULTO} and t.status = 'valid' and d.status = 'scheduled' and d.ends_at > now() and d.starts_at < now() + interval '8 days')
                or exists (select 1 from rsvps r join event_dates d on d.id = r.event_date_id join events e on e.id = r.event_id join businesses b on b.id = e.business_id where r.user_id = $1 and ${OCULTO} and r.status = 'going' and d.status = 'scheduled' and d.ends_at > now() and d.starts_at < now() + interval '8 days')) as ocultas,
              (select photo_url from users where id = $1) as foto, (select email::text from users where id = $1) as email`, [userId]),
    // 21 dic (Auto D-3, cambio 23) · «Tu carro en el taller»: las citas de Auto que están en el taller (y la hora «Listo aprox.» si el taller la puso).
    q.query<{ num: string; biz: string; t: string; st: string; eta: string | null; tz: string; dia: number }>(
      `select o.number as num, o.business_id as biz, b.name as t, o.status_detail as st, ${ISO("o.ready_at")} as eta, c.timezone as tz,
              ((o.ready_at at time zone c.timezone)::date - (now() at time zone c.timezone)::date)::int as dia
         from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
        where o.user_id = $1 and o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('in', 'est', 'work', 'xtra', 'ready') and o.details->>'rubro' = 'auto' and ${EN_LOCAL} order by o.id desc limit 3`, [userId]),
  ]);
  const agenda = ag.rows.sort((a, b) => (a.kind === "ped" ? -1 : 0) - (b.kind === "ped" ? -1 : 0) || a.at.localeCompare(b.at));
  return { agenda, pend: pend.rows, mes: mes.rows[0]!, cnt: cnt.rows[0]!, taller: taller.rows };
}
export type Resumen = Awaited<ReturnType<typeof resumen>>;
export type { Bi };

/* ── Guardados (USR-FAVORITOS, diseño favV): negocios que guardas o sigues, platos (9t: lib/platos-guardados.ts), vacantes y novedades guardadas ── */
export async function misGuardados(userId: string, lang: "es" | "en" = "es") {
  const [N, V, P, I, C] = await Promise.all([
    db().query<{ id: string; name: string; foto: string | null; subs: string | null; rating: number | null; reviews: number; verified: boolean; open: boolean | null; saved: boolean; sigue: boolean }>(
      `with ids as (select target_id as id, created_at from favorites where user_id = $1 and kind = 'business'
                    union select target_id, created_at from follows where follower_user_id = $1 and target_kind = 'business' and ended_at is null)
       select b.id, b.name, ${FOTO} as foto,
              (select string_agg(coalesce(nullif(sc.name->>$2, ''), sc.name->>'es'), ' · ') from (select * from subcategorias_vivas where id = any(${SUBS_A_LA_VISTA("b")}) limit 1) sc) as subs,
              s.rating_avg::float as rating, coalesce(s.review_count, 0) as reviews, coalesce(s.verified, false) as verified,
              negocio_abierto(b.id, now() at time zone c.timezone) as open,
              exists (select 1 from favorites f where f.user_id = $1 and f.kind = 'business' and f.target_id = b.id) as saved,
              exists (select 1 from follows f where f.follower_user_id = $1 and f.target_kind = 'business' and f.target_id = b.id and f.ended_at is null) as sigue
         from (select id, max(created_at) as at from ids group by id) x join businesses b on b.id = x.id and b.status = 'active'
         join cities c on c.id = b.city_id left join business_stats_cache s on s.business_id = b.id
        order by x.at desc limit 100`, [userId, lang]),
    db().query<{ id: string; biz: string; bname: string; title: Bi; kind: string; payFrom: number; payTo: number | null; tips: boolean; foto: string | null }>(
      `select j.id::text, j.business_id as biz, b.name as bname, j.title, j.kind, j.pay_from_cents as "payFrom", j.pay_to_cents as "payTo", j.tips, ${FOTO} as foto
         from job_saves s join job_postings j on j.id = s.job_id join businesses b on b.id = j.business_id
        where s.user_id = $1 and vacante_en_vivo(j) order by s.created_at desc limit 100`, [userId]),
    db().query<{ id: string; biz: string; bname: string; title: string; kind: string; foto: string | null }>(
      `select p.id::text, p.business_id as biz, b.name as bname, p.title, p.kind, ${FOTO} as foto
         from post_saves s join business_posts p on p.id = s.post_id join businesses b on b.id = p.business_id
        where s.user_id = $1 and post_en_vivo(p) and ${NOVEDAD_CONTROL_OK("p")} order by s.created_at desc limit 100`, [userId]),
    misPlatosGuardados(userId),
    // 11 dic (QA1) · Las publicaciones de la Comunidad que guardaste («Guardada en Mi cuenta.» tiene que llevar a algún lado): solo las que siguen visibles y
    // de personas que no bloqueaste ni te bloquearon, con las mismas reglas del muro (sinBloqueos).
    db().query<{ id: string; kind: string; body: string; autor: string; ciudad: string }>(
      `select p.id::text, p.kind, p.body, case when p.author_kind = 'official' then 'To''Latino' else coalesce(nullif(trim(coalesce(u.first_name, '') || coalesce(' ' || left(u.last_name, 1) || '.', '')), ''), 'Vecino') end as autor, p.city_id as ciudad
         from com_saves s join com_posts p on p.id = s.post_id left join users u on u.id = p.author_user_id
        where s.user_id = $1 and p.status = 'visible' and p.publish_at <= now() and ${sinBloqueos("p.author_user_id", "$1")}
          and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' and h.target_id = p.id)
        order by s.created_at desc limit 100`, [userId]),
  ]);
  return { negocios: N.rows, vacantes: V.rows, novedades: P.rows, platos: I, publicaciones: C.rows };
}
export type MisGuardados = Awaited<ReturnType<typeof misGuardados>>;

/* ── Reseñas (USR-RESENAS, diseño revV): escritas y por escribir (lo terminado en 30 días, una por negocio) ── */
export async function misResenas(userId: string) {
  const [R, P] = await Promise.all([
    db().query<{ id: string; biz: string; bname: string; foto: string | null; stars: number; body: string | null; reply: string | null; util: number; at: string; tz: string; st: string; why: string | null; verif: boolean }>(
      `select r.id::text, r.business_id as biz, b.name as bname, ${FOTO} as foto, r.stars, r.body, r.reply, r.helpful_count as util, ${ISO("r.created_at")} as at, c.timezone as tz,
              r.status as st, r.hidden_reason as why, r.operation_id is not null as verif
         from reviews r join businesses b on b.id = r.business_id join cities c on c.id = r.city_id
        where r.user_id = $1 and r.status <> 'removed' order by r.id desc limit 100`, [userId]),
    db().query<{ biz: string; bname: string; foto: string | null; num: string; kind: string; at: string; tz: string }>(
      `select distinct on (o.business_id) o.business_id as biz, b.name as bname, ${FOTO} as foto, o.number as num, o.kind, ${ISO("coalesce(o.done_at, o.updated_at)")} as at, c.timezone as tz
         from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
        where o.user_id = $1 and o.kind in ('order', 'table') and o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow' and coalesce(o.done_at, o.updated_at) > now() - interval '30 days'
          and not exists (select 1 from reviews r where r.business_id = o.business_id and r.user_id = $1 and r.status <> 'removed')
        order by o.business_id, o.id desc limit 20`, [userId]),
  ]);
  return { escritas: R.rows, porEscribir: P.rows };
}
export type MisResenas = Awaited<ReturnType<typeof misResenas>>;

/* ── Empleos: tus solicitudes ── */
export async function misSolicitudes(userId: string) {
  return (await db().query<{ num: string; job: string; biz: string; bname: string; foto: string | null; title: Bi; st: string; ivOk: boolean; iv: string | null; at: string; tz: string }>(
    `select a.number as num, a.job_id::text as job, a.business_id as biz, b.name as bname, ${FOTO} as foto, j.title, ${ESTADO_SOL} as st, a.interview_confirmed as "ivOk",
            ${ISO("a.interview_at")} as iv, ${ISO("a.created_at")} as at, c.timezone as tz
       from job_applications a join job_postings j on j.id = a.job_id join businesses b on b.id = a.business_id join cities c on c.id = a.city_id
      where a.user_id = $1 order by a.id desc limit 100`, [userId])).rows;
}
export type MisSolicitudes = Awaited<ReturnType<typeof misSolicitudes>>;

/* Mi cuenta › Citas y reservas (4g-3): tus planes, rentas y apartados, y tus inscripciones (4ee) (abiertos en «Próximas», cerrados en «Pasadas»).
   Cada uno abre su página; los barridos corren al abrirla. */
export type MiOtro = { kind: "plan" | "rental" | "hold" | "enrollment" | "visit"; num: string; biz: string; bname: string; foto: string | null; st: string; abierto: boolean; svc: { es: string; en: string } | null; tot: number; at: string; para: string | null; cobro: import("./plan-cobro-texto").CobroPlan | null };
export async function misPlanesRentas(userId: string): Promise<MiOtro[]> {
  return (await db().query<MiOtro>(
    `select o.kind, o.number as num, o.business_id as biz, b.name as bname, ${FOTO} as foto,
            coalesce((select r.status from rentals r where r.operation_id = o.id), (select s.status from plan_subscriptions s where s.operation_id = o.id),
                     case when o.kind = 'enrollment' and o.status = 'confirmed' and o.status_detail in ('started', 'cancel_req') then 'insc_' || o.status_detail when o.kind = 'enrollment' then 'insc_' || o.status
                          when o.kind = 'visit' and o.status_detail = 'noshow' then 'vis_noshow' when o.kind = 'visit' and ${EN_PAUSA} then 'vis_pausa' when o.kind = 'visit' then 'vis_' || o.status end, o.status) as st,
            case o.kind when 'rental' then exists (select 1 from rentals r where r.operation_id = o.id and r.status in ('held', 'out'))
                        when 'plan' then exists (select 1 from plan_subscriptions s where s.operation_id = o.id and s.status <> 'cancelled')
                        else o.status in ('pending', 'change_proposed', 'confirmed') end as abierto,
            coalesce(o.details->'svc', o.details->'art', o.details->'item') as svc, ${totalPagaSql("o")} as tot, ${ISO("o.sent_at")} as at, (select e.fecha::text from operation_encargos e where e.operation_id = o.id) as para,
            (select to_jsonb(x) from (select s.status as st, s.next_charge_on::text as prox, s.fail_count::int as fallos, s.retry_on::text as reintento, s.status = 'paused' and s.account_wait_at is not null as espera,
                                             s.status = 'paused' and s.pause_reason is not null as parado, ${PLAN_COBRO_SQL} from plan_subscriptions s where s.operation_id = o.id and (s.status <> 'cancelled' or s.next_charge_on is not null)) x) as cobro
       from operations o join businesses b on b.id = o.business_id where o.user_id = $1 and o.kind in ('plan', 'rental', 'hold', 'enrollment', 'visit') order by o.id desc limit 30`, [userId])).rows;
}

/* 31 dic · «¿Sobre algo de estos días?» (Ayuda, app nueva): la foto pública del negocio y cómo va cada cosa, solo de lo propio y solo de los números que ya salen ahí.
   Los estados se leen igual que en Pedidos y en Citas; lo que no es ni un pedido ni una cita va sin estado. */
const PED_L: Record<EstPed, Bi> = { curso: { es: "En curso", en: "In progress" }, camino: { es: "En camino", en: "On the way" }, dev: { es: "Devuelto a la tienda", en: "Returned to store" }, hecho: { es: "Recogido", en: "Picked up" },
  no: { es: "No lo aceptaron", en: "Not accepted" }, exp: { es: "Sin respuesta", en: "No reply" }, cx: { es: "Cancelado", en: "Canceled" } };
const MESA_L: Record<EstMesa, Bi> = { pend: { es: "Pendiente", en: "Pending" }, alt: { es: "Te proponen un cambio", en: "They propose a change" }, ok: { es: "Confirmada", en: "Confirmed" }, in: { es: "En curso", en: "In progress" }, taller: { es: "En el taller", en: "At the shop" },
  espera: { es: "Espera tu OK", en: "Waiting for your OK" }, listo: { es: "Listo para recoger", en: "Ready for pickup" }, rev: { es: "Terminado, revísalo", en: "Done, check it" }, nadie: { es: "No había nadie", en: "Nobody home" }, done: { es: "Terminada", en: "Done" },
  nos: { es: "No llegaste", en: "No-show" }, no: { es: "No pudo", en: "Could not" }, exp: { es: "Sin respuesta", en: "No reply" }, sm: { es: "Sin marcar", en: "Unmarked" }, cx: { es: "Cancelada", en: "Canceled" } };
export type CaraOp = { foto: string | null; neg: string; st: Bi | null };
export async function carasDeOps(userId: string, nums: string[]): Promise<Record<string, CaraOp>> {
  if (!nums.length) return {};
  const L = (await db().query<{ num: string; neg: string; foto: string | null; ped: EstPed | null; mesa: EstMesa | null; ent: boolean }>(
    `select o.number as num, b.name as neg, ${FOTO} as foto, case when o.kind in ('order', 'market_order') then ${EST_PED} end as ped, o.mode = 'delivery' as ent,
            case when o.kind in ('table', 'appointment', 'party', 'trip', 'night', 'private_event') then ${EST_MESA} end as mesa
       from operations o join businesses b on b.id = o.business_id where o.user_id = $1 and o.number = any($2::text[]) limit 4`, [userId, nums.slice(0, 4)])).rows;
  return Object.fromEntries(L.map((x) => [x.num, { foto: x.foto, neg: x.neg, st: x.ped === "hecho" && x.ent ? { es: "Entregado", en: "Delivered" } : x.ped ? PED_L[x.ped] : x.mesa ? MESA_L[x.mesa] : null }]));
}
