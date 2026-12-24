// 24 dic · S-82 · La cita que canceló el cliente sin perder el depósito y quedó cobrada (el proceso se cortó, o la pasarela la había cobrado antes de soltarla) se devuelve sola: misma llave, una vez.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cita-sin-perder.cjs   (servidor real contra la base, pasarela simulada)
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const S = cargarApp('apps/web/lib/citas-salidas.ts'), CO = cargarApp('apps/web/lib/cobros.ts'), D = cargarApp('apps/web/lib/devolucion-sola.ts');
  const BIZ = negocioSinDueno('barberia-el-primo', 'Sin perder').id, U = sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', 'Cliente', now()) returning id`).split('\n')[0];
  const nueva = ({ razon = 'a_tiempo', perdio = false, por = 'user', pago = 'captured', sim = 'succeeded', hace = 6 }) => {
    const num = 'C-' + sql(`select nextval('operations_appt_seq')`), op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, sent_at, confirmed_at, cancelled_at, cancelled_by, cancel_reason)
      values ('${num}', 'appointment', 'hzl', '${BIZ}', '${U}', 'cancelled', now() + interval '3 days', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me","perdio":${perdio}}', 3000, 3000, 1000, 0, 0, 'app', gen_random_uuid(), now(), now() - interval '1 day', now() - interval '${hace} minutes', '${por}', '${razon}') returning id`).split('\n')[0], pi = `pi_sim_sp_${op}`;
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', 1000, 'acct_sim_ts', '${sim}', ${sim === 'succeeded' ? 1000 : 0}, 'pm_sim_visa_4242')`);
    sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${op}, '${U}', '${BIZ}', 'hzl', 'deposit', 'card', '${pi}', 1000, 1000, 0, '${pago}', 'visa', '4242', now(), ${pago === 'captured' ? 'now()' : 'null'}, true)`);
    return { num, op, pi };
  };
  const dichos = [], A = { cliente: async (x, t) => { dichos.push([x, t]); }, negocio: async (x, t, e) => { dichos.push([x, t, e?.dinero?.es]); } };
  const pid = (x) => sql(`select id from payments where operation_id = ${x.op}`), avisa = (x, t) => Number(sql(`select count(*) from notifications where ref_id = '${x.num}' and tpl = '${t}'`));
  const barre = async (x) => { await S.barrerSalidas(A, x.num); await D.barrerDeudas(x.num); }, devs = (x) => sql(`select coalesce(string_agg(r.idem_key || ' ' || r.amount_cents || ' ' || r.status, ','), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}`), sim = (x) => sql(`select refunded_cents from sim_intents where id = '${x.pi}'`);

  console.log('El proceso se cortó después de cancelar y antes de devolver');
  for (const razon of ['a_tiempo', 'solicitud', 'tarde']) { const x = nueva({ razon }); await barre(x); ok(devs(x) === `cx-${x.num}-p${pid(x)} 1000 done` && sim(x) === '1000', `${razon} sin perder: vuelven los $10 con la llave de la cancelación`);
    await barre(x); await Promise.all([barre(x), barre(x)]); ok(devs(x) === `cx-${x.num}-p${pid(x)} 1000 done` && sim(x) === '1000', `… y una sola vez, aunque el barrido pase tres veces más`);
    ok(avisa(x, 'dev_sola') === 1, '… y quien pagó se entera, una vez'); }

  console.log('El barrido va a soltar la retención y la pasarela ya la había cobrado');
  const y = nueva({ pago: 'held' }); const s = await CO.soltarRetencion(y.op, CO.SWEEP); ok(s.e === 'cobrada' && devs(y) === 'ninguna', 'la base ya la dice cobrada; todavía no hay devolución (aquí se corta el proceso)');
  ok(/se le devuelve solo/.test(sql(`select detail::text from money_alerts where subject_id = 'cobrada:' || (select id from payments where operation_id = ${y.op})`)), 'la alerta del equipo queda y dice que vuelve sola');
  await barre(y); ok(devs(y) === `cx-${y.num}-p${pid(y)} 1000 done` && sim(y) === '1000', 'la vuelta siguiente la devuelve');

  console.log('Lo que no se toca');
  for (const [o, m] of [[{ razon: 'tarde', perdio: true }, 'tarde y sí perdió: el depósito se queda'], [{ hace: 2 }, 'cancelada hace 2 minutos: su propia cancelación la está moviendo'], [{ por: 'system', razon: 'otra_cosa' }, 'una razón que no devuelve']]) { const x = nueva(o); await barre(x); ok(devs(x) === 'ninguna' && sim(x) === '0', m); }
  const dp = nueva({}); sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_sp_${dp.op}', id, operation_id, business_id, 'hzl', 1000, 'needs_response', true from payments where operation_id = ${dp.op}`);
  await barre(dp); ok(devs(dp) === 'ninguna' && sim(dp) === '0', 'con una disputa abierta en el banco: no se devuelve por otro lado');
  const z = nueva({}); sql(`insert into notifications (user_id, city_id, tpl, title, body, ref_kind, ref_id) values ('${U}', 'hzl', 'biz_cita_cx', 'x', 'x', 'appointment', '${z.num}')`); await barre(z); ok(devs(z) === `cx-${z.num}-p${pid(z)} 1000 done` && avisa(z, 'dev_sola') === 0 && avisa(z, 'biz_dev_sola') === 0, 'si al negocio ya se le había dicho, se devuelve sin repetir el aviso');
  console.log(`\n${n} comprobaciones: sin perder, el depósito vuelve`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
