# Comida, parte 3: catering y camión, chef y barra sin alcohol, y el QR de la mesa

30 dic · Orden MH (lista cerrada de KZ). C-8a, C-8b y C-11b. Migraciones 1480 a 1499. Todo nace apagado, por ciudad: `comida.catering`, `comida.chef`, `comida.barra`, `comida.camion_evento`, `comida.mesa_qr`.
**Decidido**: ya está en DECISIONES o en `comida-completa.md`. **Técnica**: cómo se protege el dinero. **Propuesta**: aplica una regla que ya existe. **Por decidir**: lleva la recomendación, se construye así (se cambia sin rehacer) y espera al fundador.

## Lo que ya existe y lo que no (rutas desde `apps/web/`; migraciones en `packages/db/migrations/`)
| Pieza | Dónde | Se usa |
|---|---|---|
| Evento en el local: propuesta con versiones, aceptar, cambios, cancelar | `lib/evento-privado.ts:271, 399, 465, 559`; `0114:89`, su cuerpo vigente `0788:19` | **La base de C-8a y C-8b.** Mismo tipo de operación (`private_event`), con su clase en una tabla al lado: así ya la conocen Mi cuenta, Ayuda, Transacciones, exportar y unir cuentas |
| Pagar en dos partes | plan de pagos, `lib/layaway.ts:165-239`; `payments` ya admite `balance` y `tip` (`0051:86`) | El molde del resto |
| Cobrar solo, con la tarjeta guardada | `lib/cobro-fuera.ts:58, 217`; `0202:25`; `lib/semana-cobro.ts:225` | El resto en su fecha y el chef de cada semana |
| Enlace de pago del pedido a mano | `lib/fogon-enlace.ts:18-94`, `1404` | El patrón del código de la mesa (se guarda solo su huella) |
| Unidades del menú: por persona, por hora, bandeja | `lib/unidad-venta.ts`, `0574` | La lista de precios sale del menú; se añade «para cuántos alcanza» |
| Reservas, garantía y fila | `lib/reservas.ts`, `lib/mesa-garantia.ts`, `lib/fila-hoy.ts:22` | El permiso, «solo Pro» y el panel como molde |
| Dibujar e imprimir un QR | `lib/qr/matriz.ts:8`, `lib/crecimiento/volante.ts:33` | Sí |

**No existe, aunque el plan de EA contaba con ello:** el presupuesto formal de Hogar (H-4a), los planes de cada semana (H-5), las mesas con número y la cuenta abierta. Se construye aquí lo justo para Comida.

