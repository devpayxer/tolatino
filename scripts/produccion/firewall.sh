#!/bin/bash
# 9o · El firewall del proveedor (fase9-apertura.md §3.2): en la máquina de la app, 80 y 443 SOLO desde los rangos publicados de Cloudflare (los del día;
# si no contestan, infra/comun/cloudflare-rangos.txt); ICMP para el diagnóstico. La base y la réplica: nada entra de afuera (todo va por la red privada).
# Sin puerto 22: nadie entra a mano. Idempotente (las reglas quedan exactamente las de aquí). Las reglas se escriben una vez, en el formato de siempre;
# cada proveedor las traduce (Hetzner: firewall por etiquetas; Vultr: firewall group, una regla por rango). maquinas.sh lo corre ANTES de crear máquinas.
#   firewall.sh reglas-app [cloudflare|todos]   imprime las reglas (JSON) — «todos» solo para el ensayo, que no tiene Cloudflare delante
#   firewall.sh aplicar ENTORNO                 crea o actualiza los firewalls tolatino-ENTORNO-{app,base,replica[,almacen]} (PROVEEDOR y su llave)
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=proveedor.sh
. "$DIR/proveedor.sh"

# Los rangos de Cloudflare: los del día SOLO si llegan los dos completos (IPv4 e IPv6, cada uno con lo mínimo que publica: ≥ 10 y ≥ 5); una lista a
# medias nunca reemplaza a la entera (quitaría, por ejemplo, todo IPv6). Si no, los del repo, que también tienen que estar completos; si no, error.
RANGOS_MIN_V4=10; RANGOS_MIN_V6=5
_completos() { [ "$(printf '%s\n' "$1" | grep -cE '^[0-9.]+/[0-9]+$')" -ge "$RANGOS_MIN_V4" ] && [ "$(printf '%s\n' "$1" | grep -cE '^[0-9a-f:]+:[0-9a-f:]*/[0-9]+$')" -ge "$RANGOS_MIN_V6" ]; }
rangos() {
  local v4 v6 r
  v4=$(curl -fsS -m 15 https://www.cloudflare.com/ips-v4 2>/dev/null | grep -E '^[0-9.]+/[0-9]+$' || true)
  v6=$(curl -fsS -m 15 https://www.cloudflare.com/ips-v6 2>/dev/null | grep -E '^[0-9a-f:]+:[0-9a-f:]*/[0-9]+$' || true)
  r=$(printf '%s\n%s\n' "$v4" "$v6" | grep -v '^$' || true)
  if ! _completos "$r"; then
    echo "! los rangos de Cloudflare no llegaron completos: se usan los del repo (infra/comun/cloudflare-rangos.txt)" >&2
    r=$(grep -E '^[0-9a-f:.]+/[0-9]+$' "$DIR/../../infra/comun/cloudflare-rangos.txt" || true)
    _completos "$r" || { echo "✗ los rangos de Cloudflare del repo tampoco están completos: el firewall no se cambia" >&2; return 1; }
  fi
  echo "$r"
}
reglas_app() { # reglas_app cloudflare|todos [IP_EXTRA/32]
  local fuentes
  if [ "$1" = todos ]; then fuentes='["0.0.0.0/0","::/0"]'
  else fuentes=$(rangos) || return 1; fuentes=$(printf '%s\n' "$fuentes" | python3 -c 'import json,sys; print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))'); fi
  python3 - "$fuentes" <<'PY'
import json, sys
f = json.loads(sys.argv[1])
r = [{"direction": "in", "protocol": "tcp", "port": p, "source_ips": f, "description": "web solo desde Cloudflare" if len(f) > 2 else "web (ensayo)"} for p in ("80", "443")]
r.append({"direction": "in", "protocol": "icmp", "source_ips": ["0.0.0.0/0", "::/0"], "description": "diagnóstico"})
print(json.dumps(r))
PY
}

case "${1:-}" in
  reglas-app) reglas_app "${2:-cloudflare}" ;;
  aplicar)
    E="${2:?entorno}"; modo=cloudflare; [ "$E" = ensayo ] && modo=todos
    proveedor_elegir "$E"
    roles="app base replica"; [ "$E" = ensayo ] && roles="$roles almacen"
    for rol in $roles; do
      reglas='[]'; if [ "$rol" = app ]; then reglas=$(reglas_app "$modo") || { echo "✗ firewall tolatino-$E-app: sin reglas completas no se cambia" >&2; exit 1; }; fi
      # El almacén del ensayo deja entrar al S3 SOLO desde quien corre el ensayo (para bajar el sobre de recuperación, como haría con el de verdad).
      [ "$rol" = almacen ] && [ -n "${ENSAYO_IP_GUION:-}" ] && reglas=$(printf '[{"direction":"in","protocol":"tcp","port":"3443","source_ips":["%s/32"]}]' "$ENSAYO_IP_GUION")
      id=$(firewall_de "tolatino-$E-$rol") || { echo "✗ no se pudo leer los firewalls del proveedor" >&2; exit 1; }
      if [ -n "$id" ] && [ "$id" != 0 ]; then firewall_reglas "$id" "$reglas" || exit 1; else firewall_crear "tolatino-$E-$rol" "$E" "$rol" "$reglas" >/dev/null || exit 1; fi
      echo "✓ firewall tolatino-$E-$rol ($PROVEEDOR, $(printf '%s' "$reglas" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))') reglas)"
    done ;;
  *) echo "uso: firewall.sh reglas-app [cloudflare|todos] | aplicar ENTORNO" >&2; exit 2 ;;
esac
