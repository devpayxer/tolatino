# Profesionales PR-2b · Catálogo de verdad (24 dic)

Lo que el catálogo ya sabe de cada trámite (preguntas, opciones, video, cómo lo busca la gente) llega al cliente. Hoy se queda en el editor. En piezas chicas, cada una con su commit.
Costo de todo: 6 a 7 días de construcción según el plan de la categoría.

**Contra quién se mide (BU).** *Thumbtack*: pregunta lo propio de cada trabajo antes de pedir, corto y opcional; se toma eso, con un tope de 3. *Clio* (admisión de despachos): lo que el
cliente contesta entra en su caso, solo lo ve el despacho; se toma que nunca viaje en avisos ni resúmenes. *Zocdoc*: elegir video cambia dónde es la cita, no el resto.

| Pieza | Qué hace | Sensible |
|---|---|---|
| **H1** | Las preguntas del sugerido (hasta 3) salen al pedir y la oficina las lee. «Te mandaron el total» y la reseña dicen «más la tarifa del gobierno» | datos personales |
| **H2** | Las opciones que puso la oficina («Para quién: pareja») se eligen al pedir y cambian precio y tiempo | dinero |
| **H3** | Activar un sugerido que admite video lo propone en el editor y pregunta, sin nada marcado; si la oficina no contesta, es solo en la oficina (nada de fábrica se publica, proDicho) | no |
| **H4** | Buscar por necesidad («me llegó una carta de corte») encuentra el trámite | no |
| **H5** | Lo de licencia: usar «Reglas por estado» cuando esté en `main`; FMCSA y cambiar la forma de cobro del sugerido | permisos |

## H1 · Reglas (cada una es una prueba)
1. Las preguntas salen del catálogo en el servidor (`askServicio`), por posición; la pantalla solo manda respuestas. Con la categoría apagada no se pregunta nada.
2. Todas son opcionales. Hasta 200 caracteres cada una. Sin teléfonos, sin A-number ni números de caso: los mismos filtros que la nota.
3. Van **cifradas** a `op_private.answers_enc` (1187), nunca a `operations.customer_answers`, `details`, avisos, reseñas, Super Admin ni El Compa.
4. Las lee solo la oficina de esa cita, con su acceso (RLS), y no la vista del equipo. El cliente no las ve después ni salen en «mis datos», igual que la nota.
5. Se borran con la nota: a los `sp_notas_purga_dias` del cierre y al borrar la cuenta (mapa de datos y su semilla). También si solo hay respuestas y no nota.
   Si se volviera a la app anterior, su barrido no borra esta columna: lo hace la nueva al volver.
6. La app anterior no las manda y sigue reservando.
7. El aviso del total y la reseña dicen «más la tarifa del gobierno» si la cita la lleva y ese total no la incluye.

## H2 · Reglas (con lo que halló la revisión del plan, 24 dic)
1. Las opciones son las del servicio (`items.svc_opts`), leídas dentro del candado; la pantalla manda posiciones. Una posición que no existe = no. Grupo sin elegir = no, salvo la app
   anterior (sin `opts`): si ninguna opción cambia precio ni minutos, reserva igual; si alguna lo hace, «actualiza la página».
2. Un solo cálculo para pantalla y servidor (`lib/pro-opciones.ts`): honorario = servicio + opciones, con `totalSinRecorte` (en $0 o menos se rechaza); minutos = servicio + opciones, con el
   mismo tope al mirar y al enviar. Lo usan las horas libres (`horasDeTramite`), `duration_min`, `det.honorario`, `det.precio`, `total_cents`, la línea y el total por escrito que se rellena.
3. `visto` lleva el honorario, los minutos y los nombres de lo elegido: si algo cambió mientras miraba, no se reserva y se le enseña. Al cambiar de opción se vuelven a pedir las horas.
4. Solo `fijo` admite opciones que cambian el precio. En consulta, por hora, porcentaje, sin cita y «se cotiza» la opción solo cambia los minutos: lo rechazan el editor y el servidor, y el
   cálculo ignora el precio de lo ya guardado.
5. Si la opción cambia el precio y la oficina puso cuánto cobra el gobierno, esa cantidad ya no es segura: la cita guarda `gov: 0, gx: true` y se dice «va aparte». La comparación con lo visto
   sigue siendo contra el catálogo.
6. La ficha dice «Desde» con la combinación más barata cuando las opciones cambian el precio.
7. Un gratis no se vuelve de pago (ya lo impide el editor).
8. Lo elegido va en `details` sin cifrar, como el nombre del trámite: es parte del acuerdo. El editor avisa a la oficina que no ponga ahí datos del cliente.

## No entra
Subir fotos o papeles al pedir (PR-3 y PR-5), enlace de video (PR-6), construir «Reglas por estado».
