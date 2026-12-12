// Prueba al revés del guardián ciFuentesExternas (12 dic): un tercero caído o mal firmado no tumba la corrida por un camino conocido.
// (1) apt: todo trabajo o acción que pide índices (apt-get update, Playwright --with-deps…) pasa antes por scripts/ci/preparar-apt.sh, que quita la
// fuente de Microsoft (CI 48931288305: 403 «no longer signed»). (2) Docker Hub: postgis y garage bajan por imagen.sh (huella fija, reintentos y el
// espejo mirror.gcr.io) y arrancan con «docker run --pull never» (CI 48853496546 y 48864679246: auth.docker.io 504).
// Cada caso siembra UN defecto (uno o varios cambios de texto); el guardián debe fallar con SU renglón ([ciFuentesExternas]); se restaura todo.
// Cada texto a cambiar existe tal cual (pruebas/alreves/textos.cjs lo comprueba).
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'ciFuentesExternas';
const CI = '.github/workflows/ci.yml', EA = '.github/actions/entorno-pruebas/action.yml', ES = '.github/workflows/estado-sandbox.yml',
  RS = '.github/workflows/sandbox-rescate.yml', CG = '.github/workflows/carga.yml', PA = 'scripts/ci/preparar-apt.sh', AGE = 'scripts/ci/instalar-age.sh',
  IM = 'pruebas/servir/imagen.sh', B = 'pruebas/servir/base.sh', TI = '.github/workflows/tiendas.yml';
