#!/bin/bash
# Despliegue del sandbox. Lo ejecuta tolatino-sync (root) en /opt/tolatino cada vez que la rama `pruebas` cambia.
# Idempotente: se puede correr mil veces. Nunca pide nada a nadie.
# 9o · Los pasos que comparte con producción viven en infra/comun/ (el mismo paquete; guardián mismoPaquete): los secretos que nacen en el servidor,
# el diagnóstico, los índices de la ayuda, lo legal y las cadenas, la comprobación de salud, el sobre sellado y el registro del despliegue. Lo propio del
# sandbox se queda aquí: un solo servidor (docker compose up --build), la semilla de pruebas y el modo pruebas del SMS.
set -euo pipefail
cd "$(dirname "$0")/../.."
REPO=$(pwd)
COMMIT=$(git rev-parse --short HEAD)
ENV_FILE=/etc/tolatino/pruebas.env
# shellcheck source=../comun/lib.sh
. "$REPO/infra/comun/lib.sh"
# shellcheck source=../comun/registro.sh
. "$REPO/infra/comun/registro.sh"
# shellcheck source=../comun/sellado.sh
. "$REPO/infra/comun/sellado.sh"
INICIO=$(date -u +%FT%TZ)
PREVIO=$(cat /var/lib/tolatino/last-deploy 2>/dev/null || true)
# 22 nov · Cada tramo del despliegue con su hora, para medir sin SSH: «tramo NOMBRE» cierra el que corría (lo anota en el registro con su hora y sus
# segundos) y abre el siguiente. Al salir, bien o mal, queda una línea «tramos (ok|fallo en …)» en el registro que publica /estado/ y otra en
# /estado/tramos.txt (una por despliegue; las últimas 500). Nunca cambia el resultado del despliegue.
TRAMO_N=preparar; TRAMO_T=$SECONDS; TRAMOS=""
tramo() { local s=$((SECONDS - TRAMO_T)); TRAMOS="$TRAMOS · $TRAMO_N $s s"; log "tramo $TRAMO_N: $s s"; TRAMO_N="$1"; TRAMO_T=$SECONDS; }
# 24 dic · Construir la app pide ~4,7 GB y este servidor tiene 8 que comparte: el 24 dic el paquete 5 no se pudo servir. Antes de construir, con menos de
# 6 GB disponibles, se paran los tres ayudantes pesados (moderación, video y traductor) y se encienden otra vez al terminar el build, salga como salga:
# justo después, al salir del guion (fin_tramos) o, si el servidor se cortó a mitad, en el despliegue siguiente (la lista queda en AYUDANTES_LISTA).
# Solo vuelven los que estaban encendidos. Nada de esto corta el despliegue. Guardián sandboxConstruyeConMemoria; prueba: orden-despliegue.
AYUDANTES_LISTA=/var/lib/tolatino/ayudantes-parados
MEMORIA_MINIMA_MB=6144
memoria_libre_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' "${TOLATINO_MEMINFO:-/proc/meminfo}" 2>/dev/null || true; }
ayudantes_paran() {
  local libre s ids=""
  libre=$(memoria_libre_mb)
  case "$libre" in ''|*[!0-9]*) libre=0 ;; esac
  [ "$libre" -lt "$MEMORIA_MINIMA_MB" ] || { log "memoria: $libre MB disponibles, no hace falta parar nada"; return 0; }
  for s in moderacion-img video traductor; do ids="$ids $(docker ps -q --filter "label=com.docker.compose.service=$s" 2>/dev/null | tr '\n' ' ' || true)"; done
  ids=$(echo "$ids" | xargs)
  [ -n "$ids" ] || { log "memoria: $libre MB disponibles y ningún ayudante encendido"; return 0; }
  # La lista se escribe ANTES de parar: si no se puede escribir, no se para nada (no habría cómo volver a encenderlos).
  # Se suma a lo que ya estuviera anotado: uno que no volvió a encender antes no se pierde de la lista.
  ids=$( { echo "$ids"; cat "$AYUDANTES_LISTA" 2>/dev/null || true; } | tr -s " " "\n" | sort -u | xargs)
  { mkdir -p "${AYUDANTES_LISTA%/*}" && echo "$ids" > "$AYUDANTES_LISTA"; } || { log "memoria: no se pudo anotar qué parar; se construye así"; return 0; }
  log "memoria: $libre MB disponibles; moderación, video y traductor se paran mientras se construye"
  # shellcheck disable=SC2086  # (identificadores de Docker, sin espacios)
  docker stop -t 30 $ids >/dev/null 2>&1 || log "memoria: algún ayudante no paró"
}
ayudantes_vuelven() {
  local id mal=0
  [ -s "$AYUDANTES_LISTA" ] || return 0
  # Si Docker no contesta, nadie volvió: la lista se queda para el siguiente intento.
  docker info >/dev/null 2>&1 || { log "memoria: Docker no contesta; los ayudantes se encienden en el siguiente intento"; return 0; }
  # Uno a uno: el que ya no existe (recreado por su propio paso) no impide encender los demás.
  for id in $(cat "$AYUDANTES_LISTA"); do
    docker container inspect "$id" >/dev/null 2>&1 || continue
    docker start "$id" >/dev/null 2>&1 || mal=1
  done
  if [ "$mal" = 0 ]; then rm -f "$AYUDANTES_LISTA"; log "memoria: los ayudantes que se pararon están encendidos otra vez"
  else log "memoria: algún ayudante no volvió a encender (se reintenta al terminar y en el próximo despliegue)"; fi
}
# 24 dic · Y un archivo de intercambio de 4 GB si el servidor no tiene ninguno: un pico de memoria va más lento en vez de matar el build. No va en fstab:
# se enciende aquí antes de construir, que es cuando hace falta. Con menos de 12 GB de disco libre no se crea.
INTERCAMBIO=/var/lib/tolatino/intercambio
intercambio_listo() {
  local libre
  [ "$(wc -l < "${TOLATINO_SWAPS:-/proc/swaps}" 2>/dev/null || echo 0)" -gt 1 ] && return 0
  if [ ! -f "$INTERCAMBIO" ]; then
    mkdir -p "${INTERCAMBIO%/*}" || return 1
    libre=$(df -Pm "${INTERCAMBIO%/*}" 2>/dev/null | awk 'NR == 2 { print $4 }')
    case "$libre" in ''|*[!0-9]*) libre=0 ;; esac
    [ "$libre" -ge 12288 ] || { log "intercambio: $libre MB de disco libre, no se crea"; return 0; }
    # A un nombre provisional: un corte a mitad no deja un archivo que parezca listo. 600: guarda trozos de memoria.
    rm -f "$INTERCAMBIO.nuevo"
    { ( umask 077; fallocate -l 4G "$INTERCAMBIO.nuevo" ) && chmod 600 "$INTERCAMBIO.nuevo" && mkswap "$INTERCAMBIO.nuevo" >/dev/null && mv -f "$INTERCAMBIO.nuevo" "$INTERCAMBIO"; } \
      || { rm -f "$INTERCAMBIO.nuevo"; return 1; }
  fi
  swapon "$INTERCAMBIO" || { rm -f "$INTERCAMBIO"; return 1; } # uno que no sirve se crea de nuevo en el próximo
  log "intercambio: 4 GB encendidos"
}
fin_tramos() {
  local res=ok linea t=/var/www/estado/tramos.txt
  ayudantes_vuelven || true
  [ "$1" = 0 ] || res="fallo en $TRAMO_N"
  [ -z "${AVISOS:-}" ] || res="$res, con avisos"
  log "tramo $TRAMO_N: $((SECONDS - TRAMO_T)) s" || true
  linea="tramos ($res, commit $COMMIT):${TRAMOS# ·} · $TRAMO_N $((SECONDS - TRAMO_T)) s · total $SECONDS s"
  log "$linea" || true
  { mkdir -p /var/www/estado && echo "$(date -Is) $linea" >> "$t" && tail -n 500 "$t" > "$t.nuevo" && mv -f "$t.nuevo" "$t"; } 2>/dev/null || true
}
trap 'fin_tramos $?' EXIT
# 24 dic · Cortado por el tope de tolatino-sync (SIGTERM), sin esto salía con 0 y la línea decía «ok».
trap 'exit 143' TERM

