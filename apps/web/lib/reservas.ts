import { cuentaActiva } from "./cuenta-activa";
import { notaLinea } from "./nota-linea";
import { VE_LA_CASA_MESA } from "./lugar-pedido";
import "server-only";
import { soloLectura } from "./vista-equipo";
import { diasEspeciales, diasEspecialesVarios, horasDelDia, type DiasEsp } from "./dias-especiales";
import { ESTADO_NEGOCIO, sinParte, textoParte, type LoAceptado } from "./partes-vivas";
import type { PoolClient } from "pg";
import { db, tx, txAuditada, type AlGuardar } from "./db";
import { foto } from "./directorio";
import { PUNTO_PUBLICO } from "./punto";
import type { Lang } from "./idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cfgSql } from "./config";
import { LIMITE_SQL } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";

/* Reservación de mesa (Fase 2 · bloque 2e; prototipo neg-rsv.js TLRsv y rsvVals / rsvDetVals / rsvStVals; Panel v2
   Lo que vendes › Reservaciones). La disponibilidad es real: las mesas de cada área por tamaño (menos las que no se
   reservan), contra las reservaciones y retenciones que se cruzan en el tiempo. El servidor decide; la pantalla muestra.
   Minutos desde las 0:00 de la ciudad del negocio. Sin tareas programadas: lo vencido se cierra al leer. */

type Bi = { es: string; en: string };
export const AREAS: Record<string, Bi> = { salon: { es: "Salón", en: "Dining room" }, terraza: { es: "Terraza", en: "Patio" }, barra: { es: "Barra", en: "Bar" } };
export const TURNOS: Record<string, Bi> = { almuerzo: { es: "Almuerzo", en: "Lunch" }, cena: { es: "Cena", en: "Dinner" } };
const SZ = [2, 4, 6, 8] as const;
export const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const m2hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hm2m = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return h * 60 + m; };

export type Ajustes = {
  areas: Record<string, { on: boolean; t: Record<string, number> }>; join: boolean; joinMax: number; walk: number; dur: number; days: number[] | null;
  periods: Record<string, { on: boolean; f: number; t: number }>; auto: boolean; hold: number; cxH: number; minH: number; maxD: number; reply: number;
};
const FABRICA: Ajustes = {
  areas: { salon: { on: true, t: { 2: 4, 4: 6, 6: 2, 8: 0 } }, terraza: { on: true, t: { 2: 3, 4: 3, 6: 0, 8: 0 } }, barra: { on: false, t: { 2: 4, 4: 0, 6: 0, 8: 0 } } },
  join: true, joinMax: 8, walk: 0, dur: 90, days: null, periods: { almuerzo: { on: true, f: 720, t: 930 }, cena: { on: true, f: 1050, t: 1230 } },
  auto: false, hold: 15, cxH: 2, minH: 1, maxD: 14, reply: 10,
};

type Q = { query: PoolClient["query"] } | ReturnType<typeof db>;
type Ctx = {
  id: string; name: string; tz: string; plan: string; phone: string | null; address: string | null; alConfirmar: boolean; lat: number | null; lng: number | null;
  mods: string[]; off: Record<string, { reason?: string }>; hoy: string; dow: number; now: number; s: Ajustes;
  horas: Record<number, [number, number][]>; cerradoHasta: string | null; cerradoHoy: boolean; de: DiasEsp;
};

type FilaCtx = {
  id: string; name: string; tz: string; plan: string; phone: string | null; address: string | null; alConfirmar: boolean; lat: number | null; lng: number | null; mods: string[];
  off: Record<string, { reason?: string }>; hoy: string; dow: number; hm: string; s: Record<string, unknown> | null; cerrado_hasta: string | null; cerrado_hoy: boolean;
};
/* Las columnas del negocio que arman su contexto (una o varias filas: «Otros restaurantes con mesa» las lee juntas). */
const COLS_CTX = `b.id, b.name, ci.timezone as tz, coalesce(st.plan, 'free') as plan, b.phone, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", ${PUNTO_PUBLICO("b")},
            b.modules_on as mods, b.modules_off as off,
            (now() at time zone ci.timezone)::date::text as hoy, extract(dow from now() at time zone ci.timezone)::int as dow, to_char(now() at time zone ci.timezone, 'HH24:MI') as hm,
            to_jsonb(rs) as s, (b.temp_closed_until at time zone ci.timezone)::date::text as cerrado_hasta, coalesce(b.closed_on = (now() at time zone ci.timezone)::date, false) as cerrado_hoy`;
/* El contexto de un negocio con sus filas ya leídas: ajustes (o los de fábrica), horario de la semana y días especiales. Puro. */
function armarCtx(b: FilaCtx, hrs: { weekday: number; open: boolean; ranges: [string, string][] }[], de: DiasEsp): Ctx {
  const horas: Record<number, [number, number][]> = {};
  for (const d of hrs) horas[d.weekday] = d.open ? d.ranges.map(([a, z]) => { const A = hm2m(a), Z = hm2m(z); return [A, Z <= A ? Z + 1440 : Z] as [number, number]; }) : [];
  const x = b.s as Record<string, never> | null;
  const s: Ajustes = x ? {
    areas: x.areas ?? FABRICA.areas, join: x.join_tables ?? true, joinMax: x.join_max ?? 8, walk: x.walk_in ?? 0, dur: x.dur_min ?? 90, days: x.days ?? null,
    periods: x.periods ?? FABRICA.periods, auto: x.auto_confirm ?? false, hold: x.hold_min ?? 15, cxH: x.cancel_free_h ?? 2, minH: x.min_ahead_h ?? 1, maxD: x.max_days ?? 14, reply: x.reply_min ?? 10,
  } : FABRICA;
  return { id: b.id, name: b.name, tz: b.tz, plan: b.plan, phone: b.phone, address: b.address, alConfirmar: b.alConfirmar, lat: b.lat, lng: b.lng, mods: b.mods ?? [], off: b.off ?? {}, hoy: b.hoy, dow: b.dow,
    now: hm2m(b.hm), s, horas, cerradoHasta: b.cerrado_hasta, cerradoHoy: b.cerrado_hoy, de };
}
/* El negocio, sus ajustes (o los de fábrica) y su horario. */
async function contexto(c: Q, negocio: string, o: LoAceptado = {}): Promise<Ctx | null> {
  const r = await (c as ReturnType<typeof db>).query<FilaCtx>(
    `select ${COLS_CTX}
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache st on st.business_id = b.id
       left join reservation_settings rs on rs.business_id = b.id
      where b.id = $1 and ${ESTADO_NEGOCIO("$2")}`, [negocio, !!o.loAceptado]);
  const b = r.rows[0];
  if (!b) return null;
  const h = await (c as ReturnType<typeof db>).query<{ weekday: number; open: boolean; ranges: [string, string][] }>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [negocio]);
  // 9n-10 · Días especiales y temporada (feriados, vacaciones, días con otras horas, fuera de temporada) para los días que se ofrecen.
  const de = await diasEspeciales(c as ReturnType<typeof db>, negocio, b.hoy, 60);
  return armarCtx(b, h.rows, de);
}

const fecha = (hoy: string, i: number) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); };
const dowDe = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const tablasDe = (a: { t: Record<string, number> }) => Object.fromEntries(SZ.map((z) => [z, Math.max(0, Math.round(Number(a.t?.[z]) || 0))])) as Record<number, number>;
const total = (t: Record<number, number>) => SZ.reduce((x, z) => x + (t[z] ?? 0), 0);
/* Áreas que se reservan (encendidas y con mesas) y el grupo más grande en línea. */
export function areasOn(s: Ajustes) { return Object.keys(AREAS).filter((k) => s.areas[k]?.on && total(tablasDe(s.areas[k]!)) > 0); }
export function maxGrupo(s: Ajustes) {
  const on = areasOn(s);
  if (!on.length) return 0;
  const big = Math.max(...on.map((k) => Math.max(...SZ.filter((z) => (tablasDe(s.areas[k]!)[z] ?? 0) > 0))));
  return s.join ? Math.max(big, s.joinMax) : big;
}
/* ¿Caben todos estos grupos en estas mesas? Del más grande al más chico, cada uno en la mesa más chica que le sirve;
   si juntan mesas, un grupo grande usa las dos más grandes que le alcancen. */
function caben(tablas: Record<number, number>, grupos: number[], join: boolean, joinMax: number) {
  const t = { ...tablas };
  for (const p of [...grupos].sort((a, b) => b - a)) {
    const z = SZ.find((x) => x >= p && (t[x] ?? 0) > 0);
    if (z) { t[z]! -= 1; continue; }
    if (!join || p > joinMax) return false;
    const L = SZ.flatMap((x) => Array(t[x] ?? 0).fill(x) as number[]).sort((a, b) => b - a);
    if (L.length < 2 || L[0]! + L[1]! < p) return false;
    t[L[0]!]! -= 1; t[L[1]!]! -= 1;
  }
  return true;
}

type Ocupa = { start: number; party: number; area: string; dur: number };
/* 24 dic (CIT-3) · Hasta cuándo vive la hora que propone el restaurante (alias p). Una sin día es de las de antes: 15 minutos desde que se hizo. */
const VENCE_PROP = `case when p.proposed->>'ymd' is null then least(p.respond_by, p.created_at + interval '15 minutes') else coalesce(p.respond_by, p.created_at) end`;
/* La hora que propone el restaurante ocupa mesa mientras se puede contestar; sin día, es del mismo día que la reservación (alias o). */
const PROP_VIVA = `o.kind = 'table' and o.status in ('change_proposed', 'confirmed') and coalesce(o.status_detail, '') = '' and p.kind = 'time' and p.side = 'business' and p.status = 'open' and p.proposed->>'at' is not null and ${VENCE_PROP} > now()`;
const PROP_DIA = (tz: string) => `coalesce(p.proposed->>'ymd', (o.scheduled_at at time zone ${tz})::date::text)`;
/* Lo que ya ocupa mesas ese día: reservaciones vivas, horas propuestas por el restaurante y retenciones de 5 minutos (menos la propia). La hora que se pidió y a la que el
   restaurante contestó con otra ya quedó libre. */
async function ocupacionDias(c: Q, x: Ctx, desde: string, hasta: string, sin?: { op?: string | null; hold?: string | null }) {
  const r = await (c as ReturnType<typeof db>).query<{ ymd: string; hm: string; party: number; area: string; dur: number }>(
    `select (o.scheduled_at at time zone $3)::date::text as ymd, to_char(o.scheduled_at at time zone $3, 'HH24:MI') as hm, o.party_size as party, coalesce(o.details->>'area', 'salon') as area, coalesce(o.duration_min, $4) as dur
       from operations o where o.business_id = $1 and o.kind = 'table' and o.status in ('pending', 'confirmed')
        and coalesce(o.status_detail, '') <> 'done' and (o.scheduled_at at time zone $3)::date between $2::date and $7::date and ($5::bigint is null or o.id <> $5::bigint)
     union all
     select ${PROP_DIA("$3")}, p.proposed->>'at', o.party_size, coalesce(p.proposed->>'area', o.details->>'area', 'salon'), coalesce(o.duration_min, $4)
       from operations o join change_proposals p on p.operation_id = o.id where o.business_id = $1 and ${PROP_VIVA}
        and ${PROP_DIA("$3")} between $2::date::text and $7::date::text and ($5::bigint is null or o.id <> $5::bigint)
     union all
     select (h.starts_at at time zone $3)::date::text, to_char(h.starts_at at time zone $3, 'HH24:MI'), h.party_size, h.area, $4
       from reservation_holds h where h.business_id = $1 and h.expires_at > now() and (h.starts_at at time zone $3)::date between $2::date and $7::date
        and ($6::uuid is null or h.id <> $6::uuid)`, [x.id, desde, x.tz, x.s.dur, sin?.op ?? null, sin?.hold ?? null, hasta]);
  return r.rows.map((o) => ({ ymd: o.ymd, start: hm2m(o.hm), party: o.party, area: o.area, dur: o.dur }));
}
const ocupacion = (c: Q, x: Ctx, ymd: string, sin?: { op?: string | null; hold?: string | null }): Promise<Ocupa[]> => ocupacionDias(c, x, ymd, ymd, sin);
async function bloqueos(c: Q, x: Ctx, desde: string, hasta: string) {
  const r = await (c as ReturnType<typeof db>).query<{ day: string; period: string; area: string; id: string }>(
    `select day::text, period, area, id::text from reservation_blocks where business_id = $1 and removed_at is null and day between $2::date and $3::date order by reservation_blocks.day, reservation_blocks.id`, [x.id, desde, hasta]);
  return r.rows;
}

type Dia = { i: number; ymd: string; dow: number; abierto: boolean; hrs: [number, number][] };
function dia(x: Ctx, i: number): Dia {
  const ymd = fecha(x.hoy, i), dow = dowDe(ymd);
  const cerradoTemp = !!x.cerradoHasta && ymd <= x.cerradoHasta;
  // 9n-10 · Las horas de ESE día: las propias de un día especial, ninguna si cierra (o está fuera de temporada), o las de la semana.
  const esp = horasDelDia(x.de, ymd);
  const hrs = esp === null ? (x.horas[dow] ?? []) : esp.map(([a, z]) => { const A = hm2m(a), Z = hm2m(z); return [A, Z <= A ? Z + 1440 : Z] as [number, number]; });
  const abierto = !(i === 0 && x.cerradoHoy) && !cerradoTemp && (x.s.days ? x.s.days.includes(dow) : true) && hrs.length > 0;
  return { i, ymd, dow, abierto, hrs };
}
const enHorario = (x: Ctx, d: Dia, h: number, dur = x.s.dur) => d.hrs.some(([a, z]) => h >= a && h + dur <= z);
const turnoDe = (x: Ctx, h: number) => Object.keys(TURNOS).find((k) => { const p = x.s.periods[k]; return p?.on && h >= p.f && h <= p.t; }) ?? "";

