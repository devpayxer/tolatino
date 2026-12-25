#!/bin/bash
# 9a · La base local de las pruebas (PostGIS 16-3.5, America/New_York como el sandbox) y Garage (fotos), en contenedores sueltos.
# Si no existen se crean con secretos al azar (la contraseña de la base, la de Garage y su llave), que se anotan en
# $PRUEBAS_SECRETOS (por defecto $PRUEBAS_SALIDA/secretos.env, FUERA del repo). Si ya existen, solo se encienden.
# Después aplica las migraciones y la semilla de pruebas (solo esta base local; nunca producción):
#   bash pruebas/servir/base.sh             contenedores + migraciones + semilla
#   bash pruebas/servir/base.sh --sin-datos contenedores solamente
#   bash pruebas/servir/base.sh --roles     contenedores + los secretos que falten y los roles (sin migrar ni datos; lo usa scripts/ci/subir.mjs)
# Una base NUEVA al lado: PRUEBAS_SALIDA=… PRUEBAS_DB_CONT=otra-db PRUEBAS_DB_PUERTO=5433 PRUEBAS_MEDIOS_CONT=otro-medios PRUEBAS_S3_PUERTO=3910 PRUEBAS_WEB_PUERTO=3912.
# (PRUEBAS_S3_PUERTO y PRUEBAS_WEB_PUERTO son los de Garage, las fotos; el puerto de la APP lo dice PRUEBAS_URL al servir: pruebas/lib/puertos.cjs.)
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
SALIDA="${PRUEBAS_SALIDA:-${TMPDIR:-/tmp}/tolatino-pruebas}"
SEC="${PRUEBAS_SECRETOS:-$SALIDA/secretos.env}"
# 2 dic · La base con la regla de pruebas/lib/base-explicita.cjs: en un worktree sin PRUEBAS_DB_CONT se niega (tlprueba-db-1 es la de otro).
DB_CONT="$(node "$RAIZ/pruebas/lib/base-explicita.cjs")" || exit 2; MEDIOS_CONT="${PRUEBAS_MEDIOS_CONT:-tlprueba-medios-1}"
# 4 dic (9w-7b) · En un worktree con su propia base: salida, base y Garage propios (si no, se escribe el secretos.env y el garage.toml de la copia
# principal y se arranca con su base). Guardián pruebaConfirmaSoloEnSuBase.
node "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2
PUERTO="${PRUEBAS_DB_PUERTO:-5432}"; S3="${PRUEBAS_S3_PUERTO:-3900}"; WEB="${PRUEBAS_WEB_PUERTO:-3902}"
mkdir -p "$SALIDA"; umask 077; touch "$SEC"; chmod 600 "$SEC"
existe() { docker ps -a --format '{{.Names}}' | grep -qx "$1"; }
# 12 dic · Las imágenes, fijadas por su huella y con respaldo si Docker Hub se cae (imagen.sh: Hub con reintentos y, si no, la misma huella de
# mirror.gcr.io); «docker run --pull never» no vuelve a Docker Hub. Guardián ciFuentesExternas. La huella es la de la etiqueta al 12 dic.
IMG_BASE="postgis/postgis:16-3.5"; HUELLA_BASE="sha256:94146ac37bc61e2322f88016056c5920729cb8c64c8542ed590af8fc2abdac07"  # GUARDIAN-OK: huella pública de la imagen
IMG_GARAGE="dxflrs/garage:v2.1.0"; HUELLA_GARAGE="sha256:4c9b34c113e61358466e83fd6e7d66e6d18657ede14b776eb78a93ee8da7cf6a"  # GUARDIAN-OK: huella pública de la imagen

# ── La base ──
if existe "$DB_CONT"; then
  docker start "$DB_CONT" >/dev/null
