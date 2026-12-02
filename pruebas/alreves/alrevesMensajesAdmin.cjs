// Prueba al revés de los guardianes mensajesAdminEnDosIdiomas y mensajesAdminTextosSueltos (30 nov): un mensaje de una acción del Super Admin que sale solo en español.
// Primera ronda (propiedad con nombre): literal suelto, plantilla con ${…}, ternario con un literal, `error:` y `err:`; segunda ronda (lo que no va en una propiedad):
// `return "…"` (literal, plantilla y ternario), `no("…")` (suelto y en un ternario), el éxito suelto en hacer(…, "…"), un cuerpo de flecha y un ayudante de error propio
// del archivo. Cada uno debe fallar con SU mensaje ([guardián]). Y controles que NO deben caer (un código en minúscula, un { es, en }, return "ok", un SQL dentro de
// una llamada y un ayudante con el par es/en). Se restaura siempre.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G1 = 'mensajesAdminEnDosIdiomas', G2 = 'mensajesAdminTextosSueltos';
const AC = 'apps/web/app/admin/acciones-conciliacion.ts', AN = 'apps/web/app/admin/acciones-negocios.ts', AM = 'apps/web/app/admin/acciones-comunidad.ts';
const CT = 'apps/web/app/admin/acciones-contenido.ts', GM = 'apps/web/app/admin/acciones-gam.ts';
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
  // Segunda ronda · [forma, archivo, texto a cambiar, defecto, debe caer, guardián]
  ['return con un literal', CT, 'return E2("Ya no está.", "It is no longer there.");', 'return "Ya no está.";', true, G2],
  ['return con una plantilla', CT, 'return E2("Ya no está.", "It is no longer there.");', 'return `Ya no está (${x.id}).`;', true, G2],
  ['return con un ternario', AM, 'return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");', 'return ocultar ? E2("Ya está oculta.", "It is already hidden.") : "Ya se ve.";', true, G2],
  ['no("…") con un literal', CT, 'no(E2("Tu rol no puede ocultar contenido.", "Your role can\'t hide content."))', 'no("Tu rol no puede ocultar contenido.")', true, G2],
  ['no(…) con un literal en un ternario', CT, 'no(E2("Tu rol no puede ocultar contenido.", "Your role can\'t hide content."))', 'no(!s ? "Sin sesión del equipo." : E2("Tu rol no puede ocultar contenido.", "Your role can\'t hide content."))', true, G2],
  ['el éxito suelto de hacer(…, "…")', AM, '}, ocultar ? E2("Publicación oculta. El autor ve el motivo.", "Post hidden. The author sees the reason.") : E2("La publicación se ve otra vez.", "The post shows again."));', '}, ocultar ? "Publicación oculta. El autor ve el motivo." : E2("La publicación se ve otra vez.", "The post shows again."));', true, G2],
  ['un cuerpo de flecha que es un literal', GM, 'async function quien(accion: "editar" | "aprobar" = "editar") {', 'const AVISO = () => "Algo salió mal aquí.";\nasync function quien(accion: "editar" | "aprobar" = "editar") {', true, G2],
  ['un ayudante de error propio del archivo', CT, 'const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });', 'const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });\nconst fallar = (m: string): ResAdm => ({ ok: false, mensaje: m });\nconst _p = fallar("Ese caso no existe.");', true, G2],
  ['control: return "ok" (una clave)', CT, 'return E2("Ya no está.", "It is no longer there.");', 'return "ok";', false, G2],
  ['control: un SQL dentro de una llamada', CT, 'return E2("Ya no está.", "It is no longer there.");', 'return await c.query("Select count(*) from tabla where a > 0");', false, G2],
  ['control: el ayudante con el par es/en', CT, 'no(E2("Tu rol no puede ocultar contenido.", "Your role can\'t hide content."))', 'no("Tu rol no puede ocultar contenido.", "Your role can\'t hide content.")', false, G2],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
let bien = 0;
for (const [forma, f, a, b, debeCaer, G = G1] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
