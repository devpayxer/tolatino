// Prueba al revés del guardián portadaCategoriaDelEquipo (23 nov; 17 dic, decisión del fundador: la página nueva de la categoría ya no lleva portada ni fotos en
// los mosaicos, el Catálogo no las ofrece y lo subido se guarda). Cada caso inyecta un defecto y el guardián debe fallar con SU renglón ([portadaCategoriaDelEquipo]):
// un camino que vuelve a escribir page_admin (la app, la semilla), una acción o la pantalla de la portada que vuelven sin su guardián, el Catálogo que borra lo
// guardado o una foto, y la base sin su regla. Se restaura. Punta a punta: cat9n3.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'portadaCategoriaDelEquipo';
const CT = 'apps/web/app/admin/acciones-catalogo.ts', UI = 'apps/web/app/admin/Catalogo.tsx', MG = 'packages/db/migrations/0214_portada_de_categoria.sql';
const CA = 'apps/web/lib/categoria.ts', SE = 'packages/db/seeds/paginas.sql';
const casos = [
  // 1 · Un camino que vuelve a escribir page_admin: otra acción del Catálogo, otro archivo de la app, la semilla.
  [CT, 'export async function limiteCambiar(', 'export async function portadaAtajo(cat: string, u: string) {\n  await tx(async (c) => { await c.query(`update categories set page_admin = $2::jsonb where id = $1`, [cat, u]); });\n}\nexport async function limiteCambiar('],
  [CA, 'export async function categoriaPorSlug(', 'export async function ponerPortada(cat: string, u: string) {\n  await db().query(`update categories set page_admin = $2::jsonb where id = $1`, [cat, u]);\n}\nexport async function categoriaPorSlug('],
  [SE, 'update categories set page = ', "update categories set page_admin = '{}'::jsonb, page = "],
  // 2 · La acción o la pantalla de la portada vuelven sin su guardián.
  [CT, 'export async function limiteCambiar(', 'export async function catPortada(cat: string, mediaId: string, motivo: string): Promise<ResAdm> { void cat; void mediaId; void motivo; return no("x"); }\nexport async function limiteCambiar('],
  [CT, 'export async function limiteCambiar(', 'export async function catFotoSuya(mediaId: string): Promise<boolean> { return !!mediaId; }\nexport async function limiteCambiar('],
  [UI, '<PanelBloques bloques={[{ type: "group", k: E2("PUBLICA TU NEGOCIO", "LIST YOUR BUSINESS") }]} />', '<PanelBloques bloques={[{ type: "group", k: E2("PORTADA DE LA PÁGINA", "PAGE COVER PHOTO") }]} />\n        <PanelBloques bloques={[{ type: "group", k: E2("PUBLICA TU NEGOCIO", "LIST YOUR BUSINESS") }]} />'],
  // 3 · Nada se borra: ni una foto ni lo guardado en page_admin.
  [CT, 'export async function limiteCambiar(', 'export async function catLimpiar(cat: string) {\n  await db().query(`delete from media where owner_kind = \'category\' and owner_id = $1`, [cat]);\n}\nexport async function limiteCambiar('],
  // 4 · La base sin su regla.
  [MG, 'add constraint categories_page_admin_portada_propia check (', 'add constraint categories_page_admin_portada_propia_x check ('],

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
