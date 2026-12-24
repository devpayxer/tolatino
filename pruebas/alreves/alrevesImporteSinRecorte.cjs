// Prueba al revés del guardián importeSinRecorte (dinero, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura. limpiarOficio (Auto y Hogar) se prueba en memoria, sin tocar el archivo.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process'), { pathToFileURL } = require('url');
const R = ENT.RAIZ, G = 'importeSinRecorte', W = 'apps/web/', D = W + 'lib/dinero-comun.ts', S = W + 'app/panel/acciones-servicios.ts', M = W + 'app/panel/acciones-menu.ts', E = W + 'lib/evt.ts', V = W + 'lib/servicios.ts', O = W + 'lib/oficios.ts';
let bien = 0, total = 0;
const casos = [
  [D, 'if (n > max) return {', 'if (n > max * 10) return {', 'fueraDeTope dice'],
  [D, 'return n < min ? {', 'return n < -1e9 ? {', 'fueraDeTope dice'],
  [S, 'if (lp && !lp.ok) return no(lp.msg.es, lp.msg.en);', '', 'se contesta y no se guarda'],
  [S, 'if (!l.ok) return no(l.msg.es, l.msg.en); sillasP', 'if (!l.ok) continue; sillasP', 'se contesta y no se guarda'],
  [S, '!Number.isFinite(precioBelleza(o?.p))))) return no(', 'false))) return no(', 'se contesta y no se guarda'],
  [S, 'if (lr && !lr.ok) return no(lr.msg.es, lr.msg.en);', '', 'se contesta y no se guarda'],
  [M, 'leerDinero(t, LIM_NUM.opcion);', 'leerDinero(t);', 'se contesta y no se guarda'],
  [E, 'if (mal) return no((mal as Bi).es, (mal as Bi).en);', '', 'se contesta y no se guarda'],
  [E, 'p: lee(leerCentavos(a?.p, LIM_NUM.extraEvt)', 'p: lee(leerCentavos(a?.p)', 'se contesta y no se guarda'],
  [V, 'if (tope) return { ok: false, ...tope };', '', 'se contesta y no se guarda'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
const OFICIO = fs.readFileSync(path.join(R, O), 'utf8');
(async () => {
  const { importeSinRecorte } = await import(pathToFileURL(path.join(R, 'guardianes/fragmentos/importe-sin-recorte.mjs')).href);
  const mira = (oficio) => { const F = []; importeSinRecorte({ existsSync: (f) => fs.existsSync(path.join(R, f)), sinComent: (f) => (f === O ? oficio : fs.readFileSync(path.join(R, f), 'utf8')), falla: (_g, f, _l, m) => { if (f === O) F.push(m); } }); return F; };
  const caso = (que, x) => { total++; if (x) bien++; console.log(`  ${x ? '✓' : '✗'} limpiarOficio: ${que}`); };
  caso('como está, pasa', mira(OFICIO).length === 0);
  for (const [a, b, dice] of [['if (suPrecio) tope(2_000_000, "El precio", "The price", p?.cents);', '', '«p?.cents»'], ['"The surcharge", s.sur);', '"The surcharge");', '«s.sur»'], ['tope(5_000_000, "El rango"', 'tope(9_000_000, "El rango"', 'límite 5000000'],
    ['if (pasados[0]) return { ok: false, ...pasados[0] };', '', 'antes de guardar'], ['mal ??= r.msg; return 0;', 'return 0;', 'antes de guardar'], ['p: din(o.p, 200000)', 'p: ent(o.p, 0, 200000)', 'recorta un importe']]) {
    if (!OFICIO.includes(a)) { caso(`no encontré «${a.slice(0, 50)}»`, false); continue; }
    caso(`«${a.slice(0, 40)}» → ${dice}`, mira(OFICIO.split(a).join(b)).some((m) => m.includes(dice)));
  }
  console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
})();
