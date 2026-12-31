// C-4b (docs/diseno/plan/comida-parte-4.md, E1 y E2; 1505) · La cocina por estación y el ticket. Archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/c4b-cocina-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c4bco', 'Cocina con estaciones', ['comida.estaciones', 'comida.ticket']), { B, DU, q, q1, persona, flag, pide, mueve } = K, C = K.L('cocina-estaciones'), DBL = K.L('db');
  const tx = (f) => DBL.tx(f), est = (nombre, id = null) => tx((c) => C.guardarEstacion(c, B, { id, nombre })), a = (items, e) => tx((c) => C.platosAEstacion(c, B, items, e)), hecha = (numero, estacion, h = true, p = DU) => tx((c) => C.estacionHecha(c, B, p, { numero, estacion, hecha: h }));
  try {
    const T = await K.plato('Taco', 'Taco', 500), S = await K.plato('Ensalada', 'Salad', 700), J = await K.plato('Jugo', 'Juice', 300);
    ok(K.antes.length === 2 && K.antes.every((f) => !f.enabled), 'los interruptores nacen apagados', K.antes);
    ok((await C.cocinaDe(B, DU)).on === false && !(await est('Parrilla')).ok && (await C.ticketDe(B, DU, '1')) === null, 'apagado: ni pantalla, ni estaciones, ni ticket');
    await flag('comida.estaciones', ['hzl']); await flag('comida.ticket', ['hzl']);

    console.log('Preparar las estaciones');
    const G = await est('Parrilla'), FR = await est('  Fríos '); ok(G.ok && FR.ok && FR.nombre === 'Fríos', 'se crean dos', [G, FR]);
    let r = await est('parrilla'); ok(!r.ok && /ese nombre/.test(r.msg.es), 'no hay dos con el mismo nombre', r); r = await est('x'); ok(!r.ok, 'ni de una letra');
    for (let i = 0; i < 6; i++) await est(`Otra ${i}`); r = await est('Nueve'); ok(!r.ok && /Hasta 8/.test(r.msg.es), 'hasta 8', r);
    ok((await a([T], G.id)).ok && (await a([S], FR.id)).ok, 'cada plato a la suya');
    ok(!(await a([T], 'texto cualquiera')).ok && !(await a([T], '')).ok, 'una estación que no es un número no entra');
    const ajena = (await q1(`select id::text from items where business_id <> $1 and module = 'menu' limit 1`, [B]))?.id; if (ajena) { r = await a([ajena], G.id); ok(r.n === 0, 'un plato de otro negocio no entra', r); }

    console.log('La cocina');
    const ana = await persona('Anaconda'); await q(`update users set last_name = 'Secreta' where id = $1`, [ana]);
    const p = await pide(ana, [{ item: T, ch: {}, q: 2, note: 'sin cebolla', nota: 'sin cebolla' }, { item: S, ch: {}, q: 1 }, { item: J, ch: {}, q: 1 }], { nota: 'Toca el timbre' }); ok(p.ok, 'entra un pedido con tres platos', p);
    ok((await C.cocinaDe(B, DU)).pedidos.length === 0, 'sin aceptar no está en la cocina');
    const id = (await q1(`select id::text from operations where number = $1`, [p.numero])).id; await mueve(id, `update operations set status = 'confirmed', stage = 'accepted', confirmed_at = now() where id = $1::bigint`);
    let k = await C.cocinaDe(B, DU), o = k.pedidos.find((x) => x.numero === p.numero); const de = (e) => o.piezas.filter((x) => x.estacion === e).map((x) => x.nombre.es);
    ok(o && de(G.id)[0] === 'Taco' && de(FR.id)[0] === 'Ensalada' && de(null)[0] === 'Jugo', 'cada plato sale en su estación y el jugo en General', o);
    ok(o.estaciones.length === 3 && !o.todas, 'tres partes, ninguna hecha', o.estaciones);
    const tel = (await q1(`select phone from users where id = $1`, [ana])).phone; ok(!new RegExp(`Anaconda|Secreta|${tel.replace('+', '\\+')}|"(cents|total|sub|telefono|nombre_cliente|calle)"`).test(JSON.stringify(k)), 'sin nombre, teléfono, dirección ni dinero');
    ok((await hecha(p.numero, G.id)).ok && (await hecha(p.numero, FR.id)).ok, 'dos dicen «hecho»'); o = (await C.cocinaDe(B, DU)).pedidos.find((x) => x.numero === p.numero); ok(!o.todas && o.estaciones.filter((e) => e.hecha).length === 2, 'falta General');
    await hecha(p.numero, null); o = (await C.cocinaDe(B, DU)).pedidos.find((x) => x.numero === p.numero); ok(o.todas, 'las tres: todas'); ok((await q1(`select stage from operations where id = $1::bigint`, [id])).stage === 'accepted', 'y el pedido no se movió solo');
    const h = await q1(`select hecha_por::text as p, hecha_at from operation_estaciones where operation_id = $1::bigint and estacion_id = $2::bigint`, [id, G.id]); ok(h.p === DU && !!h.hecha_at, 'queda quién y cuándo', h);
    await hecha(p.numero, G.id, false); o = (await C.cocinaDe(B, DU)).pedidos.find((x) => x.numero === p.numero); ok(!o.todas, 'se puede deshacer');

    console.log('Quién puede');
    const otro = await persona('Ajeno'); ok((await C.cocinaDe(B, otro)) === null && !(await hecha(p.numero, G.id, true, otro)).ok && (await C.ticketDe(B, otro, p.numero)) === null, 'quien no atiende pedidos ahí, nada');
    const mal = async (s, v) => { try { await q(s, v); return null; } catch (e) { return e.hint; } };
    const E2 = (await q1(`select id::text from cocina_estaciones where business_id <> $1 limit 1`, [B]))?.id; ok((await mal(`insert into operation_estaciones (operation_id, estacion_id) values ($1::bigint, $2::bigint)`, [id, E2 ?? '999999999'])) === 'estacion_ajena', 'la base no deja una estación ajena');
    r = await tx((c) => C.quitarEstacion(c, B, FR.id)); ok(r.ok, 'se quita una estación'); o = (await C.cocinaDe(B, DU)).pedidos.find((x) => x.numero === p.numero); ok(de(null).includes('Ensalada'), 'y sus platos pasan a General', o.piezas);

    console.log('El ticket');
    const t = await C.ticketDe(B, DU, p.numero), op = await q1(`select total_cents as t, tax_cents as x from operations where id = $1::bigint`, [id]);
    ok(t && t.nombre === 'Anaconda' && t.total === op.t && t.impuesto === op.x && t.lineas.length === 3 && t.lineas[0].cents === 1000 && t.sub - t.descuento + t.impuesto + t.envio + t.propina + t.cargos === t.total, 'los platos y las cuentas del pedido, sin calcular otra vez', t);
    ok(!JSON.stringify(t).includes(tel) && !JSON.stringify(t).includes('Secreta'), 'sin teléfono ni apellido');
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]); ok((await C.ticketDe(B, DU, p.numero)) !== null && (await C.cocinaDe(B, DU)).pedidos.length === 0 && !(await est('Barra')).ok, 'sin Pro: hay ticket, no hay pantalla por estación');

    console.log('Un combo se reparte');
    const N = (es) => ({ es, en: es }), z = C.piezasDe([{ n: N('Combo'), q: 2, i: null, it: '9', o: [{ gid: 'h1', ix: 0, o: N('Pollo'), p: '1' }, { gid: 'g', ix: 1, o: N('Picante'), c: 'h1/0/g' }, { gid: 'h2', ix: 1, o: N('Jugo'), p: '2' }] }], new Map([['1', 'A'], ['2', 'B']]));
    ok(z.length === 2 && z[0].estacion === 'A' && z[0].opciones[0]?.t.es === 'Picante' && z[0].de.es === 'Combo' && z[0].q === 2 && z[1].estacion === 'B' && !z[1].opciones.length, 'cada parte a su estación, con lo elegido dentro', z);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c4b-cocina-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
