// A-1 · Pedidos sin callejón, pieza 7 (docs/diseno/plan/a1-pedidos-sin-callejon.md): las pantallas del panel y del repartidor, en el navegador (teléfono y
// escritorio). Comida: «Nadie abre» del repartidor (qué falta, foto, avisar sin cerrar), lo que falta en el panel, «No se pudo entregar», el monto que cambió y
// el aviso de que lleva demasiado en camino. Mercados: cancelar un pedido aceptado, cerrar uno en camino y la ayuda que lleva a cerrarlo. Tiendas: el envío
// que no se pudo entregar. Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/a1-ui-panel.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { entrarComo, telLibre, medios } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), F = `a1uf-${RUN}`, M = `a1um-${RUN}`, T = `a1ut-${RUN}`;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const verV = async (l) => { for (let i = 0; i < 100; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 2000)); };
const clic = async (l) => (await verV(l)).click();
const hasta = async (f, m) => { for (let i = 0; i < 80; i++) { if (await f()) return ok(true, m); await dormir(250); } ok(false, m); };
// La captura, con lo pedido a la vista; nada se sale a lo ancho.
const foto = async (p, n, ver) => { if (ver) await (await verV(ver)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(600); await p.screenshot({ path: OUT + `a1-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
const tactil = async (l, n) => ok((await (await verV(l)).boundingBox()).height >= 44, `${n}: táctil de 44 px o más`);

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const replica = (f) => D.tx(async (c) => { await c.query('set local session_replication_role = replica'); return f(c); });
let NUM = Number(String(Date.now()).slice(-7)), CLI, DUE, ITEM;
const DRV = {};
const usuario = async (tel, nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'A1ui', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, nombre])).id;
const evento = (m, kind, uid, hace) => db.query(`insert into operation_events (operation_id, kind, actor, actor_id, note, at) values ($1::bigint, $2, 'member', $3, '{"es":"a1","en":"a1"}', now() - make_interval(mins => $4::int))`, [m.op, kind, uid, hace]);
/* Un pedido aceptado con su cobro en el simulador. kind: order | market_order | hold. o.camino: ya salió (hace o.hace minutos). */
async function pedido(b, kind, o = {}) {
  const num = `${kind === 'hold' ? 'A-' : kind === 'market_order' ? 'M-' : ''}7${String(++NUM).padStart(8, '0')}`, merc = kind === 'market_order', flete = 300, propina = merc || kind === 'hold' ? 0 : 200, total = 2500 + flete + propina, pay = o.pay ?? 'held';
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status, delivery_cents, confirmed_at, tip_cents)
      values ($1, $2, 'hzl', $3, $4, 'confirmed', $5, $6, 'delivery', now(), $7::jsonb, 2500, $8, 'app', gen_random_uuid(), true, $9, $10, now(), $11) returning id::text`,
    [num, kind, b, CLI, merc ? (o.camino ? 'camino' : 'preparando') : null, o.camino ? 'on_the_way' : 'accepted',
      JSON.stringify({ est_cents: 2500, dia: hoyCiudad(), hora: 840, como: kind === 'hold' ? 'envio' : undefined, ship_days: '1-2', to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: null } }), total, pay, flete, propina])).id;
  await db.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2::bigint, '{"es":"Arroz con pollo","en":"Chicken and rice"}', 2, 1250, 2500, 0, '[]')`, [op, merc ? ITEM : null]);
  const pi = `pi_sim_a1ui_${RUN}_${num}`, cap = pay === 'captured';
  await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, $4, $5, 0, 'pm_sim_visa_4242', 'manual')`, [pi, total, `acct_sim_${b}`, cap ? 'succeeded' : 'requires_capture', cap ? total : 0]);
  await db.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated, payment_method)
    values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, $5, 0, $6, 'visa', '4242', now(), case when $6 = 'captured' then now() end, true, 'pm_sim_visa_4242')`, [op, CLI, b, pi, total, pay]);
  const m = { num, op, b, total, pi };
  if (o.camino) await evento(m, 'on_the_way', DUE, o.hace ?? 10);
  if (o.rep) { await db.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [op, DRV[b]]); await evento(m, 'driver_assigned', DUE, 120); }
  return m;
}
const est = (m) => q1(`select status as st, cancel_reason as motivo from operations where id = $1::bigint`, [m.op]);
const esperaCerrado = (m, motivo) => hasta(async () => { const e = await est(m); return e.st === 'cancelled' && (!motivo || e.motivo === motivo); }, `#${m.num}: cerrado${motivo ? ` (${motivo})` : ''}`);

