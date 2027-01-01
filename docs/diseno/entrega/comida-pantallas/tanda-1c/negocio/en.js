/* Inglés de la tanda 1c, negocio. Se suma al de la 2 y la 1b. */
for (const l of `Comida: ayuda con un pedido|Food: help with an order
Alguien pide ayuda|Someone needs help
En la lista de pedidos|In the order list
Contestar|Answering
Decir que no|Say no
Lo devolviste|You refunded it
Se devolvió al momento|Refunded instantly
Qué pasó y cuánto te costó|What happened and what it cost you
No estoy de acuerdo|I don't agree
To'Latino lo revisa|To'Latino reviews it
Tenías razón|You were right
Se queda como está|It stays as is
Pasó el plazo|The deadline passed
En tu cierre del día|In your daily close
Cambió a recoger|Switched to pickup
El aviso en el pedido|The notice on the order
Entregado a las 6:20 PM|Delivered at 6:20 PM
Espera tu respuesta|Waiting for your answer
Contesta antes de mañana a las 6:40 PM.|Answer before 6:40 PM tomorrow.
Llegaron fríos. Pide que le devuelvan el dinero.|They arrived cold. Wants a refund.
Le devuelves|You refund
Te cuesta|It costs you
Devolver $25.44|Refund $25.44
Mandárselo otra vez|Send it again
Si no contestas a tiempo, lo decide To'Latino.|If you don't answer in time, To'Latino decides.
Lo lee tal cual. Después puede pedir que lo revise To'Latino.|They read it as you write it. They can then ask To'Latino to review it.
Tu motivo|Your reason
Escríbele el motivo, aunque sea corto.|Write the reason, even if it's short.
Si no está de acuerdo, lo revisa To'Latino y te avisamos.|If they don't agree, To'Latino reviews it and we'll let you know.
Le llega a su tarjeta en 3 a 5 días hábiles.|It reaches their card in 3 to 5 business days.
Ya está en tu cocina, en un pedido nuevo de $0.|It's already in your kitchen, as a new $0 order.
Se le devolvió un plato|One item was refunded
Fue al momento, porque mandó foto. Sale de tu próximo depósito.|It was instant because they sent a photo. It comes out of your next payout.
Fue al momento, porque mandó foto.|It was instant because they sent a photo.
Llegó derramado. Hoy, 6:32 PM.|It arrived spilled. Today, 6:32 PM.
Llegó derramado. Domingo 13 de diciembre.|It arrived spilled. Sunday, December 13.
Cuéntanos qué pasó. Lo revisa una persona de To'Latino.|Tell us what happened. Someone at To'Latino reviews it.
Cuéntanos qué pasó, aunque sea corto.|Tell us what happened, even if it's short.
¿Por qué no estás de acuerdo?|Why don't you agree?
Tu cliente se queda con su dinero. No le decimos que reclamaste.|Your customer keeps the refund. We don't tell them you disputed it.
To'Latino lo está revisando. Te contestamos aquí en 24 horas.|To'Latino is reviewing it. We'll answer here within 24 hours.
La bolsa salió cerrada y con sello.|The bag left closed and sealed.
Esta la pone To'Latino. Te la sumamos en tu próximo depósito.|To'Latino covers this one. We'll add it to your next payout.
Lo pone To'Latino|To'Latino covers
El repartidor la entregó de lado: tu cocina la empacó bien.|The driver delivered it on its side: your kitchen packed it well.
La devolución se queda como está|The refund stays as is
Lo revisó una persona de To'Latino.|Someone at To'Latino reviewed it.
En la foto se ve la tapa mal puesta desde la cocina.|The photo shows the lid wasn't closed properly in the kitchen.
Devuelto al momento|Refunded instantly
Ahora lo recoge aquí|Now picking it up here
Ya no lo lleva nadie. El pedido está a la misma hora.|No driver needed. The order is ready at the same time.
Volver|Back
Enviar|Send`.split('\n')) { const i = l.indexOf('|'); EN[l.slice(0, i)] = l.slice(i + 1); }
