// Prueba al revés del guardián sesionArrancaLista (3 dic, decisión del fundador: la sesión en la nube arranca lista, sin rojas falsas por
// la base apagada o el disco). Se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'sesionArrancaLista', H = '.claude/hooks/session-start.sh', S = '.claude/settings.json';
const casos = [
  // el registro en SessionStart se pierde, se vuelve inocuo, se limita o pierde su tope
  [S, '"command": "$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.sh"', '"command": "true"'],
  [S, '"command": "$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.sh"', '"command": "echo $CLAUDE_PROJECT_DIR/.claude/hooks/session-start.sh"'],
  [S, '"type": "command",', '"type": "command",\n            "async": true,'],
  [S, ',\n            "timeout": 900', ''],
  [S, '"SessionStart": [\n      {\n', '"SessionStart": [\n      {\n        "matcher": "startup",\n'],
  // ya no levanta Docker, ni lo espera, ni la base, ni espera a que conteste
  [H, '(nohup dockerd >/tmp/dockerd.log 2>&1 &)', '(true)'],
  [H, 'for _ in $(seq 1 30); do timeout 5 docker info', 'for _ in $(seq 1 0); do timeout 5 docker info'],
  [H, 'for c in tlprueba-db-1 tlprueba-medios-1; do', 'for c in tlprueba-medios-1; do'],
  [H, 'timeout 5 docker exec tlprueba-db-1 pg_isready -q >/dev/null 2>&1 && break', 'break'],
  // instala siempre (sin huella o sin escribirla), sin el lockfile congelado, sin tope, o se olvida de pruebas/herramientas
  [H, 'if ! sha256sum --check --status "$hashes" 2>/dev/null; then', 'if true; then'],
  [H, 'sha256sum "${manifiestos[@]}" 2>/dev/null > "$hashes" || rm -f "$hashes"', ':'],
  [H, 'timeout 600 pnpm install --frozen-lockfile >/tmp/pnpm-install.log', 'timeout 600 pnpm install >/tmp/pnpm-install.log'],
  [H, 'timeout 600 pnpm install --frozen-lockfile', 'pnpm install --frozen-lockfile'],
  [H, 'timeout 300 npm install --no-audit --no-fund', 'true'],
  [H, 'shopt -s nullglob\n', ''],
  // algo de Docker sin tope (un dockerd a medias colgaría la sesión)
  [H, 'timeout 60 docker start "$c"', 'docker start "$c"'],
  // deja de avisar del disco, o empieza a borrar solo
  [H, "libre=$(df -Pm / | awk 'NR==2 {print $4}')", 'libre=99999'],
  [H, 'timeout 30 node scripts/estado.mjs 2>/dev/null || true', 'true'],
  // la prueba de scripts/estado.mjs, que corre dentro del guardián: el estado diría una migración ya usada
  ['scripts/estado.mjs', '  return { ultima, siguiente: s };', '  return { ultima, siguiente: ultima };'],
  [H, 'cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0', 'cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0\ndocker system prune -f >/dev/null 2>&1'],
  // un exit temprano: todo sigue escrito y nada corre
  [H, 'cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0', 'cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0\nexit 0'],
  // corre también fuera de la nube, o en segundo plano
  [H, '[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0', ':'],
  [H, 'dijo=()', 'echo \'{"async": true}\'\ndijo=()'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f); total++;
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
}
// y si el arranque deja de ser ejecutable
{
  const ruta = path.join(R, H), modo = fs.statSync(ruta).mode; total++;
  fs.chmodSync(ruta, 0o644);
  let r; try { r = correr(); } finally { fs.chmodSync(ruta, modo); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${G} al revés (sin permiso de ejecución)${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (r[0]) bien++;
}
const limpio = !correr()[0];
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
