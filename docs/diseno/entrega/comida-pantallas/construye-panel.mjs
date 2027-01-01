/* Construye un dibujo del negocio sobre el «Panel del negocio» aprobado (artifact 3BR39AuQctNYKqwFmyR7G4), sin tocarlo.
   node construye-panel.mjs <tanda> <carpeta con index.html, img.js, react.js y react-dom.js del panel> <salida>
   Cada texto que se cambia tiene que salir exactamente las veces que dice el cambio, o no construye. */
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [, , tanda, base, sal] = process.argv, aqui = path.dirname(new URL(import.meta.url).pathname), T = path.join(aqui, `tanda-${tanda}`), lee = (f) => fs.readFileSync(path.join(T, f), 'utf8');
const { cambios, titulo, resumen, BASE } = await import(pathToFileURL(path.join(T, 'cambios.mjs')));
/* BASE: la tanda sobre la que se dibuja esta. Entra entera, menos su lista de casos. */
const TB = BASE && path.join(aqui, `tanda-${BASE}`), antes = BASE ? (await import(pathToFileURL(path.join(TB, 'cambios.mjs')))).cambios : [];
let h = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
for (const [de, a, n = 1] of [...antes, ...cambios]) { const v = h.split(de).length - 1; if (v !== n) throw new Error(`sale ${v} veces, no ${n}: ${de.slice(0, 90)}`); h = h.split(de).join(a); }
h = h.replace(/<title>[^<]*<\/title>/, () => `<title>${titulo}</title>`).replace(/<meta name="claude:search"[^>]*>/, () => `<meta name="claude:search" content="${resumen}">`);
h = h.replace('</style>', () => (BASE ? fs.readFileSync(path.join(TB, 'estilo.css'), 'utf8') : '') + lee('estilo.css') + '</style>');
fs.mkdirSync(sal, { recursive: true });
for (const f of ['img.js', 'react.js', 'react-dom.js']) fs.copyFileSync(path.join(base, f), path.join(sal, f));
h = h.replace('<script src="react-dom.js"></script>', () => `<script src="react-dom.js"></script><script src="nuevo.js"></script>`);
fs.writeFileSync(path.join(sal, 'nuevo.js'), [...(BASE ? ['en.js', 'datos.js', 'nuevas.js'].map((f) => fs.readFileSync(path.join(TB, f), 'utf8')) : []), ...['en.js', 'datos.js', 'nuevas.js', 'casos.js'].filter((f) => fs.existsSync(path.join(T, f))).map(lee)].join('\n'));
fs.writeFileSync(path.join(sal, 'index.html'), h);
