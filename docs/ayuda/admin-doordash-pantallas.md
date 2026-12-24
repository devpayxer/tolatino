# Super Admin › DoorDash: límites, operación en vivo y dinero · Super Admin › DoorDash: limits, live operation and money

_Pantallas: Repartidores › DoorDash (conexión con «Probar», límites de la ciudad con su historial, «DoorDash para cocinas de casa», negocios en pausa); Transacciones › DoorDash (pedidos con DoorDash por estado, «Cancelar en DoorDash», «Volver a pedir Dasher») y sus pestañas Libro, Recobros, Créditos, En soporte y Conciliación; Negocios › su 360° › Dinero (costo de DoorDash por pedido, cubierto, recobrado, pendiente, «Pausar DoorDash»). Teléfono y escritorio. Permisos: ver, el que ya tienes en Repartidores y Transacciones; cambiar, el permiso de dinero (y el de planes para los límites) con la ciudad dentro de las de tu rol; el interruptor de cocinas de casa, «editar Sistema». Todo esto aparece solo con «reparto.drive» encendido en la ciudad. Versión: 13 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Límites de la ciudad (Repartidores › DoorDash).** Seis topes dentro de los que cada negocio elige en su panel: el mínimo que paga el cliente por la entrega, lo máximo que puede cubrir el negocio, el pedido mínimo y máximo, las millas y la espera del equipo. Cada cambio es una **versión nueva con su motivo (de 3 a 200 letras)**: la anterior queda en el historial y nada se borra. Rige para los pedidos nuevos; lo que ya se pidió se queda como se vio. Lo que un negocio ya eligió se recorta al usarse si pasa de lo nuevo.
- **Conexión y «Probar».** Dice si DoorDash está conectado con las llaves de este entorno, en el simulador de pruebas o sin llaves, cuándo fue la última prueba y cuántos negocios están dados de alta o con error. «Probar» llama a DoorDash con la llave del entorno y deja el resultado.
- **«DoorDash para cocinas de casa».** Encendido: DoorDash lleva los pedidos de quien cocina en casa, como a los demás. Apagado: en esa ciudad esos pedidos siguen con el repartidor del negocio o van al panel. Se cambia **solo en esa ciudad**, con motivo; las demás no se mueven. Detrás está la clave «reparto.drive_sin_cocinas_casa», que está al revés (encendida = no las lleva); la pantalla la muestra en positivo.
- **Negocios en pausa.** La lista de quienes el equipo pausó, con quién, cuándo y por qué, y el botón «Reanudar».
- **Operación en vivo (Transacciones › DoorDash).** Los pedidos con DoorDash por estado: pidiendo, buscando Dasher, Dasher asignado, en el negocio, en camino al cliente, entregado, cancelado, devuelto. Cada fila abre su detalle (Dasher, vehículo, horas estimadas, costo y propina, enlace de seguimiento).
  - **Cancelar en DoorDash:** pide el motivo y pregunta qué se cancela: solo la entrega (el pedido sigue en el panel) o la entrega y el pedido (se le devuelve todo al cliente).
  - **Volver a pedir Dasher:** manda el pedido otra vez a DoorDash con un intento nuevo, con motivo. El precio que vio el cliente no cambia.
  - **Resolver el pedido:** el Dasher lo recogió y no lo entregó. El equipo dice qué pasó, **DoorDash la perdió** o **Fue por el cliente**, y antes de confirmar ve cuánto se le devuelve al cliente, cuánto paga el negocio de la entrega y cuánto pone To'Latino.
  - **Anotar crédito de DoorDash:** lo que su soporte acreditó por una entrega cerrada, con la referencia que dio.
  - **Devolver por culpa de DoorDash:** para un pedido entregado que llegó mal. Lo pone To'Latino; al negocio no le baja nada.
  - La ficha de una entrega cerrada dice cómo se cerró, lo devuelto al cliente, lo que acreditó DoorDash y lo que queda **por reclamarle**.
