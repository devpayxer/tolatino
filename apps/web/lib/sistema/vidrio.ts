import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "../acceso-db";
import { auditar, type Staff } from "../admin";
import { colasVisibles } from "../admin-colas";
import { db, tx } from "../db";
import { ABIERTO, CASO_DELICADO, NEGOCIO_DELICADO, OPERACION_DELICADA, SOPORTE_DELICADO, operacionDeLlave, puedeAbrirCaso, type ClaseCaso } from "../delicado-equipo";

/* 9j · «Vidrio roto» del equipo a una foto de Salud (LAUNCH L464; plan §3): la foto privada de una ayuda con un consultorio (Doctores, NEG-SALUD)
   solo se muestra al equipo DESPUÉS de escribir el motivo. El motivo queda en break_glass (solo inserción) y en la auditoría; abre las fotos de esa
   ayuda a esa persona durante 10 minutos (cada vista sigue anotándose en la auditoría, como siempre). Sin motivo vigente, la ruta de la foto
   contesta 404 al equipo (el paciente y el consultorio la siguen viendo igual). Los demás rubros siguen como estaban (con su auditoría).
   Seguridad · S-99 · Ya no es solo la foto de Salud: abrirCaso(s, clase, id, motivo) abre un caso reservado de cualquier clase (CLASES), con el permiso y la ciudad de
   la suya; exigirAbierto() lo pide antes de decidir o responder. Volver a abrir, antes o después de los 10 minutos, lo renueva (otra fila y otro renglón). */
export const MINUTOS = 10;
type Bi = { es: string; en: string };
const SOLO_MIRA: Bi = { es: "Tu rol no abre casos reservados: pídeselo a quien los atiende.", en: "Your role doesn’t open private cases: ask whoever handles them." };

/* ¿La ayuda es reservada? (de un consultorio, o de una operación o un negocio reservado: lib/delicado-equipo.ts). */
const AYUDA_RESERVADA = `(b.category_id = 'NEG-SALUD' or ${CASO_DELICADO("h.operation_id", "h.business_id")})`;
export async function ayudaDeSalud(helpId: string): Promise<boolean> {
  if (!/^\d{1,18}$/.test(helpId)) return false;
  return (await db().query(`select 1 from help_requests h join businesses b on b.id = h.business_id where h.id = $1::bigint and ${AYUDA_RESERVADA}`, [helpId])).rowCount === 1;
}

/* S-73 · ¿La ayuda ya se resolvió? (su texto y sus fotos piden un motivo otra vez, sea del rubro que sea). */
export async function ayudaResuelta(helpId: string): Promise<boolean> {
  if (!/^\d{1,18}$/.test(helpId)) return false;
  return (await db().query(`select 1 from help_requests h where h.id = $1::bigint and h.status = 'resolved'`, [helpId])).rowCount === 1;
}

/* ¿Esta persona del equipo dio un motivo vigente para esta ayuda? */
export async function vidrioVigente(staffId: string, helpId: string): Promise<boolean> {
  return casoAbierto(staffId, "help_request", helpId);
}
/* …¿y para este caso, de la clase que sea? (con la transacción de quien decide, si la hay). */
export async function casoAbierto(staffId: string, clase: ClaseCaso, id: string, c?: PoolClient): Promise<boolean> {
  return (await (c ?? db()).query(`select 1 from break_glass where staff_id = $1 and target_id = $2 and target_kind = $3 and expires_at > now() limit 1`, [staffId, id, clase])).rowCount === 1;
}

/* Las colas donde está esa ayuda (sop, cuidado, salir o estafa): quien trabaja esa cola también la puede abrir. */
const COLAS_DE = `array(select distinct q.queue from queue_items q where q.subject_kind = 'help_request' and q.subject_id = h.id::text)`;
/* Abrir con motivo: la persona puede trabajar Soporte en la ciudad de la ayuda; el motivo tiene al menos 10 letras (no «ok»). Por la foto (la ruta
   de prueba y la del admin dan el id de una foto) o por la ayuda. */
