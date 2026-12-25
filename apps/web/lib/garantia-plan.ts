import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { DA_GARANTIA_SQL, DADA_DE_PLAN_SQL } from "./ayuda-plan";
import { tx } from "./db";
import { cerradoElDia, diasEspeciales } from "./dias-especiales";
import { ENTORNO } from "./entorno";
import { textoParteFuera } from "./partes-vivas";
import { copiaDeLugar, diaLargo, franjaLibre, semanaAbierta } from "./planes";
import { topePersona } from "./tope-persona";
import { anotarEstados } from "./deposito-comun";

/* 24 dic (HGR-3) · «Que vuelva sin cargo» sobre una visita de plan YA HECHA. Un servicio de plan no se reserva suelto, así que la visita sin cargo la pone el servidor: al aceptar el negocio
   (ayuda-cita › responderAyudaCita), al resolver el equipo (Colas › reponerSop) o con el botón de la persona si no se pudo, se aceptó antes o el negocio la canceló. Comparado: Thumbtack y Angi
   (el profesional vuelve y la fecha se acuerda en el mismo hilo); de ahí la fecha concreta al aceptar y el cambio de día sin costo.
   · Es una visita de garantía como la de visitas › enviarVisita ($0, sin pago, `warr` y `garantiaDe`), NO una del plan: sin `plan`, `mes` ni `repone`. El cobro de la visita hecha, su mes, la
     próxima visita y el próximo cobro no se mueven, y da igual si el plan está en pausa o cancelado: se debe por un trabajo ya hecho.
   · Una semana después de la hecha, a la misma hora; si ya pasó, el negocio cierra ese día o la persona ya tiene una visita de ese plan, la semana siguiente (hasta 8 desde hoy).
   · Una sola viva por solicitud (garantia_perdida y el único de la base). Dos llamadas = la misma visita.
   · El tope por persona se pregunta siempre: es la base la que dice que esta no cuenta (tope-persona › garantia).
   · Candados: citas del negocio → visita → plan → solicitud, como ayuda-plan › tomarPagoDeVisita.
   Guardián garantiaSeReclama (4). Prueba: pruebas/e2e/plan-garantia.cjs. */
