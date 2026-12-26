# To'Latino Repartidor · Driver app

_Pantallas: `/repartidor` (Inicio · Pedidos · Ganancias · Perfil y el detalle de cada entrega), Panel › Entrega › Tus repartidores y el cuadre de
efectivo, y el detalle del pedido en el panel («¿Quién lo lleva?»). Repartidores del propio negocio (fijos) y repartidores independientes de To'Latino. Versión: 24 dic 2026. Audiencia: vecino. Tema: pedidos._

## Qué hace
- **El negocio** (Entrega, con «Mi equipo») toca **Invitar repartidor**: nombre y teléfono → To'Latino crea un **código de
  6 letras y números** (vence en 7 días). Se lo da a su repartidor.
- **El repartidor** abre `tolatino.com/repartidor`, entra con **ese mismo teléfono**, escribe el código y elige cómo
  reparte (a pie, bici, moto, auto, camioneta). Desde Inicio toca **Conectarme**.
- **El negocio** acepta un delivery y en el detalle del pedido elige **¿Quién lo lleva?** → Asignar. Al repartidor le llega
  «Tienes una entrega».
- **El repartidor** abre la entrega: dirección (Abrir mapa, Llamar), cómo entregar, lo que lleva, cuánto cobrar, y un
  botón grande por paso: **Recogí, voy en camino** → **Llegué** → (**Cobrar $X** → **Cobré $X · Entregado**) o
  **Entregado** si ya está pagado. El cliente ve cada paso («Juan llegó con tu pedido») y recibe el aviso.
- **Reportar un problema**: el cliente no responde, dirección mal, el negocio se tarda, incompleto, accidente u otro; le
  llega al negocio.
- **Ganancias**: si eres **fijo** de un negocio, el negocio te paga directo, fuera de la app: Ganancias cuenta tus entregas y propinas y te enseña lo
  **acordado** con tu negocio (no es un pago hecho). Si eres **independiente**, es tu saldo, tus movimientos y **Cobrar ahora**. Mira
  `repartidor-ganancias-y-pagos.md`.
- **Perfil**: **Dónde trabajo** (tus negocios y las **invitaciones con términos**: turno, pago por entrega y cada cuánto, que aceptas o rechazas),
  **Documentos** y **Cobros** (estos dos, solo si eres independiente). Mira `repartidor-cuenta.md`.
- **Cuadre de efectivo**: en Entrega, «Efectivo de hoy» por repartidor: lo que cada quien le entrega al negocio, ya sin su propina. Si a un pedido le faltó dinero, sale «FALTARON $X».

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Otra persona usa el código | No sirve: el código es solo para el teléfono invitado. |
| Muchos intentos con códigos malos | Se frena una hora. |
| El código venció | Pídele al negocio uno nuevo (Cancelar y volver a invitar). |
| Sin señal | El paso se guarda en el teléfono y se envía solo al volver la señal; no se repite. |
| Cobro en efectivo | Antes de marcar entregado, la pantalla separa «Entrega al negocio» y «Tu propina»: la propina te la quedas en el momento. Queda en el cuadre. |
| Te dieron menos o más que el total | Toca «Me dieron otra cantidad» y escríbela. Si es menos, lo que falta sale primero de tu propina; si no alcanza, el negocio ve cuánto le faltó. Si es más, lo de más es propina. |
| Pagado con tarjeta | No se cobra nada: dice «Pagado con tarjeta». |
| Con tarjeta y todavía sin cobrar | Dice «Con tarjeta: el cobro sigue pendiente». No le cobres tú: lo ve el negocio. |
| El pago no está confirmado y estás en el local | Dice que no te lo lleves todavía y «Recogí» espera. El negocio ya lo sabe: pregúntale si esperas. Si el cliente paga con otra tarjeta, puedes salir; si se paga en efectivo, aquí ves cuánto cobrar. |
| Vas por un pedido y se cancela porque no se pudo confirmar el pago | Deja de salir en tu app, y en ella y en el aviso lees «Se canceló el pedido… Ya no hay que entregarlo. Tu pago lo ves con el negocio». A ti te paga el negocio con el que trabajas: pregúntale a él por ese viaje. |
| El negocio quita al repartidor | Lo que tenía asignado queda sin repartidor para dárselo a otro. |
| El negocio cambia de repartidor antes de recogerlo | Pasa directo a la otra persona. Lo saben el cliente, quien lo llevaba y quien lo lleva. |
| Ya lo recogiste y no puedes seguir | El negocio se lo pasa a otra persona. Mira «Pasar un pedido que ya salió». |
| El repartidor sale del equipo | No puede si tiene entregas activas. |
| El negocio entrega con una app externa | No hay despacho: se pega el enlace de seguimiento. |

