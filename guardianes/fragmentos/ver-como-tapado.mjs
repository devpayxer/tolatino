// 23 dic (S-73) · Guardián verComoTapado (datos personales). Lo que el equipo ve de una persona y de una conversación:
//   (1) «Ver como» enseña cuántos hay, con quién y la fecha: solo las columnas de apps/web/lib/ver-como.json (lo que SÍ sale), que nunca son lo que alguien
//       escribió, un contacto, una dirección o un motivo; una parte sin entrada sale tapada;
//   (2) lib/ver-como.ts falla cerrada (sin entrada, de otra tabla o sin el permiso de la matriz: solo la cuenta) y pide a la base solo esas columnas;
//   (3) la acción verComo pasa por ahí con el permiso de quien mira, y la app no usa la vista previa del archivo de la persona;
//   (4) el texto de una conversación se lee con un caso abierto de ESA conversación y su rastro queda ANTES en la auditoría (Colas, Apelaciones, Soporte, El Compa).
//   (5) las citas y los seguros no dicen nada de salud («$no», y ninguna operación enseña su negocio);
//   (6) el registro de Notificaciones no lee el texto; ninguna lista del equipo cae en el teléfono entero (lib/nombre-equipo.ts);
//       ninguna lista selecciona el teléfono crudo ni busca por un pedazo; ninguna fila de Soporte trae texto; un caso resuelto se vuelve a leer con motivo;
//   (7) una ayuda deja su rastro al abrirse, y resuelta enseña el resumen hasta que se reabre con motivo.
// Al revés: pruebas/alreves/alrevesVerComo.cjs. De punta a punta: pruebas/e2e/ver-como-tapado.cjs. El panel del negocio: panelEquipoSoloLectura.
const G = "verComoTapado";
export const NOMBRE = G;
const W = "apps/web/", V = `${W}lib/ver-como.ts`, J = `${W}lib/ver-como.json`, A = `${W}app/admin/acciones-usuarios.ts`, MAPA = "packages/db/mapa-de-datos.json";
const u = (t) => t.replace(/\s+/g, " ");
const TEXTO = /^(?!.*_key$)(?:(?:.*_)?(?:body|text|title|titles|summary|label|note|notes|reason|motive|what|where|query|filters|form|answers|details|vars|context|reply|bio|description|instructions|message|content|looking|wants|items|subject|credit|url)(?:_|$)|(?:customer_|address|street|apt|zip|place|phone|email|contact|ip$|user_agent|name$|first_name|last_name|nick|holder_name|display_name|plate|vin$|member_last4|for_whom|insurer|result_|id_|age_|sober))/;

