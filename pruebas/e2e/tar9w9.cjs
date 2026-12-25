// 4 dic (9w-9) · Super Admin › Repartidores › Tarifas: «Hecho» del bloque (plan repartidor-envios-mandao.md §8 9w-9 y §6.5). Dos partes:
//   A. LA LIBRERÍA REAL (apps/web/lib/reparto-tarifas.ts) contra la base de pruebas, en UNA transacción que se deshace al final (no se confirma nada: las tarifas
//      son solo de inserción y no se pueden deshacer). El simulador (simularViaje) da lo MISMO que la cotización de verdad (cotizar → cotizar_tramo, las dos por
//      cotizacion_calcular); cambiar la tarifa cambia la SIGUIENTE cotización y no las anteriores; cada campo de la pantalla y cada interruptor por ciudad tiene su
//      efecto (tablas EFECTOS e INTERRUPTORES: las lee el guardián trianguloReparto); cada cambio lleva motivo y queda auditado; una hora pico de 10 PM a 2 AM se
//      parte en dos ventanas; la tarifa programada se cambia «a partir de» su fecha o se anula; la que otro cambió mientras tanto no se pisa; ciudad sin abrir,
//      sin permiso o ajena: nada.
//   B. LA PANTALLA SERVIDA, a 1360 y a 390 (deviceScaleFactor 2): lo que enseña el simulador es lo que da la base para esos mismos datos; tocar «+» marca el cambio
//      («1 cambio sin guardar»), el simulador lo recalcula y tacha lo anterior; revisar pide el motivo (sin él, no se guarda); una ciudad sin abrir no se elige.
//      La pantalla NO guarda (la base de pruebas no se ensucia): guardar lo prueba la parte A.
// Uso: PRUEBAS_URL=http://localhost:3160 PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/e2e/tar9w9.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), http = require('http'), { execSync } = require('child_process');
const { cargar } = require('../lib/ts-servidor.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

// EFECTOS: cada campo de la pantalla y qué cambia en la cotización (el guardián trianguloReparto exige una línea por campo de la pantalla).
const EFECTOS = ['base_cents', 'per_mile_cents', 'per_minute_cents', 'per_minute_on', 'floor_cents', 'peak_cents', 'peak_on', 'zone_on', 'zone_extra', 'rain_cents', 'fee_cents', 'fee_miles', 'fee_extra_cents',
  'service_bp', 'service_min_cents', 'envio_fee_cents', 'mandao_fee_cents', 'max_miles', 'accept_seconds',
  // 5 dic (9w-12h3) · Lo que faltaba en la pantalla: cancelar, minutos de búsqueda, vigencia del precio y «Cobrar ahora».
  'cancel_cents', 'search_minutes', 'quote_ttl_minutes', 'cashout_fixed_cents', 'cashout_threshold_cents', 'cashout_bp', 'cashout_min_cents', 'cashout_per_day'];
// PRESERVADOS: lo que la pantalla no edita y una tarifa nueva copia igual.
// (5 dic · 9w-12h3: ya nada queda fuera de la pantalla; la lista queda por si una columna nueva todavía no tiene su tarjeta.)
const PRESERVADOS = [];
// INTERRUPTORES: por ciudad, apagados de fábrica; el Super Admin los controla en Sistema › Flags (scopable) y su efecto lo prueba la suite que se nombra.
const INTERRUPTORES = ['reparto.independientes', 'reparto.envios', 'reparto.mandao', 'reparto.llamada_oculta', 'reparto.chat_cliente', 'repartidor.dinero', 'repartidor.cobrar_ahora', 'reparto.drive', 'reparto.drive_sin_cocinas_casa'];

// ── OSRM de mentira (círculo máximo × 1.25, 11 m/s) ──
const RT = 6371008.8, rad = (g) => (g * Math.PI) / 180;
const metros = (a, b) => { const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2; return 2 * RT * Math.asin(Math.min(1, Math.sqrt(h))) * 1.25; };
const osrm = http.createServer((req, res) => {
  const m = /^\/route\/v1\/driving\/([^?]+)\?/.exec(req.url || '');
  if (!m) { res.writeHead(503); return res.end(); }
  const pts = m[1].split(';').map((p) => p.split(',').map(Number));
  const legs = pts.slice(1).map((p, i) => { const d = metros(pts[i], p); return { distance: d, duration: d / 11 }; });
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: legs.reduce((a, l) => a + l.distance, 0), legs }] }));
});

