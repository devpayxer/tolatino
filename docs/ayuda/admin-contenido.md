# Super Admin · Contenido y Transacciones

_Pantallas: `/admin/contenido` (ADM-CONT) y `/admin/transacciones` (ADM-TX). Escritorio y teléfono. Acotado a las ciudades de quien mira. Versión: 23
dic 2026. Audiencia: equipo. Tema: equipo._

## Contenido
- **Qué es:** todo lo que escriben vecinos y negocios y ya existe: **reseñas**, **novedades**, **comentarios** de novedades y
  **vacantes**. Cifras (reseñas y comentarios, reportes abiertos, novedades y vacantes, ocultos), pestañas por tipo, búsqueda
  por texto, autor o negocio, y filtros **Con reporte**, **Ocultos** y **Votos negativos**. Lo reportado sale primero.
- **Ocultar / Mostrar** pide un motivo (plantillas o escrito). La reseña sale de la página y de las estrellas y el autor ve el
  motivo; la novedad y la vacante salen de la página y el dueño ve el motivo en su panel (la vacante deja de recibir
  solicitudes; las que tiene se quedan); el comentario sale de la novedad. Nada se borra; todo queda en la auditoría.
- **Ver negocio** abre su 360 › Contenido. Permiso: ver con `cont:ver`; ocultar con `neg:retirar`.
- Publicaciones de la Comunidad, comentarios de vecinos, auto-moderación, «Hoy en el barrio» y cuenta oficial
  están abajo y en `admin-cuenta-oficial.md`.

### Publicaciones de la Comunidad
- Pestaña **Publicaciones** (y en **Todo**): preguntas, recomendaciones, encuestas y publicaciones de los vecinos y de la cuenta
  oficial de la ciudad, con tipo, autor, el negocio recomendado, votos + / −, si está fijada o con comentarios bloqueados y, si
  está oculta, el motivo. Las que su autor borró no salen aquí (quedan en la base como borradas).
- **Ocultar / Restaurar** (Admin y Moderador): con motivo. Sale del muro y de su página para todos; el autor la sigue viendo con
  el motivo y recibe el aviso «Ocultamos tu publicación» (sin SMS). Restaurar la devuelve y le avisa. Al ocultarla deja de estar fijada.
- **Fijar / Desfijar** (Admin, Ciudad, Moderador): con motivo; sale arriba del muro de su ciudad **7 días**, una a la vez (la que
  estaba fijada se desfija). No cambia los votos de nadie.
- **Bloquear / Abrir comentarios**: con motivo; nadie más comenta ni responde en el hilo, lo que ya está se queda.
- **Ver** abre la publicación como la ve un vecino. Todo queda en la auditoría (`com.publicacion.*`) con antes → después.

### Comentarios de vecinos
- Pestaña **Comentarios de vecinos** (y en **Todo**): comentarios y respuestas del hilo de la Comunidad, con autor, el negocio
  que recomiendan, votos + / − y, si está oculto, el motivo. Los que su autor borró no salen aquí.
- **Ocultar / Restaurar** (Admin y Moderador): con motivo. Sale del hilo para todos (si tenía respuestas, queda «Comentario oculto
  por las reglas del barrio») y deja de contar en «Recomendados en este hilo»; el autor recibe «Ocultamos tu comentario» con el
  motivo (sin SMS). Restaurar lo devuelve y le avisa. **Ver** abre la publicación en ese comentario. Auditoría `com.comentario.*`.

### Hoy en el barrio
- Pestaña **Hoy en el barrio** (la cifra «HOY EN EL BARRIO» de arriba también la abre): lo que sale **ahora** en Hoy en tus
  ciudades, con su **origen** (la novedad de qué negocio, quién la publicó en su panel, hace cuánto, cuántos lo siguen) y la
  etiqueta **EN HOY · QUEDAN N H**. Debajo, lo que To'Latino **retiró de Hoy** en las últimas 24 h, con quién y por qué.
