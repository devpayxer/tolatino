# Comida · Cierre

**Lo último: sección 11. El recorrido entero, repetido sobre lo servido (la 8, `f1d61d168`, mismo commit, en copia): nada frena.** Falta el vistazo del fundador.

_Carril de revisión, 25 dic 2026. Recorrido hecho a mano, como una persona, en una copia local limpia de `claude/integracion` 0c3b54ade (A3), con la base recién sembrada y cobros simulados. **No es lo servido:** cuando A3 se sirva hay que decir «mismo commit, en copia» y falta el vistazo del fundador._

**Segunda pasada (sección 7): la app del repartidor, los encargos con fecha y conectar el banco tampoco frenan. Suma tres textos por corregir (COM-34 a COM-36).**
**Resultado: nada de lo recorrido FRENA. Hay diez cosas que solo se notan (COM-27 a COM-33 en la sección 3; COM-34 a COM-36 en la 7), y esa es la lista cerrada.**
**Una parte del recorrido pedido no se pudo hacer:** pedir desde la mesa con un QR no existe en A3. Es la pieza C-11b del plan, sin construir. Lo que sí existe, y se recorrió, es reservar mesa. Si C-11b entra o no en este cierre es decisión del coordinador y del fundador.

«Frena» = cobra mal, es seguridad o impide terminar un pedido. Las capturas están en `revision-capturas/`.

## 1. Lo recorrido

Cliente y dueño, cada uno en teléfono y en computadora, en español y en inglés. El recorrido completo se hizo en teléfono y español, y el pedido a domicilio en computadora e inglés; en los cruces contrarios se abrieron las pantallas principales (sin desbordes ni textos en el otro idioma). El Super Admin se vio solo en computadora y en español.

| Punto | Qué se vio | ¿Bien? | Captura |
|---|---|---|---|
| Alta de un restaurante | Cinco pasos y publicado, en teléfono (ES) y en computadora (EN). «12,50» se lee y se guarda $12.50 | Sí, con COM-29 | `comida-01-alta-telefono`, `comida-02-alta-computadora-en` |
| Opciones del plato | Grupo obligatorio y extra de $3.50: no deja agregar sin elegir y lo suma bien | Sí | `comida-03-opciones` |
| Alergias | El plato las enseña y dice lo que el negocio no ha declarado; la nota «alérgica al maní» llega al detalle del pedido | Sí, con COM-31 | |
| Pedido para recoger | Pagado en el local, $33.92 cuadra; el cliente recibe aviso al aceptar, al sumar minutos y al estar listo | Sí, con COM-28 | `comida-06-recoger` |
| Pedido a domicilio con tarjeta | $12.50 + $3 envío + $0.75 impuesto + $2.25 propina + $1 servicio = $19.50. Se retiene al enviar y se cobra al aceptar | Sí | `comida-04-pagar-domicilio-en`, `comida-05-panel-pedido-en` |
| Pedido a domicilio en efectivo | $9.20, sin cargo de servicio; el panel dice «cobrado en efectivo» al entregar | Sí | `comida-22-efectivo` |
| Propina | 15, 18 y 20 % sobre los platos, solo a domicilio; dice quién la recibe. Para recoger no se ofrece | Sí | `comida-04-pagar-domicilio-en` |
| Tarjeta declinada y confirmación del banco | Declinada: no nace ningún pedido y pide otra tarjeta. 3-D Secure: confirma y sigue | Sí | `comida-13-tarjeta-declinada` |
| Reservar mesa | Pedir, confirmar, llegar y terminar; el cliente ve cada paso | Sí | `comida-07-mesa-panel` |
| Cancelar una mesa (cliente) | Se cancela sin cargo | Sí, con COM-30 | `comida-19-mesa-cancelada` |
| **Pedir desde la mesa (QR)** | **No existe todavía (C-11b)** | **No se pudo hacer** | |
| Cancela el cliente antes de que acepten | Gratis; se sueltan los $21.48 | Sí | `comida-08-cancela-cliente` |
| El negocio rechaza | Con motivo; el cliente lo lee y se suelta lo retenido | Sí | |
| El negocio cancela ya aceptado | Con motivo; vuelve todo ($15.96) y llega el aviso | Sí | `comida-09-cancela-negocio` |
| Nadie contesta | Al vencer se suelta todo y el cliente recibe aviso | Sí | |
| Pedido que va tarde | Avisa a los dos; a los 30 minutos el cliente puede cancelar y recibe todo | Sí | `comida-12-pedido-tarde` |
| Listo y sin recoger | Recordatorio al cliente con la hora límite. No se esperó al cierre final | Sí | |
| Pedir ayuda y devolver | «Falta algo» → el negocio devuelve $5.30 y contesta → el cliente pide que lo revise To'Latino | Sí | `comida-10-devolucion` |
| Panel: Hoy | Pedidos por estado, plazo para contestar y «Vendido hoy», que cuadra con lo devuelto | Sí | `comida-05-panel-pedido-en` |
| Panel: cocina | Pasos y más minutos funcionan | Sí, con COM-31 | `comida-18-en-cocina-sin-platos` |
| Panel: agotado | Se apaga hasta mañana; quien ya lo tenía en su pedido no puede enviarlo y se le dice | Sí | `comida-14-agotado` |
| Panel: cerrar por hoy | Deja de recibir pedidos y enseña los que siguen vivos | Sí | `comida-15-cerrar-por-hoy` |
| Panel: Cobros | El total de la semana cuadra; el detalle de una línea, no | Sí, con COM-27 | `comida-17-cobros-comision` |
| Super Admin: Transacciones | Cobrado, liberado y devuelto correctos; devolver $2 desde ahí funciona y avisa al cliente | Sí, con COM-32 | `comida-16-transacciones` |
| Super Admin: cola de ayuda | El caso llega con la respuesta del negocio; se resuelve y lo leen los dos | Sí | `comida-11-cola-equipo` |

