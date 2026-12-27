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
// 6 · Un pedido y una mesa del negocio en pendiente, cancelado, confirmado y terminado: la celda y sin dirección en los dos primeros; lo exacto
//     en los otros dos. 7 · Inicio (cercanos) y la categoría con «a menos de 1 mi» deciden por la celda. 8 · La lista de locales donde se renta
//     espacio no incluye al que trabaja desde casa. 9 · Las páginas públicas de negocios sembrados de cada categoría con reserva, cita, consulta,
//     trámite, mercado, noche o inscripción, marcados un momento como «trabaja desde casa», no traen su calle (se restauran al terminar).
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
  let dirId = null; const marcados = [];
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
    if (sql(`select count(*) from event_dates where event_id = ${EV}`) === '0')
      sql(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, geom)
        values (${EV}, 'hzl', now() + interval '40 days', now() + interval '40 days 3 hours', now() + interval '40 days', (now() + interval '40 days')::date, ${PT(E)}) returning id`);
    const fechasEnCelda = (punto) => sql(`select count(*) > 0 and bool_and(st_dwithin(d.geom, ${punto}, 0.5)) from event_dates d where d.event_id = ${EV}`) === 't';

    console.log('1 · Base');
    const celda = `(select geo_publico from businesses where id = '${ID}')`;
    ok(sql(`select st_dwithin(geo_publico, ${PT(C)}, 0.5) and not st_dwithin(geo, ${PT(C)}, 100) from businesses where id = '${ID}'`) === 't', 'geo_publico es el centro de la celda; geo sigue exacto');
    ok(sql(`select geo_publico = geo from businesses where id = '${CTRL}'`) === 't', 'el negocio de control: geo_publico = geo');
    ok(sql(`select st_dwithin(geom, ${celda}, 0.5) from events where id = ${EV}`) === 't', 'el evento «en mi local» queda en la celda aunque se escriba el punto exacto');
    sql(`update event_dates set geom = ${PT(E)} where event_id = ${EV}`);
    ok(fechasEnCelda(celda), 'sus fechas (al menos una) quedan en la celda aunque se escriba el punto exacto en la fecha');
    sql(`update businesses set geo_publico = geo where id = '${ID}'`);
    ok(sql(`select st_dwithin(geo_publico, ${PT(C)}, 0.5) from businesses where id = '${ID}'`) === 't', 'un update directo de geo_publico no lo cambia');
    sql(`update businesses set works_from_home = false where id = '${ID}'`);
    ok(sql(`select b.geo_publico = b.geo and st_dwithin(e.geom, b.geo, 0.5) from businesses b join events e on e.id = ${EV} where b.id = '${ID}'`) === 't', 'sin «trabaja desde casa»: geo_publico = geo y el evento se mueve');
    ok(fechasEnCelda(PT(E)), 'sin «trabaja desde casa»: sus fechas pasan al punto del negocio');
    sql(`update businesses set works_from_home = true where id = '${ID}'`);
    ok(sql(`select st_dwithin(b.geo_publico, ${PT(C)}, 0.5) and st_dwithin(e.geom, ${PT(C)}, 0.5) from businesses b join events e on e.id = ${EV} where b.id = '${ID}'`) === 't', 'otra vez desde casa: geo_publico y el evento vuelven a la celda');
    ok(fechasEnCelda(PT(C)), 'otra vez desde casa: sus fechas vuelven a la celda');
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
    ok(ficha.includes(`${mC} MI`) && !ficha.includes(`${mE} MI`), `la ficha lleva ${mC} MI (la celda), no ${mE}: ${[...new Set(ficha.match(/[0-9.]+ MI\b/g) ?? [])].join(' · ')}`); // la ficha pinta las millas como texto («1.3 MI»)

    console.log('4 · Pedir y 5 · Panel');
    const D = cargar('apps/web/lib/db.ts'), P = cargar('apps/web/lib/punto.ts');
    const vacio = new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : () => '') });
    // Los módulos que leen la base o arman lo que se mide van reales (con estos mismos stubs); el resto, vacío.
    const reales = { './db': D, './punto': P }, REALES = ['./acceso-db', './dinero-comun', './pedido-cancelar-comun', './config', './partes-vivas', './dias-especiales', './encargo-no-entregado-comun', './encargos-comun', './lugar-pedido', './ve-telefono', './pedido-tarde-comun', './alergia-pedido', './aceptar-solo', './foto-se-ve', './plazo-negocio', './tope-persona', './cuenta-activa', './visible-publico', './menu', './reparto-comun', './alcohol-venta', './tarjeta-viva'];
    const stubs = new Proxy({}, { has: () => true, get: (_, m) => m.startsWith('node:') ? require(m) : reales[m] ?? (REALES.includes(m) ? (reales[m] = cargar(`apps/web/lib/${m.slice(2)}.ts`, stubs)) : vacio) });
    const PED = cargar('apps/web/lib/pedir.ts', stubs), DN = cargar('apps/web/lib/direccion-negocio.ts', { './db': D });
    const yo = sql(`select id from users where phone like '+1570555%' and purged_at is null order by created_at, id limit 1`);
    dirId = sql(`insert into user_addresses (user_id, label, street, zip, city_id, geo, geo_quality) values ('${yo}', 'otra', '1 Prueba St', '18201', 'hzl', ${PT(Q)}, 'numero') returning id`).split('\n')[0];
    const b = await PED.base(D.db(), ID);
    ok(Math.abs(b.lat - C.lat) < 1e-9 && Math.abs(b.lng - C.lng) < 1e-9, 'pedir: la ficha de pedir da la celda');
    const de = await PED.dirEntrega(D.db(), yo, ID, 3, dirId);
    ok(de && de.mi === mC, `pedir: la dirección del cliente mide ${mC} mi hasta la celda (dio ${de && de.mi})`);
    const pn = await DN.direccionNegocio(ID);
    ok(Math.abs(pn.lat - E.lat) < 1e-9 && Math.abs(pn.lng - E.lng) < 1e-9, 'el panel del negocio sigue viendo su punto exacto');

    console.log('6 · Pedido y mesa por estado');
    const RSV = cargar('apps/web/lib/reservas.ts', stubs);
    const ESTADOS = ['pending', 'cancelled', 'confirmed', 'done'];
    const NP = `99${String(Date.now()).slice(-6)}`; // números de esta corrida: las operaciones no se borran y otra corrida las encontraría en otro estado
    const op = (kind, numero, st) => {
      // La operación la crea la prueba con sus columnas (no copia la de otra prueba: una base recién sembrada puede no traer ninguna, o traer una con otros cargos).
      if (!sql(`select 1 from operations where number = '${numero}'`))
        sql(`insert into operations (number, kind, mode, city_id, business_id, user_id, status, pay_mode, client_key, subtotal_cents, total_cents, details, scheduled_at, respond_by, done_at)
             values ('${numero}', '${kind}', ${kind === 'order' ? "'pickup'" : 'null'}, 'hzl', '${ID}', '${yo}', '${st}', '${kind === 'order' ? 'local' : 'none'}', gen_random_uuid(), ${kind === 'order' ? 1000 : 0}, ${kind === 'order' ? 1000 : 0}, '{}'::jsonb, now() + interval '3 days', now() + interval '2 hours', ${st === 'done' ? "now() - interval '1 hour'" : 'null'})`);
      ok(sql(`select status from operations where number = '${numero}'`) === st, `${kind} ${numero} en ${st}`);
    };
    const calle = sql(`select address from businesses where id = '${ID}'`);
    for (const [i, st] of ESTADOS.entries()) {
      const exacto = st === 'confirmed' || st === 'done';
      op('order', `${NP}${i + 1}`, st);
      const pv = await PED.pedidoDe(yo, `${NP}${i + 1}`, 'es');
      const punto = exacto ? E : C;
      ok(pv && Math.abs(pv.negocio.lat - punto.lat) < 1e-9 && Math.abs(pv.negocio.lng - punto.lng) < 1e-9 && pv.negocio.direccion === (exacto ? calle : null),
        `pedido en ${st}: ${exacto ? 'el punto y la dirección exactos' : 'la celda y sin dirección'} (dio ${pv && [pv.negocio.lat, pv.negocio.lng, pv.negocio.direccion].join(' · ')})`);
      op('table', `R-${NP}${i + 1}`, st);
      const rv = await RSV.rsvDe(yo, `R-${NP}${i + 1}`);
      ok(rv && Math.abs(rv.negocio.lat - punto.lat) < 1e-9 && Math.abs(rv.negocio.lng - punto.lng) < 1e-9 && rv.negocio.direccion === (exacto ? calle : null),
        `mesa en ${st}: ${exacto ? 'el punto y la dirección exactos' : 'la celda y sin dirección'} (dio ${rv && [rv.negocio.lat, rv.negocio.lng, rv.negocio.direccion].join(' · ')})`);
    }

    // 22 dic · Terminado hace más de un día: otra vez la celda y sin dirección (lib/lugar-pedido.ts).
    sql(`update operations set done_at = now() - interval '25 hours' where number in ('${NP}4', 'R-${NP}4')`);
    for (const [que, v] of [['pedido', await PED.pedidoDe(yo, `${NP}4`, 'es')], ['mesa', await RSV.rsvDe(yo, `R-${NP}4`)]])
      ok(v && Math.abs(v.negocio.lat - C.lat) < 1e-9 && v.negocio.direccion === null, `${que} terminado hace 25 horas: la celda y sin dirección`);

    console.log('7 · Inicio y categoría');
    const cerca = desde(0.9, true), lejos = desde(1.1, false);
    ok(millas(celda, PT(cerca)) <= 1 && millas(PT(E), PT(cerca)) > 1 && millas(celda, PT(lejos)) > 1 && millas(PT(E), PT(lejos)) < 1, 'puntos que separan la celda del punto a 1 mi');
    ok((await get('/', loc(C, 1))).includes('Cocina Punto Celda'), 'Inicio: desde su celda sale entre los cercanos');
    const corto = sql(`select short->>'es' from categories where id = (select category_id from businesses where id = '${ID}')`);
    const slug = corto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    ok((await get(`/c/${slug}?f=mi1`, loc(cerca, 1))).includes('Cocina Punto Celda'), 'categoría «a menos de 1 mi»: sale a 0.9 mi de la celda');
    ok(!(await get(`/c/${slug}?f=mi1`, loc(lejos, 1))).includes('Cocina Punto Celda'), 'categoría «a menos de 1 mi»: no sale a 1.1 mi de la celda (aunque el punto esté a menos de 1)');

    console.log('8 · Locales donde se renta espacio');
    const ACC = cargar('apps/web/app/(app)/publica/acciones.ts', new Proxy({}, { has: () => true, get: (_, m) => (m === '@/lib/db' ? D
      : m === '@/lib/cuenta' ? { yo: async () => null, dispositivo: () => '', mismoOrigen: () => true } : m === '@/lib/ubicacion' ? { ubicacion: async () => ({ ciudad: 'hzl' }) } : vacio) }));
    const hay = async () => (await ACC.anfitriones('Cocina Punto Celda', null)).some((x) => x.id === ID);
    ok(!(await hay()), 'no sale el negocio que trabaja desde casa');
    sql(`update businesses set works_from_home = false where id = '${ID}'`);
    ok(await hay(), 'control: sin «trabaja desde casa» sí sale');
    sql(`update businesses set works_from_home = true where id = '${ID}'`);

    console.log('9 · Páginas públicas sin la calle');
    const RUTAS = { 'NEG-BELL': ['', '/cita'], 'NEG-SALUD': ['', '/consulta'], 'NEG-PRO': ['', '/tramite'], 'NEG-MERC': [''], 'NEG-NOCHE': ['', '/noche'],
      'NEG-EDU': ['', '/inscribirme'], 'NEG-HOGAR': [''], 'NEG-FIESTA': [''], 'NEG-FOOD': ['/reservar'] };
    let vistas = 0;
    for (const [cat, rutas] of Object.entries(RUTAS)) {
      const [nid, dir] = sql(`select id || '|' || address from businesses where category_id = '${cat}' and status = 'active' and not works_from_home and address ~ '^[0-9]+ [^,]+,' and id <> '${CTRL}' order by id limit 1`).split('|');
      if (!nid) continue;
      const street = dir.split(',')[0];
      sql(`update businesses set works_from_home = true where id = '${nid}'`); marcados.push(nid);
      for (const r of rutas) {
        const res = await fetch(`${B}/n/${nid}${r}`, { headers: { cookie: loc(C) } });
        if (res.status === 404) continue;
        const html = await res.text();
        ok(res.ok && !html.includes(street), `${cat} /n/${nid}${r}: sin «${street}» en el HTML ni en los datos de la página`);
        vistas++;
      }
    }
    ok(vistas >= 8, `páginas públicas revisadas: ${vistas}`);
    await D.db().end?.();
    console.log(`\n${n} comprobaciones en verde`);
  } catch (e) {
    console.error(e); process.exitCode = 1;
  } finally {
    try { for (const m of marcados) sql(`update businesses set works_from_home = false where id = '${m}'`); sql(`update businesses set status = 'hidden' where id = '${ID}'`); if (dirId) sql(`update user_addresses set removed_at = now() where id = '${dirId}'`); } catch (e) { console.error('restaurar:', e.message); process.exitCode = 1; }
  }
})();
