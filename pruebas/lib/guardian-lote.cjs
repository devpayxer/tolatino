// 29 nov · LAUNCH 9b (herramientas) · Un guardián varias veces sin pagar su arranque cada vez.
// Una suite al revés lanza `node guardianes/run.mjs --solo X` por cada caso (alreves9bfusion: ~140 casos del mismo puñado de guardianes): el arranque de
// run.mjs son ~3 s sin carga y ~10 s con ella, y era casi todo el tiempo de la suite. Aquí cada guardián tiene UN proceso (`--solo X --servir <carpeta>`)
// que repite su pasada cada vez que la suite se lo pide, por dos tuberías con nombre (síncronas: las suites son síncronas).
//   - Cada pasada es de verdad: run.mjs vuelve a listar el árbol y a leer del disco (no guarda ningún veredicto). La suite sigue siendo quien escribe
//     el defecto y lo quita: las escrituras pasan por la precarga del corredor (diario del árbol), como siempre.
//   - Lo que devuelve es lo mismo que `execSync('node guardianes/run.mjs --solo X')`: código de salida y salida de error (el renglón [X] del guardián).
//   - Si el proceso muere, no contesta en 3 min o no arrancó, se cuenta como un fallo SIN renglón (el caso no cuenta como cazado) y se dice en la salida.
//   - Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) no se usa: ahí la precarga de textos contesta por su cuenta y no corre ningún guardián.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ESPERA_MS = 180000;
const pausa = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const vivo = (pid) => { try { return !/^\d+ \(.*\) [ZX]/.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } };
const trabajadores = new Map();

function arrancar(g, cwd) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guardian-lote-'));
  for (const n of ['entrada', 'salida']) cp.execFileSync('mkfifo', [path.join(dir, n)]);
  const logFd = fs.openSync(path.join(dir, 'error.log'), 'w');
  const hijo = cp.spawn('node', ['guardianes/run.mjs', '--solo', g, '--servir', dir], { cwd, stdio: ['ignore', logFd, logFd] });
  fs.closeSync(logFd);
  hijo.unref();
  let fin = false; hijo.on('exit', () => { fin = true; });
  // La suite abre las dos puntas sin bloquear (lectura/escritura la de entrada, lectura sin espera la de salida): si el hijo no arranca no se queda colgada.
  const entrada = fs.openSync(path.join(dir, 'entrada'), fs.constants.O_RDWR);
  const salida = fs.openSync(path.join(dir, 'salida'), fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  const w = { g, dir, pid: hijo.pid, entrada, salida, hijo, vivo: () => !fin && vivo(hijo.pid), resto: '' };
  trabajadores.set(g, w);
  return w;
}
function cerrarUno(w) {
  trabajadores.delete(w.g);
  for (const fd of [w.entrada, w.salida]) { try { fs.closeSync(fd); } catch { /* ya cerrado */ } }
  try { w.hijo.kill('SIGKILL'); } catch { /* ya murió */ }
  try { fs.rmSync(w.dir, { recursive: true, force: true }); } catch { /* nada */ }
}
function cerrar() { for (const w of [...trabajadores.values()]) cerrarUno(w); }
process.on('exit', cerrar);

// Una pasada del guardián g en cwd. Devuelve { status, stdout, stderr } o lanza lo mismo que execSync (con .status, .stderr, .stdout) si el guardián falla.
function pasada(g, cwd) {
  const w = trabajadores.get(g) ?? arrancar(g, cwd);
  const roto = (que) => {
    let log = ''; try { log = fs.readFileSync(path.join(w.dir, 'error.log'), 'utf8').trim().split('\n').slice(-3).join(' | '); } catch { /* nada */ }
    cerrarUno(w);
    return { status: null, stdout: '', stderr: `guardian-lote: el proceso de ${g} ${que}${log ? ': ' + log.slice(0, 300) : ''}\n` };
  };
  const orden = Buffer.from('correr\n');
  try { fs.writeSync(w.entrada, orden); } catch (e) { return roto(`no recibió la orden (${e.code})`); }
  const limite = Date.now() + ESPERA_MS, buf = Buffer.alloc(65536);
  for (;;) {
    let n = 0;
    try { n = fs.readSync(w.salida, buf, 0, buf.length, null); } catch (e) { if (e.code !== 'EAGAIN') return roto(`falló al contestar (${e.code})`); }
    if (n > 0) {
      w.resto += buf.toString('utf8', 0, n);
      const k = w.resto.indexOf('\n');
      if (k >= 0) {
        const linea = w.resto.slice(0, k); w.resto = w.resto.slice(k + 1);
        let r; try { r = JSON.parse(linea); } catch { return roto('contestó algo que no se entiende'); }
        return { status: r.codigo, stdout: r.out ? r.out + '\n' : '', stderr: r.err ? r.err + '\n' : '' };
      }
      continue;
    }
    if (!w.vivo()) return roto('terminó sin contestar');
    if (Date.now() > limite) return roto(`no contestó en ${ESPERA_MS / 1000} s`);
    pausa(2);
  }
}
// Como execSync(`node guardianes/run.mjs --solo ${g}`): devuelve la salida si pasa y lanza un error con status/stderr/stdout si falla.
function correrGuardian(g, cwd) {
  const r = pasada(g, cwd);
  if (r.status === 0) return Buffer.from(r.stdout);
  const e = new Error(`guardián ${g}: código ${r.status}`);
  e.status = r.status; e.stdout = Buffer.from(r.stdout); e.stderr = Buffer.from(r.stderr);
  throw e;
}
module.exports = { correrGuardian, cerrar };
