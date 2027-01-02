# Panel: Entrega · Dashboard: Delivery

_Pantallas: `/panel/{negocio}/entrega` (Entrega; en el teléfono, desde **Más**). Teléfono y escritorio. Comida y Bebidas con Pedidos en línea.
Versión: 2 ene 2027. Audiencia: negocio. Tema: panel._

## Qué hace
- **Cómo entregas:** Delivery (lo llevas a la casa) y Recoger (lo recogen en tu local). Al menos una encendida.
- **Recoger · cómo se recoge** (opcional): lo ve el cliente al pedir y en su pedido. En el panel nuevo se llama «Qué hace quien viene a recoger», admite hasta 200 letras y no deja teléfonos ni enlaces; en el de antes, hasta 120.
- **Zona y costo** (con Delivery): hasta dónde llevas (1, 3, 5 o 10 millas), lo que cobras por llevarlo (de $0 a $15, el monto que escribas),
  **gratis desde** ($25, $40, $60) y **pedido mínimo** para delivery ($10 a $25).
- **Tiempo y horario:** tiempo de camino (10–20, 15–30, 20–40 min; el cliente ve preparación + camino) y último delivery
  (con tu último pedido, 30 min o 1 h antes de cerrar).
- **Quién entrega:** Mi equipo, o una app externa (DoorDash, Uber Eats u otra): tomas el pedido aquí, lo mandas por la
  app y pegas el enlace de seguimiento en el pedido. Con una app externa no se cobra efectivo al entregar.
- **DoorDash de respaldo** (solo si tu ciudad lo tiene encendido y entregas con Mi equipo): Apagado, Si mi equipo no puede o Siempre, lo
  que paga el cliente, el tope que cubres y una línea de **ejemplo** que calcula el servidor. En **Pedidos** ves cuáles lleva DoorDash y puedes **Cancelar DoorDash** (solo el dueño). Ver `panel-doordash-respaldo`.
- **Artículos que DoorDash no lleva:** en **Lo que vendes** marcas cada plato o producto en **¿DoorDash lo puede llevar?**. Un pedido con alcohol (o con algo marcado) no va por DoorDash: lo llevas tú o tu equipo. Solo si elegiste **Siempre** y no tienes repartidor ni app externa, el cliente ve «solo para recoger» y puede cambiar a recoger.
- **Así lo ve el cliente** y **Guardar**. Cada cambio queda en la auditoría.
- En **Pedidos en línea** están **Efectivo al entregar** (cobra tu repartidor) y **Pedir propina en delivery** (15, 18 o 20 % u
  otra cantidad; es de quien entrega: con tu equipo, en efectivo se la queda en el momento y
  con tarjeta llega a ti y tú se la pagas).
- **Efectivo de hoy** dice lo que cada repartidor te entrega al cerrar, ya sin su propina. Si un cliente dio menos, lo que faltó sale primero de la
  propina; si no alcanzó, ves «FALTARON $X», y el historial del pedido dice en cuál fue.

## El repartidor en el mapa
En el detalle de un pedido a domicilio con tu equipo, desde que tu repartidor toca **Voy por el pedido** (o **Recogí**) ves **REPARTIDOR · EN
VIVO**: el punto grande es tu repartidor, los tenues por dónde pasó desde que empezó, el negro el cliente, y arriba la hora de su última
posición. Si no llega una nueva en un par de minutos, dice **«Última posición hace N min»**. Al marcar **Entregado** (o si se cancela o lo
pasas a otro repartidor) el mapa desaparece. El cliente ve solo el punto, desde Recogí. Las posiciones se guardan 14 días para aclarar un
reclamo y después se borran.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Delivery y Recoger apagados | No se guarda: «Con todo apagado nadie puede pedir en la app». |
| Tu local no está ubicado en el mapa | Aviso «No ubicamos tu local en el mapa»: tu página solo ofrece recoger hasta que pongas el pin en Dirección y mapa. |
| Delivery encendido sin forma de pago | Aviso «Falta cómo te pagan en delivery» con el enlace a Pedidos en línea. |
| El mínimo es igual o mayor que «gratis desde» | Aviso: todos los delivery salen gratis. |
| Eliges una app externa | El efectivo al entregar se apaga solo. |
| La dirección del cliente queda más lejos que tu zona | No se puede pedir delivery: «No llega a tu dirección · pide para recoger». |
| To’Latino pausó tu delivery | Aviso con el motivo; tu página ofrece solo recoger. |
| Elegiste **Siempre** y el pedido lleva algo que DoorDash no lleva, sin repartidor propio | Al cliente le sale «solo para recoger» con **Cambiar a recoger**; no se manda nada a DoorDash. |
| To’Latino pausó DoorDash para tu negocio | Aviso «DoorDash pausado por To’Latino»: tus pedidos no se mandan a DoorDash (los entrega tu equipo o los recogen en tu local) y no lo puedes volver a encender hasta que el equipo lo reanude. Tu configuración de DoorDash no se pierde. Si tienes dudas, escríbenos en Ayuda. |
| Tu repartidor no compartió su ubicación (dijo que no al permiso o no tiene señal) | El pedido no muestra mapa, o muestra la última posición con su hora. |
| Lo lleva una app externa | No hay mapa de To'Latino: el cliente sigue el enlace de esa app. |
| Pedidos en línea apagado | Se guarda igual; se aplica cuando lo enciendas. |

