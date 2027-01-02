// 24 dic · Seguridad · S-99 · Guardián loDelicadoTapadoAlEquipo: lo reservado sale tapado en las vistas del equipo y se ve entero solo con el caso abierto (motivo, 10 minutos).
// Una regla por renglón: archivo, lo que tiene que decir (sin comentarios) y el mensaje. Todo sale de lib/delicado-equipo.ts; ninguna pantalla decide por su cuenta.
// Al revés: pruebas/alreves/alrevesLoDelicadoTapadoAlEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/s99-delicado.cjs.
const G = "loDelicadoTapadoAlEquipo";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/admin/";
export const REGLAS = [
  [L + "delicado-equipo.ts", 'import { OPERACION_DELICADA as LA_REGLA } from "./operacion-delicada";', "una operación reservada se dice siempre por OPERACION_DELICADA"],
  [L + "delicado-equipo.ts", "(${LA_REGLA(o)} and (${o}.business_id is not null or", "un Mandao, que no tiene negocio, no es reservado salvo que la operación lo diga"],
  [L + "delicado-equipo.ts", "bgd.expires_at > now()", "un caso abierto vence solo"],
  [L + "sistema/vidrio.ts", "if (m.length < 10) return", "abrir un caso pide un motivo de 10 letras o más", 2],
  [L + "sistema/vidrio.ts", 'action: "caso.abrir", targetKind: clase', "abrir un caso deja su renglón en la auditoría"],
  [L + "sistema/vidrio.ts", "const MINUTOS = 10;", "un caso se abre por 10 minutos"],
  [L + "admin-tx.ts", "return tapada ? filaReservada(fila, porNegocioTx(f, x), rot, abre ? opId : null, (aprobado ?? bruto) - (quitados ?? 0)) : fila;", "Transacciones tapa la fila reservada en el servidor"],
  [L + "admin-tx.ts", 'const PERSONA = DICE_RUBRO(f) ? `not ${OPERACION_DELICADA("o")} and ` : "";', "en una pestaña que dice el rubro no se busca a una persona"],
  [L + "admin-tx.ts", "r.rows.map(fila).map(", "el archivo de Transacciones sale tapado"],
  [L + "admin-pedidos-cierre.ts", 'ABIERTO("operation", "$3", "o.id::text")', "«Ver cierre» de lo reservado pide el caso abierto"],
  [L + "admin-dinero.ts", 'num: "", quien: rot, tarjeta: null', "Negocio 360 › Dinero: la referencia del cobro, sin la persona ni el número"],
  [L + "admin-usuarios.ts", 'num: null, negocio: rot, biz: ""', "Usuario 360 › Dinero no dice el negocio ni el número"],
  [L + "admin-buscar.ts", "x.tapada ? { ...x, bname: rot, total: null, aprobado: null, desde: false, hasta: null } : x", "el buscador del equipo no dice el negocio ni el monto"],
  [L + "admin-notif.ts", 'claveReservada(tpl) ? { tpl: "", reservado: true }', "Envíos y Correos no nombran la plantilla reservada"],
  [L + "delicado-equipo.ts", "|sem_peticion|sem_aviso_peticion|sem_escoge)/", "Envíos no dice que una persona tiene una alergia (comida por semana)"],
  [L + "soporte-equipo.ts", 'case when ${SOPORTE_DELICADO("c")} then $9::text else b.name end as negocio', "la lista de Soporte no dice el negocio"],
  [L + "soporte-equipo.ts", "if (c.del && !c.abierto) {", "la ficha de Soporte reservada sale cerrada"],
  [L + "soporte-equipo.ts", 'soloTomar ? null : await exigirAbierto(c, s, "support_case", k.id, k.del)', "atender un caso reservado pide abrirlo"],
  [L + "soporte-equipo.ts", 'if (rv) return E2(rv.es, rv.en); }', "devolver desde un caso reservado pide abrirlo"],
  [L + "admin-colas.ts", "x0.resv ? { ...x0, bname: rot, cover: null, sopr: null", "la lista de Colas no dice el negocio ni el motivo"],
  [L + "admin-colas.ts", 'if (rv && !rv.abierto) return { ...base, negocio: null,', "la ficha reservada de Colas sale cerrada"],
  [L + "admin-colas.ts", 'return k?.del ? { clase: "support_case", id: k.num,', "un caso de Soporte reservado también sale cerrado en Colas"],
  [L + "admin-colas.ts", "hilo_reservado(t.id) as del from", "una conversación es reservada por hilo_reservado, también en Colas", 2],
  [L + "admin-colas.ts", 'export const COLA_RESERVADA = CASO_DE_COLA("q");', "la lista de Colas usa la misma regla que la auditoría"],
  [L + "admin-colas.ts", ', dinc_en: null }', "la nota de una entrega reservada tampoco sale en inglés"],
  [L + "delicado-equipo.ts", "when 'case' then (select ${CASO_DE_COLA(\"qa\")} or (${NEGOCIO_DELICADO(\"qa.business_id\")} and", "la auditoría de un caso usa la misma regla que la lista"],
  ...[["renta", "rentals rr"], ["entrega", "delivery_incidents ir"], ["firmar", "drive_deliveries vr"]].map(([cola, t]) => [L + "delicado-equipo.ts", `.queue = '${cola}' then (\${NEGOCIO_DELICADO(\`\${q}.business_id\`)} or \${CASO_DELICADO(\`(select ${t.split(" ")[1]}.operation_id from ${t} `, `la cola «${cola}» se mira por su operación, no solo por el negocio`]),
  [L + "delicado-equipo.ts", "then hilo_reservado(entero_o_nulo(${q}.subject_id))", "la lista de Colas usa hilo_reservado para una conversación"],
  [L + "delicado-equipo.ts", "or foto_de_hilo_reservada(uuid_o_nulo(${q}.subject_id)))", "y para la foto de una conversación"],
  [L + "admin-colas.ts", 'dinc: x0.dinc ? `${x0.dinc.split("|")[0]}||` : null, fsig: x0.fsig ? `|', "la lista de Colas no dice el número de una entrega o una firma reservadas"],
  ["apps/web/app/api/mensajes/foto/[id]/route.ts", "select hilo_reservado($1::bigint) as del", "la foto de un mensaje es reservada por hilo_reservado"],
  [L + "admin-negocios.ts", "null::int as n from c where not del", "Negocio 360 › Confianza no enlaza un caso reservado: solo cuántos hay por cola"],
  [L + "admin-tx.ts", '(o.number ilike $${v.length} and (not ${OPERACION_DELICADA("o")} or ${ABIERTO("operation"', "lo reservado no se encuentra por su número sin el caso abierto"],
  [L + "dinero-alertas.ts", "detalle: sinElNumero(x.detalle, rsNum, rsRef)", "una alerta de dinero no dice el número reservado"],
  [L + "dinero-alertas.ts", '(select case when not ${OPERACION_DELICADA("o")} then o.number end from operations o where o.id = d.operation_id) as num', "la alerta de una disputa va por la referencia del cobro"],
  [L + "admin-pedidos-cierre.ts", 'select case when not ${OPERACION_DELICADA("o")} then o.number end as num, o.kind = ', "«Sin contestar ahora» no dice el número reservado"],
  [L + "admin-colas.ts", 'or ${CASO_DELICADO("h.operation_id", "h.business_id")})`;', "una ayuda reservada se tapa como la de Salud"],
  [L + "admin-colas.ts", "await sinPersona(q.business_id, L)", "la lista de un negocio reservado va sin la persona ni el número", 3],
  [A + "acciones-colas.ts", "const rv = await exigirCola(s, id); if (rv) return", "decidir un caso reservado pide abrirlo", 10],
  [A + "acciones-tx.ts", "if (o.cerrada) return", "devolver una operación reservada pide abrirla"],
  [L + "boletos-admin.ts", 'await exigirAbierto(c, s, "ticket", b.id, b.del)', "actuar sobre un boleto reservado pide abrirlo"],
  [L + "boletos-admin.ts", "p)).rows.map(sinEvento)", "Buscar boleto no dice el evento reservado"],
  [L + "evt-admin.ts", 'evento: RESERVADO as Bi, eid: "", dia: ""', "Usuario 360 › Actividad no dice el evento reservado", 2],
  [L + "admin-gam.ts", "negocio: x.del ? rot : x.bname", "un canje no dice el negocio reservado"],
  [L + "admin-vecinos.ts", 'then $2 else b.name end as negocio', "un cupón del 360 no dice el negocio reservado"],
  [L + "puerta-flujo.ts", "armarCsv(c, tipo, d.ev, fecha, d.del)", "el archivo de la puerta de un evento reservado va sin nombres"],
  [L + "admin-disputas.ts", 'case when not ${CASO_DELICADO("d.operation_id", "d.business_id")} then o.number end as num', "la lista de Disputas no dice el número reservado"],
  [L + "compa/admin-compa.ts", "if (k.reservado) return { ...base, operacion: null, caso: null", "una conversación reservada sale cerrada"],
  [L + "compa/contexto-copiloto.ts", "if (k.delicado) return null;", "de lo reservado no va nada al copiloto", 2],
  [L + "panel.ts", "negocio = { ...n, reservado: del };", "el panel en solo lectura de un negocio reservado va sin mensajes"],
  ["apps/web/app/panel/[id]/[[...r]]/page.tsx", "const vMsg = !(acc.soloVer && acc.negocio.reservado) && (", "la página del panel no enseña los mensajes de un negocio reservado en solo lectura"],
  [L + "fotos-privadas.ts", 'or ${CASO_DELICADO("h.operation_id", "h.business_id")}', "la foto de una ayuda reservada pide el caso abierto"],
  ["apps/web/app/api/ayuda/foto/[id]/route.ts", '(!m.tkdel || (await casoAbierto(s.id, "support_case", m.tkid!)))', "la foto de un caso reservado de Soporte pide el caso abierto"],
  ["apps/web/app/api/mensajes/foto/[id]/route.ts", 'if (del && !(await casoAbierto(s.id, "chat_thread", m.hilo))) return no();', "la foto de una conversación reservada pide el caso abierto"],
  [A + "sistema/Auditoria.tsx", "taparAuditoria(sinLoEscrito(x0.actor_kind, x0), como)", "la auditoría en pantalla tapa lo reservado"],
  [A + "acciones-analitica.ts", "taparAuditoria(sinLoEscrito(x.actor_kind, x), como)", "el archivo de la auditoría tapa lo reservado"],
  // Revisión de S-99, punto por punto.
  [L + "delicado-equipo.ts", "when 'payment' then cobro_reservado(", "la auditoría de un cobro se tapa por su operación o su negocio"],
  [L + "delicado-equipo.ts", "when 'chat_thread' then hilo_reservado(", "la auditoría de una conversación se tapa por su operación o su negocio"],
  [L + "delicado-equipo.ts", "reason: como.ve ? x.reason : como.motivo", "el motivo de una apertura solo lo lee quien tiene el permiso más alto de la auditoría"],
  [L + "delicado-equipo.ts", 've: !!s?.puede("sys", "aprobar")', "el permiso más alto de la auditoría es sys:aprobar"],
  [L + "sistema/vidrio.ts", "after: { minutos: MINUTOS, ref: f.ref }", "la apertura de un caso guarda su referencia"],
  [L + "sistema/vidrio.ts", "if (!puedeAbrirCaso(s, clase)) return", "abrir un caso pide poder actuar en él"],
  [L + "sistema/vidrio.ts", 'if (!puedeAbrirCaso(s, "help_request")) return', "abrir una ayuda pide poder actuar en ella"],
  ["packages/db/migrations/1262_abrir_caso_reservado.sql", "before insert on break_glass for each row execute function break_glass_puede()", "la base también exige poder actuar para abrir un caso"],
  ["apps/web/app/panel/[id]/[[...r]]/page.tsx", "equipo.partes = [...PARTES_RESERVADO];", "un negocio reservado abre al equipo solo su página y lo que vende"],
  ["apps/web/app/panel/[id]/[[...r]]/page.tsx", 'const PARTES_RESERVADO = ["page", "cat"] as const;', "las partes de un negocio reservado no llevan personas"],
  ["apps/web/app/panel/[id]/[[...r]]/page.tsx", "if (tapado) {", "las secciones con personas de un negocio reservado dicen «Reservado»"],
  [L + "drive-admin.ts", "...(x.reservado ? { ...sinNumero(x), seguir: null", "Operación en vivo de DoorDash no dice el número reservado"],
  [L + "drive-admin.ts", "filas: F.slice(0, 10).map(({ hay, ...x }) => sinNumero(x))", "Negocio 360 › DoorDash no dice el número reservado"],
  [L + "drive-admin.ts", "x.reservado ? { ...sinNumero(x), nota: null } : x", "el libro de DoorDash no dice el número reservado"],
  [L + "drive-admin.ts", "=> ({ ...sinNumero(x), codigo", "los recobros de DoorDash no dicen el número reservado"],
  [L + "drive-conciliacion.ts", 'case when not ${OPERACION_DELICADA("o")} then o.number end as numero', "la conciliación de DoorDash no dice el número reservado"],
  [A + "acciones-tx.ts", 'await operacionCerrada(s.id, String(numero ?? ""))', "las llamadas de una operación reservada piden abrirla"],
  [A + "acciones-tx.ts", "if (await operacionCerrada(s.id, String(numero))) return { ok: false, mensaje: E2(OPERACION_CERRADA.es", "deshacer la entrega de una renta reservada pide abrirla"],
  [L + "ruta.ts", "if (await V.operacionCerrada(s.id, numero)) return", "el recorrido de una operación reservada pide abrirla"],
  [L + "compa/admin-compa.ts", 'and not compa_conversacion_reservada_equipo(q.conversation_id) order by', "las preguntas sin respuesta no traen conversaciones reservadas"],
  [L + "compa/canales.ts", 'case when not ${NEGOCIO_DELICADO("i.business_id")} then c.number end as cp', "las entradas de los canales no ligan un negocio reservado con su conversación"],
  [L + "soporte-equipo.ts", "c.reservado ? { ...c, tema: null, at: alDia(c.at) } : c", "los casos de la ficha de un negocio reservado van sin tema ni hora"],
  [L + "admin-tx.ts", "at: alDia(x.at), tz: x.tz, st: x.st, total: bruto", "la fila reservada conserva su dinero, con la fecha al día"],
  [L + "admin-tx.ts", 'num: x.ref ? `Cobro ${x.ref}` : "", at: x.at.slice(0, 10), k: rot, total: x.aprobado ?? x.bruto, aprobado: null, desde: false, hasta: null', "el archivo de Transacciones conserva el monto y va con la referencia del cobro"],
  [L + "admin-reparto-9w.ts", "=> envioEnLista({ ...x, cursor: op })", "la lista de envíos no dice el número reservado"],
  [L + "admin-reparto-9w.ts", "(await envioConPersonas({ negocio: e.negocio }, e.reservado)).negocio", "la ficha de un envío reservado no dice el negocio"],
  [L + "repartidor-admin.ts", "map(incidenciaEnLista)", "las incidencias no dicen el número reservado", 2],
  [L + "boletos-admin.ts", 'dia: "", tipo: null, mesa: null, precio: 0, num: ""', "Buscar boleto no dice el día ni el número reservados"],
  [L + "datos/exportar.ts", "if (f.__delicada__ === true && vaciaAlEquipo(tabla, k)) { o[k] = null; continue; }", "en el archivo que saca el equipo, de lo reservado solo quedan la clase, el número, el estado y las fechas"],
  [L + "datos/exportar.ts", 'notifications: "true",', "el texto de un aviso no va en el archivo que saca el equipo"],
  [L + "datos/exportar.ts", 'payments: CASO_DELICADO("payments.operation_id", "payments.business_id"),', "un cobro reservado va marcado en el archivo que saca el equipo"],
  [L + "datos/exportar.ts", 'support_cases: `(${SOPORTE_DELICADO("support_cases")} or', "un caso de Soporte reservado va marcado en el archivo que saca el equipo"],
  [L + "datos/exportar.ts", 'support_messages: `coalesce((select ${SOPORTE_DELICADO("ks")} or', "los mensajes de un caso reservado van marcados en el archivo que saca el equipo"],
  [L + "datos/exportar.ts", "where rt.request_id = service_requests.id and negocio_delicado(rt.business_id))", "una solicitud reservada va marcada en el archivo que saca el equipo"],
  [L + "cobro-tardio.ts", '"equipo" in q && f.resv ? { ...f, numero: await rotuloReservado()', "un cobro en efectivo que sube tarde no dice al equipo el número reservado"],
  [L + "pago-en-revision.ts", "numero: resv ? llaveOperacion(op) : x.numero", "un pago en revisión reservado va por la referencia de su cobro"],
  [L + "pago-en-revision.ts", "limit 200`, [negocio]))).rows.map(sinSuNumero);", "los pagos en revisión salen sin el número reservado"],
  [L + "frenar-negocio.ts", "empezadas: E.map(R.sinSuNumero)", "lo que ya empezó en un negocio frenado sale sin el número reservado"],
  [L + "ver-como.ts", "vaciaAlEquipo(q.tabla, x) ? `case when not coalesce(t.", "«Ver como» no dice el monto ni el negocio de lo reservado"],
  ["apps/web/app/admin/Colas.tsx", "if (k.reservado && conf) return <><ConfirmarMotivo", "en un caso reservado de Colas, «Ver con motivo» abre la hoja del motivo"],
  [L + "admin-negocio-oper.ts", 'x.reservado ? { ...x, id: "", num: "", quien: rot, at: alDia(x.at) } : x', "Negocio 360 › Operación no dice la persona ni el número de lo reservado"],
  [L + "admin-negocio-oper.ts", 'num: r.res ? "" : r.num,', "las cancelaciones de Negocio 360 no dicen el número de lo reservado", 3],
  [L + "datos/exportar.ts", '"aid_turn_again", TABLA_FILA, TABLA_ESPERA])', "la fila y la lista de espera de un consultorio no van en el archivo que saca el equipo"],
  [L + "admin-pedidos-cierre.ts", "Still open and past its time", "un pedido sin cerrar reservado no dice el negocio en su detalle"],
  [L + "admin-viajes.ts", `case when \${OPERACION_DELICADA("o")} then '' else o.number end as num`, "los viajes sin cerrar no dicen el número reservado"],
  [L + "admin-viajes.ts", "if (await operacionCerrada(s.id, x.numero)) return", "cancelar o cerrar un viaje reservado pide abrirlo"],
  [L + "sin-recoger.ts", "case when o.resv then '' else o.number end as num", "lo pagado sin recoger no dice el número reservado"],
  [L + "apartado-soltar.ts", 'if (await V.operacionCerrada(s.id, String(x.numero ?? ""))) return', "soltar un apartado reservado pide abrirlo"],
  ["apps/web/app/panel/acciones-citas.ts", 'a.negocio.category_id === "NEG-PRO" || resv ?', "lo escrito en una cita reservada no va a la auditoría", 2],
  // S-155 · Un cobro o un mensaje se miran con las funciones que contestan sí o no (y sí cuando no saben): quien usa la regla no siempre dice quién pide.
  [L + "delicado-equipo.ts", 'where pc.id is not null and cobro_reservado(pc.id))', "el cobro de una alerta se mira con cobro_reservado"],
  [A + "acciones-colas.ts", 'after: { mensaje: "oculto", hilo: q.subject_id }', "ocultar un mensaje de un negocio anota de qué conversación es (sin eso, el renglón sale siempre tapado)"],
  [L + "delicado-equipo.ts", "or ${a}.detail->>'es' ~ '\\\\mtramo\\\\M' then null", "el «cobro N» de un tramo del reparto no se busca entre los cobros de la app"],
  [L + "delicado-equipo.ts", "(select dk.operation_id from leg_charges dk where dk.id = d.leg_charge_id)", "la disputa de un tramo se mira por la operación de ese tramo"],
  // S-155 · Cada clase de renglón de la auditoría, con su regla; las colas de «case», enteras; una ayuda, un caso de Soporte y una disputa se miran por su operación, no solo por el negocio.
  [L + "delicado-equipo.ts", 'coalesce((select ${OPERACION_DELICADA("odl")} from operations odl where odl.id = ${op}), ${NEGOCIO_DELICADO(b)})', "un caso con operación se mira por ella; si no, por su negocio"],
  [L + "delicado-equipo.ts", 'CASO_DELICADO(`coalesce(${k}.operation_id, (select hdl.operation_id from help_requests hdl where hdl.id = ${k}.help_request_id))`, `${k}.business_id`)', "un caso de Soporte se mira por su operación o la de su ayuda, no solo por el negocio"],
  [L + "delicado-equipo.ts", `.queue in ('sop', 'cuidado', 'salir', 'estafa') then (select \${CASO_DELICADO("hr.operation_id", "hr.business_id")} from help_requests hr`, "las ayudas de Colas se miran por su operación, no solo por el negocio"],
  [L + "delicado-equipo.ts", `.queue = 'ticket' then (select \${SOPORTE_DELICADO("kr")} from support_cases kr`, "los casos de Soporte de Colas se miran por su operación, no solo por el negocio"],
  [L + "delicado-equipo.ts", `.queue = 'disputa' then (select \${CASO_DELICADO("dr.operation_id", "dr.business_id")} from disputes dr`, "las disputas de Colas se miran por su operación, no solo por el negocio"],
  [L + "delicado-equipo.ts", "and qa.queue in ('sop', 'cuidado', 'salir', 'estafa', 'renta', 'disputa', 'chat', 'ticket', 'entrega', 'firmar')) from queue_items qa", "la auditoría de un caso de Colas no pierde ninguna cola"],
  ...[["operation", "(select bool_or(${OPERACION_DELICADA(\"oa\")}) from operations oa"], ["order", "(select bool_or(${OPERACION_DELICADA(\"oa\")}) from operations oa"], ["ticket", "(select ${NEGOCIO_DELICADO(\"ea.business_id\")} from tickets ta"],
    ["help_request", "(select bool_or(${CASO_DELICADO(\"ha.operation_id\", \"ha.business_id\")}) from help_requests ha"], ["support_case", "(select bool_or(${SOPORTE_DELICADO(\"ka\")}) from support_cases ka"], ["support_thread", "(select bool_or(${SOPORTE_DELICADO(\"ka\")}) from support_cases ka"],
    ["dispute", "(select ${CASO_DELICADO(\"coalesce(da.operation_id, (select dl.operation_id from leg_charges dl where dl.id = da.leg_charge_id))\", \"da.business_id\")} from disputes da"], ["compa_conversation", "(select bool_or(compa_conversacion_reservada_equipo(ca.id)) from compa_conversations ca"],
    ["user", "coalesce((select ${CASO_DELICADO(\"ia.operation_id\", \"ia.business_id\")} from delivery_incidents ia where ia.id = entero_o_nulo(${a}.after->>'incidencia')), false) or coalesce((select ${CASO_DELICADO(\"la.operation_id\", \"null::text\")} from delivery_legs la"],
    ["rental", "(select bool_or(${CASO_DELICADO(\"ra.operation_id\", \"ra.business_id\")}) from rentals ra left join operations oa on oa.id = ra.operation_id where ra.id = entero_o_nulo(${a}.target_id) or oa.number = ${a}.target_id"],
    ["drive_delivery", "${POR_OPERACION(\"drive_deliveries\", a)}"], ["delivery_leg", "${POR_OPERACION(\"delivery_legs\", a, \"null::text\")}"], ["leg_charge", "case when ${a}.action = 'repartidor.devolucion_hecha' then ${POR_OPERACION(\"delivery_legs\", a, \"null::text\")} else ${POR_OPERACION(\"leg_charges\", a, \"null::text\")} end"],
    ["leg_charges", "${POR_OPERACION(\"leg_charges\", a, \"null::text\")}"], ["leg_charge_refunds", "(select ${CASO_DELICADO(\"kc.operation_id\", \"null::text\")} from leg_charge_refunds zc"], ["shipment_link", "${POR_OPERACION(\"shipment_links\", a, \"null::text\")}"],
    ["mandao_recurrence", "(select ${CASO_DELICADO(\"mr.source_operation_id\", \"null::text\")} from mandao_recurrences mr"], ["plan_subscription", "${POR_OPERACION(\"plan_subscriptions\", a)}"], ["hold_renewals", "${POR_OPERACION(\"hold_renewals\", a)}"],
    ["offsession_charges", "${POR_OPERACION(\"offsession_charges\", a)}"], ["gateway_refunds", "(select ${CASO_DELICADO(OPERACION_DE_LO_DE_MAS(\"gr\")"], ["refund", "(select cobro_reservado(rz.payment_id) from refunds rz"], ["refunds", "(select cobro_reservado(rz.payment_id) from refunds rz"],
    ["money_alert", "(select ${CASO_DELICADO(OPERACION_DE_LA_ALERTA(\"ma\"), \"ma.business_id\")} or exists (select 1 from (select ${COBRO_DE_LA_ALERTA(\"ma\")}) pc (id) where pc.id is not null and cobro_reservado(pc.id))"], ["recon_diff", "exists (select 1 from recon_diffs rd"], ["drive_reconciliation_diff", "exists (select 1 from drive_reconciliation_diffs dd"],
    ["service_request", "(select bool_or(${SOLICITUD_DELICADA(\"sa\")}) from service_requests sa"], ["chat_message", "hilo_reservado(entero_o_nulo(${a}.after->>'hilo'))"], ["queue_item", "(select ${CASO_DE_COLA(\"qa\")} from queue_items qa"],
    ["door_incident", "(select ${NEGOCIO_DELICADO(\"pi.business_id\")} from door_incidents pi"], ["media", "foto_de_hilo_reservada(uuid_o_nulo(${a}.target_id)) or coalesce(${FOTO_DE_CASO(`(${a}.after->>'caso')`)}, false) or coalesce((select bool_or(${AYUDA_DELICADA(\"hm\")})"]]
    .map(([k, t]) => [L + "delicado-equipo.ts", `when '${k}' then ${t}`, `la auditoría de «${k}» se tapa por lo que tiene detrás`]),
  ...["after", "before"].map((x) => [L + "delicado-equipo.ts", `coalesce(\${a}.${x}, '{}'::jsonb) ?| array['cita', 'numero', 'num', 'pedido', 'orden', 'envio', 'reserva', 'renta', 'visita', 'apartado', 'solicitud', 'operacion', 'inscripcion']`, `el renglón de un negocio reservado que nombra algo de una persona sale tapado (${x})`]),
  [L + "delicado-equipo.ts", "else ${a}.target_kind <> all (array[${LIBRES_CATALOGO}, ${LIBRES_SISTEMA}, ${LIBRES_EQUIPO}, ${LIBRES_ARCHIVOS}, ${LIBRES_PUBLICADO}, ${LIBRES_VECINOS}, ${LIBRES_CUENTA}, ${LIBRES_CODIGOS}, ${LIBRES_LIQUIDACIONES}, ${LIBRES_GRUPOS}, ${LIBRES_PARA_MUCHOS}]) end, false) or ${NUMERO_RESERVADO(a)})", "una clase sin clasificar sale tapada, y el número de una operación reservada tapa cualquier clase"],
  [L + "delicado-equipo.ts", "regexp_matches(nr.value, '${FORMA_DE_NUMERO}', 'g') fr (n) join operations onr on onr.number = fr.n[1]", "el número de una operación reservada se reconoce por su forma, esté donde esté"],
  [L + "delicado-equipo.ts", 'const FORMA_DE_NUMERO = "\\\\m[A-Z]{1,2}-[0-9A-Z]+";', "la forma del número de una operación"],
  [L + "delicado-equipo.ts", "union all select 'motivo', ${a}.reason) nr (key, value)", "el motivo que nombra una operación reservada tapa el renglón"],
  [L + "delicado-equipo.ts", "onr.number = ltrim(nr.value, '#')", "el número de una operación reservada se reconoce también con su «#»"],
  [L + "delicado-equipo.ts", "from entero_o_nulo(nr.value) vr (id) join operations onr on onr.id = vr.id where nr.key = 'operacion'", "una operación reservada se reconoce también por su id"],
  [L + "delicado-equipo.ts", "or exists (select 1 from operations ot where ot.id = ${NUMERO_DE_LA_ALERTA(\"ma\")} and ${OPERACION_DELICADA(\"ot\")})", "una alerta se mira también por el número que nombra su texto"],
  [L + "delicado-equipo.ts", 'order by coalesce(${OPERACION_DELICADA("od")}, false) desc limit 1', "si el texto de una alerta nombra varios números, gana el reservado"],
  [L + "dinero-alertas.ts", 'end, ${NUMERO_DE_LA_ALERTA("a")})', "la lista de alertas mira también el número del texto"],
  [L + "delicado-equipo.ts", "or ${a}.after->>'detalle' is not null) and ${NEGOCIO_DELICADO(`${a}.target_id`)})", "el detalle que abrió el equipo en el panel de un negocio reservado sale tapado"],
  [L + "delicado-equipo.ts", "'visita', 'apartado', 'inscripcion', 'operacion', 'pago')", "el número de un pedido se mira en las llaves que lo llevan"],
  [L + "delicado-equipo.ts", 'onr where ${OPERACION_DELICADA("onr")})`', "el número que nombra un renglón se mira por su operación"],
  [L + "dinero-alertas.ts", 'and z.id in (${OPERACION_DE_LA_ALERTA("a")}, (select p.operation_id from payments p where p.id = ${COBRO_DE_LA_ALERTA("a")}),', "la lista de alertas usa la misma operación que la auditoría"],
  [L + "admin-usuarios.ts", 'taparAuditoria({ ...x, target_kind: "user", target_id: null }, como)', "el historial de Usuario 360 tapa lo reservado"],
  [L + "admin-usuarios.ts", '${AUDITORIA_DELICADA("e")} as reservado', "el historial de Usuario 360 usa la regla de la auditoría"],
  [L + "compa/admin-compa.ts", '${AUDITORIA_DELICADA("e")} as reservado', "el historial de El Compa usa la regla de la auditoría"],
];
/* El recorrido: todo archivo de lib/ que lee estas tablas y tiene un lector del equipo pasa por lib/delicado-equipo, o está aquí con su porqué. */
const TABLAS = /\b(?:from|join)\s+(?:operations|appointments|payments|support_[a-z_]+|compa_[a-z_]+|disputes|help_requests|delivery[a-z_]*)\b/, LECTOR = /\bStaff\b|\bequipo: ?[a-z]|\bstaffId\b/, PASA = /["'][^"']*\/delicado-equipo["']/;
const NADIE = "no lo lee el equipo: es del cliente, del negocio o de un trabajo del servidor", CIFRAS = "solo cifras o reglas, sin persona", ACTUA = "actúa sobre algo ya abierto y no devuelve a la pantalla una lista de personas", PEDIDO = "solo pedidos, productos o envíos por su número, sin la persona";
export const FUERA = {
  "ayuda-reclamo.ts": "el reclamo de un negocio: al equipo de dinero le enseña el pedido, los platos, el motivo y cuentas, nunca quién pidió ni nada de salud (lo de salud va aparte, en salud-pedido.ts; guardián reclamoDelNegocio)",
  "ayuda-momento.ts": "la devolución al momento de Comida: el equipo solo se la quita o se la devuelve a una persona por su cuenta, con motivo; no le enseña ningún pedido (guardián devolverAlMomento)",
  "fogon-cerrar.ts": "cierra UN pedido de comida por su número, tras operacionCerrada; no devuelve nada de la persona", "pedido-tarde.ts": "los pedidos y encargos que van tarde: el equipo solo cierra uno por su número (fogon-cerrar.ts pasó por operacionCerrada); no enseña ninguno",
  "admin-comida.ts": "los ajustes, cifras y propinas de un negocio de Comida; de un pedido, con qué se pagó y si es para otra persona, nunca quién",
  "recibe-otra.ts": "pedidos de Comida: al equipo solo le dice si es para otra persona y cuántos (guardián recibePrivado)",
  "camion-equipo.ts": "las paradas de un camión: el lugar que publicó, las horas y cuántos pedidos; nunca quién (guardián camionSinPerderPedidos)",
  "catering-equipo.ts": "los eventos con comida para el equipo: clase, fecha, personas, ciudad, estado y montos; nunca quién, la calle, las notas ni las alergias (guardián cateringSinSorpresas)",
  "medida-equipo.ts": "los pedidos de precio de un pastel: el pastel, la fecha, el precio y el número de pedido; nunca quién, la idea ni las alergias (guardián pastelSoloConSuPrecio)",
  "semana-cobro.ts": "el barrido y el cobro de la comida por semana: sus números y estados; no le enseña nada a nadie (guardián semanaUnSoloCobro)", "semana-equipo.ts": "un plan de comida para el equipo: tamaño, estado, fechas y montos; nunca quién, los platos ni las alergias (guardián semanaUnSoloCobro)",
  "fogon-panel.ts": "el motor de una venta de comida con fecha: cancela sus pedidos por número (el equipo pasó por fogon-equipo.ts); no enseña ninguno",
  "admin-alcohol.ts": "la edad y la licencia de alcohol: solo negocios que lo venden", "admin-analitica.ts": CIFRAS, "admin-confianza.ts": "tarjetas compartidas entre cuentas, sin negocio", "admin-devoluciones.ts": PEDIDO,
  "alergia-pedido.ts": "la petición de alergia de un pedido: la pide el caso de Soporte, que ya sale cerrado", "citas-salidas.ts": NADIE, "mesa-garantia.ts": "mesas de restaurante: su reservación no es de un rubro reservado",
  "urgencia-reclamo.ts": "urgencias de auto por su número, sin la persona ni su nota", "admin-negocios-dup.ts": "negocios parecidos y sus reclamos, sin clientes", "admin-planes.ts": "el plan del negocio, sin clientes", "alcohol-entrega.ts": "la entrega de alcohol", "alcohol-ramp.ts": "la licencia del repartidor",
  "ayuda-estafa.ts": ACTUA, "boletos-devolucion-equipo.ts": ACTUA, "compa/contexto-copiloto.ts": "usa OPERACION_DELICADA y no arma nada de lo reservado (dos reglas de arriba)", "compa/conversacion.ts": NADIE, "compa/interruptores.ts": CIFRAS,
  "conciliacion.ts": "diferencias con la pasarela, por su referencia, sin la persona", "crecimiento/promotores.ts": "los promotores, no los clientes",
  "datos/fusion-dinero.ts": "la persona y qué clase de asunto queda, sin negocio ni monto", "delicado-equipo.ts": "es la regla", "devolucion-consulta.ts": ACTUA, "dinero-alertas.ts": "la alerta de dinero, por su referencia, sin la persona",
  "disputas.ts": "la evidencia: la pide lib/admin-disputas.ts, que exige el caso abierto", "drive-despacho.ts": NADIE, "drive-dinero.ts": ACTUA, "drive-firmas.ts": "la firma de un caso de Colas, que ya sale cerrado", "drive-staff.ts": ACTUA,
  "encargos-admin.ts": PEDIDO, "entrega-tarde.ts": NADIE, "evt-liquidacion.ts": "la liquidación del evento, sin personas", "fiestas-dia.ts": ACTUA, "fiestas-equipo.ts": ACTUA, "frenar.ts": ACTUA, "guardia.ts": "la guardia de seguridad: nombres del equipo",
  "inscripciones.ts": NADIE, "layaway.ts": NADIE, "llamada-pedidos-admin.ts": "llamadas de un pedido: la acción exige la operación abierta", "llamada.ts": NADIE, "mayoreo-equipo.ts": PEDIDO, "mayoreo.ts": "el panel de mayoreo va sin el nombre de quien compra",
  "mayoristas-admin.ts": "los mayoristas, sin clientes", "mensajes.ts": NADIE, "mi-casa.ts": NADIE, "ninos-privado.ts": "se abre desde Colas, con motivo y auditoría", "nota-negocio.ts": "se abre con motivo y auditoría", "pedido-cancelar.ts": ACTUA, "pedidos.ts": NADIE,
  "rastro-lectura.ts": "es el rastro de las lecturas", "repartidor-dinero.ts": "el dinero del repartidor", "repartidor-ofertas.ts": NADIE, "reparto-admin-vivo.ts": ACTUA, "reparto-codigo-admin.ts": ACTUA, "reparto-envios.ts": NADIE, "reparto-links-admin.ts": ACTUA,
  "reparto-paga.ts": CIFRAS, "reparto-tarifas.ts": CIFRAS, "reportar.ts": "fallos de la app que manda la gente, sin negocio", "reporte-diario.ts": CIFRAS, "revision-pasarela.ts": "la revisión de un cobro, por su referencia", "ruta.ts": "el recorrido: la acción exige la operación abierta",
  "ayuda-plan.ts": "la visita de un plan del Hogar: su caso de Colas ya sale cerrado si es reservado", "equipo-salida.ts": NADIE, "mercado.ts": NADIE, "plan-botones.ts": NADIE, "planes.ts": "planes del Hogar: ninguna de sus subcategorías es reservada", "rentas.ts": "la renta de un caso de Colas, que ya sale cerrado si es reservado", "plan-cola.ts": "planes del Hogar: ninguna de sus subcategorías es reservada", "plan-convertir.ts": "planes del Hogar, sin la persona",
  "datos/al-unir.ts": "qué impide unir dos cuentas, por sección: sin negocio donde pidió, sin número ni monto", "formas-lugar-admin.ts": CIFRAS, "apartado-soltar.ts": "soltar uno reservado exige la operación abierta (regla de arriba)", "repartidor-freno.ts": "los pagos del repartidor",
  "soporte.ts": NADIE, "vivienda-textos.ts": "los textos del propio negocio para la revisión de vivienda justa, sin clientes",
};
/* S-155 · Las clases de renglón (target_kind) que la app escribe en la auditoría. Cada una tiene su regla en AUDITORIA_DELICADA o está en SIN_RESERVA con su porqué: una nueva sin
   clasificar falla aquí antes de subir. Donde la clase no está escrita sino que se calcula, CALCULADAS dice de dónde sale: de un tipo o de las llamadas (`de`: archivo y lo que se
   lee de él; `todas`: cuántas llamadas hay, para que ninguna quede sin leer), o cuáles son. */
