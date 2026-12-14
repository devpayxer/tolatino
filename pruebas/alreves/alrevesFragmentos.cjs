// Prueba al revés de cargarFragmentos (14 dic, VELOCIDAD paso 3): guardianes/run.mjs engancha solo cada guardianes/fragmentos/*.mjs, y un fragmento
// mal hecho para TODOS los guardianes (código 2, renglón «[fragmentos] <archivo>: <motivo>»), con o sin --solo: nunca se salta en silencio.
// Cada caso deja un fragmento de mentira en guardianes/fragmentos/ (o aparta uno de verdad), corre «node guardianes/run.mjs --solo huecosEnPrivado»
// (el más corto: el cargador corre antes que cualquier guardián) y tiene que salir SU motivo, y solo ese; después se deshace y vuelve a quedar limpio.
// El último caso es el derecho: un fragmento bien hecho y nuevo corre con --solo <su nombre> sin tocar run.mjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'fragmentos', D = path.join(R, 'guardianes', 'fragmentos');
const ORDEN = 'node guardianes/run.mjs --solo huecosEnPrivado';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// El fragmento de mentira va al final del orden por nombre de archivo (zz-…): los de verdad cargan antes que él.
const F = 'zz-alreves-fragmento.mjs', NOM = 'zzAlrevesFragmento';
const DATOS = (cuerpo) => `// Fragmento de mentira de pruebas/alreves/alrevesFragmentos.cjs: si lo ves, una corrida se cortó; bórralo.\n${cuerpo}\n`;
// [qué defecto, archivo, contenido (null = apartar ese archivo de verdad), motivo que tiene que salir]
const casos = [
  ['un fragmento sin ninguna función exportada', F, DATOS(`export const NOMBRE = "${NOM}";\nconst sinExportar = () => {};`), 'no exporta ninguna función'],
  ['la función exportada con otro nombre', F, DATOS(`export const NOMBRE = "${NOM}";\nexport function otroNombre({ falla }) { falla("${NOM}", "x", 0, "y"); }`), `exporta la función «otroNombre» y su NOMBRE es «${NOM}»`],
  ['dos funciones exportadas', F, DATOS(`export const NOMBRE = "${NOM}";\nexport function ${NOM}() {}\nexport const ayudante = () => 1;`), 'exporta 2 funciones'],
  ['sin NOMBRE', F, DATOS(`export function ${NOM}() {}`), 'no exporta NOMBRE'],
  ['un nombre que ya es un método de run.mjs', F, DATOS('export const NOMBRE = "guardianNombreUnico";\nexport function guardianNombreUnico() {}'), 'el guardián «guardianNombreUnico» ya es un método de guardianes/run.mjs'],
  ['un nombre que ya da otro fragmento', F, DATOS('export const NOMBRE = "pruebasFirmes";\nexport function pruebasFirmes() {}'), 'el guardián «pruebasFirmes» ya lo da guardianes/fragmentos/pruebas-firmes.mjs'],
  ['un fragmento que no carga', F, DATOS(`export const NOMBRE = "${NOM}";\nexport function ${NOM}( {`), 'no carga'],
  ['un fragmento del orden de siempre, borrado', 'alcohol-ramp.mjs', null, 'falta el fragmento del guardián «alcoholRamp»'],
];
const correr = (orden = ORDEN) => {
  try { execSync(orden, { cwd: R, stdio: 'pipe' }); return { codigo: 0, lineas: [] }; }
  catch (e) {
    const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`));
    return { codigo: e.status, lineas: l.length ? l : [`[reventó] ${String(e.stderr || e.message).trim().slice(0, 200)}`] };
  }
};
// Si matan la prueba a mitad de un caso, el árbol vuelve a como estaba (el de mentira se borra, el apartado vuelve).
let pendiente = null;
const deshacer = () => {
  if (!pendiente) return;
  const [ruta, orig] = pendiente;
  if (orig === null) { try { fs.unlinkSync(ruta); } catch { /* ya no está */ } } else fs.writeFileSync(ruta, orig);
  pendiente = null;
};
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { deshacer(); process.exit(1); });
const t0 = Date.now();
console.log(`al revés de ${G} (run.mjs engancha solo guardianes/fragmentos/*.mjs y un fragmento mal hecho para todos los guardianes) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.codigo !== 0) { console.log(`  ✗ los guardianes ya fallan ANTES de meter defectos: ${limpio0.lineas[0].trim().slice(0, 200)}`); process.exit(1); }
if (fs.existsSync(path.join(D, F))) { console.log(`  ✗ guardianes/fragmentos/${F} ya existe (una corrida anterior se cortó): bórralo y repite`); process.exit(1); }
for (const [que, archivo, contenido, motivo] of casos) {
  const ruta = path.join(D, archivo);
  if (contenido === null && !fs.existsSync(ruta)) { total++; console.log(`  ✗ «${que}»: no existe guardianes/fragmentos/${archivo} (¿cambió de nombre?)`); continue; }
  let r;
  if (contenido === null) { const orig = fs.readFileSync(ruta, 'utf8'); pendiente = [ruta, orig]; fs.unlinkSync(ruta); }
  else { pendiente = [ruta, null]; fs.writeFileSync(ruta, contenido); }
  try { r = correr(); } finally { deshacer(); }
  const despues = correr();
  const l = r.lineas.find((x) => x.includes(motivo)), otros = r.lineas.filter((x) => !x.includes(motivo));
  caso(r.codigo === 2 && !!l && !otros.length && despues.codigo === 0, `${G} al revés (${que})`,
    r.codigo !== 2 ? `salió con ${r.codigo} (esperaba 2)${r.lineas[0] ? ': ' + r.lineas[0].trim().slice(0, 160) : ''}`
      : !l ? 'otro motivo: ' + (r.lineas[0] ?? '').trim().slice(0, 160)
        : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
          : despues.codigo !== 0 ? 'al deshacer sigue rojo: ' + (despues.lineas[0] ?? '').trim().slice(0, 160) : l.trim().slice(0, 200));
}
// El derecho: un fragmento nuevo y bien hecho se engancha solo y corre con --solo su nombre (aquí, uno que siempre falla con su renglón).
{
  const ruta = path.join(D, F);
  pendiente = [ruta, null];
  fs.writeFileSync(ruta, DATOS(`export const NOMBRE = "${NOM}";\nexport function ${NOM}({ falla, readFileSync, archivos }) { falla("${NOM}", "guardianes/fragmentos/${F}", 0, \`fragmento nuevo enganchado solo (\${archivos.length > 0 && typeof readFileSync === "function" ? "con" : "SIN"} sus dependencias)\`); }`));
  let salida = '', codigo = 0;
  try { execSync(`node guardianes/run.mjs --solo ${NOM}`, { cwd: R, stdio: 'pipe' }); } catch (e) { codigo = e.status; salida = String(e.stderr); } finally { deshacer(); }
  const despues = correr();
  caso(codigo === 1 && /\[zzAlrevesFragmento\] [^\n]*fragmento nuevo enganchado solo \(con sus dependencias\)/.test(salida) && despues.codigo === 0,
    `${G} (un fragmento nuevo y bien hecho corre con --solo ${NOM} sin tocar run.mjs)`, codigo === 1 ? 'su renglón salió con sus dependencias' : `salió con ${codigo}: ${salida.trim().split('\n')[0]?.slice(0, 160) ?? ''}`);
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} casos · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(bien === total && limpio ? 0 : 1);
