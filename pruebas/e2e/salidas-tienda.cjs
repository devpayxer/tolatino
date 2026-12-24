// 24 dic · S-82 · Apartados, layaway, encargos y lo que salió y no se entregó: cuando termina sin que la persona lo reciba, el dinero vuelve solo. Una vez, el importe exacto, dicho a los dos lados.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/salidas-tienda.cjs   (servidor real contra la base, pasarela simulada). Guardián salidaTiendaDevuelve.
const { negocioSinDueno, telLibre, tarjeta } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
// La misma consulta de siempre, sin abrir un `docker exec` por cada una (son más de mil): un hilo con su conexión, y quien pregunta espera la respuesta.
const rapida = () => {
  const { Worker, MessageChannel, receiveMessageOnPort } = require('worker_threads'), ENT = require('../lib/entorno.cjs'), luz = new Int32Array(new SharedArrayBuffer(4)), { port1, port2 } = new MessageChannel();
  const w = new Worker(`const { workerData: d } = require('worker_threads'), { Client } = require(d.pg), c = new Client({ connectionString: d.url, types: { getTypeParser: () => (v) => v } }), ya = c.connect();
    d.port.on('message', async (q) => { let r; try { await ya; const z = [].concat(await c.query({ text: q, rowMode: 'array' })).filter((x) => x.rows.length).pop(); r = { v: z ? z.rows.map((f) => f.map((v) => v ?? '').join('|')).join('\\n') : '' }; } catch (e) { r = { e: e.message + ' · ' + q.slice(0, 200) }; } d.port.postMessage(r); Atomics.store(d.luz, 0, 1); Atomics.notify(d.luz, 0); });`,
  { eval: true, workerData: { port: port2, luz, url: ENT.DBURL, pg: require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps/web')] }) }, transferList: [port2] }); w.unref(); port1.unref();
  return (q) => { Atomics.store(luz, 0, 0); port1.postMessage(q); Atomics.wait(luz, 0, 0, 30000); const m = receiveMessageOnPort(port1)?.message; if (!m || m.e) throw new Error(m?.e ?? 'la base no contestó'); return m.v; };
};
let n = 0; const fallas = []; const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas.push(m); console.log('  ✗', m); } };
(async () => {
  const sql = rapida();
  const L = 'apps/web/lib/', D = cargarApp(L + 'devolucion-sola.ts'), corta = { [L + 'devolucion-sola.ts']: { ...D, saldar: async () => { throw new Error('corte'); } } };
  const motor = (s = {}) => ({ A: cargarApp(L + 'apartados.ts', s), N: cargarApp(L + 'encargo-no-entregado.ts', s), C: cargarApp(L + 'encargos-ciclo.ts', s), P: cargarApp(L + 'layaway.ts', s) });
  const M = motor(), K = motor(corta), { db } = cargarApp(L + 'db.ts');
  const persona = (nom) => { const t = telLibre(); return { id: sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${t}', '${nom}', now()) returning id`).split('\n')[0], t }; };
  const tienda = (nom) => { const b = negocioSinDueno('boutique-yaritza', nom).id; sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${b}', '${DUENO}', 'owner', 'Duena', 'active') on conflict do nothing`); return b; };
  const DUENO = persona('Duena').id, { id: U, t: TU } = persona('Rosa'), BIZ = tienda('Salidas');
  const pago = (op, { kind = 'full', seq = 1, monto = 3000, base = 'held', sim = 'succeeded', cap = monto } = {}, biz = BIZ) => { const pi = `pi_sim_st_${op}_${kind}_${seq}`;
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', ${monto}, 'acct_sim_st', '${sim}', ${sim === 'succeeded' ? cap : 0}, 'pm_sim_visa_4242')`);
    return sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${op}, '${U}', '${biz}', 'hzl', '${kind}', ${seq}, 'card', '${pi}', ${monto}, ${monto}, 0, '${base}', 'visa', '4242', now(), ${base === 'captured' ? 'now()' : 'null'}, true) returning id`).split('\n')[0]; };
  // Un apartado como lo deja la app. p: su cobro (null = sin cobro). enc: es un encargo.
  const hold = ({ st = 'pending', stage = 'sent', modo = 'pickup', det = {}, vence = "+ interval '1 hour'", listo = 'null', p = {}, enc = false, tot = 3000, pay = 'app', biz = BIZ } = {}) => {
    const num = 'A-7' + String(Date.now()).slice(-6) + String(++hold.n).padStart(3, '0');
    const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, scheduled_at, ready_at, details, subtotal_cents, total_cents, pay_mode, client_key, sent_at, respond_by, confirmed_at, done_at)
      values ('${num}', 'hold', 'hzl', '${biz}', '${U}', '${st}', ${stage ? `'${stage}'` : 'null'}, '${modo}', now() - interval '1 hour', ${listo}, '${JSON.stringify({ hold_hours: 48, sms: false, ...det })}'::jsonb, ${tot}, ${tot}, '${pay}', gen_random_uuid(), now(), now() ${vence}, now(), null) returning id`).split('\n')[0];
    sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${op}, '{"es":"Blusa","en":"Blouse"}', 1, ${tot}, ${tot}, 0, '[]')`);
    if (enc) sql(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values (${op}, '${biz}', 'hzl', current_date + 5, now() + interval '4 days', now() + interval '3 days', '${modo}')`);
    if (p) { pago(op, p, biz); sql(`update operations set pay_status = '${p.base ?? 'held'}' where id = ${op}`); }
    return { num, op, idem: enc ? `ccx-${op}` : `sal-${num}` };
  }; hold.n = 0;
  // Un plan aceptado: abono $64 y cuatro pagos de $64 (10 % de cargo). app y local: cuántos pagos hechos en la app y en la tienda, además del abono.
  const plan = ({ st = 'active', app = 1, local = 0, tarde = 0, biz = BIZ, ost = 'confirmed', cap, abono = {}, stage = 'accepted' } = {}) => {
    const x = hold({ st: ost, stage, p: null, tot: 32000, biz, listo: "now() + interval '1 day'" }); x.idem = `lay-${x.num}`;
    const pl = sql(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status) values (${x.op}, 'hzl', 32000, 20, 6400, 4, 14, 10, '{"es":"-","en":"-"}', 'lay-v1', '${st}') returning id`).split('\n')[0];
    const vivo = st !== 'pending';
    pago(x.op, { kind: 'deposit', monto: 6400, base: 'captured', ...(cap ? { cap } : {}), ...abono }, biz);
    sql(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values (${pl}, 0, now() - interval '60 days', 6400, '${vivo ? 'paid' : 'due'}', ${vivo ? "now(), 'app'" : 'null, null'})`);
    for (let i = 1; i <= 4; i++) { const enApp = i <= app, enT = !enApp && i <= app + local, t = !enApp && !enT && i === app + local + 1 && tarde; if (enApp) pago(x.op, { kind: 'balance', seq: i, monto: 6400, base: 'captured' }, biz);
      sql(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values (${pl}, ${i}, now() ${t ? `- interval '${tarde} days'` : `+ interval '${i * 14} days'`}, 6400, '${enApp ? 'paid' : enT ? 'waived' : t ? 'late' : 'due'}', ${enApp ? "now(), 'app'" : enT ? "now(), 'store'" : 'null, null'})`); }
    return { ...x, plan: pl };
  };
  const devs = (x) => sql(`select coalesce(string_agg(p.kind || case when p.kind = 'balance' then p.seq::text else '' end || ' ' || r.amount_cents || ' ' || r.status, ',' order by p.id, r.id), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}`);
  const sim = (x) => sql(`select coalesce(sum(refunded_cents), 0) from sim_intents where id like 'pi_sim_st_${x.op}_%'`), pagos = (x) => sql(`select string_agg(kind || ' ' || status, ',' order by id) from payments where operation_id = ${x.op}`);
  const deuda = (x) => sql(`select coalesce(string_agg(status || ' ' || (told_at is not null), ',' order by id), 'ninguna') from refund_dues where operation_id = ${x.op}`), estado = (x) => sql(`select status from operations where id = ${x.op}`);
  const avisos = (u, x) => sql(`select coalesce(string_agg(tpl, ',' order by id), '') from notifications where user_id = '${u}' and ref_id = '${x.num}'`), cuerpo = (u, x) => sql(`select body from notifications where user_id = '${u}' and ref_id = '${x.num}' order by id desc limit 1`);
  const alertas = (x) => sql(`select count(*) from money_alerts a where a.kind in ('hold_stuck', 'refund_stuck', 'refund_failed') and (a.detail::text like '%${x.num}%' or a.subject_id in (select 'cobrada:' || id from payments where operation_id = ${x.op}) or a.subject_id in (select r.id::text from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}))`);
  const viejo = (x) => sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${x.op}; update operations set cancelled_at = cancelled_at - interval '10 minutes' where id = ${x.op}`);
  const barre = async (x) => { viejo(x); await D.barrerDeudas(x.num); await M.N.barrerNoEntregados(); await M.A.repararApartados(BIZ); };
  const disputa = (x) => sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_st_${x.op}', id, operation_id, business_id, 'hzl', amount_cents, 'needs_response', true from payments where operation_id = ${x.op} order by id limit 1`);

  // [qué, cómo nace, cómo termina, estado, aviso a quien pagó, aviso a la tienda ('' = se lo dice su pantalla), llave]
  const pagado = { como: 'pagado' }, camino = { st: 'confirmed', stage: 'on_the_way', modo: 'delivery' };
  const SALIDAS = [
    ['el cliente cancela', (p) => hold({ p, det: pagado }), (m, x) => m.A.apartadoCliente(U, x.num, { que: 'cancelar' }), 'cancelled', 'dev_sola', 'biz_apartado'],
    ['el cliente cancela uno guardado (con la etapa vacía)', (p) => hold({ p, det: pagado, st: 'confirmed', stage: null, listo: "now() + interval '1 day'" }), (m, x) => m.A.apartadoCliente(U, x.num, { que: 'cancelar' }), 'cancelled', 'dev_sola', 'biz_apartado'],
    ['la tienda no lo tiene', (p) => hold({ p, det: pagado }), (m, x) => m.A.apartadoNegocio(BIZ, x.num, { que: 'no' }, DUENO), 'declined', 'apt_no', ''],
    ['nadie contestó', (p) => hold({ p, det: pagado, vence: "- interval '1 minute'" }), (m, x) => m.A.barrerApartados({ numero: x.num }), 'expired', 'apt_vence', 'biz_apartado'],
    ['no pasó a tiempo', (p) => hold({ p, det: pagado, st: 'confirmed', stage: 'accepted', listo: "now() - interval '1 minute'" }), (m, x) => m.A.barrerApartados({ numero: x.num }), 'expired', 'apt_vence', 'biz_apartado'],
    ['la tienda no lo envió', (p) => hold({ p, st: 'confirmed', stage: 'accepted', modo: 'delivery', listo: "now() - interval '1 minute'" }), (m, x) => m.A.barrerApartados({ numero: x.num }), 'expired', 'apt_vence', 'biz_apartado'],
    ['encargo · el cliente cancela', (p) => hold({ p, enc: true }), (m, x) => m.A.apartadoCliente(U, x.num, { que: 'cancelar' }), 'cancelled', 'enc_cx', 'biz_enc_cx'],
    ['encargo · la tienda no puede', (p) => hold({ p, enc: true }), (m, x) => m.A.apartadoNegocio(BIZ, x.num, { que: 'no' }, DUENO), 'declined', 'enc_no', ''],
    ['encargo · nadie contestó', (p) => hold({ p, enc: true, vence: "- interval '1 minute'" }), (m, x) => m.A.barrerApartados({ numero: x.num }), 'expired', 'enc_exp', 'biz_dev_sola'],
    ['salió y no se pudo llevar', (p) => hold({ p, ...camino }), (m, x) => m.N.noEntregado({ negocio: BIZ, numero: x.num, userId: DUENO, motivo: 'enc_no_llevado', visto: 3000 }), 'cancelled', 'dlv_no_entregado', '', (x) => `anx-${x.op}`],
  ];
  for (const [que, nace, pasa, fin, tpl, biz, llave] of SALIDAS) {
    console.log(que); const nuevo = (p) => { const x = nace(p); if (llave) x.idem = llave(x); return x; };
    let x = nuevo({}); const r = await pasa(M, x);
    ok(estado(x) === fin && devs(x) === 'full 3000 done' && sim(x) === '3000', `Stripe ya lo había cobrado: vuelven los $30, enteros [${estado(x)} · ${devs(x)}]`);
    ok(deuda(x) === 'done true' && alertas(x) === '0', `la deuda queda cerrada y el equipo no recibe nada [${deuda(x)} · ${alertas(x)}]`);
    ok(avisos(U, x) === tpl && avisos(DUENO, x) === biz, `un aviso a cada parte [${avisos(U, x)} | ${avisos(DUENO, x)}]`);
    ok(/\$30/.test(cuerpo(U, x)) && !/No se cobr|Nothing was|Liberamos|liberó/.test(cuerpo(U, x)) && !/[{}]/.test(cuerpo(U, x)), `y dice lo que pasó: «${cuerpo(U, x)}»`);
    ok(biz ? /\$30/.test(cuerpo(DUENO, x)) && !/[{}]|\.\./.test(cuerpo(DUENO, x)) : !!(r.dinero || r.devolucion) || que.startsWith('encargo'), `la tienda también lo sabe: «${biz ? cuerpo(DUENO, x) : JSON.stringify(r.dinero ?? r.devolucion ?? null)}»`);
    await pasa(M, x); await barre(x); await barre(x);
    ok(devs(x) === 'full 3000 done' && sim(x) === '3000' && avisos(U, x) === tpl && avisos(DUENO, x) === biz, 'otra vez, y con los barridos detrás: ni otra devolución ni otro aviso');
    x = nuevo({ sim: 'requires_capture' }); await pasa(M, x);
    ok(devs(x) === 'ninguna' && pagos(x) === 'full released' && deuda(x) === 'done true' && avisos(U, x) === tpl && !/devolv|devuel/i.test(cuerpo(U, x)), `solo retenido: se suelta y no habla de devolver: «${cuerpo(U, x)}»`);
    x = nuevo({}); await Promise.all([pasa(M, x), pasa(M, x), M.A.apartadoCliente(U, x.num, { que: 'cancelar' }), M.A.apartadoNegocio(BIZ, x.num, { que: 'no' }, DUENO), M.A.repararApartados(BIZ), D.barrerDeudas(x.num)].map((q) => q.catch((e) => { ok(false, `a la vez: ${e.message}`); }))); await barre(x);
    ok(devs(x) === 'full 3000 done' && sim(x) === '3000' && avisos(U, x).split(',').filter((t) => t !== 'pay_refund' || /devolvi/i.test(sql(`select body from notifications where user_id = '${U}' and ref_id = '${x.num}' order by id limit 1`))).length === 1 && avisos(DUENO, x).split(',').length === 1, `la persona, la tienda y el barrido a la vez: una devolución y un aviso [${estado(x)} · ${avisos(U, x)} | ${avisos(DUENO, x)}] ${avisos(U, x).includes(',') ? sql(`select string_agg(tpl || ': ' || body, ' // ' order by id) from notifications where user_id = '${U}' and ref_id = '${x.num}'`) : ''}`);
    x = nuevo({}); await pasa(K, x).catch(() => null);
    ok(estado(x) === fin && deuda(x) === 'open false' && devs(x) === 'ninguna', `el proceso se corta después de cerrar: la deuda quedó escrita [${deuda(x)}]`);
    await barre(x); await barre(x); await pasa(M, x).catch(() => null);
    ok(devs(x) === 'full 3000 done' && deuda(x) === 'done true' && avisos(U, x) === 'dev_sola' && avisos(DUENO, x) === 'biz_dev_sola', `… el barrido la termina y avisa una vez a cada uno [${devs(x)} · ${avisos(U, x)} | ${avisos(DUENO, x)}]`);
    x = nuevo({ base: 'captured', cap: 300 }); await pasa(M, x); await barre(x);
    ok(/full 3000 failed/.test(devs(x)) && deuda(x).startsWith('stuck') && alertas(x) === '1' && !/te devolvimos/i.test(cuerpo(U, x)), `Stripe dice que no: queda para el equipo y no se dice que volvió: «${cuerpo(U, x)}» [${deuda(x)} · ${alertas(x)}]`);
    x = nuevo({ base: 'captured' }); disputa(x); const rd = await pasa(M, x);
    if (llave) ok(rd.ok === false && estado(x) === 'confirmed' && devs(x) === 'ninguna', 'con una disputa abierta no se cierra desde aquí');
    else ok(devs(x) === 'ninguna' && deuda(x).startsWith('open') && /disputa|banco/.test(cuerpo(U, x)), `con una disputa abierta espera: «${cuerpo(U, x)}»`);
  }

  console.log('encargo ya cobrado'); { const x = hold({ st: 'confirmed', stage: 'accepted', enc: true, p: { base: 'captured' } }); await M.A.apartadoNegocio(BIZ, x.num, { que: 'cancelarEncargo', motivo: 'cierre' }, DUENO).then((r) => ok(r.ok, `la tienda lo cancela ${r.ok ? '' : r.msg.es}`)); await barre(x); ok(devs(x) === 'full 3000 done' && avisos(U, x) === 'enc_cx_neg' && deuda(x) === 'done true', `vuelve entero, con un aviso [${devs(x)} · ${avisos(U, x)}]`); }
  { const x = hold({ st: 'confirmed', stage: 'accepted', enc: true, p: { sim: 'canceled' } }); const e = await M.C.terminarAceptar(x.op); ok(e === 'rechazada' && estado(x) === 'cancelled' && pagos(x) === 'full released' && avisos(U, x) === 'enc_tarjeta' && avisos(DUENO, x) === 'biz_enc_tarjeta' && deuda(x) === 'done true', `la tarjeta no se dejó cobrar: no queda en pie y se suelta [${e} · ${pagos(x)} · ${deuda(x)}]`); await M.C.terminarAceptar(x.op); ok(avisos(U, x) === 'enc_tarjeta', '… y no se repite el aviso'); }

  console.log('A la caja');
  { const x = hold({ st: 'confirmed', stage: 'accepted', det: pagado, p: { sim: 'canceled' }, listo: "now() + interval '1 day'" }); const r = await M.A.apartadoNegocio(BIZ, x.num, { que: 'recogio', identificacion: true }, DUENO);
    ok(!r.ok && r.caja?.monto === 3000 && estado(x) === 'confirmed' && pagos(x) === 'full released' && avisos(U, x) === 'pay_released,apt_caja' && deuda(x) === 'done true', `la tarjeta no pasó al entregar: se paga en la caja y lo retenido se suelta [${pagos(x)} · ${avisos(U, x)} · ${deuda(x)}]`); await barre(x); ok(avisos(U, x) === 'pay_released,apt_caja' && avisos(DUENO, x) === '', '… sin decir después que «terminó sin hacerse»'); }
  { const x = hold({ st: 'confirmed', stage: 'accepted', det: pagado, pay: 'local', p: {}, listo: "now() + interval '1 day'" }); await M.A.repararApartados(BIZ); ok(devs(x) === 'full 3000 done' && deuda(x) === 'done true' && alertas(x) === '0', `ya en la caja y resultó cobrado en línea: vuelve solo, no se paga dos veces [${devs(x)}]`); }
  { const x = hold({ ...camino, tot: 0, p: { sim: 'requires_capture' } }); const r = await M.A.cobrarApartado(x.op, { negocio: BIZ }); ok(r.r === 'ya' && r.liberado === 3000 && pagos(x) === 'full released' && avisos(U, x) === 'pay_released', 'un envío sin nada que cobrar: se suelta'); }
  { const x = hold({ st: 'cancelled', det: pagado }); await M.A.repararApartados(BIZ); ok(devs(x) === 'full 3000 done' && alertas(x) === '0', 'uno cerrado antes, sin su deuda: el barrido la escribe y vuelve'); }

  console.log('Layaway');
  const cx = (m, x) => m.P.cancelarPlan({ numero: x.num, userId: U }, 'user', U), kept = (x) => sql(`select fee_kept_cents from layaway_plans where id = ${x.plan}`), DOS = 'deposit 5120 done,balance1 6400 done';
  { const x = plan(); const r = await cx(M, x); ok(r.ok && devs(x) === DOS && kept(x) === '1280' && r.devuelto === 11520, `dos abonos ($128) y 10 % de cargo: la tienda se queda $12.80 y vuelven $115.20, ni más ni menos [${devs(x)}]`);
    ok(avisos(U, x) === 'lay_cancelado' && avisos(DUENO, x) === 'biz_apartado' && /\$115\.20/.test(cuerpo(U, x)) && /\$12\.80/.test(cuerpo(DUENO, x)), `a los dos: «${cuerpo(U, x)}» | «${cuerpo(DUENO, x)}»`); const r2 = await cx(M, x); await barre(x); ok(!r2.ok && devs(x) === DOS && avisos(U, x) === 'lay_cancelado', 'dos veces: nada más'); }
  { const x = plan({ tarde: 15 }); await Promise.all([cx(M, x), cx(M, x), M.P.cancelarPlan({ numero: x.num, negocio: BIZ }, 'business', DUENO), M.P.repararPlanes(BIZ), M.P.barrerPlanes({ negocio: BIZ })]); await barre(x); ok(devs(x) === DOS && avisos(U, x).split(',').filter((t) => t === 'lay_cancelado').length === 1 && kept(x) === '1280', `la persona, la tienda y el barrido a la vez: una sola vez [${devs(x)}]`); }
  { const x = plan({ app: 0, local: 1 }); const r = await cx(M, x); ok(r.ok && devs(x) === 'deposit 5120 done' && r.tienda === 6400 && /la tienda te devuelve \$64/.test(cuerpo(U, x)), `con un pago hecho en la tienda, cada parte devuelve lo suyo: «${cuerpo(U, x)}»`); }
  { const x = plan(); await cx(K, x).catch(() => null); ok(deuda(x) === 'open false' && kept(x) === '1280', 'cortado después de cerrar: la deuda quedó con su cargo'); await barre(x); await barre(x); ok(devs(x) === DOS && avisos(U, x) === 'dev_sola' && avisos(DUENO, x) === 'biz_dev_sola', `… el barrido la termina y avisa una vez [${devs(x)}]`); }
  { const x = plan({ app: 0, cap: 100 }); await cx(M, x); ok(/deposit 5760 failed/.test(devs(x)) && deuda(x).startsWith('stuck') && alertas(x) === '1' && !/Te devuelven/.test(cuerpo(U, x)), `Stripe dice que no: «${cuerpo(U, x)}» [${devs(x)}]`); }
  { const x = plan(); disputa(x); await cx(M, x); ok(devs(x) === 'balance1 6400 done' && deuda(x).startsWith('open') && /tu banco/.test(cuerpo(U, x)), `el abono en disputa espera; el otro vuelve: «${cuerpo(U, x)}»`); }
  { const b = tienda('Se fue'), x = plan({ biz: b }); sql(`update businesses set status = 'suspended' where id = '${b}'`); await cx(M, x); ok(devs(x) === 'deposit 6400 done,balance1 6400 done' && kept(x) === '0', `la tienda se fue: vuelve todo, sin cargo [${devs(x)}]`); }
  // La cuota a medio cobrar no es un abono: se suelta (nunca se cobra para devolverla) y no paga cargo. La de los últimos minutos espera, y si entra vuelve entera.
  const vieja = (x) => sql(`update payments set held_at = now() - interval '11 minutes' where operation_id = ${x.op} and status = 'held'`), YA = 'deposit 5760 done';
  for (const [s, que, d] of [['requires_capture', 'una cuota retenida que nadie está pagando se suelta', YA], ['canceled', 'una que ya no se deja cobrar, también', YA], ['succeeded', 'una que Stripe ya había cobrado vuelve entera', YA + ',balance1 6400 done']]) { const x = plan({ app: 0 }); pago(x.op, { kind: 'balance', seq: 1, monto: 6400, sim: s }); vieja(x); const r = await cx(M, x); await barre(x);
    ok(r.ok && devs(x) === d && kept(x) === '640' && deuda(x) === 'done true', `${que} [${devs(x)} · ${pagos(x)} · ${deuda(x)}]`); }
  for (const entra of [false, true]) { const x = plan({ app: 0 }), q = pago(x.op, { kind: 'balance', seq: 1, monto: 6400, sim: entra ? 'succeeded' : 'requires_capture' }), r = await cx(M, x); await M.P.repararPlanes(BIZ);
    ok(r.ok && pagos(x) === 'deposit captured,balance held' && deuda(x).startsWith('open') && /retención de \$64/.test(cuerpo(U, x)), `cancelado al momento, la cuota sigue retenida (puede estar pagándose) y la deuda abierta: «${cuerpo(U, x)}»`);
    if (entra) sql(`update payments set status = 'captured', captured_at = now() where id = ${q}`); else { vieja(x); await M.P.repararPlanes(BIZ); } await barre(x);
    ok(devs(x) === (entra ? YA + ',balance1 6400 done' : YA) && deuda(x) === 'done true' && avisos(U, x) === 'lay_cancelado' + ',pay_refund'.repeat(entra ? 2 : 1), `… ${entra ? 'si entra, vuelve entera' : 'pasados 10 minutos el barrido la suelta y no la cobra'} [${devs(x)} · ${pagos(x)} · ${deuda(x)} · ${avisos(U, x)}]`); }
  { const x = plan(); sql(`update operations set status = 'cancelled', cancelled_at = now() where id = ${x.op}; update layaway_plans set status = 'cancelled', cancelled_at = now(), fee_kept_cents = 0 where id = ${x.plan}`); await Promise.all([M.A.repararApartados(BIZ), M.A.repararApartados(BIZ)]); ok(devs(x) === 'deposit 6400 done,balance1 6400 done', `soltado por la tienda y el proceso cayó: el barrido (dos a la vez) lo devuelve una vez [${devs(x)}]`); }
  for (const [que, st, ost, fin] of [['la tienda no lo tiene', 'pending', 'pending', (x) => M.A.apartadoNegocio(BIZ, x.num, { que: 'no' }, DUENO)], ['cancela antes de empezar', 'pending', 'pending', (x) => M.A.apartadoCliente(U, x.num, { que: 'cancelar' })]]) { const x = plan({ st, ost, app: 0, abono: { base: 'held' } }); await fin(x); ok(devs(x) === 'deposit 6400 done' && alertas(x) === '0' && kept(x) === '0', `${que}: el abono vuelve entero, sin cargo [${devs(x)}]`); }
  { const x = plan({ st: 'pending', ost: 'change_proposed', app: 0, abono: { base: 'held', sim: 'requires_capture' } }); await M.P.repararPlanes(BIZ); ok(pagos(x) === 'deposit held' && deuda(x) === 'ninguna', 'con un cambio propuesto el plan sigue vivo: el barrido no suelta el abono'); }
  { const x = plan({ st: 'paid', app: 4 }); const r = await M.A.apartadoCliente(U, x.num, { que: 'cancelar' }); ok(!r.ok && estado(x) === 'confirmed' && devs(x) === 'ninguna', 'pagado completo: no se cierra dejando su dinero dentro'); }

  console.log('Otra talla de algo «Agotado»');
  { const art = (q) => { const it = sql(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ('${BIZ}', 'shop', '{"es":"Blusa","en":"Blouse"}', '{"es":"","en":""}', 3000, 0, true, 'live', 'qty', 9) returning id`).split('\n')[0]; const v = ['S', 'M'].map((l) => sql(`insert into item_variants (item_id, business_id, label, stock_left) values (${it}, '${BIZ}', '${l}', 5) returning id`).split('\n')[0]); return { it, s: v[0], m: v[1] }; };
    const ago = (a, si) => sql(`update items set sold_out = ${si}, sold_out_until = 'manual', sold_out_at = ${si ? 'now()' : 'null'} where id = ${a.it}`), quedan = (a) => sql(`select stock_left from item_variants where id = ${a.m}`), prop = (x) => sql(`select coalesce(string_agg(status, ','), 'ninguna') from change_proposals where operation_id = ${x.op}`);
    const con = (a, otro = false) => { const x = hold({ p: { sim: 'requires_capture' }, det: { como: 'pagado' } }); x.ln = sql(`update operation_lines set item_id = ${a.it}, variant_id = ${a.s}, variant_label = 'S' where operation_id = ${x.op} returning id`).split('\n')[0]; if (otro) sql(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values (${x.op}, '{"es":"Falda","en":"Skirt"}', 1, 1000, 1000, 0, '[]')`); return x; };
    const ofrece = (a, x) => M.A.apartadoNegocio(BIZ, x.num, { que: 'talla', linea: x.ln, variante: a.m }, DUENO), acepta = (x) => M.A.apartadoCliente(U, x.num, { que: 'otraTalla' });
    let a = art(), x = con(a), r; ago(a, true); r = await ofrece(a, x); ok(!r.ok && /Agotado/.test(r.msg.es) && /Sold out/.test(r.msg.en) && estado(x) === 'pending' && prop(x) === 'ninguna' && pagos(x) === 'full held', `la tienda no la puede ofrecer: «${r.msg?.es}»`);
    ago(a, false); r = await ofrece(a, x); ok(r.ok && prop(x) === 'open', 'sin la marca, sí'); r = await acepta(x); ok(r.ok && estado(x) === 'confirmed' && quedan(a) === '4' && pagos(x) === 'full held', 'y el cliente la acepta');
    for (const otro of [false, true]) { a = art(); x = con(a, otro); await ofrece(a, x); ago(a, true); r = await acepta(x); const dos = await acepta(x); await barre(x);
      ok(!r.ok && /agotado/.test(r.msg.es) && /sold out/.test(r.msg.en) && !dos.ok && prop(x) === 'expired' && quedan(a) === '5' && devs(x) === 'ninguna', `se ofrece, se agota y acepta${otro ? ' (con otro artículo)' : ''}: «${r.msg?.es}»`);
      if (otro) { ok(estado(x) === 'change_proposed' && pagos(x) === 'full held', 'con otro artículo, decide'); r = await M.A.apartadoCliente(U, x.num, { que: 'quitar' }); ok(r.ok && estado(x) === 'confirmed', 'y puede seguir con lo demás'); }
      else ok(estado(x) === 'declined' && pagos(x) === 'full released' && deuda(x) === 'done true' && avisos(U, x) === 'apt_talla,dev_sola' && avisos(DUENO, x) === 'biz_apartado', `era lo único: se cierra y se suelta todo [${pagos(x)} · ${deuda(x)} · ${avisos(U, x)} | ${avisos(DUENO, x)}]`); }
    { a = art(); x = con(a); await ofrece(a, x); const c = await db().connect(); await c.query('begin'); await c.query(`update items set sold_out = true, sold_out_until = 'manual', sold_out_at = now() where id = $1::bigint`, [a.it]); const q = acepta(x); await new Promise((z) => setTimeout(z, 600)); await c.query('commit'); c.release(); r = await q; ok(!r.ok && estado(x) === 'declined' && pagos(x) === 'full released' && quedan(a) === '5', 'la tienda lo marca mientras el cliente acepta: gana la marca'); }
    { a = art(); x = con(a); await ofrece(a, x); sql(`update item_variants set stock_left = 0 where id = ${a.m}`); r = await acepta(x); ok(!r.ok && /ya se acabó/.test(r.msg.es) && estado(x) === 'declined' && pagos(x) === 'full released', `la talla se acabó sola: igual «${r.msg?.es}»`); }
  }

  console.log('Pagar una cuota mientras el plan se cierra');
  tarjeta(TU); const PM = sql(`select stripe_pm_id from payment_methods where user_id = '${U}' limit 1`) || 'pm_sim_visa_4242'; sql(`insert into delivery_settings (business_id, pay_card) values ('${BIZ}', true) on conflict (business_id) do update set pay_card = true; insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${BIZ}', 'acct_sim_st_${BIZ}', 'enabled', true, true, true) on conflict do nothing`);
  { const x = plan({ app: 0 }), r = await M.P.pagarCuota(U, x.num, PM); ok(r.ok && pagos(x) === 'deposit captured,balance captured', `la cuota se paga ${r.ok ? '' : r.msg.es}`); }
  let cobrada = 0, negada = 0;
  for (let i = 0; i < 8; i++) { const x = plan({ app: 0 }), cierra = () => cx(M, x), paga = () => M.P.pagarCuota(U, x.num, PM); const [a, b] = await Promise.all(i % 2 ? [cierra(), paga()] : [paga(), cierra()].reverse()); if (!a.ok) await cierra(); await barre(x);
    const nl = sql(`select coalesce(sum(cobro_queda(id)), 0) from payments where operation_id = ${x.op} and status <> 'released'`), viva = sql(`select count(*) from payments where operation_id = ${x.op} and status = 'held'`), k = kept(x), cerr = sql(`select status from layaway_plans where id = ${x.plan}`); if (b.ok) cobrada++; else negada++;
    if (!(cerr === 'cancelled' && nl === k && viva === '0')) ok(false, `vuelta ${i}: queda ${nl} y el cargo es ${k} (${cerr}, ${pagos(x)}, ${devs(x)})`); }
  ok(true, `8 vueltas a la vez: el plan cerrado no se queda con ninguna cuota de más (${cobrada} pagadas antes del cierre, ${negada} negadas)`);
  { const c = await db().connect(), x = plan({ app: 0 }); await c.query('begin'); await c.query(`select 1 from layaway_plans where id = $1::bigint for update`, [x.plan]); const q = M.P.pagarCuota(U, x.num, PM); await new Promise((r) => setTimeout(r, 700)); await c.query(`update layaway_plans set status = 'cancelled', cancelled_at = now() where id = $1::bigint`, [x.plan]); await c.query('commit'); c.release(); const r = await q; ok(!r.ok && pagos(x) === 'deposit captured', `el plan se cierra mientras el pago espera el candado: no se cobra («${r.ok ? '' : r.msg.es}»)`); }

  console.log(`\n${n - fallas.length} de ${n} comprobaciones: lo de la tienda vuelve solo`); for (const f of fallas) console.log('  ✗', f.slice(0, 300)); await db().end?.(); process.exit(fallas.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
