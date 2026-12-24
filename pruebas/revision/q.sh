#!/usr/bin/env bash
# echo "select 1" | bash q.sh · consulta la base local
docker exec -i tlrev-db sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB -qAt'
