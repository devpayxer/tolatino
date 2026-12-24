# Se carga con «source». Una copia por contenedor; cambia los puertos si hay dos.
export REV="${REV:?pon REV=carpeta de trabajo, fuera del repositorio}"
export REV_COPIA="$REV/copia" REV_CAPTURAS="$REV/cap" REV_PUERTO="${REV_PUERTO:-4803}"
export PRUEBAS_SALIDA="$REV/salida" PRUEBAS_DB_CONT=tlrev-db PRUEBAS_DB_PUERTO=5434 PRUEBAS_MEDIOS_CONT=tlrev-medios PRUEBAS_S3_PUERTO=3920 PRUEBAS_WEB_PUERTO=3922 PRUEBAS_URL=http://localhost:3130
mkdir -p "$REV_CAPTURAS" "$PRUEBAS_SALIDA"
