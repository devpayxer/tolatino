// Prueba al revés de los guardianes alrevesRefsAjenas y alrevesSinCarpetasSueltas (29 nov): una subida de otra sesión a mitad de una corrida no pone en
// rojo a una suite, y una suite que empuja o mueve origin/pruebas sí; una prueba al revés no deja carpetas en /tmp. Cada caso siembra un defecto en el
// corredor, la huella, los ganchos de git o la suite; el guardián debe fallar con SU renglón ([alrevesRefsAjenas] o el que nombre el 4.º elemento del
// caso); se restaura. El comportamiento de verdad (otra sesión que sube, una suite que empuja) lo prueba refs9z.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'alrevesRefsAjenas', C = 'pruebas/correr.mjs', A = 'pruebas/lib/arbol.cjs', H = 'pruebas/lib/guardia-refs/', RT = H + 'reference-transaction', PP = H + 'pre-push', S = 'pruebas/alreves/alrevesSeguro.cjs', RB = H + 'git-remote-guardia-bloqueado';
const casos = [
  [A, "const COMPARTIDAS = REFS.filter((r) => r.startsWith('refs/remotes/'));", 'const COMPARTIDAS = [];'],
  [A, 'Object.entries(refs).filter(([r]) => !COMPARTIDAS.includes(r)));', 'Object.entries(refs));'],
  [A, 'if (!COMPARTIDAS.includes(r) && a.refs[r] !== b.refs[r]) d.push', 'if (a.refs[r] !== b.refs[r]) d.push'],
  [A, "(antes === '-' || esAncestro(raiz, antes, ahora))", "(antes === '-' || true)"],
  [A, "if (i.ref === 'push') { rojas.push(", "if (i.ref === 'push') { [].push("],
  [A, 'if (!dicho.has(r)) rojas.push(', 'if (!dicho.has(r)) [].push('],
  [A, "['core.hooksPath', ganchos]", "['core.hooksPathX', ganchos]"],
  [A, 'GIT_CONFIG_COUNT: String(n + pares.length)', 'GIT_CONFIG_COUNT: String(1)'],
  [A, 'ALREVES_REFS_LOG: registro, PATH: ', 'ALREVES_REFS_LOG: registro, PATHX: '],
  [A, "['url.guardia-bloqueado:///.pushInsteadOf', u]", "['url.guardia-bloqueado:///.pushInsteadX', u]"],
  [A, "new Set(['https://github.com/', 'git@github.com:'])", "new Set(['https://github.com/'])"],
  [A, 'enCI = !!process.env.GITHUB_ACTIONS', 'enCI = false'],
  [A, '(antes === \'-\' || esAncestro(raiz, antes, ahora))', 'esAncestro(raiz, antes, ahora)'],
  [A, 'corta: true, que: enCI', 'que: enCI'],
  [A, "fs.copyFileSync(path.join(GUARDIA, f), path.join(dst, f))", "void 0"],
  [A, 'ALREVES_REFS_COMUN: gitComun(raiz)', "ALREVES_REFS_COMUN: ''"],
  [C, ', ...ARBOL.entornoGuardia(RAIZ, vigia.intentos, ENV, vigia.guardia) } : t.carril === "e2e"', ' } : t.carril === "e2e"'],
  [C, 'this.guardia = ARBOL.copiarGuardia(this.dir);', ''],
  [C, 'if (real.length) this.cortado = ', 'if (real.length) void ('],
  [C, 'd.push(...c.rojas);', 'void c.rojas;'],
  [C, 'this.intentos = join(this.dir, "refs-intentos.log");', ''],
  [C, 'ARBOL.refsCompartidas(RAIZ, this.ini, ARBOL.leerIntentos(this.intentos));', 'ARBOL.refsCompartidas(RAIZ, this.ini, []);'],
  [C, '} catch (e) { this.cortado = `no se pudo comprobar las referencias compartidas', '} catch (e) { this.cortado = `x'],
  [RT, '[ "$aqui" = "$ALREVES_REFS_COMUN" ] || exit 0', 'true'],
  [RT, '  exit 1\nfi', '  exit 0\nfi'],
  [RT, '[ "$1" = "prepared" ] || exit 0', '[ "$1" = "committed" ] || exit 0'],
  [RT, 'refs/remotes/origin/produccion|refs/remotes/origin/pruebas)', 'refs/remotes/origin/produccion)'],
  [RT, '>> "$ALREVES_REFS_LOG"', '>> /dev/null'],
  [RT, '', '', G, 'chmod'],
  [PP, '>&2\nexit 1\n', '>&2\nexit 0\n'],
  [PP, "url=$(printf '%s' \"$2\" | sed 's#//[^/@]*@#//#')", 'url="$2"'],
  [PP, 'printf \'push %s %s\\n\' "$1" "$url" >> "$ALREVES_REFS_LOG"\n', ''],
  [PP, '[ "$aqui" = "$ALREVES_REFS_COMUN" ] || exit 0', 'true'],
  [PP, '', '', G, 'chmod'],
  [RB, '', '', G, 'chmod'],
  [RB, 'exit 1\n', 'exit 0\n'],
  [RB, ">> \"$ALREVES_REFS_LOG\"", '>> /dev/null'],
  ['pruebas/alreves/alreves9blote.cjs', "const fs = require('fs'), os = require('os')", "process.env.GIT_CONFIG_COUNT = '0'; const fs = require('fs'), os = require('os')"],
  // Las carpetas sueltas (guardián alrevesSinCarpetasSueltas).
  [S, 'const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;', 'const soloTextos = false;', 'alrevesSinCarpetasSueltas'],
  [S, 'const PREFIJO = `tolatino-alparar-${process.pid}-`;', "const PREFIJO = 'tolatino-alparar-';", 'alrevesSinCarpetasSueltas'],
  [S, 'const quedan = alparar();', 'const quedan = [];', 'alrevesSinCarpetasSueltas'],
  ['pruebas/lib/alreves-sin-guardian.cjs', "Object.assign(fs, originales);", "", 'alrevesSinCarpetasSueltas'],
  ['pruebas/alreves/alreves9blote.cjs', 'fs.rmSync(tmp, { recursive: true, force: true });', 'void 0;', 'alrevesSinCarpetasSueltas'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b, g = G, modo] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  if (modo === 'chmod') {
    const m = fs.statSync(ruta).mode;
    // En el modo de solo textos (textos.cjs) no se escribe nada, tampoco el modo: el guardián no corre de verdad ahí.
    const real = !process.env.ALREVES_SOLO_TEXTOS;
    if (real) fs.chmodSync(ruta, 0o644);
    let r; try { r = correr(g); } finally { if (real) fs.chmodSync(ruta, m & 0o7777); }
    informe(g, `${f.split('/').pop()}: sin permiso de ejecución`, r);
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
