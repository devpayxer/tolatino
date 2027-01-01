# Pantallas de Comida (partes 3 y 4): dibujos para aprobar

Dibujos que se tocan, no código de la app. Se apoyan en el modelo aprobado (`../cliente-limpio/`): lo copian sin tocarlo, le aplican los
cambios de `tanda-N/cambios.mjs` (cada texto a cambiar tiene que salir una sola vez, o no construye) y le suman lo nuevo.

- `comun.js`: el idioma. Cada texto pasa por aquí; en inglés busca su par en `tanda-N/en.js` y lo que falte se anota en `window.FALTA`.
- `cabecera.css`: cabecera fija con la flecha debajo (MT, MS) y los pocos ajustes que pide lo nuevo, con piezas que ya existen.
- `tanda-N/nuevas.jsx`: lo que se añade. `casos.js`: cada caso listo para mirar (se abre con `#id`). `en.js`: el inglés.

Construir: `node construye.mjs 1 <carpeta> <salida>`. La carpeta lleva `node_modules` (esbuild 0.25, react y react-dom 18.3) e `imgs.js`.
Las imágenes (8 MB) no van al repositorio: `sacar.py` las saca del `app.js` publicado del modelo aprobado.

## Tanda 1: comida, parte 4, cliente (pantallas 1 a 5)
Propina al recoger y después · es para otra persona · envío según la distancia · Apple Pay, Google Pay y Cash App · volver a pedir ·
horas llenas · recibo con combo y libras. 33 casos. Vistos uno a uno en teléfono y computadora, en español e inglés. La página del
negocio y lo demás ya aprobado siguen solo en español.

Se comparó con (BU): **DoorDash** (propina después desde el pedido, regalar un pedido con el teléfono de quien recibe), **Uber Eats**
(propina después desde el historial, repetir desde la lista; esto último, sin página oficial que lo confirme) y **Toast** (tope de la cocina cada 15 min, zonas de envío, combos).

Lo que el motor todavía no da y estas pantallas necesitan:
1. Las horas llenas: hoy `lib/pedir.ts` las quita de la lista; para verlas tachadas hay que devolverlas marcadas.
2. Millas, envío y mínimo de cada dirección guardada: hoy solo de la escogida.
3. Las acciones que llaman a la propina después, a repetir y a las carteras; y los campos de «otra persona» en el envío del pedido.
4. El botón oficial de cada cartera, que sus marcas exigen: aquí va un icono genérico.
5. La propina después en el recibo que llega por correo: hoy solo trae la del pedido.
6. Repetir con el negocio cerrado dice que está cerrado, pero no cuándo abre.

## Tanda 2: comida, parte 4, negocio (pantallas 6 a 13)
Ticket · cocina por estación y pantalla final · estaciones y sus platos · tope cada 15 minutos · envío por distancia · cierre del día ·
informes · clientes, con su ficha y su nota. 43 casos, en teléfono y computadora, en español e inglés.

Se apoya en el «Panel del negocio» aprobado (artifact 3BR39AuQctNYKqwFmyR7G4, versión 1798428940-9e88), sin tocarlo.
Construir: `node construye-panel.mjs 2 <carpeta> <salida>`. La carpeta lleva los cuatro archivos publicados de ese artifact: `index.html`,
`img.js`, `react.js` y `react-dom.js`. `cambios.mjs` es lo que cambia de su plantilla; `nuevas.js`, la lógica; `datos.js`, los pedidos
inventados que alimentan a la vez el cierre y los informes; `casos.js`, los casos; `en.js`, el inglés.

Dónde vive cada una, sin menú nuevo: el ticket, dentro del pedido; la cocina, en Pedidos; estaciones y tope, en Menú › Cocina (y la estación,
también dentro del plato); los tramos, en Delivery; cierre e informes, en Cobros; la ficha, en Clientes. Las barras de los informes son la barra de avance del panel, quieta.

Se comparó con (BU): **Toast** (cada plato a su estación y una pantalla final; tope por pedidos o por platos cada 15 minutos), **Square**
(cierre por día del negocio, con lo abierto aparte; visitas, gasto y notas del cliente) y **DoorDash** (ventas por hora, pedido promedio).

Lo que el motor todavía no da o hace distinto:
1. El ticket: la hoja que se imprime (el motor da los datos).
2. «Lleva Clientes» en Equipo es un permiso aparte en el panel aprobado; el motor abre clientes y notas a quien atiende pedidos.
3. El motor no dice si el negocio cambió de dueño: las dos líneas que lo explican necesitan ese dato.
4. Los nombres en Clientes van como los da el motor («María G.»); el panel aprobado los ponía enteros.
5. Volver a un solo precio de envío borra los tramos: al prenderlo otra vez se empieza de nuevo.
6. «Gratis desde» existe en la app y no está en el panel aprobado; aquí tampoco se dibuja.

