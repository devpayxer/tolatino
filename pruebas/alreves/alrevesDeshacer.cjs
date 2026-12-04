// Prueba al revés de pruebas/lib/deshacer-base.cjs (4 dic, segunda revisión de Fable a 9w-7b), CON BASE: el deshacer de lo que una prueba confirmó
// (dlv9w7 › prepararGuardado) tiene que devolver también las filas que YA estaban. 278 tablas tienen «id generated always as identity»: la primera
// versión no podía devolver (update de la llave) ni reponer (insert sin «overriding system value») una fila previa de ninguna de ellas, y con un código
// viejo en otp_codes (dlv9w7 los borra todos) el deshacer fallaba entero y la base se quedaba con todo lo confirmado.
// 1) De verdad (--funcional, en la base de la corrida, ENT.DBURL): siembra filas PREVIAS suyas en otp_codes (identidad, inet), help_chunks (identidad +
//    columna generada «stored»), delivery_quotes (geography, jsonb, numeric) y delivery_rate_peaks (arreglo, time); toma la foto SOLO de esas cuatro
//    tablas, cambia una fila, borra otra y agrega una nueva, deshace y comprueba que cada fila volvió idéntica (mismo id, mismo punto, mismo jsonb, misma
//    columna generada), que la comparación con la foto VE una fila cambiada después, y que el servidor recibe el aviso de configuración (NOTIFY
//    tl_config y ciudades: con los triggers apagados lo manda el deshacer). Y que la base es de uno solo: una segunda foto a la vez se niega, y también
//    con otra conexión que tiene una transacción que escribe abierta. Al terminar quita sus filas.
// 2) Al revés: con cada defecto sembrado en deshacer-base.cjs, la parte 1 tiene que FALLAR; el archivo se restaura siempre.
// No correr a la vez que una prueba de punta a punta sobre la misma base (correr.mjs --paralelo): las dos quieren la base para ellas (el candado lo dice).
// Uso: node pruebas/alreves/alrevesDeshacer.cjs   (con ALREVES_SOLO_TEXTOS solo comprueba que los textos a cambiar siguen en el archivo)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const DES = 'pruebas/lib/deshacer-base.cjs';
const TEL = '+15705550147';   // 570-555: nunca es de una cuenta y nunca sale
const ORD = 990000;           // sus trozos de ayuda: (slug, ord) que nadie más usa
const MARCA = 'alrevesDeshacer', HORA = '03:07:09';   // sus cotizaciones (lines->>'prueba') y sus horas pico (starts): nadie más las usa
const TABLAS = ['public.otp_codes', 'public.help_chunks', 'public.delivery_quotes', 'public.delivery_rate_peaks'];