- **Dinero › DoorDash.** **Libro** (cada costo, propina y ajuste; solo se agrega, nunca se corrige), **Recobros** (lo que se recupera de cada negocio y su estado con Stripe, con «Reintentar»), **Créditos** (lo que DoorDash acredita) y **En soporte** (entregas que no se resolvieron solas, cada una con su motivo).
- **Negocio 360° › Dinero.** Los últimos 90 días de DoorDash de ese negocio: entregas, costo, lo que pagó el cliente, lo que cubrió el negocio, lo recobrado y lo pendiente, más las últimas entregas. Ahí está **Pausar DoorDash** (motivo obligatorio) o **Reanudar**.

## Cómo se usa
1. Entra a **Repartidores › DoorDash**, elige la ciudad y mira la conexión; pulsa **Probar** si quieres comprobarla.
2. Para cambiar un límite, toca **+** o **−** en el valor, pulsa **Revisar y guardar**, elige o escribe el motivo y **Guardar**. Rige desde ese momento para los pedidos nuevos.
3. Para el interruptor de cocinas de casa, toca la fila, escribe el motivo y confirma.
   - **Quién puede usar DoorDash** (12 dic): en el mismo lugar que los límites, **PUEDEN USAR DOORDASH** (las familias que venden con pedido: de fábrica Comida y Mercados) y **NUNCA CON DOORDASH** (subcategorías cerradas: de fábrica licorería, cerveza y vino, tabaquería y vape). Toca para cambiar y guarda con **Revisar y guardar** y su motivo: es una versión nueva, con auditoría e historial. Siempre queda al menos una familia (para quitar DoorDash de toda la ciudad, el interruptor «reparto.drive»). Lo que cada negocio no puede mandar (alcohol, tabaco, receta…) lo marca el negocio en **Lo que vendes**; un pedido así, o uno que pase del valor o la distancia máximos, nunca llega a DoorDash. El alcohol hoy no va por DoorDash en ninguna ciudad y no hay interruptor para eso.
4. Para pausar a un negocio: Negocios › su 360° › **Dinero** › **Pausar DoorDash** › motivo. Para quitar la pausa, **Reanudar DoorDash** (o desde la lista de pausados).
5. Para una entrega: **Transacciones › DoorDash**, toca la fila y usa **Cancelar en DoorDash** o **Volver a pedir Dasher**.
6. Lo que DoorDash tiene y no se resolvió solo está en **En soporte**: abre la fila para ver el motivo.
7. Un pedido recogido y no entregado: en **En soporte** abre la fila, averigua con el soporte de DoorDash qué pasó, toca **Resolver el pedido**, elige qué pasó, lee quién paga, escribe el motivo y **Cerrar el pedido**. No se puede cambiar después.
8. Cuando DoorDash acredite algo: abre la entrega en **Terminadas**, **Anotar crédito de DoorDash**, monto, referencia y motivo.

