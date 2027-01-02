// C-7b (docs/diseno/plan/comida-parte-4.md, W1 y W2; 1509) · Apple Pay, Google Pay y Cash App en un pedido, con los archivos REALES contra la base y el simulador,
// sin servidor. Datos propios; los interruptores vuelven a como estaban. Uso: node pruebas/e2e/c7-carteras-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
const B = `c7car-${crypto.randomBytes(4).toString('hex')}`;
const DBM = cargarApp('apps/web/lib/db.ts'), db = DBM.db(), q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': DBM }, L = (n) => cargarApp(`apps/web/lib/${n}.ts`, S);
const PEDIR = L('pedir'), COB = L('cobros'), PED = L('pedidos'), CAR = L('pagos/carteras'), VER = L('pagos/verificacion'), PAS = L('pagos/pasarela'), MARG = L('margenes'), MC = L('margenes-calculo');
const FL = ['pagos.apple_pay', 'pagos.google_pay', 'pagos.cash_app'], VISA = 'pm_sim_visa_4242', APPLE = 'pm_sim_apple_visa_4242', GOOGLE = 'pm_sim_google_mc_4444', CASH = 'pm_sim_cashapp_0000', CARD = `pm_cardX1${B.slice(-8)}`; // la guardada es única en la base: una por corrida
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Cartera') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const flag = (k, cities) => q(`update feature_flags set enabled = $2, scope = 'city', cities = $3::text[] where key = $1`, [k, !!cities, cities ?? []]);
const intentos = (cl) => q(`select id, status, amount_cents as n, captured_cents as cap from sim_intents where id like 'pi_sim_ord-' || $1 || '%' order by id`, [cl]);