Aprobada tal cual (MY), con tres reglas para cuando se conecte:
1. Al vender el negocio, el dueño nuevo empieza con sus propios clientes: no ve los de antes ni sus notas.
2. Clientes y notas van con un permiso aparte, «Clientes», no con el de Pedidos. Cambia permisos del motor: lo escribe Opus y lo revisa otro modelo.
3. Los nombres: «María G.» en Clientes y completos dentro del pedido abierto. El ticket sale por la ventana de imprimir.

## Tanda 1b: el pedido en camino, recoger y entregado (MW, MZ, NF)
Cambia una pantalla ya aprobada: el pedido. 56 casos (46 del cliente y 10 del negocio), en teléfono y computadora, en español e inglés.
Construir: `node construye.mjs 1b/cliente <carpeta> <salida>` y `node construye-panel.mjs 1b/negocio <carpeta del panel> <salida>/negocio`.
El cliente va sobre la tanda 1 y el negocio sobre la 2; un solo enlace, con el panel dentro.

Piezas nuevas, porque no había: **la hoja que se sube y baja** (dedo, teclado o botón; en computadora es la columna de al lado) y **la línea de
pasos con icono y hora**. Las etiquetas negras del mapa también son nuevas. Lo demás son piezas aprobadas.

Se comparó con (BU, NC): **DoorDash** (mapa con hoja, barra de cuatro pasos, recoger con «enseñar» y «ya lo recogí»), **Uber Eats**
(indicaciones mientras viene), **Careem** y **Talabat** («a tiempo» junto a la hora, pasos con su hora), **Erewhon** (línea del negocio para recoger).

De `referencia/recorridos-comida.md`, recorridos 2 y 3:
- Copiado: una sola pantalla que cambia de título y avanza la barra; quién lo lleva antes de salir; entregado con la hora real; calificar por separado
  a quien lo llevó y al negocio; el fallo con qué pasó, cuánto vuelve, a dónde y cuándo; recoger con «Enseñar al personal», «Ya lo recogí» y su confirmación; a pie o en carro.
- No copiado: pulgar, créditos, juegos, añadir platos o de otra tienda, rehacer gratis (nuevo), compartir la entrega (sin decidir), la pantalla
  bloqueada (NH), «está en el local» (el motor no lo sabe) y las tres caras al reabrir (ya están las estrellas). «Pásalo a recoger» (NG) va en la 1c.

Lo que el motor todavía no da:
1. Mapa: la ruta, los minutos y el punto del local. Hoy solo da la última posición desde «Recogí». El servidor de rutas ya existe.
2. «A tiempo» o «Va con retraso» junto a la hora: los datos están (hora prometida y minutos extra); falta enseñarlos así.
3. Foto de la bolsa al recogerla: hoy solo en Mandaos. Lleva permisos y cuánto se guarda.
4. Estrellas y entregas de quien reparte para un negocio: hoy solo en Mandaos. El promedio sale desde 5 calificaciones.
5. Propina mientras viene: hoy, una al pedir y otra después de entregar. Aquí se apunta y se cobra al entregar con la misma «propina después».
6. Cambiar apartamento e indicaciones con el pedido hecho, y avisar a quien lo lleva.
7. Recoger: ubicación de quien viene, minutos, «Ya llegué» y dónde está. Dato personal nuevo: solo la última posición, se borra al recoger,
   cancelar o parar; el negocio ve los minutos, nunca el punto. En la web se para al cerrar la pantalla; en la app, con el teléfono bloqueado.
8. Escribir y llamar a quien lo llevó después de entregar: hoy se corta al entregar. Haría falta una ventana corta.
9. La hoja para el personal. La línea de dónde se recoge ya existe (`pickup_note`); falta en el panel aprobado y que no acepte teléfonos.
10. Los motivos fijos de la calificación, y que salga una sola vez.

Aprobada el 1 de enero (NM), con cuatro reglas: la propina mientras viene se apunta y se cobra al entregar; la de después es +$1, +$2, +$5 u otra, en
vez de los porcentajes de la tanda 1; escribir o llamar a quien lo llevó, hasta 1 hora después; la ubicación de quien recoge, como está arriba.
Retoque al aprobar: el mapa de quien viene a recoger ya no deja una calle blanca pegada al borde.

