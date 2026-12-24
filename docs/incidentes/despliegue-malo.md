# Despliegue malo (vuelta atrás)

_Manual interno de incidentes (9o; fase9-apertura.md §3.4). No es ayuda de El Compa: es para el equipo y para Claude. Cada caso: cómo se nota → qué hace el sistema solo → qué hace Claude → qué se le dice al fundador y a los vecinos. Lo que cada caso abre queda en `incident_log` (Super Admin › Sistema › Despliegues) con este archivo como `manual_ref`._

**Severidad:** alta · **caso:** `despliegue-malo`

## Cómo se nota
- La vigilancia de 10 minutos después de cambiar de versión ve pasar un umbral (Configuración › Despliegues): 5xx > 2 %, p95 > 1500 ms, 5 grupos de errores nuevos o 3 fallos seguidos de `/api/salud`.
- O la versión nueva no pasa la puerta de salud (3 respuestas buenas seguidas) y ni llega a servir.

## Qué hace el sistema solo
- **Vuelve sola** a la versión anterior (que siguió arrancada): nginx cambia de destino en segundos, se apaga la nueva, `deploy_releases` anota `vuelta_atras` con el motivo y lo medido, se abre el incidente y el barrido avisa al equipo (push y SMS).
- Si no pasó la puerta: «fallo», nada cambió para los vecinos.
- Si la configuración de nginx o el certificado de origen del commit no valen, el despliegue **para antes de migrar y de cambiar de versión**: «fallo» con el motivo, incidente abierto, y queda puesta la última configuración buena, comprobada (un reinicio de la máquina la levanta igual). Se reintenta a los 15 min.
- El mismo fallo repetido en cada intento es una sola fila, un incidente abierto y un aviso (lo último de cada intento está en `/estado/`). El siguiente despliegue que sale bien cierra solo los incidentes que abrieron los despliegues.
- Si al volver atrás nginx no acepta el cambio, la versión nueva NO se apaga (es la que sirve): incidente **crítico** y no se reintenta solo.
- El reporte diario cuenta las vueltas atrás de ayer. Las apps de las tiendas no se pueden volver atrás: su lanzamiento por fases se pausa (9u).

## Qué hace Claude
- Si `/estado/` dice «RECHAZADO … puerta de apertura», no es un despliegue malo: el commit tiene casillas abiertas en `docs/LAUNCH-CHECKLIST.md`. Se
  cierran en un commit nuevo (fase9-apertura.md §3.2, «La puerta de apertura»; no hay excepción).
- Si el motivo es de nginx: se arregla en un commit nuevo y se prueba con `bash pruebas/infra/despliegue-nginx.test.sh`. Si dice «NO reiniciar la máquina», la última buena tampoco pasa (algo del propio servidor): nginx sigue con lo que tiene en memoria; es lo primero que se arregla y, si hace falta, la máquina se reconstruye (`servidor-perdido.md`).
- Si el motivo es el certificado de origen: se firma de nuevo la solicitud de `/estado/csr.txt` y llega sellado (`certificado-vencido.md`). Si se quitó a propósito, se escribe: `TOLATINO_SIN_HTTPS_DE_ORIGEN=1` en `infra/produccion/entorno.conf`.
- `deploy.sh` a mano usa el mismo candado que el temporizador: si dice «hay otro despliegue en marcha», se espera a que termine.
- Ver el motivo en Sistema › Despliegues, reproducirlo en el sandbox, arreglarlo en un commit nuevo (nunca reescribir `produccion`) y pedir el OK otra vez.
- Si hace falta, cerrar el incidente a mano con lo que se hizo (si no, lo cierra el despliegue que sale bien).

## Qué se le dice al fundador
- «La versión de hoy volvió atrás sola a los N minutos (motivo). Los vecinos no vieron nada / vieron errores N minutos. El arreglo va en …»

## Qué se les dice a los vecinos
- Nada: la versión anterior siguió sirviendo.
