# Panel: Cancelar un pedido ya aceptado · Dashboard: Cancel an accepted order

_Pantallas: `/panel/{negocio}/hoy?det=ped:{número}` (detalle del pedido) › **Cancelar pedido**. Teléfono y escritorio. Comida (para recoger y delivery) y
pedidos del mercado (`?det=merc:{M-…}`). Versión: 23 dic 2026. Audiencia: negocio. Tema: panel._

## Qué hace
- En el detalle de un pedido **aceptado, en la cocina o listo** sale el botón secundario **Cancelar pedido**. Al tocarlo se abre la hoja
  **CANCELAR PEDIDO** con el motivo (lo ve el cliente): **Se acabó un producto**, **Cierre imprevisto**, **La cocina no da abasto**,
  **No hay quien lo entregue**, **La dirección está fuera de la zona** u **Otro motivo** (con un texto de 3 a 120 letras). Ese texto el cliente lo ve en su pedido dentro de la app; el SMS o la notificación
  dicen solo «Otro motivo» (lo que escribes no sale por mensaje de texto).
- La hoja dice qué pasa antes de confirmar: el cliente recibe **todo su dinero de vuelta** (lo cobrado se devuelve a su tarjeta; lo retenido se
  suelta), recibe el aviso con el motivo en su idioma, y la cancelación **cuenta en tu tasa de cancelaciones**, que ve To'Latino. Si lo lleva
  DoorDash, también se cancela el viaje (lo que DoorDash cobre lo paga el negocio). Si lo tenía asignado tu repartidor, deja de verlo y le llega
  el aviso.
- **Sí, cancelar y devolver** (o **Sí, cancelar**, si no hay dinero de tarjeta o es un pedido del mercado) queda apagado hasta elegir el motivo. **No, volver** cierra la hoja sin cambiar nada.
- Después, el pedido dice **Cancelaste este pedido: …** y el botón ya no sale.

## Quién puede
El dueño, quien tiene **todo el panel** o quien tiene **Hoy y pedidos** y además **Cobros** (cancelar devuelve dinero). Si lo lleva DoorDash,
solo el dueño (o todo el panel), igual que **Cancelar DoorDash**. Lo decide el servidor: si a alguien le quitan **Cobros** con la hoja abierta,
al confirmar le sale que no puede.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Aceptado, en la cocina o listo | Se cancela, el cliente recibe todo de vuelta y el aviso con el motivo; queda en el historial («Cancelado por el negocio: …»), en la auditoría y en tu tasa. El inventario vuelve. |
| Todavía no lo aceptas | No sale el botón: usa **Rechazar** (no cuenta en la tasa). |
| Ya va en camino, o tu repartidor ya lo recogió | No sale el botón: la comida ya salió. Si no se pudo entregar, usa **No se pudo entregar** cuando esté en camino (ver `panel-entrega.md`). Si salió mientras tenías la hoja abierta, al confirmar te lo dice y no cambia nada. |
| El cliente reclamó el cobro a su banco | No se cancela: lo resuelve el equipo de To'Latino. |
| Ya se entregó | No se cancela. Si hubo un problema, usa **Devolver dinero** en el pedido. |
| Pagó en efectivo o en el local | Se cancela; no hay dinero que devolver. |
| Lo lleva DoorDash y todavía no hay Dasher | Se cancela el viaje en DoorDash y el pedido; el cliente recibe **una sola** devolución completa. |
| Lo lleva DoorDash y ya hay Dasher | DoorDash no deja cancelar: pasa a soporte de To'Latino y **el pedido sigue en pie** hasta que se resuelva. Te avisamos. |
| Lo tenía tu repartidor (sin recoger) | Se cancela; el repartidor deja de verlo en su app y le llega «*El negocio* canceló el pedido #…». Una oferta abierta se cierra. |
| Tocas dos veces, o lo cancelan dos personas a la vez | Se cancela **una** vez: una sola devolución y un solo aviso. La otra pantalla ve «Ya se está cancelando este pedido» o el mismo resultado. |
| DoorDash no responde al cancelar | Si el viaje sigue vivo en DoorDash, el pedido **sigue en pie** y el panel lo dice; puedes volver a intentarlo. Si DoorDash ya lo soltó, el pedido se cancela igual. |
| La tarjeta no soltó o no devolvió todavía | El panel lo dice tal cual: «La devolución al cliente va en camino» o «La devolución al cliente no salió todavía: el equipo de To'Latino la revisa y la resuelve». La devolución queda anotada al cancelar y se termina sola. |

