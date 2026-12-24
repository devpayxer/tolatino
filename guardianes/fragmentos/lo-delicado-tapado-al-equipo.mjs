// 24 dic · Seguridad · S-99 · Guardián loDelicadoTapadoAlEquipo: lo reservado sale tapado en las vistas del equipo y se ve entero solo con el caso abierto (motivo, 10 minutos).
// Una regla por renglón: archivo, lo que tiene que decir (sin comentarios) y el mensaje. Todo sale de lib/delicado-equipo.ts; ninguna pantalla decide por su cuenta.
// Al revés: pruebas/alreves/alrevesLoDelicadoTapadoAlEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/s99-delicado.cjs.
const G = "loDelicadoTapadoAlEquipo";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/admin/";
export const REGLAS = [
  [L + "delicado-equipo.ts", 'import { OPERACION_DELICADA } from "./operacion-delicada";', "una operación reservada se dice siempre por OPERACION_DELICADA"],
  [L + "delicado-equipo.ts", "bgd.expires_at > now()", "un caso abierto vence solo"],
  [L + "sistema/vidrio.ts", "if (m.length < 10) return", "abrir un caso pide un motivo de 10 letras o más", 2],
  [L + "sistema/vidrio.ts", 'action: "caso.abrir", targetKind: clase', "abrir un caso deja su renglón en la auditoría"],
  [L + "sistema/vidrio.ts", "const MINUTOS = 10;", "un caso se abre por 10 minutos"],
  [L + "admin-tx.ts", "return tapada ? filaReservada(fila, porNegocioTx(f, x), rot, opId) : fila;", "Transacciones tapa la fila reservada en el servidor"],
  [L + "admin-tx.ts", 'const PERSONA = DICE_RUBRO(f) ? `not ${OPERACION_DELICADA("o")} and ` : "";', "en una pestaña que dice el rubro no se busca a una persona"],
  [L + "admin-tx.ts", "r.rows.map(fila).map(", "el archivo de Transacciones sale tapado"],
  [L + "admin-pedidos-cierre.ts", 'ABIERTO("operation", "$3", "o.id::text")', "«Ver cierre» de lo reservado pide el caso abierto"],
  [L + "admin-dinero.ts", 'num: "", quien: rot, tarjeta: null', "Negocio 360 › Dinero: la referencia del cobro, sin la persona ni el número"],
  [L + "admin-usuarios.ts", 'negocio: rot, biz: "", cents: 0', "Usuario 360 › Dinero no dice el negocio ni el monto"],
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
  [L + "evt-admin.ts", 'evento: RESERVADO as Bi, eid: ""', "Usuario 360 › Actividad no dice el evento reservado", 2],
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
  [A + "sistema/Auditoria.tsx", "taparAuditoria(sinLoEscrito(x0.actor_kind, x0), rot)", "la auditoría en pantalla tapa lo reservado"],
  [A + "acciones-analitica.ts", "taparAuditoria(sinLoEscrito(x.actor_kind, x), rot)", "el archivo de la auditoría tapa lo reservado"],
  ["apps/web/app/panel/acciones-citas.ts", 'a.negocio.category_id === "NEG-PRO" || resv ?', "lo escrito en una cita reservada no va a la auditoría", 2],
];
export function loDelicadoTapadoAlEquipo({ existsSync, falla, sinComent }) {
  for (const [f, t, msg, n = 1] of REGLAS) if (!existsSync(f) || sinComent(f).split(t).length - 1 < n) falla(G, f, 0, msg);
}
