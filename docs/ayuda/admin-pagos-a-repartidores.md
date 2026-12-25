# Super Admin › Pagos a repartidores · Driver payouts

_Pantallas: Super Admin › Repartidores › **Pagos y costos** (lo que espera a Stripe, pagos fallidos y costos del mes: Connect y llamadas), Transacciones › Envíos y Mandao (devolver, ajustar y reclamar, en el detalle del envío), Transacciones › **Ajustes por aprobar** (la cola global), Planes › Ingresos › Conciliación y alertas del dinero, Sistema › Configuración › Dinero y
Sistema › Interruptores («repartidor.dinero», «repartidor.cobrar_ahora»). Permiso: ver con «Transacciones: ver»; devolver, ajustar, reclamar y pausar
con «Transacciones: aprobar». Versión: 25 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cargos y transferencias separados.** Cada tramo de un Mandao con repartidor independiente se cobra en la cuenta de To'Latino (no en la de un negocio): se **retiene** al pedir y se
  **suelta** si nadie lo tomó. Los Envíos de negocios todavía no se cobran y, sin dinero retenido, el despacho no los ofrece a repartidores
  independientes: hoy solo los llevan los repartidores fijos del negocio. Sin repartidor, la base no deja cobrar. El viaje de un Mandao se
  captura al «Recogí»; la vuelta al origen (nadie recibió), al «Devuelto»; la propina, justo después de contestar el «Entregado» (si el banco no contesta,
  el barrido la reintenta); y el cargo de cancelación de un Mandao, cuando toca, al cancelar quien lo
  pidió: con el repartidor en camino, pasados los minutos gratis desde que aceptó (de fábrica 2) y si ya llegó a recoger o se acercó a la recogida (de
  fábrica 150 m). Un viaje sin cobro capturado le dice «Por
  confirmar» al repartidor, sin cifra. Lo que paga el cliente y lo
  que gana el repartidor salen de la cotización que guardó la base (Tarifas); nadie los escribe.
- **El libro del repartidor** (solo inserción): cada entrega, propina, vuelta, cancelación, pago, cargo de «Cobrar ahora», pago fallido, ajuste y reclamo
  es un asiento que nunca se edita ni se borra. **El saldo es la suma del libro** (lo calcula la base al escribir cada asiento); nunca baja de cero.
- **Lo disponible** = el saldo menos lo **retenido**: lo de un pago fallido cuya transferencia todavía no volvió. Una disputa del cliente con su banco no retiene nada: el repartidor cobra completo.
- **El pago del lunes** (Configuración › Dinero, fijo los lunes): a cada repartidor con cuenta lista, sin pausa y con algo disponible, lo disponible.
  Uno por persona y semana, aunque el barrido corra dos veces o dos a la vez. **El monto lo pone la base** en el momento de crearlo, con el saldo tomado:
  un «Cobrar ahora» a la vez no lo hace fallar ni deja pagar de más. Primero la transferencia a su cuenta Express y luego el payout a su banco.
- **Cada cobro y cada asiento es de un tramo que existe** (la base no deja uno de un tramo que no está).
- **«Cobrar ahora»**: la base pone el cargo (la tarifa de la ciudad), cuenta las veces del día en la hora de la ciudad y no deja pedir más de lo
  disponible. El mismo toque repetido es el mismo pago.
- **Devolver al cliente** (todo o parte) desde la plataforma, con motivo; queda en la auditoría. **Al repartidor no se le quita nada**: To'Latino lo
  absorbe. Si hay que reclamarle algo al repartidor es un **reclamo**, aparte, con nota, de un tramo y nunca por debajo de cero (lo que no alcance se
  gestiona fuera y se anota).
- **Ajuste** (+ o −) con nota, para corregir; **Pausar pagos** de una cuenta con motivo (lo que ya salió al banco sigue).
- **Cada pago se vuelve a mirar antes de mandarse**, también el que espera un reintento: con sus pagos en pausa o en revisión, espera y sale en las alertas del
  dinero como «Pagos de un repartidor por revisar» (una por persona). Sale solo cuando eso termina y la alerta se cierra sola.
- **Revisión por sanción grave:** un baneo o una suspensión por seguridad o fraude, o el baneo de su **cuenta** por fraude o por seguridad, pasa sus pagos a revisión. Decídelos en **7 días como máximo** en su 360°: si algo no le toca, anota un **reclamo**, y
  luego **Reanudar pagos** con tu nota. Lo que trabajó se le paga siempre. Si ya había un pago apartado que espera, **Devolver a su saldo** lo
  deshace entero para poder descontar de ahí. Desde el día 8 llega una alerta **urgente** cada día, la primera de la lista, y tienes que elegir: **Reanudar pagos**, o **Seguir revisando** con tu motivo
  escrito (hasta mañana). Nada se paga ni se pierde solo.
