# Comida, parte 2: tres piezas, una página cada una

27 dic · Orden KZ. C-7c, construido y probado (27 dic), apagado de fábrica; C-10, plan y dibujos; C-9, plan y dibujos. El orden es C-7c, C-10 y C-9. Migraciones 1431 a 1459.
Los costos salen de `comida-completa.md`. **Decidido**: ya está en sus reglas o en las de encargos. **Técnica**: cómo se protege el dinero. **Propuesta**: sale de aplicar una regla que ya existe; se construye así salvo aviso. **Por decidir**: lleva la recomendación y espera al fundador.

## C-7c · Pastel a la medida

**Qué es.** El cliente cuenta su idea (porciones, sabor, relleno, foto, fecha). El negocio pone un precio. El cliente lo aprueba y paga. Desde ahí es un encargo normal.

**Comparado (BU).** *Etsy*: el pedido a la medida se contesta con un precio que solo ve quien lo pidió, y se compra desde ahí. *Square*: el estimado se acepta en línea y, en su plan de pago, se paga al aceptarlo.
De Etsy se toma pedir y contestar en un solo lugar; de Square, un único botón que aprueba y paga. No se toma el mensaje suelto como formulario: aquí se pregunta lo justo.

**Se reutiliza.** Encargos: fecha, horas, anticipación, cupo por día, hasta cuándo se cancela, agenda, avisos y devoluciones. La foto privada. El enlace de pago y sus pruebas (pedido a mano del Fogón). El chat del pedido.
**Falta.** El estado «pidiendo precio» antes de que haya dinero, el precio con su vigencia, porciones con mínimo y máximo, hasta 3 fotos, «Precio desde» en la carta de comida, la lista del panel y su espejo en Super Admin.
**Cómo.** Tablas propias para lo pedido y cada precio (1431; motor en `lib/medida.ts`). El pedido pagado es un encargo como los demás (clase `encargo`, no una clase nueva): hereda su agenda, su cancelación y sus barridos. El pedido con dinero nace al pagar, así ningún cálculo de ventas ve una pregunta. No se usa el motor de solicitudes de Hogar: es de visitas y manda a varios negocios.

| Regla | Caso | Qué pasa | Estado |
|---|---|---|---|
| M1 | Pide precio | No paga nada ni aparta la fecha | decidido |
| M2 | Aprueba | Tarjeta, todo en ese momento; 10 % de comisión y el cargo de servicio de siempre | decidido |
| M3 | Precio en el pago | Lo pone el servidor, desde el último precio vigente; uno viejo no se puede pagar | técnica |
| M4 | Dos toques en «Pagar» | Un solo cobro | técnica |
| M5 | El día se llenó mientras pensaba | No se cobra; escoge otra fecha y el precio sigue | propuesta |
| M6 | Cancela antes del corte | Todo de vuelta. El corte son los días de anticipación del pastel | decidido |
| M7 | Cancela después del corte | No se devuelve; se dijo antes de pagar | decidido |
| M8 | Cancela el negocio | Todo de vuelta, siempre | decidido |
| M9 | El negocio no contesta | Se cierra solo a las 24 horas y se avisa. Como los demás plazos (0596): con un mínimo de horas con el local abierto, así que un pedido de sábado por la noche puede esperar al lunes | decidido |
| M10 | Teléfono o enlace en la idea o el precio | No se deja mandar, como en los encargos | decidido |
| M11 | Alergias | Se le muestran en rojo al negocio; la app nunca promete «sin» nada | propuesta |
| M12 | Cocina de casa sin su permiso al día | No recibe pedidos de precio | decidido |
| M13 | Cuánto vale el precio | 3 días, y nunca después del corte | decidido |
| M14 | A cuántos negocios se pide | A uno, desde su página. Para comparar, lo pide en otro | decidido |
| M15 | Cuándo cuenta para el tope del plan gratis | Al pagar, no al preguntar | decidido |
| M16 | Cambiar el precio ya pagado | No se puede; si cambia mucho, se cancela y se pide otro | decidido |