## En un pedido del mercado
Es lo mismo, con estas diferencias:
- El botón sale mientras lo estás armando, ya pesado o listo, y se quita cuando salió o tu repartidor lo recogió. No sale el motivo de la cocina.
- **Se sueltan las dos retenciones** (la primera y los $X más que el cliente aprobó). Si ya se había cobrado, se devuelve entero.
- **No cuenta en tu tasa de cancelaciones.** Las existencias vuelven.
- Con DoorDash, primero cancela el viaje y después el pedido.

## Cuando lo cancela To'Latino
El equipo de To'Latino puede cancelar un pedido de comida o del mercado ya aceptado que no ha salido, por ejemplo si el cliente lo pidió o no puedes
hacerlo. Al cliente le vuelve todo. Tú recibes el aviso con el motivo: **no lo prepares ni lo mandes**. No cuenta en tu tasa.

## Preguntas frecuentes
**¿El cliente se entera de por qué?** Sí: le llega «*El negocio* canceló tu pedido #…: *el motivo*» (en la campana, en el teléfono y, si no abre la
app, por SMS) y lo ve en su pedido.

**¿Qué es la tasa de cancelaciones?** De los pedidos que aceptaste en los últimos 30 días, cuántos cancelaste tú. La calcula To'Latino (no se
edita). Como en DoorDash o Uber Eats, cancelar seguido afecta la confianza de tus clientes: si te pasa seguido, revisa tu inventario y usa
**Mucho trabajo** o la pausa de pedidos en vez de aceptar lo que no vas a poder hacer.

**¿Qué es el aviso de «Cancelaste N de M pedidos aceptados»?** Si en los últimos 30 días cancelaste **dos o más** pedidos ya aceptados y tu tasa llega al
**3 % o más**, en **Hoy** (arriba, junto a lo que espera tu respuesta) sale un aviso con tu cuenta: «Cancelaste N de M pedidos aceptados en los últimos 30 días (X %)».
To'Latino revisa a los negocios que pasan del 3 %: cancela solo si no queda otra. **No se pausa nada**: es solo un aviso. Con un solo pedido cancelado no
sale (para que un negocio de pocos pedidos no se alarme por uno), y desaparece solo cuando la tasa baja del 3 % (los pedidos viejos salen de la cuenta a
los 30 días). Lo ve quien tiene **Hoy y pedidos** (o todo el panel); lo calcula To'Latino, no se edita. Ayuda: usa **Rechazar** antes de aceptar lo que no
vas a poder hacer.

**¿Me cobran algo?** No por cancelar. Con DoorDash, lo que DoorDash cobre por el viaje cancelado lo paga el negocio.

## English

### What it does
- On the detail of an order that is **accepted, in the kitchen or ready**, the secondary button **Cancel order** shows. Tapping it opens the
  **CANCEL ORDER** sheet with the reason (the client sees it): **An item ran out**, **Unexpected closure**, **The kitchen is overwhelmed**,
  **Nobody available to deliver it**, **The address is outside the delivery area** or **Other reason** (with a text of 3 to 120 characters). The client sees that text on their order inside the app; the SMS or push
  notification says only «Other reason» (what you type is not sent by text message).
- The sheet says what happens before you confirm: the client gets **all their money back** (what was charged is refunded to their card; a hold
  is released), gets the notice with the reason in their language, and the cancellation **counts in your cancellation rate**, which To'Latino
  sees. If DoorDash is delivering it, the trip is cancelled too (what DoorDash charges is paid by the business). If your driver had it, they stop
  seeing it and get the notice.
- **Yes, cancel and refund** (or **Yes, cancel** when there is no card money or it is a market order) stays off until you pick a reason. **No, go back** closes the sheet without changing anything.
- Afterwards the order says **You cancelled this order: …** and the button no longer shows.

