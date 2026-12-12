#!/usr/bin/env bash
# Prepara apt en el runner del CI ANTES de pedir índices (apt-get update) o de que Playwright instale sus dependencias (--with-deps, que hace
# su propio apt-get update). Lo llaman todos los trabajos que hacen eso; el guardián ciFuentesExternas lo exige.
# 11 dic (CI 48796333300) y 12 dic (CI 48931288305) · La imagen de GitHub trae el repositorio de Microsoft (packages.microsoft.com) y a veces
# contesta «403 Forbidden» / «no longer signed»: apt-get update sale con error y se lleva el paso entero (PGDG en «imágenes», Playwright en
# «punta a punta»). No usamos nada de ese repositorio: se quita su fuente. Si después de quitarla queda alguna, el paso falla aquí y lo dice.
set -euo pipefail
quitadas=0
for f in /etc/apt/sources.list.d/*; do
  [ -f "$f" ] || continue
  if sudo grep -q 'packages\.microsoft\.com' "$f"; then sudo rm -f "$f"; echo "apt: fuente de Microsoft quitada ($f)"; quitadas=$((quitadas + 1)); fi
done
# El archivo principal no se borra: solo se apagan (comentan) sus renglones de Microsoft, si los hubiera.
if [ -f /etc/apt/sources.list ] && sudo grep -qE '^[^#]*packages\.microsoft\.com' /etc/apt/sources.list; then
  sudo sed -i -E 's|^([^#]*packages\.microsoft\.com)|# (preparar-apt.sh) \1|' /etc/apt/sources.list; echo "apt: renglones de Microsoft apagados en /etc/apt/sources.list"; quitadas=$((quitadas + 1))
fi
if sudo grep -rqsE '^[^#]*packages\.microsoft\.com' /etc/apt/sources.list /etc/apt/sources.list.d/; then
  echo "::error::apt sigue con una fuente de packages.microsoft.com después de quitarla:" >&2
  sudo grep -rnsE '^[^#]*packages\.microsoft\.com' /etc/apt/sources.list /etc/apt/sources.list.d/ >&2
  exit 1
fi
echo "apt: preparado ($quitadas fuente(s) de Microsoft quitada(s))"