## Pasar un pedido que ya salió
Cuando el pedido ya se recogió, no cambia de repartidor con un toque: alguien lo tiene en la mano.
1. **El negocio** abre el pedido, toca **Pasar a otro repartidor** y elige quién lo recibe, por qué y **dónde se encuentran**.
2. **Quien lo lleva** recibe el aviso: a quién dárselo y dónde. El pedido **sigue siendo suyo** hasta que la otra persona confirme.
3. **Quien lo recibe** ve **Te pasan un pedido** en Inicio y, cuando lo tiene en la mano, toca **Ya lo tengo**. Ahí cambia de repartidor y el cliente lo sabe.

| Caso | Qué pasa |
|---|---|
| Quien lo recibe toca **No puedo**, o no contesta en 30 minutos | El pedido sigue con el primero y el negocio lo sabe. Puede pedírselo a otra persona. |
| Quien lo llevaba lo entrega antes | El cambio se cancela solo y se le avisa a quien esperaba. |
| La otra persona ya lleva un viaje | No se le puede pasar hasta que termine. |
| Lleva alcohol | Solo a alguien con su constancia RAMP vigente, que revisa la identificación al entregar. |
| Se cobra en efectivo | Cobra quien lo entrega, y ahí sale en su cuadre. |
| La propina y el pago por la entrega | Son de quien la termina. Si quieres reconocerle algo al primero, acuérdalo con tu equipo. |

Funciona igual en los pedidos de comida, los encargos con entrega y los del mercado.

## Si nadie abre
En un pedido de comida o del mercado de tu negocio, después de tocar **Llegué** sale **Nadie abre**. La pantalla te enseña lo que falta:
1. **Esperar 5 minutos** desde que tocaste **Llegué** (sale la cuenta).
2. **Llamar 2 veces al cliente** desde la app, después de llegar. Cuenta la que contestan (también el buzón) o la que suena al menos **20 segundos**,
   con al menos **1 minuto** entre una y otra. Si una no cuenta, la pantalla te dice por qué: «Sonó muy poco: llama otra vez».
3. **Una foto de la puerta.** Solo la ven el cliente, el negocio y To'Latino. No es una prueba de entrega.

Con las tres, toca **Avisar al negocio: nadie abre**. **Avisar no cierra el pedido ni mueve dinero:** lo cierra el negocio desde su panel. Si te abren
después de avisar, entrégalo como siempre.

| Caso | Qué pasa |
|---|---|
| Falta una de las tres | El botón no se enciende y dice cuál falta. |
| Tu app no te deja llamar a ese cliente | «Nadie abre» no se puede completar: usa **Reportar un problema**. El negocio puede cerrarlo como «No pudimos llevarlo». |
| El negocio lo cierra sin entregar y ya lo llevabas | Te avisamos: **devuélvelo al local**. |
| Se dañó o tuviste un accidente | **Reportar un problema**. No hace falta esperar ni llamar. |
| Lleva alcohol | No sale «Nadie abre»: sigue la revisión de la identificación. |
| El pedido pasó de otro repartidor a ti | Cuenta lo que hiciste tú, no lo que hizo el otro. |
| El negocio o To'Latino lo cierra o lo cancela | Deja de salir en tu app y te llega «Pedido cancelado». |

**¿Puedo cerrarlo yo?** No. Tú avisas y dejas las pruebas; el negocio decide.
**¿Qué hago con lo que llevo?** Llévalo de vuelta o haz lo que te diga el negocio.

## Encargos con fecha
Un encargo (pastel, charola) sale **el día que pidió el cliente**, cuando el negocio lo marca **Listo**, y llega dentro de su franja de una hora
(la ves en **LLEGA**). Si el cliente aceptó otra hora y ya no es para hoy, la oferta, el pedido y el aviso te dicen también **qué día**. Antes de ese día no aparece ni se ofrece. Si aún no se puede recoger (no está listo, no es su día o el cobro sigue
pendiente), la app te dice por qué. Se entrega **en la mano**: escribe el código del cliente o toma la foto; no se deja en la puerta. Si nadie
abre, avisa como siempre y vuelve al negocio. No ves lo que el cliente pidió personalizado.

