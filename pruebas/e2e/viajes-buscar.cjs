// 23 dic (Transporte TR-2, reglas 8 a 11 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · Con el servidor real, en una transacción que se deshace:
//   8. Buscar por destino y día: sale quien tiene una salida de ese día con lugar o un privado a ese lugar; una salida llena, cancelada, que ya pasó o sin permiso ese día no; un día pasado no se
//   busca.   9. «Cruza estados» sale del destino guardado, no de un nombre.   10. «24/7» solo si abre las 24 horas, y lo que hay en el negocio no se marca a mano.   11. La ficha trae cada
//   permiso verificado con su estado y su fecha.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-buscar.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require('../../apps/web/node_modules/pg');
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const VAN = 'van-express-nyc';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let cola = Promise.resolve(); const q = (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; }, v1 = async (t, p) => (await q(t, p)).rows[0];
  const st = { 'apps/web/lib/db.ts': { db: () => ({ query: q }), tx: (f) => f(C) }, 'next/cache': { revalidatePath() {}, unstable_cache: (f) => f }, 'next/headers': {} };
  const B = cargarApp('apps/web/lib/viajes-buscar.ts', st), CAT = cargarApp('apps/web/lib/categoria-vista.ts', st), T = cargarApp('apps/web/lib/transporte.ts', st), P = cargarApp('apps/web/lib/trans-publico.ts', st);
  try {
    await q('begin');
    const b = await v1(`select b.city_id as city, c.state, c.timezone as tz from businesses b join cities c on c.id = b.city_id where b.id = $1`, [VAN]);
    const g0 = await v1(`select st_y(geo_publico::geometry) as lat, st_x(geo_publico::geometry) as lng from businesses where id = $1`, [VAN]), punto = { ciudad: b.city, lat: g0.lat, lng: g0.lng, rad: 25 }, D = async (g) => (await v1(`select ((now() at time zone $1)::date + $2::int)::text as d`, [b.tz, g])).d;
    await q(`update categories set status = 'on', off_cities = '{}' where id = 'NEG-TRANS'`);
    await q(`update items set removed_at = now() where module = 'svc' and business_id in (select id from businesses where category_id = 'NEG-TRANS')`);
    await q(`update businesses set status = 'active', subcategory_ids = array[(select id from subcategories where category_id = 'NEG-TRANS' and status = 'on' and business_type = 'van' order by id limit 1)] where id = $1`, [VAN]);
    await q(`delete from licenses where business_id = $1`, [VAN]);
    const crea = async (k, to, st2, extra = {}) => (await v1(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell, status) select $1, 'svc', (select id from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by id limit 1), '{"es":"Prueba a Newark","en":"Test to Newark"}', 3500, $2, $3::jsonb, true, 'live' returning id::text`,
      [VAN, k, JSON.stringify({ to: { es: to, en: to }, st: st2, pax: 2, ...extra })])).id;
    const quien = async (sp) => { const x = await B.busquedaViaje(punto, sp); return { x, n: x.cond ? (await CAT.contar(punto, 'NEG-TRANS', null, [x.cond], [])).total : null }; };

    ok((await quien({})).x.destinos.length === 0, '8 · sin ningún destino guardado no hay qué buscar');
    const ruta = await crea('asiento', 'Ciudad Prueba', b.state, { sal: [12] }), man = await D(1), clase = async (k) => (await q(`select viaje_clases($1::bigint) as k`, [k])).rows.map((r) => r.k);
    ok((await quien({})).x.destinos.length === 0, '8 · sin su permiso, su destino no se ofrece'); ok((await quien({ dia: man })).n === 0, '8 · ni sale ese día');
    const permiso = async (item) => { for (const c of await clase(item)) { const kd = (await v1(`select kind from license_rules where license_class = $1 and status = 'on' and scope in ('US', $2) limit 1`, [c, b.state]))?.kind;
      if (kd) await q(`insert into licenses (business_id, kind, title, number, status, checked_at, expires_on, city_id) values ($1, $2, '{}', 'P-1', 'valid', now(), ($3::date + 2), $4)`, [VAN, kd, await D(1), b.city]); } };
    await permiso(ruta);
    let r = await quien({ destino: 'ciudad-prueba' }); ok(r.x.destinos.map((d) => d.id).join() === 'ciudad-prueba' && r.x.dias.length === 7 && r.x.dias[0] === await D(0) && r.n === 1, '8 · el destino sale de lo que guardó el negocio, con los 7 días que se reservan', r);
    ok((await quien({ destino: 'ciudad-prueba', dia: man })).n === 1, '8 · con su permiso y su salida, mañana sale (nadie había mirado ese día)');
    ok((await quien({ dia: man })).n === 1, '8 · también solo por el día');
    ok((await quien({ dia: await D(5) })).n === 0, '8 · un día en que el permiso ya venció, no');
    r = await quien({ destino: 'ciudad-prueba', dia: await D(-1) }); ok(r.x.dia === null, '8 · un día pasado no se busca'); r = await quien({ dia: await D(7) }); ok(r.x.dia === null && r.x.cond === null, '8 · ni uno que todavía no se reserva');
    ok((await quien({ destino: "x' or 1=1 --" })).x.cond === null, '8 · un destino que no existe no filtra ni entra a la consulta');
    const run = (await T.salidasDe(VAN, man)).find((x) => x.item === ruta).run;
    await q(`update trip_runs set seats_outside = 2 where id = $1::bigint`, [run]); ok((await quien({ dia: man })).n === 0, '8 · la salida llena no sale');
    await q(`update trip_runs set seats_outside = 1, seats_booked = 1 where id = $1::bigint`, [run]); ok((await quien({ dia: man })).n === 0, '8 · llena entre la oficina y la app, tampoco');
    await q(`update trip_runs set seats_booked = 0 where id = $1::bigint`, [run]); ok((await quien({ dia: man })).n === 1, '8 · con un lugar, sí');
    await q(`update trip_runs set status = 'cancelled' where id = $1::bigint`, [run]); ok((await quien({ dia: man })).n === 0, '8 · cancelada, no');
    await crea('priv', 'Otra Prueba', b.state); ok((await quien({ destino: 'otra-prueba', dia: man })).n === 1 && (await quien({ destino: 'ciudad-prueba', dia: man })).n === 0, '8 · un viaje privado a ese lugar sale, y solo a ese lugar');

    await crea('priv', 'Bogotá Prueba', b.state); await crea('priv', 'Bogota Prueba', b.state); r = await quien({ destino: 'bogota-prueba' }); ok(r.x.destinos.filter((d) => d.id === 'bogota-prueba').length === 1 && r.x.destino.txt.length === 2, '8 · con acento o sin él es el mismo destino', r.x.destino);
    const gr = await crea('semana', 'Prueba semanal', b.state); await q(`update licenses set status = 'review', expires_on = null where business_id = $1`, [VAN]); ok((await P.transPublico(VAN)).servicios.find((s) => s.id === gr).permiso === 'llama', '2 · una forma sin su mandato se pide llamando también con la licencia en revisión');
    await q(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ($2::date + 2) where business_id = $1`, [VAN, man]);

    // 9 y 10 · los filtros y lo que hay en el negocio
    const f = async () => { await T.recalcularFiltrosTrans(C, VAN); return v1(`select filter_values as f, amenities as a from businesses where id = $1`, [VAN]); };
    await q(`update businesses set amenities = array['cruza-estados', '24-7', 'para-ninos'], filter_values = array['24h', 'estados', 'esp'] where id = $1`, [VAN]);
    await q(`delete from business_hours where business_id = $1 and module = ''`, [VAN]); let x = await f();
    ok(!x.f.includes('estados') && !x.a.includes('cruza-estados'), '9 · un nombre con «Newark» no hace que cruce estados'); ok(!x.f.includes('24h') && !x.a.includes('24-7') && x.f.includes('esp') && x.a.includes('para-ninos'), '10 · sin abrir las 24 horas no dice «24/7»; lo demás se queda', x);
    const lejos = await crea('priv', 'Lejos', b.state === 'NY' ? 'NJ' : 'NY'); ok(!(await f()).f.includes('estados'), '9 · un destino en otro estado sin su permiso, no'); await permiso(lejos); for (let i = 0; i < 7; i++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00", "24:00"]]')`, [VAN, i]);
    x = await f(); ok(x.f.includes('estados') && x.a.includes('cruza-estados'), '9 · con un destino en otro estado, sí'); ok(x.f.includes('24h') && x.a.includes('24-7') && (await P.transPublico(VAN)).h24, '10 · abierto los siete días las 24 horas, sí');
    await q(`update business_hours set open = false where business_id = $1 and module = '' and weekday = 0`, [VAN]); x = await f(); ok(!x.f.includes('24h') && !(await P.transPublico(VAN)).h24, '10 · con un día cerrado, ya no');

    // 11 · la ficha
    const L = (await P.transPublico(VAN)).lic; ok(L.length > 0 && L.every((l) => (l.estado === b.state || l.estado === 'US') && /^\d{4}-\d\d-\d\d$/.test(l.revisada) && l.vence && !('numero' in l)), '11 · cada permiso con su estado, cuándo se revisó y hasta cuándo vale', L);
    await q(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = ($2::date - 1) where business_id = $1`, [VAN, await D(0)]); ok((await P.transPublico(VAN)).lic.length === 0, '11 · vencido, no se enseña');
    r = await quien({}); ok(!r.x.destinos.some((d) => d.id === 'otra-prueba'), '8 · con el permiso vencido, su destino no sale en la lista');
    x = await f(); ok(!x.f.includes('estados') && !x.a.includes('cruza-estados'), '9 · y no dice «Cruza estados»');
    console.log('VIAJES-BUSCAR en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
