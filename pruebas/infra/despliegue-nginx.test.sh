#!/bin/bash
# 24 dic · El paso de nginx del despliegue de producción (infra/produccion/nginx-sitio.sh) y el paso_app DE VERDAD de deploy.sh, con un nginx real que se
# reinicia de verdad y la configuración real de producción. Una configuración que no vale, un certificado que no vale o una recarga que no carga PARAN el
# despliegue antes de migrar y de cambiar de color; la web sigue contestando, también DESPUÉS DE REINICIAR nginx. De mentira solo: docker compose, la base
# (lo anotado queda en un archivo) y systemctl (que aquí maneja ese nginx).
# nginx: el del sistema (el CI lo trae) o, si no está, la imagen NGINX_IMAGEN (nginx:alpine) si ya está bajada. En el CI tiene que correr.
# Uso: bash pruebas/infra/despliegue-nginx.test.sh   → «N/N casos».
set -uo pipefail
RAIZ=$(cd "$(dirname "$0")/../.." && pwd); cd "$RAIZ" || exit 1
NGX_IMG=${NGINX_IMAGEN:-nginx:alpine}
if [ -z "${NGINX_IMAGEN:-}" ] && command -v nginx >/dev/null; then MODO=sistema
elif docker image inspect "$NGX_IMG" >/dev/null 2>&1; then MODO=imagen
elif [ "${CI:-}" = true ]; then echo "✗ despliegue de nginx: en el CI tiene que correr y falta nginx"; exit 1
else echo "· despliegue de nginx: nginx no está (no corrió)"; exit 0; fi
T=$(mktemp -d) && [ -d "$T" ] || exit 1
chmod 755 "$T"; export T MODO NGX_IMG CONT="tlinfra-nginx-$$"
mkdir -p "$T/bin" "$T/nginx/sites-enabled" "$T/nginx/sites-available" "$T/log" "$T/tmp" "$T/www/estado" "$T/tolatino" "$T/lib" "$T/repo/infra/produccion" "$T/repo/infra/comun/mantenimiento"; chmod 777 "$T/tmp"
. pruebas/infra/puertos-libres.sh; read -r PN PI PS PT PX PA PB PO < <(puertos_libres 8)
bien=0; total=0
ok() { total=$((total + 1)); if [ "$2" = "$3" ]; then bien=$((bien + 1)); echo "  ✓ $1"; else echo "  ✗ $1: «$2» (esperaba «$3»)"; fi; }

# ── nginx, systemctl y pgrep: los de ese nginx ──
cat > "$T/bin/nginx" <<'EOS'
#!/bin/bash
case " $* " in *" -c "*) ;; *) set -- -c "$T/nginx/nginx.conf" "$@" ;; esac
if [ "$MODO" = sistema ]; then exec "$NGINX_REAL" -p "$T" "$@"; fi
if [ "$(docker inspect -f '{{.State.Running}}' "$CONT" 2>/dev/null)" = true ]; then exec docker exec "$CONT" nginx -p "$T" "$@"; fi
exec docker run --rm --network host --entrypoint nginx -v "$T:$T" "$NGX_IMG" -p "$T" "$@"
EOS
cat > "$T/bin/systemctl" <<'EOS'
#!/bin/bash
echo "$*" >> "$T/systemctl"
vivo() { if [ "$MODO" = sistema ]; then [ -s "$T/nginx.pid" ] && kill -0 "$(cat "$T/nginx.pid")" 2>/dev/null; else [ "$(docker inspect -f '{{.State.Running}}' "$CONT" 2>/dev/null)" = true ]; fi; }
parar() { if [ "$MODO" = sistema ]; then vivo && kill "$(cat "$T/nginx.pid")"; for _ in $(seq 1 50); do vivo || break; sleep 0.1; done; else docker rm -f "$CONT" >/dev/null 2>&1; fi; rm -f "$T/nginx.pid"; }
arrancar() {
  if [ "$MODO" = sistema ]; then "$NGINX_REAL" -p "$T" -c "$T/nginx/nginx.conf" >> "$T/arranque" 2>&1 || return 1
  else docker rm -f "$CONT" >/dev/null 2>&1; docker run -d --name "$CONT" --network host --entrypoint nginx -v "$T:$T" "$NGX_IMG" -p "$T" -c "$T/nginx/nginx.conf" -g 'daemon off;' >/dev/null || return 1; sleep 1; fi
  vivo
}
case "$1" in
  is-active) [ "${*: -1}" = nginx ] || exit 0; vivo ;;
  reload) [ ! -e "$T/recarga-falla" ] || exit 1; vivo && nginx -s reload ;;
  start) vivo || arrancar ;;
  restart) parar; arrancar ;;
  stop) parar ;;
