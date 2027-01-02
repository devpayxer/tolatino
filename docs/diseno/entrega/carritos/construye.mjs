/* node construye.mjs <carpeta con node_modules (esbuild 0.25, react y react-dom 18.3) e imgs.js> <salida>
   Copia el modelo aprobado (../cliente-limpio) sin tocarlo, le aplica cambios.mjs y le suma lo de esta carpeta.
   imgs.js (las fotos) no va al repositorio: se saca del app.js publicado del modelo aprobado (ver ../comida-pantallas/sacar.py). */
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { CAMBIOS } from './cambios.mjs';
const [, , herr, sal] = process.argv, aqui = path.dirname(fileURLToPath(import.meta.url)), H = path.resolve(herr), S = path.resolve(sal), src = path.join(H, 'src');
const { build } = createRequire(path.join(H, 'x.js'))('esbuild');
fs.rmSync(src, { recursive: true, force: true }); fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(S, { recursive: true });
for (const d of [path.join(aqui, '../cliente-limpio'), aqui]) for (const f of fs.readdirSync(d)) if (!/\.(md|mjs)$/.test(f)) fs.copyFileSync(path.join(d, f), path.join(src, f));
fs.writeFileSync(path.join(src, 'img.gen.js'), 'export default globalThis.IMGS;\n');
/* La ilustración «cart» (Creattie, ya en el repo): se lee de packages/ui, no se copia */
const dib = fs.readFileSync(path.join(aqui, '../../../../packages/ui/src/core/iconos-categoria-datos.ts'), 'utf8').match(/^ *"cart": ("(?:[^"\\]|\\.)*")/m);
fs.writeFileSync(path.join(src, 'cart.gen.js'), `export default ${dib[1]};\n`);
const LOGO = fs.readFileSync(path.join(aqui, 'logo.txt'), 'utf8').trim();
for (const [f, L] of Object.entries(CAMBIOS)) {
  const p = path.join(src, f); let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of L) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${f}: «${a.slice(0, 90)}» sale ${n} veces`); s = s.replace(a, () => b.replace('LOGO', () => LOGO)); }
  fs.writeFileSync(p, s);
}
await build({ entryPoints: [path.join(src, 'app.jsx')], bundle: true, outfile: path.join(S, 'app.js'), format: 'iife', target: 'es2020', jsx: 'transform', jsxFactory: 'hh', jsxFragment: 'React_.Fragment', inject: [path.join(src, 'idioma.js')], alias: { en: path.join(src, 'en.js') }, nodePaths: [path.join(H, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"' }, charset: 'utf8', logLevel: 'warning' });
fs.writeFileSync(path.join(S, 'img.js'), fs.readFileSync(path.join(H, 'imgs.js'), 'utf8').replace('export default', 'globalThis.IMGS ='));
const css = fs.readFileSync(path.join(src, 'estilo.css'), 'utf8') + '\n' + fs.readFileSync(path.join(src, 'carritos.css'), 'utf8');
fs.writeFileSync(path.join(S, 'index.html'), `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Tus carritos</title>
<meta name="claude:search" content="Dibujo para tocar de To'Latino: el ícono de carrito en la cabecera, la pantalla de tus carritos y lo que quedó sin terminar, y el recordatorio en Inicio y en Comida. Datos de ejemplo, en español e inglés.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Sora:wght@800&display=swap">
<style>
${css}
</style></head><body><div id="app"><p class="car">Abriendo el dibujo</p></div><script src="img.js"></script><script src="app.js"></script></body></html>
`);
console.log('listo', S);
