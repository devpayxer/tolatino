import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { CITA_SIN_EMPEZAR } from "./ayuda-etapa";
import { db, tx } from "./db";
import { cfgSql } from "./config";
import { dicho, dineroCliente, dineroNegocio, saldar } from "./devolucion-sola";
import { llaveCita } from "./cita-razones";
import { AYUDA_VENCIDA } from "./plazo-negocio";
import { LIMITE_SQL } from "./citas-salidas";
import { limiteAviso, type Limite } from "./plazo-txt";

/* 22 dic (Citas · salidas, S3/S4) · «No me atendieron»: el cliente llegó al local a su hora y nadie empezó su cita. Se pide por la Ayuda (lib/ayuda-cita.ts) y no se devuelve solo:
   - el negocio lo acepta → la cita se cancela y vuelve todo lo pagado;   - el equipo de To'Latino le da la razón → lo mismo;
   - el negocio no contesta en su plazo (help_requests.respond_by: Configuración · ayuda_negocio_h, con su horario) → lo mismo, con el barrido (barrerNoAtendidas).
   cancelarNoAtendida va DENTRO de la transacción de quien llama, con el candado de la cita y su fila: si el negocio ya la empezó, o alguien la cerró o la canceló, no hace nada
   (gana uno). Lo que se debe queda escrito ahí mismo, con la llave de la solicitud, y el dinero va después
   (devolverNoAtendida › devolucion-sola): una sola devolución, la pida quien la pida; si el proceso se corta, la termina barrerDeudas. */
type Bi = { es: string; en: string };
export type QuienCancela = { por: "business" | "admin" | "system"; actorId: string | null };
const NOTA: Record<QuienCancela["por"], Bi> = {
  business: { es: "El negocio aceptó que no atendió la cita: queda cancelada", en: "The business accepted it did not see the client: booking cancelled" },
  admin: { es: "To'Latino revisó: no atendieron la cita; queda cancelada", en: "To'Latino reviewed: the client was not seen; booking cancelled" },
  system: { es: "El negocio no contestó «No me atendieron»: la cita queda cancelada", en: "The business did not answer “They did not see me”: booking cancelled" },
};

