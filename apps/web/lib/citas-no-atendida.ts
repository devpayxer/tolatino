import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { LLEGO_SIN_MAS, NADIE_ATENDIO } from "./ayuda-etapa";
import { db, tx } from "./db";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { cfgSql } from "./config";
import { dicho, dineroCliente, dineroNegocio, saldar } from "./devolucion-sola";
import { llaveCita, type Razon } from "./cita-razones";
import type { Reposicion } from "./planes";
import { AYUDA_VENCIDA } from "./plazo-negocio";
import { LIMITE_SQL } from "./citas-salidas";
import { limiteAviso, type Limite } from "./plazo-txt";

/* 22 dic (Citas · salidas, S3/S4) · «No me atendieron»: el cliente llegó al local a su hora y nadie empezó su cita. Se pide por la Ayuda (lib/ayuda-cita.ts) y no se devuelve solo:
   - el negocio lo acepta → la cita se cancela y vuelve todo lo pagado;   - el equipo de To'Latino le da la razón → lo mismo;
   - el negocio no contesta en su plazo (help_requests.respond_by: Configuración · ayuda_negocio_h, con su horario) → lo mismo, con el barrido (barrerNoAtendidas).
   cancelarNoAtendida va DENTRO de la transacción de quien llama, con el candado de la cita y su fila: si el negocio ya la empezó, o alguien la cerró o la canceló, no hace nada
   (gana uno). Lo que se debe queda escrito ahí mismo, con la llave de la solicitud, y el dinero va después
   (devolverNoAtendida › devolucion-sola): una sola devolución, la pida quien la pida; si el proceso se corta, la termina barrerDeudas.
   31 dic · «No ha llegado nadie» (docs/diseno/plan/nadie-llego.md): el mismo reclamo en una visita a domicilio que el negocio marcó «Llegué» y nada más (ayuda-etapa › LLEGO_SIN_MAS). Se cancela con su
   razón (nadie_vino) y la llave de la cita, la misma que usa «No llegó»; la de un plan se repone aquí mismo. */
type Bi = { es: string; en: string };
export type QuienCancela = { por: "business" | "admin" | "system"; actorId: string | null };
const NOTA: Record<QuienCancela["por"], Bi> = {
  business: { es: "El negocio aceptó que no atendió la cita: queda cancelada", en: "The business accepted it did not see the client: booking cancelled" },
  admin: { es: "To'Latino revisó: no atendieron la cita; queda cancelada", en: "To'Latino reviewed: the client was not seen; booking cancelled" },
  system: { es: "El negocio no contestó «No me atendieron»: la cita queda cancelada", en: "The business did not answer “They did not see me”: booking cancelled" },
};
const NOTA_CASA: Record<QuienCancela["por"], Bi> = {
  business: { es: "El negocio aceptó que no llegó nadie: la visita queda cancelada", en: "The business accepted that nobody came: visit cancelled" },
  admin: { es: "To'Latino revisó: no llegó nadie; la visita queda cancelada", en: "To'Latino reviewed: nobody came; visit cancelled" },
  system: { es: "El negocio no contestó «No ha llegado nadie»: la visita queda cancelada", en: "The business did not answer “Nobody has come”: visit cancelled" },
};
/* Se canceló aquí. rep: la visita de un plan que la repone (para su aviso). */
export type Cancelada = { rep: Reposicion | null; casa: boolean };

export async function cancelarNoAtendida(c: PoolClient, negocio: string, opId: string, q: QuienCancela): Promise<Cancelada | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  const u = await c.query<{ razon: Razon; plan: boolean }>(
    `update operations o set status = 'cancelled', cancelled_by = $3, cancelled_at = now(), cancel_reason = case when ${LLEGO_SIN_MAS} then 'nadie_vino' else 'no_atendio' end, details = o.details || '{"perdio": false}'::jsonb, updated_at = now()
      where o.id = $1::bigint and o.business_id = $2 and ${NADIE_ATENDIO} and exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')
      returning o.cancel_reason as razon, o.details ? 'plan' as plan`, [opId, negocio, q.por]);
  if (!u.rowCount) return null;
  const { razon, plan } = u.rows[0]!, casa = razon === "nadie_vino";
  await (await import("./urgencia-otra")).cayoEm(c, opId, "late");
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [opId]);
  if (!(await hayAcceso(c))) await ponerAcceso(c, { negocio }); // sin declarar quién pide, el cobro no se vería y no quedaría anotado
  await (await import("./citas-salidas")).deberDevolucion(c, { opId, razon, actorId: q.actorId }); // lo que se debe, en la misma transacción
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $2, $3, $4::jsonb)`, [opId, q.por === "business" ? "member" : q.por, q.actorId, JSON.stringify((casa ? NOTA_CASA : NOTA)[q.por])]);
  return { rep: casa && plan ? await (await import("./planes")).reponerVisita(c, opId, "nollego") : null, casa }; // el plan ya la pagó
}

/* La cita se canceló por otro camino y ya vuelve todo lo pagado («No llegó», o la canceló el negocio): el «No me atendieron» que seguía abierto se cierra con su motivo, para que nadie
   lo decida después. Dentro de la transacción que canceló, con la cita bloqueada. */
export async function cerrarNoAtendida(c: PoolClient, opId: string, motivo: string, por: "system" | "user" = "system"): Promise<boolean> {
  const h = (await c.query<{ id: string }>(`update help_requests set status = 'resolved', closed_by = $3, resolved_at = now(), updated_at = now(), resolution = $2
      where operation_id = $1::bigint and reason = 'noatendio' and status <> 'resolved' returning id::text`, [opId, motivo, por])).rows[0];
  if (h) await c.query(`update queue_items set status = 'decided', decision = 'cerrada', reason = $2, decided_at = now() where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [h.id, motivo]);
  return !!h;
}

