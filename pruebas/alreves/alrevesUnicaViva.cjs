// Prueba al revés de unicaVivaSinApartar (3 dic, la clase de barr9t9b: parte 1/8 del CI, 23505). Una tabla con un índice único parcial de clave fija
// (store_secrets_una_viva: una llave viva por «kind») deja entrar una sola fila viva; una prueba que inserta la suya sin apartar la de otra prueba de
// su parte, sin clave al azar y sin «insertar solo si no hay otra», choca. Cada caso rompe una prueba real a propósito (quita de ella el modo de
// apartar la fila viva) y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'unicaVivaSinApartar';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// [archivo, texto a cambiar (todas las veces), con qué, mensaje que tiene que decir el guardián]
const casos = [
  // barr9t9b aparta la llave viva de otra prueba con «update store_secrets set retired_at…»: sin eso, su insert choca con la de push8c/app8a.
  ['pruebas/e2e/barr9t9b.cjs', 'update store_secrets set', 'update store_secrets_x set', 'inserta en store_secrets'],
  // avi9l retira al final las llaves que puso; sin ese update (ni delete) deja la viva para la prueba siguiente.
  ['pruebas/e2e/avi9l.cjs', 'update store_secrets set', 'update store_secrets_x set', 'inserta en store_secrets'],
  // avi9l pone sus números de la Compa solo si no hay otro activo («where not exists»): sin ese cuidado, inserta a ciegas en compa_channel_numbers.
  ['pruebas/e2e/avi9l.cjs', "where not exists (select 1 from compa_channel_numbers where address = '${dir}' and status = 'active')", '', 'inserta en compa_channel_numbers'],
  // La excepción de datos9d (una pasada ya cerrada) deja de hacer falta si el archivo ya no inserta en esa tabla: no se acumulan.
  ['pruebas/e2e/datos9d.cjs', 'insert into media_orphan_passes (', 'insert into media_orphan_passes_x (', 'ya no hace falta'],
];
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg) && x.includes(f));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
