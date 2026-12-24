#!/bin/bash
# 3 dic · Paquete 8-0: el origen cifrado del sandbox (Cloudflare «Full (strict)»). Corre la función origen_https DE VERDAD (sacada de
# infra/pruebas/deploy.sh) con rutas de prueba y un certificado firmado por una autoridad de mentira (en el servidor lo firma Cloudflare Origin CA), y
# después la configuración REAL de nginx (infra/pruebas/nginx-pruebas.conf) en un nginx de verdad con el 443 encendido:
#   · sin certificado: nace la llave (600, una sola vez), la solicitud (CSR con el dominio, sin la llave) y el 443 queda apagado (solo el 80);
#   · un certificado de OTRA llave o vencido no se instala (aviso) y no enciende el 443; el bueno sí, y la llave no cambia al volver a correr;
#   · nginx: https contesta, la app recibe X-Forwarded-Proto https, HSTS solo por https (un día, sin preload ni subdominios), nada por http;
#   · la IP real: CF-Connecting-IP solo se cree si la conexión viene de un rango de Cloudflare (desde 127.0.0.1 no: nadie puede inventarse otra IP);
#   · el paso de nginx de deploy.sh: un 443 que nginx no acepta se apaga y no entra en la copia buena (un reinicio nunca deja el sandbox sin el 80).
# Guardián origenHttps. Uso: bash pruebas/infra/origen-https.test.sh → «N/N casos». nginx y openssl: los del sistema (el CI los trae).
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ" || exit 1
if ! command -v nginx >/dev/null || ! command -v openssl >/dev/null; then
  if [ "${CI:-}" = true ]; then echo "✗ origen-https: en el CI tiene que correr y falta nginx u openssl"; exit 1; fi
  echo "· origen-https: falta nginx u openssl (no corrió)"; exit 0
fi
T=$(mktemp -d); chmod 755 "$T"
APP=""
parar() { [ -f "$T/nginx.pid" ] && kill "$(cat "$T/nginx.pid")" 2>/dev/null; [ -n "$APP" ] && kill "$APP" 2>/dev/null; rm -rf "$T"; }
trap parar EXIT
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; fi; }

# La función de verdad, con sus rutas cambiadas a las de la prueba.
awk '/^ORIGEN_LLAVE=/{p=1} p{print} p&&/^}$/{exit}' infra/pruebas/deploy.sh > "$T/fn.sh"
[ -s "$T/fn.sh" ] || { echo "✗ no encontré origen_https en infra/pruebas/deploy.sh"; exit 1; }
REPO="$RAIZ"; ENV_FILE="$T/pruebas.env"; : > "$ENV_FILE"
AVISOS=""; log() { :; }; aviso() { AVISOS="$AVISOS · $*"; }
# shellcheck disable=SC1091
. "$T/fn.sh"
ORIGEN_LLAVE="$T/etc/origen.key"; ORIGEN_CERT_PEM="$T/etc/origen.crt"; ORIGEN_NGINX="$T/nginx"; ORIGEN_ESTADO="$T/estado"

echo "origen cifrado del sandbox (origen_https de deploy.sh):"
origen_https; r=$?
ok "sin certificado: termina bien" "$r" 0
ok "… la llave nace con permisos 600" "$(stat -c %a "$ORIGEN_LLAVE" 2>/dev/null)" 600
ok "… la solicitud dice el dominio del sandbox" "$(openssl req -in "$ORIGEN_ESTADO/csr.txt" -noout -subject 2>/dev/null | grep -c 'CN *= *pruebas.tolatino.com')" 1
ok "… y no lleva la llave" "$(grep -c PRIVATE "$ORIGEN_ESTADO/csr.txt")" 0
ok "… el 443 apagado (tolatino-ssl.conf vacío)" "$(wc -c < "$ORIGEN_NGINX/tolatino-ssl.conf")" 0
ok "… la IP real solo desde los rangos de Cloudflare" "$(grep -c '^set_real_ip_from ' "$ORIGEN_NGINX/tolatino-cloudflare.conf"):$(grep -c '^real_ip_header CF-Connecting-IP;$' "$ORIGEN_NGINX/tolatino-cloudflare.conf")" \
  "$(grep -cE '^[0-9a-f:.]+/[0-9]+$' infra/comun/cloudflare-rangos.txt):1"