/* ¿Hay mesa para p personas a las h (minutos) del día d? Devuelve el área (la pedida o la primera que sirva) o "". */
/* 9t · ¿Esa hora se puede pedir (abierto, en horario y turno, con la anticipación y dentro de los días que ofrece, el grupo cabe en el local)?
   Sin mirar si hay mesa: «llena» es reservable y sin área libre. */
function reservable(x: Ctx, d: Dia, h: number, p: number, dur = x.s.dur) {
  if (!d.abierto || p > maxGrupo(x.s) || d.i < 0 || d.i >= x.s.maxD) return false;
  if (d.i * 1440 + h - x.now < x.s.minH * 60) return false;
  return enHorario(x, d, h, dur) && !!turnoDe(x, h);
}
/* `dur`: lo que dura esa reservación, si ya existe. `ya`: es una hora que el restaurante ya propuso; ni la anticipación ni los días que ofrece cuentan. `igual`: dijo que la atiende
   aunque cierre; solo cuentan sus mesas. */
type Mira = { dur?: number | null; ya?: boolean; igual?: boolean };
function areaLibre(x: Ctx, d: Dia, h: number, p: number, area: string, occ: Ocupa[], blk: { day: string; period: string; area: string }[], q: Mira = {}) {
  const T = q.dur ?? x.s.dur;
  if (!q.igual && !(q.ya ? d.abierto && p <= maxGrupo(x.s) && enHorario(x, d, h, T) && !!turnoDe(x, h) : reservable(x, d, h, p, T))) return "";
  const tu = turnoDe(x, h);
  const todas = areasOn(x.s), all = todas.reduce((a, k) => a + total(tablasDe(x.s.areas[k]!)), 0);
  for (const k of area ? [area] : todas) {
    if (q.igual ? !x.s.areas[k] : !todas.includes(k)) continue;
    if (!q.igual && blk.some((b) => b.day === d.ymd && (b.period === "all" || b.period === tu) && (b.area === "all" || b.area === k))) continue;
    // Mesas que no se reservan: se quitan de las más chicas, repartidas entre áreas.
    const t = tablasDe(x.s.areas[k]!), nA = total(t);
    let quita = Math.round((x.s.walk * nA) / Math.max(1, all));
    for (const z of SZ) { const q = Math.min(quita, t[z] ?? 0); t[z] = (t[z] ?? 0) - q; quita -= q; }
    const cruzan = occ.filter((o) => o.area === k && o.start < h + T && h < o.start + o.dur).map((o) => o.party);
    if (caben(t, [...cruzan, p], x.s.join, x.s.joinMax)) return k;
  }
  return "";
}

/* 24 dic (CIT-3) · ¿Esa mesa sigue dentro del horario? El día abierto, la mesa entera en sus horas (con lo que ella dura), en un turno y un área que se reservan y sin un cierre encima. No
   mira si hay mesa libre ni la anticipación: es de una reservación que ya existe o de una hora que ya se propuso. `causa`: lo que lo decide, además del horario del negocio. */
export async function horarioMesas(c: Q, negocio: string): Promise<((ymd: string, h: number, dur: number | null, area: string) => { cabe: boolean; causa: unknown }) | null> {
  const x = await contexto(c, negocio, { loAceptado: true });
  if (!x) return null;
  const B = await bloqueos(c, x, x.hoy, "9999-12-31");
  return (ymd, h, dur, area) => cabeMesa(x, B, ymd, h, dur, area);
}
function cabeMesa(x: Ctx, B: Awaited<ReturnType<typeof bloqueos>>, ymd: string, h: number, dur: number | null, area: string) {
    const on = areasOn(x.s), d = dia(x, Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5)), tu = turnoDe(x, h), T = dur ?? x.s.dur;
    const blk = B.filter((b) => b.day === ymd && (b.period === "all" || b.period === tu) && (b.area === "all" || b.area === area));
    return { cabe: d.abierto && d.hrs.some(([a, z]) => h >= a && h + T <= z) && !!tu && on.includes(area) && !blk.length, causa: [x.s.days?.includes(d.dow) ?? true, tu, on.includes(area), blk.map((b) => `${b.period}:${b.area}`).sort()] };
}
const dijoIgual = (g: { ymd?: string; m?: number } | null | undefined, ymd: string, h: number) => g?.ymd === ymd && g.m === h;
/* Regla 10 · Al aceptar una mesa se vuelve a mirar el horario (dentro de su candado). Lo que el restaurante dijo que atiende igual sigue en pie. */
async function cierraMesa(c: Q, negocio: string, o: { dur: number | null; igual?: { ymd?: string; m?: number } | null }, ymd: string, h: number, area: string): Promise<boolean> {
  if (dijoIgual(o.igual, ymd, h)) return false;
  const x = await contexto(c, negocio, { loAceptado: true });
  return !!x && !cabeMesa(x, await bloqueos(c, x, ymd, ymd), ymd, h, o.dur, area).cabe;
}
const MESA_CIERRA_N = ["Ese día ya no abres a esa hora. Propón otra hora, o ábrela en Hoy › «Reservas en días que cierras» y toca «La atiendo igual».", "You are no longer open at that time. Propose another time, or open it in Today › “Bookings on days you close” and tap “I will still take it”."] as const;
const MESA_CIERRA_C = ["El restaurante ya no abre a esa hora. Elige otra.", "The restaurant is no longer open at that time. Choose another."] as const;

export type Grupo = { k: string; t: Bi; f: number; z: number; sl: { h: number; l: string; free: boolean }[] };
async function grupos(c: Q, x: Ctx, i: number, p: number, area: string, sin?: { op?: string | null; hold?: string | null }): Promise<Grupo[]> {
  const d = dia(x, i);
  if (!d.abierto || p > maxGrupo(x.s)) return [];
  const occ = await ocupacion(c, x, d.ymd, sin), blk = await bloqueos(c, x, d.ymd, d.ymd);
  return Object.keys(TURNOS).filter((k) => x.s.periods[k]?.on).map((k) => {
    const pr = x.s.periods[k]!, sl: Grupo["sl"] = [];
    for (let h = pr.f; h <= pr.t; h += 30) if (enHorario(x, d, h) && !(i === 0 && h < x.now + 60)) sl.push({ h, l: hora(h), free: !!areaLibre(x, d, h, p, area, occ, blk) });
    return { k, t: TURNOS[k]!, f: pr.f, z: pr.t, sl };
  }).filter((g) => g.sl.length);
}

/* ── Lo que ve el cliente ── */
export type RsvPublica = {
  negocio: { id: string; nombre: string; telefono: string | null; direccion: string | null; alConfirmar: boolean };
  on: boolean; auto: boolean; reply: number; hold: number; cxH: number; dur: number; max: number;
  areas: { k: string; l: Bi }[]; dias: { i: number; ymd: string; dow: number; num: number; off: boolean }[]; turnos: { k: string; t: Bi; f: number; z: number }[];
  mia: { numero: string; st: string; at: string; dia: number; h: number; p: number; area: string } | null;
  /* 6i · ¿Recibe eventos privados? (la tarjeta de grupo grande dice «Pedir evento privado» en vez de solo «Llamar»). */
  evp: boolean;
};
/* La pestaña Reservaciones: null = no es un restaurante con Reservaciones encendido, o To'Latino las pausó. */
export async function rsvPublica(negocio: string, userId: string | null): Promise<RsvPublica | null> {
  const x = await contexto(db(), negocio);
  // Reservaciones es de Pro (Free: solo el módulo principal y pedidos o citas, decisión del 3 nov).
  if (!x || x.plan !== "pro" || !x.mods.includes("rsv") || x.off.rsv || !areasOn(x.s).length) return null;
  await vencerMesas({ negocio });
  let mia: RsvPublica["mia"] = null;
  if (userId) {
    const r = await db().query<{ number: string; status: string; detail: string | null; ymd: string; hm: string; party: number; area: string }>(
      `select o.number, o.status, o.status_detail as detail, (o.scheduled_at at time zone $3)::date::text as ymd, to_char(o.scheduled_at at time zone $3, 'HH24:MI') as hm, o.party_size as party, coalesce(o.details->>'area', '') as area
         from operations o where o.business_id = $1 and o.user_id = $2 and o.kind = 'table' and o.status in ('pending', 'change_proposed', 'confirmed')
          and coalesce(o.status_detail, '') <> 'done' and o.scheduled_at > now() - interval '3 hours' order by o.scheduled_at desc limit 1`, [x.id, userId, x.tz]);
    const m = r.rows[0];
    if (m) mia = { numero: m.number, st: m.status === "pending" ? "pend" : m.status === "change_proposed" ? "alt" : "ok", at: m.ymd, dia: Math.round((Date.parse(m.ymd) - Date.parse(x.hoy)) / 864e5), h: hm2m(m.hm), p: m.party, area: m.area };
  }
  return {
    negocio: { id: x.id, nombre: x.name, telefono: x.phone, direccion: x.address, alConfirmar: x.alConfirmar }, on: true, auto: x.s.auto, reply: x.s.reply, hold: x.s.hold, cxH: x.s.cxH, dur: x.s.dur, max: maxGrupo(x.s),
    areas: areasOn(x.s).map((k) => ({ k, l: AREAS[k]! })),
    dias: Array.from({ length: x.s.maxD }, (_, i) => { const d = dia(x, i); return { i, ymd: d.ymd, dow: d.dow, num: Number(d.ymd.slice(8)), off: !d.abierto }; }),
    turnos: Object.keys(TURNOS).filter((k) => x.s.periods[k]?.on).map((k) => ({ k, t: TURNOS[k]!, f: x.s.periods[k]!.f, z: x.s.periods[k]!.t })),
    mia, evp: !!(await db().query(`select 1 from private_event_settings where business_id = $1 and is_on`, [x.id])).rowCount && await cuentaActiva(x.id),
  };
}

/* Las horas de un día para un grupo (y área). Con «editar», su propia mesa cuenta como libre. */
export async function rsvHoras(negocio: string, i: number, p: number, area: string, editar?: string | null) {
  const x = await contexto(db(), negocio);
  if (!x || !x.mods.includes("rsv") || x.off.rsv) return { grupos: [] as Grupo[], siguientes: [] as number[] };
  const ii = Math.max(0, Math.min(x.s.maxD - 1, Math.floor(i))), pp = Math.max(1, Math.min(40, Math.floor(p))), ar = area && AREAS[area] ? area : "";
  const op = editar ? (await db().query<{ id: string }>(`select id::text from operations where number = $1 and business_id = $2 and kind = 'table'`, [editar, x.id])).rows[0]?.id ?? null : null;
  const g = await grupos(db(), x, ii, pp, ar, { op });
  const siguientes: number[] = [];
  if (!g.some((z) => z.sl.some((s) => s.free))) {
    for (let k = 0; k < x.s.maxD && siguientes.length < 3; k++) if (k !== ii && (await grupos(db(), x, k, pp, ar)).some((z) => z.sl.some((s) => s.free))) siguientes.push(k);
  }
  return { grupos: g, siguientes };
}

/* Resumen › «Reservar mesa»: el primer día con mesa para p personas y sus primeras 4 horas libres. */
export async function rsvRapido(negocio: string, p: number) {
  const x = await contexto(db(), negocio);
  if (!x || !x.mods.includes("rsv") || x.off.rsv) return { i: 0, horas: [] as { h: number; l: string }[] };
  for (let k = 0; k < Math.min(x.s.maxD, 7); k++) {
    const libres = (await grupos(db(), x, k, p, "")).flatMap((g) => g.sl.filter((s) => s.free));
    if (libres.length) return { i: k, horas: libres.slice(0, 4).map((s) => ({ h: s.h, l: s.l })) };
  }
  return { i: 0, horas: [] };
}

/* ── Retener 5 minutos y enviar la solicitud ── */
type ResR<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi };
const no = (es: string, en: string): ResR<never> => ({ ok: false, msg: { es, en } });
/* 5 dic (9w-9c) · Un «no» que llega DESPUÉS de escribir se lanza (tx solo deshace con una excepción) y fuera de tx vuelve a ser el «no» de siempre.
   Guardián sinRetornoTrasEscribir; prueba sens9w9c. */
class NoRsv extends Error { constructor(readonly r: ResR<never>) { super(r.ok ? "" : r.msg.es); } }
const deshecho = (e: unknown): ResR<never> => { if (e instanceof NoRsv) return e.r; throw e; };

