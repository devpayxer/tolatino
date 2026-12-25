# Super Admin › Planes › Ingresos › Conciliación y alertas del dinero · Reconciliation and money alerts

_Pantallas: `/admin/planes?tab=ing` (CONCILIACIÓN DIARIA y ALERTAS DEL DINERO), el Inicio del Super Admin («EL DINERO NO CUADRA») y Sistema ›
Configuración › Dinero. Permiso: ver con «Planes y suscripciones»; actuar (me hago cargo, resuelta, reabrir, conciliar otra vez, resolver a mano,
preguntar a Stripe ahora, elegir cuál vale, devolver otra vez, devuelta por fuera) con «Transacciones: aprobar». Versión: 2 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **La conciliación diaria** (el guardián del dinero): cada mañana, a la hora de Configuración › Dinero (6 AM del Este de fábrica), el sistema cuadra el
  día anterior **objeto por objeto** entre Stripe y nuestro libro: cobros (PaymentIntents) contra los cobros del libro, los de Pro y las verificaciones
  del banco; devoluciones; transferencias a organizadores y sus reversiones; pagos al banco; disputas; y las **retenciones sueltas** (una retención que
  Stripe tiene y el libro no, porque la base falló justo después de retener).
- Lo transferido a la cuenta de un **repartidor** para su pago cuenta el **día en que Stripe creó la transferencia**, también cuando el servidor la
  anotó días después (al preguntarle a Stripe por un pago que no contestaba). Los pagos de antes del 6 dic cuentan el día en que el servidor la anotó.
- Cada día sale con su estado: **CUADRA**, **DIFERENCIAS** (cuántas y cuántas **sin dueño**), **FALLÓ** (Stripe no respondió) o **SIN CORRER**.
  Toca un día para ver sus diferencias: qué es, de qué negocio, el id, lo que dice Stripe y lo que dice el libro.
- **La primera corrida de un día con diferencias sin dueño avisa al instante** al equipo de dinero (Admin y Finanzas), una sola vez por día: si
  «Conciliar otra vez» saca otra diferencia ese mismo día, no llega un aviso nuevo (mírala en el día). El Inicio dice **«EL DINERO NO CUADRA»** mientras
  haya una diferencia sin dueño de los últimos 14 días; pasado ese plazo deja de salir en el Inicio aunque nadie la haya tomado. **Me hago cargo** (con nota), **Resuelta** (cómo se resolvió) y **Reabrir**: todo con nota y en la auditoría; nada se borra.
- **Conciliar otra vez** un día que ya terminó (por ejemplo, después de que Stripe corrigió algo): la nueva corrida es la que vale; las diferencias que
  siguen conservan a su dueño.
- **Alertas del dinero** (lo que Stripe nunca avisa): **devolución atascada** (Stripe no contestó tantas veces como el número de Configuración, 5 de fábrica; o la mandó el sistema solo y Stripe dijo que no —tarjeta
  cerrada, cuenta con disputa—: queda fallida con su saldo libre y, si todavía se debe, hay que devolverla otra vez), **transferencia sin saldo para revertir** (el organizador no tiene saldo), **disputa por vencer** (sin responder a 3 días del plazo
  del banco), **pago al banco que falló**, **la conciliación no corrió**, **devolución que Stripe dio por fallida** (Stripe la había hecho y días después
  dijo que no llegó a la tarjeta: queda fallida y su saldo vuelve al cobro; nada se devuelve otra vez solo: si todavía se debe, devuélvela otra vez tú) y **cobro de Pro sin aplicar** (se
  cobró Pro mientras el plan cambiaba, por ejemplo una cortesía puesta en ese momento: el cambio se respeta y tú decides si se devuelve). Una devolución
  (de un cobro, de boletos o de un patrocinio) que lleva **23 horas** sin respuesta de Stripe ya no se le vuelve a pedir con la misma llave (Stripe la
  olvida a las 24 h y podría devolver dos veces): llega como devolución atascada para mirarla en Stripe. Cada una llega una sola vez.
- Lo mismo con el resto del dinero que sale: la **transferencia al organizador** (la liquidación del lunes) y su **reversión**, y el **cobro de Pro**.
  Si a las **23 horas** Stripe no dijo que sí, no se le vuelve a pedir: llega **transferencia al organizador sin respuesta**, **transferencia sin saldo
  para revertir** o **cobro de Pro sin respuesta**, una vez, para mirarlo en Stripe. Un cobro de Pro en camino no cuenta como «cobro fallido» (el plan no
  cambia) y, mientras siga en camino, a ese negocio no se le cobra otra cosa.
- Igual con los **cobros con tarjeta guardada** que To'Latino hace sin la persona delante: el **plan del Hogar** de cada mes, la **renta** (al recoger,
  «un día más» y los días tarde) y la **renovación sola de un patrocinio**. Si Stripe no contesta, el cobro queda **en camino** (no es un «no» del banco:
  el plan no pasa a fallido, la renta no dice «la tarjeta no pasó» y el patrocinio no termina) y el sistema lo termina solo con la misma llave. A las
  **23 horas** sin respuesta llega **cobro con tarjeta guardada sin respuesta**, una vez, para mirarlo en Stripe. Si el cobro salió cuando lo que pagaba
  ya había cambiado (el plan se canceló, la renta ya no estaba apartada, el patrocinio terminó o ya no quedaba puesto), queda en el libro sin aplicarse
  y llega **cobro con tarjeta guardada sin aplicar**: decide si se devuelve. En una renta (desde el 24 dic), lo que el cliente no debía **se le devuelve
  solo** (la que ya estaba cancelada o vencida y nadie se llevó; el día de más de una que ya había vuelto a tiempo y sin daño): la alerta lo dice y queda
  como rastro, no devuelvas nada a mano. Si la herramienta sigue fuera, volvió tarde, hay un daño o una disputa abierta, decides tú, y sigue siendo tuyo aunque
  después cambie (vuelve limpia, la disputa se gana): nada se devuelve solo. Con una disputa abierta, espera a que se cierre. Ninguno se cobra dos veces por lo mismo (la base lo impide).
