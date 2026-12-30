# F-2 · El Fogón: ventas con fecha (plan de una página)

Sale de `comida-pedidos-con-fecha.md`, parte 2 (KZ, LA, LB, LD). **En construcción desde el 26 dic (LG).** Migraciones: 1400 a 1414 (F-3 usa 1415 a 1429). Aquí va el motor; las pantallas son F-3 y F-4.

**Comparado (BU):** Hotplate (apertura a la hora, cantidad apartada en el carrito, topes que se suman, lista de espera, enlace de pago) y Eventbrite (existencia por fecha, compra con reloj, un solo proceso que
cobra y emite, y cancelar un evento con devolución a todos). De Hotplate se toma qué hace; de Eventbrite, cómo no vender de más.

## Cómo se construye
Los boletos ya resuelven lo difícil: apartar sin vender de más, reloj, cobrar al momento, lista de espera, cancelar para todos y pagarle al organizador después de la fecha. F-2 copia ese patrón sobre el pedido de Comida; los boletos no se tocan.

| Pieza | Qué cambia | Patrón en el código |
|---|---|---|
| Venta (1400) | `fogones`: título y foto, abre, cierra, privada, qué se ve antes de abrir, reloj del carrito, tope por persona, estado (borrador, programada, cerrada, cancelada). `fogon_dias` y `fogon_horas`: día, horas, tope de pedidos por hora y anticipación. «Abierta» y «agotada» se calculan, no se guardan | `lib/boletos.ts:54-81` |
| Cantidad (1401) | `fogon_productos` (precio y opciones propios; `quedan` total y, si se quiere, por día) y `fogon_grupos` (100 masas entre 5 productos). Dos cuentas por fila, `vendido` y `apartado`, y la regla `vendido + apartado <= hay` en la base. Las cajas surtidas descuentan cada sabor | `ticket_stock` (0108) |
| Carrito (1402) | `fogon_apartados`: de una cuenta, con líneas y precios fijos, hora y vencimiento. Al vencer vuelve solo; quien paga a tiempo lo convierte | `ticket_holds`; `apartar`, `vencerApartados` (`lib/boletos.ts:189`, `:364`) |
| Pedido | Nace **aceptado y cobrado**, con `operation_encargos.clase = 'fogon'`: fecha, zona, Cocina en su día y entrega ya funcionan (F-1). No pasa por `aceptar-solo.ts`. La 1400 amplía la restricción de `clase` y le da a `fogon` su propia rama en el disparador: no gasta el cupo de encargos ni el de F-1 | `lib/apertura.ts`, 1390 |
| Cobro | Se autoriza, se guarda el pedido, se captura. Si la captura falla, el pedido se anula, la cantidad vuelve y la tarjeta se suelta. Lo que quede a medias lo termina su propio barrido: un cobro con `transfer_group` se captura siempre con `capturarPlataforma`, y `fogon` queda fuera de los barridos que capturan con comisión de destino (`cobrarOperacion`, `encargos-ciclo.ts`) | `pagarBoletos` y `repararBoletos` (`lib/boletos.ts:432`, `:637`) |
| Pagarle al negocio | El cobro queda en la plataforma y se transfiere al día siguiente de cada día de entrega (regla 2 de KZ), con las reglas de «Liquidación». Antes de prender: «Lo recibes al día siguiente de entregar» | `lib/evt-liquidacion.ts:50-198` |
| Lista de espera (1403) | Por producto, en orden; ofrece un apartado con su reloj, solo si de verdad volvió cantidad | `lib/espera.ts` |
| Pedido a mano (1404) | El negocio lo arma; el enlace aparta la cantidad mientras vive, se usa una vez y vence. Para pagar hay que entrar con una cuenta (`operations.user_id` es obligatorio); antes, el enlace no enseña nombre, teléfono ni dirección | `fogon_apartados` sin cuenta hasta que se abre, con el enlace guardado como huella, no en claro |
| Cancelar y devolver | Todo pasa por `deber` y `saldar`, con una llave por pedido. Cancelar la venta marca primero y devuelve por tandas; si se corta, sigue donde iba | `lib/encargos.ts` (`devolverEncargo`), `lib/devolucion-sola.ts` |

## Reglas
1. **Hora de abrir y de cerrar:** las decide el reloj de la base, en la zona del negocio. El reloj del teléfono solo pinta.
2. **Apartar:** una sola transacción, con los candados siempre en el mismo orden: persona en esa venta, venta, grupo, producto, producto por día, hora. Pagar, vencer y cancelar usan el mismo. Si una línea no cabe, no se aparta nada. Manda el tope más estricto.
3. **Tope por persona:** cuenta lo pagado y lo apartado de esa cuenta en esa venta.
4. **Reloj:** 5 minutos de fábrica (3, 5, 10, 20, 30 o 60). No se alarga al cambiar el carrito. Una tarjeta que ya se está autorizando se respeta aunque el reloj llegue a cero.
5. **Precio:** se congela al apartar. Cargos del cliente, cada uno en su línea; comisión del 5 %, solo en `clase = 'fogon'` (LB); lo demás sigue en su tarifa.
6. **Cancelar:** el cliente, gratis hasta que cierran los pedidos; la cantidad vuelve a la venta. Después, solo el negocio, con devolución completa. Quien no recoge no recupera, y se dice antes de pagar. La cantidad la devuelve un solo disparador sobre `operations`, una vez, cancele quien cancele; lo ya cocinado (`no_recogido`, `enc_nadie`, `enc_no_llevado`) no vuelve (como en la 1392).
7. **Con pedidos dentro** no se mueve el día ni se baja la cantidad por debajo de lo vendido y apartado. Subirla llama primero a la lista de espera.
8. **Efectivo al recoger:** apagado de fábrica. Si se enciende, aparta igual y cuenta en los topes. A domicilio, solo con tarjeta y su repartidor. En cocina en casa no hay efectivo: la dirección saldría sin haber pagado.
9. **Fuera:** alcohol; negocio sin el permiso de cocina en casa que pide su estado; más de 60 días adelante.
10. **La dirección** de una cocina en casa no viaja al teléfono antes de confirmarse el pedido; antes, la zona.
11. **Entregar al recoger** pide el código de 4 dígitos o la identificación, con el cuadro de los apartados de Tiendas y sus intentos contados. El código nace con el pedido, y el servidor rechaza «Entregado» sin él por cualquier camino. Los pedidos normales de Comida y los de F-1 siguen como hoy.
12. **Plan gratis:** cuentan para los 10 pedidos al mes, y la venta lo avisa al crearla.