## Tanda 1c: ayuda con el pedido, devolución al momento y pasar a recoger (MY, NA, NG)
Cambia dos pantallas ya aprobadas: la ayuda del pedido y la hoja de cancelar. 54 casos: 35 del cliente, 13 del negocio y 6 del Super Admin, en
teléfono y computadora, en español e inglés. Un solo enlace, con el panel y el Super Admin dentro.

Construir: `node construye.mjs 1c/cliente <carpeta> <salida>`, `node construye-panel.mjs 1c/negocio <carpeta del panel> <salida>/negocio` y
`node tanda-1c/admin/construye.mjs <carpeta> <salida>/admin`. Las tandas ya se apilan de más de una en una (1c sobre 1b sobre 1). El Super Admin usa
sus piezas de verdad (`packages/ui`: `AdminBar`, `AdminNav`, `PanelBloques`), sin copiarlas.

Se comparó con (BU), por `referencia/recorridos-comida.md` 4, 4b y 5: **DoorDash** (resultado con monto, destino y fecha; el «no» con su motivo),
**7-Eleven** y **Walmart** (artículos con cuántos y qué pasó; el monto antes de enviar), **Instacart** (plato en $0 con el precio tachado; ofrecer
otra salida antes de cancelar) y **Grubhub** («¿se resolvió?»).
- Copiado: escoger artículos o todo el pedido, una hoja por artículo, foto, repaso con el monto, resultado, renglón en $0.
- No copiado: 24 horas de límite, crédito en vez de dinero, texto obligatorio, chat como único camino.

Reglas que se ven en el dibujo:
- Al momento: con tarjeta, con foto, platos enteros y hasta $15 con el impuesto. Lo demás lo contesta el negocio. Al cliente nunca se le dice por
  qué fue por un camino o por el otro. «No llegó» pide foto solo si se quiere el dinero al momento; sin foto, contesta el negocio.
- Alergia, malestar o algo en la comida: siempre a una persona.
- Un ingrediente que falta o un tamaño equivocado no tiene precio propio: decide el negocio.
- El negocio tiene 14 días para reclamar (EA, que NA no cambió; el tope sí: de $20 a $15). Si fue culpa de DoorDash, no la paga el negocio.
- «Ayuda» en el pedido sigue abriendo El Compa (MD); «Algo no está bien» lleva a estas pantallas.
- Pasar a recoger: vuelven el envío y la propina de quien lo lleva. Si alguien lo tomó justo antes, no cambia nada.

Lo que el motor todavía no da:
1. Qué pasó y cuántos por plato: hoy hay un solo motivo para toda la solicitud. Falta también «tamaño» y «le falta algo», con cuál.
2. Foto en la ayuda de un pedido normal: hoy solo en los encargos.
3. El monto calculado por plato, con su parte del cupón y del impuesto: hoy el negocio lo escribe a mano.
4. La devolución al momento entera: tope, límite por persona, interruptor y que no se cruce con otra devolución del mismo pedido.
5. Reclamar una devolución, decidirla y que la ponga To'Latino. Hay una devolución que no toca lo del negocio, pero solo para Drive.
6. El motivo de salud, directo a una persona y sin pasar por el negocio.
7. El recibo con el plato en $0 y lo que quedó pagando.
8. «¿Se resolvió?» en la ayuda del pedido: Soporte ya guarda sí o no.
9. Pasar de entrega a recoger con el pedido hecho: comprobar otra vez que nadie lo tomó, devolver envío y propina, y avisar al negocio.
10. «Devuelto al momento» aparte en el cierre del día: hoy es una sola línea, «Devuelto».

Aprobada el 1 de enero (NN), con cuatro reglas: «no llegó un plato» vuelve al momento con foto de lo que sí llegó; un ingrediente o un tamaño, lo
decide el negocio; si el negocio reclama y gana, lo paga To'Latino y al cliente no se le dice; «¿Se resolvió?» es solo sí o no. Retoque al
aprobar: fuera las estrellas.

## Tanda 3: comida, parte 3, la mesa con código QR (cliente 12 a 17, negocio 25 a 27)
Cliente: la carta de la mesa · tu ronda · la cuenta de la mesa · pagar (todo, lo mío, partes iguales) · pagado · no se puede. Negocio: mesas y
códigos · mesas ahora · la cuenta de una mesa. 68 casos (40 y 28), en teléfono y computadora, en español e inglés.

