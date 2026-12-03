// 2 dic · El contenedor de la base de una prueba (ENT.DB de pruebas/lib/entorno.cjs). Sin PRUEBAS_DB_CONT la prueba usa la base de siempre,
// tlprueba-db-1: en la copia principal del repo y en el CI es lo que se quiere, pero en una copia de trabajo de un encargo (un «git worktree»,
// cada uno con su base) esa base es la de OTRO, y una prueba al revés que la rompe a propósito (quita un check, agrega una columna) la rompe para
// quien la está usando. Pasó dos veces el 2 dic (alreves9u2 corrió contra tlprueba-db-1 desde un worktree). Desde hoy: en un worktree, sin
// PRUEBAS_DB_CONT, la prueba se niega a tocar la base y dice cómo seguir. PRUEBAS_DB_CONT=tlprueba-db-1 la usa a propósito. Las pasadas de solo
// textos (ALREVES_SOLO_TEXTOS, pruebas/alreves/textos.cjs) no tocan la base y siguen con la de siempre. Guardián baseExplicitaEnWorktree; al revés:
// alreves9u2.
const fs = require('fs'), path = require('path');

const POR_DEFECTO = 'tlprueba-db-1';
// Un worktree tiene un ARCHIVO .git (gitdir: …) en su raíz; la copia principal, una carpeta.
const esWorktree = (raiz) => { try { return fs.statSync(path.join(raiz, '.git')).isFile(); } catch { return false; } };
function contenedorDeLaBase(env, enWorktree) {
  if (env.PRUEBAS_DB_CONT) return env.PRUEBAS_DB_CONT;
  if (enWorktree && !env.ALREVES_SOLO_TEXTOS) {
    throw new Error(`esta copia del repo es un worktree y falta PRUEBAS_DB_CONT: sin ella la prueba tocaría ${POR_DEFECTO}, la base de otro. ` +
      `Levanta la tuya (PRUEBAS_DB_CONT=<nombre> … bash pruebas/servir/base.sh) y corre con PRUEBAS_DB_CONT=<nombre>; para usar ${POR_DEFECTO} a propósito, PRUEBAS_DB_CONT=${POR_DEFECTO}.`);
  }
  return POR_DEFECTO;
}
// 2 dic (revisión de 53f0702) · Lo que TOCA la base fuera de una prueba (el corredor al cerrar las ventanas, subir.mjs al levantarla, servir.sh,
// base.sh, q.sh, fakecompose.sh) sigue la misma regla SIN la excepción de solo textos: con ALREVES_SOLO_TEXTOS en un worktree, cerrarVentanas no
// borra nada en tlprueba-db-1. Los .sh lo leen por la línea de órdenes: `node pruebas/lib/base-explicita.cjs` escribe el contenedor, o el motivo
// en stderr y sale con 2.
const contenedorParaTocar = (env, enWorktree) => contenedorDeLaBase({ ...env, ALREVES_SOLO_TEXTOS: '' }, enWorktree);
if (require.main === module) {
  try { process.stdout.write(contenedorParaTocar(process.env, esWorktree(path.resolve(__dirname, '..', '..'))) + '\n'); }
  catch (e) { process.stderr.write(`✗ ${e.message}\n`); process.exit(2); }
}
module.exports = { POR_DEFECTO, esWorktree, contenedorDeLaBase, contenedorParaTocar };
