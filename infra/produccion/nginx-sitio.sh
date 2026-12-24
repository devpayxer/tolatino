#!/bin/bash
# 24 dic · El nginx de la máquina de la app de producción (y del ensayo): poner el sitio del commit, o parar el despliegue y dejar la última buena.
#   · Cada versión es una carpeta entera, /etc/nginx/tolatino-sitio/<commit>.<al azar>: el sitio y lo que incluye (cloudflare.conf, ssl.conf, el certificado
#     y su llave). Lo que nginx lee es UN enlace, sites-enabled/tolatino, que cambia de golpe (rename): un corte a mitad deja la de antes o la nueva,
#     nunca una mezcla. Aparte solo queda tolatino-activo.conf (el color que sirve), que es del azul/verde y no viaja con la copia buena.
#   · La versión se prueba con «nginx -t» ANTES de tocar el enlace, y otra vez puesta. «buena» apunta a la última que pasó y que nginx de verdad cargó.
#   · Si algo falla: vuelve la buena (la primera vez, sin buena, el sitio que había o el provisional de /estado/), se comprueba y se devuelve 1 con el
#     motivo en NGINX_MOTIVO; deploy.sh para ahí, antes de migrar y de cambiar de color.
# Lo carga deploy.sh con «source», antes de azulverde.sh (que recarga con nginx_aplicar). Usa log, envval, upstream_asegurar y las variables de
# entorno.conf. Las carpetas se cambian solo en la prueba (pruebas/infra/despliegue-nginx.test.sh). Guardianes produccionSeArreglaSola (7) y registroSinDatos.
NGINX_DIR=${NGINX_DIR:-/etc/nginx}
NGINX_PID=${NGINX_PID:-/run/nginx.pid}
ORIGEN_DIR=${ORIGEN_DIR:-/etc/tolatino}
ESTADO_DIR=${ESTADO_DIR:-/var/www/estado}
NGINX_VERSIONES="$NGINX_DIR/tolatino-sitio"
NGINX_ENLACE="$NGINX_DIR/sites-enabled/tolatino"
NGINX_BUENA="$NGINX_VERSIONES/buena"
NGINX_MOTIVO=""; NGINX_DICE=""

# enlazar DESTINO ENLACE: el cambio es un rename. El enlace a medias vive en tolatino-sitio/ (en sites-enabled/ nginx lo leería).
enlazar() { ln -sfn "$1" "$NGINX_VERSIONES/.enlace" && mv -Tf "$NGINX_VERSIONES/.enlace" "$2"; }

# nginx_dice LARGO: lo último que dijo nginx, en una línea y sin la hora, el proceso ni la carpeta al azar: el mismo fallo da el mismo texto en cada intento,
# y por eso es una sola fila y un solo aviso (infra/comun/registro.sh).
nginx_dice() { local t; t=$(tr '\n' ' ' <<< "$NGINX_DICE" | sed -E -e 's#[0-9/]+ [0-9:]+ (\[[a-z]+\]) [0-9]+\#[0-9]+:#\1#g' -e "s#(/tolatino-sitio/[0-9a-f]+)\.[A-Za-z0-9]{8}/#\1/#g" -e 's# +$##'); echo "${t:0:$1}"; }

# nginx_aplicar: prueba lo que hay puesto y lo carga. Recargar solo manda una señal: se espera a ver obreros nuevos, porque si nginx no puede cargar la
# configuración sigue con la de antes y no lo dice (y medio segundo más: los viejos dejan de atender 0,1 s después de nacer los nuevos).
# Nunca reinicia un nginx que está sirviendo; si estaba parado, lo arranca.
nginx_obreros() { pgrep -P "$(cat "$NGINX_PID" 2>/dev/null || echo 0)" 2>/dev/null || true; }
nginx_aplicar() {
  local antes
  NGINX_DICE=$(nginx -t -q 2>&1) || { NGINX_DICE="nginx -t: $NGINX_DICE"; log "$NGINX_DICE"; return 1; }
  if ! systemctl is-active --quiet nginx; then
    systemctl start nginx && return 0
    NGINX_DICE="nginx estaba parado y no arrancó"; log "$NGINX_DICE"; return 1
  fi
  antes=$(nginx_obreros)
  if systemctl reload nginx; then
    for _ in $(seq 1 50); do [ -n "$(nginx_obreros | grep -vxF -e "$antes")" ] && { sleep 0.5; return 0; }; sleep 0.2; done
  fi
  NGINX_DICE="nginx no cargó la configuración al recargar (sigue con la que tenía)"; log "$NGINX_DICE"; return 1
}

