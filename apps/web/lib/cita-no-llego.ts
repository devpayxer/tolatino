import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { A_DOMICILIO, DESHACE_SQL, HOGAR_NO_ENTRO, SIFUI_HASTA, TOCA_VOLVER_SQL } from "./ayuda-etapa";
import { cfgSql, valor } from "./config";
import { llaveCita, MOTIVO } from "./cita-razones";
import { db, tx } from "./db";
import { decir, dicho, dineroCliente, dineroNegocio, saldar, seDebe } from "./devolucion-sola";
import { usd } from "./dinero-comun";
import { AYUDA_DE_HOY } from "./de-quien-sql";
import { AYUDA_VENCIDA, LIMITE_SQL } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";

/* 24 dic (cierre de Belleza, S-104 y POR-10) · Lo que pasa después de que el negocio marca «No llegó» (o «No había nadie»), en todas las categorías con cita:
   - abrirEspera, en la transacción que lo marca: queda escrito hasta cuándo puede contestar la persona (Configuración · cita_nollego_resp_h).
   - «Sí fui» es una Ayuda con su propio motivo ('sifui', lib/ayuda-cita.ts): el negocio contesta; si no está de acuerdo, decide el equipo con lo que muestren los dos.
   - Si el negocio calla en su plazo, lo pagado vuelve a la persona (barrerSiFui). Si ella no contesta, vale lo que marcó el negocio.
   - S-134 · En Hogar, «No pude entrar» con el aviso del cliente: el depósito vuelve siempre, pasados los minutos de «Me equivoqué» (barrerNoEntro). Lo que conteste lo mira el equipo.
   - Mientras corre la espera o el reclamo sigue abierto, el depósito está detenido: el panel no lo cuenta como suyo (ayuda-etapa › DETENIDO_SQL).
   - deshacerNoLlego: el negocio se equivocó. Los primeros minutos (cita_nollego_deshacer_min) la cita vuelve a como estaba, si la persona no ha contestado.
   Profesionales tiene su «Sí estuve» (lib/total-escrito.ts), que reabre el caso: no pasa por aquí. Con alias o = operations. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
/* En la transacción que la deja en 'done'/'noshow', con la cita bloqueada. `de`: el paso en que estaba, para poder deshacerlo. Contesta la hora límite, dicha en la zona de la cita. */
export async function abrirEspera(c: Q, opId: string, de: string | null): Promise<Bi> {
  const h = (await c.query<{ hasta: Limite }>(
    `update operations o set details = o.details || jsonb_build_object('nl', jsonb_strip_nulls(jsonb_build_object('hasta', now() + make_interval(hours => ${cfgSql("cita_nollego_resp_h")}), 'de', $2::text, 'vuelve', case when ${HOGAR_NO_ENTRO} then true end)))
       from cities ci where o.id = $1::bigint and ci.id = o.city_id and o.status = 'done' and o.status_detail = 'noshow'
     returning ${LIMITE_SQL(SIFUI_HASTA, "ci.timezone")} as hasta`, [opId, de || null])).rows[0];
  if (!h) throw new Error("abrirEspera: la cita no quedó como «No llegó»");
  return limiteAviso(h.hasta);
}
/* Lo que se le pide que diga: en el local, que sí fue; a domicilio, que sí estuvo; si había avisado que no estaría y dejó cómo entrar (lib/no-pude-entrar.ts), que no fue así. */
export type DondeEspera = "local" | "casa" | "ausente" | "vuelve"; // vuelve: como ausente, y el depósito vuelve al cliente siempre (S-134)
const SI_NO_ES: Record<DondeEspera, Bi> = { local: { es: "Si sí fuiste", en: "If you did come" }, casa: { es: "Si sí estuviste", en: "If you were there" }, ausente: { es: "Si no fue así", en: "If that is not right" }, vuelve: { es: "Si no fue así", en: "If that is not right" } };
/* La cola del aviso: hasta cuándo puede contestar y qué pasa con su depósito mientras tanto. */
export const dineroEspera = (hasta: Bi, queda: number, donde: DondeEspera): Bi => { const S = SI_NO_ES[donde]; return queda && donde === "vuelve"
  ? { es: ` Tu depósito de ${usd(queda)} vuelve a tu tarjeta. ${S.es}, dilo en tu cita antes de las ${hasta.es}.`, en: ` Your ${usd(queda)} deposit goes back to your card. ${S.en}, say so in your booking before ${hasta.en}.` }
  : queda
  ? { es: ` ${S.es}, dilo en tu cita antes de las ${hasta.es}. Hasta entonces tu depósito de ${usd(queda)} queda detenido; si no dices nada, se lo queda el negocio.`, en: ` ${S.en}, say so in your booking before ${hasta.en}. Until then your ${usd(queda)} deposit is on hold; if you say nothing, the business keeps it.` }
  : { es: ` ${S.es}, dilo en tu cita antes de las ${hasta.es}. No se te cobra nada.`, en: ` ${S.en}, say so in your booking before ${hasta.en}. You are not charged anything.` }; };

