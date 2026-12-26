// 25 dic (KU) · La app del repartidor: el pedido que llevaba se canceló porque no se pudo cobrar. Inicio y Pedidos dicen «Se canceló el pedido… Ya no hay que entregarlo. Tu pago lo ves con el negocio», en los dos idiomas, y
// nada de la tarjeta ni de quien pidió. Uno cancelado por otra cosa, o de hace rato, no lo dice. El aviso y el dinero los prueba pedido-cobro-dicho.
// Uso: node pruebas/e2e/repartidor-viaje-sin-pago.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), path = require('path'), crypto = require('crypto'), { chromium, devices } = require('playwright'), F = require('./c6-culpas-base.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = process.env.PRUEBAS_CAPTURAS || ''; let n = 0, mal = 0;
const ok = (c, m, d) => { n++; if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${m}${c || d === undefined ? '' : ` · ${JSON.stringify(d)}`}`); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
(async () => {
  let br, drv;
  try {
    const tel = await F.telNuevo(), cli = (await F.q1(`insert into users (phone, first_name, last_name) values ($1, 'Rosa', 'Prueba') returning id::text`, [await F.telNuevo()])).id;
    br = await chromium.launch(); const p = await (await br.newContext({ ...devices['iPhone 13'] })).newPage(), t10 = tel.replace(/^\+1/, '');
    await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: t10 }); await api(p, '/api/cuenta/verificar', { telefono: t10, codigo: a.codigoPrueba });
    const u = (await F.q1(`update users set first_name = 'Pedro', last_name = 'Reparte' where phone = $1 returning id::text`, [tel])).id;
    drv = (await F.q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select b.id, b.city_id, $2::uuid, 'Pedro Viaje', $3, 'active', 'fixed' from businesses b where b.id = $1 returning id::text`, [BIZ, u, tel])).id;
    const cancelado = async (motivo, hace) => { const num = String(1e11 + crypto.randomInt(0, 8e11));
      await F.q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, driver_id, cancelled_at, cancelled_by, cancel_reason, details)
        select $1, 'order', b.city_id, b.id, $3::uuid, 'cancelled', 'ready', 'delivery', 2000, 0, 300, 2300, 'app', $4, true, now() - interval '6 hours', $5::bigint, now() - $6::interval, 'business', $7, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb from businesses b where b.id = $2`,
        [num, BIZ, cli, crypto.randomUUID(), drv, hace, motivo]); return num; };
    const este = await cancelado('sin_pago', '2 minutes'), otro = await cancelado('cierre', '2 minutes'), viejo = await cancelado('sin_pago', '5 hours');
    const neg = (await F.q1('select name from businesses where id = $1', [BIZ])).name;
    const texto = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    for (const t of ['inicio', 'pedidos']) {
      await p.goto(`${B}/repartidor?t=${t}`); const nota = p.getByText(`Se canceló el pedido #${este} de ${neg}. Ya no hay que entregarlo. Tu pago lo ves con el negocio.`, { exact: true }); await nota.waitFor(); const x = await texto();
      ok(!x.includes(otro) && !x.includes(viejo) && !/no se pudo cobrar|tarjeta/i.test(await nota.innerText()), `${t}: lo dice del suyo de ahora, y no del cancelado por otra cosa ni del de hace rato`, x.slice(0, 400));
      if (CAP) { await p.screenshot({ path: path.join(CAP, `viaje-${t}-tel.png`) }); await p.setViewportSize({ width: 1366, height: 860 }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `viaje-${t}-esc.png`) }); await p.setViewportSize(devices['iPhone 13'].viewport); }
    }
    await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await F.q(`update users set lang = 'en' where id = $1::uuid`, [u]).catch(() => undefined);
    await p.goto(B + '/repartidor'); await p.getByText(`Order #${este} from ${neg} was canceled. You don't need to deliver it. Your pay is between you and the business.`, { exact: true }).waitFor({ timeout: 10000 }); ok(true, 'y en inglés');
  } catch (e) { n++; mal++; console.log('  ✗ se cortó:', String(e.message).slice(0, 500)); }
  finally { await br?.close(); if (drv) await F.q(`update delivery_drivers set status = 'removed', removed_at = now() where id = $1::bigint`, [drv]).catch(() => undefined); }
  console.log(`repartidor-viaje-sin-pago: ${n - mal}/${n}`); process.exit(mal ? 1 : 0);
})();
