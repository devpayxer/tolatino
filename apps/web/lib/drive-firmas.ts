import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "./db";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9dd-10 (LAUNCH «Liberación a dos firmas sin cola ni aviso», ref. 91c762ea) · LA COLA «POR FIRMAR» de la liberación a dos firmas de una entrega de DoorDash
   (lib/drive-liberar.ts) y su aviso. Hasta hoy la primera firma solo quedaba en la auditoría: nadie la veía y la otra persona no sabía que la esperaban.
   · ENTRA: al anotarse la primera firma (drive-liberar, en la MISMA transacción), un caso «firmar» por entrega (queue_items; el índice único de lo abierto
     lo hace idempotente). Sale de la cola:
       - la que libera (la segunda firma, en la misma transacción que libera): decision «liberada», con la persona y su motivo;
       - el barrido (barridoFirmasDrive, sin persona): «caducada» (la firma pasó de FIRMA_HORAS) o «sin_soporte» (la entrega ya salió de soporte, terminó o la
         recogieron). Nada se borra.
   · AVISO (como el de la conciliación, 9dd-9: plantilla din_aviso): UNA vez por caso (la marca es el propio aviso, ref drive_firma:<caso>) al equipo de dinero de
     la ciudad (Admin y Finanzas; el mismo de dinero-alertas) y NUNCA a quien pidió la primera firma (ni a otra cuenta de su persona), ni a la clienta del
     pedido ni a alguien de su negocio (no podrían firmar). Se manda al terminar la primera firma y, si el proceso murió en medio o no había a quién, el barrido
     lo vuelve a intentar (avisarFirmaPendiente). Con el candado de ese caso se vuelve a mirar la marca: dos corridas a la vez no lo mandan dos veces.
   · Aquí no se firma nada ni se mueve dinero: firmar es driveLiberar → liberarSoporteDrive (sus dos firmas, permisos y reglas). Guardián driveFirmarCola;
     al revés: alrevesDriveFirmarCola. */
type Q = Pick<PoolClient, "query">;
export const FIRMA_HORAS = 24;
const FINAL = `('delivered', 'returned', 'cancelled', 'quote_rejected')`;

/* La primera firma entra a la cola (idempotente: una abierta por entrega). */
export async function abrirColaFirma(c: Q, x: { entrega: string; ciudad: string; negocio: string | null }): Promise<void> {
  await c.query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('firmar', 'drive_delivery', $1, $2, $3)
     on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [x.entrega, x.negocio, x.ciudad]);
}

/* La segunda firma libera: el caso se decide en la misma transacción. */
export async function cerrarColaFirma(c: Q, x: { entrega: string; actorId: string; motivo: string }): Promise<void> {
  await c.query(
    `update queue_items set status = 'decided', decision = 'liberada', reason = $3, decided_by = $2::uuid, decided_at = now()
      where queue = 'firmar' and subject_kind = 'drive_delivery' and subject_id = $1 and status = 'open'`, [x.entrega, x.actorId, x.motivo]);
}

/* El barrido cierra, sin persona, lo que ya no se puede firmar: la firma venció o la entrega ya no está en soporte. Devuelve cuántos cerró. */
export async function cerrarFirmasVencidas(horas: number): Promise<number> {
  return tx(async (c) => {
    // El mismo candado que toma liberarSoporteDrive (la fila de la entrega, for update, en orden): una segunda firma que llega a la vez termina primero y el caso
    // ya no está abierto cuando se vuelve a mirar; nunca se cierra «caducada» una liberación que se está completando.
    await c.query(`select d.id from drive_deliveries d where d.id in (select entero_o_nulo(q.subject_id) from queue_items q where q.queue = 'firmar' and q.subject_kind = 'drive_delivery' and q.status = 'open')
                    order by d.id for update of d`);
    return (await c.query(
      `update queue_items q set status = 'decided', decided_by = null, decided_at = now(),
              decision = case when d.support_at is null or d.status in ${FINAL} or d.picked_up_at is not null then 'sin_soporte' else 'caducada' end,
              reason = case when d.support_at is null or d.status in ${FINAL} or d.picked_up_at is not null then 'La entrega ya no está en soporte' else 'La firma pasó de ' || $1::int || ' horas sin la segunda' end
         from drive_deliveries d
        where q.queue = 'firmar' and q.subject_kind = 'drive_delivery' and q.status = 'open' and d.id = entero_o_nulo(q.subject_id)
          and (d.support_at is null or d.status in ${FINAL} or d.picked_up_at is not null
               or not exists (select 1 from audit_entries e where e.action = 'drive.soltar_soporte_firma' and e.target_kind = 'drive_delivery' and e.target_id = q.subject_id
                                and e.actor_kind = 'staff' and e.at >= d.support_at and e.at > now() - make_interval(hours => $1::int)))`, [horas])).rowCount ?? 0;
  });
}

