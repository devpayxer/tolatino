import "server-only";
import type { PoolClient } from "pg";
import { auditar } from "./admin";
import { db, tx } from "./db";
import { motivoDinero } from "./dinero-comun";
import { avisarAlPanel } from "./drive-despacho";
import { cerrarDrive } from "./drive-dinero";
import { FIRMA_HORAS, abrirColaFirma, avisarFirmaPendiente, cerrarColaFirma } from "./drive-firmas";
import { leerEntregaDrive } from "./drive-proveedor";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9dd-3 · LIBERAR UNA ENTREGA DE DOORDASH QUE QUEDÓ EN SOPORTE («DoorDash confirmó, por teléfono o su soporte, que no la tiene»). Una entrega en soporte
   (support_at: sin_respuesta, otra_cuenta, el 409 de cancelar con Dasher, lo que la base no dejó anotar) cuenta como VIVA (lib/drive-despacho.ts › VIVO):
   el equipo del negocio no puede tomar el pedido y el barrido no lo manda. Solo sale de soporte si DoorDash contesta por la API. Si DoorDash nunca vuelve,
   esta es la única salida, y por eso es la puerta más estrecha del dinero de Drive:
   · Dos firmas de dos PERSONAS (dos cuentas de la misma persona no: esSuPersona entre las dos) (el patrón de la segunda firma del repo: 0292 ajustes y 0310 devoluciones · decidirDevolucionFirma): DOS personas DISTINTAS del equipo
     activo, cada una con el permiso del dinero (tx:aprobar) y la ciudad de la entrega en su rol, y ninguna el cliente del pedido ni alguien de su
     negocio. Cada una firma con SU sesión (quien llama pasa actorId = la persona de staff()/requerir("tx", "aprobar"), con sus dos pasos) y nombra a la
     otra (segundaFirmaId). La primera firma queda en la auditoría (drive.soltar_soporte_firma, solo inserción) y no mueve nada; la de la otra persona, que la
     nombra a ella, libera. La firma pendiente vale FIRMA_HORAS y solo si es posterior a la entrada en soporte. Motivo obligatorio (MOTIVO_MIN a 200).
   · Solo una fila EN SOPORTE y VIVA (no terminada), sin recoger (recogida = perdida o culpa del cliente: cerrarDriveStaff), y nunca si la lectura de
     DoorDash con la cuenta de ahora la muestra viva (entonces DoorDash sí la tiene: que la cancelen allá y la lectura la suelta sola).
   · La transición, con la fila bloqueada (FOR UPDATE) e idempotente: sin aceptar (requesting/quote) → «quote_rejected»; aceptada → «cancelled» por
     DoorDash (cancelled_by 'doordash'). Las dos con cancel_reason 'liberada_soporte' y fuera de soporte (support_at null; el motivo de soporte queda en
     la auditoría). Ambas son estados finales que la base (0422 drive_deliveries_mover) deja desde un estado vivo, y salen de VIVO.
   · El dinero: una sin aceptar no tiene nada en el libro (el costo y la propina se anotan al aceptar) y no se cierra. Una aceptada se cierra como
     «cancela_doordash» sin que DoorDash se quede nada y sin cancelar el pedido: el MISMO cierre que hace cerrarSiFalta cuando DoorDash cancela antes de
     recoger (el libro recibe el crédito de lo anotado; ni devolución al cliente ni recobro al negocio). Si el cierre no se puede ahora (el mercado aún sin
     cobro), el barrido lo hace (drive-despacho › barridoDrive, «terminadas sin cierre»: la fila ya no está en soporte).
   · El pedido vuelve al panel del negocio si sigue confirmado, a domicilio y sin repartidor: la marca rep_nadie (la de alPanel, que para el reenvío solo
     a DoorDash del barrido) en la MISMA transacción que libera, y el aviso «Nadie tomó el pedido» (avisarAlPanel) después del commit.
   · Rastro: audit_entries (drive.soltar_soporte_firma de la primera; drive.soltar_soporte de la que libera, con las dos personas y los dos motivos) y operation_events
     (drive_liberada). Guardián driveLiberarDosFirmas; al revés: alrevesDriveWebhook. Las pantallas no son de aquí.
   9dd-10 · «Por firmar»: la primera firma abre su caso en Colas (misma transacción) y, después del commit, avisa al equipo de dinero (din_aviso, una vez, nunca a
   quien firmó); la segunda lo decide en la misma transacción que libera. Lo demás (la caducidad, el barrido) es de lib/drive-firmas.ts; guardián driveFirmarCola. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type Liberada = { ok: true; estado: "espera_firma" | "liberada" | "ya" } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MOTIVO_MIN = 10;