- **El cargo de un «Cobrar ahora» que hicimos esperar** (pausa o revisión) vuelve a su saldo solo, una vez; el pago sale después sin cargo. Si el dinero ya había empezado a salir (ya se había transferido), el cargo se queda. Si se intentó mandar y no se sabe, el servidor le pregunta a Stripe: si lo tiene, el cargo se queda; si no lo tiene una hora después del último intento, vuelve; si Stripe no contesta, espera y se vuelve a preguntar solo. Si reanudas sus pagos antes de saberlo, el pago sale y el cargo se queda.
- **Una disputa por fraude:** si un cliente le dice a su banco que no reconoce el cobro de un viaje, te llega una alerta con cuántas lleva ese repartidor en 90 días. Sus pagos no esperan por eso. Si ves
  fraude suyo, sanciónalo por seguridad o fraude: eso abre la revisión.
- **Tope de ajustes y segunda firma:** cada persona del equipo puede sumar a saldos de repartidores, con ajustes positivos, hasta su **tope del día**
  (24 horas; Sistema › Configuración › Repartidor › «Ajustes al saldo · tope por persona del equipo al día», de fábrica $200; 0 = todo ajuste positivo
  pide aprobación). Lo que lo pasa **no entra al libro**: queda **por aprobar** en el 360° del repartidor («Ajustes por aprobar») y le llega un aviso al
  equipo de dinero de esa ciudad. Lo aprueba o rechaza **otra persona** del equipo con «Transacciones: aprobar», con nota; al aprobarlo entra al libro a
  su nombre. Los ajustes negativos y los reclamos no tienen este tope.
- **Ajustes por aprobar (la cola):** Transacciones › **Ajustes por aprobar** junta los de todas las ciudades de tu rol, del más viejo al más nuevo, con
  sus cifras (por aprobar, vencen hoy, aprobados y rechazados o vencidos de 30 días), filtros (Por aprobar · Aprobados · Rechazados · Vencidos) y
  «Ver más». Cada uno dice el monto, el repartidor, la nota, quién lo pidió y cuándo vence; tocarlo abre el 360° del repartidor. Aprobar y Rechazar piden
  nota y salen solo a quien puede decidirlo: a quien lo pidió le sale «LO PEDISTE TÚ» y, si el repartidor eres tú, «ES TU CUENTA», sin botones. El
  aviso al equipo de dinero lleva aquí.
- **Vencen:** un ajuste por aprobar que nadie decide en **7 días** (Sistema › Configuración › Repartidor › «Ajustes al saldo · días para aprobar un
  ajuste», de 1 a 30) queda **vencido**: no entra al libro, ya no se aprueba ni se rechaza y no se borra (queda en la cola, filtro Vencidos, y en la
  auditoría como «repartidor.ajuste_vencido»). Si hace falta, se pide otra vez con una nota nueva.
- **Costos › Connect**: el barrido estima cada día lo del mes (cuentas activas, payouts y el porcentaje de los pagos al momento, con los costos de
  Configuración › Dinero). Sale en el reporte diario y, si pasa el aviso del mes, llega la alerta **«Costo de Connect del mes sobre el aviso»**, una vez.

## Qué pasa en cada caso
- **Un ajuste pasa tu tope del día:** te dice «Pasa tu tope del día: quedó por aprobar». No lo puedes aprobar tú (ni nadie sobre su propia cuenta); el
  mismo toque repetido es el mismo pedido. Aprobado una vez, no se vuelve a decidir; rechazado, no entra al libro. Todo queda en la auditoría
  («repartidor.ajuste_pedido», «…_aprobado», «…_rechazado»). La base lo exige aunque alguien se salte la pantalla, y dos ajustes a la vez no pasan el tope.
- **Repites un ajuste ya pedido (la misma llave: doble toque o la red):** dice lo que de verdad pasó con él: «Ese ajuste ya está por aprobar», «Ese
  ajuste ya se aprobó: está en el libro», «…otra persona del equipo lo rechazó: no entró al libro» o «…venció sin que nadie lo decidiera». Nunca otro
  pedido ni otro asiento. Solo si es **el mismo**: el mismo repartidor, el mismo monto (y en un reclamo, el mismo tramo) y la misma persona que lo pidió. Si
  la llave es de otro pedido: «Esa llave ya se usó para otro pedido: no se escribió nada. Recarga la página e inténtalo otra vez.»
- **Intentas aprobar uno que ya pasó su plazo:** «Ese ajuste venció sin decidirse: no entró al libro.» Queda vencido en ese momento (no espera al barrido).
- **El banco devuelve un payout** (también días después de darlo por pagado): el pago queda fallido, el dinero (y el cargo, si hubo) **vuelve al saldo**
  una sola vez, la transferencia se revierte sola y al repartidor le llega «Tu pago no llegó al banco». Llega la alerta **«Pago al banco que falló»**. El
  mismo webhook dos veces no hace nada nuevo; un «pagado» que llega tarde no lo cambia.
- **Stripe rechaza el pago al mandarlo** (cuenta no válida, pagos no permitidos…): no se queda «creado». Queda fallido, el dinero vuelve a su saldo una
  vez, le llega «Tu pago no llegó» y llega la alerta **«Pago al banco que falló»** para revisar su cuenta de pagos.
