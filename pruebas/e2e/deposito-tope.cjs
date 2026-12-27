// 23 dic (Hogar) · El tope del estado al aprobar un presupuesto, con las funciones REALES (apps/web/lib/deposito-tope.ts y cobros.ts) y la base, en una transacción que se deshace.
//   1. Aprobar por más de $1,000: cuánto se retiene, y el depósito que sobra se anota y vuelve una vez. 2. Los estados guardados en la cita mandan sobre la dirección de ahora; un estado sin
//   regla no devuelve nada. 3. En camino, en disputa abierta, perdida y cerrada. 4. La que se cortó la termina el barrido. 5. Una cita de antes no se toca. 6. Auto no cambia.
// Uso: node pruebas/e2e/deposito-tope.cjs (con la base de pruebas/servir/base.sh; aplica 0835 dentro de la transacción)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let hechas = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); hechas++; console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  const conSp = async (f) => { const s = `dt_${++n}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p)), v1 = async (t, p) => (await q(t, p)).rows[0];
  const enFila = { query: (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; } };
  const DB = { db: () => enFila, dbAnalisis: () => enFila, tx: (f) => f(enFila), txAuditada: (g, f) => f(enFila) };
  const alertas = [];
  try {
    await C.query('begin');
    await C.query(fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0835_tope_antes_de_terminar.sql'), 'utf8').replace(/^(begin|commit);$/gm, ''));
    const T = cargarApp('apps/web/lib/deposito-tope.ts', { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': require('../lib/acceso-doble.cjs')(DB), 'next/cache': { revalidatePath() {} },
      'apps/web/lib/dinero-alertas.ts': { alertar: async (...a) => { alertas.push(a); }, alertarOtroMontoPago: async () => undefined } });
    const biz = await v1(`select b.id, b.city_id, m.id::text as member from businesses b join business_members m on m.business_id = b.id and m.kind = 'owner' and m.status = 'active' where b.id = 'plomeria-rodriguez' limit 1`);
    const cli = (await v1(`select u.id::text from users u where u.status = 'active' and u.purged_at is null and not exists (select 1 from business_members m where m.user_id = u.id) and not exists (select 1 from payments p where p.user_id = u.id) order by u.created_at, u.id limit 1`)).id;
    ok(!!biz && !!cli, 'un negocio de Hogar y un cliente');
    ok((await v1(`select over_cents as o, max_num as a, max_den as b, holds_count as h from deposit_rules where scope = 'PA' and category_id = 'NEG-HOGAR'`)).h === true, 'la regla de PA cuenta lo retenido, de fábrica');
    let k = 0;
    const cita = async ({ dep = 0, rubro = 'hogar', estados = { neg: 'PA', casa: 'PA' }, ret = 0, st = 'confirmed' } = {}) => {
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
        values ($1, 'appointment', $2, $3, $4, $5::uuid, $6, 'work', now(), 60, $7::jsonb, 0, 0, $8::int, 'app', now(), now(), gen_random_uuid(), true) returning id::text`,
      [`C-98${++k}${Date.now() % 100000}`, biz.city_id, biz.id, cli, biz.member, st, JSON.stringify({ rubro, svc: { es: 'Techo', en: 'Roof' }, casa: { id: '00000000-0000-4000-8000-000000000000' }, ...(estados ? { estados } : {}) }), dep])).id;
      if (dep) await pago(op, 'deposit', dep, 'captured'); if (ret) await pago(op, 'estimate', ret, 'held');
      return op;
    };
    const pago = async (op, kind, cents, st) => {
      const pi = `pi_sim_dt_${op}_${kind}`;
      await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, $2::int, 0, $3, $4, $5::int, 'pm_sim_visa_4242')`, [pi, cents, `acct_sim_${biz.id}`, st === 'held' ? 'requires_capture' : 'succeeded', st === 'held' ? 0 : cents]);
      return (await v1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values ($1::bigint, $2, $3, $4, $5, 'card', $6, $7::int, $7::int, 0, $8, 'visa', '4242', now(), case when $8 = 'captured' then now() end, true) returning id::text`, [op, cli, biz.id, biz.city_id, kind, pi, cents, st])).id;
    };
    const vuelto = async (op) => (await v1(`select coalesce(sum(r.amount_cents), 0)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'done'`, [op])).n;
    const max = async (op) => (await v1(`select deposit_max_cents as n from operations where id = $1::bigint`, [op])).n;
    const aprobar = async (op, total) => { const t = await T.topeAlAprobar(enFila, op, total); await T.anotarTope(enFila, op, t); return t; };
    const depId = async (op) => (await v1(`select id::text from payments where operation_id = $1::bigint and kind = 'deposit'`, [op])).id;

    // 1
    let op = await cita({ dep: 50000 }), t = await aprobar(op, 300000);
    ok(t.retener === 50000 && t.sobra === 0 && t.alTerminar === 200000 && (await max(op)) === 100000, '$3,000 con $500 de depósito: se retienen $500, $2,000 al terminar y nada que devolver');
    op = await cita({ dep: 60000 }); t = await aprobar(op, 120000);
    ok(t.retener === 0 && t.sobra === 20000 && (await max(op)) === 40000, '$1,200 con $600: se permiten $400 y sobran $200');
    await T.devolverExceso(op); ok((await vuelto(op)) === 20000, 'vuelven $200 a la tarjeta');
    await T.devolverExceso(op); await T.barrerTopes(); ok((await vuelto(op)) === 20000, 'otra vez y el barrido: siguen siendo $200');
    t = await aprobar(op, 180000); await T.devolverExceso(op); ok(t.retener === 20000 && t.sobra === 0 && (await vuelto(op)) === 20000, '«Algo más» hasta $1,800: quedan $400 de depósito, se retienen $200 y no vuelve nada más');
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); await aprobar(op, 150000); await T.barrerTopes(); await T.barrerTopes();
    ok((await vuelto(op)) === 10000, 'dos aprobaciones seguidas antes de devolver: manda la última ($1,500 permite $500) y vuelven $100, no $300');
    op = await cita({ ret: 90000 }); t = await aprobar(op, 110000);
    ok(t.soltar && t.retener === 36666, 'cruza $1,000 con $900 retenidos: se suelta y se retienen $366.66');
    op = await cita({ ret: 90000 }); const vieja = (await v1(`select id::text from payments where operation_id = $1::bigint and kind = 'estimate'`, [op])).id, nueva = await pago(op, 'extra', 36666, 'held');
    await q(`insert into hold_renewals (payment_id, kind, operation_id, business_id, city_id, amount_cents, idem_key, old_held_at) values ($1::bigint, 'estimado', $2::bigint, $3, $4, 36666, $5, now())`, [vieja, op, biz.id, biz.city_id, `dt-cambio-${op}`]);
    await q(`update hold_renewals set status = 'done', sent_at = now(), stripe_pi = 'pi_sim_dt_nueva', new_payment_id = $2::bigint where payment_id = $1::bigint`, [vieja, nueva]);
    t = await T.topeAlAprobar(enFila, op, 110000);
    ok(!t.soltar && t.retener === 0, 'la vieja con su cambio hecho ya no cuenta, aunque Stripe no la haya soltado');
    op = await cita({}); await pago(op, 'deposit', 60000, 'held'); t = await T.topeAlAprobar(enFila, op, 120000);
    ok(t.retener === 0 && t.sobra === 20000, 'un depósito retenido sin cobrar también cuenta');
    await T.anotarTope(enFila, op, t); await aprobar(op, 150000); await T.barrerTopes(); ok((await vuelto(op)) === 0, 'y mientras no se cobre no hay nada que devolver');
    await q(`update sim_intents set status = 'succeeded', captured_cents = 60000 where id = $1`, [`pi_sim_dt_${op}_deposit`]); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint and kind = 'deposit'`, [op]);
    await T.barrerTopes(); await T.barrerTopes(); ok((await vuelto(op)) === 10000, 'al cobrarse vuelven $100: se quedan los $500 permitidos');

    // 2
    op = await cita({ dep: 30000, estados: { neg: 'PA', casa: 'NJ' } }); t = await aprobar(op, 300000);
    ok(t.sobra === 0 && t.retener === 0 && !t.soltar && (await max(op)) === 300000, 'la casa en un estado sin regla: nada nuevo, y el depósito se queda');
    op = await cita({ dep: 60000 }); await q(`update deposit_rules set status = 'off' where scope = 'PA'`); t = await aprobar(op, 120000);
    await T.barrerTopes(); ok(t.sobra === 0 && t.retener === 0 && (await vuelto(op)) === 0, 'la regla se apagó a media cita: lo mismo'); await q(`update deposit_rules set status = 'on' where scope = 'PA'`);
    await q(`update deposit_rules set holds_count = false where scope = 'PA'`); op = await cita({ dep: 60000 }); t = await aprobar(op, 120000);
    ok(t.sobra === 20000 && t.retener === 80000, 'interruptor del estado: la retención no cuenta, el depósito sí'); await q(`update deposit_rules set holds_count = true where scope = 'PA'`);

    // 3
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); let d = await depId(op);
    const r1 = (await v1(`insert into refunds (payment_id, amount_cents, reason, initiated_by, idem_key, status) values ($1::bigint, 5000, 'otra', 'admin', $2, 'pending') returning id::text`, [d, `dt-otra-${op}`])).id;
    await T.devolverExceso(op); ok((await vuelto(op)) === 0, 'con otra devolución en camino, espera');
    await q(`update refunds set status = 'done' where id = $1::bigint`, [r1]); await q(`update payments set refunded_cents = 5000, status = 'partially_refunded' where id = $1::bigint`, [d]);
    await T.barrerTopes(); ok((await vuelto(op)) === 20000, 'cuando termina, esos $50 cuentan: el barrido devuelve $150 y quedan los $400 permitidos');
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); d = await depId(op);
    const dis = (await v1(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, $5, 60000, 'needs_response', true) returning id::text`,
      [`dp_sim_dt_${op}`, d, op, biz.id, biz.city_id])).id;
    await T.devolverExceso(op); await T.barrerTopes(); ok((await vuelto(op)) === 0, 'con una disputa abierta, espera');
    await q(`update disputes set status = 'lost' where id = $1::bigint`, [dis]); await T.barrerTopes(); ok((await vuelto(op)) === 0, 'perdida: el banco ya devolvió los $600, no sale otra vez');
    const disputa = async (monto, st) => { const x = await cita({ dep: 60000 }); await aprobar(x, 120000);
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) values ($1, $2::bigint, $3::bigint, $4, $5, $6::int, $7, true)`, [`dp_sim_dt_${x}`, await depId(x), x, biz.id, biz.city_id, monto, st]);
      await T.barrerTopes(); await T.barrerTopes(); return vuelto(x); };
    ok((await disputa(20000, 'lost')) === 0, 'perdió $200 en una disputa: ya quedan los $400, no vuelve nada'); ok((await disputa(5000, 'lost')) === 15000, 'perdió $50: vuelven $150'); ok((await disputa(60000, 'won')) === 20000, 'la ganó: vuelven los $200');
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); await q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, idem_key, status, manual_at, manual_note) values ($1::bigint, 5000, 'otra', 'admin', $2, 'pending', now(), 'en efectivo')`, [await depId(op), `dt-mano-${op}`]);
    await T.barrerTopes(); ok((await vuelto(op)) === 15000, 'una resuelta a mano no la bloquea y cuenta: vuelven $150');
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); await q(`update operations set status = 'cancelled' where id = $1::bigint`, [op]);
    await T.devolverExceso(op); await T.barrerTopes(); ok((await vuelto(op)) === 0, 'cancelada antes de salir: manda la regla de la cancelación');

    // 4
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); await T.barrerTopes(); ok((await vuelto(op)) === 20000, 'se cortó entre aprobar y devolver: la termina el barrido');
    op = await cita({ dep: 60000 }); await aprobar(op, 120000); d = await depId(op);
    await q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, idem_key, status) values ($1::bigint, 20000, 'tope', 'policy', $2, 'failed')`, [d, `dtp-${op}-0-p${d}~fallida-1`]);
    await T.barrerTopes(); ok((await vuelto(op)) === 0, 'la que Stripe rechazó no se repite sola: la tiene el equipo de dinero');
    t = await aprobar(op, 120000); await T.barrerTopes(); ok(t.sobra === 0 && (await vuelto(op)) === 0, 'ni al aprobar otra vez');
    // El equipo la repite con una devolución nueva (la fallida queda como estaba): se resta una sola vez.
    await q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, idem_key, status) values ($1::bigint, 20000, 'el equipo la repite', 'admin', $2, 'done')`, [d, `dt-equipo-${op}`]);
    await q(`update payments set refunded_cents = 20000, status = 'partially_refunded' where id = $1::bigint`, [d]);
    t = await aprobar(op, 180000); await T.barrerTopes(); ok(t.retener === 20000 && t.sobra === 0 && (await vuelto(op)) === 20000, 'repetida por el equipo: el negocio tiene $400 y, con el tope en $600, se retienen $200 y no $400');

    // 5
    op = await cita({ dep: 60000, ret: 240000 });
    const e = (await v1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, $2, 1, 'answered', 8000, 0, 0, 0, 0, now() - interval '1 day') returning id::text`, [op, biz.city_id])).id;
    await q(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, decision, decided_at) values ($1::bigint, $2::bigint, 'soon', '{"es":"Techo","en":"Roof"}', '{"es":"Gotea","en":"It leaks"}', 300000, 0, 'ok', now() - interval '1 day')`, [e, op]);
    t = await aprobar(op, 330000); ok(t.viejo && !t.soltar && t.sobra === 0 && t.retener === 0 && (await max(op)) === null, 'aprobada antes de esta regla: no se suelta, no se devuelve y no se retiene más');

    // 6
    op = await cita({ dep: 60000, rubro: 'auto', estados: null }); t = await aprobar(op, 120000);
    ok(t.sobra === 0 && t.retener === 60000 && (await max(op)) === null, 'Auto: se retiene lo que falta, como siempre');
    ok(alertas.length === 0, 'ninguna alerta de dinero de más' + (alertas.length ? ': ' + JSON.stringify(alertas) : ''));
    console.log(`DEPOSITO-TOPE OK (${hechas})`);
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
