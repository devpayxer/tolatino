#!/bin/bash
# E5 (BM) · Les pone su clave a los roles de la base (0390: tolatino_app, tolatino_lectura, tolatino_monitor). Los roles nacen SIN clave (nadie entra);
# la clave nace en el servidor (secreto_nace, nunca en el repo) y llega aquí por el entorno. Lo corren deploy.sh (después de migrar.sh y ANTES de cambiar
# la app: la app nueva entra con tolatino_app) y pruebas/servir/base.sh. Mismo «compose» que migrar.sh:
#   DB_APP_PASSWORD=… [DB_LECTURA_PASSWORD=…] [DB_MONITOR_PASSWORD=…] bash packages/db/roles.sh docker compose --env-file … -f …
# La clave de la app es obligatoria (sin ella la app nueva no entra: se detiene aquí, antes de cambiarla); las otras dos, si vienen. Solo hex (las recetas
# de infra/comun/lib.sh): nunca hace falta escapar nada. Va por la entrada de psql, nunca en la línea de órdenes; no se imprime. Idempotente.
set -euo pipefail
COMPOSE=("$@")
psql() { "${COMPOSE[@]}" exec -T db psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -U tolatino -d tolatino -qAt "$@"; }
hex() { [[ "$1" =~ ^[0-9a-f]{32,128}$ ]]; }
[ -n "${DB_APP_PASSWORD:-}" ] || { echo "[roles] ✗ falta DB_APP_PASSWORD (la clave del rol de la app): la app nueva no entraría; se detiene aquí" >&2; exit 1; }
hex "$DB_APP_PASSWORD" || { echo "[roles] ✗ DB_APP_PASSWORD no es hex de 32 a 128 caracteres" >&2; exit 1; }
[ "$(psql -c "select count(*) from pg_roles where rolname in ('tolatino_app', 'tolatino_lectura', 'tolatino_monitor')")" = 3 ] \
  || { echo "[roles] ✗ faltan los roles (migración 0390 sin aplicar)" >&2; exit 1; }
sql="alter role tolatino_app password '$DB_APP_PASSWORD';"
for par in "tolatino_lectura:${DB_LECTURA_PASSWORD:-}" "tolatino_monitor:${DB_MONITOR_PASSWORD:-}"; do
  rol=${par%%:*} v=${par#*:}
  [ -z "$v" ] && continue
  hex "$v" || { echo "[roles] ✗ la clave de $rol no es hex de 32 a 128 caracteres" >&2; exit 1; }
  sql="$sql alter role $rol password '$v';"
done
# Sin registro de la orden (lleva la clave), ni cuando dura ni cuando falla, ni en pg_stat_statements (lo lee tolatino_monitor con pg_monitor; si el
# módulo no está cargado, el set queda como una variable más y no falla): solo para esta sesión.
printf 'set log_statement = none;\nset log_min_duration_statement = -1;\nset log_min_error_statement = panic;\nset pg_stat_statements.track = '"'"'none'"'"';\n%s\n' "$sql" | psql >/dev/null
echo "[roles] claves puestas (tolatino_app${DB_LECTURA_PASSWORD:+, tolatino_lectura}${DB_MONITOR_PASSWORD:+, tolatino_monitor})"
