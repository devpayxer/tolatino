// 31 dic · Guardián nadieLlego (dinero y permisos: CE, nace con su «al revés»). «No ha llegado nadie» tras «Llegué», en Hogar y Auto a domicilio (docs/diseno/plan/nadie-llego.md).
//   (1) Qué visita es, en un solo sitio (ayuda-etapa › LLEGO_SIN_MAS): en «Llegó», a domicilio, sin urgencia, sin estimado y sin nada aprobado.   (2) Desde qué hora se puede, y quién ya no.
//   (3) El servidor lo comprueba con la cita tomada; la pantalla solo lo dice.   (4) Frena mientras está sin decidir; y nadie se queda el depósito con «No había nadie» después.
//   (5) Callar la cancela solo si el banco no está decidiendo, y no abre otro caso en el equipo.   (6) Una sola devolución, con la llave de la cita; la de un plan se repone en la misma transacción y su mes
//   cuenta con las mismas razones.   (7) Una Ayuda que ya había pasa a ser esta sin perder lo de antes.   (8) «Ya llegaron» lo retira solo quien reservó y solo si sigue viva.
//   (10) El negocio contesta la solicitud que tenía en pantalla: si cambió (pasó a ser esta o dejó de serlo), no se escribe nada.
//   (9) Dicho y sin retirar, el «Entregado» del negocio no la cierra al momento: va por el cierre con aviso previo.
// Al revés: pruebas/alreves/alrevesNadieLlego.cjs. De verdad: pruebas/e2e/nadie-llego.cjs.
export const NOMBRE = "nadieLlego";
const L = "apps/web/lib/", T = `${L}ayuda-etapa.ts`, A = `${L}ayuda-cita.ts`, NA = `${L}citas-no-atendida.ts`, S = `${L}citas-salidas.ts`, SI = `${L}cita-silencio.ts`, AY = `${L}ayuda.ts`, RZ = `${L}cita-razones.ts`, C = "apps/web/app/admin/acciones-colas.ts", F = `${L}citas-flujo.ts`, AP = "apps/web/app/panel/acciones-citas.ts", PC = "apps/web/app/panel/Citas.tsx", X = `${L}datos/exportar.ts`, GR = `${L}garantia-reclamo.ts`, R = "apps/web/app/(app)/cita/[num]/ayuda/acciones.ts";
export function nadieLlego({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [T, A, NA, S, SI, AY, RZ, C, F, R, X, GR, AP, PC]) if (!existsSync(f)) return falla(NOMBRE, f, 0, "falta una pieza de «No ha llegado nadie»");
  const mal = (f, m) => falla(NOMBRE, f, 0, m), u = (x) => x.replace(/\s+/g, " "), t = Object.fromEntries([T, A, NA, S, SI, AY, RZ, C, F, R, X, GR, AP, PC].map((f) => [f, u(sinComent(f))]));
  const crudo = Object.fromEntries([A, NA, T, C, R].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = crudo[f].search(new RegExp(`(?:export )?async function ${n}\\(`)); return i < 0 ? "" : u(crudo[f].slice(i, crudo[f].indexOf("\n}", i))); };
  const orden = (x, ...p) => { let i = -1; for (const y of p) { i = x.indexOf(y, i + 1); if (i < 0) return false; } return true; }, de = (n) => new RegExp(`const ${n} = \`([^\`]*)\`;`).exec(t[T])?.[1] ?? "";
  // (1)
  const m = de("LLEGO_SIN_MAS");
  if (!["o.kind = 'appointment'", "o.status = 'confirmed'", "o.status_detail = 'in'", "(o.details->>'rubro' = 'hogar' or (o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true'))", "not o.details ? 'emer'",
    "not exists (select 1 from estimates en where en.operation_id = o.id)", "not exists (select 1 from estimate_lines el where el.operation_id = o.id and el.decision = 'ok')"].every((x) => m.includes(x)) || (m.match(/ or /g) ?? []).length !== 1) mal(T, "LLEGO_SIN_MAS: solo una visita a domicilio en «Llegó», sin urgencia, sin estimado y sin nada aprobado");
  // (2)
  const p = de("PUEDE_NADIE_LLEGO");
  if (!["${LLEGO_SIN_MAS} and ", "${SIN_DECIR} and ", "${SIN_EQUIPO} and ", "${NADIE_DESDE} <= now()", "${NADIE_DESDE} > now() - interval '7 days'", "and not o.details ? 'espero'"].every((x) => p.includes(x)) || / or /.test(p)) mal(T, "PUEDE_NADIE_LLEGO: con su espera, hasta 7 días, y no si ya se dijo otra cosa o la tiene el equipo");
  if (!/^\(greatest\(o\.scheduled_at, coalesce\(\(select max\(ea\.at\)[^`]*ea\.kind = 'arrived'\), o\.updated_at\)\) \+ make_interval\(mins => \$\{cfgSql\("nadie_llego_min"\)\}\)\)$/.test(de("NADIE_DESDE"))) mal(T, "NADIE_DESDE: la espera cuenta desde lo último entre «Llegué» y la hora de la visita, con los minutos de Configuración");
  // (3)
  const pe = fn(A, "pedirAyudaCita");
  if (!orden(pe, "select o.id::text, ${PUEDE_NADIE_LLEGO} as nadie", "o.user_id = $2", "for update of o", 'if (reason === "noatendio" && o.status !== "noatendio" && !o.nadie && o.casa) {', "insert into help_requests")) mal(A, "pedirAyudaCita: el servidor mira si ya se puede decir, con la cita de esa persona tomada, antes de guardar");
  // (4)
  const fr = fn(T, "frenoPorReclamo");
  if (!fr.includes("${A_DOMICILIO} and not ${LLEGO_SIN_MAS}) as avanzo") || !fr.includes("st = f?.avanzo ? undefined : f?.status;") || !fr.includes("if (st && f!.casa) return")) mal(T, "frenoPorReclamo: en «Llegó» frena; solo deja seguir a una visita que ya avanzó");
  if (!t[S].includes("(o.details ? 'espero' or exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')) as esperaba`") || !orden(t[S], "export function llegadaPuede(", "if (o.ayuda_viva) return", "if (o.esperaba) return", "if (o.prometio == null && o.fin >= o.nl_min) return")) mal(S, "después de «No ha llegado nadie», el negocio se quedaría el depósito con «No había nadie»");
  if (!t[T].includes("case when ${RECLAMO_EN_CASA} then 'sin' when ${CITA_A_MEDIAS} then 'media'") || !de("RECLAMO_EN_CASA").includes("hn.status <> 'resolved'")) mal(T, "con el reclamo vivo la visita no está en marcha: aceptar cancela, no rebaja");
  // (5)
  const b = fn(NA, "barrerNoAtendidas");
  if (!orden(b, "${NADIE_ATENDIO} and not cita_en_disputa(o.id)", "pg_advisory_xact_lock(hashtext('cita:' || $1))", "for update`, [x.op]", "status = 'open' and not cita_en_disputa(operation_id) for update", "cancelarNoAtendida(", "if (!hecha) return null;")) mal(NA, "barrerNoAtendidas: con la cita tomada, solo la que sigue sin contestar, y nunca con el banco decidiendo");
  if (!t[AY].includes("and not (reason = 'noatendio' and exists (select 1 from operations o where o.id = help_requests.operation_id and ${NADIE_ATENDIO}))")) mal(AY, "la que se cancela sola por callar pasaría además al equipo");
  if (!/NADIE_POR_DECIDIR = `\(\$\{LLEGO_SIN_MAS\} and exists \([^`]*hn\.reason = 'noatendio' and hn\.status in \('open', 'escalated'\)\)\)`/.test(t[SI]) || !t[SI].includes("and not ${NADIE_POR_DECIDIR}")) mal(SI, "con el reclamo sin decidir se abre otro caso en el equipo, o la contestada se queda sin salida");
  // (6)
  const ca = fn(NA, "cancelarNoAtendida");
  if (!orden(ca, "'nadie_vino'", "return null;", ".deberDevolucion(c, {", "return { rep: casa && plan ? await (await import(\"./planes\")).reponerVisita(c, opId, \"nollego\") : null, casa };")) mal(NA, "la visita de un plan se repone en la misma transacción que la cancela");
  if (!/nadie_vino: \{ vuelve: true, llave: "cx-", repone: true, garantia: true, cuenta: "negocio", sinAyuda: true \}/.test(t[RZ])) mal(RZ, "nadie_vino: vuelve todo, con la llave de la cita, se repone y cuenta como falta del negocio");
  const repone = /REPONEN_SQL = "(\([^"]*\))"/.exec(sinComent(RZ))?.[1] ?? "?", ult = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /plan_meses_calcular/.test(readFileSync(x, "utf8")) && /o\.cancel_reason in \(/.test(readFileSync(x, "utf8"))).sort().at(-1);
  if (!ult || !readFileSync(ult, "utf8").includes(`o.cancel_reason in ${repone}`)) mal(ult ?? RZ, "plan_meses_calcular cuenta el mes con otras razones que REPONEN_SQL");
  // (7)
  const pn = fn(A, "pasarANadie");
  if (!["first_version = ${ANTES_JSON} || jsonb_build_object('por',", "status = case when h.status = 'escalated' then 'escalated' else 'open' end", "h.user_id = $2", "h.reason <> 'noatendio' and h.widened_at is null and ${PUEDE_NADIE_LLEGO}"].every((x) => pn.includes(x)) || /agreed_/.test(pn)) mal(A, "pasarANadie: solo quien reservó y si ya se puede; guarda lo de antes y lo que tenía el equipo sigue con el equipo");
  // (8)
  const y = fn(NA, "yaLlegaron");
  if (!orden(y, "pg_advisory_xact_lock(hashtext('cita:' || $1))", "o.user_id = $2 and ${LLEGO_SIN_MAS} for update of o", "return false;", "volverALaDeAntes(c, opId", "cerrarNoAtendida(c, opId", "jsonb_build_object('espero', now())")) mal(NA, "yaLlegaron: solo quien reservó, con la cita tomada y si nadie la canceló antes; vuelve la Ayuda de antes y queda dicho que esperaba");
  const va = fn(NA, "volverALaDeAntes");
  if (!["status = x->>'status'", "first_version = null", 'h.hoy === "escalated" && h.antes !== "escalated"', "first_version ? 'por' for update"].every((x) => va.includes(x))) mal(NA, "volverALaDeAntes: la Ayuda que ya tenía el equipo sigue en su cola");
  if (!t[A].includes("(h.first_version - 'por') || jsonb_build_object('fotos'")) mal(A, "ANTES_SQL: quién contestó o resolvió no sale a la pantalla");
  if (!t[X].includes('tabla === "help_requests" && k === "first_version" ? sinQuien(v)') || !/const sinQuien = [^;]*filter\(\(\[k\]\) => k !== "por"\)[^;]*k === "previa" \? sinQuien\(v\) : v/.test(t[X])) mal(X, "el archivo de la persona no trae quién contestó o resolvió");
  for (const f of [A, GR]) if (!t[f].includes("'previa', h.first_version - 'por')")) mal(f, "lo guardado de antes se copia sin quién contestó");
  if (!/\[[^\]]*"llegaron"[^\]]*\]\.includes\(accion\)/.test(fn(R, "ayudaCitaResponder"))) mal(R, "ayudaCitaResponder: «Ya llegaron» no llega al servidor");
  // (10) Lo que se contesta es lo que se veía.
  const ra = fn(A, "responderAyudaCita");
  if (!orden(ra, 'h.status !== "open"', 'if (x?.visto != null ? String(x.visto) !== h.visto : h.reason === "noatendio") return { ok: false, msg: AYUDA_CAMBIO };', "update help_requests set status = 'answered'", "= $8 and ${VISTO_AYUDA_SQL(\"help_requests\")} = $9`") || !ra.includes('${VISTO_AYUDA_SQL("h")} as visto')) mal(A, "responderAyudaCita: el negocio contesta la solicitud que estaba viendo, no otra");
  if (!t[AP].includes("visto: visto == null ? null : String(visto) }")) mal(AP, "citaAyudaResponder deja caer lo que se vio");
  const cr = t[PC].match(/await citaAyudaResponder\([^;]*;/g) ?? [];
  if (!cr.length || !cr.every((x) => x.endsWith(", uuid(), a.visto);")) || !t[PC].includes('dec = c.ui.acV === a.visto ?') || !t[PC].includes("c.setUi({ acD: k, acV: a.visto })")) mal(PC, "la respuesta no manda lo que se vio, o guarda lo escogido para otra solicitud");
  // (9)
  if (!t[S].includes("NADIE_FRENA = `(exists (select 1 from help_requests hn where hn.operation_id = o.id and hn.reason = 'noatendio' and hn.status <> 'resolved') and ${DOM_SQL} and (${AYUDA_FRENA} or o.scheduled_at >= now() - ${ESPERA_H}))`")) mal(S, "NADIE_FRENA: dicho y sin retirar, frena hasta que se cumpla el aviso de cierre, también en revisión");
  if (!/if \(paso === "entregado"\) \{ if \(d === "ready" && \(await c\.query\(`select 1 from operations o where o\.id = \$1::bigint and \$\{NADIE_FRENA\}`, \[o\.id\]\)\)\.rowCount\) return no\(/.test(t[F])) mal(F, "«Entregado» cerraría al momento una visita en la que se dijo «No ha llegado nadie»");
  // El equipo sin dinero de por medio: la etapa con candado y nada pagado.
  if (!orden(fn(C, "decidirSop"), 'if (destino === "cancelar") {', 'etapaConCandado(c, q.biz, q.op)) !== "sin" || q.reason !== "noatendio"', "from payments where operation_id = $1::bigint", "if (dep.paga) return", 'if (dep.mueve && !s.puede("tx", "aprobar")) return', "cancelarNoAtendida(", "await auditar(c,")) mal(C, "«Cancelar la visita» del equipo: con la cita tomada, solo si no hay dinero pagado (lo retenido o en disputa, con permiso), y queda en la auditoría");
}
