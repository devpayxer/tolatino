import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { CATS_CITA, contexto, hm2m, trabaja, type Turno } from "./citas";
import { tx } from "./db";
import { primerNombre } from "./nombre";
import { horarioMesas } from "./reservas";

/* 24 dic (CIT-3; docs/diseno/plan/cierre-con-citas.md) · Las reservas vivas que ya no caben en el horario: citas, mesas y visitas. Se calcula siempre, no se guarda. «Cabe» lo contesta la
   misma cuenta con la que cada motor ofrece horas: citas.ts › trabaja, reservas.ts › horarioMesas y, en las visitas, negocio_rangos_dia y negocio_dia_cerrado.
   · Se mira la hora de la reserva y la que está propuesta (por el negocio o pedida por la persona).
   · guardarMirando: la ÚNICA puerta para escribir un horario desde la app. Dentro de la transacción que guarda, con los candados de citas, mesas y visitas en ese orden, mira antes y después: si
     el cambio deja reservas fuera y la pantalla no mandó la huella de TODAS ellas, no guarda nada y devuelve la lista. Guardar nunca toca una reserva.
   · «La atiendo igual» (details.igual) va atada a esa hora y a esa causa (el cierre o el horario de ese día): si cambia una de las dos, se vuelve a preguntar.
   Fuera: urgencias (van fuera de horario a propósito) y lo que ya empezó. Guardián horarioMiraDentro. Prueba: pruebas/e2e/fuera-de-horario.cjs. */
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
};
const md5 = (s: string) => createHash("md5").update(s).digest("hex");
export const huellaDe = (L: Fuera[]) => md5(L.map((x) => x.clave).sort().join("|"));

type Fila = {
  id: string; numero: string; kind: "appointment" | "table" | "visit"; status: string; detail: string | null; det: Record<string, unknown>; mid: string | null; dur: number; personas: number | null;
  futura: boolean; ymd: string; m: number; cliente: string | null; dep: number; side: "business" | "customer" | null; prop: Record<string, unknown> | null;
};
const FILAS = `select o.id::text, o.number as numero, o.kind, o.status, o.status_detail as detail, o.details as det, o.member_id::text as mid, o.duration_min as dur, o.party_size as personas, o.scheduled_at > now() as futura,
       (o.scheduled_at at time zone ci.timezone)::date::text as ymd, (extract(hour from o.scheduled_at at time zone ci.timezone) * 60 + extract(minute from o.scheduled_at at time zone ci.timezone))::int as m, u.first_name as cliente,
       coalesce((select sum(case when p.status = 'held' then coalesce(nullif(p.held_cents, 0), p.amount_cents) else cobro_queda(p.id) end) from payments p where p.operation_id = o.id and p.status in ('held', 'captured', 'partially_refunded')), 0)::int as dep,
       pr.side, pr.proposed as prop
  from operations o join cities ci on ci.id = o.city_id join users u on u.id = o.user_id
  left join lateral (select p.side, p.proposed from change_proposals p where p.operation_id = o.id and p.kind = 'time' and p.status = 'open' and (p.respond_by is null or p.respond_by > now()) order by p.id desc limit 1) pr on true
 where o.business_id = $1 and o.kind in ('appointment', 'table', 'visit') and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') in ('', 'seg')
   and o.scheduled_at > now() - interval '60 days' and not coalesce((o.details->>'emer')::boolean, false)
 order by o.scheduled_at, o.id`;

/* La hora propuesta, con la forma de cada motor. Una mesa propuesta sin día es del mismo día. */
function propuesta(f: Fila): { ymd: string; m: number; area?: string } | null {
  const p = f.prop as { ymd?: string; m?: number; at?: string; dia?: string; min?: number; area?: string } | null;
  if (!p) return null;
  if (f.kind === "appointment") return p.ymd && p.m != null ? { ymd: p.ymd, m: Number(p.m) } : null;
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
      const v = V.get(ymd), cupo = ["visita", "prueba"].includes(String(f.det.what ?? "visita")), cerrado = !!v?.cerrado || (b.hoyNo && ymd === b.hoy);
      // Con cupo, el negocio puso esa fecha a mano: solo un día cerrado entero la deja fuera. Las demás, una hora entera dentro del horario.
      const cabe = !cerrado && (cupo || (v?.r ?? []).some(([a, z]) => { const A = hm2m(a), Z = hm2m(z); return m >= A && m + 60 <= (Z <= A ? 1440 : Z); }));
      return { cabe, causa: causa(ymd) };
    },
  };
}

