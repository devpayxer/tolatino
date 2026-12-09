// Prueba al revés de fotoSuyaDosFormas (conf3, 9 dic; confirmación completa 48298634315, iPhone SE 3/8, dos veces): equipo9b2 sembraba «la foto de su
// negocio» con el sha256 de una sola subida del navegador; cuando WebKit no deja llegar la foto reducida (400), la app la reintenta con el archivo
// original y el servidor la guarda con otro sha256, así que «Poner de portada» seguía ahí. Cada defecto sembrado lo caza el guardián con SU mensaje; el
// control no cae; cada archivo se restaura siempre. Con base y servidor, la prueba misma: equipo9b2 (y su reproducción con el primer POST en 400).
// Uso: node pruebas/alreves/alrevesFotoSuya.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const G = 'fotoSuyaDosFormas', E = 'pruebas/e2e/equipo9b2.cjs', F = 'apps/web/lib/subir-foto.ts';
const casos = [
  // [qué se siembra, archivo, texto, cambio, debe caer]
  ['equipo9b2 vuelve a sembrar solo la forma reducida (la roja del CI)', E, "for (const [k, sha] of [['cat', shaFoto], ['cat-original', shaOriginal]])", "for (const [k, sha] of [['cat', shaFoto]])", true],
  ['sin subir la forma original', E, "const st = await enviar(B + '/api/medios',", "const st = 200; void (B + '/api/medios',", true],
  ['sin comprobar que quedó sembrada', E, 'ok(st === 200 && !!shaFoto && !!shaOriginal, ', 'void (st === 200 && !!shaFoto && !!shaOriginal, ', true],
  ['el reintento de la app cambia sin revisar la prueba', F, 'x = await una(file.size > 0 && file.size <= TOPE_FOTO ? file : f);', 'x = await una(f);', true],
  // Control: no debe caer.
  ['control: otro texto en la comprobación', E, 'la foto queda en NH en sus dos formas', 'la foto queda en NH en sus dos formas (reducida y original)', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('El guardián caza cada defecto');
for (const [forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
ok(!correr()[0], `${G} limpio sobre el árbol tal cual`);
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
