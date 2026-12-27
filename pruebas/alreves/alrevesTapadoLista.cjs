// Prueba al revés de tapadoUnaSolaLista (23 dic, S-76): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/tapar-formas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tapadoUnaSolaLista', T = 'apps/web/lib/compa/tapar.ts', P = 'pruebas/e2e/tapar-formas.cjs', M = 'packages/db/migrations/1237_texto_con_secretos_formas.sql';
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [G, T, 'tarjetas(enPalabras(base))', 'tarjetas(base)', 'deja pasar una forma de la lista'],
  [G, T, 'if (DICHO.test(a) || REFERENCIA.test(a) ||', 'if (', 'tapa de más'],
  [G, 'pruebas/lib/casos-tapado.cjs', "['mi social es uno dos tres cuatro cinco seis siete ocho nueve', 'siete'], ['my social is one two three four five six seven eight nine', 'seven'], ['mi seguro", "['mi seguro", 'la lista se encogió'],
  [G, P, 'where not texto_con_secretos(x)', 'where false', 'ya no pasa la lista entera por la base'],
  [G, P, "&& base(NO) === ''", '', 'acepte lo ya tapado y lo que no se tapa'],
  [G, P, 'l.length > 10000 && !no.length', 'l.length > 10000', 'ya no mira las combinaciones'],
  [G, T, '(n === 6 || DICE_CODIGO.test(va) ? DICHO_NUM : DICHO).test(va)', 'DICHO.test(va)', 'su codigo de WhatsApp'],
  [G, T, String.raw`(\s{1,2}(?:y|o)\s{1,2}|\s{0,2},\s{0,2})`, String.raw`(\s{0,2}(?:y|,|o)\s{0,2})`, 'mi contraseña: Gato2025'],
  [G, M, '-- Contraseñas con cifras', '-- Otras', 'ya no cubre las contraseñas'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
