import "server-only";
import { cfgSql, valores } from "./config";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { tx } from "./db";
import { avisarCliente, avisarNeg, lockN, soltarCupo } from "./inscripciones";
import { fechaCorta, type Bi } from "./inscripciones-comun";
import { hoyEn } from "./fecha-local";
import { zonaDeNegocio } from "./zona-servidor";

/* Ni-1 (24 dic; docs/diseno/plan/ninos-1-datos.md, regla 5) · «¿Sigue viniendo?»
   La inscripción de un niño por mes, o por semana sin fecha de fin, no termina nunca si nadie la cierra, y sus datos se quedarían para siempre. Cada ninos_sigue_dias se pregunta a la
   familia y al lugar, sin decir de qué ni de quién es. Un «sí» de cualquiera de los dos cuenta de nuevo. Sin respuesta en ninos_sigue_resp_dias termina sola: el cupo queda libre, los
   dos lo saben y desde ese día corre el borrado (purgarNinos). No mueve dinero: estas inscripciones se pagan en el lugar. Con un contrato, no se pregunta hasta que se cumple.
   Guarda dos marcas en details, nada del niño: sigue_q (cuándo se preguntó) y sigue_at (el último «sí»). Todo con el candado del negocio y la fila releída: dos barridos, o el barrido
   y un «sí» a la vez, hacen una sola cosa. Guardián datosDeMenores; prueba ninos-datos. */
export const SIGUEN = `kind = 'enrollment' and status = 'confirmed' and details->>'for' = 'hijo' and (details->>'k' = 'mes' or (details->>'k' = 'semana' and details->>'ends_on' is null))`;
const VIVA = `${SIGUEN} and coalesce(status_detail, '') <> 'cancel_req'`;
const DESDE = `greatest(coalesce(confirmed_at, sent_at), (details->>'sigue_at')::timestamptz,
  coalesce((details->>'starts_on')::date, coalesce(confirmed_at, sent_at)::date) + make_interval(months => coalesce((details->>'contract_m')::int, 0)))`; // el contrato, contado una vez desde su inicio
const TOCA = `${VIVA} and details->>'sigue_q' is null and ${DESDE} < now() - make_interval(days => ${cfgSql("ninos_sigue_dias")})`;
const VENCIO = `${VIVA} and (details->>'sigue_q')::timestamptz < now() - make_interval(days => ${cfgSql("ninos_sigue_resp_dias")})`;
const S = { sistema: "barrido-ninos" };
type No = { ok: false; msg: Bi };

/* El día (del lugar, `tz`) en que vence la pregunta. */
export async function sigueHasta(preguntado: string, tz: string): Promise<string> {
  return hoyEn(tz, new Date(Date.parse(preguntado) + (await valores("ninos_sigue_resp_dias")).ninos_sigue_resp_dias * 864e5));
}
const LISTA_VENCIO = `select id::text, business_id as biz from operations where kind = 'enrollment' and ${VENCIO} order by operations.id limit 200`;
const LISTA_TOCA = `select id::text, business_id as biz from operations where kind = 'enrollment' and ${TOCA} order by operations.id limit 200`;
const CERRAR = `update operations set status = 'done', done_at = now(), status_detail = 'no_respondio', details = details - 'sigue_q' || '{"cert_given": false}'::jsonb, updated_at = now() where id = $1::bigint and kind = 'enrollment' and ${VENCIO} returning number as num, details as det`;
const PREGUNTAR = `update operations set details = details || jsonb_build_object('sigue_q', now()), updated_at = now() where id = $1::bigint and kind = 'enrollment' and ${TOCA} returning number as num, details as det`;
type Tocada = { num: string; det: Record<string, unknown> };
/* Un paso sobre una sola inscripción: con el candado del negocio y solo si la condición sigue siendo verdad (va en la misma consulta). */
const cerrar = (id: string, negocio: string) => tx(async (c): Promise<Tocada | null> => {
  await lockN(c, negocio);
  await ponerAcceso(c, S);
  const o = (await c.query<Tocada>(CERRAR, [id])).rows[0];
  if (!o) return null;
  await soltarCupo(c, o.det);
  await c.query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'insc_sigue_fin', 'system')`, [id]);
  return o;
});
const preguntar = (id: string, negocio: string) => tx(async (c): Promise<Tocada | null> => {
  await lockN(c, negocio);
  await ponerAcceso(c, S);
  const o = (await c.query<Tocada>(PREGUNTAR, [id])).rows[0];
  if (o) await c.query(`insert into operation_events (operation_id, kind, actor) values ($1::bigint, 'insc_sigue_q', 'system')`, [id]);
  return o ?? null;
});
// Un aviso que falla no deja sin el suyo a la otra parte ni a las demás inscripciones.
const avisa = (f: () => Promise<unknown>) => f().catch((e) => console.error("ninos-sigue › aviso", e instanceof Error ? e.message : e));
export async function barrerSigue(): Promise<number> {
  let n = 0;
  for (const x of (await qAcceso<{ id: string; biz: string }>(S, LISTA_VENCIO)).rows) {
    const o = await cerrar(x.id, x.biz);
    if (!o) continue;
    n++;
    await avisa(() => avisarCliente(o.num, "insc_sigue_fin"));
    await avisa(() => avisarNeg(o.num, "biz_insc_sigue_fin", { num: o.num }));
  }
  for (const x of (await qAcceso<{ id: string; biz: string }>(S, LISTA_TOCA)).rows) {
    const o = await preguntar(x.id, x.biz);
    if (!o) continue;
    n++;
    const d = await sigueHasta(new Date().toISOString(), await zonaDeNegocio(x.biz)), hasta: Bi = { es: fechaCorta(d, true), en: fechaCorta(d, false) };
    await avisa(() => avisarCliente(o.num, "insc_sigue_q", { hasta }));
    await avisa(() => avisarNeg(o.num, "biz_insc_sigue", { num: o.num, hasta }));
  }
  return n;
}
/* «Sí, sigue»: la familia que inscribió o el lugar. Solo mientras se está preguntando. */
export async function sigueViniendo(quien: { usuario: string } | { negocio: string; actor: string }, numero: string): Promise<{ ok: true } | No> {
  const no: No = { ok: false, msg: { es: "Esta inscripción ya cambió. Actualiza la pantalla.", en: "This enrollment already changed. Refresh the screen." } };
  if (!/^I-\d{1,10}$/.test(numero)) return no;
  const u = "usuario" in quien, acceso = u ? { usuario: quien.usuario } : { negocio: quien.negocio }, us = u ? quien.usuario : null, neg = u ? null : quien.negocio;
  const x = (await qAcceso<{ id: string; biz: string }>(acceso, `select id::text, business_id as biz from operations where number = $1 and (user_id = $2::uuid or business_id = $3) and ${VIVA}`, [numero, us, neg])).rows[0];
  if (!x) return no;
  return tx(async (c) => {
    await lockN(c, x.biz);
    await ponerAcceso(c, acceso);
    const r = await c.query(`update operations set details = details - 'sigue_q' || jsonb_build_object('sigue_at', now()), updated_at = now() where id = $1::bigint and (user_id = $2::uuid or business_id = $3) and ${VIVA} and details->>'sigue_q' is not null`, [x.id, us, neg]);
    if (!r.rowCount) return no;
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'insc_sigue_si', $2, $3::uuid)`, [x.id, u ? "user" : "member", u ? quien.usuario : quien.actor]);
    return { ok: true as const };
  });
}
