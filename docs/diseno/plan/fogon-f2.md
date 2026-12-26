# F-2 · El Fogón: ventas con fecha (plan de una página)

Sale de `comida-pedidos-con-fecha.md`, parte 2 (KZ, LA, LB, LD). **No se construye hasta el aviso.** Migraciones: 1400 a 1414 (F-3 usa 1415 a 1429). Aquí va el motor; las pantallas son F-3 y F-4.

**Comparado (BU):** Hotplate (apertura a la hora, cantidad apartada en el carrito, topes que se suman, lista de espera, enlace de pago) y Eventbrite (existencia por fecha, compra con reloj, un solo proceso que
cobra y emite, y cancelar un evento con devolución a todos). De Hotplate se toma qué hace; de Eventbrite, cómo no vender de más.

## Cómo se construye
Los boletos ya resuelven lo difícil: apartar sin vender de más, reloj, cobrar al momento, lista de espera, cancelar para todos y pagarle al organizador después de la fecha. F-2 copia ese patrón sobre el pedido de Comida; los boletos no se tocan.

| Pieza | Qué cambia | Patrón en el código |
|---|---|---|
| Venta (1400) | `fogones`: título y foto, abre, cierra, privada, qué se ve antes de abrir, reloj del carrito, tope por persona, estado (borrador, programada, cerrada, cancelada). `fogon_dias` y `fogon_horas`: día, horas, tope de pedidos por hora y anticipación. «Abierta» y «agotada» se calculan, no se guardan | `lib/boletos.ts:54-81` |
| Cantidad (1401) | `fogon_productos` (precio y opciones propios; `quedan` total y, si se quiere, por día) y `fogon_grupos` (100 masas entre 5 productos). Dos cuentas por fila, `vendido` y `apartado`, y la regla `vendido + apartado <= hay` en la base. Las cajas surtidas descuentan cada sabor | `ticket_stock` (0108) |
| Carrito (1402) | `fogon_apartados`: de una cuenta, con líneas y precios fijos, hora y vencimiento. Al vencer vuelve solo; quien paga a tiempo lo convierte | `ticket_holds`; `apartar`, `vencerApartados` (`lib/boletos.ts:189`, `:364`) |
| Pedido | Nace **aceptado y cobrado**, con `operation_encargos.clase = 'fogon'`: fecha, zona, Cocina en su día y entrega ya funcionan (F-1). No pasa por `aceptar-solo.ts` | `lib/apertura.ts`, 1390 |
| Cobro | Se autoriza, se guarda el pedido, se captura. Si la captura falla, el pedido se anula, la cantidad vuelve y la tarjeta se suelta. Lo que quede a medias lo termina el barrido | `pagarBoletos` y `repararBoletos` (`lib/boletos.ts:432`, `:637`) |
| Pagarle al negocio | El cobro queda en la plataforma y se transfiere después de entregar, por día de venta | `lib/evt-liquidacion.ts:50-198` |
| Lista de espera (1403) | Por producto, en orden; ofrece un apartado con su reloj, solo si de verdad volvió cantidad | `lib/espera.ts` |
| Pedido a mano (1404) | El negocio lo arma; el enlace aparta la cantidad mientras vive, se usa una vez y vence | `fogon_apartados` sin cuenta, con el enlace guardado como huella, no en claro |
| Cancelar y devolver | Todo pasa por `deber` y `saldar`, con una llave por pedido. Cancelar la venta marca primero y devuelve por tandas; si se corta, sigue donde iba | `lib/encargos.ts` (`devolverEncargo`), `lib/devolucion-sola.ts` |

