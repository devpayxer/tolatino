// Prueba al revés de pruebas/lib/deshacer-base.cjs (4 dic, segunda revisión de Fable a 9w-7b), CON BASE: el deshacer de lo que una prueba confirmó
// (dlv9w7 › prepararGuardado) tiene que devolver también las filas que YA estaban. 278 tablas tienen «id generated always as identity»: la primera
// versión no podía devolver (update de la llave) ni reponer (insert sin «overriding system value») una fila previa de ninguna de ellas, y con un código
// viejo en otp_codes (dlv9w7 los borra todos) el deshacer fallaba entero y la base se quedaba con todo lo confirmado.
// 1) De verdad (--funcional, en la base de la corrida, ENT.DBURL): siembra filas PREVIAS suyas en otp_codes (identidad) y help_chunks (identidad +
//    columna generada «stored»), toma la foto SOLO de esas dos tablas, cambia una, borra otra y agrega una nueva en cada tabla, deshace y comprueba que
//    cada fila volvió idéntica (mismo id, misma columna generada). Y que la base es de uno solo: una segunda foto a la vez se niega, y también con otra
//    conexión que tiene una transacción que escribe abierta. Al terminar quita sus filas.
// 2) Al revés: con cada defecto sembrado en deshacer-base.cjs, la parte 1 tiene que FALLAR; el archivo se restaura siempre.
// No correr a la vez que una prueba de punta a punta sobre la misma base (correr.mjs --paralelo): las dos quieren la base para ellas (el candado lo dice).
// Uso: node pruebas/alreves/alrevesDeshacer.cjs   (con ALREVES_SOLO_TEXTOS solo comprueba que los textos a cambiar siguen en el archivo)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const DES = 'pruebas/lib/deshacer-base.cjs';
const TEL = '+15705550147';   // 570-555: nunca es de una cuenta y nunca sale
const ORD = 990000;           // sus trozos de ayuda: (slug, ord) que nadie más usa
const TABLAS = ['public.otp_codes', 'public.help_chunks'];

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
  const limpiar = async () => { await C.query(`delete from otp_codes where phone = $1`, [TEL]); await C.query(`delete from help_chunks where ord >= $1`, [ORD]); };
  const filas = async () => (await C.query(`select 'otp ' || x::text as f from otp_codes x where phone = $1 union all select 'ayuda ' || x::text from help_chunks x where ord >= $2 order by 1`, [TEL, ORD])).rows.map((r) => r.f);
  const niega = async (o, re) => { try { const f = await D.foto(url, o); await D.soltar(f); return false; } catch (e) { return re.test(e.message) ? true : (console.log(`    (otro error: ${e.message.slice(0, 160)})`), false); } };
  let F = null;
  try {
    await limpiar();
    // Lo PREVIO (confirmado antes de la foto): tres códigos de hace 3 horas y dos trozos de ayuda.
    const otp = (n) => una(`insert into otp_codes (phone, code_hash, attempts, created_at, expires_at) values ($1, $2, 0, now() - interval '3 hours', now() - interval '170 minutes') returning id::text`, [TEL, `alrevesDeshacer-${n}`]);
    const a = (await otp('a')).id, b = (await otp('b')).id; await otp('c');
    const slug = (await una(`select slug from help_articles order by slug limit 1`)).slug;
    const trozo = (n) => una(`insert into help_chunks (slug, lang, ord, sec, nivel, title, heading, body, audience) values ($1, 'es', $2, 0, 2, 'Prueba del deshacer', $3, 'Texto de antes con acentuación', 'equipo') returning id::text`, [slug, ORD + n, `Trozo ${n}`]);
    const h1 = (await trozo(1)).id, h2 = (await trozo(2)).id;
    const antes = await filas();
    ok(antes.length === 5, 'lo previo está en la base: 3 códigos y 2 trozos de ayuda');

    F = await D.foto(url, { solo: TABLAS, esperaMs: 3000 });
    ok(F.tablas.length === 2, 'la foto es solo de otp_codes y help_chunks (no toca el resto de la base)');
    ok(await niega({ solo: TABLAS, esperaMs: 300 }, /ya está usando esta base/), 'una segunda foto a la vez se niega: la base ya la tiene otra prueba que se deshace');

    // Lo que hace una prueba (y el servidor), confirmado: cambia una fila previa, borra otra y agrega una nueva, en las dos tablas.
    await C.query(`update otp_codes set attempts = 3, used_at = now() where id = $1::bigint`, [a]);
    await C.query(`delete from otp_codes where id = $1::bigint`, [b]);
    await otp('nuevo');
    await C.query(`update help_chunks set body = 'Otro texto', heading = 'Cambiado' where id = $1::bigint`, [h1]);
    await C.query(`delete from help_chunks where id = $1::bigint`, [h2]);
    await trozo(3);
    ok((await filas()).join('\n') !== antes.join('\n'), 'la base cambió (si no, no se probaría nada)');

    let r = null, error = '';
    try { r = await D.deshacer(C, F, { esperaMs: 300 }); } catch (e) { error = e.message; await C.query('rollback').catch(() => {}); }
    ok(!!r, `el deshacer termina${error ? ` → ${error.slice(0, 200)}` : ''}`);
    ok(r?.devueltas >= 2, `devuelve las filas previas que cambiaron (${r?.devueltas ?? 0}): un código (identidad) y un trozo (identidad y columna generada)`);
    ok(r?.repuestas >= 2, `repone las filas previas que se borraron, con su mismo id (${r?.repuestas ?? 0})`);
    ok(r?.borradas >= 2, `borra las filas nuevas (${r?.borradas ?? 0})`);
    ok(r?.distintas.length === 0, `las dos tablas quedan iguales a la foto${r?.distintas.length ? ` → ${r.distintas.join(', ')}` : ''}`);
    const despues = await filas();
    ok(despues.join('\n') === antes.join('\n'), 'cada fila previa volvió idéntica (mismo id, mismas horas, misma columna generada)');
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
