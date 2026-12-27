// Prueba al revés del guardián citaSinPerderSeDevuelve (S-82, 24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'citaSinPerderSeDevuelve', S = 'apps/web/lib/citas-salidas.ts', CO = 'apps/web/lib/cobros.ts';
let bien = 0, total = 0;
const casos = [
  [S, " and o.details->>'perdio' = 'false')", ")", 'no perdía nada'],
  [S, "di.status <> 'won'", "di.status = 'lost'", 'con una disputa'],
  [S, "'no_atendio') or (${SIN_PERDER} and not", "'no_atendio') or (false and not", 'no elige la cancelada'],
  [S, " and p.amount_cents > coalesce(p.refunded_cents, 0)) z", ") z", 'solo lo que sigue cobrado'],
  [S, "r.status = 'pending' or split_part", "split_part", 'no se pide otra vez'],
  [S, "in (z.llave, z.llave || '-p' || z.pid)", "in (z.llave)", 'no se pide otra vez'],
  [S, "else 'cx-' || o.number end as llave", "else 'rep-' || o.number end as llave", 'la misma llave'],
  [S, "not exists (select 1 from refund_dues d where d.operation_id = z.id)", "true", 'no se anota dos veces'],
  [S, "case when z.dicho then now() end", "null", 'no se repite'],
  [S, 'await anotarDeAntes(numero);', '', 'no recoge las canceladas de antes'],
  ['apps/web/lib/barrido.ts', 'import("./devolucion-sola")).barrerDeudas()', 'import("./devolucion-sola")).dicho("")', 'nadie termina'],
  [CO, '(llave cx-${c.num}-p${c.id}). No devuelvas nada a mano mientras tanto', '(llave cx-${c.num}-p${c.id}). Devuélveselo.', 'devolver a mano'],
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
