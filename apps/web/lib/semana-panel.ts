import "server-only";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { alergiasEnCocina } from "./alergia-pedido";
import { comision } from "./cobros";
import { db } from "./db";
import { NUEVE } from "./dieta";
import { fotosDeCatalogoOk, fotosPorAviso } from "./fotos-catalogo";
import { uuidONulo } from "./llave-sql";
import { notaLinea } from "./nota-linea";
import type { NoSemana } from "./semana";
import { decirRespuesta, devolverSemana } from "./semana-cobro";
import type { EstadoCaja, MotivoCaja, PeticionSemana } from "./semana-comun";
import { soloLectura } from "./vista-equipo";

/* C-10 (LM; base 1432) · Comida por semana, del lado de la cocina: su oferta, el menú de cada semana, quién está apuntado y qué cocinar. Comparado con Shef (la cocina publica su menú con fecha y tope) y
   Square (los planes con su estado de cobro). Lo personal de cada quien (su alergia) lo lee solo ese negocio, con su acceso; el equipo mirando el panel no lo recibe. */
type Bi = { es: string; en: string };
type R = { ok: true } | NoSemana;
const no = (es: string, en: string): NoSemana => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/;
const PARED = "'YYYY-MM-DD HH24:MI'";
const T = (x: unknown, max: number) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
const ent = (x: unknown, a: number, z: number): x is number => Number.isInteger(x) && (x as number) >= a && (x as number) <= z;
const NO_ES = no("Esa semana no existe.", "That week does not exist.");
const VIEJA = no("Esto ya cambió. Actualiza la pantalla.", "This already changed. Refresh the screen.");
/* Lo que la base niega (1432), dicho a la cocina; null = otro error. */
function errorPanel(e: unknown): NoSemana | null {
  const x = e as { hint?: string; detail?: string } | null, h = x?.hint;
  if (h === "semana_dia_fijo") return no("Con gente apuntada, el día y las horas no cambian: es lo que aceptaron.", "With people signed up, the day and times can’t change: it’s what they agreed to.");
  if (h === "semana_dias_usados") return no(`Hay gente apuntada al plan de ${x!.detail} platos: no lo puedes quitar.`, `People are signed up for the ${x!.detail}-meal plan: you can’t remove it.`);
  if (h === "semana_precio_ya") return no("Ya hay un cambio de precio en camino. Espera a que empiece para hacer otro.", "A price change is already on its way. Wait until it starts to make another.");
  if (h === "semana_menu_tarde") return no("El menú se publica al menos un día antes del cobro: a cada quien le avisamos con ese tiempo.", "Publish the menu at least a day before the charge: that’s how early we remind everyone.");
  if (h === "semana_sin_menu") return no("Falta completar el menú de la cocina: esos platos van a quien no escoge.", "The kitchen’s menu isn’t complete: those meals go to anyone who doesn’t choose.");
  if (h === "semana_plato_escogido") return no("Ese plato ya cuenta para alguien: no cambia de nombre ni de alergias, ni se quita.", "Someone is already counting on that meal: its name and allergies can’t change, and it can’t be removed.");
  if (h === "semana_publicada") return no("El menú ya está publicado: puedes agregar un plato, pero no cambiar lo que va a quien no escoge.", "The menu is already published: you can add a meal, but not change what goes to anyone who doesn’t choose.");
  if (h === "semana_tarde") return no("Ya pasó la hora de corte de esa semana.", "That week’s cutoff has passed.");
  if (h === "semana_peticion_ya") return no("Esa alergia cambió o ya se contestó. Actualiza la pantalla.", "That allergy changed or was already answered. Refresh the screen.");
  if (h === "semana_peticion_permiso") return no("La contesta quien atiende pedidos en este negocio.", "Someone who handles orders for this business has to answer it.");
  return h === "semana_paso" || h === "semana_plan" ? VIEJA : null;
}
const hacer = async <X extends { ok: true }>(de: string | { usuario: string }, f: (c: PoolClient) => Promise<X | NoSemana>): Promise<X | NoSemana> => { try { return await txAcceso(typeof de === "string" ? { negocio: de } : de, f); } catch (e) { if (e instanceof Corta) return e.no; const x = errorPanel(e); if (x) return x; throw e; } };
class Corta extends Error { constructor(readonly no: NoSemana) { super(no.msg.es); } }
const rastro = (c: Pick<PoolClient, "query">, por: string, accion: string, tipo: "semana_plan" | "semana" | "semana_cliente", id: string, city: string, antes: unknown, despues: unknown) => c.query(
  `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`, [por, accion, tipo, id, city, JSON.stringify(antes), JSON.stringify(despues)]);

