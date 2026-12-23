// Prueba al revés del guardián buscarCasaPorGrupo (23 dic, Br-1: un grupo por búsqueda, solo lo que está a la venta y lo de mayores ya revisado).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([buscarCasaPorGrupo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'buscarCasaPorGrupo', P = 'apps/web/lib/inventario-buscar.ts', GR = 'apps/web/lib/inventario-grupos.ts';
const casos = [
  [G, GR, '"parqueo"]', '"parqueo", "local"]'],
  [G, GR, 'kinds: ["terreno", "lote_movil"]', 'kinds: ["terreno"]'],
  [G, GR, 'kinds: ["local", "oficina", "bodega", "almacen"]', 'kinds: ["local", "oficina", "bodega", "almacen", "cocina"]'],
  [G, P, ' and p.kind = any($7::text[])', ' and $7::text[] is not null'],
  [G, P, 'i.sell and ${CONTROL_OK("i")}\n        and p.kind', '${CONTROL_OK("i")}\n        and p.kind'],
  [G, P, " and (not p.senior_62 or p.senior_status = 'ok')", ''],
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
