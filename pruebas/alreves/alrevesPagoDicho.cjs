// Prueba al revés del guardián pagoDichoComoFue (23 dic, A-2: cómo se pagó sale del cobro; «Ordenar» solo donde se puede pedir).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([pagoDichoComoFue]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pagoDichoComoFue';
const C = 'apps/web/lib/como-se-pago.ts', MC = 'apps/web/lib/mi-cuenta.ts', AP = 'apps/web/lib/apartados.ts', PC = 'apps/web/app/(app)/cuenta/pedidos/Pedidos.tsx';
const PA = 'apps/web/app/panel/Apartados.tsx', TS = 'apps/web/lib/tarjetas.ts', TA = 'apps/web/lib/tarjeta.ts', AY = 'docs/ayuda/apartar-productos.md', ES = 'apps/web/app/(app)/n/[id]/apartar/Apartar.tsx';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) Del cobro, no del estado.
  [MC, 'o.pay_mode as pm, ${COBRO_SQL} as cobro', 'o.pay_mode as pm, null as cobro', 'la lista de pedidos del cliente lee el cobro'],
  [AP, "o.pay_mode as pm, ${COBRO_SQL} as cobro", "o.pay_mode as pm, null as cobro", 'los apartados (cliente'],
  [PC, 'vs: comoSePago({ c: o.cobro,', 'vs: o.st === "hecho" ? E2("PAGADO", "PAID") : comoSePago({ c: o.cobro,', 'cómo se pagó sale de comoSePago'],
  [PC, 'vs: comoSePago({ c: o.cobro,', 'vs: cx ? E2("NO SE COBRÓ", "NOT CHARGED") : comoSePago({ c: o.cobro,', 'cómo se pagó sale de comoSePago'],
  [PA, 'if (!muerto && k.cob > 0 && !k.dev && !k.camino) return', 'if (!muerto && x.st === "done") return', 'según el cobro'],
  [PA, 'x.pagado && x.cobro.ret > 0 ? E2("PAGO RETENIDO"', 'x.pagado ? E2("PAGO RETENIDO"', 'según el cobro'],
  // (b) Devuelto y en camino.
  [C, 'if (c.dev >= c.cob) return', 'if (c.dev > 0) return', '«DEVUELTO» solo con'],
  [C, '    if (c.camino > 0) return E2("DEVOLUCIÓN EN CAMINO", "REFUND ON ITS WAY");\n', '', '«DEVUELTO» solo con'],
  [C, "r.status = 'pending'), 0)::int", "r.status = 'done'), 0)::int", '«en camino» son las devoluciones pendientes'],
  // (c) Con quién pide declarado.
  [AP, 'return (await txAcceso({ negocio }, (t) => t.query<ApartadoFila>(', 'return (await db().query<ApartadoFila>(', 'dentro de txAcceso o qAcceso'],
  [MC, 'txAcceso({ usuario: userId }, (t) => t.query<MiPedido>(', 'db().query<MiPedido>(', 'dentro de txAcceso o qAcceso'],
  // (d) La promesa.
  [AY, 'Pagas en la caja. La tienda suma el impuesto', 'El precio que ves es el que pagas en la caja. La tienda suma el impuesto', 'vuelve «El precio que ves'],
  [ES, 'export function', 'const _p = "The price you see is the price you pay at the register.";\nexport function', 'vuelve «El precio que ves'],
  // (e) «Ordenar».
  [TS, 'piden.has(b.id)', 'true', 'pasa por recibenPedidos'],
  [TA, 'return pide ? ordenar : { label: E2("Ver menú"', 'return ordenar || { label: E2("Ver menú"', 'no dice «Ordenar»'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
