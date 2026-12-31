import "server-only";
import type { PoolClient } from "pg";
import type { Acceso } from "./acceso-db";
import { txAcceso } from "./acceso-db";
import { soloCobros, type DineroEquipo } from "./aviso-dinero";
import { CLASE_NOMBRE, type Bi, type Clase, type Modo, type Propuesta, type Resto } from "./catering-comun";
import { usd } from "./dinero-comun";
import { diaEvp, horaL } from "./evento-privado-comun";

/* C-8a y C-8b · Leer una solicitud y avisar de ella. Lo usan el motor de la persona (catering.ts), el del negocio (catering-panel.ts) y el del dinero (catering-cobro.ts). */
export type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; cambio?: true; tarjeta?: true; camino?: true; verificar?: import("./pagos/pasarela").Verificar };
export const no = (es: string, en: string, extra: { cambio?: true; tarjeta?: true; camino?: true } = {}) => ({ ok: false as const, msg: { es, en }, ...extra });
export const CAMBIO = no("Esta solicitud ya cambió. Actualiza la pantalla.", "This request already changed. Refresh the screen.", { cambio: true });
export const NO_EXISTE = no("Esa solicitud no existe.", "That request does not exist.");
/* Los «no» de la base (hint catering_…), dichos para una persona. */
const DE_LA_BASE: Record<string, Bi> = {
  catering_no_ofrece: { es: "Este negocio no lo ofrece en la app por ahora.", en: "This business isn’t offering it in the app right now." },
  catering_nueva: { es: "Te mandaron una propuesta más nueva. Mírala antes de aceptar.", en: "There is a newer proposal. Check it before accepting." },
  catering_vencida: { es: "Esta propuesta ya venció. No se cobró nada.", en: "This proposal expired. Nothing was charged." },
  catering_plazo: { es: "Ya pasó el plazo para cambiar este evento.", en: "The deadline to change this event has passed." },
  catering_fecha: { es: "Esa fecha ya pasó.", en: "That date has passed." },
  catering_propuestas: { es: "Ya mandaste el máximo de propuestas para esta solicitud. Escríbele por Mensajes.", en: "You already sent the most proposals for this request. Write them in Messages." },
  catering_cambios: { es: "Ya pediste el máximo de cambios. Escríbele por Mensajes.", en: "You already asked for the most changes. Write them in Messages." },
  catering_linea: { es: "Revisa las líneas: cada una con su nombre, cantidad y precio.", en: "Check the lines: each one with its name, quantity and price." },
  catering_alcohol: { es: "En una propuesta no va nada con alcohol. Quita esa línea o esas palabras.", en: "A proposal can’t include anything with alcohol. Remove that line or those words." },
  catering_tasa: { es: "Falta el impuesto de ese lugar, así que todavía no se puede mandar la propuesta.", en: "The tax for that location is missing, so the proposal can’t be sent yet." },
  catering_deposito: { es: "El nuevo total no puede ser menor que el depósito que ya se pagó.", en: "The new total can’t be less than the deposit already paid." },
  catering_parada: { es: "A esa hora el camión tiene una parada publicada. Cambia la hora o quita la parada.", en: "The truck has a published stop at that time. Change the time or remove the stop." },
  catering_quien: { es: "Quien va tiene que ser de tu equipo y tener su foto en Equipo.", en: "Whoever goes must be on your team and have a photo in Team." },
  catering_plato: { es: "Ese plato no se puede ofrecer aquí.", en: "That dish can’t be offered here." },
};
export function deLaBase(e: unknown): { ok: false; msg: Bi; cambio?: true } | null {
  const h = String((e as { hint?: string })?.hint ?? "");
  if (h === "catering_abiertas") { const n = String((e as { detail?: string }).detail ?? "3"); return no(`Puedes tener hasta ${n} solicitudes abiertas a la vez. Espera a que te contesten o retira una.`, `You can have up to ${n} open requests at once. Wait for a reply or withdraw one.`); }
  if (DE_LA_BASE[h]) return { ok: false, msg: DE_LA_BASE[h]! };
  return h.startsWith("catering_") ? CAMBIO : null;
}

export type Sol = { id: string; num: string; st: string; det: string | null; uid: string; biz: string; negocio: string; city: string; tz: string; clase: Clase; modo: Modo | null; zona: string; millas: number | null; cliente: string | null;
  ymd: string; m: number; dur: number; p: number; paso: boolean; total: number; dep: number; pagado: number; resto: Resto; plazoDias: number | null; plazo: string | null; aTiempo: boolean; restoHasta: string | null; pm: string | null; retenido: boolean;
  /* C24 · una visita de un chef de cada semana, y su plan. */ semanal: boolean; semana: string | null; /* Lo que se pierde al cancelar tarde: el depósito; en una visita de cada semana, ese mismo porcentaje. */ tarde: number };
const SEL = `select o.id::text, o.number as num, o.status as st, o.status_detail as det, o.user_id::text as uid, o.business_id as biz, b.name as negocio, o.city_id as city, c.timezone as tz, e.clase, e.modo, e.zona, e.millas::float as millas,
    nullif(u.first_name, '') || coalesce(' ' || left(nullif(u.last_name, ''), 1) || '.', '') as cliente,
    (o.scheduled_at at time zone c.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m,
    o.duration_min as dur, o.party_size as p, o.scheduled_at <= now() as paso, coalesce(o.total_cents, 0) as total, coalesce(o.deposit_cents, 0) as dep, catering_pagado(o.id) as pagado, e.resto, e.plazo_dias as "plazoDias",
    to_char(e.plazo_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as plazo, coalesce(now() < e.plazo_at, false) as "aTiempo", to_char(e.resto_hasta at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "restoHasta", e.pm,
    exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held') as retenido,
    e.cada_semana as semanal, e.semana_id::text as semana, case when e.cada_semana then coalesce((select round(q.total_cents * q.deposit_pct / 100.0) from catering_aceptaciones a join catering_propuestas q on q.id = a.propuesta_id where a.operation_id = o.id order by a.id desc limit 1), 0) else coalesce(o.deposit_cents, 0) end::int as tarde
  from operations o join catering_eventos e on e.operation_id = o.id join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id`;
