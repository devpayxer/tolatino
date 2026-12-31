import "server-only";
export { llaveOperacion, operacionDeLlave } from "./cifrado";
import type { Staff } from "./admin";
import { idioma } from "./idioma";
import { OPERACION_DELICADA as LA_REGLA } from "./operacion-delicada";

/* Seguridad · S-99 · Lo reservado en las vistas del equipo: UNA regla para listas, 360, buscadores, CSV, avisos, auditoría y copiloto.
   - Qué es reservado: una operación, por OPERACION_DELICADA (siempre por esa constante); un caso sin operación, por su negocio (NEGOCIO_DELICADO).
   - Cómo se tapa: donde se mira a una PERSONA, «Reservado» va en el negocio, el rubro, el detalle y el monto; donde se mira UN negocio, se quita la persona y el
     número y queda la referencia del cobro (hay que cuadrar). El texto libre de un caso sin operación y sin negocio no sale en ninguna lista.
   - Cuándo se ve entero: con el caso abierto por esa persona del equipo, con su motivo y por 10 minutos (lib/sistema/vidrio.ts abrirCaso). Decidir y responder lo exigen.
   Todo lo decide el servidor: la pantalla recibe la fila ya tapada con `reservado: true`. Guardián loDelicadoTapadoAlEquipo. */
/* Un Mandao no tiene negocio (business_id vacío): sin esto, negocio_delicado(null) diría que sí y todos saldrían tapados. Solo es reservado si la propia operación lo dice. */
export const OPERACION_DELICADA = (o: string) => `(${LA_REGLA(o)} and (${o}.business_id is not null or coalesce(${o}.details->>'neutro', '') = 'true'))`;

/* `b`: la columna del negocio (siempre un texto fijo). Sin negocio no hay de qué decirlo: falso. */
export const NEGOCIO_DELICADO = (b: string) => `(${b} is not null and negocio_delicado(${b}))`;
/* Un caso con operación se mira por ella; si no, por su negocio. `op`: la columna con el id de la operación. */
export const CASO_DELICADO = (op: string, b: string) => `coalesce((select ${OPERACION_DELICADA("odl")} from operations odl where odl.id = ${op}), ${NEGOCIO_DELICADO(b)})`;
/* Un caso de Soporte: su operación, la de la ayuda a la que está ligado o su negocio. `k`: el alias de support_cases. */
export const SOPORTE_DELICADO = (k: string) => CASO_DELICADO(`coalesce(${k}.operation_id, (select hdl.operation_id from help_requests hdl where hdl.id = ${k}.help_request_id))`, `${k}.business_id`);
/* Ni operación, ni ayuda, ni negocio: lo escrito no sale en ninguna lista (se clasifica por tema, prioridad y antigüedad). */

export type ClaseCaso = "help_request" | "support_case" | "dispute" | "chat_thread" | "compa_conversation" | "operation" | "ticket";
/* ¿Esta persona del equipo tiene abierto ese caso? `quien`: el parámetro con su id ($n); `id`: la columna con el id del caso, en texto. */
export const ABIERTO = (clase: ClaseCaso, quien: string, id: string) => `exists (select 1 from break_glass bgd where bgd.staff_id = ${quien}::uuid and bgd.target_kind = '${clase}' and bgd.target_id = ${id} and bgd.expires_at > now())`;

/* Abrir un caso pide poder ACTUAR en él, no solo verlo: quien solo mira (el rol «Solo lectura») no abre nada. Lo comprueban abrirCaso() y la base (1262). */
type Quien = { puede: Staff["puede"]; colas?: string[] };
export function puedeAbrirCaso(s: Quien, clase: ClaseCaso): boolean {
  const actua = (sec: string) => s.puede(sec, "editar") || s.puede(sec, "aprobar"), cola = (...k: string[]) => s.puede("colas", "ver") && actua("colas") && k.some((x) => (s.colas ?? []).includes(x));
  switch (clase) {
    case "help_request": return actua("colas") || actua("sop");
    case "support_case": return (s.puede("sop", "ver") && (actua("sop") || s.puede("tx", "aprobar"))) || cola("ticket");
    case "dispute": return cola("disputa");
    case "chat_thread": return cola("chat", "medios");
    case "compa_conversation": return s.puede("compa", "editar");
    case "operation": return (s.puede("tx", "ver") && actua("tx")) || cola("renta", "entrega", "firmar");
    case "ticket": return s.puede("evt", "ver") && actua("evt");
    default: return false;
  }
}

/* El rótulo en el idioma de quien mira (fuera de una petición, en español). */
export const RESERVADO = { es: "Reservado", en: "Private" } as const;
export async function rotuloReservado(): Promise<string> { try { return RESERVADO[await idioma()]; } catch { return RESERVADO.es; } }

/* La fila sin lo reservado: a cada campo nombrado, lo que lo reemplaza. Lo que no se nombra se queda. */
/* La fecha de lo reservado va al día: la hora sola ya dice cuál es. */
export const alDia = (at: string) => `${at.slice(0, 10)}T12:00:00Z`;
export function taparFila<T extends object>(x: T, con: Partial<T>): T & { reservado: true } { return { ...x, ...con, reservado: true }; }

/* Un envío reservado (lib/admin-reparto-9w.ts, lib/repartidor-admin.ts): en la lista queda el negocio y se va el número; donde salen personas, se va el negocio. */
export const envioEnLista = <T extends { numero: string; reservado?: boolean }>(x: T): T => (x.reservado ? { ...x, numero: "" } : x);
export const incidenciaEnLista = <T extends { numero: string | null; nota: { es: string; en: string }; foto: string | null; reservado?: boolean }>(x: T): T => (x.reservado ? { ...x, numero: null, nota: { ...RESERVADO }, foto: null } : x);
export const envioConPersonas = async <T extends { negocio: string | null }>(x: T, reservado: boolean): Promise<T> => (reservado ? { ...x, negocio: await rotuloReservado() } : x);

