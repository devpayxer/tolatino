// 30 dic · Un «al revés» por casos: en cada uno se pone un defecto en un archivo, el guardián tiene que decir SU mensaje, y se restaura. La misma forma de alrevesLineaMenu, en un sitio.
// Devuelve si se cazaron todos y quedó limpio; quien la usa sale con 1 si no.
// Uso: const bien = require('../lib/alreves-casos.cjs')('nombreDelGuardian', [[archivo, texto, defecto, 'lo que dice'], …])
const ENT = require('./entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
module.exports = function casos(G, L) {
  const R = ENT.RAIZ; let bien = 0;
  const correr = (dice) => {
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
    catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
  };
  for (const [f, a, b, dice] of L) {
    const ruta = path.join(R, f), orig = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : null;
    if (orig === null || !orig.includes(a)) { console.log(`  ✗ ${G}: no encontré qué cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
    console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${r[1].trim().slice(0, r[0] ? 170 : 400)}`); if (r[0]) bien++;
  }
  const limpio = require('./alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${L.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  return bien === L.length && !!limpio;
};
