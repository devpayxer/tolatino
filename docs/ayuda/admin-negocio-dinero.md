# Super Admin: Negocio 360° › Dinero · Super Admin: Business 360° › Money

_Pantallas: ADM-NEG › pestaña **Dinero** (`/admin/negocios/{id}?tab=din`), teléfono y escritorio. Para el equipo de To'Latino (y El Compa como
copiloto del equipo). Versión: 21 nov 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cifras de 90 días:** cobrado con tarjeta, retenido ahora (apartado en la tarjeta y sin cobrar: pedidos que el negocio todavía no acepta y, por ejemplo, pedidos del mercado aceptados que aún no se entregan), devuelto y **COMISIÓN TO'LATINO**: la que queda después de lo devuelto. Lo que pagó el cliente en cargos (el de servicio y el de pedido pequeño) se dice aparte, debajo.
- **Stripe:** estado de la cuenta de cobro (habilitada, falta verificar, restringida o sin conectar), los últimos 4 del
  banco y cómo salen los pagos (cada semana, los martes). Lista de los pagos al banco de las últimas semanas con su estado:
  ENVIADO, PRÓXIMO o EN PAUSA.
- **Pausar pagos / Reanudar pagos** (con motivo): el negocio sigue cobrando, pero nada sale al banco hasta reanudar. Para
  disputas o sospecha de fraude. Con Stripe real, el calendario de pagos de la cuenta pasa a manual y vuelve a semanal.
- **Plan y facturas:** plan, estado (prueba, Pro, cobro fallido, cortesía, Free), próximo cobro y desde cuándo; los cobros de
  Pro, los fallidos y lo que hizo el equipo. Acciones: **Pro de cortesía** (30, 60 o 90 días), **Quitar cortesía**,
  **Extender prueba** (7, 14 o 30 días), **Reintentar cobro** y **Anular suscripción**.
- **Cobros con tarjeta:** los últimos 12 (número, cliente, tarjeta, comisión, devuelto) y «Ver en Transacciones». Si se devolvió una parte, la comisión que sale es la que queda, aquí y en Transacciones.
- **La comisión que queda** es la misma cifra en esta ficha, en Transacciones, en Ingresos, en la orden de boletos y en el panel del negocio: en un cobro normal baja en la misma proporción que lo devuelto; en un boleto, si cancela el comprador
  pierde su cargo de servicio y To'Latino se lo queda entero ($3 de un boleto de $40), si devuelve el organizador o se cancela el evento no queda, y si el banco le da la razón al comprador en una disputa tampoco; en una venta con fecha
  del Fogón, la de su liquidación.

