#!/usr/bin/env bash
# Instala age (los sobres sellados de producción y sus pruebas) en el runner del CI.
# 10 dic (CI 48644514740 y 48653165015): el espejo de Ubuntu a veces no trae «age» ni tras volver a pedir el índice
# ni con archive.ubuntu.com. Primero apt (si tiene candidato); si no, la versión oficial del autor, fijada por
# versión y por su huella sha256: si la huella no coincide, no se instala nada y el paso falla.
set -euo pipefail
VERSION="v1.2.1"
HUELLA="7df45a6cc87d4da11cc03a539a7470c15b1041ab2b396af088fe9990f7c79d50"   # age-v1.2.1-linux-amd64.tar.gz
if command -v age >/dev/null && command -v age-keygen >/dev/null; then echo "age: ya estaba ($(age --version))"; exit 0; fi
if apt-cache policy age 2>/dev/null | grep -q 'Candidate: [0-9]' && sudo apt-get install -y -q age >/dev/null; then echo "age: de apt ($(age --version))"; exit 0; fi
echo "::warning::apt no trae age: se baja la versión oficial ${VERSION} y se comprueba su huella"
dir="$(mktemp -d)"; trap 'rm -rf "$dir"' EXIT
curl -fsSL --retry 3 -o "$dir/age.tgz" "https://github.com/FiloSottile/age/releases/download/${VERSION}/age-${VERSION}-linux-amd64.tar.gz"
echo "${HUELLA}  $dir/age.tgz" | sha256sum -c --quiet -
tar -xzf "$dir/age.tgz" -C "$dir"
sudo install -m 0755 "$dir/age/age" "$dir/age/age-keygen" /usr/local/bin/
echo "age: oficial ${VERSION} ($(age --version))"