# Seguridad · S-13 · El filtro de origen: el mapa sobre el par real de la conexión, cerrado por omisión, con los mismos rangos y la propia máquina.
ok "… el filtro de origen: solo los rangos de Cloudflare y la propia máquina, sobre el par real" "$(grep -c '^geo $realip_remote_addr $tolatino_desde_cf {$' "$ORIGEN_NGINX/tolatino-cloudflare.conf"):$(grep -cx '    default 0;' "$ORIGEN_NGINX/tolatino-cloudflare.conf"):$(grep -cE '^    [0-9a-f:.]+/[0-9]+ 1;$' "$ORIGEN_NGINX/tolatino-cloudflare.conf")" \
  "1:1:$(( $(grep -cE '^[0-9a-f:.]+/[0-9]+$' infra/comun/cloudflare-rangos.txt) + 2 ))"
HUELLA_LLAVE=$(sha256sum < "$ORIGEN_LLAVE")

# Una autoridad de mentira firma la solicitud que publicó el servidor (en el servidor: Cloudflare Origin CA por el conector o cloudflare.sh origen).
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$T/ca.key" -out "$T/ca.crt" -subj "/CN=CA de prueba" -days 2 2>/dev/null
firmar() { openssl x509 -req -in "$1" -CA "$T/ca.crt" -CAkey "$T/ca.key" -CAcreateserial -out "$2" -days "${3:-30}" \
  -extfile <(printf 'subjectAltName=DNS:pruebas.tolatino.com,DNS:localhost\n') 2>/dev/null; }
poner() { grep -v '^ORIGEN_CERT=' "$ENV_FILE" > "$ENV_FILE.n"; echo "ORIGEN_CERT=$(base64 -w0 < "$1")" >> "$ENV_FILE.n"; mv "$ENV_FILE.n" "$ENV_FILE"; }

# Un certificado de OTRA llave: no se instala.
openssl req -new -newkey rsa:2048 -nodes -keyout "$T/otra.key" -subj "/CN=pruebas.tolatino.com" -out "$T/otra.csr" 2>/dev/null
firmar "$T/otra.csr" "$T/otra.crt"; poner "$T/otra.crt"; AVISOS=""
origen_https
ok "un certificado de otra llave: no se instala y avisa" "$([ -e "$ORIGEN_CERT_PEM" ] && echo instalado || echo no):$(echo "$AVISOS" | grep -c 'no es un certificado vigente de la llave')" "no:1"
ok "… y el 443 sigue apagado" "$(wc -c < "$ORIGEN_NGINX/tolatino-ssl.conf")" 0

# El de esta llave, pero vencido (o a menos de un día): no se instala.
openssl x509 -req -in "$ORIGEN_ESTADO/csr.txt" -CA "$T/ca.crt" -CAkey "$T/ca.key" -CAcreateserial -out "$T/corto.crt" -days 0 2>/dev/null \
  || openssl x509 -req -in "$ORIGEN_ESTADO/csr.txt" -CA "$T/ca.crt" -CAkey "$T/ca.key" -CAcreateserial -out "$T/corto.crt" -not_after "$(date -u -d '+1 hour' +%Y%m%d%H%M%SZ)" 2>/dev/null
poner "$T/corto.crt"; AVISOS=""
origen_https
ok "un certificado que vence ya: no se instala y avisa" "$([ -e "$ORIGEN_CERT_PEM" ] && echo instalado || echo no):$(echo "$AVISOS" | grep -c 'no es un certificado vigente')" "no:1"

# El bueno.
firmar "$ORIGEN_ESTADO/csr.txt" "$T/bueno.crt"; poner "$T/bueno.crt"; AVISOS=""
origen_https
ok "el certificado de esta llave: se instala, sin avisos" "$(cmp -s "$T/bueno.crt" "$ORIGEN_CERT_PEM" && echo instalado):${AVISOS:-sin avisos}" "instalado:sin avisos"
ok "… enciende el 443 con su llave" "$(grep -c '^listen 443 ssl' "$ORIGEN_NGINX/tolatino-ssl.conf"):$(grep -c "^ssl_certificate_key $ORIGEN_LLAVE;" "$ORIGEN_NGINX/tolatino-ssl.conf"):$(grep -c '^ssl_protocols TLSv1.2 TLSv1.3;' "$ORIGEN_NGINX/tolatino-ssl.conf")" "1:1:1"
ok "… la llave no cambió (nace una sola vez)" "$(sha256sum < "$ORIGEN_LLAVE")" "$HUELLA_LLAVE"
ok "… /estado/https.txt lo dice" "$(grep -c 'el origen sirve 443' "$ORIGEN_ESTADO/https.txt")" 1
# Después de eso llega uno malo: sigue el bueno.
poner "$T/otra.crt"; AVISOS=""
origen_https
ok "llega uno de otra llave: sigue el bueno y el 443 encendido" "$(cmp -s "$T/bueno.crt" "$ORIGEN_CERT_PEM" && echo el-bueno):$(grep -c '^listen 443 ssl' "$ORIGEN_NGINX/tolatino-ssl.conf")" "el-bueno:1"
poner "$T/bueno.crt"; origen_https

