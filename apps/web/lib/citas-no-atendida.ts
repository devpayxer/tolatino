import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, ponerAcceso } from "./acceso-db";
import { CITA_SIN_EMPEZAR } from "./ayuda-etapa";
import { devolverAlCancelar } from "./cobros";
import { db, tx } from "./db";
import { cfgSql } from "./config";
import { dineroAlCancelar, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { AYUDA_VENCIDA } from "./plazo-negocio";
import { LIMITE_SQL } from "./citas-salidas";
import { limiteAviso, type Limite } from "./plazo-txt";

/* 22 dic (Citas · salidas, S3/S4) · «No me atendieron»: el cliente llegó al local a su hora y nadie empezó su cita. Se pide por la Ayuda (lib/ayuda-cita.ts) y no se devuelve solo:
   - el negocio lo acepta → la cita se cancela y vuelve todo lo pagado;   - el equipo de To'Latino le da la razón → lo mismo;
   - el negocio no contesta en su plazo (help_requests.respond_by: Configuración · ayuda_negocio_h, con su horario) → lo mismo, con el barrido (barrerNoAtendidas).
   cancelarNoAtendida va DENTRO de la transacción de quien llama, con el candado de la cita y su fila: si el negocio ya la empezó, o alguien la cerró o la canceló, no hace nada
   (gana uno). El dinero va después (devolverNoAtendida), por devolverAlCancelar y con la llave de la solicitud: una sola devolución, la pida quien la pida. */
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
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [opId]);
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

type Fila = { id: string; num: string; uid: string; biz: string; negocio: string; cliente: string | null; rubro: string | null; dia: string; dia_en: string; hora: string; hid: string; hnum: string; pid: string | null; pay: string | null; amount: number | null; refunded: number | null };
/* Después de la transacción que la canceló: el dinero y los avisos con lo que de verdad pasó. */
export async function devolverNoAtendida(opId: string, actorId: string | null, avisa = true): Promise<DevCancelar> {
  const o = (await qAcceso<Fila>({ sistema: "citas-no-atendida" },
    `select o.id::text, o.number as num, o.user_id::text as uid, o.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, o.details->>'rubro' as rubro, h.id::text as hid, h.number as hnum,
            to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD') as dia_en, to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as hora,
            p.id::text as pid, p.status as pay, p.amount_cents as amount, p.refunded_cents as refunded
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id join help_requests h on h.operation_id = o.id
       left join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'cancelled' and o.cancel_reason = 'no_atendio'`, [opId])).rows[0];
  if (!o) return { e: "nada", monto: 0 };
  let d = await devolverAlCancelar(o, { actorId, motivo: "No atendieron la cita", idem: `ayr-${o.hid}-p${o.pid ?? 0}`, por: "policy" });
  if (d.e === "cobrada") d = await (await import("./citas-salidas")).devolverLoCobrado(o.id, { actorId, motivo: "No atendieron la cita", idem: `ayr-${o.hid}-p${o.pid ?? 0}`, por: "policy" }); // al soltarla resultó que ya estaba cobrada: se devuelve, con la misma llave
  if (!avisa) return d;
  const { avisar, avisarNegocio } = await import("./avisos");
  const sal = o.rubro === "salud", con = !!o.pay && o.pay !== "failed", dia = { es: o.dia, en: o.dia_en }, t = dineroAlCancelar(d);
  await avisar(o.uid, sal ? "sal_cita_noatendio" : "cita_noatendio", { negocio: o.negocio, dia, hora: o.hora, dinero: con ? { es: ` ${t.es}`, en: ` ${t.en}` } : "" }, { href: `/cita/${o.num}`, ref: ["appointment", o.num] });
  await avisarNegocio(o.biz, sal ? "biz_sal_noatendio" : "biz_cita_noatendio", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: o.num, dia, hora: o.hora, dinero: con ? dineroAlNegocio(d) : "" }, { href: `/panel/${o.biz}/hoy?det=cita:${o.num}`, ref: ["appointment", o.num] });
  return d;
}

/* Cada minuto: las que el negocio no contestó en su plazo; y el dinero de una ya cancelada que no llegó a pedirse (el proceso se cortó, u otra devolución iba en camino). */
export async function barrerNoAtendidas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasNoAtendidas");
  const L = (await db().query<{ id: string; op: string; biz: string }>(
    `select h.id::text, h.operation_id::text as op, h.business_id as biz from help_requests h join operations o on o.id = h.operation_id
      where h.status = 'open' and h.reason = 'noatendio' and ${AYUDA_VENCIDA("h.")} and ${CITA_SIN_EMPEZAR}
      order by h.created_at, h.id limit 100`)).rows;
  await B.cada(L, (x) => `solicitud ${x.id}`, async (x) => {
    const si = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-no-atendida" });
      // La cita primero (el orden de todos los pasos) y la solicitud después: si el negocio respondió en este momento, no se cancela.
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const h = await c.query(`select 1 from help_requests where id = $1::bigint and status = 'open' for update`, [x.id]);
      if (!h.rowCount || !(await cancelarNoAtendida(c, x.biz, x.op, { por: "system", actorId: null }))) return false;
      await c.query(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(),
                            resolution = 'El negocio no contestó a tiempo: la cita quedó cancelada y se devuelve lo pagado.' where id = $1::bigint`, [x.id]);
      return true;
    });
    if (si) await devolverNoAtendida(x.op, null);
  });
  const R = (await qAcceso<{ op: string }>({ sistema: "citas-no-atendida" },
    `select o.id::text as op from operations o join help_requests h on h.operation_id = o.id join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.kind = 'appointment' and o.status = 'cancelled' and o.cancel_reason = 'no_atendio' and o.cancelled_at between now() - interval '30 days' and now() - interval '2 minutes'
        and p.status in ('captured', 'partially_refunded') and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = 'ayr-' || h.id::text || '-p' || p.id::text))
      order by o.cancelled_at, o.id limit 100`)).rows;
  await B.cada(R, (x) => `devolver ${x.op}`, (x) => devolverNoAtendida(x.op, null, false));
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