# 1) El script de sincronización con candado (corrige el choque del primer arranque). Es el ÚNICO camino por el que el servidor se arregla solo (sin
#    SSH): se instala solo si es bash válido y con cambio atómico (infra/comun/lib.sh · instalar_si_valido); si no, sigue el anterior y /estado/ lo dice.
#    instalar_si_valido devuelve 1 si no es bash válido y 2 si no se pudo copiar (disco lleno, permisos): /estado/ dice cuál de los dos.
mkdir -p /var/www/estado
SYNC_R=0; instalar_si_valido "$REPO/infra/pruebas/tolatino-sync" /usr/local/bin/tolatino-sync || SYNC_R=$?
case "$SYNC_R" in
  0) echo "tolatino-sync: el del commit $COMMIT ($(date -Is))" > /var/www/estado/sync.txt ;;
  1) echo "tolatino-sync: el del commit $COMMIT NO es bash válido; sigue el anterior ($(date -Is))" > /var/www/estado/sync.txt ;;
  *) echo "tolatino-sync: el del commit $COMMIT no se pudo instalar (¿disco lleno?); sigue el anterior ($(date -Is))" > /var/www/estado/sync.txt ;;
esac
# 1b) 23 nov · tolatino-sync cada 20 s y a su hora. Antes: cada 60 s con la precisión por omisión de systemd (AccuracySec=1min), así que un push esperaba
#     hasta ~2 min a que el servidor se enterara. Cada vuelta sin cambios es un «git fetch» y nada más (el candado impide que dos se pisen). El temporizador
#     nació con el cloud-init (que ya trae esto para una máquina nueva); aquí se ajusta la viva con un añadido de systemd, solo si cambió. Nunca corta.
#     28 nov · OJO: en systemd, un «OnUnitActiveSec=» vacío borra TODOS los disparos del temporizador, también el «OnBootSec=30» del archivo base. Sin
#     él, tras un reinicio el temporizador no vuelve a dispararse nunca (OnUnitActiveSec cuenta desde la última vuelta, y tras arrancar no hubo
#     ninguna): el sandbox quedó parado del 26 al 28 nov por el reinicio automático de las 04:30. Por eso el añadido vuelve a poner OnBootSec=30
#     después del borrado (guardián despliegueCorto; el rescate escribe este mismo texto: sandboxSeArreglaSolo).
SYNC_DROPIN=/etc/systemd/system/tolatino-sync.timer.d/intervalo.conf
SYNC_TIMER=$'[Timer]\nOnUnitActiveSec=\nOnBootSec=30\nOnUnitActiveSec=20\nAccuracySec=1s'
if [ "$(cat "$SYNC_DROPIN" 2>/dev/null || true)" != "$SYNC_TIMER" ]; then
  { mkdir -p "${SYNC_DROPIN%/*}" && printf '%s\n' "$SYNC_TIMER" > "$SYNC_DROPIN" && systemctl daemon-reload && systemctl restart tolatino-sync.timer \
    && log "tolatino-sync: cada 20 s (AccuracySec=1s)"; } || log "tolatino-sync: no se pudo ajustar el temporizador (sigue el de antes)"
fi
# 1c) 26 nov · El tope de cada vuelta (TimeoutStartSec=3600) también en la máquina viva, por escrito: el cloud-init lo trae para una máquina nueva, pero
#     la viva nació antes de que el cloud-init viviera en el repo. Una vuelta colgada la corta systemd y el temporizador sigue (la siguiente arranca a
#     los 20 s); dentro de ese tope, tolatino-sync corta antes el fetch (120 s), el clon (300 s) y deploy.sh (50 min) y lo dice en /estado/.
SYNC_TOPE_DROPIN=/etc/systemd/system/tolatino-sync.service.d/tope.conf
SYNC_TOPE=$'[Service]\nTimeoutStartSec=3600'
if [ "$(cat "$SYNC_TOPE_DROPIN" 2>/dev/null || true)" != "$SYNC_TOPE" ]; then
  { mkdir -p "${SYNC_TOPE_DROPIN%/*}" && printf '%s\n' "$SYNC_TOPE" > "$SYNC_TOPE_DROPIN" && systemctl daemon-reload \
    && log "tolatino-sync: tope de cada vuelta 3600 s"; } || log "tolatino-sync: no se pudo fijar el tope de la vuelta (sigue el de antes)"
fi

