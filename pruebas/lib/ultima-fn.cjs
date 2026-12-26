// 29 nov · La ÚLTIMA definición de una función de la base, en orden de migración: el archivo (archivoUltimaFn, para los casos «al revés») y su cuerpo (ultimaFn, lo que leen
// guardianes/run.mjs y sus fragmentos). UNA sola copia. Un caso «al revés» que rompe una función debe romperla ahí: si la rompe en una definición vieja, el guardián no lo ve y el caso
// sale «no cazado» cuando una migración nueva la redefine (pasó dos veces el 29 nov con com_votes_antes: 0240 → 0244 → 0246). Con esto el caso sigue a la función solo.
// 24 dic · Vale cualquier forma de escribirla: mayúsculas, con o sin «or replace», espacios o saltos de línea de más, public. y comillas, y cualquier $etiqueta$. Un «drop function»
// posterior la quita. Lo que está en un comentario (--) no cuenta.
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const DIR = 'packages/db/migrations';
const deDisco = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
function ultimaDe(nombre, leer) {
  const ESQ = `(?:"?public"?\\s*\\.\\s*)?`, NOM = `(?:"${nombre}"|\\b${nombre}\\b)`;
  const crea = new RegExp(`\\bcreate\\s+(?:or\\s+replace\\s+)?function\\s+${ESQ}${NOM}\\s*\\(`, 'gi'), quita = new RegExp(`\\bdrop\\s+function\\s[^;]*?${NOM}`, 'gi');
  const suena = new RegExp(nombre, 'i');
  let ult = null;
  for (const x of fs.readdirSync(path.join(RAIZ, DIR)).filter((y) => y.endsWith('.sql')).sort()) {
    const t = leer(`${DIR}/${x}`, 'utf8');
    if (!suena.test(t)) continue;
    const viva = (m) => !t.slice(t.lastIndexOf('\n', m.index) + 1, m.index).includes('--');
    const pasos = [...[...t.matchAll(crea)].filter(viva).map((m) => ({ i: m.index, crea: true })), ...[...t.matchAll(quita)].filter(viva).map((m) => ({ i: m.index, crea: false }))].sort((a, b) => a.i - b.i);
    // «si no existe, créala» no la redefine cuando ya la creó una anterior (0807 con estado_negocio, de la 0782).
    const siFalta = (i) => new RegExp(`to_regprocedure\\('${nombre}\\([^']*\\)'\\) is null then\\s*execute \\$\\w*\\$\\s*$`, 'i').test(t.slice(Math.max(0, i - 200), i));
    for (const p of pasos) if (!(p.crea && ult && siFalta(p.i))) ult = p.crea ? { archivo: `${DIR}/${x}`, cuerpo: (/(\$\w*\$)([\s\S]*?)\1/.exec(t.slice(p.i)) ?? ['', '', ''])[2] } : null;
  }
  return ult;
}
const ultimaFn = (nombre, leer = deDisco) => ultimaDe(nombre, leer)?.cuerpo ?? '';
function archivoUltimaFn(nombre) {
  const u = ultimaDe(nombre, deDisco);
  if (!u) throw new Error(`ninguna migración define ${nombre}()`);
  return u.archivo;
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
module.exports = { ultimaFn, archivoUltimaFn, archivoUltimaRestriccion };
