import "server-only";
import { paraTodos } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { ponerAcceso, txAcceso } from "./acceso-db";
import { EQ_NUEVO, LA_TIENE_EL_EQUIPO, type Avisos } from "./citas-salidas";
import { cfgSql } from "./config";
import { tx, txAuditada, type AlGuardar } from "./db";
import { usd } from "./dinero-comun";
import { abrirEstimado, EN_REVISION, estadoEstimado, pidioParar, siNoCita } from "./estimados";
import { notaLinea } from "./nota-linea";
import { LIMITE_SQL } from "./plazo-negocio";
import { antesDe, type Limite } from "./plazo-txt";
import type { EsperaEstimado } from "./silencio-texto";

/* 24 dic · El estimado (o el precio completo) y «Algo más» que el cliente no contesta. Lo que espera es una versión del estimado o una línea: cada una lleva su plazo.
   1. A las `est_aviso1_h`, el recordatorio.   2. A las `est_aviso2_h`, otro con la hora límite escrita. Esa hora queda en la cita y es la que se cumple, aunque la Configuración cambie.
   3. Pasada, el silencio es «no» a LO NUEVO, y nada se retiene ni se cobra aquí: del estimado, lo mismo que «No hacer arreglos» (paga solo la visita o el diagnóstico, si tenía precio, al cerrar);
   de «Algo más», se queda con lo ya aprobado y el trabajo sigue.
   El plazo existe solo si el segundo recordatorio quedó en los avisos del cliente (su marca en notif_once): si no salió, la vuelta siguiente lo manda con una hora nueva. Nada sale de noche, y
   una hora límite que caería de noche pasa a las 9 de la mañana. Con una Ayuda sin resolver, una disputa o el equipo en medio, el plazo no corre: después empieza otro, con su aviso.
   details.ee: k (qué espera: e<estimado> o x<línea>) · p1, p2 (cuándo salió cada recordatorio) · hasta. Contestar, retirarlo o mandar otra versión cambia k: lo de antes deja de valer. */
type Bi = { es: string; en: string };
type Res = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const NUM = /^C-\d{1,10}$/, TOPE = 100;
const YA = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen."), NO_ES = no("Esa cita no existe.", "That booking does not exist.");

const DE_DIA = `extract(hour from now() at time zone c.timezone) between 7 and 20`;
/* Lo que espera respuesta, por sus índices parciales (0506, 0507), con su cita. */
const ESPERAN = `(select operation_id, 'e' || id as k, created_at as desde from estimates where status = 'sent'
         union all select operation_id, 'x' || id, created_at from estimate_lines where is_extra and decision is null) w
       join operations o on o.id = w.operation_id and o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = case left(w.k, 1) when 'e' then 'est' else 'xtra' end`;
const FRENA = `(${LA_TIENE_EL_EQUIPO} or exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')
         or exists (select 1 from disputes d where d.operation_id = o.id and d.status in ('needs_response', 'under_review')))`;
const EE = (k: string) => `case when o.details #>> '{ee,k}' = w.k then o.details #>> '{ee,${k}}' end`;
/* Lo que queda siempre después del recordatorio con la hora límite. */
const MARGEN = `make_interval(hours => greatest(${cfgSql("est_silencio_h")} - ${cfgSql("est_aviso2_h")}, 12))`;
const DE_NOCHE_NO = (t: string, tz: string) => `(case when extract(hour from ${t} at time zone ${tz}) < 9 then (date_trunc('day', ${t} at time zone ${tz}) + interval '9 hours') at time zone ${tz}
         when extract(hour from ${t} at time zone ${tz}) >= 21 then (date_trunc('day', ${t} at time zone ${tz}) + interval '33 hours') at time zone ${tz} else ${t} end)`;
const LIMITE_NUEVO = (tz: string) => DE_NOCHE_NO(`greatest(w.desde + make_interval(hours => ${cfgSql("est_silencio_h")}), now() + ${MARGEN})`, tz);
const MARCA2 = `'est_espera2:' || o.id || ':' || w.k || ':' || extract(epoch from (o.details #>> '{ee,hasta}')::timestamptz)::bigint`;
const LE_QUEDO = `exists (select 1 from notif_once n where n.key = ${MARCA2} || ':' || o.user_id)`;