# 2) Secretos del sandbox: se generan una sola vez en el servidor, nunca viven en el repo.
mkdir -p /etc/tolatino
if [ ! -f "$ENV_FILE" ]; then
  log "creando $ENV_FILE"
  # 22 nov · umask 077 solo para crear este archivo (subshell): antes quedaba puesto el resto del guion y, en un servidor recién nacido,
  # /var/www/mantenimiento nacía 700 (nginx no la leía: 503 pelado en vez de la página) y diag.txt y tramos.txt 600.
  ( umask 077
    cat > "$ENV_FILE" <<EOF
POSTGRES_PASSWORD=$(openssl rand -hex 24)
MINIO_ROOT_USER=tolatino
MINIO_ROOT_PASSWORD=$(openssl rand -hex 24)
EOF
  )
fi
# Secretos que se agregaron después: se completan sin tocar los que ya existen (las recetas, en infra/comun/lib.sh).
#   AUTH_SECRET · DATOS_SECRET (cifrado de columna op_private, 4j: perderla vuelve ilegibles las notas vivas) · BARRIDO_TOKEN (0078) ·
#   QR_LLAVE_PRIVADA (6c: una por entorno; un QR del sandbox nunca vale en producción) · VAPID_PRIVADA (8c) · REVISION_CODIGO_* (8i: el código fijo de
#   cada cuenta de revisión de Apple y Google; nunca en el repo ni en el chat).
#   DB_APP_PASSWORD · DB_LECTURA_PASSWORD (E5, BM: la clave del rol de la app y la de lectura; 3c-roles se las pone a los roles).
#   DB_ACCESO_LLAVE (Seguridad · S-03: la llave con la que la app firma quién pide; 3c-roles la deja en la base, la app la recibe del compose).
for n in AUTH_SECRET DATOS_SECRET BARRIDO_TOKEN QR_LLAVE_PRIVADA VAPID_PRIVADA DB_APP_PASSWORD DB_LECTURA_PASSWORD DB_ACCESO_LLAVE \
         REVISION_CODIGO_CLIENTE REVISION_CODIGO_NEGOCIO REVISION_CODIGO_REPARTIDOR REVISION_CODIGO_PUERTA; do
  secreto_nace "$ENV_FILE" "$n"
done
chmod 600 "$ENV_FILE"

# 2a) 9o · El sobre sellado: la llave age del sandbox (la pública en /estado/llave.txt) y los secretos de terceros que lleguen sellados para él
#     (infra/pruebas/sellado/sandbox/*.age; Paquete 9-1 → 9q). Nunca detiene el despliegue: sin age o sin sobres, sigue como siempre.
FP_AGE=$(sellado_preparar /var/www/estado/llave.txt || true)
sellado_abrir "$REPO/infra/pruebas/sellado" sandbox "$ENV_FILE" "$REPO/infra/comun/secretos.json" /var/www/estado/sobres.txt || true

# 2b) Fotos: Garage (S3 propio). Antes que el resto: su configuración (con secretos) tiene que existir antes de montar
#     el contenedor. La primera vez crea el bucket y la llave de la app (a $ENV_FILE), que el paso 3 le pasa a la app.
# shellcheck disable=SC2097,SC2098  # (como siempre: ENV_FILE va al proceso de medios.sh y el mismo valor a sus argumentos)
ENV_FILE="$ENV_FILE" GARAGE_TOML=/etc/tolatino/garage.toml bash "$REPO/infra/pruebas/medios.sh" docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml" \
  || log "medios: falló la preparación (las fotos no se pueden subir)"

