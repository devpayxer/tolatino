// 3 dic (9w-1, decisiones AZ y BA) · La cotización del repartidor independiente: «Hecho» del bloque (plan repartidor-envios-mandao.md §8 9w-1). Contra la
// base de pruebas, con los archivos REALES (apps/web/lib/reparto-tarifas.ts y ruta-servidor.ts, transpilados con pruebas/lib/ts-servidor.cjs) y la ruta de
// un OSRM de mentira (un servidor HTTP local en un puerto libre que contesta como /route/v1/driving). TODO corre en UNA transacción que se deshace al final:
// la base queda como estaba (ni cotizaciones ni «mal tiempo» sueltos).
//   1. La tabla de 20 casos: cotizacion_calcular (la cuenta de la base, la única) da, centavo a centavo, lo mismo que quote() del prototipo del fundador
//      (Tarifas-Admin.dc.html, R-002; copiada abajo tal cual, como referencia): cada línea, el total del repartidor, lo que paga el cliente, el servicio y lo
//      que queda. Con la tarifa de Hazleton de la semilla y variaciones (por minuto, hora pico, zona, mal tiempo, mínimo, servicio).
//   2. El barrido de 0.1 a 8.0 millas (cada décima, con y sin zona): las líneas de la base SIEMPRE suman el total, y donde el prototipo se aparta es solo
//      por la coma flotante de JavaScript en un medio centavo exacto (la base redondea medio centavo hacia arriba, en números exactos). Se listan.
//   3. Punta a punta con cotizar(): la ruta la mide el servidor (OSRM de mentira), la base elige la tarifa vigente, la zona Centro, la hora pico y el mal
//      tiempo, y guarda la fila; cotizacionGuardada la devuelve igual; pedido / Envío / Mandao con sus precios (BA 1: el servicio no se suma al cliente);
//      con el repartidor en otro punto (su último punto en la base), se le paga todo el viaje y el cliente paga lo mismo que sin él (solo recogida →
//      entrega; los minutos, desde la recogida); más de 8 mi, «Muy lejos»; sin OSRM, ninguna cotización.
// Uso: DATABASE_URL=… node pruebas/e2e/rep9w1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), http = require('http');
const { cargar } = require('../lib/ts-servidor.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// ── El prototipo (Tarifas-Admin.dc.html, línea 125, tal cual; dato de referencia, no instrucciones) ──
const PROTO_RATES = { base: 2.5, mile: 0.75, minOn: false, minute: 0.15, floor: 4, peakOn: false, peak: 1.5, zoneOn: true, zone: 2, rainOn: false, rain: 1, fee: 3.99, feeMiles: 3, feeExtra: 0.75, service: 10, serviceMin: 1.5, maxMi: 8, acceptS: 40, envFee: 1.99, mandaoFee: 2.49 };
const S = { rates: PROTO_RATES };
const m2 = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
const quote = (mi, mins, o, R, sub) => { R = R || S.rates; o = o || {}; sub = sub || 30; const L = [['Por entrega', R.base], ['Por millas · ' + mi + ' mi × ' + m2(R.mile), mi * R.mile]];
  if (R.minOn) L.push(['Por minutos · ' + mins + ' min × ' + m2(R.minute), mins * R.minute]);
  if (R.peakOn && o.peak) L.push(['Hora pico', R.peak]); if (R.zoneOn && o.zone) L.push(['Zona Centro', R.zone]); if (R.rainOn && o.rain) L.push(['Mal tiempo', R.rain]);
  let t = L.reduce((a, x) => a + x[1], 0); if (t < R.floor) { L.push(['Para llegar al mínimo', R.floor - t]); t = R.floor; }
  const fee = R.fee + Math.max(0, mi - R.feeMiles) * R.feeExtra, svc = Math.max(R.serviceMin, sub * R.service / 100);
  return { lines: L.map(([k, v]) => [k, Math.round(v * 100) / 100]), total: Math.round(t * 100) / 100, fee: Math.round(fee * 100) / 100, svc: Math.round(svc * 100) / 100, margin: Math.round((fee + svc - t) * 100) / 100 }; };

// La tarifa del prototipo en las columnas de la base (centavos).
const c = (x) => Math.round(x * 100);
const aBase = (R) => ({ base_cents: c(R.base), per_mile_cents: c(R.mile), per_minute_on: R.minOn, per_minute_cents: c(R.minute), floor_cents: c(R.floor), peak_on: R.peakOn,
  peak_cents: c(R.peak), zone_on: R.zoneOn, rain_cents: c(R.rain), fee_cents: c(R.fee), fee_miles: R.feeMiles, fee_extra_cents: c(R.feeExtra), service_bp: Math.round(R.service * 100),
  service_min_cents: c(R.serviceMin), max_miles: R.maxMi, accept_seconds: R.acceptS, envio_fee_cents: c(R.envFee), mandao_fee_cents: c(R.mandaoFee) });
// Lo que el prototipo da, en centavos y con las claves de la base (el texto de cada línea lo pone la app).
const CLAVE = { 'Por entrega': 'base', 'Hora pico': 'peak', 'Zona Centro': 'zone', 'Mal tiempo': 'rain', 'Para llegar al mínimo': 'floor' };
const delProto = (q) => ({ lines: q.lines.map(([k, v]) => [CLAVE[k] ?? (k.startsWith('Por millas') ? 'miles' : k.startsWith('Por minutos') ? 'minutes' : k), c(v)]), total: c(q.total), fee: c(q.fee), svc: c(q.svc), margin: c(q.margin) });
const deBase = (j) => ({ lines: j.lines.map((l) => [l.k, l.cents]), total: j.total, fee: j.fee, svc: j.svc, margin: j.margin });

// Los 20 casos: [millas, minutos, opciones del viaje, cambios a la tarifa, subtotal del pedido en dólares]
const CASOS = [
  [1.4, 13, {}, {}, 30], [0.8, 10, {}, {}, 24], [2.2, 17, { zone: true }, {}, 14], [4.0, 26, {}, {}, 38.5], [6.4, 38, { zone: true }, {}, 80],
  [8.0, 46, {}, {}, 120], [0.2, 7, {}, {}, 5], [3.0, 21, {}, {}, 15], [3.6, 24, { peak: true }, { peakOn: true }, 30], [5.2, 32, { peak: true, zone: true, rain: true }, { peakOn: true, rainOn: true }, 45],
  [1.0, 11, {}, { minOn: true }, 30], [2.8, 20, { zone: true }, { minOn: true, zoneOn: false }, 30], [7.4, 43, { rain: true }, { rainOn: true }, 60], [1.6, 14, {}, { floor: 6 }, 22], [4.6, 29, {}, { mile: 0.70 }, 30],
  [3.2, 22, {}, { base: 3, mile: 0.8 }, 30], [5.0, 31, { zone: true }, { zone: 2.5 }, 18], [2.0, 16, {}, { service: 12, serviceMin: 2 }, 25], [6.0, 36, { peak: true }, { peakOn: true, peak: 2, minOn: true, minute: 0.2 }, 50], [0.6, 9, { zone: true, peak: true, rain: true }, {}, 12],
];

// ── OSRM de mentira: la distancia es la del círculo máximo × 1.25 y el tiempo, a 11 m/s; cuenta las llamadas. «caído» = contesta 503. ──
let llamadas = 0, caido = false;
const RT = 6371008.8, rad = (g) => (g * Math.PI) / 180;
const metros = (a, b) => { const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2; return 2 * RT * Math.asin(Math.min(1, Math.sqrt(h))) * 1.25; };
const osrm = http.createServer((req, res) => {
  llamadas++;
  const m = /^\/route\/v1\/driving\/([^?]+)\?/.exec(req.url || '');
  if (caido || !m) { res.writeHead(503); return res.end(); }
  const pts = m[1].split(';').map((p) => p.split(',').map(Number));
  const legs = pts.slice(1).map((p, i) => { const d = metros(pts[i], p); return { distance: d, duration: d / 11 }; });
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: legs.reduce((a, l) => a + l.distance, 0), legs }] }));
});

