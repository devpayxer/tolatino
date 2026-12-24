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
#            cpx21, o fsn1 con cx33 / cx23 en el ensayo) · DISCO_BASE_GB (producción 100, el ensayo 10) · RAMA (la del entorno)
#            · OK_IDENTIDADES (producción, obligatoria: los correos que pueden dar el OK, separados por espacio; va a rol.conf).
# Una llamada a la API que FALLA nunca se lee como «no existe»: cada lectura se comprueba aparte (si no, se crearía un disco vacío para la base, una
# máquina repetida, o la perdida quedaría sin borrar). inherit_errexit: set -e también dentro de $( ).
set -euo pipefail
shopt -s inherit_errexit
DIR=$(cd "$(dirname "$0")" && pwd)
acc="${1:?crear | reconstruir | ips}"; E="${2:?entorno}"
case "$E" in ensayo|produccion) ;; *) echo "entorno: ensayo | produccion (el sandbox se reconstruye con su propio cloud-init: infra/pruebas/cloud-init.yml)" >&2; exit 2 ;; esac
# Seguridad · S-49 · Una máquina de producción nace sabiendo quién puede dar el OK; sin eso no desplegaría nada: mejor no crearla.
if [ "$E" = produccion ] && [ "$acc" != ips ] && [ -z "${OK_IDENTIDADES:-}" ]; then echo "✗ falta OK_IDENTIDADES (los correos que pueden dar el OK de producción)" >&2; exit 2; fi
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
  # El disco de la base: si ya existe (la máquina se perdió pero su disco no), se vuelve a montar con los datos; si no, se crea. Si la lista de discos
  # no se pudo leer, no se crea nada (un disco nuevo y vacío dejaría la base sin sus datos).
  if [ "$rol" = base ] && [ "$DISCO_BASE_GB" -gt 0 ]; then
    gb=$DISCO_BASE_GB
    vol=$(volumen_de "tolatino-$E-base-datos") || { echo "✗ no se pudo leer los discos del proveedor: no se crea ni se reconstruye la base a ciegas" >&2; return 1; }
    if [ -z "$vol" ]; then
      [ "$2" != 1 ] || echo "! reconstruir la base: su disco tolatino-$E-base-datos no aparece; se crea uno nuevo y la base vuelve del respaldo" >&2
      vol=$(volumen_crear "tolatino-$E-base-datos" "$DISCO_BASE_GB" "$UBICACION") && [ -n "$vol" ] || { echo "✗ no se pudo crear el disco de la base" >&2; return 1; }
    fi
  fi
  [ -n "$3" ] || { echo "✗ falta la red privada tolatino-$E (maquinas.sh crear $E)" >&2; return 1; }
  servidor_crear "tolatino-$E-$rol-$(date +%m%d%H%M)" "$(tipo "$rol")" "$UBICACION" "$rol" "$E" "$RAMA" "$2" "$vol" "$3" "$(ip_de "$rol")" "$gb"
}

case "$acc" in
  crear)
    bash "$DIR/firewall.sh" aplicar "$E"
    red=$(red_de "tolatino-$E") || { echo "✗ no se pudo leer las redes del proveedor" >&2; exit 1; }
    if [ -z "$red" ]; then red=$(red_crear "tolatino-$E" "$RED_RED" "$ZONA" "$UBICACION") && [ -n "$red" ] || { echo "✗ no se pudo crear la red privada" >&2; exit 1; }; fi
    roles="base app replica"; [ "$E" = ensayo ] && roles="almacen $roles"
    for rol in $roles; do
      hay=$(servidor_de "$E" "$rol") || { echo "✗ no se pudo leer las máquinas del proveedor: no se crea nada a ciegas" >&2; exit 1; }
      [ -z "$hay" ] || { echo "· $rol ya existe"; continue; }
      id=$(una "$rol" 0 "$red") || exit 1; echo "✓ $rol ($PROVEEDOR, $(tipo "$rol"), $UBICACION): id $id"
    done ;;
  reconstruir)
    R="${3:?rol}"
    # Un firewall que no se pudo actualizar (la API, los rangos de Cloudflare) no frena la reconstrucción: la máquina nace detrás del que ya existe
    # (servidor_crear no la crea si no existe ninguno).
    bash "$DIR/firewall.sh" aplicar "$E" || echo "! el firewall no se pudo actualizar: la máquina nace detrás del que ya existe" >&2
    red=$(red_de "tolatino-$E") || { echo "✗ no se pudo leer las redes del proveedor" >&2; exit 1; }
    [ -n "$red" ] || { echo "✗ no existe la red privada tolatino-$E: no se reconstruye" >&2; exit 1; }
    perdidas=$(servidor_de "$E" "$R") || { echo "✗ no se pudo leer las máquinas del proveedor: no se reconstruye a ciegas" >&2; exit 1; }
    for id in $perdidas; do servidor_borrar "$id" "$E" || { echo "✗ la máquina perdida ($R, id $id) no se pudo borrar: no se crea otra" >&2; exit 1; }; echo "· la máquina perdida ($R, id $id) se borró"; done
    [ "${VULTR_SECO:-0}${HCLOUD_SECO:-0}" != 00 ] || sleep 10
    id=$(una "$R" 1 "$red") || exit 1
    ip=$(ip_publica "$id") || ip="(no se pudo leer: maquinas.sh ips $E)"
    echo "✓ $R reconstruida ($PROVEEDOR): id $id · IP $ip · espera su sobre de recuperación (reconstruir.sh)" ;;
  ips)
    for rol in app base replica almacen; do
      ids=$(servidor_de "$E" "$rol") || { echo "✗ no se pudo leer las máquinas del proveedor" >&2; exit 1; }
      for id in $ids; do echo "$rol $(ip_publica "$id")"; done
    done ;;
  *) echo "acción desconocida" >&2; exit 2 ;;
esac
