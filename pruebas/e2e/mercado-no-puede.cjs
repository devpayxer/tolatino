// 24 dic (S-82, Mercados) · «El mercado no puede»: lo retenido se suelta y, si la pasarela ya lo había cobrado, vuelve solo, una vez, y las dos partes leen lo que de verdad pasó.
// Y las demás salidas (venció, canceló el cliente, el negocio o el equipo, no se pudo llevar, se cerró mientras se aprobaba, y lo que quedó de antes): nada retenido, retenido, cobrado,
//   con lo de más, la pasarela caída, cortado a la mitad, dos barridos a la vez y la disputa del banco. Guardián ningunaSalidaSoloAvisa.
// Con los archivos reales, el papel de la app en la base (tolatino_app, con RLS) y el simulador de la pasarela. Crea y borra lo suyo; vale en una base recién sembrada.
// Uso: node pruebas/e2e/mercado-no-puede.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL || !process.env.DATABASE_URL_APP) { console.error('✗ faltan DATABASE_URL y DATABASE_URL_APP (corre pruebas/servir/base.sh)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// La dueña prepara y mira; el código entra como la app.
const DB = cargar('apps/web/lib/db.ts'), due = DB.db();
process.env.DATABASE_URL = process.env.DATABASE_URL_APP;
const D = cargar('apps/web/lib/db.ts'), app = D.db();
const q = async (s, v = []) => (await due.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const avisados = [], anota = async (_a, t, v) => { avisados.push([t, v]); return true; };
const avisos = { avisar: anota, avisarNegocio: anota, avisarMuchos: async () => undefined, avisarEntregado: async () => undefined };
const SIM = completarPasarela({}, D), g = { alRetener: null, alCobrar: null, noCobra: false };
const P = completarPasarela({
  async retener(x) { const r = await SIM.retener(x); const f = g.alRetener; g.alRetener = null; if (f) await f(x); return r; },
  async liberar(pi) { if (g.caida) return { ok: false, codigo: 'red' }; return SIM.liberar(pi); },
  async cobrar(pi, n, fee) { if (g.noCobra) return { ok: false, codigo: 'red' }; const f = g.alCobrar; g.alCobrar = null; if (f) await f(); return SIM.cobrar(pi, n, fee); },
}, D);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': { ...cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), pasarela: P }, 'next/cache': { revalidatePath() {} },
  'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }, 'apps/web/lib/entorno.ts': { ENTORNO: 'pruebas' } };
const COB = cargarApp('apps/web/lib/cobros.ts', S); S['apps/web/lib/cobros.ts'] = COB;
const VER = cargarApp('apps/web/lib/pagos/verificacion.ts', S); S['apps/web/lib/pagos/verificacion.ts'] = VER;
const MER = cargarApp('apps/web/lib/mercado.ts', S); S['apps/web/lib/mercado.ts'] = MER;

const PC = cargarApp('apps/web/lib/pedido-cancelar.ts', S), NE = cargarApp('apps/web/lib/encargo-no-entregado.ts', S);
const ACC = cargarApp('apps/web/lib/acceso-db.ts', S);
const RUN = crypto.randomBytes(4).toString('hex'), B = `mernp-${RUN}`, ops = [], personas = [];
let U, DUENA, NUM = Number(String(Date.now()).slice(-7)), CARNE, ARROZ, JABON;
const SOLA = cargarApp('apps/web/lib/devolucion-sola.ts', S);
const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Mer0') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id; personas.push(id); return id; };
/* Un pedido aceptado: 2 lb de carne a $10/lb (estimado $20) y lo retenido en el simulador ($22 si no se dice otra cosa). `uni`: además, algo de $5 por unidad. */
async function pedido(o = {}) {
  const num = `M-7${String(++NUM).padStart(8, '0')}`, pi = `pi_sim_mer0_${RUN}_${num}`, ret = o.ret ?? 2200, local = !!o.local, pm = `pm_sim_visa_${o.l4 ?? '4242'}`;
  if (!local) await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, 'requires_capture', 0, 0, $4, 'manual')`, [pi, ret, `acct_sim_${B}`, pm]);
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status, delivery_cents)
    values ($1, 'market_order', 'hzl', $2, $3, 'confirmed', 'preparando', 'accepted', 'pickup', now() + interval '2 hours', $4::jsonb, 2000, 2000, $5, gen_random_uuid(), true, $6, $7) returning id::text`,
  [num, B, U, JSON.stringify({ est_cents: 2000, sub: 'similar' }), local ? 'local' : 'app', local ? null : 'held', o.flete ?? 0])).id;
  ops.push(op);
  const L = [(await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, $2, '{"es":"Carne mer0","en":"Beef mer0"}', 1, 1000, 2000, 0, '[]', 2) returning id::text`, [op, CARNE])).id];
  if (o.uni) L.push((await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2, '{"es":"Arroz mer0","en":"Rice mer0"}', 1, 500, 500, 0, '[]') returning id::text`, [op, ARROZ])).id);
  if (!local) await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
    values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, $5, $5, 0, 'held', 'visa', $6, now(), true, $7)`, [op, U, B, pi, ret, o.l4 ?? '4242', pm]);
  return { num, op, L };
}
const paso = (m, p) => MER.pasoMercado(B, m.num, p, DUENA, { m: 'cierre' });
const est = (m) => q1(`select status as st, status_detail as d, details as det from operations where id = $1::bigint`, [m.op]);
// Lo que de verdad pasó con la tarjeta: lo cobrado y lo que sigue retenido, en la pasarela (también lo que la base no sabe: las retenciones de más van por su llave).
const tarjeta = (m) => q1(`select coalesce(sum(captured_cents - refunded_cents), 0)::int as paga, coalesce(sum(amount_cents) filter (where status = 'requires_capture'), 0)::int as viva from sim_intents
  where id in (select stripe_payment_intent from payments where operation_id = $1::bigint) or id like 'pi_sim_merc-mas-' || $1 || '-%'`, [m.op]);
const cuantos = (t, n0) => avisados.slice(n0).filter((a) => a[0] === t).length;

/* Un pedido que el mercado todavía no contesta. cobrada: Stripe ya cobró la retención y la base no lo sabe. */
async function porContestar(o = {}) {
  const m = await pedido(o); await q(`update operations set status = 'pending', status_detail = null, stage = null, respond_by = now() + interval '1 hour' where id = $1::bigint`, [m.op]);
  if (o.cobrada) await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [`pi_sim_mer0_${RUN}_${m.num}`]);
  return m;
}
const devs = async (m) => (await q(`select r.amount_cents::int as amt, r.status as st from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by p.id, r.id`, [m.op])).map((r) => `${r.amt} ${r.st}`).join(',');
const alEquipo = async (m) => (await q1(`select count(*)::int as n from money_alerts where kind in ('refund_stuck', 'refund_failed', 'hold_stuck') and (detail::text like '%' || $1 || '%' or subject_id in (select 'cobrada:' || id from payments where operation_id = $2::bigint))`, [m.num, m.op])).n;
const deuda = async (m) => (await q1(`select status || ' ' || (told_at is not null) as x from refund_dues where idem_key = $1`, [`sal-${m.num}`]))?.x;
const otraVuelta = async (m) => { await q(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = $1::bigint`, [m.op]); await SOLA.barrerDeudas(m.num); };
const deudaOp = async (m) => (await q(`select status || ' ' || (told_at is not null) as x from refund_dues where operation_id = $1::bigint`, [m.op])).map((x) => x.x).join(',');
/* Uno de antes, cancelado y cobrado sin su deuda, con n cobros de más. */
const viejo = async (n) => { const m = await pedido(); for (let i = 1; i <= n; i++) await conMas(m, 500, i); await cierraYa(m); await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]); return m; };
/* Una alerta al equipo; con nota, lo último que hizo con ella. */
const alerta = async (sujeto, nota, kind = 'hold_stuck') => { const a = (await q1(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ($1, $2, $3, 'hzl', 2200, '{"es":"prueba","en":"test"}') returning id::text`, [kind, sujeto, B])).id;
  if (nota) await q(`insert into money_alert_notes (alert_id, action, note, staff_id) values ($1::bigint, $2, 'prueba', (select user_id from staff_members order by user_id limit 1))`, [a, nota]); return a; };
const PI = `(select stripe_payment_intent from payments where operation_id = $1::bigint)`;
/* Lo retenido de más con su OK. */
const conMas = async (m, n = 500, seq = 1) => { const pi = `pi_sim_mer0_${RUN}_${m.num}_x${seq > 1 ? seq : ''}`;
  await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, 'requires_capture', 0, 0, 'pm_sim_visa_4242', 'manual')`, [pi, n, `acct_sim_${B}`]);
  await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
    values ($1::bigint, $2::uuid, $3, 'hzl', 'extra', $6, 'card', $4, $5, $5, 0, 'held', 'visa', '4242', now(), true, 'pm_sim_visa_4242')`, [m.op, U, B, pi, n, seq]); };
const cobrada = (m) => q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id in ${PI}`, [m.op]);
/* El banco le devolvió `n` a quien pagó: la disputa se perdió. */
const pierde = (m, pago, n) => q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated, closed_at) values ($1, $2::bigint, $3::bigint, $4, 'hzl', $5, 'general', 'lost', true, now())`, [`dp_mer0_${RUN}_${pago}`, pago, m.op, B, n]);
const enCamino = (m) => q(`update operations set mode = 'delivery', stage = 'on_the_way', status_detail = 'camino', delivery_cents = 0 where id = $1::bigint`, [m.op]);
const cierraYa = (m, st = 'cancelled') => q(`update operations set status = $2, cancelled_at = now(), cancelled_by = case when $2 = 'cancelled' then 'business' end, updated_at = now() where id = $1::bigint`, [m.op, st]);
// [qué, cómo nace, cómo termina (con qué motor), estado, el aviso a quien pagó, admite lo de más]
const motor = (s) => { const x = { ...S, ...s }, M = cargarApp('apps/web/lib/mercado.ts', x), y = { ...x, 'apps/web/lib/mercado.ts': M }; return { MER: M, PC: cargarApp('apps/web/lib/pedido-cancelar.ts', y), NE: cargarApp('apps/web/lib/encargo-no-entregado.ts', y) }; };
const BIEN = { MER, PC, NE }, visto = async (m) => Number((await q1(`select coalesce(sum(amount_cents), 0)::int as n from payments where operation_id = $1::bigint`, [m.op])).n);
const SALIDAS = [
  ['venció sin que lo aceptaran', porContestar, async (z, m) => { await q(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [m.op]); await z.MER.vencerMercado({ numero: m.num }); return { ok: true }; }, 'expired', 'merc_exp', false],
  ['lo canceló el cliente', porContestar, (z, m) => z.MER.cancelarMercado(U, m.num), 'cancelled', 'dev_sola', false],
  ['lo canceló el negocio, ya aceptado', pedido, (z, m) => z.PC.cancelarAceptadoNegocio({ negocio: B, numero: m.num, userId: DUENA, motivo: 'cierre', texto: null, puedeDrive: true }), 'cancelled', 'merc_cx_neg', true],
  ['no se pudo llevar', async (o) => { const m = await pedido(o); await enCamino(m); return m; }, async (z, m) => z.NE.noEntregado({ negocio: B, numero: m.num, userId: DUENA, motivo: 'enc_no_llevado', visto: await visto(m) }), 'cancelled', 'dlv_no_entregado', true],
  ['no quedó nada de lo que pidió', async (o) => { const m = await pedido(o); await q(`update operation_lines set status = 'out' where operation_id = $1::bigint`, [m.op]); return m; }, (z, m) => z.MER.pasoMercado(B, m.num, 'mandar', DUENA), 'declined', 'merc_no', true],
];
const loQueDijo = (t, n0) => avisados.slice(n0).filter((a) => a[0] === t).map((a) => a[1].dinero?.es ?? '').join('|');

const BLOQUES = [
  ['El mercado no puede: el dinero vuelve solo', async () => {
    // Nada retenido (paga en el mercado).
    let m = await porContestar({ local: true }), n0 = avisados.length, r = await paso(m, 'rechazar');
    ok(r.ok && !r.soltada && r.mensaje.es === 'Listo: el cliente sabe.' && /^ Motivo: .+\. No se cobró nada\.$/.test(loQueDijo('merc_no', n0)) && await deuda(m) === 'done true', 'nada retenido: ni la pantalla ni el aviso hablan de una retención', [r, loQueDijo('merc_no', n0), await deuda(m)]);
    // Retenida y se suelta.
    m = await porContestar(); n0 = avisados.length; r = await paso(m, 'rechazar'); let t = await tarjeta(m);
    ok(r.ok && !r.soltada && /se soltó la retención de \$22/.test(r.mensaje.es) && /la retención de \$22.* se suelta/.test(loQueDijo('merc_no', n0)) && t.viva === 0 && t.paga === 0 && await deuda(m) === 'done true' && await alEquipo(m) === 0, 'retenida: se suelta y se dice en los dos lados', [r, t, await deuda(m)]);
    // Stripe ya la había cobrado: vuelve sola, una vez, sin nadie del equipo.
    m = await porContestar({ cobrada: true }); n0 = avisados.length; r = await paso(m, 'rechazar'); t = await tarjeta(m);
    ok(r.ok && !r.soltada && /Se le devolvieron \$22/.test(r.mensaje.es) && /Te devolvimos \$22/.test(loQueDijo('merc_no', n0)) && t.paga === 0 && t.viva === 0, 'ya cobrada: vuelve entera y los dos lo leen', [r, loQueDijo('merc_no', n0), t]);
    ok(await devs(m) === '2200 done' && await alEquipo(m) === 0 && await deuda(m) === 'done true', '… una sola devolución y ninguna alerta al equipo', [await devs(m), await alEquipo(m), await deuda(m)]);
    await otraVuelta(m); await Promise.all([otraVuelta(m), MER.repararMercado(B), paso(m, 'rechazar')]);
    ok(await devs(m) === '2200 done' && (await tarjeta(m)).paga === 0 && cuantos('merc_no', n0) === 1 && cuantos('dev_sola', n0) === 0, '… y no se repite, ni el aviso, pase lo que pase después', [await devs(m), avisados.slice(n0).map((a) => a[0])]);
    // La pasarela caída: sigue retenida, se dice, y la próxima vuelta la termina. Con el barrido del mercado y el de las deudas a la vez, una sola vez.
    for (const cobrada of [false, true]) {
      const que = cobrada ? 'pasarela caída y ya cobrada' : 'pasarela caída';
      m = await porContestar({ cobrada }); n0 = avisados.length; g.caida = true; try { r = await paso(m, 'rechazar'); } finally { g.caida = false; }
      ok(r.ok && r.soltada?.e === 'retenida' && r.soltada.monto === 2200 && /todavía no se soltó/.test(loQueDijo('merc_no', n0)) && await deuda(m) === 'open true' && (await est(m)).st === 'declined', `${que}: rechazado, y las dos partes leen que sigue retenida`, [r, loQueDijo('merc_no', n0), await deuda(m)]);
      await Promise.all([otraVuelta(m), MER.repararMercado(B), MER.repararMercado(B)]); await otraVuelta(m); await otraVuelta(m); t = await tarjeta(m);
      const E = (await q1(`select count(*) filter (where kind = 'payment_released')::int as l, count(*) filter (where kind = 'payment_captured')::int as c from operation_events where operation_id = $1::bigint`, [m.op]));
      ok(t.paga === 0 && t.viva === 0 && await devs(m) === (cobrada ? '2200 done' : '') && E.l === (cobrada ? 0 : 1) && E.c === (cobrada ? 1 : 0) && await deuda(m) === 'done true', `… la próxima vuelta lo termina, con los dos barridos a la vez: una sola vez`, [t, await devs(m), E, await deuda(m)]);
    }
  }],
  ...SALIDAS.map(([que, nace, pasa, fin, tpl, mas]) => [`Salida: ${que}`, async () => {
    const VUELVE = mas ? '2200 done,500 done' : '2200 done', nuevo = async (o = {}) => { const m = await nace(o); if (mas) await conMas(m); return m; }, TOTAL = mas ? 2700 : 2200;
    let m = await nace({ local: true }), n0 = avisados.length, r = await pasa(BIEN, m);
    ok(r.ok && (await est(m)).st === fin && await devs(m) === '' && !/retenci|devol/.test(loQueDijo(tpl, n0)) && !(await deudaOp(m)).startsWith('open'), 'nada retenido: se cierra y nadie habla de una devolución', [r, loQueDijo(tpl, n0), await deudaOp(m)]);
    m = await nuevo(); n0 = avisados.length; r = await pasa(BIEN, m); let t = await tarjeta(m);
    ok(r.ok && (await est(m)).st === fin && t.viva === 0 && t.paga === 0 && await devs(m) === '' && await deudaOp(m) === 'done true' && await alEquipo(m) === 0 && cuantos(tpl, n0) === 1, `retenido${mas ? ' (las dos)' : ''}: se suelta, la deuda se cierra y sale un aviso`, [r, t, await deudaOp(m), avisados.slice(n0).map((a) => a[0])]);
    m = await nuevo(); await cobrada(m); n0 = avisados.length; r = await pasa(BIEN, m); t = await tarjeta(m);
    ok(r.ok && t.paga === 0 && t.viva === 0 && await devs(m) === VUELVE && await deudaOp(m) === 'done true' && await alEquipo(m) === 0 && /Te devolvimos \$2[27]/.test(loQueDijo(tpl, n0)) && !/No se cobr/.test(loQueDijo(tpl, n0)), `Stripe ya lo había cobrado: vuelve entero, sin el equipo, y se dice`, [r, t, await devs(m), await alEquipo(m), await deudaOp(m), loQueDijo(tpl, n0)]);
    await otraVuelta(m); await Promise.all([otraVuelta(m), MER.repararMercado(B), MER.saldarSalida(m.op)]); ok(await devs(m) === VUELVE && (await tarjeta(m)).paga === 0 && avisados.slice(n0).filter((a) => /dev_sola/.test(a[0])).length === (tpl === 'dev_sola' ? 1 : 0), '… y no se repite, ni el aviso', [await devs(m), avisados.slice(n0).map((a) => a[0])]);
    for (const ya of [false, true]) { m = await nuevo(); if (ya) await cobrada(m); n0 = avisados.length; g.caida = true; try { r = await pasa(BIEN, m); } finally { g.caida = false; }
      ok(r.ok && (await est(m)).st === fin && await deudaOp(m) === 'open true' && /todavía no se soltó/.test(loQueDijo(tpl, n0)) && (await tarjeta(m))[ya ? 'paga' : 'viva'] === TOTAL, `pasarela caída${ya ? ' (y ya cobrado)' : ''}: se cierra, la deuda queda abierta y se dice que sigue retenida`, [r, await deudaOp(m), loQueDijo(tpl, n0)]);
      await Promise.all([otraVuelta(m), MER.repararMercado(B), MER.repararMercado(B)]); await otraVuelta(m); t = await tarjeta(m);
      ok(t.paga === 0 && t.viva === 0 && await devs(m) === (ya ? VUELVE : '') && await deudaOp(m) === 'done true', '… vuelve la pasarela y, con los barridos a la vez, termina una sola vez', [t, await devs(m), await deudaOp(m)]); }
    // Cortado justo después de cerrar: la deuda ya está escrita; el barrido la salda y avisa a los dos.
    { const corte = async () => { throw new Error('corte'); }, C = motor({ 'apps/web/lib/devolucion-sola.ts': { ...SOLA, saldar: corte } }); m = await nuevo(); await cobrada(m); n0 = avisados.length; await pasa(C, m).catch(() => null);
      ok((await est(m)).st === fin && await deudaOp(m) === 'open false', 'el proceso se corta después de cerrar: la deuda quedó escrita', [await est(m), await deudaOp(m)]);
      await Promise.all([otraVuelta(m), MER.repararMercado(B)]); await otraVuelta(m); await otraVuelta(m); t = await tarjeta(m);
      ok(t.paga === 0 && t.viva === 0 && await devs(m) === VUELVE && await deudaOp(m) === 'done true' && cuantos('dev_sola', n0) === 1 && cuantos('biz_dev_sola', n0) === 1, '… el barrido la termina y avisa una vez a cada parte', [t, await devs(m), await deudaOp(m), avisados.slice(n0).map((a) => a[0])]); }
    // Con una disputa en el banco no se manda nada; cuando la cierra, vuelve lo que falte.
    for (const [cierra, parte, vuelve] of [['won', 2200, '2200 done'], ['lost', 2200, ''], ['lost', 1500, '700 done']]) { m = await nace(); g.caida = true; try { await pasa(BIEN, m); } finally { g.caida = false; } await cobrada(m);
      await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]);
      await q(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, status, simulated) select 'dp_mer_' || id, id, operation_id, business_id, 'hzl', $2, 'needs_response', true from payments where operation_id = $1::bigint`, [m.op, parte]);
      await otraVuelta(m); await MER.repararMercado(B); const espera = await devs(m) === '' && await deudaOp(m) === 'open true';
      await q(`update disputes set status = $2 where operation_id = $1::bigint`, [m.op, cierra]); await Promise.all([otraVuelta(m), otraVuelta(m), MER.repararMercado(B)]); await otraVuelta(m);
      ok(espera && await devs(m) === vuelve && await deudaOp(m) === 'done true' && await alEquipo(m) === 0, `en disputa espera al banco; ${cierra === 'won' ? 'la gana el negocio: vuelve una vez' : vuelve ? 'perdida en parte: vuelve solo el resto' : 'perdida: no vuelve otra vez'}`, [espera, await devs(m), await deudaOp(m), await alEquipo(m)]); }
  }]),
  ['Se cerró mientras se aprobaba el peso', async () => {
    const aprueba = async (m) => MER.aprobarPeso(U, m.num, { total: 2000 });
    let m = await pedido(), n0; await conMas(m); await cierraYa(m); await cobrada(m); let r = await aprueba(m), t = await tarjeta(m);
    ok(!r.ok && /se canceló\. Te devolvimos \$27/.test(r.msg.es) && t.paga === 0 && await devs(m) === '2200 done,500 done' && await deudaOp(m) === 'done false', 'cancelado y ya cobrado, sin su deuda: se escribe, vuelve y se lo dice', [r, t, await devs(m), await deudaOp(m)]);
    // Lo de más entró cuando la deuda ya estaba saldada: se suelta (o vuelve) igual.
    for (const ya of [false, true]) { m = await pedido(); await PC.cancelarAceptadoNegocio({ negocio: B, numero: m.num, userId: DUENA, motivo: 'cierre', texto: null, puedeDrive: true }); const antes = await deudaOp(m); await conMas(m); if (ya) await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id like $1`, [`%${m.num}_x`]);
      n0 = avisados.length; r = await aprueba(m); t = await tarjeta(m); ok(!r.ok && antes === 'done true' && t.paga === 0 && t.viva === 0 && await devs(m) === (ya ? '500 done' : '') && await deudaOp(m) === 'done true', `lo de más entró después de saldar${ya ? ', y cobrado' : ''}: tampoco se queda`, [r, antes, t, await devs(m), await deudaOp(m)]); }
  }],
  ['Lo que cerró sin escribir su deuda', async () => {
    for (const st of ['cancelled', 'declined', 'expired']) for (const como of ['retenido', 'cobrado']) { const m = await pedido(); await conMas(m); await cierraYa(m, st); if (como === 'cobrado') { await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]); }
      const n0 = avisados.length; await Promise.all([MER.repararMercado(B), MER.repararMercado(B)]); await otraVuelta(m); const t = await tarjeta(m);
      ok(t.paga === 0 && t.viva === 0 && await devs(m) === (como === 'cobrado' ? '2200 done,500 done' : '') && await deudaOp(m) === 'done true' && cuantos('dev_sola', n0) === 1, `${st} y ${como}: dos barridos a la vez lo terminan una vez, y se avisa`, [t, await devs(m), await deudaOp(m), avisados.slice(n0).map((a) => a[0])]); }
    // Lo que el equipo ya resolvió no vuelve a salir; el otro cobro del mismo pedido, sí.
    for (const [nota, vuelve, que] of [['resuelta', '500 done', 'resuelto por el equipo: ese cobro no sale otra vez; el otro, sí'], ['me_hago_cargo', '2200 done,500 done', 'solo la tomó: vuelve todo']]) { const m = await pedido(); await conMas(m); await cierraYa(m); await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]);
      const p = (await q1(`select id::text from payments where operation_id = $1::bigint and kind = 'full'`, [m.op])).id, a = (await q1(`insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail) values ('hold_stuck', $1, $2, 'hzl', 2200, '{"es":"prueba","en":"test"}') returning id::text`, [`cobrada:${p}`, B])).id;
      await q(`insert into money_alert_notes (alert_id, action, note, staff_id) values ($1::bigint, $2, 'prueba', (select user_id from staff_members order by user_id limit 1))`, [a, nota]);
      await MER.repararMercado(B); await otraVuelta(m); await MER.repararMercado(B); ok(await devs(m) === vuelve, que, await devs(m)); }
    // Dos cobros de más: el equipo resolvió uno; el otro sí vuelve, y el pedido deja de ocupar un lugar en el barrido.
    { const m = await viejo(2), [x1, x2] = (await q(`select id::text from payments where operation_id = $1::bigint and kind = 'extra' order by payments.id`, [m.op])).map((x) => x.id); await alerta(`cobrada:${x1}`, 'resuelta');
      await MER.repararMercado(B); await otraVuelta(m); await otraVuelta(m); await MER.repararMercado(B); const D = (await q(`select r.payment_id::text as p, r.amount_cents::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by 1`, [m.op]));
      ok(D.length === 2 && D.some((d) => d.p === x2 && d.n === 500) && !D.some((d) => d.p === x1) && await deudaOp(m) === 'done true', 'dos cobros de más, uno resuelto por el equipo: vuelve el otro y el resuelto no', [D, x1, await deudaOp(m)]); }
    // Todo resuelto por el equipo: nada sale.
    { const m = await viejo(1); for (const x of await q(`select id::text from payments where operation_id = $1::bigint`, [m.op])) await alerta(`cobrada:${x.id}`, 'resuelta_a_mano'); await MER.repararMercado(B); await otraVuelta(m); ok(await devs(m) === '' && await deudaOp(m) === '', 'todo resuelto por el equipo: no sale nada', [await devs(m), await deudaOp(m)]); }
    // La resolvieron con la deuda ya abierta: lo que se debe vuelve igual (ya estaba prometido).
    { const m = await viejo(0); g.caida = true; await q(`update payments set status = 'held' where operation_id = $1::bigint`, [m.op]); try { await MER.repararMercado(B); } finally { g.caida = false; } const p = (await q1(`select id::text from payments where operation_id = $1::bigint`, [m.op])).id;
      await alerta(`cobrada:${p}`, 'resuelta'); await q(`update refund_dues set next_at = now() where operation_id = $1::bigint`, [m.op]); await SOLA.saldar(`mcx-${m.op}`); ok(await devs(m) === '2200 done', 'resuelta después de abrirse la deuda: vuelve igual', await devs(m)); }
    // La alerta que pedía mirarlo a mano se cierra al escribir la deuda.
    { const m = await viejo(0), p = (await q1(`select id::text, stripe_payment_intent as pi from payments where operation_id = $1::bigint`, [m.op])), A = [await alerta(`cobrada:${p.id}`), await alerta(`suelta:${p.pi}`), await alerta(`cancelacion:mcx-${m.op}-p${p.id}`, null, 'refund_stuck')];
      await MER.repararMercado(B); const N = (await q(`select n.action as a from money_alert_notes n where n.alert_id = any($1::bigint[])`, [A])).map((x) => x.a); ok(await devs(m) === '2200 done' && N.join() === 'resuelta_sola,resuelta_sola,resuelta_sola', 'vuelve solo y sus alertas abiertas se cierran: nadie lo devuelve además a mano', [await devs(m), N]); }
    // Rechazado o vencido, ya saldado; Stripe contesta después que lo de más ya lo había cobrado.
    for (const st of ['declined', 'expired']) { const m = await pedido(); await cierraYa(m, st); await SOLA.seDebe(due, { opId: m.op, idem: `sal-${m.num}`, motivo: { es: 'Prueba', en: 'Test' }, por: 'policy', actorId: null }); await SOLA.saldar(`sal-${m.num}`); await SOLA.dicho(`sal-${m.num}`); const antes = await deudaOp(m);
      await conMas(m); await q(`update payments set status = 'released', failure_code = 'soltar' where operation_id = $1::bigint and kind = 'extra'`, [m.op]); await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id like $1`, [`%${m.num}_x`]); const n0 = avisados.length;
      await MER.repararMercado(B); await otraVuelta(m); await otraVuelta(m); const ab = (await q1(`select count(*)::int as n from money_alerts a where a.subject_id like $1 and not exists (select 1 from money_alert_notes n where n.alert_id = a.id)`, [`suelta:%${m.num}_x`])).n;
      ok(antes === 'done true' && await devs(m) === '500 done' && (await tarjeta(m)).paga === 0 && ab === 0 && cuantos('dev_sola', n0) === 1 && !(await deudaOp(m)).includes('open'), `${st} y saldado; lo de más resultó cobrado: vuelve solo, se dice y no queda alerta abierta`, [antes, await devs(m), ab, await deudaOp(m), avisados.slice(n0).map((a) => a[0])]); }
  }],
  ['El equipo lo revisó con el pedido vivo y después se cerró', async () => {
    const PID = (m, k = 'full') => q1(`select id::text from payments where operation_id = $1::bigint and kind = $2`, [m.op, k]).then((x) => x.id), base = (m, k = 'full') => q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint and kind = $2`, [m.op, k]);
    const nuevas = async (m) => (await q(`select a.kind || ' ' || a.amount_cents || ' ' || (a.detail->>'es' like '%ya había revisado%' and a.detail->>'en' like '%already reviewed%' and a.detail->>'es' like '%' || $2 || '%') as x from money_alerts a where a.subject_id in (select 'revisada:' || id from payments where operation_id = $1::bigint)`, [m.op, m.num])).map((x) => x.x).join();
    const dice = (n0) => avisados.slice(n0).filter((a) => !a[0].startsWith('biz_')).map((a) => `${a[0]}: ${a[1].dinero?.es ?? ''}`).join('|'), REV = /equipo de To'Latino está revisando el cobro de \$22/, MAL = /No se cobr|Te devolvimos \$2[27]|devolución de \$22|va en camino/;
    const vueltas = async (m) => { await Promise.all([otraVuelta(m), MER.repararMercado(B)]); await otraVuelta(m); await MER.repararMercado(B); };
    const frena = ['lo frenó el equipo de To’Latino', pedido, async (z, m) => { await q(`update businesses set status = 'hidden', hidden_cause = 'seguridad' where id = $1`, [B]); try { return await cargarApp('apps/web/lib/frenar-negocio.ts', { ...S, 'apps/web/lib/mercado.ts': MER }).cortarUna(m.op, null); } finally { await q(`update businesses set status = 'active', hidden_cause = null where id = $1`, [B]); } }, 'cancelled', 'seg_cx', false];
    const cierre = ['se cerró la cuenta del negocio', porContestar, async (z, m) => { await q(`update businesses set status = 'closed' where id = $1`, [B]); try { return await cargarApp('apps/web/lib/partes-cierre.ts', { ...S, 'apps/web/lib/mercado.ts': MER }).cerrarUna(m.op); } finally { await q(`update businesses set status = 'active' where id = $1`, [B]); } }, 'cancelled', 'cierre_cliente', false];
    for (const [que, nace, pasa, fin, tpl, mas] of [...SALIDAS, frena, cierre]) {
      let m = await nace(), n0, p; if (mas) { await conMas(m); } await cobrada(m); await base(m); p = await PID(m); await alerta(`cobrada:${p}`, 'resuelta'); n0 = avisados.length; const r = await pasa(BIEN, m), t = await tarjeta(m);
      ok((r === true || r.ok) && (await est(m)).st === fin && await devs(m) === (mas ? '500 done' : '') && t.paga === 2200 && t.viva === 0 && await nuevas(m) === 'refund_stuck 2200 true', `${que}: no vuelve solo${mas ? ' (el otro cobro, sí)' : ''} y se abre una alerta nueva`, [r, t, await devs(m), await nuevas(m)]);
      ok(REV.test(dice(n0)) && !MAL.test(dice(n0)) && dice(n0).startsWith(tpl), '… al cliente, que lo estamos revisando: ni que vuelve ni que no se cobró nada', dice(n0));
      const antes = dice(n0); await vueltas(m); ok(await devs(m) === (mas ? '500 done' : '') && await nuevas(m) === 'refund_stuck 2200 true' && dice(n0) === antes && !(await deudaOp(m)).includes('open'), '… con los barridos detrás: ni otra alerta, ni otro aviso, ni dinero', [await nuevas(m), dice(n0), await deudaOp(m)]);
    }
    { // El equipo la ve en su cola y, resuelta, no se abre otra.
      const m = await pedido(); await cobrada(m); await base(m); await alerta(`cobrada:${await PID(m)}`, 'resuelta_a_mano'); const n0 = avisados.length, r = await SALIDAS[2][2](BIEN, m), DA = cargarApp('apps/web/lib/dinero-alertas.ts', S);
      const ST = { cities: [], role: 'admin', puede: () => true, ...await q1(`select user_id::text as id from staff_members where status = 'active' and role in ('admin', 'finanzas') order by role, user_id limit 1`) }, F = (await DA.alertasDinero(ST, true, null, 300)).filas.find((x) => JSON.stringify(x).includes(m.num)), t = cargarApp('apps/web/lib/devolucion-cancelar.ts', S).textoPanelCancelar(r.devolucion);
      ok(!!F && /está revisando un cobro/.test(t.es) && /is reviewing one charge/.test(t.en) && cuantos('merc_cx_neg', n0) === 1, 'sola: sale en la cola de dinero y el panel del negocio también lo dice', [F, t, r.devolucion]);
      const CC = cargarApp('apps/web/lib/cierre-cliente.ts', { ...S, 'apps/web/lib/pedido-cancelar.ts': PC }), x = await CC.cierreDelCliente(U, m.num); ok(REV.test(x?.dinero.es ?? '') && !MAL.test(x.dinero.es), '… y la página del pedido, lo mismo', x);
      await q(`insert into money_alert_notes (alert_id, action, note, staff_id) select a.id, 'resuelta', 'prueba', (select user_id from staff_members order by user_id limit 1) from money_alerts a where a.subject_id = 'revisada:' || $1`, [await PID(m)]);
      await vueltas(m); await MER.saldarSalida(m.op); ok(await devs(m) === '' && (await q(`select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.subject_id = 'revisada:' || $1`, [await PID(m)])).length === 1, '… y resuelta por el equipo, no se abre otra vez ni sale el dinero', await devs(m)); }
    for (const [que, st, amt, fila] of [['ya se había devuelto entero por la app', 'refunded', 2200, 'done'], ['la app lo está devolviendo entero', 'captured', 0, 'pending']]) { const m = await pedido(); await cobrada(m); await base(m); const p = await PID(m); await alerta(`cobrada:${p}`, 'resuelta');
      await q(`insert into refunds (payment_id, amount_cents, reason, initiated_by, status, idem_key, sent_at, done_at) values ($1::bigint, 2200, 'Prueba', 'business', $2, 'prueba-' || $1, now(), case when $2 = 'done' then now() end)`, [p, fila]); await q(`update payments set status = $2, refunded_cents = $3 where id = $1::bigint`, [p, st, amt]); if (amt) await q(`update sim_intents set refunded_cents = 2200 where id in ${PI}`, [m.op]);
      const n0 = avisados.length; await SALIDAS[2][2](BIEN, m); ok(await nuevas(m) === '' && !/revisando|No se cobr/.test(dice(n0)) && cuantos('merc_cx_neg', n0) === 1 && (await devs(m)).split(',').length === 1, `${que}: ni alerta ni aviso especial`, [await nuevas(m), dice(n0), await devs(m)]); }
    { // Resuelta después de cancelar: como está.
      const m = await viejo(0); await alerta(`cobrada:${await PID(m)}`, 'resuelta'); await vueltas(m); ok(await devs(m) === '' && await nuevas(m) === '' && await deudaOp(m) === '', 'resuelta después de cancelar: ni alerta nueva ni dinero, como estaba', [await devs(m), await nuevas(m)]); }
    { // Solo la tomó: vuelve sola y su alerta se cierra.
      const m = await pedido(); await cobrada(m); await base(m); await alerta(`cobrada:${await PID(m)}`, 'me_hago_cargo'); await SALIDAS[2][2](BIEN, m); ok(await devs(m) === '2200 done' && await nuevas(m) === '', 'solo la tomó, sin resolverla: vuelve sola', [await devs(m), await nuevas(m)]); }
    { // Se corta antes de abrir la alerta: la próxima vuelta la abre, una vez.
      const m = await pedido(); await cobrada(m); await base(m); await alerta(`cobrada:${await PID(m)}`, 'resuelta'); const C = motor({ 'apps/web/lib/devolucion-sola.ts': { ...SOLA, saldar: async () => { throw new Error('corte'); } } }), n0 = avisados.length; await SALIDAS[2][2](C, m).catch(() => null); const a = [await nuevas(m), await deudaOp(m)];
      await vueltas(m); ok(a[0] === '' && a[1] === 'open false' && await nuevas(m) === 'refund_stuck 2200 true' && REV.test(dice(n0)) && cuantos('dev_sola', n0) === 1 && await devs(m) === '', 'el proceso se corta al cerrar: el barrido abre la alerta y lo dice, una vez', [a, await nuevas(m), dice(n0)]); }
  }],
  ['Nadie abrió, con un cobro que el equipo ya había revisado', async () => {
    const equipo = [], Z = { ...S, 'apps/web/lib/avisos.ts': { ...avisos, avisarMuchos: async (_i, t, v) => { equipo.push(v?.es?.detalle ?? ''); } }, 'apps/web/lib/nadie-abre.ts': { ...cargarApp('apps/web/lib/nadie-abre.ts', S), pruebasNadie: async () => ({ faltan: [], aviso: null, foto: null, llego: null, llamadas: 2 }) } };
    Z['apps/web/lib/dinero-alertas.ts'] = cargarApp('apps/web/lib/dinero-alertas.ts', Z); Z['apps/web/lib/mercado.ts'] = cargarApp('apps/web/lib/mercado.ts', Z); const N = cargarApp('apps/web/lib/encargo-no-entregado.ts', Z), M = Z['apps/web/lib/mercado.ts'];
    const pid = async (m, k) => (await q1(`select id::text from payments where operation_id = $1::bigint and kind = $2`, [m.op, k])).id, cobra = (m, k) => q(`with p as (update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint and kind = $2 returning stripe_payment_intent as pi) update sim_intents set status = 'succeeded', captured_cents = amount_cents where id in (select pi from p)`, [m.op, k]);
    const sale = (m) => q(`update operations set mode = 'delivery', stage = 'on_the_way', status_detail = 'camino' where id = $1::bigint`, [m.op]);
    const alertas = async (m) => (await q(`select a.subject_id as s, a.amount_cents::int as n, a.detail->>'es' as es, a.detail->>'en' as en from money_alerts a join payments p on a.subject_id = 'revisada:' || p.id where p.operation_id = $1::bigint`, [m.op]));
    const porCobro = async (m) => (await q(`select p.kind || ' ' || cobro_queda(p.id) || ' ' || p.status as x from payments p where p.operation_id = $1::bigint order by p.id`, [m.op])).map((x) => x.x).join(', ');
    // [qué, la primera, lo de más (0: no hay), cuál revisó el equipo, lo devuelto, lo que se queda el negocio de la revisada, lo que lee el equipo]
    for (const [que, ret, extra, cual, vuelve, viaje, lee] of [
      ['lo revisado alcanza para el viaje', 2200, 500, 'full', '500 done', 300, /se queda \$3[^\d].*como mucho, \$19[^\d]/], ['lo revisado es el segundo cobro', 2200, 500, 'extra', '2200 done', 300, /se queda \$3[^\d].*como mucho, \$2[^\d]/],
      ['lo revisado no alcanza: el resto sale del otro', 200, 2500, 'full', '2400 done', 200, /se queda \$2[^\d].*no queda nada por devolver/], ['solo hay un cobro, el revisado', 2200, 0, 'full', '', 300, /se queda \$3[^\d].*como mucho, \$19[^\d]/],
      ['ninguno revisado', 2200, 500, null, '1900 done,500 done', 0, null]]) {
      const m = await pedido({ ret, flete: 300 }); if (extra) { await conMas(m, extra); await cobra(m, 'extra'); } await cobra(m, 'full'); await sale(m); if (cual) await alerta(`cobrada:${await pid(m, cual)}`, 'resuelta');
      const n0 = avisados.length, e0 = equipo.length, rev = cual === 'full' ? ret : cual ? extra : 0, r = await N.noEntregado({ negocio: B, numero: m.num, userId: DUENA, motivo: 'enc_nadie', visto: ret + extra - 300 }), t = await tarjeta(m), A = await alertas(m), d = loQueDijo('dlv_no_entregado', n0);
      ok(r.ok && await devs(m) === vuelve && t.paga === (cual ? rev + 300 - viaje : 300) && t.viva === 0, `${que}: vuelve lo justo`, [r, t, await devs(m), await porCobro(m)]);
      ok(cual ? A.length === 1 && A[0].s === `revisada:${await pid(m, cual)}` && A[0].n === rev && lee.test(A[0].es) && /The business keeps/.test(A[0].en) && equipo.length === e0 + 1 && lee.test(equipo[e0]) : !A.length && equipo.length === e0, `… ${cual ? 'una alerta, con lo que se queda el negocio, y el equipo la recibe' : 'ninguna alerta'}`, [A, equipo.slice(e0)]);
      ok(/Quedan cobrados \$3(?:\.00)? del envío/.test(d) && !/No se cobr|va en camino/.test(d) && (cual ? /está revisando el cobro de/.test(d) : !/revisando/.test(d)) && (vuelve ? /Te devolvimos/.test(d) : !/devolvimos/.test(d)) && cuantos('dlv_no_entregado', n0) === 1, '… y el cliente lee lo que se revisa, lo que vuelve y el viaje', d);
      const f = await porCobro(m); await M.repararMercado(B); await N.barrerNoEntregados(); await M.repararMercado(B); const pag = (await N.dineroNoEntregadoCliente(m.op)).es;
      ok(await porCobro(m) === f && (await alertas(m)).length === A.length && equipo.length === e0 + A.length && cuantos('dlv_no_entregado', n0) === 1 && pag === d && !(await M.negociosPorDevolver()).includes(B), '… los barridos no mueven nada, no repiten y no lo vuelven a tomar; la página dice lo mismo', [f, await porCobro(m), pag]);
      if (cual && rev > viaje) { const c = await COB.devolverPago({ paymentId: await pid(m, cual), centavos: rev - viaje, por: 'admin', actorId: DUENA, motivo: 'Prueba: lo decidió el equipo', idem: `prueba-op-${m.op}` }); await M.repararMercado(B); ok((await tarjeta(m)).paga === 300, '… el equipo devuelve lo demás: queda cobrado el viaje, exacto', [c, await tarjeta(m)]); }
    }
    { // De lo revisado ya había vuelto casi todo; lo de más sigue retenido: solo se cobra lo que falta del viaje.
      const m = await pedido({ flete: 300 }); await conMas(m, 500); await cobra(m, 'full'); await sale(m); await q(`update operations set details = details || '{"approved_total": 2700, "approved_at": "2026-01-01"}' where id = $1::bigint`, [m.op]); const p = await pid(m, 'full'); const dv = await COB.devolverPago({ paymentId: p, centavos: 2100, por: 'admin', actorId: DUENA, motivo: 'Prueba', idem: `prueba-op-${m.op}` }); await alerta(`cobrada:${p}`, 'resuelta');
      const r = await N.noEntregado({ negocio: B, numero: m.num, userId: DUENA, motivo: 'enc_nadie', visto: 300 }), t = await tarjeta(m); ok(r.ok && t.paga === 300 && t.viva === 0 && await porCobro(m) === 'full 100 partially_refunded, extra 200 captured', 'de lo revisado quedaba $1: del otro se cobran solo $2', [dv, r, t, await porCobro(m)]); }
    { // Resuelta después de cerrarse: como hoy.
      const m = await pedido({ flete: 300 }); await cobra(m, 'full'); await sale(m); await q(`update operations set cancel_reason = 'enc_nadie' where id = $1::bigint`, [m.op]); await cierraYa(m); await alerta(`cobrada:${await pid(m, 'full')}`, 'resuelta'); await M.repararMercado(B); ok(await devs(m) === '1900 done' && !(await alertas(m)).length, 'resuelta después de cerrarse: como hoy', await devs(m)); }
  }],
  // 24 dic (revisión) · Lo que el equipo escriba en la alerta vieja DESPUÉS de cerrar no cambia lo que ya había decidido.
  ['Una nota en la alerta vieja después de cerrar', async () => {
    const N = cargarApp('apps/web/lib/encargo-no-entregado.ts', { ...S, 'apps/web/lib/nadie-abre.ts': { ...cargarApp('apps/web/lib/nadie-abre.ts', S), pruebasNadie: async () => ({ faltan: [], aviso: null, foto: null, llego: null, llamadas: 2 }) } });
    const nota = async (a, x) => { await esperar(5); await q(`insert into money_alert_notes (alert_id, action, note, staff_id) values ($1::bigint, $2, 'prueba', (select user_id from staff_members order by user_id limit 1))`, [a, x]); };
    const nadie = async (z, m) => { await q(`update operations set mode = 'delivery', stage = 'on_the_way', status_detail = 'camino' where id = $1::bigint`, [m.op]); return N.noEntregado({ negocio: B, numero: m.num, userId: DUENA, motivo: 'enc_nadie', visto: 1900 }); };
    for (const [que, nace, pasa] of [['canceló el negocio', () => pedido(), SALIDAS[2][2]], ['nadie abrió', () => pedido({ flete: 300 }), nadie], ['venció', porContestar, SALIDAS.find((x) => /venció/.test(x[0]))[2]]])
      for (const notas of [['me_hago_cargo'], ['reabierta'], ['reabierta', 'resuelta']]) {
        const m = await nace(); await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]); const p = (await q1(`select id::text from payments where operation_id = $1::bigint`, [m.op])).id;
        await alerta(`cobrada:${p}`, 'resuelta'); const a = (await q1(`select id::text from money_alerts where subject_id = $1`, [`cobrada:${p}`])).id; const x = await pasa(BIEN, m); for (const y of notas) await nota(a, y);
        await MER.repararMercado(B); await otraVuelta(m); await MER.saldarSalida(m.op); await otraVuelta(m); await MER.repararMercado(B); const t = await tarjeta(m), v = (await q(`select n.action from money_alert_notes n where n.alert_id = $1::bigint order by n.at, n.id`, [a])).map((y) => y.action).join();
        ok(x.ok && await devs(m) === '' && t.paga === 2200 && v === ['resuelta', ...notas].join() && (await q(`select 1 from money_alerts where subject_id = $1`, [`revisada:${p}`])).length === 1, `${que}, y después «${notas.join('» y «')}»: no vuelve solo`, [x, await devs(m), t, v]);
      }
    // Tomada antes de cerrar y resuelta después: nunca se decidió con el pedido vivo. Y resuelta y reabierta antes de cerrar: se dejó sin decidir. Las dos vuelven solas.
    { const m = await pedido(); await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]); const p = (await q1(`select id::text from payments where operation_id = $1::bigint`, [m.op])).id; await alerta(`cobrada:${p}`, 'resuelta'); await nota((await q1(`select id::text from money_alerts where subject_id = $1`, [`cobrada:${p}`])).id, 'reabierta');
      await SALIDAS[2][2](BIEN, m); ok(await devs(m) === '2200 done', 'resuelta y reabierta antes de cerrar: vuelve solo', await devs(m)); }
  }],
  // 24 dic (revisión) · cobro_queda ya descuenta lo que devolvió el banco: no se resta dos veces.
  ['En revisión, con una disputa perdida después de cerrar', async () => {
    const CC = cargarApp('apps/web/lib/cierre-cliente.ts', { ...S, 'apps/web/lib/pedido-cancelar.ts': PC }), N = cargarApp('apps/web/lib/encargo-no-entregado.ts', { ...S, 'apps/web/lib/nadie-abre.ts': { ...cargarApp('apps/web/lib/nadie-abre.ts', S), pruebasNadie: async () => ({ faltan: [], aviso: null, foto: null, llego: null, llamadas: 2 }) } });
    for (const [banco, queda] of [[500, 17], [1500, 7]]) for (const nadie of [false, true]) {
      const m = await pedido(nadie ? { flete: 300 } : {}); await cobrada(m); await q(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [m.op]); const p = (await q1(`select id::text, stripe_payment_intent as pi from payments where operation_id = $1::bigint`, [m.op])); await alerta(`cobrada:${p.id}`, 'resuelta');
      if (nadie) { await q(`update operations set mode = 'delivery', stage = 'on_the_way', status_detail = 'camino' where id = $1::bigint`, [m.op]); await N.noEntregado({ negocio: B, numero: m.num, userId: DUENA, motivo: 'enc_nadie', visto: 1900 }); } else await SALIDAS[2][2](BIEN, m);
      await pierde(m, p.id, banco); const d = nadie ? (await N.dineroNoEntregadoCliente(m.op)).es : (await CC.cierreDelCliente(U, m.num)).dinero.es, r = nadie ? await MER.comoVaNadie(m.op) : (await MER.dineroDelCancelado(m.op, { es: 'x', en: 'x' }));
      ok(new RegExp(`revisando el cobro de \\$${queda}[^\\d]`).test(d) && !/No se cobr|va en camino/.test(d) && (nadie ? r.queda === 300 && r.L[0].monto === queda * 100 : r[0].e === 'revision' && r[0].monto === queda * 100), `${nadie ? 'nadie abrió' : 'canceló el negocio'}, el banco devolvió $${banco / 100}: quedan $${queda} por decidir`, [d, r]);
    }
  }],
  // 24 dic (revisión) · Se paga en el mercado: no hay dinero que devolver, y el aviso de que venció sale igual, una vez.
  ['Se paga en el mercado y la tanda es larga', async () => {
    const m = await porContestar({ local: true }); await q(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [m.op]); const n0 = avisados.length;
    await motor({ 'apps/web/lib/devolucion-sola.ts': { ...SOLA, saldar: async (k) => { const L = await SOLA.saldar(k); await otraVuelta(m); return L; } } }).MER.vencerMercado({ numero: m.num }); await otraVuelta(m); await otraVuelta(m);
    ok(cuantos('merc_exp', n0) === 1 && cuantos('dev_sola', n0) === 0 && /No se cobró nada/.test(loQueDijo('merc_exp', n0)), 'el cliente sabe que venció, una vez', avisados.slice(n0)); 
  }],
  ['Cada aviso, una vez', async () => {
    // La deuda se escribió con otra llave: quien canceló ya lo dijo y el barrido no lo repite.
    for (const [que, , pasa] of SALIDAS.filter((x) => /ya aceptado|llevar/.test(x[0]))) for (const llave of ['pre-', 'cierre-op-']) { const m = await pedido(); if (/llevar/.test(que)) await enCamino(m); await SOLA.seDebe(due, { opId: m.op, idem: `${llave}${m.op}`, motivo: { es: 'Prueba', en: 'Test' }, por: 'policy', actorId: null });
      const n0 = avisados.length; await pasa(BIEN, m); const D = await deudaOp(m); await otraVuelta(m); ok(D === 'done true' && cuantos('dev_sola', n0) === 0 && (await tarjeta(m)).viva === 0, `${que}, con la deuda en otra llave (${llave}): el barrido no lo repite`, [D, avisados.slice(n0).map((a) => a[0])]); }
    // Una tanda larga de vencidos: el barrido de las deudas, en otro proceso, llega antes o a la mitad.
    for (const orden of ['el barrido lo dijo antes', 'el barrido llega mientras se avisa']) { const m = await porContestar(); await q(`update operations set respond_by = now() - interval '1 minute' where id = $1::bigint`, [m.op]); const n0 = avisados.length;
      const lento = orden.includes('antes') ? { 'apps/web/lib/devolucion-sola.ts': { ...SOLA, saldar: async (k) => { const L = await SOLA.saldar(k); await otraVuelta(m); return L; } } }
        : { 'apps/web/lib/avisos.ts': { ...avisos, avisar: async (u, t, v) => { if (t === 'merc_exp') await SOLA.barrerDeudas(m.num); return anota(u, t, v); } }, 'apps/web/lib/devolucion-sola.ts': { ...SOLA, saldar: async (k) => { const L = await SOLA.saldar(k); await q(`update refund_dues set created_at = now() - interval '10 minutes' where idem_key = $1`, [k]); return L; } } };
      await motor(lento).MER.vencerMercado({ numero: m.num }); await otraVuelta(m); ok(cuantos('dev_sola', n0) + cuantos('merc_exp', n0) === 1 && await deudaOp(m) === 'done true', `una tanda larga (${orden}): un solo aviso`, [avisados.slice(n0).map((a) => a[0]), await deudaOp(m)]); }
  }],
];

async function limpiar() {
  const c = await due.connect();
  try {
    await c.query('begin'); await c.query('set local session_replication_role = replica');
    const O = (await c.query(`select id::text from operations where business_id = $1`, [B])).rows.map((x) => x.id), pid = `(select id from payments where operation_id = any($1::bigint[]))`;
    await c.query(`delete from money_alert_notes where alert_id in (select id from money_alerts where business_id = $1)`, [B]); await c.query(`delete from money_alerts where business_id = $1`, [B]);
    await c.query(`delete from sim_intents where id like $1 or id in (select stripe_payment_intent from payments where operation_id = any($2::bigint[])) or id in (select pi from payment_actions where business_id = $3)`, [`pi_sim_mer0_${RUN}_%`, O, B]);
    for (const x of O) await c.query(`delete from sim_intents where id like 'pi_sim_merc-mas-' || $1 || '-%'`, [x]);
    await c.query(`delete from disputes where business_id = $1`, [B]); await c.query(`delete from payment_actions where business_id = $1`, [B]); await c.query(`delete from refunds where payment_id in ${pid}`, [O]);
    await c.query(`delete from media where uploaded_by = any($1::uuid[])`, [personas]);
    for (const t of ['change_proposals', 'payments', 'order_business_cancellations', 'delivery_codes', 'refund_dues', 'operation_events', 'operation_lines']) await c.query(`delete from ${t} where operation_id = any($1::bigint[])`, [O]);
    await c.query(`delete from operations where id = any($1::bigint[])`, [O]);
    for (const t of ['items', 'stripe_accounts', 'business_stats_cache', 'delivery_settings', 'retail_settings', 'business_hours']) await c.query(`delete from ${t} where business_id = $1`, [B]);
    await c.query(`delete from staff_members where user_id = any($1::uuid[])`, [personas]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  await q(`delete from businesses where id = $1`, [B]).catch(() => q(`update businesses set status = 'suspended' where id = $1`, [B]));
  await q(`delete from users where id = any($1::uuid[])`, [personas]).catch(() => undefined);
}

(async () => {
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-MERC', $2, 'active', '{pedidos}')`, [B, `Prueba mer0 ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb)`, [B, d]);
    const item = async (n, cents, kind, tags = []) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, sell, status, tax_pct, tags) values ($1, 'shop', $2::jsonb, $3, $4, $5, 'none', true, 'live', 0, $6::text[]) returning id::text`, [B, JSON.stringify({ es: n, en: n }), cents, kind, kind === 'peso' ? 'lb' : 'u', tags])).id;
    CARNE = await item('Carne mer0', 1000, 'peso', ['mar', 'nuez', 'pica']); ARROZ = await item('Arroz mer0', 500, 'unid'); JABON = await item('Frijol mer0', 300, 'unid');
    U = await persona('Cliente'); DUENA = await persona('Dueña');
    const solo = process.argv[2];
    for (const [t, f] of BLOQUES) if (!solo || t.toLowerCase().includes(solo.toLowerCase())) { console.log(t); U = await persona('Cliente'); await f(); } // cada bloque con su persona: los topes por persona no se heredan
  } catch (e) { fallas++; console.error('✗', e); }
  finally { await esperar(50); await limpiar().catch((e) => { fallas++; console.error('✗ limpiar', e.message); }); await due.end(); await app.end(); }
  console.log(`${fallas ? '✗' : '✓'} mercado-no-puede: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
