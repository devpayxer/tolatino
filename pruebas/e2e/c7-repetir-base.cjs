// C-7a (docs/diseno/plan/comida-parte-4.md, R1; 1502) · Repetir un pedido en un toque: los precios de hoy y qué cambió. Archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/c7-repetir-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c7rep', 'Cocina que repite', ['comida.repetir']), { B, q, q1, persona, flag, pide } = K, { repetirPedido } = K.L('repetir-pedido');
  try {
    ok(K.antes.length === 1 && !K.antes[0].enabled, 'el interruptor nace apagado', K.antes);
    const POLLO = await K.plato('Pollo', 'Chicken', 2000), SOPA = await K.plato('Sopa', 'Soup', 800), FLAN = await K.plato('Flan', 'Flan', 500);
    const g = (await q1(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, '{"es":"Con","en":"With"}', true, 2, $2::jsonb) returning id::text`, [B, JSON.stringify([{ es: 'Arroz', en: 'Rice', cents: 0, on: true }, { es: 'Yuca', en: 'Cassava', cents: 150, on: true }])])).id;
    await q(`update items set group_ids = array[$2::bigint] where id = $1::bigint`, [POLLO, g]);
    const u = await persona('Ana'), otra = await persona('Otra');
    const r = await pide(u, [{ item: POLLO, ch: { [g]: [0, 1] }, q: 2, nota: 'sin sal' }, { item: SOPA, ch: {}, q: 1 }, { item: FLAN, ch: {}, q: 3 }]); ok(r.ok, 'un pedido con opciones', r); const num = r.numero;
    const rep = (x = u, l = 'es') => repetirPedido(x, num, l), cuantos = async () => (await q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [u])).n;
    ok(!(await rep()).ok, 'apagado: no se repite'); await flag('comida.repetir', ['hzl']); ok(!(await rep(otra)).ok, 'el de otra persona, tampoco');
    let v = await rep(); ok(v.ok && v.r.va === 'pagar' && v.r.cambios.length === 0 && v.r.lineas.length === 3 && v.r.subtotal === 2 * 2150 + 800 + 1500, 'nada cambió: el mismo carrito y el mismo precio', v);
    ok(v.r.lineas[0].q === 2 && v.r.lineas[0].ch[g].join() === '0,1' && v.r.modo === 'pickup' && !v.r.otroModo, 'con sus opciones, su cantidad y para recoger', v.r.lineas[0]);
    const aPedir = v.r.lineas.map((l) => ({ item: l.id, ch: l.ch, k: l.k, q: l.q, nota: l.nt })), antes = await cuantos(); ok(antes === 1, 'mirarlo no pide nada');
    const r2 = await pide(u, aPedir); ok(r2.ok, 'y ese carrito se puede pagar tal cual', r2);

    await q(`update items set price_cents = 2200 where id = $1::bigint`, [POLLO]); v = await rep(); let c = v.r.cambios;
    ok(c.length === 1 && c[0].que === 'precio' && c[0].antes === 2150 && c[0].ahora === 2350 && c[0].nombre.en === 'Chicken' && v.r.subtotal === 4700 + 2300, 'subió: se dice cuánto costaba y cuánto cuesta', v.r);
    await q(`update option_groups set options = $2::jsonb where id = $1::bigint`, [g, JSON.stringify([{ es: 'Papas', en: 'Fries', cents: 300, on: true }, { es: 'Yuca', en: 'Cassava', cents: 150, on: true }, { es: 'Arroz', en: 'Rice', cents: 0, on: true }])]);
    v = await rep(); ok(v.r.lineas[0].ch[g].slice().sort().join() === '1,2' && v.r.lineas[0].k[g].slice().sort().join() === 'Arroz,Yuca', 'el dueño movió las opciones: se buscan por su nombre, nunca por su lugar', v.r.lineas[0]);
    await q(`update option_groups set options = $2::jsonb where id = $1::bigint`, [g, JSON.stringify([{ es: 'Papas', en: 'Fries', cents: 300, on: true }, { es: 'Arroz', en: 'Rice', cents: 0, on: true }])]);
    v = await rep(); c = v.r.cambios.filter((x) => x.item === POLLO); ok(c.some((x) => x.que === 'opcion' && x.opcion.es === 'Yuca') && v.r.lineas[0].ch[g].join() === '1', 'quitaron la yuca: va con arroz y se dice', c);
    await q(`update option_groups set options = $2::jsonb where id = $1::bigint`, [g, JSON.stringify([{ es: 'Papas', en: 'Fries', cents: 300, on: true }])]);
    v = await rep(); ok(!v.r.lineas.some((l) => l.id === POLLO) && v.r.cambios.some((x) => x.item === POLLO && x.que === 'elige'), 'no queda nada de lo que eligió y es obligatorio: hay que escoger otra vez', v.r);
    await q(`update items set sold_out = true, sold_out_at = now(), sold_out_until = 'manual' where id = $1::bigint`, [SOPA]); await q(`update items set stock_mode = 'qty', stock_left = 2 where id = $1::bigint`, [FLAN]);
    v = await rep(); ok(v.r.cambios.some((x) => x.item === SOPA && x.que === 'hoy_no'), 'la sopa se agotó', v.r.cambios); ok(v.r.cambios.some((x) => x.item === FLAN && x.que === 'quedan' && x.antes === 3 && x.ahora === 2) && v.r.lineas.length === 1 && v.r.lineas[0].q === 2, 'del flan solo quedan 2 de los 3', v.r);
    await q(`update items set removed_at = now() where id = $1::bigint`, [FLAN]);
    v = await rep(); ok(v.r.va === 'menu' && v.r.lineas.length === 0 && v.r.cambios.some((x) => x.item === FLAN && x.que === 'no_esta'), 'ya no queda nada que pedir: lleva al menú', v.r);
    await q(`update delivery_settings set pickup = false where business_id = $1`, [B]); v = await rep(); ok(v.ok && v.r.modo === 'delivery' && v.r.otroModo, 'ya no se recoge: cambia a domicilio y se avisa', v.r);
    await q(`update businesses set status = 'suspended' where id = $1`, [B]); v = await rep(); ok(!v.ok && !!v.msg.en, `el local ya no está: ${v.msg?.es}`, v);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c7-repetir-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
