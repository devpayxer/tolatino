#!/usr/bin/env bash
# bash ir.sh < guion.js · corre el guion en el navegador que ya está abierto (tope 90 s)
curl -s --max-time 100 --data-binary @- "http://127.0.0.1:${REV_PUERTO:-4803}/"
