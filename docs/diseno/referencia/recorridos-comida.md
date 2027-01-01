# Recorridos completos de las apps de comida (1 ene 2027)

Para copiar proceso, orden de pantallas y estados; nunca logos, fotos, marca ni textos. Son ideas: nada se construye sin el OK.
Visto en Mobbin (iOS). Cada recorrido solo enseña una muestra: lo que no está aquí como visto, no se afirma. No repite `ideas-grandes-apps-comida.md`.
**CAMBIA REGLA** = choca con una decisión. «Nuevo» = ninguna regla lo cubre: necesita OK. Los textos entre «» son traducción, no cita.
Toast no está en Mobbin; Resy, Square y Chipotle no se buscaron.

## 1. Del inicio al pedido hecho (mejor: DoorDash)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Restaurante | foto, nombre, nota y distancia / Entrega o Recoger, pedido en grupo, tiempo / ofertas y filtros del menú | «+» en cada plato | abre el plato |
| 2 | Plato | grupos de extras con «opcional, hasta 4» y precio de cada uno / abajo fijo | «Añadir» con el total | vuelve al menú |
| 3 | Menú con carrito | pestañas del menú / platos con cuántos llevas | barra flotante con negocio y total | abre carrito |
| 4 | Carrito | Entrega o Recoger / platos con +, − y borrar, sugeridos / resumen de cargos | «Continuar» | pagar |
| 5 | Entrega | mapa con «ajustar punto» / dirección, dónde dejarlo, teléfono / cuándo: rápido o normal, con minutos | «Continuar» | resumen |
| 6 | Pagar | resumen: subtotal, envío, servicio, impuesto / propina en 3 montos y «otro» / total y tarjeta | «Hacer pedido» | procesando |
| 7 | Procesando | «enviando tu pedido», dirección y platos | ninguno | seguimiento |
| 8 | No pasó | hoja con el motivo y «no se hizo ni se cobró» | «Entendido» | vuelve |