async function puedeRecibir(u: string, x: { quien: string; cliente: string | null; negocio: string | null }): Promise<boolean> {
  if (await esSuPersona(db(), u, x.quien)) return false;
  if (await esSuPersona(db(), u, x.cliente)) return false;
  if (await esSuNegocio(db(), u, x.negocio)) return false;
  return true;
}
const NOMBRE = (u: string) => `coalesce(nullif(trim(coalesce(${u}.first_name, '') || ' ' || coalesce(${u}.last_name, '')), ''), 'Equipo')`;

/* El aviso, una vez por caso, al equipo de dinero de la ciudad sin quien pidió la firma. `soloEntrega`: la de esa entrega (al terminar la primera firma);
   sin ella, todos los casos abiertos sin aviso (el barrido). Devuelve cuántos casos avisó. */
export async function avisarFirmaPendiente(horas: number, soloEntrega: string | null = null): Promise<number> {
  const L = (await db().query<{ qid: string; entrega: string; ciudad: string; negocio: string | null; numero: string; cliente: string | null; fid: string; quien: string; quienN: string; para: string | null; paraN: string | null }>(
    `select q.id::text as qid, q.subject_id as entrega, q.city_id as ciudad, q.business_id as negocio, o.number as numero, o.user_id::text as cliente,
            f.fid, f.quien, f.quien_n as "quienN", f.para, f.para_n as "paraN"
       from queue_items q join drive_deliveries d on d.id = entero_o_nulo(q.subject_id) join operations o on o.id = d.operation_id
       join lateral (select e.id::text as fid, e.actor_id::text as quien, ${NOMBRE("ua")} as quien_n, e.after->>'segunda' as para, ${NOMBRE("ub")} as para_n
                       from audit_entries e left join users ua on ua.id = uuid_o_nulo(e.actor_id) left join users ub on ub.id = uuid_o_nulo(e.after->>'segunda')
                      where e.action = 'drive.soltar_soporte_firma' and e.target_kind = 'drive_delivery' and e.target_id = q.subject_id and e.actor_kind = 'staff'
                        and e.at >= d.support_at and e.at > now() - make_interval(hours => $1::int) order by e.at desc, e.id desc limit 1) f on true
      where q.queue = 'firmar' and q.subject_kind = 'drive_delivery' and q.status = 'open' and ($2::text is null or q.subject_id = $2)
        and not exists (select 1 from notifications n where n.ref_kind = 'drive_firma' and n.ref_id = q.id::text || ':' || f.fid)
      order by q.opened_at limit 50`, [horas, soloEntrega])).rows;
  let n = 0;
  for (const x of L) {
    const cand = (await db().query<{ id: string }>(
      `select m.user_id::text as id from staff_members m where m.status = 'active' and m.role in ('admin', 'finanzas')
          and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $1::text = any(m.cities))`, [x.ciudad])).rows.map((r) => r.id);
    // Nunca a quien la pidió (ni a otra cuenta de su persona), ni a la clienta del pedido ni a alguien de su negocio: ninguno podría firmar.
    const ids: string[] = [];
    for (const u of cand) if (await puedeRecibir(u, x)) ids.push(u);
    if (!ids.length) continue;
    const para = x.paraN ?? "otra persona del equipo";
    const v: { es: Record<string, string>; en: Record<string, string> } = {
      es: { que: "una liberación de DoorDash espera una segunda firma", detalle: `${x.quienN} firmó para liberar la entrega de DoorDash del pedido ${x.numero} (DoorDash confirmó que no la tiene) y nombró a ${para}. Falta la firma de ${para}, con su sesión: está en Colas › Por firmar. La firma vale ${horas} horas` },
      en: { que: "a DoorDash release is waiting for a second signature", detalle: `${x.quienN} signed to release the DoorDash delivery for order ${x.numero} (DoorDash confirmed it does not have it) and named ${para}. ${para}'s signature is missing, with their own session: it is in Queues › To sign. The signature is valid for ${horas} hours` } };
    // Una vez por FIRMA (la marca es caso:firma: una nueva primera firma, de otra persona o renovada tras vencer, vuelve a avisar una vez) aunque dos corridas
    // lleguen a la vez: con el candado de esa firma se vuelve a mirar la marca y se avisa dentro.
    const marca = `${x.qid}:${x.fid}`;
    const ya = await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`drive_aviso:drive_firma:${marca}`]);
      if ((await c.query(`select 1 from notifications n where n.ref_kind = 'drive_firma' and n.ref_id = $1 limit 1`, [marca])).rowCount) return true;
      await (await import("./avisos")).avisarMuchos(ids, "din_aviso", v, { href: `/admin/colas?caso=${x.qid}`, ref: ["drive_firma", marca] });
      return false;
    });
    if (!ya) n++;
  }
  return n;
}

