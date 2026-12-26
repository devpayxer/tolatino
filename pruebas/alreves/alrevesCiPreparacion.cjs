// Prueba al revés del guardián ciPreparacionConTope (3 dic, A1): la preparación de cada trabajo del CI no se cuelga (la corrida 47202192768 perdió 15 min
// en pnpm/action-setup). Cada caso siembra UN defecto en ci.yml, carga.yml, tiendas.yml o cascaras.yml; el guardián debe fallar con SU renglón
// ([ciPreparacionConTope]); se restaura. Cada texto a cambiar existe tal cual (pruebas/alreves/textos.cjs lo comprueba).
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'ciPreparacionConTope', CI = '.github/workflows/ci.yml', CG = '.github/workflows/carga.yml', TI = '.github/workflows/tiendas.yml', CA = '.github/workflows/cascaras.yml';
const PASO = "      - name: pnpm 10.28.0 (tope de 60 s";
const casos = [
  // pnpm sin su tope de 60 s por intento
  [CI, "' 60 npm install -g --prefix", "' 600 npm install -g --prefix"],
  [CG, "exec @ARGV' 60 npm install -g", "exec @ARGV' 6000 npm install -g"],
  // … sin el segundo intento
  [CI, 'p || { echo "::warning::pnpm no se instaló en 60 s (o falló): segundo intento" >&2; sleep 5; p; }', 'p'],
  [TI, 'p || { echo "::warning::pnpm no se instaló en 60 s (o falló): segundo intento" >&2; sleep 5; p; }', 'p'],
  // … el paso de pnpm sin su tope de 3 min
  [CA, PASO + " y un segundo intento; 47202192768 se quedó 15 min en pnpm/action-setup)\n        timeout-minutes: 3\n", PASO + " y un segundo intento; 47202192768 se quedó 15 min en pnpm/action-setup)\n"],
  // … un trabajo que instala con `pnpm install` suelto (sin el paso con tope)
  [CI, PASO, "      - name: preparar pnpm (sin tope"],
  [CG, PASO, "      - name: preparar pnpm (sin tope"],
  // … vuelve pnpm/action-setup
  [TI, "      - uses: actions/setup-node@v4\n", "      - uses: pnpm/action-setup@v4\n        with: { version: 10.28.0 }\n      - uses: actions/setup-node@v4\n"],
  // setup-node sin tope, o con uno de más
  [CI, "with: { node-version: 22, cache: pnpm }\n        timeout-minutes: 3\n", "with: { node-version: 22, cache: pnpm }\n"],
  [CA, "with: { node-version: 22, cache: pnpm }\n        timeout-minutes: 3\n", "with: { node-version: 22, cache: pnpm }\n        timeout-minutes: 30\n"],
  // download-artifact sin tope, o con uno de más
  [TI, "path: apps/mobile/www/ }\n        timeout-minutes: 3\n", "path: apps/mobile/www/ }\n"],
  [CI, 'with: { pattern: "alreves-*", path: "${{ runner.temp }}/listas" }\n        timeout-minutes: 3\n', 'with: { pattern: "alreves-*", path: "${{ runner.temp }}/listas" }\n        timeout-minutes: 30\n'],
  // upload-artifact sin tope, o con uno de más
  [CI, 'if-no-files-found: error }\n        timeout-minutes: 5\n', 'if-no-files-found: error }\n'],
  [CG, 'if-no-files-found: ignore }\n        timeout-minutes: 5\n', 'if-no-files-found: ignore }\n        timeout-minutes: 50\n'],
  [CA, '          retention-days: 14\n        timeout-minutes: 5\n', '          retention-days: 14\n'],
  // la tubería pierde su tope de 15 min
  [CI, '    permissions: { contents: read, actions: read }\n    timeout-minutes: 15\n', '    permissions: { contents: read, actions: read }\n'],
  // «imágenes» o la señal rápida vuelven al tope que las cortaba, o lo pierden
  [CI, 'timeout-minutes: 25   # 25 dic: normal', 'timeout-minutes: 15   # 25 dic: normal'],
  [CI, 'timeout-minutes: 25   # 25 dic: hasta', '# timeout-minutes: 25   # 25 dic: hasta'],
  // … o un paso de informe pierde su `if: always()`
  [CI, '      - name: Inestables de toda la corrida (más de 3 = roja)\n        if: always()\n', '      - name: Inestables de toda la corrida (más de 3 = roja)\n'],
  [CI, '        if: always()\n        with: { pattern: "anchos-*"', '        with: { pattern: "anchos-*"'],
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