## Preguntas frecuentes
**¿Necesito otra cuenta?** No: la misma cuenta de To'Latino; una persona puede ser cliente, negocio y repartidor.
**¿To'Latino me paga?** Si repartes para un negocio (fijo), te paga el negocio, fuera de la app, y To'Latino no cobra comisión por el efectivo. Si repartes como independiente, te paga To'Latino: tu saldo está en Ganancias.

## Repartir como independiente
Además de repartir para un negocio, puedes repartir **por tu cuenta** para To'Latino: Mandaos (de una persona a otra) y Envíos de negocios, con ofertas que
ves **antes** de aceptar. Se pide licencia, seguro, registro del vehículo, una verificación de antecedentes y una cuenta de pagos. Mira
`repartidor-independiente.md`, `repartidor-documentos.md`, `repartidor-turno-y-ofertas.md` y `repartidor-ganancias-y-pagos.md`. Las llamadas con esas
personas pasan por un número de To'Latino, sin que nadie vea el número del otro (`llamar-sin-ver-el-numero.md`).

**¿Puedo ser fijo de un negocio e independiente a la vez?** Sí: cada lugar aparece en Perfil › Dónde trabajo y en Inicio eliges de dónde recibir.

## Ofertas solas y pedidos programados
Si el negocio tiene **Ofrecer solo**, los deliveries aceptados te llegan como **oferta** sin que nadie la mande (si estás en
línea): la aceptas antes de que venza o la rechazas. Un pedido **programado** te llega como oferta cerca de su hora y, si ya es
tuyo, te llega el recordatorio «El pedido es para las …».

**¿Por qué me llegan ofertas sin que el negocio me escriba?** Porque el negocio encendió «Ofrecer solo». Si no estás en línea, no te llegan.

## Pedidos del mercado
También llevas los **envíos del mercado** (pedidos M-…) si repartes para un mercado:
- Te llegan como oferta o asignados **cuando el mercado ya lo pesó y lo marcó listo**. La oferta dice «te ofrece un pedido del mercado», a dónde
  va y cuántos artículos llevas. **Ya está pagado con tarjeta: no cobras nada.**
- Lo que llevas sale con su peso real («2.82 lb Pierna de cerdo»).
- Los pasos son los mismos (Voy por el pedido · Recogí · Llegué · Entregado) y el código de recogida si el mercado lo pide.
- **La prueba es obligatoria**: la foto de la entrega o el código que te dice el cliente. Al tocar «Entregado», el mercado cobra lo real.

**¿Por qué no puedo tocar «Recogí» todavía?** El mercado todavía no lo marca listo: espera a que te lo den.

## Cobraste sin señal y el pedido cambió
Nada de lo que marques sin señal se pierde. Si cuando sube el pedido ya no es tuyo, ya lo cerraron o se canceló, ves **Lo guardamos: lo aclara el negocio**. Cuando alguien decide, sale en Inicio qué pasó.

| Caso | Qué ves y qué haces |
|---|---|
| Te quitan o cancelan un pedido | La pantalla lo dice y deja de pedirte pasos. Si ya lo habías cobrado, toca **Ya lo había cobrado** y escribe cuánto. |
| Dicen que no cobraste | Ves el motivo. Si ya se había decidido otro monto de ese pedido, el nuevo no cuenta y sigue el de antes: ves cuánto es. Toca **No estoy de acuerdo** (una vez): lo revisa el equipo de To'Latino. |
| Un cobro que no se pudo enviar | Sale en rojo y no se envía solo. Apúntalo, habla con el negocio y, si quieres, **Quitar del teléfono**. |
| Sale «No cobres» | Otra persona ya marcó el cobro de ese pedido. No le cobres otra vez al cliente. Si ya te pagó, toca **Ya me pagaron a mí** y escribe cuánto: te dice lo que se debía cobrar y no deja pasar de ahí. |

## English

### What it does
- **The business** (Delivery, with "My team") taps **Invite a driver**: name and phone → To'Latino creates a **6-character code of letters and
  numbers** (it expires in 7 days). They give it to their driver.
- **The driver** opens `tolatino.com/repartidor`, signs in with **that same phone**, enters the code and picks how they deliver (on foot, bike,
  motorcycle, car, van). From Home they tap **Go online**.
