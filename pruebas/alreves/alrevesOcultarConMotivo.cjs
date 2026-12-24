// Prueba al revés de ocultarConMotivo (S-46, 23 dic). Se mete cada defecto y el guardián debe fallar; en los marcados «e2e», además la prueba
// s46-motivo-al-ocultar (con la base) tiene que caer con «✗». Después se restaura y todo pasa.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'ocultarConMotivo';
const casos = [
  ['apps/web/app/admin/acciones-negocios.ts', 'status_by = $4, hidden_cause = $5,', 'status_by = $4,', 'un negocio se oculta sin guardar la causa'],
  ['apps/web/lib/evt-revision.ts', ', hidden_cause = $4 where', ' where', 'un evento se oculta sin guardar la causa'],
  ['apps/web/app/admin/acciones-colas.ts', 'if (accion === "ocultar" && !k) return no(FALTA_CAUSA(E2));\n  const k0 = k;', 'const k0 = k;', 'la cola oculta sin causa'],
  ['apps/web/app/admin/acciones-eventos.ts', 'if (ocultar && !k) return no(FALTA_CAUSA(E2));', '', 'un evento se oculta sin causa'],
  ['apps/web/app/admin/Colas.tsx', 'elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2), nota: "persona", hacer: (m, x) => decidirNuevo', 'nota: "persona", hacer: (m, x) => decidirNuevo', 'la cola no lo pregunta'],
  ['apps/web/app/admin/Contenido.tsx', 'x.k === "vac" ? elegirCausa(E2) : undefined', 'false ? elegirCausa(E2) : undefined', 'Contenido no lo pregunta'],
  ['apps/web/lib/ayuda-estafa.ts', "hidden_cause = 'seguridad', ", '', 'una estafa confirmada queda sin causa'],
  ['apps/web/lib/causa-oculto.ts', 'items: [', 'ini: "otra", items: [', 'la causa viene marcada', 'e2e'],
  ['apps/web/lib/causa-oculto.ts', 'x === "seguridad" || x === "otra" ? x : null', 'x as CausaOculto', 'cualquier valor vale', 'e2e-sola'],
  ['apps/web/app/admin/acciones-negocios.ts', 'if (quitar && !k) return no(FALTA_CAUSA(E2));', '', 'una persona se quita sin causa', 'e2e'],
  ['apps/web/app/admin/acciones-negocios.ts', '  if (!k) return no(FALTA_CAUSA(E2));', '  if (false && !k) return no(FALTA_CAUSA(E2));', 'la condición de la causa no se cumple nunca'],
  ['apps/web/app/admin/acciones-negocios.ts', 'else null end, hidden_cause = $5, updated_at', 'else null end, updated_at', 'una persona se quita sin guardar la causa'],
  ['apps/web/app/admin/acciones-colas.ts', 'q.subject_id, true, m, false, k0)', 'q.subject_id, true, m)', 'un reporte oculta una propiedad sin pasar la causa'],
  ['apps/web/app/admin/acciones-colas.ts', 'N.vacanteOcultar(b, t, true, razon, "otra")', 'N.vacanteOcultar(b, t, true, razon)', 'un aviso de derechos oculta sin pasar la causa'],
  ['apps/web/app/admin/ColasReportes.tsx', 'elegir: elegirCausa(E2), ', '', 'la cola de reportes no lo pregunta'],
  ['apps/web/app/admin/acciones-negocios.ts', 'else null end, hidden_cause = $5, updated_at', 'else null end, hidden_cause = null, updated_at', 'la causa se guarda vacía'],
];
const guardian = () => { const r = spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return `${r.stdout || ''}${r.stderr || ''}`; };
const prueba = () => { const r = spawnSync('node', ['pruebas/e2e/s46-motivo-al-ocultar.cjs'], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { st: r.status, txt: `${r.stdout || ''}${r.stderr || ''}` }; };
let bien = 0;
for (const [f, a, b, que, e2e] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let g, p = null;
  try { g = guardian(); if (e2e) p = prueba(); } finally { fs.writeFileSync(ruta, orig); }
  const okG = e2e === 'e2e-sola' || g.includes(`[${G}]`), okP = !p || (p.st !== 0 && /✗ /.test(p.txt));
  console.log(`  ${okG && okP ? '✓' : '✗'} al revés (${que}): guardián ${e2e === 'e2e-sola' ? 'no aplica' : okG ? 'falla' : 'NO falló'}${p ? ` · prueba ${okP ? 'falla' : 'NO falló'}` : ''}`);
  if (okG && okP) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true }), p = prueba();
console.log(`\n${bien}/${casos.length} defectos cazados · con el código restaurado: guardián ${limpio ? 'limpio' : 'ROJO'}, prueba ${p.st === 0 ? 'pasa' : 'ROJA'}`);
process.exit(bien === casos.length && limpio && p.st === 0 ? 0 : 1);
