# «Tus carritos» y «Sin terminar» (OB): dibujo para aprobar

Dibujo que se toca, no código de la app. Publicado: https://claude.ai/artifact/R6MkYfHtfqr5GMhJazcS7t (privado).
Copia el modelo aprobado (`../cliente-limpio/`) sin tocarlo, le aplica `cambios.mjs` y suma `nuevas.jsx`. Arriba, «Ver los estados»
(o `#id` en la dirección). Español e inglés (lo que escriben negocios y vecinos queda como lo escribieron).

Construir: `node construye.mjs <carpeta> <salida>`; la carpeta lleva `node_modules` (esbuild 0.25, react y react-dom 18.3) e
`imgs.js` (las fotos, que no van al repositorio: ver `../comida-pantallas/sacar.py`).

## Qué dibuja
El carrito junto a la campana (en computadora abre el panel de la derecha) (número = carritos; sin número si solo hay algo sin terminar; no sale si no hay nada) ·
pantalla con «Tus carritos» y «Sin terminar», borrar con «Deshacer», agotado, cambio de precio, negocio que ya no recibe pedidos,
vacía · recordatorio en Inicio (lo último) y en Comida (el carrito), se puede cerrar y no flota · barbería que vende cera y da citas.

Comparado (BU) con pantallas de Mobbin; se copia el orden, no el aspecto, y no hay imágenes ajenas en el repo. Abierta en esta sesión solo
la de DoorDash en computadora (y una búsqueda de foodpanda que trajo otras pantallas); las demás, por la descripción que pasó la sesión que organiza:
- [DoorDash «All carts»](https://mobbin.com/screens/cc66fefb-211d-4423-8b6f-9897a6cf0da8): una tarjeta por negocio, subtotal y seguir o borrar.
- [foodpanda](https://mobbin.com/screens/17dffbbd-30d5-443d-a910-fc378500f192): el carrito con número, siempre a mano.
- [DoorDash en computadora](https://mobbin.com/screens/ed892ac4-7dc4-4b98-9ab2-81a4a978fac3): panel a la derecha sin salir de la página.
- [Marriott](https://mobbin.com/screens/87550d69-834b-45ea-8c84-5b172b304433): lo que quedó a medias en una línea con flecha, en Inicio.
- [Wonder](https://mobbin.com/screens/63dd5f77-e110-445f-9a3c-edbd69feb8e6) y [Warby Parker](https://mobbin.com/screens/5a042aad-0ee2-4175-8d9a-c9931b7db4db): aviso arriba al pagar y etiqueta «Agotado» en el renglón.
- [Best Buy](https://mobbin.com/screens/f56de6eb-7502-4a6c-a527-bc5eb9b5807b): borrar con «Deshacer» y la pantalla vacía.
No copiado: sugerir más platos dentro de la lista, y poner en gris el plato (aquí la lista va en una línea).

Dibujos: la pantalla vacía usa «cart» (Creattie, ya en `packages/ui`; se lee de ahí al construir). Las tarjetas llevan la foto del negocio.

Reglas decididas por quien organiza: «Sin terminar» se guarda 7 días, y menos si ya pasó la fecha; un negocio que ya no recibe pedidos
se ve pero no cuenta en el número; el apartado de tienda es un carrito; lo agotado no suma en ningún lado y bloquea el pago hasta quitarlo.

## Lo que necesita el motor
1. Carritos de varios negocios a la vez en el servidor (hoy se dibuja que ya no sale «Tienes otro pedido»), 7 días en vez de 24 h.
2. Guardar lo «sin terminar» (cita, mesa, renta, boletos, cotización) sin apartar cupo, y borrarlo al confirmar.
3. Marcar al leer el carrito: agotado, precio anterior, negocio que ya no recibe pedidos; y no dejar pagar con un agotado.
4. «Lo último que dejaste» (para el recordatorio) y recordar que se cerró.

## Falta
- Conectar: primero Comida; las demás categorías cuando les toque.
- Dibujado solo lo de la cita como «sale a medias y queda guardado»; en mesa, renta, boletos y cotización se ve el renglón y se abre.
- Al retomar: la cita trae servicio y persona; mesa, personas y día; boletos, cantidad; cotización, qué es. La renta, cosa, días y fecha.
- El mismo carrito en dos aparatos sigue fuera (NW).

## Aparte
- El modelo aprobado tiene un fallo: «Hacer cita» sin servicio escogido deja la página en blanco (`app.jsx`, una variable `dura` tapa a
  la función). Aquí se arregla en la copia (`cambios.mjs`); el modelo no se tocó.
- **Pieza nueva a aprobar:** el carrito de línea de la cabecera (`nuevas.jsx`), porque el juego de «Limpio» no trae uno (trae bolsa).
