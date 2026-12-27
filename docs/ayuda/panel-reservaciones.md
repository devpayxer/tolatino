# Panel: Reservaciones · Dashboard: Reservations

_Pantallas: `/panel/{negocio}/hoy` (Hoy), `?det=rsv:{número}` (detalle), `/panel/{negocio}/clientes?t=rsv` (Clientes › Reservaciones) y
`/panel/{negocio}/vendes/reservaciones` (Lo que vendes › Reservaciones). Teléfono y escritorio. Restaurantes Pro. Versión: 6 nov 2026. Audiencia:
negocio. Tema: panel._

## Qué hace
- **Hoy:** las solicitudes de mesa llegan a **Esperan tu respuesta** junto a los pedidos, con **Confirmar**, **Otra
  hora** (le propone al cliente la hora libre más cercana: ±30, ±60 o +90 min) y **No hay mesa**. Las de hoy
  (confirmadas, sentados, otra hora propuesta) van a **Hoy en tu agenda**.
- **Detalle:** cliente (o a nombre de quién), cuándo, personas, área, nota, ocasión, qué necesitan, si avisó que llega
  tarde, el **historial** y lo que sigue: **Llegaron · en su mesa** / **No llegaron** → **Se fueron · mesa libre**.
- **Clientes › Reservaciones:** todas con filtro (todas, esperan tu respuesta, confirmadas y en curso, terminadas, no se
  pudo) con su cuenta, búsqueda por nombre o número y «Ver más». Pestañas Pedidos / Reservaciones con cuántas esperan.
- **Lo que vendes › Reservaciones:**
  - **Hoy:** cuántas personas de tus lugares, por confirmar, reservaciones de hoy, mesas; Ver página, Cerrar un día,
    Ver en Hoy. Las que esperan y las próximas, cada una se abre con sus datos y sus botones.
  - **Mesas por área** (Salón, Terraza, Barra): enciendes el área y pones cuántas mesas de 2, 4, 6 y 8. **Mesas que no
    se reservan** (para los que llegan sin reservación).
  - **Grupos:** «Juntamos mesas» y hasta cuántas personas; más que eso, el cliente pide un evento privado.
  - **Evento privado**: abre sus ajustes (encender, personas, anticipación, depósito, áreas, menús, extras). Ver «Evento privado en el panel».
  - **Cuándo:** días, turnos (Almuerzo y Cena con primera y última mesa) y cuánto dura cada reservación (1 h, 1 h 30,
    2 h). Avisa si tu horario cierra un día que marcaste, si la última mesa no cabe antes de cerrar o si los turnos se cruzan.
  - **Días sin reservaciones:** cierra un día, un turno o un área (evento privado, feriado, lluvia en la terraza). Se
    guarda al instante y la página deja de ofrecerlo; «Quitar» lo abre otra vez.
  - **Reglas:** confirmar al instante si hay mesa, cuánto les guardas la mesa (10–30 min), aviso para cancelar gratis
    (1 h a 1 día), con cuánta anticipación mínima (1 h, 2 h, 1 día), hasta cuánto antes (1 semana, 2, 1 mes) y en cuánto
    respondes (lo ve el cliente). **Así lo ve el cliente** y **Guardar**.
- **Fila de hoy** (para quien quiere mesa ahora): la enciendes en **Lo que vendes › Reservaciones**, con los minutos por grupo (para calcular la espera
  que ve el cliente) y el grupo más grande. Sale en tu página mientras estás abierto. En **Hoy** llevas una sola lista, con los que se anotan en la app y
  los que anotas tú con **Anotar a quien llegó**: **Mesa lista** (le avisa al cliente y le guardas la mesa 10 minutos), **Se sentaron** y **Quitar**.
  Con **Pausar la fila** nadie más se anota desde la app; los que ya están siguen. **Quitar** te pregunta antes: quien sale pierde su lugar.
  Si tocas **Cerrar por hoy** con gente en la fila, te decimos cuántos hay: los que esperan salen y se les avisa, y a quien ya llamaste se le deja media hora. Abrir de nuevo no los devuelve.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| No respondes en 30 minutos con el local abierto (o llega la hora) | La solicitud se cierra sola: **SIN RESPUESTA**. Te llega un aviso («Una solicitud de mesa venció», sin SMS, en el grupo «reservas» de Lo que te avisamos) y el cliente recibe el suyo, una vez cada uno. |
