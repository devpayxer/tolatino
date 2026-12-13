# Super Admin › DoorDash › Conciliación: el libro contra el reporte de DoorDash · Super Admin › DoorDash › Reconciliation: the ledger against DoorDash's report

_Pantallas: Transacciones › DoorDash › Conciliación (teléfono y escritorio). Permisos: ver, «Transacciones › ver» en las ciudades de tu rol; explicar, cerrar, reabrir, «Conciliar otra vez» y «Subir el reporte (CSV)», «Transacciones › aprobar» con la ciudad dentro de las de tu rol. Versión: 13 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cada día, entrega por entrega.** El barrido, a la hora de la conciliación de Stripe, compara nuestro libro con DoorDash (lo que costó cada entrega, su propina, los reembolsos y créditos de DoorDash) contra el reporte de DoorDash de ese día, por ciudad. Además revisa el libro mismo: cada entrega entregada tiene su costo, su propina (si la hubo) y su recobro al negocio (costo más propina).
- **De dónde sale el reporte.** De la API de reportes de DoorDash, una vez al día, cuando DoorDash nos da el acceso. Mientras tanto, alguien del equipo baja el CSV de la factura en el portal de DoorDash y lo sube aquí con **Subir el reporte (CSV)**. Lo que ya estaba no se duplica.
- **La lista de días.** Cada día y ciudad con su estado: **CUADRA**, **DIFERENCIAS ABIERTAS**, **EXPLICADO**, **CERRADO** o **SIN REPORTE**; arriba, cuántas diferencias siguen abiertas (60 días), el último reporte cargado y desde cuánto hace falta la segunda firma.
- **El día.** Lo del libro y lo del reporte (entregas y dinero), cuándo corrió y quién, y cada diferencia con su estado.
- **Una diferencia.** Lo que dice el libro, lo que dice DoorDash (o lo que debería haber), la diferencia, su historial (quién, cuándo y por qué) y los botones **Explicar**, **Cerrar** (o **Pedir el cierre**), **Reabrir** y **Ver el pedido**.
- **Las clases de diferencia:** costo distinto al del libro; propina distinta; reembolso o crédito de DoorDash distinto; ajuste de DoorDash; DoorDash la cobró y no está en el libro; está en el libro y no en el reporte; entregada sin su costo o su propina en el libro; entregada sin su recobro al negocio.
- **La alerta.** Cada diferencia abre una alerta del dinero (una por clase y entrega) y avisa al equipo de dinero de la ciudad con un enlace a esta pantalla.

## Cómo se usa
1. Entra a **Transacciones › DoorDash** y elige la pestaña **Conciliación** (y la ciudad, si quieres).
2. Toca un día para ver sus diferencias; toca una diferencia para ver su detalle.
3. **Explicar:** escribe qué pasó (por ejemplo, «DoorDash acreditó después»). Sigue a la vista, explicada, hasta que alguien la cierre.
4. **Cerrar:** con su motivo. Cerrarla no mueve dinero: si el libro necesita un arreglo, es un asiento nuevo con su motivo. Su alerta queda resuelta.
5. **Una diferencia grande** (más del tope de la segunda firma; de fábrica $25, en Configuración › Dinero): la primera persona pulsa **Pedir el cierre** y otra persona del equipo la cierra con su sesión.
6. **Reabrir:** vuelve a quedar abierta, con su alerta.
7. **Conciliar otra vez** (en el día): vuelve a comparar con lo que hay ahora (un reporte nuevo, un asiento nuevo). Lo explicado o cerrado conserva su estado.
8. **Subir el reporte (CSV):** en la lista de días, elige el archivo del portal de DoorDash, escribe el motivo y pulsa **Cargar y conciliar**: el servidor revisa cada fila antes de cargar nada y concilia los días que trae.

## Qué pasa en cada caso
- **Todo cuadra:** el día dice CUADRA; no hay alerta.
- **Una diferencia que se corrige sola** (llegó el reporte, se anotó el crédito, se hizo el cierre): la corrida siguiente ya no la ve y su alerta se cierra sola.
- **El CSV tiene una fila mala** (una columna que falta, un monto o una fecha que no se leen, una entrega que no es de To'Latino, la misma transacción dos veces): no se carga nada y la pantalla dice en qué línea. Pasa de 512 KB o de 62 días: no se carga (bájalo por menos días).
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

**¿Dónde veo quién explicó o cerró algo?** En el historial de la diferencia y en la auditoría.

## English

### What it does
- **Every day, delivery by delivery.** The sweep, at the Stripe reconciliation hour, compares our DoorDash ledger (what each delivery cost, its tip, DoorDash refunds and credits) with DoorDash's report for that day, by city. It also checks the ledger itself: every delivered delivery has its cost, its tip (if any) and its recovery from the business (cost plus tip).
- **Where the report comes from.** From DoorDash's Reporting API, once a day, once DoorDash grants access. Until then, someone on the team downloads the invoice CSV from the DoorDash portal and uploads it here with **Upload the report (CSV)**. What was already there is not duplicated.
- **The list of days.** Each day and city with its state: **MATCHES**, **OPEN DIFFERENCES**, **EXPLAINED**, **CLOSED** or **NO REPORT**; at the top, how many differences are still open (60 days), the latest report loaded and the amount from which a second signature is needed.
- **The day.** What the ledger and the report say (deliveries and money), when it ran and who ran it, and each difference with its state.
- **A difference.** What the ledger says, what DoorDash says (or what there should be), the difference, its history (who, when and why) and the **Explain**, **Close** (or **Ask to close**), **Reopen** and **See the order** buttons.
- **Difference types:** cost differs from the ledger; tip differs; DoorDash refund or credit differs; DoorDash adjustment; DoorDash charged it and it is not in the ledger; it is in the ledger and not in the report; delivered without its cost or tip in the ledger; delivered without its recovery from the business.
- **The alert.** Each difference opens a money alert (one per type and delivery) and notifies the city's money team with a link to this screen.

### How to use it
1. Open **Transactions › DoorDash** and pick the **Reconciliation** tab (and the city, if you want).
2. Tap a day to see its differences; tap a difference to see its detail.
3. **Explain:** write what happened (for example, "DoorDash credited later"). It stays visible, explained, until someone closes it.
4. **Close:** with its reason. Closing does not move money: if the ledger needs a fix, it is a new entry with its reason. Its alert is resolved.
5. **A large difference** (over the second-signature amount; $25 by default, in Settings › Money): the first person taps **Ask to close** and another team member closes it with their own session.
6. **Reopen:** it is open again, with its alert.
7. **Reconcile again** (on the day): compares again with what is there now (a new report, a new entry). What was explained or closed keeps its state.
8. **Upload the report (CSV):** on the list of days, choose the file from the DoorDash portal, write the reason and tap **Load and reconcile**: the server checks every row before loading anything and reconciles the days it covers.

### What happens in each case
- **Everything matches:** the day says MATCHES; no alert.
- **A difference that fixes itself** (the report arrived, the credit was entered, the closing was done): the next run no longer sees it and its alert closes by itself.
- **The CSV has a bad row** (a missing column, an amount or date that cannot be read, a delivery that is not To'Latino's, the same transaction twice): nothing is loaded and the screen says which line. Over 512 KB or over 62 days: it is not loaded (download fewer days).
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

**Where do I see who explained or closed something?** In the difference's history and in the audit log.