export { FIRMA_HORAS };
const VIVO = `status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')`;
const LIBERADA = "liberada_soporte";

/* ¿Puede firmar esta persona sobre una entrega de esta ciudad? Del equipo activo, con el permiso del dinero (tx:aprobar) y la ciudad en su rol (sin
   ciudades = todas): lo mismo que la puerta de lib/drive-staff.ts (puede), leído de la base para las DOS personas. */
async function firmante(c: Q, userId: string, ciudad: string): Promise<boolean> {
  return !!(await c.query(
    `select 1 from staff_members m join role_permissions p on p.role = m.role and p.section = 'tx' and p.action = 'aprobar' and p.allowed
      where m.user_id = $1::uuid and m.status = 'active' and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or $2::text = any(m.cities))`, [userId, ciudad])).rowCount;
}

export async function liberarSoporteDrive(x: { entrega: string; actorId: string; motivo: string; segundaFirmaId: string }): Promise<Liberada> {
  if (!ID.test(String(x?.entrega))) return no("Esa entrega no existe.", "That delivery does not exist.");
  if (!UUID.test(String(x.actorId)) || !UUID.test(String(x.segundaFirmaId))) return no("Falta quién firma.", "The signer is missing.");
  x = { ...x, actorId: x.actorId.toLowerCase(), segundaFirmaId: x.segundaFirmaId.toLowerCase() };
  if (x.actorId === x.segundaFirmaId) return no("La segunda firma es de otra persona del equipo.", "The second signature belongs to another team member.");
  const mo = motivoDinero(x.motivo, { min: MOTIVO_MIN, max: 200 });
  if (!mo.ok) return { ok: false, msg: mo.msg };
  const motivo = mo.m;
  const d0 = (await db().query<{ ext: string; vivo: boolean; soporte: boolean }>(
    `select external_delivery_id as ext, ${VIVO} as vivo, support_at is not null as soporte from drive_deliveries where id = $1::bigint`, [x.entrega])).rows[0];
  if (!d0) return no("Esa entrega no existe.", "That delivery does not exist.");
  // La lectura de DoorDash con la cuenta de ahora: si la muestra viva, DoorDash SÍ la tiene (nada se libera aquí). Un 404, un fallo o sin llaves: no dice
  // nada (es justo el caso de soporte: sin respuesta u otra cuenta) y deciden las dos firmas.
  if (d0.vivo && d0.soporte) {
    const g = await leerEntregaDrive(d0.ext).catch(() => null);
    if (g?.ok && g.dato.estado !== "quote" && g.dato.estado !== "cancelled")
      return no(`DoorDash todavía la muestra viva (${g.dato.estado}): no se libera. Pide a DoorDash que la cancele; la lectura la suelta sola.`,
        `DoorDash still shows it as live (${g.dato.estado}): it is not released. Ask DoorDash to cancel it; the read releases it by itself.`);
  }
  type R = { r: "espera" | "liberada" | "ya"; op: string; aceptada: boolean; cierra: boolean; panel?: { biz: string; numero: string } } | { r: "no"; msg: Bi };
  const r: R = await tx(async (c): Promise<R> => {
    const d = (await c.query<{ op: string; ciudad: string; status: string; vivo: boolean; soporte: string | null; razon: string | null; aceptada: boolean; recogida: boolean; motivoFin: string | null;
      cliente: string | null; negocio: string | null }>(
      `select d.operation_id::text as op, d.city_id as ciudad, d.status, d.${VIVO} as vivo, d.support_at::text as soporte, d.support_reason as razon, d.accepted_at is not null as aceptada,
              d.picked_up_at is not null as recogida, d.cancel_reason as "motivoFin", o.user_id::text as cliente, o.business_id as negocio
         from drive_deliveries d join operations o on o.id = d.operation_id where d.id = $1::bigint for update of d`, [x.entrega])).rows[0];
    if (!d) return { r: "no", msg: { es: "Esa entrega no existe.", en: "That delivery does not exist." } };
    // Las dos personas: del equipo, con el permiso del dinero y la ciudad; ninguna el cliente del pedido ni alguien de su negocio.
    for (const p of [x.actorId, x.segundaFirmaId]) {
      if (!(await firmante(c, p, d.ciudad))) return { r: "no", msg: p === x.actorId
        ? { es: "No tienes permiso para liberar entregas de DoorDash en esa ciudad (es el permiso de dinero).", en: "You don't have permission to release DoorDash deliveries in that city (it's the money permission)." }
        : { es: "La segunda firma tiene que ser de otra persona del equipo con el permiso de dinero en esa ciudad.", en: "The second signature has to come from another team member with the money permission in that city." } };
      if (await esSuPersona(c, p, d.cliente)) return { r: "no", msg: { es: "Ese pedido es de una cuenta de quien firma: firman otras personas del equipo.", en: "That order belongs to a signer's own account: other team members sign." } };
      if (await esSuNegocio(c, p, d.negocio)) return { r: "no", msg: { es: "Ese pedido es de un negocio de quien firma: firman otras personas del equipo.", en: "That order belongs to a signer's business: other team members sign." } };
    }
    // Dos cuentas de la MISMA persona (una fusionada en la otra) no son dos firmas: la comparación de la base (cuenta_que_queda), no solo el id.
    if (await esSuPersona(c, x.actorId, x.segundaFirmaId)) return { r: "no", msg: { es: "Las dos firmas son de la misma persona (dos cuentas suyas): firma otra persona del equipo.", en: "Both signatures belong to the same person (two of their accounts): another team member signs." } };
    // Ya liberada (una segunda llamada, o la otra firma que llega tarde): lo mismo, sin otro asiento.
    // Revisión de 634cdd1c · Completar el cierre en «ya» solo lo hacen las MISMAS dos personas que liberaron (las firmas de drive.soltar_soporte, en
    // cualquier orden): un tercero con tx:aprobar que no firmó lee «ya» y no dispara cerrarDrive con su actorId (el barrido lo completa).
    if (!d.vivo && d.motivoFin === LIBERADA) {
      const mismas = !!(await c.query(`select 1 from audit_entries where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte' and actor_kind = 'staff'
                                         and (after->'firmas') @> jsonb_build_array($2::text, $3::text) and jsonb_array_length(after->'firmas') = 2 limit 1`, [x.entrega, x.actorId, x.segundaFirmaId])).rowCount;
      return { r: "ya", op: d.op, aceptada: d.aceptada, cierra: mismas };
    }
    if (!d.vivo) return { r: "no", msg: { es: "Esa entrega ya terminó: no hay nada que liberar.", en: "That delivery already ended: there is nothing to release." } };
    if (!d.soporte) return { r: "no", msg: { es: "Esa entrega no está en soporte: se libera sola cuando DoorDash contesta.", en: "That delivery is not in support: it is released by itself when DoorDash answers." } };
    if (d.recogida) return { r: "no", msg: { es: "El Dasher ya la recogió: ciérrala como perdida o por culpa del cliente.", en: "The Dasher already picked it up: close it as lost or customer's fault." } };
    // La firma de la otra persona que nombra a esta, posterior a la entrada en soporte y de menos de FIRMA_HORAS.
    const otra = (await c.query<{ motivo: string | null }>(
      `select reason as motivo from audit_entries where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte_firma' and actor_kind = 'staff'
          and actor_id = $2 and after->>'segunda' = $3 and at >= $4::timestamptz and at > now() - make_interval(hours => $5::int) order by at desc limit 1`,
      [x.entrega, x.segundaFirmaId, x.actorId, d.soporte, FIRMA_HORAS])).rows[0];
    if (!otra) {
      const ya = await c.query(`select 1 from audit_entries where target_kind = 'drive_delivery' and target_id = $1 and action = 'drive.soltar_soporte_firma' and actor_kind = 'staff'
                                  and actor_id = $2 and after->>'segunda' = $3 and at >= $4::timestamptz and at > now() - make_interval(hours => $5::int)`,
        [x.entrega, x.actorId, x.segundaFirmaId, d.soporte, FIRMA_HORAS]);
      if (!ya.rowCount) await auditar(c, { actor: x.actorId, action: "drive.soltar_soporte_firma", targetKind: "drive_delivery", targetId: x.entrega, city: d.ciudad,
        before: { soporte: d.razon, aceptada: d.aceptada }, after: { segunda: x.segundaFirmaId }, reason: motivo });
      // 9dd-10 · La primera firma entra a la cola «Por firmar» (misma transacción; idempotente). El aviso al equipo, después del commit.
      await abrirColaFirma(c, { entrega: x.entrega, ciudad: d.ciudad, negocio: d.negocio });
      return { r: "espera", op: d.op, aceptada: d.aceptada, cierra: false };
    }
    const u = d.aceptada
      ? await c.query(`update drive_deliveries set status = 'cancelled', cancelled_by = 'doordash', cancel_reason = $2, support_at = null, support_reason = null, synced_at = now()
                        where id = $1::bigint and ${VIVO} and support_at is not null and picked_up_at is null`, [x.entrega, LIBERADA])
      : await c.query(`update drive_deliveries set status = 'quote_rejected', cancel_reason = $2, support_at = null, support_reason = null, synced_at = now()
                        where id = $1::bigint and status in ('requesting', 'quote') and support_at is not null`, [x.entrega, LIBERADA]);
    if (!u.rowCount) return { r: "no", msg: { es: "La entrega cambió mientras la liberabas. Prueba otra vez.", en: "The delivery changed while you were releasing it. Try again." } };
    const firmas = [x.segundaFirmaId, x.actorId];
    await auditar(c, { actor: x.actorId, action: "drive.soltar_soporte", targetKind: "drive_delivery", targetId: x.entrega, city: d.ciudad,
      before: { soporte: d.razon, desde: d.soporte, aceptada: d.aceptada }, after: { resultado: d.aceptada ? "cancelada por DoorDash" : "cotización rechazada", firmas, primera: { quien: x.segundaFirmaId, motivo: otra.motivo } }, reason: motivo });
    // El rastro en el pedido como los demás de Drive (actor 'system'; quién firmó está en la auditoría).
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'drive_liberada', 'system', $2::jsonb)`, [d.op, JSON.stringify({
      es: "DoorDash confirmó que no tiene la entrega: el equipo la liberó con dos firmas", en: "DoorDash confirmed it does not have the delivery: the team released it with two signatures" })]);
    // 9dd-10 · El caso de «Por firmar» se decide en la misma transacción que libera (decision «liberada», con la persona que firmó la segunda y su motivo).
    await cerrarColaFirma(c, { entrega: x.entrega, actorId: x.actorId, motivo });
    // Al panel EN ESTA transacción (la marca rep_nadie de alPanel): si el proceso muere después del commit, el barrido (paso 4) no lo vuelve a mandar solo a
    // DoorDash. Solo si sigue confirmado, a domicilio y sin repartidor (la que se liberó era su única entrega viva). El aviso, después del commit.
    const pan = (await c.query<{ biz: string; numero: string }>(
      `update operations set details = details || jsonb_build_object('rep_nadie', now()), updated_at = now()
        where id = $1::bigint and kind in ('order', 'market_order') and status = 'confirmed' and mode = 'delivery' and driver_id is null and not (details ? 'rep_nadie')
        returning business_id as biz, number as numero`, [d.op])).rows[0];
    return { r: "liberada", op: d.op, aceptada: d.aceptada, cierra: true, panel: pan };
  });
  if (r.r === "no") return { ok: false, msg: r.msg };
  if (r.r === "espera") {
    // 9dd-10 · El aviso al equipo de dinero (una vez por caso, nunca a quien firmó): si falla o no había a quién, el barrido lo vuelve a intentar.
    await avisarFirmaPendiente(FIRMA_HORAS, x.entrega).catch(() => undefined);
    return { ok: true, estado: "espera_firma" };
  }
  if (r.panel) await avisarAlPanel(r.panel.biz, r.panel.numero);
  // El cierre (y otra vez en «ya»: si el paso anterior se cortó, se completa; cerrarDrive no hace nada dos veces). Si falla, queda el rastro en el pedido
  // (drive_liberada_sin_cierre) y lo termina el barrido («terminadas sin cierre»: la fila ya no está en soporte).
  if (r.aceptada && r.cierra && !(await db().query(`select 1 from drive_closures where delivery_id = $1::bigint`, [x.entrega])).rowCount) {
    const k = await cerrarDrive({ entrega: x.entrega, cierre: "cancela_doordash", cobroDoorDash: 0, cancelaPedido: false, actorId: x.actorId, motivo: `DoorDash no la tiene (liberada): ${motivo}`.slice(0, 200) })
      .catch((e: unknown) => ({ ok: false as const, msg: { es: String((e as Error)?.message ?? e).slice(0, 200), en: String((e as Error)?.message ?? e).slice(0, 200) } }));
    if (!k.ok) {
      console.error(`[drive] el cierre de la entrega liberada ${x.entrega} no salió: ${k.msg.es}`);
      await db().query(`insert into operation_events (operation_id, kind, actor, note) select $1::bigint, 'drive_liberada_sin_cierre', 'system', $2::jsonb
                          where not exists (select 1 from operation_events where operation_id = $1::bigint and kind = 'drive_liberada_sin_cierre')`, [r.op, JSON.stringify({
        es: "La entrega de DoorDash se liberó pero su cierre de dinero no salió ahora: el barrido lo vuelve a intentar", en: "The DoorDash delivery was released but its money closing did not go through now: the sweep retries it" })]).catch(() => undefined);
    }
  }
  return { ok: true, estado: r.r };
}