| «Otra hora» sin ninguna hora libre cerca | Te dice que uses «No hay mesa». |
| Quieres elegir tú el día y la hora de una solicitud | En su detalle, **Proponer otro día u hora** → eliges uno de los días y una de las horas con mesa → **Proponer**. Si el cliente acepta, la mesa queda confirmada en ese día y hora. Le guardas la mesa mientras contesta. |
| El cliente no contesta tu propuesta para una solicitud | Se cierra sola y la mesa queda libre. Con «Otra hora» tiene 15 minutos. Si elegiste tú la hora: hasta 2 horas para el mismo día, o hasta 24 horas para otro día, y siempre antes de la hora que pidió. El detalle dice hasta cuándo. Te llega un aviso («Venció la otra hora») y el cliente recibe el suyo, una vez cada uno. No hay cargo para nadie. |
| Quieres pasar una mesa confirmada a otra hora o a otro día | En su detalle, **Proponer otra hora** → eliges uno de los días con mesa y una de sus horas → **Proponer**. Su mesa sigue en pie y le guardas las dos hasta que conteste: hasta 2 horas si es el mismo día, hasta 24 horas si es otro, y siempre antes de su hora. Te avisamos si acepta, si prefiere su hora o si no contesta. Si cierras el día que propusiste antes de que acepte, ya no lo puede aceptar. |
| No sale «Proponer otra hora» | Falta menos de 45 minutos para su hora, ya hay un cambio esperando respuesta o no te queda mesa para ese grupo en los próximos días. Son 3 propuestas por reservación como mucho. Llámale o escríbele. |
| Cierras un día que ya tenía mesas | Salen en **Hoy › Reservas en días que cierras**. Ahí decides qué hacer con cada una, sea confirmada o solicitud. |
| Tienes que cancelar una mesa confirmada | En su detalle, **Cancelar la reservación** → eliges por qué (Ese día cerramos, La mesa no estaba libre, Evento privado, No podemos a esa hora) → **Sí, cancelar**. El cliente lo sabe al momento, lee el motivo y ve otras mesas. La mesa vuelve a salir en tu página, salvo con «Ese día cerramos»: ese día queda cerrado en **Días sin reservaciones** (si no llevas «Lo que vendes», pídeselo a quien lo lleva) y las otras mesas de ese día siguen, así que cancélalas también. Se puede hasta que se acaba el tiempo que guardas la mesa. |
| Marcas «No llegaron» | El cliente lo sabe al momento y puede decir **Sí fuimos**. Si lo dice, te llega un aviso («Dicen que sí fueron a su mesa») y su detalle lo dice. |
| Marcaste «No llegaron» por error, o sí vinieron | **Sí vinieron**, en el detalle, hasta 7 días después. Deja de contar en su historial y el cliente recibe el aviso. |
| Alguien tocó «Avísame si se libera» en una hora llena | Lo ves en **Esperan que se libere una mesa** (Clientes › Reservaciones y Lo que vendes › Reservaciones): el día, la hora, para cuántas personas y cuántos esperan, sin nombres. En **Hoy** sale si es para hoy. No tienes que hacer nada: si se cancela una mesa a esa hora, o agregas mesas, se la ofrecemos al primero de la fila y se la guardamos unos minutos. |
| Quieres decirle algo al cliente | **Escribirle**, en el detalle de la reservación: abre la conversación en Mensajes. Pide el permiso «Mensajes». Se puede mientras la mesa está viva y hasta 7 días después. |
| El cliente cancela su mesa o su solicitud, o dice «No, gracias» a la otra hora que propusiste | Te llega un aviso («Cancelaron una mesa»), sin SMS, en el grupo «reservas» de Lo que te avisamos. La mesa queda libre. |
| El cliente avisa que va tarde | Te llega un aviso («Van tarde») con cuántos minutos, sin SMS, y lo ves en el detalle de su reservación. |
| El cliente cancela tarde | Lo ves en el historial como cancelación tardía. No hay cargo, salvo que esa mesa tenga una tarjeta en garantía. |
| Pides una **tarjeta en garantía** (cuando esté disponible en tu ciudad) | En Reglas eliges cuánto por persona (hasta $25) y desde cuántas personas. Necesitas cobrar con tarjeta. Al reservar no se cobra nada. Lo que cambies vale para las reservaciones nuevas. |
| No llegan, o cancelan tarde, con garantía | El cliente recibe el aviso y tiene 48 horas para contestar. Si no contesta, se cobra una vez y va en tu próximo pago. Si no está de acuerdo, el cobro se detiene y lo decide To’Latino; si nadie lo decide en 7 días, queda sin cargo. |
| Marcas «No llegaron» más de 48 horas después de la reservación | Ya no hay cargo. |
| Tú cancelas, cambias la hora o corriges con «Sí vinieron» | No hay cargo. Si ya se había cobrado, se devuelve completo. |
| Quieres perdonar el cargo | En la reservación, **Quitar el cargo**. Si ya se cobró, **Devolver**: vuelve completo a la tarjeta del cliente (lo hace quien maneja Cobros). |
| El banco no acepta el cargo | Te avisamos. No se vuelve a intentar. |
| El cliente pide cambiar una reservación confirmada | Sale en **Hoy** con «PIDE CAMBIO» (y te llega un aviso). En el detalle: la hora, personas y área que pide, **Aceptar el cambio** o **No se puede**. Su reservación actual sigue en pie hasta que respondas. |
| No respondes al cambio en 30 minutos con el local abierto (o llega la hora) | Se cierra solo y la reservación queda como estaba. |
| Aceptas un cambio y ya no tienes mesa a esa hora | No deja aceptarlo: usa «No se puede». |
| Tocas «No llegaron» antes de tiempo | No se puede: se marca cuando pasa la hora de la reservación más los minutos que guardas la mesa. El detalle dice desde qué hora. «Llegaron» se marca desde el día de la reservación. |
| Tienes «Confirmar al instante» | Los cambios con mesa libre se hacen solos; lo ves en el historial. |
| Dos de tu equipo tocan a la vez | Gana el primero; el otro ve «Esta reservación ya cambió». |
| Guardar sin mesas, sin turno o sin días | No deja: dice qué falta. |
| Tocas «Mesa lista» y no contesta en 10 minutos | Sale **NO CONTESTA**. Nada se quita solo: tú decides **Se sentaron** o **Quitar**. |
| El cliente toca «Voy» | Sale **VA PARA ALLÁ** en su fila. |
| Quitas a alguien de la fila | Si se anotó en la app, recibe un aviso. |
| Anotas a alguien en la puerta | Solo mientras tu horario dice que estás abierto. Solo su nombre, sin teléfono: a esa persona la llamas tú. El nombre se borra a las 24 horas. |
| Cierras y queda gente en la fila | La fila se cierra sola y se les avisa a los de la app. |
| Apagas la fila con gente en ella | Nadie más se anota; los que están siguen en **Hoy** hasta que los sientes o los quites. |
| Plan Free | La fila de Reservaciones sale con candado Pro. |
| To’Latino pausó tus Reservaciones | Aviso con el motivo; la pestaña y la fila de hoy no salen en tu página (las hechas siguen). |
| Apagas Reservaciones | La pestaña deja de salir; puedes encenderla otra vez. |