/* La solicitud que ya había cuando dijo «No ha llegado nadie» (ayuda-cita › pasarANadie) vuelve como estaba: la que tenía el equipo sigue en su cola, y la que esperaba al negocio, con el plazo entero otra vez. */
async function volverALaDeAntes(c: PoolClient, opId: string, motivo: string): Promise<boolean> {
  const h = (await c.query<{ id: string; hoy: string; antes: string }>(`select id::text, status as hoy, first_version->>'status' as antes from help_requests
      where operation_id = $1::bigint and reason = 'noatendio' and status <> 'resolved' and first_version ? 'por' for update`, [opId])).rows[0];
  if (!h) return false;
  await c.query(`update help_requests h set reason = x->>'reason', wants = x->>'wants', body = nullif(x->>'body', ''), amount_cents = (x->>'amount')::int, status = x->>'status', decision = x->>'decision', offer_cents = (x->>'offer')::int,
          reply = x->>'reply', reply_at = (x->>'replyAt')::timestamptz, reply_by = (x #>> '{por,reply}')::uuid, resolution = x->>'resolution', resolved_at = (x->>'resolvedAt')::timestamptz, resolved_by = (x #>> '{por,resolved}')::uuid, closed_by = x->>'closedBy',
          escalated_at = (x #>> '{por,escalado}')::timestamptz, escalated_by = x #>> '{por,escalado_por}', widened_at = null, first_version = null, updated_at = now()
     from (select first_version as x from help_requests where id = $1::bigint) v where h.id = $1::bigint`, [h.id]);
  if (h.antes === "open") {
    const z = (await c.query<{ biz: string }>(`update help_requests set respond_by = plazo_ayuda(business_id, now()), updated_at = now() where id = $1::bigint returning business_id as biz`, [h.id])).rows[0]!;
    await (await import("./ayuda-de-quien")).pasarLoDeAntes(c, z.biz, opId); // si mientras tanto cambió el dueño, sigue con el equipo
  }
  if (h.hoy === "escalated" && h.antes !== "escalated") await c.query(`update queue_items set status = 'decided', decision = 'cerrada', reason = $2, decided_at = now() where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [h.id, motivo]);
  return true;
}

/* 31 dic · «Ya llegaron»: quien dijo «No ha llegado nadie» lo retira mientras no se haya cancelado, con la cita tomada como todos. Si el barrido, el negocio o el equipo la canceló antes, no hace nada. */
export async function yaLlegaron(opId: string, negocio: string, userId: string): Promise<boolean> {
  const si = await tx(async (c) => {
    await ponerAcceso(c, { usuario: userId });
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and o.user_id = $2 and ${LLEGO_SIN_MAS} for update of o`, [opId, userId])).rowCount) return false;
    const motivo = "El cliente dijo que ya llegaron: la visita sigue.";
    if (!(await volverALaDeAntes(c, opId, motivo)) && !(await cerrarNoAtendida(c, opId, motivo, "user"))) return false;
    await c.query(`update operations set details = details || jsonb_build_object('espero', now()), updated_at = now() where id = $1::bigint`, [opId]); // queda dicho que esperaba: «No había nadie» ya no se marca (citas-salidas)
    return true;
  });
  if (!si) return false;
  const o = (await db().query<{ num: string; cliente: string | null }>(`select o.number as num, nullif(u.first_name, '') as cliente from operations o join users u on u.id = o.user_id where o.id = $1::bigint`, [opId])).rows[0];
  if (o) await (await import("./avisos")).avisarNegocio(negocio, "biz_nadie_retira", { cliente: o.cliente ?? { es: "El cliente", en: "The client" }, num: o.num }, { href: `/panel/${negocio}/hoy?det=cita:${o.num}`, ref: ["appointment", o.num] });
  return true;
}

