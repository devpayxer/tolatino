#!/bin/bash
# 9o · La API de Hetzner Cloud: el proveedor del sandbox y el SEGUNDO camino de producción (9 dic: producción va en Vultr, scripts/produccion/vultr.sh;
# el ensayo puede correr en cualquiera de los dos para compararlos). Cumple el contrato de scripts/produccion/proveedor.sh (quien lo carga) y deja hapi
# y jq_ para el rescate del sandbox (.github/workflows/sandbox-rescate.yml). El token NUNCA en la línea de comandos, en un archivo ni en el registro: va por la
# entrada de curl (printf, que es del shell, | curl -H @-).
#   HCLOUD_TOKEN       el token del proyecto (ensayo: el del proyecto de pruebas; producción: HCLOUD_TOKEN_PRODUCCION, Paquete 9-3)
#   HCLOUD_SECO=1      no llama a la API: imprime lo que haría (para revisar el guion sin gastar)
HAPI=${HAPI:-https://api.hetzner.cloud/v1}

# hapi MÉTODO RUTA [JSON] → el cuerpo de la respuesta (sale con error si la API contesta 4xx/5xx)
hapi() {
  local m="$1" r="$2" d="${3:-}" out
  if [ "${HCLOUD_SECO:-0}" = 1 ]; then
    echo "[seco] $m $r ${d:0:300}" >&2; [ -z "${PROVEEDOR_SECO_REGISTRO:-}" ] || printf '%s %s %s\n' "$m" "$r" "$d" >> "$PROVEEDOR_SECO_REGISTRO"
    echo '{"servers":[],"networks":[],"firewalls":[{"id":0,"name":"seco"}],"volumes":[],"server":{"id":0,"public_net":{"ipv4":{"ip":"0.0.0.0"}}},"network":{"id":0},"firewall":{"id":0},"volume":{"id":0},"action":{"id":0,"status":"success"}}'; return 0
  fi
  [ -n "${HCLOUD_TOKEN:-}" ] || { echo "✗ falta HCLOUD_TOKEN" >&2; return 1; }
  out=$(printf 'Authorization: Bearer %s\n' "$HCLOUD_TOKEN" | curl -sS -m 60 -X "$m" -H @- -H 'Content-Type: application/json' ${d:+--data "$d"} -w '\n%{http_code}' "$HAPI$r") \
    || { echo "✗ API $m $r: no contestó" >&2; return 1; }
  local code=${out##*$'\n'}; out=${out%$'\n'*}
  if [ "${code:0:1}" != 2 ]; then echo "✗ API $m $r → $code: $(printf '%s' "$out" | head -c 300)" >&2; return 1; fi
  printf '%s' "$out"
}
jq_() { python3 -c "import json,sys; d=json.load(sys.stdin); print(eval(sys.argv[1], {'d': d}))" "$1"; }

# Lo de omisión: el ensayo en Falkenstein (cx*); producción en Ashburn, donde los cx* NO existen: cpx31 (4 vCPU, 8 GB) la app y cpx21 (3 vCPU, 4 GB) lo demás.
ubicacion_pred() { [ "$1" = ensayo ] && echo fsn1 || echo ash; }
zona_pred() { [ "$1" = ensayo ] && echo eu-central || echo us-east; }
tipo_pred() { # tipo_pred ROL UBICACION
  case "$2" in ash|hil) [ "$1" = app ] && echo cpx31 || echo cpx21 ;; *) [ "$1" = app ] && echo cx33 || echo cx23 ;; esac
}

