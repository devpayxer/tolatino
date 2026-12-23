// Prueba al revés de reactHidrata (22 dic): el arreglo de React 19.3 que se le pone al React de Next 15.5 no puede dejar de aplicarse en silencio. Cada caso
// mete un defecto (sin parche, parche vacío en un archivo, pnpm que deja seguir, lockfile sin él, imagen que instala sin él, sesión que no reinstala) y el
// guardián tiene que fallar con SU mensaje; después se restaura y vuelve a verde. De punta a punta: pruebas/e2e/react-hidrata.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reactHidrata', ORDEN = `node guardianes/run.mjs --solo ${G}`;
const PARCHE = Object.values(JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8')).pnpm.patchedDependencies)[0];
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const quita = (re, por = '') => (t) => t.replace(re, por);
// [archivo, cómo se rompe, por qué, mensaje que tiene que salir]
const casos = [
  ['package.json', quita(/,\n    "patchedDependencies": \{[^}]*\}/), 'quitar el parche de package.json', 'declara un solo parche de next'],
  ['package.json', quita(/"next@\d+\.\d+\.\d+":/, '"next":'), 'un parche para cualquier versión', 'con su versión exacta'],
  ['package.json', quita('"patchedDependencies"', '"allowUnusedPatches": true,\n    "patchedDependencies"'), 'dejar pasar un parche que no se usa', 'pnpm falla si un parche no se aplica'],
  ['.npmrc', (t) => t + 'ignore-patch-failures=true\n', 'dejar pasar un parche que no casa', 'pnpm falla si un parche no se aplica'],
  ['pnpm-lock.yaml', quita(/\npatchedDependencies:\n(?:  .*\n)+/, '\n'), 'el lockfile sin el parche', 'el lockfile lleva el parche'],
  ['pnpm-lock.yaml', quita(/(        version: \d+\.\d+\.\d+)\(patch_hash=[0-9a-f]{64}\)/, '$1'), 'la app resuelve next sin parche', 'todo next del lockfile'],
  [PARCHE, quita(/\n\+ +null != fiber\.stateNode &&(?=\n)/), 'el parche pierde una línea en producción', 'react-dom/cjs/react-dom-client'],
  [PARCHE, (t) => t.split(/(?=^diff --git )/m).filter((x) => !x.startsWith('diff --git a/dist/compiled/react-dom/cjs/react-dom-client.production.js')).join(''), 'el parche sin el archivo de producción', 'dist/compiled/react-dom/cjs/react-dom-client.production.js'],
  ['infra/pruebas/Dockerfile', quita('COPY patches patches/\n'), 'la imagen no copia patches/', 'la imagen copia patches/ antes de instalar'],
  ['.dockerignore', quita('!patches\n'), 'el contexto sin patches', 'el .dockerignore deja entrar patches'],
  ['.claude/hooks/session-start.sh', quita('patches/*.patch ', ''), 'la sesión no reinstala', 'el arranque de la sesión reinstala'],
];
// Lo instalado: un Next sin el arreglo (una caché de node_modules de antes del parche) cae aunque todo lo escrito esté bien.
const INST = path.join(R, 'apps/web/node_modules/next/dist/compiled/react-dom/cjs/react-dom-client.production.js');
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
const probar = (ruta, romper, que, msg, escribir) => {
  const orig = fs.readFileSync(ruta, 'utf8'), roto = romper(orig);
  if (roto === orig) return caso(false, `«${que}»: el defecto no cambió nada en ${path.basename(ruta)}`);
  escribir(ruta, roto);
  let lineas; try { lineas = correr(); } finally { escribir(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg)), despues = correr();
  caso(!!l && !despues.length, `${G} al revés (${path.basename(ruta)}: «${que}»)`, !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló') : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 160));
};
for (const [f, romper, que, msg] of casos) probar(path.join(R, f), romper, que, msg, (r, t) => fs.writeFileSync(r, t));
// pnpm enlaza (hard link) el archivo con su almacén: se cambia por otro archivo, nunca se escribe encima.
probar(INST, quita('fiber === hydrationParentFiber', 'false'), 'el next instalado sin el arreglo', 'el next instalado no trae el arreglo', (r, t) => { fs.writeFileSync(r + '.tmp', t); fs.renameSync(r + '.tmp', r); });
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
