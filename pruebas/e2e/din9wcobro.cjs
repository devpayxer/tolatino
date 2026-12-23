// 9 dic (encargo cobrarahora, decisión BJ; revisión del mismo día) · «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino (0317). El
// costo de un pago al momento es el de Costos › Connect: connect_pago_cents (25 ¢) + max(50 ¢, ceil(monto × connect_instant_bp / 10000)). Contra la base
// de pruebas, en UNA transacción que se deshace al final (las tarifas son solo de inserción: nada se confirma). No depende de lo que otra prueba haya dejado:
// pone sus propios costos y su propia versión de la tarifa.
//   1. Los valores de fábrica nuevos de delivery_rates ($1.00 hasta $50 y 2 % encima; umbral $50, mínimo $5, dos veces al día).
//   2. El cargo de $10, $50, $51 y $100 (driver_cobro_cargo, la MISMA función que usa el disparador de driver_payouts) contra el costo, y el barrido de
//      CADA monto de $5 a $2,000 (con su control: el fijo de $0.99 sí pierde de $49.34 a $50.00).
//   3. La base rechaza una tarifa con pérdida y acepta la del borde; si el equipo sube un costo en Configuración, la siguiente tarifa tiene que cubrirlo;
//      con 0 veces al día no hay piso.
//   4. nuevaTarifa (la librería real de Super Admin › Tarifas) lo dice en español e inglés con el mínimo de cada cargo y no escribe nada.
//   5. La migración ENTERA (el archivo 0317), con connect_instant_bp en 4 % antes de migrar y tarifas viejas: no cae; sube al piso lo que queda debajo
//      (vigente y programada, con zonas, motivo y auditoría), deja la que ya lo cubre y apaga «Cobrar ahora» donde el piso no cabe; otra pasada no hace nada.
//   6. Subir un costo en Configuración (connect_instant_bp, connect_pago_cents, o borrar su fila) que deje una tarifa viva bajo el piso: la base lo
//      rechaza y cambiarConfig lo dice antes (TODAS las ciudades y qué subir, ES/EN); tras subir las tarifas, sí pasa. Una programada a +2 días con otra
//      a +5 se sube. Si el «no» llega de la base (otra tarifa entró entre la pregunta y el guardado), cambiarConfig lo dice igual, no como un error.
//   7. Anular una programada que tapa a otra del mismo instante (revisión 3): si la que vuelve a mandar queda bajo el piso, la base lo rechaza
//      (delivery_rate_voids_sin_perdida) y anularTarifa lo dice antes (ES/EN; también si el «no» llega de la base); si la que vuelve cubre el piso, se
//      anula. Y en la 5: anular la copia que hizo la migración (tapa a su original) también se rechaza.
// Guardián cobrarAhoraSinPerdida; al revés alrevesCobrarAhoraSinPerdida.
// Uso: PRUEBAS_DB_CONT=… DATABASE_URL=… node pruebas/e2e/din9wcobro.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { cargar } = require('../lib/ts-servidor.cjs');
const RAIZ = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const MIG = fs.readFileSync(path.join(RAIZ, 'packages/db/migrations/0317_cobrar_ahora_sin_perdida.sql'), 'utf8');
const COLS = ['base_cents', 'per_mile_cents', 'per_minute_on', 'per_minute_cents', 'floor_cents', 'peak_on', 'peak_cents', 'zone_on', 'rain_cents', 'fee_cents', 'fee_miles', 'fee_extra_cents',
  'service_bp', 'service_min_cents', 'max_miles', 'accept_seconds', 'search_minutes', 'quote_ttl_minutes', 'envio_fee_cents', 'mandao_fee_cents', 'cancel_cents'];