(async () => {
  await new Promise((r) => osrm.listen(0, '127.0.0.1', r));
  process.env.OSRM_URL = `http://127.0.0.1:${osrm.address().port}`;
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  // ./db de la transacción única (todo se deshace al final): db() y tx() hablan con este mismo cliente.
  let sp = 0;
  // Cada consulta suelta va en su propio savepoint: un error esperado (una cotización «muy lejos») no deja la transacción abortada.
  const suelta = async (...a) => { const n = `q${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(...a); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const base = { db: () => ({ query: suelta }), tx: async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } } };
  const RS = cargar('apps/web/lib/ruta-servidor.ts');
  const auditados = [];
  // El origen lo lee la función REAL de lib/ruta.ts (puntoDelRepartidor), con la misma base.
  const RUTA = cargar('apps/web/lib/ruta.ts', { './db': base, './admin': { auditar: async () => {} }, './config': { valores: async () => ({}) }, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './ubicacion-senales': { senalesDeUbicacion: () => [], anotarSenales: async () => {} } });
  const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': base, './ruta-servidor': RS, './ruta': RUTA, './admin': { auditar: async (_c, a) => { auditados.push(a); } } });
  try {
    const vig = (await C.query(`select id from delivery_rates where city_id = 'hzl' and effective_from <= now() order by effective_from desc, id desc limit 1`)).rows[0];
    if (!vig) throw new Error('Hazleton no tiene tarifa: falta la semilla de pruebas (infra/pruebas/semilla/0066_tarifas.sql)');
    const calcular = async (R, mi, mins, o, sub) => deBase((await C.query(
      `select cotizacion_calcular(jsonb_populate_record(r, $2::jsonb), $3::numeric, $4::integer, $5, $6::integer, $7, $8::integer) as q from delivery_rates r where r.id = $1`,
      [vig.id, JSON.stringify(aBase(R)), mi, mins, !!o.peak, o.zone ? c(R.zone) : null, !!(R.rainOn && o.rain), c(sub)])).rows[0].q);

    // 1. La semilla es la tarifa del prototipo.
    console.log('\n1. La tarifa de Hazleton de la semilla es la del prototipo');
    const t = await T.tarifaVigente('hzl');
    const esperada = aBase(PROTO_RATES);
    ok(t && Object.entries(esperada).every(([k, v]) => t[k] === v), `vigente (${t?.motivo}): ${Object.entries(esperada).filter(([k, v]) => t?.[k] !== v).map(([k]) => k).join(', ') || 'todos los campos iguales'}`);

    // 2. La tabla de 20 casos.
    console.log('\n2. La tabla de 20 casos, centavo a centavo contra quote() del prototipo');
    console.log('   #  mi   min  viaje             total   cliente  servicio  queda   líneas');
    for (const [i, [mi, mins, o, cambios, sub]] of CASOS.entries()) {
      const R = { ...PROTO_RATES, ...cambios };
      const p = delProto(quote(mi, mins, o, R, sub)), b = await calcular(R, mi, mins, o, sub);
      const igual = JSON.stringify(p) === JSON.stringify(b);
      console.log(`  ${String(i + 1).padStart(2)}  ${mi.toFixed(1)}  ${String(mins).padStart(3)}  ${(Object.keys(o).join('+') || '-').padEnd(16)}  ${(b.total / 100).toFixed(2).padStart(6)}  ${(b.fee / 100).toFixed(2).padStart(7)}  ${(b.svc / 100).toFixed(2).padStart(8)}  ${(b.margin / 100).toFixed(2).padStart(6)}   ${b.lines.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
      ok(igual, `caso ${i + 1}: la base y el prototipo dan lo mismo${igual ? '' : ` (prototipo ${JSON.stringify(p)} · base ${JSON.stringify(b)})`}`);
    }

    // 3. El barrido: las líneas suman el total; las diferencias con el prototipo son solo medio centavo de coma flotante.
    console.log('\n3. Barrido de 0.1 a 8.0 mi (con y sin zona)');
    let suman = 0, total = 0;
    const aparte = [];
    for (let k = 1; k <= 80; k++) for (const o of [{}, { zone: true }]) {
      const mi = k / 10, mins = Math.round(mi * 5 + 6), b = await calcular(PROTO_RATES, mi, mins, o, 30), p = delProto(quote(mi, mins, o, PROTO_RATES, 30));
      total++;
      if (b.lines.reduce((a, [, v]) => a + v, 0) === b.total) suman++;
      if (JSON.stringify(p) !== JSON.stringify(b)) {
        // ¿Es un medio centavo exacto? En números exactos la línea de millas (y el extra del cliente) caen en .5 de centavo.
        const medio = (k * PROTO_RATES.mile * 100) % 10 === 5 || (Math.max(0, k - 30) * 75) % 10 === 5;
        aparte.push({ mi, zona: !!o.zone, medio, proto: p.total, base: b.total });
      }
    }
    ok(suman === total, `las líneas de la base suman el total en ${suman}/${total}`);
    ok(aparte.every((x) => x.medio), `${aparte.length} de ${total} se apartan del prototipo y TODAS caen en un medio centavo exacto (la coma flotante de JavaScript redondea 1.725 a 1.72; la base, a 1.73)`);
    if (aparte.length) console.log(`     ${aparte.slice(0, 8).map((x) => `${x.mi} mi${x.zona ? ' zona' : ''}: proto ${x.proto} / base ${x.base}`).join(' · ')}${aparte.length > 8 ? ' …' : ''}`);
    ok((await calcular(PROTO_RATES, 2.3, 18, {}, 30)).lines.find(([k]) => k === 'miles')[1] === 173, '2.3 mi × $0.75 = $1.725 → $1.73 (medio centavo hacia arriba, exacto)');

    // 4. Punta a punta: cotizar() con la ruta del servidor.
    console.log('\n4. cotizar(): la ruta la mide el servidor y la base guarda la fila');
    const CENTRO = { lat: 40.9580, lng: -75.9720 }, NORTE = { lat: 40.9700, lng: -75.9790 }, OESTE = { lat: 40.9530, lng: -75.9950 }, LEJOS = { lat: 41.0800, lng: -75.8800 };
    const ruta = await RS.rutaServidor(NORTE, OESTE);
    const miEsp = Math.round((ruta.viajeMetros / 1609.344) * 10) / 10, minEsp = Math.round(ruta.viajeSegundos / 60);
    const r1 = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: NORTE, entrega: OESTE, subtotalCents: 3000 });
    ok(r1.ok, `pedido fuera del Centro: ${r1.ok ? `${r1.cot.millas} mi, ${r1.cot.minutos} min, al repartidor ${r1.cot.pagoRepartidorCents}, el cliente ${r1.cot.precioClienteCents}` : JSON.stringify(r1.msg)}`);
    const p1 = delProto(quote(miEsp, minEsp, {}, PROTO_RATES, 30));
    ok(r1.ok && r1.cot.millas === miEsp && r1.cot.minutos === minEsp, `las millas y los minutos son los de la ruta del servidor (${miEsp} mi, ${minEsp} min)`);
    ok(r1.ok && r1.cot.pagoRepartidorCents === p1.total && r1.cot.cargoClienteCents === p1.fee && r1.cot.servicioCents === p1.svc && r1.cot.plataformaCents === p1.margin,
      `pedido: lo mismo que quote(${miEsp}) del prototipo (repartidor ${p1.total}, cliente ${p1.fee}, servicio ${p1.svc}, queda ${p1.margin})`);
    ok(r1.ok && r1.cot.precioClienteCents === r1.cot.cargoClienteCents, 'pedido: el cliente paga el cargo de delivery; el 10 % de servicio NO se le suma (BA 1: es la comisión del negocio)');
    ok(r1.ok && !r1.cot.lineas.some((l) => l.k === 'zone'), 'fuera del Centro, sin línea de zona');
    const g1 = r1.ok ? await T.cotizacionGuardada(r1.cot.id) : null;
    ok(g1 && JSON.stringify(g1) === JSON.stringify(r1.cot), 'cotizacionGuardada devuelve la misma fila');
    const fila = r1.ok ? (await C.query(`select route_source, route_meters, trip_meters, trip_seconds, rate_id::text, expires_at > now() + interval '14 minutes' as vence15 from delivery_quotes where id = $1`, [r1.cot.id])).rows[0] : null;
    ok(fila && fila.route_source === 'osrm' && fila.trip_meters === ruta.viajeMetros && fila.trip_seconds === ruta.viajeSegundos && fila.rate_id === String(vig.id) && fila.vence15,
      'la fila guarda la ruta del servidor, la tarifa vigente y vence a los 15 minutos');

    const r2 = await T.cotizar({ ciudad: 'hzl', tipo: 'envio', recogida: CENTRO, entrega: NORTE });
    const r3 = await T.cotizar({ ciudad: 'hzl', tipo: 'mandao', recogida: CENTRO, entrega: NORTE });
    const z = r2.ok ? r2.cot.lineas.find((l) => l.k === 'zone') : null;
    ok(z && z.cents === 200, 'recoger en el Centro suma la zona Centro (+$2.00)');
    ok(r2.ok && r2.cot.precioClienteCents === r2.cot.pagoRepartidorCents + 199 && r2.cot.plataformaCents === 199 && r2.cot.servicioCents === 0, `Envío: repartidor + $1.99 de To'Latino (${r2.ok ? r2.cot.precioClienteCents : '?'})`);
    ok(r3.ok && r3.cot.precioClienteCents === r3.cot.pagoRepartidorCents + 249 && r3.cot.plataformaCents === 249, `Mandao: repartidor + $2.49 de To'Latino (${r3.ok ? r3.cot.precioClienteCents : '?'})`);
    if (r2.ok) {
      const mi2 = r2.cot.millas, mn2 = r2.cot.minutos, legProto = Math.round((quote(mi2, mn2, { zone: true }, PROTO_RATES).total + PROTO_RATES.envFee) * 100);
      ok(r2.cot.precioClienteCents === legProto, `el precio del tramo es el legPrice del prototipo (round(total + envFee) = ${legProto})`);
    }

    // Con el repartidor en otro punto: el origen es SU último punto en la base. Se le paga todo el viaje; el cliente paga solo recogida → entrega.
    const uRep = (await C.query(`select u.id from users u where not exists (select 1 from driver_profiles p where p.user_id = u.id)
                                   and not exists (select 1 from driver_sanctions s where s.user_id = u.id) order by u.created_at, u.id limit 1`)).rows[0].id;
    const sinPunto = await T.cotizar({ ciudad: 'hzl', tipo: 'mandao', recogida: CENTRO, entrega: NORTE, repartidor: uRep });
    ok(!sinPunto.ok && /dónde está/.test(sinPunto.msg.es) && /where that driver/.test(sinPunto.msg.en), 'un repartidor sin punto en la base: no se cotiza con origen (ES/EN)');
    await C.query(`insert into driver_profiles (user_id, city_id, display_name, online, last_geom) values ($1, 'hzl', 'Prueba rep9w1', true, st_setsrid(st_makepoint($2, $3), 4326)::geography)`, [uRep, OESTE.lng, OESTE.lat]);
    const r4 = await T.cotizar({ ciudad: 'hzl', tipo: 'mandao', recogida: CENTRO, entrega: NORTE, repartidor: uRep });
    const rr = await RS.rutaServidor(CENTRO, NORTE, OESTE);
    ok(r4.ok && r4.cot.millas === Math.round((rr.metros / 1609.344) * 10) / 10 && r4.cot.millas > (r3.ok ? r3.cot.millas : 0) && r4.cot.minutos === (r3.ok ? r3.cot.minutos : -1)
      && r4.cot.millasViaje === (r3.ok ? r3.cot.millas : -1),
      `con el repartidor en su punto de la base: ${r4.ok ? r4.cot.millas : '?'} mi de todo su viaje (${r4.ok ? r4.cot.millasViaje : '?'} de recogida a entrega), los mismos ${r3.ok ? r3.cot.minutos : '?'} min desde la recogida`);
    ok(r4.ok && r3.ok && r4.cot.pagoRepartidorCents > r3.cot.pagoRepartidorCents && r4.cot.precioClienteCents === r3.cot.precioClienteCents
      && r4.cot.plataformaCents === r4.cot.precioClienteCents - r4.cot.pagoRepartidorCents,
      `el acercamiento se le paga al repartidor (${r4.ok ? r4.cot.pagoRepartidorCents : '?'} > ${r3.ok ? r3.cot.pagoRepartidorCents : '?'}) y el cliente paga lo mismo que sin él (${r3.ok ? r3.cot.precioClienteCents : '?'}): lo pone To'Latino`);
    // Privacidad (revisión 2): el origen se comprobó al cotizar y no se guarda; queda de quién y los metros de todo el viaje.
    const orig = r4.ok ? (await C.query(`select to_jsonb(q) as j, driver_user::text as u, route_meters, trip_meters from delivery_quotes q where id = $1`, [r4.cot.id])).rows[0] : null;
    ok(orig && orig.u === uRep && orig.route_meters === rr.metros && orig.trip_meters < orig.route_meters && !('origin' in orig.j),
      `la fila guarda de quién (driver_user) y cuánto manejó (${orig?.route_meters ?? '?'} m), no dónde estaba`);

    // Hora pico y mal tiempo, desde la base.
    // El día y la hora de Hazleton, preguntados una vez (el trigger y esta comprobación miran el mismo now() de la transacción).
    const sql = async (q) => (await C.query(q)).rows[0];
    const { dia, hora } = await sql(`select extract(dow from now() at time zone 'America/New_York')::int as dia, (now() at time zone 'America/New_York')::time::text as hora`);
    const pico = (await C.query(`select exists (select 1 from delivery_rate_peaks k where k.rate_id = $1 and $2::smallint = any (k.days) and $3::time >= k.starts and $3::time < k.ends) as p`, [vig.id, dia, hora])).rows[0].p;
    const q4 = r4.ok ? (await C.query(`select peak, rain from delivery_quotes where id = $1`, [r4.cot.id])).rows[0] : null;
    ok(q4 && q4.peak === pico && !r4.cot.lineas.some((l) => l.k === 'peak'), `la hora pico la decide la base (${pico ? 'es hora pico' : 'no es hora pico'}) y no suma: está apagada en Hazleton`);
    const S0 = { id: '00000000-0000-4000-8000-000000000001', puede: () => true, cities: [] };
    const sinPermiso = await T.malTiempo({ ...S0, puede: () => false }, 'hzl', true, 2, 'Nieve en la tarde');
    ok(!sinPermiso.ok && /permiso/.test(sinPermiso.msg.es) && /permission/.test(sinPermiso.msg.en), 'sin «Planes › aprobar» no se prende el mal tiempo (ES/EN)');
    const sinMotivo = await T.malTiempo(S0, 'hzl', true, 2, ' ');
    ok(!sinMotivo.ok, 'sin motivo no se prende el mal tiempo');
    const S1 = { ...S0, id: (await C.query(`select id from users limit 1`)).rows[0].id };
    const mt = await T.malTiempo(S1, 'hzl', true, 2, 'Nieve en la tarde');
    const r5 = await T.cotizar({ ciudad: 'hzl', tipo: 'envio', recogida: CENTRO, entrega: NORTE });
    ok(mt.ok && r5.ok && r5.cot.lineas.find((l) => l.k === 'rain')?.cents === 100 && r5.cot.pagoRepartidorCents === (r2.ok ? r2.cot.pagoRepartidorCents : 0) + 100, 'con mal tiempo prendido, +$1.00 al repartidor (y se audita)');
    ok(auditados.some((a) => a.action === 'reparto.mal_tiempo.prender' && a.reason === 'Nieve en la tarde' && a.city === 'hzl'), 'la auditoría lleva el motivo');
    await T.malTiempo(S1, 'hzl', false, 0, 'Ya paró');
    const r6 = await T.cotizar({ ciudad: 'hzl', tipo: 'envio', recogida: CENTRO, entrega: NORTE });
    ok(r6.ok && !r6.cot.lineas.some((l) => l.k === 'rain'), 'al apagarlo, sin mal tiempo');
    ok(r2.ok && r5.ok && (await T.cotizacionGuardada(r2.cot.id)).pagoRepartidorCents === r2.cot.pagoRepartidorCents, 'la cotización de antes del mal tiempo no se movió');

    // Lo que no se cotiza.
    const lejos = await T.cotizar({ ciudad: 'hzl', tipo: 'mandao', recogida: CENTRO, entrega: LEJOS });
    ok(!lejos.ok && /Muy lejos: [\d.]+ mi \(hasta 8 mi\)/.test(lejos.msg.es) && /Too far/.test(lejos.msg.en), `más de 8 mi: «${lejos.ok ? '' : lejos.msg.es}»`);
    const sinTarifa = await T.cotizar({ ciudad: 'zz-no-existe', tipo: 'mandao', recogida: CENTRO, entrega: NORTE });
    ok(!sinTarifa.ok && /Todavía no hay/.test(sinTarifa.msg.es), 'una ciudad sin tarifa no cotiza');
    const antes = llamadas;
    caido = true;
    const sinRuta = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: CENTRO, entrega: NORTE, subtotalCents: 1000 });
    caido = false;
    ok(!sinRuta.ok && /ruta/.test(sinRuta.msg.es) && llamadas === antes + 1, 'OSRM caído: ninguna cotización (nada se inventa con una línea recta)');
    delete process.env.OSRM_URL;
    const sinUrl = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: CENTRO, entrega: NORTE, subtotalCents: 1000 });
    ok(!sinUrl.ok && llamadas === antes + 1, 'sin OSRM_URL: ninguna cotización');
    const malPunto = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: { lat: 'x', lng: 1 }, entrega: NORTE });
    ok(!malPunto.ok, 'un punto que no es un punto: ninguna cotización');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
    osrm.close();
  }
  console.log(`\n${fallas ? '✗' : '✓'} rep9w1: ${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
