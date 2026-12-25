#!/bin/bash
# E5 (BM) · Les pone su clave a los roles de la base (0390: tolatino_app, tolatino_lectura, tolatino_monitor). Los roles nacen SIN clave (nadie entra);
# la clave nace en el servidor (secreto_nace, nunca en el repo) y llega aquí por el entorno. Lo corren deploy.sh (después de migrar.sh y ANTES de cambiar
# la app: la app nueva entra con tolatino_app) y pruebas/servir/base.sh. Mismo «compose» que migrar.sh:
#   DB_APP_PASSWORD=… DB_ACCESO_LLAVE=… [DB_LECTURA_PASSWORD=…] [DB_MONITOR_PASSWORD=…] bash packages/db/roles.sh docker compose --env-file … -f …
# La clave de la app es obligatoria (sin ella la app nueva no entra: se detiene aquí, antes de cambiarla); las otras dos, si vienen. Solo hex (las recetas
# de infra/comun/lib.sh): nunca hace falta escapar nada. Va por la entrada de psql, nunca en la línea de órdenes; no se imprime. Idempotente.
set -euo pipefail
COMPOSE=("$@")
psql() { "${COMPOSE[@]}" exec -T db psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -v VERBOSITY=terse -U tolatino -d tolatino -qAt "$@"; }
hex() { [[ "$1" =~ ^[0-9a-f]{32,128}$ ]]; }
[ -n "${DB_APP_PASSWORD:-}" ] || { echo "[roles] ✗ falta DB_APP_PASSWORD (la clave del rol de la app): la app nueva no entraría; se detiene aquí" >&2; exit 1; }
hex "$DB_APP_PASSWORD" || { echo "[roles] ✗ DB_APP_PASSWORD no es hex de 32 a 128 caracteres" >&2; exit 1; }
# Seguridad · S-03 · Sin la llave que firma quién pide (o mal formada) se detiene aquí: la app nueva y la base tienen que llevar la misma.
[ -n "${DB_ACCESO_LLAVE:-}" ] || { echo "[roles] ✗ falta DB_ACCESO_LLAVE (la llave con la que la app firma quién pide): la app nueva no coincidiría con la base; se detiene aquí" >&2; exit 1; }
[[ "$DB_ACCESO_LLAVE" =~ ^[0-9a-f]{64,128}$ ]] || { echo "[roles] ✗ DB_ACCESO_LLAVE no es hex de 64 a 128 caracteres" >&2; exit 1; }
[ "$(psql -c "select count(*) from pg_roles where rolname in ('tolatino_app', 'tolatino_lectura', 'tolatino_monitor')")" = 3 ] \
  || { echo "[roles] ✗ faltan los roles (migración 0390 sin aplicar)" >&2; exit 1; }
# Seguridad · S-01 · En la misma sesión, antes de las claves: cada rol de servicio vuelve a su forma (sin superusuario, sin bypassrls, sin crear roles ni
# bases, sin replicación; como 0390) y ninguno es dueño de una tabla, vista o secuencia (a lo que es suyo, la RLS no le aplica). Si alguno lo es, se
# detiene aquí y la app nueva no arranca.
sql=$(cat <<'SQL'
alter role tolatino_app nosuperuser nobypassrls nocreaterole nocreatedb noreplication;
alter role tolatino_lectura nosuperuser nobypassrls nocreaterole nocreatedb noreplication;
alter role tolatino_monitor nosuperuser nobypassrls nocreaterole nocreatedb noreplication;
do $r$ begin
  if exists (select 1 from pg_class c join pg_roles r on r.oid = c.relowner where r.rolname in ('tolatino_app', 'tolatino_lectura', 'tolatino_monitor')) then
    raise exception 'roles: un rol de servicio es dueño de una tabla, vista o secuencia (solo lo es el dueño de la base, tolatino)';
  end if;
end $r$;
SQL
)
sql="$sql alter role tolatino_app password '$DB_APP_PASSWORD';"
for par in "tolatino_lectura:${DB_LECTURA_PASSWORD:-}" "tolatino_monitor:${DB_MONITOR_PASSWORD:-}"; do
  rol=${par%%:*} v=${par#*:}
  [ -z "$v" ] && continue
  hex "$v" || { echo "[roles] ✗ la clave de $rol no es hex de 32 a 128 caracteres" >&2; exit 1; }
  sql="$sql alter role $rol password '$v';"
done
# Seguridad · S-03 (0468) · La llave con la que la app firma quién pide (lib/acceso-db.ts): la misma DB_ACCESO_LLAVE que recibe la app, en la tabla que solo
# lee el dueño (acceso_llave). Se comprueba arriba, antes de tocar la base.
sql="$sql insert into acceso_llave (id, llave) values (1, decode('$DB_ACCESO_LLAVE', 'hex')) on conflict (id) do update set llave = excluded.llave, puesta_en = now() where acceso_llave.llave is distinct from excluded.llave;"
# Sin registro de la orden (lleva la clave), ni cuando dura ni cuando falla, ni en pg_stat_statements (lo lee tolatino_monitor con pg_monitor; si el
# módulo no está cargado, el set queda como una variable más y no falla): solo para esta sesión.
printf '\\set VERBOSITY terse\nset log_statement = none;\nset log_min_duration_statement = -1;\nset log_min_error_statement = panic;\nset pg_stat_statements.track = '"'"'none'"'"';\n%s\n' "$sql" | psql >/dev/null
echo "[roles] claves puestas (tolatino_app${DB_LECTURA_PASSWORD:+, tolatino_lectura}${DB_MONITOR_PASSWORD:+, tolatino_monitor}${DB_ACCESO_LLAVE:+, llave de quién pide})"
