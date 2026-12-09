// 9 dic (encargo cobrarahora, decisión BJ) · «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino (migración 0317). Contra la base de
// pruebas, en UNA transacción que se deshace al final (las tarifas son solo de inserción: nada se confirma):
//   1. Los valores de fábrica nuevos de delivery_rates ($0.99 hasta $50 y 2 % encima; umbral $50, mínimo $5, dos veces al día) y la tarifa vigente de
//      Hazleton con ellos.
//   2. El cargo de $10, $50, $51 y $100 (driver_cobro_cargo, la MISMA función que usa el disparador de driver_payouts) y que cubre lo que cobra Stripe
//      (connect_instant_bp con mínimo de 50 ¢) en esos montos y en CADA monto posible de $5 a $2,000.
//   3. La base rechaza una tarifa con pérdida (fijo, % de encima, umbral que el fijo no cubre, el mínimo de Stripe justo pasado el umbral) y acepta la
//      del borde; si el equipo sube el costo en Configuración, la siguiente tarifa tiene que cubrirlo.
//   4. nuevaTarifa (la librería real de Super Admin › Tarifas) lo dice en español e inglés con el mínimo de cada cargo y no escribe nada.
//   5. La parte de datos de la migración: la tarifa vigente o programada con los valores de fábrica viejos recibe una versión nueva (con sus zonas, su
//      motivo y su auditoría); la que el equipo editó no se toca.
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
  const costo = (k, bp = 150) => Math.max(50, Math.ceil((k * bp) / 10000));   // lo que Stripe cobra a To'Latino por un pago al momento de k centavos
  const config = (k, n) => suelta(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, n]);
  const base = { db: () => ({ query: suelta }), tx: async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(C); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); throw e; } } };
  try {
    await config('connect_instant_bp', 150);   // el costo de fábrica de Stripe (1.5 %), por si otra prueba lo dejó en otro valor
    const ADM = (await v1(`select id from users order by created_at, id limit 1`)).id;
    // Una tarifa nueva de Hazleton copiada de la vigente, con «Cobrar ahora» cambiado (columnas explícitas: lo demás igual).
    const insertar = (ciudad, o, desde = 'now()') => {
      const cash = { cashout_fixed_cents: 99, cashout_threshold_cents: 5000, cashout_bp: 200, cashout_min_cents: 500, cashout_per_day: 2, ...o };
      const ks = Object.keys(cash);
      return suelta(`insert into delivery_rates (city_id, effective_from, ${COLS.join(', ')}, ${ks.join(', ')}, created_by, reason)
                     select $1, ${desde}, ${COLS.map((c) => `r.${c}`).join(', ')}, ${ks.map((_, i) => `$${i + 3}::integer`).join(', ')}, $2::uuid, 'Prueba din9wcobro'
                       from reparto_tarifa_vigente('hzl') r returning id::text`, [ciudad, ADM, ...ks.map((k) => cash[k])]);
    };

    // 1 · Valores de fábrica
    console.log('\n1. Los valores de fábrica nuevos');
    const def = Object.fromEntries((await C.query(`select column_name as c, column_default as d from information_schema.columns where table_name = 'delivery_rates' and column_name like 'cashout_%'`)).rows.map((x) => [x.c, Number(x.d)]));
    ok(def.cashout_fixed_cents === 99 && def.cashout_threshold_cents === 5000 && def.cashout_bp === 200 && def.cashout_per_day === 2 && def.cashout_min_cents === 500,
      `de fábrica: fijo $0.99 hasta $50, 2 % encima, mínimo $5, 2 veces al día (${JSON.stringify(def)})`);
    const vig = await v1(`select r.id::text, r.cashout_fixed_cents as f, r.cashout_threshold_cents as u, r.cashout_bp as b, r.cashout_min_cents as m from reparto_tarifa_vigente('hzl') r`);
    ok(vig && vig.f === 99 && vig.u === 5000 && vig.b === 200, `la tarifa vigente de Hazleton ya cobra $0.99 hasta $50 y 2 % encima (${JSON.stringify(vig)})`);
    const piso = await v1(`select fijo_min, bp_min from cobrar_ahora_piso(5000, 500)`);
    ok(piso.fijo_min === 75 && piso.bp_min === 150, `el piso con umbral $50 y Stripe 1.5 %: fijo al menos $0.75, encima al menos 1.5 % (${JSON.stringify(piso)})`);

    // 2 · El cargo en cada monto
    console.log('\n2. El cargo de «Cobrar ahora» (driver_cobro_cargo, la del disparador de driver_payouts)');
    const cargo = async (k) => (await v1(`select driver_cobro_cargo(reparto_tarifa_vigente('hzl'), $1::integer) as c`, [k])).c;
    for (const [k, esperado] of [[1000, 99], [5000, 99], [5100, 102], [10000, 200]]) {
      const c = await cargo(k);
      ok(c === esperado && c >= costo(k), `$${k / 100}: cargo ${c} ¢ (esperado ${esperado}); Stripe cobra ${costo(k)} ¢ → To'Latino ${c - costo(k) >= 0 ? 'no pierde' : 'PIERDE'} (+${c - costo(k)} ¢)`);
    }
    const perdidas = await v1(`select count(*)::int as n, min(m) as primero from generate_series(500, 200000) m
                                 where driver_cobro_cargo(reparto_tarifa_vigente('hzl'), m) < greatest(50, ceil(m::numeric * cfg_int('connect_instant_bp') / 10000)::integer)`);
    ok(perdidas.n === 0, `ningún monto de $5 a $2,000 da pérdida (${perdidas.n} con pérdida${perdidas.primero ? `, el primero ${perdidas.primero}` : ''})`);
    const viejos = await v1(`select count(*)::int as n from generate_series(500, 200000) m
                               where (case when m <= 5000 then 50 else ceil(m::numeric * 100 / 10000)::integer end) < greatest(50, ceil(m::numeric * 150 / 10000)::integer)`);
    ok(viejos.n > 0, `control: con los valores viejos (50 ¢ hasta $50 y 1 %) la misma cuenta sí encuentra pérdida (${viejos.n} montos): la comprobación de arriba corre de verdad`);

    // 3 · La base rechaza la tarifa con pérdida
    console.log('\n3. La base no guarda una tarifa con pérdida (delivery_rates_sin_perdida)');
    const PERDIDA = /«Cobrar ahora» daría pérdida/;
    const intento = async (o) => { try { await insertar('hzl', o); return null; } catch (e) { return String(e.message); } };
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 50, cashout_bp: 100 })) ?? ''), 'los valores de fábrica viejos (50 ¢ hasta $50 y 1 %): no entran');
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 74 })) ?? ''), 'fijo $0.74 hasta $50 (Stripe cobra $0.75 en $50): no entra');
    ok((await intento({ cashout_fixed_cents: 75 })) === null, 'fijo $0.75 hasta $50 (el borde: cubre justo): entra');
    ok(PERDIDA.test((await intento({ cashout_bp: 149 })) ?? ''), '1.49 % encima del umbral (Stripe cobra 1.5 %): no entra');
    ok((await intento({ cashout_bp: 150 })) === null, '1.5 % encima del umbral (el borde): entra');
    ok(PERDIDA.test((await intento({ cashout_threshold_cents: 10000 })) ?? ''), 'subir el umbral a $100 con el fijo en $0.99 (Stripe cobra $1.50 en $100): no entra');
    ok(PERDIDA.test((await intento({ cashout_fixed_cents: 30, cashout_threshold_cents: 1000 })) ?? ''), 'fijo $0.30 hasta $10 (el mínimo de Stripe es $0.50): no entra');
    ok(PERDIDA.test((await intento({ cashout_threshold_cents: 1000, cashout_bp: 400 })) ?? ''), 'umbral $10 y 4 % encima: en $10.01 cobraría 41 ¢ y Stripe 50 ¢: no entra');
    ok((await intento({ cashout_threshold_cents: 1000, cashout_bp: 490 })) === null, 'umbral $10 y 4.9 % encima: en $10.01 ya cobra 50 ¢: entra');
    await config('connect_instant_bp', 300);
    ok(PERDIDA.test((await intento({})) ?? ''), 'si el equipo sube el costo de Stripe a 3 %, la tarifa de fábrica ya no entra (la siguiente tiene que cubrirlo)');
    await config('connect_instant_bp', 150);
    ok((await intento({})) === null, 'con el costo de vuelta en 1.5 %, la de fábrica entra');

    // 4 · Super Admin › Tarifas lo dice en palabras
    console.log('\n4. Super Admin › Tarifas: el mensaje (nuevaTarifa, la librería real)');
    const T = cargar('apps/web/lib/reparto-tarifas.ts', { './db': base, './ruta-servidor': { rutaServidor: async () => null, puntoValido: () => true }, './ruta': { puntoDelRepartidor: async () => null }, './admin': { auditar: async () => {} } });
    const S1 = { id: ADM, puede: () => true, cities: [] };
    const V = await T.tarifaParaEditar(S1, 'hzl');
    const antes = (await v1(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).n;
    const r1 = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, cashout_fixed_cents: 50, cashout_bp: 100 }, 'Prueba con pérdida', V.ultima);
    ok(!r1.ok && /le costaría a To'Latino más de lo que cobra/.test(r1.msg.es) && /al menos \$0\.75/.test(r1.msg.es) && /al menos 1\.5 %/.test(r1.msg.es), `en español, con el mínimo de cada cargo: «${r1.ok ? '' : r1.msg.es}»`);
    ok(!r1.ok && /would cost To'Latino more than it charges/.test(r1.msg.en) && /at least \$0\.75/.test(r1.msg.en) && /at least 1\.5 %/.test(r1.msg.en), `y en inglés: «${r1.ok ? '' : r1.msg.en}»`);
    ok((await v1(`select count(*)::int as n from delivery_rates where city_id = 'hzl'`)).n === antes, 'y no escribe ninguna tarifa');
    const r2 = await T.nuevaTarifa(S1, 'hzl', { ...V.valores, cashout_fixed_cents: 120 }, 'Prueba sin pérdida', V.ultima);
    ok(r2.ok && (await v1(`select cashout_fixed_cents as f from delivery_rates where id = $1::bigint`, [r2.id])).f === 120, 'una tarifa que cubre el costo ($1.20 hasta $50) sí se guarda');

    // 5 · La parte de datos de la migración
    console.log('\n5. La migración: las tarifas con los valores de fábrica viejos reciben una versión nueva');
    await config('connect_instant_bp', 0);   // solo para poder sembrar tarifas viejas (con el costo en 0, 50 ¢ y 1 % no pierden)
    const VIEJOS = { cashout_fixed_cents: 50, cashout_threshold_cents: 5000, cashout_bp: 100, cashout_min_cents: 500, cashout_per_day: 2 };
    const vieja = (await insertar('hzl', VIEJOS)).rows[0].id;
    await suelta(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) select $1::bigint, z.name, z.extra_cents, z.area from delivery_rate_zones z where z.rate_id = $2::bigint`, [vieja, vig.id]);
    await suelta(`insert into delivery_rate_peaks (rate_id, days, starts, ends) select $1::bigint, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = $2::bigint`, [vieja, vig.id]);
    const prog = (await insertar('hzl', VIEJOS, `now() + interval '2 days'`)).rows[0].id;
    await suelta(`insert into delivery_rate_zones (rate_id, name, extra_cents, area) select $1::bigint, z.name, z.extra_cents, z.area from delivery_rate_zones z where z.rate_id = $2::bigint`, [prog, vig.id]);
    await suelta(`insert into delivery_rate_peaks (rate_id, days, starts, ends) select $1::bigint, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = $2::bigint`, [prog, vig.id]);
    const editada = (await insertar('alw', { ...VIEJOS, cashout_fixed_cents: 60 })).rows[0].id;
    await config('connect_instant_bp', 150);
    const n0 = (await v1(`select max(id)::bigint as m from delivery_rates`)).m;
    const bloque = /\ndo \$\$\n[\s\S]*?\nend \$\$;\n/.exec(MIG);
    ok(!!bloque, 'el bloque de datos de la 0317, tal cual está en el archivo');
    await suelta(bloque[0]);
    const nuevas = (await C.query(`select r.id::text, r.city_id, r.cashout_fixed_cents as f, r.cashout_threshold_cents as u, r.cashout_bp as b, r.reason, r.effective_from = now() as ahora,
                                          r.effective_from = (select effective_from from delivery_rates where id = $2::bigint) as su_fecha,
                                          (select count(*)::int from delivery_rate_zones z where z.rate_id = r.id) as zonas, (select count(*)::int from delivery_rate_peaks k where k.rate_id = r.id) as picos
                                     from delivery_rates r where r.id > $1::bigint order by r.id`, [n0, prog])).rows;
    const zonas = (await v1(`select count(*)::int as n from delivery_rate_zones where rate_id = $1::bigint`, [vieja])).n, picos = (await v1(`select count(*)::int as n from delivery_rate_peaks where rate_id = $1::bigint`, [vieja])).n;
    ok(nuevas.length === 2 && nuevas.every((x) => x.city_id === 'hzl' && x.f === 99 && x.u === 5000 && x.b === 200 && /Cobrar ahora sin pérdida \(BJ\)/.test(x.reason)),
      `dos versiones nuevas en Hazleton (la vigente y la programada), con $0.99 / $50 / 2 % y su motivo (${nuevas.map((x) => `${x.f}/${x.u}/${x.b}`).join(', ')})`);
    ok(nuevas[0]?.ahora && nuevas[1]?.su_fecha, 'la de la vigente vale desde ya; la de la programada conserva su fecha');
    ok(nuevas.every((x) => x.zonas === zonas && x.picos === picos) && zonas > 0, `cada una con las zonas (${zonas}) y horas pico (${picos}) de la que reemplaza`);
    const vigDespues = await v1(`select r.id::text from reparto_tarifa_vigente('hzl') r`);
    ok(vigDespues.id === nuevas[0]?.id, 'la vigente de Hazleton es la nueva');
    const aud = (await C.query(`select actor_kind, target_id, before->>'tarifa' as antes from audit_entries where action = 'reparto.tarifa.nueva' and target_id = any($1::text[]) order by id`, [nuevas.map((x) => x.id)])).rows;
    ok(aud.length === 2 && aud.every((a) => a.actor_kind === 'system') && aud[0].antes === vieja && aud[1].antes === prog, 'cada versión nueva con su auditoría (sistema; antes → después)');
    ok(!(await v1(`select count(*)::int as n from delivery_rates where city_id = 'alw' and id > $1::bigint`, [n0])).n && (await v1(`select cashout_fixed_cents as f from delivery_rates where id = $1::bigint`, [editada])).f === 60,
      'la tarifa que el equipo editó (fijo $0.60 en Allentown) no se toca');
    await suelta(bloque[0]);
    ok((await v1(`select count(*)::int as n from delivery_rates where id > $1::bigint`, [n0])).n === 2, 'otra pasada del bloque no hace nada (ya no quedan tarifas con los valores viejos)');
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
