// C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13) · La petición de alergia de punta a punta en el navegador, con el interruptor encendido solo mientras corre: se escribe al
// pagar, el negocio la contesta antes de aceptar (en Hoy no se acepta desde la fila), propone un cambio, el cliente lo aprueba, y el negocio puede dejar de atenderlas. Capturas de teléfono y
// computadora en $S/cap/alergia-*. Crea su negocio. Uso: node pruebas/e2e/c6-alergia.cjs   (base y app levantadas)
const ENT = require('../lib/entorno.cjs'), F = require('./c6-culpas-base.cjs'), path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'alergia-'), B = `c6alerg-${crypto.randomBytes(4).toString('hex')}`;
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n }).locator('visible=true').first();
(async () => {
  let br, antes; const err = [];
  try {
    antes = await F.q1(`select enabled, scope from feature_flags where key = 'menu_completo'`);
    await F.q(`insert into feature_flags (key, enabled, scope, note) values ('menu_completo', true, 'all', 'prueba') on conflict (key) do update set enabled = true, scope = 'all'`);
    const persona = async (n) => { const tel = await F.telNuevo(); return { tel, id: (await F.q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Alergia', 'hzl', true) returning id::text`, [tel, n])).id }; };
    const cli = await persona('Nora'), dueno = await persona('Rosa');
    await F.q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Cocina de Rosa', 'active', '{menu,pedidos,delivery}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [B]);
    await F.q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await F.q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Rosa', 'active', '{}')`, [B, dueno.id]);
    for (let d = 0; d < 7; d++) await F.q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]')`, [B, d]);
    await F.q(`insert into delivery_settings (business_id, pickup, pay_cash_pickup, auto_accept) values ($1, true, true, true) on conflict (business_id) do update set pickup = true, pay_cash_pickup = true, auto_accept = true`, [B]);
    await F.q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    await F.q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const sec = (await F.q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [B])).id;
    await F.q(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Pollo en salsa","en":"Chicken in sauce"}', 1200, 0, '{pick,dlv}', 'none')`, [B, sec]);
    br = await chromium.launch();
    const abre = async (q, movil, lang = 'es') => {
      const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(`${U}/entrar`); await F.q('delete from otp_codes where phone = $1', [q.tel]);
      const t = q.tel.replace(/^\+1/, ''), a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return p;
    };
    const foto = async (p, n, loc) => { if (loc) await loc.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${CAP}${n}.png` }); };
    const ultimo = () => F.q1(`select o.id::text, o.number as num, o.status, a.respuesta, a.ajuste, a.alergenos from operations o left join operation_allergies a on a.operation_id = o.id where o.business_id = $1 order by o.id desc limit 1`, [B]);
    const hasta = async (f, m) => { let x; for (let k = 0; k < 60; k++) { x = await ultimo(); if (x && f(x)) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(`${m} · ${JSON.stringify(x)}`); };
    const alPago = async (p) => { await p.goto(`${U}/n/${B}?tab=menu`); await p.evaluate((b) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [b]: 'pickup' })), B); await vis(p, /Pollo en salsa|Chicken in sauce/).waitFor(); await p.getByRole('button', { name: /^(Agregar|Add)\b/ }).locator('visible=true').first().click();
      await p.goto(`${U}/n/${B}/pagar`); await p.locator('[data-alergia]').waitFor(); };

    // 1 · Al pagar
    const t = await abre(cli, true); await alPago(t);
    await boton(t, 'Maní').click(); await t.locator('[data-alergia-nota]').fill('Llámame al 570-555-0188');
    ok(await t.locator('[data-alergia] [role=alert]').isVisible(), 'un teléfono en la nota se dice antes de enviar');
    await t.locator('[data-alergia-nota]').fill('Reacción fuerte'); await t.locator('[data-alergia=pide]').waitFor(); await foto(t, '1-pago-tel', t.locator('[data-alergia]'));
    await boton(t, /Enviar pedido/).click(); await t.waitForURL(/\/pedido\/\d+/);
    let o = await hasta((x) => x.respuesta === 'pendiente', 'no se guardó'); ok(o.status === 'pending' && o.alergenos.join() === 'mani', '«Aceptar al instante» no acepta un pedido con petición', o);
    await vis(t, 'TU PETICIÓN DE ALERGIA').waitFor(); ok(await vis(t, /todavía no contesta/).isVisible(), 'el pedido dice que el negocio no ha contestado'); await foto(t, '2-pedido-tel', vis(t, 'TU PETICIÓN DE ALERGIA'));

    // 2 · El negocio
    const n = await abre(dueno, true), P = `${U}/panel/${B}`; await n.goto(`${P}/hoy`);
    const fila = n.locator('[role=listitem]', { hasText: `#${o.num}` }).locator('visible=true').first(); await fila.waitFor();
    ok(/PETICIÓN DE ALERGIA/i.test(await fila.innerText()) && !(await fila.getByRole('button', { name: /^Aceptar/ }).count()), 'la fila de Hoy lo avisa y no deja aceptar sin abrirla'); await foto(n, '3-hoy-tel');
    await n.goto(`${P}/hoy?det=ped:${o.num}`); await vis(n, /Alergia: Maní/).waitFor();
    ok(!(await n.getByRole('button', { name: 'Aceptar', exact: true }).locator('visible=true').count()), 'en el pedido, solo se acepta con la petición'); await foto(n, '4-panel-tel', vis(n, /Alergia: Maní/));
    await boton(n, 'Proponer un cambio').click(); await n.locator('textarea').locator('visible=true').first().fill('Lo hacemos sin la salsa de maní'); await foto(n, '5-propone-tel', boton(n, 'Enviar al cliente'));
    await boton(n, 'Enviar al cliente').click(); o = await hasta((x) => x.respuesta === 'ajuste', 'no se propuso'); await vis(n, /Espera a que el cliente lo apruebe/).waitFor(); ok(o.status === 'pending', 'el pedido espera al cliente');

    // 3 · El cliente decide, en computadora y en inglés
    const c = await abre(cli, false, 'en'); await c.goto(`${U}/pedido/${o.num}`); await vis(c, 'Approve the change').waitFor();
    ok(await vis(c, 'Lo hacemos sin la salsa de maní').isVisible() && await vis(c, /Decide before/).isVisible(), 've el cambio y hasta cuándo decide'); await foto(c, '6-decide-comp');
    await t.reload(); await vis(t, 'Aprobar el cambio').waitFor(); await foto(t, '6-decide-tel', vis(t, 'Aprobar el cambio'));
    await boton(c, 'Approve the change').click(); o = await hasta((x) => x.status === 'confirmed', 'no se aceptó'); ok(o.respuesta === 'aceptada', 'aprobarlo acepta el pedido');

    // 4 · Aceptar directo, en computadora
    await alPago(t); await boton(t, 'Leche').click(); await boton(t, /Enviar pedido/).click(); await t.waitForURL(/\/pedido\/\d+/); o = await hasta((x) => x.respuesta === 'pendiente', 'no se guardó');
    const d = await abre(dueno, false, 'en'); await d.goto(`${P}/hoy?det=ped:${o.num}`); await boton(d, 'Accept request and order').waitFor(); await foto(d, '4-panel-comp'); await boton(d, 'Accept request and order').click();
    o = await hasta((x) => x.status === 'confirmed', 'no se aceptó'); ok(o.respuesta === 'aceptada', 'aceptar la petición acepta el pedido');

    // 5 · No atenderlas
    await n.goto(`${P}/vendes/menu`); await n.locator('[role=tab], button').filter({ hasText: /^Horarios$/ }).locator('visible=true').last().click(); await vis(n, 'PETICIONES DE ALERGIA').waitFor(); await foto(n, '7-ajuste-tel', vis(n, 'PETICIONES DE ALERGIA')); await boton(n, 'No las atiendo').click(); await vis(n, /que te llame si tiene una alergia/).waitFor();
    await alPago(t); ok(await t.locator('[data-alergia=no-atiende]').isVisible() && !(await t.locator('[data-alergia-nota]').count()), 'al pagar se dice que no las atiende, sin campo'); await foto(t, '8-no-atiende-tel', t.locator('[data-alergia]'));

    // 6 · Con el interruptor apagado no sale nada
    await F.q(`update feature_flags set enabled = false where key = 'menu_completo'`); await t.goto(`${U}/n/${B}/pagar`); await boton(t, /Enviar pedido/).waitFor(); ok(!(await t.locator('[data-alergia]').count()), 'con el interruptor apagado, el pago es el de siempre');
    ok(!err.length, 'sin errores de página', err);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally {
    await (antes ? F.q(`update feature_flags set enabled = $1, scope = $2 where key = 'menu_completo'`, [antes.enabled, antes.scope]) : F.q(`delete from feature_flags where key = 'menu_completo'`)).catch(() => undefined);
    await F.q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined);
    if (br) await br.close();
    await F.fin();
  }
  console.log(`\n${fallas ? '✗' : '✓'} c6-alergia: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