red_de() { hapi GET "/networks?name=$1" | jq_ "(d['networks'][0]['id'] if d['networks'] else '')"; }
red_crear() { # red_crear NOMBRE SUBRED_24 ZONA UBICACION → id (la red es el /16 de la subred)
  local s="$2"; local rango="${s%.*.*}.0.0/16"
  hapi POST /networks "$(printf '{"name":"%s","ip_range":"%s","subnets":[{"type":"cloud","network_zone":"%s","ip_range":"%s"}],"labels":{"tolatino":"si"}}' "$1" "$rango" "$3" "$s")" | jq_ "d['network']['id']"
}
firewall_de() { hapi GET "/firewalls?name=$1" | jq_ "(d['firewalls'][0]['id'] if d['firewalls'] else '')"; }
# servidor_crear NOMBRE TIPO UBICACION ROL ENTORNO RAMA RECONSTRUIR VOLUMEN RED IP DISCO_GB → id. Etiquetas tolatino-entorno / tolatino-rol: el firewall
# de su rol (que tiene que existir ANTES: si no, no se crea) se le aplica por ellas al nacer. El disco de la base va DESDE el nacimiento (cloud-init lo monta en /var/lib/tolatino).
servidor_crear() {
  local ud vol="${8:-}" red="${9:-}" ip="${10:-}" fw id
  fw=$(firewall_de "tolatino-$5-$4") || return 1; [ -n "$fw" ] || { echo "✗ sin el firewall tolatino-$5-$4: la máquina no nace sin él (firewall.sh aplicar $5)" >&2; return 1; }
  ud=$(cloud_init "$4" "$5" "$6" "$7" hetzner "${11:-0}" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')
  id=$(hapi POST /servers "$(printf '{"name":"%s","server_type":"%s","location":"%s","image":"ubuntu-24.04","user_data":%s,"labels":{"tolatino-entorno":"%s","tolatino-rol":"%s"},"public_net":{"enable_ipv4":true,"enable_ipv6":true},"start_after_create":true%s}' \
    "$1" "$2" "$3" "$ud" "$5" "$4" "${vol:+,\"volumes\":[$vol],\"automount\":false}")" | jq_ "d['server']['id']") || return 1
  # Una máquina fuera de la red privada no se queda (la próxima vuelta diría «ya existe»): se borra y crear se vuelve a correr.
  if [ -n "$red" ] && ! red_unir "$id" "$red" "$ip"; then
    echo "✗ $1 no quedó en la red privada: la máquina se borra (volver a correr maquinas.sh)" >&2
    servidor_borrar "$id" "$5" || echo "✗ y NO se pudo borrar la máquina $id ($1): borrarla en la consola de Hetzner (se paga)" >&2
    return 1
  fi
  echo "$id"
}
red_unir() { hapi POST "/servers/$1/actions/attach_to_network" "$(printf '{"network":%s,"ip":"%s"}' "$2" "$3")" >/dev/null; } # red_unir SERVIDOR RED IP
ip_publica() { hapi GET "/servers/$1" | jq_ "d['server']['public_net']['ipv4']['ip']"; }
servidores_de() { hapi GET "/servers?label_selector=tolatino-entorno%3D$1" | jq_ "' '.join(str(s['id']) for s in d['servers'])"; } # ids del entorno
servidor_de() { hapi GET "/servers?label_selector=tolatino-entorno%3D$1,tolatino-rol%3D$2" | jq_ "' '.join(str(s['id']) for s in d['servers'])"; }
servidor_borrar() { # servidor_borrar ID ENTORNO (obligatorio): se vuelve a leer la máquina y solo se borra si su etiqueta es de ese entorno
  [ -n "${2:-}" ] || { echo "✗ servidor_borrar $1: falta el entorno; no se borra nada" >&2; return 1; }
  hapi GET "/servers/$1" | python3 -c 'import json,sys; l=(json.load(sys.stdin).get("server") or {}).get("labels") or {}; sys.exit(0 if l.get("tolatino-entorno") == sys.argv[1] else 1)' "$2" \
    || { echo "✗ la máquina $1 no es de tolatino-$2: no se borra" >&2; return 1; }
  hapi DELETE "/servers/$1" >/dev/null
}
volumen_crear() { # volumen_crear NOMBRE GB UBICACION → id (formateado ext4; cloud-init lo monta en /var/lib/tolatino)
  hapi POST /volumes "$(printf '{"name":"%s","size":%s,"location":"%s","format":"ext4","labels":{"tolatino":"si"}}' "$1" "$2" "$3")" | jq_ "d['volume']['id']"
}
volumen_de() { hapi GET "/volumes?name=$1" | jq_ "(d['volumes'][0]['id'] if d['volumes'] else '')"; }
# firewall_crear NOMBRE ENTORNO ROL REGLAS_JSON → id (se aplica por etiquetas a las máquinas de ese rol y entorno; sin reglas = nada entra)
firewall_crear() {
  hapi POST /firewalls "$(printf '{"name":"%s","rules":%s,"apply_to":[{"type":"label_selector","label_selector":{"selector":"tolatino-entorno=%s,tolatino-rol=%s"}}],"labels":{"tolatino":"si"}}' "$1" "$4" "$2" "$3")" | jq_ "d['firewall']['id']"
}
firewall_reglas() { hapi POST "/firewalls/$1/actions/set_rules" "$(printf '{"rules":%s}' "$2")" >/dev/null; }
# Lo de un entorno que se borra al terminar (solo el ensayo, en el proyecto de PRUEBAS: otro token, nunca el de producción): máquinas, discos,
# firewalls y red con su nombre.
# Si una lista no se puede leer o un borrado falla, sale con 1 (lo que queda se paga), nunca con 0 «porque no vio nada».
entorno_borrar() {
  local e="$1" id ids l=""
  [ "$e" = ensayo ] || { echo "✗ solo el ensayo se borra entero (nunca $e)" >&2; return 1; }
  ids=$(servidores_de "$e") || { echo "✗ no se pudo leer las máquinas del ensayo: no se sabe qué quedó" >&2; return 1; }
  for id in $ids; do servidor_borrar "$id" "$e" || l=1; done
  [ "${HCLOUD_SECO:-0}" = 1 ] || sleep 10
  ids=$(hapi GET "/volumes?label_selector=tolatino%3Dsi" | jq_ "' '.join(str(v['id']) for v in d['volumes'] if v['name'].startswith('tolatino-$e-'))") || { l=1; ids=""; }
  for id in $ids; do hapi DELETE "/volumes/$id" >/dev/null || l=1; done
  ids=$(hapi GET "/firewalls?label_selector=tolatino%3Dsi" | jq_ "' '.join(str(f['id']) for f in d['firewalls'] if f['name'].startswith('tolatino-$e-'))") || { l=1; ids=""; }
  for id in $ids; do hapi DELETE "/firewalls/$id" >/dev/null || l=1; done
  ids=$(hapi GET "/networks?label_selector=tolatino%3Dsi" | jq_ "' '.join(str(n['id']) for n in d['networks'] if n['name'] == 'tolatino-$e')") || { l=1; ids=""; }
  for id in $ids; do hapi DELETE "/networks/$id" >/dev/null || l=1; done
  [ -z "$l" ] || { echo "✗ quedó algo del ensayo sin borrar (o no se pudo leer)" >&2; return 1; }
}
