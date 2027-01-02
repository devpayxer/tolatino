# «Tus carritos» y «Sin terminar» (OB): dibujo para aprobar

Dibujo que se toca, no código de la app. Publicado: https://claude.ai/artifact/R6MkYfHtfqr5GMhJazcS7t (privado).
Copia el modelo aprobado (`../cliente-limpio/`) sin tocarlo, le aplica `cambios.mjs` y suma `nuevas.jsx`. Arriba, «Ver los estados»
(o `#id` en la dirección). Español e inglés (lo que escriben negocios y vecinos queda como lo escribieron).

Construir: `node construye.mjs <carpeta> <salida>`; la carpeta lleva `node_modules` (esbuild 0.25, react y react-dom 18.3) e
`imgs.js` (las fotos, que no van al repositorio: ver `../comida-pantallas/sacar.py`).

## Qué dibuja
Ícono de carrito junto a la campana (número = carritos; sin número si solo hay algo sin terminar; no sale si no hay nada) ·
pantalla con «Tus carritos» y «Sin terminar», borrar con «Deshacer», agotado, cambio de precio, negocio que ya no recibe pedidos,
vacía · recordatorio en Inicio (lo último) y en Comida (el carrito), se puede cerrar y no flota · barbería que vende cera y da citas.

Comparado (BU) por lo que se conoce de ellas, sin capturas ni páginas oficiales revisadas en este dibujo: **DoorDash** («All carts»:
un renglón por negocio, subtotal, seguir o borrar) y **Uber Eats / foodpanda** («Carts»: ícono fijo con número, pago por separado).
No copiado: sugerir más platos dentro de la lista.

## Lo que necesita el motor
1. Carritos de varios negocios a la vez en el servidor (hoy se dibuja que ya no sale «Tienes otro pedido»), 7 días en vez de 24 h.
2. Guardar lo «sin terminar» (cita, mesa, renta, boletos, cotización) sin apartar cupo, y borrarlo al confirmar.
3. Marcar al leer el carrito: agotado, precio anterior, negocio que ya no recibe pedidos; y no dejar pagar con un agotado.
4. «Lo último que dejaste» (para el recordatorio) y recordar que se cerró.

## Falta
- Conectar: primero Comida; las demás categorías cuando les toque.
- Dibujado solo lo de la cita como «sale a medias y queda guardado»; en mesa, renta, boletos y cotización se ve el renglón y se abre.
- Al retomar: la cita trae servicio y persona; mesa, personas y día; boletos, cantidad; cotización, qué es. La renta no trae las fechas.
- El mismo carrito en dos aparatos sigue fuera (NW).

## Aparte
- El modelo aprobado tiene un fallo: «Hacer cita» sin servicio escogido deja la página en blanco (`app.jsx`, una variable `dura` tapa a
  la función). Aquí se arregla en la copia (`cambios.mjs`); el modelo no se tocó.
- El modelo no tiene ícono de carrito: se dibujó uno con el mismo trazo.
