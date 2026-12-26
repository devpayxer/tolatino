// F-1 (KZ, LF; plan docs/diseno/plan/fogon-f1.md) · Pedir para otro día en el navegador (teléfono 390 y escritorio), de punta a punta: el negocio cerrado hoy enciende el ajuste en su
// panel; su página dice cuándo abre y deja pedir; en el pago se elige día y hora, con lo lleno y hasta cuándo se cancela; el pedido dice siempre su día y nunca «encargo»; la agenda del
// panel acepta y rechaza; cuenta y Super Admin lo dicen igual, y el equipo lo pausa con motivo. De una cocina en casa solo viaja la zona hasta que acepta (comprobación 20).
// Crea sus datos; al terminar suspende el negocio y deja el interruptor como estaba. Uso: node pruebas/e2e/fogon-f1-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto');
const { detalleOPagina } = require('../lib/detalle.cjs');
const NN = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `f1ui-${RUN}`, CALLE = `77 Fogon ${RUN} St`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 900)); };
const espera = async (l) => { for (let i = 0; i < 48; i++) { if (await vis(l)) return true; await new Promise((r) => setTimeout(r, 250)); } console.log('    la página dice: ' + (await dice(l.page())).slice(0, 900)); return false; };
const foto = async (p, n, full = true) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}f1-${n}.png`, fullPage: full }); };
const persona = (tel, nombre) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), '${nombre}', 'Fogon', 'hzl', 'es', true) returning id`);
const FL = 'comida.proxima_apertura', EN = /\bencargo/i;

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = '${FL}'`).split('|');
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = '${FL}'`);
    const T = { CLI: NN.telLibre(), DUE: NN.telLibre(), ADM: NN.telLibre() };
    persona(T.CLI, 'Zoraida'); const due = persona(T.DUE, 'Dora'), adm = persona(T.ADM, 'Adela');
    sql(`insert into staff_members (user_id, role, status) values ('${adm}', 'admin', 'active'); insert into staff_mfa_pruebas (phone, note) values ('+1${T.ADM}', 'fogon-f1-ui · Admin propio') on conflict do nothing`);
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, geo_publico, address, phone, owner_user_id) values ('${N}', 'hzl', 'NEG-FOOD', 'Sazón de Prueba ${RUN}', 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), st_geogfromtext('POINT(-75.9746 40.9584)'), '${CALLE}', '+15705550999', '${due}')`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${N}', '${due}', 'owner', 'Dora', '{all}', 'active')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    // Hoy cerrado; los demás días, de 11 a 6.
    const hoy = Number(sql(`select extract(dow from now() at time zone 'America/New_York')`));
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, ${d !== hoy}, '${d === hoy ? '[]' : '[["11:00","18:00"]]'}')`);
    sql(`insert into delivery_settings (business_id, pickup, pay_card, auto_accept) values ('${N}', true, true, true) on conflict (business_id) do update set pickup = true, pay_card = true, auto_accept = true`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
    const sec = sql(`insert into item_sections (business_id, module, name) values ('${N}', 'menu', '{"es":"De la casa","en":"House"}') returning id`);
    const item = (es, en, cents, de) => sql(`insert into items (business_id, module, section_id, name, descr, price_cents, photos, tax_pct, channels, stock_mode, stock_left) values ('${N}', 'menu', ${sec}, '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${cents}, (select photos from items where business_id = 'sabor-dominicano' and name->>'es' = '${de}' limit 1), 6, '{pick}', 'none', 0) returning id`);
    item('Mofongo con pernil', 'Mofongo with pork', 1600, 'La bandera'); item('Arroz con habichuelas', 'Rice and beans', 700, 'Tres leches');
    NN.tarjeta(T.CLI);

    b = await chromium.launch(); const err = [];
    const TEL = { ...devices['iPhone 13'], defaultBrowserType: undefined }, DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
    const mk = async (o, tel, n) => { const c = await b.newContext(o); await c.addInitScript((x) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [x]: 'pickup' })), N); const p = await c.newPage(); await NN.entrarComo(p, tel);
      p.on('pageerror', (e) => err.push(`${n}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push(`${n}: ${x.text()}`); }); return p; };
    const m = await mk(TEL, T.CLI, 'cliente-tel'), d = await mk(DESK, T.CLI, 'cliente'), h = await mk(DESK, T.DUE, 'panel'), t = await mk(TEL, T.DUE, 'panel-tel'), a = await mk(DESK, T.ADM, 'admin');

    console.log('1 · Apagado de fábrica: cerrado es cerrado');
    await m.goto(B + `/n/${N}?tab=menu`); ok(await espera(m.getByText('Mofongo con pernil')) && !/Pide desde ahora/.test(await dice(m)), 'su página no ofrece otro día');

    console.log('2 · El negocio lo enciende');
    await t.goto(B + `/panel/${N}/hoy?det=apr`); ok(await espera(t.getByText('Recibir pedidos cuando estás cerrado')) && await espera(t.getByText('PARA CUÁNDO PUEDEN PEDIR')), 'el ajuste abre por su enlace');
    await clic(detalleOPagina(t).getByRole('button', { name: '7 días', exact: true })); await clic(detalleOPagina(t).getByRole('button', { name: 'Guardar', exact: true })); ok(await espera(t.getByText('Guardado.', { exact: false })), 'guardado en el teléfono');
    ok(sql(`select dias || '|' || cierre_min || '|' || coalesce(cap_dia, 0) from apertura_settings where business_id = '${N}'`) === '7|0|0', 'y en la base');
    sql(`update apertura_settings set cap_media = 1 where business_id = '${N}'`);
    await h.goto(B + `/panel/${N}/hoy?det=apr`); ok(await espera(h.getByText(/Hoy tus clientes pueden pedir desde el/)) && await espera(h.getByText('SE PIDE HASTA')), 'dice cómo queda hoy'); await foto(h, 'ajuste-d', false);
    await t.goto(B + `/panel/${N}/hoy?det=apr`); ok(await espera(t.getByText('SE PIDE HASTA')), 'y en el teléfono'); await foto(t, 'ajuste-m');

    console.log('3 · Pedir con el local cerrado');
    await m.goto(B + `/n/${N}?tab=menu`); ok(await espera(m.getByText(/Abre mañana a las 11:00 AM/)), 'su página dice cuándo abre'); await foto(m, 'ficha-m', false);
    await d.goto(B + `/n/${N}?tab=menu`); ok(await espera(d.getByText(/Abre mañana a las 11:00 AM/)), 'en computadora también'); await foto(d, 'ficha-d', false);
    const armar = async (p) => { await p.goto(B + `/n/${N}?tab=menu`); await clic(p.getByText('Mofongo con pernil')); await clic(p.getByRole('dialog', { name: 'Mofongo con pernil' }).getByRole('button', { name: /^Agregar · / })); await p.waitForTimeout(500); await p.goto(B + `/n/${N}/pagar`); return espera(p.locator('[data-para-cuando]').getByRole('radio').first()); };
    const hora = (p, x) => p.locator('[data-para-cuando]').getByRole('radio', { name: x, exact: true });
    ok(await armar(m), 'el pago ofrece los días'); await clic(hora(m, '12:00 PM'));
    ok(await espera(m.locator('[data-cancela-hasta]')) && /Retenemos \$/.test(await dice(m)) && !EN.test(await dice(m)), 'dice hasta cuándo se cancela y que se retiene; nunca «encargo»'); await foto(m, 'pagar-m');
    await clic(m.getByRole('button', { name: /^(Enviar|Hacer|Pagar|Pedir).* · \$/ })); await m.waitForURL(/\/pedido\/\d+/, { timeout: 20000 });
    const P1 = m.url().split('/pedido/')[1].split('?')[0];
    ok(sql(`select e.clase || '|' || o.status || '|' || to_char(o.scheduled_at at time zone 'America/New_York', 'HH24:MI') from operations o join operation_encargos e on e.operation_id = o.id where o.number = '${P1}'`) === 'apertura|pending|12:00', `#${P1}: pendiente aunque el negocio acepte solo los de hoy`);
    let x = await dice(m); ok(await espera(m.getByText(/Para (mañana|el )/)) && /12:00 PM/.test(x) && !EN.test(x) && !/En la cocina/.test(x), 'el pedido dice su día y nunca «encargo»'); await foto(m, 'pedido-m');
    // Escritorio, y una cocina en casa: la hora que ya se llenó, y solo la zona.
    sql(`update businesses set works_from_home = true where id = '${N}'`);
    ok(await armar(d), 'el pago en escritorio'); ok(await espera(d.locator('[data-para-cuando]').getByRole('radio', { name: /12:00 · Lleno/ })), 'la media hora llena se ve llena');
    ok(await espera(d.getByText('Zona de Hazleton')) && !(await d.content()).includes(CALLE), 'cocina en casa: solo la zona, y la calle no viaja'); await clic(hora(d, '1:00 PM')); await foto(d, 'pagar-d');
    await clic(d.getByRole('button', { name: /^(Enviar|Hacer|Pagar|Pedir).* · \$/ })); await d.waitForURL(/\/pedido\/\d+/, { timeout: 20000 }); const P2 = d.url().split('/pedido/')[1].split('?')[0];
    ok(await espera(d.getByText('Zona de Hazleton')) && !(await d.content()).includes(CALLE), 'en el pedido tampoco, hasta que acepte'); await foto(d, 'pedido-d');

    console.log('4 · La agenda del negocio');
    await t.goto(B + `/panel/${N}/hoy`); ok(await espera(t.getByText('Pedidos para otro día', { exact: true })) && await espera(t.getByText('2 esperan tu respuesta')), 'Hoy lleva a la agenda'); await foto(t, 'hoy-m');
    await t.goto(B + `/panel/${N}/otro-dia`); ok(await espera(t.getByText('ESPERAN TU RESPUESTA · 2')) && !EN.test(await dice(t).then((s) => s.replace(/Encargos/g, ''))), 'los dos, por contestar'); await foto(t, 'agenda-m');
    await h.goto(B + `/panel/${N}/otro-dia`); ok(await espera(h.getByText('ESPERAN TU RESPUESTA · 2')), 'en computadora, los mismos dos'); await foto(h, 'agenda-d', false);
    await clic(h.getByRole('button', { name: 'Aceptar', exact: true }).nth(1)); ok(await espera(h.getByText('ACEPTADOS · 1')), 'aceptar pasa abajo');
    ok(sql(`select o.status || '|' || o.stage || '|' || p.status from operations o join payments p on p.operation_id = o.id where o.number = '${P2}'`) === 'confirmed|accepted|captured', 'y se cobró al aceptar'); await foto(h, 'agenda-aceptado-d', false);
    await d.goto(B + `/pedido/${P2}`); ok(await espera(d.getByText(CALLE, { exact: false })) && !EN.test(await dice(d)), 'aceptado: ahora sí ve la dirección');
    await clic(h.getByRole('button', { name: 'Rechazar', exact: true })); ok(await espera(h.getByText(new RegExp(`#${P1}`))), 'rechazar abre el pedido para confirmarlo'); await foto(h, 'rechazar-d', false);
    await t.goto(B + `/panel/${N}/pagina/hor`); ok(await espera(t.getByText(/Tienes 2 pedidos para otro día/)), 'el horario avisa de lo que sigue en pie');

    console.log('5 · La cuenta, y cancelar');
    await m.goto(B + '/cuenta/pedidos'); ok(await espera(m.getByText(new RegExp(`#${P1} · PARA RECOGER · PARA EL`))) && !EN.test(await dice(m)), '«Mis pedidos» dice el día'); await foto(m, 'mis-pedidos-m', false);
    await m.goto(B + `/pedido/${P1}`); await clic(m.getByRole('button', { name: 'Cancelar pedido', exact: true })); ok(await espera(m.locator('[data-que-devuelve]')) && !EN.test(await dice(m)), 'cancelar habla de un pedido'); await clic(m.getByRole('button', { name: /^Sí, cancelar/ }));
    ok(await espera(m.getByText('Pedido cancelado')) && sql(`select status from operations where number = '${P1}'`) === 'cancelled', 'cancelado');

    console.log('6 · El Super Admin');
    await a.goto(B + '/admin/transacciones?tab=dia'); x = await dice(a); ok(await espera(a.getByText(new RegExp(`#${P2}`))) && /PEDIDOS PARA OTRO DÍA VIVOS AHORA/.test(x), 'Transacciones › Para otro día'); await foto(a, 'admin-tx-d', false);
    await a.goto(B + `/admin/transacciones?tab=enc&q=${P2}`); await a.waitForTimeout(600); ok(!(await vis(a.getByText(new RegExp(`^#${P2} `)))), 'y no sale entre los encargos');
    await a.goto(B + `/admin/negocios/${N}?tab=vende`); ok(await espera(a.getByText('Pedidos para otro día', { exact: true })) && await espera(a.getByText(/Hasta 7 días · se pide hasta abrir/)), 'Negocios 360° dice su ajuste'); await foto(a, 'admin-360-d', false);
    sql(`update businesses set modules_off = modules_off || '{"otrodia":{"reason":"Reportes de clientes"}}' where id = '${N}'`);
    await h.goto(B + `/panel/${N}/hoy?det=apr`); ok(await espera(h.getByText(/To’Latino lo pausó en tu negocio.*Reportes de clientes/)), 'pausado: el dueño ve el motivo');
    await m.goto(B + `/n/${N}?tab=menu`); await espera(m.getByText('Mofongo con pernil')); ok(!/Pide desde ahora/.test(await dice(m)), 'y su página deja de ofrecerlo');
    ok(sql(`select status from operations where number = '${P2}'`) === 'confirmed', 'el aceptado sigue en pie');
    sql(`update feature_flags set enabled = false where key = '${FL}'`); await h.goto(B + `/panel/${N}/otro-dia`); ok(await espera(h.getByText('ACEPTADOS · 1')), 'con la ciudad apagada la agenda sigue');
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ fogon-f1-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try { sql(`update businesses set status = 'suspended' where id = '${N}'`); sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = '${FL}'`); } catch (e) { console.log(e.message); }
  }
})();
