// 16 dic (mandato «Comunidad») · La base de la Comunidad en vivo y de editar comentarios (sin pantallas todavía: las acciones y el canal).
// Editar un comentario: el autor sí (queda «Editado» y la versión anterior), otra persona no, un teléfono se rechaza con el motivo y no se guarda;
// «Ver ediciones» con las dos versiones (la de ahora primero). En vivo: dos navegadores; A comenta, edita y B vota, y a B le llega cada aviso
// sin recargar, solo con ids, qué pasó y cifras (nunca el texto ni el autor); una publicación nueva llega al muro de su ciudad; a C, que bloqueó
// a A, no le llega lo de A; sin sesión o con otra ciudad, 404. Crea sus datos ([c5vivo]) y los deja como estaban (estados: nada se borra).
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const MAN = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
const ACT = Object.fromEntries(Object.entries(MAN).map(([id, v]) => [v.exportedName, id]));
const accion = async (p, nombre, args) => {
  if (!ACT[nombre]) throw new Error('acción sin id en el build: ' + nombre);
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return await x.text(); }, [ACT[nombre], args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};
// El canal en vivo desde la página (como useComunidadVivo): junta lo que llega en window.__ev; window.__listo al conectarse.
const escuchar = (p, qs) => p.evaluate((qs) => { window.__ev = []; window.__listo = false; const s = new EventSource('/api/comunidad/vivo?' + qs);
  s.addEventListener('listo', () => { window.__listo = true; }); s.addEventListener('com', (e) => window.__ev.push(JSON.parse(e.data))); window.__es = s; }, qs);
const eventos = (p) => p.evaluate(() => window.__ev);
const llega = (p, f, ms) => espera(async () => (await eventos(p)).some(f), ms);
const estado = (p, qs) => p.evaluate(async (qs) => { const c = new AbortController(); const r = await fetch('/api/comunidad/vivo?' + qs, { signal: c.signal }); const st = r.status; c.abort(); return st; }, qs);
const TAG = '[c5vivo]';
const A = '5705550299', BB = '5705550288', C = '5705550122';
const CAMPOS = new Set(['k', 'p', 't', 'c', 'r', 'e', 'u', 'd', 's']);