Va en dos dibujos dentro de un solo enlace: `tanda-3/cliente` sobre la tanda 1 y `tanda-3/negocio` sobre la tanda 2 (`BASE` en su `cambios.mjs`).
El del cliente lleva la lista y abre el panel dentro. Construir, con la misma carpeta de siempre:
`node construye.mjs 3/cliente <carpeta> <salida>` y `node construye-panel.mjs 3/negocio <carpeta del panel> <salida>/negocio`.

Dónde vive en el panel, sin menú nuevo: las mesas y sus códigos, en Menú › Mesas; las mesas abiertas y su cuenta, en Pedidos › Mesas.
El código QR del dibujo no abre nada.

Se comparó con (BU): **Toast** (un código por mesa, se pide y se vuelve a pedir en la misma cuenta, partes iguales, recibo propio y opinión al
terminar), **Square** (cada código atado a su mesa, cuenta abierta que se paga antes de irse) y **sunday** (pagar lo tuyo o una parte, con propina
y recibo al momento; cobra un cargo al cliente, que aquí no existe).

Con la decisión ND (1 de enero) y las ideas de `referencia/` (parte A, recorridos 6b y 6c):
- La tarjeta se guarda al mandar la primera ronda. El aviso va pegado al botón, siempre a la vista. Quien paga en efectivo pide con el mesero.
- Si se fueron, el negocio toca «Cobrar a su tarjeta»: ve el monto de cada persona, escoge a quién y confirma. Solo lo suyo, con impuesto y sin
  propina. A la persona le llega el recibo y puede reclamar. Si la tarjeta no pasa, queda «Sin pagar» como antes.
- Copiado: sumarse a la cuenta abierta, sumar a otro desde tu teléfono (código o enlace), la cuenta por persona, «Pagado $X de $Y», «Solo lo mío»
  marcado de entrada, propina de $1 en $1, «Algo de aquí no es mío» (avisa, no quita), tope de cuenta, y el nombre que no cambia el código.
- No copiado: teclear el total, deslizar para pagar, pagar «un monto que yo escriba», dividir por asiento, el reloj de 20 minutos y pedir el
  teléfono antes de la carta. La marca «Listo» del pedido en grupo es aquí «Ya pagó»: cada quien manda su propia ronda.
- Pieza nueva: la barra de «Pagado». No había una de avance continuo.

Lo que el motor todavía no da:
1. Con un código viejo no dice de qué negocio era: por eso el botón es «Buscar el negocio» y no «Ver la carta».
2. La opinión al pagar en la mesa: hoy una cuenta de mesa no cuenta como visita verificada.
3. El recibo de la mesa por correo.
4. Qué platos no se piden desde la mesa (alcohol, combos, encargos): hoy se sabe al mandar; la carta necesita la marca antes.
5. Los avisos llevan a la página del negocio y a «Hoy», porque estas pantallas no existían: hay que apuntarlos aquí.
6. La hoja para imprimir el código.
7. Apple Pay, Google Pay y Cash App en la mesa: hoy solo tarjeta guardada.
8. La comisión de cada pago en la cuenta que ve el negocio.
9. Todo ND: hoy la mesa no guarda tarjeta. Guardarla con su aviso y permiso, cobrarla después sin la persona delante, recibo, y cuándo se olvida.
10. Lo que debe cada persona si otra pagó de más o en partes iguales. En el dibujo se reparte lo que falta en proporción, nunca más de lo que falta.
11. Reclamar el cobro de una mesa por la Ayuda.
12. «Algo de aquí no es mío», el tope de cuenta y sumarse a la mesa antes de pedir.

Aprobada el 1 de enero (NO), con tres reglas: se puede cobrar a la tarjeta de quien se fue hasta 24 horas después de cerrar la cuenta, y luego la
tarjeta se olvida; lo que falta se reparte en proporción a lo que pidió cada quien, nunca más de lo que falta; y cobrar a su tarjeta es solo para
el dueño y el encargado. Agregado al dibujo: hasta qué hora se puede, lo que se ve pasadas las 24 horas y lo que ve el resto del equipo.

## Tanda 4: comida, parte 3, catering, chef, barra y camión (cliente 1 a 11)
Por dónde se entra («Para un evento» en Comida y en la página del negocio) · la lista de precios · pedir la propuesta · tu solicitud · la
propuesta · apartar la fecha · tu evento · el resto no pasó · cambiar · cancelar · propina · el chef de cada semana. 53 casos, en teléfono y
computadora, en español e inglés. `tanda-4/cliente` sobre la tanda 1. Construir: `node construye.mjs 4/cliente <carpeta> <salida>`.

