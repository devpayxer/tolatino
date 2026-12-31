# Panel › Eventos › Puerta: porteros y reglas, en vivo, historial, mesas y cierre · Dashboard › Events › Door: staff and rules, live, history, tables and close-out

_Pantallas: **Panel › Eventos › el evento › Modo puerta** (`/panel/{negocio}/eventos?det=door:{evento}@{fecha}`), con cinco pestañas: **Porteros y reglas** (`.reglas`) ·
**En vivo** (`.vivo`, la de siempre) · **Historial** (`.historial`) · **Mesas** (`.mesas`) · **Cierre** (`.cierre`). Parte «Eventos» del equipo (el dueño siempre).
Teléfono y escritorio. Versión: 10 dic 2026. Audiencia: negocio. Tema: panel._

## Qué hace
- **Porteros y reglas** (también está en la ficha del evento, es la misma pieza):
  - **Porteros**: **Agregar** → nombre, su teléfono y en qué eventos escanea (solo este o todos tus eventos) → **Invitar**. Le llega un **SMS con un código de 7 días**
    que solo sirve con ese teléfono (también lo ves en el panel para dictárselo). Entra a To'Latino Puerta con **su propia cuenta** y escribe el código. Cada portero dice
    ACTIVO o INVITADO y los últimos 4 de su teléfono. A uno INVITADO le puedes **Mandar el código otra vez**: le llega por el mismo SMS (el mismo código si sigue
    vigente; si venció, uno nuevo de 7 días), hasta 3 veces al día. **Quitar** pide el motivo y su puerta se cierra al momento.
  - **Reglas de puerta**: **se puede salir y volver a entrar**; **pedir ID** (en eventos con edad mínima); **avisarme al 90 % del aforo** (un **push** a ti y en la campana
    del panel, una vez por noche, y el aviso ámbar en tu monitor y en cada puerta; **apagado no hay aviso**: ni push ni ámbar; al 100 % la puerta igual dice que se llenó);
    **detener la entrada al 100 %** (viene **encendido de fábrica**: la puerta deja de marcar hasta que salga
    alguien; apagado, deja pasar aunque se llene).
  - **Hora de cerrar la puerta**: sin hora o 1, 2 o 3 horas después de empezar; la elegida dice la hora (por ejemplo «3 h después · 12:00 AM»). Después de esa hora la puerta
    no deja entrar a nadie nuevo.
  - **Aforo por puerta**: un tope para cada puerta (VIP, Terraza…). **Mesas · lo que se entrega en la puerta**: pulsera, paquete de botella… con cuántas por persona o
    por mesa y a quién le tocan; se encienden y se apagan (nunca se borran).
