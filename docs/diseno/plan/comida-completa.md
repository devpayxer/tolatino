# Comida y Bebidas, completa — plan del 22 dic (decisión DQ)

**Aprobado por el fundador el 22 dic con sus diez decisiones (EA): «Apruebo Comida y las 10».** Sale de leer el código de las tres puntas y de recorrer la app de verdad (base local, teléfono). No se recorrieron la computadora ni la app del repartidor: su parte sale del código.
**[V]** = visto en pantalla. **[L]** = solo leído en el código. Rutas desde `apps/web/`. Los puntos de datos personales y seguridad no están aquí: van en el documento privado, en su propia subida.

## En corto

- Comida tiene 60 subcategorías en 6 familias y 811 sugeridos aprobados; ninguno está cargado en la categoría encendida. El camino central existe de punta a punta: ver el menú, pedir para recoger o a domicilio, pagar, cocinar, repartir,
  seguir en el mapa y reseñar; también encargos con fecha, mesa y evento privado en el local.
- No está al nivel de Auto ni de DoorDash en cuatro cosas: el restaurante recién publicado nace sin menú; la cocina no se entera sola de un pedido; una entrega que sale mal no tiene cómo cerrarse; y cuatro familias (comida por semana,
  catering, chef y camión) no tienen su propio flujo.
- Lo que hoy está roto no espera al plan: va en **dos subidas propias, antes**. Después, diecinueve mandatos chicos en serie. Los primeros cuatro dejan bien la comida de todos los días.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Mi cuenta dice «PAGAS AL RECIBIR» en todo pedido en curso, también pagado con tarjeta, y «NO SE COBRÓ» en todo cancelado, aunque se cobrara y devolviera [V]. Lo devuelto entero sale solo con su monto [V] | `app/cuenta/pedidos/Pedidos.tsx:64`; la consulta no trae la forma de pago (`lib/mi-cuenta.ts:26-39`) |
| D2 | El impuesto cobrado se queda en la cuenta del negocio [L]. La guía de Pensilvania para plataformas que cobran por un restaurante dice que lo recauda y entrega **la plataforma**, sobre el total con envío y servicio. Leído por el buscador, no en la página: lo confirma el contador | `lib/pagos/pasarela.ts:249` |
| D3 | El carrito dice «Pagas en efectivo al recibir: no se cobra nada en la app» y al pagar viene puesta la tarjeta; y su total no trae el cargo de servicio: $15.72 en el carrito, $18.87 al pagar (ahí ya con la propina) [V] | carrito de `/n/[id]` |
| D4 | El evento privado cobra su menú con otra tabla de impuesto que el pedido [L] (LAUNCH 2432) | `lib/evento-privado.ts` |

La clase de impuesto de cada plato, la tasa por estado y el «6 %» escrito a mano los hace la porción C de Auto (`ca7a-c.md`).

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
| S10 | En Mercados, un pedido aceptado no lo puede cancelar nadie y la ayuda no se abre: la única salida es marcarlo entregado, y eso lo cobra [L] | `lib/mercado.ts:633-700` |
| S11 | «Cerrar por hoy» no pregunta qué pasa con los pedidos que siguen vivos [L] | `app/panel/acciones.ts:38-50` |
| S12 | «Avísame si se libera una mesa» existe para el cliente y el restaurante no lo ve [L] | `lib/mesa-espera.ts` |

### Promesas que nadie cumple
«La propina va completa a quien entrega» (con equipo propio solo se apunta; nadie lo comprueba) · «Tómale foto a tu menú» (no hay quien la lea) · «El mapa trae los mismos filtros que tenías» (pierde país y tipo de
lugar) · la ayuda dice que un delivery normal puede reclamar «no llegó» · «En tu página sale la calle» a quien cocina en casa (la página enseña solo la zona) · ordenar por «Más cerca» (los Pro van siempre antes).

«Delivery o pickup, ENVÍO $4» en la comida por semana, sin forma de pedir [V] · «Cotización gratis» en catering [V] · «Para comer aquí» en la ficha, sin forma de pedir desde la mesa [V].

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
| Ayuda | ocho motivos, reponer o devolver [L] | siempre espera respuesta, hasta 24 h; sin foto | devolución al momento en casos claros |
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

