import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { DESHACE_SQL, SIFUI_HASTA } from "./ayuda-etapa";
import { cfgSql, valor } from "./config";
import { llaveCita } from "./cita-razones";
import { db, tx } from "./db";
import { dicho, dineroCliente, dineroNegocio, saldar, seDebe } from "./devolucion-sola";
import { usd } from "./dinero-comun";
import { AYUDA_VENCIDA, LIMITE_SQL } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";

/* 24 dic (cierre de Belleza, S-104 y POR-10) · Lo que pasa después de que el negocio marca «No llegó» (o «No había nadie»), en todas las categorías con cita:
   - abrirEspera, en la transacción que lo marca: queda escrito hasta cuándo puede contestar la persona (Configuración · cita_nollego_resp_h).
   - «Sí fui» es una Ayuda con su propio motivo ('sifui', lib/ayuda-cita.ts): el negocio contesta; si no está de acuerdo, decide el equipo con lo que muestren los dos.
   - Si el negocio calla en su plazo, lo pagado vuelve a la persona (barrerSiFui). Si ella no contesta, vale lo que marcó el negocio.
   - Mientras corre la espera o el reclamo sigue abierto, el depósito está detenido: el panel no lo cuenta como suyo (ayuda-etapa › DETENIDO_SQL).
   - deshacerNoLlego: el negocio se equivocó. Los primeros minutos (cita_nollego_deshacer_min) la cita vuelve a como estaba, si la persona no ha contestado.
   Profesionales tiene su «Sí estuve» (lib/total-escrito.ts), que reabre el caso: no pasa por aquí. Con alias o = operations. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
/* En la transacción que la deja en 'done'/'noshow', con la cita bloqueada. `de`: el paso en que estaba, para poder deshacerlo. Contesta la hora límite, dicha en la zona de la cita. */
export async function abrirEspera(c: Q, opId: string, de: string | null): Promise<Bi> {
  const h = (await c.query<{ hasta: Limite }>(
    `update operations o set details = o.details || jsonb_build_object('nl', jsonb_strip_nulls(jsonb_build_object('hasta', now() + make_interval(hours => ${cfgSql("cita_nollego_resp_h")}), 'de', $2::text)))
       from cities ci where o.id = $1::bigint and ci.id = o.city_id and o.status = 'done' and o.status_detail = 'noshow'
     returning ${LIMITE_SQL(SIFUI_HASTA, "ci.timezone")} as hasta`, [opId, de || null])).rows[0];
  if (!h) throw new Error("abrirEspera: la cita no quedó como «No llegó»");
  return limiteAviso(h.hasta);
}
/* La cola del aviso: hasta cuándo puede contestar y qué pasa con su depósito mientras tanto. */
export const dineroEspera = (hasta: Bi, queda: number): Bi => queda
  ? { es: ` Si sí fuiste, dilo en tu cita antes de las ${hasta.es}. Hasta entonces tu depósito de ${usd(queda)} queda detenido; si no dices nada, se lo queda el negocio.`, en: ` If you did come, say so in your booking before ${hasta.en}. Until then your ${usd(queda)} deposit is on hold; if you say nothing, the business keeps it.` }
  : { es: ` Si sí fuiste, dilo en tu cita antes de las ${hasta.es}. No se te cobra nada.`, en: ` If you did come, say so in your booking before ${hasta.en}. You are not charged anything.` };

/* «Me equivoqué»: con el candado del negocio y la fila tomados por citaPaso. La cita vuelve a confirmada, en el paso en que estaba, y la cuota del plan gratis también. */
export async function deshacerNoLlego(c: Q, opId: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await c.query(
    `update operations o set status = 'confirmed', status_detail = o.details #>> '{nl,de}', done_at = null, details = o.details - 'nl', updated_at = now()
      where o.id = $1::bigint and ${DESHACE_SQL}`, [opId]);
  if (u.rowCount) return { ok: true };
  const m = await valor("cita_nollego_deshacer_min");
  const dijo = (await c.query(`select 1 from help_requests where operation_id = $1::bigint and reason = 'sifui'`, [opId])).rowCount;
  return { ok: false, msg: dijo ? { es: "El cliente ya dijo que sí fue. Contéstale en la Ayuda: si le das la razón, su depósito vuelve.", en: "The customer already said they came. Answer them in Help: if you agree, their deposit goes back." }
    : { es: `Solo se puede deshacer durante ${m} minutos. El cliente puede decir «Sí fui» y ahí le contestas.`, en: `It can only be undone for ${m} minutes. The customer can say “I was there” and you reply there.` } };
}

