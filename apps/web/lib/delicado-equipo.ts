import "server-only";
export { llaveOperacion, operacionDeLlave } from "./cifrado";
import { idioma } from "./idioma";
import { OPERACION_DELICADA } from "./operacion-delicada";

/* Seguridad · S-99 · Lo reservado en las vistas del equipo: UNA regla para listas, 360, buscadores, CSV, avisos, auditoría y copiloto.
   - Qué es reservado: una operación, por OPERACION_DELICADA (siempre por esa constante); un caso sin operación, por su negocio (NEGOCIO_DELICADO).
   - Cómo se tapa: donde se mira a una PERSONA, «Reservado» va en el negocio, el rubro, el detalle y el monto; donde se mira UN negocio, se quita la persona y el
     número y queda la referencia del cobro (hay que cuadrar). El texto libre de un caso sin operación y sin negocio no sale en ninguna lista.
   - Cuándo se ve entero: con el caso abierto por esa persona del equipo, con su motivo y por 10 minutos (lib/sistema/vidrio.ts abrirCaso). Decidir y responder lo exigen.
   Todo lo decide el servidor: la pantalla recibe la fila ya tapada con `reservado: true`. Guardián loDelicadoTapadoAlEquipo. */
export { OPERACION_DELICADA };

/* `b`: la columna del negocio (siempre un texto fijo). Sin negocio no hay de qué decirlo: falso. */
export const NEGOCIO_DELICADO = (b: string) => `(${b} is not null and negocio_delicado(${b}))`;
/* Un caso con operación se mira por ella; si no, por su negocio. `op`: la columna con el id de la operación. */
export const CASO_DELICADO = (op: string, b: string) => `coalesce((select ${OPERACION_DELICADA("odl")} from operations odl where odl.id = ${op}), ${NEGOCIO_DELICADO(b)})`;
/* Un caso de Soporte: su operación, la de la ayuda a la que está ligado o su negocio. `k`: el alias de support_cases. */
export const SOPORTE_DELICADO = (k: string) => CASO_DELICADO(`coalesce(${k}.operation_id, (select hdl.operation_id from help_requests hdl where hdl.id = ${k}.help_request_id))`, `${k}.business_id`);
/* Ni operación, ni ayuda, ni negocio: lo escrito no sale en ninguna lista (se clasifica por tema, prioridad y antigüedad). */
export const SOPORTE_SUELTO = (k: string) => `(${k}.operation_id is null and ${k}.help_request_id is null and ${k}.business_id is null)`;

export type ClaseCaso = "help_request" | "support_case" | "dispute" | "chat_thread" | "compa_conversation" | "operation" | "ticket";
/* ¿Esta persona del equipo tiene abierto ese caso? `quien`: el parámetro con su id ($n); `id`: la columna con el id del caso, en texto. */
export const ABIERTO = (clase: ClaseCaso, quien: string, id: string) => `exists (select 1 from break_glass bgd where bgd.staff_id = ${quien}::uuid and bgd.target_kind = '${clase}' and bgd.target_id = ${id} and bgd.expires_at > now())`;

/* El rótulo en el idioma de quien mira (fuera de una petición, en español). */
export const RESERVADO = { es: "Reservado", en: "Private" } as const;
export async function rotuloReservado(): Promise<string> { try { return RESERVADO[await idioma()]; } catch { return RESERVADO.es; } }

/* La fila sin lo reservado: a cada campo nombrado, lo que lo reemplaza. Lo que no se nombra se queda. */
export function taparFila<T extends object>(x: T, con: Partial<T>): T & { reservado: true } { return { ...x, ...con, reservado: true }; }

/* Las plantillas cuyo nombre ya dice el rubro: en la lista de Envíos salen como «Reservado». */
const CLAVE_RESERVADA = /^(biz_)?(sal_|del_|fe_|insc_fe)/;
export const claveReservada = (tpl: string) => CLAVE_RESERVADA.test(tpl);

/* La auditoría que lee el equipo (pantalla, CSV y 360): el renglón de algo reservado dice quién del equipo, qué acción y cuándo; ni de qué caso es, ni qué cambió, ni lo
   escrito. `a`: el alias de audit_entries. El rastro completo sigue en la base. */
export const AUDITORIA_DELICADA = (a: string) => `coalesce(case ${a}.target_kind
  when 'operation' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'order' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'payment' then true
  when 'ticket' then (select ${NEGOCIO_DELICADO("ea.business_id")} from tickets ta join events ea on ea.id = ta.event_id where ta.code = ${a}.target_id or ta.id = entero_o_nulo(${a}.target_id) limit 1)
  when 'help_request' then (select bool_or(${CASO_DELICADO("ha.operation_id", "ha.business_id")}) from help_requests ha where ha.id = entero_o_nulo(${a}.target_id) or ha.number = ${a}.target_id)
  when 'support_case' then (select bool_or(${SOPORTE_DELICADO("ka")}) from support_cases ka where ka.number = ${a}.target_id or ka.id = entero_o_nulo(${a}.target_id))
  when 'dispute' then (select ${CASO_DELICADO("da.operation_id", "da.business_id")} from disputes da where da.id = entero_o_nulo(${a}.target_id))
  when 'chat_thread' then true
  when 'compa_conversation' then (select bool_or(${CASO_DELICADO("ca.operation_id", "ca.business_id")}) from compa_conversations ca where ca.number = ${a}.target_id or ca.id = entero_o_nulo(${a}.target_id))
  when 'case' then (select ${NEGOCIO_DELICADO("qa.business_id")} and qa.queue in ('sop', 'cuidado', 'salir', 'estafa', 'renta', 'disputa', 'chat', 'ticket', 'entrega', 'firmar') from queue_items qa where qa.id = entero_o_nulo(${a}.target_id))
  when 'business' then (coalesce(${a}.after, '{}'::jsonb) ?| array['cita', 'numero', 'pedido', 'operacion', 'inscripcion'] and ${NEGOCIO_DELICADO(`${a}.target_id`)}) end, false)`;
export function taparAuditoria<T extends { before: unknown; after: unknown; reason: string | null }>(x: T & { reservado?: boolean }, rot: string): T {
  return x.reservado ? { ...x, before: null, after: null, reason: rot, ...("target_id" in x ? { target_id: rot } : {}) } : x;
}
