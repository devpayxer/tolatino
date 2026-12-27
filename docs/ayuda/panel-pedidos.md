# Panel: Pedidos · Dashboard: Orders

_Pantallas: `/panel/{negocio}/hoy` (Hoy), `/panel/{negocio}/clientes` (Clientes), `?det=ped:{número}` (detalle de un pedido) y
`/panel/{negocio}/vendes/pedidos` (Lo que vendes › Pedidos en línea). Teléfono y escritorio. Comida y Bebidas: recoger con pago en el local y delivery
con efectivo al entregar. Versión: 25 nov 2026. Audiencia: negocio. Tema: panel._

## Qué hace
- **Hoy:** cuatro cifras (esperan tu respuesta — en negro cuando hay alguno —, hoy en tu agenda, vendido hoy, vistas
  hoy), el aviso del plan Free (cuántos pedidos van del mes), **Esperan tu respuesta** con lo que pidió cada persona, un aviso si dejó una nota (se lee al abrirlo; puede decir
  una alergia) y **Aceptar** y **Rechazar** en cada pedido, y **Hoy en tu agenda** con los aceptados, los listos y los que van en camino.
- **Detalle de un delivery:** **Entrega** con la dirección, el código postal y la distancia, **Cómo llegar** y **Llamar**
  al cliente; cómo lo quiere (en la mano o en la puerta, timbre, nota); el total con envío y propina; y lo que sigue:
  Aceptar → **Salió en camino** → **Entregado** (cobrado en efectivo). Con una app externa, el campo **Enlace de
  seguimiento** (https://…): al guardarlo, el cliente ve «Seguir en DoorDash».
- **Detalle del pedido:** cliente, a qué hora se prometió, cómo paga (en el local), la nota del cliente, cada plato con
  sus opciones y las instrucciones para la cocina, el total, el **historial** (llegó por To’Latino, aceptado por Rosa,
  listo, entregado…) y lo que sigue: Aceptar / Rechazar → **Listo para recoger** → **Entregado**.
- **Clientes › Pedidos:** todos los pedidos con filtro (todas, esperan tu respuesta, confirmadas y en curso,
  terminadas, no se pudo), búsqueda por nombre o número y «Ver más».
- **Pedidos en línea:** encender o apagar, cómo va hoy (recibes pedidos, en pausa, cerrado), mucho trabajo y último
  pedido (en Menú › Horarios), **tiempo de preparación** (5–120 min), **pedidos programados**, **aceptar al instante**,
  **cómo te pagan** (efectivo al recoger; tarjeta cuando conectes tus cobros) y «Así lo ve el cliente», que nombra las formas de pago que tienes encendidas.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Aceptas | El cliente ve «En la cocina» y a qué hora está listo. |
| Tocas **Rechazar** | Se abre el pedido, eliges por qué (se acabó un producto, cierre imprevisto, la cocina no da abasto… u **Otro motivo** con tus palabras) y confirmas con **Rechazar pedido**: el cliente lee el motivo y no se puede deshacer. **No, volver** lo deja como estaba. |
| Tocas **Aceptar** dos veces seguidas | Se acepta solo ese pedido: el segundo toque no pasa al que sube en la lista. |
| Rechazas | El cliente ve que no pudiste aceptarlo y lo que pasó con su tarjeta: no se cobró nada y se soltó la retención; si la tarjeta no la soltó todavía, lo dice (se sigue soltando sola y el equipo de To'Latino tiene el aviso), y tú lo ves igual al rechazar. El aviso que le llega dice lo mismo. El inventario vuelve. |
| Aceptas y el banco no contesta | El pedido dice que el cobro quedó pendiente. Se vuelve a intentar solo; mira que diga «cobrado» antes de entregarlo. |
| Aceptas y la tarjeta ya no se deja cobrar | Te llega un aviso y el pedido no se puede entregar ni mandar, tampoco con DoorDash. Al cliente le pedimos otra tarjeta y el pedido te dice hasta qué hora la esperamos (10 minutos). Si la pone, se cobra y te avisamos. Si no, decides tú: seguir esperando, **Cobrarle en persona** (en el local, o en efectivo a tu repartidor) o **Cancelar pedido** con «No se pudo cobrar tu tarjeta», que no cuenta en tu tasa. Cobrar en persona no sale con DoorDash, con una app de fuera, con un repartidor independiente ni con alcohol. Se cobra lo del pedido sin los cargos de To'Latino. Quien no tiene «Cobros» lee que no lo entregue, sin montos. |
| No respondes a tiempo | Tienes 10 minutos con el local abierto; si te piden con el local cerrado, el tiempo empieza cuando abres. El pedido y el aviso dicen hasta qué hora. Si se pasa, queda **SIN RESPUESTA**: sale de «Esperan», al cliente le llega un aviso y el inventario vuelve. Ya no se puede aceptar. |
| El cliente cancela antes de que aceptes | Sale como CANCELADO («Lo canceló el cliente»); el inventario vuelve. Después de aceptar ya no puede cancelar desde la app: te llama. |
| Listo para recoger | El cliente ve «Listo para recoger · pasa con tu número de pedido». |
| Entregado | El pedido termina («Entregado · pagó en el local») y cuenta en «Vendido hoy». |
| Delivery · Salió en camino | El cliente ve «En camino»; el pedido sigue en «Hoy en tu agenda» como EN CAMINO hasta que marcas Entregado. |
| Delivery · Entregado | Termina como entregado y cobrado en efectivo; cuenta en «Vendido hoy». |
| Nadie lo recogió | Se cierra como «Nadie lo recogió». Si estaba pagado con tarjeta, lo que el negocio se queda cuenta en «Vendido hoy» el día que se cierra; si iba a pagar en el local, no entró dinero y no cuenta. |
| Enlace de seguimiento que no empieza con https:// | No se guarda: «Pega el enlace completo (empieza con https://)». |
| Aceptar al instante encendido | Los pedidos entran aceptados mientras estés abierto y sin pausa; igual llegan a Hoy para prepararlos. Los programados siempre los aceptas tú, y los grandes también: más de 20 de un mismo plato, o un subtotal mayor que el monto que pusiste en Entrega ($150 si no lo cambias). Un pedido grande espera tu respuesta; con tarjeta, el dinero se retiene y se cobra cuando aceptas. |
| Efectivo al recoger apagado | No se puede guardar: hoy es la única forma de pago (la tarjeta llega con los cobros). |
| Pedidos en línea apagado o pausado por To’Latino | La página y el menú se ven, pero nadie pide en la app; el motivo sale arriba. |
| Dos personas del equipo responden a la vez | Gana la primera; la otra ve «Este pedido ya cambió». |
| Sin acceso a «Hoy y pedidos» | «Sin acceso a esta área»; el detalle de un pedido no se abre. |
| Tienes que cancelar un pedido que ya aceptaste | **Cancelar pedido** en su detalle, con el motivo: el cliente recibe todo de vuelta y el aviso; cuenta en tu tasa de cancelaciones. Ver «Cancelar un pedido ya aceptado». |
| Quieres la dirección del cliente de un delivery | Sale al aceptar el pedido y hasta un día después de entregarlo, o mientras haya una ayuda abierta. Antes de aceptar, y si se cancela, se rechaza o vence, ves solo el código postal y las millas. |
| Quieres el teléfono del cliente de un delivery | Sale al aceptar el pedido y hasta 48 horas después de entregarlo o de cancelarse, o mientras haya una ayuda o una disputa abierta. Después, escríbele por Mensajes. |

Cada paso queda en el historial del pedido y en la auditoría.

## Preguntas frecuentes
**¿Me avisan cuando llega un pedido?** Hoy lo ves en Hoy (la página del pedido del cliente se actualiza sola). Los avisos
por SMS y en el teléfono llegan con las notificaciones.

**¿Qué hago con una petición de alergia?** Cuando un pedido la trae, la fila de Hoy lo dice en rojo y no se acepta desde ahí: ábrelo. Arriba ves la alergia y tres botones. **Aceptar petición y pedido** acepta los dos: hazlo solo si tu cocina puede. **Proponer un cambio** manda tu texto al cliente, que tiene al menos 10 minutos para aprobarlo; el precio no cambia y tú no aceptas en su lugar. **Rechazar** rechaza el pedido. Mientras no se acepte no se cobra nada, y «aceptar al instante» no acepta un pedido con petición.

**¿Quién de mi equipo la ve?** Quien tiene el permiso de atender pedidos. Al repartidor no le llega. Su detalle se borra 30 días después de cerrar el pedido.

**¿Puedo proponer un cambio si falta un plato?** No en un pedido de comida: rechaza el pedido o llama al cliente.

**¿Cuánto cobra To’Latino?** En los pedidos que pagan en tu local, nada.

## English

### What it does
- **Today:** four figures (awaiting your answer — in black when there are any —, today on your agenda, sold today, views today), the Free plan
  notice (how many orders so far this month), **Awaiting you** with what each person ordered, a mark if they left a note (read it by opening the order; it may mention an allergy) and
  **Accept** and **Decline** on each order, and **Today on your agenda** with
  the accepted ones, the ready ones and those on the way.
- **A delivery's detail:** **Delivery** with the address, the ZIP code and the distance, **Directions** and **Call** the customer; how they
  want it (in hand or at the door, doorbell, note); the total with delivery fee and tip; and what comes next: Accept → **Out for delivery** →
  **Delivered** (collected in cash). With an outside app, the **Tracking link** field (https://…): once you save it, the customer sees
  «Follow on DoorDash».
- **An order's detail:** customer, what time was promised, how they pay (at the business), the customer's note, each dish with its options
  and the kitchen instructions, the total, the **history** (came in through To’Latino, accepted by Rosa, ready, delivered…) and what comes
  next: Accept / Reject → **Ready for pickup** → **Delivered**.
- **Customers › Orders:** all the orders with a filter (all, awaiting your answer, confirmed and in progress, finished, could not be done),
  search by name or number and «See more».
- **Online orders:** turn on or off, how it is going today (you receive orders, paused, closed), busy and last order (in Menu › Hours),
  **preparation time** (5–120 min), **scheduled orders**, **accept instantly**, **how you get paid** (cash at pickup; card when you connect your
  payouts) and «How the client sees it», which names the payment options you have on.

### What happens in each case
| Case | What happens |
|---|---|
| You tap **Decline** | The order opens, you choose why (an item ran out, unexpected closure, the kitchen is overwhelmed… or **Other reason** in your own words) and confirm with **Decline order**: the client reads the reason and it cannot be undone. **No, go back** leaves it as it was. |
| You tap **Accept** twice in a row | Only that order is accepted: the second tap does not go to the one that moves up the list. |
| You accept | The customer sees «In the kitchen» and what time it is ready. |
| You reject | The customer sees you could not accept it and what happened with their card: nothing was charged and the hold was released; if the card has not released it yet, it says so (it keeps being released automatically and the To'Latino team has the alert), and you see the same when you reject. The notification they get says the same. The inventory comes back. |
| You accept and the bank does not answer | The order says the charge is pending. It is retried automatically; check it says “charged” before handing it over. |
| You accept and the card can no longer be charged | You get a notification and the order cannot be handed over or sent, not even with DoorDash. We ask the client for another card and the order shows until what time we wait for it (10 minutes). If they add it, it is charged and we tell you. If not, you decide: keep waiting, **Charge them in person** (at the store, or in cash to your driver) or **Cancel order** with “Your card could not be charged”, which does not count in your rate. Charging in person is not offered with DoorDash, an outside app, an independent driver or alcohol. You collect the order amount without the To'Latino fees. Anyone without “Payouts” reads not to hand it over, with no amounts. |
| You do not respond in time | You have 10 minutes with the store open; if they order while you are closed, the time starts when you open. The order and the notice say until when. If it passes, the order is left **NO ANSWER**: it leaves «Awaiting», the customer gets a notice and the inventory comes back. It can no longer be accepted. |
| The customer cancels before you accept | It shows as CANCELED («The customer canceled it»); the inventory comes back. After you accept they can no longer cancel from the app: they call you. |
| Ready for pickup | The customer sees «Ready for pickup · come by with your order number». |
| Delivered | The order ends («Delivered · paid at the business») and counts in «Sold today». |
| Delivery · Out for delivery | The customer sees «On the way»; the order stays in «Today on your agenda» as ON THE WAY until you mark Delivered. |
| Delivery · Delivered | It ends as delivered and collected in cash; it counts in «Sold today». |
| Nobody picked it up | It closes as «Nobody picked it up». If it was paid by card, what the business keeps counts in «Sold today» on the day it closes; if it was to be paid at the business, no money came in and it does not count. |
| Tracking link that does not start with https:// | It is not saved: «Paste the full link (starts with https://)». |
| Accept instantly turned on | Orders come in accepted while you are open and not paused; they still reach Today so you can prepare them. Scheduled ones you always accept yourself, and large ones too: more than 20 of one dish, or a subtotal above the amount you set in Delivery ($150 unless you change it). A large order waits for your answer; by card, the money is held and charged when you accept. |
| Cash at pickup turned off | It cannot be saved: today it is the only way to pay (card comes with payouts). |
| Online orders turned off or paused by To’Latino | The page and the menu show, but nobody orders in the app; the reason shows at the top. |
| Two people on the team respond at the same time | The first one wins; the other sees «This order already changed». |
| No access to «Today and orders» | «No access to this area»; an order's detail does not open. |
| You have to cancel an order you already accepted | **Cancel order** on its detail, with the reason: the client gets everything back and the notice; it counts in your cancellation rate. See «Cancel an accepted order». |
| You want the customer's address on a delivery | It shows once you accept the order and up to a day after delivery, or while a help request is open. Before accepting, and if it is cancelled, declined or expires, you only see the ZIP code and miles. |
| You want the customer's phone on a delivery | It shows once you accept the order and up to 48 hours after it is delivered or cancelled, or while a help request or dispute is open. After that, write through Messages. |

Every step goes into the order's history and the audit trail.

### FAQ
**Do you notify me when an order comes in?** Today you see it in Today (the customer's order page updates on its own). SMS and phone
notifications come with the notifications.

**What do I do with an allergy request?** When an order has one, its row in Today says so in red and cannot be accepted there: open it. At the top you see the allergy and three buttons. **Accept request and order** accepts both: do it only if your kitchen can. **Suggest a change** sends your text to the client, who has at least 10 minutes to approve it; the price does not change and you cannot accept for them. **Decline** declines the order. Nothing is charged until it is accepted, and “accept instantly” does not accept an order with a request.

**Who on my team sees it?** Whoever has permission to handle orders. The driver does not get it. Its details are deleted 30 days after the order closes.

**Can I propose a change if a dish is missing?** Not on a food order: reject the order or call the customer.

**How much does To’Latino charge?** On orders paid at your business, nothing.
