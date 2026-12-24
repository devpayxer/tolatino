// Prueba al revés de fusionSinDineroAtras (24 dic; guardianes/fragmentos/fusion-sin-dinero-atras.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/fusion-dinero.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fusionSinDineroAtras', D = 'apps/web/lib/datos/fusion-dinero.ts', F = 'apps/web/lib/datos/fusionar.ts', GU = 'guardianes/fragmentos/fusion-sin-dinero-atras.mjs';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [D, 'from driver_balances b where', 'from users b where', 'DINERO.saldo: ya no mira driver_balances'],
  [D, 'from driver_payouts y where', 'from users y where', 'DINERO.pago: ya no mira driver_payouts'],
  [D, 'from driver_adjust_requests a where', 'from users a where', 'DINERO.ajuste: ya no mira driver_adjust_requests'],
  [D, "then 'premio' end", "then 'nada' end", 'DINERO.premio: la fusión dejó de mirarlo'],
  [D, 'from mandao_recurrences m where', 'from users m where', 'DINERO.semanal: ya no mira mandao_recurrences'],
  [D, "then 'retencion' end", "then 'otra' end", 'DINERO.retencion: la fusión dejó de mirarlo'],
  [D, 'from leg_charge_refunds r join', 'from refunds r join', 'DINERO.devolucion: ya no mira leg_charge_refunds'],
  [D, 'from disputes d where', 'from users d where', 'DINERO.reclamo: ya no mira disputes'],
  [D, 'en: "A driver payout on its way to the bank: wait until it arrives."', 'en: ""', 'DINERO.pago: falta decir qué hacer'],
  [F, '  if (falta.length) return { ok: false', '  if (falta.length > 99) return { ok: false', 'fusionar mira el dinero con las cuentas bloqueadas'],
  [F, '...(await dineroAtras(c, desde))]', ']', 'la hoja de la fusión dice lo mismo'],
  ['apps/web/app/admin/ColasFusion.tsx', 'r.frena.map(', '[].map(', 'la hoja enseña cada cosa que falta'],
  [D, "where u.status = 'merged' and", 'where', 'la lista de Colas usa la misma lista'],
  [D, 'if (!s.puede("usr", "ver")) return [];', '', 'la lista de Colas es para quien ve cuentas'],
  ['apps/web/app/admin/Colas.tsx', '<FusionesConDinero ', '<Nada ', 'Colas enseña las cuentas ya fusionadas'],
  [GU, 'driver_terms: NEG,', '', 'driver_terms: guarda montos de una persona'],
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
