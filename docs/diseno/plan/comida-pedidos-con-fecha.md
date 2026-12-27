# Comida · Pedidos para otro día y ventas con fecha (plan del 26 dic 2026; aprobado, KZ)

_Pedido del fundador, 26 dic: quien abre uno o dos días a la semana, o los fines de semana, tiene que poder recoger pedidos entre semana para su próxima apertura; y quien crea
un producto para una fecha, recoger pedidos hasta el día que decida y luego repartirlos. **Aprobado el 26 dic con sus reglas y con lo que faltaba del
plan de Comida (KZ).** Reabre Comida (KW) con la lista cerrada del final, un recorrido y un OK por parte (método de KT). Va justo después de Hogar y antes de Belleza._

## Se llama Fogón (LD)
Las ventas con fecha se llaman **Fogón** para el cliente y para el negocio, igual en español y en inglés, siempre con su línea corta al lado: «Pide hasta el jueves, recoge el sábado» / «Order by Thursday, pick up Saturday».
- **Prendido** = se puede pedir. **Apagado** = cerró o se acabó. Negocio: «Prende tu Fogón». Cliente: «Fogón prendido», «Quedan 7», «Fogón apagado · avísame del próximo».
- Pedir para la próxima apertura (parte 1 de abajo) no es un Fogón: es un pedido normal para otro día.
- En el código y la base se usa el nombre neutro (venta con fecha), y el nombre visible sale de un solo sitio, para poder cambiarlo si el abogado encuentra un choque de marca. Esa revisión va antes de usarlo en producción.

## Lo que hay hoy (leído en el código, `main` 7b4031770)
| Caso | Hoy | Dónde |
|---|---|---|
| Producto por encargo | Existe: días antes (desde 1), por 1, 6, 12 o 24, mínimo, hasta 2 datos (texto o foto), tope de encargos por día, recoger o entrega con su equipo. Se pide aunque hoy esté cerrado | `lib/encargos.ts`, 0543 a 0554 |
| Plato normal con el local cerrado hoy | **No se puede pedir:** «Cerrado hoy. Los pedidos se abren cuando abra». Solo se programa para hoy mismo | `lib/pedir.ts` › `calcEstado` |
| Venta para una fecha, con cierre | **No existe.** El encargo se ofrece cualquier día abierto, hasta 30 días adelante, sin «pedidos hasta» | `lib/encargos.ts` › `dias` |
| Tope por producto | **No existe;** solo un tope de encargos por día (cuenta pedidos, no docenas) | `encargo_settings.cap_dia` |
| Aceptar | Uno por uno, en 24 horas. Un encargo nunca se acepta solo | `lib/aceptar-solo.ts` |
| Qué cocinar | La agenda va pedido por pedido; no suma docenas por sabor | `lib/encargos-panel.ts` |

En el plan aprobado (EA), «otro día» era de C-7a y el menú de la semana con corte, de C-10. No se encontraron construidos.

## Comparado (BU)
- **Hotplate** (cocineros y panaderos que venden por fecha): menú, cantidad y horas de recogida; cuándo abren y cierran los pedidos; tope por producto y por hora; al llegar al tope se cierra;
  lista de preparación con la suma y un tiquete por cliente. **Se toma todo.** help.hotplate.com/articles/384984-how-hotplate-works, blog.hotplate.com
- **Square Online**: fecha o rango de entrega del producto y «dejar de tomar pedidos el»; horas propias de ese día. **Se toma** la fecha de cierre y las horas propias. squareup.com/help/us/en/article/8285
- **Uber Eats y DoorDash**: el cliente programa para otro día dentro del horario de la tienda y la tienda puede apagarlo. **Se toma** programar para la próxima apertura. Los días exactos no se confirmaron.
- **Facebook Marketplace** (las capturas del fundador): un volante con precio de $1 o gratis, y todo lo demás por mensaje. Es lo que se reemplaza.

## Hotplate es el modelo (LA)
El fundador, 26 dic: «Una copia de hotplate es lo que necesitamos». Se copia **cómo funciona**, función por función; las pantallas, los textos y la marca son los nuestros (sistema de diseño, ES/EN).
Fuentes: su página, sus precios, 51 artículos de su ayuda y su lista de cambios hasta octubre de 2026, leídos el 26 dic. Sus tiendas no dejan entrar a un navegador automático y no se fuerza: las pantallas del cliente se miran con capturas del fundador.

