# La ayuda de dinero contra la app (23 dic)

**Qué es:** 50 artículos de `docs/ayuda` sobre dinero (cobros, devoluciones, cancelar, planes, boletos, reparto, conciliación) cotejados contra el código de `main` 73d51a16. El Compa contesta con estos artículos: cada frase falsa es una respuesta falsa.
**Cómo:** cada lote lo cotejó Sonnet contra el código; Opus intentó tumbar cada hallazgo, corrigió el texto propuesto cuando tampoco era exacto y añadió lo que faltó. De 164 hallazgos, 2 se tumbaron; quedan 162 (128 confirmados por el revisor y 34 hallados por él). Quien orquesta comprobó a mano tres en el código.
**Qué no es:** no cambia ningún artículo. Cada dueño pega el texto con su próxima pieza. Lo marcado «¿app?» puede ser un fallo de la app y no del artículo: decide el dueño. Un punto de permisos va por privado a la coordinadora y no está aquí.

| Dueño | Frases | Frenan abrir |
|---|---|---|
| Productos | 37 | 12 |
| Pendientes | 27 | 7 |
| Planes | 11 | 4 |
| Hogar 2 | 4 | 3 |
| Super Admin | 24 | 1 |
| Tiendas | 7 | 1 |
| Comida 2 | 17 | 8 |
| Cursos | 5 | 3 |
| Coordinadora (sin dueño claro) | 30 | 13 |

# Productos

