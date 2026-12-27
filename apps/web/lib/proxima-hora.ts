import "server-only";
import { fecha, horaL, huecos } from "./citas";
import { DIAS_S, filtroHoy, prepararSP } from "./citas-salud";
import { mesLleno } from "./citas-tope";
import { citasSinTope } from "./plan";
import { db } from "./db";
import { CONTROL_OK, CON_PRECIO_CATALOGO } from "./visible-publico";

/* S-2 · «Consulta hoy · 4 PM» en la tarjeta de una oficina: sale de su agenda, con el MISMO motor que reserva (prepararSP y huecos), nunca de un texto
   escrito a mano. Sin hora libre en 14 días, sin citas en línea o sin nada que reservar, la etiqueta no sale.
   category_attrs.prox = { at, dia, calc }: a qué hora deja de valer la etiqueta, el día en que se escribió y cuándo se calculó. Quien tiene una etiqueta y no tiene
   «prox» la puso el negocio (o la semilla: «Sin cita», «Tarjetas listas en 24 h») y no se toca. */
type Bi = { es: string; en: string };
type CatProxima = "NEG-PRO" | "NEG-SALUD";
export const CATS_PROXIMA: CatProxima[] = ["NEG-PRO", "NEG-SALUD"];
const DOW: [string, string][] = [["domingo", "Sunday"], ["lunes", "Monday"], ["martes", "Tuesday"], ["miércoles", "Wednesday"], ["jueves", "Thursday"], ["viernes", "Friday"], ["sábado", "Saturday"]];
const MES: [string, string][] = [["ene", "Jan"], ["feb", "Feb"], ["mar", "Mar"], ["abr", "Apr"], ["may", "May"], ["jun", "Jun"], ["jul", "Jul"], ["ago", "Aug"], ["sep", "Sep"], ["oct", "Oct"], ["nov", "Nov"], ["dic", "Dec"]];
export function etiquetaProxima(ymd: string, i: number, m: number, consulta: boolean): Bi {
  const h = horaL(m).replace(":00", ""), d = new Date(`${ymd}T12:00:00Z`), [de, dn] = DOW[d.getUTCDay()]!, [me, mn] = MES[d.getUTCMonth()]!, n = d.getUTCDate();
  const [es, en] = i === 0 ? ["hoy", "today"] : i === 1 ? ["mañana", "tomorrow"] : i < 7 ? [de, dn] : [`${de.slice(0, 3)} ${n} ${me}`, `${dn.slice(0, 3)} ${mn} ${n}`];
  return { es: `${consulta ? "Consulta" : "Cita"} ${es} · ${h}`, en: `${consulta ? "Consult" : "Appointment"} ${en} · ${h}` };
}

/* La próxima hora libre de su consulta (o, si no tiene, de su primer servicio con cita). Si a ese nadie lo puede tomar, el siguiente: lo mismo que ofrece la ficha. */
export async function proximaHora(negocio: string, cat: CatProxima = "NEG-PRO"): Promise<{ i: number; ymd: string; m: number; consulta: boolean; vence: number } | null> {
  const c = db();
  const S = (await c.query<{ id: string; k: string }>(
    `select i.id::text, coalesce(i.svc_kind, 'cons') as k from items i where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
        and coalesce(i.svc_kind, 'cons') <> 'walk' and ${CONTROL_OK("i")} and ${CON_PRECIO_CATALOGO("i")}
      order by (coalesce(i.svc_kind, 'cons') = 'cons') desc, i.sort, i.id limit 12`, [negocio])).rows;
  let s = S[0], P: Awaited<ReturnType<typeof prepararSP>> = null;
  if (cat === "NEG-SALUD") { // DO-4 · un consultorio que no toma pacientes nuevos o no puede recibir citas no promete una hora en la tarjeta
    const h = (await c.query<{ v: boolean }>(`select new_patients as v from health_settings where business_id = $1`, [negocio])).rows[0];
    if (h?.v === false || !(await (await import("./partes-vivas")).puedeEmpezarNuevo({ negocio })).ok) return null;
  }
  for (const z of S) { s = z; P = await prepararSP(c, negocio, z.id, "any", cat); if (P?.cand.length) break; }
  if (!s || !P || !P.cand.length || !P.x.mods.includes("citas") || P.x.off.citas || P.x.off.svc) return null;
  if (P.x.plan !== "pro" && !citasSinTope(cat) && (await mesLleno(negocio, P.x.mes))) return null; // Doctores no tiene tope de citas (GL) · el mismo tope del mes que aplica al pedirla
  const dur = Math.max(15, P.s.dur);
  for (let i = 0; i < DIAS_S; i++) {
    const h = huecos(P.x, P.cand, i, dur, 0, P.occ).filter(filtroHoy(P.x, i, false)).find((z) => z.free);
    if (h) return { i, ymd: fecha(P.x.hoy, i), m: h.m, consulta: s.k === "cons", vence: h.m - 60 };
  }
  return null;
}

