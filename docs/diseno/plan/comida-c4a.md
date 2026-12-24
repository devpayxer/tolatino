# Comida C-4a · Cocina viva (plan de una página)
24 dic. Decisión EA; reglas en `comida-completa.md` §4. **Es un plan: nada de esto está construido.** Migraciones 0703 a 0709. Va encima de P-3, que toca los mismos archivos y trae `cargos_de_lo_recibido`. Revisado contra el código por otro modelo el 24 dic: lo corregido ya está aquí.
**Comparado con:** DoorDash (minutos de cinco en cinco, «se acabó» con reemplazo o devolución, llamada si nadie contesta) y Uber Eats (motivo al rechazar, el cliente cancela gratis si va muy tarde). De Toast, que un pedido grande lo decide
una persona. Se toma lo mismo, con una diferencia: aquí el cambio de un plato nunca le cuesta más al cliente.

## Reglas (cada una es una prueba)
| # | Qué | Regla |
|---|---|---|
| 1 | Más minutos | De +5 a +30 por toque, hasta +60 en total, mientras no esté listo. Mueve la hora de estar listo y la de entrega, y avisa al cliente una vez por cambio. Se guarda la **primera** promesa y no se reescribe: las reglas de tardanza se cuentan desde ella. Con el viaje de DoorDash ya pedido, se avisa al cliente y a DoorDash no se le manda nada (no hay forma de cambiar su hora). No vale para encargos |
| 2 | Muy tarde | Pasados 30 minutos (dato) de la primera promesa, si no salió ni se entregó, el cliente cancela gratis y se le devuelve todo. En recoger: si no está «listo». Tampoco si ya se recogió, llegó el repartidor o se anotó el pago en caja. A los 20 minutos de tarde se avisa al negocio, para que marque lo que ya salió. Con un repartidor de DoorDash asignado, lo resuelve el equipo. Ni encargos ni pedidos repuestos |
| 3 | Se acabó un plato | Con el pedido aceptado y sin salir. El negocio lo quita o propone otro. El cliente tiene 5 minutos (dato): acepta, prefiere quitarlo o cancela todo gratis. Sin respuesta, se quita. Se puede quitar parte de la cantidad (3 de 50). Una propuesta abierta por línea; con una abierta no se marca listo ni en camino, y si DoorDash recoge, se quita. Con una disputa abierta, no se puede. El plato queda agotado en el menú si el negocio lo marca |
| 4 | El cambio nunca cuesta más | El reemplazo, con su impuesto, vale lo mismo o menos; si es más caro, el negocio lo da al precio del que se acabó. No puede tener opciones obligatorias, ser alcohol ni algo con permiso o edad, y enseña sus alérgenos o «el negocio no lo ha dicho» |
| 5 | Lo que se devuelve | Total anterior menos total nuevo, calculado entero con lo que queda (nunca «la parte del plato»): así las restas suman exacto. El cupón se conserva en proporción aunque baje de su mínimo; el cargo de servicio puede bajar, nunca subir, también ya cobrado; no nace el de pedido pequeño. Envío y propina no cambian. La comisión y el cargo vuelven al negocio y al cliente por su monto **exacto**, no en proporción al total. Nunca más de lo cobrado menos lo devuelto |
| 6 | Efectivo | No hay devolución: baja lo que paga al recibir. El total original no se reescribe (0434): el nuevo va en `adjusted_total_cents` y se lee por un solo sitio en cliente, panel, repartidor e informes |
| 7 | Si se quita todo | Es una cancelación del negocio, con su devolución entera, no un pedido de $0 |
| 8 | Motivo al rechazar | Obligatorio, de una lista: se acabó algo, muy ocupados, vamos a cerrar, no llegamos a esa dirección, otro. El cliente lee el motivo; «otro» no lleva texto libre |
| 9 | Cerrar por hoy | Primero cierra, con el candado `pedido:<negocio>`, y después enseña los vivos: terminarlos (lo normal) o cancelar cada uno con su motivo. Los programados para hoy también. Los de otro día y los encargos no se tocan |
| 10 | Pedido grande | Se pueden pedir hasta 99 de un plato (hoy 20). «Aceptar solo» no acepta si hay más de 20 de uno o si el subtotal pasa del monto que pone el negocio ($150 si no lo cambia). Un solo punto decide (`pedir.ts`, `auto`) |
| 11 | Nadie contesta | A los 5 minutos, una llamada, una sola vez, si el negocio dio su permiso y su número. Dice «tienes un pedido nuevo en To'Latino» y nada del cliente. Nace apagada por ciudad, con el tope de gasto de las llamadas |
| 12 | Cola del equipo | «Sin contestar ahora»: pedidos de Comida y Mercados con más de 3 minutos esperando, por ciudad, con el teléfono del negocio y cuánto falta para vencer |
| 13 | Costo de envío | En el panel, cualquier valor de $0 a $15 con el campo común de dinero (hoy solo 0, 2, 3, 4 y 5) |