export async function abrirVidrio(s: Staff, x: { foto?: string; ayuda?: string }, motivo: string): Promise<{ ok: true; msg: Bi; ayuda: string } | { ok: false; msg: Bi }> {
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!puedeAbrirCaso(s, "help_request")) return { ok: false, msg: SOLO_MIRA };
  if (m.length < 10) return { ok: false, msg: { es: "Escribe por qué necesitas verla (al menos 10 letras).", en: "Write why you need to see it (at least 10 letters)." } };
  const fila = (x.foto && /^[0-9a-f-]{36}$/.test(x.foto)
    ? await db().query<{ id: string; city: string | null; salud: boolean; resuelta: boolean; colas: string[] }>(
      `select h.id::text, h.city_id as city, ${AYUDA_RESERVADA} as salud, h.status = 'resolved' as resuelta, ${COLAS_DE} as colas from media m join help_requests h on m.owner_kind = 'help' and h.id = entero_o_nulo(m.owner_id)
         join businesses b on b.id = h.business_id where m.id = $1::uuid and m.private and m.status = 'visible'`, [x.foto])
    : x.ayuda && /^\d{1,18}$/.test(x.ayuda)
      ? await db().query<{ id: string; city: string | null; salud: boolean; resuelta: boolean; colas: string[] }>(`select h.id::text, h.city_id as city, ${AYUDA_RESERVADA} as salud, h.status = 'resolved' as resuelta, ${COLAS_DE} as colas from help_requests h join businesses b on b.id = h.business_id where h.id = $1::bigint`, [x.ayuda])
      : { rows: [] }).rows[0];
  if (!fila || !(fila.salud || fila.resuelta)) return { ok: false, msg: { es: "Esa foto no existe.", en: "That photo does not exist." } };
  if (!colasVisibles(s).some((c) => c === "sop" || fila.colas.includes(c)) || (s.cities.length && (!fila.city || !s.cities.includes(fila.city)))) return { ok: false, msg: { es: "Tu rol no ve las ayudas de esa ciudad.", en: "Your role cannot see help requests in that city." } };
  await tx(async (c) => {
    await c.query(`insert into break_glass (staff_id, target_kind, target_id, city_id, reason, expires_at) values ($1, 'help_request', $2, $3, $4, now() + make_interval(mins => $5::int))`, [s.id, fila.id, fila.city, m, MINUTOS]);
    await auditar(c, { actor: s.id, action: "ayuda.foto.vidrio", targetKind: "help_request", targetId: fila.id, city: fila.city ?? undefined, after: { minutos: MINUTOS, ref: fila.id }, reason: m });
  });
  return { ok: true, ayuda: fila.id, msg: { es: `Puedes verlas durante ${MINUTOS} minutos. Queda en la auditoría con tu motivo.`, en: `You can see them for ${MINUTOS} minutes. It goes in the audit log with your reason.` } };
}

/* Las clases de caso: quién la abre (el mismo permiso que su pantalla) y cómo se encuentra. La consulta recibe lo que manda la pantalla y devuelve el id con el que
   se guarda, su ciudad y si es reservado. (El texto de un aviso o de un correo no se abre: S-73.) */
type Hallado = { id: string; city: string | null; del: boolean; ref: string };   // ref: la referencia que se lee en la auditoría, sin persona ni negocio
const NUM = /^\d{1,18}$/;
const CLASES_CASO: readonly ClaseCaso[] = ["help_request", "support_case", "dispute", "chat_thread", "compa_conversation", "operation", "ticket", "health_report"];
export const esClaseCaso = (x: unknown): x is ClaseCaso => (CLASES_CASO as readonly unknown[]).includes(x);
async function hallar(s: Staff, clase: ClaseCaso, x: string): Promise<Hallado | undefined> {
  const ve = colasVisibles(s), quien = { equipo: s.id };
  switch (clase) {
    case "support_case": return (s.puede("sop", "ver") || ve.includes("ticket")) && /^TK-\d{4,12}$/.test(x)
      ? (await qAcceso<Hallado>(quien, `select k.id::text, k.number as ref, k.city_id as city, ${SOPORTE_DELICADO("k")} as del from support_cases k where k.number = $1 and not caso_reservado(k.id, $2::uuid)`, [x, s.id])).rows[0] : undefined;
    case "dispute": return ve.includes("disputa") && NUM.test(x)
      ? (await qAcceso<Hallado>(quien, `select d.id::text, d.id::text as ref, d.city_id as city, ${CASO_DELICADO("d.operation_id", "d.business_id")} as del from disputes d where d.id = $1::bigint`, [x])).rows[0] : undefined;
    case "chat_thread": return (ve.includes("chat") || ve.includes("medios")) && NUM.test(x)
      ? (await qAcceso<Hallado>(quien, `select t.id::text, t.id::text as ref, t.city_id as city, (${CASO_DELICADO("t.operation_id", "t.business_id")} or hilo_reservado(t.id)) as del from chat_threads t where t.id = $1::bigint`, [x])).rows[0] : undefined;
    case "compa_conversation": return s.puede("compa", "editar") && /^CP-\d{4,12}$/.test(x)
      ? (await qAcceso<Hallado>(quien, `select t.id::text, t.number as ref, t.city_id as city, compa_conversacion_reservada_equipo(t.id) as del from compa_conversations t where t.number = $1`, [x])).rows[0] : undefined;
    case "operation": { const op = s.puede("tx", "ver") || ["renta", "entrega", "firmar"].some((c) => (ve as string[]).includes(c)) ? operacionDeLlave(x) : null;
      return op ? (await qAcceso<Hallado>(quien, `select o.id::text, coalesce((select 'Cobro ' || max(p.id)::text from payments p where p.operation_id = o.id), 'Sin cobro') as ref, o.city_id as city, ${OPERACION_DELICADA("o")} as del from operations o where o.id = $1::bigint`, [op])).rows[0] : undefined; }
    case "ticket": return s.puede("evt", "ver") && /^TL-[A-HJ-NP-Z2-9]{3}-[2-9]{4}$/.test(x)
      ? (await qAcceso<Hallado>(quien, `select t.id::text, t.code as ref, t.city_id as city, (${OPERACION_DELICADA("o")} or ${NEGOCIO_DELICADO("e.business_id")}) as del from tickets t join operations o on o.id = t.operation_id join events e on e.id = t.event_id where t.code = $1`, [x])).rows[0] : undefined;
    // 1516 · Un reporte de salud sobre un pedido: siempre reservado.
    case "health_report": return ve.includes("salud") && NUM.test(x)
      ? (await qAcceso<Hallado>(quien, `select h.id::text, h.id::text as ref, h.city_id as city, true as del from health_reports h where h.id = $1::bigint`, [x])).rows[0] : undefined;
    default: return undefined;
  }
}