**Ajustes al construir** (ya en los dibujos):
- «Te responde en menos de 24 horas» pasa a: si no responde en 24 horas, se cierra solo y no pagas nada.
- El ejemplo del precio no dice «sin nueces». Con una alergia marcada sale antes de aprobar el texto de alergias que la app ya usa al pagar (`AlergiaPedido`): «Ninguna cocina puede garantizar cero contacto con un alérgeno…». Si el negocio no atiende alergias por la app, no salen las opciones y se le pide llamar.
- Recoger o a domicilio: lo mismo que un encargo. A domicilio solo si el negocio entrega con su propio repartidor.
- Dónde se cambia cada una sin rehacer: M13 `medida_precio_dias` y M9 `medida_responder_h`, topes por persona `medida_abiertas_max` y `medida_dia_max` (Configuración); M14 `pedirPrecio`; M15 el tope que mira `pagarMedida`; M16 `medida_precios_antes`.
- Para recoger uno pagado hace falta su código o su identificación, como en una venta con fecha.
- Recomendado, construido (27 dic): un tope de 15 pedidos de precio al día por persona, ajustable (`medida_dia_max`).
- Recomendado, construido (27 dic): en los ajustes del negocio, además de lo dibujado, el nombre, el nombre en inglés, qué es para el impuesto, «Se puede pedir» y quitar el pastel.
- Recomendado, construido (27 dic): los pasteles salen en la página del negocio aunque todavía no tenga menú.
- Dibujados después: esperando el precio, precio vencido, «no puedo hacerlo» (los dos lados) y Super Admin.

**Costo.** 5 a 6 horas (un día) y 12 % de los tokens de la semana. **Dibujos:** hechos, 13 pantallas (`/diseno-fogon`, las que empiezan por `pastel-`).

## C-10 · Comida por semana

**Qué es.** La cocina publica el menú de la semana. El cliente se apunta a 3, 5 o 7 días, escoge sus platos y se renueva cada semana. Se cobra en el corte, nunca el mes por adelantado.

**Comparado (BU).** *CookUnity*: saltar o cambiar platos hasta el corte, y pausar varias semanas. *HelloFresh*: se salta desde la entrega de cada semana, la saltada queda marcada, y el corte es un día y hora fijos.
Se toma el calendario de semanas y el corte siempre a la vista. No se toma lo que más queja les da: el cobro que sorprende. Aquí se avisa antes.

**Se reutiliza.** Planes de Hogar: tarjeta guardada, términos firmados, reintentos y cierre. Del Fogón: el menú con cantidades, el corte, «Qué cocinar», «Quién recoge» y lo que recibe el negocio.
**Falta.** El cobro por semana (los planes de Hogar cobran por mes o por visita), el menú que cambia cada semana, saltar y pausar, la semana que salta el negocio y sus pantallas.
**Cómo.** El plan es un dato; cada semana cobrada crea su pedido, con la misma llave para no cobrar dos veces. El barrido del corte va por ciudad y hora local.

| Regla | Caso | Qué pasa | Estado |
|---|---|---|---|
| W1 | Llega el corte | Se cobra solo esa semana | decidido |
| W2 | Salta o pausa antes del corte | Gratis | decidido |
| W3 | Salta después del corte | Esa semana se cobra y se entrega | decidido |
| W4 | El negocio salta una semana | No se cobra a nadie | decidido |
| W5 | El negocio cierra después de cobrar | Esa semana se devuelve entera | decidido |
| W6 | No recogió | No se devuelve; se dice al apuntarse | decidido |
| W7 | Cambia el precio o el plan | Solo si el cliente lo acepta; si no, sigue igual o se termina | decidido |
| W8 | La tarjeta no pasa | Se reintenta; si no, la semana se salta sola | decidido |
| W9 | Terminar | Un toque, sin llamar a nadie | propuesta |
| W10 | Tope del plan gratis | Un cliente apuntado cuenta como un pedido al mes | decidido |
| W11 | El barrido corre dos veces | Un solo cobro por semana y cliente | técnica |
| W12 | No escogió platos | Va el menú que puso la cocina, respetando sus alergias. Si un plato choca, no se cobra hasta que escoja | decidido (LM) |
| W13 | Aviso antes de cobrar | 24 horas antes del corte, con el monto y «Saltar» | decidido (LM) |
| W14 | Dos semanas seguidas sin poder cobrar | El plan queda en pausa y se avisa a los dos | decidido (LM) |
| W15 | Cuánto dura una pausa | Hasta 8 semanas; después pregunta si sigue, no cobra sola | decidido (LM) |

