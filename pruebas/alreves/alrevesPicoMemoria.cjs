// Prueba al revés de imagenAvisaAntesDelTope (27 dic; guardianes/fragmentos/imagen-avisa-antes-del-tope.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Además, el juicio de scripts/ci/pico-memoria.mjs con medidas de verdad (holgada, justa, al borde, sin medir). Solo textos (sin base ni Docker).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), os = require('os'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'imagenAvisaAntesDelTope', N = 'apps/web/next.config.ts', L = 'apps/web/lib/pico-memoria.ts', D = 'infra/pruebas/Dockerfile', Y = '.github/workflows/ci.yml', P = 'scripts/ci/pico-memoria.mjs';
const M1 = 'sin la caché de webpack en memoria', M2 = 'cada proceso que compila anota su pico', M3 = 'la medida del pico viaja en la imagen', M4 = 'el CI mira el pico de la imagen', M5 = 'avisa desde el 80 %', M6 = 'el mismo que el escrito en la receta', M7 = 'sale con error';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [N, 'c.cache = false; ', '', M1], [N, 'if (!dev) { c.cache = false;', 'if (dev) { c.cache = false;', M1], [N, 'webpackMemoryOptimizations: true', 'webpackMemoryOptimizations: false', M1], [N, ', webpackBuildWorker: true', '', M1], [N, ' medirPico(__dirname);', '', M1],
  [L, 'if (h.used_heap_size <= pico) return;', 'if (h.used_heap_size >= pico) return;', M2], [L, '`${process.pid}.json`', '`pico.json`', M2], [L, '  setInterval(anota, 500).unref();\n', '', M2],
  [D, 'COPY --from=build --chown=app:app /repo/apps/web/.next/pico-memoria ./apps/web/.next/pico-memoria\n', '', M3], [D, 'max-old-space-size=3072 ', 'max-old-space-size=2560 ', M6],
  [Y, '          node scripts/ci/pico-memoria.mjs "$RUNNER_TEMP/pico-memoria"\n', '', M4], [Y, 'node scripts/ci/pico-memoria.mjs "$RUNNER_TEMP/pico-memoria"', 'node scripts/ci/pico-memoria.mjs "$RUNNER_TEMP/pico-memoria" || true', M4],
  [Y, '      - name: El pico de memoria del build queda lejos de su tope\n', '      - name: El pico de memoria del build queda lejos de su tope\n        continue-on-error: true\n', M4],
  [P, 'ROJO = 0.9', 'ROJO = 0.99', M5], [P, 'AVISO = 0.8', 'AVISO = 0.89', M5], [P, 'TOPE_MB = 3072', 'TOPE_MB = 4096', M6], [P, 'ok: parte < ROJO,', 'ok: true,', M7], [P, 'if (pico < 500) return { ok: false,', 'if (pico < 500) return { ok: true,', M7], [P, ' process.exit(1); }', ' }', M7],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto no está una vez en ${f}: ${a.slice(0, 80)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
// El programa que corre el CI, con carpetas de verdad: [medidas, sale con error, qué dice].
const JUICIOS = [[[2324, 1682], 0, /^PICO DE MEMORIA .*2324 MB de 3072 \(76 %\)/m], [[1500, 2500], 0, /^::warning::PICO DE MEMORIA/m], [[2765], 1, /^::error::PICO DE MEMORIA/m], [[3060], 1, /^::error::/m], [[58], 1, /no hay una medida creíble/], [[], 1, /no hay una medida creíble/]];
for (const [mb, sale, dice] of JUICIOS) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pico-')); mb.forEach((picoMB, i) => fs.writeFileSync(path.join(dir, `${i}.json`), JSON.stringify({ picoMB, topeMB: 3120 })));
  const r = spawnSync('node', [P, dir], { cwd: R, encoding: 'utf8' }), v = r.status === sale && dice.test(r.stdout); fs.rmSync(dir, { recursive: true, force: true }); if (v) bien++;
  console.log(`  ${v ? '✓' : '✗'} con ${mb.join(' y ') || 'ninguna medida'}: ${r.stdout.trim().slice(0, 150)}`);
}
const total = casos.length + JUICIOS.length, limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
