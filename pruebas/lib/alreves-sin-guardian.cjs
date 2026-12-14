// Precarga de pruebas/alreves/textos.cjs (vive en lib/: no es una prueba): corre una prueba al revés SIN correr los guardianes (cada caso tarda segundos; con los guardianes, la
// pasada completa de las ~100 pruebas son horas en una sola máquina). Así solo queda lo que no depende del guardián: que el archivo de cada caso
// exista y que el texto a cambiar siga en él. Cada llamada a `node guardianes/run.mjs --solo X` «falla» con un renglón [X] (el caso cuenta como
// cazado) y la corrida completa del final sale limpia. Cualquier otro comando corre de verdad.
// Y no escribe nada: sin guardián que corra no hace falta inyectar el defecto, así que escribir, crear y borrar archivos no hacen nada (el
// árbol no se toca: se puede correr mientras se edita, y no despierta a quien vigila los archivos).
// 22 nov · Revisión del CI (A6) · El guardián que nombra un caso tiene que EXISTIR en guardianes/run.mjs («  X() {»): un guardián renombrado
// sale con código 2 («guardián desconocido») y 32 suites viejas lo contaban como cazado. Aquí se dice como «✗ <suite>: no existe el guardián X»,
// que textos.cjs cuenta como roto (corre en cada «tipos · build · guardianes» y en local, en segundos). Guardián alrevesCazadoConRenglon.
const fs = require('fs');
const path = require('path');
let definidos = null;
const existe = (g) => {
  if (!definidos) { try { definidos = new Set([...fs.readFileSync(path.join(process.cwd(), 'guardianes', 'run.mjs'), 'utf8').matchAll(/^ {2}([a-zA-Z0-9_]+)\(\) \{$/gm)].map((m) => m[1])); } catch { definidos = new Set(); }
    // 14 dic · Y los guardianes de guardianes/fragmentos/*.mjs, que run.mjs engancha solo: su única función exportada lleva el nombre del guardián.
    try { const d = path.join(process.cwd(), 'guardianes', 'fragmentos'); for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.mjs'))) for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(/^export (?:async )?function ([a-zA-Z0-9_]+)\(|^export const ([a-zA-Z0-9_]+) = (?:async )?\(/gm)) definidos.add(m[1] ?? m[2]); } catch { /* sin fragmentos */ } }
  return definidos.has(g);
};
// 29 nov · mkdtempSync SÍ crea (la prueba necesita su carpeta) pero rmSync no borra: cada carpeta temporal que cree una suite en este modo se anota y se
// borra al salir con el rmSync original (alreves9o dejaba /tmp/alreves9o-*: 3930 del 20 al 29 nov). Guardián alrevesSinCarpetasSueltas.
const ANULADAS = ['writeFileSync', 'unlinkSync', 'mkdirSync', 'rmdirSync', 'rmSync', 'renameSync', 'copyFileSync', 'appendFileSync'];
const originales = Object.fromEntries(ANULADAS.map((f) => [f, fs[f]])), rmOriginal = fs.rmSync, creadas = [], mkdtempOriginal = fs.mkdtempSync;
fs.mkdtempSync = function (...a) { const d = mkdtempOriginal.apply(this, a); if (path.resolve(d).startsWith(require('os').tmpdir() + path.sep)) creadas.push(d); return d; };
process.on('exit', () => { Object.assign(fs, originales); /* el rmSync recursivo usa unlinkSync y rmdirSync del módulo: con las anuladas no borraría */ for (const d of creadas) { try { rmOriginal.call(fs, d, { recursive: true, force: true }); } catch { /* ya no está */ } } });
for (const f of ANULADAS) fs[f] = () => undefined;
const cp = require('child_process');
const orig = cp.execSync;
cp.execSync = function (cmd, ...resto) {
  const m = /^node guardianes\/run\.mjs(?: --solo (\S+))?/.exec(String(cmd));
  if (!m) return orig.call(this, cmd, ...resto);
  if (!m[1]) return Buffer.from('');
  if (!existe(m[1])) console.log(`✗ ${path.basename(process.argv[1] ?? '?')}: no existe el guardián ${m[1]} en guardianes/run.mjs (¿renombrado? el caso saldría con código 2 y contaría como cazado)`);
  const e = new Error('guardián no corrido (textos.cjs)');
  e.stderr = `  [${m[1]}] (no corrido: solo se comprueban los textos)\n`; e.stdout = ''; e.status = 1;
  throw e;
};
// 4 dic · Las suites que lanzan el guardián o la prueba con spawnSync('node', [...]) (y no con execSync) corrían de verdad en este modo: alreves9usql ~29 s, alrevesAltFin
// ~13 s, alreves9u2 ~11 s y alrevesAltMesas ~6 s (el paso de textos tardaba ~30 s, atado a la más lenta) por un resultado que aquí se descarta: sin escrituras no hay
// defecto sembrado, y lo que salga del guardián o de la prueba sobre el árbol intacto no dice nada de los textos. Se contestan como el execSync de arriba (guardián: el mismo
// «no existe» y el mismo renglón [X]; prueba de pruebas/e2e/: su archivo tiene que existir; si no, corre de verdad y cae como antes).
const origSpawn = cp.spawnSync;
const sinCorrer = (stderr) => ({ status: 1, signal: null, stdout: '', stderr, output: [null, '', stderr], pid: 0 });
cp.spawnSync = function (cmd, args, ...resto) {
  const a = Array.isArray(args) ? args.map(String) : [];
  if ((cmd === 'node' || cmd === process.execPath) && a[0] === 'guardianes/run.mjs') {
    if (a[1] !== '--solo' || !a[2]) return { status: 0, signal: null, stdout: '', stderr: '', output: [null, '', ''], pid: 0 };
    if (!existe(a[2])) console.log(`✗ ${path.basename(process.argv[1] ?? '?')}: no existe el guardián ${a[2]} en guardianes/run.mjs (¿renombrado? el caso saldría con código 2 y contaría como cazado)`);
    return sinCorrer(`  [${a[2]}] (no corrido: solo se comprueban los textos)\n`);
  }
  if ((cmd === 'node' || cmd === process.execPath) && /^pruebas\/e2e\/[^/]+\.cjs$/.test(a[0] ?? '') && fs.existsSync(path.join(process.cwd(), a[0]))) return sinCorrer(`✗ ${a[0]} (no corrido: solo se comprueban los textos)\n`);
  return origSpawn.call(this, cmd, args, ...resto);
};