export async function rsvRetener(userId: string, negocio: string, i: number, h: number, p: number, area: string, editar?: string | null): Promise<ResR<{ hold: string; area: string; vence: string }>> {
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const x = await contexto(c, negocio);
    if (!x || x.plan !== "pro" || !x.mods.includes("rsv") || x.off.rsv) return no("Este restaurante no toma reservaciones en línea.", "This restaurant does not take online reservations.");
    const pp = Math.floor(p), hh = Math.floor(h), ii = Math.floor(i);
    if (!(pp >= 1 && pp <= 40) || !(hh >= 0 && hh < 1440 && hh % 30 === 0) || !(ii >= 0)) return no("Elige otra vez la hora.", "Pick the time again.");
    let op: string | null = null;
    if (editar) {
      // Una solicitud sin respuesta, o una confirmada que todavía no empieza y sin otro cambio esperando respuesta.
      op = (await c.query<{ id: string }>(
        `select o.id::text from operations o where o.number = $1 and o.business_id = $2 and o.user_id = $3 and o.kind = 'table'
            and (o.status = 'pending' or (o.status = 'confirmed' and o.status_detail is null and o.scheduled_at > now()
                 and not exists (select 1 from change_proposals p where p.operation_id = o.id and p.kind = 'time' and p.status = 'open')))`, [editar, x.id, userId])).rows[0]?.id ?? null;
      if (!op) return no("Esa reservación ya no se puede cambiar.", "That reservation can no longer be changed.");
    }
    if (ii === 0 && hh < x.now + 60) return no("Esa hora ya pasó. Elige otra.", "That time has passed. Pick another.");
    // Se suelta la retención que tenía (una a la vez por persona y restaurante) ANTES de medir lo libre, para que no se tape a sí misma; si la hora nueva
    // no cabe, se lanza y tx deshace: la que tenía sigue guardada (antes quedaba sin ninguna: el «delete» se confirmaba con el «no»).
    await c.query(`delete from reservation_holds where user_id = $1 and business_id = $2`, [userId, x.id]);
    const d = dia(x, ii), [occ, blk] = [await ocupacion(c, x, d.ymd, { op }), await bloqueos(c, x, d.ymd, d.ymd)];
    const ar = areaLibre(x, d, hh, pp, area && AREAS[area] ? area : "", occ, blk);
    if (!ar) throw new NoRsv(no("Esa mesa se acaba de ocupar. Elige otra hora.", "That table was just taken. Pick another time."));
    const r = await c.query<{ id: string; vence: string }>(
      `insert into reservation_holds (business_id, user_id, starts_at, party_size, area, edit_of) values ($1, $2, ($3::date + make_interval(mins => $4::int)) at time zone $5, $6, $7, $8::bigint)
       returning id::text, expires_at::text as vence`, [x.id, userId, d.ymd, hh, x.tz, pp, ar, op]);
    return { ok: true as const, hold: r.rows[0]!.id, area: ar, vence: r.rows[0]!.vence };
  }).catch(deshecho);
}

/* La solicitud en curso (APP-NEG-RESERVA): lo retenido y cuánto le queda. Solo quien la retuvo. */
export type RsvHold = {
  id: string; negocio: { id: string; nombre: string; foto: string | null }; ymd: string; dia: number; h: number; p: number; area: string; segundos: number;
  editar: string | null; editarConfirmada: boolean; auto: boolean; reply: number; hold: number; cxH: number; dur: number; quien: string; telefono: string;
  /* 9t · Cuántos minutos se guarda esta mesa: 5 al elegir la hora; los de Configuración (rsv_espera_min) si la guardó la lista de espera. */
  min: number;
};
export async function rsvHold(userId: string, holdId: string): Promise<RsvHold | null> {
  if (!/^[0-9a-f-]{36}$/.test(String(holdId))) return null;
  const h = (await db().query<{ business_id: string; name: string; url: string | null; ymd: string; hoy: string; hm: string; party: number; area: string; seg: number; min: number; editar: string | null; edconf: boolean | null;
    first_name: string | null; last_name: string | null; phone: string }>(
    `select h.business_id, b.name, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as url,
            (h.starts_at at time zone ci.timezone)::date::text as ymd, (now() at time zone ci.timezone)::date::text as hoy, to_char(h.starts_at at time zone ci.timezone, 'HH24:MI') as hm,
            h.party_size as party, h.area, greatest(0, floor(extract(epoch from h.expires_at - now())))::int as seg, greatest(1, round(extract(epoch from h.expires_at - h.created_at) / 60))::int as min,
            (select o.number from operations o where o.id = h.edit_of and o.status in ('pending', 'confirmed')) as editar,
            (select o.status = 'confirmed' from operations o where o.id = h.edit_of) as edconf, u.first_name, u.last_name, u.phone
       from reservation_holds h join businesses b on b.id = h.business_id join cities ci on ci.id = b.city_id join users u on u.id = h.user_id
      where h.id = $1 and h.user_id = $2`, [holdId, userId])).rows[0];
  if (!h) return null;
  const x = await contexto(db(), h.business_id);
  if (!x) return null;
  return {
    id: holdId, negocio: { id: h.business_id, nombre: h.name, foto: h.url ? foto(h.url, 200) : null }, ymd: h.ymd, dia: Math.round((Date.parse(h.ymd) - Date.parse(h.hoy)) / 864e5),
    h: hm2m(h.hm), p: h.party, area: h.area, segundos: h.seg, editar: h.editar, editarConfirmada: !!h.edconf && !!h.editar, auto: x.s.auto, reply: x.s.reply, hold: x.s.hold, cxH: x.s.cxH, dur: x.s.dur,
    quien: [h.first_name, h.last_name].filter(Boolean).join(" "), telefono: h.phone, min: h.min,
  };
}

const YA_TE_PROPUSO = no("El restaurante te propuso otra hora: contesta esa primero.", "The restaurant proposed another time: answer that one first.");
/* El cambio de hora sin responder, de cualquiera de los dos lados: una reservación tiene uno solo. Con la reservación ya bloqueada por quien llama. */
type Propuesta = { ymd?: string; at: string; area: string };
async function propuestaDe(c: Q, opId: string): Promise<{ id: string; side: "business" | "customer"; proposed: Propuesta; vencida: boolean } | null> {
  return (await (c as ReturnType<typeof db>).query<{ id: string; side: "business" | "customer"; proposed: Propuesta; vencida: boolean }>(
    `select p.id::text, p.side, p.proposed, coalesce(case when p.side = 'business' then ${VENCE_PROP} else p.respond_by end <= clock_timestamp(), false) as vencida
       from change_proposals p where p.operation_id = $1::bigint and p.kind = 'time' and p.status = 'open' order by p.id desc limit 1`, [opId])).rows[0] ?? null;
}
export type DetallesIn = { occ?: string; needs?: string[]; note?: string; other?: boolean; otherName?: string; sms?: boolean };
const OCC = new Set(["cumple", "aniv", "cita", "neg", "cele"]), NEED = new Set(["bebe", "ruedas", "alergia", "tranq"]);
/* Mueve una reservación confirmada a la hora, personas y área del cambio (el aviso de «voy tarde» ya no aplica). */
type Cambio = { ymd: string; at: string; party: number; area: string };
async function aplicarCambio(c: Q, opId: string, p: Cambio, tz: string) {
  await (c as ReturnType<typeof db>).query(
    `update operations set scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4, party_size = $5,
            details = (details - 'late') || jsonb_build_object('area', $6::text), late_notice_at = null, updated_at = now() where id = $1::bigint`,
    [opId, p.ymd, hm2m(p.at), tz, p.party, p.area]);
}
export async function rsvEnviar(userId: string, holdId: string, f: DetallesIn, entorno: string): Promise<ResR<{ numero: string; cambio?: "pend" | "ok" }>> {
  if (!/^[0-9a-f-]{36}$/.test(String(holdId))) return no("Elige otra vez la hora.", "Pick the time again.");
  const r: Promise<ResR<{ numero: string; cambio?: "pend" | "ok" }>> = tx(async (c) => {
    const h = (await c.query<{ business_id: string; ymd: string; hm: string; party: number; area: string; vivo: boolean; edit_of: string | null }>(
      `select h.business_id, (h.starts_at at time zone ci.timezone)::date::text as ymd, to_char(h.starts_at at time zone ci.timezone, 'HH24:MI') as hm, h.party_size as party, h.area,
              h.expires_at > now() as vivo, h.edit_of::text
         from reservation_holds h join businesses b on b.id = h.business_id join cities ci on ci.id = b.city_id where h.id = $1 and h.user_id = $2`, [holdId, userId])).rows[0];
    if (!h) return no("Se liberó la mesa. Elige la hora otra vez: puede que siga libre.", "The table was released. Pick the time again: it may still be free.");
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [h.business_id]);
    const aceptada = !!h.edit_of && !!(await c.query(`select 1 from operations where id = $1::bigint and user_id = $2::uuid and confirmed_at is not null`, [h.edit_of, userId])).rowCount;
    const x = await contexto(c, h.business_id, { loAceptado: aceptada }); if (!x) return { ok: false, msg: textoParte("negocio", "cliente") }; // Decisión DE
    if (await cierraMesa(c, h.business_id, { dur: null }, h.ymd, hm2m(h.hm), h.area)) return no(...MESA_CIERRA_C); // CIT-3 · cerró mientras la persona escribía
    if (!h.vivo) {
      // Pasaron los 5 minutos: si sigue libre, se toma igual (nadie la reservó entretanto).
      const d0 = dia(x, Math.round((Date.parse(h.ymd) - Date.parse(x.hoy)) / 864e5));
      if (!areaLibre(x, d0, hm2m(h.hm), h.party, h.area, await ocupacion(c, x, h.ymd, { op: h.edit_of, hold: holdId }), await bloqueos(c, x, h.ymd, h.ymd)))
        return no("Se liberó la mesa y ya la tomó otra persona. Elige otra hora.", "The table was released and someone else took it. Pick another time.");
    }
    const det = {
      area: h.area, occ: f.occ && OCC.has(f.occ) ? f.occ : null, needs: Array.isArray(f.needs) ? f.needs.filter((n) => NEED.has(n)).slice(0, 4) : [],
      otherName: f.other ? String(f.otherName ?? "").trim().slice(0, 60) || null : null, sms: f.sms !== false,
    };
    const nx = notaLinea(f.note); if (!nx.ok) return nx; // sin teléfonos, correos ni enlaces
    const nota = nx.nota ?? "";
    let numero: string;
    const ed = h.edit_of ? (await c.query<{ status: string; number: string }>(`select status, number from operations where id = $1::bigint and user_id = $2 for update`, [h.edit_of, userId])).rows[0] : null;
    if (h.edit_of && ed?.status === "confirmed") {
      // Cambiar una reservación confirmada (prototipo: el cambio queda pendiente y la actual sigue en pie). Los detalles
      // (ocasión, necesidades, nota) se actualizan ya; la hora, las personas y el área esperan al restaurante. Con
      // «Confirmar al instante» el cambio se hace solo.
      const abierto = await propuestaDe(c, h.edit_of);
      if (abierto) return abierto.side === "customer" ? no("Ya pediste un cambio: espera la respuesta del restaurante.", "You already asked for a change: wait for the restaurant's reply.") : YA_TE_PROPUSO;
      await c.query(`update operations set details = details || $2::jsonb, customer_note = nullif($3, ''), updated_at = now() where id = $1::bigint`,
        [h.edit_of, JSON.stringify({ occ: det.occ, needs: det.needs, otherName: det.otherName, sms: det.sms }), nota]);
      const prop = { ymd: h.ymd, at: h.hm, party: h.party, area: h.area };
      if (x.s.auto) {
        await aplicarCambio(c, h.edit_of, prop, x.tz);
        await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, status, answered_at) values ($1::bigint, 'time', $2::jsonb, $3, 'customer', 'accepted', now())`, [h.edit_of, JSON.stringify(prop), userId]);
        await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'change_accepted', 'system', $2, $3::jsonb)`, [h.edit_of, userId, JSON.stringify({ es: "Cambio confirmado al instante", en: "Change confirmed instantly" })]);
        await c.query(`delete from reservation_holds where id = $1`, [holdId]);
        return { ok: true, numero: ed.number, cambio: "ok" };
      }
      await c.query(
        `insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
         select $1::bigint, 'time', $2::jsonb, $3, 'customer', least(now() + interval '30 minutes', o.scheduled_at, ($4::date + make_interval(mins => $5::int)) at time zone $6) from operations o where o.id = $1::bigint`,
        [h.edit_of, JSON.stringify(prop), userId, h.ymd, hm2m(h.hm), x.tz]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'change_requested', 'user', $2)`, [h.edit_of, userId]);
      await c.query(`delete from reservation_holds where id = $1`, [holdId]);
      return { ok: true, numero: ed.number, cambio: "pend" };
    }
    if (h.edit_of) {
      // Cambiar una solicitud que el restaurante todavía no contestó: misma solicitud, nueva hora.
      const r = await c.query<{ number: string }>(
        `update operations set scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4, party_size = $5, details = details || $6::jsonb, customer_note = nullif($7, ''),
                respond_by = least(now() + interval '30 minutes', ($2::date + make_interval(mins => $3::int)) at time zone $4), updated_at = now()
          where id = $1::bigint and user_id = $8 and status = 'pending' returning number`,
        [h.edit_of, h.ymd, hm2m(h.hm), x.tz, h.party, JSON.stringify(det), nota, userId]);
      if (!r.rows[0]) return no("El restaurante ya contestó: esa reservación no se puede cambiar desde aquí.", "The restaurant already replied: that reservation can't be changed here.");
      numero = r.rows[0].number;
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'changed', 'user', $2)`, [h.edit_of, userId]);
    } else {
      const dup = await c.query(`select 1 from operations where user_id = $1 and business_id = $2 and kind = 'table' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') <> 'done'
                                   and (scheduled_at at time zone $4)::date = $3::date`, [userId, x.id, h.ymd, x.tz]);
      void dup; // El diseño deja pedir otra mesa aparte (avisa en la pestaña); no se bloquea.
      const pend = await c.query<{ n: number }>(`select count(*)::int as n from operations where user_id = $1 and kind = 'table' and status = 'pending'`, [userId]);
      if ((pend.rows[0]?.n ?? 0) >= 3) return no("Tienes 3 solicitudes de mesa esperando respuesta. Espera a que te contesten.", "You have 3 table requests waiting for a reply. Wait for an answer.");
      numero = `R-${(await c.query<{ n: string }>(`select nextval('operations_table_seq')::text as n`)).rows[0]!.n}`;
      const auto = x.s.auto;
      const op = await c.query<{ id: string }>(
        `insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, customer_note, details, pay_mode, respond_by, confirmed_at, answered_at, client_key, is_test)
         values ($1, 'table', (select city_id from businesses where id = $2), $2, $3, $4, ($5::date + make_interval(mins => $6::int)) at time zone $7, $8, $9, nullif($10, ''), $11::jsonb, 'none',
                 least(now() + interval '30 minutes', ($5::date + make_interval(mins => $6::int)) at time zone $7), case when $4 = 'confirmed' then now() end, case when $4 = 'confirmed' then now() end,
                 gen_random_uuid(), $12) returning id::text`,
        [numero, x.id, userId, auto ? "confirmed" : "pending", h.ymd, hm2m(h.hm), x.tz, x.s.dur, h.party, nota, JSON.stringify(det), entorno !== "produccion"]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op.rows[0]!.id, userId]);
      if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op.rows[0]!.id, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    }
    // 9t · Si esta mesa se la guardó la lista de espera («Avísame si se libera»), la entrada queda tomada.
    await c.query(`update reservation_waitlist set status = 'taken', taken_at = now() where hold_id = $1::uuid and user_id = $2 and status = 'offered'`, [holdId, userId]);
    await c.query(`delete from reservation_holds where id = $1`, [holdId]);
    return { ok: true, numero };
  });
  return r.catch(sinParte("cliente")); // Decisión DE
}

