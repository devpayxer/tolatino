import "server-only";
import { totalPagaSql } from "./reparto-comun";
import { qAcceso, type Acceso } from "./acceso-db";
import type { Staff } from "./admin";
import { db } from "./db";
import { OPERACION_DELICADA } from "./delicado-equipo";
import { diaTexto } from "./encargos-comun";

/* TIE-0 · S8 (docs/diseno/plan/tiendas-completa.md, decisión FL) · Lo de una tienda que ya está pagado (un encargo con fecha cobrado, un plan terminado) y nadie recoge.
   La regla: al cliente un aviso el día y otro a los 3 días; la tienda lo guarda los días que dijo (retail_settings.keep_days, 30 de fábrica); después va a la cola
   del equipo (alerta sin_recoger), que decide con la tienda. Aquí NADA se cancela, se devuelve ni se cobra: solo se avisa.
   Los días quedan escritos en el apartado (details.guarda) en cuanto está pagado: si la tienda baja su número después, a quien ya pagó le vale el de antes.
   Con el cobro en disputa (o perdido) no se dice «ya está pagado»: sale de aquí hasta que se gane.
   Guardián sinRecoger. */
type Bi = { es: string; en: string };
const TANDA = 100, /* el mismo 100 de los «limit» */ HORA = 9; // el aviso del día sale desde las 9 de la mañana de la ciudad
const HOY = `(now() at time zone zona_ciudad(o.city_id))::date`;
/* Sobre operations o: el día desde el que lo puede recoger, o null si no es de estos (sin pagar, devuelto, en disputa, en envío o cerrado). La regla, en la base: 0930 › apartado_para. */
const PARA_SQL = `apartado_para(o.id)`;
const HASTA_SQL = `((o.details->'guarda'->>'desde')::date + (o.details->'guarda'->>'dias')::int)`;

export type Guarda = { hasta: Bi; paso: boolean; dias: number };
/* Hasta cuándo lo guarda la tienda: para la página del cliente (usuario) y el detalle del panel (negocio). null antes de su día. */
export async function guardaDe(a: Extract<Acceso, { usuario: string } | { negocio: string }>, numero: string): Promise<Guarda | null> {
  if (!/^A-\d{1,10}$/.test(numero)) return null;
  const x = (await qAcceso<{ hasta: string; paso: boolean; dias: number }>({ sistema: "sin-recoger" },
    `select to_char(${HASTA_SQL}, 'YYYY-MM-DD') as hasta, ${HASTA_SQL} < ${HOY} as paso, (o.details->'guarda'->>'dias')::int as dias from operations o
      where o.number = $1 and (o.user_id = $2::uuid or o.business_id = $3) and o.details->'guarda'->>'para' = ${PARA_SQL}::text and ${PARA_SQL} <= ${HOY}`, [numero, "usuario" in a ? a.usuario : null, "negocio" in a ? a.negocio : null])).rows[0];
  return x ? { hasta: diaTexto(x.hasta), paso: x.paso, dias: x.dias } : null;
}

