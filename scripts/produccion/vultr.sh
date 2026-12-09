#!/bin/bash
# 9o · La API de Vultr (v2): el proveedor de PRODUCCIÓN (9 dic: región ewr, New Jersey; planes High Performance AMD; la base en un volumen Block Storage
# aparte; los respaldos en Cloudflare R2, nunca los respaldos pagados de Vultr). Cumple el contrato de scripts/produccion/proveedor.sh (quien lo carga;
# el otro camino es hetzner.sh). Los ids de planes, región y sistema son los de la API pública del 9 dic (GET /v2/plans, /v2/regions, /v2/os).
#   VULTR_API_KEY   la llave de la API (secreto del entorno de GitHub «produccion» o «ensayo»). NUNCA en la línea de comandos ni al registro: va por
#                   una cabecera desde un archivo temporal 0600 (curl -H @archivo). Vultr la ata a una lista de IP permitidas (docs/PAQUETE-TERCEROS.md §11).
#   VULTR_SECO=1    no llama a la API: imprime lo que haría y contesta con respuestas de mentira (VULTR_SECO_RESPUESTAS=archivo.json las cambia por
#                   «MÉTODO /ruta» → respuesta; lo usan las pruebas, pruebas/infra/proveedor.test.sh)
# Diferencias con Hetzner que este archivo resuelve (y el guardián proveedorProduccion vigila):
#   · user_data va en base64; las máquinas se marcan con etiquetas (tags) y se buscan por ellas Y por su nombre (label);
#   · el firewall (firewall group) se pide AL CREAR la máquina (firewall_group_id): nace detrás de él, antes de que nada escuche; sin él no se crea;
#   · la VPC no deja elegir la IP privada: la máquina nace con la que Vultr le da y infra/produccion/red-privada.sh le pone además la fija del
#     entorno (RED_BASE, RED_APP…), que es la que usan deploy.sh, nginx y la base;
#   · el volumen de la base se une DESPUÉS de crear la máquina: infra/produccion/disco-base.sh lo espera, lo formatea solo si está en blanco y lo monta
#     en /var/lib/tolatino; deploy.sh no arranca la base sin él;
#   · no hay proyectos: el ensayo y producción pueden compartir cuenta, así que el ensayo SOLO borra lo que lleva su etiqueta y su nombre, lo vuelve a
#     comprobar antes de cada DELETE, y nunca algo con la etiqueta de producción.
VAPI=${VAPI:-https://api.vultr.com/v2}
VULTR_OS_UBUNTU=${VULTR_OS_UBUNTU:-2284}   # Ubuntu 24.04 LTS x64 (el mismo sistema que Hetzner ubuntu-24.04)

_vcabecera() { local f; f=$(mktemp); chmod 600 "$f"; printf 'Authorization: Bearer %s\n' "${VULTR_API_KEY:?falta VULTR_API_KEY}" > "$f"; echo "$f"; }
_vdormir() { [ "${VULTR_SECO:-0}" = 1 ] || sleep "$1"; }
# vapi MÉTODO RUTA [JSON] → el cuerpo de la respuesta ({} si no trae); sale con error si la API contesta 4xx/5xx o no contesta.
vapi() {
  local m="$1" r="$2" d="${3:-}" h out
  if [ "${VULTR_SECO:-0}" = 1 ]; then
    echo "[seco] $m $r ${d:0:300}" >&2; [ -z "${PROVEEDOR_SECO_REGISTRO:-}" ] || printf '%s %s %s\n' "$m" "$r" "$d" >> "$PROVEEDOR_SECO_REGISTRO"
    _vseco "$m" "$r"; return 0
  fi
  h=$(_vcabecera)
  out=$(curl -sS -m 60 -X "$m" -H @"$h" -H 'Content-Type: application/json' ${d:+--data "$d"} -w '\n%{http_code}' "$VAPI$r")
  rm -f "$h"
  local code=${out##*$'\n'}; out=${out%$'\n'*}
  if [ "${code:0:1}" != 2 ]; then echo "✗ API Vultr $m $r → $code: $(printf '%s' "$out" | head -c 300)" >&2; return 1; fi
  [ -n "$out" ] || out='{}'
  printf '%s' "$out"
}
jq_() { python3 -c "import json,sys; d=json.load(sys.stdin); print(eval(sys.argv[1], {'d': d}))" "$1"; }

# Las respuestas de mentira del modo seco: listas vacías, salvo los firewalls de cada rol (para que «crear» llegue hasta el final).
_vseco() {
  python3 - "$1" "$2" "${VULTR_SECO_RESPUESTAS:-}" <<'PY'
import json, sys
m, r, f = sys.argv[1], sys.argv[2], sys.argv[3]
ruta = r.split("?")[0]
if f:
    fx = json.load(open(f))
    if f"{m} {ruta}" in fx:
        print(json.dumps(fx[f"{m} {ruta}"])); sys.exit()
meta = {"meta": {"total": 0, "links": {"next": "", "prev": ""}}}
p = ruta.strip("/").split("/")
if m == "GET" and ruta == "/firewalls":
    print(json.dumps({"firewall_groups": [{"id": f"seco-fw-{e}-{x}", "description": f"tolatino-{e}-{x}"} for e in ("ensayo", "produccion") for x in ("app", "base", "replica", "almacen")], **meta}))
elif m == "GET" and len(p) == 1:
    print(json.dumps({p[0]: [], **meta}))
elif m == "GET" and p[0] == "firewalls" and p[-1] == "rules":
    print(json.dumps({"firewall_rules": [], **meta}))
elif m == "GET" and p[0] == "instances" and len(p) == 2:
    print(json.dumps({"instance": {"id": p[1], "main_ip": "0.0.0.0", "label": "", "tags": []}}))
elif m == "POST" and ruta == "/instances":
    print(json.dumps({"instance": {"id": "seco-instancia", "main_ip": "0.0.0.0"}}))
elif m == "POST" and ruta == "/vpcs":
    print(json.dumps({"vpc": {"id": "seco-vpc"}}))
elif m == "POST" and ruta == "/blocks":
    print(json.dumps({"block": {"id": "seco-bloque"}}))
elif m == "POST" and ruta == "/firewalls":
    print(json.dumps({"firewall_group": {"id": "seco-fw"}}))
else:
    print("{}")
PY
}

# vlista RUTA CLAVE → la lista entera (todas las páginas, por cursor) como JSON.
vlista() {
  local ruta="$1" clave="$2" cursor="" todo='[]' pag sep='?' _n
  case "$ruta" in *\?*) sep='&' ;; esac
  for _n in $(seq 1 100); do
    pag=$(vapi GET "$ruta${sep}per_page=500${cursor:+&cursor=$cursor}") || return 1
    todo=$(printf '%s' "$pag" | python3 -c 'import json,sys; t=json.loads(sys.argv[1]); d=json.load(sys.stdin); print(json.dumps(t + (d.get(sys.argv[2]) or [])))' "$todo" "$clave") || return 1
    cursor=$(printf '%s' "$pag" | python3 -c 'import json,sys,urllib.parse; d=json.load(sys.stdin); print(urllib.parse.quote(((d.get("meta") or {}).get("links") or {}).get("next") or "", safe=""))')
    [ -n "$cursor" ] || break
  done
  printf '%s' "$todo"
}
# _velegir JSON_LISTA EXPRESIÓN → los ids (separados por espacio) de los elementos «x» que cumplen la expresión de Python.
_velegir() { python3 -c 'import json,sys; print(" ".join(str(x["id"]) for x in json.loads(sys.argv[1]) if eval(sys.argv[2], {"x": x})))' "$1" "$2"; }

# Lo de omisión: New Jersey; la app en 4 vCPU / 8 GB ($48) y la base, la réplica y el almacén del ensayo en 2 vCPU / 4 GB ($24 cada una).
ubicacion_pred() { echo ewr; }
zona_pred() { echo ewr; }
tipo_pred() { [ "$1" = app ] && echo vhp-4c-8gb-amd || echo vhp-2c-4gb-amd; }

red_de() { local l; l=$(vlista /vpcs vpcs) || return 1; _velegir "$l" "x.get('description') == '$1'" | cut -d' ' -f1; }
red_crear() { # red_crear NOMBRE SUBRED_24 ZONA UBICACION → id (la VPC tiene la subred del entorno: 10.40.0.0/24 en producción)
  local s="${2%/*}" mask="${2#*/}"
  vapi POST /vpcs "$(printf '{"region":"%s","description":"%s","v4_subnet":"%s","v4_subnet_mask":%s}' "$4" "$1" "$s" "$mask")" | jq_ "d['vpc']['id']"
}
firewall_de() { local l; l=$(vlista /firewalls firewall_groups) || return 1; _velegir "$l" "x.get('description') == '$1'" | cut -d' ' -f1; }
# Las reglas de firewall.sh (formato de siempre: direction, protocol, port, source_ips) → las de Vultr (una por fuente: ip_type, subnet, subnet_size).
# El ICMP solo por IPv4 (es diagnóstico; el de IPv6 en Vultr está por confirmar en el ensayo).
_vreglas() {
  python3 -c '
import ipaddress, json, sys
out = []
for r in json.loads(sys.argv[1]):
    for s in r.get("source_ips", []):
        n = ipaddress.ip_network(s, strict=False); t = "v4" if n.version == 4 else "v6"
        if r["protocol"] == "icmp" and t == "v6": continue
        out.append({"ip_type": t, "protocol": r["protocol"], "subnet": str(n.network_address), "subnet_size": n.prefixlen, "port": str(r.get("port", "")), "notes": (r.get("description") or "")[:60]})
print(json.dumps(out))' "$1"
}
# firewall_reglas ID REGLAS → deja el grupo EXACTAMENTE con esas reglas: primero crea las que faltan, después quita las que sobran (nunca queda sin las
# que deben estar, ni un momento).
firewall_reglas() {
  local id="$1" quiero hay r
  quiero=$(_vreglas "$2"); hay=$(vlista "/firewalls/$id/rules" firewall_rules) || return 1
  for r in $(python3 -c '
import json, sys
k = lambda x: (x["ip_type"], x["protocol"], x["subnet"], int(x["subnet_size"]), str(x.get("port") or ""))
hay = {k(x) for x in json.loads(sys.argv[2])}
print(" ".join(str(i) for i, x in enumerate(json.loads(sys.argv[1])) if k(x) not in hay))' "$quiero" "$hay"); do
    vapi POST "/firewalls/$id/rules" "$(python3 -c 'import json,sys; x=json.loads(sys.argv[1])[int(sys.argv[2])]; x={k: v for k, v in x.items() if v != ""}; print(json.dumps(x))' "$quiero" "$r")" >/dev/null || return 1
  done
  for r in $(python3 -c '
import json, sys
k = lambda x: (x["ip_type"], x["protocol"], x["subnet"], int(x["subnet_size"]), str(x.get("port") or ""))
q = {k(x) for x in json.loads(sys.argv[1])}
print(" ".join(str(x["id"]) for x in json.loads(sys.argv[2]) if k(x) not in q))' "$quiero" "$hay"); do
    vapi DELETE "/firewalls/$id/rules/$r" >/dev/null || return 1
  done
}
# firewall_crear NOMBRE ENTORNO ROL REGLAS → id (sin reglas = nada entra de afuera; la red privada no pasa por él)
firewall_crear() {
  local id; id=$(vapi POST /firewalls "$(printf '{"description":"%s"}' "$1")" | jq_ "d['firewall_group']['id']") || return 1
  firewall_reglas "$id" "$4" || return 1
  echo "$id"
}

# servidor_crear NOMBRE TIPO UBICACION ROL ENTORNO RAMA RECONSTRUIR VOLUMEN RED IP DISCO_GB → id. Nace con su firewall (firewall_group_id), en la VPC
# del entorno, con IPv4 e IPv6 y sin los respaldos pagados de Vultr. La IP privada fija (IP) no la elige Vultr: la pone red-privada.sh adentro.
servidor_crear() {
  local vol="${8:-}" red="${9:-}" fw ud cuerpo id
  fw=$(firewall_de "tolatino-$5-$4"); [ -n "$fw" ] || { echo "✗ sin el firewall tolatino-$5-$4: la máquina no nace sin él (firewall.sh aplicar $5)" >&2; return 1; }
  [ -n "$red" ] || { echo "✗ sin la red privada tolatino-$5: la máquina no nace sin ella" >&2; return 1; }
  ud=$(cloud_init "$4" "$5" "$6" "$7" vultr "${11:-0}" | base64 -w0)
  cuerpo=$(python3 -c '
import json, sys
a = sys.argv
print(json.dumps({"region": a[3], "plan": a[2], "os_id": int(a[9]), "label": a[1], "hostname": a[1], "tags": ["tolatino", "tolatino-entorno-" + a[5], "tolatino-rol-" + a[4]],
  "user_data": a[6], "enable_ipv6": True, "attach_vpc": [a[7]], "firewall_group_id": a[8], "backups": "disabled", "activation_email": False}))' \
    "$1" "$2" "$3" "$4" "$5" "$ud" "$red" "$fw" "$VULTR_OS_UBUNTU")
  id=$(vapi POST /instances "$cuerpo" | jq_ "d['instance']['id']") || return 1
  [ -z "$vol" ] || volumen_unir "$vol" "$id" || { echo "✗ el disco $vol no se unió a $1 (la base no arranca sin él; reintentar: maquinas.sh reconstruir)" >&2; return 1; }
  echo "$id"
}
# volumen_unir VOLUMEN MÁQUINA: se reintenta mientras la máquina termina de nacer (Vultr no une un disco a una máquina que todavía se está creando).
volumen_unir() {
  local _n
  for _n in $(seq 1 30); do
    vapi POST "/blocks/$1/attach" "$(printf '{"instance_id":"%s","live":true}' "$2")" >/dev/null 2>&1 && return 0
    _vdormir 10
  done
  return 1
}
# La IP pública: Vultr la da unos segundos después de crear (antes dice 0.0.0.0).
ip_publica() {
  local ip _n
  for _n in $(seq 1 30); do
    ip=$(vapi GET "/instances/$1" | jq_ "d['instance']['main_ip']") || return 1
    { [ "$ip" != 0.0.0.0 ] || [ "${VULTR_SECO:-0}" = 1 ]; } && { echo "$ip"; return 0; }
    _vdormir 10
  done
  return 1
}
# Las máquinas de un entorno (y de un rol): por su etiqueta Y por su nombre.
servidores_de() { local l; l=$(vlista /instances instances) || return 1; _velegir "$l" "'tolatino-entorno-$1' in x.get('tags', []) and x.get('label', '').startswith('tolatino-$1-')"; }
servidor_de() { local l; l=$(vlista /instances instances) || return 1; _velegir "$l" "'tolatino-entorno-$1' in x.get('tags', []) and 'tolatino-rol-$2' in x.get('tags', []) and x.get('label', '').startswith('tolatino-$1-')"; }
# _vinstancia_es ID [ENTORNO]: se vuelve a leer la máquina justo antes de borrarla. Sin entorno: tiene que ser nuestra (etiqueta tolatino). Con
# entorno: su etiqueta y su nombre son de ese entorno, y nunca la etiqueta de producción si el entorno no es producción.
_vinstancia_es() {
  vapi GET "/instances/$1" | python3 -c '
import json, sys
i = json.load(sys.stdin).get("instance") or {}; e = sys.argv[1]; t = i.get("tags") or []
ok = "tolatino" in t and (not e or ("tolatino-entorno-" + e in t and (i.get("label") or "").startswith("tolatino-" + e + "-") and (e == "produccion" or "tolatino-entorno-produccion" not in t)))
sys.exit(0 if ok else 1)' "${2:-}"
}
servidor_borrar() { # servidor_borrar ID [ENTORNO]
  _vinstancia_es "$1" "${2:-}" || { echo "✗ la máquina $1 no es de tolatino${2:+-$2}: no se borra" >&2; return 1; }
  vapi DELETE "/instances/$1" >/dev/null
}
volumen_crear() { # volumen_crear NOMBRE GB UBICACION → id (NVMe; sin formato: disco-base.sh lo formatea en la máquina solo si está en blanco)
  vapi POST /blocks "$(printf '{"region":"%s","size_gb":%s,"label":"%s","block_type":"high_perf"}' "$3" "$2" "$1")" | jq_ "d['block']['id']"
}
volumen_de() { local l; l=$(vlista /blocks blocks) || return 1; _velegir "$l" "x.get('label') == '$1'" | cut -d' ' -f1; }

# Lo del ensayo que se borra al terminar: SOLO entorno «ensayo», y solo lo que lleva su etiqueta y su nombre (máquinas), o su nombre (discos, firewalls
# y la VPC, que en Vultr no llevan etiquetas). Cada máquina se vuelve a comprobar justo antes de borrarla.
entorno_borrar() {
  local e="$1" id l _n
  [ "$e" = ensayo ] || { echo "✗ solo el ensayo se borra entero (nunca $e)" >&2; return 1; }
  for id in $(servidores_de "$e"); do servidor_borrar "$id" "$e" || true; done
  for _n in 1 2 3 4 5 6; do   # los discos, firewalls y la VPC se sueltan unos segundos después de borrar las máquinas
    _vdormir 10; l=""
    for id in $(_velegir "$(vlista /blocks blocks)" "(x.get('label') or '').startswith('tolatino-$e-')"); do vapi DELETE "/blocks/$id" >/dev/null 2>&1 || l=1; done
    for id in $(_velegir "$(vlista /firewalls firewall_groups)" "(x.get('description') or '').startswith('tolatino-$e-')"); do vapi DELETE "/firewalls/$id" >/dev/null 2>&1 || l=1; done
    for id in $(_velegir "$(vlista /vpcs vpcs)" "(x.get('description') or '') == 'tolatino-$e'"); do vapi DELETE "/vpcs/$id" >/dev/null 2>&1 || l=1; done
    [ -n "$l" ] || return 0
  done
  return 1
}
