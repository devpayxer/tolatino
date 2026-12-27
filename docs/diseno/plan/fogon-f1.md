# F-1 · Pedir para la próxima apertura (plan de una página)

Sale de `comida-pedidos-con-fecha.md`, parte 1 (KZ). Es un pedido normal para otro día: no es un Fogón y paga la tarifa de siempre (LB).

**Comparado (BU):** Uber Eats y DoorDash (programar para otro día dentro del horario; la tienda lo apaga) y Square Online (cuánto antes se deja de pedir, horas de ese día, tope por hora).
De los dos primeros se toma elegir día y hora sin salir del carrito; de Square, el cierre y los topes.

## Cómo se construye
Un encargo ya resuelve casi todo lo difícil de un pedido para otro día: fecha con la zona del negocio, plazo para contestar, cobro al aceptar, no salir en Cocina antes, cancelar y devolver.
Se reutiliza ese motor con una **clase** propia; no se escribe un segundo.

| Pieza | Qué cambia | Dónde |
|---|---|---|
| Base (1390) | `operation_encargos.clase` (`encargo` de fábrica, o `apertura`), que no cambia nunca. Tabla `apertura_settings`: cuándo (apagado, próxima, 7 o 14 días), cierre, tope por día y por media hora. Interruptor por ciudad `comida.proxima_apertura`. El disparador cuenta el tope de cada clase por separado | `operation_encargos_antes`, `encargos_del_dia` (0543) |
| Motor | `lib/apertura.ts`: días y horas posibles, reservar con candado y plazos. Horas con `horasDeRecogida` y `horasDeEntrega`; la base confirma la hora de pared | patrón: `lib/encargos.ts:99-181` |
| Enviar | `PedidoIn.apertura = { fecha, hora }`. Si el carrito lleva un producto por encargo, manda el encargo, como hoy | `lib/pedir.ts:513-539`, `:546`, `:697-728`, `:749` |
| Estado | «Cerrado hoy» lleva el próximo día en que se puede pedir, si el negocio lo encendió; si no, dice cuándo abre | `lib/pedir.ts:185-231` |
| Inventario | Tabla `operation_apartados`. La base aparta con el producto tomado y devuelve con un disparador al cerrarse el pedido, lo cierre quien lo cierre | `lib/menu.ts:38` (`QUEDAN_SQL`); `lib/pedidos.ts:32` y `cajasVuelven` no cambian |
| Su día | Tarde, minutos de más, «cerrar por hoy» y «sin contestar» del equipo lo tratan como un pedido normal: esos sitios miran la clase | `pedido-tarde-comun.ts:34`, `pedido-minutos.ts:18`, `cerrar-hoy.ts:27`, `admin-pedidos-cierre.ts:35` |
| Después de enviar | Avisos, agenda, cuenta, correo, ayuda y Super Admin dicen «pedido para el sábado», nunca «encargo» | `lib/encargos-ciclo.ts`, `encargos-panel.ts`, `mi-cuenta.ts`, `correo/recibos.ts`, `admin-tx.ts` |

## Reglas
1. **Quién decide:** el servidor, con el reloj de la ciudad del negocio, su horario y los días especiales de ese día. La pantalla solo enseña.
2. **Qué días:** «próxima» es el primer día abierto que todavía recibe pedidos, y solo se ofrece cuando ya no se puede pedir para hoy. Con 7 o 14 días también se elige otro día estando abierto. Hoy sigue por el camino de siempre.
3. **Cierre:** al abrir, 2, 4 o 12 horas antes, o 1, 2 o 3 días antes de la apertura de ese día.
4. **Cobro:** se retiene al enviar y se cobra al aceptar. Nunca se acepta solo (`aceptar-solo.ts` no cambia).
5. **Plazo para contestar:** 24 horas y al menos 10 minutos con el local abierto (`plazo_negocio`, no `PLAZO_HORAS`, que pide 4 horas abierto); nunca después de que empiece la preparación ni de 144 horas desde el envío (lo que aguanta la retención). Una hora sin 10 minutos abiertos para contestar no se ofrece. Vencido, se suelta la tarjeta.
6. **Cancelar:** el cliente, gratis hasta el cierre de ese día o hasta que empiece la preparación, lo que llegue antes. El negocio, siempre, y vuelve todo.
7. **Inventario fijo** (quedan 8): se aparta al enviar y vuelve al cancelar, rechazar o vencer, una sola vez.
8. **Inventario del día** (20 cada día): no toca el de hoy; se cuenta contra el de su fecha, y ese día empieza con lo apartado ya restado.
9. **Pago:** las formas que el negocio ya tiene (`formaDePago`, no el ajuste de encargos). El tope por persona ya cuenta los aceptados hasta su hora, también en efectivo. A domicilio, solo con tarjeta y su propio repartidor, que lo recibe al estar listo, como un encargo. Una pausa es de hoy y no lo cierra; los pedidos en línea apagados, sí.
10. **Fuera:** alcohol. En el plan gratis cuenta en los 10 del mes en que se pide.

