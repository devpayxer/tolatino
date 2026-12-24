// 24 dic · Dos envíos de la misma devolución a la vez (quien cancela y el barrido; nocturna, prd2-motor): el que esperaba la fila trae un now() de antes del que ya se
// anotó. El último envío queda en el más nuevo y nadie recibe un error (0209 no lo deja ir hacia atrás). Guardián: manoTrasEnvioReciente.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/envio-a-la-vez.cjs
const fs = require('fs'), path = require('path'), ENT = require('../lib/entorno.cjs');
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0, mal = 0;
const ok = (x, m) => { n++; if (!x) mal++; console.log(x ? '  ✓' : '  ✗', m); };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const CO = cargarApp('apps/web/lib/cobros.ts'), { db } = cargarApp('apps/web/lib/db.ts');
  const U = sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', 'Rosa', now()) returning id`).split('\n')[0], BIZ = negocioSinDueno('barberia-el-primo', 'A la vez').id;
  let seq = 0;
  /* Una devolución que ya se mandó una vez y cuya respuesta no llegó: en camino. */
  const nace = async () => {
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${BIZ}', '${U}', 'cancelled', now() + interval '1 day', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}'::jsonb, 3000, 3000, 3000, 'app', 'captured', gen_random_uuid(), now(), now(), true) returning id`).split('\n')[0], pi = `pi_sim_vez_${op}_${++seq}`;
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 3000, 0, 'acct_sim_vez', 'succeeded', 3000, 'pm_sim_visa_4242')`);
    const pid = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
      values (${op}, '${U}', '${BIZ}', 'hzl', 'deposit', 'card', '${pi}', 3000, 3000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
    process.env.TOLATINO_SIM_DEVOLVER = 'caida'; await CO.devolverPago({ paymentId: pid, centavos: 3000, por: 'business', actorId: null, motivo: 'Prueba', idem: `vez-${op}` }); delete process.env.TOLATINO_SIM_DEVOLVER;
    const id = sql(`select id from refunds where idem_key = 'vez-${op}' and status = 'pending' and last_sent_at is not null`); if (!id) throw new Error('la devolución no quedó en camino');
    return { op, pi, id };
  };
  const ultimo = (id) => sql(`select last_sent_at from refunds where id = ${id}`);

  console.log('La carrera de verdad: quien cancela espera la fila que el barrido está anotando');
  { const x = await nace(), k = await db().connect(); let r, hora;
    try {
      await k.query('begin'); await k.query('select 1 from refunds where id = $1::bigint for update', [x.id]);
      const va = CO.ejecutarDevolucionPago(x.id).then((v) => ({ v }), (e) => ({ e: e.message }));
      let espera = 0; for (let i = 0; i < 100 && !espera; i++) { await pausa(50); espera = Number(sql(`select count(*) from pg_stat_activity where wait_event_type = 'Lock' and query like 'update refunds set gateway_ref%'`)); }
      ok(espera === 1, 'el segundo envío espera la fila');
      hora = (await k.query(`update refunds set last_sent_at = clock_timestamp() where id = $1::bigint returning last_sent_at::text as h`, [x.id])).rows[0].h;
      await k.query('commit'); r = await va;
    } finally { await k.query('rollback').catch(() => undefined); k.release(); }
    ok(!r.e && r.v.ok, `la persona no recibe un error: ${JSON.stringify(r)}`);
    ok(sql(`select last_sent_at >= '${hora}'::timestamptz from refunds where id = ${x.id}`) === 't', 'el último envío no va hacia atrás');
    ok(sql(`select status from refunds where id = ${x.id}`) === 'done' && sql(`select refunded_cents from sim_intents where id = '${x.pi}'`) === '3000', 'vuelve una sola vez, entera'); }

  // La sentencia de cada archivo, tal cual: A abierta antes, B anota y confirma, A anota.
  for (const f of ['cobros', 'boletos-despues']) {
    console.log(`La sentencia de ${f}: A abre antes, B anota y confirma, A anota`);
    const q = /`(update refunds set gateway_ref = case when sent_at is null[^`]*)`/.exec(fs.readFileSync(path.join(ENT.RAIZ, `apps/web/lib/${f}.ts`), 'utf8'))?.[1];
    if (!q) throw new Error(`no encontré el envío en ${f}`);
    const V = (x) => (q.includes('$2::int') ? [x.id, 0] : [x.id]); // cobros anota además con qué intento de la llave salió (sent_key_n)
    const x = await nace(), a = await db().connect(); let e = null, b;
    try { await a.query('begin'); await a.query('select now()'); await pausa(20); await db().query(q, V(x)); b = ultimo(x.id); await a.query(q, V(x)).then(() => a.query('commit'), (z) => { e = z.message; return a.query('rollback'); }); } finally { a.release(); }
    ok(!e && ultimo(x.id) === b, `queda la hora de B: ${e ?? b}`);
    await pausa(5); await db().query(q, V(x)); ok(sql(`select last_sent_at > '${b}'::timestamptz from refunds where id = ${x.id}`) === 't', 'el siguiente envío sí la adelanta');
    const mano = (min) => { try { sql(`begin; set local session_replication_role = replica; update refunds set last_sent_at = now() - interval '${min} minutes' where id = ${x.id}; set local session_replication_role = origin; update refunds set manual_at = now(), manual_by = '${U}', manual_note = 'Se le dio en persona' where id = ${x.id}; rollback`); return ''; } catch (z) { return String(z.stderr ?? z.message); } };
    ok(/dinero_a_mano_reciente/.test(mano(9)) && mano(11) === '', `a mano, solo pasados 10 minutos del último envío: igual que antes${mano(11) && ` (${mano(11).slice(0, 160)})`}`);
    // Nunca anotada (null): la primera vez queda now().
    sql(`set session_replication_role = replica; update refunds set last_sent_at = null where id = ${x.id}`); await db().query(q, V(x));
    ok(sql(`select last_sent_at > now() - interval '1 minute' from refunds where id = ${x.id}`) === 't', 'la primera vez (null) queda la hora de ahora');
  }
  await db().end?.();
  console.log(`${mal ? '✗' : '✓'} envio-a-la-vez: ${n - mal}/${n}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