/* Cada minuto: dijo «Sí fui» y el negocio no contestó en su plazo. Lo pagado vuelve; la deuda se escribe en la misma transacción que cierra la solicitud y la termina devolucion-sola. */
export async function barrerSiFui(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasSiFui");
  const L = (await db().query<{ id: string; op: string; biz: string; num: string }>(
    `select h.id::text, h.operation_id::text as op, h.business_id as biz, o.number as num from help_requests h join operations o on o.id = h.operation_id
      where h.status = 'open' and h.reason = 'sifui' and ${AYUDA_VENCIDA("h.")} order by h.created_at, h.id limit 100`)).rows;
  await B.cada(L, (x) => `solicitud ${x.id}`, async (x) => {
    const llave = llaveCita("no_atendio", x.num, x.id);
    const si = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-si-fui" });
      // El mismo orden de todos los pasos: el candado del negocio, la cita y la solicitud. Si respondió en este momento, decide su respuesta.
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const h = await c.query(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(),
              resolution = 'El negocio no contestó a tiempo: vale que sí fuiste. Si pagaste en la app, vuelve a ti.' where id = $1::bigint and status = 'open' and reason = 'sifui'`, [x.id]);
      if (!h.rowCount) return false;
      await seDebe(c, { opId: x.op, idem: llave, motivo: { es: "Dijo que sí fue y el negocio no contestó", en: "They said they came and the business did not reply" }, por: "policy", actorId: null, kinds: ["deposit"] });
      // Doctores: la línea de tiempo no se borra y su «No llegó» sí (olvidarNoLlego): lo que se resolvió queda en la solicitud.
      await c.query(`insert into operation_events (operation_id, kind, actor, note) select o.id, 'noshow_reply', 'system', $2::jsonb from operations o where o.id = $1::bigint and o.details->>'rubro' is distinct from 'salud'`, [x.op, JSON.stringify({ es: "El negocio no contestó «Sí fui»: vale lo que dijo el cliente", en: "The business did not answer “I was there”: the customer’s word stands" })]);
      return true;
    });
    if (!si) return;
    const P = await saldar(llave);
    const o = (await qAcceso<{ uid: string; negocio: string; cliente: string | null; sal: boolean; dia: string; dia_en: string }>({ sistema: "citas-si-fui" },
      `select o.user_id::text as uid, b.name as negocio, nullif(u.first_name, '') as cliente, o.details->>'rubro' = 'salud' as sal, to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD') as dia_en
         from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id where o.id = $1::bigint`, [x.op])).rows[0]!;
    const { avisar, avisarNegocio } = await import("./avisos"), con = P.length > 0, t = dineroCliente(P), dia = { es: o.dia, en: o.dia_en };
    await avisar(o.uid, o.sal ? "sal_sifui_ok" : "cita_sifui_ok", { negocio: o.negocio, dia, dinero: con ? { es: ` ${t.es}`, en: ` ${t.en}` } : "" }, { href: `/cita/${x.num}`, ref: ["appointment", x.num], unaVez: `sifui:${x.id}` });
    await avisarNegocio(x.biz, o.sal ? "biz_sal_sifui_ok" : "biz_cita_sifui_ok", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: x.num, dia, dinero: con ? dineroNegocio(P) : "" }, { href: `/panel/${x.biz}/hoy?det=cita:${x.num}`, ref: ["appointment", x.num], unaVez: `sifui:${x.id}` });
    await dicho(llave);
  });
  B.fin();
  return L.length;
}
