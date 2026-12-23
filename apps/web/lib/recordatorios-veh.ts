import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { valor, valores, cfgSql } from "./config";
import { avisar } from "./avisos";
import { MARCAS } from "./catalogo-auto-comun";
import { filasCruce } from "./retiros";
import { candado, elegir, esId, recalcularProximo, registrarMillaje } from "./vehiculos";

/* 21 dic · Auto, mandato D (D-4; docs/diseno/plan/auto-d.md punto 4, reglas 9-11, cambios 9, 11, 16, 17, 19, 20, 22 y 24a) · Los recordatorios del
   carro y los retiros nuevos. Comparado (regla 4): Carfax Car Care (lo que llegue primero, tiempo o millas; «lo hice yo» reinicia; un aviso por retiro
   nuevo) y Tekmetric (lo que el cliente rechazó del estimado vuelve como recordatorio, con el título que puso el taller).
   - Nacen: al entregar una cita de un servicio con intervalo (aceite, rotación, inspección del estado; intervalos de Configuración), de cada línea
     rechazada del estimado (necesario ahora 14 días, pronto 30, puede esperar 90; el título COPIADO, cambio 11) y los que crea la persona.
   - El barrido los reclama en UNA sentencia (cambio 17): marca notified_cycle/notified_snooze y saca la fila del índice (next_check_on = null), con
     la llave unaVez veh_rec:<id>:<cycle>:<aplazamiento>. Solo dentro de la hora local de la ciudad (veh_recordatorio_hora a 21, cambio 16), con tope
     por corrida, con el interruptor veh_recordatorios leído ANTES de reclamar (cambio 22); a un vehículo quitado, una cuenta que no está activa o la
     pref «veh» apagada no les avisa (cambio 9).
   - Las acciones de la persona son UN update con su user_id y status 'activo' (y el ciclo que vio, en «Ya lo hice»): dos toques a la vez = un reinicio.
   Las tablas van SIN RLS (cambio 1): toda consulta lleva user_id. Guardianes vehiculoSoloSuyo y recordatorioUnaVez. */

type Bi = { es: string; en: string };
export type TipoRec = "aceite" | "rotacion" | "inspeccion" | "recomendado" | "propio";
export type Recordatorio = { id: string; tipo: TipoRec; titulo: Bi; fecha: string | null; millas: number | null; cadaMeses: number | null; cadaMillas: number | null;
  ciclo: number; aplazado: string | null; toca: boolean; negocio: string | null };
type Res = { ok: true; id: string } | { ok: false; msg: Bi };

export const POR_CORRIDA = 500;
export const APLAZAR_DIAS = 14;
/* Lo rechazado del estimado (cambio 24a): necesario ahora · pronto · puede esperar. */
export const DIAS_URGENCIA: Record<string, number> = { now: 14, soon: 30, later: 90 };
const TITULO: Record<"aceite" | "rotacion" | "inspeccion", Bi> = {
  aceite: { es: "Cambio de aceite", en: "Oil change" }, rotacion: { es: "Rotación de llantas", en: "Tire rotation" }, inspeccion: { es: "Inspección del estado", en: "State inspection" } };
const NO: Bi = { es: "Ese recordatorio ya no está.", en: "That reminder is gone." };
const HOY = (tz: string) => `(now() at time zone coalesce(${tz}, 'America/New_York'))::date`;
const TZ_R = `(select ci2.timezone from users u2 join cities ci2 on ci2.id = u2.home_city_id where u2.id = r.user_id)`;
const ACTIVA = `cuenta_estado(u.status, u.status_until) in ('active', 'muted') and u.purged_at is null`;

