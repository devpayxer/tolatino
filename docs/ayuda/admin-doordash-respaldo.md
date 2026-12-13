# Super Admin › DoorDash de respaldo · Super Admin › DoorDash as backup

_Pantallas: Sistema › Flags («reparto.drive» y «reparto.drive_sin_cocinas_casa», por ciudad), Sistema › Integraciones › Proveedores (las llaves de DoorDash y «Generar la clave de los avisos»). Las pantallas de soporte de una entrega (cancelar, cerrar, crédito) llegan después. Teléfono y escritorio. Permisos: las llaves, solo un Admin; mover dinero de una entrega, el permiso de dinero y que la ciudad sea de tu rol. Versión: 11 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **DoorDash es el respaldo del repartidor del negocio, no lo reemplaza.** Primero se le ofrece el pedido al equipo del negocio. Si nadie del equipo está en línea, o nadie acepta después de los intentos, el servidor pide un repartidor a DoorDash (si el negocio lo tiene en «de respaldo»). Si el negocio lo tiene en «siempre», va a DoorDash sin ofrecerlo antes.
- **Cuándo NO va a DoorDash:** si la ciudad tiene «reparto.drive» apagado; si el negocio no tiene DoorDash; si el pedido lleva alcohol (nunca); si es una cocina de casa y la ciudad tiene «reparto.drive_sin_cocinas_casa» encendido; si ya tiene repartidor del equipo; si DoorDash no llega a esa dirección; o si cuesta más que el tope que cubre el negocio. En esos casos el pedido queda en el panel del negocio con el aviso «nadie lo tomó».
- **Un solo repartidor por pedido.** Con DoorDash en camino, la base no deja poner un repartidor del equipo, y con uno del equipo puesto no deja pedir DoorDash.
- **Una sola entrega aunque se pulse muchas veces.** Si «Mandar» llega 50 veces a la vez, sale una sola entrega y una sola cotización.
- **Los avisos de DoorDash** (llegó el repartidor, recogió, entregó, canceló) entran solo con la clave de los avisos. Un aviso repetido se anota una vez, uno viejo no hace retroceder nada y el estado siempre se vuelve a leer en DoorDash: lo que diga un aviso por sí solo no cambia nada.
- **El dinero se cierra solo:** al aceptar, se anota lo que cobra DoorDash y la propina; al entregar, se cierra la entrega y se cobra al negocio lo que le toca, por un solo camino. Si DoorDash cancela antes de recoger, se vuelve a pedir (hasta 3 intentos) o el pedido vuelve al panel.
- **Cancelar:** se puede solo antes de que DoorDash asigne un repartidor. Después, DoorDash no deja; la entrega queda marcada «a soporte» y sigue su curso.
- **Comida que no se puede entregar** se desecha (no se devuelve al negocio).
- **El mercado que DoorDash no puede entregar** vuelve a la tienda: el pedido queda «Devuelto a la tienda», se cobra lo pesado (culpa del cliente, sin devolución automática; Ayuda puede devolver), se avisa al cliente y al negocio, y la vuelta (60 % del viaje) la absorbe To'Latino los primeros 60 días desde que se encendió DoorDash en la ciudad; después va en el recobro del negocio. Si el proceso se cae a la mitad, el barrido lo termina. **Un programado** va a DoorDash 20 minutos antes de su hora (el mercado, del inicio de su franja), por cualquiera de los caminos (barrido, «Ofrecer solo», «Está listo»), con esa hora como hora de recogida.
- **El barrido** rescata lo que quedó a medias: entregas que no se aceptaron, avisos que no llegaron (vuelve a leer cada 5 minutos), cierres que faltan y altas del negocio en DoorDash.

