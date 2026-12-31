// E1 (10 dic) · Stripe de punta a punta en modo prueba: lo que el código ya puede comprobar sin dinero real (LAUNCH 875, 966, 1957). Contra la base de pruebas
// y un Stripe de mentira LOCAL (un servidor http en este proceso, por STRIPE_API_BASE: la regla de lib/origen-pruebas.ts), con los archivos REALES de apps/web
// (pasarela, stripe, costo-tarjeta, saldo-conectadas, pagos-banco, dinero-alertas) transpilados con pruebas/lib/ts-servidor.cjs. El Stripe de mentira
// contesta con la forma de la API (payment_intents con latest_charge.balance_transaction expandido, balance con Stripe-Account, accounts) y anota lo que
// llegó; la validez de cada parámetro contra la especificación la mira el contrato (scripts/contrato-stripe, stripe-mock).
//   1. El costo REAL de la tarjeta (875): solo «stripe_fee» (sin la comisión de To'Latino); sin balance_transaction, «todavía no se sabe»; una forma rara o un
//      500, «no contestó» (nunca un número inventado); en el simulador, 2.9 % + 30 ¢ de lo capturado y nada mientras está retenido.
//   2. La conciliación del día trae el costo en la MISMA lista (expand data.latest_charge.balance_transaction, con paginación) y guardarCostos lo escribe
//      una vez: no pisa uno guardado y la base no deja cambiarlo (payments_costo_fijo).
//   3. Al devolver todo: leerCostoDeOperacion pregunta el real y costoAbsorbido lo usa en proporción; sin real, el estimado y dice que es estimado.
//   4. El saldo de una cuenta conectada (966): con SU cabecera Stripe-Account; negativo → alerta connected_negative (una por episodio) y su lectura queda
//      anotada; sigue negativa → no repite; vuelve a cero → se cierra sola; otra vez negativa → se reabre; sin respuesta → anotada sin saldo y sin cambiar
//      nada; una cuenta sin dinero que volvió no se mira.
//   4b. Las esperas (un intento sin respuesta se repite a los 15 min, una lectura con respuesta a las 6 h), lo que el equipo resolvió con el saldo aún
//      negativo (7 días sin alertar salvo que empeore o haya vuelto a cero antes) y el tope de la vuelta (un lote de 5 a la vez; el resto en la próxima).
//   6. 0322 (LAUNCH 877): aplica la migración real y mira que una liquidación pendiente sembrada en su martes queda en su lunes (el disparador de la tabla
//      se apaga solo para esa corrección y vuelve a encenderse), que la del día ya pasado no se toca, el aviso nuevo y la regla de la base.
//   5. El calendario en las cuentas que ya existían (1957): la marca de 0321 hace que el barrido de las pausas le pida a Stripe el martes y
//      debit_negative_balances, también a las sillas; si Stripe no contesta, la marca sigue.
// Uso: node pruebas/correr.mjs --servir stripe9q   (o DATABASE_URL de su base: node pruebas/e2e/stripe9q.cjs)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const http = require('http'), crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex');

