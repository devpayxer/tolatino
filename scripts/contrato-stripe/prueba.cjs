/* Contrato con Stripe: el código real de la pasarela (no el simulador) contra stripe-mock, que valida cada llamada contra
   la especificación oficial de la API (rutas, parámetros y tipos). Si mandamos un parámetro que Stripe no acepta, falla. */
process.env.STRIPE_SECRET_KEY = 'sk_test_123';
process.env.STRIPE_API_BASE = process.env.STRIPE_API_BASE || 'http://127.0.0.1:12111';
const { pasarela, evidenciaStripe, CALENDARIO } = require(process.env.CONTRATO_OUT + '/pagos/pasarela.js');
const { formulario, firmaValida } = require(process.env.CONTRATO_OUT + '/pagos/stripe.js');
const crypto = require('crypto');
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
(async () => {
  ok(pasarela.modo() === 'stripe', 'con clave: modo Stripe');
  ok(formulario({ a: { b: 1 }, c: ['x', 'y'], d: [{ e: 2 }] }).join('&') === 'a%5Bb%5D=1&c%5B0%5D=x&c%5B1%5D=y&d%5B0%5D%5Be%5D=2', 'codifica objetos anidados como Stripe');
  const acct = await pasarela.cuentaCrear('sabor-dominicano', 'Sabor Dominicano'); ok(/^acct_/.test(acct), 'crear cuenta Express (accounts)');
  const link = await pasarela.cuentaEnlace(acct, 'https://pruebas.tolatino.com/panel/x/cobros?vuelta=1', 'https://pruebas.tolatino.com/panel/x/cobros?otra=1'); ok(/^https?:/.test(link), 'enlace de alta (account_links)');
  const login = await pasarela.cuentaPanel(acct); ok(/^https?:/.test(login), 'panel de Stripe (login_links)');
  const e = await pasarela.cuentaLeer(acct); ok(e && typeof e.cargos === 'boolean' && Array.isArray(e.pide), 'leer estado de la cuenta');
  ok(await pasarela.cuentaPagos(acct, true), 'pausar pagos al banco: calendario manual (accounts)');
  ok(await pasarela.cuentaPagos(acct, false), 'reanudar pagos: semanal los martes (accounts)');
  // LAUNCH 877 · delay_days «minimum» va en el calendario semanal (la especificación lo acepta como cadena; un valor inventado lo rechaza): lo de arriba ya
  // lo mandó en cuentaCrear y cuentaPagos; aquí, que de verdad va y que la especificación no lo deja pasar con otra palabra.
  ok(formulario({ settings: { payouts: CALENDARIO(false) } }).includes('settings%5Bpayouts%5D%5Bschedule%5D%5Bdelay_days%5D=minimum'), 'el calendario semanal lleva delay_days=minimum');
  let malo = ''; try { await require(process.env.CONTRATO_OUT + '/pagos/stripe.js').stripe('POST', `/v1/accounts/${acct}`, { settings: { payouts: { schedule: { interval: 'weekly', weekly_anchor: 'tuesday', delay_days: 'pronto' } } } }); } catch (x) { malo = String(x && x.message); }
  const cde = await pasarela.carteraDe('pm_card_visa'); ok(cde !== 'sin_respuesta', 'C-7b · con qué cartera es un método de pago (payment_methods/{id}) · ' + cde);
  ok(/delay_days/.test(malo), 'y la especificación rechaza otra palabra en delay_days (el contrato de verdad la mira)');
  // 9w-2 · El repartidor independiente: su cuenta Express de PERSONA (solo transfers, pagos manuales), su estado (con el pago al momento) y el payout que
  // To'Latino manda desde su cuenta (Stripe-Account): el del lunes (standard) y «Cobrar ahora» (instant).
  const dacct = await pasarela.cuentaRepartidorCrear('00000000-0000-4000-8000-000000000002', 'Pedro R'); ok(/^acct_/.test(dacct), 'repartidor: cuenta Express de persona, solo transfers, pagos manuales (accounts)');
  const de = await pasarela.cuentaRepartidorLeer(dacct); ok(de && typeof de.pagos === 'boolean' && typeof de.instante === 'boolean' && Array.isArray(de.pide), 'repartidor: leer su cuenta (pagos y pago al momento)');
  const po1 = await pasarela.pagarCuentaRepartidor({ cuenta: dacct, centavos: 4200, instante: false, idem: 'drvpo-c1-' + Date.now(), meta: { driver_payout: '1', tl_intencion: 'driver_payouts:1' } });
  ok(po1.ok && /^po_/.test(po1.id), 'repartidor: payout standard desde su cuenta (payouts con Stripe-Account)');
  const po2 = await pasarela.pagarCuentaRepartidor({ cuenta: dacct, centavos: 2500, instante: true, idem: 'drvpo-c2-' + Date.now(), meta: { driver_payout: '2', tl_intencion: 'driver_payouts:2' } });
  ok(po2.ok && /^po_/.test(po2.id), 'repartidor: payout instant («Cobrar ahora»)');
  const dir = await pasarela.cobrarDirecto({ centavos: 1499, pm: 'pm_card_visa', cliente: null, idem: 'contrato-pro-' + Date.now(), meta: { business_id: 'sabor-dominicano', kind: 'pro' } });
  ok(dir.ok || /requires_/.test(dir.codigo), 'cobro de Pro: payment_intents off_session con confirm (parámetros válidos)');
  const r = await pasarela.retener({ centavos: 2500, comision: 220, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-' + Date.now(), meta: { order: '1001', business_id: 'sabor-dominicano' } });
  // stripe-mock no guarda estado: responde «requires_payment_method»; lo que importa es que aceptó cada parámetro.
  ok(r.ok || r.codigo === 'requires_payment_method', 'retener: payment_intents con captura manual, comisión y destino (parámetros válidos)');
  // 9al-3 (BQ) · Con alcohol, el cobro sale a nombre del negocio: on_behalf_of = la MISMA cuenta que transfer_data[destination] (Stripe lo pide así con
  // tarjeta), en retener y en cobrarFuera; stripe-mock lo valida contra la especificación. Sin aNombreDe no se manda (lo de siempre); con otra cuenta,
  // no sale nada. Se mira el cuerpo que de verdad salió (fetch).
  const cuerpos = [], fetch0 = global.fetch;
  global.fetch = async (u, o) => { if (o && o.method === 'POST' && /\/v1\/payment_intents$/.test(String(u))) cuerpos.push(String(o.body)); return fetch0(u, o); };
  const obo1 = await pasarela.retener({ centavos: 2600, comision: 230, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-alc-' + Date.now(), meta: { order: '1002', business_id: 'sabor-dominicano' }, aNombreDe: acct });
  const cOb = new URLSearchParams(cuerpos.pop() || '');
  ok((obo1.ok && obo1.aNombreDe === acct) || obo1.codigo === 'requires_payment_method', 'alcohol: retener con on_behalf_of (parámetro válido en la especificación)');
  ok(cOb.get('on_behalf_of') === acct && cOb.get('transfer_data[destination]') === acct && cOb.get('application_fee_amount') === '230' && cOb.get('capture_method') === 'manual', 'alcohol: el cuerpo lleva on_behalf_of = destino, con la comisión y la captura manual de siempre');
  const obo2 = await pasarela.cobrarFuera({ centavos: 1800, comision: 160, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-alc-fuera-' + Date.now(), meta: { order: '1002', business_id: 'sabor-dominicano' }, aNombreDe: acct });
  const cOf = new URLSearchParams(cuerpos.pop() || '');
  ok((obo2.ok || /requires_|succeeded/.test(obo2.codigo)) && cOf.get('on_behalf_of') === acct && cOf.get('transfer_data[destination]') === acct, 'alcohol: cobro fuera de sesión con on_behalf_of = destino (parámetro válido)');
  const n0 = cuerpos.length;
  const otra = await pasarela.retener({ centavos: 2600, comision: 230, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-alc-otra-' + Date.now(), meta: { order: '1003', business_id: 'sabor-dominicano' }, aNombreDe: 'acct_otra_cuenta' });
  ok(!otra.ok && otra.codigo === 'a_nombre_de' && cuerpos.length === n0, 'alcohol: a nombre de OTRA cuenta que el destino no se manda (a_nombre_de, nada sale)');
  const sin = await pasarela.retener({ centavos: 2500, comision: 220, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-sin-' + Date.now(), meta: { order: '1004', business_id: 'sabor-dominicano' } });
  const cSin = cuerpos.pop() || '';
  ok((sin.ok ? !('aNombreDe' in sin) : true) && !/on_behalf_of/.test(cSin) && /transfer_data%5Bdestination%5D=/.test(cSin), 'sin alcohol: ni on_behalf_of en el cuerpo ni aNombreDe en la respuesta (lo de siempre)');
  global.fetch = fetch0;
  // 9al-3 · stripe-mock no guarda estado y contesta «requires_payment_method»: lo de arriba prueba el cuerpo, no la respuesta «ok». La respuesta se prueba
  // con el simulador (acct_sim_ / pm_sim_), con un doble de sim_intents en memoria en lugar del doble de la base (solo estas consultas; lo demás, igual).
  {
    const D = require(process.env.CONTRATO_OUT + '/db.js'), db0 = D.db, sim = new Map();
    const qSim = async (sql, v = []) => {
      const t = sql.trim();
      if (/^insert into sim_intents \(id, amount_cents, fee_cents, destination, status, card, on_behalf_of, metadata\) values \(\$1, \$2, \$3, \$4, \$5, \$6, \$8, \$7::jsonb\) on conflict \(id\) do nothing$/.test(t)) { if (sim.has(v[0])) return { rows: [], rowCount: 0 }; sim.set(v[0], { id: v[0], status: v[4], obo: v[7] }); return { rows: [], rowCount: 1 }; }
      if (/^insert into sim_intents \(id, amount_cents, fee_cents, destination, status, captured_cents, card, capture_method, on_behalf_of, metadata\) values .* on conflict \(id\) do nothing$/.test(t)) { if (sim.has(v[0])) return { rows: [], rowCount: 0 }; sim.set(v[0], { id: v[0], status: v[4], obo: v[8] }); return { rows: [], rowCount: 1 }; }
      if (/^select (id, )?status from sim_intents where id = \$1$/.test(t)) { const x = sim.get(v[0]); return { rows: x ? [{ id: x.id, status: x.status }] : [], rowCount: x ? 1 : 0 }; }
      return db0().query(sql, v);
    };
    D.db = () => ({ query: qSim, connect: async () => ({ query: qSim, release: () => undefined }) });
    try {
      const S = 'acct_sim_contrato-alcohol', k = 'contrato-sim-' + Date.now();
      const s1 = await pasarela.retener({ centavos: 2600, comision: 230, destino: S, pm: 'pm_sim_visa_4242', cliente: null, idem: k, meta: { order: '1005' }, aNombreDe: S });
      ok(s1.ok && s1.estado === 'retenido' && s1.aNombreDe === S && s1.pi === `pi_sim_${k}-a-${S}` && sim.get(s1.pi).obo === S, 'alcohol (simulador): retener contesta «ok» con aNombreDe, con la llave del vendedor, y lo guarda');
      const s1b = await pasarela.retener({ centavos: 2600, comision: 230, destino: S, pm: 'pm_sim_visa_4242', cliente: null, idem: k, meta: { order: '1005' }, aNombreDe: S });
      ok(s1b.ok && s1b.pi === s1.pi && s1b.aNombreDe === S, 'alcohol (simulador): el reintento (el intento que ya estaba) también dice aNombreDe');
      const s2 = await pasarela.cobrarFuera({ centavos: 1800, comision: 160, destino: S, pm: 'pm_sim_visa_4242', cliente: null, idem: k + '-f', meta: { order: '1005' }, aNombreDe: S });
      ok(s2.ok && s2.aNombreDe === S && sim.get(`pi_sim_${k}-f-a-${S}`).obo === S, 'alcohol (simulador): cobrarFuera contesta «ok» con aNombreDe');
      const s3 = await pasarela.retener({ centavos: 2500, comision: 220, destino: S, pm: 'pm_sim_visa_4242', cliente: null, idem: k + '-sin', meta: { order: '1006' } });
      ok(s3.ok && !('aNombreDe' in s3) && s3.pi === `pi_sim_${k}-sin` && sim.get(s3.pi).obo === null, 'sin alcohol (simulador): la respuesta y la llave de siempre, sin vendedor');
    } finally { D.db = db0; }
  }
  const rf = await pasarela.retener({ centavos: 2500, comision: 220, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-fuera-' + Date.now(), meta: { appointment: 'C-1', business_id: 'plomeria-rodriguez', kind: 'estimate' }, fuera: true });
  ok(rf.ok || /requires_/.test(rf.codigo), 'renovar fuera de sesión: off_session con captura manual (parámetros válidos)');
  const cf = await pasarela.cobrarFuera({ centavos: 14900, comision: 1192, destino: acct, pm: 'pm_card_visa', cliente: null, idem: 'contrato-plan-' + Date.now(), meta: { plan: 'PL-1', business_id: 'hermanos-diaz-multiservicios' } });
  ok(cf.ok || /requires_|succeeded/.test(cf.codigo), 'plan: cobro fuera de sesión con comisión y destino (parámetros válidos)');
  // 6c · Boletos: cobro en la plataforma con transfer_group (sin destino ni comisión) y captura sin comisión.
  const rp = await pasarela.retenerPlataforma({ centavos: 3000, pm: 'pm_card_visa', cliente: null, idem: 'contrato-bol-' + Date.now(), grupo: 'evt-2', meta: { order: 'B-9401', event_id: '2', business_id: 'la-terraza-night' } });
  ok(rp.ok || /requires_/.test(rp.codigo), 'boletos: payment_intents con captura manual y transfer_group, sin destino (parámetros válidos)');
  const cp = await pasarela.capturarPlataforma(rp.ok ? rp.pi : 'pi_123', 3000); ok(cp.ok, 'boletos: capture sin comisión');
  const pi = r.ok ? r.pi : 'pi_123';
  const c = await pasarela.cobrar(pi, 2500, 220); ok(c.ok, 'cobrar: capture con comisión');
  const l = await pasarela.liberar(pi); ok(l.ok, 'liberar: cancel');
  const d = await pasarela.devolver(pi, 500, 'contrato-' + Date.now()); ok(d.ok && /^re_/.test(d.id), 'devolver: refunds con reverse_transfer y refund_application_fee');
  // A-1 · Lo que quede de la comisión vuelve al negocio (payment_intents con latest_charge, application_fees/{id} y sus refunds), y una devolución de un cobro ya sin comisión.
  const cm = await pasarela.devolverComision(pi); ok(cm.ok, 'devolver la comisión: application_fees/{id}/refunds · ' + (cm.codigo ?? 'ok'));
  const dsc = await pasarela.devolver(pi, 100, 'contrato-sc-' + Date.now(), { sinComision: true }); ok(dsc.ok && /^re_/.test(dsc.id), 'devolver sin pedir la comisión que ya volvió');
  // 6d · Boletos: devolver un cobro de la plataforma (sin transferencia ni comisión de destino que revertir).
  const dvp = await pasarela.devolver(rp.ok ? rp.pi : 'pi_123', 500, 'contrato-bol-' + Date.now(), { plataforma: true }); ok(dvp.ok && /^re_/.test(dvp.id), 'boletos: refunds de un cobro de la plataforma (sin reverse_transfer)');
  // 6e · La liquidación del martes: transferir lo del organizador a su cuenta conectada (transfers, con transfer_group e idempotencia)
  // y revertir parte de una transferencia (transfers/{id}/reversals) cuando un ajuste no tiene liquidación siguiente.
  const tr = await pasarela.transferir({ centavos: 6350, destino: acct, grupo: 'evt-2', idem: 'evt-liq-' + Date.now(), meta: { event_date_id: '1', business_id: 'la-terraza-night' } });
  ok(tr.ok && /^tr_/.test(tr.id), 'liquidación: transfers con destino, transfer_group y metadatos');
  const rv = await pasarela.revertirTransferencia(tr.ok ? tr.id : 'tr_123', 500, 'evt-rev-1-' + Date.now());
  ok(rv.ok && /^trr_/.test(rv.id), 'liquidación: revertir parte de una transferencia (transfers/{id}/reversals)');
  // 9dd-2 · El recobro de DoorDash Drive: la transferencia del cargo destino (payment_intents/{id} con expand latest_charge) y su reversal. stripe-mock puede
  // devolver el cargo sin transferencia: entonces la pasarela lo dice (sin_transferencia) y no inventa una; con ella, transfers/{id}/reversals.
  const rc = await pasarela.revertirCobro(pi, 400, 'drive-rev-' + Date.now(), { tl_drive: 'drive-rev-1' });
  ok((rc.ok && /^trr_/.test(rc.id)) || rc.codigo === 'sin_transferencia', 'drive: revertir la transferencia del cargo destino (latest_charge.transfer → reversals) · ' + (rc.ok ? rc.id : rc.codigo));
  // 9dd-2 (M1) · Pasada la llave, el recobro se busca por su metadata tl_drive: las reversiones de esa transferencia y las transferencias del grupo del pedido.
  const bdd = await pasarela.buscarRecobroDrive('drive-rev-1', { pi }); ok(bdd.ok === true && ('hallado' in bdd || 'varios' in bdd), 'drive: reversals de la transferencia del cargo (metadata tl_drive)');
  const bdg = await pasarela.buscarRecobroDrive('drive-dd-ret-1', { grupo: 'drive-op-1', cuenta: acct }); ok(bdg.ok === true && ('hallado' in bdg || 'varios' in bdg), 'drive: transfers por transfer_group (metadata tl_drive)');
  ok(await pasarela.disputaResponder('dp_123', { texto: 'Delivered as ordered.', producto: '1 x Mofongo', cliente: 'Marisol P', fecha: '2026-11-06', envio: '420 N Wyoming St, 18201' }), 'disputa: responder con evidencia (disputes, submit)');
  ok(typeof (await pasarela.disputaEstado('dp_123')) === 'string', 'disputa: leer su estado (disputes)');
  ok(await pasarela.disputaAceptar('dp_123'), 'disputa: aceptar (disputes/close)');
  const dp = await (await fetch(process.env.STRIPE_API_BASE + '/v1/disputes/dp_123', { headers: { authorization: 'Bearer sk_test_123' } })).json();
  const nuestros = Object.keys(evidenciaStripe({ texto: 'x', producto: 'x', cliente: 'x', fecha: 'x', envio: 'x' })), deStripe = Object.keys(dp.evidence || {});
  ok(deStripe.length > 10 && nuestros.every((k) => deStripe.includes(k)), 'disputa: cada campo de evidencia existe en la especificación (' + nuestros.join(', ') + ')');
  // 9k · El cliente de Stripe de una persona (L817): con el doble de la base, la primera vez se crea (customers) y se guarda; la segunda se lee de la base.
  const { __clientes } = require(process.env.CONTRATO_OUT + '/db.js');
  const c1 = await pasarela.cliente('00000000-0000-4000-8000-000000000001'); ok(/^cus_/.test(c1) && __clientes.get('00000000-0000-4000-8000-000000000001') === c1, 'cliente: customers con metadatos, guardado en la base');
  ok((await pasarela.cliente('00000000-0000-4000-8000-000000000001')) === c1, 'cliente: la segunda vez sale de la base, sin crear otro');
  // 9k · 3-D Secure: el estado de un PaymentIntent (después de la verificación) y su tarjeta con la huella.
  const it = await pasarela.intento('pi_123'); ok(it && typeof it.estado === 'string' && typeof it.monto === 'number', 'intento: payment_intents/{id} con expand de la tarjeta (huella)');
  // 9t5 · Preguntarle a la pasarela por una intención que quedó sin respuesta: los PaymentIntents de la plataforma por su metadata (Search API, sin
  // Stripe-Account) y las transferencias por su transfer_group. Tres respuestas, nunca un booleano.
  const bc = await pasarela.buscarCobro('subscription_charges:1'); ok(bc.ok === true && ('hallado' in bc || 'varios' in bc), 'consulta: payment_intents/search por metadata tl_intencion (con expand de la tarjeta)');
  const bt = await pasarela.buscarTransferencia('event_settlements:1', 'evt-2', '1'); ok(bt.ok === true && ('hallado' in bt || 'varios' in bt), 'consulta: transfers por transfer_group (y su metadata)');
  // 9t6 · La renovación de una retención (requires_capture es «hecha») y la devolución (o la reversión) de lo que Stripe hizo de más, por su metadata.
  const br = await pasarela.buscarCobro('hold_renewals:1', { retencion: true }); ok(br.ok === true && ('hallado' in br || 'varios' in br), 'consulta: la retención renovada por su metadata tl_intencion');
  const bd = await pasarela.buscarDevolucion('gateway_refunds:1', 'refund', 'pi_123'); ok(bd.ok === true && ('hallado' in bd || 'varios' in bd), 'consulta: refunds de un payment_intent (y su metadata)');
  const bv = await pasarela.buscarDevolucion('gateway_refunds:1', 'reversal', 'tr_123'); ok(bv.ok === true && ('hallado' in bv || 'varios' in bv), 'consulta: reversals de una transferencia (y su metadata)');
  // 9t7 · Toda devolución y reversión se manda con su dato buscable (metadata tl_intencion) y se busca por él: refunds:<id> y event_settlement_reversals:<id>.
  const dm = await pasarela.devolver(pi, 300, 'contrato-9t7-' + Date.now(), { meta: { tl_intencion: 'refunds:1' } }); ok(dm.ok && /^re_/.test(dm.id), 'devolver con metadata tl_intencion (refunds:<id>)');
  const rm = await pasarela.revertirTransferencia(tr.ok ? tr.id : 'tr_123', 300, 'evt-rev-2-' + Date.now(), { tl_intencion: 'event_settlement_reversals:1' }); ok(rm.ok && /^trr_/.test(rm.id), 'revertir con metadata tl_intencion');
  const b7 = await pasarela.buscarDevolucion('refunds:1', 'refund', 'pi_123'); ok(b7.ok === true && ('hallado' in b7 || 'varios' in b7), 'consulta: la devolución de un cobro por su dato (refunds:<id>)');
  const b8 = await pasarela.buscarDevolucion('event_settlement_reversals:1', 'reversal', 'tr_123'); ok(b8.ok === true && ('hallado' in b8 || 'varios' in b8), 'consulta: la reversión al organizador por su dato');
  const b9 = await pasarela.buscarDevolucion('refunds:1', 'reversal', 'pi_123'); ok(b9.ok === false, 'consulta: un medio que no es el del objeto no se pregunta (ok: false, nunca «no hallado»)');
  // 9t8 · La devolución de lo no usado de un patrocinio: un cobro de la plataforma (sin revertir transferencia ni comisión), con su dato sponsorship_refunds:<id>.
  const dpa = await pasarela.devolver(pi, 200, 'contrato-9t8-' + Date.now(), { plataforma: true, meta: { tl_intencion: 'sponsorship_refunds:1' } }); ok(dpa.ok && /^re_/.test(dpa.id), 'devolver un patrocinio: plataforma, con metadata tl_intencion (sponsorship_refunds:<id>)');
  const bp = await pasarela.buscarDevolucion('sponsorship_refunds:1', 'refund', 'pi_123'); ok(bp.ok === true && ('hallado' in bp || 'varios' in bp), 'consulta: la devolución de un patrocinio por su dato');
  // 9w-12 · El dinero del repartidor: el payout de un pago en SU cuenta (Stripe-Account), la devolución de un tramo y la reversión de un pago fallido por su dato.
  const bpo = await pasarela.buscarPayout('driver_payouts:1', 'acct_123'); ok(bpo.ok === true && ('hallado' in bpo || 'varios' in bpo), 'consulta: payouts de la cuenta de un repartidor (y su metadata)');
  const bpx = await pasarela.buscarPayout('refunds:1', 'acct_123'); ok(bpx.ok === false, 'consulta: buscarPayout solo pregunta por un pago a un repartidor (ok: false con otro dato)');
  const blr = await pasarela.buscarDevolucion('leg_charge_refunds:1', 'refund', 'pi_123'); ok(blr.ok === true && ('hallado' in blr || 'varios' in blr), 'consulta: la devolución de un tramo por su dato');
  const bdr = await pasarela.buscarDevolucion('driver_payout_reversals:1', 'reversal', 'tr_123'); ok(bdr.ok === true && ('hallado' in bdr || 'varios' in bdr), 'consulta: la reversión de un pago fallido de un repartidor por su dato');
  // E1 (LAUNCH 875, 966) · El costo REAL de la tarjeta de un cobro (payment_intents/{id} con latest_charge.balance_transaction expandido; solo «stripe_fee») y el
  // saldo de una cuenta conectada (balance con su Stripe-Account). La cuenta nueva y reanudar llevan debit_negative_balances (CALENDARIO, arriba).
  const ct = await pasarela.costoTarjeta('pi_123'); ok(ct.ok === true && (ct.centavos === null || (Number.isInteger(ct.centavos) && ct.centavos >= 0)), 'costo de la tarjeta: payment_intents/{id} con expand latest_charge.balance_transaction');
  const sc = await pasarela.saldoCuenta(acct); ok(sc.ok === true && Number.isInteger(sc.disponible) && Number.isInteger(sc.pendiente), 'saldo de una cuenta conectada: balance con Stripe-Account');
  // 9k · La huella de una tarjeta guardada (card.fingerprint): payment_methods/{id}.
  const hu = await pasarela.huella('pm_card_visa_123'); ok(hu === null || typeof hu === 'string', 'huella: payment_methods/{id} (card.fingerprint)');
  // 9k · La conciliación del día: payment_intents, refunds, transfers y disputes con created[gte|lt] y paginación, y payouts de una cuenta conectada.
  const dd = await pasarela.delDia(new Date(Date.now() - 86400000), new Date(), [acct]);
  ok(Array.isArray(dd.intents) && Array.isArray(dd.refunds) && Array.isArray(dd.transfers) && Array.isArray(dd.payouts) && Array.isArray(dd.disputes), 'conciliación: listas del día (created) y payouts con Stripe-Account');
  // 9k · Evidencia de una disputa en archivo (API de archivos, purpose dispute_evidence) y en el envío (receipt, customer_communication, shipping_documentation).
  const up = await pasarela.subirEvidencia({ cuerpo: Buffer.from('%PDF-1.4\n%%EOF\n'), nombre: 'recibo.pdf', tipo: 'application/pdf', idem: 'contrato-file-' + Date.now(), sim: false });
  ok(up.ok && /^file_/.test(up.id), 'disputa: subir un archivo de evidencia (files, multipart)');
  ok(await pasarela.disputaResponder('dp_123', { texto: 'Delivered as ordered.', producto: '1 x Mofongo', cliente: 'Marisol P', fecha: '2026-11-06', envio: '420 N Wyoming St, 18201', archivos: { recibo: up.ok ? up.id : 'file_123', conversacion: 'file_123', entrega: 'file_123' } }), 'disputa: responder con archivos de evidencia (receipt, customer_communication, shipping_documentation)');
  const ev2 = Object.keys(evidenciaStripe({ texto: 'x', producto: 'x', cliente: 'x', fecha: 'x', envio: 'x', archivos: { recibo: 'file_1', conversacion: 'file_2', entrega: 'file_3', otro: 'file_4' } }));
  ok(ev2.every((k) => deStripe.includes(k)), 'disputa: los campos de archivos existen en la especificación (' + ev2.filter((k) => !nuestros.includes(k)).join(', ') + ')');
  const t = Math.floor(Date.now() / 1000), cuerpo = '{"id":"evt_1"}', s = `t=${t},v1=${crypto.createHmac('sha256', 'whsec_x').update(`${t}.${cuerpo}`).digest('hex')}`;
  ok(firmaValida(cuerpo, s, 'whsec_x') && !firmaValida(cuerpo, s, 'whsec_y') && !firmaValida(cuerpo + ' ', s, 'whsec_x'), 'firma del webhook: buena pasa, otro secreto o cuerpo cambiado no');
  console.log('OK');
})().catch((e) => { console.error(e); process.exit(1); });