## Cómo se usa
1. Pon las tres llaves de DoorDash en **Integraciones › Proveedores** eligiendo **¿De dónde es la llave?** (en este sandbox, la del sandbox de DoorDash).
2. Pulsa **Generar la clave de los avisos**, copia la clave que sale una sola vez y pégala en el portal de DoorDash (Webhooks › Authorization), con la dirección `/api/doordash/webhook`.
3. Pulsa **Probar** en DoorDash: tiene que decir que sirve.
4. Enciende **reparto.drive** solo en la ciudad que toca, desde **Flags**.
5. En el sandbox sin cuenta de DoorDash, el servidor usa su simulador y una entrega se mueve con «Avanzar entrega» (solo en pruebas; su botón llega con las pantallas de soporte).

## Qué pasa en cada caso
- **Nadie del equipo en línea:** sale a DoorDash sin avisar «nadie lo tomó».
- **DoorDash no llega a la dirección:** la entrega queda rechazada y el pedido va al panel con el aviso.
- **Cuesta más que el tope:** no se acepta en DoorDash; va al panel.
- **Pedido con alcohol:** nunca va a DoorDash, ni aunque alguien lo intente a mano: la base lo rechaza.
- **El negocio cancela antes del repartidor de DoorDash:** se cancela en DoorDash, se cierra la entrega y, si se cancela el pedido, el cliente recibe su dinero.
- **Cancelar con el repartidor ya asignado:** DoorDash no deja; queda «a soporte».
- **Cancelar una entrega que ya está «a soporte»:** se vuelve a pedir la cancelación a DoorDash. Solo si DoorDash la cancela queda cancelada aquí; si no, sigue «a soporte» y viva: el equipo no puede tomar el pedido ni se vuelve a mandar a DoorDash (serían dos entregas).
- **Cancelar mientras DoorDash está aceptando la entrega:** durante ese momento (alrededor de un minuto) no se cancela: dice «DoorDash está aceptando esta entrega ahora mismo» y se vuelve a intentar en un minuto. Una cotización más vieja se cancela primero en DoorDash y después aquí. Si DoorDash contesta algo que no es un «sí» claro, el servidor lee la entrega en DoorDash: solo si DoorDash no la tiene (nunca la aceptó o ya la canceló) se cancela aquí; si la tiene, queda «a soporte»; si DoorDash no contesta, dice «DoorDash no contestó» y se vuelve a intentar.
- **Una entrega que lleva más de 10 minutos pidiendo:** antes de devolver el pedido al panel, el servidor la lee en DoorDash. Si DoorDash la aceptó (la respuesta se perdió), se anota y sigue con DoorDash; si no, vuelve al panel con el aviso «Nadie tomó el pedido».
- **DoorDash no contesta (caída, sin llaves o Drive apagado):** el servidor sigue preguntando cada minuto. Si a los 30 minutos de pedirla DoorDash sigue sin contestar, la entrega pasa «a soporte» sin soltarla (DoorDash podría tenerla) y el equipo de dinero de esa ciudad recibe un aviso en el momento. Si DoorDash vuelve y dice que no la tiene, se suelta sola y el pedido va al panel; si la tiene, se anota y sale de soporte.
- **Se cambió la cuenta o la llave de DoorDash con entregas en curso:** cada entrega guarda con qué cuenta se aceptó. Si la cuenta de ahora no la encuentra, no se da por cancelada: queda «a soporte» y el equipo recibe un aviso para revisarla en la otra cuenta.
- **El negocio canceló la entrega de DoorDash sin cancelar el pedido:** el pedido no se vuelve a mandar solo a DoorDash; queda en el panel del negocio. El equipo sí puede mandarlo a mano.
- **DoorDash acepta una entrega que aquí ya se canceló:** se cancela también en DoorDash y queda anotado en el pedido. Si DoorDash ya no deja cancelarla, queda anotado, marcada «a soporte», el equipo de dinero de esa ciudad recibe un aviso en el momento (DoorDash podría entregarla y cobrarla) y el servidor vuelve a pedir la cancelación cada 5 minutos durante un día (si DoorDash ya la había cancelado, se da por resuelta).
- **Una entrega lleva más de 24 h «a soporte»:** el equipo de dinero de esa ciudad (Admin y Finanzas) recibe un aviso, una sola vez, con el número del pedido. Hay que revisarla con DoorDash antes de mover el pedido.
- **DoorDash confirma (por teléfono o su soporte) que no tiene una entrega «a soporte» y nunca la suelta:** se libera a mano con **dos firmas** (su botón llega con las pantallas de soporte). Firman dos personas distintas del equipo, cada una desde su cuenta, con el permiso de dinero y la ciudad de la entrega en su rol; ninguna puede ser el cliente del pedido ni alguien de su negocio. Cada una escribe el motivo (10 letras o más, por ejemplo con quién habló en DoorDash). La primera firma queda anotada y espera; la libera la firma de la otra persona (vale 24 h). Al liberarla, la entrega deja de contar como viva, el pedido vuelve al panel del negocio con el aviso «Nadie tomó el pedido» y el equipo del negocio ya lo puede tomar. Si DoorDash la había aceptado, se cierra como una cancelación de DoorDash antes de recoger: DoorDash no cobra nada, el cliente no recibe devolución (el pedido sigue) y al negocio no se le cobra la entrega.
- **Primera firma de una liberación:** en cuanto alguien firma, el caso aparece en **Colas › Por firmar** (una sola vez por entrega) y el equipo de dinero de la ciudad (Admin y Finanzas) recibe un aviso, una sola vez por firma (si luego otra persona pide una firma nueva sobre el mismo caso, avisa otra vez, una vez); **nunca** le llega a quien pidió la firma, ni a la clienta del pedido ni a alguien de ese negocio. El caso dice quién firmó, a quién se pidió la segunda firma, el motivo y hasta cuándo vale (24 h). **Firmar y liberar** solo lo ve la persona nombrada, con su propia sesión; las demás ven el caso sin botón. Al firmar la segunda persona el caso se cierra como «liberada», con su motivo.
- **Una firma que no se completa:** a las 24 h el caso se cierra solo como «caducada» (hay que empezar de nuevo, con otra primera firma y otro aviso); si la entrega ya salió de «a soporte» (terminó, se canceló o la recogieron), se cierra como «sin soporte». Nada se borra.
- **Liberar: cuándo no se puede:** la misma persona no firma dos veces (tampoco con otra cuenta suya); alguien de otra ciudad o sin el permiso de dinero no firma; una entrega que no está «a soporte» o que ya terminó no se libera; si el Dasher ya recogió la comida, se cierra como perdida o por culpa del cliente; y si la lectura de DoorDash todavía la muestra viva, no se libera (hay que pedir a DoorDash que la cancele: entonces se suelta sola). Pulsar otra vez después de liberada no hace nada nuevo; si el cierre de dinero quedó pendiente, solo lo completan las dos personas que firmaron (o el barrido), nunca una tercera.
- **Llaves del otro entorno:** DoorDash queda apagado y nada se firma.
- **DoorDash contesta «demasiadas»:** las llamadas esperan un minuto (y «Probar» también).