/* Todas las que quedaron fuera (también las que el negocio dijo que atiende igual: `igual`). Dentro de una transacción; declara al negocio como quien lee los cobros. */
export async function fueraDeHorario(c: PoolClient, negocio: string): Promise<Fuera[]> {
  await ponerAcceso(c, { negocio });
  const L = (await c.query<Fila>(FILAS, [negocio])).rows;
  if (!L.length) return [];
  const K = await cuentas(c, negocio, L);
  const out: Fuera[] = [];
  for (const f of L) {
    const cuenta = K[f.kind], p = propuesta(f), conf = f.status === "confirmed", igual = f.det.igual as { ymd?: string; m?: number; causa?: string } | undefined;
    // Con la propuesta del negocio en una solicitud, la hora pedida ya quedó libre: solo cuenta la propuesta.
    const suHora = f.status !== "change_proposed" && f.futura ? cuenta(f, f.ymd, f.m) : null, otra = p ? cuenta(f, p.ymd, p.m, p.area, f.prop?.member as string | undefined) : null; // la hora pedida, con el horario de la persona pedida
    const tuya = f.side !== "customer";
    const cual = suHora && !suHora.cabe ? "hora" as const : otra && !otra.cabe ? (tuya ? "tuya" as const : "suya" as const) : null;
    if (!cual) continue;
    const h = cual === "hora" ? { ymd: f.ymd, m: f.m, causa: suHora!.causa } : { ymd: p!.ymd, m: p!.m, causa: otra!.causa };
    const svc = f.det.svc as Bi | undefined, item = f.det.item as Bi | undefined, reservado = ["salud", "pro"].includes(String(f.det.rubro ?? "")); // en lo delicado, sin el servicio
    out.push({
      id: f.id, numero: f.numero, motor: f.kind === "appointment" ? "cita" : f.kind === "table" ? "mesa" : "visita", st: f.detail === "seg" ? "seg" : conf ? "ok" : "pend", cual, ymd: h.ymd, m: h.m, dur: f.dur ?? 60, mid: f.mid,
      quien: primerNombre(f.cliente ?? "") || "", que: reservado ? null : svc?.es ? { es: svc.es, en: svc.en || svc.es } : item?.es ? { es: item.es, en: item.en || item.es } : null, personas: f.kind === "table" ? f.personas : null, dep: f.dep,
      espera: cual === "hora" && !!otra?.cabe && tuya, igual: !!igual && igual.ymd === h.ymd && igual.m === h.m && igual.causa === h.causa, causa: h.causa, clave: `${f.id}:${cual}:${h.ymd}:${h.m}:${h.causa}`,
    });
  }
  return out;
}

/* Los candados de los tres motores, siempre en este orden. */
export async function candados(c: PoolClient, negocio: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  await c.query(`select pg_advisory_xact_lock(hashtext('mesa:' || $1))`, [negocio]);
  await c.query(`select pg_advisory_xact_lock(hashtext('ver:' || $1))`, [negocio]);
}
class HayDentro extends Error { constructor(readonly L: Fuera[]) { super("hay reservas dentro"); } }
export type Guardado<T> = { ok: true; r: T; dentro: number } | { ok: false; lista: Fuera[]; huella: string };
/* `huella`: la de la lista que la persona ya vio (con «Guardar y resolver después» o antes de resolver). Lo que ya estaba fuera antes del cambio no cuenta. */
export async function guardarMirando<T>(negocio: string, huella: string | null | undefined, escribir: (c: PoolClient) => Promise<T>): Promise<Guardado<T>> {
  try {
    return await tx(async (c) => {
      await candados(c, negocio);
      const antes = new Set((await fueraDeHorario(c, negocio)).map((x) => `${x.id}:${x.cual}:${x.ymd}:${x.m}`));
      const r = await escribir(c);
      const L = (await fueraDeHorario(c, negocio)).filter((x) => !antes.has(`${x.id}:${x.cual}:${x.ymd}:${x.m}`));
      if (L.length && huellaDe(L) !== huella) throw new HayDentro(L);
      return { ok: true as const, r, dentro: L.length };
    });
  } catch (e) {
    if (e instanceof HayDentro) return { ok: false, lista: e.L, huella: huellaDe(e.L) };
    throw e;
  }
}