### Who can
The owner, someone with **the whole dashboard**, or someone with **Today and orders** plus **Payouts** (cancelling refunds money). If DoorDash is
delivering it, only the owner (or the whole dashboard), same as **Cancel DoorDash**. The server decides: if someone loses **Payouts** while the
sheet is open, confirming tells them they can't.

### What happens in each case
| Case | What happens |
|---|---|
| Accepted, in the kitchen or ready | It is cancelled, the client gets everything back and the notice with the reason; it goes into the history («Cancelled by the business: …»), the audit trail and your rate. The inventory comes back. |
| Not accepted yet | No button: use **Decline** (it does not count in the rate). |
| Already on its way, or your driver already picked it up | No button: the food already left. If it could not be delivered, use **Could not deliver** once it is on its way (see `panel-entrega.md`). If it left while the sheet was open, confirming tells you and nothing changes. |
| The client disputed the charge with their bank | It is not cancelled: the To'Latino team resolves it. |
| Already delivered | It is not cancelled. If there was a problem, use **Refund money** on the order. |
| Paid in cash or at the store | It is cancelled; there is no money to refund. |
| DoorDash is delivering it and there is no Dasher yet | The DoorDash trip and the order are cancelled; the client gets **one** full refund. |
| DoorDash is delivering it and there is a Dasher | DoorDash does not allow cancelling: it goes to To'Latino support and **the order stays open** until it is resolved. We let you know. |
| Your driver had it (not picked up) | It is cancelled; the driver stops seeing it in their app and gets «*The business* cancelled order #…». An open offer is closed. |
| You tap twice, or two people cancel at once | It is cancelled **once**: one refund and one notice. The other screen sees «This order is already being cancelled» or the same result. |
| DoorDash does not answer when cancelling | If the trip is still live at DoorDash, the order **stays open** and the dashboard says so; you can try again. If DoorDash already let it go, the order is cancelled anyway. |
| The card has not released or refunded yet | The dashboard says so as it is: «The refund to the client is on its way» or «The refund to the client has not gone through yet: the To'Latino team reviews and resolves it». The refund is recorded when you cancel and finishes on its own. |

### On a market order
It is the same, with these differences:
- The button shows while you are preparing it, once weighed or ready, and goes away when it left or your driver picked it up. The kitchen reason does not show.
- **Both holds are released** (the first one and the $X more the client approved). If it was already charged, it is refunded in full.
- **It does not count in your cancellation rate.** Stock comes back.
- With DoorDash, cancel the trip first and then the order.

### When To'Latino cancels it
The To'Latino team can cancel an accepted food or market order that has not left, for example if the client asked for it or you cannot fulfill it. The
client gets everything back. You get the notice with the reason: **do not prepare or send it**. It does not count in your rate.

### FAQ
**Does the client find out why?** Yes: they get «*The business* cancelled your order #…: *the reason*» (in the bell, on their phone and, if they do not
open the app, by SMS) and they see it on their order.

**What is the cancellation rate?** Of the orders you accepted in the last 30 days, how many you cancelled. To'Latino calculates it (it cannot be
edited). As on DoorDash or Uber Eats, cancelling often hurts your clients' trust: if it happens often, check your inventory and use **Busy** or
pausing orders instead of accepting what you can't make.

**What is the «You cancelled N of M accepted orders» notice?** If in the last 30 days you cancelled **two or more** already accepted orders and your rate reaches
**3 % or more**, **Today** (at the top, next to what awaits your reply) shows a notice with your count: «You cancelled N of M accepted orders in the last 30 days (X %)».
To'Latino reviews businesses that go over 3 %: cancel only if there is no other way. **Nothing is paused**: it is only a notice. It does not show for a
single cancelled order (so a business with few orders is not alarmed by one), and it goes away on its own when the rate drops below 3 % (old orders leave the
count after 30 days). Whoever has **Today and orders** (or the whole dashboard) sees it; To'Latino calculates it, it can't be edited. Tip: use **Decline**
before accepting what you won't be able to do.

**Am I charged anything?** Not for cancelling. With DoorDash, what DoorDash charges for the cancelled trip is paid by the business.
