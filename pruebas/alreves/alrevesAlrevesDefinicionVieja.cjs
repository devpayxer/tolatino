// Prueba al revés del guardián alrevesSinDefinicionVieja (30 nov, LAUNCH 9b «Una prueba al revés que muta una definición vieja»): ninguna prueba de
// pruebas/alreves inyecta su defecto dentro del cuerpo de una función SQL en un archivo de migración que ya no tiene su última definición, cuando el guardián
// que ese caso vigila la lee con ultimaFn. La 0260 redefinió featured_reglas (antes en la 0183) y alreves9tevt siguió mutando la 0183 (6 de 27 casos sin cazar).
// Aquí se vuelve a sembrar ese defecto SOBRE alreves9tevt (la prueba real) en sus dos formas (la constante apunta a la 0183, o el literal va dentro de la
// tupla) y el guardián tiene que fallar con SU mensaje: la prueba, la función y el archivo vigente. Y tres controles que NO deben fallar: (1) lo mismo
// apuntado al archivo vigente (la 0260), (2) el mismo texto viejo con un guardián que lee el archivo a mano y no con ultimaFn (la mutación de la vieja sí
// la caza ese guardián), (3) el mismo texto en la 0183 fuera de un cuerpo de función (la restricción). Cada caso reescribe UNA vez la prueba, corre el
// guardián solo y la restaura (try/finally). No toca la base: solo escribe un archivo y lo devuelve.
// Uso: node pruebas/alreves/alrevesAlrevesDefinicionVieja.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alrevesSinDefinicionVieja';
const P = 'pruebas/alreves/alreves9tevt.cjs';
const V0183 = 'packages/db/migrations/0183_destacar_eventos.sql', V0260 = 'packages/db/migrations/0260_el_equipo_no_actua_sobre_su_negocio.sql';
const TUPLA = "  [T, REG, \">= public.cfg_int('destacados_evt_por_ciudad') then raise exception 'destacados_evt_tope'\"";
// [qué, texto a cambiar, texto nuevo, debe caer (true) o no (false), lo que tiene que decir el renglón]
const casos = [
  ['la constante de alreves9tevt vuelve a apuntar a la 0183 (la definición vieja de featured_reglas)', "const REG = ultimaDef('featured_reglas');", `const REG = '${V0183}';`, true, ['alreves9tevt.cjs', 'featured_reglas', '0183_destacar_eventos.sql', '0260_el_equipo_no_actua_sobre_su_negocio.sql']],
  ['un caso con la ruta de la 0183 escrita en la tupla (sin constante)', TUPLA, TUPLA.replace('REG', `'${V0183}'`), true, ['alreves9tevt.cjs', 'featured_reglas', '0183_destacar_eventos.sql', '0260_']],
  // 4 dic (segunda revisión de 9w-8) · la forma [guardián, 'qué', ARCHIVO, viejo, …] (la de alrevesLibro) no la leía: tres casos de alrevesLibro sembraban en la
  // 0269 lo que hoy define la 0274 y nadie lo vio. Ahora la descripción entre el guardián y el archivo se salta.
  ['un caso con su descripción entre el guardián y la ruta de la 0183 (la forma de alrevesLibro)', TUPLA, TUPLA.replace('[T, REG', `[T, 'el tope sin mirar', '${V0183}'`), true, ['alreves9tevt.cjs', 'featured_reglas', '0183_destacar_eventos.sql', '0260_']],
  ['control: la misma ruta literal, pero la de la 0260 (la vigente)', TUPLA, TUPLA.replace('REG', `'${V0260}'`), false, []],
  ['control: el texto viejo en la 0183 con un guardián que lee el archivo a mano (no ultimaFn de esa función)', TUPLA, TUPLA.replace('[T, REG', `['mensajeSoloAQuienTeSigue', '${V0183}'`), false, []],
  ['control: un texto de la 0183 que NO está dentro del cuerpo de una función (la restricción de «fijar»)', "[T, MIG, \"event_id is not null and business_id is null and mode = 'fijar'\"", `[T, '${V0183}', "event_id is not null and business_id is null and mode = 'fijar'"`, false, []],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? '(salió con error pero sin renglón del guardián)'; }
};
const ruta = path.join(R, P);
if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${P}`); process.exit(1); }
const orig = fs.readFileSync(ruta, 'utf8');
for (const [que, a, b, debeCaer, dice] of casos) {
  total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${P}: ${a.slice(0, 70)}`); continue; }
  let linea;
  try { fs.writeFileSync(ruta, orig.replace(a, () => b)); linea = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const cayo = !!linea, faltan = debeCaer ? dice.filter((x) => !linea.includes(x)) : [];
  const ok = cayo === debeCaer && !faltan.length;
  if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${que}${debeCaer ? ' → ' : ''}${cayo ? (debeCaer ? linea.trim().slice(0, 200) : ' CAYÓ: ' + linea.trim().slice(0, 200)) : (debeCaer ? 'NO CAYÓ' : '')}${faltan.length ? ' · falta en el mensaje: ' + faltan.join(', ') : ''}`);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