/* El tipo de un servicio del catálogo de Auto: por la plantilla de la que salió (service_templates.key) o, si el negocio lo escribió a mano, por su nombre. */
export function tipoServicio(key: string | null, sub: string | null, k: string | null, nombre: string | null): "aceite" | "rotacion" | "inspeccion" | null {
  const t = String(key ?? ""), n = String(nombre ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/^(cambio_de_aceite|filtros_y_aceite)/.test(t) || (!t && /^cambio de aceite|^oil change/.test(n))) return "aceite";
  if (/^rotacion_de_llantas/.test(t) || (!t && /^rotacion de (llantas|gomas)|^tire rotation/.test(n))) return "rotacion";
  if ((sub === "NEG-AUTO-36" && /inspeccion/.test(t)) || k === "insp" || (!t && /^inspeccion (estatal|del estado)|^state inspection/.test(n))) return "inspeccion";
  return null;
}
/* Fecha + meses (una sola suma; si el mes no tiene el día, el último del mes). */
export function sumarMeses(ymd: string, m: number): string {
  const [y, mo, d] = ymd.split("-").map(Number) as [number, number, number];
  const t = (mo - 1) + m, ay = y + Math.floor(t / 12), am = t % 12, ult = new Date(Date.UTC(ay, am + 1, 0)).getUTCDate();
  return `${ay}-${String(am + 1).padStart(2, "0")}-${String(Math.min(d, ult)).padStart(2, "0")}`;
}

/* ── Nacen al entregar (dentro de la transacción que cierra la cita; cambio 18) ─────────────────────────────────────────────────────────────── */
export async function alEntregar(c: PoolClient, opId: string): Promise<void> {
  const o = (await c.query<{ uid: string; veh: string; city: string | null; hoy: string; key: string | null; sub: string | null; k: string | null; nombre: string | null; mi: number | null }>(
    `select o.user_id::text as uid, o.vehicle_id::text as veh, o.city_id as city, ${HOY("ci.timezone")}::text as hoy, t.key, t.subcategory_id as sub, i.svc_kind as k, o.details->'svc'->>'es' as nombre,
            coalesce((select x.miles from vehicle_odometer x where x.operation_id = o.id and x.user_id = o.user_id and x.removed_at is null order by x.id desc limit 1), v.mileage) as mi
       from operations o join user_vehicles v on v.id = o.vehicle_id and v.user_id = o.user_id and v.removed_at is null left join cities ci on ci.id = o.city_id
       left join items i on i.id = entero_o_nulo(o.details->>'svcId') left join service_templates t on t.id = i.template_id
      where o.id = $1::bigint and o.kind = 'appointment' and o.details->>'rubro' = 'auto'`, [opId])).rows[0];
  if (!o) return;
  await candado(c, o.uid); // revisión de D (hallazgo 3): la persona ANTES de tocar sus recordatorios, como «Ya lo hice» (sin interbloqueo con la entrega)
  const tipo = tipoServicio(o.key, o.sub, o.k, o.nombre);
  if (tipo) {
    const I = await valores("veh_int_aceite_m", "veh_int_aceite_mi", "veh_int_rot_m", "veh_int_rot_mi", "veh_int_insp_m");
    const [m, mi] = tipo === "aceite" ? [I.veh_int_aceite_m, I.veh_int_aceite_mi] : tipo === "rotacion" ? [I.veh_int_rot_m, I.veh_int_rot_mi] : [I.veh_int_insp_m, null];
    await c.query(
      `insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, due_miles, every_months, every_miles, operation_id)
       values ($1, $2::uuid, $3, $4, $5::jsonb, $6::date, $7, $8, $9, $10::bigint)
       on conflict (vehicle_id, kind) where status = 'activo' and removed_at is null and kind in ('aceite', 'rotacion', 'inspeccion')
       do update set cycle = vehicle_reminders.cycle + 1, due_on = excluded.due_on, due_miles = excluded.due_miles, every_months = excluded.every_months, every_miles = excluded.every_miles,
                     operation_id = excluded.operation_id, snooze_until = null, notified_cycle = null, notified_snooze = null, updated_at = now()
        where vehicle_reminders.user_id = excluded.user_id`,
      [o.uid, o.veh, o.city, tipo, JSON.stringify(TITULO[tipo]), sumarMeses(o.hoy, m), mi != null && o.mi != null ? Math.min(2_000_000, o.mi + mi) : null, m, mi, opId]);
  }
  // Lo rechazado del estimado vigente y de «algo más»: un recordatorio por línea (índice único por línea), con su título copiado.
  await c.query(
    `insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, source_line_id, operation_id)
     select $2::uuid, $3::uuid, $4, 'recomendado',
            jsonb_build_object('es', left(coalesce(nullif(l.title->>'es', ''), l.title->>'en'), 80), 'en', left(coalesce(nullif(l.title->>'en', ''), l.title->>'es'), 80)),
            $5::date + (case l.urgency when 'now' then ${DIAS_URGENCIA.now} when 'soon' then ${DIAS_URGENCIA.soon} else ${DIAS_URGENCIA.later} end), l.id, $1::bigint
       from estimate_lines l
      where l.operation_id = $1::bigint and l.decision = 'no' and char_length(coalesce(nullif(l.title->>'es', ''), l.title->>'en', '')) > 0
        and (l.is_extra or l.estimate_id = (select e.id from estimates e where e.operation_id = $1::bigint and e.status <> 'superseded' order by e.version desc limit 1))
     on conflict (source_line_id) where source_line_id is not null do nothing`, [opId, o.uid, o.veh, o.city, o.hoy]);
  await recalcularProximo(c, o.uid, o.veh);
}

