// Prueba al revés del guardián repartidorDelEquipo (23 dic, S-44: un repartidor ve lo de un equipo mientras está activo en él).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([repartidorDelEquipo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'repartidorDelEquipo';
const RP = 'apps/web/lib/repartidor.ts', RU = 'apps/web/lib/ruta.ts', NA = 'apps/web/lib/nadie-abre.ts', CH = 'apps/web/lib/chofer.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  [RP, "where d.user_id = $1 and d.status = 'active' and ${ESTADO_SQL} and ($2::text is null", 'where d.user_id = $1 and ${ESTADO_SQL} and ($2::text is null', 'misEntregas: un repartidor'],
  [RP, 'select count(*)::int as n from operations o join delivery_drivers d', 'select o.details as n from operations o join delivery_drivers d', 'salirEquipo: un repartidor'],
  [RU, "d.user_id = $2 and d.status = 'active'", 'd.user_id = $2', 'empezar: un repartidor'],
  [NA, "d.user_id = $1 and d.status = 'active'", 'd.user_id = $1', 'suyo: un repartidor'],
  [CH, "where d.user_id = $1 and d.status = 'active' and r.status in", 'where d.user_id = $1 and r.status in', 'misSalidas: un repartidor'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
