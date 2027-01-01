// 1 ene (carril de velocidad) · Tres arreglos de tiempo del servidor, comprobados sin mirar el reloj, con el código REAL de apps/web/lib:
//  1. Los contadores de una categoría calculan los filtros de cada negocio UNA vez, no una por cada contador (forma_abierta se llamaba miles de veces).
//  2. «Qué negocios venden esto» busca las cosas del catálogo de cada servicio por su índice (items_template_idx), no recorriendo todas las cosas.
//  3. La búsqueda compara «a un error de letra» de una pasada (antes armaba una tabla por palabra y subcategoría: ~0,2 s de procesador), con el mismo resultado.
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const path = require('path');
const { Client } = require(require.resolve('pg', { paths: [path.join(ENT.RAIZ, 'apps/web')] }));
let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FALLO ASSERT ' + m); process.exit(1); } console.log('  ✓', m); };

(async () => {
  let pedida = null;
  const base = { db: () => ({ query: async (sql, params) => { pedida = [sql, params]; return { rows: [] }; } }) };
  const stubs = { 'apps/web/lib/db.ts': base };
  const cat = cargarApp('apps/web/lib/categoria.ts', stubs), vista = cargarApp('apps/web/lib/categoria-vista.ts', stubs);
  const platos = cargarApp('apps/web/lib/buscar-platos.ts', stubs), buscar = cargarApp('apps/web/lib/buscar.ts', stubs);
  const pg = new Client({ connectionString: ENT.DBURL });
  await pg.connect();
  try {
    const ciudad = (await pg.query(`select city_id from businesses where category_id = 'NEG-FIESTA' and status = 'active' group by 1 order by count(*) desc limit 1`)).rows[0]?.city_id;
    ok(ciudad, 'la semilla tiene negocios de fiestas');
    const llamadas = async (cols) => {
      await vista.contar({ ciudad, lat: 40.958, lng: -75.974, rad: 25 }, 'NEG-FIESTA', null, [], cols);
      await pg.query('begin');
      await pg.query(`set local track_functions = 'all'`);
      const van = async () => (await pg.query(`select coalesce(sum(calls), 0)::int as c from pg_stat_xact_user_functions where funcname = 'forma_abierta'`)).rows[0].c;
      const antes = await van(); // lo de la medida anterior de esta conexión puede seguir sin volcarse
      const total = (await pg.query(...pedida)).rows[0].total;
      const despues = await van();
      await pg.query('rollback');
      return { total, llamadas: despues - antes };
    };
    // Etiquetas que de verdad tienen esos negocios: con una que nadie tiene, la base ni llega a mirar lo que está a la vista.
    const k = (await pg.query(`select f from businesses b, unnest(b.filter_values) f where b.city_id = $1 and b.category_id = 'NEG-FIESTA' and b.status = 'active' group by 1 order by count(*) desc, 1 limit 1`, [ciudad])).rows[0]?.f;
    ok(k, 'y alguno tiene filtros marcados');
    const col = (add) => cat.condicionClave(k, add);
    const una = await llamadas([col]);
    const diez = await llamadas(Array(10).fill(col));
    ok(una.total > 0 && una.llamadas > 0, `el contador de fiestas mira ${una.total} negocios (${una.llamadas} preguntas a forma_abierta)`);
    ok(diez.llamadas === una.llamadas, `con diez contadores pregunta lo mismo que con uno (${diez.llamadas} = ${una.llamadas})`);

    await pg.query('begin');
    await pg.query('set local enable_seqscan = off');
    const plan = (await pg.query(`explain (costs off) ${platos.NEGOCIOS_POR_PLATO('$2')}`, [ciudad, 'pizza:*'])).rows.map((x) => x['QUERY PLAN']).join('\n');
    await pg.query('rollback');
    ok(/items_template_idx[\s\S]{0,200}Index Cond: \(template_id = al\.id\)/.test(plan), 'las cosas de cada servicio del catálogo se buscan por su índice');
  } finally { await pg.end(); }

  const tabla = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  const todas = [''];
  for (let l = 1; l <= 5; l++) for (const w of todas.filter((x) => x.length === l - 1)) for (const c of 'abc') todas.push(w + c);
  let distintas = 0;
  for (const a of todas) for (const b of todas) if ((tabla(a, b) <= 1) !== buscar.aUnaLetra(a, b)) distintas++;
  ok(distintas === 0, `«a un error de letra» dice lo mismo que la distancia de edición en ${todas.length ** 2} pares`);
  ok(!/Array\.from\(/.test(/const aUnaLetra[\s\S]*?export function resaltar/.exec(require('fs').readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/buscar.ts'), 'utf8'))[0]), 'comparar una palabra no arma tablas');
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO ' + (e.stack || e.message)); process.exit(1); });
