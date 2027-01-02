// Comida · Pasar a recoger (comida-ayuda-motor.md, E1 a E6; 1517): cuándo se puede, cuánto vuelve según cómo se pagó, el cobro que se cruza con el cambio, y que todos leen el mismo total.
// Archivos REALES contra la base, con el rol de la app y la pasarela simulada. Uso: node pruebas/e2e/pasar-a-recoger.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const FL = ['comida.pasar_a_recoger', 'comida.cierre', 'comida.clientes', 'comida.ticket'], K = await require('../lib/comida-local.cjs')('parec', 'Cocina para recoger', FL), { B, DU, q, q1, persona, crypto } = K;
  const PAS = K.S['apps/web/lib/pagos/pasarela.ts'] = K.L('pagos/pasarela');
  const PR = K.L('pasar-a-recoger'), PED = K.L('pedidos'), COB = K.L('cobros'), OF = K.L('repartidor-ofertas'), CI = K.L('cierre-dia'), VH = K.L('vendido-hoy'), AL = K.L('dinero-alertas'), OT = K.L('otra-tarjeta');
  const espera = async (fn, n = 20) => { for (let i = 0; i < n; i++) { const r = await fn(); if (r) return r; await new Promise((z) => setTimeout(z, 100)); } return null; };
  try {
    await q(`update delivery_settings set pay_cash_delivery = true where business_id = $1`, [B]); await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}`]);
    const P = await K.plato('Pollo', 'Chicken', 2000);
    const vende = async (n, x = {}) => { const u = x.u ?? await persona(n), dir = await K.casa(u), r = await K.pide(u, [{ item: P, ch: {}, q: 1 }], { modo: 'delivery', direccion: dir, ...(x.sinPropina ? {} : { propina: { k: 'otro', texto: '4' } }), ...(x.efectivo ? { pago: { tipo: 'efectivo' }, propina: undefined } : {}) });
      if (!r.ok) throw new Error(`no se pidió: ${JSON.stringify(r)}`);
      if (!x.pendiente) { const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg)); }
      const o = await q1(`select id::text from operations where number = $1`, [r.numero]); return { u, id: o.id, num: r.numero }; };
    const mira = async (o) => ({ ...(await q1(`select o.mode, o.pay_mode as pay, o.status, o.total_cents as total, o.delivery_cents as env, o.tip_cents as pro, o.service_fee_cents + o.small_order_fee_cents as car, o.details ? 'to' as dir, exists (select 1 from delivery_codes d where d.operation_id = o.id) as cod,
      (select count(*)::int from operation_events e where e.operation_id = o.id and e.kind = 'pickup_switch') as ev, s.how, s.pays_cents as paga from operations o left join pickup_switches s on s.operation_id = o.id where o.id = $1::bigint`, [o.id])),
      pg: await q1(`select id::text, status, amount_cents as n, refunded_cents as dev, fee_cents as fee, coalesce(service_cents, 0) as ser, failure_code as fallo from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id]) ?? null,
      dev: (await q(`select r.idem_key as k, r.amount_cents as n, r.status from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint order by r.id`, [o.id])) });
    const panel = (o) => PED.pedidoNegocio(B, o.num), cliente = (o) => K.PEDIR.pedidoDe(o.u, o.num, 'es');
    const cent = (t) => (t == null ? 0 : Math.round(Number(String(t).replace(/[^0-9.]/g, '')) * 100));

    console.log('Apagado');
    const a = await vende('Ana', { pendiente: true }), acepta = async (o) => { const r = await PED.cambiarPaso(B, o.num, 'aceptar', DU); return { ok: r.ok, r }; };
    ok((await PR.recogerDelCliente(a.u, a.num)) === null && !(await PR.pasarARecoger(a.u, a.num, { paga: 1 })).ok && (await mira(a)).mode === 'delivery', 'no se ofrece ni se puede');
    await K.flag('comida.pasar_a_recoger', ['abe']); ok((await PR.recogerDelCliente(a.u, a.num)) === null, 'en otra ciudad tampoco');
    await K.flag('comida.pasar_a_recoger', ['hzl']);

    console.log('Con tarjeta, sin cobrar todavía');
    { const x = await mira(a), v = await PR.recogerDelCliente(a.u, a.num); ok(x.env === 300 && x.pro === 400 && x.pg.status === 'held', 'el pedido de prueba lleva envío, propina y el pago retenido', x);
      ok(v.puede && v.como === 'retenido' && v.antes === x.total && v.vuelve === 700 && v.paga === x.total - 700 && /^\d\d:\d\d$/.test(v.listo), 'se ofrece con lo que vuelve y lo que queda', v);
      const otro = await persona('Otra'); ok((await PR.recogerDelCliente(otro, a.num)) === null && !(await PR.pasarARecoger(otro, a.num, { paga: v.paga })).ok, 'el de otra persona no existe para ella');
      const mal = await PR.pasarARecoger(a.u, a.num, { paga: v.antes }); ok(!mal.ok && mal.cambio?.paga === v.paga && (await mira(a)).mode === 'delivery', 'si lo que vio no es lo que pagaría, no pasa nada y va el total de ahora', mal);
      const R = await Promise.all([1, 2, 3].map(() => PR.pasarARecoger(a.u, a.num, { paga: v.paga }))), y = await mira(a);
      ok(R.filter((r) => r.ok).length === 1 && y.mode === 'pickup' && y.pay === 'app' && y.how === 'retenido' && y.ev === 1, 'tres toques a la vez: pasa una vez', { R, y });
      ok(y.total === x.total && y.env === 300 && y.pro === 400 && y.paga === v.paga, 'el pedido conserva los montos con que se hizo');
      ok(y.pg.n === v.paga && y.pg.status === 'held' && y.pg.ser === x.pg.ser && y.pg.fee === x.pg.fee && !y.dev.length, 'baja lo retenido, con su cargo de servicio y su comisión, y no hay devolución', { x: x.pg, y: y.pg });
      ok(!y.dir && !y.cod, 'la dirección y el código de entrega ya no están', y);
      const N = await panel(a), C = await cliente(a); ok(N.envio === 0 && N.propina === 0 && N.amt === v.paga, 'el panel lee el total de ahora, sin envío ni propina', { e: N.envio, p: N.propina, t: N.amt, paga: v.paga });
      ok(cent(C.total) === v.paga && !C.envio && !C.propina && !C.delivery, 'y quien pidió, también', { t: C.total, e: C.envio, p: C.propina });
      const A = await espera(() => q1(`select title, body from notifications where user_id = $1::uuid and tpl = 'biz_recoge' order by id desc limit 1`, [DU])); ok(!!A && /\$7(\.00)? /.test(A.body) && A.body.includes(a.num), 'el negocio se entera, con lo que vuelve', A);
      const c = await acepta(a), z = await mira(a); ok(c.ok && z.pg.n === v.paga && z.pg.status === 'captured' && !z.dev.length, 'el negocio lo acepta y se cobra lo de ahora', { c, z });
      ok(!(await PR.pasarARecoger(a.u, a.num, { paga: v.paga })).ok && (await PR.recogerDelCliente(a.u, a.num)) === null, 'otra vez no se puede');
      const e1 = await q(`update operations set mode = 'delivery' where id = $1::bigint`, [a.id]).then(() => null, (e) => e.hint), e2 = await q(`delete from pickup_switches where operation_id = $1::bigint`, [a.id]).then(() => null, (e) => e.hint), e3 = await q(`update pickup_switches set tip_cents = 0 where operation_id = $1::bigint`, [a.id]).then(() => null, (e) => e.hint);
      ok(e1 === 'recoger_sin_vuelta' && e2 === 'recoger_fijo' && e3 === 'recoger_fijo', 'la base no lo devuelve a domicilio ni cambia lo anotado', { e1, e2, e3 }); }

    console.log('Con tarjeta, ya cobrado');
    const b = await vende('Beto');
    { const v = await PR.recogerDelCliente(b.u, b.num), r = await PR.pasarARecoger(b.u, b.num, { paga: v.paga }), y = await mira(b);
      ok(v.como === 'cobrado' && r.ok && y.how === 'cobrado' && y.dev.length === 1 && y.dev[0].n === 700 && y.dev[0].status === 'done' && y.dev[0].k === `prc-${b.id}-p${y.pg.id}` && y.pg.dev === 700, 'vuelven el envío y la propina, con su llave, una vez', { v, r, y });
      const C = await cliente(b); ok(cent(C.total) === v.paga && !C.propina && cent(C.pago.queda) === v.paga, 'quien pidió ve lo que queda pagado', { t: C.total, p: C.pago });
      ok(cent(C.pago.devuelto) === 700 && C.pago.otroDevuelto === null, 'y el recibo no resta dos veces lo que volvió', C.pago);
      ok((await PR.barrerRecoger()) === 0 && (await mira(b)).dev.length === 1, 'el barrido no devuelve otra vez'); }

    console.log('El cobro que se cruza con el cambio');
    { const c = await vende('Cora', { pendiente: true }), v = await PR.recogerDelCliente(c.u, c.num), x = await mira(c), pi = (await q1(`select stripe_payment_intent as pi from payments where id = $1::bigint`, [x.pg.id])).pi;
      await q(`update sim_intents set status = 'succeeded', captured_cents = $2 where id = $1`, [pi, v.antes]); const r = await PR.pasarARecoger(c.u, c.num, { paga: v.paga }), m = await mira(c); ok(r.ok && m.how === 'retenido' && m.pg.status === 'held', 'el cambio se hizo con el pago todavía retenido');
      const k = await acepta(c), y = await mira(c); ok(k.ok && y.pg.n === v.antes && y.how === 'cobrado' && y.dev.length === 1 && y.dev[0].n === 700 && y.dev[0].status === 'done' && y.pg.dev === 700, 'el banco había cobrado el total de antes: lo de más vuelve solo', { k, y });
      ok((await q(`select 1 from money_alerts where subject_id like $1`, [`%payments:${y.pg.id}`])).length === 0 && (await PR.loExplicaRecoger(y.pg.id, v.antes)) && !(await PR.loExplicaRecoger(y.pg.id, v.antes + 1)), 'y no se le pide al equipo que lo aclare, salvo otro monto');
      const N = await panel(c), C = await cliente(c); ok(cent(C.total) === v.paga && N.amt === v.antes, 'cada quien ve su cuenta: lo cobrado y lo devuelto en el panel, lo que pagó en el pedido', { N: N.amt, C: C.total }); }
    { const c = await vende('Caro', { pendiente: true }), v = await PR.recogerDelCliente(c.u, c.num); await PR.pasarARecoger(c.u, c.num, { paga: v.paga }); const x = await mira(c);
      await K.mueve(x.pg.id, `update payments set status = 'captured', amount_cents = ${v.antes}, captured_at = now() where id = $1::bigint`); await K.mueve(c.id, `update operations set status = 'confirmed', stage = 'accepted' where id = $1::bigint`); await q(`update sim_intents set status = 'succeeded', captured_cents = $2 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [x.pg.id, v.antes]);
      const n = await PR.barrerRecoger(), y = await mira(c); ok(n === 1 && y.how === 'cobrado' && y.dev.length === 1 && y.dev[0].n === 700 && (await PR.barrerRecoger()) === 0, 'si se cortó a la mitad, lo termina el barrido, una vez', { n, y }); }
    { const c = await vende('Celia', { pendiente: true }), v = await PR.recogerDelCliente(c.u, c.num); await PR.pasarARecoger(c.u, c.num, { paga: v.paga }); const x = await mira(c);
      await K.mueve(x.pg.id, `update payments set status = 'captured', amount_cents = ${v.antes}, captured_at = now() where id = $1::bigint`); await K.mueve(c.id, `update operations set status = 'cancelled', stage = null, cancelled_at = now(), cancel_reason = 'no_recogido' where id = $1::bigint`); await q(`update sim_intents set status = 'succeeded', captured_cents = $2 where id = (select stripe_payment_intent from payments where id = $1::bigint)`, [x.pg.id, v.antes]);
      await PR.barrerRecoger(); const y = await mira(c); ok(y.dev.length === 1 && y.dev[0].n === 700 && y.dev[0].status === 'done', 'y si nadie pasó por él, lo de más vuelve igual', y); }

    console.log('En efectivo');
    const f = await vende('Fito', { efectivo: true });
    { const x = await mira(f), v = await PR.recogerDelCliente(f.u, f.num); ok(x.pay === 'entrega' && v.puede && v.como === 'persona' && v.vuelve === 300 && v.antes === x.total - x.car, 'paga menos en el local', { x, v });
      const r = await PR.pasarARecoger(f.u, f.num, { paga: v.paga }), y = await mira(f), N = await panel(f); ok(r.ok && y.pay === 'local' && y.mode === 'pickup' && !y.pg && N.amt === v.paga, 'se paga al recoger, el total de ahora', { r, y, t: N.amt });
      { await K.flag('comida.ticket', ['hzl']); await K.mueve(f.id, `update operations set status = 'confirmed' where id = $1::bigint`); const t = await K.L('cocina-estaciones').ticketDe(B, DU, f.num); ok(t && t.total === v.paga && t.envio === 0 && t.propina === 0 && t.cargos === 0 && !t.pagado, 'el ticket que va con la bolsa pide el total de ahora', { t, paga: v.paga }); }
      await q(`update delivery_settings set pay_cash_pickup = false where business_id = $1`, [B]); const g = await vende('Gil', { efectivo: true }), w = await PR.recogerDelCliente(g.u, g.num); ok(w.puede === false && /efectivo/.test(w.msg.es), 'si el negocio no cobra efectivo al recoger, se dice', w); await q(`update delivery_settings set pay_cash_pickup = true where business_id = $1`, [B]); }

    console.log('Cuándo no se puede');
    { const no = async (m, re, prepara, x) => { const o = await vende('Nino', x); await prepara(o); const v = await PR.recogerDelCliente(o.u, o.num), t = v && !v.puede ? v.msg : null, antes = await mira(o), r = await PR.pasarARecoger(o.u, o.num, { paga: antes.total - 700 }), y = await mira(o);
        ok(!r.ok && y.mode === 'delivery' && y.how === null && (re === null ? v === null : !!t && re.test(t.es) && !!t.en), m, { v, r }); return o; };
      const REP = await persona('Repa'), drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, kind, status, online) values ($1, 'hzl', $2::uuid, 'Beto', 'fixed', 'active', true) returning id::text`, [B, REP])).id;
      await no('con repartidor asignado', /repartidor/, (o) => K.mueve(o.id, `update operations set driver_id = $2::bigint where id = $1::bigint`, [drv]));
      await no('en camino', /repartidor/, (o) => K.mueve(o.id, `update operations set stage = 'on_the_way' where id = $1::bigint`));
      await no('con DoorDash pedido', /DoorDash/, (o) => K.mueve(o.id, `insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status) select city_id, business_id, id, 1, 'tl-prec-' || id, 'created' from operations where id = $1::bigint`));
      await no('con alcohol', /alcohol/, (o) => K.mueve(o.id, `update operations set alcohol = true where id = $1::bigint`));
      await no('de un negocio que no es de comida', null, () => K.mueve(B, `update businesses set category_id = 'NEG-TIENDA' where id = $1`)); await K.mueve(B, `update businesses set category_id = 'NEG-FOOD' where id = $1`);
      await no('ya entregado', null, (o) => K.mueve(o.id, `update operations set status = 'done', done_at = now() where id = $1::bigint`));
      await no('con una parte ya devuelta', /revisando/, async (o) => { const p = (await mira(o)).pg, r = await COB.devolverPago({ paymentId: p.id, centavos: 50, por: 'business', actorId: DU, motivo: 'prueba', idem: `prueba-${crypto.randomUUID()}` }); if (!r.ok) throw new Error(JSON.stringify(r)); });
      await no('si el banco dijo que no', /revisando/, (o) => K.mueve(o.id, `update payments set failure_code = 'card_declined' where operation_id = $1::bigint`));
      await q(`update delivery_settings set pickup = false where business_id = $1`, [B]); await no('el negocio no entrega en el local', /local/, async () => {}); await q(`update delivery_settings set pickup = true where business_id = $1`, [B]);

      console.log('El repartidor que iba a tomarlo');
      const o = await vende('Olga'), v = await PR.recogerDelCliente(o.u, o.num); await K.mueve(o.id, `update operations set stage = 'ready' where id = $1::bigint`);
      const of = (await q1(`insert into delivery_offers (operation_id, business_id, city_id, driver_id, expires_at, created_by) values ($1::bigint, $2, 'hzl', null, now() + interval '5 minutes', $3) returning id::text`, [o.id, B, DU])).id;
      const R = await Promise.all([PR.pasarARecoger(o.u, o.num, { paga: v.paga }), OF.aceptarOferta(REP, of)]), y = await mira(o), dr = (await q1(`select driver_id from operations where id = $1::bigint`, [o.id])).driver_id;
      ok(R.filter((r) => r.ok).length === 1 && (R[0].ok ? y.mode === 'pickup' && !dr : y.mode === 'delivery' && !!dr), 'los dos a la vez: gana uno', R);
      const p = await vende('Paco'), w = await PR.recogerDelCliente(p.u, p.num); await K.mueve(p.id, `update operations set stage = 'ready' where id = $1::bigint`); await PR.pasarARecoger(p.u, p.num, { paga: w.paga });
      await K.mueve(p.id, `insert into delivery_offers (operation_id, business_id, city_id, driver_id, expires_at, created_by) values ($1::bigint, $2, 'hzl', null, now() + interval '5 minutes', $3)`, [B, DU]); const of2 = (await q1(`select id::text from delivery_offers where operation_id = $1::bigint order by delivery_offers.id desc limit 1`, [p.id])).id;
      await K.mueve(o.id, `update operations set status = 'done', done_at = now() - interval '3 days' where id = $1::bigint`);
      await K.mueve(o.id, `update operations set status = 'cancelled', cancelled_at = now() - interval '9 days' where driver_id = $2::bigint and id <> $1::bigint`, [drv]);
      const t = await OF.aceptarOferta(REP, of2), s = await q1(`select status from delivery_offers where id = $1::bigint`, [of2]); ok(!t.ok && /recoge/.test(t.msg.es) && s.status === 'cancelled', 'una oferta que quedó abierta ya no se puede tomar, y se cierra', { t, s }); }

    console.log('El cierre del día');
    { await K.flag('comida.cierre', ['hzl']); await K.mueve(a.id, `update operations set status = 'cancelled', cancelled_at = now() - interval '9 days' where business_id = (select business_id from operations where id = $1::bigint) and id <> all($2::bigint[])`, [[a.id, b.id, f.id]]);
      for (const o of [a, b, f]) await K.mueve(o.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`);
      const X = await Promise.all([a, b, f].map(mira)), r = await CI.cierreDe(B, null), c = r.cierre, neto = X.map((x) => x.total - x.car), vh = await VH.vendidoHoy(B);
      ok(c.pedidos === 3 && c.envios === 300 && c.propinas === 400 && c.vendido === neto.reduce((s, n) => s + n, 0) - 700 - 300, 'lo que nunca se cobró no entra en lo vendido; lo cobrado y devuelto, sí', { c, neto });
      ok(c.efectivo.local === X[2].paga && c.tarjeta.devuelto > 0, 'el efectivo del local es lo que se pagó, y lo devuelto sale en su renglón', c);
      ok(vh.n === 3 && vh.cents === neto.reduce((s, n) => s + n, 0) - 700 - 300 - 700 + Math.round(X[1].car * 700 / X[1].total), '«Vendido hoy» ya va sin lo devuelto (con la parte del cargo de servicio que vuelve en proporción)', { vh, neto }); }
  } catch (e) { fallas++; console.log('  ✗ excepción:', e?.stack ?? e); }
  finally { await K.fin(fallas); }
  console.log(`\n${fallas ? '✗' : '✓'} pasar-a-recoger: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
