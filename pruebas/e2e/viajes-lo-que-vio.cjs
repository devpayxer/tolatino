// 23 dic · Seguridad · S-46 y S-48 · En un viaje se cobra lo que la persona vio, y lo que el equipo ocultó no se confirma ni se cobra. Con el servidor real y el simulador de cobros:
//   1. Subió el precio, la maleta, o la pantalla no mandó lo que enseñó: no se guarda ni se retiene nada, y se dice.   2. Bajó: entra con el menor y se dice.
//   3. El banco verificó un monto y después cambió: no se reusa.   4. Oculto: ni confirmar, ni otra hora, ni aceptar.   Todo en una transacción que se deshace.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-lo-que-vio.cjs (solo la base; no hace falta el servidor)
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
  // Lo que se escribe por otra conexión (la pasarela anota la verificación del banco) queda aunque la reserva se deshaga: aquí se repite después del «rollback».
  let otra = []; const suelta = (t, p) => { if (/^\s*(insert|update)/i.test(t)) otra.push([t, p]); return q(t, p); };
  const deshacer = async (s) => { const L = otra; otra = []; await q(`rollback to savepoint ${s}`); for (const [t, p] of L) { // el intento de tarjeta repetido estrena id: lo que se le anotó después va al suyo
    const suyo = /^\s*update card_attempts\b[\s\S]*where id = \$1::bigint/i.test(t) ? (await q('select max(id)::text as id from card_attempts')).rows[0].id : null; await q(t, suyo ? [suyo, ...p.slice(1)] : p); } return { rows: [] }; };
  const conexion = () => { const P = []; return { release() {}, query: async (t, p) => { const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const s = `tc_${++n}`; P.push(s); otra = []; return q(`savepoint ${s}`); } if (k === 'commit') return q(`release savepoint ${P.pop()}`); if (k === 'rollback') return P.length ? deshacer(P.pop()) : { rows: [] };
    return q(t, p); } }; };
  const DB = { db: () => ({ query: suelta, connect: async () => conexion() }), tx: (f) => conSp(() => f(C)) };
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
    const mesDe = async (num) => (await v1(`select free_quota_month as m from operations where number = $1`, [num])).m, mes = (await v1(`select to_char(now() at time zone 'America/New_York', 'YYYY-MM') as m`)).m;

    await plan('pro');
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, simulated) values ($1, $2, 'enabled', true, true, '[]'::jsonb, true)
             on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true`, [TX, `acct_sim_${TX}`]);
    const pide = (u, visto, x = {}) => VJ.reservarViaje(u, TX, { svc, day: D3, m: 600, adults: 1, pickup: casa[u], pm: 'pm_sim_visa_4242', clave: randomUUID(), visto, ...x }, 'pruebas');
    const cuesta = (c) => q(`update items set price_cents = $2 where id = $1`, [svc, c]), n0 = async (u) => (await v1(`select count(*)::int as n from operations where user_id = $1 and business_id = $2`, [u, TX])).n;

    const a0 = await n0(yo); await cuesta(4000); const s1 = await pide(yo, { total: 2500 });
    ok(!s1.ok && s1.precio && /\$40\.00/.test(s1.msg.es) && /\$40\.00/.test(s1.msg.en) && (await n0(yo)) === a0, '1 · subió el precio con la pantalla abierta: no se guarda ni se retiene nada, y dice el de ahora', s1);
    const s2 = await pide(yo, undefined); ok(!s2.ok && s2.precio && (await n0(yo)) === a0, '1 · si la pantalla no mandó lo que enseñó, tampoco', s2);
    const s3 = await pide(yo, { total: 4000 }); ok(s3.ok && !s3.bajo, '1 · con lo mismo que vio, entra', s3);
    await cuesta(3000); const s4 = await pide(gente[1], { total: 4000 }); ok(s4.ok && s4.bajo && (await v1(`select total_cents as t from operations where number = $1`, [s4.numero])).t === 3000, '2 · si bajó, entra con el menor y se dice', s4);

    await cuesta(5000); const clave = randomUUID(), toca = (m) => pide(gente[2], { total: m }, { clave, pm: 'pm_sim_visa_3184' });
    const b1 = await toca(5000); ok(!b1.ok && !!b1.verificar, '3 · la tarjeta pide verificar $50 con el banco', b1);
    // Todo pasa en una sola transacción, así que las dos verificaciones nacerían a la misma hora: la primera se pone un minuto antes, como sería de verdad.
    await q(`set local session_replication_role = replica`); await q(`update payment_actions set created_at = created_at - interval '1 minute' where pi = $1`, [b1.verificar.pi]); await q(`set local session_replication_role = origin`);
    await q(`update sim_intents set status = 'requires_capture' where id = $1`, [b1.verificar.pi]); await cuesta(9000);
    const b2 = await toca(5000); ok(!b2.ok && b2.precio && /\$90\.00/.test(b2.msg.es), '3 · al volver subió a $90: se dice y no se reserva', b2);
    const b3 = await toca(9000); ok(!b3.ok && b3.verificar && b3.verificar.pi !== b1.verificar.pi, '3 · el banco verifica los $90: no se reusa lo de $50', b3);
    await q(`update sim_intents set status = 'requires_capture' where id = $1`, [b3.verificar.pi]); const b4 = await toca(9000), pg = b4.ok && await v1(`select p.amount_cents as a, s.amount_cents as real from payments p join operations o on o.id = p.operation_id join sim_intents s on s.id = p.stripe_payment_intent where o.number = $1`, [b4.numero]);
    ok(pg && pg.a === 9000 && pg.real === 9000, '3 · lo anotado es lo que de verdad quedó retenido', { b4, pg });

    ok((await v1(`select status as s from sim_intents where id = $1`, [b1.verificar.pi])).s === 'canceled', '3 · y la retención de $50 se soltó');

    const est = async (n) => (await v1(`select o.status as s, p.status as p from operations o left join payments p on p.operation_id = o.id where o.number = $1`, [n])); await q(`update items set status = 'hidden' where id = $1`, [svc]);
    const c1 = await VJ.responderViaje(TX, s3.numero, 'confirmar', yo), e1 = await est(s3.numero); ok(!c1.ok && e1.s === 'pending' && e1.p === 'held', '4 · oculto: no se confirma ni se cobra', { c1, e1 });
    ok(!(await VJ.responderViaje(TX, s3.numero, 'otra', yo, { day: D3, m: 720 })).ok, '4 · ni se propone otra hora');
    await q(`update items set status = 'live' where id = $1`, [svc]); ok((await VJ.responderViaje(TX, s4.numero, 'otra', yo, { day: D3, m: 720 })).ok, '4 · visible, se propone otra hora');
    await q(`update items set status = 'hidden' where id = $1`, [svc]); const c2 = await VJ.viajeCliente(gente[1], s4.numero, 'aceptar'); ok(!c2.ok && (await est(s4.numero)).p === 'held', '4 · y si lo ocultan entonces, aceptarla no lo cobra', c2);
    ok((await VJ.responderViaje(TX, s3.numero, 'nopuedo', yo)).ok && (await est(s3.numero)).p !== 'held', '4 · «No hay cupo» sigue soltando el dinero');
    console.log('VIAJES-LO-QUE-VIO en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); await D.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
