// 24 dic · S-82 · Lo que se debe devolver vuelve solo: una vez, el importe exacto, con un aviso a cada parte; el equipo se entera solo si Stripe falla (lib/devolucion-sola.ts, contrato).
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/devolucion-sola.cjs   (servidor real contra la base, pasarela simulada)
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const F = cargarApp('apps/web/lib/citas-flujo.ts'), D = cargarApp('apps/web/lib/devolucion-sola.ts'), CO = cargarApp('apps/web/lib/cobros.ts'), { db } = cargarApp('apps/web/lib/db.ts');
  const persona = (nom) => sql(`insert into users (phone, first_name, phone_verified_at) values ('+1${telLibre()}', '${nom}', now()) returning id`).split('\n')[0];
  const BIZ = negocioSinDueno('barberia-el-primo', 'Se debe').id, U = persona('Rosa'), DUENO = persona('Duena');
  sql(`insert into business_members (business_id, user_id, kind, display_name, status) values ('${BIZ}', '${DUENO}', 'owner', 'Duena', 'active') on conflict do nothing`);
  const pago = (op, { kind = 'deposit', seq = 1, monto = 1000, base = 'held', sim = 'succeeded', cap = monto }) => { const pi = `pi_sim_sd_${op}_${kind}_${seq}`;
    sql(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ('${pi}', ${monto}, 'acct_sim_ts', '${sim}', ${sim === 'succeeded' ? cap : 0}, 'pm_sim_visa_4242')`);
    return sql(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) values (${op}, '${U}', '${BIZ}', 'hzl', '${kind}', ${seq}, 'card', '${pi}', ${monto}, ${monto}, 0, '${base}', 'visa', '4242', now(), ${base === 'captured' ? 'now()' : 'null'}, true) returning id`).split('\n')[0]; };
  // Una cita como la deja la app. `p`: su depósito (null = sin depósito).
  const cita = ({ st = 'pending', vence = "- interval '1 minute'", p = {}, det = '{}', detalle = null } = {}) => {
    const num = 'C-' + sql(`select nextval('operations_appt_seq')`), op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, sent_at, respond_by)
      values ('${num}', 'appointment', 'hzl', '${BIZ}', '${U}', '${st}', ${detalle ? `'${detalle}'` : 'null'}, now() + interval '3 days', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}'::jsonb || '${det}'::jsonb, 3000, 3000, ${p ? 1000 : 0}, 0, 0, 'app', gen_random_uuid(), now(), now() ${vence}) returning id`).split('\n')[0];
    if (p) pago(op, p);
    return { num, op, idem: `sal-${num}` };
  };
  const otraHora = (x, vence) => sql(`insert into change_proposals (operation_id, kind, proposed, side, status, respond_by) values (${x.op}, 'time', jsonb_build_object('ymd', to_char(now() + interval '4 days', 'YYYY-MM-DD'), 'm', 600), 'business', 'open', now() ${vence})`);
  const devs = (x) => sql(`select coalesce(string_agg(p.kind || p.seq || ' ' || r.amount_cents || ' ' || r.status, ',' order by p.id, r.id), 'ninguna') from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}`);
  const sim = (x) => sql(`select coalesce(sum(refunded_cents), 0) from sim_intents where id like 'pi_sim_sd_${x.op}_%'`), deuda = (x) => sql(`select status || ' ' || (told_at is not null) from refund_dues where idem_key = '${x.idem}'`);
  const avisos = (u, x) => sql(`select coalesce(string_agg(tpl, ',' order by id), '') from notifications where user_id = '${u}' and ref_id = '${x.num}'`), cuerpo = (u, x) => sql(`select body from notifications where user_id = '${u}' and ref_id = '${x.num}' order by id desc limit 1`);
  const alertas = (x) => sql(`select count(*) from money_alerts a where a.kind in ('hold_stuck', 'refund_stuck', 'refund_failed') and (a.detail::text like '%${x.num}%' or a.subject_id in (select 'cobrada:' || id from payments where operation_id = ${x.op}) or a.subject_id in (select r.id::text from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${x.op}))`);
  const viejo = (x) => sql(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = ${x.op}`), barre = async (x) => { viejo(x); await D.barrerDeudas(x.num); };
  const suelta = async (x, extra = {}) => { const { tx } = cargarApp('apps/web/lib/db.ts'); await tx((c) => D.seDebe(c, { opId: x.op, idem: x.idem, motivo: { es: 'Prueba', en: 'Test' }, por: 'policy', actorId: null, ...extra })); };
  const disputa = (x, st, monto = 1000) => sql(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_sd_${x.op}', id, operation_id, business_id, 'hzl', ${monto}, '${st}', true from payments where operation_id = ${x.op} order by id limit 1`);

  console.log('Las salidas de una cita, con el depósito que Stripe ya había cobrado');
  const salidas = [
    ['la solicitud que venció', () => cita(), (x) => F.vencerCitas({ numero: x.num }), 'cita_exp', 'biz_cita_exp'],
    ['la otra hora que venció', () => { const x = cita({ st: 'change_proposed' }); otraHora(x, "- interval '1 minute'"); return x; }, (x) => F.vencerCitas({ numero: x.num }), 'cita_alt_fin', 'biz_cita_alt_fin'],
    ['el rechazo del negocio', () => cita({ vence: "+ interval '1 hour'" }), (x) => F.citaPaso(BIZ, x.num, 'nopuedo', DUENO), 'cita_no', ''],
    ['«no me sirve la otra hora»', () => { const x = cita({ st: 'change_proposed', vence: "+ interval '1 hour'" }); otraHora(x, "+ interval '1 hour'"); return x; }, (x) => F.citaCliente(U, x.num, 'nogracias'), 'dev_sola', 'biz_cita_alt_fin'],
  ];
  for (const [que, nace, pasa, tpl, biz] of salidas) {
    const x = nace(); await pasa(x);
    ok(devs(x) === 'deposit1 1000 done' && sim(x) === '1000', `${que}: vuelven los $10, enteros`);
    ok(deuda(x) === 'done true' && alertas(x) === '0', '… la deuda queda cerrada y el equipo no recibe nada');
    ok(avisos(U, x) === tpl && avisos(DUENO, x) === biz, `… un aviso a quien pagó (${tpl})${biz ? ' y uno al negocio' : ''}`);
    ok(/\$10/.test(cuerpo(U, x)) && !/Liberamos/.test(cuerpo(U, x)), `… y dice que se devuelve, no que se liberó: «${JSON.parse(cuerpo(U, x).startsWith('{') ? cuerpo(U, x) : JSON.stringify({ es: cuerpo(U, x) })).es}»`);
    ok(!/[{}]/.test(cuerpo(U, x)) && !/[{}]/.test(cuerpo(DUENO, x)), '… sin llaves sin llenar');
    await barre(x); await Promise.all([barre(x), barre(x), pasa(x).catch(() => null)]);
    ok(devs(x) === 'deposit1 1000 done' && sim(x) === '1000' && avisos(U, x) === tpl, '… y no se repite, pase lo que pase después');
  }
  const sg = cita({ detalle: 'seg', det: '{"rubro":"salud"}' }); await F.vencerCitas({ numero: sg.num });
  ok(devs(sg) === 'deposit1 1000 done' && deuda(sg).startsWith('done'), 'Doctores · se liberó la hora sin elegir: si había dinero cobrado, vuelve');

  console.log('Si nunca se cobró');
  const l = cita({ p: { sim: 'requires_capture' } }); await F.vencerCitas({ numero: l.num });
  ok(devs(l) === 'ninguna' && sql(`select status from payments where operation_id = ${l.op}`) === 'released' && avisos(U, l) === 'cita_exp', 'solo se suelta, con un solo aviso');
  ok(/No se cobró nada: la retención de \$10 se suelta/.test(cuerpo(U, l)) && !/devolv/i.test(cuerpo(U, l)), `… con la palabra correcta: ${cuerpo(U, l)}`);
  const s0 = cita({ p: null }); await F.vencerCitas({ numero: s0.num }); ok(avisos(U, s0) === 'cita_exp' && avisos(DUENO, s0) === 'biz_cita_exp' && !/\$/.test(cuerpo(U, s0)) && deuda(s0) === 'done true', 'sin depósito: se avisa a los dos y no se habla de dinero');

  console.log('El proceso se corta a la mitad');
  const a = cita({ st: 'expired' }); await suelta(a); await D.barrerDeudas(a.num); ok(devs(a) === 'ninguna', 'recién abierta, el barrido espera a la petición que la abrió');
  await barre(a); ok(devs(a) === 'deposit1 1000 done' && avisos(U, a) === 'dev_sola' && avisos(DUENO, a) === 'biz_dev_sola' && deuda(a) === 'done true', 'cortada antes de devolver: el barrido devuelve y avisa a los dos');
  const b = cita({ st: 'expired' }); await suelta(b); await D.saldar(b.idem); ok(deuda(b) === 'done false', 'cortada después de devolver y antes de avisar…'); await barre(b); ok(avisos(U, b) === 'dev_sola' && devs(b) === 'deposit1 1000 done', '… el barrido solo avisa');
  const r = cita({ st: 'expired' }); await suelta(r); await CO.repararPagos(BIZ); ok(alertas(r) === '0' && devs(r) === 'ninguna', 'el otro barrido llega primero y ve que Stripe la cobró: no le pide al equipo devolverla'); await barre(r); ok(devs(r) === 'deposit1 1000 done', '… y vuelve sola');
  const v = cita({ st: 'expired' }); await suelta(v); await Promise.all([D.saldar(v.idem), D.saldar(v.idem), D.saldar(v.idem), CO.soltarRetencion(v.op, CO.SWEEP)]); viejo(v); await D.saldar(v.idem); ok(devs(v) === 'deposit1 1000 done' && sim(v) === '1000', 'cuatro a la vez: una sola devolución');
  const sin = cita({ st: 'expired' }); await CO.soltarRetencion(sin.op, CO.SWEEP); ok(Number(alertas(sin)) >= 1, 'sin deuda escrita, la alerta del equipo sigue saliendo como siempre');

  console.log('Varios cobros');
  const m = cita({ st: 'expired', p: null }); pago(m.op, { kind: 'full', monto: 5000, base: 'captured' }); pago(m.op, { kind: 'extra', seq: 1, monto: 700, base: 'captured' }); pago(m.op, { kind: 'extra', seq: 2, monto: 300, base: 'captured' });
  await suelta(m, { seQueda: 1250 }); await D.saldar(m.idem); ok(devs(m) === 'full1 3750 done,extra1 700 done,extra2 300 done' && deuda(m).startsWith('done'), 'vuelve todo menos los $12.50 que se quedan, que salen del cobro más viejo');
  const q = cita({ st: 'expired', p: null }); pago(q.op, { kind: 'rental', monto: 4000, base: 'captured' }); pago(q.op, { kind: 'security', monto: 9000, base: 'captured' });
  await suelta(q, { kinds: ['rental'] }); await D.saldar(q.idem); ok(devs(q) === 'rental1 4000 done', 'con `kinds` solo vuelven esos: la garantía no se toca');
  const e = cita({ st: 'expired', p: null }); pago(e.op, { kind: 'deposit', base: 'captured' }); const ex = pago(e.op, { kind: 'extra', monto: 500, base: 'held', sim: 'requires_capture' });
  await suelta(e); await D.saldar(e.idem); ok(devs(e) === 'deposit1 1000 done' && deuda(e).startsWith('open'), 'un extra todavía retenido deja la deuda abierta'); sql(`update payments set status = 'released', released_at = now() where id = ${ex}`); viejo(e); await D.saldar(e.idem); ok(deuda(e).startsWith('done'), '… y se cierra cuando se suelta');
  const k = cita({ st: 'expired', p: { sim: 'requires_capture' } }); await suelta(k, { seQueda: 400 }); await D.saldar(k.idem); ok(sql(`select status from payments where operation_id = ${k.op}`) === 'held' && deuda(k).startsWith('open'), 'con algo que se queda y sin cobrar todavía, no se suelta a ciegas');

  console.log('El banco y Stripe');
  const d = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(d); disputa(d, 'needs_response'); const Rd = await D.saldar(d.idem); ok(Rd[0].e === 'disputada' && /en disputa con tu banco/.test(D.dineroCliente(Rd).es) && devs(d) === 'ninguna' && deuda(d).startsWith('open') && alertas(d) === '0', 'con una disputa abierta, espera');
  sql(`update disputes set status = 'won' where operation_id = ${d.op}`); viejo(d); await D.saldar(d.idem); ok(devs(d) === 'deposit1 1000 done', '… y si el negocio la gana, vuelve');
  { // La disputa entra entre anotar la devolución y mandarla: no sale, y no cuenta como un «no» de Stripe. Ganada, vuelve sola.
    const j = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(j); const pj = sql(`select id from payments where operation_id = ${j.op}`);
    const rj = sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${pj}, 1000, 'Prueba', 'policy', 'pending', '${j.idem}-p${pj}') returning id`).split('\n')[0];
    disputa(j, 'needs_response'); await CO.ejecutarDevolucionPago(rj, { nadieMira: true }); const R = await D.saldar(j.idem);
    ok(R[0].e === 'disputada' && deuda(j).startsWith('open') && sim(j) === '0', 'anotada y sin mandar cuando entró la disputa: la deuda sigue abierta');
    sql(`update disputes set status = 'won' where operation_id = ${j.op}`); viejo(j); await D.saldar(j.idem); viejo(j); await D.saldar(j.idem); ok(sim(j) === '1000' && deuda(j).startsWith('done'), '… y ganada, vuelve sola una vez');
    ok(sql(`select string_agg(n.action, ',') from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'refund_stuck' and a.subject_id = '${rj}'`) === 'resuelta_sola', '… y la alerta del equipo se cierra sola');
    // Otro la mandó justo antes: la disputa no la da por fallida (si no, volvería dos veces).
    const y = cita({ st: 'expired', p: { base: 'captured' } }), py = sql(`select id from payments where operation_id = ${y.op}`), ry = sql(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key) values (${py}, 1000, 'Prueba', 'policy', 'pending', 'sd-y-${y.op}') returning id`).split('\n')[0]; sql(`update refunds set sent_at = now(), gateway_ref = 'refunds:' || id where id = ${ry}`);
    const f1 = await CO.fallarDevolucionPago({ id: ry, amt: 1000, idem: `sd-y-${y.op}`, biz: null, city: 'hzl' }, 'charge_disputed', null, false, true), f2 = await cargarApp('apps/web/lib/boletos-despues.ts').fallarDevolucionBoletos(ry, 'charge_disputed', true); ok(!f1 && !f2 && sql(`select status from refunds where id = ${ry}`) === 'pending', 'la que otro ya mandó no se da por fallida'); }
  const wc = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(wc); const { registrarDisputa } = cargarApp('apps/web/lib/disputas.ts'), dp = { stripeId: `dp_wc_${wc.op}`, pi: `pi_sim_sd_${wc.op}_deposit_1`, amount: 1000, reason: 'general', dueBy: null, simulated: true };
  await registrarDisputa({ ...dp, status: 'warning_needs_response' }); await D.saldar(wc.idem); ok(devs(wc) === 'ninguna', 'una consulta del banco también espera'); await registrarDisputa({ ...dp, status: 'warning_closed' }); viejo(wc); await D.saldar(wc.idem); ok(devs(wc) === 'deposit1 1000 done', '… y cerrada sin contracargo, el dinero vuelve');
  const g = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(g); disputa(g, 'lost', 600); await D.saldar(g.idem); ok(devs(g) === 'deposit1 400 done' && deuda(g).startsWith('done'), 'el banco ya devolvió $6: vuelven solo los $4 que faltan');
  const c0 = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(c0); disputa(c0, 'accepted'); await D.saldar(c0.idem); ok(devs(c0) === 'ninguna' && deuda(c0).startsWith('done'), 'el banco lo devolvió todo: no se manda dos veces');
  const f = cita({ st: 'expired', p: { base: 'captured', cap: 300 } }); await suelta(f); await D.saldar(f.idem);
  ok(/deposit1 1000 failed/.test(devs(f)) && deuda(f).startsWith('stuck') && alertas(f) === '1', 'Stripe dice que no: la deuda queda sin cerrar y el equipo recibe una alerta'); await barre(f); await barre(f); ok(alertas(f) === '1' && devs(f).split(',').length === 1, '… una sola, y no insiste por su cuenta');
  sql(`update sim_intents set captured_cents = 1000 where id like 'pi_sim_sd_${f.op}_%'`); const rr = await CO.devolverPago({ paymentId: sql(`select id from payments where operation_id = ${f.op}`), centavos: 1000, por: 'policy', actorId: null, motivo: 'Otra vez', idem: `mano-${f.num}` }); viejo(f); await D.saldar(f.idem); ok(rr.ok && deuda(f).startsWith('done') && sim(f) === '1000', '… cuando el dinero vuelve de verdad, se cierra');
  const ff = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(ff); await D.saldar(ff.idem); await CO.devolucionFallidaEnStripe(sql(`select r.stripe_refund_id from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${ff.op}`), 'expired_or_canceled_card', 1000);
  ok(deuda(ff).startsWith('stuck') && alertas(ff) === '1', 'hecha y Stripe la da por fallida días después: la deuda se reabre y el equipo lo sabe'); viejo(ff); await D.saldar(ff.idem); ok(deuda(ff).startsWith('stuck'), '… y no se da por saldada sola');
  const z = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(z); process.env.TOLATINO_SIM_DEVOLVER = 'caida'; const R1 = await D.saldar(z.idem); delete process.env.TOLATINO_SIM_DEVOLVER;
  ok(R1[0].e === 'en_camino' && deuda(z).startsWith('open') && sim(z) === '0', 'Stripe no contesta: va en camino y la deuda sigue abierta'); await CO.ejecutarDevolucionPago(sql(`select r.id from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${z.op}`)); viejo(z); await D.saldar(z.idem); ok(devs(z) === 'deposit1 1000 done' && deuda(z).startsWith('done') && sim(z) === '1000', '… y se cierra cuando llega, una sola vez');
  const w = cita({ st: 'expired', p: { base: 'captured' } }); await suelta(w); process.env.TOLATINO_SIM_DEVOLVER = 'caida'; await CO.devolverPago({ paymentId: sql(`select id from payments where operation_id = ${w.op}`), centavos: 400, por: 'business', actorId: null, motivo: 'Otra', idem: `otra-${w.num}` }); delete process.env.TOLATINO_SIM_DEVOLVER; await D.saldar(w.idem);
  ok(devs(w) === 'deposit1 400 pending' && deuda(w).startsWith('open') && alertas(w) === '0', 'con otra devolución en camino, espera sin alarmar'); await CO.ejecutarDevolucionPago(sql(`select r.id from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${w.op}`)); viejo(w); await D.saldar(w.idem); ok(devs(w) === 'deposit1 400 done,deposit1 600 done' && sim(w) === '1000', '… y después vuelve solo lo que falta');
  console.log(`\n${n} comprobaciones: lo que se debe vuelve solo`); await db().end?.(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