- Sale exactamente lo mismo que ve la gente: la regla vive en la base (novedad en vivo de un negocio **Pro** con Novedades encendido,
  sin pausa, no oculta, no detenida, sin vencer, **para todos** —no «solo seguidores»—, publicada hace menos de **24 h** y no
  retirada). Lo de un negocio Free, lo oculto, lo detenido, lo vencido o lo de más de 24 h nunca sale (guardián `hoySoloEnVivo`).
- **Retirar de Hoy** (Admin y Moderador, `cont:retirar`): pide motivo (plantillas: no es una novedad, engañosa o con precio falso,
  datos de otra persona, repetida, rompe las reglas). La novedad **sigue en la página del negocio**; solo sale de Hoy. El negocio
  recibe «Retiramos una novedad de Hoy en el barrio» con el motivo (sin SMS) y lo ve en su panel. **Devolver a Hoy** lo deshace si
  todavía está en sus 24 h. Para quitarla también de su página, se oculta desde **Novedades**. Auditoría `hoy.retirar` / `hoy.devolver`.
- **Ver en su página** abre la ficha › Novedades; **Negocio 360** abre su contenido.

### Cuenta oficial
- Pestaña **Cuenta oficial**: escribir, programar y fijar como «To'Latino {Ciudad}». Detalle en `admin-cuenta-oficial.md`.

### Pestañas, filtros y acciones de Contenido
- **Pestañas** (como el prototipo): **Todo · Publicaciones · Comentarios · Hoy en el barrio · Reseñas · Auto-moderación · Cuenta oficial**.
  Novedades, comentarios de novedades y vacantes siguen en **Todo** con el filtro **Tipo**.
- **Filtros:** Tipo, **Ciudad**, **Se ven / Ocultos**, **Con reporte**, **Votos negativos**, **10+ votos**, **De invitados** (vive en otra
  ciudad), **Rango del autor** (4, 7 o 9 o más) y **autor** (desde Usuarios 360° › Comunidad › «Ver todo en Contenido»). Búsqueda por texto,
  autor o negocio. Lo reportado sale primero. **Páginas con cursor** (← →): nunca se salta ni se repite una fila aunque entren nuevas.
- **Ver hilo:** la publicación como en la Comunidad (autor, rango, tema, fotos, encuesta con sus votos, el negocio recomendado, votos) y sus
  comentarios, los más votados primero y cada respuesta debajo; lo oculto sale marcado con su motivo. Abierto desde un comentario, ese
  comentario va **marcado y a la vista** («COMENTARIO DE ORIGEN»). Desde ahí: Ocultar / Restaurar con motivo, ir al autor o al reporte.
- **Ocultar los N reportados** (escritorio, quien puede ocultar): oculta de una vez las publicaciones y comentarios de la Comunidad que se ven
  y tienen un reporte abierto. Pide un motivo; muestra el **progreso** (N de M) y al final cuántos se ocultaron y **cuáles no y por qué**.
  **La cuenta oficial nunca se oculta en lote** (sale como «no se pudo»: si hace falta, ocúltala sola desde su fila). Cada autor recibe el
  motivo con «Apelar»; quienes reportaron, el resultado (sin nombres); los reportes y el caso de la cola Reportes quedan decididos; todo en la
  auditoría (`com.publicacion.ocultar_lote`, `com.comentario.ocultar_lote`).
- **Mover de ciudad** (Admin, Ciudad, Moderador; tus ciudades): una publicación que habla de otra ciudad pasa a su muro con sus comentarios;
  la ubicación la vuelve a poner el sistema (centro del barrio o de la ciudad, nunca la de la persona) y se desfija. Una **recomendación** o
  un hilo con negocios recomendados **no se mueve** (va con su negocio): se oculta con el motivo. Queda en la auditoría.
