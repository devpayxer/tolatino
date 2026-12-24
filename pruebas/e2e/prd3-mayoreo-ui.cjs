// P-3, pieza 2 (plan docs/diseno/plan/productos-p3.md) · Mayoreo en el navegador (teléfono 390 y escritorio): el mayorista enciende y pone un producto por caja
// en Tu herramienta; la ficha dice caja, precio por unidad, escalones y mínimo; se pide con día, hora y datos del negocio; si el precio cambió, lo dice; el panel
// lo lista por día y contesta «Tengo menos»; el cliente decide y ve la factura (pantalla y PDF, nadie más); el panel lo entrega; el Super Admin lo cuenta.
// Mayorista confirmado: el panel dice que está pendiente y lo que paga; el equipo lo ve en la lista, lo confirma y lo quita con motivo. Y lo demás del pedido: caja con
// opciones, pagar en el local, «Faltó algo», entrega en inglés, «No, gracias» y cancelar (cliente y negocio).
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
    const SABOR = sql(`insert into option_groups (business_id, name, required, max_pick, options) values ('${N}', '{"es":"Sabor","en":"Flavor"}', true, 1, '[{"es":"Limón","en":"Lime","cents":0,"on":true},{"es":"Uva","en":"Grape","cents":200,"on":true}]') returning id`);
    const AGUA = item('Agua de sabor', 'Flavored water', 2400);
    sql(`update items set group_ids = array[${SABOR}]::bigint[] where id = ${AGUA}; insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values (${AGUA}, '${N}', 'hzl', true, 'caja', 12, '{"es":"botellas","en":"bottles"}', 1, '[]')`);
    sql(`insert into user_addresses (user_id, label, street, zip, city_id, state, is_default, geo, geo_quality) values ('${cli}', 'casa', '22 N Church St', '18201', 'hzl', 'PA', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero')`);
    const pc = (conf) => `${Number(sql(`select mayoreo_comision_de('${N}', ${conf})`)) / 100} %`;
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
    ok(await espera(h.getByText(/Si nadie recoge un pedido, se le devuelve todo/)) && sql(`select coalesce((select enabled from mayoreo_settings where business_id = '${N}'), false)`) === 'f', 'antes de encender, lee qué pasa con lo que nadie recoge'); await foto(h, 'antes-de-encender-d');
    await clic(h.getByRole('button', { name: 'Entendido, encender' }));
    for (let i = 0; i < 40 && sql(`select enabled from mayoreo_settings where business_id = '${N}'`) !== 't'; i++) await h.waitForTimeout(250);
    ok(sql(`select enabled from mayoreo_settings where business_id = '${N}'`) === 't', 'encendido desde el panel');
    await clic(h.getByText('Arroz largo')); await h.getByPlaceholder('24').fill('20'); await h.getByPlaceholder('latas').fill('libras'); await h.getByPlaceholder('cans').fill('pounds');
    await foto(h, 'caja-d'); await clic(h.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(h.getByText(/Caja de 20 libras · \$32/)), 'el producto queda por caja, con su precio por libra');
    await foto(h, 'ajustes-d'); await t.goto(B + `/panel/${N}/vendes/herramienta`); ok(await espera(t.getByText('Vendo al por mayor')), 'se ve lo de la captura 1'); await foto(t, 'ajustes-m');
    await clic(t.getByText('Arroz largo')); const pr1 = t.getByPlaceholder('32', { exact: true }).first();
    for (const [v, dice1] of [['6,75', 'Se lee $6.75'], ['1,250', 'Se lee $1,250'], ['1.250,50', 'Se lee $1,250.50'], ['1.250', '¿1.250 es 1.25 o 1,250? Escribe 1.25 o 1250.']]) { await pr1.fill(v); ok(await espera(t.getByText(dice1, { exact: true })), `el precio por caja en el teléfono: «${v}» → ${dice1}`); }
    await t.getByPlaceholder('5', { exact: true }).first().fill('5'); await clic(t.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(t.getByText('¿1.250 es 1.25 o 1,250? Escribe 1.25 o 1250.').nth(1)) || sql(`select escalones::text from item_mayoreo m join items i on i.id = m.item_id where i.business_id = '${N}' and i.name->>'es' = 'Arroz largo'`) === '[]', 'y el servidor tampoco lo guarda'); await foto(t, 'precio-pregunta-m');
    await pr1.fill('30,50'); await clic(t.getByRole('button', { name: 'Guardar', exact: true }));
    ok(await espera(t.getByText(/desde 5 cajas, \$30\.50/)), '«30,50» queda en $30.50');

    ok(await espera(h.getByText(`Pendiente de confirmar por To’Latino. Ya puedes vender por caja; mientras tanto la comisión es del ${pc(false)}`, { exact: false })) && (await dice(h)).includes(`Con la confirmación, ${pc(true)}.`), `pendiente de confirmar: dice lo que paga (${pc(false)}) y lo que pagará (${pc(true)})`);
    await foto(h, 'confirmado-pendiente-d'); await foto(t, 'confirmado-pendiente-m');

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
    ok(await espera(d.getByText('Falta: elige al menos una caja', { exact: true })), 'sin nada elegido: dice que falta elegir una caja');
    sql(`update items set stock_left = 0 where business_id = '${N}'`); await d.goto(B + `/n/${N}?tab=svc`);
    ok(await espera(d.getByText('Ahora no hay cajas para pedir', { exact: true })) && !(await dice(d)).includes('elige al menos una caja'), 'sin nada que se pueda pedir: no pide elegir una caja'); await foto(d, 'sin-cajas-d', false);
    sql(`update items set stock_left = 200 where business_id = '${N}'`);

    console.log('3 · Pedir');
    await clic(m.getByRole('button', { name: /^Ordenar/ })); await m.waitForURL(/mercado\?may=1/);
    ok(await espera(m.locator('[data-may-cajas]')), 'tu pedido por caja');
    await clic(m.getByRole('button', { name: 'Agregar datos' }));
    const hoja = m.getByRole('dialog', { name: 'Los datos de tu negocio' });
    for (const [l, v] of [['Nombre del negocio', 'Bodega La Esquina'], ['Qué hace tu negocio', 'Bodega'], ['Dirección', '5 E Broad St'], ['Ciudad', 'Hazleton'], ['Estado (2 letras)', 'PA'], ['Código postal', '18201']]) await hoja.getByLabel(l, { exact: true }).fill(v);
    await clic(hoja.getByRole('button', { name: 'Guardar' }));
    ok(await espera(m.locator('[data-may-negocio]').getByText(/Bodega La Esquina/)), 'los datos del negocio comprador');
    await clic(m.locator('[data-may-negocio]').getByRole('button').last()); await clic(hoja.getByRole('button', { name: 'Quitar mis datos' })); ok(await espera(hoja.getByText(/Los pedidos que ya hiciste conservan/)), '«Quitar mis datos» pide confirmar'); await foto(m, 'quitar-datos-m', false);
    await clic(hoja.getByRole('button', { name: 'Sí, quitar' })); ok(await espera(m.getByRole('button', { name: 'Agregar datos' })), 'y los quita');
    await clic(m.getByRole('button', { name: 'Agregar datos' }));
    for (const [l, v] of [['Nombre del negocio', 'Bodega La Esquina'], ['Qué hace tu negocio', 'Bodega'], ['Dirección', '5 E Broad St'], ['Ciudad', 'Hazleton'], ['Estado (2 letras)', 'PA'], ['Código postal', '18201']]) await hoja.getByLabel(l, { exact: true }).fill(v);
    await clic(hoja.getByRole('button', { name: 'Guardar' })); ok(await espera(m.locator('[data-may-negocio]').getByText(/Bodega La Esquina/)), 'y se pueden volver a poner');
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
    for (const p of [h, t]) ok(!(await dice(p)).includes('Nada pendiente') && /ESPERAN TU RESPUESTA\s*1(?!\d)/i.test(await dice(p)), 'Hoy cuenta el pedido al por mayor entre lo que espera respuesta');
    await t.goto(B + `/panel/${N}/hoy?det=merc:${P}`); ok(await espera(t.getByRole('button', { name: 'Tengo menos' })), 'se ve lo de la captura 5'); await foto(t, 'panel-detalle-m');
    await h.goto(B + `/panel/${N}/hoy?det=merc:${P}`); await clic(det.getByRole('button', { name: 'Tengo menos' }));
    ok(await espera(det.getByText('Falta: baja la cantidad de lo que no alcanza.')) && await det.getByRole('button', { name: 'Mandar al cliente' }).isDisabled(), 'sin bajar nada: el botón, apagado, dice qué falta');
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
    await foto(m, 'factura-m'); await d.goto(B + `/mercado/${P}/factura`); await foto(d, 'factura-d'); ok(/noindex/.test(await d.locator('meta[name="robots"]').first().getAttribute('content')), 'la factura no se indexa');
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
    // Cerrado porque nadie lo recogió y pagado en la app: 7 días para decir qué pasó (se deja así un momento, sin mover dinero, y se vuelve a como estaba).
    const deja = (set) => sql(`begin; set local session_replication_role = replica; update operations set ${set}, updated_at = now() where number = '${P}'; commit; select 1;`), etapaP = sql(`select stage from operations where number = '${P}'`);
    deja(`status = 'cancelled', cancel_reason = 'no_recogido', cancelled_by = 'system', cancelled_at = now(), done_at = null`);
    for (const [p, x] of [[m, 'm'], [d, 'd']]) { await p.goto(B + `/mercado/${P}`); ok(await espera(p.getByText('Nadie lo recogió')) && await espera(p.getByRole('button', { name: 'Ayuda con el pedido' })), `cerrado sin recoger: su ayuda está a la vista (${x})`); await foto(p, `sin-recoger-${x}`); }
    await clic(m.getByRole('button', { name: 'Ayuda con el pedido' })); await m.waitForURL(/ayuda/); ok(await espera(m.getByText('Otro problema').or(m.getByText('Otra cosa')).first()), 'y deja decir qué pasó'); await foto(m, 'sin-recoger-ayuda-m');
    deja(`status = 'done', stage = '${etapaP}', cancel_reason = null, cancelled_by = null, cancelled_at = null, done_at = now()`);

    console.log('7 · Super Admin');
    await a.goto(B + `/admin/transacciones?tab=may&q=${N}`);
    await a.goto(B + `/admin/transacciones?tab=may`);
    ok(await espera(a.getByText('MAYOREO VIVO AHORA')) && await espera(a.getByText(new RegExp(`Pedido al por mayor ${P}`))), 'los números de mayoreo y su etiqueta');
    await foto(a, 'admin-d', false);

    console.log('8 · Mayorista confirmado');
    await a.goto(B + '/admin/planes?tab=fees'); ok(await espera(a.getByText('Pedidos al por mayor', { exact: true })) && await espera(a.getByText('Mayoristas por confirmar')), 'Planes › Comisiones: la clase y cuántos esperan'); await foto(a, 'confirmado-planes-d');
    await clic(a.getByText('Mayoristas por confirmar')); await a.waitForURL(/planes\/mayoristas/);
    for (let i = 0; i < 20 && !(await vis(a.getByText(`Mayorista Prueba ${RUN}`))) && await vis(a.getByRole('button', { name: 'Ver más' })); i++) { await clic(a.getByRole('button', { name: 'Ver más' })); await a.waitForTimeout(700); }
    ok(await espera(a.getByText(`Mayorista Prueba ${RUN}`)), 'la lista de los que esperan'); await foto(a, 'confirmado-lista-d');
    await clic(a.getByText(`Mayorista Prueba ${RUN}`)); await a.waitForURL(/negocios\/.*tab=din/);
    ok(await espera(a.getByText('Pendiente de confirmar', { exact: true })), 'su 360° › Dinero'); await foto(a, 'confirmado-360-pendiente-d');
    const decide = async (boton, cta, motivo) => { await clic(a.getByRole('button', { name: boton, exact: true })); await a.locator('textarea').first().fill(motivo); await foto(a, `confirmado-${cta.toLowerCase()}-d`, false); await clic(a.getByRole('button', { name: cta, exact: true })); };
    const est = async (x) => { for (let i = 0; i < 40 && sql(`select mayorista_estado('${N}')`) !== x; i++) await a.waitForTimeout(250); return sql(`select mayorista_estado('${N}')`) === x; };
    await decide('Confirmar mayorista', 'Confirmar', 'Vimos su licencia de mayorista.');
    ok(await est('confirmado') && await espera(a.getByText('Mayorista confirmado', { exact: true })) && await espera(a.getByText(/Adela Prd3 · Vimos su licencia/)), 'confirmado, con quién y por qué'); await foto(a, 'confirmado-360-d');
    ok(sql(`select count(*) from notifications where user_id = '${due}' and tpl = 'biz_may_conf'`) === '1' && sql(`select count(*) from audit_entries where target_id = '${N}' and action = 'negocio.mayorista.confirmar'`) === '1', 'el dueño recibe el aviso y queda en la auditoría');
    for (const [p, x] of [[h, 'd'], [t, 'm']]) { await p.goto(B + `/panel/${N}/vendes/herramienta`); ok(await espera(p.getByText(`Mayorista confirmado. La comisión de tus pedidos al por mayor pagados en To’Latino es del ${pc(true)}.`)), 'el panel lo dice con su comisión'); await foto(p, `confirmado-panel-${x}`); }

    console.log('9 · Caja con opciones, pagar en el local y «Faltó algo»');
    const num = async (p) => { await p.waitForURL(/\/mercado\/M-\d+/, { timeout: 30000 }); return p.url().split('/mercado/')[1].split('?')[0]; };
    const cuando = async (p) => { const R = p.locator('[data-para-cuando] [role=radio]'); ok(await espera(R), 'la pantalla está lista'); await R.last().click(); await p.waitForTimeout(300); await R.last().click(); };
    const carrito = async (p, lines) => { await p.goto(B + `/n/${N}?tab=svc`); await p.evaluate(([biz, l]) => localStorage.setItem('tl-mayoreo', JSON.stringify({ biz, lines: l })), [N, lines]); await p.goto(B + `/n/${N}/mercado?may=1`); ok(await espera(p.locator('[data-may-cajas]')), 'la pantalla está lista'); };
    const st = (n) => sql(`select status || ':' || coalesce(stage, '') from operations where number = '${n}'`), llega = async (n, x) => { for (let i = 0; i < 48 && !st(n).startsWith(x); i++) await h.waitForTimeout(250); return st(n).startsWith(x); };
    const abre = async (n) => { await h.goto(B + `/panel/${N}/hoy?det=merc:${n}`); ok(await espera(det.getByText(n)), 'la pantalla está lista'); };
    const dev = (n) => Number(sql(`select refunded_cents from payments where operation_id = (select id from operations where number = '${n}')`));
    await m.goto(B + `/n/${N}?tab=svc`); await clic(mas(m.locator(`[data-caja="${AGUA}"]`)));
    await clic(m.getByText('Uva')); await foto(m, 'opciones-m', false); await clic(m.getByRole('button', { name: /Agregar al pedido/ })); await clic(m.getByRole('button', { name: /^Ordenar/ })); await m.waitForURL(/mercado\?may=1/);
    ok(await espera(m.locator('[data-may-cajas]').getByText(/Uva/)) && await espera(m.locator('[data-may-cajas]').getByText(/\$26/)), 'la caja con su sabor y su precio ($24 + $2)');
    await clic(m.getByRole('button', { name: 'Una más de Agua de sabor' })); await cuando(m); await clic(m.getByRole('radio', { name: /Efectivo en el local/ }));
    const loc = await m.locator('[data-may-revisar]').innerText(); ok(/En el local, al recoger/.test(loc) && !/Cargo de servicio|se retiene/.test(loc), 'en el local: sin cargo de servicio ni retención');
    await m.locator('[data-may-revisar]').scrollIntoViewIfNeeded(); await foto(m, 'local-revisar-m', false); await clic(m.getByRole('button', { name: 'Enviar pedido' })); const LO = await num(m);
    ok(await espera(m.getByText('Pagas en el local al recoger.')), `${LO}: enviado`);
    await abre(LO); await clic(det.getByRole('button', { name: 'Aceptar', exact: true })); ok(await llega(LO, 'confirmed'), 'aceptado sin cobrar');
    await clic(det.getByText('Anotar cuántas cajas faltaron')); await foto(h, 'falto-d', false); await clic(det.getByRole('button', { name: 'Anotar lo que faltó' }));
    ok(await espera(det.getByText(/faltaron 1/)), 'en el local, lo que faltó se anota');
    await clic(det.getByRole('button', { name: 'Ya está armado' })); await clic(det.getByRole('button', { name: 'Lo recogió' })); ok(await llega(LO, 'done'), 'recogido');
    await m.goto(B + `/mercado/${LO}`); ok(await espera(m.getByText('Faltó 1 caja')), 'el cliente ve lo que faltó'); await foto(m, 'local-estado-m');
    await m.goto(B + `/mercado/${LO}/factura`); const fl = await dice(m); ok(/efectivo en el local/i.test(fl) && !/Cobrado/.test(fl) && /Faltó 1 caja: no se cobra\./.test(fl) && /Sabor: Uva/.test(fl) && /\(570\) 555-0999/.test(fl) && /DÍA DE RECOGER/i.test(fl), 'su factura: no dice cobrado, trae el sabor y los dos días'); await foto(m, 'local-factura-m');

    console.log('10 · Entrega, en inglés');
    const idioma = async (l) => { for (const p of [m, d, t]) await p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]); };
    await idioma('en'); await m.goto(B + `/n/${N}?tab=svc`); ok(await espera(m.locator(`[data-caja="${COLA}"]`)), 'la pantalla está lista'); await foto(m, 'en-ficha-m', false);
    await carrito(m, [{ item: COLA, q: 6 }, { item: ARROZ, q: 2 }]);
    await clic(m.locator('[data-para-cuando]').getByText('Delivery', { exact: true })); await cuando(m);
    const ing = await m.locator('[data-pantalla="APP-NEG-MAY-PEDIDO"]').innerText(); ok(/Service fee/.test(ing) && /The wholesaler answers within/.test(ing) && !/[¿¡]|Pedido|Cargo|Caja|Entrega|Recoger|Hasta/.test(ing.replaceAll(`Mayorista Prueba ${RUN}`, '')), 'el pedido entero en inglés');
    await foto(m, 'en-pedir-m'); await clic(m.getByRole('button', { name: 'Send order' })); const EN = await num(m);
    ok(await espera(m.locator('[data-may-estado]').getByText(/Waiting for/)), `${EN}: enviado`);
    ok(sql(`select mayoreo_bp from operations where number = '${EN}'`) === sql(`select mayoreo_comision_de('${N}', true)`) && sql(`select mayoreo_bp from operations where number = '${P}'`) === sql(`select mayoreo_comision_de('${N}', false)`), 'este pedido lleva la comisión de confirmado; el de antes sigue con la suya');
    await t.goto(B + `/panel/${N}/hoy?det=merc:${EN}`); ok(await espera(t.getByRole('button', { name: 'I have fewer' })), 'el panel en inglés'); await foto(t, 'en-panel-m');
    await t.goto(B + `/panel/${N}/vendes/herramienta`); ok(await espera(t.getByText(/Confirmed wholesaler\. The fee/)), 'y su confirmación'); await foto(t, 'confirmado-en-m');
    await abre(EN); await clic(det.getByRole('button', { name: 'Aceptar', exact: true })); ok(await llega(EN, 'confirmed') && await espera(det.getByText('Anotar cuántas cajas faltaron')), 'aceptado y cobrado');
    await clic(det.getByText('Anotar cuántas cajas faltaron')); await clic(det.getByRole('button', { name: 'Devolver lo que faltó' })); ok(await espera(det.getByText(/faltaron 1/)) && dev(EN) > 0, 'lo que faltó se devuelve');
    await clic(det.getByRole('button', { name: 'Ya está armado' })); await llega(EN, 'confirmed:ready');
    // Llega su día (la fecha de un encargo no se edita: se mueve sin los disparadores, solo aquí).
    sql(`begin; set local session_replication_role = replica; update operation_encargos set fecha = current_date - 1 where operation_id = (select id from operations where number = '${EN}'); commit`);
    await abre(EN); await clic(det.getByRole('button', { name: 'Salió', exact: true })); ok(await llega(EN, 'confirmed:on_the_way'), 'salió');
    await m.goto(B + `/mercado/${EN}`); ok(await espera(m.getByText('Your order is on the way')), 'el cliente lo ve en camino'); await foto(m, 'en-camino-m');
    await clic(det.getByRole('button', { name: 'Entregado', exact: true })); ok(await llega(EN, 'done'), 'entregado');
    await d.goto(B + `/mercado/${EN}`); ok(await espera(d.getByText('Order delivered')) && !/[¿¡]|Entregado|Factura|Faltaron|Cargo|Devuelto/i.test((await d.locator('[data-pantalla="APP-NEG-MAY-ESTADO"]').innerText()).replaceAll(`Mayorista Prueba ${RUN}`, '')), 'entregado, todo en inglés'); await foto(d, 'en-entregado-d');
    await d.goto(B + `/mercado/${EN}/factura`); ok(await espera(d.locator('[data-factura]').getByText(`Invoice ${EN}`)), 'la factura en inglés'); await foto(d, 'en-factura-d');
    const fs = require('fs'); for (const [n, l] of [[EN, 'en'], [EN, 'es'], [LO, 'es']]) fs.writeFileSync(`${OUT}p3m-factura-${n === EN ? 'entrega' : 'local'}-${l}.pdf`, await (await m.request.get(B + `/mercado/${n}/factura/pdf?l=${l}`)).body());
    await idioma('es');

    console.log('11 · «No, gracias» y cancelar');
    const otroMas = async () => { await carrito(m, [{ item: COLA, q: 4 }]); await cuando(m); await clic(m.getByRole('button', { name: 'Enviar pedido' })); return num(m); };
    const NO = await otroMas(); await abre(NO); await clic(det.getByRole('button', { name: 'Tengo menos' })); await clic(det.getByRole('button', { name: /menos|Restar|Quitar|−|-/i }).first()); await clic(det.getByRole('button', { name: 'Mandar al cliente' })); ok(await espera(det.getByText(/Le dijiste que tienes menos/)), 'la pantalla está lista');
    await m.goto(B + `/mercado/${NO}`); await clic(m.getByRole('button', { name: 'No, gracias' })); ok(await llega(NO, 'cancelled') && await espera(m.getByText('No se cobró nada.', { exact: false })), '«No, gracias»: cancelado y sin cobrar'); await foto(m, 'nogracias-m');
    const CX = await otroMas(); await clic(m.getByRole('button', { name: 'Cancelar pedido' })); ok(await espera(m.locator('[data-may-cancelar]')), 'pregunta antes'); await foto(m, 'cancelar-m'); await clic(m.getByRole('button', { name: 'Sí, cancelar el pedido' }));
    ok(await llega(CX, 'cancelled') && await espera(m.locator('[data-may-estado]').getByText('Pedido cancelado')), 'el cliente lo cancela'); await foto(m, 'cancelado-m');
    const CN = await otroMas(); await abre(CN); await clic(det.getByRole('button', { name: 'Aceptar', exact: true })); await llega(CN, 'confirmed'); await clic(det.getByRole('button', { name: 'Cancelar pedido' }));
    ok(await espera(det.getByText('Falta: por qué lo cancelas.')) && await det.getByRole('button', { name: 'Sí, cancelar' }).isDisabled(), 'sin motivo: el botón, apagado, dice qué falta');
    await clic(det.getByRole('button', { name: /abre ese día/ })); await foto(h, 'cancelar-negocio-d', false); await clic(det.getByRole('button', { name: 'Sí, cancelar' }));
    ok(await llega(CN, 'cancelled') && dev(CN) > 0, 'el negocio lo cancela con motivo y vuelve lo cobrado'); await m.goto(B + `/mercado/${CN}`); ok(await espera(m.getByText(/Te devolvimos \$/)), 'y el cliente lo ve'); await foto(m, 'cancelado-negocio-m');

    console.log('11b · Pasó su hora (S-89)');
    sql(`update operations set sent_at = sent_at - interval '1 day' where business_id = '${N}' and kind = 'market_order' and sent_at > now() - interval '1 day'`); // el tope de solicitudes por persona no se prueba aquí
    // Era para hace `min` minutos: la fecha de un encargo no se edita, se mueve sin los disparadores (solo aquí). El barrido lo ve en su vuelta.
    const era = (no, min, mas = '') => sql(`begin; set local session_replication_role = replica; update operations set scheduled_at = now() - interval '${min} minutes' where number = '${no}'; update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '2 days', cancel_until = now() - interval '2 days' where operation_id = (select id from operations where number = '${no}'); ${mas} commit`);
    const TA = await otroMas(); await abre(TA); await clic(det.getByRole('button', { name: 'Aceptar', exact: true })); await llega(TA, 'confirmed'); era(TA, 40);
    await h.goto(B + `/panel/${N}/hoy`); ok(await espera(h.getByText('VA TARDE').first()), 'en Hoy: va tarde'); await foto(h, 'tarde-lista-d', false); await abre(TA); ok(await espera(det.getByText(/Va tarde: era para/)), 'el detalle dice qué puede hacer el cliente'); await foto(h, 'tarde-panel-d', false);
    await t.goto(B + `/panel/${N}/hoy?det=merc:${TA}`); ok(await espera(t.getByText(/Va tarde: era para/)), 'y en el teléfono'); await foto(t, 'tarde-panel-m');
    await m.goto(B + `/mercado/${TA}`); ok(await espera(m.getByText('Tu pedido se está tardando')), 'el cliente lo ve'); await foto(m, 'tarde-m'); await d.goto(B + `/mercado/${TA}`); ok(await espera(d.getByText('Tu pedido se está tardando')), 'también en la computadora'); await foto(d, 'tarde-d');
    await clic(m.getByRole('button', { name: 'Cancelar y que me devuelvan todo' })); await foto(m, 'tarde-pregunta-m'); await clic(m.getByRole('button', { name: /^Sí, cancel/ }));
    ok(await llega(TA, 'cancelled') && dev(TA) > 0, 'lo cancela y vuelve todo'); ok(await espera(m.locator('[data-may-estado]').getByText('Pedido cancelado')), 'y la página lo dice'); await foto(m, 'tarde-cancelado-m');
    const RE = await otroMas(); await abre(RE); await clic(det.getByRole('button', { name: 'Aceptar', exact: true })); await llega(RE, 'confirmed'); await clic(det.getByRole('button', { name: 'Ya está armado' })); await llega(RE, 'confirmed:ready');
    era(RE, 90, `update operation_events set at = now() - interval '90 minutes' where operation_id = (select id from operations where number = '${RE}');`);
    await abre(RE); ok(await espera(det.getByText(/Está listo y/)), 'armado y nadie viene: lo dice'); await foto(h, 'sinrecoger-panel-d', false); await t.goto(B + `/panel/${N}/hoy?det=merc:${RE}`); ok(await espera(t.getByText(/Está listo y/)), 'y en el teléfono'); await foto(t, 'sinrecoger-panel-m');

    console.log('12 · Quitar la confirmación');
    await a.goto(B + `/admin/negocios/${N}?tab=din`); await decide('Quitar la confirmación', 'Quitar', 'Vende sobre todo al detalle.');
    ok(await est('quitada') && await espera(a.getByText('Confirmación quitada', { exact: true })), 'quitada, con su motivo'); await foto(a, 'confirmado-quitada-d');
    await h.goto(B + `/panel/${N}/vendes/herramienta`); ok(await espera(h.getByText('To’Latino quitó tu confirmación de mayorista.', { exact: false })), 'el panel lo dice');
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ prd3-mayoreo-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try { sql(`update businesses set status = 'suspended' where id = '${N}'`); sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'mercados.mayoreo'`); } catch (e) { console.log(e.message); }
  }
})();
