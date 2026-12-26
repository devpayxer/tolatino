import "server-only";
import { totalPagaSql } from "./reparto-comun";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
import { CAMINO_AVISO_HORAS, CAMINO_EQUIPO_HORAS, CON_DOORDASH_SQL, EN_CAMINO_SQL, NO_ENTREGADO_SQL, PLAZO_AVISO_SQL, PLAZO_EQUIPO_SQL, SALIO_SQL, SIN_LLEGAR_SQL } from "./entrega-tarde-comun";
import { NO_ENTREGA_SQL } from "./encargo-no-entregado-comun";
import { diasTxt, horasTxt } from "./plazo-txt";

type Bi = { es: string; en: string };

/* A-1, pieza 5 · Cómo va la entrega de un pedido del mercado (M-…) o de un envío de la tienda (A-…), para su ayuda (lib/ayuda-cita.ts); vaTarde la usa también
   en Comida.
   envio: lo lleva el negocio (no DoorDash) · sinLlegar: en camino y pasado su plazo · noEntregado: cerrado sin entregarse hace menos de 7 días ·
   cerrado: lo mismo, haga cuanto haga · camino: sigue en camino, con plazo o sin él. */
export type EntregaDe = { envio: boolean; sinLlegar: boolean; noEntregado: boolean; cerrado: boolean; camino: boolean };
export async function entregaDe(c: Pick<Pool | PoolClient, "query">, op: string): Promise<EntregaDe> {
  return (await c.query<EntregaDe>(
    `select coalesce(o.mode, 'pickup') = 'delivery' and not ${CON_DOORDASH_SQL} as envio, ${SIN_LLEGAR_SQL} as "sinLlegar", ${NO_ENTREGADO_SQL} as "noEntregado",
            coalesce(o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL}, false) as cerrado, coalesce(o.status = 'confirmed' and o.stage = 'on_the_way', false) as camino
       from operations o where o.id = $1::bigint and o.kind in ('order', 'market_order', 'hold')`, [op])).rows[0] ?? { envio: false, sinLlegar: false, noEntregado: false, cerrado: false, camino: false };
}

/* Para el detalle del panel: ¿este pedido con envío lleva en camino más que su plazo? */
export async function vaTarde(negocio: string, op: string): Promise<boolean> {
  return (await (await import("./acceso-db")).txAcceso({ negocio }, (c) => entregaDe(c, op))).sinLlegar;
}

/* A-1, pieza 6 (regla 14) · Un pedido con envío que sigue «En camino» demasiado: al negocio, una vez, al pasar su plazo; al equipo, una alerta entrega_stuck
   más tarde, que se cierra sola cuando el pedido se cierra. Los plazos, en entrega-tarde-comun. Solo avisa: no toca dinero ni estados. */
const TANDA = 100;
type Fila = { id: string; numero: string; kind: string; biz: string; negocio: string; ciudad: string; total: number; horas: number; aviso: boolean; alerta: boolean; equipo: boolean };
const llaveAviso = (id: string) => `dlv_camino:${id}`;
const hace = (horas: number): Bi => { const f = (es: boolean) => (horas < 48 ? horasTxt(Math.max(1, Math.floor(horas)), es) : diasTxt(Math.floor(horas / 24), es)); return { es: f(true), en: f(false) }; };
const DET: Record<string, string> = { order: "ped", market_order: "merc", hold: "apt" };

