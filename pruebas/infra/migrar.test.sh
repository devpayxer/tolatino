#!/bin/bash
# 22 nov · Pruebas de packages/db/migrar.sh contra un Postgres 16 de verdad (guardián migrarUnaLectura). Lo que garantizaba antes, igual: el orden (el del
# glob), cada migración una sola vez con su huella, «se detiene en la primera aplicada que cambió» sin aplicar las de después, el primer error lo
# detiene todo, las semillas se vuelven a aplicar cuando cambian (también las de pruebas, como hace el CI con «sha256 = 'cambiada'»), --verificar no
# cambia nada. Y lo nuevo: sin nada nuevo son unas pocas idas y vueltas (no una por archivo), y un archivo con begin sin su commit no queda anotado.
# 26 nov · El tope de candados: una tabla ocupada falla rápido sin aplicar nada, se reintenta, y si sigue ocupada se detiene con su motivo.
# 10 dic · El índice concurrente (archivo sin transacción): válido, lo que queda a medias se quita, reintento con lock_timeout.
# Necesita Postgres 16 (/usr/lib/postgresql/16/bin); corre como root (la base la levanta el usuario postgres, en una carpeta aparte y otro puerto).
# Uso (root): bash pruebas/infra/migrar.test.sh   → «N/N casos».
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
PG=/usr/lib/postgresql/16/bin
[ -x "$PG/initdb" ] || { echo "✗ falta Postgres 16 ($PG)"; exit 1; }
T=$(mktemp -d /tmp/tl-migrar.XXXX); chmod 755 "$T"; chown postgres "$T"
P=55494
pararlo() { su postgres -c "$PG/pg_ctl -D $T/datos -m immediate stop" >/dev/null 2>&1; rm -rf "$T"; }
trap pararlo EXIT
su postgres -c "$PG/initdb -D $T/datos -U postgres -A trust >/dev/null"
printf "port=$P\nunix_socket_directories='/tmp'\n" >> "$T/datos/postgresql.conf"
su postgres -c "$PG/pg_ctl -D $T/datos -l $T/datos.log -w start >/dev/null"
psql -h /tmp -p "$P" -U postgres -qc "create role tolatino login superuser" && psql -h /tmp -p "$P" -U postgres -qc "create database tolatino owner tolatino"
# El «docker compose … exec -T db psql -h 127.0.0.1 …» de mentira: cuenta cada llamada y habla con la base de aquí.
mkdir -p "$T/db/migrations" "$T/db/seeds" "$T/semilla"
cp "$RAIZ/packages/db/migrar.sh" "$T/db/migrar.sh"
cat > "$T/compose" <<EOF
#!/bin/bash
echo x >> "$T/llamadas"
shift 3; [ "\$1" = psql ] && shift
a=(); while [ \$# -gt 0 ]; do case "\$1" in -h) a+=(-h /tmp -p $P); shift 2 ;; *) a+=("\$1"); shift ;; esac; done
exec psql "\${a[@]}"
EOF
chmod +x "$T/compose"
M() { : > "$T/llamadas"; bash "$T/db/migrar.sh" "$@" "$T/compose" > "$T/salida" 2>&1; }
Q() { psql -h /tmp -p "$P" -U tolatino -d tolatino -qAt -c "$1"; }
llamadas() { wc -l < "$T/llamadas" | tr -d ' '; }
mig() { printf 'begin;\ncreate table %s (x int);\ninsert into orden (n) values (%s);\ncommit;\n' "t$1" "'$1'" > "$T/db/migrations/$1_t.sql"; }
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; tail -3 "$T/salida" | sed 's/^/      /'; fi; }

