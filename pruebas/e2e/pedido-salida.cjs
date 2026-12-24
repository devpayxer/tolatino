// 24 dic · S-82, COM-24 · Un pedido que no se acepta (vence, lo rechaza el negocio o lo cancela el cliente): su dinero vuelve solo, una vez, y el aviso dice lo que de verdad pasó. Una tarjeta
// guardada que el banco rechazó y nunca pagó no queda elegida. Y sacar a un repartidor justo cuando confirma un pase no traba a nadie.
// Pedidos creados por la app (crearPedido), pasarela simulada. Uso: node pruebas/e2e/pedido-salida.cjs
const { cargarApp } = require('../lib/ts-servidor.cjs'), crypto = require('crypto');
let n = 0; const ok = (x, m, d) => { if (!x) throw new Error(`ASSERT ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); n++; console.log('  ✓', m); };
const RUN = crypto.randomBytes(3).toString('hex'), B = `salida-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const persona = async (nom) => { const tel = await require('../lib/telefono-libre.cjs').telNuevo(q1); return (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Salida', 'hzl') returning id::text`, [tel, nom])).id; };
(async () => {
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [B, `Cocina ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const dueno = await persona('Duena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, dueno]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Items"}') returning id::text`, [B])).id;
    const it = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo en salsa","en":"Chicken in sauce"}', 2000, 6, '{pick,dlv}') returning id::text`, [B, sec])).id;
    const RC = await L('margenes').reglaCargos(db, 'hzl'), k = L('margenes-calculo').cargosDe(RC, 2000, true), tax = Math.round(2000 * (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [it])).t / 100), TOTAL = 2000 + tax + k.servicio + k.pequeno;
    const pide = (cli, pm = 'pm_sim_visa_4242') => L('pedir').crearPedido(cli, { negocio: B, lineas: [{ item: it, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm }, regla: RC.regla, visto: { envio: 0, propina: 0, total: TOTAL } }, 'pruebas');
    const est = (num) => q1(`select o.id::text, o.status, p.status as pago, p.amount_cents as monto, p.refunded_cents as vuelto, p.stripe_payment_intent as pi, (select count(*)::int from refunds r where r.payment_id = p.id) as devs, (select coalesce(sum(r.amount_cents), 0)::int from refunds r where r.payment_id = p.id and r.status = 'done') as salio,
      (select count(*)::int from refund_dues d where d.operation_id = o.id) as deudas, (select count(*)::int from refund_dues d where d.operation_id = o.id and (d.status <> 'done' or d.told_at is null)) as abiertas from operations o join payments p on p.operation_id = o.id where o.number = $1`, [num]);
    const avisos = async (u, num) => (await q(`select tpl from notifications where user_id = $1::uuid and ref_id = $2 order by tpl`, [u, num])).map((x) => x.tpl);
    const textos = async (u, num) => (await q(`select to_jsonb(x)::text as t from notifications x where user_id = $1::uuid and ref_id = $2`, [u, num])).map((x) => x.t).join(' ');
    // La captura que ya pasó en la pasarela sin que la base lo sepa.
    const yaCobrada = async (num) => { const e = await est(num); await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [e.pi]); };
    const vence = async (num) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operations set respond_by = now() - interval '1 minute' where number = $1`, [num]); await c.query('commit'); } finally { c.release(); } await L('pedidos').vencer({ numero: num }); };
    const SALIDAS = {
      vencer: { va: async (u, num) => vence(num), st: 'expired', tpl: 'ord_exp' },
      rechazar: { va: async (u, num) => { const r = await L('pedidos').cambiarPaso(B, num, 'rechazar', dueno, undefined, { motivo: { m: 'cierre', t: null } }); ok(r.ok, 'el negocio rechaza', r); await L('avisos').avisarPedido(num, 'ord_no'); }, st: 'declined', tpl: 'ord_no' },
      cancelar: { va: async (u, num) => { const r = await L('pedidos').cancelarDelCliente(u, num, 'Cambié de idea'); ok(r.ok, 'el cliente cancela', r); }, st: 'cancelled', tpl: null },
    };
    for (const [que, x] of Object.entries(SALIDAS)) for (const cobrada of [false, true]) {
      console.log(`\n${que} · ${cobrada ? 'la pasarela ya había cobrado' : 'retenida'}`);
      const u = await persona('Pide'), r = await pide(u); ok(r.ok, 'entra el pedido', r.msg);
      if (cobrada) await yaCobrada(r.numero);
      await x.va(u, r.numero);
      const e = await est(r.numero), T = await avisos(u, r.numero), t = await textos(u, r.numero);
      ok(e.status === x.st, `queda ${x.st}`, e);
      if (cobrada) ok(e.pago === 'refunded' && e.devs === 1 && e.salio === TOTAL && e.vuelto === TOTAL, 'vuelve todo, en una sola devolución', e);
      else ok(e.pago === 'released' && e.devs === 0, 'la retención se suelta y no hay devolución', e);
      ok(e.deudas === 1 && e.abiertas === 0, 'la deuda queda saldada y dicha', e);
      if (x.tpl) ok(T.filter((z) => z === x.tpl).length === 1, `un aviso ${x.tpl}`, T);
      ok(T.filter((z) => /^pay_/.test(z)).length <= 1, 'y a lo sumo uno del dinero', T);
      if (cobrada) ok(!/Liberamos tu dinero|No se te cobró/.test(t) && /devolvimos|devolución/i.test(t), 'dice que se devolvió, no que «no se cobró»', t);
      const antes = (await avisos(u, r.numero)).length; await L('devolucion-sola').barrerDeudas(); const d = await est(r.numero);
      ok(d.devs === e.devs && (await avisos(u, r.numero)).length === antes, 'el barrido no repite nada', d);
    }

    // Cierre de Comida · Devuelve una parte y después cancela: el aviso, la página y la etiqueta («DEVUELTO $total») dicen el mismo total. Sin parte de antes, el texto de siempre.
    console.log('\nUna parte devuelta y después cancelado');
    for (const parte of [250, 0]) { const u = await persona('Parte'), r = await pide(u); ok(r.ok, 'entra el pedido', r.msg); const a = await L('pedidos').cambiarPaso(B, r.numero, 'aceptar', dueno); ok(a.ok, 'el negocio acepta', a);
      const p = await q1(`select p.id::text, p.status from payments p join operations o on o.id = p.operation_id where o.number = $1`, [r.numero]); ok(p.status === 'captured', 'se cobra al aceptar', p);
      if (parte) { const d = await L('cobros').devolverPago({ paymentId: p.id, centavos: parte, por: 'business', actorId: dueno, motivo: 'Faltó el arroz', idem: `parte-${RUN}` }); ok(d.ok, 'devuelve una parte', d); }
      const x = await L('pedido-cancelar').cancelarAceptadoNegocio({ negocio: B, numero: r.numero, userId: dueno, motivo: 'cierre', texto: '', puedeDrive: true }); ok(x.ok, 'el negocio cancela', x.msg);
      const e = await est(r.numero), usd = L('dinero-comun').usd(TOTAL), frase = `Te devolvimos ${usd}${parte ? ' en total' : ''} a tu tarjeta`; ok(e.pago === 'refunded' && e.vuelto === TOTAL && e.salio === TOTAL && e.devs === (parte ? 2 : 1), 'vuelve justo lo cobrado, ni un centavo más', e);
      const av = (await q1(`select body as t from notifications where user_id = $1::uuid and ref_id = $2 and tpl = 'ord_cx_neg'`, [u, r.numero]))?.t ?? '', pg = await L('cierre-cliente').cierreDelCliente(u, r.numero);
      ok(av.includes(frase), `el aviso: «${frase}»`, av); ok(pg?.dinero.es.includes(frase) && pg.dinero.en.includes(`We refunded ${usd}${parte ? ' in total' : ''} to your card`), 'su página dice lo mismo, en los dos idiomas', pg);
      // Lo que el equipo resolvió a mano no entra en refunded_cents, pero también salió: cuenta en el total.
      if (parte) { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update refunds set status = 'pending', manual_at = now() where payment_id = $1::bigint and amount_cents = $2::int`, [p.id, TOTAL - parte]); await c.query(`update payments set refunded_cents = $2::int, status = 'partially_refunded' where id = $1::bigint`, [p.id, parte]); await c.query('commit'); } finally { c.release(); }
        const m = await L('devuelto-total').conLoYaDevuelto(e.id, [{ e: 'hecha', monto: TOTAL - parte }]); ok(m[0].total === TOTAL, 'con una resuelta a mano, el total también la cuenta', m); } }

    console.log('\nCOM-24 · la tarjeta que el banco rechazó');
    const u = await persona('Tarjeta'), guarda = (pm, l4, def) => q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', $3, '12/30', $4, true)`, [u, pm, l4, def]);
    const def = async () => (await q1(`select max(stripe_pm_id) as pm, count(*)::int as n from payment_methods where user_id = $1 and status = 'active' and is_default`, [u]));
    const mala = `pm_sim_visa_0002_${RUN}00`, buena = `pm_sim_visa_4242_${RUN}00`;
    await guarda(mala, '0002', true); const no = await pide(u, mala); ok(!no.ok && no.tarjeta, 'el banco la rechaza', no);
    ok((await def()).n === 0 && (await q1(`select count(*)::int as n from payment_methods where user_id = $1 and status = 'active'`, [u])).n === 1, 'sigue en la lista, sin quedar elegida');
    await guarda(buena, '4242', false); const si = await pide(u, buena); ok(si.ok && (await def()).pm === buena, 'la que paga queda elegida', si.msg);
    await q(`update payment_methods set is_default = (stripe_pm_id = $2) where user_id = $1`, [u, mala]); await pide(u, mala); ok((await def()).pm === buena, 'si vuelve a fallar, se elige la que sí pagó');
    const pagada = await q1(`select stripe_payment_intent as pi from payments where user_id = $1 order by id desc limit 1`, [u]); ok(!!pagada.pi, 'y su pago sigue ahí');
    const otro = await persona('Otro'); await L('cobros').tarjetaRechazada(otro, buena); ok((await def()).pm === buena, 'nadie toca las tarjetas de otra persona');
    console.log(`\n${n} comprobaciones en verde`);
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
})();
