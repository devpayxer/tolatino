// A-2 · El panel se entera, pieza 3 (docs/diseno/plan/a2-el-panel-se-entera.md, reglas 10, 11, 12 y 13) en el navegador (teléfono 390 y computadora 1360):
// Mi cuenta › Pedidos dice cómo se pagó según el cobro (comida, mercado y encargo, una fila por estado) · el carrito no dice efectivo si al pagar viene puesta
// la tarjeta · lo que se paga en la caja no promete que «el precio que ves es el que pagas» · la tarjeta del buscador solo dice «Ordenar» si se puede pedir.
// La ficha (HOY) dice el pago como es · en el panel, «pagado en línea» y «pago retenido» salen del cobro.
// Datos propios (vale dos veces seguidas); al terminar suspende sus negocios y deja el interruptor como estaba. Uso: node pruebas/e2e/a2-textos-dinero.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const { entrarComo, telLibre, medios } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.OUT, B = ENT.B, RUN = crypto.randomBytes(3).toString('hex');
const PALABRA = `Zq${RUN}`, F = `a2tf-${RUN}`, E = `a2te-${RUN}`, V = `a2tv-${RUN}`, M = `a2tm-${RUN}`, T = `a2tt-${RUN}`;
const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (f, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(150); } return !!(await f()); };
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
/* Los datos de una operación ya en un estado se ponen sin los disparadores (la base no deja nacer cancelada, cobrada o devuelta). */
async function sinDisparadores(f) {
  const c = await db.connect();
  try { await c.query('begin'); await c.query(`set local session_replication_role = replica`); const r = await f(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
let CLI, k = 0;
/* Una fila de Mi cuenta: la operación, sus cobros y sus devoluciones. total distinto en cada una: así se encuentra en la pantalla. */
const op = (o) => sinDisparadores(async (c) => {
  k += 1;
  const total = 1000 + k * 101, num = `${o.kind === 'market_order' ? 'M-' : ''}79${String(Date.now()).slice(-7)}${k}`;
  const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
      values ($1, $2, 'hzl', $3, $4, $5, $6, $7, now(), '{}'::jsonb, $8, $8, $9, gen_random_uuid(), true) returning id::text`,
    [num, o.kind ?? 'order', o.biz ?? F, CLI, o.st ?? 'pending', o.stage ?? null, o.mode ?? 'pickup', total, o.pm ?? 'local'])).rows[0].id;
  if (o.encargo) await c.query(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values ($1::bigint, $2, 'hzl', current_date + 3, now() + interval '2 days', now() + interval '1 day', 'pickup')`, [id, o.biz ?? F]);
  if (o.cobro) {
    const p = (await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, amount_cents, held_cents, refunded_cents, status, simulated) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $4, $5, $6, true) returning id::text`,
      [id, CLI, o.biz ?? F, o.cobrado ?? total, o.dev === 'todo' ? total : o.dev ?? 0, o.cobro])).rows[0].id;
    if (o.pendiente) await c.query(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key) values ($1::bigint, $2, 'policy', 'pending', $3)`, [p, total, `a2t-${RUN}-${k}`]);
  }
  return `$${((o.cobrado ?? total) / 100).toFixed(2)}`;
});

const FILAS = [
  ['comida para recoger sin tarjeta', {}, 'PAGAS EN EL LOCAL', 'PAY AT THE STORE'],
  ['comida a domicilio en efectivo', { mode: 'delivery', pm: 'entrega' }, 'PAGAS AL RECIBIR'],
  ['comida con tarjeta retenida', { pm: 'app', cobro: 'held' }, 'TARJETA RETENIDA', 'CARD HELD'],
  ['comida cobrada', { pm: 'app', cobro: 'captured', st: 'confirmed', stage: 'accepted' }, 'PAGADO'],
  ['cancelado sin cobro', { st: 'cancelled' }, 'NO SE COBRÓ', 'NOT CHARGED'],
  ['cancelado y soltado', { st: 'cancelled', pm: 'app', cobro: 'released' }, 'NO SE COBRÓ'],
  ['cancelado y devuelto entero', { st: 'cancelled', pm: 'app', cobro: 'refunded', dev: 'todo' }, 'DEVUELTO', 'REFUNDED'],
  ['entregado con una parte devuelta', { st: 'done', stage: 'delivered', pm: 'app', cobro: 'partially_refunded', dev: 500 }, 'DEVUELTOS $5'],
  ['cancelado con la devolución sin hacer', { st: 'cancelled', pm: 'app', cobro: 'captured', pendiente: true }, 'DEVOLUCIÓN EN CAMINO'],
  ['mercado que se paga en el local', { kind: 'market_order', biz: M }, 'ESTIMADO · EN EL LOCAL'],
  ['mercado con tarjeta retenida', { kind: 'market_order', biz: M, pm: 'app', cobro: 'held' }, 'ESTIMADO · RETENIDO', 'ESTIMATE · HELD'],
  ['mercado cobrado por lo que pesó: el monto es el cobrado, no el estimado', { kind: 'market_order', biz: M, st: 'done', stage: 'picked_up', pm: 'app', cobro: 'captured', cobrado: 777 }, 'PAGADO'],
  ['encargo sin aceptar', { encargo: true, pm: 'app', cobro: 'held' }, 'TARJETA RETENIDA'],
  ['encargo cobrado', { encargo: true, pm: 'app', cobro: 'captured', st: 'confirmed', stage: 'accepted' }, 'PAGADO'],
];

