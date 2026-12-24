# repartidor2-6 · Pasar un pedido a otro repartidor (plan de una página, 24 dic)

**Comparación (BU).** DoorDash: antes de recoger, el pedido se suelta y se reasigna solo; ya recogido no se reasigna, se llama a soporte. Uber Eats: igual, y el cliente
ve el nombre nuevo de quien lo lleva. Se toma: cambiar libre antes de recoger, con aviso al cliente, y nunca mover de manos por pantalla lo que alguien ya tiene en la mano.
Se cambia: aquí el equipo es del negocio, así que lo resuelve el negocio con su gente (decisión del 24 dic) y la persona nueva confirma que lo recibió.

| # | Regla | Prueba (`repartidor-pase-base`) |
|---|---|---|
| 1 | Antes de recogerlo, el negocio cambia de repartidor cuando quiere; lo saben el cliente, quien lo llevaba y quien lo lleva | 1 |
| 2 | Recogido (lo marcó el repartidor o lo confirmó el negocio), no se asigna de un toque ni se ofrece a todos | 2, 5 |
| 3 | El negocio lo pide: a quién, por qué (de una lista) y dónde se encuentran (sin teléfonos ni enlaces). Una petición a la vez, 30 minutos | 2 |
| 4 | Sigue siendo del primero, que lo puede entregar, hasta que la otra persona toca «Ya lo tengo» | 2, 3 |
| 5 | La confirma solo esa persona, activa, sin sanción, sin otro viaje y con su RAMP si lleva alcohol; se mira al pedirlo y al confirmarlo | 2, 4 |
| 6 | Entregado, cancelado o cambiado por otro lado: la base cierra la petición; a quien esperaba se le avisa una vez | 3, 4 |
| 7 | Nadie lo lleva y ya salió: se le pide a una persona, que confirma cuando lo tiene | 5 |
| 8 | Cada mensaje sigue firmado por quien lo escribió; el lugar se borra al cerrarse; queda en la auditoría con hora y razón | 2, 6 |

**Dinero.** La propina, el efectivo y el pago por entrega son de quien la termina: la cuenta de siempre, por el repartidor del pedido. Nada nuevo cobra ni paga.

**Pantallas.** App del repartidor (Inicio) y el pedido del mercado en el panel: hechas. En un pedido de comida, el mismo bloque (`paseBloques`) entra en `Pedidos.tsx` cuando esté unido K1;
hasta entonces ese panel no deja cambiar lo que ya salió (se puede quitar, como hoy).