## 2. FRENA

Nada de lo recorrido.

## 3. Solo se nota (lista cerrada)

Cada una se vio dos veces, o una vez y además en el código.

| Nº | Qué pasa | Qué debería pasar | Dónde |
|---|---|---|---|
| COM-27 | En Cobros, la línea de un pedido devuelto en parte enseña una comisión y un cargo de servicio más bajos que los reales: #1108 dice $0.13 y son $0.26; #1099 dijo $0.08 y eran $0.21. El total de la semana y lo que llega al banco están bien | La misma cifra que el total | `apps/web/lib/cobros.ts` ya descuenta lo devuelto y `apps/web/app/panel/Cobros.tsx:142` lo descuenta otra vez. La lista es la misma para todas las categorías |
| COM-28 | Con el pedido ya listo, el cliente sigue leyendo «El negocio pidió 10 minutos más. Esta es la hora nueva.» | Quitarlo al estar listo | `/pedido/{n}` · `comida-20-minutos-ya-listo` |
| COM-29 | Al publicar un restaurante, la lista final dice «Pon el precio a tus servicios… ni se reservan» | Hablar de platos y de pedir | `apps/web/lib/onb/alta-auto-comun.ts:68` · `comida-02-alta-computadora-en` |
| COM-30 | Si el cliente cancela una mesa confirmada, lee «el restaurante ya lo sabe», pero al restaurante no le llega ningún aviso: solo lo ve si abre la reservación | Avisar al restaurante | `apps/web/lib/reservas.ts:662` · `comida-19-mesa-cancelada` |
| COM-31 | En «En cocina», la tarjeta del pedido no dice qué platos son ni si hay nota de alergia: hay que abrirla | Platos y nota a la vista | Panel, Hoy · `comida-18-en-cocina-sin-platos` |
| COM-32 | En Transacciones, un pedido liberado (no se cobró nada) dice «comisión $0.50». El total de comisiones no lo cuenta | $0.00 o nada | `apps/web/lib/admin-tx.ts:151` · `comida-16-transacciones` |
| COM-33 | La página dice «Delivery o recoger» aunque el negocio no tenga cómo cobrar un domicilio; el menú solo ofrece recoger | Decir solo lo que se puede pedir | `apps/web/lib/ficha.ts`, tarjeta de HOY · `comida-21-pagina-dice-delivery` |

## 4. Antes de abrir (no es un fallo)

El interruptor `panel.en_vivo` nace apagado en producción. Apagado, un pedido nuevo no aparece ni suena hasta recargar el panel. Hay que encenderlo al abrir Comida.

## 5. Comparado con DoorDash y Toast

