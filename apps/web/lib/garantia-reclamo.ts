import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { AYUDA_DE_HOY, YA_ERA_DE_OTRO } from "./de-quien-sql";
import { ponerAcceso, txAcceso } from "./acceso-db";
import { horasAyudaAhora } from "./plazo-negocio";
import { soloLectura } from "./vista-equipo";
import type { Bi } from "./confianza-comun";
import type { CitaAyudaVista, MotivoCita } from "./ayuda-cita";

/* 24 dic · HGR-4 · La garantía del trabajo se reclama desde la app mientras viva (no solo 7 días). Comparado: Thumbtack y Angi (se reclama con el trabajo a la
   vista y su fecha límite escrita). Reglas, todas en el servidor:
   · Último día: el día en que se terminó, en la ciudad de la cita, más los meses (31 ene + 1 mes = 28 feb). Una sola cuenta: HASTA y VIVA (también Mi casa).
   · Pasados los 7 días solo por garantía: el motivo «quedó mal», sin monto y sin pedir dinero.
   · Con una ayuda cerrada de esa cita se reclama otra vez en la misma fila (una ayuda por operación): lo de antes queda en first_version (y lo anterior en «previa»).
     No, si la visita sin cargo sigue pendiente, o si una segunda vuelta ya movió dinero (sus llaves «ay_-v» no se repiten).
   Guardián garantiaSeReclama. Prueba: pruebas/e2e/garantia-se-reclama.cjs. */
export const HASTA = (meses: string) => `((o.done_at at time zone ci.timezone)::date + make_interval(months => ${meses}))::date`;
export const VIVA = (meses: string) => `${HASTA(meses)} >= (now() at time zone ci.timezone)::date`;
/* La garantía de una cita dada: Hogar, la copia que guardó al reservar (0831); Auto, la del taller, como en el historial del vehículo. La visita de regreso no estrena. */
const GARANTIA = `select g.m as meses, g.mi as millas, g.cubre, g.no_cubre as "noCubre", ${HASTA("g.m")}::text as hasta, ${VIVA("g.m")} as vigente, o.business_id as biz
    from operations o join cities ci on ci.id = o.city_id
   cross join lateral (select w.months::int as m, null::int as mi, w.covers as cubre, w.excludes as no_cubre from operation_warranties w where w.operation_id = o.id
     union all select t.warranty_months::int, t.warranty_miles, '{}'::text[], '{}'::text[] from trade_settings t where o.details->>'rubro' = 'auto' and t.business_id = o.business_id and t.warranty_months > 0 limit 1) g
   where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'done' and o.done_at is not null and coalesce(o.status_detail, '') <> 'noshow'
     and o.details->>'rubro' in ('hogar', 'auto') and o.details->'warr' is null`;
/* 2 ene (OC) · Un trabajo terminado antes de que el negocio cambiara de dueño se abre solo si su garantía sigue viva, y dice lo justo para cumplirla: qué se hizo, cuándo y hasta cuándo cubre. Ni quién lo pidió, ni su
   dirección, su teléfono, sus notas o sus fotos. Solo donde la garantía es un dato de ese trabajo, con su fecha (la copia que se guarda al reservar: Hogar). Alias o (operations) y c (su ciudad). */
export const CON_GARANTIA_VIVA = `(o.kind = 'appointment' and o.status = 'done' and o.done_at is not null and coalesce(o.status_detail, '') <> 'noshow' and o.details->'warr' is null and o.details->>'rubro' = 'hogar'
    and exists (select 1 from operation_warranties w where w.operation_id = o.id and w.months > 0 and ((o.done_at at time zone c.timezone)::date + make_interval(months => w.months))::date >= (now() at time zone c.timezone)::date))`;
