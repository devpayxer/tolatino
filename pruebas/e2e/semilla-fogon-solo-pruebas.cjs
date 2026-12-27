// 27 dic · La semilla 0078 enciende el Fogón y «Pedir para la próxima apertura» SOLO en una base que dice que es de pruebas: en cualquier otra no enciende nada, y no mueve
// un interruptor que ya tocó alguien del equipo. En una transacción que se deshace. Uso: node pruebas/e2e/semilla-fogon-solo-pruebas.cjs
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const SQL = fs.readFileSync(path.join(ENT.RAIZ, 'infra/pruebas/semilla/0078_comida_otro_dia_y_fogon.sql'), 'utf8').replace(/^(begin|commit);$/gm, '');
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
(async () => {
  const c = new Client({ connectionString: ENT.DBURL }); await c.connect();
  const K = ['comida.fogon', 'comida.proxima_apertura'], van = async () => (await c.query(`select string_agg(enabled::text, ',' order by key) as x from feature_flags where key = any($1)`, [K])).rows[0].x;
  const caso = async (entorno, prep, espera, que) => { await c.query('savepoint s');
    await c.query(`update feature_flags set enabled = false, updated_by = null where key = any($1)`, [K]); if (prep) await prep();
    if (entorno === null) await c.query(`delete from platform_config where key = 'entorno'`); else await c.query(`update platform_config set value = to_jsonb($1::text) where key = 'entorno'`, [entorno]);
    await c.query(SQL); const x = await van(); ok(x === espera, `${que} (${x})`); await c.query('rollback to savepoint s'); };
  try {
    ok(!/^\s*(begin|commit)\b/im.test(SQL.replace(/do \$\$[\s\S]*?end \$\$;/g, '')), 'el archivo no cierra la transacción de esta prueba');
    await c.query('begin'); await c.query(`set local session_replication_role = replica`);
    ok((await c.query(`select value #>> '{}' as x from platform_config where key = 'entorno'`)).rows[0]?.x === 'pruebas', 'esta base dice que es de pruebas');
    await caso('pruebas', null, 'true,true', 'en una base de pruebas los enciende');
    await caso('produccion', null, 'false,false', 'en producción no enciende nada');
    await caso(null, null, 'false,false', 'en una base que no dice qué es, tampoco');
    await caso('pruebas', async () => { await c.query(`update feature_flags set updated_by = (select id from users order by created_at, id limit 1) where key = 'comida.fogon'`); }, 'false,true', 'el que ya tocó el equipo no se mueve');
  } catch (e) { mal++; console.log('  ✗ ' + e.message); }
  finally { await c.query('rollback').catch(() => undefined); await c.end(); }
  console.log(`\n${n} comprobaciones, ${mal} fallas`); process.exit(mal ? 1 : 0);
})();
