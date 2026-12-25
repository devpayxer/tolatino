#!/bin/bash
# 24 dic · Seguridad · S-75 · Lo que Postgres deja escrito, con un Postgres de verdad y los parámetros REALES de cada sitio donde arranca la base (sandbox,
# producción, réplica, restauración de prueba, pruebas/servir y la carga del CI): errores con una marca en la fila, en la consulta y en sus parámetros. La marca no está en el
# registro; el error sí, con su código y su causa; y quien se conecta (la app) sigue recibiendo el detalle, la pista y el nombre de la restricción, porque
# eso va por el protocolo. Con un control (los valores de fábrica), para saber que la prueba mira donde es.
# Postgres: la imagen postgis/postgis:16-3.5 si está bajada (se lee «docker logs») o el 16 del sistema (el CI lo trae). En el CI tiene que correr.
# Uso: bash pruebas/infra/registro-postgres.test.sh   → «N/N casos».
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ" || exit 1
IMG=postgis/postgis:16-3.5; PG=/usr/lib/postgresql/16/bin; C="tlinfra-pg-$$"
if docker image inspect "$IMG" >/dev/null 2>&1; then MODO=imagen
elif [ -x "$PG/initdb" ] && [ "$(id -u)" = 0 ]; then MODO=sistema
elif [ "${CI:-}" = true ]; then echo "✗ registro de Postgres: en el CI tiene que correr y falta Postgres 16"; exit 1
else echo "· registro de Postgres: falta Postgres 16 (no corrió)"; exit 0; fi
T=$(mktemp -d) && [ -d "$T" ] || exit 1
chmod 777 "$T"; cd "$T" || exit 1
parar() { if [ "$MODO" = imagen ]; then docker rm -fv "$C" >/dev/null 2>&1; elif [ -d "$T/datos" ]; then su postgres -c "$PG/pg_ctl -D $T/datos -m immediate stop" >/dev/null 2>&1; rm -rf "$T/datos" "$T/pg.log"; fi; }
trap 'parar; rm -rf "$T"' EXIT
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; fi; }
# parametros ARCHIVO: los «log_…=…» con los que ese archivo arranca Postgres, uno por línea.
parametros() { grep -vE '^\s*#' "$RAIZ/$1" | grep -oE "log_[a-z_]+=('[^']*'|[^\"',)]*%e |[a-z0-9-]+)" | tr -d "'"; }
arrancar() { # arrancar PARAM…
  local a=() p; for p in "$@"; do a+=(-c "$p"); done
  parar
  if [ "$MODO" = imagen ]; then
    docker run -d --pull never --name "$C" -e POSTGRES_USER=tolatino -e POSTGRES_DB=tolatino -e POSTGRES_PASSWORD=x "$IMG" postgres "${a[@]}" >/dev/null || return 1
    # Por TCP: durante la preparación la imagen solo escucha en su socket.
    for _ in $(seq 1 90); do docker exec "$C" pg_isready -q -h 127.0.0.1 -U tolatino -d tolatino && return 0; sleep 1; done; return 1
  fi
  su postgres -c "$PG/initdb -D $T/datos -U tolatino -A trust" >/dev/null 2>&1 || return 1
  printf "listen_addresses = ''\nunix_socket_directories = '%s'\n" "$T" >> "$T/datos/postgresql.conf"
  for p in "$@"; do printf "%s = '%s'\n" "${p%%=*}" "${p#*=}" >> "$T/datos/postgresql.conf"; done
  su postgres -c "$PG/pg_ctl -D $T/datos -l $T/pg.log -w start" >/dev/null && "$PG/createdb" -h "$T" -U tolatino tolatino
}
sql() { if [ "$MODO" = imagen ]; then docker exec -i "$C" psql -h 127.0.0.1 -U tolatino -d tolatino "$@" 2>&1; else "$PG/psql" -h "$T" -U tolatino -d tolatino "$@" 2>&1; fi; }
registro() { if [ "$MODO" = imagen ]; then docker logs "$C" 2>&1; else cat "$T/pg.log"; fi; }
M=zzmarca75
errores() {
  sql -v VERBOSITY=verbose <<SQL > "$T/cliente"
create table vecinos (tel text constraint vecinos_tel_uno unique, nota text constraint vecinos_nota_corta check (length(nota) < 12), ciudad text not null);
insert into vecinos values ('$M', 'x', 'c');
insert into vecinos values ('$M', 'x', 'c');
insert into vecinos values ('1', '$M-larga', 'c');
insert into vecinos values ('$M-2', 'x', null);
prepare poner(text, text) as insert into vecinos values (\$1, \$2, 'c');
execute poner('$M', 'x');
insert into vecinos values (\$1, 'x', 'c') \bind '$M' \g
do \$\$ begin raise exception 'no se puede' using hint = 'pista_app', detail = '$M'; end \$\$;
select pg_sleep(0.3), '$M';
SQL
  sleep 0.5
}
for f in infra/pruebas/docker-compose.yml infra/produccion/compose-base.yml infra/produccion/compose-replica.yml infra/comun/respaldos/restaurar-prueba.sh pruebas/servir/base.sh .github/workflows/carga.yml; do parametros "$f" > "$T/p.$(basename "$f")"; done
echo "el registro de Postgres ($MODO):"
ok "los seis sitios arrancan con los mismos parámetros" "$(sha256sum "$T"/p.* | cut -d' ' -f1 | sort -u | wc -l):$(wc -l < "$T/p.docker-compose.yml")" 1:9
mapfile -t P < "$T/p.docker-compose.yml"
arrancar "${P[@]}" && r=si || r=no
ok "arranca con ellos" "$r" si
errores; registro > "$T/registro"
ok "la marca no está en el registro" "$(grep -c "$M" "$T/registro")" 0
ok "… ni la consulta, ni el detalle, ni los parámetros" "$(grep -cE 'STATEMENT:|DETAIL:|CONTEXT:|parameters:|duration:|insert into' "$T/registro")" 0
ok "la clave repetida queda con su código y su causa (también preparada y con parámetros)" "$(grep -cE ' 23505 ERROR:  duplicate key value violates unique constraint "vecinos_tel_uno"$' "$T/registro")" 3
ok "la restricción y el vacío, igual" "$(grep -cE ' 23514 ERROR:  new row for relation "vecinos" violates check constraint "vecinos_nota_corta"$' "$T/registro"):$(grep -cE ' 23502 ERROR:  null value in column "ciudad"' "$T/registro")" 1:1
ok "… con quién y en qué base" "$(grep -c 'tolatino@tolatino 23505 ERROR' "$T/registro")" 3
ok "quien se conecta recibe lo de siempre: código, detalle, restricción y pista" \
  "$(grep -c 'ERROR:  23505: ' "$T/cliente"):$(grep -c "DETAIL:  Key (tel)=($M) already exists" "$T/cliente"):$(grep -c 'CONSTRAINT NAME:  vecinos_tel_uno' "$T/cliente"):$(grep -c 'HINT:  pista_app' "$T/cliente")" 3:3:3:1
arrancar log_min_duration_statement=100 && errores; registro > "$T/registro"
ok "control: con los valores de fábrica la marca sí sale, en el detalle, la consulta y la lenta" "$(for x in DETAIL STATEMENT duration; do grep -qE "$x.*$M" "$T/registro" && printf si; done)" sisisi
echo "$bien/$total casos"
[ "$bien" = "$total" ] && [ "$total" = 9 ]
