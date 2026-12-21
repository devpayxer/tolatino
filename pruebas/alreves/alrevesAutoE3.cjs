// Prueba al revés del mandato E de Auto, pieza E-3 (21 dic; 0515): «Tu actividad por servicio». Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa en la base y en el navegador (solo lo del negocio, el mínimo con 2 negocios) está en pruebas/e2e/panel-actividad.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const L = 'apps/web/lib/panel-actividad.ts', M = 'packages/db/migrations/0515_auto_e3_actividad.sql', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
const G = 'actividadPorServicio';
const casos = [
  [G, L, 'if (!puedeParte(acc.partes, "cat") || acc.negocio.category_id !== "NEG-AUTO") return null;', 'if (acc.negocio.category_id !== "NEG-AUTO") return null;'], // sin la parte
  [G, L, "where t.business_id = $1 and r.rubro = 'auto'", "where r.rubro = 'auto'"], // las solicitudes de todos
  [G, L, "where o.business_id = $1 and o.kind = 'appointment'", "where o.kind = 'appointment'"], // las citas de todos
  [G, L, "select /* x */ 1", "select 1", false],
  [G, L, 'ciudad: c && otros >= minN ? {', 'ciudad: c ? {'], // la mediana sin mínimo
  [G, L, 'const otros = c ? c.n - (x.r90 > 0 ? 1 : 0) : 0;', 'const otros = c ? c.n : 0;'], // contando al propio
  [G, L, 'from svc_resp_ciudad where city_id = $1', 'from svc_resp_ciudad r join users u on u.id is not null where city_id = $1'], // une personas
  [G, M, 'and not b.is_demo', ''], // negocios de ejemplo en la mediana
  [G, M, "having count(*) >= cfg_int('act_mediana_n')", 'having count(*) >= 1'], // la mediana de un negocio
  [G, M, "('act_mediana_n', 3, 50, 5,", "('act_mediana_n', 1, 50, 5,"], // el mínimo puede bajar a 1
  [G, PG, 'ruta.sec === "mod" && ruta.sub === "actividad" ? await', 'ruta.sec === "mod" ? await'], // se pide en toda Lo que vendes
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { if (debeCaer) console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); else bien++; continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer; if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