## Preguntas frecuentes
**¿El cliente ve que lo lleva DoorDash?** El pedido avanza igual («en camino», «entregado»).

**¿Qué ve DoorDash del cliente?** Solo el nombre de pila, el teléfono, la dirección, el número del pedido y cuántos artículos; nunca el apellido, el correo ni los platos.

**¿Se puede usar en producción hoy?** No: todo está apagado tras «reparto.drive» hasta que se encienda por ciudad.

**¿Por qué liberar pide dos firmas?** Porque soltar una entrega que DoorDash sí tiene manda dos repartidores al mismo pedido y DoorDash la cobraría igual. Dos personas lo confirman, y las dos quedan en la auditoría con su motivo.

## English

### What it does
- **DoorDash backs up the business's own driver; it does not replace it.** The order is offered to the business's team first. If nobody on the team is online, or nobody accepts after the tries, the server asks DoorDash for a driver (when the business has it «as backup»). If the business has it «always», it goes to DoorDash without offering it first.
- **When it does NOT go to DoorDash:** if the city has «reparto.drive» off; if the business has no DoorDash; if the order has alcohol (never); if it is a home kitchen and the city has «reparto.drive_sin_cocinas_casa» on; if it already has a team driver; if DoorDash does not reach that address; or if it costs more than the cap the business covers. In those cases the order stays in the business dashboard with the «nobody took it» notice.
- **One driver per order.** With DoorDash on the way, the database does not let anyone set a team driver, and with a team driver set it does not let anyone ask DoorDash.
- **One delivery even if pressed many times.** If «Send» arrives 50 times at once, one delivery and one quote go out.
- **DoorDash's notices** (driver arrived, picked up, delivered, cancelled) only get in with the notice key. A repeated notice is logged once, an old one never moves anything back, and the state is always read again from DoorDash: what a notice says on its own changes nothing.
- **The money closes on its own:** on accept, what DoorDash charges and the tip are recorded; on delivery, the delivery is closed and the business is charged its share, through one single path. If DoorDash cancels before pickup, it is requested again (up to 3 tries) or the order goes back to the dashboard.
- **Cancel:** only before DoorDash assigns a driver. After that, DoorDash does not allow it; the delivery is marked «to support» and carries on.
- **Food that cannot be delivered** is disposed of (not returned to the business).
- **A market order DoorDash cannot deliver** goes back to the store: the order shows "Returned to store", what was weighed is charged (customer's fault, no automatic refund; Help can refund), the customer and the business get a notice, and To'Latino absorbs the return trip (60% of the trip) for the first 60 days after DoorDash was turned on in the city; after that it goes in the business's recovery. If the process fails halfway, the sweep finishes it. **A scheduled order** goes to DoorDash 20 minutes before its time (market: the start of its window), by any path (sweep, "Offer automatically", "Ready"), with that time as the pickup time.
- **The sweep** rescues what was left halfway: deliveries not accepted, notices that never arrived (it reads again every 5 minutes), missing closings and the business's DoorDash sign-up.

### How to use it
1. Set DoorDash's three keys in **Integrations › Providers**, choosing **Where is the key from?** (in this sandbox, DoorDash's sandbox one).
2. Press **Generate the notice key**, copy the key shown only once and paste it in DoorDash's portal (Webhooks › Authorization), with the address `/api/doordash/webhook`.
3. Press **Test** on DoorDash: it must say it works.
4. Turn **reparto.drive** on only in the right city, from **Flags**.
5. In the sandbox without a DoorDash account, the server uses its simulator and a delivery is moved with «Advance delivery» (tests only; its button arrives with the support screens).

