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

## Tanda 3: comida, parte 3, la mesa con código QR (cliente 12 a 17, negocio 25 a 27)
Cliente: la carta de la mesa · tu ronda · la cuenta de la mesa · pagar (todo, lo mío, partes iguales) · pagado · no se puede. Negocio: mesas y
códigos · mesas ahora · la cuenta de una mesa. 49 casos (30 y 19), en teléfono y computadora, en español e inglés.

Va en dos dibujos dentro de un solo enlace: `tanda-3/cliente` sobre la tanda 1 y `tanda-3/negocio` sobre la tanda 2 (`BASE` en su `cambios.mjs`).
El del cliente lleva la lista y abre el panel dentro. Construir, con la misma carpeta de siempre:
`node construye.mjs 3/cliente <carpeta> <salida>` y `node construye-panel.mjs 3/negocio <carpeta del panel> <salida>/negocio`.

Dónde vive en el panel, sin menú nuevo: las mesas y sus códigos, en Menú › Mesas; las mesas abiertas y su cuenta, en Pedidos › Mesas.
El código QR del dibujo no abre nada.

Se comparó con (BU): **Toast** (un código por mesa, se pide y se vuelve a pedir en la misma cuenta, partes iguales, recibo propio y opinión al
terminar), **Square** (cada código atado a su mesa, cuenta abierta que se paga antes de irse) y **sunday** (pagar lo tuyo o una parte, con propina
y recibo al momento; cobra un cargo al cliente, que aquí no existe).

Lo que el motor todavía no da:
1. Con un código viejo no dice de qué negocio era: por eso el botón es «Buscar el negocio» y no «Ver la carta».
2. La opinión al pagar en la mesa: hoy una cuenta de mesa no cuenta como visita verificada.
3. El recibo de la mesa por correo.
4. Qué platos no se piden desde la mesa (alcohol, combos, encargos): hoy se sabe al mandar; la carta necesita la marca antes.
5. Los avisos llevan a la página del negocio y a «Hoy», porque estas pantallas no existían: hay que apuntarlos aquí.
6. La hoja para imprimir el código.
7. Apple Pay, Google Pay y Cash App en la mesa: hoy solo tarjeta guardada.
8. La comisión de cada pago en la cuenta que ve el negocio.