- Las cifras y el tiempo de Contenido salen de la base; los plazos (minutos para editar, días para apelar) de **Sistema › Configuración**.
- Arriba, **PUBLICACIONES**, comentarios y reseñas son totales que el sistema vuelve a contar **cada 10 minutos** (contarlos en cada vista era
  muy lento con millones); **REPORTES ABIERTOS**, **OCULTOS**, Hoy en el barrio y «Ocultar los N reportados» se cuentan al momento.

## Transacciones
- **Qué es:** pedidos, reservaciones y citas de los **últimos 90 días**. Cifras: hoy (y lo pedido hoy), lo retenido ahora, pedidos
  terminados en 90 días, los que no se dieron (cancelados, rechazados o sin respuesta) y reservaciones. Pestañas Todas, Pedidos
  y Reservaciones; estados Pendiente, En curso, Terminado, Cancelado y No se dio; búsqueda por número, negocio o cliente.
- **Exportar** (permiso `tx:exportar`): CSV de lo filtrado (hasta 5,000 filas), con las celdas protegidas contra fórmulas; queda
  en la auditoría.
- **Dinero:** pedidos, reservaciones y citas se pagan en el local, al recibir o **con tarjeta en la app**; cada cobro dice su estado
  (**retenido · cobrado · liberado · devuelto**). En citas, la tarjeta cubre lo que se cobra en la app: el depósito, la visita, el estimado aprobado y lo
  que se sume después; la comisión (8 %) va sobre eso, sin el impuesto. Las disputas del banco tienen su cola (ver `disputas.md`).
- **Devolver** (permiso `tx:aprobar`, con motivo): sale en toda operación con algo cobrado en la app por devolver, también en una cita sin depósito. La
  hoja propone **lo que queda de toda la operación** y dice de dónde sale: lo cobrado, menos lo ya devuelto y lo que va en camino. Se puede cambiar por
  menos, nunca por más. Si hubo varios cobros, se reparte entre ellos. Al terminar, la fila y la hoja enseñan lo que queda.

  | Caso | Qué pasa |
  |---|---|
  | Ya se devolvió todo | No sale «Devolver». |
  | Hay una devolución en camino | La fila dice cuánto, aparte de lo ya devuelto. Mientras tanto no sale **Devolver**; la fila dice hasta cuánto se podrá cuando termine. |
  | El banco tiene una disputa abierta de cualquiera de sus cobros | La fila lo dice y no sale «Devolver»: se mira en Disputas. Si la gana el negocio, vuelve a salir; si la pierde, sale solo por lo que el banco no devolvió. |
  | Tocas «Devolver» dos veces | Sale una sola vez. |
  | Es una renta | Se devuelve la renta; el depósito de seguridad va aparte, en su propio paso. |
  | Es un apartado en plan de pagos | No se devuelve por monto: su dinero vuelve al cancelar el plan. |
  | Tu rol no aprueba dinero | No ves «Devolver» y el servidor tampoco lo deja. |
- **Evento privado** (pestaña «Evento privado»): cada solicitud EP-… con personas, para cuándo, cuántas propuestas, la versión aceptada, el
  total, el depósito y su estado (retenido · cobrado · devuelto), si se quedó con el restaurante, la comisión y cómo cerró. **Devolver** (permiso
  `tx:aprobar`) devuelve hasta lo cobrado menos lo devuelto, con motivo y auditoría. Las ayudas van a Colas › Soporte y las disputas del banco a
  Colas › Disputas, como el resto.