const PREP_CI = '          bash scripts/ci/preparar-apt.sh\n';
const casos = [
  // (1) apt · la acción del entorno de pruebas (punta a punta, al revés, dispositivos, confirmación, anchos) sin preparar apt
  ['entorno de pruebas sin preparar-apt', [[EA, '        bash scripts/ci/preparar-apt.sh\n', '']]],
  // … «imágenes» lo llama DESPUÉS de pedir índices
  ['imágenes: preparar-apt después del update', [[CI, PREP_CI + '          sudo apt-get update -q >/dev/null && sudo apt-get install -y -q postgresql-common', '          sudo apt-get update -q >/dev/null && sudo apt-get install -y -q postgresql-common'], [CI, '          sudo apt-get install -y -q shellcheck pgbackrest postgresql-16 >/dev/null\n', '          sudo apt-get install -y -q shellcheck pgbackrest postgresql-16 >/dev/null\n' + PREP_CI]]],
  // … comentado (no corre)
  ['estado-sandbox: preparar-apt comentado', [[ES, '          bash scripts/ci/preparar-apt.sh   #', '          # bash scripts/ci/preparar-apt.sh   #']]],
  // … un trabajo nuevo que pide índices sin prepararlos (apt-get update, Playwright install-deps, apt update, add-apt-repository sin -n)
  ['rescate: apt-get update nuevo', [[RS, 'sudo apt-get install -y -q sshpass', 'sudo apt-get update -q && sudo apt-get install -y -q sshpass']]],
  ['rescate: playwright install-deps', [[RS, 'sudo apt-get install -y -q sshpass', 'npx playwright install-deps chromium && sudo apt-get install -y -q sshpass']]],
  // … Playwright con versión (npx -y playwright@x.y.z …), como en tiendas.yml
  ['tiendas: capturas sin preparar-apt', [[TI, '          bash scripts/ci/preparar-apt.sh   # 12 dic', '          # bash scripts/ci/preparar-apt.sh   # 12 dic']]],
  ['rescate: playwright@versión install --with-deps', [[RS, 'sudo apt-get install -y -q sshpass', 'npx -y playwright@1.63.0 install --with-deps chromium && sudo apt-get install -y -q sshpass']]],
  ['rescate: playwright@versión install-deps', [[RS, 'sudo apt-get install -y -q sshpass', 'npx -y playwright@1.63.0 install-deps chromium && sudo apt-get install -y -q sshpass']]],
  ['rescate: apt update', [[RS, 'sudo apt-get install -y -q sshpass', 'sudo apt update && sudo apt-get install -y -q sshpass']]],
  ['rescate: add-apt-repository sin -n', [[RS, 'sudo apt-get install -y -q sshpass', 'sudo add-apt-repository -y universe && sudo apt-get install -y -q sshpass']]],
  // … o lo hace por dentro de un script (bash x.sh con apt-get update dentro)
  ['rescate: un script que pide índices por dentro', [[AGE, 'if command -v age', 'sudo apt-get update -q >/dev/null\nif command -v age'], [RS, 'sudo apt-get install -y -q sshpass', 'bash scripts/ci/instalar-age.sh && sudo apt-get install -y -q sshpass']]],
  // (1a) el script deja de quitar la fuente, de comprobar que no queda, o se calla errores
  ['preparar-apt no borra', [[PA, 'then sudo rm -f "$f"; echo', 'then echo']]],
  ['preparar-apt sin la comprobación final', [[PA, '  exit 1\nfi\necho "apt: preparado', 'fi\necho "apt: preparado']]],
  ['preparar-apt se calla', [[PA, 'set -euo pipefail\n', 'set -uo pipefail\n']]],
  ['preparar-apt con || true', [[PA, '/etc/apt/sources.list; echo "apt: renglones', '/etc/apt/sources.list || true; echo "apt: renglones']]],
  ['preparar-apt no apaga sources.list', [[PA, 's|^([^#]*packages\\.microsoft\\.com)|# (preparar-apt.sh) \\1|', 's|^$||']]],
  // (2a) imagen.sh pierde el espejo, la huella o su validación
  ['imagen.sh sin espejo', [[IM, 'baja "mirror.gcr.io/$REPO" "$HASTA" 100 10 && exit 0\n', '']]],
  ['imagen.sh por etiqueta', [[IM, 'docker pull -q "$origen@$HUELLA"', 'docker pull -q "$origen:${REF##*:}"']]],
  ['imagen.sh sin validar la huella', [[IM, '[[ "$HUELLA" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "imagen.sh: la huella tiene que ser sha256:<64 hex> («$HUELLA»)" >&2; exit 2; }\n', '']]],
  ['imagen.sh sin Docker Hub con reintentos', [[IM, 'baja "docker.io/$REPO" "$HASTA_HUB" 45 10 20 && exit 0\n', '']]],
  // … da por buena la etiqueta local sin mirar su huella (una imagen vieja o de otro origen con el mismo nombre)
  ['imagen.sh acepta la etiqueta sin comparar la huella', [[IM, '  case " $aqui " in *" $HUELLA "*|*"@$HUELLA "*) exit 0 ;; esac\n', '  exit 0\n']]],
  // … presupuesto que no cabe (2 imágenes en los 600 s de base.sh) o intentos que no lo respetan
  ['imagen.sh con un presupuesto que no cabe', [[IM, 'IMAGEN_PRESUPUESTO:-200}', 'IMAGEN_PRESUPUESTO:-400}']]],
  ['imagen.sh sin recortar el intento al presupuesto', [[IM, '    [ "$queda" -lt "$tope" ] && tope="$queda"\n', '']]],
  // (2b) base.sh: sin --pull never, sin imagen.sh, otra huella, o la etiqueta suelta
  ['base.sh sin --pull never (postgis)', [[B, 'docker run -d --pull never --name "$DB_CONT"', 'docker run -d --name "$DB_CONT"']]],
  ['base.sh sin imagen.sh (garage)', [[B, '  bash "$RAIZ/pruebas/servir/imagen.sh" "$IMG_GARAGE" "$HUELLA_GARAGE"\n', '']]],
  ['base.sh otra huella', [[B, 'HUELLA_GARAGE="sha256:4c9b', 'HUELLA_GARAGE="sha256:5c9b']]],
  ['base.sh etiqueta suelta', [[B, '"${DB_CONT}-data:/var/lib/postgresql/data" "$IMG_BASE" >/dev/null', '"${DB_CONT}-data:/var/lib/postgresql/data" postgis/postgis:16-3.5 >/dev/null']]],
  ['base.sh un contenedor nuevo sin --pull never', [[B, '\n[ "${1:-}" = "--sin-datos" ] && exit 0\n', '\ndocker run -d --name tlprueba-otro redis:7\n[ "${1:-}" = "--sin-datos" ] && exit 0\n']]],
  // (2b) ci.yml (contratos, decisión BY): stripe-mock sin --pull never o sin imagen.sh
  ['contratos: stripe-mock sin --pull never', [[CI, 'docker run -d --rm --pull never --name stripe-mock', 'docker run -d --rm --name stripe-mock']]],
  ['contratos: stripe-mock sin imagen.sh', [[CI, '          bash pruebas/servir/imagen.sh stripe/stripe-mock:v0.206.0 sha256:aeb96b83e87a893d2ac005e363ac01ffa6e59a5ad85b49c155dfc9129de02e78\n', '']]],  // GUARDIAN-OK: huella pública de la imagen
  // (2b) carga.yml: sin --pull never o sin imagen.sh
  ['carga sin --pull never', [[CG, 'docker run -d --pull never --name carga-db', 'docker run -d --name carga-db']]],
  ['carga sin imagen.sh', [[CG, '          bash pruebas/servir/imagen.sh postgis/postgis:16-3.5 sha256:94146ac37bc61e2322f88016056c5920729cb8c64c8542ed590af8fc2abdac07\n', '']]],  // GUARDIAN-OK: huella pública de la imagen
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [que, cambios] of casos) {
  const origs = new Map();
  let ok = true;
  for (const [f, a, b] of cambios) {
    const ruta = path.join(R, f);
    if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); ok = false; break; }
    const orig = origs.get(ruta) ?? fs.readFileSync(ruta, 'utf8'), actual = origs.has(ruta) ? fs.readFileSync(ruta, 'utf8') : orig;
    if (!actual.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); ok = false; break; }
    if (!origs.has(ruta)) origs.set(ruta, orig);
    fs.writeFileSync(ruta, actual.replace(a, () => b));
  }
  let r = [false, ''];
  try { if (ok) r = correr(G); } finally { for (const [ruta, orig] of origs) fs.writeFileSync(ruta, orig); }
  if (ok) informe(que, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
