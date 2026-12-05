// 4 dic (9w-4; plan repartidor-envios-mandao.md §4) · El despacho por tramos de punta a punta, con los archivos REALES (apps/web/lib/repartidor-ofertas.ts
// sobre reparto-envios.ts, reparto-tarifas.ts y cifrado.ts; pruebas/lib/envios-prueba.cjs) y tres repartidores simulados: Fito (fijo de un negocio), Inés
// (independiente) y Dora (LOS DOS: fija del mismo negocio e independiente, dos filas de una persona). Todo en UNA transacción que se deshace al final.
//   1. Un Envío del negocio: la ronda va a su equipo (Fito y la fila fija de Dora, a la vez); Dora acepta y lo lleva hasta «Entregado»; mientras, su
//      fila independiente no recibe nada (uno a la vez por persona).
//   2. Un Mandao con vuelta, con Inés sola en línea: la ida de uno en uno (Inés), entregada; la vuelta se abre sola y es primero para quien llevó la ida.
//   3. Dora como independiente: un Mandao le llega por su fila independiente y lo paga To'Latino (la cotización); el que lo lleva es esa fila.
//   4. La búsqueda que se agota: sin nadie en línea, pasados los minutos de la tarifa, «nadie lo tomó»: el dinero retenido se suelta (9w-2, aquí
//      anotado) y se avisa; quien pidió puede buscar otra vez.
// Avisos y dinero quedan anotados (no salen); la llegada (OSRM) es de mentira y la decide el orden de la base.
// Uso: DATABASE_URL=… node pruebas/e2e/dsp9w4.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { E, D, AVISOS, SUELTOS, retener, conPapeles, suelta, v1, atrasar, NEG, pide, fijo, uFijo, indep, uIndep, uOtroRep, foto, nuevo, tramos, estado, abrir, P, lugar, usuario } = X;
    const negocio = { userId: pide, negocio: NEG }, persona = { userId: pide }, rep = (u) => ({ userId: u, papel: 'driver' });
    const abierta = async (leg) => (await v1(`select id::text, phase from delivery_offers where leg_id = $1::bigint and status = 'open'`, [leg])) ?? null;
    const destinos = async (of) => (await suelta(`select driver_id::text as d, user_id::text as u from delivery_offer_targets where offer_id = $1::bigint order by driver_id`, [of])).rows;
    // De «aceptado» a «Entregado», como lo hace la app del repartidor (9w-7): llegué, foto, recogí, llegué, código, entregado.
    const llevar = async (leg, u) => {
      const p = [];
      // 9w-12i1 · La geocerca (0290): el punto fresco del independiente en el lugar del paso, como lo manda su teléfono.
      const paso = async (a, o) => { if (a === 'at_pickup' || a === 'at_dropoff') await X.enElLugar(u, leg, a === 'at_pickup' ? 'pickup' : 'dropoff'); const r = await E.moverTramo(rep(u), leg, a, o); p.push(r.ok ? r.estado : `✗ ${r.msg.es}`); };
      await paso('at_pickup');
      await E.pruebaTramo(u, leg, 'recogida', await foto(u, { leg: leg }));
      await paso('picked_up', { bolsa: { revisados: 1, total: 1 } });
      await paso('at_dropoff');
      await E.codigoTramo(u, leg, (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [leg])).code);
      await paso('delivered');
      return p.join(' → ');
    };
    const RUTA = 'at_pickup → picked_up → at_dropoff → delivered';

    // Dora: fija de NEG y, además, independiente con papeles (dos filas de una persona).
    const uDora = await usuario('Dora');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
      values ($1, 'hzl', 'Dora Prueba', 'Honda', 'Civic', 'Azul', true, st_setsrid(st_makepoint($2, $3), 4326)::geography)`, [uDora, P.oeste.lng, P.oeste.lat]);
    const doraFija = (await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, accepted_at, online) values ($1, $2, 'Dora Prueba', 'active', now(), true) returning id::text`, [NEG, uDora])).id;
    const doraIndep = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Dora Prueba', 'active') returning id::text`, [uDora])).id;
    await conPapeles(uDora);
    await D.miPunto(uDora, P.oeste);

    console.log('\n1. Un Envío del negocio: la ronda es para su equipo, a la vez');
    const e = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [e1] = await tramos(e.id);
    await E.cotizarTramos(e.id);
    const b = await D.buscarRepartidor(e1.id);
    const oe = await abierta(e1.id);
    ok(b.ok && oe?.phase === 'fijo' && JSON.stringify((await destinos(oe.id)).map((x) => x.d)) === JSON.stringify([fijo, doraFija].sort((a, c) => Number(a) - Number(c))), 'buscar → a Fito y a la fila fija de Dora, a la vez');
    ok(AVISOS.filter((a) => a.tpl === 'drv_oferta_tramo').map((a) => a.u).sort().join() === [uFijo, uDora].sort().join(), 'a los dos les llega el aviso (cuánto, millas y la calle sin número)');
    ok((await D.misOfertasTramo(uDora)).length === 1 && (await D.misOfertasTramo(uFijo)).length === 1, 'los dos la ven en «Mis ofertas»');
    const ac = await D.aceptarTramo(uDora, oe.id);
    ok(ac.ok && ac.tramo === e1.id && (await v1(`select driver_id::text as d from delivery_legs where id = $1::bigint`, [e1.id])).d === doraFija, 'Dora acepta: el tramo es de su fila fija');
    ok((await D.misOfertasTramo(uFijo)).length === 0 && !(await D.aceptarTramo(uFijo, oe.id)).ok, 'Fito ya no la ve y, si toca tarde, «ya la tomó otro»');
    // Mientras Dora lleva el Envío, su fila independiente no recibe (uno a la vez por persona).
    const mo = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [mo1] = await tramos(mo.id);
    await abrir(mo.id, mo1.id); await retener(mo1.id);
    ok(!(await suelta(`select 1 from despacho_candidatos($1::bigint, 'tres') where user_id = $2::uuid`, [mo1.id, uDora])).rows.length, 'mientras lleva el Envío, su fila independiente no es candidata');
    ok((await E.moverTramo({ userId: pide, papel: 'requester' }, mo1.id, 'cancelled')).ok, 'control: ese Mandao se cancela (era solo para mirar)');
    ok(await llevar(e1.id, uDora) === RUTA && await estado(e1.id) === 'delivered', `Dora lo lleva: ${RUTA}`);
    ok((await v1(`select status from operations where id = $1::bigint`, [e.id])).status === 'done', 'la operación queda hecha');

    console.log('\n2. Un Mandao con vuelta, con Inés sola en línea: la ida de uno en uno; la vuelta primero para ella');
    await D.conectar(uOtroRep, false); await D.conectar(uDora, false);
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', vuelta: true, miLugar: lugar(P.sur, '300 S Church St') });
    const [m1, m2] = await tramos(m.id);
    await E.cotizarTramos(m.id); await retener(m1.id);
    const bm = await D.buscarRepartidor(m1.id);
    const om = await abierta(m1.id);
    ok(bm.ok && om?.phase === 'uno' && (await destinos(om.id))[0]?.d === indep, 'la ida: a Inés, de uno en uno');
    const mi = (await D.misOfertasTramo(uIndep))[0];
    ok(mi && mi.pago.de === 'tolatino' && Number.isInteger(mi.pago.cents) && mi.pago.cents > 0 && mi.vuelta.seq === 1 && mi.vuelta.de === 2, `lo que ve: $${(mi?.pago.cents / 100).toFixed(2)} de To'Latino, ida (1 de 2)`);
    ok((await D.aceptarTramo(uIndep, om.id)).ok && await llevar(m1.id, uIndep) === RUTA, `Inés acepta y lleva la ida: ${RUTA}`);
    ok(await estado(m2.id) === 'searching', 'entregada la ida, la vuelta empieza a buscar sola');
    await retener(m2.id);
    // Omar se conecta justo en la recogida de la vuelta; Inés quedó más lejos.
    await D.conectar(uOtroRep, true); await D.miPunto(uOtroRep, P.sur); await D.miPunto(uIndep, P.oeste);
    const cv = (await suelta(`select user_id::text as u, primero, metros from despacho_candidatos($1::bigint, 'uno') order by metros`, [m2.id])).rows;
    ok(cv[0]?.u === uOtroRep && !cv[0].primero && cv.some((x) => x.u === uIndep && x.primero), `Omar está en la recogida de la vuelta (${cv[0]?.metros} m) e Inés más lejos; ella va marcada «primero»`);
    await D.barrerDespacho();
    const ov = await abierta(m2.id);
    ok(ov?.phase === 'uno' && (await destinos(ov.id))[0]?.u === uIndep, 'la vuelta: primero para quien llevó la ida (aunque Omar volvió a conectarse)');
    ok((await D.aceptarTramo(uIndep, ov.id)).ok && await llevar(m2.id, uIndep) === RUTA, 'Inés acepta la vuelta y la lleva');
    ok((await v1(`select status from operations where id = $1::bigint`, [m.id])).status === 'done', 'la operación queda hecha');

    console.log('\n3. Dora como independiente: le llega por su otra fila');
    await D.conectar(uOtroRep, false); await D.conectar(uDora, true); await D.miPunto(uDora, P.oeste); await D.conectar(uIndep, false);
    const d = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.oeste, '15 W Broad St') });
    const [d1] = await tramos(d.id);
    await E.cotizarTramos(d.id); await retener(d1.id);
    await D.buscarRepartidor(d1.id);
    const od = await abierta(d1.id);
    ok(od?.phase === 'uno' && (await destinos(od.id))[0]?.d === doraIndep, 'la oferta va a su fila INDEPENDIENTE (un Mandao no es de ningún negocio)');
    ok((await D.misOfertasTramo(uDora))[0]?.pago.de === 'tolatino', 'y le paga To\'Latino');
    ok((await D.aceptarTramo(uDora, od.id)).ok && (await v1(`select l.driver_id::text as d, o.driver_id::text as od from delivery_legs l join operations o on o.id = l.operation_id where l.id = $1::bigint`, [d1.id])).od === doraIndep,
      'acepta: el tramo y la operación son de su fila independiente');
    ok(await llevar(d1.id, uDora) === RUTA, `y lo lleva: ${RUTA}`);

    console.log('\n4. La búsqueda que se agota: «nadie lo tomó», se suelta el dinero y se puede buscar otra vez');
    await D.conectar(uDora, false);
    const n = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [n1] = await tramos(n.id);
    await E.cotizarTramos(n.id); await retener(n1.id);
    const bn = await D.buscarRepartidor(n1.id);
    ok(bn.ok && bn.oferta === null && await estado(n1.id) === 'searching' && (await v1(`select despacho_fase($1::bigint) as f`, [n1.id])).f === 'espera', 'nadie en línea: busca y espera (sin oferta)');
    SUELTOS.length = 0; AVISOS.length = 0;
    await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [n1.id]);
    await D.barrerDespacho();
    ok(await estado(n1.id) === 'no_driver', 'pasados los minutos de la tarifa: «nadie lo tomó»');
    ok(SUELTOS.includes(n1.id), 'el dinero retenido del tramo se suelta (sinRepartidor de 9w-2)');
    ok(AVISOS.some((a) => a.u === pide && a.tpl === 'env_nadie'), 'quien pidió lo sabe');
    ok((await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and status = 'held'`, [n1.id])).n === 0, 'y ya no queda nada retenido');
    // Buscar otra vez vuelve a retener (9w-2) antes de ofrecerlo a un independiente.
    await D.conectar(uIndep, true); await D.miPunto(uIndep, P.sur); await retener(n1.id);
    const otra = await D.buscarRepartidor(n1.id);
    ok(otra.ok && !!otra.oferta && (await v1(`select count(*)::int as n from delivery_searches where leg_id = $1::bigint`, [n1.id])).n === 2, 'buscar otra vez: una búsqueda nueva y la oferta a quien ya está en línea');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} dsp9w4: ${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