| Hotplate | Nosotros |
|---|---|
| Venta con menú, cantidades, lugares y horas de recogida; se programa cuándo **abren** y cuándo cierran los pedidos | F-2. **Se suma la apertura programada:** antes de esa hora la venta se ve y dice cuándo abre |
| El cliente se suscribe a un vendedor y recibe el enlace por mensaje al abrir | **Se suma:** «Avísame cuando abra» y aviso a los seguidores en la app y la campana. Por mensaje de texto, cuando esté Telnyx y solo a quien lo aceptó |
| Topes por producto, por sección, por persona y por hora de recogida | **Se suman** sección, persona y hora (el plan solo traía producto) |
| Lo que está en el carrito se aparta unos minutos y vuelve si no se paga | **Se suma,** con el reloj a la vista |
| Lista de espera de lo agotado; si suben la cantidad, avisa | **Se suma** |
| Cambiar cantidad y horas con la venta abierta | F-3; quitar una hora con pedidos dentro propone otra |
| **Pedido hecho a mano con enlace de pago** | **Se suma:** lo que llega por WhatsApp o llamada entra a la misma venta y el cliente paga por el enlace |
| Lista de preparación sumada; tiquetes de cada cliente, que se imprimen | F-3. **Se suma** el tiquete impreso (se adelanta de C-4b, que lo hereda) |
| Mensajes uno a uno y avisos a todos | Mensajes ya existe; el aviso a todos, F-3 |
| Códigos de descuento | Los cupones de hoy, enganchados a la venta |
| Reseña pedida sola después de recoger, con respuesta | La reseña de hoy, enganchada a la venta |
| Página propia con enlace | F-4 |
| Efectivo como forma de pago | Efectivo al recoger, si el negocio lo enciende (apagado de fábrica) |
| Cobros con fecha visible y pagos automáticos | Cobros de hoy |
| Entrega con otra empresa | DoorDash, cuando haya acceso. Mientras, su repartidor |
| Venta en persona con toque en el teléfono, tarjetas de regalo, puntos, programa de recomendados, Zelle y Venmo | **Fuera de esta parte.** Cobrar tocando el teléfono pide la app de iPhone; lo pagado por Zelle no se puede devolver ni comprobar desde aquí |

### Cómo lo hace, confirmado en su ayuda
| Tema | Regla de Hotplate | Qué hacemos |
|---|---|---|
| Crear | Tres pasos: datos (título, texto, dónde y cuándo se recoge, cuándo abre y cierra), menú y resumen | Igual, en tres pasos |
| Repetir | «Duplicar» o «duplicar una semana después» | Igual |
| Cantidad | Por producto (10 de fábrica), por pedido, por día u hora de recogida, por sección (100 masas entre 5 pizzas) y pedidos por hora. Manda siempre el tope más estricto | Igual; sin 10 de fábrica: la escribe el negocio |
| Carrito | 5 minutos de fábrica; 3, 5, 10, 20, 30 o 60. El reloj se ve siempre abajo | Igual |
| Anticipación | Con varios días de recogida, cada hora cierra tantas horas antes | Igual |
| Antes de abrir | El negocio elige si se ven la hora, el menú y cuántos quedan | Igual |
| Venta privada | No sale en la página ni avisa; solo con el enlace | **Se suma** |
| Avisos al cliente | Al abrir; antes de cerrar, solo a quien no ha pedido; al pagar; dos recordatorios (24 h, 2 h o 15 min antes); reseña a las 24 h | Igual, en la app y la campana; por texto con Telnyx |
| Avisos al negocio | 30 minutos antes de abrir, cada pedido y cada mensaje | Igual |
| Qué cocinar | Total, por semana, por día o por hora; se anota cuánto va hecho y sale una barra de avance; se imprime | Igual |
| Entregar | Cada pedido pasa por empacado y entregado; código QR del cliente | Igual, con nuestro código |
| Tiquetes | Hoja carta o etiqueta de 4x6, 4x5, 3x5, 3x4 y 3x2 pulgadas | Carta y 4x6 primero |
| Editar un pedido | El cliente no puede; el negocio cambia notas, productos u hora, y la diferencia se cobra por fuera | El negocio cambia la hora; si cambia el precio, se cobra o se devuelve en la app |
| Pedido a mano | Suelto o dentro de una venta (aparta cantidad y hora); enlace de pago por mensaje; aviso rojo mientras debe | Igual, y el enlace también se copia para WhatsApp |
| Devolver | Todo, todo menos cargos, una cantidad o por producto; con o sin reponer la cantidad | Igual, con nuestra regla: si cancela el negocio, vuelve todo |
| Cancelar | Cada cocinero escribe su política | Una sola regla para todos (la 3) |
| Entregar en casa | Por código postal, y solo con 50 suscriptores y 5 pedidos hechos; con mensajeros, cerrado | Desde el primer día, con su repartidor |