- **Preguntarle a Stripe (desde el 21 nov):** lo que pasa esas **23 horas** sin respuesta (un cobro de Pro, un cobro con tarjeta guardada o una
  transferencia al organizador) ya no se queda en camino para siempre. Cada cobro y cada transferencia salen con un **dato propio** (en Stripe, la
  metadata `tl_intencion`, por ejemplo `offsession_charges:812`), y el sistema le **pregunta a Stripe** por ese dato (cada 15 minutos por intención) y
  cierra con lo que Stripe dice, nunca con lo que alguien recuerda:
  - **Sí salió** → queda hecho, **una sola vez**, por el mismo camino de siempre (el período del plan avanza, la renta sale, el patrocinio se renueva, Pro
    queda pagado, la liquidación queda pagada) y sin cobrar otra vez. La auditoría dice «consulta a la pasarela».
  - **El banco dijo que no** → queda rechazado y sigue lo de un «no» (el plan reintenta, la renta pide otra tarjeta, Pro pasa a cobro fallido).
  - **No está en Stripe** → «nunca llegó»: no se cobró nada y el siguiente cobro de ese plan, renta, patrocinio o Pro **vuelve a poder salir** (con otra
    llave). En una transferencia, su llave vuelve a valer y se manda otra vez, el mismo monto. Solo si se mandó con su dato propio y pasaron **24 horas**
    desde que se mandó (Stripe tarda en mostrar lo nuevo en su búsqueda). Lo que se mandó antes del 21 nov, sin ese dato, **nunca** se da por «no llegó».
  - **Sigue en curso** (por ejemplo, el banco pide verificar) o **Stripe no contestó la consulta** → nada cambia; la alerta sigue abierta.
  - **Más de uno en Stripe**, u **otro monto** → no se cierra solo: llega **«lo que dijo Stripe no se cierra solo»** para que una persona decida.
  La alerta dice **qué dijo la última consulta y cuándo**, y **se cierra sola** (firmada «To'Latino») cuando la intención deja de estar en camino.
- **Preguntar a Stripe ahora** (en esas alertas, mientras la intención siga en camino): la misma consulta del sistema, sin esperar su turno. Escribes por
  qué (queda en la auditoría con tu nombre); el servidor pregunta y cierra con la respuesta. No hay botón para decir «sí se cobró» o «no se cobró»: si te
  equivocaras, se cobraría dos veces.
- **Elegir cuál vale** (en «lo que dijo Stripe no se cierra solo», desde el 21 nov): cuando Stripe tiene **más de un cobro** (o retención, o transferencia)
  para una sola intención, uno con **otro monto**, o un **cobro de Pro de un período que ya estaba pagado**, eliges cuál vale (o **ninguno**) y escribes por
  qué. El servidor **no se fía de la pantalla**: antes de guardar **vuelve a preguntar a Stripe** y solo deja elegir uno que Stripe tenga para esa intención,
  que haya salido y con **el monto de la intención**; si alguno sigue en curso o Stripe no contesta, no cambia nada. Se decide **una sola vez** (si otra
  persona decidió primero, lo dice). Después, en el mismo momento:
  - **Vale uno** → la intención queda hecha con ese, por el mismo camino de siempre (el plan avanza, la renta sale, la retención renovada queda anotada…).
  - **Ninguno** → la intención queda fallida **sin contar como un «no» del banco** (no suma intentos ni pasa a Free) y el objeto se puede volver a cobrar
    (con otra llave). En un **cobro de Pro de un período ya pagado** solo se puede elegir «ninguno»: se devuelve y el período sigue pagado con el otro; el
    siguiente período se cobra normal. Una **transferencia** solo se cierra eligiendo la que vale (el organizador espera su pago).
  - **Lo que sobra** se **devuelve** (un cobro), se **revierte** (una transferencia) o se **suelta** (una retención, que no movió dinero). Cada devolución
    sale con su llave y su dato propio; si Stripe no contesta, queda **en camino** y se termina sola (no es un «rechazo»); pasadas 23 h se le pregunta a
    Stripe. Si Stripe dice que no, llega **«devolver lo que Stripe hizo de más»**: hazla desde Stripe (o por fuera) y márcala resuelta con la nota.
  Mientras se pueda decidir, la alerta no ofrece «Resuelta» (la intención seguiría en camino). Queda todo en la auditoría (la decisión, lo que dijo Stripe
  al decidir y lo que se devolvió). La conciliación cuenta el cobro de más y su devolución en el libro.
- **Retenciones que se renuevan** (el **depósito de una renta** y lo retenido de un **estimado** o de **«algo más»**: la tarjeta suelta una retención a
  los 7 días y a las 164 h se vuelve a retener sola): desde el 21 nov la renovación sale con su dato propio y, si Stripe **no contesta**, **no se suelta la
  vieja ni se avisa a nadie** (antes se avisaba «el banco ya no deja» aunque no fuera cierto). Se reintenta con la misma llave mientras Stripe la recuerde
  y la vieja siga viva (unas 4 horas); después **se le pregunta a Stripe**: si la nueva existe, se anota y entonces se suelta la vieja; si el banco dijo que
  no, se suelta la vieja y se avisa «el banco ya no deja»; si nunca llegó (24 h), se suelta la vieja y se avisa «no se pudo renovar» (sin culpar al banco).
  Lo que no se cierra así llega como **«retención atascada»** (antes del 28 nov decía «retención renovada sin respuesta»), una vez, con «Preguntar a Stripe
  ahora». Si la renta volvió o la cita se cerró mientras tanto y la nueva sí salió, la nueva se suelta sola.
- **Un aviso que no llegó** (desde el 28 nov): un aviso que la app tenía que mandar por algo del dinero y que no llegó después de todos sus reintentos: el
  de lo aplicado en una cancelación tarde (aviso:<cobro>) y el «cambia la tarjeta» de una renta (tarjeta:<intención>). Dice a quién no le llegó: díselo tú
  y márcala resuelta con tu nota. Se cierra sola si un reintento llega a mandarlo después. Antes del 28 nov estas llegaban como «retención atascada»: las
  que ya estaban resueltas siguen con ese nombre y las abiertas pasaron a «un aviso que no llegó». Cada aviso tiene una sola alerta, con un nombre o el otro.
  Desde el 29 nov también el del enlace para confirmar un cobro con el banco (verifica:<intento>: el mes del plan del Hogar, los días tarde de una renta o
  la renovación sola de un patrocinio): se reintenta 5 veces, cada vez más espaciado (1, 5, 15 y 30 minutos), y si no llega la alerta dice cuánto y de qué
  es, y cuántas horas le quedan para confirmarlo: díselo tú (si no lo confirma a tiempo, no se cobra nada). También llega, una vez, si el aviso no se pudo
  armar porque lo que se paga ya no existe. Se cierra sola cuando esa confirmación se cierra (confirmada, rechazada o vencida).
  Desde el 29 nov también el aviso de un cobro con la tarjeta guardada que no pasó (fallo:<intención>: el mes del plan del Hogar o los días tarde de una
  renta) y los de un plan que espera la cuenta de cobro de su negocio (espera:<plan>): si no llega, se reintenta cada vez más espaciado (1, 5, 15 y 30
  minutos, y después cada 30), nunca en cada vuelta, y si a las 24 h sigue sin llegar, la alerta dice de qué cobro o plan y qué aviso: díselo tú y
  márcala resuelta con tu nota (no se cierra sola).
- **Negocio con planes y sin cuenta de cobro** (desde el 29 nov): llegó el cobro del mes de un plan del Hogar y el negocio no tiene su cuenta de cobro
  conectada (o Stripe no la deja cobrar). Sus planes esperan sin visitas ni cobros (al cliente no se le cuenta como un rechazo de su banco) y al negocio y al
  cliente ya les llegó su aviso. Una por negocio mientras tenga planes esperando (los que empiezan a esperar después se suman a ella sin otro aviso): si no
  la conecta, llámalo. Se cierra sola cuando ningún plan del negocio espera (la conectó y siguieron, o se cancelaron). En Transacciones › Planes, cada uno
  dice «en espera: el negocio no tiene su cuenta de cobro conectada».
- **Devolución de boletos que Stripe dio por fallida**: la alerta dice la orden, quién pagó y los códigos de los boletos. Los boletos siguen devueltos
  (no entran: no se reponen solos), el cobro vuelve a tener ese saldo y la cancelación del evento deja de contarlo como devuelto. Decide con la persona si
  se le devuelve otra vez o se le repone el boleto (hoy, por fuera de la app: la acción todavía no existe).
- **Resolver a mano** (devoluciones y reversiones atascadas que **siguen pendientes**, y que Stripe ya intentó **o** que llevan **23 horas** anotadas
  sin un solo intento: desde ahí nadie las va a mandar; la devolución de lo no usado de un patrocinio, la de lo que Stripe hizo de más y la reversión
  de un pago a un repartidor, también cuando Stripe las dejó fallidas): cuando el dinero se movió fuera de Stripe (un cheque, una transferencia), escribes cómo; desde ahí
  el sistema **nunca** la vuelve a pedir a Stripe (sería pagar dos veces) y sigue contando como devuelta. Antes de esas 23 horas, una sin intentos no se
  ofrece (todavía podría salir sola). Una devolución de un cobro (también de boletos o del tramo de un repartidor) o una reversión al organizador que ya quedó hecha o fallida deja la
  alerta solo informativa: no ofrece «Resolver a mano». Sí lo ofrecen, también cuando quedaron fallidas (nunca cuando ya están hechas), la devolución
  de lo no usado de un patrocinio, «Devolver lo que Stripe hizo de más» y la reversión de un pago a un repartidor.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Una alerta del dinero de un negocio tuyo (el de la alerta, o el del dinero detrás: el pago de una devolución, la liquidación de una reversión, lo que sobró, el patrocinio) | No salen «Resuelta», «Resolver a mano», «Elegir cuál vale» ni «Devolver otra vez», y la alerta lo dice: «Ese dinero es de un negocio tuyo (…): lo decide otra persona del equipo.» Tampoco «Me hago cargo» (te la dejaría a tu nombre y el resto del equipo dejaría de mirarla) ni «Reabrir»: el servidor los rechaza con el mismo mensaje. «Preguntar a Stripe ahora» sí (no decide nada). |
| Una alerta o una diferencia de un negocio tuyo que ya tenías «con dueño» a tu nombre (tu «Me hago cargo» es la última nota) | Solo sale «Reabrir», y la fila dice «La tienes a tu nombre, pero no la decides tú: suéltala con «Reabrir» para que la tome otra persona del equipo.» Al soltarla queda sin dueño, con tu nota en la auditoría; lo demás lo hace otra persona del equipo. La que tiene otra persona a su nombre no la sueltas tú. |
| Una diferencia de la conciliación de un negocio tuyo (el pago, la devolución o la transferencia de ese negocio) | Sale sin «Me hago cargo», «Resuelta» ni «Reabrir», y la fila lo dice: «Ese dinero es de un negocio tuyo (…): lo decide otra persona del equipo.» El servidor lo rechaza con el mismo mensaje. |
| La alerta es de un negocio tuyo (eres su dueño, estás en su equipo con algo del panel en tus manos (pedidos, menú, mensajes, página, pagos, eventos o reparto), o lo es una cuenta que To'Latino juntó con la tuya): un cobro de Pro, la liquidación de un evento o su reversión, un patrocinio, unos boletos | Sin «Elegir cuál vale» ni «Devolver otra vez», y lo dice en la alerta: «Ese dinero es de un negocio tuyo (…): lo decide otra persona del equipo.» El servidor también lo rechaza. |
| Stripe no responde a la hora de conciliar | El día queda FALLÓ, llega la alerta y puedes «Conciliar otra vez». |
| Pasaron dos horas de la hora y no corrió | Llega «la conciliación no corrió» (el barrido podría estar caído). |
| Un cobro cruzó la medianoche | Se empareja: se leen el día anterior y el siguiente; solo se informa lo del día. |
| La misma diferencia sale en otra corrida | Conserva a su dueño (misma llave). |
| Quieres conciliar hoy | No deja: solo días que ya terminaron (días UTC, los de Stripe). |
| Resolver a mano algo que Stripe ya hizo | No deja: «Ya no está pendiente». |
| La devolución de un cobro (o la reversión al organizador) de la alerta ya quedó fallida o hecha | La alerta se ve sin «Resolver a mano» (informativa): «Me hago cargo» y «Resuelta» siguen. En una devolución de patrocinio, en lo que Stripe hizo de más o en la reversión de un pago a un repartidor que quedó fallida, «Resolver a mano» sí sale. |
| Una devolución lleva 23 h sin respuesta de Stripe | No se vuelve a pedir; llega «devolución atascada» una vez: mira en Stripe si salió y resuélvela. |
| Stripe da por fallida días después una devolución hecha | La devolución queda fallida, el cobro vuelve a tener ese saldo (y la solicitud o el caso restan lo que habían sumado) y llega la alerta. |
| …y era de boletos | Además: los boletos siguen devueltos, la cancelación del evento lo resta y la alerta dice qué boletos y de quién. Nada se devuelve ni se repone solo. |
| Una devolución anotada murió antes de su primer intento | El barrido la manda con su llave en las 23 h siguientes; pasadas, llega la alerta y ya se puede «Resolver a mano». |
| Una transferencia al organizador lleva 23 h en camino | No se vuelve a pedir; llega «transferencia al organizador sin respuesta» una vez: mira en Stripe si salió. |
| Un cobro de Pro lleva 23 h sin respuesta de Stripe | No se cobra otra vez ni pasa a «cobro fallido»; llega «cobro de Pro sin respuesta» una vez: mira en Stripe si se cobró. |
| Un cobro del plan del Hogar, de una renta o de la renovación de un patrocinio lleva 23 h sin respuesta | No se cobra otra vez y nada cambia por eso; llega «cobro con tarjeta guardada sin respuesta» una vez (si era al recoger una renta, dice el depósito que sigue retenido): mira en Stripe si se cobró. |
| Ese cobro salió cuando ya no aplicaba | Queda en el libro (el pago del plan o de la renta) sin aplicarse; llega «cobro con tarjeta guardada sin aplicar» una vez: decide si se devuelve. En una renta, si el cliente no debía nada, la alerta dice que se le devuelve solo: no hagas nada; si esa devolución falla, llega «devolución atascada». |
| Pasadas 23 h, Stripe dice que sí salió | Se cierra hecho una vez, sin cobrar otra vez; la alerta se cierra sola. |
| Pasadas 23 h, no está en Stripe (y pasaron 24 h desde que se mandó) | «Nunca llegó»: no se cobró; el siguiente cobro vuelve a poder salir (una renta apartada suelta su depósito y ya se puede cancelar; una transferencia se manda otra vez). |
| Stripe no contesta la consulta | Nada cambia; se vuelve a preguntar en 15 minutos o con «Preguntar a Stripe ahora». |
| Stripe tiene dos cobros para una intención, u otro monto | No se cierra solo: llega «lo que dijo Stripe no se cierra solo», con «Elegir cuál vale». |
| Un cobro de Pro que Stripe sí hizo, de un período que ya estaba pagado con otro cobro | No se cierra solo: «Elegir cuál vale» solo ofrece «ninguno»: se devuelve ese cobro, la intención falla sin contar como cobro fallido y el siguiente período se cobra normal. |
| Eliges uno que Stripe no tiene para esa intención | No deja: «Ese no está entre lo que Stripe tiene para esta intención». |
| Eliges uno con otro monto, o que no salió | No deja: «Ese no vale». |
| Al decidir, uno sigue en curso en Stripe, o Stripe no contesta | No cambia nada; vuelve a intentarlo después. |
| Dos personas deciden a la vez | Vale la primera; la otra lee «Ya lo decidió otra persona del equipo». |
| La devolución de lo que sobra no tiene respuesta de Stripe | Sigue en camino y se termina sola con la misma llave; pasadas 23 h se le pregunta a Stripe. |
| Stripe dice que no a esa devolución | Queda fallida y llega «devolver lo que Stripe hizo de más», una vez: hazla por otro lado y márcala resuelta. |
| La renovación de una retención no tiene respuesta | No se suelta la vieja ni se avisa; se reintenta con la misma llave (unas 4 h) y después se pregunta a Stripe. |
| …Stripe dice que la nueva existe | Se anota la nueva y se suelta la vieja; nadie recibe un aviso. |
| …el banco dijo que no | Se suelta la vieja; el negocio (y en un estimado, la persona) lee «el banco no dejó». |
| …nunca llegó a Stripe (24 h) | Se suelta la vieja; el aviso dice «no se pudo renovar», sin culpar al banco. |
| …y Stripe no suelta la vieja, o ya la había cobrado | La vieja no se da por soltada: sigue «retenida» en el libro con su motivo y una alerta «hold_stuck» (suelta:<intento>); el barrido la sigue soltando y la alerta se cierra sola. Si ya estaba cobrada, queda «cobrada» con lo que Stripe capturó y la alerta lo dice: mira en Stripe si correspondía. Mientras tanto, esa vieja no se cobra ni se renueva otra vez. |
| …no se cierra (en curso, sin respuesta, no está todavía) | Sigue; llega «retención atascada» una vez, con «Preguntar a Stripe ahora». |
| …Stripe tiene dos retenciones nuevas, u otro monto | «Elegir cuál vale»: la elegida queda anotada, lo que sobra se suelta; «ninguno» suelta todo. |
| Se va a soltar una retención y Stripe dice que ya estaba cobrada (desde el 25 nov) | El cobro queda **cobrado** con lo que Stripe cobró de verdad (nunca «soltado»), la persona y el negocio leen que no se pudo soltar porque ya se había cobrado, y llega «una retención atascada» (cobrada:) una vez, que **no se cierra sola**: mira en Stripe si ese cobro correspondía y, si no, devuélvelo. Si era el depósito de una renta que no se cobró, no salió o volvió a tiempo y sin daño (desde el 24 dic), se le devuelve solo al cliente y la alerta lo dice: no lo devuelvas a mano. Si era una cancelación tarde de quien pagó, la regla ya se aplicó con lo cobrado (viaje: se queda la mitad y se devuelve el resto; evento privado: el depósito se queda) y la alerta lo dice: no devuelvas nada más. Si fue el barrido quien la encontró cobrada (después de que a la persona se le dijera «No se cobró nada»), la persona y el negocio reciben otra vez el aviso de la cancelación con lo cobrado y lo devuelto, una vez; la alerta dice si ese aviso le llegó a quien pagó. Si no llegó, el barrido lo vuelve a mandar, solo a quien le faltó (hasta 5 veces, cada vez más espaciado: 1, 5, 15, 60 y 240 minutos); si se agotan, llega «una retención atascada» (aviso:, más abajo). |
| Una cancelación tarde quedó cobrada entera porque el servidor se cortó a mitad (desde el 25 nov) | A los 5 minutos el barrido aplica la regla (viaje: se queda la mitad y se devuelve el resto; evento privado: el depósito se queda), avisa a la persona y al negocio y llega «una retención atascada» (cobrada:) que dice «quedó cobrada sin aplicar su regla» y lo aplicado: mira en Stripe que cuadre y no devuelvas nada más. También si el cobro fue días antes de cancelar. Si se cortó a mitad de aplicar la regla, la alerta dice «quedó a medias» y lo que se completó. |
| …y lleva más de 7 días sin arreglarse (desde el 25 nov) | El barrido ya no la arregla solo y llega «una retención atascada» (reparar:) una vez: aplica la regla a mano (viaje: devuelve lo que pasa de la mitad; evento privado: el depósito se queda con el restaurante) y díselo a la persona y al negocio. Si el barrido estuvo parado (o fallando) más de 23 días, la primera pasada que corre igual la encuentra: los 30 días se cuentan desde su última pasada completa, no desde hoy (desde el 26 nov). Se cierra sola solo si después la app aplicó la regla, abrió su alerta cobrada: y el aviso les llegó a los dos (desde el 26 nov). Lo que hagas a mano (devolver por fuera, decírselo tú) la app no lo ve: cuando esté hecho, márcala resuelta con tu nota. |
| …se cortó a mitad de aplicar la regla y el barrido no pudo completarla en 3 pasadas (desde el 25 nov) | La alerta (cobrada:) dice «No se pudo completar: aplícala a mano». Si esa alerta ya estaba abierta de antes, llega además «una retención atascada» (completar:) una vez, que dice que no se pudo completar y que ni quien pagó ni el negocio tienen el aviso: aplica la regla a mano (viaje: devuelve lo que pasa de la mitad; evento privado: el depósito se queda con el restaurante) y díselo a los dos. Se cierra sola solo si después la app la completa: la regla aplicada, su alerta cobrada: y el aviso a los dos (desde el 26 nov). Si la aplicas tú, la app no lo ve: cuando se lo hayas dicho a los dos, márcala resuelta con tu nota. |
| La devolución de la mitad de una cancelación tarde no salió y el equipo ya la devolvió a mano (desde el 25 nov) | Cuando el barrido vuelve a mirar ese cobro no pide otra devolución, y la alerta y el aviso dicen lo devuelto («se devolvieron $X»), nunca «no salió». |
| El aviso de lo que aplicó el barrido no le llegó a alguien después de todos los reintentos, o ya no se puede armar (el cobro cambió después) (desde el 25 nov) | Llega «un aviso que no llegó» (aviso:) una vez (antes del 28 nov llegaba como «una retención atascada»), que dice a quién no le llegó (quien pagó, el negocio o los dos) y remite a la alerta cobrada: con lo aplicado: díselo tú. Se cierra sola si un reintento del barrido llega a mandarlo (desde el 26 nov). Si los reintentos se agotaron, la app ya no lo manda: cuando se lo digas, márcala resuelta con tu nota. |
| El servidor se cortó justo mientras mandaba ese aviso (desde el 26 nov) | El barrido lo retoma cuando se cumple la espera de ese intento, como los demás (1, 5, 15, 60 y 240 minutos; nunca antes de 10 minutos), y ese intento cuenta una sola vez. Si era el último, no lo manda otra vez: llega «un aviso que no llegó» (aviso:). |
| El banco no dejó cobrar una renta al recogerla y el aviso «cambia la tarjeta» no le llega al cliente (o al negocio) (desde el 28 nov) | La renta sigue apartada con la tarjeta que no pasó y su línea de tiempo dice «no pasó». El barrido vuelve a mandar el aviso, solo a quien le falta (al que ya le llegó no se le repite), cada vez más espaciado: 1, 5, 15 y 30 minutos después del intento anterior (nunca antes de 10 minutos después del «no» del banco). Si al quinto intento sigue sin llegar, ya no lo manda y llega «un aviso que no llegó» (tarjeta:<intención>) una vez, que dice el número de la renta y a quién no le llegó: díselo tú (al cliente, que cambie la tarjeta en su renta). Cuando se lo hayas dicho, márcala resuelta con tu nota. Solo se cierra sola si el servidor se cortó justo al abrirla y un reintento después sí llegó a mandar el aviso (una que ya resolviste no se toca). Si al cerrarse en ese momento algo falla, la cierra el barrido de las alertas en su siguiente vuelta, con la misma nota y una sola vez (desde el 28 nov). Si el cliente ya había cambiado la tarjeta cuando el banco dijo que no, no se le pide otra y la alerta lo dice: el aviso que no llegó es el del negocio, y lo que le dices es que vuelva a tocar «La recogió» (se cobra con la tarjeta nueva). Al negocio que tocó «La recogió» no se le reintenta su aviso: lo leyó en la respuesta (desde el 29 nov). |
| Stripe cobró otro monto que el que se pidió (el cobro ya estaba hecho con otro monto) (desde el 25 nov) | El libro anota lo que Stripe cobró de verdad y llega «lo que dijo Stripe no se cierra solo» (capturado:) una vez, con lo pedido y lo cobrado: mira en Stripe y con la persona si cuadra y márcala resuelta. No se cierra sola. |
| Un pedido aceptado cuyo cobro Stripe ya no deja hacer (la retención se canceló o venció) (desde el 25 nov) | No se cobra, el barrido ya no lo reintenta y llega «una retención atascada» (cobrar:) una vez: resuélvelo con el negocio y la persona. Se cierra sola cuando la retención se suelta o se cobra. Si la operación ya estaba cancelada (la captura de una cancelación tarde), no llega: la retención se suelta. |
| La captura de una cancelación tarde (viaje, evento privado) da error o Stripe no la contesta (desde el 25 nov) | La retención se suelta y llega «una retención atascada» (captura:) una vez, que **no se cierra sola** y dice que no se sabe si la captura salió: míralo en Stripe. Si la captura sí salió, llega solo la de cobrada: (más arriba). |
| El banco pide autenticar «un día más», los días tarde de una renta o el mes del plan del Hogar (desde el 29 nov) | Ya no es un «no» del banco ni llega alerta: es lo normal. La verificación queda a nombre del cliente (Transacciones lo muestra como las de la renta al recoger; la del plan, con su plan) y el cobro sigue en camino hasta que la confirme o venza. «Un día más» se confirma en la app (verificación del banco · dura); los días tarde y el plan, por el aviso con el enlace, con 12 horas (menos que el día que Stripe recuerda la llave, así nunca pasan por «Stripe no contesta»). Si vence: los días tarde se arreglan en el local y el plan cuenta un cobro que no pasó (reintento a los 2 y 4 días; al tercero, pausa). Solo la renovación sola de un patrocinio sigue siendo un «no» cuando el banco pide autenticar. Mientras espera, el sistema le pregunta a Stripe por ella una vez cada 15 minutos (antes, cada minuto; las del plan, dos veces por minuto), después de los cobros de verdad en camino y con un tope de 100 por vuelta; la hoja del cliente, el aviso de Stripe (webhook) y el vencimiento la cierran al instante. El panel del negocio lo dice en la fila del plan («COBRO · ESPERA SU BANCO») (desde el 29 nov). |
| Una verificación de 12 horas que nació tarde (Stripe tardó horas en contestar el cobro y después pidió autenticar) (desde el 29 nov) | Vive sus 12 horas aunque la intención pase del día que Stripe recuerda la llave: mientras vive no se consulta a Stripe por la intención, no llega «Cobro con tarjeta guardada sin respuesta» y «Preguntar a Stripe ahora» tampoco la abre (el cliente todavía puede confirmarla; nunca se vuelve a cobrar con la llave vieja). Al vencer, su flujo la cierra mirando a Stripe; solo si algo queda en camino después, llega la alerta. |
| El cliente quiere cambiar la tarjeta de su plan del Hogar mientras el cobro del mes espera a su banco o va en camino (desde el 29 nov) | No deja, como la renta: lee que su banco está esperando que confirme el cobro (o que hay un cobro en camino) y que después puede cambiarla. El cambio toma el plan y el candado de sus cobros (el mismo orden que la renta), y el cobro del mes sale con la tarjeta que el plan tiene en ese momento: el mes nunca sale con una tarjeta y queda anotada otra. |
| Un cliente o un negocio dice que su renta le dice «lo revisa To'Latino» (desde el 29 nov) | Hay un cobro de esa renta (o la renovación de su depósito) en camino sin respuesta de Stripe y ya tienes su alerta: «Cobro con tarjeta guardada sin respuesta» (offsession_stuck, por la llave) o «una retención atascada» (hold_stuck, por la renovación). Resuélvela desde ahí (preguntar a Stripe ahora, o elegir cuál vale); mientras tanto la renta no deja cambiar la tarjeta ni cancelar, y nunca se cobra dos veces. Antes de la alerta (más de 10 minutos sin respuesta), lee que Stripe todavía no contesta y se sigue intentando solo. |
| La renovación del depósito de una renta y el cambio de tarjeta del cliente en el mismo instante (desde el 29 nov) | No se cruzan: la renovación toma la renta y el candado de sus cobros (el mismo orden que el cambio de tarjeta) y sale con la tarjeta que la renta tiene en ese momento; un cambio que llega mientras la renovación va en camino no cambia nada (el cliente lee que hay otro cobro en camino). |
| «Preguntar a Stripe ahora» en algo que ya se cerró | No deja: «Ya no está en camino». |
| Rol sin «Transacciones: aprobar» | Ves todo, sin botones. |
| Diferencias de otra ciudad | No aparecen (las de To'Latino sin ciudad, solo a quien ve todas). |

Para el reporte diario al fundador, la base da `conciliacion_del_dia(día)`: si corrió, su estado, cuántas diferencias y cuántas sin dueño.

### Devoluciones y reversiones que Stripe no contestó (desde el 21 nov)
Cada devolución de un cobro (también la de boletos) y cada reversión al organizador queda anotada **antes** de ir a Stripe, con un dato propio para
buscarla después. Si Stripe no contesta, no se da por rechazada: se vuelve a pedir con la misma llave durante 23 h. Pasado eso, el sistema **le pregunta a
Stripe** cada 15 minutos y la cierra con lo que diga:

| Lo que dice Stripe | Qué pasa |
|---|---|
| Sí salió | Queda hecha, una vez, con su objeto de Stripe; la alerta «Devolución atascada» se cierra sola. |
| La tiene como fallida | Queda fallida y su saldo libre (como cuando Stripe dice que no): alerta «Devolución que Stripe dio por fallida». Si todavía se debe, devuélvela otra vez. En boletos, la alerta dice qué orden y qué boletos; los boletos siguen devueltos. |
| No la tiene, y ya pasaron 24 h desde que se mandó | Nunca llegó: la **misma** devolución se manda con **otra llave**, una vez, si lo que se debe sigue igual. Si el cobro cambió (se devolvió por otro lado, tiene una disputa o no le queda saldo), queda fallida «nunca llegó» con su alerta. |
| No la tiene, pero todavía no pasa el margen | Sigue en camino; alerta «Devolución atascada» (una vez); se vuelve a preguntar. |
| Tiene varias para una sola | Alerta «Lo que dijo Stripe no se cierra solo» con «Elegir cuál vale»: la elegida queda como la hecha. Lo que salió de más **no se deshace desde aquí**: queda en la auditoría para verlo con la persona. No hay «ninguna». |
| La tiene con otro monto | Misma alerta, sin «Elegir»: míralo en Stripe y resuelve la devolución a mano. |
| No contesta la consulta | No cambia nada; se vuelve a preguntar. |

Una devolución anotada **antes del 21 nov** no tiene ese dato: nunca se da por «no llegó» y el sistema no la pregunta; su alerta lo dice. Mírala en Stripe y
resuélvela a mano.

**«Resolver a mano»** (devolución atascada, reversión atascada y, desde ahora, «Devolver lo que Stripe hizo de más») vuelve a preguntar a Stripe antes de
guardar: si Stripe dice que **salió**, se cierra como hecha y **no** se marca a mano; si **no contesta**, la tiene **en curso** o tiene **varias**, no
cambia nada (te dice por qué); si no la tiene, la tiene fallida o con otro monto, se marca a mano con tu nota. Dos personas a la vez: queda una sola.
«Preguntar a Stripe ahora» también sirve en estas alertas.

### La devolución de lo no usado de un patrocinio (desde el 21 nov, octava tanda)
Cuando un patrocinio (de negocio o de evento) termina con devolución, la base anota la devolución en ese mismo momento y se manda a Stripe con su dato
propio. Va por el mismo camino que las demás devoluciones (la tabla de arriba), con dos diferencias:
- **Un «no» de Stripe** (al mandarla o en la consulta) la deja **fallida** y **no se reintenta sola** (Stripe contestaría lo mismo). La alerta es
  «Devolución atascada» de esa devolución («Devolución de $X de lo no usado de un patrocinio (N): …»), con **«Resolver a mano»**: hazla por fuera (o desde
  Stripe) y márcala con tu nota. Antes de marcarla, el servidor vuelve a preguntar a Stripe.
- **Nunca llegó** siempre se vuelve a mandar con otra llave (una vez por ventana): lo que se debe no cambia, lo fijó la base al terminar.
Si la consulta caída dejó la alerta en «sin respuesta» y después Stripe dice «fallida», la misma alerta sigue abierta y muestra lo que dijo Stripe.
Las alertas de antes («pat-dev-…», sin botones) se cerraron solas: las sigue la de cada devolución. Una devolución de patrocinio que quedó en camino
antes del 21 nov no tiene el dato: su alerta dice mirarla en Stripe y resolverla a mano.

### Devolver otra vez unos boletos y la espera de 10 minutos (desde el 22 nov)
- **Devolver otra vez (boletos):** en la alerta «Devolución que Stripe dio por fallida» de unos boletos aparece **Devolver otra vez · $X** cuando el cobro
  todavía tiene saldo y no hay una disputa con el banco. Devuelve exactamente lo que falló, a la misma tarjeta, **una sola vez** (dos personas a la vez =
  una devolución). Los boletos siguen devueltos. Pide un motivo, que queda en la auditoría con tu nombre. Permiso: el mismo de Devolver.
- **Si sale:** la persona recibe su aviso y la alerta se cierra sola. **Si Stripe dice que no:** queda su propia alerta (desde ahí se puede intentar otra
  vez) y la de antes se reabre a tu nombre.
- **Resolver a mano espera 10 minutos:** no deja marcar a mano una devolución en los 10 minutos siguientes a un envío a Stripe (Stripe puede no mostrarla
  todavía): «Se mandó a Stripe hace menos de 10 minutos…». Espera y vuelve a intentarlo.
- **La devolución de un patrocinio que primero quedó sin respuesta y después falló** dice ahora «Devolución que Stripe dio por fallida», con lo que dijo el
  banco y cuándo.

| Caso | Qué pasa |
|---|---|
| Ya se devolvió parte por otro lado y el cobro no alcanza | «Devolver otra vez» no se ofrece; se resuelve con la persona. |
| Dos personas del equipo la piden a la vez | Una sola devolución; la otra ve que es la misma. |
| El cobro tiene una disputa con el banco | No se ofrece hasta que la disputa se gane. |
| Marcar a mano una fallida que ya se devolvió otra vez | No deja: «Ya no está pendiente: se devolvió otra vez desde su alerta o Stripe la cerró.» |
| Los boletos son tuyos (los pagó tu cuenta o una que To'Latino juntó con la tuya, o el pedido es tuyo) | No se devuelve nada: «Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.» |

### La liquidación del lunes espera una devolución de boletos fallida, y «Devuelta por fuera» (desde el 2 dic)
- **La liquidación del lunes espera:** mientras una fecha tenga una devolución de boletos que Stripe dio por fallida y nadie resolvió, su liquidación no se le
  paga al organizador: queda **RETENIDA** con el motivo «Una devolución de boletos falló y no se ha resuelto» (el organizador ve «La devolución de un
  comprador no se completó y la estamos resolviendo», sin culpa). Antes se pagaba el neto entero aunque la fecha se hubiera cancelado. Sale sola en
  cuanto la devolución queda resuelta: **Devolver otra vez** (y sale) o **Devuelta por fuera**. La base tampoco deja pagarla mientras tanto.
- **Devuelta por fuera · $X** (en la misma alerta): cuando ya le pagaste a la persona por otro medio (cheque, transferencia). No manda nada a Stripe; la
  devolución sigue «fallida» en Stripe pero queda anotada con la fecha, tu nombre y tu nota (en la auditoría; no se borra ni cambia). Cuenta para el
  organizador como devuelta (también la comisión que To'Latino le cede): si su liquidación ya se pagó con ese dinero, queda debiéndolo y
  se le revierte (una sola vez). La alerta queda resuelta. Permiso: el mismo de Devolver.

| Caso | Qué pasa |
|---|---|
| Ya se devolvió otra vez desde la alerta (y esa también falló) | «Devuelta por fuera» sale en la alerta de la última devolución, no en la de antes. |
| Se marcó devuelta por fuera | Ya no se puede devolver otra vez (ni desde la alerta ni de ninguna otra forma). |
| Dos personas la marcan a la vez | Una sola marca; la otra ve «Ya no está fallida o ya se marcó». |
| Los boletos o el negocio son tuyos | No sale; el servidor lo rechaza: lo marca otra persona del equipo. |
| La persona ve su pedido | Ya no le sale como «fallida». |
| Quieres marcarla «Resuelta» sin más | No sale ese botón mientras siga sin resolver, y el servidor lo rechaza: «Esta alerta se cierra con «Devolver otra vez» o «Devuelta por fuera»: si solo se marca resuelta, el pago del organizador sigue retenido.» «Me hago cargo» sí. |
| El banco ya le devolvió el dinero a la persona (perdimos o aceptamos una disputa sobre ese cobro) | Queda resuelta sola, sin marcarla por fuera: la alerta se cierra diciendo que lo devolvió el banco, queda en la auditoría (To'Latino) y el pago del organizador deja de esperarla. Ya no se devuelve otra vez ni se marca por fuera. Cuenta lo que suman las disputas perdidas o aceptadas de ese cobro: se resuelven las fallidas de la más vieja a la más nueva mientras alcance (dos fallidas de $20 y una disputa de $20: solo una). Da igual el orden (la disputa antes o después de que falle). Una disputa cerrada ya no cambia de estado. |
| Hay una disputa abierta con el banco sobre ese cobro | «Devuelta por fuera» no sale y la alerta dice por qué; el servidor también lo rechaza: «El cobro tiene una disputa abierta con el banco: si se pierde, el banco ya le devuelve a la persona. Espera a que se cierre.» Si se pierde, queda resuelta sola; si se gana, vuelve a salir. (Desde el 3 dic.) |
| Lleva muchos días sin resolver | La alerta dice desde hace cuántos días retiene el pago del organizador; pasados los días de Configuración › Eventos («Avisar de un pago retenido por una devolución desde», 14 de fábrica) sale en rojo y en el Inicio del Super Admin. No sale sola: alguien tiene que resolverla. |

### El costo real de la tarjeta, el saldo negativo de una cuenta de cobro y el calendario del martes (desde el 10 dic)
- **El costo real de la tarjeta:** cada cobro guarda lo que Stripe de verdad se quedó de él (su comisión de procesamiento; la de To'Latino no cuenta).
  Llega solo con la conciliación de cada día, sin preguntas de más. Cuando un organizador cancela un evento y To'Latino devuelve todo, el costo de la
  tarjeta que se absorbe (Colas › «Organizadores que cancelan») es ese número real; si Stripe todavía no lo dijo, se le pregunta en ese momento y, si
  no contesta, queda el estimado de siempre (2.9 % + 30 ¢), y la base anota qué parte es estimada. Una vez guardado, nadie lo cambia. En el sandbox el
  simulador cobra justo la tarifa estándar, así que el real y el estimado coinciden.
- **Una cuenta de cobro con saldo negativo:** si una devolución, una reversión o una disputa se lleva de la cuenta de un negocio más de lo que tenía
  (porque ya se le pagó al banco el martes), su saldo en Stripe queda negativo. Cada pocas horas se mira el saldo de las cuentas que tuvieron dinero
  de vuelta en los últimos 8 días; si es negativo, llega la alerta **«Cuenta de cobro con saldo negativo en Stripe»** con lo que debe. Stripe lo
  recupera de lo próximo que le entre y, si no alcanza, de su banco; lo que no se recupere lo pone To'Latino. Si hace falta, pausa sus pagos al banco
  (Negocio 360° › Dinero). La alerta se cierra sola cuando el saldo vuelve a cero o más; si vuelve a quedar negativo, se reabre.
- **El calendario del martes en todas las cuentas:** las cuentas de cobro (de negocios y de sillas rentadas) cobran al banco los martes y le dejan a
  Stripe recuperar un saldo negativo de su banco. Las que ya existían lo reciben solas (el mismo barrido que confirma las pausas): no hay que tocar nada.

| Caso | Qué pasa |
|---|---|
| Stripe todavía no tiene el costo de un cobro (recién cobrado o retenido) | Queda sin costo real; la conciliación de los días siguientes lo trae. Si antes se cancela el evento, se usa el estimado y queda marcado como estimado. |
| Stripe no contesta cuando se mira un saldo | Se anota el intento sin saldo y la alerta no cambia (ni se abre ni se cierra). Ese intento no cuenta como mirada: se vuelve a preguntar en la vuelta siguiente (unos 15 minutos), no a las 6 horas. |
| Muchas cuentas que mirar a la vez | Se miran de 5 en 5 y cada vuelta tiene un tope de unos 20 segundos; las que no alcanzaron siguen en la vuelta siguiente. |
| La cuenta sigue negativa | Una sola alerta por episodio: no se repite en cada vuelta. |
| Resuelves la alerta (a mano o resuelta) y la cuenta sigue negativa | No vuelve a alertar esa cuenta durante **7 días** desde que la resolviste. Pasados los 7 días, si sigue negativa, llega una nueva. |
| La resolviste y el saldo empeora (queda más negativo que cuando la resolviste) | Llega una alerta nueva enseguida, aunque no hayan pasado los 7 días (también el mismo día). |
| La resolviste, el saldo volvió a cero o más y después cayó otra vez | Es un episodio nuevo: llega una alerta nueva, aunque sea por menos. |
| Una cuenta en pausa | Su calendario queda «manual» (pausa) y también le deja a Stripe recuperar un saldo negativo de su banco. |

### Una disputa que llega antes que su cobro, y la devolución de Soporte que Stripe da por fallida (desde el 10 dic)
- **La disputa sin su cobro:** a veces el aviso de una disputa llega antes que el del cobro (son avisos distintos de Stripe), o es de un cobro que no está en
  el libro. Queda anotada con su intento de pago y, en cuanto el cobro de ese intento llega, la base la une sola: su pedido, su negocio, su caso en Colas,
  la auditoría y el aviso al negocio (una vez). Si pasados **15 minutos** sigue sin su cobro, llega la alerta **«Disputa sin su cobro en el libro»**
  con su monto y su intento: búscala en Stripe. Mientras tanto «Devuelta por fuera», «Devolver otra vez» y el pago del organizador no la ven. La alerta
  se cierra sola cuando la disputa queda unida.
- **La devolución de Soporte que Stripe da por fallida:** cuando Colas › Soporte devuelve dinero, la solicitud suma lo devuelto y deja una marca de esa
  devolución (no se borra). Si después Stripe la da por fallida, se resta de la solicitud **solo si se había sumado** (con su marca), y una vez. Antes,
  si el proceso se cortaba antes de sumar, la fallida restaba lo de otra devolución.

| Caso | Qué pasa |
|---|---|
| La disputa y el cobro llegan a la vez | Siempre queda unida: la base los pone en fila por el intento. |
| La disputa ya estaba perdida o aceptada cuando se une | El cobro queda marcado así y sus devoluciones fallidas se resuelven solas (lo devolvió el banco), como si hubiera llegado después. |
| Una disputa ya unida | No cambia de cobro. |
| La disputa nunca encuentra su cobro (no es de To'Latino) | La alerta sigue abierta hasta que alguien la resuelve. |
| La base no pudo unirla (un error al unirla) | El cobro se guarda igual; la disputa queda sin cobro y la alerta sale enseguida diciendo el error: revísala a mano. |
| Una disputa de antes del 10 dic sin cobro | No alerta: esas no guardaron su intento y no hay cómo unirlas solas. Se ven en Colas › Disputas como siempre. |
| Una disputa sin cobro de hace más de 30 días | No vuelve a alertar: ya tuvo su alerta (el barrido mira solo los últimos 30 días). |

## Los eventos del webhook
El libro se pone al día con lo que Stripe avisa por el webhook (firmado). Al conectar Stripe se crean **dos endpoints** en Stripe (Developers ›
Webhooks), los dos con la misma dirección (`https://pruebas.tolatino.com/api/stripe/webhook` en el sandbox; la de producción, al encenderla), y cada
uno tiene **su propio secreto de firma** (desde el 9 dic). Es la misma lista, repartida igual, que está escrita al principio del código del webhook;
si el código escucha uno que no está aquí, o lo pone en el otro endpoint, un guardián lo detiene.

**Endpoint de la cuenta** («Your account»: los cobros, devoluciones y disputas, que viven en la cuenta de To'Latino; su secreto va en «Stripe · firma de los avisos de la plataforma»):
`payment_intent.canceled` · `payment_intent.succeeded` · `payment_intent.amount_capturable_updated` · `charge.refunded` · `charge.refund.updated` ·
`charge.dispute.created` · `charge.dispute.updated` · `charge.dispute.closed`

**Endpoint «Connected accounts»** (las cuentas de cobro de los negocios, organizadores y repartidores y sus pagos al banco; su secreto va en «Stripe · firma de los avisos de las cuentas conectadas (Connect)»):
`account.updated` · `payout.created` · `payout.updated` · `payout.paid` · `payout.failed` · `payout.canceled`

**Cada firma con su forma:** Stripe manda los avisos de las cuentas conectadas con la cuenta a la que pertenecen (`account`) y los de la cuenta sin ella.
El webhook acepta un aviso si la firma vale con cualquiera de los dos secretos, pero uno firmado con el de la cuenta que trae `account`, o uno firmado
con el de Connect que no la trae, se rechaza (400), no se aplica y queda anotado en la auditoría (una vez por aviso: «stripe.webhook.rechazado»).
Sistema › Salud cuenta los de los últimos 7 días en la fila de Stripe («avisos con la firma cruzada») y la pone en **REVISAR**. Casi siempre es que los
dos secretos se pegaron al revés: revisa cuál es cuál en Integraciones › Proveedores. Además, **cada secreto solo vale para sus eventos**: con el de
Connect solo se aplican los de la lista de Connect, y con el de la cuenta solo los de la lista de la cuenta. Un aviso de otro tipo se rechaza (400) y
se anota igual, aunque la firma valga.

| Caso | Qué pasa |
|---|---|
| Falta la firma de Connect | Los avisos de las cuentas conectadas no pasan la firma y se rechazan (Stripe los reintenta 3 días). Salud dice «falta la firma de las cuentas conectadas: sus avisos se rechazan» y Stripe queda INCOMPLETO. Al pegarla, los reintentos entran solos. |
| Las dos firmas son la misma | Al guardar no se deja («tienen que ser distintas»). Si aun así llegan iguales (por el entorno del servidor), decide la forma del aviso: con `account` cuenta como de Connect y sin ella como de la cuenta, y después su tipo. Salud lo dice y pone Stripe en REVISAR. |
| Un aviso firmado bien pero de un tipo que no es de ese endpoint | Por ejemplo `payment_intent.succeeded` firmado con el secreto de Connect: se rechaza (400), no se aplica y se anota una vez. |
| Rotaste un secreto en Stripe | Pega el nuevo en su fila (el anterior queda retirado al instante). Un aviso firmado con el retirado se rechaza. Stripe firma con los dos durante el tiempo que elijas al rotar: pega el nuevo antes de que venza el viejo. |
| Un aviso de hace más de 5 minutos | Se rechaza (la firma lleva la hora); Stripe lo vuelve a mandar con la hora nueva. |

**Un evento que no se pudo aplicar (desde el 3 dic):** el webhook solo le contesta «listo» a Stripe cuando el evento quedó aplicado al libro. Si
aplicarlo falla, contesta error y Stripe lo vuelve a mandar (lo intenta durante 3 días); si llegan dos entregas del mismo evento a la vez, una lo aplica y
la otra recibe «ocupado» y Stripe la repite. Además, el barrido aplica él mismo los eventos que llevan más de 10 minutos sin aplicarse (también después
de los 3 días), cada vez más espaciado (10 minutos, el doble cada vez, hasta 6 horas). Nunca se aplica dos veces: cada paso mira cómo quedó (un cobro ya
confirmado, una renta ya seguida, una devolución ya fallida). Y un evento viejo no pisa uno más nuevo: si Stripe avisó primero «la cuenta ya puede cobrar» y
después llega el reintento de un aviso anterior («todavía no»), el anterior no se aplica (lo mismo con una disputa o un pago al banco).

| Caso | Qué pasa |
|---|---|
| Aplicar el evento falló una vez | El reintento de Stripe (o el barrido) lo aplica. No tienes que hacer nada. |
| Sigue sin aplicarse después de 8 intentos | Sale la alerta **Evento de Stripe sin aplicar** entre las alertas del dinero, con el evento, su tipo y el último error: míralo en Stripe. El barrido lo sigue intentando; la alerta se cierra sola cuando se aplica («Cerrada sola: el evento de Stripe se aplicó en un reintento.»). |
| Una devolución que Stripe dio por fallida y su alerta no se abrió (la entrega se cortó a la mitad) | La entrega repetida abre la alerta «Devolución que Stripe dio por fallida»; una sola por devolución. |
| El aviso al negocio de una disputa, o el del cobro de Pro, no salió (la entrega se cortó después de anotarlo) | La entrega repetida lo manda; una sola vez por dueño. |
| El aviso de una disputa o del cobro de Pro no salió porque falta su plantilla | Reintentar no lo arregla: el evento queda aplicado y sale la alerta **Un aviso que no llegó** (con el evento). Avisa a mano y revisa la plantilla. |
| Stripe manda el cierre de una disputa antes que la disputa | El cierre espera: se aplica cuando la disputa ya está en el libro (el reintento de Stripe o el barrido). |
| Llegan muchos eventos a la vez (los pagos al banco del martes) | Se aplican todos; los de la misma cuenta, disputa o pago al banco, de uno en uno y en su orden. |
| Eventos que ya estaban sin aplicar antes del 3 dic | No entran en el barrido: cada uno tiene su alerta **Evento de Stripe sin aplicar** («quedó sin aplicar desde antes del 3 dic»). Míralo en Stripe y, si todavía importa, resuélvelo a mano. Si Stripe lo vuelve a mandar, se aplica y la alerta se cierra sola. |
| Un evento que ya tiene su alerta sigue fallando | El barrido lo sigue intentando (cada 6 horas como mucho), pero ya no deja la tarea en rojo en Sistema › Tareas: la alerta lo dice. La tarea en rojo es por fallos nuevos. |

## Preguntas frecuentes
**¿Una diferencia es dinero perdido?** No siempre: muchas son tiempos (algo que Stripe hizo y el webhook todavía no anotó). Por eso cada una necesita un
dueño que la mire.
**¿Puedo borrar una diferencia?** No: se resuelve con su nota. La conciliación y sus notas son de solo inserción.
**¿Qué hago con una retención suelta?** Se suelta sola en 7 días si nadie la cobra; si el pedido existe, revisa con el negocio y Stripe.
**¿Por qué no hay un botón «sí se cobró»?** Porque el servidor decide con lo que dice Stripe. «Preguntar a Stripe ahora» hace la misma consulta que el
sistema; si Stripe no contesta, inténtalo más tarde.
**¿Puedo cambiar una decisión de «Elegir cuál vale»?** No: se decide una vez y queda en la auditoría (la base no deja cambiarla). Si lo devuelto no
llegó, sale la alerta de esa devolución.
**¿Puedo elegir cuál vale, o devolver otra vez, en algo mío?** No. Si el dinero es de tu cuenta (o de una que To'Latino juntó con la tuya, o el pedido es
tuyo), la alerta lo dice («Ese dinero es de tu cuenta, o de una que se juntó con la tuya: lo decide otra persona del equipo.») y no ofrece esos botones.
**¿Cómo sé cuál fue el primero en «Elegir cuál vale»?** Cada opción dice su **monto**, **cuándo salió** (día y hora en la zona de la ciudad de la
alerta; si la alerta no tiene ciudad, la hora del Este, como el resto del Super Admin) y su **id de Stripe** completo, p. ej. «$149.00 · 20 nov, 3:14 pm ·
pi_…». Van **en orden de cobro: el primero arriba**. Lo que Stripe tiene pero no se puede elegir (de **otro monto**, que **no salió**, que **sigue en
curso**, o un período de Pro que ya estaba cobrado) no sale como opción: aparece en el texto de la hoja, en «No se puede elegir», con su monto, su fecha y
el porqué. Es lo que contestó **la última consulta**; al decidir, el servidor vuelve a preguntar a Stripe y decide con esa respuesta (si algo cambió, te lo
dice y no guarda nada). Una alerta de antes del 21 nov (consulta sin ese detalle) muestra solo los ids, como antes.
**¿Y si la alerta dice «sin dato propio» o la consulta siempre dice «no está»?** Es un cobro que salió antes del 21 nov: no se da por «no llegó» solo.
Míralo en Stripe por el negocio y la fecha y anótalo con «Me hago cargo».

## English

### What it does
- **The daily reconciliation** (the money guardian): every morning, at the hour set in Configuration › Money (6 AM Eastern by default), the system balances the
  previous day **object by object** between Stripe and our ledger: charges (PaymentIntents) against the ledger's charges, the Pro ones and the bank
  verifications; refunds; transfers to organizers and their reversals; payouts to the bank; disputes; and **orphan holds** (a hold that Stripe has and the
  ledger does not, because the database failed right after the hold).
- What is transferred to a **driver**'s account for their payout counts on the **day Stripe created the transfer**, also when the server recorded it days
  later (when asking Stripe about a payout that did not answer). Payouts from before Dec 6 count on the day the server recorded it.
- Each day comes out with its status: **BALANCED**, **DIFFERENCES** (how many, and how many **have no owner**), **FAILED** (Stripe did not answer) or **NOT RUN**.
  Tap a day to see its differences: what it is, which business, the id, what Stripe says and what the ledger says.
- **The first run of a day with unowned differences alerts the money team at once** (Admin and Finance), only once per day: if «Reconcile again» finds
  another difference on that same day, no new notice arrives (check it in the day). The home screen says **«THE MONEY DOES NOT ADD UP»** while a
  difference from the last 14 days has no owner; after that it no longer shows on Home even if nobody took it. **I’ll take it** (with a note), **Resolved** (how it was resolved) and **Reopen**: all with a note and in the audit log; nothing is deleted.
- **Reconcile again** a day that has already ended (for example, after Stripe corrected something): the new run is the one that counts; the differences that
  remain keep their owner.
- **Money alerts** (what Stripe never warns about): **stuck refund** (Stripe did not answer as many times as the number in Configuration, 5 by default; or the system sent it on its own and Stripe said no
  —closed card, account with a dispute—: it is marked failed with its balance freed and, if still owed, it has to be refunded again), **transfer with no balance to reverse** (the organizer has no balance), **dispute about to expire** (unanswered 3 days before the bank's
  deadline), **failed payout to the bank**, **reconciliation didn’t run**, **refund Stripe marked as failed** (Stripe had made it and days later said it did
  not reach the card: it is marked failed and its balance goes back to the charge; nothing is refunded again by itself: if it is still owed, refund it
  again yourself) and **unapplied Pro charge**
  (Pro was charged while the plan was changing, for example a courtesy given at that moment: the change is kept and you decide whether to refund it). A
  refund (of a charge, of tickets or of a sponsorship) with **23 hours** and no answer from Stripe is no longer requested again with the same key (Stripe
  forgets it after 24 h and could refund twice): it arrives as a stuck refund to check in Stripe. Each one arrives only once.
- The same for the rest of the money that goes out: the **transfer to the organizer** (Monday's settlement) and its **reversal**, and the **Pro charge**.
  If after **23 hours** Stripe has not said yes, it is not requested again: **organizer transfer with no answer**, **transfer with no balance to reverse**
  or **Pro charge with no answer** arrives once, to check in Stripe. A Pro charge on its way does not count as a «failed charge» (the plan does not change)
  and, while it is on its way, that business is not charged anything else.
- The same for the **saved-card charges** To'Latino makes without the person present: the monthly **home plan**, the **rental** (at pickup, «one more
  day» and late days) and a **sponsorship's automatic renewal**. If Stripe does not answer, the charge stays **on its way** (it is not a «no» from the
  bank: the plan does not fail, the rental does not say «the card did not go through» and the sponsorship does not end) and the system finishes it by
  itself with the same key. After **23 hours** with no answer, **saved-card charge with no answer** arrives once, to check in Stripe. If the charge went
  through when what it paid for had already changed (the plan was cancelled, the rental was no longer on hold, the sponsorship ended or there was no slot
  left), it stays in the ledger without being applied and **unapplied saved-card charge** arrives: decide whether to refund it. In a rental (since
  Dec 24), what the customer did not owe **is refunded automatically** (one already cancelled or expired that nobody took; the extra day of one already
  returned on time and undamaged): the alert says so and stays as a trace, so do not refund by hand. If the tool is still out, came back late, there is
  damage or an open dispute, you decide, and it stays yours even if that changes later (it comes back clean, the dispute is won): nothing is refunded
  automatically. With an open dispute, wait until it closes. None is charged twice for
  the same thing (the database prevents it).
- **Asking Stripe (since Nov 21):** what spends those **23 hours** with no answer (a Pro charge, a saved-card charge or a transfer to the organizer) no
  longer stays on its way forever. Each charge and transfer goes out with **its own tag** (in Stripe, the `tl_intencion` metadata, e.g.
  `offsession_charges:812`), and the system **asks Stripe** for that tag (every 15 minutes per intent) and closes it with what Stripe says, never with what
  someone remembers:
  - **It went through** → it is done, **only once**, the usual way (the plan period moves on, the rental goes out, the sponsorship renews, Pro is paid,
    the settlement is paid) and nothing is charged again. The audit log says «gateway query».
  - **The bank declined it** → it is declined and the usual «no» follows (the plan retries, the rental asks for another card, Pro goes to failed charge).
  - **It is not in Stripe** → «never arrived»: nothing was charged and the next charge for that plan, rental, sponsorship or Pro **can go out again**
    (with another key). For a transfer, its key becomes valid again and it is sent again, same amount. Only if it was sent with its own tag and **24
    hours** have passed since it was sent (Stripe's search takes time to show new things). Whatever was sent before Nov 21, without that tag, is **never**
    taken as «never arrived».
  - **Still in progress** (e.g. the bank asks to verify) or **Stripe did not answer the query** → nothing changes; the alert stays open.
  - **More than one in Stripe**, or **another amount** → it does not close by itself: **«what Stripe said doesn’t close by itself»** arrives so a person decides.
  The alert shows **what the last query said and when**, and **closes by itself** (signed «To'Latino») once the intent is no longer on its way.
- **Ask Stripe now** (on those alerts, while the intent is still on its way): the same query the system makes, without waiting for its turn. You write why
  (it stays in the audit log with your name); the server asks and closes with the answer. There is no button to say «it was charged» or «it wasn’t»: a
  mistake would charge twice.
- **Choose which counts** (on «what Stripe said doesn’t close by itself», since Nov 21): when Stripe has **more than one charge** (or hold, or transfer) for a
  single intent, one with **another amount**, or a **Pro charge for a period already paid**, you choose which one counts (or **none**) and write why. The
  server **does not trust the screen**: before saving it **asks Stripe again** and only lets you pick one that Stripe has for that intent, that went
  through and has **the intent's amount**; if one is still in progress or Stripe does not answer, nothing changes. It is decided **only once** (if someone
  else decided first, it says so). Then, at once:
  - **One counts** → the intent is done with it, the usual way (the plan moves on, the rental goes out, the renewed hold is recorded…).
  - **None** → the intent fails **without counting as a «no» from the bank** (no attempt is added, it does not go to Free) and the object can be charged
    again (with another key). For a **Pro charge of an already paid period** only «none» can be chosen: it is refunded and the period stays paid by the
    other one; the next period is charged as usual. A **transfer** only closes by choosing the one that counts (the organizer is waiting for the payment).
  - **What is left over** is **refunded** (a charge), **reversed** (a transfer) or **released** (a hold, which moved no money). Each refund goes out with
    its own key and tag; if Stripe does not answer, it stays **on its way** and finishes by itself (it is not a «rejection»); after 23 h Stripe is asked.
    If Stripe says no, **«refund what Stripe made in excess»** arrives: do it from Stripe (or outside it) and mark it resolved with the note.
  While it can be decided, the alert does not offer «Resolved» (the intent would stay on its way). Everything stays in the audit log (the decision, what
  Stripe said when deciding and what was refunded). The reconciliation counts the extra charge and its refund in the ledger.
- **Holds that renew** (a **rental deposit** and what is held for an **estimate** or an **extra**: the card releases a hold after 7 days and at 164 h it is
  held again by itself): since Nov 21 the renewal goes out with its own tag and, if Stripe **does not answer**, **the old hold is not released and nobody is
  notified** (before, «the bank no longer allows it» was sent even when it was not true). It is retried with the same key while Stripe remembers it and the
  old hold is alive (about 4 hours); after that **Stripe is asked**: if the new one exists, it is recorded and then the old one is released; if the bank
  said no, the old one is released and «the bank no longer allows it» is sent; if it never arrived (24 h), the old one is released and «it could not be
  renewed» is sent (without blaming the bank). What does not close this way arrives as **«stuck hold»** (before 28 Nov it read «renewed hold with no
  answer»), once, with «Ask Stripe now». If the rental came back or the booking closed in the meantime and the new hold did go through, the new one is
  released by itself.
- **A notice that didn’t arrive** (since 28 Nov): a notice the app had to send about money that did not arrive after all its retries: the one with what was
  applied to a late cancellation (aviso:<charge>) and a rental's «change your card» (tarjeta:<intent>). It says who did not get it: tell them yourself and
  mark it resolved with your note. It closes by itself if a retry manages to send it later. Before 28 Nov these arrived as «stuck hold»: the ones already
  resolved keep that name and the open ones became «a notice that didn’t arrive». Each notice has only one alert, under one name or the other.
  Since 29 Nov also the one with the link to confirm a charge with the bank (verifica:<attempt>: a Home plan month, a rental's late days or a
  sponsorship's auto-renewal): it is retried 5 times, further apart each time (1, 5, 15 and 30 minutes), and if it does not arrive the alert says how much
  and what for, and how many hours are left to confirm it: tell them yourself (if it is not confirmed in time, nothing is charged). It also arrives, once,
  if the notice could not be built because what is being paid for no longer exists. It closes by itself when that confirmation closes (confirmed,
  declined or expired).
  Since 29 Nov also the notice of a saved-card charge that did not go through (fallo:<intent>: a Home plan month or a rental's late days) and those of a
  plan waiting for its business's payout account (espera:<plan>): if it does not arrive, it is retried further apart each time (1, 5, 15 and 30 minutes,
  then every 30), never on every sweep, and if it still has not arrived after 24 h, the alert says which charge or plan and which notice: tell them
  yourself and mark it resolved with your note (it does not close by itself).
- **Business with plans and no payout account** (since 29 Nov): a Home plan's monthly charge came due and the business has no payout account connected
  (or Stripe does not let it charge). Its plans wait with no visits or charges (it does not count against the customer as a decline from their bank) and the
  business and the customer already got their notice. One per business while it has plans waiting (plans that start waiting later join it without another
  notice): if it does not connect it, call them. It closes by itself when none of the business's plans is waiting (it connected it and they continued, or
  they were cancelled). In Transactions › Plans, each one says «on hold: the business has no payout account connected».
- **Ticket refund Stripe marked as failed**: the alert names the order, who paid and the ticket codes. The tickets stay refunded (no entry: they are not
  reissued by themselves), the charge has that balance again and the event cancellation stops counting it as refunded. Decide with the person whether to
  refund again or reissue the ticket (for now, outside the app: the action does not exist yet).
- **Resolve manually** (only stuck refunds and reversals that are **still pending**, and that Stripe already tried **or** that have been recorded for
  **23 hours** without a single attempt: from then on nobody will send them; the refund of the unused part of a sponsorship, the refund of what Stripe
  made in excess and the reversal of a driver payout also when Stripe left them failed): when the money moved outside Stripe (a check, a transfer), you write how; from
  then on the system **never** asks Stripe for it again (that would pay twice) and it keeps counting as refunded. Before those 23 hours, one with no attempts
  is not offered (it could still go out by itself). A charge refund (also for tickets or for a driver leg) or an organizer reversal that is already done or failed leaves the alert informational
  only: it does not offer «Resolve manually». It is still offered, also when they failed (never once done), for the refund of the unused part of a
  sponsorship, for «Refund what Stripe made in excess» and for the reversal of a driver payout.

### What happens in each case
| Case | What happens |
|---|---|
| A money alert of a business of yours (the alert's, or the one behind the money: a refund's payment, a reversal's settlement, the overage, the sponsorship) | «Resolved», «Resolve manually», «Choose which counts» and «Refund again» don't show, and the alert says so: «That money belongs to a business of yours (…): another team member decides it.» Nor «I'll take it» (it would put it in your name and the rest of the team would stop looking at it) or «Reopen»: the server rejects them with the same message. «Ask Stripe now» does (it decides nothing). |
| An alert or a difference of a business of yours that was already «owned» in your name (your «I'll take it» is the latest note) | Only «Reopen» shows, and the row says «It’s in your name, but you don’t decide it: release it with «Reopen» so another team member takes it.» Once released it has no owner, with your note in the audit log; the rest is done by another team member. One someone else has in their name isn't yours to release. |
| A reconciliation difference of a business of yours (that business's payment, refund or transfer) | It shows without «I'll take it», «Resolved» or «Reopen», and the row says: «That money belongs to a business of yours (…): another team member decides it.» The server rejects it with the same message. |
| The alert belongs to a business of yours (you're its owner, you're on its team with part of the dashboard in your hands (orders, menu, messages, page, payouts, events or delivery), or an account To'Latino merged with yours is): a Pro charge, an event payout or its reversal, a sponsorship, tickets | No «Choose which counts» or «Refund again», and the alert says: «That money belongs to a business of yours (…): another team member decides it.» The server also rejects it. |
| Stripe does not answer at reconciliation time | The day is left as FAILED, the alert arrives and you can «Reconcile again». |
| Two hours have passed since the set hour and it did not run | You get «Reconciliation didn’t run» (the sweep may be down). |
| A charge crossed midnight | It is matched: the previous and the next day are read; only what belongs to the day is reported. |
| The same difference shows up in another run | It keeps its owner (same key). |
| You want to reconcile today | It will not let you: only days that have already ended (UTC days, the ones Stripe uses). |
| Resolving by hand something Stripe already did | It will not let you: «It is no longer pending». |
| The alert's charge refund (or organizer reversal) is already failed or done | The alert shows without «Resolve manually» (informational): «I’ll take it» and «Resolved» remain. For a sponsorship refund, a refund of what Stripe made in excess or a driver payout reversal that failed, «Resolve manually» is still shown. |
| A refund has 23 h with no answer from Stripe | It is not requested again; «stuck refund» arrives once: check in Stripe whether it went out and resolve it. |
| Stripe marks a refund that was made as failed days later | The refund is marked failed, the charge has that balance again (and the request or case subtracts what it had added) and the alert arrives. |
| …and it was a ticket refund | Also: the tickets stay refunded, the event cancellation subtracts it and the alert names the tickets and who they belong to. Nothing is refunded or reissued by itself. |
| A recorded refund died before its first attempt | The sweep sends it with its key within the next 23 h; after that, the alert arrives and «Resolve manually» becomes available. |
| A transfer to the organizer has been on its way for 23 h | It is not requested again; «organizer transfer with no answer» arrives once: check in Stripe whether it went out. |
| A Pro charge has had no answer from Stripe for 23 h | It is not charged again and does not become a «failed charge»; «Pro charge with no answer» arrives once: check in Stripe whether it was charged. |
| A home plan, rental or sponsorship renewal charge has had no answer for 23 h | It is not charged again and nothing changes because of it; «saved-card charge with no answer» arrives once (at a rental pickup, it names the deposit still held): check in Stripe whether it was charged. |
| That charge went through when it no longer applied | It stays in the ledger (the plan or rental payment) without being applied; «unapplied saved-card charge» arrives once: decide whether to refund it. In a rental, if the customer owed nothing, the alert says it is refunded automatically: do nothing; if that refund fails, «stuck refund» arrives. |
| After 23 h, Stripe says it went through | It closes as done once, without charging again; the alert closes by itself. |
| After 23 h, it is not in Stripe (and 24 h have passed since it was sent) | «Never arrived»: nothing was charged; the next charge can go out again (a held rental releases its deposit and can be cancelled; a transfer is sent again). |
| Stripe does not answer the query | Nothing changes; it is asked again in 15 minutes or with «Ask Stripe now». |
| Stripe has two charges for one intent, or another amount | It does not close by itself: «what Stripe said doesn’t close by itself» arrives, with «Choose which counts». |
| A Pro charge Stripe did make, for a period already paid by another charge | It does not close by itself: «Choose which counts» only offers «none»: that charge is refunded, the intent fails without counting as a failed charge and the next period is charged as usual. |
| You choose one Stripe does not have for that intent | It will not let you: «That one is not among what Stripe has for this intent». |
| You choose one with another amount, or that did not go through | It will not let you: «That one does not count». |
| When deciding, one is still in progress at Stripe, or Stripe does not answer | Nothing changes; try again later. |
| Two people decide at the same time | The first one counts; the other reads «Someone else on the team already decided it». |
| The refund of what is left over gets no answer from Stripe | It stays on its way and finishes by itself with the same key; after 23 h Stripe is asked. |
| Stripe says no to that refund | It is marked failed and «refund what Stripe made in excess» arrives once: do it another way and mark it resolved. |
| A hold renewal gets no answer | The old hold is not released and nobody is notified; it is retried with the same key (about 4 h) and then Stripe is asked. |
| …Stripe says the new one exists | The new one is recorded and the old one released; nobody gets a notice. |
| …the bank said no | The old one is released; the business (and, for an estimate, the person) reads «the bank did not allow it». |
| …it never reached Stripe (24 h) | The old one is released; the notice says «it could not be renewed», without blaming the bank. |
| …and Stripe does not release the old one, or had already charged it | The old one is not treated as released: it stays «held» in the books with its reason and a «hold_stuck» alert (suelta:<intent>); the sweep keeps releasing it and the alert closes by itself. If it was already charged, it stays «charged» with what Stripe captured and the alert says so: check in Stripe whether it was due. Meanwhile that old hold is not charged or renewed again. |
| …it does not close (in progress, no answer, not there yet) | It stays; «stuck hold» arrives once, with «Ask Stripe now». |
| …Stripe has two new holds, or another amount | «Choose which counts»: the chosen one is recorded and the rest released; «none» releases everything. |
| A hold is about to be released and Stripe says it was already charged (since 25 Nov) | The charge is recorded as **charged** with what Stripe really charged (never «released»), the person and the business read that it could not be released because it had already been charged, and «a stuck hold» (cobrada:) arrives once and **does not close by itself**: check in Stripe whether that charge was due and, if not, refund it. If it was the deposit of a rental that was not charged, never went out, or came back on time and undamaged (since 24 Dec), it is refunded to the customer automatically and the alert says so: do not refund it by hand. If it was a late cancellation by the payer, the rule was already applied with what was charged (trip: half is kept and the rest refunded; private event: the deposit is kept) and the alert says so: do not refund anything else. If the sweep was the one that found it charged (after the person was told «Nothing was charged»), the person and the business get the cancellation notice again with what was charged and refunded, once; the alert says whether that notice reached the payer. If it did not, the sweep sends it again, only to whoever missed it (up to 5 times, further apart each time: 1, 5, 15, 60 and 240 minutes); if they run out, «a stuck hold» (aviso:, below) arrives. |
| A late cancellation was left fully charged because the server stopped halfway (since 25 Nov) | After 5 minutes the sweep applies the rule (trip: half is kept and the rest refunded; private event: the deposit is kept), notifies the person and the business, and «a stuck hold» (cobrada:) arrives saying «it was left charged without its rule applied» and what was applied: check in Stripe that it matches and do not refund anything else. Also when the charge was days before the cancellation. If it stopped halfway through applying the rule, the alert says «was left halfway» and what was completed. |
| …and it has been unfixed for more than 7 days (since 25 Nov) | The sweep no longer fixes it by itself and «a stuck hold» (reparar:) arrives once: apply the rule by hand (trip: refund what is over half; private event: the deposit stays with the restaurant) and tell the person and the business. If the sweep was stopped (or failing) for more than 23 days, the first pass that runs still finds it: the 30 days count from its last complete pass, not from today (since 26 Nov). It closes by itself only if the app later applied the rule, opened its cobrada: alert and the notice reached both (since 26 Nov). What you do by hand (refunding outside, telling them yourself) the app cannot see: when it is done, mark it resolved with your note. |
| …it stopped halfway through applying the rule and the sweep could not complete it in 3 passes (since 25 Nov) | The alert (cobrada:) says «It could not be completed: apply it by hand». If that alert was already open from before, «a stuck hold» (completar:) also arrives once, saying it could not be completed and that neither the payer nor the business has the notice: apply the rule by hand (trip: refund what is over half; private event: the deposit stays with the restaurant) and tell them both. It closes by itself only if the app later completes it: the rule applied, its cobrada: alert and the notice to both (since 26 Nov). If you apply it yourself, the app cannot see it: once you have told them both, mark it resolved with your note. |
| The refund of half of a late cancellation did not go through and the team already refunded it by hand (since 25 Nov) | When the sweep looks at that charge again it does not request another refund, and the alert and the notice say what was refunded («$X was refunded»), never «did not go through». |
| The notice of what the sweep applied did not reach someone after all the retries, or can no longer be built (the charge changed later) (since 25 Nov) | «A notice that didn’t arrive» (aviso:) arrives once (before 28 Nov it arrived as «a stuck hold»), saying who did not get it (the payer, the business or both) and pointing to the cobrada: alert with what was applied: tell them yourself. It closes by itself if a sweep retry manages to send it (since 26 Nov). If the retries ran out, the app no longer sends it: once you tell them, mark it resolved with your note. |
| The server stopped right while sending that notice (since 26 Nov) | The sweep picks it up again once that attempt's wait is over, like the others (1, 5, 15, 60 and 240 minutes; never before 10 minutes), and that attempt counts only once. If it was the last one, it is not sent again: «a notice that didn’t arrive» (aviso:) arrives. |
| The bank declined a rental charge at pickup and the «change your card» notice does not reach the customer (or the business) (since 28 Nov) | The rental stays on hold with the card that did not go through, and its timeline says «did not go through». The sweep sends the notice again, only to whoever is missing it (whoever already got it does not get it twice), further apart each time: 1, 5, 15 and 30 minutes after the previous attempt (never before 10 minutes after the bank's «no»). If it still has not arrived on the fifth attempt, it is no longer sent and «a notice that didn’t arrive» (tarjeta:<intent>) arrives once, with the rental number and who did not get it: tell them yourself (the customer should change the card on their rental). Once you have told them, mark it resolved with your note. It only closes by itself if the server stopped right when opening it and a later retry did manage to send the notice (one you already resolved is left alone). If closing it at that moment fails, the alerts sweep closes it on its next pass, with the same note and only once (since 28 Nov). If the customer had already changed the card when the bank said no, they are not asked for another one and the alert says so: the notice that did not arrive is the business one, and what you tell them is to tap «Picked up» again (the new card is charged). The business that tapped «Picked up» does not get its notice retried: it read it in the response (since 29 Nov). |
| Stripe charged a different amount than requested (the charge had already been made with another amount) (since 25 Nov) | The books record what Stripe really charged and «what Stripe said does not close by itself» (capturado:) arrives once, with what was requested and what was charged: check in Stripe and with the person whether it matches and mark it resolved. It does not close by itself. |
| An accepted order whose charge Stripe no longer allows (the hold was canceled or expired) (since 25 Nov) | Nothing is charged, the sweep stops retrying it and «a stuck hold» (cobrar:) arrives once: sort it out with the business and the person. It closes by itself once the hold is released or charged. If the operation was already cancelled (the capture of a late cancellation), it does not arrive: the hold is released. |
| The capture of a late cancellation (trip, private event) fails or Stripe does not answer it (since 25 Nov) | The hold is released and «a stuck hold» (captura:) arrives once, **does not close by itself** and says it is not known whether the capture went through: check in Stripe. If the capture did go through, only the cobrada: one arrives (above). |
| The bank asks to authenticate «one more day», a rental's late days or the Home plan's monthly charge (since 29 Nov) | It is no longer a «no» from the bank and no alert arrives: it is normal. The verification is in the customer's name (Transactions shows it like the rental pickup ones; the plan's, with its plan) and the charge stays on its way until they confirm it or it expires. «One more day» is confirmed in the app (bank verification · lasts); late days and the plan, through the notice with the link, with 12 hours (less than the day Stripe remembers the key, so they never go through «Stripe does not answer»). If it expires: late days are settled in person and the plan counts a charge that did not go through (retry after 2 and 4 days; on the third, paused). Only a sponsorship's automatic renewal is still a «no» when the bank asks to authenticate. While it waits, the system asks Stripe about it once every 15 minutes (before, every minute; the plan's, twice a minute), after the real charges on their way and with a cap of 100 per round; the customer's sheet, Stripe's notice (webhook) and expiry close it right away. The business panel says so in the plan's row («CHARGE · AWAITING THEIR BANK») (since 29 Nov). |
| A 12-hour verification born late (Stripe took hours to answer the charge and then asked to authenticate) (since 29 Nov) | It lives its 12 hours even if the intent goes past the day Stripe remembers the key: while it lives, Stripe is not queried about the intent, «Saved-card charge with no answer» (offsession_stuck) does not arrive and «Ask Stripe now» does not open it either (the customer can still confirm it; it is never charged again with the old key). When it expires, its flow closes it by looking at Stripe; only if something is still on its way afterwards does the alert arrive. |
| The customer wants to change their Home plan card while the monthly charge waits for their bank or is on its way (since 29 Nov) | It does not let them, like the rental: they read that their bank is waiting for them to confirm the charge (or that a charge is on its way) and that they can change it afterwards. The change takes the plan and its charges lock (the same order as the rental), and the monthly charge goes out with the card the plan has at that moment: the month is never charged to one card while another is on file. |
| A customer or a business says their rental tells them «To'Latino reviews it» (since 29 Nov) | A charge for that rental (or its deposit renewal) is on its way with no answer from Stripe and you already have its alert: «Saved-card charge with no answer» (offsession_stuck, by the key) or «a stuck hold» (hold_stuck, by the renewal). Resolve it from there (ask Stripe now, or choose which counts); meanwhile the rental does not allow changing the card or cancelling, and nothing is ever charged twice. Before the alert (more than 10 minutes without an answer), they read that Stripe has not answered yet and it keeps being retried by itself. |
| A rental's deposit renewal and the customer's card change at the same instant (since 29 Nov) | They do not cross: the renewal takes the rental and its charges' lock (the same order as the card change) and goes out with the card the rental has at that moment; a change that arrives while the renewal is on its way changes nothing (the customer reads that another charge is on its way). |
| «Ask Stripe now» on something already closed | It will not let you: «It is no longer on its way». |
| Role without «Transactions: approve» | You see everything, without buttons. |
| Differences from another city | They do not show (To'Latino's own, with no city, only to whoever sees all cities). |

For the daily report to the founder, the database provides `conciliacion_del_dia(day)`: whether it ran, its status, how many differences and how many have no owner.

#### Refunds and reversals Stripe did not answer (since Nov 21)
Every refund of a charge (tickets too) and every reversal from an organizer is recorded **before** going to Stripe, with its own tag to find it later. If
Stripe does not answer, it is not taken as rejected: it is requested again with the same key for 23 h. After that, the system **asks Stripe** every 15
minutes and closes it with the answer:

| What Stripe says | What happens |
|---|---|
| It went through | Done, once, with its Stripe object; the «Stuck refund» alert closes by itself. |
| It has it as failed | Failed and its balance free (as when Stripe says no): «Refund Stripe marked as failed» alert. If it is still owed, refund it again. For tickets, the alert names the order and the tickets; the tickets stay refunded. |
| It does not have it, 24 h after it was sent | It never arrived: the **same** refund is sent with **another key**, once, if what is owed is unchanged. If the charge changed (refunded elsewhere, disputed, or no balance left), it fails as «never arrived» with its alert. |
| It does not have it, before the margin | Still on its way; «Stuck refund» alert (once); asked again later. |
| It has several for one | «What Stripe said doesn’t close by itself» alert with «Choose which counts»: the chosen one is the done one. What went out in excess **is not undone from here**: it stays in the audit log to sort out with the person. There is no «none». |
| It has it with another amount | Same alert, without «Choose»: check Stripe and resolve the refund manually. |
| It does not answer the query | Nothing changes; it is asked again. |

A refund recorded **before Nov 21** has no tag: it is never taken as «never arrived» and the system does not ask about it; its alert says so. Check it in
Stripe and resolve it manually.

**«Resolve manually»** (stuck refund, stuck reversal and, now, «Refund what Stripe made in excess») asks Stripe again before saving: if Stripe says it
**went through**, it is closed as done and **not** marked manually; if it **does not answer**, has it **in progress** or has **several**, nothing changes
(it tells you why); if it does not have it, has it as failed or with another amount, it is marked manually with your note. Two people at once: only one
counts. «Ask Stripe now» also works on these alerts.

#### Refunding the unused part of a sponsorship (since Nov 21, eighth batch)
When a sponsorship (business or event) ends with a refund, the database records the refund at that same moment and it is sent to Stripe with its own
tag. It follows the same path as the other refunds (the table above), with two differences:
- **A «no» from Stripe** (when sending it or in the query) leaves it **failed** and it is **not retried by itself** (Stripe would answer the same). The
  alert is that refund's «Stuck refund» («Refund of $X for the unused part of a sponsorship (N): …»), with **«Resolve manually»**: make it outside (or
  from Stripe) and mark it with your note. Before marking it, the server asks Stripe again.
- **Never arrived** is always sent again with another key (once per window): what is owed does not change, the database fixed it when it ended.
If the query was down and left the alert as «no answer» and later Stripe says «failed», the same alert stays open and shows what Stripe said.
The old alerts («pat-dev-…», without buttons) closed by themselves: each refund's alert follows them. A sponsorship refund left on its way before Nov 21
has no tag: its alert says to check it in Stripe and resolve it manually.

### Refund tickets again and the 10-minute wait (since 22 Nov)
- **Refund again (tickets):** on the «Refund Stripe marked as failed» alert for tickets, **Refund again · $X** appears when the charge still has balance
  and there is no bank dispute. It refunds exactly what failed, to the same card, **only once** (two people at once = one refund). The tickets stay
  refunded. It asks for a reason, kept in the audit log under your name. Permission: the same as Refund.
- **If it goes through:** the person is notified and the alert closes by itself. **If Stripe says no:** it gets its own alert (you can try again from
  there) and the earlier one reopens under your name.
- **Resolve manually waits 10 minutes:** a refund cannot be marked as resolved by hand within 10 minutes of a send to Stripe (Stripe may not show it
  yet). Wait and try again.
- **A sponsorship refund that first got no answer and then failed** now reads «Refund Stripe marked as failed», with what the bank said and when.

| Case | What happens |
|---|---|
| Part was already refunded another way and the charge is not enough | «Refund again» is not offered; sort it out with the person. |
| Two team members ask at once | One refund; the other sees it is the same one. |
| The charge has a bank dispute | Not offered until the dispute is won. |
| Marking as manual a failed refund that was already refunded again | Not allowed: it is no longer pending. |
| The tickets are yours (paid by your account or one To'Latino merged into yours, or the order is yours) | Nothing is refunded: «That money goes to your account, or one merged with yours: another team member makes the refund.» |

### Monday's settlement waits for a failed ticket refund, and «Refunded outside» (since 2 Dec)
- **Monday's settlement waits:** while a date has a ticket refund that Stripe marked as failed and nobody resolved, its payout isn't paid to the organizer: it
  is left **HELD** with the reason «A ticket refund failed and isn’t resolved» (the organizer sees «A buyer's refund didn't go through and we're sorting it
  out», with no blame). Before, the whole net was paid even if the date had been canceled. It releases on its own once the refund is resolved: **Refund
  again** (and it goes out) or **Refunded outside**. The database doesn't let it be paid in the meantime either.
- **Refunded outside · $X** (on the same alert): when you already paid the person another way (check, transfer). Nothing is sent to Stripe; the refund stays
  «failed» in Stripe but is recorded with the date, your name and your note (in the audit log; never deleted or changed). It counts as refunded for the
  organizer (including the commission To'Latino waives): if their settlement was already paid with that money, they owe it and
  it's reversed (once). The alert is resolved. Permission: the same as Refund.

| Case | What happens |
|---|---|
| It was already refunded again from the alert (and that one failed too) | «Refunded outside» shows on the latest refund's alert, not the earlier one. |
| It was marked refunded outside | It can no longer be refunded again (not from the alert or any other way). |
| Two people mark it at once | One mark; the other sees «It’s no longer failed or was already marked». |
| The tickets or the business are yours | Not shown; the server rejects it: another team member marks it. |
| The person views their order | It no longer shows as «failed». |
| You want to just mark it «Resolved» | That button doesn't show while it's unresolved, and the server rejects it: «This alert closes with “Refund again” or “Refunded outside”: if it’s only marked resolved, the organizer’s payout stays held.» «I’ll take it» does work. |
| The bank already returned the money to the person (we lost or accepted a dispute on that charge) | It's resolved on its own, without marking it outside: the alert closes saying the bank returned it, it's in the audit log (To'Latino) and the organizer's payout stops waiting for it. It can't be refunded again or marked outside afterwards. What counts is the total of the lost or accepted disputes on that charge: failed refunds are resolved oldest first while it covers them (two failed $20 refunds and a $20 dispute: only one). The order doesn't matter (the dispute before or after the refund fails). A closed dispute no longer changes status. |
| There's an open dispute with the bank on that charge | «Refunded outside» doesn't show and the alert says why; the server rejects it too: «The charge has an open dispute with the bank: if it’s lost, the bank already refunds the person. Wait until it closes.» If it's lost, it's resolved on its own; if it's won, it shows again. (Since 3 Dec.) |
| It has gone unresolved for many days | The alert says how many days it has been holding the organizer's payout; after the days in Settings › Events («Flag a payout held by a refund after», 14 by default) it turns red and shows on the Super Admin Home. It doesn't release on its own: someone has to resolve it. |

### Real card cost, a payout account with a negative balance and the Tuesday schedule (since Dec 10)
- **Real card cost:** every charge stores what Stripe actually kept from it (its processing fee; To'Latino's fee does not count). It arrives with each
  day's reconciliation, with no extra calls. When an organizer cancels an event and To'Latino refunds everything, the card cost it absorbs (Queues ›
  «Organizers who cancel») is that real number; if Stripe has not said it yet, it is asked right then and, if it does not answer, the usual estimate
  (2.9% + 30¢) is used and the database records which part is estimated. Once stored, nobody changes it. In the sandbox the simulator charges exactly
  the standard rate, so the real cost and the estimate match.
- **A payout account with a negative balance:** if a refund, a reversal or a dispute takes more from a business's account than it had (it was already
  paid out on Tuesday), its Stripe balance goes negative. Every few hours the balance of the accounts that had money go back in the last 8 days is
  checked; if it is negative, the alert **«Payout account with a negative Stripe balance»** arrives with what it owes. Stripe recovers it from its next
  funds and, if that is not enough, from its bank; whatever is not recovered is covered by To'Latino. If needed, pause its bank payouts (Business 360° ›
  Money). The alert closes by itself when the balance is back to zero or more; if it goes negative again, it reopens.
- **The Tuesday schedule on every account:** payout accounts (businesses and rented chairs) pay out to the bank on Tuesdays and let Stripe recover a
  negative balance from their bank. Accounts that already existed get it on their own (the same sweep that confirms pauses): nothing to do.

| Case | What happens |
|---|---|
| Stripe does not have a charge's cost yet (just charged or on hold) | It stays without a real cost; the next days' reconciliation brings it. If the event is cancelled first, the estimate is used and marked as estimated. |
| Stripe does not answer when a balance is checked | The attempt is recorded without a balance and the alert does not change (neither opens nor closes). That attempt does not count as a check: it is asked again next round (about 15 minutes), not 6 hours later. |
| Many accounts to check at once | They are checked 5 at a time and each round is capped at about 20 seconds; those that did not fit go in the next round. |
| The account stays negative | One alert per episode: it does not repeat every round. |
| You resolve the alert (by hand or resolved) and the account is still negative | That account does not alert again for **7 days** from when you resolved it. After 7 days, if still negative, a new one arrives. |
| You resolved it and the balance gets worse (more negative than when you resolved it) | A new alert arrives right away, even before the 7 days (also the same day). |
| You resolved it, the balance went back to zero or more and then dropped again | It is a new episode: a new alert arrives, even for less. |
| A paused account | Its schedule stays «manual» (paused) and it also lets Stripe recover a negative balance from its bank. |

### A dispute that arrives before its charge, and a Support refund Stripe marks as failed (since Dec 10)
- **A dispute without its charge:** sometimes Stripe's dispute notice arrives before the charge's (they are separate notices), or it belongs to a charge
  that is not in the ledger. It is recorded with its payment intent and, as soon as the charge for that intent arrives, the database links it by itself:
  its order, its business, its case in Queues, the audit log and the notice to the business (once). If after **15 minutes** it still has no charge, the
  alert **«Dispute without its charge in the ledger»** arrives with its amount and intent: look it up in Stripe. Until then «Refunded outside», «Refund
  again» and the organizer payout do not see it. The alert closes by itself once the dispute is linked.
- **A Support refund Stripe marks as failed:** when Queues › Support refunds money, the request adds what was refunded and keeps a mark of that refund
  (never deleted). If Stripe later marks it as failed, it is subtracted from the request **only if it had been added** (with its mark), and once.
  Before, if the process stopped before adding it, the failed refund subtracted another refund's money.

| Case | What happens |
|---|---|
| The dispute and the charge arrive at the same time | It always ends up linked: the database queues them by intent. |
| The dispute was already lost or accepted when linked | The charge is marked that way and its failed refunds resolve by themselves (the bank returned it), as if it had arrived later. |
| A dispute already linked | It does not change charge. |
| The dispute never finds its charge (not To'Latino's) | The alert stays open until someone resolves it. |
| The database could not link it (an error while linking) | The charge is saved anyway; the dispute stays without a charge and the alert arrives right away with the error: check it by hand. |
| A dispute from before Dec 10 without a charge | No alert: those did not store their intent and cannot link by themselves. They show in Queues › Disputes as always. |
| A dispute without a charge from more than 30 days ago | It does not alert again: it already had its alert (the sweep only looks at the last 30 days). |

### Webhook events
The ledger catches up with what Stripe reports through the (signed) webhook. Connecting Stripe means creating **two endpoints** in Stripe (Developers ›
Webhooks), both with the same address (`https://pruebas.tolatino.com/api/stripe/webhook` in the sandbox; production's, when it is turned on), and each
one has **its own signing secret** (since Dec 9). It is the same list, split the same way, written at the top of the webhook code; if the code listens
to one that is not here, or puts it on the other endpoint, a guardian stops it.

**Your account endpoint** («Your account»: charges, refunds and disputes, which live on To'Latino's account; its secret goes in «Stripe · platform webhook signing secret»):
`payment_intent.canceled` · `payment_intent.succeeded` · `payment_intent.amount_capturable_updated` · `charge.refunded` · `charge.refund.updated` ·
`charge.dispute.created` · `charge.dispute.updated` · `charge.dispute.closed`

**«Connected accounts» endpoint** (the payout accounts of businesses, organizers and drivers and their bank payouts; its secret goes in «Stripe · connected accounts webhook signing secret (Connect)»):
`account.updated` · `payout.created` · `payout.updated` · `payout.paid` · `payout.failed` · `payout.canceled`

**Each signature with its shape:** Stripe sends connected-account notices with the account they belong to (`account`) and account notices without it.
The webhook accepts a notice if the signature is valid with either secret, but one signed with the account secret that carries `account`, or one signed
with the Connect secret that does not, is rejected (400), not applied and logged in the audit log (once per notice: «stripe.webhook.rechazado»).
System › Health counts the last 7 days on the Stripe row («notices with a crossed signature») and marks it **CHECK**. It is almost always the two secrets
pasted the wrong way round: check which is which in Integrations › Providers. Also, **each secret only counts for its own events**: with the Connect
secret only the events on the Connect list are applied, and with the account secret only those on the account list. A notice of another type is
rejected (400) and logged the same way, even if the signature is valid.

| Case | What happens |
|---|---|
| The Connect secret is missing | Connected-account notices fail the signature and are rejected (Stripe retries them for 3 days). Health says «the connected accounts signing secret is missing: their notices are rejected» and Stripe stays INCOMPLETE. Once pasted, the retries get in on their own. |
| Both secrets are the same | Saving does not allow it («they must differ»). If they still arrive equal (from the server environment), the notice's shape decides: with `account` it counts as Connect, without it as the account, and then its type. Health says so and marks Stripe CHECK. |
| A notice with a valid signature but a type that does not belong to that endpoint | For example `payment_intent.succeeded` signed with the Connect secret: rejected (400), not applied and logged once. |
| You rolled a secret in Stripe | Paste the new one in its row (the old one is withdrawn at once). A notice signed with the withdrawn one is rejected. Stripe signs with both for the time you choose when rolling: paste the new one before the old one expires. |
| A notice older than 5 minutes | Rejected (the signature carries the time); Stripe sends it again with the new time. |

**An event that could not be applied (since Dec 3):** the webhook only answers «done» to Stripe once the event is applied to the ledger. If applying it
fails, it answers with an error and Stripe sends it again (it retries for 3 days); if two deliveries of the same event arrive at once, one applies it and
the other gets «busy» and Stripe repeats it. On top of that, the sweep applies events that have gone more than 10 minutes unapplied (also after those 3
days), further apart each time (10 minutes, doubling, up to 6 hours). It is never applied twice: each step checks how things stand (a charge already
confirmed, a rental already continued, a refund already failed). And an old event never overwrites a newer one: if Stripe first said «the account can
charge» and then the retry of an earlier notice («not yet») arrives, the earlier one is not applied (the same for a dispute or a bank payout).

| Case | What happens |
|---|---|
| Applying the event failed once | Stripe's retry (or the sweep) applies it. You don't need to do anything. |
| It is still unapplied after 8 attempts | The **Unapplied Stripe event** alert shows among the money alerts, with the event, its type and the last error: check it in Stripe. The sweep keeps trying; the alert closes by itself once it applies («Closed by itself: the Stripe event was applied on a retry.»). |
| A refund Stripe marked as failed whose alert didn't open (the delivery was cut off halfway) | The repeated delivery opens the «Refund Stripe marked as failed» alert; only one per refund. |
| The business's dispute notice, or the Pro charge notice, didn't go out (the delivery was cut off after recording it) | The repeated delivery sends it; only once per owner. |
| The dispute notice or the Pro charge notice didn't go out because its template is missing | Retrying won't fix it: the event stays applied and the **A notice that didn’t arrive** alert shows (with the event). Notify by hand and check the template. |
| Stripe sends a dispute's closing before the dispute | The closing waits: it is applied once the dispute is in the ledger (Stripe's retry or the sweep). |
| Many events arrive at once (Tuesday's bank payouts) | They are all applied; those of the same account, dispute or bank payout, one at a time and in order. |
| Events that were already unapplied before Dec 3 | They don't enter the sweep: each has its **Unapplied Stripe event** alert («was left unapplied from before Dec 3»). Check it in Stripe and, if it still matters, resolve it by hand. If Stripe sends it again, it applies and the alert closes by itself. |
| An event that already has its alert keeps failing | The sweep keeps trying (every 6 hours at most), but it no longer leaves the task red in System › Tasks: the alert says it. A red task means new failures. |

### FAQ
**Is a difference lost money?** Not always: many are timing (something Stripe did that the webhook has not recorded yet). That is why each one needs an owner to
look at it.
**Can I delete a difference?** No: it is resolved with its note. The reconciliation and its notes are insert-only.
**What do I do with an orphan hold?** It releases itself in 7 days if nobody charges it; if the order exists, check with the business and Stripe.
**Why is there no «it was charged» button?** Because the server decides with what Stripe says. «Ask Stripe now» makes the same query as the system; if
Stripe does not answer, try again later.
**Can I change a «Choose which counts» decision?** No: it is decided once and stays in the audit log (the database does not allow changing it). If the
refund did not arrive, that refund's alert shows up.
**Can I choose which counts, or refund again, on something of mine?** No. If the money belongs to your account (or one To'Latino merged into yours, or the
order is yours), the alert says so («That money belongs to your account, or one merged with yours: another team member decides it.») and does not offer
those buttons.
**How do I know which was first in «Choose which counts»?** Each option shows its **amount**, **when it went through** (day and time in the alert's
city time zone; if the alert has no city, Eastern time, like the rest of the Super Admin) and its full **Stripe id**, e.g. «$149.00 · Nov 20, 3:14 PM ·
pi_…». They come **in charge order: the first on top**. What Stripe has but cannot be chosen (**another amount**, **did not go through**, **still in
progress**, or a Pro period already charged) is not an option: it appears in the sheet's text, under «Can’t be chosen», with its amount, its date and
why. This is what **the last query** answered; when you decide, the server asks Stripe again and decides with that answer (if something changed, it tells
you and saves nothing). An alert from before Nov 21 (a query without that detail) shows only the ids, as before.
**What if the query always says «not in Stripe» for an old charge?** It is a charge sent before Nov 21, without its own tag: it is not taken as «never
arrived» by itself. Look it up in Stripe by business and date and note it with «I’ll take it».
