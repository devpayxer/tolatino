// Prueba al revés del guardián migracionRenumerada (29 nov, revisión de Fable de 1db75d7): la migración del aviso después del plan del Hogar pasó de 0250 a
// 0251 y alrevesFalloUnaVez siguió leyendo el nombre viejo (ENOENT antes de su primer caso). El guardián falla cuando código, pruebas, scripts o el CI citan
// una migración por un nombre que no existe mientras el mismo nombre existe con otro número; los comentarios no cuentan.
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([migracionRenumerada]); se restaura. «crear»: se crea el archivo y se borra.
// El nombre viejo se arma por partes: escrito entero, este mismo archivo sería una cita del nombre viejo.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const R = ENT.RAIZ;
const LOTE = require('../lib/guardian-lote.cjs');
const G = 'migracionRenumerada', FU = 'pruebas/alreves/alrevesFalloUnaVez.cjs', RUN = 'guardianes/run.mjs';
const NUEVO = '0251' + '_fallo_avisa_despues.sql', VIEJO = '0250' + '_fallo_avisa_despues.sql';
// [archivo, texto a cambiar, reemplazo]
const casos = [
  // el defecto real: la prueba al revés que se quedó con el número viejo
  [FU, `packages/db/migrations/${NUEVO}`, `packages/db/migrations/${VIEJO}`],
  // el guardián que no mira la carpeta de las migraciones (vería 0 y no cazaría nada)
  [RUN, 'DIR = "packages/db/migrations", SEM =', 'DIR = "packages/db", SEM ='],
];
const crear = [
  // una prueba de punta a punta que lee la migración por su nombre viejo
  ['pruebas/e2e/zzmigr.cjs', `const fs = require('fs');\nconst M = 'packages/db/migrations/${VIEJO}';\nmodule.exports = () => fs.readFileSync(M, 'utf8');\n`],
  // la app (TypeScript), con el nombre suelto
  ['apps/web/lib/zzmigr.ts', `export const MIGRACION = "${VIEJO}";\n`],
  // un script de shell que la aplica
  ['scripts/zzmigr.sh', `#!/bin/bash\n# aplica la del aviso\npsql -f "packages/db/migrations/${VIEJO}"\n`],
];
// Lo que NO es el defecto (el guardián no tiene que fallar): el nombre viejo en un comentario, y una migración de mentira que no choca con ninguna real.
const limpios = [
  ['pruebas/e2e/zzmigr2.cjs', `// antes se llamaba ${VIEJO}\n/* y en un bloque: ${VIEJO} */\nconst M = 'packages/db/migrations/${NUEVO}';\nconst F = 'packages/db/migrations/9999_zz_mentira.sql';\nmodule.exports = { M, F };\n`],
  ['scripts/zzmigr2.sh', `#!/bin/bash\n# antes: ${VIEJO}\necho "packages/db/migrations/${NUEVO}"\n`],
];
let bien = 0, total = 0;
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) la precarga contesta por su cuenta el `node guardianes/run.mjs --solo X`: no hay guardián que correr ni defecto sembrado.
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
// Un defecto sembrado en el propio run.mjs necesita un proceso nuevo: el del lote ya cargó el módulo (guardian-lote.cjs relee el árbol, no su código).
const correr = (nuevo = false) => {
  try { if (soloTextos || nuevo) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return [false, '']; }
  catch (e) { const err = String(e.stderr); const l = err.split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
if (!soloTextos) LOTE.preparar([G], R); // con el árbol limpio, antes del primer defecto (guardian-lote.cjs)
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f === RUN); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 50).replace(/\n/g, ' ')}`, r);
}
for (const [f, c] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(`crear ${f.split('/').pop()}`, r);
}
for (const [f, c] of limpios) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = soloTextos ? [false, ''] : correr(); } finally { fs.unlinkSync(ruta); }
  total++;
  if (!r[0]) { bien++; console.log(`  ✓ ${G} no falla con ${f.split('/').pop()} (el nombre viejo solo en comentarios; una migración de mentira)`); }
  else console.log(`  ✗ ${G} falla con ${f.split('/').pop()}, que no tiene el defecto → ${r[1].trim().slice(0, 170)}`);
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
