// P-3, pieza 2 (plan docs/diseno/plan/productos-p3.md) · Mayoreo en el navegador (teléfono 390 y escritorio): el mayorista enciende y pone un producto por caja
// en Tu herramienta; la ficha dice caja, precio por unidad, escalones y mínimo; se pide con día, hora y datos del negocio; si el precio cambió, lo dice; el panel
// lo lista por día y contesta «Tengo menos»; el cliente decide y ve la factura (pantalla y PDF, nadie más); el panel lo entrega; el Super Admin lo cuenta.
// Crea sus datos; al terminar suspende el negocio y deja el interruptor como estaba. Uso: node pruebas/e2e/prd3-mayoreo-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto');
const NN = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `prd3ui-${RUN}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
const espera = async (l) => { for (let i = 0; i < 48; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } console.log('    la página dice: ' + (await dice(l.page())).slice(0, 900)); return false; };
const foto = async (p, n, full = true) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}p3m-${n}.png`, fullPage: full }); };
const persona = (tel, nombre) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), '${nombre}', 'Prd3', 'hzl', 'es', true) returning id`);

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'mercados.mayoreo'`).split('|');
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'mercados.mayoreo'`);
    const T = { CLI: NN.telLibre(), DUE: NN.telLibre(), OTR: NN.telLibre(), ADM: NN.telLibre() };
    const cli = persona(T.CLI, 'Zoraida'), due = persona(T.DUE, 'Dora'), adm = persona(T.ADM, 'Adela'); persona(T.OTR, 'Otto');
    sql(`insert into staff_members (user_id, role, status) values ('${adm}', 'admin', 'active'); insert into staff_mfa_pruebas (phone, note) values ('+1${T.ADM}', 'prd3-mayoreo-ui · Admin propio') on conflict do nothing`);
    sql(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on, geo, geo_publico, address, phone, owner_user_id) values ('${N}', 'hzl', 'NEG-MERC', array['NEG-MERC-17'], 'Mayorista Prueba ${RUN}', 'active', '{pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550999', '${due}')`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${N}', '${due}', 'owner', 'Dora', '{all}', 'active')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
    sql(`insert into delivery_settings (business_id, pickup, delivery, pay_card, zone_mi, fee_cents, min_order_cents) values ('${N}', true, true, true, 10, 1500, 0) on conflict (business_id) do update set pickup = true, delivery = true`);
    sql(`insert into retail_settings (business_id, slot_cap) values ('${N}', 6) on conflict (business_id) do update set slot_cap = 6`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["09:00","18:00"]]'::jsonb)`);
    const item = (es, en, c) => sql(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status) values ('${N}', 'shop', '{"es":"${es}","en":"${en}"}', ${c}, 'unid', 'u', 'qty', 200, true, 'live') returning id`);
    const COLA = item('Refresco de cola', 'Cola soda', 1800), ARROZ = item('Arroz largo', 'Long rice', 3200);
    sql(`insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values (${COLA}, '${N}', 'hzl', true, 'caja', 24, '{"es":"latas","en":"cans"}', 1, '[{"n":5,"c":1700},{"n":10,"c":1600}]')`);
    NN.tarjeta(T.CLI);

    b = await chromium.launch(); const err = [];
    const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, DESK = { viewport: { width: 1360, height: 900 } };
    const mk = async (o, tel, nombre) => { const cx = await b.newContext({ ...o, deviceScaleFactor: 2 }); await NN.medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); });
      await NN.entrarComo(p, tel); return p; };
    const h = await mk(DESK, T.DUE, 'panel'), t = await mk(TEL, T.DUE, 'panel-tel'), m = await mk(TEL, T.CLI, 'cliente-tel'), d = await mk(DESK, T.CLI, 'cliente'), otro = await mk(TEL, T.OTR, 'otro'), a = await mk(DESK, T.ADM, 'admin');
    const det = h.locator('aside[data-screen-label="Panel v2 · detalle"]');

    console.log('1 · Tu herramienta: ajustes y «Vender por caja»');
    await h.goto(B + `/panel/${N}/vendes/herramienta`);
    await clic(h.getByRole('switch', { name: 'Vendo al por mayor' }));
    for (let i = 0; i < 40 && sql(`select enabled from mayoreo_settings where business_id = '${N}'`) !== 't'; i++) await h.waitForTimeout(250);
    ok(sql(`select enabled from mayoreo_settings where business_id = '${N}'`) === 't', 'encendido desde el panel');
    await clic(h.getByText('Arroz largo')); await h.getByPlaceholder('24').fill('20'); await h.getByPlaceholder('latas').fill('libras'); await h.getByPlaceholder('cans').fill('pounds');
    await foto(h, 'caja-d'); await clic(h.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(h.getByText(/Caja de 20 libras · \$32/)), 'el producto queda por caja, con su precio por libra');
    await foto(h, 'ajustes-d'); await t.goto(B + `/panel/${N}/vendes/herramienta`); ok(await espera(t.getByText('Vendo al por mayor')), 'se ve lo de la captura 1'); await foto(t, 'ajustes-m');

    console.log('2 · La ficha del mayorista');
    await m.goto(B + `/n/${N}?tab=svc`);
    const cola = m.locator(`[data-caja="${COLA}"]`);
    ok(await espera(cola.getByText(/Caja de 24 latas · \$18(\.00)? · \$0\.75 por lata/)) && /desde 5 cajas, \$17/.test(await dice(m)), 'caja, precio por unidad y escalones');
    // El «+» de la tarjeta: con algo agregado, el primer toque abre el contador y el siguiente suma.
    const mas = (l) => l.getByRole('button', { name: /^(Agregar$|Cantidad)/ });
    for (let i = 0; i < 8 && !/Con 2 más pagas/.test(await dice(m)); i++) { await clic(mas(cola)); await m.waitForTimeout(350); }
    ok(await espera(cola.getByText('Con 2 más pagas $17 cada una', { exact: false })), '«con 2 más pagas $17 cada una»');
    await foto(m, 'ficha-m', false); await foto(m, 'ficha-completa-m');
    await d.goto(B + `/n/${N}?tab=svc`); ok(await espera(d.locator(`[data-caja="${COLA}"]`)), 'se ve lo de la captura 2'); await foto(d, 'ficha-d', false);

    console.log('3 · Pedir');
    await clic(m.getByRole('button', { name: /^Ordenar/ })); await m.waitForURL(/mercado\?may=1/);
    ok(await espera(m.locator('[data-may-cajas]')), 'tu pedido por caja');
    await clic(m.getByRole('button', { name: 'Agregar datos' }));
    const hoja = m.getByRole('dialog', { name: 'Los datos de tu negocio' });
    for (const [l, v] of [['Nombre del negocio', 'Bodega La Esquina'], ['Qué hace tu negocio', 'Bodega'], ['Dirección', '5 E Broad St'], ['Ciudad', 'Hazleton'], ['Estado (2 letras)', 'PA'], ['Código postal', '18201']]) await hoja.getByLabel(l, { exact: true }).fill(v);
    await clic(hoja.getByRole('button', { name: 'Guardar' }));
    ok(await espera(m.locator('[data-may-negocio]').getByText(/Bodega La Esquina/)), 'los datos del negocio comprador');
    const dias = m.locator('[data-para-cuando] [role=radio]'); await dias.last().click();
    await clic(m.locator('[data-para-cuando]').getByRole('radio', { name: '2:00 PM', exact: true }));
    const antes = await dice(m);
    ok(/Se cobra Cuando el mayorista acepte/.test(antes) && /Cancelas gratis Hasta /.test(antes), '«Antes de enviar»: cuándo se cobra y hasta cuándo se cancela');
    await foto(m, 'pedir-m', false); await m.locator('[data-may-revisar]').scrollIntoViewIfNeeded(); await foto(m, 'revisar-m', false);
    sql(`update items set price_cents = 1900 where id = ${COLA}`);
    const enviar = m.getByRole('button', { name: 'Enviar pedido' });
    await clic(enviar);
    ok(await espera(m.locator('[data-may-cambios]').getByText(/antes \$18(\.00)?, ahora \$19/)) && sql(`select count(*) from operations where business_id = '${N}'`) === '0', 'el precio cambió: no se envía y dice qué');
    await m.locator('[data-may-cambios]').scrollIntoViewIfNeeded(); await foto(m, 'cambio-m', false);
    await clic(enviar); await m.waitForURL(/\/mercado\/M-\d+/, { timeout: 30000 });
    const P = m.url().split('/mercado/')[1].split('?')[0];
    ok(await espera(m.locator('[data-may-estado]').getByText(/Esperando a/)), `${P}: esperando respuesta`);
    await d.goto(B + `/n/${N}/mercado?may=1`); // el carrito es del teléfono: en escritorio se arma otro para la captura
    await d.goto(B + `/n/${N}?tab=svc`); await clic(mas(d.locator(`[data-caja="${COLA}"]`))); await clic(d.getByRole('button', { name: /^Ordenar/ }).first()); ok(await espera(d.locator('[data-may-revisar]')), 'se ve lo de la captura 3'); await foto(d, 'pedir-d');

    console.log('4 · El panel: la lista por día y «Tengo menos»');
    await h.goto(B + `/panel/${N}/hoy`);
    ok(await espera(h.getByText('AL POR MAYOR · 1 POR CONTESTAR')) && await espera(h.getByText(/Bodega La Esquina · 3 cajas/)), 'la lista «Al por mayor»');
    await foto(h, 'panel-lista-d', false); await t.goto(B + `/panel/${N}/hoy`); ok(await espera(t.getByText(/Bodega La Esquina · 3 cajas/)), 'se ve lo de la captura 4'); await foto(t, 'panel-lista-m');
    await t.goto(B + `/panel/${N}/hoy?det=merc:${P}`); ok(await espera(t.getByRole('button', { name: 'Tengo menos' })), 'se ve lo de la captura 5'); await foto(t, 'panel-detalle-m');
    await h.goto(B + `/panel/${N}/hoy?det=merc:${P}`); await clic(det.getByRole('button', { name: 'Tengo menos' }));
    await clic(det.getByRole('button', { name: /menos|Restar|Quitar|−|-/i }).first());
    await foto(h, 'panel-menos-d', false); await clic(det.getByRole('button', { name: 'Mandar al cliente' }));
    ok(await espera(det.getByText(/Le dijiste que tienes menos/)), 'mandado al cliente');

    console.log('5 · El cliente decide; factura');
    await m.goto(B + `/mercado/${P}`);
    ok(await espera(m.locator('[data-may-menos]').getByText(/pediste 3 cajas, hay 2/)), '«El negocio tiene menos», con el total nuevo');
    await foto(m, 'menos-m');
    await clic(m.getByRole('button', { name: 'Lo quiero así' }));
    ok(await espera(m.locator('[data-may-estado]').getByText('El mayorista aceptó tu pedido')) && await espera(m.locator('[data-may-pago-estado]').getByText(/Cobrado \$/)), 'aceptado y cobrado');
    await foto(m, 'estado-m'); await d.goto(B + `/mercado/${P}`); ok(await espera(d.locator('[data-may-estado]')), 'se ve lo de la captura 6'); await foto(d, 'estado-d');
    await clic(m.getByRole('button', { name: 'Ver factura' }));
    ok(await espera(m.locator('[data-factura]').getByText(`Factura ${P}`)) && /Bodega La Esquina/.test(await dice(m)) && /Cobrado \$/.test(await dice(m)), 'la factura en pantalla');
    await foto(m, 'factura-m'); await d.goto(B + `/mercado/${P}/factura`); await foto(d, 'factura-d');
    const pdf = (p, extra = '') => p.request.get(B + `/mercado/${P}/factura/pdf${extra}`);
    const r1 = await pdf(m), r2 = await pdf(otro), r3 = await pdf(h, `?negocio=${N}`), r4 = await pdf(otro, `?negocio=${N}`);
    ok(r1.status() === 200 && (await r1.body()).subarray(0, 5).toString() === '%PDF-' && r3.status() === 200 && r2.status() === 404 && r4.status() === 404, 'el PDF: el cliente y el mayorista; nadie más');
    await otro.goto(B + `/mercado/${P}`); ok(!(await dice(otro)).includes('Refresco'), 'otra persona no ve el pedido');

    console.log('6 · El panel lo entrega; «Faltó algo» y cancelar a la vista');
    await h.goto(B + `/panel/${N}/hoy?det=merc:${P}`);
    ok(await espera(det.getByRole('button', { name: 'Armando' })) && await espera(det.getByRole('button', { name: 'Cancelar pedido' })) && await espera(det.getByText('Factura', { exact: true })), 'aceptado: armar, cancelar y factura');
    await foto(h, 'panel-detalle-d', false);
    await clic(det.getByRole('button', { name: 'Ya está armado' })); await clic(det.getByRole('button', { name: 'Lo recogió' }));
    for (let i = 0; i < 40 && sql(`select status from operations where number = '${P}'`) !== 'done'; i++) await h.waitForTimeout(250);
    ok(sql(`select status from operations where number = '${P}'`) === 'done', 'recogido');
    await m.goto(B + `/mercado/${P}`); await clic(m.getByRole('button', { name: 'Ayuda con el pedido' })); await m.waitForURL(/ayuda/);
    ok(!/404|No encontramos esta página/.test(await dice(m)), 'la ayuda del pedido abre');

    console.log('7 · Super Admin');
    await a.goto(B + `/admin/transacciones?tab=may&q=${N}`);
    await a.goto(B + `/admin/transacciones?tab=may`);
    ok(await espera(a.getByText('MAYOREO VIVO AHORA')) && await espera(a.getByText(new RegExp(`Pedido al por mayor ${P}`))), 'los números de mayoreo y su etiqueta');
    await foto(a, 'admin-d', false);
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ prd3-mayoreo-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try { sql(`update businesses set status = 'suspended' where id = '${N}'`); sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'mercados.mayoreo'`); } catch (e) { console.log(e.message); }
  }
})();
