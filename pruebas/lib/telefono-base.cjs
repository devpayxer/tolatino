// 3 dic · Lo de los teléfonos de prueba 570-555 que NO puede tener efectos al cargarse (telefono-libre.cjs carga entorno.cjs, que copia secretos.env a process.env y crea
// carpetas): la cuenta de ocupados, el umbral y la orden que recrea la base local. Lo leen telefono-libre.cjs (las pruebas) y scripts/ci/subir.mjs (la herramienta de
// subida, que NO debe cargar entorno.cjs: sus hijos heredarían una clave de la base ya vieja). Todo recibe `env` (por defecto process.env) y nada lo modifica.
const { execFileSync } = require('child_process');
const BX = require('./base-explicita.cjs'), RAIZ = require('path').resolve(__dirname, '..', '..');

const TOTAL = 10000, UMBRAL = 0.9, PREFIJO = '570555';
const SQL_OCUPADOS = `select count(*) from users where phone like '+1${PREFIJO}____'`;
// El nombre del contenedor de la base (lo mismo que ENT.DB de entorno.cjs): solo letras, cifras, «_», «.» y «-»; con otra cosa, error (va dentro de una orden de shell).
const NOMBRE = /^[a-z0-9][a-z0-9_.-]*$/;
const dbDe = (env = process.env) => {
  // En un worktree sin PRUEBAS_DB_CONT, base-explicita se niega (tlprueba-db-1 es la base de otro): nunca se toca la ajena.
  const n = BX.contenedorParaTocar(env, BX.esWorktree(RAIZ));
  if (!NOMBRE.test(n)) throw new Error(`PRUEBAS_DB_CONT «${String(n).slice(0, 60)}» no es un nombre de contenedor válido (letras, cifras, «_», «.» y «-»)`);
  return n;
};
// Un valor entre comillas simples para el shell (una comilla simple dentro se cierra, se escapa y se abre otra vez).
const entre = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;
// La orden que recrea la base local de pruebas (contenedor, su volumen y migraciones + semilla), con las variables PRUEBAS_* de `env`, cada una entre comillas.
function ordenRecrear(env = process.env) {
  const DB = dbDe(env);
  const vars = ['PRUEBAS_SALIDA', 'PRUEBAS_DB_CONT', 'PRUEBAS_DB_PUERTO', 'PRUEBAS_MEDIOS_CONT', 'PRUEBAS_S3_PUERTO', 'PRUEBAS_WEB_PUERTO'].filter((k) => env[k]).map((k) => `${k}=${entre(env[k])}`);
  return `docker rm -f ${entre(DB)} && docker volume rm ${entre(DB + '-data')} && ${vars.length ? vars.join(' ') + ' ' : ''}bash pruebas/servir/base.sh`;
}
// Cuántos números están ocupados, SIEMPRE en el contenedor que ordenRecrear borraría (docker exec), nunca por DATABASE_URL (que puede apuntar a otra base).
const contarOcupados = (env = process.env) => Number(execFileSync('docker', ['exec', '-i', dbDe(env), 'psql', '-U', 'tolatino', '-d', 'tolatino', '-At'], { input: SQL_OCUPADOS, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30_000 }).toString().trim());
// La DATABASE_URL de un secretos.env (base.sh la reescribe al crear la base: la clave cambia).
const leerDatabaseUrl = (texto) => /^DATABASE_URL=(.+)$/m.exec(String(texto ?? ''))?.[1]?.trim() || null;
module.exports = { TOTAL, UMBRAL, PREFIJO, SQL_OCUPADOS, NOMBRE, dbDe, entre, ordenRecrear, contarOcupados, leerDatabaseUrl };
