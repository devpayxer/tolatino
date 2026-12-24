# C-11a · Fila de hoy y tarjeta en garantía (plan de una página, 24 dic)

Lo ya construido de C-11a: cancelar o mover una mesa confirmada, «Sí fuimos», escribirle al cliente, el plazo con el local abierto y ver
quién espera que se libere una mesa (S12). Faltan dos piezas, en este orden.

## 1 · Fila de hoy (quien quiere mesa ahora, sin reservación)
**Comparación (BU).** Yelp Waitlist: el cliente ve la espera, se anota desde el teléfono, sigue su lugar y recibe un aviso cuando su mesa está lista. OpenTable: los
que se anotan en línea y los que llegan a la puerta salen en una sola lista; el local decide cuándo se ofrece y la pausa rápido; avisa «mesa lista» desde la fila.
Se toma todo eso. No se toma: plano del salón ni caja conectada (no los tenemos).

| # | Regla | Prueba |
|---|---|---|
| 1 | La fila es de Pro y nace apagada; el restaurante la enciende y la pausa hasta que él quiera. Con el local cerrado no se ofrece | apagada, pausada, cerrado, sin Pro |
| 2 | Una sola lista por orden de llegada: los de la app y los que el local anota en la puerta (solo un nombre y cuántos son, sin teléfono) | mezcla de los dos |
| 3 | El cliente ve cuántos grupos hay delante y una espera aproximada, que sale de lo que el local dijo que tarda cada grupo. Se dice «aproximada», nunca una hora fija | 0, 1 y 8 delante |
| 4 | Una fila viva por persona a la vez, y el tope por persona de siempre | dos restaurantes; la segunda vez en el mismo |
| 5 | «Su mesa está lista» avisa una vez y le da 10 minutos; el cliente contesta «Voy» o «Ya no». Si no llega, el local lo quita con un toque: no cuenta como «no llegó» | contesta, no contesta, dos toques a la vez |
| 6 | Al cerrar el local, lo que quede en la fila se cierra solo y se le dice a cada quien | cierre pasada la medianoche |
| 7 | El local ve nombre e inicial de quien está en su fila, solo mientras está viva. El nombre anotado en la puerta se borra a las 24 horas | otro negocio; al día siguiente |
| 8 | Super Admin: apagarla a un negocio con su motivo, y ver cuántos se anotan, se sientan y se van | las tres puntas |

To'Latino pausa la fila junto con Reservaciones (un solo interruptor). También sale de la fila quien lleva 12 horas en ella y la cuenta que ya no está activa.
Archivos: una tabla nueva, `lib/fila-hoy.ts`, un bloque en Hoy y en Reservaciones, la tarjeta en la ficha, el barrido, la ayuda ES/EN. No toca dinero.
Costo estimado: 3 días y 6 % de los tokens de la semana.

## 2 · Tarjeta en garantía (EA, pregunta 4)
**Comparación (BU).** OpenTable: el restaurante pone el monto y desde cuántas personas la pide; no se cobra al reservar. Resy: la reservación con cargo por cancelar pide
tarjeta, y el restaurante puede perdonar el cargo. Se toma eso. Nuestro añadido: tope de $25 por persona, y «Sí fuimos» frena el cobro.

| # | Regla | Prueba |
|---|---|---|
| 1 | Construida y apagada en To'Latino hasta que la revise el abogado; después, cada restaurante la activa. Mientras tanto nadie la ve | apagada en las tres puntas |
| 2 | Hasta $25 por persona, desde el tamaño de grupo que diga el restaurante. El monto exacto y hasta cuándo se cancela gratis se leen antes de poner la tarjeta y se guardan con la reservación | cambiar el ajuste no cambia las ya hechas |
| 3 | Al reservar no se cobra ni se retiene nada: se guarda la tarjeta | $0 en la pasarela |
| 4 | Se cobra solo por no llegar o por cancelar tarde, nunca al momento: el cliente recibe el aviso con el importe y tiene 48 horas para decir «Sí fuimos». Sin respuesta, vale lo que dijo el negocio. Si contesta, no se cobra y lo mira el equipo | los tres caminos; dos toques; el barrido dos veces |
| 5 | Si cancela el restaurante, si cambió la hora él o si la solicitud nunca se confirmó, no se cobra nunca | uno por caso |
| 6 | El restaurante puede perdonarlo antes de que se cobre; ya cobrado, lo devuelve entero | antes y después |
| 7 | Una sola función decide si toca y cuánto; un cobro por reservación, con su llave | la misma llave dos veces |
| 8 | Si la tarjeta no pasa, no se insiste más de una vez ni se le cierra la cuenta: se le dice al restaurante que no se pudo cobrar | tarjeta rechazada |

Nace con guardián y «al revés», y la revisan dos miradas (permisos y datos; dinero y carreras). Costo estimado: 4 días y 8 % de los tokens de la semana.

**Cómo quedó (24 dic, migración 1281, `apps/web/lib/mesa-garantia.ts`).** La base decide si se debe, en la misma transacción que cambia la reservación; la app solo lee su estado.
- «No llegaron» cuenta si se marca en las 48 horas siguientes a la reservación. Las 48 horas del cliente corren desde que su aviso salió: sin aviso no hay cobro.
- El cliente también puede decir «No estoy de acuerdo» si canceló tarde. Lo decide el equipo en Transacciones, con motivo; a los 7 días sin decidir queda sin cargo.
- Cancelar con cargo pide el monto que el cliente leyó. El Compa no lo hace por él: lo manda a su reservación.
- Si el banco pide verificar al cliente, cuenta como un no. Si To'Latino apaga la garantía, lo pendiente se suelta.
- Cambiar la reservación nunca sube el monto. Pasar a un grupo que pide garantía desde una mesa que no la tiene se hace con una reservación nueva.
- Antes de encenderla: el visto bueno del abogado. To'Latino no cobra comisión por ella, así que hoy el costo de Stripe de ese cobro lo paga To'Latino.
