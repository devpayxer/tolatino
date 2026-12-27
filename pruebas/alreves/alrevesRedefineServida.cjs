// Prueba al revés de redefineServida (24 dic, fallo real: caso_partes en 1123, servida, y 1046, después). Se escribe una migración nueva con número menor que las servidas que define lo mismo que
// una de ellas: el guardián cae con su mensaje. No cae si otra posterior la vuelve a definir, si solo la nombra un comentario, si es un objeto nuevo o si su número es mayor. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = ENT.RAIZ, G = 'redefineServida', MD = 'packages/db/migrations', V = path.join(R, MD, '0002_zz_alreves_pisa.sql'), P = path.join(R, MD, '9998_zz_alreves_une.sql');
const correr = () => { try { execFileSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '?'; } };
/* El ejemplo es una función que solo definen migraciones ya servidas: caso_partes la vuelve a unir la 1331, y una posterior que lo resuelve no cae. */
const FN = 'create or replace function evt_sincronizar_fechas(a int) returns int language sql as $$ select 1 $$;\n';
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const def = (f) => { const t = fs.readFileSync(path.join(R, f), 'utf8'), i = t.search(/create or replace function perfil_fuerza\(/), d = /\bas (\$\w*\$)/.exec(t.slice(i)), a = i + d.index + d[0].length; return t.slice(i, t.indexOf(d[1], a) + d[1].length) + ';\n'; };
const VIEJA = def(MD + '/0859_cocinas_de_casa.sql'), DE_HOY = def(archivoUltimaFn('perfil_fuerza')), ULTIMA = DE_HOY.replace(/(\n)([^\n]*\$\w*\$;\n)$/, '\n  -- un renglón nuevo\n$2');
const casos = [
  ['una función', V, FN, /redefine función evt_sincronizar_fechas, que la \d{4}/],
  ['una función con su esquema y sin «or replace»', V, 'drop function if exists evt_sincronizar_fechas; CREATE FUNCTION public.evt_sincronizar_fechas() returns int language sql as $$ select 1 $$;\n', /función evt_sincronizar_fechas/],
  ['una función a la que le cambia el texto', V, "do $$ declare t text := pg_get_functiondef('evt_sincronizar_fechas'::regproc); begin execute replace(t, 'a', 'b'); end $$;\n", /función evt_sincronizar_fechas/],
  ['una vista', V, 'create or replace view evt_ventas_negocio_dia as select 1 as x;\n', /redefine vista evt_ventas_negocio_dia/],
  ['un trigger', V, 'drop trigger if exists disputes_terminal on disputes;\ncreate trigger disputes_terminal before update of status\n on disputes for each row execute function disputes_terminal();\n', /redefine trigger disputes_terminal en disputes/],
  ['una política', V, 'drop policy if exists acceso on menu_readings;\ncreate policy acceso on menu_readings using (true);\n', /redefine política acceso en menu_readings/],
  ['una restricción', V, 'alter table licenses add constraint licenses_issued_by_check check (true);\n', /redefine restricción licenses_issued_by_check en licenses/],
  ['una posterior lo resuelve', V, FN, null, FN],
  ['solo lo nombra un comentario', V, '-- create or replace function evt_sincronizar_fechas(a int)\n/* create view evt_ventas_negocio_dia as */ select 1;\n', null],
  ['un objeto nuevo', V, 'create function zz_alreves_nueva() returns int language sql as $$ select 1 $$;\n', null],
  ['la nueva lleva el número mayor', P, FN, null],
  // 26 dic (perfil_fuerza) · Una posterior a todas, escrita desde el cuerpo de la 0859 en vez del último.
  ['escrita desde una versión vieja', P, VIEJA, /perfil_fuerza no parte de su última versión \(\d{4}\)/],
  ['a propósito y con su motivo', P, '-- vuelve a la de antes: perfil_fuerza · prueba del guardián, no se sirve\n' + VIEJA, null],
  ['a propósito, sin decir por qué', P, '-- vuelve a la de antes: perfil_fuerza ·\n' + VIEJA, /perfil_fuerza no parte de su última versión/],
  ['copiada de la última, con algo más', P, ULTIMA, null],
];
let bien = 0;
for (const [que, f, sql, esperado, otra] of casos) {
  let l; try { fs.writeFileSync(f, sql); if (otra) fs.writeFileSync(P, otra); l = correr(); } finally { for (const x of [V, P]) fs.rmSync(x, { force: true }); }
  const ok = esperado ? esperado.test(l) : l === ''; if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${esperado ? 'al revés' : 'no cae'}: ${que}${l ? ' → ' + l.trim().slice(0, 200) : ''}`);
}
const limpio = correr() === '';
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`); process.exit(bien === casos.length && limpio ? 0 : 1);
