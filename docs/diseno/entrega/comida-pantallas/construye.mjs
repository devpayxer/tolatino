/* node construye.mjs <tanda> <carpeta con node_modules (esbuild, react, react-dom) e imgs.js> <salida>
   Copia el modelo aprobado (../cliente-limpio), le aplica los cambios de tanda-N/cambios.mjs (cada uno tiene que encontrar su texto UNA vez) y lo junta con lo nuevo. */
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const [, , tanda, herr, sal] = process.argv, aqui = path.dirname(fileURLToPath(import.meta.url)), T = path.join(aqui, 'tanda-' + tanda), H = path.resolve(herr), S = path.resolve(sal);
const { build } = createRequire(path.join(H, 'x.js'))('esbuild');
const { CAMBIOS, TITULO, BUSCA, BASE } = await import(pathToFileURL(path.join(T, 'cambios.mjs')));
const src = path.join(H, 'src-' + tanda); fs.rmSync(src, { recursive: true, force: true }); fs.mkdirSync(src, { recursive: true });
for (const d of [path.join(aqui, '../cliente-limpio'), T]) for (const f of fs.readdirSync(d)) if (!/\.(md|mjs)$/.test(f)) fs.copyFileSync(path.join(d, f), path.join(src, f));
/* BASE: la tanda sobre la que se dibuja esta (y esa, sobre la suya). Entran enteras, con sus cambios; su inglés queda en en1.js, en2.js… y sus casos no salen. */
const CAD = []; for (let b = BASE; b;) { const m = await import(pathToFileURL(path.join(aqui, 'tanda-' + b, 'cambios.mjs'))); CAD.unshift([path.join(aqui, 'tanda-' + b), m.CAMBIOS]); b = m.BASE; }
CAD.forEach(([B], i) => { for (const f of fs.readdirSync(B)) if (!/^(casos\.js|.*\.mjs)$/.test(f)) fs.copyFileSync(path.join(B, f), path.join(src, f === 'en.js' ? `en${i + 1}.js` : f)); });
const PASOS = [...CAD.map((x) => x[1]), CAMBIOS];
fs.copyFileSync(path.join(aqui, 'comun.js'), path.join(src, 'idioma.js'));
fs.writeFileSync(path.join(src, 'img.gen.js'), "export default globalThis.IMGS;\n");
for (const [f, L] of PASOS.flatMap((C) => Object.entries(C))) {
  const p = path.join(src, f); let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of L) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${f}: «${a.slice(0, 90)}» sale ${n} veces`); s = s.replace(a, () => b); }
  fs.writeFileSync(p, s);
}
fs.mkdirSync(S, { recursive: true });
await build({ entryPoints: [path.join(src, 'app.jsx')], bundle: true, outfile: path.join(S, 'app.js'), format: 'iife', target: 'es2020', jsx: 'transform', jsxFactory: 'hh', jsxFragment: 'React_.Fragment', inject: [path.join(src, 'idioma.js')], alias: { en: path.join(src, 'en.js') }, nodePaths: [path.join(H, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"' }, charset: 'utf8', logLevel: 'warning' });
fs.writeFileSync(path.join(S, 'img.js'), fs.readFileSync(path.join(H, 'imgs.js'), 'utf8').replace('export default', 'globalThis.IMGS ='));
const css = fs.readFileSync(path.join(src, 'estilo.css'), 'utf8') + '\n' + fs.readFileSync(path.join(aqui, 'cabecera.css'), 'utf8') + [...CAD.map((x) => x[0]), T].flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.css')).map((f) => '\n' + fs.readFileSync(path.join(d, f), 'utf8'))).join('');
fs.writeFileSync(path.join(S, 'index.html'), `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>${TITULO}</title>
<meta name="claude:search" content="${BUSCA}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Sora:wght@800&display=swap">
<style>
${css}
</style></head><body><div id="app"><p class="car">Abriendo el dibujo</p></div><script src="img.js"></script><script src="app.js"></script></body></html>
`);
console.log('listo', S);
