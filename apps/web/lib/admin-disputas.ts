import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { ABIERTO, CASO_DELICADO, OPERACION_DELICADA } from "./delicado-equipo";
import { MOTIVO } from "./disputas";

/* 9k · Super Admin › Transacciones › Disputas (L357, L393): la cola de 120 h con su evidencia. Cada disputa con su plazo del banco, si ya se mandaron los
   archivos (recibo, conversación, constancia de entrega) y el caso de Colas donde se responde. Cifras del día; lista paginada por id (la más nueva primero; «Vencen pronto» separa lo urgente) («antes de»), solo
   tus ciudades. Todo de lectura: responder y aceptar están en la cola (decidirDisputa, con tx:aprobar). */
export type FiltroDisp = "abiertas" | "vencen" | "revisa" | "cerradas";
export type FilaDisp = { id: string; num: string | null; negocio: string | null; nombre: string | null; monto: number; motivo: string; estado: string; due: string | null; horas: number | null;
  archivos: number; enviados: number; caso: string | null; sim: boolean; tramo: boolean };
const CIUD = "(cardinality($1::text[]) = 0 or d.city_id = any($1::text[]))";
export async function datosDisputas(s: Staff, f: FiltroDisp, antes: string | null) {
  const W: Record<FiltroDisp, string> = {
    abiertas: "d.status = 'needs_response'",
    vencen: "d.status = 'needs_response' and d.evidence_due_by < now() + make_interval(days => cfg_int('disputa_alerta_dias'))",
    revisa: "d.status = 'under_review'",
    cerradas: "d.status in ('won', 'lost', 'accepted')",
  };
  const [K, L] = await Promise.all([
    db().query<{ abiertas: number; vencen: number; revisa: number; ganadas: number; perdidas: number }>(
      `select count(*) filter (where d.status = 'needs_response')::int as abiertas,
              count(*) filter (where d.status = 'needs_response' and d.evidence_due_by < now() + make_interval(days => cfg_int('disputa_alerta_dias')))::int as vencen,
              count(*) filter (where d.status = 'under_review')::int as revisa,
              count(*) filter (where d.status = 'won' and d.closed_at > now() - interval '90 days')::int as ganadas,
              count(*) filter (where d.status in ('lost', 'accepted') and d.closed_at > now() - interval '90 days')::int as perdidas
         from disputes d where ${CIUD}`, [s.cities]),
    db().query<FilaDisp>(
      `select d.id::text, case when not ${CASO_DELICADO("d.operation_id", "d.business_id")} then o.number end as num, d.business_id as negocio, b.name as nombre, d.amount_cents as monto, d.reason as motivo, d.status as estado, d.simulated as sim, (d.leg_charge_id is not null) as tramo,
              to_char(d.evidence_due_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as due,
              case when d.evidence_due_by is null then null else floor(extract(epoch from d.evidence_due_by - now()) / 3600)::int end as horas,
              (select count(*)::int from dispute_evidence e where e.dispute_id = d.id) as archivos, (select count(*)::int from dispute_evidence e where e.dispute_id = d.id and e.sent_at is not null) as enviados,
              (select q.id::text from queue_items q where q.queue = 'disputa' and q.subject_id = d.id::text order by (q.status = 'open') desc, q.id desc limit 1) as caso
         from disputes d left join operations o on o.id = d.operation_id left join businesses b on b.id = d.business_id
        where ${CIUD} and ${W[f]} and ($2::bigint is null or d.id < $2::bigint)
        order by d.id desc limit 31`, [s.cities, antes]),
  ]);
  const filas = L.rows.slice(0, 30).map((x) => ({ ...x, motivo: MOTIVO[x.motivo]?.es ?? MOTIVO.general!.es }));
  return { kpi: K.rows[0]!, filas, sigue: L.rows.length > 30 ? filas[filas.length - 1]!.id : null, puedeDinero: s.puede("tx", "aprobar") };
}
export type DatosDisputas = Awaited<ReturnType<typeof datosDisputas>>;

/* 9w-12i4 · El expediente de la disputa de un tramo (plan repartidor-envios-mandao.md §3.7): lo que el sistema ya junta de ese envío, para responder al banco —la
   cotización aceptada, los pasos con su hora, las fotos (recoger, puerta, devolver), que el código se verificó (nunca su valor) y la aceptación de lo que no se
   manda—. Solo lectura, con «Transacciones › ver», solo de las ciudades del rol. Las fotos son privadas: cada una se abre por /api/entrega/foto/<id> (permiso,
   ciudad y el renglón de auditoría de quién la vio, la misma ruta del detalle del envío). Ni teléfonos, ni direcciones, ni puntos del mapa. Una disputa que no
   es de un tramo no tiene expediente aquí (null). */
