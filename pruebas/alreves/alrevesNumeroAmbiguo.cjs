// Prueba al revés de numeroAmbiguo (23 dic, ADM-10; guardianes/fragmentos/numero-ambiguo.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). El módulo: pruebas/unidad/numero-escrito.cjs. En pantalla: pruebas/e2e/numero-ambiguo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'numeroAmbiguo', W = 'apps/web/', CFG = W + 'lib/config.ts', ADM = W + 'app/admin/', PAN = W + 'app/panel/', MOD = W + 'lib/numero-escrito.ts';
const BORRA = 'borrando la coma o el punto';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CFG, 'leerDinero(valorTxt) :', 'leerDinero(valorTxt.replace(/[,\\s]/g, "")) :', BORRA],
  [CFG, 'k.endsWith("_cents") ? leerDinero(valorTxt)', 'k.endsWith("_x") ? leerDinero(valorTxt)', 'cambiarConfig no lee el valor con numero-escrito'],
  [ADM + 'Configuracion.tsx', '"VALOR NUEVO (DÓLARES)"', '"VALOR NUEVO (CENTAVOS)"', 'no pide el dinero en dólares'],
  [ADM + 'Prohibidos.tsx', 'setMax(tecleo(v))', 'setMax(v.replace(/[^0-9.]/g, ""))', BORRA],
  [ADM + 'acciones-planes.ts', 'export async function planExtender(', 'const x = (d: string) => Number(d.replace(",", "."));\nexport async function planExtender(', BORRA],
  [PAN + 'acciones-menu.ts', 'const cents = centavosDe(p?.price, 0)', 'const cents = parseFloat(String(p?.price)) * 100', 'lee «12,50» como 12'],
  [PAN + 'Autos.tsx', 'const p = tecleo(v);', 'const p = v.split(",").join("");', 'parte y une un número'],
  [PAN + 'ViajesPanel.tsx', 'malEscrito(E2, monto, leerDolares)', 'undefined', 'una caja de dinero no dice al lado'],
  [PAN + 'Inmuebles.tsx', 'set({ zip: v.replace(', 'set({ zip: String(v).replace(', 'revísala'],
  [MOD, 'if (x.includes(",") && !miles) return no(F.coma);', '', 'quita comas sin mirar que sean de miles'],
  [MOD, '[^\\d.,$+\\-−\\s]', '[^\\d.$+\\-−\\s]', 'tecleo() no deja la coma'],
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
