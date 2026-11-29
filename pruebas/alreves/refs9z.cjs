// 29 nov · Referencias compartidas (pruebas/lib/arbol.cjs: refsCompartidas, entornoGuardia; pruebas/lib/guardia-refs/): de verdad, en un repo de prueba
// (fuera del repo) con un remoto, dos copias de trabajo que comparten las referencias (la sesión que corre la suite y «otra sesión») y los ganchos de git
// reales. Lo que tiene que pasar:
//   - otra sesión sube a mitad (un push de verdad desde su copia): origin/pruebas avanza, la huella no cambia y no es roja;
//   - la suite empuja de verdad (git push con el entorno de la guardia): el gancho pre-push lo aborta, el remoto no se mueve y es roja;
//   - la suite mueve la referencia (update-ref hacia atrás o hacia delante): el gancho lo aborta, no se mueve y es roja;
//   - un cambio que no es un avance sin intentos (la guardia saltada): roja; un avance sin intentos: de otra sesión;
//   - la guardia solo actúa en el repo real: en otro repo (los de juguete de las demás suites) la misma operación pasa.
// Guardián: alrevesRefsAjenas.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync, spawnSync } = require('child_process');
const A = require('../lib/arbol.cjs');
let bien = 0, total = 0;
const ok = (c, que) => { total++; if (c) bien++; console.log(`  ${c ? '✓' : '✗'} ${que}`); };
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'refs9z-'));
const T = path.join(base, 'real'), T2 = path.join(base, 'otra-sesion'), B = path.join(base, 'remoto.git'), J = path.join(base, 'juguete'), LOG = path.join(base, 'intentos.log');
const ENV0 = { ...process.env }; for (const k of Object.keys(ENV0)) if (/^(GIT_|ALREVES_)/.test(k)) delete ENV0[k];
const g = (cwd, env, ...a) => spawnSync('git', ['-c', 'user.email=prueba@ejemplo.invalid', '-c', 'user.name=prueba', '-c', 'commit.gpgsign=false', ...a], { cwd, env, encoding: 'utf8' });
const git = (cwd, ...a) => { const r = g(cwd, ENV0, ...a); if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
const ref = (cwd, r) => git(cwd, 'rev-parse', r);
const commit = (cwd, f, t) => { fs.writeFileSync(path.join(cwd, f), t); git(cwd, 'add', '-A'); git(cwd, 'commit', '-qm', t); };
try {
  git(base, 'init', '-q', '--bare', B);
  fs.mkdirSync(T); git(T, 'init', '-q', '-b', 'trabajo'); git(T, 'remote', 'add', 'origin', B);
  commit(T, 'a.txt', 'uno'); commit(T, 'a.txt', 'dos');
  git(T, 'push', '-q', 'origin', 'HEAD:refs/heads/pruebas'); git(T, 'push', '-q', 'origin', 'HEAD~1:refs/heads/produccion');
  git(T, 'worktree', 'add', '-q', '-b', 'otra', T2);
  const REF = 'refs/remotes/origin/pruebas', c2 = ref(T, REF);
  ok(ref(T2, REF) === c2, 'las dos copias de trabajo comparten origin/pruebas (como las de verdad)');
  const ini = A.huella(T), env = { ...ENV0, ...A.entornoGuardia(T, LOG, ENV0) };
  const juzga = () => A.refsCompartidas(T, ini, A.leerIntentos(LOG));

  // 1. Otra sesión sube a mitad (un push de verdad desde su copia, sin el entorno de la guardia).
  commit(T2, 'b.txt', 'tres de otra sesión'); git(T2, 'push', '-q', 'origin', 'HEAD:refs/heads/pruebas');
  const c3 = ref(T, REF);
  let c = juzga();
  ok(c3 !== c2 && c.rojas.length === 0 && c.ajenas.length === 1 && c.ajenas[0].a === c3, `otra sesión sube a mitad (${c2.slice(0, 7)} → ${c3.slice(0, 7)}): no es roja y se dice de quién fue`);
  ok(A.huella(T).digest === ini.digest && A.diferencias(ini, A.huella(T)).length === 0, 'y la huella del árbol no cambia por eso');
  c = juzga();
  ok(c.rojas.length === 0 && c.ajenas.length === 0, 'la siguiente suite se compara con lo que hay ahora (no repite el aviso)');

  // 2. La suite empuja de verdad: el gancho pre-push lo aborta ANTES de enviar nada.
  commit(T, 'a.txt', 'cuatro de la suite'); const c4 = ref(T, 'HEAD');
  const remotoAntes = git(B, 'rev-parse', 'refs/heads/pruebas');
  let r = g(T, env, 'push', 'origin', 'HEAD:refs/heads/pruebas');
  ok(r.status !== 0 && /guardia-refs/.test(r.stderr), `la suite que empuja: git push falla con el mensaje de la guardia (código ${r.status})`);
  ok(git(B, 'rev-parse', 'refs/heads/pruebas') === remotoAntes && ref(T, REF) === c3, 'el remoto y origin/pruebas siguen donde estaban (no se empujó nada)');
  c = juzga();
  ok(c.rojas.length === 1 && /empujar/.test(c.rojas[0].que), `y la suite es roja: ${c.rojas[0]?.ruta} ${c.rojas[0]?.que.slice(0, 70)}`);
  r = g(T, env, 'push', 'origin', 'HEAD:refs/heads/otra-rama');
  ok(r.status !== 0 && juzga().rojas.length === 1, 'empujar a otra rama del remoto también se aborta y es roja (cualquier push desde el repo real)');

  // 3. La suite mueve la referencia: hacia atrás, hacia delante y trayéndola (fetch).
  for (const [que, destino] of [['hacia atrás', 'HEAD~1'], ['hacia delante, a un avance exacto', c4]]) {
    r = g(T, env, 'update-ref', REF, destino);
    ok(r.status !== 0 && ref(T, REF) === c3, `update-ref ${que} desde la suite: el gancho lo aborta y la referencia no se mueve`);
    c = juzga(); ok(c.rojas.length === 1 && /intentó moverla/.test(c.rojas[0].que), `y la suite es roja (${c.rojas[0]?.que.slice(0, 60)})`);
  }
  git(T, 'push', '-q', '-f', 'origin', 'HEAD:refs/heads/pruebas'); git(T, 'update-ref', REF, c3); // el remoto va por delante de la referencia local (sin el entorno)
  r = g(T, env, 'fetch', 'origin', `+refs/heads/pruebas:${REF}`);
  ok(r.status !== 0 && ref(T, REF) === c3, `un fetch que la traería al día, desde la suite: abortado y la referencia no se mueve (código ${r.status})`);
  ok(juzga().rojas.length === 1, 'y la suite es roja');
  r = g(T, env, 'update-ref', '-d', 'refs/remotes/origin/produccion');
  ok(r.status !== 0 && ref(T, 'refs/remotes/origin/produccion') === git(B, 'rev-parse', 'refs/heads/produccion') && juzga().rojas.length === 1, 'borrar origin/produccion desde la suite: abortado y roja');

  // 4. Sin intentos (la guardia saltada a propósito): solo un avance cuenta como de otra sesión.
  git(T, 'update-ref', REF, 'HEAD~1'); // hacia atrás, sin el entorno
  c = juzga(); ok(c.rojas.length === 1 && /no es un avance/.test(c.rojas[0].que), `un cambio que NO es un avance y sin intentos es roja (${c.rojas[0]?.que.slice(0, 60)})`);
  git(T, 'update-ref', REF, c4); // un avance, sin el entorno
  c = juzga(); ok(c.rojas.length === 0 && c.ajenas.length === 1, 'un avance sin intentos es de otra sesión');
  git(T, 'update-ref', '-d', 'refs/remotes/origin/produccion'); // la borra alguien sin el entorno
  c = juzga(); ok(c.rojas.length === 1 && /no es un avance/.test(c.rojas[0].que), 'que desaparezca una referencia compartida (sin intentos) es roja');

  // 5. La guardia solo actúa en el repo real.
  fs.mkdirSync(J); git(J, 'init', '-q'); commit(J, 'x.txt', 'x'); commit(J, 'x.txt', 'y');
  r = g(J, env, 'update-ref', REF, 'HEAD~1');
  ok(r.status === 0 && ref(J, REF) === ref(J, 'HEAD~1'), 'en un repo de juguete (otro .git) la misma operación pasa: las demás suites no se ven afectadas');
  ok(A.leerIntentos(LOG).length === 0, 'y no deja intentos');
  // El entorno suma a un GIT_CONFIG_COUNT que ya hubiera, sin pisarlo.
  const e2 = A.entornoGuardia(T, LOG, { GIT_CONFIG_COUNT: '2' });
  ok(e2.GIT_CONFIG_COUNT === '3' && e2.GIT_CONFIG_KEY_2 === 'core.hooksPath' && e2.GIT_CONFIG_VALUE_2 === A.GUARDIA && !('GIT_CONFIG_KEY_0' in e2), 'entornoGuardia suma a un GIT_CONFIG_COUNT existente sin pisar sus claves');
  ok(['reference-transaction', 'pre-push'].every((h) => { try { fs.accessSync(path.join(A.GUARDIA, h), fs.constants.X_OK); return true; } catch { return false; } }), 'los dos ganchos existen y se pueden ejecutar');
} finally { fs.rmSync(base, { recursive: true, force: true }); }
console.log(`\n${bien}/${total} comprobaciones de las referencias compartidas`);
process.exit(bien === total ? 0 : 1);
