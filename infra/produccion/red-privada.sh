#!/bin/bash
# 9o · La IP privada FIJA de esta máquina en la red privada del proveedor (la que usan deploy.sh, nginx, la base y el monitoreo: RED_BASE, RED_APP,
# RED_REPLICA, RED_ALMACEN de infra/<entorno>/entorno.conf). La corren el cloud-init al nacer y deploy.sh en cada despliegue (idempotente).
#   · Hetzner: nada que hacer; la máquina se une a la red con su IP fija (attach_to_network con «ip», scripts/produccion/hetzner.sh).
#   · Vultr: la VPC no deja elegir la IP; cloud-init configura la que da Vultr (metadatos 169.254.169.254/v1.json, la interfaz que no es la primera)
#     y aquí se le AÑADE la fija en esa misma interfaz (se busca por su MAC), con una unidad de systemd para que vuelva tras cada reinicio. Que la VPC
#     de Vultr entregue el tráfico a una IP que ella no asignó se comprueba en el ensayo con PROVEEDOR=vultr (por confirmar; docs/PAQUETE-TERCEROS §11).
# Uso: red-privada.sh PROVEEDOR ENTORNO ROL   (RED_METADATOS, RED_SYS y RED_UNIDADES solo los cambia pruebas/infra/proveedor.test.sh)
set -euo pipefail
P="${1:?proveedor}"; E="${2:?entorno}"; ROL="${3:?rol}"
[ "$P" = vultr ] || exit 0
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
# shellcheck source=/dev/null
. "$RAIZ/infra/$E/entorno.conf"
case "$ROL" in base) IP=$RED_BASE ;; app) IP=$RED_APP ;; replica) IP=$RED_REPLICA ;; almacen) IP=${RED_ALMACEN:?} ;; *) echo "rol desconocido: $ROL" >&2; exit 2 ;; esac
MASK=${RED_RED#*/}
META=${RED_METADATOS:-http://169.254.169.254/v1.json}; SYS=${RED_SYS:-/sys/class/net}; UNIDADES=${RED_UNIDADES:-/etc/systemd/system}
MAC=$(curl -fsS -m 10 "$META" | python3 -c 'import json,sys; i=json.load(sys.stdin).get("interfaces") or []; print(next((x["mac"].lower() for x in i[1:] if x.get("mac")), ""))') || MAC=""
[ -n "$MAC" ] || { echo "✗ red privada: los metadatos de Vultr no traen la interfaz de la VPC (¿la máquina nació sin attach_vpc?)" >&2; exit 1; }
IF=""
for d in "$SYS"/*; do
  [ "$(tr 'A-F' 'a-f' < "$d/address" 2>/dev/null)" = "$MAC" ] && { IF=$(basename "$d"); break; }
done
[ -n "$IF" ] || { echo "✗ red privada: no hay interfaz con la MAC $MAC" >&2; exit 1; }
U="$UNIDADES/tolatino-red-privada.service"
NUEVA=$(printf '[Unit]\nDescription=To'"'"'Latino · IP privada fija %s en %s\nAfter=network-online.target\nWants=network-online.target\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/bin/sh -c '"'"'ip link set dev %s up && ip addr replace %s/%s dev %s'"'"'\n[Install]\nWantedBy=multi-user.target\n' "$IP" "$IF" "$IF" "$IP" "$MASK" "$IF")
if [ "$(cat "$U" 2>/dev/null)" != "$NUEVA" ]; then
  printf '%s\n' "$NUEVA" > "$U"
  systemctl daemon-reload; systemctl enable tolatino-red-privada.service >/dev/null 2>&1 || true
fi
ip link set dev "$IF" up
ip addr replace "$IP/$MASK" dev "$IF"
echo "✓ red privada: $IP/$MASK en $IF"
