// 24 dic · Guardián estimadoSinRespuesta (dinero: CE, nace con su «al revés»). El estimado y «Algo más» que el cliente no contesta (lib/estimado-silencio.ts).
//   (1) El silencio cuenta solo si el recordatorio con la hora límite quedó en los avisos del cliente, de día y con nada por resolver, y se vuelve a mirar todo con el candado del negocio y la cita bloqueada.
//   (2) Nunca retiene ni cobra: quien no contestó no aprobó nada.   (3) Del estimado, todo lo no contestado es «no»; de «Algo más», solo esa línea.   (4) Contestar, mandar otra versión y retirarlo borran el plazo.
//   (8) Si el negocio pidió parar, el equipo la conserva entre «Algo más» y el trabajo, y no se aprueba, se pregunta ni se retira nada; terminarlo la suelta.   (9) Qué frena se vuelve a mirar en su propia consulta, con la cita ya bloqueada.
//   (5) La respuesta del cliente dice qué versión (o qué línea) vio y cuánto se retiene (S-100): si cambió, no se retiene nada.   (6) Los plazos salen de Configuración.   (7) Con trabajo aprobado, nadie cancela solo.
// Al revés: pruebas/alreves/alrevesEstimadoSinRespuesta.cjs. De verdad: pruebas/e2e/estimado-sin-respuesta.cjs.
export const NOMBRE = "estimadoSinRespuesta";
const L = "apps/web/lib/", X = `${L}estimado-silencio.ts`, E = `${L}estimados.ts`, B = `${L}barrido.ts`, S = `${L}citas-salidas.ts`, F = `${L}citas-flujo.ts`, C = `${L}cita-silencio.ts`, A = "apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx";
export function estimadoSinRespuesta({ existsSync, falla, sinComent }) {
  for (const f of [X, E, B, S, F, C, A]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza del plazo del estimado");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (f) => sinComent(f).replace(/\s+/g, " "), x = u(X), e = u(E), entre = (t, a, b) => { const i = t.indexOf(a), j = i < 0 ? -1 : t.indexOf(b, i); return i < 0 || j < 0 ? "" : t.slice(i, j); };
  const orden = (t, ...p) => { let i = -1; for (const y of p) { i = t.indexOf(y, i + 1); if (i < 0) return false; } return true; };
  const no = entre(x, "async function tomarComoNo(", "export async function retirarLoMandado("), tres = entre(x, "const tres =", "B.fin();");
  // (1)
  if (!x.includes("exists (select 1 from notif_once n where n.key = ${MARCA2} || ':' || o.user_id)") || !tres.includes("${LE_QUEDO}") || !no.includes("${LE_QUEDO}")) mal(X, "sin la marca del recordatorio con la hora límite, el plazo no vence");
  if (!/set details = jsonb_set\(o\.details, '\{ee,p2\}', to_jsonb\(now\(\)\)\)[^`]*exists \(select 1 from notif_once n where n\.key = \$3\)/.test(x)) mal(X, "el segundo recordatorio cuenta solo si quedó escrito");
  if (!tres.includes("${DE_DIA}") || !tres.includes("not ${FRENA}") || !no.includes("not ${FRENA}")) mal(X, "no vence de noche, ni con una Ayuda, una disputa o el equipo en medio");
  if (!/const FRENA = `\(\$\{LA_TIENE_EL_EQUIPO\} or exists \(select 1 from help_requests h where h\.operation_id = o\.id and h\.status <> 'resolved'\) or exists \(select 1 from disputes d where d\.operation_id = o\.id and d\.status in \('needs_response', 'under_review'\)\)\)`/.test(x)) mal(X, "qué deja el plazo en pausa");
  if (!orden(no, "pg_advisory_xact_lock(hashtext('cita:' || $1))", "::timestamptz <= now()", "for update of o`", "update estimate")) mal(X, "se vuelve a mirar con el candado puesto antes de escribir");
  // (2)
  if (/retenerFalta|cobrar(?:Operacion|Liquidacion)|pasarela|devolver/.test(sinComent(X))) mal(X, "el silencio no retiene, no cobra y no devuelve");
  // (3)
  if (!no.includes("set decision = 'no', decided_at = now() where estimate_id = $1::bigint and decision is null") || !no.includes("where id = $1::bigint and is_extra and decision is null") || no.includes("decision = 'ok'")) mal(X, "el silencio es «no» a lo que esperaba, y a nada más");
  if (!no.includes("visit_min = $2 where id = $1::bigint and status = 'sent'`, [id, !siNoCita(o)]")) mal(X, "paga lo mismo que con «No hacer arreglos»");
  // (4)
  if ((e.match(/details = details - 'ee'/g) ?? []).length < 4 || (x.match(/details = details - 'ee'/g) ?? []).length < 3) mal(E, "contestar, mandar otra versión y retirarlo borran el plazo");
  // (5) En la pantalla: cada contestación, dos veces (la nueva, con cliente.limpio, y la de siempre).
  if (!e.includes("if (vio.v == null ? !sel.length && e.v > 1 : vio.v !== e.v) return VERSION_NUEVA;") || !e.includes("if (vio.linea != null && vio.linea !== l.id) return OTRO_NUMERO;") || !e.includes('if (vio.retiene != null && vio.retiene !== falta) { await c.query("rollback"); return OTRO_NUMERO; }') || !e.includes("if (si && vio.retiene != null && vio.retiene !== falta) return OTRO_NUMERO;") || (u(A).match(/est\.minimo, \{ v: est\.v, \.\.\.\(conTarjeta \? \{ retiene: /g) ?? []).length !== 4 || u(A).split("true, pm, { linea: xt.id, ...(conTarjeta ? { retiene: mas.retiene } : {}), ...vioT(mas.tope) })").length !== 3 || u(A).split("false, null, { linea: xt.id })").length !== 3) mal(E, "el cliente contesta la versión que vio");
  // (6)
  for (const k of ["est_aviso1_h", "est_aviso2_h", "est_silencio_h"]) if (!x.includes(`cfgSql("${k}")`)) mal(X, `${k} sale de Configuración`);
  if (!u(B).includes('(await import("./estimado-silencio")).barrerEstimadosSinRespuesta(citas.AVISOS)')) mal(B, "el barrido llama al plazo del estimado");
  // (7)
  if (!u(S).includes('(!o.detail || o.detail === "road" || (!o.aprobado && (o.detail === "est" || (aDom(o.det) && o.detail === "in"))))')) mal(S, "con algo aprobado, el negocio no cancela solo");
  // (8)
  const s = u(S), fl = u(F), dx = entre(e, "export async function decidirExtra(", "export async function ajustarFinal("), px = entre(e, "export async function pedirExtra(", "export async function decidirExtra("), rx = entre(x, "export async function retirarLoMandado(", "export async function pedirPararAlEquipo(");
  if (!s.includes("or (o.details #>> '{sm,pide}' is not null and o.status_detail in ('work', 'xtra') and o.details #>> '{sm,ep}' in ('work', 'xtra'))")) mal(S, "pidió parar: la conserva el equipo aunque cambie entre «Algo más» y el trabajo");
  if (!orden(dx, "if (si && pidioParar(o)) return EN_REVISION;", "update estimate_lines", "retenerFalta(")) mal(E, "pidió parar: el «sí» del cliente no retiene");
  if (!orden(px, "if (pidioParar(o)) return EN_REVISION;", "insertarLineas(")) mal(E, "pidió parar: no se pregunta por algo más");
  if (!orden(rx, "if (pidioParar(o)) return EN_REVISION;", "update estimate")) mal(X, "pidió parar: no se retira lo mandado");
  if (!orden(fl, 'const parado = paso === "listo" && ["work", "xtra"].includes(d) && !!(o.det?.sm as { pide?: string } | undefined)?.pide; if (parado) d = "work";', "#- '{sm,pide}'", 'await pasa("ready", "ready")')) mal(F, "terminarlo suelta la petición de parar");
  if (!u(C).includes("`cita_equipo_pide:${x.id}:${x.eq}`")) mal(C, "el aviso de parar lleva la llave de esa vez");
  if (!u(A).includes("{c.parar ? <div")) mal(A, "pidió parar: el cliente no tiene botones que tocar");
  const AL = "apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx"; // la misma hoja con cliente.limpio
  if (!u(AL).includes('{c.parar ? <p className="ci-nota">{E2("Por ahora no tienes que contestar')) mal(AL, "pidió parar: el cliente no tiene botones que tocar en la pantalla nueva");
  // «No hacer arreglos» manda lo que se retiene por no hacer nada (baseHold), en las dos pantallas.
  if (u(A).split("estimadoDecidir(c.numero, [], pm, est.minimo, { v: est.v, ...(conTarjeta ? { retiene: baseHold } : {}), ...vioT(baseT) })").length !== 3) mal(A, "«No hacer arreglos» manda otro monto que el que se vio");
  // (9)
  if (!orden(no, "for update of o`", "select ${FRENA} as v from operations o where o.id = $1::bigint", "?.v !== false) return null;", "update estimate")) mal(X, "qué frena se vuelve a mirar con la cita ya bloqueada");
}
