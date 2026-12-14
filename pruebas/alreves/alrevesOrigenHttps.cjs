// Prueba al revés del guardián origenHttps (3 dic, Paquete 8-0: el sandbox en https://pruebas.tolatino.com detrás de Cloudflare «Full (strict)»). Cada
// caso siembra un defecto de la clase —algo que vuelve a apuntar a la IP del sandbox o a nuestro dominio por http, o un origen que deja de ser cifrado— y
// el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios. «crear» (el texto a cambiar es null): se crea el
// archivo, se corre el guardián y se quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'origenHttps';
const AV = 'apps/web/lib/avisos.ts', W = '.github/workflows/estado-sandbox.yml', A = 'apps/mobile/apps.json', Y = 'infra/pruebas/docker-compose.yml',
  N = 'infra/pruebas/nginx-pruebas.conf', D = 'infra/pruebas/deploy.sh', RG = 'infra/produccion/cloudflare/reglas.json', NUEVO = 'scripts/sandbox/zz-alreves-ip.mjs',
  CS = 'scripts/produccion/cloudflare.sh';
const casos = [
  // (1)(2) La IP del sandbox, una IP pública por http, nuestro dominio por http.
  [AV, '(process.env.TOLATINO_URL || "https://pruebas.tolatino.com")', '(process.env.TOLATINO_URL || "http://pruebas.tolatino.com")', 'siempre https'],
  [W, 'curl -s -o /dev/null -m 30 -w "/api/salud %{http_code} %{time_total}s\\n" https://pruebas.tolatino.com/api/salud', 'curl -s -o /dev/null -m 30 -w "/api/salud %{http_code} %{time_total}s\\n" http://2.31.196.167/api/salud', 'la IP del sandbox'],
  [NUEVO, null, 'export const B = "http://5.75.1.2/api/salud";\n', 'http:// a una IP pública'],
  [NUEVO, null, 'export const B = "https://2.31.196.167";\n', 'la IP del sandbox'],
  // (3) Las apps y la app del sandbox saben su dirección por https.
  [A, '"pruebas": "https://pruebas.tolatino.com"', '"pruebas": "https://2.31.196.167.nip.io"', 'las cuatro apps van a https://pruebas.tolatino.com'],
  [Y, '      TOLATINO_URL: ${TOLATINO_URL:-https://pruebas.tolatino.com}\n', '      TOLATINO_URL: ${TOLATINO_URL:-}\n', 'TOLATINO_URL y PASSKEY_ORIGENES'],
  [Y, '      PASSKEY_ORIGENES: ${PASSKEY_ORIGENES:-https://pruebas.tolatino.com}\n', '      PASSKEY_ORIGENES: ${PASSKEY_ORIGENES:-https://pruebas.tolatino.com,https://otro.example}\n', 'TOLATINO_URL y PASSKEY_ORIGENES'],
  // (4) nginx del sandbox.
  [N, '    include /etc/nginx/tolatino-ssl.conf;\n', '', 'el 443 con el certificado de origen'],
  [N, 'include /etc/nginx/tolatino-cloudflare.conf;\n', '', 'la IP real del vecino solo desde Cloudflare'],
  [N, 'map $https $tolatino_hsts { on "max-age=86400"; default ""; }', 'map $https $tolatino_hsts { on "max-age=31536000; includeSubDomains; preload"; default ""; }', 'HSTS solo por https'],
  [N, 'map $https $tolatino_hsts { on "max-age=86400"; default ""; }', 'map $https $tolatino_hsts { on "max-age=86400"; default "max-age=86400"; }', 'HSTS solo por https'],
  [N, '    add_header Strict-Transport-Security $tolatino_hsts always;\n', '', 'HSTS solo por https'],
  // 14 dic (Seguridad · S-16) · HSTS de producción
  ['infra/produccion/nginx-produccion.conf', 'map $https $tolatino_hsts { on "max-age=15552000"; default ""; }', 'map $https $tolatino_hsts { on "max-age=86400"; default ""; }', 'al menos seis meses'],
  ['infra/produccion/nginx-produccion.conf', 'map $https $tolatino_hsts { on "max-age=15552000"; default ""; }', 'map $https $tolatino_hsts { on "max-age=15552000"; default "max-age=15552000"; }', 'producción manda HSTS solo por https'],
  ['infra/produccion/nginx-produccion.conf', '    add_header Strict-Transport-Security $tolatino_hsts always;\n', '', 'producción manda HSTS solo por https'],
  ['infra/produccion/nginx-produccion.conf', 'map $https $tolatino_hsts { on "max-age=15552000"; default ""; }', 'map $https $tolatino_hsts { on "max-age=15552000; preload"; default ""; }', 'HSTS'],
  [N, '        proxy_set_header X-Forwarded-Proto $scheme;\n        proxy_set_header Upgrade', '        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;\n        proxy_set_header Upgrade', 'tiene que ser $scheme'],
  [N, '        proxy_set_header X-Forwarded-Proto $scheme;\n        proxy_set_header Upgrade', '        proxy_set_header X-Forwarded-Proto https;\n        proxy_set_header Upgrade', 'tiene que ser $scheme'],
  // (5) deploy.sh: la llave, el certificado, el orden.
  [D, '    ( umask 077; openssl genpkey', '    ( openssl genpkey', 'nace UNA vez en el servidor'],
  [D, '  chmod 600 "$ORIGEN_LLAVE"\n', '  chmod 644 "$ORIGEN_LLAVE"\n', 'nace UNA vez en el servidor'],
  [D, '  chmod 644 "$e/csr.txt"\n', '  chmod 644 "$e/csr.txt"\n  cp "$ORIGEN_LLAVE" "$e/origen.key"\n', 'nunca se copia a /estado/'],
  [D, '  chmod 644 "$e/csr.txt"\n', '  chmod 644 "$e/csr.txt"\n  curl -fsS -T "$ORIGEN_LLAVE" https://pruebas.tolatino.com/estado/llave\n', 'nunca se copia a /estado/'],
  [D, 'ORIGEN_LLAVE=/etc/tolatino/origen.key;', 'ORIGEN_LLAVE=/var/www/estado/origen.key;', 'nunca se copia a /estado/'],
  [D, ' && openssl x509 -in "$nuevo" -noout -checkend 86400 >/dev/null 2>&1 \\\n', ' \\\n', 'vigente y de la llave de ESTE servidor'],
  [D, '       && [ "$(openssl x509 -in "$nuevo" -noout -pubkey 2>/dev/null | sha256sum)" = "$pub_llave" ]; then', '       ; then', 'vigente y de la llave de ESTE servidor'],
  [D, '  if [ -s "$ORIGEN_CERT_PEM" ] && [ "$(openssl x509 -in "$ORIGEN_CERT_PEM" -noout -pubkey 2>/dev/null | sha256sum)" = "$pub_llave" ]; then', '  if [ -s "$ORIGEN_CERT_PEM" ]; then', 'el 443 se enciende solo con el certificado de esta llave'],
  [D, '    : > "$n/tolatino-ssl.conf"\n', '', 'el 443 se enciende solo con el certificado de esta llave'],
  [D, '\norigen_https || aviso "https: no se pudo preparar el origen cifrado (sigue solo el 80)"\n', '\norigen_https\n', 'antes de «nginx -t»'],
  [D, '\norigen_https || aviso "https: no se pudo preparar el origen cifrado (sigue solo el 80)"\n', '\n', 'antes de «nginx -t»'],
  [D, '"$REPO/infra/comun/cloudflare-rangos.txt"', '<(curl -fsS https://www.cloudflare.com/ips-v4)', 'la IP real del vecino solo desde los rangos de Cloudflare del repo'],
  // (6) Cloudflare como datos.
  [RG, '  "ssl": "strict",', '  "ssl": "full",', 'SSL «Full (strict)», HTTPS siempre y TLS ≥ 1.2'],
  [RG, '  "min_tls_version": "1.2",', '  "min_tls_version": "1.0",', 'SSL «Full (strict)», HTTPS siempre y TLS ≥ 1.2'],
  [RG, '  "config_temporal": [],', '  "config_temporal": [{"descripcion": "pruebas", "expresion": "(http.host eq \\"pruebas.tolatino.com\\")", "ssl": "flexible"}],', 'config_temporal vacía'],
  [RG, '  "config_temporal": [],', '  "config_temporal": [{"descripcion": "app", "expresion": "(http.host eq \\"tolatino.com\\")", "ssl": "full"}],', 'config_temporal vacía'],
  [RG, '  "config_temporal": [],', '  "config_temporal": {},', 'config_temporal vacía'],
  [RG, '{"nombre": "pruebas", "destino": "sandbox", "proxied": true}', '{"nombre": "pruebas", "destino": "sandbox", "proxied": false}', 'detrás de Cloudflare (proxied)'],
  // Revisión del 3 dic. (7) El 443 roto no se lleva el 80.
  [D, '\nelif apagar_443; then\n', '\nelif false; then\n', 'un 443 que nginx no acepta se apaga'],
  [D, '    elif apagar_443; then aviso', '    elif false; then aviso', 'un 443 que nginx no acepta se apaga'],
  [D, 'apagar_443() { [ -s "$TLS_CONF" ] && cp -p "$TLS_CONF" "$TLS_CONF.apagado" && : > "$TLS_CONF" && nginx -t; }', 'apagar_443() { nginx -t; }', 'un 443 que nginx no acepta se apaga'],
  // (8) Una línea nueva que nombra la llave, en cualquier parte de deploy.sh.
  [D, '\ntouch "$ORIGEN_NGINX/tolatino-ssl.conf"', '\ncp -p "$ORIGEN_LLAVE" "$ORIGEN_LLAVE.copia"\ntouch "$ORIGEN_NGINX/tolatino-ssl.conf"', 'nunca se copia a /estado/'],
  [D, '\ntouch "$ORIGEN_NGINX/tolatino-ssl.conf"', '\nbase64 /etc/tolatino/origen.key >> /var/www/estado/diag.txt\ntouch "$ORIGEN_NGINX/tolatino-ssl.conf"', 'nunca se copia a /estado/'],
  // (9) Listas exactas de reglas.json, robots y cloudflare.sh.
  [RG, '"http.request.uri.path eq \\"/api/correo/baja\\""]', '"http.request.uri.path eq \\"/api/correo/baja\\"", "starts_with(http.request.uri.path, \\"/api/\\")"]', 'sin_desafio: exactamente'],
  [RG, '"starts_with(http.request.uri.path, \\"/api/compa/entrada/\\")"', '"starts_with(http.request.uri.path, \\"/api/compa/canales/\\")"', 'sin_desafio: exactamente'],
  [RG, '"edge_ttl": 604800, "errores": "sin_cache",', '"edge_ttl": 604800,', 'caché solo en /_next/static/ y /teselas/'],
  [RG, '{"expresion": "starts_with(http.request.uri.path, \\"/teselas/\\")"', '{"expresion": "starts_with(http.request.uri.path, \\"/api/\\")", "edge_ttl": 60}, {"expresion": "starts_with(http.request.uri.path, \\"/teselas/\\")"', 'caché solo en /_next/static/ y /teselas/'],
  [RG, '"por_10s": 120,', '"por_10s": 400,', 'límites: la única regla del plan gratis'],
  [RG, '  "robots_gestionado": false,', '  "robots_gestionado": true,', 'robots_gestionado: false'],
  [CS, ' if c.get("errores") == "sin_cache" else {})', ' if False else {})', 'cloudflare.sh aplica «errores: sin_cache»'],
  [CS, 'cf PUT "/zones/$Z/bot_management"', 'echo "/zones/$Z/bot_management"', 'cloudflare.sh aplica «errores: sin_cache»'],
  [CS, 'HOSTS="${3:-}"', 'HOSTS="${3:-tolatino.com,*.tolatino.com}"', 'cloudflare.sh origen: solo URL https'],
  [CS, 'HOSTS=pruebas.tolatino.com ;;', ';;', 'cloudflare.sh origen: solo URL https'],
  [CS, '      *) echo "✗ la URL de /estado/ tiene que ser https://" >&2; exit 2 ;;\n', '', 'cloudflare.sh origen: solo URL https'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const informe = (que, msg, lineas) => {
  total++;
  const l = soloTextos ? lineas[0] : lineas.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${que}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : lineas.length ? ' → otro mensaje: ' + lineas[0].trim().slice(0, 160) : ' → el guardián NO falló'}`);
  if (l) bien++;
};
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: ${f} ya existe (el caso lo crea)`); continue; }
    fs.writeFileSync(ruta, b);
    try { informe(path.basename(f), msg, correr()); } finally { fs.rmSync(ruta, { force: true }); }
    continue;
  }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { informe(path.basename(f), msg, correr()); } finally { fs.writeFileSync(ruta, orig); }
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
