#!/bin/bash
# 20 dic (decisión CU) · La base LIMPIA: una base recién sembrada al lado de la de trabajo, como la del CI, para correr ahí las pruebas NUEVAS de un
# mandato antes de subir. La base local de trabajo tiene el contenido de muestra (infra/pruebas/contenido.sql) y lo que dejaron otras corridas; el CI no:
# una prueba que solo pasa con esos datos sale roja 30 minutos después. Tres dirigidas rojas en dos días por eso (docs/VELOCIDAD.md, 20 dic).
#
# Uso:  bash pruebas/servir/limpia.sh levantar            crea la base (migraciones y semilla, nada más) y sirve en :3120 el build YA hecho
#       bash pruebas/servir/limpia.sh correr <prueba>…    corre esas pruebas ahí (pruebas/correr.mjs; solo lo que falla y el total)
#       bash pruebas/servir/limpia.sh quitar              apaga el servidor de :3120 y quita la base, su volumen y su carpeta
# No construye la app: antes, `bash pruebas/servir/servir.sh completo` en la copia principal. Todo queda FUERA del repo (/tmp/tl-limpia).
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
export PRUEBAS_SALIDA=/tmp/tl-limpia PRUEBAS_DB_CONT=tllimpia-db PRUEBAS_DB_PUERTO=5433 PRUEBAS_MEDIOS_CONT=tllimpia-medios PRUEBAS_S3_PUERTO=3910 PRUEBAS_WEB_PUERTO=3912
export PRUEBAS_URL=http://localhost:3120
quitar() {
  local pid; pid="$(ss -ltnp 2>/dev/null | grep ':3120 ' | sed -E 's/.*pid=([0-9]+).*/\1/' | head -1 || true)"
  if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
  docker rm -f "$PRUEBAS_DB_CONT" "$PRUEBAS_MEDIOS_CONT" >/dev/null 2>&1 || true
  docker volume rm "${PRUEBAS_DB_CONT}-data" >/dev/null 2>&1 || true
  rm -rf "${PRUEBAS_SALIDA:?}"
}
case "${1:-}" in
  levantar)
    quitar
    bash "$RAIZ/pruebas/servir/base.sh" > /dev/null
    SOLO=servir bash "$RAIZ/pruebas/servir/servir.sh" completo > /dev/null
    curl -s -o /dev/null -w "base limpia servida en :3120 · salud %{http_code}\n" "$PRUEBAS_URL/api/salud" ;;
  correr)
    shift
    [ "$#" -gt 0 ] || { echo "limpia.sh correr <prueba>…" >&2; exit 2; }
    cd "$RAIZ" && PRUEBAS_RECURSOS="${PRUEBAS_RECURSOS:-${TMPDIR:-/tmp}/tolatino-pruebas/recursos}" node pruebas/correr.mjs "$@" --solo-fallos ;;
  quitar) quitar; echo "base limpia quitada" ;;
  *) sed -n '2,10p' "$0" >&2; exit 2 ;;
esac
