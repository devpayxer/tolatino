// Prueba al revés de funcionConCuerpoEnDolares (30 nov; LAUNCH 9b «0257: lo que dejó la revisión de Fable», segunda ronda): toda función y procedimiento de las
// migraciones lleva su cuerpo entre $…$, que es lo que leen los guardianes de las definiciones vivas de la base. Cada caso escribe una migración nueva a
// propósito y el guardián tiene que fallar con SU mensaje (o, en los de control, NO fallar); después se borra y los guardianes quedan limpios. No toca la base.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'funcionConCuerpoEnDolares';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const NUEVA = 'packages/db/migrations/9998_alreves_cuerpo_dolares.sql';
const BUENA = "create or replace function alreves_cuerpo_buena(k text) returns int language sql stable as $$ select 1 $$;\n";
const casos = [
  ["create or replace function alreves_cuerpo_q(k text) returns int language sql stable as 'select 1';\n" + BUENA, 'alreves_cuerpo_q(…) lleva su cuerpo entre comillas simples', 'una función con el cuerpo entre comillas simples (y la siguiente, con $$, no la tapa)'],
  ["create or replace function alreves_cuerpo_q(k text) returns int language sql stable begin atomic select 1; end;\n" + BUENA, 'alreves_cuerpo_q(…) no lleva su cuerpo entre $…$', 'una función con «begin atomic»'],
  ["create or replace function alreves_cuerpo_q(k text) returns int language sql immutable return 1;\n" + BUENA, 'alreves_cuerpo_q(…) no lleva su cuerpo entre $…$', 'una función con «return …»'],
  ["create or replace procedure alreves_cuerpo_p(k text) language sql as 'select 1';\n" + BUENA, 'alreves_cuerpo_p(…) lleva su cuerpo entre comillas simples', 'un procedimiento con el cuerpo entre comillas simples'],
  [BUENA + "create or replace function alreves_cuerpo_t(k text) returns int language plpgsql as $f$ begin return 1; end $f$;\ncreate or replace procedure alreves_cuerpo_p2(k text) language sql as $$ select 1 $$;\n", null, 'control: cuerpos entre $$ y entre $tag$ (función y procedimiento)'],
  [BUENA + "-- create function alreves_cuerpo_c(k text) returns int as 'select 1';\n/* create function alreves_cuerpo_d(k text) returns int as 'select 1'; */\n", null, 'control: la forma mala en un comentario no es la forma mala'],
  [BUENA + "create or replace function alreves_cuerpo_h(k text) returns text language sql as $$ select 'a' as x $$;\n", null, 'control: un «as» dentro del cuerpo y comillas dentro de $$'],
];
for (const [sql, msg, que] of casos) {
  const ruta = path.join(R, NUEVA);
  fs.writeFileSync(ruta, sql);
  let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
