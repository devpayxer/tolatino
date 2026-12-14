#!/usr/bin/env bash
# Seguridad · S-12 · La vigía del CI (verificarVigia de apps/web/lib/tiendas/oidc.ts, compilado aparte como scripts/contrato-oidc/correr.sh) con tokens
# firmados por una llave RSA de PRUEBA que imita a GitHub (scripts/tiendas-sim/github.cjs): los dos flujos entran y cada desvío sale con SU motivo.
# La forma de las rutas (autenticarVigia primero, 401 sin detalle, nunca en caché) y el jti de un uso los vigila el guardián vigiaPorOidc.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf -- "$T"' EXIT
mkdir -p "$T/src" "$T/node_modules/server-only"
cp "$RAIZ"/apps/web/lib/tiendas/oidc.ts "$T/src/"
echo 'module.exports = {};' > "$T/node_modules/server-only/index.js"
(cd "$RAIZ/apps/web" && npx tsc --outDir "$T/out" --module commonjs --target es2022 --moduleResolution node --esModuleInterop --skipLibCheck --types node --rootDir "$T/src" "$T"/src/*.ts > /dev/null) || true
test -f "$T/out/oidc.js"
CONTRATO_OUT="$T/out" NODE_PATH="$T/node_modules" node "$RAIZ/pruebas/infra/vigia-oidc.cjs"
