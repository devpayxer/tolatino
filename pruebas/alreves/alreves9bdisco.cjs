// Prueba al revés del guardián discoLibreAntesDeEmpezar (29 nov, LAUNCH 9b «El disco se mira antes de empezar»): el 29 nov el corredor cayó con ENOSPC al copiar
// el árbol de referencia (900 MB libres, copia de ~950 MB) tras 130 s de guardianes y con la corrida del CI ya lanzada. Hoy pruebas/correr.mjs y la parte local de
// scripts/ci/subir.mjs miran el disco ANTES de lanzar nada, se niegan con qué ocupa espacio y cómo liberarlo (nada se borra solo), `--limpiar` borra SOLO copias
// de referencia sin proceso vivo y carpetas «alparar» viejas, y el corredor quita la copia de referencia al terminar bien y la deja (diciéndolo) al terminar mal.
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([discoLibreAntesDeEmpezar]); se restaura.
//   - de verdad (sin llenar el disco: el espacio se SIMULA con PRUEBAS_DISCO_LIBRE_SIMULADO_MB o se inyecta `libre`): cinco comprobaciones que corren el código real
//     y que también tienen que caer con el defecto que les toca (el 4.º elemento de cada caso):
//       limite    lo que ocupa la copia, medido aparte, más el margen 512 MB + salida 256 MB: con 1 MB menos se niega, con eso exacto sigue; el espacio simulado manda
//       correr    `node pruebas/correr.mjs <e2e>` con poco espacio simulado sale con 2, con el mensaje y las órdenes, SIN crear la salida ni lanzar nada
//       limpiar   `node pruebas/correr.mjs --limpiar` en un tmpdir de juguete (TMPDIR): borra solo copias sin corredor vivo y alparar viejas; deja lo demás y los enlaces
//       terminar  el bloque `vigia` de correr.mjs: la copia de referencia se quita al terminar bien y se deja, diciéndolo, al terminar mal
//       subir     comprobarDisco, antesDeLanzar (no lanza la corrida del CI) y decidirSubida (no corre tipos, guardianes ni textos) con poco espacio simulado
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) la precarga contesta por su cuenta el `node guardianes/run.mjs --solo X`: no hay defecto sembrado ni se corre lo de verdad.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync, spawn, execSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const R = ENT.RAIZ;
const LOTE = require('../lib/guardian-lote.cjs');
const G = 'discoLibreAntesDeEmpezar', L = 'pruebas/lib/disco.cjs', C = 'pruebas/correr.mjs', S = 'scripts/ci/subir.mjs';
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) no hay guardián que correr ni defecto sembrado.
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
if (!soloTextos) LOTE.preparar([G], R); // con el árbol limpio, antes del primer defecto (guardian-lote.cjs)
// [archivo, texto a cambiar, reemplazo, qué comprobación de verdad también tiene que caer (o null: solo el guardián)]
const casos = [
  [L, 'const MARGEN_MB = 512;', 'const MARGEN_MB = 100;', 'limite'],
  [L, 'const MIN_SALIDA_MB = 256;', 'const MIN_SALIDA_MB = 10;', 'limite'],
  [L, "typeof fs.statfsSync === 'function'", "typeof fs.statSync === 'function'", null],
  [L, "execFileSync('df', ['-Pk', d]", "execFileSync('df', ['-k', d]", null],
  [L, '(copiaMB ?? estimarCopiaMB(raiz))', '(copiaMB ?? 900)', 'limite'],
  [L, "const SIMULADO = 'PRUEBAS_DISCO_LIBRE_SIMULADO_MB';", "const SIMULADO = 'OTRA_VARIABLE';", 'limite'],
  [L, '  const todas = copiasViejas({ tmp, ahora }), borradas', '  const todas = copiasViejas({ tmp, ahora }), _p = contenedoresParados(tmp), borradas', null],
  [L, 'if (!c.borrable) { dejadas.push(c); continue; }', 'if (false) { dejadas.push(c); continue; }', 'limpiar'],
  [L, 'const NOMBRE_REF = /^tolatino-alreves-ref-[A-Za-z0-9]{6}$/', 'const NOMBRE_REF = /^tolatino-alreves-ref-/', 'limpiar'],
  [L, 'const vivo = vivoCorredor(pid); borrable = !vivo;', 'const vivo = false; borrable = !vivo;', 'limpiar'],
  [L, " && docker volume rm ${n}-data   (el volumen", "   (el volumen", null],
  [L, 'borra solo las que seguro no se usan (sin proceso vivo): node pruebas/correr.mjs --limpiar', 'borra solo las que seguro no se usan (sin proceso vivo): a mano', 'correr'],
  [L, '   por cada uno unido y que nadie use: git worktree remove <carpeta> && git branch -d <rama>', '   por cada uno unido y que nadie use: git worktree prune', 'correr'],
  [L, '   por cada uno parado: docker rm -v <nombre> && docker volume rm <nombre>-data', '   por cada uno parado: docker rm -v <nombre>', 'correr'],
  [L, 'L.push(`   git worktree remove ${w.ruta}${w.rama', 'L.push(`   git worktree prune ${w.ruta}${w.rama', null],
  [C, "if (!d.ok) { console.error(`✗ ${d.mensaje}`); process.exit(2); }", "if (!d.ok) { console.error(`✗ ${d.mensaje}`); }", 'correr'],
  [C, 'conCopia: sel.some((t) => t.carril === "alreves"), salida: SALIDA });', 'conCopia: false, salida: SALIDA });', null],
  [C, '{\n  const d = DISCO.comprobar({ raiz: RAIZ', 'mkdirSync(RES, { recursive: true });\n{\n  const d = DISCO.comprobar({ raiz: RAIZ', 'correr'],
  [C, 'for (const l of DISCO.limpiar().lineas) console.log(l);', 'for (const l of []) console.log(l);', 'limpiar'],
  [C, 'writeFileSync(join(this.dir, DISCO.ARCHIVO_PID), String(process.pid));', '', null],
  [C, '      else try { rmSync(this.dir, { recursive: true, force: true }); } catch { /* nada */ }\n    }\n  },\n};', '      else { /* la deja */ }\n    }\n  },\n};', 'terminar'],
  [C, 'rm -rf ${JSON.stringify(this.dir)}`);\n      else try', 'rm -rf ${this.dir}`);\n      else try', 'terminar'],
  [C, 'quítala a mano: rm -rf ${JSON.stringify(this.dir)}`\n      : `', 'quítala a mano: rm -rf ${this.dir}`\n      : `', null],
  [C, '      if (this.dir) try { rmSync(this.dir, { recursive: true, force: true }); } catch { /* nada */ } // una copia a medias', '      // una copia a medias', null],
  [L, 'Math.min(real.mb, sim)', 'sim', 'limite'],
  [L, " MB libres${c.simulado ? ' (simulado)' : ''} de ${c.necesitaMB}", ' MB libres de ${c.necesitaMB}', 'subir'],
  [L, 'if (!conSalida) pedidos.push(delTmp); // solo tipos, guardianes y textos: no escriben en la salida de las pruebas\n  else if (mismoDisco', 'if (mismoDisco', 'limite'],
  [L, 'if (cab === principal) continue;', 'if (false) continue;', 'worktrees'],
  [S, '  let correr = r.correr;\n', '  let correr = r.correr;\n  if (io.disco) { const dk0 = io.disco({ conCopia: false }); if (!dk0.ok) return false; }\n', null],
  [S, ', conSalida: deCodigo })', ' })', null],
  [S, '(sin disco no corren las pruebas locales; libera sitio y repite la misma orden)"); return false; }', '(sin disco no corren las pruebas locales; libera sitio y repite la misma orden)"); }', 'subir'],
  [S, '  if (io.disco) {\n    const dk = io.disco({ conCopia', '  if (ci) ci.lanzar();\n  if (io.disco) {\n    const dk = io.disco({ conCopia', 'subir'],
  [S, '    decir: (l) => console.log(l),\n    disco: (o) => comprobarDisco(o),\n  };', '    decir: (l) => console.log(l),\n  };', 'subir'],
  [S, '  if (disco && !disco.ok) linea(', '  if (false) linea(', 'subir'],
  [S, '    disco: (o) => comprobarDisco(o),\n    pruebas: ioPruebas(),', '    pruebas: ioPruebas(),', null],
  [S, 'comprobarDisco({ conCopia: rec.correr.some((t) => t.carril === "alreves") })', '({ ok: true, linea: "" })', null],
  [S, 'comprobar = (o) => DISCO.comprobar(o) } = {}) {', 'comprobar = (o) => ({ ok: true, comprobados: [], mensaje: "" }) } = {}) {', 'subir'],
];

