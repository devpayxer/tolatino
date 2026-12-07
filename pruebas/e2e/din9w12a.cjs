// 5 dic (9w-12a, LAUNCH «→ 9w-12») · El cierre del dinero del repartidor independiente, de punta a punta contra la base de pruebas con los archivos REALES de
// apps/web (lib/repartidor-dinero.ts, la consulta a la pasarela y su simulador, dinero-alertas, devolucion-consulta, pagos-banco; montaje en
// pruebas/lib/repartidor-dinero.cjs). TODO corre en UNA transacción que se deshace al final: la base queda como estaba. «Pasado un día» se escribe con los
// triggers apagados solo en esa sentencia (atrasar): la prueba mueve el reloj, no las reglas.
//   1 · El lunes con el monto de la base (5808): el servidor pide 0 y la base pone lo disponible bajo el candado del saldo; sin saldo no nace el pago.
//   2 · Un «no» definitivo de Stripe al mandar el pago (5804): queda fallido, el dinero vuelve al saldo una vez, aviso y alerta; nada sale.
//   3 · Sin saldo en la plataforma: sigue creado, la llave vuelve a valer una vez por hora (otra llave) y sale con ella; una sola transferencia.
//   4 · payout.failed después de paid (5801): el pago queda fallido, el dinero vuelve, la transferencia se revierte; un paid tarde no lo cambia.
//   5 · El pago pasada la llave (5780): no se manda otra vez con ella; se le pregunta a Stripe: la transferencia hallada se anota, el payout que nunca llegó
//       sale con otra llave (una sola transferencia); el payout hallado deja el pago en camino; la alerta se cierra sola.
//   6 · La retención de un tramo sin respuesta (5811): pasada la llave no se manda otra vez; la consulta la cierra (no llegó → fallida; retenida → queda
//       retenida, o se suelta si el tramo ya no tiene repartidor).
//   7 · La devolución de un tramo pasada la llave: hecha en Stripe → hecha una vez; no llegó → otra llave; «Resolver a mano» espera 10 minutos tras un envío,
//       le pregunta a Stripe antes y después nunca se vuelve a mandar.
//   8 · La reversión de un pago fallido pasada la llave: no llegó → otra llave y sale; el dinero queda disponible.
//   9 · La red del asiento (6020 m3) no vuelve a tomar lo que falló hace poco; el viaje cobrado de un tramo cancelado (6024) no va solo al libro: alerta.
//  10 · La alerta que se cerró sola se reabre si vuelve a fallar (6020 m2); lo que el equipo resolvió, no.
//  11 · El tramo existe (5777, 5858): un cobro o un asiento de un tramo que no existe no entra.
//  12 · La transferencia salió y Stripe rechaza el payout (5804): fallido, la transferencia se revierte en el acto y el dinero vuelve a estar disponible.
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12a.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
const M = require('../lib/repartidor-dinero.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const SIMS = ['TOLATINO_SIM_PAGO_REPARTIDOR', 'TOLATINO_SIM_DEVOLVER', 'TOLATINO_SIM_CONSULTA'];

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  // El reloj: solo esa sentencia sin triggers (las reglas de la base no dejan mover sent_at ni created_at, y está bien).
  // (Si la sentencia falla, deshacer el savepoint deshace también el «set local».)
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));
  const tramoReal = (o) => M.tramo((t) => suelta(t), v1, o), aEstado = (id, e, d) => M.estadoTramo((t) => suelta(t), v1, id, e, d);
  const ultimaNota = async (kind, sujeto) => (await v1(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult, a.id::text
      from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto])) ?? { ult: undefined, id: null };
  const t0 = Date.now();
  try {
    for (const k of SIMS) delete process.env[k];
    const { RD, P, avisados, alertas } = M.montar(B);
    const { llaveDe } = M.montar(B).cobros;   // la regla REAL de la llave que vuelve a valer (lib/cobros.ts)
    await M.encender(v1);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    const EQ = { origen: 'equipo', staff: ADM };
    const cli = await M.cliente(v1, 'Cliente');
    const base = (Date.now() % 1_000_000_000) * 1000 + 7000;
    let nLeg = 0;
    // Un viaje entregado y cobrado (lo del repartidor en su libro, si `asentar`).
    const ganar = async (drv, metros, asentar = true) => {
      const leg = base + (nLeg++), q = await M.cotizacion(v1, metros);
      await tramoReal({ id: leg, cliente: cli, estado: 'accepted', drv });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `g-${leg}`, cotizacion: q.id });
      if (!r.ok) throw new Error(`no se retuvo el tramo ${leg}: ${JSON.stringify(r)}`);
      const c = await RD.cobrarTramo(r.cobro, drv);
      if (!c.ok) throw new Error(`no se cobró el tramo ${leg}: ${JSON.stringify(c)}`);
      await aEstado(leg, 'delivered', drv);
      if (asentar) await RD.asentarEntrega(leg);
      return { leg, cobro: r.cobro, q };
    };
    const D = {};
    for (const n of ['Ana', 'Beto', 'Ciro', 'Dora', 'Eli', 'Fer']) D[n] = await M.repartidor(v1, RD, n);
    const acct = async (u) => (await v1(`select stripe_account_id as a from driver_stripe_accounts where user_id = $1::uuid`, [u])).a;

    console.log('1 · El lunes con el monto de la base (5808)');
    const viajes = {};
    for (const [i, n] of ['Ana', 'Beto', 'Ciro', 'Dora', 'Eli'].entries()) viajes[n] = await ganar(D[n], 1500 + i * 700);
    const disp = {};
    for (const n of Object.keys(viajes)) disp[n] = (await RD.miSaldo(D[n])).disponible;
    // 7 dic · La semana que paga el barrido (RD.semanaAPagar): con la semana en curso, el barrido de los lunes pagaba otra vez (guardián semanaDePagoEnPruebas).
    const semana = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana, forzar: true });
    const pago = {};
    for (const n of Object.keys(viajes)) pago[n] = await v1(`select id::text, amount_cents as m, status from driver_payouts where user_id = $1::uuid and kind = 'weekly' and week = $2`, [D[n], semana]);
    ok(Object.keys(viajes).every((n) => pago[n] && pago[n].m === disp[n] && disp[n] > 0), `cada pago del lunes por lo disponible que puso la base (el servidor pide 0): ${Object.keys(viajes).map((n) => `${disp[n]}/${pago[n]?.m}`).join(', ')}`);
    ok((await RD.miSaldo(D.Ana)).disponible === 0, 'y ese dinero ya no está disponible para «Cobrar ahora»');
    const ins = await suelta(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key) values ($1::uuid, null, 'weekly', '2001-W01', 999999, null, 'weekly:' || $1 || ':2001-W01')`, [D.Fer]);
    ok(ins.rowCount === 0, 'sin saldo, el lunes no nace aunque el servidor pida $9,999.99 (la base pone el monto y no deja el pago en cero)');

    console.log('2 · Un «no» definitivo de Stripe al mandar el pago (5804)');
    process.env.TOLATINO_SIM_PAGO_REPARTIDOR = 'rechazado';
    await RD.ejecutarPago(pago.Beto.id);
    delete process.env.TOLATINO_SIM_PAGO_REPARTIDOR;
    const b2 = await v1(`select status, failure_code, transfer_id from driver_payouts where id = $1`, [pago.Beto.id]);
    ok(['failed', 'reversed'].includes(b2.status) && b2.failure_code === 'account_invalid' && !b2.transfer_id, `el pago rechazado no se queda «creado»: ${b2.status} (${b2.failure_code})`);
    ok((await v1(`select count(*)::int as n from driver_ledger where payout_id = $1 and kind = 'payout_failed'`, [pago.Beto.id])).n === 1 && (await RD.miSaldo(D.Beto)).disponible === disp.Beto,
      'el dinero vuelve a su saldo, una vez, y está disponible');
    await RD.ejecutarPago(pago.Beto.id); await RD.pagoFallido(pago.Beto.id);
    ok((await v1(`select count(*)::int as n from driver_ledger where payout_id = $1`, [pago.Beto.id])).n === 2 && (await RD.miSaldo(D.Beto)).disponible === disp.Beto, 'mandarlo o avisarlo otra vez no lo devuelve dos veces');
    ok(!(await v1(`select count(*)::int as n from sim_transfers where destination = $1`, [await acct(D.Beto)])).n, 'y nada salió en el simulador');
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === D.Beto).length === 1 && (await ultimaNota('payout_failed', `driver_payouts:${pago.Beto.id}`)).id, 'la persona recibe «Tu pago no llegó», una vez, y el equipo su alerta');

    console.log('3 · Sin saldo en la plataforma: otra llave, una vez por hora');
    process.env.TOLATINO_SIM_PAGO_REPARTIDOR = 'sin_saldo';
    await RD.ejecutarPago(pago.Ciro.id); await RD.ejecutarPago(pago.Ciro.id);
    const c3 = await v1(`select status, failure_code, key_n, attempts from driver_payouts where id = $1`, [pago.Ciro.id]);
    ok(c3.status === 'created' && c3.failure_code === 'balance_insufficient' && c3.key_n === 0 && c3.attempts === 2, `sigue creado y con la misma llave antes de la hora (${c3.status}, llave ${c3.key_n}, ${c3.attempts} intentos)`);
    ok(/una vez por ventana/.test(await falla(`update driver_payouts set key_n = key_n + 1, key_from = now() where id = $1`, [pago.Ciro.id]) ?? ''), 'la base no deja otra llave antes de la hora');
    await atrasar(`update driver_payouts set sent_at = sent_at - interval '2 hours' where id = $1`, [pago.Ciro.id]);
    await RD.ejecutarPago(pago.Ciro.id);
    ok((await v1(`select key_n from driver_payouts where id = $1`, [pago.Ciro.id])).key_n === 1, 'pasada la hora, otra llave (la de Stripe guardó el «no»)');
    delete process.env.TOLATINO_SIM_PAGO_REPARTIDOR;
    await RD.ejecutarPago(pago.Ciro.id);
    const c3b = await v1(`select status, transfer_id, payout_id from driver_payouts where id = $1`, [pago.Ciro.id]);
    ok(c3b.status === 'in_transit' && c3b.transfer_id === `tr_sim_${llaveDe(`drvpay-${pago.Ciro.id}`, 1)}` && c3b.payout_id === `po_sim_${llaveDe(`drvpo-${pago.Ciro.id}`, 1)}`,
      `con saldo, sale con la llave nueva (${c3b.status}, ${c3b.transfer_id})`);
    ok((await v1(`select count(*)::int as n from sim_transfers where destination = $1`, [await acct(D.Ciro)])).n === 1, 'una sola transferencia en el simulador');

    console.log('4 · payout.failed después de paid (5801)');
    await RD.ejecutarPago(pago.Ana.id);
    const poA = (await v1(`select payout_id from driver_payouts where id = $1`, [pago.Ana.id])).payout_id;
    await RD.simResultadoPago(poA, 'paid');
    ok((await v1(`select status from driver_payouts where id = $1`, [pago.Ana.id])).status === 'paid', 'el banco lo da por pagado');
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    ok(await RD.simResultadoPago(poA, 'failed'), 'días después el banco lo devuelve (payout.failed por el camino del webhook)');
    await RD.pagoFallido(pago.Ana.id);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const a4 = await v1(`select d.status, (select p.status from payouts p where p.stripe_payout_id = d.payout_id) as banco from driver_payouts d where d.id = $1`, [pago.Ana.id]);
    ok(a4.status === 'failed' && a4.banco === 'failed', `«pagado» pasa a fallido en el pago y en el libro de pagos al banco (${a4.status}, ${a4.banco})`);
    ok((await v1(`select count(*)::int as n from driver_ledger where payout_id = $1 and kind = 'payout_failed'`, [pago.Ana.id])).n === 1, 'el dinero vuelve a su libro, una vez');
    const rev = await v1(`select id::text, status, attempts from driver_payout_reversals where payout_id = $1`, [pago.Ana.id]);
    ok(rev?.status === 'pending' && rev.attempts >= 1, `la reversión de su transferencia se intentó y sigue en camino (Stripe no contestó: ${rev?.status})`);
    ok((await RD.miSaldo(D.Ana)).disponible === 0, 'mientras la transferencia no vuelve, ese dinero no se puede cobrar otra vez');
    await RD.simResultadoPago(poA, 'paid');
    ok((await v1(`select status from driver_payouts where id = $1`, [pago.Ana.id])).status === 'failed', 'un «paid» que llega tarde no lo devuelve a pagado');
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === D.Ana).length === 1, 'la persona recibe «Tu pago no llegó», una vez');

    console.log('5 · El pago pasada la llave (5780)');
    const pD = pago.Dora.id, metaD = { driver_payout: pD, driver_user: D.Dora, tl_intencion: `driver_payouts:${pD}` };
    // La transferencia salió y la respuesta se perdió; nadie anotó nada más. Un día después.
    await P.transferir({ centavos: pago.Dora.m, destino: await acct(D.Dora), grupo: `drvpago-${pD}`, idem: `drvpay-${pD}`, meta: metaD });
    await atrasar(`update driver_payouts set sent_at = now() - interval '25 hours', gateway_ref = 'driver_payouts:' || id, attempts = 1, failure_code = 'red' where id = $1`, [pD]);
    await RD.ejecutarPago(pD);
    const d5 = await v1(`select status, transfer_id, payout_id, key_n from driver_payouts where id = $1`, [pD]);
    ok(d5.status === 'created' && d5.transfer_id === `tr_sim_drvpay-${pD}` && !d5.payout_id, `no se manda con la llave vieja: Stripe dice que la transferencia salió y se anota (${d5.transfer_id})`);
    ok((await ultimaNota('transfer_stuck', `driver_payouts:${pD}`)).id, 'con su alerta para el equipo');
    const r5 = await RD.resolverPago(pD, EQ);
    ok(r5.resultado === 'no_hallado' && r5.quedo === 'otra_llave', `el payout nunca llegó a Stripe: la llave vuelve a valer (${r5.resultado}, ${r5.quedo})`);
    await RD.ejecutarPago(pD);
    const d5b = await v1(`select status, payout_id from driver_payouts where id = $1`, [pD]);
    ok(d5b.status === 'in_transit' && d5b.payout_id === `po_sim_${llaveDe(`drvpo-${pD}`, 1)}`, `sale el payout con la llave nueva (${d5b.payout_id})`);
    ok((await v1(`select count(*)::int as n from sim_transfers where destination = $1`, [await acct(D.Dora)])).n === 1, 'y una sola transferencia: la de antes');
    await alertas.cerrarAlertasResueltas();
    ok((await ultimaNota('transfer_stuck', `driver_payouts:${pD}`)).ult === 'resuelta_sola', 'la alerta se cierra sola cuando el pago sale');
    // El payout salió y nadie lo anotó.
    const pE = pago.Eli.id, metaE = { driver_payout: pE, driver_user: D.Eli, tl_intencion: `driver_payouts:${pE}` };
    const tE = await P.transferir({ centavos: pago.Eli.m, destino: await acct(D.Eli), grupo: `drvpago-${pE}`, idem: `drvpay-${pE}`, meta: metaE });
    await P.pagarCuentaRepartidor({ cuenta: await acct(D.Eli), centavos: pago.Eli.m, instante: false, idem: `drvpo-${pE}`, meta: metaE });
    await atrasar(`update driver_payouts set sent_at = now() - interval '25 hours', gateway_ref = 'driver_payouts:' || id, transfer_id = $2, transferred_at = now() - interval '25 hours', attempts = 1, failure_code = 'red' where id = $1`, [pE, tE.id]);
    const r5e = await RD.resolverPago(pE, EQ);
    const e5 = await v1(`select status, payout_id from driver_payouts where id = $1`, [pE]);
    ok(r5e.quedo === 'payout_hallado' && e5.status === 'in_transit' && e5.payout_id === `po_sim_drvpo-${pE}`, `Stripe tiene el payout: el pago queda en camino con él (${r5e.quedo}, ${e5.payout_id})`);
    ok(avisados.filter((a) => a.t === 'drv_pago_enviado' && a.u === D.Eli).length === 1, 'y la persona recibe «Te mandamos …», una vez');
    ok((await v1(`select count(*)::int as n from sim_payouts where destination = $1`, [await acct(D.Eli)])).n === 1, 'sin un segundo payout');

    console.log('6 · La retención de un tramo sin respuesta (5811)');
    const reten = async (pm, estado, k) => {
      const leg = base + 100 + k, q = await M.cotizacion(v1, 2600);
      await tramoReal({ id: leg, cliente: cli, estado });
      await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm, llave: `r6-${leg}`, cotizacion: q.id });
      const c = await v1(`select id::text, status, pi, failure_code from leg_charges where leg_id = $1`, [leg]);
      await atrasar(`update leg_charges set created_at = now() - interval '25 hours' where id = $1`, [c.id]);
      return { leg, q, c };
    };
    const n6 = await reten('pm_sim_visa_0404', 'searching', 0);
    ok(n6.c.status === 'pending' && !n6.c.pi && n6.c.failure_code, `sin respuesta, pendiente (${n6.c.status}, ${n6.c.failure_code})`);
    const n6b = await RD.retenerTramo({ tramo: n6.leg, clase: 'leg', quien: cli, pm: 'pm_sim_visa_0404', llave: `r6-${n6.leg}`, cotizacion: n6.q.id });
    ok(!n6b.ok && /más de un día/.test(n6b.msg?.es ?? '') && !(await v1(`select count(*)::int as n from sim_intents where metadata->>'tl_intencion' = $1`, [`leg_charges:${n6.c.id}`])).n,
      'pasada la llave, el reintento no se manda otra vez (lo revisa el equipo)');
    const q6 = await RD.resolverCobroTramo(n6.c.id, EQ);
    ok(q6.quedo === 'no_llego' && (await v1(`select status, failure_code from leg_charges where id = $1`, [n6.c.id])).failure_code === 'consulta:no_llego', `nunca llegó a Stripe: fallida, nada retenido (${q6.quedo})`);
    const h6 = await reten('pm_sim_visa_0408', 'searching', 1);
    const q6h = await RD.resolverCobroTramo(h6.c.id, EQ);
    const h6c = await v1(`select status, pi from leg_charges where id = $1`, [h6.c.id]);
    ok(q6h.quedo === 'retenida' && h6c.status === 'held' && h6c.pi === `pi_sim_tramo-${h6.c.id}`, `Stripe la retuvo: queda retenida con su intento (${q6h.quedo}, ${h6c.pi})`);
    const s6 = await reten('pm_sim_visa_0408', 'searching', 2);
    await aEstado(s6.leg, 'no_driver');
    const q6s = await RD.resolverCobroTramo(s6.c.id, EQ);
    ok(q6s.quedo === 'soltada' && (await v1(`select status from leg_charges where id = $1`, [s6.c.id])).status === 'released'
      && (await v1(`select status from sim_intents where id = $1`, [`pi_sim_tramo-${s6.c.id}`])).status === 'canceled', `retenida pero el tramo ya no tiene repartidor: se suelta en el acto (${q6s.quedo})`);
    ok((await RD.resolverCobroTramo(h6.c.id, EQ)).quedo === 'ya_no_estaba', 'preguntar otra vez por lo ya cerrado no hace nada');

    console.log('7 · La devolución de un tramo pasada la llave');
    const pi7 = (await v1(`select pi from leg_charges where id = $1`, [viajes.Ana.cobro])).pi;
    const dev = async (k) => {
      process.env.TOLATINO_SIM_DEVOLVER = 'caida';
      const r = await RD.devolverTramo(SA, viajes.Ana.cobro, 100, 'Prueba: el cliente reclamó', `d7${k}-${base}`);
      delete process.env.TOLATINO_SIM_DEVOLVER;
      const id = (await v1(`select id::text from leg_charge_refunds where idem_key = $1`, [`dev-d7${k}-${base}`])).id;
      return { r, id };
    };
    const atrasarDev = (id, q = "created_at = now() - interval '25 hours', sent_at = now() - interval '25 hours', last_sent_at = now() - interval '25 hours'") =>
      atrasar(`update leg_charge_refunds set ${q} where id = $1`, [id]);
    const d7a = await dev('a');
    ok(!d7a.r.ok && (await v1(`select status from leg_charge_refunds where id = $1`, [d7a.id])).status === 'pending', 'Stripe no contesta: la devolución sigue en camino');
    await P.devolver(pi7, 100, `dev-d7a-${base}`, { plataforma: true, meta: { tl_intencion: `leg_charge_refunds:${d7a.id}` } });   // salió; la respuesta se perdió
    await atrasarDev(d7a.id);
    ok(await RD.ejecutarDevolucionTramo(d7a.id) === 'done' && (await v1(`select stripe_refund_id as s from leg_charge_refunds where id = $1`, [d7a.id])).s === `re_sim_dev-d7a-${base}`,
      'pasada la llave, Stripe dice que salió: hecha con la suya');
    ok((await v1(`select count(*)::int as n from sim_refunds where metadata->>'tl_intencion' = $1`, [`leg_charge_refunds:${d7a.id}`])).n === 1, 'una sola devolución en el simulador');
    ok((await ultimaNota('refund_stuck', `leg_charge_refunds:${d7a.id}`)).ult === 'resuelta_sola', 'su alerta se cierra sola');
    const d7b = await dev('b');
    await atrasarDev(d7b.id);
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    const st7b = await RD.ejecutarDevolucionTramo(d7b.id);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    ok(st7b === 'pending' && (await v1(`select key_n from leg_charge_refunds where id = $1`, [d7b.id])).key_n === 1, 'nunca llegó a Stripe: otra llave y se manda otra vez (otra vez sin respuesta)');
    const al7 = (await ultimaNota('refund_stuck', `leg_charge_refunds:${d7b.id}`)).id;
    const m7 = await alertas.notaAlerta(SA, al7, 'resuelta_a_mano', 'Prueba: devuelta por fuera');
    ok(!m7.ok && /10 minutos/.test(m7.msg), `«Resolver a mano» a minutos de un envío, no («${m7.msg}»)`);
    await atrasarDev(d7b.id, "last_sent_at = now() - interval '15 minutes'");
    const m7b = await alertas.notaAlerta(SA, al7, 'resuelta_a_mano', 'Prueba: devuelta por fuera');
    const r7b = await v1(`select manual_at is not null as mano, manual_by::text as quien, status from leg_charge_refunds where id = $1`, [d7b.id]);
    ok(m7b.ok && r7b.mano && r7b.quien === ADM, `después, sí: le preguntó a Stripe (no la tiene) y queda resuelta a mano con quién (${JSON.stringify(m7b)})`);
    ok((await v1(`select count(*)::int as n from gateway_checks where subject_kind = 'leg_charge_refunds' and subject_id = $1 and origin = 'equipo'`, [d7b.id])).n >= 1, 'la pregunta a Stripe queda anotada con quien la pidió');
    ok(await RD.ejecutarDevolucionTramo(d7b.id) === 'pending' && !(await v1(`select count(*)::int as n from sim_refunds where metadata->>'tl_intencion' = $1`, [`leg_charge_refunds:${d7b.id}`])).n,
      'resuelta a mano, nunca se vuelve a mandar');

    console.log('8 · La reversión de un pago fallido pasada la llave');
    await atrasar(`update driver_payout_reversals set created_at = now() - interval '25 hours', sent_at = now() - interval '25 hours', last_sent_at = now() - interval '25 hours' where id = $1`, [rev.id]);
    ok(await RD.ejecutarReversionRepartidor(rev.id), 'nunca llegó a Stripe: otra llave y sale');
    const r8 = await v1(`select v.status, v.key_n, v.stripe_reversal_id as s, d.status as pago from driver_payout_reversals v join driver_payouts d on d.id = v.payout_id where v.id = $1`, [rev.id]);
    ok(r8.status === 'done' && r8.key_n === 1 && r8.pago === 'reversed' && /-r1$/.test(r8.s ?? ''), `revertida con la llave nueva; el pago queda «devuelto» (${r8.s})`);
    ok((await RD.miSaldo(D.Ana)).disponible === pago.Ana.m, `el dinero de Ana vuelve a estar disponible (${pago.Ana.m})`);
    ok((await ultimaNota('transfer_reversal_stuck', `driver_payout_reversals:${rev.id}`)).ult === 'resuelta_sola', 'su alerta se cierra sola');

    console.log('9 · La red del asiento y el tramo cancelado (6020 m3, 6024)');
    const f9 = await ganar(D.Fer, 2200, false);
    const c9 = await v1(`select id::text, driver_cents from leg_charges where leg_id = $1 and kind = 'leg'`, [f9.leg]);
    await suelta(`update leg_charges set ledger_tried_at = now() where id = $1`, [c9.id]);
    await RD.capturasTramoAlLibro();
    ok(!(await v1(`select count(*)::int as n from driver_ledger where idempotency_key = $1`, [`cargo:${c9.id}`])).n, 'lo que la red intentó hace menos de 30 minutos no vuelve en esta vuelta');
    await atrasar(`update leg_charges set ledger_tried_at = now() - interval '31 minutes' where id = $1`, [c9.id]);
    await RD.capturasTramoAlLibro();
    ok((await v1(`select count(*)::int as n from driver_ledger where idempotency_key = $1`, [`cargo:${c9.id}`])).n === 1, 'pasado ese tiempo, la red lo asienta');
    const leg9 = base + 200, q9 = await M.cotizacion(v1, 2400);
    await tramoReal({ id: leg9, cliente: cli, estado: 'accepted', drv: D.Fer });
    const h9 = await RD.retenerTramo({ tramo: leg9, clase: 'leg', quien: cli, pm: M.PM, llave: `c9-${leg9}`, cotizacion: q9.id });
    await RD.cobrarTramo(h9.cobro, D.Fer);
    await aEstado(leg9, 'cancelled');
    await RD.asentarEntrega(leg9);
    await RD.capturasTramoAlLibro(); await RD.capturasTramoAlLibro();
    ok(!(await v1(`select count(*)::int as n from driver_ledger where idempotency_key = $1`, [`cargo:${h9.cobro}`])).n, 'el viaje cobrado de un tramo cancelado no va solo al libro (ni por «Entregado» ni por la red)');
    ok((await v1(`select count(*)::int as n from money_alerts where kind = 'gateway_review' and subject_id = $1`, [`tramo-cancelado:${h9.cobro}`])).n === 1, 'lo decide una persona: una alerta, una vez');

    console.log('10 · La alerta que se cerró sola se reabre (6020 m2)');
    const suj = `asiento-tramo:${leg9}`, det = { monto: 100, ciudad: 'hzl', detalle: { es: 'Prueba', en: 'Test' } };
    ok(await alertas.alertarOReabrir('gateway_review', suj, det), 'la primera vez, la alerta');
    ok(!(await alertas.alertarOReabrir('gateway_review', suj, det)), 'abierta, no se repite');
    await alertas.cerrarAlertaSola('gateway_review', suj, { es: 'Cerrada sola (prueba)', en: 'Closed (test)' });
    ok(await alertas.alertarOReabrir('gateway_review', suj, det) && (await ultimaNota('gateway_review', suj)).ult === 'reabierta_sola', 'cerrada sola y vuelve a fallar: se reabre (reabierta_sola)');
    const al10 = (await ultimaNota('gateway_review', suj)).id;
    await alertas.notaAlerta(SA, al10, 'resuelta', 'Prueba: resuelta por el equipo');
    ok(!(await alertas.alertarOReabrir('gateway_review', suj, det)) && (await ultimaNota('gateway_review', suj)).ult === 'resuelta', 'lo que el equipo resolvió no se reabre desde aquí');

    console.log('11 · El tramo existe (5777, 5858)');
    const e11 = await falla(`insert into leg_charges (leg_id, kind, city_id, payer_user, amount_cents, driver_cents, platform_cents, transfer_group, status, idem_key, simulated)
      values (999999999999990, 'leg', 'hzl', $1::uuid, 500, 400, 100, 'leg-999999999999990', 'pending', $2, true)`, [cli, `huerfano-${base}`]);
    ok(/no existe|leg_charges_tramo_fk/.test(e11 ?? ''), `un cobro de un tramo que no existe no entra («${(e11 ?? 'entró').slice(0, 90)}»)`);
    const e11b = await falla(`insert into driver_ledger (user_id, city_id, kind, amount_cents, leg_id, idempotency_key, created_by, note) values ($1::uuid, 'hzl', 'adjustment', 1, 999999999999990, $2, $3::uuid, 'Prueba')`,
      [D.Fer, `huerfano-${base}`, ADM]);
    ok(/driver_ledger_tramo_fk/.test(e11b ?? ''), `ni un asiento («${(e11b ?? 'entró').slice(0, 90)}»)`);
    ok((await suelta(`select tabla, filas from dinero_tramos_huerfanos()`)).rows.length === 2, 'la base dice cuántas filas de antes no tienen su tramo (dinero_tramos_huerfanos)');

    console.log('12 · La transferencia salió y Stripe rechaza el payout a su banco (5804)');
    for (let k = 0; k < 4; k++) await ganar(D.Fer, 9000);
    process.env.TOLATINO_SIM_PAGO_REPARTIDOR = 'payout_rechazado';
    const disp12 = (await RD.miSaldo(D.Fer)).disponible;
    const c12 = await RD.cobrarAhora(D.Fer, Math.floor(disp12 * 0.8), `toque12-${base}`);
    if (!c12.ok) console.log(`    (cobrar ahora: ${JSON.stringify(c12)}; disponible ${disp12})`);
    delete process.env.TOLATINO_SIM_PAGO_REPARTIDOR;
    const p12 = await v1(`select d.status, d.transfer_id, d.amount_cents as m, d.fee_cents as f, (select v.status from driver_payout_reversals v where v.payout_id = d.id) as rev
                            from driver_payouts d where d.id = $1`, [c12.pago]);
    ok(c12.ok && p12.transfer_id && p12.status === 'reversed' && p12.rev === 'done', `no se queda «creado»: fallido y su transferencia revertida en el acto (${p12.status}, reversión ${p12.rev})`);
    ok((await RD.miSaldo(D.Fer)).disponible === disp12, `el dinero (y el cargo) vuelve a estar disponible (${disp12})`);
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === D.Fer).length === 1 && (await ultimaNota('payout_failed', `driver_payouts:${c12.pago}`)).id, 'aviso a la persona y alerta al equipo, una vez');
  } catch (e) {
    ok(false, `la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    for (const k of SIMS) delete process.env[k];
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
