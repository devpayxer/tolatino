// Seguridad · S-36 · Guardián delicadoReservado: la lista de qué es delicado y dónde puede leer El Compa está solo en la base (0805), y lo que cambia por ella, en un solo sitio (lib/delicado.ts).
//   (1) la base: las dos columnas nacen sin valor y eso cuenta como lo más reservado (delicada; El Compa no lee), por subcategoría y por negocio; ningún código lee las columnas sueltas;
//   (2) El Compa en Mensajes: cada puerta (respuesta automática, borrador, WhatsApp y SMS, «Pruébalo», encenderlo, el botón, el panel) pregunta a compaSinMensajes antes de guardar o de
//       llamar al modelo, y ante la duda es que no;
//   (3) los avisos de esta clase: quien los manda dice de qué negocio son (deNegocio), y avisar() y avisarMuchos() eligen con eso su plantilla antes de leerla;
//   (4) un aviso que lleve {negocio} o {cliente} junto a un texto libre ({texto}, {titulo}, {que}) y salga de estos archivos entra en AVISOS_DELICADOS;
//   (5) las plantillas: las de Doctores e Iglesias, sin ninguna variable y privadas; las demás, sin el texto; ninguna migración posterior se lo devuelve;
//   (6) la respuesta fija de una iglesia lleva su horario de misas o cultos leído de su herramienta, sin los grupos y sin mirar el mensaje.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesDelicadoReservado.cjs. Lo que pasa de verdad: pruebas/e2e/compa-confidencial-s36.cjs.
const G = "delicadoReservado";
export const NOMBRE = G;
const D = "apps/web/lib/delicado.ts", A = "apps/web/lib/avisos.ts", K = "apps/web/lib/compa/conversacion.ts", R = "apps/web/lib/compa/respuesta-auto.ts", PN = "apps/web/app/panel/CompaPanel.tsx",
  ME = "apps/web/app/panel/MensajesPanel.tsx", PA = "apps/web/app/panel/Panel.tsx", MS = "apps/web/lib/mensajes.ts", FH = "apps/web/lib/fe-horario.ts", M = "packages/db/migrations/0805_subcategorias_delicadas.sql", T = "pruebas/e2e/compa-confidencial-s36.cjs";
// Archivos que mandan avisos con lo que alguien escribió, publicó o buscó en un negocio.
const MANDAN = [MS, "apps/web/lib/novedades.ts", "apps/web/lib/hoy.ts", "apps/web/lib/canales/barrido.ts", K];