export type GarantiaDeAntes = { numero: string; svc: Bi; hecho: string /* ymd */; hasta: string /* ymd */; meses: number; cubre: string[]; noCubre: string[] };
export async function garantiaDeAntes(negocio: string, numero: string): Promise<GarantiaDeAntes | null> {
  if (soloLectura() || !/^C-\d{1,10}$/.test(numero)) return null;
  return (await db().query<GarantiaDeAntes>(
    `select o.number as numero, coalesce(o.details->'svc', '{"es":"","en":""}'::jsonb) as svc, (o.done_at at time zone c.timezone)::date::text as hecho, ((o.done_at at time zone c.timezone)::date + make_interval(months => w.months))::date::text as hasta,
            w.months::int as meses, w.covers as cubre, w.excludes as "noCubre"
       from operations o join cities c on c.id = o.city_id join operation_warranties w on w.operation_id = o.id where o.business_id = $1 and o.number = $2 and ${YA_ERA_DE_OTRO()} and ${CON_GARANTIA_VIVA}`, [negocio, numero])).rows[0] ?? null;
}
type Garantia = { meses: number; millas: number | null; cubre: string[]; noCubre: string[]; hasta: string; vigente: boolean; biz: string };
/* La ayuda cerrada que se puede volver a abrir por la garantía. Con alias h y o. */
const REABRE = `h.status = 'resolved'
    and not exists (select 1 from operations v where v.id = h.warranty_op_id and v.status in ('pending', 'change_proposed', 'confirmed'))
    and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key like 'ay%-v' || h.id::text || '-p%')`;
const motivoDe = (rubro: string): MotivoCita | null => (rubro === "hogar" ? "bad" : rubro === "auto" ? "igual" : null);
type Q = Pick<PoolClient, "query">;
const laAyuda = async (c: Q, opId: string, userId: string) => (await c.query<{ reabre: boolean }>(
  `select (${REABRE}) as reabre from help_requests h join operations o on o.id = h.operation_id where h.operation_id = $1::bigint and h.user_id = $2`, [opId, userId])).rows[0] ?? null;

export type TrabajoGarantia = Omit<Garantia, "biz"> & { solo: boolean /* ahora solo cabe reclamar la garantía */; otraVez: boolean };
export type VistaConGarantia = CitaAyudaVista & { trabajo?: TrabajoGarantia };
/* La vista de la pantalla: lo de siempre, abierto por la garantía cuando toca. `reciente`: dentro de los 7 días. */
export async function conGarantia(v: CitaAyudaVista, opId: string, userId: string, reciente: boolean): Promise<VistaConGarantia> {
  const mot = motivoDe(v.rubro);
  if (!mot || !v.hecho) return v;
  const g = (await db().query<Garantia>(GARANTIA, [opId])).rows[0];
  if (!g) return v;
  const { biz, ...trabajo } = g, h = v.a ? await txAcceso({ usuario: userId }, (c) => laAyuda(c, opId, userId)) : null;
  const otraVez = g.vigente && !!h?.reabre && !(reciente && v.ampliar), solo = otraVez || (g.vigente && !reciente && !v.a);
  return { ...v, trabajo: { ...trabajo, solo, otraVez }, ampliar: otraVez || (reciente && v.ampliar),
    ...(solo ? { puede: !v.a, motivo: null, momento: "dada" as const, motivos: [mot], plazoH: await horasAyudaAhora(biz) } : {}) };
}

