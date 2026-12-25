// Prueba al revés del guardián condicionEntreParentesis (Seguridad · S-140).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'condicionEntreParentesis';
const AY = 'apps/web/lib/ayuda-cita.ts';
const quita = (s) => s.replace(/(const AMPLIABLE_SQL = `)\(([^`]*)\)`;/, (_m, a, b) => `${a}${b}\`;`);
const pega = (x) => (s) => `${s}\n${x}\n`;
const casos = [
  ['la condición de ampliar sin sus paréntesis de fuera', AY, quita, true],
  ['delante de un «and»', AY, pega("const X9 = `h.id = 1 or h.id = 2`; export const Y9 = `select 1 from t h where ${X9} and h.user_id = $1`;"), true],
  ['detrás de un «not»', AY, pega("const X9 = `h.id = 1 or h.id = 2`; export const Y9 = `select 1 from t h where not ${X9}`;"), true],
  ['una función corta', AY, pega("const X9 = (a: string) => `${a}.id = 1 or ${a}.id = 2`; export const Y9 = `select 1 from t h where h.user_id = $1 and ${X9('h')}`;"), true],
  ['una constante que solo copia a otra', AY, pega("const X9 = `h.id = 1 or h.id = 2`; const Z9 = `${X9}`; export const Y9 = `select 1 from t h where h.user_id = $1 and ${Z9}`;"), true],
  ['dos condiciones con nombre', AY, pega("const X9A = `h.id = 1`, Z9A = `h.id = 2`, W9 = `${X9A} or ${Z9A}`; export const Y9 = `select 1 from t h where h.user_id = $1 and ${W9}`;"), true],
  ['una función con cuerpo', AY, pega("function X9(a: string) { const b = a; return `${b}.id = 1 or ${b}.id = 2`; } export const Y9 = `select 1 from t h where h.user_id = $1 and ${X9('h')}`;"), true],
  ['un condicional y comillas normales', AY, pega("export const Y9 = (a: boolean) => `select 1 from t h where h.user_id = $1 and ${a ? \"h.id = 1 or h.id = 2\" : \"true\"}`;"), true],
  ['un objeto', AY, pega("const X9 = { a: `h.id = 1 or h.id = 2`, b: `true` }; export const Y9 = (k: 'a' | 'b') => `select 1 from t h where h.user_id = $1 and ${X9[k]}`;"), true],
  ['una lista unida con «or»', AY, pega("export const Y9 = (w: string[]) => `select 1 from t h where h.user_id = $1 and ${w.join(' or ')}`;"), true],
  ['importada de otro archivo', 'apps/web/lib/plazo-negocio.ts', (s) => `import { CASO_ABIERTO } from "./lugar-pedido";\n${s}\nexport const Y9 = \`select 1 from operations o where o.user_id = $1 and \${CASO_ABIERTO("o")}\`;\n`, true],
  ['con paréntesis donde se usa: pasa', AY, pega("const X9 = `h.id = 1 or h.id = 2`; export const Y9 = `select 1 from t h where h.user_id = $1 and (${X9})`;"), false],
  ['el «or» dentro de un case o de un texto: pasa', AY, pega("const X9 = `case when h.id = 1 or h.id = 2 then true end`, W9 = `h.t = 'a or b'`; export const Y9 = `select 1 from t h where h.user_id = $1 and ${X9} and ${W9}`;"), false],
];
let bien = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? 'otro fallo'; }
};
for (const [que, f, cambia, debe] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), nuevo = cambia(orig);
  if (nuevo === orig) { console.log(`  ✗ ${G}: no encontré el texto a cambiar (${que})`); continue; }
  fs.writeFileSync(ruta, nuevo);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const va = debe ? r.trim().startsWith(`[${G}]`) : r === '';
  console.log(`  ${va ? '✓' : '✗'} ${G} al revés: ${que}${r ? ' → ' + r.trim().slice(0, 170) : ''}`); if (va) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