## Reglas
1. **Hora de abrir y de cerrar:** las decide el reloj de la base, en la zona del negocio. El reloj del teléfono solo pinta.
2. **Apartar:** una sola transacción, con los candados siempre en el mismo orden (venta, grupo, producto, hora). Si una línea no cabe, no se aparta nada. Manda el tope más estricto.
3. **Tope por persona:** cuenta lo pagado y lo apartado de esa cuenta en esa venta.
4. **Reloj:** 5 minutos de fábrica (3, 5, 10, 20, 30 o 60). No se alarga al cambiar el carrito. Una tarjeta que ya se está autorizando se respeta aunque el reloj llegue a cero.
5. **Precio:** se congela al apartar. Cargos del cliente, cada uno en su línea; comisión del 5 %, solo en `clase = 'fogon'` (LB); lo demás sigue en su tarifa.
6. **Cancelar:** el cliente, gratis hasta que cierran los pedidos; la cantidad vuelve a la venta. Después, solo el negocio, con devolución completa. Quien no recoge no recupera, y se dice antes de pagar.
7. **Con pedidos dentro** no se mueve el día ni se baja la cantidad por debajo de lo vendido y apartado. Subirla llama primero a la lista de espera.
8. **Efectivo al recoger:** apagado de fábrica. Si se enciende, aparta igual y cuenta en los topes. A domicilio, solo con tarjeta y su repartidor.
9. **Fuera:** alcohol; negocio sin el permiso de cocina en casa que pide su estado; más de 60 días adelante.
10. **La dirección** de una cocina en casa no viaja al teléfono antes de confirmarse el pedido; antes, la zona.

## Las 22 comprobaciones (cada una es una prueba)
| # | Qué se prueba | Cómo |
|---|---|---|
| 1 | Dos personas, la última docena | 20 a la vez sobre 1: entra una, ninguna retención de más |
| 2 | Pedido justo al cerrar | un segundo antes entra; un segundo después no, con la pantalla abierta |
| 3 | Se agota mientras paga | sin cobro, tarjeta suelta y se le dice |
| 4 | Cancelar la venta con pedidos cobrados | se corta el proceso a mitad y se repite: una devolución por pedido |
| 5 | Inventario y Cocina de hoy | no bajan; el pedido sale en su día |
| 6 | Cambio de hora y medianoche | venta que cruza el 14 de marzo de 2027 y horario de 6 PM a 1 AM |
| 7 | Negocio oculto, suspendido, cerrado o sin permiso | no entra nadie más; lo pagado sigue su regla |
| 8 | Quién ve las listas | solo «Hoy y pedidos»; el repartidor, lo suyo; otro negocio, nada |
| 9 | Aviso a todos | uno por persona, sin datos de otra |
| 10 | Carrito con venta y menú de hoy | no se mezclan, ni mandando la petición a mano |
| 11 | Encargos y pedidos para otro día | sus pruebas pasan sin tocarlas |
| 12 | Reloj del carrito | vence y vuelve una vez; quien pagó en el último segundo no lo pierde |
| 13 | Apertura | 200 a la vez al abrir sobre 60: 60 vendidas, ninguna antes de la hora |
| 14 | Lista de espera | en orden; no promete lo que ya no hay |
| 15 | Tope por persona | dos pedidos y un carrito abierto suman |
| 16 | Enlace de pago | sirve una vez, vence y suelta la cantidad; dos teléfonos a la vez, un cobro |
| 17 | Mensaje de texto | solo a quien lo aceptó; con salida. Sin Telnyx, no se manda y se dice |
| 18 | Tarjeta de la venta | nunca enseña un día pasado |
| 19 | Dirección de una casa | no está en la respuesta del servidor antes de confirmar |
| 20 | Cargos | suman exactamente el total cobrado, al centavo |
| 21 | Promociones | pagar sin aceptarlas no apunta a nadie |
| 22 | Cambiar la hora | mismo día, respeta el tope y no cambia lo cobrado |

De la 8, 9, 17, 18, 21 y 22 aquí se prueba el servidor; la pantalla, en F-3 y F-4.

## Por decidir antes de construir
1. **Dónde espera el dinero.** Se propone que quede en la plataforma hasta entregar, como los boletos: si el negocio no cumple, hay con qué devolver. La otra forma, la de Comida hoy, lo manda a la cuenta del negocio al cobrar y no cumple la regla 2 del plan.
2. **Cuándo se le transfiere.** Se propone al día siguiente de cada día de entrega, sin los pedidos con un reclamo abierto.

**Guardián** `fogonSinSobreventa`, con su «al revés»: la base guarda la regla de cantidad, los candados van en orden, nada se cobra sin pedido, una llave por devolución, el 5 % solo en esta clase y el dinero sale después de entregar.
**Orden:** base y apartar; cobrar y reparar; cancelar y devolver; pagarle al negocio; lista de espera y enlace. El plan de dinero lo lee antes otro modelo, una ronda.
**Costo:** 5 a 6 horas en el plan aprobado; pagarle al negocio después de entregar puede sumar 1 o 2 (estimación).
