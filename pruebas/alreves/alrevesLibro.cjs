// Prueba al revés del bloque 9w-2 (3 dic; decisiones AZ y BA; plan repartidor-envios-mandao.md §8 9w-2): el dinero del repartidor independiente (0269,
// lib/repartidor-dinero.ts). Dos partes:
//   A. La BASE y los archivos REALES (montaje en pruebas/lib/repartidor-dinero.cjs: la pasarela con su simulador, cobros, dinero-alertas, pagos-banco) se
//      niegan a lo que no debe pasar. A1–A10 corren en UNA transacción que se deshace al final (los interruptores se encienden solo dentro de ella): el
//      libro no se edita, no se borra ni se vacía (ni sus cobros, pagos y reversiones); el saldo no se escribe a mano; un asiento sin su cobro, un reclamo
//      sin tramo o el asiento de un pago puesto a mano no entran; la propina con comisión no queda (entera al repartidor, y solo al que llevó el tramo);
//      sin repartidor no se cobra; el saldo de otro no se ve; con una disputa abierta lo de ese tramo no se cobra (ni al momento ni el lunes); devolver
//      después de pagarle al repartidor no le quita nada ni deja su saldo bajo cero (y no se devuelve más de lo cobrado); el doble webhook de un payout
//      fallido vuelve el dinero una vez y revierte una vez; el doble toque en «Cobrar ahora» es un pago y las veces del día tienen tope; apagado, nada.
//      A12 y A13 (4 dic, revisión de 9w-2): la retención y la captura de un tramo que Stripe no contesta (tarjetas ···· 0404 y ···· 0408 del simulador)
//      siguen pendiente y retenida, sin otro cobro del mismo tramo, y el reintento con la misma llave es el mismo dinero; un rechazo de verdad queda
//      fallido (la retención) o soltado (la captura).
//      A11 es «a la vez» de verdad (dos conexiones): lo que necesitan se guarda (un repartidor de prueba, is_test) con los interruptores encendidos un
//      momento y se dejan como estaban al final; dos barridos del lunes a la vez pagan uno; dos toques a la vez con la misma llave, un pago; dos pedidos
//      a la vez por todo lo disponible, uno paga y el otro «no sobregira».
//   B. Cada guardián nuevo (libroRepartidorSoloInsercion, saldoEsElLibro, propinaIntegra, pagoRepartidorUnaVez, cobrarAhoraNoSobregira,
//      sinRepartidorSinCobro, costosConnect, y la parte del repartidor en conciliacionDiaria y devolucionPreguntaALaPasarela) caza SU defecto sembrado
//      ([guardián] en la salida) y un control que no debe caer; se restaura siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesLibro.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  if (process.env.STRIPE_SECRET_KEY) { ok(false, 'esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); return; }
  console.log(`base: ${ENT.DB}`);
  const M = require('../lib/repartidor-dinero.cjs');
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0, cola = Promise.resolve();
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const enFila = (f) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const suelta = (...a) => enFila(() => conSp(() => C.query(...a)));
  const B = { db: () => ({ query: suelta }), tx: (f) => enFila(() => conSp(() => f(C))) };
  const falla = async (q, p = []) => { try { await suelta(q, p); return null; } catch (e) { return String(e.message); } };
  const v1 = async (q, p = []) => (await suelta(q, p)).rows[0];
  const otros = [];
  try {
    const { RD, P, avisados } = M.montar(B);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true }, SIN = { id: ADM, role: 'soporte', cities: [], puede: () => false };
    const base = (Date.now() % 1_000_000_000) * 1000;
    let n = 0;
    // 9w-12 · Los tramos son de verdad (llave foránea de 0278 y el cobro de quien LLEVA el tramo): pruebas/lib/repartidor-dinero.cjs › tramo / estadoTramo.
    const tramoReal = (o) => M.tramo((t) => suelta(t), v1, o), aEstado = (id, e, d) => M.estadoTramo((t) => suelta(t), v1, id, e, d);
    // Un tramo cobrado y entregado para `drv` (devuelve su cobro), con la cotización de la base.
    const tramo = async (drv, cli, metros = 3000) => {
      const leg = base + ++n, q = await M.cotizacion(v1, metros);
      await tramoReal({ id: leg, cliente: cli, estado: 'accepted', drv });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `ar-${leg}`, cotizacion: q.id });
      if (!r.ok || r.estado !== 'retenido') throw new Error(`no se retuvo el tramo ${leg}: ${JSON.stringify(r)}`);
      const c = await RD.cobrarTramo(r.cobro, drv);
      if (!c.ok) throw new Error(`no se cobró el tramo ${leg}: ${JSON.stringify(c)}`);
      await aEstado(leg, 'delivered', drv);
      await RD.asentarEntrega(leg);
      return { leg, cobro: r.cobro, q };
    };

    console.log('\nA10. Apagado (de fábrica), nada');
    const cliOff = await M.cliente(v1, 'Apagado');
    const qOff = await M.cotizacion(v1, 2500);
    await tramoReal({ id: base + 999, cliente: cliOff, estado: 'searching' });
    const off = await RD.retenerTramo({ tramo: base + 999, clase: 'leg', quien: cliOff, pm: M.PM, llave: `off-${base}`, cotizacion: qOff.id });
    ok(!off.ok && /no está disponible/.test(off.msg.es) && /not available/.test(off.msg.en), `con «repartidor.dinero» apagado no se retiene un tramo (ES/EN) («${off.ok ? 'pasó' : off.msg.es}»)`);
    ok((await v1(`select count(*)::int as n from sim_intents where id like $1`, [`pi_sim_tramo-%`])) && (await v1(`select count(*)::int as n from leg_charges where leg_id = $1`, [base + 999])).n === 0, 'y no queda ni la intención');
    await M.encender(v1);
    const A = await M.repartidor(v1, RD, 'Ana'), Bt = await M.repartidor(v1, RD, 'Beto'), cli = await M.cliente(v1, 'Cliente');

    console.log('\nA1. El libro no se edita, no se borra ni se vacía; el saldo no se escribe a mano');
    const t1 = await tramo(A, cli);
    const asiento = await v1(`select id from driver_ledger where charge_id = $1`, [t1.cobro]);
    for (const q of [`update driver_ledger set amount_cents = amount_cents + 100 where id = ${asiento.id}`, `delete from driver_ledger where id = ${asiento.id}`, 'truncate driver_ledger cascade'])
      ok(/solo de inserci|solo_insercion|no se/i.test((await falla(q)) ?? ''), `«${q.slice(0, 50)}…» no pasa`);
    for (const [tb, w] of [['leg_charges', `id = ${t1.cobro}`], ['driver_stripe_accounts', `user_id = '${A}'`]])
      ok(/nada se borra/.test((await falla(`delete from ${tb} where ${w}`)) ?? ''), `borrar de ${tb} no pasa (estados)`);
    for (const tb of ['leg_charges', 'leg_charge_refunds', 'driver_payouts', 'driver_payout_reversals', 'driver_balances'])
      ok(!!(await falla(`truncate ${tb} cascade`)), `vaciar ${tb} no pasa`);
    ok(/derivado del libro/.test((await falla(`update driver_balances set balance_cents = balance_cents + 5000 where user_id = $1`, [A])) ?? ''), 'subirle el saldo a mano no pasa (es un derivado del libro)');
    ok(/derivado del libro/.test((await falla(`insert into driver_balances (user_id, city_id, balance_cents) values ($1, 'hzl', 5000)`, [Bt])) ?? ''), 'ni crearle un saldo');
    ok(/no se cobra|solo cambian/.test((await falla(`update leg_charges set driver_cents = driver_cents + 100 where id = $1`, [t1.cobro])) ?? ''), 'ni cambiar lo que gana el repartidor de un cobro hecho');

    console.log('\nA2. Un asiento sin tramo (o sin su cobro) no entra');
    ok(!!(await falla(`insert into driver_ledger (user_id, city_id, kind, amount_cents, idempotency_key) values ($1, 'hzl', 'delivery_pay', 900, 'sin-cobro-${base}')`, [A])), 'un pago de entrega sin su cobro no entra');
    ok(/reclamo|clawback/.test((await falla(`insert into driver_ledger (user_id, city_id, kind, amount_cents, idempotency_key, note, created_by) values ($1, 'hzl', 'clawback', -100, 'sin-tramo-${base}', 'Prueba al revés', $2)`, [A, ADM])) ?? ''), 'un reclamo sin tramo no entra');
    const rc = await RD.asientoDelEquipo(SA, { repartidor: A, clase: 'clawback', centavos: -100, nota: 'Prueba al revés', llave: `rc-${base}` });
    ok(!rc.ok && /tramo/.test(rc.msg.es) && /leg/.test(rc.msg.en), 'ni desde el servidor (ES/EN)');
    ok(/escribe la base/.test((await falla(`insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values ($1, 'hzl', 'payout_failed', 5000, 1, 'falso-${base}')`, [A])) ?? ''), 'un «pago fallido» puesto a mano no entra (lo escribe la base)');
    const qh = await M.cotizacion(v1, 2800);
    await tramoReal({ id: base + 900, cliente: cli, estado: 'accepted', drv: A });
    const h = await RD.retenerTramo({ tramo: base + 900, clase: 'leg', quien: cli, pm: M.PM, llave: `held-${base}`, cotizacion: qh.id });
    ok(/no está capturado con repartidor/.test((await falla(`insert into driver_ledger (user_id, city_id, kind, amount_cents, charge_id, idempotency_key) values ($1, 'hzl', 'delivery_pay', 1, $2, 'x-${base}')`, [A, h.cobro])) ?? ''), 'acreditar un cobro solo retenido (sin recoger) no entra');
    ok((await v1(`select amount_cents from driver_ledger where charge_id = $1`, [t1.cobro])).amount_cents === t1.q.repartidor, `el asiento de un cobro es lo del repartidor de la cotización (${t1.q.repartidor})`);

    console.log('\nA3. La propina con comisión no queda');
    const tp = await RD.retenerTramo({ tramo: base + 900, clase: 'tip', quien: cli, pm: M.PM, llave: `tip-${base}`, propinaCents: 300 });
    const fp = await v1(`select amount_cents, driver_cents, platform_cents from leg_charges where id = $1`, [tp.ok ? tp.cobro : 0]);
    ok(tp.ok && fp.driver_cents === 300 && fp.platform_cents === 0, `la propina retenida: entera al repartidor (${fp?.driver_cents} de ${fp?.amount_cents}, plataforma ${fp?.platform_cents})`);
    const qc = await M.cotizacion(v1, 2700);
    await tramoReal({ id: base + 902, cliente: cli, estado: 'searching' });
    await RD.retenerTramo({ tramo: base + 902, clase: 'leg', quien: cli, pm: M.PM, llave: `tipc-leg-${base}`, cotizacion: qc.id });
    const pc = await v1(`insert into leg_charges (leg_id, kind, city_id, payer_user, amount_cents, driver_cents, platform_cents, idem_key) values ($1, 'tip', 'hzl', $2, 500, 400, 100, 'tipc-${base}') returning driver_cents, platform_cents`, [base + 902, cli]).catch((e) => ({ e: e.message }));
    ok(pc.driver_cents === 500 && pc.platform_cents === 0, `una propina con «comisión» escrita a mano: la base la deja entera (${JSON.stringify(pc)})`);
    ok(/solo cambian/.test((await falla(`update leg_charges set driver_cents = 200 where id = $1`, [tp.cobro])) ?? ''), 'y no se le baja después');
    const otroCli = await M.cliente(v1, 'Otro');
    const tpo = await RD.retenerTramo({ tramo: base + 900, clase: 'tip', quien: otroCli, pm: M.PM, llave: `tipo-${base}`, propinaCents: 200 });
    ok(!tpo.ok, 'la propina la paga quien pagó el tramo, no otra persona');
    ok(!(await RD.retenerTramo({ tramo: base + 900, clase: 'tip', quien: cli, pm: M.PM, llave: `tipg-${base}`, propinaCents: 20001 })).ok, 'ni de más de $200');
    await RD.cobrarTramo(h.cobro, A);
    const tB = await RD.cobrarTramo(tp.cobro, Bt);
    ok(!tB.ok && /repartidor que llevó/.test(tB.msg.es), `la propina no se cobra para otro repartidor (ES/EN) («${tB.ok ? 'pasó' : tB.msg.es}»)`);
    ok(/la propina es del repartidor/.test((await falla(`update leg_charges set driver_user = $2, status = 'captured', pi = coalesce(pi, 'pi_sim_x') where id = $1`, [tp.cobro, Bt])) ?? ''), 'ni por la base');
    await aEstado(base + 900, 'delivered', A);
    await RD.asentarEntrega(base + 900);
    ok((await v1(`select kind, amount_cents, user_id::text as u from driver_ledger where charge_id = $1`, [tp.cobro]))?.amount_cents === 300, 'al entregar, la propina entra entera al libro de quien llevó el tramo');

    console.log('\nA4. Sin repartidor no se cobra');
    const qn = await M.cotizacion(v1, 2600);
    await tramoReal({ id: base + 901, cliente: cli, estado: 'searching' });
    const hn = await RD.retenerTramo({ tramo: base + 901, clase: 'leg', quien: cli, pm: M.PM, llave: `nadie-${base}`, cotizacion: qn.id });
    ok(/sin repartidor no se cobra/.test((await falla(`update leg_charges set status = 'captured' where id = $1`, [hn.cobro])) ?? ''), 'pasar a cobrado sin repartidor no pasa');
    ok((await RD.sinRepartidor(base + 901)) === 1 && (await v1(`select status from leg_charges where id = $1`, [hn.cobro])).status === 'released', 'nadie lo tomó: se suelta');
    ok((await v1(`select status from sim_intents where id = (select pi from leg_charges where id = $1)`, [hn.cobro])).status === 'canceled', 'y en el simulador la retención se canceló (sin cobro)');
    ok(!(await RD.cobrarTramo(hn.cobro, A)).ok && (await RD.asentarEntrega(base + 901)) === 0, 'después, ni cobrarlo ni asentarlo');

    console.log('\nA5. El saldo de otro no se ve');
    ok((await RD.miSaldo(Bt, A)) === null, 'miSaldo de otra persona: nada');
    ok((await RD.movimientos({ yo: Bt }, A)) === null, 'sus movimientos: nada');
    ok((await RD.saldoRepartidor(SIN, A)) === null && (await RD.movimientos({ staff: SIN }, A)) === null, 'el equipo sin «Transacciones › ver»: nada');
    ok((await RD.saldoRepartidor(SA, A))?.saldo > 0, 'con el permiso, sí');
    const aj = await RD.asientoDelEquipo(SA, { repartidor: A, clase: 'adjustment', centavos: 150, nota: 'Prueba al revés: ajuste', llave: `aj-${base}` });
    const mios = await RD.movimientos({ yo: A }, A), suyos = await RD.movimientos({ staff: SA }, A);
    ok(aj.ok && mios.filas.find((f) => f.clase === 'adjustment')?.nota === null && suyos.filas.find((f) => f.clase === 'adjustment')?.nota === 'Prueba al revés: ajuste', 'la nota del equipo la ve el equipo, no el repartidor');
    ok(!(await RD.asientoDelEquipo(SIN, { repartidor: A, clase: 'adjustment', centavos: 150, nota: 'Prueba al revés', llave: `aj2-${base}` })).ok, 'sin «Transacciones › aprobar» no se mueve el saldo de nadie');
    const p1 = await RD.movimientos({ yo: A }, A, null, 2), p2 = p1 && p1.siguiente ? await RD.movimientos({ yo: A }, A, p1.siguiente, 2) : null;
    ok(p1?.filas.length === 2 && p2 && p2.filas.every((f) => !p1.filas.some((g) => g.id === f.id)), 'los movimientos van por cursor, sin repetir');

    console.log('\nA6. Cobrar con disputa abierta');
    const C2 = await M.repartidor(v1, RD, 'Ciro');
    const d1 = await tramo(C2, cli, 4000), d2 = await tramo(C2, cli, 6000);
    await suelta(`insert into disputes (stripe_dispute_id, city_id, amount_cents, reason, status, simulated, leg_charge_id) values ($1, 'hzl', $2, 'fraudulent', 'needs_response', true, $3)`, [`dp_sim_ar${base}`, d1.q.cliente, d1.cobro]);
    const sd = await RD.miSaldo(C2);
    ok(sd.retenido === 0 && sd.disponible === sd.saldo && sd.saldo > d1.q.repartidor, `una disputa del cliente no le retiene nada (S-114): disponible ${sd.disponible} de ${sd.saldo}`);
    const todo = await RD.cobrarAhora(C2, sd.saldo, `todo-${base}`);
    ok(!todo.ok && /disponible/.test(todo.msg.es) && /available/.test(todo.msg.en), `pedir todo el saldo, sin dejar para el cargo: «${todo.ok ? 'pasó' : todo.msg.es}» (ES/EN)`);
    // 7 dic · La semana que paga el barrido (RD.semanaAPagar): con la semana en curso, el barrido de los lunes pagaba otra vez (guardián semanaDePagoEnPruebas).
    const sem = (await RD.semanaAPagar()).semana;
    await RD.pagarSemana({ semana: sem, forzar: true });
    ok((await v1(`select amount_cents from driver_payouts where user_id = $1 and kind = 'weekly'`, [C2]))?.amount_cents === sd.disponible, `el lunes le paga todo, con lo de la disputa (${sd.disponible})`);
    await suelta(`update disputes set status = 'won' where stripe_dispute_id = $1`, [`dp_sim_ar${base}`]);
    ok((await RD.miSaldo(C2)).disponible === 0, 'ganada la disputa, no se le paga otra vez');

    console.log('\nA7. Devolver después de pagarle al repartidor');
    const D7 = await M.repartidor(v1, RD, 'Dora');
    const t7 = await tramo(D7, cli, 5000);
    await RD.pagarSemana({ semana: sem, forzar: true });
    await RD.barrerPagos();
    ok((await RD.miSaldo(D7)).saldo === 0, 'el lunes le pagó todo (saldo 0)');
    const dv = await RD.devolverTramo(SA, t7.cobro, t7.q.cliente, 'Prueba al revés: no llegó', `dv-${base}`);
    const l7 = await v1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = $1`, [D7]);
    ok(dv.ok && (await v1(`select status from leg_charges where id = $1`, [t7.cobro])).status === 'refunded', 'al cliente se le devuelve todo');
    ok(l7.s === 0 && (await RD.miSaldo(D7)).saldo === 0, `al repartidor no se le quita nada y su saldo no baja de cero (${l7.n} asientos, suma ${l7.s})`);
    const otra = await RD.devolverTramo(SA, t7.cobro, 1, 'Prueba al revés: otra más', `dv2-${base}`);
    ok(!otra.ok && /nada que devolver/.test(otra.msg.es) && /nothing left/.test(otra.msg.en), `devuelto todo, no se devuelve más (ES/EN) («${otra.ok ? 'pasó' : otra.msg.es}»)`);
    // 5 dic (revisión 9w-9b) · Lo que ganó en el tramo (un reclamo nunca pasa de eso: adm9w9b lo prueba); con el saldo en 0 (antes del siguiente tramo), lo que se prueba aquí es el piso de la base.
    const rcl = await RD.asientoDelEquipo(SA, { repartidor: D7, clase: 'clawback', centavos: -t7.q.repartidor, nota: 'Prueba al revés: reclamo', llave: `rcl-${base}`, tramo: t7.leg });
    ok(!rcl.ok && /bajo cero/.test(rcl.msg.es) && /below zero/.test(rcl.msg.en), `un reclamo que dejaría el saldo bajo cero no entra (ES/EN) («${rcl.ok ? 'pasó' : rcl.msg.es}»)`);
    const t7b = await tramo(D7, cli, 5000);
    const mas = await RD.devolverTramo(SA, t7b.cobro, t7b.q.cliente + 1, 'Prueba al revés: de más', `dv4-${base}`);
    ok(!mas.ok && /más de lo cobrado/.test(mas.msg.es) && /more than was charged/.test(mas.msg.en), 'ni más de lo cobrado de una vez (ES/EN)');
    const p1d = await RD.devolverTramo(SA, t7b.cobro, t7b.q.cliente - 100, 'Prueba al revés: una parte', `dv5-${base}`);
    const p2d = await RD.devolverTramo(SA, t7b.cobro, 101, 'Prueba al revés: el resto y uno más', `dv6-${base}`);
    ok(p1d.ok && !p2d.ok && /más de lo cobrado/.test(p2d.msg.es) && (await v1(`select status from leg_charges where id = $1`, [t7b.cobro])).status === 'partially_refunded', 'ni sumando dos devoluciones');
    ok(!(await RD.devolverTramo(SIN, t7.cobro, 1, 'Prueba al revés', `dv3-${base}`)).ok, 'sin «Transacciones › aprobar» no se devuelve');
    const dvd = await RD.devolverTramo(SA, t7.cobro, t7.q.cliente, 'Prueba al revés: no llegó', `dv-${base}`);
    ok(dvd.ok && (await v1(`select count(*)::int as n from leg_charge_refunds where idem_key = $1`, [`dev-dv-${base}`])).n === 1, 'repetir la misma devolución (misma llave) no devuelve otra vez');

    console.log('\nA8. Doble webhook');
    const E8 = await M.repartidor(v1, RD, 'Eli');
    await tramo(E8, cli, 7000);
    // 7 dic · La semana que paga el barrido (sin «semana»): los lunes, barrerPagos paga la semana anterior a quien tiene saldo; con otra semana aquí,
    // el dinero devuelto se volvía a pagar en ese barrido y la prueba caía solo en lunes (corrida 47881755512).
    await RD.pagarSemana({ forzar: true });
    await RD.barrerPagos();
    const po = await v1(`select id::text, payout_id, amount_cents as m from driver_payouts where user_id = $1`, [E8]);
    ok(await RD.simResultadoPago(po.payout_id, 'failed'), 'el banco devuelve el payout (payout.failed)');
    const objeto = { id: po.payout_id, status: 'failed', amount: po.m, arrival_date: 0, failure_code: 'account_closed' };
    const cuenta = `acct_sim_drv-${E8}`;
    await M.montar(B).banco.registrarPayout(cuenta, objeto);
    await M.montar(B).banco.registrarPayout(cuenta, { ...objeto, status: 'paid' });
    await RD.barrerPagos(); await RD.barrerPagos();
    ok((await v1(`select count(*)::int as n from driver_ledger where payout_id = $1 and kind = 'payout_failed'`, [po.id])).n === 1, 'el mismo webhook dos veces (y un «paid» tarde): el dinero vuelve al saldo UNA vez');
    ok((await v1(`select count(*)::int as n from driver_payout_reversals where payout_id = $1`, [po.id])).n === 1 && (await v1(`select count(*)::int as n from sim_transfer_reversals where id = $1`, [`trr_sim_drvrev-${po.id}`])).n === 1, 'y la transferencia se revierte una vez');
    ok((await v1(`select status from driver_payouts where id = $1`, [po.id])).status === 'reversed' && (await RD.miSaldo(E8)).disponible === po.m, 'el pago queda «devuelto» y el dinero, disponible');
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === E8).length === 1, 'y la persona recibe un solo aviso');
    const ac = { id: cuenta, payouts_enabled: true, requirements: { currently_due: [] }, external_accounts: { data: [{ last4: '1111', available_payout_methods: ['standard'] }] } };
    // El webhook real (lib/stripe-eventos.ts › aplicarEstado, account.updated), en la misma transacción.
    const { cargar } = require('../lib/ts-servidor.cjs');
    const EV = cargar('apps/web/lib/stripe-eventos.ts', { '@/lib/correo/recibos': { reciboPedido: async () => undefined }, '@/lib/pedido-sin-cobro': { decirSinCobro: async () => true }, '@/lib/db': B, '@/lib/disputas': {} });
    const evAc = { id: `evt_ar_${base}`, type: 'account.updated', account: cuenta, data: { object: ac } };
    const w1 = (await enFila(() => conSp(() => EV.aplicarEstado(C, evAc)))).aplicado, w2 = (await enFila(() => conSp(() => EV.aplicarEstado(C, evAc)))).aplicado;
    const cta = await v1(`select bank_last4, instant_enabled, status from driver_stripe_accounts where user_id = $1`, [E8]);
    ok(w1 && w2 && cta.bank_last4 === '1111' && !cta.instant_enabled && cta.status === 'enabled', 'account.updated dos veces: la cuenta queda igual (banco nuevo, sin pago al momento)');

    console.log('\nA9. Doble toque en «Cobrar ahora»');
    const F9 = await M.repartidor(v1, RD, 'Fer');
    await tramo(F9, cli, 9000); await tramo(F9, cli, 9000);
    const s9 = await RD.miSaldo(F9);
    const x1 = await RD.cobrarAhora(F9, 500, `toque-${base}`), x2 = await RD.cobrarAhora(F9, 500, `toque-${base}`);   // $5 (el mínimo): cuatro con su cargo ($1.00, BJ) caben en el saldo
    ok(x1.ok && x2.ok && x1.pago === x2.pago && (await v1(`select count(*)::int as n from driver_payouts where user_id = $1`, [F9])).n === 1, `el mismo toque dos veces es UN pago (${x1.ok ? x1.pago : JSON.stringify(x1)})`);
    ok((await v1(`select count(*)::int as n from sim_transfers where id = $1`, [`tr_sim_drvpay-${x1.pago}`])).n === 1, 'y una transferencia');
    ok((await RD.miSaldo(F9)).saldo === s9.saldo - 500 - x1.cargo, `el saldo baja una vez, con su cargo (${x1.cargo})`);
    const x3 = await RD.cobrarAhora(F9, 500, `toque2-${base}`), x4 = await RD.cobrarAhora(F9, 500, `toque3-${base}`);
    ok(x3.ok && !x4.ok && /veces/.test(x4.msg.es), `las veces del día tienen tope (la tarifa: 2) («${x4.ok ? 'pasó' : x4.msg.es}»)`);
    const x5 = await RD.cobrarAhora(F9, 100, `poco-${base}`);
    ok(!x5.ok, 'y lo que pasa del mínimo o de las veces no sale');
    ok(!(await RD.cobrarAhora(F9, 600, 'corto')).ok, 'un toque sin su llave no paga');

    // 4 dic (revisión de 9w-2) · «Sin respuesta» con las tarjetas del simulador (pasarela.ts): ···· 0404 nada sale; ···· 0408 sale y la respuesta se pierde.
    console.log('\nA12. La retención de un tramo que Stripe no contesta');
    const CALLA = 'pm_sim_visa_0404', COBRA_CALLA = 'pm_sim_visa_0408';
    const q12 = await M.cotizacion(v1, 2700), leg12 = base + 920;
    for (const k of [920, 921, 922]) await tramoReal({ id: base + k, cliente: cli, estado: 'searching' });
    const r12 = await RD.retenerTramo({ tramo: leg12, clase: 'leg', quien: cli, pm: COBRA_CALLA, llave: `calla-${base}`, cotizacion: q12.id });
    const f12 = await v1(`select id::text, status, pi from leg_charges where idem_key = $1`, [`tramo:calla-${base}`]);
    ok(!r12.ok && f12?.status === 'pending' && f12.pi === null, `sin respuesta, el cobro sigue pendiente, no «fallido» (Stripe pudo retener) («${f12?.status}»)`);
    const r12x = await RD.retenerTramo({ tramo: leg12, clase: 'leg', quien: cli, pm: M.PM, llave: `calla-otra-${base}`, cotizacion: q12.id });
    ok(!r12x.ok && (await v1(`select count(*)::int as n from leg_charges where leg_id = $1`, [leg12])).n === 1, 'y la base no deja otro cobro del mismo tramo (sería una segunda retención)');
    const r12b = await RD.retenerTramo({ tramo: leg12, clase: 'leg', quien: cli, pm: COBRA_CALLA, llave: `calla-${base}`, cotizacion: q12.id });
    ok(r12b.ok && r12b.estado === 'retenido' && r12b.cobro === f12.id, `el reintento con la misma llave es el mismo cobro y queda retenido (${JSON.stringify(r12b).slice(0, 80)})`);
    ok((await v1(`select count(*)::int as n from sim_intents where metadata->>'leg' = $1`, [String(leg12)])).n === 1
      && (await v1(`select pi from leg_charges where id = $1`, [f12.id])).pi === `pi_sim_tramo-${f12.id}`, 'una sola retención en el simulador, con la llave tramo-<cobro>');
    const leg12c = base + 921, q12c = await M.cotizacion(v1, 2700);
    const r12c = await RD.retenerTramo({ tramo: leg12c, clase: 'leg', quien: cli, pm: CALLA, llave: `calla-nada-${base}`, cotizacion: q12c.id });
    ok(!r12c.ok && (await RD.sinRepartidor(leg12c)) === 0 && (await v1(`select status from leg_charges where leg_id = $1`, [leg12c])).status === 'pending',
      'sin respuesta y nadie lo toma: no se marca fallido a ciegas (sigue pendiente para la consulta)');
    const leg12d = base + 922, q12d = await M.cotizacion(v1, 2700);
    const r12d = await RD.retenerTramo({ tramo: leg12d, clase: 'leg', quien: cli, pm: 'pm_sim_visa_0002', llave: `rechazo-${base}`, cotizacion: q12d.id });
    ok(!r12d.ok && (await v1(`select status from leg_charges where leg_id = $1`, [leg12d])).status === 'failed', 'un rechazo de verdad sí queda fallido');

    console.log('\nA13. La captura de un tramo que Stripe no contesta, y la rechazada');
    const D13 = await M.repartidor(v1, RD, 'Dani');
    const leg13 = base + 923, q13 = await M.cotizacion(v1, 2800);
    await tramoReal({ id: leg13, cliente: cli, estado: 'accepted', drv: D13 });
    const h13 = await RD.retenerTramo({ tramo: leg13, clase: 'leg', quien: cli, pm: M.PM, llave: `cap-${base}`, cotizacion: q13.id });
    const pi13 = (await v1(`select pi from leg_charges where id = $1`, [h13.cobro])).pi;
    await v1(`update sim_intents set card = $2 where id = $1 returning id`, [pi13, CALLA]);
    const c13 = await RD.cobrarTramo(h13.cobro, D13);
    const g13 = await v1(`select status, failure_code from leg_charges where id = $1`, [h13.cobro]);
    ok(!c13.ok && g13.status === 'held' && g13.failure_code === 'cobrar:red', `sin respuesta, el cobro sigue retenido, no «fallido» («${g13.status}», ${g13.failure_code})`);
    const r13x = await RD.retenerTramo({ tramo: leg13, clase: 'leg', quien: cli, pm: M.PM, llave: `cap-otra-${base}`, cotizacion: q13.id });
    ok(!r13x.ok && (await v1(`select count(*)::int as n from leg_charges where leg_id = $1`, [leg13])).n === 1, 'y la base no deja otro cobro del mismo tramo (sería un doble cobro)');
    await v1(`update sim_intents set card = $2 where id = $1 returning id`, [pi13, COBRA_CALLA]);
    const c13b = await RD.cobrarTramo(h13.cobro, D13);
    ok(!c13b.ok && (await v1(`select status from leg_charges where id = $1`, [h13.cobro])).status === 'held' && (await v1(`select status from sim_intents where id = $1`, [pi13])).status === 'succeeded',
      'Stripe captura y la respuesta se pierde: sigue retenido en el libro');
    const c13c = await RD.cobrarTramo(h13.cobro, D13);
    const s13 = await v1(`select status, captured_cents from sim_intents where id = $1`, [pi13]);
    ok(c13c.ok && (await v1(`select status from leg_charges where id = $1`, [h13.cobro])).status === 'captured' && s13.captured_cents === (await v1(`select amount_cents from leg_charges where id = $1`, [h13.cobro])).amount_cents,
      `el reintento con la misma llave lo encuentra cobrado: cobrado una vez (${s13.captured_cents})`);
    await aEstado(leg13, 'delivered', D13);   // un repartidor lleva un tramo a la vez (delivery_legs_uno_en_curso)
    const leg13r = base + 924, q13r = await M.cotizacion(v1, 2800);
    await tramoReal({ id: leg13r, cliente: cli, estado: 'accepted', drv: D13 });
    const h13r = await RD.retenerTramo({ tramo: leg13r, clase: 'leg', quien: cli, pm: M.PM, llave: `cap-rechazo-${base}`, cotizacion: q13r.id });
    const pi13r = (await v1(`select pi from leg_charges where id = $1`, [h13r.cobro])).pi;
    await v1(`update sim_intents set status = 'canceled' where id = $1 returning id`, [pi13r]);
    const c13r = await RD.cobrarTramo(h13r.cobro, D13);
    ok(!c13r.ok && (await v1(`select status from leg_charges where id = $1`, [h13r.cobro])).status === 'released', 'un rechazo de verdad suelta la retención (soltarSuelta) y queda «soltado», no «fallido»');

  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
    for (const c of otros) { await c.query('rollback').catch(() => {}); await c.end().catch(() => {}); }
  }
}

// ── A11. A la vez (dos conexiones), después de A1–A10 (esa transacción tiene tomados los interruptores hasta que se deshace) ──
async function aLaVez() {
  if (SOLO_TEXTOS || !ENT.DBURL || process.env.STRIPE_SECRET_KEY) return;
  const M = require('../lib/repartidor-dinero.cjs');
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const otros = [];
  let flagsAntes = null;
  const base = (Date.now() % 1_000_000_000) * 1000 + 500;
  // 9w-12j4 (LAUNCH «alrevesLibro deja una semana 2099-W01») · Esta parte CONFIRMA de verdad (dos conexiones): su pago de la semana 2099-W01, el libro y el saldo de Gabi
  // quedaban en la base y rompían adm9w9b sobre una base reusada. Con la foto de ANTES (pruebas/lib/deshacer-base.cjs, la misma de prepararGuardado) se deshace todo al
  // terminar, bien o mal, y se comprueba tabla por tabla que la base quedó igual. Sin foto no se confirma nada.
  const DES = require('../lib/deshacer-base.cjs');
  let F = null, antes2099 = 0;
  try { const q0 = new Client({ connectionString: ENT.DBURL }); await q0.connect(); try { antes2099 = (await q0.query(`select count(*)::int as n from driver_payouts where week = '2099-W01'`)).rows[0].n; } finally { await q0.end(); } } catch (e) { ok(false, `A11: no se pudo mirar la base antes de empezar (${String(e.message).slice(0, 120)})`); return; }
  try { F = await DES.foto(ENT.DBURL); } catch (e) { ok(false, `A11: no se pudo tomar la foto de la base para dejarla como estaba (${String(e.message).slice(0, 160)}): no se confirma nada`); return; }
  try {
    console.log('\nA11. A la vez, de verdad (dos conexiones)');
    const S = new Client({ connectionString: ENT.DBURL }); await S.connect(); otros.push(S);
    const enS = { db: () => S, tx: async (f) => f(S) };
    const MS = M.montar(enS);
    flagsAntes = (await S.query(`select key, enabled, scope from feature_flags where key in ('repartidor.dinero', 'repartidor.cobrar_ahora')`)).rows;
    await S.query(`update feature_flags set enabled = true, scope = 'all' where key in ('repartidor.dinero', 'repartidor.cobrar_ahora')`);
    const v1S = async (q, p = []) => (await S.query(q, p)).rows[0];
    const G = await M.repartidor(v1S, MS.RD, 'Gabi'), cliS = await M.cliente(v1S, 'Cliente a la vez');
    // 9w-12 · Un tramo cobrado y entregado para G, de verdad (llave foránea de 0278), cada paso en su propia transacción (esta conexión no tiene una abierta).
    const enTx = async (t) => { try { return await S.query(`begin; ${t}; commit`); } catch (e) { await S.query('rollback'); throw e; } };
    const cobradoS = async (leg) => {
      const q = await M.cotizacion(v1S, 9000);
      await M.tramo(enTx, v1S, { id: leg, cliente: cliS, estado: 'accepted', drv: G });
      const r = await MS.RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cliS, pm: M.PM, llave: `av-${leg}`, cotizacion: q.id });
      await MS.RD.cobrarTramo(r.cobro, G); await M.estadoTramo(enTx, v1S, leg, 'delivered', G); await MS.RD.asentarEntrega(leg);
    };
    for (let k = 0; k < 3; k++) await cobradoS(base + 700 + k);
    const conexion = async () => { const c = new Client({ connectionString: ENT.DBURL }); await c.connect(); otros.push(c); await c.query('begin'); return c; };
    const libDe = (c) => M.montar({ db: () => c, tx: async (f) => f(c) }).RD;
    const espera = () => new Promise((r) => setTimeout(r, 800));
    // Dos pedidos a la vez por todo lo disponible (llaves distintas).
    const disp2 = (await libDe(S).miSaldo(G)).disponible, cargo = (k) => (k <= 5000 ? 100 : Math.ceil(k / 50));   // la tarifa de fábrica (BJ, 0317): $1.00 hasta $50 y 2 % encima
    const pide = (() => { let k = disp2 - 100; while (k > 0 && k + cargo(k) > disp2) k--; return k; })();
    const X2 = await conexion(), Y2 = await conexion();
    const q1 = await libDe(X2).cobrarAhora(G, pide, `todo1-${base}`);
    let listo2 = false;
    const q2p = libDe(Y2).cobrarAhora(G, pide, `todo2-${base}`).then((r) => { listo2 = true; return r; });
    await espera();
    ok(q1.ok && !listo2, `dos pedidos por todo lo disponible (${pide} de ${disp2}): el segundo espera`);
    await X2.query('commit');
    const q2 = await q2p;
    ok(!q2.ok && /más de lo que tienes disponible/.test(q2.msg.es), `y cuando el primero paga, el segundo «no sobregira» («${q2.ok ? 'pasó' : q2.msg.es}»)`);
    await Y2.query('rollback');
    // Otro tramo cobrado (lo de arriba dejó el saldo en casi nada).
    for (let k = 0; k < 2; k++) await cobradoS(base + 720 + k);
    // Dos toques a la vez con la MISMA llave.
    const X = await conexion(), Y = await conexion();
    const px = await libDe(X).cobrarAhora(G, 600, `vez-${base}`);
    let listo = false;
    const py = libDe(Y).cobrarAhora(G, 600, `vez-${base}`).then((r) => { listo = true; return r; });
    await espera();
    ok(px.ok && !listo, 'el segundo toque espera al primero (el saldo tomado)');
    await X.query('commit');
    const ry = await py;
    ok(ry.ok && px.ok && ry.pago === px.pago, `con la misma llave, el segundo lee el MISMO pago (${ry.ok ? ry.pago : JSON.stringify(ry)})`);
    await Y.query('commit');
    // Dos barridos del lunes a la vez (el saldo que quede, con otro tramo).
    await cobradoS(base + 710);
    const semana2 = '2099-W01';
    const X3 = await conexion(), Y3 = await conexion();
    const m1 = await libDe(X3).pagarSemana({ semana: semana2, forzar: true });
    let listo3 = false;
    const m2p = libDe(Y3).pagarSemana({ semana: semana2, forzar: true }).then((r) => { listo3 = true; return r; }, (e) => { listo3 = true; return e; });
    await espera();
    ok(m1 >= 1 && !listo3, `dos barridos del lunes a la vez: el segundo espera (${m1})`);
    await X3.query('commit');
    const m2 = await m2p;
    await Y3.query('commit');
    ok(m2 === 0 && (await v1S(`select count(*)::int as n from driver_payouts where user_id = $1 and week = $2`, [G, semana2])).n === 1, `y no paga otra vez ni falla (${m2 instanceof Error ? m2.message : m2})`);
    ok((await v1S(`select count(*)::int as n from driver_libro_cuadra() where user_id = $1`, [G])).n === 0 && (await v1S(`select balance_cents >= 0 as b from driver_balances where user_id = $1`, [G])).b, 'el saldo de Gabi sigue siendo la suma de su libro, y no bajó de cero');
    // Lo creado de esta parte queda pagado en el simulador (ni pendiente para otro barrido ni a medias).
    await MS.RD.barrerPagos().catch(() => undefined);
  } catch (e) {
    ok(false, `la parte A11 se cortó: ${e.stack || e.message}`);
  } finally {
    for (const c of otros.slice(1)) { await c.query('rollback').catch(() => {}); await c.end().catch(() => {}); }
    if (flagsAntes) for (const f of flagsAntes) await otros[0].query(`update feature_flags set enabled = $2, scope = $3 where key = $1`, [f.key, f.enabled, f.scope]).catch((e) => ok(false, `los interruptores no volvieron: ${e.message}`));
    if (flagsAntes) ok((await otros[0].query(`select count(*)::int as n from feature_flags where key in ('repartidor.dinero', 'repartidor.cobrar_ahora') and enabled`)).rows[0].n === flagsAntes.filter((f) => f.enabled).length, 'los interruptores quedan como estaban');
    if (otros[0]) await otros[0].end().catch(() => {});
    // La base como estaba: lo que esta parte confirmó se deshace con la foto, y se compara.
    const Cd = new Client({ connectionString: ENT.DBURL });
    try {
      await Cd.connect();
      const r = await DES.deshacer(Cd, F);
      ok(!r.distintas.length && !r.ajenas.length, `A11: la base quedó como estaba (semana 2099-W01, libro y saldo de Gabi deshechos)${r.distintas.length ? ': ' + r.distintas.slice(0, 5).join(', ') : ''}${r.ajenas.length ? ' · ajenas: ' + r.ajenas.slice(0, 3).join(' · ') : ''}`);
      const queda = (await Cd.query(`select count(*)::int as n from driver_payouts where week = '2099-W01'`)).rows[0].n;
      ok(queda === antes2099, `A11: no queda un pago de 2099-W01 de esta parte (antes ${antes2099}, después ${queda})`);
    } catch (e) { ok(false, `A11: no se pudo dejar la base como estaba: ${String(e.message).slice(0, 200)}`); }
    finally { await DES.soltar(F).catch(() => {}); await Cd.end().catch(() => {}); }
  }
}

// ── B. Los guardianes ──
// leg_charges_antes vive en la 0271 desde la revisión de 9w-4 (A2: el cobro sin dueño al soltar); los casos de su cuerpo siembran ahí (M71).
const M71 = 'packages/db/migrations/0271_despacho_tramos.sql';
const LCA = require('../lib/ultima-fn.cjs').archivoUltimaFn('leg_charges_antes');   // 9w-12i2: la 0291 la vuelve a definir
// 4 dic (segunda revisión de 9w-8) · driver_payouts_antes se volvió a definir en 0274 (el cargo con driver_cobro_cargo): los guardianes leen la ÚLTIMA definición
// (ultimaFn), así que sus defectos se siembran ahí (sembrados en 0269 ya no los ve nadie: tres casos de aquí caían en ac3bb4a).
const MP = 'packages/db/migrations/0278_dinero_repartidor_cierre.sql';   // 9w-12: la última driver_payouts_antes y driver_retenido
const MIG = 'packages/db/migrations/0269_repartidor_dinero.sql', RD = 'apps/web/lib/repartidor-dinero.ts', CO = 'apps/web/lib/conciliacion.ts', BA = 'apps/web/lib/barrido.ts', RP = 'apps/web/lib/reporte-diario.ts';
const ANCLA = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extra = (q) => `${ANCLA}\nexport const sembrado = () => \`${q}\`;`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['libroRepartidorSoloInsercion', 'el libro sin su trigger de solo inserción', MIG, 'create trigger driver_ledger_inmutable before update or delete on driver_ledger for each row execute function reparto_solo_insercion();', '', true],
  ['libroRepartidorSoloInsercion', 'los pagos sin «nada se borra»', MP, "if tg_op = 'DELETE' then raise exception 'driver_payouts: nada se borra (estados)'; end if;", '', true],
  ['libroRepartidorSoloInsercion', 'un código que corrige el libro con un update', RD, ANCLA, extra("update driver_ledger set amount_cents = 0 where id = $1"), true],
  ['libroRepartidorSoloInsercion', 'un código que borra un cobro de tramo', RD, ANCLA, extra("delete from leg_charges where id = $1"), true],
  ['libroRepartidorSoloInsercion', 'control: leer el libro', RD, ANCLA, extra("select amount_cents from driver_ledger where id = $1"), false],
  ['saldoEsElLibro', 'un código que escribe el saldo', RD, ANCLA, extra("update driver_balances set balance_cents = 0 where user_id = $1"), true],
  ['saldoEsElLibro', 'el saldo que puede bajar de cero', MIG, 'balance_cents bigint not null default 0 check (balance_cents >= 0),', 'balance_cents bigint not null default 0,', true],
  ['saldoEsElLibro', 'el saldo sin la marca del libro', MIG, "  if coalesce(current_setting('tl.saldo_libro', true), '') <> '1' then\n    raise exception 'driver_balances es un derivado del libro", "  if false then\n    raise exception 'driver_balances es un derivado del libro", true],
  ['saldoEsElLibro', 'el saldo que se suma en el servidor', RD, 'driver_saldo($1::uuid)::text as saldo', '(select sum(l.amount_cents) from driver_ledger l where l.user_id = $1::uuid)::text as saldo', true],
  ['saldoEsElLibro', 'el barrido que ya no compara saldo y libro', RD, 'from driver_libro_cuadra() order by user_id limit 20', 'from driver_balances where false limit 20', true],
  ['propinaIntegra', 'la propina con comisión en la base', LCA, "      new.city_id := base.city_id; new.operation_id := base.operation_id; new.driver_cents := new.amount_cents;", "      new.city_id := base.city_id; new.operation_id := base.operation_id; new.driver_cents := (new.amount_cents * 9) / 10;", true],
  ['propinaIntegra', 'el check de la propina entera, quitado', MIG, "  constraint leg_charges_propina check (kind <> 'tip' or (driver_cents = amount_cents and platform_cents = 0 and amount_cents <= 20000 and quote_id is null)),\n", '', true],
  ['propinaIntegra', 'la propina para cualquier repartidor', LCA, "        raise exception 'leg_charges: la propina es del repartidor que llevó el tramo %', new.leg_id;", '        null;', true],
  ['propinaIntegra', 'una regla de comisión en el dinero de los tramos', RD, ANCLA, extra("select bp from fee_rules where kind = 'tip'"), true],
  ['pagoRepartidorUnaVez', 'dos pagos del lunes por persona y semana', MIG, "create unique index if not exists driver_payouts_una_semana on driver_payouts (user_id, week) where kind = 'weekly';", "create index if not exists driver_payouts_una_semana on driver_payouts (user_id, week) where kind = 'weekly';", true],
  ['pagoRepartidorUnaVez', 'el lunes sin «on conflict do nothing»', RD, "'weekly:' || $1 || ':' || $2) on conflict do nothing`", "'weekly:' || $1 || ':' || $2)`", true],
  ['pagoRepartidorUnaVez', 'la transferencia con otra llave en cada vuelta', RD, 'idem: llaveDe(`drvpay-${id}`, p.kn)', 'idem: `drvpay-${id}-${Date.now()}`', true],
  ['pagoRepartidorUnaVez', 'mandar pasada la llave', RD, " and (sent_at is null or coalesce(key_from, sent_at) > now() - make_interval(hours => $2::int))`, [id, HORAS_LLAVE_STRIPE]));", "`, [id]));", true],
  ['pagoRepartidorUnaVez', 'el pago fallido que vuelve dos veces al saldo', MIG, "'payout_failed', new.amount_cents + new.fee_cents, new.id, 'pago-fallido:' || new.id)", "'payout_failed', new.amount_cents + new.fee_cents, new.id, 'pago-fallido:' || new.id || ':' || clock_timestamp())", true],
  // 9w-12r1 · leg_charge_refunds_antes vive ahora en 0310 (la segunda firma): el guardián mira la última definición.
  ['pagoRepartidorUnaVez', 'la misma devolución pedida otra vez, revisada como otra', 'packages/db/migrations/0310_devolucion_segunda_firma_y_varias_repartidor_12r1.sql', "    if exists (select 1 from leg_charge_refunds x where x.idem_key = new.idem_key) then return null; end if;\n", '', true],
  ['pagoRepartidorUnaVez', 'el mismo pago pedido otra vez, revisado como otro', MP, "    if exists (select 1 from driver_payouts x where x.idempotency_key = new.idempotency_key\n", "    if exists (select 1 from driver_payouts x where false\n", true],
  // 4 dic (revisión de 9w-2) · Lo que este archivo manda a Stripe va UNA vez y en su función (los guardianes de boletos y organizadores lo eximen entero).
  ['pagoRepartidorUnaVez', 'otra transferencia fuera de ejecutarPago', RD, ANCLA, `${ANCLA}\nexport async function otraT(d: string) { return pasarela.transferir({ centavos: 1, destino: d, grupo: "x", idem: "x", meta: {} }); }`, true],
  ['pagoRepartidorUnaVez', 'otra reversión fuera de su función', RD, ANCLA, `${ANCLA}\nexport async function otraR(t: string) { return pasarela.revertirTransferencia(t, 1, "x"); }`, true],
  ['pagoRepartidorUnaVez', 'otra retención fuera de retenerTramo', RD, ANCLA, `${ANCLA}\nexport async function otraH(pm: string) { return pasarela.retenerPlataforma({ centavos: 1, pm, idem: "x", grupo: "x", meta: {} }); }`, true],
  ['pagoRepartidorUnaVez', 'la pasarela con otro nombre', RD, ANCLA, `${ANCLA}\nconst P2 = pasarela;`, true],
  ['pagoRepartidorUnaVez', 'control: leer el modo de la pasarela', RD, ANCLA, `${ANCLA}\nexport const modoDeLaPasarela = () => pasarela.modo();`, false],
  ['cobrarAhoraNoSobregira', 'sin tomar el saldo antes de mirar', MP, '    perform 1 from driver_balances b where b.user_id = new.user_id for update;\n', '', true],
  ['cobrarAhoraNoSobregira', 'sin el cargo en la cuenta de lo disponible', MP, '    if new.amount_cents::bigint + new.fee_cents > disp then', '    if new.amount_cents::bigint > disp + 100 then', true],
  ['cobrarAhoraNoSobregira', 'lo que no volvió de un pago fallido se cobra otra vez', 'packages/db/migrations/1350_pagos_repartidor_decidir_revision.sql', "p.status = 'failed' and p.transfer_id is not null and p.reversal_id is null", "p.status = 'failed' and p.transfer_id is null", true],
  ['cobrarAhoraNoSobregira', 'el doble toque como dos pagos', RD, '`instant:${yo}:${token}`', '`instant:${yo}:${token}:${Date.now()}`', true],
  ['sinRepartidorSinCobro', 'el check «sin repartidor no hay cobro», quitado', MIG, "  constraint leg_charges_sin_repartidor_sin_cobro check (status not in ('captured', 'refunded', 'partially_refunded') or (driver_user is not null and captured_at is not null and pi is not null)),\n", '', true],
  ['sinRepartidorSinCobro', 'capturar antes de tener repartidor', RD, "  const t = await db().query(`update leg_charges set driver_user = $2::uuid where id = $1::bigint and status = 'held' and (driver_user is null or driver_user = $2::uuid)`, [cobro, repartidor]);\n  if (!t.rowCount) return no(\"Ese cobro es de otro repartidor.\", \"That charge belongs to another driver.\");\n  const r = await pasarela.capturarPlataforma(c.pi, c.monto);",
    "  const r = await pasarela.capturarPlataforma(c.pi, c.monto);\n  const t = await db().query(`update leg_charges set driver_user = $2::uuid where id = $1::bigint and status = 'held' and (driver_user is null or driver_user = $2::uuid)`, [cobro, repartidor]);\n  if (!t.rowCount) return no(\"Ese cobro es de otro repartidor.\", \"That charge belongs to another driver.\");", true],
  ['sinRepartidorSinCobro', 'sin repartidor, cobrar en vez de soltar', RD, '    const r = await soltarSuelta(c.pi, {', '    await pasarela.capturarPlataforma(c.pi, c.monto);\n    const r = await soltarSuelta(c.pi, {', true],
  ['costosConnect', 'el barrido que ya no estima Connect', BA, '        ["costoConnect", async () => (await import("./repartidor-dinero")).costoConnect()],\n', '', true],
  ['costosConnect', 'Connect sin su aviso', RD, '  if (x.tope > 0 && x.costo > x.tope) await', '  if (false) await', true],
  ['costosConnect', 'el reporte diario sin Connect', RP, 'Connect del mes ${usd(b.guardianes.connect_cents)}', 'Connect ${b.guardianes.connect_cents}', true],
  ['conciliacionDiaria', 'la conciliación sin los cargos de los tramos', CO, "from leg_charges where pi is not null and status <> 'pending'", "from leg_charges where false and pi is not null and status <> 'pending'", true],
  ['conciliacionDiaria', 'la conciliación sin las reversiones de los pagos', CO, 'from driver_payout_reversals\n', 'from driver_payouts\n', true],
  ['devolucionPreguntaALaPasarela', 'la devolución de un tramo sin su intención antes', RD, "  const m = (await db().query<{ gref: string | null }>(`update leg_charge_refunds set gateway_ref = case when sent_at is null then 'leg_charge_refunds:' || id else gateway_ref end, sent_at = coalesce(sent_at, now()), last_sent_at = greatest(last_sent_at, now()) where id = $1::bigint and status = 'pending' and manual_at is null returning gateway_ref as gref`, [r.id])).rows[0];",
    "  const m = { gref: `leg_charge_refunds:${r.id}` };", true],
  ['devolucionPreguntaALaPasarela', 'la reversión de un pago sin su dato buscable', RD, 'm.gref ? { tl_intencion: m.gref } : undefined', 'undefined', true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  await aLaVez();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