export const CALCULADAS = {
  [`${L}admin.ts › $3`]: { clases: [] }, // la función que llaman todos: cada llamada se mira donde está
  [`${L}alcohol-reglas.ts › $3`]: { de: [L + "alcohol-reglas.ts", /await auditar\(c, x\.staff, "[^"]+", ("[a-z_]+")/g], todas: /await auditar\(/g },
  [`${L}alcohol-reglas.ts › targetKind`]: { clases: [] },
  [`${L}boletos-deuda.ts › $2`]: { de: [L + "boletos-deuda.ts", /await dejarEscrito\([^;{]*?"[a-z_]+\.[a-z_]+", ("[a-z_]+")/g], todas: /await dejarEscrito\(/g },
  [`${L}patrocinio.ts › $2`]: { de: [L + "patrocinio.ts", /"patrocinio\.devolver", ev \? ("[a-z_]+" : "[a-z_]+")/g] },
  [`${L}ninos-privado.ts › $4`]: { de: [L + "ninos-privado.ts", /"(?:nino\.ver|insc\.ver_nino)", ("[a-z_]+")/g] },
  [`${L}semana-panel.ts › $3`]: { de: [L + "semana-panel.ts", /accion: string, tipo: ([^,]+), id: string/g] },
  [`${L}consulta-pasarela.ts › $1`]: { de: [L + "consulta-pasarela.ts", /export type Tabla = ([^;]+);/g] },
  [`${L}rastro-lectura.ts › x.kind`]: { de: [L + "rastro-lectura.ts", /export type Leida = \{ kind: ([^;]+);/g] },
  [`${L}sistema/vidrio.ts › clase`]: { de: [L + "delicado-equipo.ts", /export type ClaseCaso = ([^;]+);/g] },
  [`${A}acciones-confianza.ts › q.subject_kind`]: { clases: ["com_post", "com_comment"] },
  [`${A}acciones-contenido.ts › kind`]: { clases: ["com_post", "com_comment"] },
};
/* Los elementos separados por comas desde `i` hasta que se cierra el paréntesis de fuera; `fin`: dónde se cerró. */
const partir = (s, i = 0) => {
  const o = []; let d = 0, q = null, b = "";
  for (; i < s.length; i++) {
    const ch = s[i];
    if (q) { b += ch; if (ch === q) q = null; continue; }
    if (ch === "'") { q = ch; b += ch; continue; }
    if ("([{".includes(ch)) d++;
    if (")]}".includes(ch) && d-- === 0) break;
    if (ch === "," && !d) { o.push(b.trim()); b = ""; } else b += ch;
  }
  return Object.assign([...o, b.trim()], { fin: i });
};
const LITERALES = (x) => [...x.matchAll(/["']([a-z0-9_]+)["']/g)].map((m) => m[1]);
/* De un archivo sin comentarios: [{ i, clase }] para lo escrito y [{ i, calcula }] para lo que no. */
function clasesQueEscribe(t) {
  const R = [], una = (i, x) => {
    // Una condición (`a ? "x" : b ? "y" : "z"`): cada rama tiene que ser un texto; si alguna no lo es, la clase se calcula.
    const lit = /^["']([a-z0-9_]+)["']$/.exec(x), si = (x.replace(/\?\?|\?\./g, "").match(/\?/g) ?? []).length, ramas = [...x.matchAll(/[?:]\s*["']([a-z0-9_]+)["']/g)].map((m) => m[1]);
    if (lit) R.push({ i, clase: lit[1] }); else if (si && ramas.length === si + 1) for (const y of ramas) R.push({ i, clase: y }); else R.push({ i, calcula: x.slice(0, 60) });
  };
  for (const m of t.matchAll(/insert\s+into\s+(?:public\.)?audit_entries\b\s*(?:\(([^)]*)\)\s*(values\s*\(|select\s))?/gi)) {
    const n = m[1] ? partir(m[1]).indexOf("target_kind") : -1;
    if (n < 0) { una(m.index, "sin leer"); continue; }
    for (let de = m.index + m[0].length; ;) { // values (…), (…): cada fila
      const v = partir(t.slice(de, de + 4000)), otra = /^\)\s*,\s*\(/.exec(t.slice(de + v.fin, de + v.fin + 40));
      una(m.index, v[n] ?? "sin leer");
      if (!otra || !/values/i.test(m[2])) break;
      de += v.fin + otra[0].length;
    }
  }
  for (const m of t.matchAll(/\btargetKind\s*(?:([,}\]])|:\s*)/g)) {
    if (m[1]) { if (/[{,]\s*$/.test(t.slice(0, m.index))) una(m.index, "targetKind"); continue; }
    const x = partir(t.slice(m.index + m[0].length, m.index + m[0].length + 300))[0].split(/[;\n]/)[0].trim();
    if (!/^string\b/.test(x)) una(m.index, x);
  }
  return R;
}
function auditoriaClasificada({ falla, sinComent, archivos, leer }) {
  const REG = L + "delicado-equipo.ts", r = sinComent(REG), regla = r.slice(r.indexOf("const RENGLONES_DE_DINERO"), r.indexOf("const APERTURA"));
  const con = new Set([...regla.matchAll(/(?:^\s*|`)when '([a-z0-9_]+)' then/gm)].map((m) => m[1])), sin = new Map();
  const listas = new Map([...r.matchAll(/^const (LIBRES_\w+) = "([^"]*)";$/gm)].map((m) => [m[1], m[2]]));
  for (const m of r.slice(r.indexOf("export const SIN_RESERVA"), r.indexOf("const FORMA_DE_NUMERO")).matchAll(/\[\s*"([^"]*)",\s*(LIBRES_\w+)\s*\]/g)) {
    if (!regla.includes(`\${${m[2]}}`)) falla(G, REG, 0, `${m[2]} está en SIN_RESERVA y AUDITORIA_DELICADA no la usa`);
    if (m[1].trim().length < 30) falla(G, REG, 0, `las clases de ${m[2]} están en SIN_RESERVA sin decir por qué`);
    for (const k of LITERALES(listas.get(m[2]) ?? "")) {
      if (con.has(k) || sin.has(k)) falla(G, REG, 0, `la clase «${k}» de la auditoría está clasificada dos veces`);
      sin.set(k, m[1]);
    }
    listas.delete(m[2]);
  }
  for (const k of listas.keys()) falla(G, REG, 0, `las clases de ${k} no tienen su porqué en SIN_RESERVA`);
  if (con.size < 30 || sin.size < 80) return falla(G, REG, 0, "no se pudo leer la clasificación de las clases de la auditoría (AUDITORIA_DELICADA y SIN_RESERVA)");
  const mira = (f, t, i, k) => { if (!con.has(k) && !sin.has(k)) falla(G, f, t.slice(0, i).split("\n").length, `la clase «${k}» de la auditoría no está clasificada: ponle su regla en AUDITORIA_DELICADA o su porqué en SIN_RESERVA (lib/delicado-equipo.ts)`); };
  const usadas = new Map();
  for (const f of archivos) {
    if (!/^(apps|packages|infra|scripts)\/.*\.(ts|tsx|sql|mjs|cjs|js)$/.test(f) || f.endsWith(".d.ts")) continue;
    if (!/audit_entries|targetKind/.test(leer(f))) continue;
    const t = f.endsWith(".sql") ? leer(f).replace(/^\s*--.*$/gm, "") : sinComent(f);
    for (const x of clasesQueEscribe(t)) {
      if (x.clase) { mira(f, t, x.i, x.clase); continue; }
      const k = `${f} › ${x.calcula}`, c = Object.hasOwn(CALCULADAS, k) ? CALCULADAS[k] : null;
      if (!c) { falla(G, f, t.slice(0, x.i).split("\n").length, `la clase de este renglón de la auditoría se calcula (${x.calcula}): anótala en CALCULADAS (guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs)`); continue; }
      usadas.set(k, (usadas.get(k) ?? 0) + 1);
      if (usadas.get(k) > 1) continue;
      const u = c.de ? sinComent(c.de[0]) : "", H = c.de ? [...u.matchAll(c.de[1])] : [], clases = c.de ? H.flatMap((m) => LITERALES(m[1])) : c.clases;
      if (c.de && (!clases.length || (c.todas && [...u.matchAll(c.todas)].length !== H.length))) falla(G, c.de[0], 0, `no se pudieron leer todas las clases que se calculan en ${k}`);
      for (const y of clases) mira(f, t, x.i, y);
    }
  }
  for (const [k, n] of usadas) if (n !== (CALCULADAS[k].veces ?? 1)) falla(G, k.split(" › ")[0], 0, `${k} se calcula en ${n} renglones y CALCULADAS dice ${CALCULADAS[k].veces ?? 1}: mira qué clases escribe el nuevo`);
  for (const k of Object.keys(CALCULADAS)) if (!usadas.has(k)) falla(G, k.split(" › ")[0], 0, `CALCULADAS dice ${k} y ya no está: quítalo`);
}
/* S-155 · De qué operación habla una alerta de dinero lo dice su sujeto. Cada forma que la app escribe está en la regla (OPERACION_DE_LA_ALERTA o COBRO_DE_LA_ALERTA) o aquí, con su
   porqué: una nueva sin clasificar falla antes de subir. SUJETO_SUELTO: los que no llevan su nombre escrito, por archivo y tipo de alerta. */
export const SUJETO_SIN_OPERACION = {
  cancelacion: "la llave de una cancelación: lleva su negocio", "seg-plazo": "un pago frenado: su texto lo nombra; la lista lo mira además en payment_reviews", capturado: "la regla mira payments y leg_charges; lo demás es de un patrocinio",
  "por-pagar": "lo que se le debe a una cuenta borrada, sin operación", voz: "el costo del mes", connect: "el costo del mes", drive: "el reporte de DoorDash de un día y sus diferencias, por su referencia", fogon_liquidaciones: "lo que se le paga a un negocio por muchas ventas",
  fogon_reversas: "una venta de comida con fecha: su tabla tiene permisos por fila; su texto nombra el pedido y lleva su negocio", restaurado: "un negocio, sin operación", "pago-en-pausa": "un pago al banco de un negocio", driver_payouts: "un pago a un repartidor por muchos viajes",
  driver_payout_reversals: "la reversión de un pago a un repartidor", driver_payout_extra_reversals: "la reversión de un pago a un repartidor", "saldo-repartidor": "el saldo de un repartidor", repartidor: "los pagos de un repartidor", webhook: "un aviso de Stripe, por su referencia", pro: "el plan de un negocio",
  "repartidor-vencida": "los pagos de un repartidor", cobro: "un cobro en efectivo que subió tarde: su texto nombra el pedido y lleva su negocio (su tabla solo se lee en lib/cobro-tardio.ts)", subscription_charges: "el plan de un negocio",
  event_settlements: "lo que se le paga a un negocio por un evento entero", event_settlement_reversals: "la reversión de lo pagado por un evento entero", sponsorship_refunds: "la devolución de un patrocinio", sponsorships: "el patrocinio de un negocio", event_sponsorships: "el patrocinio de un evento",
};
const SUJETO_SUELTO = {
  "refunds.id, en la regla": ["boletos-despues.ts refund_failed h.id", "cobros.ts refund_stuck r.id", "cobros.ts refund_failed r.id", "cobros.ts refund_failed h.id", "dinero-alertas.ts refund_stuck r.id", "disputas.ts refund_failed z.id", "evt-cambios.ts refund_stuck r.id", "cobro-queda-alertas.ts refund_stuck `${x.duda}:${x.id}`"],
  "la llave de offsession_charges, en la regla": ["cobro-fuera.ts offsession_unapplied a.idem", "cobro-fuera.ts offsession_stuck a.idem", "planes.ts offsession_unapplied a.idem"],
  "la llave de un reclamo, en la regla": ["ayuda-reclamo.ts transfer_stuck p.idem"],
  "su tabla, en la regla": ["dinero-alertas.ts dispute_due d.id", "dinero-alertas.ts dispute_unlinked d.id", "renovar-retencion.ts hold_stuck h.id", "revision-pasarela.ts extra_refund_stuck g.id", "consulta-pasarela.ts gateway_review ref", "cobros.ts hold_stuck sujeto"],
  "una devolución de Stripe que no está en el libro": ["cobros.ts refund_failed stripeRefundId"], "un día entero": ["conciliacion.ts fallo dia", "conciliacion.ts recon_no_corrio h.ayer"], "un aviso de Stripe, por su referencia": ["stripe-eventos.ts webhook_stuck x.id"],
  "de un negocio, sin operación": ["dinero-alertas.ts transfer_reversal_stuck r.id", "dinero-alertas.ts payout_failed p.id", "evt-liquidacion.ts transfer_stuck s.id", "evt-liquidacion.ts transfer_reversal_stuck r.id", "patrocinio.ts refund_stuck sujetoDe(r.id)", "planes.ts account_missing al.sujeto", "saldo-conectadas.ts connected_negative sujeto",
    "suscripcion.ts charge_unapplied idem", "suscripcion.ts charge_unapplied a.idem", "suscripcion.ts charge_stuck a.idem"],
  "la función por la que pasan: cada llamada se mira donde está": ["dinero-alertas.ts kind sujeto", "repartidor-dinero.ts gateway_review sujeto", "fogon-liquidacion.ts s codigo)", "fogon-liquidacion.ts s v?.resultado ?? \"sin_respuesta\")"],
};
const ABRE_ALERTA = /(?<!function )\b(?:(?:alertar|alertarOReabrir|recordarCadaDia)\(\s*|(?:alertarEnTx|anotarNuevaEnTx)\(\s*c\w*,\s*|(alertarAsiento|driveReconAbiertaEnTx)\(\s*)([^,;]+),\s*([^,;]+)/g;
function alertasClasificadas({ falla, sinComent, archivos, leer }) {
  const REG = L + "delicado-equipo.ts", r = sinComent(REG), regla = r.slice(r.indexOf("const DISPUTA_DE"), r.indexOf("const SOLICITUD_DELICADA")).replace(/^.* then null$/gm, ""); // esa línea dice lo que NO se busca
  const con = new Set([...regla.matchAll(/subject_id ~ '\^\(*([^']+)'/g)].flatMap((m) => m[1].match(/[a-z][a-z_]*(?:-[a-z]+)*/g) ?? [])), sueltos = new Set(Object.values(SUJETO_SUELTO).flat()), vistos = new Set();
  let n = 0;
  if (con.size < 40) return falla(G, REG, 0, "no se pudieron leer los sujetos de OPERACION_DE_LA_ALERTA");
  for (const f of archivos) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) || !/alertar|recordarCadaDia|anotarNuevaEnTx|driveReconAbiertaEnTx/.test(leer(f))) continue;
    const t = sinComent(f);
    if (!/dinero-alertas["']/.test(t) && !f.endsWith("/dinero-alertas.ts")) continue;
    for (const m of t.matchAll(ABRE_ALERTA)) {
      const linea = t.slice(0, m.index).split("\n").length, [kind, x] = m[1] === "driveReconAbiertaEnTx" ? ["drive_recon", m[3]] : [m[1] ? "gateway_review" : /"([a-z_]+)"/.exec(m[2])?.[1] ?? m[2].trim(), m[3].trim()];
      const nombres = [...x.matchAll(/`([a-z][a-z_]*(?:-[a-z]+)*)[:_]/g)].map((y) => (con.has(`${y[1]}_`) ? `${y[1]}_` : y[1])), k = `${f.split("/").pop()} ${kind} ${x}`;
      n++;
      if (!nombres.length) { if (sueltos.has(k)) vistos.add(k); else falla(G, f, linea, `el sujeto de esta alerta no lleva su nombre escrito (${kind} ${x.slice(0, 60)}): anótalo en SUJETO_SUELTO (guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs)`); }
      for (const y of nombres) if (!con.has(y) && !Object.hasOwn(SUJETO_SIN_OPERACION, y)) falla(G, f, linea, `la alerta «${y}:» no está clasificada: ponla en OPERACION_DE_LA_ALERTA (lib/delicado-equipo.ts) o en SUJETO_SIN_OPERACION con su porqué`);
    }
  }
  // Las que llevan el nombre de su tabla (consulta-pasarela › refDe, alertarOtroMonto): cada tabla de su lista cerrada, igual. Y money_alerts se escribe en un solo archivo.
  for (const [f, re] of [[L + "consulta-pasarela.ts", /export type Tabla =([^;]+);/], [L + "dinero-alertas.ts", /function alertarOtroMonto\(tabla: ([^,]+),/]]) {
    const tablas = [...(re.exec(sinComent(f))?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    if (tablas.length < 4) falla(G, f, 0, "no se pudo leer la lista de tablas de sus alertas");
    for (const y of tablas) if (!con.has(y) && !con.has(`capturado:${y}`) && !Object.hasOwn(SUJETO_SIN_OPERACION, y)) falla(G, f, 0, `la alerta de la tabla «${y}» no está clasificada: ponla en OPERACION_DE_LA_ALERTA (lib/delicado-equipo.ts) o en SUJETO_SIN_OPERACION con su porqué`);
  }
  for (const f of archivos) if (/^(apps|packages|services)\/.*\.(tsx?|mjs|cjs|js)$/.test(f) && !f.endsWith("lib/dinero-alertas.ts") && /insert into money_alerts\b/.test(leer(f))) falla(G, f, 0, "money_alerts se escribe solo desde lib/dinero-alertas.ts: ahí se mira qué dice su sujeto");
  if (n < 100) falla(G, REG, 0, `solo se leyeron ${n} alertas de dinero: el recorrido de SUJETO_SIN_OPERACION no está mirando`);
  for (const k of sueltos) if (!vistos.has(k)) falla(G, REG, 0, `SUJETO_SUELTO dice «${k}» y ya no está: quítalo`);
}
export function loDelicadoTapadoAlEquipo({ existsSync, readFileSync, falla, sinComent, archivos }) {
  auditoriaClasificada({ falla, sinComent, archivos, leer: (f) => readFileSync(f, "utf8") });
  alertasClasificadas({ falla, sinComent, archivos, leer: (f) => readFileSync(f, "utf8") });
  for (const f of archivos.filter((x) => x.startsWith("apps/web/lib/"))) {
    if (!f.endsWith(".ts") || Object.hasOwn(FUERA, f.split("apps/web/lib/")[1])) continue;
    const t = sinComent(f);
    if (TABLAS.test(t) && LECTOR.test(t) && !PASA.test(t)) falla(G, f, 0, "lee operaciones, cobros, casos o conversaciones para el equipo sin pasar por lib/delicado-equipo (o se anota en FUERA con su porqué)");
  }
  for (const [f, t, msg, n = 1] of REGLAS) if (!existsSync(f) || sinComent(f).split(t).length - 1 < n) falla(G, f, 0, msg);
}