export async function cancelarNoAtendida(c: PoolClient, negocio: string, opId: string, q: QuienCancela): Promise<boolean> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  const u = await c.query(
    `update operations o set status = 'cancelled', cancelled_by = $3, cancelled_at = now(), cancel_reason = 'no_atendio', details = o.details || '{"perdio": false}'::jsonb, updated_at = now()
      where o.id = $1::bigint and o.business_id = $2 and ${CITA_SIN_EMPEZAR} and exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')`, [opId, negocio, q.por]);
  if (!u.rowCount) return false;
  await (await import("./urgencia-otra")).cayoEm(c, opId, "late");
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [opId]);
  if (!(await hayAcceso(c))) await ponerAcceso(c, { negocio }); // sin declarar quién pide, el cobro no se vería y no quedaría anotado
  await (await import("./citas-salidas")).deberDevolucion(c, { opId, razon: "no_atendio", actorId: q.actorId }); // lo que se debe, en la misma transacción
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $2, $3, $4::jsonb)`, [opId, q.por === "business" ? "member" : q.por, q.actorId, JSON.stringify(NOTA[q.por])]);
  return true;
}

/* La cita se canceló por otro camino y ya vuelve todo lo pagado («No llegó», o la canceló el negocio): el «No me atendieron» que seguía abierto se cierra con su motivo, para que nadie
   lo decida después. Dentro de la transacción que canceló, con la cita bloqueada. */
export async function cerrarNoAtendida(c: PoolClient, opId: string, motivo: string): Promise<void> {
  const h = (await c.query<{ id: string }>(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(), resolution = $2
      where operation_id = $1::bigint and reason = 'noatendio' and status <> 'resolved' returning id::text`, [opId, motivo])).rows[0];
  if (h) await c.query(`update queue_items set status = 'decided', decision = 'cerrada', reason = $2, decided_at = now() where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [h.id, motivo]);
}

type Fila = { id: string; num: string; uid: string; biz: string; negocio: string; cliente: string | null; rubro: string | null; dia: string; dia_en: string; hora: string; hid: string };
/* Después de la transacción que la canceló: el dinero y los avisos con lo que de verdad pasó. Contesta lo mismo, dicho al negocio (vacío: no había dinero). */
export async function devolverNoAtendida(opId: string): Promise<Bi> {
  const o = (await qAcceso<Fila>({ sistema: "citas-no-atendida" },
    `select o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, o.details->>'rubro' as rubro, h.id::text as hid,
            to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as hora
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id join help_requests h on h.operation_id = o.id and h.reason = 'noatendio'
      where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'cancelled' and o.cancel_reason = 'no_atendio' order by h.id desc limit 1`, [opId])).rows[0];
  if (!o) return { es: "", en: "" };
  const deuda = llaveCita("no_atendio", o.num, o.hid), L = await saldar(deuda);
  const { avisar, avisarNegocio } = await import("./avisos");
  const sal = o.rubro === "salud", con = L.length > 0, dia = { es: o.dia, en: o.dia_en }, t = dineroCliente(L), alNegocio = dineroNegocio(L);
  await avisar(o.uid, sal ? "sal_cita_noatendio" : "cita_noatendio", { negocio: o.negocio, dia, hora: o.hora, dinero: con ? { es: ` ${t.es}`, en: ` ${t.en}` } : "" }, { href: `/cita/${o.num}`, ref: ["appointment", o.num] });
  await avisarNegocio(o.biz, sal ? "biz_sal_noatendio" : "biz_cita_noatendio", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: o.num, dia, hora: o.hora, dinero: soloCobros(con ? alNegocio : "") }, { href: `/panel/${o.biz}/hoy?det=cita:${o.num}`, ref: ["appointment", o.num] });
  await dicho(deuda);
  return alNegocio;
}

/* Cada minuto: las que el negocio no contestó en su plazo. */
export async function barrerNoAtendidas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasNoAtendidas");
  const L = (await db().query<{ id: string; op: string; biz: string }>(
    `select h.id::text, h.operation_id::text as op, h.business_id as biz from help_requests h join operations o on o.id = h.operation_id
      where h.status = 'open' and h.reason = 'noatendio' and ${AYUDA_VENCIDA("h.")} and ${CITA_SIN_EMPEZAR} and not cita_en_disputa(o.id)
      order by h.created_at, h.id limit 100`)).rows;
  await B.cada(L, (x) => `solicitud ${x.id}`, async (x) => {
    const si = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-no-atendida" });
      // La cita primero (el orden de todos los pasos) y la solicitud después: si el negocio respondió en este momento, no se cancela.
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const h = await c.query(`select 1 from help_requests where id = $1::bigint and status = 'open' and not cita_en_disputa(operation_id) for update`, [x.id]); // S-112 · con el banco decidiendo, espera
      if (!h.rowCount || !(await cancelarNoAtendida(c, x.biz, x.op, { por: "system", actorId: null }))) return false;
      await c.query(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(),
                            resolution = 'El negocio no contestó a tiempo: la cita quedó cancelada y se devuelve lo pagado.' where id = $1::bigint`, [x.id]);
      return true;
    });
    if (si) await devolverNoAtendida(x.op);
  });
  B.fin();
  return L.length;
}

/* S-85 · «Sí se atendió»: la cita espera cita_sinmarcar_h desde la respuesta (lib/citas-salidas › RECLAMO_ABIERTO) y después se cierra; el aviso lleva esa hora. */
export async function avisarSiAtendio(numero: string) {
  const { avisar } = await import("./avisos"), { hrefAyuda } = await import("./ayuda-cita");
  const h = (await db().query<{ uid: string; hnum: string; negocio: string; sal: boolean; hasta: Limite }>(
    `select h.user_id::text as uid, h.number as hnum, b.name as negocio, o.details->>'rubro' = 'salud' as sal, ${LIMITE_SQL(`(h.reply_at + make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))`, "ci.timezone")} as hasta
       from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = h.business_id join cities ci on ci.id = o.city_id
      where o.number = $1 and h.reason = 'noatendio' and h.status = 'answered'`, [numero])).rows[0];
  if (h) await avisar(h.uid, h.sal ? "sal_noat_si" : "cita_noat_si", { negocio: h.negocio, hasta: limiteAviso(h.hasta) }, { href: hrefAyuda(numero), ref: ["help", h.hnum] });
}