export function verComoTapado({ existsSync, readFileSync, falla, sinComent, archivos }) {
  for (const f of [V, J, A, MAPA]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de «Ver como»");
  // (1) la lista
  const lista = JSON.parse(readFileSync(J, "utf8")), mapa = JSON.parse(readFileSync(MAPA, "utf8")), tablaDe = new Map([["sanciones", "sanctions"]]);
  for (const [t, x] of Object.entries(mapa.tablas)) for (const r of x.reglas ?? []) if (r.exporta) tablaDe.set(r.exporta, t);
  const v = u(sinComent(V)), con = [...(/const CON: Record<string, string> = \{(.*?)\};/.exec(v)?.[1] ?? "").matchAll(/(\w+): `/g)].map((m) => m[1]);
  for (const [k, e] of Object.entries(lista)) {
    if (k.startsWith("$")) continue;
    if (tablaDe.get(k) !== e.tabla) falla(G, J, 0, `«${k}» no es de la tabla ${e.tabla} en el mapa de datos`);
    if (e.pide && !/^[a-z]+:(ver|editar)(\|[a-z]+:(ver|editar))*$/.test(e.pide)) falla(G, J, 0, `«${k}»: «pide» es un permiso de la matriz (sección:ver)`);
    if (e.con && !con.includes(e.con)) falla(G, J, 0, `«${k}»: «con» no es de los nombres fijos de lib/ver-como.ts`);
    for (const c of e.ve ?? []) {
      if (TEXTO.test(c)) falla(G, J, 0, `«${k}.${c}» es lo que alguien escribió, un contacto o un motivo: en «Ver como» no sale`);
      if (e.tabla !== "sanctions" && !mapa.archivo[e.tabla]?.sale?.includes(c)) falla(G, J, 0, `«${k}.${c}» no está en lo que sale de ${e.tabla} (mapa de datos)`);
    }
  }
  if (!lista.$no?.includes("seguros") || lista.seguros) falla(G, J, 0, "«Mis seguros» no sale en «Ver como», ni la cuenta");
  for (const [k, e] of Object.entries(lista)) if (["operations", "service_requests", "waitlist_entries", "help_requests", "chat_threads"].includes(e?.tabla) && (e.ve ?? []).some((c) => /business|category|item|subtype/.test(c))) falla(G, J, 0, `«${k}» no dice con qué negocio ni qué servicio (puede ser de salud)`);
  if (!v.includes("if (NO_SALEN.has(sinCarpeta(q.nombre))) continue;")) falla(G, V, 0, "lo que no sale (los seguros) no lleva ni la cuenta");
  if ((v.match(/case when not coalesce\(t\."__delicada__", true\) then b\.name end/g) ?? []).length !== 2 || /NEG-SALUD|negocio_delicado|conversacion_reservada/.test(v)) falla(G, V, 0, "el nombre de un negocio delicado no sale en «con quién», y lo delicado lo dice solo la marca de paraElEquipo");
  const que = (/const QUE_PIDIO = new Set\(\[([^\]]*)\]\)/.exec(sinComent(`${W}lib/datos/exportar.ts`))?.[1] ?? "").match(/\w+/g) ?? [];
  if (!que.length) falla(G, `${W}lib/datos/exportar.ts`, 0, "falta QUE_PIDIO (lo que el equipo no lee)");
  for (const [k, e] of Object.entries(lista)) for (const c of e?.ve ?? []) if (que.includes(c)) falla(G, J, 0, `«${k}.${c}» está en lo que el equipo no lee (QUE_PIDIO)`);
  // (2) la puerta
  if (!v.includes('if (!e || e.tabla !== (q.tabla ?? "sanctions") || !e.ve.length || !e.ve.every((x) => COL.test(x) && !q.fuera.has(x))) { out.push({ k: q.nombre, n, filas: [], tapada: "privado" }); continue; }')) falla(G, V, 0, "una parte sin entrada, de otra tabla o con una columna que no va sale tapada (solo cuántos hay)");
  if (!v.includes('if (!(e.pide ?? "usr:ver").split("|").some((x) => { const [seccion, accion] = x.split(":") as [string, Accion]; return s.puede(seccion, accion); })) { out.push({ k: q.nombre, n, filas: [], tapada: "rol" }); continue; }')) falla(G, V, 0, "sin el permiso de la matriz que pide esa parte, solo cuántos hay");
  if (!v.includes('const cols = [...(con ? [`${con} as con`] : []), ...e.ve.map((x) => (vaciaAlEquipo(q.tabla, x) ? `case when not coalesce(t."__delicada__", true) then t."${x}" end as "${x}"` : `t."${x}"`))].join(", ");') || !v.includes("`select ${cols} from (${q.sql}) t limit ${Math.trunc(filas)}`") || /select (?:t\.)?\*/.test(v) || (v.match(/\bc\.query</g) ?? []).length !== 2) falla(G, V, 0, "a la base se le piden solo las columnas de la lista, una por una");
  if (/\b(body|last_text|text)\b/.test(/const CON: .*?\};/.exec(v)?.[0] ?? "")) falla(G, V, 0, "«con quién» es solo un nombre");
  // (3) la acción
  const a = u(sinComent(A)), i = a.indexOf("export async function verComo("), b = i < 0 ? "" : a.slice(i, a.indexOf("export async function", i + 10));
  if (!b.includes('{ vistaPrevia } = await import("@/lib/ver-como")') || !b.includes("partes = await vistaPrevia(paraElEquipo(await datosDeCuenta(u.id, c)), c, s);") || b.indexOf("await auditar(") < 0 || b.indexOf("await auditar(") > b.indexOf("vistaPrevia(paraElEquipo(")) falla(G, A, 0, "verComo sale de lib/ver-como.ts por paraElEquipo, con el permiso de quien mira, y la auditoría va antes");
  for (const f of archivos.filter((x) => /^apps\/web\/.*\.tsx?$/.test(x) && x !== V && x !== `${W}lib/datos/exportar.ts` && existsSync(x))) {
    const t = u(sinComent(f));
    if (/\{[^{}]*\bvistaPrevia\b[^{}]*\} (?:= await import\(|from )"[^"]*datos\/exportar"/.test(t)) falla(G, f, 0, "la app no usa la vista previa del archivo de la persona: el equipo mira por lib/ver-como.ts");
    if (/^apps\/web\/(app\/admin|lib\/admin)/.test(f) && ![`${W}lib/admin-colas.ts`, `${W}app/admin/acciones-colas.ts`].includes(f) && /\b(?:from|join) chat_messages\b/.test(t)) falla(G, f, 0, "el equipo lee los mensajes solo desde su caso (lib/admin-colas.ts)");
  }
  // (4) los caminos con caso
  const orden = (f, t, piezas, msg) => { let k = -1; for (const p of piezas) { const j = t.indexOf(p, k + 1); if (j < 0) return falla(G, f, 0, msg); k = j; } };
  const C = `${W}lib/admin-colas.ts`, D = `${W}lib/admin-dm.ts`, S = `${W}lib/soporte-equipo.ts`, K = `${W}lib/compa/admin-compa.ts`, R = `${W}lib/rastro-lectura.ts`;
  for (const f of [C, D, S, K, R]) if (!existsSync(f)) return falla(G, f, 0, "falta un camino de lectura con caso");
  const d = u(sinComent(D)), corte = (t, fn) => { const x = t.indexOf(`export async function ${fn}(`); return x < 0 ? "" : t.slice(x, t.indexOf("export ", x + 10) < 0 ? undefined : t.indexOf("export ", x + 10)); };
  orden(C, u(sinComent(C)), ['const conReporte = q.status === "open" && !!t && !!(await db().query(`select 1 from content_reports cr where cr.target_kind = \'chat\' and cr.target_id = $1 and cr.status = \'open\' limit 1`, [q.subject_id])).rowCount;', 'if (conReporte) await (await import("./rastro-lectura")).rastroLectura(s.id, { kind: "chat_thread"', "const msjs = conReporte ? (await"], "la conversación reportada se lee con el caso y un reporte abiertos, y su rastro queda antes");
  orden(D, corte(d, "dmReportado"), ['.rastroLectura(staff, { kind: "dm_thread"', "m.body as t"], "la conversación entre vecinos reportada deja su rastro antes de leer");
  orden(D, corte(d, "dmApelado"), ["if (!a) return null;", '.rastroLectura(staff, { kind: "dm_message"', "m.body as t"], "el mensaje apelado deja su rastro antes de leer");
  orden(S, corte(u(sinComent(S)), "casoEquipo"), ["if (!c) return null;", '.rastroLectura(s.id, { kind: "support_thread"', "from support_messages m"], "abrir un caso de Soporte deja su rastro antes de leer");
  const k = u(sinComent(K));
  if (!/from compa_messages m join compa_conversations c on c\.id = m\.conversation_id where m\.conversation_id = \$1::bigint and \$\{CASO_COMPA\("c"\)\} order by/.test(k) || (k.match(/\btext (?:end )?as t\b/g) ?? []).length !== 1) falla(G, K, 0, "el hilo de El Compa se lee solo con un caso abierto de esa conversación");
  if (!k.includes("k.status in ('new', 'in_progress', 'waiting', 'reopened')") || !k.includes("h.id = ${c}.help_request_id and h.status = 'escalated'") || !k.includes("r.target_id = ${c}.chat_thread_id::text and r.status = 'open'")) falla(G, K, 0, "el caso de El Compa cuenta solo si está abierto");
  const r = u(sinComent(R));
  if (!r.includes('if (!ya) await auditar(c, { actor: staffId, action: "mensajes.leer", targetKind: x.kind, targetId: x.id, city: x.city, after: { por: x.por } });') || /catch/.test(r)) falla(G, R, 0, "leer una conversación queda en la auditoría (y si no se puede anotar, no se lee)");
  // (6) el registro y el nombre
  const N = `${W}lib/admin-notif.ts`, NM = `${W}lib/nombre-equipo.ts`, n = existsSync(N) ? u(sinComent(N)) : "";
  const lee = [...n.matchAll(/`select ((?:(?!`)[\s\S])*?) from (?:notifications|email_outbox)\b/g)].map((m) => m[1]).join(" ; ");
  if (!lee || /\b(?:n|e)\.(?:title|body|subject|html|data|vars)\b|\b(?:html|subject)\b/.test(lee)) falla(G, N, 0, "el registro de Notificaciones no lee el texto de los avisos ni de los correos: solo el tipo, la hora y si salió");
  if (!existsSync(NM) || !readFileSync(NM, "utf8").includes("'•••• ' || right(${u}.phone, 2))")) falla(G, NM, 0, "sin nombre, el teléfono sale tapado (los últimos 2)");
  for (const f of archivos.filter((x) => /^apps\/web\/(app\/admin|lib\/admin)[^]*\.tsx?$/.test(x) && existsSync(x)))
    if (/first_name[^`]{0,120}''\)\), ''\), (?:\w+\.)?phone\)/.test(u(sinComent(f)))) falla(G, f, 0, "«nombre o teléfono» en una lista del equipo va por nombreOTel (lib/nombre-equipo.ts), con el teléfono tapado");
  // Ninguna lista del equipo selecciona el teléfono crudo de una persona (telTapado), ni lo busca por un pedazo (telCompleto). La ficha de UNA persona o de un caso sí lo tiene.
  const LISTAS = { [`${W}lib/admin-usuarios.ts`]: ["listaUsuarios", 1, 1], [`${W}lib/admin-buscar.ts`]: ["buscarTodo", 1, 1], [`${W}lib/admin-tx.ts`]: [null, 0, 1], [`${W}lib/admin-negocios.ts`]: [null, 1, 0], [`${W}app/admin/sistema/page.tsx`]: [null, 1, 0] };
  for (const [f, [, tapa, busca]] of Object.entries(LISTAS)) {
    const t = u(sinComent(f));
    if (tapa && !/\$\{telTapado\("[um]"\)\} as phone/.test(t)) falla(G, f, 0, "la lista del equipo pide el teléfono tapado (telTapado)");
    if (busca && !/\btelCompleto\((?:f\.)?q\)/.test(t)) falla(G, f, 0, "buscar por teléfono pide el número completo (telCompleto)");
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(app\/admin|lib\/admin)[^]*\.tsx?$/.test(x) && existsSync(x))) {
    const t = u(sinComent(f));
    if (/\bu\.phone (?:i?like|~)/.test(t)) falla(G, f, 0, "a una persona no se la busca por un pedazo de su teléfono");
    for (const m of t.matchAll(/`select (?:(?!`)[^])*`/g)) if (/[\s,]u\.phone\b(?!_)(?: as \w+)?\s*,/.test(m[0]) && !/ where [^`]*(?:\b(?:u|q|sc|cl|b|x)\.id = \$\d|= \$1)/.test(m[0])) falla(G, f, 0, "ninguna lista del equipo selecciona el teléfono crudo (telTapado)");
  }
  if (!/select distinct u\.id, \$\{NOMBRE\} as nombre, \$\{telTapado\("u"\)\} as phone/.test(u(sinComent(`${W}lib/admin-usuarios.ts`)))) falla(G, `${W}lib/admin-usuarios.ts`, 0, "las cuentas del mismo dispositivo salen con el teléfono tapado");
  // El texto de Soporte: ninguna lista lo trae; resuelto, el resumen y el hilo con motivo; la auditoría no enseña lo que escribió alguien de fuera del equipo.
  const so = u(sinComent(S));
  for (const [f, t] of [[S, corte(so, "listaSoporte") + corte(so, "casosDe")], [C, corte(u(sinComent(C)), "listaColas") || u(sinComent(C))]]) if (/support_messages/.test(t)) falla(G, f, 0, "la fila de Soporte dice tema y número, nunca lo que escribió la persona");
  // 24 dic · La tercera lista de casos (Sistema › Apps › Reportes) y lo que acompaña al hilo de un caso resuelto: el registro de la app y la alergia del pedido.
  const R4 = `${W}lib/reportar.ts`, r4 = corte(u(sinComent(R4)), "reportesApp");
  if (!r4 || /support_messages/.test(r4) || !r4.includes("not caso_reservado(c.id, $2::uuid)")) falla(G, R4, 0, "los reportes de las apps enseñan lo que escribió la persona, o un caso reservado");
  if (!so.includes('const registro = !tapado && c.origin === "reporte_app"') || !so.includes("const alergia = !tapado && c.opnum")) falla(G, S, 0, "un caso resuelto sin motivo vigente enseña el registro de la app o la alergia del pedido");
  orden(S, corte(so, "casoEquipo"), ['const tapado = ["resolved", "merged"].includes(c.status) && !(await (await import("./rastro-lectura")).motivoVigente(s.id, c.num));', "not $2::boolean or m.id = (select x.id from support_messages x where x.case_id = $1 and x.sender = 'staff' and not x.internal", "[c.id, tapado]"], "un caso resuelto enseña el resumen; su hilo, con el motivo vigente de quien mira");
  if (!/if \(m\.length < 10\) return no\(.*await abrirAjeno\(c, s, numero\).*"soporte\.releer"/.test(corte(so, "releer")) || !r.includes("action = 'soporte.releer' and actor_kind = 'staff' and actor_id = $1 and reason is not null") || !r.includes("at > now() - interval '10 minutes' and action = 'soporte.releer'")) falla(G, S, 0, "volver a leer un caso resuelto pide un motivo, queda en la auditoría y vale 10 minutos para quien lo dio");
  const FO = `${W}app/api/ayuda/foto/[id]/route.ts`;
  if (!u(sinComent(FO)).includes("(!m.tkcerrado || (await motivoVigente(s.id, m.tk)))")) falla(G, FO, 0, "la foto de un caso resuelto pide el mismo motivo");
  const AT = `${W}lib/auditoria-texto.ts`, at = u(sinComent(AT));
  if (!at.includes('if (quien === "staff" || quien === "system") return x;') || !at.includes("before: quita(x.before), after: quita(x.after), reason: null }") || !["texto", "motivo", "nota", "frase"].every((k) => at.includes(`"${k}"`))) falla(G, AT, 0, "la auditoría no enseña lo que escribió alguien de fuera del equipo");
  for (const f of [`${W}app/admin/sistema/Auditoria.tsx`, `${W}app/admin/acciones-analitica.ts`]) if (!/sinLoEscrito\(x0?\.actor_kind, x0?\)/.test(u(sinComent(f)))) falla(G, f, 0, "los renglones de la auditoría pasan por sinLoEscrito");
  // (7) la ayuda
  const cc = u(sinComent(C));
  orden(C, cc, ['.rastroLectura(s.id, { kind: "help_request"', "case when not ${AYUDA_TAPADA} then h.body end as body", "case when not ${AYUDA_TAPADA} then h.reply end as reply", "case when ${AYUDA_TAPADA} then '{}'::text[] else ${FOTOS_AHORA_SQL} end as fotos", "case when not ${AYUDA_TAPADA} then ${ANTES_SQL} end as antes"], "una ayuda deja su rastro al abrirse, y resuelta no enseña su texto ni sus fotos");
  if (!cc.includes("case when o.details->>'rubro' = 'salud' or ${OPERACION_DELICADA(\"o\")} then null else")) falla(G, C, 0, "la ficha de una ayuda de Salud no dice el servicio de la cita");
  // Salud (24 dic): también abierta; y con ella tapada, ni qué pasó ni cómo se resolvió.
  if (!cc.includes("const AYUDA_SALUD = `(exists (select 1 from businesses bs where bs.id = h.business_id and bs.category_id = 'NEG-SALUD') or ${CASO_DELICADO(\"h.operation_id\", \"h.business_id\")})`;") || !cc.includes("const AYUDA_TAPADA = `((h.status = 'resolved' or ${AYUDA_SALUD}) and not exists (select 1 from break_glass g where g.staff_id = $2 and g.target_kind = 'help_request' and g.target_id = h.id::text and g.expires_at > now()))`;")) falla(G, C, 0, "una ayuda resuelta o de Salud se abre solo con el motivo vigente de quien mira");
  if (!cc.includes("case when not (${AYUDA_SALUD} and ${AYUDA_TAPADA}) or h.reason = 'noatendio' then h.reason end as reason") || !cc.includes("case when not (${AYUDA_SALUD} and ${AYUDA_TAPADA}) then h.resolution end as resolucion")) falla(G, C, 0, "una ayuda de Salud tapada no dice qué pasó ni cómo se resolvió");
  if (!cc.includes("(select h.reason from help_requests h where not ${AYUDA_SALUD} and q.queue in")) falla(G, C, 0, "la lista de colas no dice el motivo de una ayuda de Salud");
  if (!cc.includes("const SAL_TAPADA = `(${AYUDA_SALUD} and ${AYUDA_TAPADA})`;") || !["case when ${SAL_TAPADA} then '[]'::jsonb else h.items end as items", "case when not ${SAL_TAPADA} then h.amount_cents end as amount", "case when not ${SAL_TAPADA} then h.decision end as decision", "case when not ${SAL_TAPADA} then h.offer_cents end as offer", "case when not ${SAL_TAPADA} then ${ACUERDO_SQL} end as acuerdo"].every((x) => cc.includes(x))) falla(G, C, 0, "una ayuda de Salud tapada no dice cuánto pide ni en qué quedó");
}
