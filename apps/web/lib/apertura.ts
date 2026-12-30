import "server-only";
import type { PoolClient } from "pg";
import { esAlcoholSql } from "./alcohol-comun";
import { cfgSql } from "./config";
import { diasEspeciales, rangosDia, type Rango, type Semana } from "./dias-especiales";
import type { EntregaPlan, ModoEncargo, PlanEncargo } from "./encargos";
import { FRANJA_MIN, horasDeEntrega, horasDeRecogida, horaTexto, masDias } from "./encargos-comun";
import { diaReal } from "./fecha-real";
import { PEDIDO_MIN } from "./plazo-negocio";
import { CONTROL_OK } from "./visible-publico";

/* F-1 (KZ; plan docs/diseno/plan/fogon-f1.md) · Pedir para la próxima apertura con el local cerrado. Es un pedido normal para otro día: vive como un encargo de clase 'apertura' (1390)
   para heredar su cobro al aceptar, su cancelación y no salir en Cocina antes de su día, con sus propias fechas, topes, plazo e inventario.
   El servidor decide todo, con el reloj de la ciudad del negocio:
   - qué días: del horario y los días especiales de ESE día; «próxima apertura» es el primero que todavía recibe pedidos. Hoy nunca: es el pedido de siempre;
   - hasta cuándo: el cierre se cuenta desde la apertura de ese día. Sin gracia: un segundo después ya no;
   - cuándo contesta: 24 horas y 10 minutos con el local abierto (plazo_negocio), nunca después de empezar la preparación ni de lo que dura la retención;
   - los topes y el inventario los cierra la base, con candado. Guardián pedidoParaOtroDia. */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi; item?: string; fecha?: true; paraHoy?: true /* «Próxima apertura» y todavía se puede pedir para hoy: se ofrece al cerrar */ };
const no = (es: string, en: string, x: Partial<Omit<No, "ok" | "msg">> = {}): No => ({ ok: false, msg: { es, en }, ...x });
const HM = /^([01]\d|2[0-3]):[03]0$/, ID = /^\d{1,18}$/;

export type AjustesApertura = { on: boolean; ciudad: boolean; pausado: string | null /* el equipo lo pausó en este negocio: su motivo */; dias: number; cierreMin: number; capDia: number | null; capMedia: number | null; tz: string; hoy: string };
export async function ajustesApertura(c: Q, negocio: string): Promise<AjustesApertura | null> {
  const r = (await c.query<Omit<AjustesApertura, "on">>(
    `select flag_en_ciudad('comida.proxima_apertura', b.city_id) as ciudad, b.modules_off->'otrodia'->>'reason' as pausado, coalesce(s.dias, 0)::int as dias, coalesce(s.cierre_min, 0)::int as "cierreMin", s.cap_dia::int as "capDia", s.cap_media::int as "capMedia",
            ci.timezone as tz, (now() at time zone ci.timezone)::date::text as hoy
       from businesses b join cities ci on ci.id = b.city_id left join apertura_settings s on s.business_id = b.id where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-FOOD'`, [negocio])).rows[0];
  return r ? { ...r, on: r.ciudad && r.pausado == null && r.dias > 0 } : null;
}

export type LineaApertura = { item: string; q: number };
/* prep: minutos de preparación (los del negocio más los del plato que más tarda). entrega: null = recoger. */
export type PideApertura = { negocio: string; lineas: LineaApertura[]; prep: number; entrega: EntregaPlan | null; hoyPuede: boolean };
export type HoraApertura = { h: string; llena: boolean; cancela: string /* pared: hasta cuándo se cancela gratis */ };
export type DiaApertura = { fecha: string; abre: string; cierra: string /* pared: hasta cuándo se pide */; horas: HoraApertura[]; lleno: boolean };
type Hora = { d: string; m: number; cancela: Date; prep: Date; para: Date; cierra: string; abre: string; hasta: string };

