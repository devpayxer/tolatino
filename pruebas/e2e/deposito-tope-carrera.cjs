// 23 dic (Hogar) · El tope del estado con varias conexiones a la vez, con las funciones REALES (deposito-tope.ts, cobros.ts) y filas de verdad en la base:
//   1. Seis a la vez devuelven el mismo exceso: sale una vez. 2. La cita se cancela mientras se devuelve: o la devolución queda anotada antes, o no sale ninguna; nunca después de cancelar.
// Precondiciones propias (corre dos veces seguidas): su negocio, su cliente y sus citas. Uso: node pruebas/e2e/deposito-tope-carrera.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
let hechas = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); hechas++; console.log('  ✓', m); };

(async () => {
  const D = cargarApp('apps/web/lib/db.ts', {}), db = D.db(), v1 = async (t, p) => (await db.query(t, p)).rows[0], run = crypto.randomBytes(4).toString('hex');
  const T = cargarApp('apps/web/lib/deposito-tope.ts', { 'apps/web/lib/db.ts': D, 'next/cache': { revalidatePath() {} } });
  const tel = await require('../lib/telefono-libre.cjs').telNuevo(v1);
  const u = (await v1(`insert into users (phone, first_name, last_name) values ($1, 'Prueba', 'Tope') returning id::text`, [tel])).id, b = `dtc-${run}`;
  await db.query(`insert into businesses (id, city_id, category_id, name) values ($1, 'hzl', 'NEG-HOGAR', 'Prueba tope')`, [b]);
  await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
  let k = 0;
  const cita = async () => {
    const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', 'work', now(), 60, '{"rubro":"hogar","svc":{"es":"Techo","en":"Roof"},"estados":{"neg":"PA"}}', 120000, 120000, 60000, 'app', now(), now(), gen_random_uuid(), true) returning id::text`, [`C-97${++k}${Date.now() % 1000000}`, b, u])).id;
    const pi = `pi_sim_dtc_${run}_${k}`;
    await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, 60000, 0, $2, 'succeeded', 60000, 'pm_sim_visa_4242')`, [pi, `acct_sim_${b}`]);
    await D.tx(async (c) => { await cargarApp('apps/web/lib/acceso-db.ts', { 'apps/web/lib/db.ts': D }).ponerAcceso(c, { sistema: 'prueba' });
      await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, 60000, 60000, 0, 'captured', 'visa', '4242', now(), now(), true)`, [op, u, b, pi]);
      await T.anotarTope(c, op, await T.topeAlAprobar(c, op, 120000)); });
    return op;
  };
  const R = async (op) => D.tx(async (c) => { await cargarApp('apps/web/lib/acceso-db.ts', { 'apps/web/lib/db.ts': D }).ponerAcceso(c, { sistema: 'prueba' });
    return (await c.query(`select r.amount_cents as n, r.status as st, r.created_at <= coalesce(o.cancelled_at, 'infinity') as antes from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where p.operation_id = $1::bigint`, [op])).rows; });

  let malas = 0;
  for (let i = 0; i < 5; i++) { const op = await cita(); await Promise.all(Array.from({ length: 6 }, () => T.devolverExceso(op))); const L = await R(op); if (L.length !== 1 || L[0].n !== 20000 || L[0].st !== 'done') { malas++; console.log('   ', JSON.stringify(L)); } }
  ok(malas === 0, 'seis a la vez, cinco citas: una devolución de $200 en cada una');
  let con = 0, sin = 0;
  for (let i = 0; i < 12; i++) {
    const op = await cita(), cancelar = async () => { await new Promise((r) => setTimeout(r, i)); await D.tx(async (c) => { await c.query(`select 1 from operations where id = $1::bigint for update`, [op]); await c.query(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = clock_timestamp() where id = $1::bigint`, [op]); }); };
    await Promise.all([T.devolverExceso(op), cancelar()]); await T.devolverExceso(op);
    const L = await R(op); if (L.length > 1 || L.some((x) => !x.antes)) { malas++; console.log('   ', JSON.stringify(L)); } if (L.length) con++; else sin++;
  }
  ok(malas === 0, `cancelada a la vez, doce citas: ninguna devolución del tope después de cancelar (${con} salieron antes, ${sin} no salieron)`);
  console.log(`DEPOSITO-TOPE-CARRERA OK (${hechas})`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
