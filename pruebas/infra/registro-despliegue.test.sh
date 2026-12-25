#!/bin/bash
# 24 dic · Lo que un despliegue anota en la base (infra/comun/registro.sh), contra un Postgres 16 de verdad y las tablas de la 0145 tal cual (con sus
# candados de solo inserción): un fallo que se repite cada 15 min es una fila, un incidente y un aviso; el despliegue que sale bien lo cierra.
# Necesita Postgres 16 (/usr/lib/postgresql/16/bin); corre como root. Uso: bash pruebas/infra/registro-despliegue.test.sh → «N/N casos».
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
PG=/usr/lib/postgresql/16/bin
[ -x "$PG/initdb" ] || { echo "✗ falta Postgres 16 ($PG)"; exit 1; }
T=$(mktemp -d /tmp/tl-registro.XXXX); chmod 755 "$T"; chown postgres "$T"
P=55497
trap 'su postgres -c "$PG/pg_ctl -D $T/datos -m immediate stop" >/dev/null 2>&1; rm -rf "$T"' EXIT
su postgres -c "$PG/initdb -D $T/datos -U postgres -A trust >/dev/null"
printf "port=%s\nunix_socket_directories='/tmp'\n" "$P" >> "$T/datos/postgresql.conf"
su postgres -c "$PG/pg_ctl -D $T/datos -l $T/datos.log -w start >/dev/null"
PSQL=(psql -h /tmp -p "$P" -U postgres -v ON_ERROR_STOP=1 -v VERBOSITY=terse -qAt)
{ echo 'create table users (id uuid primary key); create table schema_migrations (name text, applied_at timestamptz);'
  sed -n '/^-- ── Despliegues (solo inserción)/,/^-- ── Llaves que viven/p' packages/db/migrations/0145_despliegues.sql; } | "${PSQL[@]}" >/dev/null || { echo "✗ no se crearon las tablas de la 0145"; exit 1; }
log() { echo "$*" >> "$T/log"; }
. infra/comun/registro.sh
Q() { "${PSQL[@]}" -c "$1"; }
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; fi; }
A=aaaaaaa1111b B=bbbbbbb2222c C=ccccccc3333d OK="OK del fundador, 24 dic"
fallo() { registrar_despliegue produccion "$1" "$C" "" "" "$(date -u +%FT%TZ)" "" fallo "$2" "" "" "$OK"; abrir_incidente produccion alta "${3:-despliegue-malo}" "$1: $2" "el despliegue paró" despliegue; }
sale() { registrar_despliegue produccion "$1" "$C" "" azul "$(date -u +%FT%TZ)" "$(date -u +%FT%TZ)" ok "" "" "" "$OK"; }
filas() { Q "select count(*) from deploy_releases where result <> 'ok' and noticed_at is null"; }
abiertos() { Q "select count(*) from incident_log where ended_at is null and source = 'despliegue'"; }

echo "lo que un despliegue anota en la base:"
i1=$(fallo $A "nginx no pasa (tolatino-sitio/$A/sitio.conf)"); i2=$(fallo $A "nginx no pasa (tolatino-sitio/$A/sitio.conf)"); fallo $A "nginx no pasa (tolatino-sitio/$A/sitio.conf)" >/dev/null
ok "el mismo fallo tres veces: una fila por avisar y un incidente" "$(filas):$(abiertos)" 1:1
ok "… y cada intento devuelve la misma fila" "$i2" "$i1"
Q "update deploy_releases set noticed_at = now()"; fallo $A "nginx no pasa (tolatino-sitio/$A/sitio.conf)" >/dev/null
ok "ya avisado: el siguiente intento no avisa otra vez" "$(filas)" 0
fallo $A "las migraciones fallaron (1268)" migracion-mala >/dev/null; fallo $A "las migraciones fallaron (1268)" migracion-mala >/dev/null
ok "otra causa: su fila y su incidente, también una vez" "$(filas):$(abiertos)" 1:2
fallo $B "nginx no pasa (tolatino-sitio/$B/sitio.conf)" >/dev/null
ok "otro commit con la misma causa: su fila, y el incidente sigue siendo el mismo" "$(filas):$(abiertos)" 2:2
Q "insert into incident_log (entorno, started_at, severity, kind, seen, source) values ('produccion', now(), 'alta', 'disco-lleno', 'del monitoreo', 'monitoreo'), ('ensayo', now(), 'alta', 'despliegue-malo', 'del ensayo', 'despliegue')"
id=$(sale $B)
ok "un despliegue que sale bien cierra los suyos y dice cuál fue" "$(Q "select count(*) from incident_log where ended_at is not null and closed_by is null and done is not null and entorno = 'produccion'")" 2
ok "… sin tocar los del monitoreo ni los de otro entorno" "$(Q "select count(*) from incident_log where ended_at is null")" 2
ok "… y devuelve solo su id" "$id" "$(Q 'select max(id) from deploy_releases')"
fallo $B "nginx no pasa (tolatino-sitio/$B/sitio.conf)" >/dev/null
ok "si vuelve a fallar después de salir bien, es otra vez: fila e incidente nuevos" "$(filas):$(Q "select count(*) from incident_log where ended_at is null and entorno = 'produccion' and source = 'despliegue'")" 3:1
fallo $C "$(printf 'x%.0s' $(seq 1 700))" >/dev/null; fallo $C "$(printf 'x%.0s' $(seq 1 700))" >/dev/null
ok "un motivo larguísimo se recorta y se anota, una vez" "$(filas):$(cat "$T/log" 2>/dev/null)" "4:"
echo "$bien/$total casos"
[ "$bien" = "$total" ] && [ "$total" = 10 ]
