// Prueba al revés de driveConsentimiento (9dd-7 · plan doordash-drive.md §2.6, TCPA): con la regla de DoorDash Drive, el pedido exige avisosDrive === true
// ANTES de retener la tarjeta y lo anota (details.avisosDrive.aceptoEn), en crearPedido (lib/pedir.ts) y crearPedidoMercado (lib/mercado.ts); ninguna
// pantalla manda «avisosDrive: true» fijo y el pago manda lo que la persona marcó. Cada caso mete el defecto y el guardián tiene que fallar con SU
// mensaje; después se restaura y los guardianes quedan limpios. De punta a punta: ped9dd7 (la acción del servidor sin el consentimiento).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'driveConsentimiento';
const PE = 'apps/web/lib/pedir.ts', ME = 'apps/web/lib/mercado.ts', PAG = 'apps/web/app/(app)/n/[id]/pagar/Pagar.tsx';
const EXIGE_PE = '    if (RD && p.avisosDrive !== true) { await c.query("rollback"); return no("Para que DoorDash pueda llevarlo, acepta recibir sus avisos de entrega.", "So DoorDash can deliver it, accept its delivery messages.", { avisosDrive: true }); }\n';
const EXIGE_ME = '    if (RD && p.avisosDrive !== true) { await c.query("rollback"); return no("Para que DoorDash pueda llevarlo, acepta recibir sus avisos de entrega.", "So DoorDash can deliver it, accept its delivery messages."); }\n';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto, reemplazo, mensaje esperado]. Un reemplazo función recibe el archivo entero (para mover una línea).
const mover = (linea, antesDe) => (t) => t.replace(linea, '').replace(antesDe, (x) => x + linea);
const casos = [
  [PE, EXIGE_PE, '', 'crearPedido: con la regla de Drive exige avisosDrive === true'],
  [PE, EXIGE_PE, EXIGE_PE.replace('p.avisosDrive !== true', '!p.avisosDrive'), 'crearPedido: con la regla de Drive exige avisosDrive === true'],
  [PE, EXIGE_PE, mover(EXIGE_PE, /ret = await retenerPedido\([^\n]*\n/), 'crearPedido: el consentimiento de avisos de DoorDash se exige ANTES de retener la tarjeta'],
  [PE, '          ...(RD ? { avisosDrive: { aceptoEn: new Date().toISOString() } } : {}),\n', '', 'crearPedido: el pedido anota el consentimiento'],
  [ME, EXIGE_ME, '', 'crearPedidoMercado: con la regla de Drive exige avisosDrive === true'],
  [ME, EXIGE_ME, mover(EXIGE_ME, /ret = await retenerPedido\([^\n]*\n/), 'crearPedidoMercado: el consentimiento de avisos de DoorDash se exige ANTES de retener la tarjeta'],
  [ME, ', ...(RD ? { avisosDrive: { aceptoEn: new Date().toISOString() } } : {})', '', 'crearPedidoMercado: el pedido anota el consentimiento'],
  [PAG, '...(OD ? { avisosDrive: avisosDD } : {})', '...(OD ? { avisosDrive: true } : {})', 'manda «avisosDrive: true» fijo'],
  [PAG, 'if (OD && !avisosDD) {', 'if (OD && false) {', 'sin marcar los avisos de DoorDash, el pago no envía'],
  // Un tercer flujo que decide Drive y retiene sin estar en la lista.
  ['apps/web/lib/drive-alreves-flujo.ts', null, 'import { pedidoParaDrive } from "./drive-dinero-calculo";\nimport { retenerPedido } from "./cobros";\nexport const x = [pedidoParaDrive, retenerPedido];\nexport async function f() { pedidoParaDrive(null as never, 0, 0, true); await retenerPedido(null as never, null as never); }\n',
    'decide DoorDash Drive y retiene la tarjeta: va en la lista de driveConsentimiento'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${f} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(f));
    caso(!!l, `${G} al revés (un archivo nuevo: ${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  const nuevo = typeof b === 'function' ? b(orig) : orig.replace(a, () => b);
  if (nuevo === orig) { total++; console.log(`  ✗ el defecto no cambió ${f}: ${msg}`); continue; }
  fs.writeFileSync(ruta, nuevo);
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