## Lista de comprobaciones (cada una es una prueba)
1. Apagado, o ciudad sin interruptor: igual que hoy; y el servidor rechaza a quien mande una fecha.
2. Viernes cerrado y sábado abierto: ofrece el sábado; pasado el cierre, el domingo.
3. Un segundo después del cierre se rechaza, aunque la pantalla siguiera abierta, y no se retiene nada.
4. Cambio de hora, medianoche, horario que la cruza, feriado, temporada y cierre temporal.
5. Dos personas piden el último lugar del día, o de la media hora, a la vez: entra una y a la otra no se le retiene.
6. Dos personas piden la última unidad, fija y del día: entra una.
7. Lo apartado vuelve una sola vez al cancelar, rechazar o vencer, también si el servidor se cae a mitad.
8. El pedido del sábado no baja lo de hoy ni sale en Cocina ni al repartidor antes de su día.
9. Se cobra una vez, al aceptar; si la tarjeta falla al aceptar, no queda aceptado.
10. Sin respuesta: vence y se suelta la tarjeta antes de 144 horas, también con pedidos a 14 días.
11. El total cobrado es el que vio; si cambió un precio, se dice y no se envía.
12. La misma clave enviada dos veces es un solo pedido.
13. Cancelar en el límite: antes, vuelve todo; después, no se puede, y se dijo antes de pagar.
14. El negocio cambia su horario, cierra ese día o lo apaga con pedidos dentro: siguen vivos y se le avisa cuáles son.
15. Negocio oculto, suspendido o cerrado: el mismo final que un encargo.
16. Los encargos de siempre: fechas, tope, textos y cobro sin cambios (sus pruebas pasan sin tocarlas).
17. Un carrito con encargo y platos normales sigue siendo un encargo.
18. Solo quien puede cambiar los ajustes de pedidos ve y guarda este; la agenda, solo «Hoy y pedidos».
19. Alcohol y platos sin tasa: no pasan. Un plato con horario propio solo se ofrece en sus horas de ese día.
20. Quien cocina en casa: antes de aceptar, solo la zona; la dirección no viaja en la respuesta del servidor.

**Revisión del código (una ronda, otro modelo, 26 dic):** 7 hallazgos y ningún cobro doble. Arreglados (1392): la comida hecha que nadie recogió no vuelve a la venta; no se ofrece una hora que el negocio
no alcanza a contestar antes de que se acabe la retención; «Disponible» en el panel resta lo apartado; la madrugada cuenta en el inventario del turno anterior; candados que no se traban; «Volver a pedir».
**Al conectar pantallas:** la página del pedido, cuenta, correo, ayuda, agenda y Super Admin leen la clase y dicen «pedido»; la hora suma los minutos de más; «No me llegó» sale también en estos; avisar al
negocio qué pedidos quedan si cambia su horario.

**Revisión del plan (una ronda, otro modelo, 26 dic):** 10 hallazgos, todos dentro: inventario que no volvía en tres salidas, plazo de encargo que escondía el día siguiente, control de inventario
que se saltaba al reutilizar el encargo, inventario del día sin dónde guardarse, efectivo, tope por clase, tiempos de «tarde», repartidor, dos listas que lo escondían y `answer_from`, que sale de la misma
cuenta que `respond_by`.

**Guardián** `pedidoParaOtroDia`, con su «al revés»: la clase no cambia, el tope lo cuenta la base, la fecha la decide el servidor y nada de esta clase se acepta solo.
**Costo:** 4 a 5 horas y cerca del 10 % de los tokens de una semana (estimación).
