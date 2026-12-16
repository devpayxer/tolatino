// Prueba al revés de huecosEnPrivado (CE, 14 dic): el repositorio es público, así que ninguna tarea ABIERTA de docs/LAUNCH-CHECKLIST.md ni de
// docs/DESPUES-DE-ABRIR.md explica un hueco de seguridad con el vocabulario de un ataque; su detalle va al documento privado del fundador y en LAUNCH
// queda «**Seguridad · S-NN**». Cada caso mete el defecto (una tarea abierta nueva, un renglón de continuación, una marca S-NN que además explica, el
// texto de un hueco en lugar de su marca) y el guardián tiene que fallar con SU mensaje (y solo ese); después se restaura y vuelve a quedar limpio.
// Los casos «no cae» comprueban que no se volvió ciego de más: lo hecho («- [x]») y una tarea que solo nombra la seguridad no son huecos abiertos.
// Corre el guardián integrado (node guardianes/run.mjs --solo huecosEnPrivado) si ya está en run.mjs; si no, el fragmento.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'huecosEnPrivado';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/huecos-en-privado.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const LC = 'docs/LAUNCH-CHECKLIST.md', DA = 'docs/DESPUES-DE-ABRIR.md', MSG = 'una tarea abierta explica un hueco de seguridad';
const alFinal = (x) => (t) => t.replace(/\n*$/, '\n') + x + '\n';
// La primera marca S-NN abierta (14 dic: la de S-03 se cerró y el caso no la encontraba): el caso la cambia por una explicación. Si no queda
// ninguna abierta, el caso se cuenta como fallido (no se salta).
// Los textos son inventados: citar los huecos de verdad sería volver a escribirlos en el repositorio.
const S03 = /^- \[ \] (\*\*→ 9\w+\*\*) · \*\*Seguridad · S-\d+\*\* .*$/m;
// [archivo, cambio, qué defecto, ¿tiene que caer?]
const casos = [
  [LC, alFinal('- [ ] **→ 9b** · **Al revés:** un atacante puede leer el buzón de sugerencias.'), 'una tarea abierta nueva con «un atacante»', true],
  [LC, alFinal('- [ ] **→ 9b** · **Al revés:** el buzón de sugerencias\n  confía en lo que dice el formulario sobre quién escribe.'), 'la frase en un renglón de continuación', true],
  [LC, alFinal('- [ ] **→ 9b** · **Al revés:** buzón de sugerencias, lo que queda:\n  - Parcial (14 dic): el contador de visitas.\n  - los atacantes podrían llenarlo de mensajes.'), 'la frase en una sub-viñeta «  - …» de una tarea abierta', true],
  [LC, alFinal('- [ ] **→ 9b** · **Al revés:** anyone could read the suggestion box by URL.'), 'en inglés («anyone could»)', true],
  [LC, alFinal('- [ ] **→ 9b** · **Seguridad · S-99** (cualquiera puede leer el buzón de sugerencias).'), 'una marca S-NN que además explica el hueco', true],
  [LC, (t) => (S03.test(t) ? t.replace(S03, (_, d) => `- [ ] ${d} · **Buzón de sugerencias:** una inyección SQL podría leer los mensajes del buzón.`) : t), 'una marca S-NN cambiada otra vez por una explicación', true],
  [LC, alFinal('- [ ] **→ 9p** · **Al revés:** la página del buzón de sugerencias va sin HSTS.'), '«sin HSTS»', true],
  [DA, alFinal('- **DA-99** · **Al revés:** el buzón no tiene tope: se puede por fuerza bruta.'), 'en DESPUES-DE-ABRIR («fuerza bruta»)', true],
  [LC, alFinal('- [x] **→ 9b** · **Al revés:** un atacante podía leer el buzón de sugerencias. _hecho (14 dic): cerrado con su guardián._'), 'NO cae: lo hecho ya no es un hueco abierto', false],
  [LC, alFinal('- [ ] **→ 9r** · **Al revés:** revisar la sección de seguridad de datos de Play y el permiso de ubicación.'), 'NO cae: nombrar la seguridad no es explicar un hueco', false],
];
// Si el guardián revienta sin decir nada suyo, cuenta como fallo (un «NO cae» no puede pasar en vacío).
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) {
    const l = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`));
    return l.length ? l : [`[reventó] ${String(e.stderr || e.message).trim().slice(0, 200)}`];
  }
};
// Si matan la prueba a mitad de un caso, el archivo vuelve a como estaba.
let pendiente = null;
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (pendiente) fs.writeFileSync(pendiente[0], pendiente[1]); process.exit(1); });
const t0 = Date.now();
console.log(`al revés de ${G} (ningún hueco de seguridad abierto escrito en el repositorio público) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, cambio, que, cae] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), nuevo = cambio(orig);
  if (nuevo === orig) { total++; console.log(`  ✗ «${que}»: el cambio no aplica a ${f} (¿cambió la marca que busca?)`); continue; }
  pendiente = [ruta, orig]; fs.writeFileSync(ruta, nuevo);
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); pendiente = null; }
  const despues = correr();
  if (cae) {
    const l = lineas.find((x) => x.includes(MSG)), otros = lineas.filter((x) => !x.includes(MSG));
    caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: ${que})`,
      !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
        : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
          : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
  } else {
    caso(!lineas.length && !despues.length, `${G} (${path.basename(f)}: ${que})`,
      lineas.length ? 'cayó sin motivo: ' + lineas[0].trim().slice(0, 160) : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : 'limpio');
  }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} casos · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(bien === total && limpio ? 0 : 1);