### Donde podemos ser mejores
- **Cajas surtidas:** en Hotplate la lista no suma los sabores de una caja; hay que pedírselo a soporte. Aquí 6 de pollo y 6 de cerdo se suman solos.
- **Suscripción semanal:** no la tienen. Aquí es C-10.
- **Bloquear a un cliente:** no lo tienen.
- **Todo en español,** y el cliente encuentra la venta por ciudad, sin tener que seguir antes al vendedor.

### Precio, corregido
Hotplate cobra **5 % + 55¢ al cliente y además 2.9 % + 30¢ al cocinero** (el banco). En una docena de $45 son unos **$4.49, no $2.80**. Con el 5 % de LB, lo nuestro son $5.85, banco incluido: el negocio pone
$2.25 (allá $1.69) y el cliente $3.60 (allá $2.80).

Con esto la parte 1 pasa de 20 a 24 horas a **26 a 32, cerca del 65 % de los tokens de una semana** (estimación).

### Se suma a la lista de comprobaciones
12. Lo apartado en un carrito vuelve al vencer, y quien pagó a tiempo no lo pierde.
13. La apertura es a la misma hora para todos, con muchas personas a la vez: nunca se vende de más.
14. La lista de espera avisa en orden y no promete lo que ya no hay.
15. El tope por persona cuenta todos sus pedidos en esa venta.
16. El enlace de pago de un pedido a mano sirve una vez, vence, y aparta la cantidad solo mientras vive.
17. El aviso por mensaje de texto, solo a quien lo aceptó, con su forma de salir.

## Qué se construye

### 1. Pedidos para la próxima apertura
- Ajuste del negocio: **Recibir pedidos cuando estoy cerrado** (apagado, próxima apertura, o hasta 7 o 14 días). Vale para el menú entero, sin tocar plato por plato.
- **Pedidos hasta:** a la hora de abrir, o tantas horas o días antes. Tope de pedidos por día y por media hora.
- El cliente ve «Abre el sábado. Pide desde ahora» y elige día y hora. El carrito dice siempre para qué día es.
- «Cerrado hoy» deja de ser un final: si el negocio lo encendió, se pide; si no, dice cuándo abre.

### 2. Ventas con fecha
- El negocio crea una venta en un minuto: título y foto (puede ser su volante), productos con precio y opciones, **pedidos hasta** (día y hora), **entrega** (uno o varios días, con sus horas), dónde se
  recoge o hasta dónde se lleva, y **cuántos hay** de cada producto. Las horas de la venta valen aunque ese día no abra.
- Los pedidos se aceptan solos mientras quede cantidad. Se cierra sola en su fecha o al agotarse. El negocio puede cerrarla antes, alargarla o subir la cantidad.
- Un pedido puede mezclar sabores: 6 de pollo y 6 de cerdo son una docena.
- **Página de la venta con su enlace** para WhatsApp y Facebook. Se avisa a los seguidores del negocio al publicarla y una vez antes de cerrar.
- **Hacer otra igual:** repite la venta con otra fecha.
- Dónde se ve: en la página del negocio y en la portada de Comida, con las piezas que ya existen; dice el día de entrega, cuándo cierra y cuántos quedan (solo la cifra real).

### 3. Cocinar y repartir
- **Qué cocinar:** la suma por producto y sabor («14 docenas: 8 de cerdo, 6 de pollo»), con sus notas. Se imprime.
- **Quién recoge:** por hora, con nombre, número y pagado o no; se marca entregado con el código.
- **Quién lo recibe en casa:** por código postal, para asignar a su repartidor. Sin DoorDash.
- **Avisar a todos** los de esa venta: un mensaje en la app y en la campana. Recordatorio automático al cliente el día antes.
- **Cancelar la venta:** devuelve todo a todos y les avisa, con una confirmación que dice cuántos y cuánto.

### 4. Super Admin, ayuda y El Compa
Interruptor por ciudad; ver, pausar y cancelar una venta; topes en Configuración; Transacciones con filtro por venta; ayuda ES/EN de cliente, negocio y equipo.