else
  bash "$RAIZ/pruebas/servir/imagen.sh" "$IMG_BASE" "$HUELLA_BASE"
  CLAVE=$(openssl rand -hex 24)
  # Seguridad · S-75 · El registro de Postgres, como el del sandbox y producción (guardián registroSinDatos).
  docker run -d --pull never --name "$DB_CONT" -e POSTGRES_DB=tolatino -e POSTGRES_USER=tolatino -e POSTGRES_PASSWORD="$CLAVE" -e TZ=America/New_York \
    -p "127.0.0.1:$PUERTO:5432" -v "${DB_CONT}-data:/var/lib/postgresql/data" "$IMG_BASE" postgres \
    -c log_error_verbosity=terse -c log_min_error_statement=panic -c log_statement=none -c log_min_duration_statement=-1 -c log_min_duration_sample=-1 \
    -c log_transaction_sample_rate=0 -c log_parameter_max_length=0 -c log_parameter_max_length_on_error=0 -c 'log_line_prefix=%m [%p] %u@%d %e ' >/dev/null
  sed -i '/^DATABASE_URL=/d' "$SEC"; echo "DATABASE_URL=postgres://tolatino:$CLAVE@127.0.0.1:$PUERTO/tolatino" >> "$SEC"
  echo "[base] $DB_CONT creada (DATABASE_URL en $SEC)"
fi
for i in $(seq 1 60); do docker exec "$DB_CONT" pg_isready -h 127.0.0.1 -U tolatino -d tolatino >/dev/null 2>&1 && break; sleep 1; done
grep -q '^DATABASE_URL=' "$SEC" || echo "⚠ $DB_CONT ya existía y $SEC no tiene la URL de la base: agrégala a mano (la contraseña es la de ese contenedor)" >&2

# ── Garage (fotos): configuración con secretos al azar en la salida, bucket «medios» y la llave de la app ──
if existe "$MEDIOS_CONT"; then
  docker start "$MEDIOS_CONT" >/dev/null
else
  TOML="$SALIDA/garage.toml"; mkdir -p "$SALIDA/garage"
  cat > "$TOML" <<CONF
metadata_dir = "/var/lib/garage/meta"
data_dir = "/var/lib/garage/data"
db_engine = "sqlite"
replication_factor = 1
rpc_bind_addr = "0.0.0.0:3901"
rpc_public_addr = "127.0.0.1:3901"
rpc_secret = "$(openssl rand -hex 32)"
[s3_api]
s3_region = "garage"
api_bind_addr = "0.0.0.0:3900"
root_domain = ".s3.garage"
[s3_web]
bind_addr = "0.0.0.0:3902"
root_domain = ".web.garage"
index = "index.html"
[admin]
api_bind_addr = "0.0.0.0:3903"
admin_token = "$(openssl rand -hex 32)"
CONF
  chmod 644 "$TOML"
  bash "$RAIZ/pruebas/servir/imagen.sh" "$IMG_GARAGE" "$HUELLA_GARAGE"
  docker run -d --pull never --name "$MEDIOS_CONT" -p "127.0.0.1:$S3:3900" -p "127.0.0.1:$WEB:3902" -v "$TOML:/etc/garage.toml:ro" -v "$SALIDA/garage:/var/lib/garage" "$IMG_GARAGE" /garage server >/dev/null
  G() { docker exec "$MEDIOS_CONT" /garage "$@"; }
  for i in $(seq 1 30); do G status >/dev/null 2>&1 && break; sleep 1; done
  NODO=$(G status 2>/dev/null | awk '/^[0-9a-f]{16}/ {print $1; exit}')
  G layout assign -z dc1 -c 5G "$NODO" >/dev/null; G layout apply --version 1 >/dev/null
  G bucket create medios >/dev/null; G bucket website --allow medios >/dev/null
  sed -i '/^MEDIOS_KEY_ID=/d;/^MEDIOS_SECRET=/d' "$SEC"
  echo "[base] $MEDIOS_CONT creado (la llave de la app la crea servir.sh)"
fi

