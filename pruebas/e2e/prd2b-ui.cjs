// Productos P-2b (plan docs/diseno/plan/productos-p2b.md) · La entrega de los encargos con fecha (Comida), en el navegador (teléfono y escritorio): fuera de
// zona se dice por qué; quien encarga elige Entrega, ve la franja, el envío, la propina y lo que no se devuelve; lo que solo se entrega no deja elegir; el
// panel ve la zona antes de aceptar y la calle después; «Listo», repartidor y «En camino» solo en su día; se entrega con el código; y si la franja pasa sin
// salir, se dice y queda «No me llegó»; la foto de lo que llegó dañado: quien la sube, el negocio y Colas, no el repartidor. Datos propios. Uso: node pruebas/e2e/prd2b-ui.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { entrarComo, telLibre, tarjeta, medios, sql } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), N = `prd2bui-${RUN}`, TZ = 'America/New_York', CALLE = `118 E Broad St ${RUN}`;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const verV = async (l) => { for (let i = 0; i < 80; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 1500)); };
const clic = async (l) => (await verV(l)).click();
const foto = async (p, n, full = true) => { await dormir(700); await p.screenshot({ path: OUT + `p2b-${n}.png`, fullPage: full }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const PED = L('pedidos'), AYU = L('ayuda');
const ADM = '5705550199', IMG = `${ENT.S}/p2b-mal-${RUN}.jpg`;

const usuario = (tel, nombre) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), '${nombre}', 'Prd2b', 'hzl', 'es', true) returning id`).split('\n')[0];
const casa = (u, punto, calle, pred) => sql(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ('${u}', 'casa', '${calle}', '3B', '18201', 'hzl', ${pred}, st_geogfromtext('${punto}'), 'numero') returning id`).split('\n')[0];
// Llevar un encargo a hoy, como la base y sin sus disparadores. min: minutos de ahora a que empieza su franja.
const alDia = async (n, min) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
  await c.query(`update operations set scheduled_at = now() + make_interval(mins => $2::int), ready_at = now() + make_interval(mins => $2::int - 15) where number = $1`, [n, min]);
  await c.query(`update operation_encargos set fecha = ((now() + make_interval(mins => $2::int)) at time zone '${TZ}')::date, prep_from = now() - interval '1 minute', cancel_until = now() - interval '1 minute' where operation_id = (select id from operations where number = $1)`, [n, Math.min(min, 0)]);
  await c.query('commit'); } finally { c.release(); } };
const est = (n) => sql(`select o.status || '/' || coalesce(o.stage, '') from operations o where o.number = '${n}'`);
const esperaEst = async (n, v) => { let x; for (let i = 0; i < 60; i++) { x = est(n); if (x === v) return true; await dormir(250); } console.log('    estado:', x); return false; };