## Reglas recomendadas
| # | Regla | Por qué |
|---|---|---|
| 1 | En una venta con fecha se cobra al pedir. En «próxima apertura», al aceptar, como hoy | En la venta ya hay cantidad y fecha fijas; aceptar 80 uno por uno no sirve |
| 2 | El dinero le llega al negocio después de entregar, nunca antes | Si no cumple, hay con qué devolver |
| 3 | El cliente cancela gratis hasta que cierran los pedidos; después, solo el negocio y con devolución completa | El negocio ya compró |
| 4 | Si nadie recoge, la comida estaba hecha: no se devuelve, y se dice antes de pagar | Igual que hoy en Comida |
| 5 | La fecha no se mueve con pedidos dentro: se propone otra, y quien no la quiera recupera todo | Quien compró para el 24 no lo quiere el 26 |
| 6 | La cocina en casa necesita el permiso de su estado para publicar una venta, como hoy | Decisión DH |
| 7 | Nada con alcohol (el coquito, solo «sin alcohol») | Sigue apagado hasta el abogado |
| 8 | En el plan gratis cuentan para los 10 pedidos al mes, y la venta lo avisa al crearla | Es el tope de hoy; cambiarlo es decisión aparte |
| 9 | Hasta 60 días adelante | El tope de los encargos |

## Piezas, en serie
| Pieza | Qué | Quién | Horas |
|---|---|---|---|
| F-1 | Próxima apertura: motor, cobro, plazos y pantallas | Opus y Sonnet | 4 a 5 |
| F-2 | Ventas con fecha: base, cantidad por producto, cobro, cancelar y devolver | Opus | 5 a 6 |
| F-3 | Panel: crear, cerrar, listas y avisar a todos | Sonnet | 5 a 6 |
| F-4 | Cliente: página, enlace, pagar y seguir | Sonnet | 3 a 4 |
| F-5 | Super Admin, ayuda, recorrido y capturas | Sonnet | 3 |

**Total: 26 a 32 horas y cerca del 65 % de los tokens de una semana** (estimación, con lo sumado de Hotplate). Dinero y datos los lee otro modelo antes y después, en una ronda.
Orden: la parte 1 arranca el 26 dic, en paralelo con el cierre de Hogar (LE); si las dos necesitan subir o probar a la vez, pasa primero Hogar. Migraciones: F-1, 1390 a 1399; F-2 y F-3, 1400 a 1429.

## Lista de comprobaciones
1. Dos personas piden la última docena a la vez: entra una.
2. Un pedido justo al cerrar: el servidor decide con la hora del negocio.
3. Quien estaba pagando cuando se agotó: no se le cobra y se le dice.
4. Cancelar la venta con pedidos cobrados: vuelve todo una sola vez a cada uno, también si el servidor se cae a mitad.
5. Un pedido de la venta no descuenta el inventario del menú de hoy ni sale en Cocina antes de su día.
6. Cambio de hora, medianoche y horario que cruza la medianoche.
7. Negocio que se oculta, se suspende, cierra o pierde el permiso con una venta abierta.
8. Quién ve las listas: solo quien tiene «Hoy y pedidos»; el repartidor, solo lo suyo.
9. El aviso a todos no enseña a un cliente los datos de otro.
10. Un carrito no mezcla una venta con el menú de hoy: lo dice y ofrece hacer dos pedidos.
11. Encargos que ya existen: siguen igual, sin cambios para quien los usa.

## Qué no entra
Suscripción semanal que se renueva sola (C-10), mínimo de ventas para que salga, ruta con varias paradas ordenada en el mapa, DoorDash, y otras categorías: el motor queda listo para Tiendas y Fiestas.

## La lista cerrada: todo lo que falta de Comida
Comprobado contra el código de `claude/integracion` el 26 dic (búsqueda, no recorrido): del plan `comida-completa.md` (EA) esto no está construido. Cada parte empieza por su plan de una página,
con lo que ya exista confirmado antes de construir. Los % son del plan de EA; los marcados con ~ se calcularon ahora.

