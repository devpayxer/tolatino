// 24 dic (S-106; permisos) · Guardián especialidadesALaVista: las especialidades a la vista de un negocio salen de UNA regla, la misma que la de sus artículos.
//   (1) SUBS_A_LA_VISTA, TIENE_SUB_A_LA_VISTA y DOC_A_LA_VISTA (lib/visible-publico.ts) son las únicas puertas: llaman a la base (1207) solo si alguna subcategoría del negocio tiene control;
//   (2) nadie más lee businesses.subcategory_ids. Quien la lee tal cual está CONTADO en CRUDO con su motivo (el panel del dueño, el alta, el equipo, o algo que no se enseña): una
//       lectura nueva sube la cuenta y cae. lib/admin-*, app/admin y app/panel no se miran: el dueño y el equipo ven todo lo elegido. Quien busca por businesses.search_doc
//       comprueba además DOC_A_LA_VISTA;
//       Lo mismo con sus etiquetas (filter_values), que algunas especialidades ponen solas: FILTROS_A_LA_VISTA o CON_FILTRO, y lo demás contado en CRUDO_FILTROS;
//   (3) la base decide lo mismo que articulo_permitido: la licencia vigente, abogado nunca, y lo de antes del control mientras dure su plazo, con la fecha que pone la base.
// Al revés: pruebas/alreves/alrevesEspecialidadesVista.cjs. Prueba: especialidades-a-la-vista.
const G = "especialidadesALaVista";
export const NOMBRE = G;
const LIB = "apps/web/lib", APP = "apps/web/app", VP = `${LIB}/visible-publico.ts`, M = "packages/db/migrations/1207_especialidades_a_la_vista.sql";
const PANEL = "la herramienta o el panel del dueño", ALTA = "el alta: lo que el dueño elige", u = (t) => t.replace(/\s+/g, " ");
// archivo → [lecturas tal cual de businesses.subcategory_ids, por qué]
export const CRUDO = {
  "lib/camion-equipo.ts": [1, "C-9: si el negocio es un camión, para enseñarle sus paradas al equipo; no enseña la especialidad"],
  "app/(app)/publica/acciones.ts": [1, ALTA],
  "lib/autos.ts": [2, PANEL],
  "lib/catalogo-sub.ts": [1, "edadMinima: la edad que se exige sale de todas las del negocio"],
  "lib/categoria.ts": [1, "LUGAR_SQL: si la especialidad que decide el tipo de lugar no está a la vista, no se dice ninguno"],
  "lib/citas-quien.ts": [2, "decide si la cita es reservada para quien la atiende y si dice pasajeros: no salen de aquí"],
  "lib/citas-salud.ts": [1, "tipoSalud: si se pregunta el seguro al pedir; no enseña la especialidad"],
  "lib/citas-tienda.ts": [1, `${PANEL}: si la tienda puede encender Citas`],
  "lib/compa/interruptores.ts": [2, "decide si El Compa puede leer los mensajes: mira TODAS las elegidas, porque con las que están a la vista protegería menos"],
  "lib/confianza.ts": [4, PANEL],
  "lib/datos/exportar.ts": [1, "la copia de los datos del dueño"],
  "lib/deporte.ts": [1, "herramientaDeporte: no salen de aquí"],
  "lib/especialidad-servicio.ts": [3, `${PANEL}: escoger la especialidad de cada servicio (S-91)`],
  "lib/equipo-permisos.ts": [2, "decide si se puede dar «Profesional»: no salen de aquí"],
  "lib/fe.ts": [3, `${PANEL}; la ficha lee subsVista; y MIXTA_SQL: si además de tienda es otra cosa`],
  "lib/inmuebles.ts": [3, `${PANEL}; y faltaLicencia, que mira TODAS para pedir la licencia`],
  "lib/inscripciones.ts": [1, "el contexto del motor: no salen de aquí"],
  "lib/negocio-cambios.ts": [1, "escribe: al cambiar de categoría"],
  "lib/ninos.ts": [1, "herramientaNinos: no salen de aquí"],
  "lib/oficios.ts": [1, PANEL],
  "lib/onb/alta-auto.ts": [2, ALTA],
  "lib/onb/alta-catalogo.ts": [5, ALTA],
  "lib/onb/alta-lista.ts": [1, ALTA],
  "lib/panel.ts": [1, PANEL],
  "lib/permisos-negocio.ts": [3, PANEL],
  "lib/salud-parada.ts": [1, "de lo mismo que el consultorio que ya no atiende; el otro, solo con lo que tiene a la vista"],
  "lib/salud-publico.ts": [1, "tipoSalud: decide la forma de la ficha, no enseña la especialidad"],
  "lib/servicios.ts": [3, PANEL],
  "lib/salud-pro.ts": [1, "herramientaSP: no salen de aquí"],
  "lib/solicitudes.ts": [1, "el índice primero; en la misma consulta va lo que está a la vista"],
  "lib/transporte.ts": [2, "kindTrans: decide las formas del negocio, no enseña la especialidad"],
  "lib/tipo-cambio.ts": [1, "el aviso del equipo antes de cambiar el tipo"],
  "lib/tipo-negocio.ts": [1, "TIPO_SQL: decide el tipo del negocio, no enseña la especialidad"],
};
// Las etiquetas (filter_values) que alguna especialidad pone sola: filtros_derivados y los motores de Autos, Iglesias y Bienes Raíces. Comparar la columna con otra etiqueta fija no cuenta.
const DE_ESPECIALIDAD = ["catering", "domicilio", "kids", "lic", "garantia", "sincredito", "repatria", "primera", "enganche", "reporta", "comprar", "nocom", "gratis", "sinssn", "sincontrato"];
// archivo → [lecturas tal cual de businesses.filter_values, por qué]
export const CRUDO_FILTROS = {
  "app/(app)/publica/acciones.ts": [1, ALTA],
  "lib/autos.ts": [3, PANEL],
  "lib/deporte.ts": [3, PANEL],
  "lib/licencias.ts": [3, "el barrido y Colas quitan la etiqueta de inspector que ya no vale: no la enseñan a nadie"],
  "lib/edu.ts": [7, PANEL],
  "lib/fe.ts": [3, PANEL],
  "lib/fiestas.ts": [3, PANEL],
  "lib/inmuebles.ts": [3, PANEL],
  "lib/negocio-cambios.ts": [2, "escribe: al cambiar de categoría"],
  "lib/ninos.ts": [3, PANEL],
  "lib/noche.ts": [3, PANEL],
  "lib/oficios.ts": [3, PANEL],
  "lib/onb/destinos.ts": [2, ALTA],
  "lib/pide-en-app.ts": [1, "solo mira pickup y envio"],
  "lib/platos-guardados.ts": [2, "solo mira pickup y envio"],
  "lib/proxima-hora.ts": [4, "escribe: solo pone y quita «hoy»"],
  "lib/retail.ts": [3, PANEL],
  "lib/salud-pro.ts": [3, PANEL],
  "lib/solicitudes.ts": [1, "al pedir: solo mira quién vive en la casa (dueno, land, inq), no las enseña"],
  "lib/transporte.ts": [3, PANEL],
  "lib/visitas.ts": [1, "al reservar: solo mira la zona y el vehículo, no las enseña"],
};
export function especialidadesALaVista({ readdirSync, existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(VP)) return falla(G, VP, 0, "falta el archivo de lo que se ve");
  // (1)
  const vp = sinComent(VP), def = (n) => (vp.match(new RegExp(`export const ${n} = [^\\n]*(?:\\n[^\\n]*)?`)) ?? [""])[0];
  const CASO = "(case when ${b}.subcategory_ids && (select subcategorias_en_permiso())::text[] then ";
  for (const [n, x] of [["SUBS_A_LA_VISTA", CASO + "subcategorias_a_la_vista(${b}.id) else ${b}.subcategory_ids end)`;"], ["DOC_A_LA_VISTA", CASO + "documento_a_la_vista(${b}.id) else ${b}.search_doc end)`;"],
    ["FILTROS_A_LA_VISTA", "`formas_a_la_vista(${b}.id, ${b}.category_id, " + CASO + "filtros_a_la_vista(${b}.id) else ${b}.filter_values end))`;"],
    ["CON_FILTRO", "`(${b}.filter_values ${op} ${ks}::text[] and ${FILTROS_A_LA_VISTA(b)} ${op} ${ks}::text[])`;"], ["TIENE_SUB_A_LA_VISTA", "`(${b}.subcategory_ids && ${ids}::text[] and ${SUBS_A_LA_VISTA(b)} && ${ids}::text[])`;"]])
    if (!def(n).includes(x)) falla(G, VP, 0, `${n} ya no pregunta a la base por las especialidades con control`);
  // (2)
  const L = []; (function rec(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) rec(f); else if (/\.tsx?$/.test(f)) L.push(f); } })(LIB); (function rec(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) rec(f); else if (/\.tsx?$/.test(f)) L.push(f); } })(APP);
  for (const f of L.sort()) {
    if (f === VP || /^apps\/web\/(lib\/admin-|app\/(admin|panel)\/)/.test(f)) continue;
    const t = sinComent(f), k = f.slice("apps/web/".length), n = (t.match(/\bsubcategory_ids\b/g) ?? []).length, [tope, porque] = CRUDO[k] ?? [0, ""];
    if (n > tope) falla(G, f, 0, `${n} lectura(s) de las subcategorías del negocio tal cual (${tope} permitida(s)${porque ? `: ${porque}` : ""}): la nueva lleva SUBS_A_LA_VISTA o TIENE_SUB_A_LA_VISTA; si no la ve el público, se cuenta en CRUDO con su motivo`);
    else if (n < tope) falla(G, f, 0, `CRUDO cuenta ${tope} lectura(s) tal cual y hay ${n}: baja la cuenta`);
    const fijas = t.replace(/\bfilter_values (?:@>|&&) array\[((?:'\w+',?)+)\]/g, (m, ks) => (DE_ESPECIALIDAD.some((x) => ks.includes(`'${x}'`)) ? m : "")), nf = (fijas.match(/\bfilter_values\b/g) ?? []).length, [topeF, porqueF] = CRUDO_FILTROS[k] ?? [0, ""];
    if (nf > topeF) falla(G, f, 0, `${nf} lectura(s) de las etiquetas del negocio sin mirar sus especialidades (${topeF} permitida(s)${porqueF ? `: ${porqueF}` : ""}): la nueva lleva FILTROS_A_LA_VISTA o CON_FILTRO; si no la ve el público, se cuenta en CRUDO_FILTROS con su motivo`);
    else if (nf < topeF) falla(G, f, 0, `CRUDO_FILTROS cuenta ${topeF} lectura(s) y hay ${nf}: baja la cuenta`);
    const doc = (t.match(/\bb\.search_doc @@/g) ?? []).length;
    if (doc > (t.match(/\$\{DOC_A_LA_VISTA\("b"\)\} @@/g) ?? []).length || /ts_rank\([^`]*\bb\.search_doc\b/.test(t)) falla(G, f, 0, "busca en el documento del negocio sin DOC_A_LA_VISTA");
  }
  for (const k of [...Object.keys(CRUDO), ...Object.keys(CRUDO_FILTROS)]) if (!L.includes(`apps/web/${k}`)) falla(G, `apps/web/${k}`, 0, "está en CRUDO o en CRUDO_FILTROS y no existe: quítalo de la lista");
  if (/\bh\.subs\b/.test(sinComent(`${LIB}/fe-publico.ts`))) falla(G, `${LIB}/fe-publico.ts`, 0, "la ficha de Iglesias lee las especialidades del panel: usa subsVista");
  if (/\bh\.repatria\b/.test(sinComent(`${LIB}/fe-publico.ts`))) falla(G, `${LIB}/fe-publico.ts`, 0, "la ficha de Iglesias lee la repatriación del panel: usa repatriaVista");
  // (3)
  const v = u(ultimaFn("subcategorias_a_la_vista")), ap = u(ultimaFn("articulo_permitido")), d = u(ultimaFn("documento_a_la_vista")), s = u(ultimaFn("businesses_subcategory_since"));
  if (!v.includes("left join subcategorias_controladas k on k.subcategory_id = u.id") || !v.includes("if r.control is null or r.plazo then v := v || r.id; elsif r.control = 'permiso' and permiso_vigente(p_business, r.license_need, now()) then v := v || r.id; end if; end loop; return v;")
    || !v.includes("order by u.n loop") || !v.includes("coalesce(coalesce((b.subcategory_since->>u.id)::timestamptz, b.created_at) < k.control_at, false) and (k.control_grace_until is null or now() < k.control_grace_until) as plazo"))
    falla(G, M, 0, "subcategorias_a_la_vista ya no es la regla de los artículos (licencia vigente, abogado nunca, el plazo de lo de antes)");
  if (!ap.includes("and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until)) and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state))"))
    falla(G, M, 0, "articulo_permitido cambió: subcategorias_a_la_vista lleva la misma regla y se cambia a la vez");
  if (!d.includes("ts_filter(b.search_doc, '{a,c,d}')") || !d.includes("select subcategorias_a_la_vista(b.id) as subs") || !d.includes("s.id = any (v.subs)")) falla(G, M, 0, "documento_a_la_vista ya no se arma con las especialidades a la vista");
  const w = u(ultimaFn("filtros_a_la_vista"));
  if (!w.includes("todas := filtros_derivados(b); b.subcategory_ids := vista;") || !w.includes("select x from unnest(todas) x except select x from unnest(filtros_derivados(b)) x") || !w.includes("vista := subcategorias_a_la_vista(p_business);")
    || !w.includes("array(select x from unnest(b.filter_values) with ordinality u(x, n) where not (x = any (quita)) order by n)") || !["sincredito", "repatria", "primera", "enganche", "reporta", "comprar", "nocom", "gratis", "sinssn", "sincontrato"].every((x) => w.includes(`quita := quita || '${x}'::text`)))
    falla(G, M, 0, "filtros_a_la_vista ya no quita lo que solo da una especialidad que no está a la vista");
  // Las listas de tipos que la base repite de la app: iguales.
  for (const [f, re] of [[`${LIB}/deporte-comun.ts`, /esMembresia = [^\n]*/], [`${LIB}/noche-comun.ts`, /POR_FECHA: KindNoche\[\] = [^\n]*/], [`${LIB}/inmuebles-comun.ts`, /esVivienda = [^\n]*/]]) {
    const L2 = [...(sinComent(f).match(re)?.[0] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]);
    if (!L2.length || !w.includes(`(${L2.map((x) => `'${x}'`).join(", ")})`)) falla(G, f, 0, "la lista de tipos cambió y filtros_a_la_vista (1207) lleva otra");
  }
  // Una etiqueta nueva que salga de una especialidad entra en DE_ESPECIALIDAD (las de los motores, además, en filtros_a_la_vista).
  for (const m of u(ultimaFn("filtros_derivados")).matchAll(/if ([^;]*?subcategory_ids[^;]*?) then pone := pone \|\| '(\w+)'::text/g)) if (!DE_ESPECIALIDAD.includes(m[2])) falla(G, M, 0, `filtros_derivados da «${m[2]}» por la especialidad y no está en DE_ESPECIALIDAD`);
  for (const f of L.filter((x) => x.startsWith(`${LIB}/`))) for (const m of sinComent(f).matchAll(/if \([^\n;]*\bsubs\.(?:includes|some)\([^\n;]*\bF\.add\("(\w+)"\)/g)) if (!DE_ESPECIALIDAD.includes(m[1])) falla(G, f, 0, `la especialidad da la etiqueta «${m[1]}»: entra en DE_ESPECIALIDAD y en filtros_a_la_vista (1207)`);
  // Y la que sale del TIPO del negocio, que también lo dan sus especialidades. «misaesp» sale de una misa de su horario; «itin», en Bienes Raíces, de su herramienta: el tipo solo la quita.
  for (const f of L.filter((x) => x.startsWith(`${LIB}/`))) for (const m of sinComent(f).matchAll(/if \([^\n;]*(?:\bbhph\b|\bh\.memb\b|\bh\.kind === )[^\n;]*\bF\.add\("(\w+)"\)/g)) if (m[1] !== "misaesp" && !(m[1] === "itin" && f === `${LIB}/inmuebles.ts`) && !DE_ESPECIALIDAD.includes(m[1])) falla(G, f, 0, `el tipo del negocio da la etiqueta «${m[1]}»: entra en DE_ESPECIALIDAD y en filtros_a_la_vista (1207)`);
  if (!s.includes("new.subcategory_since := old.subcategory_since;") || !s.includes("new.subcategory_since := new.subcategory_since || jsonb_build_object(x, now());")) falla(G, M, 0, "desde cuándo tiene el negocio una especialidad lo pone la base: la que se agrega hoy, desde hoy");
}