echo "migrar.sh contra Postgres 16:"
printf 'create table orden (i serial, n text);\n' > "$T/db/migrations/0001_orden.sql"   # una de las viejas, sin begin/commit
for i in $(seq 2 40); do [ "$i" = 15 ] || mig "$(printf %04d "$i")"; done
printf 'create table if not exists conf (k text primary key, v text);\ninsert into conf values (%s, %s) on conflict (k) do update set v = excluded.v;\n' "'a'" "'1'" > "$T/db/seeds/conf.sql"
M; ok "primera pasada: aplica las 39 en orden y la semilla" "$?:$(Q 'select count(*) from schema_migrations'):$(Q "select string_agg(n, ',' order by i) from orden" | cut -c1-14):$(Q "select v from conf")" "0:39:0002,0003,0004:1"
ok "… cada una anotada con su huella" "$(Q "select sha256 from schema_migrations where name = '0007_t.sql'")" "$(sha256sum "$T/db/migrations/0007_t.sql" | cut -d' ' -f1)"
M; ok "segunda pasada: no aplica nada" "$?:$(grep -c aplicando "$T/salida")" "0:0"
ok "… en 5 idas y vueltas, no una por archivo" "$(llamadas)" 5
mig 0015; mig 0041
M; ok "una nueva en medio y otra al final: se aplican las dos, en su orden" "$?:$(Q "select string_agg(n, ',' order by i) from orden where n in ('0015', '0041')")" "0:0015,0041"
printf '\n-- editada\n' >> "$T/db/migrations/0003_t.sql"; mig 0042
M; ok "una ya aplicada que cambió: se detiene" "$?:$(grep -c 'ya estaba aplicada y su contenido cambió' "$T/salida")" "1:1"
ok "… sin aplicar las de después" "$(Q "select count(*) from schema_migrations where name = '0042_t.sql'")" 0
M --verificar; ok "--verificar lo dice y no cambia nada" "$?:$(grep -c '0003_t.sql cambió' "$T/salida"):$(grep -c '0042_t.sql no está aplicada' "$T/salida"):$(Q 'select count(*) from schema_migrations')" "1:1:1:41"
mig 0003; M; ok "restaurada: sigue con la 0042" "$?:$(Q "select count(*) from schema_migrations where name = '0042_t.sql'")" "0:1"
M --verificar; ok "--verificar con todo aplicado" "$?:$(grep -c 'verificado: 42 migraciones' "$T/salida"):$(llamadas)" "0:1:1"
printf 'begin;\ncreate table t43 (x int);\nselect 1/0;\ncommit;\n' > "$T/db/migrations/0043_t.sql"; mig 0044
M; ok "una que falla: se detiene, no queda anotada, se deshace y no siguen las de después" "$?:$(Q "select count(*) from schema_migrations where name in ('0043_t.sql', '0044_t.sql')"):$(Q "select count(*) from pg_tables where tablename in ('t43', 't44')")" "3:0:0"
printf 'begin;\ncreate table t43 (x int);\n' > "$T/db/migrations/0043_t.sql"
M; ok "begin sin su commit: no queda anotada (antes sí) y se detiene" "$?:$(grep -c 'no quedó anotada' "$T/salida"):$(Q "select count(*) from schema_migrations where name = '0043_t.sql'"):$(Q "select count(*) from pg_tables where tablename = 't43'")" "1:1:0:0"
mig 0043; M; ok "arreglada: entran la 0043 y la 0044" "$?:$(Q "select count(*) from schema_migrations where name in ('0043_t.sql', '0044_t.sql')")" "0:2"
sed -i "s/'1'/'2'/" "$T/db/seeds/conf.sql"; M; ok "una semilla que cambió se vuelve a aplicar" "$?:$(Q "select v from conf"):$(grep -c 'semilla conf.sql' "$T/salida")" "0:2:1"
M; ok "… y sin cambios no" "$?:$(grep -c 'semilla conf.sql' "$T/salida")" "0:0"
printf 'insert into conf values (%s, %s) on conflict (k) do update set v = excluded.v;\n' "'p'" "'1'" > "$T/semilla/0001_p.sql"
# Seguridad · S-04 · El candado de la semilla de pruebas: sin legal_entorno() (sin migraciones), nada; una base vacía queda marcada de pruebas.
SEMILLA_DIR="$T/semilla" M --semilla-pruebas; ok "candado: sin legal_entorno() la semilla de pruebas no corre" "$?:$(Q "select count(*) from schema_seeds where name like 'pruebas/%'")" "1:0"
Q "create table platform_config (key text primary key, value jsonb not null, note text, updated_at timestamptz not null default now(), updated_by text)" >/dev/null
Q "create function legal_entorno() returns text language sql stable as \$\$ select coalesce((select value #>> '{}' from platform_config where key = 'entorno'), 'produccion') \$\$" >/dev/null   # como 0135
printf 'insert into platform_config (key, value) values (%s, %s) on conflict (key) do update set value = excluded.value;\n' "'entorno'" "'\"pruebas\"'" > "$T/semilla/0000_m.sql"   # como infra/pruebas/semilla/0000_entorno.sql
SEMILLA_DIR="$T/semilla" M --semilla-pruebas; ok "semilla de pruebas: se aplica con su nombre pruebas/…" "$?:$(Q "select count(*) from schema_seeds where name = 'pruebas/0001_p.sql'")" "0:1"
SEMILLA_DIR="$T/semilla" M --semilla-pruebas; ok "… sin cambios, no se vuelve a aplicar (3 idas y vueltas)" "$?:$(grep -c 'semilla de pruebas pruebas/' "$T/salida"):$(llamadas)" "0:0:3"
Q "update schema_seeds set sha256 = 'cambiada' where name like 'pruebas/%'" >/dev/null
SEMILLA_DIR="$T/semilla" M --semilla-pruebas; ok "… con la huella cambiada (lo que hace el CI) se vuelve a aplicar" "$?:$(grep -c 'semilla de pruebas pruebas/0001_p.sql' "$T/salida")" "0:1"
ok "candado: la base vacía pasó y su primera semilla la marcó de pruebas" "$(Q "select value #>> '{}' from platform_config where key = 'entorno'")" "pruebas"
sem() { Q "update schema_seeds set sha256 = 'cambiada' where name like 'pruebas/%'" >/dev/null; SEMILLA_DIR="$T/semilla" M --semilla-pruebas; echo "$?:$(grep -c 'semilla de pruebas pruebas/' "$T/salida")"; }
Q "update platform_config set value = '\"produccion\"' where key = 'entorno'" >/dev/null
ok "candado: una base que dice otro entorno no recibe la semilla de pruebas" "$(sem)" "1:0"
Q "delete from platform_config where key = 'entorno'" >/dev/null
ok "candado: sin la marca y con semilla de pruebas ya aplicada, tampoco" "$(sem)" "1:0"
Q "delete from schema_seeds where name like 'pruebas/%'; create table users (id int, phone text, email text); insert into users values (1, '+15555550100', null)" >/dev/null
ok "candado: sin la marca y con una persona, tampoco" "$(sem)" "1:0"
Q "update users set phone = null" >/dev/null
ok "candado: las cuentas sin teléfono ni correo (las de las migraciones) no cuentan: pasa y su primera semilla la marca" "$(sem):$(Q "select value #>> '{}' from platform_config where key = 'entorno'")" "0:2:pruebas"
# 26 nov · El tope de candados (guardián migracionConTope): una migración que choca con la app falla en segundos SIN aplicar nada y se reintenta; si
# la tabla sigue ocupada, se detiene y lo dice (y deja su motivo en MIGRAR_MOTIVO); un statement_timeout no se reintenta.
echo "una tabla ocupada por la app (lock_timeout):"
mig 0045; M; ok "la tabla de la prueba existe" "$?:$(Q "select count(*) from pg_tables where tablename = 't0045'")" "0:1"
printf "begin;\nset local lock_timeout = '300ms';\nset local statement_timeout = '30s';\nalter table t0045 add column y int;\ninsert into orden (n) values ('0046');\ncommit;\n" > "$T/db/migrations/0046_t.sql"; mig 0047
ocupar() { # ocupar SEGUNDOS: otra sesión toma t0045 (como la app con una escritura larga) y la suelta a los SEGUNDOS
  psql -h /tmp -p "$P" -U tolatino -d tolatino -qc "begin; lock table t0045 in access exclusive mode; select pg_sleep($1); commit;" >/dev/null 2>&1 &
  OCUPA=$!
  for _ in $(seq 1 100); do [ "$(Q "select count(*) from pg_locks l join pg_class c on c.oid = l.relation where c.relname = 't0045' and l.mode = 'AccessExclusiveLock' and l.granted")" = 1 ] && return 0; sleep 0.1; done
  echo "  (no se pudo tomar t0045)"; return 1
}
soltar() { Q "select count(pg_terminate_backend(pid)) from pg_stat_activity where query like '%lock table t0045%' and pid <> pg_backend_pid()" >/dev/null; wait "$OCUPA" 2>/dev/null; true; }
ocupar 30; t0=$SECONDS; MIGRAR_INTENTOS=2 MIGRAR_PAUSA=1 MIGRAR_MOTIVO="$T/motivo" M; r=$?; dur=$((SECONDS - t0)); soltar
ok "sigue ocupada (30 s): falla en segundos (no espera a la app), 2 intentos, y lo dice" "$r:$([ "$dur" -lt 10 ] && echo rapido || echo "${dur} s"):$(grep -c 'intento 2 de 2 en 1 s' "$T/salida"):$(grep -c 'siguió ocupada por la app en 2 intentos (lock_timeout); no se aplicó nada' "$T/salida")" "3:rapido:1:1"
ok "… sin aplicar nada (ni la columna ni su renglón), sin anotarla y sin seguir con la de después" \
  "$(Q "select count(*) from information_schema.columns where table_name = 't0045' and column_name = 'y'"):$(Q "select count(*) from orden where n = '0046'"):$(Q "select count(*) from schema_migrations where name in ('0046_t.sql', '0047_t.sql')")" "0:0:0"