export function delicadoReservado({ existsSync, readFileSync, falla, sinComent, ultimaFn, codigo, archivos }) {
  for (const f of [D, A, K, R, FH, PN, ME, PA, M, T, ...MANDAN]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de lo delicado");
  const fn = (t, n) => { const i = t.search(new RegExp(`(?:export )?(?:async )?function ${n}\\b`)); return i < 0 ? "" : t.slice(i, t.indexOf("\n}", i)); };
  const d = sinComent(D), a = sinComent(A), k = sinComent(K), r = sinComent(R), m = readFileSync(M, "utf8"), base = (n) => String(ultimaFn(n) ?? "");
  // (1)
  if (!/add column if not exists delicada boolean;/.test(m) || !/add column if not exists compa_lee boolean;/.test(m)) falla(G, M, 0, "las dos columnas nacen sin valor");
  if (!/coalesce\(\(select s\.delicada from subcategories s where s\.id = p_subcategoria\), true\)/.test(base("subcategoria_delicada"))) falla(G, M, 0, "una subcategoría sin valor, o que no existe, cuenta como delicada");
  if (!/coalesce\(\(select s\.compa_lee from subcategories s where s\.id = p_subcategoria\), false\)/.test(base("subcategoria_compa_lee"))) falla(G, M, 0, "en una subcategoría sin valor, o que no existe, El Compa no lee");
  const nd = base("negocio_delicado"), nc = base("negocio_compa_lee");
  if (!/b\.category_id in \('NEG-SALUD', 'NEG-FE'\)\s+or/.test(nd) || !/b\.category_id = 'NEG-PRO' and cardinality\(b\.subcategory_ids\) = 0/.test(nd) || !/where subcategoria_delicada\(x\.id\)\)/.test(nd) || !/where b\.id = p_negocio\), true\)/.test(nd))
    falla(G, M, 0, "un negocio es delicado: Doctores e Iglesias siempre, los demás por cualquiera de sus subcategorías, y ante la duda sí");
  if (!/b\.category_id not in \('NEG-SALUD', 'NEG-FE'\)\s+and/.test(nc) || !/not \(b\.category_id = 'NEG-PRO' and cardinality\(b\.subcategory_ids\) = 0\)/.test(nc) || !/not exists \(select 1 from unnest\(b\.subcategory_ids\) x \(id\) where not subcategoria_compa_lee\(x\.id\)\)/.test(nc) || !/where b\.id = p_negocio\), false\)/.test(nc))
    falla(G, M, 0, "El Compa lee en un negocio solo si puede en todas sus subcategorías; en Doctores e Iglesias nunca, y ante la duda no");
  for (const f of codigo) if (/^(apps|services|packages)\//.test(f) && /\.(ts|tsx|mjs|js)$/.test(f) && existsSync(f) && /delicada|compa_lee/.test(readFileSync(f, "utf8")) && /\b(?:s|sc|sub|subcategories)\.(?:delicada|compa_lee)\b/.test(sinComent(f)))
    falla(G, f, 0, "se lee por las funciones de la 0805, no la columna suelta");
  // (2)
  if (!/select negocio_compa_lee\(\$1\) as v`, \[negocio\]\)\)\.rows\[0\]\?\.v !== true; \} catch \{ return true; \}/.test(fn(d, "compaSinMensajes"))) falla(G, D, 0, "compaSinMensajes pregunta a la base y, ante la duda, El Compa no entra");
  const antes = (cuerpo, puerta, ...despues) => { const i = cuerpo.search(puerta); return i >= 0 && despues.every((x) => { const j = cuerpo.search(x); return j < 0 || i < j; }); };
  for (const [n, puerta, ...tras] of [
    ["debeContestarAuto", /if \(await compaSinMensajes\(negocio\)\) return false;/, /disponible\(/],
    ["respuestaAuto", /if \(await compaSinMensajes\(x\.negocio\.id\)\) return \{ off: true,/, /await (?!compaSinMensajes)/],
    ["respuestaAutoCanal", /if \(await compaSinMensajes\(x\.negocio\.id\)\) return null;/, /await (?!compaSinMensajes)/],
    ["probarAuto", /if \(await compaSinMensajes\(String\(x\.negocio\)\)\) return \{ ok: false, msg: SIN_COMPA \};/, /insert into/, /respuestaAuto\(/],
    ["borradorNegocio", /if \(await compaSinMensajes\(negocio\)\) return \{ ok: false, msg: SIN_COMPA \};/, /from chat_messages/, /insert into/, /respuestaAuto\(/],
  ]) if (!antes(fn(k, n), puerta, ...tras)) falla(G, K, 0, `${n}: donde El Compa no puede leer, se detiene antes de leer, guardar o contestar`);
  if (!/if \(x\.enabled === true && \(await compaSinMensajes\(negocio\)\)\) return no\(SIN_COMPA\.es, SIN_COMPA\.en\);/.test(fn(r, "guardarAuto"))) falla(G, R, 0, "guardarAuto: donde El Compa no puede leer no se enciende, y dice por qué");
  if (!/if \(!r\?\.pro \|\| \(await compaSinMensajes\(negocio\)\)\) return false;/.test(fn(r, "sugerirDisponible"))) falla(G, R, 0, "sugerirDisponible: donde El Compa no puede leer el botón no se ofrece");
  if (!/reservado: delicado \? SIN_COMPA : null,/.test(r) || !/on: !delicado && enabled/.test(r) || !/return \{ reservado, [^}]*on: !reservado && /.test(r)) falla(G, R, 0, "el panel recibe que está apagado y por qué");
  if (!/coalesce\(s\.enabled, false\) and negocio_compa_lee\(b\.id\) as enabled/.test(r)) falla(G, R, 0, "el Super Admin no lo ve encendido donde no puede leer");
  const pn = sinComent(PN), iR = pn.indexOf("if (a.reservado) {"), iP = pn.indexOf("if (!a.pro) {"), me = sinComent(ME);
  if (iR < 0 || iP < iR || !/d\.compaReservado \? E2\(/.test(pn) || !/k\.reservado \? E2\(/.test(me) || !/tag: k\.reservado \? null/.test(me) || !/d\.compaReservado \? E2\(/.test(sinComent(PA))) falla(G, PN, 0, "el panel dice por qué está apagado y no lo ofrece en Pro");
  // (3)
  const mapa = [...(/AVISOS_DELICADOS[^=]*= \{([\s\S]*?)\n\};/.exec(d)?.[1] ?? "").matchAll(/^\s*([a-z_]+): \["([a-z_]+)", "([a-z_]+)"\]/gm)].map((x) => x.slice(1));
  for (const x of ["msg_user", "biz_msg", "compa_te_paso", "nov_seguidores", "nov_oferta_seguidores", "hoy_guardado", "busqueda_hay", "rec_publico"]) if (!mapa.some((y) => y[0] === x)) falla(G, D, 0, `${x} tiene su versión reservada (AVISOS_DELICADOS)`);
  for (const n of ["avisar", "avisarMuchos"]) if (!antes(fn(a, n), /tpl = await avisoDe\(tpl, o\.deNegocio\);/, /plantilla\(|notif_templates/)) falla(G, A, 0, `${n} elige la plantilla (avisoDe) antes de leerla`);
  const de = fn(d, "avisoDe");
  if (!/if \(!b \|\| b\.cat === "NEG-SALUD" \|\| b\.cat === "NEG-FE"\) return p\[0\];/.test(de) || !/return b\.cat === "NEG-PRO" \|\| b\.delicado !== false \? p\[1\] : tpl;/.test(de)) falla(G, D, 0, "Doctores, Iglesias o sin saber de quién es, el neutro; Profesionales y los delicados, sin el texto; los demás, el de siempre");
  const claves = new Set(mapa.map((x) => x[0]));
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.+\.tsx?$/.test(f) || f === D || !existsSync(f)) continue;
    const t = readFileSync(f, "utf8");
    if (![...claves].some((c) => t.includes(`"${c}"`))) continue;
    for (const x of sinComent(f).matchAll(/\bavisar\w*\([^;]*?"([a-z]+_[a-z0-9_]+)"[^;]*;/g)) if (claves.has(x[1]) && !/\bdeNegocio: /.test(x[0])) falla(G, f, 0, `el aviso ${x[1]} dice de qué negocio es (deNegocio)`);
  }
  if (!/n\.tpl in \('sal_oferta', 'del_oferta'\) and n\.created_at > now\(\) - interval '1 day'/.test(readFileSync("apps/web/lib/novedades.ts", "utf8"))) falla(G, "apps/web/lib/novedades.ts", 0, "la oferta reservada también cuenta para el tope de una al día");
  // (4) y (5): el texto de cada plantilla, con todas las migraciones.
  const filas = new Map(), nuevas = new Set(mapa.flatMap((x) => [x[1], x[2]]).filter((x) => x !== "rec_publico"));
  for (const f of archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x)).sort()) {
    const s = readFileSync(f, "utf8");
    if (!s.includes("notif_templates")) continue;
    for (const x of s.matchAll(/^\s*\('([a-z0-9_]+)',\s*'[a-z]+',[^\n]*/gm)) if (!filas.has(x[1])) filas.set(x[1], { f, l: x[0] });
    for (const x of s.matchAll(/update notif_templates\b[^;]*;/g)) for (const c of nuevas) if (x[0].includes(`'${c}'`)) falla(G, f, 0, `${c}: su texto y su privacidad son los de la 0805; ninguna migración los cambia`);
  }
  for (const [de0, neutro, sin] of mapa) {
    const x = filas.get(neutro), y = filas.get(sin);
    if (!x || !/^(sal_|biz_sal_)/.test(neutro) || /\{[a-z_]+\}/.test(x.l) || !/, '(?:nunca|sin_push)', (?:true|false), true, /.test(x.l)) falla(G, x?.f ?? M, 0, `${de0} → ${neutro}: sin ninguna variable y privada en la pantalla bloqueada`);
    if (!y || /\{(texto|titulo|que|servicio)\}/.test(y.l)) falla(G, y?.f ?? M, 0, `${de0} → ${sin}: puede decir el negocio, nunca el texto`);
  }
  for (const f of MANDAN) for (const x of sinComent(f).matchAll(/\bavisar\w*\([^;]*?"([a-z]+_[a-z0-9_]+)"/g)) {
    const p = filas.get(x[1]);
    if (p && !claves.has(x[1]) && /\{(negocio|cliente)\}/.test(p.l) && /\{(texto|titulo|que)\}/.test(p.l)) falla(G, f, 0, `${x[1]} lleva un nombre y un texto: entra en AVISOS_DELICADOS (lib/delicado.ts)`);
  }
  // (6)
  const fija = fn(sinComent(MS), "ponerRespuestaFija"), hh = fn(sinComent(FH), "horarioHabitualFe");
  if (!/fe \? await horarioHabitualFe\(c, fe\.id\) : \[\]/.test(fija) || /worship_times/.test(fija) || !/b\.category_id = 'NEG-FE'/.test(hh) || !/w\.removed_at is null and w\.kind in \('misa', 'culto', 'oracion'\)/.test(hh) || /from chat_messages|last_text\b(?! = \$2)/.test(fija)) falla(G, MS, 0, "la respuesta fija de una iglesia: su horario de misas o cultos, sin los grupos y sin leer el mensaje");
  if (/\b(?:hoy|today|now\(\)|new Date|Date\.now)\b/i.test(sinComent(FH))) falla(G, FH, 0, "habla del horario de siempre, nunca de hoy ni de una fecha");
}
