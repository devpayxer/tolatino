// Prueba al revés del guardián topesDeViviendaPorEstado (23 dic, Br-1: la cuota y los topes de una vivienda salen de su tabla; la herramienta no pisa lo de cada propiedad; «Gratis» solo si se marcó).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([topesDeViviendaPorEstado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'topesDeViviendaPorEstado', I = 'apps/web/lib/inmuebles.ts', P = 'apps/web/lib/inmuebles-publico.ts', F = 'apps/web/app/(app)/n/[id]/Inmueble.tsx', T = 'apps/web/app/panel/Inmuebles.tsx';
const casos = [
  [G, I, 'const cuotaDe = (', 'export const EST_TASA = 0.0675;\nconst cuotaDe = ('],
  [G, T, 'const mesesL = (', 'const topeFijo = (r: number) => 2 * r;\nconst mesesL = ('],
  [G, P, 'cambian según el estado y el préstamo', 'cambian en Pennsylvania según el préstamo'],
  [G, I, 'cuotaCasa(x.price, x.pct, r, x.hoa)', 'cuotaCasa(x.price, x.pct, r, null)'],
  [G, P, 'cuotaCasa(p.price, p.downPct, r, p.hoa)', 'cuotaCasa(p.price, p.downPct, r, null)'],
  [G, I, 'await rehacerCuotas(db(), x.id); await', 'await'],
  [G, I, 'dep + aparte > t.cents', 'dep > t.cents'],
  [G, I, 'if (!s.puede) return', 'if (false) return'],
  [G, I, 's.tope != null && appFee > s.tope', 'false'],
  [G, I, 'f.cents > rent)', 'f.cents < 0)'],
  [G, I, 'appFee, fees); if (paso) return paso;', 'appFee, fees);'],
  [G, I, 'v < x.rent ? revisarMudanza(', 'false ? revisarMudanza('],
  [G, I, 'v > x.dep ? revisarMudanza(', 'false ? revisarMudanza('],
  [G, I, 'await set(`pets = $2`, [p.pets === true]);', 'await set(`pets = $2`, [p.pets === true]); await c.query(`update property_listings set pets = $2 where business_id = $1`, [negocio, p.pets === true]);'],
  [G, F, 's.gratis ? E2("Gratis", "Free")', '!s.cents ? E2("Gratis", "Free")'],
  [G, P, 'i.is_free as gratis', '(i.price_cents = 0) as gratis'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
