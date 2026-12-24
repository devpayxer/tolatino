import "server-only";
import { CITA_APROBADO, CITA_DESDE, CITA_HASTA } from "./cita-precio";
/* 23 dic · Hogar H-7 (docs/diseno/plan/hogar-7.md) · Mi casa en el servidor: los equipos de la casa, «Lo hice yo», el historial con sus recibos y las garantías vivas. Comparado:
   Thumbtack (perfil de la casa con sus equipos) y Centriq (cada equipo con su garantía). Reglas:
   · Las tablas van SIN RLS, como las del vehículo: toda consulta lleva user_id, y solo este archivo y lib/recordatorios-casa.ts las nombran (guardián casaSoloSuya).
   · El historial no se copia: son las citas de la persona cuya casa (details.casa.id) es esa. La garantía es la copia que guardó cada cita (0831), nunca la de hoy.
   · Quitar no borra: apaga sus recordatorios en la misma transacción. Una casa con un plan vivo no se quita: antes se cancela o se cambia el plan.
   · Agregar y editar la casa sigue siendo guardarCasa (lib/oficios-publico.ts): una sola validación. */
import type { PoolClient } from "pg";
import type { Bi } from "./confianza-comun";
import { db, tx } from "./db";

type Q = Pick<PoolClient, "query">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const esId = (x: unknown): x is string => typeof x === "string" && UUID.test(x);
export const MAX_EQUIPOS = 40, MAX_APUNTES = 300, POR_PAGINA = 10;
export type Res = { ok: true; id: string } | { ok: false; msg: Bi };
export const NO: Bi = { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." };
/* Una persona, una fila a la vez: dos toques no pasan los topes ni dejan dos recordatorios del mismo equipo. */
export const candado = (c: Q, userId: string) => c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`casa:${userId}`]);
export const limpiar = (s: unknown, max: number) => String(s ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const fechaOk = (s: unknown): s is string => { const f = String(s ?? ""), t = Date.parse(`${f}T12:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(f) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === f && f >= "1950-01-01" && f < "2100-01-01"; };

/* ── Las casas ── */
export type MiCasa = { id: string; address: string; dir: string; kind: string; tenure: string; beds: number | null; baths: number | null; sqft: number | null; year: string | null; pets: string | null; heat: string | null; heatAge: string | null; wh: string | null; whAge: string | null; access: string | null; def: boolean; viva: boolean; /* false: la persona borró esa dirección; la reserva ya no usa esta casa */ equipos: number; tocan: number };
const DIR = `concat_ws(', ', a.street || coalesce(' ' || nullif(a.apt, ''), ''), a.zip)`;
const LISTA = `select h.id::text, h.address_id::text as address, ${DIR} as dir, h.kind, h.tenure, h.beds, h.baths::float as baths, h.sqft, h.year_band as year, h.pets, h.heat, h.heat_age as "heatAge", h.water_heater as wh, h.wh_age as "whAge", h.access_note as access, h.is_default as def, a.removed_at is null as viva,
         (select count(*)::int from home_equipment e where e.home_id = h.id and e.user_id = $1 and e.removed_at is null) as equipos,
         (select count(*)::int from home_reminders r where r.home_id = h.id and r.user_id = $1 and r.status = 'activo' and r.removed_at is null and coalesce(r.snooze_until, r.due_on) <= hoy_de_persona($1)) as tocan
    from user_homes h join user_addresses a on a.id = h.address_id
   where h.user_id = $1 and h.removed_at is null`;
/* El día de hoy de la persona (el mismo con que se comparan sus recordatorios y sus apuntes): las pantallas no lo sacan del reloj del navegador. */
export async function hoyDe(userId: string): Promise<string> {
  return (await db().query<{ d: string }>(`select hoy_de_persona($1::uuid)::text as d`, [userId])).rows[0]!.d;
}
export async function misCasas(userId: string): Promise<MiCasa[]> {
  return esId(userId) ? (await db().query<MiCasa>(`${LISTA} order by h.is_default desc, h.created_at desc, h.id limit 20`, [userId])).rows : [];
}
export async function miCasa(userId: string, id: string): Promise<MiCasa | null> {
  return esId(userId) && esId(id) ? (await db().query<MiCasa>(`${LISTA} and h.id = $2::uuid`, [userId, id])).rows[0] ?? null : null;
}
export async function quitarCasa(userId: string, id: string): Promise<Res> {
  if (!esId(userId) || !esId(id)) return { ok: false, msg: NO };
  return tx(async (c) => {
    await candado(c, userId);
    if (!(await c.query(`select 1 from user_homes where id = $1::uuid and user_id = $2 and removed_at is null for update`, [id, userId])).rowCount) return { ok: false as const, msg: NO };
    if ((await c.query(`select 1 from plan_subscriptions where home_id = $1::uuid and user_id = $2 and status in ('active', 'paused') limit 1`, [id, userId])).rowCount)
      return { ok: false as const, msg: { es: "Esta casa tiene un plan activo. Cancela el plan antes de quitarla.", en: "This home has an active plan. Cancel the plan before removing it." } };
    await c.query(`update home_reminders set status = 'apagado', updated_at = now() where home_id = $1::uuid and user_id = $2 and status = 'activo'`, [id, userId]);
    await c.query(`update user_homes set removed_at = now(), is_default = false, updated_at = now() where id = $1::uuid and user_id = $2`, [id, userId]);
    // Queda una predeterminada: la más reciente de las que siguen.
    await c.query(`update user_homes set is_default = true, updated_at = now() where user_id = $1 and id = (select h.id from user_homes h join user_addresses a on a.id = h.address_id and a.removed_at is null where h.user_id = $1 and h.removed_at is null order by h.is_default desc, h.created_at desc, h.id limit 1)`, [userId]);
    return { ok: true as const, id };
  });
}

/* ── Los equipos ── */
export type TipoEquipo = { key: string; t: Bi; tarea: Bi | null; cada: number | null };
export async function tiposEquipo(): Promise<TipoEquipo[]> {
  return (await db().query<TipoEquipo>(`select key, name as t, task as tarea, every_months::int as cada from home_equipment_kinds where active order by sort, key`)).rows;
}
export type Equipo = { id: string; kind: string; t: Bi; nombre: string | null; marca: string | null; modelo: string | null; anio: number | null; garantia: string | null; garantiaViva: boolean; nota: string | null; tarea: Bi | null; cada: number | null; recordatorio: boolean };
export async function equiposDe(userId: string, casa: string): Promise<Equipo[]> {
  if (!esId(userId) || !esId(casa)) return [];
  return (await db().query<Equipo>(
    `select e.id::text, e.kind, k.name as t, e.name as nombre, e.brand as marca, e.model as modelo, e.year::int as anio, e.warranty_until::text as garantia, coalesce(e.warranty_until >= hoy_de_persona($1), false) as "garantiaViva", e.note as nota, k.task as tarea, k.every_months::int as cada,
            exists (select 1 from home_reminders r where r.equipment_id = e.id and r.user_id = $1 and r.status = 'activo' and r.removed_at is null) as recordatorio
       from home_equipment e join home_equipment_kinds k on k.key = e.kind
      where e.user_id = $1 and e.home_id = $2::uuid and e.removed_at is null order by k.sort, e.created_at, e.id limit 80`, [userId, casa])).rows;
}
export type EquipoIn = { kind: string; nombre?: string | null; marca?: string | null; modelo?: string | null; anio?: number | null; garantia?: string | null; nota?: string | null };
type EquipoLimpio = { kind: string; nombre: string | null; marca: string | null; modelo: string | null; anio: number | null; garantia: string | null; nota: string | null };
export function validarEquipo(p: EquipoIn): { ok: true; v: EquipoLimpio } | { ok: false; msg: Bi } {
  const kind = String(p?.kind ?? ""), nombre = limpiar(p?.nombre, 60) || null, anio = p?.anio == null || p.anio === ("" as never) ? null : Math.round(Number(p.anio)), garantia = p?.garantia || null;
  if (!/^[a-z_]{2,30}$/.test(kind)) return { ok: false, msg: { es: "Elige qué equipo es.", en: "Pick what it is." } };
  if (kind === "otro" && !nombre) return { ok: false, msg: { es: "Escribe qué equipo es.", en: "Type what it is." } };
  if (anio != null && !(anio >= 1950 && anio <= new Date().getUTCFullYear() + 1)) return { ok: false, msg: { es: "Revisa el año.", en: "Check the year." } };
  if (garantia && !fechaOk(garantia)) return { ok: false, msg: { es: "Revisa la fecha de la garantía.", en: "Check the warranty date." } };
  return { ok: true, v: { kind, nombre, marca: limpiar(p?.marca, 40) || null, modelo: limpiar(p?.modelo, 40) || null, anio, garantia, nota: limpiar(p?.nota, 300) || null } };
}
export async function guardarEquipo(userId: string, casa: string, id: string | null, p: EquipoIn): Promise<Res> {
  if (!esId(userId) || !esId(casa) || (id != null && !esId(id))) return { ok: false, msg: NO };
  const V = validarEquipo(p);
  if (!V.ok) return V;
  const v = V.v, vals = [userId, casa, v.kind, v.nombre, v.marca, v.modelo, v.anio, v.garantia, v.nota];
  return tx(async (c) => {
    await candado(c, userId);
    if (!(await c.query(`select 1 from home_equipment_kinds where key = $1 and active`, [v.kind])).rowCount) return { ok: false as const, msg: { es: "Elige qué equipo es.", en: "Pick what it is." } };
    if (id) {
      // Cambiar el tipo cambia la tarea: el recordatorio del tipo anterior se apaga.
      await c.query(`update home_reminders r set status = 'apagado', updated_at = now() from home_equipment e where e.id = $1::uuid and e.user_id = $2 and e.home_id = $4::uuid and e.removed_at is null and e.kind <> $3 and r.equipment_id = e.id and r.user_id = $2 and r.status = 'activo'`, [id, userId, v.kind, casa]);
      const r = await c.query(`update home_equipment set kind = $3, name = $4, brand = $5, model = $6, year = $7, warranty_until = $8::date, note = $9, updated_at = now()
                                where id = $10::uuid and user_id = $1 and home_id = $2::uuid and removed_at is null and exists (select 1 from user_homes h where h.id = $2::uuid and h.user_id = $1 and h.removed_at is null)`, [...vals, id]);
      return r.rowCount ? { ok: true as const, id } : { ok: false as const, msg: NO };
    }
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from home_equipment where user_id = $1 and home_id = $2::uuid and removed_at is null`, [userId, casa])).rows[0]!.n;
    if (n >= MAX_EQUIPOS) return { ok: false as const, msg: { es: `Esta casa ya tiene ${MAX_EQUIPOS} equipos. Quita uno para agregar otro.`, en: `This home already has ${MAX_EQUIPOS} items. Remove one to add another.` } };
    const r = (await c.query<{ id: string }>(`insert into home_equipment (user_id, home_id, city_id, kind, name, brand, model, year, warranty_until, note)
        select h.user_id, h.id, (select home_city_id from users where id = h.user_id), $3, $4, $5, $6, $7, $8::date, $9 from user_homes h where h.id = $2::uuid and h.user_id = $1 and h.removed_at is null returning id::text`, vals)).rows[0];
    return r ? { ok: true as const, id: r.id } : { ok: false as const, msg: NO };
  });
}
export async function quitarEquipo(userId: string, id: string): Promise<boolean> {
  if (!esId(userId) || !esId(id)) return false;
  return tx(async (c) => {
    await candado(c, userId);
    const r = await c.query(`update home_equipment set removed_at = now(), updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId]);
    if (r.rowCount) await c.query(`update home_reminders set status = 'apagado', updated_at = now() where equipment_id = $1::uuid and user_id = $2 and status = 'activo'`, [id, userId]);
    return !!r.rowCount;
  });
}

/* ── «Lo hice yo» ── */
export type Apunte = { id: string; ymd: string; que: string; costo: number | null; nota: string | null; equipo: string | null };
export type ApunteIn = { fecha: string; que: string; costo?: string | null; nota?: string | null; equipo?: string | null };
/* «24.99», «24,99», «1,250» y «$1,250.50» en centavos; lo que no se entiende es NaN (se dice, no se adivina). */
export function costoDeTexto(x: unknown): number {
  const s = String(x ?? "").replace(/[$\s]/g, ""), t = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s) ? s.replace(/,/g, "") : /^\d+([.,]\d{1,2})?$/.test(s) ? s.replace(",", ".") : "";
  const n = t ? Math.round(Number(t) * 100) : NaN;
  return n <= 100_000_000 ? n : NaN;
}
export type Pagina<T> = { filas: T[]; sigue: string | null };
export async function anotar(userId: string, casa: string, p: ApunteIn): Promise<Res> {
  if (!esId(userId) || !esId(casa)) return { ok: false, msg: NO };
  const que = limpiar(p?.que, 80), nota = limpiar(p?.nota, 300) || null, costo = String(p?.costo ?? "").trim() ? costoDeTexto(p.costo) : null, equipo = p?.equipo || null;
  if (que.length < 2) return { ok: false, msg: { es: "Escribe qué se hizo.", en: "Type what was done." } };
  if (!fechaOk(p?.fecha)) return { ok: false, msg: { es: "Elige la fecha (hoy o antes).", en: "Pick the date (today or before)." } };
  if (Number.isNaN(costo)) return { ok: false, msg: { es: "Revisa cuánto costó.", en: "Check the cost." } };
  if (equipo && !esId(equipo)) return { ok: false, msg: NO };
  return tx(async (c) => {
    await candado(c, userId);
    if ((await c.query(`select 1 where $1::date > hoy_de_persona($2)`, [p.fecha, userId])).rowCount) return { ok: false as const, msg: { es: "Elige la fecha (hoy o antes).", en: "Pick the date (today or before)." } };
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from home_services where user_id = $1 and home_id = $2::uuid and removed_at is null`, [userId, casa])).rows[0]!.n;
    if (n >= MAX_APUNTES) return { ok: false as const, msg: { es: `Esta casa ya tiene ${MAX_APUNTES} apuntes. Quita alguno para anotar otro.`, en: `This home already has ${MAX_APUNTES} entries. Remove one to add another.` } };
    if (equipo && !(await c.query(`select 1 from home_equipment where id = $1::uuid and user_id = $2 and home_id = $3::uuid and removed_at is null`, [equipo, userId, casa])).rowCount) return { ok: false as const, msg: NO };
    const r = (await c.query<{ id: string }>(`insert into home_services (user_id, home_id, equipment_id, city_id, done_on, what, cost_cents, note)
        select h.user_id, h.id, $3::uuid, (select home_city_id from users where id = h.user_id), $4::date, $5, $6, $7 from user_homes h where h.id = $2::uuid and h.user_id = $1 and h.removed_at is null returning id::text`,
      [userId, casa, equipo, p.fecha, que, costo, nota])).rows[0];
    return r ? { ok: true as const, id: r.id } : { ok: false as const, msg: NO };
  });
}
export async function quitarApunte(userId: string, id: string): Promise<boolean> {
  return esId(userId) && esId(id) && ((await db().query(`update home_services set removed_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId])).rowCount ?? 0) > 0;
}
const CUR_A = /^(\d{4}-\d{2}-\d{2})\|([0-9a-f-]{36})$/, CUR_H = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/;
export async function apuntes(userId: string, casa: string, cursor: string | null = null): Promise<Pagina<Apunte> | null> {
  if (!(await miCasa(userId, casa))) return null;
  const m = CUR_A.exec(String(cursor ?? ""));
  const L = (await db().query<Apunte>(
    `select s.id::text, s.done_on::text as ymd, s.what as que, s.cost_cents as costo, s.note as nota, s.equipment_id::text as equipo from home_services s
      where s.home_id = $2::uuid and s.user_id = $1 and s.removed_at is null and ($3::date is null or (s.done_on, s.id) < ($3::date, $4::uuid))
      order by s.done_on desc, s.id desc limit ${POR_PAGINA + 1}`, [userId, casa, m?.[1] ?? null, m?.[2] ?? null])).rows;
  const filas = L.slice(0, POR_PAGINA), u = filas.at(-1);
  return { filas, sigue: L.length > POR_PAGINA && u ? `${u.ymd}|${u.id}` : null };
}

/* ── El historial y las garantías ── */
export type CitaCasa = { numero: string; negocio: string; svc: Bi; ymd: string; st: "ok" | "done"; total: number; desde: boolean; hasta: number | null; garantia: { meses: number; cubre: string[]; noCubre: string[]; hasta: string; vigente: boolean } | null };
/* La garantía empieza el día en que se terminó el trabajo, en la ciudad de la cita. Postgres suma los meses (31 ene + 1 mes = 28 feb). */
const CITA = `select o.id::text as k, to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso, o.number as numero, b.name as negocio, coalesce(o.details->'svc', jsonb_build_object('es', '', 'en', '')) as svc,
         (o.scheduled_at at time zone ci.timezone)::date::text as ymd, case when o.status = 'done' then 'done' else 'ok' end as st, coalesce(${CITA_APROBADO("o")}, o.total_cents, 0) as total, ${CITA_DESDE("o")} as desde, ${CITA_HASTA("o")} as hasta,
         case when w.operation_id is not null and o.status = 'done' and o.done_at is not null then jsonb_build_object('meses', w.months, 'cubre', w.covers, 'noCubre', w.excludes,
              'hasta', ((o.done_at at time zone ci.timezone)::date + make_interval(months => w.months))::date::text,
              'vigente', ((o.done_at at time zone ci.timezone)::date + make_interval(months => w.months))::date >= (now() at time zone ci.timezone)::date) end as garantia
    from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id left join operation_warranties w on w.operation_id = o.id
   where o.user_id = $1 and o.kind = 'appointment' and o.details->>'rubro' = 'hogar' and o.details#>>'{casa,id}' = $2 and o.status in ('confirmed', 'done') and coalesce(o.status_detail, '') <> 'noshow'`;
export async function historialCasa(userId: string, casa: string, cursor: string | null = null): Promise<Pagina<CitaCasa> | null> {
  if (!(await miCasa(userId, casa))) return null;
  const m = CUR_H.exec(String(cursor ?? ""));
  const L = (await db().query<CitaCasa & { k: string; iso: string }>(`${CITA} and ($3::timestamptz is null or (o.scheduled_at, o.id) < ($3::timestamptz, $4::bigint)) order by o.scheduled_at desc, o.id desc limit ${POR_PAGINA + 1}`,
    [userId, casa, m?.[1] ?? null, m?.[2] ?? null])).rows;
  const filas = L.slice(0, POR_PAGINA), u = filas.at(-1);
  return { filas: filas.map(({ k: _k, iso: _i, ...x }) => x), sigue: L.length > POR_PAGINA && u ? `${u.iso}|${u.k}` : null };
}
/* Las que siguen vivas, la que vence antes primero. */
export async function garantiasVivas(userId: string, casa: string): Promise<CitaCasa[]> {
  if (!(await miCasa(userId, casa))) return [];
  return (await db().query<CitaCasa>(`select x.numero, x.negocio, x.svc, x.ymd, x.st, x.total, x.desde, x.hasta, x.garantia from (${CITA}) x where (x.garantia->>'vigente')::boolean order by x.garantia->>'hasta', x.numero limit 20`, [userId, casa])).rows;
}

/* ── Super Admin › Usuarios 360°: sus casas ── Solo después de usuario360() (permiso usr:ver y su ciudad). Sin la calle, sin las notas y sin lo que anotó: para ayudar basta con qué casa es, cuántos equipos y qué recordatorios tiene. */
export type Casa360 = { id: string; zip: string | null; kind: string; tenure: string; beds: number | null; baths: number | null; def: boolean; equipos: number; recs: number; quitada: string | null };
export async function casas360(userId: string): Promise<Casa360[]> {
  if (!esId(userId)) return [];
  return (await db().query<Casa360>(
    `select h.id::text, a.zip, h.kind, h.tenure, h.beds, h.baths::float as baths, h.is_default as def, h.removed_at::text as quitada,
            (select count(*)::int from home_equipment e where e.home_id = h.id and e.user_id = $1 and e.removed_at is null) as equipos,
            (select count(*)::int from home_reminders r where r.home_id = h.id and r.user_id = $1 and r.status = 'activo' and r.removed_at is null) as recs
       from user_homes h left join user_addresses a on a.id = h.address_id where h.user_id = $1 order by h.removed_at is not null, h.is_default desc, h.created_at desc, h.id limit 30`, [userId])).rows;
}