## No se pudo entregar
En el detalle de un pedido **en camino** que lleva tu equipo sale **No se pudo entregar**. Eliges qué pasó y, antes de confirmar, ves cuánto vuelve.

| | No pudimos llevarlo | Nadie lo recibió |
|---|---|---|
| **Comida** | Vuelve todo | No vuelve nada: se preparó y el viaje se hizo |
| **Mercado** | Vuelve todo | Vuelve todo menos el envío y la propina |
| **Envío de una tienda** | Vuelve todo | No existe |

- **Nadie lo recibió** se enciende cuando tu repartidor esperó **5 minutos** desde que llegó, llamó **2 veces** al cliente desde la app (que contesten o que suene al menos 20 segundos, con 1 minuto entre una y otra) y dejó la foto de la puerta.
  Si falta algo, la pantalla dice qué. Sin eso (o si lo llevas tú, sin la app del repartidor), usa **No pudimos llevarlo**.
- **Quién puede:** el dueño, quien tiene todo el panel, o quien tiene **Hoy y pedidos** y además **Cobros**.
- El pedido queda cancelado y no se puede deshacer. Queda anotado quién lo dijo y por qué, y el cliente recibe el aviso con lo que pasó con su dinero.
- Las existencias no vuelven solas. No cuenta en tu tasa de cancelaciones.

| Caso | Qué pasa |
|---|---|
| Lleva **1 hora** en camino (comida y mercado) | Te llega un aviso, una vez. El cliente ya puede decir **No me llegó**. |
| Lleva **3 horas** en camino | Lo ve el equipo de To'Latino. |
| Un envío de tienda | Los plazos son el máximo de días que ofreces **más 2** y, para el equipo, **7 días** después. |
| El cliente dice «No me llegó» | Respóndele en 24 horas. Si el pago solo está retenido, cierra el pedido con **No pudimos llevarlo** y no se le cobra nada. Si no contestas, lo revisa To'Latino. |
| El monto cambió mientras lo veías | No se cierra: te dice el nuevo y confirmas otra vez. |
| Lo lleva DoorDash | No se cierra desde aquí: se cierra con lo que DoorDash reporte. |
| Lleva alcohol | «Nadie lo recibió» sigue el camino del repartidor con la identificación. **No pudimos llevarlo** sí se puede, con todo de vuelta. |
| El cliente reclamó el cobro a su banco | No se cierra desde aquí: escríbenos. |
| Pagaba en efectivo | Se cierra igual; no hay nada que devolver. |

Los encargos con fecha tienen su regla en `panel-encargos.md`.

## Preguntas frecuentes
**¿Dónde invito a mis repartidores?** En **Entrega › Tus repartidores**: nombre y teléfono, y la persona entra con su código a
To’Latino Repartidor (ver `repartidor.md`). Si no tienes repartidores, marcas tú los pedidos en el panel («Salió en camino» y «Entregado»).

**Nadie abrió, pero mi repartidor llamó desde su propio teléfono. ¿Qué uso?** **No pudimos llevarlo**: esa llamada no queda registrada, así que al cliente le vuelve todo.

**¿Mi repartidor puede cerrar el pedido?** No. Él avisa; lo cierras tú.

## Ofrecer solo y los pedidos programados
En **Entrega › Al recoger y al entregar**, **Ofrecer solo a los repartidores**: cuando aceptas un delivery que no tiene
repartidor, se ofrece **solo** a los que están en línea (la misma oferta con cuenta regresiva: el primero que acepta se lo
lleva). Si vence sin nadie, se ofrece otra vez, hasta 3 veces. Si nadie lo toma, o no hay nadie en línea, te llega
**un aviso** («Nadie tomó el pedido») y lo asignas tú o lo marcas tú. Los **pedidos programados** no se ofrecen al aceptarlos:
se ofrecen **30 minutos antes** de estar listos y a esa hora te llega el recordatorio «El pedido es para las …» (también al
repartidor, si ya lo tiene). Apagado de fábrica; queda en la auditoría.

