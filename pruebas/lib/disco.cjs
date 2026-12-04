// 29 nov · LAUNCH 9b (herramientas) · El disco se mira ANTES de empezar, no a medias.
// Qué pasó (29 nov): `subir.mjs --dirigida` lanzó el corredor; este hizo la pasada de guardianes (130 s) y cayó en «arbol-inicio: ENOSPC: no space
// left on device, copyfile» al copiar el árbol de referencia a /tmp/tolatino-alreves-ref-*. El disco tenía 900 MB libres y la copia ocupa ~950 MB
// (el árbol de la copia principal, con sus demos de infra/pruebas/demos, que están fuera de git pero dentro de la huella). Ninguna prueba corrió y
// subir.mjs canceló la corrida del CI que ya había lanzado: ~5 min perdidos sin saber antes que faltaba disco.
// Aquí vive lo que usan pruebas/correr.mjs y scripts/ci/subir.mjs (guardián discoLibreAntesDeEmpezar; al revés, alreves9bdisco):
//   comprobar()  cuánto hay libre donde se escribe y cuánto hace falta; si falta, el mensaje con qué ocupa espacio y las órdenes para liberarlo.
//   limpiar()    lo ÚNICO que se borra solo cuando el usuario lo pide (`node pruebas/correr.mjs --limpiar`): copias de referencia sin proceso vivo y
//                carpetas «alparar» viejas, en el tmpdir. Nunca toca bases, volúmenes ni worktrees: de eso solo se DICE la orden.
// El mínimo (medido el 29 nov, copia principal de 6 669 archivos):
//   tmpdir  = lo que ocupa la copia del árbol (estimarCopiaMB: la misma lista que la huella, cada archivo redondeado a bloques de 4 KiB; hoy ~950 MB)
//             + MARGEN_MB (512). El margen cubre lo que escribe una corrida además de la copia (huella.json ~1 MB, el diario de restauración, las
//             carpetas temporales de las suites al revés, la salida de las pasadas de guardianes) y lo que otras sesiones gastan en la misma máquina
//             mientras corre (el 29 nov había 900 MB libres y la copia pedía ~950: sin margen no hay holgura para nada de esto). Sin copia (solo punta a punta, o los pasos locales de la
//             subida): solo el margen.
//   salida  = MIN_SALIDA_MB (256) en $PRUEBAS_SALIDA: una corrida completa deja ~3 MB en res/ (medido: 3,2 MB), y los archivos que crecen al lado
//             (consultas-ejecutadas.jsonl, ~100 MB; build.log, la salida de las capturas) ocupan el resto con holgura del doble.
//   Si tmpdir y la salida están en el mismo disco, las dos necesidades se suman (una sola comprobación).
// Para probarlo sin llenar el disco: PRUEBAS_DISCO_LIBRE_SIMULADO_MB=<n> hace que todos los discos «tengan» n MB libres (solo para pruebas; el mensaje
// lo dice), o se inyecta `libre` (función dir → MB) en comprobar().
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');

const MB = 1024 * 1024;
const MARGEN_MB = 512;
const MIN_SALIDA_MB = 256;
const SIMULADO = 'PRUEBAS_DISCO_LIBRE_SIMULADO_MB';
const REF = 'tolatino-alreves-ref-', PARAR = 'tolatino-alparar-';
const NOMBRE_REF = /^tolatino-alreves-ref-[A-Za-z0-9]{6}$/, NOMBRE_PARAR = /^tolatino-alparar-[A-Za-z0-9]{6}$/;
// Una copia de referencia con el pid de su corredor ya muerto no se usa; sin pid (de antes de este cambio) solo cuando es vieja de verdad (una corrida
// del carril dura minutos; cada prueba tiene tope de 25 min). Las carpetas «alparar» las crea una suite al revés de pocos minutos.
const EDAD_REF_SIN_PID_MS = 12 * 3600e3, EDAD_PARAR_MS = 3600e3;
const ARCHIVO_PID = 'corredor.pid';

const dirDe = (d) => { let x = path.resolve(d); while (!fs.existsSync(x) && path.dirname(x) !== x) x = path.dirname(x); return x; };

/* MB libres en el disco donde se escribe `dir` (o en su carpeta existente más cercana). fs.statfsSync (Node >= 18.15) y, si no hay, `df -Pk`.
   → { mb, como } o { mb: null, como } si no se pudo saber (quien llama NO se niega por eso: dice que no pudo mirar). */
