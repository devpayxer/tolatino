import "server-only";
import { qAcceso } from "./acceso-db";
import { usd } from "./dinero-comun";

/* 24 dic (Seguridad · S-95) · Lo que el equipo de dinero tiene que mirar en Colas. Solo avisa, una vez por cobro: nada se paga solo desde aquí.
   - cuenta:<devolución> · lleva más de 10 minutos sin saberse con certeza cuánto queda por devolver (cobro_en_duda, 0612). Se cierra sola cuando se sabe.
   - mano:<devolución> · se resolvió a mano y Stripe enseña dinero devuelto: la aclara una persona. Al marcarla «Resuelta», lo que quede seguro vuelve a salir solo.
   - corta:<cobro> · repaso único, la primera semana de la 0612, de operaciones terminadas con saldo en el cobro: las mira una persona. */
type Fila = { id: string; num: string; biz: string | null; city: string | null; monto: number; duda?: string };
export async function revisarCuentas(): Promise<void> {
  const A = await import("./dinero-alertas"), B = new (await import("./barrido-uno")).Fallos("cuentasDeCobro");
  const D = (await qAcceso<Fila>({ sistema: "cobros" },
    `select r.id::text, o.number as num, p.business_id as biz, p.city_id as city, p.amount_cents - p.refunded_cents as monto, case when r.manual_at is null then 'cuenta' else 'mano' end as duda
       from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id
      where r.status = 'pending' and (r.manual_at is not null or coalesce(r.sent_at, r.created_at) < now() - interval '10 minutes') and cobro_en_duda(p.id) is not null
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = case when r.manual_at is null then 'cuenta:' else 'mano:' end || r.id) order by r.id limit 50`)).rows;
  await B.cada(D, (x) => `devolución ${x.id}`, (x) => A.alertar("refund_stuck", `${x.duda}:${x.id}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle: x.duda === "mano" ? {
    es: `${x.num}: una devolución de este cobro se resolvió a mano y Stripe también muestra dinero devuelto. Mira en Stripe cuánto volvió de verdad, devuelve lo que falte desde Transacciones y marca esta alerta como resuelta. Hasta entonces no sale nada solo de este cobro.`,
    en: `${x.num}: a refund for this charge was settled by hand and Stripe also shows money returned. Check in Stripe how much really went back, refund anything missing from Transactions and mark this alert as resolved. Until then nothing goes out by itself on this charge.` } : {
    es: `${x.num}: una devolución lleva más de 10 minutos en camino y Stripe ya muestra dinero devuelto en ese cobro. En cuanto se confirme, lo que falte vuelve solo. No devuelvas nada a mano.`,
    en: `${x.num}: a refund has been on its way for over 10 minutes and Stripe already shows money returned on that charge. Once confirmed, whatever is left goes back by itself. Do not refund anything by hand.` } }));
  // Se cierra sola cuando ya no hay duda; la de «en camino», también si esa pasó a resolverse a mano (tiene la suya).
  const S = (await qAcceso<{ s: string }>({ sistema: "cobros" },
    `select a.subject_id as s from money_alerts a join refunds r on r.id = entero_o_nulo(split_part(a.subject_id, ':', 2))
      where a.kind = 'refund_stuck' and a.subject_id ~ '^(cuenta|mano):[0-9]{1,18}$' and (cobro_en_duda(r.payment_id) is null or (a.subject_id like 'cuenta:%' and r.manual_at is not null))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano') order by a.id limit 50`)).rows;
  await B.cada(S, (x) => x.s, (x) => A.cerrarAlertaSola("refund_stuck", x.s, { es: "Ya no está en camino o ya se sabe cuánto queda", en: "It is no longer on its way, or what is left is now known" }));
  const C = (await qAcceso<Fila>({ sistema: "cobros" }, CORTAS)).rows;
  await B.cada(C, (x) => `cobro ${x.id}`, (x) => A.alertar("refund_stuck", `corta:${x.id}`, { monto: x.monto, negocio: x.biz, ciudad: x.city, detalle: {
    es: `${x.num}: esta operación terminó con otra devolución en camino y en el cobro quedan ${usd(x.monto)}. Revisa si se quedaron por la regla aceptada o si a la persona le faltan. No se devuelve solo.`,
    en: `${x.num}: this operation ended with another refund on its way and ${usd(x.monto)} is still on the charge. Check whether it was kept by the accepted rule or the person is owed it. It is not refunded by itself.` } }));
  B.fin();
}
/* Terminada: de una cita de Auto u Hogar, lo que pasa de su total; de una cancelada, todo lo que queda (puede ser lo que se queda el negocio por su regla: lo mira una persona). */
const CORTAS = `select * from (
  select distinct on (p.id) p.id::text, o.number as num, p.business_id as biz, p.city_id as city,
         case when o.status = 'done' then least(cobro_queda(p.id), (select sum(cobro_queda(y.id)) from payments y where y.operation_id = o.id and y.kind in ('deposit', 'estimate', 'extra') and y.status in ('captured', 'partially_refunded')) - o.total_cents)::int
              else cobro_queda(p.id) end as monto
    from refunds r join payments p on p.id = r.payment_id and p.status = 'partially_refunded' join operations o on o.id = p.operation_id
   where r.status = 'done' and r.created_at < (select m.applied_at from schema_migrations m where m.name = '0612_lo_que_queda.sql')
     and now() < (select m.applied_at from schema_migrations m where m.name = '0612_lo_que_queda.sql') + interval '7 days'
     and r.created_at <= coalesce(o.done_at, o.cancelled_at) and r.done_at >= coalesce(o.done_at, o.cancelled_at)
     and coalesce(o.done_at, o.cancelled_at) < now() - interval '1 hour'
     and (o.status = 'cancelled' or (o.kind = 'appointment' and o.status = 'done' and coalesce(o.details->>'rubro', '') in ('auto', 'hogar')))
     and coalesce(o.cancel_reason, '') not in ('enc_nadie', 'nadie')
     and not exists (select 1 from refunds z where z.payment_id = p.id and z.status = 'pending') and not exists (select 1 from refund_dues d where d.operation_id = o.id and d.status <> 'done')
     and not exists (select 1 from disputes d where d.payment_id = p.id and d.status <> 'won')
     and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'corta:' || p.id)
   order by p.id) x where x.monto > 0 order by x.id limit 50`;