Cada paso queda en la auditoría con quién lo hizo. Responder y marcar llegadas pide el permiso «Hoy y pedidos»; los
ajustes, «Lo que vendes».

## Preguntas frecuentes
**¿To’Latino cobra por las reservaciones?** No. Sin cargo ni comisión.

**¿Veo la tarjeta del cliente?** No. Ves cuánto es la garantía y en qué va, nunca la tarjeta.

**¿Se puede cambiar una reservación ya confirmada?** El cliente lo pide desde su reservación; tú lo aceptas o no desde el
detalle. Si no puedes, todo queda como estaba.

## English

### What it does
- **Today:** table requests arrive in **Awaiting you** next to the orders, with **Confirm**, **Other time** (it proposes to the customer the
  nearest free time: ±30, ±60 or +90 min) and **No table**. Today's (confirmed, seated, another time proposed) go to **Today in your agenda**.
- **Detail:** customer (or in whose name), when, people, area, note, occasion, what they need, whether they warned they are arriving late, the
  **history** and what comes next: **Arrived · seated** / **No-show** → **Left · table free**.
- **Clients › Reservations:** all of them with a filter (all, awaiting you, confirmed and in progress, finished, not possible) with their count,
  search by name or number and "See more." Orders / Reservations tabs with how many are waiting.