## Qué pasa en cada caso
- **Sin motivo (o de menos de 3 letras):** no se guarda nada; el botón sigue apagado o la pantalla dice por qué.
- **Una ciudad que no es de tu rol:** se ve (si tu rol la ve) pero no se cambia: el servidor lo rechaza aunque alguien lo intente por fuera de la pantalla.
- **Alguien más cambió los límites mientras los editabas:** «Alguien cambió los límites mientras los editabas. Vuelve a abrirlos»: no se pisa su versión.
- **Un negocio tuyo:** nadie del equipo pausa, cancela, vuelve a pedir ni recobra lo de un negocio suyo; lo hace otra persona. La pantalla ni lo ofrece.
- **Pausar:** los pedidos nuevos de ese negocio ya no van a DoorDash (siguen con su repartidor o van al panel); lo que se estaba pidiendo a DoorDash y DoorDash todavía no aceptó se corta (vuelve al panel del negocio); lo que DoorDash ya aceptó se termina. Queda en la auditoría con el motivo. La pausa es un **candado** del equipo: el negocio la ve en su panel › Entrega («DoorDash pausado por To’Latino», sin el motivo, que es interno) y no puede volver a encender DoorDash hasta que alguien del equipo la reanude. Su configuración de DoorDash no se toca: al reanudar vuelve a regir la que tenía. Se puede pausar aunque hoy tenga DoorDash apagado. Si dos personas pausan a la vez, queda una sola pausa.
- **Cancelar con Dasher ya asignado:** DoorDash no deja; la entrega queda «En soporte» y viva allá.
- **«Volver a pedir Dasher»:** solo si la última entrega terminó sin Dasher (cancelada o rechazada) y el pedido sigue abierto en el panel.
- **El Dasher ya lo recogió:** no se vuelve a pedir ni se cierra solo; queda en soporte hasta que el equipo lo resuelva.
- **DoorDash la perdió:** al cliente se le devuelve todo lo que pagó; el negocio cobra su venta y paga su parte de la entrega; To'Latino pone la devolución y se la reclama a DoorDash. Cuando se anota el crédito, al negocio se le devuelve su parte de la entrega.
- **Fue por el cliente** (no abrió, la dirección estaba mal): no se devuelve nada y el negocio cobra su venta.
- **Dos personas lo resuelven a la vez:** vale la primera respuesta; a la otra se le dice cómo quedó.
- **El monto cambió mientras lo mirabas:** no se hace nada; la hoja enseña los montos nuevos y confirmas otra vez.
- **El cliente abrió una disputa con su banco:** ninguna de las tres acciones se hace; el dinero lo resuelve la disputa.
- **La misma referencia de crédito dos veces:** no se suma otra vez. Con otro monto o en otra entrega se rechaza y se dice qué pedido la tiene.
- **Una entrega en soporte por «sin respuesta», «de otra cuenta» o huérfana:** cada una dice su motivo con palabras («DoorDash no contesta sobre esta entrega…», «Se aceptó con otra cuenta o llave de DoorDash…», «Se intentó cancelar antes de que la aceptara…»). Se resuelve con el soporte de DoorDash. Si DoorDash confirma que no la tiene y nunca la suelta, en la fila de **En soporte** está **DoorDash confirmó que no la tiene**: se libera con **dos firmas** de dos personas distintas (cada una con su motivo). Tras la primera, el caso sale en **Colas › Por firmar** y la segunda persona (la que se nombró) lo cierra con **Firmar y liberar**; ver «Super Admin › DoorDash de respaldo» y «Super Admin: Colas».
- **«reparto.drive» apagado en la ciudad:** la pantalla de límites lo dice y manda a Flags; Negocio 360° › Dinero queda como siempre, sin sección de DoorDash (salvo que el negocio ya haya tenido pedidos con DoorDash: su historial se conserva).
- **La conciliación diaria con DoorDash** (13 dic) está en la pestaña **Conciliación**: ver «Super Admin › DoorDash › Conciliación». La factura de DoorDash se carga como CSV en esa misma pestaña.

## Preguntas frecuentes
**¿Cambiar un límite cambia lo que ya pidieron los clientes?** No. Rige para pedidos nuevos; lo ya pedido conserva el precio que vio el cliente.

**¿Dónde veo quién cambió un límite y por qué?** En «Historial de límites», en la misma pantalla, y en la auditoría.

**¿Puedo borrar una versión vieja de los límites?** No: solo se agregan versiones nuevas.

**¿Dónde veo si DoorDash está caído?** En Sistema › Salud (proveedores): si DoorDash falla seguido, el servidor deja de llamarlo por un minuto y los pedidos vuelven al panel del negocio.

**¿Por qué no veo «Cancelar en DoorDash»?** Tu rol necesita el permiso de dinero en esa ciudad, la entrega no puede estar ya terminada y el negocio no puede ser uno tuyo.

## English