/* Al pedir, con la cita ya bloqueada. abre: la garantía abre el plazo. otraVez: se puede reabrir la que está cerrada. */
export async function garantiaAlPedir(c: Q, x: { opId: string; userId: string; reciente: boolean; rubro: string; reason: string; wants: string; cents: number | null }): Promise<{ no: Bi | null; abre: boolean; otraVez: boolean }> {
  await ponerAcceso(c as PoolClient, { usuario: x.userId });
  const r = (no: Bi | null, abre = false, otraVez = false) => ({ no, abre, otraVez }), mot = motivoDe(x.rubro);
  const g = mot ? (await c.query<Garantia>(GARANTIA, [x.opId])).rows[0] : undefined;
  if (!g) return r(null);
  if (!g.vigente) {
    const f = (es: boolean) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${g.hasta}T12:00:00Z`));
    return r(x.reciente ? null : { es: `La garantía venció el ${f(true)}.`, en: `The warranty ended on ${f(false)}.` });
  }
  const pideLoDeGarantia = x.reason === mot && x.wants !== "devolver" && x.cents == null;
  if (x.reciente) return r(null, false, pideLoDeGarantia);
  if (x.reason !== mot) return r({ es: "Pasados los 7 días, la garantía es para un trabajo que quedó mal o volvió a fallar.", en: "After 7 days, the warranty is for work that was not fixed or failed again." });
  if (!pideLoDeGarantia) return r({ es: "Pasados los 7 días no se pide dinero por aquí: pide que vuelvan sin cargo o solo avisa.", en: "After 7 days you cannot ask for money here: ask them to come back at no charge or just let them know." });
  const h = await laAyuda(c, x.opId, x.userId);
  if (h && !h.reabre) return r({ es: "Ya tienes una solicitud para esta cita.", en: "You already have a request for this booking." });
  return r(null, true, true);
}

/* Reabre la solicitud cerrada: vuelve al negocio y su plazo cuenta de nuevo (0598, por widened_at). La visita sin cargo ya usada queda anotada y se libera (1275). */
export async function reclamarOtraVez(c: Q, opId: string, userId: string, x: { reason: string; wants: string; body: string }): Promise<{ id: string; number: string; revisa: boolean } | undefined> {
  const iso = (k: string) => `to_char((h.${k}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  return (await c.query<{ id: string; number: string; revisa: boolean }>(
    `update help_requests h set widened_at = now(), first_version = jsonb_build_object('at', ${iso("created_at")}, 'reason', h.reason, 'wants', h.wants, 'body', coalesce(h.body, ''), 'amount', h.amount_cents, 'status', h.status,
              'decision', h.decision, 'offer', h.offer_cents, 'reply', h.reply, 'replyAt', ${iso("reply_at")}, 'resolution', h.resolution, 'resolvedAt', ${iso("resolved_at")}, 'closedBy', h.closed_by, 'refunded', h.refunded_cents,
              'fotos', coalesce((select jsonb_agg(m.id::text order by m.sort) from media m where m.owner_kind = 'help' and m.owner_id = h.id::text), '[]'::jsonb),
              'garantia', true, 'visita', h.warranty_op_id::text, 'previa', h.first_version - 'por'),
            warranty_op_id = null, reason = $3, wants = $4, body = $5, amount_cents = null, status = 'open', escalated_at = null, escalated_by = null, outside_refund = null,
            decision = null, offer_cents = null, reply = null, reply_at = null, reply_by = null, resolution = null, resolved_at = null, resolved_by = null, closed_by = null, updated_at = now()
       from operations o where o.id = $1::bigint and h.operation_id = o.id and h.user_id = $2 and ${REABRE}
     returning h.id::text, h.number, false as revisa`, [opId, userId, x.reason, x.wants, x.body])).rows[0];
}

/* Para el panel del negocio y el Super Admin: si el caso es por garantía (pedido o reclamado pasados los 7 días, o reclamado otra vez), con lo que cubre. */
export type NotaGarantia = { meses: number; millas: number | null; cubre: string[]; noCubre: string[]; hasta: string; otraVez: boolean };
export async function notaGarantia(numero: string, negocio: string | null): Promise<NotaGarantia | null> {
  const h = (await db().query<{ op: string; porPlazo: boolean; otraVez: boolean }>(
    `select o.id::text as op, coalesce(h.first_version->>'garantia' = 'true', false) as "otraVez", coalesce(coalesce(h.widened_at, h.created_at) > o.done_at + interval '7 days', false) as "porPlazo"
       from help_requests h join operations o on o.id = h.operation_id where o.number = $1 and ($2::text is null or h.business_id = $2 and ${AYUDA_DE_HOY()})`, [numero, negocio])).rows[0];
  if (!h || (!h.porPlazo && !h.otraVez)) return null;
  const g = (await db().query<Garantia>(GARANTIA, [h.op])).rows[0];
  return g ? { meses: g.meses, millas: g.millas, cubre: g.cubre, noCubre: g.noCubre, hasta: g.hasta, otraVez: h.otraVez } : null;
}