| Caso | Qué pasa |
|---|---|
| Entregas con una app externa | «Ofrecer solo» no hace nada: el pedido va por esa app. |
| El pedido ya tiene repartidor u oferta abierta | No se ofrece otra vez. |
| Nadie lo toma | Un solo aviso y deja de ofrecerse solo para ese pedido. |

**¿Le llega al repartidor el teléfono del cliente?** No: la oferta es la de siempre (calle sin número, millas y total); la dirección completa la ve al aceptar.

## Entrega en el mercado
Los mercados también tienen **Panel › Entrega**: **Tus repartidores** (invitar con código, quitar, quién está en línea), el **código de
recogida** y **Ofrecer solo**. La zona, el costo y las franjas del envío se cambian en Tu herramienta. En el mercado la **prueba de entrega es
siempre obligatoria** (ahí se cobra lo real) y «Ofrecer solo» sale cuando marcas **Está listo** un envío, cerca de la franja que eligió el
cliente. Con una app externa, el mercado marca «Va en camino» y «Entregado» como antes.

## Lo que gana tu repartidor y los Envíos
- **A tu repartidor (fijo) le pagas tú**, directo y fuera de la app: To'Latino no cobra ni paga nada por él. En su app, **Ganancias** cuenta sus
  entregas y propinas y, si tiene lo acordado contigo (turno, pago por entrega y cada cuánto se paga), le enseña **lo acordado**: cada entrega vale lo que
  estaba acordado cuando la entregó. No es un pago hecho. Mira `repartidor-ganancias-y-pagos.md`.
- **Envíos** (llevar o recoger algo de un cliente aunque no sea un pedido de la app) es otra sección del panel: mira `panel-envios.md`. Los llevan tus
  repartidores fijos y, si tu ciudad lo tiene abierto, los repartidores independientes de To'Latino.

## Un cobro en efectivo que subió tarde
Un repartidor sin señal marca que cobró y, cuando llega, el pedido ya es de otra persona, está cerrado o se canceló. Te llega un aviso y el pedido espera: no se asigna ni se cobra hasta que alguien decida. Sale en **Hoy**, en **Entrega** y en el pedido.

| Salida | Qué hace |
|---|---|
| **Ya cobró** | Cierra el pedido (si sigue en curso) y pone el efectivo a cuenta de quien cobró. Si ya había efectivo suyo anotado, lo corrige: no se suma. |
| **No cobró** | Con motivo, que el repartidor ve. El pedido sigue su camino. |
| **Sin efecto** | Con motivo. No cambia el pedido. |

- Lo decide el dueño o quien tiene **Cobros**; el propio repartidor, nunca. Con alcohol sin identificación revisada, o si el repartidor no está de acuerdo, decide el equipo de To'Latino.
- **Por devolver**: si el cliente pagó dos veces o el pedido no se entregó, devuélvele en persona y toca **Ya le devolví**.
- **En el efectivo**: lo decidido cuenta el día en que se decide. Cuando tu repartidor te lo entregue, toca **Ya me lo entregó**. Si después se corrige el monto, por entregar y por devolver cuenta lo último decidido, menos lo que ya marcaste; si marcaste de más, sale dicho y lo aclaras con esa persona.
- **Antes de quitarle un pedido en efectivo** a alguien que no contesta, llámale: puede que ya lo haya cobrado.
- Si nadie decide: te recordamos a las 2 horas y a las 24 horas lo ve el equipo de To'Latino.

## English

### What it does
- **How you deliver:** Delivery (you take it to the home) and Pickup (they pick it up at your location). At least one on.
- **Pickup · how it is picked up** (optional, up to 120 characters): the customer sees it when ordering and in their order.
- **Area and cost** (with Delivery): how far you deliver (1, 3, 5 or 10 miles), what you charge to deliver ($0 to $15, the amount you type), **free from** ($25, $40,
  $60) and **delivery minimum** for delivery ($10 to $25).
- **Time and hours:** travel time (10–20, 15–30, 20–40 min; the customer sees preparation + travel) and last delivery (with your last order, 30
  min or 1 h before closing).
