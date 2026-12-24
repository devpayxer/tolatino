#!/bin/bash
# Aplica las migraciones de packages/db/migrations en orden, una sola vez cada una, dentro del contenedor `db`.
# Lo corre deploy.sh en cada despliegue (regla U: nadie pega SQL a mano). Cada archivo se registra con su huella (sha256); si un archivo ya aplicado
# cambia, se avisa y se detiene: las migraciones ya aplicadas no se editan, se agrega una nueva.
# Transacciones: cada migración trae su begin/commit (guardián migracionConTransaccion), SALVO 16 viejas que no lo traen y no se editan (la lista está
# en el guardián): si una de esas fallara a mitad, quedaría medio aplicada y sin anotar. Aplicar y anotar van en la MISMA sesión de psql (el archivo y,
# detrás, su insert en schema_migrations): un corte entre los dos ya no deja una migración aplicada sin anotar, y un archivo con begin sin commit no
# queda anotado (el insert se deshace con él; se comprueba y se detiene).
# 22 nov · Lo aplicado se lee UNA vez (nombre y huella de schema_migrations y de schema_seeds) y se compara aquí: antes era un psql por archivo
# (≈ 280 idas y vueltas, ~58 s por despliegue aunque no hubiera nada nuevo). Mismo orden (el del glob), mismo «se detiene en el primero que cambió».
# Prueba: pruebas/infra/migrar.test.sh (guardián migrarUnaLectura).
# 26 nov · Las reglas de toda migración nueva (fase9-apertura.md §3.5 «Migraciones que permiten volver»): (1) compatible con la versión ANTERIOR de la
# app, que sigue sirviendo mientras se migra y vuelve a servir en una vuelta atrás: expandir antes, contraer después (guardián migracionReversible; un
# drop / rename / cambio de tipo lleva «-- contraer: <por qué la app anterior ya no lo usa>», guardián migracionContraeConMotivo); (2) si toca una tabla
# grande, «set local lock_timeout» y «set local statement_timeout» al empezar (guardián migracionConTope). Un choque con las escrituras de la app hace
# fallar la migración en segundos SIN aplicar nada (es una transacción) en vez de dejar la app esperando detrás: aquí se reintenta (MIGRAR_INTENTOS
# veces, 3; cada MIGRAR_PAUSA s, 20), solo ese error y solo un archivo que empieza con «begin;». Si sigue ocupada, o pasa su statement_timeout, se
# detiene y lo dice con su motivo (también en el archivo MIGRAR_MOTIVO, si se da: el azul/verde lo anota en el despliegue); la app vieja sigue.
# 10 dic (E7) · Un índice sobre una tabla grande no se construye dentro de la transacción (deja las escrituras esperando lo que tarde): va en su PROPIO
# archivo «sin transacción», que empieza con la marca «-- migrar: sin transaccion, indice concurrente», pone «set lock_timeout» y «set statement_timeout»
# y trae UNA sola orden: «create [unique] index concurrently if not exists <nombre> on …» o «drop index concurrently if exists <nombre>» (la forma la
# exige el guardián migracionConTransaccion; la clase, migracionGrandeSinBloqueo). Aquí: antes de aplicarlo, un índice con ese nombre que quedó a
# medias (no válido, de un intento cortado) se quita con «drop index concurrently» (si no, «if not exists» lo daría por hecho); si la orden falla, se
# quita igual lo que dejó a medias; con lock_timeout se reintenta como las demás; y al terminar se comprueba que el índice existe y es válido (o que
# ya no está, si era un drop). Es idempotente: un corte entre la orden y su anotación se arregla solo en la vuelta siguiente.
set -euo pipefail
SOLO_SEMILLA=0; VERIFICAR=0
if [ "${1:-}" = "--semilla-pruebas" ]; then SOLO_SEMILLA=1; shift; fi
if [ "${1:-}" = "--verificar" ]; then VERIFICAR=1; shift; fi
COMPOSE=("$@")  # p. ej.: docker compose --env-file … -f …
DIR="$(cd "$(dirname "$0")" && pwd)/migrations"
psql() { "${COMPOSE[@]}" exec -T db psql -h 127.0.0.1 -v ON_ERROR_STOP=1 -v VERBOSITY=terse -U tolatino -d tolatino -qAt "$@"; }
# 24 dic · Seguridad · S-75 · Lo que sale de aquí va al registro del despliegue y a /estado/: el error con su código, su restricción, su archivo y su
# línea, sin el detalle de la fila ni la consulta. aplicar() pide el error completo (es el único modo de psql que dice el código) y sin_detalle deja
# solo eso; lo demás va en «terse». Prueba: pruebas/infra/migrar.test.sh; guardián registroSinDatos.
sin_detalle() {
  awk '/^psql:<stdin>:[0-9]+: / || /^(SCHEMA|TABLE|COLUMN|DATATYPE|CONSTRAINT) NAME:  / { fuera = 0 }
       /^(DETAIL|HINT|QUERY|CONTEXT|LOCATION):  / || /^LINE [0-9]+: / { fuera = 1 }
       !fuera'
}
# Derivados de búsqueda (vocabulario de «¿Quisiste decir…?»): se refrescan después de cualquier semilla.
# E5 (BM, 0390) · En la MISMA ida y vuelta, los permisos del rol de la app: tolatino_privilegios() le quita el delete en las tablas de solo inserción
# (lo deriva de sus disparadores) y truncate/references/trigger en todas, también en las que acaba de crear una migración (guardián rolesMinimoPrivilegio).
refrescar() { psql -c "do \$\$ begin if exists (select 1 from pg_proc where proname = 'refrescar_busqueda') then perform refrescar_busqueda(); end if; if exists (select 1 from pg_proc where proname = 'tolatino_privilegios') then perform tolatino_privilegios(); end if; end \$\$;"; }
INICIO=$SECONDS
# leer TABLA [PREFIJO]: nombre → huella de lo ya aplicado, en HECHAS (una sola consulta). Los nombres son de archivos (sin espacios).
declare -A HECHAS=()
leer() {
  local filas n h
  HECHAS=()
  filas=$(psql -c "select name || ' ' || sha256 from $1${2:+ where name like '$2%'}")
  while read -r n h; do [ -n "$n" ] && HECHAS["$n"]="$h"; done <<< "$filas"
  return 0
}
# aplicar ARCHIVO TABLA NOMBRE HUELLA MODO: el archivo y su anotación en la misma sesión de psql. MODO «nueva» (insert: una migración se anota una sola
# vez; si otro la anotó antes, la llave primaria lo detiene) o «repetible» (las semillas: insert o update). Después se comprueba que quedó anotada.
INTENTOS=${MIGRAR_INTENTOS:-3}; PAUSA=${MIGRAR_PAUSA:-20}
# en_transaccion ARCHIVO: 0 si su primera línea con algo (sin comentarios) es «begin;»: lo que falló se deshizo entero y se puede reintentar.
en_transaccion() { [ "$(sed -e 's/--.*$//' "$1" | tr -d ' \t\r' | grep -m1 -v '^$' | tr '[:upper:]' '[:lower:]')" = "begin;" ]; }
# sin_transaccion ARCHIVO: 0 si su primera línea con algo es la marca de un índice concurrente.
# normalizado ARCHIVO: el SQL en UNA línea, sin comentarios (-- y /* */), con los espacios, tabulaciones y saltos colapsados y en minúsculas. De ahí, y
# solo de ahí, salen el índice (ix) y si lo crea o lo quita (crea): un salto de línea, una tabulación o un comentario con la frase no los confunden.
MARCA_CONCURRENTE='-- migrar: sin transaccion, indice concurrente'
sin_transaccion() { [ "$(grep -m1 -v '^[[:space:]]*$' "$1" | tr -d '\r')" = "$MARCA_CONCURRENTE" ]; }
normalizado() { sed -e 's/--.*$//' "$1" | tr '\n\t\r' '   ' | sed -e 's|/\*[^*]*\*\+\([^/*][^*]*\*\+\)*/| |g' | tr -s ' ' | tr '[:upper:]' '[:lower:]'; }
# quitar_a_medias INDICE: si quedó un índice con ese nombre sin terminar (no válido), se quita sin frenar a nadie. Devuelve 0 si quitó uno.
a_medias() { [ "$(psql -v tl_i="$1" <<< "select count(*) from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = :'tl_i' and not x.indisvalid;")" != 0 ]; }
quitar_a_medias() {
  a_medias "$1" || return 1
  psql -c "set lock_timeout = '${MIGRAR_QUITAR_TOPE:-10s}'" -c "drop index concurrently if exists \"$1\"" >&2 || true   # dos -c: en uno solo irían en una transacción
  return 0
}
aplicar() {
  local f="$1" tabla="$2" n="$3" h="$4" modo="$5" sql intento=1 rc motivo err todo ix="" crea=0
  if [ "$modo" = nueva ]; then sql="insert into $tabla (name, sha256) values (:'tl_m_nombre', :'tl_m_huella');"
  else sql="insert into $tabla (name, sha256) values (:'tl_m_nombre', :'tl_m_huella') on conflict (name) do update set sha256 = excluded.sha256, applied_at = now();"; fi
  if sin_transaccion "$f"; then
    local norm orden; norm=$(normalizado "$f")
    orden=$(grep -oE '(create (unique )?index concurrently if not exists|drop index concurrently if exists) [a-z_][a-z0-9_]*' <<< "$norm" | head -1 || true)
    ix=${orden##* }
    if ! [[ "$ix" =~ ^[a-z_][a-z0-9_]{0,62}$ ]]; then echo "[migrar] ✗ $n: sin transacción pero sin un índice reconocible (una sola orden create/drop index concurrently): se detiene aquí" >&2; exit 1; fi
    case "$orden" in create\ *) crea=1 ;; esac
    if quitar_a_medias "$ix"; then echo "[migrar] $n: el índice $ix había quedado a medias (no válido) de un intento anterior: se quitó y se vuelve a construir" >&2; fi
  fi
  err=$(mktemp); todo=$(mktemp)
  while :; do
    rc=0
    # Si el índice a medias de un intento anterior no se pudo quitar (la app tiene la tabla), «if not exists» lo daría por hecho: cuenta como ocupada.
    if [ -n "$ix" ] && a_medias "$ix"; then
      echo "ERROR:  canceling statement due to lock timeout (el índice $ix a medias no se pudo quitar todavía)" > "$err"; rc=3
    else
      { cat "$f"; printf '\n;\n%s\n' "$sql"; } | psql -v tl_m_nombre="$n" -v tl_m_huella="$h" -v VERBOSITY=verbose -f - 2>"$todo" || rc=$?
      sin_detalle < "$todo" > "$err" || true; : > "$todo"
    fi
    cat "$err" >&2
    [ "$rc" = 0 ] && break
    # Un índice concurrente que falló deja su índice a medias (no válido): se quita antes de reintentar o de detenerse.
    if [ -n "$ix" ] && quitar_a_medias "$ix"; then echo "[migrar] $n: se quitó el índice $ix que quedó a medias" >&2; fi
    # 26 nov · Una tabla ocupada por la app (lock_timeout): la transacción se deshizo entera; se espera y se reintenta.
    if grep -q 'canceling statement due to lock timeout' "$err" && { en_transaccion "$f" || [ -n "$ix" ]; } && [ "$intento" -lt "$INTENTOS" ]; then
      echo "[migrar] $n: una tabla estaba ocupada (lock_timeout); no se aplicó nada; intento $((intento + 1)) de $INTENTOS en $PAUSA s" >&2
      intento=$((intento + 1)); sleep "$PAUSA"; continue
    fi
    if grep -q 'canceling statement due to lock timeout' "$err"; then motivo="una tabla siguió ocupada por la app en $intento intentos (lock_timeout)"
    elif grep -q 'canceling statement due to statement timeout' "$err"; then motivo="pasó su statement_timeout (partirla por tandas o subir el tope con su motivo)"
    else motivo="falló ($(grep -m1 'ERROR' "$err" | cut -c1-160 || true))"; fi
    if en_transaccion "$f" || [ -n "$ix" ]; then motivo="$motivo; no se aplicó nada"; fi
    if [ -n "$ix" ] && a_medias "$ix"; then motivo="$motivo (queda el índice $ix a medias, que no se usa: la vuelta siguiente lo quita)"; fi
    echo "[migrar] ✗ $n: $motivo. Se detiene aquí: la app sigue con lo de antes." >&2
    if [ -n "${MIGRAR_MOTIVO:-}" ]; then echo "$n: $motivo" > "$MIGRAR_MOTIVO" || true; fi
    rm -f "$err" "$todo"
    exit "$rc"
  done
  rm -f "$err" "$todo"
  # El índice concurrente quedó como dice (creado y válido, o quitado); si no, se borra su anotación y se detiene (la vuelta siguiente lo rehace).
  if [ -n "$ix" ] && [ "$(psql -v tl_i="$ix" <<< "select count(*) from pg_index x join pg_class c on c.oid = x.indexrelid where c.relname = :'tl_i' and x.indisvalid and x.indisready;")" != "$crea" ]; then
    quitar_a_medias "$ix" || true
    if ! psql -v tl_m_nombre="$n" <<< "delete from $tabla where name = :'tl_m_nombre';" >/dev/null; then
      echo "[migrar] ✗ $n: el índice $ix no quedó $([ "$crea" = 1 ] && echo 'creado y válido' || echo 'quitado') y su anotación NO se pudo borrar: hay que borrarla de $tabla (si no, la vuelta siguiente no lo rehace). Se detiene aquí." >&2
      exit 1
    fi
    echo "[migrar] ✗ $n: el índice $ix no quedó $([ "$crea" = 1 ] && echo 'creado y válido' || echo 'quitado'); no queda anotada. Se detiene aquí: la app sigue con lo de antes." >&2
    exit 1
  fi
  if [ "$(psql -v tl_m_nombre="$n" -v tl_m_huella="$h" <<< "select count(*) from $tabla where name = :'tl_m_nombre' and sha256 = :'tl_m_huella';")" != 1 ]; then
    echo "[migrar] ✗ $n no quedó anotada (¿un begin sin su commit?): se detiene aquí" >&2
    exit 1
  fi
}

