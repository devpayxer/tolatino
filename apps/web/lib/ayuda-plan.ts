import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "./acceso-db";
import { usd } from "./dinero-comun";
import type { MesVisita, PorQueNo } from "./ayuda-plan-txt";
import { soloCobros } from "./aviso-dinero";
import { AYUDA_DE_HOY } from "./de-quien-sql";

/* 24 dic (S-111; dinero) · La ayuda de una visita de plan que SÍ se dio: lo devolvible es lo cobrado en la app por el mes de esa visita, menos lo ya devuelto. No es DE_PLAN_SQL (la que no se
   dio: esa se repone). Con registro por mes manda la fila de su mes (la repuesta es del mes de la original) y su pago; sin filas o en meses fijos, el cobro que pagó esa visita
   (planes › cobroCiertoDeVisita). Si no es seguro, «no_se_sabe»: nadie promete un monto y lo decide el equipo. Guardián planUnMesUnPago; prueba pruebas/e2e/plan-ayuda-devuelve.cjs. */
export const DADA_DE_PLAN_SQL = `coalesce(o.kind = 'appointment' and o.details ? 'plan' and o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow', false)`;
/* HGR-3 · La ayuda (alias h) que da derecho a la visita sin cargo (garantia-plan): la aceptó el negocio, o el equipo ya había puesto una. */
export const DA_GARANTIA_SQL = `(h.wants = 'reponer' and h.status in ('answered', 'resolved') and (h.decision = 'ok' or (h.closed_by = 'admin' and h.warranty_op_id is not null)))`;
/* pago: el cobro de ese mes. equipo: hasta cuánto puede devolver una persona del equipo. */
export type PagoVisita = (MesVisita & { que: "cobrado"; pago: string; equipo: number }) | Exclude<MesVisita, { que: "cobrado" }>;

export async function pagoDeVisita(c: PoolClient, cita: string): Promise<PagoVisita | null> {
  const v = (await c.query<{ filas: boolean; estado: string | null; motivo: string | null; pago: string | null }>(
    `select exists (select 1 from plan_months x where x.plan_id = s.id) as filas, m.state as estado, m.motivo, m.payment_id::text as pago
       from operations o join operations l on l.number = o.details->>'plan' and l.kind = 'plan' join plan_subscriptions s on s.operation_id = l.id join cities ci on ci.id = s.city_id
       left join plan_months m on m.plan_id = s.id and m.month = plan_mes_de_visita(o.details, o.scheduled_at, ci.timezone) where o.id = $1::bigint and ${DADA_DE_PLAN_SQL}`, [cita])).rows[0];
  if (!v) return null;
  let pago: string | null = null, revision = false;
  if (v.estado) {
    if (v.estado === "open") return { que: "sin_cobro", por: "pendiente" };
    if (v.estado === "skipped" || v.estado === "moved") return { que: "sin_cobro", por: "sin_mes" };
    if (!v.pago) return { que: "no_se_sabe" };
    const { DUDAS_DEL_PAGO } = await import("./plan-meses");
    pago = v.pago; revision = v.estado === "review" && !DUDAS_DEL_PAGO.includes(v.motivo ?? "");
  } else {
    if (v.filas) return { que: "no_se_sabe" };
    const x = await (await import("./planes")).cobroCiertoDeVisita(c, cita);
    if (x === "ninguno") return { que: "sin_cobro", por: "pendiente" };
    if (!x) return { que: "no_se_sabe" };
    pago = x;
  }
  const p = (await c.query<{ cobrado: number; queda: number; equipo: number; mal: string | null; duda: string | null; vivo: boolean }>(
    `select p.amount_cents as cobrado, cobro_queda(p.id) as queda, cobro_tope_equipo(p.id) as equipo, plan_pago_en_duda(p.id) as mal, cobro_en_duda(p.id) as duda, p.status in ('captured', 'partially_refunded', 'refunded') as vivo
       from payments p where p.id = $1::bigint and p.kind = 'plan'`, [pago])).rows[0];
  if (!p?.vivo) return { que: "no_se_sabe" };
  const no: PorQueNo | null = p.mal === "disputa" ? "disputa" : p.duda === "mano" ? "mano" : p.duda || p.mal === "devolucion_en_camino" ? "camino" : revision ? "revision" : null;
  return { que: "cobrado", pago, cobrado: p.cobrado, devuelto: p.cobrado - p.queda, queda: p.queda, equipo: p.equipo, no };
}
/* Para mirar (quien llama ya comprobó que la cita es suya). */
export const mirarPagoDeVisita = (cita: string) => txAcceso({ sistema: "planes" }, (c) => pagoDeVisita(c, cita));
/* El cobro que se suma a lo devolvible de la cita, o null. */
export const pagoQueVuelve = (m: PagoVisita | null): string | null => (m?.que === "cobrado" && !m.no ? m.pago : null);
/* Lo que ve una pantalla: sin el número del cobro. */
export const mesParaVer = (m: PagoVisita | null): MesVisita | null => (m?.que === "cobrado" ? { que: m.que, cobrado: m.cobrado, devuelto: m.devuelto, queda: m.queda, no: m.no } : m);