- **The business** accepts a delivery and in the order detail picks **Who delivers it?** → Assign. The driver gets "You have a delivery."
- **The driver** opens the delivery: address (Open map, Call), how to hand it over, what they are carrying, how much to collect, and one big
  button per step: **Picked up, on my way** → **I'm here** → (**Collect $X** → **Collected $X · Delivered**) or **Delivered** if it is already paid.
  The customer sees each step ("Juan arrived with your order") and gets the notice.
- **Report a problem**: the customer does not answer, wrong address, the business is slow, incomplete order, accident or other; it goes to the
  business.
- **Earnings**: if you are **fixed** at a business, the business pays you directly, outside the app: Earnings counts your deliveries and tips and shows
  what was **agreed** with your business (it is not a payment made). If you are **independent**, it is your balance, your activity and **Cash out now**.
  See `repartidor-ganancias-y-pagos.md`.
- **Profile**: **Where I work** (your businesses and the **offers with terms**: shift, pay per delivery and how often, which you accept or reject),
  **Documents** and **Payouts** (these two only if you are independent). See `repartidor-cuenta.md`.
- **Cash reconciliation**: in Delivery, "Today's cash" per driver: what each one hands to the business, without their tip. If an order came up short, it shows "$X SHORT".

### What happens in each case
| Case | What happens |
|---|---|
| Another person uses the code | It does not work: the code is only for the invited phone. |
| Many attempts with wrong codes | It is stopped for an hour. |
| The code expired | Ask the business for a new one (Cancel and invite again). |
| No signal | The step is saved on the phone and sent by itself when the signal returns; it is not repeated. |
| Cash payment | Before marking delivered, the screen separates "Hand to the business" and "Your tip": you keep the tip on the spot. It goes into the reconciliation. |
| You were given less or more than the total | Tap "I was given another amount" and type it. If it is less, what is missing comes out of your tip first; if that is not enough, the business sees how much it is short. If it is more, the extra is your tip. |
| Paid by card | Nothing is collected: it says "Paid by card." |
| By card and not charged yet | It says "By card: the charge is still pending." Do not collect it: the business handles it. |
| The payment is not confirmed and you are at the store | It says not to take it yet and “Picked up” waits. The business already knows: ask them whether to wait. If the client pays with another card, you can go; if it is paid in cash, you see how much to collect here. |
| You are on your way to an order and it is cancelled because the payment could not be confirmed | It leaves your app, and there and in the notice you read “Order… was canceled. You don't need to deliver it. Your pay is between you and the business.” The business you work with pays you: ask them about that trip. |
| The business removes the driver | What was assigned to them is left with no driver so it can be given to someone else. |
| The business changes drivers before pickup | It goes straight to the other person. The customer, the previous driver and the new one are told. |
| You already picked it up and cannot continue | The business hands it to someone else. See “Passing an order that already left”. |
| The driver leaves the team | They cannot if they have active deliveries. |
| The business delivers with an outside app | There is no dispatch: the tracking link is pasted. |

### Passing an order that already left
When the order has been picked up, it does not change drivers with one tap: someone has it in their hands.
1. **The business** opens the order, taps **Hand to another driver** and picks who takes it, why, and **where they meet**.
2. **Whoever has it** gets the notice: who to give it to and where. The order **is still theirs** until the other person confirms.
3. **Whoever takes it** sees **An order is being handed to you** on Home and, once it is in their hands, taps **I have it**. That is when the driver changes and the customer is told.

| Case | What happens |
|---|---|
| The person taking it taps **I can't**, or does not answer in 30 minutes | The order stays with the first driver and the business is told. It can ask someone else. |
| The first driver delivers it before that | The handover is cancelled on its own and the person waiting is told. |
| The other person is already on a trip | It cannot be handed to them until they finish. |
| It has alcohol | Only to someone with a current RAMP certificate, who checks the ID at delivery. |
| It is paid in cash | Whoever delivers it collects, and it shows in their cash report. |
| The tip and the pay for the delivery | They belong to whoever finishes it. If you want to recognize the first driver, agree on it with your team. |

It works the same for food orders, special orders with delivery and market orders.

### If no one answers
On a food or market order from your business, after you tap **I'm here** you see **No one answers**. The screen shows what is missing:
1. **Wait 5 minutes** from when you tapped **I'm here** (you see the countdown).
2. **Call the customer 2 times** from the app, after arriving. A call counts if it is answered (voicemail too) or rings for at least
   **20 seconds**, with at least **1 minute** between calls. If one does not count, the screen tells you why, for example: "It barely rang: call again".
3. **A photo of the door.** Only the customer, the business and To'Latino see it. It is not proof of delivery.