- **En vivo**: las cifras se ponen al día solas. **Alerta de aforo** (ámbar al llegar al aviso, roja al 100 %) con **Subir el aforo**; cuatro cifras (adentro, entraron,
  faltan, rechazados); **entradas por hora**; **por puerta** (adentro de cuántos, rechazados, casi llena); **por portero** (cada puerta es un teléfono: lo que subió sin
  conexión, los repetidos, el reloj; **Cerrar su puerta** y **Revocar este teléfono**); **incidencias** (**Cerrar** o **Escalar a To'Latino** con motivo) y las **mesas**.
  También puedes **escanear desde aquí**.
- **Historial**: cada escaneo con su hora, persona (nombre e inicial), boleto (tipo y últimos 4), resultado (también SALIÓ y A MANO), puerta, portero y cómo (QR, a mano
  con su motivo, sin conexión, grupo; en un repetido, por qué puerta y a qué hora entró la primera vez). Filtros con su cifra: **Todo, Entradas, Salidas, Rechazados,
  Repetidos, A mano, Sin conexión** (las mismas cifras que el monitor), y por **puerta y portero**. El **buscador** busca en toda la noche (nombre, los últimos 4 del código
  o el portero), no solo en lo que ya cargaste. Del más nuevo al más viejo, de a 50 (en computadora, una tabla con páginas; en el teléfono,
  **Ver más**). **No se edita ni se borra.** **Exportar CSV** baja el historial.
- **Mesas**: las mesas de la noche con quién llegó, su número, cuántos entraron y lo que se le entregó. Tú y tu equipo también pueden marcar aquí la **llegada** y las
  **entregas** (uno más, uno menos); lo que marca un portero aparece al momento y viceversa.
- **Cierre**: el reporte de la noche (entraron, no vinieron, pico adentro por hora, rechazados, por puerta y portero, resumen por tipo, a mano, mesas, incidencias, sin
  conexión) y dos descargas **CSV**: **lista de asistencia** y **cierre de la noche**.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Subes el aforo (o lo bajas) | Pide el **motivo**. Queda en el registro del negocio: quién, cuándo, el aforo de antes y el de ahora, y el motivo. Lo ve To'Latino. |
| El aforo llega al aviso (90 % si no lo cambias) | Te llega **un push** (y queda en la campana del panel) una sola vez esa noche por aforo, aunque entren por varias puertas a la vez (si subes el aforo, al llegar al 90 % del nuevo te avisa otra vez; si el aviso no pudo salir, la siguiente entrada lo vuelve a intentar); nota ámbar en el monitor y en cada puerta, con «Subir el aforo». Nunca por SMS. |
| Apagas «Avisarme al 90 %» | No sale ningún aviso (ni push ni ámbar). El % queda guardado para cuando lo vuelvas a encender. Queda en el registro del negocio. |
| Mandas el código otra vez | Le llega por SMS al teléfono con que lo invitaste (tú no ves el teléfono, solo los últimos 4). Si el código venció, recibe uno nuevo y el viejo deja de servir. Queda en el registro del negocio. |
| Mandas el código más de 3 veces en un día | «Ya le mandaste el código varias veces hoy. Prueba mañana.» No sale ningún SMS más. |
| Tus porteros contaron o escanearon sin señal y se pasó el aforo | Quien ya entró **se queda adentro** y cuenta al volver la señal. El panel dice por cuántos se pasó, en el evento y en cada puerta. Con señal no entra nadie más hasta que haya lugar. |
| Cierras una puerta y ese teléfono tenía personas contadas sin subir | Suben al volver la señal y cuentan. (Si **revocas** el teléfono, no.) |
| El aforo llega al 100 % con el freno encendido | La puerta no deja entrar a nadie hasta que salga alguien; dos escaneos a la vez nunca pasan del aforo. Si no pusiste aforo, frena en el del evento (con boletos: lo que se puede vender, mesas incluidas; las cortesías salen de ese cupo). |
| Apagas el freno | La puerta deja pasar aunque se llene. Queda anotado en el registro del negocio. |
| Cambias la hora de cerrar | Vale desde ese momento en todas las puertas; el portero ve «La puerta ya cerró» después de esa hora. |
| Escalas una incidencia a To'Latino | Pide un motivo. Pasa a la cola de To'Latino (seguridad, 4 horas; lo demás, 24). Ves su estado, su plazo y lo que To'Latino te escriba; puedes **responder**. Una vez escalada no se puede cerrar desde aquí. **Nunca ves la nota interna** del equipo de To'Latino. |
| Revocas un teléfono | La puerta se cierra en el acto, el teléfono borra su lista en la próxima señal y lo que no haya subido ya no cuenta. Queda quién y por qué. |
| Cierras la puerta de un portero | Se le corta en su próxima acción; lo que escaneó sin señal todavía sube. |
| Exportas un CSV | Baja el archivo sin **teléfonos, correos ni montos**. Cada descarga queda anotada (quién, cuándo, cuántas filas). |
| Apagas lo que se entrega | La puerta deja de pedirlo; lo ya entregado queda en el historial. |
| Un portero marca lo mismo que tú | Cuenta una sola vez (cada marca lleva su identificador). |

## Preguntas frecuentes
- **¿El portero ve lo que pagó cada quien?** No. Solo el nombre y la inicial, el tipo de boleto y los últimos 4 del código. Ni aquí ni en los CSV salen teléfonos, correos ni montos.
- **¿Se puede borrar o corregir el historial?** No: cada escaneo queda como pasó. Si una decisión cambia (por ejemplo, un repetido sin conexión), se anota aparte.
- **¿Por qué el aviso «al 90 %» tiene un interruptor?** Apagado, no te llega ningún aviso. Al 100 % la puerta igual dice que se llenó (y, con el freno, no deja pasar). El aforo, el freno y el aviso son tuyos, y cada cambio queda en el registro.
- **¿El aviso me llega por SMS?** No: por push y en la campana del panel. Si en el panel apagaste los avisos del grupo Eventos, este tampoco llega.
- **¿Qué aforo cuenta?** El que pongas con «Subir el aforo»; si no pones uno, el de lo vendido (boletos y mesas) o el del evento.
- **¿Puedo mandar el código otra vez?** Sí: **Mandar el código otra vez** en el portero INVITADO, hasta 3 veces al día (To'Latino puede cambiar ese tope).

## English

### What it does
- **Staff and rules** (also in the event card, it is the same piece):
  - **Door staff**: **Add** → name, their phone and which events they scan (only this one or all your events) → **Invite**. They get a **text with a 7-day code** that only works
    with that phone (you also see it in the dashboard to read it out). They sign in to To'Latino Door with **their own account** and type the code. Each person shows ACTIVE or INVITED
    and the last 4 of their phone. For someone INVITED you can **Send the code again**: it arrives by the same text (the same code if still valid; if it expired, a new 7-day one),
    up to 3 times a day. **Remove** asks for a reason and their door closes right away.
  - **Door rules**: **re-entry allowed**; **check ID** (in events with a minimum age); **alert me at 90% of capacity** (a **push** to you and in the dashboard bell, once a night, plus an amber
    notice on your monitor and at each door; **off means no alert**: no push and no amber; at 100% the door still says it is full); **stop entry at 100%** (**on from the start**: the door stops marking until someone leaves; off, it lets people in even when full).
  - **Door closing time**: no time, or 1, 2 or 3 hours after the start; the chosen one shows the time (for example «3 h after · 12:00 AM»). After that time the door lets no new one in.
  - **Capacity by door**: a cap for each door (VIP, Terrace…). **Tables · what the door hands out**: wristband, bottle package… how many per person or per table and who gets them;
    turn them on and off (they are never deleted).
- **Live**: the figures update by themselves. **Capacity alert** (amber at the alert level, red at 100%) with **Raise capacity**; four figures (inside, came in, to come, rejected);
  **entries by hour**; **by door** (inside of how many, rejected, almost full); **by door staff** (each door is a phone: what uploaded offline, the repeats, the clock; **Close their
  door** and **Revoke this phone**); **incidents** (**Close** or **Escalate to To'Latino** with a reason) and **tables**. You can also **scan from here**.
- **History**: every scan with its time, person (name and initial), ticket (type and last 4), result (also OUT and BY HAND), door, door staff and how (QR, by hand with its reason,
  offline, group; for a repeat, which door and what time it first came in). Filters with their count: **All, Entries, Exits, Rejected, Repeated, By hand, Offline** (the same figures
  as the monitor), and by **door and staff**. The **search** covers the whole night (name, the last 4 of the code or the staff member), not only what you already loaded. Newest first, 50 at a time (on a computer, a table with pages; on the phone, **See more**). **It cannot be edited or deleted.**
  **Export CSV** downloads the history.
- **Tables**: tonight's tables with who arrived, their number, how many came in and what was handed out. You and your team can also mark the **arrival** and the **handouts** here (one more,
  one fewer); what door staff mark shows up right away and the other way around.
- **Close-out**: the night's report (came in, no-shows, peak inside by hour, rejected, by door and staff, summary by type, by hand, tables, incidents, offline) and two **CSV** downloads:
  **attendance list** and **night close-out**.

### What happens in each case
| Case | What happens |
|---|---|
| You raise (or lower) the capacity | It asks for the **reason**. It goes in the business log: who, when, the old and new capacity, and the reason. To'Latino can see it. |
| Capacity reaches the alert level (90% unless you change it) | You get **one push** (and it stays in the dashboard bell) only once that night per capacity, even if people come in through several doors at once (if you raise the capacity, you get it again at 90% of the new one; if the alert could not go out, the next entry tries again); amber note on the monitor and at each door, with «Raise capacity». Never by text. |
| You turn off «Alert me at 90%» | No alert goes out (no push, no amber). The % is kept for when you turn it back on. It goes in the business log. |
| You send the code again | It arrives by text at the phone you invited (you do not see the phone, only the last 4). If the code expired, they get a new one and the old one stops working. It goes in the business log. |
| You send the code more than 3 times in a day | «You already sent the code several times today. Try tomorrow.» No more texts go out. |
| Capacity reaches 100% with the stop on | The door lets no one in until someone leaves; two simultaneous scans never go over capacity. If you set no capacity, it stops at the event's own (with tickets: what can be sold, tables included; comps come out of that stock). |
| You turn the stop off | The door lets people in even when full. It is noted in the business log. |
| You change the closing time | It applies from that moment on every door; door staff see «The door already closed» after that time. |
| You escalate an incident to To'Latino | It asks for a reason. It goes to To'Latino's queue (security, 4 hours; the rest, 24). You see its status, its deadline and what To'Latino writes you; you can **reply**. Once escalated it cannot be closed from here. **You never see the internal note** from To'Latino's team. |
| Your door staff counted or scanned offline and it went over capacity | Whoever got in **stays in** and is counted when the signal is back. The dashboard says by how many it went over, for the event and for each door. With signal, nobody else gets in until there is room. |
| You close a door and that phone had people counted and not uploaded | They upload when the signal is back, and they count. (If you **revoke** the phone, they do not.) |
| You revoke a phone | The door closes at once, the phone wipes its list on the next signal and anything not uploaded no longer counts. Who and why are kept. |
| You close a staff member's door | It cuts off on their next action; what they scanned offline can still upload. |
| You export a CSV | It downloads the file with no **phones, emails or amounts**. Every download is logged (who, when, how many rows). |
| You turn off a handout | The door stops asking for it; what was already handed out stays in the history. |
| A door staff member marks the same as you | It counts once (every mark carries its own identifier). |

### FAQ
- **Does door staff see what each person paid?** No. Only the name and initial, the ticket type and the last 4 of the code. Neither here nor in the CSVs are phones, emails or amounts shown.
- **Can the history be deleted or corrected?** No: every scan stays as it happened. If a decision changes (for example, an offline repeat), it is noted separately.
- **Why does the «at 90%» alert have a switch?** Off, you get no alert. At 100% the door still says it is full (and, with the stop on, lets no one in). Capacity, the stop and the alert are yours, and every change is logged.
- **Does the alert come by text?** No: by push and in the dashboard bell. If you turned off the Events group of notifications in the dashboard, this one does not arrive either.
- **Which capacity counts?** The one you set with «Raise capacity»; if you set none, what was sold (tickets and tables) or the event's own.
- **Can I send the code again?** Yes: **Send the code again** on the INVITED staff member, up to 3 times a day (To'Latino can change that limit).