Segunda (Uber Eats): mientras envía, la hoja resume hora, negocio, platos y tarjeta, con «Volver» ([ver](https://mobbin.com/screens/f6430dbb-f829-46f1-8612-90b1305af478)). Grubhub: propina en porcentajes y casilla de cubiertos ([ver](https://mobbin.com/flows/70f2f13a-2543-4b9e-9aac-a5fc0714f1f3)).
Enlaces: [pedido a domicilio](https://mobbin.com/flows/de8f229b-d888-4e62-b69e-851a727e96bd) · [pedido corto](https://mobbin.com/flows/dd5c1ed4-eed8-467a-b6b1-99c6a3d3c897) · [pedido para recoger](https://mobbin.com/flows/af515431-6aac-48b7-9e5d-997df071af2c).
**Copiar:** el total dentro del botón; «opcional/obligatorio, hasta N» en cada grupo; entrega y pago en dos pasos; el error que dice que no se cobró; en cada plato, «si se acaba: lo que recomiende el local, devuélvelo, llámame o cancela todo» ([ver](https://mobbin.com/screens/39228ce0-eb51-415d-977e-e56481555a43); nuestra regla de plato acabado ya lo permite pedir antes).
**No copiar:** sugeridos que tapan el carrito, ventas cruzadas y anuncios (MW); el aviso que presiona a dar propina ([ver](https://mobbin.com/screens/cc1dd21f-431f-4f74-8062-8e6f06769af6)): la propina nunca es obligatoria.
**No visto:** buscar y la portada antes del restaurante; elección obligatoria sin marcar (el error).

## 2. Pedido en curso (mejor: DoorDash)
| Nº | Estado | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Preparando | mapa, Ayuda / título, franja de llegada, barra de 4 iconos y una frase / detalle del pedido | «Ver detalle», «Añadir platos» | repartidor |
| 2 | Repartidor en el local | mapa con el carro / «esperando tu pedido» / nombre, llamar y escribir | llamar o chat | en camino |
| 3 | En camino | misma barra, avanza; también sale como tarjeta en Avisos | — | entregado |
| 4 | Entregado | «completo», hora real / repartidor con estrellas y entregas, «Agregar propina» / calificar el local, recibo, dirección | «Calificar» | calificar |
| 5 | Calificar | estrellas del local, texto, quién lo ve, fotos / pulgar por plato / arriba «Pedir ayuda» | «Enviar» | aviso de gracias |
| 6 | Falló a medias | «se canceló, te ayudamos»: qué pasó, cuánto se devolvió y en cuántos días / el local puede rehacerlo sin costo | «Revisar pedido nuevo» | pedido nuevo |

Segunda (Uber Eats): indicaciones de entrega con foto mientras se prepara y «compartir esta entrega» ([ver](https://mobbin.com/screens/f50c7d65-7f07-43de-ace1-88fc0e6cfdd4); ya en ideas, sección D). Instacart: tras entregado, calificar, subir propina, quién compró y repetir, en tarjetas separadas ([ver](https://mobbin.com/screens/ed103e9a-aba8-4c95-98b2-6c4149fee604)).
Enlaces: [seguimiento](https://mobbin.com/flows/015ab754-ffcf-4132-aea4-68e7564ad10b) · [calificar](https://mobbin.com/flows/ec8b4904-3ade-42ae-ae54-aa8e960e1063) · [entregado](https://mobbin.com/screens/f0a996b0-c3f4-41e0-8a7f-8b9fda80618e) · [falló y se rehace](https://mobbin.com/screens/2dc4d117-0407-4fca-b48f-e4da9319af4d).
**Copiar:** una sola pantalla que cambia de título y avanza la barra; el paso 6 entero (qué pasó, dinero, plazo y la salida) para cuando el negocio o el repartidor fallan; calificar local y repartidor por separado.
**No copiar:** pulgar en vez de estrellas para el repartidor (MW, MZ); «añadir de otra tienda» y juegos mientras esperas; créditos en vez de dinero. Rehacer el pedido gratis es **nuevo** (dinero: quién lo paga). «Añadir platos» ya enviado toca la regla «cambiar antes de que cocinen» (hoy «falta»).
**No visto:** un aviso de retraso con hora nueva (solo se vio la cancelación). Nuestra regla de «va tarde» (cancelar gratis a los 30 min) no tiene pantalla de referencia.

## 3. Recoger (mejor: DoorDash)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Pagar en «Recoger» | mapa y dirección del local / cuándo: ahora (minutos) o programar / aviso «tienes que ir tú» | «Continuar» | pedido |
| 2 | Preparando | mapa con carro o a pie / hora y dirección, barra que acaba en bolsa / instrucciones | «Enseñar al personal» | listo |
| 3 | Listo | «listo para recoger» / instrucciones: pasa sin fila / detalle con llamar y cómo llegar | «Enseñar al personal»; debajo «Ya lo recogí» | confirmar |
| 4 | Confirmar | hoja «¿seguro que ya lo tienes?» | «Sí» / Cancelar | completo |
| 5 | Después | al volver a abrir: «¿cómo estuvo?» con 3 caras y Ayuda | elegir | gracias |

Segunda (Starbucks): al revisar se eligen local, cómo y **hora en tramos de 5 min**; el local sin pedidos en línea lo dice en la lista ([pedir](https://mobbin.com/flows/30c612e8-4852-4924-bce3-69db5fb4e4d4) · [cambiar hora](https://mobbin.com/flows/f8adebc9-5f40-496e-a27e-9276ecbf726a)).
Enlaces: [recoger](https://mobbin.com/flows/dcda7c8c-33cb-411a-b40f-28899d2de6e9) · [marcar recogido](https://mobbin.com/flows/f64c31f4-6be9-41e4-99b5-3010cac04401).
**Copiar:** dos botones con jerarquía (enseñar, y luego «ya lo recogí») y la confirmación; transporte a pie o en carro.
**No copiar:** tarjetas regalo y reservas metidas en el seguimiento. «Cambiar a recoger y te devolvemos el envío» ([ver](https://mobbin.com/screens/2f653571-3779-4c6a-b6f8-16670bb8aef5)) solo aplica hoy si se queda sin repartidor; ofrecerlo antes de cancelar ya está decidido (**NG**).
**No visto:** el lado del local al entregar; la pantalla que sale al tocar «enseñar».

## 4. Ayuda y devolución (DoorDash, por fin con resultado parcial)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Elegir pedido | «¿con cuál pedido?» y preguntas frecuentes / completados con filtros | tocar el pedido | motivos |
| 2 | Motivos | local y fecha / pedido de otro, no llegó, calidad, falta o está mal, llegó tarde, otra cosa | tocar uno | según motivo |
| 3 | Más | repartidor, promoción, la app, soporte, seguridad | tocar | — |
| 4 | Calidad | «detalles»: descripción obligatoria con contador (180) | «Añadir foto» | revisión |
| 5 | Resultado (no) | «no podemos devolver» y el porqué (pasaron 24 h) | «Entendido» | fin |
| 6 | Resultado (sí, por cancelación) | qué pasó / cada devolución: monto, a dónde (tarjeta o crédito), fecha | «Continuar» | pedido |
| 7 | Chat | asistente con 3 respuestas rápidas, cámara; dice montos y «si no lo ves el día X, llama a tu banco» | «Terminar» | encuesta |

Segunda (Grubhub): ayuda según el pedido esté vivo: ver estado, cancelar, muy tarde o no llegó, sumar propina, olvidé el código de descuento; la respuesta puede cerrar con «¿te sirvió?» ([ver](https://mobbin.com/flows/0ae00b60-f367-4f0e-8318-5ac4bebd79b9)). Su garantía de precio termina en «revisamos, correo en 24 h» con la cuenta hecha ([ver](https://mobbin.com/flows/274cc7a3-d46b-437a-bd74-b80f5d913b06)).
Enlaces: [reportar un problema](https://mobbin.com/flows/2cc3e0a4-2c39-4d3b-a8a8-01f70e549609) · [entrar a ayuda](https://mobbin.com/flows/891cae08-2294-42f0-b427-71d75d20de4a) · [chat](https://mobbin.com/flows/204dbb69-0901-4812-b8c9-78e40201fa59) · [resultado con montos](https://mobbin.com/screens/b57dbb21-8fe4-43f5-af65-dbc83bd39a52) · [resultado negado](https://mobbin.com/screens/42353c8c-8105-4a3b-9992-4b2a868ed941).
Uber Eats: solo entrada (detalle del pedido con «Pedir ayuda», [ver](https://mobbin.com/flows/1906a8be-096d-49be-8060-f4b0a729efa1)). Instacart: ayuda con tarjetas por pedido y preguntas bajo cada una ([ver](https://mobbin.com/screens/ef948120-9008-43ad-924a-37fb5c8e26f6)); artículos devueltos con el precio tachado ([ver](https://mobbin.com/flows/dc0442e7-46e4-46b7-aff0-db08f9706f47)).
**Copiar:** resultado con monto, destino y fecha, uno por devolución; el «no» con su motivo concreto; motivos cortos según el estado del pedido; el renglón del recibo en $0 con el precio tachado.
**No copiar:** límite de 24 h (chocaría con los 7 días de «No me llegó»); crédito en vez de dinero (NA devuelve a la tarjeta); texto obligatorio además de la foto (NA pide foto, no texto); el chat como único camino.
**No visto / no hallado:** elegir lo que falta en DoorDash, Uber Eats e Instacart. Sí salió en 7-Eleven y Walmart: sección 4b.

## 5. Cancelar un pedido (mejor: Instacart)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Pedido confirmado | «Ayuda» arriba / hora, barra, detalles | «Ayuda» | hoja |
| 2 | Hoja de ayuda | reprogramar, centro de ayuda, cancelar | «Cancelar pedido» | motivos |
| 3 | «¿Por qué?» | 8 motivos de un toque (dirección, hora, pago, precio, prefiero recoger, tarda, otro) | «Enviar» (apagado hasta elegir) / «Atrás» | cancelado |

Enlaces: [cancelar](https://mobbin.com/flows/0110822c-1606-43e8-8fca-932905bc5b8e) · Grubhub pone «cancelar» en la ayuda del pedido vivo ([ver](https://mobbin.com/flows/0ae00b60-f367-4f0e-8318-5ac4bebd79b9)). Walmart lo pone en el pedido, bajo «¿necesitas cambiar algo?» ([ver](https://mobbin.com/screens/89193694-e61d-4a55-9feb-f4a9f9accbbf)).
**Copiar:** ofrecer reprogramar o pasar a recoger antes de cancelar; motivos cerrados que le sirven al negocio.
**No copiar:** botón que no dice lo que se pierde: antes de «Enviar» va «te devolvemos $X» (regla: gratis hasta que lo aceptan).
**No visto:** cancelar comida hecha por el cliente en DoorDash y Uber Eats (no hallado); la pantalla final de Instacart con el monto.

## 6a. Reservar mesa (mejor: OpenTable)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Lista | píldora «2 · hoy 7:00» / cada local con 3 horas libres | tocar la hora | local |
| 2 | Local | fotos, nota / píldora y horas / si quedan pocas lo dice; «Avísame» | la hora | confirmar |
| 3 | Confirmar | local, personas, fecha / pedido especial (75), ocasión en botones, teléfono | «Reservar» fijo | confirmada |
| 4 | Con reserva | en la página del local: tarjeta «tu reserva confirmada» | «Ver reserva» | detalle |
| 5 | Avísame | personas, calendario, rango de horas, SMS opcional | «Crear aviso» | tarjeta con «Cambiar» |
| 6 | Cancelada | estado, datos, teléfono | «Reservar otra vez» | — |

Segunda (DoorDash y Uber Eats): política con el cargo **escrita en el detalle**, y Cambiar, Cancelar y Ayuda debajo; hoja «¿seguro?» y aviso por correo ([DoorDash](https://mobbin.com/flows/26495052-eec6-4ed2-b476-a03b3c7124d5)). Uber Eats: «Confirmada» y botones Cambiar, Cancelar, Llamar ([ver](https://mobbin.com/flows/069526f1-0b43-41a0-9cca-ee64278460c7)).
Enlaces: [reservar](https://mobbin.com/flows/51feaec6-5171-483f-92b3-bf501575f6dd) · [avísame](https://mobbin.com/flows/8ab17d20-fb73-4a64-b36e-cf027dbbdd59) · [cambiar](https://mobbin.com/screens/fb1ed6d9-3af0-4127-bfba-d218f59aa92c) · [cancelada](https://mobbin.com/screens/dd6723b7-ff4b-40d3-8414-622acf9df32e).
**Copiar:** horas tocables desde la lista; «Avísame» cuando no hay hueco (**nuevo**; distinto de la lista de espera); política antes de cancelar.
**No visto:** pantalla de garantía con tarjeta.

## 6b. Pagar y dividir la cuenta (mejor: Blackbird)
| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Llegar | local cercano o escanear | deslizar «Estoy aquí» | cuenta abierta |
| 2 | Cuenta abierta | «tu cuenta está abierta a nombre de X, dilo al mesero» / propina, tarjeta | «Invitar a dividir»; deslizar «Pagar» | invitar o fin |
| 3 | Invitar | QR para sumarse, o compartir | «Compartir» | — |
| 4 | Fin | gracias, recibo por correo, monto, propina, tarjeta | «Entendido» | — |

Segunda (Swiggy): desde la página del local, escribir el total del papel y pagar, con desglose y propina ([ver](https://mobbin.com/flows/e3be5cc6-855a-4a1e-bb1a-95c46fdfb3ea)). Enlaces: [pagar](https://mobbin.com/flows/026bb878-9953-4e97-8e57-0ca04f5e7cfd) · [invitar a dividir](https://mobbin.com/flows/d14aa527-cdb0-48fd-ae1e-1d2d7ff199c9).
**Copiar:** QR para que otro se sume desde su teléfono; propina ajustable con − y +. Coincide con ND (tarjeta antes).
**No copiar:** teclear el total (la cuenta sale de las rondas, Q3); deslizar para pagar (nuestro botón normal).
**No visto:** cómo reparte montos entre personas.

## 6c. Pedido en grupo (DoorDash) — **nuevo**: `comida-completa.md` lo deja para después; no antes de abrir sin OK
1 Botón «grupo» en el local → 2 ajustes: quién paga, tope por persona, hora límite → 3 hoja con enlace: mensaje, correo, copiar → 4 barra «ver pedido del grupo» con contador → 5 platos bajo el nombre de cada quien, con «Listo» → 6 el organizador paga todo. Borrar pide confirmar.
Enlaces: [empezar](https://mobbin.com/flows/84eca36d-b076-41f3-a1e9-f501f3192203) · [ver](https://mobbin.com/flows/b53f0e77-2c13-4153-b40f-de8a56a10d25) · [borrar](https://mobbin.com/flows/bda3c94c-7528-4847-bc6b-8fd5bd56ff45). Segunda: Uber Eats, tope, hora límite y guardar el grupo ([ver](https://mobbin.com/flows/49d547ee-5bfe-4913-96ad-302b71e6c8fd)). Gojek deja elegir «cada quien paga lo suyo» ([ver](https://mobbin.com/screens/550fc7a6-2e10-44fb-bf92-5afe66f244c3)).
**Copiar (en la mesa con QR, ya):** platos agrupados por persona y marca «Listo».

## 7. Catering y pedido grande (ninguna enseñó el recorrido entero)
| Nº | Pantalla | Qué muestra | Botón | Después |
|---|---|---|---|---|
| 1 | Entrada (Chick-fil-A) | bajo «Recoger»: «¿Alimentas a un grupo?» | «Pedir catering» | elegir recoger o entrega |
| 2 | Lista (DoorDash) | filtros de fecha, empaque y dieta; «de confianza»; montaje incluido | tocar local | no visto |
| 3 | Tamaño (Uber Eats) | hoja: 1–10, 11–24, 25 o más personas | «Aplicar» | lista filtrada |

Enlaces: [Chick-fil-A](https://mobbin.com/flows/72726d2f-bbe5-40ef-8661-ce0bd45c6505) · [DoorDash](https://mobbin.com/flows/cbabaaf7-6c1a-4f93-87fb-6fac38d19c8c) · [Uber Eats](https://mobbin.com/flows/ea378a09-4205-44d4-a2ba-04d8c017e734).
**Copiar:** la puerta «para un grupo» junto a Entrega/Recoger y el filtro por número de personas.
**No copiar:** carrito directo para eventos: el nuestro es pedir propuesta (C1–C5).
**No visto:** personas, fecha, depósito, cambios y confirmación. No hallado.

## 4b. Escoger lo que falta o llegó mal (visto con búsqueda profunda)
| Nº | Pantalla | Qué muestra | Botón | Después |
|---|---|---|---|---|
| 1 | Artículos (7-Eleven) | casilla «todo el pedido» y una por artículo; bajo cada uno, lo ya marcado | tocar un artículo | 2 |
| 2 | Qué pasó, por artículo (hoja) | **cuántos**, con − y +; equivocado, falta, calidad, dañado | «Guardar» | vuelve a 1; luego «Continuar» |
| 3 | Contar y foto (7-Eleven) | texto y una foto obligatoria | «Enviar» | no visto |
| 4 | Revisar (Walmart) | artículo, motivo y **cuánto vuelve** por partes: subtotal, envío, impuesto | «Enviar» | 5 |
| 5 | Resultado (Walmart) | «tu dinero va en camino», no hay que devolver el artículo, monto | «Listo» | el historial dice la fecha y el plazo del banco |

Enlaces: 7-Eleven [reportar](https://mobbin.com/flows/4d23bdc2-dde5-4f4b-bfb7-e76c70049093), [artículos](https://mobbin.com/screens/082a231c-1468-480a-8d09-cb8d959cffbe), [cancelar](https://mobbin.com/flows/bb07080b-3fcc-455a-af25-918e5ffced92) · Walmart [pedir devolución](https://mobbin.com/flows/de9e4f96-1ace-4ba9-94cd-39383fe3a125).
**Copiar:** 1, 2, 4 y 5 en ese orden; se ve el monto **antes** de enviar. **No copiar:** ofrecer primero crédito por ser más rápido (NA).

## 2b. El pedido en la pantalla bloqueada (decidido: **NH**, después de las pantallas de Comida)
- Gojek: con el teléfono bloqueado se ven la hora, el local, «casi llega» y la barra ([ver](https://mobbin.com/screens/9dfe946f-6d0d-42eb-ac25-398e9651e66c)). Necesita código propio de iPhone y Android: falta su plan con costo; no entra en la 1b.