esac
EOS
NGINX_REAL=$(command -v nginx || true); PGREP_REAL=$(command -v pgrep); export NGINX_REAL PGREP_REAL
printf '#!/bin/bash\nif [ "$MODO" = sistema ]; then exec "$PGREP_REAL" "$@"; else exec docker exec "$CONT" pgrep "$@"; fi\n' > "$T/bin/pgrep"
chmod +x "$T/bin/"*; PATH="$T/bin:$PATH"
APPS=(); p=""
trap 'systemctl stop nginx; for p in "${APPS[@]}"; do kill "$p" 2>/dev/null; done; [ -n "${GUARDA:-}" ] && cp -r "$T" "$GUARDA"; rm -rf "$T"' EXIT
cat > "$T/nginx/nginx.conf" <<CONF
pid $T/nginx.pid;
error_log $T/log/principal.log;
events {}
http {
  access_log $T/log/heredado.log;
  client_body_temp_path $T/tmp; proxy_temp_path $T/tmp; fastcgi_temp_path $T/tmp; uwsgi_temp_path $T/tmp; scgi_temp_path $T/tmp;
  include $T/nginx/sites-enabled/*;
}
CONF
cp "$T/nginx/nginx.conf" "$T/nginx.conf.bueno"
cat > "$T/app.py" <<'EOS'
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        b = sys.argv[2].encode()
        self.send_response(200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
EOS
python3 "$T/app.py" "$PA" azul & APPS+=($!)
python3 "$T/app.py" "$PB" verde & APPS+=($!)
python3 "$T/app.py" "$PO" ocupado & APPS+=($!)

# ── La configuración real, con los puertos y las carpetas de la prueba ──
PLANTILLA="$T/repo/infra/produccion/nginx-produccion.conf"
plantilla() {
  sed -e "s/listen 80 default_server;/listen 127.0.0.1:$PN;/" -e '/listen \[::\]:80 default_server;/d' -e "s/listen 127.0.0.1:3000;/listen 127.0.0.1:$PI;/" -e '/listen __RED_APP__:3000;/d' \
    -e "s/listen __RED_APP__:8099;/listen 127.0.0.1:$PS;/" -e "s#127.0.0.1:\(8080\|3902\)#127.0.0.1:$PX#g" -e "s#include /etc/nginx/tolatino-activo.conf;#include $T/nginx/tolatino-activo.conf;#" \
    -e "s#/var/log/nginx/#$T/log/#" -e "s#/var/www/#$T/www/#" infra/produccion/nginx-produccion.conf > "$PLANTILLA"
}
plantilla
cp infra/comun/cloudflare-rangos.txt "$T/repo/infra/comun/"; cp infra/comun/mantenimiento/index.html "$T/repo/infra/comun/mantenimiento/"
echo hola > "$T/www/estado/hola.txt"
REPO="$T/repo"; CORTO=abc1234; TOLATINO_ENTORNO=ensayo; TOLATINO_DOMINIO=tolatino.test; DETRAS_DE_CLOUDFLARE=1
RED_APP=127.0.0.1 RED_BASE=127.0.0.1 RED_REPLICA=127.0.0.1 RED_RED=127.0.0.0/8
NGINX_DIR="$T/nginx" NGINX_PID="$T/nginx.pid" ORIGEN_DIR="$T/tolatino" ESTADO_DIR="$T/www/estado"
AV_UPSTREAM="$T/nginx/tolatino-activo.conf" AV_ESTADO="$T/azulverde"; mkdir -p "$AV_ESTADO"
log() { echo "$*" >> "$T/deploy.log"; }
sed -e "s#listen 443 ssl http2;#listen 127.0.0.1:$PT ssl;#" -e 's#\\nlisten \[::\]:443 ssl http2;##' -e "s#/var/log/nginx/#$T/log/#" -e "s#listen 80 default_server;#listen 127.0.0.1:$PN;#" infra/produccion/nginx-sitio.sh > "$T/nginx-sitio.sh"
. "$T/nginx-sitio.sh"; . infra/comun/azulverde.sh
puerto_de() { [ "$1" = azul ] && echo "$PA" || echo "$PB"; }
# paso_app de deploy.sh, tal cual (solo cambian las carpetas); lo que toca otras máquinas queda anotado en $T/pasos.
awk '/^paso_app\(\) \{$/{p=1} p{print} p&&/^\}$/{exit}' infra/produccion/deploy.sh | sed -e "s#/var/www/#$T/www/#g" -e "s#/var/lib/tolatino#$T/lib#g" -e "s#/etc/tolatino/#$T/tolatino/#g" > "$T/paso-app.sh"
grep -q '^  if ! nginx_sitio; then$' "$T/paso-app.sh" || { echo "✗ no encontré el paso de nginx en paso_app"; exit 1; }
. "$T/paso-app.sh"
ENV_FILE="$T/env"; LISTA=x; LLAVES=x; : > "$ENV_FILE"
envval() { grep -m1 "^$1=" "$ENV_FILE" | cut -d= -f2-; }
paso() { echo "$*" >> "$T/pasos"; }
secreto_nace() { :; }; traer_sobre() { :; }; servir_sobres() { :; }; systemd-run() { :; }; temporizador() { :; }; anotar_llave() { paso "llave $2 $4"; }
docker() { case "$1 ${2:-}" in "compose "*) paso "fijos" ;; "image inspect"|"network inspect") return 0 ;; "image ls") : ;; *) command docker "$@" ;; esac; }
curl() { return 7; }   # sin salida a internet: los rangos son los del repo
desplegar_azulverde() { paso "azulverde (migrar y cambiar)"; }
registrar_despliegue() { paso "registro $8 $9"; }; abrir_incidente() { paso "incidente $2 $3 $4"; }
correr() { : > "$T/pasos"; rm -f "$T/lib/last-motivo"; paso_app >> "$T/salida" 2>&1; RC=$?; }
web() { command curl -s --noproxy '*' -m 5 "http://127.0.0.1:$PN/${1:-negocios}"; }
https() { command curl -s --noproxy '*' -m 5 --cacert "$T/tolatino.crt" --resolve "tolatino.test:$PT:127.0.0.1" "https://tolatino.test:$PT/negocios"; }
reiniciar() { systemctl restart nginx; for _ in $(seq 1 30); do command curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:$PN/" && break; sleep 0.1; done; }
buena() { [ "$(readlink "$NGINX_ENLACE")" = "$(readlink "$NGINX_BUENA")/sitio.conf" ] && nginx -t -q 2>/dev/null && echo buena; }
parado() { echo "$RC:$(grep -cE '^(fijos|azulverde)' "$T/pasos"):$(grep -c '^registro fallo ' "$T/pasos"):$(grep -c '^incidente alta despliegue-malo ' "$T/pasos"):$(grep -cE "$1" "$T/lib/last-motivo")"; }
PARADO=1:0:1:1:1

echo "el sitio provisional ($MODO${NGINX_IMAGEN:+, $NGX_IMG}):"
echo "roto;" >> "$T/nginx/nginx.conf"
nginx_provisional; ok "si no arranca lo dice y sale con 1" "$?:$(echo "$NGINX_MOTIVO" | grep -c 'provisional de /estado/ no arranca')" 1:1
cp "$T/nginx.conf.bueno" "$T/nginx/nginx.conf"
nginx_provisional; ok "arranca un nginx parado y sirve /estado/" "$?:$(web estado/hola.txt)" 0:hola
web "algo?t=zzmarca" >/dev/null; web "estado/no-esta?t=zzmarca" >/dev/null
ok "no registra ninguna petición" "$(cat "$T"/log/*.log | grep -c zzmarca)" 0

echo "la primera vez, sin copia buena:"
echo "esto no es nginx;" >> "$PLANTILLA"
correr; ok "configuración rota: PARA antes de los fijos, de migrar y de cambiar; lo anota, abre el incidente y lo dice en /estado/" "$(parado 'no pasa «nginx -t»')" "$PARADO"
reiniciar; ok "… no queda copia buena, y tras reiniciar sigue el provisional" "$([ -e "$NGINX_BUENA" ] && echo hay):$(web estado/hola.txt)" ":hola"
plantilla
touch "$T/recarga-falla"; correr; rm -f "$T/recarga-falla"
ok "la recarga falla: PARA; no se guarda como buena" "$(parado 'no cargó'):$([ -e "$NGINX_BUENA" ] && echo hay)" "$PARADO:"
reiniciar; ok "… y tras reiniciar sigue el provisional" "$(web estado/hola.txt)" hola

echo "la configuración buena:"
correr; ok "sigue hasta el azul/verde, sin registro de fallo" "$RC:$(grep -c '^azulverde' "$T/pasos"):$(grep -cE '^(registro|incidente)' "$T/pasos")" 0:1:0
ok "… la web contesta y la copia buena es la puesta, con todo lo que incluye" "$(web):$(buena):$(ls "$(readlink "$NGINX_BUENA")" | tr '\n' ' ')" "azul:buena:cloudflare.conf sitio.conf ssl.conf "
ok "… con los rangos de Cloudflare del repo si no se pudieron bajar" "$(grep -c '^set_real_ip_from ' "$NGINX_BUENA/cloudflare.conf"):$(tail -1 "$NGINX_BUENA/cloudflare.conf")" "$(grep -cE '^[0-9a-f:.]+/[0-9]+$' infra/comun/cloudflare-rangos.txt):real_ip_header CF-Connecting-IP;"
reiniciar; ok "… y tras reiniciar" "$(web)" azul

echo "una configuración rota con copia buena:"
echo "esto no es nginx;" >> "$PLANTILLA"
correr; ok "PARA, lo anota y lo dice" "$(parado 'no pasa «nginx -t».*sigue la configuración de antes, comprobada')" "$PARADO"
m=$(cat "$T/lib/last-motivo"); correr; ok "… y el siguiente intento dice exactamente lo mismo (un solo aviso)" "$(cat "$T/lib/last-motivo")" "$m"
ok "… la web sigue contestando con la última buena" "$(web):$(buena)" azul:buena
reiniciar; ok "… y tras REINICIAR nginx también" "$(web)" azul
plantilla; sed -i "s/listen 127.0.0.1:$PI;/&\n    listen 127.0.0.1:$PO;/" "$PLANTILLA"
correr; ok "pasa «nginx -t» pero nginx no la puede cargar (un puerto ocupado): PARA" "$(parado 'no cargó')" "$PARADO"
ok "… vuelve la buena" "$(web):$(buena)" azul:buena
reiniciar; ok "… y tras reiniciar contesta" "$(web)" azul
plantilla; mkdir "$NGINX_VERSIONES/cortado.1.1"; head -c 900 "$PLANTILLA" > "$NGINX_VERSIONES/cortado.1.1/sitio.conf"; ln -s "$NGINX_VERSIONES/cortado.1.1/sitio.conf" "$NGINX_VERSIONES/.enlace"
reiniciar; ok "un corte a mitad de escribir: tras reiniciar contesta la buena" "$(web)" azul
sed -i 's/server_tokens off;/&\n    add_header X-Version nueva always;/' "$PLANTILLA"
correr; ok "arreglada: sigue, y se ve lo nuevo" "$RC:$(command curl -s --noproxy '*' -D - -o /dev/null "http://127.0.0.1:$PN/negocios" | grep -ci '^x-version: nueva'):$(buena)" 0:1:buena
correr; ok "… y no se acumulan versiones" "$(find "$NGINX_VERSIONES" -mindepth 1 -maxdepth 1 -type d | wc -l)" 2

echo "el certificado de origen:"
printf 'ORIGEN_CERT=%s\n' "$(echo basura | base64 -w0)" > "$ENV_FILE"
correr; ok "uno que no es un certificado: PARA y la web sigue" "$(parado 'ORIGEN_CERT no es un certificado'):$(web):$(buena)" "$PARADO:azul:buena"
firmar() { openssl req -x509 -key "$1" -days "${2:-30}" -subj /CN=tolatino.test -addext subjectAltName=DNS:tolatino.test 2>/dev/null; }
firmar "$T/tolatino/origen.key" > "$T/tolatino.crt"; printf 'ORIGEN_CERT=%s\n' "$(base64 -w0 < "$T/tolatino.crt")" > "$ENV_FILE"
correr; ok "el bueno: el 443 contesta y su huella queda anotada" "$RC:$(https):$(grep -cE '^llave cloudflare_origen [0-9a-f]{32}$' "$T/pasos")" 0:azul:1
openssl genrsa -out "$T/otra.key" 2048 2>/dev/null; printf 'ORIGEN_CERT=%s\n' "$(firmar "$T/otra.key" | base64 -w0)" > "$ENV_FILE"
correr; ok "uno de otra llave: PARA" "$(parado 'ORIGEN_CERT no es un certificado de la llave')" "$PARADO"
reiniciar; ok "… y tras reiniciar siguen el 80 y el 443, con el de antes" "$(web):$(https)" azul:azul
: > "$ENV_FILE"; correr; ok "si deja de llegar, PARA (no apaga el 443 en silencio)" "$(parado 'ya no llega'):$(https)" "$PARADO:azul"
printf 'ORIGEN_CERT=%s\n' "$(base64 -w0 < "$T/tolatino.crt")" > "$ENV_FILE"; rm -f "$T/tolatino/origen.key"
correr; ok "si falta la llave, vuelve de la copia buena" "$RC:$(https):$(stat -c %a "$T/tolatino/origen.key")" 0:azul:600

TOLATINO_SIN_HTTPS_DE_ORIGEN=1; correr; ok "si se quita a propósito (entorno.conf), sigue sin el 443 aunque el sobre todavía lo traiga" "$RC:$(web):$(https)" 0:azul:
TOLATINO_SIN_HTTPS_DE_ORIGEN=0; correr; ok "… y al quitar la marca vuelve" "$RC:$(https)" 0:azul
# El esquema de antes: el sitio en sites-available y el certificado en /etc/tolatino/origen.crt; sin copia buena.
viejo() { rm -rf "$NGINX_VERSIONES"; mkdir -m 700 "$NGINX_VERSIONES"; cp "$1" "$T/tolatino/origen.crt"; : > "$T/vacio.conf"
  sed -e "s#include /etc/nginx/tolatino-\(cloudflare\|ssl\)\.conf;#include $T/vacio.conf;#" -e 's/__DOMINIO__/_/' -e "s#__RED_RED__#127.0.0.0/8#g" -e 's/__RED_[A-Z]*__/127.0.0.1/g' "$PLANTILLA" > "$NGINX_DIR/sites-available/tolatino"
  ln -sfn "$NGINX_DIR/sites-available/tolatino" "$NGINX_ENLACE"; printf 'ORIGEN_CERT=%s\n' "$(base64 -w0 < "$2")" > "$ENV_FILE"; reiniciar; }
openssl req -new -key "$T/tolatino/origen.key" -subj /CN=tolatino.test -out "$T/v.csr" 2>/dev/null
openssl x509 -req -in "$T/v.csr" -signkey "$T/tolatino/origen.key" -days -1 -out "$T/vencido.crt" 2>/dev/null
viejo "$T/vencido.crt" "$T/vencido.crt"; : > "$T/deploy.log"
correr; ok "desde el esquema de antes, con el que ya se servía vencido: avisa y sigue" "$RC:$(web):$(grep -c 'VENCIDO, y sigue siendo el que se sirve' "$T/deploy.log")" 0:azul:1
viejo "$T/tolatino.crt" "$T/vencido.crt"
correr; ok "… pero uno nuevo ya vencido PARA, y sigue el sitio de antes" "$(parado 'ya está vencido'):$(web)" "$PARADO:azul"
printf 'ORIGEN_CERT=%s\n' "$(base64 -w0 < "$T/tolatino.crt")" > "$ENV_FILE"; correr

echo "lo demás:"
B=$(readlink "$NGINX_BUENA"); cp -r "$B" "$NGINX_VERSIONES/puesta.1"; sed -i "s#$B/#$NGINX_VERSIONES/puesta.1/#" "$NGINX_VERSIONES/puesta.1/"*.conf; enlazar "$NGINX_VERSIONES/puesta.1/sitio.conf" "$NGINX_ENLACE"
echo "roto;" >> "$B/sitio.conf"; echo "esto no es nginx;" >> "$PLANTILLA"
correr; ok "si la buena no pasa y la puesta sí, se queda la puesta" "$(parado 'la última buena no pasa.*se queda la que está puesta'):$(readlink "$NGINX_ENLACE")" "$PARADO:$NGINX_VERSIONES/puesta.1/sitio.conf"
reiniciar; ok "… y tras reiniciar contesta" "$(web)" azul
plantilla; correr
rm -f "$AV_UPSTREAM"; correr; ok "si falta el destino de nginx se rehace con el color que sirve" "$RC:$(web)" 0:azul
systemctl stop nginx; correr; ok "un nginx parado se arranca" "$RC:$(web)" 0:azul
apuntar_nginx "$PB"; ok "azul/verde: el cambio de color se ve" "$?:$(web)" 0:verde
touch "$T/recarga-falla"; apuntar_nginx "$PA"; r=$?; rm -f "$T/recarga-falla"; reiniciar
ok "… y si la recarga falla queda el de antes, también tras reiniciar" "$r:$(web)" 1:verde
echo verde > "$AV_ESTADO/activo"
echo "roto;" >> "$T/nginx/nginx.conf"
correr; ok "si la copia buena tampoco pasa: PARA, dice NO reiniciar, y la web sigue con lo que tiene en memoria" "$(parado 'NO reiniciar'):$(web)" "$PARADO:verde"
cp "$T/nginx.conf.bueno" "$T/nginx/nginx.conf"
correr; ok "… y arreglado, sigue" "$RC:$(web):$(buena)" 0:verde:buena
echo "dos despliegues a la vez:"
CANDADO="$T/sync.lock"
{ echo 'set -u; log() { echo "$*"; }'; sed -n '/^CANDADO=/,/^# fin del candado$/p' infra/produccion/deploy.sh | sed "s#/var/lock/tolatino-sync.lock#$CANDADO#"; echo 'echo entra; sleep "${1:-0}"'; } > "$T/candado.sh"
bash "$T/candado.sh" 3 > "$T/c1" & sleep 0.7; bash "$T/candado.sh" > "$T/c2" 2>&1; r=$?
ok "a mano, el segundo no entra y lo dice" "$r:$(grep -c entra "$T/c2"):$(grep -c 'otro despliegue en marcha' "$T/c2")" 1:0:1
ok "… y tolatino-sync tampoco, mientras corre uno a mano" "$(bash -c 'exec 9>"$1"; flock -n 9 && echo entra' - "$CANDADO")" ""
wait $!; ok "llamado por tolatino-sync (que ya tiene el candado) no se bloquea a sí mismo" "$(bash -c 'exec 9>"$1"; flock -n 9 || exit 0; timeout 10 bash "$2"' - "$CANDADO" "$T/candado.sh")" entra
echo "$bien/$total casos"
[ "$bien" = "$total" ] || tail -30 "$T/deploy.log" "$T/salida" "$T/arranque" 2>/dev/null | cut -c1-400
[ "$bien" = "$total" ] && [ "$total" = 42 ]