| Punto | Ellos | To'Latino hoy |
|---|---|---|
| Más tiempo | [Tableta de DoorDash](https://help.doordash.com/en-us/merchants/article/tablet-order-manager-overview): se ajusta de 5 en 5 minutos | Igual: +5, +10, +15 y +30, con aviso al cliente |
| Agotado | DoorDash: se marca en la tableta | Igual, para hoy o hasta que se active |
| Cancelar | [DoorDash](https://help.doordash.com/en-us/consumers/article/how-do-i-cancel-my-order): devuelve todo antes de que el restaurante confirme | Igual; además, si va tarde, el cliente cancela solo y recibe todo |
| Cambiar o quitar un plato ya aceptado | DoorDash: sí | No: se devuelve dinero o se cancela |
| Pantalla de cocina | [Toast](https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html): platos a la vista, por estación, con tiempos | No por estación (C-4b, en el plan). Lo mínimo es COM-31 |

## 6. Qué respalda esto y qué no

- **Pruebas del repositorio en la misma copia:** pasan 19 de 19: alta con domicilio, rechazo, minutos, cerrar, pedido grande, plazo, cola, alergia, tarde, culpas, efectivo, doble toque, panel de hoy, vendido, salida (2), mesa, cierre con ayuda y pedido del día.
- **Cuentas de cobro puestas a mano:** la cuenta simulada del restaurante sembrado se agregó por la base, no por la pantalla. Conectar el banco por la pantalla se vio después, con otro restaurante (sección 7).
- **El tiempo se adelantó en la base** para ver el pedido sin respuesta, el tardío, el no recogido y la llegada a la mesa.
- **No se recorrió:** DoorDash (espera su acceso) y lo que sigue apagado a propósito (combos, foto de la carta, garantía de mesa). El repartidor con su app, los encargos y conectar el banco están en la sección 7.
- **Refutado:** «el carrito dice efectivo aunque haya tarjeta» era una página abierta de antes; y «Cobros no lista los pedidos» venía de la cuenta puesta a mano.

## 7. Segunda pasada: repartidor, encargos y banco

Mismo commit (0c3b54ade), misma copia y misma regla: solo entra como nuevo lo que cobra mal, es seguridad o impide terminar un pedido. **No apareció nada de eso.**

| Punto | Qué se vio | ¿Bien? | Captura |
|---|---|---|---|
| Invitar a un repartidor | El dueño pone nombre y teléfono y sale un código; uno equivocado no entra; con el bueno queda en el equipo y se conecta | Sí | `comida-23-repartidor-invitar` |
| Entrega en efectivo | Código de recogida y código del cliente; los que no son se rechazan. De $26.56 el cliente dio $20: el repartidor lo anota, el negocio recibe aviso y «Efectivo de hoy» dice que faltaron $3.14 (lo que no cubrió la propina) | Sí | `comida-25-efectivo-de-hoy` |
| Entrega con tarjeta | Se ofrece a los repartidores conectados con 60 segundos para aceptar | Sí | `comida-24-repartidor-oferta` |
| Un repartidor le pasa el pedido a otro | Sigue siendo del primero hasta que el segundo dice que lo tiene en la mano; el cliente se entera del cambio | Sí, en español y en inglés | `comida-26-relevo-repartidores` |
| Prueba de entrega | Foto obligatoria; el cliente la ve y el cobro no cambia | Sí | `comida-27-entrega-con-foto` |
| Nadie abre | Pide 5 minutos, 2 llamadas desde la app y una foto. Las llamadas no funcionan en la copia, así que **no se pudo completar**. La salida sí funciona: «Reportar un problema» avisa al negocio, y ahí se cierra | En parte | |
| No pudimos llevarlo | Vuelve todo: $12.19 de $12.19. El cliente recibe el aviso y la semana del negocio queda en $0 | Sí | `comida-35-no-pudimos-llevarlo` |
| Poner un plato por encargo | Días de anticipación, mínimo y un dato obligatorio para el cliente | Sí | `comida-28-plato-por-encargo` |
| Encargo a domicilio (teléfono, ES) | $45 + $3 + $8.10 + $2.70 + $3.60 = $62.40. Se retiene al enviar y se cobra todo al aceptar; dice hasta cuándo contesta el negocio y hasta cuándo se cancela gratis | Sí | `comida-30-agenda-encargos` |
| Encargo para recoger (computadora, EN) | $51.30; aceptado, listo y entregado | Sí | `comida-29-encargo-pagar-en` |
| El cliente cancela a tiempo | Vuelven los $62.40 completos y se avisa a los dos | Sí | `comida-31-encargo-cancelar` |
| El cliente quiere cancelar tarde | Empezada la preparación ya no hay botón: dice que hable con el negocio | Sí | |
| El negocio rechaza un encargo | Con motivo; se sueltan los $62.40 sin cobrar | Sí | |
| Conectar el banco (simulador) | De cero a cuenta lista; se enciende la tarjeta en Pedidos y el primer pedido se cobra | Sí | `comida-32-conectar-cobros` |
| Lo que le llega al negocio | $12.19 − $0.50 de comisión − $2.99 del cargo de servicio = $8.70, el martes | Sí | `comida-33-cobros-conectados` |
| Cambiar banco | Código al teléfono del dueño; uno equivocado no abre; con el bueno se abre y le llega el aviso | Sí | |

**Tres textos que no son ciertos (solo se notan; van con los de la sección 3 a Comida 2, y la lista queda cerrada en diez):**
- **COM-34** · En Pedidos en línea, «Así lo ve el cliente» dice «No tiene cómo pagar el delivery» con la tarjeta encendida, y el cliente sí puede pagarlo con ella. Tampoco nombra la tarjeta al recoger. `apps/web/app/panel/Pedidos.tsx:584-585`, `comida-34-asi-lo-ve-el-cliente`.
- **COM-35** · En Cobros, el botón «Encender la tarjeta en Pedidos» sigue ahí cuando ya está encendida. `apps/web/app/panel/Cobros.tsx:104`.
- **COM-36** · En la lista de pedidos del repartidor, uno ya entregado sigue diciendo «cobrar $26.56» aunque se anotaron $20.

**Qué respalda esta parte y qué no:**
- Diez pruebas del repo sobre estas tres partes, corridas en la misma copia: diez en verde (`cambiar-banco`, `cobros-para-todos`, `qa5-repartidor`, `repartidor-pase-base`, `repartidor-pase-ui`, `domicilio-sin-punto`, `prd2-comida`, `prd2-motor`, `prd2b-entrega`, `prd2b-ui`).
- **Preparado a mano en la base:** se adelantó la fecha de un encargo para poder entregarlo hoy, y se cargó un tramo de calle, porque la copia no trae el mapa de calles que el servidor sí carga. Sin ese punto el restaurante solo ofrece recoger, y Entrega se lo dice al dueño.
- **El simulador no es Stripe:** conecta de un toque. Los formularios reales de identidad y banco no se han visto. El repartidor se probó en el navegador del teléfono, no en la app instalada.

## 8. Los diez, vistos arreglados (25 dic)

Copia limpia de `claude/carril-comida2` 8d50b219e, con la base recién sembrada. **No es lo servido:** van en el paquete 6b. `comida-cierre-ui` 25 de 25 y `alta-delivery` 25 de 25, teléfono en español y computadora en inglés. **Sí a los diez.**

| Punto | ¿Arreglado? | Cómo se vio |
|---|---|---|
| COM-27 | Sí | La línea dice $2.75 y $2.19, lo mismo que la semana |
| COM-28 | Sí | Ya listo, no habla de los minutos de más |
| COM-29 | Sí | «platos» y «pedir»; solo por su prueba |
| COM-30 | Sí | A mano: el restaurante propone las 7:30, el cliente dice «No, gracias» y al restaurante le llega «Cancelaron una mesa»; cancelar una confirmada, por su prueba |
| COM-31 | Sí | Platos y nota enteros en la tarjeta. La alergia pedida por su formulario se leyó en el código, no en pantalla |
| COM-32 | Sí | A mano: el pedido liberado dice «comisión $0.00» |
| COM-33 | Sí | A mano, en español e inglés: sin cómo cobrar el envío, solo recoger; con tarjeta, los dos |
| COM-34 | Sí | Nombra tarjeta, efectivo o las dos |
| COM-35 | Sí | A mano: el botón sale apagada y no sale encendida |
| COM-36 | Sí | El entregado dice «cobraste $20»; el que va en camino, «cobrar $26.56» |

Queda un detalle para después de abrir: en Transacciones, el pedido liberado ya no lleva comisión pero sí «cargo de servicio $3.60», que tampoco se cobró.

## 9. Repetida sobre lo servido: A3, `c7d9df4d3`

_25 dic, 08:00 UTC. **Mismo commit, en copia:** una copia local limpia del commit que está servido, con la base recién sembrada y cobros simulados. Falta el vistazo del fundador en su teléfono. COM-27 a COM-36 no van en este paquete y no se cuentan aquí._

**Resultado: SÍ. Nada de lo repetido frena.**

| Punto | Qué se vio | Dónde |
|---|---|---|
| Tarjeta, a domicilio y para recoger | Se retiene al pedir y se cobra al aceptar. El de recoger llega hasta «Recogido» | Teléfono ES, computadora EN |
| Efectivo, a domicilio | «Pagas $9.20 en efectivo al recibir»; ya entregado dice «Efectivo al recibir», sin mandar a pagar otra vez | Teléfono ES y EN |
| Cancela el cliente antes de que acepten | Se sueltan los $8.29 | Computadora EN |
| Cancela el negocio, en efectivo | «No se cobró nada» | Teléfono ES, `comida-40-efectivo-cancelado` |
| **Devolver una parte y después cancelar (lo nuevo)** | $5.30 y luego $34.66: el aviso, la página y la etiqueta dicen $39.96 en total. Con dos partes antes ($1.50, $2 y $8.69), dicen $12.19 | Teléfono ES y EN, computadora ES y EN; `comida-37-parte-y-cancelado`, `comida-38-dos-partes-en` |
| Lo mismo, si cancela el cliente porque va tarde | $3 y luego $12.96: dicen $15.96 en total | Teléfono ES y EN |
| **Pedido que no se dio (lo nuevo)** | Rechazado, vencido o cancelado: ya no manda al local; a domicilio dice «Era para entregar en» | Teléfono y computadora, ES y EN; `comida-39-rechazado-en` |
| Mesa | Pedir, confirmar, sentar y liberar; la cancela el negocio con motivo y la cancela el cliente | Pedir y confirmar, en los dos; el resto, en uno |

El aviso aparte de cada devolución sigue diciendo solo lo de esa vez («Te devolvimos $34.66»), y el de la cancelación dice el total. Los dos son ciertos.

Pruebas sobre ese commit, en verde: `pedido-salida` 69, `pedido-salida-ui` 31, `c11-mesa-base` 48, `c11-mesa-ui` 22, `devolver-lo-justo` 116 y `dlv9dd10` 40.

Qué no se repitió: la app del repartidor, los encargos con fecha, conectar el banco y el Super Admin. El retraso y el pedido sin respuesta se simularon moviendo la hora en la base.

## 10. Repetida sobre lo servido: la 6b, `07dfc41a8`

_25 dic, 13:20 UTC. **Mismo commit, en copia:** copia local limpia del commit servido (829 migraciones), con la base recién sembrada y cobros simulados. Falta el vistazo del fundador en su teléfono._

**Resultado: SÍ a los diez. Nada frena.** `comida-cierre-ui` 25 de 25 y `alta-delivery` 25 de 25, en verde.

| Punto | ¿Arreglado? | Cómo se vio |
|---|---|---|
| COM-27 | Sí | A mano, teléfono ES y computadora EN: un pedido de $15.96 con $5.30 devueltos dice «comisión $0.94» en Cobros y también en Transacciones |
| COM-28 | Sí | A mano: en cocina dice «pidió 15 minutos más»; al marcarlo listo, ya no |
| COM-29 | Sí | En teléfono ES, en la captura de su prueba, el paso dice «Pon el precio a tus platos… ni se pueden pedir» (`comida-41-alta-platos`). A mano, el alta completa en computadora, con el final en ES y EN: nada habla de «servicios» ni de «reservar» |
| COM-30 | Sí | A mano: el cliente cancela desde su página y al restaurante le llega «Marisol canceló su mesa… Quedó libre». Cancelar una ya confirmada, por su prueba; «No, gracias» no se repitió aquí (visto en la sección 8) |
| COM-31 | Sí | El plato en la tarjeta, a mano; la nota, por su prueba, en los dos |
| COM-32 | Sí | A mano en el Super Admin, teléfono ES y computadora EN: el pedido liberado dice «comisión $0.00» |
| COM-33 | Sí | Por su prueba, teléfono ES y computadora EN |
| COM-34 | Sí | Por su prueba, teléfono ES y computadora EN |
| COM-35 | Sí | A mano: el botón sale con la tarjeta apagada y no sale encendida |
| COM-36 | Sí | Por su prueba, teléfono ES y computadora EN |

Lo nuevo que se vio por el camino. Nada de esto frena:

- _Corregido en la sección 11: COM-37 y COM-38 no pasan en el sandbox._
- **COM-37 · El menú vacío del alta promete una lista.** Paso 3 de un restaurante: «Lo más común en los restaurantes. Marca lo que haces y pon tu precio», y debajo «0 en la lista · 0 marcados» (`comida-42-alta-menu-vacio`). Sin platos sugeridos debería decir que escriba los suyos.
- **COM-38 · Se publica sin ningún plato y no se le dice que sin platos no hay pedidos.** «Para empezar a recibir clientes» solo pide la cuenta de cobro; «Agrega 3 o más platos» queda abajo, como mejora.
- **COM-39 · Al terminar el alta, cambiar de idioma deja el mes en el anterior:** «PRO FREE UNTIL 24 ENE», o «HASTA EL JAN 24» al revés. Quien publica en inglés lee bien «JAN 24»; al recargar pasa a «24 JAN». La fecha llega ya escrita del servidor (`publica/acciones.ts:176` y `241`); buscado en el resto, solo pasa ahí.
- En Transacciones, el «cargo de servicio» sigue siendo el del pedido entero: $1.12 en el devuelto en parte (Cobros dice $0.74) y $2.99 en el liberado, que no se cobró. Es el detalle que ya estaba en la sección 8.

## 11. Repetido entero sobre lo servido: la 8, `f1d61d168`

26 dic (UTC). **Mismo commit que el servido, en copia limpia:** 883 migraciones, base recién sembrada y, además, el contenido que carga el sandbox (`infra/pruebas/contenido.sql` y `vivo.sql`). Teléfono y computadora, ES y EN. **Nada frena el cierre.** C-11b (QR en la mesa) no entra. Falta el vistazo del fundador en su teléfono.

**Lo que cambia respecto a las secciones anteriores.** Mis copias de antes no tenían ese contenido, así que la lista de Comida estaba apagada. En el sandbox está encendida. Por eso **COM-37 y COM-38 no pasan en lo servido**: el alta ofrece platos para marcar y no deja seguir sin uno (`comida-51`).

«Visto» = hecho a mano en pantalla. «Solo con prueba» = la prueba del repo pasa sobre esta misma copia, sin repetirlo a mano aquí.

| Punto | Resultado | Cómo |
|---|---|---|
| Alta de un restaurante | Visto | Computadora EN, con platos marcados de la lista |
| Alta de una cocina en casa | Visto | Teléfono ES: dice qué permiso falta y quién lo da; su página dice «Todavía no recibe pedidos» (`comida-47`, `comida-48`) |
| Opciones obligatorias y extras | Visto | Computadora: no deja agregar hasta elegir las 2; $10 + $6 + $2.50 = $18.50, y la cocina lee las tres |
| Alergias | Visto | La nota sale en rojo en la tarjeta de cocina, sin abrirla, ES y EN |
| Recoger y pagar en el local | Visto | El ciclo entero, con sus avisos |
| Domicilio con tarjeta | Visto | Retenido al pedir, cobrado al aceptar |
| Domicilio en efectivo | Visto | $20.36; el repartidor anota que le dieron $20 y lo que falta sale de su propina, no del negocio |
| Propina y pedido pequeño | Visto | En los totales de todos los pedidos |
| Tarjeta rechazada | Visto | «Tu banco la rechazó. Prueba con otra tarjeta.» No se crea el pedido |
| Tarjeta que pide confirmar con el banco | Visto | Se confirma y el pedido entra |
| **Nuevo: la tarjeta que después no se deja cobrar** | Visto | El cliente pone otra y sigue. Pasados los 10 min el negocio espera, cobra en persona ($9.20 en vez de $12.19, sin los cargos de To'Latino) o cancela sin que cuente en su tasa (`comida-43` a `46`) |
| Mesa: pedir, confirmar, cancelar | Visto | Y al restaurante le llega «Cancelaron una mesa» |
| El cliente cancela antes de aceptar | Visto | Se suelta todo |
| El negocio rechaza | Visto | Con su motivo; se suelta todo |
| El negocio cancela uno aceptado | Visto | Devuelve todo |
| Parte devuelta y después cancelado | Visto | $5.30 + $16.18 = $21.48; el cliente lee el total |
| Nadie contesta | Visto | Se vence solo y se suelta |
| Va tarde | Visto | El cliente lo cancela y recibe todo; al negocio se le dice que no lo prepare |
| Listo y nadie lo recoge | Solo con prueba | `c4a-plazo`, `pedido-salida-ui` |
| Ayuda: falta un plato | Visto | Pide, el negocio devuelve $5.30 y contesta, el cliente pide revisión y el equipo devuelve los $2.99 que quedaban; con $5 dice el tope |
| Panel: Hoy, cocina, cerrar por hoy | Visto | Cerrar y abrir de nuevo; la página lo dice |
| Agotado | Solo con prueba | `c6-vendido-base`, `prd2-comida-ui`; en pantalla solo se vio la lista |
| Cobros | Visto | Lo cobrado, la comisión, lo devuelto y lo que llega, teléfono ES y computadora EN |
| Cambiar banco | Visto | Con código; en el sandbox no hay panel de Stripe que abrir |
| Conectar banco por primera vez | Solo con prueba | `cobros-para-todos` |
| Super Admin: Transacciones y cola de ayuda | Visto | El caso se toma y se resuelve en computadora EN |
| Repartidor: invitar y entrar con código | Visto | |
| Repartidor: recoger y entregar con código | Visto | Un código equivocado no pasa, ni al recoger ni al entregar |
| Repartidor: entregar con foto | Visto | El cliente la abre desde su pedido |
| No pudimos llevarlo | Visto | El repartidor avisa, el negocio lo cierra, se devuelven $27.42 (`comida-49`) |
| Nadie abre | En parte | Se ven los tres requisitos; las llamadas no se pueden hacer en la copia. Cerrarlo: `c4a-cerrar` |
| Pasarlo a otro repartidor | Solo con prueba | `repartidor-pase-ui`, `repartidor-pase-base` |
| Encargo: poner el plato, pedirlo y aceptarlo | Visto | Para recoger |
| Encargo: cancelar a tiempo | Visto | Devuelve todo; sin aceptar, se suelta |
| Encargo: cancelar tarde | Visto | El cliente ya no puede y se le dice que hable con el negocio; si cancela el negocio, devuelve todo |
| Encargo a domicilio y encargo rechazado | No repetido | Vistos en la sección 7; no se repitieron sobre este commit |
| COM-27 a COM-36 | Arreglados | COM-28, 29, 30 y 31, a mano; COM-29 deja un resto (COM-40). Los demás, con `comida-cierre-ui` |
| SOP-1 | **Visto, arreglado** | ES y EN: con $2,000 dice «Puedes devolver hasta $30»; al corregir a $20 salen $20 |

**Pruebas.** 39 de Comida, cobros y repartidor, en verde. Otras dos salieron rojas primero por mi copia y no por la app: `qa5-repartidor` (mi navegador abierto movía la base; con él cerrado, verde) y `alta-delivery` (supone la lista de Comida apagada; con ella apagada, verde). Conviene que esa última valga con la lista encendida, que es como está el sandbox. `s86-tarde` es de rentas, no de Comida: aquí falla casi siempre 1 de 146 y en el CI de este mismo commit pasa. Es la prueba, no la app: vuelve atrás y toca otra renta sin esperar a que cierre la primera; ese toque no entra, y el segundo «atrás» sale de la página (`s86-tarde.cjs:285`). Le falta esperar a que la hoja cierre.

**Menores nuevos. Ninguno frena:**

- **COM-40 · El paso del menú todavía dice «servicios».** Alta, paso 3: «Servicios comunes en tu especialidad», y en inglés «Common services in your specialty». Debería decir platos. Es un resto de COM-29. `publica/Publica.tsx:213`.
- **COM-41 · «Lo que falta» del panel no nombra el permiso.** Una cocina en casa recién publicada ve en Hoy solo «Conecta tu cuenta de cobro». Lo que de verdad la detiene, el permiso y el precio, sale en la última pantalla del alta y en «Tus licencias», pero no ahí.
- **COM-42 · La vista previa del alta promete pedidos.** A esa misma cocina le dice «Pides en la app», y su página dice «Todavía no recibe pedidos». `publica/vista.ts:28`.
- **COM-43 · «Listo a las» en un domicilio.** El aviso de aceptado dice «Listo a las 7:21 PM» y la comida llega entre 7:36 y 7:51. El pedido sí dice las dos cosas bien; el aviso, solo, se puede leer como la hora de llegada. Es de gusto: decidir si se cambia.
