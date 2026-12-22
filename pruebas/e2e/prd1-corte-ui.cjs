// P-1 (DA; plan docs/diseno/plan/productos-p1.md, parte B) · Corte y punto por línea en el navegador, teléfono y computadora: la hoja con todos los
// grupos (obligatorios y opcionales, con su precio) y la nota, dos cortes del mismo producto en dos líneas, editar y quitar, un carrito de antes, una
// opción que cambia de precio antes de enviar, el pedido en el estado, en el panel (opciones y nota destacadas) y en Transacciones (sin la nota).
// Datos propios (corre dos veces seguidas): su mercado, su dueña, su cliente y su admin. Uso: node pruebas/e2e/prd1-corte-ui.cjs (con el servidor arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { entrarComo, telLibre, tarjeta, medios, sql } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = require('crypto').randomBytes(4).toString('hex'), M = `prd1-ui-${RUN}`;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const verV = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).slice(0, 900)); };
const clic = async (l) => (await verV(l)).click();
const espera = async (f, v) => { let x; for (let i = 0; i < 40; i++) { x = f(); if (x === v) return x; await dormir(250); } return x; };
const bi = (es, en) => JSON.stringify({ es, en });
// Nada se sale del ancho de la pantalla.
const sinDesborde = async (p, que) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${que}: nada se sale a lo ancho`);

const usuario = (tel, nombre) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), '${nombre}', 'Prd1', 'hzl', 'es', true) returning id`).split('\n')[0];
function sembrar() {
  const CLI = telLibre(), DUE = telLibre(), ADM = telLibre();
  usuario(CLI, 'Clara'); const due = usuario(DUE, 'Dora'), adm = usuario(ADM, 'Adela');
  sql(`insert into staff_members (user_id, role, status) values ('${adm}', 'admin', 'active'); insert into staff_mfa_pruebas (phone, note) values ('+1${ADM}', 'prd1-corte-ui · Admin propio') on conflict do nothing`);
  sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ('${M}', 'hzl', 'NEG-MERC', 'Carnicería prd1 ${RUN}', 'active', '{pedidos}', '${due}')`);
  sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${M}', '${due}', 'owner', 'Dora', '{all}', 'active')`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${M}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${M}', 'acct_sim_${M}', 'enabled', true, true, true)`);
  sql(`insert into delivery_settings (business_id, pickup, pay_card) values ('${M}', true, true) on conflict (business_id) do update set pickup = true, pay_card = true`);
  for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${M}', '', ${d}, true, '[["00:00","00:00"]]'::jsonb) on conflict do nothing`);
  const grupo = (n, req, max, ops) => sql(`insert into option_groups (business_id, name, required, max_pick, options) values ('${M}', '${n}'::jsonb, ${req}, ${max}, '${JSON.stringify(ops.map(([es, en, cents = 0, on = true]) => ({ es, en, cents, on })))}'::jsonb) returning id`).split('\n')[0];
  const corte = grupo(bi('Corte', 'Cut'), true, 1, [['Entero', 'Whole'], ['En trozos', 'In pieces', 50], ['Molido', 'Ground', 0, false]]);
  const grosor = grupo(bi('Grosor', 'Thickness'), true, 1, [['Grueso', 'Thick', 25], ['Fino', 'Thin']]);
  const adobo = grupo(bi('Adobado', 'Seasoning'), false, 2, [['Con ajo y orégano', 'Garlic and oregano', 100], ['Limón', 'Lime'], ['Picante', 'Spicy', 30]]);
  const item = (n, cents, k, g) => sql(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, sell, status, tax_pct, group_ids) values ('${M}', 'shop', '${n}'::jsonb, ${cents}, '${k}', '${k === 'peso' ? 'lb' : 'u'}', 'none', true, 'live', 0, '{${g.join(',')}}') returning id`).split('\n')[0];
  const res = item(bi('Bistec de la casa', 'House steak'), 700, 'peso', [corte, grosor, adobo]);
  item(bi('Casabe', 'Cassava bread'), 300, 'unid', []);
  tarjeta(CLI);
  return { CLI, DUE, ADM, res, corte, grosor, adobo };
}

(async () => {
  const D = sembrar();
  const b = await chromium.launch(); const err = [];
  const mk = async (o, nombre) => { const cx = await b.newContext({ ...o, deviceScaleFactor: 2 }); await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`));
    p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); }); return p; };
  const TEL = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, DESK = { viewport: { width: 1360, height: 900 } };
  try {
    const c = await mk(TEL, 'cliente'), cd = await mk(DESK, 'cliente-escritorio'), h = await mk(DESK, 'panel'), ht = await mk(TEL, 'panel-telefono'), a = await mk(DESK, 'admin');
    await entrarComo(c, D.CLI); await entrarComo(cd, D.CLI); await entrarComo(h, D.DUE); await entrarComo(ht, D.DUE); await entrarComo(a, D.ADM);
    const hoja = (p) => p.locator('[data-screen-label="Producto · Mercados"]');
    const total = async (p) => (await hoja(p).locator('[data-total-linea]').innerText()).trim();
    const abrir = async (p) => { await p.goto(B + `/n/${M}?tab=svc`); await clic(p.getByText('Bistec de la casa', { exact: true })); await verV(hoja(p)); };
    const radio = (p, n) => hoja(p).getByRole('radio', { name: n });
    const marca = (p, n) => hoja(p).getByRole('checkbox', { name: n });
    const alTope = (p) => hoja(p).locator('[role="dialog"] > div').first().evaluate((e) => { document.activeElement?.blur(); e.scrollTop = 0; });
    const alFondo = (p) => hoja(p).locator('[role="dialog"] > div').first().evaluate((e) => { e.scrollTop = e.scrollHeight; });

    console.log('A · la hoja: todos los grupos, precio de cada opción y la nota');
    await abrir(c);
    ok(!!(await vis(hoja(c).getByText('¿Cómo lo quieres?'))) && !!(await vis(hoja(c).getByText('Grosor', { exact: true }))) && !!(await vis(hoja(c).getByText('Adobado', { exact: true }))), 'salen los tres grupos');
    ok(!!(await vis(hoja(c).getByText('OBLIGATORIO'))) && !!(await vis(hoja(c).getByText('OPCIONAL · HASTA 2'))), 'obligatorio y opcional a la vista');
    ok(!!(await vis(hoja(c).getByText('+$0.50/lb'))) && !!(await vis(hoja(c).getByText('+$1/lb'))) && !(await vis(hoja(c).getByText('Molido'))), 'cada opción con su precio por libra; la apagada no sale');
    ok(!!(await vis(hoja(c).getByRole('button', { name: 'Elige: grosor' }))) && await (await vis(hoja(c).getByRole('button', { name: 'Elige: grosor' }))).isDisabled(), 'sin el grosor no se agrega (no se marca solo lo que cuesta)');
    await clic(radio(c, /2 lb/)); await clic(radio(c, /En trozos/)); await clic(radio(c, /Grueso/)); await clic(marca(c, /Con ajo y orégano/)); await clic(marca(c, /Picante/));
    ok((await marca(c, /Limón/).getAttribute('aria-disabled')) === 'true', 'con dos de dos, la tercera no se puede marcar');
    await clic(marca(c, /Picante/));
    ok((await total(c)) === '$17.50', `total de la línea: 2 lb × $8.75 = ${await total(c)}`);
    const nota = hoja(c).getByRole('textbox', { name: 'Nota para el mostrador' });
    await nota.fill('llámame al 570-555-0199');
    await verV(hoja(c).getByText('En la nota no van teléfonos, correos ni enlaces.'));
    ok(await (await vis(hoja(c).getByRole('button', { name: 'Agregar al pedido' }))).isDisabled(), 'una nota con teléfono avisa y no deja agregar');
    await nota.fill('sin hueso, en trozos chicos'); await verV(hoja(c).getByText('27 / 200'));
    await alTope(c); await c.screenshot({ path: OUT + 'prd1-hoja-arriba-m.png' }); await alFondo(c); await c.screenshot({ path: OUT + 'prd1-hoja-abajo-m.png' });
    await sinDesborde(c, 'hoja');
    await clic(hoja(c).getByRole('button', { name: 'Agregar al pedido' })); await verV(c.getByText(/Ver pedido · 1 producto/));
    await abrir(c); await clic(radio(c, /1 lb/)); await clic(radio(c, /Fino/));
    ok((await total(c)) === '$7', 'el segundo corte: entero y fino, sin recargo');
    await clic(hoja(c).getByRole('button', { name: 'Agregar al pedido' })); await verV(c.getByText(/Ver pedido · 2 productos/));

    console.log('B · el carrito: dos líneas, editar, quitar y un carrito de antes');
    await c.goto(B + `/n/${M}/mercado`); await verV(c.getByText('1 · Tu pedido'));
    const lineas = c.locator('[data-linea]');
    ok((await lineas.count()) === 2, 'dos cortes del mismo producto son dos líneas');
    ok(!!(await vis(c.getByText('Corte: En trozos +$0.50/lb · Grosor: Grueso +$0.25/lb · Adobado: Con ajo y orégano +$1/lb'))) && !!(await vis(c.getByText('«sin hueso, en trozos chicos»'))), 'la línea dice lo elegido, lo que suma y la nota');
    await clic(lineas.nth(1).getByRole('button', { name: 'Editar' })); await verV(hoja(c));
    ok((await radio(c, /Fino/).getAttribute('aria-checked')) === 'true' && (await radio(c, /1 lb/).getAttribute('aria-checked')) === 'true', 'editar abre la hoja con lo que tenía');
    await clic(radio(c, /3 lb/)); await clic(marca(c, /Limón/)); await clic(hoja(c).getByRole('button', { name: 'Guardar cambios' }));
    await verV(c.getByText('3 LB · ESTIMADO')); ok((await lineas.count()) === 2, 'la línea cambió, no se duplicó');
    // Un carrito de antes (o): le falta el grosor → pide elegir; se quita.
    await c.evaluate(([biz, item]) => { const x = JSON.parse(localStorage.getItem('tl-mercado')); x.lines.push({ item, q: 1, o: 0 }); localStorage.setItem('tl-mercado', JSON.stringify(x)); localStorage.setItem('tl-prueba', biz); }, [M, D.res]);
    await c.reload(); await verV(c.getByRole('button', { name: 'Elegir otra vez' }));
    ok((await lineas.count()) === 3 && !!(await vis(c.getByText('Elegir las opciones de Bistec de la casa'))), 'el carrito de antes se ve y pide elegir lo que falta');
    await clic(lineas.nth(2).getByRole('button', { name: 'Quitar' }));
    ok((await lineas.count()) === 2 && !(await vis(c.getByRole('button', { name: 'Elegir otra vez' }))), 'quitar saca esa línea y no otra');

    console.log('C · computadora: hoja y carrito');
    const carro = await c.evaluate(() => localStorage.getItem('tl-mercado'));
    await abrir(cd); await clic(radio(cd, /2 lb/)); await clic(radio(cd, /En trozos/)); await clic(radio(cd, /Grueso/)); await clic(marca(cd, /Con ajo y orégano/));
    await hoja(cd).getByRole('textbox', { name: 'Nota para el mostrador' }).fill('sin hueso, en trozos chicos');
    await alTope(cd); await cd.screenshot({ path: OUT + 'prd1-hoja-arriba-d.png' }); await alFondo(cd); await cd.screenshot({ path: OUT + 'prd1-hoja-abajo-d.png' });
    await cd.evaluate((x) => localStorage.setItem('tl-mercado', x), carro);
    await cd.goto(B + `/n/${M}/mercado`); await verV(cd.getByText('1 · Tu pedido'));
    await cd.screenshot({ path: OUT + 'prd1-carrito-d.png', fullPage: true }); await sinDesborde(cd, 'carrito (computadora)');

    // Sin opciones: con el «+» del menú y después desde la hoja (el número la abre) es la misma línea, no dos.
    await cd.goto(B + `/n/${M}?tab=svc`); const fila = cd.locator('div.grid.min-w-0').filter({ hasText: 'Casabe' });
    const casabe = () => cd.evaluate((it) => JSON.parse(localStorage.getItem('tl-mercado')).lines.filter((l) => l.item !== it).map((l) => l.q).join(','), D.res);
    await clic(fila.getByRole('button', { name: 'Agregar', exact: true })); await verV(fila.getByRole('button', { name: 'Cantidad: 1', exact: true }));
    ok(await casabe() === '1', 'el «+» agrega un casabe'); await clic(fila.getByRole('button', { name: 'Cantidad: 1', exact: true })); await verV(hoja(cd));
    await clic(radio(cd, /^2/)); await clic(hoja(cd).getByRole('button', { name: 'Agregar al pedido' })); await verV(fila.getByRole('button', { name: 'Cantidad: 2', exact: true }));
    ok(await casabe() === '2', `desde la hoja queda la misma línea con 2, no otra (${await casabe()})`);

    console.log('D · cambia un precio antes de enviar y se pide');
    await c.screenshot({ path: OUT + 'prd1-carrito-m.png', fullPage: true }); await sinDesborde(c, 'carrito');
    const libres = () => c.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])');
    const hora = async () => { await dormir(300); if (!(await libres().count())) await clic(c.getByRole('button', { name: 'Mañana', exact: true })); await clic(libres().first()); };
    await hora();
    sql(`update option_groups set options = jsonb_set(options, '{0,cents}', '40') where id = ${D.grosor}`);
    await clic(c.getByRole('button', { name: 'Enviar pedido' }));
    await verV(hoja(c).getByText(/Una opción de «Bistec de la casa» cambió/));
    ok(sql(`select count(*) from operations where business_id = '${M}'`) === '0', 'no hay pedido ni se cambió nada solo: se abre esa línea');
    await c.screenshot({ path: OUT + 'prd1-cambio-m.png' });
    ok(!!(await vis(hoja(c).getByRole('button', { name: 'Elige: grosor' }))), 'lo que cambió queda sin marcar');
    await clic(radio(c, /Grueso/)); await clic(hoja(c).getByRole('button', { name: 'Guardar cambios' }));
    if (!(await vis(c.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"][aria-checked="true"]')))) await hora();
    await clic(c.getByRole('button', { name: 'Enviar pedido' })); await c.waitForURL(/\/mercado\/M-\d+/, { timeout: 30000 });
    const N = c.url().match(/M-\d+/)[0], OP = sql(`select id from operations where number = '${N}'`);
    ok(sql(`select string_agg(unit_price_cents::text, ',' order by id) from operation_lines where operation_id = ${OP}`) === '890,700', `${N}: el precio de cada línea lleva sus opciones ($8.90/lb y $7/lb)`);
    ok(sql(`select string_agg(coalesce(instructions, '-'), '|' order by id) from operation_lines where operation_id = ${OP}`) === 'sin hueso, en trozos chicos|-', 'la nota va en su línea');

    console.log('E · el estado del pedido');
    for (const [p, s] of [[c, 'm'], [cd, 'd']]) {
      await p.goto(B + `/mercado/${N}`); await verV(p.getByText('TUS PRODUCTOS'));
      ok(!!(await vis(p.getByText('Corte: En trozos +$0.50/lb · Grosor: Grueso +$0.40/lb · Adobado: Con ajo y orégano +$1/lb'))) && !!(await vis(p.getByText('«sin hueso, en trozos chicos»'))) && !!(await vis(p.getByText(/Corte: Entero · Grosor: Fino · Adobado: Limón/))), `estado (${s}): opciones con precio y nota por línea`);
      await p.screenshot({ path: OUT + `prd1-estado-${s}.png`, fullPage: true }); await sinDesborde(p, `estado (${s})`);
    }

    console.log('F · el panel de quien corta');
    for (const [p, s] of [[h, 'd'], [ht, 'm']]) {
      await p.goto(B + `/panel/${M}/hoy?det=merc:${N}`); await verV(p.getByText(/Corte: En trozos/));
      ok(!!(await vis(p.getByText(/Nota: «sin hueso, en trozos chicos»/))), `panel (${s}): opciones y nota destacadas en la línea`);
      await p.screenshot({ path: OUT + `prd1-panel-${s}.png`, fullPage: true }); await sinDesborde(p, `panel (${s})`);
    }
    await clic(h.locator('aside[data-screen-label="Panel v2 · detalle"]').getByRole('button', { name: 'Aceptar' }));
    ok(await espera(() => sql(`select status_detail from operations where id = ${OP}`), 'preparando') === 'preparando', 'el mercado acepta');
    await verV(h.getByText(/PESO REAL · LB/)); ok(!!(await vis(h.getByText(/Nota: «sin hueso/))), 'al pesar, la nota sigue a la vista');
    await h.screenshot({ path: OUT + 'prd1-panel-pesar-d.png', fullPage: true });

    console.log('G · Transacciones: opciones y centavos, sin la nota');
    await a.goto(B + `/admin/transacciones?tab=merc&q=${N}`); await clic(a.getByRole('button', { name: 'Ver productos' }));
    await verV(a.getByText(new RegExp(`Productos · pedido ${N}`)));
    ok(!!(await vis(a.getByText(/Corte: En trozos \+\$0\.50\/lb/))) && !(await vis(a.getByText(/sin hueso/))), 'el equipo ve las opciones de cada línea y no la nota');
    await a.screenshot({ path: OUT + 'prd1-admin-d.png', fullPage: true });
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
    console.log('OK prd1-corte-ui');
  } finally {
    // Nada se borra: el pedido queda cancelado y el mercado de la prueba, fuera de la vista.
    sql(`update operations set status = 'cancelled', cancelled_at = now() where business_id = '${M}' and status in ('pending', 'confirmed')`);
    sql(`update businesses set status = 'suspended' where id = '${M}'`);
    await b.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