/* Cierra lo que nadie contestó: solicitudes después de 30 min (o a la hora) y la otra hora que propuso el restaurante, en su plazo: la solicitud se cierra con ella; la reservación
   confirmada sigue como está. */
export async function vencerMesas(f: { negocio?: string; userId?: string; numero?: string }) {
  const w: string[] = [], v: unknown[] = [];
  if (f.negocio) { v.push(f.negocio); w.push(`business_id = $${v.length}`); }
  if (f.userId) { v.push(f.userId); w.push(`user_id = $${v.length}::uuid`); }
  if (f.numero) { v.push(f.numero); w.push(`number = $${v.length}`); }
  // 9 dic (CI 48248898324) · Sin filtro = todas: es la llamada del barrido central (lib/barrido.ts › «mesas»). Antes salía aquí sin hacer nada y
  // una solicitud sin respuesta solo vencía (y avisaba) cuando alguien abría una página del restaurante o del cliente.
  const W = w.length ? w.join(" and ") : "true", WO = w.length ? w.map((z) => `o.${z}`).join(" and ") : "true";
  const cond = `((status = 'pending' and respond_by <= now()) or (status = 'change_proposed' and exists (select 1 from change_proposals p where p.operation_id = operations.id and p.side = 'business' and p.status = 'open' and ${VENCE_PROP} <= now())))`;
  // Un cambio pedido por el cliente que el restaurante no contestó a tiempo: se cierra y la reservación sigue como está.
  const chg = (await db().query<{ id: string; num: string }>(
    `update change_proposals p set status = 'expired', answered_at = now() from operations o
      where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' and p.respond_by <= now() and o.kind = 'table' and ${WO}
      returning o.id::text, o.number as num`, v)).rows;
  for (const z of chg) {
    await db().query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'change_expired', 'system', $2::jsonb)`, [z.id, JSON.stringify({ es: "El cambio no se contestó a tiempo", en: "The change got no reply in time" })]);
    await (await import("./avisos")).avisarMesa(z.num, "rsv_chg_no");
  }
  const sinContestar = (await db().query<{ num: string }>(
    `with z as (update change_proposals p set status = 'expired', answered_at = now() from operations o
                 where p.operation_id = o.id and p.kind = 'time' and p.side = 'business' and p.status = 'open' and ${VENCE_PROP} <= now() and o.kind = 'table' and o.status = 'confirmed'
                   and ($1::text is null or o.business_id = $1) and ($2::uuid is null or o.user_id = $2) and ($3::text is null or o.number = $3) returning o.id, o.number),
          e as (insert into operation_events (operation_id, kind, actor, note) select z.id, 'alt_expired', 'system', '{"es":"El cliente no contestó la otra hora; la reservación sigue igual","en":"The client did not answer the other time; the reservation stays the same"}'::jsonb from z)
     select number as num from z`, [f.negocio ?? null, f.userId ?? null, f.numero ?? null])).rows;
  for (const z of sinContestar) await avisarNegocioMesa(z.num, "biz_rsv_prop_fin");
  const hay = await db().query(`select 1 from operations where kind = 'table' and ${W} and ${cond} limit 1`, v);
  if (!hay.rowCount) return;
  // Solo la pasada que cierra la solicitud la ve (la siguiente ya la encuentra «expirada»): de ahí que el aviso salga una sola vez. `antes` dice cuál de los dos casos fue.
  const cerradas = await tx(async (c) => {
    const ids = (await c.query<{ id: string; num: string; antes: string }>(
      `with v as (select id, number, status from operations where kind = 'table' and ${W} and ${cond} for update)
       update operations o set status = 'expired', updated_at = now() from v where o.id = v.id and o.kind = 'table' returning o.id::text, o.number as num, v.status as antes`, v)).rows;
    for (const { id } of ids) {
      await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1 and status = 'open'`, [id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'expired', 'system', $2::jsonb)`, [id, JSON.stringify({ es: "Nadie contestó a tiempo", en: "No reply in time" })]);
    }
    return ids;
  });
  for (const z of cerradas) await avisarMesaVencida(z.num, z.antes === "change_proposed").catch((e) => console.error(`[mesas] ${z.num}: el aviso de que venció no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}

/* 9t (28 nov, LAUNCH «Queda sin aviso…») · Una mesa que vence sin respuesta avisa a los dos, una vez: al cliente y al restaurante, en su idioma. Dos casos: el restaurante no
   contestó la solicitud (rsv_exp) o el cliente no contestó la otra hora que le propusieron (rsv_alt_fin). Una mesa no cobra ni retiene nada en la app (pay_mode «none»,
   sin depósito): no hay retención que soltar, y el texto lo dice así. Respeta «Avísame por SMS» del cliente (Detalles); el restaurante, sin SMS, y su grupo «reservas». */
async function avisarMesaVencida(numero: string, porAlt: boolean) {
  const o = (await db().query<{ uid: string; biz: string; negocio: string; cliente: string | null; dia: string; dia_en: string; hora: string; sms: boolean }>(
    `select o.user_id::text as uid, o.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia,
            to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora, coalesce((o.details->>'sms')::boolean, true) as sms
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id where o.number = $1 and o.kind = 'table' and o.status = 'expired'`, [numero])).rows[0];
  if (!o) return;
  const { avisar, avisarNegocio } = await import("./avisos");
  const dia: Bi = { es: o.dia, en: o.dia_en };
  await Promise.allSettled([
    avisar(o.uid, porAlt ? "rsv_alt_fin" : "rsv_exp", { negocio: o.negocio, num: numero, dia, hora: o.hora }, { href: `/reserva/${numero}`, ref: ["table", numero], sinSms: !o.sms }),
    avisarNegocio(o.biz, porAlt ? "biz_rsv_alt_fin" : "biz_rsv_exp", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: numero, dia, hora: o.hora }, { href: `/panel/${o.biz}/hoy?det=rsv:${numero}`, ref: ["table", numero] }),
  ]);
}

/* 24 dic (CIT-3) · Lo que contestó (o no) la persona a la otra hora, para el restaurante; y lo que hizo el restaurante, para la persona. Siempre después de guardar: si el aviso no
   sale, lo guardado sigue. */
