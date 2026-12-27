// 23 dic · Cuándo ve el negocio la nota de la persona (VE_LA_NOTA y VE_LA_NOTA_FECHA, lib/lugar-pedido.ts): la regla real, leída por la base en cada momento de lo pedido. Todo en una
// transacción que se deshace. Lo que enseña cada motor lo prueba el suyo.   Uso: node pruebas/e2e/nota-para-negocio.cjs (solo la base)
const ENT = require('../lib/entorno.cjs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  try {
    await C.query('begin');
    const R = cargarApp('apps/web/lib/lugar-pedido.ts', {}), v1 = async (t, p) => (await C.query(t, p)).rows[0];
    const b = await v1(`select id, city_id from businesses where owner_user_id is not null order by businesses.created_at, businesses.id limit 1`), u = await v1(`select id::text from users order by users.created_at, users.id limit 1`);
    const o = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, scheduled_at, customer_note, client_key, is_test) values ('C-' || (900000000 + floor(random() * 9e7))::int, 'appointment', $1, $2, $3, 'pending', 'local', now() + interval '1 day', 'La nota', gen_random_uuid(), true) returning id::text`, [b.city_id, b.id, u.id])).id;
    const ve = async (s) => { if (s) await C.query(`update operations set ${s} where id = $1::bigint`, [o]); const r = await v1(`select ${R.VE_LA_NOTA('o')} as nota, ${R.VE_LA_NOTA_FECHA('o')} as fecha from operations o where o.id = $1::bigint`, [o]); return `${r.nota}|${r.fecha}`; };
    const SI = 'true|true', NO = 'false|false';
    ok(await ve() === SI, 'sin contestar: la ve, para decidir'); ok(await ve(`status = 'change_proposed'`) === SI, 'con otra hora propuesta: la ve');
    ok(await ve(`status = 'confirmed', confirmed_at = now()`) === SI, 'confirmada: la ve'); ok(await ve(`scheduled_at = now() - interval '47 hours'`) === SI, 'confirmada, su hora pasó hace 47 horas: la ve');
    ok(await ve(`scheduled_at = now() - interval '49 hours'`) === 'true|false', 'hace 49 horas y sin cerrar: el carro sigue en el taller y se ve; la mesa ya no'); ok(await ve(`scheduled_at = null`) === 'true|false', 'sin fecha: donde manda la fecha, no');
    ok(await ve(`scheduled_at = now() - interval '3 days', status = 'done', done_at = now() - interval '23 hours'`) === SI, 'terminada hace 23 horas: todavía'); ok(await ve(`done_at = now() - interval '25 hours'`) === NO, 'terminada hace 25 horas: ya no');
    ok(await ve(`done_at = null`) === NO, 'cerrada sin fecha: no'); ok(await ve(`done_at = now() - interval '29 days', local_paid = 'unpaid', local_paid_at = now()`) === SI, 'el negocio anotó que no le pagaron, a los 29 días: la ve');
    ok(await ve(`done_at = now() - interval '31 days'`) === NO, 'a los 31 días: ya no'); ok(await ve(`done_at = now() - interval '2 days', local_paid = 'cash'`) === NO, 'pagada en efectivo hace dos días: no');
    await C.query(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) values ('H-NN' || $1, $1::bigint, $2, $3, $4, 'igual')`, [o, b.id, b.city_id, u.id]); ok(await ve() === SI, 'con una ayuda abierta: vuelve');
    const ay = (s) => C.query(`update help_requests set ${s} where operation_id = $1::bigint`, [o]); await ay(`status = 'answered', reply = 'x', reply_at = now() - interval '2 hours'`); ok(await ve() === SI, 'contestada hoy: todavía');
    await ay(`reply_at = now() - interval '25 hours'`); ok(await ve() === NO, 'contestada ayer: ya no'); await ay(`status = 'escalated', escalated_at = now(), escalated_by = 'user'`); ok(await ve() === SI, 'la revisa el equipo: vuelve');
    await ay(`status = 'resolved', resolved_at = now(), resolution = 'x'`); ok(await ve() === NO, 'resuelta: se va');
    for (const s of ['cancelled', 'declined', 'expired']) ok(await ve(`status = '${s}', done_at = null, cancelled_by = 'user', cancelled_at = now()`) === NO, `${s}: no`);
    await C.query(`insert into disputes (stripe_dispute_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) values ('dp_nota_' || $1, $1::bigint, $2, $3, 1000, 'fraudulent', 'needs_response', true)`, [o, b.id, b.city_id]); ok(await ve() === SI, 'con una disputa del banco sin cerrar: la ve, para contestarla');
    await C.query(`update disputes set status = 'won', closed_at = now() where operation_id = $1::bigint`, [o]); ok(await ve() === NO, 'disputa cerrada: ya no');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`nota-para-negocio: ${n} comprobaciones`);
})().catch((e) => { console.error(e); process.exit(1); });
