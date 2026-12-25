# Comida · Cierre

_Carril de revisión, 25 dic 2026. Recorrido hecho a mano, como una persona, en una copia local limpia de `claude/integracion` 0c3b54ade (A3), con la base recién sembrada y cobros simulados. **No es lo servido:** cuando A3 se sirva hay que decir «mismo commit, en copia» y falta el vistazo del fundador._

**Resultado: nada de lo recorrido FRENA. Hay siete cosas que solo se notan (COM-27 a COM-33), y esa es la lista cerrada.**
**Una parte del recorrido pedido no se pudo hacer:** pedir desde la mesa con un QR no existe en A3. Es la pieza C-11b del plan, sin construir. Lo que sí existe, y se recorrió, es reservar mesa. Si C-11b entra o no en este cierre es decisión del coordinador y del fundador.

«Frena» = cobra mal, es seguridad o impide terminar un pedido. Las capturas están en `revision-capturas/`.

## 1. Lo recorrido

Cliente y dueño, cada uno en teléfono y en computadora, en español y en inglés. El recorrido completo se hizo en teléfono y español, y el pedido a domicilio en computadora e inglés; en los cruces contrarios se abrieron las pantallas principales (sin desbordes ni textos en el otro idioma). El Super Admin se vio solo en computadora y en español.

| Punto | Qué se vio | ¿Bien? | Captura |
|---|---|---|---|
| Alta de un restaurante | Cinco pasos y publicado, en teléfono (ES) y en computadora (EN). «12,50» se lee y se guarda $12.50 | Sí, con COM-29 | `comida-01-alta-telefono`, `comida-02-alta-computadora-en` |
| Opciones del plato | Grupo obligatorio y extra de $3.50: no deja agregar sin elegir y lo suma bien | Sí | `comida-03-opciones` |
| Alergias | El plato las enseña y dice lo que el negocio no ha declarado; la nota «alérgica al maní» llega al detalle del pedido | Sí, con COM-31 | |
| Pedido para recoger | Pagado en el local, $33.92 cuadra; el cliente recibe aviso al aceptar, al sumar minutos y al estar listo | Sí, con COM-28 | `comida-06-recoger` |
| Pedido a domicilio con tarjeta | $12.50 + $3 envío + $0.75 impuesto + $2.25 propina + $1 servicio = $19.50. Se retiene al enviar y se cobra al aceptar | Sí | `comida-04-pagar-domicilio-en`, `comida-05-panel-pedido-en` |
| Pedido a domicilio en efectivo | $9.20, sin cargo de servicio; el panel dice «cobrado en efectivo» al entregar | Sí | `comida-22-efectivo` |
| Propina | 15, 18 y 20 % sobre los platos, solo a domicilio; dice quién la recibe. Para recoger no se ofrece | Sí | `comida-04-pagar-domicilio-en` |
| Tarjeta declinada y confirmación del banco | Declinada: no nace ningún pedido y pide otra tarjeta. 3-D Secure: confirma y sigue | Sí | `comida-13-tarjeta-declinada` |
| Reservar mesa | Pedir, confirmar, llegar y terminar; el cliente ve cada paso | Sí | `comida-07-mesa-panel` |
| Cancelar una mesa (cliente) | Se cancela sin cargo | Sí, con COM-30 | `comida-19-mesa-cancelada` |
| **Pedir desde la mesa (QR)** | **No existe todavía (C-11b)** | **No se pudo hacer** | |
| Cancela el cliente antes de que acepten | Gratis; se sueltan los $21.48 | Sí | `comida-08-cancela-cliente` |
| El negocio rechaza | Con motivo; el cliente lo lee y se suelta lo retenido | Sí | |
| El negocio cancela ya aceptado | Con motivo; vuelve todo ($15.96) y llega el aviso | Sí | `comida-09-cancela-negocio` |
| Nadie contesta | Al vencer se suelta todo y el cliente recibe aviso | Sí | |
| Pedido que va tarde | Avisa a los dos; a los 30 minutos el cliente puede cancelar y recibe todo | Sí | `comida-12-pedido-tarde` |
| Listo y sin recoger | Recordatorio al cliente con la hora límite. No se esperó al cierre final | Sí | |
| Pedir ayuda y devolver | «Falta algo» → el negocio devuelve $5.30 y contesta → el cliente pide que lo revise To'Latino | Sí | `comida-10-devolucion` |
| Panel: Hoy | Pedidos por estado, plazo para contestar y «Vendido hoy», que cuadra con lo devuelto | Sí | `comida-05-panel-pedido-en` |
| Panel: cocina | Pasos y más minutos funcionan | Sí, con COM-31 | `comida-18-en-cocina-sin-platos` |
| Panel: agotado | Se apaga hasta mañana; quien ya lo tenía en su pedido no puede enviarlo y se le dice | Sí | `comida-14-agotado` |
| Panel: cerrar por hoy | Deja de recibir pedidos y enseña los que siguen vivos | Sí | `comida-15-cerrar-por-hoy` |
| Panel: Cobros | El total de la semana cuadra; el detalle de una línea, no | Sí, con COM-27 | `comida-17-cobros-comision` |
| Super Admin: Transacciones | Cobrado, liberado y devuelto correctos; devolver $2 desde ahí funciona y avisa al cliente | Sí, con COM-32 | `comida-16-transacciones` |
| Super Admin: cola de ayuda | El caso llega con la respuesta del negocio; se resuelve y lo leen los dos | Sí | `comida-11-cola-equipo` |

