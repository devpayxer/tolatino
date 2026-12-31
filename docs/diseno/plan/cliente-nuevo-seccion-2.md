# Cliente nuevo, secciones 2 y 5 · la página del negocio y sus páginas de pedir

Decisiones LV y MG. Todo va detrás de `cliente.limpio`, apagado: con él apagado la página es la de siempre y no baja nada nuevo.
La lista completa de lo que hace hoy, marcada línea por línea, está en `cliente-nuevo-seccion-2-lista.md`: 1.203 funciones iguales, 169 con otra forma u otro sitio
y ninguna quitada sin decirlo aquí. Acciones, precios, permisos, cobros y plazos no cambian: la vista nueva usa los mismos ganchos y las mismas acciones del servidor.

Modelo: el interactivo aprobado «Lo que ve el cliente» (MJ, MK, ML). Aspecto, orden, textos y navegación se copian; solo cambia lo de las listas de abajo.

## Qué trae
- **La página** (`n/[id]/limpio/`): foto o video, nombre, «Contactar», la barra de opciones y lo de cada una de las 17 categorías. En el teléfono cada opción cambia lo
  de abajo; en la computadora es una sola página con la tarjeta de la derecha siempre a la vista.
- **Pedir:** cita, mesa, evento privado, visita, consulta, pre-estimado, trámite, noche, fila (restaurante y clínica), turno, fiesta, viaje, inscripción, apartar, mercado,
  mayoreo, plan, renta, pieza, reseña, fotos, licencia, vacante y solicitud de empleo. Todo en una página: lo que se escoge, el total y un botón que dice lo que falta.
- **De Cliente B:** `n/[id]/pagar`, y por dentro la venta con fecha, el pastel, la semana, el camión y pedir presupuesto. Aquí está la entrada de cada uno.

## Con quién se comparó (BU)
DoorDash y Yelp (página), Instacart y Shopify (tiendas), Faire y WebstaurantStore (mayoreo), CarGurus y Zillow (autos, casas y visitas), Fresha y Booksy (citas), OpenTable
y Resy (mesa), Peerspace y The Bash (eventos y fiestas), Discotech y TablelistPro (noche), Yelp Waitlist y Solv (filas), Zocdoc y Angi (licencia), Home Depot Rental y Turo
(renta), Thumbtack y Housecall Pro (visitas), Uber y Greyhound (viaje), Sawyer y ClassDojo (inscripción), Indeed y LinkedIn (empleo), RockAuto y eBay Motors (piezas).

## Lo que no sale igual que el modelo porque falta el dato
- **Autos y casas:** guardar un carro o una casa, «Parecidos», «Con ITIN» y subasta por carro, el pago al mes en el lote, y la calle del lote en la prueba de manejo si el negocio
  no la publica. La fila del negocio dice «Ver todos sus carros» en vez de la nota y las millas.
- **Comida:** el mapa de las paradas, el Fogón que abre pronto con su reloj y «Ver mi plan».
- **Citas y oficios:** la próxima hora libre en talleres y «en 24 horas» al mandar fotos. «Qué llevar» solo sale si todas las citas piden lo mismo.
- **Tiendas:** «Avísame cuando vuelva», «Aparta y recoge hoy» (el servidor no dice si llega a tiempo) y «Lo más pedido» cuando aún no hay ventas (dice «Productos»).
- **Renta:** solo 1, 2, 3 o 7 días, que es lo que cobra el servidor; por eso no salen 4, 5 y 6.
- **Viajes:** una sola salida próxima por ruta. **Iglesias:** solo la próxima misa lleva fecha; las demás dicen el día de la semana.
- **Reseñas y novedades:** la foto de quien escribe, y mesa o cita dentro de una novedad. **Fotos:** no hay categorías ni fotos subidas por vecinos.

## Lo que se queda aunque el modelo no lo dibuja (LV)
- **Dinero:** cuándo se retiene, se cobra y se devuelve, el acuerdo del plan, el cargo de servicio explicado y el mínimo. Va en gris bajo el total.
- **Ley y seguridad:** edad para el alcohol, licencias, vivienda justa, alérgenos, el permiso de los mensajes de DoorDash, la línea de ayuda 988 y los precios de la funeraria.
- **Funciones:** extras y opciones de la cita, «Editar» en cada producto de la compra, datos del negocio y número de orden en mayoreo, vehículo y casa guardados, visitante en una
  reseña, «Cómo funcionan las reseñas» y los títulos por sección cuando el negocio tiene varias.

## Lo que se quitó de una pantalla y dónde sigue
- Pasos y botón «Cambiar» en las páginas de pedir: ahora es una sola página; para cambiar el servicio se vuelve con la flecha.
- El vehículo en la pestaña del taller, las miniaturas, los datos de la columna y el EBT por producto: en la hoja del servicio o del producto, y en «Hoy».
- Las notas del negocio: en «Antes de ir». Licencia de guardería, subsidio y quién recoge: en las preguntas del Resumen.
- «No me gusta», guardar la oferta y reportar una novedad: en su hoja de comentarios. Llamar y cómo llegar de un relacionado: en su página.
- Horario, idiomas y beneficios de un empleo: en la página de la vacante. Modo y hora del menú: en «Tu pedido».
- «Por servicio / Por barbero»: se escoge la persona en Equipo o en «Con quién» de la hoja de la cita.
- «¿Cuántos van?» en noche: en la página de pedir. Las iniciales alrededor del logo ya no salen; el logo sí, si el negocio lo tiene.
- Sin otro sitio, por ser solo adorno: el contador de vecinos de una novedad, tocar una barra de estrellas para filtrar (quedan «De 5», «Con fotos» y las demás pastillas) y «Si es cumpleaños, algunos locales traen algo».

## Lo que cambia al usarla
- En la computadora las opciones bajan a su parte de la página; ya no cambian el contenido. «Hacer cita» abre la hoja de servicio, persona y hora.
- Un grupo lleno de un curso se puede escoger y el botón pasa a «Lista de espera» (la misma acción de siempre).
- En la compra del mercado la cantidad se cambia ahí mismo, con los mismos pasos por libra o unidad de la hoja del producto.

## Pruebas que leen el dibujo de hoy
Con el interruptor apagado siguen igual y no se quita ninguna. Antes de encenderlo hay que pasar al dibujo nuevo las que buscan: «Continuar» y los pasos en el teléfono,
el precio dentro del botón («Agregar · $…», «Ir a pagar · $…»), rótulos en mayúsculas, «Ficha · barra», «Elige…» en el botón y las filas del menú en lista.
El dibujo nuevo lo cubre `cliente-limpio-negocio`.