## Liquidación
- **Qué se paga:** lo entregado y lo cerrado como no recogido o nadie lo recibió. Lo que nadie cerró no se paga: aviso al negocio al día siguiente y, a los 3 días, a Colas.
- **Cuánto:** cobrado − devuelto − perdido en disputa − comisión del 5 % sobre los productos − impuesto y cargo de servicio que no son del negocio. Propina y envío propio, enteros para el negocio. Sale de las líneas guardadas del
  pedido; la prueba 20 la cuadra al centavo.
- **Una vez:** cada pedido entra en una sola liquidación (llave única por pedido). El retenido entra en una posterior, cuando se resuelve; nunca se recalcula una ya enviada.
- **Se retiene** por lo mismo que en eventos (seguridad, negocio nuevo, disputa del banco, devolución pendiente o fallida, cuenta que no cobra, modo) y además por reclamo abierto. Se paga por tramo de dueño.
- **Después de transferir** el cliente aún puede reclamar (7 días) y el banco disputar: lo devuelto se revierte de la transferencia o se resta de la siguiente, como `event_settlement_reversals`.
- **Sin cuenta de cobro lista** no se publica ni se cobra. **Cobros** le enseña al negocio lo retenido, lo transferido y por qué (hoy excluye los cobros con `transfer_group`), y Finanzas lo ve igual.

## Las 22 comprobaciones del plan y tres de la revisión (cada una es una prueba)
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
| 23 | Liquidación | sin entregar no se paga; con reclamo, espera y se paga una vez; devolver después de transferir no lo paga la plataforma |
| 24 | Corte entre guardar y capturar | se captura una vez y por el camino de la plataforma |
| 25 | Código al recoger | sin él no se entrega por ningún camino; los intentos se acaban |

De la 8, 9, 17, 18, 21 y 22 aquí se prueba el servidor; la pantalla, en F-3 y F-4.

**Guardián** `fogonSinSobreventa`, con su «al revés»: la base guarda la regla de cantidad, los candados van en orden, nada se cobra sin pedido, una llave por devolución, el 5 % solo en esta clase y el dinero sale después de entregar.
**Orden:** base y apartar; cobrar y reparar; cancelar y devolver; pagarle al negocio; lista de espera y enlace. **Revisión del plan (una ronda, otro modelo, 26 dic):** 13 hallazgos, todos dentro de este texto.
**Costo:** 5 a 6 horas en el plan aprobado; pagarle al negocio después de entregar puede sumar 1 o 2 (estimación).

## Dónde va
- **Fuera de F-2:** efectivo. Hoy en Comida un pedido en efectivo no deja cobro: no pagaría el 5 %. Apagado hasta decidirlo.
- **Hecho (26 dic):** base y apartar (1400), cobrar y reparar, publicar, cambiar, cerrar y cancelar con devolución (`lib/fogon.ts`, `lib/fogon-panel.ts`, `lib/fogon-recoge.ts`), avisos (1401). Prueba: `pruebas/e2e/fogon-f2.cjs`.
- **Hecho (26 dic):** pagarle al negocio (1402, `lib/fogon-liquidacion.ts`): al día siguiente de entregar, con sus esperas y sus reversas; aviso de lo que quedó sin cerrar. `fogonCobros` da lo que pintará la pantalla de Cobros (F-3). El impuesto se queda en la plataforma, en su línea (preguntado a Coordinación). Prueba: `pruebas/e2e/fogon-f2-dinero.cjs`.
- **Hecho (26 dic):** lista de espera y cambiar la hora (1403, `lib/fogon-espera.ts`); pedido a mano con enlace (1404, `lib/fogon-enlace.ts`). Prueba: `pruebas/e2e/fogon-f2-espera.cjs`. El mensaje de texto (17) es de F-4.
- **Hecho (26 dic):** guardián `fogonSinSobreventa` con su «al revés» (27 de 27); mapa de datos; revisión de otro modelo en dos miradas, con sus hallazgos corregidos. En verde: tipos, todos los guardianes, las tres pruebas de F-2 (también en una base recién sembrada) y las anteriores de lo tocado.
- **Reglas que quedaron escritas:** el reloj largo de un enlace o de un turno vale para el mismo carrito; con otro, el de la venta. El tope por persona no aplica al pedido que el negocio arma a mano. «Nadie lo recibió»: el envío y la propina quedan enteros al negocio. Una venta privada solo se abre con su enlace. Lo que el cliente escribe para un plato se borra del carrito al pagar, soltar o vencer. Un plato que se quita del menú deja de venderse en la venta.
- **Hecho (27 dic):** las pantallas (F-3, `fogon-f3.md`).
- **27 dic:** el reloj del pedido que va tarde (S-89) no lleva lo que se recoge de un Fogón: nadie marca «Listo» ahí y se lo devolvía todo a quien no pasaba. Queda «No estaba listo» en la ayuda, que detiene el pago; a domicilio, el reloj sigue.
