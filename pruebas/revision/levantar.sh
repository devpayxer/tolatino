#!/usr/bin/env bash
# bash levantar.sh <commit> · base recién sembrada + app construida y servida en :3130 (8 a 10 min: en segundo plano).
set -e
source "$(dirname "$0")/entorno.sh"
RAIZ=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
[ -d "$REV_COPIA" ] && git -C "$REV_COPIA" checkout --detach "$1" || git -C "$RAIZ" worktree add --detach "$REV_COPIA" "$1"
cd "$REV_COPIA"
pnpm install --frozen-lockfile --prefer-offline > "$PRUEBAS_SALIDA/install.log" 2>&1
bash pruebas/servir/base.sh > "$PRUEBAS_SALIDA/base.log" 2>&1
( cd apps/web; NODE_OPTIONS=--max-old-space-size=4096 pnpm build > "$PRUEBAS_SALIDA/build.log" 2>&1 || { tail -8 "$PRUEBAS_SALIDA/build.log"; exit 1; }; cp -r .next/static .next/standalone/apps/web/.next/; cp -r public .next/standalone/apps/web/ )
SOLO=servir bash pruebas/servir/servir.sh completo 2>&1 | tail -3
curl -s -o /dev/null -w "salud %{http_code}\n" http://localhost:3130/api/salud