async function avisarNegocioMesa(numero: string, tpl: "biz_rsv_prop_ok" | "biz_rsv_prop_no" | "biz_rsv_prop_fin") {
  try {
    const o = (await db().query<{ biz: string; cliente: string | null; dia: string; dia_en: string; hora: string }>(
      `select o.business_id as biz, nullif(u.first_name, '') as cliente, to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en,
              to_char(o.scheduled_at at time zone c.timezone, 'FMHH12:MI AM') as hora from operations o join cities c on c.id = o.city_id join users u on u.id = o.user_id where o.number = $1 and o.kind = 'table'`, [numero])).rows[0];
    if (o) await (await import("./avisos")).avisarNegocio(o.biz, tpl, { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: numero, dia: { es: o.dia, en: o.dia_en }, hora: o.hora }, { href: `/panel/${o.biz}/hoy?det=rsv:${numero}`, ref: ["table", numero] });
  } catch (e) { console.error(`[mesas] ${numero}: el aviso ${tpl} no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
async function avisarClienteMesa(numero: string, tpl: "rsv_otra" | "rsv_prop" | "rsv_prop_ret" | "rsv_biz_cx", mas: Record<string, Bi> = {}) {
  try { await (await import("./avisos")).avisarMesa(numero, tpl, undefined, mas); }
  catch (e) { console.error(`[mesas] ${numero}: el aviso ${tpl} no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}

/* ── El estado de una reservación (APP-NEG-RESERVA-ESTADO): solo quien la hizo ── */
export type RsvVista = {
  numero: string; negocio: { id: string; nombre: string; telefono: string | null; direccion: string | null; alConfirmar: boolean; lat: number | null; lng: number | null };
  st: "pend" | "alt" | "ok" | "in" | "done" | "nos" | "no" | "exp" | "cx"; cxPorAlt: boolean; cxNeg: boolean; motivoNeg: string | null; ymd: string; dia: number; h: number; p: number; area: string; dur: number;
  hold: number; cxH: number; reply: number; enviado: string; respondido: string | null; occ: string | null; needs: string[]; nota: string | null; otro: string | null; sms: boolean;
  /* La hora que propone el restaurante, con su día y hasta cuándo se contesta. Con la reservación confirmada (st «ok»), esta sigue a su hora mientras tanto. */
  alt: { ymd: string; dia: number; h: number; area: string; hasta: Limite } | null; tarde: number | null;
  chg: { st: "pend" | "no"; ymd: string; dia: number; h: number; p: number; area: string; hasta: string | null } | null; chgOk: boolean; minutosFaltan: number; quien: string; responde: string | null;
};
const estadoMesa = (s: string, d: string | null): RsvVista["st"] =>
  s === "pending" ? "pend" : s === "change_proposed" ? "alt" : s === "confirmed" ? (d === "seated" ? "in" : "ok") : s === "done" ? (d === "noshow" ? "nos" : "done") : s === "declined" ? "no" : s === "expired" ? "exp" : "cx";
export async function rsvDe(userId: string | null, numero: string, negocio?: string): Promise<RsvVista | null> {
  if (!/^R-\d{1,10}$/.test(numero)) return null;
  await vencerMesas({ numero });
  const r = await db().query<{
    id: string; number: string; business_id: string; name: string; phone: string | null; address: string | null; alConfirmar: boolean; lat: number | null; lng: number | null; status: string; detail: string | null;
    ymd: string; hm: string; party: number; dur: number; details: Record<string, unknown>; customer_note: string | null; sent: string; answered: string | null; tz: string; hoy: string;
    late: number | null; faltan: number; first_name: string | null; last_name: string | null; s: Record<string, number> | null; resp: string | null; cx_por: string | null;
  }>(
    `select o.id::text, o.cancelled_by as cx_por, o.number, o.business_id, b.name, b.phone, case when b.works_from_home and not ${VE_LA_CASA_MESA("o")} then null else b.address end as address, (b.works_from_home and b.address is not null and o.status not in ('confirmed', 'done')) as "alConfirmar", st_y((case when ${VE_LA_CASA_MESA("o")} then b.geo else b.geo_publico end)::geometry) as lat, st_x((case when ${VE_LA_CASA_MESA("o")} then b.geo else b.geo_publico end)::geometry) as lng, o.status, o.status_detail as detail,
            (o.scheduled_at at time zone c.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hm, o.party_size as party, coalesce(o.duration_min, 90) as dur,
            o.details, o.customer_note, to_char(o.sent_at at time zone c.timezone, 'HH24:MI') as sent, to_char(o.answered_at at time zone c.timezone, 'HH24:MI') as answered, c.timezone as tz,
            (now() at time zone c.timezone)::date::text as hoy, (o.details->>'late')::int as late, floor(extract(epoch from o.scheduled_at - now()) / 60)::int as faltan,
            u.first_name, u.last_name, to_jsonb(rs) as s, to_char(o.respond_by at time zone c.timezone, 'HH24:MI') as resp
       from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id join users u on u.id = o.user_id
       left join reservation_settings rs on rs.business_id = o.business_id
      where o.number = $1 and o.kind = 'table' and ($2::uuid is null or o.user_id = $2::uuid) and ($3::text is null or o.business_id = $3)`, [numero, userId, negocio ?? null]);
  const o = r.rows[0];
  if (!o) return null;
  const p = o.status === "change_proposed" || (o.status === "confirmed" && !o.detail) ? (await db().query<{ proposed: Propuesta; hasta: Limite }>(
    `select p.proposed, ${LIMITE_SQL(`(${VENCE_PROP})`, "$2")} as hasta from change_proposals p where p.operation_id = $1 and p.kind = 'time' and p.side = 'business' and p.status = 'open' order by p.id desc limit 1`, [o.id, o.tz])).rows[0] : undefined;
  // El último cambio que pidió el cliente: esperando, no confirmado (hasta que toque «Entendido») o confirmado (24 h).
  const ch = (await db().query<{ proposed: Cambio; status: string; visto: boolean; reciente: boolean; hoy: string; hasta: string | null }>(
    `select p.proposed, p.status, p.seen_at is not null as visto, coalesce(p.answered_at, now()) > now() - interval '24 hours' as reciente,
            (now() at time zone $2)::date::text as hoy, to_char(p.respond_by at time zone $2, 'HH24:MI') as hasta
       from change_proposals p where p.operation_id = $1 and p.side = 'customer' order by p.created_at desc limit 1`, [o.id, o.tz])).rows[0];
  const vivaC = o.status === "confirmed" && !o.detail;
  const chg: RsvVista["chg"] = ch && vivaC && (ch.status === "open" || ((ch.status === "declined" || ch.status === "expired") && !ch.visto))
    ? { st: ch.status === "open" ? "pend" : "no", ymd: ch.proposed.ymd, dia: Math.round((Date.parse(ch.proposed.ymd) - Date.parse(ch.hoy)) / 864e5), h: hm2m(ch.proposed.at), p: ch.proposed.party, area: ch.proposed.area, hasta: ch.hasta ? hora(hm2m(ch.hasta)) : null }
    : null;
  const d = o.details as { area?: string; occ?: string; needs?: string[]; otherName?: string; sms?: boolean; cxWhy?: string; motivoNeg?: string };
  return {
    numero: o.number, negocio: { id: o.business_id, nombre: o.name, telefono: o.phone, direccion: o.address, alConfirmar: o.alConfirmar, lat: o.lat, lng: o.lng },
    st: estadoMesa(o.status, o.detail), cxPorAlt: d.cxWhy === "alt", cxNeg: o.status === "cancelled" && o.cx_por === "business", motivoNeg: o.status === "cancelled" && o.cx_por === "business" ? d.motivoNeg ?? null : null, ymd: o.ymd, dia: Math.round((Date.parse(o.ymd) - Date.parse(o.hoy)) / 864e5), h: hm2m(o.hm), p: o.party, area: d.area ?? "salon", dur: o.dur,
    hold: o.s?.hold_min ?? 15, cxH: o.s?.cancel_free_h ?? 2, reply: o.s?.reply_min ?? 10, enviado: hora(hm2m(o.sent)), respondido: o.answered ? hora(hm2m(o.answered)) : null,
    occ: d.occ ?? null, needs: d.needs ?? [], nota: o.customer_note, otro: d.otherName ?? null, sms: d.sms !== false,
    alt: p ? { ymd: p.proposed.ymd ?? o.ymd, dia: Math.round((Date.parse(p.proposed.ymd ?? o.ymd) - Date.parse(o.hoy)) / 864e5), h: hm2m(p.proposed.at), area: p.proposed.area, hasta: p.hasta } : null, tarde: o.late,
    chg, chgOk: !!ch && vivaC && ch.status === "accepted" && ch.reciente, minutosFaltan: o.faltan,
    quien: [o.first_name, o.last_name].filter(Boolean).join(" ") || "—", responde: o.status === "pending" && o.resp ? hora(hm2m(o.resp)) : null,
  };
}

/* ── El cliente: cancelar, aceptar la hora propuesta, avisar que llega tarde ── */
const CX = new Set(["planes", "otro", "hora", "grupo"]);
/* 7d · `por`: «compa» = la cancelación la preparó El Compa y la persona la confirmó; el evento queda con actor 'compa'. Nada más cambia. */
export async function rsvCliente(userId: string, numero: string, que: "cancelar" | "aceptar" | "nogracias" | "tarde" | "chgvisto", extra?: string | number, por: "user" | "compa" = "user"): Promise<ResR> {
  if (!/^R-\d{1,10}$/.test(numero)) return no("Esa reservación no existe.", "That reservation does not exist.");
  await vencerMesas({ numero });
  let aviso: "biz_rsv_prop_ok" | "biz_rsv_prop_no" | null = null;
  const r: Promise<ResR> = tx(async (c) => {
    // El candado del restaurante va antes que la reservación, como en todo lo que hace él: aceptar, retirar y cancelar a la vez se esperan.
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || o.business_id)) from operations o where o.number = $1 and o.user_id = $2 and o.kind = 'table'`, [numero, userId]);
    const o = (await c.query<{ id: string; status: string; detail: string | null; business_id: string; faltan: number; cxh: number; ymd: string; party: number; dur: number | null; igual: { ymd?: string; m?: number } | null }>(
      `select o.id::text, o.status, o.status_detail as detail, o.business_id, (o.scheduled_at at time zone (select timezone from cities where id = o.city_id))::date::text as ymd, o.party_size as party, o.duration_min as dur, o.details->'igual' as igual, floor(extract(epoch from o.scheduled_at - now()) / 60)::int as faltan,
              coalesce((select cancel_free_h from reservation_settings where business_id = o.business_id), 2) as cxh
         from operations o where o.number = $1 and o.user_id = $2 and o.kind = 'table' for update`, [numero, userId])).rows[0];
    if (!o) return no("Esa reservación no existe.", "That reservation does not exist.");
    if (que === "chgvisto") {
      await c.query(`update change_proposals set seen_at = now() where operation_id = $1 and side = 'customer' and status in ('declined', 'expired') and seen_at is null`, [o.id]);
      return { ok: true };
    }
    if (que === "cancelar") {
      if (!["pending", "confirmed", "change_proposed"].includes(o.status) || o.detail) return no("Esta reservación ya no se puede cancelar.", "This reservation can no longer be cancelled.");
      const why = typeof extra === "string" && CX.has(extra) ? extra : "user";
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', cancel_reason = $2, details = details || jsonb_build_object('cxWhy', $2::text), updated_at = now() where id = $1`, [o.id, why]);
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1 and status = 'open'`, [o.id]);
      // Con menos aviso que el que pide el restaurante, cuenta como cancelación tardía (sin cargo).
      const tardia = o.status === "confirmed" && o.faltan < o.cxh * 60;
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1, 'cancelled', $4, $2, $3::jsonb)`,
        [o.id, userId, tardia ? JSON.stringify({ es: "Cancelación tardía · sin cargo", en: "Late cancellation · no charge" }) : null, por === "compa" ? "compa" : "user"]);
      return { ok: true };
    }
    if (que === "aceptar" || que === "nogracias") {
      const confirmada = o.status === "confirmed" && !o.detail;
      if (o.status !== "change_proposed" && !confirmada) return no("Esa propuesta ya no está.", "That proposal is no longer available.");
      const p = await propuestaDe(c, o.id);
      if (!p || p.side !== "business" || p.vencida) return no("Esa propuesta ya no está.", "That proposal is no longer available.");
      if (que === "nogracias") {
        await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
        if (!confirmada) await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', cancel_reason = 'alt', details = details || '{"cxWhy":"alt"}'::jsonb, updated_at = now() where id = $1`, [o.id]);
        await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'proposal_declined', 'user', $2)`, [o.id, userId]);
        if (confirmada) aviso = "biz_rsv_prop_no";
        return { ok: true };
      }
      const a = await horaPropuesta(c, o, p.proposed);
      if (!a.ok) return a;
      await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
      await c.query(
        `update operations set status = 'confirmed', confirmed_at = case when status = 'confirmed' then confirmed_at else now() end, scheduled_at = ($2::date + make_interval(mins => $3::int)) at time zone $4,
                details = (details - 'late') || jsonb_build_object('area', $5::text), late_notice_at = null, updated_at = now() where id = $1`, [o.id, a.ymd, a.h, a.tz, a.area]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'proposal_accepted', 'user', $2)`, [o.id, userId]);
      aviso = "biz_rsv_prop_ok";
      return { ok: true };
    }
    // Voy tarde (5, 10 o 15 min): solo el día, ya confirmada y faltando 2 horas o menos.
    const n = Number(extra);
    if (![5, 10, 15].includes(n) || o.status !== "confirmed" || o.detail || o.faltan > 120) return no("Ya no se puede avisar.", "You can no longer let them know.");
    await c.query(`update operations set late_notice_at = now(), details = details || jsonb_build_object('late', $2::int), updated_at = now() where id = $1`, [o.id, n]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1, 'late', 'user', $2, $3::jsonb)`, [o.id, userId, JSON.stringify({ es: `Llega ${n} min tarde`, en: `${n} min late` })]);
    return { ok: true };
  });
  const fin = await r.catch(sinParte("cliente")); // Decisión DE
  if (fin.ok && aviso) await avisarNegocioMesa(numero, aviso);
  return fin;
}
/* Al aceptar la hora que propuso el restaurante: que siga abierto a esa hora y que la mesa siga ahí. Dentro del candado; antes de escribir nada. */
async function horaPropuesta(c: Q, o: { id: string; status: string; business_id: string; ymd: string; party: number; dur: number | null; igual: { ymd?: string; m?: number } | null }, p: Propuesta): Promise<ResR<{ ymd: string; h: number; area: string; tz: string }>> {
  const ymd = p.ymd ?? o.ymd, h = hm2m(p.at), x = await contexto(c, o.business_id, { loAceptado: o.status === "confirmed" });
  if (!x) return { ok: false, msg: textoParte("negocio", "cliente") }; // Decisión DE
  if (await cierraMesa(c, o.business_id, o, ymd, h, p.area)) return no(...MESA_CIERRA_C);
  const d = dia(x, Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5));
  const area = areaLibre(x, d, h, o.party, p.area, await ocupacion(c, x, ymd, { op: o.id }), await bloqueos(c, x, ymd, ymd), { dur: o.dur, ya: true, igual: dijoIgual(o.igual, ymd, h) });
  return area ? { ok: true, ymd, h, area, tz: x.tz } : no("El restaurante ya no tiene mesa a esa hora. Elige otra.", "The restaurant no longer has a table at that time. Choose another.");
}

/* ── El restaurante (panel): confirmar, proponer otra hora, no hay mesa, llegaron, no llegaron, se fueron ── */
export type PasoMesa = "confirmar" | "otra" | "nohay" | "llegaron" | "nollegaron" | "sefueron";
export async function rsvPaso(negocio: string, numero: string, paso: PasoMesa, actorId: string, alGuardar?: AlGuardar): Promise<ResR> {
  if (!/^R-\d{1,10}$/.test(numero)) return no("Esa reservación no existe.", "That reservation does not exist.");
  await vencerMesas({ negocio, numero });
  return txAuditada(alGuardar, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const o = (await c.query<{ id: string; dur: number | null; igual: { ymd?: string; m?: number } | null; status: string; detail: string | null; ymd: string; hm: string; party: number; area: string; hold: number; esDia: boolean; yaPaso: boolean }>(
      `select o.id::text, o.duration_min as dur, o.details->'igual' as igual, o.status, o.status_detail as detail, coalesce(rs.hold_min, 15)::int as hold, (o.scheduled_at at time zone ci.timezone)::date <= (now() at time zone ci.timezone)::date as "esDia",
              coalesce(now() >= o.scheduled_at + make_interval(mins => coalesce(rs.hold_min, 15)), false) as "yaPaso", (o.scheduled_at at time zone ci.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hm,
              o.party_size as party, coalesce(o.details->>'area', 'salon') as area
         from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id left join reservation_settings rs on rs.business_id = o.business_id
        where o.business_id = $1 and o.number = $2 and o.kind = 'table' for update of o`, [negocio, numero])).rows[0];
    if (!o) return no("Esa reservación no existe.", "That reservation does not exist.");
    const ya = no("Esta reservación ya cambió. Actualiza la pantalla.", "This reservation already changed. Refresh the screen.");
    const ev = async (kind: string, note?: Bi) => c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1, $2, 'member', $3, $4::jsonb)`, [o.id, kind, actorId, note ? JSON.stringify(note) : null]);
    if (paso === "confirmar" || paso === "nohay") {
      // «No hay mesa» vale también con su otra hora sin contestar: se retira y la solicitud se cierra.
      const conOtra = paso === "nohay" && o.status === "change_proposed" && (await propuestaDe(c, o.id))?.side === "business";
      if (o.status !== "pending" && !conOtra) return o.status === "expired" ? no("Pasó el tiempo para responder: la solicitud se cerró.", "The time to reply passed: the request was closed.") : ya;
      if (paso === "confirmar" && (await cierraMesa(c, negocio, o, o.ymd, hm2m(o.hm), o.area))) return no(...MESA_CIERRA_N);
      await c.query(`update operations set status = $2, answered_at = now(), confirmed_at = case when $2 = 'confirmed' then now() end, updated_at = now() where id = $1`, [o.id, paso === "confirmar" ? "confirmed" : "declined"]);
      if (conOtra) await cerrarPropuestas(c, o.id);
      await ev(paso === "confirmar" ? "accepted" : "declined");
      return { ok: true };
    }
    if (paso === "otra") {
      if (o.status !== "pending") return ya;
      // La hora más cercana con mesa para ese grupo (±30, ±60, +90 min), como el prototipo (TLRsv.near).
      const x = await contexto(c, negocio); if (!x) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
      const d = dia(x, Math.round((Date.parse(o.ymd) - Date.parse(x.hoy)) / 864e5));
      const occ = await ocupacion(c, x, o.ymd, { op: o.id }), blk = await bloqueos(c, x, o.ymd, o.ymd), h0 = hm2m(o.hm);
      let alt: { h: number; area: string } | null = null;
      for (const dd of [30, -30, 60, -60, 90]) { const ar = areaLibre(x, d, h0 + dd, o.party, "", occ, blk); if (ar) { alt = { h: h0 + dd, area: ar }; break; } }
      if (!alt) return no("No hay otra hora con mesa cerca de esa. Usa «No hay mesa».", "There is no other time with a table near that one. Use “No table”.");
      await abrirPropuestaMesa(c, { id: o.id, ymd: o.ymd, m: alt.h, area: alt.area, tz: x.tz, actorId, corta: true });
      await c.query(`update operations set status = 'change_proposed', answered_at = now(), updated_at = now() where id = $1`, [o.id]);
      await ev("change_proposed", { es: `Propusiste las ${hora(alt.h)}`, en: `You proposed ${hora(alt.h)}` });
      return { ok: true };
    }
    if (o.status !== "confirmed") return ya;
    // Con el reloj del servidor: «Llegaron», desde el día de la reservación; «No llegaron», cuando se acaba lo que se guarda la mesa. Guardián puertaASuHora.
    if (paso === "llegaron" && !o.esDia) return no("Eso se marca el día de la reservación.", "That is marked on the day of the reservation.");
    if (paso === "nollegaron" && !o.detail && !o.yaPaso) { const h = hora(hm2m(o.hm) + o.hold), f = fechaCorta(o.ymd); return no(`Su mesa se guarda hasta las ${h} (${f.es}).`, `Their table is held until ${h} (${f.en}).`); }
    if ((paso === "llegaron" || paso === "nollegaron") && !o.detail) await cerrarPropuestas(c, o.id, "business"); // ya llegó (o no llegó): su otra hora no espera respuesta
    if (paso === "llegaron") { if (o.detail) return ya; await c.query(`update operations set status_detail = 'seated', updated_at = now() where id = $1`, [o.id]); await ev("seated"); return { ok: true }; }
    if (paso === "nollegaron") { if (o.detail) return ya; await c.query(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), updated_at = now() where id = $1`, [o.id]); await ev("noshow"); return { ok: true }; }
    if (o.detail !== "seated") return ya;
    await c.query(`update operations set status = 'done', status_detail = null, done_at = now(), updated_at = now() where id = $1`, [o.id]);
    await ev("left");
    return { ok: true };
  }).catch(sinParte("negocio")); // Decisión DE
}

/* ── 24 dic (CIT-3, pieza 3) · El restaurante elige otro día y hora, o cancela ──
   El modelo es el de las citas (lib/citas-negocio.ts). proponerMesa vale para una solicitud sin contestar (queda «te proponen otra hora» y la hora pedida se libera) y para una
   reservación confirmada que no empezó (sigue confirmada a su hora hasta que el cliente acepte). Una sola propuesta abierta, de cualquiera de los dos lados, y tres por reservación.
   La contesta el cliente en rsvCliente, que vuelve a mirar el horario y la mesa. Una mesa no lleva dinero: cancelar solo avisa.
   Cada una, dentro del candado del restaurante y con la reservación bloqueada; los avisos, después de guardar. Prueba: pruebas/e2e/mesa-negocio-salidas.cjs. */
const NUM_MESA = /^R-\d{1,10}$/, VECES_MESA = 3, PROPONER_MIN = 15;
const NO_ES = no("Esa reservación no existe.", "That reservation does not exist."), YA_CAMBIO = no("Esta reservación ya cambió. Actualiza la pantalla.", "This reservation already changed. Refresh the screen.");
const HAY_CAMBIO = {
  business: { es: "Ya propusiste otra hora. Espera la respuesta del cliente o retírala.", en: "You already proposed another time. Wait for the client’s answer or withdraw it." },
  customer: { es: "El cliente pidió un cambio. Contéstalo primero.", en: "The client asked for a change. Answer it first." },
};
type MesaNeg = { id: string; uid: string; status: string; detail: string | null; ymd: string; hm: string; party: number; area: string; dur: number | null; faltan: number; vencida: boolean };
async function mesaDelNegocio(c: Q, negocio: string, numero: string, bloquear: boolean): Promise<MesaNeg | null> {
  return (await (c as ReturnType<typeof db>).query<MesaNeg>(
    `select o.id::text, o.user_id::text as uid, o.status, o.status_detail as detail, (o.scheduled_at at time zone ci.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hm, o.party_size as party,
            coalesce(o.details->>'area', 'salon') as area, o.duration_min as dur, floor(extract(epoch from o.scheduled_at - clock_timestamp()) / 60)::int as faltan, coalesce(o.status = 'pending' and o.respond_by <= clock_timestamp(), false) as vencida
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id where o.business_id = $1 and o.number = $2 and o.kind = 'table'${bloquear ? " for update of o" : ""}`, [negocio, numero])).rows[0] ?? null;
}
const cerrarPropuestas = (c: Q, opId: string, side: "business" | null = null) =>
  (c as ReturnType<typeof db>).query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open' and ($2::text is null or side = $2)`, [opId, side]);
const quieta = (o: MesaNeg) => o.status === "confirmed" && !o.detail;
const evMesa = (c: Q, opId: string, kind: string, actorId: string, note: Bi) =>
  (c as ReturnType<typeof db>).query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, 'member', $3, $4::jsonb)`, [opId, kind, actorId, JSON.stringify(note)]);
/* «a la 1:00 PM» / «a las 7:30 PM» */
const aLasEs = (m: number) => `${/^1:/.test(hora(m)) ? "a la" : "a las"} ${hora(m)}`;
const diaMes = (ymd: string): Bi => { const d = Number(ymd.slice(8)), m = Number(ymd.slice(5, 7)); return { es: `${d}/${m}`, en: `${m}/${d}` }; };
const diaHora = (ymd: string, m: number): Bi => { const d = diaMes(ymd); return { es: `${d.es} ${aLasEs(m)}`, en: `${d.en} at ${hora(m)}` }; };

/* ¿Puede proponer otra hora en esta reservación? Lo mismo para la pantalla, para las horas y para la acción. */
async function noPropone(c: Q, o: MesaNeg): Promise<Bi | null> {
  if (o.vencida || !(o.status === "pending" || quieta(o))) return (YA_CAMBIO as { msg: Bi }).msg;
  if (quieta(o) && o.faltan < PROPONER_MIN) return { es: "Falta muy poco para esta reservación. Llama al cliente o cancélala.", en: "This reservation is about to start. Call the client or cancel it." };
  const p = await propuestaDe(c, o.id);
  if (p) return HAY_CAMBIO[p.side];
  const n = (await (c as ReturnType<typeof db>).query<{ n: number }>(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'change_proposed' and actor = 'member'`, [o.id])).rows[0]!.n;
  return n >= VECES_MESA ? { es: `Ya propusiste ${VECES_MESA} horas para esta reservación. Llama al cliente${quieta(o) ? " o cancélala" : ""}.`, en: `You already proposed ${VECES_MESA} times for this reservation. Call the client${quieta(o) ? " or cancel it" : ""}.` } : null;
}
type HoraMesa = { m: number; l: string; free: boolean; area: string };
/* Las horas de cada día con mesa para ese grupo, sin contar su propia mesa. Su hora de ahora no se ofrece. Primero en su área; si no hay, en otra. */
async function agendaMesa(c: Q, negocio: string, o: MesaNeg): Promise<{ x: Ctx; libres: (i: number) => HoraMesa[] } | null> {
  const x = await contexto(c, negocio, { loAceptado: quieta(o) });
  if (!x) return null;
  const fin = fecha(x.hoy, Math.max(0, x.s.maxD - 1)), [occ, blk] = [await ocupacionDias(c, x, x.hoy, fin, { op: o.id }), await bloqueos(c, x, x.hoy, fin)], m0 = hm2m(o.hm);
  return { x, libres: (i) => {
    const d = dia(x, i), del = occ.filter((z) => z.ymd === d.ymd), out: HoraMesa[] = [];
    if (!d.abierto) return out;
    for (const k of Object.keys(TURNOS)) {
      const pr = x.s.periods[k];
      if (!pr?.on) continue;
      for (let h = pr.f; h <= pr.t; h += 30) {
        if (!enHorario(x, d, h, o.dur ?? x.s.dur) || (i === 0 && h < x.now + 60) || (d.ymd === o.ymd && h === m0) || out.some((z) => z.m === h)) continue;
        const area = areaLibre(x, d, h, o.party, o.area, del, blk, { dur: o.dur }) || areaLibre(x, d, h, o.party, "", del, blk, { dur: o.dur });
        out.push({ m: h, l: hora(h), free: !!area, area });
      }
    }
    return out;
  } };
}
/* El mismo formato que horasNegocio (citas). No usa armarDias: el restaurante elige cuántos días ofrece (7, 14 o 30) y aquel tiene 14 fijos. */
export type HorasMesaNegocio = { dias: { i: number; ymd: string; dow: number; num: string; off: boolean }[]; sl: HoraMesa[]; sig: { i: number; m: number } | null } | { no: Bi };
export async function horasMesaNegocio(negocio: string, numero: string, i: number): Promise<HorasMesaNegocio | null> {
  if (!NUM_MESA.test(numero) || soloLectura()) return null;
  await vencerMesas({ negocio, numero });
  const c = db(), o = await mesaDelNegocio(c, negocio, numero, false);
  if (!o) return null;
  const n = await noPropone(c, o);
  if (n) return { no: n };
  const A = await agendaMesa(c, negocio, o);
  if (!A) return { no: textoParte("negocio", "negocio") };
  const L = Array.from({ length: A.x.s.maxD }, (_, k) => A.libres(k)), k0 = Math.max(0, Math.min(L.length - 1, Math.floor(Number(i)) || 0)), sl = L[k0] ?? [];
  const k1 = sl.some((h) => h.free) ? -1 : L.findIndex((z, k) => k > k0 && z.some((h) => h.free)), prox = L[k1]?.find((h) => h.free);
  return { dias: L.map((z, k) => { const ymd = fecha(A.x.hoy, k); return { i: k, ymd, dow: dowDe(ymd), num: String(Number(ymd.slice(8))), off: !z.some((h) => h.free) }; }), sl, sig: prox ? { i: k1, m: prox.m } : null };
}