- **La plataforma no tiene saldo** en Stripe para la transferencia: el pago sigue en camino y se intenta otra vez; Stripe guarda ese «no» con su llave,
  así que pasada **una hora** se manda con una llave nueva (una vez por hora, lo cuida la base).
- **Stripe no contesta** una transferencia, un payout, una devolución, una reversión o la retención de un tramo: se vuelve a intentar con la **misma
  llave** (no se paga, retiene ni devuelve dos veces). A los 5 intentos llega su alerta. Pasadas **23 horas** ya no se manda con esa llave (Stripe la
  olvida a las 24 h): **el servidor le pregunta a Stripe** por su dato (cada 15 minutos, o en el acto con «Preguntar a Stripe ahora» desde la alerta) y
  lo cierra con lo que diga: si salió, queda hecho con lo de Stripe (una sola vez); si Stripe lo rechazó, fallido; si nunca llegó, se manda con una llave
  nueva. Si Stripe tiene varios o un monto distinto, no se cierra solo: lo mira una persona en Stripe. La retención de un tramo que nunca llegó queda
  fallida (no se retuvo nada); si Stripe sí la retuvo, queda retenida, o se suelta en el acto si el tramo ya no tiene repartidor.
- **«Resolver a mano»** (la devolución de un tramo y la reversión de un pago fallido): primero se le pregunta a Stripe (si salió, se cierra con eso y no a
  mano); no se deja en los **10 minutos** siguientes a un envío (Stripe puede no mostrarlo todavía); queda con quién y su nota y nunca se vuelve a mandar.
  Nadie lo hace sobre su propio dinero.
- **Stripe dice que no a la reversión de un pago fallido** (por ejemplo, la transferencia ya se revirtió desde el panel de Stripe): no es «no contestó».
  La reversión queda **fallida** y no se vuelve a mandar; llega (o se reabre) su alerta con el motivo. Lo del pago **sigue retenido** del saldo del
  repartidor hasta que el equipo decide desde la alerta: si el dinero volvió por fuera, **«Resolver a mano»** (también sobre una fallida, con las mismas
  reglas) y entonces vuelve a estar disponible. El libro del repartidor no cambia por esto.
- **Esa alerta no se marca «Resuelta» a secas** mientras la reversión siga pendiente o fallida (tampoco la de «lo que dijo Stripe no se cierra solo» de esa
  reversión): si se cerrara así, lo del pago quedaría retenido para siempre sin que nadie lo viera. Se cierra sola cuando Stripe confirma la reversión, o con
  **«Resolver a mano»** si el dinero volvió por fuera. «Me hago cargo» sí se puede. Las que se habían marcado «Resuelta» así antes de este arreglo volvieron a
  abrirse solas.
- **Si Stripe tiene más de una reversión para ese pago** (o más de una devolución para la devolución de un tramo) llega además la alerta «Lo que dijo
  Stripe no se cierra solo». Si una ya salió, **«Elegir cuál vale»** (en esa alerta, aquí en Esperan a Stripe o en Planes › Ingresos; con nota, nunca sobre
  tu propio dinero): el servidor le vuelve a preguntar a Stripe, la elegida queda como la hecha **una sola vez** (una reversión suelta lo retenido del
  repartidor) y la alerta «sin respuesta» se cierra sola. Si dos personas deciden a la vez, decide una; la otra lee «Ya lo decidió otra persona del equipo».
  Lo que salió de más en Stripe no se deshace desde aquí: queda en la auditoría y se arregla con quien pagó o con el repartidor. «Resolver a mano» solo si
  TODAS las de Stripe fallaron.
- **Un tramo cancelado con su viaje cobrado** (no pasa por el camino normal: lo ya recogido no se cancela y cancelar antes suelta lo retenido): ese
  dinero no va solo al libro del repartidor. Si pasara, llega la alerta **«Lo que dijo Stripe no se cierra solo»** (tramo cancelado), una vez por cobro:
  decide si se le paga (ajuste) o se le devuelve al cliente.
- **Lo capturado que no llega al libro:** el barrido lo asienta solo; lo que falló vuelve a intentarse pasados 30 minutos, lo más viejo primero. Su alerta
  se cierra sola cuando queda asentado y **se reabre sola** si vuelve a fallar; una que el equipo marcó resuelta no se reabre. Lo capturado hace **más de
  14 días** que sigue sin asiento ya no lo intenta el barrido: deja una alerta por cobro («Lo que dijo Stripe no se cierra solo», asiento-viejo:<cobro>)
  para asentarlo a mano con un ajuste. Si el barrido estuvo parado varios días, la vuelta siguiente revisa todo lo que cruzó mientras tanto: ninguno se
  queda sin su alerta.
- **Stripe no contesta al cobrar un tramo** (al «Recogí», la vuelta o la propina): el cobro sigue retenido y el barrido lo reintenta con la **misma
  llave** (no se cobra dos veces). A los **5 intentos** llega la alerta **«Lo que dijo Stripe no se cierra solo»** (captura-tramo:<cobro>), una vez, y
  desde ahí se reintenta cada **30 minutos**. Sale en Pagos y costos › **Esperan a Stripe** y se cierra sola cuando Stripe contesta (cobrado o soltado).
  Si Stripe no lo captura en 7 días, suelta la retención sola.
