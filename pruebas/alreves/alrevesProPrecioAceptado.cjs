// Prueba al revés del guardián proPrecioAceptado (24 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'proPrecioAceptado', S = 'apps/web/lib/suscripcion.ts', PN = 'apps/web/app/panel/Panel.tsx';
const casos = [
  [S, 'price_cents ?? hoy;\n  if (hoy <= ok) return hoy;', 'price_cents ?? hoy;\n  if (hoy >= ok) return hoy;'],
  [S, 'Date.parse(s.price_next_from) <= desde ? Math.min(hoy, ', 'true ? Math.min(hoy, '],
  [S, 'const monto = porCobrar(s, desde), base', 'const monto = precio(s.cycle), base'],
  [S, 'if (Date.parse(dia) < plazo) return false;', ''],
  [S, 'price_next_from = least(now() + make_interval(days => $3::int), $6::timestamptz)', 'price_next_from = now()'],
  [S, `and payer_user_id = $4::uuid and price_cents = $5 and price_next_cents is null\``, 'and payer_user_id = $4::uuid`'],
  ['apps/web/lib/plan.ts', 'AVISO_SUBIDA_DIAS = 30', 'AVISO_SUBIDA_DIAS = 3'],
  [S, '    if (!v.vale) return { ok: false, msg: v.msg };\n', ''],
  [S, `if (s?.status !== "active" && s?.status !== "canceling"`, `if (s?.status !== "trial" && s?.status !== "active" && s?.status !== "canceling"`],
  [S, 'set card_pm = $2, ${SIN_AVISAR}, payer_user_id', 'set card_pm = $2, payer_user_id'],
  [S, `case when status = 'trial' then 'card' else trial_choice end, \${PRECIO_COBRADO}`, `case when status = 'trial' then 'card' else trial_choice end`],
  [S, '  if (s.status === "past_due") return freeConFallido(negocio, userId, alGuardar);\n', ''],
  [S, 'sent_at is null and amount_cents > $2::int', 'sent_at is null and amount_cents < 0 and $2::int > 0'],
  [S, 'sent_at is not null and amount_cents > $2::int limit 1', 'sent_at is not null and false limit 1'],
  [PN, 'planSeguir(d.id, t.pm, ciclo, hojaCents)', 'planSeguir(d.id, t.pm, ciclo, 1e9)'],
  ['apps/web/lib/barrido.ts', '        ["proSube", async () => (await import("./suscripcion")).avisarSubidasPro()],\n', ''],
  ['packages/db/migrations/1001_pro_precio_aceptado.sql', 'alter column price_cents drop default, ', ''],
];
let bien = 0;
const corre = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) || 'SE CAYÓ'; } };
if (corre()) { console.log('✗ el guardián ya está rojo sin tocar nada'); process.exit(1); }
for (const [f, a, b] of casos) {
  const r = `${R}/${f}`, o = fs.readFileSync(r, 'utf8');
  if (!o.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(r, o.replace(a, () => b)); let m; try { m = corre(); } finally { fs.writeFileSync(r, o); }
  const si = m.trim().startsWith(`[${G}]`); if (si) bien++;
  console.log(`  ${si ? '✓' : '✗'} ${f.split('/').pop()}: ${a.slice(0, 50).replace(/\n/g, ' ')} → ${m.trim().slice(0, 170)}`);
}
console.log(`\n${bien}/${casos.length} al revés`);
require('../lib/alreves-fin.cjs')(R, { heredar: true });
if (bien !== casos.length) process.exit(1);
