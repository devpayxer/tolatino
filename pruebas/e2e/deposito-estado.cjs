// 22 dic (CA-7a, porción P; decisión DG, migración 0536) · El tope del depósito de Hogar, por estado (deposit_rules), en una transacción que se deshace y con el SERVIDOR real.
//   1. Pensilvania, igual que antes al centavo: $1,000.00, $1,000.01 y $5,000 (la cuenta de antes contra la de ahora).
//   2. Lo que ve el cliente (oficiosPublico + depositoDe, lo mismo que pinta la ficha y el Booking) es lo que se guarda y se retiene (enviarVisita).
//   3. Sin regla en el estado del negocio, sin regla en el de la casa, o con la regla apagada: $0 de depósito y sin tarjeta. Con dos estados, el más estricto.
//   4. El código postal: el estado de los 50 y DC por su prefijo; uno de ningún estado no reserva a $0, se pide corregirlo antes de retener.
//   5. Auto, que no tiene regla en ningún estado, no cambia. La app lee la regla y no la escribe.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/deposito-estado.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const NEG = 'hermanos-diaz-multiservicios', TALLER = 'taller-hermanos-pena', CLIENTA = '5705550122';
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez (con su punto de guardado): el servidor lanza varias juntas y aquí hay una sola conexión.
  const q = (t, p) => { const r = cola.then(async () => { const s = `g_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  // begin / commit / rollback del servidor, como puntos de guardado dentro de la transacción de la prueba.
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; const r = await C.query(`rollback to savepoint ${s}`); return r; }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const DB = { 'apps/web/lib/db.ts': { db: () => ({ query: q, connect: async () => conexion() }), tx } };
  const L = (f, x) => cargarApp(`apps/web/lib/${f}.ts`, { ...DB, ...x });
  // Su tarjeta guardada, activa: otra prueba pudo quitarla, y con una tarjeta quitada no se reserva (tarjeta-viva).
  const PM = require('../lib/negocio-nuevo.cjs').tarjeta(CLIENTA);
  try {
    await C.query('begin');
    console.log('\n1 · Pensilvania, igual que antes');
    const TS = L('total-servicio'), OP = L('oficios-publico'), VI = L('visitas');
    const antes = (pol, s, total) => { let d = total > 0 && !['desde', 'cotiza', 'pres'].includes(s.k) ? Math.min(pol.big && pol.bigOver && total >= pol.bigOver ? pol.big : pol.dep, total) : pol.dep; if (total > 100000) d = Math.min(d, Math.floor(total / 3)); return d; };
    const pa = await OP.topesDeposito({ query: q }, NEG, null), s0 = { k: 'fijo', a: {} };
    ok(JSON.stringify(pa) === '[{"over":100000,"num":1,"den":3}]', `la regla de PA sale de la base (${JSON.stringify(pa)})`);
    for (const dep of [2000, 50000, 400000]) for (const t of [3000, 99999, 100000, 100001, 100002, 100003, 250000, 500000, 999999]) {
      const p = { dep, kinds: [], min: null, big: null, bigOver: null }, a = antes(p, s0, t), d = TS.depositoDe(p, s0, t, pa);
      if (a !== d) throw new Error(`ASSERT depósito ${dep}, total ${t}: antes ${a}, ahora ${d}`);
    }
    const alto = { dep: 400000, kinds: [], min: null, big: null, bigOver: null };
    ok([100000, 100001, 500000].map((t) => TS.depositoDe(alto, s0, t, pa)).join() === '100000,33333,166666', 'mismo depósito que antes en 27 combinaciones: $1,000.00 → $1,000.00 · $1,000.01 → $333.33 · $5,000.00 → $1,666.66');

    console.log('\n2 · Lo que se ve es lo que se retiene');
    const yo = (await v1(`select id::text from users where phone = '+1${CLIENTA}'`)).id;
    // Lo que Marisol pidió en otras pruebas no gasta su tope del día (0720); dentro de la transacción, que no se guarda.
    await q(`update operations set sent_at = sent_at - interval '1 day' where user_id = $1 and kind = 'appointment' and sent_at > now() - interval '1 day'`, [yo]);
    await q(`insert into user_vehicles (user_id, year, make, model, size, is_default) values ($1, 2019, 'toyota', 'Corolla', 's', true)`, [yo]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id) select $1, '100 W Broad St', '18201', city_id from businesses where id = $2 returning id`, [yo, NEG])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, simulated) select x, 'acct_sim_' || x, 'enabled', true, true from unnest($1::text[]) x on conflict (business_id) do update set charges_enabled = true`, [[NEG, TALLER]]);
    await q(`insert into booking_policies (business_id, deposit_cents) select x, 50000 from unnest($1::text[]) x on conflict (business_id) do update set deposit_cents = 50000, deposit_kinds = '{}', deposit_min_price_cents = null, deposit_big_cents = null, deposit_big_over_cents = null, auto_approve = false`, [[NEG, TALLER]]);
    const svc = async (b) => { const x = (await v1(`select id::text from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra order by items.id limit 1`, [b])).id; await q(`update items set svc_kind = 'fijo', svc_attrs = '{}', svc_opts = '[]', duration_min = 60, sell = true, is_free = false, price_cents = 100001 where id = $1`, [x]); return x; };
    const it = await svc(NEG), ta = await svc(TALLER);
    const ve = async (b, id) => { const op = await OP.oficiosPublico(b, yo), s = op.servicios.find((x) => x.id === id), casa = op.casas[0]; return TS.depositoDe(op.pol, s, s.cents, casa?.topes ?? op.topes); };
    const reserva = async (b, id, pm) => { let r = null; for (let i = 1; i < 13; i++) for (let m = 480; m < 1140; m += 30) { r = await VI.enviarVisita(yo, b, { svc: id, opts: {}, adds: [], z: null, w: null, n: 1, i, m, acceso: 'casa', pm, clave: randomUUID() }, 'pruebas'); if (r.ok || r.tarjeta || !r.hora) return r; } return r; };
    const guardado = async (r) => { if (!r.ok) throw new Error('no se pudo reservar: ' + JSON.stringify(r)); const o = await v1(`select coalesce(o.deposit_cents, 0)::int as dep, (select coalesce(sum(p.amount_cents), 0)::int from payments p where p.operation_id = o.id) as ret from operations o where number = $1`, [r.numero]); await q(`update operations set status = 'cancelled' where number = $1`, [r.numero]); return o; };
    let r = await reserva(NEG, it, PM), g = r.ok ? await guardado(r) : null, v = await ve(NEG, it);
    ok(r.ok && v === 33333 && g.dep === 33333 && g.ret === 33333, `$1,000.01 en PA: el cliente ve $333.33, se guarda y se retiene $333.33 (${JSON.stringify({ v, ...g, msg: r.msg?.es })})`);
    await q(`update items set price_cents = 100000 where id = $1`, [it]); r = await reserva(NEG, it, PM); g = await guardado(r); v = await ve(NEG, it);
    ok(v === 50000 && g.dep === 50000 && g.ret === 50000, `$1,000.00 justos: sin tope, los $500 del negocio (${JSON.stringify({ v, ...g })})`);

    console.log('\n3 · Otros estados');
    const ciudad = (await v1(`select city_id as c from businesses where id = $1`, [NEG])).c;
    const caso = async (que, prep) => { await C.query('savepoint caso'); await prep(); const v = await ve(NEG, it), sinCasa = TS.depositoDe({ ...alto }, s0, 100000, await OP.topesDeposito({ query: q }, NEG, null)), r = await reserva(NEG, it, null), g = r.ok ? await guardado(r) : null; await C.query('rollback to savepoint caso');
      ok(v === 0 && r.ok && g.dep === 0 && g.ret === 0, `${que}: el cliente ve $0 y se reserva sin tarjeta ni retención (${JSON.stringify({ v, ...g, msg: r.msg?.es })})`); return sinCasa; };
    ok(await caso('ciudad de otro estado sin regla', async () => { await q(`update cities set state = 'NJ' where id = $1`, [ciudad]); await q(`update user_addresses set state = 'PA' where id = $1`, [dir]); }) === 0, 'y sin haber elegido casa, también $0');
    await caso('la casa del cliente en un estado sin regla', () => q(`update user_addresses set state = 'NJ' where id = $1`, [dir]));
    ok(await caso('la regla de PA apagada', () => q(`update deposit_rules set status = 'off' where scope = 'PA'`)) === 0, 'y sin casa, $0: apagada nunca es «sin tope»');
    await C.query('savepoint dos'); await q(`insert into deposit_rules (scope, category_id, over_cents, max_num, max_den) values ('NJ', 'NEG-HOGAR', 50000, 1, 10)`); await q(`update user_addresses set state = 'NJ' where id = $1`, [dir]);
    v = await ve(NEG, it); r = await reserva(NEG, it, PM); g = await guardado(r); ok(v === 10000 && g.dep === 10000 && g.ret === 10000, `con regla en los dos, la más estricta: un décimo de $1,000 (${JSON.stringify({ v, ...g })})`); await C.query('rollback to savepoint dos');

    console.log('\n4 · El código postal');
    const Z = {'AL': '35203', 'AK': '99501', 'AZ': '85004', 'AR': '72201', 'CA': '90012', 'CO': '80202', 'CT': '06103', 'DE': '19901', 'DC': '20001', 'FL': '33101', 'GA': '30303', 'HI': '96813', 'ID': '83702', 'IL': '60601', 'IN': '46204', 'IA': '50309', 'KS': '66603', 'KY': '40202', 'LA': '70112', 'ME': '04101', 'MD': '21201', 'MA': '02108', 'MI': '48226', 'MN': '55401', 'MS': '39201', 'MO': '63101', 'MT': '59601', 'NE': '68102', 'NV': '89101', 'NH': '03101', 'NJ': '07102', 'NM': '87501', 'NY': '10001', 'NC': '27601', 'ND': '58501', 'OH': '43215', 'OK': '73102', 'OR': '97201', 'PA': '18210', 'RI': '02903', 'SC': '29201', 'SD': '57501', 'TN': '37203', 'TX': '78701', 'UT': '84101', 'VT': '05401', 'VA': '23219', 'WA': '98101', 'WV': '25301', 'WI': '53703', 'WY': '82001'}, RAROS = {'06390': 'NY', '83414': 'WY', '73301': 'TX', '88510': 'TX', '20101': 'VA', '56901': 'DC', '00501': 'NY', '05501': 'MA', '39901': 'GA'}, NADIE = ['00000', '00901', '00802', '96910', '96799', '09012', '34001', '96201', '1821', 'ABCDE', ''];
    const est = async (z) => (await v1(`select estado_de_zip3($1) as a, estado_de_zip($1) as b`, [z])), mal = [];
    for (const [e, z] of [...Object.entries(Z), ...Object.entries(RAROS).map(([z, e]) => [e, z])]) { const x = await est(z); if (x.a !== e || x.b !== e) mal.push(`${z} → ${x.a}/${x.b}, no ${e}`); }
    for (const z of NADIE) { const x = await est(z); if (x.a !== null || x.b !== null) mal.push(`${z} → ${x.a}/${x.b}`); }
    ok(Object.keys(Z).length === 51 && !mal.length, `un código real de cada estado y de DC, los que rompen el rango y los que no son de ninguno (territorios, militares, 00000)${mal.length ? ': ' + mal.join(' · ') : ''}`);
    const casaEn = (zip, state) => q(`update user_addresses set zip = $2, state = $3 where id = $1`, [dir, zip, state]), aviso = async () => { const o = await OP.oficiosPublico(NEG, yo), s = o.servicios.find((x) => x.id === it); return TS.faltaZip(o.pol, s, s.cents, o.casas[0].topes); };
    await C.query('savepoint zip'); await q(`update items set price_cents = 100001 where id = $1`, [it]);
    await casaEn('18210', null); v = await ve(NEG, it); r = await reserva(NEG, it, PM); g = r.ok ? await guardado(r) : null; ok(v === 33333 && g?.dep === 33333 && !(await aviso()), `un vecino real fuera de las ciudades de la app (18210): su depósito de siempre (${JSON.stringify({ v, ...g, msg: r.msg?.es })})`);
    await casaEn('00000', null); const pagos = async () => (await v1(`select count(*)::int as n from payments`)).n, p0 = await pagos();
    for (const pm of [PM, null]) { r = await reserva(NEG, it, pm); ok(!r.ok && !r.tarjeta && r.msg.es === 'Revisa el código postal de tu dirección.' && r.msg.en === 'Check the ZIP code of your address.' && (await pagos()) === p0, `un código de ningún estado, ${pm ? 'con' : 'sin'} tarjeta: se rechaza antes de retener (${r.msg?.es ?? r.numero})`); }
    ok(await aviso(), 'y la pantalla lo sabe al elegir esa casa');
    await casaEn('00000', 'PA'); v = await ve(NEG, it); r = await reserva(NEG, it, PM); g = r.ok ? await guardado(r) : null; ok(v === 33333 && g?.dep === 33333, 'con su punto en el mapa, el estado del punto manda sobre el código escrito');
    await casaEn('00000', null); await q(`update booking_policies set deposit_cents = 0 where business_id = $1`, [NEG]); r = await reserva(NEG, it, null); g = r.ok ? await guardado(r) : null; ok(g?.dep === 0 && !(await aviso()), `si el negocio no pide depósito, no hace falta el estado: se reserva (${r.msg?.es ?? 'ok'})`);
    await C.query('rollback to savepoint zip');

    console.log('\n5 · Lo que no cambia');
    await C.query('savepoint auto'); await q(`update cities set state = 'NJ' where id = (select city_id from businesses where id = $1)`, [TALLER]);
    v = await ve(TALLER, ta); r = await reserva(TALLER, ta, PM); g = r.ok ? await guardado(r) : null; ok(v === 50000 && g?.dep === 50000, `Auto no tiene regla en ningún estado: su depósito sigue igual (${JSON.stringify({ v, ...g, msg: r.msg?.es })})`); await C.query('rollback to savepoint auto');
    const pv = await v1(`select has_table_privilege('tolatino_app', 'deposit_rules', 'select') as l, has_table_privilege('tolatino_app', 'deposit_rules', 'insert') or has_table_privilege('tolatino_app', 'deposit_rules', 'update') or has_table_privilege('tolatino_app', 'deposit_rules', 'delete') as e`);
    ok(pv.l && !pv.e, 'la app lee la regla y no la puede escribir');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log('\nOK deposito-estado');
})().catch((e) => { console.error('✗', e.message, e.stack?.split('\n').slice(1, 6).join('\n')); process.exit(1); });
