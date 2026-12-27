// Prueba al revés de comisionQuedaUna (HGR-65, 27 dic; guardianes/fragmentos/comision-queda-una.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Contra las liquidaciones, al centavo: pruebas/e2e/comision-queda.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'comisionQuedaUna', L = 'apps/web/lib/', C = L + 'cobros.ts', Q = C, AD = L + 'admin-dinero.ts', TX = L + 'admin-tx.ts', PL = L + 'admin-planes.ts', BA = L + 'boletos-admin.ts', EP = L + 'evento-privado.ts', PE = 'apps/web/app/panel/EventoPrivado.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [Q, '${p}.fee_cents::bigint * (${p}.amount_cents - d.dev)', '${p}.fee_cents::bigint * (${p}.amount_cents - ${p}.refunded_cents)', 'un cobro de siempre'],
  [Q, "case when ${p}.status in ('released', 'failed') then 0 else ${p}.fee_cents", "case when false then 0 else ${p}.fee_cents", 'un cobro de siempre'],
  [Q, "e.neto, case when ${p}.status in ('released', 'failed') then 0 else", "e.neto, case when false then 0 else", 'un cobro de siempre'],
  [Q, '${p}.fee_cents - y.waived)', '${p}.fee_cents)', 'un cobro de boletos'],
  [Q, 'case when y.lost > 0 then 0 else least(', 'case when false then 0 else least(', 'un cobro de boletos'],
  [Q, 'left join lateral (${COBRO_BOLETOS(p)}) e on true', 'left join lateral (${COBRO_BOLETOS(p)}) e on false', 'un cobro de boletos'],
  [Q, "m.comision as com, m.cargos as ser", "m.comision + m.cargos as com, 0 as ser", 'una venta con fecha'],
  [Q, "where ${p}.transfer_group like 'fog-%'", "where false and ${p}.transfer_group like 'fog-%'", 'una venta con fecha'],
  [TX, 'coalesce(kq.com, 0)::int as comision', 'coalesce(py.fee_cents::bigint * (py.amount_cents - py.refunded_cents) / nullif(py.amount_cents, 0), 0)::int as comision', 'aquí se vuelve a calcular'],
  [PE, 'v: dinero(Math.max(0, x.pago.neto))', 'v: dinero(x.pago.monto - x.pago.comision * (x.pago.monto - x.pago.devuelto) / x.pago.monto)', 'aquí se vuelve a calcular'],
  [PE, 'v: dinero(Math.max(0, x.pago.neto))', 'v: dinero(x.pago.monto)', '«Te llega» es lo del negocio'],
  [BA, 'k.com + k.serv as comision', 'p.fee_cents as comision', 'se enseña como comisión la original'],
  [C, 'coalesce(sum(kt.com + kt.serv), 0)::int as comision', 'coalesce(sum(kt.com), 0)::int as comision', 'Cobros del panel'],
  [EP, 'select k.neto from payments p', 'select p.amount_cents as neto from payments p', 'lo que le llega de un evento privado'],
  [AD, "sum(k.com) filter (where status in ('captured', 'partially_refunded', 'refunded'))", "sum(k.com) filter (where status in ('captured', 'partially_refunded'))", 'la ficha del negocio'],
  [AD, 'sum(k.neto)::int as neto', 'sum(p.amount_cents - p.refunded_cents)::int as neto', 'la ficha del negocio'],
  [TX, "sum(kq.com), 0)::int from payments p cross join ${QUEDA(\"p\")} kq where p.status in ('captured', 'partially_refunded', 'refunded')", "sum(kq.com), 0)::int from payments p cross join ${QUEDA(\"p\")} kq where p.status in ('captured', 'partially_refunded')", 'Transacciones'],
  [PL, "and p.status in ('captured', 'partially_refunded', 'refunded')", "and p.status in ('captured', 'partially_refunded')", 'Ingresos'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
