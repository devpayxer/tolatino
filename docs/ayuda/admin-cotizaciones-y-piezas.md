# Super Admin: Cotizaciones y piezas · Super Admin: Quotes and parts

_Pantallas: **Super Admin › Colas › Cotizaciones y piezas** (`/admin/colas/cotizaciones`) y **Sistema › Configuración › Hogar y Auto**. Teléfono y escritorio.
Ver: permiso de Colas. Cerrar: permiso de Colas para aprobar. Versión: 24 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Lista las **cotizaciones a hasta 3 negocios** y las **preguntas por una pieza** de la ciudad que elegiste arriba, las más nuevas primero. **Ver más** trae las siguientes.
  Cada renglón dice el número, si es cotización o pieza, el rubro (Auto u Hogar), el servicio, cuántos negocios la tienen y cuántos respondieron.
- Estados: **ESPERANDO**, **CON RESPUESTAS**, **ELEGIDA**, **VENCIDA**, **CERRADA**, **SIN NEGOCIO** y **TOMADA**. **TUYA** marca la que es de tu cuenta o va a un negocio tuyo.
- Al abrir una ves **ESTADO**, **PEDIDA**, **PERSONA** (nombre con inicial), **VEHÍCULO**, **PIEZA**, **VA POR SEGURO**, **NEGOCIOS**, la nota, **SUS RESPUESTAS**, las
  **FOTOS** y **LO QUE RESPONDIÓ CADA NEGOCIO**. **Nunca ves el teléfono, la dirección, la placa ni el VIN.**
- **Cerrar la solicitud** con un motivo de una lista y una nota interna. Es lo único que se puede hacer desde aquí: no se edita ni se responde por un negocio.
- En **Configuración › Hogar y Auto** están los topes y los dos interruptores de esta función.
- **El total de una cita reservada con una cotización** es lo que contestó el negocio. **Transacciones**, el buscador, la ficha del negocio y Soporte dicen lo mismo que ven la persona y el
  negocio: un precio, un rango («$600–$800») o «Desde $165» mientras falte un precio aprobado. La descarga de Transacciones también lo escribe así.

## Cómo se usa
1. Abre **Colas › Cotizaciones y piezas** y toca la solicitud.
2. Revisa lo que mandó la persona y lo que respondió cada negocio.
3. Si no cumple las reglas, toca **Cerrar la solicitud**. Elige el **MOTIVO PARA LA PERSONA Y LOS NEGOCIOS**: **No cumple las reglas de la plataforma**, **Pide o
   comparte datos que no van aquí**, **Está repetida** o **Se mandó por error**. Escribe tu nota interna (de 3 a 300 letras; hay una plantilla, «Revisada contra las
   reglas del servicio») y confirma.
