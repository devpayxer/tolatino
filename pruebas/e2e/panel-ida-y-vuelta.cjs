// Del panel a su página y a To'Latino, y de vuelta, con el panel nuevo (interruptor panel.limpio): «Ver mi página» abre la pestaña de lo que se cambia, «Volver al panel» regresa
//   a la misma sección, con algo sin guardar no se sale, y un cliente no ve nada de esto. Con el interruptor apagado no hay barra. En teléfono y computadora, y en inglés.
// Enciende el interruptor y lo deja como estaba. Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/panel-ida-y-vuelta.cjs
const { hidratado } = require('../lib/hidratado.cjs'); // un clic antes de que React conecte la página se pierde
const ENT = require('../lib/entorno.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { chromium } = require('playwright');
const P = panelAcciones(), { q1 } = P, B = ENT.B, TEL = { width: 390, height: 844 }, PC = { width: 1280, height: 900 };
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 400))); };
const via = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const llega = (p, r) => p.waitForURL((u) => u.pathname + u.search === r, { timeout: 20000 }).then(() => true, () => false);
(async () => {
  let neg, br, antes;
  const interruptor = (on) => q1(`update feature_flags set enabled = $1 where key = 'panel.limpio' returning key`, [on]);
  try {
    antes = (await q1(`select enabled from feature_flags where key = 'panel.limpio'`)).enabled; await interruptor(true);
    const [dueno, cajero, vecina] = await Promise.all(['Ida', 'Caro', 'Nora'].map((n) => P.persona(n)));
    neg = (await P.negocio('NEG-FOOD', dueno, 'Fonda Vuelta')).id; await q1(`update businesses set modules_on = '{menu,pedidos}' where id = $1 returning id`, [neg]); await q1(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro' returning business_id`, [neg]); // sin esto no tiene página pública
    await P.equipoCon(neg, cajero, ['ord'], 'Caro');
    br = await chromium.launch();
    const como = async (u, vp, ruta, lang) => {
      const cx = await br.newContext({ viewport: vp, isMobile: vp === TEL, hasTouch: vp === TEL }); await cx.addCookies([...(u ? [{ name: 'tl_s', value: await P.sesion(u), url: B }] : []), ...(lang ? [{ name: 'tl_lang', value: lang, url: B }] : [])]);
      const p = await cx.newPage(); p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message)); await p.goto(B + ruta); return { cx, p };
    };
    const ver = (p, n = 'Ver mi página') => p.locator('main').getByText(n, { exact: true }).filter({ visible: true }).first(), volver = (p, n = 'Volver al panel') => p.locator('[data-barra-negocio], [data-encabezado-app]').getByText(n, { exact: true }).filter({ visible: true }).first();
    const sinVuelta = async (p) => await p.locator('[data-barra-negocio]').count() === 0 && await p.getByText('Volver al panel', { exact: true }).count() === 0;
    const aviso = (p, t) => p.locator('.lm-tst').filter({ hasText: t }).waitFor({ timeout: 5000 }).then(() => true, () => false);
    for (const [ap, vp] of [['teléfono', TEL], ['computadora', PC]]) {
      console.log(ap);
      for (const [r, tab] of [['/mas', ''], ['/pagina', ''], ['/pagina/equipo', '?tab=staff']]) {
        const z = await como(dueno, vp, `/panel/${neg}${r}`), de = via(z.p); await (await hidratado(ver(z.p))).click(); ok(await llega(z.p, `/n/${neg}${tab}`), `${r}: «Ver mi página» abre su página${tab ? ' en esa pestaña' : ''}`, via(z.p));
        await hidratado(volver(z.p)); await z.p.waitForTimeout(700); ok(await z.p.locator('h1').filter({ hasText: 'Fonda Vuelta' }).count() > 0, `${r}: es su página de verdad`);
        await volver(z.p).click(); ok(await llega(z.p, de), `${r}: «Volver al panel» regresa a la misma sección`, via(z.p)); ok(z.cx.pages().length === 1 && !z.p.errores.length, `${r}: en la misma pestaña y sin errores`, z.p.errores); await z.cx.close();
      }
      // «Volver a To’Latino» del menú (en el teléfono, dentro de Más) apunta dónde estaba.
      let z = await como(dueno, vp, `/panel/${neg}/mas`); const de = via(z.p); ok(await z.p.locator('.lm-marco').count() === 1 && await z.p.locator('[data-barra-negocio]').count() === 0, 'en el panel nuevo no hay barra arriba');
      await (await hidratado(z.p.locator('[data-nav="volver"]').filter({ visible: true }).first())).click(); ok(await llega(z.p, '/'), '«Volver a To’Latino» lleva al Inicio', via(z.p));
      await z.p.goto(`${B}/n/${neg}`); await (await hidratado(volver(z.p))).click(); ok(await llega(z.p, de), 'y desde su página se vuelve a donde estaba', via(z.p)); await z.cx.close();
      z = await como(cajero, vp, `/n/${neg}`); await (await hidratado(volver(z.p))).click(); ok(await z.p.waitForURL((u) => u.pathname.startsWith(`/panel/${neg}`), { timeout: 20000 }).then(() => true, () => false), 'alguien del equipo también vuelve', via(z.p)); await z.cx.close();
      for (const [q, u] of [['una vecina', vecina], ['alguien sin cuenta', null]]) { z = await como(u, vp, `/n/${neg}`); await z.p.getByText('Fonda Vuelta').filter({ visible: true }).first().waitFor(); ok(await sinVuelta(z.p), `${q} ve la página sin la barra`); await z.cx.close(); }
      z = await como(dueno, vp, `/panel/${neg}/pagina/about`); const campo = await hidratado(z.p.getByRole('textbox').first()); const dice = `Comida casera de prueba, desde ${ap}.`; await campo.fill(dice); // otro texto en cada tamaño: el mismo no es un cambio
      if (vp === PC) { await z.p.locator('[data-nav="volver"]').click(); ok(await aviso(z.p, 'cambios sin guardar') && via(z.p).startsWith(`/panel/${neg}`), 'con algo sin guardar no se sale: lo dice', via(z.p)); }
      await z.p.getByRole('button', { name: /^Guardar/ }).filter({ visible: true }).first().click(); await (await hidratado(z.p.locator('.lm-tst').getByRole('button', { name: 'Ver', exact: true }))).click(); ok(await llega(z.p, `/n/${neg}`), 'al guardar, «Ver» lleva a su página', via(z.p));
      ok(await z.p.getByText(dice).filter({ visible: true }).first().waitFor({ timeout: 15000 }).then(() => true, () => false), 'y el cambio ya está ahí'); await z.cx.close();
    }
    await q1(`update businesses set status = 'hidden' where id = $1 returning id`, [neg]); const h = await como(dueno, PC, `/panel/${neg}/pagina`); await (await hidratado(ver(h.p))).click();
    ok(await aviso(h.p, 'no se ve ahora') && via(h.p) === `/panel/${neg}/pagina`, 'con la página oculta no lleva a un error: lo dice', via(h.p)); await h.cx.close(); await q1(`update businesses set status = 'active' where id = $1 returning id`, [neg]);
    const i = await como(dueno, PC, `/panel/${neg}/pagina`, 'en'); await (await hidratado(ver(i.p, 'View my page'))).click(); await (await hidratado(volver(i.p, 'Back to dashboard'))).click(); ok(await llega(i.p, `/panel/${neg}/pagina`), 'en inglés, ida y vuelta', via(i.p)); await i.cx.close();
    console.log('interruptor apagado');
    await interruptor(false);
    for (const vp of [TEL, PC]) {
      const z = await como(dueno, vp, `/panel/${neg}`); await z.p.getByText('Fonda Vuelta').filter({ visible: true }).first().waitFor(); ok(await z.p.locator('.lm-marco, [data-barra-negocio]').count() === 0, 'el panel de siempre, sin barra');
      await z.p.goto(`${B}/n/${neg}`); await z.p.getByText('Fonda Vuelta').filter({ visible: true }).first().waitFor(); ok(await sinVuelta(z.p), 'y su página, sin «Volver al panel»'); await z.cx.close();
    }
  } finally {
    if (antes !== undefined) await interruptor(antes).catch(() => undefined);
    if (neg) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [neg]).catch(() => undefined);
    await br?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ panel-ida-y-vuelta: ${malas} fallo(s)` : 'OK panel-ida-y-vuelta');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