/* Pieza A · La primera hora con mesa para esa reservación, de la suya en adelante, que no esté en `dadas` («ymd:m»). Solo mira: proponerMesa lo vuelve a comprobar. */
export async function primeraMesa(negocio: string, numero: string, dadas: Set<string>): Promise<{ ymd: string; m: number } | { no: Bi }> {
  if (!NUM_MESA.test(numero) || soloLectura()) return { no: (YA_CAMBIO as { msg: Bi }).msg };
  const c = db(), o = await mesaDelNegocio(c, negocio, numero, false);
  if (!o) return { no: (NO_ES as { msg: Bi }).msg };
  const n = await noPropone(c, o), A = n ? null : await agendaMesa(c, negocio, o);
  if (!A) return { no: n ?? textoParte("negocio", "negocio") };
  for (let k = 0; k < A.x.s.maxD; k++) {
    const ymd = fecha(A.x.hoy, k), h = ymd < o.ymd ? null : A.libres(k).find((z) => z.free && (ymd > o.ymd || z.m > hm2m(o.hm)) && !dadas.has(`${ymd}:${z.m}`));
    if (h) return { ymd, m: h.m };
  }
  return { no: { es: "No hay una hora con mesa en los próximos días.", en: "There is no time with a table in the coming days." } };
}

/* La ÚNICA que guarda la hora que propone el restaurante. El plazo, que contesta el cliente: las horas de las citas (Configuración · cita_prop_h) o, con «Otra hora» desde la lista
   (`corta`), los 15 minutos que dice su aviso; y nunca después de la hora propuesta ni, en la confirmada, de la que tiene. Se copia aquí: cambiar la Configuración no lo toca. */
async function abrirPropuestaMesa(c: Q, p: { id: string; ymd: string; m: number; area: string; tz: string; actorId: string; corta?: boolean }): Promise<Limite> {
  return (await (c as ReturnType<typeof db>).query<{ hasta: Limite }>(
    `insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
     select o.id, 'time', $2::jsonb, $3, 'business', least(now() + case when $7::boolean then interval '15 minutes' else make_interval(hours => ${cfgSql("cita_prop_h")}) end,
              ($4::date + make_interval(mins => $5::int)) at time zone $6, case when o.status = 'confirmed' then o.scheduled_at end)
       from operations o where o.id = $1::bigint returning ${LIMITE_SQL("respond_by", "$6")} as hasta`, [p.id, JSON.stringify({ ymd: p.ymd, at: m2hm(p.m), area: p.area }), p.actorId, p.ymd, p.m, p.tz, !!p.corta])).rows[0]!.hasta;
}
export async function proponerMesa(negocio: string, numero: string, f: { i: number; m: number }, actorId: string, alGuardar?: AlGuardar<{ ok: true; ymd: string; hora: string }>): Promise<ResR> {
  if (!NUM_MESA.test(numero)) return NO_ES;
  const i = Number(f?.i), m = Number(f?.m);
  if (!(Number.isInteger(i) && Number.isInteger(m) && m >= 0 && m < 1440 && i >= 0 && i < 60)) return no("Elige día y hora.", "Choose day and time.");
  await vencerMesas({ negocio, numero }); // la que ya venció se cierra antes de mirar
  let sale = null as { hasta: Limite; alt: Bi; confirmada: boolean } | null;
  const r = await txAuditada(alGuardar, async (c): Promise<ResR<{ ymd: string; hora: string }>> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const o = await mesaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    const n = await noPropone(c, o);
    if (n) return { ok: false, msg: n };
    const A = await agendaMesa(c, negocio, o);
    if (!A) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE
    const h = i < A.x.s.maxD ? A.libres(i).find((z) => z.m === m && z.free) : undefined;
    if (!h) return no("No tienes mesa libre a esa hora para ese grupo. Elige otra.", "You have no table open at that time for that group. Pick another.");
    const ymd = fecha(A.x.hoy, i), confirmada = quieta(o);
    const hasta = await abrirPropuestaMesa(c, { id: o.id, ymd, m, area: h.area, tz: A.x.tz, actorId });
    if (!confirmada) await c.query(`update operations set status = 'change_proposed', answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
    const alt = diaHora(ymd, m);
    await evMesa(c, o.id, "change_proposed", actorId, confirmada ? { es: `Propusiste el ${alt.es}; la reservación sigue a su hora`, en: `You proposed ${alt.en}; the reservation keeps its time` } : { es: `Propusiste el ${alt.es}`, en: `You proposed ${alt.en}` });
    sale = { hasta, alt, confirmada };
    return { ok: true, ymd, hora: h.l };
  }).catch(sinParte("negocio")); // Decisión DE
  if (!r.ok) return r;
  await avisarClienteMesa(numero, sale!.confirmada ? "rsv_prop" : "rsv_otra", { alt: sale!.alt, hasta: limiteAviso(sale!.hasta) });
  return { ok: true };
}

/* Retirarla: solo la suya, solo mientras nadie la contestó, y solo en una confirmada (en la solicitud, la salida es «No hay mesa»: no tiene otra hora a la que volver). */
export async function retirarMesa(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar<{ ok: true; ymd: string; hora: string }>): Promise<ResR> {
  if (!NUM_MESA.test(numero)) return NO_ES;
  await vencerMesas({ negocio, numero });
  let avisada = false; // el cliente ya tiene el aviso de esa propuesta
  const r = await txAuditada(alGuardar, async (c): Promise<ResR<{ ymd: string; hora: string }>> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const o = await mesaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    if (!quieta(o)) return YA_CAMBIO;
    const p = (await c.query<{ proposed: Propuesta; avisada: boolean }>(
      `update change_proposals p set status = 'declined', answered_at = now() where p.operation_id = $1::bigint and p.kind = 'time' and p.side = 'business' and p.status = 'open'
       returning p.proposed, exists (select 1 from notifications n where n.ref_kind = 'table' and n.ref_id = $2 and n.user_id = $3::uuid and n.tpl = 'rsv_prop' and n.created_at >= p.created_at) as avisada`, [o.id, numero, o.uid])).rows[0];
    if (!p) return no("Esa propuesta ya no está abierta. Actualiza la pantalla.", "That proposal is no longer open. Refresh the screen.");
    const ymd = p.proposed.ymd ?? o.ymd, m = hm2m(p.proposed.at), alt = diaHora(ymd, m);
    await evMesa(c, o.id, "change_withdrawn", actorId, { es: `Retiraste la hora propuesta (${alt.es}); la reservación sigue a su hora`, en: `You withdrew the proposed time (${alt.en}); the reservation keeps its time` });
    avisada = p.avisada;
    return { ok: true, ymd, hora: hora(m) };
  });
  if (!r.ok) return r;
  if (avisada) await avisarClienteMesa(numero, "rsv_prop_ret");
  return { ok: true };
}

export async function cancelarMesaNegocio(negocio: string, numero: string, motivo: string, actorId: string, alGuardar?: AlGuardar): Promise<ResR> {
  const mot = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (!NUM_MESA.test(numero)) return NO_ES;
  if (mot.length < 4) return no("Escribe el motivo: el cliente lo ve.", "Write the reason: the client sees it.");
  const limpio = notaLinea(mot, 200); // sin teléfonos, correos ni enlaces
  if (!limpio.ok) return limpio;
  await vencerMesas({ negocio, numero });
  const r = await txAuditada(alGuardar, async (c): Promise<ResR> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const o = await mesaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    if (!quieta(o)) return YA_CAMBIO;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'negocio', details = details || jsonb_build_object('motivoNeg', $2::text), updated_at = now() where id = $1::bigint`, [o.id, mot]);
    await cerrarPropuestas(c, o.id);
    await evMesa(c, o.id, "cancelled", actorId, { es: `Canceló el restaurante: ${mot}`, en: `Cancelled by the restaurant: ${mot}` });
    return { ok: true };
  });
  if (r.ok) await avisarClienteMesa(numero, "rsv_biz_cx");
  return r;
}