/* Para el select de una cita (o = operations): qué espera, hasta cuándo, si la hora ya es la definitiva y si está en pausa. null: no espera nada. La usan Tu cita, el panel y el Super Admin. */
export const ESPERA_EST_SQL = (tz: string) => `case when o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('est', 'xtra') then (
       select json_build_object('extra', left(w.k, 1) = 'x', 'firme', z.firme, 'pausa', ${FRENA}, 'hasta', ${LIMITE_SQL("z.hasta", tz)})
         from (select 'e' || e.id as k, e.created_at as desde from estimates e where e.operation_id = o.id and e.status = 'sent' and o.status_detail = 'est'
               union all select 'x' || l.id, l.created_at from estimate_lines l where l.operation_id = o.id and l.is_extra and l.decision is null and o.status_detail = 'xtra') w
         cross join lateral (select ${EE("p2")} is not null as firme, case when ${EE("p2")} is not null then (${EE("hasta")})::timestamptz else ${LIMITE_NUEVO(tz)} end as hasta) z limit 1) end`;

const sistema = <T>(f: (c: PoolClient) => Promise<T>) => txAcceso({ sistema: "estimados" }, f);
/* La vuelta del barrido, cada minuto. `numero`: solo esa cita. */
export async function barrerEstimadosSinRespuesta(a: Avisos, numero: string | null = null): Promise<{ avisos: number; vencidos: number }> {
  const B = new (await import("./barrido-uno")).Fallos("estimados sin respuesta"), de = `($1::text is null or o.number = $1)`;
  let avisos = 0, vencidos = 0;
  // En pausa: la hora que ya se dijo no se cumple. Al quitarse la pausa, otro recordatorio con otra hora.
  await sistema((c) => c.query(`update operations o set details = o.details #- '{ee,hasta}' #- '{ee,p2}' where o.kind = 'appointment' and o.id in (select o.id from ${ESPERAN} where ${de} and o.details #>> '{ee,hasta}' is not null and ${FRENA} limit ${TOPE})`, [numero]));
  // 1 · El recordatorio. La marca se escribe después de mandarlo: si se corta aquí, la vuelta siguiente lo intenta con la misma llave y no se repite.
  const uno = (await sistema((c) => c.query<{ id: string; num: string; k: string; uid: string }>(
    `select o.id::text, o.number as num, w.k, o.user_id::text as uid from ${ESPERAN} join cities c on c.id = o.city_id join users u on u.id = o.user_id
      where o.kind = 'appointment' and ${de} and w.desde <= now() - make_interval(hours => ${cfgSql("est_aviso1_h")}) and ${EE("p1")} is null and u.merged_into is null and ${DE_DIA} and not ${FRENA} order by w.desde limit ${TOPE}`, [numero]))).rows;
  await B.cada(uno, (x) => x.num, async (x) => {
    const llave = `est_espera:${x.id}:${x.k}`;
    await a.cliente(x.num, x.k.startsWith("x") ? "xtra_espera" : "est_espera", { num: x.num }, { unaVez: llave });
    avisos += await sistema(async (c) => (await c.query(`update operations o set details = jsonb_set(o.details, '{ee}', jsonb_build_object('k', $2::text, 'p1', now())) where o.id = $1::bigint and o.status_detail in ('est', 'xtra')
        and o.details #>> '{ee,k}' is distinct from $2 and exists (select 1 from notif_once n where n.key = $3)`, [x.id, x.k, `${llave}:${x.uid}`])).rowCount ?? 0);
  });
  // 2 · El de la hora límite, nunca pegado al primero. La hora se escribe antes de decirla; una que ya se escribió hace un momento se queda (dos barridos a la vez dicen la misma).
  const dos = (await sistema((c) => c.query<{ id: string; num: string; k: string; uid: string; vez: string; hasta: Limite }>(
    `update operations o set details = jsonb_set(o.details, '{ee,hasta}', to_jsonb(date_trunc('minute', case when (o.details #>> '{ee,hasta}')::timestamptz > now() + ${MARGEN} - interval '30 minutes' then (o.details #>> '{ee,hasta}')::timestamptz
              else z.nuevo end))) from (select o.id, w.k, c.timezone, ${LIMITE_NUEVO("c.timezone")} as nuevo from ${ESPERAN} join cities c on c.id = o.city_id join users u on u.id = o.user_id
          where o.kind = 'appointment' and ${de} and w.desde <= now() - make_interval(hours => ${cfgSql("est_aviso2_h")}) and (${EE("p1")})::timestamptz <= now() - interval '4 hours' and ${EE("p2")} is null and u.merged_into is null and ${DE_DIA} and not ${FRENA}
          order by w.desde limit ${TOPE}) z
      where o.id = z.id and o.kind = 'appointment' and o.details #>> '{ee,k}' = z.k and o.details #>> '{ee,p2}' is null and o.status = 'confirmed' and o.status_detail in ('est', 'xtra')
      returning o.id::text, o.number as num, z.k, o.user_id::text as uid, extract(epoch from (o.details #>> '{ee,hasta}')::timestamptz)::bigint::text as vez, ${LIMITE_SQL("(o.details #>> '{ee,hasta}')::timestamptz", "z.timezone")} as hasta`, [numero]))).rows;
  await B.cada(dos, (x) => x.num, async (x) => {
    const el = { ...x.hasta, dias: 9 }, limite = { es: antesDe(el, true), en: antesDe(el, false) }, llave = `est_espera2:${x.id}:${x.k}:${x.vez}`; // siempre con su fecha: un aviso se puede leer otro día
    await a.cliente(x.num, x.k.startsWith("x") ? "xtra_espera2" : "est_espera2", { limite }, { unaVez: llave });
    const quedo = await sistema(async (c) => (await c.query(`update operations o set details = jsonb_set(o.details, '{ee,p2}', to_jsonb(now())) where o.id = $1::bigint and o.details #>> '{ee,k}' = $2 and o.details #>> '{ee,p2}' is null
        and exists (select 1 from notif_once n where n.key = $3)`, [x.id, x.k, `${llave}:${x.uid}`])).rowCount ?? 0);
    avisos += quedo;
    if (quedo) await a.negocio(x.num, "biz_est_espera2", { limite }, { unaVez: `biz_${llave}` });
  });
  // 3 · El silencio.
  const tres = (await sistema((c) => c.query<{ num: string; biz: string }>(
    `select o.number as num, o.business_id as biz from ${ESPERAN} join cities c on c.id = o.city_id
      where ${de} and ${EE("p2")} is not null and (${EE("hasta")})::timestamptz <= now() and ${LE_QUEDO} and ${DE_DIA} and not ${FRENA} order by w.desde limit ${TOPE}`, [numero]))).rows;
  await B.cada(tres, (x) => x.num, async (x) => { if (await tomarComoNo(a, x.biz, x.num)) vencidos++; });
  B.fin();
  return { avisos, vencidos };
}