(async () => {
  const antes = await q(`select key, enabled, scope, cities from feature_flags where key = any($1)`, [FL]);
  try {
    ok(antes.length === 3 && antes.every((x) => !x.enabled), 'los tres interruptores nacen apagados', antes);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Cocina de carteras', 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'))`, [B]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card, pay_cash_pickup) values ($1, true, true, true) on conflict (business_id) do update set pay_card = true, pay_cash_pickup = true`, [B]);
    await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const DU = await persona('Duena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const POLLO = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_class, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo","en":"Chicken"}', 2000, 'comida_preparada', '{pick,dlv}') returning id::text`, [B, sec])).id;
    const TAX = Math.round(2000 * (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [POLLO])).t / 100), RC = await MARG.reglaCargos(db, 'hzl'), K = MC.cargosDe(RC, 2000, true), TOTAL = 2000 + TAX + K.servicio + K.pequeno;
    const manda = (U, pm, cartera, clave = crypto.randomUUID()) => PEDIR.crearPedido(U, { negocio: B, lineas: [{ item: POLLO, ch: {}, q: 1 }], cuando: 'asap', clave, modo: 'pickup',
      pago: { tipo: 'tarjeta', pm, ...(cartera === undefined ? {} : { cartera }) }, regla: RC.regla, visto: { envio: 0, propina: 0, total: TOTAL } }, 'pruebas');
    const pago = (num) => q1(`select p.id::text, p.operation_id::text as op, p.status, p.amount_cents as n, p.fee_cents as fee, p.service_cents as ser, p.method, p.cartera, p.card_brand as marca, p.card_last4 as l4, p.stripe_payment_intent as pi from payments p join operations o on o.id = p.operation_id where o.number = $1 and p.kind = 'full'`, [num]);
    const pedidos = async (U) => (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [U])).n;
    const hay = async (x = { hoy: true, alcohol: false }) => (await CAR.carterasDe(B, x)).map((c) => c.k).join(',');

    console.log('Interruptores');
    let U = await persona('Paga'), r = await manda(U, APPLE, 'apple');
    ok(!r.ok && /Apple Pay no está disponible/.test(r.msg.es) && (await hay()) === '' && (await pedidos(U)) === 0, 'apagadas: no se ofrecen ni se aceptan', r);
    { const cl = crypto.randomUUID(); r = await manda(U, APPLE, undefined, cl); ok(!r.ok && /Apple Pay no está disponible/.test(r.msg.es) && !(await intentos(cl)).length, 'el método es Apple Pay y la pantalla no lo dice: la misma regla', r); }
    for (const k of FL) await flag(k, ['abe']); ok((await hay()) === '', 'encendidas en otra ciudad: aquí no');
    await flag(FL[0], ['hzl']); ok((await hay()) === 'apple', 'cada una con el suyo');
    for (const k of FL) await flag(k, ['hzl']); ok((await hay()) === 'apple,google,cashapp', 'las tres');
    ok((await hay({ hoy: false, alcohol: false })) === 'apple,google', 'para otro día: sin Cash App (retiene 7 días)');
    ok((await hay({ hoy: true, alcohol: true })) === 'apple,google', 'con alcohol: sin Cash App');
    await q(`update delivery_settings set pay_card = false where business_id = $1`, [B]); ok((await hay()) === '', 'un negocio que no cobra en la app no ofrece ninguna'); await q(`update delivery_settings set pay_card = true where business_id = $1`, [B]);

    console.log('Apple Pay y Google Pay');
    r = await manda(U, VISA); const T = r.ok && await pago(r.numero); ok(r.ok && T.cartera === null, 'con tarjeta, como siempre', r);
    for (const [pm, k, marca, l4] of [[APPLE, 'apple', 'visa', '4242'], [GOOGLE, 'google', 'mc', '4444']]) {
      r = await manda(await persona('Paga'), pm, k); const x = r.ok && await pago(r.numero);
      ok(r.ok && x.status === 'held' && x.n === TOTAL && x.cartera === k && x.marca === marca && x.l4 === l4, `${k}: el total queda retenido y se anota con cuál`, { r, x });
      ok(x && x.fee === T.fee && x.ser === T.ser && x.method === 'card', `${k}: la misma comisión y el mismo cargo que con tarjeta`, { x, T });
      if (!x) continue;
      const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); await COB.cobrarOperacion(x.op); const y = await pago(r.numero);
      ok(a.ok && y.status === 'captured' && y.n === TOTAL, `${k}: se cobra al aceptar, una vez`, { a, y });
    }
    ok((await q1(`select count(*)::int as n from payment_methods where stripe_pm_id = any($1)`, [[APPLE, GOOGLE, CASH]])).n === 0, 'ninguna queda guardada');
    U = await persona('Paga');
    for (const [pm, k, m] of [[VISA, 'apple', 'una tarjeta escrita que dice ser Apple Pay'], [GOOGLE, 'apple', 'una cartera que dice ser otra'], [APPLE, 'cashapp', 'Apple Pay que dice ser Cash App'], [APPLE, 'venmo', 'una que no existe']]) {
      const cl = crypto.randomUUID(); r = await manda(U, pm, k, cl); ok(!r.ok && (await intentos(cl)).length === 0, `${m}: no se retiene nada`, r); }
    { const cl = crypto.randomUUID(); r = await manda(U, 'pm_sim_apple_visa_0002', 'apple', cl); ok(!r.ok && (await intentos(cl)).every((i) => i.status === 'failed') && (await pedidos(U)) === 0, 'la tarjeta de detrás rechazada: no hay pedido', r); }

    console.log('Cash App');
    let cl = crypto.randomUUID(); U = await persona('Paga'); r = await manda(U, CASH, 'cashapp', cl);
    ok(!r.ok && r.verificar && /Cash App/.test(r.msg.es) && (await pedidos(U)) === 0, 'pide aprobar en Cash App; todavía no hay pedido', r);
    let v = await VER.simularBanco(U, r.verificar.pi, true); ok(v.ok && v.listo, 'la aprueba', v);
    r = await manda(U, CASH, 'cashapp', cl); let x = r.ok && await pago(r.numero);
    ok(r.ok && x.status === 'held' && x.cartera === 'cashapp' && x.marca === null && x.l4 === null && x.fee === T.fee && (await intentos(cl)).length === 1, 'el mismo envío entra con ese pago, sin cobrar otra vez', { r, x });
    const r2 = await manda(U, CASH, 'cashapp', cl); ok(r2.ok && r2.numero === r.numero && (await pedidos(U)) === 1, 'repetirlo devuelve el mismo pedido', r2);
    await PED.cambiarPaso(B, r.numero, 'aceptar', DU); await COB.cobrarOperacion(x.op); ok((await pago(r.numero)).status === 'captured', 'se cobra al aceptar');
    // Si el negocio dice que no
    cl = crypto.randomUUID(); U = await persona('Paga'); r = await manda(U, CASH, 'cashapp', cl); await VER.simularBanco(U, r.verificar.pi, true); r = await manda(U, CASH, 'cashapp', cl);
    x = await pago(r.numero); await COB.liberarOperacion(x.op); ok((await pago(r.numero)).status === 'released' && (await intentos(cl))[0].status === 'canceled', 'si el pedido no sigue, se suelta entero', await pago(r.numero));

    console.log('Manda el método de verdad');
    for (const [pm, k] of [[APPLE, 'apple'], [GOOGLE, 'google']]) { r = await manda(await persona('Paga'), pm); const z = r.ok && await pago(r.numero); ok(r.ok && z.cartera === k && z.status === 'held' && z.fee === T.fee, `${k} sin decirlo: entra por sus reglas y queda anotada`, { r, z }); }
    cl = crypto.randomUUID(); U = await persona('Paga'); r = await manda(U, CASH, undefined, cl); ok(!r.ok && r.verificar && /Cash App/.test(r.msg.es), 'Cash App sin decirlo: también se aprueba en su app', r);
    if (r.verificar) { await VER.simularBanco(U, r.verificar.pi, true); r = await manda(U, CASH, undefined, cl); ok(r.ok && (await pago(r.numero)).cartera === 'cashapp', '…y queda anotada', r); }
    for (const [x, m] of [[{ hoy: false, alcohol: false }, 'para otro día'], [{ hoy: true, alcohol: true }, 'con alcohol']]) { const w = await CAR.carteraVale(B, undefined, CASH, x); ok(!w.ok && /Cash App no está disponible/.test(w.msg.es), `Cash App sin decirlo, ${m}: no`, w); }
    { const w = await CAR.carteraVale(B, undefined, VISA, { hoy: false, alcohol: true }); ok(w.ok && w.cartera === null, 'una tarjeta sigue igual', w); }
    await flag(FL[1], ['abe']); { const c2 = crypto.randomUUID(); r = await manda(await persona('Paga'), GOOGLE, undefined, c2); ok(!r.ok && /Google Pay no está disponible/.test(r.msg.es) && !(await intentos(c2)).length, 'apagada aquí: no se retiene nada', r); } await flag(FL[1], ['hzl']);

    console.log('Cerrar a mitad');
    cl = crypto.randomUUID(); U = await persona('Paga'); r = await manda(U, CASH, 'cashapp', cl); const pi = r.verificar.pi;
    v = await VER.simularBanco(U, pi, false); ok(!v.ok && (await intentos(cl))[0].status === 'failed' && (await pedidos(U)) === 0, 'la rechaza en Cash App: ni pedido ni dinero retenido', v);
    cl = crypto.randomUUID(); r = await manda(U, CASH, 'cashapp', cl); await VER.simularBanco(U, r.verificar.pi, true); // la aprueba y no vuelve
    ok((await intentos(cl))[0].status === 'requires_capture', 'la aprueba y cierra la app: queda retenido un rato');
    await q(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [r.verificar.pi]); await VER.vencerVerificaciones();
    ok((await intentos(cl))[0].status === 'canceled' && (await pedidos(U)) === 0, 'al vencer se suelta sola y no hay pedido', await intentos(cl));
    cl = crypto.randomUUID(); r = await manda(U, CASH, 'cashapp', cl); await VER.simularBanco(U, r.verificar.pi, true); r = await manda(U, VISA, undefined, cl);
    const I = await intentos(cl); ok(r.ok && I.filter((i) => i.status === 'requires_capture').length === 1 && I.filter((i) => i.status === 'canceled').length === 1, 'cambia a tarjeta: la de Cash App se suelta y queda una sola', { r, I });
    cl = crypto.randomUUID(); r = await manda(U, CASH, 'cashapp', cl); await VER.simularBanco(U, r.verificar.pi, true); await flag(FL[2], ['abe']); const r3 = await manda(U, CASH, 'cashapp', cl);
    ok(!r3.ok && !(await q1(`select 1 as s from payments where stripe_payment_intent = $1`, [r.verificar.pi])), 'se apaga en medio: no entra', r3);
    await q(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [r.verificar.pi]); await VER.vencerVerificaciones(); ok((await intentos(cl))[0].status === 'canceled', '…y lo retenido se suelta');

    console.log('La base');
    let e = null; try { await q(`update payments set cartera = 'venmo' where id = $1::bigint`, [T.id]); } catch (y) { e = y.constraint; } ok(e === 'payments_cartera', 'una cartera que no existe no entra', e);

    console.log('Guardar una tarjeta');
    const G1 = await persona('Guarda'), ACC = cargarApp('apps/web/app/(app)/pago/acciones.ts', { ...S, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: G1 }) } });
    const guardadas = () => q(`select stripe_pm_id as pm, brand from payment_methods where user_id = $1::uuid order by created_at, id`, [G1]);
    const g = []; for (const x of [APPLE, GOOGLE, CASH]) g.push(await ACC.guardarTarjeta(x, '12/30'));
    ok(g.every((x) => !x.ok && /no se puede guardar/.test(x.msg.es) && x.msg.en) && !(await guardadas()).length, 'ninguna cartera se guarda, aunque la pantalla la mande', g);
    const gv = await ACC.guardarTarjeta(VISA, '12/30'); ok(gv.ok && (await guardadas()).length === 1, 'una tarjeta normal se guarda como siempre', gv);

    console.log('Hacia Stripe');
    // Un Stripe de mentira en este proceso (STRIPE_API_BASE): se mira lo que le llega. Cash App, con su método y a dónde volver; las otras, como una tarjeta.
    const llego = [], rutas = [], srv = require('http').createServer((rq, rs) => { const c = []; rq.on('data', (d) => c.push(d)); rq.on('end', () => {
      const p = new URLSearchParams(Buffer.concat(c).toString('utf8')), u = rq.url.split('?')[0], fin = (j, st = 200) => { rs.writeHead(st, { 'content-type': 'application/json' }); rs.end(JSON.stringify(j)); };
      if (rq.method === 'GET') { const id = u.split('/').pop(); return id.startsWith('pm_per') ? fin({ error: { type: 'invalid_request_error' } }, 403) : id.startsWith('pm_err') ? fin({ error: { type: 'api_error' } }, 500) : fin(id.startsWith('pm_cash') ? { id, type: 'cashapp' } : { id, type: 'card', card: { brand: 'visa', last4: '4242', wallet: id.startsWith('pm_apple') ? { type: 'apple_pay' } : id.startsWith('pm_google') ? { type: 'google_pay' } : null } }); }
      rutas.push(u); if (/\/customers$/.test(u)) return fin({ id: `cus_${B.replace('-', '')}` }); if (/\/attach$/.test(u)) return fin({ id: u.split('/').at(-2), card: { brand: 'visa', last4: '1881', exp_month: 5, exp_year: 2031, fingerprint: null } });
      llego.push(p); fin({ id: `pi_${B.replace('-', '')}${llego.length}`, status: p.get('payment_method').startsWith('pm_cash') ? 'requires_action' : 'requires_capture', amount: Number(p.get('amount')), client_secret: 'x', payment_method: { card: null } }); }); });
    await new Promise((z) => srv.listen(0, '127.0.0.1', z));
    Object.assign(process.env, { TOLATINO_ENTORNO: 'pruebas', STRIPE_SECRET_KEY: `sk_test_${crypto.randomBytes(9).toString('hex')}`, STRIPE_API_BASE: `http://127.0.0.1:${srv.address().port}` });
    const de = async (pm) => PAS.pasarela.carteraDe(pm), cual = [await de('pm_appleX1'), await de('pm_googleX1'), await de('pm_cashX1'), await de(CARD), await de('pm_errX1'), await de('pm_perX1')];
    ok(cual.join() === 'apple,google,cashapp,,sin_respuesta,sin_respuesta', 'con cuál se pagó lo dice Stripe; sin respuesta, no se da por buena', cual);
    const ret = (pm, cartera) => PAS.pasarela.retener({ centavos: 2000, comision: 200, destino: 'acct_1C7', pm, cartera, idem: `c7-${crypto.randomUUID()}`, meta: { order: 'X' } });
    const a = await ret('pm_appleX1', 'apple'), c = await ret('pm_cashX1', 'cashapp');
    ok(a.ok && a.estado === 'retenido' && llego[0].get('automatic_payment_methods[allow_redirects]') === 'never' && !llego[0].has('return_url'), 'Apple Pay: como una tarjeta, sin salir de la app', { a, p: String(llego[0]) });
    ok(c.ok && c.estado === 'accion' && llego[1].get('payment_method_types[0]') === 'cashapp' && /^https?:/.test(llego[1].get('return_url') ?? '') && !llego[1].has('automatic_payment_methods[enabled]'), 'Cash App: su método y a dónde volver', { c, p: String(llego[1]) });
    ok(llego.length === 2 && llego.every((p) => p.get('capture_method') === 'manual' && p.get('application_fee_amount') === '200' && p.get('transfer_data[destination]') === 'acct_1C7' && !p.has('setup_future_usage')), 'las dos se retienen, con la comisión, para el negocio y sin guardarse');
    rutas.length = 0; const gs = []; for (const x of ['pm_appleX1', 'pm_googleX1', 'pm_cashX1', 'pm_errX1']) gs.push(await ACC.guardarTarjeta(x, ''));
    ok(gs.every((x) => !x.ok) && /otra vez/.test(gs[3].msg.es) && !rutas.length && (await guardadas()).length === 1, 'guardar una cartera: Stripe dice qué es y no se adjunta nada; sin respuesta, tampoco', { gs, rutas });
    const gt = await ACC.guardarTarjeta(CARD, ''); ok(gt.ok && gt.tarjeta.ultimos4 === '1881' && rutas.some((x) => x.endsWith(`/${CARD}/attach`)) && (await guardadas()).length === 2, '…y una tarjeta de verdad sí se adjunta y se guarda', { gt, rutas });
    srv.close();
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack); }
  finally {
    for (const x of antes) await q(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [x.key, x.enabled, x.scope, x.cities]);
    await q(`update businesses set status = 'paused' where id = $1`, [B]).catch(() => {});
  }
  console.log(`${checks - fallas}/${checks} comprobaciones`); process.exit(fallas ? 1 : 0);
})();
