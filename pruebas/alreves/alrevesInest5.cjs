// 9 dic (inest5) · Prueba al revés del guardián pruebasEsperanLoQueMiden (dir9m, nav9t y bus9t esperan lo que miden): se inyecta cada defecto, el guardián debe fallar con SU
// mensaje ([pruebasEsperanLoQueMiden]); se restaura. Uso: node pruebas/alreves/alrevesInest5.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'pruebasEsperanLoQueMiden';
const D = 'pruebas/e2e/dir9m.cjs', N = 'pruebas/e2e/nav9t.cjs', B9 = 'pruebas/e2e/bus9t.cjs';
const casos = [
  // dir9m: el toque en el mini mapa antes de que React conecte la página.
  [D, "await atrapar(pd); await (await hidratado(pd.locator('[data-pieza=\"mini-mapa\"]').first())).click();", "await atrapar(pd); await pd.locator('[data-pieza=\"mini-mapa\"]').first().click();", 'dir9m: el toque del escritorio en el mini mapa cae en el HTML del servidor'],
  [D, "await atrapar(p); await (await hidratado(p.locator('[data-pieza=\"mini-mapa\"]').first())).click();", "await atrapar(p); await p.locator('[data-pieza=\"mini-mapa\"]').first().click();", 'dir9m: el toque del iPhone en el mini mapa cae en el HTML del servidor'],
  // nav9t: se mide la opacidad a un reloj y la página se retiene con un tiempo fijo.
  [N, "      await p.waitForFunction(() => { const e = document.querySelector('[data-tl-tocado]');", "      await p.waitForTimeout(400); await p.waitForFunction(() => { const e = document.querySelector('[data-tl-tocado]');", 'nav9t: «Eventos» se mide tras un reloj fijo'],
  [N, "      abrirPuerta();\n      await p.waitForURL((u) => u.pathname === '/eventos'", "      await p.waitForURL((u) => u.pathname === '/eventos'", 'nav9t: la puerta nunca se abre'],
  [N, 'if (h[\'rsc\'] === \'1\' && !h[\'next-router-prefetch\']) await puerta;', 'if (h[\'rsc\'] === \'1\' && !h[\'next-router-prefetch\']) await new Promise((x) => setTimeout(x, 2500));', 'nav9t: la página se retiene con un tiempo fijo, no con la puerta'],
  [N, 'ok(e3.n === 1 && Math.abs(e3.op - 0.55) < 0.06,', 'ok(e3.n === 1,', 'nav9t: se quita la comprobación de la opacidad'],
  // bus9t: sin la llegada atrasada, el cruce solo ocurre en la corrida lenta.
  [B9, "setTimeout(x, 100)); await r.continue(); });\n    await t9.locator('[role=button]'", "setTimeout(x, 0)); await r.continue(); });\n    await t9.locator('[role=button]'", 'bus9t: la llegada de Buscar ya no se atrasa a propósito'],
];
let bien = 0;
for (const [f, a, b, que] of casos) {
  const ruta = `${R}/${f}`;
  const nuevo = a === null;
  if (!nuevo && !fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = nuevo ? null : fs.readFileSync(ruta, 'utf8');
  if (!nuevo && !orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { out = String(e.stderr).split('\n').find((l) => l.includes(`[${G}]`)) || ''; falla = !!out; }
  finally { if (nuevo) fs.rmSync(ruta, { force: true }); else fs.writeFileSync(ruta, orig); }
  console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${que})${out ? ' → ' + out.trim().slice(0, 150) : ''}`); if (falla) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
