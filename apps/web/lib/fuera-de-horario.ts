import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { pausaPorEstafa } from "./ayuda-estafa";
import { MARCA_VIVA } from "./cita-por-asignar";
import { CATS_CITA, contexto, hm2m, trabaja, type Turno } from "./citas";
import { tx } from "./db";
import { enteroONulo } from "./llave-sql";
import { primerNombre } from "./nombre";
import { horarioMesas } from "./reservas";
import { CON_CUPO } from "./visitas-inm-comun";

/* 24 dic (CIT-3 y Belleza pieza A; docs/diseno/plan/cierre-con-citas.md y belleza-cierre.md) · Las reservas vivas que un cambio del negocio deja sin resolver: citas, mesas y visitas.
   · Por el horario: lo que ya no cabe. «Cabe» lo contesta la misma cuenta con la que cada motor ofrece horas (citas.ts › trabaja, reservas.ts › horarioMesas y, en las visitas, negocio_rangos_dia
     y negocio_dia_cerrado). Se mira la hora de la reserva y la que está propuesta.
   · Sueltas: su persona ya no está, no recibe citas o no hace ese servicio; el servicio se quitó o se ocultó; el módulo se apagó o To'Latino lo pausó; el negocio se ocultó, se suspendió, se cerró o
     cambió de categoría o de forma de trabajar.
   · guardarMirando (y mirandoEn, dentro de una transacción ya abierta): la ÚNICA puerta para escribir algo de eso. Con los candados de citas, mesas y visitas en ese orden, mira antes y después, guarda
     SIEMPRE y devuelve lo que quedó dentro. Guardar nunca toca una reserva: anota las sueltas nuevas como «por decidir» (booking_decisions, 0619) y se decide después, una por una (lib/cierre-citas.ts).
   · Lo del horario y la cita a nombre de quien ya no está se calculan siempre (también las de antes); lo demás sale en Hoy mientras su fila siga por decidir.
   · «La atiendo igual» del horario (details.igual) va atada a esa hora y a esa causa: si cambia una de las dos, se vuelve a preguntar.
   Fuera: urgencias, lo que ya empezó y la pausa por posible estafa, que tiene su propio camino. Guardián horarioMiraDentro. Pruebas: fuera-de-horario.cjs y nada-suelto.cjs (pruebas/e2e). */
type Bi = { es: string; en: string };
export type Motor = "cita" | "mesa" | "visita";
export type Fuera = {
  id: string; numero: string; motor: Motor;
  st: "pend" | "seg" | "ok";                 // sin contestar · el paciente elige por su seguro · confirmada
  cual: "hora" | "tuya" | "suya";            // qué quedó fuera: su hora · la que propuso el negocio · la que pidió la persona
  ymd: string; m: number; dur: number; mid: string | null;
  quien: string; que: Bi | null; personas: number | null;
  dep: number;                               // centavos del cliente de por medio (retenidos, o cobrados sin devolver)
  espera: boolean;                           // el negocio ya propuso otra hora que sí cabe: falta la respuesta
  igual: boolean;                            // «La atiendo igual», para esta hora y esta causa
  causa: string; clave: string;
  tipo: Tipo;                                // por qué quedó suelta
  det: Record<string, unknown>; buf: number;
  abierta: "business" | "customer" | null;   // el cambio de hora sin contestar
  sinFicha: boolean;                         // quien la tiene ya no sale en el equipo: una confirmada no puede aceptar otra hora (citas-flujo › sigueLibre); se pasa o se cancela
  reclamo: boolean;                          // tiene una ayuda abierta: no se decide aquí
  error: Bi | null;                          // la última decisión que no se pudo cumplir, y por qué
};
/* De la más estricta a la más suave: de una reserva con varias causas se enseña la primera. */
export const TIPOS = ["ida", "quitado", "nohace", "norecibe", "cerrado", "categoria", "pausa", "apagada", "oculto", "modelo", "hora"] as const;
export type Tipo = (typeof TIPOS)[number];
/* Las que se calculan siempre; las demás, mientras su fila siga por decidir. */
const SIEMPRE = new Set<Tipo>(["hora", "ida"]);
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

