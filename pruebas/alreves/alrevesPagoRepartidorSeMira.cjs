// Al revés del guardián pagoRepartidorSeVuelveAMirar (Seguridad · S-114): cada defecto se inyecta, el guardián falla y se restaura; los marcados 'e2e' también hacen fallar
// pruebas/e2e/s114-pago-repartidor.cjs. Los de la base (MI) solo contra el guardián: la base ya está migrada.
// Uso: node pruebas/alreves/alrevesPagoRepartidorSeMira.cjs
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'pagoRepartidorSeVuelveAMirar', RD = 'apps/web/lib/repartidor-dinero.ts', F = 'apps/web/lib/repartidor-freno.ts', A = 'apps/web/lib/repartidor-admin.ts', MI = 'packages/db/migrations/1005_pagos_repartidor_en_revision.sql';
const casos = [
  [RD, 'if (mira?.freno) return pagoEnEspera(p, mira.freno);', '', 'S-114 (1)', 'e2e'],
  [RD, 'if (antes.freno) return pagoEnEspera(p, antes.freno);', '', 'S-114 (2)', 'e2e'],
  [RD, '\n        and not exists (select 1 from driver_pay_holds h where h.user_id = a.user_id and h.released_at is null)', '', 'S-114 (3)'],
  [RD, '  await terminarRevisiones(B);\n', '', 'S-114 (4)'],
  [RD, 'await cerrarRevision(c, s.id, userId, m, null, s.cities)', '0', 'S-114 (5)', 'e2e'],
  [F, 'await c.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [u]);\n    const freno', 'const freno', 'S-114 (6)'],
  [F, 'return freno ? { freno } :', 'return false ? { freno: freno! } :', 'S-114 (7)', 'e2e'],
  [F, 'alertarOReabrir("driver_hold", `repartidor:${p.u}`', 'alertarOReabrir("driver_hold", `otro:${p.u}`', 'S-114 (8)', 'e2e'],
  [F, 'if (h.vencida) await D', 'if (false) await D', 'S-114 (9)', 'e2e'],
  [A, 'que === "suspension_grave" || que === "baneo", kind', 'que === "baneo", kind', 'S-114 (10)', 'e2e'],
  [A, 'if (grave) await avisarRevision(uid)', 'if (false) await avisarRevision(uid)', 'S-114 (11)', 'e2e'],
  [A, 's.puede("tx", "aprobar") ? await cerrarRevision', 'true ? await cerrarRevision', 'S-114 (12)', 'e2e'],
  [RD, "status = 'created' and sent_at is null and transfer_id is null order by driver_payouts.id for update", "status = 'created' order by driver_payouts.id for update", 'S-114 (21)'],
  [MI, "case new.kind when 'baneo' then true when", 'case new.kind when', 'S-114 (13)'],
  [MI, 'perform 1 from driver_stripe_accounts a where a.user_id = new.user_id for update;', '', 'S-114 (14)'],
  [MI, 'where h.user_id = new.user_id and h.released_at is null) then', 'where false) then', 'S-114 (15)'],
  [MI, "a.payouts_paused) then 'pausa'", "false) then 'pausa'", 'S-114 (16)'],
  [MI, "h.user_id = u and h.released_at is null) then 'revision'", "false) then 'revision'", 'S-114 (17)'],
  [MI, "when driver_saldo(u) < driver_retenido(u) then 'disputa'", "when false then 'disputa'", 'S-114 (18)'],
  [MI, 'for each row when (new.grave) execute', 'for each row when (false) execute', 'S-114 (19)'],
  [MI, "interval '7 days'", "interval '70 days'", 'S-114 (20)'],
];
const guard = () => spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R }).status !== 0, prueba = () => spawnSync('node', ['pruebas/e2e/s114-pago-repartidor.cjs'], { cwd: R, env: process.env }).status !== 0;
let bien = 0;
for (const [f, a, b, que, e2e] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ ${que}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let g, p; try { g = guard(); p = e2e ? prueba() : true; } finally { fs.writeFileSync(ruta, orig); }
  if (g && p) bien++; console.log(`  ${g && p ? '✓' : '✗'} al revés (${que}): guardián ${g ? 'falla' : 'NO falla'}${e2e ? ` · prueba ${p ? 'falla' : 'NO falla'}` : ''}`);
}
const limpio = !guard() && !prueba();
console.log(`\n${bien}/${casos.length} defectos cazados · con el código restaurado: ${limpio ? 'limpio' : 'ROJO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
