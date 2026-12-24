// A-1 · Pedidos sin callejón, pieza 8: las pantallas del cliente y del Super Admin, en el navegador (teléfono y escritorio), con los tres tipos de pedido.
// Cliente: el aviso de que lleva demasiado en camino con su salida a la ayuda, el pedido cerrado sin entregarse (qué pasó y qué fue del dinero) y el cancelado
// por el negocio o por el equipo. Super Admin: cancelar lo aceptado, la alerta de lo que nadie cerró, la ayuda de lo que solo está retenido y el detalle del
// cierre con sus pruebas y la foto (auditada). Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/a1-ui-cliente.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { entrarComo, telLibre, medios } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), F = `a1cf-${RUN}`, M = `a1cm-${RUN}`, T = `a1ct-${RUN}`;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const dice = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const verV = async (l) => { for (let i = 0; i < 100; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await dice(l.page())).slice(0, 2000)); };
const clic = async (l) => (await verV(l)).click();
const hasta = async (f, m) => { for (let i = 0; i < 80; i++) { if (await f()) return ok(true, m); await dormir(250); } ok(false, m); };
// La captura, con lo pedido a la vista; nada se sale a lo ancho.
const foto = async (p, n, ver) => { if (ver) await (await verV(ver)).evaluate((e) => e.scrollIntoView({ block: 'center' })); await dormir(600); await p.screenshot({ path: OUT + `a1-cli-${n}.png` }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); };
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
  const IMG = `${ENT.S}/a1-puerta-cli-${RUN}.jpg`, ADM = '5705550199';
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
    DRV[F] = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, $2, 'Ramon', $3, 'auto', 'active', true, now(), now()) returning id::text`, [F, REPU, `+1${TEL.REP}`])).id;

    const C1 = await pedido(F, 'order', { camino: true, rep: true, pay: 'captured', hace: 90 }); // nadie abre
    const C2 = await pedido(F, 'order', { camino: true, hace: 90 }); // en camino, pasado el plazo
    const C3 = await pedido(F, 'order', { pay: 'captured' }); // lo cancela el equipo
    const C4 = await pedido(F, 'order', { pay: 'captured' }); // lo cancela el negocio
    const M1 = await pedido(M, 'market_order', { camino: true, hace: 90 });
    const M2 = await pedido(M, 'market_order', { camino: true, hace: 90 });
    const M3 = await pedido(M, 'market_order');
    const T1 = await pedido(T, 'hold', { camino: true, hace: 6 * 24 * 60 });
    const T2 = await pedido(T, 'hold', { camino: true, hace: 6 * 24 * 60 });
    await require(require.resolve('sharp', { paths: [__dirname + '/../../apps/web'] }))({ create: { width: 800, height: 600, channels: 3, background: { r: 120, g: 95, b: 70 } } }).jpeg().toFile(IMG);
    b = await chromium.launch(); const err = [];
    const mk = async (movil, tel, nombre) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => { console.log('    pageerror', nombre, e.message.slice(0, 300)); err.push(`${nombre}: ${e.message}`); }); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|403|pexels|ERR_|EventSource/.test(x.text())) err.push(`${nombre} console ${x.text()}`); });
      await entrarComo(p, tel); return p;
    };
    const h = await mk(false, TEL.DUE, 'panel-d'), r = await mk(true, TEL.REP, 'repartidor');
    const c = await mk(true, TEL.CLI, 'cliente-m'), cd = await mk(false, TEL.CLI, 'cliente-d');
    const ad = await mk(false, ADM, 'equipo-d'), am = await mk(true, ADM, 'equipo-m');
    const DOS = [[c, 'm'], [cd, 'd']], ADMS = [[ad, 'd'], [am, 'm']];
    const RUTA = (m) => `/${m.num.startsWith('M-') ? 'mercado' : m.num.startsWith('A-') ? 'apartado' : 'pedido'}/${m.num}`;
    const det = h.locator('aside[data-screen-label="Panel v2 · detalle"]');
    const irP = async (m, tipo) => { await h.goto(B + `/panel/${m.b}/hoy?det=${tipo}:${m.num}`); return det; };
    const cerrar = async (m, tipo, motivo, fin) => { const z = await irP(m, tipo); await clic(z.getByRole('button', { name: 'No se pudo entregar', exact: true })); await clic(z.getByText(motivo, { exact: true }));
      const bt = await verV(z.getByRole('button', { name: /^Confirmar/ })); await hasta(async () => !(await bt.isDisabled()), `#${m.num}: se puede confirmar`); await bt.click(); await esperaCerrado(m, fin); };

    console.log('A · en camino y pasado el plazo: el aviso y la ayuda');
    for (const [m, n] of [[C2, 'comida'], [M1, 'mercado'], [T1, 'tienda']]) for (const [p, d] of DOS) {
      await p.goto(B + RUTA(m)); const av = p.locator('[data-aviso-ayuda]'); await verV(av); await tactil(av.getByRole('button'), `${n}-${d}`); await foto(p, `tarde-${n}-${d}`, av);
      await clic(av.getByRole('button')); await p.waitForURL(/\/ayuda/); await verV(p.getByText('No me llegó', { exact: true })); if (n !== 'comida') { await verV(p.getByText(/^Total: \$/)); const t = await p.locator('body').innerText(); ok(t.includes('con tarjeta, sin cobrar') && !t.includes('pagado en el local'), `${n}: con el pago retenido, la ayuda no dice que pagó en el local`); } await foto(p, `ayuda-${n}-${d}`, p.getByText('No me llegó', { exact: true }));
    }

    console.log('B · nadie abre, y el negocio cierra cada tipo');
    await r.goto(B + `/repartidor?p=${C1.num}`); await clic(r.getByRole('button', { name: 'Llegué', exact: true })); await clic(r.getByRole('button', { name: 'Nadie abre', exact: true }));
    await replica(async (x) => {
      await x.query(`update operation_events set at = now() - interval '6 minutes' where operation_id = $1::bigint and kind = 'driver_arrived'`, [C1.op]);
      for (let i = 0; i < 2; i++) await x.query(`insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, status, provider, expires_at, created_at, pin_salt, pin_hash, claimed_at, rang_at, call_ref, ended_at)
        values ('hzl', $1::bigint, 'driver', $2, 'customer', 'missed', 'simulador', now(), now() - interval '4 minutes', $3, $3 || $3, now() - $4::int * interval '100 seconds', now() - $4::int * interval '100 seconds', 'a1cl-' || $3, now() - $4::int * interval '100 seconds' + interval '25 seconds')`, [C1.op, REPU, crypto.randomBytes(16).toString('hex'), 2 - i]);
    });
    await verV(r.getByText('Cumplidos.').or(r.getByText(/2 de 2/))); await clic(r.getByRole('button', { name: 'Tomar foto' })); await r.locator('input[type=file][capture]').setInputFiles(IMG); await verV(r.getByRole('button', { name: 'Otra foto' }));
    await clic(r.getByRole('button', { name: 'Avisar al negocio: nadie abre' })); await verV(r.getByText(/Ya avisaste al negocio/));
    await cerrar(C1, 'ped', 'Nadie lo recibió', 'enc_nadie');
    await cerrar(M2, 'merc', 'No pudimos llevarlo', 'enc_no_llevado');
    await cerrar(T2, 'apt', 'No pudimos llevarlo', 'enc_no_llevado');
    for (const [m, n, dinero] of [[C1, 'nadie-comida', /No hay devolución/], [M2, 'nollevado-mercado', /\$28/], [T2, 'nollevado-tienda', /\$28/]]) for (const [p, d] of DOS) {
      await p.goto(B + RUTA(m)); await verV(p.getByText('Tu pedido no se entregó')); const t = await dice(p); ok(dinero.test(t) && !/Cancelaste/.test(t), `${n}-${d}: dice qué fue del dinero y no dice que canceló${dinero.test(t) && !/Cancelaste/.test(t) ? "" : " · " + t.slice(0, 900)}`);
      if (m === C1) await verV(p.locator('[data-aviso-ayuda]').getByRole('button', { name: 'Pedir ayuda' }));
      await foto(p, `cerrado-${n}-${d}`, p.getByText('Tu pedido no se entregó'));
    }
    await clic(c.locator('[data-aviso-ayuda]').getByRole('button')).catch(() => undefined);
    await c.goto(B + RUTA(C1) + '/ayuda'); await verV(c.getByText(/Me cobraron|cobro|Otro/i)); await foto(c, 'ayuda-cerrado-comida-m');

    console.log('C · el negocio y el equipo cancelan lo aceptado');
    { const z = await irP(M3, 'merc'); await clic(z.getByRole('button', { name: 'Cancelar pedido', exact: true })); await verV(z.getByRole('button', { name: 'Sí, cancelar' }));
      ok(await z.getByText('La cocina no da abasto', { exact: true }).count() === 0, 'en un mercado no se ofrece «La cocina no da abasto»');
      await clic(z.getByText('Se acabó un producto', { exact: true })); await clic(z.getByRole('button', { name: 'Sí, cancelar' })); await esperaCerrado(M3, 'agotado'); }
    { await irP(C4, 'ped'); await clic(det.getByRole('button', { name: 'Cancelar pedido', exact: true })); await clic(det.getByText('La cocina no da abasto', { exact: true })); await clic(det.getByRole('button', { name: 'Sí, cancelar' })); await esperaCerrado(C4); }
    for (const [p, n] of ADMS) {
      await p.goto(B + `/admin/transacciones?q=${C3.num}`); await clic(p.getByRole('button', { name: 'Cancelar pedido', exact: true }));
      const si = p.getByRole('button', { name: 'Cancelar y devolver $30' }); await verV(si); ok(await (await verV(si)).isDisabled(), `${n}: sin motivo no se cancela`);
      await clic(p.getByText('Error nuestro', { exact: true })); await hasta(async () => !(await (await verV(si)).isDisabled()), `${n}: con motivo se puede, sin escribir nada`); await tactil(si, n);
      await foto(p, `admin-cancelar-${n}`, si);
      if (n === 'm') { await (await verV(si)).click(); }
    }
    await esperaCerrado(C3);
    for (const [m, n, quien] of [[C3, 'equipo-comida', /El equipo de To’Latino canceló/], [C4, 'negocio-comida', /canceló tu pedido/], [M3, 'negocio-mercado', /El mercado canceló tu pedido/]]) for (const [p, d] of DOS) {
      await p.goto(B + RUTA(m)); await verV(p.getByText(quien)); const t = await dice(p); ok(!/Cancelaste/.test(t), `${n}-${d}: no dice «cancelaste»`); await foto(p, `cancelado-${n}-${d}`, p.getByText(quien));
    }

    console.log('D · Super Admin: la alerta, la ayuda retenida y el detalle');
    await db.query(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail, at) values ('entrega_stuck', $1, $2, 'hzl', $3, $4::jsonb, '2000-01-01') /* la lista va de la más vieja a la más nueva: esta entra en las 20 */ on conflict do nothing`,
      [`entrega:${C2.op}`, F, C2.total, JSON.stringify({ es: `El pedido #${C2.num} salió y nadie lo cerró.`, en: `Order #${C2.num} left and nobody closed it.` })]);
    for (const [p, n] of ADMS) {
      await p.goto(B + '/admin/transacciones'); const fila = p.getByText(new RegExp(`^#${C2.num} · Comida a1`)); await verV(fila); await foto(p, `admin-alerta-${n}`, fila);
      await clic(fila); await hasta(async () => /[?&]b=/.test(p.url()) /* S-75: un número tan largo va en la llave, no a la vista */ && (await p.getByRole('textbox').evaluateAll((L) => L.map((x) => x.value))).includes(C2.num), `${n}: la alerta lleva al pedido`);
    }
    const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
    const pedida = await cargarApp('apps/web/lib/ayuda-cita.ts', S).pedirAyudaCita(CLI, M1.num, { reason: 'nollego', wants: 'rev', body: 'Llevo rato esperando y no llega' }); ok(pedida.ok, `la clienta dice «No me llegó» ${JSON.stringify(pedida)}`);
    const hr = await q1(`select id::text from help_requests where operation_id = $1::bigint`, [M1.op]);
    await db.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', $1, $2, 'hzl', 'normal') on conflict do nothing`, [hr.id, M]);
    const Q = (await q1(`select id::text from queue_items where subject_kind = 'help_request' and subject_id = $1`, [hr.id])).id;
    for (const [p, n] of ADMS) { await p.goto(B + `/admin/colas?cola=sop&caso=${Q}`); const nota = p.getByText(/Su pago está retenido \(\$28\.00\)/); await verV(nota); await foto(p, `admin-colas-retenido-${n}`, nota); }
    for (const [p, n] of ADMS) {
      await p.goto(B + `/admin/transacciones?q=${C1.num}`); await clic(p.getByRole('button', { name: 'Ver cierre', exact: true })); await verV(p.getByText('PRUEBAS DE «NADIE ABRE»'));
      const t = await dice(p); ok(/El negocio/.test(t) && /Nadie lo recibió/.test(t) && /Llegué/.test(t), `${n}: quién lo cerró, el motivo y las pruebas`); await foto(p, `admin-cierre-${n}`, p.getByText('PRUEBAS DE «NADIE ABRE»'));
    }
    const ver = () => q1(`select count(*)::int as n from audit_entries where action = 'entrega.foto.ver' and target_id = $1`, [C1.num]);
    const [pop] = await Promise.all([ad.context().waitForEvent('page'), (async () => { await ad.goto(B + `/admin/transacciones?q=${C1.num}`); await clic(ad.getByRole('button', { name: 'Ver cierre', exact: true })); await clic(ad.getByRole('button', { name: 'Ver foto', exact: true })); })()]);
    await hasta(async () => (await ver()).n > 0, 'abrir la foto quedó en la auditoría'); await pop.close();
    for (const [p, n] of ADMS) { await p.goto(B + `/admin/transacciones?q=${C3.num}`); await clic(p.getByRole('button', { name: 'Ver cierre', exact: true })); await verV(p.getByText(/El equipo de To’Latino/)); await foto(p, `admin-cierre-equipo-${n}`); }
    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ a1-ui-cliente');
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
