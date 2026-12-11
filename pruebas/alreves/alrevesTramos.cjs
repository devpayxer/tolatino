// Prueba al revés del bloque 9w-3 (3 dic; decisiones AZ y BA; plan repartidor-envios-mandao.md §2.4 y §8 9w-3): Envíos y Mandao, la operación con
// tramos (0270). Dos partes:
//   A. La BASE (y el servidor) se niegan, en una transacción que se deshace al final (pruebas/lib/envios-prueba.cjs; la base queda como estaba): un paso
//      que no existe, cambiar el estado sin tramo_mover, buscar sin precio, cerrar un tramo sin su prueba (la foto al recoger, el código, la foto al
//      devolver), volver antes de 5 minutos, escribir las horas a mano, tocar un tramo terminado, borrar; atar la cotización dos veces, la misma a dos
//      tramos, la de otro viaje o a mano; el link usado dos veces, en otro dispositivo, vencido, alargado, revocado o guardado en claro; el código
//      equivocado (al quinto se bloquea, y bloqueado no entra ni con el bueno); una foto pública, fuera de privado/e/ o de otra persona; un envío sin
//      aceptar la lista vigente, con el valor declarado de más o con el interruptor apagado; lo pedido editado; un teléfono en lo que sale; leer el
//      envío de otro (persona, negocio o repartidor); la dirección completa antes de aceptar; un fijo con un Mandao; dos tramos a la vez.
//      A8 (revisión de 9w-3): el repartidor elige «en la puerta» para saltarse el código; la calle con su número («123-B», «#45», «N 123»,
//      «Apt 2, 123»); leer un tramo buscando sin ser un repartidor que lo podría tomar; mover un tramo que soltó; cancelar el envío en camino.
//   B. Cada guardián nuevo (tramoConEstadoValido, tramoSoloAQuienPuede, cadaSemanaCruzaMedianoche, telefonoNuncaSale, linkSoloHash, linkVence, linkUnaAccion, envioConProhibidosAceptados,
//      fotoDeEnvioPrivada) y lo que 9w-3 cambió de tarifaSoloInsercion cazan SU defecto sembrado ([guardián] en la salida) y un control que no debe caer;
//      se restaura siempre y los guardianes quedan limpios.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/alreves/alrevesTramos.cjs   (la parte A se salta en la pasada de solo textos)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process'), { createHash } = require('crypto');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const corto = (e) => (e ?? 'pasó').slice(0, 90);

