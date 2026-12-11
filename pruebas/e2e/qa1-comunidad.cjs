// QA1 · Comunidad recorrida como una persona (pruebas exploratorias, 11 dic). Cada fallo real que salió queda aquí:
// 1 · texto sin nada visible (espacios de ancho cero) no es una publicación ni un comentario (pantalla Y servidor: se llama la acción sin pasar por la pantalla)
// 2 · el contador dice el máximo (n / 1000), no solo el mínimo, y pegar de más no deja pasar de 1000
// 3 · «Puedes editarla hasta las 12:48 a.m.» sin doble punto (ES y EN)
// 4 · lo que se guarda con «Guardar» se ve en Mi cuenta › Guardados › Comunidad, se quita desde ahí, y lo oculto, borrado o de alguien bloqueado no sale
// 6 · con silencio o «bloquear publicación»: el aviso dice lo que sí puede, la fecha va en la zona de la ciudad y la caja de comentar se apaga
// 5 · lo ajeno no se edita ni se borra llamando la acción del servidor directamente (ni sin sesión)
// Crea sus propios datos (marcados [qa1]) y los deja borrados al terminar, así que se puede volver a correr.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
const TAG = '[qa1]';
const A = '5705550299', C = '5705550288';
const ZW = '​'.repeat(12);