type Quien = { usuario: string } | { negocio: string } | { sistema: string };
/* La fila, tomada o no. La persona solo encuentra las suyas y el negocio las suyas: además de RLS, va en la consulta. El candado va en su propia sentencia: la lectura de después ve lo que dejó quien lo tenía. */
export async function leer(c: PoolClient, quien: Quien, numero: string, tomar = false): Promise<Sol | null> {
  const de = "usuario" in quien ? quien.usuario : "negocio" in quien ? quien.negocio : null;
  if (tomar && !(await c.query(`select 1 from operations o where o.kind = 'private_event' and o.number = $1 and ($2::text is null or $2::text in (o.user_id::text, o.business_id)) for update`, [numero, de])).rowCount) return null;
  return (await c.query<Sol>(`${SEL} where o.kind = 'private_event' and o.number = $1 and ($2::text is null or $2::text in (o.user_id::text, o.business_id))`, [numero, de])).rows[0] ?? null;
}
export const leerSuelta = (numero: string): Promise<Sol | null> => txAcceso({ sistema: "catering" }, (c) => leer(c, { sistema: "catering" }, numero));
export async function propuestas(c: PoolClient, op: string): Promise<Propuesta[]> {
  const U = `at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'`;
  // nosemgrep: tolatino-sql-con-texto-interpolado — U es un texto fijo de este archivo
  return (await c.query<Propuesta>(`select q.id::text, q.version as v, q.kind, (q.starts_at at time zone c.timezone)::date::text as ymd, (extract(hour from q.starts_at at time zone c.timezone) * 60 + extract(minute from q.starts_at at time zone c.timezone))::int as m,
      q.duration_min as dur, q.party_size as p, q.lines as lineas, q.incluye, q.nota, q.subtotal_cents as sub, q.tax_pct::float as tasa, q.tax_cents as tax, q.total_cents as total, q.deposit_pct as pct, q.deposit_cents as dep, q.plazo_dias as "plazoDias",
      to_char(q.plazo_at ${U}) as plazo, to_char(q.valid_until ${U}) as vence, q.estado, catering_paga_hoy(q.total_cents, q.deposit_cents, q.plazo_at, q.starts_at) as "hoyPaga"
    from catering_propuestas_ef q join cities c on c.id = q.city_id where q.operation_id = $1::bigint order by q.version`, [op])).rows;
}
export async function ev(c: PoolClient, op: string, kind: string, actor: "user" | "member" | "system" | "admin", actorId: string | null, note?: Bi): Promise<void> {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, note ? JSON.stringify(note) : null]);
}

/* ── Los avisos ── Ninguno lleva la dirección ni las alergias. */
export const hrefCliente = (numero: string) => `/evento-comida/${numero}`;
export const hrefNegocio = (biz: string, numero: string) => `/panel/${biz}/hoy?det=cat:${numero}`;
/* Un momento (ISO) en la hora de la ciudad del evento: «viernes 5 de junio, 3 PM». */
export function cuando(iso: string, tz: string): Bi {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const ymd = `${p.year}-${p.month}-${p.day}`, h = horaL(Number(p.hour) * 60 + Number(p.minute));
  return { es: `${diaEvp(ymd, true)}, ${h}`, en: `${diaEvp(ymd, false)}, ${h}` };
}
type Extra = Record<string, string | Bi>;
const comunes = (s: Sol): Extra => ({ negocio: s.negocio, cliente: s.cliente ?? { es: "Cliente", en: "Customer" }, que: CLASE_NOMBRE[s.clase], dia: { es: diaEvp(s.ymd, true), en: diaEvp(s.ymd, false) }, hora: horaL(s.m), personas: String(s.p), total: usd(s.total) });
/* unaVez: el mismo aviso no sale dos veces aunque el barrido lo repita. true: quedó (o ya estaba). */
export async function alCliente(s: Sol, tpl: string, extra: Extra = {}, unaVez?: string): Promise<boolean> {
  const { avisar } = await import("./avisos");
  return (await avisar(s.uid, tpl, { ...comunes(s), ...extra }, { href: hrefCliente(s.num), ref: ["private_event", s.num], negocio: s.biz, unaVez: unaVez ?? `${tpl}:${s.num}` }).catch(() => false)) !== false;
}
export async function alNegocio(s: Sol, tpl: string, extra: Extra & { dinero?: Bi } = {}, unaVez?: string): Promise<boolean> {
  const { avisarNegocio } = await import("./avisos"), { dinero, ...resto } = extra;
  return avisarNegocio(s.biz, tpl, { ...comunes(s), ...resto, dinero: dinero && "sin" in dinero ? (dinero as DineroEquipo) : soloCobros(dinero ?? { es: "", en: "" }) }, { href: hrefNegocio(s.biz, s.num), ref: ["private_event", s.num], unaVez: unaVez ?? `${tpl}:${s.num}` }).catch(() => false);
}
export type { Acceso };
