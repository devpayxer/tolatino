// Prueba al revés de la parte nueva del guardián comunidadSinTelefonos (OP1 · C, 11 dic): los teléfonos, correos y números privados escondidos con trucos
// de Unicode (５７０…, U+200B entre los números, ٥٧٠…, 5️⃣, 570·555·0123, ana＠correo．com) se buscan sobre el texto NORMALIZADO, en la app
// (lib/texto-datos.ts) y en la base (com_normal y sus disparadores, 0397). Cada caso pone el defecto; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'comunidadSinTelefonos';
const M = 'packages/db/migrations/0397_comunidad_datos_normalizados.sql', TD = 'apps/web/lib/texto-datos.ts';
const casos = [
  // el filtro de la Comunidad busca sobre el texto crudo
  ['apps/web/lib/comunidad-filtro.ts', 'for (const t of [t0, normalizarDatos(t0)]) {', 'for (const t of [t0]) {'],
  // los mensajes entre vecinos, igual
  ['apps/web/lib/comunidad-filtro.ts', 'if (f && TEL.test(normalizarDatos(t)))', 'if (f && TEL.test(t))'],
  // normalizar sin NFKC (el ancho completo y los matemáticos pasan)
  [TD, '.normalize("NFKC")', '.normalize("NFC")'],
  // lo invisible sin los caracteres de formato (U+200B, U+2060, U+00AD pasan)
  [TD, '[\\p{Default_Ignorable_Code_Point}\\p{Cf}\\p{Mn}\\p{Me}]', '[\\p{Default_Ignorable_Code_Point}\\p{Mn}\\p{Me}]'],
  // las reseñas y los mensajes al negocio buscan sobre el texto crudo
  ['apps/web/lib/resenas.ts', 'PII.test(normalizarDatos(body))', 'PII.test(body)'],
  ['apps/web/lib/mensajes.ts', 'TEL.test(normalizarDatos(t))', 'TEL.test(t)'],
  // la base: com_sin_datos_normal sin normalizar
  [M, 'select t is null or com_sin_datos(com_normal(t))', 'select com_sin_datos(t)'],
  // la base: com_normal sin quitar U+200B–U+200F
  [M, '\\u200B-\\u200F', '\\u200C-\\u200F'],
  // la base: el disparador deja pasar todo
  [M, 'if not com_sin_datos_normal(v) then', 'if false then'],
  // la base: los comentarios sin su disparador
  [M, "create trigger com_comments_datos_normal before insert or update of body on com_comments for each row execute function com_texto_sin_datos('body', 'com_comments_datos');", ''],
  // revisión de OP1 · C: los separadores raros otra vez a «-» en TODO el texto (las fechas 12/13/2026 11/12/2026 se vuelven «teléfonos»)
  [TD, '.replace(TELEFONO, "$1$2-$3-$4")', '.replace(/[\u00B7\u2010-\u2015/_|~*]/g, "-")'],
  // la forma de teléfono no se lee (570·555·0123 pasa)
  [TD, '.replace(TELEFONO, "$1$2-$3-$4")', ''],
  // la base: sin leer la forma de teléfono
  [M, "([0-9]{4})(?![0-9])', '\\1\\2-\\3-\\4', 'g')", "([0-9]{4})(?![0-9])', '\\1\\2\\3\\4', 'g')"],
  // la base: los separadores raros a «-» en TODO el texto (el error de la revisión: las fechas 12/13/2026 se leían como teléfono)
  [M, "normalize(t, NFKC)", "translate(normalize(t, NFKC), '·/|~*', '-----')"],
  // una migración posterior quita el de los mensajes entre vecinos
  ['packages/db/migrations/0399_zz_alreves.sql', null, 'drop trigger if exists dm_messages_datos_normal on dm_messages;\n'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    // Un archivo NUEVO (una migración posterior): se crea y se quita.
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ya existe ${f}`); continue; }
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
    informe(`${f.split('/').pop()}: nueva`, r);
    continue;
  }
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