### Pedidos que no llegan y cancelar lo aceptado
- **Cancelar pedido** (permiso `tx:aprobar`, en las ciudades de tu rol): un pedido de **comida o del mercado ya aceptado que no ha salido**. Eliges el motivo, que lo ve el
- **Cancelar fiesta** y **Cerrar fiesta** (permiso `tx:aprobar`, en las ciudades de tu rol): una fiesta por confirmar o confirmada. Al cancelar eliges qué pasa con el depósito: **el negocio falló** (vuelve todo y le cuenta al negocio), **sin culpa de nadie** (vuelve todo) o **como si cancelara el cliente** (rige la política que aceptó). «Cerrar» sale cuando la fiesta ya terminó y no mueve dinero. El motivo es obligatorio y todo queda en la auditoría. Nunca la tuya ni la de un negocio tuyo; con un caso abierto se decide en Colas.
  cliente: el negocio no puede hacerlo, lo pidió el cliente, no hay quien lo entregue, error nuestro u otro. Antes de confirmar ves cuánto vuelve: **siempre todo** (lo
  retenido se suelta, lo cobrado se devuelve). Avisa al cliente, al negocio y al repartidor que lo tenía, y queda en la auditoría. No cuenta en la tasa del negocio.
- **Cancelar apartado** (mismo permiso y mismas ciudades): un apartado de tienda **ya confirmado que no ha salido**. Lo retenido se suelta; si es un plan de pagos, vuelve todo
  lo que pagó, sin cargo, y lo pagado en la tienda lo devuelve la tienda. Lo apartado vuelve a las existencias, menos con «El negocio no puede hacerlo». Un **encargo con
  fecha** no se cancela aquí: lo cancela la tienda desde su panel.
- **Pedidos sin cerrar:** la lista de arriba. Cada fila dice cuál es: **En camino** (salió y nadie lo cerró; comida y mercado, a las **3 horas** en camino; tiendas, al máximo de días del envío
  más **9**, 2 del aviso y 7 más) o **En el local** (un pedido del mercado aceptado, con su hora pasada hace **3 horas**, que nadie entregó ni recogió: que lo entregue o lo cancele).
  Es también una alerta del dinero. Habla con el negocio: lo cierra él, como «Entregado» o «No se pudo entregar». La alerta se cierra sola cuando el pedido sale, se entrega o se cancela.
- **Ver cierre** (en uno cancelado): quién lo cerró, cuándo, el motivo, qué pasó con cada cobro y, si fue «Nadie lo recibió», las pruebas del repartidor.
  También en una **cita o visita** cancelada. En Salud y Profesionales el motivo que escribió el negocio no sale. Cada cita dice **para cuándo es**, en la hora de su ciudad.

| Caso | Qué pasa |
|---|---|
| Ya va en camino o el repartidor ya lo recogió | No se cancela: lo cierra el negocio con «No se pudo entregar». |
| Tiene un viaje de DoorDash vivo | Primero se cancela el viaje. En el detalle de DoorDash, «Cancelar en DoorDash» › **La entrega y el pedido** hace las dos cosas. |
| El cobro tiene una disputa | No se cancela: se resuelve desde la disputa. |
| Es tuyo o de un negocio tuyo | Lo cancela otra persona del equipo. |
| El cliente dice «No me llegó» y el negocio no contesta en 24 horas | Llega a Colas › Ayuda con pedidos y citas. Si su pago solo está retenido y el pedido sigue en camino, el caso lo dice: no hay nada cobrado que devolver y el negocio tiene que cerrarlo. |

**¿Cuánto vuelve si no se entregó?** «No pudo llevarlo»: todo. «Nadie lo recibió»: en comida, nada; en el mercado, todo menos el envío y la propina; en tiendas no existe.
**¿Puedo cerrar yo un pedido en camino?** No desde aquí: lo cierra el negocio desde su panel.