- **What you sell › Reservations:**
  - **Today:** how many people for your seats, to confirm, today's reservations, tables; View page, Close a day, See in Today. The ones waiting
    and the upcoming ones, each opens with its details and its buttons.
  - **Tables by area** (Dining room, Terrace, Bar): you turn the area on and set how many tables of 2, 4, 6 and 8. **Tables kept unbooked** (for
    those who arrive without a reservation).
  - **Groups:** "We join tables" and up to how many people; more than that, the customer asks for a private event.
  - **Private event**: opens its settings (turn on, people, advance notice, deposit, areas, menus, extras). See "Private event in the dashboard."
  - **When:** days, shifts (Lunch and Dinner with first and last table) and how long each reservation lasts (1 hour, 1 hour 30 minutes, 2 hours).
    It warns you if your hours close a day you marked, if the last table does not fit before closing, or if the shifts overlap.
  - **Days without reservations:** close a day, a shift or an area (private event, holiday, rain on the terrace). It is saved instantly and the
    page stops offering it; "Remove" opens it again.
  - **Rules:** confirm instantly if there is a table, how long you hold the table for them (10–30 min), notice to cancel free of charge (1 hour to
    1 day), with how much minimum advance notice (1 hour, 2 hours, 1 day), up to how far ahead (1 week, 2, 1 month) and how fast you reply (the
    customer sees it). **How the customer sees it** and **Save**.
- **Today's list** (for people who want a table now): turn it on in **What you sell › Reservations**, with the minutes per group (to estimate the wait
  customers see) and the largest group. It shows on your page while you are open. In **Today** you run one list, with those who join in the app and those
  you add with **Add a walk-in**: **Table ready** (it tells the customer and you hold the table for 10 minutes), **Seated** and **Remove**. With
  **Pause the list** nobody else joins from the app; those already on it stay. **Remove** asks first: whoever leaves loses their place.
  If you tap **Close for today** with people on the list, we tell you how many: those waiting come off and are told, and anyone you already called gets half an hour. Reopening does not bring them back.

