// 5 dic (9w-12e; LAUNCH «Retención de lo de Envíos y Mandao» y plan repartidor-envios-mandao.md §9w-12 «retención de las delivery_quotes atadas a un
// tramo») · De punta a punta, con los archivos REALES (reparto-envios.ts para pedir, recorrer y repetir; lib/datos/purgar.ts con el mapa de datos de la
// base para la purga de los 30 días) y todo en UNA transacción que se deshace al final (pruebas/lib/envios-prueba.cjs: la base queda como estaba):
//   1. La cuenta de Paz pide tres Mandaos: uno entregado (A), uno programado para mañana y ya cotizado (B, con «cada semana») y uno buscando repartidor
//      (C). La purga (purgarCuenta) vacía el lugar de quien pidió de A («Cuenta borrada», sin calle, apto, ZIP, indicaciones, punto ni quién la puso) y,
//      con él, los dos puntos de su tramo y de su cotización atada (purged_at); los montos, las millas y los estados quedan. 19 dic (0493): la otra
//      persona de A (envío terminado) también queda «Cuenta borrada», sin teléfono ni dirección. Termina su «cada semana». B y C esperan (el despacho los
//      abrirá o ya buscan): su lugar y el de su otra persona siguen enteros, la purga queda incompleta (sin marca) y lo dicen datos_purga_pendiente y
//      datos_purga_pendiente_hijas. Una cuenta ajena (Lía) con su Mandao entregado queda intacta. D: un Envío «Ida y vuelta» de un negocio, pedido por la
//      cuenta de un empleado (Teo), con la ida entregada y la vuelta programada: el envío es del negocio (de_quien 'negocio'), su otra persona queda
//      entera y la purga de Teo cierra completa (sin hijas pendientes).
//   2. Lo que la base niega (0286, 0493): vaciar sin la marca de la purga; con la marca, cambiar otra cosa; la otra persona de un envío en curso
//      espera; con la marca, vaciar la otra persona de un Envío de negocio; insertar la otra persona sin teléfono o con cuenta; vaciar los puntos de un tramo cuyo lugar sigue
//      entero, o cambiar su estado de paso; vaciar una cotización atada sin la marca de tramo_puntos_vaciar o de un tramo que todavía la necesita; un
//      tramo buscando repartidor sin sus puntos (delivery_legs_puntos); borrar.
//   3. Cuando ya no hace falta (B y C cancelados), el barrido repite la purga y queda completa: los lugares (de Paz y de la otra persona), los tramos y
//      las cotizaciones de B y C sin sus puntos, y nada pendiente. Una segunda vez no toca nada. D, ya terminado (la vuelta cancelada): la purga de Teo
//      otra vez no toca a su otra persona y no deja nada pendiente.
// Al revés de los guardianes: pruebas/alreves/alreves9w12e.cjs.
// Uso: node pruebas/e2e/ret9w12e.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const envios = require('../lib/envios-prueba.cjs');
const MAPA_JSON = require('../../packages/db/mapa-de-datos.json');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now(); let tParte = Date.now();
const parte = (m) => { const s = ((Date.now() - tParte) / 1000).toFixed(1); if (checks) console.log(`  (${s} s)`); tParte = Date.now(); console.log(`\n${m}`); };
const corto = (e) => (e ? String(e).slice(0, 90) : 'PASÓ');

