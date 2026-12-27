// Prueba al revés de condicionesInsc (23 dic, Niños y Deporte; guardianes/fragmentos/condiciones-insc.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/insc-condiciones.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'condicionesInsc', L = 'apps/web/lib/', DC = L + 'deporte-comun.ts', NC = L + 'ninos-comun.ts', IN = L + 'inscripciones.ts', A = 'apps/web/app/', PG = A + '(app)/n/[id]/inscribirme/Inscribirme.tsx';
// [archivo, texto (una vez) o expresión, defecto, mensaje que tiene que salir]
const casos = [
  [DC, '(v[k] as number) >= hoy[k]', 'true', 'la cuota subió'],
  [DC, '(v[k] as number) >= hoy[k]', '(v[k] as number) === hoy[k]', 'la cuota bajó'],
  [DC, '["contrato", "salir", "inscripcion"] as const', '["contrato", "salir"] as const', 'falta la cuota'],
  [NC, '=> kind === "after";', '=> kind !== null;', 'no hace falta en «guard»'],
  [NC, '=> kind === "after";', '=> false && kind === "after";', 'sí pide la escuela'],
  [IN, 'condicionesVistas(f.cond, x) : null;', 'null : null;', 'no compara las condiciones'],
  [IN, '{ signup_cents: x.inscripcion }', '{}', 'no se copia en la solicitud'],
  [IN, 'pideEscuela(x.kn) ? f.nino : { ...(f.nino as object), escuela: null }', 'f.nino', 'guarda la escuela del niño donde no hace falta'],
  [PG, 'inscripcion: b.inscripcion }', 'inscripcion: 99999 }', 'no manda las condiciones que enseñó'],
  [PG, 'cuotaEntradaTexto(b.inscripcion, es)', '""', '«Revisa y envía» no dice'],
  [PG, '{b.escuela && <label', '{b.rubro === "ninos" && <label', 'pide la escuela en todo programa'],
  [A + '(app)/insc/[num]/InscEstado.tsx', 'cuotaEntradaTexto(x.inscripcion, es)', '""', 'la persona no ve la cuota'],
  [A + 'panel/Inscripciones.tsx', 'cuotaEntradaTexto(x.inscripcion, es)', '""', 'el negocio no ve la cuota'],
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