// ── A. La base ──
async function base() {
  if (SOLO_TEXTOS) return;
  if (!ENT.DBURL) { ok(false, 'falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); return; }
  console.log(`base: ${ENT.DB}`);
  let X = null;
  try {
    X = await require('../lib/envios-prueba.cjs').preparar();
    const { E, asignar, v1, suelta, falla, atrasar, NEG, OTRO_NEG, pide, otroUsuario, fijo, uFijo, indep, uIndep, otroRep, uOtroRep, lista, foto, nuevo, tramos, estado, abrir, recorrer, P, lugar, intento, enElLugar } = X;
    const negocio = { userId: pide, negocio: NEG }, persona = { userId: pide };
    const sistema = { userId: null, papel: 'system' }, rep = (u) => ({ userId: u, papel: 'driver' });

    console.log('\nA1. La máquina de estados: solo pasos válidos, por tramo_mover, con lo que exige cada uno');
    const d = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [d1] = await tramos(d.id);
    const pv = await falla(`select tramo_mover($1::bigint, 'delivered', null, 'system')`, [d1.id]);
    ok(/paso inválido \(scheduled → delivered\)/.test(pv ?? ''), `de programado a entregado: «${corto(pv)}»`);
    ok(!(await E.moverTramo(sistema, d1.id, 'at_dropoff')).ok, 'por el servidor tampoco (el sistema no da «llegué»)');
    const sm = await falla(`update delivery_legs set status = 'searching' where id = $1::bigint`, [d1.id]);
    ok(/el estado lo cambia tramo_mover/.test(sm ?? ''), `cambiar el estado sin tramo_mover: «${corto(sm)}»`);
    const sc = await falla(`select tramo_mover($1::bigint, 'searching', null, 'system')`, [d1.id]);
    ok(/sin cotización/.test(sc ?? ''), `buscar repartidor sin precio: «${corto(sc)}»`);
    await abrir(d.id, d1.id);
    await asignar(d1.id, fijo);
    await E.moverTramo(rep(uFijo), d1.id, 'at_pickup');
    const sinFoto = await falla(`select tramo_mover($1::bigint, 'picked_up', $2::uuid, 'driver')`, [d1.id, uFijo]);
    ok(/«Recogí» exige la foto/.test(sinFoto ?? ''), `«Recogí» sin la foto: «${corto(sinFoto)}»`);
    await E.pruebaTramo(uFijo, d1.id, 'recogida', await foto(uFijo, { leg: d1.id }));
    await E.moverTramo(rep(uFijo), d1.id, 'picked_up');
    ok(/paso inválido/.test((await falla(`select tramo_mover($1::bigint, 'cancelled', $2::uuid, 'business', null, 'Ya no')`, [d1.id, pide])) ?? ''), 'con el paquete en la mano ya no se cancela');
    await E.moverTramo(rep(uFijo), d1.id, 'at_dropoff');
    const sinCod = await falla(`select tramo_mover($1::bigint, 'delivered', $2::uuid, 'driver')`, [d1.id, uFijo]);
    ok(/«Entregado» exige el código/.test(sinCod ?? ''), `«Entregado» sin el código: «${corto(sinCod)}»`);
    const pronto = await falla(`select tramo_mover($1::bigint, 'returning', $2::uuid, 'driver')`, [d1.id, uFijo]);
    ok(/5 minutos/.test(pronto ?? ''), `volver al origen antes de 5 minutos: «${corto(pronto)}»`);
    const horas = await falla(`update delivery_legs set at_dropoff_at = now() - interval '1 hour' where id = $1::bigint`, [d1.id]);
    ok(/las horas las pone la base/.test(horas ?? ''), `escribir la hora de «llegué» a mano (para saltarse los 5 minutos): «${corto(horas)}»`);
    const puerta = (await E.modoTramo({ ...negocio, papel: 'business' }, d1.id, 'door')).ok ? null : 'no';
    ok(puerta === null && /«Entregado» exige la foto en la puerta/.test((await falla(`select tramo_mover($1::bigint, 'delivered', $2::uuid, 'driver')`, [d1.id, uFijo])) ?? ''), 'en la puerta, «Entregado» exige la foto');
    await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [d1.id]);
    await intento(uFijo, d1.id);   // 9w-12i1 · «Nadie recibe» exige un intento de contacto desde «Llegué» (rep9w12i1 lo prueba)
    await E.moverTramo(rep(uFijo), d1.id, 'returning', { nota: 'No abrió' });
    const dev = await falla(`select tramo_mover($1::bigint, 'returned', $2::uuid, 'driver')`, [d1.id, uFijo]);
    ok(/«Devuelto» exige la foto/.test(dev ?? ''), `«Devuelto» sin la foto: «${corto(dev)}»`);
    await E.pruebaTramo(uFijo, d1.id, 'devuelto', await foto(uFijo, { leg: d1.id }));
    await E.moverTramo(rep(uFijo), d1.id, 'returned');
    const term = await falla(`select tramo_mover($1::bigint, 'searching', null, 'system')`, [d1.id]);
    ok(/ya terminó/.test(term ?? ''), `un tramo terminado no se mueve: «${corto(term)}»`);
    ok(/ya terminó/.test((await falla(`update delivery_legs set delivery_mode = 'hand' where id = $1::bigint`, [d1.id])) ?? ''), 'ni se edita');
    ok(/nada se borra/.test((await falla(`delete from delivery_legs where id = $1::bigint`, [d1.id])) ?? ''), 'un tramo no se borra');
    ok(/solo de inserción/.test((await falla(`truncate delivery_legs cascade`)) ?? ''), 'ni se vacía la tabla');
    ok(/solo de inserción/.test((await falla(`update delivery_leg_events set note = 'otra cosa' where leg_id = $1::bigint`, [d1.id])) ?? ''), 'la línea de tiempo no se edita');
    ok(/solo de inserción/.test((await falla(`delete from delivery_leg_events where leg_id = $1::bigint`, [d1.id])) ?? ''), 'ni se borra');
    ok(/solo de inserción/.test((await falla(`delete from delivery_leg_proofs where leg_id = $1::bigint`, [d1.id])) ?? ''), 'una prueba no se borra');
    const ev = (await v1(`select count(*)::int as n from delivery_leg_events where leg_id = $1::bigint`, [d1.id])).n;
    ok(ev === 9, `cada paso dejó su evento (${ev}: nacer, buscar, ofrecer, aceptar, llegué, recogí, llegué, volver, devuelto)`);
    // Un fijo con un Mandao; dos tramos a la vez.
    const m = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m1] = await tramos(m.id);
    await abrir(m.id, m1.id);
    const fm = await E.moverTramo(sistema, m1.id, 'accepted', { repartidor: fijo });
    ok(!fm.ok && /un fijo solo lleva los de su negocio/.test((await falla(`select tramo_mover($1::bigint, 'accepted', null, 'system', null, null, null, $2::bigint)`, [m1.id, fijo])) ?? ''), 'un fijo no lleva un Mandao (solo los de su negocio)');
    ok(!(await asignar(m1.id, fijo)).ok, 'ni por el despacho (un fijo no es candidato de un Mandao)');
    await asignar(m1.id, indep);
    const m2 = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    const [m2a] = await tramos(m2.id);
    await abrir(m2.id, m2a.id);
    // 9w-4: el despacho ni se lo ofrece (está ocupado), y aun saltándose la marca de la oferta, la base tiene un tramo en curso por repartidor.
    ok(!(await asignar(m2a.id, indep)).ok, 'un repartidor ocupado no recibe otra oferta');
    ok(/se acepta solo desde su oferta/.test((await falla(`select tramo_mover($1::bigint, 'accepted', null, 'system', null, null, null, $2::bigint)`, [m2a.id, indep])) ?? ''), 'aceptar sin oferta no existe');
    const dos = await falla(`select set_config('tl.despacho_aceptar', '1', true), tramo_mover($1::bigint, 'accepted', null, 'system', null, null, null, $2::bigint)`, [m2a.id, indep]);
    ok(/uno_en_curso|duplicate/.test(dos ?? ''), `un repartidor, un tramo a la vez: «${corto(dos)}»`);
    ok(!(await E.moverTramo(rep(uOtroRep), m1.id, 'at_pickup')).ok, 'otro repartidor no mueve un tramo que no es suyo');
    ok(!(await E.moverTramo({ userId: otroUsuario, papel: 'requester' }, m1.id, 'cancelled', { nota: 'x' })).ok, 'otra persona no cancela un Mandao ajeno');
    // 9w-11s (0277) · Con el repartidor en camino, quien pide un Mandao cancela solo con el cargo de la cancelación ya cobrado (mandao-cliente.ts ›
    // cancelarMandao lo cobra antes; aquí se siembra cobrado, con los triggers apagados, como lo dejaría cobrarAlRepartidor).
    // 9w-12i2 (B5) · Pasados los minutos gratis desde que aceptó, y con el repartidor en la recogida (se acercó): ahí sí cuesta.
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [m1.id]);
    await atrasar(`update driver_profiles p set last_geom = l.pickup, last_point_at = now(), online = true from delivery_legs l where l.id = $1::bigint and p.user_id = $2::uuid`, [m1.id, uIndep]);
    ok((await v1(`select mandao_cancel_cobra($1::bigint) as c`, [m1.id])).c > 0, 'pasados los minutos gratis y acercándose, cancelar cuesta (9w-12i2)');
    ok(!(await E.moverTramo({ userId: pide, papel: 'requester' }, m1.id, 'cancelled', { nota: 'Ya lo recogí yo' })).ok, 'cancelar con el repartidor en camino sin cobrar la cancelación, no (9w-11s)');
    await atrasar(`insert into leg_charges (leg_id, kind, city_id, operation_id, payer_user, quote_id, amount_cents, driver_cents, platform_cents, transfer_group, idem_key, status, pi, driver_user, held_at, captured_at, simulated)
      select l.id, 'cancel', l.city_id, l.operation_id, $2::uuid, l.quote_id, 300, 300, 0, 'leg-' || l.id, 'prueba-cancel-' || l.id, 'captured', 'pi_sim_prueba_cancel_' || l.id, $3::uuid, now(), now(), true
        from delivery_legs l where l.id = $1::bigint`, [m1.id, pide, uIndep]);
    ok(!(await E.moverTramo({ userId: pide, papel: 'requester' }, m1.id, 'cancelled')).ok && (await E.moverTramo({ userId: pide, papel: 'requester' }, m1.id, 'cancelled', { nota: 'Ya lo recogí yo' })).ok,
      'cancelar con el repartidor en camino lleva su motivo');

    console.log('\nA2. La cotización se ata UNA vez, a su tramo');
    const q = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [q1] = await tramos(q.id);
    await E.cotizarTramos(q.id);
    const atada = (await v1(`select quote_id::text as q from delivery_legs where id = $1::bigint`, [q1.id])).q;
    ok(!!atada && (await v1(`select leg_id::text as l from delivery_quotes where id = $1::bigint`, [atada])).l === q1.id, 'la cotización y el tramo quedan atados (delivery_quotes.leg_id)');
    const otra = await falla(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [q1.id, atada]);
    ok(/ya tiene su cotización/.test(otra ?? ''), `atarla otra vez: «${corto(otra)}»`);
    const q2 = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [q2a] = await tramos(q2.id);
    const misma = await falla(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [q2a.id, atada]);
    ok(/no se puede atar/.test(misma ?? ''), `la misma cotización a otro tramo: «${corto(misma)}»`);
    const lejos = (await X.T.cotizar({ ciudad: 'hzl', tipo: 'envio', recogida: P.oeste, entrega: P.centro }));
    const deOtro = await falla(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [q2a.id, lejos.ok ? lejos.cot.id : 0]);
    ok(/de otro viaje/.test(deOtro ?? ''), `la cotización de otro viaje: «${corto(deOtro)}»`);
    const mandao = (await X.T.cotizar({ ciudad: 'hzl', tipo: 'mandao', recogida: P.centro, entrega: P.norte }));
    ok(/de otro tipo/.test((await falla(`select tramo_atar_cotizacion($1::bigint, $2::bigint)`, [q2a.id, mandao.ok ? mandao.cot.id : 0])) ?? ''), 'la de un Mandao en un Envío no');
    ok(/solo de inserción/.test((await falla(`update delivery_quotes set leg_id = $2::bigint where id = $1::bigint`, [atada, q2a.id])) ?? ''), 'cambiarle el tramo a mano: no (0268)');
    ok(/se ata una vez/.test((await falla(`update delivery_legs set quote_id = $2::bigint where id = $1::bigint`, [q2a.id, lejos.ok ? lejos.cot.id : 0])) ?? ''), 'ponerle la cotización al tramo a mano: no');

    console.log('\nA3. El link: solo su hash, un dispositivo, una acción, vence');
    const c = await nuevo(negocio, { tipo: 'collect', paga: 'counterpart', direccionLaPone: 'counterpart', otra: { nombre: 'Luis Pérez', telefono: '570 555 0142' } });
    const L1 = await E.nuevoLink(negocio, c.numero, 'counterpart');
    const h1 = createHash('sha256').update(L1.ok ? L1.token : '').digest('hex');
    const fila = await v1(`select token_hash, (select count(*)::int from shipment_links where token_hash = $1) as claro from shipment_links where operation_id = $2::bigint`, [L1.ok ? L1.token : '', c.id]);
    ok(L1.ok && fila.token_hash === h1 && fila.claro === 0, 'la base guarda el sha256 del token, nunca el token');
    const cols = (await v1(`select string_agg(column_name, ',') as c from information_schema.columns where table_name = 'shipment_links' and column_name ~ 'token'`)).c;
    ok(cols === 'token_hash', `ninguna columna guarda el token (${cols})`);
    ok(!(await E.nuevoLink({ userId: otroUsuario, negocio: OTRO_NEG }, c.numero, 'counterpart')).ok, 'otro negocio no saca el link de un envío ajeno');
    ok((await E.verLink(L1.token, 'dispositivo-de-luis-0001')).ok, 'el primer dispositivo lo abre');
    ok(!(await E.verLink(L1.token, 'dispositivo-de-otro-9999')).ok && !(await E.actuarLink(L1.token, 'dispositivo-de-otro-9999', { lugar: lugar(P.oeste) })).ok, 'otro dispositivo ni lo abre ni actúa');
    ok((await E.actuarLink(L1.token, 'dispositivo-de-luis-0001', { lugar: lugar(P.oeste, '45 W Broad St') })).ok, 'pone su dirección (una vez)');
    const dos2 = await E.actuarLink(L1.token, 'dispositivo-de-luis-0001', { lugar: lugar(P.centro, '1 Otra Calle') });
    ok(!dos2.ok && /ya no sirve/.test(dos2.msg.es), `la segunda acción: «${dos2.ok ? 'pasó' : dos2.msg.es}»`);
    const dirDespues = (await v1(`select street from shipment_parties where operation_id = $1::bigint and role = 'counterpart'`, [c.id])).street;
    ok(dirDespues === '45 W Broad St', 'la dirección es la de la primera vez');
    ok(/la acción ya se hizo/.test((await falla(`select link_actuar($1, $2, 'confirm')`, [h1, (await v1(`select device_hash from shipment_links where token_hash = $1`, [h1])).device_hash])) ?? ''), 'ni por la base');
    ok(/no se alarga/.test((await falla(`update shipment_links set expires_at = expires_at + interval '1 day' where token_hash = $1`, [h1])) ?? ''), 'el vencimiento no se alarga');
    ok(/está atado a otro dispositivo/.test((await falla(`update shipment_links set device_hash = $2 where token_hash = $1`, [h1, 'a'.repeat(64)])) ?? ''), 'ni se cambia el dispositivo');
    ok(/nada se borra/.test((await falla(`delete from shipment_links where token_hash = $1`, [h1])) ?? ''), 'ni se borra (se revoca)');
    ok(/7 días/.test((await falla(`insert into shipment_links (operation_id, city_id, role, token_hash, expires_at) values ($1::bigint, 'hzl', 'follow', $2, now() + interval '30 days')`, [c.id, 'b'.repeat(64)])) ?? ''), 'un link de 30 días no nace');
    // Vencido (el tiempo en UNA transacción no corre: se mueve la hora guardada con los triggers apagados, solo aquí).
    const L2 = await E.nuevoLink(negocio, c.numero, 'follow');
    await E.verLink(L2.token, 'dispositivo-de-ana-0003');
    await atrasar(`update shipment_links set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where token_hash = $1`, [createHash('sha256').update(L2.token).digest('hex')]);
    ok(!(await E.verLink(L2.token, 'dispositivo-de-ana-0003')).ok, 'vencido no abre (ni en su dispositivo)');
    // Revocado: un link nuevo de la otra persona revoca el anterior.
    const b = await nuevo(persona, { ciudad: 'hzl', tipo: 'between', cuando: 'counterpart', origen: { nombre: 'Tía Carmen', telefono: '570 555 0177', lugar: lugar(P.oeste, '45 W Broad St') } });
    const Lb1 = await E.nuevoLink(persona, b.numero, 'counterpart'), Lb2 = await E.nuevoLink(persona, b.numero, 'counterpart');
    ok(Lb1.ok && Lb2.ok && !(await E.verLink(Lb1.token, 'dispositivo-de-rosa-0002')).ok && (await E.verLink(Lb2.token, 'dispositivo-de-rosa-0002')).ok, 'un link nuevo revoca el anterior (el viejo ya no abre)');
    ok((await E.revocarLink(persona, b.numero, 'counterpart')).ok && !(await E.verLink(Lb2.token, 'dispositivo-de-rosa-0002')).ok, 'revocado no abre');
    const Lf = await E.nuevoLink(persona, b.numero, 'follow');
    await E.verLink(Lf.token, 'dispositivo-de-tio-0004');
    ok(!(await E.actuarLink(Lf.token, 'dispositivo-de-tio-0004', { lugar: lugar(P.centro) })).ok, '«Compartir» solo sigue: no actúa');
    ok(!(await E.verLink('x'.repeat(22), 'dispositivo-de-tio-0004')).ok && !(await E.verLink('corto', 'dispositivo-de-tio-0004')).ok, 'un token inventado no abre');

    console.log('\nA4. El código de quien recibe: lo ve solo quien recibe; al quinto equivocado se bloquea');
    const k = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [k1] = await tramos(k.id);
    const Lk = await E.nuevoLink(negocio, k.numero, 'counterpart');
    await abrir(k.id, k1.id);
    await asignar(k1.id, fijo);
    const codigo = (await v1(`select code from delivery_leg_codes where leg_id = $1::bigint`, [k1.id])).code;
    const vr = await E.tramoDelRepartidor(uFijo, k1.id), vn = await E.envioDelNegocio(NEG, k.numero), vk = await E.verLink(Lk.token, 'dispositivo-de-rosa-0005');
    ok(vr && !('codigo' in vr) && !JSON.stringify(vr).includes(`"${codigo}"`), 'el repartidor nunca recibe el código');
    ok(vn && vn.tramos[0].codigo === null, 'el negocio (manda) no lo ve: no recibe');
    ok(vk.ok && vk.envio.tramos[0].codigo === codigo, 'la otra persona (recibe) lo ve en su link');
    await E.moverTramo(rep(uFijo), k1.id, 'at_pickup');
    ok(/no va en el estado/.test((await falla(`insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, driver_id, actor_id) values ($1::bigint, $2::bigint, 'hzl', 'codigo', $3::bigint, $4::uuid)`, [k1.id, k.id, fijo, uFijo])) ?? ''), 'la prueba del código no se escribe a mano (ni en otro estado)');
    await E.pruebaTramo(uFijo, k1.id, 'recogida', await foto(uFijo, { leg: k1.id }));
    await E.moverTramo(rep(uFijo), k1.id, 'picked_up');
    await E.moverTramo(rep(uFijo), k1.id, 'at_dropoff');
    ok(/no se verificó/.test((await falla(`insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, driver_id, actor_id) values ($1::bigint, $2::bigint, 'hzl', 'codigo', $3::bigint, $4::uuid)`, [k1.id, k.id, fijo, uFijo])) ?? ''), 'ni en la puerta sin verificarlo');
    const malo = codigo === '0000' ? '1111' : '0000';
    ok(!(await E.codigoTramo(uOtroRep, k1.id, codigo)).ok, 'otro repartidor no escribe el código de un tramo ajeno');
    const intentos = [];
    for (let i = 0; i < 5; i++) { const r = await E.codigoTramo(uFijo, k1.id, malo); intentos.push(r.ok ? 'ok' : r.bloqueado ? 'bloqueado' : 'mal'); }
    ok(intentos.join(',') === 'mal,mal,mal,mal,bloqueado', `cinco equivocados: ${intentos.join(', ')}`);
    const bueno = await E.codigoTramo(uFijo, k1.id, codigo);
    // COD (c98d8cdf) · El mensaje dice el estado y el camino: «Problema» para que el equipo lo revise (lo abre una vez desde el Super Admin).
    ok(!bueno.ok && bueno.bloqueado && /se bloqueó/.test(bueno.msg.es) && /«Problema».*nuestro equipo lo revise/.test(bueno.msg.es) && /locked/.test(bueno.msg.en) && /our team/.test(bueno.msg.en), `bloqueado, ni con el bueno (lo revisa el equipo desde «Problema»: «${bueno.msg?.es}»)`);
    ok(/bloqueado|intentos/.test((await falla(`update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = $1::bigint`, [k1.id])) ?? ''), 'el bloqueo no se quita a mano');
    ok(/el código no cambia/.test((await falla(`update delivery_leg_codes set code = '1234' where leg_id = $1::bigint`, [k1.id])) ?? ''), 'el código no cambia');
    ok(/«Entregado» exige el código/.test((await falla(`select tramo_mover($1::bigint, 'delivered', $2::uuid, 'driver')`, [k1.id, uFijo])) ?? ''), 'y sin código no se entrega');

    console.log('\nA5. Las fotos de un envío son privadas');
    const f = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    const [f1] = await tramos(f.id);
    await abrir(f.id, f1.id);
    // El fijo sigue con el tramo bloqueado de A4 (uno a la vez): este lo lleva el independiente de la ciudad.
    // 9w-4: un Envío de un negocio con equipo va a independientes solo si el negocio lo eligió (delivery_settings.fallback) y con el dinero retenido.
    ok(!(await asignar(f1.id, indep)).ok, 'un Envío de un negocio con equipo no va a un independiente si el negocio no lo eligió');
    await suelta(`update delivery_settings set fallback = 'independent' where business_id = $1`, [NEG]);
    ok((await asignar(f1.id, indep)).ok, 'control: con «a independientes» elegido, un independiente de la ciudad acepta un Envío');
    await enElLugar(uIndep, f1.id, 'pickup'); await E.moverTramo(rep(uIndep), f1.id, 'at_pickup');
    for (const [forma, o] of [['pública', { privada: false }], ['fuera de privado/e/', { url: 'n/foto-publica.jpg' }], ['de otra cosa (no de una entrega)', { kind: 'post' }]]) {
      const id = await foto(uIndep, { ...o, leg: f1.id });
      const e = await falla(`insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, media_id, driver_id, actor_id) values ($1::bigint, $2::bigint, 'hzl', 'recogida', $3::uuid, $4::bigint, $5::uuid)`, [f1.id, f.id, id, indep, uIndep]);
      ok(/la foto es privada/.test(e ?? ''), `una foto ${forma} como prueba: «${corto(e)}»`);
    }
    ok(/la foto es privada/.test((await falla(`insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, media_id, driver_id, actor_id) values ($1::bigint, $2::bigint, 'hzl', 'recogida', $3::uuid, $4::bigint, $5::uuid)`, [f1.id, f.id, await foto(uOtroRep, { leg: f1.id }), indep, uIndep])) ?? ''), 'ni la foto que subió otra persona');
    ok(!(await E.pruebaTramo(uOtroRep, f1.id, 'recogida', await foto(uOtroRep, { leg: f1.id }))).ok, 'otro repartidor no sube la prueba de un tramo ajeno');
    // 9w-4 (0271): la foto es de ESE envío, tomada en este viaje y una sola vez.
    const noSirve = (r) => !r.ok && /no sirve/.test(r.msg.es) && /won't work/.test(r.msg.en);
    ok(noSirve(await E.pruebaTramo(uIndep, f1.id, 'recogida', await foto(uIndep, { op: '1' }))), 'la foto de otro envío no prueba este (ES/EN)');
    ok(noSirve(await E.pruebaTramo(uIndep, f1.id, 'recogida', await foto(uIndep, { leg: f1.id, antes: '1 hour' }))), 'ni una vieja de la galería (tomada antes de aceptar el tramo)');
    const buena = await foto(uIndep, { leg: f1.id });
    ok((await E.pruebaTramo(uIndep, f1.id, 'recogida', buena)).ok, 'control: la de este envío, tomada ahora, sí');
    await E.moverTramo(rep(uIndep), f1.id, 'picked_up', { bolsa: { revisados: 3, total: 3 } });
    await enElLugar(uIndep, f1.id, 'dropoff'); await E.moverTramo(rep(uIndep), f1.id, 'at_dropoff');
    ok(noSirve(await E.pruebaTramo(uIndep, f1.id, 'puerta', buena)), 'una foto no prueba dos pasos');
    // Dos a la vez (sin el trigger, que no ve la otra aún): el índice único deja una.
    // (atrasar no sirve aquí: su «finally» corre en la transacción ya abortada y tapa el error; el savepoint va a mano)
    await X.C.query('savepoint dos_a_la_vez'); await X.C.query('set local session_replication_role = replica');
    const aLaVez = await X.C.query(`insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, media_id, driver_id, actor_id) values ($1::bigint, $2::bigint, 'hzl', 'puerta', $3::uuid, $4::bigint, $5::uuid)`,
      [f1.id, f.id, buena, indep, uIndep]).then(() => null, (e) => String(e.message));
    await X.C.query('rollback to savepoint dos_a_la_vez'); await X.C.query('set local session_replication_role = origin');
    ok(/delivery_leg_proofs_una_foto/.test(aLaVez ?? ''), `y si dos llegan a la vez, el índice único deja una («${corto(aLaVez)}»)`);
    const sPub = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: await foto(pide, { privada: false }), miLugar: lugar(P.sur, '300 S Church St') });
    ok(!sPub.ok && /foto/.test(sPub.msg.es), `un Mandao «Mandar algo» con la foto pública no nace: «${sPub.ok ? 'nació' : sPub.msg.es}»`);
    const sAjena = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: await foto(otroUsuario), miLugar: lugar(P.sur, '300 S Church St') });
    ok(!sAjena.ok, 'ni con la foto de otra persona');
    const sSin = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', miLugar: lugar(P.sur, '300 S Church St') });
    ok(!sSin.ok && /foto/.test(sSin.msg.es), 'ni sin foto');

    console.log('\nA6. Prohibidos, valor declarado e interruptor: en la base, aunque el servidor se los salte');
    const sinAcepto = await nuevo(negocio, { tipo: 'deliver', paga: 'business', acepto: false });
    ok(!sinAcepto.ok && /Acepta la lista/.test(sinAcepto.msg.es) && /Accept the list/.test(sinAcepto.msg.en), 'sin «Acepto»: no nace (ES/EN)');
    const deMas = await nuevo(negocio, { tipo: 'deliver', paga: 'business', valorCents: 10001 });
    ok(!deMas.ok && /\$100/.test(deMas.msg.es), `valor declarado de $100.01: «${deMas.ok ? 'nació' : deMas.msg.es}»`);
    // Una versión nueva de la lista (más estricta): la vieja ya no vale y el tope nuevo manda.
    const v2 = (await v1(`insert into shipment_prohibited_lists (items, declared_max_cents, reason) values ('[{"k":"efectivo","es":"Dinero en efectivo","en":"Cash"}]', 5000, 'Prueba al revés: versión 2') returning id::text`)).id;
    const vieja = await nuevo(negocio, { tipo: 'deliver', paga: 'business' });
    ok(!vieja.ok && /cambió/.test(vieja.msg.es), `con la lista vieja: «${vieja.ok ? 'nació' : vieja.msg.es}»`);
    const tope = await nuevo(negocio, { tipo: 'deliver', paga: 'business', lista: v2, valorCents: 6000 });
    ok(!tope.ok && /\$50/.test(tope.msg.es), `el tope de la versión nueva ($50): «${tope.ok ? 'nació' : tope.msg.es}»`);
    ok((await nuevo(negocio, { tipo: 'deliver', paga: 'business', lista: v2, valorCents: 5000 })).ok, 'control: con la lista nueva y $50, nace');
    // Por la base, sin el servidor: copiar un envío que nació y cambiarle la lista o el valor.
    const OP = async () => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, pay_mode, is_test, client_key) values ('E-' || nextval('shipment_seq'), 'shipment', 'hzl', $1, $2, 'confirmed', 'app', true, gen_random_uuid()) returning id::text`, [NEG, pide])).id;
    const INS = (op, listaId, valor) => falla(`insert into shipments (operation_id, city_id, service, requested_by, business_id, type, what, category, size, declared_cents, when_mode, payer, address_by, prohibited_list_id, prohibited_accepted_at)
      values ($1::bigint, 'hzl', 'envio', $2, $3, 'deliver', 'Una caja', 'otro', 'box', $5, 'asap', 'business', 'requester', $4::bigint, now() - interval '1 year')`, [op, pide, NEG, listaId, valor]);
    ok(/sin aceptar la lista de prohibidos vigente/.test((await INS(await OP(), lista, 0)) ?? ''), 'por la base: con la lista vieja no entra');
    ok(/valor declarado de más/.test((await INS(await OP(), v2, 6000)) ?? ''), 'por la base: por encima del tope de la lista vigente no entra');
    ok(/declared_cents|valor declarado de más/.test((await INS(await OP(), v2, 20000)) ?? ''), 'por la base: más de $100 nunca');
    ok(/declared_max_cents/.test((await falla(`insert into shipment_prohibited_lists (items, declared_max_cents, reason) values ('[{"k":"x"}]', 20000, 'Prueba al revés: $200')`)) ?? ''), 'ni una lista con tope de más de $100');
    ok(/solo de inserción/.test((await falla(`update shipment_prohibited_lists set declared_max_cents = 10000 where id = $1::bigint`, [v2])) ?? ''), 'la lista no se edita');
    ok(/lo pedido no se edita/.test((await falla(`update shipments set declared_cents = 5000 where operation_id = $1::bigint`, [q.id])) ?? ''), 'lo pedido no se edita');
    ok(/lo pedido no se edita/.test((await falla(`update shipments set prohibited_accepted_at = now() - interval '1 day' where operation_id = $1::bigint`, [q.id])) ?? ''), 'ni la hora de la aceptación');
    ok(/nada se borra/.test((await falla(`delete from shipments where operation_id = $1::bigint`, [q.id])) ?? ''), 'un envío no se borra');
    await suelta(`update feature_flags set enabled = false where key = 'reparto.envios'`);
    const apagado = await nuevo(negocio, { tipo: 'deliver', paga: 'business', lista: v2 });
    ok(!apagado.ok && /todavía no está disponible/.test(apagado.msg.es), `con reparto.envios apagado: «${apagado.ok ? 'nació' : apagado.msg.es}»`);
    ok(/apagado en esta ciudad/.test((await INS(await OP(), v2, 0)) ?? ''), 'ni por la base');
    await suelta(`update feature_flags set enabled = true, scope = 'city', cities = '{abe}' where key = 'reparto.envios'`);
    ok(!(await nuevo(negocio, { tipo: 'deliver', paga: 'business', lista: v2 })).ok, 'encendido solo en otra ciudad: en Hazleton no');
    await suelta(`update feature_flags set enabled = true, scope = 'all' where key = 'reparto.envios'`);
    ok((await v1(`select enabled from feature_flags where key = 'reparto.mandao'`)).enabled === true, 'control: el de Mandao es otro interruptor');

    console.log('\nA7. Nadie ve lo que no le toca; nunca un teléfono');
    const s = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: await foto(pide), miLugar: lugar(P.sur, '300 S Church St'), lista: v2,
      otra: { nombre: 'Rosa María Gómez', telefono: '570 555 0123', lugar: lugar(P.norte, '77 N Laurel St') } });
    const [s1] = await tramos(s.id);
    const enc = await v1(`select phone_enc, phone_hash, phone_last2 from shipment_parties where operation_id = $1::bigint and role = 'counterpart'`, [s.id]);
    ok(s.ok && enc.phone_last2 === '23' && !enc.phone_enc.toString('latin1').includes('5550123') && /^[a-f0-9]{64}$/.test(enc.phone_hash), 'el teléfono se guarda cifrado (ni en claro ni en la huella)');
    ok(X.CIF.descifrar(enc.phone_enc) === '+15705550123', 'control: el cifrado se abre con la llave (para los avisos, 9w-11)');
    ok((await E.envioDeQuienPide(otroUsuario, s.numero)) === null, 'otra persona no ve el Mandao (null: como si no existiera)');
    ok((await E.envioDelNegocio(NEG, s.numero)) === null && (await E.envioDelNegocio(OTRO_NEG, d.numero)) === null, 'un negocio no ve un Mandao ni el Envío de otro negocio');
    const mio = await E.envioDeQuienPide(pide, s.numero);
    ok(mio && mio.otra.tel === '••23' && mio.otra.nombre === 'Rosa M.' && !JSON.stringify(mio).includes('0123'), `quien pide ve «${mio?.otra.nombre}» y «${mio?.otra.tel}», nunca el número`);
    await abrir(s.id, s1.id);
    // 9w-12b · Lo de antes de aceptar sale de SU oferta (misOfertasTramo, lista blanca): la calle sin número. tramoDelRepartidor no da un tramo que no es suyo.
    // Quien mira: un independiente libre (uIndep lleva el Envío f1), en línea, con papeles y su punto.
    const uVe = await X.usuario('Vera');
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
      values ($1, 'hzl', 'Vera Prueba', 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($2, $3), 4326)::geography)`, [uVe, P.sur.lng, P.sur.lat]);
    const ve = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Vera Prueba', 'active') returning id::text`, [uVe])).id;
    await X.conPapeles(uVe); await X.punto(uVe, P.sur);
    const verOferta = async (leg) => {
      await X.retener(leg);
      const of = await X.D.reasignarTramo(X.STAFF, leg, 'Prueba: ver la oferta', ve);
      const v = of.ok ? (await X.D.misOfertasTramo(uVe)).find((o) => o.tramo === String(leg)) ?? null : null;
      const sola = await E.tramoDelRepartidor(uVe, leg);
      if (of.ok) await X.D.rechazarTramo(uVe, of.oferta, 'Prueba: solo mirar');
      return { v, sola, of };
    };
    const { v: antes, sola: antesSola, of: ofS } = await verOferta(s1.id);
    ok(antes && antes.recogida === 'S Church St' && antes.entrega === 'N Laurel St' && antes.millas !== undefined,
      `antes de aceptar, el repartidor ve en su oferta la calle sin el número (${antes?.recogida ?? (ofS.ok ? '—' : ofS.msg.es)}, ${antes?.entrega}) y las millas, no la dirección`);
    ok(antesSola === null, 'con la oferta abierta, tramoDelRepartidor no le da el tramo (todavía no es suyo)');
    await asignar(s1.id, otroRep);
    ok((await E.tramoDelRepartidor(uIndep, s1.id)) === null, 'aceptado por otro: los demás ya no lo ven');
    const suyo = await E.tramoDelRepartidor(uOtroRep, s1.id);
    ok(suyo && suyo.entrega.completa?.calle === '77 N Laurel St' && suyo.entrega.completa?.apto === '2B', 'quien lo aceptó ve la dirección completa (el tramo en curso)');
    ok(!/0123|555/.test(JSON.stringify(suyo)) && !('codigo' in suyo), 'sin teléfono ni código');
    const Ls = await E.nuevoLink(persona, s.numero, 'counterpart');
    const vs = await E.verLink(Ls.token, 'dispositivo-de-rosa-0006');
    // 9w-12l1 (C-6; plan §5.2-5.3) · El link de la otra persona ya no enseña la dirección de quien manda, ni la calle sin número: solo quién es y su nombre corto.
    ok(vs.ok && vs.envio.tramos[0].recogida.completa === null && vs.envio.tramos[0].recogida.calle === null && !!vs.envio.tramos[0].recogida.nombre && !vs.envio.soyQuienPaga && vs.envio.tramos[0].precioCents === null,
      'en el link de la otra persona: de quien manda, solo su nombre corto (ni la calle), y sin precio (paga quien pide)');
    ok(vs.ok && vs.envio.tramos[0].repartidor?.nombre === 'Omar P.' && vs.envio.tramos[0].entrega.completa?.calle === '77 N Laurel St', 've al repartidor (nombre corto, tramo en curso) y SU dirección');
    const todo = JSON.stringify([mio, antes, suyo, vs.ok ? vs.envio : null, await E.envioAdmin({ puede: () => true, cities: [] }, s.numero)]);
    ok(!/5705550123|570\D?555\D?0123|\+1570/.test(todo), 'ninguna vista (quien pide, repartidor, link, Super Admin) lleva el teléfono');
    ok((await E.envioAdmin({ puede: () => false, cities: [] }, s.numero)) === null && (await E.envioAdmin({ puede: () => true, cities: ['abe'] }, s.numero)) === null, 'el Super Admin, con permiso de Transacciones y en su ciudad');
    const igual = await nuevo(persona, { ciudad: 'hzl', tipo: 'between', lista: v2, origen: { nombre: 'Tía Carmen', telefono: '570 555 0177', lugar: lugar(P.norte, '1 Mismo Lugar') } });
    ok(!igual.ok && /mismo lugar/.test(igual.msg.es), `«De una persona a otra» al mismo lugar: «${igual.ok ? 'nació' : igual.msg.es}»`);
    const rp = await E.repetirCadaSemana(pide, s.numero);
    ok(!rp.ok && /programado/.test(rp.msg.es), '«cada semana» solo de un Mandao programado');

    console.log('\nA8. Lo que cazó la revisión de 9w-3 (Fable)');
    // 1. El repartidor no elige «en la puerta» para saltarse el código (el de A4 está bloqueado tras 5 equivocados).
    await E.pruebaTramo(uFijo, k1.id, 'puerta', await foto(uFijo, { leg: k1.id }));
    const sinCodigo = await E.moverTramo(rep(uFijo), k1.id, 'delivered', { modo: 'door' });
    ok(!sinCodigo.ok && /forma de entrega/.test(sinCodigo.msg.es) && /delivery method/.test(sinCodigo.msg.en), `el repartidor pide «en la puerta» con el código bloqueado: «${sinCodigo.ok ? 'entregado' : sinCodigo.msg.es}»`);
    const sinCodigoBase = await falla(`select tramo_mover($1::bigint, 'delivered', $2::uuid, 'driver', null, null, null, null, 'door')`, [k1.id, uFijo]);
    ok(/el modo de entrega lo elige/.test(sinCodigoBase ?? ''), `en la base tampoco: «${corto(sinCodigoBase)}»`);
    ok(/el modo de entrega lo elige/.test((await falla(`select tramo_modo($1::bigint, 'door', null, 'system')`, [k1.id])) ?? ''), 'ni el sistema elige el modo');
    ok(/el modo de entrega lo elige/.test((await falla(`update delivery_legs set delivery_mode = 'door' where id = $1::bigint`, [k1.id])) ?? ''), 'ni a mano');
    ok(!(await E.modoTramo(rep(uFijo), k1.id, 'door')).ok && await estado(k1.id) === 'at_dropoff', 'ni por modoTramo; el tramo sigue en la entrega, sin entregar');
    ok((await E.modoTramo({ ...negocio, papel: 'business' }, k1.id, 'door')).ok && (await E.modoTramo({ ...negocio, papel: 'business' }, k1.id, 'hand')).ok,
      'control: el negocio (quien pide) sí elige la forma de entrega');
    // 2. La calle sin número: fuera todo pedazo con un dígito; si no queda calle, nada.
    const calles = [['123-B Main St', 'Main St'], ['#45 Oak St', 'Oak St'], ['N 123 Main St', 'N Main St'], ['Apt 2, 123 Main', 'Main'], ['12345', null], ['Apt 4B', null]];
    const vistas = (await suelta(`select calle_sin_numero(x) as c from unnest($1::text[]) with ordinality t(x, n) order by n`, [calles.map((c) => c[0])])).rows.map((r) => r.c);
    for (const [i, [de, a]] of calles.entries()) ok(vistas[i] === a, `«${de}» → ${vistas[i] === null ? 'nada' : `«${vistas[i]}»`}`);
    const mc = await nuevo(persona, { ciudad: 'hzl', tipo: 'send', fotoId: await foto(pide), miLugar: lugar(P.sur, '123-B Main St'), lista: v2,
      otra: { nombre: 'Rosa Gómez', telefono: '570 555 0131', lugar: lugar(P.norte, 'Apt 2, 123 Main') } });
    const [mc1] = await tramos(mc.id);
    await abrir(mc.id, mc1.id);
    const { v: vm } = await verOferta(mc1.id);
    ok(vm && vm.recogida === 'Main St' && vm.entrega === 'Main' && !/123/.test(JSON.stringify([vm.recogida, vm.entrega])), `el repartidor antes de aceptar (su oferta): «${vm?.recogida}», «${vm?.entrega}» (sin 123)`);
    const vml = await E.verLink((await E.nuevoLink(persona, mc.numero, 'counterpart')).token, 'dispositivo-de-rosa-0008');
    ok(vml.ok && vml.envio.tramos[0].recogida.calle === null && !/123|Main/.test(JSON.stringify(vml.envio.tramos[0].recogida)), 'el link de la otra persona: de quien manda, ni la calle (9w-12l1, C-6) ni el 123');
    // 3. tramoDelRepartidor (9w-12b): solo el tramo de esa persona; uno buscando no lo lee nadie (lo de antes de aceptar es su oferta).
    ok((await E.tramoDelRepartidor(otroUsuario, mc1.id)) === null, 'alguien que no es repartidor no lee un tramo buscando (null)');
    ok((await E.tramoDelRepartidor(uFijo, mc1.id)) === null, 'un fijo de un negocio no lee un Mandao buscando');
    const perfil = (u, n) => suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
      values ($1, 'hzl', $2, 'Toyota', 'Corolla', 'Gris', true, st_setsrid(st_makepoint($3, $4), 4326)::geography)`, [u, n, P.sur.lng, P.sur.lat]);
    const uPausa = await X.usuario('Paco');
    await perfil(uPausa, 'Paco Prueba');
    await suelta(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Paco Prueba', 'removed')`, [uPausa]);
    ok((await E.tramoDelRepartidor(uPausa, mc1.id)) === null, 'un independiente dado de baja tampoco');
    ok((await E.tramoDelRepartidor(uIndep, mc1.id)) === null, 'ni un independiente activo de la ciudad (antes lo leía: 9w-12b)');
    // 4. La base ata al repartidor con su tramo: el que lo soltó no lo mueve si otro lo tomó en medio.
    const uNuevo = await X.usuario('Tito');
    await perfil(uNuevo, 'Tito Prueba');
    const nuevoRep = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Tito Prueba', 'active') returning id::text`, [uNuevo])).id;
    await X.conPapeles(uNuevo);
    ok((await E.moverTramo(rep(uOtroRep), s1.id, 'searching', { nota: 'Se me pinchó una goma' })).ok, 'control: el repartidor suelta el tramo con su motivo');
    ok((await asignar(s1.id, nuevoRep)).ok, 'otro lo toma');
    const ajeno = await falla(`select tramo_mover($1::bigint, 'at_pickup', $2::uuid, 'driver')`, [s1.id, uOtroRep]);
    ok(/ese viaje no es tuyo/.test(ajeno ?? ''), `el que lo soltó lo mueve en la base: «${corto(ajeno)}»`);
    ok(/ese viaje no es tuyo/.test((await falla(`select tramo_mover($1::bigint, 'accepted', $2::uuid, 'driver', null, null, null, $3::bigint)`, [mc1.id, uOtroRep, nuevoRep])) ?? ''),
      'ni acepta a nombre de otro repartidor');
    // 8. El repartidor no cancela el envío entero: lo suelta; solo al recoger se niega (plan §3.8), con su motivo.
    const cancela = await E.moverTramo(rep(uNuevo), s1.id, 'cancelled', { nota: 'Ya no quiero' });
    ok(!cancela.ok && /suéltalo/.test(cancela.msg.es), `el repartidor cancela el envío en camino: «${cancela.ok ? 'cancelado' : cancela.msg.es}»`);
    const cancelaBase = await falla(`select tramo_mover($1::bigint, 'cancelled', $2::uuid, 'driver', null, 'Ya no quiero')`, [s1.id, uNuevo]);
    ok(/solo se niega al recoger/.test(cancelaBase ?? ''), `en la base tampoco: «${corto(cancelaBase)}»`);
    ok(await estado(s1.id) === 'accepted', 'el tramo sigue aceptado');
    await enElLugar(uNuevo, s1.id, 'pickup'); await E.moverTramo(rep(uNuevo), s1.id, 'at_pickup');
    ok((await E.moverTramo(rep(uNuevo), s1.id, 'cancelled', { nota: 'Es algo prohibido' })).ok, 'control: al recoger se niega (algo prohibido), con su motivo');
    // «Repetir cada semana» con la ventana que cruza la medianoche (23:00–00:30 en Hazleton): se guarda (antes, el check la rechazaba).
    const noche = (await v1(`select ((current_date + 2) + time '23:00') at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`)).d;
    const mn = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', cuando: 'later', ventana: { desde: new Date(noche).toISOString(), hasta: new Date(new Date(noche).getTime() + 90 * 60_000).toISOString() },
      miLugar: lugar(P.sur, '300 S Church St'), lista: v2 });
    const rn = mn.ok ? await E.repetirCadaSemana(pide, mn.numero) : { ok: false, msg: mn.msg };
    const vn8 = rn.ok ? await v1(`select to_char(window_start, 'HH24:MI') || '-' || to_char(window_end, 'HH24:MI') as v from mandao_recurrences where id = $1::bigint`, [rn.id]) : null;
    ok(rn.ok && vn8?.v === '23:00-00:30', `«cada semana» de 23:00 a 00:30 (cruza la medianoche): ${rn.ok ? vn8?.v : rn.msg.es}`);
    const mn2 = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', cuando: 'later', ventana: { desde: new Date(noche).toISOString(), hasta: new Date(new Date(noche).getTime() + 60 * 60_000).toISOString() },
      miLugar: lugar(P.sur, '300 S Church St'), lista: v2 });
    const largo = await falla(`insert into mandao_recurrences (city_id, user_id, source_operation_id, weekday, window_start, window_end, next_on) values ('hzl', $1::uuid, $2::bigint, 5, '23:00', '02:00', current_date + 7)`, [pide, mn2.ok ? mn2.id : '0']);
    ok(/mandao_recurrences_ventana/.test(largo ?? ''), `y más de 2 horas cruzando la medianoche (23:00–02:00), no: «${corto(largo)}»`);
  } catch (e) {
    ok(false, `la parte A se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
}

// ── B. Los guardianes ──
const MIG = 'packages/db/migrations/0270_envios_mandao_tramos.sql', ATAR = require('../lib/ultima-fn.cjs').archivoUltimaFn('tramo_atar_cotizacion'), SA = require('../lib/ultima-fn.cjs').archivoUltimaFn('shipments_antes'), M71 = 'packages/db/migrations/0271_despacho_tramos.sql', LE = 'apps/web/lib/reparto-envios.ts', TE = 'apps/web/lib/repartidor-terminos.ts';
// 9w-12e · delivery_legs_antes la redefine 0286 (la retención del viaje): los casos que la rompen van a su ÚLTIMA definición.
const LA = require('../lib/ultima-fn.cjs').archivoUltimaFn('delivery_legs_antes');
const MV = require('../lib/ultima-fn.cjs').archivoUltimaFn('tramo_mover');   // 9w-12i1: tramo_mover se redefine en 0290 (geocerca e intento)
const ANCLA = 'import { ENTORNO } from "./entorno";';
const extra = (q) => `${ANCLA}\nexport const sembrado = () => \`${q}\`;`;
const FIN = '  return n ? { ok: true } : no("Eso ya no está.", "That\'s no longer there.");\n}\n';
const alFinal = (q) => `${FIN}export const sembrado = () => \`${q}\`;\n`;
const ANCLA_TE = 'const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });';
const extraTE = (q) => `${ANCLA_TE}\nexport const sembrado = () => \`${q}\`;`;
// [guardián, forma, archivo, texto a cambiar, defecto, debe caer]
const casos = [
  ['tramoConEstadoValido', 'un paso que no existe (de recogido a entregado sin llegar)', MIG, "    ('picked_up', 'at_dropoff'),", "    ('picked_up', 'at_dropoff'), ('picked_up', 'delivered'),", true],
  ['tramoConEstadoValido', 'el estado sin la marca de tramo_mover', LA, "  if current_setting('tl.tramo_mover', true) is distinct from '1' then raise exception 'tramo: el estado lo cambia tramo_mover'; end if;\n", '', true],
  ['tramoConEstadoValido', '«Recogí» sin la foto', LA, "  if new.status = 'picked_up' and not exists", "  if false and new.status = 'picked_up' and not exists", true],
  ['tramoConEstadoValido', 'volver sin esperar 5 minutos', LA, "old.at_dropoff_at > now() - interval '5 minutes'", "old.at_dropoff_at > now()", true],
  ['tramoConEstadoValido', 'el código mueve el tramo a mano', LE, ANCLA, extra("update delivery_legs set status = 'delivered' where id = $1"), true],
  ['tramoConEstadoValido', 'otro archivo enciende la marca', TE, ANCLA_TE, extraTE("select set_config('tl.tramo_mover', '1', true)"), true],
  ['tramoConEstadoValido', 'un paso sin su evento', MIG, '  if new.status is not distinct from old.status then return null; end if;\n  pto :=', '  return null;\n  pto :=', true],
  ['tramoConEstadoValido', 'control: el código lee el tramo', LE, ANCLA, extra('select status from delivery_legs where id = $1'), false],
  ['telefonoNuncaSale', 'una vista con el teléfono cifrado', LE, "(select jsonb_build_object('nombre', ${CORTO(\"p.name\")}, 'tel', '••' || p.phone_last2,", "(select jsonb_build_object('nombre', ${CORTO(\"p.name\")}, 'tel', p.phone_enc,", true],
  ['telefonoNuncaSale', 'los dos dígitos sin el «••»', LE, "'tel', '••' || p.phone_last2, 'laPone'", "'tel', p.phone_last2, 'laPone'", true],
  ['telefonoNuncaSale', 'descifrar en el archivo de los envíos', LE, ANCLA, `${ANCLA}\nimport { descifrar } from "./cifrado";\nexport const sembrado = (b: Buffer) => descifrar(b);`, true],
  ['telefonoNuncaSale', 'un teléfono en claro en la tabla', MIG, '  phone_enc     bytea check (octet_length(phone_enc) between 20 and 200),', '  phone         text,\n  phone_enc     bytea check (octet_length(phone_enc) between 20 and 200),', true],
  ['telefonoNuncaSale', 'una vista con el teléfono de la cuenta', LE, FIN, alFinal('select u.phone from users u where u.id = $1'), true],
  ['telefonoNuncaSale', 'crear sin cifrar', LE, 'p.tel ? cifrar(p.tel) : null,', 'p.tel ? Buffer.from(p.tel) : null,', true],
  ['telefonoNuncaSale', 'control: lo que ENTRA lleva el teléfono (se cifra al guardarlo)', LE, ANCLA, `${ANCLA}\nexport const sembradoTelefono = (p: Persona) => p.telefono.length;`, false],
  ['linkSoloHash', 'el token en claro en la base', LE, '[s.op, papel, papel === "follow" ? null : s.parte, sha(token), quien.userId]', '[s.op, papel, papel === "follow" ? null : s.parte, token, quien.userId]', true],
  ['linkSoloHash', 'una columna con el token', MIG, '  token_hash     text not null unique', '  token          text,\n  token_hash     text not null unique', true],
  ['linkSoloHash', 'un token de 64 bits', LE, 'randomBytes(16).toString("base64url")', 'randomBytes(8).toString("base64url")', true],
  ['linkSoloHash', 'el token a un log', LE, '  const token = randomBytes(16).toString("base64url");\n', '  const token = randomBytes(16).toString("base64url");\n  console.log("link", token);\n', true],
  ['linkSoloHash', 'otro archivo crea links', TE, ANCLA_TE, extraTE('insert into shipment_links (operation_id, token_hash) values ($1, $2)'), true],
  ['linkSoloHash', 'control: otro archivo lee un link por su hash', TE, ANCLA_TE, extraTE('select id from shipment_links where token_hash = $1'), false],
  ['linkVence', 'un link de 30 días', LE, "now() + interval '7 days' from shipments s", "now() + interval '30 days' from shipments s", true],
  ['linkVence', 'el vencimiento que se alarga', MIG, "  if new.expires_at > old.expires_at then raise exception 'link: el vencimiento no se alarga'; end if;\n", '', true],
  ['linkVence', 'abrir un link vencido', MIG, '  if k.id is null or k.revoked_at is not null or k.expires_at <= now() then return null; end if;', '  if k.id is null or k.revoked_at is not null then return null; end if;', true],
  ['linkVence', 'el link sigue vivo después de terminar', MIG, "      update shipment_links set expires_at = least(expires_at, now() + interval '24 hours') where operation_id = new.operation_id and revoked_at is null;\n", '', true],
  ['linkVence', 'la base sin tope', MIG, "  constraint shipment_links_tope check (expires_at > created_at and expires_at <= created_at + interval '7 days'),", "  constraint shipment_links_tope check (expires_at > created_at),", true],
  ['linkVence', 'control: 24 horas en el archivo', LE, ANCLA, `${ANCLA}\nexport const sembrado = "interval '24 hours'";`, false],
  ['linkUnaAccion', 'la acción dos veces', MIG, "  if k.acted_at is not null then raise exception 'link: la acción ya se hizo (una vez)'; end if;\n  update shipment_links set acted_at", '  update shipment_links set acted_at', true],
  ['linkUnaAccion', 'otro dispositivo abre', MIG, '  if k.device_hash is not null and k.device_hash <> p_device then return null; end if;\n', '', true],
  ['linkUnaAccion', 'el dispositivo se cambia', MIG, "  if old.device_hash is not null and new.device_hash is distinct from old.device_hash then raise exception 'link: está atado a otro dispositivo'; end if;\n", '', true],
  ['linkUnaAccion', 'el código marca la acción a mano', LE, ANCLA, extra("update shipment_links set acted_at = now(), action = 'address' where id = $1"), true],
  ['linkUnaAccion', 'el link de seguimiento actúa', MIG, "  if k.role <> 'counterpart' then raise exception 'link: este link solo sigue el envío'; end if;\n", '', true],
  ['linkUnaAccion', 'control: el código revoca', LE, ANCLA, extra('update shipment_links set revoked_at = now() where id = $1'), false],
  ['envioConProhibidosAceptados', 'la base sin exigir la lista vigente', SA, "    if lista.id is null or new.prohibited_list_id is distinct from lista.id then raise exception 'envio: sin aceptar la lista de prohibidos vigente'; end if;\n", '', true],
  ['envioConProhibidosAceptados', 'el valor declarado hasta $500', MIG, '  declared_cents       integer not null default 0 check (declared_cents between 0 and 10000),', '  declared_cents       integer not null default 0 check (declared_cents between 0 and 50000),', true],
  ['envioConProhibidosAceptados', 'el servidor sin «Acepto»', LE, 'if (a.acepto !== true || !ID.test(String(a.lista ?? ""))) return no(', 'if (!ID.test(String(a.lista ?? ""))) return no(', true],
  ['envioConProhibidosAceptados', 'el interruptor encendido de fábrica', MIG, "  ('reparto.mandao', false, true,", "  ('reparto.mandao', true, true,", true],
  ['envioConProhibidosAceptados', 'la hora de la aceptación que manda el cliente', SA, '    new.prohibited_accepted_at := now();\n', '', true],
  ['envioConProhibidosAceptados', 'la base sin el interruptor', SA, "    if not flag_en_ciudad(case new.service when 'envio' then 'reparto.envios' else 'reparto.mandao' end, new.city_id) then", '    if false then', true],
  ['envioConProhibidosAceptados', 'control: el servidor lee la lista', LE, ANCLA, extra('select items from shipment_prohibited_lists order by id desc limit 1'), false],
  ['fotoDeEnvioPrivada', 'la foto de lo que se manda, pública', SA, "      if m.id is null or not m.private or m.url not like 'privado/e/%' or m.owner_kind <> 'delivery' or m.status <> 'visible' or m.uploaded_by is distinct from new.requested_by then", '      if m.id is null or m.uploaded_by is distinct from new.requested_by then', true],
  ['fotoDeEnvioPrivada', 'la foto de la prueba fuera de privado/e/', M71, "    if m.id is null or not m.private or m.url not like 'privado/e/%' or m.owner_kind <> 'delivery' or m.status <> 'visible' or m.uploaded_by is distinct from new.actor_id then", "    if m.id is null or not m.private or m.owner_kind <> 'delivery' or m.status <> 'visible' or m.uploaded_by is distinct from new.actor_id then", true],
  ['fotoDeEnvioPrivada', 'las pruebas que se editan', MIG, 'create trigger delivery_leg_proofs_inmutable before update or delete on delivery_leg_proofs for each row execute function envio_solo_insercion();', '', true],
  ['fotoDeEnvioPrivada', 'el código vuelve pública una foto', TE, ANCLA_TE, extraTE('update media set private = false where id = $1'), true],
  ['fotoDeEnvioPrivada', 'una prueba sin foto', MIG, "  check ((kind = 'codigo') = (media_id is null))", '  check (true)', true],
  ['fotoDeEnvioPrivada', 'la foto de otro envío como prueba (9w-4)', M71, "    if m.owner_id is distinct from l.operation_id::text then raise exception 'prueba: la foto es de este envío'; end if;\n", '', true],
  ['fotoDeEnvioPrivada', 'una foto vieja de la galería como prueba (9w-4)', M71, "    if m.created_at < coalesce((select max(e.at) from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'accepted'), now()) then", '    if false then', true],
  ['fotoDeEnvioPrivada', 'una foto que prueba dos pasos (9w-4)', M71, 'create unique index if not exists delivery_leg_proofs_una_foto on delivery_leg_proofs (media_id) where media_id is not null;', '', true],
  ['fotoDeEnvioPrivada', 'control: el código lee si una foto es privada', TE, ANCLA_TE, extraTE('select private from media where id = $1'), false],
  ['tarifaSoloInsercion', 'atar el tramo y cambiar el vencimiento de la cotización', ATAR, '  update delivery_quotes set leg_id = l.id where id = q.id;', "  update delivery_quotes set leg_id = l.id, expires_at = now() + interval '1 day' where id = q.id;", true],
  ['tarifaSoloInsercion', 'atar una cotización que ya era de otro tramo', ATAR, '  if q.id is null or q.leg_id is not null or q.purged_at is not null then raise exception', '  if q.id is null or q.purged_at is not null then raise exception', true],
  ['tarifaSoloInsercion', 'control: tramo_atar_cotizacion tal cual (la excepción de 9w-3)', LE, ANCLA, extra('select tramo_atar_cotizacion($1, $2)'), false],
  // Revisión de 9w-3 (Fable): el modo de entrega, el repartidor de ESE tramo y que no cancele el envío.
  ['tramoConEstadoValido', 'el repartidor elige «en la puerta» (se salta el código)', MV, "p_role not in ('requester', 'counterpart', 'business', 'admin') then raise", "p_role not in ('requester', 'counterpart', 'business', 'admin', 'driver') then raise", true],
  ['tramoConEstadoValido', 'la base no ata al repartidor con su tramo', MV, "  if p_role = 'driver' and p_actor is distinct from", "  if false and p_role = 'driver' and p_actor is distinct from", true],
  ['tramoConEstadoValido', 'el repartidor cancela el envío en camino', MV, "  if p_role = 'driver' and p_to = 'cancelled' and l.status <> 'at_pickup' then", "  if p_role = 'driver' and p_to = 'cancelled' and l.status not in ('accepted', 'at_pickup') then", true],
  ['tramoConEstadoValido', 'el modo se cambia a mano, sin la marca', LA, "  if new.delivery_mode is distinct from old.delivery_mode and current_setting('tl.tramo_modo', true) is distinct from '1' then", "  if false then", true],
  ['tramoConEstadoValido', 'el servidor deja que el repartidor elija el modo', LE, 'const ELIGE_MODO: Papel[] = ["requester", "business", "admin"];', 'const ELIGE_MODO: Papel[] = ["requester", "business", "admin", "driver"];', true],
  ['tramoConEstadoValido', 'el servidor ignora el modo en vez de rechazarlo', LE, '  if (o.modo != null && !ELIGE_MODO.includes(quien.papel)) return no(', '  if (false && o.modo != null && !ELIGE_MODO.includes(quien.papel)) return no(', true],
  ['tramoConEstadoValido', 'la prueba pone el modo como sistema (lo que tapó el hallazgo)', 'pruebas/lib/envios-prueba.cjs', "papel: 'system' }, leg, 'searching');", "papel: 'system' }, leg, 'searching', { modo: 'door' });", true],
  ['tramoConEstadoValido', 'control: el negocio elige el modo en una prueba', 'pruebas/lib/envios-prueba.cjs', "    // La forma de entrega la elige quien pide", "    const _c = (l) => E.moverTramo({ userId: null, papel: 'business', negocio: NEG }, l, 'cancelled', { modo: 'door' });\n    // La forma de entrega la elige quien pide", false],
  // tramoSoloAQuienPuede: la calle sin número y quién lee un tramo antes de aceptar.
  ['tramoSoloAQuienPuede', 'la calle solo pierde un número que va al principio', MIG, "tok ~ '[0-9#]'", "tok ~ '^[0-9]+$'", true],
  ['tramoSoloAQuienPuede', 'sin calle limpia, la dirección entera', MIG, "    if limpia ~ '[A-Za-zÀ-ÿ]{2}' then return left(limpia, 80); end if;", "    if limpia ~ '[A-Za-zÀ-ÿ]{2}' then return left(limpia, 80); end if;\n    return p;", true],
  ['tramoSoloAQuienPuede', 'el servidor recorta la calle con su propia expresión', LE, "const CALLE = (x: string) => `calle_sin_numero(${x})`;", "const CALLE = (x: string) => `nullif(regexp_replace(${x}, '^[0-9]+ ', ''), '')`;", true],
  // 9w-12b · tramoDelRepartidor lo acota sola: el tramo de esa persona, en curso o terminado.
  ['tramoSoloAQuienPuede', 'cualquier repartidor lee un tramo buscando', LE, "const SUYO_EN_CURSO_O_TERMINADO = `('accepted',", "const SUYO_EN_CURSO_O_TERMINADO = `('searching', 'offered', 'accepted',", true],
  ['tramoSoloAQuienPuede', 'cualquier cuenta lee el tramo de otro', LE, "and exists (select 1 from delivery_drivers dd where dd.id = l.driver_id and dd.user_id = $2::uuid)`, [legId, userId])", "and exists (select 1 from delivery_drivers dd where dd.user_id = $2::uuid)`, [legId, userId])", true],
  ['tramoSoloAQuienPuede', 'control: otra consulta que usa la calle de la base', LE, ANCLA, extra('select calle_sin_numero(p.street) from shipment_parties p'), false],
  ['cadaSemanaCruzaMedianoche', 'la ventana semanal se corta en la medianoche', MIG, "  constraint mandao_recurrences_ventana check (window_end <> window_start", "  check (window_end > window_start and window_end - window_start <= interval '2 hours'),\n  constraint mandao_recurrences_ventana check (window_end <> window_start", true],
  ['cadaSemanaCruzaMedianoche', 'control: un comentario con el check viejo', MIG, "  constraint mandao_recurrences_ventana check (window_end <> window_start", "  -- antes: check (window_end > window_start and window_end - window_start <= interval '2 hours')\n  constraint mandao_recurrences_ventana check (window_end <> window_start", false],
  ['cadaSemanaCruzaMedianoche', 'la ventana semanal sin tope de 2 horas', MIG, "else window_end - window_start + interval '24 hours' end) <= interval '2 hours'),", "else window_end - window_start + interval '24 hours' end) <= interval '12 hours'),", true],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nB. Cada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}

(async () => {
  await base();
  guardianes();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
})();