### What happens in each case
- **Nobody on the team online:** it goes to DoorDash without the «nobody took it» notice.
- **DoorDash does not reach the address:** the delivery is rejected and the order goes to the dashboard with the notice.
- **It costs more than the cap:** it is not accepted on DoorDash; it goes to the dashboard.
- **Order with alcohol:** never goes to DoorDash, even if someone tries by hand: the database rejects it.
- **The business cancels before DoorDash's driver:** it is cancelled on DoorDash, the delivery is closed and, if the order is cancelled, the customer gets their money back.
- **Cancel with the driver already assigned:** DoorDash does not allow it; it goes «to support».
- **Cancelling a delivery that is already «to support»:** the cancellation is asked of DoorDash again. Only if DoorDash cancels it is it cancelled here; if not, it stays «to support» and live: the team cannot take the order and it is not sent to DoorDash again (that would be two deliveries).
- **Cancelling while DoorDash is accepting the delivery:** during that moment (about a minute) it is not cancelled: it says «DoorDash is accepting this delivery right now» and you try again in a minute. An older quote is cancelled at DoorDash first and then here. If DoorDash answers anything other than a clear «yes», the server reads the delivery at DoorDash: only if DoorDash does not have it (never accepted it or already cancelled it) is it cancelled here; if it has it, it goes «to support»; if DoorDash does not answer, it says «DoorDash did not answer» and you try again.
- **A delivery that has been requesting for more than 10 minutes:** before returning the order to the dashboard, the server reads it at DoorDash. If DoorDash accepted it (the answer was lost), it is recorded and stays with DoorDash; if not, it goes back to the dashboard with the «Nobody took the order» notice.
- **DoorDash does not answer (outage, no keys or Drive off):** the server keeps asking every minute. If after 30 minutes DoorDash still has not answered, the delivery goes «to support» without being released (DoorDash could have it) and the city's money team gets a notice right away. If DoorDash comes back and says it does not have it, it is released by itself and the order goes to the dashboard; if it has it, it is recorded and leaves support.
- **The DoorDash account or key was changed with deliveries in progress:** each delivery keeps which account accepted it. If the current account cannot find it, it is not taken as cancelled: it goes «to support» and the team gets a notice to check it in the other account.
- **The business cancelled the DoorDash delivery without cancelling the order:** the order is not sent to DoorDash again on its own; it stays on the business dashboard. The team can still send it by hand.
- **DoorDash accepts a delivery that was already cancelled here:** it is cancelled at DoorDash too and noted on the order. If DoorDash no longer allows cancelling it, it is noted, marked «to support», the city's money team gets a notice right away (DoorDash could deliver and charge it), and the server asks DoorDash to cancel it again every 5 minutes for a day (if DoorDash had already cancelled it, it counts as resolved).
- **A delivery has been «to support» for more than 24 h:** the city's money team (Admin and Finance) gets a notice, only once, with the order number. Check it with DoorDash before moving the order.
- **DoorDash confirms (by phone or its support) that it does not have a delivery «to support», and it never releases it:** it is released by hand with **two signatures** (its button arrives with the support screens). Two different team members sign, each from their own account, with the money permission and the delivery's city in their role; neither can be the order's customer or someone from its business. Each one writes the reason (10 characters or more, for example who they spoke with at DoorDash). The first signature is recorded and waits; the other person's signature releases it (valid for 24 h). Once released, the delivery no longer counts as live, the order goes back to the business dashboard with the «Nobody took the order» notice and the business's team can take it. If DoorDash had accepted it, it is closed like a DoorDash cancellation before pickup: DoorDash charges nothing, the customer gets no refund (the order goes on) and the business is not charged for the delivery.
- **First signature of a release:** as soon as someone signs, the case appears in **Queues › To sign** (once per delivery) and the city's money team (Admin and Finance) gets one notice per signature (if another person later asks for a new signature on the same case, it notifies again, once); it **never** goes to the person who asked for the signature, the order's customer or anyone from that business. The case shows who signed, who was asked for the second signature, the reason and until when it is valid (24 h). **Sign and release** is only shown to the named person, with their own session; everyone else sees the case with no button. When the second person signs, the case closes as «released», with their reason.
- **A signature that is never completed:** after 24 h the case closes on its own as «expired» (start again with a new first signature and a new notice); if the delivery has left «to support» (finished, cancelled or picked up), it closes as «no support». Nothing is deleted.
- **Release: when it cannot be done:** the same person cannot sign twice (not with another of their accounts either); someone from another city or without the money permission cannot sign; a delivery that is not «to support» or already ended is not released; if the Dasher already picked up the food, close it as lost or customer's fault; and if DoorDash's read still shows it as live, it is not released (ask DoorDash to cancel it: then it is released by itself). Pressing again after it was released does nothing new; if the money closing was left pending, only the two people who signed (or the sweep) complete it, never a third one.
- **Keys from the other environment:** DoorDash stays off and nothing is signed.
- **DoorDash answers «too many»:** calls wait a minute (and «Test» too).

### FAQ
**Does the customer see that DoorDash is delivering?** The order moves the same way («on the way», «delivered»).

**What does DoorDash see about the customer?** Only the first name, phone, address, order number and how many items; never the last name, email or dishes.

**Can it be used in production today?** No: everything is off behind «reparto.drive» until it is turned on by city.

**Why does releasing need two signatures?** Because releasing a delivery DoorDash does have sends two drivers to the same order and DoorDash would charge it anyway. Two people confirm it, and both stay in the audit log with their reason.
