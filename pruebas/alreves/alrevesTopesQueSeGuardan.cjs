// Prueba al revés de topesQueSeGuardan (guardianes/fragmentos/topes-que-se-guardan.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura. Solo textos (sin base).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'topesQueSeGuardan', M = archivoUltimaFn('topes_purgar');
const casos = [
  [M, "'baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total', ", '', 'borra «codigo_baja»'], // el fallo real
  [M, "'dmca_dia') then interval '25 hours'", "'dmca_dia') then interval '25 minutes'", 'borra «dmca_dia»'],
  [M, "when scope = 'ramp_subir' then interval '70 minutes'", "when scope = 'ramp_subir' then interval '50 minutes'", 'borra «ramp_subir»'],
  ['apps/web/lib/topes.ts', 'import "server-only";', 'import "server-only";\nexport const xAlReves = () => dentroDelTope("lista", "x", 5, 3600);', 'el tope «lista» cuenta 3600 s'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