/* El silencio es «no» a lo nuevo. Con el candado del negocio y la cita bloqueada se vuelve a mirar todo: si el cliente contestó, se retiró o salió otra versión en ese momento, gana quien llegó primero.
   Nunca retiene ni cobra: sin el cliente no hay con qué tarjeta. */
async function tomarComoNo(a: Avisos, biz: string, numero: string): Promise<boolean> {
  let que: Bi | null = null;
  const x = await tx(async (c): Promise<{ id: string; k: string; extra: boolean; auto: boolean; dom: boolean } | null> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [biz]);
    await ponerAcceso(c, { sistema: "estimados" });
    const w = (await c.query<{ k: string }>(`select w.k from ${ESPERAN} join cities c on c.id = o.city_id where o.number = $1 and ${EE("p2")} is not null and (${EE("hasta")})::timestamptz <= now() and ${LE_QUEDO} and not ${FRENA} for update of o`, [numero])).rows[0];
    const o = w ? await abrirEstimado(c, biz, numero, null) : null;
    if (!w || !o || "msg" in o) return null;
    // Otra vez, en su propia consulta y con la cita ya bloqueada: la Ayuda o la petición de parar que entró mientras se esperaba el candado no la veía la de arriba.
    if ((await c.query<{ v: boolean }>(`select ${FRENA} as v from operations o where o.id = $1::bigint`, [o.id])).rows[0]?.v !== false) return null;
    const extra = w.k.startsWith("x"), id = w.k.slice(1), ev = (kind: string, n: Bi) => c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`, [o.id, kind, JSON.stringify(n)]);
    if (extra) {
      const l = (await c.query<{ t: Bi }>(`update estimate_lines set decision = 'no', decided_at = now() where id = $1::bigint and is_extra and decision is null returning title as t`, [id])).rows[0];
      if (!l) return null;
      que = l.t;
      await c.query(`update operations set status_detail = 'work', details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id]);
      await ev("extra_no", { es: `Nadie contestó a tiempo «${l.t.es}»: cuenta como que no`, en: `“${l.t.en || l.t.es}” was not answered in time: it counts as a no` });
    } else {
      if (!(await c.query(`update estimates set status = 'answered', answered_at = now(), visit_min = $2 where id = $1::bigint and status = 'sent'`, [id, !siNoCita(o)])).rowCount) return null;
      await c.query(`update estimate_lines set decision = 'no', decided_at = now() where estimate_id = $1::bigint and decision is null`, [id]);
      await c.query(`update operations set status_detail = 'ready', details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id]);
      await ev("ready", { es: "Nadie contestó el estimado a tiempo: cuenta como que no se hace ningún arreglo", en: "The estimate was not answered in time: it counts as no work" }); // desde aquí cuenta el cierre solo de una visita lista
    }
    return { id: o.id, k: w.k, extra, auto: o.det?.rubro === "auto", dom: o.det?.rubro === "hogar" || o.det?.dom === true };
  });
  if (!x) return false;
  if (x.extra) {
    await a.cliente(numero, "xtra_callo", { que: que! }, { unaVez: `xtra_callo:${x.id}:${x.k}` });
    await a.negocio(numero, "biz_xtra_callo", { que: que! });
    return true;
  }
  const d = (await sistema((c) => estadoEstimado(c, x.id))).dinero, v = x.auto ? { es: "el diagnóstico", en: "the diagnosis" } : { es: "la visita", en: "the visit" }, p: Bi[] = [];
  p.push(d.final > 0 ? { es: ` Pagas solo ${v.es}: ${usd(d.final)}${d.dep ? `, y ${usd(Math.min(d.dep, d.final))} ya están pagados` : ""}.`, en: ` You pay just ${v.en}: ${usd(d.final)}${d.dep ? `, and ${usd(Math.min(d.dep, d.final))} is already paid` : ""}.` } : { es: " No debes nada.", en: " You owe nothing." });
  if (d.vuelve > 0) p.push({ es: ` Al cerrarse vuelven ${usd(d.vuelve)} a tu tarjeta.`, en: ` Closing it returns ${usd(d.vuelve)} to your card.` });
  if (x.auto && !x.dom) p.push({ es: " Pasa por tu carro.", en: " Come pick up your car." });
  const n: Bi = { es: `${d.cierre.local > 0 ? ` Te paga ${usd(d.cierre.local)} por ${v.es}.` : ""}${x.auto && !x.dom ? " Márcala cuando le entregues el carro." : " Ciérrala cuando te vayas."}`, en: `${d.cierre.local > 0 ? ` They pay you ${usd(d.cierre.local)} for ${v.en}.` : ""}${x.auto && !x.dom ? " Mark it when you hand back the car." : " Close it when you leave."}` };
  await a.cliente(numero, "est_callo", { dinero: { es: p.map((z) => z.es).join(""), en: p.map((z) => z.en).join("") } }, { unaVez: `est_callo:${x.id}` });
  await a.negocio(numero, "biz_est_callo", { dinero: paraTodos(n) }, { unaVez: `biz_est_callo:${x.id}` });
  return true;
}

/* El negocio retira lo que mandó y el cliente todavía no contesta: el estimado (y puede armar otro) o «Algo más» (y sigue con lo aprobado). Nada se cobra ni se suelta: no había nada retenido por ello. */
export async function retirarLoMandado(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return NO_ES;
  let que: Bi | null = null;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return NO_ES;
    if ("msg" in o) return o;
    if (o.status !== "confirmed" || !["est", "xtra"].includes(o.detail ?? "")) return YA;
    if (pidioParar(o)) return EN_REVISION;
    const extra = o.detail === "xtra";
    if (extra) {
      const l = (await c.query<{ t: Bi }>(`update estimate_lines set decision = 'no', decided_at = now() where operation_id = $1::bigint and is_extra and decision is null returning title as t`, [o.id])).rows[0];
      if (!l) return YA;
      que = { es: `«${l.t.es}»`, en: `“${l.t.en || l.t.es}”` };
    } else {
      if (!(await c.query(`update estimates set status = 'superseded' where operation_id = $1::bigint and status = 'sent'`, [o.id])).rowCount) return YA;
      que = o.det?.rubro === "auto" ? { es: "el estimado", en: "the estimate" } : { es: "el precio completo", en: "the full price" };
    }
    await c.query(`update operations set status_detail = $2, details = details - 'ee', updated_at = now() where id = $1::bigint`, [o.id, extra ? "work" : "in"]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'estimate_pulled', 'member', $2, $3::jsonb)`, [o.id, actorId, JSON.stringify({ es: `Retiraste ${que.es}`, en: `You withdrew ${que.en}` })]);
    return { ok: true };
  });
  if (r.ok) await (await import("./citas-flujo")).AVISOS.cliente(numero, "est_retiro", { que: que! });
  return r;
}

