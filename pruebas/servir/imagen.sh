#!/usr/bin/env bash
# Deja en este Docker una imagen de Docker Hub con su nombre de siempre, fijada por su huella (digest) y con respaldo si Docker Hub se cae.
#   bash pruebas/servir/imagen.sh <nombre:etiqueta> <sha256:…>
# Después se arranca con «docker run --pull never <nombre:etiqueta>» (nunca vuelve a Docker Hub por su cuenta). El guardián ciFuentesExternas lo exige.
# 11 dic (CI 48853496546 y 48864679246) · auth.docker.io contestó «504 Gateway Timeout» (y un blob de su CDN no abrió): base.sh no pudo bajar
# postgis/postgis ni dxflrs/garage y cayeron 11 trabajos. Ahora: si la imagen ya está, no se baja nada. Si no, Docker Hub por su huella, 3 intentos
# con espera creciente; si sigue caído, la MISMA imagen (misma huella) desde mirror.gcr.io, el espejo de Docker Hub de Google. Al bajar por huella,
# Docker comprueba el contenido: del espejo no puede llegar otra cosa. Si ninguno la da, sale con error (y quien llama reintenta).
set -euo pipefail
REF="${1:?falta <nombre:etiqueta>}"; HUELLA="${2:?falta <sha256:…>}"
[[ "$HUELLA" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "imagen.sh: la huella tiene que ser sha256:<64 hex> («$HUELLA»)" >&2; exit 2; }
REPO="${REF%:*}"
if docker image inspect "$REF" > /dev/null 2>&1; then exit 0; fi
# Docker Hub: 3 intentos (tope de 75 s cada uno, esperas de 10 y 30 s); el espejo: 2 (tope de 120 s, espera de 10 s). En el peor caso ~10 min, dentro
# del tope de 600 s con que el entorno de pruebas llama a base.sh (una caída de verdad contesta en ~30 s: Hub + espejo, ~3 min).
baja() { # <origen> <tope> <esperas…>
  local origen="$1" tope="$2"; shift 2
  for espera in "$@" 0; do
    if timeout -k 15 "$tope" docker pull -q "$origen@$HUELLA" > /dev/null; then docker tag "$origen@$HUELLA" "$REF" || return 1; echo "imagen: $REF ← $origen@$HUELLA"; return 0; fi
    [ "$espera" -gt 0 ] || return 1
    echo "::warning::no se pudo bajar $origen@$HUELLA: se espera ${espera} s y se intenta otra vez" >&2; sleep "$espera"
  done
}
baja "docker.io/$REPO" 75 10 30 && exit 0
echo "::warning::Docker Hub no dio $REF: se baja la MISMA imagen (huella $HUELLA) de mirror.gcr.io" >&2
baja "mirror.gcr.io/$REPO" 120 10 && exit 0
echo "::error::$REF ($HUELLA) no bajó ni de Docker Hub ni de mirror.gcr.io" >&2
exit 1
