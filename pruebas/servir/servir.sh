#!/bin/bash
# 9a · Sirve la app en :3100 (o en el puerto del entorno) para las pruebas de punta a punta (reemplaza los servir*.sh de cada fase: servir, servidor, servir8a…servir8i).
#
# Uso:  bash pruebas/servir/servir.sh [perfil]
#   perfiles: completo (por defecto) · todos los simuladores (push 8c, App Store Connect 8f/8h, Wallet 8g, llaves de acceso 8d,
#                          tiendas 8h, cuentas de revisión 8i); es el que corre la regresión entera (pruebas/correr.mjs --todas)
#             basico                · sin simuladores (como el servir.sh de las fases 1–7)
#   SOLO=servir      no reconstruye: reinicia el servidor ya construido (sin perfil: el de la última vez)
#   PRUEBAS_URL=http://localhost:3120  otro servidor (UNA variable manda: de ella salen el puerto de aquí, el del corredor y el de las pruebas; sin ella, :3100).
#                    Solo PRUEBAS_PUERTO=3120 también vale (la dirección se deriva); las dos y distintas: error antes de arrancar. Solo reinicia lo que
#                    escucha en ESE puerto. Ver pruebas/lib/puertos.cjs.
#   TRADUCTOR_URL=…  el traductor de «Ver traducción» (5h; com5h levanta su traductor de mentira y reinicia con esto)
#
# EL REPO ES PÚBLICO: ningún secreto vive aquí. Se leen de $PRUEBAS_SECRETOS (por defecto $PRUEBAS_SALIDA/secretos.env, FUERA del repo);
# el que falta se genera al azar con openssl la primera vez y se guarda ahí (permisos 600). Las pruebas leen el mismo archivo
# (pruebas/lib/entorno.cjs). La base y Garage los prepara pruebas/servir/base.sh; los recursos de terceros, pruebas/servir/recursos.sh.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
SALIDA="${PRUEBAS_SALIDA:-${TMPDIR:-/tmp}/tolatino-pruebas}"
SEC="${PRUEBAS_SECRETOS:-$SALIDA/secretos.env}"
# 4 dic (9w-7b) · En un worktree con su propia base: salida, base y Garage propios, ANTES de escribir nada (si no, se pisan el secretos.env, el perfil
# y los registros de la copia principal y se arranca con su base). Guardián pruebaConfirmaSoloEnSuBase.
node "$RAIZ/pruebas/lib/base-explicita.cjs" --salida-propia || exit 2
case "$(cd "$(dirname "$SEC")" 2>/dev/null && pwd || echo /)" in "$RAIZ"|"$RAIZ"/*) echo "✗ $SEC está dentro del repo: tiene que quedar fuera" >&2; exit 1;; esac
mkdir -p "$SALIDA/cap"
PERFIL="${1:-}"
if [ -z "$PERFIL" ]; then PERFIL=$(cat "$SALIDA/perfil" 2>/dev/null || echo completo); fi
case "$PERFIL" in completo|basico) ;; *) echo "perfil desconocido: $PERFIL (completo | basico)" >&2; exit 2;; esac
echo "$PERFIL" > "$SALIDA/perfil"
# El puerto sale de PRUEBAS_URL (o de PRUEBAS_PUERTO; sin ninguna, 3100) con la MISMA cuenta que las pruebas y el corredor: pruebas/lib/puertos.cjs.
# Si las dos variables no coinciden, el motivo sale por stderr y esto se detiene aquí, antes de construir o apagar nada.
# 4 dic (9w-7b) · --servir: en un worktree, sin PRUEBAS_URL/PRUEBAS_PUERTO se niega (:3100 es el de la copia principal; PRUEBAS_WEB_PUERTO es el de Garage).
PUERTOS="$(node "$RAIZ/pruebas/lib/puertos.cjs" --sh --servir)" || exit 2
eval "$PUERTOS"
# 2 dic · La base con la regla de pruebas/lib/base-explicita.cjs: en un worktree sin PRUEBAS_DB_CONT se niega (tlprueba-db-1 es la de otro).
DB_CONT="$(node "$RAIZ/pruebas/lib/base-explicita.cjs")" || exit 2; MEDIOS_CONT="${PRUEBAS_MEDIOS_CONT:-tlprueba-medios-1}"

# ── Secretos de la corrida: los que faltan se generan (al azar) y se guardan fuera del repo ──
umask 077; touch "$SEC"; chmod 600 "$SEC"
tiene() { grep -q "^$1=" "$SEC"; }
pon() { tiene "$1" || echo "$1=$2" >> "$SEC"; }
hex() { openssl rand -hex "$1"; }
pon AUTH_SECRET "$(hex 32)"
pon BARRIDO_TOKEN "$(hex 32)"
pon DATOS_SECRET "$(hex 32)"
pon STRIPE_WEBHOOK_SECRET "whsec_$(hex 24)"
pon WHATSAPP_APP_SECRET "$(hex 24)"
pon WHATSAPP_VERIFY_TOKEN "$(hex 20)"
pon QR_LLAVE_PRIVADA "$(openssl genpkey -algorithm ed25519 -outform DER | base64 -w0)"
for a in CLIENTE NEGOCIO REPARTIDOR PUERTA; do pon "REVISION_CODIGO_$a" "$(printf '%06d' $(( $(od -An -N4 -tu4 /dev/urandom | tr -d ' ') % 1000000 )))"; done
# Telnyx firma con Ed25519: la privada queda en la salida (la usa compa7h para firmar como Telnyx); la pública, al servidor.
if ! tiene TELNYX_PUBLIC_KEY || [ ! -s "$SALIDA/telnyx-prueba.pem" ]; then
  sed -i '/^TELNYX_PUBLIC_KEY=/d' "$SEC"
  pub=$(node -e "const c=require('crypto'),fs=require('fs');const k=c.generateKeyPairSync('ed25519');fs.writeFileSync(process.argv[1],k.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});process.stdout.write(k.publicKey.export({type:'spki',format:'der'}).subarray(12).toString('base64'))" "$SALIDA/telnyx-prueba.pem")
  echo "TELNYX_PUBLIC_KEY=$pub" >> "$SEC"
fi
# La base y Garage: si base.sh los creó, ya dejó DATABASE_URL y la llave de Garage aquí.
tiene DATABASE_URL || { echo "✗ falta DATABASE_URL en $SEC: corre primero «bash pruebas/servir/base.sh» (crea la base local y lo anota)" >&2; exit 1; }
# 4 dic (9w-7b) · La URL con la que arranca el servidor, con la regla de las pruebas (en un worktree: la de SU base y su puerto).
DATABASE_URL="$(sed -n 's/^DATABASE_URL=//p' "$SEC" | tail -1)" node "$RAIZ/pruebas/lib/base-explicita.cjs" --url || exit 2
# E5 (BM) · El servidor entra con el rol de la app (tolatino_app), como el sandbox: la URL la deja base.sh (DATABASE_URL_APP) con la clave que le puso al rol.
# Sin ella (secretos de antes de E5) se detiene: el servidor nunca arranca como dueño de la base. Guardián rolesMinimoPrivilegio.
tiene DATABASE_URL_APP || { echo "✗ falta DATABASE_URL_APP en $SEC: corre «bash pruebas/servir/base.sh» (pone la clave del rol de la app y la anota)" >&2; exit 1; }
APP_URL="$(sed -n 's/^DATABASE_URL_APP=//p' "$SEC" | tail -1)"
DATABASE_URL="$APP_URL" node "$RAIZ/pruebas/lib/base-explicita.cjs" --url || exit 2
if ! tiene MEDIOS_KEY_ID && docker ps --format '{{.Names}}' | grep -qx "$MEDIOS_CONT"; then
  OUT=$(docker exec "$MEDIOS_CONT" /garage key create "pruebas-$(date +%s)")
  ID=$(echo "$OUT" | awk -F': *' '/Key ID/ {print $2; exit}' | tr -d '[:space:]'); SK=$(echo "$OUT" | awk -F': *' '/Secret key/ {print $2; exit}' | tr -d '[:space:]')
  docker exec "$MEDIOS_CONT" /garage bucket allow --read --write medios --key "$ID" >/dev/null
  { echo "MEDIOS_KEY_ID=$ID"; echo "MEDIOS_SECRET=$SK"; } >> "$SEC"
fi

# ── Construir (salvo SOLO=servir) ──
cd "$RAIZ/apps/web"
if [ "${SOLO:-}" != "servir" ]; then
  pnpm build > "$SALIDA/build.log" 2>&1 || { tail -30 "$SALIDA/build.log"; exit 1; }
  cp -r .next/static .next/standalone/apps/web/.next/ && cp -r public .next/standalone/apps/web/
fi

# ── El entorno del servidor: los secretos (de $SEC) + lo de cada perfil (solo direcciones locales; nada secreto) ──
VARS=(PORT=$PUERTO DATABASE_URL="$APP_URL" MEDIOS_S3_URL=http://127.0.0.1:${PRUEBAS_S3_PUERTO:-3900} TOLATINO_ENTORNO=pruebas TOLATINO_SMS_MODO=pruebas)
# 23 nov · Las lecturas de «Probar» (Integraciones › Proveedores) van al simulador de scripts/proveedores-sim (lo levanta prov9v); sin él, «Probar» dice «sin conexión».
# Estas tres solo cambian A DÓNDE llama el servidor cuando hay una llave: el modo (cobro simulado, SMS de pruebas, WhatsApp simulado) lo deciden las llaves y
# TOLATINO_SMS_MODO, no estas direcciones. PROHIBIDAS en producción (infra/comun/secretos.json; guardián proveedoresSimuladorAislado).
VARS+=(STRIPE_API_BASE=http://127.0.0.1:$P_PROVSTRIPE TELNYX_API_BASE=http://127.0.0.1:$P_PROVTELNYX WHATSAPP_API_BASE=http://127.0.0.1:$P_PROVMETA)
# Y las de SES y del proveedor de IA: tampoco cambian el modo. El correo sigue en «pruebas» (no sale) salvo TOLATINO_CORREO_MODO=ses (lib/correo/index.ts) y
# El Compa elige su motor por la llave y TOLATINO_COMPA_MOTOR (lib/compa/modelo.ts), no por la dirección. Además, la app las ignora fuera de TOLATINO_ENTORNO=pruebas.
VARS+=(SES_API_BASE=http://127.0.0.1:$P_PROVSES ANTHROPIC_API_BASE=http://127.0.0.1:$P_PROVANTHROPIC)
# s1 · La purga del borde (lib/borde.ts) y su «Probar» van al simulador de la API de Cloudflare (lo levanta fot-purga). PROHIBIDA en producción.
VARS+=(CLOUDFLARE_API_BASE=http://127.0.0.1:$P_PROVCLOUDFLARE)
# 9dd-1 · DoorDash Drive (lib/drive-proveedor.ts) y su «Probar» van al simulador de la API de Drive (lo levanta prov9v). PROHIBIDA en producción.
VARS+=(DOORDASH_API_BASE=http://127.0.0.1:$P_PROVDOORDASH)
# AO 5b · Las fuentes de noticias de los anfitriones (lib/noticias-lector.ts): en pruebas, el DNS y la descarga van al simulador; nunca sale a internet.
VARS+=(NOTICIAS_RSS_BASE=http://127.0.0.1:$P_PROVRSS)
# 3 dic · «Lo que te toca» pregunta si el dominio del sandbox contesta por HTTPS: en las pruebas, un puerto local donde nadie escucha (nunca internet; CI
# 47112016905: pruebas.tolatino.com pasó a contestar y fich8i cayó). PROHIBIDA en producción. Guardián servidorSinInternetEnPruebas.
VARS+=(TIENDAS_DOMINIO_URL=http://127.0.0.1:$P_DOMINIO)
if [ "$PERFIL" = basico ]; then
  VARS+=(HOSTNAME=127.0.0.1)
else
  # 8g: la cadena de PRUEBA de Wallet (raíz → WWDR de prueba), hecha aquí con openssl en la salida; el servidor confía en esa raíz solo en este proceso.
  PKI="$SALIDA/wal8g/pki"
  node -e "require('$RAIZ/scripts/wallet-sim/pki.cjs').cadena({ dir: '$PKI', aia: 'http://127.0.0.1:$P_GOOGLE/aia/wwdr.der' })"
  VARS+=(HOSTNAME=0.0.0.0 PASSKEY_RP_ID=localhost PASSKEY_ORIGENES=http://localhost:$PUERTO
    PUSH_APNS_URL=http://127.0.0.1:$P_APNS PUSH_FCM_URL=http://127.0.0.1:$P_FCM PUSH_FCM_OAUTH_URL=http://127.0.0.1:$P_FCM/token PUSH_WEB_HOSTS=127.0.0.1:$P_WEBPUSH
    ASC_API_URL=http://127.0.0.1:$P_ASC PASES_APNS_URL=https://127.0.0.1:$P_PASES PASES_GOOGLE_URL=http://127.0.0.1:$P_GOOGLE PASES_GOOGLE_OAUTH_URL=http://127.0.0.1:$P_GOOGLE/token
    PASES_AIA_HOSTS=127.0.0.1:$P_GOOGLE TIENDAS_OIDC_JWKS_URL=http://127.0.0.1:$P_GITHUB/.well-known/jwks TIENDAS_GITHUB_API_URL=http://127.0.0.1:$P_GITHUB
    PLAY_API_URL=http://127.0.0.1:$P_PLAY PLAY_OAUTH_URL=http://127.0.0.1:$P_PLAY/token NODE_EXTRA_CA_CERTS="$PKI/raiz.pem"
    CORREO_SNS_HOSTS=127.0.0.1:$P_SNS CORREO_SNS_TEMA=arn:aws:sns:us-east-1:000000000000:tolatino-soporte-pruebas)  # 9l: el certificado de «SNS» lo sirve avi9l en el puerto de ENT.P.sns (4409 por defecto)
fi
[ -n "${TRADUCTOR_URL:-}" ] && VARS+=(TRADUCTOR_URL="$TRADUCTOR_URL")
# 5d: la moderación de imágenes propia (la levanta com5d en el puerto de ENT.P.moderacion (8790 por defecto) con el venv de recursos.sh; sin ella, las fotos esperan revisión manual).
VARS+=(MODERACION_IMG_URL="${MODERACION_IMG_URL:-http://127.0.0.1:$P_MODERACION}")
# C-001: el servicio de video propio (services/video, ffmpeg; lo levanta vid001 en el puerto de ENT.P.video (8791 por defecto); sin él, subir un video dice «no disponible»).
VARS+=(VIDEO_URL="${VIDEO_URL:-http://127.0.0.1:$P_VIDEO}")
# 9w-11: las rutas (la cotización del reparto la mide el servidor). La de mentira la levanta la prueba que la necesita (mdo9w11) en el puerto de ENT.P.osrm;
# sin ella nadie contesta ahí y no hay ruta ni cotización, igual que sin OSRM_URL.
VARS+=(OSRM_URL="${OSRM_URL:-http://127.0.0.1:$P_OSRM}")

fuser -k "$PUERTO/tcp" >/dev/null 2>&1 || true; sleep 1
(set -a; . "$SEC"; set +a; unset TRADUCTOR_URL; env "${VARS[@]}" nohup node .next/standalone/apps/web/server.js > "$SALIDA/server.log" 2>&1 &)
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:$PUERTO/ && break; sleep 1; done
curl -s -o /dev/null http://127.0.0.1:$PUERTO/ || { echo "✗ el servidor no respondió en :$PUERTO"; tail -20 "$SALIDA/server.log"; exit 1; }
echo "servido en :$PUERTO ($PERFIL${TRADUCTOR_URL:+, TRADUCTOR_URL=$TRADUCTOR_URL})"
