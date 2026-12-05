// 5 dic (9w-11s) · El servidor de la app de quien pide un Mandao (diseño R-002), de punta a punta, con los archivos REALES (apps/web/lib/mandao-cliente.ts,
// mandao-gente.ts, mandao-avisos.ts, reparto-envios.ts, reparto-tarifas.ts, repartidor-dinero.ts; pruebas/lib/mandao-prueba.cjs) en UNA transacción que se
// deshace al final (pruebas/lib/envios-prueba.cjs). Stripe, la ruta, el geocodificador y el proveedor de SMS son de mentira (mandao-prueba.cjs).
//   1. «Tu gente»: agregar (teléfono 570-555, dirección ubicada por el servidor), el mismo teléfono otra vez es la misma persona, sale «••NN» y nunca el
//      número, quitar (estado; una vez).
//   2. Pedir «Que me traigan algo» ahora con propina: el precio del servidor, la retención del tramo y de la propina, buscando repartidor; «Tus Mandaos» en curso.
//   3. Recorrerlo con un independiente (la captura al «Recogí» la simula la prueba: 9w-12), calificar con más propina: las dos propinas al repartidor,
//      la calificación una vez; «anteriores» por cursor.
//   4. Cancelar: gratis buscando; con el repartidor en camino, con el cargo de la tarifa (entero al repartidor) y solo si la persona lo vio.
//   5. Programado con «Repetir cada semana» y quitarlo; «que la ponga ella»: el SMS con su link (plantilla mandao_link), ella pone su dirección y el
//      servidor cotiza y retiene con la tarjeta del Mandao.
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w11s.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, pide, otroUsuario, indep, uIndep, otroRep, uOtroRep, recorrer, asignar, P } = X;
    const K = await montarMandao(X);
    const { M, PAGOS, SMS, casa, contacto, base, pedir, legs, cobros, capturar } = K;
    const dir = await casa(pide);

    console.log('\n1. Tu gente');
    const rosa = await contacto(pide, 'Rosa Gómez');
    const tel = X.telOtra(9001);
    const a1 = await M.agregarContacto(pide, { nombre: 'Tía Carmen', comoLeDices: 'Tía', telefono: tel, ciudad: 'hzl', lugar: { calle: '300 S Church St', zip: '18201' } });
    const a2 = await M.agregarContacto(pide, { nombre: 'Carmen otra vez', telefono: tel, ciudad: 'hzl' });
    ok(a1.ok && a2.ok && a2.yaEstaba && a2.id === a1.id, 'el mismo teléfono otra vez es la misma persona (no se duplica)');
    const g = await M.tuGente(pide);
    const carmen = g.find((c) => c.id === a1.id);
    ok(g.length === 2 && carmen?.tel === `••${tel.slice(-2)}` && carmen.comoLeDices === 'Tía' && carmen.iniciales === 'TC' && carmen.direccion?.calle === '300 S Church St', `la lista: «••${tel.slice(-2)}», «Tía», TC y su dirección`);
    ok(!/555/.test(JSON.stringify(g)), 'ningún teléfono sale de «tu gente» (solo los dos últimos)');
    ok((await M.tuGente(otroUsuario)).length === 0, 'la lista es privada de quien la guardó');
    const sinDir = await M.agregarContacto(pide, { nombre: 'Nadie Aquí', telefono: X.telOtra(9002), ciudad: 'hzl', lugar: { calle: '1 Calle Que No Existe', zip: '18201' } });
    ok(!sinDir.ok && /No encontramos esa dirección/.test(sinDir.msg.es), 'una dirección que el servidor no ubica no se guarda');
    ok((await M.quitarContacto(pide, a1.id)).ok, 'quitar');
    ok(!(await M.quitarContacto(pide, a1.id)).ok && (await M.tuGente(pide)).length === 1, 'quitar otra vez no hace nada y ya no sale en la lista');
    ok((await v1(`select status from mandao_contacts where id = $1::bigint`, [a1.id])).status === 'removed', 'la fila sigue (estado «removed»: nada se borra)');

    console.log('\n2. Pedir «Que me traigan algo» ahora, con $3 de propina');
    const b1 = base(pide, rosa, dir, { propinaCents: 300 });
    const { cot, r: m1 } = await pedir(pide, b1);
    ok(cot.ok && cot.cot.tramos.length === 1 && cot.cot.tramos[0].precioCents > 0 && cot.cot.maxMillas === 8, `la cotización del servidor: ${cot.ok ? `$${cot.cot.totalCents / 100}, ${cot.cot.tramos[0].millas} mi, hasta ${cot.cot.maxMillas} mi` : cot.msg.es}`);
    ok(m1.ok && m1.estado === 'buscando' && m1.totalCents === cot.cot.totalCents + 300, `pedido y pagado: ${m1.ok ? `${m1.numero}, ${m1.estado}, $${m1.totalCents / 100}` : m1.msg.es}`);
    const c1 = await cobros(m1.numero);
    ok(c1.length === 2 && c1.every((c) => c.status === 'held') && c1.find((c) => c.kind === 'tip')?.monto === 300, 'retenidos el tramo y la propina (en la tarjeta del Mandao)');
    const [l1] = await legs(m1.numero);
    ok(['searching', 'offered'].includes(l1.status) && l1.q, `el tramo tiene su cotización atada y busca repartidor (${l1.status})`);
    ok((await v1(`select m.seen_cents, m.tip_cents from mandao_orders m join operations o on o.id = m.operation_id where o.number = $1`, [m1.numero])).seen_cents === m1.totalCents, 'mandao_orders guarda el total que la persona vio');
    const otra = await M.pedirMandao(pide, { ...b1, cotizaciones: cot.cot.tramos.map((t) => t.cotizacion), totalVistoCents: m1.totalCents });
    ok(otra.ok && otra.numero === m1.numero && PAGOS.filter((p) => p.que === 'retener').length === 2, 'el mismo toque otra vez (misma clave): el mismo Mandao, sin cobrar dos veces');
    const tm = await M.tusMandaos(pide);
    ok(tm.enCurso.some((f) => f.numero === m1.numero && f.estado === 'buscando' && f.persona.primero === 'Rosa' && f.totalCents === m1.totalCents), '«Tus Mandaos»: en curso, a Rosa, con lo pagado');
    const s1 = await M.seguimientoMandao(pide, m1.numero);
    ok(s1?.estado === 'buscando' && s1.pagado.propinaCents === 300 && !/555/.test(JSON.stringify(s1)), 'el seguimiento: buscando, con su propina y sin teléfonos');

    console.log('\n3. Entregado por un independiente; calificar con $5 más de propina');
    const pasos = await recorrer(l1.id, indep, uIndep);
    ok(pasos.at(-1) === 'delivered', `recorrido: ${pasos.join(' → ')}`);
    await capturar(l1.id, uIndep);
    ok((await M.calificarMandao(pide, m1.numero, { estrellas: 5, nota: 'Muy amable', propinaCents: 500, llave: X.randomUUID() })).ok, 'calificar 5 estrellas con nota y $5');
    const c2 = await cobros(m1.numero);
    const tips = c2.filter((c) => c.kind === 'tip');
    ok(tips.length === 2 && tips.every((c) => c.status === 'captured' && c.drv === uIndep) && tips.some((c) => c.despues && c.monto === 500), 'las dos propinas (la de al pedir y la de después) cobradas, 100 % al repartidor que lo llevó');
    const cal = await v1(`select stars, note, rated_driver::text as drv from mandao_orders m join operations o on o.id = m.operation_id where o.number = $1`, [m1.numero]);
    ok(cal.stars === 5 && cal.note === 'Muy amable' && cal.drv === uIndep, 'la calificación queda con su repartidor');
    const libro = await v1(`select count(*)::int as n from driver_ledger where user_id = $1::uuid`, [uIndep]);
    ok(libro.n >= 3, `en el libro del repartidor: ${libro.n} asientos (viaje y dos propinas)`);
    ok(!(await M.calificarMandao(pide, m1.numero, { estrellas: 1, propinaCents: 0, llave: X.randomUUID() })).ok, 'calificar otra vez, no');
    const ant = await M.mandaosAnteriores(pide, null);
    ok(ant.filas.some((f) => f.numero === m1.numero && f.estado === 'entregado'), '«anteriores»: entregado');

    console.log('\n4. Cancelar');
    const { r: m2 } = await pedir(pide, base(pide, rosa, dir));
    const x2 = m2.ok ? await M.cancelarMandao(pide, m2.numero, 0, X.randomUUID()) : m2;
    ok(x2.ok && x2.cargoCents === 0, 'buscando repartidor: cancelar es gratis');
    ok((await legs(m2.numero)).every((l) => l.status === 'cancelled') && (await cobros(m2.numero)).every((c) => c.status === 'released'), 'el tramo cancelado y lo retenido soltado');
    const { r: m3 } = await pedir(pide, base(pide, rosa, dir));
    const [l3] = await legs(m3.numero);
    const as3 = await asignar(l3.id, otroRep);
    ok(as3.ok, 'un repartidor aceptó (va en camino)');
    const gratis = await M.cancelarMandao(pide, m3.numero, 0, X.randomUUID());
    ok(!gratis.ok && gratis.cargoCents === 300 && /\$3,/.test(gratis.msg.es), `con el repartidor en camino no es gratis: «${gratis.ok ? '' : gratis.msg.es}»`);
    const x3 = await M.cancelarMandao(pide, m3.numero, 300, X.randomUUID());
    ok(x3.ok && x3.cargoCents === 300, 'cancelar viendo el cargo de $3');
    const c3 = await cobros(m3.numero);
    ok(c3.some((c) => c.kind === 'cancel' && c.status === 'captured' && c.monto === 300 && c.drv === uOtroRep) && c3.find((c) => c.kind === 'leg').status === 'released', 'el cargo de cancelar, cobrado y entero al repartidor; el viaje, soltado');
    ok((await M.seguimientoMandao(pide, m3.numero))?.pagado.cancelacionCents === 300, 'el seguimiento dice lo que se cobró por cancelar');

    console.log('\n5. Programado y cada semana; la dirección la pone ella');
    const manana = (await v1(`select ((current_date + 2) + time '10:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`)).d;
    const ventana = { desde: new Date(manana).toISOString(), hasta: new Date(new Date(manana).getTime() + 3600_000).toISOString() };
    const { r: m4 } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana, repetir: true }));
    ok(m4.ok && m4.estado === 'programado' && m4.cadaSemana, `programado y «cada semana»: ${m4.ok ? m4.cadaSemana : m4.msg.es}`);
    const cs = (await M.tusMandaos(pide)).cadaSemana;
    ok(cs.some((c) => c.id === m4.cadaSemana && c.estado === 'active'), '«Tus Mandaos»: cada semana');
    ok((await M.quitarCadaSemana(pide, m4.cadaSemana)).ok && !(await M.tusMandaos(pide)).cadaSemana.some((c) => c.id === m4.cadaSemana), 'quitar «cada semana»');
    const nora = await contacto(pide, 'Nora Ruiz', null);
    const { cot: c5, r: m5 } = await pedir(pide, base(pide, nora, dir, { direccion: 'laPone' }));
    ok(c5.ok && c5.cot.sinPrecio && m5.ok && m5.estado === 'esperando' && m5.totalCents === 0, 'sin dirección todavía: sin precio, esperando a Nora');
    ok(SMS.length === 1 && SMS[0].tpl === 'mandao_link' && /^\+1570555\d{4}$/.test(SMS[0].tel) && /Míralo aquí: https?:\/\/[^ ]+\/envio\/[A-Za-z0-9_-]{22}/.test(SMS[0].texto), 'salió su SMS con el link (plantilla mandao_link, al teléfono de Nora)');
    ok((await cobros(m5.numero)).length === 0, 'nada retenido hasta que ponga su dirección');
    const tok = K.tokenDelSms(), dev = 'dispositivo-de-nora-9w11s';
    const v5 = await K.E.verLink(tok, dev);
    ok(v5.ok && v5.envio.puedoActuar, 'Nora abre su link (sin cuenta)');
    const ac = await K.E.actuarLink(tok, dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    ok(ac.ok, `Nora pone su dirección: ${ac.ok ? 'guardada' : ac.msg.es}`);
    const [l5] = await legs(m5.numero);
    const c5b = await cobros(m5.numero);
    ok(l5.q && ['searching', 'offered'].includes(l5.status) && c5b.length === 1 && c5b[0].status === 'held', `con precio, retenido con la tarjeta del Mandao y buscando (${l5.status})`);
    ok((await v1(`select user_id from shipment_parties where operation_id = $1::bigint and role = 'counterpart'`, [await K.op(m5.numero)])).user_id === null, 'el link no ligó a Nora con ninguna cuenta');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} mdo9w11s: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