/* «Me equivoqué»: con el candado del negocio y la fila tomados por citaPaso. La cita vuelve a confirmada, en el paso en que estaba, y la cuota del plan gratis también. */
export async function deshacerNoLlego(c: Q, opId: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const u = await c.query(
    `update operations o set status = 'confirmed', status_detail = o.details #>> '{nl,de}', done_at = null, details = o.details - 'nl' - 'ausencia', updated_at = now()
      where o.id = $1::bigint and ${DESHACE_SQL}`, [opId]);
  if (u.rowCount) return { ok: true };
  const m = await valor("cita_nollego_deshacer_min");
  const dijo = (await c.query(`select 1 from help_requests where operation_id = $1::bigint and reason = 'sifui'`, [opId])).rowCount;
  return { ok: false, msg: dijo ? { es: "El cliente ya contestó que no fue así. Míralo en la Ayuda de la cita.", en: "The customer already replied that it was not so. See it in the booking’s Help." }
    : { es: `Solo se puede deshacer durante ${m} minutos. Si no fue así, el cliente puede decirlo desde su cita.`, en: `It can only be undone for ${m} minutes. If it was not so, the customer can say it from their booking.` } };
}

/* Cada minuto: dijo «Sí fui» (o «Sí estuve») y el negocio no contestó en su plazo. Las de «No pude entrar» (details.ausencia) las decide el equipo: aquí no se tocan. Lo pagado vuelve; la deuda se escribe en la misma transacción que cierra la solicitud y la termina devolucion-sola. */
export async function barrerSiFui(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasSiFui");
  const L = (await db().query<{ id: string; op: string; biz: string; num: string; dom: boolean }>(
    `select h.id::text, h.operation_id::text as op, h.business_id as biz, o.number as num, ${A_DOMICILIO} as dom from help_requests h join operations o on o.id = h.operation_id
      where h.status = 'open' and h.reason = 'sifui' and not o.details ? 'ausencia' and ${AYUDA_VENCIDA("h.")} and not cita_en_disputa(o.id) and ${AYUDA_DE_HOY()} order by h.created_at, h.id limit 100`)).rows;
  await B.cada(L, (x) => `solicitud ${x.id}`, async (x) => {
    const llave = llaveCita("no_atendio", x.num, x.id);
    const si = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-si-fui" });
      // El mismo orden de todos los pasos: el candado del negocio, la cita y la solicitud. Si respondió en este momento, decide su respuesta.
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const h = await c.query(`update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now(), updated_at = now(),
              resolution = $2 where id = $1::bigint and status = 'open' and reason = 'sifui' and not cita_en_disputa(operation_id)`, [x.id, `El negocio no contestó a tiempo: vale que sí ${x.dom ? "estuviste" : "fuiste"}. Si pagaste en la app, vuelve a ti.`]); // S-112
      if (!h.rowCount) return false;
      await seDebe(c, { opId: x.op, idem: llave, motivo: x.dom ? { es: "Dijo que sí estuvo y el negocio no contestó", en: "They said they were there and the business did not reply" } : { es: "Dijo que sí fue y el negocio no contestó", en: "They said they came and the business did not reply" }, por: "policy", actorId: null, kinds: ["deposit"] });
      // Doctores: la línea de tiempo no se borra y su «No llegó» sí (olvidarNoLlego): lo que se resolvió queda en la solicitud.
      await c.query(`insert into operation_events (operation_id, kind, actor, note) select o.id, 'noshow_reply', 'system', $2::jsonb from operations o where o.id = $1::bigint and o.details->>'rubro' is distinct from 'salud'`, [x.op, JSON.stringify({ es: `El negocio no contestó «${x.dom ? "Sí estuve" : "Sí fui"}»: vale lo que dijo el cliente`, en: "The business did not answer “I was there”: the customer’s word stands" })]);
      return true;
    });
    if (!si) return;
    const P = await saldar(llave);
    const o = (await qAcceso<{ uid: string; negocio: string; cliente: string | null; sal: boolean; deHoy: boolean; dia: string; dia_en: string }>({ sistema: "citas-si-fui" },
      `select o.user_id::text as uid, b.name as negocio, nullif(u.first_name, '') as cliente, o.details->>'rubro' = 'salud' as sal, ${AYUDA_DE_HOY()} as "deHoy", to_char(o.scheduled_at at time zone ci.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone ci.timezone, 'FMMM/FMDD') as dia_en
         from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id join users u on u.id = o.user_id join help_requests h on h.id = $2::bigint where o.id = $1::bigint`, [x.op, x.id])).rows[0]!;
    const { avisar, avisarNegocio } = await import("./avisos"), con = P.length > 0, t = dineroCliente(P), dia = { es: o.dia, en: o.dia_en };
    await avisar(o.uid, o.sal ? "sal_sifui_ok" : x.dom ? "cita_siestuve_ok" : "cita_sifui_ok", { negocio: o.negocio, dia, dinero: con ? { es: ` ${t.es}`, en: ` ${t.en}` } : "" }, { href: `/cita/${x.num}`, ref: ["appointment", x.num], unaVez: `sifui:${x.id}` });
    if (o.deHoy) await avisarNegocio(x.biz, o.sal ? "biz_sal_sifui_ok" : x.dom ? "biz_cita_siestuve_ok" : "biz_cita_sifui_ok", { cliente: o.cliente ?? { es: "Cliente", en: "Customer" }, num: x.num, dia, dinero: soloCobros(con ? dineroNegocio(P) : "") }, { href: `/panel/${x.biz}/hoy?det=cita:${x.num}`, ref: ["appointment", x.num], unaVez: `sifui:${x.id}` });
    await dicho(llave);
  });
  B.fin();
  return L.length;
}

