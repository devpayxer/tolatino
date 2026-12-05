// 3 dic (9w-3, decisiones AZ y BA) · Envíos y Mandao: la máquina de estados del tramo EN LA BASE, recorrida por los archivos REALES
// (apps/web/lib/reparto-envios.ts con reparto-tarifas.ts y cifrado.ts; pruebas/lib/envios-prueba.cjs). Todo en UNA transacción que se deshace al final.
//   1. Los seis tipos, de punta a punta: Envío «Llevar», «Recoger» (la otra persona pone su dirección por su link) e «Ida y vuelta» («Ya está listo» abre
//      la vuelta); Mandao «Mandar algo» (con su foto), «Que me traigan algo» con vuelta (la vuelta se abre sola al entregar la ida) y «De una persona a
//      otra» (la otra persona escoge la hora por su link). Cada tramo: cotizado y atado, buscando, aceptado, llegué, foto, recogí, llegué, código,
//      entregado; la operación queda hecha y sus links vencen en 24 horas.
//   2. Los otros caminos: entregar en la puerta (foto), no estaba (volver al origen tras 5 minutos, devuelto con foto), cancelar la ida de un Mandao con
//      vuelta (la vuelta se cancela y la operación también), soltar un tramo aceptado (con motivo, vuelve a buscar).
//   3. La línea de tiempo: un evento por paso, con quién, el punto del repartidor (el de la base) y la bolsa; nunca un teléfono en las vistas.
// El dinero de cada tramo (retener, cobrar) es de 9w-2; el despacho (ofrecer, aceptar) de 9w-4: aquí se acepta por su camino real (una oferta dirigida
// del equipo y el repartidor la acepta: envios-prueba › asignar); las rondas y las fases las recorre pruebas/e2e/dsp9w4.cjs.
// Uso: DATABASE_URL=… node pruebas/e2e/env9w3.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUTA = 'accepted → at_pickup → picked_up → at_dropoff → delivered';

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { E, asignar, v1, suelta, atrasar, NEG, pide, fijo, uFijo, indep, uIndep, P, lugar, nuevo, tramos, estado, abrir, recorrer, foto } = X;
    const negocio = { userId: pide, negocio: NEG }, persona = { userId: pide };
    const hecha = async (op) => (await v1(`select status from operations where id = $1::bigint`, [op])).status;
    const eventos = async (leg) => (await suelta(`select to_status as a, actor_role as papel, geom is not null as punto, detail from delivery_leg_events where leg_id = $1::bigint order by id`, [leg])).rows;

    console.log('\n1. Envío «Llevar» (el negocio paga; la dirección la pone el negocio)');
    const d = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    ok(d.ok && /^E-\d+$/.test(d.numero) && d.tramos.length === 1, `nace con su número y un tramo (${d.ok ? d.numero : d.msg.es})`);
    const [d1] = await tramos(d.id);
    ok(d1.status === 'scheduled', 'el tramo nace programado (tiene sus dos puntos)');
    const rd = await abrir(d.id, d1.id);
    ok(rd.ok && rd.estado === 'searching' && !!(await tramos(d.id))[0].q, 'cotizado, atado a su cotización y buscando');
    ok((await recorrer(d1.id, fijo, uFijo)).join(' → ') === RUTA, `con el fijo del negocio: ${RUTA}`);
    ok(await hecha(d.id) === 'done', 'la operación queda hecha');
    const ev = await eventos(d1.id);
    ok(ev.map((x) => x.a).join(',') === 'scheduled,searching,offered,accepted,at_pickup,picked_up,at_dropoff,delivered', `un evento por paso (${ev.length})`);
    ok(ev.filter((x) => x.papel === 'driver').every((x) => x.punto) && ev.filter((x) => x.papel !== 'driver').every((x) => !x.punto), 'los pasos del repartidor llevan su punto (el de la base); los demás no');
    ok(ev.find((x) => x.a === 'picked_up')?.detail?.bolsa?.revisados === 3, '«Revisa la bolsa» (3 de 3) queda en el evento de «Recogí»');
    const vd = await E.envioDelNegocio(NEG, d.numero);
    ok(vd && vd.tramos[0].estado === 'delivered' && vd.tramos[0].codigo === null && vd.tramos[0].repartidor === null, 'el negocio ve el tramo entregado; sin código ni repartidor después de terminar');

    console.log('\n2. Envío «Recoger» (la otra persona pone su dirección por su link; la otra persona paga)');
    const c = await nuevo(negocio, { tipo: 'collect', paga: 'counterpart', direccionLaPone: 'counterpart', otra: { nombre: 'Luis Pérez', telefono: '570 555 0142' }, cobroCents: 1800, cobroRotulo: 'Arreglo' });
    const [c1] = await tramos(c.id);
    ok(c.ok && c1.status === 'waiting_counterpart', `espera a la otra persona (${c1?.status})`);
    ok(!(await abrir(c.id, c1.id)).ok, 'sin su dirección no se busca repartidor');
    const lk = await E.nuevoLink(negocio, c.numero, 'counterpart');
    ok(lk.ok && lk.ruta === `/envio/${lk.token}`, 'el negocio saca el link de la otra persona');
    const visto = await E.verLink(lk.token, 'dispositivo-de-luis-0001');
    ok(visto.ok && visto.envio.puedoActuar && visto.envio.soyQuienPaga && visto.envio.cobro?.cents === 1800, 'el link abre: le toca poner su dirección y ve lo que paga (el arreglo)');
    const ac = await E.actuarLink(lk.token, 'dispositivo-de-luis-0001', { lugar: lugar(P.oeste, '45 W Broad St') });
    const c1b = (await tramos(c.id))[0];
    ok(ac.ok && c1b.status === 'scheduled' && !!c1b.q, `puso su dirección: el tramo queda programado y cotizado (${c1b.status})`);
    ok((await E.moverTramo({ userId: null, papel: 'system' }, c1.id, 'searching')).ok, 'buscando');
    ok((await recorrer(c1.id, fijo, uFijo)).join(' → ') === RUTA, 'recorrido entero');
    const vl = await E.verLink(lk.token, 'dispositivo-de-luis-0001');
    ok(vl.ok && !vl.envio.puedoActuar && vl.envio.tramos[0].estado === 'delivered', 'el link sigue el envío (ya sin acción)');
    const vence = await v1(`select expires_at <= now() + interval '24 hours' as v from shipment_links where operation_id = $1::bigint`, [c.id]);
    ok(vence.v === true, 'al terminar, el link vence en 24 horas');

    console.log('\n3. Envío «Ida y vuelta» (lavandería: recoger y, cuando está listo, devolver)');
    const r = await nuevo(negocio, { tipo: 'round', paga: 'business', otra: { nombre: 'Ana Ruiz', telefono: '570 555 0199', lugar: lugar(P.centro, '9 E Diamond Ave') } });
    const [r1, r2] = await tramos(r.id);
    ok(r.ok && r1 && r2 && r1.status === 'scheduled' && r2.status === 'scheduled', 'dos tramos, los dos programados');
    ok(!(await E.envioListo(NEG, r.numero)).ok, '«Ya está listo» antes de recoger: no');
    await abrir(r.id, r1.id);
    ok(!(await E.moverTramo({ userId: null, papel: 'system' }, r2.id, 'searching')).ok, 'la vuelta no se busca antes de tiempo');
    ok((await recorrer(r1.id, fijo, uFijo)).join(' → ') === RUTA, 'la ida (recoger): recorrida');
    ok(await estado(r2.id) === 'scheduled' && await hecha(r.id) === 'confirmed', 'la vuelta sigue programada (espera «Ya está listo») y la operación sigue viva');
    ok(!(await E.moverTramo({ userId: null, papel: 'system' }, r2.id, 'searching')).ok, 'sin «Ya está listo», la vuelta no se busca');
    ok((await E.envioListo(NEG, r.numero)).ok && !(await E.envioListo(NEG, r.numero)).ok, '«Ya está listo»: una vez');
    // 9w-4 (0271): la vuelta ya se cotizó con la ida; «Ya está listo» la abre sola (como la de un Mandao al entregar la ida).
    ok((await tramos(r.id))[1].q && await estado(r2.id) === 'searching', '«Ya está listo» abre la vuelta sola (ya cotizada): buscando');
    ok((await recorrer(r2.id, fijo, uFijo)).join(' → ') === RUTA && await hecha(r.id) === 'done', 'la vuelta recorrida; la operación queda hecha');

    console.log('\n4. Mandao «Mandar algo» (con la foto de lo que se manda)');
    const fotoS = await foto(pide);
    const s = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: fotoS, miLugar: lugar(P.sur, '300 S Church St'), valorCents: 4000 });
    const [s1] = await tramos(s.id);
    ok(s.ok && /^MD-\d+$/.test(s.numero) && s1.status === 'scheduled', `nace (${s.ok ? s.numero : s.msg.es})`);
    await abrir(s.id, s1.id);
    // 9w-12b · tramoDelRepartidor solo da el tramo de esa persona: antes de aceptar, nada (lo de antes de aceptar es su oferta, sin la dirección).
    ok((await E.tramoDelRepartidor(uIndep, s1.id)) === null, 'el independiente, antes de aceptar: no lee el tramo (ni la dirección completa)');
    ok((await recorrer(s1.id, indep, uIndep)).join(' → ') === RUTA && await hecha(s.id) === 'done', 'con un independiente: recorrido; hecha');

    console.log('\n5. Mandao «Que me traigan algo» con vuelta, programado');
    const desde = new Date(Date.now() + 26 * 3600_000), hasta = new Date(desde.getTime() + 2 * 3600_000);
    const f = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, cuando: 'later', ventana: { desde: desde.toISOString(), hasta: hasta.toISOString() }, miLugar: lugar(P.sur, '300 S Church St') });
    const [f1, f2] = await tramos(f.id);
    ok(f.ok && f2 && f1.status === 'scheduled' && f2.status === 'scheduled', 'ida y vuelta programadas');
    ok((await E.cotizarTramos(f.id)).ok && (await tramos(f.id)).every((x) => x.q), 'las dos cotizadas al pedir');
    ok((await E.moverTramo({ userId: null, papel: 'system' }, f1.id, 'searching')).ok, 'la ida, buscando');
    ok((await recorrer(f1.id, indep, uIndep)).join(' → ') === RUTA, 'la ida recorrida');
    ok(await estado(f2.id) === 'searching', 'la vuelta se abre SOLA al entregar la ida (ya estaba cotizada)');
    ok((await recorrer(f2.id, indep, uIndep)).join(' → ') === RUTA && await hecha(f.id) === 'done', 'la vuelta recorrida; hecha');
    const rep = await E.repetirCadaSemana(pide, f.numero);
    ok(rep.ok && (await E.repetirCadaSemana(pide, f.numero)).ok, '«Repetir cada semana»: nace una vez (repetirlo no duplica)');
    ok((await E.cambiarRepeticion(pide, rep.ok ? rep.id : '0', 'paused')).ok && (await E.cambiarRepeticion(pide, rep.ok ? rep.id : '0', 'ended')).ok
      && !(await E.cambiarRepeticion(pide, rep.ok ? rep.id : '0', 'active')).ok, 'en pausa, quitado; quitado no vuelve');

    console.log('\n6. Mandao «De una persona a otra» (la otra persona escoge la hora por su link)');
    const b = await nuevo(persona, { ciudad: 'hzl', tipo: 'between', cuando: 'counterpart', origen: { nombre: 'Tía Carmen', telefono: '570 555 0177', lugar: lugar(P.oeste, '45 W Broad St') } });
    const [b1] = await tramos(b.id);
    ok(b.ok && b1.status === 'waiting_counterpart', `espera la hora de la otra persona (${b.ok ? b1.status : b.msg.es})`);
    const lb = await E.nuevoLink(persona, b.numero, 'counterpart');
    await E.verLink(lb.token, 'dispositivo-de-rosa-0002');
    const vd2 = new Date(Date.now() + 3 * 3600_000), vh2 = new Date(vd2.getTime() + 3600_000);
    ok((await E.actuarLink(lb.token, 'dispositivo-de-rosa-0002', { ventana: { desde: vd2.toISOString(), hasta: vh2.toISOString() } })).ok, 'escogió su hora');
    const b1b = (await tramos(b.id))[0];
    ok(b1b.status === 'scheduled' && !!b1b.q, 'el tramo queda programado y cotizado');
    ok((await E.moverTramo({ userId: null, papel: 'system' }, b1.id, 'searching')).ok && (await recorrer(b1.id, indep, uIndep, 'door')).join(' → ') === RUTA, 'recorrido, entregado en la puerta (con su foto)');
    ok(await hecha(b.id) === 'done', 'hecha');

    console.log('\n7. Los otros caminos');
    // No estaba: volver al origen después de 5 minutos y «Devuelto» con su foto.
    const n = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [n1] = await tramos(n.id);
    await abrir(n.id, n1.id);
    await asignar(n1.id, fijo);
    await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'at_pickup');
    await E.pruebaTramo(uFijo, n1.id, 'recogida', await foto(uFijo, { leg: n1.id }));
    await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'picked_up');
    await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'at_dropoff');
    ok(!(await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'returning')).ok, 'volver antes de 5 minutos en la puerta: no');
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [n1.id]);
    // 9w-12i1 · «Nadie recibe» exige también un intento de contacto desde «Llegué» (un mensaje fijo o «Llamar»): aquí, «Nadie abre».
    await X.intento(uFijo, n1.id);
    ok((await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'returning', { nota: 'No abrió nadie' })).ok, 'a los 5 minutos: vuelve al origen');
    ok(!(await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'returned')).ok, '«Devuelto» sin foto: no');
    await E.pruebaTramo(uFijo, n1.id, 'devuelto', await foto(uFijo, { leg: n1.id }));
    ok((await E.moverTramo({ userId: uFijo, papel: 'driver' }, n1.id, 'returned')).ok && await hecha(n.id) === 'done', 'devuelto con su foto; la operación termina');
    // Cancelar la ida de un Mandao con vuelta: la vuelta se cancela y la operación también (cancelada por el sistema).
    const k = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, miLugar: lugar(P.sur, '300 S Church St') });
    const [k1, k2] = await tramos(k.id);
    ok((await E.moverTramo({ userId: pide, papel: 'requester' }, k1.id, 'cancelled', { nota: 'Ya no hace falta' })).ok, 'quien pide cancela la ida');
    ok(await estado(k2.id) === 'cancelled' && await hecha(k.id) === 'cancelled', 'la vuelta se cancela sola y la operación queda cancelada');
    // Soltar un tramo aceptado (con motivo): vuelve a buscar, sin repartidor.
    const t = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [t1] = await tramos(t.id);
    await abrir(t.id, t1.id);
    await asignar(t1.id, fijo);
    ok(!(await E.moverTramo({ userId: uFijo, papel: 'driver' }, t1.id, 'searching')).ok, 'soltarlo sin motivo: no');
    ok((await E.moverTramo({ userId: uFijo, papel: 'driver' }, t1.id, 'searching', { nota: 'Se me pinchó una goma' })).ok
      && (await v1(`select driver_id from delivery_legs where id = $1::bigint`, [t1.id])).driver_id === null, 'con motivo: vuelve a buscar, sin repartidor');
    ok((await v1(`select note from delivery_leg_events where leg_id = $1::bigint order by id desc limit 1`, [t1.id])).note === 'Se me pinchó una goma', 'el motivo queda en su evento');

    console.log('\n8. Nunca un teléfono en lo que sale');
    const vistas = [await E.envioDelNegocio(NEG, d.numero), await E.envioDelNegocio(NEG, c.numero), await E.envioDeQuienPide(pide, s.numero), await E.envioDeQuienPide(pide, b.numero),
      await E.tramoDelRepartidor(uIndep, b1.id), (await E.verLink(lb.token, 'dispositivo-de-rosa-0002')).envio];
    const todo = JSON.stringify(vistas);
    ok(vistas.every(Boolean) && !/555\D?0(142|199|177)|\+1570555|5705550/.test(todo), 'ninguna vista lleva un teléfono (ni de la otra persona, ni del origen)');
    ok(vistas[1].otra.tel === '••42' && vistas[3].otra.tel.startsWith('••'), `de la otra persona, solo «••42»`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} env9w3: ${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
