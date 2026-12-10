#!/bin/bash
# 9o · La IP privada FIJA de esta máquina en la red privada del proveedor (la que usan deploy.sh, nginx, la base y el monitoreo: RED_BASE, RED_APP,
# RED_REPLICA, RED_ALMACEN de infra/<entorno>/entorno.conf). La corren el cloud-init al nacer y deploy.sh en cada despliegue (idempotente).
#   · Hetzner: nada que hacer; la máquina se une a la red con su IP fija (attach_to_network con «ip», scripts/produccion/hetzner.sh).
#   · Vultr: la VPC no deja elegir la IP; reparte de SU subred (RED_VPC_VULTR) y cloud-init configura la que da (metadatos 169.254.169.254/v1.json,
#     la interfaz que no es la primera). Aquí se le AÑADE la fija, de OTRA subred (RED_RED, que nunca se solapa con RED_VPC_VULTR: Vultr no puede
#     repartir una fija, nada de IP repetidas), en esa misma interfaz (se busca por su MAC), con una unidad de systemd para que vuelva tras cada
#     reinicio. Como RED_RED es su propia subred, el tráfico a las otras máquinas sale CON la fija (no con la que dio Vultr). Si las subredes se
#     solapan, o la IP que dio Vultr cae en RED_RED, no se pone nada y sale con 1. Que la VPC entregue el tráfico de una IP que ella no repartió es
#     la PUERTA del ensayo con PROVEEDOR=vultr (docs/PAQUETE-TERCEROS §11; si no la pasa: usar las IP que reparte Vultr).
# Uso: red-privada.sh PROVEEDOR ENTORNO ROL   (RED_METADATOS, RED_SYS y RED_UNIDADES solo los cambia pruebas/infra/proveedor.test.sh)
set -euo pipefail
P="${1:?proveedor}"; E="${2:?entorno}"; ROL="${3:?rol}"
[ "$P" = vultr ] || exit 0
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
# shellcheck source=/dev/null
. "$RAIZ/infra/$E/entorno.conf"
case "$ROL" in base) IP=$RED_BASE ;; app) IP=$RED_APP ;; replica) IP=$RED_REPLICA ;; almacen) IP=${RED_ALMACEN:?} ;; *) echo "rol desconocido: $ROL" >&2; exit 2 ;; esac
MASK=${RED_RED#*/}
python3 -c 'import ipaddress,sys; a=ipaddress.ip_network(sys.argv[1]); b=ipaddress.ip_network(sys.argv[2]); sys.exit(1 if a.overlaps(b) or ipaddress.ip_address(sys.argv[3]) not in b else 0)' \
  "${RED_VPC_VULTR:-}" "$RED_RED" "$IP" 2>/dev/null \
  || { echo "✗ red privada: RED_VPC_VULTR (${RED_VPC_VULTR:-falta}) tiene que existir y no solaparse con RED_RED ($RED_RED), y $IP estar en RED_RED" >&2; exit 1; }
META=${RED_METADATOS:-http://169.254.169.254/v1.json}; SYS=${RED_SYS:-/sys/class/net}; UNIDADES=${RED_UNIDADES:-/etc/systemd/system}
LEIDO=$(curl -fsS -m 10 "$META" | python3 -c '
import json, sys
i = next((x for x in (json.load(sys.stdin).get("interfaces") or [])[1:] if x.get("mac")), {})
print(i.get("mac", "").lower(), (i.get("ipv4") or {}).get("address", ""))') || LEIDO=""
MAC=${LEIDO%% *}; DADA=${LEIDO#* }
[ -n "$MAC" ] || { echo "✗ red privada: los metadatos de Vultr no traen la interfaz de la VPC (¿la máquina nació sin attach_vpc?)" >&2; exit 1; }
# La IP que repartió Vultr: si cae en la red fija (una VPC vieja con la subred de RED_RED), podría repetir la de otra máquina: no se pone nada.
if [ -n "$DADA" ] && python3 -c 'import ipaddress,sys; sys.exit(0 if ipaddress.ip_address(sys.argv[1]) in ipaddress.ip_network(sys.argv[2]) else 1)' "$DADA" "$RED_RED" 2>/dev/null; then
  echo "✗ red privada: Vultr dio $DADA, que está en la red fija $RED_RED (¿VPC creada con la subred fija?): no se pone $IP para no repetir IP" >&2; exit 1
fi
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