/* La etiqueta es algo calculado, no un cambio del negocio: no mueve su updated_at (tolatino.solo_doc, 0020). Si lo moviera, el barrido se llamaría a sí mismo cada minuto. */
const SIN_MOVER = "(select set_config('tolatino.solo_doc', 'on', true) as v offset 0) solo";
export async function recalcularProxima(negocio: string) {
  // La marca se toma antes de leer la agenda, con 5 s de margen: lo que cambie mientras se calcula lo ve el barrido siguiente.
  const b0 = (await db().query<{ c: CatProxima; t: string }>(`select category_id as c, (now() - interval '5 seconds')::text as t from businesses where id = $1`, [negocio])).rows[0], cat = b0?.c ?? "NEG-PRO";
  const p = await proximaHora(negocio, cat), t = p ? etiquetaProxima(p.ymd, p.i, p.m, p.consulta) : null;
  await db().query(
    `update businesses b set category_attrs = coalesce(b.category_attrs, '{}'::jsonb)
        || jsonb_build_object('tarjeta', (coalesce(b.category_attrs->'tarjeta', '{}'::jsonb) - 'eta') || case when $2::jsonb is null then '{}'::jsonb else jsonb_build_object('eta', $2::jsonb) end)
        || jsonb_build_object('prox', jsonb_build_object('calc', $6::timestamptz, 'dia', (now() at time zone ci.timezone)::date, 'at', case when $3::date is null then null else ($3::date + make_interval(mins => $4::int)) at time zone ci.timezone end)),
        filter_values = array_remove(coalesce(b.filter_values, '{}'), 'hoy') || case when $5::boolean then array['hoy'] else '{}'::text[] end
       from cities ci, ${SIN_MOVER} where solo.v = 'on' and ci.id = b.city_id and b.id = $1 and (b.category_attrs->'tarjeta'->'eta' is null or b.category_attrs ? 'prox')`,
    [negocio, t ? JSON.stringify(t) : null, p?.ymd ?? null, p?.vence ?? 0, p?.i === 0, b0?.t ?? null]); // el filtro «Cita hoy» dice lo mismo que la tarjeta
}

/* El barrido (cada minuto): quien nunca se calculó, quien cambió de día o ya no llega a esa hora, quien tuvo un movimiento en su agenda o cambió algo suyo (cerrar por hoy, horario,
   pausa, «no tomo pacientes nuevos», su equipo), y todos cada hora (servicios, precios, licencias). Quien apagó sus citas entra mientras tenga puesta una etiqueta de aquí: se le quita. Por lotes, del más viejo al más nuevo. */
export async function barrerProximaHora(): Promise<number> {
  const L = (await db().query<{ id: string }>(
    `select b.id from businesses b join cities ci on ci.id = b.city_id cross join lateral (select b.category_attrs->'prox' as p, (b.category_attrs->'prox'->>'calc')::timestamptz as calc) x
      where b.category_id = any($1::text[]) and b.status = 'active' and ('citas' = any(b.modules_on) or b.category_attrs->'tarjeta' ? 'eta' and b.category_attrs ? 'prox')
        and (case when x.p is null then b.category_attrs->'tarjeta'->'eta' is null
             else x.calc < now() - interval '1 hour' or not 'citas' = any(b.modules_on) or (x.p->>'at')::timestamptz <= now() or (x.p->>'dia')::date <> (now() at time zone ci.timezone)::date
                  or exists (select 1 from operations o where o.business_id = b.id and o.kind = 'appointment' and o.updated_at > x.calc)
                  or b.updated_at > x.calc or exists (select 1 from health_settings h where h.business_id = b.id and h.updated_at > x.calc) or exists (select 1 from booking_policies y where y.business_id = b.id and y.updated_at > x.calc)
                  or exists (select 1 from business_members m where m.business_id = b.id and m.updated_at > x.calc) end)
      order by x.calc nulls first limit 200`, [CATS_PROXIMA])).rows;
  for (const x of L) {
    try { await recalcularProxima(x.id); }
    catch (e) { // uno que falla no frena a los demás: pierde su etiqueta (nunca una hora vieja) y vuelve a la cola en una hora
      console.error("proximaHora", x.id, e);
      await db().query(`update businesses set category_attrs = category_attrs || jsonb_build_object('tarjeta', coalesce(category_attrs->'tarjeta', '{}'::jsonb) - 'eta', 'prox', jsonb_build_object('calc', now(), 'dia', (now() at time zone (select timezone from cities ci where ci.id = businesses.city_id))::date, 'at', null)), filter_values = array_remove(filter_values, 'hoy')
        from ${SIN_MOVER} where solo.v = 'on' and id = $1 and (category_attrs->'tarjeta'->'eta' is null or category_attrs ? 'prox')`, [x.id]);
    }
  }
  return L.length;
}
