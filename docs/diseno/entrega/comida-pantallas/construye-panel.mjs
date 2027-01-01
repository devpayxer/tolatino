/* Construye un dibujo del negocio sobre el «Panel del negocio» aprobado (artifact 3BR39AuQctNYKqwFmyR7G4), sin tocarlo.
   node construye-panel.mjs <tanda> <carpeta con index.html, img.js, react.js y react-dom.js del panel> <salida>
   Cada texto que se cambia tiene que salir exactamente las veces que dice el cambio, o no construye. */
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [, , tanda, base, sal] = process.argv, aqui = path.dirname(new URL(import.meta.url).pathname), T = path.join(aqui, `tanda-${tanda}`), lee = (f) => fs.readFileSync(path.join(T, f), 'utf8');
const { cambios, titulo, resumen, BASE } = await import(pathToFileURL(path.join(T, 'cambios.mjs')));
/* BASE: la tanda sobre la que se dibuja esta (y esa, sobre la suya). Entran enteras, menos su lista de casos. */
const CAD = []; for (let b = BASE; b;) { const d = path.join(aqui, `tanda-${b}`), m = await import(pathToFileURL(path.join(d, 'cambios.mjs'))); CAD.unshift([d, m.cambios]); b = m.BASE; }
const antes = CAD.flatMap((x) => x[1]), suyos = (L) => CAD.flatMap(([d]) => L.map((f) => path.join(d, f)).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')));
let h = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
for (const [de, a, n = 1] of [...antes, ...cambios]) { const v = h.split(de).length - 1; if (v !== n) throw new Error(`sale ${v} veces, no ${n}: ${de.slice(0, 90)}`); h = h.split(de).join(a); }
h = h.replace(/<title>[^<]*<\/title>/, () => `<title>${titulo}</title>`).replace(/<meta name="claude:search"[^>]*>/, () => `<meta name="claude:search" content="${resumen}">`);
h = h.replace('</style>', () => suyos(['estilo.css']).join('') + lee('estilo.css') + '</style>');
fs.mkdirSync(sal, { recursive: true });
for (const f of ['img.js', 'react.js', 'react-dom.js']) fs.copyFileSync(path.join(base, f), path.join(sal, f));
h = h.replace('<script src="react-dom.js"></script>', () => `<script src="react-dom.js"></script><script src="nuevo.js"></script>`);
fs.writeFileSync(path.join(sal, 'nuevo.js'), [...suyos(['en.js', 'datos.js', 'nuevas.js']), ...['en.js', 'datos.js', 'nuevas.js', 'casos.js'].filter((f) => fs.existsSync(path.join(T, f))).map(lee)].join('\n'));
fs.writeFileSync(path.join(sal, 'index.html'), h);
