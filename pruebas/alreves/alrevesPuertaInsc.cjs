// Prueba al revés de puertaInsc (23 dic, Niños y Deporte; guardianes/fragmentos/puerta-insc.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/ninos-puerta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaInsc', L = 'apps/web/lib/', RC = L + 'puerta-insc-comun.ts', IN = L + 'inscripciones.ts', NC = L + 'ninos-comun.ts', FI = 'apps/web/app/(app)/n/[id]/Insc.tsx';
// [archivo, texto (una vez) o expresión, defecto, mensaje que tiene que salir]
const casos = [
  [RC, 'd.kn === "ninera"', 'd.kn === "nadie"', 'ninera · hora debía ser «contacto»'],
  [RC, '&& !d.licencia)', '&& false)', 'guard · semana debía ser «licencia»'],
  [RC, '&& !d.bandas &&', '&& false &&', 'debía ser «edades»'],
  [RC, 'd.hasta < d.hoy', 'd.hasta <= d.hoy', 'liga · curso debía ser «abierto»'],
  [RC, 'k === "curso" && d.hasta', 'd.hasta', 'liga · hora debía ser «abierto»'],
  [NC, 'n.grado ? EDAD_GRADO(n.grado) :', 'n.grado ? [0, 17] :', 'grado 8 en 2–2'],
  [IN, /const cierre = ([^;]*await puertaInsc\(negocio, s, c\)[^;]*); if \(cierre\)/, 'const cierre = null; if (cierre)', 'inscribirme no pregunta'],
  [IN, 'await edadNoCabe(c, ', 'await edadLibre(c, ', 'no compara la edad o el grado'],
  [L + 'ninos.ts', 'recibe: !cierreInsc(', 'recibe: !!kind || !cierreInsc(', 'decide «recibe» por su cuenta'],
  [L + 'inscripciones-publico.ts', 'cerrado: puerta ? cierreInsc(', 'cerrado: false ? cierreInsc(', 'la ficha no recibe'],
  [FI, 'enApp = ip.booking && !s.cerrado', 'enApp = ip.booking', 'la ficha ofrece inscribirse'],
  ['apps/web/app/(app)/n/[id]/inscribirme/page.tsx', 'if (b.cerrado) redirect(', 'if (false) redirect(', 'se abre para un servicio cerrado'],
  [L + 'puerta-insc.ts', "l.status = 'valid'", "l.status <> 'x'", 'no exige la licencia vigente'],
  [L + 'puerta-insc.ts', " and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now()))", '', 'no exige la licencia vigente'],
  [L + 'ninos.ts', "and expires_on < fecha_en_ciudad(city_id, now()) then 'expired'", "and false then 'expired'", 'enseña vigente una licencia con su fecha pasada'],
  ...['anotarmeEspera', 'ofrecerCupo', 'responderInsc', 'inscCliente'].map((f) => [IN, { fn: f }, 'puertaLibre(', `${f} no pregunta`]),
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