export async function barrerEntregasTarde(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("entregasTarde");
  // Los que faltan por avisar o por alertar, el que salió hace más tiempo primero. Todo lo que hace falta de cada uno viene en la misma consulta.
  await B.uno("avisar", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<Fila>(
    `select x.id::text, x.numero, x.kind, x.biz, x.negocio, x.ciudad, x.total, extract(epoch from now() - x.salio)::float8 / 3600 as horas, x.aviso, x.alerta, x.salio + x.p_equipo <= now() as equipo
       from (select o.id, o.number as numero, o.kind, o.business_id as biz, b.name as negocio, o.city_id as ciudad, coalesce(${totalPagaSql("o")}, 0) as total, ${SALIO_SQL} as salio, ${PLAZO_AVISO_SQL} as p_aviso, ${PLAZO_EQUIPO_SQL} as p_equipo,
                    exists (select 1 from notif_once n where n.key = 'dlv_camino:' || o.id) as aviso,
                    exists (select 1 from money_alerts a where a.kind = 'entrega_stuck' and a.subject_id = 'entrega:' || o.id) as alerta
               from operations o join businesses b on b.id = o.business_id
              where o.kind in ('order', 'market_order', 'hold') and ${EN_CAMINO_SQL} and not (o.id = any($1::bigint[]))) x
      where x.salio + x.p_aviso <= now() and (not x.aviso or not x.alerta and x.salio + x.p_equipo <= now())
      order by x.salio, x.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    const num = /^\d/.test(x.numero) ? `#${x.numero}` : x.numero, tiempo = hace(x.horas);
    // Cada uno por su cuenta: un aviso que no sale no deja al equipo sin su alerta.
    if (!x.aviso) await B.uno(`aviso ${x.id}`, async () => {
      const salio = await (await import("./avisos")).avisarNegocio(x.biz, "biz_dlv_camino", { num, tiempo },
        { href: `/panel/${x.biz}/hoy?det=${DET[x.kind]}:${x.numero}`, ref: [x.kind === "hold" ? "apartado" : "order", x.numero], unaVez: `biz_dlv_camino:${x.id}` });
      if (salio !== false) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [llaveAviso(x.id)]);
    });
    if (x.equipo && !x.alerta) await (await import("./dinero-alertas")).alertar("entrega_stuck", `entrega:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.ciudad, detalle: {
      es: `El pedido ${num} de ${x.negocio} salió hace ${tiempo.es} y sigue «En camino». Habla con el negocio: que lo marque «Entregado» o «No se pudo entregar»`,
      en: `${x.negocio}'s order ${num} left ${tiempo.en} ago and is still “On the way”. Contact the business: it should be marked “Delivered” or “Could not deliver”` } });
  }));
  // Las de un pedido que ya no está en camino (entregado, no entregado o cancelado) se cierran solas.
  await B.uno("cerrar", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a
      where a.kind = 'entrega_stuck' and a.subject_id like 'entrega:%' and not (a.subject_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and exists (select 1 from operations o where o.id = entero_o_nulo(substr(a.subject_id, 9)) and o.kind in ('order', 'market_order', 'hold') and (o.status <> 'confirmed' or o.stage is distinct from 'on_the_way'))
      order by a.id limit ${TANDA}`, [vistos])).rows, (x) => x.s, async (x) => {
    await (await import("./dinero-alertas")).cerrarAlertaSola("entrega_stuck", x.s, { es: "Cerrada sola: el pedido ya no está en camino.", en: "Closed by itself: the order is no longer on its way." });
  }));
  B.fin();
}

/* MER-0b · La misma regla (solo avisa) para lo que A-1 no miraba: un pedido del mercado aceptado, con su hora ya pasada y sin cerrar, sea «por preparar», «esperando el OK» o «listo» y nadie viene. Al
   negocio, una vez, a la hora; al equipo, una alerta a las 3, que se cierra sola cuando el pedido sale o se cierra. El negocio lo termina con lo que ya tiene (entregarlo o cancelarlo, que suelta lo retenido):
   aquí no se cobra ni se suelta nada. Lo que lleva DoorDash tiene su propio barrido. */
export const SIN_CERRAR_SQL = `(o.kind = 'market_order' and not o.mayoreo and o.status = 'confirmed' and o.stage is distinct from 'on_the_way' and not ${CON_DOORDASH_SQL})`;
/* Su hora, con los minutos de más que pidió el mercado. */
const SU_HORA = `coalesce(o.scheduled_at + make_interval(mins => o.extra_min), o.sent_at)`;
export async function barrerMercadoSinCerrar(): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("mercadoSinCerrar");
  await B.uno("avisar", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<Fila>(
    `select x.* from (select o.id::text, o.number as numero, o.kind, o.business_id as biz, b.name as negocio, o.city_id as ciudad, coalesce(${totalPagaSql("o")}, 0) as total, extract(epoch from now() - ${SU_HORA})::float8 / 3600 as horas,
            exists (select 1 from notif_once n where n.key = 'merc_abierto:' || o.id) as aviso, exists (select 1 from money_alerts a where a.kind = 'entrega_stuck' and a.subject_id = 'abierto:' || o.id) as alerta,
            ${SU_HORA} + make_interval(hours => ${CAMINO_EQUIPO_HORAS}) <= now() as equipo
       from operations o join businesses b on b.id = o.business_id
      where o.kind = 'market_order' and ${SIN_CERRAR_SQL} and ${SU_HORA} + make_interval(hours => ${CAMINO_AVISO_HORAS}) <= now() and not (o.id = any($1::bigint[]))) x
      where not x.aviso or (x.equipo and not x.alerta) order by x.horas desc, x.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    const tiempo = hace(x.horas);
    if (!x.aviso) await B.uno(`aviso ${x.id}`, async () => {
      const salio = await (await import("./avisos")).avisarNegocio(x.biz, "biz_merc_abierto", { num: x.numero, tiempo }, { href: `/panel/${x.biz}/hoy?det=merc:${x.numero}`, ref: ["order", x.numero], unaVez: `biz_merc_abierto:${x.id}` });
      if (salio !== false) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`merc_abierto:${x.id}`]);
    });
    if (x.equipo && !x.alerta) await (await import("./dinero-alertas")).alertar("entrega_stuck", `abierto:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.ciudad, detalle: {
      es: `El pedido ${x.numero} de ${x.negocio} debía entregarse hace ${tiempo.es} y sigue abierto. Habla con el negocio: que lo entregue o lo cancele (al cancelar se suelta lo retenido)`,
      en: `${x.negocio}'s order ${x.numero} was due ${tiempo.en} ago and is still open. Contact the business: it should be handed over or cancelled (cancelling releases the hold)` } });
  }));
  await B.uno("cerrar", () => U.porTandas(B, TANDA, async (vistos) => (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a
      where a.kind = 'entrega_stuck' and a.subject_id like 'abierto:%' and not (a.subject_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and exists (select 1 from operations o where o.id = entero_o_nulo(substr(a.subject_id, 9)) and o.kind = 'market_order' and (o.status <> 'confirmed' or o.stage = 'on_the_way'))
      order by a.id limit ${TANDA}`, [vistos])).rows, (x) => x.s, async (x) => {
    await (await import("./dinero-alertas")).cerrarAlertaSola("entrega_stuck", x.s, { es: "Cerrada sola: el pedido salió o se cerró.", en: "Closed by itself: the order left or was closed." });
  }));
  B.fin();
}
