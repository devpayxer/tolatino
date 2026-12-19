// SEG-23 · El punto público del negocio (businesses.geo_publico, 0491/0492). Lo que sale a quien no es el negocio, su equipo o un cliente con la
// operación confirmada se mide desde geo_publico: su punto, o el centro de su celda de 0.005° si trabaja desde casa.
// Precondiciones propias (base recién sembrada): un negocio que trabaja desde casa con su punto dentro de su celda (a +0.0022° del centro), su radio
// de servicio de 3 mi y un evento «en mi local»; un negocio de control sin casa; una dirección guardada de una cuenta sembrada. Al final el negocio
// de la prueba queda oculto (status hidden) y la dirección quitada (removed_at): nada se borra.
// 1 · Base: geo_publico = celda (control: = geo); el evento «en mi local» y sus fechas, en la celda; un update directo de geo_publico no lo cambia;
//     cambiar «trabaja desde casa» mueve geo_publico y el evento; el texto de búsqueda no lleva su calle; el filtro por distancia usa su índice.
// 2 · Buscar: las millas son las de la celda; la zona de servicio decide por la celda; buscar su calle no lo encuentra.
// 3 · Mapa: el recuadro decide por la celda. Ficha: las millas son las de la celda.
// 4 · Pedir: la ficha de pedir da la celda y la dirección del cliente mide hasta la celda. 5 · El panel del negocio sigue viendo su punto.
const ENT = require('../lib/entorno.cjs');
const { execSync } = require('child_process');
const { cargar } = require('../lib/ts-servidor.cjs');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1 -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };

