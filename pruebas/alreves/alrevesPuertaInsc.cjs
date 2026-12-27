// Prueba al revés de puertaInsc (23 dic, Niños y Deporte; guardianes/fragmentos/puerta-insc.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/ninos-puerta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaInsc', L = 'apps/web/lib/', RC = L + 'puerta-insc-comun.ts', IN = L + 'inscripciones.ts', NC = L + 'ninos-comun.ts', FI = 'apps/web/app/(app)/n/[id]/Insc.tsx';
// [archivo, texto (una vez) o expresión, defecto, mensaje que tiene que salir]
const casos = [
  [RC, '&& !d.bandas &&', '&& false &&', 'debía ser «edades»'],
  [RC, 'd.hasta < d.hoy', 'd.hasta <= d.hoy', 'liga · curso debía ser «abierto»'],
  [RC, 'k === "curso" && d.hasta', 'd.hasta', 'liga · hora debía ser «abierto»'],
  [NC, 'if (kind === "ninera") return', 'if (kind === "nadie") return', 'ninera con licencia «valid» no debía recibir'],
  [NC, 'if (!esCuidado(kind) || lic === "valid") return null;', 'if (!esCuidado(kind) || lic !== "none") return null;', 'guard con licencia «expired» no debía recibir'],
  [IN, /cerrado = await negocioNoRecibeNinos\(c, negocio\)/, 'cerrado = null', 'responderInsc no pregunta si el lugar'],
  [IN, /cerrado = await negocioNoRecibeNinos\(c, o\.biz\)/, 'cerrado = null', 'inscCliente no pregunta si el lugar'],
  [NC, 'n.grado ? EDAD_GRADO(n.grado) :', 'n.grado ? [0, 17] :', 'grado 8 en 2–2'],
  [IN, /const cierre = ([^;]*await puertaInsc\(negocio, s, c\)[^;]*); if \(cierre\)/, 'const cierre = null; if (cierre)', 'inscribirme no pregunta'],
  [IN, 'await edadNoCabe(c, ', 'await edadLibre(c, ', 'no compara la edad o el grado'],
  [L + 'ninos.ts', ' && !cierreInsc(', ' || !cierreInsc(', 'decide «recibe» por su cuenta'],
  [L + 'inscripciones-publico.ts', 'cerrado: puerta ? cierreInsc(', 'cerrado: false ? cierreInsc(', 'la ficha no recibe'],
  [FI, 'enApp = ip.booking && !s.cerrado', 'enApp = ip.booking', 'la ficha ofrece inscribirse'],
  [FI, 's.grupos.length > 0 && !s.cerrado && !ip.porque &&', 's.grupos.length > 0 && !s.cerrado &&', 'enseña cupos en un servicio cerrado'],
  ['apps/web/app/(app)/n/[id]/inscribirme/page.tsx', 'if (b.cerrado) redirect(', 'if (false) redirect(', 'se abre para un servicio cerrado'],
  ...['anotarmeEspera', 'ofrecerCupo'].map((f) => [IN, { fn: f }, 'puertaLibre(', `${f} no pregunta puertaInsc`]),
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  let malo;
  if (a.fn) { const i = orig.indexOf(`export async function ${a.fn}(`), j = orig.indexOf('puertaInsc(', i), k = orig.indexOf('\nexport ', i + 10); malo = i >= 0 && j > i && (k < 0 || j < k) ? orig.slice(0, j) + b + orig.slice(j + 'puertaInsc('.length) : orig; }
  else malo = a instanceof RegExp ? orig.replace(a, () => b) : orig.split(a).length === 2 ? orig.replace(a, () => b) : orig;
  if (malo === orig) { console.log(`  ✗ no encuentro el lugar a cambiar en ${f}: ${String(a.fn ?? a).slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, malo);
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
