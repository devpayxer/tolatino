// Prueba al revés de fiestasPolitica (23 dic; guardianes/fragmentos/fiestas-politica.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje;
// se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fi1a-politica.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fiestasPolitica', V = 'apps/web/lib/fiestas-reservas.ts', P = 'apps/web/lib/fiestas-politica.ts', H = 'apps/web/lib/fiestas.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [H, 'events_per_day as per, book_ahead_days as ahead from', 'events_per_day as per, book_ahead_days as ahead, cancel_full_days as cancel from', 'lee cancel_full_days'],
  [H, 'export const libreElDia', 'export const regla = "update fiesta_cancel_rules set max_days = 90";\nexport const libreElDia', 'escribe las reglas'],
  [V, 'if (dep > 0 && plazo.dias > (', 'if (false && plazo.dias > (', 'sin comparar antes'],
  [V, 'cancel: plazo.dias, arrH', 'cancel: plazo.diasElegida, arrH', 'no guarda con la solicitud'],
  [V, 'if (pierde && vioGratis) return no(', 'if (false) return no(', 'cuando la pantalla decía'],
  [V, 'if (razon === "empezo") return no(', 'if (false) return no(', 'no decide con razonCancelar'],
  [V, 'minConfirmada: o.conf_min,', 'minConfirmada: 0,', 'el reloj de la base'],
  [P, 'r === "tarde"', 'r !== "solicitud"', 'solo cancelando tarde'],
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
