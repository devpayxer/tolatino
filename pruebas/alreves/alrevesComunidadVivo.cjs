// Prueba al revés del guardián comunidadEnVivo (16 dic, mandato «Comunidad»: la Comunidad en vivo y editar comentarios con su historial).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([comunidadEnVivo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'comunidadEnVivo';
const M = 'packages/db/migrations/0476_comunidad_en_vivo.sql', M2 = 'packages/db/migrations/0481_comunidad_vivo_muro.sql', L = 'apps/web/lib/comunidad-vivo.ts', RV = 'apps/web/app/api/comunidad/vivo/route.ts',
  C = 'apps/web/lib/comunidad-vivo-cliente.ts', H = 'apps/web/lib/comunidad-hilo.ts', A = 'apps/web/app/(app)/comunidad/acciones.ts';
const casos = [
  // La ruta: sin sesión, sin la bienvenida, sin tope, la ciudad que pide el navegador, sin la regla del hilo, mandando el autor, sin filtrar bloqueos
  // ni «ya no lo ves», consultando la base.
  [G, RV, '  const u = await yo();\n  if (!u) return NO();', '  const u = (await yo()) ?? { id: "anon" };'],
  [G, RV, '  if (!(await enComunidad(u.id)).ok) return NO();\n', ''],
  [G, RV, 'dentroDelTope("com_vivo", u.id, 60, 600)', 'dentroDelTope("com_vivo", u.id, 3000, 600)'],
  [G, RV, 'setTimeout(fin, 10 * 60 * 1000)', 'setTimeout(fin, 24 * 60 * 60 * 1000)'],
  [G, RV, '  if (ciudad && ciudad !== (await ubicacion(u)).c.id) return NO();\n', '  void ubicacion;\n'],
  [G, RV, '  const acc = await accesoVivo(u.id, post);\n  if (!acc) return NO();', '  const acc = (await accesoVivo(u.id, null))!;'],
  [G, RV, '  if (x.k === "pub") return { k: x.k, p: x.p, t: x.t };', '  if (x.k === "pub") return { k: x.k, p: x.p, t: x.t, a: x.a };'],
  [G, RV, '(x.a && acc.ocultos.has(x.a)) || ', ''],
  [G, RV, '\n          || ((x.k === "cm" || x.k === "voto") && x.c && acc.ocultosCm.has(x.c))', ''],
  [G, RV, 'try { ctl.enqueue(enc.encode(`event: com\\ndata: ${JSON.stringify(publico(x))}\\n\\n`)); }', 'try { ctl.enqueue(enc.encode(`event: com\\ndata: ${JSON.stringify(x)}\\n\\n`)); }'],
  // La base: el texto o un dato de la persona en el aviso; un disparador quitado.
  [G, M2, "'e', e, 'a', new.author_user_id,", "'e', e, 'b', new.body, 'a', new.author_user_id,"], // la vigente (0481)
  [G, M, "'t', new.kind, 'a',", "'t', new.kind, 'n', (select first_name from users where id = new.author_user_id), 'a',"],
  [G, M, 'create trigger com_posts_vivo after insert on com_posts for each row execute function com_posts_vivo();', ''],
  [G, M, 'create trigger com_comments_vivo after insert or update of body, status on com_comments for each row execute function com_comments_vivo();', ''],
  // La escucha y el acceso: sin LISTEN; sin «ya no lo ves» de la publicación; sin bloqueos; leyendo el texto.
  [G, L, 'await c.query("listen comunidad");', 'await c.query("select 1");'],
  [G, L, "\n          and not exists (select 1 from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' and h.target_id = p.id)`", '`'],
  [G, L, 'where p.id = $2::bigint and p.publish_at <= now() and ${sinBloqueos("p.author_user_id", "$1")}', 'where p.id = $2::bigint and p.publish_at <= now()'],
  [G, L, "`select h.target_id::text as id from com_hidden_for h", "`select h.target_id::text as id, c.body from com_hidden_for h"],
  // El cliente: espera fija; preguntar cada N segundos.
  [G, C, '        espera = Math.min(espera * 2, 30000);', '        espera = 5000;'],
  [G, C, '  cb.current = o.on; lc.current = o.listo;', '  cb.current = o.on; lc.current = o.listo;\n  useEffect(() => { const t = setInterval(() => lc.current?.(), 5000); return () => clearInterval(t); }, []);'],
  // 17 dic · El muro en vivo (0481). Aviso sin ciudad o de otra ciudad que llega a un muro: la ruta sin «x.ci === ciudad»; el reparto al muro sin
  // ciudad o con el voto de un comentario; la base sin la ciudad (o con la de una publicación oculta) o con ciudad en el voto de un comentario.
  [G, RV, 'if (x.ci === ciudad && (x.k === "pub" ||', 'if ((x.k === "pub" ||'],
  [G, RV, 'x.k === "n" || (x.k === "voto" && x.c === null))) mandar(x); }));', 'x.k === "n" || x.k === "voto" || x.k === "cm")) mandar(x); }));'],
  [G, L, 'if (x.k === "voto" && x.ci && x.c === null) repartir(`c:${x.ci}`, x);', 'if (x.k === "voto") repartir(`c:${x.ci}`, x);'],
  [G, L, 'if (x.k === "cm" && x.ci && x.n != null && x.e !== "e") repartir(`c:${x.ci}`, { k: "n", ci: x.ci, p: x.p, n: x.n, a: x.a, pa: x.pa });', 'if (x.k === "cm" && x.ci) repartir(`c:${x.ci}`, x);'],
  [G, L, '    if (x.ci != null && !CIUDAD.test(String(x.ci))) return null;\n', ''],
  [G, M2, "    'ci', ci, 'n', n,", "    'n', n,"],
  [G, M2, "select case when p.status = 'visible' and p.publish_at <= now() then p.city_id end, p.comments_n,", 'select p.city_id, p.comments_n,'],
  [G, M2, "json_build_object('k', 'voto', 'ci', null,", "json_build_object('k', 'voto', 'ci', new.city_id,"],
  // De autor bloqueado o silenciado, o de una publicación que marcó «ya no lo ves»: no llega al muro.
  [G, RV, '((x.k === "cm" || x.k === "n") && x.pa && acc.ocultos.has(x.pa)) || ', ''],
  [G, RV, ' || acc.ocultosPub.has(x.p)', ''],
  [G, L, "    db().query<{ id: string }>(`select h.target_id::text as id from com_hidden_for h where h.user_id = $1 and h.target_kind = 'post' limit ${TOPE_OCULTOS}`, [viewer]),", "    Promise.resolve({ rows: [] as { id: string }[] }),"],
  // Nunca lleva texto: el comentario en el aviso de la base; el aviso «n» al navegador con más que la cifra (el comentario o quién).
  [G, M2, "'r', new.parent_id, 'e', e, 'a', new.author_user_id,", "'r', new.parent_id, 'e', e, 'b', new.body, 'a', new.author_user_id,"],
  [G, RV, 'if (x.k === "n") return { k: x.k, p: x.p, n: x.n };', 'if (x.k === "n") return { k: x.k, p: x.p, n: x.n, a: x.a };'],
  [G, RV, 'if (x.k === "n") return { k: x.k, p: x.p, n: x.n };', 'if (x.k === "n") return { k: x.k, p: x.p, n: x.n, c: x.pa };'],
  // Editar un comentario sin plazo: sin la comprobación del servidor, o con el plazo leído fuera de la consulta que bloquea.
  [G, H, '    if (!x.a_tiempo) { const m = await valor("com_editar_min"); return no(', '    if (false) { const m = await valor("com_editar_min"); return no('],
  [G, H, ', cm.created_at > now() - make_interval(mins => ${EDITAR}) as a_tiempo\n', ', true as a_tiempo\n'],
  // Editar: sin ser el autor; sin el filtro, la sanción o Confianza; sin guardar la versión anterior; «Ver ediciones» sin «ya no lo ves» ni bloqueos;
  // las acciones sin quien().
  [G, H, "where cm.id = $1::bigint and cm.author_user_id = $2 and cm.status = 'visible'", "where cm.id = $1::bigint and cm.status = 'visible'"],
  [G, H, '    const f = revisarComentario({ body, business: x.business_id });', '    const f = null as ReturnType<typeof revisarComentario>;'],
  [G, H, '    if (!ef.comentar) return noPuede(ef, { es: "comentar", en: "comment" });\n    if (body === x.body)', '    if (body === x.body)'],
  [G, H, "    const rv = await revisarAlEscribir(c, { kind: \"com_comment\", id, autor: userId, ciudad: x.city_id, texto: body });", '    const rv = { crisis: false };'],
  [G, H, "    await c.query(`insert into com_edits (target_kind, target_id, old_body) values ('comment', $1::bigint, $2)`, [id, x.body]);\n", ''],
  [G, H, "(h.target_kind = 'comment' and h.target_id = c.id) or ", ''],
  [G, H, '        and ${sinBloqueos("c.author_user_id", "$1")} and ${sinBloqueos("p.author_user_id", "$1")}\n        and not exists (select 1 from com_hidden_for h where h.user_id = $1\n', '        and not exists (select 1 from com_hidden_for h where h.user_id = $1\n'],
  [G, A, 'export async function comEditarCm(id: string, body: string) {\n  const q = await quien(); if (q.e) return q.e;', 'export async function comEditarCm(id: string, body: string) {\n  const q = { e: null, u: { id: String(id) } }; if (q.e) return q.e;'],
  [G, A, '  const q = await quien();\n  if (q.e) return q.e;\n  const v = await ediciones(', '  const q = { e: null, u: { id: "" } };\n  if (q.e) return q.e;\n  const v = await ediciones('],
];
let bien = 0, total = 0;
const correr = (g, env = {}) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe', env: { ...process.env, ...env } }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
