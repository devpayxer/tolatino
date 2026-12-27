// 25 dic (dinero) · Con un «no» claro del banco no se entrega ni se envía, y la salida que se ofrece funciona de verdad:
//   mercado para recoger, apartado con envío y pagado en línea: el paso se niega y dice qué hacer; con otra tarjeta sigue y se cobra lo justo; en la tienda se cobra allí;
//   el banco que solo no contesta NO frena; el plan de pagos (abono y cuotas) se puede pagar con otra tarjeta, pagar en la tienda o cancelar;
//   y el vigilante: una retención que el banco soltó con la operación en pie da UNA alerta y un aviso a cada parte, sin cobrar ni cancelar.
// Corre dos veces seguidas. Uso: node pruebas/e2e/no-se-entrega-sin-cobro.cjs
const crypto = require('crypto'), { q, q1, lib, M, persona, cancela, seguro, avisos, alertas, cuenta } = require('../lib/motores-dinero.cjs');
const { ok, corre } = cuenta(), O = lib('otra-tarjeta'), MER = lib('mercado'), LAY = lib('layaway');
const oper = (x) => q1(`select status as st, pay_status as pay, pay_mode as modo, total_cents as total from operations where number = $1`, [x.num]);
const pide = async (m, l4 = '4242') => { const x = await M[m](), r = await x.toca(await x.C.tarjeta(l4), await x.llave()); if (!r.ok) throw new Error(`${m} ${JSON.stringify(r)}`); return x; };
const peso = async (l4 = '4242') => { const pm = `pm_sim_visa_${l4}_${crypto.randomUUID().slice(0, 8)}`, x = await M.peso({ lb: 2, pm }); x.paso = (p) => MER.pasoMercado(x.b, x.num, p, x.du); return x; };
const muere = async (x) => cancela((await x.C.pagos())[0].pi), tpl = async (x, a, t) => (await avisos(x)).filter((y) => y.a === a && t.test(y.tpl)).length;
const vivas = async (x) => (await x.C.sims()).filter((s) => s.st === 'requires_capture').length, capt = async (x) => (await x.C.sims()).reduce((s, y) => s + y.cap, 0);
const plan = async (x) => q1(`select pl.status as st, (select string_agg(y.status, ',' order by y.seq) from layaway_payments y where y.plan_id = pl.id) as cu from layaway_plans pl join operations o on o.id = pl.operation_id where o.number = $1`, [x.num]);
corre(async () => {
  console.log('1 · El mercado, para recoger');
  { const x = await peso(); await muere(x); const a = await x.paso('listo'), b = await x.paso('listo'), o = await oper(x), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num);
    ok(!a.ok && a.sinCobro && /otra tarjeta/.test(a.msg.es) && /tienda/.test(a.msg.es) && o.st === 'confirmed' && f > 0, 'el banco dijo que no: no pasa a listo y dice qué hacer', { a, o, f });
    ok(!b.ok && await tpl(x, 'persona', /^cobro_otra$/) === 1 && await tpl(x, 'negocio', /^biz_cobro_no$/) === 1 && (await alertas(await x.C.pagos())).length === 1, 'aunque se insista: un aviso a cada parte y una alerta', await avisos(x));
    const mala = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta('0002'), f), otro = await persona('Eva'), ajena = await seguro(O.pagarConOtra(otro.id, x.num, await otro.tarjeta(), f)), suya = await seguro(O.pagarConOtra(x.C.id, x.num, await otro.tarjeta(), f)), menos = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f - 1);
    ok(!mala.ok && !ajena.ok && !suya.ok && !menos.ok && await vivas(x) === 0, 'ni una tarjeta rechazada, ni la de otra persona, ni el pedido de otra persona, ni un monto que no se vio', { mala, ajena, suya, menos });
    const pm = await x.C.tarjeta(), D = await Promise.all([1, 2].map(() => seguro(O.pagarConOtra(x.C.id, x.num, pm, f))));
    ok(D.some((r) => r.ok) && await vivas(x) === 1 && (await x.C.pagos()).filter((p) => p.st === 'held').length === 1 && !(await alertas(await x.C.pagos())).length && await tpl(x, 'negocio', /^biz_otra_tarjeta$/) === 1, 'dos toques con otra tarjeta: una retención, la alerta se cierra y el negocio lo sabe', { D, v: await vivas(x), p: await x.C.pagos() });
    const l = await x.paso('listo'), e = await x.paso('entregado'); ok(l.ok && e.ok && await capt(x) === 2000 && (await oper(x)).pay === 'captured', 'y ya se entrega, cobrando lo que pesó', { l, e, c: await capt(x) }); }
  { const x = await peso(); await muere(x); await x.paso('listo'); const D = await Promise.all([1, 2].map(() => seguro(O.cobrarEnTienda(x.b, x.num, x.du)))), o = await oper(x), l = await x.paso('listo'), e = await x.paso('entregado'), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num);
    ok(D.some((r) => r.ok) && o.modo === 'local' && l.ok && e.ok && await capt(x) === 0 && f === 0 && !(await alertas(await x.C.pagos())).length, 'cobrarle en la tienda: se entrega sin cobrar por la app y ya no se le pide tarjeta', { D, o, l, e, f }); }
  { const x = await peso(), r = await seguro(O.cobrarEnTienda(x.b, x.num, x.du)); ok(!r.ok && (await oper(x)).modo === 'app' && await vivas(x) === 1, 'con la retención viva no se puede pasar a la tienda', r); }
  // Con cargos de la app (se congelan al pedir): en la tienda no; se dice antes de soltar nada y queda otra tarjeta o cancelar.
  { const x = await peso(), C = await require('../lib/motores-dinero.cjs').conCargo(x.num, 100); await muere(x); const l = await x.paso('listo'), v = await MER.vistaMercado(x.num, { negocio: x.b }), t = await seguro(O.cobrarEnTienda(x.b, x.num, x.du)), p = await x.C.pagos(), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num);
    ok(C === 1 && !l.ok && !/tienda/.test(l.msg.es) && v.sinCobro && !v.sinCobroTienda && v.tiendaNo === 'cargos' && !t.ok && /cargos de la app/.test(t.msg?.es ?? '') && p.every((y) => y.st === 'held') && f > 0 && (await oper(x)).modo === 'app', 'con cargos de la app no se ofrece ni se deja la tienda, y sigue pendiente de otra tarjeta', { C, l, v: [v.sinCobro, v.sinCobroTienda], t, p, f }); }
  // Lo primero se cobró y la diferencia no: en la tienda se cobraría dos veces.
  { const x = await M.peso({ lb: 3 }); x.paso = (p) => MER.pasoMercado(x.b, x.num, p, x.du); const op = (await q1(`select id::text as o from operations where number = $1`, [x.num])).o;
    const ap0 = await x.toca(), p1 = await x.C.pagos(), ex = p1.find((p) => p.kind === 'extra');
    if (ex && ex.st === 'captured') await q(`update payments set status = 'held', captured_at = null, failure_code = 'canceled' where id = $1`, [ex.id]); await q(`update sim_intents set status = 'canceled', captured_cents = 0 where id = $1`, [ex?.pi]); await q(`update operations set details = details - 'settled_at', status = 'confirmed', pay_status = 'held' where id = $1::bigint`, [op]);
    const l = await x.paso('listo'), t = await seguro(O.cobrarEnTienda(x.b, x.num, x.du)), v = await MER.vistaMercado(x.num, { negocio: x.b }), A = (await avisos(x)).filter((y) => /^cobro_/.test(y.tpl)).map((y) => y.body), antes = await capt(x);
    ok(ex && !l.ok && !/tienda/.test(l.msg.es) && !t.ok && /ya se cobró en la app/.test(t.msg.es) && v.sinCobro === true && v.sinCobroTienda === false && v.tiendaNo === 'cobrado' && (await oper(x)).modo === 'app', 'cobrada una parte: ni se ofrece ni se deja cobrar en la tienda', { ap0, p1, l, t, v: [v.sinCobro, v.sinCobroTienda] });
    ok(A.length > 0 && A.every((y) => !/no se te cobró nada/.test(y)), 'y a la persona no se le dice que no se le cobró nada', A);
    const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f), l2 = await x.paso('listo'), e = await x.paso('entregado'); ok(f > 0 && r.ok && l2.ok && e.ok && await capt(x) === 3000 && antes < 3000, 'con otra tarjeta se cobra solo la diferencia', { f, r, l2, e, antes, c: await capt(x) }); }
  { const x = await peso('0404'), l = await x.paso('listo'), e = await x.paso('entregado'); ok(l.ok && e.ok && /todavía no está confirmado/.test(e.mensaje?.es ?? '') && await tpl(x, 'persona', /^cobro_/) === 0, 'el banco solo no contesta: se entrega y se dice que todavía no confirma', { l, e }); }

  // Listo con la retención viva, y el banco la suelta antes de que se lo lleven: ni el repartidor ni DoorDash. Con el banco callado, sí.
  for (const l4 of ['4242', '0404']) { const x = await peso(l4), P = lib('pedido-sin-cobro'), R = lib('repartidor'), rep = await persona('Rolo'), l = await x.paso('listo');
    const did = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, status) values ($1, $2, 'Rolo', 'active') returning id::text`, [x.b, rep.id])).id;
    const op = (await q1(`update operations set mode = 'delivery', driver_id = $2::bigint where number = $1 returning id::text`, [x.num, did])).id; if (l4 === '4242') await muere(x);
    const dd = await P.noSaleSinCobro({ op }), r = await seguro(R.pasoRepartidor(rep.id, x.num, 'recogi')), st = (await q1(`select coalesce(stage, '') as s from operations where id = $1::bigint`, [op])).s;
    if (l4 === '0404') { ok(l.ok && dd === null && r.ok && st === 'on_the_way', 'el repartidor, con el banco callado: se lo lleva', { l, dd, r, st }); continue; }
    ok(l.ok && dd && !r.ok && /falta confirmar el pago/.test(r.msg?.es ?? '') && st !== 'on_the_way', 'ya listo y sin cobro: ni el repartidor ni DoorDash se lo llevan', { l, dd, r, st });
    const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), t = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f), r2 = await seguro(R.pasoRepartidor(rep.id, x.num, 'recogi')); ok(t.ok && r2.ok, 'con otra tarjeta, sale', { f, t, r2 }); }

  console.log('2 · La tienda, con envío y pagado en línea');
  { const x = await pide('envio'); await x.paso('tengo'); await muere(x); const a = await x.paso('enviado'), o = await oper(x); x.total = o.total; const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f), e = await x.paso('enviado');
    ok(!a.ok && o.st === 'confirmed' && f === x.total && r.ok && e.ok && await capt(x) === x.total, 'no se envía; con otra tarjeta sale y se cobra', { a, o, f, r, e, c: await capt(x) }); }
  { const x = await pide('envio'); await x.paso('tengo'); await muere(x); await x.paso('enviado'); const r = await lib('apartado-soltar').soltarApartadoNegocio({ negocio: x.b, userId: x.du, cobros: true, numero: x.num, motivo: 'cliente_pidio' }); const o = await oper(x);
    ok(r.ok && o.st === 'cancelled' && await capt(x) === 0 && !/devuel/.test(r.dinero.es), 'o la tienda lo suelta, sin cobro', { r, o }); }
  { const x = await pide('pagado'); await x.paso('tengo'); await muere(x); await q(`update operations set scheduled_at = now() - interval '5 minutes' where number = $1`, [x.num]); const a = await x.paso('recogio'), A = await avisos(x);
    ok(await capt(x) === 0 && !A.some((y) => /\bse cobr(ó|aron)(?![a-z])/i.test(y.body.replace(/no se (te )?cobró/gi, ''))), 'pagado en línea y la tarjeta murió: nadie dice que se cobró', { a, o: await oper(x), A: A.map((y) => y.body) }); }

  console.log('3 · El plan de pagos');
  { const x = await pide('apartadoPlan'); await muere(x); const t = await x.paso('tengo'), p0 = await plan(x), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f), p1 = await plan(x);
    ok(t.ok && p0.st === 'pending' && f === 1800 && r.ok && p1.st === 'active' && await capt(x) === 1800, 'el abono: con otra tarjeta el plan empieza', { t, p0, f, r, p1 }); }
  { const x = await pide('apartadoPlan'); await muere(x); await x.paso('tengo'); const r = await LAY.cancelarPlan({ numero: x.num, negocio: x.b }, 'business', x.du), o = await oper(x); ok(r.ok && o.st === 'cancelled' && await capt(x) === 0, 'o la tienda lo cancela, sin cargo', { r, o }); }
  { const x = await pide('apartadoPlan'); await muere(x); await x.paso('tengo'); const v = await LAY.cancelarPlan({ numero: x.num, userId: x.C.id, visto: 0 }, 'user', x.C.id), o = await oper(x); ok(v.ok && v.devuelto === 0 && o.st === 'cancelled', 'o lo cancela la persona, sin cargo', { v, o }); }
  const PL = require('../lib/motores-dinero.cjs').plan;
  for (const [que, luego] of [['otra tarjeta', (x) => LAY.pagarCuota(x.C.id, x.num, null, { seq: 1, monto: 4000 })], ['en la tienda', (x) => LAY.pagoEnTienda(x.b, x.num, 1, x.du)]]) {
    const x = await M.cuota(); PL.cobrar = cancela; const a = await seguro(x.toca(await x.C.tarjeta())); PL.cobrar = null; const p0 = await plan(x);
    const r = que === 'otra tarjeta' ? await x.toca(await x.C.tarjeta()) : await luego(x), p1 = await plan(x);
    ok(!a.ok && /no se te cobró nada/i.test(a.msg?.es ?? '') && /due/.test(p0.cu) && r.ok && /^waived,(paid|waived),due$/.test(p1.cu) && await capt(x) === (que === 'otra tarjeta' ? 4000 : 0), `una cuota que el banco no dejó cobrar se paga ${que === 'otra tarjeta' ? 'con ' : ''}${que}`, { a, p0, r, p1, c: await capt(x) }); }

  console.log('4 · El vigilante');
  { const x = await pide('viaje'), y = await pide('viaje'); x.num ??= (await x.C.pagos())[0].num; y.num ??= (await y.C.pagos())[0].num; await muere(x); const P = [...await x.C.pagos(), ...await y.C.pagos()].map((p) => p.id), V = lib('cobro-dicho'), mira = async () => { await q(`update payments set held_at = now() - interval '1 hour', hold_checked_at = now() - interval '9 days' where id = any($1::bigint[])`, [P]);
      for (let i = 0; i < 60 && (await q1(`select count(*)::int as n from payments where id = any($1::bigint[]) and status = 'held' and hold_checked_at < now() - interval '1 day' and coalesce(failure_code, '') <> 'canceled'`, [P])).n; i++) await V.vigilarRetenciones(); };
    await mira(); await mira(); const o = await oper(x), oy = await oper(y);
    ok((await alertas(await x.C.pagos())).length === 1 && await tpl(x, 'persona', /^cobro_/) === 1 && await tpl(x, 'negocio', /^biz_cobro_no$/) === 1 && o.st === 'pending' && await capt(x) === 0, 'la que el banco soltó: una alerta, un aviso a cada parte, y sigue en pie', { o, al: await alertas(await x.C.pagos()), A: await avisos(x) });
    ok(!(await alertas(await y.C.pagos())).length && !(await tpl(y, 'persona', /^cobro_/)) && oy.st === 'pending' && await vivas(y) === 1, 'la que sigue viva no se toca', { oy }); }

  console.log('5 · El aviso de Stripe llega antes que nadie');
  const SE = lib('stripe-eventos'), CD = lib('cobro-dicho'), P = require('../lib/motores-dinero.cjs').P, dice = (type, pi) => SE.aplicar({ id: `evt_nse_${crypto.randomUUID()}`, type, data: { object: { id: pi } } }), pi0 = async (x) => (await x.C.pagos())[0].pi;
  { const x = await peso(), pi = await pi0(x); await cancela(pi); await dice('payment_intent.canceled', pi); const l = await x.paso('listo'), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f), l2 = await x.paso('listo'), e = await x.paso('entregado');
    ok(!l.ok && l.sinCobro && f > 0 && r.ok && l2.ok && e.ok && await capt(x) === 2000, 'el mercado: no sale, y con otra tarjeta sí', { l, f, r, l2, e }); }
  { const x = await pide('envio'); await x.paso('tengo'); const pi = await pi0(x); await cancela(pi); await dice('payment_intent.canceled', pi); const e = await x.paso('enviado'), f = await O.faltaTarjeta({ usuario: x.C.id }, x.num);
    ok(!e.ok && f > 0 && (await alertas(await x.C.pagos())).length === 1, 'el envío: no sale y se puede poner otra tarjeta', { e, f }); }
  { const x = await peso(), pi = await pi0(x); await cancela(pi); await x.paso('listo'); const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), mala = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta('0002'), f); await dice('payment_intent.canceled', pi); const l = await x.paso('listo'), f2 = await O.faltaTarjeta({ usuario: x.C.id }, x.num);
    ok(!mala.ok && !l.ok && f2 === f, 'otra tarjeta rechazada: sigue sin salir y se puede probar otra', { mala, l, f, f2 }); }
  { const x = await peso(), pi = await pi0(x); await cancela(pi); await x.paso('listo'); const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num), pm = await x.C.tarjeta('3184'), a = await O.pagarConOtra(x.C.id, x.num, pm, f); await dice('payment_intent.canceled', pi); if (a.verificar) await P.simBanco(a.verificar.pi, true);
    const b = await O.pagarConOtra(x.C.id, x.num, pm, f); ok(!a.ok && a.verificar && b.ok && await vivas(x) === 1 && (await pi0(x)) === a.verificar.pi, 'otra tarjeta que pide el banco: al confirmar queda esa misma retención', { a, b, v: await vivas(x) }); }
  { const x = await peso(), pi = await pi0(x), pid = (await x.C.pagos())[0].id, op = (await q1(`select operation_id::text as o from payments where id = $1`, [pid])).o, i0 = P.intento.bind(P); await cancela(pi); await CD.retencionMuerta(op); await q(`update payments set failure_code = null where id = $1`, [pid]); let una = false, r;
    P.intento = async (z) => { const y = await i0(z); if (z === pi && !una) { una = true; await q(`update payments set failure_code = 'canceled' where id = $1`, [pid]); r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), await O.faltaTarjeta({ usuario: x.C.id }, x.num)); } return y; };
    try { await CD.retencionMuerta(op); } finally { P.intento = i0; } const p = (await x.C.pagos())[0], l = await x.paso('listo');
    ok(r?.ok && !p.fallo && p.st === 'held' && l.ok && !(await alertas([p])).length, 'puso otra tarjeta mientras se miraba la de antes: la nueva no se marca', { r, p, l }); }
  { const x = await M.cuota(), a = await seguro(x.toca(await x.C.tarjeta('0408'))); const pi = (await x.C.pagos()).find((p) => p.st === 'held')?.pi; if (pi) await dice('payment_intent.succeeded', pi); const t = await LAY.pagoEnTienda(x.b, x.num, 1, x.du), p = await plan(x);
    ok(pi && !t.ok && await capt(x) === 4000 && /^waived,(due|paid),due$/.test(p.cu), 'una cuota ya cobrada por la app no se cobra otra vez en la tienda', { a, t, p }); }
  { const x = await peso(), pi = await pi0(x); await cancela(pi); await x.paso('listo'); const f = await O.faltaTarjeta({ usuario: x.C.id }, x.num); await q(`update businesses set status = 'suspended' where id = $1`, [x.b]);
    try { const r = await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), f); ok(f > 0 && !r.ok && await vivas(x) === 0 && await O.faltaTarjeta({ usuario: x.C.id }, x.num) === 0, 'a un negocio que ya no puede cobrar no se le retiene', { f, r }); } finally { await q(`update businesses set status = 'active' where id = $1`, [x.b]); } }

  console.log('6 · Quién lee el monto');
  { const x = await peso(), equipo = async (nom, partes) => { const p = await persona(nom); await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', $3, $4::text[])`, [x.b, p.id, nom, partes]); return p.id; };
    const hoy = await equipo('Hoy', ['ord']), caja = await equipo('Caja', ['ord', 'pay']), lee = async (u) => (await q(`select title->>'es' as t, body from notifications where user_id = $1 and ref_id = $2 and tpl like 'biz\\_%' order by id`, [u, x.num]).catch(() => q(`select title as t, body from notifications where user_id = $1 and ref_id = $2 and tpl like 'biz\\_%' order by id`, [u, x.num]))).rows.filter((y) => /cobro|seguir/i.test(y.t)).map((y) => `${y.t} ${y.body}`), DIN = /\$\s?\d|banco|tarjeta/i;
    await muere(x); await x.paso('listo'); await O.pagarConOtra(x.C.id, x.num, await x.C.tarjeta(), await O.faltaTarjeta({ usuario: x.C.id }, x.num)); const h = await lee(hoy), k = await lee(caja), d = await lee(x.du);
    ok(h.length === 2 && !h.some((t) => DIN.test(t)) && /no lo entregues todavía/.test(h[0]) && /ya puedes seguir/.test(h[1]), 'quien no lleva Cobros lee qué hacer, sin montos, banco ni tarjeta', h);
    ok(k.length === 2 && d.length === 2 && [...k, ...d].every((t) => /\$\d/.test(t)), 'quien lleva Cobros y la dueña leen el monto', { k, d }); }
  { const x = await pide('viaje'), hoy = (await persona('Hoy')).id; await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Hoy', '{ord}')`, [x.b, hoy]); x.num ??= (await x.C.pagos())[0].num;
    await q(`update operations set details = details || '{"neutro":true}' where number = $1`, [x.num]); await muere(x); const p = (await x.C.pagos())[0]; await q(`update payments set held_at = now() - interval '1 hour', hold_checked_at = null where id = $1`, [p.id]);
    for (let i = 0; i < 60 && !(await alertas([p])).length; i++) await CD.vigilarRetenciones();
    const L = (await q(`select body from notifications where user_id = $1 and ref_id = $2 and tpl = 'biz_cobro_no'`, [hoy, x.num])).rows;
    ok(L.length === 1 && !L[0].body.includes(x.num) && /^Lo del \d+ de \w+:/.test(L[0].body) && !/\$|banco|tarjeta/.test(L[0].body), 'en lo reservado, quien no lleva Cobros lee solo el día', L); }
  // Aceptó la otra hora (la noche) o el otro grupo (la inscripción; también una reservada): el resto del equipo lee si está confirmado, nunca cuánto.
  for (const [m, tpl] of [['noche', 'biz_noche_alt_ok_dinero'], ['insc', 'biz_insc_alt_ok_din'], ['insc', 'biz_inscn_alt_ok_din']]) {
    const x = await pide(m), p = await persona('Todo'), N = lib('noche-reservas'), I = lib('inscripciones'), D = async () => (await q1(`select details as d from operations where number = $1`, [x.num])).d; let a, r;
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) select $1, $2, 'staff', 'active', 'Todo', array_agg(distinct z.biz_parte) from notif_templates z where z.biz_parte not in ('pay', 'all')`, [x.b, p.id]);
    if (tpl.includes('inscn')) await q(`update operations set details = details || '{"neutro":true}' where number = $1`, [x.num]);
    if (m === 'noche') { a = await N.responderMesa(x.b, x.num, 'otra', x.du, Number((await D()).arrive) + 30); r = await N.nocheCliente(x.C.id, x.num, 'aceptar'); if (!r.ok && r.mesa) r = await N.nocheCliente(x.C.id, x.num, 'aceptar', r.mesa); }
    else { const g = (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, purpose) select business_id, city_id, item_id, '{"es":"Otro grupo","en":"Other group"}', current_date + 15, current_date + 75, 20, 'insc' from class_groups where id = $1 returning id::text`, [(await D()).group_id])).id; a = await I.responderInsc(x.b, x.num, 'otro', x.du, g); r = await I.inscCliente(x.C.id, x.num, 'aceptar'); }
    const L = async (u) => (await q(`select body from notifications where user_id = $1 and ref_id = $2 and tpl = $3`, [u, x.num, tpl])).rows.map((y) => y.body), h = await L(p.id), d = await L(x.du);
    ok(a.ok && r.ok && h.length === 1 && !/\$|banco|tarjeta/i.test(h[0]) && /confirmad/.test(h[0]) && d.length === 1 && /\$50/.test(d[0]) && (m === 'noche' || !tpl.includes('inscn') || (!h[0].includes(x.num) && /la solicitud del \d+ de/.test(h[0]) && d[0].includes(x.num))), `${tpl}: sin Cobros, sin monto; la dueña, con monto`, { a, r, h, d }); }
  { const x = await peso(); await muere(x); await x.paso('listo'); const v = await MER.vistaMercado(x.num, { negocio: x.b }).catch((e) => String(e)); ok(v?.sinCobro === true, 'al panel no le viaja cuánto falta', v?.sinCobro ?? v); }
});