async function parteA() {
  console.log('A. La librería real contra la base (una transacción que se deshace)');
  await new Promise((r) => osrm.listen(0, '127.0.0.1', r));
  process.env.OSRM_URL = `http://127.0.0.1:${osrm.address().port}`;
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const suelta = async (...a) => { const n = `q${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(...a); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const base = { db: () => ({ query: suelta }), tx: async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } } };
  const RS = cargar('apps/web/lib/ruta-servidor.ts');
  const auditados = [];
  const RUTA = cargar('apps/web/lib/ruta.ts', { './db': base, './admin': { auditar: async () => {} }, './config': { valores: async () => ({}) }, './reparto-comun': cargar('apps/web/lib/reparto-comun.ts'), './ubicacion-senales': { senalesDeUbicacion: () => [], anotarSenales: async () => {} } });
  const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': base, './ruta-servidor': RS, './ruta': RUTA, './admin': { auditar: async (_c, a) => { auditados.push(a); } } });
  const uid = (await C.query(`select id from users order by created_at, id limit 1`)).rows[0].id;
  const S1 = { id: uid, puede: () => true, cities: [] };
  const CENTRO = { lat: 40.9580, lng: -75.9720 }, ORIGEN = { lat: 40.9700, lng: -75.9790 }, DESTINO = { lat: 40.9150, lng: -75.9450 };
  try {
    // 1. Lo que la pantalla lee
    console.log('\n1. Lo que la pantalla lee (tarifaParaEditar)');
    const V = await T.tarifaParaEditar(S1, 'hzl');
    ok(V && V.ciudad.abierta && V.puedeCambiar && V.valores.per_mile_cents === 75 && V.valores.base_cents === 250 && V.valores.floor_cents === 400, 'Hazleton: la tarifa de la semilla (por entrega $2.50, por milla $0.75, mínimo $4.00)');
    const ult = (await C.query(`select id::text from delivery_rates where city_id = 'hzl' order by delivery_rates.id desc limit 1`)).rows[0].id;
    ok(V.ultima === ult && V.programada === null, 'la última versión es la que se edita; ninguna programada');
    ok(V.zonas.length === 1 && V.zonas[0].extraCents === 200 && V.picos.length === 2 && V.picos[0].desde === '11:00', 'la zona Centro (+$2.00) y las dos horas pico de la semilla');
    ok(V.malTiempo.prendido === false && V.historial.length >= 2 && V.historial.some((h) => /Subió la gasolina/.test(h.motivo) && h.cambios.some((c) => c.k === 'per_mile_cents' && c.antes === 70 && c.despues === 75)), 'mal tiempo apagado; el historial dice qué cambió (por milla 70 → 75), quién y por qué');
    ok((await T.tarifaParaEditar({ ...S1, puede: (s, a) => a === 'ver' }, 'hzl')).puedeCambiar === false && (await T.tarifaParaEditar({ ...S1, puede: () => false }, 'hzl')) === null && (await T.tarifaParaEditar({ ...S1, cities: ['rdg'] }, 'hzl')) === null,
      'sin «aprobar» solo se ve; sin «ver» o con otra ciudad, nada');

    // 2. El simulador ES la cotización
    console.log('\n2. El simulador da lo mismo que la cotización de verdad');
    const q1 = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: ORIGEN, entrega: DESTINO, subtotalCents: 3000 });
    ok(q1.ok && !q1.cot.lineas.some((l) => l.k === 'floor'), `cotización de referencia: ${q1.ok ? `${q1.cot.millas} mi, al repartidor ${q1.cot.pagoRepartidorCents}, cliente ${q1.cot.cargoClienteCents}` : JSON.stringify(q1.msg)}`);
    const pico1 = q1.ok ? q1.cot.lineas.some((l) => l.k === 'peak') : false;
    const sim = (v, o = {}) => T.simularViaje(S1, 'hzl', v, { millas: q1.cot.millas, subtotalCents: 3000, pico: false, zona: false, lluvia: false, base: V.ultima, ...o });
    const s1 = await sim(V.valores);
    ok(s1.ok && s1.nueva.totalCents === q1.cot.pagoRepartidorCents && s1.nueva.cargoCents === q1.cot.cargoClienteCents && s1.nueva.servicioCents === q1.cot.servicioCents && s1.nueva.margenCents === q1.cot.plataformaCents
      && JSON.stringify(s1.nueva.lineas.map((l) => [l.k, l.cents])) === JSON.stringify(q1.cot.lineas.map((l) => [l.k, l.cents])) && !pico1,
      'mismas líneas, repartidor, cargo, servicio y margen que cotizar() (centavo a centavo)');
    ok(s1.ok && JSON.stringify(s1.actual) === JSON.stringify(s1.nueva), 'sin cambios, «lo de antes» es igual a lo nuevo');
    const zq = await T.cotizar({ ciudad: 'hzl', tipo: 'envio', recogida: CENTRO, entrega: ORIGEN });
    const sz = await T.simularViaje(S1, 'hzl', V.valores, { millas: zq.cot.millas, subtotalCents: 0, pico: false, zona: true, lluvia: false, base: V.ultima });
    ok(zq.ok && sz.ok && sz.nueva.totalCents === zq.cot.pagoRepartidorCents && sz.nueva.lineas.some((l) => l.k === 'zone' && l.cents === 200), 'con zona: la misma línea de zona (+$2.00) y el mismo total');
    const malos = [[{ ...V.valores, per_mile_cents: -1 }, {}], [{ ...V.valores, base_cents: 1.5 }, {}], [V.valores, { millas: 0 }], [V.valores, { millas: 60 }], [V.valores, { subtotalCents: -5 }], [{ ...V.valores, peak_on: 'si' }, {}]];
    let rechazados = 0; for (const [v, o] of malos) { const r = await sim(v, o); if (!r.ok && r.msg.es && r.msg.en) rechazados++; }
    ok(rechazados === malos.length, `el simulador rechaza lo que no se podría guardar (${rechazados}/${malos.length}), en ES y EN`);
    ok(!(await T.simularViaje({ ...S1, puede: () => false }, 'hzl', V.valores, { millas: 1, subtotalCents: 0, pico: false, zona: false, lluvia: false, base: null })).ok
      && !(await T.simularViaje({ ...S1, cities: ['rdg'] }, 'hzl', V.valores, { millas: 1, subtotalCents: 0, pico: false, zona: false, lluvia: false, base: null })).ok, 'sin permiso o de otra ciudad, no simula');

    // 3. Cambiar la tarifa cambia la SIGUIENTE cotización, no las anteriores; con motivo y auditado
    console.log('\n3. Guardar una tarifa: motivo, auditoría, siguiente cotización');
    const nueva = { ...V.valores, per_mile_cents: 90 };
    const sinMotivo = await T.nuevaTarifa(S1, 'hzl', nueva, '  ', V.ultima);
    ok(!sinMotivo.ok && /por qué/.test(sinMotivo.msg.es) && /why/.test(sinMotivo.msg.en), 'sin motivo no se guarda (ES/EN)');
    ok(!(await T.nuevaTarifa({ ...S1, puede: (s, a) => a === 'ver' }, 'hzl', nueva, 'Subió la gasolina', V.ultima)).ok && !(await T.nuevaTarifa({ ...S1, cities: ['rdg'] }, 'hzl', nueva, 'Subió la gasolina', V.ultima)).ok, 'sin «Planes › aprobar» o en una ciudad ajena, no se guarda');
    const sSim = await sim(nueva);
    const g = await T.nuevaTarifa(S1, 'hzl', nueva, 'Subió la gasolina otra vez', V.ultima);
    ok(g.ok, 'la tarifa nueva se guarda');
    ok(auditados.some((a) => a.action === 'reparto.tarifa.nueva' && a.reason === 'Subió la gasolina otra vez' && a.city === 'hzl' && a.actor === uid), 'la auditoría lleva quién, la ciudad y el motivo');
    const q2 = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: ORIGEN, entrega: DESTINO, subtotalCents: 3000 });
    ok(q2.ok && q2.cot.tarifa === g.id && q2.cot.pagoRepartidorCents > q1.cot.pagoRepartidorCents && q2.cot.pagoRepartidorCents === sSim.nueva.totalCents, `la SIGUIENTE cotización ya usa la tarifa nueva (${q1.cot.pagoRepartidorCents} → ${q2.cot.pagoRepartidorCents}) y es la que el simulador había dicho`);
    const g1 = await T.cotizacionGuardada(q1.cot.id);
    ok(g1 && g1.pagoRepartidorCents === q1.cot.pagoRepartidorCents && g1.tarifa === q1.cot.tarifa, 'la cotización de antes no se movió (sigue con su tarifa y su monto)');
    const V2 = await T.tarifaParaEditar(S1, 'hzl');
    ok(V2.ultima === g.id && V2.historial[0].motivo === 'Subió la gasolina otra vez' && V2.historial[0].cambios.length === 1 && V2.historial[0].cambios[0].k === 'per_mile_cents' && V2.zonas.length === 1 && V2.picos.length === 2, 'el historial lo muestra con su motivo; la zona y las horas pico se copiaron');
    ok(PRESERVADOS.every((k) => V2.valores[k] === V.valores[k]), 'lo que la pantalla no edita queda igual (hoy la pantalla edita todas las columnas)');
    const pisa = await T.nuevaTarifa(S1, 'hzl', nueva, 'Otra persona a la vez', V.ultima);
    ok(!pisa.ok && /Alguien cambió/.test(pisa.msg.es) && /Someone changed/.test(pisa.msg.en), 'si otra persona cambió la tarifa mientras se editaba (la «última» ya no es la que se vio), no se pisa');

    // 4. El efecto de cada campo de la pantalla
    console.log('\n4. Cada campo de la tarifa tiene su efecto en la siguiente cotización');
    let vista = V2.ultima, vals = V2.valores;
    const ver = async () => { const x = await T.tarifaParaEditar(S1, 'hzl'); vista = x.ultima; vals = x.valores; return x; };
    const guardarCon = async (cambio, o = {}) => { const r = await T.nuevaTarifa(S1, 'hzl', { ...vals, ...cambio }, `Prueba de ${Object.keys(cambio).join(', ')}`, vista, o); if (!r.ok) throw new Error(`no guardó ${JSON.stringify(cambio)}: ${JSON.stringify(r.msg)}`); await ver(); };
    const cot = async (tipo, rec = ORIGEN, ent = DESTINO, sub = 3000) => { const r = await T.cotizar({ ciudad: 'hzl', tipo, recogida: rec, entrega: ent, subtotalCents: sub }); if (!r.ok) throw new Error(JSON.stringify(r.msg)); return r.cot; };
    const b0 = await cot('pedido'), e0 = await cot('envio'), m0 = await cot('mandao');
    const linea = (c, k) => c.lineas.find((l) => l.k === k)?.cents;
    await guardarCon({ base_cents: vals.base_cents + 100 });
    ok((await cot('pedido')).pagoRepartidorCents === b0.pagoRepartidorCents + 100, 'base_cents: +$1.00 por entrega → +$1.00 al repartidor');
    await guardarCon({ per_mile_cents: vals.per_mile_cents + 10 });
    ok(linea(await cot('pedido'), 'miles') === Math.round(b0.millas * vals.per_mile_cents), `per_mile_cents: la línea de millas es ${b0.millas} mi × ${vals.per_mile_cents}¢`);
    await guardarCon({ per_minute_on: true, per_minute_cents: 20 });
    const cm = await cot('pedido');
    ok(linea(cm, 'minutes') === cm.minutos * 20, 'per_minute_on + per_minute_cents: aparece la línea de minutos (min × 20¢)');
    await guardarCon({ per_minute_on: false });
    ok(linea(await cot('pedido'), 'minutes') === undefined, 'per_minute_on apagado: sin línea de minutos');
    await guardarCon({ floor_cents: 5000 });
    ok((await cot('pedido')).pagoRepartidorCents === 5000 && linea(await cot('pedido'), 'floor') > 0, 'floor_cents: si la suma da menos, se paga el mínimo ($50.00)');
    await guardarCon({ floor_cents: 400 });
    await guardarCon({ peak_on: true, peak_cents: 250 }, { picos: [{ dias: [0, 1, 2, 3, 4, 5, 6], desde: '00:00', hasta: '24:00' }] });
    ok(linea(await cot('pedido'), 'peak') === 250, 'peak_on + peak_cents (con ventana de todo el día): línea de hora pico +$2.50');
    await guardarCon({ peak_on: false });
    ok(linea(await cot('pedido'), 'peak') === undefined, 'peak_on apagado: sin hora pico');
    ok(linea(await cot('envio', CENTRO, ORIGEN), 'zone') === 200, 'zone_on prendido: recoger en el Centro suma la zona (+$2.00)');
    await guardarCon({ zone_on: true }, { zonaExtraCents: 500 });
    ok(linea(await cot('envio', CENTRO, ORIGEN), 'zone') === 500 && (await ver()).zonas[0].extraCents === 500, 'zone_extra: el extra de la zona cambia a +$5.00 (misma zona, versión nueva)');
    const aZ = auditados.filter((x) => x.action === 'reparto.tarifa.nueva').pop();
    ok(aZ && aZ.before.zonas[0].extra === 200 && aZ.after.zonas[0].extra === 500 && Array.isArray(aZ.after.picos) && Array.isArray(aZ.before.picos), 'la auditoría guarda el cambio de zona (antes +$2.00, después +$5.00) y las horas pico');
    await guardarCon({ zone_on: false });
    ok(linea(await cot('envio', CENTRO, ORIGEN), 'zone') === undefined, 'zone_on apagado: sin zona');
    await guardarCon({ rain_cents: 250 });
    const mt = await T.malTiempo(S1, 'hzl', true, 3, 'Nieve en la tarde');
    const V3 = await T.tarifaParaEditar(S1, 'hzl');
    ok(mt.ok && V3.malTiempo.prendido && V3.malTiempo.hasta && linea(await cot('pedido'), 'rain') === 250, 'rain_cents + mal tiempo prendido: línea de mal tiempo +$2.50, y la pantalla lo lee con mal_tiempo_en (hasta cuándo)');
    ok(auditados.some((a) => a.action === 'reparto.mal_tiempo.prender' && a.reason === 'Nieve en la tarde'), 'prender el mal tiempo queda auditado con su motivo');
    ok(!(await T.malTiempo(S1, 'hzl', true, 3, '')).ok && !(await T.malTiempo(S1, 'hzl', true, 99, 'Mucho')).ok, 'sin motivo, o por más de 24 horas, no se prende');
    await T.malTiempo(S1, 'hzl', false, 0, 'Ya paró');
    ok(linea(await cot('pedido'), 'rain') === undefined && (await ver()) && (await T.tarifaParaEditar(S1, 'hzl')).malTiempo.prendido === false, 'apagarlo: sin línea de mal tiempo y la pantalla lo dice');
    const antes = await cot('pedido');
    await guardarCon({ fee_cents: vals.fee_cents + 100 });
    ok((await cot('pedido')).cargoClienteCents === antes.cargoClienteCents + 100, 'fee_cents: +$1.00 al cargo de delivery del cliente');
    await guardarCon({ fee_miles: 0 });
    const cfm = await cot('pedido');
    ok(cfm.cargoClienteCents === vals.fee_cents + Math.round(cfm.millasViaje * vals.fee_extra_cents), `fee_miles: con 0 millas incluidas, todas las millas pagan el extra (${cfm.millasViaje} mi)`);
    await guardarCon({ fee_extra_cents: vals.fee_extra_cents + 25 });
    const cfe = await cot('pedido');
    ok(cfe.cargoClienteCents === vals.fee_cents + Math.round(cfe.millasViaje * vals.fee_extra_cents), 'fee_extra_cents: el extra por milla sube');
    await guardarCon({ service_bp: 2000 });
    ok((await cot('pedido')).servicioCents === 600, 'service_bp: 20 % de $30.00 = $6.00');
    await guardarCon({ service_min_cents: 900 });
    ok((await cot('pedido', ORIGEN, DESTINO, 1000)).servicioCents === 900, 'service_min_cents: en un pedido chico, el mínimo ($9.00)');
    await guardarCon({ envio_fee_cents: vals.envio_fee_cents + 100 });
    const e1 = await cot('envio');
    ok(e1.precioClienteCents === e1.pagoRepartidorCents + vals.envio_fee_cents && e1.plataformaCents === vals.envio_fee_cents, 'envio_fee_cents: el cargo por envío de negocio sube');
    await guardarCon({ mandao_fee_cents: vals.mandao_fee_cents + 100 });
    const m1 = await cot('mandao');
    ok(m1.precioClienteCents === m1.pagoRepartidorCents + vals.mandao_fee_cents && m1.plataformaCents === vals.mandao_fee_cents, 'mandao_fee_cents: el cargo por Mandao sube');
    ok(e0.plataformaCents !== e1.plataformaCents && m0.plataformaCents !== m1.plataformaCents, 'y los dos cambiaron respecto a la cotización de antes');
    await guardarCon({ max_miles: 0.5 });
    const lejos = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: ORIGEN, entrega: DESTINO, subtotalCents: 3000 });
    ok(!lejos.ok && /Muy lejos/.test(lejos.msg.es), `max_miles: con 0.5 mi, este viaje ya no se cotiza («${lejos.ok ? '' : lejos.msg.es}»)`);
    await guardarCon({ max_miles: 8 });
    await guardarCon({ accept_seconds: 90 });
    const fn = (await C.query(`select count(*)::int as n from pg_proc where proname = 'despacho_ofrecer' and prosrc like '%r.accept_seconds%'`)).rows[0].n;
    const dsp = require('fs').readFileSync(path.join(RAIZ, 'pruebas/alreves/alrevesDespacho.cjs'), 'utf8');
    ok(vals.accept_seconds === 90 && (await T.tarifaVigente('hzl')).accept_seconds === 90 && fn === 1 && dsp.includes('ok(dura === acc'), 'accept_seconds: la tarifa vigente trae 90 s, despacho_ofrecer (0271) los lee de ella y alrevesDespacho prueba que la oferta vence a esos segundos');

    // 4b. (5 dic · 9w-12h3) Cancelar, búsqueda, vigencia del precio y «Cobrar ahora»: cada uno llega a donde se lee.
    console.log('\n4b. Cancelar, búsqueda, vigencia del precio y «Cobrar ahora»');
    await guardarCon({ cancel_cents: 350 });
    const qCan = await cot('pedido');
    const rCan = (await C.query(`select r.cancel_cents from delivery_quotes q join delivery_rates r on r.id = q.rate_id where q.id = $1::bigint`, [qCan.id])).rows[0];
    ok(rCan.cancel_cents === 350 && vals.cancel_cents === 350, 'cancel_cents: la cotización siguiente lleva la tarifa con $3.50 de cancelación (de ahí la lee cancelarMandao)');
    await guardarCon({ search_minutes: 25 });
    const rBus = (await C.query(`select search_minutes from reparto_tarifa_vigente('hzl')`)).rows[0];
    const fnBus = (await C.query(`select count(*)::int as n from pg_proc where prosrc like '%r.search_minutes%'`)).rows[0].n;
    ok(rBus.search_minutes === 25 && vals.search_minutes === 25 && fnBus >= 1, 'search_minutes: la tarifa vigente trae 25 minutos y la búsqueda del despacho (0280) los lee de ella');
    await guardarCon({ quote_ttl_minutes: 40 });
    const qTtl = await cot('pedido');
    const rTtl = (await C.query(`select extract(epoch from (expires_at - created_at))::int / 60 as min from delivery_quotes where id = $1::bigint`, [qTtl.id])).rows[0];
    ok(rTtl.min === 40 && vals.quote_ttl_minutes === 40, 'quote_ttl_minutes: la cotización siguiente vale 40 minutos (expires_at − created_at)');
    const cargo = async (monto) => (await C.query(`select driver_cobro_cargo(reparto_tarifa_vigente('hzl'), $1::integer) as c`, [monto])).rows[0].c;
    // BJ (0317) · Sin pérdida contra el pago al momento (25 ¢ + 1.5 %, mínimo 50 ¢): con umbral $10, el % de encima cubre 75 ¢ desde $10.01 (al menos 7.4 %).
    await guardarCon({ cashout_threshold_cents: 1000, cashout_fixed_cents: 123, cashout_bp: 800 });
    ok((await cargo(500)) === 123 && vals.cashout_fixed_cents === 123, 'cashout_fixed_cents: hasta el umbral el cargo de «Cobrar ahora» es el fijo ($1.23)');
    ok((await cargo(10000)) === 800 && vals.cashout_bp === 800, 'cashout_bp: pasado el umbral el cargo es el 8% de lo que se cobra ($8.00 de $100.00)');
    await guardarCon({ cashout_threshold_cents: 2000 });   // con umbral $20 (un umbral de $3 ya no cabe: en $5 haría falta 15 %, BJ)
    ok((await cargo(2500)) === 200 && vals.cashout_threshold_cents === 2000, 'cashout_threshold_cents: con el umbral en $20.00, un cobro de $25.00 ya paga el porcentaje (8% = $2.00), no el fijo ($1.23)');
    await guardarCon({ cashout_min_cents: 700, cashout_per_day: 2 });
    const rCo = (await C.query(`select cashout_min_cents, cashout_per_day from reparto_tarifa_vigente('hzl')`)).rows[0];
    const fnCo = (await C.query(`select count(*)::int as n from pg_proc where proname = 'driver_cobro_ahora' and prosrc like '%r.cashout_min_cents%' and prosrc like '%r.cashout_per_day%'`)).rows[0].n;
    ok(rCo.cashout_min_cents === 700 && vals.cashout_min_cents === 700 && fnCo === 1, 'cashout_min_cents: la tarifa vigente trae $7.00 y driver_cobro_ahora (0274) lo lee de ella');
    ok(rCo.cashout_per_day === 2 && vals.cashout_per_day === 2 && fnCo === 1, 'cashout_per_day: la tarifa vigente trae 2 veces al día y driver_cobro_ahora (0274) lo lee de ella');
    const sinTxB = await T.nuevaTarifa({ ...S1, puede: (a, b) => !(a === 'tx' && b === 'aprobar') }, 'hzl', { ...vals, cashout_fixed_cents: 99 }, 'Prueba sin Transacciones', vista);
    ok(!sinTxB.ok && /Transacciones/.test(sinTxB.msg.es) && /Transactions/.test(sinTxB.msg.en), 'los montos de «Cobrar ahora» también piden «Transacciones › aprobar» (ES/EN)');
    const fuera = [['cancel_cents', 2001], ['search_minutes', 0], ['quote_ttl_minutes', 1441], ['cashout_bp', 1001], ['cashout_per_day', 11]];
    let rechazo = 0; for (const [k, x] of fuera) { const r = await T.nuevaTarifa(S1, 'hzl', { ...vals, [k]: x }, 'Prueba fuera de límite', vista); if (!r.ok) rechazo++; }
    ok(rechazo === fuera.length, `fuera de sus límites no se guarda (${rechazo}/${fuera.length}): lo mismo que exige la base`);

    // 5. Hora pico que cruza la medianoche: se parte en dos ventanas, sin migración
    console.log('\n5. Una hora pico de 10 PM a 2 AM');
    const p = T.partirPico({ dias: [5], desde: '22:00', hasta: '02:00' });
    ok(p.length === 2 && p[0].hasta === '24:00' && p[1].desde === '00:00' && p[1].dias[0] === 6, 'viernes 22:00–02:00 → viernes 22:00–24:00 y sábado 00:00–02:00');
    ok(T.partirPico({ dias: [6], desde: '22:00', hasta: '02:00' })[1].dias[0] === 0, 'el sábado cruza al domingo');
    ok(T.partirPico({ dias: [1], desde: '22:00', hasta: '00:00' }).length === 1 && T.partirPico({ dias: [1], desde: '11:00', hasta: '14:00' }).length === 1, 'hasta las 00:00 es una ventana hasta las 24:00; la que no cruza queda igual');
    const u = T.unirPicos(p);
    ok(u.length === 1 && u[0].cruza && u[0].desde === '22:00' && u[0].hasta === '02:00', 'para enseñarla, vuelve a ser una sola: 22:00–02:00');
    await guardarCon({ peak_on: true }, { picos: [{ dias: [5], desde: '22:00', hasta: '02:00' }] });
    const Vp = await ver(), Xp = await T.tarifaParaEditar(S1, 'hzl');
    ok(Xp.picos.length === 1 && Xp.picos[0].cruza && Xp.picos[0].desde === '22:00' && Xp.picos[0].hasta === '02:00', 'guardada y leída de la base: una ventana que cruza');
    const dentro = async (dow, h) => (await C.query(`select exists (select 1 from delivery_rate_peaks k where k.rate_id = $1::bigint and $2::smallint = any (k.days) and $3::time >= k.starts and $3::time < k.ends) as p`, [Vp.ultima, dow, h])).rows[0].p;
    ok((await dentro(5, '23:59:59')) && (await dentro(6, '00:00')) && (await dentro(6, '01:59:59')) && !(await dentro(6, '02:00')) && !(await dentro(5, '21:59')) && !(await dentro(5, '01:00')), 'la base la cubre: vie 23:59:59 y sáb 00:00–01:59:59 dentro; sáb 02:00, vie 21:59 y vie 01:00 fuera');
    ok(!(await T.nuevaTarifa(S1, 'hzl', vals, 'Ventana rota', vista, { picos: [{ dias: [1], desde: '10:00', hasta: '10:00' }] })).ok && !(await T.nuevaTarifa(S1, 'hzl', vals, 'Hora imposible', vista, { picos: [{ dias: [1], desde: '25:00', hasta: '26:00' }] })).ok, 'una ventana de cero minutos o una hora imposible no entran');

    // 6. Tarifa programada
    console.log('\n6. Con una tarifa programada');
    const en2d = new Date(Date.now() + 2 * 86400000).toISOString();
    await guardarCon({ per_mile_cents: 80 }, { desde: en2d });
    const Xg = await T.tarifaParaEditar(S1, 'hzl');
    ok(Xg.programada && Xg.programada.id === Xg.ultima && Xg.historial[0].programada, 'la pantalla sabe que hay una programada (con su fecha) y la marca en el historial');
    const antes2 = await T.nuevaTarifa(S1, 'hzl', { ...Xg.valores, per_mile_cents: 85 }, 'Empieza antes', Xg.ultima);
    ok(!antes2.ok && /programada/.test(antes2.msg.es) && /scheduled/.test(antes2.msg.en), 'cambiarla sin la fecha: «hay una tarifa programada…» (ES/EN)');
    const desde = await T.nuevaTarifa(S1, 'hzl', { ...Xg.valores, per_mile_cents: 85 }, 'A partir de su fecha', Xg.ultima, { desde: Xg.programada.desde });
    ok(desde.ok, 'cambiarla «a partir de» la fecha de la programada sí entra');
    const Xh2 = await T.tarifaParaEditar(S1, 'hzl');
    const porId = await T.nuevaTarifa(S1, 'hzl', { ...Xh2.valores, per_mile_cents: 86 }, 'A partir de su id', Xh2.ultima, { aPartirDe: Xh2.programada.id });
    const filaP = (await C.query(`select (select effective_from from delivery_rates where id = $1::bigint) = (select effective_from from delivery_rates where id = $2::bigint) as igual`, [Xh2.programada.id, porId.id ?? 0])).rows[0];
    ok(porId.ok && filaP.igual, 'cambiarla por su id: la nueva nace con la fecha EXACTA de la base (sin recortar microsegundos)');
    ok(!(await T.nuevaTarifa(S1, 'hzl', Xh2.valores, 'Id que no existe', (await T.tarifaParaEditar(S1, 'hzl')).ultima, { aPartirDe: '999999999' })).ok, 'por un id que no existe, no entra');
    const Xh = await T.tarifaParaEditar(S1, 'hzl');
    const an = await T.anularTarifa(S1, 'hzl', Xh.ultima, 'Se programó por error');
    const Xi = await T.tarifaParaEditar(S1, 'hzl');
    ok(an.ok && Xi.ultima !== Xh.ultima && Xi.historial.some((h) => h.anulada && h.motivo === 'Se programó por error'), 'anular la programada: deja de contar y el historial dice quién y por qué');
    const vig = (await C.query(`select id::text from delivery_rates where city_id = 'hzl' and effective_from <= now() order by effective_from desc, delivery_rates.id desc limit 1`)).rows[0].id;
    const anuV = await T.anularTarifa(S1, 'hzl', vig, 'Se programó por error');
    ok(!anuV.ok && /ya entró en vigor/.test(anuV.msg.es) && /already in effect/.test(anuV.msg.en), 'una que ya está en vigor no se anula (motivo válido: lo rechaza la regla de «en vigor», no la del motivo)' + (anuV.ok ? '' : ' «' + anuV.msg.es + '»'));
    ok(!(await T.anularTarifa(S1, 'hzl', vig, 'x ')).ok && (await C.query(`select 1 from delivery_rate_voids where rate_id = $1::bigint`, [vig])).rowCount === 0, 'y sin motivo tampoco (y la vigente no quedó anulada)');

    // 7. Ciudad sin abrir
    console.log('\n7. Ciudad sin abrir');
    await C.query(`update cities set status = 'soon' where id = 'hzl'`);
    const Xs = await T.tarifaParaEditar(S1, 'hzl'), ci = (await T.ciudadesDeTarifas(S1)).find((c) => c.id === 'hzl');
    const sinAbrir = await T.nuevaTarifa(S1, 'hzl', Xs.valores, 'Con la ciudad cerrada', Xs.ultima);
    ok(Xs.puedeCambiar === false && ci.abierta === false && !sinAbrir.ok && /no está abierta/.test(sinAbrir.msg.es) && /isn't open/.test(sinAbrir.msg.en), 'la pantalla no la deja editar y el servidor rechaza el cambio (ES/EN)');
    await C.query(`update cities set status = 'beta' where id = 'hzl'`);
    const Xb = await T.tarifaParaEditar(S1, 'hzl');
    ok(Xb.puedeCambiar === true && Xb.ciudad.abierta === true, 'una ciudad en beta sí se edita (ya recibe a sus invitados; la tarifa se afina antes de abrir)');
    await C.query(`update cities set status = 'on' where id = 'hzl'`);

    // 7a. Lo que el servidor comprueba aunque la pantalla no lo ofrezca (revisión de Opus)
    console.log('\n7a. Servidor: nada a medias, horas, ciudad cerrada, fecha pasada, «Cobrar ahora», picos que se pisan');
    ok(['.5', '-3', '', ' ', '1h', '1 2', '123', 'x'].every((h) => T.horasValidas(h) === null) && T.horasValidas('3') === 3 && T.horasValidas(' 12 ') === 12 && T.horasValidas(5) === null, 'las horas del mal tiempo: «.5», «-3», «1h», vacío y «123» se rechazan; «3» y «12» valen');
    await C.query(`update cities set status = 'soon' where id = 'hzl'`);
    const aCer = await T.anularTarifa(S1, 'hzl', '1', 'Con la ciudad cerrada'), mCer = await T.malTiempo(S1, 'hzl', true, 2, 'Con la ciudad cerrada');
    ok(!aCer.ok && /no está abierta/.test(aCer.msg.es) && !mCer.ok && /no está abierta/.test(mCer.msg.es) && /isn't open/.test(mCer.msg.en), 'anular y mal tiempo también piden la ciudad abierta (en el servidor)');
    await C.query(`update cities set status = 'on' where id = 'hzl'`);
    for (let i = 0; i < 4; i++) { const xp = await T.tarifaParaEditar(S1, 'hzl'); if (!xp.programada) break; await T.anularTarifa(S1, 'hzl', xp.programada.id, 'Limpiar las programadas de prueba'); }
    const Xz = await T.tarifaParaEditar(S1, 'hzl');
    ok(!Xz.programada, 'sin tarifas programadas antes de seguir (las anuladas de la sección 6)');
    const nTar = async () => (await C.query(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).rows[0].n;
    const pasada = await T.nuevaTarifa(S1, 'hzl', Xz.valores, 'Fecha pasada', Xz.ultima, { desde: new Date(Date.now() - 5000).toISOString() });
    ok(!pasada.ok && /pasada/.test(pasada.msg.es), 'una fecha de inicio apenas en el pasado (5 s) se rechaza');
    const sinTx = { ...S1, puede: (r, a) => r === 'plan' || (r === 'tx' && false) };
    const n0 = await nTar(), cash = await T.nuevaTarifa(sinTx, 'hzl', { ...Xz.valores, cashout_bp: Xz.valores.cashout_bp - 10 }, 'Cambio de Cobrar ahora', Xz.ultima);
    ok(!cash.ok && /Cobrar ahora/.test(cash.msg.es) && (await nTar()) === n0, 'los montos de «Cobrar ahora» piden también «Transacciones › aprobar» (y no se escribió nada)');
    const solape = await T.nuevaTarifa(S1, 'hzl', Xz.valores, 'Picos que se pisan', Xz.ultima, { picos: [{ dias: [1], desde: '10:00', hasta: '14:00' }, { dias: [1, 2], desde: '13:00', hasta: '16:00' }] });
    ok(!solape.ok && /se pisan/.test(solape.msg.es) && (await nTar()) === n0, 'dos horas pico que se pisan el mismo día no se guardan');
    // Nada a medias: con DOS zonas, cambiar «el» extra no se puede; la tarifa tampoco se guarda a medias (antes del insert, no después).
    const dos = await T.nuevaTarifa(S1, 'hzl', Xz.valores, 'Dos zonas de prueba', Xz.ultima, { zonas: [
      { nombre: 'Norte', extraCents: 100, poligono: [{ lat: 40.97, lng: -75.99 }, { lat: 40.97, lng: -75.97 }, { lat: 40.99, lng: -75.97 }] },
      { nombre: 'Sur', extraCents: 300, poligono: [{ lat: 40.90, lng: -75.99 }, { lat: 40.90, lng: -75.97 }, { lat: 40.92, lng: -75.97 }] }] });
    ok(dos.ok, 'una tarifa con dos zonas entra (por la API, la pantalla no las edita)');
    const Xd = await T.tarifaParaEditar(S1, 'hzl'), nd = await nTar(), ad = auditados.length;
    const medio = await T.nuevaTarifa(S1, 'hzl', Xd.valores, 'Extra con dos zonas', Xd.ultima, { zonaExtraCents: 500 });
    ok(!medio.ok && /una sola zona/.test(medio.msg.es) && (await nTar()) === nd && auditados.length === ad && (await T.tarifaParaEditar(S1, 'hzl')).ultima === Xd.ultima, 'extra de zona con dos zonas: se rechaza ANTES de escribir (ni tarifa nueva, ni auditoría, la última sigue igual)');
    const Xv = await T.tarifaParaEditar(S1, 'hzl');
    const vuelta = await T.nuevaTarifa(S1, 'hzl', Xv.valores, 'Una zona otra vez', Xv.ultima, { zonas: [{ nombre: 'Centro', extraCents: 200, poligono: [{ lat: 40.95, lng: -75.98 }, { lat: 40.95, lng: -75.96 }, { lat: 40.97, lng: -75.96 }] }] });
    ok(vuelta.ok, 'se vuelve a una zona (para seguir con las demás comprobaciones)');

    // 7b. Pausar pagos (Repartidor 360°): motivo, su propia cuenta, la ciudad del rol
    console.log('\n7b. Pausar pagos de un repartidor');
    const D = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': base, './admin': { auditar: async (_c, a) => { auditados.push(a); } }, './cobro-fuera': { SIN_RESPUESTA: new Set() }, './pagos/pasarela': { pasarela: {} }, './pagos/verificacion': {}, './cobros': {}, './dinero-alertas': { cerrarAlertaSola: async () => false } });
    const uRep = (await C.query(`select id::text from users u where id <> $1 and not exists (select 1 from driver_stripe_accounts a where a.user_id = u.id) and not exists (select 1 from driver_profiles p where p.user_id = u.id) order by u.created_at, u.id limit 1`, [uid])).rows[0].id;
    await C.query(`insert into driver_profiles (user_id, city_id, display_name) values ($1, 'hzl', 'Prueba pausa')`, [uRep]);
    await C.query(`insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, simulated) values ($1, 'hzl', 'acct_sim_9w9pausa', true)`, [uRep]);
    const aud0 = auditados.length;
    ok(!(await D.pausarPagos(S1, uRep, true, 'ab')).ok, 'pausar pagos sin motivo (menos de 3 letras) no pasa');
    ok(!(await D.pausarPagos({ ...S1, puede: (s, a) => a === 'ver' }, uRep, true, 'Revisión de la cuenta')).ok, 'pausar pagos sin permiso (Transacciones › aprobar) no pasa');
    ok(!(await D.pausarPagos(S1, uid, true, 'Revisión de la cuenta')).ok, 'su propia cuenta no la pausa');
    const ot = await D.pausarPagos({ ...S1, cities: ['rdg'] }, uRep, true, 'Revisión de la cuenta');
    ok(!ot.ok && /ciudad tuya/.test(ot.msg.es) && /isn't in one of your cities/.test(ot.msg.en), 'otra ciudad: lo dice claro (no «ya estaba así»)');
    const uSin = (await C.query(`select id::text from users u where id not in ($1, $2) and not exists (select 1 from driver_stripe_accounts a where a.user_id = u.id) order by u.created_at, u.id limit 1`, [uid, uRep])).rows[0].id;
    const sc = await D.pausarPagos(S1, uSin, true, 'Revisión de la cuenta');
    ok(!sc.ok && /cuenta de pagos/.test(sc.msg.es), 'sin cuenta de pagos: lo dice (no «ya estaba así»)');
    ok(!(await D.saldoRepartidor({ ...S1, cities: ['rdg'] }, uRep)) && !!(await D.saldoRepartidor(S1, uRep)) && !!(await D.saldoRepartidor({ ...S1, cities: ['hzl'] }, uRep)), 'el saldo de una persona solo lo ve el equipo de su ciudad');
    ok((await D.movimientos({ staff: { ...S1, cities: ['rdg'] } }, uRep)) === null && (await D.movimientos({ staff: S1 }, uRep)) !== null, 'y su libro también');
    ok(!(await D.pausarPagos({ ...S1, cities: ['rdg'] }, uRep, true, 'Revisión de la cuenta')).ok && (await C.query(`select payouts_paused from driver_stripe_accounts where user_id = $1`, [uRep])).rows[0].payouts_paused === false, 'una ciudad que no es la del rol no la pausa');
    ok(auditados.length === aud0, 'lo que no pasó no dejó auditoría');
    ok((await D.pausarPagos(S1, uRep, true, 'Revisión de la cuenta')).ok, 'pausar con motivo, con permiso y en su ciudad pasa');
    const pa = auditados.slice(aud0).find((x) => x.action === 'repartidor.pagos_pausa');
    ok(pa && pa.reason === 'Revisión de la cuenta' && pa.targetId === uRep, 'la pausa quedó auditada con su motivo');
    ok((await D.pausarPagos(S1, uRep, false, 'Datos confirmados')).ok && !(await D.pausarPagos(S1, uRep, false, 'Datos confirmados')).ok, 'reanudar con motivo pasa; reanudar otra vez, no (ya estaba así)');

    // 8. Interruptores por ciudad
    console.log('\n8. Los interruptores: apagados de fábrica, por ciudad, y el Super Admin los controla');
    for (const k of INTERRUPTORES) {
      const f = (await C.query(`select enabled, scopable from feature_flags where key = $1`, [k])).rows[0];
      ok(f && f.enabled === false && f.scopable === true, `${k}: existe, apagado de fábrica y se acota por ciudad (Sistema › Flags)`);
    }
    for (const k of ['reparto.independientes', 'reparto.envios', 'reparto.mandao', 'reparto.llamada_oculta', 'reparto.chat_cliente']) {
      const apagado = (await C.query(`select flag_en_ciudad($1, 'hzl') as a, flag_en_ciudad($1, 'rdg') as b`, [k])).rows[0];
      await C.query(`update feature_flags set enabled = true, scope = 'city', cities = '{hzl}' where key = $1`, [k]);
      const prendido = (await C.query(`select flag_en_ciudad($1, 'hzl') as a, flag_en_ciudad($1, 'rdg') as b`, [k])).rows[0];
      ok(!apagado.a && !apagado.b && prendido.a === true && prendido.b === false, `${k}: prendido solo en Hazleton, Reading sigue apagada`);
    }
    // Configuración: las claves de 0269, 0271, 0272 y 0273 se ven y se cambian en el catálogo.
    const cfg = (await C.query(`select key, editable from config_keys where key = any ($1)`, [['despacho_programado_min', 'despacho_punto_seg', 'despacho_vencidas_desconectan', 'despacho_ronda_n', 'docs_rep_retener_dias', 'antecedentes_espera_dias', 'antecedentes_renovar_dias', 'repartidor_pago_dia', 'connect_cuenta_mes_cents', 'connect_pago_cents', 'connect_instant_bp', 'connect_tope_mes_cents']])).rows;
    ok(cfg.length === 12 && cfg.every((x) => x.editable === (x.key !== 'repartidor_pago_dia')), `Configuración trae las 12 claves del reparto, editables salvo el día del pago (fijo los lunes por decisión del fundador) (${cfg.length})`);
  } catch (e) {
    checks++; fallas++; console.log(`  ✗ CORTADA la parte A tras ${checks - 1} comprobaciones: ${e.stack || e.message}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
    osrm.close();
  }
}