## 2. FRENA

Nada de lo recorrido.

## 3. Solo se nota (lista cerrada)

Cada una se vio dos veces, o una vez y además en el código.

| Nº | Qué pasa | Qué debería pasar | Dónde |
|---|---|---|---|
| COM-27 | En Cobros, la línea de un pedido devuelto en parte enseña una comisión y un cargo de servicio más bajos que los reales: #1108 dice $0.13 y son $0.26; #1099 dijo $0.08 y eran $0.21. El total de la semana y lo que llega al banco están bien | La misma cifra que el total | `apps/web/lib/cobros.ts` ya descuenta lo devuelto y `apps/web/app/panel/Cobros.tsx:142` lo descuenta otra vez. La lista es la misma para todas las categorías |
| COM-28 | Con el pedido ya listo, el cliente sigue leyendo «El negocio pidió 10 minutos más. Esta es la hora nueva.» | Quitarlo al estar listo | `/pedido/{n}` · `comida-20-minutos-ya-listo` |
| COM-29 | Al publicar un restaurante, la lista final dice «Pon el precio a tus servicios… ni se reservan» | Hablar de platos y de pedir | `apps/web/lib/onb/alta-auto-comun.ts:68` · `comida-02-alta-computadora-en` |
| COM-30 | Si el cliente cancela una mesa confirmada, lee «el restaurante ya lo sabe», pero al restaurante no le llega ningún aviso: solo lo ve si abre la reservación | Avisar al restaurante | `apps/web/lib/reservas.ts:662` · `comida-19-mesa-cancelada` |
| COM-31 | En «En cocina», la tarjeta del pedido no dice qué platos son ni si hay nota de alergia: hay que abrirla | Platos y nota a la vista | Panel, Hoy · `comida-18-en-cocina-sin-platos` |
| COM-32 | En Transacciones, un pedido liberado (no se cobró nada) dice «comisión $0.50». El total de comisiones no lo cuenta | $0.00 o nada | `apps/web/lib/admin-tx.ts:151` · `comida-16-transacciones` |
| COM-33 | La página dice «Delivery o recoger» aunque el negocio no tenga cómo cobrar un domicilio; el menú solo ofrece recoger | Decir solo lo que se puede pedir | `apps/web/lib/ficha.ts`, tarjeta de HOY · `comida-21-pagina-dice-delivery` |

## 4. Antes de abrir (no es un fallo)

El interruptor `panel.en_vivo` nace apagado en producción. Apagado, un pedido nuevo no aparece ni suena hasta recargar el panel. Hay que encenderlo al abrir Comida.

## 5. Comparado con DoorDash y Toast

| Punto | Ellos | To'Latino hoy |
|---|---|---|
| Más tiempo | [Tableta de DoorDash](https://help.doordash.com/en-us/merchants/article/tablet-order-manager-overview): se ajusta de 5 en 5 minutos | Igual: +5, +10, +15 y +30, con aviso al cliente |
| Agotado | DoorDash: se marca en la tableta | Igual, para hoy o hasta que se active |
| Cancelar | [DoorDash](https://help.doordash.com/en-us/consumers/article/how-do-i-cancel-my-order): devuelve todo antes de que el restaurante confirme | Igual; además, si va tarde, el cliente cancela solo y recibe todo |
| Cambiar o quitar un plato ya aceptado | DoorDash: sí | No: se devuelve dinero o se cancela |
| Pantalla de cocina | [Toast](https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html): platos a la vista, por estación, con tiempos | No por estación (C-4b, en el plan). Lo mínimo es COM-31 |

## 6. Qué respalda esto y qué no

- **Pruebas del repositorio en la misma copia:** pasan 19 de 19: alta con domicilio, rechazo, minutos, cerrar, pedido grande, plazo, cola, alergia, tarde, culpas, efectivo, doble toque, panel de hoy, vendido, salida (2), mesa, cierre con ayuda y pedido del día.
- **Cuentas de cobro puestas a mano:** la cuenta simulada del restaurante sembrado se agregó por la base, no por la pantalla. Conectar el banco no se recorrió.
- **El tiempo se adelantó en la base** para ver el pedido sin respuesta, el tardío, el no recogido y la llegada a la mesa.
- **No se recorrió:** repartidor propio con su app, DoorDash, encargos con fecha y lo que sigue apagado a propósito (combos, foto de la carta, garantía de mesa).
- **Refutado:** «el carrito dice efectivo aunque haya tarjeta» era una página abierta de antes; y «Cobros no lista los pedidos» venía de la cuenta puesta a mano.
