// Seguridad · S-126 (24 dic) · Quien cancela sin costo un viaje o una mesa de noche, o dice «No me sirve», recupera todo aunque la pasarela no conteste en ese momento: una sola vez, el importe exacto,
//   con un aviso a cada parte; el equipo se entera si se agotan los intentos. Cancelar con costo sigue igual.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/sin-costo-vuelve-solo.cjs   (servidor real contra la base, pasarela simulada)
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const uno = (q) => sql(q).split('\n')[0], num = (l) => `${l}-${9e7 + Math.floor(Math.random() * 9e6)}`;
(async () => {
  const DB = cargarApp('apps/web/lib/db.ts'), PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': DB }), P = PAS.pasarela, L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': DB, 'apps/web/lib/pagos/pasarela.ts': PAS }); // la misma pasarela para todos: se la puede callar
  const VJ = L('viajes'), VS = L('viajes-salidas'), NO = L('noche-reservas'), D = L('devolucion-sola'), CO = L('cobros');
  const persona = (nom) => uno(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`), U = persona('Yari');
  const lugar = (de, nom) => { const id = negocioSinDueno(de, nom).id, d = persona('Duena'); sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${id}', '${d}', 'owner', 'Duena', 'active') on conflict do nothing;
    insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ('${id}', 'acct_sim_${id}', 'enabled', true, true, true) on conflict do nothing`); return { id, d }; };
  const BV = lugar('van-express-nyc', 'Vuelve Viaje'), BN = lugar('la-terraza-night', 'Vuelve Noche');
  const art = (b, x) => uno(`insert into items (business_id, name, price_cents) values ('${b.id}', '{"es":"${x}","en":"${x}"}'::jsonb, 0) returning id`), SV = art(BV, 'Asiento'), SN = art(BN, 'Mesa');
  const RUN = uno(`insert into trip_runs (business_id, city_id, item_id, run_at, seats_total) values ('${BV.id}', 'hzl', ${SV}, now() + interval '30 hours', 40) returning id`);
  // El libro lo tiene retenido; en Stripe ya está cobrado (salio) o todavía no.
  const cobro = (x, b, kind, cts, salio) => { const pi = `pi_sim_scv-${x.id}`; Object.assign(x, { pi, cts, b, idem: `sal-${x.num}` });
    sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method) values ('${pi}', ${cts}, 0, 'acct_sim_${b.id}', '${salio ? 'succeeded' : 'requires_capture'}', ${salio ? cts : 0}, 'pm_sim_visa_4242', 'manual');
      insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated) values (${x.id}, '${U}', '${b.id}', 'hzl', '${kind}', 'card', '${pi}', ${cts}, ${cts}, 0, 'held', 'visa', '4242', now(), true);
      update operations set pay_status = 'held' where id = ${x.id}`); return x; };
  const otra = (x, m) => sql(`insert into change_proposals (operation_id, kind, proposed, side, status, respond_by) values (${x.id}, 'time', jsonb_build_object('ymd', to_char(now() + interval '4 days', 'YYYY-MM-DD'), 'm', ${m}), 'business', 'open', now() + interval '1 hour')`);
  const viaje = ({ st = 'confirmed', horas = 30, salio = true } = {}) => { const x = { num: num('V') };
    x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, subtotal_cents, total_cents, pay_mode, client_key, confirmed_at, respond_by)
      values ('${x.num}', 'trip', 'hzl', '${BV.id}', '${U}', '${st}', now() + interval '${horas} hours', 120, '${JSON.stringify({ k: 'asiento', run: RUN, svc: { es: 'Hazleton → Nueva York', en: 'Hazleton → New York' }, svcId: SV, adults: 1, kids: 0, inc: [], from: { es: 'Hazleton', en: 'Hazleton' }, to: { es: 'Nueva York', en: 'New York' }, terms: { feePct: 50, cancelH: 24 } })}'::jsonb, 1, 6000, 6000, 'app', gen_random_uuid(), ${st === 'confirmed' ? "now() - interval '3 hours'" : 'null'}, now() + interval '1 hour') returning id`);
    sql(`insert into run_seats (operation_id, run_id, seats) values (${x.id}, ${RUN}, 1)`); if (st === 'change_proposed') otra(x, 600); return cobro(x, BV, 'full', 6000, salio); };
  const mesa = ({ st = 'confirmed', cut = 100000, salio = true } = {}) => { const x = { num: num('N') };
    x.id = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, party_size, night_date, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, confirmed_at, respond_by)
      values ('${x.num}', 'night', 'hzl', '${BN.id}', '${U}', '${st}', now() + interval '2 days', 60, '${JSON.stringify({ k: 'mesa', item: SN, svc: { es: 'Mesa', en: 'Table' }, arrive: 600, occ: null, door_cents: null, list_until: null, cover_cents: 0, after: null, min_cents: 12000, hr: false, edad: 21, hold: 30, sms: true, cut, inc: [] })}'::jsonb, 4, (now() at time zone 'America/New_York')::date + 2, 0, 0, 3000, 'app', gen_random_uuid(), ${st === 'confirmed' ? 'now()' : 'null'}, now() + interval '1 hour') returning id`);
    if (st === 'change_proposed') otra(x, 660); return cobro(x, BN, 'deposit', 3000, salio); };
  const est = (x) => uno(`select status from operations where id = ${x.id}`), pago = (x) => uno(`select status || '|' || refunded_cents from payments where operation_id = ${x.id}`), sim = (x) => uno(`select refunded_cents from sim_intents where id = '${x.pi}'`);
  const devs = (x) => sql(`select coalesce(string_agg(r.idem_key || ' ' || r.amount_cents || ' ' || r.status, ',' order by r.id), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.id}`), deuda = (x) => sql(`select coalesce(string_agg(status || ' ' || (told_at is not null), ','), 'ninguna') from refund_dues where operation_id = ${x.id}`);
  const avisos = (u, x) => sql(`select coalesce(string_agg(tpl, ',' order by id), '') from notifications where user_id = '${u}' and ref_id = '${x.num}'`), cuerpos = (u, x) => sql(`select coalesce(string_agg(body, ' / ' order by id), '') from notifications where user_id = '${u}' and ref_id = '${x.num}'`);
  const alerta = (x) => sql(`select coalesce(string_agg(coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), 'abierta'), ','), 'ninguna') from money_alerts a where a.kind = 'refund_stuck' and a.subject_id in (select 'deuda:' || id from refund_dues where operation_id = ${x.id})`);
  const vuelta = async (x) => { sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${x.id}`); await D.barrerDeudas(x.num); };
  const lib0 = P.liberar.bind(P), dev0 = P.devolver.bind(P), callaLib = (si) => { P.liberar = si ? async () => ({ ok: false, codigo: 'red' }) : lib0; }, callaDev = (si) => { P.devolver = si ? async () => ({ ok: false, codigo: 'red' }) : dev0; };
  const CASOS = [
    ['viaje · cancelar a tiempo', viaje, (x) => VJ.viajeCliente(U, x.num, 'cancelar', 0), 'viaje_cx', 'biz_viaje_cx'],
    ['viaje · cancelar la solicitud', () => viaje({ st: 'pending' }), (x) => VJ.viajeCliente(U, x.num, 'cancelar', 0), 'viaje_cx', 'biz_viaje_cx'],
    ['viaje · «No me sirve»', () => viaje({ st: 'change_proposed' }), (x) => VJ.viajeCliente(U, x.num, 'nogracias'), 'dev_sola', ''],
    ['noche · cancelar a tiempo', mesa, (x) => NO.nocheCliente(U, x.num, 'cancelar', 0), 'noche_cx', 'biz_noche_cx'],
    ['noche · cancelar la solicitud', () => mesa({ st: 'pending' }), (x) => NO.nocheCliente(U, x.num, 'cancelar', 0), 'noche_cx', 'biz_noche_cx'],
    ['noche · «No me sirve»', () => mesa({ st: 'change_proposed' }), (x) => NO.nocheCliente(U, x.num, 'nogracias'), 'dev_sola', 'biz_noche_alt_no'],
  ];
  const barreViajes = (x) => { sql(`update operations set cancelled_at = now() - interval '6 minutes' where id = ${x.id}`); return VS.barrerSalidasViaje({ cliente: async () => {}, negocio: async () => {} }); };
  try {
    for (const [que, nace, pasa, tpl, biz] of CASOS) {
      console.log(que);
      const x = nace(), sirve = /sirve/.test(que), todo = `refunded|${x.cts}`; callaLib(true); let r = await pasa(x);
      if (sirve) ok(r.soltada?.e === 'retenida', '… y la pantalla lo sabe');
      ok(r.ok && est(x) === 'cancelled' && pago(x) === 'held|0' && devs(x) === 'ninguna' && deuda(x).startsWith('open'), `la pasarela no contesta: queda cancelada y lo que vuelve, anotado (${deuda(x)})`);
      ok(avisos(U, x) === tpl && avisos(x.b.d, x) === biz && /todavía no se soltó/.test(cuerpos(U, x)) && !/devolvimos|se suelta de/.test(cuerpos(U, x)), `… el aviso no promete lo que no pasó: «${cuerpos(U, x)}»`);
      await vuelta(x); ok(pago(x) === 'held|0' && deuda(x) === 'open true', '… sigue sin contestar: sigue anotada, sin repetir avisos');
      callaLib(false); callaDev(true); await vuelta(x); ok(sim(x) === '0' && /pending$/.test(devs(x)) && deuda(x) === 'open true', '… ya se sabe que se había cobrado, y la devolución no contesta: pedida una vez');
      await vuelta(x); ok(devs(x).split(',').length === 1, '… otra vuelta no pide otra'); callaDev(false);
      await CO.ejecutarDevolucionPago(uno(`select r.id from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.id}`), { barrido: true });
      await Promise.all([vuelta(x), vuelta(x), pasa(x).catch(() => null), x.b === BV ? barreViajes(x) : null, CO.repararPagos(x.b.id)]); await vuelta(x);
      ok(pago(x) === todo && sim(x) === String(x.cts) && devs(x).split(',').length === 1 && deuda(x) === 'done true', `… contesta: vuelve entero, una vez, aunque todo corra a la vez (${devs(x)})`);
      ok(alerta(x) === 'ninguna' && avisos(x.b.d, x) === biz, '… el equipo no recibe nada y el negocio no recibe otro aviso');
      const z = nace(); r = await pasa(z); if (sirve) ok(r.soltada?.e === 'hecha' && r.soltada.monto === z.cts, 'ya cobrado: la pantalla dice lo devuelto, no «se liberó»');
      ok(r.ok && pago(z) === todo && deuda(z) === 'done true' && avisos(U, z) === tpl && avisos(z.b.d, z) === biz && /\$\d+/.test(cuerpos(U, z)) && !/[{}]/.test(cuerpos(U, z) + cuerpos(z.b.d, z)), `ya cobrado y la pasarela contesta: vuelve en el momento («${cuerpos(U, z)}»)`);
      const y = nace({ salio: false }); if (y.cts) sql(`update sim_intents set status = 'requires_capture', captured_cents = 0 where id = '${y.pi}'`);
      r = await pasa(y); ok(r.ok && pago(y) === 'released|0' && devs(y) === 'ninguna' && deuda(y) === 'done true' && avisos(U, y) === tpl && !r.soltada, 'solo retenido: se suelta, sin devolución');
    }

    console.log('Si la pasarela nunca contesta');
    for (const [que, nace, pasa] of [CASOS[0], CASOS[3]]) {
      const x = nace(); callaLib(true); await pasa(x); for (let i = 0; i < 12; i++) await vuelta(x);
      ok(alerta(x) === 'abierta' && deuda(x) === 'open true' && pago(x) === 'held|0', `${que}: agotados los intentos, el equipo tiene su alerta y se sigue intentando`);
      callaLib(false); await vuelta(x); ok(pago(x) === `refunded|${x.cts}` && devs(x).split(',').length === 1 && deuda(x) === 'done true' && alerta(x) === 'resuelta_sola', `… cuando contesta vuelve entero y la alerta se cierra (${alerta(x)})`);
    }

    console.log('Lo que no cambia');
    const t = viaje({ horas: 20 }); let r = await VJ.viajeCliente(U, t.num, 'cancelar', 0); ok(!r.ok && est(t) === 'confirmed' && deuda(t) === 'ninguna', 'viaje tarde sin ver el costo: no se cancela ni se anota nada');
    r = await VJ.viajeCliente(U, t.num, 'cancelar', 3000); ok(r.ok && pago(t) === 'partially_refunded|3000' && deuda(t) === 'ninguna', 'viaje tarde: se queda la mitad, como siempre');
    const m = mesa({ cut: -100000 }); sql(`update payments set status = 'captured', captured_at = now() where operation_id = ${m.id}; update operations set pay_status = 'captured' where id = ${m.id}`);
    r = await NO.nocheCliente(U, m.num, 'cancelar', 3000); ok(r.ok && pago(m) === 'captured|0' && deuda(m) === 'ninguna', 'mesa pasada la hora: el depósito se queda, como siempre');
    // El equipo ya lo había devuelto y Stripe no contestó todavía: se dice que va en camino, nunca que no se cobró nada.
    for (const [q, nace, i] of [['viaje', viaje, 0], ['noche', mesa, 3]]) { const e = nace(); sql(`update payments set status = 'captured', captured_at = now() where operation_id = ${e.id}; update operations set pay_status = 'captured' where id = ${e.id}; insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) select id, amount_cents, 'x', 'policy', 'pending', 'scv-${e.id}' from payments where operation_id = ${e.id}`);
      r = await CASOS[i][2](e); ok(r.ok && devs(e).split(',').length === 1 && /va en camino/.test(cuerpos(U, e)) && !/No se cobró nada/.test(cuerpos(U, e)), `${q}: ya lo estaba devolviendo el equipo: «${cuerpos(U, e)}»`); }
    // Con una disputa abierta en el banco no sale por otro lado.
    const g = viaje(); sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_scv_${g.id}', id, operation_id, business_id, 'hzl', 6000, 'needs_response', true from payments where operation_id = ${g.id}`);
    r = await VJ.viajeCliente(U, g.num, 'cancelar', 0); await vuelta(g); ok(r.ok && devs(g) === 'ninguna' && deuda(g) === 'open true', 'con una disputa abierta espera al banco');
  } finally { callaLib(false); callaDev(false); }
  console.log(`\n${n} comprobaciones: sin costo, vuelve solo`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
