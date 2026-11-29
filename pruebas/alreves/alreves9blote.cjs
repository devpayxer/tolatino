// Prueba al revés del guardián guardianLoteSePrepara (29 nov): el modo en lote de los guardianes (pruebas/lib/guardian-lote.cjs, `run.mjs --solo X --servir`) deja un
// proceso por guardián. Uno que arrancara con un defecto ya sembrado se quedaría con el árbol roto en lo que calcula una vez al cargar, y los casos siguientes
// «caerían» por el defecto del primero: cazados en falso.
//   - guardián: se inyecta el defecto (quitar el preparar, dejar que pasada arranque, quitar la exigencia del verde, quitar la negativa de --servir), el guardián
//     debe fallar con SU renglón; se restaura. «crear»: una suite nueva que usa guardian-lote sin preparar.
//   - comportamiento, con un guardián de juguete (un run.mjs en una carpeta temporal fuera del repo) que lee UNA vez al arrancar el archivo de datos y en cada pasada
//     lo vuelve a leer: cae si lo leído al arrancar trae «MAL» o si ahora trae «VIVO». Dos casos seguidos: el primero siembra «MAL VIVO» (lo ve, cazado) y el segundo
//     siembra un defecto que el juguete NO ve («otra cosa»). Con preparar el segundo sale «no cazado»; si el proceso arrancara perezosamente (el código viejo, tras el
//     primer defecto) saldría «cazado» en falso; y sin preparar, pasada se niega con un error claro que nunca cuenta como cazado.
const fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const R = ENT.RAIZ;
const G = 'guardianLoteSePrepara', L = 'pruebas/lib/guardian-lote.cjs', RUN = 'guardianes/run.mjs', B = 'pruebas/alreves/alreves9bfusion.cjs', T = 'pruebas/alreves/alreves9btel.cjs';
const casos = [
  [L, 'const w = trabajadores.get(g);\n  if (!w) return {', 'const w = trabajadores.get(g) ?? arrancar(g, cwd);\n  if (!w) return {'],
  [L, '    if (r.status !== 0) { cerrar(); throw new Error(', '    if (false) { cerrar(); throw new Error('],
  [L, '    if (!trabajadores.has(g)) arrancar(g, cwd);\n    const r = pasada(g, cwd);', '    const r = { status: 0 };'],
  [RUN, 'subidaConHerramienta|bateriaCompaFija)$/.test(solo)) { console.error(`--servir no sirve a', 'subidaConHerramienta|bateriaCompaFija)$/.test(solo) && false) { console.error(`--servir no sirve a'],
  [B, 'if (!process.env.ALREVES_SOLO_TEXTOS) LOTE.preparar([...casos, ...crear].map((c) => c[0]), R);\n', ''],
  [T, 'if (!soloTextos) LOTE.preparar([G], R);', 'if (!soloTextos) 0;'],
];
const crear = [
  ['pruebas/alreves/zzlote.cjs', "const LOTE = require('../lib/guardian-lote.cjs');\nconst fs = require('fs');\nfs.writeFileSync('x', 'y');\ntry { LOTE.correrGuardian('secretos', '.'); } catch { /* nada */ }\n"],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
for (const [f, c] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(`crear ${f.split('/').pop()}`, r);
}
// ── el comportamiento, con un guardián de juguete (fuera del repo) ──
const LOTE = require('../lib/guardian-lote.cjs');
const TOY = `import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[process.argv.indexOf('--servir') + 1], datos = path.join(process.cwd(), 'datos.txt');
const estado = fs.readFileSync(datos, 'utf8'); // UNA vez, al arrancar (como CMS, SUBIR o BATERIA en run.mjs)
const entrada = fs.openSync(path.join(dir, 'entrada'), fs.constants.O_RDONLY), salida = fs.openSync(path.join(dir, 'salida'), fs.constants.O_WRONLY);
const buf = Buffer.alloc(256);
for (;;) {
  const n = fs.readSync(entrada, buf, 0, 256, null); if (n === 0) break;
  const malo = estado.includes('MAL') || fs.readFileSync(datos, 'utf8').includes('VIVO');
  fs.writeSync(salida, Buffer.from(JSON.stringify({ codigo: malo ? 1 : 0, out: '', err: malo ? '  [toy] cae' : '' }) + '\\n'));
}
`;
// (en el modo de solo textos, ALREVES_SOLO_TEXTOS, las escrituras no hacen nada y no hay guardián que correr: esta parte no corre)
const tmp = process.env.ALREVES_SOLO_TEXTOS ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'alreves9blote-'));
if (tmp) {
fs.mkdirSync(path.join(tmp, 'guardianes'));
fs.writeFileSync(path.join(tmp, 'guardianes', 'run.mjs'), TOY);
const datos = path.join(tmp, 'datos.txt');
const pasa = () => { try { LOTE.correrGuardian('toy', tmp); return { st: 0, err: '' }; } catch (e) { return { st: e.status, err: String(e.stderr) }; } };
try {
  fs.writeFileSync(datos, 'limpio');
  // 1. Sin preparar: pasada se niega, con un error claro que no cuenta como cazado (sin renglón [toy]).
  let r = pasa();
  ok(r.st === null && /no se preparó/.test(r.err) && !/\[toy\]/.test(r.err), 'sin preparar, pasada se niega con un error claro que no cuenta como cazado');
  // 2. Con preparar (árbol limpio): el primer defecto (lo ve) es cazado y el segundo (uno que el guardián NO ve) sale «no cazado».
  LOTE.preparar(['toy'], tmp);
  fs.writeFileSync(datos, 'MAL VIVO'); r = pasa(); fs.writeFileSync(datos, 'limpio');
  ok(r.st === 1 && /\[toy\]/.test(r.err), 'con preparar, el primer defecto (que el guardián ve) sale cazado');
  fs.writeFileSync(datos, 'otra cosa'); r = pasa(); fs.writeFileSync(datos, 'limpio');
  ok(r.st === 0, 'con preparar, el segundo defecto (que el guardián NO ve) sale «no cazado»');
  LOTE.cerrar();
  // 3. El código viejo: el proceso arranca perezosamente con el primer defecto ya sembrado; el segundo sale «cazado» en falso.
  fs.writeFileSync(datos, 'MAL VIVO'); LOTE._arrancar('toy', tmp); r = pasa(); fs.writeFileSync(datos, 'limpio');
  ok(r.st === 1, 'arrancando con el primer defecto ya sembrado, el primer caso sale cazado');
  fs.writeFileSync(datos, 'otra cosa'); r = pasa(); fs.writeFileSync(datos, 'limpio');
  ok(r.st === 1, 'y el segundo sale «cazado» EN FALSO (lo que hacía el arranque perezoso: por eso preparar)');
} finally { LOTE.cerrar(); fs.rmSync(tmp, { recursive: true, force: true }); }
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