Se comparó con (BU): **ezCater** y **CaterCow** (primero cuántas personas; cuántas bandejas hacen falta), **DoorDash** y **Uber Eats** (puerta
aparte y tamaños de grupo), **Take a Chef** y **Thumbtack** (propuesta escrita, preguntar antes de aceptar, quién va) y **Roaming Hunger**
(camión por horas).
- Copiado: personas antes que platos, «Para 40: 4 bandejas», qué incluye y qué no, preguntar antes de aceptar, antes y después al cambiar,
  ofrecer cambiar la fecha al cancelar, y otros negocios con tus datos ya puestos cuando uno no puede.
- No copiado: carrito directo para eventos (aquí siempre hay propuesta), pedir a varios a la vez, cambiar personas pasado el plazo, sumar extras
  al final y cobrar por mover la fecha. El motor no lo permite o no está decidido.

Reglas que se ven, tal como las hace el motor: contestan en 24 horas; la propuesta vale 5 días o hasta que empieza el evento; hasta 3 solicitudes
abiertas; depósito al aceptar y el resto solo en el plazo, con aviso un día antes; si falta poco se paga todo; si la tarjeta no pasa hay 24 horas;
con todo pagado ya no se cambia; propina de $1 a $1,000, una por evento, hasta 7 días; en el plan semanal no hay depósito. «No me siento seguro» sale desde una hora antes hasta
24 horas después. «Ayuda» abre El Compa.

Lo que el motor todavía no da:
1. «No incluye» aparte en la propuesta: hoy solo hay «Incluye».
2. «Van en camino» y su aviso.
3. «No han llegado»: hoy el evento solo lo cancela el equipo a mano; falta la razón en la Ayuda y su plazo.
4. «Otros que pueden ese día», con fecha, personas y alergias ya puestas.
5. La puerta «Para un evento», con filtro por clase y por número de personas.
6. Cuántas bandejas hacen falta: es una cuenta de la pantalla con el dato «alcanza para» de cada plato.

## Tanda 5: comida, parte 3, eventos en el panel del negocio (18 a 24)
Ajustes por clase · lo que ofreces y para cuántos alcanza · solicitudes · una solicitud · hacer la propuesta · evento confirmado · chef cada
semana. 54 casos, en teléfono y computadora, en español e inglés. `tanda-5/negocio` sobre la tanda 3.
Construir: `node construye-panel.mjs 5/negocio <carpeta del panel> <salida>`.

Dónde vive, sin menú nuevo: en «Catering», que ya estaba en Agregar función del panel aprobado. Dentro: Eventos, Cada semana (solo chef) y
Ajustes. Lo que espera respuesta sale también en Inicio. Ningún componente nuevo; la alergia usa el aviso de siempre, en rojo. Es la misma Laura de la tanda 4: EP-118, $912.66.

Se comparó con (BU, NC): **ezCater** (ajustes por renglón con su «Cambiar»; tiempo mínimo; pide contestar rápido), **Toast** (propuesta por
líneas, depósito y resto en la misma cuenta, volver a mandar lo cambiado) y **Take a Chef** (qué incluye el precio, quién va).
- Copiado: el tiempo que queda a la vista; la propuesta se arma sola con lo que la persona marcó; copiar una anterior; depósito, resto, comisión y
  lo que te queda antes de mandar; «Vamos en camino».
- No copiado: aceptar sola y los 15 minutos (aquí son 24 horas y el precio lo pone el negocio), firma y contrato, factura por correo.

Reglas que se ven, tal como las hace el motor: los límites de cada ajuste; comisión de 10 % de cada pago y propina entera; impuesto y total los
calcula la base (6 % en el ejemplo); nada con alcohol; otra fecha se avisa siempre; si falta poco se paga todo; el depósito no cambia con el
cambio; un cambio se contesta hasta el plazo, y si no, todo queda como estaba; la dirección sale al confirmarse y se cierra 12 horas después; si cancela el negocio vuelve todo; si cancela
tarde la persona, queda el depósito menos su comisión; quien va necesita foto en Equipo; quien no lleva Cobros no ve los pagos.

Lo que el motor todavía no da:
1. Las horas que quedan para contestar: están guardadas, pero no llegan al panel.
2. «Falta el permiso»: hoy esa clase no sale en la lista, sin decir por qué.
3. Copiar una propuesta anterior y los eventos que ya pasaron: el panel solo recibe los abiertos.
4. «Vamos en camino» y su aviso (lo mismo que en la tanda 4).
5. Próximas visitas del chef: el panel recibe solo la primera.
Solo de pantalla, sin motor: armar las cantidades con «alcanza para» y avisar que ese día ya hay otro evento.

