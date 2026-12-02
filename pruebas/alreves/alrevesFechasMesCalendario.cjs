// Prueba al revés del guardián fechasDePruebaSinMesCalendario (2 dic): una prueba que arma su fecha con el mes calendario de «hoy ± algo»
// (date_trunc('month', hoy + N)), que cambia de distancia a hoy según el día del mes en que corre (pat002 y pat003 cayeron la primera mitad
// de diciembre). Cada forma debe fallar con SU mensaje ([guardián]); y dos controles que NO deben caer (el mes de hoy tal cual, y restar un mes
// FUERA del date_trunc). Se restaura siempre. El texto «date_trunc(» se arma por partes para que este archivo no caiga en su propio guardián.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'fechasDePruebaSinMesCalendario';
const DT = 'date_' + 'trunc(';
const P2 = 'pruebas/e2e/pat002.cjs', P3 = 'pruebas/e2e/pat003.cjs';
const A2 = "const HZ = sql(`select ('${SZ0}'::date + interval '1 month')::date::text`)";
const A3 = "const HR = sql(`select ('${S0}'::date + interval '1 month')::date::text`)";
const casos = [
  // [forma, archivo, texto a cambiar, defecto, debe caer]
  ['el día 15 del mes de hoy + 90 (pat002 de antes)', P2, A2, "const HZ = sql(`select (" + DT + "'month', ${HOY} + 90) + interval '14 days')::date::text`)", true],
  ['el día 15 del mes de now() + 90 (pat003 de antes)', P3, A3, "const HR = sql(`select (" + DT + "'month', (now() at time zone 'America/New_York')::date + 90) + interval '14 days')::date::text`)", true],
  ['current_date con un intervalo dentro', P2, A2, "const HZ = sql(`select " + DT + "'month', current_date + interval '3 months')::date::text`)", true],
  ['now() menos días dentro', P3, A3, "const HR = sql(`select " + DT + "'month', now() - interval '40 days')::date::text`)", true],
  ['control: el mes de hoy tal cual', P2, A2, "const HZ = sql(`select " + DT + "'month', (now() at time zone 'America/New_York')::date)::date::text`)", false],
  ['control: restar un mes FUERA del date_trunc', P3, A3, "const HR = sql(`select (" + DT + "'month', (now() at time zone 'America/New_York')::date) - interval '1 month')::date::text`)", false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
let bien = 0;
for (const [forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