/* Seguridad · S-134 · Cada minuto: «No pude entrar» en Hogar cuando el cliente había avisado (ayuda-etapa › TOCA_VOLVER_SQL). El depósito vuelve una sola vez, conteste o no; si contestó, su Ayuda sigue con el equipo.
   Con el candado del negocio y la cita se lee otra vez: gana «Me equivoqué» o el barrido, nunca los dos. Sin nada cobrado que devolver no hay deuda ni aviso; lo que ya devolvió el equipo no vuelve otra vez, y una disputa espera (devolucion-sola). */
export async function barrerNoEntro(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("citasNoEntro");
  const L = (await db().query<{ op: string; biz: string; num: string }>(`select o.id::text as op, o.business_id as biz, o.number as num from operations o where o.kind = 'appointment' and o.details ? 'ausencia' and ${TOCA_VOLVER_SQL} order by o.done_at, o.id limit 100`)).rows;
  await B.cada(L, (x) => `cita ${x.num}`, async (x) => {
    const llave = llaveCita("no_entro", x.num);
    const debe = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "citas-no-entro" });
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
      const u = await c.query(`update operations o set details = jsonb_set(o.details, '{nl}', o.details->'nl' || jsonb_build_object('vuelve', true, 'dev', now())) where o.id = $1::bigint and ${TOCA_VOLVER_SQL}`, [x.op]);
      if (!u.rowCount) return false;
      if (!(await c.query(`select 1 from payments p where p.operation_id = $1::bigint and p.kind = 'deposit' and p.status in ('held', 'captured', 'partially_refunded') limit 1`, [x.op])).rowCount) return false;
      await seDebe(c, { opId: x.op, idem: llave, motivo: MOTIVO.no_entro!, por: "policy", actorId: null, kinds: ["deposit"] });
      return true;
    });
    if (debe) await decir(llave, await saldar(llave), true); // a las dos partes, con lo que pasó de verdad; si se corta antes, lo termina barrerDeudas con el mismo aviso
  });
  B.fin();
  return L.length;
}