(async () => {
  let Y = null;
  try {
    if (!ENT.DBURL) throw new Error('falta DATABASE_URL');
    Y = await envios.preparar();
    const { B, E, suelta, falla, v1, atrasar, nuevo, tramos, lugar, P, abrir, recorrer, indep, uIndep, usuario, telOtra } = Y;
    // La purga REAL (lib/datos/purgar.ts) con el mapa de la base, dentro de la transacción de la prueba (sus tx son savepoints). Un almacén de mentira:
    // la cuenta de Paz no sube fotos (las de los tramos son del repartidor).
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': B, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
    const falso = { mediosListos: () => true, borrarObjeto: async () => undefined, existeObjeto: async () => false };
    const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': B, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: `select x.id from dm_messages x where x.sender_user_id = $1::uuid` },
      '../medios': falso, '../fotos-variantes': { clavesVariantes: () => [], anchoDeMaestra: () => null }, '../fotos-privadas': { llaveDeUrl: () => null } });
    // purgarCuenta enciende tl.purga con set_config(..., true): dentro de la transacción de la prueba seguiría encendida al volver. Se apaga aquí.
    const purgar = async (u) => { try { return await PG.purgarCuenta(u); } finally { await suelta(`select set_config('tl.purga', '', true)`); } };
    const pendiente = async (u) => Number((await v1(`select coalesce(sum(n), 0)::int as n from datos_purga_pendiente($1::uuid, null)`, [u])).n);
    const hijas = async (u) => Number((await v1(`select coalesce(sum(n), 0)::int as n from datos_purga_pendiente_hijas($1::uuid) where tabla = 'shipment_parties' and columna = 'operation_id'`, [u])).n);
    const lugarDe = (op, rol) => v1(`select id::text, name, street, apt, zip, instructions, geo is not null as punto, address_by, user_id::text as u, phone_last2, phone_enc is not null as tel
                                       from shipment_parties where operation_id = $1::bigint and role = $2`, [op, rol]);
    const tramo = (id) => v1(`select status, pickup is not null as rec, dropoff is not null as ent, quote_id::text as q, driver_id::text as d from delivery_legs where id = $1::bigint`, [id]);
    const cot = (id) => v1(`select pickup is not null as rec, dropoff is not null as ent, purged_at is not null as purgada, leg_id::text as leg, customer_price_cents as precio,
                                   driver_pay_cents as pago, route_meters as ruta from delivery_quotes where id = $1::bigint`, [id]);

    parte('1. La purga de la cuenta de quien pidió: el viaje terminado sigue a su dirección; lo que aún sale, espera');
    const paz = await usuario('Paz');
    const persona = { userId: paz };
    // A: un Mandao «ahora», entregado.
    const a = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '300 S Church St') });
    if (!a.ok) throw new Error(`A: ${a.msg.es}`);
    const [a1] = await tramos(a.id);
    await abrir(a.id, a1.id);
    await recorrer(a1.id, indep, uIndep);
    // La cuenta ajena: Lía, con su Mandao entregado (no se purga).
    const lia = await usuario('Lía');
    const x = await nuevo({ userId: lia }, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.sur, '18 E Broad St') });
    if (!x.ok) throw new Error(`Lía: ${x.msg.es}`);
    const [x1] = await tramos(x.id);
    await abrir(x.id, x1.id);
    await recorrer(x1.id, indep, uIndep);
    const entera = async (op, leg) => { const r = await lugarDe(op, 'requester'), o = await lugarDe(op, 'counterpart'), t = await tramo(leg);
      return r.name !== 'Cuenta borrada' && !!r.street && r.punto && o.name !== 'Cuenta borrada' && !!o.street && o.punto && o.tel && !!o.phone_last2 && t.rec && t.ent; };
    ok(await entera(x.id, x1.id), 'Lía: su Mandao entregado, con su lugar, el de su otra persona y los puntos');
    // D: un Envío «Ida y vuelta» de un negocio, pedido por la cuenta de Teo (empleado), con la ida entregada y la vuelta programada (espera «Ya está listo»).
    const teo = await usuario('Teo');
    const d = await nuevo({ userId: teo, negocio: Y.NEG }, { tipo: 'round', paga: 'business', otra: { nombre: 'Ana Ruiz', telefono: telOtra(7000 + Math.floor(Math.random() * 999)), lugar: lugar(P.centro, '9 E Diamond Ave') } });
    if (!d.ok) throw new Error(`D: ${d.msg.es}`);
    const [d1, d2] = await tramos(d.id);
    await abrir(d.id, d1.id);
    await recorrer(d1.id, Y.fijo, Y.uFijo);
    const td0 = await tramo(d2.id);
    ok((await tramo(d1.id)).status === 'delivered' && td0.status === 'scheduled' && td0.rec && td0.ent, `D: la ida entregada y la vuelta programada con sus puntos (${td0.status})`);
    // B: programado para mañana, cotizado (despacho_programados lo abrirá), con «cada semana».
    const desde = new Date(Date.now() + 26 * 3600_000), hasta = new Date(desde.getTime() + 2 * 3600_000);
    const b = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', cuando: 'later', ventana: { desde: desde.toISOString(), hasta: hasta.toISOString() }, miLugar: lugar(P.oeste, '45 W Broad St') });
    if (!b.ok) throw new Error(`B: ${b.msg.es}`);
    ok((await E.cotizarTramos(b.id)).ok, 'B programado y cotizado');
    const rep = await E.repetirCadaSemana(paz, b.numero);
    ok(rep.ok, '«cada semana» de B');
    // C: «ahora», buscando repartidor.
    const c = await nuevo(persona, { ciudad: 'hzl', tipo: 'fetch', miLugar: lugar(P.centro, '120 N Wyoming St') });
    if (!c.ok) throw new Error(`C: ${c.msg.es}`);
    const [c1] = await tramos(c.id);
    await abrir(c.id, c1.id);
    const [b1] = await tramos(b.id);
    const ta0 = await tramo(a1.id), tb0 = await tramo(b1.id), tc0 = await tramo(c1.id);
    ok(ta0.status === 'delivered' && ta0.rec && ta0.ent && tb0.status === 'scheduled' && tb0.q && tc0.status === 'searching', `A entregado, B programado y cotizado, C buscando (${ta0.status}, ${tb0.status}, ${tc0.status})`);
    const qa0 = await cot(ta0.q);
    const otraA0 = await lugarDe(a.id, 'counterpart'), otraB0 = await lugarDe(b.id, 'counterpart'), otraC0 = await lugarDe(c.id, 'counterpart');
    ok(otraA0.tel && !!otraA0.phone_last2 && otraA0.punto && otraB0.tel && otraC0.tel, 'la otra persona de A, B y C, con su teléfono y su lugar');

    await atrasar(`update users set delete_at = now() - interval '1 day', delete_reason = 'priv' where id = $1::uuid`, [paz]);
    const r1 = await purgar(paz);
    const pa = await lugarDe(a.id, 'requester'), pb = await lugarDe(b.id, 'requester'), pc = await lugarDe(c.id, 'requester');
    ok(pa.name === 'Cuenta borrada' && pa.street === null && pa.apt === null && pa.zip === null && pa.instructions === null && !pa.punto && pa.address_by === null && pa.u === paz,
      `A: el lugar de Paz queda «Cuenta borrada» y sin dirección (ligado a la cuenta borrada: recibos y disputas)`);
    const ta1 = await tramo(a1.id), qa1 = await cot(ta0.q);
    ok(!ta1.rec && !ta1.ent && ta1.status === 'delivered' && ta1.d === ta0.d && ta1.q === ta0.q, 'A: su tramo, sin recogida ni entrega; entregado, con su repartidor y su cotización');
    ok(!qa1.rec && !qa1.ent && qa1.purgada && qa1.leg === a1.id && qa1.precio === qa0.precio && qa1.pago === qa0.pago && qa1.ruta === qa0.ruta,
      `A: su cotización atada, sin puntos (purged_at) y con sus montos y su ruta medida (${qa1.precio} / ${qa1.pago} ¢, ${qa1.ruta} m)`);
    const otraA1 = await lugarDe(a.id, 'counterpart');
    ok(otraA1.name === 'Cuenta borrada' && otraA1.street === null && otraA1.apt === null && otraA1.zip === null && otraA1.instructions === null && !otraA1.punto
      && otraA1.address_by === null && !otraA1.tel && otraA1.phone_last2 === null && otraA1.u === null && otraA1.id === otraA0.id,
      'A (entregado): la otra persona queda «Cuenta borrada», sin teléfono ni dirección (la fila sigue)');
    ok(pb.name !== 'Cuenta borrada' && pb.street === '45 W Broad St' && pb.punto && pc.street === '120 N Wyoming St' && pc.punto,
      'B (programado y cotizado) y C (buscando): su lugar sigue entero, el despacho y el repartidor lo necesitan');
    const otraB1 = await lugarDe(b.id, 'counterpart'), otraC1 = await lugarDe(c.id, 'counterpart');
    ok([[otraB0, otraB1], [otraC0, otraC1]].every(([v, n]) => n.name === v.name && n.street === v.street && n.punto && n.tel && n.phone_last2 === v.phone_last2),
      'B y C: la otra persona sigue entera (nombre, teléfono, calle y punto)');
    const tb1 = await tramo(b1.id), tc1 = await tramo(c1.id);
    ok(tb1.rec && tb1.ent && tc1.rec && tc1.ent && tc1.status === 'searching', 'y sus tramos, con sus puntos (C sigue buscando)');
    const rc = await v1(`select status, ended_at is not null as fin from mandao_recurrences where id = $1::bigint`, [rep.id]);
    ok(rc.status === 'ended' && rc.fin, '«cada semana» de B, terminado (ended, con su hora)');
    const pend1 = await pendiente(paz);
    ok(!r1.ok && r1.pendientes >= 2 && pend1 >= 2, `la purga queda incompleta (${r1.pendientes} pendientes; datos_purga_pendiente ${pend1}): el barrido la repite`);
    ok((await hijas(paz)) === 2, `datos_purga_pendiente_hijas: la otra persona de B y C, pendiente (${await hijas(paz)})`);
    ok(!(await v1(`select 1 as x from purge_runs where user_id = $1::uuid and ok`, [paz])), 'sin la marca de purga completa');
    ok(await entera(x.id, x1.id), 'Lía (cuenta ajena): su Mandao queda intacto');
    // D: la cuenta de Teo (empleado) se borra con la vuelta del Envío de negocio todavía abierta. El envío es del negocio: su otra persona no cambia.
    const otraD0 = await lugarDe(d.id, 'counterpart');
    const quienD = await v1(`select string_agg(distinct de_quien, ',') as q from shipment_parties where operation_id = $1::bigint`, [d.id]);
    const quienA = await v1(`select string_agg(distinct de_quien, ',') as q from shipment_parties where operation_id = $1::bigint`, [a.id]);
    ok(quienD.q === 'negocio' && quienA.q === 'persona', `de quién es cada envío lo pone la base (D ${quienD.q}, A ${quienA.q})`);
    await atrasar(`update users set delete_at = now() - interval '1 day', delete_reason = 'priv' where id = $1::uuid`, [teo]);
    const rd1 = await purgar(teo);
    const otraD1 = await lugarDe(d.id, 'counterpart'), td1 = await tramo(d2.id);
    const igualD = (n) => n.name === 'Ana Ruiz' && n.name === otraD0.name && n.street === otraD0.street && n.apt === otraD0.apt && n.zip === otraD0.zip
      && n.instructions === otraD0.instructions && n.punto && n.tel && n.phone_last2 === otraD0.phone_last2 && n.address_by === otraD0.address_by;
    ok(igualD(otraD1) && td1.rec && td1.ent, 'D (Envío de negocio, vuelta abierta): la otra persona queda entera y la vuelta con sus puntos');
    ok(rd1.ok && rd1.pendientes === 0 && (await hijas(teo)) === 0 && (await pendiente(teo)) === 0,
      `D: la purga de Teo cierra completa (${rd1.pendientes} pendientes; hijas ${await hijas(teo)})`);
    ok(!!(await v1(`select 1 as x from purge_runs where user_id = $1::uuid and ok`, [teo])), 'D: con la marca de purga completa');

    parte('2. Lo que la base niega');
    const conMarca = (marca, q, p) => B.tx(async (cx) => { await cx.query(`select set_config($1, $2, true)`, marca); const r = await cx.query(q, p); await cx.query(`select set_config($1, '', true)`, [marca[0]]); return r; })
      .then((r) => (r.rowCount ? null : 'sin filas'), (e) => String(e.message));
    const PURGA = ['tl.purga', 'si'], PUNTOS = ['tl.tramo_puntos_purga', '1'];
    let e = await falla(`update shipment_parties set street = null, geo = null, address_by = null, zip = null where id = $1::bigint`, [pc.id]);
    ok(/ya tiene su dirección|dirección/.test(e ?? ''), `sin la marca, vaciar el lugar de C se niega → ${corto(e)}`);
    e = await conMarca(PURGA, `update shipment_parties set name = 'Cuenta borrada', street = null, apt = null, zip = null, instructions = null, geo = null, address_by = null, phone_last2 = '00' where id = $1::bigint`, [pb.id]);
    ok(/la purga solo vacía/.test(e ?? ''), `con la marca, vaciar Y cambiar otra cosa se niega → ${corto(e)}`);
    e = await conMarca(PURGA, `update shipment_parties set name = 'Otra', street = null, apt = null, zip = null, instructions = null, geo = null, address_by = null where id = $1::bigint`, [pb.id]);
    ok(/la purga solo vacía/.test(e ?? ''), `con la marca, otro nombre se niega → ${corto(e)}`);
    e = await conMarca(PURGA, `update shipment_parties set name = 'Cuenta borrada', street = null, apt = null, zip = null, instructions = null, geo = null, address_by = null where id = $1::bigint`, [pc.id]);
    ok(e === 'sin filas' && (await lugarDe(c.id, 'requester')).punto, `con la marca, el de C (buscando) espera: no cambia (${e ?? 'cambió'})`);
    e = await conMarca(PUNTOS, `update delivery_legs set pickup = null, dropoff = null where id = $1::bigint`, [c1.id]);
    ok(/la purga solo vacía los dos puntos/.test(e ?? ''), `con la marca de los puntos, vaciar los de C (su lugar entero, buscando) se niega → ${corto(e)}`);
    e = await conMarca(PUNTOS, `update delivery_legs set pickup = null, dropoff = null where id = $1::bigint`, [b1.id]);
    ok(/la purga solo vacía los dos puntos/.test(e ?? ''), `ni los de B (programado y cotizado) → ${corto(e)}`);
    e = await falla(`update delivery_legs set pickup = null, dropoff = null where id = $1::bigint`, [b1.id]);
    ok(!!e, `sin marca, tampoco → ${corto(e)}`);
    const qc = (await tramo(c1.id)).q;
    e = await conMarca(PUNTOS, `update delivery_quotes set pickup = null, dropoff = null, purged_at = now() where id = $1::bigint`, [qc]);
    ok(/solo de inserción/.test(e ?? ''), `con la marca, la cotización atada de C (buscando) no se vacía → ${corto(e)}`);
    e = await conMarca(PURGA, `update delivery_quotes set pickup = null, dropoff = null, purged_at = now() where id = $1::bigint`, [tb1.q]);
    ok(/solo de inserción/.test(e ?? ''), `con la marca de la purga (no la de los puntos), la de B tampoco → ${corto(e)}`);
    // Sin triggers (session_replication_role = replica, en su savepoint que se deshace): el check sigue.
    e = await B.tx(async (cx) => { await cx.query('set local session_replication_role = replica'); await cx.query(`update delivery_legs set pickup = null, dropoff = null where id = $1::bigint`, [c1.id]); })
      .then(() => null, (x) => String(x.message));
    ok(/delivery_legs_puntos/.test(e ?? ''), `un tramo buscando sin sus puntos no existe (delivery_legs_puntos, aun sin triggers) → ${corto(e)}`);
    e = await conMarca(PUNTOS, `update delivery_legs set status = 'no_driver' where id = $1::bigint`, [a1.id]);
    ok(/la purga solo vacía los dos puntos/.test(e ?? ''), `con la marca, cambiar el estado de A se niega → ${corto(e)}`);
    e = await falla(`delete from shipment_parties where id = $1::bigint`, [pa.id]);
    ok(/nada se borra/.test(e ?? ''), `borrar un lugar se niega → ${corto(e)}`);
    e = await falla(`update mandao_recurrences set status = 'active', next_on = current_date + 7 where id = $1::bigint`, [rep.id]);
    ok(/ya terminó/.test(e ?? ''), `el «cada semana» terminado no vuelve → ${corto(e)}`);
    ok(Number((await v1(`select tramo_puntos_vaciar($1::bigint) as n`, [pb.id])).n) === 0 && (await tramo(b1.id)).rec, 'tramo_puntos_vaciar con un lugar entero no vacía nada');
    e = await conMarca(PURGA, `update shipment_parties set name = 'Cuenta borrada', phone_enc = null, phone_hash = null, phone_last2 = null, street = null, apt = null, zip = null,
                                 instructions = null, geo = null, address_by = null where id = $1::bigint`, [otraC0.id]);
    const otraC2 = await lugarDe(c.id, 'counterpart');
    ok(e === 'sin filas' && otraC2.name === otraC0.name && otraC2.tel && otraC2.punto, `con la marca, la otra persona de C (buscando) espera: no cambia (${e ?? 'cambió'})`);
    e = await conMarca(PURGA, `update shipment_parties set name = 'Cuenta borrada', street = null, apt = null, zip = null, instructions = null, geo = null, address_by = null where id = $1::bigint`, [otraB0.id]);
    ok(/la purga solo vacía el nombre, el teléfono y el lugar/.test(e ?? ''), `con la marca, vaciar la otra persona de B y dejar su teléfono se niega → ${corto(e)}`);
    e = await conMarca(PURGA, `update shipment_parties set name = 'Cuenta borrada', phone_enc = null, phone_hash = null, phone_last2 = null, street = null, apt = null, zip = null,
                                 instructions = null, geo = null, address_by = null where id = $1::bigint`, [otraD0.id]);
    ok(/Envío de negocio es del negocio/.test(e ?? '') && igualD(await lugarDe(d.id, 'counterpart')), `con la marca, vaciar la otra persona de un Envío de negocio se niega → ${corto(e)}`);
    e = await falla(`update shipment_parties set de_quien = 'persona' where id = $1::bigint`, [otraD0.id]);
    ok(/no se edita/.test(e ?? ''), `de quién es el envío no cambia → ${corto(e)}`);
    e = await falla(`insert into shipment_parties (operation_id, role, name) values ($1::bigint, 'counterpart', 'Rosa Gómez')`, [c.id]);
    ok(/va con su teléfono/.test(e ?? ''), `insertar la otra persona sin teléfono se niega → ${corto(e)}`);
    e = await falla(`insert into shipment_parties (operation_id, role, name, phone_enc, phone_hash, phone_last2, user_id)
                     select operation_id, 'counterpart', name, phone_enc, phone_hash, phone_last2, $2::uuid from shipment_parties where id = $1::bigint`, [otraC0.id, paz]);
    ok(/va sin cuenta/.test(e ?? ''), `insertar la otra persona con una cuenta se niega → ${corto(e)}`);

    parte('3. Cuando ya no hacen falta, el barrido repite la purga y queda completa');
    ok((await E.moverTramo({ userId: null, papel: 'system' }, c1.id, 'cancelled', { nota: 'Prueba: nadie lo tomó' })).ok, 'C se cancela');
    for (const l of await tramos(b.id)) ok((await E.moverTramo({ userId: null, papel: 'system' }, l.id, 'cancelled', { nota: 'Prueba: ya no' })).ok, `B (tramo ${l.seq}) se cancela`);
    const r2 = await purgar(paz);
    const pb2 = await lugarDe(b.id, 'requester'), pc2 = await lugarDe(c.id, 'requester');
    ok(r2.ok && r2.pendientes === 0 && (await pendiente(paz)) === 0, `la purga queda completa (${r2.pendientes} pendientes)`);
    ok([pb2, pc2].every((x) => x.name === 'Cuenta borrada' && x.street === null && !x.punto), 'los lugares de B y C, «Cuenta borrada» y sin dirección');
    const otraB2 = await lugarDe(b.id, 'counterpart'), otraC3 = await lugarDe(c.id, 'counterpart');
    ok([otraB2, otraC3].every((x) => x.name === 'Cuenta borrada' && x.street === null && !x.punto && !x.tel && x.phone_last2 === null),
      'la otra persona de B y C, «Cuenta borrada» y sin teléfono ni dirección');
    ok((await hijas(paz)) === 0, 'datos_purga_pendiente_hijas: nada pendiente');
    const tb2 = await tramo(b1.id), tc2 = await tramo(c1.id), qb2 = await cot(tb2.q), qc2 = await cot(tc2.q);
    ok(!tb2.rec && !tb2.ent && !tc2.rec && !tc2.ent && tb2.status === 'cancelled' && tc2.status === 'cancelled', 'sus tramos (cancelados), sin puntos');
    ok(!qb2.rec && qb2.purgada && !qc2.rec && qc2.purgada, 'y sus cotizaciones atadas, sin puntos (purged_at)');
    ok(!(await v1(`select 1 as x from shipment_parties p join shipments s on s.operation_id = p.operation_id where s.requested_by = $1::uuid and p.role in ('requester', 'counterpart', 'origin') and (p.geo is not null or p.street is not null or p.phone_enc is not null)`, [paz])),
      'no queda ninguna dirección ni teléfono en los envíos de Paz');
    ok(!(await v1(`select 1 as x from delivery_legs l join shipments s on s.operation_id = l.operation_id where s.requested_by = $1::uuid and (l.pickup is not null or l.dropoff is not null)`, [paz]))
      && !(await v1(`select 1 as x from delivery_quotes q join delivery_legs l on l.id = q.leg_id join shipments s on s.operation_id = l.operation_id where s.requested_by = $1::uuid and q.pickup is not null`, [paz])),
      'ni ningún punto de sus tramos ni de sus cotizaciones');
    ok(Number((await v1(`select tramo_puntos_vaciar($1::bigint) as n`, [pa.id])).n) === 0 && Number((await v1(`select tramo_puntos_vaciar($1::bigint) as n`, [otraA0.id])).n) === 0,
      'otra vez: nada que vaciar (una sola vez)');
    ok(await entera(x.id, x1.id), 'Lía (cuenta ajena): su Mandao sigue intacto');
    // D: el negocio cancela la vuelta (el envío ya terminó); la purga de Teo otra vez no toca a su otra persona ni deja nada pendiente.
    ok((await E.moverTramo({ userId: null, papel: 'system' }, d2.id, 'cancelled', { nota: 'Prueba: ya no' })).ok, 'D: la vuelta se cancela');
    await purgar(teo);
    const otraD2 = await lugarDe(d.id, 'counterpart'), td1b = await tramo(d1.id);
    ok((await hijas(teo)) === 0 && (await pendiente(teo)) === 0, `D (terminado): nada pendiente en la purga de Teo (hijas ${await hijas(teo)})`);
    ok(igualD(otraD2) && td1b.rec && td1b.ent, 'D (terminado): la otra persona del Envío de negocio sigue entera, y la ida con sus puntos');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (Y) await Y.cerrar();
  }
  parte('');
  console.log(`${checks - fallas}/${checks} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
