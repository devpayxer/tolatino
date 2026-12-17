// 16 dic (mandato «Comunidad») · Guardián comunidadEnVivo: la Comunidad en vivo y la edición de comentarios (permisos y datos personales, CE: nace con
// su guardián y su «al revés»). La clase: un canal en vivo que le cuenta a alguien más de lo que ve la pantalla (el texto, quién, algo de una persona
// con quien hay un bloqueo, un hilo que no puede abrir) o que pregunta cada N segundos; y una edición que se salta la revisión de un comentario nuevo
// o que borra lo que decía antes. Reglas:
//   - La base (0476): los disparadores com_posts_vivo, com_comments_vivo y com_votos_vivo avisan por NOTIFY 'comunidad' sin el texto ni datos de la
//     persona (el autor va solo como id, para filtrar en el servidor); los cuatro disparadores existen.
//   - lib/comunidad-vivo.ts: UNA conexión por proceso con LISTEN comunidad; accesoVivo con la regla del hilo (sinBloqueos, com_hidden_for, publicada,
//     visible u oculta solo para su autor) y sin leer el texto de nada.
//   - La ruta (app/api/comunidad/vivo/route.ts): sesión + bienvenida (enComunidad), tope por persona, la ciudad que el servidor dice (ubicacion),
//     accesoVivo; no consulta la base ni manda el autor: lo que sale pasa por publico() con su lista cerrada de campos; filtra ocultos y ocultosCm.
//   - El cliente (lib/comunidad-vivo-cliente.ts): EventSource con espera creciente, sin intervalos.
//   - Editar (lib/comunidad-hilo.ts › editarComentario): solo el autor y visible, revisarComentario + efectoSancion + revisarAlEscribir, la versión
//     anterior en com_edits ('comment') y edited_at; «Ver ediciones» (ediciones) con sinBloqueos y com_hidden_for; las dos acciones piden quien().
//   - 17 dic (0481, el muro en vivo): los avisos de comentarios y de votos de la publicación llevan la ciudad de la publicación; los votos de un
//     comentario, ninguna. El reparto al muro (c:<ciudad>) es SOLO la publicación nueva, el voto de la publicación y la cifra «n» (publicación y
//     cantidad, nunca el comentario); la ruta lo manda solo si es de SU ciudad, y no si quien publicó o comentó tiene un bloqueo o silencio con la
//     persona, ni de una publicación que marcó «ya no lo ves» (accesoVivo › ocultosPub).
//   - 17 dic · Editar un comentario tiene plazo: com_editar_min de Configuración (el de las publicaciones), decidido por la base con la fila bloqueada.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesComunidadVivo.cjs.
const G = "comunidadEnVivo";
export const NOMBRE = G;

