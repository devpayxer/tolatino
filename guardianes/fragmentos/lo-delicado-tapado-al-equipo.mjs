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
  [L + "admin-tx.ts", "return tapada ? filaReservada(fila, porNegocioTx(f, x), rot, abre ? opId : null, bruto) : fila;", "Transacciones tapa la fila reservada en el servidor"],
  [L + "admin-tx.ts", 'const PERSONA = DICE_RUBRO(f) ? `not ${OPERACION_DELICADA("o")} and ` : "";', "en una pestaña que dice el rubro no se busca a una persona"],
  [L + "admin-tx.ts", "r.rows.map(fila).map(", "el archivo de Transacciones sale tapado"],
  [L + "admin-pedidos-cierre.ts", 'ABIERTO("operation", "$3", "o.id::text")', "«Ver cierre» de lo reservado pide el caso abierto"],
  [L + "admin-dinero.ts", 'num: "", quien: rot, tarjeta: null', "Negocio 360 › Dinero: la referencia del cobro, sin la persona ni el número"],
  [L + "admin-usuarios.ts", 'num: null, negocio: rot, biz: ""', "Usuario 360 › Dinero no dice el negocio ni el número"],
  [L + "admin-buscar.ts", "x.tapada ? { ...x, bname: rot, total: null } : x", "el buscador del equipo no dice el negocio ni el monto"],
  [L + "admin-notif.ts", 'claveReservada(tpl) ? { tpl: "", reservado: true }', "Envíos y Correos no nombran la plantilla reservada"],
  [L + "soporte-equipo.ts", 'case when ${SOPORTE_DELICADO("c")} then $9::text else b.name end as negocio', "la lista de Soporte no dice el negocio"],
  [L + "soporte-equipo.ts", "if (c.del && !c.abierto) {", "la ficha de Soporte reservada sale cerrada"],
  [L + "soporte-equipo.ts", 'soloTomar ? null : await exigirAbierto(c, s, "support_case", k.id, k.del)', "atender un caso reservado pide abrirlo"],
  [L + "soporte-equipo.ts", 'if (rv) return E2(rv.es, rv.en); }', "devolver desde un caso reservado pide abrirlo"],
  [L + "admin-colas.ts", "x0.resv ? { ...x0, bname: rot, cover: null, sopr: null", "la lista de Colas no dice el negocio ni el motivo"],
  [L + "admin-colas.ts", 'if (rv && !rv.abierto && rv.clase !== "help_request") return { ...base, negocio: null };', "la ficha reservada de Colas sale cerrada"],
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
  [L + "ruta.ts", "if (await V.operacionCerrada(s.id, numero)) return", "el recorrido de una operación reservada pide abrirla"],
  [L + "compa/admin-compa.ts", 'and not ${CASO_DELICADO("c.operation_id", "c.business_id")} order by', "las preguntas sin respuesta no traen conversaciones reservadas"],
  [L + "compa/canales.ts", 'case when not ${NEGOCIO_DELICADO("i.business_id")} then c.number end as cp', "las entradas de los canales no ligan un negocio reservado con su conversación"],
  [L + "soporte-equipo.ts", "c.reservado ? { ...c, tema: null, at: alDia(c.at) } : c", "los casos de la ficha de un negocio reservado van sin tema ni hora"],
  [L + "admin-tx.ts", "at: alDia(x.at), tz: x.tz, st: x.st, total: bruto", "la fila reservada conserva su dinero, con la fecha al día"],
  [L + "admin-tx.ts", 'num: x.ref ? `Cobro ${x.ref}` : "", at: x.at.slice(0, 10), k: rot, total: x.bruto', "el archivo de Transacciones conserva el monto y va con la referencia del cobro"],
  [L + "admin-reparto-9w.ts", "=> envioEnLista({ ...x, cursor: op })", "la lista de envíos no dice el número reservado"],
  [L + "admin-reparto-9w.ts", "(await envioConPersonas({ negocio: e.negocio }, e.reservado)).negocio", "la ficha de un envío reservado no dice el negocio"],
  [L + "repartidor-admin.ts", "map(incidenciaEnLista)", "las incidencias no dicen el número reservado", 2],
  [L + "boletos-admin.ts", 'dia: "", tipo: null, mesa: null, precio: 0, num: ""', "Buscar boleto no dice el día ni el número reservados"],
  [L + "admin-colas.ts", "deQuien: h?.quien ?? null,", "la ficha cerrada de una ayuda dice solo de quién es"],
  ["apps/web/app/panel/acciones-citas.ts", 'a.negocio.category_id === "NEG-PRO" || resv ?', "lo escrito en una cita reservada no va a la auditoría", 2],
];
/* El recorrido: todo archivo de lib/ que lee estas tablas y tiene un lector del equipo pasa por lib/delicado-equipo, o está aquí con su porqué. */
const TABLAS = /\b(?:from|join)\s+(?:operations|appointments|payments|support_[a-z_]+|compa_[a-z_]+|disputes|help_requests|delivery[a-z_]*)\b/, LECTOR = /\bStaff\b|\bequipo: ?[a-z]|\bstaffId\b/, PASA = /["'][^"']*\/delicado-equipo["']/;
const NADIE = "no lo lee el equipo: es del cliente, del negocio o de un trabajo del servidor", CIFRAS = "solo cifras o reglas, sin persona", ACTUA = "actúa sobre algo ya abierto y no devuelve a la pantalla una lista de personas", PEDIDO = "solo pedidos, productos o envíos por su número, sin la persona";
export const FUERA = {
  "admin-alcohol.ts": "la edad y la licencia de alcohol: solo negocios que lo venden", "admin-analitica.ts": CIFRAS, "admin-confianza.ts": "tarjetas compartidas entre cuentas, sin negocio", "admin-devoluciones.ts": PEDIDO,
  "admin-negocios-dup.ts": "negocios parecidos y sus reclamos, sin clientes", "admin-planes.ts": "el plan del negocio, sin clientes", "alcohol-entrega.ts": "la entrega de alcohol", "alcohol-ramp.ts": "la licencia del repartidor",
  "ayuda-estafa.ts": ACTUA, "boletos-devolucion-equipo.ts": ACTUA, "compa/contexto-copiloto.ts": "usa OPERACION_DELICADA y no arma nada de lo reservado (dos reglas de arriba)", "compa/conversacion.ts": NADIE, "compa/interruptores.ts": CIFRAS,
  "conciliacion.ts": "diferencias con la pasarela, por su referencia, sin la persona", "crecimiento/promotores.ts": "los promotores, no los clientes", "datos/exportar.ts": "pendiente de su propio cambio: va con el archivo de datos de la persona",
  "datos/fusion-dinero.ts": "la persona y qué clase de asunto queda, sin negocio ni monto", "delicado-equipo.ts": "es la regla", "devolucion-consulta.ts": ACTUA, "dinero-alertas.ts": "la alerta de dinero, por su referencia, sin la persona",
  "disputas.ts": "la evidencia: la pide lib/admin-disputas.ts, que exige el caso abierto", "drive-despacho.ts": NADIE, "drive-dinero.ts": ACTUA, "drive-firmas.ts": "la firma de un caso de Colas, que ya sale cerrado", "drive-staff.ts": ACTUA,
  "encargos-admin.ts": PEDIDO, "entrega-tarde.ts": NADIE, "evt-liquidacion.ts": "la liquidación del evento, sin personas", "fiestas-dia.ts": ACTUA, "fiestas-equipo.ts": ACTUA, "frenar.ts": ACTUA, "guardia.ts": "la guardia de seguridad: nombres del equipo",
  "inscripciones.ts": NADIE, "layaway.ts": NADIE, "llamada-pedidos-admin.ts": "llamadas de un pedido: la acción exige la operación abierta", "llamada.ts": NADIE, "mayoreo-equipo.ts": PEDIDO, "mayoreo.ts": "el panel de mayoreo va sin el nombre de quien compra",
  "mayoristas-admin.ts": "los mayoristas, sin clientes", "mensajes.ts": NADIE, "mi-casa.ts": NADIE, "ninos-privado.ts": "se abre desde Colas, con motivo y auditoría", "nota-negocio.ts": "se abre con motivo y auditoría", "pedido-cancelar.ts": ACTUA, "pedidos.ts": NADIE,
  "rastro-lectura.ts": "es el rastro de las lecturas", "repartidor-dinero.ts": "el dinero del repartidor", "repartidor-ofertas.ts": NADIE, "reparto-admin-vivo.ts": ACTUA, "reparto-codigo-admin.ts": ACTUA, "reparto-envios.ts": NADIE, "reparto-links-admin.ts": ACTUA,
  "reparto-paga.ts": CIFRAS, "reparto-tarifas.ts": CIFRAS, "reportar.ts": "fallos de la app que manda la gente, sin negocio", "reporte-diario.ts": CIFRAS, "revision-pasarela.ts": "la revisión de un cobro, por su referencia", "ruta.ts": "el recorrido: la acción exige la operación abierta",
  "soporte.ts": NADIE,
};
export function loDelicadoTapadoAlEquipo({ existsSync, falla, sinComent, archivos }) {
  for (const f of archivos.filter((x) => x.startsWith("apps/web/lib/"))) {
    if (!f.endsWith(".ts") || Object.hasOwn(FUERA, f.split("apps/web/lib/")[1])) continue;
    const t = sinComent(f);
    if (TABLAS.test(t) && LECTOR.test(t) && !PASA.test(t)) falla(G, f, 0, "lee operaciones, cobros, casos o conversaciones para el equipo sin pasar por lib/delicado-equipo (o se anota en FUERA con su porqué)");
  }
  for (const [f, t, msg, n = 1] of REGLAS) if (!existsSync(f) || sinComent(f).split(t).length - 1 < n) falla(G, f, 0, msg);
}
