// Mi cuenta › Pagos: cada movimiento abre la pantalla de lo suyo y una devolución que no salió no se dice «en camino».
//   1) todo tipo de operations.kind que admite la base tiene ruta en lib/movimientos.ts (RUTA) o su razón para no tenerla (SIN_PANTALLA), y cada ruta
//      apunta a una pantalla que existe (un tipo nuevo que cobra no se queda sin enlace sin que esto lo diga);
//   2) una persona con un movimiento de cada tipo con pantalla: al tocarlo se abre (sin 404) la de su número;
//   3) una devolución fallida dice «sin hacer», sin «+»; una en camino, hecha o resuelta a mano dice lo suyo. ES y EN.
// Precondiciones propias (orden indiferente, base recién sembrada): su cuenta nueva, sus operaciones, sus cobros y sus devoluciones.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright'); const crypto = require('crypto');
const { entrarComo, telLibre, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, R = path.resolve(__dirname, '../..');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };

// Lo que la app sabe de cada tipo, leído del código (no se repite aquí la lista).
const FUENTE = fs.readFileSync(path.join(R, 'apps/web/lib/movimientos.ts'), 'utf8');
const bloque = (nombre) => new RegExp(`const ${nombre}\\b[^\\n]*= \\{\\n([\\s\\S]*?)\\n\\};`).exec(FUENTE)?.[1] ?? '';
const RUTA = Object.fromEntries([...bloque('RUTA').matchAll(/(\w+): \(n\) => `([^`]+)`/g)].map((m) => [m[1], m[2]]));
const SIN = [...bloque('SIN_PANTALLA').matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);

// Un número de cada tipo, con el formato que su pantalla exige.
const PREFIJO = { order: '', market_order: 'M-', hold: 'A-', appointment: 'C-', table: 'R-', night: 'N-', private_event: 'EP-', tickets: 'B-', party: 'F-', plan: 'PL-', rental: 'T-', trip: 'V-', enrollment: 'I-', visit: 'D-', mandao: 'MD-' };

(async () => {
  console.log('1 · Todo tipo de la base tiene ruta o razón');
  const kinds = [...sql(`select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'operations'::regclass and contype = 'c' and pg_get_constraintdef(oid) like 'CHECK ((kind = ANY%'`).matchAll(/'(\w+)'::text/g)].map((m) => m[1]);
  ok(kinds.length >= 17, `la base admite ${kinds.length} tipos`);
  const huerfanos = kinds.filter((k) => !RUTA[k] && !SIN.includes(k));
  ok(!huerfanos.length, `ningún tipo sin ruta ni razón (faltan: ${huerfanos.join(', ') || 'ninguno'})`);
  for (const [k, ruta] of Object.entries(RUTA)) {
    const dir = ruta.split('?')[0].replace('${n}', '[num]').replace(/\/$/, '');
    ok(fs.existsSync(path.join(R, 'apps/web/app/(app)', dir, 'page.tsx')), `${k} → ${ruta} existe`);
  }

  // ── Precondiciones propias ──
  const tel = telLibre(), BIZ = sql(`select id from businesses where id = 'sabor-dominicano'`), CIUDAD = sql(`select city_id from businesses where id = '${BIZ}'`);
  const ITEM = sql(`select id from items where business_id = '${BIZ}' order by id limit 1`);
  const FECHA = sql(`select id from event_dates order by id limit 1`);
  ok(BIZ && ITEM && FECHA, 'hay negocio, artículo y fecha de evento en la semilla');
  // Lo mínimo que cada pantalla lee de su operación.
  const det = (k) => JSON.stringify({ svc: { es: 'Servicio', en: 'Service' }, item: { es: 'Cosa', en: 'Thing' },
    ...(k === 'tickets' ? { event_date_id: Number(FECHA) } : {}), ...(k === 'enrollment' ? { rubro: 'dep', k: 'mes', for: 'yo', price_cents: 1000 } : {}) });
  const b = await chromium.launch(), errores = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message));
  try {
    await entrarComo(p, tel, { nombre: 'Paz', apellido: 'Movida' });
    const U = sql(`select id from users where phone = '+1${tel}'`);
    const tipos = Object.keys(RUTA).filter((k) => k !== 'mandao'); // lo de Mandao se cobra en leg_charges: su caso, aparte (2b)
    const base = 100000000 + crypto.randomInt(800000000), num = {};
    const cobro = (op, k, i, estado = 'captured') => sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated)
      values (${op}, '${U}', '${BIZ}', '${CIUDAD}', 'full', 'card', 'pi_sim_pm${base}${i}', ${1000 + i}, ${1000 + i}, 0, '${estado}', 'visa', '4242', now() - make_interval(mins => ${i + 10}), true) returning id`).split('\n')[0];
    let i = 0, primero = '';
    for (const k of tipos) {
      num[k] = `${PREFIJO[k]}${base + i}`;
      const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, subtotal_cents, total_cents, pay_mode, party_size, details, client_key, is_test)
        values ('${num[k]}', '${k}', '${CIUDAD}', '${BIZ}', '${U}', 'cancelled', 'pickup', now() + interval '2 days', 1000, 1000, 'app', 2,
                '${det(k)}'::jsonb, gen_random_uuid(), true) returning id`).split('\n')[0];
      if (k === 'night') sql(`update operations set night_date = current_date + 2 where id = ${op}`);
      if (k === 'plan') sql(`insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, payment_method, status)
        values (${op}, '${BIZ}', '${U}', '${CIUDAD}', ${ITEM}, 1000, 1, 1, 600, 1, current_date + 2, 'pm_sim_visa_4242_00000000', 'cancelled')`);
      if (k === 'rental') sql(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status)
        values (${op}, '${BIZ}', '${U}', '${CIUDAD}', ${ITEM}, '{"es":"Taladro","en":"Drill"}'::jsonb, 1000, 5000, 1, 1000, current_date + 1, current_date + 2, now() + interval '1 day', 'pm_sim_visa_4242_00000000', 'cancelled')`);
      const pago = cobro(op, k, i++);
      if (k === 'order') primero = pago;
    }
    // Las cuatro devoluciones, sobre el cobro del pedido: cada una con un monto propio para reconocer su fila.
    const dev = (cents, estado) => sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${primero}, ${cents}, 'prueba', 'business', 'pending', 'pm-${base}-${cents}') returning id`).split('\n')[0];
    const fallida = dev(111, 'failed'); sql(`update refunds set status = 'failed' where id = ${fallida}`);
    dev(122, 'pending');
    const hecha = dev(133, 'done'); sql(`update refunds set status = 'done' where id = ${hecha}`);
    const mano = dev(144, 'pending'); sql(`update refunds set attempts = 1 where id = ${mano}`); sql(`update refunds set manual_at = now(), manual_by = '${U}', manual_note = 'pagada por fuera (prueba)' where id = ${mano}`);

    // Mandao: su cobro vive en leg_charges. Un tramo cobrado, uno retenido, uno devuelto y uno de otra persona; montados directo (sin disparadores,
    // que piden cotización y tramo de verdad). Y el cobro de tramo de un pedido que ya sale por payments (el mismo intento), que no se repite.
    const OTRO = telLibre(); const U2 = sql(`insert into users (phone, first_name, last_name, home_city_id, lang, is_test) values ('+1${OTRO}', 'Otra', 'Persona', '${CIUDAD}', 'es', true) returning id`).split('\n')[0];
    const LISTA = sql(`select id from shipment_prohibited_lists order by id desc limit 1`);
    const mandao = (numero, quien, tramo) => {
      const op = sql(`insert into operations (number, kind, city_id, user_id, status, pay_mode, client_key, is_test) values ('${numero}', 'mandao', '${CIUDAD}', '${quien}', 'cancelled', 'app', gen_random_uuid(), true) returning id`).split('\n')[0];
      sql(`set session_replication_role = replica; insert into shipments (operation_id, city_id, service, requested_by, type, what, category, size, when_mode, payer, address_by, prohibited_list_id, prohibited_accepted_at)
        values (${op}, '${CIUDAD}', 'mandao', '${quien}', 'between', 'Llaves', 'llaves', 'bag', 'asap', 'requester', 'requester', ${LISTA}, now())`);
      // Las dos partes (la pantalla dice de quién sale y a quién llega) y el tramo entre ellas.
      sql(`set session_replication_role = replica; insert into shipment_parties (operation_id, city_id, role, name, user_id, phone_enc, phone_hash, phone_last2) values (${op}, '${CIUDAD}', 'requester', 'Ana Prueba', '${quien}', null, null, null), (${op}, '${CIUDAD}', 'counterpart', 'Luis Prueba', null, decode(repeat('00', 32), 'hex'), repeat('a', 64), '00')`);
      sql(`set session_replication_role = replica; insert into delivery_legs (id, operation_id, seq, city_id, pickup_kind, pickup_party_id, dropoff_kind, dropoff_party_id, status)
        overriding system value select ${tramo}, ${op}, 1, '${CIUDAD}', 'party', a.id, 'party', b.id, 'cancelled' from shipment_parties a, shipment_parties b where a.operation_id = ${op} and a.role = 'requester' and b.operation_id = ${op} and b.role = 'counterpart'`);
      return op;
    };
    const tramoCobro = (op, quien, tramo, cents, estado, pi) => sql(`set session_replication_role = replica; insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents,
        driver_user, pi, transfer_group, idem_key, status, simulated, held_at, captured_at, refunded_cents)
      values (${tramo}, 'leg', '${CIUDAD}', ${op}, '${quien}', 1, ${cents}, ${cents}, 0, '${quien}', '${pi}', 'leg-${tramo}', 'pm-${base}-${tramo}', '${estado}', true, now(),
        ${estado === 'held' ? 'null' : 'now()'}, ${estado === 'refunded' ? cents : 0}) returning id`).split('\n').filter((x) => /^\d+$/.test(x))[0];
    const MD = [1, 2, 3].map((n) => `MD-${base + 5000 + n}`), AJENO = `MD-${base + 5004}`; // números que no contienen los de los otros movimientos
    tramoCobro(mandao(MD[0], U, base + 1), U, base + 1, 2001, 'captured', `pi_sim_md${base}1`);
    tramoCobro(mandao(MD[1], U, base + 2), U, base + 2, 2002, 'held', `pi_sim_md${base}2`);
    const devuelto = tramoCobro(mandao(MD[2], U, base + 3), U, base + 3, 2003, 'refunded', `pi_sim_md${base}3`);
    sql(`set session_replication_role = replica; insert into leg_charge_refunds (charge_id, city_id, amount_cents, stripe_refund_id, status, reason, idem_key, done_at)
      values (${devuelto}, '${CIUDAD}', 2003, 're_sim_md${base}', 'done', 'prueba', 'pm-md-${base}', now())`);
    tramoCobro(mandao(AJENO, U2, base + 4), U2, base + 4, 2004, 'captured', `pi_sim_md${base}4`);
    // El pedido con entrega (el primero, cobrado en payments) con un tramo del MISMO intento de cobro.
    const opPedido = sql(`select operation_id from payments where id = ${primero}`);
    sql(`update operations set mode = 'delivery' where id = ${opPedido}`);
    tramoCobro(opPedido, U, base + 5, 1000, 'captured', `pi_sim_pm${base}0`);

    console.log('2b · Lo de Mandao sale; lo ajeno no; el pedido con entrega, una vez');
    await p.goto(B + '/cuenta/pagos');
    const filas = async (texto) => (await p.getByRole('link').filter({ hasText: texto }).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    const f1 = await filas(MD[0]), f2 = await filas(MD[1]), f3 = await filas(MD[2]);
    ok(f1.length === 1 && f1[0].includes('Cobrado · Mandao') && f1[0].includes('−$20.01'), `cobrado: ${f1}`);
    ok(f2.length === 1 && f2[0].includes('Retenido · aún no se cobra · Mandao') && f2[0].includes('$20.02') && !/[−-]\s*\$20\.02/.test(f2[0]), `retenido: ${f2}`);
    ok(f3.length === 2 && f3.some((t) => t.includes('Devuelto · Mandao') && t.includes('+$20.03')) && f3.some((t) => t.includes('Cobrado · Mandao')), `devuelto (su cobro y su devolución): ${f3}`);
    ok(!(await p.locator('body').innerText()).includes(AJENO), 'el Mandao de otra persona no sale');
    const fp = await filas(num.order);
    ok(fp.filter((t) => t.includes('Cobrado')).length === 1, `el pedido con entrega, un solo cobro: ${fp.join(' | ')}`);
    await p.screenshot({ path: OUT + 'pagos-movimientos-mandao-390.png', fullPage: true });
    await p.getByRole('link').filter({ hasText: MD[0] }).click(); await p.waitForURL((u) => u.pathname === '/mandao' && u.searchParams.get('n') === MD[0]);
    await p.waitForLoadState('load');
    const tm = await p.locator('body').innerText();
    ok(tm.includes('Llaves') && !/No encontramos ese Mandao|This page could not be found/.test(tm), `el movimiento de Mandao abre su seguimiento: ${tm.replace(/\s+/g, ' ').slice(0, 500)}`);

    console.log('2 · Cada movimiento abre su pantalla');
    for (const k of tipos) {
      await p.goto(B + '/cuenta/pagos');
      const fila = p.getByRole('link').filter({ hasText: num[k] }).filter({ hasText: 'Cobrado' });
      ok(await fila.count() === 1, `${k}: su movimiento (${num[k]}) se puede tocar`);
      const destino = RUTA[k].replace('${n}', num[k]);
      const resp = await p.request.get(B + destino);
      await fila.click(); await p.waitForURL((u) => u.pathname === destino);
      await p.waitForLoadState('load');
      const t = await p.locator('body').innerText();
      ok(resp.status() === 200 && !/This page could not be found|Application error/.test(t), `${k}: ${destino} abre (${resp.status()})`);
    }

    console.log('3 · La devolución que no salió, en los dos idiomas');
    for (const [idioma, T] of [['es', { falla: 'Devolución sin hacer · no llegó a tu tarjeta', camino: 'Devolución en camino', hecha: 'Devuelto' }], ['en', { falla: 'Refund not made · it did not reach your card', camino: 'Refund on the way', hecha: 'Refunded' }]]) {
      sql(`update users set lang = '${idioma}' where id = '${U}'`);
      await ctx.addCookies([{ name: 'tl_lang', value: idioma, url: B }]);
      await p.goto(B + '/cuenta/pagos');
      const texto = async (monto) => (await p.getByRole('link').filter({ hasText: monto }).innerText()).replace(/\s+/g, ' ');
      const f = await texto('$1.11');
      ok(f.includes(T.falla) && !f.includes(T.camino) && !f.includes('+$1.11'), `${idioma}: la fallida dice «${T.falla}», sin «+» (${f})`);
      ok((await texto('$1.22')).includes(T.camino), `${idioma}: la pendiente, «${T.camino}»`);
      for (const m of ['$1.33', '$1.44']) { const h = await texto(m); ok(h.includes(T.hecha) && h.includes('+' + m), `${idioma}: ${m} hecha (también la resuelta a mano) → «${T.hecha}»`); }
      await p.screenshot({ path: OUT + `pagos-movimientos-390-${idioma}.png`, fullPage: true });
      await p.setViewportSize({ width: 1360, height: 900 }); await p.screenshot({ path: OUT + `pagos-movimientos-pc-${idioma}.png`, fullPage: true }); await p.setViewportSize({ width: 390, height: 844 });
    }
    ok(!errores.length, 'sin errores de página: ' + errores.join(' | '));
    console.log(`OK pagos-movimientos (${n})`);
  } finally { await b.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
