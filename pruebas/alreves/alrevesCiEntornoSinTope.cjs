// Prueba al revés del guardián ciEntornoSinTope (12 dic): el paso «uses: ./.github/actions/entorno-pruebas» lleva su propio timeout-minutes
// (máximo 20; hoy 15). CI 49024233850: la parte 10/12 se colgó 27 min en ese paso y el trabajo (timeout-minutes: 300) no lo cortaba.
// Cada caso siembra UN defecto; el guardián debe fallar con SU renglón ([ciEntornoSinTope]); se restaura todo.
// Cada texto a cambiar existe tal cual (pruebas/alreves/textos.cjs lo comprueba).
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'ciEntornoSinTope';
const CI = '.github/workflows/ci.yml', NUEVO = '.github/workflows/tmp-alreves-entorno.yml';
const PASO = '      - uses: ./.github/actions/entorno-pruebas\n        timeout-minutes: 15   # 12 dic: lo normal 3-4 min; CI 49024233850 se colgó 27 min aquí (guardián ciEntornoSinTope)\n';
const SIN = '      - uses: ./.github/actions/entorno-pruebas\n';
const wf = (paso) => `name: tmp\non: workflow_dispatch\njobs:\n  uno:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${paso}`;
const casos = [
  ['quitar el tope de un paso', [[CI, PASO, SIN]]],
  ['tope de 300 (el del trabajo)', [[CI, 'timeout-minutes: 15   # 12 dic: lo normal', 'timeout-minutes: 300   # 12 dic: lo normal']]],
  ['tope enorme (21)', [[CI, 'timeout-minutes: 15   # 12 dic: lo normal', 'timeout-minutes: 21   # 12 dic: lo normal']]],
  ['tope 0', [[CI, 'timeout-minutes: 15   # 12 dic: lo normal', 'timeout-minutes: 0   # 12 dic: lo normal']]],
  ['tope comentado', [[CI, 'timeout-minutes: 15   # 12 dic: lo normal', '# timeout-minutes: 15   # 12 dic: lo normal']]],
  ['tope en el paso de al lado, no en el suyo', [[CI, PASO + '      - name: Regresión de todas las fases en base nueva', SIN + '      - name: Regresión de todas las fases en base nueva\n        timeout-minutes: 15']]],
  ['workflow nuevo con el paso sin tope', [[NUEVO, null, wf(SIN)]]],
  ['workflow nuevo con el paso con name y sin tope', [[NUEVO, null, wf('      - name: Entorno\n        uses: ./.github/actions/entorno-pruebas\n')]]],
  ['workflow nuevo con tope enorme', [[NUEVO, null, wf(SIN + '        timeout-minutes: 300\n')]]],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [que, cambios] of casos) {
  const origs = new Map();
  let ok = true;
  for (const [f, a, b] of cambios) {
    const ruta = path.join(R, f);
    if (a === null) { origs.set(ruta, null); fs.writeFileSync(ruta, b); continue; }  // archivo nuevo: al terminar se borra
    if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); ok = false; break; }
    const actual = fs.readFileSync(ruta, 'utf8');
    if (!actual.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); ok = false; break; }
    if (!origs.has(ruta)) origs.set(ruta, actual);
    fs.writeFileSync(ruta, actual.replace(a, () => b));
  }
  let r = [false, ''];
  try { if (ok) r = correr(G); } finally { for (const [ruta, orig] of origs) { if (orig === null) fs.rmSync(ruta, { force: true }); else fs.writeFileSync(ruta, orig); } }
  if (ok) informe(que, r);
}
// Sin defecto, el guardián pasa (si no, los casos de arriba no probarían nada).
total++; const [fallaLimpio] = correr(G); console.log(`  ${fallaLimpio ? '✗' : '✓'} ${G} sin defecto pasa`); if (!fallaLimpio) bien++;
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