type Fila = {
  id: string; numero: string; kind: "appointment" | "table" | "visit"; status: string; detail: string | null; det: Record<string, unknown>; mid: string | null; dur: number; buf: number; personas: number | null; reclamo: boolean;
  futura: boolean; ymd: string; m: number; cliente: string | null; dep: number; side: "business" | "customer" | null; prop: Record<string, unknown> | null;
};
const FILAS = `select o.id::text, o.number as numero, o.kind, o.status, o.status_detail as detail, o.details as det, o.member_id::text as mid, o.duration_min as dur, coalesce(o.buffer_min, 0) as buf, o.party_size as personas, o.scheduled_at > now() as futura,
       (o.scheduled_at at time zone ci.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone ci.timezone) * 60 + extract(minute from o.scheduled_at at time zone ci.timezone))::int as m, u.first_name as cliente,
       coalesce((select sum(case when p.status = 'held' then coalesce(nullif(p.held_cents, 0), p.amount_cents) else cobro_queda(p.id) end) from payments p where p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')), 0)::int as dep,
       exists (select 1 from help_requests h where h.operation_id = o.id and h.status in ('open', 'escalated')) as reclamo, pr.side, pr.proposed as prop
  from operations o join cities ci on ci.id = o.city_id join users u on u.id = o.user_id
  left join lateral (select p.side, p.proposed from change_proposals p where p.operation_id = o.id and p.kind = 'time' and p.status = 'open' and (p.respond_by is null or p.respond_by > now()) order by p.id desc limit 1) pr on true
 where o.business_id = $1 and o.kind in ('appointment', 'table', 'visit') and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') in ('', 'seg')
   and o.scheduled_at > now() - interval '60 days' and not coalesce((o.details->>'emer')::boolean, false)
 order by o.scheduled_at, o.id`;

/* La hora propuesta, con la forma de cada motor. Una mesa propuesta sin día es del mismo día. */
function propuesta(f: Fila): { ymd: string; m: number; area?: string; mid?: string } | null {
  const p = f.prop as { ymd?: string; m?: number; at?: string; dia?: string; min?: number; area?: string; member?: string | null } | null;
  if (!p) return null;
  if (f.kind === "appointment") return p.ymd && p.m != null ? { ymd: p.ymd, m: Number(p.m), mid: (f.side === "business" && p.member) || undefined } : null;
  if (f.kind === "table") return p.at ? { ymd: p.ymd ?? f.ymd, m: hm2m(p.at), area: p.area } : null;
  return p.dia && p.min != null ? { ymd: p.dia, m: Number(p.min) } : null;
}
type Cabe = (f: Fila, ymd: string, m: number, area?: string, con?: string | null) => { cabe: boolean; causa: string };

