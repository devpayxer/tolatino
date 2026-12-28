import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { diaTexto } from "./encargos-comun";
import { errorSemana, type NoSemana } from "./semana";
import { decir, decirCocina, devolverPedido, devolverSemana } from "./semana-cobro";
import type { EstadoCaja, MotivoCaja } from "./semana-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* C-10 (LM; base 1432) · Comida por semana desde el Super Admin (Negocios 360° › Lo que vende): cómo va cada semana y cada plan, y tres cosas con motivo, aviso a los dos y auditoría: saltar la próxima de un
   plan, devolver una semana y terminar un plan. El equipo ve cuánto, cuándo y qué aceptó; nunca quién es, sus platos ni sus alergias. Devolver es dinero (Transacciones › aprobar); lo demás, retirar en Negocios. */
type Bi = { es: string; en: string };
type R = { ok: true } | NoSemana;
const no = (es: string, en: string): NoSemana => ({ ok: false, msg: { es, en } });
const SIS = { sistema: "semana" } as const, ID = /^\d{1,18}$/;
const PARED = "'YYYY-MM-DD HH24:MI'";
const SUYO = no("Es de un negocio o de una cuenta tuya: lo hace otra persona del equipo.", "It belongs to a business or account of yours: another team member does it.");
export type SemanaAdmin = { id: string; dia: string; corte: string; estado: "borrador" | "publicada" | "saltada" | "cancelada"; porque: string | null; cerrada: boolean; abiertas: number; porCobrar: number; cobradas: number; devueltas: number; noPaso: number; platos: number; total: number };
export type PlanAdmin = { id: string; dias: number; estado: "activo" | "pausa" | "detenido"; fallos: number };
export type Semana360 = { ciudad: boolean; ofrece: boolean; apuntados: number; proximo: string | null; semanas: SemanaAdmin[]; planes: PlanAdmin[] };
export async function semana360(negocio: string): Promise<Semana360> {
  const n = (await qAcceso<{ ciudad: boolean; ofrece: boolean; apuntados: number; proximo: string | null }>(SIS,
    `select flag_en_ciudad('comida.semana', b.city_id) as ciudad, exists (select 1 from semana_planes p where p.business_id = b.id and p.retirado_at is null and p.activo) as ofrece, (select count(*)::int from semana_clientes k where k.business_id = b.id and k.estado <> 'terminado') as apuntados,
            (select to_char(min(s.corte) at time zone c.timezone, ${PARED}) from semanas s where s.business_id = b.id and s.estado = 'publicada' and s.corte > now()) as proximo from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio])).rows[0];
  const semanas = (await qAcceso<SemanaAdmin>(SIS,
    `select s.id::text, s.recoge_on::text as dia, to_char(s.corte at time zone c.timezone, ${PARED}) as corte, s.estado, s.porque, s.corte <= now() as cerrada, count(x.id) filter (where x.estado = 'abierta')::int as abiertas, count(x.id) filter (where x.estado = 'por_cobrar')::int as "porCobrar",
            count(x.id) filter (where x.estado = 'cobrada' and o.status <> 'cancelled')::int as cobradas, count(x.id) filter (where x.estado = 'cobrada' and o.status = 'cancelled')::int as devueltas, count(x.id) filter (where x.estado = 'no_paso' and x.motivo = 'tarjeta')::int as "noPaso",
            coalesce(sum(x.dias) filter (where x.estado in ('abierta', 'por_cobrar', 'cobrada')), 0)::int as platos, coalesce(sum(x.total_cents) filter (where x.estado = 'cobrada' and o.status <> 'cancelled'), 0)::int as total
       from semanas s join cities c on c.id = s.city_id left join semana_cajas x on x.semana_id = s.id left join operations o on o.id = x.operation_id where s.business_id = $1 and s.corte < now() + interval '15 days' group by s.id, c.timezone order by s.recoge_on desc limit 10`, [negocio])).rows;
  // Con problemas primero; los demás, los más nuevos.
  const planes = (await qAcceso<PlanAdmin>(SIS, `select k.id::text, k.dias, k.estado, k.fallos from semana_clientes k where k.business_id = $1 and k.estado <> 'terminado' order by (k.estado = 'detenido' or k.fallos > 0) desc, k.id desc limit 40`, [negocio])).rows;
  return { ciudad: n?.ciudad === true, ofrece: n?.ofrece === true, apuntados: n?.apuntados ?? 0, proximo: n?.proximo ?? null, semanas, planes };
}
export type UnPlanAdmin = { id: string; negocio: string; nombre: string; dias: number; estado: "activo" | "pausa" | "detenido" | "terminado"; por: string | null; tope: number; cents: number; acepto: string; texto: Bi; aceptos: number; proximo: string | null;
  semanas: { caja: string; dia: string; estado: EstadoCaja; motivo: MotivoCaja | null; aviso: string | null; total: number | null; numero: string | null; devuelta: boolean; devolvible: boolean /* pagada y sin entregar: lo demás se devuelve en Transacciones */ }[] };
/* Una alergia sin su «sí», o que choca con el menú (a esa persona le toca escoger), sale igual que cualquier semana que la cocina no preparó: el equipo no sabe que hay una. */
export async function unPlanAdmin(s: Staff, id: string): Promise<UnPlanAdmin | null> {
  if (!ID.test(id)) return null;
  const k = (await qAcceso<Omit<UnPlanAdmin, "semanas">>(SIS,
    `select k.id::text, k.business_id as negocio, b.name as nombre, k.dias, k.estado, k.terminado_por as por, a.cents, a.total_cents as tope, to_char(a.created_at at time zone c.timezone, ${PARED}) as acepto, a.texto, (select count(*)::int from semana_aceptos z where z.cliente_id = k.id) as aceptos,
            (select to_char(min(s.corte) at time zone c.timezone, ${PARED}) from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = k.id and x.estado = 'abierta' and s.corte > now()) as proximo
       from semana_clientes k join businesses b on b.id = k.business_id join cities c on c.id = k.city_id join lateral (select z.* from semana_aceptos z where z.cliente_id = k.id order by z.desde desc, z.id desc limit 1) a on true where k.id = $1::bigint and (cardinality($2::text[]) = 0 or k.city_id = any($2::text[]))`, [id, s.ciudadesRol])).rows[0];
  if (!k) return null;
  const semanas = (await qAcceso<UnPlanAdmin["semanas"][number]>(SIS, `select x.id::text as caja, s.recoge_on::text as dia, x.estado, case when x.motivo like 'peticion%' or x.motivo = 'escoger' then 'cocina' else x.motivo end as motivo, to_char(coalesce(x.aviso_at, s.corte - interval '24 hours') at time zone c.timezone, ${PARED}) as aviso, x.total_cents as total, o.number as numero, coalesce(o.status = 'cancelled', false) as devuelta, coalesce(o.status = 'confirmed', false) as devolvible
      from semana_cajas x join semanas s on s.id = x.semana_id join cities c on c.id = s.city_id left join operations o on o.id = x.operation_id where x.cliente_id = $1::bigint order by s.recoge_on desc limit 16`, [id])).rows;
  return { ...k, semanas };
}

/* ── Lo que hace ── */
const motivoDe = (x: unknown): { ok: true; m: string } | NoSemana => { const m = String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim(); return m.length < 3 || m.length > 300 ? no("Escribe el motivo, de 3 a 300 letras.", "Write the reason, 3 to 300 characters.") : { ok: true, m }; };
const NO_PLAN = no("Ese plan no existe o no es de tus ciudades.", "That plan does not exist or is not in your cities.");
/* El plan tomado, en su ciudad y sin ser de un negocio o una persona suya. */
async function tomado(c: PoolClient, s: Staff, id: string): Promise<{ ok: true; k: { estado: string; biz: string; uid: string; city: string; negocio: string } } | NoSemana> {
  const k = ID.test(String(id)) ? (await c.query<{ estado: string; biz: string; uid: string; city: string; negocio: string }>(`select k.estado, k.business_id as biz, k.user_id::text as uid, k.city_id as city, (select b.name from businesses b where b.id = k.business_id) as negocio from semana_clientes k where k.id = $1::bigint and (cardinality($2::text[]) = 0 or k.city_id = any($2::text[])) for update of k`, [id, s.ciudadesRol])).rows[0] : undefined;
  if (!k) return NO_PLAN;
  if (await esSuNegocio(c, s.id, k.biz)) return SUYO;
  if (await esSuPersona(c, s.id, k.uid)) return SUYO;
  return { ok: true, k };
}
async function correr<T extends { ok: true }>(f: (c: PoolClient) => Promise<T | NoSemana>): Promise<T | NoSemana> { try { return await txAcceso(SIS, f); } catch (e) { const x = errorSemana(e); if (x) return x; throw e; } }
const avisarCocina = (biz: string, que: Bi, motivo: string, llave: string) => decirCocina(biz, "biz_sem_equipo", { que, motivo }, llave);
/* La próxima que todavía no se tomó para cobrar: la persona no paga. */
export async function saltarProxima(s: Staff, x: { plan: string; motivo: unknown }): Promise<R> {
  if (!s.puede("neg", "retirar")) return no("Tu rol no cambia planes de comida.", "Your role does not change meal plans.");
  const mo = motivoDe(x?.motivo); if (!mo.ok) return mo;
  const r = await correr(async (c): Promise<{ ok: true; biz: string; uid: string; negocio: string; dia: string; caja: string } | NoSemana> => {
    const t = await tomado(c, s, x.plan); if (!t.ok) return t;
    const j = (await c.query<{ id: string; dia: string }>(`select x.id::text, s.recoge_on::text as dia from semana_cajas x join semanas s on s.id = x.semana_id where x.cliente_id = $1::bigint and x.estado = 'abierta' and s.corte > clock_timestamp() order by s.recoge_on limit 1`, [x.plan])).rows[0];
    if (!j || !(await c.query<{ si: boolean }>(`select semana_cerrar($1::bigint, 'equipo') as si`, [j.id])).rows[0]?.si) return no("Ese plan no tiene una semana por saltar.", "That plan has no week to skip.");
    await auditar(c, { actor: s.id, action: "semana.saltar_equipo", targetKind: "semana_cliente", targetId: x.plan, city: t.k.city, before: { semana: j.dia, estado: "abierta" }, after: { semana: j.dia, estado: "saltada" }, reason: mo.m });
    return { ok: true, biz: t.k.biz, uid: t.k.uid, negocio: t.k.negocio, dia: j.dia, caja: j.id };
  });
  if (!r.ok) return r;
  // A la persona se lo dice el motor (sem_saltada); si esto falla, su barrido lo repite.
  await decir(r.uid, x.plan, "sem_saltada", { negocio: r.negocio, dia: diaTexto(r.dia), porque: { es: "la saltó To’Latino.", en: "To’Latino skipped it." } }, `sem_saltada:${r.caja}`);
  const d = diaTexto(r.dia);
  await avisarCocina(r.biz, { es: `Saltamos la semana del ${d.es} de una persona apuntada.`, en: `We skipped the week of ${d.en} for one person signed up.` }, mo.m, `biz_sem_equipo:saltar:${r.caja}`);
  return { ok: true };
}
export async function terminarPlanEquipo(s: Staff, x: { plan: string; motivo: unknown }): Promise<R> {
  if (!s.puede("neg", "retirar")) return no("Tu rol no cambia planes de comida.", "Your role does not change meal plans.");
  const mo = motivoDe(x?.motivo); if (!mo.ok) return mo;
  const r = await correr(async (c): Promise<{ ok: true; biz: string; ya?: true } | NoSemana> => {
    const t = await tomado(c, s, x.plan); if (!t.ok) return t;
    if (t.k.estado === "terminado") return { ok: true, biz: t.k.biz, ya: true };
    await c.query(`update semana_clientes set estado = 'terminado', terminado_por = 'equipo' where id = $1::bigint`, [x.plan]);
    await auditar(c, { actor: s.id, action: "semana.terminar_equipo", targetKind: "semana_cliente", targetId: x.plan, city: t.k.city, before: { estado: t.k.estado }, after: { estado: "terminado" }, reason: mo.m });
    return { ok: true, biz: t.k.biz };
  });
  if (!r.ok || r.ya) return r.ok ? { ok: true } : r;
  await avisarCocina(r.biz, { es: "Terminamos el plan de una persona apuntada.", en: "We ended the plan of one person signed up." }, mo.m, `biz_sem_equipo:fin:${x.plan}`);
  return { ok: true }; // a la persona se lo dice el barrido (sem_fin), una vez
}
/* Una semana ya cobrada de un plan vuelve entera, por la devolución de siempre (una llave por pedido). */
export async function devolverUna(s: Staff, x: { caja: string; motivo: unknown }): Promise<R> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no devuelve dinero (es el permiso de dinero).", "Your role does not refund money (it's the money permission).");
  const mo = motivoDe(x?.motivo); if (!mo.ok) return mo;
  const r = await correr(async (c): Promise<{ ok: true; biz: string; numero: string; dia: string } | NoSemana> => {
    const o = ID.test(String(x?.caja)) ? (await c.query<{ plan: string; numero: string; st: string; dia: string }>(`select x.cliente_id::text as plan, o.number as numero, o.status as st, s.recoge_on::text as dia from semana_cajas x join operations o on o.id = x.operation_id join semanas s on s.id = x.semana_id where x.id = $1::bigint`, [x.caja])).rows[0] : undefined;
    if (!o) return no("Esa semana no se ha cobrado.", "That week has not been charged.");
    const t = await tomado(c, s, o.plan); if (!t.ok) return t;
    if (o.st !== "confirmed") return no("Ese pedido ya se cerró. Si hay que devolver algo, hazlo en Transacciones.", "That order is already closed. If anything needs refunding, do it in Transactions.");
    await auditar(c, { actor: s.id, action: "semana.devolver_una", targetKind: "semana_cliente", targetId: o.plan, city: t.k.city, before: { pedido: `#${o.numero}`, estado: "cobrada" }, after: { pedido: `#${o.numero}`, estado: "se pidió devolverla" }, reason: mo.m });
    return { ok: true, biz: t.k.biz, numero: o.numero, dia: o.dia };
  });
  if (!r.ok) return r;
  const v = await devolverPedido(r.biz, r.numero, s.id, true, mo.m);
  if (!v.ok) return v;
  const d = diaTexto(r.dia);
  await avisarCocina(r.biz, { es: `Devolvimos el pedido #${r.numero}, de la semana del ${d.es}.`, en: `We refunded order #${r.numero}, for the week of ${d.en}.` }, mo.m, `biz_sem_equipo:dev:${x.caja}`);
  return { ok: true };
}
/* Toda la semana de un negocio: nadie más paga y lo cobrado vuelve. */
export async function devolverSemanaEquipo(s: Staff, x: { semana: string; motivo: unknown }): Promise<R> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no devuelve dinero (es el permiso de dinero).", "Your role does not refund money (it's the money permission).");
  const mo = motivoDe(x?.motivo); if (!mo.ok) return mo;
  const r = await correr(async (c): Promise<{ ok: true; biz: string; dia: string } | NoSemana> => {
    const w = ID.test(String(x?.semana)) ? (await c.query<{ estado: string; biz: string; city: string; cerrada: boolean; dia: string }>(`select estado, business_id as biz, city_id as city, corte <= clock_timestamp() as cerrada, recoge_on::text as dia from semanas where id = $1::bigint and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [x.semana, s.ciudadesRol])).rows[0] : undefined;
    if (!w) return no("Esa semana no existe o no es de tus ciudades.", "That week does not exist or is not in your cities.");
    if (await esSuNegocio(c, s.id, w.biz)) return SUYO;
    // Quien está en el equipo y además está apuntado no se devuelve a sí mismo.
    for (const p of (await c.query<{ u: string }>(`select k.user_id::text as u from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.semana_id = $1::bigint and x.estado in ('por_cobrar', 'cobrada')`, [x.semana])).rows) if (await esSuPersona(c, s.id, p.u)) return SUYO;
    if (w.estado === "cancelada") return { ok: true, biz: w.biz, dia: w.dia };
    if (w.estado !== "publicada" || !w.cerrada) return no("Esa semana todavía no se cobra: la salta la cocina, o tú en cada plan.", "That week hasn’t been charged yet: the kitchen skips it, or you do in each plan.");
    await c.query(`update semanas set estado = 'cancelada', porque = 'equipo' where id = $1::bigint`, [x.semana]);
    await auditar(c, { actor: s.id, action: "semana.devolver_equipo", targetKind: "semana", targetId: x.semana, city: w.city, before: { estado: "publicada" }, after: { estado: "cancelada" }, reason: mo.m });
    return { ok: true, biz: w.biz, dia: w.dia };
  });
  if (!r.ok) return r;
  const d = diaTexto(r.dia);
  await avisarCocina(r.biz, { es: `Devolvimos toda la semana del ${d.es}: no la cocines.`, en: `We refunded the whole week of ${d.en}: don’t cook it.` }, mo.m, `biz_sem_equipo:semana:${x.semana}`);
  await devolverSemana(x.semana).catch((e) => console.error(`[semana] devolver ${x.semana}: lo sigue el barrido: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return { ok: true };
}