/* Abrir un caso reservado con su motivo: permiso de su clase, ciudad (uno sin ciudad lo abre solo quien no está limitado por ciudad) y motivo de 10 letras o más;
   una fila en break_glass y un renglón en la auditoría, juntos. El id del caso va en el rastro; lo que trae, nunca. */
export async function abrirCaso(s: Staff, clase: ClaseCaso, id: string, motivo: string): Promise<{ ok: true; id: string; msg: Bi } | { ok: false; msg: Bi }> {
  if (clase === "help_request") { const r = await abrirVidrio(s, { ayuda: id }, motivo); return r.ok ? { ok: true, id: r.ayuda, msg: r.msg } : r; }
  const m = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!puedeAbrirCaso(s, clase)) return { ok: false, msg: SOLO_MIRA };
  if (m.length < 10) return { ok: false, msg: { es: "Escribe por qué necesitas verlo (al menos 10 letras).", en: "Write why you need to see it (at least 10 letters)." } };
  const NO: Bi = { es: "Ese caso no existe o tu rol no lo ve.", en: "That case does not exist, or your role cannot see it." };
  const f = await hallar(s, clase, String(id ?? ""));
  if (!f || (s.cities.length && (!f.city || !s.cities.includes(f.city)))) return { ok: false, msg: NO };
  if (!f.del) return { ok: false, msg: { es: "Ese caso no está reservado: se ve sin motivo.", en: "That case is not private: it shows without a reason." } };
  await tx(async (c) => {
    await c.query(`insert into break_glass (staff_id, target_kind, target_id, city_id, reason, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6::int))`, [s.id, clase, f.id, f.city, m, MINUTOS]);
    await auditar(c, { actor: s.id, action: "caso.abrir", targetKind: clase, targetId: f.id, city: f.city ?? undefined, after: { minutos: MINUTOS, ref: f.ref }, reason: m });
  });
  return { ok: true, id: f.id, msg: { es: `Lo ves completo durante ${MINUTOS} minutos. Queda en la auditoría con tu motivo.`, en: `You see it in full for ${MINUTOS} minutes. It goes in the audit log with your reason.` } };
}

/* Decidir o responder un caso reservado exige tenerlo abierto. null = adelante; si no, lo que se dice (lo escrito en la pantalla no se pierde). */
export const CERRADO: Bi = { es: "Es un caso reservado: ábrelo con tu motivo para seguir. Lo que escribiste sigue aquí.", en: "This is a private case: open it with your reason to go on. What you wrote is still here." };
export async function exigirAbierto(c: PoolClient, s: Staff, clase: ClaseCaso, id: string, delicado: boolean): Promise<Bi | null> {
  return !delicado || (await casoAbierto(s.id, clase, id, c)) ? null : CERRADO;
}

/* ¿Es una operación reservada que esta persona no ha abierto? (por su número: lo que se pide desde Transacciones: llamadas, recorrido). */
export async function operacionCerrada(staffId: string, numero: string): Promise<boolean> {
  return (await db().query(`select 1 from operations o where o.number = $1 and ${OPERACION_DELICADA("o")} and not ${ABIERTO("operation", "$2", "o.id::text")} limit 1`, [numero, staffId])).rowCount === 1;
}
export const OPERACION_CERRADA: Bi = { es: "Es una operación reservada: ábrela con tu motivo para verlo.", en: "This is a private operation: open it with your reason to see it." };