**Primero, donde lo que falla parece la app y no el artículo** (decide: arreglas la app y el artículo queda, o pegas el texto):
- pagos-y-movimientos.md:8: No todos se abren: el mapa de rutas de apps/web/lib/movimientos.ts:13-16 no tiene 'market_order' (pedidos del mercado, que sí generan cobros), así que esos movimientos salen sin enlace (href null; Pagos.tsx: chev false). Es un hueco del código; si se arregla, 
- pagos-y-movimientos.md:21: Pagos.tsx (apps/web/app/(app)/cuenta/pagos/Pagos.tsx:37) muestra como «Devolución en camino» toda devolución que no está en 'done', también las 'failed' (refunds admite pending, done y failed). Una devolución fallida (pagar-con-tarjeta.md:45: «queda fallida y 
- pagos-y-movimientos.md:28: Una retención del mercado (estimado más un 10 %), de una fiesta o de un plan sale sin enlace: RUTA no tiene market_order, party ni plan (apps/web/lib/movimientos.ts:13-16), así que href queda null. Las retenciones del mercado son de las más comunes (hay 22 cob

## docs/ayuda/ayuda-con-el-pedido.md
**L8 (ES y EN)**
- Dice: **Algo no salió bien** (en boletos, **Un problema con el pago**) te trae a este formulario de siempre. (EN, línea 57-58: Something went wrong)
- Pasa: En un pedido la opción de la hoja se llama «Algo no está bien» / «Something is wrong»; «Algo no salió bien» es para citas y reservas (apps/web/lib/compa/hoja.ts:96-98).
- ES: **Algo no está bien** te trae a este formulario de siempre.
- EN: **Something is wrong** brings you to this usual form.
**L18 (ES y EN)**
- Dice: **To'Latino** (Super Admin › Soporte = cola «Ayuda con pedidos y citas», plazo 24 h) (también línea 4 y EN línea 68: Super Admin › Support)
- Pasa: La cola está en Super Admin › Colas, no en Soporte; Soporte solo enlaza a ella (apps/web/app/admin/SoporteAdmin.tsx:291; lib/colas.ts:19).
- ES: **To'Latino** (Super Admin › Colas › «Ayuda con pedidos y citas», plazo 24 h)
- EN: **To'Latino** (Super Admin › Queues › "Order and booking help", 24-hour deadline)
**L25 (ES y EN) · FRENA ABRIR**
- Dice: | Sigue en camino y lleva más de 1 hora | En tu pedido sale **No me llegó**. Es el único motivo por ahora, y puedes pedir que te devuelvan el dinero o solo avisar. | (EN, línea 76: Still on its way after more than 1 hour)
- Pasa: Solo vale para lo que reparte el negocio o su repartidor. Si el pedido lo lleva DoorDash, «No me llegó» no sale mientras va en camino: EN_CAMINO_SQL excluye DoorDash (apps/web/lib/entrega-tarde-comun.ts:35-39; lib/ayuda.ts:36; app/(app)/pedido/[num]/Pedido.tsx:121,295). Los encargos con fecha van por su franja, no por 1 hora.
- ES: | Lo reparte el negocio o su repartidor, sigue en camino y lleva más de 1 hora (en un encargo con fecha, cuando pasa su franja) | En tu pedido sale **No me llegó**. Es el único motivo por ahora, y puedes pedir que te devuelvan el dinero o solo avisar. Si lo lleva DoorDash, este botón no sale mientras va en camino. |
- EN: | The business or its driver delivers it, and it is still on its way after more than 1 hour (for a special order with a date, once its window passes) | Your order shows **It never arrived**. It is the only reason for now, and you can ask for your money back or just let them know. If DoorDash is delivering it, this button does not show while it is on its way. |
**L41 (ES y EN)**
- Dice: a la misma dirección o para recoger. (EN, líneas 91-92: to the same address or for pickup)
- Pasa: «Que me lo repongan» solo se ofrece en pedidos con delivery (apps/web/lib/ayuda.ts:80, repone = delivery y entregado; app/(app)/pedido/[num]/ayuda/Ayuda.tsx reponer), así que la reposición va a la misma dirección; un pedido de recoger no puede pedirla.
- ES: a la misma dirección (solo se puede pedir en pedidos con delivery).
- EN: to the same address (it can only be requested on delivery orders).
## docs/ayuda/ayuda-con-el-pedido-y-la-compra.md
**L9 (ES y EN)**
- Dice: **Algo no salió bien** (en boletos, **Un problema con el pago**) te trae a este formulario de siempre. (EN, línea 56: Something went wrong)
- Pasa: Los pedidos del mercado y los apartados son del grupo «pedido»: la opción se llama «Algo no está bien» / «Something is wrong» (apps/web/lib/compa/hoja.ts:27,96-98).
- ES: **Algo no está bien** te trae a este formulario de siempre.
- EN: **Something is wrong** brings you to this usual form.
**L15 (ES y EN) · FRENA ABRIR**
- Dice: Mercado: ... · llegó tarde · **no me llegó** (si era con envío) · otra cosa. (EN, línea 62: **it never arrived** (if it was a delivery))
- Pasa: Con el pedido entregado, «No me llegó» solo sale si el envío lo llevó el negocio. entregaDe define envio = mode delivery and not CON_DOORDASH_SQL (apps/web/lib/entrega-tarde.ts:17), y motivosCompra quita 'nollego' cuando envio es falso (lib/ayuda-cita.ts:83). Si DoorDash lo entregó, ese motivo no está.
- ES: - Mercado: el peso no me cuadra · faltó algo · no estaba fresco · cambiaron algo sin preguntar · no cobraron el precio del estante · llegó tarde · **no me llegó** (si te lo llevó el negocio; no sale si lo llevó DoorDash) · otra cosa.
- EN: - Market: the weight doesn't add up · something was missing · it wasn't fresh · they swapped something without asking · they didn't charge the shelf price · it arrived late · **it never arrived** (if the business delivered it; it does not show if DoorDash delivered it) · something else.
**L18 (ES y EN)**
- Dice: 2. Cuentas qué pasó (15 letras o más) y, si quieres, cuánto. (EN, línea 65: and, if you want, how much)
- Pasa: En el mercado y la tienda no hay campo de monto: solo sale con los motivos cobro, more, ver, mudar o precio, y ninguno es de compras (apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:307,350; lib/ayuda-cita.ts MOTIVOS merc/tienda).
- ES: 2. Cuentas qué pasó (15 letras o más).
- EN: 2. You tell us what happened (15 characters or more).
**L39 (ES y EN) · FRENA ABRIR**
- Dice: | Tu envío sigue en camino | **No me llegó** sale en el mercado después de 1 hora, y en la tienda al pasar el máximo de días que dijo más 2. Mientras siga en camino es el único motivo. | (EN, línea 86)
- Pasa: Si el envío lo lleva DoorDash, «No me llegó» no sale: la condición de «en camino» excluye DoorDash (apps/web/lib/entrega-tarde-comun.ts:35-39).
- ES: | Tu envío sigue en camino | Si lo reparte el negocio, **No me llegó** sale en el mercado después de 1 hora, y en la tienda al pasar el máximo de días que dijo más 2. Mientras siga en camino es el único motivo. Si lo lleva DoorDash, no sale mientras va en camino. |
- EN: | Your delivery is still on its way | If the business delivers it, **It never arrived** shows after 1 hour at a market, and at a store once the maximum number of days it gave plus 2 has passed. While it is on its way it is the only reason. If DoorDash is delivering it, it does not show while it is on its way. |
## docs/ayuda/cliente-cargo-de-servicio.md
**L15 (ES y EN)**
- Dice: En **Tu pedido** y en el recibo por correo salen las mismas líneas, con lo que se cobró.
- Pasa: El recibo por correo solo existe para el pedido de comida (apps/web/lib/correo/recibos.ts:22-25, o.kind = 'order'); el mercado no manda recibo (lib/repartidor.ts:342, !merc). Además solo se manda con el correo verificado y los recibos encendidos (recibos.ts:18).
- ES: En **Tu pedido** salen las mismas líneas, con lo que se cobró. En un pedido de comida también van en el recibo por correo (si tu correo está verificado y tienes los recibos encendidos).
- EN: **Your order** shows the same lines, with what was charged. For a food order they are also in the email receipt (if your email is verified and you have receipts turned on).
**L27 (ES y EN) · FRENA ABRIR**
- Dice: **Ya enviado, el precio no cambia:** lo que pagaste (subtotal, envío, propina, descuento e impuesto) queda fijo con tu pedido; si algo se devuelve, sale como devolución aparte.
- Pasa: En el mercado lo cobrado sí puede ser distinto de lo pedido: se cobra el peso real y los cambios que apruebas (incluido «más» con una segunda retención) y se libera el resto (apps/web/lib/mercado.ts:383-386 y 396-414). El mismo artículo lo dice en la línea 30 para el cargo.
- ES: **Ya enviado, los precios no cambian:** el envío, la propina y los precios quedan fijos con tu pedido. En el mercado, lo que va por peso se cobra por el peso real y los cambios que tú apruebas cambian el total; si algo se devuelve, sale como devolución aparte.
- EN: **Once sent, prices don't change:** delivery, tip and prices stay fixed with your order. At a market, items by weight are charged by their real weight and the changes you approve change the total; if something is refunded, it shows as a separate refund.
## docs/ayuda/disputas.md
**L15 (ES y EN)**
- Dice: Al final le llega el resultado (ganada o perdida).
- Pasa: Cuando el equipo usa «Aceptar devolución», la disputa queda 'accepted' y el negocio no recibe aviso de resultado (apps/web/lib/disputas.ts:152-154 solo avisa 'won' o 'lost'; aceptarDisputa :351-370 no avisa; el cierre posterior encuentra el estado final). En Cobros ve la etiqueta DEVUELTO (app/panel/Cobros.tsx:18).
- ES: Cuando el banco decide, le llega el resultado (ganada o perdida). Si To'Latino acepta la devolución, no llega otro aviso: en Cobros sale DEVUELTO.
- EN: When the bank decides, it gets the result (won or lost). If To'Latino accepts the refund, there is no further notice: Payouts shows REFUNDED.
**L38 (ES y EN)**
- Dice: desde qué cuenta se compró y lo ya devuelto (y, si entró, la hora y la puerta del escaneo).
- Pasa: La evidencia de boletos solo dice «usado en la puerta (entró)»: no lleva hora ni puerta del escaneo; la hora que aparece es la de transferencia, devolución, cancelación o anulación (apps/web/lib/disputas.ts:189-203). La línea 81 (inglés) dice lo mismo.
- ES: desde qué cuenta se compró y lo ya devuelto (cada boleto que entró sale como usado en la puerta).
- EN: from which account it was bought and what was already refunded (each ticket that got in shows as used at the door).
**L57 (EN)**
- Dice: sees it in Payouts with the label IN DISPUTE
- Pasa: La etiqueta en inglés es «DISPUTED» (apps/web/app/panel/Cobros.tsx:18).
- ES: lo ve en Cobros con la etiqueta EN DISPUTA
- EN: sees it in Payouts with the label DISPUTED
## docs/ayuda/pagar-con-tarjeta.md
**L16 (ES y EN) · FRENA ABRIR**
- Dice: **Se cobra cuando el negocio acepta**; si no lo acepta en 10 minutos, lo rechaza o el cliente lo cancela antes, **se libera completo**.
- Pasa: Los 10 minutos valen para un pedido normal (comida o mercado). Un encargo (pedido para otro día) tiene el plazo de respuesta del negocio, de hasta 24 horas, y la retención sigue hasta entonces: apps/web/lib/pedir.ts:643 (coalesce($33, now() + 10 min)) y :659 (E.respondBy); docs/ayuda/encargos-de-comida.md:25.
- ES: **Se cobra cuando el negocio acepta**; si no lo acepta en 10 minutos (un encargo para otro día tiene su propio plazo, de 24 horas como mucho), lo rechaza o el cliente lo cancela antes, **se libera completo**.
- EN: **It is charged when the business accepts**; if the business doesn't accept it within 10 minutes (a special order for another day has its own deadline, 24 hours at most), declines it, or the customer cancels before, **it is released in full**.
**L16 (ES y EN) · FRENA ABRIR**
- Dice: Al enviar, **se retiene el total** en la tarjeta. **Se cobra cuando el negocio acepta**
- Pasa: Esto no vale en el mercado, que el mismo artículo incluye en la línea 36. Allí se retiene el estimado más un 10 % de lo que va por peso (apps/web/lib/mercado.ts:268), no el total. No se cobra al aceptar: liquidarMercado (mercado.ts:394) cobra lo real cuando el cliente toca «Está bien, cobrar» (:821), cuando se entrega o se recoge (:1016; repartidor.ts:340; :341 con DoorDash) y libera el resto (docs/ayuda/pedido-del-mercado.md:18 y :27). Además, «se cobra al enviar» con aceptación al instante no 
- ES: Al enviar, **se retiene el total** en la tarjeta (en el mercado, el estimado más un 10 % de lo que va por peso). **Se cobra cuando el negocio acepta** (en el mercado, se cobra lo real cuando apruebas el peso o al entregar o recoger, y se libera el resto).
- EN: When you send it, **the total is held** on the card (at a market, the estimate plus 10% of what is sold by weight). **It is charged when the business accepts** (at a market, the real amount is charged when you approve the weight or on delivery or pickup, and the rest is released).
**L22 (ES y EN) · FRENA ABRIR**
- Dice: el envío y la propina van completos al negocio; el cargo de la tarjeta sale de esa comisión.
- Pasa: Con entrega por DoorDash, el costo del viaje y la propina entera salen de lo cobrado al negocio (apps/web/lib/cobros.ts:1512, neto = cobrado - devuelto - comisión - viajes - drive; app/panel/Cobros.tsx, línea VIAJES DOORDASH). Con repartidor de To'Latino, la parte del viaje que cubre el negocio también se descuenta (lib/reparto-paga.ts:14-16).
- ES: el envío y la propina van completos al negocio cuando entrega su propio equipo (si lleva el pedido DoorDash, el viaje y la propina se descuentan; si el negocio cubre viajes de un repartidor, esa parte también); el cargo de la tarjeta sale de esa comisión.
- EN: delivery and tip go in full to the business when its own team delivers (if DoorDash carries the order, the trip and the tip are deducted; if the business covers trips of a driver, that part is too); the card's processing charge comes out of that fee.
**L38 (ES y EN)**
- Dice: | Tu banco no confirma («No fui yo») | No hay pedido ni cobro: prueba con otra tarjeta. |
- Pasa: El botón «No fui yo» solo existe en el simulador del sandbox (apps/web/app/(app)/pago/Verificacion.tsx:89, modo === "simulador"). Con Stripe real la persona confirma o no en la ventana de su banco, o cierra la hoja.
- ES: | Tu banco no confirma (o cierras sin confirmar) | No hay pedido ni cobro: prueba con otra tarjeta. |
- EN: | Your bank doesn't confirm (or you close without confirming) | There is no order and no charge: try another card. |
**L60 (ES y EN)**
- Dice: Confírmalo en la hoja y la cita sale con ese mismo depósito; si dices «No fui yo», no hay cita ni cobro.
- Pasa: No hay botón «No fui yo» fuera del simulador (apps/web/app/(app)/pago/Verificacion.tsx:89). La línea 116 (inglés) dice lo mismo.
- ES: Confírmalo en la hoja y la cita sale con ese mismo depósito; si no lo confirmas, no hay cita ni cobro.
- EN: Confirm it in the sheet and the booking goes through with that same deposit; if you don't confirm it, there is no booking and no charge.
## docs/ayuda/pagos-y-movimientos.md
**L8 (ES y EN) · ¿app?**
- Dice: Toca uno para abrir su orden y su recibo.
- Pasa: No todos se abren: el mapa de rutas de apps/web/lib/movimientos.ts:13-16 no tiene 'market_order' (pedidos del mercado, que sí generan cobros), así que esos movimientos salen sin enlace (href null; Pagos.tsx: chev false). Es un hueco del código; si se arregla, la frase queda cierta.
- ES: Toca uno para abrir su orden y su recibo (los de un pedido del mercado, una fiesta o un plan todavía no se abren desde aquí: búscalos en Mi cuenta).
- EN: Tap one to open its order and its receipt (market orders, parties and plans do not open from here yet: find them in My account).
**L21 (ES y EN)**
- Dice: Pedimos la devolución a tu banco: tarda de 5 a 10 días hábiles en verse.
- Pasa: La app promete 3 a 5 días hábiles para las devoluciones de pedidos, citas, boletos y demás (apps/web/app/(app)/pago/MetodoPago.tsx:190; app/(app)/pedido/[num]/ayuda/Ayuda.tsx:91; app/admin/Transacciones.tsx:236), igual que pagar-con-tarjeta.md:25. Solo la devolución de un patrocinio dice 5 a 10 (packages/db/migrations/0175_patrocinio_devoluciones.sql:224). Las líneas 50 (inglés) repiten el 5 a 10.
- ES: Pedimos la devolución a tu banco: suele verse en 3 a 5 días hábiles, según tu banco.
- EN: We asked your bank for the refund: it usually shows in 3 to 5 business days, depending on your bank.
**L21 (ES y EN) · FRENA ABRIR · ¿app?**
- Dice: | Devolución en camino | Pedimos la devolución a tu banco: tarda de 5 a 10 días hábiles en verse. |
- Pasa: Pagos.tsx (apps/web/app/(app)/cuenta/pagos/Pagos.tsx:37) muestra como «Devolución en camino» toda devolución que no está en 'done', también las 'failed' (refunds admite pending, done y failed). Una devolución fallida (pagar-con-tarjeta.md:45: «queda fallida y se puede intentar otra vez») no llega nunca, pero se queda para siempre como «en camino». Lo de fondo es un hueco del código: hay que mostrar 'failed' aparte. Mientras tanto la frase promete un dinero que no va en camino.
- ES: | Devolución en camino | Pedimos la devolución a tu banco: suele verse en 3 a 5 días hábiles. Si pasa más tiempo y no la ves, escríbenos desde esa orden: puede que no haya pasado y haya que hacerla otra vez. |
- EN: | Refund on the way | We asked your bank for the refund: it usually shows in 3 to 5 business days. If it takes longer and you don't see it, write to us from that order: it may not have gone through and need to be done again. |
**L28 (ES y EN) · ¿app?**
- Dice: **Veo un «Retenido» que no reconozco.** Ábrelo: te lleva a su orden.
- Pasa: Una retención del mercado (estimado más un 10 %), de una fiesta o de un plan sale sin enlace: RUTA no tiene market_order, party ni plan (apps/web/lib/movimientos.ts:13-16), así que href queda null. Las retenciones del mercado son de las más comunes (hay 22 cobros market_order en la base). La línea 57 (EN) dice lo mismo.
- ES: **Veo un «Retenido» que no reconozco.** Ábrelo: te lleva a su orden (los de un pedido del mercado, una fiesta o un plan todavía no se abren desde aquí: búscalos en Mi cuenta). Si algo no cuadra, escribe a Ayuda y soporte desde esa orden.
- EN: **I see a «Held» that I do not recognize.** Open it: it takes you to its order (market orders, parties and plans do not open from here yet: find them in My account). If something does not add up, write to Help and support from that order.
**L30 (ES y EN)**
- Dice: Las devoluciones tardan de 5 a 10 días hábiles según tu banco.
- Pasa: El resto de la app y de la ayuda dicen 3 a 5 días hábiles (apps/web/app/(app)/pago/MetodoPago.tsx:190; docs/ayuda/pagar-con-tarjeta.md:25). La línea 59 (inglés) repite el 5 a 10.
- ES: Las devoluciones suelen tardar de 3 a 5 días hábiles según tu banco.
- EN: Refunds usually take 3 to 5 business days depending on your bank.
## docs/ayuda/panel-cancelar-pedido-aceptado.md
**L15 (ES y EN)**
- Dice: **Sí, cancelar y devolver** queda apagado hasta elegir el motivo. (EN, línea 78: **Yes, cancel and refund**)
- Pasa: El botón dice «Sí, cancelar y devolver» solo si hay dinero de tarjeta; con efectivo o pago en el local dice «Sí, cancelar» (apps/web/app/panel/Pedidos.tsx cancelarBloques, acts), y en un pedido del mercado siempre «Sí, cancelar» (app/panel/MercadoPanel.tsx:101-103).
- ES: **Sí, cancelar y devolver** (o **Sí, cancelar**, si no hay dinero de tarjeta o es un pedido del mercado) queda apagado hasta elegir el motivo.
- EN: **Yes, cancel and refund** (or **Yes, cancel** when there is no card money or it is a market order) stays off until you pick a reason.
## docs/ayuda/panel-cargo-de-servicio.md
**L13 (ES y EN) · FRENA ABRIR**
- Dice: Lo que te llega el martes es lo cobrado menos lo devuelto, menos tu comisión y menos el cargo de servicio (que nunca fue tuyo).
- Pasa: También se descuentan lo que el negocio cubre de los viajes, los viajes de DoorDash (costo y propina) y lo que quedó debiendo de semanas anteriores (apps/web/lib/cobros.ts:1512-1517: neto = cobrado - devuelto - comisión - viajes - drive, luego - arrastre).
- ES: Lo que te llega el martes es lo cobrado menos lo devuelto, menos tu comisión y menos el cargo de servicio (que nunca fue tuyo). Si cubres viajes o usas DoorDash, también se descuentan esos viajes, y lo que haya quedado pendiente de semanas anteriores.
- EN: What you get on Tuesday is what was collected minus refunds, minus your commission and minus the service fee (which was never yours). If you cover trips or use DoorDash, those trips are deducted too, as is anything left owing from earlier weeks.
**L36 (EN)**
- Dice: **Payments:** the week shows the **customer service fee** separately, and each charge shows its commission and its service fee.
- Pasa: En inglés la pantalla del panel se llama «Payouts and plan», pestaña «Card payouts» (apps/web/app/panel/Panel.tsx:335 y 469). «Payments» es la pantalla del cliente. La línea 42 repite «**Payments** takes you to your numbers».
- ES: **Cobros:** la semana enseña aparte el **cargo de servicio de los clientes**, y cada cobro dice su comisión y su cargo de servicio.
- EN: **Payouts:** the week shows the **customer service fee** separately, and each charge shows its commission and its service fee.
## docs/ayuda/panel-cobros.md
**L7 (ES y EN) · FRENA ABRIR**
- Dice: Stripe paga a tu banco cada martes lo que cobraste con tarjeta de lunes a domingo, menos la comisión y lo devuelto.
- Pasa: Además de la comisión y lo devuelto se descuentan el cargo de servicio de los clientes (va dentro del application_fee), los viajes que cubre el negocio, los de DoorDash y el arrastre de semanas anteriores (apps/web/lib/cobros.ts:1512-1517; app/panel/Cobros.tsx muestra CARGO DE SERVICIO DEL CLIENTE y VIAJES DOORDASH). Lo mismo en inglés, líneas 33-34.
- ES: Stripe paga a tu banco cada martes lo que cobraste con tarjeta de lunes a domingo, menos la comisión, lo devuelto y el cargo de servicio de tus clientes (que es de To'Latino); si aplica, también los viajes que cubres o los de DoorDash, y lo pendiente de semanas anteriores.
- EN: Stripe pays your bank every Tuesday what you charged by card from Monday to Sunday, minus the commission, what was refunded and your customers' service fee (which is To'Latino's); where it applies, also the trips you cover or DoorDash trips, and anything owing from earlier weeks.
**L11 (ES y EN)**
- Dice: Te avisamos el resultado.
- Pasa: Solo se avisa si el banco la gana o la pierde. Si el equipo de To'Latino acepta la devolución (estado 'accepted'), el negocio no recibe aviso de resultado (apps/web/lib/disputas.ts:152-154, solo 'won'/'lost'; aceptarDisputa, :351-370, no avisa y el cierre posterior de Stripe no lo cambia). En Cobros sale la etiqueta DEVUELTO (app/panel/Cobros.tsx:18).
- ES: Te avisamos cuando el banco decide. Si To'Latino acepta devolver el cobro, lo ves en Cobros con la etiqueta DEVUELTO.
- EN: We notify you when the bank decides. If To'Latino accepts refunding the charge, you see it in Payouts with the label REFUNDED.
**L35 (EN)**
- Dice: **Charges** shows the week (charged, commission, refunded, what reaches you on Tuesday) and each charge with its status and, if there is one, its dispute.
- Pasa: No hay pantalla «Charges»: en inglés es «Payouts and plan» › «Card payouts» (apps/web/app/panel/Panel.tsx:469). La línea 54 repite «In Charges».
- ES: **Cobros** muestra lo de la semana (cobrado, comisión, devuelto, lo que te llega el martes) y cada cobro con su estado y, si la hay, su disputa.
- EN: **Card payouts** shows the week (charged, commission, refunded, what reaches you on Tuesday) and each charge with its status and, if there is one, its dispute.
## docs/ayuda/pedido-del-mercado.md
**L17 (ES y EN)**
- Dice: Las horas llenas no salen. / Full times don't show.
- Pasa: Las horas llenas sí salen, tachadas y apagadas; no se pueden elegir (apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx:166).
- ES: Las horas llenas salen tachadas y no se pueden elegir.
- EN: Full times show crossed out and can't be chosen.
**L18 (ES y EN) · FRENA ABRIR**
- Dice: **Revisa y envía:** con tarjeta **se retiene** el estimado + **10 % de lo que va por peso** + el envío. / with a card, the estimate + **10 % of what is sold by weight** + delivery is **held**.
- Pasa: Lo retenido incluye también el cargo de servicio y el de pedido pequeño: est = subtotal + impuesto + envío + servicio + pequeño; retener = est + 10 % de lo que va por peso (apps/web/lib/mercado.ts:208-209).
- ES: **Revisa y envía:** con tarjeta **se retiene** el estimado (con impuesto) + **10 % de lo que va por peso** + el envío + el **cargo de servicio** y, si aplica, el de **pedido pequeño**. **No se cobra todavía.**
- EN: **Review and send:** with a card, the estimate (with tax) + **10 % of what is sold by weight** + delivery + the **service fee** and, if it applies, the **small order fee** is **held**. **It is not charged yet.**
**L24 (ES y EN)**
- Dice: **Si algo no hay**, te proponen otro con su precio: tú dices **Sí, cámbialo** o **No, quítalo**. / **If something is out**, they offer another with its price
- Pasa: El mercado puede quitar el artículo sin proponer nada (no se cobra), y si pediste «No sustituir» el panel solo deja quitarlo (apps/web/lib/mercado.ts:422; apps/web/app/panel/MercadoPanel.tsx:151-153).
- ES: **Si algo no hay**, el mercado lo quita (no se cobra) o te propone otro con su precio: tú dices **Sí, cámbialo** o **No, quítalo**. Si elegiste **No sustituir**, solo lo quita.
- EN: **If something is out**, the market removes it (not charged) or offers another with its price: you say **Yes, swap it** or **No, remove it**. If you chose **Do not substitute**, it only removes it.
**L48 (ES y EN)**
- Dice: No: se retiene solo lo que falta y al final se cobra una vez lo real; lo que sobra de cada retención se libera. / only what is missing is held and at the end the real amount is charged once
- Pasa: Con el OK por más hay dos retenciones y al final se cobra de cada una por separado: de la primera hasta lo que tiene y lo que falta de la segunda (apps/web/lib/mercado.ts, liquidarMercado, 391-445; dos pasarela.cobrar). No se cobra de más, pero pueden verse dos cargos.
- ES: No se te cobra de más: se retiene solo lo que falta. Al final se cobra lo real, repartido entre las dos retenciones, así que en tu estado de cuenta pueden salir dos cargos que suman lo real; lo que sobra se libera.
- EN: You are not overcharged: only what is missing is held. At the end the real amount is charged, split between the two holds, so your statement may show two charges that add up to the real amount; what is left over is released.
**L52 (ES y EN) · FRENA ABRIR**
- Dice: **¿Y la comisión?** To'Latino cobra su comisión al mercado sobre lo vendido; a ti nunca se te suma nada. / To'Latino charges its fee to the market on what was sold; nothing is ever added to you.
- Pasa: Con tarjeta se suman al cliente un cargo de servicio de To'Latino y, en pedidos chicos, un cargo de pedido pequeño (apps/web/lib/mercado.ts:202-209; totales 383-385; la pantalla los muestra en app/(app)/n/[id]/mercado/PedidoMercado.tsx:171-179). Sin regla guardada, hoy son 8 % entre $0.99 y $4.99, y $2.00 si el subtotal es menor de $12 (packages/db/migrations/0415_margenes_cargo_servicio.sql, margen_vigente). Pagando en el mercado no se suman.
- ES: **¿Me suman alguna comisión?** La comisión de To'Latino la paga el mercado. Si pagas con tarjeta, se te suma el **cargo de servicio** de To'Latino (hoy 8 % de los productos, entre $0.99 y $4.99) y, si los productos suman menos de $12, $2.00 de **pedido pequeño**. Se calculan con el estimado al enviar y los ves antes de enviar; si al final no se vende nada o te devolvemos todo, también vuelven. Si pagas en el mercado (EBT o efectivo), no se suman.
- EN: **Is any fee added to me?** To'Latino's commission is paid by the market. If you pay by card, To'Latino's **service fee** is added (today 8% of the products, between $0.99 and $4.99) and, if the products add up to less than $12, a $2.00 **small order fee**. They are worked out on the estimate when you send, and you see them before you send; if in the end nothing is sold or we refund everything, they come back too. If you pay at the market (EBT or cash), they are not added.
**L67 (ES y EN)**
- Dice: **¿Me pueden cobrar dos veces?** No: se cobra una sola vez, cuando apruebas o al «Entregado», lo que pase primero. / **Can I be charged twice?** No: it is charged once, when you approve or at "Delivered", whichever comes first.
- Pasa: Es cierto que no se cobra dos veces lo mismo: la liquidación se hace una vez y es idempotente. Pero si diste el OK por $X más hay dos retenciones (full y extra), y liquidarMercado captura cada una con su propia llamada a pasarela.cobrar: de la primera hasta lo que tiene y lo que falta de la segunda (apps/web/lib/mercado.ts:418-445; la extra la crea retenerMas, 840-850). En el estado de cuenta pueden salir dos cargos que juntos suman lo real. La línea 157 en inglés dice lo mismo.
- ES: **¿Me pueden cobrar dos veces?** No: lo real se cobra una sola vez, cuando apruebas o al «Entregado», lo que pase primero, y nunca más de lo retenido. Si diste el OK por $X más, en tu estado de cuenta pueden salir dos cargos (uno por cada retención) que juntos suman lo real.
- EN: **Can I be charged twice?** No: the real amount is charged once, when you approve or at "Delivered", whichever comes first, and never more than what was held. If you gave your OK for $X more, your statement may show two charges (one per hold) that together add up to the real amount.
**L80 (ES y EN)**
- Dice: **Vuelve todo**, con el envío y la propina. / **Everything comes back**, delivery fee and tip included.
- Pasa: El pedido del mercado no tiene propina: no se pide ni se cobra al enviarlo (apps/web/lib/mercado.ts:212, propina 0; el insert de 234-244 no guarda tip_cents; PedidoMercado.tsx no la ofrece).
- ES: **Vuelve todo**, también el envío.
- EN: **Everything comes back**, delivery fee included.
**L81 (ES y EN)**
- Dice: Se quedan cobrados solo **el envío y la propina**, porque el viaje se hizo. / Only **the delivery fee and the tip** stay charged
- Pasa: En el mercado no hay propina; lo que se queda es el envío (apps/web/lib/mercado.ts:212 y 479: viaje = envío + tip_cents, que es 0).
- ES: Se queda cobrado solo **el envío**, porque el viaje se hizo. Los productos, su impuesto y los cargos de To'Latino no los pagas.
- EN: Only **the delivery fee** stays charged, because the trip was made. You do not pay for the products, their tax or To'Latino's fees.

# Pendientes

**Primero, donde lo que falla parece la app y no el artículo** (decide: arreglas la app y el artículo queda, o pegas el texto):
- panel-eventos-cancelar-cambiar-y-avisar.md:10: En un evento de varios días seguidos el botón no existe y el servidor lo rechaza: un día no se mueve solo (apps/web/app/panel/EventosCambios.tsx:127; apps/web/lib/evt-cambios.ts:118). La hora nueva además tiene que ser al menos una hora en el futuro (evt-cambi
- si-cambia-o-se-cancela-un-evento.md:8: La orden muestra el título «Este evento fue cancelado por el organizador» y debajo el motivo y lo que de verdad pasa con el dinero: en camino, ya devuelto, no salió, en disputa o nada por devolver. No existe el texto «Se te devuelve todo» (apps/web/app/(app)/e

## docs/ayuda/ayuda-con-la-orden-de-boletos.md
**L7 (ES y EN)**
- Dice: **Primero El Compa:** al tocar **Ayuda** se abre la hoja de **El Compa** (el asistente de IA de To'Latino) sobre tu operación, con opciones fijas; **Algo no salió bien** (en boletos, **Un problema con el pago**) te trae a este formulario de siempre.
- Pasa: En boletos el orden es otro: «Ayuda con esta orden» abre directo «¿Qué pasó?» (Orden.tsx y Despues.tsx, HojaAyuda), sin El Compa. La hoja de El Compa sale después, al tocar «Un problema con el pago», en /eventos/orden/{num}/ayuda (app/(app)/eventos/orden/[num]/ayuda/page.tsx, hojaAyuda). Además, «Cambiar un nombre» solo aparece mientras se puede cambiar, así que no siempre son cuatro opciones.
- ES: **Ayuda con esta orden** abre **¿Qué pasó?** (ver abajo). Al tocar **Un problema con el pago** sale primero la hoja de **El Compa** (el asistente de IA de To'Latino) sobre tu orden, con opciones fijas; **Un problema con el pago** en esa hoja te trae al formulario. Si El Compa está apagado o en pausa, si To'Latino llegó al tope del mes de la IA o si ya abriste una ayuda, llegas directo al formulario. «Cambiar un nombre» solo aparece mientras todavía se puede cambiar.
- EN: **Help with this order** opens **What happened?** (see below). Tapping **A payment problem** first shows the **El Compa** sheet (To'Latino's AI assistant) over your order, with fixed options; **A payment problem** on that sheet brings you to the form. If El Compa is off or paused, if To'Latino reached the monthly AI cap, or if you already opened a help request, you come straight to the form. «Change a name» only shows while the name can still be changed.
## docs/ayuda/cancelar-y-devoluciones-de-boletos.md
**L13 (ES y EN) · FRENA ABRIR**
- Dice: Si **el organizador cancela** el evento, te devolvemos **todo**.
- Pasa: Es la misma regla que en si-cambia: solo se devuelve el 100 % de los boletos que siguen 'valid'/'used' y lo que queda del cobro (evt-cambios.ts:302-319; boletos-despues.ts:478-500). Con el cobro en disputa no se devuelve nada aparte (boletos-despues.ts:485-491). La propia orden dejó de prometer «te devolvemos todo» por esto (Orden.tsx:163-164, comentario 9v).
- ES: Si **el organizador cancela** el evento, te devolvemos **el 100 %** de los boletos que todavía tenías, cargos incluidos (si tu cobro está en disputa con tu banco, lo decide esa disputa).
- EN: If **the organizer cancels** the event, we refund **100 %** of the tickets you still had, fees included (if your charge is in a dispute with your bank, that dispute decides).
## docs/ayuda/comprar-boletos.md
**L9 (ES y EN)**
- Dice: Debajo de cada boleto dice **Solo quedan N.** o **Agotado.**
- Pasa: El aviso «SOLO QUEDAN N.» solo sale cuando quedan 20 o menos; con más, se ve solo el precio (apps/web/app/(app)/eventos/[slug]/boletos/Boletos.tsx, 't.quedan <= 20').
- ES: Debajo de un boleto dice **Solo quedan N.** cuando quedan 20 o menos, o **Agotado.**
- EN: Below a ticket it says **Only N left.** when 20 or fewer remain, or **Sold out.**
**L65 (EN)**
- Dice: | The code has already been used the maximum number of times | "That code has already been used all its times." |
- Pasa: En inglés el mensaje es "That code has been used up." (apps/web/lib/boletos.ts:259 y 297). En la línea 66 pasa lo mismo: el mensaje es "You already used that code for this event." (boletos.ts:260 y 298), no "on this event".
- ES: (sin cambio)
- EN: | The code has already been used the maximum number of times | "That code has been used up." | — line 66: | You already used that code on this event | "You already used that code for this event." (one per person) |
## docs/ayuda/lista-de-espera.md
**L40 (EN)**
- Dice: says **«It is your turn · A SPOT OPENED UP»** with **Pay for my spot**
- Pasa: La barra de la ficha en inglés dice «Your turn» y «A SPOT OPENED UP · N MIN LEFT», con «Pay for my spot» (apps/web/app/(app)/eventos/[slug]/FichaEvento.tsx:132).
- ES: (sin cambio)
- EN: says **«Your turn · A SPOT OPENED UP»** with **Pay for my spot**
## docs/ayuda/mis-boletos-y-el-qr.md
**L7 (ES y EN)**
- Dice: una fila por orden con la fecha, cuántos boletos y **CON QR** (o **USADO** · **DEVUELTO** · **ANULADO**). / **WITH QR** (or **USED** · **REFUNDED** · **VOID**)
- Pasa: La lista no tiene la etiqueta USADO. Las etiquetas son CON QR, RECIBIDO · CON QR, PASADO, ENVIADO, TRANSFERIDO, DEVUELTO y ANULADO (apps/web/app/(app)/cuenta/boletos/MisBoletos.tsx:40-41). USADO sale en el boleto y en la orden.
- ES: una fila por orden con la fecha, cuántos boletos y **CON QR** (o **RECIBIDO · CON QR** · **PASADO** · **ENVIADO** · **TRANSFERIDO** · **DEVUELTO** · **ANULADO**).
- EN: one row per order with the date, how many tickets and **WITH QR** (or **RECEIVED · WITH QR** · **PAST** · **SENT** · **TRANSFERRED** · **REFUNDED** · **VOID**).
**L35 (ES y EN)**
- Dice: El QR, el código, el tipo y el evento, cifrados con la llave de tu sesión. / The QR, the code, the type and the event, encrypted with your session's key.
- Pasa: También se guardan, cifrados, el nombre que lleva el boleto, su estado, la fecha y el lugar (apps/web/lib/boletos-sin-conexion.ts:19; apps/web/app/(app)/cuenta/boletos/[codigo]/Boleto.tsx:45-46). No se guarda nada de precio ni de pago.
- ES: El QR, el código, el tipo, el nombre del boleto, su estado y el evento (nombre, fecha y lugar), cifrados con la llave de tu sesión; el código y el día quedan además sin cifrar, para saber cuál es y borrarlo cuando pasa. Nada de lo que pagaste.
- EN: The QR, the code, the type, the name on the ticket, its status and the event (name, date and venue), encrypted with your session's key; the code and the day are also kept unencrypted, to know which one it is and erase it once it has passed. Nothing of what you paid.
## docs/ayuda/panel-eventos-cancelar-cambiar-y-avisar.md
**L10 (ES y EN) · ¿app?**
- Dice: **Cambiar fecha u hora** (una fecha que todavía no empieza): eliges el día en el calendario y las horas. / **Change date or time** (a date that has not started yet)
- Pasa: En un evento de varios días seguidos el botón no existe y el servidor lo rechaza: un día no se mueve solo (apps/web/app/panel/EventosCambios.tsx:127; apps/web/lib/evt-cambios.ts:118). La hora nueva además tiene que ser al menos una hora en el futuro (evt-cambios.ts:126).
- ES: **Cambiar fecha u hora** (una fecha que todavía no empieza; en un evento de varios días seguidos no se puede: se cancela con devolución y se crea otro): eliges el día en el calendario y las horas.
- EN: **Change date or time** (a date that has not started yet; a multi-day event cannot be moved: cancel it with refunds and create another): you pick the day on the calendar and the hours.
**L14 (ES y EN)**
- Dice: **QUÉ CANCELAS** (solo la próxima fecha o todo) / **WHAT YOU CANCEL** (only the next date or everything)
- Pasa: En una serie se puede cancelar la fecha que se está viendo en la ficha, que no tiene que ser la próxima, o toda la serie. Los botones son «Solo el {fecha}» y «Toda la serie». Un evento de varios días se cancela entero (apps/web/app/panel/EventosCambios.tsx:66-67 y 115-117; apps/web/lib/evt-cambios.ts:241-250).
- ES: **QUÉ CANCELAS** (en una serie: «Solo el {fecha que estás viendo}» o «Toda la serie»; un evento de varios días se cancela entero)
- EN: **WHAT YOU CANCEL** (in a series: «Only {the date you are viewing}» or «The whole series»; a multi-day event is cancelled as a whole)
**L28 (ES y EN) · FRENA ABRIR**
- Dice: Queda «en camino» y se reintenta sola hasta que pase. / It stays «on its way» and is retried on its own until it goes through.
- Pasa: El reintento automático no es indefinido. Con la misma llave solo se reintenta durante HORAS_LLAVE (apps/web/lib/boletos-despues.ts:340-365 y 444-458). Pasado ese plazo se le pregunta a la pasarela, y la devolución puede quedar 'failed'. En ese caso no se vuelve a mandar sola: el equipo de dinero recibe la alerta refund_failed y decide (boletos-despues.ts:406-441). El panel la muestra como FALLÓ (apps/web/app/panel/EventosPanel.tsx:311).
- ES: Queda «en camino» y se reintenta sola durante casi un día. Si para entonces no salió, el equipo de To'Latino recibe el aviso y lo resuelve con el comprador; en DEVOLUCIONES puede salir como FALLÓ.
- EN: It stays «on its way» and is retried on its own for almost a day. If it has not gone through by then, the To'Latino team gets the alert and sorts it out with the buyer; under REFUNDS it may show as FAILED.
**L31 (ES y EN) · FRENA ABRIR**
- Dice: | La fecha ya empezó | Ya no se mueve ni se cancela desde aquí. | / | The date already started | It can no longer be moved or canceled from here. |
- Pasa: Mover sí se bloquea (lib/evt-cambios.ts:115). Cancelar no. El panel calcula las fechas sin empezar (app/panel/EventosCambios.tsx:62) y saca de ahí el monto y las personas que muestra (:113). Pero el servidor, al cancelar el evento o toda la serie, toma todas las fechas en pie que no han terminado (lib/evt-cambios.ts:243), así que entra también la que está en curso. Esa fecha se devuelve completa, también a quien ya entró (usados: true en evt-cambios.ts:319; boletos-despues.ts:324). Ejemplo: una 
- ES: | La fecha ya empezó | Esa fecha ya no se mueve ni se cancela sola. Si cancelas el evento o toda la serie mientras una fecha está en curso, esa fecha también se cancela y se devuelve a todos sus compradores, aunque ya hayan entrado; la pantalla no la suma en lo que se devuelve. |
- EN: | The date already started | That date can no longer be moved or cancelled on its own. If you cancel the event or the whole series while a date is under way, that date is cancelled too and all its buyers are refunded, even those who already got in; the screen does not add it to what is refunded. |
**L73 (EN)**
- Dice: Someone on the team without «Charges» tries to cancel | «Only whoever handles Charges can cancel with a refund».
- Pasa: En inglés la parte se llama «Payouts» y el mensaje es «Only someone who manages Payouts can cancel with refunds.» (apps/web/app/panel/acciones-eventos.ts:185). En español dice Cobros.
- ES: Alguien del equipo sin «Cobros» intenta cancelar | «Solo quien maneja Cobros puede cancelar con devolución».
- EN: Someone on the team without «Payouts» tries to cancel | «Only someone who manages Payouts can cancel with refunds».
## docs/ayuda/panel-eventos-cobros.md
**L9 (ES y EN)**
- Dice: − **comisión** de To'Latino (5 % + $1 por boleto) / − To'Latino's **commission** (5 % + $1 per ticket)
- Pasa: La regla 'bol' es 500 pb + 100 centavos (fee_rules en la base). El $1 se cobra por cada boleto y por cada mesa (lib/boletos.ts:506 y 514). Los extras solo pagan el 5 %, sin el $1 (lib/boletos.ts:524: «extras: el porcentaje, sin el fijo por boleto»).
- ES: − **comisión** de To'Latino (5 % + $1 por boleto o mesa; los extras, solo el 5 %)
- EN: − To'Latino's **commission** (5 % + $1 per ticket or table; extras, only the 5 %)
**L22 (ES y EN)**
- Dice: Se descuenta de tu siguiente pago. Si en 14 días no tienes otro, se revierte de la transferencia. / If you have no other in 14 days, it is reversed from the transfer.
- Pasa: Solo se revierte si pasaron los días configurados (14) sin otra liquidación pagada ni pendiente, y además no hay ninguna fecha futura con cobros. Con una fecha por delante con ventas no se revierte, aunque pasen más de 14 días (apps/web/lib/evt-liquidacion.ts:318-324).
- ES: Se descuenta de tu siguiente pago. Si no tienes otro pago en curso ni una fecha con ventas por delante, y tu último pago fue hace más de 14 días, se revierte de la transferencia. Nunca se descuenta dos veces.
- EN: It is deducted from your next payout. If you have no other payout under way and no upcoming date with sales, and your last payout was more than 14 days ago, it is reversed from the transfer. It is never deducted twice.
## docs/ayuda/panel-eventos-cortesias-y-devoluciones.md
**L14 (ES y EN)**
- Dice: las cancelaciones de los compradores (el boleto menos el cargo de servicio) y las tuyas, con su estado (DEVUELTO · EN CAMINO). / with their status (REFUNDED · ON THE WAY).
- Pasa: Hay un tercer estado, FALLÓ (FAILED), para una devolución que no salió (apps/web/app/panel/EventosPanel.tsx:310-311).
- ES: las cancelaciones de los compradores (el boleto menos el cargo de servicio) y las tuyas, con su estado (DEVUELTO · EN CAMINO · FALLÓ; una que falló la tiene el equipo de To'Latino).
- EN: the buyers' cancellations (the ticket minus the service fee) and your own, with their status (REFUNDED · ON THE WAY · FAILED; the To'Latino team handles a failed one).
**L27 (ES y EN)**
- Dice: Alguien del equipo sin «Cobros» toca Devolver | «Solo quien maneja Cobros puede devolver dinero». / Someone on the team without "Payouts" taps Refund
- Pasa: Quien no tiene «Cobros» no ve el botón Devolver (apps/web/app/panel/EventosPanel.tsx:234 y 249). El mensaje del servidor es solo un respaldo (apps/web/app/panel/acciones-eventos.ts:148).
- ES: Alguien del equipo sin «Cobros» | No ve el botón Devolver: solo quien maneja Cobros puede devolver dinero.
- EN: Someone on the team without "Payouts" | They do not see the Refund button: only someone who manages Payouts can refund money.
**L34 (ES y EN)**
- Dice: Sí: le llega «{tu negocio} te devolvió $X». / Yes: they get "{your business} refunded you $X."
- Pasa: El texto del aviso cambió. Ahora es «{negocio} devolvió {cuantos} de {evento}. {dinero} Esos boletos ya no entran.», y {dinero} dice si la devolución salió, va en camino o falló (packages/db/migrations/0219_avisos_devolucion_lo_que_paso.sql:13; apps/web/lib/boletos-despues.ts:380-384).
- ES: Sí: le llega «{tu negocio} devolvió {cuántos boletos} de {evento}», con el monto y si la devolución ya salió, va en camino o no salió (en ese caso el equipo de To'Latino lo resuelve con él).
- EN: Yes: they get "{your business} refunded {how many tickets} for {event}", with the amount and whether the refund already went out, is on its way or did not go through (in that case the To'Latino team sorts it out with them).
## docs/ayuda/rsvp-gratis.md
**L16 (ES y EN) · espera a EVT-23 (Revisión: los RSVP no salen en «Mis boletos y RSVP»)**
- Dice: Tus RSVP están en **Mi cuenta › Guardados › Eventos** (Vas) y en **Mis boletos y RSVP** arriba de Eventos.
- Pasa: «Mis boletos y RSVP» lleva a Mi cuenta › Boletos si la persona tiene algún boleto, y esa pantalla no muestra RSVP; solo sin boletos lleva a Guardados (apps/web/app/(app)/eventos/Eventos.tsx:88; app/(app)/cuenta/boletos no lee rsvps).
- ES: Tus RSVP están en **Mi cuenta › Guardados › Eventos** (Vas). **Mis boletos y RSVP**, arriba de Eventos, te lleva ahí si no tienes boletos para eventos que vienen; si los tienes, abre Mi cuenta › Boletos, donde no salen los RSVP.
- EN: Your RSVPs are in **My account › Saved › Events** (Going). **My tickets & RSVPs**, above Events, takes you there if you have no tickets for upcoming events; if you do, it opens My account › Tickets, where RSVPs do not show.
**L40 (EN)**
- Dice: **I'm not going anymore** (frees the spot for another neighbor)
- Pasa: El botón en inglés es «Not going» (apps/web/app/(app)/eventos/[slug]/FichaEvento.tsx:141; Guardados.tsx:88). La misma frase se repite en la línea 61.
- ES: (sin cambio: **Ya no voy** es correcto)
- EN: **Not going** (frees the spot for another neighbor). Line 61: Tap **Not going**: the spot is freed for another neighbor.
## docs/ayuda/si-cambia-o-se-cancela-un-evento.md
**L7 (ES y EN) · FRENA ABRIR**
- Dice: **Te devolvemos todo lo que pagaste, cargos incluidos**, a tu tarjeta en 3–5 días hábiles. **No tienes que hacer nada.**
- Pasa: La cancelación solo devuelve los boletos de la orden que siguen 'valid' o 'used' (evt-cambios.ts:302-303 PEND; boletos-despues.ts:478-479), y nunca más de lo que queda del cobro (resto = amount − lo ya devuelto, boletos-despues.ts:484-485 y 496-500). Si antes cancelaste parte de la orden, esos boletos ya volvieron sin su cargo de servicio (calcular 'buyer', boletos-despues.ts:256) y ese cargo no se devuelve al cancelarse el evento. Si el cobro está en disputa, no se devuelve nada aparte (boletos
- ES: **Te devolvemos el 100 % de los boletos que todavía tenías (mesa y extras incluidos), cargos incluidos**, a tu tarjeta en 3–5 días hábiles; no tienes que hacer nada. Lo que ya habías cancelado tú se queda como se devolvió (sin el cargo de servicio). Si tu cobro está en disputa con tu banco, lo que vuelve lo decide esa disputa.
- EN: **We refund 100 % of the tickets you still had (table and extras included), fees included**, to your card in 3–5 business days; you don't have to do anything. What you had already cancelled yourself stays as it was refunded (without the service fee). If your charge is in a dispute with your bank, that dispute decides what comes back.
**L8 (ES y EN) · ¿app?**
- Dice: La orden dice «Este evento fue cancelado por el organizador · Se te devuelve todo» y el enlace del evento dice «Evento cancelado» con el motivo.
- Pasa: La orden muestra el título «Este evento fue cancelado por el organizador» y debajo el motivo y lo que de verdad pasa con el dinero: en camino, ya devuelto, no salió, en disputa o nada por devolver. No existe el texto «Se te devuelve todo» (apps/web/app/(app)/eventos/orden/[num]/Orden.tsx, bloque 'Orden · cancelado por el organizador'; apps/web/lib/evt-cambios.ts, dineroCancelacion).
- ES: La orden dice arriba «Evento cancelado» y, en el aviso, «Este evento fue cancelado por el organizador» con el motivo y lo que pasa con tu dinero (va en camino, ya se devolvió, no salió y To'Latino lo resuelve contigo, está en disputa con tu banco o no quedaba nada por devolver). El enlace del evento dice «Evento cancelado» con el motivo.
- EN: The order says «Event cancelled» at the top and, in the notice, «This event was cancelled by the organizer» with the reason and what happens with your money (on its way, already refunded, did not go through and To'Latino sorts it out with you, in a dispute with your bank, or nothing left to refund). The event's link says «Event cancelled» with the reason.
**L21 (ES y EN) · FRENA ABRIR**
- Dice: | Abriste una disputa con tu banco por ese cobro | El banco ya lleva tu devolución; no se devuelve dos veces. |
- Pasa: Con una disputa abierta o perdida, To'Latino no devuelve nada aparte y anula los boletos (apps/web/lib/boletos-despues.ts, anotarDevolucionTotal: 'o.disp' marca 'void' sin refund). El banco no tiene la devolución asegurada: lo que vuelve lo decide la disputa. La app lo dice así (apps/web/lib/evt-cambios.ts, dineroCancelacion) y el artículo de cancelar también.
- ES: | Tu cobro está en disputa con tu banco (abierta, o ya resuelta a tu favor) | To'Latino no te devuelve aparte: lo que vuelve lo decide esa disputa. Tus boletos dejan de entrar (salen ANULADO). |
- EN: | Your charge is in a dispute with your bank (open, or already decided in your favor) | To'Latino does not refund separately: the dispute decides what comes back. Your tickets stop getting in (they show VOID). |
**L24 (ES y EN)**
- Dice: sus boletos salen **DEVUELTO**, ya no aparecen el paso «Muestra tu QR», Calendario ni Cómo llegar, y el aviso dice cuánto vuelve a tu tarjeta.
- Pasa: Cuando no hay cobro que devolver (cobro en disputa, o ya devuelto entero), los boletos quedan 'void' (boletos-despues.ts:485-488) y la tarjeta los muestra «ANULADO», no «DEVUELTO» (Orden.tsx:34-35). En ese caso el aviso no dice cuánto vuelve: dice que lo decide la disputa o «No quedaba nada por devolverte» (evt-cambios.ts:375-379).
- ES: sus boletos salen **DEVUELTO** (o **ANULADO** si no había nada que devolver o el cobro está en disputa), ya no aparecen el paso «Muestra tu QR», Calendario ni Cómo llegar, y el aviso dice qué pasa con tu dinero: cuánto vuelve a tu tarjeta o, si no vuelve nada desde To'Latino, por qué.
- EN: its tickets show **REFUNDED** (or **VOID** if there was nothing to refund or the charge is in a dispute), the "Show your QR" step, Calendar and Directions disappear, and the notice says what happens with your money: how much goes back to your card or, if nothing comes back from To'Latino, why.
**L28 (ES y EN) · FRENA ABRIR**
- Dice: **¿Me cobran algo por la cancelación?** No. Te devolvemos todo.
- Pasa: No se cobra nada nuevo, pero «Te devolvemos todo» es falso en dos casos. Con el cobro en disputa no se devuelve nada (boletos-despues.ts:485-491; evt-cambios.ts:375-377). De los boletos que ya cancelaste tú antes, el cargo de servicio no vuelve, porque solo se devuelven los boletos 'valid'/'used' (evt-cambios.ts:302-303; boletos-despues.ts:478-479).
- ES: **¿Me cobran algo por la cancelación?** No. Te devolvemos el 100 % de lo que seguía vigente, cargos incluidos (si tu cobro está en disputa con tu banco, lo decide esa disputa).
- EN: **Do you charge me anything for the cancellation?** No. We refund 100 % of what was still active, fees included (if your charge is in a dispute with your bank, that dispute decides).
## docs/ayuda/transferir-boletos.md
**L44 (EN)**
- Dice: In your order it shows under **SENT · WAITING FOR THEM TO RECEIVE** with «To ••23» and until when.
- Pasa: El rótulo en inglés es «SENT · WAITING TO BE RECEIVED» (apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:133).
- ES: (sin cambio)
- EN: In your order it shows under **SENT · WAITING TO BE RECEIVED** with «To ••23» and until when.
**L47 (EN)**
- Dice: **sign in with their phone** and tap **Receive ticket**
- Pasa: El botón en inglés es «Get ticket»; en español es «Recibir boleto» (apps/web/app/(app)/eventos/recibir/[token]/Recibir.tsx:39).
- ES: (sin cambio: **Recibir boleto** es correcto)
- EN: **sign in with their phone** and tap **Get ticket**

(Un punto más de panel-eventos-cobros.md va por privado a la coordinadora.)

# Planes

## docs/ayuda/monedas-y-cupones.md
**L17 (ES y EN)**
- Dice: la hoja confirma cuánto cuesta, cuántas tienes, «Uno por persona. Vence 30 días después de canjearlo. No se cambia por dinero.»
- Pasa: Los días los pone cada cupón (7, 15, 30, 60 o 90; 30 es solo lo que propone el formulario). La hoja dice los de ese cupón: apps/web/lib/monedas-comun.ts NOTA_CANJE(dias), app/panel/CuponesPanel.tsx (chips de días), packages/db/migrations/0103_monedas_cupones.sql cup_canjear (valid_days).
- ES: la hoja confirma cuánto cuesta, cuántas tienes, «Uno por persona. Vence N días después de canjearlo. No se cambia por dinero.» (N son los días de ese cupón: de 7 a 90)
- EN: the sheet confirms how much it costs, how many you have, «One per person. Expires N days after redeeming. Not exchangeable for cash.» (N is that coupon's number of days: 7 to 90)
**L53 (EN)**
- Dice: the button **Redeem**, **You need N more**, **See my code** or **Gone this month**
- Pasa: El botón en inglés dice «Need N» (apps/web/app/(app)/comunidad/monedas/Monedas.tsx:172); «You need N more coins» sale dentro de la hoja. La misma frase se repite en la línea 65.
- ES: el botón **Canjear**, **Te faltan N**, **Ver mi código** o **Agotado este mes**
- EN: the button **Redeem**, **Need N**, **See my code** or **Gone this month**
## docs/ayuda/panel-cupones-por-monedas.md
**L4 (ES)**
- Dice: validar un código: «Tu página» o «Hoy y pedidos».
- Pasa: Quien solo tiene «Hoy y pedidos» valida desde Hoy, y ese campo sale solo si el negocio es Pro y tiene al menos un cupón En la Comunidad. Con todos pausados o terminados no le sale, aunque haya códigos vivos. apps/web/app/panel/CuponesPanel.tsx:47 (!d.cupones.vivos) y lib/panel.ts:238 (vivos = status 'live'). El artículo no tiene esta línea en inglés.
- ES: validar un código: «Tu página», o «Hoy y pedidos» desde Hoy mientras haya un cupón En la Comunidad.
- EN: validating a code: "Your page", or "Today and orders" from Today while there is a coupon In the Community.
**L30 (ES y EN)**
- Dice: | Tu negocio pasa a Free | Los cupones dejan de salir; puedes seguir validando los códigos ya canjeados. |
- Pasa: En Free la pantalla de cupones muestra solo el candado «Ver Pro», sin campo para validar ni escanear, y en Hoy el campo exige Pro: el negocio no tiene desde dónde validar. apps/web/app/panel/CuponesPanel.tsx cupBloques (if !d.pro → lock) y hoyCupon:47 (if !d.pro). El servidor sí lo aceptaría, pero no hay pantalla. Puede ser un fallo de la app que convenga arreglar en vez de cambiar el texto.
- ES: | Tu negocio pasa a Free | Los cupones dejan de salir y el panel muestra el candado «Ver Pro»: no puedes validar códigos mientras estés en Free. |
- EN: | Your business goes to Free | Coupons stop showing and the dashboard shows the "See Pro" lock: you cannot validate codes while on Free. |
## docs/ayuda/plan-pro.md
**L9 (ES y EN) · FRENA ABRIR**
- Dice: **Hoy no se cobra**: el primer cobro es el día 30.
- Pasa: El primer cobro sale cuando termina la prueba (trial_ends_at), no siempre el día 30. Con HZL30 la prueba dura 60 días y se cobra el día 60: apps/web/app/(app)/publica/acciones.ts:193 (dias = promo.dias), packages/db/migrations/0138_crecimiento.sql:328 (HZL30 = 60), apps/web/lib/suscripcion.ts:454-456. En EN es la línea 63-64 ('the first charge is on day 30'). La línea de tiempo del panel también dice 'Día 30' fijo, con la fecha correcta al lado (apps/web/app/panel/Plan.tsx:51).
- ES: **Hoy no se cobra**: el primer cobro es el día en que termina tu prueba: el día 30, o más tarde si publicaste con un código (con HZL30, el día 60) o si To'Latino te la extendió. La fecha sale en Tu plan.
- EN: **Nothing is charged today**: the first charge is on the day your trial ends: day 30, or later if you published with a code (day 60 with HZL30) or To'Latino extended it. The date shows in Your plan.
**L11 (ES y EN) · FRENA ABRIR**
- Dice: **No seguir con Pro**: el día 30 la página pasa a **Free**.
- Pasa: Pasa a Free cuando termina la prueba; con HZL30 es el día 60 (apps/web/lib/suscripcion.ts:454-458; publica/acciones.ts:193). Lo mismo en las líneas 25 y 29 de la tabla ('Llega el día 30...') y en EN 65, 79 y 83.
- ES: **No seguir con Pro**: el día en que termina tu prueba (el 30, o más tarde con un código o si To'Latino te la extendió) la página pasa a **Free**. (En la tabla: «Termina la prueba con tarjeta» y «Termina la prueba sin tarjeta o decidiste no seguir».)
- EN: **Don't keep Pro**: on the day your trial ends (day 30, or later with a code or if To'Latino extended it) the page moves to **Free**. (In the table: "The trial ends with a card" and "The trial ends with no card or you decided not to keep it".)
**L12 (ES y EN)**
- Dice: Avisos: el día 20 (lo que pasó en tu prueba), el **día 25** (mensaje) y el último día.
- Pasa: Los mensajes se cuentan desde el final de la prueba: con 10 días restantes (pro_d20, apps/web/lib/canales/barrido.ts:71-80), con 5 o menos (pro_d25, apps/web/lib/suscripcion.ts:423-452) y el último día. En una prueba de 60 días salen los días 50 y 55, no el 20 y el 25. Los de 10 días y último día solo salen si no has decidido (trial_choice = 'none', barrido.ts:76). El resumen 'lo que pasó en tu prueba' en el panel sí empieza el día 20 (apps/web/lib/panel-reglas.ts:44).
- ES: Avisos: desde el día 20, el resumen de lo que pasó en tu prueba en el panel; y mensajes cuando quedan 10 días (si no has decidido), cuando quedan **5 días** y el último día (si no has decidido). En una prueba de 30 días son los días 20, 25 y 30.
- EN: Notices: from day 20, the summary of what happened during your trial in the dashboard; and messages when 10 days are left (if you have not decided), when **5 days** are left and on the last day (if you have not decided). In a 30-day trial these are days 20, 25 and 30.
**L13 (ES y EN) · FRENA ABRIR**
- Dice: **Pasar a Free** (sigues con Pro hasta el fin del
  mes ya pagado).
- Pasa: Se sigue con Pro hasta current_period_end, que en el plan anual es el fin del año pagado, no del mes (apps/web/lib/suscripcion.ts:555 y 423-459; periodo-pro.ts:53-57).
- ES: **Pasar a Free** (sigues con Pro hasta el fin del período ya pagado: el mes, o el año si pagas anual).
- EN: **Switch to Free** (you keep Pro until the end of the period already paid: the month, or the year if you pay yearly).
**L36 (ES y EN) · FRENA ABRIR**
- Dice: Si en un día no hay respuesta, To'Latino lo revisa en Stripe y no se te cobra otra vez.
- Pasa: Pasadas 23 h se le pregunta a Stripe. Si se cobró, el período queda pagado una vez. Si el cobro nunca llegó, se cierra como 'nunca_llego' y en una renovación se vuelve a cobrar solo (apps/web/lib/suscripcion.ts:205, 231-235, 134-135, 462). En un 'Volver a Pro' (plan en Free) nadie lo reintenta solo (suscripcion.ts:423-425). EN línea 90.
- ES: Si en un día no hay respuesta, To'Latino le pregunta a Stripe qué pasó: si se cobró, tu período queda pagado (una vez); si tu banco lo rechazó, cuenta como un cobro fallido; si el cobro nunca llegó, no se cobró nada y la renovación se vuelve a intentar sola (si era un «Volver a Pro», sigues en Free y puedes tocarlo otra vez). Si Stripe no lo aclara, lo revisa el equipo de dinero. Nunca se cobra dos veces.
- EN: If there is no answer within a day, To'Latino asks Stripe what happened: if it was charged, your period is paid (once); if your bank declined it, it counts as a failed charge; if the charge never arrived, nothing was charged and the renewal is retried by itself (if it was a "Back to Pro", you stay on Free and can tap it again). If Stripe does not settle it, the money team reviews it. You are never charged twice.
**L40 (ES y EN)**
- Dice: | Quieres volver a Pro o cambiar la tarjeta mientras la página no recibe por una de esas razones | No se puede y no se cobra nada; la pantalla lo dice. |
- Pasa: El servidor solo lo niega si no hay suscripción, si está en Free o si hay un cobro fallido (apps/web/lib/suscripcion.ts:493-496). En prueba o con Pro al día, el cambio de tarjeta sí se guarda (suscripcion.ts:497-530); no se cobra en ese momento, y al tocar la renovación la página pasa a Free (suscripcion.ts:151-154, 470-471). EN línea 94.
- ES: | Quieres volver a Pro, o cambiar la tarjeta de un cobro fallido, mientras la página no recibe por una de esas razones | No se puede y no se cobra nada; la pantalla lo dice. En prueba o con Pro al día, la tarjeta sí se guarda (sin cobrar nada); cuando toca el cobro, no se cobra y la página pasa a Free. |
- EN: | You want to go back to Pro, or change the card after a failed charge, while the page takes nothing for one of those reasons | It does not let you and nothing is charged; the screen says so. In the trial or with Pro up to date, the card is saved (nothing is charged); when the charge is due, nothing is charged and the page moves to Free. |
**L46 (ES y EN)**
- Dice: **¿Quién puede cambiar el plan?** Solo el dueño (Cobros y plan toca dinero).
- Pasa: Las acciones del plan (planSeguir, planFree, planDeshacer) solo exigen la parte 'pay' del panel: entrar → accesoPanel(id, 'pay') (apps/web/app/panel/acciones-cobros.ts:17-19, 76-79, 87-89). En lib/panel.ts:33-34, un miembro del equipo con 'pay' en panel_access pasa. El dueño puede dar la parte «Cobros y plan» a su equipo (docs/ayuda/panel-equipo-acceso-por-parte.md:6), y en la base local hay un staff con {ord,pay} (la-economica). Ese miembro paga con SU tarjeta guardada y queda como quien paga (
- ES: **¿Quién puede cambiar el plan?** El dueño y quien de tu equipo tenga la parte «Cobros y plan» (toca dinero). Quien lo cambia paga con su propia tarjeta guardada.
- EN: **Who can change the plan?** The owner and anyone on your team with the «Payouts and plan» part (it involves money). Whoever changes it pays with their own saved card.

# Hogar 2

## docs/ayuda/planes-del-hogar.md
**L15 (ES y EN) · FRENA ABRIR**
- Dice: **Saltar la próxima** o **pausar un mes:** ese mes no hay visita ni cobro.
- Pasa: El cobro sale el mismo día del mes que la primera visita y las visitas van por día de la semana (p. ej. 2.º lunes), así que a veces el cobro sale antes de la visita. Si se salta o pausa después de ese cobro y antes de la visita, la visita pagada se quita, no se devuelve nada y lo que se salta es el cobro SIGUIENTE; la visita siguiente se da sin cobro nuevo (apps/web/lib/planes.ts:756-759, y planes.ts:730 quitarProxima; fecha de cobro planes.ts:118 y 399). Aplica también a las líneas 43-44 y EN 8
- ES: **Saltar la próxima** o **pausar un mes:** se quita esa visita y se salta un cobro. Si el cobro de ese mes todavía no salió, ese mes no hay visita ni cobro. Si ya salió, no se devuelve: no se cobra el mes siguiente y la visita siguiente va sin cobro nuevo.
- EN: **Skip the next one** or **pause a month:** that visit is removed and one charge is skipped. If that month's charge has not gone through yet, that month there is no visit and no charge. If it already has, it is not refunded: the following month is not charged and the following visit comes with no new charge.
**L28 (ES y EN) · FRENA ABRIR**
- Dice: **Hoy un plan es de una visita y un cobro cada mes.**
- Pasa: Los planes en meses fijos (p. ej. Plan de confort, visitas en abril y octubre) siguen a la venta: cobran cada mes pero no ponen visita cada mes (apps/web/lib/visible-publico.ts:43-44 solo exige fr = 'mes'; planes.ts:73 y 118 usan visit_months; planes.ts:399 cobra cada mes). Contradice las líneas 7-8 del mismo artículo. EN línea 95.
- ES: **Hoy un plan se cobra cada mes y pone una visita al mes, o solo en sus meses fijos** (p. ej. Plan de confort: abril y octubre, cobrando cada mes).
- EN: **Today a plan is charged every month and has one visit a month, or only in its fixed months** (e.g. Comfort plan: April and October, charged every month).
**L61 (ES y EN) · FRENA ABRIR**
- Dice: **¿Cobran si no hay visita?**
Si saltas o pausas, no.
- Pasa: Un plan de meses fijos (Plan de confort, item 196, visit_months [10,4], a la venta) se cobra cada mes: el cobro avanza con mesSiguiente sin mirar visit_months (apps/web/lib/planes.ts:370-371, 453-454), mientras siguienteVisita se salta los meses que no están en la lista (planes.ts:44-48). Así, hay meses con cobro y sin visita aunque no saltes ni pauses. Además, si el cobro del mes ya salió antes de la visita y entonces saltas o pausas, ese cobro no se devuelve (planes.ts:754-756; visitaSinDar so
- ES: **¿Cobran si no hay visita?** Un plan de meses fijos (como el Plan de confort) se cobra cada mes, aunque ese mes no tenga visita. En los demás, si saltas o pausas antes del cobro de ese mes, ese mes no se cobra; si el cobro ya salió, no se devuelve y no se cobra el mes siguiente.
- EN: **Do they charge if there is no visit?** A plan with fixed months (like the Comfort plan) is charged every month, even in a month with no visit. In the others, if you skip or pause before that month's charge, that month is not charged; if the charge already went through, it is not refunded and the following month is not charged.
**L67 (ES y EN)**
- Dice: Llega si tu cita tiene los avisos por
SMS encendidos (Booking › Detalles).
- Pasa: La visita de un plan no pasa por Booking › Detalles: nace siempre con sms: true y no hay interruptor para ella (apps/web/lib/planes.ts:159; el recordatorio filtra por ese dato en citas-flujo.ts:281 y manda plan_visita en citas-flujo.ts:287). EN líneas 134-135.
- ES: Las visitas de un plan siempre lo reciben: no tienes que encender nada.
- EN: Plan visits always get it: you do not need to turn anything on.

# Super Admin

**Primero, donde lo que falla parece la app y no el artículo** (decide: arreglas la app y el artículo queda, o pegas el texto):
- admin-conciliacion.md:153: Ninguna pantalla ni aviso usa ese nombre. La alerta offsession_stuck se llama «Cobro con tarjeta guardada sin respuesta» / «Saved-card charge with no answer» en Planes (apps/web/app/admin/Planes.tsx:26), y «un cobro con tarjeta guardada sin respuesta» en el av

## docs/ayuda/admin-conciliacion.md
**L15 (ES y EN)**
- Dice: **Una diferencia sin dueño avisa al instante** al equipo de dinero (Admin y Finanzas)
- Pasa: El aviso es uno por día conciliado: conciliarDia llama a alertar('recon_diff', dia) (apps/web/lib/conciliacion.ts:267), y alertar hace «on conflict (kind, subject_id) do nothing» y avisa solo si la alerta es nueva (dinero-alertas.ts:96-104; el comentario de conciliacion.ts:14 dice «una vez por día»). Si «Conciliar otra vez» saca una diferencia sin dueño nueva en un día que ya tenía su alerta (abierta o resuelta), no llega ningún aviso ni se reabre la alerta.
- ES: **La primera corrida de un día con diferencias sin dueño avisa al instante** al equipo de dinero (Admin y Finanzas), una sola vez por día: si «Conciliar otra vez» saca otra diferencia ese mismo día, no llega un aviso nuevo (mírala en el día).
- EN: **The first run of a day with unowned differences alerts the money team at once** (Admin and Finance), only once per day: if «Reconcile again» finds another difference on that same day, no new notice arrives (check it in the day).
**L16 (ES y EN)**
- Dice: el Inicio dice **«EL DINERO NO CUADRA»** hasta que alguien la
  toma.
- Pasa: El aviso del Inicio solo suma las diferencias sin dueño de los últimos 14 días (apps/web/app/admin/page.tsx: generate_series de hoy-14 a ayer sobre conciliacion_del_dia). Una más vieja que nadie tomó deja de salir ahí.
- ES: el Inicio dice **«EL DINERO NO CUADRA»** mientras haya una diferencia sin dueño de los últimos 14 días; pasado ese plazo deja de salir en el Inicio aunque nadie la haya tomado.
- EN: the home screen says **«THE MONEY DOES NOT ADD UP»** while a difference from the last 14 days has no owner; after that it no longer shows on Home even if nobody took it.
**L20 (ES y EN)**
- Dice: **devolución atascada** (Stripe la rechazó más veces que el número de Configuración: tarjeta cerrada,
  cuenta con disputa)
- Pasa: La alerta sale cuando los intentos llegan al número de Configuración, sin necesidad de pasarlo: r.attempts >= cfg_int('dinero_alerta_intentos'), 5 de fábrica (apps/web/lib/dinero-alertas.ts, barrerAlertasDinero; packages/db/migrations/0141_conciliacion.sql:344).
- ES: **devolución atascada** (Stripe no contestó tantas veces como el número de Configuración, 5 de fábrica; o la mandó el sistema solo y Stripe dijo que no —tarjeta cerrada, cuenta con disputa—: queda fallida con su saldo libre y, si todavía se debe, hay que devolverla otra vez)
- EN: **stuck refund** (Stripe did not answer as many times as the number in Configuration, 5 by default; or the system sent it on its own and Stripe said no —closed card, account with a dispute—: it is marked failed with its balance freed and, if still owed, it has to be refunded again)
**L23 (ES y EN) · FRENA ABRIR**
- Dice: dijo que no llegó a la tarjeta: queda fallida, su saldo vuelve al cobro y, si todavía se debe, se devuelve otra vez)
- Pasa: Nada se devuelve otra vez solo. Cuando Stripe da por fallida una devolución que ya estaba hecha, la app la deja fallida, el saldo vuelve al cobro y abre la alerta refund_failed, cuyo texto pide al equipo hacerlo: «si todavía se debe, devuélvela otra vez» (apps/web/lib/cobros.ts:1332-1333, avisarFallida). En boletos, «Devolver otra vez» es un botón que una persona toca (cobros.ts:1323-1326). La línea 206 del mismo artículo ya lo dice bien («Si todavía se debe, devuélvela otra vez»). En inglés (lí
- ES: dijo que no llegó a la tarjeta: queda fallida y su saldo vuelve al cobro; nada se devuelve otra vez solo: si todavía se debe, devuélvela otra vez tú)
- EN: said it did not reach the card: it is marked failed and its balance goes back to the charge; nothing is refunded again by itself: if it is still owed, refund it again yourself)
**L94 (ES y EN)**
- Dice: **Resolver a mano** (solo devoluciones y reversiones atascadas que **siguen pendientes**, y que Stripe ya intentó **o** que llevan **23 horas** anotadas
- Pasa: No es solo lo pendiente. La devolución de lo no usado de un patrocinio, la de lo que Stripe hizo de más y la reversión de un pago a un repartidor ofrecen «Resolver a mano» también ya fallidas (apps/web/lib/dinero-alertas.ts:308-326; notaAlerta 513-514: status in ('pending','failed')). La línea 187 del artículo lo dice para el patrocinio. En inglés, línea 442 («only stuck refunds and reversals that are still pending»).
- ES: **Resolver a mano** (devoluciones y reversiones atascadas que **siguen pendientes**, y que Stripe ya intentó **o** que llevan **23 horas** anotadas sin un solo intento; la devolución de lo no usado de un patrocinio, la de lo que Stripe hizo de más y la reversión de un pago a un repartidor, también cuando Stripe las dejó fallidas)
- EN: **Resolve manually** (stuck refunds and reversals that are **still pending**, and that Stripe already tried **or** that have been recorded for **23 hours** without a single attempt; the refund of the unused part of a sponsorship, the refund of what Stripe made in excess and the reversal of a driver payout also when Stripe left them failed)
**L97 (ES y EN)**
- Dice: Si la devolución ya quedó hecha o fallida, la alerta es solo informativa: no ofrece «Resolver a mano».
- Pasa: Eso vale para la devolución de un cobro, pero no para todas. «Resolver a mano» sí sale con la devolución fallida de lo no usado de un patrocinio, con la de lo que Stripe hizo de más y con la reversión fallida de un pago a un repartidor (apps/web/lib/dinero-alertas.ts, columna «mano» de alertasDinero: sponsorship_refunds con status 'failed', driver_payout_reversals con status 'failed', gateway_refunds con status 'failed'; botón en apps/web/app/admin/Planes.tsx). El mismo artículo lo dice en la lí
- ES: Una devolución de un cobro (también de boletos o del tramo de un repartidor) o una reversión al organizador que ya quedó hecha o fallida deja la alerta solo informativa: no ofrece «Resolver a mano». Sí lo ofrecen, también cuando quedaron fallidas (nunca cuando ya están hechas), la devolución de lo no usado de un patrocinio, «Devolver lo que Stripe hizo de más» y la reversión de un pago a un repartidor.
- EN: A charge refund (also for tickets or for a driver leg) or an organizer reversal that is already done or failed leaves the alert informational only: it does not offer «Resolve manually». It is still offered, also when they failed (never once done), for the refund of the unused part of a sponsorship, for «Refund what Stripe made in excess» and for the reversal of a driver payout.
**L112 (ES y EN)**
- Dice: | La devolución de la alerta ya quedó fallida o hecha | La alerta se ve sin «Resolver a mano» (informativa): «Me hago cargo» y «Resuelta» siguen. |
- Pasa: Con la devolución de un patrocinio, la de lo que Stripe hizo de más o la reversión de un pago a un repartidor en estado fallido, la alerta sí ofrece «Resolver a mano» (apps/web/lib/dinero-alertas.ts, columna «mano» de alertasDinero).
- ES: | La devolución de un cobro (o la reversión al organizador) de la alerta ya quedó fallida o hecha | La alerta se ve sin «Resolver a mano» (informativa): «Me hago cargo» y «Resuelta» siguen. En una devolución de patrocinio, en lo que Stripe hizo de más o en la reversión de un pago a un repartidor que quedó fallida, «Resolver a mano» sí sale. |
- EN: | The alert's charge refund (or organizer reversal) is already failed or done | The alert shows without «Resolve manually» (informational): «I’ll take it» and «Resolved» remain. For a sponsorship refund, a refund of what Stripe made in excess or a driver payout reversal that failed, «Resolve manually» is still shown. |
**L153 (ES y EN) · ¿app?**
- Dice: «un cobro fuera de sesión atascado» (offsession_stuck, por la llave)
- Pasa: Ninguna pantalla ni aviso usa ese nombre. La alerta offsession_stuck se llama «Cobro con tarjeta guardada sin respuesta» / «Saved-card charge with no answer» en Planes (apps/web/app/admin/Planes.tsx:26), y «un cobro con tarjeta guardada sin respuesta» en el aviso al equipo (dinero-alertas.ts, QUE). Igual en la línea 151, y en inglés en 499 y 501 («a stuck off-session charge»).
- ES: «Cobro con tarjeta guardada sin respuesta» (offsession_stuck, por la llave)
- EN: «Saved-card charge with no answer» (offsession_stuck, by the key)
**L360 (EN)**
- Dice: and the home screen says **«The money doesn’t balance»** until someone takes
- Pasa: El Inicio en inglés dice «THE MONEY DOES NOT ADD UP» (apps/web/app/admin/page.tsx, nota de dn). «The money doesn’t balance» es el título de la alerta en Planes (apps/web/app/admin/Planes.tsx:26). Además el Inicio solo cuenta los últimos 14 días (ver el hallazgo de la línea 16).
- ES: (sin cambio en español)
- EN: and the home screen says **«THE MONEY DOES NOT ADD UP»** while any difference from the last 14 days has no owner.
**L442 (EN)**
- Dice: **Resolve by hand** (only stuck refunds and reversals that are **still pending**
- Pasa: En inglés el botón se llama «Resolve manually», no «Resolve by hand» (apps/web/app/admin/Planes.tsx, E2("Resolver a mano", "Resolve manually")). Se repite en las líneas 445, 460 y 464, mientras las líneas 527 y 537 usan el nombre correcto.
- ES: (sin cambio en español)
- EN: Use «Resolve manually» in lines 442, 445, 460 and 464, e.g. **Resolve manually** (only stuck refunds and reversals that are **still pending**
## docs/ayuda/admin-disputas.md
**L28 (ES y EN)**
- Dice: Va la constancia con la línea de tiempo (la foto llega con el Repartidor). / The delivery record goes with the timeline (the photo will come with the Repartidor app).
- Pasa: La foto de la entrega ya existe: el repartidor la toma al entregar y, si está, se adjunta a la evidencia como archivo aparte: apps/web/lib/repartidor.ts:301 y apps/web/lib/disputas.ts:273-277 y 328. Sin foto va la constancia, con el código del cliente si lo hubo (disputas.ts:214). En EN es la línea 64.
- ES: Va la constancia con la línea de tiempo (y, si el cliente dio su código de 4 cifras, lo dice). Cuando el repartidor tomó foto en la entrega y todavía está guardada, va también al banco como archivo aparte.
- EN: The delivery record goes with the timeline (and says so if the customer gave their 4-digit code). When the driver took a photo at delivery and it is still stored, it also goes to the bank as a separate file.
**L60 (EN)**
- Dice: | Responding twice | Not allowed: "This dispute was already answered or closed." |
- Pasa: El mensaje sale solo en español, aunque el equipo use inglés: apps/web/lib/disputas.ts:312 devuelve msg: "Esta disputa ya se respondió o se cerró." y apps/web/app/admin/acciones-colas.ts:1000 lo pasa tal cual (no(r.msg)). La fila de al lado (l.62) sí avisa «(in Spanish on screen)».
- ES: 
- EN: | Responding twice | Not allowed: "This dispute was already answered or closed." (in Spanish on screen) |
## docs/ayuda/admin-margenes.md
**L9 (ES y EN)**
- Dice: **Pedido pequeño**: el **umbral** ($12: se cobra si el subtotal es menor) y el **monto** ($2). / **Small order**: the **threshold** ($12: charged if the subtotal is below it) and the **amount** ($2).
- Pasa: En comida, el pedido pequeño y el porcentaje del cargo de servicio se calculan sobre el subtotal menos el cupón, no sobre el subtotal: apps/web/lib/pedir.ts:606 (cargosDe(RC, sub - desc, conTarjeta)) y la base lo vuelve a comprobar con subtotal_cents - discount_cents (packages/db/migrations/0415_margenes_cargo_servicio.sql:173). Un pedido de $13 con cupón de $2 sí paga los $2. En EN es la línea 39.
- ES: **Pedido pequeño**: el **umbral** ($12: se cobra si lo que se paga por los productos, el subtotal menos el cupón, es menor) y el **monto** ($2).
- EN: **Small order**: the **threshold** ($12: charged if what is paid for the items, the subtotal minus any coupon, is below it) and the **amount** ($2).
**L10 (ES y EN)**
- Dice: cada negocio elige el suyo (de fábrica $8) en su panel, en Entrega › DoorDash. / each business picks its own (default $8) in its dashboard, under Delivery › DoorDash.
- Pasa: El tope de fábrica en el panel del negocio es $5, o el máximo de la ciudad si es menor: apps/web/lib/drive-panel.ts:24 (DRIVE_DE_FABRICA tope: 500) y :49. Los $8 son de margin_rules.drive_cap_cents, una columna sin uso (lib/margenes.ts:16-17). En EN es la línea 40.
- ES: cada negocio elige el suyo en su panel, en Entrega › DoorDash (de fábrica $5, o el máximo de su ciudad si es menor).
- EN: each business picks its own in its dashboard, under Delivery › DoorDash (default $5, or its city's maximum if that is lower).
**L20 (ES y EN)**
- Dice: Hoy la app no les manda un aviso a los negocios: si cambia, avísales tú. / Today the app doesn't send businesses a notice: if it changes, let them know yourself.
- Pasa: Al programar un cambio de comisión de una ciudad, la app manda el aviso biz_comision_cambio a los negocios activos que cobran con tarjeta y venden comida o mercado (o ya vendieron pedidos). Sale al guardar y el barrido termina lo que falte: apps/web/app/admin/acciones-planes.ts:202 (avisarCambiosDeComision), apps/web/lib/comision-aviso.ts:7-15 y 74, apps/web/lib/barrido.ts:242. En EN es la línea 50.
- ES: La app les manda sola el aviso a los negocios de esa ciudad a los que les toca (los activos que cobran con tarjeta en la app y venden comida o del mercado, o ya vendieron pedidos), con la comisión de antes, la nueva y la fecha en que rige.
- EN: The app sends the notice by itself to the businesses in that city it affects (active ones that charge by card in the app and sell food or market items, or already sold orders), with the old commission, the new one and the date it applies.
## docs/ayuda/admin-negocio-dinero.md
**L7 (ES y EN)**
- Dice: la comisión de To'Latino sobre lo cobrado. / and To'Latino's fee on what was charged.
- Pasa: La cifra «COMISIÓN TO'LATINO» de esta pestaña suma fee_cents entero, que incluye el cargo de servicio y el pedido pequeño que paga el cliente; lo mismo la «comisión» de cada cobro. No es solo la comisión del negocio: apps/web/lib/admin-dinero.ts:19 y 49, apps/web/lib/cobros.ts:57-59 y 124. En EN es la línea 59.
- ES: lo que se quedó To'Latino de lo cobrado, sin lo devuelto (la comisión del negocio más, en pedidos con tarjeta, el cargo de servicio y el de pedido pequeño que pagó el cliente).
- EN: and what To'Latino kept from what was charged, minus refunds (the business commission plus, on card orders, the service fee and small order fee the customer paid).
**L7 (ES y EN)**
- Dice: retenido ahora (pedidos que el negocio todavía no acepta) / held now (orders the business has not accepted yet)
- Pasa: La cifra suma todos los cobros en estado 'held' del negocio. Eso incluye pedidos del mercado ya aceptados, que siguen retenidos hasta que se entregan o recogen y se cobra lo real: apps/web/lib/admin-dinero.ts:17 y apps/web/lib/mercado.ts:322-341. La pantalla dice «esperando que el negocio acepte», que también se queda corto. En EN es la línea 59.
- ES: retenido ahora (apartado en la tarjeta y sin cobrar: pedidos que el negocio todavía no acepta y, por ejemplo, pedidos del mercado aceptados que aún no se entregan)
- EN: held now (held on the card and not charged yet: orders the business has not accepted and, for example, accepted market orders not delivered yet)
**L61 (EN)**
- Dice: A list of the bank payouts of the last weeks with their status: SENT, NEXT or ON HOLD.
- Pasa: En inglés la pantalla dice SENT, NEXT o PAUSED: apps/web/app/admin/N360Dinero.tsx (etiqueta E2("EN PAUSA", "PAUSED")).
- ES: Lista de los pagos al banco de las últimas semanas con su estado: ENVIADO, PRÓXIMO o EN PAUSA.
- EN: A list of the bank payouts of the last weeks with their status: SENT, NEXT or PAUSED.
**L67 (EN)**
- Dice: **Card charges:** the last 12 (number, customer, card, fee, refunded) and «View in Transactions».
- Pasa: El enlace en inglés dice «See in Transactions»: apps/web/app/admin/N360Dinero.tsx (E2("Ver en Transacciones", "See in Transactions")).
- ES: **Cobros con tarjeta:** los últimos 12 (número, cliente, tarjeta, comisión, devuelto) y «Ver en Transacciones».
- EN: **Card charges:** the last 12 (number, customer, card, fee, refunded) and «See in Transactions».
**L82 (EN)**
- Dice: The owner gets «Bank payouts paused» and sees it in Payouts.
- Pasa: El título en inglés del aviso pay_hold es «Bank payouts on hold» (packages/db/migrations/0037_pagos_pausados.sql:10; igual en la base).
- ES: El dueño recibe «Pagos al banco en pausa» y lo ve en Cobros.
- EN: The owner gets «Bank payouts on hold» and sees it in Payouts.
**L84 (EN)**
- Dice: it says «Stripe did not answer: it is asked again by itself in a few minutes» (in Spanish on screen)
- Pasa: El mensaje sí sale en inglés y con otro texto: «Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.» (o «Payouts resumed here…»): apps/web/app/admin/acciones-dinero.ts:47.
- ES: dice «Pagos en pausa aquí. Stripe no respondió: se le vuelve a pedir solo en unos minutos» (o «Pagos reanudados aquí…»)
- EN: it says «Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.» (or «Payouts resumed here…»)
**L89 (EN)**
- Dice: It is not cancelled: «The bank had already charged this period…» and the plan stays Pro until the end of the period.
- Pasa: Las acciones de plan devuelven siempre el mensaje en español, aunque el equipo use inglés (return { ok: false, mensaje: r.msg.es }): apps/web/app/admin/acciones-planes.ts (función hacer). Igual en las líneas 90 y 91 («The plan is being processed…», «The plan changed meanwhile»).
- ES: No se anula: «El banco ya había cobrado este período…» y el plan sigue en Pro hasta el fin del período.
- EN: It is not cancelled: «The bank had already charged this period…» (in Spanish on screen) and the plan stays Pro until the end of the period. [Also add «(in Spanish on screen)» to «The plan is being processed right now…» and «The plan changed meanwhile».]
**L92 (EN)**
- Dice: It says «Not connected · does not charge online»; there are no payouts to pause.
- Pasa: En inglés la pantalla dice «Not connected · no online payments»: apps/web/app/admin/N360Dinero.tsx (celda ACCOUNT).
- ES: Dice «Sin conectar · no cobra en línea»; no hay pagos que pausar.
- EN: It says «Not connected · no online payments»; there are no payouts to pause.
## docs/ayuda/admin-planes.md
**L13 (ES y EN)**
- Dice: **Comisiones:** la vigente por tipo (pedidos 10 %, citas 8 %, boletos 5 % + $1, apartados 6 %, reservaciones $0) y las
  programadas.
- Pasa: Hay 13 tipos, no 5: además mercado 10 %, planes del hogar 8 %, rentas 6 %, inscripciones 8 %, fiestas 8 %, viajes y envíos 8 %, eventos privados 8 % y noche 5 % + $1 (packages/db/migrations/0034_pagos.sql:37-39, 0053, 0064, 0070, 0074, 0081, 0085, 0114). En una ciudad con Márgenes propios, la de pedidos y mercado es la de Márgenes (apps/web/app/admin/Planes.tsx:174). EN línea 92.
- ES: **Comisiones:** la vigente por tipo (pedidos y mercado 10 %; citas, planes del hogar, inscripciones, fiestas, viajes y envíos y eventos privados 8 %; apartados y rentas 6 %; boletos y noche 5 % + $1; reservaciones $0) y las programadas. En una ciudad con Márgenes propios, la de pedidos y mercado es la de Márgenes.
- EN: **Fees:** the current one by type (orders and market 10 %; bookings, home plans, enrollments, parties, trips and shipping and private events 8 %; holds and rentals 6 %; tickets and nightlife 5 % + $1; reservations $0) and the scheduled ones. In a city with its own Margins, the orders and market fee is the one in Margins.

# Tiendas

## docs/ayuda/apartar-productos.md
**L39 (ES y EN)**
- Dice: Ya enviado no se puede cancelar desde la app: usa Mensaje o la ayuda con la compra.
- Pasa: Con el envío en camino no sale «Ayuda con la compra»: está «Mensaje» y, pasado el plazo, «No me llegó». La ayuda con la compra sale cuando ya está entregado o cerrado como no entregado. apps/web/app/(app)/apartado/[num]/ApartadoEstado.tsx:195, :233 y :249; lib/ayuda-cita.ts ayudaDeCita (motivo «aun» antes del plazo).
- ES: Ya enviado no se puede cancelar desde la app. Para hablar con la tienda usa tus Mensajes (en tu apartado sale «Mensaje» junto a «Ver el seguimiento» si la tienda pegó el enlace). Si pasa el plazo sale «No me llegó»; ya entregado, «Ayuda con la compra».
- EN: Once shipped it cannot be cancelled from the app. To talk to the store use your Messages (your hold shows "Message" next to "Track it" if the store pasted the link). If the time limit passes, "It never arrived" appears; once delivered, "Purchase help".
**L65 (ES y EN)**
- Dice: | La tienda no responde a tiempo | Tiene hasta 30 minutos antes de tu hora (al menos 30 minutos). Si no, vence, vuelve al estante y te avisamos. No se cobra nada. |
- Pasa: Eso vale solo para lo que se recoge. Con envío a tu casa (igual que en plan) no hay hora de recogida y la tienda tiene 4 horas para contestar; si no, vence y se suelta lo retenido. apps/web/lib/apartados.ts:309 (respond_by = now() + interval '4 hours') frente a :313 (30 minutos antes); barrido en barrerApartados (:856 en adelante).
- ES: | La tienda no responde a tiempo | Si lo recoges, tiene hasta 30 minutos antes de tu hora (al menos 30 minutos). Con envío, tiene 4 horas. Si no, vence, vuelve al estante y te avisamos. No se cobra nada; lo retenido se libera. |
- EN: | The store does not reply in time | If you pick it up, it has until 30 minutes before your time (at least 30 minutes). With shipping, it has 4 hours. If not, it expires, goes back on the shelf and we tell you. Nothing is charged; anything held is released. |
**L69 (ES y EN)**
- Dice: Ese artículo queda «Agotado» en la Tienda hasta que la tienda lo corrija.
- Pasa: Solo quedan en 0 los artículos con tallas o con existencias contadas (stock_mode 'qty'). Uno sin conteo de existencias sigue a la venta. apps/web/lib/apartados.ts en apartadoNegocio «no» (update items ... and i.stock_mode = 'qty'; update item_variants ...) y tiendaVenta :71-80 (sin conteo cuenta como 99).
- ES: Si la tienda lleva la cuenta de ese artículo, queda «Agotado» en la Tienda hasta que la tienda lo corrija; si era una talla, se agota solo esa talla.
- EN: If the store keeps a count of that item, it is marked "Sold out" in the Store until the store corrects it; if it was a size, only that size is marked sold out.
**L73 (ES y EN)**
- Dice: | Con envío: tu banco pide una verificación extra | Por ahora no se puede con esa tarjeta: prueba otra o recógelo en la tienda. |
- Pasa: La app abre la confirmación del banco (3-D Secure) y al confirmar vuelve a enviar el mismo pedido; también al pagar en línea lo que se recoge. apps/web/lib/apartados.ts:294 y :300 (pideVerificar) y app/(app)/n/[id]/apartar/Apartar.tsx (useVerificacion, V.pide). Solo si no se puede confirmar pide otra tarjeta.
- ES: | Con envío o pagando en línea: tu banco pide confirmar que eres tú | Se abre la confirmación de tu banco; al confirmar, se envía tu apartado. No se cobra nada hasta entonces. Si no se puede confirmar, prueba otra tarjeta o paga en la tienda al recogerlo. |
- EN: | With shipping or paying online: your bank asks you to confirm it is you | Your bank's confirmation opens; once you confirm, your hold is sent. Nothing is charged until then. If it cannot be confirmed, try another card or pay in store at pickup. |
## docs/ayuda/plan-de-pagos-layaway.md
**L37 (ES y EN) · FRENA ABRIR**
- Dice: | Cancelas un plan vivo | Te devuelven **lo abonado menos el cargo** (10 % de lo abonado, o lo que diga el acuerdo): lo pagado en la app vuelve a tu tarjeta; lo pagado en la tienda te lo devuelve la tienda. El artículo vuelve al estante. |
- Pasa: El cargo (cancel_pct de TODO lo pagado, app + tienda) se descuenta primero de lo pagado en la app: a la tarjeta vuelve lo cobrado en la app MENOS el cargo, y la tienda devuelve lo pagado en la tienda. apps/web/lib/layaway.ts planDe (cargo = pagado*cargo/100; app = max(0, enApp - cargo); tienda = pagado - cargo - app) y reembolsarPlan (objetivo = cobrado - fee_kept_cents; 'El cargo se toma primero de lo cobrado en la app'). La pantalla de cancelar lo dice así (ApartadoEstado.tsx:260, P.siCancela.
- ES: | Cancelas un plan vivo | Te devuelven **lo pagado menos el cargo** (10 % de todo lo que pagaste, o lo que diga el acuerdo). El cargo se descuenta de lo pagado en la app: eso, menos el cargo, vuelve a tu tarjeta; lo pagado en la tienda te lo devuelve la tienda. Antes de confirmar, la pantalla te dice cuánto va a cada lado. El artículo vuelve al estante. |
- EN: | You cancel a live plan | You get back **what you paid minus the fee** (10 % of everything you paid, or whatever the agreement says). The fee comes out of what you paid in the app: that amount, minus the fee, goes back to your card; what you paid at the store is refunded by the store. Before you confirm, the screen shows how much goes each way. The item goes back on the shelf. |
**L40 (ES y EN)**
- Dice: | Tu banco pide verificación extra | Por ahora esa tarjeta no sirve para el plan: usa otra o paga en la tienda. |
- Pasa: La app sí completa la verificación del banco (3-D Secure), tanto para el abono como para cada cuota: abre la confirmación y repite el mismo cobro. apps/web/lib/apartados.ts:287 y lib/layaway.ts pagarCuota (pideVerificar); pantallas app/(app)/n/[id]/apartar/Apartar.tsx (V.pide) y app/(app)/apartado/[num]/ApartadoEstado.tsx:104-110. Solo si no se puede abrir esa confirmación pide otra tarjeta.
- ES: | Tu banco pide confirmar que eres tú | Se abre la confirmación de tu banco; al confirmarla, sigue. Hasta entonces no se cobra nada. Si no se puede confirmar: para el abono, usa otra tarjeta; para un pago del plan, usa otra tarjeta o paga en la tienda. |
- EN: | Your bank asks you to confirm it is you | Your bank's confirmation opens; once you confirm, it continues. Nothing is charged until then. If it cannot be confirmed: for the down payment, use another card; for a plan payment, use another card or pay at the store. |
**L59 (EN)**
- Dice: On the item you see "DOWN PAYMENT 20 % · 4 PAYMENTS" (whatever the store says).
- Pasa: La etiqueta en inglés es «DOWN 20 % · 4 PAYMENTS» (apps/web/app/(app)/n/[id]/Tienda.tsx:141).
- ES: En el artículo ves «ABONO 20 % · 4 PAGOS» (lo que diga la tienda).
- EN: On the item you see "DOWN 20 % · 4 PAYMENTS" (whatever the store says).

# Comida 2

**Primero, donde lo que falla parece la app y no el artículo** (decide: arreglas la app y el artículo queda, o pegas el texto):
- admin-pagos-a-repartidores.md:8: Solo los Mandaos retienen y cobran. Los Envíos de negocios todavía no cobran nada: retenerTramo solo lo llaman apps/web/lib/mandao-cliente.ts, mandao-barrido.ts:92 y cobrarAlRepartidor (repartidor-dinero.ts:388). El viaje de un Envío de negocio queda «Por conf
- panel-quien-paga-el-viaje.md:6: Hoy ningún pedido de comida o del mercado se crea con repartidor independiente: nada cotiza un viaje de tipo «pedido», y congelarViaje, viajeDelPedido, asentarViajeNegocio y devolverViaje (apps/web/lib/reparto-paga.ts:105-175) no los llama nadie. Solo existe l
- panel-quien-paga-el-viaje.md:10: Ninguna pantalla lo enseña: viajeDelPedido y repartoDeCotizacion (apps/web/lib/reparto-paga.ts:85,139) no se importan desde ninguna pantalla del panel ni del cliente.
- panel-quien-paga-el-viaje.md:27: Es el mismo hueco que el de la línea 10, pero en el FAQ (EN línea 61): ninguna pantalla del panel llama a viajeDelPedido ni a repartoDeCotizacion (lib/reparto-paga.ts:84,116), y ningún pedido de comida o del mercado lleva repartidor independiente.

## docs/ayuda/admin-pagos-a-repartidores.md
**L8 (ES y EN) · ¿app?**
- Dice: Cada tramo de un repartidor independiente se cobra a To'Latino (no a un negocio): se **retiene** al pedir y se **suelta** si nadie lo tomó. / Each leg of an independent driver is charged to To'Latino (not to a business): it is **held** when ordered and **released** if nobody took it.
- Pasa: Solo los Mandaos retienen y cobran. Los Envíos de negocios todavía no cobran nada: retenerTramo solo lo llaman apps/web/lib/mandao-cliente.ts, mandao-barrido.ts:92 y cobrarAlRepartidor (repartidor-dinero.ts:388). El viaje de un Envío de negocio queda «Por confirmar» y no entra al libro. El artículo del repartidor lo dice en sus notas del equipo (repartidor-ganancias-y-pagos.md:83).
- ES: Cada tramo de un Mandao con repartidor independiente se cobra en la cuenta de To'Latino (no en la de un negocio): se **retiene** al pedir y se **suelta** si nadie lo tomó. Los Envíos de negocios todavía no se cobran y, sin dinero retenido, el despacho no se los ofrece a repartidores independientes: hoy solo los llevan los fijos del negocio.
- EN: Each leg of a Mandao with an independent driver is charged on To'Latino's account (not a business's): it is **held** when ordered and **released** if nobody took it. Business deliveries are not charged yet and, with no money held, dispatch does not offer them to independent drivers: today only the business's own drivers carry them.
**L10 (ES y EN)**
- Dice: y el cargo de cancelación de un Mandao con el repartidor en camino, al cancelar. / and the cancellation fee of a Mandao with the driver on the way, on canceling.
- Pasa: Con el repartidor en camino no siempre hay cargo: es gratis los primeros minutos tras aceptar (de fábrica 2) y, después, mientras no haya llegado a recoger ni se haya acercado (de fábrica 150 m). packages/db/migrations/0291_mandao_sin_repartidor_y_cancelar.sql:21-58.
- ES: y el cargo de cancelación de un Mandao, cuando toca, al cancelar quien lo pidió: con el repartidor en camino, pasados los minutos gratis desde que aceptó (de fábrica 2) y si ya llegó a recoger o se acercó a la recogida (de fábrica 150 m).
- EN: and the cancellation fee of a Mandao, when it applies, when whoever ordered it cancels: with the driver on the way, after the free minutes since accepting (2 by default) and if they already arrived at the pickup or got closer to it (150 m by default).
**L81 (ES y EN)**
- Dice: **Un tramo se cancela con su viaje ya cobrado** (después de «Recogí»): ese dinero no va solo al libro del repartidor.
- Pasa: Un tramo no se cancela después de «Recogí»: tramo_paso_valido no tiene picked_up -> cancelled (packages/db/migrations/0270_envios_mandao_tramos.sql:291-302), y el equipo recibe «Ya se recogió: ya no se puede cancelar» (apps/web/lib/reparto-admin-vivo.ts:36). El viaje solo se captura con el tramo en picked_up o después (apps/web/lib/mandao-barrido.ts:40), y cancelar antes suelta lo retenido (repartidor-dinero.ts:1177). La alerta tramo-cancelado (repartidor-dinero.ts:1383-1389) es una red para un 
- ES: **Un tramo cancelado con su viaje cobrado** (no pasa por el camino normal: lo recogido ya no se cancela y cancelar antes suelta lo retenido): ese dinero no va solo al libro del repartidor.
- EN: **A canceled leg with its trip charged** (it does not happen on the normal path: a picked-up leg can no longer be canceled and canceling earlier releases the hold): that money does not go to the driver's ledger on its own.
## docs/ayuda/admin-tarifas-del-reparto.md
**L6 (ES y EN)**
- Dice: **Cinco tarjetas por ciudad**: lo que cobra el viaje, el tiempo, la hora pico y la zona, el mal tiempo, el cargo del cliente y lo que gana el repartidor. / **Five cards per city**: trip price, time, peak hour and zone, bad weather, the customer's fee and what the driver earns.
- Pasa: Las cinco tarjetas base son: «Lo que gana el independiente» (por entrega, por milla, por minuto, mínimo), «Extras» (hora pico, zona, mal tiempo), «Lo que paga el cliente», «Envíos y Mandaos» y «Límites» (distancia máxima, tiempo para aceptar). Con las dos de más abajo son siete: apps/web/app/admin/Tarifas.tsx:40-72. En EN es la línea 46.
- ES: **Cinco tarjetas por ciudad**: lo que gana el independiente (por entrega, por milla, por minuto y el mínimo), los extras (hora pico, zona y mal tiempo), lo que paga el cliente (cargo de delivery, millas incluidas, milla extra y cargo de servicio), envíos y Mandaos, y los límites (distancia máxima y tiempo para aceptar).
- EN: **Five cards per city**: what the independent earns (per delivery, per mile, per minute and the minimum), extras (peak hours, zone and bad weather), what the customer pays (delivery fee, included miles, extra mile and service fee), shipments and Mandaos, and limits (maximum distance and time to accept).
**L48 (EN)**
- Dice: the message says "Rate saved · drivers already see it".
- Pasa: En inglés el mensaje dice «Rate saved · drivers see it now»: apps/web/app/admin/acciones-tarifas.ts:42 (y lib/cms-cadenas-e2.json, ADM-TARIFAS.e2-7d94994db0fa).
- ES: 
- EN: the message says "Rate saved · drivers see it now".
## docs/ayuda/doordash-respaldo.md
**L33 (ES y EN) · FRENA ABRIR**
- Dice: DoorDash recibe tu nombre de pila, teléfono y dirección solo para esa entrega / DoorDash receives your first name, phone and address only for that delivery
- Pasa: DoorDash recibe además la nota de entrega que escribe la persona (portón, piso, dónde estacionar), si es para dejar en la puerta, el monto de los productos, la propina y cuántos artículos son, sin nombres: apps/web/lib/drive-despacho.ts:162-164 (instrucciones: r.drop.note, sinContacto), apps/web/lib/drive-proveedor.ts:251-265, apps/web/app/(app)/n/[id]/pagar/Pagar.tsx:251 y 510. La línea de la pantalla de pago (Pagar.tsx:545) tampoco menciona la nota. En EN es la línea 65.
- ES: DoorDash recibe tu nombre de pila, tu teléfono, tu dirección y las indicaciones de entrega que escribas (y si es para dejar en la puerta), además del número del pedido, el monto, la propina y cuántos artículos son (sin sus nombres), solo para esa entrega
- EN: DoorDash receives your first name, phone, address and any delivery instructions you write (and whether to leave it at the door), plus the order number, the amount, the tip and how many items there are (without their names), only for that delivery
## docs/ayuda/mandao-pagar-y-tu-gente.md
**L9 (ES y EN)**
- Dice: Se paga con una de tus **tarjetas guardadas**: la cancelación con cargo, la propina de después y el «cada semana» se cobran después con esa misma tarjeta.
- Pasa: Hay otro cobro después de pedir, fuera de sesión, con esa misma tarjeta: si nadie abre en la entrega, la vuelta al lugar de recogida se retiene y se cobra aparte. Lo hacen retenerTramo con clase 'return' y fuera: true, y cobrarVuelta (lib/mandao-barrido.ts:92,106-121), que avisa con mandao_vuelta («Se cobró la vuelta, {monto}»). La lista de la línea 9 y la del FAQ «¿Por qué solo con tarjeta guardada?» (línea 78; EN 88 y 156) lo dejan fuera. mandao.md:54 sí lo explica.
- ES: Se paga con una de tus **tarjetas guardadas**: la cancelación con cargo, la propina de después, el «cada semana» y, si nadie abre en la entrega, la vuelta al lugar de recogida se cobran después con esa misma tarjeta.
- EN: You pay with one of your **saved cards**: a cancellation fee, the after-delivery tip, «every week» and, if nobody answers at delivery, the return trip to the pickup place are charged later to that same card.
**L18 (ES y EN)**
- Dice: **De una persona a otra** las dos personas necesitan su dirección guardada. (línea 8: «Con la dirección guardada de dos personas puedes pedir **De una persona a otra**»; EN línea 97: «needs a saved address for both people»)
- Pasa: Solo quien lo entrega necesita dirección guardada (apps/web/lib/mandao-cliente.ts:104-108; reparto-envios.ts:169-170). Si quien recibe no la tiene, la pantalla pone sola «la pone la otra persona» y le manda el link (apps/web/app/(app)/mandao/Mandao.tsx:254,278).
- ES: **De una persona a otra** quien lo entrega necesita su dirección guardada; quien recibe, si no la tiene, la pone con su link. (línea 8: «Si quien lo entrega tiene su dirección guardada, puedes pedir **De una persona a otra** (de casa de Mami a la de Tía Rosa).»)
- EN: **From one person to another** needs a saved address for whoever hands it over; if the recipient has none, they add it with their link.
## docs/ayuda/panel-quien-paga-el-viaje.md
**L6 (ES y EN) · FRENA ABRIR · ¿app?**
- Dice: Cuando un pedido de comida o del mercado lo lleva un **repartidor independiente de To'Latino**, el viaje tiene un **cargo de delivery**. Quién lo paga lo decide To'Latino **por ciudad**, de una de tres formas:
- Pasa: Hoy ningún pedido de comida o del mercado se crea con repartidor independiente: nada cotiza un viaje de tipo «pedido», y congelarViaje, viajeDelPedido, asentarViajeNegocio y devolverViaje (apps/web/lib/reparto-paga.ts:105-175) no los llama nadie. Solo existe la regla por ciudad en Super Admin (app/admin/acciones-tarifas.ts:86). El propio artículo lo dice en la sección solo-equipo (línea 35), que no llega al negocio.
- ES: Todavía no está conectado: hoy ningún pedido de comida o del mercado lo lleva un repartidor independiente de To'Latino, así que por tus pedidos no se te cobra ningún viaje (los Envíos que mandas tú van aparte). Cuando se conecte, el viaje tendrá un **cargo de delivery** y To'Latino decidirá **por ciudad** quién lo paga, de una de tres formas (lo de abajo explica cómo funcionará):
- EN: Not connected yet: today no food or market order is carried by an independent To'Latino driver, so you are not charged for any trip on your orders (the Deliveries you send yourself are separate). Once it is connected, the trip will have a **delivery fee** and To'Latino will decide **per city** who pays it, in one of three ways (what follows explains how it will work):
**L10 (ES y EN) · FRENA ABRIR · ¿app?**
- Dice: **Antes de aceptar** un pedido ves cuánto te toca del viaje. El cliente ve su cargo de delivery antes de pagar.
- Pasa: Ninguna pantalla lo enseña: viajeDelPedido y repartoDeCotizacion (apps/web/lib/reparto-paga.ts:85,139) no se importan desde ninguna pantalla del panel ni del cliente.
- ES: Cuando se conecte, antes de aceptar un pedido verás cuánto te toca del viaje y el cliente verá su cargo de delivery antes de pagar. Hoy todavía no sale.
- EN: Once it is connected, before accepting an order you will see how much of the trip is yours and the customer will see their delivery fee before paying. It does not show today.
**L14 (ES y EN) · FRENA ABRIR**
- Dice: Lo que cubres sale en **Cobros**, en la semana, como una línea propia («Viajes que cubres»), y se **resta de lo que te llega el martes**.
- Pasa: Cobros no tiene ninguna línea «Viajes que cubres» (apps/web/app/panel/Cobros.tsx:56-69 solo pinta las de DoorDash). La resta existe en el cálculo (apps/web/lib/cobros.ts:1497,1512), pero el libro queda vacío porque nada llama asentarViajeNegocio.
- ES: Hoy no se resta nada de lo que te llega el martes por viajes de repartidores independientes: todavía no hay pedidos que los usen. Cuando se conecte, lo que cubras saldrá en Cobros, en la semana, y se restará de tu pago.
- EN: Today nothing is taken off your Tuesday payout for independent-driver trips: no orders use them yet. Once it is connected, what you cover will show in Payments, in the week, and come off your payout.
**L27 (ES y EN) · FRENA ABRIR · ¿app?**
- Dice: Lo que te toca en cada pedido lo ves antes de aceptarlo.
- Pasa: Es el mismo hueco que el de la línea 10, pero en el FAQ (EN línea 61): ninguna pantalla del panel llama a viajeDelPedido ni a repartoDeCotizacion (lib/reparto-paga.ts:84,116), y ningún pedido de comida o del mercado lleva repartidor independiente.
- ES: Cuando se conecte, lo que te toque en cada pedido lo verás antes de aceptarlo; hoy todavía no hay pedidos con repartidor independiente.
- EN: Once it is connected, you will see your part of each order before accepting it; today there are no orders with an independent driver yet.
## docs/ayuda/repartidor-ganancias-y-pagos.md
**L13 (ES y EN) · FRENA ABRIR**
- Dice: **Si cancelan un Mandao con el repartidor ya en camino a recoger** (antes de «Recogí»; ya recogido no se puede cancelar), el cargo de cancelación de la tarifa va entero a ti y aparece en tu saldo. / **If a Mandao is canceled with the driver already on the way to pick it up** (...), the rate's cancellation fee goes to you in full and shows in your balance.
- Pasa: No siempre hay cargo. Cancelar es gratis durante los primeros minutos tras aceptar (mandao_cancelar_gratis_min, de fábrica 2). Después solo se cobra si el repartidor ya marcó que llegó a recoger, o si está al menos 150 m más cerca de la recogida que cuando aceptó, o ya a esa distancia (mandao_cancelar_acerco_m). Si no se movió o no hay ubicación, sigue gratis. Ver packages/db/migrations/0291_mandao_sin_repartidor_y_cancelar.sql:21-58 (mandao_cancel_cobra, mandao_repartidor_se_acerco) y apps/web/
- ES: **Si quien pidió un Mandao lo cancela contigo en camino a recoger** (antes de «Recogí»; ya recogido no se puede cancelar), puede haber un cargo de cancelación, que va entero a ti y aparece en tu saldo. Es gratis en los primeros minutos después de que aceptas (de fábrica, 2). Después se cobra si ya marcaste que llegaste a recoger o si ya te acercaste a la recogida (de fábrica, 150 metros); si no te has movido o no hay tu ubicación, sigue gratis.
- EN: **If whoever ordered a Mandao cancels it while you are on the way to pick it up** (before «Picked up»; once picked up it cannot be canceled), there may be a cancellation fee, which goes to you in full and shows in your balance. It is free in the first minutes after you accept (2 by default). After that it is charged if you already marked that you arrived at the pickup or you already got closer to it (150 meters by default); if you have not moved or there is no location for you, it stays free.
**L13 (ES y EN) · FRENA ABRIR**
- Dice: Si nadie recibe y lo regresas al lugar de recogida, esa **vuelta** se paga aparte: lo mismo que el viaje, entera para ti (la paga quien lo pidió, sin cargo de To'Latino), y sale en tu libro como «Vuelta de un envío».
- Pasa: La vuelta solo se paga sola si la tarjeta de quien pidió pasa. Si el banco la rechaza, pide verificar sin la persona en la app, o la cuenta se está borrando, no se cobra. Queda la alerta vuelta:<tramo> y una persona del equipo «decide si se le paga con un ajuste» (apps/web/lib/mandao-barrido.ts:63-75 y 84-87). Tampoco hay vuelta que cobrar si la ida no tiene su cobro (mandao-barrido.ts:82). Al repartidor no se le promete nada en esos casos.
- ES: Si nadie recibe y lo regresas al lugar de recogida, esa **vuelta** se cobra aparte a quien lo pidió: lo mismo que el viaje, entera para ti (sin cargo de To'Latino), y sale en tu libro como «Vuelta de un envío». Si su tarjeta no pasa, no se cobra sola: el equipo de To'Latino lo revisa y decide un ajuste a tu saldo.
- EN: If nobody receives it and you take it back to the pickup place, that **return trip** is charged separately to whoever ordered it: the same as the trip, all for you (no To'Latino fee), and it shows in your ledger as «Return of a delivery». If their card does not go through, it is not charged on its own: the To'Latino team reviews it and decides an adjustment to your balance.
**L16 (ES y EN)**
- Dice: **El pago del lunes.** Cada lunes To'Latino te manda todo lo disponible de la semana anterior a tu banco.
- Pasa: El monto del pago del lunes es todo lo disponible en el momento en que se crea, no lo de la semana anterior. La base pone amount_cents = least(driver_disponible(persona), 1000000) (packages/db/migrations/0278_dinero_repartidor_cierre.sql:122-127). Entra lo de semanas anteriores que no se cobró y lo ganado el mismo lunes antes del barrido. La semana ISO anterior solo sirve de llave: uno por persona y semana (apps/web/lib/repartidor-dinero.ts:914-938).
- ES: **El pago del lunes.** Cada lunes To'Latino te manda a tu banco todo lo que tienes disponible en ese momento (lo que no cobraste antes, de esa semana o de otras).
- EN: **The Monday payout.** Every Monday To'Latino sends to your bank everything you have available at that moment (whatever you did not cash out before, from that week or earlier).
**L64 (ES y EN) · FRENA ABRIR**
- Dice: **Cancelan un pedido que ya recogiste:** si es una cancelación con cargo, ese cargo es tuyo y entra a tu saldo. Si lo que se había cobrado era el viaje, el equipo de To'Latino lo revisa y decide; no desaparece. / **An order you already picked up is canceled:** if it is a cancellation with a fee, that fee is yours and goes into your balance. (...)
- Pasa: Un Envío o Mandao ya recogido no se puede cancelar: la base no permite pasar de picked_up a cancelled (packages/db/migrations/0270_envios_mandao_tramos.sql:298-302) y el cargo de cancelación solo existe con el tramo en accepted o at_pickup (0291_mandao_sin_repartidor_y_cancelar.sql:82). El equipo tampoco puede: «Ya se recogió: ya no se puede cancelar» (apps/web/lib/reparto-admin-vivo.ts:36). La misma línea 13 del artículo dice que ya recogido no se cancela.
- ES: **Ya recogiste un Envío o Mandao y quieren cancelarlo:** no se puede. Ni quien lo pidió ni el equipo de To'Latino cancelan un viaje ya recogido, y no hay cargo de cancelación. Si hay un problema, lo resuelve soporte.
- EN: **You already picked up a delivery or Mandao and they want to cancel it:** it cannot be done. Neither whoever ordered it nor the To'Latino team can cancel a trip that was already picked up, and there is no cancellation fee. If there is a problem, support handles it.
**L83 (ES)**
- Dice: **Envíos de negocios:** el cobro al negocio todavía no existe (9w-10): esos viajes del independiente, su vuelta incluida, quedan **Por confirmar** y no entran a su saldo, y su propina tampoco.
- Pasa: No hay viajes de un independiente en Envíos de negocios. despacho_indep_permitido (packages/db/migrations/0271_despacho_tramos.sql) exige un cobro 'leg' retenido para ofrecer el tramo a un independiente, y aceptar vuelve a mirarlo (0280:63, 0288:58). Solo retenerTramo crea esos cobros, y solo lo llama Mandao (apps/web/lib/repartidor-dinero.ts:120; mandao-cliente.ts, mandao-barrido.ts). Un Envío de negocio nunca llega a un independiente.
- ES: **Envíos de negocios:** el cobro al negocio todavía no existe (9w-10). Sin dinero retenido, el despacho no le ofrece esos viajes a ningún independiente (despacho_indep_permitido): hoy solo los llevan los repartidores fijos del negocio. Lo de arriba describe cómo funciona cuando eso quede conectado; no se le dice a nadie una fecha.
- EN: **Business deliveries:** charging the business does not exist yet (9w-10). With no money held, dispatch does not offer those trips to any independent driver (despacho_indep_permitido): today only the business's own drivers carry them. The above describes how it works once that is connected; no date is given to anyone.

# Cursos

## docs/ayuda/inscribirse.md
**L19 (ES y EN) · FRENA ABRIR**
- Dice: **Matrícula de un curso:** hoy se **retiene** en tu tarjeta; se **cobra cuando el lugar confirma** y se descuenta del total. / today it is **held** on your card
- Pasa: Solo si el lugar cobra la matrícula en la app (Pro con cuenta de cobro). Si no, no se retiene nada y la matrícula se paga en el lugar; las iglesias nunca cobran en la app (apps/web/lib/inscripciones.ts:154-155 y 260; matLocal en 162).
- ES: **Matrícula de un curso (en una liga, el depósito):** si el lugar la cobra en la app, hoy se **retiene** en tu tarjeta, se **cobra cuando el lugar confirma** y se descuenta del total. Si no la cobra en la app, se paga en el lugar y aquí no se retiene nada. La pantalla te lo dice antes de enviar.
- EN: **A course's enrollment fee (in a league, the deposit):** if the place charges it in the app, today it is **held** on your card, **charged when the place confirms** and deducted from the total. If it does not charge it in the app, you pay it at the place and nothing is held here. The screen tells you before you send.
**L28 (ES y EN)**
- Dice: **Lista de espera:** si se abre un cupo, te llega un aviso y te lo guardan **48 horas**. / if a spot opens, you get a notice and they hold it for you
- Pasa: Abrirse un cupo no avisa solo: el lugar ofrece el cupo desde su panel (apps/web/app/panel/acciones-insc.ts:53; lib/inscripciones.ts ofrecerCupo, 693-715). El barrido solo ofrece a la siguiente persona cuando una oferta vence (inscripciones.ts:777-785).
- ES: **Lista de espera:** si se abre un cupo, el lugar te lo puede ofrecer; te llega un aviso y te lo guardan **48 horas**. Si no lo tomas, se ofrece a la siguiente persona.
- EN: **Waitlist:** if a spot opens, the place can offer it to you; you get a notice and it is held for you for **48 hours**. If you don't take it, it is offered to the next person.
## docs/ayuda/membresias-y-liga.md
**L26 (ES y EN) · FRENA ABRIR**
- Dice: Si la liga no abre, se devuelve completo
  (llega con las inscripciones). / If the league does not open, it is refunded in full (handled with the signups).
- Pasa: Las inscripciones ya existen. Si la liga cobra en la app (Pro con cuenta de cobro), el depósito se retiene en la tarjeta al inscribirse, se cobra al confirmar y, si el lugar cancela la temporada, se pide la devolución completa o se suelta la retención (apps/web/lib/inscripciones.ts:260-267 y cancelarGrupo 589-625; la temporada es un curso con su matrícula: lib/deporte.ts:40-47). Si no cobra en la app, se paga y se devuelve en el lugar.
- ES: Si la liga no abre, se devuelve completo: si se cobró o retuvo en la app, To'Latino pide la devolución a tu tarjeta o que se suelte la retención; si lo pagaste en el lugar, te lo devuelve el lugar.
- EN: If the league does not open, it is refunded in full: if it was charged or held in the app, To'Latino requests the refund to your card or releases the hold; if you paid at the place, the place returns it.
**L58 (EN)**
- Dice: the card says «12-month contract · canceling early costs $50» (or «costs nothing»).
- Pasa: La tarjeta dice en inglés «12-month contract · early cancellation costs $50» o «early cancellation is free» (apps/web/lib/deporte.ts:123).
- ES: **Con contrato**: la tarjeta dice «Contrato de 12 meses · cancelar antes cuesta $50» (o «no cuesta»). Nunca se dice que no se puede cancelar.
- EN: **With a contract**: the card says «12-month contract · early cancellation costs $50» (or «is free»). It never says that you cannot cancel.
## docs/ayuda/resena-y-ayuda-de-inscripciones.md
**L12 (ES y EN) · FRENA ABRIR**
- Dice: Si algo salió mal mientras estás inscrito o hasta 7 días después de terminar, pides **Ayuda** / If something went wrong while you are enrolled or up to 7 days after it ends
- Pasa: Una inscripción confirmada que todavía no empieza no puede pedir Ayuda: hace falta que esté empezada o con la baja pedida (o terminada hace 7 días o menos; o cancelada con pago en la app). apps/web/lib/ayuda-cita.ts:162-164 y 185-194; app/(app)/insc/[num]/InscEstado.tsx:141.
- ES: Si algo salió mal, pides **Ayuda** desde que tu inscripción empieza (el día de inicio o cuando el lugar la marca como empezada; en una membresía, también si ya pediste la baja) y hasta 7 días después de terminar, o si se canceló y se había cobrado o retenido algo en la app. Antes de empezar, cancelar es gratis. El lugar responde en 24 horas y, si no responde o no estás de acuerdo, To'Latino lo revisa en 48 horas.
- EN: If something went wrong, you ask for **Help** from the time your enrollment starts (on its start date or when the place marks it as started; for a membership, also once you have asked to cancel) and up to 7 days after it ends, or if it was cancelled and something had been charged or held in the app. Before it starts, cancelling is free. The place replies within 24 hours and, if it does not reply or you do not agree, To'Latino reviews it within 48 hours.

# Coordinadora (sin dueño claro)

**Primero, donde lo que falla parece la app y no el artículo** (decide: arreglas la app y el artículo queda, o pegas el texto):
- ayuda-con-la-visita.md:36: Ese botón no existe. En Hogar dice «Que vuelva sin cargo» (Come back at no charge) y en Auto «Que lo revisen otra vez sin cargo» (Check it again at no charge) (apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:115).

## docs/ayuda/ayuda-con-la-cita.md
**L11 (ES y EN)**
- Dice: Elige el motivo: *Cobraron más del precio publicado*, *No me atendió quien reservé*, *No quedó como lo pedí*, *Esperé mucho a pesar de la cita*, *No me devolvieron el depósito* u *Otra cosa* / Pick the reason: *They charged more than the posted price*, (...)
- Pasa: Esos son los motivos de Belleza. Auto y Hogar tienen otros, y también cambian las fotos obligatorias (Auto: cobro o daño; Hogar: quedó mal o dañó algo). apps/web/lib/ayuda-cita.ts (MOTIVOS, CON_FOTO); apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:85-86.
- ES: Elige el motivo. En Belleza: *Cobraron más del precio publicado*, *No me atendió quien reservé*, *No quedó como lo pedí*, *Esperé mucho a pesar de la cita*, *No me devolvieron el depósito* u *Otra cosa*. En el taller: *Cobraron más del estimado sin mi OK*, *No estuvo listo cuando prometieron*, *Sigue el mismo problema*, *Dañaron algo del carro*, *No me dieron las piezas viejas*, el depósito u otra cosa. En Hogar: *No llegó en la franja*, *Cobró más de lo aprobado*, *Quedó mal o volvió a fallar*, *Dañó algo de la casa*, *Vino otra persona*, el depósito u otra cosa.
- EN: Pick the reason. In Beauty: *They charged more than the posted price*, *The person I booked did not see me*, *It did not turn out as I asked*, *I waited a long time despite the appointment*, *They did not refund my deposit* or *Something else*. At the auto shop: *Charged more than the estimate without my OK*, *Not ready when promised*, *Same problem is back*, *They damaged something on the car*, *They did not give me the old parts*, the deposit or something else. In Home: *Did not arrive in the window*, *Charged more than approved*, *Not fixed or failed again*, *Damaged something in the home*, *Someone else came*, the deposit or something else.
**L17 (ES y EN) · FRENA ABRIR**
- Dice: **El dinero:** lo único que se pagó en la app es el **depósito**. Lo que vuelve a la tarjeta sale de ahí (hasta lo que queda del depósito) / **The money:** the only thing paid in the app is the **deposit**.
- Pasa: En Auto y Hogar también se cobra en la app el estimado aprobado y «algo más». Lo que se puede devolver a la tarjeta es todo lo cobrado en la app menos lo ya devuelto. apps/web/lib/ayuda-cita.ts, KINDS_AYUDA y depositoDe/devolvible (cobros deposit, estimate, extra); apps/web/lib/estimados.ts:430-476.
- ES: **El dinero:** en la app se paga el **depósito** y, en Auto y Hogar, también lo que aprobaste del estimado y lo extra. Lo que vuelve a la tarjeta sale de eso (hasta lo cobrado en la app menos lo ya devuelto)
- EN: **The money:** what is paid in the app is the **deposit** and, in Auto and Home, also what you approved from the estimate and the extras. What goes back to the card comes from that (up to what was charged in the app minus what was already refunded)
**L23 (ES y EN) · FRENA ABRIR**
- Dice: Resuelve con un mensaje y, si hace falta, devuelve el depósito a la tarjeta / It resolves with a message and, if needed, refunds the deposit to the card
- Pasa: El equipo devuelve el monto que decide de lo cobrado en la app (no solo el depósito; puede ser del cobro del estimado). apps/web/app/admin/acciones-colas.ts:690-760 (último cobro capturado, cualquiera que sea su tipo).
- ES: Resuelve con un mensaje y, si hace falta, devuelve a la tarjeta dinero cobrado en la app
- EN: It resolves with a message and, if needed, refunds money charged in the app to the card
**L39 (ES y EN) · FRENA ABRIR**
- Dice: | El negocio acepta una devolución sin depósito pagado | Se arregla en el local; la persona lo ve así. | / | The business accepts a refund with no deposit paid | It is settled at the business; the client sees it that way. |
- Pasa: Lo que decide si vuelve a la tarjeta no es el depósito: es todo lo cobrado en la app (KINDS_AYUDA, apps/web/lib/ayuda-cita.ts:131). En Auto y Hogar, sin depósito pero con el estimado o «algo más» cobrado en la app, maxi > 0 y la devolución sale a la tarjeta (ayuda-cita.ts:461-463 y :490). Solo se arregla en el local cuando no queda nada cobrado en la app.
- ES: | El negocio acepta una devolución y no queda nada cobrado en la app | Se arregla en el local; la persona lo ve así. |
- EN: | The business accepts a refund and nothing is left charged in the app | It is settled at the business; the client sees it that way. |
**L40 (ES y EN)**
- Dice: | El negocio propone más que el depósito | No deja: «A su tarjeta puedes devolver hasta $X (el depósito)». | / The business proposes more than the deposit
- Pasa: El tope es todo lo cobrado en la app que queda (en Auto y Hogar, más que el depósito). El mensaje de la app añade «(el depósito)», pero $X es esa suma. apps/web/lib/ayuda-cita.ts (maxi = devolvible; responderAyudaCita).
- ES: | El negocio propone más de lo que queda cobrado en la app | No deja: «A su tarjeta puedes devolver hasta $X…», donde $X es lo cobrado en la app (en Auto y Hogar, también el estimado y lo extra) menos lo ya devuelto. Lo demás, en el local. |
- EN: | The business proposes more than what is left charged in the app | It will not let it: «You can refund up to $X to their card…», where $X is what was charged in the app (in Auto and Home, also the estimate and extras) minus what was already refunded. The rest, at the shop. |
**L48 (ES y EN) · FRENA ABRIR**
- Dice: A la tarjeta vuelve, como mucho, el depósito que pagaste en la app. / At most, the deposit you paid in the app goes back to the card.
- Pasa: Puede volver todo lo cobrado en la app: depósito, estimado y «algo más». apps/web/lib/ayuda-cita.ts (KINDS_AYUDA, devolvible).
- ES: A la tarjeta vuelve, como mucho, lo que se cobró en la app (el depósito y, en Auto y Hogar, lo del estimado y lo extra).
- EN: At most, what was charged in the app goes back to the card (the deposit and, in Auto and Home, the estimate and extras).
**L66 (EN)**
- Dice: **You are right** (accepts)
- Pasa: El botón del panel en inglés dice «They are right». apps/web/app/panel/Citas.tsx (bloque de la ayuda, E2("Tiene razón", "They are right")).
- ES: **Tiene razón** (acepta)
- EN: **They are right** (accepts)
## docs/ayuda/ayuda-con-la-fiesta-y-el-viaje.md
**L17 (ES y EN)**
- Dice: El restaurante responde en 24 h; si no, To'Latino lo revisa (Colas › Soporte).
- Pasa: La ayuda de un evento privado entra en la cola «Ayuda con pedidos y citas» (sop), no en «Soporte · casos», que es otra cola (apps/web/lib/colas.ts:19,45,63-64).
- ES: El restaurante responde en 24 h; si no, To'Latino lo revisa (Colas › Ayuda con pedidos y citas).
- EN: The restaurant replies within 24 hours; if not, To'Latino reviews it (Queues › Order and booking help).
**L29 (ES y EN)**
- Dice: no cuenta en el límite de solicitudes del día
- Pasa: El límite del día nunca frena un reporte de manejo inseguro, pero ese reporte sí se cuenta para las solicitudes siguientes: la cuenta incluye todas las de las últimas 24 h (apps/web/lib/ayuda-cita.ts:250-252).
- ES: y el límite de solicitudes del día nunca lo frena
- EN: and the daily limit of requests never blocks it
**L33 (ES y EN) · FRENA ABRIR**
- Dice: **Proponer otra cosa** (con el monto a devolver, hasta lo cobrado en la app) · **No puedo**. Si propones un monto y el cliente lo acepta, se devuelve solo a su tarjeta.
- Pasa: Cuando no se cobró nada en la app, no vuelve nada a la tarjeta. Pasa en una fiesta sin depósito: el depósito es 0 si el negocio no puso depósito, si no tiene cuenta de cobro o si es una visita (lib/fiestas-reservas.ts:177). responderAyudaCita solo topa la propuesta si maxi > 0 (lib/ayuda-cita.ts:457), así que acepta cualquier monto. Cuando el cliente la acepta, citaAyudaCliente solo devuelve si p && maxi > 0 (lib/ayuda-cita.ts:373-378). Si no, cierra la ayuda como resuelta sin devolver nada y si
- ES: **Proponer otra cosa** (con el monto a devolver; a su tarjeta, hasta lo cobrado en la app) · **No puedo**. Si propones un monto y el cliente lo acepta, se devuelve solo a su tarjeta, hasta lo que se cobró en la app. Si no se cobró nada en la app (por ejemplo, una fiesta sin depósito), no vuelve nada a su tarjeta: lo que acuerden lo arreglan ustedes directamente.
- EN: **Propose something else** (with the amount to refund; to their card, up to what was charged in the app) · **I can't**. If you propose an amount and the customer accepts it, it is refunded to their card automatically, up to what was charged in the app. If nothing was charged in the app (for example, a party with no deposit), nothing goes back to their card: you settle what you agree directly.
## docs/ayuda/ayuda-con-la-visita.md
**L11 (ES y EN) · FRENA ABRIR**
- Dice: Hasta 7 días después de la visita o la cita terminada (o si no se dio y pagaste algo): (EN, línea 55: Up to 7 days after the visit or appointment ended...)
- Pasa: También se pide con la cita abierta. En Auto y Hogar, en camino, en la casa o el taller, con el estimado o trabajando, con motivos propios; ahí no vuelve dinero, se acuerda una rebaja que se aplica al cerrar (apps/web/lib/ayuda-etapa.ts:9-18; lib/ayuda-cita.ts A_MEDIAS; app/(app)/cita/[num]/ayuda/AyudaCita.tsx:120). En el local (no a domicilio), pasados los minutos de Configuración (30) y si no han empezado, sale «No me atendieron» (ayuda-etapa.ts:20-21; lib/citas-no-atendida.ts). Lo pedido ante
- ES: Hasta 7 días después de la visita o la cita terminada (o si no se dio y pagaste algo). También con la cita abierta: con el técnico en camino, en tu casa o con el carro en el taller, puedes avisar de un problema. En ese momento no vuelve dinero: la rebaja que acuerden (hasta el total de la cita) se descuenta al cerrar la cita, y si la cita se cancela, la rebaja se cae. Si llevaste el carro al taller y 30 minutos después de tu hora no han empezado, puedes decir **No me atendieron**: si el negocio acepta, si To'Latino te da la razón o si el negocio no contesta en 24 horas, la cita se cancela y se devuelve lo pagado. Lo que pidas antes de terminar se puede ampliar una vez después:
- EN: Up to 7 days after the visit or appointment ended (or if it did not happen and you paid something). Also while the appointment is open: with the technician on the way, at your home or with the car at the shop, you can report a problem. No money comes back at that moment: the reduction you agree on (up to the booking total) is taken off when the booking closes, and if the booking is cancelled, the reduction is dropped. If you took the car to the shop and they have not started 30 minutes after your time, you can say **They did not see me**: if the business accepts, if To'Latino agrees with you or if the business does not reply within 24 hours, the booking is cancelled and what you paid is refunded. What you ask before it ends can be added to once afterwards:
**L19 (ES y EN) · FRENA ABRIR**
- Dice: El negocio responde en 24 h: **tiene razón**, **propone otra cosa** (por ejemplo, devolver una parte) o **no puede**. Si no responde, o no estás de acuerdo, To'Latino lo revisa en 48 h.
- Pasa: Con «No me atendieron» (Auto en el taller, cita sin empezar) el negocio no puede proponer otra cosa (lib/ayuda-cita.ts:444-446). Si no contesta en ayuda_negocio_h (24 h), la solicitud no pasa a To'Latino: la cita se cancela y se devuelve lo pagado (lib/ayuda.ts:47-48 excluye 'noatendio' de escalar; lib/citas-no-atendida.ts:10-13). Con la cita en marcha, «propone otra cosa» es una rebaja que se aplica al cerrar y no una devolución (ayuda-cita.ts:448-453).
- ES: 4. El negocio responde en 24 h: **tiene razón**, **propone otra cosa** (por ejemplo, devolver una parte, o con la cita en marcha una rebaja que se aplica al cerrar) o **no puede**. Si no responde, o no estás de acuerdo, To'Latino lo revisa en 48 h. En «No me atendieron» el negocio solo acepta o dice qué pasó, y si no responde en 24 h la cita se cancela y se devuelve lo pagado.
- EN: 4. The business replies within 24 h: **you're right**, **offers something else** (for example, refunding part of it, or while the booking is under way a reduction applied when it closes) or **can't**. If it does not reply, or you disagree, To'Latino reviews it within 48 h. With "They did not see me" the business can only accept or say what happened, and if it does not reply within 24 h the booking is cancelled and what you paid is refunded.
**L27 (ES y EN)**
- Dice: En Hoy › «Ayuda con citas» ves el motivo, la nota y las fotos. (EN, línea 69: In Today › «Appointment help»)
- Pasa: El bloque de Hoy se llama «Ayuda que espera tu respuesta · 24 h» / «Help awaiting your reply» (apps/web/app/panel/Citas.tsx:448).
- ES: En Hoy › «Ayuda que espera tu respuesta» abres la solicitud y ves el motivo, la nota y las fotos.
- EN: In Today › «Help awaiting your reply» you open the request and see the reason, the note and the photos.
**L31 (ES y EN)**
- Dice: **¿Puedo pedir que vuelvan sin cargo?** Sí. Si el negocio acepta, coordinan la nueva visita (por Mensajes o por teléfono). (EN, línea 73)
- Pasa: Si el negocio acepta, en la solicitud sale «Reservar la visita sin cargo», que abre el Booking en $0 (apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:236-238; lib/ayuda-cita.ts:189). Contradice la sección de garantía del mismo artículo.
- ES: **¿Puedo pedir que vuelvan sin cargo?** Sí. Si el negocio acepta, en tu solicitud sale **Reservar la visita sin cargo**: eliges el día y la hora, en $0 y sin tarjeta, y el negocio la confirma.
- EN: **Can I ask them to come back at no charge?** Yes. If the business accepts, your request shows **Book the free visit**: you pick the day and time, at $0 and with no card, and the business confirms it.
**L36 (ES y EN) · ¿app?**
- Dice: Si pediste **«Que lo corrijan»** (que vuelva sin cargo) en la ayuda de una visita (EN, línea 77: «Fix it»)
- Pasa: Ese botón no existe. En Hogar dice «Que vuelva sin cargo» (Come back at no charge) y en Auto «Que lo revisen otra vez sin cargo» (Check it again at no charge) (apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:115).
- ES: Si pediste **«Que vuelva sin cargo»** (hogar) o **«Que lo revisen otra vez sin cargo»** (taller) en la ayuda y el negocio lo
- EN: If you asked for **"Come back at no charge"** (home) or **"Check it again at no charge"** (shop) in the help and the business
## docs/ayuda/ayuda-salud.md
**L12 (ES y EN)**
- Dice: Si la cita no se dio, no hay nada que reclamar aquí: en Doctores nada se cobra en la app (no hay depósito). (EN, línea 50)
- Pasa: En el consultorio también sale la ayuda con la cita abierta: si pasó tu hora más 30 minutos (Configuración) y no han empezado la cita, puedes decir «No me atendieron»; si el consultorio acepta o no responde en 24 h, la cita se cancela (apps/web/lib/ayuda-etapa.ts:19-21; lib/ayuda-cita.ts motivosDe 'noatendio'; lib/citas-no-atendida.ts, con avisos sal_cita_noatendio; app/(app)/cita/[num]/Estado.tsx:398). La línea 11 («ya pasó, terminada») queda igual de incompleta.
- ES: - Si pasaron 30 minutos de tu hora y el consultorio no ha empezado tu cita, puedes decir **No me atendieron**: si el consultorio acepta o no responde en 24 horas, la cita se cancela. En otros casos en que la cita no se dio no hay nada que reclamar aquí: en Doctores nada se cobra en la app (no hay depósito).
- EN: - If 30 minutes have passed since your time and the office has not started your appointment, you can say **They did not see me**: if the office accepts or does not reply within 24 hours, the booking is cancelled. In other cases where the appointment did not happen there is nothing to claim here: in Doctors nothing is charged in the app (there is no deposit).
**L29 (ES y EN)**
- Dice: Puedes poner cuánto te cobraron de más (opcional). (EN, línea 67: You can enter how much you were overcharged (optional).)
- Pasa: El campo de monto solo sale con el motivo «Me cobraron algo que no dijeron» (apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:307); no con los de seguro ni los demás.
- ES: Si eliges «Me cobraron algo que no dijeron», puedes poner cuánto te cobraron de más (opcional).
- EN: If you choose "I was charged something they didn't mention", you can enter how much you were overcharged (optional).
## docs/ayuda/calendario-y-deposito-fiestas.md
**L13 (ES y EN) · FRENA ABRIR**
- Dice: **Depósito para apartar la fecha** (en pasos de $50): se retiene cuando te piden la fecha y se cobra cuando confirmas; si no confirmas, se libera completo.
- Pasa: El depósito solo se retiene si el negocio tiene su cuenta de cobro, y nunca pasa del total de la fiesta: const dep = vis || !x.cuenta ? 0 : Math.min(aj.dep, calc.tot) (lib/fiestas-reservas.ts:177). Sin cuenta de cobro, o en una visita, no se retiene nada aunque el negocio haya puesto un depósito. La pantalla del panel (app/panel/Fiestas.tsx:39) no avisa de esto.
- ES: **Depósito para apartar la fecha** (en pasos de $50): si tienes tu cuenta de cobro lista, se retiene cuando te piden la fecha (nunca más que el total de la fiesta) y se cobra cuando confirmas; si no confirmas, se libera completo. Sin cuenta de cobro no se retiene ningún depósito. La visita al salón nunca lleva depósito.
- EN: **Deposit to hold the date** (in steps of $50): if your payout account is set up, it is held when they ask for the date (never more than the party total) and charged when you confirm; if you do not confirm, it is fully released. Without a payout account no deposit is held. A venue visit never has a deposit.
## docs/ayuda/estimado-linea-por-linea.md
**L10 (ES y EN)**
- Dice: **Cada línea** dice qué es, **por qué** hace falta (...), la pieza o el material con su precio, la mano de obra (...), el impuesto y una foto. / **Each line** says (...) the tax and a photo.
- Pasa: La foto es obligatoria solo en lo necesario ahora y en «algo más»; lo recomendado y lo que puede esperar pueden ir sin foto. apps/web/lib/estimados.ts:208-209.
- ES: **Cada línea** dice qué es, **por qué** hace falta (lo que se midió o se vio), la pieza o el material con su precio, la mano de obra (horas × la tarifa del negocio) y el impuesto. Lo necesario ahora y lo que se encuentre de más van con foto.
- EN: **Each line** says what it is, **why** it is needed (what was measured or seen), the part or material with its price, the labor (hours × the business's rate) and the tax. What is needed now and anything found later come with a photo.
**L13 (ES y EN) · FRENA ABRIR**
- Dice: Si el negocio cobra con tarjeta en la app, se **retiene** en tu tarjeta solo lo que apruebas / only what you approve is **held** on your card
- Pasa: Se retiene lo que falta por pagar: lo reservado que cuenta, menos el descuento, más lo aprobado, menos el depósito ya pagado. Si no apruebas nada y el diagnóstico o la visita no está cubierto por el depósito, esa parte también se retiene. apps/web/lib/estimados.ts:146 (objetivo), :309-311 (retenerFalta); la vista del cliente lo muestra como «Se retiene al aprobar», EstimadoCliente.tsx (selHold).
- ES: Si el negocio cobra con tarjeta en la app, al responder se **retiene** en tu tarjeta lo que falta por pagar: lo que apruebas y lo reservado que cuenta (por ejemplo, el diagnóstico si no apruebas nada), menos el depósito que ya pagaste. La pantalla dice el monto antes de que confirmes.
- EN: If the business charges by card in the app, when you answer, what is left to pay is **held** on your card: what you approve plus what counts from the booking (for example, the diagnosis if you approve nothing), minus the deposit you already paid. The screen shows the amount before you confirm.
**L16 (ES y EN) · FRENA ABRIR**
- Dice: Si no apruebas nada, pagas lo que reservaste. / If you approve nothing, you pay what you booked.
- Pasa: Solo es así en diagnóstico, visita, presupuesto y precio cerrado. En taller «desde» y «se cotiza» y en hogar por hora y por medida, lo reservado lo reemplaza el estimado: la base queda en 0, incluidos los extras sumados al reservar. Si no apruebas nada, el total es $0, y en Auto y Hogar el depósito cobrado vuelve a la tarjeta al cerrar. apps/web/lib/estimados.ts:66-72 (regla), :279-316 (decidirEstimado); packages/db/migrations/0587_*.sql (cita_total_final y sobra); apps/web/lib/deposito-sobra.ts
- ES: Si no apruebas nada: en diagnóstico, visita o presupuesto pagas lo que reservaste (con los extras que sumaste al reservar); en «desde», «se cotiza», por hora y por medida el estimado reemplaza lo reservado y no pagas nada. Lo que sobre del depósito vuelve a tu tarjeta.
- EN: If you approve nothing: for a diagnosis, visit or estimate visit you pay what you booked (with the extras you added when booking); for «from», «quoted», by the hour and by measure the estimate replaces what you booked and you pay nothing. Anything left over from the deposit goes back to your card.
**L22 (ES y EN)**
- Dice: Te llega el aviso «Pagado». / You get the «Paid» notice.
- Pasa: En Auto no llega «Pagado»: llega «Tu carro está entregado», con lo cobrado y lo liberado. «Pagado» es para los demás (hogar). apps/web/lib/estimados.ts:470-473; plantillas cita_entregada y cita_pagada.
- ES: Te llega el aviso con lo cobrado («Pagado»; en Auto, «Tu carro está entregado»).
- EN: You get a notice with what was charged («Paid»; in Auto, «Your car was handed over»).
**L22 (ES y EN) · FRENA ABRIR**
- Dice: Si no hay nada retenido, tocas «Ya lo recogí» o «Todo bien» y le pagas al negocio. / If nothing is held, you tap «I picked it up» or «All good» and pay the business.
- Pasa: Solo le pagas al negocio lo que falte. Si el depósito ya lo cubre, no pagas nada más, y en Auto y Hogar lo que sobra del depósito vuelve a la tarjeta. Pasa, por ejemplo, con «desde» o «se cotiza» sin nada aprobado, o con un diagnóstico igual al depósito. Ver dineroDe (apps/web/lib/estimados.ts:124-149: vuelve = dep + cobrado − neto), Estado.tsx:115 («Le pagas $X» solo si alCerrar.local > 0; si no, «Vuelven $X a tu tarjeta») y operations_sobra (0587:31-41).
- ES: Si no hay nada retenido, tocas «Ya lo recogí» o «Todo bien» y le pagas al negocio lo que falte; si el depósito ya lo cubre, no pagas nada más y lo que sobre vuelve a tu tarjeta.
- EN: If nothing is held, you tap «I picked it up» or «All good» and pay the business what is left; if the deposit already covers it, you pay nothing more and anything left over goes back to your card.
**L46 (ES y EN) · FRENA ABRIR**
- Dice: La cita pasa a «Listo para recoger»; paga solo el diagnóstico o la visita. / The booking goes to «Ready for pickup»; they pay only the diagnosis or the visit.
- Pasa: En «desde», «se cotiza», por hora y por medida no se paga nada (base 0, apps/web/lib/estimados.ts:66-72). «Listo para recoger» es del taller; en hogar la pantalla dice «Revisa el trabajo antes de pagar» (apps/web/app/(app)/cita/[num]/Estado.tsx:114).
- ES: La cita queda lista para cerrar (en el taller, «Listo para recoger»); paga lo que reservó: el diagnóstico, la visita o el presupuesto, con los extras que sumó al reservar. En «desde», «se cotiza», por hora y por medida no paga nada, y lo que sobre del depósito vuelve a su tarjeta.
- EN: The booking is ready to close (at the shop, «Ready for pickup»); they pay what they booked: the diagnosis, the visit or the estimate visit, with the extras added when booking. For «from», «quoted», by the hour and by measure they pay nothing, and anything left over from the deposit goes back to their card.
**L57 (ES y EN)**
- Dice: **Ayuda con la cita** desde Tu cita. / **Appointment help** from Your appointment.
- Pasa: En Hogar el botón se llama «Ayuda con la visita» / «Visit help»; «Ayuda con la cita» es el del taller. apps/web/app/(app)/cita/[num]/Estado.tsx:245 y :302.
- ES: **Ayuda con la cita** (en Hogar, **Ayuda con la visita**) desde Tu cita.
- EN: **Appointment help** (in Home, **Visit help**) from Your appointment.
**L65 (ES y EN)**
- Dice: **¿Qué es «retenido»?** El banco aparta ese dinero en tu tarjeta sin cobrarlo. Al final se cobra solo lo aprobado y el resto se libera / At the end only what was approved is charged and the rest is released
- Pasa: Al final se cobra lo final menos el depósito (planLiquidar, apps/web/lib/estimados.ts:412-418: resto = final − dep). Lo final incluye lo reservado que cuenta, no solo lo aprobado: el diagnóstico o la visita si no aprobaste nada, el presupuesto, y los extras que sumaste al reservar (regla() :56-62; dineroDe :125). Si no aprobaste nada, igual se retiene y se cobra el diagnóstico (decidirEstimado :303-306).
- ES: **¿Qué es «retenido»?** El banco aparta ese dinero en tu tarjeta sin cobrarlo. Al final se cobra lo final (lo aprobado más lo reservado que cuenta) menos el depósito, y el resto se libera (puede tardar unos días en verse según tu banco).
- EN: **What is «held»?** The bank sets that money aside on your card without charging it. At the end the final amount (what you approved plus what counts from the booking) minus the deposit is charged and the rest is released (it may take a few days to show depending on your bank).
## docs/ayuda/pre-estimado.md
**L10 (ES y EN)**
- Dice: qué pasa (al menos 10 letras; (...)), de 1 a 6 fotos y para cuándo lo necesitas. / what is going on (at least 10 characters; (...)), 1 to 6 photos and when you need it.
- Pasa: En Auto, con el catálogo encendido, lo que se pide depende de la subcategoría del servicio: en muchas las fotos son opcionales o no se piden; y si marcas una luz del tablero no hacen falta las 10 letras. apps/web/lib/solicitudes.ts (pedirPre: A.ask.fotos === 'req'; regla de luces o nota); apps/web/app/(app)/n/[id]/preestimado/PreEstimado.tsx:52-55.
- ES: qué pasa (al menos 10 letras; en el taller basta con marcar una luz del tablero cuando la pantalla las ofrece), hasta 6 fotos (obligatorias en muchos servicios; la pantalla dice si son opcionales) y para cuándo lo necesitas.
- EN: what is going on (at least 10 characters; at the auto shop, checking a dashboard light is enough when the screen offers them), up to 6 photos (required for many services; the screen says if they are optional) and when you need it.
## docs/ayuda/presupuesto-a-hasta-3.md
**L11 (ES y EN)**
- Dice: **A quién:** negocios Pro que hacen ese tipo de trabajo; el de la página donde estabas va primero. / **To whom:** Pro businesses that do that kind of job
- Pasa: El negocio de la página entra aunque no sea Pro; los demás tienen que ser Pro. apps/web/lib/solicitudes.ts, candHogar: (b.id = $1 or (plan = 'pro' and ...)).
- ES: **A quién:** el negocio de la página donde estabas (va primero) y negocios Pro que hacen ese tipo de trabajo.
- EN: **To whom:** the business on the page you were on (it goes first) and Pro businesses that do that kind of job.
**L15 (ES y EN) · FRENA ABRIR**
- Dice: No se cobra nada hasta la visita. / Nothing is charged until the visit.
- Pasa: Reservar la visita es una cita normal: si el negocio pide depósito (y la visita tiene precio), se retiene al enviar la cita y se cobra cuando el negocio la confirma, antes de la visita. apps/web/lib/citas.ts:399-441 (dep = min(depósito, precio); retener; cobrarOperacion al confirmar). En la base local hay negocios de Hogar con depósito.
- ES: Pedir y comparar es gratis. Al reservar la visita, si ese negocio pide depósito, se retiene en tu tarjeta al enviar la cita y se cobra cuando el negocio la confirma (antes de la visita); se descuenta del total.
- EN: Asking and comparing is free. When you book the visit, if that business asks for a deposit, it is held on your card when you send the booking and charged when the business confirms it (before the visit); it is taken off the total.
## docs/ayuda/total-por-escrito.md
**L29 (ES y EN)**
- Dice: Si algo cambia, le pides su OK y mandas una versión nueva antes.
- Pasa: Después de aceptado (status_detail 'hired') la app no deja mandar otra versión: mandarTotal solo acepta 'consulted' o 'quote' (apps/web/lib/total-escrito.ts:97).
- ES: **¿Puedo cambiar el total después de que lo aceptó?** No: una vez aceptado, la app ya no deja mandar otra versión. Las versiones nuevas solo se mandan mientras no lo ha aceptado.
- EN: **Can I change the total after they accepted it?** No: once it is accepted, the app no longer lets you send another version. New versions can only be sent while they haven't accepted it.