| Parte | Mandatos | Qué deja hecho | % tokens |
|---|---|---|---|
| **1. Pedir con tiempo** | F-1 a F-5 (este plan) | próxima apertura y ventas con fecha, como Hotplate | ~65 |
| **2. Cocina casera, pastel y camión** | C-7c, C-10, C-9 | pastel a la medida con precio del negocio; comida por semana con su corte; semana, parada y mapa del camión | 45 |
| **3. Catering y mesa** | C-8a, C-8b, C-11b | catering con propuesta, depósito y resto; chef y barra sin alcohol; ver, pedir y pagar con el QR de la mesa | 43 |
| **4. Pedir y cocinar mejor, y cierre** | resto de C-7a, C-7b, C-4b, piezas 9 y 10 de C-6, C-12 | propina al recoger, repetir en un toque, para otra persona, envío por distancia; Apple Pay, Google Pay y Cash App; ticket impreso, estaciones y tope por franja; combos y libras enganchados al pago; informes y recorrido final | ~50 |

**Total: cerca del 205 % de los tokens de una semana.** Fuera de la lista: C-13 (alcohol), que espera al abogado, y DoorDash, que espera su acceso. C-9 y C-8a comparten contratar el camión para un evento: esa
parte va en la 3. C-10 usa el motor de planes de Hogar (H-5) y por eso va después de cerrarlo.

## Las pantallas del cliente (F-4), vistas en dos tiendas reales
Capturas del fundador, 26 dic 2026. **Al fundador no le gusta el diseño de Hotplate: son referencia de qué hace cada pantalla, nunca de cómo se ve.** Nada de sus fondos de color, sus tarjetas ni su barra. El aspecto sale de
nuestro sistema de diseño, limpio y con el espacio bien usado, como DoorDash (lo que él pidió); cada pantalla se le enseña en captura y espera su OK antes de conectarse. El dibujo es el nuestro y la ficha del negocio no cambia de diseño: la venta entra en ella como una pieza más.

| Paso | Cómo es en Hotplate | Nosotros |
|---|---|---|
| Página del negocio | Foto, nombre, estrellas, texto corto que se abre, botón «avísame» y la venta de ahora en una tarjeta: foto, días, lugar y pedir | Igual, dentro de la ficha |
| Sin venta programada | Lo dice y ofrece avisar de la próxima | Igual |
| Más abajo | Preguntas frecuentes, ventas pasadas y reseñas con lo que pidió cada persona | Igual; las reseñas, las que ya tenemos |
| La venta | Portada con título, días y lugar; secciones que se quedan arriba al bajar; productos de dos en dos, con foto, precio y «quedan 7» | Igual |
| Agregar | Al ponerlo en el carrito, «quedan 7» pasa a «quedan 6» para todos y sale la barra: carrito, reloj y cantidad | Igual |
| Carrito | Hoja con lo elegido, más y menos, subtotal, reloj y un solo botón: elegir hora y pagar | Igual |
| Pagar | Tres pasos (datos, hora, pago) con el reloj siempre arriba | Dos: hora y pago. Los datos ya están en la cuenta |

Lo que se vio flojo y aquí se hace bien:
- **Días que ya pasaron.** La tarjeta seguía anunciando los tres primeros días de la venta, pasados hacía más de dos semanas. Aquí sale siempre el próximo día que todavía se puede pedir.
- **El total no se explica.** Subía $2.86 sobre el subtotal mientras la línea de cargos pedía elegir el lugar. Aquí cada cargo va en su línea antes de pagar.
- **La dirección de una casa.** Se veía completa antes de comprar. Aquí se mantiene la regla que ya existe: antes, la zona; la exacta, al confirmarse el pedido.
- **Producto sin foto.** Deja la cuadrícula dispareja. Aquí la tarjeta mide lo mismo con foto o sin ella.
- **Aceptar publicidad al pagar.** Va en la misma línea que los avisos del pedido. Aquí son dos permisos, y el de promociones empieza apagado.
- **Avisar a todos a la vez.** Una tienda con más de 22,000 seguidores apagó los avisos porque casi nadie alcanzaba. Aquí el tope por pedido se ofrece al crear la venta y quien no alcanza entra en la lista de espera.
- **Cambiar la hora.** Allá hay que escribirle al negocio. Aquí el cliente cambia la hora solo, el mismo día y mientras haya sitio, hasta que cierran los pedidos; el día no se cambia.

Se suma a la lista de comprobaciones: 18, la tarjeta nunca enseña un día pasado; 19, la dirección de quien vende desde su casa no viaja al teléfono antes de confirmarse el pedido; 20, los cargos suman exactamente el total; 21, pagar sin
aceptar promociones no apunta a nadie; 22, cambiar la hora respeta el tope de esa hora y no cambia lo cobrado.

_Sin ver: elegir la hora y el pago de Hotplate, que piden un teléfono real. No hace falta: sus reglas están confirmadas arriba._