# El sitio provisional: solo /estado/, hasta que exista el completo. No registra peticiones.
nginx_provisional() {
  local f="$NGINX_DIR/sites-available/tolatino-estado"
  mkdir -p "$NGINX_VERSIONES" && chmod 700 "$NGINX_VERSIONES" || return 1
  cat > "$NGINX_VERSIONES/.estado" <<CONF || return 1
server {
    listen 80 default_server;
    access_log off;
    error_log /var/log/nginx/error.log emerg;
    location /estado/ { alias $ESTADO_DIR/; add_header Cache-Control "no-store"; }
    location / { return 503; }
}
CONF
  mv -f "$NGINX_VERSIONES/.estado" "$f" || return 1
  rm -f "$NGINX_ENLACE" "$NGINX_DIR/sites-enabled/default"
  enlazar "$f" "$NGINX_DIR/sites-enabled/tolatino-estado" && nginx_aplicar && return 0
  NGINX_MOTIVO="nginx: el sitio provisional de /estado/ no arranca · $(nginx_dice 300)"; NGINX_MOTIVO=${NGINX_MOTIVO//$'\n'/ }; return 1
}

# La IP real del vecino: los rangos de Cloudflare publicados (los dos, enteros) o, si no se pudieron bajar, los del repo.
nginx_cloudflare() {
  local v4 v6
  [ "${DETRAS_DE_CLOUDFLARE:-0}" = 1 ] || { : > "$1"; return; }
  { v4=$(curl -fsS -m 10 https://www.cloudflare.com/ips-v4 2>/dev/null) && v6=$(curl -fsS -m 10 https://www.cloudflare.com/ips-v6 2>/dev/null) \
    && grep -qE '^[0-9.]+/[0-9]+$' <<< "$v4" && grep -qE '^[0-9a-f:]+/[0-9]+$' <<< "$v6"; } \
    || { v4=$(cat "$REPO/infra/comun/cloudflare-rangos.txt") || return 1; v6=""; }
  { printf '%s\n%s\n' "$v4" "$v6" | grep -E '^[0-9a-f:.]+/[0-9]+$' | sed 's/^/set_real_ip_from /; s/$/;/'; } > "$1" && echo "real_ip_header CF-Connecting-IP;" >> "$1"
}

# El certificado de origen: la llave nace aquí (nunca sale) y la solicitud se publica en /estado/csr.txt; el certificado llega sellado (ORIGEN_CERT) y
# solo entra si es de esa llave. Uno nuevo ya vencido no entra; el que ya se sirve y vence no frena el despliegue (lo vigila certificado-vencido.md):
# el de la copia buena o, la primera vez, el que servía el esquema de antes ($ORIGEN_DIR/origen.crt).
# Que deje de llegar para el despliegue. Quitarlo a propósito se escribe: TOLATINO_SIN_HTTPS_DE_ORIGEN=1 en entorno.conf (va en un commit, con su OK).
nginx_certificado() {
  local v="$1" llave="$ORIGEN_DIR/origen.key" b64 servido="$NGINX_BUENA/origen.crt"
  if [ ! -s "$llave" ] && [ -s "$NGINX_BUENA/origen.key" ]; then
    install -m 0600 "$NGINX_BUENA/origen.key" "$llave.nueva" && mv -f "$llave.nueva" "$llave" || { NGINX_MOTIVO="certificado de origen: falta la llave y no se pudo recuperar de la última buena"; return 1; }
  fi
  if [ ! -s "$llave" ] && [ -n "${TOLATINO_DOMINIO:-}" ]; then
    ( umask 077; openssl req -new -newkey rsa:2048 -nodes -keyout "$llave.nueva" -subj "/CN=$TOLATINO_DOMINIO" -out "$ESTADO_DIR/csr.txt" 2>/dev/null ) \
      && mv -f "$llave.nueva" "$llave" || log "certificado de origen: no se pudo crear la llave"
    chmod 644 "$ESTADO_DIR/csr.txt" 2>/dev/null || true
  fi
  if [ "${TOLATINO_SIN_HTTPS_DE_ORIGEN:-0}" = 1 ]; then log "certificado de origen: quitado a propósito (TOLATINO_SIN_HTTPS_DE_ORIGEN=1)"; : > "$v/ssl.conf"; return; fi
  b64=$(envval ORIGEN_CERT || true)
  if [ -z "$b64" ]; then
    [ ! -s "$NGINX_BUENA/ssl.conf" ] || { NGINX_MOTIVO="certificado de origen: ya no llega (ORIGEN_CERT vacío) y el sitio que sirve lo usa; si es a propósito, TOLATINO_SIN_HTTPS_DE_ORIGEN=1 en entorno.conf"; return 1; }
    : > "$v/ssl.conf"; return
  fi
  if ! printf '%s' "$b64" | base64 -d > "$v/origen.crt" 2>/dev/null || ! openssl x509 -in "$v/origen.crt" -noout 2>/dev/null \
    || [ "$(openssl x509 -in "$v/origen.crt" -noout -pubkey 2>/dev/null)" != "$(openssl pkey -in "$llave" -pubout 2>/dev/null)" ]; then
    NGINX_MOTIVO="certificado de origen: ORIGEN_CERT no es un certificado de la llave de esta máquina (firmar de nuevo la solicitud de /estado/csr.txt)"; return 1
  fi
  if ! openssl x509 -in "$v/origen.crt" -noout -checkend 0 >/dev/null 2>&1; then
    [ -e "$NGINX_BUENA/sitio.conf" ] || servido="$ORIGEN_DIR/origen.crt"
    cmp -s "$v/origen.crt" "$servido" || { NGINX_MOTIVO="certificado de origen: el que llegó ya está vencido"; return 1; }
    log "certificado de origen: VENCIDO, y sigue siendo el que se sirve"
  fi
  install -m 0600 "$llave" "$v/origen.key" \
    && printf 'listen 443 ssl http2;\nlisten [::]:443 ssl http2;\nssl_certificate %s;\nssl_certificate_key %s;\nssl_protocols TLSv1.2 TLSv1.3;\n' "$v/origen.crt" "$v/origen.key" > "$v/ssl.conf"
}

# nginx_armar CARPETA: la versión entera, sin tocar nada de lo que nginx lee.
nginx_armar() {
  local v="$1"
  nginx_cloudflare "$v/cloudflare.conf" || return 1
  nginx_certificado "$v" || return 1
  sed -e "s|__DOMINIO__|${TOLATINO_DOMINIO:-_}|" -e "s|__RED_APP__|$RED_APP|g" -e "s|__RED_BASE__|$RED_BASE|g" -e "s|__RED_RED__|$RED_RED|g" \
      -e "s|__RED_REPLICA__|$RED_REPLICA|g" -e "s|__RED_ALMACEN__|${RED_ALMACEN:-127.0.0.1}|g" \
      -e "s#include /etc/nginx/tolatino-\(cloudflare\|ssl\)\.conf;#include $v/\1.conf;#" "$REPO/infra/produccion/nginx-produccion.conf" > "$v/sitio.conf" || return 1
  [ "$(grep -cE "^ *include $v/(cloudflare|ssl)\.conf;" "$v/sitio.conf")" = 2 ] || { NGINX_MOTIVO="nginx-produccion.conf no incluye cloudflare y ssl una vez cada uno"; return 1; }
  sync "$v"/* "$v"
}

# nginx_probar CARPETA|ARCHIVO: «nginx -t» de la configuración principal con ESTE sitio en vez de sites-enabled/, sin poner nada.
nginx_probar() {
  local p="$NGINX_DIR/tolatino-prueba.conf" r=0 s="$1"
  [ ! -d "$s" ] || s="$s/sitio.conf"
  sed "s#include [^;]*sites-enabled/\*[^;]*;#include $s;#" "$NGINX_DIR/nginx.conf" > "$p" || return 1
  if grep -qF "include $s;" "$p"; then NGINX_DICE=$(nginx -t -q -c "$p" 2>&1) || r=1
  else NGINX_DICE="nginx.conf no incluye sites-enabled/*"; r=1; fi
  rm -f "$p"; return "$r"
}

# nginx_volver ANTES CAMBIADO: deja puesta la última buena, probada ANTES de ponerla; si ella no pasa y la que estaba puesta sí, se queda la puesta (sin
# buena, lo que había; sin nada, el provisional). Después comprueba que nginx podría reiniciarse.
nginx_volver() {
  local antes="$1" cambiado="$2" b="$1" motivo="$NGINX_MOTIVO"
  if [ -s "$NGINX_BUENA/sitio.conf" ]; then
    b="$(readlink -f "$NGINX_BUENA")/sitio.conf"
    if ! nginx_probar "$b" && [ -n "$antes" ] && [ "$antes" != "$b" ] && motivo="$motivo · la última buena no pasa «nginx -t» ($(nginx_dice 200))" && nginx_probar "$antes"; then
      motivo="$motivo: se queda la que está puesta"; b="$antes"
    fi
    NGINX_MOTIVO="$motivo"
  fi
  if [ -n "$b" ] && [ -e "$b" ]; then [ "$(readlink "$NGINX_ENLACE" 2>/dev/null)" = "$b" ] || { enlazar "$b" "$NGINX_ENLACE" && cambiado=1; }
  else nginx_provisional && cambiado=0; NGINX_MOTIVO="$motivo"; fi
  if ! NGINX_DICE=$(nginx -t -q 2>&1); then
    NGINX_MOTIVO="$NGINX_MOTIVO · Y LO QUE QUEDA PUESTO TAMPOCO PASA «nginx -t»: nginx sigue con lo que tiene en memoria, NO reiniciar la máquina ($(nginx_dice 200))"; return
  fi
  if [ "$cambiado" = 1 ] || ! systemctl is-active --quiet nginx; then
    nginx_aplicar || { NGINX_MOTIVO="$NGINX_MOTIVO · lo que queda puesto pasa «nginx -t», pero no se cargó: $(nginx_dice 200)"; return; }
  fi
  NGINX_MOTIVO="$NGINX_MOTIVO · sigue la configuración de antes, comprobada"
}

# nginx_sitio: 0 = el sitio del commit está puesto y cargado; 1 = no, y queda la última buena.
nginx_sitio() {
  local v antes d cambiado=0
  NGINX_MOTIVO=""; NGINX_DICE=""
  antes=$(readlink "$NGINX_ENLACE" 2>/dev/null || true)
  mkdir -p "$NGINX_VERSIONES" && chmod 700 "$NGINX_VERSIONES"
  # Las versiones que ya nadie usa (se quedan la puesta y la buena).
  for d in "$NGINX_VERSIONES"/*/; do
    d=${d%/}; [ -L "$d" ] || [ ! -d "$d" ] || [ "$antes" = "$d/sitio.conf" ] || [ "$(readlink "$NGINX_BUENA" 2>/dev/null)" = "$d" ] || rm -rf -- "$d"
  done
  v=$(mktemp -d "$NGINX_VERSIONES/$CORTO.XXXXXXXX") || v=""
  if [ -z "$v" ] || ! upstream_asegurar || ! nginx_armar "$v"; then NGINX_MOTIVO="${NGINX_MOTIVO:-nginx: no se pudo escribir la configuración del commit $CORTO}"
  elif ! nginx_probar "$v"; then NGINX_MOTIVO="nginx: la configuración del commit $CORTO no pasa «nginx -t» · $(nginx_dice 300)"
  else
    cambiado=1
    rm -f "$NGINX_DIR/sites-enabled/default" "$NGINX_DIR/sites-enabled/tolatino-estado"
    if enlazar "$v/sitio.conf" "$NGINX_ENLACE" && nginx_aplicar; then
      enlazar "$v" "$NGINX_BUENA" || log "nginx: no se pudo guardar la copia buena (sigue la anterior)"
      return 0
    fi
    NGINX_MOTIVO="nginx: la configuración del commit $CORTO no quedó puesta · $(nginx_dice 300)"
  fi
  nginx_volver "$antes" "$cambiado"
  NGINX_MOTIVO=${NGINX_MOTIVO//$'\n'/ }
  return 1
}
