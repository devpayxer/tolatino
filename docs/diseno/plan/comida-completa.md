# Comida y Bebidas, completa — plan del 22 dic (decisión DQ)

**No se construye hasta el OK del fundador.** Sale de leer el código de las tres puntas y de recorrer la app de verdad (base local, teléfono). No se recorrieron la computadora ni la app del repartidor: su parte sale del código.
**[V]** = visto en pantalla. **[L]** = solo leído en el código. Rutas desde `apps/web/`. Los puntos de datos personales y seguridad no están aquí: van en el documento privado y entran en C-1.

## En corto

- Comida tiene 60 subcategorías en 6 familias y 811 sugeridos aprobados; ninguno está cargado en la categoría encendida. El camino central existe de punta a punta: ver el menú, pedir para recoger o a domicilio, pagar,
  cocinar, repartir, seguir en el mapa y reseñar; también encargos con fecha, mesa y evento privado en el local.
- No está al nivel de Auto ni de DoorDash en cinco cosas: el restaurante recién publicado nace sin menú; la cocina no se entera sola de un pedido; una entrega que sale mal no tiene cómo cerrarse; la regla de impuesto es una sola
  tasa; y cuatro familias (comida por semana, catering, chef y camión) no tienen su propio flujo.
- Se termina en doce mandatos, en serie. El primero, las cuentas, las promesas y los datos de la gente; el último, el cierre.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Mi cuenta dice «PAGAS AL RECIBIR» en todo pedido en curso, también pagado con tarjeta, y «NO SE COBRÓ» en todo cancelado, aunque se cobrara y devolviera [V] | `app/cuenta/pedidos/Pedidos.tsx:64`; la consulta no trae la forma de pago (`lib/mi-cuenta.ts:26-39`) |
| D2 | El panel escribe «6 %» fijo junto a cada plato; se cobra la tasa de la ciudad [L]. En otro estado diría una cifra y cobraría otra | `app/panel/Menu.tsx`, `tasa_articulo` (0540) |
| D3 | Una sola tasa para todo: ni clase de plato (preparado, pan, bebida, para llevar o en mesa) ni regla sobre envío y cargo de servicio [L] | `lib/margenes-calculo.ts`, `cities.tax_rate` |
| D4 | El impuesto cobrado se queda en la cuenta del negocio [L]. La guía de Pensilvania para plataformas que cobran por un restaurante dice que lo recauda y entrega **la plataforma**, sobre el total con envío y servicio. Leído por el buscador, no en la página: lo confirma el contador | `lib/pagos/pasarela.ts:249` |
| D5 | Una disputa perdida solo se marca: no se ve que se le descuente al negocio, así que la paga To'Latino [L] | `lib/disputas.ts:137` |
| D6 | El carrito dice «Pagas en efectivo al recibir: no se cobra nada en la app» y al pagar viene puesta la tarjeta; y su total no trae el cargo de servicio: $15.72 en el carrito, $18.87 al pagar (ahí ya con la propina) [V] | carrito de `/n/[id]` |
| D7 | El evento privado cobra su menú con otra tabla de impuesto que el pedido [L] (LAUNCH 2432) | `lib/evento-privado.ts` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | El restaurante elige sus platos en el alta y su menú nace vacío: se guardan donde nadie los lee; igual con sus mesas y su costo de envío [V: «REC Sazón» eligió 6 platos, la vista previa los enseñó y su panel dice «Tu menú está vacío»] | `app/(app)/publica/acciones.ts`, `lib/onb/datos.ts:150-168` |
| S2 | Quien marca «delivery propio» en el alta sale con la etiqueta y no puede recibir un delivery hasta entrar a Entrega y guardar [V] | `lib/pedir.ts:104-109` |
| S3 | El tablero de pedidos no se refresca ni suena; depende del aviso al teléfono, y a los 10 minutos el pedido vence [V: 65 segundos con un pedido nuevo, y nada] | `app/panel/Panel.tsx:161` |
| S4 | Una entrega normal que ya salió y no se logra no tiene cierre: el negocio ya no puede cancelar y el cliente no puede decir «no me llegó» [V]. En los encargos sí existe (P-2b) | `lib/pedido-cancelar.ts:55`, `lib/ayuda.ts:35,57`, `lib/repartidor.ts:372` |
| S5 | El repartidor no puede soltar un pedido ni corregir una dirección, y nadie le dice qué hacer si no abren [L] | `lib/repartidor.ts:357-389` |
| S6 | Un pedido aceptado no se puede cambiar: ni más tiempo, ni «se me acabó», ni sustituir; solo cancelar entero [L] | `app/panel/Pedidos.tsx` |
| S7 | «Catering» enciende las cotizaciones en el alta y no hay pantalla ni cola que las atienda en Comida [V: promete «Cotización gratis» sin botón para pedirla] | `lib/solicitudes.ts` (solo Auto y Hogar) |
| S8 | El buscador pone «Ordenar» en negocios que no reciben pedidos: la persona llega a una ficha sin cómo pedir [V] | buscador |
| S9 | Una dirección que el mapa no encuentra se deja guardar y el aviso sale al enviar el pedido [V] | direcciones |
| S10 | «Avísame si se libera una mesa» existe para el cliente y el restaurante no lo ve [L] | `lib/mesa-espera.ts` |