type Fila = { id: string; numero: string; uid: string; biz: string; negocio: string; ciudad: string; total: number; enc: boolean; sms: boolean; ido: boolean; para: string; hasta: string; dias: number; van: number; dia0: boolean; dia3: boolean; cola: boolean; alerta: boolean };
export async function barrerSinRecoger(desdeLas = HORA): Promise<void> {
  const U = await import("./barrido-uno"), B = new U.Fallos("sinRecoger");
  // En cuanto está pagado, los días de la tienda quedan escritos y ya no cambian. Si se mira tarde (más de 3 días después de su día), cuentan desde hoy: a nadie se le acaba un
  // plazo que no se le dijo. Si la fecha del encargo cambió, cambia el día y no los días.
  await B.uno("anotar", () => qAcceso({ sistema: "sin-recoger" },
    `with c as (select o.id, ${PARA_SQL} as para, ${HOY} as hoy, coalesce((select r.keep_days from retail_settings r where r.business_id = o.business_id), 30) as dias from operations o where o.kind = 'hold' and o.status = 'confirmed' and (o.pay_mode = 'app' or exists (select 1 from layaway_plans lp where lp.operation_id = o.id and lp.status = 'paid')))
     update operations o set details = o.details || jsonb_build_object('guarda', jsonb_build_object('para', c.para, 'desde', case when c.para < c.hoy - 3 then c.hoy else c.para end, 'dias', coalesce((o.details->'guarda'->>'dias')::int, c.dias)))
       from c where c.id = o.id and o.kind = 'hold' and o.status = 'confirmed' and c.para is not null and o.details->'guarda'->>'para' is distinct from c.para::text`));
  await B.uno("avisar", () => U.porTandas(B, TANDA, async (vistos) => (await qAcceso<Fila>({ sistema: "sin-recoger" },
    `select x.*, x.id::text from (
       select o.id, o.number as numero, o.user_id::text as uid, o.business_id as biz, b.name as negocio, o.city_id as ciudad, coalesce(${totalPagaSql("o")}, 0) as total, coalesce((o.details->>'sms')::boolean, true) as sms, negocio_se_fue(o.business_id) as ido,
              exists (select 1 from operation_encargos e where e.operation_id = o.id) as enc, ${PARA_SQL}::text as para, to_char(${HASTA_SQL}, 'YYYY-MM-DD') as hasta, (o.details->'guarda'->>'dias')::int as dias, ${HOY} - (o.details->'guarda'->>'desde')::date as van,
              ${HOY} = ${PARA_SQL} and extract(hour from now() at time zone zona_ciudad(o.city_id)) >= $2::int and (o.confirmed_at at time zone zona_ciudad(o.city_id))::date < ${HOY} and not exists (select 1 from notif_once n where n.key = 'espera0:' || o.id || ':' || ${PARA_SQL}) as dia0,
              ${HOY} - (o.details->'guarda'->>'desde')::date >= 3 and ${HASTA_SQL} >= ${HOY} and extract(hour from now() at time zone zona_ciudad(o.city_id)) >= $2::int and not exists (select 1 from notif_once n where n.key = 'espera3:' || o.id || ':' || ${PARA_SQL}) as dia3,
              ${HASTA_SQL} < ${HOY} and extract(hour from now() at time zone zona_ciudad(o.city_id)) >= $2::int as cola,
              exists (select 1 from money_alerts a where a.kind = 'sin_recoger' and a.subject_id = 'recoger:' || o.id and (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) is distinct from 'resuelta_sola') as alerta
         from operations o join businesses b on b.id = o.business_id
        where o.kind = 'hold' and o.status = 'confirmed' and o.details ? 'guarda' and o.details->'guarda'->>'para' = ${PARA_SQL}::text and not (o.id = any($1::bigint[]))) x
      where (x.dia0 and x.enc and not x.ido) or (x.dia3 and not x.ido) or (x.cola and not x.alerta) order by x.id limit 100`, [vistos, desdeLas])).rows, (x) => x.id, async (x) => {
    const av = await import("./avisos"), h = diaTexto(x.hasta), ref: [string, string] = ["apartado", x.numero];
    const alCliente = async (k: string, que: Bi) => {
      const salio = await av.avisar(x.uid, "apt_espera", { que, negocio: x.negocio, hasta: h }, { href: `/apartado/${x.numero}`, ref, sinSms: !x.sms, unaVez: `apt_espera:${k}:${x.id}:${x.para}` });
      if (salio !== false) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${k}:${x.id}:${x.para}`]);
    };
    // El plan ya tuvo su aviso ese día («Terminaste de pagar tu plan… Pasa a recogerlo»): solo lleva el de los 3 días.
    if (x.dia0 && x.enc && !x.ido) await alCliente("espera0", { es: `Hoy es el día de tu encargo ${x.numero}.`, en: `Today is the day for your special order ${x.numero}.` });
    if (x.dia3 && !x.ido) await alCliente("espera3", { es: `Tu ${x.enc ? "encargo" : "apartado"} ${x.numero} sigue en la tienda.`, en: `Your ${x.enc ? "special order" : "hold"} ${x.numero} is still at the store.` });
    if (x.cola && !x.alerta) {
      if (!x.ido) await B.uno(`aviso ${x.id}`, () => av.avisarNegocio(x.biz, "biz_sin_recoger", { num: x.numero, dias: String(x.dias) }, { href: `/panel/${x.biz}/hoy?det=apt:${x.numero}`, ref, unaVez: `biz_sin_recoger:${x.id}:${x.para}` }));
      await (await import("./dinero-alertas")).alertarOReabrir("sin_recoger", `recoger:${x.id}`, { monto: x.total, negocio: x.biz, ciudad: x.ciudad, detalle: {
        es: `${x.enc ? "El encargo" : "El plan"} ${x.numero} de ${x.negocio} ya está pagado y nadie lo recogió en ${x.dias} días. Decide con la tienda: guardarlo más tiempo, o que ella lo cancele y vuelva todo`,
        en: `${x.negocio}'s ${x.enc ? "special order" : "layaway"} ${x.numero} is already paid and nobody picked it up in ${x.dias} days. Decide with the store: keep it longer, or have the store cancel it so everything goes back` } });
    }
  }));
  // La de uno que ya se recogió, se canceló o cambió de fecha se cierra sola.
  await B.uno("cerrar", () => U.porTandas(B, TANDA, async (vistos) => (await qAcceso<{ s: string }>({ sistema: "sin-recoger" },
    `select a.subject_id as s from money_alerts a join operations o on o.id = entero_o_nulo(substr(a.subject_id, 9))
      where a.kind = 'sin_recoger' and not (a.subject_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and (${PARA_SQL} is null or ${PARA_SQL} > ${HOY}) order by a.id limit 100`, [vistos])).rows, (x) => x.s, async (x) => {
    await (await import("./dinero-alertas")).cerrarAlertaSola("sin_recoger", x.s, { es: "Cerrada sola: ya no espera a que lo recojan.", en: "Closed by itself: it is no longer waiting to be picked up." });
  }));
  B.fin();
}

/* Super Admin › Transacciones: la cola, en las ciudades del rol de quien mira. */
/* S-99 · Uno reservado va sin su número ni lo que lo nombra: se busca por el negocio y se abre con motivo. */
export type SinRecoger = { num: string; ref: string; bname: string; detalle: Bi; monto: number };
export async function sinRecogerAdmin(s: Staff): Promise<SinRecoger[]> {
  return (await db().query<SinRecoger>(
    `select case when o.resv then '' else o.number end as num, a.id::text as ref, b.name as bname, case when o.resv then '{"es":"Ya está pagado y nadie lo recogió","en":"Already paid and nobody picked it up"}'::jsonb else a.detail end as detalle, a.amount_cents::int as monto from money_alerts a join lateral (select op.*, ${OPERACION_DELICADA("op")} as resv from operations op where op.id = entero_o_nulo(substr(a.subject_id, 9))) o on true join businesses b on b.id = o.business_id
      where a.kind = 'sin_recoger' and o.status = 'confirmed' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
      order by a.at, a.id limit 20`, [s.cities])).rows;
}