## Lo tuyo lo decide otra persona del equipo (30 nov)
Una publicación o un comentario que escribió tu cuenta (o una que To'Latino juntó con la tuya), lo que recomienda un negocio tuyo, y las reseñas,
novedades, vacantes y comentarios de un negocio tuyo salen sin acciones, y arriba lo dice: «Lo que escribió tu cuenta (…) y lo de un negocio tuyo sale
sin acciones: lo decide otra persona del equipo.» El servidor rechaza ocultarlo o restaurarlo, fijarlo, cerrar sus comentarios o moverlo de ciudad,
también en «Ocultar los N reportados» (sale como un fallo con su motivo). En Hoy en el barrio, la novedad de un negocio tuyo sale sin «Retirar de Hoy»
ni «Devolver a Hoy». Transacciones: una operación de un negocio tuyo sale sin «Devolver».

## English

### Content
- **What it is:** everything neighbors and businesses write that already exists: **reviews**, **updates**, update **comments** and **job posts**. Figures
  (reviews and comments, open reports, updates and job posts, hidden), tabs by type, search by text, author or business, and the filters **Reported**,
  **Hidden** and **Downvoted**. What is reported comes first.
- **Hide / Show** asks for a reason (templates or written). The review leaves the page and the stars and the author sees the reason; the update and the job post
  leave the page and the owner sees the reason in their panel (the job post stops receiving applications; the ones it already has stay); the comment leaves the
  update. Nothing is deleted; everything goes in the audit log.
- **See business** opens its 360 › Content. Permission: view with `cont:ver`; hide with `neg:retirar`.
- Community posts, neighbor comments, auto-moderation, «Today nearby» and the official account are below and in `admin-cuenta-oficial.md`.

#### Community posts
- **Posts** tab (and in **All**): questions, recommendations, polls and posts from neighbors and from the city's official account, with type, author, the
  recommended business, votes + / −, whether it is pinned or has comments locked and, if hidden, the reason. The ones their author deleted do not show here
  (they stay in the database as deleted).
- **Hide / Restore** (Admin and Moderator): with a reason. It leaves the wall and its page for everyone; the author still sees it with the reason and gets the
  notice «We hid your post» (no SMS). Restore brings it back and notifies them. Hiding it also unpins it.
- **Pin / Unpin** (Admin, City, Moderator): with a reason; it goes to the top of its city's wall for **7 days**, one at a time (the one that was pinned gets
  unpinned). It does not change anyone's votes.
- **Lock / Open comments**: with a reason; nobody else comments or replies in the thread, and what is already there stays.
- **View** opens the post the way a neighbor sees it. Everything goes in the audit log (`com.publicacion.*`) with before → after.

#### Neighbor comments
- **Neighbor comments** tab (and in **All**): comments and replies in Community threads, with author, the business they recommend, votes + / − and, if hidden,
  the reason. The ones their author deleted do not show here.
- **Hide / Restore** (Admin and Moderator): with a reason. It leaves the thread for everyone (if it had replies, it stays as «Comment hidden under the
  neighborhood rules») and stops counting in «Recommended in this thread»; the author gets «We hid your comment» with the reason (no SMS). Restore brings it
  back and notifies them. **View** opens the post at that comment. Audit entries `com.comentario.*`.

