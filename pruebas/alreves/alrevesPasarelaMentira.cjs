// Prueba al revés de pasarelaMentiraCompleta (conf3, 9 dic; confirmación completa 48298634315, barajada 8/8): din9t5 corría repararLiquidaciones con
// una pasarela de mentira sin revertirTransferencia y, con el orden barajado, el barrido recogía la reversión pendiente que deja din9v2 («pasarela_1.
// pasarela.revertirTransferencia is not a function», dos veces seguidas). (1) Textos: cada defecto sembrado (una mentira a medias en una prueba con
// barridos de toda la base, el ayudante sin respaldo o sin el candado del simulador) lo caza el guardián con SU mensaje; el control no cae; cada archivo
// se restaura siempre. (2) El ayudante de verdad: lo que la mentira no tiene lo contesta el simulador; lo que tiene manda; con una llave de Stripe en el
// entorno, el respaldo se niega (nunca Stripe de verdad). Sin base: la reproducción con base es `correr.mjs --servir din9v2 din9t5`.
// Uso: node pruebas/alreves/alrevesPasarelaMentira.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const G = 'pasarelaMentiraCompleta', H = 'pruebas/lib/pasarela-mentira.cjs';
const T5 = 'pruebas/e2e/din9t5.cjs', T = 'pruebas/e2e/din9t.cjs', T7 = 'pruebas/e2e/din9t7.cjs', M1 = 'pruebas/e2e/din9w12m1.cjs';
const casos = [
  // [qué se siembra, archivo, texto, cambio, debe caer, (segundo texto, su cambio)]
  ['din9t5 vuelve a su mentira a medias (la roja del CI)', T5, 'const P = completarPasarela({', 'const P = {', true, '\n}, D);', '\n};'],
  ['la mentira entre paréntesis (sigue a medias)', T5, 'const P = completarPasarela({', 'const P = ({', true],
  ['una copia con «...P» pierde el respaldo', T, 'const PD = completarPasarela({ ...P,', 'const PD = { ...P,', true],
  ['la copia del Mandao (K.PAS) a medias', M1, 'const PAS = completarPasarela({ ...K.PAS,', 'const PAS = { ...K.PAS,', true],
  ['usa el ayudante sin requerirlo', T7, "const { completarPasarela } = require('../lib/pasarela-mentira.cjs');\n", '', true],
  ['el ayudante sin respaldo (vuelve el hueco)', H, '(...a) => { sim(); return v.apply(real, a); }', 'undefined', true],
  ['el ayudante sin el candado del simulador en cada llamada', H, '(...a) => { sim(); return v.apply(real, a); }', '(...a) => v.apply(real, a)', true],
  ['el respaldo podría ser Stripe de verdad', H, "const sim = () => { if (real.modo() !== 'simulador') throw ", "const sim = () => { if (false) throw ", true],
  ['el respaldo con el cliente de Stripe real', H, "stripe: async () => { throw new Error('sin Stripe'); }", "stripe: require('x')", true],
  // Control: no debe caer.
  ['control: otro texto en el comentario del ayudante', H, 'nunca un hueco.', 'nunca un hueco (ni a medias).', false],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('1 · El guardián caza cada defecto');
for (const [forma, f, a, b, debeCaer, a2, b2] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
  const sembrado = orig.replace(a, () => b);
  fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
ok(!correr()[0], `${G} limpio sobre el árbol tal cual`);

(async () => {
  console.log('\n2 · El ayudante de verdad');
  const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
  const sinBase = { db: () => { throw new Error('sin base en esta prueba'); }, tx: async () => { throw new Error('sin base en esta prueba'); } };
  const antes = process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_SECRET_KEY;
  try {
    const mia = { transferir: async () => ({ ok: true, id: 'tr_mia' }) };
    const P = completarPasarela(mia, sinBase);
    ok(typeof P.revertirTransferencia === 'function' && typeof P.buscarDevolucion === 'function' && typeof P.devolver === 'function',
      'lo que la mentira no tiene (revertirTransferencia, buscarDevolucion, devolver) existe: lo contesta el simulador, no «is not a function»');
    ok((await P.transferir({})).id === 'tr_mia' && P.modo() === 'simulador', 'lo que la mentira tiene manda (su transferir), y el respaldo es el simulador');
    const copia = completarPasarela({ ...P, liberar: async () => ({ ok: true }) }, sinBase);
    ok((await copia.transferir({})).id === 'tr_mia' && typeof copia.revertirTransferencia === 'function', 'una copia con «...P» armada con el ayudante conserva lo suyo y el respaldo');
    process.env.STRIPE_SECRET_KEY = 'sk_test_alreves_no_es_real'; // GUARDIAN-OK: valor falso, solo para ver que el respaldo se niega con una llave puesta
    let e = null; try { await P.revertirTransferencia('tr_x', 1, 'k'); } catch (x) { e = x; }
    ok(!!e && /modo simulador/.test(e.message), `con una llave de Stripe en el entorno, el respaldo se niega (${e ? e.message.slice(0, 80) : 'no se negó'})`);
    let e2 = null; try { completarPasarela({}, sinBase); } catch (x) { e2 = x; }
    ok(!!e2 && /modo simulador/.test(e2.message), 'y armar una mentira con Stripe de verdad detrás tampoco se deja');
  } finally { if (antes === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = antes; } // GUARDIAN-OK: repone lo que había (no escribe un secreto)
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien !== total || !limpio ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