/* Cuánto se queda To’Latino de una venta, para enseñar lo que recibe (la que se cobra sale de la regla de ese día: semana-cobro). */
const tasaDe = async () => { const x = await comision(db(), "ped", 10000); return (v: number) => Math.round((v * x) / 10000); };

/* ── Lo que ve ── */
export type PlanPanel = { id: string; clase: string; dias3: number | null; dias5: number | null; dias7: number | null; dow: number; desde: number; hasta: number; corte: number; antes: number; cupo: number; noAcepta: "sigue" | "termina"; precioDesde: string | null; activo: boolean };
export type SemanaFila = { id: string; dia: string; corte: string; cerrada: boolean; estado: "borrador" | "publicada" | "saltada" | "cancelada"; porque: "cocina" | "sin_menu" | "equipo" | null; publica: string; van: number; platos: number; cobradas: number; porCobrar: number; escogieron: number; faltan: number; venta: number; recibe: number };
export type GentePanel = { id: string; quien: string; dias: number; estado: "activo" | "pausa" | "detenido"; pausa: string | null; caja: EstadoCaja | null; motivo: MotivoCaja | null; falta: "alergia" | "menu" | null; peticion: PeticionSemana };
/* Una alergia que espera respuesta. v: la versión que se leyó; si la persona la cambia, esa respuesta ya no vale. */
export type AlergiaSemana = { id: string; v: number; quien: string; dias: number; alergenos: string[]; nota: string | null };
export type SemanaPanel = { ciudad: boolean; pausado: string | null; plan: PlanPanel | null; semanas: SemanaFila[]; gente: GentePanel[]; apuntados: number; alergias: AlergiaSemana[]; tasa: number /* por cada $100.00 */ };
const PLAN = `p.id::text, p.tax_class as clase, p.dias3_cents as dias3, p.dias5_cents as dias5, p.dias7_cents as dias7, p.recoge_dow as dow, p.recoge_desde as desde, p.recoge_hasta as hasta, p.corte_min as corte, p.antes_dias as antes, p.cupo, p.no_acepta as "noAcepta",
  case when p.precio_desde > (now() at time zone zona_ciudad(p.city_id))::date then p.precio_desde::text end as "precioDesde", p.activo`;
const QUIEN = `coalesce(nullif(u.first_name, ''), 'Cliente') || coalesce(' ' || nullif(left(coalesce(u.last_name, ''), 1), '') || '.', '')`;
const FILA = `select s.id::text, s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, s.corte <= now() as cerrada, s.estado, s.porque, to_char((s.corte - interval '24 hours') at time zone c.timezone, ${PARED}) as publica,
    count(x.id) filter (where x.estado in ('abierta', 'por_cobrar', 'cobrada'))::int as van, coalesce(sum(x.dias) filter (where x.estado in ('abierta', 'por_cobrar', 'cobrada')), 0)::int as platos, count(x.id) filter (where x.estado = 'cobrada' and not exists (select 1 from operations o where o.id = x.operation_id and o.status = 'cancelled'))::int as cobradas, count(x.id) filter (where x.estado = 'por_cobrar')::int as "porCobrar",
    count(x.id) filter (where x.estado = 'abierta' and exists (select 1 from semana_caja_platos z where z.caja_id = x.id and z.cantidad > 0))::int as escogieron, count(x.id) filter (where x.estado = 'abierta' and s.estado = 'publicada' and semana_falta(x.id) is not null)::int as faltan,
    coalesce(sum(x.cents) filter (where x.estado in ('abierta', 'por_cobrar', 'cobrada')), 0)::int as venta
  from semanas s join cities c on c.id = s.city_id left join semana_cajas x on x.semana_id = s.id and not (x.estado = 'abierta' and semana_peticion(x.cliente_id) is not distinct from 'rechazada')`; // a quien la cocina le dijo que no, no se le cuenta
