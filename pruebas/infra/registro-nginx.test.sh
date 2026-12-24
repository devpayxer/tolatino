#!/bin/bash
# 23 dic · Seguridad · S-75 · Lo que nginx deja escrito, con las configuraciones REALES del sandbox y de producción en un nginx de verdad: peticiones que salen
# bien y que fallan (la app caída, un archivo que no está, un cuerpo enorme) con una marca en lo que va detrás del «?», en el referer y en el código de un
# enlace; ningún archivo del registro la tiene, y la petición sí queda anotada. Con un control, para saber que la prueba mira donde es.
# nginx: el del sistema (el CI lo trae) o, si no está, la imagen nginx:alpine si ya está bajada; sin ninguno avisa y no corre. En el CI tiene que correr.
# NGINX_IMAGEN=<imagen ya bajada> la repite con esa versión.
# Uso: bash pruebas/infra/registro-nginx.test.sh   → «N/N casos».
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ" || exit 1
MODO=""; IMG=${NGINX_IMAGEN:-nginx:alpine}
if [ -z "${NGINX_IMAGEN:-}" ] && command -v nginx >/dev/null; then MODO=sistema
elif docker image inspect "$IMG" >/dev/null 2>&1; then MODO=imagen
elif [ "${CI:-}" = true ]; then echo "✗ registro: en el CI tiene que correr y falta nginx"; exit 1
else echo "· registro: nginx no está (no corrió)"; exit 0; fi
# La prueba no borra nada: la carpeta temporal se queda (unos KB) y cada arranque usa la suya, $D.
T=$(mktemp -d) && [ -d "$T" ] || { echo "✗ registro: sin carpeta temporal"; exit 1; }
chmod 755 "$T"; APP=""; CONT="tl-registro-$$"; V=0; D="$T"
. pruebas/infra/puertos-libres.sh; read -r PN PA PI PS PX < <(puertos_libres 5)
apagar() { if [ "$MODO" = imagen ]; then docker stop -t 2 "$CONT" >/dev/null 2>&1; elif [ -f "$T/nginx.pid" ]; then kill "$(cat "$T/nginx.pid")" 2>/dev/null; for _ in $(seq 1 50); do [ -f "$T/nginx.pid" ] || break; sleep 0.1; done; fi; }
trap 'apagar; [ -n "$APP" ] && kill "$APP" 2>/dev/null' EXIT
ng() { if [ "$MODO" = imagen ]; then docker run --rm --network host -v "$T:$T" --name "$CONT" "$@"; else shift; "$@"; fi; }
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; fi; }
printf 'geo $realip_remote_addr $tolatino_desde_cf {\n    default 1;\n}\n' > "$T/cloudflare.conf"; : > "$T/ssl.conf"
printf 'upstream tolatino_app {\n    server 127.0.0.1:%s;\n}\n' "$PA" > "$T/activo.conf"
cat > "$T/app.py" <<'EOF'
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header("Content-Length", "4"); self.end_headers(); self.wfile.write(b"hola")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
EOF
M=zzmarca75
# armar <conf> <control?>: el sitio de verdad con los puertos, los includes y las carpetas de la prueba; con «control», los formatos de fábrica.
armar() {
  V=$((V + 1)); D="$T/v$V"; mkdir -p "$D/log" "$D/tmp" || return 1; chmod 777 "$D/tmp"
  sed -e "s/listen 80 default_server;/listen 127.0.0.1:$PN;/" -e '/listen \[::\]:80 default_server;/d' -e "s/listen 127.0.0.1:3000;/listen 127.0.0.1:$PI;/" -e '/listen __RED_APP__:3000;/d' \
    -e "s/listen __RED_APP__:8099;/listen 127.0.0.1:$PS;/" -e "s/__DOMINIO__/_/" -e "s#__RED_RED__#127.0.0.0/8#g" -e "s/__RED_[A-Z]*__/127.0.0.1/g" \
    -e "s#127.0.0.1:3000#127.0.0.1:$PA#g" -e "s#127.0.0.1:\(8080\|3902\)#127.0.0.1:$PX#g" -e "s#/etc/nginx/tolatino-#$T/#" -e "s#/var/log/nginx/#$D/log/#" -e "s#/var/www/#$T/www/#" "$1" > "$T/sitio.conf"
  [ "${2:-}" = control ] && sed -i -e 's#\(access.log\) tolatino_acceso;#\1 combined;#' -e 's#error.log emerg;#error.log error;#' "$T/sitio.conf"
  cat > "$T/nginx.conf" <<EOF
pid $T/nginx.pid;
error_log $D/log/principal.log;
events {}
http {
  access_log $D/log/heredado.log;
  client_body_temp_path $D/tmp; proxy_temp_path $D/tmp; fastcgi_temp_path $D/tmp; uwsgi_temp_path $D/tmp; scgi_temp_path $D/tmp;
  include $T/sitio.conf;
}
EOF
  ng "$IMG" nginx -t -c "$T/nginx.conf" -p "$T" > "$T/t.log" 2>&1 || { tail -3 "$T/t.log"; return 1; }
  ng "$IMG" nginx -c "$T/nginx.conf" -p "$T" -g 'daemon off;' > "$T/salida.log" 2>&1 &
  for _ in $(seq 1 80); do curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$PN/zz-lista" && return 0; sleep 0.1; done; return 1
}
pide() { curl -s --noproxy '*' -o /dev/null -w '%{http_code}' -H "Referer: https://tolatino.com/mapa?cerca=$M" "$@"; }
U="http://127.0.0.1:$PN"
peticiones() {
  pide "$U/api/direcciones?q=$M&lat=40.95" >/dev/null           # la app caída: nginx anota el fallo
  pide "$U/teselas/16/$M.png" >/dev/null; pide "$U/medios/n/x.jpg?t=$M" >/dev/null; pide "$U/estado/no-esta?t=$M" >/dev/null
  pide -X POST -H 'Content-Length: 99999999' -d x "$U/entrar?volver=$M" >/dev/null
  python3 "$T/app.py" "$PA" & APP=$!
  for _ in $(seq 1 50); do curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$PA/" && break; sleep 0.1; done
  BUENA=$(pide "$U/buscar?q=$M"); pide "$U/envio/$M" >/dev/null; pide "$U/eventos/recibir/$M/x?y=1" >/dev/null; pide "$U/e/$M" >/dev/null; curl -s --noproxy '*' -o /dev/null -e "https://tolatino.com/envio/$M" "$U/eventos"
  for x in "/envio//$M" "//envio/$M" "/Envio/$M" "//teselas/16/$M.png" "/cuenta/boletos/$M" "/admin/eventos/boleto/$M" "/eventos/orden/$M/ayuda" "/api/pases/v1/passes/pass.com.zz/$M" "/api/pases/v1/devices/$M/registrations/pass.com.zz/$M" "/n/caf%C3%A9%20uno"; do pide --path-as-is "$U$x" >/dev/null; done
  for x in "/%65nvio/$M" "/envio%2F$M" "/envio%2f$M" "/%2565nvio/$M" "/x/../envio/$M" "/./envio/$M" "/envio\\$M"; do pide --path-as-is "$U$x" >/dev/null; done
  pide --request-target "http://tolatino.com/envio/$M" "$U/" >/dev/null
  for x in "//envio/$M" "/eventos//recibir/$M" "/api/pases/v1/passes/pass.com.zz/$M" "/%65nvio/$M"; do curl -s --noproxy '*' -o /dev/null -e "https://tolatino.com$x" "$U/eventos"; done
  pide "http://127.0.0.1:$PI/api/interno/x?t=$M" >/dev/null 2>&1
  kill "$APP" 2>/dev/null; wait "$APP" 2>/dev/null; APP=""
  sleep 0.3; apagar; sleep 0.5
}
marcas() { cat "$D"/log/*.log "$T/salida.log" | grep -c "$M"; }
for c in infra/pruebas/nginx-pruebas.conf infra/produccion/nginx-produccion.conf; do
  echo "el registro de nginx ($c, nginx: $MODO):"
  armar "$c" && r=si || r=no
  ok "nginx -t la acepta y arranca" "$r" si; [ "$r" = si ] || continue
  peticiones; A="$D/log/access.log"
  ok "la app contesta" "$BUENA" 200
  ok "la marca no está en ningún registro" "$(marcas)" 0
  ok "… ni el punto" "$(cat "$D"/log/*.log | grep -c '40\.95')" 0
  ok "la petición que falló queda anotada, con su ruta y su estado" "$(grep -cE '"GET /api/direcciones HTTP/1.1" 50[23] .*"https://tolatino.com/mapa" ' "$A")" 1
  ok "… y la que salió bien" "$(grep -c '"GET /buscar HTTP/1.1" 200 ' "$A")" 1
  ok "un enlace de un uso queda sin su código (la ruta y el referer)" "$(grep -c '"GET /envio/- HTTP' "$A"):$(grep -c '"GET /eventos/recibir/- HTTP' "$A"):$(grep -c '"GET /e/- HTTP' "$A"):$(grep -c '"https://tolatino.com/envio/-"' "$A")" "2:1:1:1"
  ok "una ruta que solo se parece no se toca" "$(grep -c '"GET /eventos HTTP' "$A"):$(grep -c '"GET /n/caf%C3%A9%20uno HTTP' "$A")" "5:1"
  ok "con más de una barra o en mayúsculas, igual" "$(grep -cE '"GET (/envio//|//envio/|/Envio/)- HTTP' "$A")" 3
  ok "los códigos de boleto y de orden, igual" "$(grep -cE '"GET (/cuenta/boletos|/admin/eventos/boleto|/eventos/orden)/- HTTP' "$A")" 3
  ok "los pases, sin su tipo ni su serie" "$(grep -cE '"GET /api/pases/v1/(passes|devices)/- HTTP' "$A")" 2
  ok "una ruta escrita de otra forma queda como «/-»" "$(grep -c '"GET /- HTTP' "$A")" 7
  ok "… y el referer igual" "$(grep -cE '"GET /eventos HTTP.*"(https://tolatino.com//envio/-|https://tolatino.com/eventos//recibir/-|https://tolatino.com/api/pases/v1/passes/-|-)" "curl' "$A")" 4
  ok "el mapa queda sin su cuadro" "$(grep -c '"GET /teselas/- HTTP' "$A")" 2
  armar "$c" control && peticiones
  ok "control: con los formatos de fábrica la marca sí sale, en los dos registros" "$([ "$(grep -c "$M" "$D/log/access.log")" -gt 3 ] && [ "$(grep -c "$M" "$D/log/error.log")" -gt 1 ] && echo si)" si
done
echo "$bien/$total casos"
[ "$bien" = "$total" ] && [ "$total" = 30 ]
