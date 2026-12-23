// 23 dic (fallos de Hogar y Auto, Z-1, R10 y R12) · La regla única de la zona, con lib/zona.ts real contra la base (sin servidor):
//   1. Las cuatro respuestas: dentro, fuera, falta el punto del negocio y falta el de la casa.   2. Radio vacío = 20 millas; el borde exacto del radio.
//   3. Una casa sin punto vale por el centro de su código postal; con un código que no está en el mapa, no se promete.   4. Se mide desde el punto público, no desde el exacto.
//   5. «Sin límite» solo si se pide, y también pide los dos puntos.   6. La casa de otra persona, la quitada y un negocio que no existe: nada.   7. Las cinco ciudades tienen su mapa.
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
let checks = 0, fallas = 0;
const igual = (a, b, m) => { const si = JSON.stringify(a) === JSON.stringify(b); checks++; if (!si) fallas++; console.log(`  ${si ? '✓' : '✗'} ${m}${si ? '' : ` → ${JSON.stringify(a)} y se esperaba ${JSON.stringify(b)}`}`); };
const MI = 1609.344, HZ = { lat: 40.951974, lng: -75.953925 };
(async () => {
  const P = panelAcciones(), { D, db, q1 } = P, Z = cargarApp('apps/web/lib/zona.ts', { 'apps/web/lib/db.ts': D }), negocios = [], casas = [];
  const u = await P.persona('Ana'), otra = await P.persona('Eva'), duena = await P.persona('Dueña');
  // Un punto a tantas millas al norte (azimut 0) de Hazleton, medido por la base.
  const aMillas = async (mi) => q1(`select st_y(g::geometry) as lat, st_x(g::geometry) as lng from (select st_project(st_setsrid(st_point($1, $2), 4326)::geography, $3::float8, 0) as g) x`, [HZ.lng, HZ.lat, mi * MI]);
  const negocio = async (punto, radio, enCasa = false) => {
    const { id } = await P.negocio('NEG-HOGAR', duena, 'Zona ZR'); negocios.push(id);
    await db.query(`update businesses set geo = case when $2::float8 is null then null else st_setsrid(st_point($3::float8, $2::float8), 4326)::geography end, service_radius_mi = $4, works_from_home = $5 where id = $1`, [id, punto?.lat ?? null, punto?.lng ?? null, radio, enCasa]);
    return id;
  };
  const casa = async (de, punto, zip) => {
    const { id } = await q1(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality) values ($1, 'casa', '112 W Oak St', $2, case when $3::float8 is null then null else st_setsrid(st_point($4::float8, $3::float8), 4326)::geography end, case when $3::float8 is null then null else 'numero' end) returning id::text`, [de, zip, punto?.lat ?? null, punto?.lng ?? null]);
    casas.push(id); return id;
  };
  const es = (n, c, de = u) => Z.zonaPara(db, n, { casa: c, usuario: de });
  try {
    console.log('1 · Las cuatro');
    const diez = await negocio(HZ, 10), sin = await negocio(null, 10), cerca = await casa(u, await aMillas(5), '18201'), lejos = await casa(u, await aMillas(15), '18201'), perdida = await casa(u, null, '99999');
    igual([await es(diez, cerca), await es(diez, lejos), await es(sin, cerca), await es(diez, perdida)], ['dentro', 'fuera', 'sin_punto_negocio', 'sin_punto_destino'], 'dentro, fuera, falta el punto del negocio, falta el de la casa');
    igual(await es(sin, perdida), 'sin_punto_negocio', 'si faltan los dos, se dice el del negocio');
    igual([await Z.zonaPara(db, diez, await aMillas(5)), await Z.zonaPara(db, diez, await aMillas(15)), await Z.zonaPara(db, diez, { lat: NaN, lng: 0 }), await Z.zonaPara(db, diez, { lat: 95, lng: 0 })], ['dentro', 'fuera', 'sin_punto_destino', 'sin_punto_destino'], 'lo mismo para un punto suelto; uno que no es punto no se promete');

    console.log('2 · El radio');
    const vacio = await negocio(HZ, null);
    igual([await Z.zonaPara(db, vacio, await aMillas(19.99)), await Z.zonaPara(db, vacio, await aMillas(20.01))], ['dentro', 'fuera'], 'vacío = 20 millas');
    igual([await Z.zonaPara(db, diez, await aMillas(9.999)), await Z.zonaPara(db, diez, await aMillas(10.001))], ['dentro', 'fuera'], 'el borde de 10 millas');
    igual((await q1(`select negocio_llega(null, 10, g) as a, negocio_llega(g, 10, null) as b, negocio_llega(null, null, null) as c, negocio_llega(g, 0, g) as d from (select st_setsrid(st_point(-75.95, 40.95), 4326)::geography as g) x`)), { a: false, b: false, c: false, d: true }, 'en la base: falta un punto = no, nunca nulo');

    console.log('3 · Por su código postal');
    igual([await es(diez, await casa(u, null, '18201')), await es(diez, await casa(u, null, '19601'))], ['dentro', 'fuera'], 'sin punto propio: el centro de su código postal');
    igual(await es(diez, await casa(u, await aMillas(15), '18201')), 'fuera', 'con punto propio manda el suyo, no el del código postal');

    console.log('4 · El punto público');
    const enCasa = await negocio(HZ, 1, true), pub = await q1(`select st_y(geo_publico::geometry) as lat, st_x(geo_publico::geometry) as lng, st_distance(geo, geo_publico) > 1 as aparte from businesses where id = $1`, [enCasa]);
    const borde = await q1(`select st_y(g::geometry) as lat, st_x(g::geometry) as lng from (select st_project(b.geo_publico, 1608, st_azimuth(b.geo, b.geo_publico)) as g from businesses b where b.id = $1) x`, [enCasa]);
    igual([pub.aparte, await Z.zonaPara(db, enCasa, borde), (await q1(`select st_distance(b.geo, st_setsrid(st_point($2, $3), 4326)::geography) > 1609.344 as f from businesses b where b.id = $1`, [enCasa, borde.lng, borde.lat])).f], [true, 'dentro', true], 'se mide desde el punto público: el exacto ni se usa ni se deduce');

    console.log('5 · Sin límite, solo pedido');
    const sinLim = async (n, c) => (await q1(`select ${Z.ZONA('b', Z.PUNTO_CASA('a'), { sinLimite: 'b.service_radius_mi is null' })} as z from businesses b, user_addresses a where b.id = $1 and a.id = $2::uuid`, [n, c])).z;
    igual([await sinLim(vacio, await casa(u, null, '19601')), await sinLim(diez, lejos), await sinLim(vacio, perdida), await sinLim(sin, cerca)], ['dentro', 'fuera', 'sin_punto_destino', 'sin_punto_negocio'], 'quien lo pide para el radio vacío: llega lejos, pero con los dos puntos');

    console.log('6 · Lo que no es suyo');
    const quitada = await casa(u, await aMillas(5), '18201'); await db.query(`update user_addresses set removed_at = now() where id = $1::uuid`, [quitada]);
    igual([await es(diez, cerca, otra), await es(diez, quitada), await es(diez, 'x'), await es('no-existe-zr', cerca), await Z.zonaPara(db, 'no-existe-zr', HZ)], [null, null, null, null, null], 'la casa de otra persona, la quitada, una que no es y un negocio que no existe: nada');

    console.log('7 · El mapa de los códigos postales');
    igual((await db.query(`select distinct z.zip from cities c, unnest(c.zips) as z(zip) where c.id in ('hzl', 'alw', 'wbr', 'scr', 'rdg') and not exists (select 1 from geo_zips g where g.zip = z.zip)`)).rows, [], 'las cinco ciudades tienen el centro de todos los suyos');
  } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e}`); }
  finally {
    await db.query(`update businesses set status = 'closed' where id = any($1::text[])`, [negocios]);
    await db.query(`update user_addresses set removed_at = coalesce(removed_at, now()) where id = any($1::uuid[])`, [casas]); await P.cerrarSesiones();
  }
  console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
