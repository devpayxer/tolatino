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
  - En una solicitud, **Otra hora** abre los días y las horas con mesa para ese grupo: eliges una y se la propones.
  - En una confirmada: **Proponer otra hora**, **Retirar la propuesta** y **Cancelar reservación** (con el motivo, que el cliente lee).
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

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| No respondes en 30 minutos (o llega la hora) | La solicitud se cierra sola: **SIN RESPUESTA**. Te llega un aviso («Una solicitud de mesa venció», sin SMS, en el grupo «reservas» de Lo que te avisamos) y el cliente recibe el suyo, una vez cada uno. |
| «Otra hora» sin ninguna hora libre cerca | Te dice que uses «No hay mesa». |
| Propones otro día y hora desde el detalle | El cliente tiene un plazo para contestar (el detalle lo dice). La mesa que propones queda guardada mientras tanto. Máximo 3 propuestas por reservación y una a la vez. |
| La reservación ya estaba confirmada | Sigue a su hora. Si el cliente acepta, se mueve; si dice que no, no contesta o retiras la propuesta, queda como estaba. |
| Cancelas una confirmada | Escribes el motivo, el cliente recibe un aviso y la mesa queda libre. No hay depósito que devolver. |
| El cliente no contesta la otra hora de una solicitud a tiempo (15 minutos si la mandaste desde la lista) | Se cierra sola y la mesa queda libre. Te llega un aviso («Venció la otra hora») y el cliente recibe el suyo, una vez cada uno. No hay cargo para nadie. |
| El cliente cancela tarde | Lo ves en el historial como cancelación tardía. No hay cargo para nadie. |
| El cliente pide cambiar una reservación confirmada | Sale en **Hoy** con «PIDE CAMBIO» (y te llega un aviso). En el detalle: la hora, personas y área que pide, **Aceptar el cambio** o **No se puede**. Su reservación actual sigue en pie hasta que respondas. |
| No respondes al cambio en 30 minutos (o llega la hora) | Se cierra solo y la reservación queda como estaba. |
| Aceptas un cambio y ya no tienes mesa a esa hora | No deja aceptarlo: usa «No se puede». |
| Tocas «No llegaron» antes de tiempo | No se puede: se marca cuando pasa la hora de la reservación más los minutos que guardas la mesa. El detalle dice desde qué hora. «Llegaron» se marca desde el día de la reservación. |
| Tienes «Confirmar al instante» | Los cambios con mesa libre se hacen solos; lo ves en el historial. |
| Dos de tu equipo tocan a la vez | Gana el primero; el otro ve «Esta reservación ya cambió». |
| Guardar sin mesas, sin turno o sin días | No deja: dice qué falta. |
| Plan Free | La fila de Reservaciones sale con candado Pro. |
| To’Latino pausó tus Reservaciones | Aviso con el motivo; la pestaña no sale en tu página (las hechas siguen). |
| Apagas Reservaciones | La pestaña deja de salir; puedes encenderla otra vez. |

Cada paso queda en la auditoría con quién lo hizo. Responder y marcar llegadas pide el permiso «Hoy y pedidos»; los
ajustes, «Lo que vendes».

## Preguntas frecuentes
**¿To’Latino cobra por las reservaciones?** No. Sin cargo ni comisión.

**¿Se puede cambiar una reservación ya confirmada?** El cliente lo pide desde su reservación; tú lo aceptas o no desde el
detalle. Si no puedes, todo queda como estaba.

## English

### What it does
- **Today:** table requests arrive in **Awaiting you** next to the orders, with **Confirm**, **Other time** (it proposes to the customer the
  nearest free time: ±30, ±60 or +90 min) and **No table**. Today's (confirmed, seated, another time proposed) go to **Today in your agenda**.
- **Detail:** customer (or in whose name), when, people, area, note, occasion, what they need, whether they warned they are arriving late, the
  **history** and what comes next: **Arrived · seated** / **No-show** → **Left · table free**.
  - On a request, **Other time** opens the days and times with a table for that group: pick one and propose it.
  - On a confirmed one: **Propose another time**, **Withdraw the proposal** and **Cancel reservation** (with the reason, which the customer reads).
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

### What happens in each case
| Case | What happens |
|---|---|
| You do not reply within 30 minutes (or the time arrives) | The request closes by itself: **NO REPLY**. You get a notice («A table request expired», no SMS, in the «reservations» group of What we tell you) and the customer gets theirs, once each. |
| "Other time" with no free time nearby | It tells you to use "No table." |
| You propose another day and time from the detail | The customer has a deadline to answer (the detail shows it). The table you propose is held meanwhile. Up to 3 proposals per reservation, one at a time. |
| The reservation was already confirmed | It keeps its time. If the customer accepts, it moves; if they decline, do not answer or you withdraw it, it stays as it was. |
| You cancel a confirmed one | You write the reason, the customer gets a notice and the table opens up. There is no deposit to refund. |
| The customer does not answer the other time on a request in time (15 minutes if you sent it from the list) | It closes by itself and the table is free again. You get a notice («The other time expired») and the customer gets theirs, once each. No charge for anyone. |
| The customer cancels late | You see it in the history as a late cancellation. There is no charge for anyone. |
| The customer asks to change a confirmed reservation | It shows in **Today** with "CHANGE ASKED" (and you get a notice). In the detail: the time, people and area they ask for, **Accept the change** or **Can't**. Their current reservation stays in place until you reply. |
| You do not reply to the change within 30 minutes (or the time arrives) | It closes by itself and the reservation stays as it was. |
| You accept a change and you no longer have a table at that time | It does not let you accept: use "Can't." |
| You tap "No-show" too early | Not allowed: it can be marked once the reservation time plus the minutes you hold the table has passed. The detail says from what time. "Arrived" can be marked from the day of the reservation. |
| You have "Confirm instantly" | Changes with a free table are made automatically; you see it in the history. |
| Two people on your team tap at the same time | The first one wins; the other sees "This reservation has already changed." |
| Save with no tables, no shift or no days | Not allowed: it says what is missing. |
| Free plan | The Reservations row shows with a Pro lock. |
| To'Latino paused your Reservations | A notice with the reason; the tab does not show on your page (the ones already made stay). |
| You turn Reservations off | The tab stops showing; you can turn it on again. |

Every step is recorded in the audit log with who did it. Replying and marking arrivals needs the "Today and orders" permission; the settings,
"What you sell."

### FAQ
**Does To'Latino charge for reservations?** No. No fee and no commission.

**Can a confirmed reservation be changed?** The customer asks for it from their reservation; you accept it or not from the detail. If you cannot,
everything stays as it was.
