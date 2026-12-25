// Prueba al revés de numeroAmbiguo (23 dic, ADM-10; guardianes/fragmentos/numero-ambiguo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). El módulo: pruebas/unidad/numero-escrito.cjs. En pantalla: pruebas/e2e/numero-ambiguo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'numeroAmbiguo', W = 'apps/web/', CFG = W + 'lib/config.ts', ADM = W + 'app/admin/', PAN = W + 'app/panel/', MOD = W + 'lib/dinero-comun.ts', PAGAR = W + 'app/(app)/n/[id]/pagar/Pagar.tsx';
const BORRA = 'borrando la coma o el punto';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]. El texto del módulo se busca entre los que no son comentario.
const casos = [
  [CFG, 'leerDinero(valorTxt) :', 'leerDinero(valorTxt.replace(/[,\\s]/g, "")) :', BORRA],
  [CFG, 'k.endsWith("_cents") ? leerDinero(valorTxt)', 'k.endsWith("_x") ? leerDinero(valorTxt)', 'cambiarConfig no lee el valor con dinero-comun'],
  [ADM + 'Configuracion.tsx', '"VALOR NUEVO (DÓLARES)"', '"VALOR NUEVO (CENTAVOS)"', 'no pide el dinero en dólares'],
  [ADM + 'Prohibidos.tsx', 'onChange: (v: string) => setMax(v)', 'onChange: (v: string) => setMax(v.replace(/[^0-9.]/g, ""))', BORRA],
  [ADM + 'acciones-planes.ts', 'export async function planExtender(', 'const x = (d: string) => Number(d.replace(",", "."));\nexport async function planExtender(', BORRA],
  [PAN + 'acciones-menu.ts', 'const leido = leerDinero(p?.price, LIM_NUM.plato),', 'const malo = parseFloat(String(p?.price)), leido = leerDinero(p?.price, LIM_NUM.plato),', 'lee «12,50» como 12'],
  [PAN + 'Autos.tsx', 'onChange: (v) => setC({ price: v })', 'onChange: (v) => setC({ price: v.split(",").join("") })', 'parte y une un número'],
  [PAN + 'ViajesPanel.tsx', 'out.push(cajaDinero(E2, { k: E2("PRECIO CERRADO', 'out.push({ type: "field", k: "X", val: monto, pre: "$", onChange: () => undefined }, cajaDinero(E2, { k: E2("PRECIO CERRADO', 'una caja de dinero o de decimales a mano'],
  [PAN + 'Inmuebles.tsx', 'set({ zip: v.replace(', 'set({ zip: String(v).replace(', 'revísala'],
  // fuera del panel: la app del cliente
  [PAGAR, 'onChange: setTipAmt', 'onChange: (v: string) => setTipAmt(v.replace(/[^0-9.]/g, ""))', 'borra o cambia la coma de un número'],
  [PAGAR, 'leerDinero(t, LIM_NUM.propina)', 'leerDinero(t)', 'la propina no se lee igual'],
  [PAGAR, 'const leePropina =', 'const otra = Number(tipAmt); const leePropina =', 'otro lector de dinero en una pantalla'],
  [W + 'lib/pedir.ts', 'leerDinero(p.propina.texto, LIM_NUM.propina)', 'leerDinero(p.propina.texto)', 'la propina no se lee igual'],
  [W + 'lib/evt.ts', 'const preciosDe =', 'const enDolares = (x: unknown) => Math.round(Number(x) * 100);\nconst preciosDe =', 'pasa dólares a centavos con Number'],
  [PAN + 'acciones-menu.ts', 'const leido = leerDinero(p?.price, LIM_NUM.plato),', 'const rec = Math.min(1000000, centavosDe(p?.price)), leido = leerDinero(p?.price, LIM_NUM.plato),', 'recorta en silencio'],
  [W + 'lib/evt.ts', 'pide = pideConfirmar(', 'pide = noPide(', 'sin confirmar un cambio de diez veces o más'],
  [W + 'app/(app)/eventos/publicar/acciones.ts', 'typeof x.precio !== "string"', 'x.precio == null', 'acepta el monto en la forma vieja'],
  [W + 'lib/pedir.ts', 'typeof p.propina.texto !== "string" &&', 'false &&', 'acepta el monto en la forma vieja'],
  [PAN + 'acciones-servicios.ts', 'campo: `opcion:${i}:${j}`', 'campo: `x:${i}:${j}`', 'las opciones cambian su precio sin confirmar'],
  [W + 'lib/repartidor-terminos.ts', '!era ? null : pideConfirmar(', '!era ? null : noPide(', 'sin confirmar un cambio de diez veces o más'],
  [ADM + 'acciones-confianza.ts', 'const pide = pideConfirmar(', 'const pide = noPide(', 'sin confirmar un cambio de diez veces o más'],
  [PAN + 'Menu.tsx', '@/lib/dinero-comun', '@/lib/numero-escrito', 'importa numero-escrito'],
  [PAN + 'Inmuebles.tsx', '@/lib/dinero-comun', '@/lib/numero-escrito', 'importa numero-escrito'],
  [PAN + 'Inmuebles.tsx', 'out.push(cajaDinero(E2, { k: E2("DEPÓSITO"', 'out.push({ type: "field", k: "X", val: d.dep, pre: "$", onChange: () => undefined }, cajaDinero(E2, { k: E2("DEPÓSITO"', 'una caja de dinero o de decimales a mano'],
  [W + 'lib/combo-grupos.ts', 'max: EXTRA_MAX / 100', 'max: EXTRA_MAX', 'va en centavos y el lector lo toma en dólares'],
  [PAN + 'CartaFoto.tsx', 'val: p.precio, ...LIM_NUM.carta,', 'val: p.precio, max: PRECIO_MAX,', 'va en centavos y el lector lo toma en dólares'],
  // el módulo
  [MOD, 'return MILES.test(a) && !a.includes(ult) ?', 'return !a.includes(ult) ?', 'quita comas sin mirar que sean de miles'],
  [MOD, 'return dec < 3 && puedeMiles ? pregunta(x, a, d) :', 'return false ? pregunta(x, a, d) :', '«1.250» se adivina'],
  [MOD, '[^\\d.,$+\\-−\\s]', '[^\\d.$+\\-−\\s]', 'tecleo() no deja la coma'],
  [MOD, 'ahora >= antes * 10', 'ahora > antes * 10', 'desde diez veces exactas'],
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
