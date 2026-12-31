// HGR-65 (27 dic) · La comisión que queda de un cobro, contra SU liquidación y al centavo, con el código real (servidor con su rol de base de datos) y el simulador de pagos. Sin navegador.
//   1 Boletos: sin tocar, cancela el comprador (pierde el cargo), cancela una parte, devuelve el organizador, cancela el evento, cortesía de To'Latino, disputa perdida y sin comisión = evt_tramo_calc.
//   2 Ventas con fecha: sin tocar, devuelta una parte, cancela el negocio, disputa perdida y sin comisión = lo que guarda y paga su liquidación (fogon_liquidaciones).
//   3 El cobro de siempre: en proporción, como lo devuelve la pasarela; cortesía, soltado y sin comisión.
//   4 Las pantallas: ficha del negocio, Transacciones (fila, «Devolver», 90 días), Ingresos, la orden de boletos y Cobros del panel dicen esa cifra.
// Uso: node pruebas/e2e/comision-queda.cjs (base arriba). Guardián: comisionQuedaUna; al revés: alrevesComisionQueda.cjs. Escribe ✓ o ✗ por comprobación (_fogon.cjs).
const crypto = require('crypto');
const EQ = { id: null, role: 'admin', roleName: 'Admin', first_name: 'Equipo', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['sop'], puede: () => true };
const X = require('./_fogon.cjs')({ 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null, dispositivo: async () => null, normalizarTelefono: (t) => t } });
const { ok, db, q1, L } = X, q = (s, v) => db.query(s, v), RUN = X.RUN;
const quieta = async (s, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(s, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };

X.correr(async () => {
  const { QUEDA } = L('cobros');
  const queda = (op) => q1(`select coalesce(sum(k.com), 0)::int as com, coalesce(sum(k.serv), 0)::int as serv, coalesce(sum(k.dev), 0)::int as dev, coalesce(sum(k.neto), 0)::int as neto from payments p cross join ${QUEDA('p')} k where p.operation_id = $1::bigint`, [op]);
  const perder = (op) => quieta(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_sim_q' || p.id, p.id, p.operation_id, p.business_id, 'hzl', p.amount_cents - p.refunded_cents, 'general', 'lost', true from payments p where p.operation_id = $1::bigint`, [op]);
  const staff = await X.persona('Sofia'); await q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1::uuid, 'admin', '{}', 'active', $1::uuid) on conflict (user_id) do nothing`, [staff]);
  const devolver = (op, cents, nuestra = false) => (nuestra === 'drive' ? quieta : q)(`with p as (select id from payments where operation_id = $1::bigint), r as (insert into refunds (payment_id, amount_cents, reason, idem_key, initiated_by, actor_id, status, stripe_refund_id, done_at, keep_transfer) select id, $2, '{"es":"p","en":"p"}', 'cq-' || $3::text, 'admin', $5::uuid, 'done', 're_sim_cq_' || $3::text, now(), $4 from p returning payment_id)
    update payments x set refunded_cents = refunded_cents + $2, status = case when refunded_cents + $2 >= amount_cents then 'refunded' else 'partially_refunded' end from r where x.id = r.payment_id`, [op, cents, crypto.randomUUID(), !!nuestra, staff]);
  const S = { ...EQ, id: staff }, TX = L('admin-tx'), AD = L('admin-dinero'), PL = L('admin-planes'), CB = L('cobros'), BA = L('boletos-admin');
  const VACIO = { tab: 'all', q: '', st: [], pag: 1, sub: null };
  const kpi = async () => { const k = (await TX.listaTx(S, VACIO)).kpi; return { com: Number(k.com), svc: Number(k.svc) }; }, ing = async () => (await PL.ingresos(S)).semanas.reduce((s, x) => s + Number(x.fee), 0);
  const OPS = [];
  // 28 dic · Las dos cifras son de toda la base, y otra prueba puede dejar devoluciones a medias que salen o fallan mientras corre esta (din9t10: cuatro de $20; al fallar, vuelve su comisión).
  // Lo de los demás se mide aparte, antes y después de leer las pantallas (si cambió en medio, se lee otra vez), y se descuenta: la cuenta de estos cobros sigue siendo exacta.
  const ajeno = async () => q1(`select coalesce(sum(k.com) filter (where p.captured_at > now() - interval '90 days'), 0)::int as com, coalesce(sum(k.serv) filter (where p.captured_at > now() - interval '90 days'), 0)::int as svc,
      coalesce(sum(k.com + k.serv) filter (where date_trunc('week', p.captured_at at time zone 'America/New_York') between date_trunc('week', now() at time zone 'America/New_York') - interval '7 weeks' and date_trunc('week', now() at time zone 'America/New_York')), 0)::int as sem
    from payments p cross join ${QUEDA('p')} k where p.status in ('captured', 'partially_refunded', 'refunded') and not (p.operation_id = any($1::bigint[]))`, [OPS]);
  const cifras = async () => { for (let i = 0; i < 10; i++) { const a = await ajeno(), k = await kpi(), s = await ing(), z = await ajeno(); if (JSON.stringify(a) === JSON.stringify(z)) return { com: k.com - a.com, svc: k.svc - a.svc, sem: s - a.sem }; } throw new Error('la base no para de moverse'); };
  const c0 = await cifras();

  // ── 1
  console.log('1 · Boletos: lo mismo que la liquidación del evento');
  const { id: B, du: DU } = await X.negocio(), BO = L('boletos'), DE = L('boletos-despues'), CX = L('evt-cambios');
  await q(`update businesses set category_id = 'NEG-NOCHE', modules_on = '{eventos}', owner_user_id = $2::uuid where id = $1`, [B, DU]);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict (business_id) do nothing`, [B, `acct_sim_${B}`]); // al ponerle dueño, la de antes se archiva
  await q(`insert into event_organizers (business_id, city_id, verified_at) values ($1, 'hzl', now()) on conflict (business_id) do update set verified_at = now()`, [B]);
  const evento = async () => {
    const id = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, doors_before_min, min_age, tickets_cfg, tables_cfg, addons_cfg, door_caps)
      values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date + 9, 1200, 1380, 'tickets', 'live', now(), now(), 60, 0, $3::jsonb, '[]', '[]', '{}') returning id::text`,
      [B, JSON.stringify({ es: `Noche ${RUN}`, en: `Night ${RUN}` }), JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 4000, cap: 200, off: false }])])).id;
    await q(`select evt_sincronizar_fechas($1::bigint)`, [id]);
    return { id, f: (await q1(`select id::text from event_dates where event_id = $1::bigint`, [id])).id, t: (await q1(`select id::text from ticket_types where event_id = $1::bigint and cfg_key = 'gen'`, [id])).id };
  };
  const compra = async (n = 1) => {
    const e = await evento(), u = await X.persona('Ana'), pm = `pm_sim_visa_4242_${crypto.randomBytes(4).toString('hex')}`;
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1::uuid, $2, 'visa', '4242', '12/30', true, true)`, [u, pm]);
    const a = await BO.apartar(u, { fecha: e.f, boletos: [{ id: e.t, q: n }], mesa: null, extras: [], codigo: null }); if (!a.ok) throw new Error(JSON.stringify(a.msg));
    const r = await BO.pagarBoletos(u, a.apartado, pm, [], 'pruebas'); if (!r.ok) throw new Error(JSON.stringify(r.msg));
    const o = await q1(`select o.id::text as op, p.id::text as pago, p.fee_cents as fee, p.amount_cents as amt, p.transfer_group as g from operations o join payments p on p.operation_id = o.id where o.number = $1`, [r.numero]);
    OPS.push(o.op); return { ...o, e, u, num: r.numero, cods: (await q(`select code from tickets where operation_id = $1::bigint order by id`, [o.op])).rows.map((x) => x.code) };
  };
  const cuadra = async (c, com, m) => { const l = await q1(`select fee, refunded, disputed from evt_tramo_calc($1::bigint, null)`, [c.e.f]), k = await queda(c.op);
    ok(k.com === l.fee && k.serv === 0 && k.dev === l.refunded && k.com === com && k.neto === Math.max(0, c.amt - l.refunded - l.disputed - l.fee), `${m}: queda $${(k.com / 100).toFixed(2)} (liquidación ${l.fee}, devuelto ${k.dev}/${l.refunded}, le toca ${k.neto})`); return k; };
  const T = {};
  { const c = T.entero = await compra(); ok(c.g?.startsWith('evt-') && c.fee > 0, `el boleto se cobra en la plataforma, con comisión ${c.fee} de ${c.amt}`); await cuadra(c, c.fee, 'sin devolver'); }
  { const c = T.comprador = await compra(), r = await DE.cancelarBoletos(c.u, c.num, c.cods, crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg));
    const k = await cuadra(c, c.fee, 'cancela el comprador: pierde el cargo y la comisión queda entera'); ok(k.dev === c.amt - c.fee && k.neto === 0, `le vuelve lo demás y al organizador no le queda nada (${k.dev}, ${k.neto})`); }
  { const c = T.parte = await compra(3), r = await DE.cancelarBoletos(c.u, c.num, [c.cods[0]], crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg)); await cuadra(c, c.fee, 'cancela uno de tres'); }
  { const c = T.orgParte = await compra(3), r = await DE.devolverDesdePanel(B, DU, c.num, [c.cods[0]], crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg)); await cuadra(c, c.fee - Math.round(c.fee / 3), 'el organizador devuelve uno de tres: perdona su cargo'); }
  { const c = T.org = await compra(), r = await DE.devolverDesdePanel(B, DU, c.num, c.cods, crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg)); await cuadra(c, 0, 'el organizador devuelve todo'); }
  { const c = T.evento = await compra(2), r = await CX.cancelarEvento({ tipo: 'admin', userId: staff, cities: ['hzl'] }, c.e.id, 'event', null, 'admin', 'Se canceló en la prueba'); if (!r.ok) throw new Error(JSON.stringify(r.msg));
    for (let i = 0; i < 6 && (await q1(`select refunded_cents < amount_cents as x from payments where id = $1::bigint`, [c.pago])).x; i++) await CX.barrerCancelaciones?.();
    await cuadra(c, 0, 'se cancela el evento'); }
  { const c = T.doble = await compra(); await q(`insert into payments (operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent, captured_at, simulated, transfer_group, seq) select operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, status, stripe_payment_intent || '_b', now(), simulated, transfer_group, 2 from payments where id = $1::bigint`, [c.pago]);
    await quieta(`update event_dates set status = 'cancelled' where id = $1::bigint`, [c.e.f]); c.amt *= 2; await cuadra(c, c.fee, 'fecha cancelada con un segundo cobro: ese sobra entero'); }
  { const c = T.cortesia = await compra(); await devolver(c.op, 1000, true); await cuadra(c, c.fee, "To'Latino devuelve $10 de su bolsillo"); }
  // Las ramas raras de una devolución del organizador: no salió, se hizo por fuera, se repitió (lines_of) y la línea que se quedó sin saldo.
  { const c = T.rara = await compra(2), r = await DE.devolverDesdePanel(B, DU, c.num, [c.cods[0]], crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg)); const m = c.fee / 2;
    const rf = (await q1(`select id::text from refunds where payment_id = $1::bigint`, [c.pago])).id, pon = (x) => quieta(`update refunds set ${x} where id = $1::bigint`, [rf]);
    await pon(`status = 'failed'`); await cuadra(c, c.fee, 'la devolución no salió: la comisión sigue entera');
    await pon(`outside_at = now()`); await cuadra(c, m, 'no salió y se devolvió por fuera: baja');
    await pon(`outside_at = null`); await quieta(`insert into refunds (payment_id, amount_cents, reason, idem_key, initiated_by, actor_id, status, lines_of, retry_of) select payment_id, amount_cents, reason, idem_key || '-otra', initiated_by, actor_id, 'pending', id, id from refunds where id = $1::bigint`, [rf]); await cuadra(c, m, 'no salió y se mandó otra vez: baja');
    await quieta(`delete from refunds where retry_of = $1::bigint`, [rf]); await quieta(`update ticket_refund_lines set refund_id = null, amount_cents = 0, fee_kept_cents = 0 where refund_id = $1::bigint`, [rf]); await cuadra(c, m, 'la línea que se quedó sin saldo: baja'); }
  { const c = T.perdida = await compra(); await perder(c.op); await cuadra(c, 0, 'se pierde la disputa'); }
  { const c = T.mixta = await compra(3), r = await DE.cancelarBoletos(c.u, c.num, [c.cods[0]], crypto.randomUUID()); if (!r.ok) throw new Error(JSON.stringify(r.msg)); await perder(c.op); await cuadra(c, 0, 'cancela una parte y después se pierde la disputa'); }
  { const c = T.sin = await compra(); await quieta(`update payments set fee_cents = 0, service_cents = 0 where id = $1::bigint`, [c.pago]); await quieta(`update tickets set fee_cents = 0 where operation_id = $1::bigint`, [c.op]); await cuadra(c, 0, 'sin comisión');
    await devolver(c.op, 1000); await cuadra(c, 0, 'sin comisión y devuelta una parte'); }

  // ── 2
  console.log('2 · Ventas con fecha: lo mismo que guarda y paga su liquidación');
  const F = L('fogon'), PED = L('pedidos'), LQ = L('fogon-liquidacion');
  const venta = async (o = {}) => { const { id: b, du } = await X.negocio(), V = await X.venta(b, { Pan: { hay: 9, cents: 2000 } }, { lleva: true }), u = await X.persona('Fer');
    const a = await F.apartarFogon(u, { venta: V.v, hora: V.h[2], lineas: [{ p: V.p.Pan, q: 1 }] }), r = await X.pagar(F, u, a.apartado); if (!r.ok) throw new Error(JSON.stringify([a, r]));
    let x = await X.op(r.numero); OPS.push(x.id); if (o.antes) await o.antes(x);
    if (!o.cancela) { await quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date - 1, prep_from = now() - interval '3 hours', cancel_until = now() - interval '4 hours' where operation_id = $1::bigint`, [x.id]);
      await quieta(`update operations set scheduled_at = now() - interval '10 minutes', status = 'done', stage = 'delivered', done_at = now() - interval '1 day' where id = $1::bigint`, [x.id]); }
    else { X.panel = { yo: { id: du }, negocio: { id: b, city_id: 'hzl' }, partes: ['ord', 'cat', 'din', 'staff'], esDueno: true }; await o.cancela(x, b, du, V.v, u); for (let i = 0; i < 3; i++) await CB.barrerDevolucionesPago(); }
    return { ...(await X.op(r.numero)), b, du }; };
  const paga = async (x, com, serv, m) => { await LQ.barrerLiquidacionesFogon(); const l = await q1(`select comision_cents as com, cargos_cents as serv, devuelto_cents as dev, net_cents as neto, status from fogon_liquidaciones where business_id = $1`, [x.b]), k = await queda(x.id);
    ok(l && k.com === l.com && k.serv === l.serv && k.dev === l.dev && k.neto === l.neto && k.com === com && k.serv === serv, `${m}: queda $${(k.com / 100).toFixed(2)} y ${k.serv} de cargos (liquidación ${JSON.stringify(l)}, regla ${JSON.stringify(k)})`); };
  const W = {};
  { const x = W.entera = await venta(); ok(x.grupo.startsWith('fog-') && x.serv > 0 && x.fee > x.serv, `se cobra en la plataforma: ${x.fee} con ${x.serv} de cargos al cliente`); await paga(x, x.fee - x.serv, x.serv, 'sin devolver'); }
  { const x = W.parte = await venta({ antes: (y) => devolver(y.id, 500) }), prod = x.cobrado, f = (prod - 500) / prod; await paga(x, Math.round((x.fee - x.serv) * f), Math.round(x.serv * f), 'devuelta una parte'); }
  { const x = W.sin = await venta({ antes: (y) => quieta(`update payments set fee_cents = 0, service_cents = 0 where operation_id = $1::bigint`, [y.id]) }); await paga(x, 0, 0, 'sin comisión'); }
  const nada = async (x, m) => { const l = await q1(`select comision as com, cargos as serv, neto from fogon_dinero($1::bigint)`, [x.id]), k = await queda(x.id); await LQ.barrerLiquidacionesFogon(); const t = (await q1(`select coalesce(sum(net_cents), 0)::int as n from fogon_liquidaciones where business_id = $1 and status = 'paid'`, [x.b])).n;
    ok(k.com === 0 && k.serv === 0 && k.neto === 0 && l.com === 0 && l.neto === 0 && t === 0, `${m}: no queda comisión, y al negocio no se le paga (${JSON.stringify(k)}, pagado ${t})`); };
  await nada(W.negocio = await venta({ cancela: async (y, b, du, v) => { const r = await L('fogon-panel').cancelarVenta(b, du, v, { motivo: 'agotado' }); if (!r.ok) throw new Error(JSON.stringify(r)); } }), 'cancela el negocio');
  await nada(W.comprador = await venta({ cancela: async (y, b, du, v, u) => { const r = await L('encargos').cancelarEncargo(u, y.number); if (!r.ok) throw new Error(JSON.stringify(r)); } }), 'cancela el comprador, a tiempo');
  await nada(W.perdida = await venta({ antes: (y) => perder(y.id) }), 'se pierde la disputa');

  // ── 3
  console.log('3 · El cobro de siempre');
  const N = await X.negocio(), nu = await X.persona('Luz');
  const cobro = async (amt, fee, serv, st = 'captured') => { const op = (await q1(`insert into operations (number, kind, status, business_id, city_id, user_id, total_cents, pay_mode, client_key, sent_at) values ('CQ-' || $1::text, 'appointment', 'done', $2, 'hzl', $3::uuid, $4, 'app', gen_random_uuid(), now()) returning id::text`, [crypto.randomBytes(5).toString('hex'), N.id, nu, amt])).id;
    await q(`insert into payments (operation_id, business_id, city_id, user_id, kind, amount_cents, fee_cents, service_cents, status, stripe_payment_intent, simulated, captured_at) values ($1::bigint, $2, 'hzl', $3::uuid, 'full', $4, $5, $6, $7, 'pi_sim_cq_' || $1::text, true, case when $7 = 'released' then null else now() end)`, [op, N.id, nu, amt, fee, serv, st]); OPS.push(op); return op; };
  const va = async (op, com, serv, neto, m) => { const k = await queda(op); ok(k.com === com && k.serv === serv && k.neto === neto, `${m}: ${JSON.stringify(k)}`); };
  const a = await cobro(10000, 700, 200); await va(a, 500, 200, 9300, 'sin devolver, la comisión y el cargo aparte');
  await devolver(a, 5000); await va(a, 250, 100, 4650, 'la mitad: baja a la mitad, como la devuelve la pasarela');
  await devolver(a, 2000, 'drive'); /* solo tras un recobro de DoorDash: aquí se pone la fila sin él */ await va(a, 250, 100, 4650, "lo que devuelve To'Latino no la baja"); 
  const t2 = await cobro(4000, 300, 0); await devolver(t2, 4000); await va(t2, 0, 0, 0, 'todo devuelto: no queda');
  await va(await cobro(4000, 0, 0), 0, 0, 4000, 'sin comisión');
  await va(await cobro(4000, 300, 0, 'released'), 0, 0, 0, 'soltado: no se cobró nada ni le llega nada');

  // ── 4
  console.log('4 · Las pantallas dicen esa cifra');
  const num = async (op) => (await q1(`select number as n from operations where id = $1::bigint`, [op])).n;
  const c = T.comprador, f1 = (await TX.listaTx(S, { ...VACIO, q: c.num })).filas?.find((x) => x.num === c.num);
  ok(f1?.comision === c.fee, `Transacciones: el boleto que canceló el comprador deja ${c.fee} (${f1?.comision})`);
  const w = W.parte, wk = await queda(w.id), f2 = (await TX.listaTx(S, { ...VACIO, q: w.number })).filas?.find((x) => x.num === w.number), dv = (await TX.porDevolverTx(S, [w.number])).get(w.number); ok(f2?.comision === wk.com && dv?.comision === wk.com, `y la venta con fecha devuelta en parte, ${wk.com}, en la fila y en «Devolver» (${f2?.comision}, ${dv?.comision})`);
  let com = 0, svc = 0; for (const op of OPS) { const k = await queda(op); com += k.com; svc += k.serv; }
  const suelto = (await q1(`select count(*)::int as n from payments p where p.business_id in (select o.business_id from operations o where o.id = any($1::bigint[])) and not (p.operation_id = any($1::bigint[]))`, [OPS])).n;
  ok(suelto === 0, `todos los cobros de estos negocios están en la cuenta: ninguno pasa por ajeno (${suelto})`);
  const c1 = await cifras(); ok(c1.com - c0.com === com && c1.svc - c0.svc === svc, `los 90 días suben justo lo que queda de estos cobros (${c1.com - c0.com} de ${com}; cargos ${c1.svc - c0.svc} de ${svc})`);
  ok(c1.sem - c0.sem === com + svc, `Ingresos, también con lo devuelto entero (${c1.sem - c0.sem} de ${com + svc})`);
  const ficha = (await AD.datosDinero(S, B)), suma = async (xs) => { let s = 0; for (const x of xs) s += (await queda(x.op ?? x.id)).com; return s; };
  ok(ficha.kpi.comision === await suma(Object.values(T)) && ficha.cobros.find((x) => x.num === T.perdida.num)?.comision === 0, `la ficha del organizador suma la de su liquidación (${ficha.kpi.comision})`);
  const fw = await AD.datosDinero(S, W.entera.b); ok(fw.kpi.comision === W.entera.fee - W.entera.serv && fw.kpi.servicio === W.entera.serv && fw.pagos?.[0]?.monto === (await queda(W.entera.id)).neto, `la del que vende con fecha, comisión y cargos por separado, y su semana (${fw.kpi.comision}, ${fw.kpi.servicio}, ${fw.pagos?.[0]?.monto})`);
  const bol = await BA.boletoAdmin(S, T.orgParte.cods[1]); ok(bol?.pago?.comision === (await queda(T.orgParte.op)).com, `la orden de boletos (${bol?.pago?.comision})`);
  const pan = await CB.cobrosPanel(N.id), na = await num(a), fila = pan.cobros.find((x) => x.num === na);
  ok(fila?.comision === 250 && fila?.servicio === 100 && pan.semana.comision === 250 && pan.semana.servicio === 100, `Cobros del panel, con la misma regla (${fila?.comision}, ${fila?.servicio}, semana ${pan.semana.comision})`);
});