function libreMB(dir, { env = process.env } = {}) {
  const sim = env[SIMULADO] !== undefined && env[SIMULADO] !== '' && Number.isFinite(Number(env[SIMULADO])) ? Number(env[SIMULADO]) : null;
  const real = medirReal(dir);
  // Lo simulado solo puede QUITAR espacio (el menor entre lo real y lo simulado): nunca da más del que hay.
  if (sim !== null) return { mb: real.mb === null ? sim : Math.min(real.mb, sim), como: 'simulado' };
  return real;
}
function medirReal(dir) {
  const d = dirDe(dir);
  if (typeof fs.statfsSync === 'function') {
    try { const s = fs.statfsSync(d); return { mb: Math.floor((Number(s.bavail) * Number(s.bsize)) / MB), como: 'statfs' }; } catch { /* sigue con df */ }
  }
  try {
    const out = cp.execFileSync('df', ['-Pk', d], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop().trim().split(/\s+/);
    const kb = Number(out[3]);
    if (Number.isFinite(kb)) return { mb: Math.floor(kb / 1024), como: 'df' };
  } catch { /* nada */ }
  return { mb: null, como: 'no se pudo medir' };
}

/* Lo que ocupará la copia de referencia: los archivos que recorre la huella (pruebas/lib/arbol.cjs: mismas carpetas saltadas, sin entrar a otra copia
   de trabajo), cada uno redondeado a bloques de 4 KiB. Solo lstat: no lee ni suma bytes de contenido. En MB, redondeado hacia arriba. */
function estimarCopiaMB(raiz) {
  const { SALTAR } = require('./arbol.cjs');
  let bytes = 0;
  const ir = (abs) => {
    let hijos; try { hijos = fs.readdirSync(abs, { withFileTypes: true }); } catch { return; }
    for (const h of hijos) {
      const p = path.join(abs, h.name);
      if (h.isDirectory()) {
        if (SALTAR.has(h.name) || fs.existsSync(path.join(p, '.git'))) continue;
        ir(p);
      } else {
        try { const st = fs.lstatSync(p); if (st.isFile()) bytes += Math.ceil(st.size / 4096) * 4096; } catch { /* desapareció */ }
      }
    }
  };
  ir(raiz);
  return Math.ceil(bytes / MB);
}

const mismoDisco = (a, b) => { try { return fs.statSync(dirDe(a)).dev === fs.statSync(dirDe(b)).dev; } catch { return false; } };

const duMB = (dir) => {
  try { const o = cp.execFileSync('du', ['-sk', dir], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }); return Math.ceil(Number(o.split(/\s/)[0]) / 1024); } catch { return null; }
};
const vivoCorredor = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  let c;
  try { c = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); }
  catch (e) {
    if (e.code !== 'ENOENT') return true; // sin permiso para mirar: se cuenta como vivo (lo seguro)
    if (fs.existsSync('/proc/self')) return false; // hay /proc y ese pid no está
    try { process.kill(pid, 0); return true; } catch (k) { return k.code === 'EPERM'; } // sin /proc: la señal 0
  }
  return /correr\.mjs/.test(c); // un pid reusado por otro programa no cuenta como el corredor
};

/* Las copias de referencia y las carpetas «alparar» del tmpdir, con lo que se sabe de cada una.
   → [{ ruta, tipo: 'ref' | 'parar', mb, borrable, motivo }]. Solo nombres EXACTOS (prefijo + 6 letras de mkdtemp), solo carpetas reales (no enlaces). */