### Promesas que nadie cumple
«La propina va completa a quien entrega» (con equipo propio solo se apunta; nadie lo comprueba) · «Tómale foto a tu menú» (no hay quien la lea) · «El mapa trae los mismos filtros que tenías» (pierde país y tipo de
lugar) · la ayuda dice que un delivery normal puede reclamar «no llegó» · «En tu página sale la calle» a quien cocina en casa (la página enseña solo la zona) · ordenar por «Más cerca» (los Pro van siempre antes).

«Delivery o pickup, ENVÍO $4» en la comida por semana, sin forma de pedir [V] · «Cotización gratis» en catering [V] · «Para comer aquí» en la ficha, sin forma de pedir desde la mesa [V] · un pedido devuelto entero sale en Mi cuenta solo
con su monto, sin decir que se devolvió [V].

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar | platos y negocios, sinónimos, faltas [L] | orden por precio | «sin gluten», «vegano», «para 30 personas», «pastel de cumpleaños»: hoy «sin gluten» lleva a urgencias y a un laboratorio, y «vegana» a un solo negocio [V] |
| Categoría | antojo, país, tipo de lugar, entrega, abierto, nota, precio [L] | | dieta, tiempo hasta tu puerta, costo de envío; familias de los 60 |
| Ficha y menú | secciones, lo más pedido, ofertas, agotado, horario por sección [L] | una sola foto por plato, de cinco que admite | buscador dentro del menú, combos |
| Plato | un nivel de opciones, obligatorio, máximo, nota [L] | 7 marcas de alergia juntas de dos en dos | los 9 alérgenos, «sin declarar», opción dentro de opción, cantidad por opción |
| Carrito | por negocio, 24 horas [L] | el plato que ya no existe se cae sin aviso | lista de carritos, pasar de un aparato a otro, pedir para otra persona |
| Recoger | [L] | | propina, «ya llegué» |
| Entrega | equipo propio o DoorDash, prueba, mapa [L] | zona en línea recta | tiempo que se recalcula |
| Programar | hoy, cada 30 min [V] | | otro día |
| Encargar | fecha, cupo, foto, entrega por franja [V, P-2] | | |
| Mesa | hora real, retener 5 min, cambiar, «voy tarde» [L] | lista de espera | tarjeta en garantía, fila de hoy, QR en la mesa |
| Evento en el local | propuesta, depósito, cambios [L] | el resto se paga allá | pagar el resto en la app |
| Catering, chef, barra | subcategoría y filtro [L] | | todo el flujo |
| Camión | etiqueta [L] | | dónde está hoy, horario del día, avisar |
| Comida por semana | subcategoría [L] | | todo el flujo |
| Pago | tarjeta, efectivo, cupón [L] | propina solo a domicilio | Apple Pay, Google Pay y Cash App (decidido, BT) |
| Seguimiento | pasos, mapa, foto [L] | | propina después, cambiar algo antes de que cocinen |
| Ayuda | seis motivos, reponer o devolver [L] | siempre espera respuesta, hasta 24 h; sin foto | devolución al momento en casos claros |
| Reseña | verificada, fotos, respuesta [L] | | calificar la entrega aparte |
| Mi cuenta y repetir | lista y detalle [L] | repetir solo desde el detalle | repetir en un toque; favoritos |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | cuatro pasos comunes [L] | tres listas de platos para 60 cocinas: a la peruana y a la cafetería les sale mangú [V] | por especialidad: sus sugeridos, su permiso, su forma de vender |
| Menú | editor completo ES/EN, opciones, agotados, en lote [L] | | combos, varios menús, leer la carta de una foto o un PDF |
| Pedidos | tablero, aceptar solo, pausa, mucho trabajo [L] | | que se refresque y suene, minutos por pedido, motivo al rechazar, tope por franja |
| Cocina | | | ticket impreso y pantalla por estación |
| Encargos | agenda, tope, preguntas [V, P-2] | | |
| Entrega | radio, envío, mínimo, equipo, efectivo [L] | | zonas y precio por distancia, valores libres |
| Mesas | áreas, turnos, juntar, sin reserva [L] | | ver la espera, plano, garantía, notas del cliente |
| Clientes | lista [L] | | cuánto y cada cuánto pide, notas |
| Cobros | pagos, comisión, disputas [L] | sin cuenta real | informe de impuestos, cierre del día |
| Informes | ventas por plato, vistas [L] | | por hora, día y canal; minutos reales de cocina |
| Equipo | permisos por parte [L] | | devolver hasta un tope sin ser dueño |