async function cuentas(c: PoolClient, negocio: string, L: Fila[]): Promise<Record<Fila["kind"], Cabe>> {
  const b = (await c.query<{ hoy: string; hoyNo: boolean; temp: string | null }>(
    `select (now() at time zone ci.timezone)::date::text as hoy,
            coalesce(b.closed_on = (now() at time zone ci.timezone)::date, false) as "hoyNo", case when b.temp_closed_until > now() then (b.temp_closed_until at time zone ci.timezone)::date::text end as temp
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [negocio])).rows[0]!;
  const S = (await c.query<{ k: string; a: string; z: string; season: boolean }>(`select concat_ws('|', kind, date_from, date_to, closed, ranges) as k, date_from::text as a, date_to::text as z, kind = 'season' as season from special_hours where business_id = $1 and status = 'active' and (kind = 'season' or date_to >= $2::date) order by special_hours.id`, [negocio, b.hoy])).rows;
  const W = new Map((await c.query<{ d: number; t: string }>(`select weekday as d, case when open then ranges::text else '[]' end as t from business_hours where business_id = $1 and module = ''`, [negocio])).rows.map((r) => [r.d, r.t]));
  const dow = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();
  // La causa: todo lo que decide ese día, por lo que dice y no por su número de fila (la vista previa se deshace y se vuelve a escribir). Con el mismo cierre dos veces es la misma; con otro encima, otra.
  const causa = (ymd: string, ...mas: unknown[]) => md5(JSON.stringify([S.filter((s) => s.season || (s.a <= ymd && ymd <= s.z)).map((s) => s.k).sort(), b.temp && ymd <= b.temp ? b.temp : 0, b.hoyNo && ymd === b.hoy, W.get(dow(ymd)) ?? "[]", ...mas]));

  const citas = L.some((f) => f.kind === "appointment") ? await contexto(c, negocio, CATS_CITA, { loAceptado: true }, 400) : null;
  const G = new Map(citas ? (await c.query<{ id: string } & Turno>(`select id::text, same_as_business_hours as mismo, weekly_schedule as wk from business_members where business_id = $1 and status = 'active'`, [negocio])).rows.map((p) => [p.id, p]) : []);
  const mesas = L.some((f) => f.kind === "table") ? await horarioMesas(c, negocio) : null;
  const dias = [...new Set(L.filter((f) => f.kind === "visit").flatMap((f) => [f.ymd, propuesta(f)?.ymd ?? f.ymd]))];
  const V = new Map(dias.length ? (await c.query<{ d: string; cerrado: boolean; r: [string, string][] }>(`select d::text as d, negocio_dia_cerrado($1, d) as cerrado, negocio_rangos_dia($1, d) as r from unnest($2::date[]) d`, [negocio, dias])).rows.map((r) => [r.d, r]) : []);
  return {
    appointment(f, ymd, m, _area, con) {
      if (!citas) return { cabe: true, causa: "" }; // su categoría ya no trabaja con citas: no hay horario que mirar
      const mid = con ?? f.mid, p = (mid ? G.get(mid) : null) ?? { mismo: true, wk: null }, i = Math.round((Date.parse(ymd) - Date.parse(b.hoy)) / 864e5);
      return { cabe: trabaja(citas, p, i, m, f.dur ?? 30), causa: causa(ymd, p.mismo ? 0 : p.wk?.[dow(ymd)] ?? null) };
    },
    table(f, ymd, m, area) {
      if (!mesas) return { cabe: true, causa: "" };
      const r = mesas(ymd, m, f.dur, area ?? String(f.det.area ?? "salon"));
      return { cabe: r.cabe, causa: causa(ymd, r.causa) };
    },
    visit(f, ymd, m) {
      const v = V.get(ymd), cupo = CON_CUPO.includes(String(f.det.what ?? "visita")), cerrado = !!v?.cerrado || (b.hoyNo && ymd === b.hoy);
      // Con cupo, el negocio puso esa fecha a mano: solo un día cerrado entero la deja fuera. Las demás, una hora entera dentro del horario.
      const cabe = !cerrado && (cupo || (v?.r ?? []).some(([a, z]) => { const A = hm2m(a), Z = hm2m(z); return m >= A && m + 60 <= (Z <= A ? 1440 : Z); }));
      return { cabe, causa: causa(ymd) };
    },
  };
}

/* Por qué una reserva quedó suelta, aparte del horario. Cada causa dice con qué se compara: si vuelve a pasar después de arreglarse, se pregunta otra vez. */
type Persona = { st: string; saliendo: boolean; visible: boolean; recibe: boolean };
type Suelta = { tipo: Exclude<Tipo, "hora">; causa: string };
const CATS: Record<Fila["kind"], readonly string[]> = { appointment: CATS_CITA, table: ["NEG-FOOD"], visit: ["NEG-INMUEBLE", "NEG-DEALER"] };
async function sueltas(c: PoolClient, negocio: string, L: Fila[]): Promise<{ de: (f: Fila) => Suelta[]; sinFicha: (f: Fila) => boolean }> {
  const b = (await c.query<{ mods: string[]; off: Record<string, { reason?: string; ciudad?: boolean; at?: string } | undefined> | null; st: string; desde: string; cat: string; model: string | null }>(
    `select modules_on as mods, modules_off as off, status as st, coalesce(extract(epoch from status_at)::bigint::text, '') as desde, category_id as cat, svc_model as model from businesses where id = $1`, [negocio])).rows[0]!;
  const conCitas = L.some((f) => f.kind === "appointment"), svcs = [...new Set(L.map((f) => (f.kind === "appointment" ? enteroONulo(f.det.svcId) : null)).filter((x) => x != null).map(String))];
  const G = new Map<string, Persona>(conCitas ? (await c.query<{ id: string } & Persona>(
    `select id::text, status as st, leaving is not null as saliendo, show_on_page and hidden_by_admin is null as visible, takes_bookings and show_on_page and hidden_by_admin is null as recibe from business_members where business_id = $1`, [negocio])).rows.map((p) => [p.id, p]) : []);
  const I = new Map(svcs.length ? (await c.query<{ id: string; quitado: string | null; sell: boolean }>(`select id::text, extract(epoch from removed_at)::bigint::text as quitado, sell from items where business_id = $1 and id = any($2::bigint[])`, [negocio, svcs])).rows.map((x) => [x.id, x]) : []);
  const H = new Map<string, Set<string>>();
  if (svcs.length) for (const h of (await c.query<{ i: string; m: string }>(`select s.item_id::text as i, s.member_id::text as m from staff_services s where s.item_id = any($1::bigint[]) and ${MARCA_VIVA}`, [svcs])).rows) H.set(h.i, (H.get(h.i) ?? new Set()).add(h.m));
  const off = (k: string) => { const p = b.off?.[k]; return p && !pausaPorEstafa(p.reason) ? `${k}:${p.at ?? ""}` : null; };
  return { sinFicha: (f) => { const p = f.mid ? G.get(f.mid) : null; return !!f.mid && f.kind === "appointment" && !(p?.st === "active" && p.visible); }, de: (f) => {
    const out: Suelta[] = [], mas = (tipo: Suelta["tipo"], ...x: unknown[]) => { out.push({ tipo, causa: md5(JSON.stringify([tipo, ...x])) }); };
    if (f.kind === "appointment") {
      const p = f.mid ? G.get(f.mid) : null, svc = enteroONulo(f.det.svcId), it = svc == null ? null : I.get(String(svc)), hacen = svc == null ? null : H.get(String(svc));
      if (f.mid && (!p || p.st !== "active" || p.saliendo)) mas("ida", f.mid);
      else if (f.mid && !p!.recibe) mas("norecibe", f.mid);
      if (it?.quitado) mas("quitado", svc, it.quitado); else if (it && !it.sell) mas("oculto", svc);
      if (f.mid && hacen?.size && !hacen.has(f.mid)) mas("nohace", svc, f.mid);
      if (b.model === "chair") mas("modelo", "chair"); else mas("modelo", "emp");
    }
    const mod = f.kind === "table" ? "rsv" : "citas", pausa = off(mod) ?? (f.kind === "table" ? null : off("svc"));
    if (f.kind !== "visit" && !b.mods.includes(mod)) mas("apagada", mod);
    if (pausa) mas("pausa", pausa);
    if (!["active", "temp_closed", "draft"].includes(b.st)) mas("cerrado", b.st, b.desde);
    if (!CATS[f.kind].includes(b.cat)) mas("categoria", b.cat);
    return out;
  } };
}

/* Todo lo que cada reserva viva tiene sin resolver ahora: una fila por causa. Dentro de una transacción; declara al negocio como quien lee los cobros. */
async function mirar(c: PoolClient, negocio: string): Promise<Fuera[]> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { negocio });
  const L = (await c.query<Fila>(FILAS, [negocio])).rows;
  if (!L.length) return [];
  const K = await cuentas(c, negocio, L), S = await sueltas(c, negocio, L), out: Fuera[] = [];
  for (const f of L) {
    const cuenta = K[f.kind], p = propuesta(f), conf = f.status === "confirmed", igual = f.det.igual as { ymd?: string; m?: number; causa?: string } | undefined;
    // Con la propuesta del negocio en una solicitud, la hora pedida ya quedó libre: solo cuenta la propuesta.
    const suHora = f.status !== "change_proposed" && f.futura ? cuenta(f, f.ymd, f.m) : null, otra = p ? cuenta(f, p.ymd, p.m, p.area, f.prop?.member as string | undefined) : null; // la hora pedida, con el horario de la persona pedida
    const tuya = f.side !== "customer";
    const cual = suHora && !suHora.cabe ? "hora" as const : otra && !otra.cabe ? (tuya ? "tuya" as const : "suya" as const) : null;
    const svc = f.det.svc as Bi | undefined, item = f.det.item as Bi | undefined, reservado = ["salud", "pro"].includes(String(f.det.rubro ?? "")); // en lo delicado, sin el servicio
    const base = {
      id: f.id, numero: f.numero, motor: f.kind === "appointment" ? "cita" as const : f.kind === "table" ? "mesa" as const : "visita" as const, st: f.detail === "seg" ? "seg" as const : conf ? "ok" as const : "pend" as const,
      dur: f.dur ?? 60, buf: f.buf, mid: f.mid, quien: primerNombre(f.cliente ?? "") || "", que: reservado ? null : svc?.es ? { es: svc.es, en: svc.en || svc.es } : item?.es ? { es: item.es, en: item.en || item.es } : null,
      personas: f.kind === "table" ? f.personas : null, dep: f.dep, det: f.det, sinFicha: S.sinFicha(f), abierta: f.side, reclamo: f.reclamo, error: null,
    };
    const X = f.futura || (f.status === "change_proposed" && p) ? S.de(f) : [], ida = X.some((x) => x.tipo === "ida");
    for (const x of X) {
      const h = f.status === "change_proposed" && p ? { ymd: p.ymd, m: p.m, cual: "tuya" as const } : { ymd: f.ymd, m: f.m, cual: "hora" as const };
      // La espera: el negocio ya le propuso otra hora con alguien que sí puede (o, si lo que falta no es la persona, cualquiera que cabe).
      const espera = tuya && !!p && !!otra?.cabe && !["cerrado", "categoria", "pausa", "apagada", "modelo"].includes(x.tipo) && (!["ida", "norecibe", "nohace"].includes(x.tipo) || (!!p.mid && p.mid !== f.mid));
      out.push({ ...base, tipo: x.tipo, ...h, espera, igual: false, causa: x.causa, clave: `${f.id}:${x.tipo}:${h.ymd}:${h.m}:${x.causa}` });
    }
    if (!cual || ida) continue; // de quien ya no está, el horario del negocio no dice nada: eso ya la deja suelta
    const h = cual === "hora" ? { ymd: f.ymd, m: f.m, causa: suHora!.causa } : { ymd: p!.ymd, m: p!.m, causa: otra!.causa };
    out.push({ ...base, tipo: "hora", cual, ymd: h.ymd, m: h.m, espera: cual === "hora" && !!otra?.cabe && tuya, igual: !!igual && igual.ymd === h.ymd && igual.m === h.m && igual.causa === h.causa, causa: h.causa, clave: `${f.id}:${cual}:${h.ymd}:${h.m}:${h.causa}` });
  }
  return out;
}
/* Una fila por reserva: la causa más estricta (y antes la que todavía pide algo). */
function unaPorReserva(L: Fuera[]): Fuera[] {
  const peso = (x: Fuera) => TIPOS.indexOf(x.tipo) + (x.igual ? 100 : 0), M = new Map<string, Fuera>();
  for (const x of L) { const y = M.get(x.id); if (!y || peso(x) < peso(y)) M.set(x.id, x); }
  return [...M.values()].sort((a, b) => a.ymd.localeCompare(b.ymd) || a.m - b.m || Number(a.id) - Number(b.id));
}

/* Lo que sale en Hoy: el horario y quien ya no está, siempre; lo demás, lo que sigue por decidir. También las del horario que el negocio dijo que atiende igual (`igual`). */
export async function fueraDeHorario(c: PoolClient, negocio: string): Promise<Fuera[]> {
  const L = await mirar(c, negocio);
  if (!L.length) return [];
  const D = new Map((await c.query<{ op: string; clave: string; hecha: boolean; error: Bi | null }>(
    `select operation_id::text as op, clave, done_at is not null as hecha, error from booking_decisions where operation_id = any($1::bigint[])`, [[...new Set(L.map((x) => x.id))]])).rows.map((d) => [`${d.op}|${d.clave}`, d]));
  return unaPorReserva(L.filter((x) => { const d = D.get(`${x.id}|${x.clave}`); return SIEMPRE.has(x.tipo) || (!!d && !d.hecha); }).map((x) => ({ ...x, error: D.get(`${x.id}|${x.clave}`)?.error ?? null })));
}

/* Regla 5 · No se confirma a nombre de quien ya no está. null: puede. Dentro de la transacción que confirma, con la cita bloqueada. */
export async function frenoPersona(c: Pick<PoolClient, "query">, negocio: string, numero: string): Promise<Bi | null> {
  const r = (await c.query<{ ida: boolean }>(`select m.status <> 'active' or m.leaving is not null as ida from operations o join business_members m on m.id = o.member_id where o.business_id = $1 and o.number = $2 and o.kind = 'appointment'`, [negocio, numero])).rows[0];
  return r?.ida ? { es: "Quien tiene esta cita ya no está en tu equipo. Pásala a otra persona antes de confirmarla.", en: "Whoever has this booking is no longer on your team. Hand it over before you confirm it." } : null;
}

/* Los candados de los tres motores, siempre en este orden. */
export async function candados(c: PoolClient, negocio: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
  await c.query(`select pg_advisory_xact_lock(hashtext('ver:' || $1))`, [negocio]);
}
export type Guardado<T> = { r: T; dentro: Fuera[] };
/* Dentro de una transacción ya abierta (la del Super Admin). Lo que ya pedía una salida antes del cambio no cuenta. */
export async function mirandoEn<T>(c: PoolClient, negocio: string, escribir: () => Promise<T>): Promise<Guardado<T>> {
  await candados(c, negocio);
  const K = (x: Fuera) => (x.tipo === "hora" ? `${x.id}:${x.cual}:${x.ymd}:${x.m}` : x.clave), antes = new Set((await mirar(c, negocio)).filter((x) => !x.igual).map(K));
  const r = await escribir();
  const nuevas = (await mirar(c, negocio)).filter((x) => !x.igual && !antes.has(K(x))), anotar = nuevas.filter((x) => !SIEMPRE.has(x.tipo));
  if (anotar.length) await c.query(
    `insert into booking_decisions (business_id, operation_id, clave, tipo) select $1::text, x.id::bigint, x.clave, x.tipo from unnest($2::text[], $3::text[], $4::text[]) as x(id, clave, tipo)
     on conflict (operation_id, clave) do update set what = null, member_id = null, target = null, reason = null, by_user = null, can_pay = false, created_at = now(), decided_at = null, done_at = null, error = null, tries = 0, next_at = null`,
    [negocio, anotar.map((x) => x.id), anotar.map((x) => x.clave), anotar.map((x) => x.tipo)]);
  return { r, dentro: unaPorReserva(nuevas) };
}
export async function guardarMirando<T>(negocio: string, escribir: (c: PoolClient) => Promise<T>): Promise<Guardado<T>> {
  return tx((c) => mirandoEn(c, negocio, () => escribir(c)));
}