// ── lo de verdad ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const entornoLimpio = (extra = {}) => {
  const e = { ...process.env, ...extra };
  for (const k of ['NODE_OPTIONS', 'ALREVES_CORREDOR', 'ALREVES_DIARIO', 'ALREVES_RAIZ', 'ALREVES_SOLO_TEXTOS', 'PRUEBAS_DISCO_LIBRE_SIMULADO_MB']) if (!(k in extra)) delete e[k];
  return e;
};
const ultimaLineaJson = (r) => { try { return JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { return [`el proceso no contestó: ${String(r.stderr).trim().split('\n').pop()?.slice(0, 200) || 'sin salida'}`]; } };

const LIMITE = `
const D = require(${JSON.stringify(path.join(R, L))}), ARBOL = require(${JSON.stringify(path.join(R, 'pruebas/lib/arbol.cjs'))}), fs = require('fs'), path = require('path'), os = require('os');
const R = ${JSON.stringify(R)}, f = [], mal = (m) => f.push(m);
// lo que ocupa la copia, medido aparte (por la huella, no por el recorrido de disco.cjs)
let b = 0; for (const [k, v] of ARBOL.huella(R).archivos) { if (v === 'falta' || v === 'carpeta' || v.startsWith('l:')) continue; try { b += Math.ceil(fs.statSync(path.join(R, k)).size / 4096) * 4096; } catch { /* nada */ } }
const aparte = Math.ceil(b / 1048576), c = D.estimarCopiaMB(R);
if (Math.abs(c - aparte) > Math.max(2, aparte * 0.02)) mal('estimarCopiaMB dice ' + c + ' MB y la huella mide ' + aparte + ' MB');
const tmp = os.tmpdir(), salida = path.join(tmp, 'alreves9bdisco-salida-inventada');
const con = (libre, conCopia) => D.comprobar({ raiz: R, conCopia, tmp, salida, libre: () => libre });
const falta = c + 512 + 256;
if (con(falta - 1, true).ok) mal('con la copia (' + c + ' MB) + 512 + 256 menos 1 MB sigue adelante');
if (!con(falta, true).ok) mal('con la copia + 512 + 256 exactos se niega');
if (con(512 + 256 - 1, false).ok) mal('sin copia: con 512 + 256 menos 1 MB sigue adelante');
if (!con(512 + 256, false).ok) mal('sin copia: con 512 + 256 exactos se niega');
const r = D.comprobar({ raiz: R, conCopia: true, tmp, salida, libre: () => 10 });
if (r.ok || !/poco disco libre: no lancé nada \\(ni guardianes ni la corrida del CI\\)/.test(r.mensaje) || !/copia del árbol/.test(r.mensaje)) mal('el mensaje de poco disco no dice que no lanzó nada ni lo que ocupa la copia');
const sim = D.comprobar({ raiz: R, conCopia: false, tmp, salida, env: { PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '10' } });
if (sim.ok || !/SIMULADO/.test(sim.mensaje)) mal('PRUEBAS_DISCO_LIBRE_SIMULADO_MB=10 no hace que se niegue (o no dice que es simulado)');
if (!D.comprobar({ raiz: R, conCopia: false, tmp, salida, env: { PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '1000000' } }).ok) mal('PRUEBAS_DISCO_LIBRE_SIMULADO_MB=1000000 se niega');
const sol = (libre) => D.comprobar({ raiz: R, conCopia: false, conSalida: false, tmp, salida, libre: () => libre });
if (sol(511).ok) mal('sin salida (tipos, guardianes y textos): con 512 menos 1 MB sigue adelante');
if (!sol(512).ok) mal('sin salida: con 512 exactos se niega (no tiene que pedir los 256 MB de la salida)');
const grande = D.comprobar({ raiz: R, conCopia: false, tmp, salida, env: { PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '999999999' } });
if (grande.comprobados[0].libreMB >= 999999999 || !D.linea(grande).includes('(simulado)')) mal('lo simulado DA más espacio del que hay, o la línea no dice (simulado): ' + D.linea(grande).slice(0, 120));
const real = D.libreMB(tmp, { env: {} });
if (!(real.mb > 0) || real.como !== 'statfs') mal('libreMB de verdad no mide con statfs: ' + JSON.stringify(real));
delete fs.statfsSync;
const df = D.libreMB(tmp, { env: {} });
if (df.como !== 'df' || !(df.mb > 0) || Math.abs(df.mb - real.mb) > 2048) mal('sin statfsSync, libreMB no mide con df (' + JSON.stringify(df) + ' contra ' + real.mb + ' MB)');
console.log(JSON.stringify(f));
`;
const deLimite = () => ultimaLineaJson(spawnSync('node', ['-e', LIMITE], { cwd: R, encoding: 'utf8', env: entornoLimpio(), timeout: 120000 }));

const deCorrer = () => {
  const f = [], base = fs.mkdtempSync(path.join(os.tmpdir(), 'alreves9bdisco-'));
  try {
    const salida = path.join(base, 'salida-que-no-existe');
    const nombre = fs.readdirSync(path.join(R, 'pruebas/e2e')).sort().find((x) => /^[a-z0-9]+\.cjs$/.test(x)).replace(/\.cjs$/, '');
    const r = spawnSync('node', ['pruebas/correr.mjs', nombre], { cwd: R, encoding: 'utf8', timeout: 90000, env: entornoLimpio({ PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '10', PRUEBAS_SALIDA: salida, PRUEBAS_URL: 'http://127.0.0.1:39999' }) });
    if (r.status !== 2) f.push(`con poco disco el corredor salió con ${r.status} (tiene que ser 2)`);
    for (const t of ['poco disco libre', 'no lancé nada', 'SIMULADO', 'node pruebas/correr.mjs --limpiar', 'tolatino-alreves-ref-', 'tolatino-alparar-', 'docker ps -a', 'docker rm -v <nombre> && docker volume rm <nombre>-data', 'git worktree list', 'git worktree remove <carpeta> && git branch -d <rama>'])
      if (!String(r.stderr).includes(t)) f.push(`el mensaje no dice «${t}»`);
    if (fs.existsSync(salida)) f.push('se creó la carpeta de salida antes de mirar el disco');
    if (/salida en|guardianes-inicio/.test(String(r.stdout))) f.push('el corredor arrancó algo antes de negarse');
  } catch (e) { f.push(`no corrió: ${String(e?.message ?? e).slice(0, 160)}`); } finally { fs.rmSync(base, { recursive: true, force: true }); }
  return f;
};

const deLimpiar = () => {
  const f = [], base = fs.mkdtempSync(path.join(os.tmpdir(), 'alreves9bdisco-')), vivos = [];
  try {
    const t = path.join(base, 'tmp'); fs.mkdirSync(t);
    const muerto = spawnSync('node', ['-e', '0']).pid;
    const vivo = spawn('node', ['-e', 'setTimeout(() => {}, 120000)', 'correr.mjs'], { stdio: 'ignore' }); vivos.push(vivo);
    for (let i = 0; i < 100 && !(() => { try { return /correr\.mjs/.test(fs.readFileSync(`/proc/${vivo.pid}/cmdline`, 'utf8')); } catch { return false; } })(); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    const hace = (h) => new Date(Date.now() - h * 3600e3);
    const carpeta = (n, { pid, horas = 0, apartados = false } = {}) => {
      const d = path.join(t, n); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'huella.json'), '{}');
      if (pid) fs.writeFileSync(path.join(d, 'corredor.pid'), String(pid));
      if (apartados) fs.mkdirSync(path.join(d, 'apartados'));
      if (horas) fs.utimesSync(d, hace(horas), hace(horas));
      return d;
    };
    const borra = [carpeta('tolatino-alreves-ref-aMuert', { pid: muerto, horas: 0 }), carpeta('tolatino-alreves-ref-bVieja', { horas: 13 }), carpeta('tolatino-alparar-cViejo', { horas: 2 })];
    const queda = [carpeta('tolatino-alreves-ref-dViva1', { pid: vivo.pid, horas: 30 }), carpeta('tolatino-alreves-ref-eApart', { pid: muerto, apartados: true }), carpeta('tolatino-alreves-ref-fSinPi'),
      carpeta('tolatino-alparar-gReci0', { horas: 0 }), carpeta('tolatino-alreves-ref-corto', { pid: muerto, horas: 30 }), carpeta('tlprueba-db-1', { horas: 30 }), carpeta('worktrees', { horas: 30 })];
    const destino = path.join(base, 'destino'); fs.mkdirSync(destino); fs.writeFileSync(path.join(destino, 'dato'), 'no se borra');
    fs.symlinkSync(destino, path.join(t, 'tolatino-alreves-ref-hEnlac')); queda.push(path.join(t, 'tolatino-alreves-ref-hEnlac'));
    fs.writeFileSync(path.join(t, 'tolatino-alparar-iArch0'), 'un archivo, no una carpeta'); fs.utimesSync(path.join(t, 'tolatino-alparar-iArch0'), hace(5), hace(5)); queda.push(path.join(t, 'tolatino-alparar-iArch0'));
    const r = spawnSync('node', ['pruebas/correr.mjs', '--limpiar'], { cwd: R, encoding: 'utf8', timeout: 60000, env: entornoLimpio({ TMPDIR: t }) });
    if (r.status !== 0) f.push(`--limpiar salió con ${r.status}`);
    for (const d of borra) { if (fs.existsSync(d)) f.push(`no borró ${path.basename(d)} (sin proceso vivo / vieja)`); if (!String(r.stdout).includes(`borrada ${d}`)) f.push(`no dijo que borró ${path.basename(d)}`); }
    for (const d of queda) if (!fs.existsSync(d)) f.push(`borró ${path.basename(d)}, que seguro se usa o no es suyo`);
    if (!fs.existsSync(path.join(destino, 'dato'))) f.push('siguió un enlace y borró lo de fuera');
    if (!/3 carpeta\(s\) borrada\(s\)/.test(String(r.stdout)) || !/no toca bases, volúmenes de Docker ni worktrees/.test(String(r.stdout))) f.push('el resumen no cuenta las 3 borradas ni dice lo que nunca toca');
  } catch (e) { f.push(`no corrió: ${String(e?.message ?? e).slice(0, 160)}`); } finally { for (const v of vivos) try { v.kill('SIGKILL'); } catch { /* nada */ } fs.rmSync(base, { recursive: true, force: true }); }
  return f;
};