#### Today nearby
- **Today nearby** tab (the «TODAY NEARBY» figure at the top opens it too): what shows **right now** in Today in your cities, with its **origin** (which
  business's update, who posted it in their panel, how long ago, how many follow it) and the label **ON TODAY · N H LEFT**. Below it, what To'Latino **removed
  from Today** in the last 24 h, with who and why.
- It shows exactly what people see: the rule lives in the database (a live update from a **Pro** business with Updates turned on, not paused, not hidden, not
  stopped, not expired, **for everyone** —not «followers only»—, posted less than **24 h** ago and not removed). Anything from a Free business, hidden, stopped,
  expired or older than 24 h never shows (guardian `hoySoloEnVivo`).
- **Remove from Today** (Admin and Moderator, `cont:retirar`): asks for a reason (templates: it is not an update, misleading or with a false price, someone
  else's data, repeated, breaks the rules). The update **stays on the business page**; it only leaves Today. The business gets «We removed an update from Today
  in the neighborhood» with the reason (no SMS) and sees it in their panel. **Put back on Today** undoes it if it is still within its 24 h. To remove it from
  its page too, hide it from **Updates**. Audit entries `hoy.retirar` / `hoy.devolver`.
- **See on their page** opens the business page › Updates; **Business 360** opens its content.

#### Official account
- **Official account** tab: write, schedule and pin as «To'Latino {City}». Details in `admin-cuenta-oficial.md`.

#### Tabs, filters and actions in Content
- **Tabs** (as in the prototype): **All · Posts · Comments · Today nearby · Reviews · Auto-moderation · Official account**. Updates, update comments and job
  posts stay in **All** with the **Type** filter.
- **Filters:** Type, **City**, **Visible / Hidden**, **Reported**, **Downvoted**, **10+ votes**, **From visitors** (lives in another city), **Author rank**
  (4, 7 or 9 or more) and **author** (from Users 360° › Community › «See all in Content»). Search by text, author or business. What is reported comes first.
  **Cursor pages** (← →): a row is never skipped or repeated even when new ones come in.
- **View thread:** the post as in the Community (author, rank, topic, photos, poll with its votes, the recommended business, votes) and its comments, the most
  voted first and each reply under its comment; what is hidden shows marked with its reason. When opened from a comment, that comment is **marked and in view**
  («ORIGIN COMMENT»). From there: Hide / Restore with a reason, go to the author or to the report.
- **Hide the N reported** (desktop, whoever can hide): hides at once the visible Community posts and comments that have an open report. It asks for a reason;
  it shows the **progress** (N of M) and at the end how many were hidden and **which were not and why**. **The official account is never hidden in bulk**
  (it shows as «COULD NOT»: if needed, hide it on its own from its row). Each author gets the reason with «Appeal»; those who reported get the result (no
  names); the reports and the case in the Reports queue are decided; everything is in the audit log (`com.publicacion.ocultar_lote`, `com.comentario.ocultar_lote`).
- **Move city** (Admin, City, Moderator; your cities): a post that talks about another city moves to that city's wall with its comments; the location is set
  again by the system (center of the neighborhood or the city, never the person's) and it is unpinned. A **recommendation** or a thread with recommended
  businesses **does not move** (it goes with its business): hide it with the reason. It goes in the audit log.
- The figures and times in Content come from the database; the deadlines (minutes to edit, days to appeal) come from **System › Configuration**.
- At the top, **POSTS**, comments and reviews are totals that the system recounts **every 10 minutes** (counting them on every view was too slow with
  millions); **OPEN REPORTS**, **HIDDEN**, Today nearby and «Hide the N reported» are counted right away.

### Transactions
- **What it is:** orders, reservations and appointments from the **last 90 days**. Figures: today (and what was ordered today), what is held now, orders
  finished in 90 days, the ones that did not happen (canceled, rejected or unanswered) and reservations. Tabs All, Orders and Reservations; statuses Pending,
  In progress, Done, Canceled and Did not happen; search by number, business or customer.
- **Export** (permission `tx:exportar`): CSV of what is filtered (up to 5,000 rows), with cells protected against formulas; it goes in the audit log.
- **Money:** orders, reservations and appointments are paid at the business, on receipt or **by card in the app**; each charge shows its status
  (**held · charged · released · refunded**). For appointments, the card covers what is charged in the app: the deposit, the visit, the approved estimate and
  anything added later; the commission (8 %) applies to that, before tax. Bank disputes have their own queue (see `disputas.md`).
- **Refund** (permission `tx:aprobar`, with a reason): shows on every operation with money charged in the app left to refund, including a booking with no
  deposit. The sheet proposes **what is left of the whole operation** and says where it comes from: what was charged, minus what was already refunded and
  what is on its way. You can lower it, never raise it. If there were several charges, it is split among them. Afterwards, the row and the sheet show what is left.

  | Case | What happens |
  |---|---|
  | Everything was already refunded | «Refund» does not show. |
  | A refund is on its way | The row says how much, apart from what was already refunded. That charge has no other refund until it finishes. |
  | The bank has an open dispute on any of its charges | The row says so and «Refund» does not show: see Disputes. If the business wins it, it shows again; if it loses, only for what the bank did not return. |
  | You tap «Refund» twice | It goes out only once. |
  | It is a rental | The rental is refunded; the security deposit is separate, in its own step. |
  | It is a layaway | It is not refunded by amount: its money goes back when the plan is cancelled. |
  | Your role does not approve money | You do not see «Refund», and the server does not allow it either. |
- **Private event** (the «Private event» tab): each EP-… request with people, for when, how many proposals, the accepted version, the total, the deposit and
  its status (held · charged · refunded), whether it stayed with the restaurant, the commission and how it closed. **Refund** (permission `tx:aprobar`) returns
  up to what was charged minus what was refunded, with a reason and audit. Help requests go to Queues › Support and bank disputes to Queues › Disputes, like
  the rest.

#### Orders that do not arrive, and cancelling accepted ones
- **Cancel order** (permission `tx:aprobar`, in your role's cities): a **food or market order already accepted that has not left**. You pick the reason, which the customer
- **Cancel party** and **Close party** (`tx:aprobar` permission, in your role's cities): a party that is pending or confirmed. When you cancel you choose what happens to the deposit: **the business failed** (full refund, and it counts against the business), **nobody's fault** (full refund) or **as if the customer cancelled** (the policy they accepted applies). “Close” appears once the party is over and moves no money. A reason is required and everything is audited. Never your own or one from a business of yours; with an open case, it is decided in Queues.
  sees: the business cannot fulfill it, the customer asked for it, nobody available to deliver it, our mistake or other. Before confirming you see how much goes back:
  **always everything** (holds are released, charges are refunded). It notifies the customer, the business and the driver who had it, and goes in the audit log. It does not count in the business's rate.
- **Cancel hold** (same permission, same cities): a store hold **already confirmed that has not left**. What was held on the card is released; on a layaway plan, everything they paid
  goes back with no fee, and the store gives back what was paid at the store. The items go back to stock, except with "The business can't do it". A **special order with a date**
  is not cancelled here: the store cancels it from its dashboard.
- **Orders that left and were never closed:** the list at the top. Food and market, after **3 hours** on their way; stores, after the shipment's maximum number of days plus
  **9** (2 for the notice and 7 more). It is also a money alert. Talk to the business: they close it, as "Delivered" or "Could not deliver". The alert closes by itself once the order is no longer on its way.
- **See how it closed** (on a cancelled one): who closed it, when, the reason, what happened with each charge and, if it was "Nobody received it", the driver's evidence.
  Also on a cancelled **booking or visit**. In Health and Professionals the reason the business wrote is not shown. Each booking says **when it is for**, in its city's time.

| Case | What happens |
|---|---|
| It is on its way or the driver already picked it up | It is not cancelled: the business closes it with "Could not deliver". |
| It has a live DoorDash trip | The trip is cancelled first. In the DoorDash detail, "Cancel at DoorDash" › **The delivery and the order** does both. |
| The charge has a dispute | It is not cancelled: it is resolved from the dispute. |
| It is yours or from a business of yours | Another team member cancels it. |
| The customer says "It never arrived" and the business does not reply within 24 hours | It reaches Queues › Order and booking help. If the payment is only on hold and the order is still on its way, the case says so: there is no charge to refund and the business has to close it. |

**How much goes back if it was not delivered?** "Could not deliver it": everything. "Nobody received it": on food, nothing; at markets, everything except the delivery fee and tip; stores do not have it.
**Can I close an order on its way myself?** Not from here: the business closes it from its dashboard.

### Your own is decided by another team member (Nov 30)
A post or comment written by your account (or one To'Latino merged with yours), what a business of yours recommends, and the reviews, updates,
jobs and comments of a business of yours show without actions, and the top says so. The server rejects hiding or restoring it, pinning it, locking its
comments or moving it to another city, also in «Hide the N reported» (it counts as a failure with its reason). In Today in the neighborhood, an update
from a business of yours shows without «Remove from Today» or «Put back on Today». Transactions: an operation of a business of yours shows without
«Refund».
