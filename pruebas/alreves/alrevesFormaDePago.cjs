// Prueba al revés del guardián formaDePagoDelNegocio (22 dic: el servidor valida la forma de pago del negocio).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([formaDePagoDelNegocio]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'formaDePagoDelNegocio', P = 'apps/web/lib/pedir.ts';
const casos = [
  [G, P, 'return b.pay_card && cuenta ? null', 'return cuenta ? null'],
  [G, P, 'return b.pay_cash_delivery && b.who !== "external" ? null', 'return b.who !== "external" ? null'],
  [G, P, 'return b.pay_cash_delivery && b.who !== "external" ? null', 'return b.pay_cash_delivery ? null'],
  [G, P, 'return b.pay_cash_pickup ? null', 'return true ? null'],
  [G, P, 'if (F1) { await c.query("rollback"); return no(', 'if (false) { await c.query("rollback"); return no('],
  [G, P, 'formaDePago(b, modo, conTarjeta, !!T?.cuenta)', 'formaDePago(b, "pickup", conTarjeta, !!T?.cuenta)'],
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
