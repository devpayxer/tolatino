// 23 dic (Hogar H-2) · Guardián solicitudHogarPorOficio (permisos y datos personales): una solicitud de Hogar («hasta 3» y pre-estimado) le llega solo a quien hoy hace ese trabajo en esa casa.
//   (1) el registro (SOL, lib/solicitudes-comun.ts) es la única tabla de rubros: lib/solicitudes.ts no vuelve a decidir por el nombre de la categoría;
//   (2) quién recibe (RECIBE_HOGAR) se dice una vez: activo, abierto, sin pausa, con lo que su subcategoría pide declarar y bajo su tope; la usan la lista, el pre-estimado y «Mandar otra vez»;
//   (3) la lista busca por la subcategoría del servicio pedido, con la regla única de la zona, y solo Pro (más el de la ficha); el servidor niega a quien está fuera de la lista o marcado;
//   (4) solicitud_admitida (0757, 0758): una empresa de mudanza, solo con su licencia declarada (con número, no rechazada y sin vencer, o en revisión), también con un servicio sin clasificar;
//       y una solicitud con puros «no lo hacemos» no cuenta como abierta: ABIERTA_PQ exige un precio que valga o alguien que todavía pueda contestar;
//   (5) lo que contesta la persona va en su columna (customer_answers), nunca dentro de form; y el contenido de Hogar no corre fuera del sandbox ni pone precio a una plantilla.
//   (6) las respuestas de una urgencia se validan en el servidor contra sus preguntas, van en customer_answers y el negocio las ve solo mientras puede tomarla o la tiene, nunca el equipo.
//   (7) la visita es un solo número: lo que enseñó la lista se guarda con la solicitud, el negocio no contesta una más cara, y las horas, la reserva y la cita cobran ese número, como precio cerrado y con ese tope para el depósito.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesHogarPorOficio.cjs. Lo que pasa de verdad: pruebas/e2e/hogar-hasta-3.cjs y hogar-visita-vista.cjs.
const G = "solicitudHogarPorOficio";
export const NOMBRE = G;
const S = "apps/web/lib/solicitudes.ts", SC = "apps/web/lib/solicitudes-comun.ts", M = "packages/db/migrations/0758_mudanza_sin_clasificar_y_renovada.sql", CO = "infra/pruebas/contenido.sql", V = "apps/web/lib/visitas.ts", TS = "apps/web/lib/total-servicio.ts";