4. La solicitud queda cerrada para todos los negocios. Se le avisa a la persona («To'Latino cerró tu solicitud {número}. Motivo: …») y a cada negocio que la tenía
   viva («To'Latino cerró la solicitud {número}: ya no hay nada que responder. Motivo: …»). La persona ve en su estado **CERRADA**, «La cerró el equipo de To'Latino»
   y el motivo. El motivo lo ven la persona y los negocios; **la nota interna no**: queda solo en la auditoría, con el antes y el después y quién la cerró.

Para cambiar un tope o un interruptor: **Sistema › Configuración › Hogar y Auto**, toca el valor, escribe el nuevo, elige el motivo y **Guardar**.
- **a cuántos negocios va** (`sol_pq_n`, de fábrica 3; de 1 a 3: nunca más de 3, ni la base lo deja);
- **cuántas abiertas por persona** (`sol_pq_abiertas`, 3; 1 a 10);
- **cuántas pide una persona al día** (`sol_pq_dia`, 5; 1 a 20);
- **cuántas recibe un negocio al día** (`sol_pq_max_neg`, 20; 1 a 200): el negocio que llegó a su tope no sale como opción;
- **Preguntar por una pieza · horas para responder** (`sol_pz_h`, 24; 2 a 72);
- **Preguntar por una pieza · horas que vale el precio** (`sol_pz_vale_h`, 48; 12 a 168): también lo que se guarda apartada;
- **Auto · cotizar a hasta 3 talleres** (`sol_pq_auto`) y **Auto · preguntar por una pieza** (`sol_pz`): 1 = encendido, 0 = apagado.

Hogar tiene los suyos, contados aparte de los de Auto (presupuestos y pre-estimados de Hogar suman juntos):
- **Hogar · presupuesto a hasta 3 negocios** (`sol_pq_hogar`): 1 = encendido, 0 = apagado. El pre-estimado a un negocio sigue;
- **a cuántos negocios va** (`sol_hg_n`, 3; 1 a 3), **cuántas abiertas por persona** (`sol_hg_abiertas`, 3; 1 a 10), **cuántas manda una persona al día** (`sol_hg_dia`, 5; 1 a 20)
  y **cuántas recibe un negocio al día** (`sol_hg_max_neg`, 20; 1 a 200).

El plazo de la cotización es el de **Presupuesto a hasta 3 · horas para responder** (`sol_pq_h`, 48; 12 a 120).

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Tu rol no tiene permiso para aprobar | Ves la lista y el detalle; en vez del botón: «Tu rol ve la solicitud, pero no la cierra: lo hace quien modera.» |
| La solicitud es tuya o va a un negocio tuyo | No la cierras: «Esta solicitud es tuya o va a un negocio tuyo: lo decide otra persona del equipo.» Cuenta también una cuenta que se juntó con la tuya. |
| La ciudad no es de las de tu rol | «Esa solicitud ya no está.» |
| Ya la eligió la persona (cita o apartado) | No se cierra: «Esta solicitud ya cambió: ya no se puede cerrar.» |
| Ya venció | No se cierra: «Esta solicitud ya venció: no hay nada que cerrar.» |
| Ya estaba cancelada o cerrada | Dice «Esta solicitud ya no está abierta: no hay nada que cerrar.» |
| Falta el motivo o la nota | «Elige el motivo: es lo que ven la persona y los negocios.» o «Escribe tu nota (de 3 a 300 letras): queda en la auditoría.» No se cierra. |
| Dos personas del equipo la cierran a la vez | Gana una; la otra ve que ya cambió. Nada se pierde: la solicitud pasa a cerrada y nada se borra. |
| Apagas un interruptor | Al momento la ficha deja de ofrecer **Pedir a hasta 3** o **Preguntar por una pieza**; quien ya la tenía abierta ve «Por ahora no se puede pedir cotización a varios talleres.» o «Por ahora no se puede preguntar por una pieza en la app.» Lo ya pedido sigue su curso. |
| Una persona llega a un tope | Ve el mensaje del tope (abiertas o del día) y no se manda. Los **Mandar otra vez** cuentan en el día. |
| Un valor fuera de sus límites | No se guarda; dice el mínimo y el máximo. La base también lo rechaza. |

**Quién ve qué (para moderar).** Tú ves el nombre con la inicial, el vehículo, las respuestas, la nota y las fotos de la solicitud. Un negocio ve lo mismo solo mientras
su aviso está vivo (sin responder dentro de su plazo, o respondido mientras su precio vale) o si la persona lo elige; nunca ve el teléfono ni la dirección antes. La placa y
el VIN solo se piden si ese tipo de servicio los pide, y a ti nunca te salen aquí. Al borrar la cuenta de la persona se borra lo que escribió.

**Los plazos y topes de esta página** son los de hoy: se fijan en Configuración y cada pantalla dice el que vale en ese momento. Cada cambio queda en la auditoría con
**antes → después**, quién y el motivo.

## Preguntas frecuentes
**¿Puedo ver el teléfono o la dirección de la persona?** No, desde aquí nunca.
**¿Se puede reabrir una solicitud cerrada?** No. Nada se borra, pero una cerrada no se reabre: la persona puede pedir otra.
**¿Qué ve la persona de mi nota interna?** Nada. Solo ve el motivo que elegiste.
**¿Dónde queda lo que cerré?** En la auditoría, con la acción «solicitud.cerrar», el motivo y tu nota.

## English

### What it does
- Lists the **quotes to up to 3 businesses** and the **part requests** of the city you chose above, newest first. **See more** brings the next ones. Each row says the
  number, whether it is a quote or a part, the category (Auto or Home), the service, how many businesses have it and how many replied.
- Statuses: **WAITING**, **ANSWERED**, **CHOSEN**, **EXPIRED**, **CLOSED**, **NO BUSINESS** and **TAKEN**. **YOURS** marks one from your account or sent to a business of yours.
- When you open one you see **STATUS**, **SENT**, **PERSON** (name with initial), **VEHICLE**, **PART**, **INSURANCE CLAIM**, **BUSINESSES**, the note, **THEIR ANSWERS**,
  the **PHOTOS** and **WHAT EACH BUSINESS REPLIED**. **You never see the phone, the address, the plate or the VIN.**
- **Close the request** with a reason from a list and an internal note. It is the only thing you can do from here: you do not edit or reply for a business.
- In **Settings › Home and Auto** are the limits and the two switches for this feature.
- **The total of a booking made with a quote** is what the business answered. **Transactions**, the search, the business page and Support say the same as the person and the business see:
  a price, a range (“$600–$800”) or “From $165” while an approved price is still missing. The Transactions download writes it the same way.

### How to use it
1. Open **Queues › Quotes and parts** and tap the request.
2. Review what the person sent and what each business replied.
3. If it does not follow the rules, tap **Close the request**. Pick the **REASON FOR THE PERSON AND THE BUSINESSES**: **It does not follow the platform rules**,
   **It asks for or shares details that do not belong here**, **It is a duplicate** or **It was sent by mistake**. Write your internal note (3 to 300 characters; there is
   a template, «Checked against the service rules») and confirm.
4. The request closes for every business. The person is told («To'Latino closed your request {number}. Reason: …») and so is each business that had it alive
   («To'Latino closed request {number}: there is nothing left to reply to. Reason: …»). The person sees **CLOSED** in their status, «Closed by the To'Latino team» and the
   reason. The person and the businesses see the reason; **the internal note they do not**: it stays only in the audit log, with before and after and who closed it.

To change a limit or a switch: **System › Settings › Home and Auto**, tap the value, type the new one, pick the reason and **Save**.
- **how many businesses get it** (`sol_pq_n`, factory 3; 1 to 3: never more than 3, the database does not allow it either);
- **how many open per person** (`sol_pq_abiertas`, 3; 1 to 10);
- **how many one person can send a day** (`sol_pq_dia`, 5; 1 to 20);
- **how many one business gets a day** (`sol_pq_max_neg`, 20; 1 to 200): a business at its limit does not show as an option;
- **Ask for a part · hours to reply** (`sol_pz_h`, 24; 2 to 72);
- **Ask for a part · hours the price is good for** (`sol_pz_vale_h`, 48; 12 to 168): also how long the part is held;
- **Auto · quote from up to 3 shops** (`sol_pq_auto`) and **Auto · ask for a part** (`sol_pz`): 1 = on, 0 = off.

Home has its own, counted apart from Auto (Home estimates and pre-estimates add up together):
- **Home · estimates from up to 3 businesses** (`sol_pq_hogar`): 1 = on, 0 = off. The pre-estimate to one business carries on;
- **how many businesses get it** (`sol_hg_n`, 3; 1 to 3), **how many open per person** (`sol_hg_abiertas`, 3; 1 to 10), **how many one person sends a day** (`sol_hg_dia`, 5; 1 to 20)
  and **how many one business gets a day** (`sol_hg_max_neg`, 20; 1 to 200).

The quote deadline is **Quote from up to 3 · hours to reply** (`sol_pq_h`, 48; 12 to 120).

### What happens in each case
| Case | What happens |
|---|---|
| Your role cannot approve | You see the list and the detail; instead of the button: «Your role sees the request but does not close it: whoever moderates does.» |
| The request is yours or goes to a business of yours | You do not close it: «This request is yours or goes to a business of yours: another team member decides it.» An account merged with yours counts too. |
| The city is not one of your role's | «That request is no longer there.» |
| The person already chose (appointment or hold) | It does not close: «This request already changed: it can no longer be closed.» |
| It already expired | It does not close: «This request already expired: there is nothing to close.» |
| It was already cancelled or closed | It says «This request is no longer open: there is nothing to close.» |
| The reason or the note is missing | «Choose the reason: it is what the person and the businesses see.» or «Write your note (3 to 300 characters): it stays in the audit log.» It does not close. |
| Two team members close it at once | One wins; the other sees it already changed. Nothing is lost: the request becomes closed and nothing is deleted. |
| You turn a switch off | Right away the page stops offering **Ask up to 3** or **Ask about a part**; whoever had it open sees «Asking several shops for a quote is not available right now.» or «Asking for a part in the app is not available right now.» What was already asked carries on. |
| A person reaches a limit | They see the limit message (open or daily) and it is not sent. **Send again** counts in the day. |
| A value out of its limits | It is not saved; it says the minimum and the maximum. The database rejects it too. |

**Who sees what (to moderate).** You see the name with initial, the vehicle, the answers, the note and the photos of the request. A business sees the same only while its
alert is alive (not yet replied within its deadline, or replied while its price is good) or if the person chooses it; it never sees the phone or the address before. The plate and
the VIN are only asked for when that kind of service asks for them, and you never see them here. When the person's account is deleted, what they wrote is deleted.

**The deadlines and limits on this page** are today's: they are set in Settings and each screen says the one that applies at that moment. Each change goes in the audit log with
**before → after**, who and the reason.

### FAQ
**Can I see the person's phone or address?** No, never from here.
**Can a closed request be reopened?** No. Nothing is deleted, but a closed one is not reopened: the person can ask again.
**What does the person see of my internal note?** Nothing. They only see the reason you chose.
**Where does what I closed stay?** In the audit log, with the action «solicitud.cerrar», the reason and your note.
