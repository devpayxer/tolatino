#!/bin/bash
# 9o · El sandbox vivo no puede romperse: infra/pruebas/deploy.sh pasó al paquete común (infra/comun/) y esta prueba lo demuestra comparando la TRAZA
# de lo que hace contra la del deploy.sh de antes (el de una revisión dada, por defecto la rama de trabajo antes de 9o). Corre los dos aislados
# (pruebas/infra/aislar.sh: montajes y red aparte, tmpfs sobre /opt, /etc/tolatino, /etc/nginx, /var/www, /var/lib/tolatino, /var/log, /run…), con docker, systemctl, nginx,
# curl… de mentira que anotan cada llamada. Las diferencias permitidas son SOLO las nuevas de 9o: el sobre sellado (sin efectos si no hay sobres) y el
# registro del despliegue (dos psql más al final). Además: el archivo de secretos queda con las MISMAS claves y en el mismo orden.
# Uso (root): bash pruebas/infra/traza-sandbox.sh [REVISIÓN_VIEJA]   → «traza del sandbox: igual salvo lo de 9o» o la diferencia.
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
# Sin revisión: la de este mismo commit (que el despliegue del sandbox termina y se anota). Para comparar un cambio de infra con lo de antes
# se le pasa la revisión vieja a mano (así se comprobó 9o contra 32e5f31); en el CI una revisión fija se queda vieja con cada cambio legítimo.
VIEJA=${1:-HEAD}
echo "  comparado con: $VIEJA"
# shellcheck source=aislar.sh
. "$RAIZ/pruebas/infra/aislar.sh"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

# Los árboles: el viejo (git archive de la revisión) y el nuevo (lo que hay ahora, también lo no comprometido).
mkdir -p "$T/viejo" "$T/nuevo" "$T/stubs"
# Solo lo que existía en esa revisión (una vieja puede no tener scripts/legal o scripts/cms).
RUTAS=$(git -C "$RAIZ" ls-tree --name-only "$VIEJA" infra packages/db/migrar.sh packages/db/roles.sh packages/db/migrations packages/db/seeds scripts/ayuda scripts/legal scripts/cms | tr '\n' ' ')
git -C "$RAIZ" archive "$VIEJA" $RUTAS | tar -x -C "$T/viejo"
( cd "$RAIZ" && git ls-files --cached --others --exclude-standard -- infra packages/db/migrar.sh packages/db/roles.sh packages/db/migrations packages/db/seeds scripts/ayuda scripts/legal scripts/cms \
  | while read -r f; do [ -e "$f" ] && { mkdir -p "$T/nuevo/$(dirname "$f")"; cp -p "$f" "$T/nuevo/$f"; }; done )
# Las mismas migraciones y semillas en los dos (la 0145 y la 0061 son nuevas; aquí se compara el despliegue, no la lista de archivos).
rm -rf "$T/viejo/packages/db/migrations"; cp -rp "$T/nuevo/packages/db/migrations" "$T/viejo/packages/db/migrations"
rm -rf "$T/viejo/infra/pruebas/semilla"; cp -rp "$T/nuevo/infra/pruebas/semilla" "$T/viejo/infra/pruebas/semilla"
for d in viejo nuevo; do git -C "$T/$d" init -q && git -C "$T/$d" add -A && git -C "$T/$d" -c user.email=t@t -c user.name=t commit -qm x; done