# 9o · --verificar: NO cambia nada. Cada migración del repo está aplicada con la misma huella (la restauración de prueba semanal y el ensayo lo corren
# contra la base restaurada). Sale con 1 si falta una o si una cambió.
if [ "$VERIFICAR" = 1 ]; then
  leer schema_migrations
  faltan=0
  for f in "$DIR"/*.sql; do
    n=$(basename "$f"); h=$(sha256sum "$f" | cut -d' ' -f1)
    prev=${HECHAS[$n]:-}
    if [ "$prev" != "$h" ]; then echo "[migrar] ✗ $n ${prev:+cambió}${prev:-no está aplicada}" >&2; faltan=$((faltan + 1)); fi
  done
  [ "$faltan" = 0 ] && echo "[migrar] verificado: ${#HECHAS[@]} migraciones, todas con su huella" && exit 0
  exit 1
fi

if [ "$SOLO_SEMILLA" = 1 ]; then
  # Semilla del sandbox: SOLO pruebas. Candado (Seguridad · S-04), en la MISMA ida y vuelta que crea schema_seeds: la base dice que es de pruebas
  # (legal_entorno() = «pruebas», la marca que también lee alcohol_candado_produccion(); la pone la primera semilla,
  # infra/pruebas/semilla/0000_entorno.sql). Una base que no lo dice y ya tiene semilla de pruebas o personas (una cuenta con teléfono o correo; las
  # de las migraciones no tienen), no recibe nada. Solo una base recién migrada y vacía (el sandbox o la base local que nacen)
  # pasa sin la marca, y su primera semilla la pone. Sin legal_entorno() (sin migraciones), tampoco. Prueba: pruebas/infra/migrar.test.sh;
  # guardián baseSeCuidaSola.
  psql -c "create table if not exists schema_seeds (name text primary key, sha256 text not null, applied_at timestamptz not null default now());" \
    -c "do \$\$ declare personas boolean := false; begin
          if to_regprocedure('public.legal_entorno()') is null then raise exception 'candado: la base no tiene legal_entorno() (faltan las migraciones)'; end if;
          if legal_entorno() = 'pruebas' then return; end if;
          if to_regclass('public.users') is not null then execute 'select exists (select 1 from users where phone is not null or email is not null)' into personas; end if;
          if personas or exists (select 1 from schema_seeds where name like 'pruebas/%') then
            raise exception 'candado: la base no dice que es de pruebas y ya tiene datos';
          end if;
        end \$\$;" \
    || { echo "[migrar] ✗ la semilla de pruebas no corre contra esta base: no dice que es de pruebas (candado). No se aplicó nada." >&2; exit 1; }
  leer schema_seeds pruebas/
  nuevas=0
  for f in "${SEMILLA_DIR:?}"/*.sql; do
    [ -e "$f" ] || continue
    n="pruebas/$(basename "$f")"; h=$(sha256sum "$f" | cut -d' ' -f1)
    if [ "${HECHAS[$n]:-}" != "$h" ]; then
      echo "[migrar] semilla de pruebas $n"
      aplicar "$f" schema_seeds "$n" "$h" repetible; nuevas=$((nuevas + 1))
    fi
  done
  t=$SECONDS; refrescar
  echo "[migrar] semilla de pruebas al día: $nuevas aplicadas · $((SECONDS - INICIO)) s (refrescar $((SECONDS - t)) s)"
  exit 0
fi

psql -c "create table if not exists schema_migrations (name text primary key, sha256 text not null, applied_at timestamptz not null default now());"
leer schema_migrations
nuevas=0
for f in "$DIR"/*.sql; do
  n=$(basename "$f"); h=$(sha256sum "$f" | cut -d' ' -f1)
  prev=${HECHAS[$n]:-}
  if [ -z "$prev" ]; then
    echo "[migrar] aplicando $n"
    aplicar "$f" schema_migrations "$n" "$h" nueva; nuevas=$((nuevas + 1))
  elif [ "$prev" != "$h" ]; then
    echo "[migrar] ✗ $n ya estaba aplicada y su contenido cambió. Las migraciones aplicadas no se editan: crea una nueva." >&2
    exit 1
  fi
done
total=$(( ${#HECHAS[@]} + nuevas ))
# Semillas repetibles (configuración real, no datos de ejemplo): se vuelven a aplicar cuando cambian.
psql -c "create table if not exists schema_seeds (name text primary key, sha256 text not null, applied_at timestamptz not null default now());"
leer schema_seeds
semillas=0
for f in "$(dirname "$DIR")"/seeds/*.sql; do
  [ -e "$f" ] || continue
  n=$(basename "$f"); h=$(sha256sum "$f" | cut -d' ' -f1)
  if [ "${HECHAS[$n]:-}" != "$h" ]; then
    echo "[migrar] semilla $n"
    aplicar "$f" schema_seeds "$n" "$h" repetible; semillas=$((semillas + 1))
  fi
done
t=$SECONDS; refrescar
echo "[migrar] al día: $total migraciones ($nuevas nuevas, $semillas semillas) · $((SECONDS - INICIO)) s (refrescar $((SECONDS - t)) s)"
