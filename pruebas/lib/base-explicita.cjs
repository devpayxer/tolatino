// 2 dic · El contenedor de la base de una prueba (ENT.DB de pruebas/lib/entorno.cjs). Sin PRUEBAS_DB_CONT la prueba usa la base de siempre,
// tlprueba-db-1: en la copia principal del repo y en el CI es lo que se quiere, pero en una copia de trabajo de un encargo (un «git worktree»,
// cada uno con su base) esa base es la de OTRO, y una prueba al revés que la rompe a propósito (quita un check, agrega una columna) la rompe para
// quien la está usando. Pasó dos veces el 2 dic (alreves9u2 corrió contra tlprueba-db-1 desde un worktree). Desde hoy: en un worktree, sin
// PRUEBAS_DB_CONT, la prueba se niega a tocar la base y dice cómo seguir. PRUEBAS_DB_CONT=tlprueba-db-1 la usa a propósito. Las pasadas de solo
// textos (ALREVES_SOLO_TEXTOS, pruebas/alreves/textos.cjs) no tocan la base y siguen con la de siempre. Guardián baseExplicitaEnWorktree; al revés:
// alreves9u2.
const fs = require('fs'), path = require('path'), os = require('os');

const POR_DEFECTO = 'tlprueba-db-1';
// Un worktree tiene un ARCHIVO .git (gitdir: …) en su raíz; la copia principal, una carpeta.
const esWorktree = (raiz) => { try { return fs.statSync(path.join(raiz, '.git')).isFile(); } catch { return false; } };
function contenedorDeLaBase(env, enWorktree) {
  if (env.PRUEBAS_DB_CONT) return env.PRUEBAS_DB_CONT;
  if (enWorktree && !env.ALREVES_SOLO_TEXTOS) {
    throw new Error(`esta copia del repo es un worktree y falta PRUEBAS_DB_CONT: sin ella la prueba tocaría ${POR_DEFECTO}, la base de otro. ` +
      `Levanta la tuya (PRUEBAS_SALIDA=<tu salida> PRUEBAS_DB_CONT=<nombre> PRUEBAS_DB_PUERTO=<puerto> … bash pruebas/servir/base.sh) y corre con esas mismas variables; ` +
      `para usar ${POR_DEFECTO} a propósito, PRUEBAS_DB_CONT=${POR_DEFECTO} (con su salida, la de por defecto).`);
  }
  return POR_DEFECTO;
}
// 4 dic (9w-7b) · La URL de la base (ENT.DBURL de pruebas/lib/entorno.cjs; la que usan pg y psql). ENT.DB solo cubría el contenedor de «docker exec»: una
// prueba que se conectaba con process.env.DATABASE_URL (la de la salida POR DEFECTO, que pruebas/lib/entorno.cjs copiaba) escribió desde un worktree en
// tlprueba-db-1 (dlv9w7, 4 dic). Misma regla que el contenedor: en un worktree, sin PRUEBAS_DB_CONT, error (la pasada de solo textos no tiene base: «»).
// En un worktree con OTRO contenedor: sin URL, error (pg caería en localhost:5432); sin PRUEBAS_DB_PUERTO, error (no hay con qué comparar); una URL
// al 5432 (la base de siempre) o a otro puerto que PRUEBAS_DB_PUERTO, error. Fuera de un worktree, solo lo último. Guardián pruebaConfirmaSoloEnSuBase;
// al revés: alreves9w7.
const PUERTO_POR_DEFECTO = '5432';
function urlDeLaBase(env, enWorktree) {
  const url = String(env.DATABASE_URL ?? '').trim();
  if (enWorktree && !env.PRUEBAS_DB_CONT) {
    if (env.ALREVES_SOLO_TEXTOS) return '';
    contenedorDeLaBase(env, enWorktree);   // lanza con el motivo y cómo seguir
  }
  const cont = contenedorDeLaBase(env, enWorktree), otro = cont !== POR_DEFECTO;
  if (!url) {
    if (enWorktree && otro && !env.ALREVES_SOLO_TEXTOS) throw new Error(`falta la DATABASE_URL de ${cont}: corre con la salida de tu base (PRUEBAS_SALIDA=… de base.sh); sin ella, pg iría a localhost:5432 (${POR_DEFECTO}).`);
    return '';
  }
  let puerto = '';
  try { puerto = new URL(url).port || PUERTO_POR_DEFECTO; } catch { throw new Error('DATABASE_URL no es una dirección de postgres'); }
  if (enWorktree && otro && !env.PRUEBAS_DB_PUERTO) {
    throw new Error(`falta PRUEBAS_DB_PUERTO (el puerto de ${cont}): sin él no se puede comprobar que DATABASE_URL es la de tu base.`);
  }
  if (enWorktree && otro && puerto === PUERTO_POR_DEFECTO) {
    throw new Error(`DATABASE_URL apunta al puerto ${PUERTO_POR_DEFECTO} (${POR_DEFECTO}, la base de otro) y la prueba es de ${cont}: corre con la salida de tu base (PRUEBAS_SALIDA=… de base.sh).`);
  }
  if (env.PRUEBAS_DB_PUERTO && otro && puerto !== String(env.PRUEBAS_DB_PUERTO)) {
    throw new Error(`DATABASE_URL apunta al puerto ${puerto} y PRUEBAS_DB_PUERTO dice ${env.PRUEBAS_DB_PUERTO} (${cont}): no es la misma base.`);
  }
  return url;
}
// 4 dic (9w-7b, revisión de Fable) · La SALIDA de la corrida (secretos.env con la DATABASE_URL, garage.toml, server.log): «la de por defecto» se decide
// por la RUTA resuelta (<tmp>/tolatino-pruebas), no por si la variable está puesta (pruebas/correr.mjs pasa siempre PRUEBAS_SALIDA, también la de por
// defecto). En un worktree, la salida por defecto es la de la copia principal: su DATABASE_URL no es tuya, salvo PRUEBAS_DB_CONT=tlprueba-db-1 a
// propósito. salidaPropia (base.sh y servir.sh: `node pruebas/lib/base-explicita.cjs --salida-propia`): en un worktree con otro contenedor, la salida y
// los secretos no son los de por defecto, y la base y Garage tienen contenedor y puerto propios (nada de tlprueba-medios-1 ni :3900).
const SALIDA_POR_DEFECTO = () => path.resolve(os.tmpdir(), 'tolatino-pruebas');
const salidaDe = (env) => path.resolve(env.PRUEBAS_SALIDA || SALIDA_POR_DEFECTO());
const secretosDe = (env) => path.resolve(env.PRUEBAS_SECRETOS || path.join(salidaDe(env), 'secretos.env'));
const secretosPorDefecto = (env) => secretosDe(env) === path.join(SALIDA_POR_DEFECTO(), 'secretos.env');
const salidaPorDefecto = (env) => salidaDe(env) === SALIDA_POR_DEFECTO() || secretosPorDefecto(env);
// En un worktree, ¿la DATABASE_URL de los secretos de esta corrida es de OTRO? (los de por defecto y la base no es tlprueba-db-1 a propósito).
const secretosDeOtro = (env, enWorktree) => !!enWorktree && secretosPorDefecto(env) && env.PRUEBAS_DB_CONT !== POR_DEFECTO;
const MEDIOS_POR_DEFECTO = 'tlprueba-medios-1', S3_POR_DEFECTO = '3900';
function salidaPropia(env, enWorktree) {
  if (!enWorktree) return;
  const cont = contenedorParaTocar(env, enWorktree);
  if (cont === POR_DEFECTO) return;   // tlprueba-db-1 a propósito: con su salida
  const mal = [];
  if (salidaPorDefecto(env)) mal.push(`la salida es la de por defecto (${SALIDA_POR_DEFECTO()}): su secretos.env y su garage.toml son los de la copia principal`);
  if (!env.PRUEBAS_DB_PUERTO || env.PRUEBAS_DB_PUERTO === PUERTO_POR_DEFECTO) mal.push(`PRUEBAS_DB_PUERTO falta o es ${PUERTO_POR_DEFECTO} (el de ${POR_DEFECTO})`);
  if (!env.PRUEBAS_MEDIOS_CONT || env.PRUEBAS_MEDIOS_CONT === MEDIOS_POR_DEFECTO) mal.push(`PRUEBAS_MEDIOS_CONT falta o es ${MEDIOS_POR_DEFECTO} (las fotos de otro)`);
  if (!env.PRUEBAS_S3_PUERTO || env.PRUEBAS_S3_PUERTO === S3_POR_DEFECTO) mal.push(`PRUEBAS_S3_PUERTO falta o es ${S3_POR_DEFECTO} (el Garage de otro)`);
  if (mal.length) throw new Error(`esta copia del repo es un worktree con la base ${cont} y ${mal.join('; ')}. Corre con PRUEBAS_SALIDA, PRUEBAS_DB_PUERTO, PRUEBAS_MEDIOS_CONT y PRUEBAS_S3_PUERTO propios.`);
}
// 2 dic (revisión de 53f0702) · Lo que TOCA la base fuera de una prueba (el corredor al cerrar las ventanas, subir.mjs al levantarla, servir.sh,
// base.sh, q.sh, fakecompose.sh) sigue la misma regla SIN la excepción de solo textos: con ALREVES_SOLO_TEXTOS en un worktree, cerrarVentanas no
// borra nada en tlprueba-db-1. Los .sh lo leen por la línea de órdenes: `node pruebas/lib/base-explicita.cjs` escribe el contenedor, o el motivo
// en stderr y sale con 2.
function contenedorParaTocar(env, enWorktree) { return contenedorDeLaBase({ ...env, ALREVES_SOLO_TEXTOS: '' }, enWorktree); }
// --salida-propia: salidaPropia (base.sh, servir.sh). --url: la DATABASE_URL del entorno pasa por urlDeLaBase (servir.sh, antes de arrancar con la de $SEC).
if (require.main === module) {
  const wt = esWorktree(path.resolve(__dirname, '..', '..')), arg = process.argv[2] ?? '';
  try {
    if (arg === '--salida-propia') salidaPropia(process.env, wt);
    else if (arg === '--url') { if (!urlDeLaBase({ ...process.env, ALREVES_SOLO_TEXTOS: '' }, wt)) throw new Error('falta DATABASE_URL'); }
    else process.stdout.write(contenedorParaTocar(process.env, wt) + '\n');
  } catch (e) { process.stderr.write(`✗ ${e.message}\n`); process.exit(2); }
}
module.exports = { POR_DEFECTO, esWorktree, contenedorDeLaBase, contenedorParaTocar, urlDeLaBase, salidaPropia, secretosDeOtro, secretosPorDefecto, salidaPorDefecto, SALIDA_POR_DEFECTO };