(async () => {
  const flag = await q1(`select enabled, scope, cities from feature_flags where key = 'tiendas.pago_recoger'`);
  let b; const err = [];
  try {
    const TEL = { CLI: telLibre() };
    CLI = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Rosa', 'A2t', 'hzl', 'es', true) returning id::text`, [`+1${TEL.CLI}`])).id;
    const negocio = async (id, cat, nombre, mods, tags = '{}') => {
      await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, filter_values, geo, address, phone) values ($1, 'hzl', $2, $3, 'active', $4, $5, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550999')`, [id, cat, nombre, mods, tags]);
      for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]') on conflict do nothing`, [id, d]);
    };
    await negocio(F, 'NEG-FOOD', `Tarjeta ${PALABRA}`, '{menu,pedidos}');
    await negocio(E, 'NEG-FOOD', `Efectivo ${PALABRA}`, '{menu,pedidos}');
    await negocio(V, 'NEG-FOOD', `Vitrina ${PALABRA}`, '{menu}');
    await negocio(M, 'NEG-MERC', `Mercado ${PALABRA}`, '{shop}', '{pickup}');
    await negocio(T, 'NEG-TIENDA', `Tienda ${PALABRA}`, '{shop,pedidos}');
    // El botón principal sale en las tarjetas Pro: la vitrina (sin «pedidos») y el mercado sin «pedidos» también lo son.
    for (const id of [F, E, V, M, T]) await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [id]);
    for (const id of [F, E, V, T]) await db.query(`insert into delivery_settings (business_id, pickup, pay_card, pay_cash_pickup) values ($1, true, $2, true) on conflict (business_id) do update set pickup = true, pay_card = $2, pay_cash_pickup = true`, [id, id === F || id === T]);
    for (const id of [F, T]) await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, `acct_sim_${id}`]);
    for (const id of [F, E, V]) {
      const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Plates"}') returning id::text`, [id])).id;
      await db.query(`insert into items (business_id, module, section_id, name, price_cents, stock_mode, sell, status, tax_pct) values ($1, 'menu', $2, '{"es":"Mangú","en":"Mangu"}', 900, 'none', true, 'live', 6)`, [id, sec]);
    }
    const ART = (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ($1, 'shop', '{"es":"Gorra a2t","en":"a2t cap"}', '{"es":"","en":""}', 2000, 6, true, 'live', 'none', 0) returning id::text`, [T])).id;
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
    const TELD = telLibre();
    const duena = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), 'Dora', 'A2t', 'hzl', 'es', true) returning id::text`, [`+1${TELD}`])).id;
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Dora', '{all}', 'active')`, [T, duena]);

    const montos = []; for (const [, o] of FILAS) montos.push(await op(o));

    b = await chromium.launch();
    const nuevo = async (movil) => {
      const cx = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
      await medios(cx); const p = await cx.newPage(); p.setDefaultTimeout(30000); await entrarComo(p, TEL.CLI);
      p.on('pageerror', (e) => err.push(e.message)); return p;
    };
    const m = await nuevo(true), d = await nuevo(false);
    const texto = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    const dice = async (p, t) => espera(async () => (await texto(p)).includes(t));
    const foto = async (p, n, full = true) => { await dormir(700); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale a lo ancho`); await p.screenshot({ path: OUT + `a2-${n}.png`, fullPage: full }); };
    const idioma = (p, l) => p.context().addCookies([{ name: 'tl_lang', value: l, url: B }]);
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    console.log('D1 · Mi cuenta › Pedidos dice cómo se pagó según el cobro');
    for (const [p, n] of [[m, '390'], [d, '1360']]) {
      await p.goto(B + '/cuenta/pedidos'); ok(await dice(p, montos[0]), `${n}: la lista`);
      const t = await texto(p);
      for (let i = 0; i < FILAS.length; i++) ok(new RegExp(`${esc(montos[i])} ${esc(FILAS[i][2])}(?! ·)`).test(t), `${n}: ${FILAS[i][0]} → ${FILAS[i][2]}`, t.slice(t.indexOf(montos[i]) - 60, t.indexOf(montos[i]) + 80));
      await foto(p, `pedidos-${n}`);
    }
    await idioma(m, 'en'); await m.goto(B + '/cuenta/pedidos'); await dice(m, montos[0]);
    { const t = await texto(m); for (let i = 0; i < FILAS.length; i++) if (FILAS[i][3]) ok(t.includes(`${montos[i]} ${FILAS[i][3]}`), `en inglés: ${FILAS[i][3]}`, t.slice(0, 900)); }
    await idioma(m, 'es');

    console.log('D3 · El carrito dice lo que viene puesto al pagar');
    const carrito = async (p, id) => {
      await p.goto(B + `/n/${id}?tab=menu`);
      await p.getByRole('button', { name: /^Agregar/ }).first().click();
      await p.getByRole('button', { name: /1 artículo/ }).first().click();
    };
    for (const [p, n] of [[m, '390'], [d, '1360']]) {
      await p.goto(B + `/n/${F}`); await p.evaluate(() => localStorage.clear());
      if (n === '390') await carrito(p, F); else { await p.goto(B + `/n/${F}?tab=menu`); await p.getByRole('button', { name: /^Agregar/ }).first().click(); }
      ok(await dice(p, 'Al pagar viene puesta la tarjeta. El impuesto ya está en el total.'), `${n}: con tarjeta, lo dice`);
      const t = await texto(p);
      ok(!/en efectivo al recibir|Pagas en el local al recoger/.test(t), `${n}: y no dice efectivo`);
      ok(/Con tarjeta[^.]*(cargo de servicio|pedido pequeño)/.test(t), `${n}: nombra lo que se suma al pagar`, t.slice(-500));
      await foto(p, `carrito-tarjeta-${n}`, false);
    }
    await carrito(m, E);
    ok(await dice(m, 'Pagas en el local al recoger: no se cobra nada en la app.') && !(await texto(m)).includes('viene puesta la tarjeta'), 'sin tarjeta: se paga en el local, como antes');
    await idioma(m, 'en'); await m.reload(); await m.getByRole('button', { name: /1 item/ }).first().click();
    ok(await dice(m, 'You pay at the store when you pick up: nothing is charged in the app.'), 'en inglés, el carrito sin tarjeta');
    await idioma(m, 'es');

    console.log('Impuesto · Lo que se paga en la caja no promete el precio final');
    const NUEVO = 'Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.';
    const tienda = async (p) => { await p.goto(B + `/n/${T}?tab=shop`); await dice(p, 'Gorra a2t'); };
    await db.query(`insert into retail_settings (business_id, pay_pickup) values ($1, false) on conflict (business_id) do update set pay_pickup = false`, [T]);
    await tienda(m);
    ok(await dice(m, NUEVO) && !(await texto(m)).includes('El precio que ves'), 'tienda que se paga en la caja: la frase nueva');
    await foto(m, 'tienda-caja-390');
    await m.goto(B + `/n/${T}`); await m.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${T}`, JSON.stringify([{ item: Number(ART), qty: 1 }])]);
    await m.goto(B + `/n/${T}/apartar`);
    ok(await dice(m, NUEVO) && !(await texto(m)).includes('Lo mismo que ves aquí'), 'al apartar: paga en la caja y la tienda suma el impuesto');
    await foto(m, 'apartar-caja-390');
    await idioma(m, 'en'); await m.reload();
    ok(await dice(m, 'Pay at the register. The store adds tax if the item is taxable.'), 'en inglés, al apartar');
    await idioma(m, 'es');
    await db.query(`update retail_settings set pay_pickup = true where business_id = $1`, [T]);
    await tienda(m);
    ok(await dice(m, 'o ahora con tarjeta, sin cargo extra. El impuesto se suma si el artículo lo lleva.'), 'tienda que cobra en línea: dice que el impuesto se suma');
    // El apartado que se paga en la caja, ya guardado: su página y la lista.
    const apt = `A-79${String(Date.now()).slice(-8)}`;
    await sinDisparadores((c) => c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by)
        values ($1, 'hold', 'hzl', $2, $3, 'confirmed', 'pickup', now() + interval '1 day', '{}'::jsonb, 2000, 2000, 'local', gen_random_uuid(), true, now() + interval '1 day')`, [apt, T, CLI]));
    for (const [p, n] of [[m, '390'], [d, '1360']]) {
      await p.goto(B + `/apartado/${apt}`);
      ok(await dice(p, NUEVO) && await dice(p, 'En la caja pagas $20, más el impuesto si el artículo lo lleva.'), `${n}: el apartado en la caja no da el total por final`, (await texto(p)).slice(0, 900));
      await foto(p, `apartado-caja-${n}`);
    }

    console.log('S8 · «Ordenar» solo donde se puede pedir');
    for (const [p, n] of [[m, '390'], [d, '1360']]) {
      await p.goto(B + `/buscar?q=${PALABRA}&tab=biz`);
      const tarjeta = (nombre) => p.locator('article[data-vitrina]').filter({ hasText: `${nombre} ${PALABRA}` });
      ok(await espera(async () => await tarjeta('Vitrina').count() > 0), `${n}: las tarjetas`);
      const t = async (nombre) => (await tarjeta(nombre).first().innerText()).replace(/\s+/g, ' ');
      ok(/Ordenar/.test(await t('Tarjeta')) && /Ordenar/.test(await t('Efectivo')), `${n}: la que recibe pedidos dice «Ordenar»`);
      ok(/Ver menú/.test(await t('Vitrina')) && !/Ordenar/.test(await t('Vitrina')), `${n}: la que no los recibe dice «Ver menú»`, await t('Vitrina'));
      ok(/Ver productos/.test(await t('Mercado')) && !/Ordenar/.test(await t('Mercado')), `${n}: el mercado sin pedidos dice «Ver productos»`, await t('Mercado'));
      await foto(p, `buscar-${n}`);
    }
    await idioma(m, 'en'); await m.reload();
    ok(await dice(m, 'View menu') && await dice(m, 'See products'), 'en inglés: View menu y See products');
    await idioma(m, 'es');

    console.log('Ficha · HOY dice el pago como es (con tarjeta / sin tarjeta)');
    for (const [p, n] of [[m, '390'], [d, '1360']]) {
      await p.goto(B + `/n/${F}`);
      ok(await dice(p, 'Pagas con tarjeta en la app o en efectivo.') && !(await texto(p)).includes('Pagas en el local.'), `${n}: con tarjeta, HOY lo dice y no «en el local»`, (await texto(p)).slice(0, 900));
      await foto(p, `ficha-tarjeta-${n}`, n !== '390');
      await p.goto(B + `/n/${E}`);
      ok(await dice(p, 'Pagas en el local.') && !(await texto(p)).includes('con tarjeta en la app'), `${n}: sin tarjeta, en el local, como antes`);
    }
    // Con delivery que solo se paga con tarjeta, el efectivo es solo al recoger; con la cuenta de cobro restringida no se ofrece la tarjeta ni lo que solo ella paga.
    await db.query(`update delivery_settings set delivery = true, pay_cash_delivery = false where business_id = $1`, [F]);
    await m.goto(B + `/n/${F}`);
    ok(await dice(m, 'Pagas con tarjeta en la app, o en efectivo al recoger.') && !(await texto(m)).includes('en la app o en efectivo'), 'delivery solo con tarjeta: el efectivo, solo al recoger', (await texto(m)).slice(0, 700));
    await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [F]);
    await m.goto(B + `/n/${F}?tab=menu`); await dice(m, 'Mangú');
    ok(!(await texto(m)).includes('viene puesta la tarjeta') && !/delivery o (pickup|recoger)/i.test(await texto(m)), 'cuenta restringida: ni tarjeta ni delivery', (await texto(m)).slice(0, 700));
    await db.query(`update delivery_settings set pay_cash_pickup = false where business_id = $1`, [F]);
    await m.goto(B + `/n/${F}?tab=menu`);
    ok(await dice(m, 'Sin pedidos en línea') && !/Pagas en (?:efectivo al recibir|el local al recoger)/.test(await texto(m)), 'cuenta restringida y sin efectivo: no toma pedidos, y no promete efectivo', (await texto(m)).slice(0, 700));
    await db.query(`update delivery_settings set delivery = false, pay_cash_pickup = true where business_id = $1`, [F]);
    await db.query(`update stripe_accounts set charges_enabled = true where business_id = $1`, [F]);
    await idioma(m, 'en'); await m.goto(B + `/n/${F}`);
    ok(await dice(m, 'You pay by card in the app or in cash.'), 'en inglés, la ficha con tarjeta');
    await idioma(m, 'es');

    console.log('Panel · «pagado en línea» y «pago retenido» salen del cobro');
    /* Apartados que se eligió pagar en línea (details.como), cada uno con su cobro de verdad. */
    const enLineaOp = async (st, cobro, devTodo) => {
      k += 1;
      const num = `A-78${String(Date.now()).slice(-6)}${k}`, total = 3000 + k * 101;
      await sinDisparadores(async (c) => {
        const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, respond_by)
          values ($1, 'hold', 'hzl', $2, $3, $4, $5, 'pickup', now() + interval '1 day', now() + interval '3 days', case when $8 then now() end, $6::jsonb, $7, $7, 'app', gen_random_uuid(), true, now() + interval '1 day') returning id::text`,
          [num, T, CLI, st, st === 'done' ? 'picked_up' : 'accepted', JSON.stringify({ como: 'pagado', dia: hoyCiudad(), hora: 600 }), total, st === 'done'])).rows[0].id;
        await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, amount_cents, held_cents, refunded_cents, status, simulated) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $4, $5, $6, true)`,
          [id, CLI, T, total, devTodo ? total : 0, cobro]);
      });
      return { num, total: `$${(total / 100).toFixed(2)}` };
    };
    const P1 = await enLineaOp('confirmed', 'held'), P2 = await enLineaOp('done', 'captured'), P3 = await enLineaOp('done', 'refunded', true);
    for (const [n, movil] of [['390', true], ['1360', false]]) {
      const p = await nuevo(movil); await p.context().clearCookies(); await medios(p.context()); await entrarComo(p, TELD);
      await p.goto(B + `/panel/${T}/hoy`);
      ok(await dice(p, P3.num), `${n}: los apartados del panel`);
      const t = await texto(p), fila = (x) => t.slice(t.indexOf(`#${x.num}`), t.indexOf(`#${x.num}`) + 60);
      ok(fila(P1).includes('pago retenido'), `${n}: retenido → «pago retenido»`, fila(P1));
      ok(fila(P2).includes('pagado en línea'), `${n}: cobrado → «pagado en línea»`, fila(P2));
      ok(fila(P3).includes('devuelto') && !fila(P3).includes('pagado en línea'), `${n}: devuelto → «devuelto», no «pagado»`, fila(P3));
      await foto(p, `panel-apartados-${n}`);
      await p.goto(B + `/panel/${T}/hoy?det=apt:${P3.num}`);
      ok(await dice(p, `${P3.total} devuelto`) && !(await texto(p)).includes('Pagado en línea'), `${n}: el detalle también`, (await texto(p)).slice(0, 700));
      ok((await texto(p)).includes(`Recogido · ${P3.total} cobrado en línea · devuelto.`), `${n}: la nota de abajo también dice que se devolvió`, (await texto(p)).slice(0, 700));
      await foto(p, `panel-apartado-devuelto-${n}`);
      await p.context().close();
    }

    ok(!err.length, `sin errores en el navegador ${err.slice(0, 3).join(' | ')}`);
    console.log('\n✓ a2-textos-dinero');
  } catch (e) { console.log('  ✗', e.message); process.exitCode = 1; }
  finally {
    if (b) await b.close();
    try {
      await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'tiendas.pago_recoger'`, [flag.enabled, flag.scope, flag.cities]);
      await db.query(`update businesses set status = 'suspended', geo = null where id = any($1::text[])`, [[F, E, V, M, T]]);
      // Las cuentas de esta prueba salen del rango 555: sus operaciones (números y negocios de mentira) no son para las pruebas que toman «una de cada familia» (compa7d).
      await db.query(`update users set phone = '+1999' || lpad(floor(random() * 10000000)::int::text, 7, '0') where last_name = 'A2t' and is_test and phone like '+1570555%'`);
    } catch (e) { console.log(e.message); }
    await db.end().catch(() => undefined);
  }
})();
