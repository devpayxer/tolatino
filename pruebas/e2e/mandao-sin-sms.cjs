// 24 dic · Seguridad · S-78 · Mandao a alguien que pidió STOP, sobre lo servido: quien pide lo ve ANTES de pagar (donde elige a la persona y en el resumen), con lo de
// START; con START el aviso se va; y si el STOP llega entre el precio y el pago, el servidor lo vuelve a mirar: no crea ni cobra hasta que lo ve.
// Capturas en 390 y 1280: CAPSINSMS (por defecto <salida>/cap/mandao-sin-sms/). Uso: PRUEBAS_URL=… node pruebas/e2e/mandao-sin-sms.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), net = require('net'), { execSync, spawn } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const { quitarFotosDe } = require('../lib/almacen-quitar.cjs');
const OUT = process.env.CAPSINSMS || path.join(ENT.S, 'cap', 'mandao-sin-sms'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B, esp = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
(async () => {
  let X = null, br = null, osrm = null, h = null; const err = [];
  try {
    X = await prepararGuardado(); const { pide, publicar, suelta, P } = X;
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'repartidor.dinero'`);
    await suelta(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`, [pide]);
    await suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1, 'pm_sim_visa_4242_9a11b001', 'visa', '4242', '12/30', true, 'active', true)`, [pide]);
    await suelta(`update users set notif_prefs = coalesce(notif_prefs, '{}'::jsonb) || '{"quiet": false}'::jsonb where id = $1`, [pide]);
    await publicar();
    osrm = spawn(process.execPath, [path.join(ENT.RAIZ, 'pruebas/lib/osrm-mentira.cjs'), String(ENT.P.osrm)], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await new Promise((r) => { const c = net.connect(ENT.P.osrm, '127.0.0.1', () => { c.end(); r(true); }); c.on('error', () => r(false)); })); i++) await esp(100);
    br = await chromium.launch();
    const tel = sql(`select right(phone, 10) from users where id = '${pide}'`), estado = path.join(OUT, '.sesion.json');
    const mk = async (d) => { const c = await br.newContext({ ...(d ? {} : devices['iPhone 13']), viewport: d ? { width: 1280, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: d ? 1 : 2, locale: 'es-US', geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], ...(fs.existsSync(estado) ? { storageState: estado } : {}) }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const ve = async (p, t, n = 60) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const tap = (p, t) => p.getByRole('button', { name: t }).first().click();
    const cuantos = () => sql(`select count(*) from operations where user_id = '${pide}' and kind = 'mandao'`);
    const dice = (a) => sql(`insert into compa_canal_consent (phone_hash, channel, action, via) values ('${h}', 'sms', '${a}', 'simulador')`);
    const AV = /Rosa pidió no recibir nuestros mensajes \(STOP\).*responda START/;
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    const aviso = (p) => p.locator('[data-sin-sms]');
    // Hasta el resumen; `visto`: ¿tiene que verse el aviso?
    const recorrer = async (p, visto, cap) => {
      await p.goto(B + '/mandao'); await tap(p, 'Mandar algo'); await p.getByText('Abuela').first().click();
      ok(await ve(p, 'como máximo'), 'sale el precio');
      ok((await aviso(p).count()) === (visto ? 1 : 0) && (!visto || AV.test(await aviso(p).innerText())), visto ? 'donde elige a la persona: a Rosa no le llegan los mensajes, y lo de START' : 'sin STOP no hay aviso');
      if (cap) { await aviso(p).scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `persona-${cap}.png`) }); }
      await tap(p, 'Seguir'); await p.getByText('Comida casera').first().click(); await p.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
      ok(await ve(p, 'Foto lista'), 'la foto sube'); await p.getByRole('checkbox').first().click(); await tap(p, 'Seguir'); await tap(p, 'Seguir'); ok(await ve(p, 'Total · como máximo'), 'el resumen');
      ok((await aviso(p).count()) === (visto ? 1 : 0), visto ? 'el resumen, antes de pagar, lo dice otra vez' : 'el resumen tampoco lo lleva');
      if (cap) { await aviso(p).scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, `resumen-${cap}.png`) }); }
    };
    const m = await mk(false); await entrar(m, tel); await m.goto(B + '/mandao');
    await tap(m, 'Agregar'); await m.getByPlaceholder('Nombre completo').fill('Rosa Gómez'); await m.getByPlaceholder(/Cómo le dices/).fill('Abuela'); await m.getByPlaceholder(/WhatsApp|teléfono|Teléfono/i).fill('5705550142');
    await m.getByRole('dialog').getByRole('button', { name: 'Agregar' }).last().click(); await esp(1500); await m.context().storageState({ path: estado });
    h = sql(`select phone_hash from mandao_contacts where user_id = '${pide}' limit 1`); ok(/^[a-f0-9]{64}$/.test(h), 'Rosa queda en su gente');

    console.log('1. Rosa pidió STOP'); dice('stop');
    await recorrer(m, true, '390'); const d = await mk(true); await recorrer(d, true, '1280');
    console.log('2. Rosa responde START'); dice('start'); await recorrer(m, false);
    console.log('3. STOP entre el precio y el pago'); dice('stop'); const pagar = () => m.getByRole('button', { name: /^Mandar link · hasta/ }).first().click();
    await pagar(); ok(await ve(m, AV) && cuantos() === '0', 'el servidor lo vuelve a mirar: lo dice y no se crea ni se cobra nada'); ok((await m.getByText(AV).count()) === 1, 'se dice una vez');
    await pagar(); for (let i = 0; i < 40 && cuantos() === '0'; i++) await esp(250); ok(cuantos() === '1', 'ya lo vio: si decide seguir, el Mandao nace');
    // 26 dic · El SMS se corta en segundo plano, después de nacer el Mandao: se espera a que quede anotado, y solo entonces se mira que no saliera ninguno. Cada cosa, su comprobación.
    const baja = () => Number(sql(`select count(*) from sms_outbox where to_hash = '${h}' and error_code = 'baja'`)); for (let i = 0; i < 40 && !baja(); i++) await esp(250);
    ok(baja() > 0, 'queda anotado por qué a Rosa no le salió el SMS'); ok(sql(`select count(*) from sms_outbox where to_hash = '${h}' and attempts > 0`) === '0', 'a Rosa no le salió ningún SMS');
    ok(!err.length, 'sin errores en la página ' + err.join(' | ')); console.log('\nTODO OK');
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    if (br) await br.close().catch(() => {}); if (osrm) osrm.kill(); fs.rmSync(path.join(OUT, '.sesion.json'), { force: true });
    if (h) sql(`set session_replication_role = replica; delete from compa_canal_consent where phone_hash = '${h}'`);
    if (X) { await quitarFotosDe(sql, [X.pide]).catch((e) => { console.error('✗ sacar del almacén las fotos de la prueba:', e.message); process.exitCode = 1; }); await X.cerrar(); } }
})();