### Dónde queda cada «falta»
| Va en | Qué |
|---|---|
| C-1 | aviso cuando un plato se cae del carrito |
| C-3 | calificar la entrega aparte; el equipo devuelve hasta un tope; el tiempo que se recalcula en camino |
| C-6 | filtros por dieta, tiempo y envío; varias fotos; cantidad por opción; combos |
| C-4b | cierre del día |
| C-7a | «ya llegué»; zonas y precio por distancia, con valores libres |
| C-8a | pagar en la app el resto del evento |
| C-12 | cuánto y cada cuánto pide un cliente, y notas; informes por hora, día y canal; ajustes de pedidos y entrega en el Super Admin |

**Después de abrir (el fundador puede subir cualquiera):** pasar el carrito de un aparato a otro · platos favoritos · cambiar un pedido antes de que cocinen (hoy se cancela y se pide otra vez) · varios menús completos (el horario por sección ya
existe) · plano dibujado del salón · dos pedidos en un viaje · conexión con la caja del restaurante · pedido en grupo · membresía.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **DoorDash** | Suena y se repite hasta contestar; minutos ajustables por pedido, de cinco en cinco ([tablet](https://help.doordash.com/en-us/merchants/article/tablet-order-manager-overview)) | antes, y C-4a |
| **DoorDash** | Lo que falta o llega mal se devuelve al momento y se le descuenta a la tienda, que tiene 14 días para reclamar | C-3 |
| **Uber Eats** | Si no abren: reloj en la puerta, la app llama también, y a los minutos se cierra | C-3 |
| **Uber Eats** | La alergia la escribe el cliente, sale en rojo en la cocina, y el restaurante la acepta, la ajusta o la rechaza ([alergias](https://www.uber.com/en-nz/blog/managing-allergy-requests-on-uber-eats)) | C-6 |
| **Toast** | Tope de platos cada 15 minutos, que alarga la hora prometida; pantalla de cocina; días máximos para programar | C-4b, C-7a |
| **ezCater** | Cuántas personas come cada bandeja y aviso si no alcanza para tus invitados; plazo y política de cancelar de cada negocio, a la vista ([preguntas](https://ezcater.com/company/faqs), [cancelar](https://catering.ezcater.com/en/help/customer-cancellations)) | C-8a |
| **Resy y OpenTable** | Avisar cuando se libera una mesa; tarjeta en garantía y cargo por no llegar, dicho antes | C-11a |
| **StreetFoodFinder y Roaming Hunger** | La semana del camión y «está aquí ahora» | C-9 |
| **Shef y CookUnity** | Menú de la semana, corte para pedir, saltar o pausar una semana | C-10 |

Son páginas leídas por el buscador; no se abrieron todas enteras. Al terminar seguirá faltando frente a ellas: flota propia, membresía, pedido en grupo, anuncios dentro del menú, conexión con la caja del restaurante (Toast, Square,
Clover) y rutas de varios pedidos. Lo que tendremos y ellas no juntan: español primero, cocina casera con su permiso, encargos, catering, mesa y camión en la misma página.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| El restaurante no contesta | suena y se repite; a los 5 minutos se llama a su teléfono, una vez; a los 10 vence, no se cobra, y se ofrecen otros parecidos |
| Se acabó un plato ya aceptado | el negocio propone quitarlo o cambiarlo, con las propuestas que ya usa Mercados. Quitarlo es una devolución parcial; cambiarlo nunca cuesta más sin un cobro que el cliente confirme. Sin respuesta en 5 minutos, se quita |
| Va tarde | el negocio añade minutos y se avisa; pasados 30 de la hora prometida, el cliente cancela sin costo si todavía no salió |
| Cierra de golpe | antes de cerrar decide cada pedido vivo: lo termina o lo cancela y se devuelve |
| Nadie abre | reloj de 5 minutos, dos llamadas, foto; después, pregunta 1. Con DoorDash rige BO |
| «No me llegó» | desde la hora prometida y hasta 7 días después (Tiendas, desde la fecha de envío, con su plazo); sin prueba de entrega se devuelve todo, propina incluida |
| «En camino» hace demasiado | avisa al negocio y, si sigue, entra en la cola del equipo |
| Falta algo o llegó mal | pregunta 2 |
| **«Me enfermé», «venía algo raro», alergia** | motivo propio: 911 si es grave; va directo al equipo; no se cierra con dinero; el equipo puede pausar el plato o el negocio |
| El repartidor no se siente seguro | se va sin esperar el reloj, se abre un caso urgente y no cuenta en su contra |
| Lo pierde DoorDash | como hoy: el cliente recupera todo y el negocio cobra su comida |
| Se queda sin repartidor | pasa a DoorDash si el negocio lo encendió; si no, el cliente elige recoger (se le devuelve el envío) o cancelar sin costo |
| Alergia que no se puede atender | el negocio la rechaza y no se cobra |
| Pedido muy grande | más de 20 de un plato se puede pedir, pero «aceptar solo» no lo acepta: pasado un monto que pone el negocio, lo decide una persona |
| La tarjeta no pasa (resto del catering, semana, garantía) | se reintenta y se avisa; sin pago antes del corte no se cocina: el catering se cancela con la regla del negocio, la semana se salta sola y la mesa se reserva sin garantía solo si el negocio quiere |
| El camión no llegó a su parada | se avisa a quien ordenó, que cancela sin costo |
| Catering: baja el número de invitados | se cambia hasta el plazo del negocio; después paga lo cotizado |
| Negocio suspendido o cerrado | decisión DE: termina o devuelve lo aceptado y no recibe nada nuevo |
| Permiso vencido | deja de recibir (DH); lo ya aceptado se cumple, y a quien tiene algo para otro día se le avisa |

### La comida por semana
| Caso | Regla |
|---|---|
| Saltar o pausar | gratis hasta el corte; después, esa semana se cobra |
| El negocio no puede esa semana | la salta él, no se cobra, y el cliente se entera antes del corte |
| Cambia el precio o el menú | se avisa antes; el precio nuevo vale solo si el cliente acepta |
| El negocio cierra después de cobrar | se devuelve entera esa semana |
| No recogió o no abrió | la comida estaba hecha: no se devuelve; se dice al apuntarse |
| El tope del plan Gratis | una suscripción cuenta como un pedido al mes |

## 5. Las reglas que se fijan antes de construir

### Dinero (lo que será al terminar)
| | Paga | Comisión | Cargo de servicio | Propina | Si el cliente cancela |
|---|---|---|---|---|---|
| Recoger | tarjeta al aceptar, o en el local | 10 % | sí, solo tarjeta | opcional, para el negocio | gratis hasta que lo aceptan. Después solo si va más de 30 minutos tarde |
| Entrega propia | igual | 10 % | igual | BA: directa al repartidor si conectó su banco; si no, al negocio, marcada como suya | igual, o si se quedó sin repartidor |
| DoorDash | tarjeta | 10 % | igual | al pedir; no se añade después | igual; el viaje ya pedido lo paga el negocio si la demora fue suya; si no, To'Latino |
| Encargo | tarjeta, todo al aceptar (DB) | 10 % | igual | como su entrega | gratis hasta el corte |
| Pastel a la medida | tarjeta, todo al aprobar el precio | 10 % | igual | igual | hasta el corte del negocio |
| En la mesa | tarjeta | pregunta 5 | no | opcional | lo que no se ha mandado a cocina |
| Mesa reservada | nada; tarjeta en garantía si el negocio la activa | 0 | no | – | pregunta 4 |
| Catering, chef, barra | depósito y resto, los dos en la app | pregunta 6 | no | opcional, al terminar | gratis hasta el plazo del negocio; después pierde el depósito |
| Comida por semana | tarjeta, cada semana en el corte | 10 % | como un pedido | opcional | hasta el corte |
| Evento en el local | como hoy; el resto, también en la app | pregunta 6 | no | – | como hoy |

- **Cargo de servicio (BO):** 8 % del subtotal, mínimo $0.99 y máximo $4.99, más $2 si el subtotal es menor de $12; valores por ciudad. **Comisión:** sobre el subtotal menos el cupón, sin envío, propina ni impuesto.
- **Al devolver una parte:** la comisión vuelve en proporción y el cargo de servicio se recalcula: puede bajar, nunca sube (DF).
- **Propina:** después de entregado solo con equipo propio; en efectivo va en la mano; si el pedido no llegó, vuelve entera.
- **En efectivo** To'Latino no cobra nada, como hoy, y no hay devolución al momento.

### Por estado, siempre dato (DG)
La clase del plato y su tasa las pone la porción C; Comida lee **una sola fuente** (hoy hay dos: `cities.tax_rate` y `tax_rules`). Aquí se añade: si el envío, el servicio y la propina obligatoria llevan impuesto; en la mesa o para llevar;
qué puede vender una cocina de casa, si puede entregar, su tope al año y su etiqueta. **Quién recauda y entrega el impuesto** lo contesta el contador (`docs/legal/para-el-contador.md`): hasta entonces se queda como hoy, y ningún pedido real se cobra
sin esa respuesta. Permisos (DH), mesa con depósito (DI) y lo que dice «PA» van en «Reglas por estado».

### Alérgenos
Los nueve de la ley federal, cada uno por separado: leche, huevo, pescado, mariscos, nueces, maní, trigo, soya y sésamo; más gluten, vegano, vegetariano, halal y picante. Tres estados: «lleva», «no lleva» y **«el negocio no lo ha dicho»**.
Nunca se deduce un «no lleva», y el filtro «sin maní» solo enseña lo declarado. La marca que trae un sugerido es una **sugerencia por confirmar** que ve solo el dueño. **El Compa** dice solo lo declarado; si no está dicho, contesta que hay que
preguntar al restaurante, con su prueba.

### Personas y datos
Todo pedido sigue la regla de datos de los encargos (P-2b). La petición de alergia la ven el cliente, la cocina de ese pedido y el equipo si hay un caso; nunca el repartidor, DoorDash, la reseña, un aviso ni El Compa de otra persona. Los datos de un evento
(dirección, invitados) los ve quien tiene la cotización, y se cierran al terminar o rechazarse. Las dos cosas entran en exportar y borrar la cuenta, con guardián. Chef y barra van a casas: el cliente ve nombre y foto de quien va, y los
dos tienen «No me siento seguro» (la pieza de Hogar H-3).

### Gratis y Pro (pregunta 9)
| Función | Gratis | Pro |
|---|---|---|
| Menú, recoger, entrega, encargos, pastel a la medida | con el tope de platos y de pedidos al mes de hoy | sin tope |
| Refresco, sonido, minutos por pedido, ticket impreso | sí: sin esto un pedido se pierde | sí |
| Camión, impuestos, alérgenos, permisos | sí | sí |
| Pantalla de cocina, tope por franja, informes, combos | no | sí |
| Mesas, garantía, QR en la mesa | no | sí, como hoy |
| Catering y comida por semana | hasta el tope del mes | sin tope |

El tope nunca corta algo ya empezado.

## 6. Lo que se construye, en orden (en serie, CF)

**Antes del plan, en subidas propias:**
| | Qué deja hecho | Horas | % tokens |
|---|---|---|---|
| **A-1** Pedidos sin callejón | S10; «no se entregó» y «no me llegó» una sola vez para Comida, Mercados y Tiendas con envío; alarma de «en camino» demasiado tiempo. Resuelve S4 | 6 a 8 | 15 |
| **A-2** El panel se entera | S3: refresco y sonido en pedidos, encargos, mercado, apartados, citas y mesas; D1, D3 y S8 | 4 a 5 | 9 |

*El sonido:* funciona con el panel abierto, en teléfono, tableta o computadora, después de tocar una vez «Activar sonido» (el navegador lo exige); la pantalla se mantiene encendida donde el aparato lo permite. Si se duerme, llega el aviso al teléfono como hoy, y
al despertar el tablero se pone al día. En la app del negocio suena el aviso del sistema. Hogar H-6 hereda la pieza.

| | Mandato | Qué deja hecho | Se prueba y se puede encender | Horas | % tokens |
|---|---|---|---|---|---|
| **C-1** | Promesas y recorrido | cada promesa de la sección 1, se cumple o se quita; S9; las preguntas al contador; recorrer la app del repartidor, la computadora y el inglés, y sumar aquí lo que salga | | 4 a 5 | 9 |
| **C-2** | Alta por especialidad | con la porción C servida: S1, S2; sugeridos en el panel; perfil, botón y permiso de cada una; familias en la categoría; encendido por familia, con su edad lista | Restaurante, para llevar | 7 a 9 | 17 |
| **C-4a** | Cocina viva | S6 (minutos, plato agotado), S11, motivo al rechazar, llamada automática, pedido grande, cola de «sin contestar» | | 7 a 9 | 17 |
| **C-3** | La entrega que sale mal | S5; espera guiada; foto y devolución al momento; seguridad alimentaria; «No me siento seguro»; propina (BA); lo pendiente de DoorDash (sección 7) | | 9 a 11 | 22 |
| **C-5** | Impuesto que falta | D2 según el contador, D4; envío, servicio y propina obligatoria; en la mesa o para llevar; una sola fuente; cocina de casa por estado; informe | | 5 a 6 | 12 |
| **C-5b** | Disputas, en todas las categorías | decisión 3: la paga el negocio que cobró, menos lo ya devuelto, de sus próximos pagos; las excepciones; aviso, Cobros, vigilancia de saldos, ayuda y términos (nota al abogado). Boletos sigue como está | | 5 a 7 | 14 |
| **C-6** | Menú completo y alergias | alérgenos en tres estados, petición de alergia, dieta en buscar y filtrar, buscador en el menú, combos, opción dentro de opción, libra y media, leer la carta de una foto | | 9 a 11 | 21 |
| **C-4b** | Cocina con mucho trabajo | ticket impreso, pantalla por estación, tope por franja, cierre del día | | 6 a 7 | 14 |
| **C-7a** | Pedir mejor | otro día, propina al recoger y después, repetir en un toque, carritos, para otra persona, zonas y precio por distancia | | 7 a 9 | 17 |
| **C-7b** | Carteras | Apple Pay, Google Pay y Cash App (BT) | | 4 a 5 | 10 |
| **C-7c** | Pastel a la medida | foto, porciones y fecha; el negocio pone precio; se aprueba y se paga | Pan y encargos | 5 a 6 | 12 |
| **C-8a** | Catering | S7 sobre el motor del evento en el local y la pieza de H-4a: propuesta por persona, bandeja o buffet, depósito, cambios, resto en la app; enciende los 15 «se cotiza» | | 8 a 9 | 19 |
| **C-8b** | Chef y barra sin alcohol | chef para un evento o cada semana; barra de cocteles **sin alcohol**, jugos, café; quién va | Catering, chef y barra | 5 a 6 | 12 |
| **C-9** | Camión y ambulante | la semana, «estoy aquí» en un toque, mapa, avisar a seguidores, ordenar en esa parada; contratarlo para un evento (con C-8a) | Camión y ambulante | 5 a 7 | 13 |
| **C-10** | Comida por semana y cocina de casa | menú de la semana, corte, plan que se renueva, sus casos; con el motor de planes de H-5, donde el momento de cobrar es un dato | Cocina casera y por semana | 8 a 10 | 20 |
| **C-11a** | Mesas | S12, fila de hoy, tarjeta en garantía | | 6 a 7 | 14 |
| **C-11b** | QR en la mesa | ver la carta, pedir y pagar desde la mesa | | 5 a 6 | 12 |
| **C-13** | Alcohol | las entradas de alcohol de LAUNCH y las barras con alcohol; construido y **apagado hasta el abogado** | | 6 a 8 | 16 |
| **C-12** | Cierre | clientes, informes, triángulo completo, comparación final, capturas en teléfono y computadora, las seis familias de punta a punta | las seis | 8 a 9 | 20 |

**Total: 119 a 147 horas y cerca del 291 % de los tokens de una semana; con A-1 y A-2, 129 a 160 horas y el 315 %.** Es más que en el primer borrador porque entraron el pastel, el alcohol, las disputas y lo que faltaba. Las horas salen de lo que tardaron P-1, P-2 y P-2b; el
porcentaje es una estimación. Solo Comida son unas tres semanas de tokens; **compartidos con Hogar (162 %), unas cinco semanas para terminar las dos**. A-1, A-2, C-1, C-2, C-4a y C-3 son el 28 % de Comida y dejan bien la comida de todos los días.

Dinero, permisos y datos los escribe un modelo y los revisa otro, de dos miradas. Una subida por mandato, con sus capturas, su ayuda ES/EN y las acciones de El Compa que le toquen. Si H-5 se retrasa, C-10 cambia de sitio con C-11a.
Mercados usa el mismo pedido, reparto y ayuda: A-1, C-3, C-4a y C-5 repiten sus pruebas. **Migraciones:** 0546 a 0548, 0560 a 0569 y 0690 a 0719.

## 7. Pendiente de antes, y dónde entra
**DoorDash (LAUNCH 2254, 2285, 2296, 2326, 2328 y los dos que bloquean de 2336) → C-3, antes de «otro día»** · impuesto del evento privado (2432) y del envío (2422) → C-5 · permisos (2428) → C-2 · alcohol antes de encender (2343 a 2377) y
ofertas sobre alcohol (2347) → C-13 · «Pickup» por «Recoger» (2435) → C-1 · umbral de cancelaciones y conversión (2311, 2327) → C-12 · llamadas y SMS de verdad (2224, 348) → con las cuentas reales. La **llamada automática** al
negocio no existe hoy (solo se conectan dos personas): se construye con el simulador, una sola por pedido, con el consentimiento del negocio en su panel, y su texto va al abogado.

**Dudas del catálogo; rige lo más conservador hasta que se pida otra cosa:** cada negocio pone el tamaño de sus bandejas y dice cuántos comen · el buffet admite las tres formas · los nombres de refrescos se quedan y las energéticas no se
sugieren · un plan bajo en carbohidratos se puede llamar así, sin prometer nada de salud · bartender por hora, apagado hasta el abogado (DH).

## 8. Decisiones del fundador (aprobadas las diez, tal como están)
| # | Pregunta | Decidido |
|---|---|---|
| 1 | Nadie abre la puerta y la comida ya está hecha, con el repartidor del negocio: ¿se devuelve? | **No**, como DoorDash y Uber Eats: 5 minutos de reloj, dos llamadas y foto. El negocio puede devolver si quiere. En los encargos sigue lo de hoy: vuelve todo menos el envío y la propina |
| 2 | ¿Devolución al momento si falta algo o llegó mal? | Sí: con foto, hasta $20 y dos al mes por persona, a cargo del negocio, que tiene 14 días para reclamarla. Si lo llevó DoorDash y la culpa es suya, no la paga el negocio. Nunca en efectivo |
| 3 | Hoy To'Latino paga toda disputa perdida con el banco (BJ). ¿Lo cambiamos, en todas las categorías? | **Sí:** la paga el negocio que cobró, menos lo ya devuelto, y se descuenta de sus próximos pagos. To'Latino pone el cargo del banco y las que sean culpa nuestra, de DoorDash, o con la entrega probada; y si el negocio ya no tiene saldo |
| 4 | ¿Tarjeta en garantía para reservar mesa? | Sí, si el restaurante la activa: hasta $25 por persona, solo si no llega o cancela tarde, dicho antes. Construida y apagada hasta el abogado |
| 5 | Pedir y pagar en la mesa con un QR: ¿qué comisión? | **5 %, mínimo $1.00 por cuenta**, sin cargo al cliente. Con la tarifa normal de tarjeta (2.9 % + $0.30), el 5 % solo pierde por debajo de unos $16, o $20 si hay propina; el mínimo lo cubre |
| 6 | ¿Qué cobramos en eventos? | Catering, chef y barra: **10 % de lo pagado en la app**, sin cargo al cliente. Evento en el local: sigue el **8 %**, también sobre el resto si lo pagan en la app |
| 7 | ¿La comida por semana se cobra cada semana? | Sí, en el corte, antes de cocinar; nunca el mes por adelantado |
| 8 | ¿Conectar con la caja del restaurante (Toast, Square, Clover) antes de abrir? | **No.** Mientras, ticket impreso y pantalla de cocina propios. Lo demás que queda para después está en la sección 2 |
| 9 | ¿Qué queda solo para Pro? | Pantalla de cocina, tope por franja, informes, combos y mesas. Lo que evita perder un pedido, y la seguridad, es gratis |
| 10 | ¿Diseño como en Hogar: capturas al cierre de cada mandato? ¿Y las familias en la portada de Comida? | Sí. Las familias **se suman** arriba; la fila de países se queda |

El impuesto no es pregunta para ti: va al contador. En Pensilvania parece que lo entrega To'Latino, no el restaurante; hay que saberlo antes de cobrar un pedido real.

## 9. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las seis familias probadas de punta a punta, ninguna promesa sin quien la cumpla, y tu OK.