With all three, tap **Tell the business: no one answers**. **Telling them does not close the order or move money:** the business closes it from its
dashboard. If someone answers afterwards, deliver it as usual.

| Case | What happens |
|---|---|
| One of the three is missing | The button stays off and says which one. |
| Your app does not let you call that customer | "No one answers" cannot be completed: use **Report a problem**. The business can close it as "We could not deliver it". |
| The business closes it undelivered and you already had it | We tell you: **take it back to the store**. |
| It was damaged or you had an accident | **Report a problem**. No need to wait or call. |
| It has alcohol | "No one answers" does not show: the ID check applies. |
| The order moved from another driver to you | What you did counts, not what the other driver did. |
| The business or To'Latino closes or cancels it | It leaves your app and you get "Order cancelled". |

**Can I close it myself?** No. You report it and leave the evidence; the business decides.
**What do I do with what I am carrying?** Take it back or do what the business tells you.

### Special orders by date
A special order (cake, tray) goes out **on the day the client picked**, once the business marks it **Ready**, and arrives within its one-hour window
(shown under **ARRIVES**). If the client accepted another time and it is no longer for today, the offer, the order and the alert also tell you **which day**. Before that day it does not show and is not offered. If it cannot be picked up yet (not ready, not its day, or the charge
is still pending), the app tells you why. It is **handed over in person**: enter the client's code or take the photo; never leave it at the door. If
nobody opens, report it as usual and return to the business. You do not see what the client personalized.

### FAQ
**Do I need another account?** No: the same To'Latino account; one person can be a customer, a business and a driver.
**Does To'Latino pay me?** If you deliver for a business (fixed), the business pays you, outside the app, and To'Latino charges no commission on cash. If you deliver as an independent, To'Latino pays you: your balance is in Earnings.

### Delivering as an independent
Besides delivering for a business, you can deliver **on your own** for To'Latino: Mandaos (person to person) and business Deliveries, with offers you
see **before** accepting. A license, insurance, vehicle registration, a background check and a payout account are asked for. See
`repartidor-independiente.md`, `repartidor-documentos.md`, `repartidor-turno-y-ofertas.md` and `repartidor-ganancias-y-pagos.md`. Calls with those
people go through a To'Latino number, without anyone seeing the other's number (`llamar-sin-ver-el-numero.md`).

**Can I be a business's fixed driver and an independent at once?** Yes: each place shows in Profile › Where I work and on Home you choose where to receive from.

### Automatic offers and scheduled orders
If the business has **Offer automatically**, accepted deliveries reach you as an **offer** without anyone sending it (if you are online): you
accept it before it expires or you decline it. A **scheduled** order reaches you as an offer close to its time and, if it is already yours, you
get the reminder "The order is for …".

**Why do I get offers without the business writing to me?** Because the business turned on "Offer automatically." If you are not online, they
do not reach you.

### Market orders
You also carry **market deliveries** (M-… orders) if you deliver for a market:
- They reach you as an offer or assigned **once the market has weighed it and marked it ready**. The offer says "offers you a market order", where
  it goes and how many items you carry. **It is already paid by card: you collect nothing.**
- What you carry shows its real weight ("2.82 lb Pork leg").
- The steps are the same (Heading to pick up · Picked up · I'm here · Delivered) and the pickup code if the market asks for it.
- **Proof is required**: the delivery photo or the code the customer tells you. When you tap "Delivered", the market charges the real total.

**Why can't I tap "Picked up" yet?** The market has not marked it ready yet: wait until they hand it to you.

### You collected with no signal and the order changed
Nothing you mark offline is lost. If by the time it is sent the order is no longer yours, was closed or cancelled, you see **We saved it: the business will sort it out**. When someone decides, Home shows what happened.

| Case | What you see and do |
|---|---|
| An order is taken from you or cancelled | The screen says so and stops asking for steps. If you had already collected, tap **I had already collected it** and type how much. |
| They say you did not collect | You see the reason. If another amount for that order had already been decided, the new one does not count and the earlier one stands: you see how much it is. Tap **I disagree** (once): the To'Latino team reviews it. |
| A payment that could not be sent | It shows in red and does not send on its own. Write it down, talk to the business and, if you want, **Remove from this phone**. |
| It says "Do not collect" | Someone else already marked that order as paid. Do not charge the customer again. If they already paid you, tap **They already paid me** and type how much: it shows what was due and does not go past it. |
