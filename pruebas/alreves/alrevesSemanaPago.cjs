// Prueba al revés del guardián semanaDePagoEnPruebas (7 dic, rojo de la corrida 47881755512, un lunes): una prueba que paga la semana del repartidor
// usa la semana que paga el barrido (RD.semanaAPagar), nunca la semana en curso sacada de now(). Cada caso vuelve a la forma vieja en una prueba que
// paga y barre; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'semanaDePagoEnPruebas';
const casos = [
  ['pruebas/e2e/rep9w2.cjs', 'const semana = (await RD.semanaAPagar()).semana;', 'const semana = (await v1(`select to_char((now() at time zone \'America/New_York\'), \'IYYY-"W"IW\') as s`)).s;'],
  ['pruebas/alreves/alrevesLibro.cjs', 'const sem = (await RD.semanaAPagar()).semana;', 'const sem = (await v1(`select to_char(now() at time zone \'America/New_York\', \'IYYY-"W"IW\') as s`)).s;'],
  ['pruebas/e2e/din9w12a.cjs', 'const semana = (await RD.semanaAPagar()).semana;', 'const semana = (await v1(`select to_char(now(), \'IYYY-WIW\') as s`)).s;'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
