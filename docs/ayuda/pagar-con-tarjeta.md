# Pagar con tarjeta · Paying by card

_Pantallas: Finalizar pedido (APP-NEG-CHECKOUT · PAGO y la hoja «Método de pago»), la página del pedido, Panel › Cobros (DASH-COBROS), Panel › Lo que
vendes › Pedidos (Tarjeta en la app), el detalle del pedido en el panel («Devolver dinero») y Super Admin › Transacciones, la hoja «Tu banco pide confirmar» (3-D Secure) y Mi cuenta › Ajustes › Pagos. Versión: 23 dic 2026.
Audiencia: vecino. Tema: pedidos._

## Qué hace
- **El cliente** elige **Tarjeta** o **Pagas en el local / Efectivo al recibir**. Con tarjeta elige una guardada o agrega
  una (número, vence, CVC, código postal, nombre; «Guardar para la próxima»). To'Latino nunca ve el número completo: lo
  toma Stripe; solo guardamos la marca y los últimos 4.
- **La hoja «Agregar tarjeta»** (abajo en el teléfono, ventana al centro en la computadora): cada dato en su campo con su etiqueta.
  El número, la fecha y el CVC van en los campos seguros de Stripe; el código postal y el nombre los pide la hoja y viajan con la
  tarjeta a Stripe. La marca (VISA, MC, AMEX, DISC) sale al escribir el número. Si algo está mal, el aviso sale debajo de ese campo,
  y el botón dice exactamente qué falta («Falta: el número», «la fecha», «CVC», «el código postal», «el nombre») hasta que todo
  está listo («Usar esta tarjeta»). Arriba, una frase dice para qué es la tarjeta (por ejemplo, el depósito que se retiene hoy).
- Al enviar, **se retiene el total** en la tarjeta (en el mercado, el estimado más un 10 % de lo que va por peso). **Se cobra
  cuando el negocio acepta** (en el mercado, se cobra lo real cuando apruebas el peso o al entregar o recoger, y se libera el
  resto); si no lo acepta a tiempo (en comida, 10 minutos con el local abierto; en el mercado, 10 minutos; un encargo para otro día tiene su propio plazo), lo rechaza o
  el cliente lo cancela antes, **se libera completo**. En comida, si el negocio acepta pedidos al instante, se cobra al enviar.
  El pedido muestra RETENIDO, PAGADO, LIBERADO o DEVUELTO.
- **El negocio** conecta su cuenta de cobro en **Cobros › Conectar con Stripe** (tus datos, datos fiscales, tu banco,
  verificación: todo en la página de Stripe). Con la cuenta lista enciende **Tarjeta en la app** en Pedidos. En Cobros ve
  lo de la semana (cobrado, comisión, devuelto, **te llega el martes**) y cada cobro.
