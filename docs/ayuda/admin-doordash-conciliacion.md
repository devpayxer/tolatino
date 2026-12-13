# Super Admin › DoorDash › Conciliación: el libro contra el reporte de DoorDash · Super Admin › DoorDash › Reconciliation: the ledger against DoorDash's report

_Pantallas: Transacciones › DoorDash › Conciliación (teléfono y escritorio). Permisos: ver, «Transacciones › ver» en las ciudades de tu rol; explicar, cerrar, reabrir, «Conciliar otra vez», «Subir el reporte (CSV)» y anular una carga, «Transacciones › aprobar» con la ciudad dentro de las de tu rol. Versión: 13 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cada día, entrega por entrega.** El barrido, a la hora de la conciliación de Stripe, compara nuestro libro con DoorDash (lo que costó cada entrega, su propina, los reembolsos y créditos de DoorDash) contra el reporte de DoorDash de ese día, por ciudad. Además revisa el libro mismo: cada entrega entregada tiene su costo, su propina (si la hubo) y su recobro al negocio (costo más propina).
- **De dónde sale el reporte.** De la API de reportes de DoorDash, un día por pedido, cuando DoorDash nos da el acceso (si falla, se vuelve a intentar más tarde, cada vez esperando más, y un reporte pedido se retoma). Mientras tanto, alguien del equipo baja el CSV de la factura en el portal de DoorDash y lo sube aquí con **Subir el reporte (CSV)** (hasta 31 días). Lo que ya estaba no se duplica. Si DoorDash **corrige** una transacción (el mismo id con otro monto), no se descarta: vale lo de la API sobre lo del CSV y, entre ellas, lo más nuevo, y el cambio aparece como «DoorDash corrigió su reporte» (solo si cambia el monto: otra fecha con el mismo monto no es una corrección). Cuando la API ya trajo un día, lo que solo trae un CSV para ese día no se suma ni cambia lo de la API, pero tampoco se pierde: aparece como «La factura (CSV) lo cobra y el reporte de la API no», y se explica o se cierra como cualquier otra (si es grande, con dos firmas). Una diferencia grande que desaparece cuando llega la API mientras esa entrega tiene filas de un CSV no se cierra sola: espera dos firmas. Un día que ya llegó por la API se vuelve a pedir una vez pasadas 48 horas, por si DoorDash anotó algo tarde; una fila que DoorDash fecha un día antes o después de lo pedido se acepta.
- **La lista de días.** Cada día y ciudad con su estado: **CUADRA**, **DIFERENCIAS ABIERTAS**, **EXPLICADO**, **CERRADO** o **SIN REPORTE**; arriba, cuántas diferencias siguen abiertas (60 días), el último reporte cargado y desde cuánto hace falta la segunda firma.
- **El día.** Lo del libro y lo del reporte (entregas y dinero), cuándo corrió y quién, y cada diferencia con su estado.
- **Una diferencia.** Lo que dice el libro, lo que dice DoorDash (o lo que debería haber), la diferencia, su historial (quién, cuándo y por qué) y los botones **Explicar**, **Cerrar** (o **Pedir el cierre**), **Reabrir** y **Ver el pedido**.
- **Las clases de diferencia:** costo distinto al del libro; propina distinta; reembolso o crédito de DoorDash distinto; ajuste de DoorDash (contra los ajustes anotados en el libro); DoorDash la cobró y no está en el libro; está en el libro y no en el reporte; entregada sin su costo o su propina en el libro; entregada sin su recobro al negocio; DoorDash corrigió su reporte; la factura (CSV) lo cobra y el reporte de la API no. Si en una entrega difieren varias cosas (la propina y el costo), cada una es su diferencia y juntas suman lo que de verdad difiere.
- **La alerta.** Cada diferencia abierta tiene una alerta del dinero (una por clase y entrega). El equipo de dinero de la ciudad recibe un aviso por corrida (no uno por diferencia) con un enlace a esta pantalla.
- **Las cargas del reporte.** Abajo de la lista, las últimas cargas (de la API o un CSV del equipo) con su estado: VIGENTE, ANULACIÓN PEDIDA o ANULADA.

## Cómo se usa
1. Entra a **Transacciones › DoorDash** y elige la pestaña **Conciliación** (y la ciudad, si quieres).
2. Toca un día para ver sus diferencias; toca una diferencia para ver su detalle.
3. **Explicar:** escribe qué pasó (por ejemplo, «DoorDash acreditó después»). Sigue a la vista, explicada, hasta que alguien la cierre.
4. **Cerrar:** con su motivo. Cerrarla no mueve dinero: si el libro necesita un arreglo, es un asiento nuevo con su motivo. Su alerta queda resuelta.
5. **Una diferencia grande** (más del tope de la segunda firma; de fábrica $25, en Configuración › Dinero): la primera persona pulsa **Pedir el cierre** y otra persona del equipo la cierra con su sesión.
6. **Reabrir:** vuelve a quedar abierta, con su alerta.
7. **Conciliar otra vez** (en el día): vuelve a comparar con lo que hay ahora (un reporte nuevo, un asiento nuevo). Lo explicado o cerrado conserva su estado.
8. **Subir el reporte (CSV):** en la lista de días, elige el archivo del portal de DoorDash, escribe el motivo y pulsa **Cargar y conciliar**: el servidor revisa cada fila antes de cargar nada y concilia los días que trae (y el día en que DoorDash aceptó cada entrega que trae, aunque sea otro).
9. **Anular un CSV equivocado** (de otra cuenta, de otro periodo): en **Cargas del reporte**, toca la carga y pulsa **Pedir anular** con su motivo; otra persona del equipo la toca y pulsa **Anular**. Lo que trajo deja de contar y sus días se concilian otra vez. Si te equivocaste al pedirlo, **Mantener**.