function copiasViejas({ tmp = os.tmpdir(), ahora = Date.now(), medir = true } = {}) {
  const res = [];
  let nombres = []; try { nombres = fs.readdirSync(tmp); } catch { return res; }
  for (const n of nombres.sort()) {
    const tipo = NOMBRE_REF.test(n) ? 'ref' : NOMBRE_PARAR.test(n) ? 'parar' : null;
    if (!tipo) continue;
    const ruta = path.join(tmp, n);
    let st; try { st = fs.lstatSync(ruta); } catch { continue; }
    if (!st.isDirectory()) continue;
    const edad = ahora - st.mtimeMs;
    let borrable = false, motivo = '';
    if (tipo === 'parar') {
      borrable = edad > EDAD_PARAR_MS; motivo = borrable ? 'carpeta de una prueba parada, de hace más de 1 h' : 'reciente: puede ser de una prueba que corre ahora';
    } else if (fs.existsSync(path.join(ruta, 'apartados'))) {
      motivo = 'tiene «apartados» (archivos nuevos de una suite que alguien debe mirar): se mira y se borra a mano';
    } else {
      let pid = null; try { pid = Number(fs.readFileSync(path.join(ruta, ARCHIVO_PID), 'utf8').trim()); } catch { /* sin pid: de antes */ }
      if (pid) { const vivo = vivoCorredor(pid); borrable = !vivo; motivo = vivo ? `su corredor (pid ${pid}) sigue vivo` : `su corredor (pid ${pid}) ya no corre`; }
      else { borrable = edad > EDAD_REF_SIN_PID_MS; motivo = borrable ? 'sin pid de corredor y de hace más de 12 h' : 'sin pid de corredor y reciente: puede ser de una corrida viva'; }
    }
    res.push({ ruta, tipo, mb: medir ? duMB(ruta) : null, borrable, motivo });
  }
  return res;
}

/* `node pruebas/correr.mjs --limpiar` · Borra SOLO lo que seguro no se usa (copiasViejas().borrable) y dice lo que borró y lo que dejó. Nada más: ni
   bases, ni volúmenes, ni worktrees. → { borradas: [..], dejadas: [..], liberadoMB, lineas: [..] }. */
function limpiar({ tmp = os.tmpdir(), ahora = Date.now(), borrar = (r) => fs.rmSync(r, { recursive: true, force: true }) } = {}) {
  const todas = copiasViejas({ tmp, ahora }), borradas = [], dejadas = [], lineas = [];
  let libre = 0;
  for (const c of todas) {
    if (!c.borrable) { dejadas.push(c); continue; }
    try { borrar(c.ruta); borradas.push(c); libre += c.mb ?? 0; } catch (e) { dejadas.push({ ...c, motivo: `no se pudo borrar: ${String(e?.message ?? e).slice(0, 120)}` }); }
  }
  for (const c of borradas) lineas.push(`  borrada ${c.ruta} (${c.mb ?? '?'} MB; ${c.motivo})`);
  for (const c of dejadas.slice(0, 10)) lineas.push(`  dejada  ${c.ruta} (${c.mb ?? '?'} MB; ${c.motivo})`);
  if (dejadas.length > 10) lineas.push(`  … y ${dejadas.length - 10} más dejadas (en uso, recientes o con apartados)`);
  lineas.push(borradas.length ? `--limpiar: ${borradas.length} carpeta(s) borrada(s), ~${libre} MB liberados en ${tmp}` : `--limpiar: nada que borrar con seguridad en ${tmp}`);
  lineas.push('  (solo copias de referencia sin proceso vivo y carpetas «alparar» viejas; no toca bases, volúmenes de Docker ni worktrees)');
  return { borradas, dejadas, liberadoMB: libre, lineas };
}

