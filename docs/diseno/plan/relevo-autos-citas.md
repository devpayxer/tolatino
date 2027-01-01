# Relevo · Autos y citas (31 dic)

Rama `claude/keen-mccarthy-tnz3yq`. Autos está **cerrada** (decisión KV): lo que aparezca va a LAUNCH, salvo un fallo de verdad.

## Lo primero al volver
Nada abierto a medias. Los tres últimos encargos están entregados a Integración. **Los tres están servidos en el sandbox**: S-153 (432f4b2a8) y S-155 (e193e5538) el 31 dic, y «No ha llegado nadie» (d1ef521d7) el 1 ene. De esta última falta la pantalla de la persona, que lleva Cliente B: hasta entonces nadie puede pedirla. Esta sesión no toca `main`.

| Pieza | Commit | Paquete | Migraciones |
|---|---|---|---|
| Seguridad · S-153 | `9cd2ba8b2aa8af65a297aeb4706adaa5424cab3b` | 20, servida | ninguna |
| Seguridad · S-155 (va encima de S-153) | `930c820fbcf86ac531e955edaa4653e49c9b2d09` (sustituye a `db436ccf9`) | 21, servida | ninguna |
| «No ha llegado nadie» (Hogar y Auto a domicilio) | `f75836673c32fe1ee8e4fa3ce6c4be3c88cdcfb1` | 22, servida | 1472 |

- S-153 y S-155 son un commit cada una; «No ha llegado nadie» son varios, y el número de la tabla es solo el último (entra uniendo, no tomándolo suelto). La 1473 estaba reservada y no se usó.
- «No ha llegado nadie»: plan y reglas en `nadie-llego.md`. Si cambia `ayuda-cita.ts`, `citas-no-atendida.ts` o `citas-salidas.ts` antes de subir, País mira ese cambio.

## Qué deja S-155 para quien venga
Un renglón de auditoría de una clase nueva (`target_kind`) no sube sin clasificar: el guardián `loDelicadoTapadoAlEquipo` dice dónde está y qué falta.
- Con regla: un `when` en `AUDITORIA_DELICADA` (`apps/web/lib/delicado-equipo.ts`), y su fila en la función `renglones` de `pruebas/e2e/s99-delicado.cjs`.
- Sin nada reservado: en la lista `LIBRES_…` que le toque del mismo archivo; cada lista lleva su porqué en `SIN_RESERVA`.
- Si la clase se calcula en vez de estar escrita: en `CALCULADAS`, dentro del guardián, diciendo de dónde sale y en cuántos renglones.
- Una alerta de dinero con un sujeto nuevo tampoco sube sin clasificar: va en `OPERACION_DE_LA_ALERTA` o `COBRO_DE_LA_ALERTA`, con su fila en `ALERTAS` de la prueba, o en `SUJETO_SIN_OPERACION` (dentro del guardián) con su porqué. Si el sujeto no lleva su nombre escrito, en `SUJETO_SUELTO`. `money_alerts` se escribe solo desde `lib/dinero-alertas.ts`.
- La regla no lee tablas con permisos por fila (cobros, mensajes): usa `cobro_reservado()` e `hilo_reservado()`. Por eso un renglón `chat_message` lleva `hilo` en `after`; sin él sale tapado.

## Probado y no probado
- **S-155:** tipos y guardianes en verde; «al revés» 191 de 191; `s99-delicado` 910 de 910, también sobre base recién sembrada; 25 pruebas vecinas en verde (`din9t10`, a la segunda: la primera tropezó con una devolución que otra prueba dejó en esta base). Regla vieja contra nueva en 6625 renglones: ninguno deja de taparse. Las vecinas corrieron en `f11bc195f`; después cambió una línea del guardián. Leída por otro modelo hasta el commit final.
- **S-153 y «No ha llegado nadie»:** comprobadas en esta máquina; el detalle está en su commit y en su plan.
- **Sin probar:** «No ha llegado nadie» no se ha visto servida en pantalla. Comparada con d1ef521d7, todo su código está dentro; su corrida de `main` es la 53105789770. `s99-delicado` mira lo que contesta el servidor, no la pantalla.

## Espera al fundador (no frena)
- OK o ajuste a las cinco pantallas de «No ha llegado nadie» y a la regla del depósito.
- «Llamar» en su iPhone. Si va bien, se cierra su línea en LAUNCH («Citas a domicilio en Safari»).
- OK a las pantallas de «El error, junto al campo», del plazo de citas y de «Citas».
- Cancelar tarde con un trabajo aprobado y sin empezar: si se pierde el depósito normal o el entero.

## Después, sin empezar
- Los menores de Autos están en LAUNCH, con «Autos» al principio de la línea.
- Colas › Disputas de un cobro del reparto: su línea está en LAUNCH (31 dic).
- `docs/ayuda/servicios-citas.md` (líneas 63 y 143): repasar que diga lo mismo que la app.
- Stripe de verdad antes de abrir.
