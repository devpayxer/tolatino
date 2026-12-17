// 16 dic (mandato «Comunidad») · La base de la Comunidad en vivo y de editar comentarios (sin pantallas todavía: las acciones y el canal).
// Editar un comentario: el autor sí (queda «Editado» y la versión anterior), otra persona no, un teléfono se rechaza con el motivo y no se guarda;
// «Ver ediciones» con las dos versiones (la de ahora primero). En vivo: dos navegadores; A comenta, edita y B vota, y a B le llega cada aviso
// sin recargar, solo con ids, qué pasó y cifras (nunca el texto ni el autor); una publicación nueva llega al muro de su ciudad; a C, que bloqueó
// a A, no le llega lo de A; sin sesión o con otra ciudad, 404. Crea sus datos ([c5vivo]) y los deja como estaban (estados: nada se borra).
// 17 dic · El muro en vivo (0481): A vota y comenta y B, en el muro, ve cambiar los números sin recargar y sin que se mueva el orden (el voto propio
// de A queda marcado); al muro solo llegan «voto» de la publicación y «n» (k, p, n), de su ciudad y sin lo de quien C bloqueó. La píldora
// «N publicaciones nuevas · Ver» flota a la vista aunque B haya bajado; «Ver» la sube con la nueva primero. Editar un comentario tiene plazo
// (com_editar_min): pasado, el servidor lo rechaza y el menú lo muestra apagado. Con CAPTURAS=<carpeta>, deja las capturas de la píldora.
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
const CAP = process.env.CAPTURAS || '';
const { norm } = require('../lib/sin-reloj.cjs'); // el orden de las tarjetas sin la hora ni las cifras que cambian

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
    ok(todo.every((x) => Object.keys(x).every((k) => CAMPOS.has(k) || (x.k === 'n' && k === 'n'))) && !JSON.stringify(todo).includes(TAG) && !JSON.stringify(todo).includes(RA), 'ningún aviso lleva texto ni quién (lista cerrada de campos)');
    ok(!(await eventos(cp)).some((x) => x.c === CM), 'a C, que bloqueó a A, no le llegó nada del comentario de A');

    // ── Desde la pantalla (16 dic): editar, «Ver ediciones», «Me gusta», «Respondiendo a», lo nuevo en vivo, el aviso del muro ──
    const ve = (p, t) => espera(async () => (await p.locator('body').innerText()).includes(t), 12000);
    await ap.reload(); await bp.reload(); await bp.waitForTimeout(1500);
    const fila = (p, t) => p.locator('[data-tl="FilaComentario"]').filter({ hasText: t }).first();
    await fila(ap, 'y mi mamá').getByRole('button', { name: 'Opciones del comentario' }).first().click();
    await ap.getByText('Editar comentario', { exact: true }).click();
    ok(await espera(async () => (await ap.getByLabel('Editar tu comentario').inputValue()).includes('y mi mamá')) && await ve(ap, 'Editando'), 'Editar: el texto pasa a la caja con «Editando · ✕»');
    await ap.getByLabel('Editar tu comentario').fill(`Llámame al 570 555 0123 ${TAG}`);
    await ap.getByRole('button', { name: 'Guardar cambios' }).click();
    ok(await ve(ap, 'teléfonos') && sql(`select body from com_comments where id = ${CM}`).includes('mi mamá'), 'editar con un teléfono: se muestra el motivo y no se guarda');
    await ap.getByLabel('Editar tu comentario').fill(`Yo voy con mis hijos, mi mamá y mi tía ${TAG}`);
    await ap.getByRole('button', { name: 'Guardar cambios' }).click();
    ok(await espera(() => sql(`select body from com_comments where id = ${CM}`).includes('mi tía')) && await ve(ap, 'Cambios guardados.'), 'editar desde la pantalla: se guarda y avisa «Cambios guardados.»');
    ok(await ve(bp, 'mi tía'), 'en vivo: a B se le actualiza el comentario editado sin recargar');
    await fila(bp, 'mi tía').getByRole('button', { name: 'Editado' }).click();
    ok(await ve(bp, 'VERSIÓN ACTUAL') && await ve(bp, 'ANTERIOR') && await ve(bp, 'ORIGINAL'), '«Ver ediciones» desde «Editado»: la hoja con la actual, la anterior y el original, visible para todos');
    await bp.getByRole('button', { name: 'Cerrar' }).first().click();
    await bp.reload(); await fila(bp, 'mi tía').waitFor();
    const mg = fila(bp, 'mi tía').getByRole('button', { name: 'Me gusta', exact: true }).first();
    ok(await mg.getAttribute('aria-pressed') === 'true', '«Me gusta»: el voto de B (+1) se ve marcado');
    ok(await fila(bp, 'mi tía').getByRole('button', { name: 'Votar en contra' }).count() === 0, 'sin voto en contra en comentarios');
    await mg.click(); ok(await espera(() => sql(`select up_n from com_comments where id = ${CM}`) === '0'), '«Me gusta»: otro toque lo quita');
    await mg.click(); ok(await espera(() => sql(`select up_n from com_comments where id = ${CM}`) === '1'), '«Me gusta»: un toque = voto a favor');
    ok(await espera(async () => (await ap.locator('[aria-label="1 Me gusta"]').count()) > 0, 12000), 'en vivo: A ve el «Me gusta» de B sin recargar');
    await bp.waitForTimeout(1500);
    const rN = await accion(cp, 'comComentar', [Q, { body: `Vecina nueva del hilo ${TAG}` }]);
    ok(rN?.ok === true, 'C comenta');
    ok(await ve(bp, '1 comentario nuevo · Ver') && !(await bp.locator('body').innerText()).includes('Vecina nueva del hilo'), '«Más relevantes»: aviso «1 comentario nuevo · Ver» y nada salta solo');
    await bp.getByRole('button', { name: /comentario nuevo · Ver/ }).click();
    ok(await ve(bp, 'Vecina nueva del hilo'), 'al tocar «Ver» entra el comentario nuevo');
    await fila(bp, 'Vecina nueva del hilo').getByRole('button', { name: 'Responder' }).first().click();
    ok(await ve(bp, 'Respondiendo a') && (await bp.getByLabel('Tu respuesta').inputValue()).startsWith('@'), 'Responder: «@Nombre» en la caja y la franja «Respondiendo a X · ✕»');
    await bp.getByRole('button', { name: 'No responder' }).click();
    ok(await espera(async () => !(await bp.locator('body').innerText()).includes('Respondiendo a')), '✕ cierra la franja');
    const bn = await bp.context().newPage(); await bn.goto(B + '/comunidad/p/' + Q + '?o=new'); await fila(bn, 'mi tía').waitFor(); await bn.waitForTimeout(2000);
    await accion(cp, 'comComentar', [Q, { body: `Otra vecina en recientes ${TAG}` }]);
    ok(await ve(bn, 'Otra vecina en recientes'), '«Más recientes»: el comentario nuevo aparece solo');
    await accion(cp, 'comBorrarCm', [rN.id]);
    ok(await espera(async () => !(await bn.locator('body').innerText()).includes('Vecina nueva del hilo'), 12000), 'en vivo: un comentario borrado se quita');
    await bn.close();
    const bw = await bp.context().newPage(); await bw.goto(B + '/comunidad'); await bw.waitForTimeout(2500);
    sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RA}', 'publicacion', 'Hoy hay música en la plaza ${TAG}')`);
    ok(await ve(bw, '1 publicación nueva · Ver') && !(await bw.locator('body').innerText()).includes('música en la plaza'), 'muro: aviso «1 publicación nueva · Ver» y nada salta solo');
    await bw.getByRole('button', { name: /publicación nueva · Ver/ }).click();
    ok(await ve(bw, 'música en la plaza'), 'muro: al tocar «Ver» entra lo nuevo arriba');
    await bw.close();

    // ── 17 dic · El canal del muro: votos de la publicación y la cifra de comentarios, de su ciudad, sin lo de quien C bloqueó ──
    await escuchar(bp, 'ciudad=hzl'); await escuchar(cp, 'ciudad=hzl');
    ok(await espera(() => bp.evaluate(() => window.__listo)) && await espera(() => cp.evaluate(() => window.__listo)), 'B y C escuchan el muro de su ciudad');
    const P5 = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RB}', 'publicacion', 'Alguien tiene escalera para prestar ${TAG}') returning id`).split('\n')[0];
    ok((await accion(ap, 'comVotar', [P5, 1]))?.ok === true, 'A vota la publicación de B');
    ok(await llega(bp, (x) => x.k === 'voto' && x.p === P5 && x.c === null && x.u === 1 && x.s === 1), 'al muro de B le llega el voto de la publicación (voto · a favor 1)');
    const r7 = await accion(ap, 'comComentar', [P5, { body: `Yo tengo una ${TAG}` }]);
    ok(r7?.ok === true, 'A comenta la publicación de B');
    ok(await llega(bp, (x) => x.k === 'n' && x.p === P5 && x.n === 1), 'al muro de B le llega la cifra de comentarios («n» · 1), no el comentario');
    ok(await llega(cp, (x) => x.k === 'voto' && x.p === P5), 'a C también le llega el voto de la publicación de B (no hay bloqueo con B)');
    ok((await accion(bp, 'comVotar', [P2, 1]))?.ok === true && await llega(bp, (x) => x.k === 'voto' && x.p === P2), 'B vota la pregunta de A y le llega al muro');
    ok((await accion(bp, 'comVotarCm', [r7.id, 1]))?.ok === true, 'B da «Me gusta» al comentario de A');
    const PO = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('alw', 'user', '${RB}', 'publicacion', 'En otra ciudad ${TAG}') returning id`).split('\n')[0];
    sql(`insert into com_comments (post_id, city_id, author_user_id, body) values (${PO}, 'alw', '${RA}', 'Comentario en otra ciudad ${TAG}')`);
    await bp.waitForTimeout(2500);
    const mb = await eventos(bp), mc = await eventos(cp);
    ok(!mb.some((x) => x.p === PO) && !mc.some((x) => x.p === PO), 'lo de otra ciudad no llega a este muro');
    ok(!mb.some((x) => x.k === 'voto' && x.c !== null) && !mb.some((x) => x.k === 'cm'), 'al muro nunca llega un comentario ni el voto de un comentario');
    ok(!mc.some((x) => x.k === 'n' && x.p === P5) && !mc.some((x) => x.p === P2), 'a C (bloqueó a A) no le llega la cifra del comentario de A ni nada de la publicación de A');
    ok(mb.filter((x) => x.k === 'n').every((x) => Object.keys(x).sort().join(',') === 'k,n,p') && [...mb, ...mc].every((x) => Object.keys(x).every((k) => CAMPOS.has(k) || (x.k === 'n' && k === 'n')))
      && !JSON.stringify([...mb, ...mc]).includes(TAG) && !JSON.stringify([...mb, ...mc]).includes(RA), 'los avisos del muro llevan solo ids y cifras («n»: k, p y n), nunca el texto ni quién');

    // ── 17 dic · Desde la pantalla: dos personas en el muro; A vota y comenta y B ve cambiar los números sin recargar y sin que se mueva nada ──
    const P6 = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RB}', 'publicacion', 'Se busca quien arregle bicicletas ${TAG}') returning id`).split('\n')[0];
    const bm = await bp.context().newPage(); bm.on('pageerror', (e) => err.push(e.message)); await bm.goto(B + '/comunidad?o=new');
    const am = await ap.context().newPage(); am.on('pageerror', (e) => err.push(e.message)); await am.goto(B + '/comunidad?o=new');
    const tarjeta = (p, t) => p.locator('[data-screen-label="Comunidad · publicación"]').filter({ hasText: t }).first();
    const puntaje = (p, t) => tarjeta(p, t).getByRole('button', { name: 'Votar a favor' }).locator('xpath=following-sibling::span[1]');
    const orden = async (p) => (await p.locator('[data-screen-label="Comunidad · publicación"]').evaluateAll((L) => L.map((x) => x.innerText || ''))).map((t) => norm(t).slice(0, 60)).join('|');
    await tarjeta(bm, 'arregle bicicletas').waitFor(); await tarjeta(am, 'arregle bicicletas').waitFor(); await bm.waitForTimeout(2500);
    const antes = await orden(bm);
    ok((await puntaje(bm, 'arregle bicicletas').innerText()) === '0', 'B ve la publicación nueva con 0 votos');
    await tarjeta(am, 'arregle bicicletas').getByRole('button', { name: 'Votar a favor' }).click();
    ok(await espera(async () => (await puntaje(bm, 'arregle bicicletas').innerText()) === '1', 12000), 'en vivo: A vota y en el muro de B el puntaje pasa a 1 sin recargar');
    await accion(cp, 'comVotar', [P6, 1]);
    ok(await espera(async () => (await puntaje(am, 'arregle bicicletas').innerText()) === '2', 12000), 'en vivo: C también vota y A ve 2 sin recargar');
    ok(/var\(--tl-action\)/.test(await puntaje(am, 'arregle bicicletas').getAttribute('style') ?? ''), 'el voto propio de A sigue marcado después del aviso (miVoto intacto)');
    await accion(ap, 'comComentar', [P6, { body: `Mi primo arregla bicicletas ${TAG}` }]);
    ok(await espera(async () => (await tarjeta(bm, 'arregle bicicletas').getByRole('button', { name: 'Comentarios' }).innerText()).trim() === '1', 12000), 'en vivo: A comenta y en el muro de B la cantidad de comentarios pasa a 1 sin recargar');
    ok((await orden(bm)) === antes, 'nada se movió de lugar en el muro de B');

    // ── 17 dic · La píldora «N publicaciones nuevas · Ver» flota a la vista aunque B haya bajado ──
    await bm.evaluate(() => window.scrollTo(0, 1400)); await bm.waitForTimeout(600);
    ok(await bm.evaluate(() => window.scrollY) > 600, 'B bajó por el muro');
    sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RA}', 'publicacion', 'Se perdió un perrito café cerca del parque ${TAG}')`);
    const pild = bm.getByRole('button', { name: /publicación nueva · Ver/ });
    ok(await espera(() => pild.isVisible(), 12000), 'llega la publicación nueva y sale la píldora');
    const caja = await pild.boundingBox(), enc = await bm.locator('[data-encabezado-app]').boundingBox();
    ok(!!caja && !!enc && caja.y >= enc.y + enc.height && caja.y + caja.height <= 844 - 68 && caja.height >= 44, `la píldora flota a la vista bajo el encabezado y sobre la barra de abajo aunque B bajó (y=${caja && Math.round(caja.y)}, alto ${caja && Math.round(caja.height)})`);
    if (CAP) await bm.screenshot({ path: `${CAP}/telefono-pildora.png` });
    await pild.click();
    ok(await espera(() => bm.evaluate(() => window.scrollY < 5), 8000), '«Ver» sube al principio');
    ok(await espera(async () => ((await bm.locator('[data-screen-label="Comunidad · publicación"]').first().innerText()) ?? '').includes('perrito café'), 8000), 'y la nueva queda primero');
    ok(await pild.count() === 0, 'la píldora se va al tocar «Ver»');
    if (CAP) {
      const dk = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); await entrar(dk, BB); await dk.goto(B + '/comunidad?o=new'); await dk.waitForTimeout(2500);
      await dk.evaluate(() => window.scrollTo(0, 1400)); await dk.waitForTimeout(500);
      sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body) values ('hzl', 'user', '${RA}', 'publicacion', 'Venta de garaje el domingo ${TAG}')`);
      ok(await espera(() => dk.getByRole('button', { name: /publicación nueva · Ver/ }).isVisible(), 12000), 'escritorio: la píldora flota a la vista a mitad del muro');
      await dk.screenshot({ path: `${CAP}/escritorio-pildora.png` });
      await dk.context().close();
    }
    await bm.close(); await am.close();

    // ── 17 dic · Editar un comentario tiene plazo (com_editar_min): fuera del plazo el servidor rechaza y el menú lo muestra apagado ──
    sql(`update com_comments set created_at = now() - interval '2 days' where id = ${CM}`);
    const r6 = await accion(ap, 'comEditarCm', [CM, `Ya es tarde para esto ${TAG}`]);
    ok(r6?.ok === false && /Ya no se puede editar/.test(r6.msg?.es ?? '') && !sql(`select body from com_comments where id = ${CM}`).includes('tarde para esto'), 'dos días después: el servidor rechaza editar («Ya no se puede editar») y nada cambia');
    await ap.reload(); await fila(ap, 'mi tía').waitFor();
    await fila(ap, 'mi tía').getByRole('button', { name: 'Opciones del comentario' }).first().click();
    const filaEd = ap.locator('[role="button"]').filter({ hasText: 'Editar comentario' }).first();
    ok(await espera(() => filaEd.isVisible()) && await filaEd.getAttribute('aria-disabled') === 'true' && await ve(ap, 'Ya no se puede editar'), 'el menú ya no deja editar: «Editar comentario» apagado con «Ya no se puede editar»');
    await filaEd.dispatchEvent('click'); await ap.waitForTimeout(400); // apagado: Playwright no lo toca con click(); el toque igual llega
    ok(!(await ap.locator('body').innerText()).includes('Editando'), 'tocarlo no abre la edición');
    ok(err.length === 0, 'sin errores en las páginas' + (err.length ? ': ' + err.join(' | ') : ''));
  } finally {
    sql(`update user_blocks set removed_at = now() where removed_at is null and user_id = '${RC}' and target_user_id = '${RA}'`);
    sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
    await b.close();
  }
  console.log(`\ncom5vivo: ${n} comprobaciones en verde`);
})().catch((e) => { console.error(e); process.exit(1); });
