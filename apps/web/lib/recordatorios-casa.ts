import "server-only";
/* 23 dic · Hogar H-7 · Los recordatorios de la casa. El mismo motor que los del carro (lib/recordatorios-veh.ts), sin millas: fecha, ciclo y aplazamiento.
   · La app propone (la tarea de cada equipo es un dato, 0840); solo la persona lo enciende.
   · El barrido los reclama en UNA sentencia: cada (ciclo, aplazamiento) avisa una vez, dentro de la hora de la ciudad de la persona, con tope por corrida y con el interruptor leído antes.
   · «Ya lo hice» y «En 2 semanas» llevan el ciclo que la persona vio: dos toques = un cambio. Toda consulta lleva user_id. */
import { avisar } from "./avisos";
import type { Bi } from "./confianza-comun";
import { cfgSql, valor } from "./config";
import { db, tx } from "./db";
import { candado, esId, fechaOk, limpiar, NO, type Res } from "./mi-casa";

export const POR_CORRIDA = 500, TANDA = 50, APLAZAR_DIAS = 14, MAX_RECORDATORIOS = 40;
export type RecCasa = { id: string; tipo: "equipo" | "propio"; titulo: Bi; fecha: string; cada: number | null; ciclo: number; aplazado: string | null; toca: boolean; equipo: string | null };
export async function recordatoriosCasa(userId: string, casa: string): Promise<RecCasa[]> {
  if (!esId(userId) || !esId(casa)) return [];
  return (await db().query<RecCasa>(
    `select r.id::text, r.kind as tipo, r.title as titulo, r.due_on::text as fecha, r.every_months::int as cada, r.cycle as ciclo, case when r.snooze_until > hoy_de_persona($1) then r.snooze_until::text end as aplazado,
            coalesce(r.snooze_until, r.due_on) <= hoy_de_persona($1) as toca, r.equipment_id::text as equipo
       from home_reminders r join user_homes h on h.id = r.home_id and h.user_id = r.user_id and h.removed_at is null
      where r.user_id = $1 and r.home_id = $2::uuid and r.status = 'activo' and r.removed_at is null order by coalesce(r.snooze_until, r.due_on), r.id limit ${MAX_RECORDATORIOS * 2}`, [userId, casa])).rows;
}
export type RecIn = { que: string; fecha: string; cada?: number | null; equipo?: string | null };
/* De un equipo (la tarea y cada cuánto salen de la tabla; la persona puede cambiar el cada cuánto o dejarlo en una sola vez) o propio. Uno activo por equipo: otro toque lo cambia, no lo duplica. */
export async function crearRecordatorio(userId: string, casa: string, p: RecIn): Promise<Res> {
  if (!esId(userId) || !esId(casa) || (p?.equipo && !esId(p.equipo))) return { ok: false, msg: NO };
  const cada = p?.cada == null || p.cada === ("" as never) ? null : Math.round(Number(p.cada)), equipo = p?.equipo || null, que = limpiar(p?.que, 80);
  if (cada != null && !(cada >= 1 && cada <= 120)) return { ok: false, msg: { es: "Cada cuántos meses: de 1 a 120.", en: "Every how many months: 1 to 120." } };
  if (!fechaOk(p?.fecha)) return { ok: false, msg: { es: "Elige la fecha.", en: "Pick the date." } };
  if (!equipo && que.length < 2) return { ok: false, msg: { es: "Escribe qué te recordamos.", en: "Type what to remind you about." } };
  return tx(async (c) => {
    await candado(c, userId);
    if ((await c.query(`select 1 where $1::date < hoy_de_persona($2)`, [p.fecha, userId])).rowCount) return { ok: false as const, msg: { es: "Elige una fecha de hoy en adelante.", en: "Pick a date from today on." } };
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from home_reminders where user_id = $1 and home_id = $2::uuid and status = 'activo' and removed_at is null`, [userId, casa])).rows[0]!.n;
    if (n >= MAX_RECORDATORIOS) return { ok: false as const, msg: { es: `Esta casa ya tiene ${MAX_RECORDATORIOS} recordatorios. Apaga alguno para crear otro.`, en: `This home already has ${MAX_RECORDATORIOS} reminders. Turn one off to add another.` } };
    const r = (await c.query<{ id: string }>(equipo
      ? `insert into home_reminders (user_id, home_id, equipment_id, city_id, kind, title, due_on, every_months)
         select e.user_id, e.home_id, e.id, (select home_city_id from users where id = e.user_id), 'equipo', k.task, $4::date, $5::int
           from home_equipment e join home_equipment_kinds k on k.key = e.kind and k.task is not null join user_homes h on h.id = e.home_id and h.user_id = e.user_id and h.removed_at is null
          where e.id = $3::uuid and e.user_id = $1 and e.home_id = $2::uuid and e.removed_at is null
         on conflict (equipment_id) where status = 'activo' and removed_at is null and equipment_id is not null
         do update set due_on = excluded.due_on, every_months = excluded.every_months, cycle = home_reminders.cycle + 1, snooze_until = null, notified_cycle = null, notified_snooze = null, updated_at = now()
          where home_reminders.user_id = excluded.user_id returning id::text`
      : `insert into home_reminders (user_id, home_id, city_id, kind, title, due_on, every_months)
         select h.user_id, h.id, (select home_city_id from users where id = h.user_id), 'propio', jsonb_build_object('es', $3::text, 'en', $3::text), $4::date, $5
           from user_homes h where h.id = $2::uuid and h.user_id = $1 and h.removed_at is null returning id::text`, [userId, casa, equipo ?? que, p.fecha, cada])).rows[0];
    return r ? { ok: true as const, id: r.id } : { ok: false as const, msg: NO };
  });
}
/* Reinicia desde hoy; sin «cada cuánto», queda hecho. */
export async function yaLoHice(userId: string, id: string, ciclo: number): Promise<boolean> {
  if (!esId(userId) || !esId(id) || !Number.isInteger(ciclo) || ciclo < 0) return false;
  return ((await db().query(
    `update home_reminders set cycle = cycle + 1, snooze_until = null, notified_cycle = null, notified_snooze = null, updated_at = now(), status = case when every_months is null then 'hecho' else 'activo' end,
            due_on = case when every_months is null then due_on else (hoy_de_persona($2) + make_interval(months => every_months))::date end
      where id = $1::uuid and user_id = $2 and status = 'activo' and removed_at is null and cycle = $3`, [id, userId, ciclo])).rowCount ?? 0) > 0;
}
/* Solo lo que ya toca y en el ciclo que la persona vio: un aviso viejo no aplaza nada. */
export async function aplazar(userId: string, id: string, ciclo: number): Promise<boolean> {
  if (!esId(userId) || !esId(id) || !Number.isInteger(ciclo) || ciclo < 0) return false;
  return ((await db().query(`update home_reminders set snooze_until = hoy_de_persona($2) + ${APLAZAR_DIAS}, notified_cycle = null, notified_snooze = null, updated_at = now()
      where id = $1::uuid and user_id = $2 and status = 'activo' and removed_at is null and cycle = $3 and coalesce(snooze_until, due_on) <= hoy_de_persona($2)`, [id, userId, ciclo])).rowCount ?? 0) > 0;
}
export async function apagar(userId: string, id: string): Promise<boolean> {
  return esId(userId) && esId(id) && ((await db().query(`update home_reminders set status = 'apagado', updated_at = now() where id = $1::uuid and user_id = $2 and status = 'activo' and removed_at is null`, [id, userId])).rowCount ?? 0) > 0;
}
/* «Buscar quien lo haga»: el buscador con la palabra de ese equipo (dato, 0840) o con lo que la persona escribió. */
export async function buscarQuien(userId: string, id: string): Promise<string | null> {
  if (!esId(userId) || !esId(id)) return null;
  const q = (await db().query<{ q: string }>(`select coalesce(k.busca, r.title->>'es') as q from home_reminders r left join home_equipment e on e.id = r.equipment_id and e.user_id = r.user_id left join home_equipment_kinds k on k.key = e.kind
      where r.id = $1::uuid and r.user_id = $2 and r.removed_at is null`, [id, userId])).rows[0]?.q;
  return q ? `/buscar?q=${encodeURIComponent(q)}` : null;
}

/* ── El barrido ── */
/* De a TANDA: si el proceso se corta a la mitad, como mucho una tanda queda marcada sin avisar. Un aviso que no quedó devuelve su marca (sale en otra vuelta; unaVez no lo repite). */
export async function barrerRecordatoriosCasa(): Promise<number> {
  if ((await valor("casa_recordatorios")) !== 1) return 0; // el interruptor, ANTES de reclamar
  let total = 0;
  const fallaron: string[] = [];
  const HOY = `(now() at time zone coalesce(ci.timezone, 'America/New_York'))::date`;
  while (total < POR_CORRIDA) {
    const R = (await db().query<{ id: string; uid: string; casa: string; ciclo: number; snz: string | null; t: Bi; avisa: boolean }>(
      `update home_reminders x set notified_cycle = x.cycle, notified_snooze = x.snooze_until, updated_at = now()
         from (select r.id, r.cycle, r.snooze_until, (h.removed_at is null and cuenta_estado(u.status, u.status_until) in ('active', 'muted') and u.purged_at is null and coalesce(u.notif_prefs->>'casa', '') <> 'false') as avisa
                 from home_reminders r join user_homes h on h.id = r.home_id and h.user_id = r.user_id join users u on u.id = r.user_id left join cities ci on ci.id = u.home_city_id
                where r.status = 'activo' and r.removed_at is null and r.id <> all($1::uuid[]) and (r.notified_cycle is distinct from r.cycle or r.notified_snooze is distinct from r.snooze_until)
                  and coalesce(r.snooze_until, r.due_on) <= (now() at time zone 'UTC')::date + 1 and coalesce(r.snooze_until, r.due_on) <= ${HOY}
                  and extract(hour from now() at time zone coalesce(ci.timezone, 'America/New_York')) between ${cfgSql("casa_recordatorio_hora")} and 21
                order by coalesce(r.snooze_until, r.due_on), r.id limit ${TANDA} for update of r skip locked) s
        where x.id = s.id and x.status = 'activo' and x.cycle = s.cycle and x.snooze_until is not distinct from s.snooze_until
        returning x.id::text, x.user_id::text as uid, x.home_id::text as casa, x.cycle as ciclo, x.snooze_until::text as snz, x.title as t, s.avisa`, [fallaron])).rows;
    for (const x of R) {
      if (!x.avisa || (await avisar(x.uid, "casa_recordatorio", { que: x.t }, { href: `/cuenta/casas/${x.casa}?rec=${x.id}&c=${x.ciclo}`, ref: ["casa_rec", x.id], unaVez: `casa_rec:${x.id}:${x.ciclo}:${x.snz ?? 0}` })) !== false) continue;
      fallaron.push(x.id);
      await db().query(`update home_reminders set notified_cycle = null, notified_snooze = null where id = $1::uuid and user_id = $2 and cycle = $3 and status = 'activo'`, [x.id, x.uid, x.ciclo]);
    }
    total += R.length;
    if (R.length < TANDA) break;
  }
  return total;
}