/* Con trabajo aprobado o empezado, el negocio no cancela solo: pide que pare y decide el equipo (la misma alerta «visit_stuck» de una cita atascada: cita-silencio › pasarAlEquipo). Desde ahí
   no se retiene nada nuevo (EN_REVISION), también si el equipo ya la tenía por atascada. «Terminé» sigue valiendo y la suelta. */
export async function pedirPararAlEquipo(negocio: string, numero: string, nota: string, actorId: string, alGuardar?: AlGuardar): Promise<Res> {
  if (!NUM.test(numero)) return NO_ES;
  const t = String(nota ?? "").replace(/\s+/g, " ").trim().slice(0, 200), limpia = notaLinea(t, 200);
  if (t.length < 10) return no("Cuenta por qué hay que pararlo (10 letras o más).", "Say why it has to stop (10 characters or more).");
  if (!limpia.ok) return limpia;
  const r = await txAuditada(alGuardar, async (c): Promise<Res> => {
    const o = await abrirEstimado(c, negocio, numero, null);
    if (!o) return NO_ES;
    if ("msg" in o) return o;
    if (o.status !== "confirmed" || !["work", "xtra"].includes(o.detail ?? "")) return YA;
    if ((await c.query(`select 1 from help_requests where operation_id = $1::bigint and status <> 'resolved'`, [o.id])).rowCount) return no("Esta cita ya tiene una Ayuda abierta: lo que pasó se decide ahí.", "This booking already has an open help request: what happened is settled there.");
    if (!(await c.query(`update operations o set details = jsonb_set(o.details, '{sm}', coalesce(o.details->'sm', '{}'::jsonb) || case when ${LA_TIENE_EL_EQUIPO} then '{}'::jsonb else ${EQ_NUEVO} end || jsonb_build_object('pide', $2::text)), updated_at = now() where o.id = $1::bigint and not (${LA_TIENE_EL_EQUIPO} and o.details #>> '{sm,pide}' is not null)`, [o.id, t])).rowCount)
      return no("El equipo de To'Latino ya la revisa.", "The To'Latino team is already reviewing it.");
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'team_review', 'member', $2, $3::jsonb)`, [o.id, actorId, JSON.stringify({ es: "El negocio pidió parar el trabajo: lo decide el equipo de To'Latino", en: "The business asked to stop the work: the To'Latino team decides" })]);
    return { ok: true };
  });
  if (r.ok) await (await import("./cita-silencio")).pasarAlEquipo((await import("./citas-flujo")).AVISOS, numero).catch((e) => console.error(`[parar] ${numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); // el barrido lo termina
  return r;
}
export type { EsperaEstimado };