(async () => {
  const flag = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.llamada_oculta'`);
  const IMG = `${ENT.S}/a1-puerta-${RUN}.jpg`;
  let b;
  try {
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'reparto.llamada_oculta'`);
    const TEL = { CLI: telLibre(), DUE: telLibre(), REP: telLibre() };
    CLI = await usuario(TEL.CLI, 'Zoraida'); DUE = await usuario(TEL.DUE, 'Dora'); const REPU = await usuario(TEL.REP, 'Ramon');
    for (const [n, cat, nombre] of [[F, 'NEG-FOOD', 'Comida'], [M, 'NEG-MERC', 'Mercado'], [T, 'NEG-TIENDA', 'Tienda']]) {
      await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ($1, 'hzl', $2, $3, 'active', '{menu,pedidos}', $4, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550199')`, [n, cat, `${nombre} a1 ${RUN}`, DUE]);
      await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Dora', '{all}', 'active')`, [n, DUE]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [n, `acct_sim_${n}`]);
      await db.query(`insert into delivery_settings (business_id, delivery, pay_card, auto_offer, proof) values ($1, true, true, false, false) on conflict (business_id) do update set delivery = true, pay_card = true, auto_offer = false, proof = false`, [n]);
    }
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [M])).id;
    ITEM = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, stock_left) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1250, 0, '{pick}', 'qty', 10) returning id::text`, [M, sec])).id;
    DRV[F] = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, $2, 'Ramon', $3, 'auto', 'active', true, now(), now()) returning id::text`, [F, REPU, `+1${TEL.REP}`])).id;

    const C1 = await pedido(F, 'order', { camino: true, rep: true, pay: 'captured', hace: 90 }); // con repartidor, pasado el plazo
    const C2 = await pedido(F, 'order', { camino: true, pay: 'captured' });
    const M1 = await pedido(M, 'market_order');
    const M2 = await pedido(M, 'market_order', { camino: true, hace: 90 });
    const M3 = await pedido(M, 'market_order', { camino: true, hace: 90 });
    const T1 = await pedido(T, 'hold', { camino: true, hace: 6 * 24 * 60 });

    await require(require.resolve('sharp', { paths: [__dirname + '/../../apps/web'] }))({ create: { width: 800, height: 600, channels: 3, background: { r: 120, g: 95, b: 70 } } }).jpeg().toFile(IMG);
    b = await chromium.launch(); const err = [];
    const mk = async (movil, tel, nombre) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => { console.log('    pageerror', nombre, e.message.slice(0, 300)); err.push(`${nombre}: ${e.message}`); }); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); });
      await entrarComo(p, tel); return p;
    };
    const h = await mk(false, TEL.DUE, 'panel-d'), t = await mk(true, TEL.DUE, 'panel-m'), r = await mk(true, TEL.REP, 'repartidor'), rd = await mk(false, TEL.REP, 'repartidor-d');
    const det = h.locator('aside[data-screen-label="Panel v2 · detalle"]');
    const ir = async (p, m, tipo) => { await p.goto(B + `/panel/${m.b}/hoy?det=${tipo}:${m.num}`); return p === h ? det : detalleOPagina(p); };
    const abrir = async (z) => clic(z.getByRole('button', { name: 'No se pudo entregar', exact: true }));
    const confirmar = (z) => verV(z.getByRole('button', { name: /^Confirmar/ }));

    console.log('A · Comida: lo que falta del repartidor, en el panel');
    for (const [p, n] of [[h, 'd'], [t, 'm']]) {
      const z = await ir(p, C1, 'ped'); await verV(z.getByText(/Lleva más de lo esperado en camino/)); await foto(p, `panel-tarde-${n}`);
      await abrir(z); await clic(z.getByText('Nadie lo recibió', { exact: true }));
      await verV(z.getByText(/falta del repartidor: esperar 5 minutos desde que llegó; llamar 2 veces .*; la foto de la puerta/));
      const bt = await confirmar(z); ok(await bt.isDisabled(), `${n}: sin las pruebas no se puede confirmar «Nadie lo recibió»`); await tactil(z.getByRole('button', { name: /^Confirmar/ }), n);
      ok(/SI NADIE LO RECIBIÓ, VUELVE \$0/i.test((await z.innerText()).replace(/\s+/g, ' ')) && /SI NO PUDIMOS LLEVARLO, VUELVE \$30/i.test((await z.innerText()).replace(/\s+/g, ' ')), `${n}: cuánto vuelve con cada motivo`);
      await foto(p, `panel-faltan-${n}`, z.getByText(/falta del repartidor/));
    }

    console.log('B · el repartidor: nadie abre');
    await r.goto(B + `/repartidor?p=${C1.num}`); await clic(r.getByRole('button', { name: 'Llegué', exact: true }));
    await clic(r.getByRole('button', { name: 'Nadie abre', exact: true })); await verV(r.getByText(/Faltan [45]:\d\d/)); await verV(r.getByText(/0 de 2/));
    const avisarB = () => r.getByRole('button', { name: 'Avisar al negocio: nadie abre' });
    ok(await (await verV(avisarB())).isDisabled(), 'sin las tres, no se avisa'); await tactil(r.getByRole('button', { name: 'Llamar al cliente' }).first(), 'llamar');
    await foto(r, 'repartidor-faltan-m', r.getByText(/0 de 2/));
    await rd.goto(B + `/repartidor?p=${C1.num}`); await clic(rd.getByRole('button', { name: 'Nadie abre', exact: true })); await verV(rd.getByText(/0 de 2/)); await foto(rd, 'repartidor-faltan-d', rd.getByText(/0 de 2/));
    // Pasan los 6 minutos y hace sus dos llamadas (como en la base: el reloj y la red no se esperan en la prueba).
    await replica(async (c) => {
      await c.query(`update operation_events set at = now() - interval '6 minutes' where operation_id = $1::bigint and kind = 'driver_arrived'`, [C1.op]);
      for (let i = 0; i < 2; i++) await c.query(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, status, provider, expires_at, created_at, pin_salt, pin_hash, claimed_at, rang_at, call_ref, ended_at)
        values ('hzl', $1::bigint, 'driver', $2, 'customer', 'missed', 'simulador', now(), now() - interval '4 minutes', $3, $3 || $3, now() - $4::int * interval '100 seconds', now() - $4::int * interval '100 seconds', 'a1ui-' || $3, now() - $4::int * interval '100 seconds' + interval '25 seconds')`, [C1.op, REPU, crypto.randomBytes(16).toString('hex'), 2 - i]);
    });
    await verV(r.getByText(/2 de 2/)); await verV(r.getByText('Cumplidos.'));
    await clic(r.getByRole('button', { name: 'Tomar foto' })); await r.locator('input[type=file][capture]').setInputFiles(IMG); await verV(r.getByRole('button', { name: 'Otra foto' }));
    await foto(r, 'repartidor-listo-m', avisarB());
    await clic(avisarB()); await verV(r.getByText(/Ya avisaste al negocio\. El pedido sigue abierto/)); await foto(r, 'repartidor-avisado-m', r.getByText(/Ya avisaste al negocio/));
    ok((await est(C1)).st === 'confirmed', 'avisar no cierra el pedido');

    console.log('C · el negocio lo cierra');
    { const z = await ir(h, C1, 'ped'); await abrir(z); await clic(z.getByText('Nadie lo recibió', { exact: true })); await verV(z.getByText(/No se devuelve nada: el pedido se preparó/));
      const bt = await confirmar(z); await hasta(async () => !(await bt.isDisabled()), 'con las pruebas, se puede'); await foto(h, 'panel-nadie-d', z.getByText(/No se devuelve nada/)); await bt.click(); }
    await esperaCerrado(C1, 'enc_nadie'); await verV(det.getByText(/No se pudo entregar: Nadie lo recibió/)); ok(/No se devolvió nada/.test(await det.innerText()), 'cerrado: dice que no volvió nada'); await foto(h, 'panel-nadie-hecho-d', det.getByText(/No se devolvió nada/));

    console.log('D · el monto cambió mientras se confirmaba');
    { const z = await ir(t, C2, 'ped'); await abrir(z); await clic(z.getByText('No pudimos llevarlo', { exact: true })); await verV(z.getByRole('button', { name: 'Confirmar y devolver $30' }));
      await db.query(`update payments set refunded_cents = 500, status = 'partially_refunded' where operation_id = $1::bigint`, [C2.op]); await db.query(`update sim_intents set refunded_cents = 500 where id = $1`, [C2.pi]);
      await clic(z.getByRole('button', { name: 'Confirmar y devolver $30' })); await verV(t.getByText(/El monto cambió: ahora se devuelven \$25/));
      await verV(z.getByRole('button', { name: 'Confirmar y devolver $25' })); ok((await est(C2)).st === 'confirmed', 'con el monto viejo no se hizo nada; se vuelve a mostrar el nuevo'); await foto(t, 'panel-cambio-m', z.getByRole('button', { name: 'Confirmar y devolver $25' }));
      await clic(z.getByRole('button', { name: 'Confirmar y devolver $25' })); }
    await esperaCerrado(C2, 'enc_no_llevado');

    console.log('E · Mercados: cancelar un pedido aceptado');
    for (const [p, n] of [[h, 'd'], [t, 'm']]) {
      const z = await ir(p, M1, 'merc'); await clic(z.getByRole('button', { name: 'Cancelar pedido', exact: true }));
      const si = await verV(z.getByRole('button', { name: 'Sí, cancelar' })); ok(await si.isDisabled(), `${n}: sin motivo no se cancela`);
      await clic(z.getByText('Se acabó un producto', { exact: true })); await foto(p, `merc-cancelar-${n}`, z.getByRole('button', { name: 'Sí, cancelar' }));
    }
    await clic(det.getByRole('button', { name: 'Sí, cancelar' })); await esperaCerrado(M1, 'agotado'); await verV(det.getByText(/Cancelado: Se acabó un producto/)); await foto(h, 'merc-cancelado-d', det.getByText(/Cancelado: Se acabó/));

    console.log('F · Mercados: en camino, no se pudo entregar');
    for (const [p, n] of [[h, 'd'], [t, 'm']]) {
      const z = await ir(p, M2, 'merc'); await verV(z.getByText(/Lleva más de lo esperado en camino/)); await abrir(z); await clic(z.getByText('No pudimos llevarlo', { exact: true }));
      await verV(z.getByRole('button', { name: 'Confirmar y soltar $28' })); await foto(p, `merc-noentregado-${n}`, z.getByRole('button', { name: 'Confirmar y soltar $28' }));
    }
    await clic(det.getByRole('button', { name: 'Confirmar y soltar $28' })); await esperaCerrado(M2, 'enc_no_llevado'); await verV(det.getByText(/No se pudo entregar: El negocio no pudo llevarlo/)); ok(true, 'cerrado y dicho en el detalle');

    console.log('G · la ayuda lleva a «No se pudo entregar»');
    const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
    const pedida = await cargarApp('apps/web/lib/ayuda-cita.ts', S).pedirAyudaCita(CLI, M3.num, { reason: 'nollego', wants: 'rev', body: 'Llevo rato esperando y no llega' }); ok(pedida.ok, `la clienta dice «No me llegó» ${JSON.stringify(pedida)}`);
    for (const [p, n] of [[t, 'm'], [h, 'd']]) {
      const z = await ir(p, M3, 'merc'); await verV(z.getByText('No le llegó', { exact: true })); ok(!/No me llegó/.test(await z.innerText()), `${n}: el negocio lo lee en tercera persona`);
      await clic(z.getByText('Proponer otra cosa', { exact: true })); const campo = z.getByRole('textbox').last(); await (await verV(campo)).fill('Lo revisamos contigo');
      await (await verV(z.getByRole('textbox').first())).fill('10'); await clic(z.getByRole('button', { name: 'Enviar respuesta' }));
      await verV(z.getByText(/Ciérralo con «No se pudo entregar», aquí abajo/)); await foto(p, `ayuda-cerrar-${n}`, z.getByRole('button', { name: 'No se pudo entregar', exact: true }));
    }
    await abrir(det); await verV(det.getByRole('button', { name: 'Confirmar y soltar $28' })); ok(true, 'el botón abre el cierre con «No pudimos llevarlo» ya elegido');
    await clic(det.getByRole('button', { name: 'Confirmar y soltar $28' })); await esperaCerrado(M3, 'enc_no_llevado');

    console.log('H · Tiendas: el envío que no se pudo entregar');
    for (const [p, n] of [[h, 'd'], [t, 'm']]) {
      const z = await ir(p, T1, 'apt'); await verV(z.getByText(/Lleva más de lo esperado en camino/)); await abrir(z); await verV(z.getByText('No pudimos llevarlo', { exact: true }));
      ok(await z.getByText('Nadie lo recibió', { exact: true }).count() === 0, `${n}: en Tiendas solo «No pudimos llevarlo»`);
      await clic(z.getByText('No pudimos llevarlo', { exact: true })); await foto(p, `tienda-noentregado-${n}`, z.getByRole('button', { name: 'Confirmar y soltar $28' }));
    }
    await clic(det.getByRole('button', { name: 'Confirmar y soltar $28' })); await esperaCerrado(T1, 'enc_no_llevado'); await verV(det.getByText(/No se pudo entregar: El negocio no pudo llevarlo/)); await foto(h, 'tienda-hecho-d', det.getByText(/Las unidades no vuelven solas/));
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ a1-ui-panel');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try {
      await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[F, M, T]]);
      if (flag) await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.llamada_oculta'`, [flag.enabled, flag.scope, flag.cities]);
    } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
