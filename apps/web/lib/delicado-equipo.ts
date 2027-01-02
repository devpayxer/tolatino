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

export type ClaseCaso = "help_request" | "support_case" | "dispute" | "chat_thread" | "compa_conversation" | "operation" | "ticket" | "health_report";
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
    case "health_report": return cola("salud");
    default: return false;
  }
}

/* El rótulo en el idioma de quien mira (fuera de una petición, en español). */
export const RESERVADO = { es: "Reservado", en: "Private" } as const;
export async function rotuloReservado(): Promise<string> { try { return RESERVADO[await idioma()]; } catch { return RESERVADO.es; } }

/* La fila sin lo reservado: a cada campo nombrado, lo que lo reemplaza. Lo que no se nombra se queda. */
/* La fecha de lo reservado va al día: la hora sola ya dice cuál es. Quien llama pasa el día YA en la ciudad de la fila (sin ciudad, la casa): «AAAA-MM-DD», no el instante en UTC. */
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
  when ${q}.queue = 'salud' then true
  when ${q}.queue = 'ticket' then (select ${SOPORTE_DELICADO("kr")} from support_cases kr where kr.id = entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'disputa' then (select ${CASO_DELICADO("dr.operation_id", "dr.business_id")} from disputes dr where dr.id = entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'chat' and ${q}.subject_kind <> 'dm_thread' then hilo_reservado(entero_o_nulo(${q}.subject_id))
  when ${q}.queue = 'medios' and exists (select 1 from media mr where mr.id = uuid_o_nulo(${q}.subject_id) and mr.owner_kind = 'chat') then (${NEGOCIO_DELICADO(`${q}.business_id`)} or foto_de_hilo_reservada(uuid_o_nulo(${q}.subject_id)))
  when ${q}.queue = 'renta' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select rr.operation_id from rentals rr where rr.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)})
  when ${q}.queue = 'entrega' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select ir.operation_id from delivery_incidents ir where ir.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)})
  when ${q}.queue = 'firmar' then (${NEGOCIO_DELICADO(`${q}.business_id`)} or ${CASO_DELICADO(`(select vr.operation_id from drive_deliveries vr where vr.id = entero_o_nulo(${q}.subject_id))`, `${q}.business_id`)}) end, false)`;

/* La auditoría que lee el equipo (pantalla, CSV y 360): el renglón de algo reservado dice quién del equipo, qué acción y cuándo; ni de qué caso es, ni qué cambió, ni lo
   escrito. `a`: el alias de audit_entries. El rastro completo sigue en la base.
   S-155 · Toda clase de renglón (target_kind) está aquí: con su regla (un `when`) o en SIN_RESERVA con su porqué. Una clase que no está en ninguno de los dos sale tapada hasta que
   alguien la clasifique, y el guardián loDelicadoTapadoAlEquipo falla antes de que suba. */
const LIBRES_CATALOGO = "'category', 'subcategory', 'city', 'city_home', 'zone', 'module_type', 'filter', 'synonym', 'rank', 'plan', 'fee_rule', 'margin_rule', 'points_rule', 'coin_rule', 'promo_code', 'license_rule', 'license_kind', 'tax_rule', 'tax_class_rule', 'tax_remitter', 'housing_rule', 'dealer_rule', 'home_payment', 'fair_housing', 'alcohol_rule', 'alcohol_area', 'insurer', 'forma_lugar', 'event_genre', 'event_format', 'delivery_rate', 'delivery_rate_weather', 'delivery_payer_rule', 'shipment_prohibited_list', 'drive_city_rule', 'announcement', 'cms_string', 'legal_page', 'help_article', 'support_macro', 'notif_template', 'wa_template', 'com_host_question', 'mod_rule', 'mod_term', 'campaign', 'short_link', 'monthly_board'";
const LIBRES_SISTEMA = "'platform_config', 'feature_flag', 'store_secret', 'store_listings', 'review_account', 'build_request', 'founder_step', 'maintenance', 'incident', 'app_error_group', 'edge_purges', 'stripe_event', 'compa_model', 'compa_number', 'esp_label'";
const LIBRES_EQUIPO = "'staff', 'role_permission', 'queue', 'staff_holiday'";
const LIBRES_ARCHIVOS = "'report', 'negocios', 'search', 'recon_day', 'drive_reconciliation', 'drive_report_upload'";
const LIBRES_PUBLICADO = "'event', 'event_date', 'review', 'coupon', 'com_post', 'com_comment', 'com_host', 'com_host_kind', 'com_host_source', 'recommendation', 'wake_notice', 'dmca_notice'";
const LIBRES_VECINOS = "'dm_thread', 'dm_message'";
const LIBRES_CUENTA = "'session', 'claim', 'appeal', 'sensitive_change', 'baneo_revision', 'alcohol_ramp', 'retencion_legal', 'beta_tester', 'file'";
const LIBRES_CODIGOS = "'business_member', 'door_staff', 'driver', 'puesto'";
const LIBRES_LIQUIDACIONES = "'event_settlement', 'event_settlements', 'event_settlement_reversals', 'subscription_charges', 'sponsorship_refunds', 'driver_payout', 'driver_payouts', 'driver_payout_reversals', 'driver_payout_extra_reversals', 'fogon_liquidacion', 'fogon_liquidaciones', 'fogon_reversas'";
const LIBRES_GRUPOS = "'class_group'";
const LIBRES_PARA_MUCHOS = "'camion_parada', 'trip_run', 'fogon', 'semana', 'semana_plan', 'semana_cliente', 'medida', 'medida_pastel'";
export const SIN_RESERVA: [string, string][] = [
  ["Catálogo, reglas, tarifas y textos de To'Latino: el ajuste y su valor, sin persona ni operación", LIBRES_CATALOGO],
  ["El sistema y las apps: configuración, llaves (nunca su valor), versiones y fallos", LIBRES_SISTEMA],
  ["El equipo de To'Latino: quién entra, qué ve y cuándo descansa", LIBRES_EQUIPO],
  ["Un archivo o un cuadre del día: qué se sacó o si cuadró y cuántas filas, sin ninguna fila", LIBRES_ARCHIVOS],
  ["Lo publicado o su revisión: ya está a la vista de todos en la app", LIBRES_PUBLICADO],
  ["La conversación entre vecinos: no es con un negocio; el renglón dice que se leyó o se ocultó, nunca el texto", LIBRES_VECINOS],
  ["La cuenta o el papel de una persona o de un negocio: el trámite y su estado, sin ninguna operación", LIBRES_CUENTA],
  ["Un código que alguien escribió mal: el renglón no lleva nada más", LIBRES_CODIGOS],
  ["Dinero de un negocio o de un repartidor por muchas ventas, viajes o meses a la vez, no por la de una persona", LIBRES_LIQUIDACIONES],
  ["Un grupo de clases entero: cuántas personas había, sin decir quién; el motivo que escribió el negocio lo quita sinLoEscrito", LIBRES_GRUPOS],
  ["Lo que un negocio vende para muchos (una tanda, una parada, un viaje) o un encargo de comida: nunca de un rubro reservado; el número de un pedido lo mira NUMERO_RESERVADO", LIBRES_PARA_MUCHOS],
];
/* El número de una cita, renta, inscripción… se reconoce por su forma (C-1042, T-88), esté donde esté; el de un pedido es solo cifras y se mira en las llaves que lo llevan. */
const FORMA_DE_NUMERO = "\\m[A-Z]{1,2}-[0-9A-Z]+";
/* La operación de la que habla una alerta de dinero, por lo que dice su sujeto; y el cobro, cuando es de uno. `a`: el alias de
   money_alerts. Las usan la auditoría y la lista de alertas (lib/dinero-alertas.ts). Aquí no se lee ninguna tabla con permisos por fila (cobros, mensajes…): quien usa la regla no
   siempre dice quién pide, y la base le contestaría «nada», que se leería como «no es reservado». Para eso están cobro_reservado() e hilo_reservado(): contestan sí o no, y sí si no saben. */
/* Lo que la pasarela movió de más y se devuelve: la operación del cobro que lo originó. */
const OPERACION_DE_LO_DE_MAS = (g: string) => `case ${g}.subject_kind when 'offsession_charges' then (select oc.operation_id from offsession_charges oc where oc.id = ${g}.subject_id) when 'hold_renewals' then (select hw.operation_id from hold_renewals hw where hw.id = ${g}.subject_id) end`;
const DISPUTA_DE = "(select coalesce(d.operation_id, (select dk.operation_id from leg_charges dk where dk.id = d.leg_charge_id)) from disputes d where d.id = ";
/* `n`: el id con que termina el sujeto; se lee solo donde la condición ya dijo que termina en número. */
const N_DE = (a: string) => `substring(${a}.subject_id from '[0-9]+$')::bigint`;
const OPERACION_DEL_REPARTO = (a: string) => `when ${a}.subject_id ~ '^(mdo-vence|tramo-cancelado|asiento-viejo|captura-tramo|cobro-tramo|propina-sin-viaje|leg_charges|capturado:leg_charges):[0-9]{1,18}$' then (select k.operation_id from leg_charges k where k.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^(vuelta|asiento-tramo):[0-9]{1,18}$' then (select g.operation_id from delivery_legs g where g.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^leg_charge_refunds:[0-9]{1,18}$' then (select k.operation_id from leg_charge_refunds z join leg_charges k on k.id = z.charge_id where z.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^(disputa:drive-dev-|drive-recogida-tardia:|drive-decidido:)[0-9]{1,18}$' then (select y.operation_id from drive_deliveries y where y.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^(drive-parte|drive-parte-de-fallida):[0-9]{1,18}$' then (select y.operation_id from drive_recoveries y where y.id = ${N_DE(a)})`;
const OPERACION_FUERA_DE_SESION = (a: string) => `when ${a}.subject_id ~ '^(fallo|tarjeta|offsession_charges):[0-9]{1,18}$' then (select q.operation_id from offsession_charges q where q.id = ${N_DE(a)})
    when ${a}.kind in ('offsession_stuck', 'offsession_unapplied') then (select q.operation_id from offsession_charges q where q.idem_key = ${a}.subject_id)
    when ${a}.subject_id ~ '^verifica:' then coalesce((select w.operation_id from payment_actions w where w.pi = substring(${a}.subject_id from 10)), (select q.operation_id from offsession_charges q where q.stripe_pi = substring(${a}.subject_id from 10) order by q.id desc limit 1))
    when ${a}.subject_id ~ '^suelta:' then coalesce((select k.operation_id from leg_charges k where k.pi = substring(${a}.subject_id from 8)), (select w.operation_id from payment_actions w where w.pi = substring(${a}.subject_id from 8)), substring(${a}.detail->>'es' from 'operación ([0-9]{1,18})')::bigint)
    when (${a}.kind = 'hold_stuck' and ${a}.subject_id ~ '^[0-9]{1,18}$') or ${a}.subject_id ~ '^hold_renewals:[0-9]{1,18}$' then (select h.operation_id from hold_renewals h where h.id = ${N_DE(a)})
    when (${a}.kind = 'extra_refund_stuck' and ${a}.subject_id ~ '^[0-9]{1,18}$') or ${a}.subject_id ~ '^gateway_refunds:[0-9]{1,18}$' then (select ${OPERACION_DE_LO_DE_MAS("gx")} from gateway_refunds gx where gx.id = ${N_DE(a)})`;
export const OPERACION_DE_LA_ALERTA = (a: string) => `case
    when (${a}.kind in ('dispute_due', 'dispute_unlinked') and ${a}.subject_id ~ '^[0-9]{1,18}$') or ${a}.subject_id ~ '^disputa-fraude:[0-9]{1,18}$' or (${a}.kind = 'notice_stuck' and ${a}.subject_id ~ '^disputa:[0-9]{1,18}$') then ${DISPUTA_DE}${N_DE(a)})
    when ${a}.subject_id ~ '^(seg-anuncio-op|abierto|entrega|encargo|listo|reco_|cita|visita|recoger|mesa|sobra|tope|alc-vuelta|cancelacion:drive-vivo-):?[0-9]{1,18}$' or (${a}.kind in ('visit_stuck', 'hold_stuck') and ${a}.subject_id ~ '^disputa:[0-9]{1,18}$') then ${N_DE(a)}
    ${OPERACION_DEL_REPARTO(a)}
    ${OPERACION_FUERA_DE_SESION(a)}
    when ${a}.subject_id ~ '^(reclamo:|drive-reclamo-)[0-9]{1,18}$' then operacion_del_reclamo(${N_DE(a)})
    when ${a}.subject_id ~ '^rebaja:[0-9]{1,18}$' then (select hb.operation_id from help_requests hb where hb.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^(plan|plan-visita|espera):[0-9]{1,18}(:|$)' then (select ps.operation_id from plan_subscriptions ps where ps.id = split_part(${a}.subject_id, ':', 2)::bigint)
    when ${a}.subject_id ~ '^deuda:[0-9]{1,18}$' then (select u.operation_id from refund_dues u where u.id = ${N_DE(a)}) end`;
/* El número que nombra su texto; si nombra varios, el reservado. Uno de solo cifras se reconoce al empezar o detrás de lo que es («el pedido #1061394»): un tramo o un cobro no lo son. */
export const NUMERO_DE_LA_ALERTA = (a: string) => `(select od.id from regexp_matches(${a}.detail->>'es', '(${FORMA_DE_NUMERO})|(?:^|(?:pedido|orden|encargo|plan|mercado|boletos) )#?([0-9]{4,18})', 'g') fd (n) join operations od on od.number = coalesce(fd.n[1], fd.n[2]) order by coalesce(${OPERACION_DELICADA("od")}, false) desc limit 1)`;
/* «cobro N» en el texto es un cobro de payments, salvo en lo de un tramo del reparto, que tiene los suyos (leg_charges). */
export const COBRO_DE_LA_ALERTA = (a: string) => `case
    when ${a}.subject_id ~ '^(aviso|captura|cobrada|cobrar|completar|corta|liberar|reparar|revisada|capturado:payments):[0-9]{1,18}$' then ${N_DE(a)}
    when (${a}.kind in ('refund_stuck', 'refund_failed') and ${a}.subject_id ~ '^((cuenta|mano):)?[0-9]{1,18}$') or ${a}.subject_id ~ '^refunds:[0-9]{1,18}$' then (select f.payment_id from refunds f where f.id = ${N_DE(a)})
    when ${a}.subject_id ~ '^(mdo-vence|tramo-cancelado|asiento-viejo|asiento-tramo|captura-tramo|cobro-tramo|propina-sin-viaje|vuelta|leg_[a-z_]+|capturado:leg_charges):' or ${a}.detail->>'es' ~ '\\mtramo\\M' then null
    else substring(${a}.detail->>'es' from 'cobro ([0-9]{1,18})')::bigint end`;
/* Una solicitud de presupuesto: por su operación, su subcategoría o a quién se le pidió (la misma regla que el archivo de la persona, lib/datos/exportar.ts). */
const SOLICITUD_DELICADA = (r: string) => `(${CASO_DELICADO(`${r}.operation_id`, `${r}.accepted_business_id`)} or (${r}.subcategory_id is not null and subcategoria_delicada(${r}.subcategory_id)) or exists (select 1 from request_targets tr where tr.request_id = ${r}.id and negocio_delicado(tr.business_id)))`;
const AYUDA_DELICADA = (h: string) => CASO_DELICADO(`${h}.operation_id`, `${h}.business_id`);
/* El caso desde el que se vio una foto privada: «clase:id» (api/medios/privada). `c`: ese texto. */
const FOTO_DE_CASO = (c: string) => `case split_part(${c}, ':', 1)
    when 'help_request' then (select ${AYUDA_DELICADA("hf")} from help_requests hf where hf.id = entero_o_nulo(split_part(${c}, ':', 2)))
    when 'rental' then (select ${CASO_DELICADO("rf.operation_id", "rf.business_id")} from rentals rf where rf.id = entero_o_nulo(split_part(${c}, ':', 2)))
    when 'service_request' then (select ${SOLICITUD_DELICADA("sf")} from service_requests sf where sf.id = entero_o_nulo(split_part(${c}, ':', 2))) end`;
/* En cualquier clase: si lo de antes, lo de después o el motivo nombra el número de una operación reservada, el renglón sale tapado. En un ajuste a un repartidor, «pedido» es el
   número de lo que se pidió (driver_adjust_requests), no el de un pedido. */
const DEL_RENGLON = (x: string) => `jsonb_each_text(case when jsonb_typeof(${x}) = 'object' then ${x} else '{}'::jsonb end)`;
const NUMERO_RESERVADO = (a: string) => `exists (select 1 from (select * from ${DEL_RENGLON(`${a}.before`)} union all select * from ${DEL_RENGLON(`${a}.after`)} union all select 'motivo', ${a}.reason) nr (key, value),
    lateral (select onr.* from regexp_matches(nr.value, '${FORMA_DE_NUMERO}', 'g') fr (n) join operations onr on onr.number = fr.n[1]
      union all select onr.* from operations onr where onr.number = ltrim(nr.value, '#') and ${a}.action not like 'repartidor.ajuste%'
        and nr.key in ('pedido', 'cita', 'numero', 'num', 'orden', 'envio', 'reserva', 'renta', 'viaje', 'visita', 'apartado', 'inscripcion', 'operacion', 'pago')
      union all select onr.* from entero_o_nulo(nr.value) vr (id) join operations onr on onr.id = vr.id where nr.key = 'operacion') onr where ${OPERACION_DELICADA("onr")})`;
const POR_OPERACION = (tabla: "drive_deliveries" | "delivery_legs" | "leg_charges" | "shipment_links" | "plan_subscriptions" | "hold_renewals" | "offsession_charges", a: string, negocio = "tz.business_id") => `(select ${CASO_DELICADO("tz.operation_id", negocio)} from ${tabla} tz where tz.id = entero_o_nulo(${a}.target_id))`;
const RENGLONES_DE_DINERO = (a: string) => `when 'plan_subscription' then ${POR_OPERACION("plan_subscriptions", a)}
  when 'hold_renewals' then ${POR_OPERACION("hold_renewals", a)}
  when 'offsession_charges' then ${POR_OPERACION("offsession_charges", a)}
  when 'gateway_refunds' then (select ${CASO_DELICADO(OPERACION_DE_LO_DE_MAS("gr"), "gr.business_id")} from gateway_refunds gr where gr.id = entero_o_nulo(${a}.target_id))
  when 'refund' then (select cobro_reservado(rz.payment_id) from refunds rz where rz.id = entero_o_nulo(${a}.target_id))
  when 'refunds' then (select cobro_reservado(rz.payment_id) from refunds rz where rz.id = entero_o_nulo(${a}.target_id))
  when 'money_alert' then (select ${CASO_DELICADO(OPERACION_DE_LA_ALERTA("ma"), "ma.business_id")} or exists (select 1 from (select ${COBRO_DE_LA_ALERTA("ma")}) pc (id) where pc.id is not null and cobro_reservado(pc.id)) or exists (select 1 from operations ot where ot.id = ${NUMERO_DE_LA_ALERTA("ma")} and ${OPERACION_DELICADA("ot")}) from money_alerts ma where ma.id = entero_o_nulo(${a}.target_id))
  when 'recon_diff' then exists (select 1 from recon_diffs rd where rd.diff_key = ${a}.target_id and (${NEGOCIO_DELICADO("rd.business_id")} or (rd.ledger_ref ~ '^payment:[0-9]{1,18}$' and cobro_reservado(split_part(rd.ledger_ref, ':', 2)::bigint))))`;
const RENGLONES_DE_REPARTO = (a: string) => `when 'rental' then (select bool_or(${CASO_DELICADO("ra.operation_id", "ra.business_id")}) from rentals ra left join operations oa on oa.id = ra.operation_id where ra.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'drive_delivery' then ${POR_OPERACION("drive_deliveries", a)}
  when 'delivery_leg' then ${POR_OPERACION("delivery_legs", a, "null::text")}
  when 'leg_charge' then case when ${a}.action = 'repartidor.devolucion_hecha' then ${POR_OPERACION("delivery_legs", a, "null::text")} else ${POR_OPERACION("leg_charges", a, "null::text")} end
  when 'leg_charges' then ${POR_OPERACION("leg_charges", a, "null::text")}
  when 'leg_charge_refunds' then (select ${CASO_DELICADO("kc.operation_id", "null::text")} from leg_charge_refunds zc join leg_charges kc on kc.id = zc.charge_id where zc.id = entero_o_nulo(${a}.target_id))
  when 'shipment_link' then ${POR_OPERACION("shipment_links", a, "null::text")}
  when 'mandao_recurrence' then (select ${CASO_DELICADO("mr.source_operation_id", "null::text")} from mandao_recurrences mr where mr.id = entero_o_nulo(${a}.target_id))
  when 'drive_reconciliation_diff' then exists (select 1 from drive_reconciliation_diffs dd left join drive_deliveries dv on dv.id = dd.delivery_id where dd.city_id = split_part(${a}.target_id, ':', 1) and dd.diff_key = split_part(${a}.target_id, ':', 3) || ':' || split_part(${a}.target_id, ':', 4) and ${CASO_DELICADO("dv.operation_id", "dd.business_id")})`;
export const AUDITORIA_DELICADA = (a: string) => `(coalesce(case ${a}.target_kind
  when 'operation' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'order' then (select bool_or(${OPERACION_DELICADA("oa")}) from operations oa where oa.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id)
  when 'payment' then cobro_reservado(entero_o_nulo(${a}.target_id))
  when 'ticket' then (select ${NEGOCIO_DELICADO("ea.business_id")} from tickets ta join events ea on ea.id = ta.event_id where ta.code = ${a}.target_id or ta.id = entero_o_nulo(${a}.target_id) limit 1)
  when 'help_request' then (select bool_or(${CASO_DELICADO("ha.operation_id", "ha.business_id")}) from help_requests ha where ha.id = entero_o_nulo(${a}.target_id) or ha.number = ${a}.target_id)
  when 'support_case' then (select bool_or(${SOPORTE_DELICADO("ka")}) from support_cases ka where ka.number = ${a}.target_id or ka.id = entero_o_nulo(${a}.target_id))
  when 'dispute' then (select ${CASO_DELICADO("coalesce(da.operation_id, (select dl.operation_id from leg_charges dl where dl.id = da.leg_charge_id))", "da.business_id")} from disputes da where da.id = entero_o_nulo(${a}.target_id))
  when 'chat_thread' then hilo_reservado(entero_o_nulo(${a}.target_id))
  when 'health_report' then true
  when 'compa_conversation' then (select bool_or(compa_conversacion_reservada_equipo(ca.id)) from compa_conversations ca where ca.number = ${a}.target_id or ca.id = entero_o_nulo(${a}.target_id))
  when 'case' then (select ${CASO_DE_COLA("qa")} or (${NEGOCIO_DELICADO("qa.business_id")} and qa.queue in ('sop', 'cuidado', 'salir', 'estafa', 'renta', 'disputa', 'chat', 'ticket', 'entrega', 'firmar')) from queue_items qa where qa.id = entero_o_nulo(${a}.target_id))
  when 'business' then ((coalesce(${a}.after, '{}'::jsonb) ?| array['cita', 'numero', 'num', 'pedido', 'orden', 'envio', 'reserva', 'renta', 'visita', 'apartado', 'solicitud', 'operacion', 'inscripcion'] or coalesce(${a}.before, '{}'::jsonb) ?| array['cita', 'numero', 'num', 'pedido', 'orden', 'envio', 'reserva', 'renta', 'visita', 'apartado', 'solicitud', 'operacion', 'inscripcion'] or ${a}.after->>'detalle' is not null) and ${NEGOCIO_DELICADO(`${a}.target_id`)})
  when 'user' then coalesce((select ${CASO_DELICADO("ia.operation_id", "ia.business_id")} from delivery_incidents ia where ia.id = entero_o_nulo(${a}.after->>'incidencia')), false) or coalesce((select ${CASO_DELICADO("la.operation_id", "null::text")} from delivery_legs la where la.id = entero_o_nulo(${a}.after->>'tramo')), false)
  ${RENGLONES_DE_DINERO(a)}
  ${RENGLONES_DE_REPARTO(a)}
  when 'service_request' then (select bool_or(${SOLICITUD_DELICADA("sa")}) from service_requests sa where sa.id = entero_o_nulo(${a}.target_id) or sa.number = ${a}.target_id)
  when 'chat_message' then hilo_reservado(entero_o_nulo(${a}.after->>'hilo'))
  when 'support_thread' then (select bool_or(${SOPORTE_DELICADO("ka")}) from support_cases ka where ka.number = ${a}.target_id)
  when 'queue_item' then (select ${CASO_DE_COLA("qa")} from queue_items qa where qa.id = entero_o_nulo(${a}.target_id))
  when 'door_incident' then (select ${NEGOCIO_DELICADO("pi.business_id")} from door_incidents pi where pi.id = entero_o_nulo(${a}.target_id))
  when 'media' then foto_de_hilo_reservada(uuid_o_nulo(${a}.target_id)) or coalesce(${FOTO_DE_CASO(`(${a}.after->>'caso')`)}, false) or coalesce((select bool_or(${AYUDA_DELICADA("hm")}) from help_requests hm where hm.number = ${a}.before->>'ayuda'), false)
  else ${a}.target_kind <> all (array[${LIBRES_CATALOGO}, ${LIBRES_SISTEMA}, ${LIBRES_EQUIPO}, ${LIBRES_ARCHIVOS}, ${LIBRES_PUBLICADO}, ${LIBRES_VECINOS}, ${LIBRES_CUENTA}, ${LIBRES_CODIGOS}, ${LIBRES_LIQUIDACIONES}, ${LIBRES_GRUPOS}, ${LIBRES_PARA_MUCHOS}]) end, false) or ${NUMERO_RESERVADO(a)})`;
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
