# Super Admin › Transacciones › Disputas con el banco · Bank disputes

_Pantallas: `/admin/transacciones/disputas` (la cola de 120 h) y el caso en Colas › Disputas con el banco. Permiso: ver con «Transacciones»; responder y
aceptar con «Transacciones: aprobar» (Finanzas y Admin). Versión: 21 nov 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Cuando un cliente reclama un cobro con su banco, Stripe nos avisa y la disputa entra a la cola **de 120 horas** con su **plazo del banco**. El negocio
  recibe el aviso; To'Latino responde.
- **Transacciones › Disputas**: cifras (falta responder, **vencen pronto**, el banco revisa, ganadas y perdidas en 90 días), filtros y una fila por
  disputa: el pedido, el monto, el motivo, el plazo (faltan N horas) y la **evidencia** (sin armar, lista o enviada). Toca la fila para abrir el caso.
- **El caso**: lo que tenemos del pedido (la línea de tiempo) y los **archivos para el banco**: el **recibo en PDF**, la **conversación con el cliente**
  (sin teléfonos) y la **constancia de entrega** con la línea de tiempo. **Responder con evidencia** arma los archivos, los sube por la API de archivos de
  Stripe y los manda junto con tu resumen **en un solo envío**. Si un archivo no sube, no se envía nada (inténtalo otra vez). **Aceptar devolución**
  cierra la disputa y el dinero vuelve al cliente.
  En una cita a domicilio, o de algo delicado, la conversación **no se manda** (puede llevar la dirección, cómo entrar o qué servicio era): el caso lo dice, y van el recibo
  y la constancia del servicio.
- **Expediente del tramo** (con «Transacciones: ver»): si la disputa es del cobro de un tramo de envío o Mandao, la fila trae «Ver el expediente del tramo»: la cotización
  aceptada (precio, ruta, hora pico, mal tiempo), cuándo se aceptó la lista de lo que no se manda, **los pasos del tramo con su hora** y **las fotos** (al recoger y en
  la puerta). Las fotos son privadas: «Ver foto» las abre por la ruta de siempre y **queda en la auditoría quién las vio**; una foto que ya se purgó dice «Ya se quitó».
  Nunca salen teléfonos, direcciones ni puntos del mapa. Solo de las ciudades de tu rol.
- **Tres días antes del plazo** (Configuración › Dinero), una disputa sin responder avisa al equipo.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Responder dos veces | No deja: «Esta disputa ya se respondió o se cerró». |
| Stripe no acepta la respuesta | No cambia nada; inténtalo otra vez. |
| La disputa cambió mientras respondías o aceptabas (el banco la cerró u otra persona la respondió) | Lo que llegó del banco no se pisa: «La disputa cambió mientras tanto (ahora: …)». Lo que mandaste a Stripe queda en la auditoría con el estado que encontró. Actualiza y mira el caso. |
| Stripe la pasa a «en revisión» por tu misma respuesta antes de anotarla | Se anota tu respuesta; el estado ya era el correcto. |
| El pedido no tiene foto de entrega | Va la constancia con la línea de tiempo (y, si el cliente dio su código de 4 cifras, lo dice). Cuando el repartidor tomó foto en la entrega y todavía está guardada, va también al banco como archivo aparte. |
| La disputa es de una cita | El recibo lleva lo reservado, cada trabajo aprobado, los extras, el descuento y el impuesto, y dice cuánto pasó por la app y cuánto se paga en persona. |
| Queda trabajo aprobado por cobrar de una cita en disputa | No se cobra mientras el banco decide, y te llega una alerta. Cuando el banco contesta se cobra solo, si la retención sigue viva. Si venció, resuélvelo con el negocio y la persona. |
| Resuelves una cita que nadie marcó y tiene una disputa abierta | No se cierra todavía y te llega una alerta que lo dice. Al contestar el banco se cierra sola con lo que resolviste. |
| El banco decide | Llega por Stripe: ganada (el dinero se queda) o perdida; el negocio recibe el resultado. Si su caso seguía abierto en la cola, se cierra solo (una vez), con el resultado y en la auditoría como «sistema». |
| Ganas la disputa de unos boletos y el evento se canceló (o la persona ya había pedido su dinero por el cambio de fecha) | El dinero no se queda: lo que quede de ese cobro **vuelve solo a la persona**, una vez. Ella lee por qué; el organizador lee que no le toca; la hoja de su ayuda dice «No la repitas» y queda en la auditoría. |
| Se cancela un evento con el cobro de unos boletos en disputa | La hoja de su ayuda dice que se espera al banco, sin plazo. Cuando cierra: ganada, vuelve todo lo que quede; perdida, nada más (ya lo devolvió el banco); si el banco devolvió **una parte**, vuelve solo el resto, una vez. Al organizador no se le paga nada. Si Stripe no hace ese resto, queda su alerta con ese monto. |
| El negocio cambió de dueño después de ese cobro | La disputa la lleva el equipo: los avisos no le llegan a quien tiene el negocio hoy. |
| Sandbox | La disputa y el resultado se simulan desde Transacciones; el «banco» del simulador recibe los mismos archivos. |
| La disputa es de un cobro tuyo (lo pagó tu cuenta o una que To'Latino juntó con la tuya, o el pedido es tuyo) | Sale sin «Responder» ni «Aceptar» y con el candado: «Esa disputa es de un cobro tuyo (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.» |

Los archivos se guardan en el almacén privado (nunca públicos) y quedan anotados con su huella; nada se borra.

## Preguntas frecuentes
**¿En qué idioma respondo?** En inglés si puedes: lo lee el banco.
**¿Puedo cambiar un archivo después de enviar?** No: la evidencia enviada no se cambia.

## English

### What it does
- When a customer disputes a charge with their bank, Stripe notifies us and the dispute enters the **120-hour** queue with its **bank deadline**. The
  business gets the notice; To'Latino responds.
- **Transactions › Disputes**: numbers (needs a response, **due soon**, the bank is reviewing, won and lost in 90 days), filters, and one row per
  dispute: the order, the amount, the reason, the deadline (N hours left) and the **evidence** (not built, ready or sent). Tap the row to open the case.
- **The case**: what we have about the order (the timeline) and the **files for the bank**: the **PDF receipt**, the **conversation with the
  customer** (no phone numbers) and the **delivery record** with the timeline. **Respond with evidence** builds the files, uploads them through
  Stripe's file API and sends them together with your summary **in a single submission**. If a file fails to upload, nothing is sent (try again).
  **Accept refund** closes the dispute and the money goes back to the customer.
  For a booking at the customer's home, or for something sensitive, the conversation is **not sent** (it may include the address, how to get in or which service it was): the
  case says so, and the receipt and the proof of service go.
- **Leg file** (with «Transactions: view»): when the dispute is about a delivery or errand leg's charge, the row has «See the leg file»: the accepted quote (price,
  route, peak, bad weather), when the list of what is not sent was accepted, **the leg's steps with their time** and **the photos** (pickup and doorstep). Photos are
  private: «See photo» opens them through the usual route and **the audit records who saw them**; a photo already purged says «Already removed». No phone numbers,
  addresses or map points ever appear. Only for your role's cities.
