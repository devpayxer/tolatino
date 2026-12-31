// Entrar al panel sin enlace (27 dic): quien tiene negocio entra con su teléfono y cae en su panel; el avatar abre su menú, «Mi negocio» sale en la barra de
//   la computadora, Mi cuenta lo pone de primero y del panel se vuelve a la app. Quien no tiene negocio no ve nada nuevo. Con varios negocios, con alguien del equipo
//   (sus partes o ninguna), viniendo de un lugar con ?volver, en inglés y con el rótulo de cada app.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/entrada-panel.cjs
const { hidratado } = require('../lib/hidratado.cjs'); // un clic antes de que React conecte la página se pierde
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { chromium } = require('playwright');
const P = panelAcciones(), { q1 } = P, B = ENT.B, TEL = { width: 390, height: 844 }, PC = { width: 1280, height: 900 };
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 400))); };
const via = (p) => new URL(p.url()).pathname;
const llega = (p, re) => p.waitForURL((u) => re.test(new URL(u).pathname), { timeout: 20000 }).then(() => true, () => false);
(async () => {
  const negs = []; let br;
  try {
    const [dueno, varios, cajero, sinPartes, vecina] = await Promise.all(['Dora', 'Vera', 'Caro', 'Sara', 'Nora'].map((n) => P.persona(n)));
    const uno = (await P.negocio('NEG-FOOD', dueno, 'Fonda Entrada')).id, a = (await P.negocio('NEG-FOOD', varios, 'Entrada Uno')).id, b = await P.negocio('NEG-BELL', varios, 'Entrada Dos'); negs.push(uno, a, b.id);
    await q1(`update businesses set modules_on = '{menu,pedidos}' where id = $1 returning id`, [uno]);
    await q1(`update business_members set panel_visto_at = now() where id = $1 returning id`, [b.miembro]); // el último que abrió
    await P.equipoCon(uno, cajero, ['ord', 'dlv'], 'Caro'); await P.equipoCon(uno, sinPartes, [], 'Sara');
    const tel = async (u) => (await q1(`select right(phone, 10) as t from users where id = $1`, [u])).t;
    br = await chromium.launch();
    // El camino real: teléfono, código y a su sitio.
    const entra = async (u, extra = '', o = {}) => {
      const cx = await br.newContext({ viewport: TEL, isMobile: true, hasTouch: true, ...o }), p = await cx.newPage(); await p.goto(`${B}/entrar${extra}`);
      await (await hidratado(p.getByLabel('Tu teléfono'))).fill(await tel(u)); await p.getByText('Enviarme el código', { exact: true }).click();
      await p.getByLabel('Código').fill(await p.locator('[data-modo-pruebas] b').innerText()); await p.getByRole('button', { name: 'Verificar', exact: true }).click({ timeout: 4000 }).catch(() => undefined);
      return { cx, p };
    };
    const como = async (u, vp, ruta, lang) => {
      const cx = await br.newContext({ viewport: vp, isMobile: vp === TEL, hasTouch: vp === TEL }); await cx.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: B }, ...(lang ? [{ name: 'tl_lang', value: lang, url: B }] : [])]);
      const p = await cx.newPage(); p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message)); await p.goto(B + ruta); return { cx, p };
    };
    const avatar = async (p, n = 'Mi cuenta') => (await hidratado(p.getByRole('button', { name: n, exact: true }).filter({ visible: true }).first())).click();

    // La barra de computadora se pinta ya en el navegador: se espera a su botón antes de contarlo.
    const enBarra = (p, n) => p.getByRole('button', { name: n, exact: true }).first().waitFor({ timeout: 15000 }).catch(() => undefined);

    console.log('1 · Al entrar');
    for (const [q, u, extra, re] of [['con un negocio, a su panel', dueno, '', new RegExp(`^/panel/${uno}$`)], ['con varios, al último que abrió', varios, '', new RegExp(`^/panel/${b.id}$`)],
      ['alguien del equipo, a la parte que puede abrir', cajero, '', new RegExp(`^/panel/${uno}/hoy$`)], ['del equipo sin ninguna parte del panel, a Mi cuenta', sinPartes, '', /^\/cuenta$/], ['sin negocio, a Mi cuenta', vecina, '', /^\/cuenta$/]]) {
      const { cx, p } = await entra(u, extra); ok(await llega(p, re), q, via(p)); await cx.close();
    }
    { const { cx, p } = await br.newContext({ viewport: TEL }).then(async (cx) => { await cx.addCookies([{ name: 'tl_s', value: await P.sesion(dueno), url: B }]); return { cx, p: await cx.newPage() }; });
      await p.goto(`${B}/entrar?volver=${encodeURIComponent('/cuenta/pedidos')}`); ok(await llega(p, /^\/cuenta\/pedidos$/), 'quien venía de otro lugar vuelve a ese lugar, no al panel', via(p)); await p.goto(`${B}/entrar`); ok(await llega(p, new RegExp(`^/panel/${uno}$`)), 'con la sesión abierta, «Entrar» también lleva al panel', via(p)); await cx.close(); }

    console.log('2 · El avatar y la barra');
    for (const [ap, vp] of [['teléfono', TEL], ['computadora', PC]]) {
      let z = await como(dueno, vp, '/'); await avatar(z.p); const h = z.p.getByRole('dialog', { name: 'Tu negocio' }); await h.waitFor(); const t = await h.innerText();
      ok(/Fonda Entrada/.test(t) && /Mi cuenta/.test(t) && /Cerrar sesión/.test(t), `${ap}: el avatar abre su negocio, Mi cuenta y Cerrar sesión`, t);
      await h.getByRole('button', { name: 'Cerrar', exact: true }).click(); ok(await h.count() === 0 && via(z.p) === '/', `${ap}: la X lo cierra`);
      if (vp === PC) { await avatar(z.p); await h.waitFor(); await z.p.keyboard.press('Escape'); await h.waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined); ok(await h.count() === 0, `${ap}: Escape también lo cierra`); }
      await avatar(z.p); await h.getByText('Fonda Entrada').click(); ok(await llega(z.p, new RegExp(`^/panel/${uno}$`)), `${ap}: tocar el negocio abre el panel`, via(z.p));
      await (await hidratado(z.p.getByRole('button', { name: /Fonda Entrada/ }).filter({ visible: true }).first())).click(); await z.p.getByText('Usar To’Latino como vecino').click(); ok(await llega(z.p, /^\/$/), `${ap}: del panel se vuelve a la app`, via(z.p));
      await avatar(z.p); await h.getByText('Cerrar sesión').click(); await z.p.getByRole('dialog', { name: '¿Cerrar sesión?' }).getByRole('button', { name: 'Cancelar' }).click(); ok(await h.isVisible(), `${ap}: cerrar sesión pregunta antes, y Cancelar no la cierra`);
      await h.getByText('Cerrar sesión').click(); await z.p.getByRole('dialog', { name: '¿Cerrar sesión?' }).getByRole('button', { name: 'Cerrar sesión' }).click(); ok(await llega(z.p, /^\/entrar$/), `${ap}: cierra la sesión de verdad`, via(z.p));
      ok(!z.p.errores.length, `${ap}: sin errores en la página`, z.p.errores); await z.cx.close();
      z = await como(varios, vp, '/'); await avatar(z.p); const v = await z.p.getByRole('dialog', { name: 'Tus negocios' }).innerText(); ok(v.indexOf('Entrada Dos') >= 0 && v.indexOf('Entrada Dos') < v.indexOf('Entrada Uno'), `${ap}: con varios salen todos, primero el último que abrió`, v); await z.cx.close();
      z = await como(cajero, vp, '/'); await avatar(z.p); ok(/ABRIR EL PANEL · EQUIPO/.test(await z.p.getByRole('dialog', { name: 'Tu negocio' }).innerText()), `${ap}: a alguien del equipo le dice que es de su equipo`); await z.cx.close();
      for (const [q, u] of [['sin negocio', vecina], ['del equipo sin partes', sinPartes]]) { z = await como(u, vp, '/'); await avatar(z.p); ok(await llega(z.p, /^\/cuenta$/), `${ap}: ${q}, el avatar va directo a Mi cuenta`, via(z.p)); await z.cx.close(); }
    }
    let z = await como(dueno, PC, '/'); await (await hidratado(z.p.getByRole('button', { name: 'Mi negocio', exact: true }))).click(); ok(await llega(z.p, new RegExp(`^/panel/${uno}$`)), '«Mi negocio» en la barra abre el panel', via(z.p)); await z.cx.close();
    z = await como(cajero, PC, '/'); await enBarra(z.p, 'Publicar mi negocio'); ok(await z.p.getByRole('button', { name: 'Publicar mi negocio', exact: true }).count() > 0 && await z.p.getByRole('button', { name: 'Mi negocio', exact: true }).count() === 0, 'a un empleado sin negocio propio la barra le sigue ofreciendo publicar el suyo'); await z.cx.close();
    z = await como(vecina, PC, '/'); await enBarra(z.p, 'Publicar mi negocio'); ok(await z.p.getByRole('button', { name: 'Mi negocio', exact: true }).count() === 0 && await z.p.getByRole('button', { name: 'Publicar mi negocio', exact: true }).count() > 0, 'sin negocio, la barra sigue diciendo «Publicar mi negocio»'); await z.cx.close();

    console.log('3 · Mi cuenta, en inglés y en las apps');
    for (const [ap, vp] of [['teléfono', TEL], ['computadora', PC]]) {
      z = await como(dueno, vp, '/cuenta'); await z.p.getByText('TU NEGOCIO · ABRIR MI PANEL').waitFor(); const t = await z.p.locator('body').innerText();
      ok(t.split('TU NEGOCIO · ABRIR MI PANEL').length === 2 && t.indexOf('TU NEGOCIO · ABRIR MI PANEL') < t.indexOf('COMPLETA TU CUENTA'), `${ap}: Mi cuenta pone el negocio arriba, una sola vez`); await z.cx.close();
    }
    z = await como(varios, TEL, '/cuenta'); await z.p.getByText('TU NEGOCIO · ABRIR MI PANEL').first().waitFor(); { const t = await z.p.locator('body').innerText(); ok(t.indexOf('Entrada Dos') >= 0 && t.indexOf('Entrada Dos') < t.indexOf('Entrada Uno'), 'Mi cuenta: con varios negocios salen todos, en el mismo orden que el menú'); } await z.cx.close();
    for (const ruta of ['/cuenta', '/cuenta/ajustes']) { z = await como(cajero, TEL, ruta); await z.p.getByText('ERES DEL EQUIPO · ABRIR EL PANEL').waitFor(); ok(!/TU NEGOCIO · ABRIR/.test(await z.p.locator('body').innerText()), `${ruta}: a un empleado no le dice que el negocio es suyo`); await z.cx.close(); }
    z = await como(sinPartes, TEL, '/cuenta'); await z.p.getByText('Publica tu negocio').first().waitFor(); ok(!/ABRIR (MI|EL) PANEL/.test(await z.p.locator('body').innerText()), 'Mi cuenta: a quien no tiene ninguna parte del panel no se lo ofrece'); await z.cx.close();
    z = await como(dueno, PC, '/', 'en'); await enBarra(z.p, 'My business'); ok(await z.p.getByRole('button', { name: 'My business', exact: true }).count() === 1, 'en inglés: «My business»'); await avatar(z.p, 'My account');
    ok(/OPEN MY DASHBOARD[\s\S]*My account[\s\S]*Sign out/.test(await z.p.getByRole('dialog', { name: 'Your business' }).innerText()), 'en inglés: el menú entero'); await z.cx.close();
    for (const [app, a2] of [['cliente', '/cuenta'], ['negocio', '/panel'], ['delivery', '/repartidor'], ['checkin', '/puerta']]) {
      const r = await fetch(`${B}/entrar/listo`, { redirect: 'manual', headers: { 'user-agent': `Mozilla/5.0 TLApp/${app}/ios/1.0.4 (10)` } }); const l = new URL(r.headers.get('location') ?? '/nada', B).pathname; ok(l === a2, `app ${app}: recién entrado va a ${a2}`, l);
    }
    { const r = await fetch(`${B}/entrar/listo`, { redirect: 'manual' }); const l = new URL(r.headers.get('location') ?? '/nada', B).pathname; ok(l === '/entrar', 'sin sesión, a entrar', l); }
  } finally {
    for (const n of negs) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [n]).catch(() => undefined);
    await br?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ entrada-panel: ${malas} fallo(s)` : 'OK entrada-panel');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
