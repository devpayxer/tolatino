// Prueba al revés del guardián lecturaQueSaleCorta (28 dic, 1470: lo que solo ve el sistema, leído como un negocio, sale vacío sin fallar).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'lecturaQueSaleCorta';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const M = 'packages/db/migrations/1470_ventas_del_dueno_de_hoy.sql';
const casos = [
  // La forma exacta del fallo que pasó, y sus vecinas: con otra tabla, como persona y dentro de una transacción.
  ['apps/web/lib/boletos.ts', "cross join evt_tramos_de_hoy($2) z cross join lateral evt_tramo_calc(d.id, z.tramo) q", "cross join lateral (select 0::bigint as t union all select o9.id from business_owner_changes o9 where o9.business_id = e.business_id) z cross join lateral evt_tramo_calc(d.id, z.t) q"],
  ['apps/web/lib/camion-panel.ts', "from camion_paradas", "from payout_holds"],
  ['apps/web/lib/camion.ts', "join camion_paradas p on p.id = q.parada_id join cities c on c.id = q.city_id where o.number", "join negocio_traspasos p on p.id = q.parada_id join cities c on c.id = q.city_id where o.number"],
  // Una tabla que solo ve la persona, leída como negocio, y al revés.
  ['apps/web/lib/camion-panel.ts', "from camion_paradas", "from payment_methods"],
  ['apps/web/lib/camion.ts', "join camion_paradas p on p.id = q.parada_id join cities c on c.id = q.city_id where o.number", "join stripe_accounts p on p.id = q.parada_id join cities c on c.id = q.city_id where o.number"],
  ['apps/web/lib/boletos.ts', "and e.business_id = $2 and ($3::bigint is null or d.id", "and ($3::bigint is null or d.id"],
  [M, "coalesce(acceso_negocio() = p_negocio, false)", "acceso_negocio() is not null"],
  [M, " and evt_tramo_de_hoy(p_negocio, z.t)", ""],
  [M, "language sql stable security definer", "language sql stable"],
  [M, "revoke execute on function evt_tramos_de_hoy(text) from public;", ""],
  [U('evt_tramo_de_hoy'), "security definer", "security invoker"],
  // Una tabla del sistema que se abre sin decirlo, o que deja de leerse.
  ['packages/db/migrations/0700_pausa_de_pagos_por_causa.sql', "create policy acceso on payout_holds to tolatino_app using ((select acceso_ve_todo()))", "create policy acceso on payout_holds to tolatino_app using (true)"],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replaceAll(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