const deTerminar = () => {
  const f = [], bloque = /\nconst vigia = \{[\s\S]*?\n\};/.exec(fs.readFileSync(path.join(R, C), 'utf8'))?.[0];
  if (!bloque) return ['no encontré el bloque vigia en pruebas/correr.mjs'];
  const ARBOL = require('../lib/arbol.cjs'), DIARIO = require('../lib/diario.cjs'), DISCO = require('../lib/disco.cjs');
  const hacer = new Function('RAIZ', 'ARBOL', 'DIARIO', 'existsSync', 'join', 'rmSync', 'mkdtempSync', 'tmpdir', 'unlinkSync', 'writeFileSync', 'mkdirSync', 'readFileSync', 'console', 'pasadaReal', 'DISCO', `${bloque}\nreturn vigia;`);
  const escenario = (que, { rs = [], final = { grupo: 'alreves', ok: true }, cortado = null, apartados = false, queda, dice }) => new Promise((ok) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tolatino-alreves-ref-')), logs = [];
    if (apartados) fs.mkdirSync(path.join(dir, 'apartados'));
    const v = hacer(R, ARBOL, DIARIO, fs.existsSync, path.join, fs.rmSync, fs.mkdtempSync, os.tmpdir, fs.unlinkSync, fs.writeFileSync, fs.mkdirSync, fs.readFileSync, { log: (x) => logs.push(String(x)), error() {} }, async () => final, DISCO);
    v.empezado = true; v.dir = dir; v.cortado = cortado;
    v.terminar(rs).then(() => {
      const hay = fs.existsSync(dir);
      if (hay !== queda) f.push(`${que}: la copia ${hay ? 'sigue' : 'ya no está'} y tenía que ${queda ? 'quedar' : 'quitarse'}`);
      if (dice && !logs.some((l) => l.includes('CONSERVADA') && l.includes(dir) && l.includes('NO la toca') && l.includes(`rm -rf ${JSON.stringify(dir)}`))) f.push(`${que}: no dice que la conserva, dónde está, que --limpiar no la toca ni la orden con la ruta entre comillas`);
      if (!dice && logs.some((l) => /CONSERVADA|DEJADA/.test(l))) f.push(`${que}: dice que la dejó y se tenía que quitar`);
      fs.rmSync(dir, { recursive: true, force: true }); ok();
    }, (e) => { f.push(`${que}: ${String(e?.message ?? e).slice(0, 120)}`); fs.rmSync(dir, { recursive: true, force: true }); ok(); });
  });
  return (async () => {
    await escenario('todo en verde', { rs: [{ grupo: 'alreves', ok: true }], queda: false, dice: false });
    await escenario('una suite al revés en rojo', { rs: [{ grupo: 'alreves', ok: false }], queda: false, dice: false });
    await escenario('la pasada final de guardianes en rojo', { final: { grupo: 'alreves', ok: false }, queda: false, dice: false });
    await escenario('el carril cortado', { cortado: 'el árbol no volvió a la huella inicial', queda: false, dice: false });
    await escenario('una de punta a punta en rojo (no es del carril)', { rs: [{ grupo: 'fase6', ok: false }], queda: false, dice: false });
    await escenario('en rojo y con apartados', { rs: [{ grupo: 'alreves', ok: false }], apartados: true, queda: true, dice: true });
    return f;
  })();
};

