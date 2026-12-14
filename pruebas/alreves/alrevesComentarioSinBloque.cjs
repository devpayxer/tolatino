// Prueba al revés de comentarioSinBloque (14 dic): un comentario de línea de los guardianes no lleva la pareja barra-asterisco, porque sinComent
// la toma por el comienzo de un bloque y esconde el código que sigue (cazado en el CI del paso 3 de VELOCIDAD). Cada caso mete el defecto en
// run.mjs o en un fragmento y el guardián tiene que fallar con SU mensaje en ese archivo; después se restaura y vuelve a quedar limpio. Los casos
// «no cae» comprueban que no se volvió ciego de más: un bloque que se cierra en la misma línea y la pareja seguida de una comilla.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'comentarioSinBloque';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) {
    const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`));
    return l.length ? l : [`[reventó] ${String(e.stderr || e.message).trim().slice(0, 200)}`];
  }
};
const BA = '/' + '*', AB = '*' + '/';
const FR = 'guardianes/fragmentos/pruebas-firmes.mjs';
// [archivo, renglón que se agrega al principio, qué defecto, ¿tiene que caer?]
const casos = [
  ['guardianes/run.mjs', `// los guardianes de guardianes/fragmentos${BA}.mjs`, 'run.mjs: una ruta con comodín en un comentario de línea', true],
  [FR, `// Mira pruebas/e2e${BA}.cjs`, 'un fragmento: la misma ruta con comodín', true],
  ['guardianes/run.mjs', `    // como si «${BA}» abriera un comentario`, 'run.mjs: la pareja entre comillas latinas, con sangría', true],
  ['guardianes/run.mjs', `// un comentario ${BA} cerrado ${AB} en la misma línea`, 'NO cae: un bloque que se cierra en el mismo renglón', false],
  ['guardianes/run.mjs', `// el patrón '${BA}' entre comillas`, 'NO cae: la pareja seguida de una comilla (sinComent la deja pasar)', false],
];
for (const [f, linea, que, cae] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  // run.mjs empieza con su línea de intérprete o de import: se agrega después del primer renglón para no romperlo.
  const i = orig.indexOf('\n') + 1;
  fs.writeFileSync(ruta, orig.slice(0, i) + linea + '\n' + orig.slice(i));
  let l; try { l = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const suyo = l.filter((x) => x.includes(`${f}:2 `) || x.includes(`${f}:2 —`));
  if (cae) caso(suyo.length === 1 && l.length === 1, que, l[0] ? l[0].trim().slice(0, 160) : 'el guardián no falló');
  else caso(l.length === 0, que, l[0] ? l[0].trim().slice(0, 160) : '');
}
const limpio = correr().length === 0;
console.log(`\n${bien}/${total} casos · guardianes limpios después: ${limpio ? 'sí' : 'no'}`);
process.exit(bien === total && limpio ? 0 : 1);
