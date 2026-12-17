// Prueba al revés del guardián mosaicosCategoriaDelEquipo (24 nov; 17 dic, decisión del fundador: las fotos de los mosaicos del equipo ya no salen en la página
// nueva y el Catálogo no las ofrece; lo subido se guarda). Cada caso inyecta un defecto y el guardián debe fallar con SU renglón ([mosaicosCategoriaDelEquipo]):
// la página que vuelve a leer page_admin.tiles (una consulta más por página), el Super Admin que las vuelve a calcular, la base que afloja «tiles» y la ayuda que
// no lo dice. Se restaura. Punta a punta: cat9n3.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'mosaicosCategoriaDelEquipo';
const CT = 'apps/web/app/admin/acciones-catalogo.ts', UI = 'apps/web/app/admin/Catalogo.tsx', MG = 'packages/db/migrations/0217_mosaicos_de_categoria.sql';
const CA = 'apps/web/lib/categoria.ts', AC = 'apps/web/lib/admin-catalogo.ts', AY = 'docs/ayuda/admin-catalogo.md';
const casos = [
  // 1 · La página vuelve a leer las fotos del equipo.
  [CA, "  const sv = await db().query<{ id: string }>(`select id from subcategorias_vivas where category_id = $1`, [c.id]);", "  const sv = await db().query<{ id: string }>(`select id from subcategorias_vivas where category_id = $1`, [c.id]);\n  void db().query(`select page_admin->'tiles' from categories where id = $1`, [c.id]);"],
  [CA, "k.page_admin - 'tiles' as page_admin", "k.page_admin"],
  // 2 · El Super Admin las vuelve a calcular.
  [AC, "            k.short->>'es' as corto\n", "            k.short->>'es' as corto, k.page_admin->'tiles' as tiles_equipo\n"],
  // 3 · La base afloja «tiles» (una dirección de afuera, cualquier clave, otra forma).
  [MG, '"^/medios/n/[0-9a-f]{8}', '"^https?://'],
  [MG, '!(@.key like_regex "^[^[:cntrl:]]{1,80}$")', '!(@.key like_regex "^.*$")'],
  [MG, "set local lock_timeout = '3s';", "-- sin tope"],
  // 4 · La ayuda no lo dice (ES y EN).
  [AY, 'ya no salen en la página de la categoría', 'salen en la página de la categoría'],
  [AY, 'no longer show on the category page', 'show on the category page'],

];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  total++; console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`); if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
