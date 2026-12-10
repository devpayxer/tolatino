#!/bin/bash
# 9o · El disco aparte de la base (sus datos nunca en el disco de arranque): lo busca, lo formatea SOLO si está en blanco (un disco que vuelve con sus
# datos, al reconstruir la máquina, nunca se formatea) y lo monta en /var/lib/tolatino por su UUID. Lo corren el cloud-init al nacer (reintentando
# mientras el proveedor lo une) y deploy.sh antes de escribir nada en /var/lib/tolatino: si se espera un disco y no está montado, sale con 1 y la base
# NO arranca (se reintenta en la próxima vuelta).
#   · Hetzner: el volumen llega con la máquina, ya en ext4, como /dev/disk/by-id/scsi-0HC_Volume_*.
#   · Vultr: el Block Storage se une después de crear la máquina y llega en blanco como un disco virtio entero. Se elige el ÚNICO disco que no es el de
#     arranque, no tiene particiones, no está montado y mide lo pedido (±5 %). Si hay cero o más de uno, no se toca nada.
# Se formatea SOLO un disco en blanco de verdad: sin ninguna firma (blkid -p, a bajo nivel, y wipefs -n), sin tipo en lsblk y con el primer MiB en
# ceros. Un disco con datos dañados (sin firma legible pero con datos), o con algo que no es ext4, NO se formatea: sale con 1 y se mira a mano.
# Uso: disco-base.sh GB PROVEEDOR   (GB = 0: no se espera disco, sale con 0). DISCO_PUNTO, DISCO_FSTAB y DISCO_DEV solo los cambia
# pruebas/infra/proveedor.test.sh.
set -uo pipefail
GB="${1:-0}"; P="${2:-hetzner}"
PUNTO=${DISCO_PUNTO:-/var/lib/tolatino}; FSTAB=${DISCO_FSTAB:-/etc/fstab}; DEV=${DISCO_DEV:-/dev}
case "$GB" in ''|*[!0-9]*) echo "✗ disco: GB no es un número ($GB)" >&2; exit 2 ;; esac
[ "$GB" -gt 0 ] || exit 0
mountpoint -q "$PUNTO" && exit 0
V=""
case "$P" in
  hetzner) V=$(ls /dev/disk/by-id/scsi-0HC_Volume_* 2>/dev/null | head -1) ;;
  vultr)
    raiz=$(lsblk -nro PKNAME "$(findmnt -n -o SOURCE /)" 2>/dev/null | head -1)
    min=$(( GB * 1000000000 * 95 / 100 )); max=$(( GB * 1073741824 * 105 / 100 )); n=0
    while read -r nombre bytes tipo; do
      [ "$tipo" = disk ] && [ "$bytes" -ge "$min" ] && [ "$bytes" -le "$max" ] || continue
      [ -n "$raiz" ] && [ "$nombre" != "$raiz" ] || continue
      [ "$(lsblk -nro NAME "/dev/$nombre" | wc -l)" = 1 ] || continue          # tiene particiones: no es el disco de la base
      [ -z "$(lsblk -nro MOUNTPOINT "/dev/$nombre" | tr -d '[:space:]')" ] || continue   # ya está montado en otra parte
      V="$DEV/$nombre"; n=$((n + 1))
    done < <(lsblk -dnbo NAME,SIZE,TYPE)
    [ "$n" -le 1 ] || { echo "✗ disco: hay $n discos que podrían ser el de la base; no se toca ninguno" >&2; exit 1; } ;;
  *) echo "✗ disco: proveedor desconocido ($P)" >&2; exit 2 ;;
esac
[ -n "$V" ] || { echo "· disco: el de la base ($GB GB) todavía no está" >&2; exit 1; }
# ¿Tiene algo? blkid -p: 0 = encontró una firma, 2 = nada, otro = no pudo leer (no se toca).
blkid -p "$V" >/dev/null 2>&1; rc=$?
if [ "$rc" = 0 ]; then
  [ "$(blkid -p -s TYPE -o value "$V" 2>/dev/null)" = ext4 ] || { echo "✗ disco: $V tiene algo que no es ext4; no se toca (mirarlo a mano)" >&2; exit 1; }
elif [ "$rc" = 2 ]; then
  firmas=$(wipefs -n "$V" 2>/dev/null) || { echo "✗ disco: wipefs no pudo leer $V; no se toca" >&2; exit 1; }
  tipo=$(lsblk -dno FSTYPE "$V" 2>/dev/null | tr -d '[:space:]')
  nulos=$(head -c 1048576 "$V" 2>/dev/null | tr -d '\0' | wc -c)
  if [ -n "$firmas" ] || [ -n "$tipo" ] || [ "$nulos" != 0 ]; then
    echo "✗ disco: $V no está en blanco (firma: $([ -n "$firmas" ] && echo sí || echo no), tipo: ${tipo:-ninguno}, datos en el primer MiB: $nulos bytes); no se formatea (mirarlo a mano)" >&2; exit 1
  fi
  mkfs.ext4 -q -L tolatino-datos "$V" || { echo "✗ disco: no se pudo formatear $V" >&2; exit 1; }
else
  echo "✗ disco: blkid no pudo leer $V (código $rc); no se toca" >&2; exit 1
fi
UUID=$(blkid -p -s UUID -o value "$V")
[ -n "$UUID" ] || { echo "✗ disco: $V sin UUID" >&2; exit 1; }
mkdir -p "$PUNTO"
grep -q "UUID=$UUID " "$FSTAB" 2>/dev/null || echo "UUID=$UUID $PUNTO ext4 defaults,nofail,discard 0 2" >> "$FSTAB"
mount "$PUNTO" 2>/dev/null || mount UUID="$UUID" "$PUNTO" || { echo "✗ disco: no se pudo montar $V en $PUNTO" >&2; exit 1; }
mountpoint -q "$PUNTO" && echo "✓ disco de la base ($V) en $PUNTO"