export function comunidadEnVivo({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const MIG = "packages/db/migrations/0476_comunidad_en_vivo.sql", L = "apps/web/lib/comunidad-vivo.ts", R = "apps/web/app/api/comunidad/vivo/route.ts",
    C = "apps/web/lib/comunidad-vivo-cliente.ts", H = "apps/web/lib/comunidad-hilo.ts", A = "apps/web/app/(app)/comunidad/acciones.ts";
  for (const f of [MIG, L, R, C, H, A]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la Comunidad en vivo o de editar comentarios");

  // (1) La base: avisos sin texto ni datos de la persona, y sus disparadores.
  const PROHIBIDO = /new\.(body|old_body|looking_for|poll_options|source_url|source_name|lang)\b|'(body|texto|nombre|name|phone|email)'|first_name|last_name|\bphone\b|\bemail\b/;
  for (const fn of ["com_posts_vivo", "com_comments_vivo", "com_votos_vivo"]) {
    const b = ultimaFn(fn);
    if (!b || !/pg_notify\('comunidad'/.test(b)) { falla(G, "packages/db/migrations", 0, `falta el aviso en vivo ${fn} (NOTIFY 'comunidad')`); continue; }
    // 17 dic · Todas las versiones de la función (0476, 0481…), no solo la última: ninguna puede haber llevado texto ni datos de la persona.
    const todas = readdirSync("packages/db/migrations").filter((x) => x.endsWith(".sql")).sort().flatMap((x) => [...readFileSync(`packages/db/migrations/${x}`, "utf8").matchAll(new RegExp(`create or replace function ${fn}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"))].map((m) => m[1]));
    const avisos = [b, ...todas].flatMap((t) => [...t.matchAll(/pg_notify\('comunidad',([\s\S]*?)::text\)/g)].map((m) => m[1])).join("\n");
    if (PROHIBIDO.test(avisos)) falla(G, "packages/db/migrations", 0, `${fn}: el aviso en vivo lleva texto o datos de la persona (solo ids, qué pasó y cifras públicas)`);
  }
  // 17 dic (0481) · La ciudad en los avisos de comentarios y de votos de la publicación (para el muro); el voto de un comentario sin ciudad.
  const cmv = ultimaFn("com_comments_vivo"), vv = ultimaFn("com_votos_vivo");
  if (!/'ci', ci\b/.test(cmv) || !/case when p\.status = 'visible' and p\.publish_at <= now\(\) then p\.city_id end, p\.comments_n/.test(cmv) || !/'n', n\b/.test(cmv))
    falla(G, "packages/db/migrations", 0, "com_comments_vivo: el aviso lleva la ciudad de la publicación solo si está visible y publicada, y su cantidad de comentarios (comments_n)");
  const vRamas = vv.split(/\n\s*else\n/);
  if (vRamas.length !== 2 || !/'ci', new\.city_id/.test(vRamas[0]) || !/'ci', null/.test(vRamas[1])) falla(G, "packages/db/migrations", 0, "com_votos_vivo: el voto de la publicación lleva su ciudad y el de un comentario ninguna (no va al muro)");
  const mig = readdirSync("packages/db/migrations").filter((x) => x.endsWith(".sql")).sort().map((x) => readFileSync(`packages/db/migrations/${x}`, "utf8").replace(/--[^\n]*/g, "")).join("\n");
  for (const re of [/create trigger com_posts_vivo after insert on com_posts for each row execute function com_posts_vivo\(\)/,
    /create trigger com_comments_vivo after insert or update of body, status on com_comments for each row execute function com_comments_vivo\(\)/,
    /create trigger com_posts_votos_vivo after update of up_n, down_n on com_posts/, /create trigger com_comments_votos_vivo after update of up_n, down_n on com_comments/])
    if (!re.test(mig)) falla(G, MIG, 0, `falta un disparador del aviso en vivo (${re.source.slice(15, 60)}…)`);

  // (2) La escucha y el acceso.
  const l = sinComent(L);
  if (!/c\.query\("listen comunidad"\)/.test(l)) falla(G, L, 0, "una conexión por proceso con LISTEN comunidad");
  const ac = l.slice(l.indexOf("export async function accesoVivo("));
  if (!/sinBloqueos\("p\.author_user_id", "\$1"\)/.test(ac) || !/h\.target_kind = 'post' and h\.target_id = p\.id/.test(ac) || !/p\.publish_at <= now\(\)/.test(ac) || !/p\.status = 'visible' or \(p\.status = 'hidden' and p\.author_user_id = \$1\)/.test(ac))
    falla(G, L, 0, "accesoVivo no exige la regla del hilo (publicada, visible u oculta solo para su autor, sin bloqueos, sin «ya no lo ves»)");
  if (!/ub\.user_id = \$1/.test(ac) || !/ub\.kind = 'block' and ub\.target_user_id = \$1/.test(ac) || !/h\.target_kind = 'comment'/.test(ac)) falla(G, L, 0, "accesoVivo no junta a quién esconder (bloqueos y silencios, «ya no lo ves» de comentarios)");
  if (/\b(body|old_body|first_name|last_name|phone|email)\b/.test(ac)) falla(G, L, 0, "accesoVivo lee texto o datos de personas: solo ids");
  if (!/from com_hidden_for h where h\.user_id = \$1 and h\.target_kind = 'post' limit/.test(ac) || !/ocultosPub: new Set\(/.test(ac)) falla(G, L, 0, "accesoVivo no junta las publicaciones que marcó «ya no lo ves» (ocultosPub)");
  // 17 dic · Al muro de una ciudad (c:<ciudad>) solo: la publicación nueva, el voto de la publicación y la cifra «n» sin el comentario.
  const alMuro = [...l.matchAll(/repartir\(`c:\$\{x\.ci\}`, ([^;]*?)\);/g)].map((m) => m[0]);
  const MURO_OK = new Set(['repartir(`c:${x.ci}`, x);', 'repartir(`c:${x.ci}`, { k: "n", ci: x.ci, p: x.p, n: x.n, a: x.a, pa: x.pa });']);
  if (alMuro.length !== 3 || alMuro.some((x) => !MURO_OK.has(x)) || !/if \(x\.k === "pub"\) return repartir\(`c:\$\{x\.ci\}`, x\);/.test(l)
    || !/if \(x\.k === "voto" && x\.ci && x\.c === null\) repartir\(`c:\$\{x\.ci\}`, x\);/.test(l) || !/if \(x\.k === "cm" && x\.ci && x\.n != null && x\.e !== "e"\) repartir\(`c:\$\{x\.ci\}`, \{ k: "n"/.test(l))
    falla(G, L, 0, "al muro de una ciudad solo va la publicación nueva, el voto de la publicación y la cifra «n» (nunca un comentario ni el voto de un comentario)");
  if (!/if \(x\.ci != null && !CIUDAD\.test\(String\(x\.ci\)\)\) return null;/.test(l)) falla(G, L, 0, "la ciudad del aviso se valida antes de repartir");

  // (3) La ruta: quién puede abrirla y qué sale.
  const r = sinComent(R);
  if (!/const u = await yo\(\);\n  if \(!u\) return NO\(\);\n  if \(!\(await enComunidad\(u\.id\)\)\.ok\) return NO\(\);/.test(r)) falla(G, R, 0, "la ruta en vivo pide sesión y la bienvenida de la Comunidad (el invitado no la abre)");
  // 16 dic (revisión) · Conexiones nuevas acotadas en una ventana tan larga como la vida de cada una: así también se acotan las ABIERTAS a la vez.
  // 17 dic · 12 era poco: quien abre más de 12 publicaciones en 10 min perdía el en vivo (com5a en el CI). El tope va de 1 a 60.
  const tv = /dentroDelTope\("com_vivo", u\.id, (\d+), 600\)/.exec(r);
  if (!tv || +tv[1] < 1 || +tv[1] > 60 || !/setTimeout\(fin, 10 \* 60 \* 1000\)/.test(r)) falla(G, R, 0, "sin tope de conexiones por persona (hasta 60 nuevas cada 10 min y cada una cierra a los 10 min)");
  if (!/if \(ciudad && ciudad !== \(await ubicacion\(u\)\)\.c\.id\) return NO\(\);/.test(r)) falla(G, R, 0, "el muro en vivo solo de la ciudad que el servidor dice que está viendo");
  if (!/const acc = await accesoVivo\(u\.id, post\);\n  if \(!acc\) return NO\(\);/.test(r)) falla(G, R, 0, "el hilo en vivo sin la regla de acceso del hilo (accesoVivo)");
  if (!/acc\.ocultos\.has\(x\.a\)/.test(r) || !/acc\.ocultosCm\.has\(x\.c\)/.test(r)) falla(G, R, 0, "reparte lo de personas con bloqueo o silencio, o comentarios que marcó «ya no lo ves»");
  // 17 dic · El muro: solo de SU ciudad y solo pub, n y el voto de la publicación; sin lo de quien publicó con bloqueo ni lo que marcó «ya no lo ves».
  if (!/escucharComunidad\(`c:\$\{ciudad\}`, \(x\) => \{ if \(x\.ci === ciudad && \(x\.k === "pub" \|\| x\.k === "n" \|\| \(x\.k === "voto" && x\.c === null\)\)\) mandar\(x\); \}\)/.test(r))
    falla(G, R, 0, "el muro en vivo manda solo lo de su ciudad (x.ci === ciudad) y solo la publicación nueva, «n» y el voto de la publicación");
  if (!/escucharComunidad\(`p:\$\{post\}`, \(x\) => \{ if \(\(x\.k === "cm" \|\| x\.k === "voto"\) && x\.p === post\) mandar\(x\); \}\)/.test(r)) falla(G, R, 0, "el hilo en vivo manda solo cm y voto de esa publicación");
  if (!/\(\(x\.k === "cm" \|\| x\.k === "n"\) && x\.pa && acc\.ocultos\.has\(x\.pa\)\)/.test(r) || !/acc\.ocultosPub\.has\(x\.p\)/.test(r)) falla(G, R, 0, "el muro reparte lo de una publicación de alguien con bloqueo o silencio, o que marcó «ya no lo ves»");
  if (/\bselect\b|\bdb\(\)|\bbody\b|\btexto\b|first_name|\bnombre\b/i.test(r)) falla(G, R, 0, "la ruta en vivo consulta la base o lleva texto: solo qué cambió");
  if (!/JSON\.stringify\(publico\(x\)\)/.test(r) || (r.match(/JSON\.stringify\(/g) ?? []).length !== 1) falla(G, R, 0, "lo que sale al navegador pasa solo por publico()");
  const pb = /function publico\(x: AvisoCom\) \{([\s\S]*?)\n\}/.exec(r)?.[1] ?? "";
  const CAMPOS = new Set(["k", "p", "t", "c", "r", "e", "u", "d", "s"]);
  // 17 dic · «n» (la cantidad de comentarios) sale SOLO en el aviso «n», y ese aviso lleva exactamente k, p y n.
  const RET_N = 'if (x.k === "n") return { k: x.k, p: x.p, n: x.n };';
  if ((pb.match(/x\.k === "n"/g) ?? []).length !== 1 || !pb.includes(RET_N)) falla(G, R, 0, "el aviso «n» al navegador lleva exactamente k, p y n");
  for (const m of pb.replace(RET_N, "").matchAll(/return \{([^}]*)\}/g)) for (const par of m[1].split(",")) { const k = par.split(":")[0].trim(); if (k && !CAMPOS.has(k)) falla(G, R, 0, `el aviso al navegador lleva «${k}» (lista cerrada: ${[...CAMPOS].join(", ")})`); }
  if (!pb) falla(G, R, 0, "falta publico(): la lista cerrada de lo que sale al navegador");

  // (4) El cliente: en vivo, nunca preguntando.
  const c = sinComent(C);
  if (!/new EventSource\(`\/api\/comunidad\/vivo\?/.test(c) || !/espera = Math\.min\(espera \* 2, 30000\)/.test(c)) falla(G, C, 0, "EventSource a /api/comunidad/vivo con espera creciente al reconectar");
  if (/setInterval\(/.test(c)) falla(G, C, 0, "un intervalo fijo: la Comunidad es en vivo");

  // (5) Editar un comentario y «Ver ediciones».
  const h = sinComent(H), ed = h.slice(h.indexOf("export async function editarComentario("), h.indexOf("export async function ediciones(")), ve = h.slice(h.indexOf("export async function ediciones("));
  if (!ed || !/cm\.author_user_id = \$2 and cm\.status = 'visible' and p\.status = 'visible' for update of cm/.test(ed)) falla(G, H, 0, "editar: solo el autor, el comentario visible en una publicación visible");
  if (!/revisarComentario\(\{ body, business: x\.business_id \}\)/.test(ed) || !/efectoSancion\(c, userId\)/.test(ed) || !/if \(!ef\.comentar\)/.test(ed) || !/revisarAlEscribir\(c, \{ kind: "com_comment"/.test(ed))
    falla(G, H, 0, "editar se salta la revisión de un comentario nuevo (filtro, sanción y cuenta, Confianza)");
  // 17 dic · El plazo para editar: com_editar_min (Configuración), decidido por la base en la consulta que bloquea el comentario.
  if (!/const EDITAR = cfgSql\("com_editar_min"\);/.test(h) || !/cm\.created_at > now\(\) - make_interval\(mins => \$\{EDITAR\}\) as a_tiempo\n\s*from com_comments cm join com_posts p on p\.id = cm\.post_id/.test(ed)
    || !/if \(!x\.a_tiempo\) \{ const m = await valor\("com_editar_min"\); return no\(/.test(ed)) falla(G, H, 0, "editar un comentario sin plazo: com_editar_min de Configuración, decidido por la base con la fila bloqueada");
  if (!/insert into com_edits \(target_kind, target_id, old_body\) values \('comment', \$1::bigint, \$2\)/.test(ed) || !/edited_at = now\(\)/.test(ed)) falla(G, H, 0, "editar sin guardar la versión anterior (com_edits) o sin marcar «Editado»");
  if (!/sinBloqueos\("c\.author_user_id", "\$1"\)/.test(ve) || !/sinBloqueos\("p\.author_user_id", "\$1"\)/.test(ve) || !/h\.target_kind = 'comment' and h\.target_id = c\.id/.test(ve) || !/c\.status = 'visible'/.test(ve))
    falla(G, H, 0, "«Ver ediciones» sin la regla del hilo (visible, sin bloqueos, sin «ya no lo ves»)");
  const a = sinComent(A);
  for (const fn of ["comEditarCm", "comEdiciones"]) { const i = a.indexOf(`export async function ${fn}(`), j = a.indexOf("\nexport ", i + 1); if (i < 0 || !/const q = await quien\(\);/.test(a.slice(i, j < 0 ? undefined : j))) falla(G, A, 0, `${fn} sin quien() (sesión, mismo origen y bienvenida)`); }
}
