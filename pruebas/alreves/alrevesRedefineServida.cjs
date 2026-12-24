// Prueba al revés de redefineServida (24 dic, fallo real: caso_partes en 1123, servida, y 1046, después). Se escribe una migración nueva con número menor que las servidas que define lo mismo que
// una de ellas: el guardián cae con su mensaje. No cae si otra posterior la vuelve a definir, si solo la nombra un comentario, si es un objeto nuevo o si su número es mayor. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = ENT.RAIZ, G = 'redefineServida', MD = 'packages/db/migrations', V = path.join(R, MD, '0002_zz_alreves_pisa.sql'), P = path.join(R, MD, '9998_zz_alreves_une.sql');
const correr = () => { try { execFileSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '?'; } };
const FN = 'create or replace function caso_partes(a int) returns int language sql as $$ select 1 $$;\n';
const casos = [
  ['una función', V, FN, /redefine función caso_partes, que la \d{4}/],
  ['una función con su esquema y sin «or replace»', V, 'drop function if exists caso_partes; CREATE FUNCTION public.caso_partes() returns int language sql as $$ select 1 $$;\n', /función caso_partes/],
  ['una función a la que le cambia el texto', V, "do $$ declare t text := pg_get_functiondef('caso_partes'::regproc); begin execute replace(t, 'a', 'b'); end $$;\n", /función caso_partes/],
  ['una vista', V, 'create or replace view evt_ventas_negocio_dia as select 1 as x;\n', /redefine vista evt_ventas_negocio_dia/],
  ['un trigger', V, 'drop trigger if exists disputes_terminal on disputes;\ncreate trigger disputes_terminal before update of status\n on disputes for each row execute function disputes_terminal();\n', /redefine trigger disputes_terminal en disputes/],
  ['una política', V, 'drop policy if exists acceso on menu_readings;\ncreate policy acceso on menu_readings using (true);\n', /redefine política acceso en menu_readings/],
  ['una restricción', V, 'alter table licenses add constraint licenses_issued_by_check check (true);\n', /redefine restricción licenses_issued_by_check en licenses/],
  ['una posterior lo resuelve', V, FN, null, FN],
  ['solo lo nombra un comentario', V, '-- create or replace function caso_partes(a int)\n/* create view evt_ventas_negocio_dia as */ select 1;\n', null],
  ['un objeto nuevo', V, 'create function zz_alreves_nueva() returns int language sql as $$ select 1 $$;\n', null],
  ['la nueva lleva el número mayor', P, FN, null],
];
let bien = 0;
for (const [que, f, sql, esperado, otra] of casos) {
  let l; try { fs.writeFileSync(f, sql); if (otra) fs.writeFileSync(P, otra); l = correr(); } finally { for (const x of [V, P]) fs.rmSync(x, { force: true }); }
  const ok = esperado ? esperado.test(l) : l === ''; if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${esperado ? 'al revés' : 'no cae'}: ${que}${l ? ' → ' + l.trim().slice(0, 200) : ''}`);
}
const limpio = correr() === '';
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`); process.exit(bien === casos.length && limpio ? 0 : 1);