/* ── Lo que ve y hace la persona (Mi cuenta › Mis vehículos › un vehículo) ─────────────────────────────────────────────────────────────────── */
export async function recordatoriosDe(userId: string, vehiculo: string): Promise<Recordatorio[] | null> {
  if (!esId(userId) || !esId(vehiculo)) return null;
  if (!(await db().query(`select 1 from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null`, [vehiculo, userId])).rowCount) return null;
  return (await db().query<Recordatorio>(
    `select r.id::text, r.kind as tipo, r.title as titulo, r.due_on::text as fecha, r.due_miles as millas, r.every_months as "cadaMeses", r.every_miles as "cadaMillas", r.cycle as ciclo,
            case when r.snooze_until > ${HOY("ci.timezone")} then r.snooze_until::text end as aplazado,
            (r.notified_cycle = r.cycle and r.notified_snooze is not distinct from r.snooze_until) or coalesce(r.next_check_on <= ${HOY("ci.timezone")}, false) as toca,
            (select b.name from operations o join businesses b on b.id = o.business_id where o.id = r.operation_id and o.user_id = r.user_id) as negocio
       from vehicle_reminders r join users u on u.id = r.user_id left join cities ci on ci.id = u.home_city_id
      where r.user_id = $1 and r.vehicle_id = $2::uuid and r.status = 'activo' and r.removed_at is null
      order by coalesce(r.next_check_on, r.due_on) nulls last, r.created_at limit 50`, [userId, vehiculo])).rows;
}