- **Who delivers:** My team, or an external app (DoorDash, Uber Eats or another): you take the order here, send it through the app and paste the
  tracking link in the order. With an external app, cash is not collected on delivery.
- **DoorDash as backup** (only if your city has it on and you deliver with My team): Off, If my team can't or Always, what the customer pays, the cap you cover and an **example** line the server calculates. In **Orders** you see which ones DoorDash carries and you can **Cancel DoorDash** (owner only). See `panel-doordash-respaldo`.
- **Items DoorDash does not carry:** in **What you sell** you mark each dish or product in **CAN DOORDASH CARRY IT?**. An order with alcohol (or anything flagged) does not go through DoorDash: you or your team deliver it. Only if you chose **Always** and have no driver or external app, the customer sees "pickup only" and can switch to pickup.
- **How the customer sees it** and **Save**. Every change is recorded in the audit.
- In **Online orders** are **Cash on delivery** (your driver collects) and **Ask for a tip on delivery** (15, 18 or 20 % or another amount; it
  belongs to whoever delivers: with your team, in cash they keep it on the spot and by card
  you receive it and pay it to them).
- **Today's cash** shows what each driver hands you at closing, without their tip. If a customer gave less, what was missing comes out of the tip
  first; if that was not enough, you see "$X SHORT", and the order's history says which one it was.

### The driver on the map
In the detail of a home-delivery order with your team, from the moment your driver taps **Heading to pick up** (or **Picked up**) you see
**DRIVER · LIVE**: the large dot is your driver, the faint ones show where they have been since they started, the black one is the customer, and
at the top the time of their last position. If a new one doesn't arrive in a couple of minutes, it says **«Last position N min ago»**. When you
mark **Delivered** (or if it is canceled or you pass it to another driver) the map disappears. The customer sees only the dot, from Picked up.
Positions are kept for 14 days to clear up a claim and are then deleted.

### What happens in each case
| Case | What happens |
|---|---|
| Delivery and Pickup both off | It isn't saved: «With everything off nobody can order in the app». |
| Your location is not placed on the map | Notice «We could not place your business on the map»: your page only offers pickup until you set the pin in Address and map. |
| Delivery on without a way to be paid | Notice «Missing how you get paid on delivery» with the link to Online orders. |
| The minimum is equal to or greater than «free from» | Notice: all deliveries go out free. |
| You choose an external app | Cash on delivery turns off by itself. |
| The customer's address is farther than your area | Delivery can't be ordered: «Doesn't reach your address · order pickup». |
| To'Latino paused your delivery | Notice with the reason; your page offers only pickup. |
| You chose **Always** and the order has something DoorDash does not carry, with no driver of your own | The customer sees "pickup only" with **Switch to pickup**; nothing is sent to DoorDash. |
| To'Latino paused DoorDash for your business | Notice «DoorDash paused by To’Latino»: your orders are not sent to DoorDash (your team delivers them or clients pick them up) and you can't turn it back on until the team resumes it. Your DoorDash settings are not lost. If you have questions, write to us in Help. |
| Your driver didn't share their location (said no to the permission or has no signal) | The order shows no map, or shows the last position with its time. |
| An external app carries it | There is no To'Latino map: the customer follows that app's link. |
| Online orders off | It is saved anyway; it applies when you turn it on. |

### Could not deliver
On the detail of an order **on its way** with your team you see **Could not deliver**. You choose what happened and, before confirming, you see how much is refunded.

| | We could not deliver it | Nobody received it |
|---|---|---|
| **Food** | Everything goes back | Nothing goes back: it was prepared and the trip was made |
| **Market** | Everything goes back | Everything except the delivery fee and the tip |
| **Store shipment** | Everything goes back | Does not exist |

- **Nobody received it** turns on when your driver waited **5 minutes** after arriving, called the customer **2 times** from the app (answered, or ringing for at least 20 seconds, 1 minute apart) and left the photo of the door. If
  something is missing, the screen says what. Without that (or if you deliver it yourself, without the driver app), use **We could not deliver it**.
- **Who can:** the owner, someone with the whole dashboard, or someone with **Today and orders** plus **Payouts**.
- The order is cancelled and it cannot be undone. Who said so and why is recorded, and the customer gets the notice with what happened to their money.
- Stock does not come back by itself. It does not count in your cancellation rate.

