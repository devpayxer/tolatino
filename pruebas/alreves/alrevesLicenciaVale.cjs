// Prueba al revés de licenciaValeUnaSola (23 dic, S-58): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/licencia-vale.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'licenciaValeUnaSola', LIB = 'apps/web/lib', M = 'packages/db/migrations/1234_licencia_vale.sql';
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [G, `${LIB}/viajes.ts`, " and licencia_vale(id)", "", 'sin mirar si valen'],
  [G, `${LIB}/ninos.ts`, "licencia_vale(id)", "true", 'sin mirar si valen', true],
  [G, `${LIB}/admin-analitica.ts`, "not licencia_vale(l.id)", "l.next_review < now()::date", 'usa next_review para decidir', true],
  [G, M, "(l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))", "true", 'ya no pide verificada y con su fecha'],
  [G, M, "al.verified_at is not null and ", "", 'ya no pide verificada y con su fecha'],
  [G, M, " and l.status = 'valid' and licencia_vale(l.id)", " and l.status = 'valid'", 'no salen de licencia_vale', true],
  [G, `${LIB}/licencias.ts`, "await c.query(`select licencias_refrescar($1)`, [x.b]); ", "", 'no rehace las marcas de la tarjeta'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
