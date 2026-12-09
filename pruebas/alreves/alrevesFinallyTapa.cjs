// Prueba al revés de consultaEnFinallyNoTapaElError (rep12i1, confirmación completa 48274217972): un «set local» en un finally tapa el error de verdad
// de la transacción con «current transaction is aborted». Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const EP = 'pruebas/lib/envios-prueba.cjs', PP = 'pruebas/lib/papeles-prueba.cjs', BR = 'pruebas/e2e/barr9t9b.cjs';
const ATR = "const r = await C.query(q, p); await C.query('set local session_replication_role = origin'); return r; }));";
const ATR_MAL = "try { return await C.query(q, p); } finally { await C.query('set local session_replication_role = origin'); } }));";
const casos = [
  ['consultaEnFinallyNoTapaElError', EP, ATR, ATR_MAL, 'atrasar (envíos) vuelve a reponer en un finally'],
  ['consultaEnFinallyNoTapaElError', PP, ATR, ATR_MAL, 'atrasar (papeles) vuelve a reponer en un finally'],
  ['consultaEnFinallyNoTapaElError', BR, "const r = await f(); await c.query('set local session_replication_role = origin'); return r; };",
    "try { return await f(); } finally { await c.query(\"set local session_replication_role = origin\"); } };", 'replica de barr9t9b repone en un finally (otras comillas)'],
  ['consultaEnFinallyNoTapaElError', 'apps/web/lib/db.ts', '    c.release();\n  }\n}', '    await c.query(`SET LOCAL statement_timeout = 0`);\n    c.release();\n  }\n}', 'la app hace un SET LOCAL en el finally de tx()'],
  ['consultaEnFinallyNoTapaElError', EP, "rollback to savepoint ${n}`).catch((e2) => { e.message += ", "rollback to savepoint ${n}`).catch((e2) => { e.message = ", 'conSp: el fallo al deshacer reemplaza el error de verdad'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
// Control: el guardián limpio sobre el árbol tal cual.
const [sucio] = correr('consultaEnFinallyNoTapaElError'); total++;
console.log(`  ${sucio ? '✗' : '✓'} control: sin defecto, el guardián pasa`); if (!sucio) bien++;
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