**Propuestas nuevas de los dibujos** (con W12 a W15 en su recomendada):
- W1: al apuntarse no se paga; el primer cobro también es en el corte, y se pide aceptar el cobro de cada semana.
- W7: el negocio escoge, en sus ajustes, si quien no acepta el precio nuevo sigue con el de antes o termina.
- W8: se prueba otra vez a las 8:00 AM del día siguiente; si no pasa, la semana se salta.
- W15: al terminar cualquier pausa se pregunta si sigue; sin respuesta no se cobra.
- W16: la cocina contesta la alergia de cada persona, una vez por lo que está escrito; si cambia, contesta otra vez. Publicar el menú no cuenta. Sin su sí antes del corte, o con un no, esa semana no se cobra, se avisa y no cuenta como fallo de W14. El pedido copia quién contestó y a qué hora. Un «sí» después del corte vale para las que siguen: esa semana tampoco se cobra. Con la cuenta suspendida tampoco: la persona no puede entrar a saltarla. El Super Admin ve «La cocina no la preparó», igual que en cualquier otra semana sin cocinar: no sabe que hay una alergia. Tampoco lo dicen el registro de avisos ni la auditoría.
- W13 y W16 juntas: el aviso sale 24 horas antes. A quien le falta la respuesta se le dice el monto y que solo se cobra si la cocina puede; así un sí tardío no acorta las 24 horas.
- La cocina pone cuántas personas toma por semana. Solo para recoger, un día a la semana.

**La base, hecha (1432), apagada y sin pantallas.** Los planes, las semanas con su menú, quién se apuntó y la semana de cada persona, que es lo único que se cobra.
- Una por persona y semana, con una clave que no cambia: el barrido puede correr dos veces, o morir a la mitad, y sale un solo cobro (W11).
- Después del corte nada se salta ni cambia de precio. Antes, saltar, pausar o terminar lo quita del cobro (W2, W3, W4, W9).
- El precio, los días y la tarjeta solo los cambia la persona (W7).
- Mientras W12 no se decida, a quien no escogió todos sus platos no se le cobra.
- Prueba: `pruebas/e2e/semana-base.cjs`. Guardián: `semanaUnSoloCobro`, con su «al revés».

**Falta al conectar:** el cobro con la tarjeta guardada (el mismo camino de los planes de Hogar), el pedido de cada semana, los reintentos (W8), la devolución si cancela el negocio (W5), los avisos, el Super Admin, y frenar lo apuntado cuando se borra una cuenta, se unen dos o se detiene un negocio.

**Costo.** 8 a 10 horas (dos días) y 20 % de los tokens de la semana. Es la que más dinero toca: revisión de dos miradas. **Dibujos:** hechos, 24 pantallas (`/diseno-fogon`, las que empiezan por `semana-`).

## C-9 · Camión y ambulante

**Qué es.** El camión publica las paradas de su semana. Al llegar toca «Estoy aquí»: su punto sale en el mapa y se avisa a quienes lo siguen. Se pide para recoger en esa parada.

**Comparado (BU).** *StreetFoodFinder*: el mapa de los que están cerca y las paradas del resto de la semana. *Roaming Hunger*: la página del camión con su calendario. Contratarlo para un evento queda para C-8a.
Se toma la semana en una lista corta y el mapa. Lo que se agrega: pedir en esa parada y qué pasa si el camión no llega.

