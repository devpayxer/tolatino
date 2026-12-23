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
  // 9 dic (revisión de Opus) · Por clase: una ruta NUEVA que recibe un archivo sin la comprobación, o con la llamada pero sin contestar el rechazo (a === null: el
  // archivo se crea para el caso y se borra después); y bytes sin abrir que llegan a las variantes, a la revisión o a la segunda opinión.
  [G, 'apps/web/app/api/zz-prueba/foto/route.ts', null, 'import { NextResponse, type NextRequest } from "next/server";\nimport { guardarArchivo } from "@/lib/medios";\nimport { conFotoSubida } from "@/lib/subida";\nexport async function POST(req: NextRequest) {\n  return conFotoSubida(req, { tope: 1, grande: () => NextResponse.json({}, { status: 413 }), sinArchivo: () => NextResponse.json({}, { status: 400 }) }, async (f) => {\n    await guardarArchivo("n/x.jpg", f.ruta, "image/jpeg");\n    return NextResponse.json({ ok: true });\n  });\n}\n'],
  [G, 'apps/web/app/api/zz-prueba/foto/route.ts', null, 'import { NextResponse, type NextRequest } from "next/server";\nimport { abrirImagenSubida } from "@/lib/formato-imagen";\nimport { guardarArchivo } from "@/lib/medios";\nimport { conFotoSubida } from "@/lib/subida";\nexport async function POST(req: NextRequest) {\n  return conFotoSubida(req, { tope: 1, grande: () => NextResponse.json({}, { status: 413 }), sinArchivo: () => NextResponse.json({}, { status: 400 }) }, async (f) => {\n    const ab = await abrirImagenSubida(f.ruta);\n    void ab;\n    await guardarArchivo("n/x.jpg", f.ruta, "image/jpeg");\n    return NextResponse.json({ ok: true });\n  });\n}\n'],
  [G, 'apps/web/app/api/ayuda/foto/route.ts', 'await guardarVariantesEn(clave, img);', 'await guardarVariantesEn(clave, (await import("node:fs/promises")).readFile(f.ruta) as unknown as Buffer);'],
  [G, 'apps/web/app/api/medios/route.ts', 'await guardarVariantes(id, img.data, img.info.width);', 'await guardarVariantes(id, Buffer.from(await new Response(req.body).arrayBuffer()), img.info.width);'],
  [G, 'apps/web/lib/zz-prueba.ts', null, 'import { guardarVariantes } from "./fotos-variantes";\nexport const subirSinAbrir = (id: string, b: Buffer) => guardarVariantes(id, b);\n'],
  [G, 'apps/web/lib/zz-prueba.ts', null, 'import { segundaOpinion } from "./fotos-segunda-opinion";\nexport const mirar = (b: Buffer) => segundaOpinion({ mediaId: null, llave: "n/x.jpg", privada: false, dueno: "user", sinC2: false }, b, { esperaMs: 1 });\n'],
  // C-6 · La foto de la carta: a la revisión le llega lo que abrió la pieza, no otra cosa.
  [G, 'apps/web/app/api/panel/carta/route.ts', 'await revisarImagen(img,', 'await revisarImagen(Buffer.from(f.ruta),'],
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
  if (a !== null && !fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  if (a === null) { // un archivo NUEVO para el caso
    fs.mkdirSync(path.dirname(ruta), { recursive: true }); fs.writeFileSync(ruta, b);
    let r; try { r = correr(g); } finally { fs.rmSync(ruta, { force: true }); try { fs.rmdirSync(path.dirname(ruta)); fs.rmdirSync(path.dirname(path.dirname(ruta))); } catch { /* la carpeta no estaba vacía o ya no existe */ } }
    informe(g, 'nuevo ' + f.split('/').slice(-2).join('/'), r);
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
