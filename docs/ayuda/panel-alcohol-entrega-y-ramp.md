# Panel: entregar alcohol, revisión en el mostrador y constancia RAMP · Dashboard: handing over alcohol, counter ID check and RAMP certificate

_Pantallas: Hoy y pedidos › el detalle de un pedido con alcohol («ALCOHOL · 21+»), el pedido del mercado, `/panel/{negocio}/entrega` › Alcohol
(venta por la app). Teléfono y escritorio. Versión: 14 dic 2026. Audiencia: negocio. Tema: panel._

## Qué hace
- **Recoger (mostrador).** Con un pedido para recoger con alcohol, cuando está **listo**, el detalle muestra **Revisar identificación**.
  Quien entrega (dueña, dueño o un miembro activo del negocio) mira la identificación de quien recoge y la registra. Hasta que haya una
  revisión **en regla**, el botón **Lo recogió** no se puede tocar y el sistema no deja entregarlo por ningún otro camino.
- **Cómo se revisa.** Eliges qué pasó: **Me la mostró**, **No tiene**, **No quiso mostrarla** o **No es la persona del pedido**. Con **Me la
  mostró** eliges qué identificación es (licencia de conducir, del estado, pasaporte, militar u otra oficial con foto), escribes la **fecha de
  nacimiento** y el **vencimiento** tal como salen (MM/DD/AAAA) y, si quieres, el estado (dos letras), y confirmas tres cosas: **la foto es de
  la persona**, **el nombre es el del pedido** y **no se ve bajo los efectos del alcohol**. Tocas **Guardar revisión**.
- **Lo calcula el servidor.** Él compara las fechas con el día de hoy en tu ciudad y decide el resultado: **En regla**, **Menor de 21**,
  **Identificación vencida**, **No coincide**, **Tomado**, **Sin identificación**, **No la mostró** o **No estaba**. Las fechas **no se
  guardan** y no se toma foto: solo queda el resultado con la hora y quién lo hizo.
- **Vigencia.** Una revisión en regla vale unos minutos (de fábrica, 15). El detalle dice «Entrégalo ya» cuando quedan 2 minutos o menos; pasado el
  plazo hay que revisar otra vez. Hay un tope de revisiones por pedido (de fábrica, 5).
- **A domicilio.** La revisión la hace tu repartidor en la puerta; en el detalle del pedido ves el resultado («Quien lo lleva revisa la
  identificación en la puerta. Tú ves el resultado aquí»). Ver **repartidor-alcohol**.
- **Quién puede llevar alcohol.** Solo **repartidores de tu propio equipo** con una **constancia RAMP aprobada y vigente**. El repartidor
  independiente, Mandao, Envíos y DoorDash no llevan alcohol. La regla de fábrica también pide que tu negocio tenga la licencia de
  transportista en tu licencia verificada y que tu ciudad tenga la entrega de alcohol encendida. Sin todo eso, el pedido con alcohol es
  **solo para recoger**.
- **Constancia RAMP.** Es la constancia de la capacitación RAMP del PLCB (servicio responsable de alcohol) del repartidor. La aprueba el equipo de la
  ciudad y vence por fecha; si se retira o se revoca, ese repartidor deja de llevar alcohol desde ese momento. La subes tú en
  **Entrega › Alcohol › Constancia RAMP de tus repartidores** (foto o PDF, con su fecha de vencimiento); To'Latino la revisa y ahí mismo ves
  su estado: en revisión, aprobada, rechazada con el motivo o vencida. El archivo solo lo ve el equipo de To'Latino.
- **La vuelta.** Cuando una revisión no pasa, el alcohol **no se entrega**. A domicilio, el repartidor toca **Volver a la tienda con el
  pedido** y tú recibes el aviso. El pedido se cierra como **devuelto** cuando se confirma que el alcohol volvió; al cliente se le devuelve
  el alcohol y se cobra lo demás. En el mostrador, el alcohol se queda en la tienda. Ver **alcohol-sin-identificacion**.

## Cómo se usa
1. Un pedido para recoger con alcohol llega a **Hoy y pedidos**. Prepáralo y márcalo **listo**.
2. Cuando llegue la persona, abre el pedido › **Revisar identificación** › qué pasó › los datos › **Guardar revisión**.
3. Con **En regla**, toca **Lo recogió**. Si no pasa, no entregues el alcohol.
4. A domicilio, mira las **Revisiones** del pedido: ves el resultado, el tipo de identificación y si fue en la puerta.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Aún no hay una revisión en regla | «Lo recogió» está apagado y el sistema no deja entregarlo. |
| La revisión tiene más minutos de los que vale | El detalle dice que ya no vale y pide revisarla otra vez. |
| Resultado menor de 21, tomado o no coincide | Ese pedido ya no admite una revisión en regla: el alcohol no se entrega. |
| Pasaste el tope de revisiones del pedido | «Ya no se puede revisar otra vez»: no entregues el alcohol. |
| El repartidor avisa que vuelve | Recibes el aviso con el motivo. El repartidor no toma otro viaje hasta que se confirme que volvió. |
| El alcohol vuelve a la tienda | El pedido queda cerrado como devuelto y la bebida vuelve cerrada a tu estante. |
| Quieres confirmar la vuelta de un pedido | En el detalle del pedido toca **Volvió a la tienda**. Sale cuando el repartidor avisó que lo trae, cuando ya no está asignado o cuando pasó el tiempo de espera; si no sale, todavía no se puede cerrar. |
| Un repartidor sin constancia vigente | No se le puede asignar un pedido con alcohol. |

