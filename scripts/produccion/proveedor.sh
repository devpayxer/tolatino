#!/bin/bash
# 9o · El proveedor de las máquinas de producción y del ensayo (9 dic: producción en Vultr, región ewr, planes High Performance AMD; Hetzner queda como
# segundo camino para el ensayo que compara los dos). Lo cargan maquinas.sh, firewall.sh, reconstruir.sh y ensayo.sh; nadie carga hetzner.sh o vultr.sh
# directo (salvo el rescate del sandbox, que es Hetzner y usa hapi). Los dos archivos cumplen el MISMO contrato (guardián proveedorProduccion):
#   ubicacion_pred ENTORNO · zona_pred ENTORNO · tipo_pred ROL UBICACION      lo de omisión de cada proveedor (se cambia con UBICACION, ZONA, TIPO_*)
#   red_de NOMBRE · red_crear NOMBRE SUBRED_24 ZONA UBICACION                  la red privada (Hetzner: network; Vultr: VPC)
#   servidor_crear NOMBRE TIPO UBICACION ROL ENTORNO RAMA RECONSTRUIR VOLUMEN RED IP DISCO_GB → id
#                                                                              nace con su firewall ya puesto, su IP privada fija y el disco de la base
#   servidores_de ENTORNO · servidor_de ENTORNO ROL · servidor_borrar ID · ip_publica ID
#   volumen_crear NOMBRE GB UBICACION · volumen_de NOMBRE
#   firewall_de NOMBRE · firewall_crear NOMBRE ENTORNO ROL REGLAS · firewall_reglas ID REGLAS   (REGLAS: el JSON de firewall.sh, el mismo para los dos)
#   entorno_borrar ENTORNO                                                     SOLO el ensayo, y solo lo que lleva su etiqueta y su nombre
# La llave de la API NUNCA va en la línea de comandos ni al registro: cabecera desde un archivo temporal 0600 (curl -H @archivo).
#   PROVEEDOR=vultr|hetzner   si falta, el de infra/<entorno>/entorno.conf (PROVEEDOR_PREDETERMINADO; producción: vultr)
#   VULTR_API_KEY / HCLOUD_TOKEN   la llave del proveedor (secretos del entorno de GitHub «produccion» o «ensayo»; nunca en el repo ni en el chat)
#   VULTR_SECO=1 / HCLOUD_SECO=1   no llama a la API: imprime lo que haría (PROVEEDOR_SECO_REGISTRO=archivo guarda cada llamada entera, para las pruebas)
PROVEEDOR_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# proveedor_elegir ENTORNO: fija PROVEEDOR (variable o el de omisión del entorno) y carga su archivo. Cualquier otro nombre: error, nada se llama.
proveedor_elegir() {
  local e="$1" pred
  pred=$(sed -n 's/^PROVEEDOR_PREDETERMINADO=\([a-z]*\)$/\1/p' "$PROVEEDOR_DIR/../../infra/$e/entorno.conf" 2>/dev/null | head -1)
  PROVEEDOR=${PROVEEDOR:-${pred:-vultr}}
  case "$PROVEEDOR" in
    vultr) # shellcheck source=vultr.sh
      . "$PROVEEDOR_DIR/vultr.sh" ;;
    hetzner) # shellcheck source=hetzner.sh
      . "$PROVEEDOR_DIR/hetzner.sh" ;;
    *) echo "✗ PROVEEDOR: vultr | hetzner (no «$PROVEEDOR»)" >&2; return 2 ;;
  esac
  export PROVEEDOR
}

# La plantilla de cloud-init llena para un rol (user_data). El proveedor y el disco de la base van a /etc/tolatino/rol.conf: deploy.sh los usa para la
# red privada (infra/produccion/red-privada.sh) y para no arrancar la base sin su disco (infra/produccion/disco-base.sh).
# Seguridad · S-49 · OK_IDENTIDADES (del entorno de quien crea la máquina, nunca del repo): los correos que pueden dar el OK, separados por espacio. rol.conf
# lo carga bash: con cualquier otra letra va vacío, y una máquina de producción sin lista no despliega nada.
cloud_init() { # cloud_init ROL ENTORNO RAMA RECONSTRUIR PROVEEDOR DISCO_GB
  local ids="${OK_IDENTIDADES:-}"
  case "$ids" in *[!A-Za-z0-9.@_+\ -]*) echo "✗ OK_IDENTIDADES: solo correos separados por espacio; va vacío" >&2; ids="" ;; esac
  sed -e "s|__ROL__|$1|g" -e "s|__ENTORNO__|$2|g" -e "s|__RAMA__|$3|g" -e "s|__RECONSTRUIR__|$4|g" -e "s|__PROVEEDOR__|$5|g" -e "s|__DISCO_GB__|${6:-0}|g" -e "s|__OK_IDENTIDADES__|$ids|g" \
    "$PROVEEDOR_DIR/../../infra/produccion/cloud-init.yml"
}

# El registro del modo seco (las pruebas lo leen): una línea por llamada, con el cuerpo entero.
seco_anotar() { echo "[seco] $1 $2 ${3:0:300}" >&2; [ -z "${PROVEEDOR_SECO_REGISTRO:-}" ] || printf '%s %s %s\n' "$1" "$2" "$3" >> "$PROVEEDOR_SECO_REGISTRO"; }
