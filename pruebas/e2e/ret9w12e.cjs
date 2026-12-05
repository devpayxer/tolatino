// 5 dic (9w-12e; LAUNCH «Retención de lo de Envíos y Mandao» y plan repartidor-envios-mandao.md §9w-12 «retención de las delivery_quotes atadas a un
// tramo») · De punta a punta, con los archivos REALES (reparto-envios.ts para pedir, recorrer y repetir; lib/datos/purgar.ts con el mapa de datos de la
// base para la purga de los 30 días) y todo en UNA transacción que se deshace al final (pruebas/lib/envios-prueba.cjs: la base queda como estaba):
//   1. La cuenta de Paz pide tres Mandaos: uno entregado (A), uno programado para mañana y ya cotizado (B, con «cada semana») y uno buscando repartidor
//      (C). La purga (purgarCuenta) vacía el lugar de quien pidió de A («Cuenta borrada», sin calle, apto, ZIP, indicaciones, punto ni quién la puso) y,
//      con él, los dos puntos de su tramo y de su cotización atada (purged_at); los montos, las millas, los estados y el lugar de la otra persona quedan.
//      Termina su «cada semana». B y C esperan (el despacho los abrirá o ya buscan): su lugar sigue entero, la purga queda incompleta (sin marca) y lo dice
//      datos_purga_pendiente.
//   2. Lo que la base niega (0286): vaciar sin la marca de la purga; con la marca, cambiar otra cosa; vaciar los puntos de un tramo cuyo lugar sigue
//      entero, o cambiar su estado de paso; vaciar una cotización atada sin la marca de tramo_puntos_vaciar o de un tramo que todavía la necesita; un
//      tramo buscando repartidor sin sus puntos (delivery_legs_puntos); borrar.
//   3. Cuando ya no hace falta (B y C cancelados), el barrido repite la purga y queda completa: los lugares, los tramos y las cotizaciones de B y C sin
//      sus puntos, y nada pendiente. Una segunda vez no toca nada.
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
    const { B, E, suelta, falla, v1, atrasar, nuevo, tramos, lugar, P, abrir, recorrer, indep, uIndep, usuario } = Y;
    // La purga REAL (lib/datos/purgar.ts) con el mapa de la base, dentro de la transacción de la prueba (sus tx son savepoints). Un almacén de mentira:
    // la cuenta de Paz no sube fotos (las de los tramos son del repartidor).
    const mapaTs = cargar('apps/web/lib/datos/mapa.ts', { '../db': B, '../../../../packages/db/mapa-de-datos.json': MAPA_JSON });
    const falso = { mediosListos: () => true, borrarObjeto: async () => undefined, existeObjeto: async () => false };
    const PG = cargar('apps/web/lib/datos/purgar.ts', { '../db': B, './mapa': mapaTs, '../mensajes-vecinos': { MENSAJES_DE: (p) => `select x.id from dm_messages x where x.sender_user_id = ${p}` },
      '../medios': falso, '../fotos-variantes': { clavesVariantes: () => [], anchoDeMaestra: () => null }, '../fotos-privadas': { llaveDeUrl: () => null } });
    // purgarCuenta enciende tl.purga con set_config(..., true): dentro de la transacción de la prueba seguiría encendida al volver. Se apaga aquí.
    const purgar = async (u) => { try { return await PG.purgarCuenta(u); } finally { await suelta(`select set_config('tl.purga', '', true)`); } };
    const pendiente = async (u) => Number((await v1(`select coalesce(sum(n), 0)::int as n from datos_purga_pendiente($1::uuid, null)`, [u])).n);
    const lugarDe = (op, rol) => v1(`select id::text, name, street, apt, zip, instructions, geo is not null as punto, address_by, user_id::text as u, phone_last2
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
    const otraA0 = await lugarDe(a.id, 'counterpart');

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
    ok(otraA1.street === otraA0.street && otraA1.punto && otraA1.name === otraA0.name, 'A: el lugar de la otra persona no se toca (no es de la cuenta borrada)');
    ok(pb.name !== 'Cuenta borrada' && pb.street === '45 W Broad St' && pb.punto && pc.street === '120 N Wyoming St' && pc.punto,
      'B (programado y cotizado) y C (buscando): su lugar sigue entero, el despacho y el repartidor lo necesitan');
    const tb1 = await tramo(b1.id), tc1 = await tramo(c1.id);
    ok(tb1.rec && tb1.ent && tc1.rec && tc1.ent && tc1.status === 'searching', 'y sus tramos, con sus puntos (C sigue buscando)');
    const rc = await v1(`select status, ended_at is not null as fin from mandao_recurrences where id = $1::bigint`, [rep.id]);
    ok(rc.status === 'ended' && rc.fin, '«cada semana» de B, terminado (ended, con su hora)');
    const pend1 = await pendiente(paz);
    ok(!r1.ok && r1.pendientes >= 2 && pend1 >= 2, `la purga queda incompleta (${r1.pendientes} pendientes; datos_purga_pendiente ${pend1}): el barrido la repite`);
    ok(!(await v1(`select 1 as x from purge_runs where user_id = $1::uuid and ok`, [paz])), 'sin la marca de purga completa');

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

    parte('3. Cuando ya no hacen falta, el barrido repite la purga y queda completa');
    ok((await E.moverTramo({ userId: null, papel: 'system' }, c1.id, 'cancelled', { nota: 'Prueba: nadie lo tomó' })).ok, 'C se cancela');
    for (const l of await tramos(b.id)) ok((await E.moverTramo({ userId: null, papel: 'system' }, l.id, 'cancelled', { nota: 'Prueba: ya no' })).ok, `B (tramo ${l.seq}) se cancela`);
    const r2 = await purgar(paz);
    const pb2 = await lugarDe(b.id, 'requester'), pc2 = await lugarDe(c.id, 'requester');
    ok(r2.ok && r2.pendientes === 0 && (await pendiente(paz)) === 0, `la purga queda completa (${r2.pendientes} pendientes)`);
    ok([pb2, pc2].every((x) => x.name === 'Cuenta borrada' && x.street === null && !x.punto), 'los lugares de B y C, «Cuenta borrada» y sin dirección');
    const tb2 = await tramo(b1.id), tc2 = await tramo(c1.id), qb2 = await cot(tb2.q), qc2 = await cot(tc2.q);
    ok(!tb2.rec && !tb2.ent && !tc2.rec && !tc2.ent && tb2.status === 'cancelled' && tc2.status === 'cancelled', 'sus tramos (cancelados), sin puntos');
    ok(!qb2.rec && qb2.purgada && !qc2.rec && qc2.purgada, 'y sus cotizaciones atadas, sin puntos (purged_at)');
    ok(!(await v1(`select 1 as x from shipment_parties p join shipments s on s.operation_id = p.operation_id where s.requested_by = $1::uuid and p.role = 'requester' and (p.geo is not null or p.street is not null)`, [paz])),
      'no queda ninguna dirección de Paz en sus envíos');
    ok(!(await v1(`select 1 as x from delivery_legs l join shipments s on s.operation_id = l.operation_id where s.requested_by = $1::uuid and (l.pickup is not null or l.dropoff is not null)`, [paz]))
      && !(await v1(`select 1 as x from delivery_quotes q join delivery_legs l on l.id = q.leg_id join shipments s on s.operation_id = l.operation_id where s.requested_by = $1::uuid and q.pickup is not null`, [paz])),
      'ni ningún punto de sus tramos ni de sus cotizaciones');
    ok(Number((await v1(`select tramo_puntos_vaciar($1::bigint) as n`, [pa.id])).n) === 0, 'otra vez: nada que vaciar (una sola vez)');
  } catch (e) {
    ok(false, `se cortó: ${e.stack || e.message}`);
  } finally {
    if (Y) await Y.cerrar();
  }
  parte('');
  console.log(`${checks - fallas}/${checks} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
