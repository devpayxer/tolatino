// Prueba al revés de reporteConResultado (23 dic, carril Confianza · COM-10): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/reporte-con-resultado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reporteConResultado', AD = 'apps/web/app/admin';
const CF = `${AD}/acciones-confianza.ts`, AC = `${AD}/acciones-colas.ts`, CT = `${AD}/acciones-contenido.ts`, RR = 'apps/web/lib/reporte-resultado.ts', M = 'packages/db/migrations/1224_resultado_del_reporte.sql';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [CF, '  await avisarMuchos(rep.filter((y) => accion === "sancionar" || !y.medida).map((y) => y.quien), accion === "sancionar" ? "rep_rev_ok" : "rep_rev_no", { es: {}, en: {} }).catch(() => undefined);\n  await avisarMuchos(rep.filter((y) => accion !== "sancionar" && y.medida).map((y) => y.quien), "rep_rev_fin", { es: {}, en: {} }).catch(() => undefined);\n', '', 'decidirRepUsr cierra reportes sin avisar'],
  [AC, '  await avisarMuchos(con, "rep_rev_ok", { es: {}, en: {} }).catch(() => undefined);\n  await avisarMuchos(fin, "rep_rev_fin", { es: {}, en: {} }).catch(() => undefined);\n  await avisarMuchos(sin.map((y) => y.quien).filter((y) => !fin.includes(y)), "rep_rev_no", { es: {}, en: {} }).catch(() => undefined);\n', '', 'decidirChat cierra reportes sin avisar'],
  [CT, " returning reporter_user_id::text as quien`,\n      [kind, id, s.id]", "`,\n      [kind, id, s.id]", 'cierra reportes sin avisar'],
  [CF, 'from y where not y.by_system', 'from y where true', 'nunca por un reporte del sistema'],
  [AC, 'huboMedidas(y, r.hechos, r.vecinos)', 'accion === "resuelto"', 'si de verdad las hubo'],
  [RR, 'h.en >= r.desde && ', '', 'sobre la otra parte'],
  [RR, 's.ref_kind is null and ', '', 'sobre la otra parte'],
  [AC, '  if (r.autor && r.de === "vecino") {', '  await avisarMuchos([], "rep_rev_ok", { es: {}, en: {} });\n  if (r.autor && r.de === "vecino") {', 'se avisa al cerrar el caso'],
  [CF, 'accion === "sancionar" || !y.medida', 'true', 'cuando sí hubo una medida'],
  [AC, 'accion === "resuelto" || huboAlgo(y, r.hechos, r.vecinos)', 'accion === "resuelto"', 'cuando sí hubo una medida'],
  [M, 'Lo revisamos y tomamos medidas.', 'Lo revisamos y suspendimos a {nombre}.', 'dice de más'],
  [CF, '"rep_rev_no", { es: {}, en: {} })', '"rep_rev_no", { es: { motivo: m }, en: { motivo: m } })', 'sin variables ni enlace'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg} · ${a.trim().slice(0, 50)}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