/* El barrido (lib/drive-despacho.ts › barridoDrive): cierra lo que ya no se puede firmar y avisa lo que quedó sin aviso. */
export async function barridoFirmasDrive(horas: number): Promise<number> {
  const c = await cerrarFirmasVencidas(horas);
  return c + (await avisarFirmaPendiente(horas));
}

/* El caso en el detalle de Colas: la entrega, la firma que hay y quién puede completarla. Solo lectura. */
export type FirmaDeCola = {
  entrega: string; numero: string; estado: string; soporte: string | null; soporteDesde: string | null; ciudad: string; tz: string;
  quien: string; quienId: string; para: string; paraId: string | null; desde: string; vence: string; motivo: string | null; mia: boolean; suya: boolean;
};
export async function firmaDeCola(staffId: string, entrega: string, horas: number): Promise<FirmaDeCola | null> {
  if (!/^\d{1,18}$/.test(String(entrega))) return null;
  const r = (await db().query<FirmaDeCola>(
    `select d.id::text as entrega, o.number as numero, d.status as estado, d.support_reason as soporte, to_char(d.support_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "soporteDesde", d.city_id as ciudad, zona_ciudad(d.city_id) as tz,
            coalesce(f.quien_n, 'Equipo') as quien, f.quien as "quienId", coalesce(f.para_n, '—') as para, f.para as "paraId",
            to_char(f.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, to_char((f.at + make_interval(hours => $3::int)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as vence,
            f.motivo, f.para = $2::text as mia, cuenta_que_queda($2::uuid) = cuenta_que_queda(uuid_o_nulo(f.quien)) as suya
       from drive_deliveries d join operations o on o.id = d.operation_id
       join lateral (select e.actor_id::text as quien, ${NOMBRE("ua")} as quien_n, e.after->>'segunda' as para, ${NOMBRE("ub")} as para_n, e.at, e.reason as motivo
                       from audit_entries e left join users ua on ua.id = uuid_o_nulo(e.actor_id) left join users ub on ub.id = uuid_o_nulo(e.after->>'segunda')
                      where e.action = 'drive.soltar_soporte_firma' and e.target_kind = 'drive_delivery' and e.target_id = d.id::text and e.actor_kind = 'staff'
                        and e.at >= d.support_at and e.at > now() - make_interval(hours => $3::int)
                      order by (e.after->>'segunda' = $2::text) desc, e.at desc, e.id desc limit 1) f on true
      where d.id = $1::bigint`, [entrega, staffId, horas])).rows[0];
  return r ?? null;
}
