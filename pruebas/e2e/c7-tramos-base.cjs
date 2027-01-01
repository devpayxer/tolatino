// C-7a (docs/diseno/plan/comida-parte-4.md, Z1 y Z2; 1504) · El envío por distancia. Archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/c7-tramos-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 700)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c7tra', 'Cocina que lleva', ['comida.tramos_envio']), { B, q, q1, persona, flag, pide } = K, T = K.L('tramos-envio'), TP = K.L('tramos-panel'), DBL = K.L('db');
  const TR = [{ mi: 1, fee: 0, min: 0 }, { mi: 3, fee: 299, min: 1500 }, { mi: 6.5, fee: 650, min: 4000 }];
  const guarda = (v) => DBL.tx((c) => TP.guardarTramos(c, B, v)), op = (n) => q1(`select delivery_cents as envio, total_cents as total from operations where number = $1`, [n]);
  const lejos = (mi) => 40.9584 + (mi * 1609.344) / 111045; // al norte del local
  try {
    ok(K.antes.length === 1 && !K.antes[0].enabled, 'el interruptor nace apagado', K.antes);
    console.log('Lo que se escribe');
    for (const [v, m, re] of [[[{ mi: 1, fee: 1, min: 0 }, { mi: 1, fee: 1, min: 0 }], 'dos iguales', /más lejos/], [[{ mi: 0, fee: 1, min: 0 }], 'cero millas', /millas/], [[{ mi: 11, fee: 1, min: 0 }], 'más de 10 millas', /millas/], [[{ mi: 1.25, fee: 1, min: 0 }], 'centésimas de milla', /millas/], [[{ mi: 1, fee: 1501, min: 0 }], 'más de $15', /\$15/], [[{ mi: 1, fee: 1.5, min: 0 }], 'medio centavo', /\$15/], [[{ mi: 1, fee: '1', min: 0 }], 'texto', /\$15/], [[{ mi: 1, fee: 1, min: 50001 }], 'mínimo de más de $500', /\$500/], [Array.from({ length: 6 }, (_, i) => ({ mi: i + 1, fee: 1, min: 0 })), 'seis tramos', /Hasta 5/], ['x', 'cualquier cosa', /Hasta 5/]]) {
      const r = T.leerTramos(v); ok(!r.ok && re.test(r.msg.es) && !!r.msg.en, `${m}: ${r.msg?.es}`, r); }
    ok(T.leerTramos([]).v === null && T.leerTramos(null).v === null, 'vacío: un solo precio');
    const directo = async (j) => { try { await q(`update delivery_settings set tramos = $2::jsonb where business_id = $1`, [B, JSON.stringify(j)]); return null; } catch (e) { return e.constraint; } };
    for (const j of [[], [{ mi: 2, fee: 1, min: 0 }, { mi: 1, fee: 1, min: 0 }], [{ mi: 1, fee: -1, min: 0 }], [{ mi: 1, fee: 1 }], [{ mi: 1, fee: 1, min: 0, x: 1 }], { mi: 1 }]) ok((await directo(j)) === 'delivery_settings_tramos_ok', `la base tampoco: ${JSON.stringify(j)}`);

    console.log('Lo que se cobra');
    const P = await K.plato('Pollo', 'Chicken', 2000), L1 = [{ item: P, ch: {}, q: 1 }], L2 = [{ item: P, ch: {}, q: 2 }];
    let r = await guarda(TR); ok(!r.ok && /un solo precio/.test(r.msg.es), 'apagado en su ciudad: no se guardan', r);
    const casa = async (mi) => { const u = await persona('Come'), d = await K.casa(u, -75.9746, lejos(mi)); return { u, o: { modo: 'delivery', direccion: d } }; };
    let c = await casa(2); r = await pide(c.u, L1, c.o); ok(r.ok && (await op(r.numero)).envio === 300, 'sin tramos: el precio único de siempre', r.ok ? await op(r.numero) : r);
    await flag('comida.tramos_envio', ['hzl']); r = await guarda(TR); ok(r.ok && r.antes === null && r.v.length === 3, 'encendido: se guardan', r);
    ok((await TP.tramosDe(B)).tramos.length === 3 && (await TP.tramosDe(B)).fee === 300, 'el precio único no se toca');
    c = await casa(0.5); let m = await K.PEDIR.menuPublico(B, 'es', c.u); ok(m.estado.dlv.fee === 0 && m.estado.dlv.zone === 6.5 && m.dir.dentro, 'a media milla la pantalla dice gratis', m.estado.dlv); r = await pide(c.u, L1, c.o); ok(r.ok && (await op(r.numero)).envio === 0, 'y se cobra $0', r);
    c = await casa(2); m = await K.PEDIR.menuPublico(B, 'es', c.u); ok(m.estado.dlv.fee === 299 && m.estado.dlv.min === 1500, 'a 2 millas: $2.99', m.estado.dlv); r = await pide(c.u, L1, c.o); ok(r.ok && (await op(r.numero)).envio === 299, 'y se cobra $2.99', r);
    c = await casa(3); r = await pide(c.u, L1, c.o); ok(r.ok && (await op(r.numero)).envio === 299, 'justo en el borde, el tramo más barato', r); c = await casa(3.1); r = await pide(c.u, L2, c.o); ok(r.ok && (await op(r.numero)).envio === 650, 'una décima más, el siguiente', r);
    c = await casa(5); r = await pide(c.u, L1, c.o); ok(!r.ok && /desde \$40/.test(r.msg.es), 'a 5 millas con $20: su mínimo es de $40', r); r = await pide(c.u, L2, c.o); ok(r.ok && (await op(r.numero)).envio === 650, 'con $40: $6.50', r);
    c = await casa(7); r = await pide(c.u, L2, c.o); ok(!r.ok && /lleva hasta 6\.5 mi/.test(r.msg.es), 'más allá del último, no llega', r);
    m = await K.PEDIR.menuPublico(B, 'es', null); ok(m.estado.dlv.fee === 0 && m.estado.dlv.tramos.length === 3 && m.dir === null, 'sin dirección: el primer tramo, y la pantalla sabe que hay más');
    await q(`update delivery_settings set free_over_cents = 4000 where business_id = $1`, [B]); c = await casa(5); r = await pide(c.u, L2, c.o); ok(r.ok && (await op(r.numero)).envio === 0, '«gratis desde» vale en todos los tramos', r); await q(`update delivery_settings set free_over_cents = 0 where business_id = $1`, [B]);

    console.log('Cambia mientras paga, y al apagarlo');
    c = await casa(2); const RC = await K.L('margenes').reglaCargos(DBL.db(), 'hzl'), x = { negocio: B, lineas: L1, cuando: 'asap', clave: K.crypto.randomUUID(), pago: { tipo: 'tarjeta', pm: K.VISA }, regla: RC.regla, ...c.o };
    const v = await K.PEDIR.crearPedido(c.u, { ...x, visto: { envio: 0, propina: 0, total: 0 } }, 'pruebas'); await guarda([{ mi: 3, fee: 499, min: 0 }]);
    r = await K.PEDIR.crearPedido(c.u, { ...x, visto: { envio: 299, propina: 0, total: v.precio.total } }, 'pruebas'); ok(!r.ok && r.precio?.envio === 499 && r.precio.total === v.precio.total + 200, 'subió el tramo mientras pagaba: se enseña el nuevo y no se cobra', r);
    await flag('comida.tramos_envio', []); r = await pide(c.u, L1, c.o); ok(r.ok && (await op(r.numero)).envio === 300, 'apagado: vuelve el precio único', r); ok((await q1(`select tramos from delivery_settings where business_id = $1`, [B])).tramos.length === 1, 'y sus tramos siguen guardados');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c7-tramos-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