/* persona: quien mira. Las alergias por contestar salen solo para quien atiende pedidos ahí, nunca para el equipo que mira el panel (la misma puerta que las de un pedido). */
export async function semanaPanel(negocio: string, persona: string | null): Promise<SemanaPanel | null> {
  const n = (await db().query<{ ciudad: boolean; pausado: string | null }>(`select flag_en_ciudad('comida.semana', city_id) as ciudad, modules_off->'semana'->>'reason' as pausado from businesses where id = $1 and category_id = 'NEG-FOOD'`, [negocio])).rows[0];
  if (!n) return null;
  const com = await tasaDe();
  return txAcceso({ negocio }, async (c) => {
    const plan = (await c.query<PlanPanel>(`select ${PLAN} from semana_planes p where p.business_id = $1 and p.retirado_at is null`, [negocio])).rows[0] ?? null;
    if (!plan) return { ...n, plan, semanas: [], gente: [], apuntados: 0, alergias: [], tasa: com(10000) };
    const semanas = (await c.query<Omit<SemanaFila, "recibe">>(`${FILA} where s.plan_id = $1::bigint and s.recoge_a > now() - interval '15 days' group by s.id, c.timezone order by s.recoge_on limit 12`, [plan.id])).rows.map((s) => ({ ...s, recibe: s.venta - com(s.venta) }));
    // De la próxima que todavía no se cobra: cómo va cada quien.
    const prox = semanas.find((s) => !s.cerrada && s.estado !== "saltada")?.id ?? null;
    const gente = (await c.query<GentePanel>(`select k.id::text, ${QUIEN} as quien, k.dias, k.estado, k.pausa_hasta::text as pausa, x.estado as caja, x.motivo, case when x.estado = 'abierta' and exists (select 1 from semanas s where s.id = x.semana_id and s.estado = 'publicada') then semana_falta(x.id) end as falta, semana_peticion(k.id) as peticion
        from semana_clientes k join users u on u.id = k.user_id left join semana_cajas x on x.cliente_id = k.id and x.semana_id = $2::bigint where k.plan_id = $1::bigint and k.estado <> 'terminado' order by (k.estado <> 'activo' or x.estado is distinct from 'abierta') desc, k.id limit 500`, [plan.id, prox])).rows;
    const alergias = soloLectura() || !uuidONulo(persona) ? [] : (await c.query<AlergiaSemana>(`select k.id::text, d.alergia_v as v, ${QUIEN} as quien, k.dias, coalesce(d.alergenos, '{}'::text[]) as alergenos, d.alergia_nota as nota
        from semana_datos d join semana_clientes k on k.id = d.cliente_id join users u on u.id = k.user_id where k.plan_id = $1::bigint and k.business_id = $2 and k.estado <> 'terminado' and semana_peticion(k.id) = 'pendiente' and atiende_pedidos(k.business_id, $3::uuid) order by k.id limit 100`, [plan.id, negocio, persona])).rows;
    return { ...n, plan, semanas, gente, alergias, apuntados: gente.length, tasa: com(10000) };
  });
}
export type PlatoPanel = { id: string; nombre: Bi; descr: Bi; foto: string | null; fotoId: string | null; alergenos: string[]; coc: number; van: number; fijo: boolean };
export type QuienRecoge = { caja: string; quien: string; dias: number; numero: string; estado: "por_recoger" | "recogido" | "no_recogido" | "devuelto"; alergenos: string[]; nota: string | null; platos: { nombre: Bi; n: number }[] };
export type UnaSemana = SemanaFila & { mensaje: string | null; lista: PlatoPanel[]; quien: QuienRecoge[]; anterior: string | null; necesita: number; desde: string; hasta: string };
/* persona: quien mira. Las alergias salen solo para quien atiende pedidos ahí (alergia-pedido › alergiasEnCocina); null = sin ellas. */
export async function unaSemana(negocio: string, id: string, persona: string | null): Promise<UnaSemana | null> {
  if (!ID.test(id)) return null;
  const com = await tasaDe();
  const r = await txAcceso({ negocio }, async (c) => {
    const s = (await c.query<Omit<SemanaFila, "recibe">>(`${FILA} where s.id = $1::bigint and s.business_id = $2 group by s.id, c.timezone`, [id, negocio])).rows[0];
    if (!s) return null;
    const x = (await c.query<{ mensaje: string | null; anterior: string | null; necesita: number; desde: string; hasta: string }>(
      `select s.mensaje, to_char(s.recoge_de at time zone c.timezone, 'HH24:MI') as desde, to_char(s.recoge_a at time zone c.timezone, 'HH24:MI') as hasta, (select q.id::text from semanas q where q.plan_id = s.plan_id and q.recoge_on < s.recoge_on and exists (select 1 from semana_platos z where z.semana_id = q.id and z.quitado_at is null) order by q.recoge_on desc limit 1) as anterior,
              greatest(case when p.dias3_cents is not null then 3 end, case when p.dias5_cents is not null then 5 end, case when p.dias7_cents is not null then 7 end, (select max(k.dias) from semana_clientes k where k.plan_id = p.id and k.estado <> 'terminado'))::int as necesita
         from semanas s join semana_planes p on p.id = s.plan_id join cities c on c.id = s.city_id where s.id = $1::bigint`, [id])).rows[0]!;
    // Cuántos de cada plato: después del corte, solo lo pagado (es lo que se cocina); antes, lo que cada quien escogió.
    const lista = (await c.query<PlatoPanel>(
      `select p.id::text, p.nombre, p.descr, m.url as foto, p.foto::text as "fotoId", coalesce(p.alergenos, '{}'::text[]) as alergenos, p.coc, case when s.corte <= now() then coalesce(v.pagados, 0) else coalesce(v.n, 0) end::int as van, s.estado = 'publicada' and (p.coc > 0 or coalesce(v.n, 0) > 0) as fijo
         from semana_platos p join semanas s on s.id = p.semana_id left join media m on m.id = p.foto left join (select z.plato_id, sum(z.cantidad) as n, sum(z.cantidad) filter (where x.estado = 'cobrada') as pagados from semana_caja_platos z join semana_cajas x on x.id = z.caja_id left join operations o on o.id = x.operation_id where x.semana_id = $1::bigint and x.estado in ('abierta', 'por_cobrar', 'cobrada') and o.status is distinct from 'cancelled' group by 1) v on v.plato_id = p.id
        where p.semana_id = $1::bigint and p.quitado_at is null order by p.sort, p.id`, [id])).rows;
    const quien = s.cerrada ? (await c.query<QuienRecoge>(
      `select x.id::text as caja, ${QUIEN} as quien, x.dias, o.number as numero, case when o.status = 'done' then 'recogido' when o.cancel_reason = 'no_recogido' then 'no_recogido' when o.status = 'cancelled' then 'devuelto' else 'por_recoger' end as estado,
              '{}'::text[] as alergenos, null::text as nota,
              coalesce((select jsonb_agg(jsonb_build_object('nombre', p.nombre, 'n', z.cantidad) order by p.sort, p.id) from semana_caja_platos z join semana_platos p on p.id = z.plato_id where z.caja_id = x.id and z.cantidad > 0), '[]'::jsonb) as platos
         from semana_cajas x join semana_clientes k on k.id = x.cliente_id join users u on u.id = k.user_id join operations o on o.id = x.operation_id where x.semana_id = $1::bigint and not ${YA_ERA_DE_OTRO("o.id", "$2")} order by (o.status = 'confirmed') desc, 2, x.id limit 500`, [id, negocio])).rows : [];
    return { ...s, ...x, recibe: s.venta - com(s.venta), lista, quien };
  });
  if (!r?.quien.length || !persona) return r;
  const A = await alergiasEnCocina(negocio, persona, r.quien.map((q) => q.numero));
  return { ...r, quien: r.quien.map((q) => { const a = A.get(q.numero); return a ? { ...q, alergenos: a.alergenos, nota: a.nota } : q; }) };
}