## Dinero y carreras
- Candados: `pedido:<negocio>` → `persona:` → `payments` por id → `operations` → releer → anotar la devolución y la línea en la **misma** transacción → guardar → pasarela. Llave `falta-<línea>`.
- Se cruzan y gana uno: proponer y marcar «listo»; contestar y vencer; quitar y cancelar todo; quitar dos platos a la vez; muy tarde y salir a entregar; sumar minutos y cancelar.
- **Dos platos seguidos:** hoy solo cabe una devolución en camino por cobro. Cada plato quitado se anota ya como ajuste; una devolución junta lo que se debe y, si hay otra en camino, sale al cerrar esa. «Cancelar todo» también espera ahí y se termina solo.
- **Cobro sin capturar:** se baja lo retenido (`bajarLoRetenido`). Cancelar después no repone el plato que se acabó. Volver a pedir, ayuda y reponer no cuentan lo quitado.
- Tarjeta: el total cobrado no se reescribe; se devuelve. Recibo, informes, impuesto y nota de compra leen la línea quitada y la devolución. Falta algo (ayuda) no puede devolver otra vez un plato quitado.
- Lo aceptado por el cliente es el total que vio (S-48): la propuesta lleva cuánto se le devuelve y el servidor lo compara.

## La base
`operations`: `promised_at` (fija; en recoger, `ready_at`; en entrega, el fin de la ventana; las filas viejas quedan en null y no entran en la regla 2), `extra_min` (0 a 60) y `adjusted_total_cents` (solo por disparador). `operation_adjustments`, solo inserción, con ciudad y RLS:
línea, cantidad, comida, cupón, impuesto, cargo, comisión, total antes y después, devolución. Índice único de propuesta abierta por línea. `order_calls`, una por pedido. Índice para la regla 12. Los números (30, 20, 5, 60, 3), en `platform_config`.

## Piezas
1. **K1 · Sin dinero:** 1, 8, 9, 10, 12 y 13. 2. **K2a · Cancelar por tarde:** 2, con el núcleo de `pedido-cancelar.ts` y el cliente como un actor más. 3. **K2b · Se acabó un plato:** 3 a 7. 4. **K3 · La llamada:** 11, con el simulador; se enciende por ciudad.
Tres puntas en cada una: cliente, panel y Super Admin; ayuda ES/EN; avisos por la app y por el teléfono como los de hoy. Mercados toma 1, 9 y 12 en la misma pieza; su «se acabó» ya existe.
Guardianes, con su «al revés»: el plato quitado devuelve por una sola puerta, la primera promesa no se reescribe, lo que se paga en efectivo se lee por un solo sitio, lo agotado no vuelve al inventario y «aceptar solo» se decide en un sitio.
**Costo:** 10 a 12 horas y 20 % de los tokens de la semana.
