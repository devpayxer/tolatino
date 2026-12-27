# Fogón (Comida, parte 1) · Cierre, visto por la revisión

_Carril de revisión, 27 dic 2026. Commit `8e93b0e40`, app construida ese día a las 10:42 UTC desde ese commit, en copia local con la base recién
sembrada y cobros simulados. No es lo servido: falta el vistazo del fundador en su teléfono. Teléfono y computadora, ES y EN. Se comparó con las
filas LF, LH y LJ de DECISIONES._

**Resultado: nada bloquea.** 5 puntos por arreglar y 13 detalles. El dinero cuadra al centavo en cliente, panel y Super Admin.

## 1. Lo recorrido

| Punto | Qué se vio | ¿Bien? |
|---|---|---|
| Crear y prender | Tres pasos con foto y horas; sale en la ficha con el local cerrado; repetir una venta; programarla y que abra sola con su aviso | Sí, con FOG-3 y FOG-4 |
| Comprar | Recoger y a domicilio, reloj de 5 min que no se alarga, dos personas por la última pieza (solo una la consigue), tope por persona, hora «Lleno», lista de espera en orden, agotado y volver a vender | Sí, con FOG-1 y FOG-5 |
| Día de entrega | Qué cocinar, quién recoge, código malo y bueno, en camino y entregado, «Qué pasó» (entregado / no lo recogió). Con identificación: por su prueba automática en esta copia, no a mano | Sí |
| Cambiar, cerrar, avisar, cancelar | No baja de lo vendido; cierra y reabre; avisa solo a los compradores de ese día; cancelar pregunta antes por los días pasados sin marcar y devuelve a todos | Sí |
| Pedido a mano, mensaje, ayuda | El enlace sirve una vez y aun con la venta cerrada; «Escribir al negocio» llega al panel y la respuesta vuelve; la ayuda detiene el pago al negocio | Sí, con el detalle 13 |
| Otro día, local cerrado | Elegir día y hora, retener al enviar, cobrar al aceptar, soltar al rechazar, devolver al cancelar a tiempo; nunca dice «encargo» al cliente | Sí, con FOG-2 |
| Permisos | Sin «Hoy y pedidos» no entra; sin «Cobros» no cancela; el dueño de otro negocio no ve la venta ni desde el suyo; pedido ajeno: «no está aquí»; Fogón apagado en la ciudad: la venta no abre | Sí |
| Super Admin | Pausar con motivo y reanudar, cancelar una venta con pedidos, cerrar un pedido | Sí |
| Cocina en casa | Sin su permiso no vende; solo se ve la zona antes de confirmar (esto último, por la prueba automática) | Sí |

**Dinero:** pagado $39.77 al negocio por 2 pedidos ($13.17 + $26.60; retenido lo de la ayuda abierta), una venta cancelada por el negocio con $33.62
devueltos, otra por el Super Admin con $28.49 devueltos, y de los pedidos para otro día $13.71 soltados y $13.71 devueltos.

**Pruebas automáticas en esta copia:** `fogon-f1-ui`, `fogon-f2-dinero`, `fogon-f2-espera`, `fogon-f3-ui`, `fogon-f3-panel` y `fogon-f3-admin`, en verde.
Las de cocina en casa salieron rojas primero porque la copia trae encendido el control de permiso, como el sandbox; con él apagado pasan.

## 2. Por arreglar

| N.º | Qué pasó | Cómo repetirlo | Dónde |
|---|---|---|---|
| **FOG-1** | Al acabarse el tiempo, tus propias piezas cuentan como vendidas: tenías 3, hay 4 libres y dice «Quedan 1»; «Volver a apartar» te da 1 | Apartar 3 de 4 y dejar que el reloj llegue a 0. Hasta un minuto después se ve bien | `lib/fogon-cliente.ts:86` (`vencidoFogon` cuenta sin soltar antes lo vencido) |
| **FOG-2** | Hoy muestra los pedidos del Fogón como «Encargos · N aceptados para otros días» y al tocar dice «Sin encargos por ahora» | Vender en un Fogón para otro día y abrir Hoy | `app/panel/[id]/[[...r]]/page.tsx:233` |
| **FOG-3** | La venta programada no enseña cómo compartirla: solo se comparte tocando su tarjeta, sin letrero, y la ficha no la muestra. Casi nadie llega a «Avísame cuando abra» | Programar una venta para mañana | `app/panel/Fogon.tsx:125-131` |
| **FOG-4** | Si no se puede prender, la dueña lee el texto del cliente («Este negocio no está tomando pedidos…») sin saber qué arreglar ni un enlace | Apagar los pedidos en línea y abrir Fogón | `lib/fogon.ts:38-51` |
| **FOG-5** | A domicilio, el paso 1 dice $12.53 sin el envío; el paso 2, $17.15 | Elegir Entrega y comparar los dos totales | `venta/[enlace]/pagar/PagarFogon.tsx` |

## 3. Detalles

1. El repaso del paso 3 no dice cuándo abre una venta programada.
2. Un pedido cancelado todavía dice «¿No estaba listo…? el botón sale desde tu hora».
3. El error por poner un teléfono en el texto sale en el paso 2, no donde se escribió.
4. «Volver a pedir» en un pedido del Fogón llena el carrito con el menú de hoy.
5. La ficha dice «recoge martes o miércoles» aunque también haya entrega.
6. Al devolver, el panel dice «se descuenta del próximo martes»; el Fogón se paga al día siguiente de entregar.
7. En Cobros, «Qué se cobra» dice 10 % sin el 5 % del Fogón, y lo pendiente no dice de qué pedido es.
8. Plurales: «QUEDAN 1», «1 DISPONIBLES», «1 hechas», «Otros 1, con 2, van…» (en inglés, «Another 1, with 2, go out»).
9. Un enlace a mano sin pagar cuenta como «1 en carritos».
10. El botón de volver del panel en inglés se llama «Atrás» para un lector de pantalla.
11. El pedido a domicilio en inglés dice «Made to order».
12. En el Super Admin la fila no dice que es un Fogón, y junta «no vuelve nada» con «Devuelto en parte $5».
13. El Compa contesta en nombre del restaurante con ayuda que es para repartidores («…espera 5 minutos desde que tocaste Llegué»): esa ayuda está
    marcada para «vecino» (`docs/ayuda/repartidor-en-la-puerta.md`). Visto con el modelo simulado, que es el que corre fuera de producción.

Además, abrir un pedido para recoger en el panel deja un 404 de `/api/ruta/vivo` en la consola; no se nota en pantalla.

## 4. Sin comprobar

- «Nadie lo recogió» el mismo día después de cerrar el local: por regla espera al cierre; no se vio a mano.
- La traducción al inglés del título y el texto que escribe el negocio: la copia no tiene traductor.