# 2c) Diagnóstico a la vista (sin SSH): disco, Docker y la base, en /estado/diag.txt. Si el disco pasa del 85 %, se libera lo que Docker
#     puede rehacer (caché de builds, imágenes sin uso); nunca volúmenes.
COMPOSE=(docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml")
disco_liberar
diag "antes"

# 3) Construir → migrar → cambiar (22 nov; el orden de producción, infra/comun/azulverde.sh). Mientras se construye la imagen y se migra la base, la
#    app VIEJA sigue sirviendo; si algo de eso falla, el despliegue se detiene SIN tocar el contenedor de la app (sigue lo de antes; la app vieja
#    tolera la base nueva: guardián migracionReversible). Solo al final (4b) se cambia de contenedor: unos segundos, con la página de mantenimiento.
#    Antes era al revés: «up --build» quitaba la app vieja antes de saber si la nueva arrancaba, y la app nueva corría ~1 min contra la base vieja.
export TOLATINO_COMMIT="$COMMIT"
base_lista() { # base_lista INTENTOS PAUSA: 0 cuando la base contesta
  local i
  for i in $(seq 1 "$1"); do
    "${COMPOSE[@]}" exec -T db pg_isready -h 127.0.0.1 -U tolatino -d tolatino >/dev/null 2>&1 && return 0
    sleep "$2"
  done
  return 1
}
# 22 nov · base_sana INTENTOS PAUSA: 0 cuando Docker ya da la base por «healthy». Compose no espera: si el healthcheck (cada 10 s) todavía dice
# «unhealthy», «up» de la app falla al instante aunque pg_isready ya conteste. Va antes de cada «up» de la app.
base_sana() {
  local i id
  for i in $(seq 1 "$1"); do
    id=$("${COMPOSE[@]}" ps -q db 2>/dev/null || true)
    [ -n "$id" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || true)" = healthy ] && return 0
    sleep "$2"
  done
  return 1
}
# 22 nov · Entre migrar y cambiar la app, un paso accesorio (la semilla de pruebas, el mapa, la recarga de nginx) NO corta el despliegue: con la base
# ya migrada, cortar dejaba la app vieja contra la base nueva y el reintento repetía lo mismo. Se anota (registro y /estado/avisos.txt), la app se
# cambia igual y, si hubo avisos, el despliegue termina en FALLO DESPUÉS de cambiar (tolatino-sync lo reintenta a los 15 min). Prueba: orden-despliegue.
AVISOS=""
: > /var/www/estado/avisos.txt
aviso() { log "AVISO: $*"; AVISOS="$AVISOS · $*"; echo "$(date -Is) commit $COMMIT · $*" >> /var/www/estado/avisos.txt || true; }
tramo base
# 3a) La base y las fotos arriba, sin tocar la app. Si la base tarda en quedar sana (recuperación después de un corte), se espera hasta 10 min.
"${COMPOSE[@]}" up -d db medios || log "base: «up -d db medios» falló; se espera a que conteste"
if ! base_lista 60 10; then
  diag "la base no contesta"
  log "la base no contestó en 10 min: no se cambia nada (la app sigue con lo de antes)"
  exit 1
fi

# 3b) La imagen. 22 nov · Solo se construye si cambió lo que entra en ella (infra/comun/lib.sh · huella_imagen: las rutas «!» del .dockerignore, la
#     receta y el .dockerignore, por contenido). Si la huella y la imagen son las de la última construcción buena, se reutiliza. Ante la duda (sin
#     huella, sin imagen, otra imagen) se construye. Un build que falla NO se reintenta como si fuera la base (antes: dos builds cada 15 min) y no
#     toca la app: sigue la versión anterior. La app se recrea igual en 4b: TOLATINO_COMMIT (environment) cambia y /api/salud dice el commit desplegado.
tramo imagen
ayudantes_vuelven || true   # los que dejó parados un despliegue cortado a mitad
HUELLA=$(huella_imagen || true)
IMAGEN_ANTES=$(docker image inspect tolatino/web:pruebas --format '{{.Id}}' 2>/dev/null || true)
if [ -n "$HUELLA" ] && [ -n "$IMAGEN_ANTES" ] && [ "$(cat /var/lib/tolatino/imagen-huella 2>/dev/null || true)" = "$HUELLA $IMAGEN_ANTES" ]; then
  log "imagen: no cambió lo que entra en ella (huella ${HUELLA:0:12}): se reutiliza ${IMAGEN_ANTES:7:12}"
else
  log "imagen: se construye (commit $COMMIT, huella ${HUELLA:-sin huella})"
  intercambio_listo || log "intercambio: no se pudo encender (se construye así)"
  ayudantes_paran || true
  if ! "${COMPOSE[@]}" build web; then
    diag "la imagen no se pudo construir"
    log "la imagen no se pudo construir: la app sigue con lo de antes"
    exit 1
  fi
  ayudantes_vuelven || true
  # La huella queda con la imagen que salió (la próxima subida con la misma huella y esta imagen no construye).
  mkdir -p /var/lib/tolatino
  if [ -n "$HUELLA" ]; then echo "$HUELLA $(docker image inspect tolatino/web:pruebas --format '{{.Id}}' 2>/dev/null || true)" > /var/lib/tolatino/imagen-huella
  else rm -f /var/lib/tolatino/imagen-huella; fi
fi

tramo migraciones
# 3c) Base de datos: migraciones pendientes, en orden, una sola vez cada una (con la app vieja sirviendo). Si una falla, se detiene aquí.
bash "$REPO/packages/db/migrar.sh" "${COMPOSE[@]}"
# 3c-roles) E5 (BM) · La app nueva entra con el rol de la app (tolatino_app: sin DDL, sin truncate, sin borrar la auditoría, con RLS; 0390), no como dueño.
#     Su clave (nace en el servidor, paso 2) se le pone al rol aquí, con la app vieja sirviendo y ANTES de cambiarla: si falla, se detiene aquí y la app
#     sigue con lo de antes (la vieja entra como tolatino). Guardián rolesMinimoPrivilegio.
DB_APP_PASSWORD=$(grep -m1 '^DB_APP_PASSWORD=' "$ENV_FILE" | cut -d= -f2-) DB_LECTURA_PASSWORD=$(grep -m1 '^DB_LECTURA_PASSWORD=' "$ENV_FILE" | cut -d= -f2-) \
  DB_ACCESO_LLAVE=$(grep -m1 '^DB_ACCESO_LLAVE=' "$ENV_FILE" | cut -d= -f2-) \
  bash "$REPO/packages/db/roles.sh" "${COMPOSE[@]}"

tramo semilla
# 3c-semilla) Semilla del SANDBOX (decisión I: datos de ejemplo solo en pruebas). Se vuelve a aplicar si cambia. 22 nov · Si falla, se anota y la app
#     se cambia igual (la semilla son datos de ejemplo; el esquema ya está migrado): el despliegue termina en FALLO después y se reintenta.
SEMILLA_DIR="$REPO/infra/pruebas/semilla" bash "$REPO/packages/db/migrar.sh" --semilla-pruebas "${COMPOSE[@]}" \
  || aviso "la semilla de pruebas falló (la app nueva se cambia igual; el despliegue queda en FALLO y se reintenta)"
tramo aparte
# 3c-demos) Los negocios DEMO del fundador (17 nov: 850, 10 en las 5 subcategorías principales de cada categoría, en las 5 ciudades, con
#     historia de años): SOLO el sandbox. El CI no los carga (sus pruebas cuentan sobre la semilla de siempre) y producción nunca (candado de
#     migrar.sh). Cada archivo marca is_demo y es idempotente (llaves fijas; se vuelve a aplicar si cambia).
#     El SQL (≈ 120 MB) NO va en el repo: lo generan aquí los generadores deterministas de scripts/semilla/demos/ (node de la imagen base,
#     sin red), así que sale igual cada vez y migrar.sh solo vuelve a aplicar el archivo que cambió.
#     Ronda 2 (17 nov): ≈ 7.000 negocios y ≈ 400 eventos más; cargar todo tarda bastante más que el tope del servicio (TimeoutStartSec=3600),
#     así que va APARTE (systemd-run, como el mapa): el despliegue de la app nunca espera por los demos. Cada archivo queda anotado al
#     terminar (schema_seeds), así que si se corta, la próxima vuelta sigue con los que faltan.
if [ -d "$REPO/scripts/semilla/demos" ] && ! systemctl is-active --quiet tolatino-demos; then
  log "demos: se generan y se cargan aparte (tolatino-demos)"
  # shellcheck disable=SC2048  # (como siempre: las partes del compose no llevan espacios)
  systemd-run --unit tolatino-demos --collect bash -c "docker run --rm --network none -v '$REPO':/repo -w /repo node:22-alpine \
    sh -c 'for g in scripts/semilla/demos/grupo-*.mjs scripts/semilla/demos/r2-*.mjs; do [ -f \"\$g\" ] || continue; node \"\$g\" || exit 1; done' \
    && SEMILLA_DIR='$REPO/infra/pruebas/demos' bash '$REPO/packages/db/migrar.sh' --semilla-pruebas ${COMPOSE[*]}" \
    || echo "[deploy] demos: no se pudo lanzar (la app sigue con lo de antes)"
fi

# 3c-bis/ter/quater) Lo que sale del repo (infra/comun/lib.sh · indexar_docs): el Centro de ayuda (7a: docs/ayuda/ → help_articles), las páginas
#     legales (9e: docs/legal/ → legal_pages; un archivo que cambió es una versión NUEVA en borrador, publicar es del Super Admin) y las cadenas de la
#     interfaz (9f: apps/web/lib/cms-cadenas.json → cms_strings; lo editado en el Super Admin se respeta). Cada uno con el node de la imagen base, sin
#     red, imprime SQL que psql aplica en una transacción; lo mismo otra vez no cambia nada. Si uno falla, la app sigue con lo de antes.
PSQL=("${COMPOSE[@]}" exec -T db psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -v VERBOSITY=terse -U tolatino -d tolatino -qAt)
indexar_docs "$REPO" "${PSQL[@]}"
# 3c-vivo) 16 dic · El contenido de muestra al día (infra/pruebas/vivo.sql): la semilla se carga cuando su archivo cambia, con las fechas de ese día,
#     y semanas después Comunidad, «Hoy en el barrio» y «Esta semana» salían vacíos o viejos. Mueve hacia adelante SOLO las filas de muestra (con su
#     propio candado: una base que no dice que es el sandbox no recibe nada) y otra vuelta no cambia nada. Como la semilla: si falla, aviso y la app
#     sigue. Y cada día a las 06:20 de Nueva York (temporizador transitorio: un reinicio lo borra y el siguiente despliegue lo vuelve a crear).
"${PSQL[@]}" < "$REPO/infra/pruebas/contenido.sql" || aviso "el contenido de muestra extra no se cargó (la app sigue; infra/pruebas/contenido.sql)"
"${PSQL[@]}" < "$REPO/infra/pruebas/vivo.sql" || aviso "el contenido vivo de muestra no se puso al día (la app sigue; infra/pruebas/vivo.sql)"
#     18 dic · Cada HORA (a los :20): una oferta de muestra vive 24 h y la que pasa de 12 h vuelve a 1 h; una vez al día dejaba un hueco antes de las 6:20.
#     vivo.sql solo mueve lo que ya está viejo: una vuelta de más no cambia nada. El temporizador viejo (diario, «tolatino-vivo») se apaga.
systemctl stop tolatino-vivo.timer 2>/dev/null || true
if ! systemctl is-active --quiet tolatino-vivo-hora.timer; then
  systemd-run --unit tolatino-vivo-hora --on-calendar '*-*-* *:20:00 America/New_York' --collect bash -c "${PSQL[*]} < '$REPO/infra/pruebas/vivo.sql'" \
    || log "contenido vivo: no se pudo crear el temporizador de cada hora (se reintenta en el próximo despliegue)"
fi

# 3d) Mapa: teselas propias de Pensilvania. Generarlas tarda minutos: si faltan, se hacen aparte (systemd-run) y al
#     terminar se enciende el servidor de teselas. El despliegue de la app nunca espera por el mapa.
MAPA=/var/lib/tolatino/mapa
COMPOSE_MAPA=(docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml" --profile mapa)
# 16 dic · El estilo propio (infra/mapa/estilo) lo lee tileserver-gl al arrancar: su huella va al servicio (MAPA_ESTILO_HUELLA, del compose) y, si
#     el estilo cambia, `up -d` recrea el contenedor. Sin huella (carpeta ilegible) el mapa sigue con lo de antes.
MAPA_ESTILO_HUELLA="$(cat "$REPO"/infra/mapa/estilo/*.json 2>/dev/null | sha256sum | cut -c1-16)" || MAPA_ESTILO_HUELLA=""
export MAPA_ESTILO_HUELLA
if [ -f "$MAPA/pennsylvania.mbtiles" ]; then
  "${COMPOSE_MAPA[@]}" up -d mapa || log "teselas: el servidor del mapa no arrancó (la app sigue; el mapa sale sin teselas)"
elif ! systemctl is-active --quiet tolatino-mapa; then
  log "teselas: no existen todavía, se generan aparte"
  systemd-run --unit tolatino-mapa --collect bash -c "bash '$REPO/infra/mapa/generar.sh' '$MAPA' && MAPA_ESTILO_HUELLA=$MAPA_ESTILO_HUELLA ${COMPOSE_MAPA[*]} up -d mapa" || true
fi

# 3f) Moderación de imágenes propia (5d): se construye y se enciende aparte (perfil «moderacion»). Si falla, la app sigue
#     arriba y las fotos nuevas de la Comunidad esperan revisión manual; nunca se publican sin revisar.
COMPOSE_MOD=(docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml" --profile moderacion)
if ! systemctl is-active --quiet tolatino-moderacion; then
  # shellcheck disable=SC2048  # (como siempre: las partes del compose no llevan espacios)
  systemd-run --unit tolatino-moderacion --collect ${COMPOSE_MOD[*]} up -d --build moderacion-img || true
fi

# 3f-2) Video de presentación (C-001): ffmpeg propio, se construye y se enciende aparte (perfil «video»). Si falla, la app sigue arriba y
#     subir un video dice «no está disponible ahora»; los videos que ya están se siguen viendo (los sirve el almacén de medios).
COMPOSE_VID=(docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml" --profile video)
if ! systemctl is-active --quiet tolatino-video; then
  # shellcheck disable=SC2048
  systemd-run --unit tolatino-video --collect ${COMPOSE_VID[*]} up -d --build video || true
fi

# 3g) Traductor propio (5h, «Ver traducción»): se baja y se enciende aparte (perfil «traductor»). Primero los modelos español ↔ inglés
#     (una sola vez, al volumen; si ya están, no baja nada) y después el traductor, solo en la red interna. Si algo falla, la app sigue
#     arriba y «Ver traducción» dice «La traducción no está disponible ahora.»; el texto nunca va a un tercero.
COMPOSE_TRAD=(docker compose --env-file "$ENV_FILE" -f "$REPO/infra/pruebas/docker-compose.yml" --profile traductor)
if ! systemctl is-active --quiet tolatino-traductor; then
  systemd-run --unit tolatino-traductor --collect bash -c "${COMPOSE_TRAD[*]} run --rm traductor-modelos && ${COMPOSE_TRAD[*]} up -d traductor" || true
fi

# 3e) Direcciones propias: tramos de calle del Censo (TIGER) para ubicar direcciones de entrega. Aparte y sin esperar;
#     el script mismo no hace nada si la carga tiene menos de 90 días.
if ! systemctl is-active --quiet tolatino-direcciones; then
  systemd-run --unit tolatino-direcciones --collect bash "$REPO/infra/direcciones/generar.sh" /var/lib/tolatino/direcciones \
    "${COMPOSE[@]}" || true
fi
# 3h) 9m · Retiros del fabricante (NHTSA, datos públicos): una vez al mes, aparte y sin esperar (el script no hace nada si tiene menos de 30 días).
if ! systemctl is-active --quiet tolatino-retiros; then
  systemd-run --unit tolatino-retiros --collect bash "$REPO/infra/retiros/generar.sh" /var/lib/tolatino/retiros "${COMPOSE[@]}" || true
fi
# 3i) 24 nov · Retiro del sitio de vista previa (decisión AQ: estuvo del 23 al 24 nov y se quitó del repo). Deja el servidor limpio sin SSH: el
#     contenedor y su imagen, sus carpetas, su contraseña y su usuario de la base. Idempotente y corto: cada orden tolera que lo suyo ya no exista y,
#     cuando no queda nada, no anota nada. Nunca corta el despliegue: un fallo es una línea en el registro (no un aviso) y se reintenta en el siguiente.
#     El usuario de la base: es una operación sobre la base de PRUEBAS, NO una migración (ese usuario no nació de una migración: lo creó el guion del
#     sitio en este servidor, y en producción nunca existió). Solo toca a tolatino_vista: corta sus sesiones, le quita los privilegios por omisión que le
#     dio «tolatino», «drop owned by» (no era dueño de nada: solo pierde sus permisos sobre tablas, secuencias, funciones y la base) y se borra el rol.
#     Guardián vistaPreviaRetirada.
retirar_vista_previa() {
  local c i r quedaba=0
  systemctl stop tolatino-vista >/dev/null 2>&1 || true
  # shellcheck disable=SC2046  # (los identificadores de Docker no llevan espacios)
  for c in tolatino-pruebas-vista-previa-1 $(docker ps -aq --filter label=com.docker.compose.service=vista-previa 2>/dev/null); do
    docker container inspect "$c" >/dev/null 2>&1 && { quedaba=1; docker rm -f "$c" >/dev/null 2>&1 || true; }
  done
  for i in $(docker image ls -q tolatino/vista-previa 2>/dev/null | sort -u); do quedaba=1; docker image rm -f "$i" >/dev/null 2>&1 || true; done
  for c in /var/lib/tolatino/vista /var/www/vista /etc/tolatino/vista.env; do if [ -e "$c" ]; then quedaba=1; rm -rf "$c"; fi; done
  r=$("${PSQL[@]}" <<'SQL'
select 'existia' from pg_roles where rolname = 'tolatino_vista';
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_vista') then
    perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'tolatino_vista';
    alter default privileges for role tolatino in schema public revoke all on tables from tolatino_vista;
    alter default privileges for role tolatino in schema public revoke all on sequences from tolatino_vista;
    drop owned by tolatino_vista;
    drop role tolatino_vista;
  end if;
end $$;
select count(*) from pg_roles where rolname = 'tolatino_vista';
SQL
  ) || return 1
  case "$r" in existia*) quedaba=1 ;; esac
  [ "$quedaba" = 0 ] || log "vista previa: retirados los restos del servidor (contenedor, imagen, carpetas, usuario de la base)"
  [ "${r##*$'\n'}" = 0 ]
}
retirar_vista_previa || log "vista previa: no se pudo retirar todo (se reintenta en el próximo despliegue; la app no se entera)"

tramo nginx
# 4) nginx: la app en /, la página de estado del servidor en /estado y, mientras la app cambia de contenedor o no contesta, la página de mantenimiento
#    (la de producción, infra/comun/mantenimiento/index.html) en vez del «502 Bad Gateway» de nginx. Va ANTES de cambiar de contenedor. 22 nov · La
#    configuración nueva solo se queda si «nginx -t» la acepta; si no, vuelve la ÚLTIMA BUENA («.buena»: se guarda solo después de un «nginx -t» que
#    pasa; antes se copiaba «.anterior» sin saber si servía, y un despliegue cortado a mitad dejaba la rota como «anterior»). Nada de esto corta el
#    despliegue: un fallo es un aviso (/estado/avisos.txt) y la app se cambia igual. Una recarga que falla se intenta como reinicio (nginx parado).
# 4-https) 3 dic · Paquete 8-0: el origen cifrado para Cloudflare «Full (strict)» (guardián origenHttps). (a) La IP real del vecino: solo desde los rangos
#    de Cloudflare del repo (infra/comun/cloudflare-rangos.txt; sin red). (b) La llave del origen nace AQUÍ una vez (umask 077, 600, nunca sale ni se
#    publica) y la solicitud (CSR, pública) queda en /estado/csr.txt; Claude la firma con Cloudflare Origin CA y el certificado (público) vuelve
#    sellado (ORIGEN_CERT, base64; scripts/produccion/cloudflare.sh origen). (c) El 443 se enciende solo con un certificado vigente que es de ESTA llave;
#    uno que no casa o vencido no se instala (sigue el de antes, si había) y se avisa. Sin certificado, tolatino-ssl.conf queda vacío: solo el 80.
ORIGEN_LLAVE=/etc/tolatino/origen.key; ORIGEN_CERT_PEM=/etc/tolatino/origen.crt; ORIGEN_DOMINIO=pruebas.tolatino.com
ORIGEN_NGINX=/etc/nginx; ORIGEN_ESTADO=/var/www/estado
origen_https() {
  local b64 nuevo pub_llave n="$ORIGEN_NGINX" e="$ORIGEN_ESTADO"
  mkdir -p "$n" "$e" "${ORIGEN_LLAVE%/*}" || return 1
  # Seguridad · S-13 · Y el mapa del filtro de origen sobre el par REAL de la conexión ($realip_remote_addr): los mismos rangos y la propia máquina.
  { grep -E '^[0-9a-f:.]+/[0-9]+$' "$REPO/infra/comun/cloudflare-rangos.txt" | sed 's/^/set_real_ip_from /; s/$/;/' && echo "real_ip_header CF-Connecting-IP;" \
    && printf 'geo $realip_remote_addr $tolatino_desde_cf {\n    default 0;\n    127.0.0.1/32 1;\n    ::1/128 1;\n' \
    && grep -E '^[0-9a-f:.]+/[0-9]+$' "$REPO/infra/comun/cloudflare-rangos.txt" | sed 's/^/    /; s/$/ 1;/' && echo "}"; } \
    > "$n/tolatino-cloudflare.conf.nuevo" && mv -f "$n/tolatino-cloudflare.conf.nuevo" "$n/tolatino-cloudflare.conf" || return 1
  if [ ! -s "$ORIGEN_LLAVE" ]; then
    ( umask 077; openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$ORIGEN_LLAVE.nueva" 2>/dev/null && mv -f "$ORIGEN_LLAVE.nueva" "$ORIGEN_LLAVE" ) || return 1
    rm -f "$e/csr.txt"
    log "https: llave del origen creada (no sale del servidor)"
  fi
  chmod 600 "$ORIGEN_LLAVE"
  [ -s "$e/csr.txt" ] || openssl req -new -key "$ORIGEN_LLAVE" -subj "/CN=$ORIGEN_DOMINIO" -out "$e/csr.txt" 2>/dev/null || return 1
  chmod 644 "$e/csr.txt"
  pub_llave=$(openssl pkey -in "$ORIGEN_LLAVE" -pubout 2>/dev/null | sha256sum)
  b64=$(grep -m1 '^ORIGEN_CERT=' "$ENV_FILE" | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//" || true)
  if [ -n "$b64" ]; then
    nuevo=$(mktemp)
    if printf '%s' "$b64" | base64 -d > "$nuevo" 2>/dev/null && openssl x509 -in "$nuevo" -noout -checkend 86400 >/dev/null 2>&1 \
       && [ "$(openssl x509 -in "$nuevo" -noout -pubkey 2>/dev/null | sha256sum)" = "$pub_llave" ]; then
      cmp -s "$nuevo" "$ORIGEN_CERT_PEM" || { install -m 0644 "$nuevo" "$ORIGEN_CERT_PEM" && log "https: certificado de origen instalado (vence $(openssl x509 -in "$nuevo" -noout -enddate | cut -d= -f2))"; }
    else
      aviso "https: ORIGEN_CERT no es un certificado vigente de la llave de este servidor (no se instala; firmar de nuevo la solicitud de /estado/csr.txt)"
    fi
    rm -f "$nuevo"
  fi
  if [ -s "$ORIGEN_CERT_PEM" ] && [ "$(openssl x509 -in "$ORIGEN_CERT_PEM" -noout -pubkey 2>/dev/null | sha256sum)" = "$pub_llave" ]; then
    printf 'listen 443 ssl http2;\nlisten [::]:443 ssl http2;\nssl_certificate %s;\nssl_certificate_key %s;\nssl_protocols TLSv1.2 TLSv1.3;\nssl_session_cache shared:TLSORIGEN:10m;\n' \
      "$ORIGEN_CERT_PEM" "$ORIGEN_LLAVE" > "$n/tolatino-ssl.conf"
    echo "https: el origen sirve 443 con el certificado de Cloudflare Origin CA (vence $(openssl x509 -in "$ORIGEN_CERT_PEM" -noout -enddate | cut -d= -f2))" > "$e/https.txt"
  else
    : > "$n/tolatino-ssl.conf"
    echo "https: sin certificado de origen todavía; solo el 80. La solicitud está en /estado/csr.txt" > "$e/https.txt"
  fi
}
nginx_recargar() { systemctl reload nginx || systemctl restart nginx || aviso "nginx: no se pudo recargar ni reiniciar (systemctl)"; }
install -d -m 0755 /var/www/mantenimiento
install -m 0644 "$REPO/infra/comun/mantenimiento/index.html" /var/www/mantenimiento/index.html || aviso "nginx: no se pudo instalar la página de mantenimiento"
origen_https || aviso "https: no se pudo preparar el origen cifrado (sigue solo el 80)"
touch "$ORIGEN_NGINX/tolatino-ssl.conf" "$ORIGEN_NGINX/tolatino-cloudflare.conf" || true
# Seguridad · S-13 · El filtro de origen (nginx-pruebas.conf: 444 a lo que no llega de Cloudflare). El sitio usa $tolatino_desde_cf, así que el mapa
# existe SIEMPRE: cerrado (solo los rangos y la propia máquina) si está completo y nginx lo acepta; si no, abierto (default 1, como antes del filtro),
# con aviso. Si con el abierto tampoco pasa «nginx -t», el problema es otro: vuelve el cerrado y sigue el camino de la última buena de abajo. Lo
# aplicado queda en /estado/filtro-origen.txt. Nunca deja el sandbox sin el 80. Prueba: origen-https.test.sh; guardián vigiaPorOidc.
filtro_origen() {
  local f="$ORIGEN_NGINX/tolatino-cloudflare.conf" e="$ORIGEN_ESTADO/filtro-origen.txt" n
  n=$(grep -cE '^    [0-9a-f:.]+/[0-9]+ 1;$' "$f" 2>/dev/null) || n=0
  rm -f "$f.cerrado"
  if grep -qx '    default 0;' "$f" 2>/dev/null && [ "$n" -gt 12 ]; then
    if nginx -t >/dev/null 2>&1; then
      echo "filtro de origen: CERRADO · solo Cloudflare ($((n - 2)) rangos de infra/comun/cloudflare-rangos.txt) y la propia máquina; lo demás 444 · commit $COMMIT · $(date -Is)" > "$e"; return 0
    fi
    cp -p "$f" "$f.cerrado"
  fi
  { grep -v -e '^geo ' -e '^    ' -e '^}$' "$f" 2>/dev/null; printf 'geo $realip_remote_addr $tolatino_desde_cf {\n    default 1;\n}\n'; } > "$f.nuevo" && mv -f "$f.nuevo" "$f"
  if [ -f "$f.cerrado" ] && ! nginx -t >/dev/null 2>&1; then
    mv -f "$f.cerrado" "$f"
    echo "filtro de origen: CERRADO (nginx -t falla por otra cosa: sigue el camino de la última buena) · commit $COMMIT · $(date -Is)" > "$e"; return 0
  fi
  rm -f "$f.cerrado"
  echo "filtro de origen: ABIERTO (los rangos no estaban completos o nginx no los aceptó) · commit $COMMIT · $(date -Is)" > "$e"
  aviso "Seguridad · S-13: el filtro de origen quedó ABIERTO (ver /estado/filtro-origen.txt)"
}
filtro_origen || aviso "Seguridad · S-13: no se pudo preparar el filtro de origen"
NGINX_SITIO=/etc/nginx/sites-available/tolatino-pruebas
{ install -m 0644 "$REPO/infra/pruebas/nginx-pruebas.conf" "$NGINX_SITIO" && ln -sf "$NGINX_SITIO" /etc/nginx/sites-enabled/tolatino-pruebas \
  && rm -f /etc/nginx/sites-enabled/estado /etc/nginx/sites-enabled/default; } || aviso "nginx: no se pudo instalar la configuración del commit $COMMIT"
# 3 dic · El 443 (tolatino-ssl.conf) NO va en la copia buena: la .buena lo incluye. Si con él nginx no pasa «nginx -t» (un certificado o una llave que
# nginx no acepta), se apaga el 443 (archivo vacío, solo el 80) y se prueba otra vez: así un reinicio nunca deja el sandbox sin el 80. Si tampoco era el
# 443 (el sitio del commit está roto), el 443 vuelve como estaba y sigue el camino de siempre (la última buena); si la buena tampoco pasa, se apaga el
# 443 como último intento. Prueba: origen-https.test.sh.
TLS_CONF="$ORIGEN_NGINX/tolatino-ssl.conf"
apagar_443() { [ -s "$TLS_CONF" ] && cp -p "$TLS_CONF" "$TLS_CONF.apagado" && : > "$TLS_CONF" && nginx -t; }
if nginx -t; then
  cp -p "$NGINX_SITIO" "$NGINX_SITIO.buena" || aviso "nginx: no se pudo guardar la copia buena"
  nginx_recargar
elif apagar_443; then
  aviso "https: con el certificado de origen nginx no pasa «nginx -t»: 443 apagado (solo el 80) hasta un certificado que sirva (ver $TLS_CONF.apagado)"
  cp -p "$NGINX_SITIO" "$NGINX_SITIO.buena" || aviso "nginx: no se pudo guardar la copia buena"
  nginx_recargar
else
  [ -s "$TLS_CONF.apagado" ] && [ ! -s "$TLS_CONF" ] && cp -p "$TLS_CONF.apagado" "$TLS_CONF"
  rm -f "$TLS_CONF.apagado"
  aviso "nginx: la configuración del commit $COMMIT no pasa «nginx -t»; se vuelve a la última buena"
  if [ -f "$NGINX_SITIO.buena" ]; then
    cp -p "$NGINX_SITIO.buena" "$NGINX_SITIO" || true
    if nginx -t; then nginx_recargar
    elif apagar_443; then aviso "https: la última buena solo pasa sin el 443: 443 apagado (solo el 80)"; nginx_recargar
    else aviso "nginx: tampoco pasa la última buena (nginx sigue con la que tiene en memoria; NO reiniciar el servidor)"; fi
  else
    aviso "nginx: no hay copia buena a la que volver (nginx sigue con la que tiene en memoria; NO reiniciar el servidor)"
  fi
fi

tramo recrear
# 4b) Cambiar: la app nueva (y barrido y push si cambió su imagen). barrido y push paran en segundos (init + stop_grace_period en el compose; antes
#     Docker esperaba 10 s por cada uno); durante el cambio nginx muestra la página de mantenimiento. Antes de cada «up» se espera a que Docker dé la base
#     por «healthy» (hasta 10 min); si el primero falla, se reintenta una vez (sin construir otra vez).
base_sana 60 10 || log "la base no quedó «healthy» en 10 min: se intenta igual"
log "docker compose up (commit $COMMIT)"
if ! "${COMPOSE[@]}" up -d --remove-orphans; then
  log "la app nueva no arrancó a la primera: se espera a que la base quede «healthy» (hasta 10 min) y se reintenta"
  diag "primer intento fallido"
  base_sana 60 10 || true
  "${COMPOSE[@]}" up -d --remove-orphans || { diag "segundo intento fallido"; exit 1; }
fi
diag "después"
docker image prune -f >/dev/null 2>&1 || true

tramo salud
# 5) Comprobación real: la app responde, ve la base con PostGIS y es la DESPLEGADA: 22 nov · el commit que dice /api/salud tiene que ser $COMMIT (con
#    el build aparte del «up», es la única prueba de qué se sirve; un contenedor viejo que sigue contestando daba «OK»). 9o: el despliegue queda anotado
#    en deploy_releases (Sistema › Despliegues) con su resultado; si la base no contesta, se dice y se sigue (el registro nunca cambia el resultado).
if salud_esperar http://127.0.0.1:3000/api/salud 30 3; then
  log "salud: $(cat /tmp/salud.json)"
  SERVIDO=$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' /tmp/salud.json | head -1)
  if [ "$SERVIDO" != "$COMMIT" ]; then
    log "salud: /api/salud contesta con el commit ${SERVIDO:-(ninguno)}, no con $COMMIT: la app nueva no quedó sirviendo"
    "${COMPOSE[@]}" logs --tail=40 web || true
    registrar_despliegue pruebas "$(git rev-parse HEAD)" "$PREVIO" "" unico "$INICIO" "" fallo "/api/salud dice el commit ${SERVIDO:-(ninguno)}, no $COMMIT" "" "" "" >/dev/null || true
    exit 1
  fi
  DIGEST=$(docker image inspect tolatino/web:pruebas --format '{{.Id}}' 2>/dev/null || true)
  registrar_despliegue pruebas "$(git rev-parse HEAD)" "$PREVIO" "$DIGEST" unico "$INICIO" "$(date -u +%FT%TZ)" ok "" "" "" "" >/dev/null || true
  anotar_llave pruebas age_servidor sandbox "${FP_AGE:-}" || true
  if [ -n "$AVISOS" ]; then log "la app nueva sirve, pero el despliegue terminó con avisos (FALLO; se reintenta):$AVISOS"; exit 1; fi
  exit 0
fi
log "la app no respondió en /api/salud a tiempo"
"${COMPOSE[@]}" logs --tail=40 web || true
registrar_despliegue pruebas "$(git rev-parse HEAD)" "$PREVIO" "" unico "$INICIO" "" fallo "la app no respondió en /api/salud a tiempo" "" "" "" >/dev/null || true
exit 1