const ISOX = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
export type PasoExpediente = { id: string; de: string | null; a: string; papel: string; en: string; nota: string | null };
export type PruebaExpediente = { id: string; tipo: "recogida" | "codigo" | "puerta" | "devuelto"; foto: string | null; purgada: boolean; en: string };
export type ExpedienteTramo = {
  disputa: string; numero: string; ciudad: string; tz: string; estado: string; monto: number; tramo: { id: string; seq: number; estado: string };
  cobro: { id: string; clase: string; monto: number; estado: string };
  cotizacion: { precioCents: number; millas: number; minutos: number; pico: boolean; lluvia: boolean; aceptada: string } | null;
  prohibidos: { lista: string; aceptado: string };
  pasos: PasoExpediente[]; pruebas: PruebaExpediente[]; puedeFotos: boolean;
};
export async function expedienteDisputa(s: Staff, disputa: string): Promise<ExpedienteTramo | null> {
  if (!s.puede("tx", "ver") || !/^[0-9]{1,18}$/.test(String(disputa ?? ""))) return null;
  const d = (await db().query<{ id: string; numero: string; ciudad: string; tz: string; estado: string; monto: number; tramo: string; seq: number; tramoEstado: string; cobro: string; clase: string; cobroMonto: number; cobroEstado: string;
    lista: string; aceptado: string; precio: number | null; millas: number | null; minutos: number | null; pico: boolean | null; lluvia: boolean | null; cotizada: string | null }>(
    `select d.id::text, o.number as numero, d.city_id as ciudad, zona_ciudad(d.city_id) as tz, d.status as estado, d.amount_cents as monto, l.id::text as tramo, l.seq, l.status as "tramoEstado",
            c.id::text as cobro, c.kind as clase, c.amount_cents as "cobroMonto", c.status as "cobroEstado", sh.prohibited_list_id::text as lista, ${ISOX("sh.prohibited_accepted_at")} as aceptado,
            q.customer_price_cents as precio, q.miles::float as millas, q.minutes as minutos, q.peak as pico, q.rain as lluvia, ${ISOX("q.created_at")} as cotizada
       from disputes d join leg_charges c on c.id = d.leg_charge_id join delivery_legs l on l.id = c.leg_id join operations o on o.id = l.operation_id
       join shipments sh on sh.operation_id = l.operation_id left join delivery_quotes q on q.id = coalesce(c.quote_id, l.quote_id)
      where d.id = $1::bigint and (cardinality($2::text[]) = 0 or d.city_id = any($2::text[])) and (not ${OPERACION_DELICADA("o")} or ${ABIERTO("dispute", "$3", "d.id::text")})`, [disputa, s.cities, s.id])).rows[0];
  if (!d) return null;
  // Una consulta para los pasos y otra para las fotos (un tramo: pocas filas; con su tope).
  const [pa, pr] = await Promise.all([
    db().query<PasoExpediente>(
      `select e.id::text, e.from_status as de, e.to_status as a, e.actor_role as papel, ${ISOX("e.at")} as en, e.note as nota from delivery_leg_events e where e.leg_id = $1::bigint order by e.id limit 40`, [d.tramo]),
    db().query<PruebaExpediente>(
      `select p.id::text, p.kind as tipo, p.media_id::text as foto, (p.media_id is not null and (m.id is null or m.purged_at is not null or m.status <> 'visible')) as purgada, ${ISOX("p.at")} as en
         from delivery_leg_proofs p left join media m on m.id = p.media_id where p.leg_id = $1::bigint order by p.id limit 8`, [d.tramo]),
  ]);
  return { disputa: d.id, numero: d.numero, ciudad: d.ciudad, tz: d.tz, estado: d.estado, monto: d.monto, tramo: { id: d.tramo, seq: d.seq, estado: d.tramoEstado }, cobro: { id: d.cobro, clase: d.clase, monto: d.cobroMonto, estado: d.cobroEstado },
    cotizacion: d.precio == null ? null : { precioCents: d.precio, millas: d.millas ?? 0, minutos: d.minutos ?? 0, pico: !!d.pico, lluvia: !!d.lluvia, aceptada: d.cotizada ?? "" },
    prohibidos: { lista: d.lista, aceptado: d.aceptado }, pasos: pa.rows, pruebas: pr.rows, puedeFotos: s.puede("tx", "ver") };
}
