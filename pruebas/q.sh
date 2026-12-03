#!/bin/bash
# 9a · psql contra la base local de las pruebas (lee SQL de la entrada; salida «a|b|c» sin encabezados).
# Uso: echo "select count(*) from users" | bash pruebas/q.sh
# 2 dic · La base con la regla de pruebas/lib/base-explicita.cjs (en un worktree sin PRUEBAS_DB_CONT se niega).
DB_CONT="$(node "$(dirname "$0")/lib/base-explicita.cjs")" || exit 2
exec docker exec -i "$DB_CONT" sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -At -F "|"'
