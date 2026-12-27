// Al revés del guardián cancelarInscLoQueVio (23 dic, S-62): cada caso rompe una parte; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..'), G = 'cancelarInscLoQueVio';
const I = 'apps/web/lib/inscripciones.ts', C = 'apps/web/lib/inscripciones-comun.ts', E = 'apps/web/app/(app)/insc/[num]/InscEstado.tsx', A = 'apps/web/app/(app)/insc/[num]/acciones.ts';
const casos = [
  [I, 'const k = cargoVisto(v.cents, hoy.cents);', 'const k = cargoVisto(hoy.cents, hoy.cents);', 'sin comparar antes'], // se compara consigo misma
  [I, 'if (hoy.baja && v.baja !== true) {', 'if (false) {', 'pedir la baja se dice antes'],
  [I, 'const pierde = hoy.cents > 0;', 'const pierde = tarde && o.mat > 0;', 'sale de la misma cuenta'],
  [C, 'if (o.k === "mes" || o.k === "semana") return { cents: 0, baja: true };', '', 'la cuenta de lo que se pierde'],
  [A, 'que, visto);', 'que);', 'la acción no pasa'],
  [E, 'que === "cancelar" ? costoCx : undefined', 'undefined', 'la hoja enseña y manda'],
  [I, 'if (!(await soltarOtroMonto(c, {', 'if (false && !(await soltarOtroMonto(c, {', 'de otro monto'],
  [E, 'refrescar(router); return; }', 'setConfirmar(false); return; }', 'la hoja sigue abierta'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)).join('\n'); }
};
for (const [f, a, b, dice] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (a !== null && !orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const caza = r.includes(dice);
  console.log(`  ${caza ? '✓' : '✗'} ${G} al revés (${dice})${r ? ' → ' + r.trim().split('\n')[0].slice(0, 190) : ''}`);
  if (caza) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