(async () => {
  const flag = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = 'productos.encargos'`).split('|');
  const T = { CLI: telLibre(), DUE: telLibre(), REP: telLibre() };
  let b;
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'productos.encargos'`);
    const CLI = usuario(T.CLI, 'Zoraida'), DUE = usuario(T.DUE, 'Dora'), REPU = usuario(T.REP, 'Ramon');
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ('${N}', 'hzl', 'NEG-FOOD', 'Pasteles ${RUN}', 'active', '{menu,pedidos}', '${DUE}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550999')`);
    sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ('${N}', '${DUE}', 'owner', 'Dora', '{all}', 'active')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["00:00","00:00"]]')`);
    sql(`insert into delivery_settings (business_id, pickup, delivery, pay_card, fee_cents, free_over_cents, min_order_cents, zone_mi, travel_min, last_delivery_min, ask_tip) values ('${N}', true, true, true, 400, 20000, 1500, 3, 15, 30, true)
      on conflict (business_id) do update set delivery = true, pickup = true, pay_card = true, fee_cents = 400, free_over_cents = 20000, min_order_cents = 1500, zone_mi = 3, travel_min = 15, last_delivery_min = 30`);
    sql(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${N}', 'acct_sim_${N}', 'enabled', true, true, true)`);
    sql(`insert into encargo_settings (business_id, city_id, dias_max) values ('${N}', 'hzl', 30)`);
    const DRV = sql(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ('${N}', '${REPU}', 'Ramon', '+1${T.REP}', 'auto', 'active', true, now(), now()) returning id`).split('\n')[0];
    const sec = sql(`insert into item_sections (business_id, module, name) values ('${N}', 'menu', '{"es":"Todo","en":"All"}') returning id`).split('\n')[0];
    const item = (es, ch) => sql(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, status, sell) values ('${N}', 'menu', ${sec}, '{"es":"${es}","en":"${es}"}', 3500, 6, '${ch}', 'live', true) returning id`).split('\n')[0];
    const PASTEL = item('Pastel de tres leches', '{pick,dlv}'), CHAROLA = item('Charola de fiesta', '{dlv}');
    for (const i of [PASTEL, CHAROLA]) sql(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days) values (${i}, '${N}', 'hzl', true, 2)`);
    const CERCA = casa(CLI, 'POINT(-75.9746 40.9584)', CALLE, false), LEJOS = casa(CLI, 'POINT(-75.2 40.9584)', `Lejos 9 ${RUN}`, true);
    tarjeta(T.CLI);
    sql(`update delivery_settings set pickup_code = false, proof = true where business_id = '${N}'`); // «Recogí» sin código de recogida; la entrega, con prueba

    await require(require.resolve('sharp', { paths: [__dirname + '/../../apps/web'] }))({ create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 120, b: 95 } } }).jpeg().toFile(IMG);
    b = await chromium.launch(); const err = [];
    const mk = async (movil, tel, nombre) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); });
      await entrarComo(p, tel); return p;
    };
    const m = await mk(true, T.CLI, 'cliente'), d = await mk(false, T.CLI, 'cliente-d');
    // El carrito se arma como lo arma la persona: desde el menú.
    const armar = async (p, nombre) => { await p.goto(B + `/n/${N}?tab=menu`); await clic(p.getByText(nombre)); await clic(p.getByRole('dialog', { name: nombre }).getByRole('button', { name: /^Agregar · / })); };

    console.log('A · fuera de zona y dentro');
    await armar(m, 'Pastel de tres leches');
    await m.evaluate((n) => localStorage.setItem('tl-modo-v1', JSON.stringify({ [n]: 'delivery' })), N);
    await m.goto(B + `/n/${N}/pagar`);
    await verV(m.locator('[data-fuera-zona]').getByText(/lleva hasta 3 mi/));
    ok(await m.getByRole('button', { name: 'No llega a tu dirección' }).count() > 0, 'fuera de zona: se dice por qué y el botón no envía');
    await foto(m, 'fuera-de-zona-m');
    sql(`update user_addresses set is_default = false where user_id = '${CLI}'`); sql(`update user_addresses set is_default = true where id = '${CERCA}'`);
    const encargar = async (p, pref) => {
      await p.goto(B + `/n/${N}/pagar`);
      await verV(p.locator('[data-para-cuando] [role=radio]'));
      await p.locator('[data-para-cuando] [role=radio]').nth(1).click();
      await clic(p.locator('[data-para-cuando]').getByRole('radio', { name: '2:00–3:00 PM', exact: true }));
      const c = (await p.locator('[data-encargo-condiciones]').innerText()).replace(/\s+/g, ' ');
      ok(/Te lo entregan .*entre 2:00 y 3:00 PM/.test(c) && /Total \$/.test(c) && /Todo, cuando el negocio acepta/.test(c) && /gratis hasta el/.test(c) && /Si nadie abre, el envío y la propina no se devuelven/.test(c), `antes de pagar: ${c.slice(0, 330)}`);
      const t = await dice(p);
      ok(/Se entrega en la mano/.test(t) && !/Dejar en la puerta/.test(t) && /Envío \$4/.test(t) && !/Efectivo|en el local/.test(t), 'en la mano, con envío, y solo tarjeta');
      await foto(p, pref);
      await clic(p.getByRole('button', { name: /^Enviar encargo · / })); await p.waitForURL(/\/pedido\/\d+/, { timeout: 30000 });
      return p.url().split('/pedido/')[1].split('?')[0];
    };
    const A = await encargar(m, 'pagar-m');
    await verV(m.getByText('Esperando respuesta')); ok(/2:00 PM–3:00 PM/.test(await m.locator('[data-eta]').innerText()), `#${A}: su franja en el seguimiento`);
    await foto(m, 'seguimiento-espera-m');

    console.log('B · lo que solo se entrega, en escritorio');
    await armar(d, 'Charola de fiesta');
    await d.goto(B + `/n/${N}/pagar`); await verV(d.locator('[data-solo-entrega]')); await verV(d.locator('[data-para-cuando] [role=radio]'));
    ok(await d.getByRole('button', { name: 'Recoger', exact: true }).count() === 0, 'solo entrega: sin elección');
    const C = await encargar(d, 'pagar-d');

    console.log('C · el panel: zona antes, calle después');
    const h = await mk(false, T.DUE, 'panel-d'), tel = await mk(true, T.DUE, 'panel-m');
    await h.goto(B + `/panel/${N}/encargos?det=ped:${A}`); const det = h.locator('aside[data-screen-label="Panel v2 · detalle"]');
    await verV(det.getByText('La dirección completa se ve al aceptar.'));
    ok(!(await dice(h)).includes(CALLE) && /entrega/.test(await det.innerText()), 'sin aceptar: entrega, franja y código postal, sin la calle');
    await foto(h, 'panel-pendiente-d', false); await tel.goto(B + `/panel/${N}/encargos`); await verV(tel.getByText(/Entrega · #/)); await foto(tel, 'panel-agenda-m');
    await clic(det.getByRole('button', { name: /^Aceptar y cobrar \$/ }));
    await verV(det.getByText(CALLE, { exact: false })); ok(true, 'aceptado: la calle se ve');
    ok(/el día de la entrega/.test(await det.innerText()) && !(await vis(det.getByRole('button', { name: 'Salió en camino' }))) && !(await vis(det.getByRole('button', { name: 'Asignar' }))), 'antes de su día: ni repartidor ni «En camino», y dice por qué');
    await foto(h, 'panel-aceptado-d', false);

    console.log('D · su día: listo, repartidor, en camino y entregado con el código');
    await alDia(A, 30); await h.reload();
    await clic(det.getByRole('button', { name: 'Listo', exact: true })); ok(await esperaEst(A, 'confirmed/ready'), '«Listo»');
    await clic(det.getByRole('button', { name: 'Asignar', exact: true }));
    for (let i = 0; i < 60 && sql(`select coalesce(driver_id::text, '') from operations where number = '${A}'`) !== DRV; i++) await dormir(250);
    await tel.goto(B + `/panel/${N}/hoy?det=ped:${A}`); await verV(detalleOPagina(tel).getByRole('button', { name: 'Salió en camino' })); await foto(tel, 'panel-listo-m');
    const r = await mk(true, T.REP, 'repartidor');
    await r.goto(B + `/repartidor?p=${A}`); await verV(r.getByText(/2:00 PM–3:00 PM|LLEGA/)); ok(/ENCARGO /.test(await dice(r)) && /Encargo: se entrega entre .* y .*, en la mano/.test(await dice(r)), 'el repartidor ve que es un encargo y su franja'); await foto(r, 'repartidor-m');
    await clic(r.getByRole('button', { name: 'Recogí, voy en camino' })); ok(await esperaEst(A, 'confirmed/on_the_way'), 'el repartidor sale');
    await m.goto(B + `/pedido/${A}`); await verV(m.getByText('Va en camino').first()); await verV(m.locator('[data-codigo-cliente]'));
    const cod = sql(`select cliente from delivery_codes where operation_id = (select id from operations where number = '${A}')`);
    await foto(m, 'seguimiento-camino-m');
    await tel.goto(B + `/panel/${N}/hoy?det=ped:${A}`); await verV(detalleOPagina(tel).getByText(/En camino|Va en camino/)); ok(true, 'el panel: en camino, no «Entregado»');
    await clic(r.getByRole('button', { name: 'Llegué' })); await clic(r.getByRole('textbox', { name: /CÓDIGO DEL CLIENTE/ })); await r.getByRole('textbox', { name: /CÓDIGO DEL CLIENTE/ }).fill(cod);
    await clic(r.getByRole('button', { name: 'Entregado', exact: true })); ok(await esperaEst(A, 'done/delivered'), 'entregado con el código del cliente');
    await m.goto(B + `/pedido/${A}`); await verV(m.getByText('Entregado').first()); await foto(m, 'seguimiento-entregado-m');

    console.log('E · la franja pasa sin salir');
    await PED.cambiarPaso(N, C, 'aceptar', DUE); await alDia(C, -90);
    await d.goto(B + `/pedido/${C}`); await verV(d.getByText('Todavía no ha salido'));
    ok(await vis(d.getByRole('button', { name: 'Ayuda con el pedido' })) !== null, 'se dice y queda la ayuda'); await foto(d, 'paso-la-franja-d');
    await h.goto(B + `/panel/${N}/encargos?det=ped:${C}`); await verV(det.getByText(/La franja ya pasó y no ha salido/)); await foto(h, 'panel-paso-d', false);
    await m.goto(B + `/pedido/${C}/ayuda?de=compa`); await verV(m.getByText('No me llegó'));
    ok(!/Falta algo|Llegó tarde|Repongan|repongan/.test(await dice(m)), 'solo «No me llegó»'); await clic(m.getByText('No me llegó')); ok(!/repongan/.test(await dice(m)), 'sin reposición'); await foto(m, 'ayuda-no-llego-m');

    console.log('F · cancelar dice qué vuelve');
    await armar(m, 'Pastel de tres leches'); const E = await encargar(m, 'pagar-otra-m');
    await m.goto(B + `/pedido/${E}/cancelar`); await verV(m.locator('[data-que-devuelve]').getByText(/Incluye el envío y la propina/)); ok(/SE LIBERA \$/.test(await dice(m)) && !/NO PAGAS NADA/.test(await dice(m)), 'el pie dice qué es ese monto'); await foto(m, 'cancelar-m');

    console.log('G · llegó dañado, con foto');
    const abrir = async (p) => { await p.goto(B + `/pedido/${A}/ayuda?de=compa`); await clic(p.getByText('Llegó dañado o derramado')); await clic(p.getByRole('button', { name: 'Más', exact: true })); await clic(p.getByRole('button', { name: 'Seguir', exact: true }));
      await verV(p.getByText('Agregar una foto de cómo llegó'));
      const caja = await verV(p.locator('[data-foto-ayuda]')); await caja.locator('input[type=file]').setInputFiles(IMG); await verV(p.getByRole('button', { name: 'Quitar', exact: true })); };
    await abrir(d); await foto(d, 'foto-ayuda-d'); await abrir(m); await foto(m, 'foto-ayuda-m');
    await clic(m.getByRole('button', { name: 'Enviar solicitud' })); await verV(m.getByText('Solicitud enviada')); await verV(m.locator('button[data-foto-ayuda]'));
    const H = sql(`select h.id || '|' || m.id from help_requests h join operations o on o.id = h.operation_id join media m on m.owner_kind = 'help' and m.owner_id = h.id::text where o.number = '${A}'`).split('|');
    ok(H.length === 2, 'la foto quedó unida a su ayuda'); await foto(m, 'foto-pedido-m');
    const pide = (p, w = '') => p.evaluate(async (u) => (await fetch(u)).status, `/api/medios/privada/${H[1]}${w}`);
    await h.goto(B + `/panel/${N}/hoy?det=ped:${A}`); await verV(det.getByText('SU FOTO')); await det.getByText('SU FOTO').scrollIntoViewIfNeeded(); await foto(h, 'foto-panel-d', false);
    await tel.goto(B + `/panel/${N}/hoy?det=ped:${A}`); const dt = detalleOPagina(tel); await verV(dt.getByText('SU FOTO')); await dt.getByText('SU FOTO').scrollIntoViewIfNeeded(); await foto(tel, 'foto-panel-m', false);
    ok(await pide(m) === 200 && await pide(h, '?w=640') === 200 && await pide(r) === 404, 'la abren quien la subió y el negocio; el repartidor, 404');
    const ad = await mk(false, ADM, 'equipo-d'), am = await mk(true, ADM, 'equipo-m');
    ok(await pide(ad) === 404, 'el equipo, sin el caso: 404');
    await AYU.responderAyuda(N, A, 'Lo vamos a revisar.', DUE); await AYU.pedirRevisionAyuda(CLI, A);
    const Q = sql(`select id from queue_items where subject_kind = 'help_request' and subject_id = '${H[0]}'`);
    for (const [p, n] of [[ad, 'foto-colas-d'], [am, 'foto-colas-m']]) { await p.addInitScript(() => { window.__log = []; const T0 = performance.now(), R = (...x) => window.__log.push([Math.round(performance.now() - T0), ...x]); let last = null, c = 0; const f = () => { const e = [...document.querySelectorAll('*')].filter((x) => x.children.length === 0 && x.textContent === 'SU FOTO' && x.getBoundingClientRect().height > 0)[0] || null; if (e !== last) { let top = last, alto = ''; while (top && top.parentElement) top = top.parentElement; if (last && !last.isConnected) alto = (top.tagName + '.' + String(top.className).slice(0, 60) + ' ' + top.outerHTML.slice(0, 160)); R(e ? 'nodo ' + (++c) : 'nada', innerWidth, document.readyState, alto); last = e; } requestAnimationFrame(f); }; requestAnimationFrame(f); window.addEventListener('error', (e) => R('error', e.message)); const ce = console.error; console.error = (...a) => { R('console.error', a.map((z) => (z && z.stack) || String(z)).join(' ').slice(0, 1500)); ce(...a); }; });
      const cons = []; p.on('console', (x) => cons.push(x.type() + ' ' + x.text().slice(0, 1200))); p.on('pageerror', (e) => cons.push('PE ' + (e.stack || e.message).slice(0, 1200))); p.on('request', (r) => { if (/_rsc|admin\/colas/.test(r.url())) cons.push('req ' + r.method() + ' ' + r.url().slice(-120)); });
      await p.goto(B + `/admin/colas?cola=sop&caso=${Q}`); await dormir(6000); console.log('DBG', n, JSON.stringify(await p.evaluate(() => window.__log), null, 1)); console.log('DBG cons', cons.join('\n')); const t = await verV(p.getByText('SU FOTO')); await t.scrollIntoViewIfNeeded().catch((e) => { console.log('DBG scroll', e.message); throw e; }); if (n === 'foto-colas-m') throw new Error('diagnóstico: hasta aquí'); await foto(p, n, false); }
    ok(await pide(ad) === 200 && Number(sql(`select count(*) from audit_entries where action = 'fotos.privada.ver' and target_id = '${H[1]}'`)) >= 1, 'con el caso abierto la ve, y queda constancia');
    await clic(ad.getByRole('button', { name: 'Resolver con un mensaje' })); await verV(ad.getByText(/te va a escribir para acordar/)); ok(!/te reponen/.test(await dice(ad)), 'las respuestas de un encargo no prometen reposición');
    await ad.goto(B + `/admin/transacciones?tab=enc&q=${E}`); await verV(ad.getByText(/Entrega para el .*2:00 PM–3:00 PM/)); await foto(ad, 'foto-transacciones-d');
    console.log('H · salió y no se pudo entregar');
    const ruta = async (n) => { await PED.cambiarPaso(N, n, 'aceptar', DUE); await alDia(n, -10); for (const p of ['listo', 'encamino']) { const x = await PED.cambiarPaso(N, n, p, DUE); if (!x.ok) throw new Error(x.msg.es); } };
    await h.goto(B + `/panel/${N}/encargos?det=ped:${E}`); await verV(det.getByRole('button', { name: /^Aceptar y cobrar / }));
    ok(!/no tienes un repartidor activo/.test(await det.innerText()), 'con repartidor, sin advertencia');
    sql(`update delivery_drivers set status = 'invited' where id = ${DRV}`); await h.reload(); await verV(det.getByText(/hoy no tienes un repartidor activo/));
    ok(await vis(det.getByRole('button', { name: /^Aceptar y cobrar / })) !== null, 'sin repartidor lo advierte y deja aceptar'); await foto(h, 'panel-sin-repartidor-d', false);
    sql(`update delivery_drivers set status = 'active' where id = ${DRV}`); await ruta(E);
    const din = sql(`select total_cents || '|' || (delivery_cents + tip_cents) from operations where number = '${E}'`).split('|').map(Number), usd = (c) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
    for (const [p, dd, n] of [[tel, null, 'm'], [h, det, 'd']]) {
      await p.goto(B + `/panel/${N}/hoy?det=ped:${E}`); const z = dd ?? detalleOPagina(p);
      await clic(z.getByRole('button', { name: 'No se pudo entregar', exact: true })); await clic(z.getByText('No pudimos llevarlo', { exact: true }));
      ok((await (await verV(z.getByRole('button', { name: /^Confirmar y devolver / }))).innerText()).includes(usd(din[0])), `${n}: no pudimos llevarlo, todo (${usd(din[0])})`);
      await clic(z.getByText('Nadie lo recibió', { exact: true })); await verV(z.getByText(/Es todo menos el envío y la propina/));
      const bt = await verV(z.getByRole('button', { name: /^Confirmar y devolver / })); ok((await bt.innerText()).includes(usd(din[0] - din[1])), `${n}: nadie lo recibió, menos envío y propina (${usd(din[0] - din[1])})`);
      await bt.scrollIntoViewIfNeeded(); await foto(p, `noentregado-${n}`, false);
    }
    await clic(det.getByRole('button', { name: /^Confirmar y devolver / })); await verV(det.getByText(/No se pudo entregar: Nadie lo recibió/));
    ok(/El envío y la propina no se devolvieron/.test(await det.innerText()) && est(E).startsWith('cancelled/'), 'cerrado: dice cuánto volvió'); await foto(h, 'noentregado-hecho-d', false);
    for (const [p, n] of [[m, 'm'], [d, 'd']]) { await p.goto(B + `/pedido/${E}`); await verV(p.getByText('Tu encargo no se entregó'));
      ok(/El envío y la propina no se devuelven/.test(await dice(p)) && await vis(p.getByRole('button', { name: 'Ayuda con el pedido' })) !== null, `${n}: su pedido dice por qué y conserva la ayuda`); await foto(p, `noentregado-cliente-${n}`); }
    await m.goto(B + `/pedido/${E}/ayuda?de=compa`); await verV(m.getByText('No me llegó')); const op = await dice(m);
    ok(/Problema con el pago/.test(op) && /Otro problema/.test(op) && !/Llegó tarde|Falta algo/.test(op), 'la ayuda: no me llegó, el pago u otro');
    await ad.goto(B + `/admin/transacciones?q=${E}`); await verV(ad.getByText(/no se entregó: nadie lo recibió/)); await foto(ad, 'noentregado-transacciones-d');
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ prd2b-ui');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try { sql(`update businesses set status = 'suspended' where id = '${N}'`); sql(`update feature_flags set enabled = ${flag[0] === 'true'}, scope = '${flag[1]}', cities = '${flag[2]}' where key = 'productos.encargos'`); } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