## Qué pasa en cada caso
- **Todo cuadra:** el día dice CUADRA; no hay alerta.
- **Una diferencia que se corrige sola** (llegó el reporte, se anotó el crédito, se hizo el cierre): la corrida siguiente ya no la ve y su alerta se cierra sola.
- **Una diferencia explicada o cerrada cambia de monto** (DoorDash corrigió su reporte, se anotó algo en el libro): vuelve a quedar abierta sola, con su alerta, y el historial dice «Reabierta sola: cambió el monto». Lo que se firma es siempre el monto que se ve: si cambió mientras la mirabas, la pantalla te pide mirarla otra vez.
- **Una diferencia grande desaparece, o baja más que el tope, porque llegó un CSV del equipo:** no se cierra ni se achica sola: conserva el monto anterior. Queda como **ESPERA DOS FIRMAS** hasta que dos personas la cierran, o hasta que se anula ese CSV (entonces vuelve a verse).
- **Llegan filas del reporte o asientos del libro de un día ya conciliado** (aunque sea viejo): el barrido vuelve a correr ese día.
- **El CSV tiene una fila mala** (una columna que falta, un monto o una fecha que no se leen, una entrega que no es de To'Latino, la misma transacción dos veces): no se carga nada y la pantalla dice en qué línea. Pasa de 512 KB, de 5 000 filas o de 31 días: no se carga (bájalo por menos días). Un CSV que trae el id de la entrega y no el de la transacción (`transaction_id`) tampoco.
- **El CSV trae entregas de una ciudad que no es de tu rol:** no se carga; lo sube alguien que tenga esa ciudad.
- **Sin motivo (o de menos de 3 letras):** no se hace nada.
- **La misma persona intenta cerrar una diferencia grande después de pedir el cierre:** no se puede; la base lo exige aunque alguien lo intente por fuera de la pantalla.
- **Dinero de un negocio tuyo:** no lo explicas ni lo cierras tú; lo hace otra persona del equipo.
- **Un día sin reporte:** queda SIN REPORTE; a los 3 días sin él, una alerta pide subir el CSV del portal.
- **DoorDash no nos ha dado acceso a su API de reportes:** la conciliación sigue con el CSV que sube el equipo.

## Preguntas frecuentes
**¿Cerrar una diferencia corrige el dinero?** No. Cerrar dice que alguien la revisó y por qué. Si hay que corregir el libro, se agrega un asiento nuevo con su motivo; nada se borra.

**¿Por qué no puedo cerrar una diferencia grande yo solo?** Como las devoluciones grandes, lleva una segunda firma: otra persona del equipo revisa y cierra.

**¿Qué pasa si subo el mismo CSV dos veces?** Nada: lo que ya estaba no se vuelve a cargar y el mensaje dice cuántas filas eran nuevas.

**¿Por qué no puedo anular un CSV yo solo?** Un CSV puede hacer desaparecer diferencias; por eso anularlo, como cerrar una diferencia grande, lo confirma otra persona.

**¿Dónde veo quién explicó o cerró algo?** En el historial de la diferencia y en la auditoría.

## English

### What it does
- **Every day, delivery by delivery.** The sweep, at the Stripe reconciliation hour, compares our DoorDash ledger (what each delivery cost, its tip, DoorDash refunds and credits) with DoorDash's report for that day, by city. It also checks the ledger itself: every delivered delivery has its cost, its tip (if any) and its recovery from the business (cost plus tip).
- **Where the report comes from.** From DoorDash's Reporting API, one day per request, once DoorDash grants access (if it fails, it is retried later, waiting longer each time, and a requested report is picked up again). Until then, someone on the team downloads the invoice CSV from the DoorDash portal and uploads it here with **Upload the report (CSV)** (up to 31 days). What was already there is not duplicated. If DoorDash **corrects** a transaction (the same id with another amount), it is not dropped: the API's version wins over the CSV's and, between them, the newest, and the change shows as "DoorDash corrected its report" (only if the amount changes: another date with the same amount is not a correction). Once the API has brought a day, what only a CSV brings for that day is not added and does not change the API's numbers, but it is not lost either: it shows as "The invoice (CSV) charges it and the API report does not", and is explained or closed like any other (two signatures if large). A large difference that vanishes when the API arrives while that delivery has CSV rows does not close by itself: it waits for two signatures. A day that already came through the API is requested once more after 48 hours, in case DoorDash recorded something late; a row DoorDash dates one day before or after what was requested is accepted.
- **The list of days.** Each day and city with its state: **MATCHES**, **OPEN DIFFERENCES**, **EXPLAINED**, **CLOSED** or **NO REPORT**; at the top, how many differences are still open (60 days), the latest report loaded and the amount from which a second signature is needed.
- **The day.** What the ledger and the report say (deliveries and money), when it ran and who ran it, and each difference with its state.
- **A difference.** What the ledger says, what DoorDash says (or what there should be), the difference, its history (who, when and why) and the **Explain**, **Close** (or **Ask to close**), **Reopen** and **See the order** buttons.
- **Difference types:** cost differs from the ledger; tip differs; DoorDash refund or credit differs; DoorDash adjustment (against the adjustments entered in the ledger); DoorDash charged it and it is not in the ledger; it is in the ledger and not in the report; delivered without its cost or tip in the ledger; delivered without its recovery from the business; DoorDash corrected its report; the invoice (CSV) charges it and the API report does not. If several things differ on one delivery (the tip and the cost), each is its own difference and together they add up to what really differs.
- **The alert.** Each open difference has a money alert (one per type and delivery). The city's money team gets one notice per run (not one per difference) with a link to this screen.
- **Report uploads.** Below the list, the latest uploads (from the API or a team CSV) with their state: IN EFFECT, VOIDING REQUESTED or VOIDED.

### How to use it
1. Open **Transactions › DoorDash** and pick the **Reconciliation** tab (and the city, if you want).
2. Tap a day to see its differences; tap a difference to see its detail.
3. **Explain:** write what happened (for example, "DoorDash credited later"). It stays visible, explained, until someone closes it.
4. **Close:** with its reason. Closing does not move money: if the ledger needs a fix, it is a new entry with its reason. Its alert is resolved.
5. **A large difference** (over the second-signature amount; $25 by default, in Settings › Money): the first person taps **Ask to close** and another team member closes it with their own session.
6. **Reopen:** it is open again, with its alert.
7. **Reconcile again** (on the day): compares again with what is there now (a new report, a new entry). What was explained or closed keeps its state.
8. **Upload the report (CSV):** on the list of days, choose the file from the DoorDash portal, write the reason and tap **Load and reconcile**: the server checks every row before loading anything and reconciles the days it covers (and the day DoorDash accepted each delivery it brings, even if it is another day).
9. **Void a wrong CSV** (another account, another period): in **Report uploads**, tap the upload and tap **Ask to void** with its reason; another team member taps it and taps **Void**. What it brought stops counting and its days are reconciled again. If you asked by mistake, **Keep**.

### What happens in each case
- **Everything matches:** the day says MATCHES; no alert.
- **A difference that fixes itself** (the report arrived, the credit was entered, the closing was done): the next run no longer sees it and its alert closes by itself.
- **An explained or closed difference changes amount** (DoorDash corrected its report, something was entered in the ledger): it opens again by itself, with its alert, and the history says "Reopened by itself: the amount changed". What you sign is always the amount you see: if it changed while you were looking, the screen asks you to look again.
- **A large difference vanishes, or drops by more than the threshold, because a team CSV arrived:** it does not close or shrink by itself: it keeps the previous amount. It shows **NEEDS TWO SIGNATURES** until two people close it, or until that CSV is voided (then it shows again).
- **Report rows or ledger entries arrive for a day already reconciled** (even an old one): the sweep runs that day again.
- **The CSV has a bad row** (a missing column, an amount or date that cannot be read, a delivery that is not To'Latino's, the same transaction twice): nothing is loaded and the screen says which line. Over 512 KB, 5,000 rows or 31 days: it is not loaded (download fewer days). A CSV with the delivery id and not the transaction id (`transaction_id`) is not loaded either.
- **The CSV has deliveries from a city outside your role:** it is not loaded; someone who has that city uploads it.
- **No reason (or fewer than 3 letters):** nothing happens.
- **The same person tries to close a large difference after asking to close it:** not allowed; the database enforces it even if someone tries outside the screen.
- **Money from a business of yours:** you do not explain or close it; another team member does.
- **A day with no report:** it stays NO REPORT; after 3 days without one, an alert asks for the portal CSV.
- **DoorDash has not given us Reporting API access:** reconciliation continues with the CSV the team uploads.

### FAQ
**Does closing a difference fix the money?** No. Closing says someone reviewed it and why. If the ledger needs a fix, a new entry is added with its reason; nothing is deleted.

**Why can't I close a large difference on my own?** Like large refunds, it needs a second signature: another team member reviews and closes it.

**What happens if I upload the same CSV twice?** Nothing: what was already there is not loaded again and the message says how many rows were new.

**Why can't I void a CSV on my own?** A CSV can make differences disappear; that is why voiding it, like closing a large difference, is confirmed by another person.

**Where do I see who explained or closed something?** In the difference's history and in the audit log.