### What it does
- **City limits (Drivers › DoorDash).** Six caps inside which each business chooses in its dashboard: the minimum the customer pays for delivery, the most a business can cover, the minimum and maximum order, the miles and the team's wait. Each change is a **new version with its reason (3 to 200 characters)**: the previous one stays in the history and nothing is deleted. It applies to new orders; what was already ordered stays as seen. What a business already chose is trimmed on use if it goes over the new limit.
- **Connection and «Test».** It says whether DoorDash is connected with this environment's keys, in the testing simulator or without keys, when the last test was and how many businesses are set up or have errors. «Test» calls DoorDash with the environment's key and leaves the result.
- **«DoorDash for home kitchens».** On: DoorDash carries orders from people who cook at home, like everyone else. Off: in that city those orders stay with the business's driver or go to the dashboard. It changes **only in that city**, with a reason; the others do not move. Behind it is the «reparto.drive_sin_cocinas_casa» flag, which works backwards (on = it does not carry them); the screen shows it the positive way.
- **Paused businesses.** The list of businesses the team paused, with who, when and why, and the «Resume» button.
- **Live operation (Transactions › DoorDash).** Orders with DoorDash by state: requesting, looking for a Dasher, Dasher assigned, at the business, on the way to the customer, delivered, canceled, returned. Each row opens its detail (Dasher, vehicle, estimated times, cost and tip, tracking link).
  - **Cancel at DoorDash:** asks for the reason and what is canceled: only the delivery (the order stays in the dashboard) or the delivery and the order (the customer is refunded in full).
  - **Request a Dasher again:** sends the order to DoorDash again with a new attempt, with a reason. The price the customer saw does not change.
  - **Resolve the order:** the Dasher picked it up and did not deliver it. The team says what happened, **DoorDash lost it** or **It was on the customer**, and before confirming sees how much the customer gets back, how much of the delivery the business pays and how much To'Latino covers.
  - **Record DoorDash credit:** what its support credited for a closed delivery, with the reference it gave.
  - **Refund for DoorDash's fault:** for a delivered order that arrived wrong. To'Latino covers it; the business loses nothing.
  - The page of a closed delivery says how it was closed, what the customer got back, what DoorDash credited and what is **still to claim**.
- **Money › DoorDash.** **Ledger** (every cost, tip and adjustment; entries are only added, never corrected), **Recoveries** (what is recovered from each business and its Stripe state, with «Retry»), **Credits** (what DoorDash credits) and **In support** (deliveries that did not resolve on their own, each with its reason).
- **Business 360° › Money.** That business's last 90 days of DoorDash: deliveries, cost, what the customer paid, what the business covered, what was recovered and what is pending, plus the latest deliveries. **Pause DoorDash** (reason required) or **Resume** is there.

### How to use it
1. Open **Drivers › DoorDash**, pick the city and look at the connection; press **Test** to check it.
2. To change a limit, tap **+** or **−** on the value, press **Review and save**, pick or write the reason and **Save**. It applies from that moment to new orders.
3. For the home-kitchens switch, tap the row, write the reason and confirm.
   - **Who can use DoorDash** (Dec 12): next to the limits, **CAN USE DOORDASH** (the families that sell with orders: Food and Markets by default) and **NEVER WITH DOORDASH** (closed subcategories: liquor, beer and wine, smoke and vape shops by default). Tap to change and save with **Review and save** and its reason: it is a new version, audited and in the history. At least one family always stays (to turn DoorDash off for the whole city, use the "reparto.drive" switch). What a business cannot send (alcohol, tobacco, prescription…) is marked by the business in **What you sell**; such an order, or one over the maximum value or distance, never reaches DoorDash. Alcohol does not go by DoorDash in any city today and there is no switch for it.
4. To pause a business: Businesses › its 360° › **Money** › **Pause DoorDash** › reason. To lift the pause, **Resume DoorDash** (or from the paused list).
5. For a delivery: **Transactions › DoorDash**, tap the row and use **Cancel at DoorDash** or **Request a Dasher again**.
6. What DoorDash has and did not resolve on its own is in **In support**: open the row to see the reason.
7. An order picked up and not delivered: in **In support** open the row, find out from DoorDash support what happened, tap **Resolve the order**, choose what happened, read who pays, write the reason and **Close the order**. It can't be changed later.
8. When DoorDash credits something: open the delivery in **Finished**, **Record DoorDash credit**, amount, reference and reason.

