// Prueba al revés del guardián telefonoPruebaAvisaLlena (29 nov, LAUNCH 9b «La base local compartida se llena de teléfonos 570555»): los 10 000 números
// 570-555-XXXX de la base local se agotan (el 29 nov había 9 884 ocupados y din9t4 y fusion9b fallaron). El ayudante de pruebas/lib/telefono-libre.cjs avisa,
// una vez por proceso, al pasar del 90 % ocupado, con la orden exacta que recrea la base local, y su error final dice la misma orden; las 11 pruebas que
// armaban su propio telNuevo lo piden de ahí.
//   - guardián: se inyecta el defecto, el guardián debe fallar con SU renglón ([telefonoPruebaAvisaLlena]); se restaura. «crear»: se crea el archivo y se borra.
//   - de verdad: el aviso corre en un proceso aparte con la cuenta inventada (sin base): no avisa a 8 999, avisa a 9 000 con la orden, no avisa dos veces y el
//     error de «no queda» trae la misma orden. Con el defecto sembrado, esa comprobación también tiene que fallar.
const fs = require('fs'), path = require('path'), { spawnSync, execSync } = require('child_process');
const ENT = require('../lib/entorno.cjs');
const R = ENT.RAIZ;
const LOTE = require('../lib/guardian-lote.cjs');
const TBF = 'pruebas/lib/telefono-base.cjs';
const G = 'telefonoPruebaAvisaLlena', L = 'pruebas/lib/telefono-libre.cjs', D4 = 'pruebas/e2e/din9t4.cjs', NN = 'pruebas/lib/negocio-nuevo.cjs';
const INLINE = "const telNuevo = async () => { for (let i = 0; i < 400; i++) { const t = '570555' + String(Math.floor(Math.random() * 10000)).padStart(4, '0'); if (!esFijo(t) && !(await q1(`select 1 as x from users where phone = $1`, ['+1' + t]))) return '+1' + t; } throw new Error('no queda un teléfono 570-555 libre'); };";
// [archivo, texto a cambiar, reemplazo, ¿el aviso de verdad también tiene que fallar?]
const casos = [
  [TBF, 'UMBRAL = 0.9', 'UMBRAL = 1.1', true],
  [L, 'if (!(ocupados >= TOTAL * UMBRAL)) return false;', 'if (!(ocupados >= TOTAL * UMBRAL * 2)) return false;', true],
  [L, '  if (revisado) return false;\n  revisado = true;\n', '', true],
  [L, 'Recrea la base local: ${ordenRecrear()}`);', 'Recrea la base local.`);', true],
  [TBF, "docker rm -f ${entre(DB)} && docker volume rm ${entre(DB + '-data')} && ", "docker rm -f ${entre(DB)} && ", true],
  [TBF, "bash pruebas/servir/base.sh`;", "`;", true],
  [TBF, "execFileSync('docker', ['exec', '-i', dbDe(env), 'psql'", "execFileSync('psql', ['-h', 'x', dbDe(env), 'psql'", false],
  [TBF, "if (!NOMBRE.test(n)) throw", "if (false) throw", false],
  [TBF, "${k}=${entre(env[k])}", "${k}=${env[k]}", false],
  [L, 'Recrea la base local: ${ordenRecrear()}`;\n// El aviso', 'Recrea la base local.`;\n// El aviso', true],
  [L, "  if (prefijo === PREFIJO) avisarSiLlena(Number(psql(SQL_OCUPADOS)));\n", '', false],
  [L, "  if (prefijo === PREFIJO) avisarSiLlena(Number(psql(SQL_OCUPADOS)));\n  const out =", '  const out =', false],
  [L, "  if (!revisado) avisarSiLlena(Number(await uno(SQL_OCUPADOS)));\n", '', false],
  [NN, "TL.avisarSiLlena(Number(sql(`select count(*) from users where phone like '+1570555____'`)));", '', false],
  // 30 nov · dos asignadores del mismo proceso no dan el mismo número (fusion9b: «users_phone_key», main 46363417182)
  [L, " && !yaEntregado(prefijo + x) && !out.includes(prefijo + x)", " && !out.includes(prefijo + x)", false],
  [L, "return out.slice(0, cuantos).map(entregar);", "return out.slice(0, cuantos);", false],
  [L, " && !yaEntregado(PREFIJO + x)) return entregar('+1' + PREFIJO + x);", ") return '+1' + PREFIJO + x;", false],
  [NN, " && !TL.yaEntregado(t) && ", " && ", false],
  [NN, "return TL.entregar(t);", "return t;", false],
  // una prueba que vuelve a armar su propio generador (sin aviso ni orden)
  [D4, "const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);", INLINE, false],
];
const crear = [
  ['pruebas/e2e/zztel.cjs', `const { esFijo } = require('../lib/telefonos-fijos.cjs');\nconst q1 = async () => undefined;\n${INLINE}\n`],
  ['pruebas/e2e/zztel2.cjs', "const q1 = async () => undefined;\nconst telNuevo = async () => { throw new Error('no queda un teléfono 570-555 libre'); };\n"],
];
// El aviso de verdad: un proceso aparte (el aviso es «una vez por proceso») con una salida de error inventada.
const PRUEBA = `
const TL = require(${JSON.stringify(path.join(R, L))});
const dicho = []; const e = (t) => dicho.push(t);
const f = [];
const mal = (m) => f.push(m);
TL.reiniciarAviso(); if (TL.avisarSiLlena(8999, e) || dicho.length) mal('avisó a 8 999');
TL.reiniciarAviso(); if (!TL.avisarSiLlena(9000, e) || dicho.length !== 1) mal('no avisó a 9 000');
const orden = TL.ordenRecrear();
if (!/docker volume rm/.test(orden) || !/bash pruebas\\/servir\\/base\\.sh$/.test(orden)) mal('la orden no recrea la base: ' + orden);
if (dicho.length && !dicho[0].includes(orden)) mal('el aviso no trae la orden exacta');
if (TL.avisarSiLlena(9500, e) || dicho.length !== 1) mal('avisó dos veces en el mismo proceso');
if (!TL.mensajeSinLibres(10000).includes(orden)) mal('el error final no trae la misma orden');
if (!/^no queda un teléfono 570-555 libre/.test(TL.mensajeSinLibres(10000))) mal('el error final cambió de texto');
console.log(JSON.stringify(f));
`;
const avisoDeVerdad = () => {
  const r = spawnSync('node', ['-e', PRUEBA], { cwd: R, encoding: 'utf8', env: process.env });
  try { return JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { return ['el aviso no corrió: ' + String(r.stderr).trim().split('\n').pop()?.slice(0, 160)]; }
};
let bien = 0, total = 0;
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs) la precarga contesta por su cuenta el `node guardianes/run.mjs --solo X`: no hay guardián que correr ni defecto sembrado.
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const correr = () => {
  try { if (soloTextos) execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(G, R); return [false, '']; }
  catch (e) { const err = String(e.stderr); const l = err.split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
if (!soloTextos) LOTE.preparar([G], R); // con el árbol limpio, antes del primer defecto (guardian-lote.cjs)
{ total++; const f = avisoDeVerdad(); if (!f.length) { bien++; console.log('  ✓ el aviso de verdad: sin avisar a 8 999, con la orden a 9 000, una sola vez y el error trae la misma orden'); } else console.log(`  ✗ el aviso de verdad falla sin defecto: ${f.join('; ')}`); }
for (const [f, a, b, verdad] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r, v = null; try { r = correr(); if (verdad) v = soloTextos ? ['(solo textos)'] : avisoDeVerdad(); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
  if (verdad) { total++; if (v.length) { bien++; console.log(`  ✓ el aviso de verdad también cae (${v[0].slice(0, 80)})`); } else console.log('  ✗ el aviso de verdad NO cayó con el defecto sembrado'); }
}
for (const [f, c] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(`crear ${f.split('/').pop()}`, r);
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
