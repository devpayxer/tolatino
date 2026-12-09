// 9 dic · Prueba al revés del guardián formatosDeSubida (LAUNCH «Lista blanca de formatos en todas las subidas»): toda imagen subida se abre con abrirImagenSubida
// (lib/formato-imagen.ts: formato por metadata().format contra jpeg/png/webp/heif y megapíxeles antes de re-codificar); el PDF del repartidor, con esPdfDeVerdad.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([formatosDeSubida]); se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const L = 'apps/web/lib/formato-imagen.ts', G = 'formatosDeSubida';
const casos = [
  // La lista y los topes de la pieza.
  [G, L, '["jpeg", "png", "webp", "heif"]', '["jpeg", "png", "webp", "heif", "svg"]'],
  [G, L, '["jpeg", "png", "webp", "heif"]', '["jpeg", "png", "webp", "heif", "gif"]'],
  [G, L, 'export const LIMITE_PIXELES = 50_000_000;', 'export const LIMITE_PIXELES = 500_000_000;'],
  [G, L, 'export const LIMITE_PIXELES = 50_000_000;', 'export const LIMITE_PIXELES_X = 50_000_000;'],
  [G, L, 'sharp(entrada, { limitInputPixels: LIMITE_PIXELES })', 'sharp(entrada)'],
  [G, L, 'if (!formato || !(FORMATOS_IMAGEN as readonly string[]).includes(formato)) return', 'if (!formato) return'],
  [G, L, '  if (w * h > LIMITE_PIXELES) return', '  if (false) return'],
  [G, L, '  return { ok: true, img, formato:', '  img.rotate(); return { ok: true, img, formato:'],
  [G, L, 'if (!cola.includes("%%EOF")) return false;', ''],
  [G, L, 't.includes("endobj") && (', 't.includes("endobj") || ('],
  // Cada subida: abre con la pieza, y nadie llama a sharp( directamente.
  [G, 'apps/web/app/api/medios/route.ts', 'const ab = await abrirImagenSubida(f.ruta);\n    if (!ab.ok) return err(415, ab.mensaje.es, ab.mensaje.en);', 'const ab = { ok: true as const, img: sharp(f.ruta) };'],
  [G, 'apps/web/app/api/ayuda/foto/route.ts', 'if (!ab.ok) return err(415, ab.mensaje.es, ab.mensaje.en);', ''],
  [G, 'apps/web/app/api/mensajes/foto/route.ts', 'import { abrirImagenSubida } from "@/lib/formato-imagen";\n', 'import sharp from "sharp";\nimport { abrirImagenSubida } from "@/lib/formato-imagen";\n'],
  [G, 'apps/web/app/api/reclamo/documento/route.ts', 'const ab = await abrirImagenSubida(f.ruta);', 'const ab = { ok: true as const, img: (await import("sharp")).default(f.ruta, { limitInputPixels: 50_000_000 }) };'],
  [G, 'apps/web/app/api/mandao/foto/route.ts', 'const ab = await abrirImagenSubida(f.ruta);', 'const ab = await abrirImagenSubida(f.ruta);\n    void sharp(f.ruta);'],
  [G, 'apps/web/app/api/repartidor/foto/route.ts', 'const ab = await abrirImagenSubida(f.ruta);\n    if (!ab.ok) return err(415, ab.mensaje.es, ab.mensaje.en);', 'const ab = { ok: true as const, img: (await import("sharp")).default(f.ruta) };'],
  [G, 'apps/web/lib/repartidor-papeles.ts', 'if (pdf && !esPdfDeVerdad(pdf))', 'if (pdf && false)'],
  [G, 'apps/web/lib/repartidor-papeles.ts', 'const ab = await abrirImagenSubida(a.ruta);', 'const ab = { ok: true as const, img: (await import("sharp")).default(a.ruta) };'],
  // Una subida nueva (un archivo cualquiera de lib/) que abre con sharp sin pasar por la pieza.
  ['formatosDeSubida', 'apps/web/lib/subida.ts', 'export type Leido =', 'import sharp from "sharp";\nexport const abre = (b: Buffer) => sharp(b);\nexport type Leido ='],
  // La prueba de punta a punta pierde un caso.
  [G, 'pruebas/e2e/sub-formatos.cjs', "['svg con script', SVG, ", "['svg', SVG, "],
  [G, 'pruebas/e2e/sub-formatos.cjs', "['gif', GIF, ", "['imagen', GIF, "],
  [G, 'pruebas/e2e/sub-formatos.cjs', "foto buena (jpeg) entra", "foto (jpeg) entra"],
  [G, 'pruebas/e2e/sub-formatos.cjs', "['svg renombrado a .jpg', SVG, 'foto.jpg', 'image/jpeg'", "['svg', SVG, 'foto.svg', 'image/svg+xml'"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
