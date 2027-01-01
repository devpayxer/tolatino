/* node construye.mjs <carpeta con node_modules (esbuild, react, react-dom)> <salida>
   El Super Admin se dibuja con sus piezas de verdad (packages/ui: AdminBar, AdminNav y PanelBloques), sin copiarlas ni tocarlas. */
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const [, , herr, sal] = process.argv, aqui = path.dirname(fileURLToPath(import.meta.url)), H = path.resolve(herr), S = path.resolve(sal), R = path.join(aqui, '../../../../../..'), ui = path.join(R, 'packages/ui/src');
const { build } = createRequire(path.join(H, 'x.js'))('esbuild');
fs.mkdirSync(S, { recursive: true });
await build({ entryPoints: [path.join(aqui, 'admin.jsx')], bundle: true, minify: true, outfile: path.join(S, 'admin.js'), format: 'iife', target: 'es2020', jsx: 'automatic', alias: { ui, react: path.join(H, 'node_modules/react'), 'react-dom': path.join(H, 'node_modules/react-dom') }, nodePaths: [path.join(H, 'node_modules')], define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.svg': 'dataurl' }, charset: 'utf8', logLevel: 'error' });
for (const f of ['logo-tolatino.svg', 'logo-tolatino-ink.svg']) fs.copyFileSync(path.join(R, 'apps/web/public/assets', f), path.join(S, f));
fs.writeFileSync(path.join(S, 'index.html'), `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Super Admin: devoluciones al momento</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@600;700;800&family=JetBrains+Mono:wght@500;600;700;800&display=swap">
<style>${fs.readFileSync(path.join(ui, 'tokens.css'), 'utf8').replace(/@import[^;]+;/g, '')}
${fs.readFileSync(path.join(aqui, 'estilo.css'), 'utf8')}</style></head><body><div id="app"></div><script src="img.js"></script><script src="admin.js"></script></body></html>`);
/* una sola foto, la del plato del ejemplo: sale de las del modelo aprobado */
const I = fs.readFileSync(path.join(H, 'imgs.js'), 'utf8').match(/"?mofongo"?:\s*"(data:[^"]+)"/);
fs.writeFileSync(path.join(S, 'img.js'), `globalThis.FOTO=${JSON.stringify(I ? I[1] : '')};`);
console.log('admin', S, I ? '' : 'SIN FOTO');
