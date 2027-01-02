// Comida · La ayuda plato por plato (comida-ayuda-motor.md, A1 a A4 y F2; 1513): cada plato por su línea, con qué pasó, cuántos, su foto y lo que se pagó por eso.
// Archivos REALES contra la base, con el rol de la app. Uso: node pruebas/e2e/ayuda-por-plato.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
(async () => {
  const FL = ['comida.ayuda_por_plato'], K = await require('../lib/comida-local.cjs')('ayplato', 'Cocina por plato', FL), { B, DU, q, q1, persona, pide, crypto } = K;
  const AY = K.L('ayuda'), AP = K.L('ayuda-platos'), CU = K.L('ayuda-platos-cuenta'), DC = K.L('dinero-comun'), PED = K.L('pedidos'), COB = K.L('cobros'), DBL = K.L('db'), AD = K.L('acceso-db');
  try {
    console.log('La cuenta');
    { let mal = 0, n = 0, sem = 7; const R = (k) => { sem = (sem * 1103515245 + 12345) % 2147483648; return sem % k; };
      for (let i = 0; i < 20000; i++) {
        const L = Array.from({ length: 1 + R(7) }, (_, k) => ({ id: String(k), total: R(20) ? R(6000) : 0, qty: 1 + R(5), pct: [0, 6, 8.875, 7][R(4)], alcohol: !R(5) })), G = (a) => L.filter((l) => l.alcohol === a), imp = (a) => DC.impuestoDeGrupo(G(a).map((l) => ({ c: l.total, pct: l.pct })));
        const base = G(false).reduce((a, l) => a + l.total, 0), desc = R(2) ? R(base + 1) : 0, tax = DC.impuestoConDescuento(imp(false), base, desc) + imp(true), sub = L.reduce((a, l) => a + l.total, 0), m = CU.pagadoPorLinea(L, { sub, tax, desc }); n++;
        if (!m) { mal++; continue; }
        let s = 0; for (const l of L) { const p = m.get(l.id); let u = 0; for (let k = 0; k < l.qty; k++) u += CU.pagadoPorUnidades(p, l.qty, 1, k); if (p < 0 || u !== p) mal++; s += p; } if (s !== sub - desc + tax) mal++; }
      ok(mal === 0, `en ${n} pedidos con cupón, alcohol y tasas distintas, los platos suman exacto lo pagado, también de uno en uno`, mal); }
    ok(CU.pagadoPorLinea([{ id: '1', total: 1000, qty: 1, pct: 6, alcohol: false }], { sub: 1200, tax: 72, desc: 0 }) === null, 'si los números guardados no cuadran, no dice un monto');

    await q(`delete from stripe_accounts where business_id = $1`, [B]);
    await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true) on conflict do nothing`, [B, `acct_sim_${B}`]);
    const ana = await persona('Ana'), otra = await persona('Otra'), arroz = await K.plato('Arroz', 'Rice', 1099), sopa = await K.plato('Sopa', 'Soup', 750);
    const vende = async (L = [{ item: arroz, ch: {}, q: 3 }, { item: sopa, ch: {}, q: 1 }]) => {
      const r = await pide(ana, L); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(JSON.stringify(a.msg));
      const x = await q1(`select id::text, subtotal_cents as sub, tax_cents as tax, discount_cents as d from operations where number = $1`, [r.numero]); await COB.cobrarOperacion(x.id);
      await K.mueve(x.id, `update operations set status = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`);
      return { ...x, num: r.numero, L: await q(`select id::text, qty from operation_lines where operation_id = $1::bigint order by operation_lines.id`, [x.id]) }; };
    const foto = async (u = ana) => { const id = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) values ($1::uuid, 'user', $2::text, '/api/medios/privada/' || $1::text, $2::uuid, 'visible', true)`, [id, u]); return id; };
    const hay = (o) => q1(`select h.id::text, h.reason, h.items, h.wants, h.status from help_requests h where h.operation_id = $1::bigint`, [o.id]), manda = (o, platos, x = {}, u = ana) => AY.pedirAyuda(u, o.num, { reason: '', platos, ...x });

    console.log('Apagada');
    await K.flag(FL[0], []); const p1 = await vende();
    { const r = await manda(p1, [{ linea: p1.L[0].id, q: 1, que: 'no_llego' }]); ok(!r.ok && !(await hay(p1)) && (await AP.platosParaAyuda(ana, p1.num)) === null, 'no se abre ninguna ni se enseñan los montos', r); }
    { const p = await vende(), r = await AY.pedirAyuda(ana, p.num, { reason: 'frio', items: [{ n: 'Arroz', q: 1 }], wants: 'avisar' }), h = await hay(p); ok(r.ok && h.reason === 'frio' && (await AP.platosDelCliente(ana, p.num)).length === 0, 'la de siempre sigue igual', { r, h }); }

    console.log('Encendida');
    await K.flag(FL[0], ['hzl']);
    { const v = await AP.platosParaAyuda(ana, p1.num), s = v.platos.reduce((a, x) => a + x.montos.at(-1), 0); ok(v.platos.length === 2 && v.platos[0].montos.length === 3 && s === p1.sub - p1.d + p1.tax, 'enseña cuánto se pagó por uno, por dos y por tres, y todos suman lo pagado por platos', { v, s }); }
    ok((await AP.platosParaAyuda(otra, p1.num)) === null, 'a otra persona, nada');
    const mal = async (m, platos, x, u) => { const r = await manda(p1, platos, x, u); ok(!r.ok && !(await hay(p1)), m, r); };
    const [l1, l2] = p1.L.map((x) => x.id), ajeno = await vende();
    await mal('no se piden más de los que llevó', [{ linea: l1, q: 4, que: 'no_llego' }]); await mal('ni un plato de otro pedido', [{ linea: ajeno.L[0].id, q: 1, que: 'no_llego' }]); await mal('ni el mismo dos veces', [{ linea: l1, q: 1, que: 'no_llego' }, { linea: l1, q: 1, que: 'frio' }]);
    await mal('«frío» pide foto', [{ linea: l1, q: 1, que: 'frio' }]); await mal('«le falta algo» pide decir qué', [{ linea: l1, q: 1, que: 'falta_algo' }]); await mal('la foto de otra persona no vale', [{ linea: l1, q: 1, que: 'frio', foto: await foto(otra) }]);
    await mal('ni un «qué pasó» inventado', [{ linea: l1, q: 1, que: 'gratis' }]); await mal('ni de otra persona', [{ linea: l1, q: 1, que: 'no_llego' }], {}, otra); await mal('ni una cantidad rara', [{ linea: l1, q: 1.5, que: 'no_llego' }]);
    const f = await foto(), R = await Promise.all([manda(p1, [{ linea: l1, q: 2, que: 'frio', foto: f, monto: 999999 }, { linea: l2, q: 1, que: 'falta_algo', cual: 'la tortilla' }], { body: 'Llegó frío' }), manda(p1, [{ linea: l1, q: 1, que: 'no_llego' }])]);
    ok(R.filter((r) => r.ok).length === 1, 'dos toques a la vez: queda una', R);
    if (!R[0].ok) { const h = await hay(p1); await K.mueve(h.id, `delete from help_request_items where help_id = $1::bigint`); await K.mueve(h.id, `delete from help_requests where id = $1::bigint`); const r = await manda(p1, [{ linea: l1, q: 2, que: 'frio', foto: f, monto: 999999 }, { linea: l2, q: 1, que: 'falta_algo', cual: 'la tortilla' }], { body: 'Llegó frío' }); if (!r.ok) throw new Error(JSON.stringify(r)); }
    const V = await AP.platosDelCliente(ana, p1.num), dos = (await AP.platosParaAyuda(ana, ajeno.num)).platos[0].montos[1], h = await hay(p1);
    ok(V.length === 2 && V[0].monto === dos && V[0].foto === `/api/medios/privada/${f}` && V[1].monto === null && V[1].cual === 'la tortilla', 'el monto es el del servidor, y «le falta algo» no lleva', { V, dos });
    ok(h.reason === 'falta' && h.items.length === 2 && h.items[0].n === 'Arroz' && h.items[0].q === 2, 'el motivo y los platos de siempre también quedan, para el panel de hoy', h);
    { const a = await AY.ayudaPanel(B, p1.num), N = await AP.platosDelNegocio(B, p1.num); ok(a?.items.length === 2 && N.length === 2 && N[0].monto === dos && (await AP.platosDelNegocio('barberia-0', p1.num)).length === 0, 'el negocio la lee, y otro negocio no', { a, N }); }
    { const cuantos = (a) => AD.qAcceso(a, `select count(*)::int as n from help_request_items where help_id = $1::bigint`, [h.id]).then((r) => r.rows[0].n); ok((await cuantos({ usuario: ana })) === 2 && (await cuantos({ negocio: B })) === 2 && (await cuantos({ usuario: otra })) === 0 && (await cuantos({ negocio: 'barberia-0' })) === 0 && (await DBL.db().query(`select count(*)::int as n from help_request_items`)).rows[0].n === 0, 'la base no la enseña a nadie más'); }
    { const e = await AD.qAcceso({ sistema: 'prueba' }, `update help_request_items set amount_cents = 1 where help_id = $1::bigint and amount_cents is not null`, [h.id]).catch((x) => x); ok(e?.hint === 'ayuda_plato_fijo', 'lo pedido no se cambia después', e?.message); }
    { const r = await AY.reponerPedido(B, p1.num, 'Te lo reponemos', DU), L = r.ok ? await q(`select l.qty, l.line_total_cents as t from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 order by l.id`, [r.nuevo]) : []; ok(r.ok && L.length === 2 && L[0].qty === 2 && L.every((x) => x.t === 0), 'y se puede reponer', { r, L }); }

    console.log('El recibo');
    { const a = await AP.reciboPorPlato(ana, ajeno.num), pg = await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [ajeno.id]);
      const d = await COB.devolverPago({ paymentId: pg.id, centavos: 300, por: 'business', actorId: DU, motivo: 'prueba por plato', idem: `prueba-${crypto.randomUUID()}` }), b = await AP.reciboPorPlato(ana, ajeno.num);
      ok(d.ok && a.queda === pg.n && a.sinPlato === 0 && b.sinPlato === 300 && b.queda === pg.n - 300 && b.platos.every((x) => x.devuelto === 0) && (await AP.reciboPorPlato(otra, ajeno.num)) === null, 'lo devuelto sin decir de qué plato va en su renglón, y dice lo que quedó pagando', { a, b, d }); }

    // En efectivo no hay cobro: lo pagado es lo que se paga en persona, sin los cargos de la app.
    { await q(`update delivery_settings set pay_cash_delivery = true where business_id = $1`, [B]); const cs = [];
      for (const [m, x] of [['pickup', {}], ['delivery', { modo: 'delivery', direccion: await K.casa(ana) }]]) { const r = await pide(ana, [{ item: arroz, ch: {}, q: 2 }, { item: sopa, ch: {}, q: 1 }], { pago: { tipo: 'efectivo' }, ...x }); if (!r.ok) throw new Error(JSON.stringify(r));
        const o = await q1(`select subtotal_cents as sub, tax_cents as tax, discount_cents as d, delivery_cents as env, tip_cents as pro, pay_mode as pay, (select count(*)::int from payments p where p.operation_id = operations.id) as cobros from operations where number = $1`, [r.numero]), v = await AP.reciboPorPlato(ana, r.numero); cs.push({ m, o, v, bien: o.pay !== 'app' && o.cobros === 0 && v.pagado === o.sub - o.d + o.tax + o.env + o.pro && v.queda === v.pagado && v.devuelto === 0 && v.sinPlato === 0 && v.platos.reduce((a, z) => a + z.pagado, 0) === o.sub - o.d + o.tax }); }
      ok(cs.every((x) => x.bien) && cs[1].o.env > 0, 'en efectivo, al recoger y a domicilio: lo que se paga en persona, al centavo, y los platos suman lo suyo', cs); }

    console.log('Un negocio que cambió de dueño');
    { const NU = await persona('Nueva'), p = await vende(); const r = await manda(p, [{ linea: p.L[0].id, q: 1, que: 'no_llego' }]); await q(`delete from stripe_accounts where business_id = $1`, [B]); await DBL.tx((c) => K.L('negocio-cambios').ponerDueno(c, B, NU, 'transfer', null));
      const a = await vendeAntes(p), b = (await AP.platosDelNegocio(B, p.num)).length; ok(r.ok && a === 'escalated' && b === 0 && (await AP.platosDelCliente(ana, p.num)).length === 1, 'quien llega no lee los platos de una ayuda de antes; quien la pidió, sí', { r, a, b }); }
    async function vendeAntes(p) { return (await hay(p)).status; }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  finally { await K.fin(fallas); }
  console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
