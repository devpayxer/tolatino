# Relevo · Iglesias y Vida Nocturna (24 dic)

Rama `claude/carril-iglesias-noche`. El código entregado a Integración es el del commit que trae esta versión del documento. Las dos categorías siguen
apagadas. Planes: `iglesias-completa.md` y `noche-completa.md`. Decisiones: GV, GS y JV.

## Lo primero al volver
Pedido por la coordinadora, sin hacer: comprobar que el aviso de «No llegaron» marcado la misma noche (`noche_nollego`) diga claro «Si sí fuiste, dilo aquí», con su botón.
Ese caso se queda como está: aviso al momento con el monto, y Ayuda.

Nada abierto a medias. S-83 (dinero, Noche) está hecha: migración 1104, prueba por la pantalla `noche-no-llegaron`, casos finos y carreras en
`noche-cuentas`, guardián `nocheCuentas` y su «al revés».

## Hecho
| Pieza | Qué es | Migraciones |
|---|---|---|
| Ig-2 | Precios de verdad (ya entregada antes); la 1020 trae también las respuestas y fechas | 1020, 1021 |
| Ig-6 | Turno de despensa; interruptor `iglesias.turnos`, apagado | 1025–1028 |
| Ig-7 | Aviso de velorio; interruptor `iglesias_velorio`, apagado | 1029–1032 |
| No-1 | Cuentas y avisos de la mesa, con S-48, S-62, S-83 y la mesa de S-46. Completa | 1102, 1103, 1104 |
| S-70 en Noche | Marcar la llegada a su hora; trae `lib/ya-es-hora.ts` de Servicios | 0607 |
| No-3, parte | 207 servicios sugeridos cargados y apagados | 1100 |
| Programa de la semana y día cerrado (Noche) | Parte de No-8 | 1101 |

## Decidido por la coordinadora (24 dic, reversible). El 1 está hecho; los demás, SIN construir salvo lo que diga cada uno
1. Noche: si el cliente calla, vale lo que diga el local, siempre que al cliente se le avise con su monto y tenga 48 horas para decir que sí llegó.
   **Hecho con S-83** para la mesa que nadie marcó. Letra KB (1). Las 48 horas corren desde que el aviso le llega al teléfono o lo abre; si no hay forma de que le llegue,
   decide el equipo. «No llegaron» marcado la misma noche sigue como estaba: aviso al momento con el monto y Ayuda, sin esas 48 horas.
2. Noche: si el cobro falla y la retención caduca, se queda como está (aviso 48 h antes).
3. Noche: la mesa de antes dice «El local te confirma si el cover está incluido».
4. Velorio: el permiso de la familia, 12 meses. Ya está así.
5. Velorio: pasado el tope de «Quitar este aviso» lo mira una persona. Ya está así; falta el aviso a la guardia.
6. Velorio: «Quitar ya», que saca el aviso y el nombre del público en el momento; el registro queda solo para el equipo.
7. Velorio: si el equipo escondió uno, otro con el mismo nombre no sale hasta que lo revise una persona.

**Para encender Iglesias hacen falta:** 6 y 7, restaurar copias sin que vuelva lo borrado (Pendientes), la línea de privacidad de Ig-6 e Ig-7 y el abogado.

## Al juntar con otros carriles
- **Cursos, S-50** (`9b94c6d2d`): `cancelarNocheNegocio` recibe `pagar`; cambian `nocheCancelarNeg` y `NocheReservas.tsx`. Se conservan los dos lados.
  `inscribirme` pide `visto { total: 0, deposito: 0 }`: añadirlo en las pruebas de Iglesias que llamen al motor.
- **Alta** (`eb06aab1f`): `limpiarFe` en `alta-catalogo.ts:102` necesita el quinto argumento de Ig-2 y nuestra línea de guardián, en el mismo commit.
  Nos toca a nosotros.
- **Servicios, S-70**: su ajuste posterior no está en esta rama. `contestarAdelanto` y `adelantoAbierto` reciben el mismo `cuando` que `yaEsHora`, y
  cada entrada de MARCA lleva también el «que» (`:hecho` o `:falto`).
- **País** (`74b13e1d4`): `formaExigir` va antes de `pasarela.retener(` en `reservarNoche` (guardián `formasPorLugar`).
- **S-46, segunda parte**: espera `lib/frenar.ts` de Planes.
- Los tiempos de los «al revés» los mide Integración. `mapa_datos.sql` y las cadenas se regeneran, no se juntan a mano.

## Probado y no probado
- En verde aquí: las pruebas de cada pieza. Sobre base recién sembrada, once; no todas sobre el último commit (después solo cambiaron los botones de la
  página del aviso, su prueba y un caso «al revés»).
- Guardianes: un rojo, `dirigidaEnPartes` (25 suites «al revés» sin medir).
- **Sin correr:** la batería completa, los 9 dispositivos y todo lo de arriba junto con los otros carriles.
- **Sin otra mirada:** los arreglos hechos tras la revisión de Ig-7 (esconder un aviso) y de S-70 (cancelar una mesa ya marcada).

## Menores conocidos de S-83 (para LAUNCH)
- Un depósito solo retenido puede esperar hasta unos 6 días entre las tres esperas de 48 h; la tarjeta suelta a los 7. Si se suelta, pierde el local, no el cliente.
- «Marcar todo como leído» cuenta como haber abierto el aviso. Un SMS en reintento cuenta como salido; si al final falla, al vencer decide el equipo.

## Después, sin empezar
No-2 (exigir la edad y añadir NEG-NOCHE a `catalog_age_ready`), resto de No-3, No-5, No-6, No-7, No-9, Ig-3, Ig-5, Ig-8.

## Para volver a levantar
`bash pruebas/servir/base.sh` y `bash pruebas/servir/servir.sh completo`. `noc4d` ya ejecuta `noc4c`; gratis-motores no corre a la vez que otras de Noche.
`fe-turnos` no corre de 11:40 PM a 12:30 AM de Pensilvania.