| Case | What happens |
|---|---|
| **1 hour** on its way (food and market) | You get a notice, once. The customer can now say **It never arrived**. |
| **3 hours** on its way | The To'Latino team sees it. |
| A store shipment | The limits are the maximum number of days you offer **plus 2** and, for the team, **7 days** later. |
| The customer says "It never arrived" | Reply within 24 hours. If the payment is only on hold, close the order with **We could not deliver it** and they are charged nothing. If you do not reply, To'Latino reviews it. |
| The amount changed while you were looking | It is not closed: you see the new one and confirm again. |
| DoorDash has it | It is not closed from here: it closes with what DoorDash reports. |
| It has alcohol | "Nobody received it" follows the driver's path with the ID check. **We could not deliver it** is allowed, with everything back. |
| The customer disputed the charge with their bank | It is not closed from here: contact us. |
| They were paying cash | It is closed the same way; there is nothing to refund. |

Special orders by date have their own rule in `panel-encargos.md`.

### FAQ
**Where do I invite my drivers?** In **Delivery › Your drivers**: name and phone, and the person signs in with their code to To'Latino Driver
(see `repartidor.md`). If you have no drivers, you mark the orders yourself in the dashboard («Out for delivery» and «Delivered»).

**Nobody answered, but my driver called from their own phone. What do I use?** **We could not deliver it**: that call is not recorded, so the customer gets everything back.

**Can my driver close the order?** No. They report it; you close it.

### Offer automatically and scheduled orders
In **Delivery › At pickup and delivery**, **Offer to drivers automatically**: when you accept a delivery that has no driver, it is offered
**automatically** to those who are online (the same offer with a countdown: the first to accept gets it). If it expires with nobody, it is offered
again, up to 3 times (Settings). If nobody takes it, or nobody is online, you get **a notice** («Nobody took the order») and you assign it
yourself or mark it yourself. **Scheduled orders** are not offered when you accept them: they are offered **30 minutes before** they are ready,
and at that time you get the reminder «The order is for …» (also the driver, if they already have it). Off by default; recorded in the audit.

| Case | What happens |
|---|---|
| You deliver with an external app | «Offer automatically» does nothing: the order goes through that app. |
| The order already has a driver or an open offer | It isn't offered again. |
| Nobody takes it | One notice, and it stops being offered automatically for that order. |

**Does the driver get the customer's phone number?** No: the offer is the usual one (street without the number, miles and total); they see the full address once they accept.

### Delivery for markets
Markets also have **Dashboard › Delivery**: **Your drivers** (invite with a code, remove, who is online), the **pickup code** and **Offer
automatically**. Delivery area, fee and time slots are changed in Your tool. For markets **proof of delivery is always required** (that is when
the real total is charged) and "Offer automatically" goes out when you mark a delivery **Ready**, close to the slot the client chose. With an
external app, the market marks "On the way" and "Delivered" as before.

### What your driver earns and Deliveries
- **You pay your (fixed) driver**, directly and outside the app: To'Latino neither charges nor pays anything for them. In their app, **Earnings** counts
  their deliveries and tips and, if they have what was agreed with you (shift, pay per delivery and how often it is paid), shows **what was agreed**: each
  delivery is worth what was agreed when they delivered it. It is not a payment made. See `repartidor-ganancias-y-pagos.md`.
- **Deliveries** (taking or picking up something from a customer even if it is not an app order) is another section of the panel: see `panel-envios.md`.
  Your fixed drivers carry them and, if your city has it open, so do To'Latino's independent drivers.

### A cash payment that came in late
A driver with no signal marks that they collected and, when it arrives, the order already belongs to someone else, is closed or was cancelled. You get a notice and the order waits: it is not assigned or charged until someone decides. It shows in **Today**, **Delivery** and on the order.

| Choice | What it does |
|---|---|
| **Collected** | Closes the order (if still open) and puts the cash on whoever collected. If their cash was already recorded, it corrects it: nothing is added. |
| **Did not collect** | With a reason the driver sees. The order carries on. |
| **Set aside** | With a reason. The order does not change. |

- The owner or someone with **Payouts** decides; never the driver themselves. With alcohol and no ID check, or if the driver disagrees, the To'Latino team decides.
- **To give back**: if the customer paid twice or the order was not delivered, give it back in person and tap **I gave back**.
- **In the cash count**: a decision counts on the day it is made. When your driver hands it in, tap **I received it**. If the amount is corrected later, what is left to hand in and to give back follows the last decision, minus what you already marked; if you marked too much, it says so and you sort it out with that person.
- **Before taking a cash order away** from someone who is not answering, call them: they may already have collected.
- If nobody decides: we remind you after 2 hours and after 24 hours the To'Latino team sees it.
