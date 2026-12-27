import "server-only";
import { CON_FILTRO, TIENE_SUB_A_LA_VISTA } from "./visible-publico";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import type { Bi } from "./partes-vivas";
import { soloLectura } from "./vista-equipo";

/* DO-3 (decisión 6 del fundador; migraciones 1087 a 1089) · El equipo suspende un consultorio por su licencia o por la seguridad de sus pacientes: sus citas por venir no se cumplen.
   Es la excepción a «lo aceptado se cumple» (decisión DE, lib/negocio-se-fue.ts), que sigue igual para cualquier otra suspensión.
   - pararCitas: dentro de la transacción que suspende. La cita queda cancelada por To'Latino: la persona no lleva una cancelación ni un «no llegó». Si el consultorio vuelve, no revive.
   - avisarParadas: primero quien va antes. El aviso no dice el motivo, el consultorio ni el servicio.
   - barrerParadas: repite lo que no salió, para la cita que se estaba pidiendo en ese instante, y pone en Colas a quien iba hoy y no la abrió en 10 minutos, para llamarle.
   Las citas de Doctores no se pagan en la app: no hay nada que devolver. Guardián saludParada; prueba pruebas/e2e/doc-parada.cjs. */
const SISTEMA = { sistema: "salud-parada" };
export const RAZON_PARADA = "consultorio_parado";
export const LLAMAR_MIN = 10; // sin abrir el aviso, cuántos minutos hasta llamarle
/* La que no ha empezado ni ha pasado: la que se está atendiendo la cierra el consultorio. */
const POR_VENIR = `o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') in ('', 'seg', 'road')
  and o.scheduled_at + make_interval(mins => coalesce(o.duration_min, 30)) > now()`;
/* A quién hay que llamar: va hoy (la fecha de su ciudad), se le avisó hace 10 minutos o más, no la ha abierto y nadie le ha llamado. */
const EN_SU_CIUDAD = (x: string) => `(${x} at time zone (select z.timezone from cities z where z.id = o.city_id))::date`;
const POR_LLAMAR = `o.cancel_reason = '${RAZON_PARADA}' and o.cancelled_at between now() - interval '60 days' and now() - interval '${LLAMAR_MIN} minutes'
  and o.scheduled_at > now() - interval '2 hours' and ${EN_SU_CIUDAD("o.scheduled_at")} = ${EN_SU_CIUDAD("now()")} and not (o.details ?| array['paradaVista', 'paradaLlamada'])`;

export async function pararCitas(c: PoolClient, negocio: string, actorId: string | null): Promise<number> {
  const L = (await c.query<{ id: string }>(
    `update operations o set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now(), cancel_reason = '${RAZON_PARADA}', details = o.details || '{"perdio": false}'::jsonb, updated_at = now()
      where o.kind = 'appointment' and o.business_id = $1 and ${POR_VENIR} returning o.id::text`, [negocio])).rows.map((x) => x.id);
  if (!L.length) return 0;
  await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = any($1::bigint[]) and status = 'open'`, [L]);
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) select x, 'cancelled', 'admin', $2::uuid, $3::jsonb from unnest($1::bigint[]) x`,
    [L, actorId, JSON.stringify({ es: "To'Latino la canceló: el consultorio no puede atender ese día", en: "To'Latino cancelled it: the office cannot see patients that day" })]);
  const { cerrarNoAtendida } = await import("./citas-no-atendida");
  for (const h of (await c.query<{ op: string }>(`select operation_id::text as op from help_requests where operation_id = any($1::bigint[]) and reason = 'noatendio' and status <> 'resolved'`, [L])).rows)
    await cerrarNoAtendida(c, h.op, "La cita se canceló: el consultorio no puede atender ese día.");
  return L.length;
}

/* «para hoy», «del jueves 2 de enero»: con la fecha de la ciudad del consultorio. */
function diaDe(iso: string, tz: string): Bi {
  const d = new Date(iso), ymd = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: tz });
  if (ymd(d) === ymd(new Date())) return { es: "de hoy", en: "for today" };
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("es-US", { timeZone: tz, ...o });
  return { es: `del ${f({ weekday: "long" })} ${f({ day: "numeric", month: "long" })}`, en: `on ${d.toLocaleDateString("en-US", { timeZone: tz, weekday: "long", day: "numeric", month: "long" })}` };
}
export async function avisarParadas(negocio: string | null = null): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("saludParada"), { avisar } = await import("./avisos");
  type F = { num: string; uid: string; at: string; tz: string };
  await U.porTandas<F>(B, 200, async (vistos) => (await qAcceso<F>(SISTEMA,
    `select o.number as num, o.user_id::text as uid, to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, ci.timezone as tz
       from operations o join cities ci on ci.id = o.city_id join users u on u.id = o.user_id
      where o.kind = 'appointment' and o.cancel_reason = '${RAZON_PARADA}' and o.cancelled_at > now() - interval '2 days' and ($2::text is null or o.business_id = $2) and u.status not in ('deleted', 'merged')
        and not exists (select 1 from notif_once k where k.key = 'cita_parada:' || o.number || ':' || o.user_id::text) and not (o.number = any($1::text[]))
      order by o.scheduled_at, o.id limit 200`, [vistos, negocio])).rows, (x) => x.num, async (x) => {
    if ((await avisar(x.uid, "sal_cita_parada", { dia: diaDe(x.at, x.tz) }, { href: `/cita/${x.num}`, ref: ["appointment", x.num], unaVez: `cita_parada:${x.num}` })) === false) throw new Error("el aviso no quedó (se reintenta en la siguiente vuelta)");
  });
  B.fin();
}