## Comparado (BU)
- **ezCater** (catering): cada restaurante pone su política de cancelar y se ve en su menú; se cambia en línea hasta un día antes. Se toma: el plazo del negocio siempre a la vista, y cambiar uno mismo hasta ese plazo.
- **Toast, Catering & Events**: el depósito y el resto viven en una sola cuenta; el resto se paga en línea o con la tarjeta guardada. Se toman las dos formas. No se toma la factura aparte por correo.
- **Thumbtack** (chef): se dice cuántos invitados, la fecha y el código postal, y se comparan precios. Se toman las preguntas; no el mandar a varios a la vez (ver C14).
- **Toast y Square** (mesa): en Toast cada quien se suma a la misma cuenta con el QR, se pide por rondas y se paga desde el teléfono; Square junta lo de una mesa y ata cada código a su mesa. Se toma todo eso.
Leído en resultados de búsqueda de sus páginas de ayuda, no recorrido: [ezCater](https://ezcater.com/company/faqs) · [Toast depósitos](https://support.toasttab.com/en/article/Catering-and-Events-Deposits) · [Toast tarjeta guardada](https://support.toasttab.com/en/article/Charge-Guests-Using-a-Saved-Card) · [Thumbtack](https://www.thumbtack.com/fl/orlando/home-chefs) · [Toast mesa](https://support.toasttab.com/en/article/Mobile-Order-and-Pay-Overview) · [Square](https://squareup.com/ca/en/online-ordering/qr-code-ordering).

## C-8a y C-8b · Catering, camión, chef y barra
La persona cuenta su evento. El negocio manda una propuesta. La acepta con el depósito. El resto se cobra en la app antes de cocinar.

| # | Caso | Qué pasa | Estado |
|---|---|---|---|
| C1 | Pedir | Gratis; no aparta la fecha | decidido |
| C2 | Comisión | 10 % de cada pago en la app, sin cargo al cliente. La propina no paga comisión | decidido (EA 6) |
| C3 | Precio | Lo calcula la base desde las líneas; se acepta la última versión vigente; otro monto no se puede pagar | técnica |
| C4 | Depósito | Lo pone el negocio, de 10 a 50 %; 25 % de fábrica | propuesta (como el evento en el local) |
| C5 | Plazo del negocio | Un solo plazo, de 1 a 14 días antes (3 de fábrica): hasta ahí se cancela gratis y se cambia, y ahí se cobra el resto | propuesta |
| C6 | El resto | Se cobra solo, con la tarjeta del depósito, al llegar el plazo. Se avisa 24 horas antes con el monto. También se puede pagar antes, a mano | propuesta |
| C7 | La tarjeta no pasa | Se avisa y se prueba otra vez; hay 24 horas para pagar con otra. Si no, se cancela con la regla del negocio: el depósito se queda | decidido el caso; 24 horas, **por decidir** |
| C8 | Se acepta cuando el plazo ya pasó o faltan menos de 24 horas | Se paga todo al aceptar, y se dice antes. Lo que se arriesga sigue siendo solo el depósito | propuesta |
| C9 | Cancela el cliente después del plazo | Pierde el depósito; el resto, si ya se pagó, vuelve entero | decidido |
| C10 | Cancela el negocio, o deja de dar servicio | Vuelve todo, siempre | decidido |
| C11 | Cambian los invitados | Hasta el plazo, con una propuesta nueva que el cliente acepta; el depósito no se mueve. Después paga lo acordado | decidido |
| C12 | El resto ya se pagó a mano y todavía hay plazo | No se cambia: se cancela gratis y se pide otra | **por decidir** (recomendada) |
| C13 | Bandejas que no alcanzan | Se avisa a los dos con la cuenta de «para cuántos alcanza»; no bloquea | decidido |
| C14 | A cuántos se pide | A uno a la vez, desde su página, como el pastel (LL); hasta 3 abiertas por persona | **por decidir** (recomendada) |
| C15 | Cuánto espera | El negocio contesta en 24 horas, con un mínimo de horas abierto. La propuesta vale 5 días, nunca más allá del evento | **por decidir** los 5 días |
| C16 | Dirección del evento | Antes de pagar, el negocio ve la zona y las millas; la exacta, al pagar el depósito. Se cierra al terminar | decidido lo de cerrar; lo demás, propuesta |
| C17 | Permiso | Catering y chef, licencia de alimentos; camión, la suya; sin ella no se ofrece | decidido (DH) |
| C18 | Alcohol | Nada: ni barra, ni bartender, ni una línea de propuesta con alcohol | decidido |
| C19 | Quién va (chef y barra) | Nombre y foto antes del evento, y «No me siento seguro» para los dos | decidido |
| C20 | Propina | Opcional, al terminar y hasta 7 días después; entera para el negocio | decidido; 7 días, propuesta |
| C21 | Plan gratis | Cuenta como un pedido del mes **al pedir**, igual que el evento en el local (S-43). El plan decía «al pagar el depósito», pero eso (LL) se decidió para el pastel | construido así; **por decidir** si se pasa al depósito |
| C22 | Impuesto | La tasa de comida preparada donde es el evento, sobre toda la propuesta. Si no hay tasa cargada, no se propone | propuesta; al contador |
| C23 | Camión para un evento | Igual, con horas y mínimo de personas. Ese día y hora no puede tener una parada publicada | propuesta |
| C24 | Chef cada semana | Precio por visita, sin depósito. Cada visita se cobra en su plazo, con aviso 24 horas antes; saltar es gratis hasta ahí. Dos cobros seguidos que no pasan lo ponen en pausa. Cancelar tarde una visita ya cobrada pierde solo el porcentaje de depósito del negocio | propuesta (reglas LM); lo que se pierde, **por decidir** |

**Los 15 «se cotiza»:** van 12, **todavía apagados**: sin pantallas no llevarían a ningún sitio; se encienden con ellas. Las 3 barras con alcohol (cócteles, micheladas y coquito) siguen apagadas. De los 12, el pastel de boda y el de figura van por «Pastel a la medida», que ya existe; los otros 10, por aquí.

## C-11b · El QR de la mesa
Se escanea, se ve la carta sin cuenta, se pide por rondas y se paga desde el teléfono. Solo Pro.

| # | Caso | Qué pasa | Estado |
|---|---|---|---|
| Q1 | Comisión | 5 %, mínimo $1.00 **por cuenta**, no por ronda ni por persona; sin cargo al cliente | decidido (EA 5) |
| Q2 | Pedir | Hace falta entrar con el teléfono; ver la carta, no | propuesta |
| Q3 | Cuándo se paga | Al final, una cuenta abierta por mesa, como en Toast. La tarjeta se guarda al mandar la primera ronda, con aviso claro; en efectivo se pide con el mesero | decidido (ND) |
| Q4 | Pagar entre varios | Todo, lo mío, o partes iguales. Nunca se cobra más que la cuenta, aunque dos paguen a la vez | técnica |
| Q5 | Cancelar | Solo lo que la cocina no ha empezado | decidido |
| Q6 | Se fue sin pagar | La app no cobra sola. El negocio puede tocar «Cobrar a su tarjeta»: a cada quien, solo lo que pidió, sin propina y con recibo (ND). Si no pasa o no lo hace: El negocio la cierra como «se fue sin pagar» o «pagó en persona»; a las 6 horas sin movimiento queda «sin pagar» sola, para que la mesa de ayer no se junte con la de hoy. Quien pidió y no pagó lo suyo no pide otra vez en ese negocio hasta que pague tarde, pague en persona o el equipo la perdone | decidido (ND); el motor aún tiene la regla de antes |
| Q11 | Una ronda que nadie acepta | A los 15 minutos se cierra, se avisa y el inventario vuelve | propuesta |
| Q12 | Quitar un plato | Solo el negocio, con motivo, y nunca por debajo de lo ya pagado, ni en la cuenta ni por la persona que lo pidió: eso se devuelve | propuesta |
| Q13 | Un resto de menos de $0.50 | No se deja: con tarjeta no se puede cobrar; va en ese pago | técnica |
| Q7 | Alguien pide desde su casa con una foto del QR | La primera ronda la acepta el personal. El código se cambia en un toque y el viejo deja de valer | propuesta |
| Q8 | Propina | Opcional, al pagar; entera para el negocio, sin comisión. Nunca obligatoria | decidido; lo obligatorio, al contador |
| Q9 | Alcohol, combos | No se piden desde la mesa | decidido / no existe aún |
| Q10 | El negocio cierra o apaga la función con cuentas abiertas | No entran más; las abiertas se terminan y se pagan | decidido (DE) |

## Casos límite (cada uno es una prueba)
1. Dos toques o dos teléfonos en «Aceptar y pagar»: un depósito. 2. El barrido del resto corre dos veces o muere a la mitad: un cobro. 3. Cancelar justo cuando entra el cobro: vuelve lo que toca, una sola vez. 4. Llega una propuesta nueva mientras se acepta la vieja: no se cobra.
5. Baja de invitados que deja el total por debajo del depósito: no se deja. 6. Tarjeta borrada antes del plazo. 7. Medianoche, cambio de hora y evento en otra zona horaria. 8. Permiso vencido, negocio suspendido o ciudad apagada con eventos aceptados: se terminan o vuelve todo.
9. Unir o borrar una cuenta con un resto por pagar. 10. Otro negocio, o el equipo sin permiso, no ve la dirección. 11. Dos pagan la misma mesa a la vez: suma exacta. 12. El mínimo de $1.00 se cobra una vez, aunque paguen cuatro. 13. Un plato se agota entre el carrito y la ronda.
14. Devolver una parte de una cuenta pagada entre varios: a cada uno, hasta lo suyo.

## Pantallas que faltan, con lo que enseña cada una
**Cliente**
1. Pedir una propuesta (una sola para catering, chef, barra y camión): qué busca, fecha y hora, personas, dirección, bandeja, buffet o servicio en la mesa, platos del menú, alergias, presupuesto, nota, plazo y política del negocio.
2. Lista de precios en la página del negocio: plato, precio por persona, bandeja u hora, para cuántos alcanza, mínimo de personas, días de anticipación.
3. Mi solicitud, esperando: lo pedido, hasta cuándo contestan, cambiar o retirar.
4. La propuesta: líneas, qué incluye, subtotal, impuesto, total, depósito de hoy, resto y su fecha, hasta cuándo se cancela gratis, hasta cuándo vale; aceptar, pedir un cambio, no gracias.
5. Pagar el depósito, o todo si falta poco: monto, tarjeta, permiso para cobrar el resto en su fecha.
6. Evento confirmado: fecha, lugar, pagado, resto y cuándo se cobra, pagar ahora, cambiar tarjeta, quién va con nombre y foto, mensajes, cambiar, cancelar.
7. El cobro del resto no pasó: monto, hora límite, otra tarjeta, qué pasa si no.
8. Cambio propuesto: antes y después de personas, total y resto; aceptar o seguir igual.
9. Cancelar: qué vuelve y qué se queda, en dólares, antes de confirmar.
10. Terminado, cancelado o vencido: qué pasó con el dinero, propina, reseña, ayuda, «No me siento seguro».
11. Chef cada semana: día, precio por visita, próximas visitas con su cobro, saltar, pausar, terminar, tarjeta.
12. Mesa, la carta: negocio, número de mesa, secciones, platos, agotados, entrar para pedir.
13. Mesa, mi ronda: platos, opciones, notas, alergia, mandar a la cocina.
14. Mesa, la cuenta: rondas con su estado y quién pidió, subtotal, impuesto, lo pagado y lo que falta.
15. Mesa, pagar: todo, lo mío o partes iguales, propina, tarjeta, total.
16. Mesa, pagado: recibo, lo que falta por pagar de los demás, reseña.
17. Mesa, no se puede: código viejo, cerrado, función apagada o cuenta en revisión; siempre con «ver la carta».

**Negocio**
18. Ajustes de catering, chef, barra y camión: encendido, mínimo y máximo de personas, anticipación, depósito, plazo, hasta cuántas millas va, permiso.
19. Para cuántos alcanza cada plato, y cuáles se ofrecen.
20. Solicitudes: las que esperan respuesta con su reloj, propuestas mandadas, próximos eventos.
21. Una solicitud: lo pedido, zona y millas, alergias en rojo; mandar propuesta, otra fecha, no puedo.
22. Hacer la propuesta: líneas con cantidad y precio, qué incluye, total, depósito, resto, lo que recibe tras la comisión, aviso si no alcanza.
23. Evento confirmado: dirección, depósito y resto con su estado, quién va, responder un cambio, cancelar con motivo y lo que se devuelve.
24. Chef cada semana: clientes, próximas visitas, saltar una.
25. Mesas y sus códigos: nombre, activa, imprimir, cambiar el código.
26. Mesas ahora: mesa, personas, tiempo abierta, rondas por aceptar, total, lo que falta.
27. La cuenta de una mesa: rondas y su paso, quitar un plato, pagó en persona, se fue sin pagar, devolver.

**Super Admin**
28. Eventos de catering, chef, barra y camión: número, negocio, fecha, estado, depósito, resto; pausar por negocio, devolver, cerrar con motivo. Sin dirección ni alergias.
29. Chef cada semana: estado y último cobro, pausar.
30. Mesas: cuentas abiertas y sin pagar, por negocio; pausar, cerrar con motivo.
31. Interruptores por ciudad, plazos y comisiones: en Sistema, Configuración y Planes, que ya existen (solo filas nuevas).

## Cómo y en qué orden
| Pieza | Qué | Migración |
|---|---|---|
| 1 | Base de catering: clase, ajustes, dirección con su permiso, tasa, propuesta y plazos | 1480 y 1481 |
| 2 | Motor: pedir, proponer, aceptar, resto, cambios, cancelar, propina, avisos y barrido | 1481 |
| 3 | Chef, barra y camión: quién va, visitas de cada semana, los 12 sugeridos | 1485 |
| 4 | Espejo en el Super Admin, exportar, unir cuentas, ayuda ES/EN | – |
| 5 | Mesa con QR: cobra con la tarjeta guardada (`lib/cobro-fuera.ts`), sin tocar el cobro común. Cada pago es un recibo propio (`MQ-`) de quien pagó | 1490 a 1492 |
| 6 | Conectar pantallas, sobre la de pagar nueva, con el OK del fundador | – |

Dinero, permisos y datos nacen con su guardián y su «al revés». **Costo:** el de EA, 19 a 21 horas y 43 % de los tokens de una semana. Como H-4a, H-5 y las mesas no existían, puede pasarse.

## Estado (31 dic)
Reglas, dinero, permisos y pruebas: hechos y apagados. Pantallas: ninguna conectada, esperan el diseño. Lo que falta para encender está en LAUNCH-CHECKLIST, «Comida, parte 3».

Lo que fijó la revisión (31 dic, todo **técnica**):
- Un evento nunca termina «hecho» con algo por cobrar. Si la tarjeta falla, hay una segunda prueba antes del evento. Llegada la hora sin pagar, se cancela con la regla de C7. La segunda prueba es al menos dos horas antes si el primer fallo dejó tres horas de margen; con menos, una hora después o a la hora del evento.
- Cada visita del chef lleva el porcentaje y el plazo que se acordaron en el plan, aunque el negocio cambie sus ajustes.
- Con el interruptor de la ciudad apagado no se propone ni se acepta; lo confirmado sigue su curso.
- El negocio lee las alergias solo mientras la solicitud está viva. En la mesa, la nota de un plato la ve quien la escribió y el personal, y se vacía un día después de cerrar.
- Un resto de menos de 50 centavos no lo cobra ninguna tarjeta: en la mesa la cuenta se cierra; en catering entra en el depósito.

**Por decidir (fundador):** si el resto nunca se pudo intentar cobrar (por ejemplo, el negocio perdió su cuenta de cobro), hoy el evento se cancela solo a su hora y vuelve todo, depósito incluido; el negocio puede haber cocinado ya. Recomendación: avisar al negocio y al equipo unas horas antes, y dejar la cancelación solo como último paso.