async function main() {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const suelta = async (...a) => { const n = `q${++sp}`; await C.query(`savepoint ${n}`); try { const r = await C.query(...a); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } };
  const v1 = async (q, p) => (await C.query(q, p)).rows[0];
  const costo = (k) => 25 + Math.max(50, Math.ceil((k * 150) / 10000));   // lo que cuesta a To'Latino un pago al momento de k centavos (connect_pago_cents + % con mínimo)
  const config = (k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);
  const base = { db: () => ({ query: suelta }), tx: async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } } };
  // La misma base, pero dentro de tx la pregunta del servidor (la que casa con `patron`) no ve nada: así se prueba la ventana entre la pregunta y el
  // guardado, cuando el «no» llega de la base (el trigger) y el servidor lo tiene que decir igual.
  const baseCiega = (patron, vacio) => ({ db: base.db, tx: (f) => base.tx(() => f({ query: (q, p) => (patron.test(q) ? Promise.resolve(vacio) : C.query(q, p)) })) });
  try {
    // Los costos de fábrica (por si otra prueba los dejó en otro valor).
    await config('connect_instant_bp', 150); await config('connect_pago_cents', 25);
    const ADM = (await v1(`select id from users order by created_at, id limit 1`)).id;
    // Una tarifa nueva copiada de la vigente de Hazleton (lo que no es «Cobrar ahora»), con «Cobrar ahora» explícito o, sin `o`, el de fábrica.
    const insertar = (ciudad, o, desde = 'now()') => {
      const ks = Object.keys(o ?? {});
      return suelta(`insert into delivery_rates (city_id, effective_from, ${COLS.join(', ')}${ks.map((k) => `, ${k}`).join('')}, created_by, reason)
                     select $1, ${desde}, ${COLS.map((c) => `r.${c}`).join(', ')}${ks.map((_, i) => `, $${i + 3}::integer`).join('')}, $2::uuid, 'Prueba din9wcobro'
                       from reparto_tarifa_vigente('hzl') r returning id::text`, [ciudad, ADM, ...ks.map((k) => o[k])]);
    };
    const DEF = { cashout_fixed_cents: 100, cashout_threshold_cents: 5000, cashout_bp: 200, cashout_min_cents: 500, cashout_per_day: 2 };

    // 1 · Valores de fábrica
    console.log('\n1. Los valores de fábrica nuevos');
    const def = Object.fromEntries((await C.query(`select column_name as c, column_default as d from information_schema.columns where table_name = 'delivery_rates' and column_name like 'cashout_%'`)).rows.map((x) => [x.c, Number(x.d)]));
    ok(Object.entries(DEF).every(([k, x]) => def[k] === x), `de fábrica: fijo $1.00 hasta $50, 2 % encima, mínimo $5, 2 veces al día (${JSON.stringify(def)})`);
    const fab = (await insertar('hzl')).rows[0].id;
    const vf = await v1(`select cashout_fixed_cents as f, cashout_threshold_cents as u, cashout_bp as b, cashout_min_cents as m, cashout_per_day as d from delivery_rates where id = $1::bigint`, [fab]);
    ok(vf.f === 100 && vf.u === 5000 && vf.b === 200 && vf.m === 500 && vf.d === 2, `una tarifa nueva que no dice nada de «Cobrar ahora» toma los de fábrica y la base la deja entrar (${JSON.stringify(vf)})`);
    const piso = await v1(`select fijo_min, bp_min from cobrar_ahora_piso(5000, 500)`);
    ok(piso.fijo_min === 100 && piso.bp_min === 200, `el piso con umbral $50 y 25 ¢ + 1.5 %: fijo al menos $1.00, encima al menos 2 % (${JSON.stringify(piso)}): la de fábrica está justo en el piso`);

    // 2 · El cargo en cada monto
    console.log('\n2. El cargo de «Cobrar ahora» (driver_cobro_cargo, la del disparador de driver_payouts)');
    const cargo = async (k) => (await v1(`select driver_cobro_cargo(x, $2::integer) as c from delivery_rates x where x.id = $1::bigint`, [fab, k])).c;
    for (const [k, esperado] of [[1000, 100], [5000, 100], [5100, 102], [10000, 200]]) {
      const c = await cargo(k);
      ok(c === esperado && c >= costo(k), `$${k / 100}: cargo ${c} ¢ (esperado ${esperado}); el pago al momento cuesta ${costo(k)} ¢ → To'Latino ${c >= costo(k) ? 'no pierde' : 'PIERDE'} (${c - costo(k) >= 0 ? '+' : ''}${c - costo(k)} ¢)`);
    }
    const COSTO_SQL = `25 + greatest(50, ceil(m::numeric * 150 / 10000)::integer)`;
    const perdidas = await v1(`select count(*)::int as n, min(m) as primero from generate_series(500, 200000) m, delivery_rates x where x.id = $1::bigint and driver_cobro_cargo(x, m) < ${COSTO_SQL}`, [fab]);
    ok(perdidas.n === 0, `ningún monto de $5 a $2,000 da pérdida (${perdidas.n} con pérdida${perdidas.primero ? `, el primero ${perdidas.primero}` : ''})`);
    const con99 = await v1(`select count(*)::int as n, min(m) as primero, max(m) as ultimo from generate_series(500, 200000) m where (case when m <= 5000 then 99 else ceil(m::numeric * 200 / 10000)::integer end) < ${COSTO_SQL}`);
    ok(con99.n === 67 && con99.primero === 4934 && con99.ultimo === 5000, `control: con el fijo en $0.99 el mismo barrido sí encuentra pérdida (${con99.n} montos, de ${con99.primero} a ${con99.ultimo}): corre de verdad`);

    // 3 · La base rechaza la tarifa con pérdida
    console.log('\n3. La base no guarda una tarifa con pérdida (delivery_rates_sin_perdida)');
    const PERDIDA = /«Cobrar ahora» daría pérdida/;
    const intento = async (o) => { try { await insertar('hzl', { ...DEF, ...o }); return null; } catch (e) { return String(e.message); } };
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 50, cashout_bp: 100 })) ?? ''), 'los valores de fábrica viejos (50 ¢ hasta $50 y 1 %): no entran');
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 99 })) ?? ''), 'fijo $0.99 hasta $50 (en $50 cuesta 25 ¢ + 75 ¢ = $1.00): no entra');
    ok((await intento({ cashout_fixed_cents: 100 })) === null, 'fijo $1.00 hasta $50 (el borde: cubre justo): entra');
    ok(PERDIDA.test((await intento({ cashout_bp: 199 })) ?? ''), '1.99 % encima del umbral (en $50.01 no cubre 25 ¢ + 1.5 %): no entra');
    ok((await intento({ cashout_bp: 200 })) === null, '2 % encima del umbral (el borde): entra');
    ok(PERDIDA.test((await intento({ cashout_threshold_cents: 10000 })) ?? ''), 'subir el umbral a $100 con el fijo en $1.00 (en $100 cuesta $1.75): no entra');
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 74, cashout_threshold_cents: 1000, cashout_bp: 800 })) ?? ''), 'fijo $0.74 hasta $10 (cuesta 25 ¢ + el mínimo de 50 ¢): no entra');
    ok(PERDIDA.test((await intento({ cashout_threshold_cents: 1000, cashout_bp: 739 })) ?? ''), 'umbral $10 y 7.39 % encima: en $10.01 cobraría 74 ¢ y cuesta 75 ¢: no entra');
    ok((await intento({ cashout_threshold_cents: 1000, cashout_bp: 740 })) === null, 'umbral $10 y 7.4 % encima: en $10.01 ya cobra 75 ¢: entra');
    ok((await intento({ cashout_fixed_cents: 0, cashout_bp: 0, cashout_per_day: 0 })) === null, 'con «Cobrar ahora» en 0 veces al día no hay pago al momento: entra aunque el cargo sea 0');
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 0, cashout_bp: 0, cashout_per_day: 1 })) ?? ''), 'la misma con 1 vez al día: no entra');
    await config('connect_instant_bp', 300);
    ok(PERDIDA.test((await intento({})) ?? ''), 'si el equipo sube el % de Stripe a 3 %, la tarifa de fábrica ya no entra (la siguiente tiene que cubrirlo)');
    await config('connect_instant_bp', 150); await config('connect_pago_cents', 50);
    ok(PERDIDA.test((await intento({})) ?? ''), 'si sube el cargo por pago a 50 ¢, tampoco');
    await config('connect_pago_cents', 25);
    ok((await intento({})) === null, 'con los costos de vuelta, la de fábrica entra');

    // 4 · Super Admin › Tarifas lo dice en palabras
    console.log('\n4. Super Admin › Tarifas: el mensaje (nuevaTarifa, la librería real)');
    const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': base, './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null }, './admin': { auditar: async () => {} } });
    const S1 = { id: ADM, puede: () => true, cities: [] };
    const V = await T.tarifaParaEditar(S1, 'hzl');
    const antes = (await v1(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).n;
    const r1 = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, ...DEF, cashout_fixed_cents: 50, cashout_bp: 100 }, 'Prueba con pérdida', V.ultima);
    ok(!r1.ok && /le costaría a To'Latino más de lo que cobra/.test(r1.msg.es) && /al menos \$1 y/.test(r1.msg.es) && /al menos 2 %\.$/.test(r1.msg.es), `en español, con el mínimo de cada cargo: «${r1.ok ? '' : r1.msg.es}»`);
    ok(!r1.ok && /would cost To'Latino more than it charges/.test(r1.msg.en) && /at least \$1 and/.test(r1.msg.en) && /at least 2 %\.$/.test(r1.msg.en), `y en inglés: «${r1.ok ? '' : r1.msg.en}»`);
    const r3 = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, ...DEF, cashout_fixed_cents: 1000, cashout_threshold_cents: 100000 }, 'Prueba que no cabe', V.ultima);
    ok(!r3.ok && /no cabe en la tarifa: cambia el umbral o pon «Veces al día» en 0/.test(r3.msg.es) && /does not fit in the rate/.test(r3.msg.en), `con umbral $1,000 el fijo tendría que ser $15.25: dice que no cabe y qué hacer («${r3.ok ? '' : r3.msg.es.slice(-80)}»)`);
    ok((await v1(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).n === antes, 'y no escribe ninguna tarifa');
    const r2 = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, ...DEF, cashout_fixed_cents: 120 }, 'Prueba sin pérdida', V.ultima);
    ok(r2.ok && (await v1(`select cashout_fixed_cents as f from delivery_rates where id = $1::bigint`, [r2.id])).f === 120, 'una tarifa que cubre el costo ($1.20 hasta $50) sí se guarda');

    // 6 · Los costos de Configuración no dejan una tarifa viva bajo el piso (va antes de la 5, que cambia los costos sin trigger)
    console.log('\n6. Configuración › Dinero: subir un costo no deja una tarifa con pérdida (platform_config_cobrar_ahora y cambiarConfig)');
    const NO_CFG = /config: con ese costo, «Cobrar ahora» daría pérdida en [^/]*Hazleton \(\d+, \d+\)[\s\S]*with that cost, «Cash out now» would lose money in [^:]*Hazleton/;
    const cfgFalla = async (k, n) => { try { await config(k, n); return null; } catch (e) { return String(e.message); } };
    // Allentown también, con la de fábrica: el «no» tiene que nombrar las dos ciudades, no solo la primera.
    await insertar('alw', DEF);
    const dos = (await cfgFalla('connect_instant_bp', 300)) ?? '';
    ok(NO_CFG.test(dos) && /Allentown \(175, 350\), Hazleton \(175, 350\)[\s\S]*\/ with that cost[\s\S]*in Allentown \(175, 350\), Hazleton \(175, 350\)/.test(dos),
      `subir el % de Stripe a 3 % con Hazleton en $1.20 y Allentown en $1.00: la base no lo deja y nombra las dos ciudades con lo mínimo, ES/EN («${dos.slice(0, 120)}»)`);
    ok(NO_CFG.test((await cfgFalla('connect_pago_cents', 50)) ?? ''), 'subir el cargo por pago a 50 ¢ ($1.20 < 50 ¢ + 75 ¢): tampoco');
    ok((await v1(`select cfg_int('connect_instant_bp') as b, cfg_int('connect_pago_cents') as g`)).b === 150 && (await v1(`select cfg_int('connect_pago_cents') as g`)).g === 25, 'y los costos siguen como estaban');
    ok((await cfgFalla('connect_pago_cents', 20)) === null && (await cfgFalla('connect_instant_bp', 100)) === null, 'bajar un costo siempre se deja (20 ¢ por pago; 1 %)');
    await config('connect_instant_bp', 150);
    await config('connect_pago_cents', 25);
    const CF = cargar('apps/web/lib/config.ts', { './db': base, './admin': { auditar: async () => {} }, './numero-escrito': cargar('apps/web/lib/numero-escrito.ts'), './cache-aviso': { cacheConAviso: () => ({ olvidar() {}, leer: async () => new Map() }) } });
    const rc = await CF.cambiarConfig(ADM, 'connect_instant_bp', '300', 'Prueba: Stripe sube');
    ok(!rc.ok && /«Cobrar ahora» daría pérdida en Allentown, Hazleton\. Sube primero su tarifa en Repartidores › Tarifas \(Allentown: cargo fijo al menos \$1\.75 y cargo después del umbral al menos 3\.5 %; Hazleton: cargo fijo al menos \$1\.75 y cargo después del umbral al menos 3\.5 %\)/.test(rc.msg)
        && /“Cash out now” would lose money in Allentown, Hazleton\. Raise its rate first in Drivers › Rates \(Allentown: flat fee at least \$1\.75/.test(rc.en ?? ''),
      `Super Admin › Configuración lo dice antes, con TODAS las ciudades y lo que hay que subir: «${rc.ok ? '' : rc.msg}»`);
    // La ventana: el servidor no ve la tarifa (como si entrara justo después de su pregunta); la base la ve y lo rechaza; cambiarConfig lo dice igual.
    const CFc = cargar('apps/web/lib/config.ts', { './db': baseCiega(/from cobrar_ahora_bajo_piso\(/, { rows: [] }), './admin': { auditar: async () => {} }, './numero-escrito': cargar('apps/web/lib/numero-escrito.ts'), './cache-aviso': { cacheConAviso: () => ({ olvidar() {}, leer: async () => new Map() }) } });
    let rcc; try { rcc = await CFc.cambiarConfig(ADM, 'connect_instant_bp', '300', 'Prueba: la ventana'); } catch (e) { rcc = { ok: false, msg: `ERROR ${e.message}` }; }
    ok(!rcc.ok && /^Con ese costo, «Cobrar ahora» daría pérdida en Allentown, Hazleton\./.test(rcc.msg) && /^With that cost/.test(rcc.en ?? '') && (await v1(`select cfg_int('connect_instant_bp') as b`)).b === 150,
      `si el «no» llega de la base (platform_config_cobrar_ahora), cambiarConfig lo dice con las mismas palabras y no cambia nada: «${rcc.ok ? '' : rcc.msg.slice(0, 90)}»`);
    await insertar('alw', { ...DEF, cashout_fixed_cents: 175, cashout_bp: 350 });   // Allentown sube su tarifa (en la base: en pruebas todavía no está abierta)
    const subida = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, ...DEF, cashout_fixed_cents: 175, cashout_bp: 350 }, 'Prueba: sube antes que Stripe', (await T.tarifaParaEditar(S1, 'hzl')).ultima);
    ok(subida.ok, 'Hazleton sube primero su tarifa ($1.75 y 3.5 %)');
    const rc2 = await CF.cambiarConfig(ADM, 'connect_instant_bp', '300', 'Prueba: Stripe sube');
    ok(rc2.ok && (await v1(`select cfg_int('connect_instant_bp') as b`)).b === 300, 'y con las dos ciudades arriba, el costo sí cambia a 3 %');
    // La ventana en Tarifas: el servidor ve un piso de 0 (como si el costo subiera justo después de su pregunta); la base no deja la tarifa de fábrica.
    const Tp = cargar('apps/web/lib/reparto-tarifas.ts', { './db': baseCiega(/from cobrar_ahora_piso\(\$1::integer, \$2::integer\)/, { rows: [{ fijo_min: 0, bp_min: 0 }] }), './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null }, './admin': { auditar: async () => {} } });
    let rnc; try { rnc = await Tp.nuevaTarifa(S1, 'hzl', { ...(await T.tarifaParaEditar(S1, 'hzl')).valores, ...DEF }, 'Prueba: la ventana', (await T.tarifaParaEditar(S1, 'hzl')).ultima); } catch (e) { rnc = { ok: false, msg: { es: `ERROR ${e.message}`, en: '' } }; }
    ok(!rnc.ok && /^Con esos montos, «Cobrar ahora» le costaría a To'Latino más de lo que cobra[\s\S]*al menos \$1\.75 y el cargo después del umbral al menos 3\.5 %\.$/.test(rnc.msg.es) && /^With these amounts/.test(rnc.msg.en),
      `nuevaTarifa con el costo en 3 %: si el «no» llega de la base (delivery_rates_sin_perdida), lo dice con las mismas palabras: «${rnc.ok ? '' : rnc.msg.es.slice(0, 90)}»`);
    await config('connect_instant_bp', 150);
    await config('connect_pago_cents', 10);
    const barata = (await insertar('hzl', { ...DEF, cashout_fixed_cents: 90 })).rows[0].id;
    ok(NO_CFG.test(await (async () => { try { await suelta(`delete from platform_config where key = 'connect_pago_cents'`); return ''; } catch (e) { return String(e.message); } })()),
      `borrar la fila del cargo por pago (vuelve a 25 ¢) con una tarifa de 90 ¢ hasta $50 (tarifa ${barata}): tampoco`);
    await insertar('hzl', DEF);
    ok((await suelta(`delete from platform_config where key = 'connect_pago_cents'`)).rowCount === 1 && (await v1(`select cfg_int('connect_pago_cents') as g`)).g === 25, 'con la tarifa de fábrica otra vez vigente, sí');

    // 7 · Anular una programada que tapa a otra (todo en un punto de guardado que se deshace: la 5 cuenta las tarifas de Hazleton)
    console.log('\n7. Anular una programada no devuelve el mando a una tarifa con pérdida (delivery_rate_voids_sin_perdida y anularTarifa)');
    await C.query('savepoint siete');
    await insertar('hzl', { ...DEF, cashout_fixed_cents: 175, cashout_bp: 350 });   // la vigente de Hazleton, ya cubre 3 %
    const EN3 = `now() + interval '3 days'`;
    const A = (await insertar('hzl', { ...DEF, cashout_fixed_cents: 120 }, EN3)).rows[0].id;                  // cubre 1.5 %, no 3 %
    const B = (await insertar('hzl', { ...DEF, cashout_fixed_cents: 175, cashout_bp: 350 }, EN3)).rows[0].id;  // el mismo instante: tapa a A
    ok((await cfgFalla('connect_instant_bp', 300)) === null, `con A (tarifa ${A}, $1.20) tapada por B (tarifa ${B}, $1.75 y 3.5 %) para el mismo instante, subir el % a 3 % se deja (A no manda)`);
    const NO_VOID = /delivery_rate_voids: si se anula, vuelve a mandar una tarifa de Hazleton \(175, 350\)[\s\S]*\/ if it is canceled, a rate in Hazleton \(175, 350\) comes back/;
    const voidFalla = async (id) => { try { await suelta(`insert into delivery_rate_voids (rate_id, city_id, created_by, reason) values ($1::bigint, 'hzl', $2::uuid, 'Prueba din9wcobro: anular')`, [id, ADM]); return null; } catch (e) { return String(e.message); } };
    const nv = (await voidFalla(B)) ?? '';
    ok(NO_VOID.test(nv), `anular B en la base: la rechaza (A volvería a mandar con pérdida), ES/EN con la ciudad y lo mínimo («${nv.slice(0, 110)}»)`);
    const NO_ANULAR_ES = /^Si se anula, vuelve a mandar otra tarifa de Hazleton programada para la misma hora, y con ella «Cobrar ahora» daría pérdida \(el cargo fijo tiene que ser al menos \$1\.75 y el cargo después del umbral al menos 3\.5 %\)/;
    const NO_ANULAR_EN = /^If it is canceled, another Hazleton rate scheduled for the same time takes over again, and with it “Cash out now” would lose money \(the flat fee must be at least \$1\.75/;
    const ra = await T.anularTarifa(S1, 'hzl', B, 'Prueba: anular B');
    ok(!ra.ok && NO_ANULAR_ES.test(ra.msg.es) && NO_ANULAR_EN.test(ra.msg.en), `Super Admin › Tarifas lo dice antes, ES/EN: «${ra.ok ? '' : ra.msg.es}»`);
    const Tc = cargar('apps/web/lib/reparto-tarifas.ts', { './db': baseCiega(/join lateral \(select y\.\* from delivery_rates y/, { rows: [] }), './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null }, './admin': { auditar: async () => {} } });
    let rac; try { rac = await Tc.anularTarifa(S1, 'hzl', B, 'Prueba: la ventana'); } catch (e) { rac = { ok: false, msg: { es: `ERROR ${e.message}`, en: '' } }; }
    ok(!rac.ok && NO_ANULAR_ES.test(rac.msg.es) && NO_ANULAR_EN.test(rac.msg.en), `si el «no» llega de la base, anularTarifa lo dice con las mismas palabras: «${rac.ok ? '' : rac.msg.es.slice(0, 90)}»`);
    ok((await v1(`select count(*)::int as n from delivery_rate_voids where rate_id = $1::bigint`, [B])).n === 0, 'y B sigue sin anular');
    await config('connect_instant_bp', 150);
    const rb = await T.anularTarifa(S1, 'hzl', B, 'Prueba: anular B');
    ok(rb.ok && (await v1(`select count(*)::int as n from cobrar_ahora_tarifas_vivas() r where r.id = $1::bigint`, [A])).n === 1, 'con el % de vuelta en 1.5 %, A cubre el piso: B se anula y A vuelve a mandar');
    await C.query('rollback to savepoint siete');

    // 5 · La migración entera, con el % de Stripe en 4 % antes de migrar
    console.log('\n5. La migración 0317 entera sobre tarifas viejas, con connect_instant_bp en 4 % (no cae)');
    // La base como antes de la 0317 (en esta transacción, que se deshace): sin sus tres triggers, se siembran tarifas viejas y el costo en 4 %.
    await suelta(`drop trigger delivery_rates_sin_perdida on delivery_rates`); await suelta(`drop trigger platform_config_cobrar_ahora on platform_config`);
    await suelta(`drop trigger delivery_rate_voids_sin_perdida on delivery_rate_voids`);
    const VIEJOS = { cashout_fixed_cents: 50, cashout_threshold_cents: 5000, cashout_bp: 100, cashout_min_cents: 500, cashout_per_day: 2 };
    const vieja = (await insertar('hzl', VIEJOS)).rows[0].id;
    const prog = (await insertar('hzl', VIEJOS, `now() + interval '2 days'`)).rows[0].id;
    // La que empieza DESPUÉS no tapa a la de +2 días: la de +2 manda del día 2 al 5 y también se sube (revisión 2).
    const despues = (await insertar('hzl', DEF, `now() + interval '5 days'`)).rows[0].id;
    for (const id of [vieja, prog, despues]) {
      await suelta(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) select $1::bigint, z.name, z.extra_cents, z.area from delivery_rate_zones z where z.rate_id = (select min(id) from delivery_rates where city_id = 'hzl')`, [id]);
      await suelta(`insert into delivery_rate_peaks (rate_id, days, starts, ends) select $1::bigint, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = (select min(id) from delivery_rates where city_id = 'hzl')`, [id]);
    }
    const cubre = (await insertar('alw', { ...VIEJOS, cashout_fixed_cents: 300, cashout_bp: 500 })).rows[0].id;
    const noCabe = (await insertar('rdg', { ...VIEJOS, cashout_fixed_cents: 1000, cashout_threshold_cents: 100000, cashout_bp: 200 })).rows[0].id;
    await config('connect_instant_bp', 400);
    const n0 = (await v1(`select max(id)::bigint as m from delivery_rates`)).m;
    const SQL = MIG.replace(/^begin;$/m, '').replace(/^commit;$/m, '');
    let cayo = null;
    try { await suelta(SQL); } catch (e) { cayo = String(e.message); }
    ok(cayo === null, `la migración no cae con tarifas bajo el piso y el % en 4 %${cayo ? ` (${cayo})` : ''}`);
    const nuevas = (await C.query(`select r.id::text, r.city_id, r.cashout_fixed_cents as f, r.cashout_threshold_cents as u, r.cashout_bp as b, r.cashout_per_day as d, r.reason, r.effective_from = now() as ahora,
                                          r.effective_from = (select effective_from from delivery_rates where id = $2::bigint) as su_fecha,
                                          (select count(*)::int from delivery_rate_zones z where z.rate_id = r.id) as zonas, (select count(*)::int from delivery_rate_peaks k where k.rate_id = r.id) as picos
                                     from delivery_rates r where r.id > $1::bigint order by r.id`, [n0, prog])).rows;
    const hz = nuevas.filter((x) => x.city_id === 'hzl'), rd = nuevas.filter((x) => x.city_id === 'rdg');
    const zonas = (await v1(`select count(*)::int as n from delivery_rate_zones where rate_id = $1::bigint`, [vieja])).n, picos = (await v1(`select count(*)::int as n from delivery_rate_peaks where rate_id = $1::bigint`, [vieja])).n;
    ok(hz.length === 3 && hz.every((x) => x.f === 225 && x.u === 5000 && x.b === 450 && x.d === 2 && /Cobrar ahora sin pérdida \(BJ\)/.test(x.reason)),
      `Hazleton: la vigente y las dos programadas suben al piso con 4 % (fijo $2.25 = 25 ¢ + $2.00; 4.5 % encima), con su motivo (${hz.map((x) => `${x.f}/${x.u}/${x.b}/${x.d}`).join(', ')})`);
    ok(hz[0]?.ahora && hz[1]?.su_fecha, 'la de la vigente vale desde ya; la de la programada conserva su fecha');
    ok(hz.every((x) => x.zonas === zonas && x.picos === picos) && zonas > 0 && picos > 0, `cada una con las zonas (${zonas}) y horas pico (${picos}) de la que reemplaza`);
    ok((await v1(`select r.id::text from reparto_tarifa_vigente('hzl') r`)).id === hz[0]?.id, 'la vigente de Hazleton es la nueva');
    ok(rd.length === 1 && rd[0].d === 0 && rd[0].f === 1000 && rd[0].b === 200, `Reading (umbral $1,000: el piso, $40.25, no cabe en la tarifa): versión nueva con «Cobrar ahora» en 0 veces al día (${rd.map((x) => `${x.f}/${x.b}/${x.d}`).join(', ')})`);
    ok(!nuevas.some((x) => x.city_id === 'alw') && (await v1(`select cashout_fixed_cents as f from delivery_rates where id = $1::bigint`, [cubre])).f === 300, 'la de Allentown, que ya cubre el piso ($3.00 y 5 %), no se toca');
    const aud = (await C.query(`select actor_kind, before->>'tarifa' as antes from audit_entries where action = 'reparto.tarifa.nueva' and target_id = any($1::text[]) order by id`, [nuevas.map((x) => x.id)])).rows;
    ok(aud.length === 4 && aud.every((a) => a.actor_kind === 'system') && aud.map((a) => a.antes).sort().join() === [vieja, prog, despues, noCabe].sort().join(), 'cada versión nueva con su auditoría (sistema; antes → después)');
    ok(aud.some((a) => a.antes === prog), 'la programada de +2 días se sube aunque haya otra a +5 (la de +5 no la tapa: manda del día 2 al 5)');
    ok((await v1(`select count(*)::int as n from pg_trigger where tgname in ('delivery_rates_sin_perdida', 'platform_config_cobrar_ahora', 'delivery_rate_voids_sin_perdida') and not tgisinternal`)).n === 3, 'y los tres triggers quedan puestos');
    try { await suelta(SQL); cayo = null; } catch (e) { cayo = String(e.message); }
    ok(cayo === null && (await v1(`select count(*)::int as n from delivery_rates where id > $1::bigint`, [n0])).n === 4, 'otra pasada de la migración no cae ni hace nada (ya nada queda bajo el piso)');
    // La copia de la programada conserva su fecha y tapa a su original (50 ¢ y 1 %): anularla le devolvería el mando con pérdida.
    const nc = (await voidFalla(hz[1]?.id)) ?? '';
    ok(/delivery_rate_voids: si se anula, vuelve a mandar una tarifa de Hazleton \(225, 450\)/.test(nc) && (await v1(`select count(*)::int as n from delivery_rate_voids where rate_id = $1::bigint`, [hz[1]?.id ?? 0])).n === 0,
      `anular la copia de la programada (tarifa ${hz[1]?.id}) que hizo la migración: la base lo rechaza (su original volvería con pérdida)`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end();
  }
}

(async () => {
  const t0 = Date.now();
  try { await main(); } catch (e) { fallas++; console.log(`  ✗ la prueba se cayó: ${e?.stack ?? e}`); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(fallas ? 1 : 0);
})();