/* La persona abrió su cita: ya sabe. */
export async function paradaVista(userId: string, numero: string): Promise<void> {
  if (soloLectura()) return; // el equipo mirando su cuenta no cuenta como que la abrió
  await qAcceso({ usuario: userId }, `update operations set details = details || '{"paradaVista": true}'::jsonb where number = $1 and user_id = $2::uuid and cancel_reason = '${RAZON_PARADA}' and not details ? 'paradaVista'`, [numero, userId]);
}

/* Colas › «Avisar por teléfono»: quién falta, su hora y nada más (ni el servicio, ni el motivo, ni el seguro). */
export type PorLlamar = { num: string; uid: string; quien: string; hora: string };
export async function porLlamar(negocio: string): Promise<PorLlamar[]> {
  return (await qAcceso<{ num: string; uid: string; quien: string; hora: string }>(SISTEMA,
    `select /* pantalla */ o.number as num, o.user_id::text as uid, coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Cliente') as quien, to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as hora
       from operations o join users u on u.id = o.user_id join cities ci on ci.id = o.city_id where o.kind = 'appointment' and o.business_id = $1 and ${POR_LLAMAR} order by o.scheduled_at, o.id limit 100`, [negocio])).rows;
}
/* Sin nadie por llamar, el caso se cierra solo. */
const cerrarCasos = (c: Pick<PoolClient, "query">, negocio: string | null) => c.query(
  `update queue_items q set status = 'decided', decision = 'avisados', reason = 'Todas las personas ya lo saben', decided_at = now()
    where q.queue = 'sop' and q.subject_kind = 'business' and q.status = 'open' and ($1::text is null or q.business_id = $1) and not exists (select 1 from operations o where o.kind = 'appointment' and o.business_id = q.business_id and ${POR_LLAMAR})`, [negocio]);
export async function marcarLlamada(c: PoolClient, negocio: string, numero: string): Promise<boolean> {
  const u = await c.query(`update operations o set details = o.details || '{"paradaLlamada": true}'::jsonb where o.kind = 'appointment' and o.number = $2 and o.business_id = $1 and ${POR_LLAMAR}`, [negocio, numero]);
  if (u.rowCount) await cerrarCasos(c, negocio);
  return !!u.rowCount;
}

export async function barrerParadas(): Promise<void> {
  // La que se estaba pidiendo mientras se suspendía: entró después, y tampoco se cumple.
  const L = (await qAcceso<{ id: string }>(SISTEMA, `select b.id from businesses b where b.safety_stop_at is not null and b.status = 'suspended' and exists (select 1 from operations o where o.kind = 'appointment' and o.business_id = b.id and ${POR_VENIR})`)).rows;
  const U = await import("./barrido-uno"), B = new U.Fallos("saludParada"); // uno que falla no frena a los demás, ni los avisos
  await B.cada(L, (x) => x.id, (b) => txAcceso(SISTEMA, async (c) => {
    // Con el negocio bloqueado: si lo están restaurando ahora mismo, sus citas nuevas no se tocan.
    if ((await c.query(`select 1 from businesses where id = $1 and safety_stop_at is not null and status = 'suspended' for no key update`, [b.id])).rowCount) await pararCitas(c, b.id, null);
  }));
  await txAcceso(SISTEMA, async (c) => {
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
      select distinct 'sop', 'business', b.id, b.id, b.city_id, 'alta' from operations o join businesses b on b.id = o.business_id where o.kind = 'appointment' and ${POR_LLAMAR}
      on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`);
    await cerrarCasos(c, null);
  });
  await avisarParadas();
  B.fin();
}

/* En su cita: hasta tres consultorios cerca, de lo mismo, que dan cita en la app y aceptan el seguro con el que la pidió. `activo`: el suyo volvió y puede pedirla otra vez. */
export type OtroConsultorio = { id: string; nombre: string; mi: number | null };
export async function trasLaParada(negocio: string, seguro: { kind?: string; insurer?: string | null } | null): Promise<{ activo: boolean; otros: OtroConsultorio[] }> {
  const k = seguro?.kind, ins = k === "priv" ? seguro?.insurer ?? null : k && k !== "none" ? k : null;
  const [a, o] = await Promise.all([
    qAcceso<{ v: boolean }>(SISTEMA, `select negocio_recibe($1) as v`, [negocio]),
    qAcceso<OtroConsultorio>(SISTEMA,
      `select b.id, b.name as nombre, round((st_distance(b.geo_publico, y.geo_publico) / 1609.34)::numeric, 1)::float as mi from businesses y join businesses b on b.city_id = y.city_id and b.category_id = y.category_id
        where y.id = $1 and b.id <> y.id and b.status = 'active' and (b.temp_closed_until is null or b.temp_closed_until < now()) and ${TIENE_SUB_A_LA_VISTA("b", "y.subcategory_ids")} and ${CON_FILTRO("b", "@>", "array['cita']")}
          and case when $2::text is null then ${CON_FILTRO("b", "@>", "array['sinseguro']")} else b.category_attrs->'ins' ? $2 end and negocio_recibe(b.id)
        order by st_distance(b.geo_publico, y.geo_publico) nulls last, b.id limit 3`, [negocio, ins]),
  ]);
  return { activo: a.rows[0]?.v === true, otros: o.rows };
}