async function parteB() {
  console.log('\nB. La pantalla servida (1360 y 390)');
  const { chromium } = require('playwright');
  const OUT = ENT.OUT, B = ENT.B;
  const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, b]);
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await dormir(250); } return false; };
  const dinero = (c) => `$${(c / 100).toFixed(2)}`;
  const br = await chromium.launch();
  try {
    for (const [nom, o] of [['escritorio', { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }], ['teléfono', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), p = await ctx.newPage();
      sql(`delete from otp_codes`);
      await p.goto(B + '/entrar');
      const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(p, '/api/cuenta/verificar', { telefono: '5705550199', codigo: a.codigoPrueba });
      await p.goto(B + '/admin/repartidores');
      ok(await espera(async () => (await p.locator('body').innerText()).includes('Tarifas')), 'Repartidores trae la pestaña «Tarifas» para quien tiene «Planes › ver»');
      await p.goto(B + '/admin/repartidores/tarifas');
      const txt = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
      ok(await espera(async () => /Lo que gana el independiente/.test(await txt()) && /Límites/.test(await txt())), 'las cinco tarjetas del diseño');
      const t = await txt();
      ok(['Lo que gana el independiente', 'Extras', 'Lo que paga el cliente', 'Envíos y Mandaos', 'Límites', 'Historial', 'SIMULADOR · UN VIAJE', 'Propina', 'SIEMPRE'].every((x) => t.includes(x)), 'cada tarjeta, el historial, el simulador y la propina «100 % del repartidor, siempre»');
      // El simulador = la base (3 mi, pedido de $30, zona Centro puesta, hora pico apagada en Hazleton)
      const esperado = JSON.parse(sql(`select cotizacion_calcular(r, 3.0, 21, true, 200, false, 3000)::text from delivery_rates r where city_id = 'hzl' and effective_from <= now() and not exists (select 1 from delivery_rate_voids v where v.rate_id = r.id) order by effective_from desc, id desc limit 1`));
      const total = () => p.locator('[data-sim=total]').first().innerText();
      ok(await espera(async () => (await total()) === dinero(esperado.total)), `el simulador dice ${dinero(esperado.total)} al repartidor: lo mismo que cotizacion_calcular en la base (${await total()})`);
      ok((await p.locator('[data-sim=fee]').first().innerText()) === dinero(esperado.fee) && (await p.locator('[data-sim=margen]').first().innerText()) === dinero(esperado.margin), `el cliente paga ${dinero(esperado.fee)} y To'Latino gana ${dinero(esperado.margin)}, igual que la base`);
      ok(!/CON TUS CAMBIOS|cambio sin guardar/.test(await txt()), 'sin cambios, no hay barra de «cambios sin guardar»');
      // Tocar «+» en Por milla
      await p.getByRole('button', { name: 'Por milla +' }).click();
      ok(await espera(async () => /1 cambio sin guardar/.test(await txt())), 'tocar «+» en «Por milla»: «1 cambio sin guardar»');
      ok(await p.locator('[data-cambiado="1"]').count() === 1, 'la fila cambiada lleva su punto');
      const nuevo = JSON.parse(sql(`select cotizacion_calcular(jsonb_populate_record(r, '{"per_mile_cents": 80}'::jsonb), 3.0, 21, true, 200, false, 3000)::text from delivery_rates r where city_id = 'hzl' order by r.id desc limit 1`));
      ok(await espera(async () => (await total()) === dinero(nuevo.total)), `el simulador recalcula con el cambio: ${dinero(nuevo.total)} (la base dice lo mismo)`);
      ok(/CON TUS CAMBIOS/.test(await txt()) && (await p.locator('text=' + dinero(esperado.total)).count()) >= 1, 'dice «con tus cambios» y deja tachado lo de antes');
      await p.screenshot({ path: `${OUT}tar9w9-${nom === 'teléfono' ? 'tel' : 'esc'}-cambio.png` });
      // Revisar: pide el motivo
      await p.getByRole('button', { name: 'Revisar y guardar' }).click();
      ok(await espera(async () => /Por milla \$0\.75 → \$0\.80/.test(await txt())), 'revisar enseña «Por milla $0.75 → $0.80»');
      ok(/Se aplica a los pedidos nuevos desde ahora/.test(await txt()), 'y dice que se aplica a los pedidos nuevos');
      const guardar = p.getByRole('button', { name: /^Guardar$/ }).last();
      ok(await guardar.isDisabled(), 'sin motivo, «Guardar» está apagado');
      await p.screenshot({ path: `${OUT}tar9w9-${nom === 'teléfono' ? 'tel' : 'esc'}-motivo.png` });
      await p.getByRole('button', { name: /Volver|Atrás/ }).first().click().catch(() => {});
      await p.goto(B + '/admin/repartidores/tarifas');
      ok(await espera(async () => /Límites/.test(await txt())), 'esperaba ver «Límites»');
      await p.getByRole('button', { name: 'Allentown · pronto' }).click();
      ok(await espera(async () => /Allentown todavía no está abierta/.test(await txt())), 'una ciudad sin abrir no se elige («Allentown todavía no está abierta»)');
      if (nom === 'teléfono') ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'en el teléfono no hay scroll horizontal');
      await p.screenshot({ path: `${OUT}tar9w9-${nom === 'teléfono' ? 'tel' : 'esc'}.png`, fullPage: true });
      await ctx.close();
    }
  } finally { await br.close(); }
}

(async () => {
  try { await parteA(); } catch (e) { checks++; fallas++; console.log(`✗ CORTADA parte A: ${e.stack || e.message}`); }
  if (!process.env.TAR9W9_SOLO_A) { try { await parteB(); } catch (e) { checks++; fallas++; console.log(`✗ CORTADA parte B: ${e.stack || e.message}`); } }
  console.log(`\n${fallas ? '✗' : '✓'} tar9w9: ${checks - fallas}/${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
})();