export function solicitudHogarPorOficio({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [S, SC, M, CO, V, TS]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const una = (t) => t.replace(/\s+/g, " "), s = una(sinComent(S)), sc = una(sinComent(SC)), si = (c, f, m) => { if (!c) falla(G, f, 0, m); };
  const fn = (x) => { const i = s.indexOf(`async function ${x}(`), j = s.indexOf("async function ", i + 20); return i < 0 ? "" : s.slice(i, j < 0 ? undefined : j); };
  // (1)
  si(/ hogar: \{ cat: "NEG-HOGAR", pq: "pres", cta: null, pre: \["visita", "hora", "area"\], va: "casa", una: "especialidad", modos: "\('pq', 'pre'\)", on: "sol_pq_hogar", n: "sol_hg_n", abiertas: "sol_hg_abiertas", dia: "sol_hg_dia", maxNeg: "sol_hg_max_neg" \}/.test(sc), SC, "la fila de Hogar en el registro: su forma, sus modos y sus claves de Configuración");
  si(!/=== "NEG-(?:AUTO|HOGAR)" \?/.test(s), S, "el rubro sale del registro (rubroSol), no de comparar la categoría aquí");
  // (2)
  const R = s.match(/const RECIBE_HOGAR = [^;]*;/)?.[0] ?? "";
  si(["b.category_id = 'NEG-HOGAR' and b.status = 'active' and ${SIN_CIERRE} and not (coalesce(b.modules_off, '{}'::jsonb) ? 'cot') and solicitud_admitida(b.id, ${sub})", "< ${cfgSql(SOL.hogar.maxNeg)}"].every((x) => R.includes(x)), S, "RECIBE_HOGAR: activo, abierto, cotizaciones sin pausa, licencia declarada si su trabajo la pide y bajo su tope del día");
  si(fn("candHogar").includes('${RECIBE_HOGAR("o.sub")}') && fn("aptosHogar").includes('${RECIBE_HOGAR("item_subcategoria(i.id)")}') && fn("recibeHogar").includes('${RECIBE_HOGAR("item_subcategoria($2::bigint)")}'), S, "la lista, «Mandar otra vez» y el pre-estimado miran las mismas condiciones (RECIBE_HOGAR)");
  // (3)
  si(/const MOTIVO_CASA = `case \$\{ZONA\("b", "a\.g"\)\} when 'fuera' then 'fuera' when 'sin_punto_negocio' then 'fuera' when 'sin_punto_destino' then 'sin_punto'/.test(s) && /a\.tenure = 'inq' and b\.filter_values && array\['dueno','land'\] and not \(b\.filter_values && array\['inq'\]\) then 'duenos'/.test(s), S, "MOTIVO_CASA: la regla única de la zona (sin punto no se promete) y quien solo trabaja con dueños");
  const c = fn("candHogar"), p = fn("pedirPqHogar");
  si(c.includes("(o.sub is null or coalesce(i.subcategory_id, tp.subcategory_id) = o.sub)") && c.includes('${PUNTO_CASA("a")} as g') && c.includes("(b.id = $1 or (coalesce(st.plan, 'free') = 'pro' and") && c.includes("l.motivo is null as ok,"), S, "candHogar: un servicio de la misma subcategoría que el pedido, el punto de la casa por su regla y solo Pro (más el de la ficha)");
  si(p.includes("if (elegidos.some((x) => !x)) return SIN_PQ;") && /const malo = elegidos\.find\(\(x\) => !x!\.ok\); if \(malo\) return/.test(p), S, "el servidor niega a quien no está en la lista de ese momento o está marcado (fuera de zona, sin punto, solo dueños)");
  si(/\$\{MOTIVO_CASA\} is null/.test(fn("aptosHogar")), S, "«Mandar otra vez» vuelve a mirar la zona y si solo trabaja con dueños");
  // (4)
  const migr = archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x) && /create or replace function solicitud_admitida\(/.test(readFileSync(x, "utf8"))).sort().at(-1) ?? M;
  const q = una(readFileSync(migr, "utf8").replace(/--[^\n]*/g, ""));
  si(q.includes("case when p_sub is distinct from 'NEG-HOGAR-47' and not (p_sub is null and exists (select 1 from businesses n where n.id = p_negocio and 'NEG-HOGAR-47' = any (n.subcategory_ids))) then true else exists (") && q.includes("l.member_id is null and l.status in ('review', 'valid') and btrim(coalesce(l.number, '')) <> ''") && q.includes("and (l.status = 'review' or coalesce(l.expires_on >= fecha_en_ciudad(l.city_id, now()), true))") && q.includes("r.license_class = 'licencia_mudanza' and r.status = 'on'"), migr, "solicitud_admitida: una empresa de mudanza, solo con su licencia declarada (de la regla de su estado, con número, no rechazada, y sin vencer o en revisión), también si el servicio no tiene subcategoría");
  si(/const ABIERTA_PQ = "\(r\.status = 'sent' or \(r\.status = 'answered' and exists \(select 1 from request_targets x where x\.request_id = r\.id and \(\(x\.status in \('rng', 'see', 'ten', 'con'\) and r\.valid_until > now\(\) and coalesce\(\(x\.reply->>'hasta'\)::timestamptz > now\(\), true\)\) or \(x\.status = 'sent' and r\.respond_by > now\(\)\)\)\)\)\)";/.test(sinComent(S)), S, "ABIERTA_PQ: respondida cuenta como abierta solo con un precio que vale o con alguien que todavía puede contestar; un «no lo hacemos» no ocupa lugar");
  // (5)
  si(p.includes("respond_by, customer_answers) values") && !/const form = \{[^;]*\b(?:resp|respuestas|acceso|telefono)\b\s*:/.test(p), S, "las respuestas de la persona van en customer_answers, nunca dentro de form");
  // (6)
  const pe = fn("pedirEm");
  si(pe.includes('respuestasDe(f.resp, (await pideEm(f.ek)).preguntas)') && pe.includes("respond_by, customer_answers) values") && !/const form = \{[^;]*\b(?:resp|respuestas)\b\s*:/.test(pe), S, "las respuestas de una urgencia pasan por sus preguntas y van en customer_answers, nunca dentro de form");
  si(fn("emergenciasPanel").includes("case when not $3::boolean and v.vivo then r.customer_answers end as resp,"), S, "las respuestas de una urgencia: solo quien puede tomarla o la tiene, nunca la vista del equipo");
  // (7)
  const v = una(sinComent(V)), re = fn("responderSolicitud"), env = v.slice(v.indexOf("async function enviarVisita("));
  si(/shown_visit_cents\) values \(\$1::bigint, \$2, \$3::bigint, \$4, \$5::int\)`, \[id, x!\.id, x!\.item, k\+\+, x!\.visita\]/.test(p) && p.includes('typeof v === "number" && x!.visita > v'), S, "pedirPqHogar guarda la visita que enseñó la lista y no manda si subió con la lista abierta");
  si(re.includes("const vis = visitaContestada(visita, t.vista); if (que !== \"no\" && !vis.ok) return") && re.includes("nota, visita: vis.visita,") && sc.includes("{ ok: (visita ?? vista) <= vista, visita: visita ?? vista }"), S, "la visita que contesta el negocio no pasa de la que vio la persona, y esa queda escrita");
  si(/const VISITA_COT = `case when r\.mode = 'pq' and r\.rubro = 'hogar' and t\.item_id = \$4::bigint then coalesce\(case when t\.reply->>'visita' [^`]* t\.shown_visit_cents,/.test(s) && (s.match(/\$\{VISITA_COT\} as visita/g) ?? []).length === 3, S, "VISITA_COT: lo contestado, luego lo enseñado; la misma cuenta al ver y al reservar");
  si(env.includes("s = conVisitaCot(P.s, visitaCot);") && env.includes("if (pre && pre.visita !== visitaCot) {") && v.includes("P.s = conVisitaCot(P.s, visita);"), V, "las horas y la reserva cobran la visita del presupuesto, no el precio que el servicio tenga hoy");
  si(sc.includes('{ ...s, k: "pres", cents: visita, visita, gratis: visita === 0, a: { ...s.a, per: undefined, u: undefined, min: undefined, mh: undefined, sz: undefined },'), SC, "conVisitaCot: la visita del presupuesto es un precio cerrado; no cuenta cómo se cobre hoy el servicio");
  si(una(sinComent(TS)).includes("const amt = Math.min(pol.big && pol.bigOver && precio >= pol.bigOver ? pol.big : pol.dep, s.visita ?? Infinity);"), TS, "el depósito de la visita de un presupuesto no pasa de lo que cuesta");
  const h = readFileSync(CO, "utf8").match(/do \$oficio\$[\s\S]*?end \$oficio\$;/)?.[0] ?? "";
  si(/begin\s+if to_regprocedure\('public\.legal_entorno\(\)'\) is null or legal_entorno\(\) <> 'pruebas' then\s+raise exception/.test(h) && !/(?:update|into)\s+service_templates/i.test(h) && (h.match(/z\.is_demo/g) ?? []).length >= 3, CO, "el contenido de Hogar: primero el candado del sandbox, solo negocios de ejemplo y ninguna plantilla tocada");
}