ok "… y deja su motivo para el registro del despliegue" "$(grep -c '^0046_t.sql: .*lock_timeout' "$T/motivo")" 1
ocupar 1.5; MIGRAR_INTENTOS=3 MIGRAR_PAUSA=2 M; r=$?; soltar
ok "ocupada un momento: el reintento entra (y la de después también)" "$r:$(grep -c 'intento 2 de 3 en 2 s' "$T/salida"):$(Q "select count(*) from schema_migrations where name in ('0046_t.sql', '0047_t.sql')"):$(Q "select count(*) from orden where n = '0046'")" "0:1:2:1"
printf "begin;\nset local lock_timeout = '1s';\nset local statement_timeout = '200ms';\nselect pg_sleep(1);\ncommit;\n" > "$T/db/migrations/0048_t.sql"
MIGRAR_INTENTOS=3 MIGRAR_PAUSA=1 M; ok "pasa su statement_timeout: falla, lo dice y NO se reintenta" "$?:$(grep -c 'pasó su statement_timeout' "$T/salida"):$(grep -c 'intento 2' "$T/salida"):$(Q "select count(*) from schema_migrations where name = '0048_t.sql'")" "3:1:0:0"
# 10 dic (E7) · El índice concurrente (archivo «sin transacción»): se construye fuera de la transacción y sin frenar escrituras; lo que queda a medias
# (un unique con repetidos, un intento cortado por lock_timeout) se quita y no queda anotado; la vuelta siguiente lo rehace; al final, válido.
echo "un índice concurrente (archivo sin transacción):"
mig 0048
conc() { printf -- "-- migrar: sin transaccion, indice concurrente\n-- prueba\nset lock_timeout = '300ms';\nset statement_timeout = '30s';\n%s\n" "$2" > "$T/db/migrations/$1_c.sql"; }
ix() { Q "select coalesce(string_agg(case when x.indisvalid then 'valido' else 'a medias' end, ','), 'no') from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = '$1'"; }
anotada() { Q "select count(*) from schema_migrations where name = '$1'"; }
Q "create table tc (x int)" >/dev/null; Q "insert into tc select g from generate_series(1, 1000) g" >/dev/null
conc 0049 "create index concurrently if not exists tc_x on tc (x);"
M; ok "se construye (concurrently no puede ir en una transacción), válido y anotado" "$?:$(ix tc_x):$(anotada 0049_c.sql)" "0:valido:1"
M; ok "… y no se vuelve a aplicar" "$?:$(grep -c 0049 "$T/salida")" "0:0"
Q "insert into tc values (1)" >/dev/null
conc 0050 "create unique index concurrently if not exists tc_u on tc (x);"; mig 0051
M; ok "falla (un unique con repetidos): no deja el índice a medias, no queda anotada y no siguen las de después" "$?:$(ix tc_u):$(anotada 0050_c.sql):$(anotada 0051_t.sql):$(grep -c 'se quitó el índice tc_u que quedó a medias' "$T/salida")" "3:no:0:0:1"
Q "create unique index concurrently tc_u on tc (x)" >/dev/null 2>&1
ok "(un intento cortado a mano deja tc_u a medias)" "$(ix tc_u)" "a medias"
Q "delete from tc where ctid = (select max(ctid) from tc where x = 1)" >/dev/null
M; ok "arreglados los datos: el que quedó a medias se quita, se reconstruye válido y siguen las de después" "$?:$(grep -c 'había quedado a medias' "$T/salida"):$(ix tc_u):$(anotada 0050_c.sql):$(anotada 0051_t.sql)" "0:1:valido:1:1"
ocupar_tc() { # ocupar_tc SEGUNDOS: la app con una escritura larga en tc (row exclusive, como un insert en una transacción abierta)
  psql -h /tmp -p "$P" -U tolatino -d tolatino -qc "begin; insert into tc values (5000); select pg_sleep($1); commit;" >/dev/null 2>&1 &
  OCUPA=$!
  for _ in $(seq 1 100); do [ "$(Q "select count(*) from pg_locks l join pg_class c on c.oid = l.relation where c.relname = 'tc' and l.mode = 'RowExclusiveLock' and l.granted")" -ge 1 ] && return 0; sleep 0.1; done
  echo "  (no se pudo ocupar tc)"; return 1
}
soltar_tc() { Q "select count(pg_terminate_backend(pid)) from pg_stat_activity where query like '%insert into tc values (5000)%' and pid <> pg_backend_pid()" >/dev/null; wait "$OCUPA" 2>/dev/null; true; }
conc 0052 "create index concurrently if not exists tc_y on tc ((x + 1));"; mig 0053
ocupar_tc 30; t0=$SECONDS; MIGRAR_INTENTOS=2 MIGRAR_PAUSA=1 MIGRAR_QUITAR_TOPE=300ms MIGRAR_MOTIVO="$T/motivo" M; r=$?; dur=$((SECONDS - t0)); soltar_tc
ok "la app escribe en la tabla (30 s): falla en segundos, 2 intentos, y lo dice" "$r:$([ "$dur" -lt 10 ] && echo rapido || echo "${dur} s"):$(grep -c 'intento 2 de 2 en 1 s' "$T/salida"):$(grep -c '^0052_c.sql: .*lock_timeout.*no se aplicó nada' "$T/motivo")" "3:rapido:1:1"
ok "… sin anotarla ni seguir con la de después; el índice a medias (no se usa) se queda y lo dice" "$(anotada 0052_c.sql):$(anotada 0053_t.sql):$(ix tc_y):$(grep -c 'queda el índice tc_y a medias' "$T/motivo")" "0:0:a medias:1"
ocupar_tc 1.5; MIGRAR_INTENTOS=3 MIGRAR_PAUSA=2 M; r=$?; soltar_tc
ok "la app escribe un momento: la vuelta siguiente quita el de a medias, el reintento entra, válido, y sigue la de después" "$r:$(grep -c 'había quedado a medias' "$T/salida"):$(ix tc_y):$(anotada 0052_c.sql):$(anotada 0053_t.sql)" "0:1:valido:1:1"
conc 0054 "drop index concurrently if exists tc_x;"
M; ok "quitar un índice también va concurrente: ya no está y queda anotada" "$?:$(ix tc_x):$(anotada 0054_c.sql)" "0:no:1"
# Revisión de E7: el índice y si se crea o se quita salen del SQL normalizado (sin comentarios, espacios colapsados, minúsculas).
conc 0055 "$(printf -- "-- create unique index concurrently if not exists otro_ix on tc (x);\nCREATE INDEX CONCURRENTLY\n\tIF NOT EXISTS tc_n\n  ON tc (x);")"
M; ok "con salto de línea, tabulación, mayúsculas y un comentario con la frase: crea tc_n (no el del comentario), válido y anotado" "$?:$(ix tc_n):$(ix otro_ix):$(anotada 0055_c.sql)" "0:valido:no:1"
conc 0056 "$(printf -- "/* create index concurrently if not exists tc_n on tc (x); */\ndrop index concurrently\n  if exists tc_n;")"
M; ok "un drop con un comentario que dice create: lo quita (no espera que quede creado) y queda anotada" "$?:$(ix tc_n):$(anotada 0056_c.sql)" "0:no:1"
# 24 dic · Seguridad · S-75 · Una migración que falla dice el código, la restricción, su archivo y la línea, sin la fila (ni lo que sale ni el motivo).
echo "lo que deja escrito una migración que falla:"
MARCA=zzmarca75
Q "create table vecinos (tel text constraint vecinos_tel_uno unique, nota text constraint vecinos_nota_corta check (length(nota) < 12)); insert into vecinos values ('$MARCA', 'x')" >/dev/null
falla_sql() { printf 'begin;\n%s\ncommit;\n' "$1" > "$T/db/migrations/0057_t.sql"; rm -f "$T/motivo"; MIGRAR_MOTIVO="$T/motivo" M; r=$?; }
sin() { echo "$r:$(cat "$T/salida" "$T/motivo" | grep -c "$MARCA"):$(grep -cE 'DETAIL|CONTEXT|QUERY|LOCATION' "$T/salida")"; }
falla_sql "insert into vecinos select tel, 'x' from vecinos;"
ok "clave repetida: sin la fila" "$(sin)" "3:0:0"
ok "… con su código, su restricción, su archivo y su línea, en la salida y en el motivo" "$(grep -cE '^psql:<stdin>:2: ERROR:  23505: .*"vecinos_tel_uno"$' "$T/salida"):$(grep -c '^CONSTRAINT NAME:  vecinos_tel_uno$' "$T/salida"):$(grep -cE '^0057_t.sql: falló \(.*<stdin>:2: ERROR:  23505: .*vecinos_tel_uno' "$T/motivo")" "1:1:1"
falla_sql "update vecinos set nota = tel || chr(10) || 'larga de $MARCA';"
ok "una restricción, con un salto de línea en la fila" "$(sin):$(grep -cE 'ERROR:  23514: .*"vecinos_nota_corta"$' "$T/salida")" "3:0:0:1"
falla_sql "do \$\$ begin execute format('insert into vecinos values (%L)', (select tel from vecinos)); end \$\$;"
ok "una consulta armada dentro de un do" "$(sin):$(grep -cE '^psql:<stdin>:[0-9]+: ERROR:  23505: ' "$T/salida")" "3:0:0:1"
rm -f "$T/db/migrations/0057_t.sql"
printf 'insert into vecinos select tel from vecinos;\n' > "$T/db/seeds/vec.sql"; r=0; M || r=$?; : > "$T/motivo"
ok "una semilla que falla, igual" "$(sin):$(grep -cE '^psql:<stdin>:[0-9]+: ERROR:  23505: ' "$T/salida")" "3:0:0:1"
rm -f "$T/db/seeds/vec.sql"
Q "create function refrescar_busqueda() returns void language plpgsql as \$\$ begin insert into vecinos select tel from vecinos; end \$\$" >/dev/null
r=0; M || r=$?; ok "y el refresco del final" "$([ "$r" != 0 ] && echo falla):$(grep -c "$MARCA" "$T/salida"):$(grep -c 'vecinos_tel_uno' "$T/salida")" "falla:0:1"
Q "drop function refrescar_busqueda()" >/dev/null
M --verificar; ok "--verificar con los concurrentes" "$?:$(grep -c 'verificado: 56 migraciones' "$T/salida")" "0:1"
echo "$bien/$total casos"
[ "$bien" = "$total" ]