// ── El Stripe de mentira ──
const llegadas = [];
const ST = { saldos: new Map(), cuentas500: new Set(), intents: new Map() };
const bt = (fee, comision = 0) => ({ id: 'txn_' + RUN, object: 'balance_transaction', fee: fee + comision, fee_details: [{ type: 'stripe_fee', amount: fee }, ...(comision ? [{ type: 'application_fee', amount: comision }] : [])] });
const srv = http.createServer((req, res) => {
  const c = []; req.on('data', (x) => c.push(x)); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), cuerpo = Buffer.concat(c).toString('utf8'), cuenta = req.headers['stripe-account'] ?? null;
    llegadas.push({ metodo: req.method, ruta: u.pathname, q: u.search, cuerpo, cuenta, llave: req.headers.authorization === 'Bearer sk_test_e1q' });
    const fin = (st, j) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (req.headers.authorization !== 'Bearer sk_test_e1q') return fin(401, { error: { type: 'invalid_request_error', message: 'Invalid API Key provided.' } });
    let m;
    if (req.method === 'GET' && (m = /^\/v1\/payment_intents\/([A-Za-z0-9_]+)$/.exec(u.pathname))) {
      const x = ST.intents.get(m[1]);
      if (x === 500) return fin(500, { error: { type: 'api_error', message: 'boom' } });
      if (!x) return fin(404, { error: { type: 'invalid_request_error', code: 'resource_missing' } });
      return fin(200, { id: m[1], object: 'payment_intent', ...x });
    }
    if (req.method === 'GET' && u.pathname === '/v1/payment_intents') {
      // Dos páginas: la paginación (starting_after) también trae el costo.
      const p1 = [{ id: `pi_e1q_l1_${RUN}`, amount: 5000, amount_received: 5000, status: 'succeeded', latest_charge: { amount_refunded: 0, balance_transaction: bt(175, 500) } }];
      const p2 = [{ id: `pi_e1q_l2_${RUN}`, amount: 3000, amount_received: 3000, status: 'succeeded', latest_charge: { amount_refunded: 0, balance_transaction: bt(117) } },
                  { id: `pi_e1q_l3_${RUN}`, amount: 2000, amount_received: 0, status: 'requires_capture', latest_charge: { amount_refunded: 0, balance_transaction: null } }];
      return fin(200, u.searchParams.get('starting_after') ? { object: 'list', data: p2, has_more: false } : { object: 'list', data: p1, has_more: true });
    }
    if (req.method === 'GET' && ['/v1/refunds', '/v1/transfers', '/v1/disputes', '/v1/payouts'].includes(u.pathname)) return fin(200, { object: 'list', data: [], has_more: false });
    if (req.method === 'GET' && u.pathname === '/v1/balance') {
      if (ST.cuentas500.has(cuenta)) return fin(500, { error: { type: 'api_error', message: 'boom' } });
      const s = ST.saldos.get(cuenta);
      if (!s) return fin(404, { error: { type: 'invalid_request_error', message: 'No such account' } });
      return fin(200, { object: 'balance', livemode: false, available: [{ amount: s[0], currency: 'usd' }, { amount: 999999, currency: 'eur' }], pending: [{ amount: s[1], currency: 'usd' }] });
    }
    if (req.method === 'POST' && (m = /^\/v1\/accounts\/([A-Za-z0-9_]+)$/.exec(u.pathname))) {
      if (ST.cuentas500.has(m[1])) return fin(500, { error: { type: 'api_error', message: 'boom' } });
      return fin(200, { id: m[1], object: 'account' });
    }
    return fin(404, { error: { type: 'invalid_request_error', message: `Unrecognized request URL (${req.method}: ${u.pathname})` } });
  });
});

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  process.env.TOLATINO_ENTORNO = 'pruebas';
  process.env.STRIPE_API_BASE = `http://127.0.0.1:${srv.address().port}`;
  // ── Los módulos reales ──
  const D = cargar('apps/web/lib/db.ts');
  const LL = { llave: async () => 'sk_test_e1q', llaveYa: () => 'sk_test_e1q', olvidarLlaves() {}, origenes: async () => [] };
  const S = cargar('apps/web/lib/pagos/stripe.ts', { '../llaves-proveedores': LL });
  const PA = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, '../llaves-proveedores': LL, './stripe': S, '../tiendas/revision': { pagoBloqueado: async () => null } });
  const P = PA.pasarela;
  const avisados = [];
  const AL = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': { avisarMuchos: async (...a) => { avisados.push(a); return true; }, avisar: async () => true } });
  const CT = cargar('apps/web/lib/costo-tarjeta.ts', { './db': D, './pagos/pasarela': PA });
  const SC = cargar('apps/web/lib/saldo-conectadas.ts', { './db': D, './pagos/pasarela': PA, './dinero-alertas': AL });
  const PB = cargar('apps/web/lib/pagos-banco.ts', { './db': D, './pagos/pasarela': PA });
  const q = (s, v) => D.db().query(s, v).then((r) => r.rows);
  const q1 = async (s, v) => (await q(s, v))[0];
  try {
    // ── Lo propio de esta corrida: un negocio, una persona que paga, órdenes y cobros ──
    const CAT = (await q1(`select id from categories order by id limit 1`)).id, U = (await q1(`select u.id::text from users u order by u.created_at, u.id limit 1`)).id;
    const negocio = async (k) => { const id = `b9q-${RUN}-${k}`; await q(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', $2, $3, 'active')`, [id, CAT, `Stripe 9q ${k}`]); return id; };
    const B1 = await negocio('a'), B2 = await negocio('b');
    let NUM = Number(String(Date.now()).slice(-7)) * 10 + 3;
    const cobro = async (b, pi, monto, st = 'captured') => {
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details)
                             values ($1, 'order', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4, '{}'::jsonb) returning id::text`, [String(++NUM), b, U, monto])).id;
      const p = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at)
                            values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, 500, $6, case when $6 = 'captured' then now() end) returning id::text`, [op, U, b, pi, monto, st])).id;
      return { op, p };
    };
    const feeDe = async (p) => (await q1(`select stripe_fee_cents as f from payments where id = $1::bigint`, [p])).f;

    console.log('1 · El costo real de la tarjeta (875)');
    ST.intents.set(`pi_e1q_fee_${RUN}`, { latest_charge: { id: 'ch_1', balance_transaction: bt(175, 500) } });
    ST.intents.set(`pi_e1q_solo_${RUN}`, { latest_charge: { id: 'ch_2', balance_transaction: { fee: 88 } } });
    ST.intents.set(`pi_e1q_sinbt_${RUN}`, { latest_charge: { id: 'ch_3', balance_transaction: null } });
    ST.intents.set(`pi_e1q_sincargo_${RUN}`, { latest_charge: null });
    ST.intents.set(`pi_e1q_raro_${RUN}`, { latest_charge: { id: 'ch_4', balance_transaction: { fee: 'mucho' } } });
    ST.intents.set(`pi_e1q_500_${RUN}`, 500);
    ST.intents.set(`pi_e1q_sinsf_${RUN}`, { latest_charge: { id: 'ch_5', balance_transaction: { fee: 675, fee_details: [{ type: 'application_fee', amount: 500 }, { type: 'tax', amount: 0 }] } } });
    const a = await P.costoTarjeta(`pi_e1q_fee_${RUN}`);
    ok(a.ok && a.centavos === 175, `solo «stripe_fee» (175), sin la comisión de To'Latino (500): ${JSON.stringify(a)}`);
    const ll = llegadas.filter((x) => x.ruta === `/v1/payment_intents/pi_e1q_fee_${RUN}`).at(-1);
    ok(!!ll && decodeURIComponent(ll.q).includes('expand[0]=latest_charge.balance_transaction') && !ll.cuenta && ll.llave, 'la pregunta lleva expand latest_charge.balance_transaction, con la llave y sin Stripe-Account (el cobro es de la plataforma)');
    ok((await P.costoTarjeta(`pi_e1q_solo_${RUN}`)).centavos === 88, 'sin desglose, el `fee` del balance_transaction');
    const sb = await P.costoTarjeta(`pi_e1q_sinbt_${RUN}`), sc = await P.costoTarjeta(`pi_e1q_sincargo_${RUN}`);
    ok(sb.ok && sb.centavos === null && sc.ok && sc.centavos === null, 'sin balance_transaction o sin cargo: «todavía no se sabe» (null), no cero');
    const ra = await P.costoTarjeta(`pi_e1q_raro_${RUN}`), r5 = await P.costoTarjeta(`pi_e1q_500_${RUN}`);
    ok(!ra.ok && !r5.ok, 'una forma que no se entiende o un 500: «no contestó» (nunca un número inventado)');
    ok(!(await P.costoTarjeta(`pi_e1q_sinsf_${RUN}`)).ok, 'un desglose sin «stripe_fee»: «no contestó», nunca el fee entero (traería la comisión de To\'Latino)');
    const SIMPI = `pi_sim_e1q${RUN}`, SIMPI2 = `pi_sim_e1q${RUN}r`;
    await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, 5000, 500, 'acct_sim_e1q${RUN}', 'succeeded', 5000, 'pm_sim_visa_4242'),
                                                                                                         ($2, 5000, 500, 'acct_sim_e1q${RUN}', 'requires_capture', 0, 'pm_sim_visa_4242')`, [SIMPI, SIMPI2]);
    const n0 = llegadas.length, si = await P.costoTarjeta(SIMPI), si2 = await P.costoTarjeta(SIMPI2);
    ok(si.ok && si.centavos === 175 && si2.ok && si2.centavos === null && llegadas.length === n0, 'simulador: 2.9 % + 30 ¢ de lo capturado (175), nada mientras está retenido, y nada va a Stripe');
    ok(CT.estimado(5000) === 175 && CT.estimado(0) === 0, 'el estimado del libro es la misma tarifa (costo-tarjeta › estimado)');

    console.log('2 · La conciliación trae el costo en la misma lista y se guarda una vez');
    const C1 = await cobro(B1, `pi_e1q_l1_${RUN}`, 5000), C2 = await cobro(B1, `pi_e1q_l2_${RUN}`, 3000), C3 = await cobro(B1, `pi_e1q_l3_${RUN}`, 2000, 'held');
    const n1 = llegadas.length;
    const dd = await P.delDia(new Date(Date.now() - 86400000), new Date(Date.now() + 86400000), []);
    const lista = llegadas.slice(n1).filter((x) => x.ruta === '/v1/payment_intents');
    ok(lista.length === 2 && lista.every((x) => decodeURIComponent(x.q).includes('expand[0]=data.latest_charge.balance_transaction')) && decodeURIComponent(lista[1].q).includes(`starting_after=pi_e1q_l1_${RUN}`),
      'la lista del día pide data.latest_charge.balance_transaction en cada página (dos páginas)');
    const de = (id) => dd.intents.find((x) => x.id === id);
    ok(de(`pi_e1q_l1_${RUN}`)?.costo === 175 && de(`pi_e1q_l2_${RUN}`)?.costo === 117 && de(`pi_e1q_l3_${RUN}`)?.costo === null, 'cada cobro con su costo (175 y 117, de las dos páginas); el retenido, sin costo');
    ok(de(SIMPI)?.costo === 175 && de(SIMPI2)?.costo === null, 'el lado del simulador también lo trae (los dos lados en el sandbox con clave)');
    const g = await CT.guardarCostos(dd.intents);
    ok(g >= 2 && (await feeDe(C1.p)) === 175 && (await feeDe(C2.p)) === 117 && (await feeDe(C3.p)) === null, `guardarCostos escribe los capturados (${g}) y no el retenido`);
    const g2 = await CT.guardarCostos([{ id: `pi_e1q_l1_${RUN}`, costo: 999 }]);
    ok(g2 === 0 && (await feeDe(C1.p)) === 175, 'una segunda lista no pisa el costo ya guardado');
    let neg = '';
    try { await q(`update payments set stripe_fee_cents = 1 where id = $1::bigint`, [C1.p]); } catch (e) { neg = String(e.message); }
    ok(/lo dice Stripe una vez/.test(neg), 'la base no deja cambiar el costo guardado (payments_costo_fijo)');
    await q(`update payments set refunded_cents = 0, updated_at = now() where id = $1::bigint`, [C1.p]);
    ok(true, 'cambiar otra columna del cobro sigue igual (el disparador solo mira stripe_fee_cents)');
    ok((await CT.guardarCostos([{ id: 'no es un pi', costo: 1 }, { id: `pi_e1q_l2_${RUN}`, costo: -3 }, { id: `pi_e1q_l2_${RUN}`, costo: 1.5 }])) === 0, 'guardarCostos ignora ids y costos que no son de Stripe');

    // La conciliación no cae por el paso del costo: ni si su módulo no carga (din9w12o2 en el CI: «fallo/fallo») ni si la escritura falla.
    const conciliacion = (ct) => cargar('apps/web/lib/conciliacion.ts', { './db': D, './su-persona': cargar('apps/web/lib/su-persona.ts'), './pagos/pasarela': PA, './dinero-alertas': AL, ...ct });
    const hoyET = (await q1(`select to_char((now() at time zone 'America/New_York')::date, 'YYYY-MM-DD') as d`)).d;
    const cSin = await conciliacion({}).conciliarDia(hoyET).catch((e) => ({ estado: 'lanzó: ' + e.message }));
    const cMal = await conciliacion({ './costo-tarjeta': { guardarCostos: async () => { throw new Error('boom'); } } }).conciliarDia(hoyET).catch((e) => ({ estado: 'lanzó: ' + e.message }));
    ok(cSin.estado !== 'fallo' && !/^lanzó/.test(cSin.estado) && cMal.estado !== 'fallo' && !/^lanzó/.test(cMal.estado), `el costo de la tarjeta no tumba la conciliación (sin su módulo: ${cSin.estado}; con la escritura fallando: ${cMal.estado})`);

    console.log('3 · Al devolver todo: el real si está, el estimado si no');
    const C4 = await cobro(B1, `pi_e1q_fee_${RUN}`, 6000), C5 = await cobro(B1, `pi_e1q_sinbt_${RUN}`, 4000), C6 = await cobro(B1, `pi_e1q_500_${RUN}`, 4000);
    ok((await CT.leerCostoDeOperacion(C4.op)) === true && (await feeDe(C4.p)) === 175, 'leerCostoDeOperacion pregunta y guarda el real (175)');
    ok((await CT.leerCostoDeOperacion(C4.op)) === false, 'la segunda vez no pregunta (ya está)');
    ok((await CT.leerCostoDeOperacion(C5.op)) === false && (await feeDe(C5.p)) === null && (await CT.leerCostoDeOperacion(C6.op)) === false, 'sin balance_transaction o con un 500: no guarda nada y no lanza');
    const c = await D.db().connect(); await c.query('begin'); // como en el servidor: dentro de una transacción
    const k1 = await CT.costoAbsorbido(c, C4.op, 6000), k2 = await CT.costoAbsorbido(c, C4.op, 3000), k3 = await CT.costoAbsorbido(c, C5.op, 4000), k4 = await CT.costoAbsorbido(c, C4.op, 0); await c.query('commit'); c.release();
    ok(k1.real && k1.centavos === 175 && k2.real && k2.centavos === 88, `todo devuelto: el real entero (175); la mitad: en proporción (88)`);
    ok(!k3.real && k3.centavos === 146 && k4.centavos === 0, 'sin el real: el estimado de lo devuelto (146) y dice que es estimado; nada devuelto, nada');

    console.log('4 · El saldo negativo de una cuenta conectada (966)');
    // 13 dic (LAUNCH «pruebas que dependen de la hora en que corren») · La alerta es una por episodio con el sujeto saldo:<cuenta>:<día de Nueva York>
    // (lib/saldo-conectadas.ts): «reabre el mismo día» (4) y «alerta nueva el mismo día, …-2» (4b) dan por hecho que 4 y 4b corren en UN día. Si
    // faltan menos de 5 min para la medianoche de Nueva York (las dos partes tardan segundos), se espera a que pase; al final de 4b se comprueba que
    // el día no cambió (si cambió, la roja dice por qué y no se confunde con un fallo del dinero). La lógica del dinero no se toca.
    const diaNY = async () => (await q1(`select to_char((now() at time zone 'America/New_York')::date, 'YYYYMMDD') as d`)).d;
    const aMedianoche = async () => Number((await q1(`select extract(epoch from (date_trunc('day', now() at time zone 'America/New_York') + interval '1 day') - (now() at time zone 'America/New_York'))::int as s`)).s);
    { const s = await aMedianoche(); if (s < 300) { console.log(`  (faltan ${s} s para la medianoche de Nueva York: se espera)`); await new Promise((r) => setTimeout(r, (s + 5) * 1000)); } }
    const DIA4 = await diaNY();
    const AC = `acct_e1qneg${RUN}`, AC2 = `acct_e1qsin${RUN}`;
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, false), ($3, $4, 'enabled', true, true, false)`, [B1, AC, B2, AC2]);
    ST.saldos.set(AC, [-1250, 300]); ST.saldos.set(AC2, [-5000, 0]);
    const s1 = await P.saldoCuenta(AC);
    ok(s1.ok && s1.disponible === -1250 && s1.pendiente === 300, `saldoCuenta: lo disponible y lo pendiente en dólares (sin otras monedas): ${JSON.stringify(s1)}`);
    ok(llegadas.filter((x) => x.ruta === '/v1/balance').at(-1)?.cuenta === AC, 'con la cabecera Stripe-Account de ESA cuenta');
    ok(!(await P.saldoCuenta(`acct_e1qnadie${RUN}`)).ok, 'una cuenta que Stripe no conoce: «no contestó»');
    ok((await SC.cuentasAMirar({ solo: [AC, AC2] })).length === 0, 'sin dinero que volvió, ninguna de las dos se mira');
    await q(`insert into disputes (stripe_dispute_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2, 'hzl', 2000, 'needs_response', false)`, [`dp_e1q_${RUN}`, B1]);
    const L1 = await SC.cuentasAMirar({ solo: [AC, AC2] });
    ok(L1.length === 1 && L1[0].acct === AC && L1[0].city === 'hzl', 'con una disputa reciente se mira la de ese negocio, y solo esa');
    const alerta = () => q(`select a.subject_id as s, a.amount_cents::int as m, a.business_id as b, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
                              from money_alerts a where a.kind = 'connected_negative' and left(a.subject_id, length($1)) = $1 order by a.at`, [`saldo:${AC}:`]);
    const lect = async () => (await q1(`select count(*)::int as n from connected_balance_checks where stripe_account_id = $1`, [AC])).n;
    const av0 = avisados.length;
    const v1 = await SC.vigilarSaldos({ solo: [AC] });
    let A = await alerta();
    ok(v1.negativas === 1 && A.length === 1 && A[0].m === 950 && A[0].b === B1 && A[0].ult === null && avisados.length === av0 + 1, `negativa (−1250 + 300): alerta connected_negative por 9.50, con su negocio, y aviso al equipo: ${JSON.stringify(A)}`);
    const k = await q1(`select available_cents::int as d, pending_cents::int as p, answered, city_id as c from connected_balance_checks k where k.stripe_account_id = $1 order by k.id desc limit 1`, [AC]);
    ok(k.d === -1250 && k.p === 300 && k.answered && k.c === 'hzl', 'la lectura queda anotada (solo inserción) con su ciudad');
    let neg2 = ''; try { await q(`update connected_balance_checks set available_cents = 0 where stripe_account_id = $1`, [AC]); } catch (e) { neg2 = String(e.message); }
    ok(/solo de inserción/.test(neg2), 'las lecturas no se cambian');
    const v2 = await SC.vigilarSaldos({ solo: [AC] });
    ok(v2.negativas === 0 && (await alerta()).length === 1 && avisados.length === av0 + 1, 'sigue negativa: no abre otra ni vuelve a avisar');
    ST.cuentas500.add(AC);
    const n2 = await lect(), v3 = await SC.vigilarSaldos({ solo: [AC] });
    const k3b = await q1(`select available_cents, answered from connected_balance_checks k where k.stripe_account_id = $1 order by k.id desc limit 1`, [AC]);
    ok(v3.miradas === 1 && (await lect()) === n2 + 1 && k3b.answered === false && k3b.available_cents === null && (await alerta())[0].ult === null, 'Stripe no contesta: anotada sin saldo y la alerta sigue igual (no se da por buena)');
    ST.cuentas500.delete(AC); ST.saldos.set(AC, [0, 0]);
    const v4 = await SC.vigilarSaldos({ solo: [AC] });
    A = await alerta();
    ok(v4.cerradas === 1 && A.length === 1 && A[0].ult === 'resuelta_sola', 'vuelve a cero: se cierra sola');
    ok((await SC.vigilarSaldos({ solo: [AC] })).cerradas === 0, 'cerrada, no se vuelve a cerrar');
    ST.saldos.set(AC, [-200, 0]);
    const v5 = await SC.vigilarSaldos({ solo: [AC] });
    A = await alerta();
    ok(v5.negativas === 1 && A.at(-1).ult === 'reabierta_sola' && avisados.length === av0 + 2, 'negativa otra vez (el mismo día): el episodio se reabre y avisa');
    const v6 = await SC.vigilarSaldos({ solo: [AC] });
    ok(v6.negativas === 0 && avisados.length === av0 + 2 && (await alerta()).at(-1).ult === 'reabierta_sola', 'reabierta y sigue negativa: no vuelve a avisar en cada vuelta');
    await q(`update disputes set created_at = now() - interval '30 days' where stripe_dispute_id = $1`, [`dp_e1q_${RUN}`]);
    ok((await SC.cuentasAMirar({ solo: [AC] })).length === 1, 'sin dinero reciente, la cuenta con su alerta abierta se sigue mirando (para cerrarla)');
    ST.saldos.set(AC, [10, 0]); await SC.vigilarSaldos({ solo: [AC] });
    ok((await SC.cuentasAMirar({ solo: [AC] })).length === 0, 'cerrada y sin dinero reciente, ya no se mira');

    console.log('4b · Las esperas, el tope de la vuelta y lo que el equipo ya resolvió');
    const B3 = await negocio('c'), AC3 = `acct_e1qcal${RUN}`;
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, false)`, [B3, AC3]);
    await q(`insert into disputes (stripe_dispute_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2, 'hzl', 900, 'needs_response', false)`, [`dp_e1q3_${RUN}`, B3]);
    ST.saldos.set(AC3, [-800, 0]);
    const mas = (min) => new Date(Date.now() + min * 60_000);
    const toca = async (ahora) => (await SC.cuentasAMirar({ solo: [AC3], conEspera: true, ahora })).length === 1;
    ok(await toca(), 'nunca mirada: toca');
    ST.cuentas500.add(AC3); await SC.vigilarSaldos({ solo: [AC3] }); ST.cuentas500.delete(AC3);
    ok(!(await toca()) && (await toca(mas(SC.REINTENTO_MIN + 1))), `sin respuesta: no cuenta como mirada, se vuelve a preguntar pasados ${SC.REINTENTO_MIN} min (no ${SC.CADA_H} h)`);
    const alertas3 = async () => q(`select a.id::text, a.subject_id as s, a.amount_cents::int as m, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult
                                     from money_alerts a where a.kind = 'connected_negative' and left(a.subject_id, length($1)) = $1 order by a.at, a.id`, [`saldo:${AC3}:`]);
    const w1 = await SC.vigilarSaldos({ solo: [AC3] });
    let A3 = await alertas3();
    ok(w1.negativas === 1 && A3.length === 1 && A3[0].m === 800, 'con respuesta y negativa: alerta');
    ok(!(await toca(mas(SC.REINTENTO_MIN + 1))) && (await toca(mas(SC.CADA_H * 60 + 1))), `con respuesta: la siguiente a las ${SC.CADA_H} h`);
    const resolver = (id) => q(`insert into money_alert_notes (alert_id, action, staff_id, note) values ($1::bigint, 'resuelta_a_mano', $2::uuid, 'e1q: el negocio repone')`, [id, U]);
    await resolver(A3[0].id);
    const av3 = avisados.length;
    const w2 = await SC.vigilarSaldos({ solo: [AC3] });
    ST.saldos.set(AC3, [-500, 0]); const w3 = await SC.vigilarSaldos({ solo: [AC3] });
    ok(w2.calladas === 1 && w3.calladas === 1 && (await alertas3()).length === 1 && avisados.length === av3, `resuelta a mano y sigue negativa (igual o mejor): no vuelve a alertar en ${SC.CALMA_DIAS} días`);
    ST.saldos.set(AC3, [-1000, 0]); const w4 = await SC.vigilarSaldos({ solo: [AC3] });
    A3 = await alertas3();
    ok(w4.negativas === 1 && A3.length === 2 && A3[1].m === 1000 && A3[1].s === `${A3[0].s}-2` && A3[1].ult === null && avisados.length === av3 + 1, `empeora (−10.00 contra −8.00 al resolverla): alerta nueva el mismo día (${A3[1]?.s})`);
    await resolver(A3[1].id);
    const w5 = await SC.vigilarSaldos({ solo: [AC3] }), w6 = await SC.vigilarSaldos({ solo: [AC3], ahora: mas((SC.CALMA_DIAS + 1) * 1440) });
    A3 = await alertas3();
    ok(w5.calladas === 1 && w6.negativas === 1 && A3.length === 3 && A3[2].s === `${A3[0].s}-3`, `pasados ${SC.CALMA_DIAS} días y todavía negativa: vuelve a alertar`);
    await resolver(A3[2].id);
    ST.saldos.set(AC3, [50, 0]); await SC.vigilarSaldos({ solo: [AC3] });
    ST.saldos.set(AC3, [-100, 0]); const w7 = await SC.vigilarSaldos({ solo: [AC3] });
    ok(w7.negativas === 1 && (await alertas3()).length === 4, 'resuelta, volvió a cero o más y cayó otra vez: episodio nuevo, alerta aunque sea menos');
    ok(A3.every((x) => x.s.startsWith(`saldo:${AC3}:${DIA4}`)) && (await diaNY()) === DIA4, `4 y 4b corrieron en un solo día de Nueva York (${DIA4}): el sujeto de cada alerta es saldo:<cuenta>:${DIA4}`);
    // El tope de la vuelta: con el tope gastado, solo el primer lote; el resto queda para la próxima.
    const muchas = [];
    for (let i = 0; i < SC.LOTE + 2; i++) {
      const b = await negocio(`t${i}`), ac = `acct_e1qtope${i}${RUN}`; muchas.push(ac); ST.saldos.set(ac, [100, 0]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, false)`, [b, ac]);
      await q(`insert into disputes (stripe_dispute_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2, 'hzl', 100, 'needs_response', false)`, [`dp_e1qt${i}_${RUN}`, b]);
    }
    const nb = llegadas.length, w8 = await SC.vigilarSaldos({ solo: muchas, topeMs: -1 });
    ok(w8.miradas === SC.LOTE && w8.quedan === 2 && llegadas.length - nb === SC.LOTE, `tope gastado: mira un lote (${SC.LOTE}, a la vez) y deja ${w8.quedan} para la próxima`);
    const w9 = await SC.vigilarSaldos({ solo: muchas, conEspera: true });
    ok(w9.miradas === 2 && w9.quedan === 0, 'la próxima vuelta mira las que quedaron (y no repite las ya miradas)');

    console.log('5 · El calendario (martes) y debit_negative_balances en las cuentas que ya existían (1957)');
    const mem = (await q1(`insert into business_members (business_id, kind, display_name) values ($1, 'renter', 'Silla 9q') returning id::text`, [B1])).id;
    const SI = `acct_e1qsilla${RUN}`;
    await q(`insert into member_payout_accounts (member_id, business_id, stripe_account_id, simulated, payouts_sync_at) values ($1::uuid, $2, $3, false, now() - interval '2 minutes')`, [mem, B1, SI]);
    await q(`update stripe_accounts set payouts_sync_at = now() - interval '2 minutes', payouts_paused = false where business_id = $1`, [B1]);
    await q(`update stripe_accounts set payouts_sync_at = now() - interval '2 minutes', payouts_paused = true where business_id = $1`, [B2]);
    const n3 = llegadas.length;
    await PB.sincronizarPausas();
    const pedido = (acct) => llegadas.slice(n3).filter((x) => x.metodo === 'POST' && x.ruta === `/v1/accounts/${acct}`).map((x) => decodeURIComponent(x.cuerpo)).at(-1) ?? '';
    const ps = pedido(SI), pa = pedido(AC), pb = pedido(AC2);
    ok(ps.includes('settings[payouts][schedule][interval]=weekly') && ps.includes('settings[payouts][schedule][weekly_anchor]=tuesday') && ps.includes('settings[payouts][schedule][delay_days]=minimum') && ps.includes('settings[payouts][debit_negative_balances]=true'), `la silla recibe el martes y debit_negative_balances: ${ps}`);
    ok(pa.includes('weekly_anchor]=tuesday') && pa.includes('delay_days]=minimum') && pa.includes('debit_negative_balances]=true'), 'la cuenta del negocio, igual (con delay_days «minimum»: LAUNCH 877)');
    ok(pb.includes('settings[payouts][schedule][interval]=manual') && pb.includes('debit_negative_balances]=true') && !pb.includes('weekly_anchor') && !pb.includes('delay_days'), 'la cuenta en pausa recibe manual (y debit_negative_balances), no el martes');
    const marcas = await q1(`select (select payouts_sync_at is null from member_payout_accounts where member_id = $1::uuid) as s, (select bool_and(payouts_sync_at is null) from stripe_accounts where business_id in ($2, $3)) as b`, [mem, B1, B2]);
    ok(marcas.s && marcas.b, 'Stripe contestó: las marcas se limpian');
    ST.cuentas500.add(SI);
    await q(`update member_payout_accounts set payouts_sync_at = now() - interval '2 minutes' where member_id = $1::uuid`, [mem]);
    await PB.sincronizarPausas();
    ok((await q1(`select payouts_sync_at is not null as m from member_payout_accounts where member_id = $1::uuid`, [mem])).m, 'Stripe no contesta: la marca sigue (la vuelta siguiente lo vuelve a pedir)');
    ST.cuentas500.delete(SI);
    await q(`update member_payout_accounts set payouts_sync_at = null where member_id = $1::uuid`, [mem]);
    await q(`update stripe_accounts set payouts_paused = false, payouts_sync_at = null where business_id in ($1, $2)`, [B1, B2]);

    console.log('6 · 0322 (LAUNCH 877): las liquidaciones que no llegaron a su día pasan a su lunes; la regla de la transferencia vive en la base');
    // Dos fechas del negocio: una que termina mañana (su liquidación, pendiente, con pay_on puesto en el MARTES como antes de 0322) y otra cuyo día ya
    // pasó (pay_on de ayer: no se toca). El disparador de la tabla repone pay_on en una pendiente: la migración lo apaga solo para su corrección.
    const crudo = async (fn) => { const k = await D.db().connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
    // 13 dic (main 49065017261, rojo dos veces el sábado 12 a las 23:30 de Nueva York) · Cada fecha empieza a las 8 p. m. y termina a las 10 p. m. de SU
    // día en Nueva York (lo mismo que dice el evento: 1200–1320), nunca «ahora + N días»: así su fin queda lejos del corte de la noche (6 a. m.) y de la
    // medianoche, y la regla de la noche (0396) y la del día (0322) dan el mismo lunes a cualquier hora en que corra la prueba. «Hoy» es el de la ciudad,
    // preguntado una vez a la base.
    const HOY9Q = (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const fecha = (dias) => crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at)
                                 values ($1, 'hzl', $2, 'noche', '{"es":"Prueba 9q","en":"Test 9q"}'::jsonb, $3::date + $4::int, 1200, 1320, 'tickets', 'live', now()) returning id::text`, [`s9q-${RUN}-${dias < 0 ? "p" : "f"}${Math.abs(dias)}`, B1, HOY9Q, dias])).rows[0].id;
      const f = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date)
                                 select $1::bigint, 'hzl', (x.d + time '20:00') at time zone 'America/New_York', (x.d + time '22:00') at time zone 'America/New_York', (x.d + time '20:00') at time zone 'America/New_York', x.d
                                   from (select $2::date + $3::int as d) x returning id::text`, [e, HOY9Q, dias])).rows[0].id;
      return f;
    });
    const F1 = await fecha(1), F2 = await fecha(-9);
    await q(`insert into event_settlements (event_date_id) values ($1::bigint), ($2::bigint)`, [F1, F2]);
    // 11 dic (OP1 · A, 0396) · El disparador de la tabla cuenta la NOCHE (antes de las 6 a. m. es la noche anterior): LUN es su regla. 0322, que esta
    // prueba vuelve a aplicar entera, escribe con la regla de su día (el día del fin a secas): LUN0322. Solo difieren si la fecha termina un lunes entre
    // 0 y 6 a. m. de Nueva York. Con el fin «ahora + 1 día + 2 h» eso pasaba cuando la prueba corría del sábado 22:00 al domingo 4:00: 0322 dejaba la fila
    // en el lunes siguiente y el disparador, que en una pendiente REPONE el pay_on que tenía (no lo recalcula), lo conservaba (rojo de 49065017261). En una
    // base real 0396 corre después de 0322 y vuelve a poner cada pendiente en su noche; el disparador la crea ya con la noche. Con la fecha a las 10 p. m.
    // de su día las dos reglas coinciden siempre, y la prueba lo comprueba.
    const lunes = (f) => q1(`select evt_pago_dia(evt_noche_de(d.ends_at, 'America/New_York'))::text as l, evt_pago_dia(((d.ends_at) at time zone 'America/New_York')::date)::text as v from event_dates d where d.id = $1::bigint`, [f]);
    const { l: LUN, v: LUN0322 } = await lunes(F1);
    ok((await q1(`select extract(isodow from $1::date)::int as d`, [LUN])).d === 1, `con 0322 la regla da lunes (${LUN})`);
    ok(LUN === LUN0322, `la fecha termina lejos del corte de la noche: la regla de la noche y la de 0322 dan el mismo lunes (${LUN} y ${LUN0322})`);
    await crudo((k) => k.query(`update event_settlements set pay_on = $2::date + 1 where event_date_id = $1::bigint`, [F1, LUN]));
    await crudo((k) => k.query(`update event_settlements set pay_on = $2::date - 1 where event_date_id = $1::bigint`, [F2, HOY9Q]));
    const payOn = async (f) => (await q1(`select pay_on::text as p from event_settlements where event_date_id = $1::bigint`, [f])).p;
    const p2antes = await payOn(F2);
    ok((await q1(`select extract(isodow from pay_on)::int as d from event_settlements where event_date_id = $1::bigint`, [F1])).d === 2, 'sembrada como antes de 0322: pendiente con pay_on en su martes');
    await q(`update event_settlements set pay_on = $2::date where event_date_id = $1::bigint`, [F1, LUN]);
    ok((await q1(`select extract(isodow from pay_on)::int as d from event_settlements where event_date_id = $1::bigint`, [F1])).d === 2, 'un update normal no la mueve (el disparador repone pay_on): por eso la migración lo apaga');
    // La migración real, entera (es idempotente: lo demás ya está).
    const sql0322 = require('fs').readFileSync(require('path').join(ENT.RAIZ, 'packages/db/migrations/0322_transferencia_el_lunes.sql'), 'utf8');
    await D.db().query(sql0322);
    ok((await payOn(F1)) === LUN0322, `aplicada 0322: la pendiente quedó en su lunes (${await payOn(F1)})`);
    ok((await payOn(F2)) === p2antes, 'la que ya llegó a su día no se toca');
    const trg = await q1(`select bool_and(tgenabled = 'O') as on, count(*)::int as n from pg_trigger where tgrelid = 'event_settlements'::regclass and not tgisinternal`);
    ok(trg.on && trg.n >= 3, `los disparadores de event_settlements quedan encendidos (${trg.n})`);
    await q(`update event_settlements set pay_on = $2::date + 1 where event_date_id = $1::bigint`, [F1, LUN]);
    ok((await payOn(F1)) === LUN, 'y vuelven a reponer pay_on en una pendiente');
    ok((await q1(`select position('(el día de pago después de la fecha)' in pg_get_functiondef('event_settlements_antes()'::regprocedure)) > 0 and position('(el martes después de la fecha)' in pg_get_functiondef('event_settlements_antes()'::regprocedure)) = 0 as m`)).m, 'el aviso de «todavía no» dice el día de pago, no «el martes»');
    // Con 0337 la clave es fija: fuera de una migración la niega antes «config_fija»; dentro de una (set local) la regla de 0322 sigue mandando.
    let rFija = ''; try { await q(`update config_keys set def = 2 where key = 'evt_pago_dia'`); } catch (e) { rFija = String(e.message); }
    ok(/es fija/.test(rFija), 'fuera de una migración, evt_pago_dia es fija (0337)');
    const comoMigracion = async (sql) => {
      const c = await D.db().connect();
      try { await c.query('begin'); await c.query(`set local tolatino.config_fija = 'migracion'`); await c.query(sql); await c.query('rollback'); return ''; }
      catch (e) { await c.query('rollback').catch(() => undefined); return String(e.message); }
      finally { c.release(); }
    };
    const r877 = await comoMigracion(`update config_keys set def = 2 where key = 'evt_pago_dia'`);
    ok(/va el día ANTES del pago al banco/.test(r877) && /UNA misma sentencia/.test(r877), 'la base no deja la transferencia el mismo día que el banco, y dice cómo mover las dos');
    const r877b = await comoMigracion(`insert into platform_config (key, value) values ('evt_pago_dia', '3'::jsonb)`);
    ok(/va el día ANTES del pago al banco/.test(r877b), 'ni por el valor guardado (platform_config)');
    const cfg = await q1(`select cfg_int('evt_pago_dia') as t, cfg_int('pagos_banco_dia') as b`);
    ok(cfg.t === 1 && cfg.b === 2, 'lunes (1) la transferencia, martes (2) el banco');
  } catch (e) {
    fallas++; console.log('  ✗ la prueba se cortó:', e && e.stack || e);
  } finally {
    srv.close();
    await D.db().end?.().catch?.(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} stripe9q: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
