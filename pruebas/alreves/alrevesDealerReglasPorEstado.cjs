// Prueba al revés del guardián dealerReglasPorEstado (24 dic, Va-1f: el tope del cargo y la tasa máxima son datos de cada estado; sin dato, ni cargo ni pago).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([dealerReglasPorEstado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'dealerReglasPorEstado', A = 'apps/web/lib/autos.ts', E = 'apps/web/lib/dealer-estado.ts', D = 'apps/web/lib/admin-dealer-estado.ts', W = 'apps/web/app/admin/acciones-dealer-estado.ts', M = 'packages/db/migrations/1051_reglas_del_dealer_por_estado.sql';
const casos = [
  [A, 'Math.min(b.tope, b.suyo ?? b.tope)', 'b.tope'],
  [M, "else least((r->>'num')::int, (r->>'alt')::int) end", "else (r->>'alt')::int end"],
  [M, 'if new.doc_fee_cents > suyo then', 'if false then'],
  [M, 'on r.scope = ci.state and', 'on'],
  [M, 'and r.expires_on > (now() at time zone ci.timezone)::date\n', '\n'],
  [A, 'least(s.doc_fee_cents, coalesce(dealer_tope(s.city_id, $2), s.doc_fee_cents))', 's.doc_fee_cents'],
  [A, ' and not exists (select 1 from dealer_settings where business_id = $1) on conflict', ' on conflict'],
  [A, 'if (v > h.fee && !h.topeRegla) return', 'if (false) return'],
  [M, "and dealer_regla(ciudad, 'doc_fee') is null then", 'and false then'],
  [A, 'b.fee ?? (b.regla ? ', 'b.fee ?? (true ? '],
  [W, 'if (ya?.luego) return', 'if (false) return'],
  [E, 'if (!r) return null;', 'if (!r) return 3000;'],
  [E, 'hoy - anioCarro <= r.years ? r.num : r.alt', 'r.alt'],
  [A, 'max == null || apr > max ?', 'max != null && apr > max ?'],
  [A, 'planDe(h, p.otd, x.plan, x.year)', 'planDe(h, p.otd, x.plan, null)'],
  [A, 'if (pl && sinPago) return', 'if (false) return'],
  [A, ':${x.reglas ?? "-"}`', '`'],
  [A, 'puerta.otd, espera ? { off: true } : plan, year)', 'puerta.otd, plan, year)'],
  [A, "set status = 'hidden', waits_tax = true", 'set waits_tax = false'],
  [A, 'if (visibleCarro(st) && (await herramientaAutos(negocio, c))?.taxBp == null) return', 'if (false) return'],
  ['packages/db/migrations/1052_carro_en_borrador_sin_impuesto.sql', "check (not waits_tax or status = 'hidden')", 'check (true)'],
  ['apps/web/lib/autos-para-ti-comun.ts', 'casa ? propia : !r ? null :', 'casa || !r ? propia :'],
  ['apps/web/lib/autos-para-ti-comun.ts', ' || cambio > c.precio) return null', ') return null'],
  ['apps/web/lib/autos-para-ti.ts', 'r.scope = $2 and', ''],
  ['apps/web/lib/autos-para-ti.ts', '(cambio > 0 && !x.trade)', 'false'],
  ['apps/web/app/(app)/n/[id]/ParaTi.tsx', 'Es un estimado: el precio del anuncio no cambia.', 'Este es tu precio.'],
  [W, 's.role !== "admin"', 's.role === "x"'],
  [W, 'if (fuente.length < 3) return no(', 'if (false) return no('],
  [W, 'bajarAlTope(c, x.st)', 'bajarAlTope(c, "")'],
  [M, 'revoke update, delete on dealer_rules from tolatino_app;', ''],
  [D, 'else if (r.vieja)', 'else if (false)'],
  ['apps/web/lib/barrido.ts', '.avisarReglasDealer()', '.reglasDealerAdmin()'],
];
let bien = 0, total = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${l ? ' → ' + l.trim().slice(0, 170) : ''}`); if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