# nginx de verdad con la configuración del sandbox, el 443 en un puerto de prueba.
. pruebas/infra/puertos-libres.sh; read -r PN PS PA < <(puertos_libres 3)
sed -e "s/^listen 443 ssl http2;/listen 127.0.0.1:$PS ssl http2;/" -e '/^listen \[::\]:443/d' "$ORIGEN_NGINX/tolatino-ssl.conf" > "$T/ssl.conf"
sed -e "s/listen 80 default_server;/listen 127.0.0.1:$PN;/" -e '/listen \[::\]:80 default_server;/d' -e "s#127.0.0.1:3000#127.0.0.1:$PA#g" \
    -e "s#include /etc/nginx/tolatino-ssl.conf;#include $T/ssl.conf;#" -e "s#include /etc/nginx/tolatino-cloudflare.conf;#include $ORIGEN_NGINX/tolatino-cloudflare.conf;#" \
    -e "s#root /var/www/mantenimiento;#root $T;#" -e "s#/var/log/nginx/#$T/#" infra/pruebas/nginx-pruebas.conf > "$T/sitio.conf"
ok "nginx-pruebas.conf incluye el certificado y la IP real (y la prueba los cambió)" "$(grep -c "include $T/ssl.conf;" "$T/sitio.conf"):$(grep -c "include $ORIGEN_NGINX/tolatino-cloudflare.conf;" "$T/sitio.conf")" "1:1"
mkdir -p "$T/tmp"
cat > "$T/nginx.conf" <<EOF
pid $T/nginx.pid;
error_log $T/error.log;
events {}
http {
  access_log off;
  client_body_temp_path $T/tmp; proxy_temp_path $T/tmp; fastcgi_temp_path $T/tmp; uwsgi_temp_path $T/tmp; scgi_temp_path $T/tmp;
  include $T/sitio.conf;
}
EOF
nginx -t -c "$T/nginx.conf" -p "$T" >/dev/null 2>&1 || { echo "✗ nginx -t no acepta la configuración del sandbox con el 443:"; nginx -t -c "$T/nginx.conf" -p "$T" 2>&1 | tail -3; exit 1; }
nginx -c "$T/nginx.conf" -p "$T" 2>/dev/null || { echo "✗ nginx no arrancó"; tail -3 "$T/error.log"; exit 1; }
# La app de mentira devuelve lo que le llegó de nginx.
cat > "$T/app.py" <<'EOF'
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        b = f"proto={self.headers.get('X-Forwarded-Proto')} ip={self.headers.get('X-Real-IP')}".encode()
        self.send_response(200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
EOF
python3 "$T/app.py" "$PA" & APP=$!
for i in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$PA/" && break; sleep 0.1; done
for i in $(seq 1 50); do curl -s -o /dev/null "http://127.0.0.1:$PN/estado/" && break; sleep 0.1; done
S=(curl -s --noproxy '*' --cacert "$T/ca.crt" --resolve "pruebas.tolatino.com:$PS:127.0.0.1" -D "$T/cab")
ok "https con el certificado de origen: la app contesta y sabe que es https" "$("${S[@]}" -H 'CF-Connecting-IP: 203.0.113.9' "https://pruebas.tolatino.com:$PS/negocios")" "proto=https ip=127.0.0.1"
ok "… CF-Connecting-IP desde fuera de Cloudflare no se cree (la IP sigue siendo la de la conexión)" "$(grep -c 203.0.113.9 "$T/cab")" 0
ok "… HSTS de un día, sin subdominios ni preload" "$(grep -i '^strict-transport-security:' "$T/cab" | tr -d '\r' | cut -d' ' -f2-)" "max-age=86400"
ok "… TLS 1.1 no entra" "$(curl -s --noproxy '*' -k --tls-max 1.1 --resolve "pruebas.tolatino.com:$PS:127.0.0.1" -o /dev/null -w '%{http_code}' "https://pruebas.tolatino.com:$PS/" 2>/dev/null)" 000
ok "por http (el 80): la app dice http y sin HSTS" "$(curl -s --noproxy '*' -D "$T/cab80" "http://127.0.0.1:$PN/negocios"):$(grep -ci '^strict-transport-security' "$T/cab80")" "proto=http ip=127.0.0.1:0"

# El paso de nginx de deploy.sh DE VERDAD (de «TLS_CONF=» hasta antes de «tramo recrear»), con un nginx -t de verdad sobre la configuración del sandbox
# y systemctl de mentira: un 443 que nginx no acepta se apaga (solo el 80) y no se queda en la copia buena; si el roto es el sitio, el 443 vuelve.
echo "el 443 roto nunca se lleva el 80 (paso de nginx de deploy.sh):"
{ grep '^nginx_recargar() {' infra/pruebas/deploy.sh; awk '/^TLS_CONF=/{p=1} /^tramo recrear$/{exit} p{print}' infra/pruebas/deploy.sh; } > "$T/paso-nginx.sh"
[ -s "$T/paso-nginx.sh" ] || { echo "✗ no encontré el paso de nginx en deploy.sh"; exit 1; }
mkdir -p "$T/ng/tmp"; NGINX_SITIO="$T/ng/sitio.conf"; COMMIT=prueba; RECARGAS=0
sed -e "s#include /etc/nginx/tolatino-ssl.conf;#include $ORIGEN_NGINX/tolatino-ssl.conf;#" -e "s#include /etc/nginx/tolatino-cloudflare.conf;#include $ORIGEN_NGINX/tolatino-cloudflare.conf;#" \
    -e "s/listen 80 default_server;/listen 127.0.0.1:$((PN + 5));/" -e '/listen \[::\]:80 default_server;/d' -e "s#root /var/www/mantenimiento;#root $T;#" -e "s#/var/log/nginx/#$T/#" \
    infra/pruebas/nginx-pruebas.conf > "$T/sitio-bueno.conf"
cat > "$T/ng/nginx.conf" <<EOF
pid $T/ng/nginx.pid;
error_log $T/ng/error.log;
events {}
http { access_log off; client_body_temp_path $T/ng/tmp; proxy_temp_path $T/ng/tmp; fastcgi_temp_path $T/ng/tmp; uwsgi_temp_path $T/ng/tmp; scgi_temp_path $T/ng/tmp; include $NGINX_SITIO; }
EOF
nginx() { command nginx -c "$T/ng/nginx.conf" -p "$T/ng" "$@" >>"$T/ng/t.log" 2>&1; }
systemctl() { RECARGAS=$((RECARGAS + 1)); }
TLS_BUENO=$(sed -e "s/^listen 443 ssl http2;/listen 127.0.0.1:$((PN + 6)) ssl http2;/" -e '/^listen \[::\]:443/d' "$ORIGEN_NGINX/tolatino-ssl.conf")
paso() { AVISOS=""; RECARGAS=0; # shellcheck disable=SC1091
  . "$T/paso-nginx.sh"; }
# (a) El sitio bueno y un 443 que nginx no acepta (el certificado no está): se apaga el 443, la copia buena es la del sitio, se recarga.
cp "$T/sitio-bueno.conf" "$NGINX_SITIO"; rm -f "$NGINX_SITIO.buena"
printf '%s\n' "$TLS_BUENO" | sed "s#ssl_certificate $ORIGEN_CERT_PEM;#ssl_certificate $T/no-existe.crt;#" > "$ORIGEN_NGINX/tolatino-ssl.conf"
paso
ok "443 que nginx no acepta: se apaga (archivo vacío) y avisa «443 apagado»" "$(wc -c < "$ORIGEN_NGINX/tolatino-ssl.conf"):$(echo "$AVISOS" | grep -c '443 apagado')" "0:1"
ok "… nginx -t pasa con el 80 y se recarga; la copia buena es la del sitio" "$(nginx -t && echo pasa):$RECARGAS:$(cmp -s "$NGINX_SITIO" "$NGINX_SITIO.buena" && echo buena)" "pasa:1:buena"
# (b) El sitio bueno y el 443 bueno: se queda todo, sin avisos.
printf '%s\n' "$TLS_BUENO" > "$ORIGEN_NGINX/tolatino-ssl.conf"
paso
ok "443 bueno: se queda encendido, sin avisos" "$(grep -c '^listen .* ssl' "$ORIGEN_NGINX/tolatino-ssl.conf"):${AVISOS:-sin avisos}:$RECARGAS" "1:sin avisos:1"
# (c) El sitio del commit roto y el 443 bueno: el 443 vuelve como estaba y se vuelve a la última buena.
echo "esto no es nginx;" >> "$NGINX_SITIO"
paso
ok "sitio roto con el 443 bueno: el 443 vuelve, la última buena, se recarga" "$(grep -c '^listen .* ssl' "$ORIGEN_NGINX/tolatino-ssl.conf"):$(cmp -s "$NGINX_SITIO" "$T/sitio-bueno.conf" && echo la-buena):$RECARGAS:$(echo "$AVISOS" | grep -c 'se vuelve a la última buena')" "1:la-buena:1:1"
[ "$bien" = "$total" ] || grep -m3 emerg "$T/ng/t.log"
unset -f nginx systemctl
echo "$bien/$total casos"
[ "$bien" = "$total" ]
