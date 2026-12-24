// Prueba al revés del guardián precioVistoAlReservar (24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'precioVistoAlReservar', L = 'apps/web/lib/', TS = L + 'total-servicio.ts', FI = 'apps/web/app/(app)/n/[id]/';
let bien = 0, total = 0;
const casos = [
  [TS, 'if (ahora.total > x.total)', 'if (ahora.total > x.total + 1000)', 'un precio que subió'],
  [TS, 'if (ahora.total > x.total)', 'if (ahora.total !== x.total)', 'frena también la baja'],
  [TS, 'dep > x.dep)', 'dep > x.total)', 'un depósito que subió'],
  [TS, 'ahora.cxh > x.cxh)', 'false)', 'cancelación gratis más corta'],
  ...[['citas', 'cita/Booking', 'visto: cambiar ? null : { total: P.cents, dep, cxh: cp.pol.cxh }, '], ['citas-salud', 'consulta/Consulta', /visto: \{ total: segRef && aceptan.*?sinP \?\? 0 \}, /], ['citas-pro', 'tramite/Tramite', 'visto: { total: s0.cents, gov: s0.gov, gx: s0.gx, una, ...(O?.ol.length ? { opc: vistoDe(O) } : {}) }, ']].flatMap(([m, p, v]) => [
    [`${L}${m}.ts`, 'if (subio) {', 'if (false) {', 'no compara lo que vio'],
    [`${FI}${p}.tsx`, v, '', 'no manda el precio']]),
  [L + 'citas-salud.ts', 'const dice = sinSeguroDe(it)', 'const dice = sinSeg', 'el precio que dice el consultorio'],
  [L + 'citas-salud.ts', 'dice === null && visto > 0', 'false', 'calla cuando dejó de decirlo'],
  [L + 'citas.ts', 'cita-${f.clave}-${pm', 'cita-${f.clave}-${dep}-${pm', 'no es la del intento con su tarjeta'],
  [L + 'pagos/pasarela.ts', 'if (!a || a.monto === centavos ||', 'if (!a ||', 'nadie compara el monto'],
  [L + 'citas.ts', (o) => { const l = '    if (subio) { await c.query("rollback"); return no(subio.es, subio.en, { precio: true }); }\n', z = '    const op = (await c.query'; return o.replace(l, '').replace('const dep = Math.min(quien.dep, calc.cents), subio = subioLoVisto(f.visto, { total: calc.cents, dep, cxh: P.x.pol.cxh });', 'const dep = Math.min(quien.dep, calc.cents);').replace(z, () => '    const subio = subioLoVisto(f.visto, { total: calc.cents, dep, cxh: P.x.pol.cxh });\n' + l + z); }, null, 'después de retener'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  const malo = typeof a === 'function' ? a(orig) : orig.replace(a, () => b);
  if (malo === orig) { console.log(`  ✗ no encontré en ${f}: ${String(a).slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, malo);
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${String(a).trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
