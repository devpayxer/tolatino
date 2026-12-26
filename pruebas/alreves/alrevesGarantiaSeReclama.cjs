// Prueba al revés de HGR-4 (24 dic): garantiaSeReclama. Se inyecta el defecto, el guardián debe fallar; se restaura. Solo textos (sin base).
// Lo que pasa de verdad en la base y en el servidor: pruebas/e2e/garantia-se-reclama.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'garantiaSeReclama', F = 'apps/web/lib/garantia-reclamo.ts', A = 'apps/web/lib/ayuda-cita.ts';
const casos = [
  [F, 'at time zone ci.timezone)::date + make_interval', 'at time zone \'UTC\')::date + make_interval'], // otra zona
  [F, '`${HASTA(meses)} >= (now()', '`${HASTA(meses)} > (now()'], // pierde el último día
  ['apps/web/lib/mi-casa.ts', '${VIVA("w.months")}', 'true'], // Mi casa por su cuenta
  [A, 'if (gar.abre) o.ok = true;', 'if (gar) o.ok = true;'], // cualquier cita vieja
  [A, 'if (gar.no) return { ok: false, msg: gar.no };', ''], // la regla no manda
  [F, 'if (x.reason !== mot) return', 'if (!x.reason) return'], // cualquier motivo
  [F, 'x.wants !== "devolver" && x.cents == null', 'x.cents == null'], // pide dinero
  [F, "h.status = 'resolved'\n", "h.status <> 'x'\n"], // segunda con una abierta
  [F, "r.idem_key like 'ay%-v'", "r.idem_key like 'zz'"], // repite la llave del dinero
  [F, 'h.user_id = $2 and ${REABRE}', '$2::uuid is not null and ${REABRE}'], // la de otro
];
let bien = 0;
for (const [f, a, b] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let out = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { out = String(e.stderr) + String(e.stdout); } finally { fs.writeFileSync(ruta, orig); }
  const ok = out.includes(G);
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
