// 24 dic (S-106; permisos) · Guardián especialidadesALaVista: las especialidades a la vista de un negocio salen de UNA regla, la misma que la de sus artículos.
//   (1) SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA y DOC_A_LA_VISTA (lib/visible-publico.ts) son las únicas puertas: llaman a la base (1207) solo si alguna subcategoría del negocio tiene control;
//   (2) nadie más lee businesses.subcategory_ids. Quien la lee tal cual está CONTADO en CRUDO con su motivo (el panel del dueño, el alta, el equipo, o algo que no se enseña): una
//       lectura nueva sube la cuenta y cae. lib/admin-*, app/admin y app/panel no se miran: el dueño y el equipo ven todo lo elegido. Quien busca por businesses.search_doc
//       comprueba además DOC_A_LA_VISTA;
//   (3) la base decide lo mismo que articulo_permitido: la licencia vigente, abogado nunca, y lo de antes del control mientras dure su plazo, con la fecha que pone la base.
// Al revés: pruebas/alreves/alrevesEspecialidadesVista.cjs. Prueba: especialidades-a-la-vista.
const G = "especialidadesALaVista";
export const NOMBRE = G;
const LIB = "apps/web/lib", APP = "apps/web/app", VP = `${LIB}/visible-publico.ts`, M = "packages/db/migrations/1207_especialidades_a_la_vista.sql";
const PANEL = "la herramienta o el panel del dueño", ALTA = "el alta: lo que el dueño elige", u = (t) => t.replace(/\s+/g, " ");
// archivo → [lecturas tal cual de businesses.subcategory_ids, por qué]
export const CRUDO = {
  "app/(app)/publica/acciones.ts": [1, ALTA],
  "lib/autos.ts": [2, PANEL],
  "lib/catalogo-sub.ts": [1, "edadMinima: la edad que se exige sale de todas las del negocio"],
  "lib/categoria.ts": [1, "LUGAR_SQL: si la especialidad que decide el tipo de lugar no está a la vista, no se dice ninguno"],
  "lib/confianza.ts": [4, PANEL],
  "lib/datos/exportar.ts": [1, "la copia de los datos del dueño"],
  "lib/deporte.ts": [1, "herramientaDeporte: no salen de aquí"],
  "lib/fe.ts": [2, `${PANEL}; la ficha lee subsVista`],
  "lib/inmuebles.ts": [2, PANEL],
  "lib/inscripciones.ts": [1, "el contexto del motor: no salen de aquí"],
  "lib/negocio-cambios.ts": [1, "escribe: al cambiar de categoría"],
  "lib/ninos.ts": [1, "herramientaNinos: no salen de aquí"],
  "lib/oficios.ts": [1, PANEL],
  "lib/onb/alta-auto.ts": [2, ALTA],
  "lib/onb/alta-catalogo.ts": [3, ALTA],
  "lib/onb/alta-lista.ts": [1, ALTA],
  "lib/permisos-negocio.ts": [2, PANEL],
  "lib/salud-pro.ts": [1, "herramientaSP: no salen de aquí"],
  "lib/solicitudes.ts": [1, "el índice primero; en la misma consulta va lo que está a la vista"],
  "lib/tipo-cambio.ts": [1, "el aviso del equipo antes de cambiar el tipo"],
  "lib/tipo-negocio.ts": [1, "TIPO_SQL: decide el tipo del negocio, no enseña la especialidad"],
};
export function especialidadesALaVista({ readdirSync, existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(VP)) return falla(G, VP, 0, "falta el archivo de lo que se ve");
  // (1)
  const vp = sinComent(VP), def = (n) => (vp.match(new RegExp(`export const ${n} = [^\\n]*(?:\\n[^\\n]*)?`)) ?? [""])[0];
  const CASO = "(case when ${b}.subcategory_ids && (select subcategorias_en_permiso())::text[] then ";
  for (const [n, x] of [["SUBS_A_LA_VISTA", CASO + "subcategorias_a_la_vista(${b}.id) else ${b}.subcategory_ids end)`;"], ["DOC_A_LA_VISTA", CASO + "documento_a_la_vista(${b}.id) else ${b}.search_doc end)`;"],
    ["TIENE_SUB_A_LA_VISTA", "`(${b}.subcategory_ids && ${ids}::text[] and ${SUBS_A_LA_VISTA(b)} && ${ids}::text[])`;"]])
    if (!def(n).includes(x)) falla(G, VP, 0, `${n} ya no pregunta a la base por las especialidades con control`);
  // (2)
  const L = []; (function rec(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) rec(f); else if (/\.tsx?$/.test(f)) L.push(f); } })(LIB); (function rec(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) rec(f); else if (/\.tsx?$/.test(f)) L.push(f); } })(APP);
  for (const f of L.sort()) {
    if (f === VP || /^apps\/web\/(lib\/admin-|app\/(admin|panel)\/)/.test(f)) continue;
    const t = sinComent(f), k = f.slice("apps/web/".length), n = (t.match(/\bsubcategory_ids\b/g) ?? []).length, [tope, porque] = CRUDO[k] ?? [0, ""];
    if (n > tope) falla(G, f, 0, `${n} lectura(s) de las subcategorías del negocio tal cual (${tope} permitida(s)${porque ? `: ${porque}` : ""}): la nueva lleva SUBS_A_LA_VISTA o TIENE_SUB_A_LA_VISTA; si no la ve el público, se cuenta en CRUDO con su motivo`);
    else if (n < tope) falla(G, f, 0, `CRUDO cuenta ${tope} lectura(s) tal cual y hay ${n}: baja la cuenta`);
    const doc = (t.match(/\bb\.search_doc @@/g) ?? []).length;
    if (doc > (t.match(/\$\{DOC_A_LA_VISTA\("b"\)\} @@/g) ?? []).length || /ts_rank\([^`]*\bb\.search_doc\b/.test(t)) falla(G, f, 0, "busca en el documento del negocio sin DOC_A_LA_VISTA");
  }
  for (const k of Object.keys(CRUDO)) if (!L.includes(`apps/web/${k}`)) falla(G, `apps/web/${k}`, 0, "está en CRUDO y no existe: quítalo de la lista");
  if (/\bh\.subs\b/.test(sinComent(`${LIB}/fe-publico.ts`))) falla(G, `${LIB}/fe-publico.ts`, 0, "la ficha de Iglesias lee las especialidades del panel: usa subsVista");
  // (3)
  const v = u(ultimaFn("subcategorias_a_la_vista")), ap = u(ultimaFn("articulo_permitido")), d = u(ultimaFn("documento_a_la_vista")), s = u(ultimaFn("businesses_subcategory_since"));
  if (!v.includes("left join subcategorias_controladas k on k.subcategory_id = u.id") || !v.includes("if r.control is null or r.plazo then v := v || r.id; elsif r.control = 'permiso' and permiso_vigente(p_business, r.license_need, now()) then v := v || r.id; end if; end loop; return v;")
    || !v.includes("order by u.n loop") || !v.includes("coalesce(coalesce((b.subcategory_since->>u.id)::timestamptz, b.created_at) < k.control_at, false) and (k.control_grace_until is null or now() < k.control_grace_until) as plazo"))
    falla(G, M, 0, "subcategorias_a_la_vista ya no es la regla de los artículos (licencia vigente, abogado nunca, el plazo de lo de antes)");
  if (!ap.includes("and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until)) and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state))"))
    falla(G, M, 0, "articulo_permitido cambió: subcategorias_a_la_vista lleva la misma regla y se cambia a la vez");
  if (!d.includes("ts_filter(b.search_doc, '{a,c,d}')") || !d.includes("select subcategorias_a_la_vista(b.id) as subs") || !d.includes("s.id = any (v.subs)")) falla(G, M, 0, "documento_a_la_vista ya no se arma con las especialidades a la vista");
  if (!s.includes("new.subcategory_since := old.subcategory_since;") || !s.includes("new.subcategory_since := new.subcategory_since || jsonb_build_object(x, now());")) falla(G, M, 0, "desde cuándo tiene el negocio una especialidad lo pone la base: la que se agrega hoy, desde hoy");
}
