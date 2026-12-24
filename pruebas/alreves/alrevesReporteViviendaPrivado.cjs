// Prueba al revés del guardián reporteViviendaPrivado (23 dic, Br-2: el reporte de discriminación nunca llega al negocio).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([reporteViviendaPrivado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reporteViviendaPrivado', V = 'apps/web/lib/vivienda-reporte.ts', D = 'apps/web/app/(app)/soporte/discriminacion', I = 'apps/web/app/(app)/n/[id]/Inmueble.tsx';
const PARTES = require('../lib/ultima-fn.cjs').archivoUltimaFn('caso_partes');
const casos = [
  [V, 'abrirCaso({ userId, negocio: null }', 'abrirCaso({ userId, negocio: l.negocio }'],
  [V, '  await abrirCasoFrenada(c, v.negocio, v.ciudad);', '  await abrirCasoFrenada(c, v.negocio, v.ciudad); await avisarNegocio(v.negocio);'],
  [V, '`select s.number as num,', '`select s.number as num, s.summary,'],
  [`${D}/acciones.ts`, 'if (!u) return SIN;', ''],
  [`${D}/acciones.ts`, 'if (!(await mismoOrigen())) return SIN;', ''],
  [`${D}/Discriminacion.tsx`, 'HUD_TEL = "1-800-669-9777"', 'HUD_TEL = ""'],
  [I, '/soporte/discriminacion?negocio=', '/soporte?negocio='],
  ['apps/web/lib/inmuebles-comun.ts', '\nexport ', '\nconst malo = "select 1 from housing_reports";\nexport '],
  ['apps/web/app/panel/acciones.ts', '\nexport async function ', '\nconst malo = () => import("@/lib/vivienda-reporte");\nexport async function '],
  ['packages/db/migrations/1046_vivienda_justa_revision.sql', "h.business_id = p_business and c.user_id = p_user and c.status not in ('resolved', 'merged')", 'h.business_id = p_business and c.user_id = p_user and false'],
  ['packages/db/migrations/1046_vivienda_justa_revision.sql', 'not exists (select 1 from housing_reports h join support_cases k', 'not exists (select 1 from support_cases h join support_cases k'],
  [PARTES, ' || vivienda_reportado(entero_o_nulo(q.subject_id))', ''],
  [PARTES, "when 'retencion_legal' then", "when 'retencion_legalx' then"],
  ['apps/web/lib/soporte-equipo.ts', ' and ${SIN_REPORTE_SUYO("$2")}', ''],
  ['apps/web/lib/soporte-equipo.ts', '`not vivienda_oculta_a(c.id, ${p}::uuid)`', '`(true or ${p}::uuid is null)`'],
  ['apps/web/lib/admin-colas.ts', "not (q.queue = 'ticket' and vivienda_oculta_a(", "not (false and vivienda_oculta_a("],
  ['apps/web/lib/admin-colas.ts', 'q.business_id, suyoN || ', 'q.business_id, false && '],
  ['apps/web/app/api/ayuda/foto/[id]/route.ts', 'vivienda_oculta_a(', 'es_nulo('],
  ['apps/web/lib/datos/purgar.ts', 'if (espera) { await', 'if (false) { await'],
  ['apps/web/lib/datos/purgar.ts', 'if (espera) { await c.query("rollback to savepoint traspasos"); return', 'if (espera) { return'],
  ['apps/web/lib/visitas-inm.ts', ' and not vivienda_retenida(business_id, user_id)', ''],
];
let bien = 0, total = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
