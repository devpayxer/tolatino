// 25 dic (Seguridad · S-150) · Algo ya hecho y sin cobrar (el banco no contestaba), y después llega el aviso de que esa retención se canceló: el equipo tiene UNA alerta que sigue abierta, a cada
// parte le llega su aviso una vez y no se cobra nada. Mercado, cita, envío de la tienda, encargo, fiesta y renta. Lo que no tenía nada que cobrar, o ya no va, se suelta sin alerta.
// (La comida está en pedido-cobro-dicho.cjs.) Corre dos veces seguidas. Uso: node pruebas/e2e/hecho-sin-cobrar.cjs
const crypto = require('crypto'), { q, q1, lib, M, cancela, avisos, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), SE = lib('stripe-eventos'), MER = lib('mercado'), COB = lib('cobros'), EST = lib('estimados'), CD = lib('cobro-dicho'), DIN = lib('dinero-alertas'), REN = lib('rentas');
const dice = (pi) => SE.aplicar({ id: `evt_hsc_${crypto.randomUUID()}`, type: 'payment_intent.canceled', data: { object: { id: pi } } });
const opDe = async (x) => (await q1(`select id::text as o from operations where number = $1`, [x.num])).o, viva = async (x) => (await x.C.pagos()).find((p) => p.st === 'held');
const hecho = (x) => q(`update operations set status = 'done', done_at = now() where number = $1`, [x.num]);
const pide = async (m, l4 = '0404') => { const x = await M[m](), r = await x.toca(await x.C.tarjeta(l4), await x.llave()); if (!r.ok) throw new Error(`${m} ${JSON.stringify(r)}`); x.num ??= (await x.C.pagos())[0].num; return x; };
// Lo que corre solo cada minuto, para esta operación y este negocio.
const barre = async (x) => { for (let i = 0; i < 2; i++) { await COB.repararPagos(x.b); if (x.renta) await REN.barrerRentas({ numero: x.num }); await CD.decirPendiente(await opDe(x)); await DIN.cerrarAlertasResueltas(); } };
const cobrado = async (x) => (await x.C.sims()).reduce((s, y) => s + y.cap, 0);
const abiertas = async (x) => (await alertas(await x.C.pagos())).length;
const veces = async (x, a) => (await avisos(x)).filter((y) => y.a === a && /^(biz_)?cobro_/.test(y.tpl)).length;
const CITA = async (objetivo) => { const x = await pide('estimado'), op = await opDe(x); await q(`update payments set capture_target_cents = case when $2 then 0 else held_cents end where operation_id = $1::bigint and status = 'held'`, [op, objetivo === 0]); await hecho(x); return x; };
const CASOS = {
  'un pedido del mercado': async () => { const x = await M.peso({ lb: 2, pm: `pm_sim_visa_0404_${crypto.randomUUID().slice(0, 8)}` }); for (const p of ['listo', 'entregado']) { const r = await MER.pasoMercado(x.b, x.num, p, x.du); if (!r.ok) throw new Error(JSON.stringify(r)); } return x; },
  'lo aprobado de una cita': async () => { const x = await CITA(); await EST.cobrarLiquidacion(await opDe(x)); return x; },
  'un envío de la tienda': async () => { const x = await pide('envio'); for (const p of ['tengo', 'enviado', 'entregado']) { const r = await x.paso(p); if (!r.ok) throw new Error(JSON.stringify(r)); } return x; },
  'una fiesta': async () => { const x = await pide('fiesta'), r = await x.confirma(); if (!r.ok) throw new Error(JSON.stringify(r)); await hecho(x); return x; },
  'un encargo de la tienda': async () => { const x = await pide('pagado'), op = await opDe(x); await q(`insert into operation_encargos (operation_id, business_id, city_id, fecha, prep_from, cancel_until, modo) values ($1::bigint, $2, 'hzl', current_date, now(), now(), 'pickup')`, [op, x.b]); await q(`update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`, [op]); return x; },
};
corre(async () => {
  console.log('1 · Hecho, sin cobrar, y el banco canceló la retención');
  for (const [que, hace] of Object.entries(CASOS)) {
    const x = await hace(), p = await viva(x); if (!p) { ok(false, `${que}: tenía que quedar retenido`, await x.C.pagos()); continue; }
    await cancela(p.pi); await dice(p.pi); await dice(p.pi); await barre(x); await dice(p.pi); await barre(x);
    const P = await x.C.pagos(), A = await avisos(x), sinMonto = A.filter((y) => y.a === 'negocio' && /^biz_cobro_/.test(y.tpl));
    ok(await abiertas(x) === 1, `${que}: una alerta al equipo de dinero, y sigue abierta`, { P, al: await alertas(P) });
    ok(await veces(x, 'persona') === 1 && await veces(x, 'negocio') === 1 && sinMonto.length === 1, `${que}: a cada parte, un aviso`, A);
    ok(P.find((y) => y.id === p.id).fallo === 'canceled' && P.find((y) => y.id === p.id).op === 'done' && await cobrado(x) === 0, `${que}: se lee que no se cobró, y no se cobró nada`, P);
  }
  console.log('2 · La renta devuelta, con lo aprobado sin descontar');
  { const x = await M.estimado(); x.renta = true; x.num = `T-${crypto.randomInt(1e8, 1e9)}`; const pi = `pi_sim_mot_${crypto.randomUUID()}`, pm = await x.C.tarjeta('0404');
    await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 3000, 0, $2, 'requires_capture', 0, 0, $3, 'manual')`, [pi, `acct_sim_${x.b}`, pm]);
    const it = (await q1(`insert into items (business_id, module, name, price_cents, deposit_cents, stock_mode, stock_left, sell, status) values ($1, 'renta', '{"es":"Taladro","en":"Drill"}', 2500, 3000, 'qty', 50, true, 'live') returning id::text`, [x.b])).id;
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'rental', 'hzl', $2, $3, 'done', '{}', 3000, 3000, 'app', gen_random_uuid(), true) returning id::text`, [x.num, x.b, x.C.id])).id;
    await q(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, payment_method, status, out_at, back_at, late_days, late_cents) values ($1::bigint, $2, $3, 'hzl', $4::bigint, '{"es":"Taladro","en":"Drill"}', 2500, 3000, 1, 2500, current_date - 3, current_date - 2, now(), $5, 'back', now() - interval '3 days', now(), 1, 3000)`, [op, x.b, x.C.id, it, pm]);
    await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method, seq) values ($1::bigint, $2, $3, 'hzl', 'security', 'card', $4, 3000, 3000, 0, 'held', 'visa', '4242', now(), true, $5, 1)`, [op, x.C.id, x.b, pi, pm]);
    await REN.barrerRentas({ numero: x.num }); const antes = await q1(`select settle_cents as s from rentals where operation_id = $1::bigint`, [op]);
    await cancela(pi); await dice(pi); await barre(x);
    const c = await q1(`select r.hold_lost_at is not null as perdido, (select count(*)::int from queue_items k where k.queue = 'renta' and k.subject_kind = 'rental' and k.subject_id = r.id::text and k.status = 'open') as caso from rentals r where r.operation_id = $1::bigint`, [op]);
    ok(antes.s === 3000 && c.perdido && c.caso === 1 && (await avisos(x)).filter((y) => y.a === 'negocio').length >= 1, 'su caso le llega al equipo y el negocio lo sabe', { antes, c, a: await avisos(x) }); }
  console.log('2b · Pagado en línea y recogido, con el proceso cortado antes de cobrar');
  for (const [que, hace] of [['a los 5 minutos', '5 minutes'], ['más de una hora después', '61 minutes']]) { const x = await pide('pagado', '4242'), t = await x.paso('tengo'), p = await viva(x), AP = lib('apartados');
    await q(`update operations set status = 'done', stage = 'picked_up', done_at = now() - $2::interval where number = $1`, [x.num, hace]); await cancela(p.pi); await dice(p.pi); await dice(p.pi); for (let i = 0; i < 2; i++) { await AP.repararApartados(x.b); await barre(x); }
    const o = await q1(`select status as st, pay_mode as modo from operations where number = $1`, [x.num]), A = (await avisos(x)).filter((y) => y.tpl === 'apt_caja').length, n = await abiertas(x), caja = hace === '5 minutes';
    ok(t.ok && await cobrado(x) === 0 && (await x.C.pagos())[0].st === 'released' && (caja ? o.st === 'confirmed' && o.modo === 'local' && A === 1 && n === 0 : o.st === 'done' && o.modo === 'app' && A === 0 && n === 1), `${que}: ${caja ? 'vuelve a la caja y la persona lo sabe, una vez' : 'no se reabre y queda una alerta al equipo'}`, { t, o, A, n, P: await x.C.pagos() }); }
  console.log('3 · Lo que no había que cobrar');
  { const x = await CITA(0), p = await viva(x); await cancela(p.pi); await dice(p.pi); await barre(x); ok((await x.C.pagos()).find((y) => y.id === p.id).st === 'released' && !(await abiertas(x)) && !(await veces(x, 'persona')), 'una cita sin nada que cobrar de esa retención: se suelta, sin alerta ni aviso', await x.C.pagos()); }
  { const x = await pide('fiesta', '4242'), p = await viva(x); await q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where number = $1`, [x.num]); await cancela(p.pi); await dice(p.pi); await barre(x); ok((await x.C.pagos()).find((y) => y.id === p.id).st === 'released' && !(await abiertas(x)), 'algo cancelado: se suelta, sin alerta', await x.C.pagos()); }
  { const x = await CASOS['un pedido del mercado'](), p = await viva(x); await q(`update payments set payment_method = replace(payment_method, '_0404_', '_4242_') where id = $1::bigint`, [p.id]); await q(`update sim_intents set card = replace(card, '_0404_', '_4242_') where id = $1`, [p.pi]); await barre(x); ok(await cobrado(x) > 0 && !(await abiertas(x)), 'y si el banco al final contesta que sí, se cobra', { P: await x.C.pagos(), c: await cobrado(x) }); }
});
