// 3 dic (9w-2, decisiones AZ y BA) · El dinero del repartidor independiente: «Hecho» del bloque (plan repartidor-envios-mandao.md §8 9w-2): una semana
// simulada de 200 tramos que cuadra en CERO entre cobros, libro, transferencias y pagos. Contra la base de pruebas, con los archivos REALES de apps/web
// (lib/repartidor-dinero.ts y la pasarela con su simulador, cobros, dinero-alertas, pagos-banco; montaje en pruebas/lib/repartidor-dinero.cjs). TODO corre
// en UNA transacción que se deshace al final (los interruptores se encienden solo dentro de ella): la base queda como estaba.
//   La semana: 8 repartidores con su cuenta Express (simulador), un cliente, 200 tramos cotizados por la base (0268): 190 con repartidor (se retienen al
//   pedir, se cobran al «Recogí» y se asientan al entregar), 10 sin repartidor (se sueltan, nunca se cobran), una propina cada 4 tramos, 50 (entera al repartidor),
//   5 cancelaciones y 5 vueltas (enteras al repartidor), 8 devoluciones al cliente (To'Latino absorbe), 3 «Cobrar ahora» a mitad de semana, el pago del
//   lunes a todos, un payout que el banco devuelve (el dinero vuelve al saldo y la transferencia se revierte) y los demás pagados.
//   Cuadra: (1) lo cobrado en el simulador = lo cobrado en el libro, y lo devuelto, transferido, revertido y pagado igual; (2) el saldo guardado es la suma
//   del libro; (3) lo que entró a los repartidores = lo transferido neto + los cargos de «Cobrar ahora» + lo que queda en sus saldos; (4) lo cobrado − lo
//   devuelto − lo transferido neto − lo que queda a To'Latino − los saldos = 0.
// Uso: DATABASE_URL=… node pruebas/e2e/rep9w2.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
const M = require('../lib/repartidor-dinero.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
if (process.env.STRIPE_SECRET_KEY) { console.error('✗ esta prueba corre contra el simulador: quita STRIPE_SECRET_KEY'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const usd = (c) => `$${(Number(c) / 100).toFixed(2)}`;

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
  // 9w-12 · Los tramos son de verdad (llave foránea de 0278): pruebas/lib/repartidor-dinero.cjs › tramo / estadoTramo.
  const tramoReal = (o) => M.tramo((t) => suelta(t), v1, o), aEstado = (id, e, d) => M.estadoTramo((t) => suelta(t), v1, id, e, d);
  const t0 = Date.now();
  try {
    const { RD, P, avisados } = M.montar(B);
    await M.encender(v1);
    const ADM = (await v1(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id limit 1`)).id;
    const SA = { id: ADM, role: 'admin', cities: [], puede: () => true };
    console.log('1 · Ocho repartidores con su cuenta de pagos y un cliente');
    const D = [];
    for (const n of ['Ana', 'Beto', 'Ciro', 'Dora', 'Eli', 'Fer', 'Gabi', 'Hugo']) D.push(await M.repartidor(v1, RD, n));
    const cli = await M.cliente(v1, 'Cliente');
    const listas = (await v1(`select count(*)::int as n from driver_stripe_accounts where user_id = any($1::uuid[]) and status = 'enabled' and payouts_enabled and instant_enabled and simulated`, [D])).n;
    ok(listas === 8, `8 cuentas Express listas en el simulador (${listas})`);

    console.log('2 · La semana: 200 tramos');
    const base = (Date.now() % 1_000_000_000) * 1000;
    const tramos = [];
    let sinRep = 0, propinas = 0, falloRet = 0;
    for (let i = 0; i < 200; i++) {
      const leg = base + i, q = await M.cotizacion(v1, 800 + ((i * 137) % 9000));
      await tramoReal({ id: leg, cliente: cli, estado: i % 20 === 7 ? 'searching' : 'accepted', drv: i % 20 === 7 ? null : D[i % 8] });
      const r = await RD.retenerTramo({ tramo: leg, clase: 'leg', quien: cli, pm: M.PM, llave: `sem-${leg}`, cotizacion: q.id });
      if (!r.ok || r.estado !== 'retenido') { falloRet++; continue; }
      if (i % 20 === 7) { await aEstado(leg, 'no_driver'); sinRep += await RD.sinRepartidor(leg); continue; }
      const drv = D[i % 8];
      if (i % 4 === 0) { const t = await RD.retenerTramo({ tramo: leg, clase: 'tip', quien: cli, pm: M.PM, llave: `prop-${leg}`, propinaCents: 100 + (i % 7) * 50 }); if (t.ok) propinas++; }
      const c = await RD.cobrarTramo(r.cobro, drv);
      if (!c.ok) { falloRet++; continue; }
      await aEstado(leg, 'delivered', drv);
      await RD.asentarEntrega(leg);
      tramos.push({ leg, drv, cobro: r.cobro, q });
    }
    ok(falloRet === 0, `ningún tramo se quedó sin retener o sin cobrar (${falloRet})`);
    ok(sinRep === 10 && (await v1(`select count(*)::int as n from leg_charges where leg_id between $1 and $2 and status = 'released'`, [base, base + 199])).n === 10, `10 sin repartidor: soltados, nunca cobrados (${sinRep})`);
    const sueltos = (await v1(`select count(*)::int as n from sim_intents i join leg_charges c on c.pi = i.id where c.leg_id between $1 and $2 and c.status = 'released' and i.status = 'canceled' and coalesce(i.captured_cents, 0) = 0`, [base, base + 199])).n;
    ok(sueltos === 10, `y en el simulador, soltados sin cobrar (${sueltos})`);
    ok(propinas === 50, `50 propinas retenidas (${propinas})`);
    const tipMal = (await v1(`select count(*)::int as n from leg_charges t where t.leg_id between $1 and $2 and t.kind = 'tip' and (t.status <> 'captured' or t.driver_cents <> t.amount_cents or t.platform_cents <> 0
       or t.driver_user is distinct from (select l.driver_user from leg_charges l where l.leg_id = t.leg_id and l.kind = 'leg' and l.status = 'captured'))`, [base, base + 199])).n;
    ok(tipMal === 0, `cada propina cobrada, entera, para el repartidor que llevó el tramo (${tipMal} mal)`);
    // Cancelaciones y vueltas: su cargo, entero al repartidor.
    let extras = 0;
    for (let k = 0; k < 10; k++) {
      const leg = base + 500 + k, q = await M.cotizacion(v1, 2000 + k * 300);
      // La cancelación se cobra con el repartidor en camino (aceptado); la vuelta, volviendo.
      await tramoReal({ id: leg, cliente: cli, estado: k < 5 ? 'accepted' : 'returning', drv: D[k % 8] });
      const x = await RD.cobrarAlRepartidor({ tramo: leg, clase: k < 5 ? 'cancel' : 'return', quien: cli, pm: M.PM, llave: `ext-${leg}`, cotizacion: q.id, repartidor: D[k % 8] });
      if (x.ok) extras++;
      await aEstado(leg, k < 5 ? 'cancelled' : 'returned', D[k % 8]);   // un repartidor lleva un tramo a la vez (delivery_legs_uno_en_curso)
    }
    ok(extras === 10, `5 cancelaciones y 5 vueltas cobradas, enteras al repartidor (${extras})`);
    // Repetir la entrega no paga dos veces.
    const antes = (await v1(`select count(*)::int as n from driver_ledger where leg_id between $1 and $2`, [base, base + 599])).n;
    for (const t of tramos.slice(0, 20)) await RD.asentarEntrega(t.leg);
    ok((await v1(`select count(*)::int as n from driver_ledger where leg_id between $1 and $2`, [base, base + 599])).n === antes, `repetir «Entregado» en 20 tramos no asienta otra vez (${antes} asientos)`);
    // Devoluciones al cliente (To'Latino absorbe: el libro del repartidor no se mueve).
    const libroAntes = (await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = any($1::uuid[])`, [D])).s;
    let devs = 0;
    for (let k = 0; k < 8; k++) {
      const t = tramos[k * 11], monto = k % 2 ? t.q.cliente : Math.max(1, Math.floor(t.q.cliente / 3));
      const d = await RD.devolverTramo(SA, t.cobro, monto, 'Prueba: el cliente reclamó', `dev-${t.leg}`);
      if (d.ok) devs++;
    }
    ok(devs === 8, `8 devoluciones al cliente hechas (${devs})`);
    ok((await v1(`select coalesce(sum(amount_cents), 0)::int as s from driver_ledger where user_id = any($1::uuid[])`, [D])).s === libroAntes, 'devolver al cliente no le quita nada al repartidor');

    console.log('3 · «Cobrar ahora» a mitad de semana');
    let inst = 0;
    for (const [k, u] of D.slice(0, 3).entries()) {
      const disp = (await RD.miSaldo(u)).disponible, pide = Math.floor(disp / (k + 2));
      const r = await RD.cobrarAhora(u, pide, `toque-${k}-${base}`);
      if (r.ok && r.estado === 'in_transit') inst++;
      else console.log(`    (cobrar ahora ${k}: ${JSON.stringify(r)})`);
    }
    ok(inst === 3, `3 pagos al momento, en camino (${inst})`);
    const cargos = (await v1(`select coalesce(sum(fee_cents), 0)::int as s from driver_payouts where user_id = any($1::uuid[]) and kind = 'instant'`, [D])).s;
    ok(cargos > 0, `con su cargo, calculado por la base (${usd(cargos)})`);

    console.log('4 · El lunes');
    // 7 dic · La semana que paga el barrido (semanaAPagar: la anterior): los lunes, barrerPagos paga esa semana a quien tiene saldo; con la semana en curso
    // aquí, el lunes pagaba otra vez lo devuelto y la prueba caía solo en lunes (corrida 47881755512).
    const semana = (await RD.semanaAPagar()).semana;
    const n1 = await RD.pagarSemana({ semana, forzar: true });
    const n2 = await RD.pagarSemana({ semana, forzar: true });
    ok(n1 === 8 && n2 === 0, `un pago por repartidor (${n1}); el mismo barrido otra vez no paga otro (${n2})`);
    await RD.barrerPagos();
    // Los 3 al momento llegan el mismo día (el simulador los da por pagados en esa vuelta del barrido); los 8 semanales siguen en camino (1 a 2 días).
    const enCamino = (await v1(`select count(*) filter (where kind = 'weekly' and status = 'in_transit')::int as s, count(*) filter (where kind = 'instant' and status = 'paid')::int as i
                                  from driver_payouts where user_id = any($1::uuid[])`, [D]));
    ok(enCamino.s === 8 && enCamino.i === 3, `los 8 semanales transferidos y en camino al banco; los 3 al momento, ya en el banco (${enCamino.s}, ${enCamino.i})`);
    // 11 dic (REP) · Los avisos se cuentan SOLO los de estas personas: el barrido mira toda la base, y la base de pruebas es compartida (filas que otras
    // pruebas dejaron, p. ej. el pago «revertido» de nota9u2, reciben su propio aviso aquí). Antes contaba todos y caía según qué había corrido antes.
    const deEllos = (t) => avisados.filter((a) => a.t === t && D.includes(a.u));
    ok(deEllos('drv_pago_enviado').length === 11, 'cada repartidor recibe «Te mandamos …» por cada pago');
    const saldosLunes = (await v1(`select coalesce(sum(driver_saldo(u)), 0)::int as s from unnest($1::uuid[]) u`, [D])).s;
    ok(saldosLunes === 0, `después del lunes, ningún saldo queda (${usd(saldosLunes)})`);
    // El banco devuelve uno; los demás llegan.
    const pos = (await suelta(`select id::text, payout_id from driver_payouts where user_id = any($1::uuid[]) and status = 'in_transit' order by driver_payouts.id`, [D])).rows;
    const cae = pos[pos.length - 1];
    const quien = (await v1(`select user_id::text as u, amount_cents as m, fee_cents as f from driver_payouts where id = $1`, [cae.id]));
    // 11 dic (REP) · Lo que el barrido encuentra en una base de verdad: (a) 500 pagos de otra persona que fallaron antes en la ventana de dos días y ya
    // tienen su aviso y su alerta (un lote que el banco devolvió); (b) uno ajeno que falló y todavía no tiene ni aviso ni alerta (como el que deja nota9u2).
    // Sembrados como los deja la base (sin sus triggers: su asiento y su reversión no hacen falta aquí), dentro de la misma transacción que se deshace.
    // Antes el barrido tomaba los 500 más viejos de la ventana, avisados o no: el de esta semana nunca recibía su aviso.
    const otro = await M.cliente(v1, 'Otro'), ajeno = await M.cliente(v1, 'Ajeno');
    await suelta(`set local session_replication_role = replica;
      insert into driver_payouts (user_id, city_id, kind, amount_cents, stripe_account_id, transfer_id, payout_id, reversal_id, status, idempotency_key, simulated, transferred_at, failed_at, reversed_at)
        select '${otro}', 'hzl', 'instant', 100, 'acct_sim_viejos-${base}', 'tr_sim_v${base}-' || g, 'po_sim_v${base}-' || g, 'trr_sim_v${base}-' || g, 'reversed', 'viejo-${base}-' || g, true,
               now() - interval '1 hour', now() - interval '1 hour', now() - interval '1 hour' from generate_series(1, 500) g;
      insert into notif_once (key) select 'drv-po-falla:' || id || ':' || user_id from driver_payouts where idempotency_key like 'viejo-${base}-%';
      insert into money_alerts (kind, subject_id, city_id, amount_cents) select 'payout_failed', 'driver_payouts:' || id, 'hzl', 100 from driver_payouts where idempotency_key like 'viejo-${base}-%';
      insert into driver_payouts (user_id, city_id, kind, amount_cents, stripe_account_id, transfer_id, payout_id, reversal_id, status, idempotency_key, simulated, transferred_at, failed_at, reversed_at)
        values ('${ajeno}', 'hzl', 'instant', 500, 'acct_sim_ajeno-${base}', 'tr_sim_a${base}', 'po_sim_a${base}', 'trr_sim_a${base}', 'reversed', 'ajeno-${base}', true, now() - interval '2 hours', now() - interval '2 hours', now() - interval '2 hours');
      set local session_replication_role = origin`);
    const alertasViejas = async () => (await v1(`select count(*)::int as n from money_alerts a join driver_payouts d on 'driver_payouts:' || d.id = a.subject_id where d.user_id = $1`, [otro])).n;
    ok(await alertasViejas() === 500, 'en la ventana, 500 pagos fallidos de otra persona que ya tienen su aviso y su alerta, y uno ajeno sin ninguno de los dos');
    ok(await RD.simResultadoPago(cae.payout_id, 'failed'), 'el banco devuelve un payout (webhook payout.failed por el mismo camino)');
    ok(await RD.simResultadoPago(cae.payout_id, 'failed'), 'y el mismo webhook otra vez no hace nada nuevo');
    for (const p of pos.slice(0, -1)) await RD.simResultadoPago(p.payout_id, 'paid');
    ok(pos.length === 8, `los 8 semanales en camino (${pos.length})`);
    await RD.barrerPagos();
    await RD.barrerPagos();
    const fp = await v1(`select status, reversal_id from driver_payouts where id = $1`, [cae.id]);
    ok(fp.status === 'reversed' && /^trr_sim_/.test(fp.reversal_id ?? ''), `el pago fallido: transferencia revertida (${fp.status}, ${fp.reversal_id})`);
    ok((await v1(`select count(*)::int as n from driver_ledger where payout_id = $1 and kind = 'payout_failed'`, [cae.id])).n === 1, 'su vuelta al saldo, una vez');
    ok((await RD.miSaldo(quien.u)).disponible === quien.m + quien.f, `el dinero (y el cargo) volvió a su saldo y está disponible (${usd(quien.m + quien.f)})`);
    ok(deEllos('drv_pago_fallido').length === 1 && avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === quien.u && a.o?.unaVez === `drv-po-falla:${cae.id}`).length === 1,
      'la persona recibe «Tu pago no llegó al banco», una vez (aunque haya 500 fallidos más viejos en la ventana)');
    const alEquipo = await v1(`select count(*)::int as n from money_alerts where kind = 'payout_failed' and subject_id = $1`, [`driver_payouts:${cae.id}`]);
    ok(alEquipo.n === 1, 'y el equipo, su alerta «payout_failed», una');
    const aj = await v1(`select id::text from driver_payouts where idempotency_key = $1`, [`ajeno-${base}`]);
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === ajeno).length === 1
      && (await v1(`select count(*)::int as n from money_alerts where kind = 'payout_failed' and subject_id = $1`, [`driver_payouts:${aj.id}`])).n === 1,
      'el ajeno que faltaba también recibe su aviso y su alerta, una vez');
    ok(avisados.filter((a) => a.t === 'drv_pago_fallido' && a.u === otro).length === 0 && await alertasViejas() === 500, 'los 500 que ya los tenían no se repasan: ni otro aviso ni otra alerta');
    ok((await v1(`select count(*)::int as n from driver_payouts where user_id = any($1::uuid[]) and status = 'paid'`, [D])).n === 10, 'los otros 10 pagos, pagados (7 semanales y 3 al momento)');

    console.log('5 · Cuadra en cero');
    const ids = { legs: [base, base + 599] };
    const L = await v1(`select coalesce(sum(amount_cents), 0)::bigint as cobrado, coalesce(sum(driver_cents), 0)::bigint as repartidor, coalesce(sum(platform_cents), 0)::bigint as plataforma, count(*)::int as n
                          from leg_charges where leg_id between $1 and $2 and status in ('captured', 'partially_refunded', 'refunded')`, ids.legs);
    // 4 dic (revisión de 9w-2) · Lo del simulador se suma SOLO del simulador (por la metadata «leg» que la pasarela le pone a cada intento, como Stripe), sin
    // pasar por leg_charges: así (1) compara dos fuentes y no el libro consigo mismo.
    const TRAMO = `case when i.metadata->>'leg' ~ '^[0-9]{1,18}$' then (i.metadata->>'leg')::bigint end between $1 and $2`;
    const S = await v1(`select coalesce(sum(i.captured_cents), 0)::bigint as s, count(*)::int as n from sim_intents i where i.status = 'succeeded' and ${TRAMO}`, ids.legs);
    const Rl = await v1(`select coalesce(sum(r.amount_cents), 0)::bigint as s from leg_charge_refunds r join leg_charges c on c.id = r.charge_id where c.leg_id between $1 and $2 and r.status = 'done'`, ids.legs);
    const Rs = await v1(`select coalesce(sum(x.amount_cents), 0)::bigint as s from sim_refunds x join sim_intents i on i.id = x.payment_intent where ${TRAMO}`, ids.legs);
    const Tl = await v1(`select coalesce(sum(amount_cents), 0)::bigint as s from driver_payouts where user_id = any($1::uuid[]) and transfer_id is not null`, [D]);
    const Ts = await v1(`select coalesce(sum(t.amount_cents), 0)::bigint as s from sim_transfers t where t.destination in (select stripe_account_id from driver_stripe_accounts where user_id = any($1::uuid[]))`, [D]);
    const Vl = await v1(`select coalesce(sum(v.amount_cents), 0)::bigint as s from driver_payout_reversals v join driver_payouts p on p.id = v.payout_id where p.user_id = any($1::uuid[]) and v.status = 'done'`, [D]);
    const Vs = await v1(`select coalesce(sum(r.amount_cents), 0)::bigint as s from sim_transfer_reversals r join sim_transfers t on t.id = r.transfer_id where t.destination in (select stripe_account_id from driver_stripe_accounts where user_id = any($1::uuid[]))`, [D]);
    const Pl = await v1(`select coalesce(sum(amount_cents), 0)::bigint as s from driver_payouts where user_id = any($1::uuid[]) and status = 'paid'`, [D]);
    const Ps = await v1(`select coalesce(sum(amount_cents), 0)::bigint as s from sim_payouts where status = 'paid' and destination in (select stripe_account_id from driver_stripe_accounts where user_id = any($1::uuid[]))`, [D]);
    const Fe = await v1(`select coalesce(sum(fee_cents), 0)::bigint as s from driver_payouts where user_id = any($1::uuid[]) and status not in ('failed', 'reversed')`, [D]);
    const Sa = await v1(`select coalesce(sum(balance_cents), 0)::bigint as s from driver_balances where user_id = any($1::uuid[])`, [D]);
    const Li = await v1(`select coalesce(sum(amount_cents), 0)::bigint as s, coalesce(sum(amount_cents) filter (where kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay')), 0)::bigint as entra from driver_ledger where user_id = any($1::uuid[])`, [D]);
    const N = (x) => Number(x.s ?? x);
    console.log(`    ${L.n} cobros · cobrado ${usd(L.cobrado)} (repartidores ${usd(L.repartidor)}, To'Latino ${usd(L.plataforma)}) · devuelto ${usd(N(Rl))} · transferido ${usd(N(Tl))} − revertido ${usd(N(Vl))} · pagado ${usd(N(Pl))} · cargos ${usd(N(Fe))} · saldos ${usd(N(Sa))}`);
    ok(Number(L.cobrado) === N(S) && L.n === S.n, `(1) lo cobrado en el libro = lo capturado en el simulador (${usd(L.cobrado)} / ${usd(N(S))}; ${L.n} / ${S.n} cobros)`);
    ok(N(Rl) === N(Rs) && N(Rl) > 0, `(1) lo devuelto en el libro = lo devuelto en el simulador (${usd(N(Rl))} / ${usd(N(Rs))})`);
    ok(N(Tl) === N(Ts) && N(Vl) === N(Vs), `(1) transferido y revertido iguales en el libro y en el simulador (${usd(N(Tl))}/${usd(N(Ts))}, ${usd(N(Vl))}/${usd(N(Vs))})`);
    ok(N(Pl) === N(Ps) && N(Pl) === N(Tl) - N(Vl), `(1) lo pagado al banco = lo pagado en el simulador = lo transferido neto (${usd(N(Pl))})`);
    ok(N(Li) === N(Sa) && (await v1(`select count(*)::int as n from driver_libro_cuadra() where user_id = any($1::uuid[])`, [D])).n === 0, `(2) el saldo guardado es la suma del libro (${usd(N(Sa))})`);
    ok(Number(Li.entra) === Number(L.repartidor), `(3a) lo que entró a los libros = lo de los repartidores en los cobros (${usd(Li.entra)})`);
    ok(Number(Li.entra) - (N(Tl) - N(Vl)) - N(Fe) - N(Sa) === 0, `(3) lo de los repartidores − transferido neto − cargos − saldos = ${usd(Number(Li.entra) - (N(Tl) - N(Vl)) - N(Fe) - N(Sa))}`);
    // (4) Con el dinero del SIMULADOR (lo que de verdad entró, salió y se transfirió): lo que queda en la plataforma = lo de To'Latino según el libro
    // (su parte de los cobros − lo devuelto + los cargos de «Cobrar ahora») + lo que todavía se les debe a los repartidores (sus saldos).
    const cero = N(S) - N(Rs) - (N(Ts) - N(Vs)) - (Number(L.plataforma) - N(Rl) + N(Fe)) - N(Sa);
    ok(cero === 0, `(4) cobrado − devuelto − transferido neto (simulador) − lo de To'Latino − saldos (libro) = ${usd(cero)}`);
    const cx = await v1(`select cuentas, pagos, costo_cents::int as costo from connect_costo_mes()`);
    ok(cx.cuentas >= 8 && cx.pagos >= 11 && cx.costo > 0, `Costos › Connect del mes: ${cx.cuentas} cuentas, ${cx.pagos} pagos, ${usd(cx.costo)}`);
  } catch (e) {
    ok(false, `la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
