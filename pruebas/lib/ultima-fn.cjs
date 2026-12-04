// 29 nov · El archivo de la migración que tiene la ÚLTIMA definición de una función de la base, como lo lee el guardián (ultimaFn en
// guardianes/run.mjs: la última «create or replace function <nombre>(» en orden de archivo). Un caso «al revés» que rompe una función debe
// romperla ahí: si la rompe en una definición vieja, el guardián no lo ve y el caso sale «no cazado» cuando una migración nueva la redefine
// (pasó dos veces el 29 nov con com_votes_antes: 0240 → 0244 → 0246). Con esto el caso sigue a la función solo.
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const DIR = 'packages/db/migrations';
function archivoUltimaFn(nombre) {
  const re = new RegExp(`create or replace function ${nombre}\\(`);
  let f = null;
  for (const x of fs.readdirSync(path.join(RAIZ, DIR)).filter((y) => y.endsWith('.sql')).sort()) {
    if (re.test(fs.readFileSync(path.join(RAIZ, DIR, x), 'utf8'))) f = `${DIR}/${x}`;
  }
  if (!f) throw new Error(`ninguna migración define ${nombre}()`);
  return f;
}
// 4 dic · Lo mismo con una restricción («add constraint <nombre>»): la 0273 volvió a crear store_secrets_kind_check y el caso de secretoConDueno siguió
// rompiendo la de la 0213 (alrevesllaves rojo en el CI). El guardián alrevesSinDefinicionVieja lo caza; con esto el caso sigue a la restricción solo.
function archivoUltimaRestriccion(nombre) {
  const re = new RegExp(`add constraint ${nombre}\\b`);
  let f = null;
  for (const x of fs.readdirSync(path.join(RAIZ, DIR)).filter((y) => y.endsWith('.sql')).sort()) {
    if (re.test(fs.readFileSync(path.join(RAIZ, DIR, x), 'utf8'))) f = `${DIR}/${x}`;
  }
  if (!f) throw new Error(`ninguna migración crea la restricción ${nombre}`);
  return f;
}
module.exports = { archivoUltimaFn, archivoUltimaRestriccion };