### What happens in each case
- **No reason (or fewer than 3 letters):** nothing is saved; the button stays off or the screen says why.
- **A city that is not in your role:** it can be seen (if your role sees it) but not changed: the server refuses it even if someone tries outside the screen.
- **Someone else changed the limits while you were editing:** «Someone changed the limits while you were editing them. Open them again»: their version is not overwritten.
- **A business of yours:** nobody on the team pauses, cancels, re-requests or recovers anything for their own business; someone else does. The screen does not even offer it.
- **Pausing:** that business's new orders no longer go to DoorDash (they stay with its driver or go to the dashboard); what was being requested from DoorDash and DoorDash has not accepted yet is cut off (it goes back to the business's dashboard); what DoorDash already accepted finishes. It is in the audit log with the reason. The pause is a team **lock**: the business sees it in its dashboard › Delivery («DoorDash paused by To’Latino», without the reason, which is internal) and cannot turn DoorDash back on until someone on the team resumes it. Its DoorDash settings are not touched: when resumed, the ones it had apply again. You can pause it even if DoorDash is off today. If two people pause at the same time, only one pause is kept.
- **Cancel with a Dasher already assigned:** DoorDash does not allow it; the delivery stays «In support» and alive there.
- **«Request a Dasher again»:** only if the last delivery ended without a Dasher (canceled or rejected) and the order is still open in the dashboard.
- **The Dasher already picked it up:** it is not requested again and does not close on its own; it stays in support until the team resolves it.
- **DoorDash lost it:** the customer gets back everything they paid; the business keeps its sale and pays its part of the delivery; To'Latino covers the refund and claims it from DoorDash. When the credit is recorded, the business gets its part of the delivery back.
- **It was on the customer** (did not open, wrong address): nothing is refunded and the business keeps its sale.
- **Two people resolve it at once:** the first answer counts; the other person is told how it ended.
- **The amount changed while you were looking:** nothing is done; the sheet shows the new amounts and you confirm again.
- **The customer opened a dispute with their bank:** none of the three actions is done; the dispute settles the money.
- **The same credit reference twice:** it is not added again. With another amount or on another delivery it is refused and the order that has it is named.
- **A delivery in support for «no answer», «other account» or orphan:** each one states its reason in words. It is resolved with DoorDash's support. If DoorDash confirms it does not have it and never releases it, the **In support** row has **DoorDash confirmed it does not have it**: it is released with **two signatures** from two different people (each with their reason). After the first, the case appears in **Queues › To sign** and the second person (the one named) closes it with **Sign and release**; see «Super Admin › DoorDash as backup» and «Super Admin: Queues».
- **«reparto.drive» off in the city:** the limits screen says so and points to Flags; Business 360° › Money stays as always, with no DoorDash section (unless the business already had DoorDash orders: its history is kept).
- **The daily reconciliation with DoorDash** (Dec 13) is in the **Reconciliation** tab: see «Super Admin › DoorDash › Reconciliation». DoorDash's invoice is loaded as a CSV in that same tab.

### FAQ
**Does changing a limit change what customers already ordered?** No. It applies to new orders; what was already ordered keeps the price the customer saw.

**Where do I see who changed a limit and why?** In «Limits history», on the same screen, and in the audit log.

**Can I delete an old version of the limits?** No: only new versions are added.

**Where do I see whether DoorDash is down?** In System › Health (providers): if DoorDash fails repeatedly, the server stops calling it for a minute and orders go back to the business's dashboard.

**Why don't I see «Cancel at DoorDash»?** Your role needs the money permission in that city, the delivery cannot already be finished and the business cannot be one of yours.
