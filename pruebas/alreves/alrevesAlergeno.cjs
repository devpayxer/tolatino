// Prueba al revés del guardián alergenoDeclarado (23 dic, C-6: un «no lleva» solo lo dice el negocio).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([alergenoDeclarado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alergenoDeclarado';
const D = 'apps/web/lib/dieta.ts', L = 'apps/web/app/(app)/n/[id]/Lleva.tsx', A = 'apps/web/app/panel/acciones-menu.ts', K = 'apps/web/lib/compa/contexto-negocio.ts', M = 'packages/db/migrations/0850_alergenos_en_tres_estados.sql';
const ALTA = 'apps/web/lib/onb/alta-catalogo.ts', U = 'apps/web/lib/unidades-menu.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) Lo no dicho no pasa por bueno.
  [D, 'return !!f && d[f.clave] === f.v;', 'return !!f && (d[f.clave] ?? "no") === f.v;', 'el filtro (cumple)'],
  [D, 'else if (plato[k] === "no" && elegidas.some((o) => o[k] === undefined)) duda.push(k);', '', 'pone en duda el «no lleva»'],
  [D, 'sinDecir: NUEVE.filter((k) => d[k] === undefined)', 'sinDecir: NUEVE.filter(() => false)', 'lo no dicho se cuenta'],
  [D, '["lac", "leche", "si"]', '["lac", "leche", "no"]', 'de las marcas viejas solo sale un «no»'],
  // (b) La base.
  [M, "('hue', 'huevo', 'si')", "('hue', 'huevo', 'no')", 'de las marcas viejas solo sale un «no»'],
  [M, 'items_dietary_ok check (dietary_ok(dietary))', 'items_dietary_ok check (true)', 'falta el check'],
  // (c) Nadie más lo dice.
  [U, 'export type DeMas', 'export const _x = { mani: "no" };\nexport type DeMas', 'nadie más que el dueño'],
  // (d) Lo que llega se comprueba.
  [A, 'if (choca) return no(choca.es, choca.en);', '', 'no guarda lo que se contradice'],
  [ALTA, 'export ', 'const _d = "dietary";\nexport ', 'nunca declara por el negocio'],
  // (e) Se enseña y se explica.
  [L, 'data-bloque="sin-decir"', 'data-bloque="x"', 'la ficha dice lo que el negocio no ha dicho'],
  [L, '{o.duda.length > 0 && <div>', '{false && <div>', 'la ficha avisa cuando una opción'],
  [K, ', ...(items.some((x) => x.menu) ? { alergias: ALERGIAS[lang] } : {})', '', 'El Compa recibe qué significa'],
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
