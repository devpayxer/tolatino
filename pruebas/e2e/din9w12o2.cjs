// 6 dic (9w-12o2, dos líneas de LAUNCH «→ 9w-12», de 9w-12n1) · El dinero del repartidor, de punta a punta contra la base de pruebas con los archivos REALES de
// apps/web (lib/repartidor-dinero.ts, la pasarela y su simulador, consulta-pasarela, dinero-alertas, devolucion-consulta y conciliacion; montaje en
// pruebas/lib/repartidor-dinero.cjs). TODO corre en UNA transacción que se deshace al final. «Pasado un día» se escribe con los triggers apagados solo en esa
// sentencia (atrasar): la prueba mueve el reloj, no las reglas.
//   1 · La transferencia de un pago se fecha con la hora de Stripe (stripe_transferred_at, 0305), al mandarla y al hallarla la consulta días después; la
//       conciliación del día la cuenta el día de Stripe (no el del servidor); la base no deja escribirla después, dos veces ni al nacer.
//   2 · La reversión de la transferencia de un pago fallido: «sin respuesta» sigue con la misma llave; un «no» definitivo de Stripe la deja fallida con su
//       alerta (en la misma transacción) y no se vuelve a mandar; lo retenido sigue retenido y el libro no cambia de saldo; el equipo decide desde la alerta
//       («Resolver a mano», que pregunta antes a Stripe) y entonces, y solo entonces, el dinero vuelve a estar disponible.
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12o2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
const M = require('../lib/repartidor-dinero.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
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
  const atrasar = (q, p = []) => enFila(() => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));
  const alerta = async (kind, sujeto) => (await v1(`select a.id::text, a.detail as d, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult,
      (select n.note from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as nota from money_alerts a where a.kind = $1 and a.subject_id = $2`, [kind, sujeto])) ?? null;
  const libro = async (u) => v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::bigint::text as s from driver_ledger where user_id = $1::uuid`, [u]);
  const t0 = Date.now();
  try {
    for (const k of SIMS) delete process.env[k];
    const { RD, P, alertas } = M.montar(B);
    const CO = cargar('apps/web/lib/conciliacion.ts', { './db': B, './su-persona': cargar('apps/web/lib/su-persona.ts'), './pagos/pasarela': { pasarela: P }, './dinero-alertas': alertas });
    await M.encender(v1);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    const EQ = { origen: 'equipo', staff: ADM };
    const cli = await M.cliente(v1, 'Cliente O2');
    const base = (Date.now() % 1_000_000_000) * 1000 + 9300;
    let nLeg = 0;
    const ganar = async (drv, metros) => {
      const leg = base + (nLeg++), q = await M.cotizacion(v1, metros);
      await M.tramo((t) => suelta(t), v1, { id: leg, cliente: cli, estado: 'accepted', drv });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `o2-${leg}`, cotizacion: q.id });
      if (!r.ok) throw new Error(`no se retuvo el tramo ${leg}: ${JSON.stringify(r)}`);
      const c = await RD.cobrarTramo(r.cobro, drv);
      if (!c.ok) throw new Error(`no se cobró el tramo ${leg}: ${JSON.stringify(c)}`);
      await M.estadoTramo((t) => suelta(t), v1, leg, 'delivered', drv);
      await RD.asentarEntrega(leg);
    };
    const N = ['Ana', 'Beto', 'Ciro', 'Dora'];
    const D = {};
    for (const n of N) D[n] = await M.repartidor(v1, RD, `${n} O2`);
    for (const [i, n] of N.entries()) await ganar(D[n], 1600 + i * 400);
    // Un pago no nace con hora de Stripe (el de otra semana, con saldo: la base llega a mirarlo).
    const nace = await falla(`insert into driver_payouts (user_id, city_id, kind, week, amount_cents, stripe_account_id, idempotency_key, stripe_transferred_at) values ($1::uuid, null, 'weekly', '2001-W02', 0, null, 'x', now())`, [D.Dora]);
    ok(/nace sin fecha de Stripe/.test(nace ?? ''), `la base no deja que un pago nazca con hora de Stripe («${nace}»)`);
    // 7 dic · La semana que paga el barrido (RD.semanaAPagar): con la semana en curso, el barrido de los lunes pagaba otra vez (guardián semanaDePagoEnPruebas).
    const semana = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana, forzar: true });
    const pago = {};
    for (const n of N) pago[n] = await v1(`select p.id::text, p.amount_cents as m, p.stripe_account_id as acct from driver_payouts p where p.user_id = $1::uuid and p.kind = 'weekly' and p.week = $2`, [D[n], semana]);
    ok(N.every((n) => pago[n]?.m > 0), `un pago del lunes por repartidor (${N.map((n) => pago[n]?.m).join(', ')} ¢)`);
    const dp = (n) => v1(`select status, transfer_id as tr, payout_id as po, to_char(transferred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as srv,
      to_char(stripe_transferred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as stripe from driver_payouts where id = $1`, [pago[n].id]);
    const simCreado = async (tr) => (await v1(`select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as c from sim_transfers where id = $1`, [tr]))?.c;

    // ════════════════════ 1 ════════════════════
    console.log('1 · La transferencia con la hora de Stripe');
    await RD.ejecutarPago(pago.Ana.id);
    const a1 = await dp('Ana');
    ok(a1.status === 'in_transit' && !!a1.tr && a1.stripe === (await simCreado(a1.tr)), `al mandarla: guarda cuándo la creó Stripe (${a1.stripe}) junto con la transferencia (${a1.tr})`);
    // Beto: la transferencia salió hace dos días y la respuesta se perdió; el pago nació hace tres. La consulta la halla HOY.
    await atrasar(`update driver_payouts set created_at = now() - interval '3 days', sent_at = now() - interval '3 days', gateway_ref = 'driver_payouts:' || id, attempts = 1, failure_code = 'red' where id = $1`, [pago.Beto.id]);
    const tB = await P.transferir({ centavos: pago.Beto.m, destino: pago.Beto.acct, grupo: `drvpago-${pago.Beto.id}`, idem: `drvpay-${pago.Beto.id}`, meta: { driver_payout: pago.Beto.id, driver_user: D.Beto, tl_intencion: `driver_payouts:${pago.Beto.id}` } });
    await atrasar(`update sim_transfers set created_at = now() - interval '2 days' where id = $1`, [tB.id]);
    const r1 = await RD.resolverPago(pago.Beto.id, EQ);
    const b1 = await dp('Beto'), hoy = (await v1(`select to_char(now() at time zone 'UTC', 'YYYY-MM-DD') as d`)).d, antier = (await v1(`select to_char((now() - interval '2 days') at time zone 'UTC', 'YYYY-MM-DD') as d`)).d;
    ok(r1.quedo === 'transferencia_hallada' && b1.tr === tB.id && b1.stripe === (await simCreado(tB.id)) && b1.stripe.startsWith(antier) && b1.srv.startsWith(hoy),
      `hallada por la consulta hoy: la hora de Stripe es la de hace dos días (${b1.stripe}), la del servidor la de hoy (${b1.srv})`);
    // La conciliación: la de hoy no la echa en falta en Stripe (antes contaba el día del servidor y la buscaba hoy); la de hace dos días la encuentra.
    const cHoy = await CO.conciliarDia(hoy), cAntier = await CO.conciliarDia(antier);
    const difs = async (dia) => (await suelta(`select d.problem, d.stripe_id, d.ledger_ref from recon_diffs d join recon_runs r on r.id = d.run_id where r.day = $1::date and (d.stripe_id = $2 or d.ledger_ref = $2)`, [dia, tB.id])).rows;
    const dh = await difs(hoy), da = await difs(antier);
    ok(cHoy.estado !== 'fallo' && cAntier.estado !== 'fallo' && dh.length === 0 && da.length === 0,
      `la conciliación la cuenta el día de Stripe: sin diferencia por ella hoy ni hace dos días (${cHoy.estado}/${cAntier.estado}; ${JSON.stringify(dh)} ${JSON.stringify(da)})`);
    // La base.
    ok(/se escribe una vez/.test(await falla(`update driver_payouts set stripe_transferred_at = now() - interval '1 day' where id = $1`, [pago.Ana.id]) ?? ''), 'la base no deja reescribir la hora de Stripe');
    await atrasar(`update driver_payouts set stripe_transferred_at = null where id = $1`, [pago.Ana.id]);   // una fila de antes de 0305: sin hora de Stripe
    ok(/junto con su transferencia/.test(await falla(`update driver_payouts set stripe_transferred_at = now() where id = $1`, [pago.Ana.id]) ?? ''), 'ni rellenarla después en una que ya tenía su transferencia (no se reescribe el pasado)');
    await atrasar(`update driver_payouts set created_at = now() - interval '1 day' where id = $1`, [pago.Ciro.id]);
    await suelta(`update driver_payouts set transfer_id = $2, stripe_transferred_at = now() - interval '5 days' where id = $1`, [pago.Ciro.id, `tr_sim_o2-imposible-${base}`]);
    const c1 = await dp('Ciro');
    ok(c1.tr === `tr_sim_o2-imposible-${base}` && c1.stripe === null && !!c1.srv, 'una hora imposible (antes de que naciera el pago) no se guarda; la transferencia sí (cuenta la del servidor)');

    // ════════════════════ 2 ════════════════════
    console.log('2 · La reversión de un pago fallido: definitivo contra sin respuesta');
    // Dora: el pago sale y el banco lo devuelve; Stripe no contesta la reversión cinco veces (sigue con la misma llave); después dice que no (alguien ya la
    // revirtió en el panel de Stripe: amount_too_large).
    await RD.ejecutarPago(pago.Dora.id);
    const poD = (await dp('Dora')).po, trD = (await dp('Dora')).tr;
    process.env.TOLATINO_SIM_DEVOLVER = 'caida';
    await RD.simResultadoPago(poD, 'failed');
    await RD.pagoFallido(pago.Dora.id);
    const rev = await v1(`select id::text from driver_payout_reversals where payout_id = $1`, [pago.Dora.id]);
    for (let i = 0; i < 4; i++) await RD.ejecutarReversionRepartidor(rev.id);
    delete process.env.TOLATINO_SIM_DEVOLVER;
    const rv0 = await v1(`select status, attempts, last_error, key_n from driver_payout_reversals where id = $1`, [rev.id]);
    const al0 = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${rev.id}`);
    ok(rv0.status === 'pending' && rv0.attempts === 5 && rv0.last_error === 'red' && rv0.key_n === 0, `sin respuesta: sigue en camino con la misma llave (${rv0.status}, ${rv0.attempts} intentos, ${rv0.last_error})`);
    ok(!!al0 && /sigue intentando con la misma llave/.test(al0.d.es) && al0.ult === null, 'a los 5 intentos, su alerta «el barrido la sigue intentando»');
    const libro0 = await libro(D.Dora), s0 = await RD.miSaldo(D.Dora);
    ok(s0.retenido === pago.Dora.m && s0.disponible === 0, `lo del pago fallido está retenido mientras su transferencia no vuelve (${s0.retenido} ¢ retenidos, ${s0.disponible} disponibles)`);
    // Revisión de Sonnet (6 dic): lo que no es un rechazo de Stripe (falta o se rota la llave, 401/403, la red, un 5xx, un 4xx con un código que no es de la
    // lista) NO la da por fallida: sigue en camino con la misma llave.
    const real = P.revertirTransferencia;
    const pasajeros = [['config', 0], ['authentication_error', 401], ['permission_error', 403], ['api_connection_error', 0], ['api_error', 500], ['amount_too_large', 500], ['invalid_request_error', 400], ['rate_limit', 429]];
    try {
      for (const [codigo, http] of pasajeros) { P.revertirTransferencia = async () => ({ ok: false, codigo, http }); await RD.ejecutarReversionRepartidor(rev.id); }
    } finally { P.revertirTransferencia = real; }
    const rvP = await v1(`select status, attempts, last_error from driver_payout_reversals where id = $1`, [rev.id]);
    ok(rvP.status === 'pending' && rvP.attempts === 5 + pasajeros.length && rvP.last_error === 'rate_limit',
      `la llave que falta o se rota, 401/403, la red, un 5xx y un código desconocido no son un «no» de Stripe: sigue en camino (${rvP.status}, ${rvP.attempts} intentos)`);
    await suelta(`update sim_transfers set reversed_cents = amount_cents where id = $1`, [trD]);
    const e2 = await RD.ejecutarReversionRepartidor(rev.id);
    const rv1 = await v1(`select status, attempts, last_error, manual_at from driver_payout_reversals where id = $1`, [rev.id]);
    const al1 = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${rev.id}`);
    ok(e2 === false && rv1.status === 'failed' && rv1.attempts === 6 + pasajeros.length && rv1.last_error === 'amount_too_large' && rv1.manual_at === null, `un «no» definitivo de Stripe: fallida (${rv1.status}, ${rv1.last_error}), sin tocar «a mano»`);
    ok(al1?.id === al0.id && al1.ult === 'reabierta_sola' && /Stripe dijo que no \(amount_too_large\)/.test(al1.nota) && /Stripe said no/.test(al1.nota), `la alerta que ya había lleva el motivo nuevo, ES/EN («${(al1?.nota ?? '').slice(0, 70)}…»)`);
    ok(!!(await v1(`select 1 as x from audit_entries where action = 'repartidor.pago_reversion_fallida' and target_id = $1`, [pago.Dora.id])), 'y queda en la auditoría');
    const libro1 = await libro(D.Dora), s1 = await RD.miSaldo(D.Dora);
    ok(libro1.n === libro0.n && libro1.s === libro0.s && s1.saldo === s0.saldo && s1.retenido === s0.retenido && s1.disponible === s0.disponible,
      `lo retenido sigue retenido y el libro no cambia de saldo (${libro1.n} asientos, ${libro1.s} ¢; ${s1.retenido} ¢ retenidos)`);
    ok((await dp('Dora')).status === 'failed', 'el pago sigue fallido (sin su reversión)');
    for (let i = 0; i < 2; i++) await RD.ejecutarReversionRepartidor(rev.id);
    await RD.pagoFallido(pago.Dora.id);
    ok((await v1(`select attempts from driver_payout_reversals where id = $1`, [rev.id])).attempts === 6 + pasajeros.length && !(await v1(`select count(*)::int as n from sim_transfer_reversals where transfer_id = $1`, [trD])).n,
      'no se vuelve a mandar (ni el barrido ni otro aviso del pago fallido)');
    // Ana: el primer «no» ya es definitivo: la alerta nace con él, en la misma transacción.
    const poA = (await dp('Ana')).po, trA = (await dp('Ana')).tr;
    await suelta(`update sim_transfers set reversed_cents = amount_cents where id = $1`, [trA]);
    await RD.simResultadoPago(poA, 'failed');
    await RD.pagoFallido(pago.Ana.id);
    const revA = await v1(`select id::text, status, attempts from driver_payout_reversals where payout_id = $1`, [pago.Ana.id]);
    const alA = await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revA.id}`);
    ok(revA.status === 'failed' && revA.attempts === 1 && !!alA && alA.ult === null && /Stripe dijo que no/.test(alA.d.es) && /Stripe said no/.test(alA.d.en),
      `al primer intento: fallida y su alerta nueva con el motivo (${revA.status}; «${(alA?.d.es ?? '').slice(0, 60)}…»)`);
    // Revisión de Sonnet (6 dic): Stripe dijo que no, pero la había hecho (la vio el equipo al ir a resolverla): «Resolver a mano» pregunta antes, la encuentra
    // hecha y la cierra hecha (no a mano); el pago queda «devuelto» y lo retenido se suelta. Antes quedaba retenido para siempre.
    ok((await RD.miSaldo(D.Ana)).retenido === pago.Ana.m, 'lo de Ana sigue retenido mientras nadie decide');
    await suelta(`insert into sim_transfer_reversals (id, transfer_id, amount_cents, metadata) values ($1, $2, $3, $4::jsonb)`, [`trr_sim_o2-hecha-${base}`, trA, pago.Ana.m, JSON.stringify({ tl_intencion: `driver_payout_reversals:${revA.id}` })]);
    await atrasar(`update driver_payout_reversals set last_sent_at = now() - interval '15 minutes' where id = $1`, [revA.id]);
    const mA = await alertas.notaAlerta(SA, alA.id, 'resuelta_a_mano', 'Prueba O2: la vi en Stripe');
    const rA = await v1(`select v.status, v.stripe_reversal_id as s, v.manual_at is not null as mano, d.status as pago from driver_payout_reversals v join driver_payouts d on d.id = v.payout_id where v.id = $1`, [revA.id]);
    ok(mA.ok && rA.status === 'done' && rA.s === `trr_sim_o2-hecha-${base}` && !rA.mano && rA.pago === 'reversed', `la fallida que Stripe sí hizo se cierra hecha con la suya, no a mano; el pago queda «devuelto» (${rA.status}, ${rA.pago}; «${(mA.msg ?? '').slice(0, 50)}»)`);
    const sA = await RD.miSaldo(D.Ana);
    ok(sA.retenido === 0 && sA.disponible === pago.Ana.m && (await alerta('transfer_reversal_stuck', `driver_payout_reversals:${revA.id}`)).ult === 'resuelta_sola', `lo retenido se suelta (${sA.disponible} ¢ disponibles) y la alerta se cierra sola`);
    ok(/de done no se pasa a failed/.test(await falla(`update driver_payout_reversals set status = 'failed' where id = $1`, [revA.id]) ?? ''), 'y de hecha ya no vuelve a fallida');
    // El equipo decide desde la alerta.
    const filas = (await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas;
    const fD = filas.find((x) => x.id === al0.id);
    ok(!!fD && fD.estado === 'abierta', `la alerta sale en «repartidor», abierta (${fD?.estado}, «Resolver a mano»: ${fD?.aMano})`);
    const m0 = await alertas.notaAlerta(SA, al0.id, 'resuelta_a_mano', 'Prueba O2: devuelto por transferencia');
    ok(!m0.ok && /10 minutos/.test(m0.msg), `a minutos del último envío, no («${m0.msg}»)`);
    await atrasar(`update driver_payout_reversals set last_sent_at = now() - interval '15 minutes' where id = $1`, [rev.id]);
    ok((await alertas.alertasDinero(SA, true, null, 100, 14, 'repartidor')).filas.find((x) => x.id === al0.id)?.aMano === true, 'pasados los 10 minutos, la alerta ofrece «Resolver a mano» sobre la fallida');
    const m1 = await alertas.notaAlerta(SA, al0.id, 'resuelta_a_mano', 'Prueba O2: devuelto por transferencia');
    const rv2 = await v1(`select status, manual_at is not null as mano, manual_by::text as quien from driver_payout_reversals where id = $1`, [rev.id]);
    ok(m1.ok && rv2.mano && rv2.quien === ADM && rv2.status === 'failed', `resuelta a mano con quién y su nota (${JSON.stringify(m1)})`);
    ok((await v1(`select count(*)::int as n from gateway_checks where subject_kind = 'driver_payout_reversals' and subject_id = $1 and origin = 'equipo'`, [rev.id])).n >= 1, 'antes le preguntó a Stripe (anotado con quien la pidió)');
    ok((await alerta('transfer_reversal_stuck', `driver_payout_reversals:${rev.id}`)).ult === 'resuelta_a_mano', 'la alerta queda resuelta a mano');
    const s2 = await RD.miSaldo(D.Dora), libro2 = await libro(D.Dora);
    ok(s2.retenido === 0 && s2.disponible === pago.Dora.m && libro2.n === libro0.n && libro2.s === libro0.s, `solo entonces el dinero vuelve a estar disponible (${s2.disponible} ¢), sin otro asiento en el libro`);
    // Lo que no.
    const otra = await alertas.notaAlerta(SA, al0.id, 'resuelta_a_mano', 'Prueba O2: otra vez');
    ok(!otra.ok, 'resolverla a mano otra vez, no');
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