- **Three days before the deadline** (Configuration › Money), an unanswered dispute alerts the team.

### What happens in each case
| Case | What happens |
|---|---|
| Responding twice | Not allowed: "This dispute was already answered or closed." (in Spanish on screen) |
| Stripe does not accept the response | Nothing changes; try again. |
| The dispute changed while you were responding or accepting (the bank closed it or someone else answered) | What came from the bank is not overwritten: «The dispute changed meanwhile (now: …)» (in Spanish on screen). What you sent to Stripe is in the audit with the status it found. Refresh and check the case. |
| Stripe moves it to «under review» because of your own response before it is recorded | Your response is recorded; the status was already right. |
| The order has no delivery photo | The delivery record goes with the timeline (and says so if the customer gave their 4-digit code). When the driver took a photo at delivery and it is still stored, it also goes to the bank as a separate file. |
| The dispute is about a booking | The receipt lists what was booked, each approved job, the extras, the credit and the tax, and says how much went through the app and how much is paid in person. |
| Approved work on a disputed booking is still to be charged | It is not charged while the bank decides, and you get an alert. Once the bank answers it charges on its own, if the hold is still alive. If it expired, sort it out with the business and the person. |
| You resolve a booking nobody marked and it has an open dispute | It does not close yet and you get an alert saying so. Once the bank answers, it closes on its own with what you resolved. |
| The bank decides | It arrives through Stripe: won (the money stays) or lost; the business receives the result. If its case was still open in the queue, it closes by itself (once), with the result and in the audit as «system». |
| You win the dispute on some tickets and the event was cancelled (or the person had already asked for a refund because of the date change) | The money does not stay: whatever is left of that charge **goes back to the person on its own**, once. They read why; the organizer reads it is not theirs; the help sheet says «Do not repeat it», and it is in the audit. |
| An event is cancelled while a ticket charge is in dispute | The help sheet says we wait for the bank, with no deadline. When it closes: won, everything left goes back; lost, nothing else (the bank already returned it); if the bank returned **part of it**, only the rest goes back, once. The organizer is paid nothing. If Stripe does not make that refund, its alert stays with that amount. |
| The business changed owners after that charge | The team handles the dispute: the notices don't go to whoever has the business today. |
| Sandbox | The dispute and the result are simulated from Transactions; the simulator's "bank" receives the same files. |
| The dispute is about a charge of yours (paid by your account or one To'Latino merged into yours, or the order is yours) | It shows no «Respond» or «Accept» and a lock: «That dispute is about a charge of yours (from your account or one merged with yours): another team member decides it.» |

Files are kept in private storage (never public) and recorded with their fingerprint; nothing is deleted.

### FAQ
**What language do I respond in?** In English if you can: the bank reads it.
**Can I change a file after sending?** No: submitted evidence cannot be changed.
