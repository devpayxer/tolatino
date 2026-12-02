#!/bin/bash
# 9a · Imita «docker compose --env-file … -f … exec -T db …» contra el contenedor local de las pruebas, para correr migrar.sh en local:
#   bash packages/db/migrar.sh pruebas/fakecompose.sh x
#   SEMILLA_DIR=infra/pruebas/semilla bash packages/db/migrar.sh --semilla-pruebas pruebas/fakecompose.sh x
# migrar.sh llama «<esto> x exec -T db psql …»: se saltan las cuatro primeras palabras (x exec -T db).
# 2 dic · La base con la regla de pruebas/lib/base-explicita.cjs (en un worktree sin PRUEBAS_DB_CONT se niega).
DB_CONT="$(node "$(dirname "$0")/lib/base-explicita.cjs")" || exit 2
shift 4; exec docker exec -i "$DB_CONT" "$@"