/* ── Los ajustes ── */
export type PlanIn = { clase: string; dias3: number | null; dias5: number | null; dias7: number | null; dow: number; desde: number; hasta: number; corte: number; antes: number; cupo: number; noAcepta: string; activo?: boolean };
export async function guardarPlan(negocio: string, por: string, x: PlanIn): Promise<{ ok: true; id: string } | NoSemana> {
  if (!x || typeof x !== "object") return VIEJA;
  const P = [x.dias3, x.dias5, x.dias7].map((v) => v ?? null);
  if (P.every((v) => v == null)) return no("Pon el precio de al menos un tamaño.", "Set the price of at least one size.");
  if (P.some((v) => v != null && !ent(v, 100, 100000))) return no("Cada precio va de $1 a $1,000.", "Each price goes from $1 to $1,000.");
  if (!["comida_preparada", "comida_casa", "exento"].includes(x.clase)) return no("Elige su impuesto.", "Choose its tax.");
  if (!ent(x.dow, 0, 6)) return no("Elige qué día recogen.", "Choose the pickup day.");
  if (!ent(x.desde, 0, 1439) || !ent(x.hasta, 1, 1440) || x.desde >= x.hasta) return no("Revisa las horas de recoger.", "Check the pickup hours.");
  if (!ent(x.corte, 0, 1439)) return no("Revisa la hora en que se cobra.", "Check the charge time.");
  if (!ent(x.antes, 1, 6)) return no("Se cobra de 1 a 6 días antes de recoger.", "It’s charged 1 to 6 days before pickup.");
  if (!ent(x.cupo, 1, 500)) return no("Las personas por semana van de 1 a 500.", "People per week go from 1 to 500.");
  if (x.noAcepta !== "sigue" && x.noAcepta !== "termina") return no("Elige qué pasa con quien no acepta un precio nuevo.", "Choose what happens to anyone who doesn’t accept a new price.");
  const r = await hacer(negocio, async (c): Promise<{ ok: true; id: string } | NoSemana> => {
    const n = (await c.query<{ city: string }>(`select city_id as city from businesses where id = $1 and category_id = 'NEG-FOOD' and flag_en_ciudad('comida.semana', city_id)`, [negocio])).rows[0];
    if (!n) return no("Todavía no está disponible en tu ciudad.", "It is not available in your city yet.");
    const v = (await c.query<PlanPanel>(`select ${PLAN} from semana_planes p where p.business_id = $1 and p.retirado_at is null for update of p`, [negocio])).rows[0];
    const V = [x.clase, ...P, x.dow, x.desde, x.hasta, x.corte, x.antes, x.cupo, x.noAcepta, x.activo !== false];
    const id = v ? v.id : (await c.query<{ id: string }>(`insert into semana_planes (business_id, city_id, tax_class, dias3_cents, dias5_cents, dias7_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo, no_acepta, activo) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id::text`, [negocio, n.city, ...V])).rows[0]!.id;
    if (v) await c.query(`update semana_planes set tax_class = $2, dias3_cents = $3, dias5_cents = $4, dias7_cents = $5, recoge_dow = $6, recoge_desde = $7, recoge_hasta = $8, corte_min = $9, antes_dias = $10, cupo = $11, no_acepta = $12, activo = $13 where id = $1::bigint`, [id, ...V]);
    if (!(await c.query<{ t: string | null }>(`select semana_tasa($1::bigint)::text as t`, [id])).rows[0]?.t) throw new Corta(no("Todavía no tenemos el impuesto de esa clase en tu ciudad. Escríbenos y lo ponemos.", "We don’t have the tax for that class in your city yet. Message us and we’ll set it."));
    const de = (y: { dias3: number | null; dias5: number | null; dias7: number | null; cupo: number; dow: number; activo?: boolean }) => ({ dias3: y.dias3 ?? null, dias5: y.dias5 ?? null, dias7: y.dias7 ?? null, cupo: y.cupo, dia: y.dow, activo: y.activo !== false });
    await rastro(c, por, v ? "semana.plan_cambiar" : "semana.plan_crear", "semana_plan", id, n.city, v ? de(v) : null, de(x));
    return { ok: true, id };
  });
  if (r.ok) await qAcceso({ sistema: "semana" }, `select semana_mover($1::bigint)`, [r.id]).then(() => qAcceso({ sistema: "semana" }, `select semana_abrir($1::bigint)`, [r.id]));
  return r;
}
/* «Dejar de ofrecer»: el plan de todos termina, con su aviso; lo ya cobrado se cocina igual. */
export async function dejarDeOfrecer(negocio: string, por: string): Promise<R> {
  return hacer(negocio, async (c): Promise<{ ok: true } | NoSemana> => {
    // La base termina el plan de todos en la misma transacción (semana_planes_retira).
    const p = (await c.query<{ id: string; city: string }>(`update semana_planes set retirado_at = now(), activo = false where business_id = $1 and retirado_at is null returning id::text, city_id as city`, [negocio])).rows[0];
    if (p) await rastro(c, por, "semana.plan_quitar", "semana_plan", p.id, p.city, null, null);
    return { ok: true };
  });
}