(async () => {
  const RA = uid(A), RC = uid(C);
  for (const u of [RA, RC]) sql(`insert into community_profiles (user_id) values ('${u}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id in ('${RA}', '${RC}')`);
  sql(`update users set status = 'active', status_until = null where id in ('${RA}', '${RC}')`);
  sql(`update user_blocks set removed_at = now() where removed_at is null and (user_id in ('${RA}', '${RC}') or target_user_id in ('${RA}', '${RC}'))`);
  // Lo de corridas anteriores: borrado y fuera de los límites del día (publicaciones y comentarios cuentan por día).
  const fuera = () => { sql(`update com_posts set created_at = created_at - interval '2 days', publish_at = publish_at - interval '2 days' where author_user_id in ('${RA}', '${RC}') and created_at > now() - interval '20 hours'`);
    sql(`update com_comments set created_at = created_at - interval '2 days' where author_user_id in ('${RA}', '${RC}') and created_at > now() - interval '20 hours'`); };
  sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  sql(`delete from com_saves where user_id in ('${RA}', '${RC}') and post_id in (select id from com_posts where body like '%${TAG}%')`);
  fuera();
  const post = (cuerpo) => sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, publish_at, created_at) values ('hzl', 'user', '${RA}', 'publicacion', '${cuerpo} ${TAG}', now(), now()) returning id`).split('\n')[0];

  const b = await chromium.launch(); const err = [];
  const tel = async (n) => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
    p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|status of 404/.test(m.text())) err.push('console: ' + m.text()); }); await entrar(p, n); return p; };
  const esc = async (n) => { const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, n); return p; };
  // La llamada que la pantalla manda al servidor (acción de Next), para repetirla con otros datos o desde otra cuenta.
  const capturar = (p) => { const L = []; p.on('request', (r) => { if (r.method() === 'POST' && r.headers()['next-action']) L.push({ id: r.headers()['next-action'], body: r.postData(), url: r.url(), hdr: r.headers() }); }); return L; };
  const repetir = (p, cap, body) => p.evaluate(async ([cap, body]) => { const h = { ...cap.hdr }; delete h['content-length']; delete h.cookie; delete h.host; const r = await fetch(cap.url, { method: 'POST', headers: h, body }); return (await r.text()).replace(/\n/g, ' '); }, [cap, body]);

  // ── 1 · Texto invisible: ni publicación ni comentario ──
  const a = await tel(A); const capA = capturar(a);
  await a.goto(B + '/comunidad/nuevo?k=publicacion'); await a.locator('textarea').waitFor();
  const n0 = () => sql(`select count(*) from com_posts where author_user_id = '${RA}' and status = 'visible'`);
  let antes = n0();
  await a.locator('textarea').fill(ZW);
  await a.getByRole('button', { name: 'Publicar', exact: true }).last().click();
  ok(await contiene(a, 'Escribe al menos 10 letras.') && n0() === antes && /\/comunidad\/nuevo/.test(a.url()), 'doce espacios de ancho cero en la pantalla: «Escribe al menos 10 letras.» y nada se guarda');
  await a.locator('textarea').fill('Aviso con texto de verdad para el barrio ' + TAG);
  await a.getByRole('button', { name: 'Publicar', exact: true }).last().click();
  await a.waitForURL(/\/comunidad\/p\/\d+\?nueva=1/, { timeout: 15000 });
  const P1 = a.url().match(/\/p\/(\d+)/)[1];
  const pub = capA.filter((x) => /"body"/.test(x.body || '') && /publicacion/.test(x.body || '')).pop();
  ok(!!pub, 'se capturó la llamada de publicar');
  fuera(); antes = n0();
  const r1 = await repetir(a, pub, pub.body.replace(/Aviso con texto de verdad para el barrio \[qa1\]/, ZW));
  ok(/"ok":false/.test(r1) && /al menos 10/.test(r1) && n0() === antes, 'la misma llamada al servidor con solo ancho cero: rechazada («al menos 10»), nada se guarda');
  // un texto de verdad con un carácter invisible en medio sí cuenta por lo visible
  fuera();
  const r1b = await repetir(a, pub, pub.body.replace(/Aviso con texto de verdad para el barrio \[qa1\]/, 'Hola' + ZW));
  ok(/al menos 10/.test(r1b), 'diez letras no se completan con invisibles: «Hola» + 12 invisibles se rechaza');
  // comentario
  await a.goto(B + '/comunidad/p/' + P1); await a.getByLabel('Tu comentario').fill('Comentario normal de prueba ' + TAG);
  await a.getByRole('button', { name: 'Comentar', exact: true }).last().click(); await contiene(a, 'Comentario publicado.');
  const cm = capA.filter((x) => /"parent"/.test(x.body || '')).pop();
  ok(!!cm, 'se capturó la llamada de comentar');
  const c0 = () => sql(`select count(*) from com_comments where post_id = ${P1}`);
  const cAntes = c0();
  const r2 = await repetir(a, cm, cm.body.replace(/Comentario normal de prueba \[qa1\]/, ZW));
  ok(/"ok":false/.test(r2) && /Escribe algo/.test(r2) && c0() === cAntes, 'un comentario de solo ancho cero: rechazado («Escribe algo…»), nada se guarda');

  // ── 2 · El contador dice el máximo y pegar de más no pasa de 1000 ──
  await a.goto(B + '/comunidad/nuevo?k=publicacion'); await a.locator('textarea').waitFor();
  ok(await contiene(a, '0 / 10+'), 'vacío: el contador pide el mínimo («0 / 10+»)');
  await a.locator('textarea').fill('x'.repeat(30));
  ok(await contiene(a, '30 / 1000'), 'con 10 o más: el contador dice el máximo («30 / 1000»)');
  await a.locator('textarea').fill('y'.repeat(1500));
  ok(await contiene(a, '1000 / 1000') && (await a.locator('textarea').inputValue()).length === 1000, 'pegar 1500 letras: se queda en 1000 y el contador lo dice («1000 / 1000»)');
  await a.screenshot({ path: ENT.S + '/cap/qa1-contador-m.png' });

  // ── 3 · El plazo de edición, sin doble punto ──
  const P5 = post('Publicación para ver el plazo de edición');
  for (const idioma of ['es', 'en']) {
    await a.context().addCookies([{ name: 'tl_lang', value: idioma, url: B }]);
    await a.goto(B + '/comunidad/p/' + P5); await a.getByRole('button', { name: idioma === 'es' ? 'Opciones' : 'Options', exact: true }).first().click();
    const m = (await texto(a)).match(/(Puedes editarla hasta las|You can edit it until) .*?(?= (Borrar|Delete))/);
    ok(!!m && !/\.\./.test(m[0]), `plazo de edición (${idioma}) sin doble punto: «${m && m[0].trim()}»`);
  }
  await a.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);

  // ── 4 · Guardar → Mi cuenta › Guardados › Comunidad ──
  const P2 = post('Publicación que C va a guardar'), P3 = post('Publicación que C guarda y luego se oculta'), P4 = post('Publicación de alguien que C bloquea');
  const c = await tel(C);
  await c.goto(B + '/cuenta/guardados?f=pub'); await c.getByText('Comunidad ·').first().waitFor();
  ok(await contiene(c, 'Sin publicaciones guardadas'), 'sin guardadas: estado vacío con su texto y la puerta a la Comunidad');
  await c.screenshot({ path: ENT.S + '/cap/qa1-guardados-vacio-m.png' });
  for (const id of [P2, P3, P4]) {
    await c.goto(B + '/comunidad/p/' + id); await c.getByRole('button', { name: 'Guardar' }).first().click(); await contiene(c, 'Guardada en Mi cuenta.');
  }
  ok(Number(sql(`select count(*) from com_saves where user_id = '${RC}' and post_id in (${P2}, ${P3}, ${P4})`)) === 3, 'tres guardadas en la base');
  await c.goto(B + '/cuenta/guardados?f=pub'); await c.getByText('Publicación que C va a guardar').first().waitFor();
  ok(await contiene(c, 'Publicación que C guarda y luego se oculta') && await contiene(c, 'YARITZA A.'), 'Guardados › Comunidad lista lo guardado con su autora');
  await c.screenshot({ path: ENT.S + '/cap/qa1-guardados-m.png', fullPage: true });
  const ad = await esc(C); await ad.goto(B + '/cuenta/guardados?f=pub'); await ad.getByText('Publicación que C va a guardar').first().waitFor();
  ok(await ad.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'escritorio: sin scroll horizontal');
  const col = await ad.evaluate(() => { const ch = [...document.querySelectorAll('[role=button]')]; const ult = ch.find((e) => /^(Eventos|Events) ·/.test(e.innerText)); const pad = ult && ult.parentElement; return ult && { ult: ult.getBoundingClientRect().right, rail: pad.getBoundingClientRect().right, corta: pad.scrollWidth > pad.clientWidth + 1 }; });
  ok(!!col && col.ult <= col.rail + 1 && !col.corta, 'escritorio: todos los chips de Guardados se ven (el último, «Eventos», no queda cortado)'); await ad.screenshot({ path: ENT.S + '/cap/qa1-guardados-d.png', fullPage: true });
  // oculta por el equipo, borrada por la autora y de alguien bloqueado: no salen
  sql(`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_reason = 'prueba qa1', hidden_at = now() where id = ${P3}`);
  sql(`insert into user_blocks (user_id, target_user_id, kind) values ('${RC}', '${RA}', 'block') on conflict do nothing`);
  await c.goto(B + '/cuenta/guardados?f=pub'); await c.getByText('Comunidad ·').first().waitFor();
  const t = await texto(c);
  ok(!t.includes('Publicación que C guarda y luego se oculta') && !t.includes('Publicación de alguien que C bloquea') && !t.includes('Publicación que C va a guardar'), 'lo oculto y lo de una persona bloqueada no aparece en Guardados');
  sql(`update user_blocks set removed_at = now() where removed_at is null and user_id = '${RC}'`);
  await c.goto(B + '/cuenta/guardados?f=pub'); await c.getByText('Publicación que C va a guardar').first().waitFor();
  const fila = c.locator('text=Publicación que C va a guardar').first();
  ok(!!(await fila.count()), 'al quitar el bloqueo vuelve a salir');
  const gs = () => Number(sql(`select count(*) from com_saves where user_id = '${RC}'`)), g0 = gs();
  await c.getByRole('button', { name: 'Quitar' }).first().click(); await contiene(c, 'Publicación quitada de guardados.');
  ok(await espera(() => gs() === g0 - 1), '«Quitar» saca una de guardados (en la base) y la lista se actualiza');
  ok(await espera(async () => (await c.getByRole('button', { name: 'Quitar' }).count()) === 1), 'en la pantalla queda una sola');
  await c.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await c.goto(B + '/cuenta/guardados?f=pub');
  ok(await contiene(c, 'Community ·') && await espera(async () => (await c.getByRole('button', { name: 'Remove' }).count()) === 1), 'en inglés: la pestaña «Community» y su botón «Remove»');
  await c.context().addCookies([{ name: 'tl_lang', value: 'es', url: B }]);

  // ── 5 · Lo ajeno no se toca llamando al servidor directamente ──
  const capB = capturar(a);
  await a.goto(B + '/comunidad/p/' + P2); await a.waitForTimeout(800);
  await a.getByRole('button', { name: 'Opciones', exact: true }).first().click(); await a.getByText('Editar', { exact: true }).first().click();
  await a.waitForFunction(() => (document.querySelector('textarea')?.value || '').length > 5); await a.locator('textarea').fill('Texto editado por la autora de prueba ' + TAG); await a.getByRole('button', { name: 'Guardar cambios', exact: true }).last().click(); await a.waitForURL(/editada=1/);
  const ed = capB.filter((x) => /Texto editado por la autora/.test(x.body || '')).pop();
  await a.goto(B + '/comunidad/p/' + P2); await a.getByRole('button', { name: 'Opciones', exact: true }).first().click(); await a.getByText('Borrar', { exact: true }).first().click();
  await a.getByRole('button', { name: /^Borrar/ }).last().click(); await contiene(a, 'Publicación borrada.');
  const bo = capB.filter((x) => x.body === JSON.stringify([P2])).pop();
  sql(`update com_posts set status = 'visible', deleted_at = null where id = ${P2}`);
  ok(!!ed && !!bo, 'se capturaron las llamadas de editar y borrar' + (ed && bo ? '' : ' · ' + JSON.stringify(capB.map((x) => x.body.slice(0, 60)))));
  await c.goto(B + '/comunidad'); await c.waitForTimeout(600);
  const re = await repetir(c, ed, ed.body.replace('editado por la autora de prueba', 'HACKEADO'));
  const rb = await repetir(c, bo, bo.body);
  ok(/"ok":false/.test(re) && /"ok":false/.test(rb) && sql(`select status || ':' || (body like '%HACKEADO%') from com_posts where id = ${P2}`) === 'visible:false', 'otra cuenta llamando editar y borrar: rechazado y la publicación intacta');
  const g = await (await b.newContext()).newPage(); await g.goto(B + '/comunidad');
  const rg = await repetir(g, bo, bo.body);
  ok(/"entrar":true/.test(rg) && sql(`select status from com_posts where id = ${P2}`) === 'visible', 'sin sesión: «Entra para seguir.» y nada cambia');

  // ── 6 · Con silencio o «bloquear publicación»: el aviso dice lo que SÍ puede, la fecha va en la zona de la ciudad (no la del navegador) y la caja de comentar se apaga ──
  const Y = '5705550433', RY = uid(Y);
  sql(`insert into community_profiles (user_id) values ('${RY}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id = '${RY}'`);
  const fin = new Date(Date.now() + 5 * 86400000); fin.setUTCHours(2, 30, 0, 0); // 02:30 UTC = la noche anterior en Nueva York: en el navegador de Auckland ya es el día siguiente
  const diaNY = fin.toLocaleDateString('es-US', { day: 'numeric', month: 'long', timeZone: 'America/New_York' });
  const sancionar = (kind) => { sql(`update sanctions set lifted_at = now() where target_id = '${RY}' and lifted_at is null`);
    sql(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff, ends_at) values ('user', '${RY}', 'hzl', '${kind}', 'Prueba QA1', (select id from users where phone = '+15705550199'), '${fin.toISOString()}')`);
    sql(`update users set status = 'muted', status_until = '${fin.toISOString()}' where id = '${RY}'`); };
  const libre = () => { sql(`update sanctions set lifted_at = now() where target_id = '${RY}' and lifted_at is null`); sql(`update users set status = 'active', status_until = null where id = '${RY}'`); };
  const P6 = post('Publicación para ver las sanciones');
  for (const [kind, quedice, si] of [['mute7', 'No puedes publicar ni comentar', 'Puedes leer, votar y reportar.'], ['nopub', 'No puedes publicar', 'Puedes leer, comentar, votar, escribir mensajes y reportar.']]) {
    sancionar(kind);
    for (const movil of [true, false]) {
      const y = await (await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Pacific/Auckland' } : { viewport: { width: 1280, height: 800 }, timezoneId: 'Pacific/Auckland' })).newPage();
      y.on('pageerror', (e) => err.push(e.message)); await entrar(y, Y);
      await y.goto(B + '/comunidad/nuevo?k=publicacion'); await y.getByRole('alert').first().waitFor();
      const aviso = await texto(y);
      ok(aviso.includes(`${quedice} hasta el ${diaNY}: Prueba QA1.`) && aviso.includes(si), `${kind} ${movil ? 'teléfono' : 'escritorio'}, Publicar: «${quedice} hasta el ${diaNY}: Prueba QA1. ${si}» (fecha de Nueva York aunque el navegador esté en Auckland)`);
      ok(await y.getByRole('button', { name: 'Publicar', exact: true }).last().isDisabled(), `${kind}: Publicar apagado`);
      await y.goto(B + '/comunidad/p/' + P6); await y.waitForTimeout(800);
      const h = await texto(y);
      if (kind === 'mute7') {
        ok(h.includes(`${quedice} hasta el ${diaNY}: Prueba QA1.`) && h.includes(si) && await y.getByLabel('Tu comentario').count() === 0, `mute7 ${movil ? 'teléfono' : 'escritorio'}, hilo: el mismo aviso con la misma fecha y sin caja de comentar`);
        if (movil) await y.screenshot({ path: ENT.S + '/cap/qa1-silencio-hilo-m.png' }); else await y.screenshot({ path: ENT.S + '/cap/qa1-silencio-hilo-d.png' });
      } else {
        ok(await y.getByLabel('Tu comentario').count() > 0 && !h.includes('No puedes publicar'), `nopub ${movil ? 'teléfono' : 'escritorio'}, hilo: puede comentar y no hay aviso`);
      }
    }
  }
  // El servidor sigue negando igual, con la misma fecha (la acción de comentar llamada directamente)
  sancionar('mute7');
  const y2 = await (await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Pacific/Auckland' })).newPage(); await entrar(y2, Y); await y2.goto(B + '/comunidad');
  const rs = await repetir(y2, cm, cm.body.replace(/"\d+"/, `"${P6}"`).replace(/Comentario normal de prueba \[qa1\]/, 'Comentario que no debe pasar ' + TAG));
  ok(/"ok":false/.test(rs) && rs.includes(`hasta el ${diaNY}`) && sql(`select count(*) from com_comments where post_id = ${P6}`) === '0', `el servidor niega comentar con silencio y dice «hasta el ${diaNY}»`);
  // «Recomendar un negocio que no está»: el mismo aviso del servidor, con la fecha de la ciudad (no la del navegador de Auckland)
  await y2.goto(B + '/recomendar?q=colmado'); await y2.getByPlaceholder('Ej.: Pica Pollo La Vieja Fefa').fill('Colmado La Esquina Prueba'); await y2.getByText('Comida y Bebidas', { exact: true }).click();
  await y2.getByPlaceholder('Calle o dirección').fill('12 E Broad St'); await y2.getByText('Soy cliente', { exact: true }).click(); await y2.getByText('Enviar recomendación').click();
  await y2.getByText('No puedes publicar ni comentar hasta el').first().waitFor();
  ok((await texto(y2)).includes(`No puedes publicar ni comentar hasta el ${diaNY}: Prueba QA1. Puedes leer, votar y reportar.`), `Recomendar con silencio: el mismo aviso con la fecha de Nueva York («hasta el ${diaNY}»), no la del navegador`);
  await y2.screenshot({ path: ENT.S + '/cap/qa1-silencio-recomendar-m.png' });
  libre();

  // ── Deja todo como estaba ──
  sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()) where body like '%${TAG}%' and status <> 'deleted'`);
  sql(`delete from com_saves where user_id in ('${RA}', '${RC}') and post_id in (select id from com_posts where body like '%${TAG}%')`);
  sql(`update user_blocks set removed_at = now() where removed_at is null and user_id in ('${RA}', '${RC}')`);
  fuera();
  ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  await b.close(); console.log('OK qa1-comunidad');
})().catch((e) => { console.error(e); process.exit(1); });
