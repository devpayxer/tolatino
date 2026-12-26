# To'Latino Repartidor › Ganancias y pagos del repartidor independiente · Independent driver earnings and payouts

_Pantallas: `/repartidor` › Ganancias (tu saldo, lo disponible, tus movimientos y «Cobrar ahora») y › Cuenta › Cobros. Repartidores
independientes (los que trabajan por su cuenta, no los del equipo de un negocio). Versión: 25 dic 2026. Audiencia: vecino. Tema: pedidos._

## Qué hace
- **Todavía apagado:** se enciende por ciudad cuando abra el reparto independiente.
- **Tu cuenta de pagos.** Para cobrar conectas una cuenta de pagos (Stripe, a tu nombre): tus datos, tu banco y, si quieres cobrar al momento, una
  tarjeta de débito. To'Latino no ve ni guarda tu número de cuenta: solo los últimos 4 dígitos del banco, para decirte a dónde va cada pago.
- **Lo que ganas por cada entrega** lo fija la tarifa de tu ciudad **antes** de que aceptes: el pago del viaje que ves en la oferta es el que entra a tu
  saldo cuando entregas. Lo calcula el servidor; nadie lo cambia después.
- **Las propinas son 100 % tuyas.** To'Latino no se queda con nada de una propina. Solo la recibe quien llevó ese pedido.
- **Si quien pidió un Mandao lo cancela contigo en camino a recoger** (antes de «Recogí»; ya recogido no se puede cancelar), puede haber un cargo de cancelación, que va entero a ti y aparece en tu saldo. Es gratis en los primeros minutos después de que aceptas (de fábrica, 2). Después se cobra si ya marcaste que llegaste a recoger o si ya te acercaste a la recogida (de fábrica, 150 metros); si no te has movido o no hay tu ubicación, sigue gratis. Si nadie recibe y lo regresas al lugar de recogida, esa **vuelta** se cobra aparte a quien lo pidió: lo mismo que el viaje, entera para ti (sin cargo de To'Latino), y sale en tu libro como «Vuelta de un envío». Si su tarjeta no pasa, no se cobra sola: el equipo de To'Latino lo revisa y decide si te lo paga con un ajuste a tu saldo. Hasta que ese pago se asienta, el viaje dice **Por confirmar**.
- **Tu saldo es la suma de tus movimientos.** Cada entrega, propina, pago o ajuste es un movimiento que nunca se borra ni se cambia. Si hay un error se
  corrige con otro movimiento que dice por qué.
- **El pago del lunes.** Cada lunes To'Latino te manda a tu banco todo lo que tienes disponible en ese momento (lo que no cobraste antes, de esa semana o de otras). Llega en 1 a 2 días hábiles. Recibes un
  aviso «Te mandamos …» con el monto y el banco.
- **«Cobrar ahora».** Si no quieres esperar al lunes, puedes pedir lo disponible al momento a tu tarjeta de débito. Llega en minutos y tiene un cargo
  que ves **antes** de confirmar (un monto fijo en pagos chicos, un porcentaje en los grandes). Hay un mínimo y un número de veces por día. De fábrica
  el cargo es **$1 hasta $50** y **2 % encima** (por ejemplo: $10 → $1; $50 → $1; $51 → $1.02; $100 → $2); tu ciudad puede tener otro y
  siempre es el que ves antes de confirmar.
- **Qué ves en Ganancias.** Arriba, **Saldo** (lo que To'Latino te debe) y **Disponible** (lo que puedes cobrar; si hay algo retenido dice cuánto está
  «en espera»). Luego **Hoy** y **Esta semana** (viajes, propinas y total), las barras de los **últimos 7 días**, **Por negocio**, tus **viajes** (el título dice **VIAJES · N** con el total de los últimos 90 días, aunque la lista muestre los 10 más nuevos; con **Ver todos** abres la lista completa de esos 90 días, de 30 en 30, con **Ver más**) y tus
  **movimientos** (con **Ver más**). Todas las cifras las da el servidor desde tu libro; la app solo las muestra y nunca las calcula.
- **«Cobrar ahora», paso a paso.** Toca **Cobrar ahora** en Ganancias. Ves **Recibes**, el **Cargo** y lo que **sale de tu saldo**, y a qué banco va. Si
  lo disponible no alcanza para el monto y su cargo, la app baja el monto al máximo que sí alcanza. Confirmas con **Cobrar $… ahora**. Si mientras tanto el cargo cambió (por ejemplo, To'Latino ajustó la tarifa), **no se cobra** y la app te dice «El cargo cambió. Míralo otra vez antes de cobrar»: vuelves a verlo y confirmas con el cargo nuevo. Si la base dice que
  no se puede, la app lo explica con su razón: pagos en pausa, sin cuenta conectada, sin tarjeta para cobro al momento, por debajo del mínimo, ya
  cobraste las veces del día o no hay saldo disponible.
- **Pago en camino y pago fallido.** Un pago que sale (**Por salir** o **En camino**) se ve arriba, con su monto y su banco. Si el banco lo devuelve,
  Ganancias dice «Tu pago de $… no llegó a tu banco. El dinero volvió a tu saldo» y el movimiento queda en tu lista.
- **Si trabajas en el equipo de un negocio (fijo),** a ti te paga tu negocio **fuera de la app**: no hay saldo ni «Cobrar ahora» y lo de tu negocio no
  entra a un libro de To'Latino. Ganancias te enseña **Acordado hoy** y **Acordado esta semana**: lo que corresponde según lo que aceptaste con tu
  negocio, con sus **entregas** y **propinas**. **No es un pago hecho:** es lo acordado, y te lo paga tu negocio. Cada cifra la suma el servidor y cada
  entrega vale **lo que estaba acordado en el momento de entregarla**: si tu negocio cambia lo acordado, lo ya entregado no cambia. Un viaje que terminó **Devuelto** también cuenta como entrega. Una entrega que
  hiciste cuando todavía no había nada acordado se cuenta aparte («1 sin acordado») y no suma. Por negocio ves lo acordado por entrega, cada cuánto se
  paga y lo de la semana. Mientras no tengas nada acordado vigente, Ganancias solo cuenta tus **entregas** y **propinas**.
- **Si repartes para un negocio y cobras en efectivo,** la propina te la quedas en el momento y le entregas el resto al negocio. Ganancias cuenta la
  propina que de verdad te quedó: si el cliente dio menos, lo que faltó salió primero de ella. La propina con tarjeta la recibe tu negocio y te la paga.
- **Un reclamo en un viaje.** Si el equipo de To'Latino te reclama una parte de un viaje (por ejemplo, un pedido incompleto), el viaje en Ganancias
  dice **reclamo -$…** y el movimiento **Reclamo** baja tu saldo. Lo que ganaste por el viaje no cambia en su fila: el reclamo es un movimiento aparte,
  con su nota.
- **«Por confirmar».** Al terminar un viaje, el pago del independiente aparece en tu saldo cuando el servidor lo asienta en tu libro; mientras tanto el
  viaje dice «Por confirmar». Nunca se muestra una cifra que nadie confirmó.

## Qué pasa en cada caso
- **Saldo y disponible no son lo mismo.** Lo de un pago que tu banco devolvió queda **en espera** hasta que su transferencia regresa a To'Latino. Si un cliente le reclama un cobro a su banco,
  a ti no te afecta: cobras completo y a tiempo, gane o pierda ese reclamo.
- **Tocas «Cobrar ahora» dos veces** (o se te va la señal y vuelves a tocar): es el mismo pago. Nunca se cobra ni se paga dos veces.
- **Pides más de lo disponible:** no sale; la app te dice «Eso es más de lo que tienes disponible para cobrar».
- **Ya cobraste las veces del día:** no sale; puedes otra vez mañana o esperar el lunes.
- **Tu banco devuelve el pago** (cuenta cerrada, datos mal), aunque sea días después de llegar como pagado, o **Stripe no acepta mandarlo** a tu cuenta:
  el dinero **vuelve a tu saldo** una sola vez, con el cargo si lo hubo, y te llega «Tu pago no llegó al banco». Revisa tu cuenta de pagos en la app y se
  manda otra vez. Mientras la transferencia de ese pago regresa a To'Latino, ese dinero se ve «en espera».
- **Un pago se tarda en salir** (Stripe no contestó): se vuelve a intentar solo, sin pagarte dos veces ni perder nada; el dinero sigue apartado de tu
  saldo hasta que sale.
- **Le devolvemos dinero al cliente** después de que entregaste: **a ti no se te quita nada**. To'Latino lo absorbe.
- **Tus pagos están en pausa:** el equipo de To'Latino puede pausar los pagos de una cuenta (por ejemplo, si Stripe pide revisar algo). Lo que ya va en
  camino sigue; lo nuevo espera. Escríbenos desde Ayuda.
- **Revisamos tus pagos:** si tu cuenta tiene un baneo o una suspensión por seguridad o fraude, el equipo tiene **7 días** para decidir tus pagos. Te llega un aviso con la fecha y Cobros
  dice «En revisión». Mientras tanto no sale ninguno, tampoco uno que estaba **por salir**. **Lo que trabajaste se te paga siempre**: tu saldo sigue ahí y, al terminar, sale. Una suspensión por
  otra cosa no toca tus pagos.
- **Un pago por salir espera:** también si tus pagos están en pausa. Si era un «Cobrar ahora», su cargo **vuelve a tu saldo solo** (si el dinero ya había empezado a salir, no vuelve; si no se sabe, se lo preguntamos a Stripe y puede tardar una hora o algo más; si tus pagos se reanudan antes de saberlo, el pago sale y el cargo se queda). Si la revisión pasa de su fecha, Cobros te lo dice y el equipo
  tiene que decidirlo o escribir por qué sigue, cada día.
- **Nadie tomó el pedido:** al cliente se le suelta lo retenido y no se cobra nada.
- **La propina llega unos segundos después de «Entregado»:** el viaje entra a tu saldo en el momento; la propina se le cobra al cliente justo después,
  sin hacerte esperar, y entra en cuanto sale.
- **El banco no contestó al cobrar la propina** cuando marcaste «Entregado»: tu viaje sí queda en tu saldo; la propina se vuelve a cobrar sola en unos
  minutos y, cuando sale, entra a tu saldo. No tienes que hacer nada. Si el banco del cliente la **rechaza**, esa propina no se cobró y no entra; el equipo
  de To'Latino lo ve y lo revisa.
- **Algo que ya se cobró no llegó a tu saldo** (un corte justo al entregar): se asienta solo en unos minutos, una sola vez.
- **Ya recogiste un Envío o Mandao y quieren cancelarlo:** no se puede. Ni quien lo pidió ni el equipo de To'Latino cancelan un viaje ya recogido, y no
  hay cargo de cancelación. Si hay un problema, lo resuelve soporte.
- **Solo tú ves tu saldo y tus movimientos.** Nadie más del lado de los repartidores los ve. Del equipo de To'Latino, solo quien tiene el permiso de
  transacciones.

## Preguntas frecuentes
- **¿Cuándo entra lo de una entrega a mi saldo?** Cuando el pago del viaje ya está cobrado y asentado en tu libro. Hasta entonces el viaje dice **Por confirmar** y no muestra cifra.
- **¿Puedo deber dinero?** No. Tu saldo nunca baja de cero.
- **¿Cuánto cuesta «Cobrar ahora»?** Lo ves antes de confirmar. De fábrica, $1 hasta $50 y 2 % encima. El pago del lunes no tiene cargo.
- **¿Por qué «Cobrar ahora» tiene cargo?** Mandar el dinero al momento a tu tarjeta le cuesta a To'Latino (Stripe cobra por cada pago al momento). El
  cargo cubre ese costo; si esperas al lunes, no pagas nada.
- **¿Qué día llega el pago del lunes?** Sale el lunes y llega en 1 a 2 días hábiles, según tu banco.

## Notas para el equipo: lo que todavía no está conectado (5 dic)
<!-- solo-equipo -->
- **Mandao:** el pago del viaje se cobra al «Recogí»; la **vuelta** al origen (nadie recibió) se aparta en la tarjeta de quien lo pidió al «Nadie recibe»
  y se cobra al «Devuelto» (9w-12h1), entera para el repartidor, y entra a su saldo como «Vuelta de un envío». Si esa tarjeta no pasa (rechazo, el banco
  pide verificar sin la persona en la app, o la cuenta se está borrando), no se cobra solo: queda la alerta de dinero «vuelta:<tramo>» y una persona
  decide un ajuste al repartidor. La vuelta del pedido que se cancela sola (la ida no se entregó) suelta lo que tenía apartado.
- **Envíos de negocios:** el cobro al negocio todavía no existe (9w-10): sin dinero retenido, el despacho no le ofrece esos viajes a ningún independiente: hoy solo los llevan los
  repartidores fijos del negocio. Lo de arriba describe cómo funciona cuando eso quede conectado; no se le dice a nadie una fecha.

## English

_Screens: `/repartidor` › Earnings (your balance, what is available, your activity and «Cash out now») and › Account › Payouts. Independent
drivers (those who work on their own, not a business's team). Version: Dec 25, 2026._

### What it does
- **Still off:** it turns on by city when independent delivery opens.
- **Your payout account.** To get paid you connect a payout account (Stripe, in your name): your details, your bank and, to cash out instantly, a debit
  card. To'Latino does not see or keep your account number: only the last 4 digits of the bank, to tell you where each payout goes.
- **What you earn per delivery** is set by your city's rate **before** you accept: the trip pay you see in the offer is what goes into your balance when
  you deliver. The server calculates it; nobody changes it afterwards.
- **Tips are 100% yours.** To'Latino keeps nothing from a tip. Only the driver who carried that order gets it.
- **If whoever ordered a Mandao cancels it while you are on the way to pick it up** (before «Picked up»; once picked up it cannot be canceled), there may be a cancellation fee, which goes to you in full and shows in your balance. It is free in the first minutes after you accept (2 by default). After that it is charged if you already marked that you arrived at the pickup or you already got closer to it (150 meters by default); if you have not moved or there is no location for you, it stays free. If nobody receives it and you take it back to the pickup place, that **return trip** is charged separately to whoever ordered it: the same as the trip, all for you (no To'Latino fee), and it shows in your ledger as «Return trip». If their card does not go through, it is not charged on its own: the To'Latino team reviews it and decides whether to pay you with an adjustment to your balance. Until that pay is posted, the trip says **To confirm**.
- **Your balance is the sum of your activity.** Every delivery, tip, payout or adjustment is an entry that is never deleted or changed. A mistake is
  fixed with another entry that says why.
- **Monday payout.** Every Monday To'Latino sends to your bank everything you have available at that moment (whatever you did not cash out before, from that week or earlier). It arrives in 1 to 2 business days. You get
  a «We sent you …» notice with the amount and the bank.
- **«Cash out now».** If you do not want to wait for Monday, you can cash out what is available to your debit card. It arrives in minutes and has a fee
  you see **before** confirming (a fixed amount for small payouts, a percentage for large ones). There is a minimum and a number of times per day. By
  default the fee is **$1 up to $50** and **2% above it** (for example: $10 → $1; $50 → $1; $51 → $1.02; $100 → $2); your city may have a
  different one, and it is always the one you see before confirming.
- **What you see in Earnings.** At the top, **Balance** (what To'Latino owes you) and **Available** (what you can cash out; if something is held it says how
  much is «on hold»). Then **Today** and **This week** (trips, tips and total), the bars for the **last 7 days**, **By business**, your **trips** (the title reads **TRIPS · N** with the total for the last 90 days, even though the list shows the 10 newest; **See all** opens the full list of those 90 days, 30 at a time, with **See more**) and your
  **activity** (with **See more**). Every figure comes from the server and your ledger; the app only shows it and never calculates it.
- **«Cash out now», step by step.** Tap **Cash out now** in Earnings. You see **You get**, the **Fee**, what **comes out of your balance** and which bank
  it goes to. If what is available does not cover the amount plus its fee, the app lowers the amount to the most that fits. You confirm with **Cash out
  $… now**. If the fee changed in the meantime (for example, To'Latino adjusted the rate), **nothing is charged** and the app says «The fee changed. Look at it again before cashing out»: you see it again and confirm with the new fee. If the database says it cannot be done, the app explains why: payouts paused, no connected account, no debit card for instant payouts, below
  the minimum, you already cashed out the times allowed today, or nothing is available.
- **Payout on its way and failed payout.** A payout that is leaving (**About to leave** or **On the way**) shows at the top with its amount and bank. If
  the bank returns it, Earnings says «Your payout of $… did not reach your bank. The money went back to your balance» and the entry stays in your list.
- **If you work on a business's team (fixed),** your business pays you **outside the app**: there is no balance and no «Cash out now», and your
  business's pay does not go into a To'Latino ledger. Earnings shows **Agreed today** and **Agreed this week**: what corresponds to what you accepted
  with your business, with your **deliveries** and **tips**. **It is not a payment made:** it is what was agreed, and your business pays it. The server
  adds up each figure and each delivery is worth **what was agreed at the moment you delivered it**: if your business changes what was agreed,
  what you already delivered does not change. A trip that ended **Returned** also counts as a delivery. A delivery you made when nothing was agreed yet is counted apart ("1 with no agreement") and adds
  nothing. By business you see what was agreed per delivery, how often it is paid and this week's total. While you have nothing agreed in force,
  Earnings only counts your **deliveries** and **tips**.
- **If you deliver for a business and collect cash,** you keep the tip on the spot and hand the rest to the business. Earnings counts the tip you
  really kept: if the customer gave less, what was missing came out of it first. Card tips go to your business, which pays them to you.
- **A claim on a trip.** If the To'Latino team claims part of a trip from you (for example, an incomplete order), the trip in Earnings says **claim
  -$…** and the **Claim** entry lowers your balance. What you earned for the trip does not change in its row: the claim is a separate entry, with its note.
- **«To confirm».** When a trip ends, an independent driver's pay appears in the balance once the server posts it to your ledger; until then the trip says
  «To confirm». A figure nobody confirmed is never shown.

### What happens in each case
- **Balance and available are not the same.** Money from a payout your bank returned stays **on hold** until its transfer comes back to To'Latino. If a customer disputes a charge with their bank,
  it does not affect you: you are paid in full and on time, whether that dispute is won or lost.
- **You tap «Cash out now» twice** (or lose signal and tap again): it is the same payout. Nothing is charged or paid twice.
- **You ask for more than is available:** it does not go out; the app says «That is more than you have available to cash out».
- **You already cashed out the times allowed today:** it does not go out; try tomorrow or wait for Monday.
- **Your bank returns the payout** (closed account, wrong details), even days after it arrived as paid, or **Stripe does not accept sending it** to your
  account: the money **goes back to your balance** once, with the fee if there was one, and you get «Your payout did not reach the bank». Check your
  payout account in the app and it is sent again. While that payout's transfer comes back to To'Latino, that money shows as «on hold».
- **A payout takes a while to go out** (Stripe did not answer): it is retried on its own, without paying you twice or losing anything; the money stays
  set aside from your balance until it goes out.
- **We refund the customer** after you delivered: **nothing is taken from you**. To'Latino absorbs it.
- **Your payouts are paused:** the To'Latino team can pause an account's payouts (for example, if Stripe asks to review something). What is already on
  its way continues; new payouts wait. Write to us from Help.
- **We are reviewing your payouts:** if your account has a ban or a suspension for safety or fraud, the team has **7 days** to decide your payouts. You get a notice with the date and Payouts
  says «Under review». None go out meanwhile, not even one that was **about to leave**. **What you worked is always paid**: your balance is still there and it goes out when the review ends. A
  suspension for anything else does not touch your payouts.
- **A payout about to leave waits:** also if your payouts are paused. If it was a «Cash out now», its fee **goes back to your balance by itself** (if the money had already started to go out, it does not; if it is not known, we ask Stripe and it can take an hour or a bit more; if your payouts resume before we know, the payout goes out and the fee stays). If the review runs past its date, Payouts tells you
  and the team has to decide it, or write why it continues, every day.
- **Nobody took the order:** the customer's hold is released and nothing is charged.
- **The tip arrives a few seconds after «Delivered»:** the trip goes to your balance right away; the tip is charged to the customer right after,
  without making you wait, and comes in as soon as it goes through.
- **The bank did not answer when charging the tip** as you marked «Delivered»: your trip does go to your balance; the tip is charged again on its own
  within minutes and, when it goes through, it goes to your balance. You do not have to do anything. If the customer's bank **declines** it, that tip was not
  charged and does not come in; the To'Latino team sees it and reviews it.
- **Something already charged did not reach your balance** (a cut right when delivering): it is posted on its own within minutes, only once.
- **You already picked up a delivery or Mandao and they want to cancel it:** it cannot be done. Neither whoever ordered it nor the To'Latino team can
  cancel a trip that was already picked up, and there is no cancellation fee. If there is a problem, support handles it.
- **Only you see your balance and activity.** No other driver sees them. On the To'Latino team, only those with the transactions permission.

### FAQ
- **When does a delivery go into my balance?** When the trip's pay is already charged and posted to your ledger. Until then the trip says **To confirm** and shows no figure.
- **Can I owe money?** No. Your balance never goes below zero.
- **How much does «Cash out now» cost?** You see it before confirming. By default, $1 up to $50 and 2% above it. The Monday payout has no fee.
- **Why does «Cash out now» have a fee?** Sending the money instantly to your card costs To'Latino (Stripe charges for each instant payout). The fee
  covers that cost; if you wait for Monday, you pay nothing.
- **What day does the Monday payout arrive?** It goes out on Monday and arrives in 1 to 2 business days, depending on your bank.