### Repartidor del negocio
Existe [L]: oferta, código de recogida, foto o código, efectivo, llamada con número oculto. Falta: espera guiada si no abren, soltar el pedido, corregir la dirección, dos pedidos en un viaje (queda para después de abrir, como está anotado).
El independiente sigue en la segunda etapa (BN).

### Super Admin
Existe [L]: 360, pausar partes, transacciones, devoluciones, disputas, DoorDash, encargos. Falta: cola de «pedidos sin contestar ahora»; ver ajustes de pedidos, entrega y opciones de un negocio; clase de impuesto por
plato y regla por estado; permisos de cocina por revisar; catering, camión, semana y mesas con su propia vista.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **DoorDash** | Suena y se repite hasta contestar; minutos ajustables por pedido, de cinco en cinco ([tablet](https://help.doordash.com/en-us/merchants/article/tablet-order-manager-overview)) | C-4 |
| **DoorDash** | Lo que falta o llega mal se devuelve al momento y se le descuenta a la tienda, que tiene 14 días para reclamar | C-3 |
| **Uber Eats** | Si no abren: reloj en la puerta, la app llama también, y a los minutos se cierra | C-3 |
| **Uber Eats** | La alergia la escribe el cliente, sale en rojo en la cocina, y el restaurante la acepta, la ajusta o la rechaza ([alergias](https://www.uber.com/en-nz/blog/managing-allergy-requests-on-uber-eats)) | C-6 |
| **Toast** | Tope de platos cada 15 minutos, que alarga la hora prometida; pantalla de cocina; días máximos para programar | C-4, C-7 |
| **ezCater** | Cuántas personas come cada bandeja y aviso si no alcanza para tus invitados; plazo y política de cancelar de cada negocio, a la vista ([preguntas](https://ezcater.com/company/faqs), [cancelar](https://catering.ezcater.com/en/help/customer-cancellations)) | C-8 |
| **Resy y OpenTable** | Avisar cuando se libera una mesa; tarjeta en garantía y cargo por no llegar, dicho antes | C-11 |
| **StreetFoodFinder y Roaming Hunger** | La semana del camión y «está aquí ahora» | C-9 |
| **Shef y CookUnity** | Menú de la semana, corte para pedir, saltar o pausar una semana | C-10 |

Son páginas leídas por el buscador; no se abrieron todas enteras. Al terminar seguirá faltando frente a ellas: flota propia, membresía, pedido en grupo, anuncios dentro del menú, conexión con la caja del restaurante (Toast, Square,
Clover) y rutas de varios pedidos. Lo que tendremos y ellas no juntan: español primero, cocina casera con su permiso, encargos, catering, mesa y camión en la misma página.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| El restaurante no contesta | suena y se repite; a los 5 minutos se llama a su teléfono; a los 10 vence, no se cobra, y se ofrecen otros parecidos |
| Se acabó un plato ya aceptado | el negocio propone quitarlo (baja el cobro) o cambiarlo; el cliente decide; sin respuesta en 5 minutos se quita |
| Va tarde | el negocio añade minutos y se le avisa; pasados 30 de la hora prometida, el cliente puede cancelar sin costo si todavía no salió |
| Nadie abre | reloj de 5 minutos, dos llamadas, foto; después, decisión 2 |
| «No me llegó» | se puede reclamar desde la hora prometida y hasta 7 días después (igual que los encargos); sin prueba de entrega se devuelve todo |
| Falta algo o llegó mal | decisión 3 |
| Lo pierde DoorDash | como hoy: el cliente recupera todo y el negocio cobra su comida |
| Se queda sin repartidor | pasa a DoorDash si el negocio lo encendió; si no, el cliente elige recoger (se le devuelve el envío) o cancelar sin costo |
| Alergia que no se puede atender | el negocio la rechaza y no se cobra |
| El camión no llegó a su parada | se avisa a quien ordenó; cancela sin costo |
| Catering: baja el número de invitados | se cambia hasta el plazo del negocio; después paga lo cotizado |
| Negocio suspendido o cerrado | decisión DE: termina o devuelve lo aceptado y no recibe nada nuevo |
| Permiso vencido | deja de recibir (DH); lo ya aceptado se cumple, y al cliente se le avisa si lo suyo es de otro día |

## 5. Las reglas que se fijan antes de construir

### Dinero (lo que será al terminar)
| | Paga | Comisión | Cargo de servicio | Propina | Si se cancela |
|---|---|---|---|---|---|
| Recoger | tarjeta al aceptar, o en el local | 10 % | 8 %, solo tarjeta | opcional, para el negocio | gratis hasta que acepta; después, solo el negocio, que devuelve todo |
| Entrega propia | igual | 10 %, sin contar envío ni propina | igual | entera para quien entrega, con su recibo | igual |
| DoorDash | tarjeta | igual | igual | igual | igual; si la culpa es del negocio, paga lo que cobre DoorDash |
| Encargo | tarjeta, todo al aceptar (DB) | 10 % | igual | igual | gratis hasta el corte |
| En la mesa | tarjeta | decisión 6 | no | opcional | lo que no se ha mandado a cocina |
| Mesa reservada | nada; tarjeta en garantía si el negocio lo activa | 0 | no | – | decisión 5 |
| Catering, chef, barra | depósito y resto, los dos en la app | 10 % de la comida y el servicio | no | opcional, al terminar | plazo del negocio; después se pierde el depósito |
| Comida por semana | tarjeta, cada semana en el corte | 10 % | igual que un pedido | opcional | se salta o se deja hasta el corte |
| Evento en el local | como hoy | 8 % del depósito | no | – | como hoy |

El cobro siempre con lo que vio la persona. Una devolución vuelve en la misma proporción la comisión y el cargo de servicio. En efectivo To'Latino no cobra nada, como hoy.

### Por estado, siempre dato (DG)
Clase del plato (preparado, pan, bebida, dulce, alcohol, en la mesa o para llevar) y su tasa · si el envío, el servicio y la propina obligatoria llevan impuesto · quién lo recauda y lo entrega · permiso de cocina, de camión y de venta
ambulante · qué puede vender una cocina de casa, si puede entregar, tope de venta al año y su etiqueta · alcohol (horas, clases, licencia), que hoy tiene «Pensilvania» escrito en el código. Más de 40 estados dejan vender en línea la comida
hecha en casa, cada uno con lo suyo. Un estado sin su regla: lo regulado no se ofrece, y el impuesto no se adivina, la ciudad no abre.

### Alérgenos
Los nueve de la ley federal, cada uno por separado: leche, huevo, pescado, mariscos, nueces, maní, trigo, soya y sésamo; más gluten, vegano, vegetariano, halal y picante. Tres estados: «lleva», «no lleva» y **«el negocio no lo ha dicho»**.
Nunca se deduce un «no lleva», y el filtro «sin maní» solo enseña lo declarado. Los sugeridos cargados nacen «sin decir».

### Personas y datos
Todo pedido sigue la regla de datos de los encargos (P-2b): cada quien ve lo que necesita para cumplir, cuando lo necesita, y después se borra de la pantalla. Chef y barra van a casas: el cliente ve nombre y foto de quien va, y los dos tienen «No me siento seguro» (la misma pieza de Hogar H-3).

### Gratis y Pro
| Función | Gratis | Pro |
|---|---|---|
| Menú, recoger, entrega, encargos | sí, con el tope de platos y de pedidos al mes de hoy | sin tope |
| Refresco, sonido, ticket impreso, minutos por pedido | sí: sin esto un pedido se pierde | sí |
| Ubicación del camión, impuestos, alérgenos, permisos | sí | sí |
| Pantalla de cocina, tope por franja, informes, combos | no | sí |
| Mesas, garantía, QR en la mesa | no | sí, como hoy |
| Catering y comida por semana | recibir y contestar hasta el tope del mes | sin tope |
El tope nunca corta algo ya empezado.

## 6. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Familias que completa | Horas | % tokens |
|---|---|---|---|---|---|
| **C-1** | Cuentas, promesas y datos | D1, D2, D6; S8, S9; cada promesa de la sección 1, se cumple o se quita; los puntos privados de datos | | 4 a 5 | 9 |
| **C-2** | Alta y catálogo por especialidad | cargar las 60 y los 811 (con la porción C de Auto); S1, S2; sugeridos en el panel; perfil, botón y permiso de cada una (DH); familias en la categoría | Restaurante, para llevar (base) | 7 a 9 | 18 |
| **C-3** | La entrega que sale mal | S4, S5; ayuda con foto y al momento; pedido sin repartidor; D5 | | 8 a 10 | 19 |
| **C-4** | Cocina viva | S3, S6; ticket impreso; pantalla de cocina; tope por franja; cola del Super Admin | Restaurante, para llevar | 8 a 10 | 19 |
| **C-5** | Impuesto por plato y por estado | D3, D4 (las dos formas, elegida por estado), D7; informe para el contador; cocina de casa y alcohol sin «PA» en el código | | 8 a 10 | 20 |
| **C-6** | Menú completo y alergias | los nueve alérgenos, petición de alergia, dieta en buscar y filtrar, buscador en el menú, combos, opción dentro de opción, leer la carta de una foto | | 8 a 10 | 19 |
| **C-7** | Pedir mejor | otro día, propina al recoger y después, repetir en un toque, carritos, para otra persona, zonas de entrega; Apple Pay, Google Pay y Cash App | Pan y encargos | 9 a 11 | 21 |
| **C-8** | Catering, chef y barra | S7; pedir cotización, propuesta por persona o bandeja, depósito, cambios, pago final; bandejas para ordenar | Catering, chef y barra | 9 a 11 | 22 |
| **C-9** | Camión y ambulante | la semana, «estoy aquí» en un toque, mapa, avisar a seguidores, ordenar para recoger en esa parada | Camión y ambulante | 5 a 6 | 11 |
| **C-10** | Comida por semana y cocina de casa | menú de la semana, corte, plan que se renueva, saltar, pausar; entrega por día; con el motor de planes de H-5 | Cocina casera y por semana | 8 a 9 | 18 |
| **C-11** | Mesas | S10; fila de hoy, garantía, plano, QR para pedir y pagar en la mesa | | 9 a 11 | 21 |
| **C-12** | Cierre | clientes, informes, triángulo completo, ayuda ES/EN, comparación final, capturas en teléfono y computadora, las seis familias de punta a punta | las seis | 8 a 9 | 20 |

**Total: 91 a 111 horas de trabajo y cerca del 217 % de los tokens de una semana.** Las horas salen de lo que tardaron P-1, P-2 y P-2b; el porcentaje es una estimación. Manda el turno de subidas y los tokens, compartidos con Hogar:
**unas tres semanas de reloj**. Si hay que ver algo antes, C-1 a C-4 dejan la comida de todos los días lista en la primera semana.

Dinero, permisos y datos los escribe un modelo y los revisa otro, de dos miradas. Una subida por mandato, con sus capturas. C-10 va después de H-5 (planes de Hogar) para no hacer dos motores; si H-5 se retrasa, cambia de sitio con C-11.
Mercados usa el mismo pedido, reparto y ayuda: C-3, C-4 y C-5 repiten sus pruebas.

## 7. Pendiente de antes, y dónde entra
Tope de DoorDash en Márgenes (LAUNCH 2336, bloquea) → C-3 · impuesto del evento privado (2432) y del envío (2422) → C-5 · edad de los sugeridos (2431) y permisos (2428) → C-2 · alcohol antes de encender (2343 a 2377) y ofertas sobre alcohol
(2347) → C-5 · «Pickup» por «Recoger» (2435) → C-1 · umbral de cancelaciones y conversión (2311, 2327) → C-12 · llamadas y SMS de verdad (2224, 348) → con las cuentas reales. Error de React en `/c/comida` → parche propio, aparte de este plan.
**Migraciones:** quedan 13 números libres en este carril (0546 a 0548 y 0560 a 0569); hará falta otro tramo hacia C-8.

**Dudas del catálogo; rige lo más conservador hasta que se pida otra cosa:** cada negocio pone el tamaño de sus bandejas y dice cuántos comen · el buffet admite las tres formas · los nombres de refrescos se quedan y las energéticas no se
sugieren · un plan bajo en carbohidratos se puede llamar así, sin prometer nada de salud · bartender por hora, apagado hasta el abogado (DH).

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Quién recauda y entrega el impuesto de un pedido? | **Construir las dos formas y que cada estado diga cuál.** En Pensilvania parece que nos toca a nosotros: lo confirma el contador antes de cobrar un pedido real |
| 2 | Nadie abre la puerta y la comida ya está hecha: ¿se devuelve? | **No**, como DoorDash y Uber Eats: 5 minutos de reloj, dos llamadas y foto. El negocio puede devolver si quiere. En encargos sigue como lo aprobaste |
| 3 | ¿Devolución al momento si falta algo o llegó mal? | Sí: con foto, hasta $20 y dos al mes por persona, a cargo del negocio, que tiene 14 días para reclamarla. Lo demás, como hoy |
| 4 | ¿Quién paga una disputa perdida con el banco? | El negocio que cobró, salvo que la culpa sea nuestra o de DoorDash |
| 5 | ¿Tarjeta en garantía para reservar mesa? | Sí, si el restaurante la activa: hasta $25 por persona, solo si no llega o cancela tarde, dicho antes. Construida y apagada hasta el abogado |
| 6 | Pedir y pagar en la mesa con un QR: ¿qué comisión? | **5 %**, sin cargo al cliente: ya está sentado allí, y el 10 % haría que nadie lo use |
| 7 | ¿El catering se paga entero en la app? | Sí, depósito y resto, con el 10 % de siempre |
| 8 | ¿Se cobra la comida por semana cada semana? | Sí, al cerrar el pedido de esa semana, nunca el mes por adelantado |
| 9 | ¿Conectar con la caja del restaurante (Toast, Square, Clover)? | **Después de abrir.** Mientras, ticket impreso y pantalla de cocina propios |

## 9. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las seis familias probadas de punta a punta, ninguna promesa sin quien la cumpla, y tu OK.
