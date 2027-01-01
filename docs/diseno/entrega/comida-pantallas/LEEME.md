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