type Bi = { es: string; en: string };
/* num null: no se pudo poner ahora (el negocio o la persona no reciben nada nuevo: motivo, dicho a la persona; o no hay día). nueva: nació en esta llamada. */
export type GarantiaPuesta = { num: string | null; dia: string | null; nueva: boolean; motivo?: Bi };
const SEMANAS = 8;
const mas = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* Los candados de arriba hasta el plan, para quien tiene que escribir en la solicitud antes de poner la visita (Colas › reponerSop). */
export async function candadosDeGarantia(c: PoolClient, opId: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from operations where id = $1::bigint`, [opId]);
  const o = (await c.query<{ plan: string | null }>(`select details->>'plan' as plan from operations where id = $1::bigint for update`, [opId])).rows[0];
  await c.query(`select 1 from plan_subscriptions s join operations l on l.id = s.operation_id where l.number = $1 and l.kind = 'plan' for update of s`, [o?.plan ?? null]);
}

/* El botón de la persona en su solicitud: solo la suya. Dos toques, o el negocio aceptando a la vez, dan la misma visita. */
export async function ponerGarantiaCliente(userId: string, numero: string): Promise<{ ok: true; mensaje: Bi } | { ok: false; msg: Bi }> {
  if (!/^C-\d{1,10}$/.test(numero)) return { ok: false, msg: { es: "Esa cita no existe.", en: "That booking does not exist." } };
  const r = await tx(async (c) => {
    await ponerAcceso(c, { usuario: userId });
    const h = (await c.query<{ id: string; op: string; num: string }>(`select h.id::text, o.id::text as op, h.number as num from help_requests h join operations o on o.id = h.operation_id where o.number = $1 and o.user_id = $2 and h.user_id = $2`, [numero, userId])).rows[0];
    const p = h ? await ponerGarantiaDePlan(c, h.op, h.id) : null;
    return p && { ...p, ayuda: h!.num };
  });
  if (!r) return { ok: false, msg: { es: "Esa visita sin cargo no está disponible. Actualiza la pantalla.", en: "That free visit is not available. Refresh the screen." } };
  if (!r.num) return { ok: false, msg: r.motivo ?? { es: "Todavía no se pudo poner la fecha: el negocio no tiene un día libre en las próximas 8 semanas. Prueba más tarde o escríbele.", en: "The date could not be set yet: the business has no open day in the next 8 weeks. Try again later or message them." } };
  if (r.nueva) await avisarGarantia(r.num, r.ayuda);
  const d = diaLargo(r.dia!);
  return { ok: true, mensaje: { es: `Tu visita sin cargo es el ${d.es}.`, en: `Your free visit is on ${d.en}.` } };
}

/* Dentro de la transacción de quien decide, con el «sí» ya escrito. equipo: lo acaba de dar To'Latino (un caso que el equipo cerró con solo un mensaje no da derecho). null: esa ayuda no da derecho a una visita sin cargo de un plan. */
export async function ponerGarantiaDePlan(c: PoolClient, opId: string, ayuda: string, equipo = false): Promise<GarantiaPuesta | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from operations where id = $1::bigint`, [opId]);
  const v = (await c.query<{ num: string; biz: string; neg: string; city: string; uid: string; mid: string | null; ymd: string; m: number; tz: string; hoy: string; plan: string; svc: Bi; svcId: string; det: Record<string, unknown> }>(
    `select o.number as num, o.business_id as biz, b.name as neg, o.city_id as city, o.user_id::text as uid, o.member_id::text as mid, (o.scheduled_at at time zone ci.timezone)::date::text as ymd,
            (extract(hour from o.scheduled_at at time zone ci.timezone) * 60 + extract(minute from o.scheduled_at at time zone ci.timezone))::int as m, ci.timezone as tz, (now() at time zone ci.timezone)::date::text as hoy,
            o.details->>'plan' as plan, o.details->'svc' as svc, o.details->>'svcId' as "svcId", o.details as det
       from operations o join cities ci on ci.id = o.city_id join businesses b on b.id = o.business_id where o.id = $1::bigint and ${DADA_DE_PLAN_SQL} for update of o`, [opId])).rows[0];
  if (!v) return null;
  const s = (await c.query<{ next: string | null; access: string | null; home: string | null }>(
    `select case when s.status = 'active' then s.next_visit_on::text end as next, s.access, s.home_id::text as home from plan_subscriptions s join operations l on l.id = s.operation_id where l.number = $1 and l.kind = 'plan' for update of s`, [v.plan])).rows[0];
  const h = (await c.query<{ num: string; ya: string | null; dia: string | null; clave: string }>(
    `select md5('garantia-plan:' || h.id || ':' || coalesce(h.warranty_op_id, 0))::uuid::text as clave, h.number as num, w.number as ya, (w.scheduled_at at time zone $4)::date::text as dia from help_requests h left join operations w on w.id = h.warranty_op_id and not garantia_perdida(w.id)
      where h.id = $1::bigint and h.operation_id = $2::bigint and (${DA_GARANTIA_SQL} or ($3::boolean and h.wants = 'reponer' and h.status = 'resolved' and h.closed_by = 'admin')) for update of h`, [ayuda, opId, equipo, v.tz])).rows[0];
  if (!h) return null;
  if (h.ya) return { num: h.ya, dia: h.dia, nueva: false };
  // La clave del envío sale de la solicitud y de la visita que se perdió, si hubo: acepte el negocio, el equipo o la persona, es el mismo envío. Se mira con el candado ya puesto.
  const ya = (await c.query<{ num: string; dia: string }>(`select number as num, (scheduled_at at time zone $3)::date::text as dia from operations where user_id = $1 and client_key = $2::uuid`, [v.uid, h.clave, v.tz])).rows[0];
  if (ya) return { ...ya, nueva: false };
  const tope = await topePersona(c, v.uid, { id: v.biz, name: v.neg }, "appointment", { garantia: ayuda });
  if (tope) return { num: null, dia: null, nueva: false, motivo: tope };
  // Quien la hizo, si sigue en el equipo; si no, el dueño (como las del plan).
  const mem = (await c.query<{ id: string }>(`select id::text from business_members where business_id = $1 and status = 'active' and (id = $2::uuid or kind = 'owner') order by (id = $2::uuid) desc nulls last limit 1`, [v.biz, v.mid])).rows[0]?.id ?? null;
  let f = mas(v.ymd, 7);
  const abre = await semanaAbierta(c, v.biz);
  for (let j = 0; j < 6 && !abre(f); j++) f = mas(f, 1);
  while (f <= v.hoy) f = mas(f, 7);
  const E = await diasEspeciales(c, v.biz, v.hoy, SEMANAS * 7 + 14);
  for (let k = 0; k < SEMANAS; k++, f = mas(f, 7)) {
    if (f === s?.next || !abre(f) || cerradoElDia(E, f)) continue;
    if ((await c.query(`select 1 from operations where kind = 'appointment' and details->>'plan' = $1 and status in ('pending', 'confirmed', 'change_proposed') and (scheduled_at at time zone $3)::date = $2::date limit 1`, [v.plan, f, v.tz])).rowCount) continue;
    const m = mem ? await franjaLibre(c, v.biz, mem, f, v.m, v.tz) : v.m, d = v.det;
    const det = { warr: h.num, garantiaDe: v.num, rubro: "hogar", svc: v.svc, svcId: v.svcId, k: "fijo", sel: {}, opts: [], adds: [], sms: d.sms !== false, win: m + 120, area: d.area ?? null, ...copiaDeLugar(d, s) };
    // Decisión DE · Si el negocio o la persona ya no reciben nada nuevo, la base no deja crearla: el «sí» queda guardado igual.
    await c.query("savepoint garantia_plan");
    try {
      const num = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
      const op = (await c.query<{ id: string }>(
        `insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
         values ($1, 'appointment', $2, $3, $4, $5, 'confirmed', ($6::date + make_interval(mins => $7::int)) at time zone $8, 120, 0, $9::jsonb, 0, 0, 'none', now(), now(), $11::uuid, $10) returning id::text`,
        [num, v.city, v.biz, v.uid, mem, f, m, v.tz, JSON.stringify(det), ENTORNO !== "produccion", h.clave])).rows[0]!.id;
      await anotarEstados(c, op); // el tope del estado al aprobar mira los de este momento
      await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2::bigint, $3::jsonb, 1, 0, 0, 0, '[]'::jsonb)`, [op, v.svcId, JSON.stringify(v.svc)]);
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: `Visita sin cargo: vuelve por la ${v.num} (${h.num})`, en: `Free visit: coming back for ${v.num} (${h.num})` })]);
      // Una sola por solicitud: la misma condición que al reservarla (visitas › enviarVisita).
      if (!(await c.query(`update help_requests set warranty_op_id = $2::bigint, updated_at = now() where id = $1::bigint and (warranty_op_id is null or garantia_perdida(warranty_op_id))`, [ayuda, op])).rowCount) throw new Error("garantia-plan: la solicitud ya tenía su visita");
      await c.query("release savepoint garantia_plan");
      return { num, dia: f, nueva: true };
    } catch (e) {
      const motivo = textoParteFuera(e, "cliente");
      if (!motivo) throw e;
      await c.query("rollback to savepoint garantia_plan");
      return { num: null, dia: null, nueva: false, motivo };
    }
  }
  return { num: null, dia: null, nueva: false };
}

/* A la persona, la fecha. Al negocio, solo cuando la puso ella (ayuda: H-…): si la puso él, ya lo leyó en su respuesta. */
export async function avisarGarantia(num: string, ayuda: string | null = null): Promise<void> {
  const { AVISOS } = await import("./citas-flujo");
  await AVISOS.cliente(num, "cita_ok");
  if (ayuda) await AVISOS.negocio(num, "biz_cita_ok", { servicio: { es: `la visita sin cargo de la ${ayuda}`, en: `the free visit for ${ayuda}` }, con: "" });
}
