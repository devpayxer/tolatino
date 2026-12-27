// Del panel a su página y a To'Latino, y de vuelta (27 dic): la barra de arriba sale en todas las secciones, «Ver mi página» abre la pestaña de lo que se cambia, «Volver al
//   panel» regresa a la misma sección, con algo sin guardar no se sale, y un cliente no ve nada de esto. En teléfono y computadora, y en inglés.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/panel-ida-y-vuelta.cjs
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
  let neg, br;
  try {
    const [dueno, cajero, vecina] = await Promise.all(['Ida', 'Caro', 'Nora'].map((n) => P.persona(n)));
    neg = (await P.negocio('NEG-FOOD', dueno, 'Fonda Vuelta')).id; await q1(`update businesses set modules_on = '{menu,pedidos}' where id = $1 returning id`, [neg]); await q1(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro' returning business_id`, [neg]); // sin esto no tiene página pública
    await P.equipoCon(neg, cajero, ['ord'], 'Caro');
    br = await chromium.launch();
    const como = async (u, vp, ruta, lang) => {
      const cx = await br.newContext({ viewport: vp, isMobile: vp === TEL, hasTouch: vp === TEL }); await cx.addCookies([...(u ? [{ name: 'tl_s', value: await P.sesion(u), url: B }] : []), ...(lang ? [{ name: 'tl_lang', value: lang, url: B }] : [])]);
      const p = await cx.newPage(); p.errores = []; p.on('pageerror', (e) => p.errores.push(e.message)); await p.goto(B + ruta); return { cx, p };
    };
    const ver = (p, n = 'Ver mi página') => p.locator('[data-barra-negocio]').getByRole('link', { name: n, exact: true }), volver = (p, n = 'Volver al panel') => p.locator('[data-barra-negocio], [data-encabezado-app]').getByText(n, { exact: true });
    for (const [ap, vp] of [['teléfono', TEL], ['computadora', PC]]) {
      console.log(ap);
      for (const [r, tab] of [['', ''], ['/hoy', ''], ['/vendes/menu', '?tab=cat'], ['/pagina/hor', '?tab=hor'], ['/mas', '']]) {
        const z = await como(dueno, vp, `/panel/${neg}${r}`), de = via(z.p); await (await hidratado(ver(z.p))).click(); ok(await llega(z.p, `/n/${neg}${tab}`), `${r || '/'}: «Ver mi página» abre su página${tab ? ' en esa pestaña' : ''}`, via(z.p));
        await hidratado(volver(z.p)); await z.p.waitForTimeout(700); ok(await z.p.locator('h1').filter({ hasText: 'Fonda Vuelta' }).count() > 0, `${r || '/'}: es su página de verdad`); if (r === '/vendes/menu') { const v = z.p.viewportSize(), c = await volver(z.p).boundingBox(); ok(!!c && c.y >= 0 && c.y + c.height <= v.height, 'la página llega a su menú y «Volver al panel» se ve sin mover nada', c); }
        await volver(z.p).click(); ok(await llega(z.p, de), `${r || '/'}: «Volver al panel» regresa a la misma sección`, via(z.p)); ok(z.cx.pages().length === 1 && !z.p.errores.length, `${r || '/'}: en la misma pestaña y sin errores`, z.p.errores); await z.cx.close();
      }
      let z = await como(dueno, vp, `/panel/${neg}/hoy`); await (await hidratado(z.p.getByRole('link', { name: 'Ir a To’Latino', exact: true }))).click(); ok(await llega(z.p, '/'), 'To’Latino, a la izquierda, lleva al Inicio', via(z.p)); await z.cx.close();
      z = await como(cajero, vp, `/n/${neg}`); await (await hidratado(volver(z.p))).click(); ok(await llega(z.p, `/panel/${neg}/hoy`), 'alguien del equipo también vuelve, a lo que puede abrir', via(z.p)); await z.cx.close();
      for (const [q, u] of [['una vecina', vecina], ['alguien sin cuenta', null]]) { z = await como(u, vp, `/n/${neg}`); await z.p.getByText('Fonda Vuelta').filter({ visible: true }).first().waitFor(); ok(await z.p.locator('[data-barra-negocio]').count() === 0 && await volver(z.p).count() === 0, `${q} ve la página sin la barra`); await z.cx.close(); }
      z = await como(dueno, vp, `/panel/${neg}/pagina/about`); const campo = await hidratado(z.p.getByRole('textbox').first()); const dice = `Comida casera de prueba, desde ${ap}.`; await campo.fill(dice); // otro texto en cada tamaño: el mismo no es un cambio
      await ver(z.p).click(); ok(await z.p.getByRole('status').filter({ hasText: 'cambios sin guardar' }).waitFor({ timeout: 5000 }).then(() => true, () => false) && via(z.p).startsWith(`/panel/${neg}`), 'con algo sin guardar no se sale: lo dice', via(z.p));
      await z.p.getByRole('button', { name: /^Guardar/ }).filter({ visible: true }).first().click(); await (await hidratado(z.p.getByRole('status').getByRole('link', { name: 'Ver', exact: true }))).click(); ok(await llega(z.p, `/n/${neg}`), 'al guardar, «Ver» lleva a su página', via(z.p));
      ok(await z.p.getByText(dice).filter({ visible: true }).first().waitFor({ timeout: 15000 }).then(() => true, () => false), 'y el cambio ya está ahí'); await z.cx.close();
    }
    await q1(`update businesses set status = 'hidden' where id = $1 returning id`, [neg]); const h = await como(dueno, PC, `/panel/${neg}`); await (await hidratado(ver(h.p))).click();
    ok(await h.p.getByRole('status').filter({ hasText: 'no se ve ahora' }).waitFor({ timeout: 5000 }).then(() => true, () => false) && via(h.p) === `/panel/${neg}`, 'con la página oculta no lleva a un error: lo dice', via(h.p)); await h.cx.close(); await q1(`update businesses set status = 'active' where id = $1 returning id`, [neg]);
    const z = await como(dueno, PC, `/panel/${neg}/hoy`, 'en'); await (await hidratado(ver(z.p, 'View my page'))).click(); await (await hidratado(volver(z.p, 'Back to dashboard'))).click(); ok(await llega(z.p, `/panel/${neg}/hoy`), 'en inglés, ida y vuelta', via(z.p)); await z.cx.close();
  } finally {
    if (neg) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [neg]).catch(() => undefined);
    await br?.close().catch(() => undefined); await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ panel-ida-y-vuelta: ${malas} fallo(s)` : 'OK panel-ida-y-vuelta');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