/* Lo que el panel ofrece en una reservación. null: ya no se mueve, o la mira el equipo de To'Latino (solo lectura). No escribe. */
export type SalidasMesa = { proponer: { puede: boolean; no: Bi | null }; retirar: boolean; cancelar: boolean; noHay: boolean };
async function salidasMesa(negocio: string, numero: string): Promise<SalidasMesa | null> {
  if (soloLectura()) return null;
  const c = db(), o = await mesaDelNegocio(c, negocio, numero, false);
  if (!o || !(quieta(o) || o.status === "pending" || o.status === "change_proposed")) return null;
  const p = await propuestaDe(c, o.id), mia = p?.side === "business", n = o.status === "change_proposed" ? HAY_CAMBIO.business : await noPropone(c, o);
  return { proponer: { puede: !n, no: n }, retirar: mia && quieta(o), cancelar: quieta(o), noHay: mia && o.status === "change_proposed" };
}

/* ── El restaurante responde al cambio que pidió el cliente: aceptarlo (si la mesa sigue libre) o «no se puede» ── */
export async function rsvCambio(negocio: string, numero: string, que: "aceptar" | "rechazar", actorId: string, alGuardar?: AlGuardar): Promise<ResR> {
  if (!/^R-\d{1,10}$/.test(numero)) return no("Esa reservación no existe.", "That reservation does not exist.");
  await vencerMesas({ negocio, numero });
  return txAuditada(alGuardar, async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
    const o = (await c.query<{ id: string; status: string; detail: string | null }>(
      `select o.id::text, o.status, o.status_detail as detail from operations o where o.business_id = $1 and o.number = $2 and o.kind = 'table' for update`, [negocio, numero])).rows[0];
    if (!o) return no("Esa reservación no existe.", "That reservation does not exist.");
    const p = (await c.query<{ id: string; proposed: Cambio }>(`select id::text, proposed from change_proposals where operation_id = $1 and side = 'customer' and status = 'open' for update`, [o.id])).rows[0];
    if (!p || o.status !== "confirmed" || o.detail) return no("Ese cambio ya no está: actualiza la pantalla.", "That change is no longer there: refresh the screen.");
    if (que === "rechazar") {
      await c.query(`update change_proposals set status = 'declined', answered_at = now() where id = $1`, [p.id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'change_declined', 'member', $2)`, [o.id, actorId]);
      return { ok: true };
    }
    const x = await contexto(c, negocio, { loAceptado: true }); if (!x) return { ok: false, msg: textoParte("negocio", "negocio") }; // Decisión DE · la mesa ya está aceptada
    const d = dia(x, Math.round((Date.parse(p.proposed.ymd) - Date.parse(x.hoy)) / 864e5));
    const libre = areaLibre(x, d, hm2m(p.proposed.at), p.proposed.party, p.proposed.area, await ocupacion(c, x, p.proposed.ymd, { op: o.id }), await bloqueos(c, x, p.proposed.ymd, p.proposed.ymd));
    if (!libre) return no("Ya no tienes mesa a esa hora para ese grupo. Usa «No se puede»: su reservación sigue como está.", "You no longer have a table at that time for that group. Use “Can't”: the reservation stays as it is.");
    await aplicarCambio(c, o.id, { ...p.proposed, area: libre }, x.tz);
    await c.query(`update change_proposals set status = 'accepted', answered_at = now() where id = $1`, [p.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'change_accepted', 'member', $2)`, [o.id, actorId]);
    return { ok: true };
  });
}

/* ── El panel: listas y detalle ── */
const DIAS_C = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
const MESES_C = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
// «sáb 7 nov» / «Sat Nov 7»: nunca la fecha en crudo (2026-11-07) en una pantalla.
export function fechaCorta(ymd: string): Bi {
  const d = new Date(`${ymd}T12:00:00Z`), n = d.getUTCDate();
  return { es: `${DIAS_C(true)[d.getUTCDay()]!} ${n} ${MESES_C(true)[d.getUTCMonth()]!}`, en: `${DIAS_C(false)[d.getUTCDay()]!} ${MESES_C(false)[d.getUTCMonth()]!} ${n}` };
}
export type FilaMesa = { numero: string; who: string; p: number; ymd: string; h: number; dia: number; area: string; st: RsvVista["st"]; s: Bi; tarde: number | null; hace: number; occ: string | null; needs: string[]; nota: string | null; chg: boolean;
  prop: { ymd: string; h: number } | null }; // la hora que propuso el restaurante y todavía se puede contestar
/* Clientes › Reservaciones: los mismos filtros que Pedidos. */
export type FiltroMesa = "all" | "pend" | "cur" | "done" | "no";
const FILTRO_MESA: Record<FiltroMesa, string> = {
  all: "true", pend: "(o.status in ('pending', 'change_proposed') or exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open'))", cur: "o.status = 'confirmed'",
  done: "o.status = 'done'", no: "o.status in ('declined', 'expired', 'cancelled')",
};
export async function mesasPanel(negocio: string, lang: Lang, f?: { estado?: FiltroMesa; q?: string; antes?: string | null }) {
  void lang;
  await vencerMesas({ negocio });
  const v: unknown[] = [negocio], w = ["o.business_id = $1"];
  const busca = (f?.q ?? "").trim().slice(0, 40);
  if (busca) { v.push(`%${busca.toLowerCase()}%`); w.push(`(lower(o.number) like $${v.length} or lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like $${v.length})`); }
  if (f?.antes && /^R-\d{1,10}$/.test(f.antes)) { v.push(f.antes); w.push(`o.id < (select id from operations where number = $${v.length})`); }
  if (!f) w.push(`(o.status in ('pending', 'change_proposed') or (o.status = 'confirmed' and o.scheduled_at > now() - interval '4 hours'))`);
  else w.push(FILTRO_MESA[f.estado && FILTRO_MESA[f.estado] ? f.estado : "all"]);
  const r = await db().query<{ number: string; first_name: string | null; last_name: string | null; party: number; ymd: string; hm: string; status: string; detail: string | null; area: string; hoy: string; late: number | null; sent_mins: number; occ: string | null; needs: string[]; nota: string | null; chg: boolean; prop: Propuesta | null }>(
    `select o.number, u.first_name, u.last_name, o.party_size as party, (o.scheduled_at at time zone c.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hm,
            o.status, o.status_detail as detail, coalesce(o.details->>'area', 'salon') as area, (now() at time zone c.timezone)::date::text as hoy, (o.details->>'late')::int as late,
            floor(extract(epoch from now() - o.sent_at) / 60)::int as sent_mins, o.details->>'occ' as occ, coalesce(o.details->'needs', '[]'::jsonb) as needs, o.customer_note as nota,
            exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open') as chg,
            (select p.proposed from change_proposals p where p.operation_id = o.id and ${PROP_VIVA} order by p.id desc limit 1) as prop
       from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id where o.kind = 'table' and ${w.join(" and ")}
      order by ${f ? "o.id desc" : "o.scheduled_at"} limit ${f ? 31 : 200}`, v);
  const filas: FilaMesa[] = r.rows.map((x) => {
    const st = estadoMesa(x.status, x.detail), dia = Math.round((Date.parse(x.ymd) - Date.parse(x.hoy)) / 864e5), h = hm2m(x.hm);
    const cuando: Bi = dia === 0 ? { es: "Hoy", en: "Today" } : dia === 1 ? { es: "Mañana", en: "Tomorrow" } : fechaCorta(x.ymd);
    const per: Bi = { es: `${x.party} ${x.party === 1 ? "persona" : "personas"}`, en: `${x.party} ${x.party === 1 ? "guest" : "guests"}` };
    const ar = AREAS[x.area] ?? AREAS.salon!, prop = x.prop ? { ymd: x.prop.ymd ?? x.ymd, h: hm2m(x.prop.at) } : null, pc = prop ? fechaCorta(prop.ymd) : null;
    return { numero: x.number, who: [x.first_name, x.last_name ? `${x.last_name[0]}.` : ""].filter(Boolean).join(" ") || "—", p: x.party, ymd: x.ymd, h, dia, area: x.area, st, tarde: x.late,
      hace: x.sent_mins, occ: x.occ, needs: x.needs, nota: soloLectura() ? null : x.nota, chg: x.chg, prop, // la nota es para el restaurante: en la vista del equipo no sale
      s: { es: `${cuando.es} · ${hora(h)} · ${per.es} · ${ar.es}${x.late ? ` · llega ${x.late} min tarde` : ""}${prop ? ` · propusiste ${pc!.es}, ${hora(prop.h)}` : ""}`, en: `${cuando.en} · ${hora(h)} · ${per.en} · ${ar.en}${x.late ? ` · ${x.late} min late` : ""}${prop ? ` · you proposed ${pc!.en}, ${hora(prop.h)}` : ""}` } };
  });
  // Cuentas por filtro (con la misma búsqueda), para los chips de Clientes.
  let cuentas: Record<FiltroMesa, number> | null = null;
  if (f) {
    const vc: unknown[] = [negocio], wc = ["o.business_id = $1"];
    if (busca) { vc.push(`%${busca.toLowerCase()}%`); wc.push(`(lower(o.number) like $2 or lower(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')) like $2)`); }
    const k = (await db().query<Record<FiltroMesa, number>>(
      `select ${(Object.keys(FILTRO_MESA) as FiltroMesa[]).map((z) => `count(*) filter (where ${FILTRO_MESA[z]})::int as "${z}"`).join(", ")}
         from operations o join users u on u.id = o.user_id where o.kind = 'table' and ${wc.join(" and ")}`, vc)).rows[0]!;
    cuentas = k;
  }
  return { filas: filas.slice(0, f ? 30 : 200), mas: f && r.rows.length > 30 ? filas[29]!.numero : null, cuentas, total: cuentas ? cuentas.all : filas.length };
}
export async function mesaDetalle(negocio: string, numero: string) {
  const v = await rsvDe(null, numero, negocio);
  if (!v) return null;
  const ev = await db().query<{ kind: string; at: string; quien: string | null; note: Bi | null }>(
    `select /* pantalla */ e.kind, to_char(e.at at time zone c.timezone, 'HH24:MI') as at, e.note,
            case when e.actor in ('member', 'business') then (select coalesce(nullif(u.first_name, ''), 'Alguien') from users u where u.id = uuid_o_nulo(e.actor_id)) end as quien
       from operation_events e join operations o on o.id = e.operation_id join cities c on c.id = o.city_id where o.number = $1 order by e.at, e.id`, [numero]);
  const T: Record<string, (q: string | null, n: Bi | null) => Bi> = {
    sent: () => ({ es: "Llegó por To’Latino", en: "Came in through To’Latino" }),
    accepted: (q) => (q ? { es: `Confirmada por ${q}`, en: `Confirmed by ${q}` } : { es: "Confirmada al instante", en: "Confirmed instantly" }),
    declined: (q) => ({ es: `Sin mesa${q ? ` · ${q}` : ""}`, en: `No table${q ? ` · ${q}` : ""}` }),
    change_proposed: (_q, n) => n ?? { es: "Propusiste otra hora", en: "You proposed another time" },
    proposal_accepted: () => ({ es: "El cliente aceptó la hora propuesta", en: "The client accepted the proposed time" }),
    proposal_declined: () => ({ es: "El cliente no tomó la hora propuesta", en: "The client didn't take the proposed time" }),
    changed: () => ({ es: "El cliente cambió la solicitud", en: "The client changed the request" }),
    change_requested: () => ({ es: "El cliente pidió un cambio", en: "The client asked for a change" }),
    change_accepted: (q, n) => n ?? (q ? { es: `Cambio aceptado por ${q}`, en: `Change accepted by ${q}` } : { es: "Cambio aceptado", en: "Change accepted" }),
    change_declined: (q) => ({ es: `Cambio no se pudo${q ? ` · ${q}` : ""}`, en: `Change declined${q ? ` · ${q}` : ""}` }),
    change_withdrawn: (_q, n) => n ?? { es: "Retiraste la otra hora", en: "You withdrew the other time" },
    alt_expired: (_q, n) => n ?? { es: "El cliente no contestó la otra hora", en: "The client did not answer the other time" },
    change_expired: () => ({ es: "El cambio no se contestó a tiempo", en: "The change got no reply in time" }),
    late: (_q, n) => n ?? { es: "Llega tarde", en: "Running late" },
    seated: () => ({ es: "Llegaron · en su mesa", en: "Arrived · seated" }),
    noshow: () => ({ es: "No llegaron · queda en su historial", en: "No-show · noted on their history" }),
    left: () => ({ es: "Se fueron · mesa libre", en: "Left · table free" }),
    expired: () => ({ es: "Nadie contestó a tiempo", en: "No reply in time" }),
    cancelled: (_q, n) => n ?? { es: "La canceló el cliente", en: "Cancelled by the client" },
  };
  // 9n-2 · El historial de este cliente CON ESTE NEGOCIO (L271): cuántas veces no llegó y cuántas sí en el último año. Solo lo del propio negocio: lo de otros
  // negocios es de ellos (privacidad); el Super Admin ve el panorama completo en Usuarios 360°.
  const h = (await db().query<{ nos: number; vino: number }>(
    `select count(*) filter (where status = 'done' and status_detail = 'noshow')::int as nos, count(*) filter (where status = 'done' and coalesce(status_detail, '') <> 'noshow')::int as vino
       from operations where business_id = $1 and kind = 'table' and user_id = (select user_id from operations where number = $2 and kind = 'table') and number <> $2 and sent_at > now() - interval '365 days'`, [negocio, numero])).rows[0];
  return { ...v, nota: soloLectura() ? null : v.nota, historial: { nos: h?.nos ?? 0, vino: h?.vino ?? 0 }, salidas: await salidasMesa(negocio, numero), tl: ev.rows.map((e) => ({ t: (T[e.kind] ?? (() => e.note ?? { es: e.kind, en: e.kind }))(e.quien, e.note), at: hora(hm2m(e.at)) })) };
}