async function funcional() {
  let bien = 0, total = 0;
  const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
  const D = require('../lib/deshacer-base.cjs');
  const { Client } = require(path.join(R, 'apps/web/node_modules/pg'));
  const url = ENT.DBURL;
  if (!url) throw new Error('falta DATABASE_URL (corre pruebas/servir/base.sh)');
  const con = async () => { const c = new Client({ connectionString: url }); await c.connect(); return c; };
  const C = await con(), Z = await con();
  const una = async (q, p = []) => (await C.query(q, p)).rows[0];
  // delivery_quotes y delivery_rate_peaks son de solo inserción (sus triggers): cambiar o quitar una fila es cosa de esta prueba, con los triggers apagados.
  const sinTriggers = async (q, p = []) => { await C.query('begin'); try { await C.query('set local session_replication_role = replica'); const r = await C.query(q, p); await C.query('commit'); return r; } catch (e) { await C.query('rollback'); throw e; } };
  const limpiar = async () => {
    await C.query(`delete from otp_codes where phone = $1`, [TEL]); await C.query(`delete from help_chunks where ord >= $1`, [ORD]);
    await sinTriggers(`delete from delivery_quotes where lines->>'prueba' = $1`, [MARCA]); await sinTriggers(`delete from delivery_rate_peaks where starts = $1::time`, [HORA]);
  };
  const filas = async () => (await C.query(`select 'otp ' || x::text as f from otp_codes x where phone = $1 union all select 'ayuda ' || x::text from help_chunks x where ord >= $2
    union all select 'cotizacion ' || x::text from delivery_quotes x where lines->>'prueba' = $3 union all select 'pico ' || x::text from delivery_rate_peaks x where starts = $4::time order by 1`, [TEL, ORD, MARCA, HORA])).rows.map((r) => r.f);
  const niega = async (o, re) => { try { const f = await D.foto(url, o); await D.soltar(f); return false; } catch (e) { return re.test(e.message) ? true : (console.log(`    (otro error: ${e.message.slice(0, 160)})`), false); } };
  let F = null;
  try {
    await limpiar();
    // Lo PREVIO (confirmado antes de la foto): tres códigos de hace 3 horas y dos trozos de ayuda.
    const otp = (n) => una(`insert into otp_codes (phone, code_hash, attempts, ip, created_at, expires_at) values ($1, $2, 0, '2001:db8::7'::inet, now() - interval '3 hours', now() - interval '170 minutes') returning id::text`, [TEL, `alrevesDeshacer-${n}`]);
    const a = (await otp('a')).id, b = (await otp('b')).id; await otp('c');
    const slug = (await una(`select slug from help_articles order by slug limit 1`))?.slug, tarifa = (await una(`select id::text, city_id from delivery_rates order by delivery_rates.id limit 1`));
    if (!slug || !tarifa) { ok(false, `la base no tiene ${slug ? 'tarifas de reparto (delivery_rates)' : 'ayuda indexada (help_articles)'}: corre «bash pruebas/servir/base.sh» entero (migraciones, semilla y ayuda)`); return false; }
    const trozo = (n) => una(`insert into help_chunks (slug, lang, ord, sec, nivel, title, heading, body, audience) values ($1, 'es', $2, 0, 2, 'Prueba del deshacer', $3, 'Texto de antes con acentuación', 'equipo') returning id::text`, [slug, ORD + n, `Trozo ${n}`]);
    const h1 = (await trozo(1)).id, h2 = (await trozo(2)).id;
    // geography con todos sus decimales, numeric, jsonb (números grandes y con decimales, texto con comillas y acentos, nulos, anidado) y un arreglo.
    const cot = (n) => una(`insert into delivery_quotes (city_id, rate_id, kind, pickup, dropoff, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes, peak, rain, lines,
        driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents, expires_at)
      values ($1, $2::bigint, 'envio', st_setsrid(st_makepoint(-75.97512345678901, 40.95812345678901), 4326)::geography, st_setsrid(st_makepoint(-75.98587654321098, 40.9751), 4326)::geography, 'osrm', 3219, 3219, 300,
        12.3, 2.0, 5, false, true, $3::jsonb, 375, 499, 50, 549, 174, now() + interval '1 hour') returning id::text`,
      [tarifa.city_id, tarifa.id, JSON.stringify({ prueba: MARCA, n, grande: 12345678901234567890, decimal: 0.1, texto: 'niño "con comillas", coma y \\ barra', nulo: null, lista: [1, [2, { a: 'ñ' }]] })]);
    const c1 = (await cot(1)).id, c2 = (await cot(2)).id;
    // (Una hora pico nace con su tarifa: la de prueba se cuelga de una que ya existe con los triggers apagados; dura lo que la prueba y es de un segundo de la madrugada.)
    const pico = async (dias) => (await sinTriggers(`insert into delivery_rate_peaks (rate_id, city_id, days, starts, ends) values ($1::bigint, $2, $3::smallint[], $4::time, '03:07:10') returning id::text`, [tarifa.id, tarifa.city_id, dias, HORA])).rows[0];
    const p1 = (await pico([0, 6])).id, p2 = (await pico([3])).id;
    const antes = await filas();
    ok(antes.length === 9, 'lo previo está en la base: 3 códigos, 2 trozos de ayuda, 2 cotizaciones y 2 horas pico');

    F = await D.foto(url, { solo: TABLAS, esperaMs: 3000 });
    ok(F.tablas.length === 4, 'la foto es solo de sus cuatro tablas (no toca el resto de la base)');
    ok(await niega({ solo: TABLAS, esperaMs: 300 }, /ya está usando esta base/), 'una segunda foto a la vez se niega: la base ya la tiene otra prueba que se deshace');

    // Lo que hace una prueba (y el servidor), confirmado: cambia una fila previa, borra otra y agrega una nueva, en las dos tablas.
    await C.query(`update otp_codes set attempts = 3, used_at = now() where id = $1::bigint`, [a]);
    await C.query(`delete from otp_codes where id = $1::bigint`, [b]);
    await otp('nuevo');
    await C.query(`update help_chunks set body = 'Otro texto', heading = 'Cambiado' where id = $1::bigint`, [h1]);
    await C.query(`delete from help_chunks where id = $1::bigint`, [h2]);
    await trozo(3);
    await sinTriggers(`update delivery_quotes set pickup = st_setsrid(st_makepoint(-75.9, 40.9), 4326)::geography, miles = 99.9, lines = '{"prueba": "alrevesDeshacer", "otro": 1}' where id = $1::bigint`, [c1]);
    await sinTriggers(`delete from delivery_quotes where id = $1::bigint`, [c2]);
    await cot(3);
    await sinTriggers(`update delivery_rate_peaks set days = '{1,2,3}' where id = $1::bigint`, [p1]);
    await sinTriggers(`delete from delivery_rate_peaks where id = $1::bigint`, [p2]);
    await pico([5]);
    // El servidor escucha tl_config y ciudades (lib/cambios-config.ts): Z hace de servidor.
    const avisos = new Set(); Z.on('notification', (m) => { if (m.payload === 'deshacer') avisos.add(m.channel); });
    await Z.query('listen tl_config; listen ciudades');
    ok((await filas()).join('\n') !== antes.join('\n'), 'la base cambió (si no, no se probaría nada)');

    let r = null, error = '';
    try { r = await D.deshacer(C, F, { esperaMs: 300 }); } catch (e) { error = e.message; await C.query('rollback').catch(() => {}); }
    ok(!!r, `el deshacer termina${error ? ` → ${error.slice(0, 200)}` : ''}`);
    ok(r?.devueltas >= 4, `devuelve las filas previas que cambiaron (${r?.devueltas ?? 0}): un código (identidad), un trozo (columna generada), una cotización y una hora pico`);
    ok(r?.repuestas >= 4, `repone las filas previas que se borraron, con su mismo id (${r?.repuestas ?? 0})`);
    ok(r?.borradas >= 4, `borra las filas nuevas (${r?.borradas ?? 0})`);
    ok(r?.distintas.length === 0, `las cuatro tablas quedan iguales a la foto${r?.distintas.length ? ` → ${r.distintas.join(', ')}` : ''}`);
    const despues = await filas();
    ok(despues.join('\n') === antes.join('\n'), 'cada fila previa volvió idéntica (mismo id, mismas horas, misma columna generada)');
    const tipo = (pre) => despues.filter((f) => f.startsWith(pre)).join('\n') === antes.filter((f) => f.startsWith(pre)).join('\n') && antes.some((f) => f.startsWith(pre));
    ok(tipo('cotizacion '), 'tipos: el punto (geography), las millas (numeric) y las líneas (jsonb) de la cotización vuelven idénticos');
    ok(tipo('pico ') && tipo('otp '), 'tipos: el arreglo de días y la hora de la hora pico, y la ip (inet) del código, vuelven idénticos');
    await Z.query('select 1');   // los avisos llegan con la siguiente respuesta de la conexión que escucha
    ok(avisos.has('tl_config') && avisos.has('ciudades'), `el deshacer avisa al servidor (NOTIFY tl_config y ciudades; llegaron: ${[...avisos].join(', ') || 'ninguno'}): los triggers apagados no lo hacen`);
    await Z.query('unlisten *');
    // La comparación con la foto no está ciega: una fila cambiada DESPUÉS del deshacer, la nombra.
    await C.query(`update otp_codes set attempts = 2 where id = $1::bigint`, [a]);
    const d2 = await D.comparar(C, F);
    ok(d2.length === 1 && d2[0].startsWith('public.otp_codes '), `la comparación con la foto ve una fila cambiada después (${d2.join(', ') || 'no vio nada'})`);
    await D.soltar(F); F = null;

    // La base es de uno solo: otra conexión con una transacción que escribe abierta.
    await Z.query('begin'); await Z.query(`insert into otp_codes (phone, code_hash, expires_at) values ($1, 'alrevesDeshacer-z', now())`, [TEL]);
    ok(await niega({ solo: TABLAS, esperaMs: 600 }, /no es solo de esta prueba/), 'con otra conexión escribiendo (transacción abierta), la foto se niega antes de empezar');
    await Z.query('rollback');
    ok(!(await niega({ solo: TABLAS, esperaMs: 300 }, /./)), 'sin nadie más, la foto se toma (y el candado se soltó con la anterior)');
  } finally {
    if (F) await D.soltar(F);
    await Z.query('rollback').catch(() => {}); await Z.end().catch(() => {});
    await limpiar().catch((e) => console.log(`  ✗ no pude quitar mis filas: ${e.message}`)); await C.end().catch(() => {});
  }
  console.log(`\n${bien}/${total} comprobaciones del deshacer`);
  return bien === total;
}