- **La propina de un tramo entregado cuyo viaje no se cobró** (el banco no dejó cobrar el viaje): la propina es de quien hizo el viaje cobrado, así que
  **no se le cobra a nadie**. Queda retenida y llega la alerta **«Lo que dijo Stripe no se cierra solo»** (propina-sin-viaje:<cobro>), una vez: decide
  con el cliente y el repartidor. Si nadie la cobra, Stripe la suelta sola a los 7 días: entonces el barrido la marca **soltada** (ya no se ve como
  retenida) y la alerta se cierra sola diciendo que no se cobró a nadie; si toca pagarle al repartidor, va con un ajuste desde su 360°.
  Mientras el cobro del viaje siga esperando a Stripe (retenido, sin respuesta) no hay alerta: la propina se cobra en cuanto el viaje quede cobrado.
- **El saldo guardado no es la suma del libro:** el barrido lo mira cada vuelta y avisa («Lo que dijo Stripe no se cierra solo»). No se corrige solo:
  el libro manda y una persona mira por qué.
- **Stripe ya tenía capturado otro monto** de un tramo: el libro anota lo capturado y llega la alerta para revisarlo con la persona.
- **La vuelta al origen de un Mandao no se pudo cobrar** (nadie recibió y la tarjeta de quien lo pidió no pasó, el banco pidió verificar sin la
  persona en la app, o su cuenta se está borrando): el repartidor ya hizo la vuelta y no se le paga sola. Llega **«Lo que dijo Stripe no se cierra solo»**
  (vuelta:<tramo>), una vez por tramo: decide si se le paga con un ajuste. Lo que solo quedó sin respuesta del banco lo reintenta el barrido con la misma
  llave, sin alerta; si al final el banco dice que no se cobró, llega la misma alerta.
- **La vuelta del pedido que se cancela sola** (la ida no se entregó): lo que tenía retenido se suelta solo; si Stripe no lo suelta, llega **«Retención
  atascada»**.
- **Nadie tomó un tramo** y Stripe no suelta la retención (o ya la había cobrado): llega **«Retención atascada»** con qué hacer en Stripe.
- **Conciliación:** la conciliación diaria también compara los cargos de los tramos, sus devoluciones, la transferencia de cada pago, sus reversiones y
  los payouts de las cuentas de repartidores.
- **Interruptores apagados** (de fábrica): la base no deja retener tramos ni crear pagos. «Cobrar ahora» tiene su propio interruptor.

## La corrida de cada lunes y «Cobrar ahora» por día
- En Repartidores › **Pagos y costos** hay dos listas de solo lectura, con «Transacciones: ver»: **Corrida de cada lunes** (por semana: cuántos pagos, el total, cuántos pagados, en camino o fallidos; «Con fallidos» si alguno falló) y **«Cobrar ahora» por día** (hora del este: cuántos cobros, el total y el cargo). Son sumas: no muestran personas ni cuentas. Un pago fallido se atiende en la lista de abajo, en el 360° de la persona.
- Un rol de una ciudad ve solo las sumas de sus ciudades.

## Esperan a Stripe
- Al final de Repartidores › **Pagos y costos**, **Esperan a Stripe** lista las alertas abiertas del dinero del repartidor que esperan una respuesta de
  Stripe (la devolución de un tramo, la reversión de un pago fallido, la transferencia o el payout de un pago y la captura de un tramo sin respuesta):
  qué pasó, la última vez que el servidor le preguntó a Stripe y la ciudad. Lo de las demás áreas sigue en Planes › Ingresos.
- Con «Transacciones: aprobar», cada fila trae **Preguntar a Stripe ahora** y **Resolver a mano** solo cuando el servidor los ofrece (los mismos de
  Planes › Ingresos, con nota obligatoria). Sin ese permiso se ve la lista con un candado.
- Sin nada pendiente dice «Nada espera a Stripe».
- **Devoluciones grandes con segunda firma:** lo que el equipo devuelve de un mismo envío (todos sus tramos) sin segunda firma no pasa de Configuración ›
  Repartidor › «devolución sin segunda firma, por envío»: $150, fijo (no se cambia desde la pantalla, solo por decisión del fundador). Lo que lo pasa («Devolver al cliente» o «Cancelar y devolver») queda **por
  aprobar** y no se toca Stripe; la acción entera espera (no a medias); el envío se cancela igual y al cliente se le dice que el equipo lo está revisando.
  Llega a Transacciones › **Devoluciones por aprobar** (y un aviso al equipo de dinero). La aprueba o la rechaza, con nota, **otra persona** del equipo con
  «Transacciones: aprobar» y de su ciudad: nunca quien la pidió, quien pidió el envío, el repartidor, quien pagó ni alguien del negocio del envío o del
  repartidor (la base también lo impide). Quien pidió una devolución tampoco elige «cuál vale» de la suya.
  Aprobada, sale a Stripe una vez; rechazada, no sale y lo cobrado se puede volver a devolver con otro motivo. Dos personas a la vez: decide una.
