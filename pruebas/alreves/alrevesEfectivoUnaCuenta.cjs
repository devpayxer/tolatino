// Prueba al revés del guardián efectivoUnaCuenta (JW, 24 dic): se inyecta el defecto, el guardián falla con SU mensaje y se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'efectivoUnaCuenta', L = 'apps/web/lib/', RC = L + 'reparto-comun.ts', RP = L + 'repartidor.ts';
const casos = [
  [RC, 'Math.max(0, total - propina)', 'Math.max(0, total)', 'lo que falta sale primero de la propina'],
  [RC, 'negocio = Math.min(recibido, suyo)', 'negocio = Math.max(0, recibido - propina)', 'lo que falta sale primero de la propina'],
  [RC, '`greatest(0, ${totalPagaSql(a)} - ${a}.tip_cents)`', '`greatest(0, ${totalPagaSql(a)})`', 'la gemela en SQL'],
  [RP, "cash_collected_cents = case when pay_mode = 'entrega' then $2::int end", "cash_collected_cents = case when pay_mode = 'entrega' then total_cents end", 'guarda lo que el cliente dio'],
  [RC, ' || n < 0', '', 'negativo'],
  [RP, 'sum(${negocioDeSql("k.dado")})::int as efectivo, sum', 'sum(o.cash_collected_cents)::int as efectivo, sum', 'suma lo cobrado entero'],
  [L + 'repartidor-ganancias.ts', 'sum(${propinaRealSql()})', 'sum(o.tip_cents)', 'no usa la cuenta del efectivo'],
  ['apps/web/app/repartidor/Repartidor.tsx', 'repartirEfectivo(dado, x.efectivo!, x.propina)', '{ negocio: x.efectivo! - x.propina, propina: x.propina, falta: 0 }', 'la pantalla de cobro separa'],
  [L + 'pedidos.ts', 'e.kind === "delivered" && !pago && e.note ? e.note', 'e.kind === "nunca" && e.note ? e.note', 'el historial del pedido'],
  [RP, 'avisarNegocio(f.negocio, "biz_dlv_falta"', 'avisarNegocio(f.negocio, "biz_dlv_otra"', 'se le avisa con el n'],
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
