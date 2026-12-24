// Prueba al revés del guardián citaSinPerderSeDevuelve (S-82, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaSinPerderSeDevuelve', S = 'apps/web/lib/citas-salidas.ts', CO = 'apps/web/lib/cobros.ts';
let bien = 0, total = 0;
const casos = [
  [S, " and o.details->>'perdio' = 'false')", ")", 'no perdía nada'],
  [S, "di.status <> 'won'", "di.status = 'lost'", 'con una disputa'],
  [S, "(o.cancel_reason in ('no_llego', 'negocio') or (${SIN_PERDER} and not", "(o.cancel_reason in ('no_llego', 'negocio') or (false and not", 'no elige la cancelada'],
  [S, "r.status = 'pending' or split_part", "split_part", 'no se pide otra vez'],
  [S, "r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = d.idem_key", "split_part(r.idem_key, '~fallida-', 1) = d.idem_key", 'no se pide otra vez'],
  [S, "di.payment_id = p.id and di.status <> 'won'", "di.payment_id = p.id and false", 'no sale por otro lado'],
  [S, 'await anotarDeAntes(numero);', '', 'no recoge las canceladas de antes'],
  [S, 'idem: `cx-${x.number}`', 'idem: `rep-${x.number}`', 'la misma llave'],
  [S, 'await repararCanceladas(a, numero);', '', 'no repara las canceladas'],
  [CO, 'No devuelvas nada a mano mientras tanto', 'Devuélveselo.', 'devolver a mano'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