# Los programas de mentira: anotan su llamada (sin rutas temporales) y contestan lo mínimo.
cat > "$T/stubs/_anota" <<'EOF'
#!/bin/bash
n=$(basename "$0"); a="$*"; a=${a//$TL_RAIZ/RAIZ}
# Un psql que lee de una tubería se anota DESPUÉS de leerla (así el orden no depende de quién arrancó primero).
# 22 nov · migrar.sh comprueba que cada migración quedó anotada (select count(*) … :'tl_m_huella', por la entrada): la base de mentira dice que sí.
ent=""; case "$n $*" in "docker "*"exec -T db psql"*) { [ -p /dev/stdin ] || [ -f /dev/stdin ]; } && ent=$(cat) ;; esac
echo "$n $a" >> "$TL_TRAZA"
case "$n $*" in
  # E5 · roles.sh comprueba que la 0390 dejó los tres roles: la base de mentira dice que sí (la clave va por la entrada y no se anota).
  # 11 dic · las migraciones sin transacción (índice concurrente, la primera es la 0431): migrar.sh pregunta si quedó un índice a medias (no válido) y,
  # al final, si el nuevo quedó válido. La base de mentira contesta como una base sana: nada a medias, el índice creado válido.
  "docker "*"exec -T db psql"*) [[ "$*" == *"from pg_roles"* ]] && { echo 3; exit 0; }; if [[ "$ent" =~ $'\n'drop\ index\ concurrently\ if\ exists\ ([a-z0-9_]+)\; ]]; then echo "${BASH_REMATCH[1]}" >> "$TL_TRAZA.quitados"; fi # 24 dic · la primera que QUITA un índice es la 0722: la base de mentira se acuerda
  case "$ent" in *"select count(*) from"*"tl_m_huella';"*) echo 1 ;; *"from pg_index"*"and not x.indisvalid;"*) echo 0 ;; *"from pg_index"*"x.indisvalid and x.indisready;"*) if [ -f "$TL_TRAZA.quitados" ] && [[ "$*" =~ tl_i=([a-z0-9_]+) ]] && grep -qx "${BASH_REMATCH[1]}" "$TL_TRAZA.quitados"; then echo 0; else echo 1; fi ;; esac; exit 0 ;;
  "docker "*"exec -T medios /garage status"*) echo "0123456789abcdef  nodo  127.0.0.1:3901" ;;
  "docker "*"exec -T medios /garage key create"*) printf 'Key ID: GKprueba\nSecret key: secretoprueba\n' ;;
  "docker "*"exec -T medios /garage layout show"*) echo "No nodes currently have a role" ;;
  "docker image inspect"*) echo "sha256:$(printf '%064d' 7)" ;;
  "docker run"*"indexar.mjs"*) echo "select 1;" ;;
  # 22 nov · deploy.sh comprueba que /api/salud dice el commit desplegado, y espera a que Docker dé la base por «healthy».
  "curl "*) echo "{\"ok\":true,\"commit\":\"${TOLATINO_COMMIT:-}\"}" ;;
  "docker "*" ps -q db"*) echo id-de-la-base ;;
  "docker inspect"*) echo healthy ;;
  "systemctl is-active"*) exit 3 ;;
  "df "*) printf 'Uso%%\n 40%%\n' ;;
esac
exit 0
EOF
chmod +x "$T/stubs/_anota"
for p in docker systemctl systemd-run nginx curl journalctl apt-get df; do ln -s _anota "$T/stubs/$p"; done

correr() { # correr ÁRBOL → $T/<árbol>.traza y $T/<árbol>.env
  local d="$1"
  TL_TRAZA="$T/$d.traza" TL_RAIZ="$T/$d" PATH="$T/stubs:$PATH" AISLAR_VISIBLES="$T" aislado '
    mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled /var/lib/tolatino
    bash "$0/infra/pruebas/deploy.sh" > "$0.salida" 2>&1; echo "salida $?" >> "$0.salida"
    cut -d= -f1 /etc/tolatino/pruebas.env > "$0.env"' "$T/$d"
  sed -i -E 's/[0-9a-f]{7,40}/HASH/g' "$T/$d.traza"
}
correr viejo; correr nuevo

ok=1
grep -q '^salida 0$' "$T/viejo.salida" || { echo "✗ el deploy.sh viejo no terminó bien en la prueba:"; tail -5 "$T/viejo.salida"; ok=0; }
grep -q '^salida 0$' "$T/nuevo.salida" || { echo "✗ el deploy.sh nuevo no terminó bien:"; tail -15 "$T/nuevo.salida"; ok=0; }
if ! diff -q "$T/viejo.env" "$T/nuevo.env" >/dev/null; then echo "✗ el archivo de secretos cambió de claves:"; diff "$T/viejo.env" "$T/nuevo.env"; ok=0; fi
# La traza nueva = la vieja + solo lo de 9o (apt-get de age si faltara, y los psql del registro: los que llevan «-v e=pruebas»).
# 9m · y el paso de los retiros de NHTSA (systemctl is-active/systemd-run de tolatino-retiros).
SIN9O='^(apt-get install .* age|docker image inspect tolatino/web:pruebas .*|docker compose .* exec -T db psql .* -v e=pruebas .*|systemctl is-active --quiet tolatino-retiros|systemd-run --unit tolatino-retiros .*)$'
grep -v -E "$SIN9O" "$T/nuevo.traza" > "$T/nuevo.sin9o" || true
# La vieja puede ser ya de después de 9o (la rama pruebas): se le quita lo mismo.
grep -v -E "$SIN9O" "$T/viejo.traza" > "$T/viejo.sin9o" || true
if ! diff -u "$T/viejo.sin9o" "$T/nuevo.sin9o" > "$T/dif"; then echo "✗ la traza del sandbox cambió:"; head -40 "$T/dif"; ok=0; fi
extra=$(grep -c -E 'exec -T db psql .* -v e=pruebas ' "$T/nuevo.traza" || true)
[ "$extra" -ge 2 ] || { echo "✗ el despliegue nuevo no se anota en deploy_releases (y la huella de la llave age en server_keys)"; ok=0; }
echo "  pasos del despliegue viejo: $(wc -l < "$T/viejo.traza") · nuevo: $(wc -l < "$T/nuevo.traza") (de ellos, $extra del registro de 9o)"
[ "$ok" = 1 ] && echo "✓ traza del sandbox: igual salvo lo de 9o (mismos pasos, mismo orden, mismas claves de secretos)" && exit 0
exit 1