- **Comisión:** en pedidos pagados con tarjeta, To'Latino se queda con el **10 % del subtotal**; el envío y la propina van
  completos al negocio cuando entrega su propio equipo (si lleva el pedido DoorDash, el viaje y la propina se descuentan; con un
  repartidor de To'Latino la propina es para él y, si el negocio cubre parte del viaje, esa parte se descuenta); el cargo de la
  tarjeta sale de esa comisión. En efectivo o en el local, nada.
- **Devolver dinero:** el dueño, desde el pedido (total o parcial, con motivo); To'Latino, desde Transacciones. La
  comisión baja en proporción. El cliente recibe el aviso; llega a su tarjeta en 3 a 5 días hábiles.

- **Boletos de eventos:** el cobro se **autoriza y se captura al pagar** (no espera al negocio) y queda en To'Latino; al organizador se le
  transfiere después de la fecha, neto de la comisión de boletos (5 % + $1 por boleto, de Planes › Comisiones). El precio que ve el cliente ya
  incluye los cargos. Si la captura falla, los boletos se anulan y la autorización se libera. Ver `comprar-boletos`.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| El banco rechaza la tarjeta | «Tu banco la rechazó. Prueba con otra tarjeta.» No se crea el pedido. |
| Sin fondos / vencida / código mal | El mensaje lo dice; no hay pedido ni cargo. |
| El banco pide verificación extra (3-D Secure) | Se abre la hoja **«Tu banco pide confirmar»**: toca **Confirmar con mi banco** y confirma en la ventana de tu banco (aquí mismo; To'Latino no ve lo que escribes). Después el pedido sale solo, con la misma retención: nunca se cobra dos veces. Si cierras sin confirmar, no hay pedido y lo retenido se suelta solo. Vale para **todo lo que pagas con tarjeta en la app**: pedidos, el mercado (también el OK por más), los apartados y envíos de las tiendas, el plan de apartado, los boletos, el depósito de una cita o una visita (taller y hogar), la fecha de la fiesta, la mesa de Noche, el viaje, la matrícula de una inscripción, el evento privado, la mudanza y el estimado (y «algo más») del taller o del hogar. La **renta de herramienta** se cobra al recogerla, sin que estés en la app: si tu banco pide confirmar el depósito o el cobro de la renta, te llega el aviso con el enlace a esta misma hoja (ver Renta de herramienta). |
| El banco pide confirmar al renovar algo que no ves en la app (Pro, la renta de herramientas al recogerla) | Pro: te llega el aviso con el enlace a la hoja. La renta: el depósito y la renta se cobran al recogerla, sin ti en la app; si tu banco pide confirmar alguno de los dos, te llega el aviso con el enlace a la hoja (el depósito sigue retenido mientras confirmas la renta). Si no lo confirmas, no se cobra nada y te pedimos cambiar la tarjeta. |
| Tu banco no confirma (o cierras sin confirmar) | No hay pedido ni cobro: prueba con otra tarjeta. |
| Se envía dos veces el mismo pedido (doble toque) | Una sola retención: cada intento tiene su clave. |
| Se fue la señal al enviar, cerraste la app o la abriste en otro teléfono | Al volver, si sí quedó hecho, sale **«Ya lo pediste»** con su número: **Ver lo que pediste** te lleva ahí y **Hacer otro** empieza uno nuevo. Nunca se cobra otra vez sin que lo pidas. Vale para pedidos, mercado, apartados, rentas, planes, Mandao, viajes, fiestas, citas, noches, eventos privados e inscripciones. |
| El banco rechaza una tarjeta que acabas de guardar | Sigue en tu lista, pero no queda elegida para la próxima vez hasta que pague algo. La puedes quitar en Mi cuenta. |
| Cambias de tarjeta después de un rechazo | Es un intento nuevo con la otra tarjeta, sin salir de la pantalla. |
| Vuelves a probar con la misma tarjeta (ya tiene fondos, o la activaste) | También es un intento nuevo: se le vuelve a preguntar a tu banco. |
| Confirmaste con tu banco y, antes de terminar, cambiaste de tarjeta o cambió el monto | Lo que confirmaste primero se suelta y tu banco puede pedirte confirmar el nuevo. Solo queda retenido el monto que ves. |
| Tu banco no contestó y pagas con otra tarjeta | Primero se averigua qué pasó con la primera: si quedó retenida, se libera antes de usar la otra. Si todavía no se sabe, la pantalla lo dice y te pide esperar un par de minutos. No se te cobra dos veces. |
| Quitaste la tarjeta en otra pantalla y la de pago seguía abierta | «Esa tarjeta ya no está guardada: elige otra.» No se cobra ni se retiene nada, y lo que tenías apartado sigue igual. |
| Un plan, una renta o algo que se repite tiene una tarjeta que ya quitaste | No se cobra: sigue el mismo camino que una tarjeta rechazada y te pedimos poner otra. |
| Pagas boletos con otra tarjeta guardada | Esa queda como tu predeterminada. |
| El negocio no tiene cuenta de cobro o la apagó | No sale «Tarjeta»: solo pago en el local. |
| Stripe pide un dato más al negocio | Cobros dice «Stripe necesita un dato más» con «Completar en Stripe». |
| To'Latino retiene los pagos al negocio | Cobros lo dice con el motivo; no se pierde nada. |
| Devolución mayor a lo que queda | No deja: «Puedes devolver hasta $X». |
| Stripe no contesta al devolver | La devolución queda **en camino** y se termina sola en unos minutos con la misma llave (nunca sale dos veces): «Stripe no contestó… no la repitas». Si Stripe dice que no, queda fallida y se puede intentar otra vez. |
| Vuelves a abrir la hoja de devolver y la última sí había salido | El primer toque te lo dice con su hora y no devuelve nada; si quieres devolver otra parte, toca otra vez. |
| Otra devolución de ese cobro va en camino | Espera a que termine: «Hay una devolución de $X en camino para este cobro». |
| El pago seguro se está cargando | La hoja dice «Cargando el pago seguro…» y el botón queda apagado hasta que los campos están listos. |
| El pago seguro no carga (sin conexión, o tarda más de 10 segundos) | «No se pudo cargar el pago seguro. Revisa tu conexión y vuelve a intentarlo.» con **Reintentar**. Nunca queda una caja vacía sin explicación. |
| El pago con tarjeta no está disponible (falta configurarlo) | «El pago con tarjeta no está disponible en este momento.» con **Reintentar**; no se puede agregar la tarjeta. |

## Preguntas frecuentes
**¿Por qué me aparece un cargo si el pedido no se dio?** Es una retención, no un cobro: se libera completa y tu banco la
quita en 1 a 5 días.
**¿Dónde veo mis tarjetas?** En la hoja «Método de pago» al pagar y en **Mi cuenta › Ajustes › Pagos**; la última que pagó queda como predeterminada.
**¿Cómo quito una tarjeta?** En **Mi cuenta › Ajustes › Pagos**, toca **Quitar** y confirma. Deja de salir al pagar; lo que ya pagaste no cambia y las
devoluciones siguen llegando a esa tarjeta. Si todavía paga algo, la hoja te lo dice y te deja usar otra en su lugar.
**¿Por qué no me deja quitar una tarjeta?** Porque algo que sigue en pie se paga con ella: el Pro de tu negocio, un plan del hogar, una renta, un
patrocinio que se renueva o un Mandao de cada semana. La hoja dice cada cosa, con su enlace. Toca **Usar otra tarjeta** y elige una guardada o agrega
otra: todo pasa a esa y la primera se quita. Ese día no se cobra nada. Lo que está en curso (un Mandao en camino, dinero retenido o un cobro que espera
a tu banco) no se puede cambiar: la tarjeta se podrá quitar cuando termine.
**Pago el Pro de un negocio al que ya no entro, ¿cómo lo dejo?** En la misma hoja, toca **Dejar de pagarlo**. Lo ya pagado sigue hasta su fecha y
avisamos al negocio. Un patrocinio también se suelta con **Apagar la renovación**, y un Mandao de cada semana con **Terminar la repetición**.
**¿Cuándo le llega el dinero al negocio?** Cada martes, lo cobrado de lunes a domingo.
**¿Por qué mi banco me pidió confirmar al pagar el depósito de mi cita?** Algunos bancos piden confirmar cualquier pago en línea (3-D Secure). Confírmalo en la hoja y la cita sale con ese mismo depósito; si no lo confirmas, no hay cita ni cobro.

## Pruebas (equipo)
<!-- solo-equipo -->
| Caso | Qué pasa |
|---|---|
| Sandbox con las llaves de prueba de Stripe | La hoja lo dice: «Sandbox de Stripe: usa 4242 4242 4242 4242, una fecha futura y cualquier CVC. No se cobra nada real.» |
| Sandbox (pruebas) | Todo corre contra el simulador de To'Latino: 4242 4242 4242 4242 aprueba, 4000 0000 0000 0002 rechaza, 4000 0000 0000 9995 sin fondos, 4000 0027 6000 3184 pide confirmar (el «banco» de pruebas contesta en la hoja). Nada real se cobra. |

## English

### What it does
- **The customer** picks **Card** or **Pay at the store / Cash on delivery**. With a card they pick a saved one or add one (number, expiry, CVC,
  ZIP code, name; «Save for next time»). To'Latino never sees the full number: Stripe takes it; we only keep the brand and the last 4 digits.
- **The «Add a card» sheet** (at the bottom on a phone, a centered window on a computer): each detail in its own labeled field. The number,
  expiry and CVC go in Stripe's secure fields; the sheet asks for the ZIP code and the name, and they travel with the card to Stripe. The brand
  (VISA, MC, AMEX, DISC) shows as you type the number. If something is wrong, the message shows under that field, and the button says exactly
  what is missing («Missing: number», «expiry», «CVC», «ZIP code», «name») until everything is ready («Use this card»). At the top, a sentence
  says what the card is for (for example, the deposit that is held today).
- When you send, **the total is held** on the card (at a market, the estimate plus 10% of what is sold by weight). **It is
  charged when the business accepts** (at a market, the real amount is charged when you approve the weight or on delivery or
  pickup, and the rest is released); if the business doesn't accept it in time (for food, 10 minutes with the store open; at a market, 10 minutes; a special order for
  another day has its own deadline), declines it, or the customer cancels before, **it is released in full**. For food, if the
  business accepts orders instantly, it is charged on send. The order shows HELD, PAID, RELEASED or REFUNDED.
- **The business** connects its payout account in **Payouts › Connect with Stripe** (your details, tax information, your bank, verification: all
  on Stripe's page). With the account ready, turn on **Card in the app** in Orders. In Payouts you see the week's numbers (charged, fee,
  refunded, **you get it on Tuesday**) and each charge.
- **Fee:** on orders paid by card, To'Latino keeps **10 % of the subtotal**; delivery and tip go in full to the
  business when its own team delivers (if DoorDash carries the order, the trip and the tip are deducted; with a To'Latino driver
  the tip is the driver's and, if the business covers part of the trip, that part is deducted); the card's processing charge
  comes out of that fee. On cash or in-store payments, nothing.
- **Refunds:** the owner, from the order (full or partial, with a reason); To'Latino, from Transactions. The fee goes down in proportion. The
  customer gets the notice; it reaches their card in 3 to 5 business days.

- **Event tickets:** the charge is **authorized and captured at payment** (it doesn't wait for the business) and stays with To'Latino; the
  organizer is transferred the money after the date, net of the ticket fee (5 % + $1 per ticket, from Plans › Fees). The price the customer sees
  already includes the charges. If the capture fails, the tickets are voided and the authorization is released. See `comprar-boletos`.

### What happens in each case
| Case | What happens |
|---|---|
| The bank declines the card | «Your bank declined it. Try another card.» No order is created. |
| Insufficient funds / expired / wrong code | The message says so; there is no order and no charge. |
| The bank asks for extra verification (3D Secure) | The **«Your bank asks you to confirm»** sheet opens: tap **Confirm with my bank** and confirm in your bank's window (right here; To'Latino doesn't see what you type). Afterward the order goes through on its own, with the same hold: you are never charged twice. If you close without confirming, there is no order and what was held is released by itself. It applies to **everything you pay by card in the app**: orders, the market (also the OK for more), store holds and shipments, the layaway plan, tickets, the deposit for a booking or a visit (shop and home), the party date, the Noche table, the trip, an enrollment fee, the private event, the move and the estimate (and «something else») from the shop or the home service. A **tool rental** is charged when you pick it up, without you in the app: if your bank asks you to confirm the deposit, you get the notice with the link to this same sheet (see Tool rental). |
| The bank asks to confirm when renewing something you don't see in the app (Pro, tool rental at pickup) | Pro: you get the notice with the link to the sheet. The rental: the deposit and the rent are charged at pickup, without you in the app; if your bank asks to confirm either one, you get the notice with the link to the sheet (the deposit stays held while you confirm the rent). If you do not confirm it, nothing is charged and we ask you to change the card. |
| Your bank doesn't confirm (or you close without confirming) | There is no order and no charge: try another card. |
| You pay for tickets with another saved card | That one becomes your default. |
| The same order is sent twice (double tap) | Only one hold: each attempt has its own key. |
| The signal dropped while sending, you closed the app or opened it on another phone | When you come back, if it did go through, **«You already placed it»** shows with its number: **See what you placed** takes you there and **Make another** starts a new one. You are never charged again without asking. It covers orders, market, holds, rentals, plans, Mandao, rides, parties, appointments, nights out, private events and enrollments. |
| You removed the card on another screen while the payment screen was open | “That card is no longer saved: choose another.” Nothing is charged or held, and what you had on hold stays the same. |
| A plan, a rental or something that repeats has a card you removed | It isn’t charged: it goes the same way as a declined card and we ask you to add another. |
| The bank declines a card you just saved | It stays on your list, but it is not selected next time until it pays for something. You can remove it in My account. |
| You switch cards after a decline | It is a new attempt with the other card, without leaving the screen. |
| You try the same card again (it has funds now, or you activated it) | It is also a new attempt: your bank is asked again. |
| You confirmed with your bank and, before finishing, switched cards or the amount changed | What you confirmed first is released and your bank may ask you to confirm the new one. Only the amount you see stays on hold. |
| Your bank did not answer and you pay with another card | We first find out what happened with the first one: if it was held, it is released before using the other. If it is not known yet, the screen says so and asks you to wait a couple of minutes. You are not charged twice. |
| You removed the card on another screen while the payment screen was open | “That card is no longer saved: choose another.” Nothing is charged or held, and what you had on hold stays the same. |
| A plan, a rental or something that repeats has a card you removed | It isn’t charged: it goes the same way as a declined card and we ask you to add another. |
| You change cards after a decline | It is a new attempt with the other card. |
| The business has no payout account or turned it off | «Card» doesn't show: only in-store payment. |
| Stripe asks the business for one more piece of information | Payouts says «Stripe needs one more piece of information» with «Complete in Stripe». |
| To'Latino holds payouts to the business | Payouts says so with the reason; nothing is lost. |
| Refund larger than what remains | It doesn't allow it: «You can refund up to $X». |
| You reopen the refund sheet and the last one did go out | The first tap tells you so, with its time, and refunds nothing; to refund another part, tap again. |
| Stripe does not answer a refund | The refund stays **on its way** and finishes by itself in a few minutes with the same key (it never goes out twice): «Stripe did not answer… do not repeat it». If Stripe says no, it is marked failed and can be tried again. |
| Another refund of that charge is on its way | Wait for it to finish: «A $X refund is on its way for this charge». |
| Secure payment is loading | The sheet says «Loading secure payment…» and the button stays off until the fields are ready. |
| Secure payment does not load (no connection, or more than 10 seconds) | «Could not load secure payment. Check your connection and try again.» with **Try again**. A box is never left empty without an explanation. |
| Card payment is not available (not set up yet) | «Card payment is not available right now.» with **Try again**; the card cannot be added. |

### FAQ
**Why do I see a charge if the order didn't happen?** It is a hold, not a charge: it is released in full and your bank removes it in 1 to 5 days.
**Where do I see my cards?** In the «Payment method» sheet when you pay and in **My account › Settings › Payments**; the last one that paid stays as the default.
**How do I remove a card?** In **My account › Settings › Payments**, tap **Remove** and confirm. It stops showing when you pay; what you already paid
doesn't change and refunds keep arriving on that card. If it still pays for something, the sheet tells you and lets you use another one instead.
**Why can't I remove a card?** Because something still active is paid with it: your business's Pro, a home plan, a rental, a sponsorship that renews or a
weekly Mandao. The sheet lists each one, with its link. Tap **Use another card** and pick a saved one or add another: everything moves to that one and the
first is removed. Nothing is charged that day. What is in progress (a Mandao on its way, money on hold or a charge waiting for your bank) can't be
changed: you can remove the card once it finishes.
**I pay for the Pro of a business I no longer have access to. How do I stop?** On the same sheet, tap **Stop paying for it**. What is already paid stays
until its date and we notify the business. A sponsorship can also be let go with **Turn off renewal**, and a weekly Mandao with **End the repeat**.
**When does the money reach the business?** Every Tuesday, what was charged from Monday to Sunday.
**Why did my bank ask me to confirm when I paid my booking deposit?** Some banks ask to confirm any online payment (3D Secure). Confirm it in the
sheet and the booking goes through with that same deposit; if you don't confirm it, there is no booking and no charge.

### Testing (team)
<!-- solo-equipo -->
| Case | What happens |
|---|---|
| Sandbox with Stripe's test keys | The sheet says so: «Stripe sandbox: use 4242 4242 4242 4242, any future date and any CVC. Nothing real is charged.» |
| Sandbox (testing) | Everything runs against To'Latino's simulator: 4242 4242 4242 4242 approves, 4000 0000 0000 0002 declines, 4000 0000 0000 9995 insufficient funds, 4000 0027 6000 3184 asks to confirm (the test «bank» answers in the sheet). Nothing real is charged. |
