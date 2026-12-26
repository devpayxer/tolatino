// Prueba al revés del guardián tiendaSeVeComoEs (23 dic, TIE-0: «Agotado» cierra el apartado; lo que se compra en la tienda se ve y no se aparta).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([tiendaSeVeComoEs]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tiendaSeVeComoEs';
const AP = 'apps/web/lib/apartados.ts', AE = 'apps/web/lib/apartados-encargo.ts', V = 'apps/web/lib/tienda-vitrina.ts', T = 'apps/web/app/(app)/n/[id]/Tienda.tsx', P = 'apps/web/app/(app)/n/[id]/page.tsx', RE = 'apps/web/lib/retail.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) «Agotado».
  [AP, '...(ago ? { quedan: 0,', '...(ago ? { quedan: 99,', 'sale en 0'],
  [AP, 'if (ago) return { ok: false, msg: agotado(ago.n) };', '', 'apartar: lo marcado «Agotado» se rechaza'],
  [AP, 'shop_kind as k, ${AGOTADO_SQL("items", RELOJ("items"))} as ago from items', 'shop_kind as k, false as ago from items', 'apartar: lo marcado «Agotado» se rechaza'],
  [AP, 'select ${AGOTADO_SQL("items", RELOJ("items"))} as ago from items', 'select false as ago from items', 'estaAgotado: otra talla'],
  [AE, 'if (ago) return { ok: false, msg: agotado(ago.n), encargo: { item: ago.id } };', '', 'encargar: lo marcado «Agotado» se rechaza'],
  // (b) La vitrina.
  [V, 'and not coalesce(${ARTICULO_TIENDA_VIVO("i")}', 'and coalesce(${ARTICULO_TIENDA_VIVO("i")}', 'menos lo que se aparta'],
  [V, '${PRODUCTO_MERCADO_VIVO("i")}', "i.module = 'shop'", 'menos lo que se aparta'],
  [V, 'i.age_min > 0 or', 'false or', 'lo de 21+'],
  [RE, 'export const rubroRetail', 'export const x = () => vitrinaTienda("a", true);\nexport const rubroRetail', 'solo la enseña la ficha'],
  [P, 'vitrinaTienda(f.id, !!plan)', 'vitrinaTienda(f.id, true)', 'con el plan de verdad'],
  // (c) La página.
  [T, 'card off name={nm(x.n)}', 'card off onPlus={() => agregar(x as never, 1)} name={nm(x.n)}', 'no lleva botón'],
  [T, 'local.arts.filter((x) => !x.serv), false]', '[], false]', 'todo lo de la vitrina sale'],
  [T, '{cambios && <div data-cambios', '{false && <div data-cambios', 'los días de cambio'],
  [T, 'disabled={agotada || falta}', 'disabled={falta}', 'la hoja de un producto agotado'],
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
