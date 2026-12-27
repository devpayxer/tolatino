// Prueba al revés de imagenAvisaAntesDelTope (27 dic; guardianes/fragmentos/imagen-avisa-antes-del-tope.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base ni Docker).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'imagenAvisaAntesDelTope', N = 'apps/web/next.config.ts', L = 'apps/web/lib/pico-memoria.ts', D = 'infra/pruebas/Dockerfile';
const M1 = 'sin la caché de webpack en memoria', M2 = 'cada proceso que compila anota su pico', M3 = 'la medida del pico viaja en la imagen';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [N, 'c.cache = false; ', '', M1], [N, 'if (!dev) { c.cache = false;', 'if (dev) { c.cache = false;', M1], [N, 'webpackMemoryOptimizations: true', 'webpackMemoryOptimizations: false', M1], [N, ', webpackBuildWorker: true', '', M1], [N, ' medirPico(__dirname);', '', M1],
  [L, 'if (h.used_heap_size <= pico) return;', 'if (h.used_heap_size >= pico) return;', M2], [L, '`${process.pid}.json`', '`pico.json`', M2], [L, '  setInterval(anota, 500).unref();\n', '', M2],
  [D, 'COPY --from=build --chown=app:app /repo/apps/web/.next/pico-memoria ./apps/web/.next/pico-memoria\n', '', M3],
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
const total = casos.length, limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