### What happens in each case
| Case | What happens |
|---|---|
| You do not reply within 30 minutes of being open (or the time arrives) | The request closes by itself: **NO REPLY**. You get a notice («A table request expired», no SMS, in the «reservations» group of What we tell you) and the customer gets theirs, once each. |
| "Other time" with no free time nearby | It tells you to use "No table." |
| You want to choose the day and time for a request yourself | In its detail, **Suggest another day or time** → you choose one of the days and one of the times with a table → **Suggest**. If the customer accepts, the table is confirmed for that day and time. You hold the table while they reply. |
| The customer does not answer your proposal for a request | It closes by itself and the table is free again. With "Other time" they have 15 minutes. If you chose the time: up to 2 hours for the same day, or up to 24 hours for another day, and always before the time they asked for. The detail says until when. You get a notice («The other time expired») and the customer gets theirs, once each. No charge for anyone. |
| You want to move a confirmed table to another time or another day | In its detail, **Suggest another time** → you choose one of the days with a table and one of its times → **Suggest**. Their table stands and you hold both until they reply: up to 2 hours for the same day, up to 24 hours for another day, and always before their time. We tell you if they accept, prefer their time or do not reply. If you close the day you suggested before they accept, they can no longer accept it. |
| "Suggest another time" does not show | There are less than 45 minutes to go, a change is already waiting for a reply, or you have no table left for that group in the coming days. There are 3 suggestions per reservation at most. Call or message them. |
| You close a day that already had tables | They show in **Today › Bookings on days you close**. There you decide what to do with each one, confirmed or request. |
| You have to cancel a confirmed table | In its detail, **Cancel the reservation** → you choose why (We are closed that day, The table was not free, Private event, We can't at that time) → **Yes, cancel**. The customer knows right away, reads the reason and sees other tables. The table goes back on your page, except with "We are closed that day": that day is closed in **Days without reservations** (if you do not run "What you sell", ask whoever does) and the other tables that day stand, so cancel them too. You can do it until the time you hold the table runs out. |
| You mark "No-show" | The customer knows right away and can say **We did come**. If they do, you get a notice ("They say they did come") and the detail says so. |
| You marked "No-show" by mistake, or they did come | **They did come**, in the detail, up to 7 days later. It stops counting in their history and the customer gets a notice. |
| Someone tapped "Let me know if it opens up" for a full time | You see it in **Waiting for a table to open up** (Clients › Reservations and What you sell › Reservations): the day, the time, for how many guests and how many are waiting, without names. **Today** shows it when it is for today. Nothing to do: if a table at that time is cancelled, or you add tables, we offer it to the first in line and hold it for a few minutes. |
| You want to tell the customer something | **Message**, in the reservation's detail: it opens the conversation in Messages. It needs the "Messages" permission. You can do it while the table is live and up to 7 days later. |
| The customer cancels their table or request, or says “No, thanks” to the other time you proposed | You get a notice (“A table was cancelled”), with no SMS, in the “reservations” group of What we notify you about. The table is free again. |
| The customer says they are running late | You get a notice (“Running late”) with how many minutes, with no SMS, and you see it in the reservation detail. |
| The customer cancels late | You see it in the history as a late cancellation. There is no charge, unless that table has a card guarantee. |
| You ask for a **card as a guarantee** (when available in your city) | In Rules you choose how much per person (up to $25) and from how many guests. You need card payments on. Nothing is charged when booking. Your changes apply to new reservations. |
| They do not show up, or cancel late, with a guarantee | The customer is told and has 48 hours to reply. With no reply, it is charged once and goes in your next payout. If they disagree, the charge is put on hold and To’Latino decides; if nobody decides within 7 days, there is no charge. |
| You mark “No-show” more than 48 hours after the reservation | There is no charge anymore. |
| You cancel, change the time or correct it with “They did come” | There is no charge. If it was already charged, it is refunded in full. |
| You want to waive the charge | In the reservation, **Remove the charge**. If it was already charged, **Refund**: it goes back to the customer’s card in full (done by someone who manages Payouts). |
| The bank declines the charge | We tell you. It is not tried again. |
| The customer asks to change a confirmed reservation | It shows in **Today** with "CHANGE ASKED" (and you get a notice). In the detail: the time, people and area they ask for, **Accept the change** or **Can't**. Their current reservation stays in place until you reply. |
| You do not reply to the change within 30 minutes of being open (or the time arrives) | It closes by itself and the reservation stays as it was. |
| You accept a change and you no longer have a table at that time | It does not let you accept: use "Can't." |
| You tap "No-show" too early | Not allowed: it can be marked once the reservation time plus the minutes you hold the table has passed. The detail says from what time. "Arrived" can be marked from the day of the reservation. |
| You have "Confirm instantly" | Changes with a free table are made automatically; you see it in the history. |
| Two people on your team tap at the same time | The first one wins; the other sees "This reservation has already changed." |
| Save with no tables, no shift or no days | Not allowed: it says what is missing. |
| You tap "Table ready" and they do not reply within 10 minutes | It shows **NO REPLY**. Nothing is removed by itself: you decide **Seated** or **Remove**. |
| The customer taps "On my way" | Their row shows **ON THE WAY**. |
| You remove someone from the list | If they joined in the app, they get a notice. |
| You add someone at the door | Only while your hours say you are open. Just their name, no phone number: you call that person yourself. The name is deleted after 24 hours. |
| You close with people still on the list | The list closes by itself and those from the app are told. |
| You turn the list off with people on it | Nobody else joins; those on it stay in **Today** until you seat or remove them. |
| Free plan | The Reservations row shows with a Pro lock. |
| To'Latino paused your Reservations | A notice with the reason; the tab and today's list do not show on your page (the ones already made stay). |
| You turn Reservations off | The tab stops showing; you can turn it on again. |

Every step is recorded in the audit log with who did it. Replying and marking arrivals needs the "Today and orders" permission; the settings,
"What you sell."

### FAQ
**Does To'Latino charge for reservations?** No. No fee and no commission.

**Do I see the customer’s card?** No. You see how much the guarantee is and where it stands, never the card.

**Can a confirmed reservation be changed?** The customer asks for it from their reservation; you accept it or not from the detail. If you cannot,
everything stays as it was.
