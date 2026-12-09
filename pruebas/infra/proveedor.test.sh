#!/bin/bash
# 9 dic · Pruebas de la capa del proveedor de producción (scripts/produccion/proveedor.sh, vultr.sh, hetzner.sh, maquinas.sh, firewall.sh) y de lo que
# depende del proveedor en la máquina (infra/produccion/red-privada.sh, disco-base.sh), SIN llamar a ninguna API y sin tocar /etc ni discos: modo seco
# con el registro de cada llamada, curl/ip/lsblk/blkid/mkfs/mount de mentira y una carpeta temporal. Guardián proveedorProduccion.
#   · crear producción en Vultr: los firewalls con sus reglas ANTES de la primera máquina; cada máquina con SU firewall, la VPC, sus etiquetas, IPv4+IPv6,
#     sin respaldos pagados, el plan y la región; el user_data en base64 con el rol, el proveedor y el disco; el disco de 100 GB unido solo a la base;
#   · crear producción en Hetzner: los tipos que existen en Ashburn (cpx31 / cpx21) y la IP privada fija de cada rol;
#   · sin firewall no nace ninguna máquina; un proveedor desconocido no llama a nada;
#   · el ensayo borra SOLO lo suyo (etiqueta + nombre, nunca algo con la etiqueta de producción) y producción no se borra nunca;
#   · la llave de la API no va en la línea de comandos de curl ni sale por pantalla, y su archivo temporal se borra;
#   · la IP privada fija va a la interfaz de la VPC (por su MAC) y queda en una unidad de systemd; en Hetzner no se toca nada;
#   · el disco de la base: se elige el único disco en blanco del tamaño pedido que no es el de arranque; se formatea solo si está en blanco; con cero o
#     dos candidatos no se toca nada.
# Uso: bash pruebas/infra/proveedor.test.sh   → «N/N casos» y sale con 1 si alguno falla.
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bien=0; total=0
ok() { total=$((total + 1)); if eval "$2"; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1"; fi; }
unset VULTR_API_KEY HCLOUD_TOKEN PROVEEDOR VULTR_SECO HCLOUD_SECO VULTR_SECO_RESPUESTAS UBICACION ZONA TIPO_APP TIPO_BASE TIPO_REPLICA TIPO_ALMACEN DISCO_BASE_GB
M="$RAIZ/scripts/produccion/maquinas.sh"
# py ARCHIVO_REGISTRO CÓDIGO → corre el código con «r» = las llamadas [(método, ruta, cuerpo)]; sale 0 si «res» es verdadero.
py() { python3 - "$1" "$2" <<'PY'
import base64, json, re, sys
r = []
for l in open(sys.argv[1], encoding="utf-8"):
    m, ruta, cuerpo = (l.rstrip("\n").split(" ", 2) + ["", ""])[:3]
    r.append((m, ruta, cuerpo))
def cuerpo(c):
    try: return json.loads(c)
    except Exception: return {}
res = False
exec(sys.argv[2])
sys.exit(0 if res else 1)
PY
}

echo "Vultr · crear producción (seco):"
R1="$T/v1.txt"
PROVEEDOR_SECO_REGISTRO="$R1" VULTR_SECO=1 bash "$M" crear produccion > "$T/v1.out" 2>&1; rc1=$?
ok "termina bien y crea base, app y réplica en Vultr" '[ "$rc1" = 0 ] && [ "$(grep -c "^✓ \(base\|app\|replica\) (vultr" "$T/v1.out")" = 3 ]'
ok "los firewalls y sus reglas van ANTES de la primera máquina" 'py "$R1" "
i = [k for k, x in enumerate(r) if x[0] == \"POST\" and x[1] == \"/instances\"]
f = [k for k, x in enumerate(r) if x[0] == \"POST\" and x[1].startswith(\"/firewalls/\") and x[1].endswith(\"/rules\")]
res = bool(i) and bool(f) and max(f) < min(i)"'
ok "cada máquina nace con SU firewall, la VPC, sus etiquetas, IPv6, sin respaldos pagados, Ubuntu 24.04, ewr y su plan" 'py "$R1" "
plan = {\"app\": \"vhp-4c-8gb-amd\", \"base\": \"vhp-2c-4gb-amd\", \"replica\": \"vhp-2c-4gb-amd\"}
xs = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/instances\"]
roles = [next((t[13:] for t in b.get(\"tags\", []) if t.startswith(\"tolatino-rol-\")), \"\") for b in xs]
res = sorted(roles) == [\"app\", \"base\", \"replica\"] and all(
  b[\"firewall_group_id\"] == \"seco-fw-produccion-\" + rol and b[\"attach_vpc\"] == [\"seco-vpc\"] and \"tolatino\" in b[\"tags\"] and \"tolatino-entorno-produccion\" in b[\"tags\"]
  and b[\"enable_ipv6\"] is True and b[\"backups\"] == \"disabled\" and b[\"os_id\"] == 2284 and b[\"region\"] == \"ewr\" and b[\"plan\"] == plan[rol]
  and b[\"label\"].startswith(\"tolatino-produccion-\" + rol + \"-\") for b, rol in zip(xs, roles))"'
ok "el user_data va en base64 y es el cloud-init con el rol, el entorno, el proveedor y el disco (100 GB solo en la base), sin marcas sin llenar" 'py "$R1" "
xs = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/instances\"]
res = len(xs) == 3
for b in xs:
    rol = next(t[13:] for t in b[\"tags\"] if t.startswith(\"tolatino-rol-\"))
    ud = base64.b64decode(b[\"user_data\"], validate=True).decode()
    res = res and ud.startswith(\"#cloud-config\") and \"TOLATINO_ROL=\" + rol + \"\\n\" in ud and \"TOLATINO_ENTORNO=produccion\\n\" in ud and \"TOLATINO_PROVEEDOR=vultr\\n\" in ud \
      and (\"TOLATINO_DISCO_GB=100\\n\" if rol == \"base\" else \"TOLATINO_DISCO_GB=0\\n\") in ud and not re.search(r\"__[A-Z_]+__\", ud)"'
ok "el disco de la base: 100 GB NVMe en ewr, unido solo a la base y después de crearla" 'py "$R1" "
bl = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/blocks\"]
un = [k for k, x in enumerate(r) if x[0] == \"POST\" and x[1] == \"/blocks/seco-bloque/attach\"]
ins = [k for k, x in enumerate(r) if x[0] == \"POST\" and x[1] == \"/instances\"]
res = bl == [{\"region\": \"ewr\", \"size_gb\": 100, \"label\": \"tolatino-produccion-base-datos\", \"block_type\": \"high_perf\"}] and len(un) == 1 and ins[0] < un[0] < ins[1]"'
ok "la VPC es la subred del entorno (10.40.0.0/24) en ewr" 'py "$R1" "
res = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/vpcs\"] == [{\"region\": \"ewr\", \"description\": \"tolatino-produccion\", \"v4_subnet\": \"10.40.0.0\", \"v4_subnet_mask\": 24}]"'
ok "el firewall de la app: 80 y 443 solo desde los rangos de Cloudflare (IPv4 e IPv6) e ICMP; nada a 22; base y réplica sin reglas" 'py "$R1" "
ap = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/firewalls/seco-fw-produccion-app/rules\"]
otras = [x for x in r if x[0] == \"POST\" and re.match(r\"/firewalls/seco-fw-produccion-(base|replica)/rules\", x[1])]
cf = [l.strip() for l in open(\"$RAIZ/infra/comun/cloudflare-rangos.txt\") if re.match(r\"^[0-9a-f:.]+/[0-9]+$\", l.strip())]
web = {(a[\"port\"], a[\"subnet\"] + \"/\" + str(a[\"subnet_size\"])) for a in ap if a[\"protocol\"] == \"tcp\"}
res = not otras and {p for p, _ in web} == {\"80\", \"443\"} and all(\"0.0.0.0/0\" != s and \"::/0\" != s for _, s in web) and len(web) >= 2 * 15 \
  and any(a[\"protocol\"] == \"icmp\" for a in ap) and not any(a.get(\"port\") == \"22\" for a in ap)"'

echo "Hetzner · crear producción (seco):"
R2="$T/h1.txt"
PROVEEDOR=hetzner PROVEEDOR_SECO_REGISTRO="$R2" HCLOUD_SECO=1 bash "$M" crear produccion > "$T/h1.out" 2>&1; rc2=$?
ok "termina bien con los tipos que existen en Ashburn (cpx31 la app, cpx21 lo demás)" '[ "$rc2" = 0 ] && py "$R2" "
xs = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/servers\"]
res = sorted((b[\"labels\"][\"tolatino-rol\"], b[\"server_type\"], b[\"location\"]) for b in xs) == [(\"app\", \"cpx31\", \"ash\"), (\"base\", \"cpx21\", \"ash\"), (\"replica\", \"cpx21\", \"ash\")]"'
ok "cada máquina se une a la red con la IP fija de su rol y su cloud-init dice hetzner" 'py "$R2" "
ips = [cuerpo(x[2]).get(\"ip\") for x in r if x[1].endswith(\"/actions/attach_to_network\")]
uds = [cuerpo(x[2])[\"user_data\"] for x in r if x[0] == \"POST\" and x[1] == \"/servers\"]
res = ips == [\"10.40.0.2\", \"10.40.0.3\", \"10.40.0.4\"] and all(\"TOLATINO_PROVEEDOR=hetzner\\n\" in u for u in uds)"'
ok "el ensayo en Hetzner sigue en Falkenstein con cx33 / cx23" 'PROVEEDOR=hetzner PROVEEDOR_SECO_REGISTRO="$T/h2.txt" HCLOUD_SECO=1 bash "$M" crear ensayo >/dev/null 2>&1 && py "$T/h2.txt" "
xs = [cuerpo(x[2]) for x in r if x[0] == \"POST\" and x[1] == \"/servers\"]
res = len(xs) == 4 and all(b[\"location\"] == \"fsn1\" and b[\"server_type\"] == (\"cx33\" if b[\"labels\"][\"tolatino-rol\"] == \"app\" else \"cx23\") for b in xs)"'

echo "sin firewall no nace nada · proveedor desconocido:"
echo '{"GET /firewalls": {"firewall_groups": [], "meta": {"links": {"next": ""}}}}' > "$T/sinfw.json"
VULTR_SECO_RESPUESTAS="$T/sinfw.json" PROVEEDOR_SECO_REGISTRO="$T/v3.txt" VULTR_SECO=1 bash "$M" crear produccion >/dev/null 2>&1; rc3=$?
ok "Vultr: si el firewall de su rol no existe, la máquina no se crea (y maquinas.sh falla)" '[ "$rc3" != 0 ] && ! grep -q "^POST /instances " "$T/v3.txt"'
PROVEEDOR=otro PROVEEDOR_SECO_REGISTRO="$T/v4.txt" VULTR_SECO=1 HCLOUD_SECO=1 bash "$M" crear produccion >/dev/null 2>&1; rc4=$?
ok "PROVEEDOR desconocido: sale con error y no llama a nada" '[ "$rc4" != 0 ] && [ ! -s "$T/v4.txt" ]'
ok "sin PROVEEDOR, producción va a Vultr (el de infra/produccion/entorno.conf)" 'grep -q "^PROVEEDOR_PREDETERMINADO=vultr$" "$RAIZ/infra/produccion/entorno.conf" && grep -q "(vultr, vhp-4c-8gb-amd, ewr)" "$T/v1.out"'

echo "el ensayo borra solo lo suyo:"
cat > "$T/cuenta.json" <<'EOF'
{"GET /instances": {"instances": [
   {"id": "i-ens", "label": "tolatino-ensayo-app-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-rol-app"]},
   {"id": "i-prod", "label": "tolatino-produccion-app-1", "tags": ["tolatino", "tolatino-entorno-produccion", "tolatino-rol-app"]},
   {"id": "i-nombre", "label": "tolatino-produccion-base-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-rol-base"]},
   {"id": "i-mixta", "label": "tolatino-ensayo-replica-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-entorno-produccion"]},
   {"id": "i-ajena", "label": "tolatino-ensayo-otra", "tags": []}], "meta": {"links": {"next": ""}}},
 "GET /instances/i-ens": {"instance": {"id": "i-ens", "label": "tolatino-ensayo-app-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-rol-app"]}},
 "GET /instances/i-prod": {"instance": {"id": "i-prod", "label": "tolatino-produccion-app-1", "tags": ["tolatino", "tolatino-entorno-produccion", "tolatino-rol-app"]}},
 "GET /instances/i-nombre": {"instance": {"id": "i-nombre", "label": "tolatino-produccion-base-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-rol-base"]}},
 "GET /instances/i-mixta": {"instance": {"id": "i-mixta", "label": "tolatino-ensayo-replica-1", "tags": ["tolatino", "tolatino-entorno-ensayo", "tolatino-entorno-produccion"]}},
 "GET /instances/i-ajena": {"instance": {"id": "i-ajena", "label": "tolatino-ensayo-otra", "tags": []}},
 "GET /blocks": {"blocks": [{"id": "b-ens", "label": "tolatino-ensayo-base-datos"}, {"id": "b-prod", "label": "tolatino-produccion-base-datos"}], "meta": {"links": {"next": ""}}},
 "GET /vpcs": {"vpcs": [{"id": "v-ens", "description": "tolatino-ensayo"}, {"id": "v-prod", "description": "tolatino-produccion"}], "meta": {"links": {"next": ""}}}}
EOF
borrar() { # borrar PROVEEDOR ENTORNO REGISTRO
  ( export PROVEEDOR="$1" VULTR_SECO=1 HCLOUD_SECO=1 VULTR_SECO_RESPUESTAS="$T/cuenta.json" PROVEEDOR_SECO_REGISTRO="$3"; : > "$3"
    # shellcheck source=../../scripts/produccion/proveedor.sh
    . "$RAIZ/scripts/produccion/proveedor.sh"; proveedor_elegir ensayo && entorno_borrar "$2" ) >/dev/null 2>&1
}
borrar vultr ensayo "$T/b1.txt"; rcb1=$?
ok "Vultr: borra la máquina, el disco, los firewalls y la VPC del ensayo, y NADA más (ni producción, ni etiqueta sin nombre, ni etiqueta mixta)" '[ "$rcb1" = 0 ] && py "$T/b1.txt" "
d = sorted(x[1] for x in r if x[0] == \"DELETE\")
res = d == sorted([\"/instances/i-ens\", \"/blocks/b-ens\", \"/vpcs/v-ens\"] + [\"/firewalls/seco-fw-ensayo-\" + x for x in (\"app\", \"base\", \"replica\", \"almacen\")])"'
ok "Vultr: cada máquina se vuelve a leer justo antes de borrarla" 'py "$T/b1.txt" "
k = [i for i, x in enumerate(r) if x[0] == \"DELETE\" and x[1] == \"/instances/i-ens\"]
res = len(k) == 1 and r[k[0] - 1][:2] == (\"GET\", \"/instances/i-ens\")"'
borrar vultr produccion "$T/b2.txt"; rcb2=$?
ok "Vultr: producción no se borra nunca (sale con error, ninguna llamada)" '[ "$rcb2" != 0 ] && ! grep -q "^DELETE" "$T/b2.txt"'
borrar hetzner produccion "$T/b3.txt"; rcb3=$?
ok "Hetzner: producción no se borra nunca" '[ "$rcb3" != 0 ] && ! grep -q "^DELETE" "$T/b3.txt"'
( export VULTR_SECO=1 VULTR_SECO_RESPUESTAS="$T/cuenta.json" PROVEEDOR_SECO_REGISTRO="$T/b4.txt"; : > "$T/b4.txt"
  # shellcheck source=../../scripts/produccion/vultr.sh
  . "$RAIZ/scripts/produccion/vultr.sh"; servidor_borrar i-ajena; servidor_borrar i-prod ensayo ) >/dev/null 2>&1
ok "Vultr: servidor_borrar no borra una máquina sin la etiqueta tolatino, ni una de producción pedida como del ensayo" '! grep -q "^DELETE" "$T/b4.txt"'

echo "la llave de la API:"
mkdir -p "$T/bin"
cat > "$T/bin/curl" <<'EOF'
#!/bin/bash
printf '%s\n' "$*" >> "$CURL_ARGS"
prev=""; for a in "$@"; do [ "$prev" = -H ] && case "$a" in @*) cat "${a#@}" >> "$CURL_CAB"; echo "${a#@}" >> "$CURL_ARCH" ;; esac; prev="$a"; done
printf '{"instances":[],"meta":{"links":{"next":""}}}\n200'
EOF
chmod +x "$T/bin/curl"
LLAVE="valor-de-mentira-para-la-prueba-0123456789"
for p in vultr hetzner; do
  ( export PATH="$T/bin:$PATH" CURL_ARGS="$T/args-$p" CURL_CAB="$T/cab-$p" CURL_ARCH="$T/arch-$p" VULTR_API_KEY="$LLAVE" HCLOUD_TOKEN="$LLAVE"
    # shellcheck source=/dev/null
    . "$RAIZ/scripts/produccion/$p.sh"
    if [ "$p" = vultr ]; then vapi GET /instances; else hapi GET /servers; fi ) > "$T/sal-$p" 2>&1
  ok "$p: la llave va solo por la cabecera desde un archivo (nunca en la línea de curl ni por pantalla) y el archivo se borra" \
    '[ -s "$T/cab-'$p'" ] && grep -qx "Authorization: Bearer $LLAVE" "$T/cab-'$p'" && ! grep -q "$LLAVE" "$T/args-'$p'" "$T/sal-'$p'" && [ ! -e "$(cat "$T/arch-'$p'")" ]'
done

echo "la IP privada fija (red-privada.sh):"
mkdir -p "$T/net/eth0" "$T/net/enp8s0" "$T/unid" "$T/bin2"
echo "56:00:00:00:00:01" > "$T/net/eth0/address"; echo "5A:00:00:00:00:02" > "$T/net/enp8s0/address"
echo '{"interfaces":[{"mac":"56:00:00:00:00:01","network-type":"public"},{"mac":"5a:00:00:00:00:02","network-type":"private","ipv4":{"address":"10.40.0.7","netmask":"255.255.255.0"}}]}' > "$T/meta.json"
printf '#!/bin/bash\ncat "$RED_METADATOS_ARCHIVO"\n' > "$T/bin2/curl"
printf '#!/bin/bash\necho "ip $*" >> "$ESC_LOG"\n' > "$T/bin2/ip"
printf '#!/bin/bash\necho "systemctl $*" >> "$ESC_LOG"\n' > "$T/bin2/systemctl"
chmod +x "$T/bin2/"*
red() { ( export PATH="$T/bin2:$PATH" RED_METADATOS_ARCHIVO="$T/meta.json" RED_METADATOS=x RED_SYS="$T/net" RED_UNIDADES="$T/unid" ESC_LOG="$T/red-$1.log"
  : > "$ESC_LOG"; bash "$RAIZ/infra/produccion/red-privada.sh" "$1" produccion base ) >/dev/null 2>&1; }
red vultr; rcr=$?
ok "Vultr: la IP fija de la base (10.40.0.2/24) va a la interfaz de la VPC, buscada por su MAC, y queda en una unidad de systemd" \
  '[ "$rcr" = 0 ] && grep -qx "ip addr replace 10.40.0.2/24 dev enp8s0" "$T/red-vultr.log" && grep -q "ip addr replace 10.40.0.2/24 dev enp8s0" "$T/unid/tolatino-red-privada.service" && grep -q "enable tolatino-red-privada.service" "$T/red-vultr.log"'
red hetzner; ok "Hetzner: no se toca la red (la IP fija la da la red al unir la máquina)" '[ ! -s "$T/red-hetzner.log" ]'

echo "el disco de la base (disco-base.sh):"
mkdir -p "$T/bin3"
cat > "$T/bin3/lsblk" <<'EOF'
#!/bin/bash
case "$*" in
  "-nro PKNAME /dev/vda1") echo vda ;;
  "-dnbo NAME,SIZE,TYPE") cat "$ESC/discos" ;;
  "-nro NAME /dev/"*) d=${!#}; d=${d##*/}; echo "$d"; cat "$ESC/hijos-$d" 2>/dev/null ;;
  "-nro MOUNTPOINT /dev/"*) d=${!#}; d=${d##*/}; echo; cat "$ESC/mnt-$d" 2>/dev/null ;;
esac
EOF
cat > "$T/bin3/blkid" <<'EOF'
#!/bin/bash
d=${!#}; d=${d##*/}; [ -f "$ESC/fs-$d" ] || exit 2
case "$*" in "-s UUID -o value"*) echo "uuid-$d" ;; esac
EOF
printf '#!/bin/bash\necho /dev/vda1\n' > "$T/bin3/findmnt"
printf '#!/bin/bash\necho "mkfs $*" >> "$ESC/log"; d=${!#}; touch "$ESC/fs-${d##*/}"\n' > "$T/bin3/mkfs.ext4"
printf '#!/bin/bash\necho "mount $*" >> "$ESC/log"; touch "$ESC/montado"\n' > "$T/bin3/mount"
printf '#!/bin/bash\n[ -f "$ESC/montado" ]\n' > "$T/bin3/mountpoint"
chmod +x "$T/bin3/"*
disco() { # disco ESCENARIO GB  (líneas de «discos» en $T/d-ESCENARIO/discos)
  ( export PATH="$T/bin3:$PATH" ESC="$T/d-$1" DISCO_PUNTO="$T/d-$1/punto" DISCO_FSTAB="$T/d-$1/fstab"; touch "$ESC/log"
    bash "$RAIZ/infra/produccion/disco-base.sh" "$2" vultr ) >/dev/null 2>&1
}
G100=107374182400
mkdir -p "$T/d-nuevo" "$T/d-solo" "$T/d-datos" "$T/d-dos" "$T/d-cero"
for e in nuevo solo datos dos cero; do printf 'vda %s disk\nsr0 1073741824 rom\n' "$G100" > "$T/d-$e/discos"; echo vda1 > "$T/d-$e/hijos-vda"; echo / > "$T/d-$e/mnt-vda"; done
echo "vdb $G100 disk" >> "$T/d-nuevo/discos"; echo "vdb $G100 disk" >> "$T/d-datos/discos"; touch "$T/d-datos/fs-vdb"
printf 'vdb %s disk\nvdc %s disk\n' "$G100" "$G100" >> "$T/d-dos/discos"
disco nuevo 100; rcd1=$?
ok "un disco nuevo en blanco (vdb, 100 GB): se formatea ESE, va al fstab por UUID y se monta; el de arranque (vda, también de 100 GB) no se toca" \
  '[ "$rcd1" = 0 ] && grep -qx "mkfs -q -L tolatino-datos /dev/vdb" "$T/d-nuevo/log" && ! grep -q vda "$T/d-nuevo/log" && grep -q "^UUID=uuid-vdb $T/d-nuevo/punto ext4 " "$T/d-nuevo/fstab"'
disco datos 100; rcd2=$?
ok "un disco que vuelve con sus datos (reconstruir): NO se formatea, solo se monta" '[ "$rcd2" = 0 ] && ! grep -q mkfs "$T/d-datos/log" && grep -q "^mount" "$T/d-datos/log"'
disco solo 100; rcd3=$?
ok "sin el disco todavía: sale con 1 y no formatea nada (la base no arranca en el de arranque)" '[ "$rcd3" = 1 ] && ! grep -q mkfs "$T/d-solo/log"'
disco dos 100; rcd4=$?
ok "dos discos que podrían serlo: no se toca ninguno" '[ "$rcd4" = 1 ] && [ ! -s "$T/d-dos/log" ]'
disco cero 0; rcd5=$?
ok "sin disco pedido (0 GB): sale con 0 sin tocar nada" '[ "$rcd5" = 0 ] && [ ! -s "$T/d-cero/log" ]'

echo "$bien/$total casos"
[ "$bien" = "$total" ]