/* Las plantillas cuyo nombre ya dice el rubro, o que esa persona tiene una alergia (la comida por semana): en la lista de Envíos salen como «Reservado». */
const CLAVE_RESERVADA = /^(biz_)?(sal_|del_|fe_|insc_fe|sem_peticion|sem_aviso_peticion|sem_escoge)/;
export const claveReservada = (tpl: string) => CLAVE_RESERVADA.test(tpl);

/* Las colas donde un caso junta a una persona con un negocio, y si ese caso está reservado: por su operación (como su ficha, admin-colas › reservaDeCaso) y, si no tiene, por el negocio. Una sola regla
   para la lista de Colas y la auditoría. `q`: el alias de queue_items. */
export const CASO_DE_COLA = (q: string) => `coalesce(case
  when ${q}.queue in ('sop', 'cuidado', 'salir', 'estafa') then (select ${CASO_DELICADO("hr.operation_id", "hr.business_id")} from help_requests hr where hr.id = entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'ticket' then (select ${SOPORTE_DELICADO("kr")} from support_cases kr where kr.id = entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'disputa' then (select ${CASO_DELICADO("dr.operation_id", "dr.business_id")} from disputes dr where dr.id = entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'chat' and ${q}.subject_kind <> 'dm_thread' then hilo_reservado(entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'medios' and exists (select 1 from media mr where mr.id = uuid_o_nulo(${q}.subject_id) and mr.owner_kind = 'chat') then (${NEGOCIO_DELICADO(`${q}.business_id`)} or foto_de_hilo_reservada(uuid_o_nulo(${q}.subject_id)))
  when ${q}.queue = 'renta' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select rr.operation_id from rentals rr where rr.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)})
  when ${q}.queue = 'entrega' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select ir.operation_id from delivery_incidents ir where ir.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)})
  when ${q}.queue = 'firmar' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select vr.operation_id from drive_deliveries vr where vr.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)}) end, false)`;

/* La auditoría que lee el equipo (pantalla, CSV y 360): el renglón de algo reservado dice quién del equipo, qué acción y cuándo; ni de qué caso es, ni qué cambió, ni lo
   escrito. `a`: el alias de audit_entries. El rastro completo sigue en la base. */
export const AUDITORIA_DELICADA = (a: string) => `coalesce(case ${a}.target_kind
  when 'operation' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'order' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'payment' then cobro_reservado(entero_o_nulo(${a}.target_id))
  when 'ticket' then (select ${NEGOCIO_DELICADO("ea.business_id")} from tickets ta join events ea on ea.id = ta.event_id where ta.code = ${a}.target_id or ta.id = entero_o_nulo(${a}.target_id) limit 1)
  when 'help_request' then (select bool_or(${CASO_DELICADO("ha.operation_id", "ha.business_id")}) from help_requests ha where ha.id = entero_o_nulo(${a}.target_id) or ha.number = ${a}.target_id)
  when 'support_case' then (select bool_or(${SOPORTE_DELICADO("ka")}) from support_cases ka where ka.number = ${a}.target_id or ka.id = entero_o_nulo(${a}.target_id))
  when 'dispute' then (select ${CASO_DELICADO("da.operation_id", "da.business_id")} from disputes da where da.id = entero_o_nulo(${a}.target_id))
  when 'chat_thread' then hilo_reservado(entero_o_nulo(${a}.target_id))
  when 'compa_conversation' then (select bool_or(compa_conversacion_reservada_equipo(ca.id)) from compa_conversations ca where ca.number = ${a}.target_id or ca.id = entero_o_nulo(${a}.target_id))
  when 'case' then (select ${CASO_DE_COLA("qa")} or (${NEGOCIO_DELICADO("qa.business_id")} and qa.queue in ('sop', 'cuidado', 'salir', 'estafa', 'renta', 'disputa', 'chat', 'ticket', 'entrega', 'firmar')) from queue_items qa where qa.id = entero_o_nulo(${a}.target_id))
  when 'business' then (coalesce(${a}.after, '{}'::jsonb) ?| array['cita', 'numero', 'pedido', 'operacion', 'inscripcion'] and ${NEGOCIO_DELICADO(`${a}.target_id`)}) end, false)`;
/* Quién abrió un caso reservado, cuándo, de qué clase y con qué referencia se ve siempre; el motivo que escribió, solo con el permiso más alto de la auditoría (sys:aprobar). */
const APERTURA = new Set(["caso.abrir", "ayuda.foto.vidrio"]);
export type ComoAuditoria = { rot: string; motivo: string; ve: boolean };
export async function comoAuditoria(s: { puede: Staff["puede"] } | null): Promise<ComoAuditoria> {
  const rot = await rotuloReservado();
  return { rot, motivo: rot === RESERVADO.en ? "Private reason" : "Motivo reservado", ve: !!s?.puede("sys", "aprobar") };
}
export function taparAuditoria<T extends { action: string; target_kind: string; target_id: string | null; before: unknown; after: unknown; reason: string | null }>(x: T & { reservado?: boolean }, como: ComoAuditoria): T {
  if (APERTURA.has(x.action)) {
    const d = (x.after ?? {}) as { minutos?: unknown; ref?: unknown };
    return { ...x, before: null, after: d.minutos == null ? null : { minutos: d.minutos }, target_id: typeof d.ref === "string" ? d.ref : ["operation", "ticket"].includes(x.target_kind) ? como.rot : x.target_id, reason: como.ve ? x.reason : como.motivo };
  }
  return x.reservado ? { ...x, before: null, after: null, reason: como.rot, target_id: como.rot } : x;
}
