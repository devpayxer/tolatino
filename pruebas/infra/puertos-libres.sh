#!/bin/bash
# Puertos libres para las pruebas de infraestructura. Se carga con «. pruebas/infra/puertos-libres.sh».
# puertos_libres N → N puertos distintos, separados por espacios, que nadie usa ahora (los da el sistema). 22 dic · Antes cada prueba tomaba uno al azar sin
# mirar si estaba ocupado y salía roja de vez en cuando sin que nada fallara.
puertos_libres() {
  python3 - "$1" <<'PY'
import socket, sys
s = [socket.socket() for _ in range(int(sys.argv[1]))]
for x in s: x.bind(("0.0.0.0", 0))
print(*[x.getsockname()[1] for x in s])
PY
}
