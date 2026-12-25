// 23 dic (Transporte TR-2, regla 7 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · Con Free se reservan viajes en la app hasta el tope del mes, con el servidor real:
//   1. Free reserva, y cuenta; con Pro no cuenta.   2. Con el tope lleno: ni la ficha, ni la pantalla, ni el envío directo; lo dice.   3. Lo ya pedido se confirma igual.
//   4. Citas apagado o en pausa.   5. Dos a la vez se cuentan una tras otra.   Todo en transacciones que se deshacen.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-gratis.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const { randomUUID } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require('../../apps/web/node_modules/pg');
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const TX = 'taxi-latino-hzl';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }), D = new Client({ connectionString: ENT.DBURL }); await C.connect(); await D.connect();
  let n = 0, cola = Promise.resolve();
  const q = (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; }, v1 = async (t, p) => (await q(t, p)).rows[0];
  const conSp = async (f) => { const s = `tp_${++n}`; await q(`savepoint ${s}`); try { const r = await f(); await q(`release savepoint ${s}`); return r; } catch (e) { await q(`rollback to savepoint ${s}`); throw e; } };
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `tc_${++n}`; P.push(s); return q(`savepoint ${s}`); } if (k === 'commit') return q(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? q(`rollback to savepoint ${P.pop()}`) : { rows: [] };
    return q(t, p); } }; };
  const DB = { db: () => ({ query: q, connect: async () => conexion() }), tx: (f) => conSp(() => f(C)) };
  const st = { 'apps/web/lib/db.ts': DB, 'next/cache': { revalidatePath() {} }, 'apps/web/lib/avisos.ts': { avisar: async () => true, avisarNegocio: async () => true, avisarMuchos: async () => undefined, avisoParte: async () => undefined } };
  const YA = new Map(), L = (f) => { if (!YA.has(f)) YA.set(f, cargarApp(`apps/web/lib/${f}.ts`, st)); return YA.get(f); };
  try {
    await q('begin');
    const VJ = L('viajes'), TP = L('trans-publico'), VG = L('viajes-gratis'), gente = (await q(`select id::text from users where status = 'active' order by created_at, users.id limit 6`)).rows.map((x) => x.id), yo = gente[0];
    const plan = (p) => q(`update business_stats_cache set plan = $2 where business_id = $1`, [TX, p]);
    await q(`update businesses set modules_on = '{svc,citas}', modules_off = '{}'::jsonb where id = $1`, [TX]);
    const casa = {}; for (const u of gente) casa[u] = (await v1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '12 Prueba St', '18201', 'hzl') returning id::text`, [u])).id;
    const svc = (await v1(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell) select $1, 'svc', (select id from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by id limit 1), '{"es":"Viaje local","en":"Local trip"}', 2500, 'priv', '{"st":"PA","pax":4}', true returning id::text`, [TX])).id;
    const D3 = (await v1(`select ((now() at time zone 'America/New_York')::date + 3)::text as d`)).d, cap = (await v1(`select cfg_int('free_ops_cap') as c`)).c;
    const pide = (u) => VJ.reservarViaje(u, TX, { visto: { total: 9999999 }, svc, day: D3, m: 600, adults: 1, pickup: casa[u], pm: 'pm_sim_visa_4242', clave: randomUUID() }, 'pruebas');
    const mesDe = async (num) => (await v1(`select free_quota_month as m from operations where number = $1`, [num])).m, mes = (await v1(`select to_char(now() at time zone 'America/New_York', 'YYYY-MM') as m`)).m;

    await plan('pro'); const p = await pide(yo); ok(p.ok && (await mesDe(p.numero)) === null, '1 · con Pro se reserva y no cuenta', p);
    await plan('free'); const f = await pide(gente[1]); ok(f.ok && (await mesDe(f.numero)) === mes, '1 · con Free también se reserva, y cuenta para su mes', f);
    ok((await TP.transPublico(TX)).booking && (await VJ.bookingViaje(TX, svc, yo)).booking, '1 · la ficha y la pantalla de reservar lo ofrecen');

    const usados = (await v1(`select count(*)::int as n from operations where business_id = $1 and kind <> 'table' and free_quota_month = $2`, [TX, mes])).n;
    for (let i = usados; i < cap; i++) await q(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, subtotal_cents, total_cents, pay_mode, respond_by, free_quota_month, client_key, is_test)
      values ($1, 'trip', 'hzl', $2, $3, 'cancelled', now() + interval '2 days', 60, '{"k":"priv","pickup":null}', 1, 0, 0, 'local', now() + interval '1 day', $4, $5, true)`, [`V-G${process.pid}${i}`, TX, gente[2], mes, randomUUID()]);
    const t = await pide(gente[3]); ok(!t.ok && /no recibe más reservas en línea este mes/.test(t.msg.es) && /no more online bookings this month/.test(t.msg.en), '2 · con el tope lleno, el envío directo tampoco pasa y lo dice', t);
    const fi = await TP.transPublico(TX); ok(!fi.booking && fi.tope && !(await VJ.bookingViaje(TX, svc, yo)).booking, '2 · la ficha dice que llame y la pantalla de reservar no abre');
    const cf = await VJ.responderViaje(TX, f.numero, 'confirmar', yo).catch((e) => ({ ok: false, e: String(e) }));
    ok(cf.ok && (await v1(`select status from operations where number = $1`, [f.numero])).status === 'confirmed', '3 · un viaje ya pedido se confirma con el tope lleno', cf);
    await plan('pro'); ok((await pide(gente[3])).ok, '2 · al pasar a Pro vuelve a recibir en el momento');

    // 6 · El mismo envío otra vez da el mismo viaje; y mientras el primero no termina, el segundo espera (no llega a la tarjeta).
    const clave = randomUUID(), igual = () => VJ.reservarViaje(gente[5], TX, { visto: { total: 9999999 }, svc, day: D3, m: 660, adults: 1, pickup: casa[gente[5]], pm: 'pm_sim_visa_4242', clave }, 'pruebas');
    await D.query('begin'); await D.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [gente[5], clave]); await q(`set local statement_timeout = '600ms'`);
    ok(await igual().then(() => false, (e) => /statement timeout/.test(e.message)), '6 · el segundo envío espera al primero'); await D.query('rollback'); await q(`set local statement_timeout = 0`);
    const d1 = await igual(), d2 = await igual(); ok(d1.ok && d2.ok && d1.numero === d2.numero, '6 · y recibe el mismo viaje', [d1, d2]);

    await plan('free'); await q(`update operations set free_quota_month = null where business_id = $1`, [TX]);
    await q(`update businesses set modules_on = '{svc}' where id = $1`, [TX]); const a = await pide(gente[4]); ok(!a.ok && /llama al negocio/.test(a.msg.es) && !(await TP.transPublico(TX)).booking, '4 · con Citas apagado no se reserva', a);
    await q(`update businesses set modules_on = '{svc,citas}', modules_off = '{"citas":{"reason":"prueba"}}' where id = $1`, [TX]); ok(!(await pide(gente[4])).ok, '4 · en pausa, tampoco');
    await q('rollback');

    // 5 · Dos conexiones de verdad sobre un negocio Free: la segunda espera a que la primera termine. No escribe nada.
    const G = (await v1(`select b.id from businesses b left join business_stats_cache s on s.business_id = b.id where b.category_id = 'NEG-TRANS' and b.status = 'active' and coalesce(s.plan, 'free') <> 'pro' order by b.id limit 1`)).id;
    const P2 = (await v1(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id where b.category_id = 'NEG-TRANS' and b.status = 'active' and s.plan = 'pro' order by b.id limit 1`)).id;
    await C.query('begin'); await D.query('begin'); await VG.apartarCupoGratis(C, G); let paso = false;
    const seg = VG.apartarCupoGratis(D, G).then(() => { paso = true; }); await new Promise((r) => setTimeout(r, 700)); ok(!paso, '5 · con Free, la segunda espera'); await C.query('rollback'); await seg; ok(paso, '5 · y sigue al terminar la primera'); await D.query('rollback');
    await C.query('begin'); await D.query('begin'); await VG.apartarCupoGratis(C, P2); await D.query(`set local statement_timeout = '3s'`); await VG.apartarCupoGratis(D, P2); ok(true, '5 · con Pro nadie espera'); await C.query('rollback'); await D.query('rollback');
    console.log('VIAJES-GRATIS en verde');
  } finally { await C.query('rollback').catch(() => undefined); await D.query('rollback').catch(() => undefined); await C.end(); await D.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