No se dibujaron, porque no están decididos ni existen: tope de eventos por día, días cerrados y calendario.
En el dibujo la foto del equipo es su inicial, como en Equipo.

## Tanda 6: comida, Super Admin (parte 4, pantallas 14 a 16; parte 3, pantallas 28 a 31)
Ajustes de pedidos y entrega de un negocio · interruptores, plazos y comisiones · el pedido en Transacciones, con su cartera y su propina de
después · eventos · chef cada semana · mesa con código QR. 33 casos, en teléfono y computadora, en español e inglés.

Hecha con las piezas del Super Admin de la app (`packages/ui/src`), sin ninguna nueva. Construir:
`node tanda-6/admin/construye.mjs <carpeta con node_modules> <salida>`. Todo está en `admin.jsx`.

Dónde vive cada una, sin menú nuevo: 14, 28, 29 y 30, dentro del negocio (Negocios 360°, pestaña «Lo que vende»); 15 y 31, juntas en
Sistema (Flags y Configuración) y en Planes (Comisiones); 16, en la lista de Transacciones.

Se comparó con (BU): **Stripe** (devolver entero o una parte, con motivo de una lista y nota) y **Shopify** (cancelar dice qué se devuelve
y pide motivo; queda en la historia del pedido). De las dos se toma el orden: qué pasa con el dinero, motivo, confirmar. No se copió: avisar
o no a la persona, que Shopify deja escoger (aquí se avisa siempre que el motor avisa), ni cancelar en tanda.

Lo que el motor todavía no da:
1. Pausar los eventos de un negocio y reanudarlos. Lo pide el plan en la 28; hoy el equipo solo cancela un evento o pausa un plan de cada semana.
2. Cuando cancela el equipo, el aviso a la persona dice «{negocio} canceló tu evento»: falta uno que diga que fue To'Latino.
3. En Flags la app enseña la clave; aquí va un nombre claro con la clave debajo. Son solo textos.

Las filas de los interruptores y de Configuración van solas para verlas; en la app entran en sus secciones de siempre, con las demás.

## Tanda 1d, cliente: lo que faltaba para pedir
Filas C-5, 9, 11, 21, 22, 48, 55, 63, 64, 66, 95, 96, 97, 112 y 115 del inventario. 64 casos, en teléfono y computadora, en español e inglés. Se
dibuja sobre la 1c; lo aprobado queda igual y cada cosa entra donde ya se pide, sin menú nuevo salvo «Mis cupones» en la cuenta.
Construir: `node construye.mjs 1d/cliente <carpeta> <salida>`.

Dónde vive cada una: «Pide otra vez» y el aviso de cupones, en la lista de Comida · «Mis cupones», en la cuenta y en la hoja de cupón · «Se piden
juntos» y «Si algo se acaba», en Pagar · tipo de lugar, apartamento y código, en la dirección · «Cómo contactarme», en el perfil · los diez
segundos, al tocar «Hacer pedido» · dirección, tarjeta, compartir, cambio de plato y otros negocios, en el pedido · traducir, en el chat de quien
lo lleva · recuperar con el correo, en la hoja de entrar. Después se sumó la
hoja para escoger un combo y las libras (C-22), al tocar el plato en el menú: lo que se paga y el recibo ya estaban en la tanda 1. Un plato que se
acabó sale apagado dentro del combo, y si falta una parte lo dice ahí mismo.

Se comparó con (BU), por `referencia/` y Mobbin iOS:
- **Uber Eats**: segundos para volver al enviar, cambiar la tarjeta y la dirección en curso, compartir el seguimiento, «se piden juntos», preferencia
  de contacto, recuperar la cuenta. **DoorDash**: cupones con su vencimiento, repetir desde la portada, código de la entrada, traducir el chat.
- **Amazon** y **Bolt Food**: tipo de lugar, y el código en su propia casilla. **foodpanda**: el cupón que no sirve dice por qué.
- Copiado: lo de arriba. No copiado: el mapa en el enlace compartido, cobrar la diferencia si el plato nuevo cuesta más, llenar la portada de
  ofertas, sugerir platos de otros negocios. «Ofrecer otros si no contestan» no se vio en ninguna de las dos: sale de la lista que ya tenemos. Los
  segundos para volver solo se vieron en Uber Eats.

