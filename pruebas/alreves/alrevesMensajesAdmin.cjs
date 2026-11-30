// Prueba al revés del guardián mensajesAdminEnDosIdiomas (30 nov): un mensaje de una acción del Super Admin que sale solo en español.
// Se siembran las formas con que se cuela (literal suelto, plantilla con ${…}, ternario con un literal, `error:` y `err:`); el guardián debe fallar con SU
// mensaje ([mensajesAdminEnDosIdiomas]). Y dos controles que NO deben caer (un código en minúscula y un { es, en } con los dos idiomas). Se restaura siempre.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'mensajesAdminEnDosIdiomas';
const AC = 'apps/web/app/admin/acciones-conciliacion.ts', AN = 'apps/web/app/admin/acciones-negocios.ts', AM = 'apps/web/app/admin/acciones-comunidad.ts';
const DIF = 'mensaje: E2("Esa diferencia no existe.", "That difference does not exist.")';
const casos = [
  // [forma, archivo, texto a cambiar, defecto, debe caer]
  ['literal suelto', AC, DIF, 'mensaje: "Esa diferencia no existe."', true],
  ['plantilla con ${…}', AC, 'mensaje: E2("Elige un día que ya terminó.", "Pick a day that has already ended.")', 'mensaje: `Elige un día que ya terminó (${d}).`', true],
  ['ternario con un literal', AC, 'mensaje: E2("Esa acción no existe.", "That action does not exist.")', 'mensaje: accion ? "Esa acción no existe." : E2("Esa acción no existe.", "That action does not exist.")', true],
  ['error: con literal', AN, 'error: E2("Ese negocio no existe.", "That business does not exist.")', 'error: "Ese negocio no existe."', true],
  ['err: con literal en un ternario', AM, 'err: ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.")', 'err: ocultar ? E2("Ya está oculto.", "It is already hidden.") : "Ya se ve."', true],
  ['control: un código en minúscula', AC, DIF, 'mensaje: "sin_texto_para_personas"', false],
  ['control: { es, en } con los dos idiomas', AC, DIF, 'msg: { es: "Esa diferencia no existe.", en: "That difference does not exist." }', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
let bien = 0;
for (const [forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
