// 29 nov · La base compartida que una suite «al revés» rompe a propósito (una función, un check) para ver que su prueba de punta a punta lo caza.
// La devolvía con un «finally», que no corre si el proceso muere por una señal: el tope de subir.mjs manda SIGINT, un kill SIGTERM o SIGKILL. Y
// un manejador de señales tampoco sirve: estas suites son sincrónicas de punta a punta (spawnSync), así que Node lo correría al final, y mientras
// tanto la suite seguiría sin parar. Pasó el 29 nov: el corte de alreves9bfusion dejó follows_comunidad sin la 0244 en la base compartida y fusion9b
// salió 134/137 después sin que nada dijera por qué.
// Así: ANTES de romper, la suite deja una marca fuera del repo ($PRUEBAS_SALIDA/base-rota/<contenedor>-<suite>.json) con lo que la devuelve
// (archivos de migración, que son idempotentes, y/o su SQL); la quita después de devolverla. Si muere a mitad, la marca queda, y quien use esa base
// después (la propia suite al empezar, y la prueba de punta a punta que la suite rompe: fusion9b, nota9u2) la devuelve con devolver() y lo dice.
// Guardián alrevesDevuelveLaBase; al revés en alrevesSeguro.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ENT = require('./entorno.cjs');
const DIR = path.join(ENT.S, 'base-rota');
const archivo = (suite) => path.join(DIR, `${ENT.DB}-${suite}.json`);
const aplicar = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] });
/** Antes de romper la base: la marca con lo que la devuelve ({ migraciones: [rutas del repo], sql }). */
function marcar(suite, como) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(archivo(suite), JSON.stringify({ suite, pid: process.pid, migraciones: como.migraciones ?? [], sql: como.sql ?? '', en: new Date().toISOString() }));
}
/** Después de devolverla. */
function quitar(suite) { try { fs.unlinkSync(archivo(suite)); } catch { /* ya no estaba */ } }
/* La suite que dejó la marca sigue viva: rompió la base A PROPÓSITO y es ella quien corre ahora la prueba (fusion9b, nota9u2) para ver que lo caza;
   devolverla ahí curaría el defecto antes de mirarlo y el caso saldría «no cazado». Solo se devuelve la de una suite que ya no está (cortada). */
const vivo = (pid) => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** Quien usa la base: devuelve lo que una suite cortada a mitad dejó roto en ESTA base (su contenedor), y lo dice. → cuántas devolvió. */
function devolver(decir = (l) => console.log(l)) {
  let marcas = [], n = 0;
  try { marcas = fs.readdirSync(DIR).filter((f) => f.startsWith(`${ENT.DB}-`) && f.endsWith('.json')).sort(); } catch { return 0; }
  for (const f of marcas) {
    const m = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    if (vivo(m.pid)) continue;
    n++;
    for (const r of m.migraciones) aplicar(fs.readFileSync(path.join(ENT.RAIZ, r), 'utf8'));
    if (m.sql) aplicar(m.sql);
    fs.unlinkSync(path.join(DIR, f));
    decir(`  ! la base quedó rota por ${m.suite}, cortada a mitad (${m.en}): la devolví (${[...m.migraciones.map((r) => path.basename(r)), ...(m.sql ? ['su SQL'] : [])].join(', ')})`);
  }
  return n;
}
module.exports = { marcar, quitar, devolver, DIR };