[ "${1:-}" = "--sin-datos" ] && exit 0
# ── Migraciones y semilla de pruebas (migrar.sh: cada una una sola vez; la semilla solo si cambió); con --roles, no ──
if [ "${1:-}" != "--roles" ]; then
bash "$RAIZ/packages/db/migrar.sh" "$RAIZ/pruebas/fakecompose.sh" x
SEMILLA_DIR="$RAIZ/infra/pruebas/semilla" bash "$RAIZ/packages/db/migrar.sh" --semilla-pruebas "$RAIZ/pruebas/fakecompose.sh" x
fi
# E5 (BM) · El servidor de las pruebas entra con el rol de la app (tolatino_app: sin DDL, sin truncate, sin borrar la auditoría, con RLS), como el sandbox; las
# pruebas preparan y miran datos con el dueño (DATABASE_URL). La clave nace aquí una vez (fuera del repo) y se le pone al rol en cada corrida (una base
# recreada la recibe igual); DATABASE_URL_APP es la que usa servir.sh. Guardián rolesMinimoPrivilegio.
for n in DB_APP_PASSWORD DB_LECTURA_PASSWORD; do grep -q "^$n=" "$SEC" || echo "$n=$(openssl rand -hex 24)" >> "$SEC"; done
# Seguridad · S-03 · La llave de prueba que firma quién pide (lib/acceso-db.ts): roles.sh la deja en la base; servir.sh se la pasa al servidor y las pruebas
# la leen del mismo archivo (pruebas/lib/acceso-firmado.cjs).
grep -q "^DB_ACCESO_LLAVE=" "$SEC" || echo "DB_ACCESO_LLAVE=$(openssl rand -hex 32)" >> "$SEC"
( set -a; . "$SEC"; set +a; bash "$RAIZ/packages/db/roles.sh" "$RAIZ/pruebas/fakecompose.sh" x )
APP_CLAVE=$(sed -n 's/^DB_APP_PASSWORD=//p' "$SEC" | tail -1)
sed -i '/^DATABASE_URL_APP=/d' "$SEC"; echo "DATABASE_URL_APP=postgres://tolatino_app:$APP_CLAVE@127.0.0.1:$PUERTO/tolatino" >> "$SEC"
# 15 dic · --roles termina aquí: scripts/ci/subir.mjs lo corre (tras migrar) cuando a $SEC le falta un secreto de los de arriba (una base de antes de S-03).
[ "${1:-}" = "--roles" ] && exit 0
# 9b-1 · El Centro de ayuda (docs/ayuda → help_articles / help_chunks), como lo hace el despliegue del sandbox (infra/pruebas/deploy.sh, 3c-bis).
# Sin esto, una base nueva no tenía ni un artículo y la ayuda, El Compa y sus pruebas (ayu7a, compa7c…) fallaban. Idempotente (sha256).
node "$RAIZ/scripts/ayuda/indexar.mjs" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt > /dev/null
echo "[base] centro de ayuda indexado ($(echo "select count(*) from help_articles where status = 'live'" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -U tolatino -d tolatino -qAt) artículos)"
# 9e · Las páginas legales (docs/legal → legal_pages), como el despliegue del sandbox (deploy.sh, 3c-ter). Idempotente (sha256).
node "$RAIZ/scripts/legal/indexar.mjs" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt > /dev/null
echo "[base] páginas legales indexadas ($(echo "select count(*) from legal_pages where status <> 'retirado'" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -U tolatino -d tolatino -qAt) versiones vivas)"
# 9f · Las cadenas de la interfaz (apps/web/lib/cms-cadenas.json → cms_strings), como el despliegue del sandbox (deploy.sh, 3c-quater). Idempotente (sha256).
node "$RAIZ/scripts/cms/indexar.mjs" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt > /dev/null
echo "[base] cadenas de la interfaz indexadas ($(echo "select count(*) from cms_strings" | docker exec -i "$DB_CONT" psql -h 127.0.0.1 -U tolatino -d tolatino -qAt) cadenas)"