const ejecutar = (cmd, args, cwd) => { try { return cp.execFileSync(cmd, args, { cwd, encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

/* Contenedores tlprueba-* parados (con la orden para quitarlos y la de su volumen) y worktrees de .claude/worktrees ya unidos a origin/main. Solo mira: no borra. */
function contenedoresParados(cwd) {
  const o = ejecutar('docker', ['ps', '-a', '--filter', 'name=tlprueba-', '--filter', 'status=exited', '--filter', 'status=created', '--format', '{{.Names}}'], cwd);
  return o === null ? null : o.split('\n').map((x) => x.trim()).filter(Boolean);
}
function worktreesUnidos(raiz) {
  const o = ejecutar('git', ['worktree', 'list', '--porcelain'], raiz);
  if (o === null) return null;
  const principal = ejecutar('git', ['rev-parse', 'origin/main'], raiz)?.trim();
  if (!principal) return null;
  const hechos = [];
  for (const bloque of o.split('\n\n')) {
    const w = /^worktree (.+)$/m.exec(bloque)?.[1], cab = /^HEAD ([0-9a-f]{40})$/m.exec(bloque)?.[1], rama = /^branch refs\/heads\/(.+)$/m.exec(bloque)?.[1] ?? null;
    if (!w || !cab || !/[\\/]\.claude[\\/]worktrees[\\/]/.test(w) || path.resolve(w) === path.resolve(raiz)) continue;
    if (cab === principal) continue; // sin trabajo propio (recién creado desde main, de otra sesión): no se sugiere quitarlo
    if (ejecutar('git', ['merge-base', '--is-ancestor', cab, 'origin/main'], raiz) === null) continue; // no unida (o no se pudo saber): no se sugiere
    hechos.push({ ruta: w, rama });
  }
  return hechos;
}

/* El texto de la negativa: qué ocupa espacio y cómo liberarlo, con órdenes exactas. Solo mira y dice; nada se borra solo. */
function mensajeFalta({ raiz, comprobados, copiaMB, conCopia, simulado, parados }) {
  const L = [];
  const mal = comprobados.filter((c) => !c.ok);
  L.push(`poco disco libre: no lancé nada (ni guardianes ni la corrida del CI)${simulado ? ' [espacio SIMULADO con ' + SIMULADO + ']' : ''}`);
  for (const c of comprobados) L.push(`  ${c.ok ? 'bien ' : 'FALTA'} ${c.dirs.join(' + ')}: ${c.libreMB === null ? 'no pude medirlo' : `${c.libreMB} MB libres${c.simulado ? ' (simulado)' : ''}`}, hacen falta ${c.necesitaMB} MB (${c.porque})`);
  if (conCopia) L.push(`  la copia de referencia del árbol ocupa ~${copiaMB} MB: son los archivos de la huella (lo de git y lo que no, como infra/pruebas/demos) más un margen de ${MARGEN_MB} MB`);
  L.push('Qué ocupa espacio y cómo liberarlo (esto solo lo dice; nada se borra solo):');
  const viejas = copiasViejas({ medir: true });
  L.push('1. Copias viejas en el tmpdir (/tmp/tolatino-alreves-ref-* y /tmp/tolatino-alparar-*):');
  if (!viejas.length) L.push('   (no hay ninguna ahora)');
  // Las que se pueden borrar primero (y las más grandes): son las que liberan; el resto, resumido.
  const ordenadas = [...viejas].sort((a, b) => (b.borrable - a.borrable) || ((b.mb ?? 0) - (a.mb ?? 0)));
  for (const c of ordenadas.slice(0, 10)) L.push(`   ${c.borrable ? 'se puede borrar' : 'NO se toca    '} ${c.ruta} (${c.mb ?? '?'} MB; ${c.motivo})`);
  if (ordenadas.length > 10) L.push(`   … y ${ordenadas.length - 10} más (${ordenadas.slice(10).filter((c) => c.borrable).length} de ellas se pueden borrar)`);
  L.push('   borra solo las que seguro no se usan (sin proceso vivo): node pruebas/correr.mjs --limpiar');
  const total = viejas.filter((c) => c.borrable).reduce((s, c) => s + (c.mb ?? 0), 0);
  if (total) L.push(`   (borraría ~${total} MB)`);
  L.push('2. Contenedores de pruebas parados y sus volúmenes (se pierde su base: se recrea con bash pruebas/servir/base.sh):');
  const par = parados !== undefined ? parados : contenedoresParados(raiz);
  if (par === null || !par.length) L.push(`   (${par === null ? 'no pude preguntar a Docker' : 'ninguno parado ahora'}) mira: docker ps -a --filter "name=tlprueba-" --filter "status=exited"`);
  L.push('   por cada uno parado: docker rm -v <nombre> && docker volume rm <nombre>-data');
  for (const n of par ?? []) L.push(`   docker rm -v ${n} && docker volume rm ${n}-data   (el volumen puede no existir: es el de las bases)`);
  L.push('   y lo que Docker ya no usa: docker system df');
  L.push('3. Worktrees de ramas ya unidas a main (carpetas de .claude/worktrees):');
  const wt = worktreesUnidos(raiz);
  if (wt === null || !wt.length) L.push(`   (${wt === null ? 'no pude preguntar a git' : 'ninguno unido ahora'})`);
  L.push('   mira cuáles: git worktree list ; git branch --merged origin/main');
  L.push('   por cada uno unido y que nadie use: git worktree remove <carpeta> && git branch -d <rama>');
  for (const w of (wt ?? []).slice(0, 10)) L.push(`   git worktree remove ${w.ruta}${w.rama ? ` && git branch -d ${w.rama}` : ''}`);
  if ((wt ?? []).length > 10) L.push(`   … y ${wt.length - 10} más (git worktree list)`);
  if ((wt ?? []).length) L.push('   (mira antes que ninguna sesión use esa carpeta: «unida» incluye una rama recién creada sin cambios)');
  if (mal.some((c) => c.dirs.some((d) => /tolatino-pruebas|PRUEBAS_SALIDA/.test(d)))) L.push('   (la salida de las pruebas, $PRUEBAS_SALIDA, también crece: capturas en cap/, recursos/ y consultas-*.jsonl se pueden borrar entre corridas)');
  L.push('Cuando haya sitio, repite la misma orden.');
  return L.join('\n');
}

/* La comprobación. opciones:
     raiz      la copia de trabajo (para estimar lo que ocupa la copia de referencia)
     conSalida false si lo que corre no escribe en $PRUEBAS_SALIDA (tipos, guardianes y textos de la subida): no se le pide su sitio
     conCopia  true si va a correr el carril «al revés» (copia de referencia en el tmpdir) — false: solo el margen
     salida    $PRUEBAS_SALIDA (por defecto <tmpdir>/tolatino-pruebas, como el corredor)
     tmp       el tmpdir (por defecto os.tmpdir())
     libre     inyectable: (dir) => MB libres (o null)
     copiaMB   inyectable: lo que ocupa la copia (los casos)
     env       el entorno (PRUEBAS_DISCO_LIBRE_SIMULADO_MB)
     parados   inyectable (3 dic): los contenedores tlprueba-* parados que el mensaje lista ([] ninguno, null «no pude preguntar a Docker»); sin
               darlo, se le pregunta a Docker. Los casos lo dan para no depender de lo que haya parado en la máquina.
   → { ok, comprobados: [{ dirs, libreMB, necesitaMB, ok, porque }], copiaMB, mensaje }. Si no se puede medir un disco, NO se niega (no se sabe): dice que no pudo. */
function comprobar({ raiz, conCopia = false, conSalida = true, salida, tmp = os.tmpdir(), libre, copiaMB, env = process.env, parados } = {}) {
  const sal = path.resolve(salida || env.PRUEBAS_SALIDA || path.join(tmp, 'tolatino-pruebas'));
  const copia = conCopia ? (copiaMB ?? estimarCopiaMB(raiz)) : 0;
  const mide = (d) => { const m = libre ? libre(d) : libreMB(d, { env }).mb; return Number.isFinite(m) ? m : null; };
  const simulado = env[SIMULADO] !== undefined && env[SIMULADO] !== '' && !libre;
  const pedidos = [];
  const delTmp = { dirs: [tmp], necesitaMB: copia + MARGEN_MB, porque: conCopia ? `copia del árbol ${copia} + margen ${MARGEN_MB}` : `margen ${MARGEN_MB}` };
  const delSal = { dirs: [sal], necesitaMB: MIN_SALIDA_MB, porque: `salida de las pruebas ${MIN_SALIDA_MB}` };
  if (!conSalida) pedidos.push(delTmp); // solo tipos, guardianes y textos: no escriben en la salida de las pruebas
  else if (mismoDisco(tmp, sal)) pedidos.push({ dirs: [tmp, sal], necesitaMB: delTmp.necesitaMB + delSal.necesitaMB, porque: `${delTmp.porque} + ${delSal.porque}; mismo disco` });
  else pedidos.push(delTmp, delSal);
  const comprobados = pedidos.map((p) => { const l = mide(p.dirs[0]); return { ...p, libreMB: l, simulado, ok: l === null || l >= p.necesitaMB }; });
  const ok = comprobados.every((c) => c.ok);
  return { ok, comprobados, copiaMB: copia, mensaje: ok ? '' : mensajeFalta({ raiz, comprobados, copiaMB: copia, conCopia, simulado, parados }) };
}

/* La línea de una comprobación en verde (para decirlo en la salida). */
const linea = (r) => `disco: ${r.comprobados.map((c) => `${c.libreMB === null ? '?' : c.libreMB} MB libres${c.simulado ? ' (simulado)' : ''} de ${c.necesitaMB} necesarios en ${c.dirs[0]}`).join(' · ')}`;

module.exports = { comprobar, limpiar, copiasViejas, worktreesUnidos, estimarCopiaMB, libreMB, linea, MARGEN_MB, MIN_SALIDA_MB, SIMULADO, ARCHIVO_PID, REF, PARAR };
