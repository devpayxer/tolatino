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

## 5. Repaso sobre 2fa156bd8 (27 dic)

Mismo commit que el servido, en copia limpia recién sembrada. Teléfono en español y computadora en inglés, salvo donde se dice.

| Qué | Cómo se probó | Resultado |
|---|---|---|
| FOG-1 | Apartar 3 de 4 flanes y dejar vencer los 5 minutos sin barrido (solo teléfono) | Arreglado: «TODAVÍA HAY», y vuelve a apartar los 3 |
| FOG-2 | Hoy con 2 pedidos de Fogón pagados | Arreglado: «Pedidos de tu Fogón · 2 pagados para otros días», y abre Fogón |
| FOG-3 | Una venta programada | Arreglado: «Compartir» copia el enlace; ahí sale «Avísame cuando abra» y se apunta |
| FOG-4 | Tarjeta en la app apagada | Arreglado: dice la causa y «Encenderla» lleva a Pedidos en línea. Las otras causas no se probaron a mano |
| FOG-5 | Pedido a domicilio | Arreglado: el paso 1 dice «Envío, impuesto y cargos · En el siguiente paso»; el paso 2, el total que se cobra ($21.48) |
| «Próxima apertura» | Abierto hoy, y con el domingo cerrado | Arreglado en los dos casos |
| Los 7 detalles | Uno por uno | Arreglados. El Compa ya no usa la ayuda de repartidores (modelo simulado) |

**El pastel a la medida, de punta a punta**

| Paso | Resultado |
|---|---|
| Pedir precio (idea, foto, alergia) | Bien. Un teléfono en la idea se rechaza con su motivo |
| Poner precio | Bien. El negocio ve la alergia y lo que recibe: $76.95 de $85.50 |
| Aprobar y pagar | Bien: $95.62 al recoger; $119.59 a domicilio con envío y propina |
| Cancelar dentro de plazo | Bien: vuelven los $95.62, con aviso a los dos |
| Cancelar fuera de plazo | El cliente ya no puede cancelar en la app y no vuelve nada; el pago lo dice antes. Con la pantalla de cancelar abierta desde antes, tampoco se devuelve |
| Recoger con su código | Bien: uno malo se rechaza y quedan 4 intentos; con el bueno queda «Recogido» |
| «No puedo hacerlo» | Bien: aviso, sin cobro y «Escoger otra fecha» |
| Cancela el negocio fuera de plazo | Bien: vuelven los $119.59 completos |

Los plazos se adelantaron en la base de la copia. En Cobros, lo cobrado, lo devuelto y lo que llega cuadran al centavo.

**Por arreglar**

- **PAS-1 · Medio.** Un pastel que espera precio no sale en «Hoy»: ni línea ni cuenta. Se vio dos veces, en teléfono. El pedido se cierra solo a las
  24 horas; el dueño se entera por el aviso o entrando en «Lo que vendes», que sí dice «1 espera tu precio».

**Detalles**

1. Si el plazo pasa con la pantalla de cancelar abierta, sale «la preparación ya empezó», pero sigue escrito que se devuelve todo y el botón sigue ahí.
2. Al crear un Fogón sin entrega posible, el dueño lee un texto de cliente: «… no entrega pedidos para otro día. Elige recoger en el negocio».
3. En un pedido ya cancelado, a «voy a llegar tarde a recoger» El Compa contesta que el pedido se está tardando y cómo cancelarlo (modelo simulado).

**Pruebas automáticas en esta copia:** en verde `pastel-medida`, `pastel-medida-ui`, `fogon-f1-ui`, `fogon-f3-ui` y `fogon-f3-panel`. Tres salieron rojas
primero por los datos de la copia: el control de permiso encendido (`fogon-f1-ui`, `fogon-f3-ui`) y otros pasteles en la misma ciudad (`pastel-medida`).

**Fogón:** nada abierto que impida cerrarlo, por parte de la revisión. Falta el vistazo del fundador en su teléfono.