if (process.argv.includes('--funcional')) {
  funcional().then((b) => process.exit(b ? 0 : 1), (e) => { console.log(`  ✗ ${e.message}`); process.exit(1); });
} else {
  let bien = 0, total = 0;
  const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
  const correr = () => spawnSync(process.execPath, [__filename, '--funcional'], { cwd: R, encoding: 'utf8', timeout: 180000 });
  const casos = [
    // [qué se siembra, texto a cambiar, por cuál, el renglón que tiene que salir en rojo]
    ['reponer sin «overriding system value» (una fila borrada de una tabla con identidad no vuelve)', ') overriding system value values (', ') values (', 'el deshacer termina'],
    ['devolver tocando la llave de identidad', 'pk.includes(c.c) || c.siempre ? null :', 'false ? null :', 'el deshacer termina'],
    ['escribir la columna generada', '.filter((c) => !c.gen)', '.filter(() => true)', 'el deshacer termina'],
    ['devolver sin escribir nada (la fila cambiada se queda cambiada)', 'if (poner.length) res.devueltas +=', 'if (false) res.devueltas +=', 'devuelve las filas previas que cambiaron'],
    ['no reponer lo que se quitó', 'if (!hoy.has(r.k)) res.repuestas +=', 'if (false) res.repuestas +=', 'repone las filas previas que se borraron'],
    ['sin candado: dos pruebas que se deshacen a la vez', "select pg_try_advisory_lock(hashtext('tolatino.deshacer-base')) as ok", 'select true as ok', 'una segunda foto a la vez se niega'],
    ['empezar con otra conexión escribiendo', 'if (otras.length) throw new Error(', 'if (false) throw new Error(', 'con otra conexión escribiendo'],
    ['la comparación ciega (la foto contra sí misma)', 'const [a, b] = [await huella(f.C0, q), await huella(C, q)];', 'const [a, b] = [await huella(f.C0, q), await huella(f.C0, q)];', 'la comparación con la foto ve una fila cambiada después'],
    ['la comparación que no mira la huella', 'if (a.n !== b.n || a.h !== b.h) distintas.push(', 'if (a.n !== b.n) distintas.push(', 'la comparación con la foto ve una fila cambiada después'],
    ['los valores por jsonb en vez de texto (el punto pierde decimales)', "`${id(c.c)}::text`", "`(to_jsonb(${id(c.c)}) #>> '{}')`", 'tipos: el punto (geography)'],
    ['sin avisar al servidor', "await C.query(`select pg_notify('tl_config', 'deshacer'), pg_notify('ciudades', 'deshacer')`);", '', 'el deshacer avisa al servidor'],
    ['la ventana estrecha (lo escrito desde la foto no se ve)', "const x1 = BigInt((await C.query('select txid_current()::text as x')).rows[0].x), d = String(x1 - f.x0);", "const x1 = BigInt((await C.query('select txid_current()::text as x')).rows[0].x), d = '0';", 'devuelve las filas previas que cambiaron'],
  ];
  const orig = fs.readFileSync(path.join(R, DES), 'utf8');
  console.log('El deshacer, de verdad, sobre la base de la corrida');
  if (!SOLO_TEXTOS) { const r = correr(); ok(r.status === 0, `sin defectos, las comprobaciones pasan${r.status === 0 ? ` (${/(\d+\/\d+) comprobaciones/.exec(r.stdout)?.[1] ?? '?'})` : ' → ' + `${r.stdout}${r.stderr}`.split('\n').filter((l) => /✗/.test(l)).join(' | ').slice(0, 400)}`); }
  console.log('\nCada defecto sembrado en deshacer-base.cjs hace fallar la comprobación que le toca');
  for (const [forma, a, b, renglon] of casos) {
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${DES}: ${a.slice(0, 70)}`); continue; }
    if (SOLO_TEXTOS) { ok(true, `${forma} (solo textos: el texto a cambiar sigue en ${DES})`); continue; }
    fs.writeFileSync(path.join(R, DES), orig.replace(a, () => b));
    let r; try { r = correr(); } finally { fs.writeFileSync(path.join(R, DES), orig); }
    const rojo = `${r.stdout}`.split('\n').find((l) => l.trim().startsWith('✗') && l.includes(renglon)) ?? '';
    ok(r.status === 1 && !!rojo, `al revés: ${forma}${rojo ? ' → ' + rojo.trim().slice(0, 170) : ` → no falló donde debía (salió con ${r.status})`}`);
  }
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  if (bien !== total || !limpio) process.exit(1);
}