(async () => {
  const RA = uid(A), RB = uid(BB), RC = uid(C), IDS = [RA, RB, RC];
  sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  for (const u of IDS) sql(`insert into community_profiles (user_id) values ('${u}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id in (${IDS.map((x) => `'${x}'`).join(', ')})`);
  sql(`update user_blocks set removed_at = now() where removed_at is null and user_id in (${IDS.map((x) => `'${x}'`).join(', ')}) and target_user_id in (${IDS.map((x) => `'${x}'`).join(', ')})`);
  sql(`update users set status = 'active', status_until = null where id in (${IDS.map((x) => `'${x}'`).join(', ')})`);
  const Q = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, publish_at, created_at) values ('hzl', 'user', '${RB}', 'publicacion', 'La feria del sábado en el parque, ¿quién va? ${TAG}', now() - interval '3 hours', now() - interval '3 hours') returning id`).split('\n')[0];

  const b = await chromium.launch(); const err = [];
  const pagina = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const ap = await pagina(); await entrar(ap, A);
  const bp = await pagina(); await entrar(bp, BB);
  const cp = await pagina(); await entrar(cp, C);
  const gp = await pagina(); await gp.goto(B + '/comunidad');
  for (const p of [ap, bp, cp]) await p.goto(B + '/comunidad/p/' + Q);

  try {
    // ── Quién abre el canal ──
    ok(await estado(gp, 'post=' + Q) === 404, 'sin sesión: el canal en vivo responde 404 (el invitado solo ve el resumen)');
    ok(await estado(bp, 'ciudad=aln') === 404, 'otra ciudad que la que el servidor dice que está viendo: 404');
    ok(await estado(bp, 'post=999999999999') === 404, 'una publicación que no existe (o que no puede ver): 404');

    // ── B escucha el hilo y el muro; C (que bloqueó a A) escucha el hilo ──
    sql(`insert into user_blocks (user_id, target_user_id, kind) values ('${RC}', '${RA}', 'block')`);
    await escuchar(bp, `post=${Q}&ciudad=hzl`); await escuchar(cp, `post=${Q}`);
    ok(await espera(() => bp.evaluate(() => window.__listo)) && await espera(() => cp.evaluate(() => window.__listo)), 'B y C conectados («listo» para traer lo perdido)');

    // ── A comenta: a B le llega sin recargar; a C no ──
    const r1 = await accion(ap, 'comComentar', [Q, { body: `Yo voy con mis hijos ${TAG}` }]);
    ok(r1?.ok === true && r1.id, 'A comenta (comComentar)');
    const CM = r1.id;
    ok(await llega(bp, (x) => x.k === 'cm' && x.c === CM && x.e === 'n' && x.p === Q), 'a B le llega «comentario nuevo» en vivo (cm · n) sin recargar');

    // ── Editar: el autor sí; otra persona no; un teléfono se rechaza ──
    const r2 = await accion(ap, 'comEditarCm', [CM, `Yo voy con mis hijos y mi mamá ${TAG}`]);
    ok(r2?.ok === true, 'A edita su comentario (comEditarCm)');
    ok(sql(`select edited_at is not null from com_comments where id = ${CM}`) === 't' && sql(`select count(*) from com_edits where target_kind = 'comment' and target_id = ${CM}`) === '1', 'queda «Editado» (edited_at) y la versión anterior en com_edits');
    ok(await llega(bp, (x) => x.k === 'cm' && x.c === CM && x.e === 'e'), 'a B le llega «comentario editado» en vivo (cm · e)');
    const r3 = await accion(bp, 'comEditarCm', [CM, `Lo cambio yo ${TAG}`]);
    ok(r3?.ok === false && sql(`select body from com_comments where id = ${CM}`).includes('mi mamá'), 'B no puede editar el comentario de A (nada cambió)');
    const r4 = await accion(ap, 'comEditarCm', [CM, `Llámame al 570 555 0123 ${TAG}`]);
    ok(r4?.ok === false && /teléfonos/.test(r4.msg?.es ?? '') && !sql(`select body from com_comments where id = ${CM}`).includes('0123'), 'editar con un teléfono → rechazado con el motivo (la misma revisión que comentar); no se guarda');

    // ── «Ver ediciones»: la ve cualquiera que vea el comentario; C (bloqueó a A) no ──
    const v = await accion(bp, 'comEdiciones', [CM]);
    ok(v?.ok === true && v.versiones.length === 2 && v.versiones[0].actual && v.versiones[0].body.includes('mi mamá') && v.versiones[1].body.includes('mis hijos ' + TAG), '«Ver ediciones»: dos versiones, la de ahora primero, con su hora');
    ok(Object.keys(v.versiones[0]).sort().join(',') === 'actual,at,body', '«Ver ediciones» trae solo texto y hora (nada de la persona)');
    const vc = await accion(cp, 'comEdiciones', [CM]);
    ok(vc?.ok === false, 'C bloqueó a A: tampoco ve sus ediciones');

    // ── Votos y publicación nueva en vivo ──
    const r5 = await accion(bp, 'comVotarCm', [CM, 1]);
    ok(r5?.ok === true, 'B vota el comentario de A');
    ok(await llega(bp, (x) => x.k === 'voto' && x.c === CM && x.u === 1 && x.s === 1), 'a B le llegan las cifras nuevas del comentario (voto · a favor 1, puntaje 1)');
    const P2 = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, topic, body) values ('hzl', 'user', '${RA}', 'pregunta', 'comida', '¿Alguien sabe a qué hora abre la biblioteca? ${TAG}') returning id`).split('\n')[0];
    ok(await llega(bp, (x) => x.k === 'pub' && x.p === P2 && x.t === 'pregunta'), 'una publicación nueva llega al muro de su ciudad (pub, para «N publicaciones nuevas · Ver»)');

    // ── Lo que llegó: solo ids, qué pasó y cifras; nada de C sobre A ──
    const todo = await eventos(bp);
    ok(todo.every((x) => Object.keys(x).every((k) => CAMPOS.has(k))) && !JSON.stringify(todo).includes(TAG) && !JSON.stringify(todo).includes(RA), 'ningún aviso lleva texto ni quién (lista cerrada de campos)');
    ok(!(await eventos(cp)).some((x) => x.c === CM), 'a C, que bloqueó a A, no le llegó nada del comentario de A');
    ok(err.length === 0, 'sin errores en las páginas' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    sql(`update user_blocks set removed_at = now() where removed_at is null and user_id = '${RC}' and target_user_id = '${RA}'`);
    sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    await b.close();
  }
  console.log(`\ncom5vivo: ${n} comprobaciones en verde`);
})().catch((e) => { console.error(e); process.exit(1); });
