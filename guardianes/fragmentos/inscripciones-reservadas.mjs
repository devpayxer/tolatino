// 23 dic · Seguridad · S-36 · Guardián inscripcionesReservadas (datos personales y permisos): Niños, Iglesias, Cursos y Deporte.
//   (1) quién recibe solicitudes de Niños lo dice UNA regla (cierreInsc, por puertaInsc) y la miran, en el servidor, la inscripción, la lista de espera, el cupo ofrecido y la ficha;
//   (2) toda solicitud de Iglesias, y la de un negocio delicado, es neutra: nota cifrada, avisos sin el lugar, el servicio ni quién, a la persona y al negocio;
//   (3) lo privado se borra desde el final de la inscripción, y la fecha del grupo no es un final;  (4) el tutor: versión y fecha del texto, sin dirección de internet;
//   (5) el Super Admin y los archivos que no pide la propia persona no dicen qué pidió cuando es delicado (OPERACION_DELICADA, sobre la única lista de la base).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesInscripcionesReservadas.cjs. Prueba: pruebas/e2e/insc-reservadas.cjs.
const G = "inscripcionesReservadas";
export const NOMBRE = G;
const una = (t) => t.replace(/\s+/g, " ");

export function inscripcionesReservadas({ readFileSync, existsSync, falla, sinComent, codigo }) {
  const L = "apps/web/lib/", I = `${L}inscripciones.ts`, N = `${L}ninos.ts`, NC = `${L}ninos-comun.ts`, RS = `${L}puerta-insc.ts`, RC = `${L}puerta-insc-comun.ts`, P = `${L}inscripciones-publico.ts`, NP = `${L}ninos-privado.ts`, OD = `${L}operacion-delicada.ts`, A = `${L}admin-tx.ts`,
    X = `${L}datos/exportar.ts`, AU = "apps/web/app/admin/acciones-usuarios.ts", M1 = "packages/db/migrations/0815_inscripciones_reservadas.sql", M3 = "packages/db/migrations/0820_indice_inscripciones_por_cifrar.sql", M2 = "packages/db/migrations/0816_avisos_inscripciones_reservadas.sql";
  for (const f of [I, N, NC, RS, RC, P, NP, OD, A, X, AU, M1, M2, M3]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo reservado de una inscripción");
  const pide = (t, f, trozo, msg) => { if (!t.includes(trozo)) falla(G, f, 0, msg); };
  const i = una(sinComent(I)), tramo = (de, a) => { const x = i.indexOf(de), y = x < 0 ? -1 : i.indexOf(a, x + de.length); return x < 0 ? "" : i.slice(x, y < 0 ? undefined : y); };

  // (1) Quién recibe.
  const n = una(sinComent(N));
  const vale = "l.status = 'valid' and licencia_vale(l.id) and coalesce(coalesce(l.expires_on, l.next_review) >= hoy_en_ciudad(b.city_id), true)";
  pide(n, N, `${vale} as vigente`, "la licencia del cuidado vale hasta su fecha, con el día de la ciudad del negocio");
  pide(una(sinComent(RS)), RS, `${vale}) as lic`, "la puerta mira la licencia del cuidado con la misma cuenta que la herramienta");
  pide(n, N, 'recibe: !cierreInsc({ rubro: "ninos", kn: kind, licencia: lic.estado === "valid"', "la ficha y el panel dicen si recibe con la misma regla");
  for (const [de, que] of [["export async function inscribirme(", "inscribirse"], ["export async function anotarmeEspera(", "la lista de espera"], ["export async function ofrecerCupo(", "ofrecer un cupo"]])
    if (!/const cierre = await puertaInsc\(negocio, s, c\); if \(cierre\)/.test(tramo(de, "export async function "))) falla(G, I, 0, `${que}: el servidor mira si el lugar recibe solicitudes de Niños, en la misma transacción`);
  if (!tramo("export async function ofrecerCupo(", "export async function ").includes('?? { id: w.item, k: "clase" as KindInsc }')) falla(G, I, 0, "ofrecer un cupo: la licencia se mira aunque el servicio ya no esté");
  for (const [de, a, que] of [["export async function responderInsc(", "negocio", "confirmar o proponer otro grupo"], ["export async function inscCliente(", "o.biz", "aceptar otro grupo"]])
    if (!tramo(de, "export async function ").includes(`const cierre = alConfirmar(await puertaInsc(${a}, `)) falla(G, I, 0, `${que}: el servidor mira si el lugar recibe solicitudes de Niños`);
  if (!una(sinComent(RC)).includes('alConfirmar = (x: Cierre | null) => (x && (x.cual === "licencia" || x.cual === "contacto") ? x : null)')) falla(G, RC, 0, "al confirmar o aceptar, la licencia sigue contando");
  const p = una(sinComent(P));
  pide(p, P, "!porque", "la ficha no ofrece el botón si el lugar no recibe");
  pide(p, P, 'porque = cierreInsc({ rubro, kn: h.kind, licencia: h.lic.estado === "valid"', "el porqué de la ficha sale de la misma regla");
  for (const f of codigo) if (/^apps\/web\/.*\.tsx?$/.test(f) && /porQueNoRecibe\s*=|function porQueNoRecibe|noRecibeNinos|cierreInsc\s*=|function (?:cierreInsc|licenciaCuidado|datosPuerta)/.test(sinComent(f)) && ![N, RS, RC].includes(f)) falla(G, f, 0, "la regla de quién recibe en Niños vive en un solo sitio (lib/puerta-insc-comun.ts, lib/puerta-insc.ts y lib/ninos.ts)");

  // (2) Lo neutro.
  pide(i, I, "negocio_delicado(b.id) as delicado", "lo delicado lo dice la única lista, la de la base");
  pide(i, I, 'neutro: kn === "terapia" || kn === "familia" || rubro === "fe" || x.delicado,', "toda solicitud de Iglesias y la de un negocio delicado es neutra");
  pide(i, I, 'para === "yo" && x.rubro !== "fe" ? nota : ""', "la nota de Iglesias o de otra persona no va en la operación");
  pide(i, I, 'await guardarNotaFe(c, op, nota, "otro");', "la nota de «Para otra persona» va cifrada");
  pide(i, I, 'o.det.rubro === "fe" ? tplFe(tpl0, true) : tpl0', "todo aviso de una solicitud de Iglesias sale en su forma neutra");
  pide(i, I, 'const reservada = (o: Op) => !!o.det.neutro || o.det.rubro === "fe";', "la solicitud de Iglesias es reservada, también la de antes");
  pide(i, I, "await avisarNegocio(o.biz, tplNeg(tpl, r), { ...(r ? { num: numero } : {", "el aviso al negocio de una solicitud reservada lleva solo el número");
  pide(i, I, "...(a.fe ? {} : { negocio: a.negocio })", "el cupo que se ofrece en Iglesias no dice el lugar");
  const m2 = readFileSync(M2, "utf8");
  for (const l of m2.split("\n")) if (/^\s*\('(?:insc_fen_|biz_inscn)/.test(l) && /\{(?:cliente|servicio|grupo|negocio|motivo)\}/.test(l)) falla(G, M2, 0, "una plantilla neutra nombra a la persona, el lugar, el servicio o el motivo");
  pide(una(m2), M2, "where starts_with(f.key, 'insc_fe_') and n.key = replace(f.key, 'insc_fe_', 'insc_fen_')", "los insc_fe_* que queden por salir llevan el texto neutro");

  // (3) El borrado.
  const np = una(sinComent(NP)), b = np.slice(np.indexOf("export async function purgarNinos()"), np.indexOf("export const POR_CIFRAR"));
  pide(b, NP, "o.status in ('done', 'cancelled', 'expired', 'declined') and coalesce(o.done_at, o.cancelled_at, o.updated_at) < now() - ${DIAS}", "el plazo corre desde que la inscripción termina");
  pide(b, NP, "((g.status = 'cancelled' and g.updated_at < now() - ${DIAS}) or (b.status = 'closed' and b.status_at < now() - ${DIAS})", "la que nadie cierra termina con su grupo cancelado o su negocio cerrado");
  if (/ends_on|'finished'/.test(b)) falla(G, NP, 0, "la fecha del grupo no es el final de una inscripción: quien puede seguir inscrito conserva sus datos");
  pide(b, NP, "try { n = await cifrarNotasViejas(); } catch (e) { fallo = { e }; } n += await borrarCumplidas(); if (fallo) throw fallo.e;", "el barrido cifra lo que se guardó antes y, si eso falla, borra igual lo cumplido y lo dice");
  pide(b, NP, "(p.reason = 'fe' and o.details->>'k' in ('mes', 'semana'))) and greatest(o.scheduled_at, o.confirmed_at) < now() - ${DIAS})", "la solicitud confirmada de Iglesias también tiene final: su fecha o, por mes o semana, solo la nota desde que se confirmó");
  const cond = /POR_CIFRAR = `([^`]+)`/.exec(np)?.[1];
  if (!cond || !una(readFileSync(M3, "utf8")).includes(`where ${cond};`)) falla(G, M3, 0, "el índice de lo que falta por cifrar usa la misma condición que el barrido (POR_CIFRAR)");

  // (4) El tutor.
  pide(i, I, "{ guardian_v: TUTOR.v, guardian_at: new Date().toISOString() }", "queda la versión del texto que confirmó el tutor y la fecha");
  if (/guardian_ip/.test(i)) falla(G, I, 0, "del consentimiento del tutor no se guarda la dirección de internet");

  // (5) Quién ve qué se pidió.
  pide(una(sinComent(OD)), OD, "or negocio_delicado(${o}.business_id))", "OPERACION_DELICADA usa la única lista, la de la base");
  const a = una(sinComent(A)), D = '${OPERACION_DELICADA("o")}';
  pide(a, A, `or ${D} then null else o.details->'svc'->>'es' end as svc`, "Transacciones no dice el servicio de una operación delicada");
  pide(a, A, `case when not ${D} then o.details->'group'->>'es' end`, "Transacciones no dice el grupo de una inscripción delicada");
  pide(a, A, `case when not ${D} then o.details->'item'->>'es' end`, "Transacciones no dice qué se fue a ver en una visita delicada");
  if (!tramo("export async function inscDetalle(", "export const etiquetaInsc").includes("let nota = soloLectura() ? null : (await db().query")) falla(G, I, 0, "la nota de una inscripción no se abre en la vista del equipo");
  const x = una(sinComent(X));
  pide(x, X, `case when not ${D} then o.customer_note end as nota_del_cliente`, "el archivo del negocio no lleva la nota de una operación delicada");
  pide(x, X, 'if (f.__delicada__ === true && QUE_PIDIO.has(k)) { o[k] = null; continue; }', "el archivo que arma el equipo deja vacío qué se pidió en lo delicado");
  pide(x, X, 'new Set(["details", "customer_note", "customer_answers", "last_text", "context", "body", "facts", "answers", "insurer", "plan", "member_last4"])', "lo que el equipo no lee: qué se pidió, lo que se habló, los hechos de la reseña y el seguro");
  for (const t of ['operations: OPERACION_DELICADA("operations"),', 'chat_threads: "conversacion_reservada(chat_threads.business_id)",', 'chat_messages: "hilo_reservado(chat_messages.thread_id)",', 'reviews: "conversacion_reservada(reviews.business_id)",', 'user_insurances: "true",'])
    pide(x, X, t, "OCULTO_AL_EQUIPO: la operación, la conversación, la reseña y el seguro van marcados");
  pide(x, X, 'Q.map((q) => (q.tabla && Object.hasOwn(OCULTO_AL_EQUIPO, q.tabla) ? { ...q, sql: q.sql.replace(/^select \\*/, `select *, ${OCULTO_AL_EQUIPO[q.tabla]} as "__delicada__"`) } : q))', "paraElEquipo marca toda tabla de OCULTO_AL_EQUIPO");
  const m1 = una(readFileSync(M1, "utf8"));
  pide(m1, M1, "coalesce((select b.category_id = 'NEG-PRO' or negocio_delicado(b.id) from businesses b where b.id = p_negocio), true)", "conversacion_reservada: Profesionales entero y la única lista; sin negocio, reservada");
  pide(m1, M1, "coalesce((select conversacion_reservada(h.business_id) from chat_threads h where h.id = p_hilo), true)", "hilo_reservado: un hilo que no se ve cuenta como reservado");
  pide(x, X, "paraElEquipo(await datosDeCuenta(userId))", "el archivo que arma el equipo se pide como del equipo");
  pide(una(sinComent(AU)), AU, "paraElEquipo(await datosDeCuenta(u.id, c))", "la vista previa del equipo se pide como del equipo");
}