/* Cuántas solicitudes esperan respuesta del negocio (pestañas de Clientes). */
export async function mesasPendientes(negocio: string) {
  await vencerMesas({ negocio });
  return (await db().query<{ n: number }>(`select count(*)::int as n from operations o where o.business_id = $1 and o.kind = 'table' and (o.status = 'pending' or (o.status = 'confirmed' and exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open')))`, [negocio])).rows[0]?.n ?? 0;
}

/* ── Ajustes (Panel › Lo que vendes › Reservaciones) ── */
export async function rsvAjustes(negocio: string) {
  const x = await contexto(db(), negocio);
  if (!x) return null;
  const blk = await bloqueos(db(), x, x.hoy, fecha(x.hoy, 60));
  const hoyR = await db().query<{ n: number; p: number }>(
    `select count(*)::int as n, coalesce(sum(party_size), 0)::int as p from operations o join cities c on c.id = o.city_id
      where o.business_id = $1 and o.kind = 'table' and o.status in ('pending', 'confirmed', 'change_proposed') and coalesce(o.status_detail, '') <> 'noshow'
        and (o.scheduled_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date`, [negocio]);
  return { s: x.s, on: x.mods.includes("rsv"), admOff: x.off.rsv?.reason ?? null, pro: x.plan === "pro", hoy: x.hoy, dow: x.dow, now: x.now, cerradoHoy: x.cerradoHoy,
    abiertos: Object.entries(x.horas).filter(([, r]) => r.length).map(([k]) => Number(k)),
    // Por día de la semana: la hora en que abre y la última en que cierra (minutos), para avisar si un turno no cabe.
    horas: Object.fromEntries(Object.entries(x.horas).filter(([, r]) => r.length).map(([k, r]) => [k, [Math.min(...r.map((z) => z[0])), Math.max(...r.map((z) => z[1]))]])) as Record<string, [number, number]>,
    blk: blk.map((b) => ({ ...b, dia: Math.round((Date.parse(b.day) - Date.parse(x.hoy)) / 864e5) })), hoyN: hoyR.rows[0]?.n ?? 0, hoyP: hoyR.rows[0]?.p ?? 0 };
}
/* ── 9t · La pantalla «no pudo»: «Avísame si se libera» (lib/mesa-espera.ts) y «Otros restaurantes con mesa» ── */

/* El motor de un restaurante para varias preguntas seguidas (el barrido de la lista de espera): el contexto una vez, lo ocupado y los bloqueos una vez
   por día. `ocupar` suma una retención recién guardada para que la siguiente persona de la fila no reciba la misma mesa. Usar dentro de la
   transacción con el candado del restaurante (pg_advisory_xact_lock 'mesa:' || negocio), como rsvRetener. null = no toma reservaciones en línea. */
export type EstadoHora = "libre" | "llena" | "no";
export async function motorMesa(c: Q, negocio: string) {
  const x = await contexto(c, negocio);
  if (!x || x.plan !== "pro" || !x.mods.includes("rsv") || x.off.rsv || !areasOn(x.s).length) return null;
  const dias = new Map<string, { occ: Ocupa[]; blk: { day: string; period: string; area: string }[] }>();
  const cargar = async (ymd: string) => {
    let L = dias.get(ymd);
    if (!L) { L = { occ: await ocupacion(c, x, ymd), blk: await bloqueos(c, x, ymd, ymd) }; dias.set(ymd, L); }
    return L;
  };
  const diaDe = (ymd: string) => dia(x, Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5));
  return {
    x,
    /* «libre» (con el área), «llena» (se puede pedir esa hora pero no hay mesa) o «no» (ya no se puede pedir: pasó, cerrado, fuera de horario). */
    async estado(ymd: string, h: number, p: number, area: string): Promise<{ st: EstadoHora; area: string }> {
      const d = diaDe(ymd);
      if (!reservable(x, d, h, p)) return { st: "no", area: "" };
      const L = await cargar(ymd), ar = areaLibre(x, d, h, p, area && AREAS[area] ? area : "", L.occ, L.blk);
      return ar ? { st: "libre", area: ar } : { st: "llena", area: "" };
    },
    ocupar(ymd: string, h: number, p: number, area: string) { dias.get(ymd)?.occ.push({ start: h, party: p, area, dur: x.s.dur }); },
  };
}

/* «Otros restaurantes con mesa» (prototipo rsvStVals.others): los de la MISMA ciudad y la MISMA categoría (un restaurante lleno ofrece otros
   restaurantes, nunca un karaoke o un bar de noche, que también toman mesa: 19 nov, rsv9t lo cazó) que toman reservaciones en línea (activos, Pro, con
   Reservaciones encendido y sin pausa de To'Latino), con mesa ese día para ese grupo; de cada uno, la hora libre más cercana a la pedida. El
   servidor decide con el mismo motor que «Elegir hora». Sin N+1: hasta 24 candidatos, los más cercanos, en 6 lecturas en total; salen hasta 5. */
export type OtroConMesa = { id: string; nombre: string; foto: string | null; r: string | null; mi: number | null; sub: string | null; i: number; h: number };
export const OTROS_TOPE = 5, OTROS_CANDIDATOS = 24;
/* `desde`: el punto desde donde mide la persona (Ciudad que estás viendo); si es de otra ciudad, la distancia se mide desde el restaurante que no pudo. */
export async function otrosConMesa(negocio: string, ymd: string, h: number, p: number, desde: { lat: number; lng: number; ciudad: string } | null, lang: Lang): Promise<OtroConMesa[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !(p >= 1 && p <= 40) || !(h >= 0 && h < 1440)) return [];
  const ok = (n: number, a: number) => Number.isFinite(n) && Math.abs(n) <= a;
  const pt = desde && ok(desde.lat, 90) && ok(desde.lng, 180) ? desde : null;
  const r = await db().query<FilaCtx & { r: string | null; mi: number | null; sub: string | null; url: string | null }>(
    `with o as (select city_id, category_id, case when $2::float8 is null or $5::text is distinct from city_id then geo_publico else st_setsrid(st_makepoint($3::float8, $2::float8), 4326)::geography end as g
                from businesses where id = $1)
     select ${COLS_CTX}, st.rating_avg::text as r,
            case when b.geo_publico is null or o.g is null then null else round((st_distance(b.geo_publico, o.g) / 1609.34)::numeric, 1)::float end as mi,
            (select sc.name->>$4 from subcategorias_vivas sc where sc.id = any(b.subcategory_ids) order by array_position(b.subcategory_ids, sc.id) limit 1) as sub,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as url
       from o join businesses b on b.city_id = o.city_id join cities ci on ci.id = b.city_id join business_stats_cache st on st.business_id = b.id
       left join reservation_settings rs on rs.business_id = b.id
      where b.id <> $1 and b.category_id = o.category_id and b.status = 'active' and st.plan = 'pro' and 'rsv' = any(b.modules_on) and not (coalesce(b.modules_off, '{}'::jsonb) ? 'rsv')
      order by b.geo_publico <-> o.g nulls last, b.id limit ${OTROS_CANDIDATOS}`, [negocio, pt?.lat ?? null, pt?.lng ?? null, lang === "en" ? "en" : "es", pt?.ciudad ?? null]);
  if (!r.rows.length) return [];
  const ids = r.rows.map((b) => b.id), hoy = r.rows[0]!.hoy;
  const [hrs, de, occ, blk] = await Promise.all([
    db().query<{ b: string; weekday: number; open: boolean; ranges: [string, string][] }>(`select business_id as b, weekday, open, ranges from business_hours where business_id = any($1::text[]) and module = ''`, [ids]),
    diasEspecialesVarios(db(), ids, hoy, 60),
    db().query<{ b: string; hm: string; party: number; area: string; dur: number }>(
      `select o.business_id as b, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hm, o.party_size as party, coalesce(o.details->>'area', 'salon') as area,
              coalesce(o.duration_min, rs.dur_min, 90) as dur
         from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id left join reservation_settings rs on rs.business_id = o.business_id
        where o.business_id = any($1::text[]) and o.kind = 'table' and o.status in ('pending', 'confirmed') and coalesce(o.status_detail, '') <> 'done'
          and (o.scheduled_at at time zone ci.timezone)::date = $2::date
       union all
       select o.business_id, p.proposed->>'at', o.party_size, coalesce(p.proposed->>'area', o.details->>'area', 'salon'), coalesce(o.duration_min, rs.dur_min, 90)
         from operations o join change_proposals p on p.operation_id = o.id join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id left join reservation_settings rs on rs.business_id = o.business_id
        where o.business_id = any($1::text[]) and ${PROP_VIVA} and ${PROP_DIA("ci.timezone")} = $2::date::text
       union all
       select h.business_id, to_char(h.starts_at at time zone ci.timezone, 'HH24:MI'), h.party_size, h.area, coalesce(rs.dur_min, 90)
         from reservation_holds h join businesses b on b.id = h.business_id join cities ci on ci.id = b.city_id left join reservation_settings rs on rs.business_id = h.business_id
        where h.business_id = any($1::text[]) and h.expires_at > now() and (h.starts_at at time zone ci.timezone)::date = $2::date`, [ids, ymd]),
    db().query<{ b: string; day: string; period: string; area: string }>(
      `select business_id as b, day::text, period, area from reservation_blocks where business_id = any($1::text[]) and removed_at is null and day = $2::date`, [ids, ymd]),
  ]);
  const out: OtroConMesa[] = [];
  for (const b of r.rows) {
    if (out.length >= OTROS_TOPE) break;
    const x = armarCtx(b, hrs.rows.filter((z) => z.b === b.id), de.get(b.id) ?? { esp: [], temporadas: [], cerradoHasta: null });
    if (!areasOn(x.s).length) continue;
    const i = Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5), d = dia(x, i);
    if (i < 0 || !d.abierto || p > maxGrupo(x.s)) continue;
    const O = occ.rows.filter((z) => z.b === b.id).map((z) => ({ start: hm2m(z.hm), party: z.party, area: z.area, dur: z.dur })), B = blk.rows.filter((z) => z.b === b.id);
    let mejor: number | null = null;
    for (const k of Object.keys(TURNOS)) {
      const pr = x.s.periods[k];
      if (!pr?.on) continue;
      for (let t = pr.f; t <= pr.t; t += 30) {
        if (i === 0 && t < x.now + 60) continue;
        if (mejor !== null && Math.abs(t - h) >= Math.abs(mejor - h)) continue;
        if (areaLibre(x, d, t, p, "", O, B)) mejor = t;
      }
    }
    if (mejor === null) continue;
    out.push({ id: b.id, nombre: b.name, foto: b.url ? foto(b.url, 200) : null, r: b.r, mi: b.mi, sub: b.sub, i, h: mejor });
  }
  return out;
}

export { FABRICA as AJUSTES_FABRICA, tablasDe, total as totalMesas, SZ as TAMANOS };
