# Relevo · Autos y citas (31 dic)

Rama `claude/keen-mccarthy-tnz3yq`. Autos está **cerrada** (decisión KV): lo que aparezca va a LAUNCH, salvo un fallo de verdad.

## Lo primero al volver
Nada abierto a medias. Los tres últimos encargos están entregados a Integración y **ninguno está servido**; esta sesión no toca `main`.

| Pieza | Commit | Paquete | Migraciones |
|---|---|---|---|
| Seguridad · S-153 | `9cd2ba8b2aa8af65a297aeb4706adaa5424cab3b` | 20 | ninguna |
| Seguridad · S-155 (va encima de S-153) | `db436ccf9a9edef2e84cfbe4265c0f8a85f2d6e5` | 21 | ninguna |
| «No ha llegado nadie» (Hogar y Auto a domicilio) | `f75836673c32fe1ee8e4fa3ce6c4be3c88cdcfb1` | 22 | 1472 |

- Cada pieza se toma por su número de commit, no por la punta de la rama. La 1473 estaba reservada y no se usó.
- «No ha llegado nadie»: plan y reglas en `nadie-llego.md`. Si cambia `ayuda-cita.ts`, `citas-no-atendida.ts` o `citas-salidas.ts` antes de subir, País mira ese cambio.

## Qué deja S-155 para quien venga
Un renglón de auditoría de una clase nueva (`target_kind`) no sube sin clasificar: el guardián `loDelicadoTapadoAlEquipo` dice dónde está y qué falta.
- Con regla: un `when` en `AUDITORIA_DELICADA` (`apps/web/lib/delicado-equipo.ts`), y su fila en la función `renglones` de `pruebas/e2e/s99-delicado.cjs`.
- Sin nada reservado: en la lista `LIBRES_…` que le toque del mismo archivo; cada lista lleva su porqué en `SIN_RESERVA`.
- Si la clase se calcula en vez de estar escrita: en `CALCULADAS`, dentro del guardián, diciendo de dónde sale y en cuántos renglones.
- Una alerta de dinero nueva que hable de una operación añade su sujeto a `OPERACION_DE_LA_ALERTA`; si habla de un cobro, a `COBRO_DE_LA_ALERTA`.
- La regla no lee tablas con permisos por fila (cobros, mensajes): usa `cobro_reservado()` e `hilo_reservado()`. Por eso un renglón `chat_message` lleva `hilo` en `after`; sin él sale tapado.

## Probado y no probado
- **S-155:** tipos y guardianes enteros en verde; «al revés» 181 de 181; `s99-delicado` 705 de 705, también sobre base recién sembrada; 25 pruebas vecinas en verde. Regla vieja contra nueva en 5238 renglones: ninguno deja de taparse. Unida a `main` en `758a81ba2`, sus tres guardianes pasan. Tras el «al revés» y las vecinas solo cambió una línea de `s99-delicado`.
- **S-153 y «No ha llegado nadie»:** comprobadas en esta máquina; el detalle está en su commit y en su plan.
- **Sin probar:** ninguna de las tres ha pasado por el CI ni se ha visto servida. `s99-delicado` mira lo que contesta el servidor, no la pantalla.

## Espera al fundador (no frena)
- OK o ajuste a las cinco pantallas de «No ha llegado nadie» y a la regla del depósito.
- «Llamar» en su iPhone. Si va bien, se cierra su línea en LAUNCH («Citas a domicilio en Safari»).
- OK a las pantallas de «El error, junto al campo», del plazo de citas y de «Citas».
- Cancelar tarde con un trabajo aprobado y sin empezar: si se pierde el depósito normal o el entero.

## Después, sin empezar
- Los menores de Autos están en LAUNCH, con «Autos» al principio de la línea.
- `docs/ayuda/servicios-citas.md` (líneas 63 y 143): repasar que diga lo mismo que la app.
- Stripe de verdad antes de abrir.