/* Las horas en pie de cada día, sin topes. Se calculan todas en una consulta: la hora que ese día no existe (cambio de hora) no sale. */
async function horas(c: Q, a: AjustesApertura, x: PideApertura, avs: { d: number[]; f: number; t: number }[], desdeDia: string | null, solo: string | null): Promise<Hora[]> {
  const H = (await c.query<Semana[number]>(`select weekday, open, ranges from business_hours where business_id = $1 and module = ''`, [x.negocio])).rows;
  const techo = (await c.query<{ n: number }>(`select ${cfgSql("apertura_dias_max")}::int as n`)).rows[0]!.n, hasta = Math.min(techo, a.dias === 1 ? techo : a.dias);
  const E = await diasEspeciales(c as Parameters<typeof diasEspeciales>[0], x.negocio, masDias(a.hoy, -1), hasta + 2);
  const hm = (t: string) => { const [h = 0, m = 0] = t.split(":").map(Number); return h * 60 + m; };
  const viaje = x.entrega?.viaje ?? 0, D: string[] = [], M: number[] = [], A: number[] = [];
  for (let i = 1; i <= hasta; i++) {
    const f = masDias(a.hoy, i);
    if ((solo && f !== solo) || (desdeDia && f < desdeDia)) continue;
    const hoyR = rangosDia(H, E, f), ayerR = rangosDia(H, E, masDias(f, -1)), dow = new Date(`${f}T12:00:00Z`).getUTCDay();
    const de = (h: Rango[], y: Rango[]) => (x.entrega ? horasDeEntrega(h, y, viaje, x.entrega.margen) : horasDeRecogida(h, y));
    // La madrugada de un horario que cruza la medianoche es de la apertura del día anterior: su cierre se cuenta desde allí.
    const cola = new Set(de([], ayerR)), min = (R: Rango[]) => Math.min(...R.map(([z]) => hm(z)));
    for (const m of de(hoyR, ayerR)) {
      if (!avs.every((v) => v.d.includes(dow) && m - viaje >= v.f && m < v.t)) continue;
      D.push(f); M.push(m); A.push(cola.has(m) ? min(ayerR.filter(([s, z]) => hm(z) <= hm(s))) - 1440 : min(hoyR));
    }
  }
  if (!D.length) return [];
  return (await c.query<Hora>(
    `with z as materialized (select vence as contesta from plazo_negocio($4, now(), ${PEDIDO_MIN}))
     select x.d::text as d, x.m, t.para, t.prep, least(t.cierra, t.prep) as cancela, to_char(t.cierra at time zone $5, 'YYYY-MM-DD HH24:MI') as cierra, to_char(t.abre at time zone $5, 'YYYY-MM-DD HH24:MI') as abre, to_char(least(t.cierra, t.prep) at time zone $5, 'YYYY-MM-DD HH24:MI') as hasta
       from z, unnest($1::date[], $2::int[], $3::int[]) x(d, m, a), lateral (select x.d + make_interval(mins => x.m) as loc) l,
            lateral (select l.loc at time zone $5 as para, (l.loc at time zone $5) - make_interval(mins => $6::int + $7::int) as prep, (x.d + make_interval(mins => x.a)) at time zone $5 as abre,
                            (x.d + make_interval(mins => x.a - $8::int)) at time zone $5 as cierra) t
      where t.para at time zone $5 = l.loc and clock_timestamp() < t.cierra and z.contesta <= least(t.prep, cita_tope_envio(now()))
        and ($9::int = 0 or ((l.loc + make_interval(mins => $9::int)) at time zone $5) at time zone $5 = l.loc + make_interval(mins => $9::int))
      order by x.d, x.m`, [D, M, A, x.negocio, a.tz, x.prep, viaje, a.cierreMin, x.entrega ? FRANJA_MIN : 0])).rows;
}

/* Lo que llevan ese día y cada hora (los vivos de esta clase): las mismas cuentas que repite la base al guardar. */
async function conTopes(c: Q, a: AjustesApertura, negocio: string, L: Hora[]): Promise<DiaApertura[]> {
  const dias = [...new Set(L.map((x) => x.d))];
  const usadosD = a.capDia == null || !dias.length ? new Map<string, number>() : new Map((await c.query<{ d: string; n: number }>(`select d::text as d, aperturas_del_dia($1, d) as n from unnest($2::date[]) d`, [negocio, dias])).rows.map((x) => [x.d, x.n]));
  const usadosH = a.capMedia == null || !dias.length ? new Map<number, number>() : new Map((await c.query<{ t: Date; n: number }>(
    `select o.scheduled_at as t, count(*)::int as n from operation_encargos e join operations o on o.id = e.operation_id where e.business_id = $1 and e.fecha = any($2::date[]) and e.clase = 'apertura'
        and (o.status in ('change_proposed', 'confirmed', 'done') or o.status = 'pending' and (o.respond_by is null or o.respond_by > clock_timestamp())) group by 1`, [negocio, dias])).rows.map((x) => [x.t.getTime(), x.n]));
  return dias.map((d) => {
    const h = L.filter((x) => x.d === d), lleno = a.capDia != null && (usadosD.get(d) ?? 0) >= a.capDia;
    const horas = h.map((x) => ({ h: horaTexto(x.m), cancela: x.hasta, llena: lleno || (a.capMedia != null && (usadosH.get(x.para.getTime()) ?? 0) >= a.capMedia) }));
    return { fecha: d, abre: h[0]!.abre, cierra: h.reduce((z, x) => (x.cierra > z ? x.cierra : z), h[0]!.cierra), horas, lleno: horas.every((x) => x.llena) };
  });
}

