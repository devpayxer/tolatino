// Al revés de cobroEnPantalla: se rompe cada regla de cómo se dice el cobro y el guardián tiene que fallar por ella; después todo queda como estaba.
// Solo textos (sin base). Lo que se ve de verdad: pruebas/e2e/cobro-en-pantalla.cjs. Uso: node pruebas/alreves/alrevesCobroEnPantalla.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cobroEnPantalla', C = 'apps/web/lib/como-se-pago.ts', A = 'apps/web/app/', VE = A + '(app)/viaje/[num]/ViajeEstado.tsx', AE = A + '(app)/apartado/[num]/ApartadoEstado.tsx', ME = A + '(app)/mercado/[num]/MercadoEstado.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [VE, 'const cajaK = x.k === "caja",', 'const mal = E2("Pagaste todo.", "You paid."), cajaK = x.k === "caja",', 'escribe a mano si se cobró o no'],
  [A + 'panel/ViajesPanel.tsx', 'rotuloPago(x.st, x.dicho, E2) ?? "—"', 'E2("Se cobraron", "Charged")', 'escribe a mano si se cobró o no'],
  [A + 'panel/Encargos.tsx', 'Se cobraron ${total}', 'Van ${total}', 'baja el número'],
  [C, 'if (q.e === "sin_saber") return', 'if (false) return', 'sale del cobro'],
  [C, 'if (q.e === "no_cobrado") return', 'if (false) return', 'sale del cobro'],
  [C, 'cobrado > 0 ? (falta > 0 ? "parte" : "cobrado")', 'cobrado > 0 ? "cobrado"', 'sale del cobro'],
  [VE, 'E2("LLEGASTE", "YOU ARRIVED"), cuando, (!x.tot && x.k !== "cotiza" ? E2("Fue gratis: no pagaste nada.", "It was free: you paid nothing.") : cobroL || conNegocio)', 'E2("LLEGASTE", "YOU ARRIVED"), cuando, conNegocio', 'el viaje terminado y la caja'],
  [AE, 'enLinea = x.pagado || x.ship;', 'enLinea = x.pagado;', 'nunca «Pagas en la caja»'],
  [AE, '`Arrives in ${x.dias} days`), cobroL("cobraron")]', '`Arrives in ${x.dias} days`), ""]', 'el envío de tienda dice el pago'],
  [ME, 'quedo.e !== "cobrado" ? dicePago(quedo, E2)', 'false ? ""', 'el mercado dice el pago'],
  [C, '["confirmed", "done"].includes(op) ? E2("cobro sin confirmar", "charge not confirmed")', 'false ? ""', 'aceptado y sin cobrar'],
  [A + 'panel/NocheReservas.tsx', 'rotuloPago(x.st, x.dicho, E2)', 'rotuloPago(x.st, x.pay, E2)', 'el panel dice el cobro con rotuloPago'],
  [A + '(app)/fiesta/[num]/FiestaEstado.tsx', 'rotuloPago(x.status, x.pago.st, E2)', '"RETENIDO"', 'la página dice el cobro con rotuloPago'],
  ['apps/web/lib/viajes.ts', 'dicho: pagoDicho(o.status, o.pay, o.codigo ?? null)', 'dicho: o.pay', 'el servidor manda el pago dicho'],
  [A + '(app)/pago/OtraTarjeta.tsx', 'dice={diceOtraTarjeta(monto, cobrado, E2)}', 'dice={diceOtraTarjeta(monto, 0, E2)}', 'dice lo que ya se cobró'],
  [A + '(app)/pago/OtraTarjeta.tsx', 'text-ink/70">{diceOtraTarjeta(monto, cobrado, E2)}</p>', 'text-ink/70">{diceOtraTarjeta(monto, 0, E2)}</p>', 'dice lo que ya se cobró'],
  [A + '(app)/mercado/[num]/page.tsx', 'cobrado={v.t.cobrado}', 'cobrado={0}', 'dice lo que ya se cobró'],
  ['apps/web/app/(app)/apartado/[num]/page.tsx', 'otraTarjeta={falta > 0}', 'otraTarjeta', 'solo si la página enseña dónde elegirla'],
  ['apps/web/app/panel/MercadoPanel.tsx', ': x.sinCobro ? x.noMas ?', ': false ? x.noMas ?', 'no se compara con lo retenido'],
  [ME, 'sinCobro ? diceEligeOtra(E2) : E2("Revísalo.', 'E2("Revísalo.', 'con la tarjeta caída no se promete el cobro'],
  [AE, '|| quedo.e === "no_cobrado" ? sinCobrarL : E2("TOTAL · SE COBRA AL ENVIARLO"', '? sinCobrarL : E2("TOTAL · SE COBRA AL ENVIARLO"', 'con la tarjeta caída no se promete el cobro'],
  [A + 'panel/Apartados.tsx', 'if (x.etapa !== "on_the_way" && x.sinCobro) {', 'if (false) {', 'no dice «se cobra al enviarlo»'],
  [A + 'panel/MercadoPanel.tsx', 'puedeCerrar(c) ? E2("Si no la pone, cancela', 'true ? E2("Si no la pone, cancela', 'solo a quien puede cancelar'],
  ['apps/web/lib/mercado.ts', "p.status = 'held' and p.failure_code in ${CAPTURA_TERMINAL_SQL})", "false)", 'no se recuerda que apruebe'],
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
