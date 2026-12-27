// 24 dic · S-82 · (1) En producción, el motor que todavía no devuelve solo no cobra ni retiene: la pantalla lo dice antes y la pasarela lo rechaza aunque alguien lo pida; en pruebas sigue igual.
//   (2) Una consulta del banco guardada como disputa perdida se corrige con lo que dice el banco, una vez, con su aviso; una perdida de verdad no se toca.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/cobro-pendiente.cjs   (servidor real contra la base)
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs'), { randomUUID } = require('crypto');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const E = 'apps/web/lib/entorno.ts', real = cargarApp(E), en = (ent, f, stubs = {}) => cargarApp(f, { [E]: { ...real, ENTORNO: ent }, ...stubs }), { db } = cargarApp('apps/web/lib/db.ts');
  const persona = (nom) => sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`).split('\n')[0], U = persona('Rosa');

  console.log('Lo que se ve al reservar');
  const svc = (cat, kinds, extra = 'true') => { const [b, i] = sql(`select i.business_id || '|' || i.id from items i join businesses b on b.id = i.business_id join business_stats_cache s on s.business_id = b.id where b.status = 'active' and s.plan = 'pro' and b.category_id = '${cat}' and i.svc_kind in (${kinds})
    and i.sell and i.status = 'live' and i.removed_at is null and not i.is_free and ${extra} and exists (select 1 from negocio_cuenta_cobro(b.id) k where k.cobra) order by i.id limit 1`).split('|'); if (!i) throw new Error('sin servicio de ' + cat); return [b, i]; };
  const M = [['la noche', 'noche-reservas', 'bookingNoche', svc('NEG-NOCHE', "'mesa'", 'i.deposit_cents > 0'), (r) => r.dep > 0], ['la fiesta', 'fiestas-reservas', 'bookingFiesta', svc('NEG-FIESTA', "'pack'"), (r) => r.depositoEnApp],
    ['la inscripción', 'inscripciones', 'bookingInsc', svc('NEG-EDU', "'curso'", 'i.deposit_cents > 0'), (r) => r.tarjeta], ['el viaje', 'viajes', 'bookingViaje', svc('NEG-TRANS', "'asiento'"), (r) => r.enApp]];
  for (const [que, f, fn, [b, i], cobra] of M) {
    const P = await en('pruebas', `apps/web/lib/${f}.ts`)[fn](b, i, U), X = await en('produccion', `apps/web/lib/${f}.ts`)[fn](b, i, U);
    ok(P && X && cobra(P) && !cobra(X), `${que}: en pruebas pide tarjeta; en producción no la pide y se paga en el lugar`);
  }

  const F = [['noche', 'noche-publico', 'nochePublica', 0, (r) => r.servicios.some((x) => x.dep > 0)], ['fiestas', 'fiestas-publico', 'fiestaPublico', 1, (r) => r.dep > 0],
    ['inscripciones', 'inscripciones-publico', 'inscPublica', 2, (r) => r.cursos.some((x) => x.mat > 0)], ['viajes', 'trans-publico', 'transPublico', 3, (r) => !r.enLugar]];
  for (const [que, f, fn, i, promete] of F) { const b = M[i][3][0], P = await en('pruebas', `apps/web/lib/${f}.ts`)[fn](b, null), X = await en('produccion', `apps/web/lib/${f}.ts`)[fn](b, null);
    ok(P && X && promete(P) && !promete(X), `la ficha de ${que}: en pruebas dice el depósito; en producción no lo promete`); }

  console.log('Lo que hace el servidor');
  const [nb, ni] = M[0][3], NP = en('produccion', 'apps/web/lib/noche-reservas.ts'), bk = await NP.bookingNoche(nb, ni, U), no = bk.noches.find((x) => x.abre && x.slots.length && x.cupo !== 0);
  const antes = sql('select count(*) from sim_intents'), r = await NP.reservarNoche(U, nb, { svc: ni, noche: no.fecha, llega: no.slots.at(-1), pax: 2, visto: { total: 1e8, deposito: 1e8, cover: 1e8, hr: false }, pm: 'pm_sim_visa_4242', clave: randomUUID() }, 'produccion');
  ok(r.ok && sql(`select deposit_cents || '|' || (select count(*) from payments p where p.operation_id = o.id) from operations o where number = '${r.numero}'`) === '0|0' && sql('select count(*) from sim_intents') === antes, `aunque la petición mande una tarjeta, se reserva sin cobrar ni retener (${r.numero ?? r.msg?.es})`);
  sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${r.numero}'`);
  const pasa = async (ent, meta) => { const L = []; class ErrorStripe extends Error {} const S = { ErrorStripe, stripe: async (m, ruta) => { L.push(ruta); return { id: 'pi_1Z', status: 'requires_capture' }; }, stripeArchivo: async () => null };
    const { pasarela } = en(ent, 'apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/pagos/stripe.ts': S, 'apps/web/lib/llaves-proveedores.ts': { llaveYa: () => 'x', llave: async () => 'x' }, 'apps/web/lib/tiendas/revision.ts': { pagoBloqueado: async () => null } });
    const z = await pasarela.retener({ centavos: 1000, comision: 100, destino: 'acct_1Z', pm: 'pm_1Z', idem: randomUUID(), meta }); return [z.ok, L.length]; };
  for (const k of ['night', 'party', 'enrollment', 'trip']) { const [a, b] = [await pasa('produccion', { [k]: 'X-1' }), await pasa('pruebas', { [k]: 'X-1' })]; ok(!a[0] && a[1] === 0 && b[0] && b[1] === 1, `la pasarela, con la marca «${k}»: en producción ni le pregunta a Stripe; en pruebas retiene`); }
  ok((await pasa('produccion', { order: 'P-1' }))[0], 'los demás cobros de producción siguen igual');

  console.log('Las disputas guardadas como perdidas');
  const D = cargarApp('apps/web/lib/disputas.ts'), BIZ = negocioSinDueno('barberia-el-primo', 'Consulta').id, DU = persona('Duena');
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${BIZ}', '${DU}', 'owner', 'Duena', 'active') on conflict do nothing`);
  sql(`update disputes set checked_at = now() where status = 'lost' and checked_at is null`); // solo las de esta prueba
  let s = 0;
  const perdida = (banco, { fallida = false } = {}) => { const id = `dp_sim_cp_${Date.now()}_${s++}`, num = 'C-' + sql(`select nextval('operations_appt_seq')`), pi = `pi_sim_cp_${id}`;
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, tax_cents, pay_mode, client_key, is_test) values ('${num}', 'appointment', 'hzl', '${BIZ}', '${U}', 'cancelled', now() + interval '3 days', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}', 3000, 3000, 1000, 0, 'app', gen_random_uuid(), true) returning id`).split('\n')[0];
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', 1000, 'acct_sim_cp', 'succeeded', 1000, 'pm_sim_visa_4242')`);
    const p = sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${op}, '${U}', '${BIZ}', 'hzl', 'deposit', 'card', '${pi}', 1000, 1000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`).split('\n')[0];
    if (banco) sql(`insert into sim_disputes (id, payment_intent, amount_cents, status) values ('${id}', '${pi}', 1000, '${banco}')`);
    sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated, closed_at) values ('${id}', ${p}, ${op}, '${BIZ}', 'hzl', 1000, 'lost', true, now()); update payments set failure_code = 'dispute_lost' where id = ${p}`);
    return { id, p, op, num, st: () => sql(`select status || '|' || (checked_at is not null) || '|' || (inquiry_closed_at is not null) from disputes where stripe_dispute_id = '${id}'`), fc: () => sql(`select failure_code from payments where id = ${p}`),
      avisos: () => sql(`select count(*) from notifications where user_id = '${DU}' and tpl = 'biz_cita_disputa_fin' and body like '%${num}%' and body like '%no fue así%'`), audita: () => sql(`select count(*) from audit_entries where action = 'disputa.consulta_corregida' and target_id = (select id::text from disputes where stripe_dispute_id = '${id}')`) }; };
  const a = perdida('warning_closed'), b = perdida('lost'), c = perdida(null);
  await Promise.all([D.revisarConsultas(200), D.revisarConsultas(200)]); await D.revisarConsultas(200);
  ok(a.st() === 'won|true|true' && a.fc() === 'dispute_won', 'la consulta que el banco cerró sin quitar dinero pasa a ganada'); ok(a.avisos() === '1' && a.audita() === '1', '… con una corrección al negocio y un registro, aunque dos barridos corran a la vez');
  ok(b.st() === 'lost|true|false' && b.fc() === 'dispute_lost' && b.avisos() === '0', 'la perdida de verdad queda como estaba, sin aviso'); ok(c.st() === 'lost|true|false', 'la que el banco no conoce, también');
  const f = perdida('warning_closed'); const rf = sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${f.p}, 1000, 'Prueba', 'policy', 'failed', 'cp-${f.op}') returning id`).split('\n')[0]; sql(`update refunds set chargeback_dispute_id = (select id from disputes where stripe_dispute_id = '${f.id}') where id = ${rf} and chargeback_at is null`);
  ok(sql(`select chargeback_at is not null from refunds where id = ${rf}`) === 't', 'una devolución fallida que se dio por pagada por el banco…'); await D.revisarConsultas(200);
  ok(f.st() === 'won|true|true' && sql(`select status || '|' || (chargeback_at is null) from refunds where id = ${rf}`) === 'failed|true', '… vuelve a quedar sin resolver: la persona no tiene ese dinero');
  const ult = (id) => sql(`select coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), 'abierta') from money_alerts a where kind = 'refund_failed' and subject_id = '${id}'`);
  ok(ult(rf) === 'abierta', '… con su alerta abierta para el equipo');
  // La que ya tenía su alerta: si se cerró sola se abre otra vez; si la resolvió una persona del equipo, no se toca.
  const otra = async (cierre) => { const g = perdida('warning_closed'), r = sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${g.p}, 1000, 'Prueba', 'policy', 'failed', 'cp2-${g.p}') returning id`).split('\n')[0];
    sql(`update refunds set chargeback_dispute_id = (select id from disputes where stripe_dispute_id = '${g.id}') where id = ${r} and chargeback_at is null`);
    const al = sql(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('refund_failed', '${r}', '${BIZ}', 'hzl', 1000, '{"es":"x","en":"x"}') returning id`).split('\n')[0];
    sql(`insert into money_alert_notes (alert_id, action, staff_id, note) values (${al}, '${cierre}', ${cierre === 'resuelta_sola' ? 'null' : `(select user_id from staff_members where status = 'active' and role = 'admin' limit 1)`}, 'Prueba de cierre')`);
    await D.revisarConsultas(200); return ult(r); };
  ok(await otra('resuelta_sola') === 'reabierta_sola', 'la alerta que se había cerrado sola se abre otra vez'); ok(await otra('resuelta') === 'resuelta', 'la que resolvió el equipo no se toca');
  const mal = (q) => { try { sql(q); return false; } catch { return true; } };
  ok(mal(`update disputes set status = 'won' where stripe_dispute_id = '${b.id}'`) && mal(`update disputes set status = 'lost' where stripe_dispute_id = '${a.id}'`), 'la base sigue sin dejar cambiar una disputa cerrada por otro camino');
  console.log(`\n${n} comprobaciones: en producción solo cobra quien devuelve solo`); await db().end?.(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