## Quién puede
| Acción | Permiso |
|---|---|
| Ver la pestaña Dinero | transacciones · ver |
| Pausar / reanudar pagos | transacciones · aprobar |
| Extender prueba, reintentar cobro | planes · editar |
| Cortesía, quitar cortesía, anular | planes · aprobar |
Solo negocios de tus ciudades. Todo pide motivo y queda en el Historial.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Un negocio tuyo (eres su dueño, estás en su equipo con algo del panel en tus manos (pedidos, menú, mensajes, página, pagos, eventos o reparto), o lo es una cuenta que To'Latino juntó con la tuya) | Sin «Pausar pagos» ni «Reanudar pagos» ni lo del plan; el servidor lo rechaza: «Este negocio es tuyo (…): lo hace otra persona del equipo.» |
| Pausar pagos | La cuenta queda «En pausa por To’Latino» con quién, cuándo y el motivo. El dueño recibe «Pagos al banco en pausa» y lo ve en Cobros. Se sigue cobrando todo (pedido, mercado, plan, renta y estimado; desde el 15 dic, decisión CH, también cita, inscripción, noche y boleto): el dinero queda retenido en su cuenta hasta reanudar, como en Stripe y DoorDash. |
| Reanudar | Lo pendiente sale el próximo martes. El dueño recibe «Pagos al banco reanudados». Si le quedan devoluciones a clientes en camino o que no salieron, no se reanudan: esperan a que terminen. Solo un Admin puede decidirlo antes, en una segunda hoja que dice cuántas y cuánto, con su motivo escrito; queda en la auditoría. |
| Stripe no responde al pausar (o reanudar) | La decisión ya quedó anotada (con su auditoría y el aviso al dueño) y To'Latino ya la respeta; dice «Stripe no respondió: se le vuelve a pedir solo en unos minutos» y el sistema se lo pide a Stripe hasta que quede igual. Tocar otra vez solo vuelve a pedírselo. |
| Tocar dos veces | Si ya estaba así, no se repite el aviso ni la auditoría. |
| Anular con Pro pagado | Sigue en Pro hasta el final del período y luego Free. No se devuelve lo cobrado. |
| Anular en prueba | El último día de la prueba pasa a Free. |
| Anular con cobro fallido | Pasa a Free hoy (ese período no se pagó); el paso a Free, «anulada» en el historial y la auditoría van juntos. |
| Anular con cobro fallido, pero el dueño ya confirmó el cobro en su banco | No se anula: «El banco ya había cobrado este período…» y el plan sigue en Pro hasta el fin del período. Si todavía quieres, toca «Anular» otra vez. |
| Anular mientras el plan se está cobrando | «El plan se está procesando ahora mismo…»: nada cambia; prueba en un minuto. |
| El plan cambió entre que lo abriste y tocaste | «El plan cambió mientras tanto»: nada cambia (tampoco la auditoría); actualiza y decide otra vez. |
| Negocio sin cuenta de cobro | Dice «Sin conectar · no cobra en línea» y no hay botón de pausa. Si está suspendido cuando conecta su cuenta, la cuenta nace en pausa (desde el 23 dic). |
| Negocio suspendido | Sus pagos al banco, y los de las sillas con cuenta propia, quedan en pausa solos. Restaurarlo los reanuda, salvo que el equipo ya los tuviera en pausa antes de suspenderlo: esa pausa se quita con «Reanudar pagos». Si al restaurarlo le quedan devoluciones a clientes sin terminar, los pagos siguen en pausa y se reanudan igual, desde aquí. Con el negocio suspendido, «Reanudar pagos» no los suelta: dice que vuelven solos al restaurarlo. El motivo que se escribe al suspender lo lee el dueño, también en Cobros. Cobrar lo aceptado y devolver siguen funcionando. |
| Sandbox | Todo va contra el simulador: no se mueve dinero real. Los pagos al banco se calculan de lo cobrado. |

## Preguntas frecuentes
**¿Pausar pagos detiene los cobros?** No. El cliente sigue pagando; el dinero espera en Stripe hasta reanudar.
**¿Se borra algo al anular?** No. Lo Pro se duerme y vuelve igual si el negocio regresa a Pro.

## Pagos de eventos
- Los boletos se cobran en To'Latino y se pagan **por fecha**: una transferencia de Stripe a la cuenta del organizador **el lunes después** (sale a su banco con el pago del martes)
  (Super Admin › Eventos y boletos › **Liquidaciones**). **Pausar pagos** aquí también retiene los pagos de eventos («RETENIDA · cuenta») hasta
  reanudarlos. Ver «admin-eventos-y-boletos» (Liquidaciones).

**English:** ticket sales are paid per date through a Stripe transfer the Monday after (to the bank with Tuesday's payout); pausing payouts here also holds event payouts until resumed.

## English

### What it does
- **90-day numbers:** charged by card, held now (held on the card and not charged yet: orders the business has not accepted and, for example, accepted market orders not delivered yet), refunded, and **TO'LATINO FEE**: what remains after refunds. The charges the customer paid (service fee and small order fee) are shown separately, below it.
- **Stripe:** status of the payout account (enabled, needs verification, restricted or not connected), the bank's last 4 digits and how payouts
  go out (every week, on Tuesdays). A list of the bank payouts of the last weeks with their status: SENT, NEXT or PAUSED.
- **Pause payouts / Resume payouts** (with a reason): the business keeps charging, but nothing goes out to the bank until you resume. For
  disputes or suspected fraud. With real Stripe, the account's payout schedule switches to manual and goes back to weekly.
- **Plan and invoices:** plan, status (trial, Pro, failed charge, courtesy, Free), next charge and since when; Pro charges, failed ones and what
  the team did. Actions: **Courtesy Pro** (30, 60 or 90 days), **Remove courtesy**, **Extend trial** (7, 14 or 30 days), **Retry charge** and
  **Cancel subscription**.
- **Card charges:** the last 12 (number, customer, card, fee, refunded) and «See in Transactions». If part was refunded, the fee shown is what remains, here and in Transactions.
- **The fee that remains** is the same number on this page, in Transactions, in Revenue, on the ticket order and in the business panel: on a regular charge it goes down in the same proportion as the refund; on a ticket, if the buyer cancels
  they lose their service fee and To'Latino keeps all of it ($3 of a $40 ticket), if the organizer refunds or the event is canceled nothing remains, and neither does it if the bank sides with the buyer in a dispute; on a Fogón dated sale,
  the one in its payout.

### Who can
| Action | Permission |
|---|---|
| See the Money tab | transactions · view |
| Pause / resume payouts | transactions · approve |
| Extend trial, retry charge | plans · edit |
| Courtesy, remove courtesy, cancel | plans · approve |
Only businesses in your cities. Everything asks for a reason and goes into the History.

### What happens in each case
| Case | What happens |
|---|---|
| A business of yours (you're its owner, you're on its team with part of the dashboard in your hands (orders, menu, messages, page, payouts, events or delivery), or an account To'Latino merged with yours is) | No «Pause payouts», «Resume payouts» or plan actions; the server rejects them: «This business is yours (…): another team member does it.» |
| Pause payouts | The account shows «Paused by To'Latino» with who, when and the reason. The owner gets «Bank payouts on hold» and sees it in Payouts. Everything keeps charging (order, market, plan, rental and estimate; since Dec 15 also appointment, enrollment, night and ticket): the money stays held in their account until you resume, as with Stripe and DoorDash. |
| Resume | What is pending goes out next Tuesday. The owner gets «Bank payouts resumed». If it still has customer refunds on the way or that failed, payouts do not resume: they wait until those finish. Only an Admin can decide it sooner, on a second sheet that says how many and how much, with a written reason; it stays in the audit log. |
| Stripe does not respond when pausing (or resuming) | The decision is already recorded (with its audit entry and the owner's notice) and To'Latino already follows it; it says «Payouts paused here. Stripe did not respond: we will ask it again in a few minutes on our own.» (or «Payouts resumed here…») and the system asks Stripe until both match. Tapping again only asks it again. |
| Tapping twice | If it was already that way, the notice and the audit entry are not repeated. |
| Cancel with paid Pro | It stays Pro until the end of the period and then Free. What was charged is not refunded. |
| Cancel during a trial | On the last day of the trial it goes to Free. |
| Cancel with a failed charge | It goes to Free today (that period was not paid); the switch to Free, «cancelled» in the history and the audit entry go together. |
| Cancel with a failed charge, but the owner already confirmed the charge with their bank | It is not cancelled: «The bank had already charged this period…» (in Spanish on screen) and the plan stays Pro until the end of the period. If you still want to, tap «Cancel» again. |
| Cancel while the plan is being charged | «The plan is being processed right now…» (in Spanish on screen): nothing changes; try again in a minute. |
| The plan changed between opening it and tapping | «The plan changed meanwhile» (in Spanish on screen): nothing changes (not the audit either); refresh and decide again. |
| Business without a payout account | It says «Not connected · no online payments». There is no pause button. If it is suspended when it connects its account, the account starts paused (since Dec 23). |
| Suspended business | Its bank payouts, and those of chairs with their own account, are paused automatically. Restoring it resumes them, unless the team had already paused them before suspending it: that pause is removed with «Resume payouts». If customer refunds are still not finished when you restore it, payouts stay paused and you resume them the same way, from here. While the business is suspended, «Resume payouts» does not release them: it says they come back when it is restored. The owner reads the reason written when suspending, also in Payouts. Charging what was accepted and refunding keep working. |
| Sandbox | Everything goes against the simulator: no real money moves. Bank payouts are calculated from what was charged. |

### FAQ
**Does pausing payouts stop charges?** No. The customer keeps paying; the money waits in Stripe until you resume.
**Is anything deleted when you cancel?** No. What is Pro goes to sleep and comes back the same if the business returns to Pro.

### Event payouts
- Tickets are charged in To'Latino and paid **per date**: a Stripe transfer to the organizer's account **the Monday after** (to their bank with Tuesday's payout)
  (Super Admin › Events and tickets › **Settlements**). **Pause payouts** here also holds event payouts («HELD · account») until you
  resume them. See «admin-eventos-y-boletos» (Settlements).

**English:** ticket sales are paid per date through a Stripe transfer the Monday after (to the bank with Tuesday's payout); pausing payouts here also holds event payouts until resumed.
