// Prueba al revés de registroSinDatos (23 dic · Seguridad · S-75): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'registroSinDatos';
const S = 'infra/pruebas/nginx-pruebas.conf', P = 'infra/produccion/nginx-produccion.conf', K = 'pruebas/infra/correr.sh', T = 'pruebas/infra/registro-nginx.test.sh';
const casos = [
  ...[S, P].flatMap((f) => [
    [f, 'access.log tolatino_acceso;', 'access.log;', 'el formato de fábrica'],
    [f, 'access.log tolatino_acceso;', 'access.log combined;', 'el formato de fábrica, por su nombre'],
    [f, '$request_method $tolatino_ruta $server_protocol', '$request', 'la petición entera'],
    [f, '"$tolatino_viene"', '"$http_referer"', 'el referer entero'],
    [f, '$request_time $upstream_addr $upstream_status', '$request_time $args', 'lo de detrás del «?», suelto'],
    [f, '"~^(?<tl_ruta>[^?#]*)" $tl_ruta;', '"~^(?<tl_ruta>.*)" $tl_ruta;', 'el mapa deja pasar todo'],
    [f, '"~^(?<tl_viene>[^?#]*)" $tl_viene;', 'default $http_referer;', 'el del referer también'],
    [f, '(?:envio|e|eventos/+recibir|', '(?:e|eventos/+recibir|', 'un enlace de un uso con su código'],
    [f, '    "~*^/+teselas/" "/teselas/-";\n', '', 'el cuadro del mapa'],
    [f, '|cuenta/+boletos|', '|', 'un código de boleto'],
    [f, '|api/+pases/+v1/+passes)/+)[^/?#]" "$tl_enlace-"', ')/+)[^/?#]" "$tl_enlace-"', 'el pase al día'],
    [f, '|api/+pases/+v1/+passes)/+)[^/?#]" "$tl_venlace-"', ')/+)[^/?#]" "$tl_venlace-"', '… y en el referer'],
    [f, '(?<tl_enlace>/+(?:', '(?<tl_enlace>/(?:', 'una ruta con más de una barra'],
    [f, '    "~*^[^?#]*(?:%(?:2[5def]|[3-7][0-9a-f])|\\x5c|/\\.\\.?(?:[/?#]|$))" "/-";\n', '', 'una ruta escrita de otra forma'],
    [f, '    "~*^[^?#]*(?:%(?:2[5def]|[3-7][0-9a-f])|\\x5c|/\\.\\.?(?:[/?#]|$))" "-";\n', '', '… y en el referer'],
    [f, 'error.log emerg;', 'error.log error;', 'el registro de errores con la petición'],
    [f, '    error_log /var/log/nginx/error.log emerg;\n', '', 'el registro de errores heredado'],
  ]),
  [S, '    access_log /var/log/nginx/access.log tolatino_acceso;\n', '', 'el registro heredado'],
  [P, '    deny all;\n    access_log off;\n', '    deny all;\n', 'un server de la red privada con el heredado'],
  [P, "'$msec $status $request_time $upstream_addr'", "'$msec $status $request_time $upstream_addr $request_uri'", 'el registro del azul/verde'],
  [P, 'location / { return 404; }', 'location / { access_log /var/log/nginx/otro.log main; return 404; }', 'una ubicación con otro formato'],
  // Los provisionales.
  ['infra/produccion/nginx-sitio.sh', '    access_log off;\n', '', 'el sitio provisional con el registro de fábrica'],
  ['infra/produccion/nginx-sitio.sh', 'error.log emerg;', 'error.log;', '… y con el de errores'],
  ['infra/produccion/deploy.sh', '    access_log off;\\n', '', 'el provisional en contenedor'],
  // Postgres.
  ['infra/pruebas/docker-compose.yml', '      - -c\n      - log_error_verbosity=terse\n', '', 'Postgres con el detalle'],
  ['infra/produccion/compose-base.yml', 'log_error_verbosity=terse', 'log_error_verbosity=default', '… en producción'],
  ['infra/produccion/compose-base.yml', 'log_min_error_statement=panic', 'log_min_error_statement=error', 'la consulta que falló'],
  ['infra/produccion/compose-replica.yml', 'log_statement=none', 'log_statement=all', 'todas las consultas'],
  ['infra/produccion/compose-replica.yml', 'log_parameter_max_length_on_error=0', 'log_parameter_max_length_on_error=64', 'los parámetros'],
  ['infra/comun/respaldos/restaurar-prueba.sh', '-c log_min_error_statement=panic ', '', 'la restaurada con la consulta'],
  ['pruebas/servir/base.sh', '-c log_error_verbosity=terse ', '', 'la local con el detalle'],
  ['.github/workflows/carga.yml', '-c log_error_verbosity=terse ', '', 'la de la carga con el detalle'],
  ['infra/pruebas/docker-compose.yml', ' %u@%d %e "', ' %u@%d "', 'sin el código del error'],
  ['infra/pruebas/contenido.sql', '', 'alter database tolatino set log_statement = \'all\';\n', 'una base que lo cambia'],
  [K, 'bash pruebas/infra/registro-postgres.test.sh || mal=1', 'true', 'la prueba de Postgres no corre'],
  // Los nginx de los compose y lo que dice psql.
  ['infra/produccion/compose-base.yml', 'access_log off; ', '', 'los sobres con el registro de fábrica'],
  ['infra/ensayo/compose-almacen.yml', 'listen 3443 ssl; access_log off;', 'listen 3443 ssl;', 'el almacén del ensayo también'],
  ['packages/db/migrar.sh', '-v ON_ERROR_STOP=1 -v VERBOSITY=terse', '-v ON_ERROR_STOP=1', 'migrar.sh con el detalle'],
  ['infra/pruebas/deploy.sh', '-v ON_ERROR_STOP=1 -v VERBOSITY=terse', '-v ON_ERROR_STOP=1', 'el despliegue con el detalle'],
  ['packages/db/migrar.sh', 'sin_detalle < "$todo" > "$err"', 'cat "$todo" > "$err"', 'el error completo sin filtrar'],
  ['packages/db/migrar.sh', '/^(DETAIL|HINT|', '/^(HINT|', 'el filtro deja pasar la fila'],
  ['pruebas/infra/migrar.test.sh', 'ok "clave repetida: sin la fila"', 'echo "', 'la prueba de migrar.sh sin el caso'],
  // Los pools de la app.
  ['apps/web/app/api/salud/route.ts', 'atenderCortes(new Pool(', '(new Pool(', 'un pool sin atender sus cortes'],
  ['apps/web/lib/panel-vivo.ts', '.on("error", ', '.on("end", ', 'una conexión suelta sin atender'],
  ['apps/web/lib/db.ts', 'c.on("error"', 'c.once("end"', 'la conexión en uso sin atender'],
  ['apps/web/lib/db.ts', '(e as { code?: string }).code ?? "sin código"', 'e.message', 'el corte con su mensaje entero'],
  // La lista de la app y la de nginx, la misma.
  [S, '|cuenta/+boletos|', '|cuenta/+boletos|zz|', 'nginx con una ruta que la app no tiene'],
  [K, 'bash pruebas/infra/registro-nginx.test.sh || mal=1', 'true', 'la prueba no corre'],
  [T, 'armar "$c" control && peticiones', 'true', 'la prueba sin su control'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