Reglas que se ven en el dibujo (donde faltaba decidir, va lo más seguro):
- Al enviar hay 10 segundos para volver. En ellos no se aparta ni se cobra. El pedido sale al terminar aunque se cierre la app: lo cuenta el
  servidor, no la pantalla, y solo «Volver» lo para. Con Apple Pay, Google Pay y Cash App no sale: ya confirman.
- La dirección se cambia hasta que sale, y solo si el envío cuesta igual o menos; si cuesta menos, vuelve la diferencia. Con DoorDash, no.
- La tarjeta se cambia antes de que acepten: se aparta en la nueva y luego se suelta la otra. Si la nueva no pasa, el pedido sigue igual.
- Un plato que se acaba: el cliente nunca paga más. Tiene 10 minutos; si no contesta, se quita y se le devuelve. Si era lo único, se cancela todo.
- El enlace compartido enseña pasos, hora y negocio. No enseña dirección, mapa, código ni platos, y se cierra al entregar.
- El código de la entrada solo lo ve quien lo lleva, mientras lo lleva. Con «Solo por mensaje» no sale «Llámame».
- Recuperar la cuenta: código al correo, número nuevo, 24 horas de espera con aviso al número de antes y «No fui yo».

Ya existía y no se dibuja como nuevo: vencer a los 10 minutos sin cobro; traducir el chat con el negocio; las frases rápidas de quien lo lleva;
cambiar la tarjeta cuando aceptaron y el banco no deja cobrar; cupones de seguidores y por monedas.

Lo que el motor todavía no da:
1. Tipo de lugar, edificio y código de la entrada en la dirección (hoy, apartamento sin aviso y nota libre).
2. Cambiar dirección o indicaciones de un pedido enviado, y devolver la diferencia del envío.
3. Los segundos para volver, contados en el servidor: hoy se envía de una.
4. «Pide otra vez»: el motor está hecho y apagado (`comida.repetir`); falta la fila.
5. Una lista de «mis cupones» que junte los de seguidores, y decir en Pagar por qué uno no sirve.
6. El enlace público del seguimiento, con su cierre, cuando reparte el negocio.
7. Los negocios parecidos, abiertos y que lleguen a la dirección, al vencer un pedido.
8. Traducir lo que escribe quien lo lleva (hoy solo las frases rápidas).
9. Cambiar la tarjeta mientras el pedido espera respuesta.
10. Recuperar la cuenta con el correo, entera.
11. Qué platos se piden juntos.
12. «Cómo contactarme» y «no oigo», y que lo lean el negocio y quien lo lleva.
13. «Si algo se acaba» y el cambio de plato con el pedido aceptado (Mercados sí lo tiene), con su devolución por plato y su impuesto.

Preguntas abiertas, con recomendación: (1) si la app se cierra en los 10 segundos, ¿se envía? Decidido: sí. (2) Si la dirección nueva cuesta más, ¿se cobra la
diferencia? Por ahora no. (3) ¿Mapa en el enlace compartido? No. (4) Si se acaba un plato, ¿puede cancelar todo sin costo? Decidido: sí, mientras
espera su respuesta; está debajo de «No, quítalo».
(5) ¿24 horas para recuperar? Sí. (6) ¿Traducir solo el chat de quien lo lleva? Decidido: sí, y se traduce solo, con «Ver original».

## Tanda 1d, negocio: lo que faltaba para vender
Filas N-7, 11, 23, 32, 52, 63, 70, 75 y 76 del inventario, y C-22. 67 casos, en teléfono y computadora, en español e inglés. Se dibuja sobre la 1c
del negocio; lo aprobado queda igual. El ticket (N-36) no se repite: está en la tanda 2.
Construir: `node construye-panel.mjs 1d/negocio <carpeta del panel> <salida>`.

Dónde vive cada una: «Te falta para vender» y el pedido de prueba, en Inicio · «Si no contestas», dentro de «¿Estás recibiendo?» · «Se acabó algo»,
en un pedido que se está preparando · «Combos» y «Descuentos», dos pestañas más en Menú · «Por libra», en la hoja del plato · «Enlace para pedir»,
en Mi página · «Estado de cuenta» y el 1099-K, una pestaña más en Cobros. No hay menú nuevo.

Se comparó con (BU), por las referencias ya guardadas del inventario:
- **DoorDash**: revisar la tienda antes de abrir, avisar por teléfono, pausar cuando el local no responde, descuentos propios, pedir desde la web del
  negocio, estado de cuenta del mes y su 1099-K. **Uber Eats**: la pausa por pedidos sin aceptar, cambiar un plato con el pedido aceptado, ofertas,
  combos, enlace para pedir y archivo para el contador. **Toast**: las partes del combo, como ya las tiene nuestro editor.