/* Los platos para ESE día: que se vendan, su canal, su horario propio y el inventario de su fecha (null = cualquier día). Lo «agotado por hoy» no cuenta para otro día. */
export type Plato = { id: string; nombre: Bi; av: { d: number[]; f: number; t: number } | null; vuelve: string | null; stk: string; left: number; par: number };
export async function platos(c: Q, negocio: string, lineas: LineaApertura[], entrega: boolean): Promise<{ ok: true; P: Plato[]; cuantos: Map<string, number> } | No> {
  const cuantos = new Map<string, number>();
  for (const l of lineas) {
    if (!ID.test(String(l?.item ?? "")) || !Number.isInteger(l.q) || l.q < 1) return no("Revisa tu pedido.", "Check your order.");
    cuantos.set(String(l.item), (cuantos.get(String(l.item)) ?? 0) + l.q);
  }
  const P = (await c.query<Plato & { vende: boolean; canal: boolean; alcohol: boolean }>(
    `select i.id::text, i.name as nombre, ${esAlcoholSql("i")} as alcohol, $3::text = any(i.channels) as canal, i.stock_mode as stk, coalesce(i.stock_left, 0)::int as left, coalesce(i.stock_par, 0)::int as par,
            (i.sell and ${CONTROL_OK("i")} and not i.in_store_only and i.status = 'live' and i.removed_at is null and coalesce(s.visible and s.removed_at is null, true)) as vende,
            case when i.avail = 'own' then i.av when i.avail = 'cat' and s.avail = 'own' then s.av end as av,
            case when not i.sold_out then null when i.sold_out_until = 'manual' or i.sold_out_at is null then 'nunca'
                 else ((i.sold_out_at at time zone ci.timezone)::date + case when i.sold_out_until = 'hoy' then 1 else coalesce(nullif((12 - extract(dow from i.sold_out_at at time zone ci.timezone)::int) % 7, 0), 7) end)::text end as vuelve
       from items i join businesses b on b.id = i.business_id join cities ci on ci.id = b.city_id left join item_sections s on s.id = i.section_id
      where i.business_id = $1 and i.id = any($2::bigint[])`, [negocio, [...cuantos.keys()], entrega ? "dlv" : "pick"])).rows;
  if (P.length !== cuantos.size) return no("Un plato de tu pedido ya no está en el menú. Revisa tu pedido.", "A dish in your order is no longer on the menu. Check your order.");
  for (const p of P) {
    const es = p.nombre.es, en = p.nombre.en || es;
    if (!p.vende || p.vuelve === "nunca") return no(`«${es}» no está disponible. Quítalo de tu pedido.`, `“${en}” is not available. Remove it from your order.`, { item: p.id });
    if (p.alcohol) return no(`«${es}» no se puede pedir para otro día.`, `“${en}” cannot be ordered for another day.`, { item: p.id });
    if (!p.canal) return no(entrega ? `«${es}» es solo para recoger.` : `«${es}» es solo a domicilio.`, entrega ? `“${en}” is pickup only.` : `“${en}” is delivery only.`, { item: p.id });
    if (p.stk === "qty" && p.left <= 0) return no(`«${es}» se agotó. Quítalo de tu pedido.`, `“${en}” is sold out. Remove it from your order.`, { item: p.id });
    if (p.stk === "qty" && p.left < cuantos.get(p.id)!) return no(`«${es}»: solo quedan ${p.left}.`, `“${en}”: only ${p.left} left.`, { item: p.id });
  }
  return { ok: true, P, cuantos };
}

export type FechasApertura = { ok: true; ajustes: AjustesApertura; dias: DiaApertura[] } | No;
const APAGADO = no("Este negocio no recibe pedidos para otro día.", "This business does not take orders for another day.");
/* Los días y las horas para ESTE carrito (vacío: los del negocio, para la ficha). */
export async function fechasApertura(c: Q, x: PideApertura, solo: string | null = null): Promise<FechasApertura> {
  const a = await ajustesApertura(c, x.negocio);
  if (!a?.on) return APAGADO;
  if (a.dias === 1 && x.hoyPuede) return { ...APAGADO, paraHoy: true };
  const r = await platos(c, x.negocio, x.lineas, !!x.entrega);
  if (!r.ok) return r;
  const vuelve = r.P.reduce<string | null>((z, p) => (p.vuelve && (!z || p.vuelve > z) ? p.vuelve : z), null);
  let L = await horas(c, a, x, r.P.flatMap((p) => (p.av && Array.isArray(p.av.d) ? [p.av] : [])), vuelve, a.dias === 1 ? null : solo);
  const delDia = r.P.filter((p) => p.stk === "day");
  if (delDia.length && L.length) {
    const inv = (h: Hora) => (h.m < 360 ? masDias(h.d, -1) : h.d); // el día del inventario cambia a las 6 AM
    const N = (await c.query<{ id: string; d: string; n: number }>(`select i::text as id, d::text as d, apartado_del_dia(i, d) as n from unnest($1::bigint[]) i, unnest($2::date[]) d`, [delDia.map((p) => p.id), [...new Set(L.map(inv))]])).rows;
    const nada = new Set(N.filter((n) => { const p = delDia.find((y) => y.id === n.id)!; return p.par - n.n < r.cuantos.get(n.id)!; }).map((n) => n.d));
    L = L.filter((h) => !nada.has(inv(h)));
  }
  let dias = await conTopes(c, a, x.negocio, L);
  // «Próxima apertura»: solo el primer día con sitio (si todos están llenos, el primero, dicho lleno).
  if (a.dias === 1) dias = [dias.find((d) => !d.lleno) ?? dias[0]].flatMap((d) => (d && (!solo || d.fecha === solo) ? [d] : []));
  return { ok: true, ajustes: a, dias };
}