const ID = 'pp-casa-s23', CTRL = 'asados-la-pampa', CALLE = 'Zorrilla';
const C = { lat: 40.955, lng: -75.975 }, E = { lat: 40.9572, lng: -75.9728 };
const PT = (p) => `st_setsrid(st_makepoint(${p.lng}, ${p.lat}), 4326)::geography`;
const millas = (a, b) => Number(sql(`select round((st_distance(${a}, ${b}) / 1609.34)::numeric, 1)`));
// Un punto a «d» millas de la celda, en la dirección que la aleja del punto (lejos) o la acerca a él (cerca).
const desde = (d, lejos) => { const [lng, lat] = sql(`select st_x(g::geometry) || ',' || st_y(g::geometry) from (select st_project(${PT(C)}, ${d * 1609.34}, st_azimuth(${PT(lejos ? E : C)}, ${PT(lejos ? C : E)})) as g) x`).split(',').map(Number); return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) }; };
const loc = (p, r = 2) => `tl_loc=${encodeURIComponent(`hzl|gps|${r}|${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)}`;
const get = async (ruta, cookie) => { const r = await fetch(B + ruta, { headers: { cookie } }); if (!r.ok) throw new Error(`${ruta}: ${r.status}`); return r.text(); };
const metaDe = async (q, p, r) => { const j = JSON.parse(await get(`/api/buscar?q=${encodeURIComponent(q)}`, loc(p, r))); return j.filas.filter((f) => f.kind === 'biz' && f.href === `/n/${ID}`).map((f) => f.meta); };

(async () => {
  let dirId = null;
  try {
    console.log('0 · Preparación');
    sql(`begin;
      create temp table t on commit drop as select * from businesses where id = '${CTRL}';
      update t set id = '${ID}', name = 'Cocina Punto Celda', works_from_home = true, service_radius_mi = 3, address = '77 ${CALLE} Lane, Hazleton PA', status = 'active', geo = ${PT(E)};
      insert into businesses select * from t on conflict (id) do update set status = 'active', works_from_home = true, service_radius_mi = 3, geo = excluded.geo, address = excluded.address;
      create temp table s on commit drop as select * from business_stats_cache where business_id = '${CTRL}';
      update s set business_id = '${ID}';
      insert into business_stats_cache select * from s on conflict do nothing;
      commit;`);
    if (!sql(`select id from events where business_id = '${ID}' limit 1`))
      sql(`begin; create temp table te on commit drop as select * from events where venue_mode = 'own' order by id limit 1;
        update te set id = nextval(pg_get_serial_sequence('events', 'id')), business_id = '${ID}', slug = null, status = 'draft', geom = ${PT(E)}, approved_at = null, approved_by = null;
        insert into events overriding system value select * from te; commit;`);
    const EV = sql(`select id from events where business_id = '${ID}' order by id limit 1`);
    sql(`update events set geom = ${PT(E)}, venue_mode = 'own' where id = ${EV}`);

    console.log('1 · Base');
    const celda = `(select geo_publico from businesses where id = '${ID}')`;
    ok(sql(`select st_dwithin(geo_publico, ${PT(C)}, 0.5) and not st_dwithin(geo, ${PT(C)}, 100) from businesses where id = '${ID}'`) === 't', 'geo_publico es el centro de la celda; geo sigue exacto');
    ok(sql(`select geo_publico = geo from businesses where id = '${CTRL}'`) === 't', 'el negocio de control: geo_publico = geo');
    ok(sql(`select st_dwithin(e.geom, ${celda}, 0.5) and coalesce(bool_and(st_dwithin(d.geom, ${celda}, 0.5)), true) from events e left join event_dates d on d.event_id = e.id where e.id = ${EV} group by e.geom`) === 't', 'el evento «en mi local» y sus fechas quedan en la celda aunque se escriba el punto exacto');
    sql(`update businesses set geo_publico = geo where id = '${ID}'`);
    ok(sql(`select st_dwithin(geo_publico, ${PT(C)}, 0.5) from businesses where id = '${ID}'`) === 't', 'un update directo de geo_publico no lo cambia');
    sql(`update businesses set works_from_home = false where id = '${ID}'`);
    ok(sql(`select b.geo_publico = b.geo and st_dwithin(e.geom, b.geo, 0.5) from businesses b join events e on e.id = ${EV} where b.id = '${ID}'`) === 't', 'sin «trabaja desde casa»: geo_publico = geo y el evento se mueve');
    sql(`update businesses set works_from_home = true where id = '${ID}'`);
    ok(sql(`select st_dwithin(b.geo_publico, ${PT(C)}, 0.5) and st_dwithin(e.geom, ${PT(C)}, 0.5) from businesses b join events e on e.id = ${EV} where b.id = '${ID}'`) === 't', 'otra vez desde casa: geo_publico y el evento vuelven a la celda');
    ok(sql(`select search_doc @@ to_tsquery('simple', lower('${CALLE}')) from businesses where id = '${ID}'`) === 'f', 'su calle no está en el texto de búsqueda');
    const plan = sql(`begin; set local enable_seqscan = off; explain select id from businesses b where st_dwithin(b.geo_publico, ${PT(C)}, 1609.34); rollback;`);
    ok(/businesses_geo_publico_gix/.test(plan), 'el filtro simple por distancia usa businesses_geo_publico_gix');

    console.log('2 · Buscar');
    const Q = desde(1.3, true), mC = millas(celda, PT(Q)), mE = millas(PT(E), PT(Q));
    ok(mC !== mE, `el punto de prueba distingue la celda (${mC} mi) del punto (${mE} mi)`);
    const m1 = await metaDe('Cocina Punto Celda', Q, 2);
    ok(m1.length === 1 && m1[0] === `${mC} MI`, `Buscar da ${mC} MI (la celda): ${JSON.stringify(m1)}`);
    const dentro = desde(2.9, true), fuera = desde(3.1, false);
    ok(millas(PT(E), PT(dentro)) > 3 && millas(celda, PT(dentro)) <= 3, 'punto a 2.9 mi de la celda y a más de 3 del punto');
    ok((await metaDe('Cocina Punto Celda', dentro, 2)).length === 1, 'la zona de servicio decide por la celda: sale desde 2.9 mi de la celda');
    ok(millas(PT(E), PT(fuera)) < 3 && millas(celda, PT(fuera)) > 3, 'punto a 3.1 mi de la celda y a menos de 3 del punto');
    ok((await metaDe('Cocina Punto Celda', fuera, 2)).length === 0, 'la zona de servicio decide por la celda: no sale desde 3.1 mi de la celda');
    ok((await metaDe(`${CALLE} Lane`, Q, 30)).length === 0, 'buscar su calle no lo encuentra');

    console.log('3 · Mapa y ficha');
    const caja = (p, d) => [p.lat - d, p.lng - d, p.lat + d, p.lng + d].map((x) => x.toFixed(5)).join(',');
    ok(!(await get(`/mapa?caja=${caja(E, 0.0006)}`, loc(Q))).includes('Cocina Punto Celda'), 'un recuadro con el punto y sin la celda no lo muestra');
    ok((await get(`/mapa?caja=${caja(C, 0.0006)}`, loc(Q))).includes('Cocina Punto Celda'), 'un recuadro con la celda lo muestra');
    const ficha = await get(`/n/${ID}`, loc(Q));
    ok(new RegExp(`\\\\?"mi\\\\?":${mC}[,}]`).test(ficha) && !new RegExp(`\\\\?"mi\\\\?":${mE}[,}]`).test(ficha), `la ficha lleva ${mC} mi (la celda), no ${mE}: ${(ficha.match(/"mi\\?":[0-9.]+/g) ?? []).join(' ')}`);

    console.log('4 · Pedir y 5 · Panel');
    const D = cargar('apps/web/lib/db.ts'), P = cargar('apps/web/lib/punto.ts');
    const vacio = new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : () => '') });
    const stubs = new Proxy({}, { has: () => true, get: (_, m) => (m === './db' ? D : m === './punto' ? P : vacio) });
    const PED = cargar('apps/web/lib/pedir.ts', stubs), DN = cargar('apps/web/lib/direccion-negocio.ts', { './db': D });
    const yo = sql(`select id from users where phone like '+1570555%' and purged_at is null order by created_at limit 1`);
    dirId = sql(`insert into user_addresses (user_id, label, street, zip, city_id, geo, geo_quality) values ('${yo}', 'otra', '1 Prueba St', '18201', 'hzl', ${PT(Q)}, 'numero') returning id`).split('\n')[0];
    const b = await PED.base(D.db(), ID);
    ok(Math.abs(b.lat - C.lat) < 1e-9 && Math.abs(b.lng - C.lng) < 1e-9, 'pedir: la ficha de pedir da la celda');
    const de = await PED.dirEntrega(D.db(), yo, ID, 3, dirId);
    ok(de && de.mi === mC, `pedir: la dirección del cliente mide ${mC} mi hasta la celda (dio ${de && de.mi})`);
    const pn = await DN.direccionNegocio(ID);
    ok(Math.abs(pn.lat - E.lat) < 1e-9 && Math.abs(pn.lng - E.lng) < 1e-9, 'el panel del negocio sigue viendo su punto exacto');
    await D.db().end?.();
    console.log(`\n${n} comprobaciones en verde`);
  } catch (e) {
    console.error(e); process.exitCode = 1;
  } finally {
    try { sql(`update businesses set status = 'hidden' where id = '${ID}'`); if (dirId) sql(`update user_addresses set removed_at = now() where id = '${dirId}'`); } catch (e) { console.error('restaurar:', e.message); process.exitCode = 1; }
  }
})();