- Copiado: la pausa que vuelve sola, el descuento con su tope, el cambio que el cliente aprueba, el estado por mes con lo que llegó al banco.
- No copiado: pausar sin avisar ni dejar abrir antes, cobrarle más al cliente por el cambio, sumar descuentos, pagar por salir primero, y una
  comisión distinta por el enlace. El pedido de prueba no se vio descrito en ninguna de las dos: sale de nuestra lista.

Reglas que se ven en el dibujo (donde faltaba decidir, va lo más seguro):
- Pausa automática: viene prendida, tras 2 pedidos seguidos sin respuesta, 30 minutos; avisa, vuelve sola y se puede abrir antes.
- La llamada se propone para después de abrir: sus casos van aparte en la lista, y «Si no contestas» abre sin esa fila. Viene apagada. Al prenderla se acepta ahí mismo, con su texto. Solo avisa: por teléfono no se acepta ningún pedido.
- Se acabó algo: el cliente nunca paga más. Si lo nuevo cuesta más, la diferencia la pone el negocio; si cuesta menos, se devuelve con su impuesto.
  Tiene 10 minutos; si no contesta, se quita y se le devuelve. Si era lo único, se cancela entero. En efectivo se cobra menos. El cargo de To'Latino
  no se mueve en un cambio parcial.
- Descuentos: los paga el negocio y son de Pro. El tope en dólares es obligatorio ($10 a $2,000); al llegar se apagan solos. Un solo descuento por
  pedido. La comisión va sobre lo que queda, como hoy. Porcentaje de 5 a 50, con lo más que baja en un pedido.
- Pedido de prueba: no se cobra, no cuenta en ventas ni en el cierre, y se quita al terminar.
- Combos: cada parte lleva su nombre en los dos idiomas, al menos y hasta cuántos, cuánto suma cada plato y cuántas veces; se ordenan. No entran platos por libra, otros combos ni alcohol. Si se acaba todo lo de una parte, hoy no se vende.
- Por libra: pasos de 1, ½ o ¼, con lo menos y lo más. Se cobra lo que se pide; no se pesa.
- Estado de cuenta: tarjeta y efectivo aparte, y los martes que llegó dinero. El 1099-K lo hace Stripe: aquí se dice dónde está y nada más.

Ya existía y no se dibuja como nuevo: pausa a mano y cerrar por hoy, vencer a los 10 minutos, sonido de pedido nuevo, agotar un plato, cupones por
monedas y para seguidores, «delivery gratis desde», compartir la ficha, exportar todo, abrir Stripe con código. Los combos tienen motor y pantalla
hechos, pero apagados; aquí van en estilo «Limpio».

Lo que el motor todavía no da:
1. La pausa automática y su aviso.
2. La llamada, y guardar el permiso para llamar (hay que contratar o usar el servicio de voz).
3. Proponer un cambio o quitar un plato con el pedido aceptado (Mercados sí lo tiene), con su devolución por plato y su impuesto.
4. Descuentos en porcentaje, 2 por 1 y delivery gratis con tope en dólares, y apagarse solos al llegar.
5. El estado de cuenta por mes, en PDF y en CSV.
6. Saber si el 1099-K ya está. Mientras, basta el texto y el enlace a Stripe.
7. La lista completa de «te falta para vender» (hoy solo permiso, platos sin precio y cobro) y el pedido de prueba.
8. El enlace para pedir, su código y contar cuántos lo abrieron y pidieron.
9. Vender un plato del menú por libra, con lo menos y lo más propios. Combos y cobro completo están hechos y apagados.

Preguntas abiertas, con recomendación: (1) ¿La pausa automática viene prendida? Sí, con aviso. (2) ¿La llamada entra antes de abrir? Después: pide
servicio de voz y revisión legal del permiso; la pausa ya cubre lo peor. (3) ¿Los descuentos propios son de Pro? Sí, como los cupones. (4) ¿Los
aprueba To'Latino? No, si tienen tope; el Super Admin los puede apagar. (5) ¿La misma comisión por el enlace? Sí, por ahora. (6) ¿Quién ve el estado
de cuenta? Quien tenga Cobros; Stripe, solo quien es dueño. (7) ¿El texto del 1099-K lo revisa el contador? Sí, antes de encenderlo. (8) ¿El combo
se sigue vendiendo si se acaba un plato de una parte? Sí, mientras esa parte tenga otro.
