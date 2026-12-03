#!/bin/bash
# Al arrancar o reanudar una sesión en la nube (decisión del fundador del 3 dic, punto 2): deja listo lo que necesitan
# los guardianes y las pruebas locales, para que no salgan rojas falsas por el equipo (base apagada tras un reinicio,
# dependencias sin instalar, disco lleno) y no por el código. Guardián sesionArrancaLista.
# Nada se borra solo: con poco disco solo avisa (las órdenes para liberar las da scripts/ci/subir.mjs).
set -uo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
dijo=()

# 1. Docker y los contenedores de pruebas (la base y los medios). Si no existen, los crea la herramienta de pruebas.
if command -v dockerd >/dev/null 2>&1; then
  if ! docker info >/dev/null 2>&1; then
    (nohup dockerd >/tmp/dockerd.log 2>&1 &)
    for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
  fi
  if docker info >/dev/null 2>&1; then
    for c in tlprueba-db-1 tlprueba-medios-1; do
      estado=$(docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null) || continue
      [ "$estado" = "true" ] && continue
      if docker start "$c" >/dev/null 2>/tmp/docker-start-$c.log; then dijo+=("arranqué $c")
      else dijo+=("no pude arrancar $c: $(tail -1 /tmp/docker-start-$c.log)"); fi
    done
    if docker inspect tlprueba-db-1 >/dev/null 2>&1; then
      for _ in $(seq 1 20); do docker exec tlprueba-db-1 pg_isready -q >/dev/null 2>&1 && break; sleep 1; done
      docker exec tlprueba-db-1 pg_isready -q >/dev/null 2>&1 || dijo+=("la base de pruebas (tlprueba-db-1) no contesta todavía")
    fi
  else
    dijo+=("Docker no arrancó (mira /tmp/dockerd.log)")
  fi
fi

# 2. Dependencias: solo si cambió lo que decide qué se instala desde la última instalación buena.
hashes=node_modules/.session-start.sha256
manifiestos=(.claude/hooks/session-start.sh package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc apps/*/package.json packages/*/package.json)
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  if pnpm install --frozen-lockfile >/tmp/pnpm-install.log 2>&1; then
    sha256sum "${manifiestos[@]}" 2>/dev/null > "$hashes" || rm -f "$hashes"
    dijo+=("instalé las dependencias")
  else
    dijo+=("pnpm install falló (mira /tmp/pnpm-install.log)")
  fi
fi
h=pruebas/herramientas/node_modules/.session-start.sha256
if ! sha256sum --check --status "$h" 2>/dev/null; then
  rm -f "$h"
  if (cd pruebas/herramientas && npm install --no-audit --no-fund >/tmp/npm-herramientas.log 2>&1); then
    sha256sum pruebas/herramientas/package.json pruebas/herramientas/package-lock.json > "$h" 2>/dev/null || rm -f "$h"
  else
    dijo+=("npm install de pruebas/herramientas falló (mira /tmp/npm-herramientas.log)")
  fi
fi

# 3. Disco: con menos de 6 GB libres las pruebas locales y el guardián subidaConHerramienta fallan.
libre=$(df -Pm / | awk 'NR==2 {print $4}')
if [ -n "$libre" ] && [ "$libre" -lt 6000 ]; then
  dijo+=("poco disco libre: ${libre} MB (worktrees unidos, contenedores parados y docker system df; node scripts/ci/subir.mjs da las órdenes)")
fi

if [ ${#dijo[@]} -gt 0 ]; then printf 'arranque de la sesión: %s' "${dijo[0]}"; [ ${#dijo[@]} -gt 1 ] && printf '; %s' "${dijo[@]:1}"; echo; fi
exit 0