/* ── El menú de una semana ── Se guarda entero: lo que no viene, se quita. */
export type PlatoIn = { id: string | null; nombre: Bi; descr: Bi; foto: string | null /* la dirección de una foto suya */; alergenos: string[]; coc: number };
export async function guardarMenu(negocio: string, por: string, semana: string, L: PlatoIn[]): Promise<R> {
  if (!ID.test(semana) || !Array.isArray(L) || L.length > 20) return no("Hasta 20 platos por semana.", "Up to 20 meals per week.");
  const X: PlatoIn[] = [];
  for (const p of L) {
    const es = T(p?.nombre?.es, 60), en = T(p?.nombre?.en, 60) || es, des = T(p?.descr?.es, 120), den = T(p?.descr?.en, 120) || des;
    if (es.length < 2) return no("Ponle nombre a cada plato.", "Name every meal.");
    if (!ent(p.coc, 0, 7)) return no("Los que van a quien no escoge son de 0 a 7.", "What goes to anyone who doesn’t choose is 0 to 7.");
    if (p.id != null && !ID.test(p.id)) return VIEJA;
    if (!Array.isArray(p.alergenos) || p.alergenos.some((a) => !(NUEVE as readonly string[]).includes(a))) return no("Revisa las alergias del plato.", "Check the meal’s allergies.");
    for (const t of [es, en, des, den]) { const n = notaLinea(t, 120); if (!n.ok) return n; }
    X.push({ id: p.id, nombre: { es, en }, descr: { es: des, en: den }, foto: p.foto || null, alergenos: [...new Set(p.alergenos)], coc: p.coc });
  }
  return hacer(negocio, async (c): Promise<R> => {
    const s = (await c.query<{ city: string; estado: string }>(`select city_id as city, estado from semanas where id = $1::bigint and business_id = $2 for update`, [semana, negocio])).rows[0];
    if (!s) return NO_ES;
    const V = (await c.query<{ id: string; foto: string | null }>(`select p.id::text, m.url as foto from semana_platos p left join media m on m.id = p.foto where p.semana_id = $1::bigint and p.quitado_at is null`, [semana])).rows;
    // Una foto nueva tiene que ser del negocio; la de otra de sus semanas, también vale (Copiar la semana pasada).
    const nuevas = [...new Set(X.map((p) => p.foto).filter((f): f is string => !!f && !V.some((v) => v.foto === f)))], ya = nuevas.length ? new Set((await c.query<{ u: string }>(`select distinct m.url as u from semana_platos p join semanas q on q.id = p.semana_id join media m on m.id = p.foto where q.business_id = $1 and m.url = any($2::text[])`, [negocio, nuevas])).rows.map((x) => x.u)) : new Set<string>(), otras = nuevas.filter((f) => !ya.has(f));
    if (otras.length) {
      const der = await fotosPorAviso(c, { negocio, userId: por, itemId: null, fotos: otras });
      if (der) return no(der.es, der.en);
      if (!(await fotosDeCatalogoOk(c, { negocio, userId: por, itemId: null, fotos: otras }))) return no("Una de las fotos no se puede usar. Súbela otra vez.", "One of the photos can't be used. Upload it again.");
    }
    for (const v of V) if (!X.some((p) => p.id === v.id)) await c.query(`update semana_platos set quitado_at = now() where id = $1::bigint`, [v.id]);
    for (const [i, p] of X.entries()) {
      if (p.id && !V.some((v) => v.id === p.id)) return VIEJA;
      const D = [JSON.stringify(p.nombre), JSON.stringify(p.descr), p.foto, p.alergenos.length ? p.alergenos : null, p.coc, i];
      const FOTO = "(select m.id from media m where m.url = $4 and not m.private and m.status = 'visible' and m.purged_at is null limit 1)";
      if (p.id) await c.query(`update semana_platos set nombre = $2::jsonb, descr = $3::jsonb, foto = ${FOTO}, alergenos = $5::text[], coc = $6, sort = $7 where id = $1::bigint`, [p.id, ...D]);
      else await c.query(`insert into semana_platos (semana_id, city_id, nombre, descr, foto, alergenos, coc, sort) select s.id, s.city_id, $2::jsonb, $3::jsonb, ${FOTO}, $5::text[], $6, $7 from semanas s where s.id = $1::bigint`, [semana, ...D]);
    }
    await rastro(c, por, "semana.menu", "semana", semana, s.city, { platos: V.length }, { platos: X.length });
    return { ok: true };
  });
}
export async function publicarMenu(negocio: string, por: string, semana: string): Promise<R> {
  if (!ID.test(semana)) return NO_ES;
  return hacer(negocio, async (c): Promise<R> => {
    const s = (await c.query<{ city: string; estado: string }>(`select city_id as city, estado from semanas where id = $1::bigint and business_id = $2 for update`, [semana, negocio])).rows[0];
    if (!s) return NO_ES;
    if (s.estado === "publicada") return { ok: true };
    await c.query(`update semanas set estado = 'publicada', publicada_por = $2::uuid where id = $1::bigint`, [semana, por]);
    await rastro(c, por, "semana.publicar", "semana", semana, s.city, null, null);
    return { ok: true };
  });
}
/* W4 y W5 · Saltarla antes del corte (nadie paga) o cancelarla después (vuelve todo). La base decide cuál es, con la hora de ese momento. */
export async function noCocina(negocio: string, por: string, semana: string, mensaje: string, cobros = false /* quien lo pide lleva «Cobros» */): Promise<{ ok: true; cobrada: boolean } | NoSemana> {
  if (!ID.test(semana)) return NO_ES;
  const m = T(mensaje, 300);
  if (m && m.length < 3) return no("Escribe un poco más o déjalo vacío.", "Write a little more or leave it empty.");
  if (m) { const n = notaLinea(m, 300); if (!n.ok) return n; }
  const r = await hacer(negocio, async (c): Promise<{ ok: true; cobrada: boolean } | NoSemana> => {
    const s = (await c.query<{ city: string; estado: string; cerrada: boolean; fin: boolean }>(`select city_id as city, estado, corte <= clock_timestamp() as cerrada, recoge_a <= clock_timestamp() as fin from semanas where id = $1::bigint and business_id = $2 for update`, [semana, negocio])).rows[0];
    if (!s) return NO_ES;
    if (s.estado === "saltada" || s.estado === "cancelada") return { ok: true, cobrada: s.estado === "cancelada" };
    if (s.fin) return no("Esa semana ya pasó.", "That week has passed.");
    const tarde = s.cerrada && s.estado === "publicada";
    if (tarde && !cobros) return no("Esa semana ya se cobró: cancelarla devuelve el dinero. Lo hace el dueño o quien tiene «Cobros».", "That week was already charged: cancelling it refunds the money. The owner or someone with “Payouts” does it.");
    await c.query(`update semanas set estado = $2, porque = 'cocina', mensaje = $3 where id = $1::bigint`, [semana, tarde ? "cancelada" : "saltada", m || null]);
    await rastro(c, por, tarde ? "semana.cancelar" : "semana.saltar", "semana", semana, s.city, { estado: s.estado }, { estado: tarde ? "cancelada" : "saltada" });
    return { ok: true, cobrada: tarde };
  });
  if (r.ok && r.cobrada) await devolverSemana(semana).catch((e) => console.error(`[semana] devolver ${semana}: lo sigue el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return r;
}

/* «Puedo prepararlo así» o «No puedo», a lo que la persona tiene escrito ahora. Una vez; si lo cambia, se contesta otra vez. La auditoría dice que hubo respuesta, nunca la alergia ni cuál fue. */
export async function contestarAlergia(negocio: string, persona: string, x: { id: string; v: number; si: boolean }): Promise<R> {
  if (!x || !ID.test(String(x.id)) || !ent(x.v, 1, 1e9) || typeof x.si !== "boolean") return VIEJA;
  // Con quien contesta declarado: la base mira que sea esa persona y que atienda pedidos en ese negocio.
  const r = await hacer({ usuario: persona }, async (c): Promise<R> => {
    const city = (await c.query<{ city: string }>(`select semana_contesta($1, $2::bigint, $3::int, $4::uuid, $5::boolean) as city`, [negocio, x.id, x.v, persona, x.si])).rows[0]!.city;
    await rastro(c, persona, "semana.peticion_contestada", "semana_cliente", x.id, city, null, { version: x.v });
    return { ok: true };
  });
  if (r.ok) await decirRespuesta(x.id).catch((e) => console.error(`[semana] plan ${x.id}: la respuesta queda para el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return r;
}
