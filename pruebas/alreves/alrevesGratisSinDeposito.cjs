// Prueba al revés de gratisSinDeposito (24 dic; guardianes/fragmentos/gratis-sin-deposito.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje. Nadie dice «Gratis» con depósito.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/visita-sin-cargo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'gratisSinDeposito', TX = 'apps/web/lib/oficios-texto.ts', FI = 'apps/web/app/(app)/n/[id]/Oficios.tsx', VI = 'apps/web/app/(app)/n/[id]/visita/Visita.tsx',
  PR = 'apps/web/app/(app)/n/[id]/presupuestos/Presupuestos.tsx', SO = 'apps/web/app/(app)/pre/[num]/Solicitud.tsx', SQ = 'apps/web/lib/solicitudes.ts', PS = 'apps/web/app/panel/Solicitudes.tsx', AO = 'apps/web/app/panel/acciones-oficios.ts', DB = 'apps/web/lib/cita-cuenta-db.ts';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control)]
const casos = [
  [TX, 'if (v.gratis && !dep) {', 'if (v.gratis) {', 'no lleva depósito'],
  [TX, ', vuelve si no apruebas nada`', '`', 'dice cuánto es y que vuelve'],
  [TX, '  if (!s.cents) return visitaCero(', '  if (!s.cents) return true ? E2("Gratis", "Free") : visitaCero(', 'sale de visitaCero'],
  [VI, 'gratis ? cero.corto : dinero(total);', 'gratis ? E2("Gratis", "Free") : dinero(total);', 'por su cuenta'],
  [PR, 'visitaCero({}, es).corto}${c.millas', 'E2("Visita gratis", "Free visit")}${c.millas', 'por su cuenta'],
  [PR, 'visitaCero({}, es).corto, on, off', 'E2("Visita gratis", "Free visit"), on, off', 'por su cuenta'], // la pantalla nueva
  [PS, '(0 = SIN CARGO)', '(0 = GRATIS)', 'por su cuenta'],
  [SQ, '«Sin cargo de visita»', '«Visita gratis»', 'el negocio leería'],
  [FI, 'visitaCero({ gratis: s0.gratis, dep, siNo: siNoDe(s, total) }, es)', 'visitaCero({ gratis: s0.gratis, siNo: siNoDe(s, total) }, es)', 'la ficha no dice el depósito'],
  [FI, 'depositoVer(op, s, 0, auto ? null : casa)', 'op.pol.dep', 'la lista de servicios'],
  [VI, 'gratis: op.servicios.some((x) => x.id === svcId && x.gratis), dep,', 'gratis: s.gratis, dep,', 'la reserva no dice'],
  [SQ, 'd.diag.dep = op && v ? depositoDe(op.pol, v, 0,', 'd.diag.dep = op && v ? op.pol.dep : depositoDe(op!.pol, v!, 0,', 'no sale de la cuenta que lo cobra'],
  [SO, 'dep: d.diag.dep, siNo: d.diag.alt', 'siNo: d.diag.alt', 'la respuesta del presupuesto no dice'],
  [DB, 'case when x.deposito > 0 then x.dep else 0 end as dep', '0 as dep', 'la cita no dice el depósito'],
  [AO, '["visita", "pres", "diag"].includes(v.v.k) && (', '["visita", "pres", "diag", "fijo"].includes(v.v.k) && (', 'quedaría en $0'],
  [TX, 'export function visitaCero(', '// la frase\nexport function visitaCero(', null],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
