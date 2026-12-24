// Prueba al revés del guardián puertaDeApertura (23 dic): se rompe cada una de las dos conexiones de la puerta de apertura (el CI y el servidor) y el
// guardián debe fallar con SU mensaje; se restaura. Además, sin tocar archivos, una corrida para produccion con la variable ausente o cambiada.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaDeApertura';
const Y = '.github/workflows/ci.yml', S = 'infra/produccion/tolatino-sync', T = 'pruebas/infra/sync.test.sh';
const FASE = `        env: { TOLATINO_FASE: "\${{ (github.ref == 'refs/heads/produccion' || github.base_ref == 'produccion') && '9' || '' }}" }\n`;
const PASO = '      - run: pnpm guardianes\n' + FASE;
const CI = '«rapida» corre «pnpm guardianes»', SRV = 'cada commit nuevo pasa por puerta_apertura', FN = 'puerta_apertura con ', S49 = 'Seguridad · S-49';
const N = 'scripts/ci/casillas.mjs', C = 'pruebas/infra/casillas.json';
const casos = [
  // El CI
  [Y, PASO, '', CI],
  [Y, FASE, '', CI],
  [Y, PASO, PASO + "        if: github.ref != 'refs/heads/produccion'\n", CI],
  [Y, PASO, PASO + '        continue-on-error: true\n', CI],
  [Y, PASO, PASO.replace('pnpm guardianes\n', 'pnpm guardianes || true\n'), CI],
  [Y, FASE, FASE.replace("'9'", "'8'"), CI],
  [Y, FASE, FASE.replace(" || github.base_ref == 'produccion'", ''), CI],
  [Y, '  rapida:\n', "  rapida:\n    if: github.ref != 'refs/heads/produccion'\n", '«rapida» no lleva condición'],
  [Y, '  rapida:\n', '  rapida:\n    env: { TOLATINO_FASE: "" }\n', 'en un solo sitio'],
  ['package.json', '"guardianes": "node guardianes/run.mjs"', '"guardianes": "node guardianes/run.mjs || true"', 'sin nada que se trague su fallo'],
  // El servidor
  [S, '    PUERTA=$(puerta_apertura "$REMOTE"); case $? in\n', '    PUERTA=""; case 0 in\n', SRV],
  [S, '    PUERTA=$(puerta_apertura "$REMOTE"); case $? in\n', '    PUERTA=$(puerta_apertura "$REMOTE" || true); case $? in\n', SRV],
  [S, '      *) RECHAZO="${RECHAZO:-${PUERTA:-puerta de apertura: no corrió}}" ;;\n', '', SRV],
  [S, '  if [ -n "$RECHAZO" ]; then\n', '  RECHAZO=""\n  if [ -n "$RECHAZO" ]; then\n', SRV],
  [S, '    export TOLATINO_OK_REF\n', '    export TOLATINO_OK_REF\n  fi\n  if [ -n "${PUERTA_SI:-}" ]; then\n', SRV],
  [S, '  echo "puerta de apertura: $abiertas casilla(s) abierta(s) en docs/LAUNCH-CHECKLIST.md"; return 1\n', '  echo "puerta de apertura: $abiertas casilla(s) abierta(s) en docs/LAUNCH-CHECKLIST.md"; return 0\n', FN + '"- [ ] normal"'],
  [S, 'el commit no tiene docs/LAUNCH-CHECKLIST.md"; return 2; }', 'el commit no tiene docs/LAUNCH-CHECKLIST.md"; return 0; }', FN + 'sin el archivo'],
  [S, 'case "$abiertas:$hechas" in :*|*:|*[!0-9:]*|0:0)', 'case "$abiertas:$hechas" in nunca)', FN + 'una lista vacía'],
  [S, "'\\[[^!-~]*\\]'", "'^- \\[ \\]'", FN + '"  - [ ] sangría"'],
  [S, "'\\[[^!-~]*\\]'", "'\\[[[:space:]]*\\]'", 'espacio duro dentro'],
  [S, "LC_ALL=C sed 's/`[^`]*`/~/g'", 'LC_ALL=C cat', FN + '"- [x] dice'],
  [N, '/\\[[^!-~]*\\]/', '/\\[ \\]/', 'casillasAbiertas con "- [\\t]'],
  [C, '  {"texto": "- [ ] normal", "abiertas": 1},\n', '', 'no pierde casos'],
  // Lo comprobado es lo desplegado
  [S, 'git reset -q --hard "$REMOTE" 2>&1', 'git reset -q --hard "origin/$BR" 2>&1', 'nada vuelve a mirar la rama'],
  [S, 'git reset -q --hard "$REMOTE" 2>&1', 'git reset -q --hard origin/produccion 2>&1', 'a una referencia que cambia'],
  [S, '    git clean -qfd\n', '    git clean -qfd; git checkout -q produccion --\n', 'a una referencia que cambia'],
  [S, '    git clean -qfd\n', '    git clean -qfd; REMOTE=$(git rev-parse HEAD)\n', 'se resuelve una sola vez'],
  [S, '--unshallow --refmap= origin "refs/heads/$BR" refs/heads/pruebas', '--unshallow origin "+refs/heads/$BR:refs/remotes/origin/$BR"', 'un fetch solo trae historia'],
  [S, ' || ! git merge-base --is-ancestor "$DESPLEGADO" "$REMOTE" 2>/dev/null; }; then', '; }; then', 'antes de decir que la reescribieron'],
  [S, '  [ -f "$d/.git/shallow" ] || { desde=(); pocos=(); }\n', '', 'no se vuelve a recortar'],
  // Seguridad · S-49
  [S, '    [ "$(git cat-file -t "refs/tags/$t" 2>/dev/null)" = tag ] || continue\n', '', S49],
  [S, `    [ "$(printf '%s\\n' "$cab" | head -3)" = "$(printf 'object %s\\ntype commit\\ntag %s' "$1" "$t")" ] || continue\n`, '', S49],
  [S, 'do [ "$i" = "$correo" ] && {', 'do {', S49],
  [S, 'OK_TAG=$(ok_del_fundador "$REMOTE")', `OK_TAG=$(git tag --points-at "$REMOTE" --list 'ok-produccion/*' | head -1)`, S49],
  [S, '    [ -n "${TOLATINO_OK_IDENTIDADES:-}" ] || RECHAZO=', '    : "${TOLATINO_OK_IDENTIDADES:=x}"; false && RECHAZO=', S49],
  ['infra/produccion/cloud-init.yml', '      TOLATINO_OK_IDENTIDADES="__OK_IDENTIDADES__"\n', '', S49],
  ['scripts/produccion/promover.sh', '*" ${YO:-nadie} "*) ;;', '*) ;;', S49],
  [S, '$(recorte < "$STATE/last-motivo" | tapar)', '$(tapar "$STATE/last-motivo")', 'tope de largo'],
  // La prueba
  [T, 'ok "una casilla abierta en LAUNCH: no se despliega', ': "una casilla abierta en LAUNCH: no se despliega', 'falta el caso'],
];
let bien = 0, total = 0;
const caso = (ok, que, det) => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que} → ${det}`); };
const correr = (env = {}) => {
  const e = { ...process.env }; for (const k of ['TOLATINO_FASE', 'GITHUB_ACTIONS', 'GITHUB_JOB', 'GITHUB_REF', 'GITHUB_BASE_REF']) delete e[k];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', env: { ...e, ...env } }); return []; }
  catch (x) { const l = String(x.stderr).split('\n').filter((z) => z.trim().startsWith(`[${G}]`)); return l.length ? l : ['se cayó: ' + String(x.stderr).trim().slice(-200)]; }
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), que = `${path.basename(f)}: «${(b.trim() || 'quitar ' + a.trim()).split('\n').pop().slice(0, 70)}»`;
  if (orig.split(a).length !== 2) { caso(false, que, 'el texto a cambiar no está exactamente una vez'); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l; try { l = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const x = l.find((z) => z.includes(msg)); caso(!!x, que, (x ?? (l[0] ? 'otro mensaje: ' + l[0] : 'el guardián no falló')).trim().slice(0, 190));
}
// Al correr en el CI para produccion (GITHUB_* de mentira): sin la variable o con otro valor, rojo; con 9, y en main sin ella, limpio.
const PR = { GITHUB_ACTIONS: 'true', GITHUB_JOB: 'rapida', GITHUB_REF: 'refs/heads/produccion' };
for (const [que, env, rojo] of [['en produccion sin TOLATINO_FASE', PR, true], ['en produccion con TOLATINO_FASE=8', { ...PR, TOLATINO_FASE: '8' }, true], ['en un pull request hacia produccion sin TOLATINO_FASE', { ...PR, GITHUB_REF: 'refs/pull/1/merge', GITHUB_BASE_REF: 'produccion' }, true],
  ['en produccion con TOLATINO_FASE=9 (al derecho)', { ...PR, TOLATINO_FASE: '9' }, false], ['en main sin TOLATINO_FASE (al derecho)', { ...PR, GITHUB_REF: 'refs/heads/main', TOLATINO_FASE: '' }, false]]) {
  const l = correr(env); caso(rojo ? l.some((z) => z.includes('una corrida para produccion va con TOLATINO_FASE=9')) : !l.length, que, (l[0] ?? 'limpio').trim().slice(0, 190));
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