/* Lo mismo con todo tomado, antes de anotar una devolución: las citas del negocio → la visita → el plan → cobro-fuera → la solicitud → el pago (→ las filas: mesSegunPago). La solicitud va
   antes que el pago, como el cierre de una devolución (cobros › bloquearCaso). null: no es una visita de plan dada (y no toma el plan). */
export async function tomarPagoDeVisita(c: PoolClient, negocio: string, cita: string, ayuda: string): Promise<PagoVisita | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${DADA_DE_PLAN_SQL} for update of o`, [cita])).rowCount) return null;
  const s = (await c.query<{ id: string }>(`select s.id::text from plan_subscriptions s join operations l on l.id = s.operation_id join operations o on o.details->>'plan' = l.number where o.id = $1::bigint and l.kind = 'plan' for update of s`, [cita])).rows[0];
  if (!s) return null;
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [s.id]);
  await c.query(`select 1 from help_requests where id = $1::bigint for update`, [ayuda]);
  const m = await pagoDeVisita(c, cita);
  if (m?.que !== "cobrado") return m;
  await c.query(`select 1 from payments where id = $1::bigint for update`, [m.pago]);
  return pagoDeVisita(c, cita); // otra vez, con el pago tomado: ve lo que otra acaba de anotar
}
/* ¿Salió o va saliendo algo por el «sí» del negocio? (la llave de su respuesta) */
export const salioAlgo = (ayuda: string, ampliada: boolean): Promise<boolean> => txAcceso({ sistema: "planes" }, async (c) => !!(await c.query(
  `select 1 from refunds r where r.idem_key like $1 and (r.status in ('pending', 'done') or r.manual_at is not null) limit 1`, [`${ampliada ? "ayb-v" : "ayb-h"}${ayuda}-p%`])).rowCount);

/* La devolución de un mes quedó hecha por una solicitud de ayuda (la aceptó el negocio, o la persona aceptó su propuesta): al negocio, con lo que salió de verdad, la cierre quien la cierre.
   Lo que decide el equipo ya tiene su aviso (biz_ayuda_decidida). */
export async function avisarDevueltoAlNegocio(idem: string, monto: number): Promise<void> {
  const id = /^(?:ayb-[hv]|ayc-v?)(\d{1,18})(?:-p\d{1,18}){1,2}$/.exec(idem)?.[1];
  if (!id) return;
  const { db } = await import("./db");
  const h = (await db().query<{ biz: string; sol: string; num: string; cliente: string | null }>(`select h.business_id as biz, h.number as sol, o.number as num, nullif(u.first_name, '') as cliente
      from help_requests h join operations o on o.id = h.operation_id join users u on u.id = h.user_id where h.id = $1::bigint and ${AYUDA_DE_HOY()}`, [id])).rows[0];
  if (h) await (await import("./avisos")).avisarNegocio(h.biz, "biz_ayuda_devuelto", { monto: soloCobros({ es: usd(monto), en: usd(monto) }, { es: "fondos", en: "Funds" }), cliente: h.cliente ?? { es: "un cliente", en: "a customer" }, num: h.num, sol: h.sol },
    { href: `/panel/${h.biz}/hoy?det=cita:${h.num}`, ref: ["help", h.sol], unaVez: `ayuda_devuelto:${idem}` });
}
