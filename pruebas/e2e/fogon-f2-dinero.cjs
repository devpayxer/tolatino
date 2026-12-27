// F-2 (LG) · Pagarle al negocio lo de sus ventas con fecha (1402 + lib/fogon-liquidacion.ts), contra la base y el simulador de pagos. Corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (pruebas/fogon/comun.cjs).
// Uso: node pruebas/e2e/fogon-f2-dinero.cjs
const X = require('../fogon/comun.cjs')();
const { ok, db, q1, PAS, L } = X;
X.correr(async () => {
  const F = L('fogon'), PED = L('pedidos'), LQ = L('fogon-liquidacion'), una = (p, q = 1) => [{ p, q }], pas = PAS.pasarela;
  const G = []; for (let i = 0; i < 15; i++) G.push(await X.persona(`D${i}`)); let gi = 0;
  const { id: B, du: DU } = await X.negocio();
  const V = await X.venta(B, { Pan: { hay: 60, cents: 2000 } }, { lleva: true });
  const { id: B9, du: DU9 } = await X.negocio(), V9 = await X.venta(B9, { Pan: { hay: 9, cents: 2000 } }, { lleva: true });
  // Un pedido entregado cuyo día fue hace n días. n = 0: hoy.
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const dia = async (id, n) => { await quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date - $2::int, prep_from = now() - interval '3 hours', cancel_until = now() - interval '4 hours' where operation_id = $1::bigint`, [id, n]); await quieta(`update operations set scheduled_at = now() - interval '10 minutes', done_at = done_at - make_interval(days => $2::int) where id = $1::bigint`, [id, n]); };
  const pedido = async (n, o = {}) => { const u = G[gi++], a = await F.apartarFogon(u, { venta: o.V?.v ?? V.v, hora: (o.V ?? V).h[2], lineas: una((o.V ?? V).p.Pan) }); const b = await X.pagar(F, u, a.apartado, o.pagar); if (!b.ok) throw new Error(JSON.stringify([a, b]));
    let x = await X.op(b.numero); x.u = u; if (o.sinEntregar) { await dia(x.id, n); return x; } await dia(x.id, 0);
    const cod = (await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [x.id])).cliente, z = await PED.cambiarPaso(o.biz ?? B, x.number, 'entregado', o.du ?? DU, undefined, { recoge: { codigo: cod } }); if (!z.ok) throw new Error(JSON.stringify(z));
    if (n) await dia(x.id, n); return { ...(await X.op(b.numero)), u }; };
  const liqs = async (b = B) => (await db.query(`select l.*, l.id::text as id, (select array_agg(p.operation_id::text order by p.operation_id) from fogon_liquidacion_pedidos p where p.liquidacion_id = l.id) as ops from fogon_liquidaciones l where l.business_id = $1 order by l.id`, [b])).rows;
  const razon = async (id) => (await q1(`select coalesce(razon, 'ya') as r from fogon_por_pagar(null) where operation_id = $1::bigint`, [id]))?.r;
  const barrer = () => LQ.barrerLiquidacionesFogon(), avisos = async (t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [DU, t])).n;
  const mandadas = async (b = B) => (await q1(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as c, coalesce(sum(reversed_cents), 0)::int as r from sim_transfers where destination = $1`, [`acct_sim_${b}`]));

  console.log('23 · Qué se paga y qué espera');
  const a = await pedido(1), h = await pedido(0), s = await pedido(1, { sinEntregar: true });
  ok(await razon(a.id) === 'ya' && await razon(h.id) === 'manana' && await razon(s.id) === 'sin_entregar', `lo de ayer entregado, ya; lo de hoy, mañana; sin entregar, espera (${await razon(a.id)}, ${await razon(h.id)}, ${await razon(s.id)})`);
  const x1 = await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) select 'Y-' || $1::text, o.id, o.business_id, o.city_id, o.user_id, 'falta' from operations o where o.id = $1::bigint returning id::text`, [a.id]).catch((e) => ({ e: String(e) }));
  ok(x1.id && await razon(a.id) === 'reclamo', `con una ayuda abierta espera (${x1.e ?? await razon(a.id)})`);
  await db.query(`update help_requests set status = 'answered', reply = 'Te lo apunté', reply_at = now() where id = $1::bigint`, [x1.id]); const ct = await razon(a.id); await db.query(`update help_requests set reply_at = now() - interval '25 hours' where id = $1::bigint`, [x1.id]); ok(ct === 'reclamo' && await razon(a.id) !== 'reclamo', `contestada, espera un día y no para siempre (${ct}, ${await razon(a.id)})`);
  await db.query(`update help_requests set status = 'resolved', resolution = 'nada', resolved_at = now() where id = $1::bigint`, [x1.id]);
  { const dm = (await q1(`insert into refunds (payment_id, amount_cents, reason, idem_key, initiated_by, status) select id, 500, '{"es":"p","en":"p"}', 'fogm-' || id, 'business', 'pending' from payments where operation_id = $1::bigint returning id::text`, [a.id])).id, r0 = await razon(a.id);
    await quieta(`update refunds set manual_at = now(), manual_note = 'por fuera' where id = $1::bigint`, [dm]); ok(r0 === 'devolucion' && await razon(a.id) === 'ya', `una devolución en camino espera; la que el equipo resolvió a mano, no (${r0}, ${await razon(a.id)})`); await quieta(`delete from refunds where id = $1::bigint`, [dm]); }
  await db.query(`update stripe_accounts set payouts_enabled = false where business_id = $1`, [B]); ok(await razon(a.id) === 'cuenta', 'sin cuenta que reciba, espera'); await db.query(`update stripe_accounts set payouts_enabled = true where business_id = $1`, [B]);
  await db.query(`update businesses set status = 'suspended' where id = $1`, [B]); ok(await razon(a.id) === 'seguridad', 'suspendido, espera'); await db.query(`update businesses set status = 'active' where id = $1`, [B]);
  const e1 = await db.query(`insert into fogon_liquidaciones (business_id, city_id, dia, pedidos, cobrado_cents, devuelto_cents, perdido_cents, comision_cents, impuesto_cents, cargos_cents, net_cents, destino) values ($1, 'hzl', current_date, 1, 1, 0, 0, 0, 0, 0, 1, 'x') returning id`, [B]);
  const mal = await db.query(`insert into fogon_liquidacion_pedidos (operation_id, liquidacion_id, business_id, city_id, neto_cents) values ($1::bigint, $2::bigint, $3, 'hzl', 1)`, [s.id, e1.rows[0].id, B]).then(() => '', (e) => e.hint); ok(mal === 'fogon_sin_entregar', 'la base no deja pagar uno sin entregar');
  await quieta(`delete from fogon_liquidaciones where id = $1::bigint`, [e1.rows[0].id]);

  console.log('Se paga una vez, con las cuentas al centavo');
  await Promise.all([barrer(), barrer(), barrer()]); let Q = await liqs(), l = Q[0], m = await mandadas();
  ok(Q.length === 1 && l.status === 'paid' && l.ops.join() === a.id && m.n === 1 && m.c === l.net_cents, `tres barridos a la vez: una transferencia (${Q.length}/${m.n})`);
  ok(l.net_cents === l.cobrado_cents - l.comision_cents - l.impuesto_cents - l.cargos_cents && l.cobrado_cents === a.cobrado && l.comision_cents === 100 && l.impuesto_cents === a.tax_cents && l.cargos_cents === a.serv && l.net_cents === 1900, `$20: 5 % es $1, le llegan $19 (${l.net_cents}; impuesto ${l.impuesto_cents}, cargos ${l.cargos_cents})`);
  await barrer(); ok((await mandadas()).n === 1 && await avisos('fog_pago') === 1, 'otro barrido no paga ni avisa otra vez');
  // Uno a domicilio, con envío y propina.
  const PTO = 'POINT(-75.9746 40.9584)'; await db.query(`update businesses set geo = st_geogfromtext($2), address = '1 W Broad St, Hazleton, PA 18201' where id = $1`, [B, PTO]);
  await db.query(`update delivery_settings set delivery = true, fee_cents = 400, free_over_cents = 20000, min_order_cents = 500, zone_mi = 3 where business_id = $1`, [B]);
  await db.query(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) select $1, id, 'Luis', phone, 'auto', 'active', true, now(), now() from users where id = $2::uuid`, [B, await X.persona('Luis')]);
  const ud = G[gi++], casa = (await q1(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1::uuid, 'casa', '10 N Wyoming St', '3B', '18201', 'hzl', true, st_geogfromtext($2), 'numero') returning id::text`, [ud, PTO])).id;
  const ad = await F.apartarFogon(ud, { venta: V.v, hora: V.h[2], modo: 'delivery', lineas: una(V.p.Pan) }), bd = ad.ok ? await X.pagar(F, ud, ad.apartado, { direccion: casa, propina: { k: 'otro', texto: '3.00' } }) : ad;
  ok(bd.ok, `a domicilio también se paga (${bd.ok ? bd.numero : JSON.stringify(bd)})`); const pr = await X.op(bd.numero); { const TC = L('pedido-tarde-comun'), fr = TC.franjaRep((await q1(`select ${TC.FRANJA_REP_SQL} as x from operations o where o.id = $1::bigint`, [pr.id])).x); ok(fr?.pedido === true, 'a quien lo lleva se le dice pedido, no encargo'); } await quieta(`update operations set status = 'done', stage = 'delivered', done_at = now() where id = $1::bigint`, [pr.id]); await dia(pr.id, 1);

  console.log('Se corta a mitad, y la pasarela dice que no');
  const T = pas.transferir.bind(pas); let llaves = [];
  pas.transferir = async (x) => { llaves.push(x.idem); await T(x); throw new Error('se cortó'); };
  await barrer(); l = (await liqs())[1]; ok(l.status === 'paying' && l.last_error === 'error' && (await mandadas()).n === 2, 'salió pero nadie contestó: sigue en camino');
  ok(l.cobrado_cents === pr.cobrado && l.net_cents === 1900 + 700 && pr.tip_cents === 300 && pr.delivery_cents === 400, `el envío y la propina van enteros al negocio (${l.net_cents}, propina ${pr.tip_cents})`);
  pas.transferir = async (x) => { llaves.push(x.idem); return T(x); };
  await db.query(`update fogon_liquidaciones set next_at = now() where id = $1::bigint`, [l.id]); await barrer(); l = (await liqs())[1];
  ok(l.status === 'paid' && llaves.length === 2 && llaves[0] === llaves[1] && (await mandadas()).n === 2, 'con la misma llave: una sola transferencia');
  // Salió sin respuesta y después falta la llave de la pasarela: sigue con la misma, o saldría dos veces.
  { const k = await pedido(1, { V: V9, biz: B9, du: DU9 }); let ks = []; pas.transferir = async (x) => { ks.push(x.idem); await T(x); throw new Error('se cortó'); }; await barrer(); pas.transferir = async (x) => { ks.push(x.idem); return { ok: false, codigo: 'apagado' }; };
    const ya = () => db.query(`update fogon_liquidaciones set next_at = now() where business_id = $1 and status = 'paying'`, [B9]); await ya(); await barrer(); pas.transferir = async (x) => { ks.push(x.idem); return T(x); }; await ya(); await barrer(); const q = (await liqs(B9))[0];
    ok(q.status === 'paid' && q.ops.join() === k.id && ks.length === 3 && new Set(ks).size === 1 && (await mandadas(B9)).n === 1, `sin la llave de la pasarela no cambia la suya: una transferencia (${JSON.stringify([q.status, ks])})`);
    // Pagado y después devuelto por fuera de la tarjeta: el cobro sigue entero en la pasarela, y al negocio se le descuenta igual.
    await quieta(`insert into refunds (payment_id, amount_cents, reason, idem_key, initiated_by, status, manual_at, manual_note) select id, amount_cents, '{"es":"p","en":"p"}', 'fogm9-' || id, 'business', 'pending', now(), 'por fuera' from payments where operation_id = $1::bigint`, [k.id]);
    const R9 = pas.revertirTransferencia.bind(pas); pas.revertirTransferencia = async () => ({ ok: false, codigo: 'red', http: 0 }); await barrer();
    const v9 = () => q1(`select r.*, r.id::text as id, (select count(*)::int from money_alerts a where a.kind = 'transfer_reversal_stuck' and a.subject_id = 'fogon_reversas:' || r.id) as al from fogon_reversas r where r.operation_id = $1::bigint`, [k.id]); let v = await v9(); const a1 = v?.al;
    for (let i = 0; i < 4 && v; i++) { await quieta(`update fogon_reversas set last_sent_at = now() - interval '2 minutes' where id = $1::bigint`, [v.id]); await barrer(); } v = await v9(); const a2 = v?.al; pas.revertirTransferencia = R9;
    if (v) await quieta(`update fogon_reversas set last_sent_at = now() - interval '2 minutes' where id = $1::bigint`, [v.id]); await barrer(); v = await v9();
    ok(v?.status === 'done' && v.amount_cents === 1900 && a1 === 0 && a2 === 1, `devuelto a mano después de pagado: se le descuenta, y si no sale lo mira el equipo (${JSON.stringify([v?.status, v?.amount_cents, a1, a2])})`); }
  const c = await pedido(1); pas.transferir = async (x) => { llaves.push(x.idem); return { ok: false, codigo: 'balance_insufficient' }; };
  await barrer(); l = (await liqs())[2]; ok(l.status === 'paying' && l.key_n === 1 && l.next_at > new Date(Date.now() + 3e6), 'si dice que no, la llave avanza y espera una hora');
  pas.transferir = T; await db.query(`update fogon_liquidaciones set next_at = now() where id = $1::bigint`, [l.id]); await barrer(); l = (await liqs())[2]; ok(l.status === 'paid' && l.ops.join() === c.id, 'y después sale');

  console.log('Pasó el tiempo de la llave: se pregunta antes de mandar');
  const d = await pedido(1); pas.transferir = async (x) => { await T(x); throw new Error('se cortó'); }; await barrer(); pas.transferir = async (x) => { llaves.push('OTRA'); return T(x); };
  const vieja = (id) => db.query(`update fogon_liquidaciones set key_from = now() - interval '30 hours', sent_at = now() - interval '30 hours', next_at = now() where id = $1::bigint`, [id]);
  l = (await liqs())[3]; await vieja(l.id); await barrer(); l = (await liqs())[3]; ok(l.status === 'paid' && !llaves.includes('OTRA') && l.ops.join() === d.id, 'había salido: se cierra sin volver a mandar');
  const e = await pedido(1); pas.transferir = async () => ({ ok: false, codigo: 'red' }); await barrer(); l = (await liqs())[4]; await vieja(l.id);
  process.env.TOLATINO_SIM_CONSULTA = 'caida'; pas.transferir = async (x) => { llaves.push('OTRA'); return T(x); }; await barrer(); ok(!llaves.includes('OTRA') && (await q1(`select count(*)::int as n from money_alerts where kind = 'transfer_stuck' and subject_id = $1`, [`fogon_liquidaciones:${l.id}`])).n === 1, 'si no contesta, no se manda y lo mira el equipo');
  delete process.env.TOLATINO_SIM_CONSULTA; await quieta(`update gateway_checks set at = at - interval '20 minutes' where subject_kind = 'fogon_liquidaciones' and subject_id = $1::bigint`, [l.id]); await db.query(`update fogon_liquidaciones set next_at = now() where id = $1::bigint`, [l.id]); await barrer(); l = (await liqs())[4]; ok(l.status === 'paid' && l.ops.join() === e.id, 'si nunca llegó, sale');
  ok((await q1(`select (select n.action from money_alert_notes n where n.alert_id = a.id order by n.id desc limit 1) as x from money_alerts a where a.kind = 'transfer_stuck' and a.subject_id = $1`, [`fogon_liquidaciones:${l.id}`])).x === 'resuelta_sola', 'y su alerta se cierra sola');
  pas.transferir = T;

  console.log('Lo que se devuelve o se pierde después de pagado');
  const devolver = (op, cents) => q1(`with p as (select id from payments where operation_id = $1::bigint), r as (insert into refunds (payment_id, amount_cents, reason, idem_key, initiated_by, status, stripe_refund_id, done_at) select id, $2, '{"es":"p","en":"p"}', 'fogt-' || $3, 'business', 'done', 're_sim_fogt_' || $3, now() from p returning payment_id) update payments x set refunded_cents = refunded_cents + $2, status = case when refunded_cents + $2 >= amount_cents then 'refunded' else 'partially_refunded' end from r where x.id = r.payment_id returning x.id`, [op, cents, `${op}-${Math.random().toString(36).slice(2)}`]);
  await devolver(a.id, a.cobrado); await barrer(); await barrer(); m = await mandadas();
  let v = (await db.query(`select * from fogon_reversas where operation_id = $1::bigint`, [a.id])).rows; ok(v.length === 1 && v[0].status === 'done' && v[0].amount_cents === 1900 && m.r === 1900, `devuelto entero: se le revierte lo que recibió, una vez (${JSON.stringify(v.map((x) => [x.status, x.amount_cents]))})`);
  await devolver(c.id, Math.round(c.cobrado / 2)); await barrer(); v = (await db.query(`select * from fogon_reversas where operation_id = $1::bigint`, [c.id])).rows; ok(v.length === 1 && Math.abs(v[0].amount_cents - 950) <= 1, `devuelta la mitad: se revierte la mitad (${v[0]?.amount_cents})`);
  await quieta(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_sim_f' || p.id, p.id, p.operation_id, p.business_id, 'hzl', p.amount_cents, 'general', 'lost', true from payments p where p.operation_id = $1::bigint`, [e.id]); await barrer();
  v = (await db.query(`select * from fogon_reversas where operation_id = $1::bigint`, [e.id])).rows; ok(v.length === 1 && v[0].status === 'done' && v[0].amount_cents === 1900, `perdido en el banco: también se le revierte (${v[0]?.amount_cents})`);
  // Quién le paga el impuesto al estado es un dato: si pasa a ser el negocio, le llega con su dinero en lo que se venda desde ese día; lo de antes no cambia.
  const dd = () => q1(`select * from fogon_dinero($1::bigint)`, [pr.id]), d0 = await dd(), cli = await db.connect();
  try { await cli.query('begin'); await cli.query(`insert into tax_remitters (state, quien, effective_from, reason) values ('PA', 'negocio', now() + interval '1 hour', 'prueba')`); const d1 = (await cli.query(`select * from fogon_dinero($1::bigint)`, [pr.id])).rows[0];
    await cli.query(`insert into tax_remitters (state, quien, effective_from, reason) values ('PA', 'negocio', (select created_at from payments where operation_id = $1::bigint), 'prueba')`, [pr.id]); const d2 = (await cli.query(`select * from fogon_dinero($1::bigint)`, [pr.id])).rows[0];
    ok(d0.impuesto === pr.tax_cents && d0.impuesto > 0 && d1.neto === d0.neto && d2.impuesto === 0 && d2.neto === d0.neto + pr.tax_cents, `el impuesto lo guarda quien diga la regla del estado ese día (${d0.neto} → ${d2.neto})`);
  } finally { await cli.query('rollback'); cli.release(); }
  // La reversión salió y nadie contestó: pasada su llave se pregunta, no se repite.
  const R0 = pas.revertirTransferencia.bind(pas); let rv = 0; pas.revertirTransferencia = async (...x) => { rv++; await R0(...x); throw new Error('se cortó'); };
  await devolver(c.id, c.cobrado - Math.round(c.cobrado / 2)); await barrer(); const r2 = () => q1(`select * from fogon_reversas where operation_id = $1::bigint order by id desc limit 1`, [c.id]); let z = await r2(); const antes = (await mandadas()).r;
  await quieta(`update fogon_reversas set sent_at = now() - interval '30 hours', last_sent_at = now() - interval '30 hours' where id = $1::bigint`, [z.id]); await barrer(); z = await r2(); pas.revertirTransferencia = R0;
  ok(z.status === 'done' && z.gateway_ref === `fogon_reversas:${z.id}` && rv === 1 && (await mandadas()).r === antes, 'una reversión sin respuesta se pregunta y se cierra sin repetirla');
  await devolver(pr.id, pr.cobrado - 700); const en = await q1(`select * from fogon_dinero($1::bigint)`, [pr.id]); ok(en.neto === 700 && en.comision + en.impuesto + en.cargos === 0, `«nadie lo recibió»: el envío y la propina quedan enteros al negocio (${en.neto})`);
  const RV = pas.revertirTransferencia.bind(pas); pas.revertirTransferencia = async () => ({ ok: false, codigo: 'balance_insufficient', http: 400 });
  await devolver(d.id, d.cobrado); await barrer(); pas.revertirTransferencia = RV; v = (await db.query(`select * from fogon_reversas where operation_id = $1::bigint`, [d.id])).rows; ok(v[0].status === 'resta' && v[0].restado_cents === 0, 'sin saldo: queda para restar');
  const f1 = await pedido(1); await barrer(); l = (await liqs())[5]; ok(l.resta_cents === 1900 && l.net_cents === 0 && l.status === 'paid' && !l.transfer_id && l.ops.join() === f1.id, `y sale de su siguiente pago (${l.resta_cents}/${l.net_cents})`);
  await barrer(); ok((await liqs()).length === 6 && (await q1(`select sum(restado_cents)::int as n from fogon_reversas where business_id = $1`, [B])).n === 1900, 'una sola vez');

  console.log('Sin cerrar, y lo que ve el negocio');
  // Las horas del aviso: se prueba con cualquiera, así que se mira solo si ya pasaron las 9.
  if ((await q1(`select extract(hour from now() at time zone 'America/New_York')::int as h`)).h >= 9) {
    ok(await avisos('biz_ape_sin_marcar') === 1, 'al día siguiente se le dice al negocio, una vez'); await dia(s.id, 3); await barrer(); await barrer();
    ok((await q1(`select count(*)::int as n from money_alerts where kind = 'encargo_stuck' and subject_id = $1`, [`encargo:${s.id}`])).n === 1 && await avisos('biz_ape_sin_marcar') === 1, 'a los 3 días lo mira el equipo');
  }
  const C = await LQ.fogonCobros(B); ok(C.pagos.length === 6 && C.espera.some((x) => x.razon === 'manana' && x.neto === 1900) && C.espera.some((x) => x.razon === 'sin_entregar'), `Cobros: lo pagado y lo que espera (${JSON.stringify(C.espera.map((x) => [x.razon, x.neto]))})`);
  const O = await X.negocio(); const C2 = await LQ.fogonCobros(O.id); ok(!C2.pagos.length && !C2.espera.length, 'otro negocio no ve nada de este');
  // 27 dic · En un Fogón nadie marca «Listo»: el reloj del pedido que va tarde le devolvía todo a quien no pasó a recoger.
  { const T = L('pedido-tarde'), CX = L('pedido-cancelar'), AY = L('ayuda'), n = await pedido(1, { sinEntregar: true }), z = await pedido(1, { sinEntregar: true });
    for (const x of [n, z]) await quieta(`update operations set scheduled_at = now() - interval '2 days' where id = $1::bigint`, [x.id]);
    await T.barrerPedidosTarde(); await db.query(`update operation_delays set warned_at = now() - interval '1 day' where operation_id = any($1::bigint[])`, [[n.id, z.id]]); await T.barrerPedidosTarde();
    const c = await CX.cancelarTardeCliente(n.u, n.number), y = await q1(`select o.status, (select sum(refunded_cents)::int from payments where operation_id = o.id) as dev from operations o where o.id = $1::bigint`, [n.id]);
    ok(!c.ok && y.status === 'confirmed' && y.dev === 0, `quien no pasó a recoger no recupera por el reloj (${JSON.stringify([c.ok, y])})`);
    const a = await AY.pedirAyuda(n.u, n.number, { reason: 'nolisto', text: 'Fui a la hora y no había nadie.', want: 'refund' }); ok(a.ok, `si no estaba, lo dice en la ayuda (${JSON.stringify(a)})`);
    const li = await PED.cambiarPaso(B, z.number, 'listo', DU); await db.query(`insert into operation_delays (operation_id, business_id, city_id, hold_until) values ($1::bigint, $2, 'hzl', now() - interval '1 hour') on conflict (operation_id) do update set hold_until = excluded.hold_until`, [z.id, B]); await db.query(`insert into notif_once (key, at) values ($1, now() - interval '3 hours') on conflict (key) do update set at = excluded.at`, [`ord_sin_recoger:${z.id}`]);
    const ce = await T.cerrarNoRecogido({ negocio: B, userId: DU }, z.number); ok(li.ok && ce.ok && ['manana', 'ya', 'cuenta'].includes(await razon(z.id)), `cerrado como no recogido, se le paga (${JSON.stringify([li, ce, await razon(z.id)])})`); }
  const V2 = await X.venta(O.id, { Pan: { hay: 9, cents: 90000 } }), g = []; for (let i = 0; i < 3; i++) g.push(await pedido(1, { V: V2, biz: O.id, du: O.du })); ok(await razon(g[0].id) === 'nuevo', `su primera vez y mucho dinero: espera una semana (${await razon(g[0].id)})`);
  for (const x of g) await dia(x.id, 8); await barrer(); ok((await liqs(O.id)).length === 1 && (await mandadas(O.id)).n === 1, 'y a la semana sale solo');
});
