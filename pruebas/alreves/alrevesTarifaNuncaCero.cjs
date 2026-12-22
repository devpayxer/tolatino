// Prueba al revés de tarifaNuncaCero (22 dic, Citas · dinero D1; guardianes/fragmentos/tarifa-nunca-cero.mjs): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/tarifa-citas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tarifaNuncaCero', T = 'apps/web/lib/tarifa.ts', E = 'apps/web/lib/estimados.ts', P = 'apps/web/lib/citas-panel.ts';
const RATE_P = 'const rate = oficio ? await tarifaDe(db(), negocio, !soloLectura()) : 0;', RATE_E = 'const rate = await tarifaDe(c, negocio);';
const VIEJA = 'const rate = Number((await c.query<{ r: number }>(`select labor_rate_cents as r from trade_settings where business_id = $1`, [negocio])).rows[0]?.r ?? 0);';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [E, RATE_E, VIEJA, 'lee la tarifa por hora de trade_settings'], // la línea exacta del fallo real
  [E, RATE_E, VIEJA, 'con un 0 de reserva'],
  [E, RATE_E, VIEJA, 'mandarEstimado: la tarifa sale de tarifaDe'],
  [P, RATE_P, 'const rate = Number((await db().query(`select coalesce((select labor_rate_cents from trade_settings where business_id = $1), 0) as r`, [negocio])).rows[0].r);', 'con un 0 de reserva'], // la del panel
  [P, RATE_P, 'const rate = 0;', 'el detalle de la cita enseña la misma tarifa'],
  ['apps/web/lib/categoria.ts', "'tarifaCents', ts.labor_rate_cents)", "'tarifaCents', coalesce(ts.labor_rate_cents, 0))", 'con un 0 de reserva'], // también en los que pueden leerla
  [T, "return (await leer()) ?? TARIFA_FABRICA;", 'return (await leer()) ?? 0;', 'tarifaDe: sin fila la crea'],
  [T, "category_id in ('NEG-AUTO', 'NEG-HOGAR')", "category_id in ('NEG-AUTO')", 'asegurarTarifa: crea la fila'],
  [E, 'const rate = ya ? ya.r : await tarifaDe(c, negocio);', 'const rate = ya ? ya.r : 0;', 'pedirExtra: la tarifa sale'],
  [E, 'rate <= 0 && L.some((l) => l.horas > 0)', 'false && L.some((l) => l.horas > 0)', 'horas con tarifa 0'],
  ['apps/web/lib/oficios-texto.ts', 'export const TARIFA_FABRICA = 9500;', 'export const TARIFA_FABRICA = 9000;', 'la tarifa de fábrica es el default'],
  ['apps/web/app/(app)/publica/acciones.ts', 'await asegurarTarifa(c, slug);', '', 'queda con su tarifa por hora'],
  ['apps/web/lib/negocio-cambios.ts', 'await asegurarTarifa(c, x.id);', '', 'queda con su tarifa por hora'],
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
