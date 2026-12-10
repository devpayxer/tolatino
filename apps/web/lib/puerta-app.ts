import "server-only";
import { db } from "./db";
import { equipo, mesas, type CtxPuerta } from "./puerta";
import { mesasEntregas } from "./puerta-flujo";
import type { Bi } from "./puerta-comun";

/* La app del portero · lo que arman sus pantallas Lista, Mesas, Más y Cierre (docs/diseno/plan/puerta-flujo-completo.md §1, §6 pantallas 27 a 34).
   Todo sale con el CtxPuerta que ya revisó accesoPuerta: solo ESTE evento y ESTA fecha. Nada trae teléfonos ni montos: nombre + inicial, tipo de
   boleto, últimos 4 del código y cuentas (guardianes sinVentaEnLaPuerta y puertaFlujoSinDatos). Las lecturas de otros archivos (lib/puerta.ts,
   lib/puerta-flujo.ts) se llaman SOLO desde aquí, para que un cambio de su firma toque un solo lugar. */
const bi = (x: Bi | null | undefined, es: boolean) => (x ? (es ? x.es : x.en || x.es) : "");

/* Los números de los filtros de la lista que la cabecera no trae: personas con mesa y cortesías de esta fecha. */
export async function conteosLista(ctx: CtxPuerta): Promise<{ conMesa: number; cortesias: number }> {
  const r = (await db().query<{ mesa: number; cortesias: number }>(
    `select coalesce(sum(t.admits) filter (where t.table_id is not null), 0)::int as mesa, coalesce(sum(t.admits) filter (where t.kind = 'comp'), 0)::int as cortesias
       from tickets t
      where t.event_id = $1::bigint and t.status in ('valid', 'used')
        and (t.event_date_id = $2::bigint or ($3::int = any(t.valid_days) and exists (select 1 from events e where e.id = t.event_id and e.kind = 'span')))`, [ctx.evento, ctx.fecha, ctx.dayIndex])).rows[0];
  return { conMesa: r?.mesa ?? 0, cortesias: r?.cortesias ?? 0 };
}

/* Mesas: cada grupo con su número, cuántos entraron, si llegó la mesa y lo entregado (N de M por cosa). */
export type EntregaApp = { tipo: string; nombre: string; dados: number; de: number };
export type GrupoMesa = { id: string; mesa: string; zona: string; nombre: string; de: number; entraron: number; numero: number | null; llego: string | null;
  /* Quién marcó la llegada (nombre + inicial) y en qué puerta (null = desde el panel), y la nota para el equipo (hasta 120, sin teléfonos). */
  llegoQuien: string | null; llegoPuerta: string | null; nota: string; entregas: EntregaApp[] };
export type MesasApp = {
  zonas: { id: string; zona: string; cantidad: number; seats: number; ocupadas: number[] }[];
  grupos: GrupoMesa[];
  /* Lo que se entrega en este evento: cómo se lee cada uno («Una por persona», «Uno por mesa»). */
  tipos: { id: string; nombre: string; por: "persona" | "mesa"; cantidad: number }[];
};
export async function mesasApp(ctx: CtxPuerta, es: boolean): Promise<MesasApp> {
  const [M, E, T] = await Promise.all([
    mesas(ctx, es),
    mesasEntregas({ puerta: ctx }, ctx.fecha, ctx.evento, es),
    db().query<{ id: string; nombre: Bi; por: "persona" | "mesa"; cantidad: number }>(
      `select h.id::text, h.name as nombre, h.per as por, h.qty as cantidad from event_handout_types h where h.event_id = $1::bigint and h.status = 'active' order by h.sort, h.id limit 20`, [ctx.evento]),
  ]);
  const por = new Map(E.map((x) => [x.id, x]));
  return {
    zonas: M.zonas,
    grupos: M.grupos.map((g) => { const e = por.get(g.id); return { ...g, llego: e?.llego || null, llegoQuien: e?.llegoQuien ?? null, llegoPuerta: e?.llegoPuerta ?? null, nota: e?.nota ?? "", entregas: e?.entregas ?? [] }; }),
    tipos: T.rows.map((x) => ({ id: x.id, nombre: bi(x.nombre, es), por: x.por, cantidad: x.cantidad })),
  };
}

/* Más: lo que lleva cada renglón (cuántas incidencias abiertas y cuántos porteros en la puerta). */
export async function masResumen(ctx: CtxPuerta): Promise<{ incidAbiertas: number; equipoActivo: number }> {
  const [i, e] = await Promise.all([
    db().query<{ n: number }>(`select count(*)::int as n from door_incidents where event_date_id = $1::bigint and status = 'open'`, [ctx.fecha]),
    db().query<{ n: number }>(`select count(*)::int as n from door_sessions where event_date_id = $1::bigint and ended_at is null`, [ctx.fecha]),
  ]);
  return { incidAbiertas: i.rows[0]?.n ?? 0, equipoActivo: e.rows[0]?.n ?? 0 };
}

/* Cierre: lo de SU puerta (cuántos dejó entrar, desde cuándo, lo que subió sin conexión) y lo de la noche que el resumen no trae. */
export async function cierreApp(ctx: CtxPuerta) {
  const [eq, m, ma] = await Promise.all([
    equipo(ctx.fecha, ctx.tz),
    db().query<{ n: number }>(`select count(*)::int as n from ticket_scans_ef s where s.event_date_id = $1::bigint and s.result = 'manual' and s.resolution = 'accepted'`, [ctx.fecha]),
    db().query<{ llegaron: number; total: number }>(
      `select count(a.id)::int as llegaron, count(*)::int as total from tickets t
         left join table_arrivals a on a.ticket_id = t.id and a.event_date_id = $2::bigint and a.undone_at is null
        where t.event_id = $1::bigint and bol_vale_en(t.id, $2::bigint) and t.table_id is not null and t.status in ('valid', 'used')`, [ctx.evento, ctx.fecha]),
  ]);
  const yo = eq.find((x) => x.sesion === ctx.sesion);
  return { tuPuerta: yo ? { entradas: yo.entradas, desde: yo.desde, sinConexion: yo.sinConexion } : null, aMano: m.rows[0]?.n ?? 0, mesas: ma.rows[0] ?? { llegaron: 0, total: 0 } };
}