- **Pagos con varias transferencias:** si al preguntarle a Stripe por un pago aparecen **varias** transferencias suyas (la llave volvió a valer y la
  primera ya había salido), el pago queda con la etiqueta **VARIAS** y no se cierra solo. Con «Transacciones: aprobar», **Revertir lo que sobra** (con
  nota obligatoria, nunca sobre tu propia cuenta) le pregunta a Stripe en ese momento: el pago sigue con la primera transferencia del monto del pago
  hacia su payout y cada una de las demás se revierte entera, una vez (con su propia llave: no se revierte dos veces). Si Stripe no contesta, la
  reversión queda **EN CAMINO** y el barrido la reintenta (pasada la llave, le pregunta a Stripe); si Stripe dice que no, queda **NO SALIÓ** con su
  alerta. Si Stripe ya no tiene varias, o ninguna es del monto del pago, no cambia nada y te dice por qué.
- Lo que Stripe dejó con **varias** transferencias o un monto distinto de un pago al repartidor también sale aquí (filtro «repartidor»), no solo en la lista de todas las alertas. «Resolver a mano» no se ofrece sobre dinero tuyo (o de una cuenta que se juntó con la tuya): lo decide otra persona del equipo. En la corrida, «1 pago» / «2 pagos» y «1 cobro» / «2 cobros» salen en singular y plural en español e inglés.

## Preguntas frecuentes
- **¿Puedo cambiar un asiento mal puesto?** No: se corrige con un ajuste que dice por qué.
- **¿Por qué un repartidor tiene saldo pero poco disponible?** Tiene un pago fallido cuya transferencia no ha vuelto.
- **¿Qué pasa si devolvemos después de pagarle?** Nada para él: To'Latino absorbe. Un reclamo se hace aparte y nunca deja su saldo bajo cero.
- **¿Se puede pagar otro día que no sea lunes?** No desde Configuración (fijo los lunes, decisión BA); el repartidor puede «Cobrar ahora».
- **¿Un pago a un repartidor atascado se resuelve a mano?** Todavía no: el servidor le pregunta a Stripe y lo cierra con lo que diga; si Stripe tiene
  algo raro (varios, otro monto), se mira en Stripe y se corrige con un ajuste.

## English

