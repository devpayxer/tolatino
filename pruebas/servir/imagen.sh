#!/usr/bin/env bash
# Deja en este Docker una imagen de Docker Hub con su nombre de siempre, fijada por su huella (digest) y con respaldo si Docker Hub se cae.
#   bash pruebas/servir/imagen.sh <nombre:etiqueta> <sha256:…>
# Después se arranca con «docker run --pull never <nombre:etiqueta>» (nunca vuelve a Docker Hub por su cuenta). El guardián ciFuentesExternas lo exige.
# 11 dic (CI 48853496546 y 48864679246) · auth.docker.io contestó «504 Gateway Timeout» (y un blob de su CDN no abrió): base.sh no pudo bajar
# postgis/postgis ni dxflrs/garage y cayeron 11 trabajos. Ahora: si la etiqueta ya está Y es esa huella, no se baja nada (si es otra, se baja la
# fijada y se le pone la etiqueta). Si no, Docker Hub por su huella, con reintentos y espera; si sigue caído, la MISMA imagen (misma huella) desde
# mirror.gcr.io, el espejo de Docker Hub de Google. Al bajar por huella, Docker comprueba el contenido: del espejo no puede llegar otra cosa. Si
# ninguno la da, sale con error (y quien llama reintenta).
set -euo pipefail
REF="${1:?falta <nombre:etiqueta>}"; HUELLA="${2:?falta <sha256:…>}"
[[ "$HUELLA" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "imagen.sh: la huella tiene que ser sha256:<64 hex> («$HUELLA»)" >&2; exit 2; }
REPO="${REF%:*}"
# La etiqueta local vale solo si es la huella fijada: el Id (almacén de containerd: el Id es la huella del índice) o una de sus RepoDigests.
if aqui=$(docker image inspect --format '{{.Id}} {{join .RepoDigests " "}}' "$REF" 2> /dev/null); then
  case " $aqui " in *" $HUELLA "*|*"@$HUELLA "*) exit 0 ;; esac
  echo "::warning::$REF está en este Docker con otra huella: se baja la fijada ($HUELLA) y se le pone la etiqueta" >&2
fi
# Presupuesto por llamada (IMAGEN_PRESUPUESTO, 200 s por omisión): Docker Hub hasta el segundo 90 y el espejo hasta el 200; ningún intento pasa de
# su plazo. base.sh baja dos imágenes y el entorno de pruebas lo llama con un tope de 600 s: con Hub y espejo caídos, ~2 × 200 s + el resto de
# base.sh (espera a la base, migraciones) cabe con margen. Una caída de verdad contesta en ~30 s.
PRESUPUESTO="${IMAGEN_PRESUPUESTO:-200}"; [[ "$PRESUPUESTO" =~ ^[0-9]+$ ]] || PRESUPUESTO=200
HASTA_HUB=$((SECONDS + PRESUPUESTO * 9 / 20)); HASTA=$((SECONDS + PRESUPUESTO))
baja() { # <origen> <hasta (SECONDS)> <tope por intento> <esperas…>
  local origen="$1" hasta="$2" tope="$3" queda; shift 3
  for espera in "$@" 0; do
    queda=$((hasta - SECONDS)); [ "$queda" -ge 10 ] || return 1
    [ "$queda" -lt "$tope" ] && tope="$queda"
    if timeout -k 5 "$tope" docker pull -q "$origen@$HUELLA" > /dev/null; then docker tag "$origen@$HUELLA" "$REF" || return 1; echo "imagen: $REF ← $origen@$HUELLA"; return 0; fi
    [ "$espera" -gt 0 ] && [ $((hasta - SECONDS - espera)) -ge 10 ] || return 1
    echo "::warning::no se pudo bajar $origen@$HUELLA: se espera ${espera} s y se intenta otra vez" >&2; sleep "$espera"
  done
}
baja "docker.io/$REPO" "$HASTA_HUB" 45 10 20 && exit 0
echo "::warning::Docker Hub no dio $REF: se baja la MISMA imagen (huella $HUELLA) de mirror.gcr.io" >&2
baja "mirror.gcr.io/$REPO" "$HASTA" 100 10 && exit 0
echo "::error::$REF ($HUELLA) no bajó ni de Docker Hub ni de mirror.gcr.io en ${PRESUPUESTO} s" >&2
exit 1
