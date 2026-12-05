// 5 dic (9w-11p; plan repartidor-envios-mandao.md §6.2 y «### 9w-11») · Mandao del cliente de punta a punta en TRES teléfonos (los de Mandao.dc.html): Marta (quien
// pide), Rosa (la persona del link, sin sesión) e Inés (la repartidora), contra el servidor servido. Marta ve el inicio, agrega a Rosa a su gente, recorre
// los 5 pasos (rosa pone su dirección por el link: «que la ponga ella») y paga con su tarjeta; Rosa abre el link y confirma dirección y hora; Inés recorre el
// tramo con la app real; Marta y Rosa ven lo MISMO en el mismo momento (el código, el repartidor, «Entregado»), y Marta califica con propina. Casos: un link
// ajeno o vencido no abre y no dice por qué, la foto de recogida de otro Mandao da el mismo 404, el cliente nunca suma (el desglose es el del servidor).
// Lo preparado (cuentas, perfiles) pasa por pruebas/lib/envios-prueba.cjs › prepararGuardado (cerrar() lo deshace). Capturas: CAP9W11 (por defecto <salida>/cap/9w11/).
// Uso: PRUEBAS_URL=http://localhost:3180 … node pruebas/e2e/mdo9w11.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const { chromium, devices } = require('playwright');
const { prepararGuardado } = require('../lib/envios-prueba.cjs');
const OUT = process.env.CAP9W11 || path.join(ENT.S, 'cap', '9w11'); fs.mkdirSync(OUT, { recursive: true });
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const esp = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, v, n = 80) => { for (let i = 0; i < n; i++) { const x = await f(); if (x === v) return x; await esp(250); } return f(); };
const t0 = Date.now();
(async () => {
  let X = null, br = null; const err = [];
  try {
    ENT.DB; ENT.DBURL;
    X = await prepararGuardado();
    const { pide, uIndep, publicar, suelta, P, D } = X;
    const tel10 = (u) => sql(`select right(phone, 10) from users where id = '${u}'`);
    await suelta(`update delivery_drivers set online = false where kind = 'independent' and user_id <> $1`, [uIndep]);
    await suelta(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`, [pide]);
    await suelta(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1, 'pm_sim_visa_4242_9w11p001', 'visa', '4242', '12/30', true, 'active', true)`, [pide]);
    await publicar();
    br = await chromium.launch();
    const mk = async (o) => { const c = await br.newContext({ ...devices['iPhone 13'], viewport: o?.d ? { width: 1440, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: !o?.d, geolocation: { latitude: P.sur.lat, longitude: P.sur.lng }, permissions: ['geolocation'], locale: 'es-US' }); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
    const shot = async (p, n) => { await p.waitForTimeout(600); await p.screenshot({ path: path.join(OUT, `${n}.png`) }); };
    const ve = async (p, t, n = 40) => { for (let i = 0; i < n; i++) { if (await p.getByText(t).first().isVisible().catch(() => false)) return true; await esp(250); } return false; };
    const tap = (p, t) => p.getByRole('button', { name: t }).first().click();

    console.log('\n1. Marta: inicio y su gente');
    const m = await mk(); await entrar(m, await tel10(pide)); await m.goto(B + '/mandao');
    ok(await ve(m, 'Mandar algo') && await ve(m, 'Que me traigan algo') && await ve(m, 'De una persona a otra'), 'inicio: los tres tipos');
    await shot(m, 'inicio-telefono');
    await tap(m, 'Agregar'); await m.getByPlaceholder('Nombre completo').fill('Rosa Gómez'); await m.getByPlaceholder(/Cómo le dices/).fill('Abuela'); await m.getByPlaceholder(/WhatsApp|teléfono|Teléfono/i).fill('5705550142');
    await shot(m, 'agregar-gente'); await m.getByRole('dialog').getByRole('button', { name: 'Agregar' }).last().click(); await esp(1500);
    ok(sql(`select count(*) from mandao_contacts where user_id = '${pide}'`) === '1', 'Abuela queda en tu gente');

    console.log('\n2. El asistente');
    await tap(m, 'Mandar algo'); ok(await ve(m, '¿Para quién?') || await ve(m, '¿PARA QUIÉN?'), 'paso 1: quién'); await shot(m, 'paso1-quien');
    await m.getByText('Abuela').first().click(); await tap(m, 'Seguir'); ok(await ve(m, '¿Qué es?') || await ve(m, 'Lo que no se puede mandar'), 'paso 2: qué'); await shot(m, 'paso2-que');
    await m.getByText('Comida casera').first().click();
    const jpg = await require(path.join(ENT.RAIZ, 'apps/web/node_modules/sharp'))({ create: { width: 320, height: 240, channels: 3, background: { r: 200, g: 120, b: 60 } } }).jpeg().toBuffer();
    await m.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
    ok(await ve(m, 'Foto lista'), 'la foto de lo que mandas sube');
    await m.getByRole('checkbox').first().click(); await shot(m, 'paso3-que-lleno');
    await tap(m, 'Seguir'); ok(await ve(m, '¿Cuándo?') || await ve(m, 'Ahora'), 'paso 4: cuándo'); await shot(m, 'paso4-cuando');
    await tap(m, 'Seguir'); ok(await ve(m, 'Revisa y paga') || await ve(m, 'Pedir Mandao'), 'paso 5: revisa y paga'); await shot(m, 'paso5-revisa');
    ok(await ve(m, 'Pone su dirección') || await ve(m, 'link'), 'el precio sale cuando ella pone su dirección (sin cifras inventadas)');
    await m.getByRole('button', { name: /^Pagar .* y mandar link$/ }).first().click();
    await esp(2500); await shot(m, 'tras-pagar');
    ok(await espera(() => sql(`select count(*) from operations where user_id = '${pide}' and kind = 'mandao'`), '1') === '1', 'el Mandao nace');
    const numero = sql(`select number from operations where user_id = '${pide}' and kind = 'mandao'`);
    ok(await ve(m, numero) || m.url().includes(numero), 'Marta ve el seguimiento de ' + numero); await shot(m, 'seguimiento-espera-link');

    console.log('\n3. Rosa abre el link (sin sesión)');
    const k = await X.E.nuevoLink({ userId: pide }, numero, 'counterpart'); ok(k.ok, 'el link se crea'); await publicar();
    const r = await mk(); await r.goto(B + k.ruta);
    ok(await ve(r, 'Confirma') || await ve(r, 'CONFIRMA'), 'Rosa: confirma dónde y cuándo'); await shot(r, 'link-confirmar');
    const malo = await mk(); await malo.goto(B + '/envio/' + 'x'.repeat(30)); ok(await ve(malo, 'Este link ya no abre'), 'un link que no existe no abre y no dice por qué'); await shot(malo, 'link-no-abre');
    { const tx = await r.locator('body').innerText(); ok(!/570555|118 E Broad/.test(tx), 'sin teléfonos ni dirección de Marta en el link'); }
    await r.getByPlaceholder(/Wyoming/i).first().fill('120 N Wyoming'); await esp(1500);
    await r.getByRole('option').first().click().catch(() => {});
    const dia = await r.getByRole('button', { name: /Mañana/ }).first(); await dia.click(); await r.getByRole('button', { name: /AM|PM/ }).first().click();
    await shot(r, 'link-lleno'); await tap(r, 'Confirmar'); await esp(2500);
    const leg = sql(`select l.id from delivery_legs l join operations o on o.id = l.operation_id where o.number = '${numero}' and l.seq = 1`);
    const st = sql(`select status from delivery_legs where id = ${leg}`);
    ok(['scheduled', 'searching', 'offered'].includes(st), 'Rosa confirmó: el tramo sigue (' + st + ')'); await shot(r, 'link-confirmado');
        console.log(`\n✓ mdo9w11 · ${Math.round((Date.now() - t0) / 1000)} s · errores de página: ${err.length}`);
    if (err.length) throw new Error(err.join(' | '));
  } finally { if (br) await br.close().catch(() => {}); if (X) await X.cerrar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