## FAQ
- **¿Guardan la identificación de mis clientes?** No: ni foto, ni número, ni fechas. Solo el resultado con la hora y quién lo registró.
- **¿Puede revisar cualquier empleado?** Quien tenga acceso al panel del negocio como dueña, dueño o miembro activo. La persona del pedido
  nunca revisa el suyo.
- **¿Puedo dejar el alcohol en la puerta o con otra persona?** No: se entrega en la mano a la persona del pedido, de 21 o más, con su
  identificación.
- **¿Qué hago si el cliente se enoja?** No entregues el alcohol y no insistas. La revisión no se puede saltar; El Compa no da consejo legal.

## English

### What it does
- **Pickup (counter).** For a pickup order with alcohol, once it is **ready**, the detail shows **Check ID**. Whoever hands it over (owner or
  an active team member) looks at the pickup person's ID and records it. Until there is a check **in order**, the **Picked up** button cannot be
  tapped and the system does not let it be handed over any other way.
- **How to check.** Choose what happened: **They showed it**, **Doesn't have one**, **Wouldn't show it** or **Not the person on the order**. With
  **They showed it** choose which ID it is (driver's license, state, passport, military or other government photo ID), enter the **date of
  birth** and the **expiration** as shown (MM/DD/YYYY) and, if you want, the state (two letters), and confirm three things: **the photo is of
  the person**, **the name matches the order** and **they do not appear intoxicated**. Tap **Save check**.
- **The server works it out.** It compares the dates with today in your city and decides the result: **Passed**, **Under 21**, **Expired ID**,
  **Does not match**, **Intoxicated**, **No ID**, **Would not show it** or **Not there**. The dates **are not stored** and no photo is taken:
  only the result remains, with the time and who did it.
- **Validity.** A passing check is good for a few minutes (by default, 15). The detail says "Hand it over now" when 2 minutes or less remain;
  after that it must be checked again. There is a cap on checks per order (by default, 5).
- **Delivery.** Your driver checks at the door; in the order detail you see the result ("Whoever delivers checks ID at the door. You see the
  result here"). See **repartidor-alcohol**.
- **Who can carry alcohol.** Only **drivers on your own team** with an **approved, current RAMP certificate**. Independent drivers, Mandao,
  Shipments and DoorDash do not carry alcohol. The default rule also asks that your verified license include the transporter license and that
  your city has alcohol delivery turned on. Without all that, an alcohol order is **pickup only**.
- **RAMP certificate.** It is the driver's certificate for the PLCB's RAMP training (responsible alcohol service). The city team approves it and it expires by date;
  if it is withdrawn or revoked, that driver stops carrying alcohol from that moment. You upload it in
  **Delivery › Alcohol › Your drivers’ RAMP certificates** (photo or PDF, with its expiration date); To'Latino reviews it and you see its
  status right there: in review, approved, rejected with the reason, or expired. Only the To'Latino team sees the file.
- **The return.** When a check does not pass, the alcohol is **not handed over**. For delivery, the driver taps **Take it back to the store**
  and you get the notice. The order closes as **returned** once it is confirmed the alcohol came back; the customer is refunded the alcohol and
  the rest is charged. At the counter, the alcohol stays at the store. See **alcohol-sin-identificacion**.

### How to use it
1. A pickup order with alcohol arrives in **Today and orders**. Prepare it and mark it **ready**.
2. When the person arrives, open the order › **Check ID** › what happened › the details › **Save check**.
3. With **Passed**, tap **Picked up**. If it does not pass, do not hand over the alcohol.
4. For delivery, look at the order's **Checks**: you see the result, the type of ID and whether it was at the door.

### What happens in each case
| Case | What happens |
|---|---|
| No passing check yet | "Picked up" is off and the system does not let it be handed over. |
| The check is older than it is valid for | The detail says it no longer counts and asks to check again. |
| Result under 21, intoxicated or does not match | That order no longer admits a passing check: the alcohol is not handed over. |
| You passed the cap on checks for the order | "It can no longer be checked again": do not hand over the alcohol. |
| The driver says they are bringing it back | You get the notice with the reason. The driver takes no other trip until it is confirmed it came back. |
| The alcohol goes back to the store | The order closes as returned and the drink returns sealed to your shelf. |
| You want to confirm a return | In the order detail tap **Back at the store**. It shows once the driver said they are bringing it back, once they are no longer assigned, or once the waiting time passed; if it does not show, it cannot be closed yet. |
| A driver without a current certificate | They cannot be assigned an order with alcohol. |

### FAQ
- **Do you keep my customers' ID?** No: no photo, number or dates. Only the result with the time and who recorded it.
- **Can any employee check?** Anyone with dashboard access as owner or active member. The person on the order never checks their own.
- **Can I leave the alcohol at the door or with someone else?** No: it is handed in person to the person on the order, aged 21 or older, with their ID.
- **What if the customer gets angry?** Do not hand over the alcohol and do not insist. The check cannot be skipped; El Compa does not give legal advice.