const deWorktrees = () => {
  const f = [], base = fs.mkdtempSync(path.join(os.tmpdir(), 'alreves9bdisco-'));
  try {
    const repo = path.join(base, 'repo'); fs.mkdirSync(repo);
    const g = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${String(r.stderr).slice(0, 120)}`); return String(r.stdout).trim(); };
    g(repo, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'a'), '1'); g(repo, 'add', '.'); g(repo, 'commit', '-qm', 'A'); const A = g(repo, 'rev-parse', 'HEAD');
    fs.writeFileSync(path.join(repo, 'a'), '2'); g(repo, 'commit', '-qam', 'B'); const B = g(repo, 'rev-parse', 'HEAD');
    g(repo, 'update-ref', 'refs/remotes/origin/main', B);
    const w = (n, c) => { const d = path.join(repo, '.claude', 'worktrees', n); g(repo, 'worktree', 'add', '-q', d, '-b', `w-${n}`, c); return d; };
    w('igual', B); w('viejo', A); const propio = w('propio', B);
    fs.writeFileSync(path.join(propio, 'b'), 'x'); g(propio, 'add', '.'); g(propio, 'commit', '-qm', 'C');
    delete require.cache[require.resolve('../lib/disco.cjs')]; // con el defecto sembrado, el archivo de ahora
    const hay = require('../lib/disco.cjs').worktreesUnidos(repo) ?? [];
    const rutas = hay.map((x) => path.basename(x.ruta));
    if (rutas.join() !== 'viejo') f.push(`sugiere ${JSON.stringify(rutas)} y solo tenía que sugerir «viejo» (unido a main y con la cabeza antigua); «igual» no tiene trabajo propio y «propio» no está unido`);
  } catch (e) { f.push(`no corrió: ${String(e?.message ?? e).slice(0, 160)}`); } finally { fs.rmSync(base, { recursive: true, force: true }); }
  return f;
};

const SUBIR = `
import { pathToFileURL } from 'node:url';
const m = await import(pathToFileURL(${JSON.stringify(path.join(R, S))}).href);
const f = [], mal = (x) => f.push(x);
const poco = m.comprobarDisco({ conCopia: true, env: { ...process.env, PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '10' } });
if (poco.ok || !/^FALTA: poco disco libre: no lancé nada/.test(poco.linea) || !/node pruebas\\/correr\\.mjs --limpiar/.test(poco.linea)) mal('comprobarDisco con poco espacio no da FALTA con el mensaje y las órdenes');
const mucho = m.comprobarDisco({ conCopia: false, env: { ...process.env, PRUEBAS_DISCO_LIBRE_SIMULADO_MB: '1000000' } });
if (!mucho.ok || !/\\(simulado\\)/.test(mucho.linea)) mal('comprobarDisco con mucho espacio no da CORRIÓ con «(simulado)»');
if (typeof m.ioLanzar().disco !== 'function') mal('ioLanzar no trae disco');
process.env.PRUEBAS_DISCO_LIBRE_SIMULADO_MB = '10';
const E2E = 'pruebas/alreves/alrevesX.cjs'; // al revés: no mira el servidor de desarrollo, así que el disco es lo primero que se pregunta
let lanzadas = 0; const dichas = [];
const io = { catalogo: () => m.catalogoDe([E2E]), buscar: () => () => [], duraciones: () => ({}), pruebas: {}, limpio: () => true, decir: (l) => dichas.push(String(l)), disco: m.ioLanzar().disco };
let ok = null;
try { ok = await m.antesDeLanzar({ archivos: [E2E], head: 'a'.repeat(40), io, ci: { lanzar: () => { lanzadas++; }, cancelar: async () => true } }); } catch (e) { mal('antesDeLanzar lanzó un error en vez de negarse antes: ' + String(e?.message ?? e).slice(0, 100)); }
if (ok !== false || lanzadas) mal('antesDeLanzar con poco disco: devolvió ' + ok + ' y lanzó la corrida del CI ' + lanzadas + ' vez/veces');
if (!dichas.some((l) => /^FALTA: poco disco libre/.test(l))) mal('antesDeLanzar no dijo el FALTA de poco disco');
let locales = 0; const dd = [];
const p = { head: 'a'.repeat(40), archivos: [E2E], c: { clases: [], soloDocumentos: false, noDiseno: 'x', diseno: false }, d: { pruebas: [{ nombre: 'alrevesX', carril: 'alreves', archivo: E2E }], errores: [], alrevesEntero: false }, local: { n: 1, seg: 30, lista: [{ nombre: 'evt6c' }] }, ex: { locales: ['tipos', 'guardianes', 'textos'], corrida: 'dirigida' } };
const io2 = { rama: 'x', decir: (l) => dd.push(String(l)), base: () => [{ ok: true, linea: 'CORRIÓ: a.' }], main: async () => ({ estado: 'verde' }), planear: async () => p, locales: async () => { locales++; return []; }, limpio: () => true, pruebas: {}, evidencia: async () => ({ hallada: null, cadena: null, motivos: [], motivosCadena: [] }), disco: m.ioLanzar().disco };
try { const r = await m.decidirSubida({ io: io2 }); if (locales || r.empujar || r.falta < 1) mal('decidirSubida con poco disco: corrió ' + locales + ' paso(s) local(es) o dejó empujar'); } catch (e) { mal('decidirSubida lanzó un error: ' + String(e?.message ?? e).slice(0, 100)); }
console.log(JSON.stringify(f));
`;
const deSubir = () => ultimaLineaJson(spawnSync('node', ['--input-type=module', '-e', SUBIR], { cwd: R, encoding: 'utf8', env: entornoLimpio(), timeout: 120000 }));

const VERDAD = { limite: deLimite, correr: deCorrer, limpiar: deLimpiar, terminar: deTerminar, subir: deSubir, worktrees: deWorktrees };
const textos = {
  limite: 'el límite: la copia medida + 512 MB + 256 MB; 1 MB menos se niega y lo exacto sigue; el espacio simulado manda; sin statfs, df',
  correr: 'el corredor con poco disco simulado sale con 2, con el mensaje y las órdenes, sin crear la salida ni lanzar nada',
  limpiar: '--limpiar en un tmpdir de juguete borra solo copias sin corredor vivo y alparar viejas, y dice lo que borró',
  terminar: 'terminar: la copia de referencia se quita siempre (bien o mal) salvo con apartados, y entonces dice la orden exacta con la ruta entre comillas',
  worktrees: 'worktrees: no sugiere quitar el recién creado (cabeza de main) ni el que tiene trabajo propio, sí el unido y antiguo',
  subir: 'subir con poco disco simulado: comprobarDisco da FALTA, antesDeLanzar no lanza el CI y decidirSubida no corre nada',
};

// ── la suite ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
let bien = 0, total = 0;
const correr = () => {
  try { if (soloTextos) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return [false, '']; }
  catch (e) { const err = String(e.stderr); const l = err.split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
(async () => {
  if (!soloTextos) for (const k of Object.keys(VERDAD)) { total++; const f = await VERDAD[k](); if (!f.length) { bien++; console.log(`  ✓ de verdad, ${textos[k]}`); } else console.log(`  ✗ de verdad, sin defecto, ${k} falla: ${f.join('; ').slice(0, 400)}`); }
  for (const [f, a, b, verdad] of casos) {
    const ruta = path.join(R, f);
    if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r, v = null; try { r = correr(); if (verdad && !soloTextos) v = await VERDAD[verdad](); } finally { fs.writeFileSync(ruta, orig); }
    informe(`${f.split('/').pop()}: ${a.slice(0, 44).replace(/\n/g, ' ')}`, r);
    if (verdad && !soloTextos) { total++; if (v.length) { bien++; console.log(`  ✓ de verdad (${verdad}) también cae (${v[0].slice(0, 90)})`); } else console.log(`  ✗ de verdad (${verdad}) NO cayó con el defecto sembrado`); }
  }
  LOTE.cerrar();
  const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
  console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === total && limpio ? 0 : 1);
})();