**Se reutiliza.** Seguir un negocio, los avisos, el mapa, pedir para otro día (F-1: horas, cupo, corte y agenda) y las devoluciones de una venta que se cancela.
**Falta.** Las paradas (lugar, día y horas), «Estoy aquí», el punto del día en la ficha y en el mapa, y el pedido atado a una parada. Hoy un negocio tiene una sola dirección: es lo delicado, porque impuesto, recogida y distancia salen de ella.
**Cómo.** Tabla de paradas con punto e índice GIST y su ciudad. El pedido guarda la parada con la que se hizo; si la parada cambia, el pedido no cambia en silencio.
**Impuesto y zona.** El impuesto de un pedido sale del punto de la parada, no de la dirección del negocio. Qué ciudad o zona vecina vale sale de los datos de cada ciudad, nunca escrito a mano: es para todo EE. UU.

| Regla | Caso | Qué pasa | Estado |
|---|---|---|---|
| T1 | Ordenar | Solo para recoger, en una parada publicada | decidido |
| T2 | No llega | Se avisa a quien pidió y cancela gratis | decidido |
| T3 | Cambia de lugar con pedidos dentro | Se avisa; quien pidió acepta o cancela gratis | propuesta |
| T4 | Cancela la parada | Todo de vuelta | propuesta |
| T5 | Dónde está ahora | Es público solo mientras está en la parada; nunca se guarda su recorrido | propuesta |
| T6 | Parada fuera de la ciudad | No se deja publicar | propuesta |
| T7 | Permiso de alimentos móvil | Sin él al día no se publica ninguna parada | propuesta |
| T8 | Cuándo se dice que no llegó | 30 minutos después de la hora sin «Estoy aquí»: primero se le pregunta al negocio, luego se avisa al cliente | decidido (LM) |
| T9 | Terminó la parada y nunca llegó | Se devuelve todo solo, sin que el cliente lo pida | decidido (LM) |
| T10 | Avisos a seguidores | Uno por camión al día, aunque haga tres paradas | decidido (LM) |
| T11 | Quién toca «Estoy aquí» | El dueño y quien del equipo maneja pedidos | decidido (LM) |

**Propuestas nuevas de los dibujos.**
- T8: a los 30 minutos se le pregunta al negocio; si en 10 más no responde, se avisa a quien pidió.
- T3: el cliente contesta el cambio de lugar hasta la hora de la parada, y nunca con menos de 30 minutos. Mientras contesta, su pedido sigue guardado y no cuenta como no recogido. Si no responde, todo de vuelta.
- T12: «Me voy» con pedidos sin recoger. Antes de cerrar enseña cuántos faltan y deja quedarse. Si se va antes de la hora publicada, se devuelve completo a quien todavía no le toca y a quien lleva menos de 30 minutos tarde (30 minutos de gracia desde la hora de cada quien); pasada la gracia vale la regla de «no lo recogió». Con su propio interruptor (`comida.camion_irse`), apagado; pide «Cobros» y confirmar a cuántos se les devuelve.
- «Voy tarde» avisa enseguida a quien pidió, que puede cancelar gratis.
- La parada deja de recibir pedidos 30 minutos antes de terminar, y cada 15 minutos hay un tope de pedidos.
- Una parada se puede repetir cada semana; se publica sola mientras el permiso esté al día.

**Costo.** 5 a 7 horas (un día) y 13 % de los tokens de la semana.

## Lo que hay que saber antes de construir
- Las tres nacen apagadas, con su interruptor por ciudad, y cada una trae Super Admin, ayuda ES/EN y avisos.
- Total: 18 a 23 horas y 45 % de una semana de tokens. Con lo que queda hasta el 30 dic no caben las tres.
- C-9 ya tiene sus dibujos (27 dic): 29 pantallas en `/diseno-fogon?p=camion-…`, con T8 a T11 como están recomendadas. Sin conectar.
