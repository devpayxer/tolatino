#!/bin/bash
# 9o · Crear y reconstruir las máquinas de un entorno por la API del proveedor (fase9-apertura.md §3.2; nadie entra a mano: emergencia = reconstruir con
# el mismo cloud-init). Nunca imprime la llave. El proveedor (Vultr en producción; Hetzner el otro camino) lo elige scripts/produccion/proveedor.sh.
#   maquinas.sh crear ENTORNO              firewalls + red privada + base (con su disco) + app + réplica (+ almacen en el ensayo), cada una con su IP
#                                          privada fija; los firewalls van ANTES que cualquier máquina (cada una nace detrás del suyo)
#   maquinas.sh reconstruir ENTORNO ROL    borra la máquina perdida y crea otra igual con TOLATINO_RECONSTRUIR=1 (espera su sobre de recuperación;
#                                          scripts/produccion/reconstruir.sh se lo da). Imprime la IP pública nueva (Cloudflare se apunta con cloudflare.sh)
#   maquinas.sh ips ENTORNO                las IP públicas de cada rol (para el guion; nunca van al repo)
# Variables: PROVEEDOR (vultr | hetzner; si falta, el de infra/<entorno>/entorno.conf) · VULTR_API_KEY o HCLOUD_TOKEN · UBICACION, ZONA, TIPO_APP,
#            TIPO_BASE, TIPO_REPLICA, TIPO_ALMACEN (si faltan, los del proveedor: Vultr ewr con vhp-4c-8gb-amd / vhp-2c-4gb-amd; Hetzner ash con cpx31 /
#            cpx21, o fsn1 con cx33 / cx23 en el ensayo) · DISCO_BASE_GB (producción 100, el ensayo 10) · RAMA (la del entorno).
set -euo pipefail
DIR=$(cd "$(dirname "$0")" && pwd)
acc="${1:?crear | reconstruir | ips}"; E="${2:?entorno}"
case "$E" in ensayo|produccion) ;; *) echo "entorno: ensayo | produccion (el sandbox se reconstruye con su propio cloud-init: infra/pruebas/cloud-init.yml)" >&2; exit 2 ;; esac
# shellcheck source=proveedor.sh
. "$DIR/proveedor.sh"
proveedor_elegir "$E"
# shellcheck source=/dev/null
. "$DIR/../../infra/$E/entorno.conf"
UBICACION=${UBICACION:-$(ubicacion_pred "$E")}
ZONA=${ZONA:-$(zona_pred "$E")}
RAMA=${RAMA:-$TOLATINO_RAMA}
DISCO_BASE_GB=${DISCO_BASE_GB:-$([ "$E" = produccion ] && echo 100 || echo 10)}
tipo() { case "$1" in app) echo "${TIPO_APP:-$(tipo_pred app "$UBICACION")}" ;; base) echo "${TIPO_BASE:-$(tipo_pred base "$UBICACION")}" ;; replica) echo "${TIPO_REPLICA:-$(tipo_pred replica "$UBICACION")}" ;; almacen) echo "${TIPO_ALMACEN:-$(tipo_pred almacen "$UBICACION")}" ;; esac; }
ip_de() { case "$1" in app) echo "$RED_APP" ;; base) echo "$RED_BASE" ;; replica) echo "$RED_REPLICA" ;; almacen) echo "${RED_ALMACEN:?}" ;; esac; }

una() { # una ROL RECONSTRUIR RED → id
  local rol="$1" vol="" gb=0
  # El disco de la base: si ya existe (la máquina se perdió pero su disco no), se vuelve a montar con los datos; si no, se crea.
  if [ "$rol" = base ] && [ "$DISCO_BASE_GB" -gt 0 ]; then
    gb=$DISCO_BASE_GB
    vol=$(volumen_de "tolatino-$E-base-datos"); [ -n "$vol" ] || vol=$(volumen_crear "tolatino-$E-base-datos" "$DISCO_BASE_GB" "$UBICACION")
  fi
  [ -n "$3" ] || { echo "✗ falta la red privada tolatino-$E (maquinas.sh crear $E)" >&2; return 1; }
  servidor_crear "tolatino-$E-$rol-$(date +%m%d%H%M)" "$(tipo "$rol")" "$UBICACION" "$rol" "$E" "$RAMA" "$2" "$vol" "$3" "$(ip_de "$rol")" "$gb"
}

case "$acc" in
  crear)
    bash "$DIR/firewall.sh" aplicar "$E"
    red=$(red_de "tolatino-$E"); [ -n "$red" ] || red=$(red_crear "tolatino-$E" "$RED_RED" "$ZONA" "$UBICACION")
    roles="base app replica"; [ "$E" = ensayo ] && roles="almacen $roles"
    for rol in $roles; do
      [ -z "$(servidor_de "$E" "$rol")" ] || { echo "· $rol ya existe"; continue; }
      id=$(una "$rol" 0 "$red"); echo "✓ $rol ($PROVEEDOR, $(tipo "$rol"), $UBICACION): id $id"
    done ;;
  reconstruir)
    R="${3:?rol}"
    bash "$DIR/firewall.sh" aplicar "$E"
    red=$(red_de "tolatino-$E")
    for id in $(servidor_de "$E" "$R"); do servidor_borrar "$id" "$E"; echo "· la máquina perdida ($R, id $id) se borró"; done
    [ "${VULTR_SECO:-0}${HCLOUD_SECO:-0}" != 00 ] || sleep 10
    id=$(una "$R" 1 "$red"); echo "✓ $R reconstruida ($PROVEEDOR): id $id · IP $(ip_publica "$id") · espera su sobre de recuperación (reconstruir.sh)" ;;
  ips)
    for rol in app base replica almacen; do for id in $(servidor_de "$E" "$rol"); do echo "$rol $(ip_publica "$id")"; done; done ;;
  *) echo "acción desconocida" >&2; exit 2 ;;
esac