const limpiar = (s: unknown, max: number) => String(s ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export type PropioIn = { que: string; fecha?: string | null; millas?: number | null; cadaMeses?: number | null };
export function validarPropio(p: PropioIn): { ok: true; v: { que: string; fecha: string | null; mi: number | null; cada: number | null } } | { ok: false; msg: Bi } {
  const que = limpiar(p?.que, 80), fecha = p?.fecha ? String(p.fecha) : null;
  if (que.length < 2) return { ok: false, msg: { es: "Escribe qué te recordamos.", en: "Type what to remind you about." } };
  if (fecha && !(/^\d{4}-\d{2}-\d{2}$/.test(fecha) && Number.isFinite(Date.parse(`${fecha}T12:00:00Z`)) && new Date(`${fecha}T12:00:00Z`).toISOString().slice(0, 10) === fecha && fecha <= "2100-01-01"))
    return { ok: false, msg: { es: "Revisa la fecha.", en: "Check the date." } };
  const mi = p?.millas == null || p.millas === ("" as never) ? null : Math.round(Number(p.millas));
  if (mi != null && !(mi >= 0 && mi <= 2_000_000)) return { ok: false, msg: { es: "Revisa el millaje.", en: "Check the mileage." } };
  const cada = p?.cadaMeses == null || p.cadaMeses === ("" as never) ? null : Math.round(Number(p.cadaMeses));
  if (cada != null && !(cada >= 1 && cada <= 60)) return { ok: false, msg: { es: "Cada cuántos meses: de 1 a 60.", en: "Every how many months: 1 to 60." } };
  if (!fecha && mi == null) return { ok: false, msg: { es: "Elige una fecha o unas millas (lo que llegue primero).", en: "Pick a date or a mileage (whichever comes first)." } };
  return { ok: true, v: { que, fecha, mi, cada } };
}
/* «Nuevo recordatorio» de la persona. Tope: 30 activos por vehículo. */
export async function crearPropio(userId: string, vehiculo: string, p: PropioIn): Promise<Res> {
  if (!esId(userId) || !esId(vehiculo)) return { ok: false, msg: NO };
  const V = validarPropio(p);
  if (!V.ok) return V;
  const v = V.v;
  return tx(async (c) => {
    await candado(c, userId);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from vehicle_reminders where user_id = $1 and vehicle_id = $2::uuid and status = 'activo' and removed_at is null`, [userId, vehiculo])).rows[0]!.n;
    if (n >= 30) return { ok: false as const, msg: { es: "Este vehículo ya tiene 30 recordatorios. Apaga alguno para crear otro.", en: "This vehicle already has 30 reminders. Turn one off to add another." } };
    const r = await c.query<{ id: string }>(
      `insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, due_miles, every_months)
       select v.user_id, v.id, (select home_city_id from users where id = v.user_id), 'propio', jsonb_build_object('es', $3::text, 'en', $3::text), $4::date, $5, $6
         from user_vehicles v where v.id = $1::uuid and v.user_id = $2 and v.removed_at is null returning id::text`, [vehiculo, userId, v.que, v.fecha, v.mi, v.cada]);
    if (!r.rows[0]) return { ok: false as const, msg: NO };
    await recalcularProximo(c, userId, vehiculo);
    return { ok: true as const, id: r.rows[0].id };
  });
}
/* «Recordármelo» de una línea de «Recomendado pendiente» (historial): la línea es de una cita de esta persona y de este vehículo, rechazada. Si ya
   existe (nació al entregar) y estaba apagado, vuelve a activo con un ciclo nuevo. */
export async function recordarmelo(userId: string, lineaId: string): Promise<Res> {
  if (!esId(userId) || !/^\d{1,18}$/.test(String(lineaId ?? ""))) return { ok: false, msg: NO };
  return tx(async (c) => {
    await candado(c, userId);
    const l = (await c.query<{ veh: string; op: string; urg: string; hoy: string; t: Bi; city: string | null }>(
      `select o.vehicle_id::text as veh, o.id::text as op, l.urgency as urg, ${HOY("ci.timezone")}::text as hoy, o.city_id as city,
              jsonb_build_object('es', left(coalesce(nullif(l.title->>'es', ''), l.title->>'en'), 80), 'en', left(coalesce(nullif(l.title->>'en', ''), l.title->>'es'), 80)) as t
         from estimate_lines l join operations o on o.id = l.operation_id join user_vehicles v on v.id = o.vehicle_id and v.user_id = o.user_id and v.removed_at is null
         left join cities ci on ci.id = o.city_id
        where l.id = $1::bigint and l.decision = 'no' and o.user_id = $2 and o.kind = 'appointment'`, [lineaId, userId])).rows[0];
    if (!l || !l.t.es) return { ok: false as const, msg: NO };
    const due = new Date(Date.parse(`${l.hoy}T12:00:00Z`) + (DIAS_URGENCIA[l.urg] ?? 30) * 864e5).toISOString().slice(0, 10);
    const r = await c.query<{ id: string }>(
      `insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, source_line_id, operation_id) values ($1, $2::uuid, $3, 'recomendado', $4::jsonb, $5::date, $6::bigint, $7::bigint)
       on conflict (source_line_id) where source_line_id is not null
       do update set status = 'activo', cycle = vehicle_reminders.cycle + 1, due_on = excluded.due_on, snooze_until = null, notified_cycle = null, notified_snooze = null, updated_at = now()
        where vehicle_reminders.user_id = excluded.user_id and vehicle_reminders.status <> 'activo'
       returning id::text`, [userId, l.veh, l.city, JSON.stringify(l.t), due, lineaId, l.op]);
    const id = r.rows[0]?.id ?? (await c.query<{ id: string }>(`select id::text from vehicle_reminders where source_line_id = $1::bigint and user_id = $2`, [lineaId, userId])).rows[0]?.id;
    if (!id) return { ok: false as const, msg: NO };
    await recalcularProximo(c, userId, l.veh);
    return { ok: true as const, id };
  });
}

/* «Ya lo hice»: reinicia el ciclo desde hoy (y desde el millaje que dé, por registrarMillaje). Solo si sigue en el ciclo que la persona vio: dos
   toques a la vez (o el botón del aviso y el de la página) = un solo reinicio. Sin intervalo (lo recomendado, uno propio sin «cada»), queda hecho. */
export async function yaLoHice(userId: string, id: string, ciclo: number, millas?: number | null): Promise<boolean> {
  if (!esId(userId) || !esId(id) || !Number.isInteger(ciclo) || ciclo < 0) return false;
  return tx(async (c) => {
    await candado(c, userId); // antes de tomar la fila del recordatorio (revisión de D, hallazgo 3: el mismo orden que la entrega)
    const r = (await c.query<{ veh: string; hoy: string; m: number | null; mi: number | null }>(
      `update vehicle_reminders r set cycle = r.cycle + 1, snooze_until = null, notified_cycle = null, notified_snooze = null, next_check_on = null, updated_at = now(),
              status = case when r.every_months is null and r.every_miles is null then 'hecho' else 'activo' end
        where r.id = $1::uuid and r.user_id = $2 and r.status = 'activo' and r.removed_at is null and r.cycle = $3
       returning r.vehicle_id::text as veh, ${HOY(TZ_R)}::text as hoy, r.every_months as m, r.every_miles as mi`,
      [id, userId, ciclo])).rows[0];
    if (!r) return false;
    const mi = millas == null || millas === ("" as never) ? null : Math.round(Number(millas));
    if (mi != null) await registrarMillaje(c, { userId, vehiculo: r.veh }, mi, "user");
    if (r.m != null || r.mi != null) {
      const base = mi ?? (await c.query<{ m: number | null }>(`select mileage as m from user_vehicles where id = $1::uuid and user_id = $2`, [r.veh, userId])).rows[0]?.m ?? null;
      await c.query(`update vehicle_reminders set due_on = $3::date, due_miles = $4, updated_at = now() where id = $1::uuid and user_id = $2 and status = 'activo'`,
        [id, userId, r.m != null ? sumarMeses(r.hoy, r.m) : null, r.mi != null && base != null ? Math.min(2_000_000, base + r.mi) : null]);
      await recalcularProximo(c, userId, r.veh);
    }
    return true;
  });
}
/* «Recordar en 2 semanas»: aplaza y limpia la marca (el aviso del aplazamiento lleva otra llave: veh_rec:<id>:<ciclo>:<fecha>). Revisión de D (hallazgo 2):
   solo lo que YA TOCA (avisado en este ciclo y aplazamiento, o con la fecha vencida: la misma condición que «toca» en recordatoriosDe) y en el ciclo
   que la persona vio (el del aviso o el de la página, como «Ya lo hice»): un aviso viejo o uno que aún no vence no programa un «Ya toca» falso. */
export async function aplazar(userId: string, id: string, ciclo: number): Promise<boolean> {
  if (!esId(userId) || !esId(id) || !Number.isInteger(ciclo) || ciclo < 0) return false;
  return ((await db().query(
    `update vehicle_reminders r set snooze_until = ${HOY(TZ_R)} + ${APLAZAR_DIAS}, notified_cycle = null, notified_snooze = null,
            next_check_on = ${HOY(TZ_R)} + ${APLAZAR_DIAS}, updated_at = now()
      where r.id = $1::uuid and r.user_id = $2 and r.status = 'activo' and r.removed_at is null and r.cycle = $3
        and ((r.notified_cycle = r.cycle and r.notified_snooze is not distinct from r.snooze_until) or coalesce(r.next_check_on <= ${HOY(TZ_R)}, false))`, [id, userId, ciclo])).rowCount ?? 0) > 0;
}
/* «No me avises de esto»: lo apaga (no se borra). */
export async function apagar(userId: string, id: string): Promise<boolean> {
  if (!esId(userId) || !esId(id)) return false;
  return ((await db().query(`update vehicle_reminders set status = 'apagado', next_check_on = null, updated_at = now() where id = $1::uuid and user_id = $2 and status = 'activo' and removed_at is null`, [id, userId])).rowCount ?? 0) > 0;
}
/* «Reservar» (cambio 11): con el último negocio de ESTE vehículo (el de la cita que lo hizo nacer o la más reciente), solo el servicio y el vehículo:
   el vehículo pasa a ser el predeterminado (el que usa la cita) y, si el negocio sigue ofreciendo el mismo servicio, se abre ese servicio. Lo
   recomendado nunca lleva la línea, su precio ni su foto: solo abre el negocio. Sin negocio, la búsqueda del servicio. */
export async function reservar(userId: string, id: string): Promise<string | null> {
  if (!esId(userId) || !esId(id)) return null;
  const r = (await db().query<{ veh: string; tipo: TipoRec; t: string; biz: string | null; svc: string | null }>(
    `select r.vehicle_id::text as veh, r.kind as tipo, r.title->>'es' as t, b.id as biz,
            case when r.kind in ('aceite', 'rotacion', 'inspeccion') and exists (select 1 from items i where i.id = entero_o_nulo(o.details->>'svcId') and i.business_id = b.id and i.status = 'active')
                 then o.details->>'svcId' end as svc
       from vehicle_reminders r
       left join lateral (select x.business_id, x.details from operations x where x.user_id = r.user_id and x.kind = 'appointment'
                            and (x.id = r.operation_id or (r.operation_id is null and x.vehicle_id = r.vehicle_id)) order by (x.id = r.operation_id) desc, x.scheduled_at desc limit 1) o on true
       left join businesses b on b.id = o.business_id and b.status = 'active'
      where r.id = $1::uuid and r.user_id = $2 and r.removed_at is null`, [id, userId])).rows[0];
  if (!r) return null;
  await elegir(userId, r.veh);
  if (!r.biz) return `/buscar?q=${encodeURIComponent(r.t)}`;
  return r.svc ? `/n/${r.biz}?of=${r.svc}` : `/n/${r.biz}`;
}

/* ── El barrido (cada minuto, lib/barrido.ts) ──────────────────────────────────────────────────────────────────────────────────────────────── */
export async function barrerRecordatoriosVeh(): Promise<number> {
  if ((await valor("veh_recordatorios")) !== 1) return 0; // el interruptor del Super Admin, ANTES de reclamar (cambio 22)
  // Revisión de D (hallazgo 1) · «next_check_on <= mañana en UTC» es la cota que no depende de la ciudad (ninguna zona va más adelantada que UTC+14):
  // el índice del barrido corta ahí, y la comparación exacta por ciudad decide. Sin ella, cada minuto se recorría el índice entero (toda la noche).
  const R = (await db().query<{ id: string; uid: string; veh: string; ciclo: number; snz: string | null; t: Bi; avisa: boolean; carro: string; make: string }>(
    `update vehicle_reminders x set notified_cycle = x.cycle, notified_snooze = x.snooze_until, next_check_on = null, updated_at = now()
       from (select r.id, r.cycle, r.snooze_until,
                    (v.removed_at is null and ${ACTIVA} and coalesce(u.notif_prefs->>'veh', '') <> 'false') as avisa,
                    v.year::text || ' ' || v.model as carro, v.make
               from vehicle_reminders r join user_vehicles v on v.id = r.vehicle_id and v.user_id = r.user_id join users u on u.id = r.user_id
               left join cities ci on ci.id = u.home_city_id
              where r.status = 'activo' and r.removed_at is null and r.next_check_on <= ${HOY("ci.timezone")}
                and r.next_check_on <= (now() at time zone 'UTC')::date + 1
                and coalesce(r.snooze_until, ${HOY("ci.timezone")}) <= ${HOY("ci.timezone")}
                and (r.notified_cycle is distinct from r.cycle or r.notified_snooze is distinct from r.snooze_until)
                and extract(hour from now() at time zone coalesce(ci.timezone, 'America/New_York')) between ${cfgSql("veh_recordatorio_hora")} and 21
              order by r.next_check_on limit ${POR_CORRIDA} for update of r skip locked) s
      where x.id = s.id and x.status = 'activo' and x.cycle = s.cycle and x.snooze_until is not distinct from s.snooze_until
      returning x.id::text, x.user_id::text as uid, x.vehicle_id::text as veh, x.cycle as ciclo, x.snooze_until::text as snz, x.title as t, s.avisa, s.carro, s.make`)).rows;
  for (const x of R) {
    if (!x.avisa) continue;
    const marca = MARCAS.find((m) => m[0] === x.make && m[0] !== "otra")?.[1];
    await avisar(x.uid, "veh_recordatorio", { que: x.t, carro: { es: marca ? x.carro.replace(" ", ` ${marca} `) : x.carro, en: marca ? x.carro.replace(" ", ` ${marca} `) : x.carro } },
      { href: `/cuenta/vehiculos/${x.veh}?rec=${x.id}&c=${x.ciclo}`, ref: ["veh_rec", x.id], unaVez: `veh_rec:${x.id}:${x.ciclo}:${x.snz ?? 0}` });
  }
  return R.length;
}

/* ── Retiros nuevos (cambio 20) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
   vehicle_recall_seen (vehicle_id, campaign) es el registro propio. La línea base de un vehículo (sus retiros de hoy se marcan vistos SIN avisar: se
   ven en la tarjeta) se toma al agregarlo o editarlo (acciones de Mis vehículos y de la ficha, retirosVistos) y la deja anotada con una marca por
   modelo y año («#año|marca|modelo»): si el barrido encuentra un vehículo sin la marca de su modelo y año (los de antes de D-4, o uno editado), toma
   ahí la línea base, también sin avisar. El barrido recorre los vehículos cuando llega una carga nueva de NHTSA (geo_loads), por cursor y con tope;
   lo que no estaba en el registro sale en UN aviso por vehículo y carga (las campañas juntas: unaVez veh_retiro:<vehículo>:<carga>) y una campaña
   ya registrada nunca vuelve a avisar. Solo dentro de la hora de las ciudades activas. */
type Carro = { id: string; uid: string; make: string; model: string; year: number; base: boolean };
/* La marca de línea base («#año|marca|modelo») sale de UNA expresión SQL, la misma al escribirla (nuevasDe) y al buscarla (barrerRetirosVeh): calcularla
   en JS (toUpperCase y slice) daba otra cosa con «ß» o una colación distinta, y ese vehículo nunca salía de la línea base (revisión de D, hallazgo 5). */
const MARCA_SQL = (v: string) => `upper(left('#' || ${v}.year || '|' || ${v}.make || '|' || ${v}.model, 40))`;
async function nuevasDe(c: Pick<PoolClient, "query">, L: Carro[]): Promise<Map<string, number>> {
  const X = L.filter((v) => v.make !== "otra").map((v) => ({ k: v.id, make: MARCAS.find((m) => m[0] === v.make)?.[1] ?? null, model: v.model, year: v.year }));
  const r = await c.query<{ veh: string; n: number }>(
    `with c (k, make, model, year) as (select * from unnest($1::text[], $2::text[], $3::text[], $4::int[])),
          b (veh, base) as (select * from unnest($5::uuid[], $6::boolean[])),
          x as (select distinct c.k::uuid as veh, left(v.campaign, 40) as campaign from c join vehicle_recalls v on upper(v.make) = c.make and upper(v.model) = c.model and v.year = c.year
                union select b.veh, ${MARCA_SQL("uv")} from b join user_vehicles uv on uv.id = b.veh and uv.user_id = any($7::uuid[])),
          i as (insert into vehicle_recall_seen (vehicle_id, campaign, user_id, city_id, notified)
                select x.veh, x.campaign, uv.user_id, (select home_city_id from users where id = uv.user_id), not b.base and x.campaign !~ '^#'
                  from x join b on b.veh = x.veh join user_vehicles uv on uv.id = x.veh and uv.user_id = any($7::uuid[]) and uv.removed_at is null
                on conflict (vehicle_id, campaign) do nothing returning vehicle_id, notified)
     select vehicle_id::text as veh, count(*)::int as n from i where notified group by vehicle_id`,
    [...filasCruce(X), L.map((v) => v.id), L.map((v) => v.base), [...new Set(L.map((v) => v.uid))]]);
  return new Map(r.rows.map((x) => [x.veh, x.n]));
}
/* La línea base de UN vehículo de la persona (tras agregarlo o editarlo): sin avisar. */
export async function retirosVistos(userId: string, vehiculo: string): Promise<void> {
  if (!esId(userId) || !esId(vehiculo)) return;
  const v = (await db().query<Carro>(`select id::text, user_id::text as uid, make, model, year, true as base from user_vehicles where id = $1::uuid and user_id = $2 and removed_at is null`, [vehiculo, userId])).rows[0];
  if (v) await nuevasDe(db(), [v]);
}
export async function barrerRetirosVeh(tanda = POR_CORRIDA): Promise<number> {
  const ult = (await db().query<{ id: string | null }>(`select max(id)::text as id from geo_loads where kind = 'retiros' and status = 'ok'`)).rows[0]?.id;
  if (!ult) return 0;
  await db().query(`insert into veh_retiros_corrida (id, load_id) values (1, $1::bigint) on conflict (id) do nothing`, [ult]);
  await db().query(`update veh_retiros_corrida set load_id = $1::bigint, cursor_id = null, done_at = null, updated_at = now() where id = 1 and done_at is not null and load_id < $1::bigint`, [ult]);
  const e = (await db().query<{ load: string; cur: string | null; hecho: boolean }>(`select load_id::text as load, cursor_id::text as cur, done_at is not null as hecho from veh_retiros_corrida where id = 1`)).rows[0];
  if (!e || e.hecho) return 0;
  if ((await valor("veh_recordatorios")) !== 1) return 0; // el interruptor del Super Admin, antes de anotar nada
  const fuera = (await db().query(`select 1 from cities where status <> 'off' and extract(hour from now() at time zone timezone) not between ${cfgSql("veh_recordatorio_hora")} and 21 limit 1`)).rowCount;
  if (fuera) return 0; // de noche en alguna ciudad activa: espera (el cursor no avanza)
  const L = (await db().query<Carro & { avisa: boolean }>(
    `select v.id::text, v.user_id::text as uid, v.make, v.model, v.year, (${ACTIVA} and coalesce(u.notif_prefs->>'veh', '') <> 'false') as avisa,
            not exists (select 1 from vehicle_recall_seen s where s.vehicle_id = v.id and s.campaign = ${MARCA_SQL("v")}) as base
       from user_vehicles v join users u on u.id = v.user_id
      where v.removed_at is null and ($1::uuid is null or v.id > $1::uuid) order by v.id limit $2::int`, [e.cur, tanda])).rows;
  if (!L.length) { await db().query(`update veh_retiros_corrida set done_at = now(), updated_at = now() where id = 1`); return 0; }
  const N = await nuevasDe(db(), L);
  await db().query(`update veh_retiros_corrida set cursor_id = $1::uuid, updated_at = now() where id = 1`, [L[L.length - 1]!.id]);
  let n = 0;
  for (const v of L) {
    if (v.base || !N.get(v.id) || !v.avisa) continue;
    const marca = MARCAS.find((m) => m[0] === v.make && m[0] !== "otra")?.[1];
    await avisar(v.uid, "veh_retiro", { carro: { es: `${v.year} ${marca ? `${marca} ` : ""}${v.model}`, en: `${v.year} ${marca ? `${marca} ` : ""}${v.model}` } }, { href: `/cuenta/vehiculos/${v.id}`, ref: ["veh", v.id], unaVez: `veh_retiro:${v.id}:${e.load}` });
    n++;
  }
  return n;
}