type Fila = { id: string; num: string; uid: string; biz: string; negocio: string; cliente: string | null; rubro: string | null; razon: Razon; deHoy: boolean; dia: string; dia_en: string; hora: string; hid: string };
/* Después de la transacción que la canceló: el dinero y los avisos con lo que de verdad pasó. Contesta lo mismo, dicho al negocio (vacío: no había dinero). */
export async function devolverNoAtendida(opId: string, hecha: Cancelada | null = null): Promise<Bi> {
  const o = (await qAcceso<Fila>({ sistema: "citas-no-atendida" },
    `select o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, ${AYUDA_DE_HOY()} as "deHoy", o.details->>'rubro' as rubro, o.cancel_reason as razon, h.id::text as hid,
            to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as hora
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id join help_requests h on h.operation_id = o.id and h.reason = 'noatendio'
      where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'cancelled' and o.cancel_reason in ('no_atendio', 'nadie_vino') order by h.id desc limit 1`, [opId])).rows[0];
  if (!o) return { es: "", en: "" };
  const deuda = llaveCita(o.razon, o.num, o.hid), L = await saldar(deuda);
  const { avisar, avisarNegocio } = await import("./avisos");
  const sal = o.rubro === "salud", casa = o.razon === "nadie_vino", con = L.length > 0, dia = { es: o.dia, en: o.dia_en }, t = dineroCliente(L), alNegocio = dineroNegocio(L);
  await avisar(o.uid, sal ? "sal_cita_noatendio" : casa ? "cita_nadie_vino" : "cita_noatendio", { negocio: o.negocio, dia, hora: o.hora, dinero: con ? { es: ` ${t.es}`, en: ` ${t.en}` } : "" }, { href: `/cita/${o.num}`, ref: ["appointment", o.num] });
  if (o.deHoy) await avisarNegocio(o.biz, sal ? "biz_sal_noatendio" : casa ? "biz_cita_nadie_vino" : "biz_cita_noatendio", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: o.num, dia, hora: o.hora, dinero: soloCobros(con ? alNegocio : "") }, { href: `/panel/${o.biz}/hoy?det=cita:${o.num}`, ref: ["appointment", o.num] });
  await dicho(deuda);
  if (hecha?.rep) await (await import("./planes")).avisarReposicion(o.num, hecha.rep, "otro");
  return alNegocio;
}

/* Cada minuto: las que el negocio no contestó en su plazo. */
export async function barrerNoAtendidas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasNoAtendidas");
  const L = (await db().query<{ id: string; op: string; biz: string }>(
    `select h.id::text, h.operation_id::text as op, h.business_id as biz from help_requests h join operations o on o.id = h.operation_id
      where h.status = 'open' and h.reason = 'noatendio' and ${AYUDA_VENCIDA("h.")} and ${NADIE_ATENDIO} and not cita_en_disputa(o.id)
      order by h.created_at, h.id limit 100`)).rows;
  await B.cada(L, (x) => `solicitud ${x.id}`, async (x) => {
    const si = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-no-atendida" });
      // La cita primero (el orden de todos los pasos) y la solicitud después: si el negocio respondió en este momento, no se cancela.
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const h = await c.query(`select 1 from help_requests where id = $1::bigint and status = 'open' and not cita_en_disputa(operation_id) for update`, [x.id]); // S-112 · con el banco decidiendo, espera
      const hecha = h.rowCount ? await cancelarNoAtendida(c, x.biz, x.op, { por: "system", actorId: null }) : null;
      if (!hecha) return null;
      await c.query(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(),
                            resolution = 'El negocio no contestó a tiempo: la cita quedó cancelada y vuelve lo que se haya pagado en la app.' where id = $1::bigint`, [x.id]);
      return hecha;
    });
    if (si) await devolverNoAtendida(x.op, si);
  });
  B.fin();
  return L.length;
}

/* S-85 · «Sí se atendió»: la cita espera cita_sinmarcar_h desde la respuesta (lib/citas-salidas › RECLAMO_ABIERTO) y después se cierra; el aviso lleva esa hora. */
export async function avisarSiAtendio(numero: string) {
  const { avisar } = await import("./avisos"), { hrefAyuda } = await import("./ayuda-cita");
  const h = (await db().query<{ uid: string; hnum: string; negocio: string; sal: boolean; casa: boolean; hasta: Limite }>(
    `select h.user_id::text as uid, h.number as hnum, b.name as negocio, o.details->>'rubro' = 'salud' as sal, o.status_detail = 'in' as casa, ${LIMITE_SQL(`(h.reply_at + make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))`, "ci.timezone")} as hasta
       from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id join cities ci on ci.id = o.city_id
      where o.number = $1 and h.reason = 'noatendio' and h.status = 'answered'`, [numero])).rows[0];
  if (h) await avisar(h.uid, h.sal ? "sal_noat_si" : h.casa ? "cita_nadie_si" : "cita_noat_si", { negocio: h.negocio, hasta: limiteAviso(h.hasta) }, { href: hrefAyuda(numero), ref: ["help", h.hnum] });
}