export type PlanApertura = PlanEncargo & { clase: "apertura"; answerFrom: string | null };
/* En la transacción que crea el pedido, ANTES de retener la tarjeta: toma el candado del día (hasta el commit) y lo decide todo. */
export async function reservarApertura(c: PoolClient, x: PideApertura & { modo: ModoEncargo; fecha: unknown; hora: unknown; nLineas: number }): Promise<{ ok: true; plan: PlanApertura } | No> {
  if (typeof x.fecha !== "string" || !diaReal(x.fecha) || typeof x.hora !== "string" || !HM.test(x.hora)) return no("Elige el día y la hora.", "Pick the day and time.", { fecha: true });
  await c.query(`select encargo_candado($1, $2::date)`, [x.negocio, x.fecha]);
  const r = await fechasApertura(c, x, x.fecha);
  if (!r.ok) return r;
  const h = r.dias[0]?.horas.find((y) => y.h === x.hora);
  if (h && r.dias[0]!.lleno) return no("Ese día se llenó. Elige otro.", "That day is full. Pick another.", { fecha: true });
  if (h?.llena) return no("Esa hora se llenó. Elige otra.", "That time is full. Pick another.", { fecha: true });
  if (!h) return no("Ese día o esa hora ya no se puede. Elige otra.", "That day or time is no longer available. Pick another.", { fecha: true });
  const m = Number(x.hora.slice(0, 2)) * 60 + Number(x.hora.slice(3)), viaje = x.entrega?.viaje ?? 0;
  const y = (await horas(c, r.ajustes, x, [], null, x.fecha)).find((z) => z.m === m);
  if (!y) return no("Ese día o esa hora ya no se puede. Elige otra.", "That day or time is no longer available. Pick another.", { fecha: true });
  // El plazo y desde cuándo cuenta salen de la misma cuenta.
  const p = (await c.query<{ vence: Date; abre: Date | null }>(`select vence, abre from plazo_negocio($1, now(), ${PEDIDO_MIN}, least($2::timestamptz, cita_tope_envio(now())), now() + interval '24 hours')`, [x.negocio, y.prep])).rows[0]!;
  return { ok: true, plan: { clase: "apertura", negocio: x.negocio, modo: x.modo, fecha: x.fecha, hora: x.hora, lead: 0, efectivo: true, campos: Array.from({ length: x.nLineas }, () => []),
    para: y.para.toISOString(), listo: new Date(y.para.getTime() - viaje * 60_000).toISOString(), prepFrom: y.prep.toISOString(), cancelUntil: y.cancela.toISOString(), respondBy: p.vence.toISOString(), answerFrom: p.abre?.toISOString() ?? null } };
}
/* Después de guardar el encargo: el inventario, en orden de producto (dos pedidos a la vez no se traban). Vuelve solo al cerrarse el pedido (1390). */
export async function apartarApertura(c: PoolClient, opId: string, cuenta: Map<string, number>): Promise<void> {
  for (const [id, q] of [...cuenta].sort(([a], [b]) => (BigInt(a) < BigInt(b) ? -1 : 1))) await c.query(`select apartar_para_otro_dia($1::bigint, $2::bigint, $3::int)`, [opId, id, q]);
}
/* Lo que la base niega al guardar, dicho a la persona; null = otro error. */
export function errorApertura(e: unknown): (Bi & { fecha: boolean }) | null {
  const h = (e as { hint?: string } | null)?.hint;
  if (h === "apartado_agotado") return { es: "Algo de tu pedido se acaba de agotar. Revisa tu pedido.", en: "Something in your order just sold out. Check your order.", fecha: false };
  if (h === "apertura_apagada") return { ...APAGADO.msg, fecha: false };
  return null;
}