_Screens: Super Admin › Drivers › **Payouts and costs** (what is waiting on Stripe, failed payouts and the month's costs: Connect and calls), Transactions › Deliveries and Mandao (refund, adjust and claw back, in the delivery detail), Transactions › **Adjustments to approve** (the global queue), Plans › Revenue › Reconciliation and money alerts, System › Settings › Money and System ›
Switches («repartidor.dinero», «repartidor.cobrar_ahora»). Permission: view with «Transactions: view»; refund, adjust, claw back and pause with
«Transactions: approve». Version: Dec 25, 2026._

### What it does
- **Separate charges and transfers.** Each leg of a Mandao with an independent driver is charged on To'Latino's account (not a business's): it is **held** when ordered and
  **released** if nobody took it. Business deliveries are not charged yet and, with no money held, dispatch does not offer them to independent drivers:
  today only the business's own drivers carry them. Without a driver the database does not allow a charge. A Mandao's trip is
  captured at «Picked up»; the trip back to the pickup (nobody received it), at «Returned»; the tip, right after answering «Delivered» (if the bank does
  not answer, the sweep retries it); and the cancellation fee of a Mandao, when it applies, when whoever ordered it
  cancels: with the driver on the way, after the free minutes since accepting (2 by default) and if they already arrived at the pickup or got closer
  to it (150 m by default). A trip with no captured charge shows
  the driver "To confirm", with no figure. What
  the customer pays and what the driver earns come from the quote the database saved (Rates); nobody types them.
- **The driver ledger** (insert-only): every delivery, tip, return, cancellation, payout, «Cash out now» fee, failed payout, adjustment and clawback is an
  entry that is never edited or deleted. **The balance is the sum of the ledger** (the database computes it as each entry is written); it never goes
  below zero.
- **Available** = balance minus what is **held**: money from a failed payout whose transfer has not come back yet. A customer’s bank dispute holds nothing: the driver is paid in full.
- **Monday payout** (Settings › Money, fixed on Mondays): every driver with a ready account, not paused and with something available gets what is
  available. One per person and week, even if the sweep runs twice or two run at once. **The database sets the amount** when it is created, with the
  balance locked: a «Cash out now» at the same time does not make it fail or overpay. First the transfer to their Express account, then the payout to
  their bank.
- **Every charge and every entry belongs to a leg that exists** (the database does not allow one for a leg that is not there).
- **«Cash out now»**: the database sets the fee (the city's rate), counts the times per day in the city's time and does not allow more than is available.
  The same tap repeated is the same payout.
- **Refund the customer** (all or part) from the platform, with a reason; it goes into the audit log. **Nothing is taken from the driver**: To'Latino
  absorbs it. Claiming money back from the driver is a **clawback**, separate, with a note, tied to a leg and never below zero (what does not fit is
  handled outside and noted).
- **Adjustment** (+ or −) with a note, to correct; **Pause payouts** of an account with a reason (what already left for the bank continues).
- **Every payout is checked again before it is sent**, also one waiting for a retry: with their payouts paused or under review, it waits and shows in the money alerts as
  «Driver payouts to review» (one per person). It goes out by itself when that ends and the alert closes by itself.
- **Review after a serious sanction:** a ban or a suspension for safety or fraud, or a ban of their **account** for fraud or for safety, puts their payouts under review. Decide them within **7 days** on their 360°: if something is not theirs, add a
  **clawback**, then **Resume payouts** with your note. What they worked is always paid. If a payout was already set aside and is waiting,
  **Return to their balance** undoes it in full so you can take from it. From day 8 an **urgent** alert arrives every day, first on the list, and you have to choose: **Resume payouts**, or **Keep reviewing** with your
  written reason (until tomorrow). Nothing is paid or lost by itself.
- **The fee of a «Cash out now» we made wait** (pause or review) goes back to their balance by itself, once; the payout then goes out without a fee. If the money had already started to go out (already transferred), the fee stays. If it was attempted and the result is unknown, the server asks Stripe: if Stripe has it, the fee stays; if it does not have it one hour after the last attempt, the fee goes back; if Stripe does not answer, it waits and the server asks again by itself. If you resume their payouts before it is known, the payout goes out and the fee stays.
- **A fraud dispute:** if a customer tells their bank they do not recognize the charge for a trip, you get an alert with how many that driver has had in 90 days. Their payouts do not wait for it. If you see
  fraud on their side, sanction them for safety or fraud: that opens the review.
- **Adjustment cap and second signature:** each team member can add to driver balances, with positive adjustments, up to their **daily cap** (24 hours;
  System › Settings › Driver › «Balance adjustments · cap per team member per day», $200 by default; 0 = every positive adjustment needs approval).
  Anything above it **does not go into the ledger**: it waits **for approval** in the driver's 360° («Adjustments to approve») and the money team of
  that city gets a notice. **Another team member** with «Transactions: approve» approves or rejects it, with a note; once approved it goes into the
  ledger under their name. Negative adjustments and clawbacks have no such cap.
- **Adjustments to approve (the queue):** Transactions › **Adjustments to approve** gathers them from every city in your role, oldest first, with their
  numbers (to approve, expire today, approved and rejected or expired in 30 days), filters (To approve · Approved · Rejected · Expired) and «See more».
  Each shows the amount, the driver, the note, who requested it and when it expires; tapping it opens the driver's 360°. Approve and Reject ask for a note
  and only show to someone who can decide: whoever requested it sees «YOU REQUESTED IT» and, if you are the driver, «IT’S YOUR ACCOUNT», with no buttons.
  The notice to the money team links here.
- **They expire:** an adjustment to approve that nobody decides within **7 days** (System › Settings › Driver › «Balance adjustments · days to approve
  an adjustment», 1 to 30) becomes **expired**: it doesn't go into the ledger, it can no longer be approved or rejected and it is not deleted (it stays
  in the queue, Expired filter, and in the audit log as «repartidor.ajuste_vencido»). If needed, request it again with a new note.
- **Costs › Connect**: the sweep estimates the month every day (active accounts, payouts and the instant payout percentage, with the costs in Settings ›
  Money). It shows in the daily report and, if it goes over the monthly alert, the **«Monthly Connect cost over the alert»** alert arrives, once.

### What happens in each case
- **An adjustment goes over your daily cap:** it says «It’s over your daily cap: it’s waiting for approval». You can't approve it yourself (nobody can
  on their own account); the same tap repeated is the same request. Once approved it is not decided again; rejected, it doesn't go into the ledger.
  Everything stays in the audit log. The database enforces it even if someone skips the screen, and two adjustments at once don't get past the cap.
- **You repeat an adjustment already requested (the same key: a double tap or the network):** it says what really happened to it: «That adjustment is
  already waiting for approval», «That adjustment was already approved: it’s in the ledger», «…another team member rejected it: it didn't go into the
  ledger» or «…expired without a decision». Never another request or another entry. Only if it is **the same one**: the same driver, the same amount (and
  for a clawback, the same leg) and the same person who requested it. If the key belongs to another request: «That key was already used for another
  request: nothing was written. Reload the page and try again.»
- **You try to approve one past its deadline:** «That adjustment expired without a decision: it didn't go into the ledger.» It becomes expired right
  then (it doesn't wait for the sweep).
- **The bank returns a payout** (also days after it was marked paid): the payout is failed, the money (and the fee, if any) **goes back to the balance**
  once, the transfer is reversed on its own and the driver gets «Your payout did not reach the bank». The **«Failed bank payout»** alert arrives. The same
  webhook twice does nothing new; a late «paid» does not change it.
- **Stripe rejects the payout when it is sent** (invalid account, payouts not allowed…): it does not stay «created». It is failed, the money goes back to
  their balance once, they get «Your payout did not arrive» and the **«Failed bank payout»** alert arrives to check their payout account.
- **The platform has no balance** in Stripe for the transfer: the payout stays on its way and is retried; Stripe keeps that «no» with its key, so after
  **one hour** it is sent with a new key (once per hour, enforced by the database).
- **Stripe does not answer** a transfer, payout, refund, reversal or a leg hold: it is retried with the **same key** (nothing is paid, held or refunded
  twice). After 5 attempts its alert arrives. After **23 hours** it is no longer sent with that key (Stripe forgets it at 24 h): **the server asks
  Stripe** for its reference (every 15 minutes, or right away with «Ask Stripe now» from the alert) and closes it with the answer: if it went out, it is
  done with Stripe's object (once); if Stripe rejected it, failed; if it never arrived, it is sent with a new key. If Stripe has several or a different
  amount, it does not close by itself: a person checks it in Stripe. A leg hold that never arrived is failed (nothing was held); if Stripe did hold it, it
  stays held, or is released right away if the leg no longer has a driver.
- **«Resolve manually»** (a leg refund and the reversal of a failed payout): Stripe is asked first (if it went out, it closes with that, not manually); it
  is not allowed in the **10 minutes** after a send (Stripe may not show it yet); it keeps who and their note and is never sent again. Nobody does it on
  their own money.
- **Stripe says no to the reversal of a failed payout** (for example, the transfer was already reversed from the Stripe dashboard): it is not «no answer».
  The reversal is **failed** and is not sent again; its alert arrives (or reopens) with the reason. The payout money **stays held** from the driver's
  balance until the team decides from the alert: if the money came back another way, **«Resolve manually»** (also on a failed one, with the same rules)
  and then it is available again. The driver's ledger does not change because of this.
- **That alert can't just be marked «Resolved»** while the reversal is still pending or failed (nor the «what Stripe said doesn't close by itself» alert of that
  reversal): closing it that way would leave the payout money held forever with nobody looking at it. It closes by itself when Stripe confirms the reversal,
  or with **«Resolve manually»** if the money came back another way. «I'll take it» is still allowed. The ones marked «Resolved» that way before this fix
  reopened on their own.
- **If Stripe has more than one reversal for that payout** (or more than one refund for a leg refund), the «What Stripe said doesn't close by itself» alert
  also arrives. If one went out, **«Choose which counts»** (on that alert, here in Waiting on Stripe or in Plans › Revenue; with a note, never on your own
  money): the server asks Stripe again, the chosen one becomes the done one **only once** (a reversal releases the driver's held money) and the «no answer»
  alert closes by itself. If two people decide at the same time, one decides; the other reads «Another team member already decided it». What went out in
  excess in Stripe is not undone from here: it stays in the audit log and is sorted out with the payer or the driver. «Resolve manually» only if ALL of
  Stripe's failed.
- **A canceled leg with its trip charged** (it does not happen on the normal path: a picked-up leg is not canceled and canceling earlier releases the
  hold): that money does not go to the driver's ledger on its own. If it happened, the **«What Stripe said doesn't close by itself»** alert arrives
  (canceled leg), once per charge: decide whether to pay the driver (adjustment) or refund the customer.
- **Captured money that does not reach the ledger:** the sweep posts it on its own; what failed is retried after 30 minutes, oldest first. Its alert
  closes by itself once posted and **reopens by itself** if it fails again; one the team marked resolved does not reopen. Money captured **more than 14
  days** ago that still has no entry is no longer tried by the sweep: it leaves one alert per charge («What Stripe said doesn't close by itself»,
  asiento-viejo:<charge>) to post it manually with an adjustment. If the sweep was stopped for several days, the next round checks everything that
  crossed in the meantime: none is left without its alert.
- **Stripe does not answer when charging a leg** (at «Picked up», the trip back or the tip): the charge stays on hold and the sweep retries it with the
  **same key** (nothing is charged twice). After **5 attempts** the **«What Stripe said doesn't close by itself»** alert arrives (captura-tramo:<charge>),
  once, and from then on it is retried every **30 minutes**. It shows in Payouts and costs › **Waiting on Stripe** and closes by itself when Stripe
  answers (charged or released). If Stripe does not capture it within 7 days, it releases the hold by itself.
- **The tip of a delivered leg whose trip was not charged** (the bank did not allow charging the trip): the tip belongs to whoever made the charged trip,
  so **nobody is charged for it**. It stays on hold and the **«What Stripe said doesn't close by itself»** alert arrives (propina-sin-viaje:<charge>),
  once: decide with the customer and the driver. If nobody captures it, Stripe releases it by itself after 7 days: the sweep then marks it **released**
  (it no longer shows as on hold) and the alert closes by itself saying nobody was charged; if the driver should be paid, add an adjustment from their 360°.
  While the trip charge is still waiting on Stripe (on hold, no answer) there is no alert: the tip is captured as soon as the trip is captured.
- **The stored balance is not the sum of the ledger:** the sweep checks every round and alerts («What Stripe said doesn't close by itself»). It is not
  fixed on its own: the ledger rules and a person looks into why.
- **Stripe had already captured a different amount** for a leg: the ledger records what was captured and an alert arrives to check it with the person.
- **A Mandao's trip back to the pickup could not be charged** (nobody received it and the orderer's card didn't go through, the bank asked to verify
  without the person in the app, or their account is being deleted): the driver already made the trip back and is not paid on their own. **«What Stripe
  said doesn't close by itself»** arrives (vuelta:<leg>), once per leg: decide whether to pay them with an adjustment. What only got no answer from the
  bank is retried by the sweep with the same key, with no alert; if the bank finally says it was not charged, the same alert arrives.
- **The ordered return that cancels on its own** (the first trip wasn't delivered): what it had on hold is released on its own; if Stripe doesn't
  release it, **«Stuck hold»** arrives.
- **Nobody took a leg** and Stripe does not release the hold (or had already charged it): **«Stuck hold»** arrives with what to do in Stripe.
- **Reconciliation:** the daily reconciliation also compares leg charges, their refunds, each payout's transfer, its reversals and the payouts of driver
  accounts.
- **Switches off** (factory default): the database does not allow holding legs or creating payouts. «Cash out now» has its own switch.

### Every Monday's run and “Cash out now” by day
- In Drivers › **Payouts and costs** there are two read-only lists, with “Transactions: view”: **Every Monday's run** (per week: how many payouts, the total, how many paid, on the way or failed; “With failures” if any failed) and **“Cash out now” by day** (Eastern time: how many cash-outs, the total and the fee). They are sums: they show no people or accounts. A failed payout is handled in the list below, in the person's 360°.
- A city role sees only the sums for its cities.

### Waiting on Stripe
- At the end of Drivers › **Payouts and costs**, **Waiting on Stripe** lists the open driver-money alerts that wait on an answer from Stripe (a leg
  refund, the reversal of a failed payout, a payout's transfer or payout, and a leg capture with no answer): what happened, the last time the server asked
  Stripe and the city. Everything else stays in Plans › Revenue.
- With «Transactions: approve», each row has **Ask Stripe now** and **Resolve manually** only when the server offers them (the same as in Plans ›
  Revenue, with a required note). Without that permission the list shows with a lock.
- With nothing pending it says «Nothing is waiting on Stripe».
- **Large refunds with a second signature:** what the team refunds from one delivery (all its legs) without a second signature stays within Settings ›
  Driver › «refund without a second signature, per delivery»: $150, fixed (not changed from the screen, only by founder decision). Anything above it («Refund the customer» or «Cancel and refund») waits **for
  approval** and Stripe is not touched; the whole action waits (not half of it); the delivery is still canceled and the customer is told the team is
  reviewing it. It lands in Transactions › **Refunds to approve** (and the money team is notified). **Another person** on the team with «Transactions:
  approve» in its city approves or rejects it with a note: never whoever requested it, whoever requested the delivery, the driver, the payer or someone
  from the delivery's or the driver's business (the database enforces it too). Whoever requested a refund doesn't «choose which counts» for it either. Approved, it goes to Stripe once; rejected, nothing goes out and the charge can be refunded again with another reason. Two
  people at once: one decides.
- **Payouts with several transfers:** if asking Stripe about a payout finds **several** of its transfers (the key became valid again and the first had
  already gone out), the payout shows the **SEVERAL** tag and does not close by itself. With «Transactions: approve», **Reverse the extra** (with a
  required note, never on your own account) asks Stripe at that moment: the payout keeps the first transfer for the payout's amount on its way to the
  payout and each of the others is reversed in full, once (with its own key: nothing is reversed twice). If Stripe doesn't answer, the reversal stays
  **ON THE WAY** and the sweep retries it (past the key, it asks Stripe); if Stripe says no, it stays **NOT DONE** with its alert. If Stripe no
  longer has several, or none matches the payout's amount, nothing changes and it tells you why.
- What Stripe left with **several** transfers or a different amount on a driver payout also shows here (“driver” filter), not only in the all-alerts list. “Resolve manually” is not offered on your own money (or an account merged with yours): another team member decides it. In the run, “1 payout” / “2 payouts” and “1 charge” / “2 charges” show in singular and plural in Spanish and English.

### FAQ
- **Can I change a wrong entry?** No: it is fixed with an adjustment that says why.
- **Why does a driver have a balance but little available?** They have a failed payout whose transfer has not come back.
- **What if we refund after paying the driver?** Nothing for them: To'Latino absorbs it. A clawback is separate and never takes their balance below zero.
- **Can payouts be on a day other than Monday?** Not from Settings (fixed on Mondays, decision BA); the driver can «Cash out now».
- **Can a stuck driver payout be resolved manually?** Not yet: the server asks Stripe and closes it with the answer; if Stripe has something odd
  (several, another amount), it is checked in Stripe and fixed with an adjustment.
