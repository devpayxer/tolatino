// Prueba al revés del guardián techoFree (S-43, 24 dic): se inyecta el defecto, el guardián falla con SU mensaje y se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'techoFree', M = 'packages/db/migrations/0862_techo_free_solo_tomados.sql', P = 'apps/web/lib/pedir.ts', CI = 'apps/web/lib/citas.ts', PE = 'apps/web/lib/pedidos.ts';
const casos = [
  [M, "new.status = 'declined' or (new.status in ('expired', 'cancelled')", "new.status in ('declined', 'expired') or (new.status in ('cancelled')", 'no cuentan para el techo Free'],
  [M, " or (new.status in ('expired', 'cancelled') and new.confirmed_at is null)", '', 'no cuentan para el techo Free'],
  [M, 'new.free_quota_month := null;', 'null;', 'no cuentan para el techo Free'],
  [P, "and kind <> 'table' and free_quota_month = $2) as usados`", "and kind <> 'table' and to_char(sent_at, 'YYYY-MM') = $2) as usados`", 'sin free_quota_month'],
  [CI, "and kind <> 'table' and free_quota_month = $2) as usados`", "and kind <> 'table' and to_char(sent_at, 'YYYY-MM') = $2) as usados`", 'sin free_quota_month'],
  [PE, "`update operations set status = case when alergia_espera(id)", "`update operations set free_quota_month = '2026-12', status = case when alergia_espera(id)", 'vuelve a poner el mes'],
  ['apps/web/lib/citas-flujo.ts', "details = details || jsonb_strip_nulls(jsonb_build_object('qmes', free_quota_month)), free_quota_month = null", 'free_quota_month = null', 'vuelve a poner el mes'],
  ['apps/web/lib/total-escrito.ts', "coalesce(free_quota_month, details->>'qmes')", "to_char(now(), 'YYYY-MM')", 'vuelve a poner el mes'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
