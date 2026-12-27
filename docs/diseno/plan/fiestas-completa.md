# Fiestas y Celebraciones, completa — plan del 23 dic (carril Planes, decisión DQ)

**No se construye hasta el OK del fundador.** Sale de leer el código de las tres puntas (main 204bd03) y de recorrer la app de verdad (base local, teléfono de 390; sin recorrer: salones en el alta, inflables hasta el final, un depósito retenido de verdad, inglés, computadora y Super Admin).
**[V]** = visto en pantalla. Lo que no lleva marca está **leído en el código**, no probado. Rutas desde `apps/web/`. `FR` es `lib/fiestas-reservas.ts` y `FE`, `app/(app)/fiesta/[num]/FiestaEstado.tsx`.

## En corto

- Fiestas tiene 56 subcategorías y 540 servicios sugeridos en 10 familias, **cargados y apagados** (0538 y 0573).
- El camino principal existe: buscar por «Tu fecha», pedir el día, depósito retenido, el negocio confirma o propone otra hora, acuerdo, recordatorio y reseña. Dos personas no se quedan con la misma fecha.
- Cuatro problemas de fondo. **Uno:** quien renta mesas, carpas o brincolines, lo más pedido, usa la pantalla de un servicio: sin cantidad que se acabe, entrega ni recogida. **Dos:** si el proveedor no llega, el cliente se queda mirando la pantalla el día de su fiesta. **Tres:** nada se
  puede cambiar: ni la fecha, ni los invitados, ni el precio, ni por lluvia. **Cuatro:** una quinceañera son diez negocios y la app los trata como diez cosas sueltas.
- Se termina en once mandatos en serie. Lo que hace especial a To'Latino aquí es **«Mi fiesta»**: una fecha, una lista, un presupuesto y todos tus proveedores juntos.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | El dueño contesta en el alta que pide $100 de depósito y sus fechas se apartan **sin depósito**: la respuesta se guarda donde nadie la lee. Contestó $100 y el panel dice «sin depósito» [V] | `app/(app)/publica/acciones.ts:200`; `app/panel/acciones-fiesta.ts:30` |
| D2 | «Pagaste $900 en total, como dice el acuerdo», sin que la app haya visto ese pago: el resto se paga fuera. Si era «se cotiza», ni siquiera es el precio, es el «desde». Visto con $450 [V] | FE:55 |
| D3 | «Desde $X · total por escrito»: ese total por escrito no existe en Fiestas. Al confirmar, el «desde» queda como precio acordado: «Total: Desde $2,500», y el resto «según el acuerdo» [V] | `lib/fiestas-comun.ts:74`; FR:305-331; `lib/total-escrito.ts:13` |
| D4 | «Lo extra se pide antes y por escrito», sin dónde pedirlo ni escribirlo | FE:117; FR:55 |
| D5 | Cancelar a menos de 30 días le entrega el depósito al negocio; el plazo es igual para un salón que para un payaso, y el negocio no lo puede cambiar aunque la ayuda diga «la regla del negocio». En el panel no está [V] | FR:365-367; `acciones-fiesta.ts:15` |
| D6 | La ficha dice «Hoy se retiene el depósito de $150» y la reserva, «No pide depósito»: la ficha no mira si el negocio puede cobrar en la app [V] | ficha y reserva |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | Quien renta artículos no tiene renta: una mesa se vende como un servicio de «30 min» con «Booking», sin decir cuántas quedan ni cuándo se entrega y se recoge [V]. Con el catálogo apagado, además, nace sin nada | `lib/onb/datos.ts:230`; `n/[id]/page.tsx:113`; `app/panel/[id]/[[...r]]/page.tsx:327`; Oficios sí la tiene, `app/panel/Oficios.tsx:289` |
| S2 | Con el catálogo apagado, los servicios elegidos en el alta no salen en la ficha. Encendido, nacen sin precio y ocultos: hay que poner el precio **y** encender cada uno, y solo se avisa de lo primero [V] | `publica/acciones.ts:199`; `lib/fiestas-publico.ts:41` |
| S3 | **El DJ no llega.** Antes de la hora solo se puede cancelar perdiendo el depósito; después, no hay cancelar, ni ayuda, ni llamar: la pantalla queda sin un solo botón [V] | FR:366; FE:68,130,133; la regla común de ayuda, `lib/ayuda-cita.ts:233-238` |
| S4 | La fiesta se marca «hecha» sola a las 24 horas, y el negocio puede tocar «Terminó» desde que empieza [V] | FR:464,509-512 |
| S5 | Una boda confirmada a seis meses desaparece del panel: Hoy enseña 45 días y el calendario 63 [V] | FR:574; `lib/fiestas.ts:15` |
| S6 | Llueve, se enferma el festejado o cambia el salón: no hay cambio de fecha | FR:365-367 |
| S7 | Los invitados se eligen en seis botones: 80 no se puede poner y 500 se manda como 300, con el precio y el cupo de 300. Los seis botones, [V] | `lib/fiestas-comun.ts:24`; `Booking.tsx:45,120,123` |
| S8 | Solo se puede hacer en tu casa o en un salón de la lista: no hay parque, iglesia ni otra dirección, y «Tu fecha» deja decir «aún no sé» pero la reserva lo rechaza. «Agregar otra dirección» te saca a las direcciones de tus pedidos y pierdes la reserva [V] | FR:156-158; `lib/fiestas-comun.ts:25` |
| S9 | Un negocio «voy a todas partes» nace sin punto en el mapa: guarda su zona, pero no se aplica, y recibe pedidos de cualquier distancia | `publica/acciones.ts:203,221,232`; FR:99,162 |
| S10 | Inflables, limosina y dron no saldrían nunca al encender: el permiso que pide el catálogo y el que se puede subir tienen nombres distintos (LAUNCH 2438) | migración 0070:55; `packages/db/catalogo/fiestas.json` |

### Promesas que nadie cumple
«Pagaste en total», de un pago que la app no vio (D2) · «Total por escrito» (D3) y «lo extra, por escrito» (D4), sin dónde escribirlos · «La regla del negocio» para cancelar, que el negocio no puede poner (D5) · «Aún no sé dónde», que la reserva no acepta (S8) · «Próximo sábado libre: 3 oct», visto en diciembre: un texto fijo de la semilla [V].

**Menores:** siempre 24 horas para contestar, aunque el negocio esté cerrado (FR:199) · horas en la zona de Nueva York para todo el país (FE:22) · permisos «de Pensilvania» en los textos (0070:55-59).

## 2. Los cuatro caminos

| Camino | Para quién | Qué ve el cliente | De dónde sale |
|---|---|---|---|
| **Fecha** | Salones, organizadores, música, animación, foto, meseros | Tu fecha → precio o cotización → depósito → acuerdo → el día | el de hoy, completo |
| **Renta** | Mesas, carpas, mantelería, inflables, luces, baños, plantas | Artículos y cantidad → entrega, montaje y recogida → depósito → recogido | la renta de Auto y Hogar, con inventario **por fecha** |
| **Encargo** | Pastel, piñatas, flores, invitaciones, artículos | Qué, cuántos, para cuándo → precio → listo o entregado | encargos de P-2, el pastel de C-7c y la prueba de Profesionales |
| **Prestado de otra categoría** | Taquiza, barra y meseros; limosina y party bus | igual que en su categoría | catering y barra de Comida (C-8a, C-8b); viaje privado de Transporte |

El camino es un dato del perfil de la subcategoría. Un negocio puede tener más de uno: el decorador que también renta sillas.

## 3. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría | filtro por tu fecha | diez familias sin verse | entrar por la fiesta: quinceañera, boda, bautizo, cumpleaños, baby shower |
| Ficha | servicios, preguntas, tu fecha | sin renta | fotos por tipo de fiesta, qué incluye cada paquete, seguro y permisos |
| Pedir la fecha | hora, invitados, lugar | seis botones de invitados | número libre, otra dirección, «aún no sé dónde», al aire libre o bajo techo, hora de montar y de recoger |
| Pedir a hasta 3 | | | la misma fecha y las mismas preguntas a tres negocios |
| Cotización y acuerdo | aceptar la hora | el «desde» como total | precio por escrito, opciones, extras, versión nueva con tu OK |
| Pagar | depósito | el resto, fuera | partes con su fecha, recibo de cada una, qué falta |
| Cambios | «otra hora», solo del negocio | | fecha, invitados, lugar, lluvia |
| El día | acuerdo | nada si no llegan | «ya llegó», «no ha llegado», llamar, ayuda |
| Después | reseña | «pagaste en total» | confirmar que estuvo bien; daños; fotos y video: cuándo se entregan |
| **Mi fiesta** | «Tu fecha» guardada | | lista por tipo de fiesta, presupuesto, calendario, proveedores juntos, compartir con la familia |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | forma, depósito, zona, montaje | se pierde lo que contesta | por especialidad, con su camino |
| Reglas | depósito, invitados, fiestas por día, anticipación | sin plazo de cancelar | política a elegir, regla de lluvia, seguro |
| Calendario | nueve semanas | un número por día | hasta donde reserva; turnos de salón; qué equipo va a cuál fiesta; bloquear por montaje |
| Artículos | | | inventario por fecha, juegos (100 sillas y 10 mesas), daño, limpieza entre rentas |
| Reservas | confirmar, otra hora, cancelar, terminó | pierde las lejanas | cotizar, extras, cambiar, partes por cobrar, «el cliente no estaba» |
| La hoja del día | | | dirección, contacto, horario, canciones o lista, quién va; se imprime |

### Super Admin
Existe: lista de fiestas, devolver el depósito, resumen de la herramienta. Falta: cancelar o cerrar una fiesta por el equipo con motivo; las fiestas de **este fin de semana** con algún riesgo (sin confirmar llegada, negocio suspendido, permiso vencido); proveedores que
cancelan mucho; reglas de permisos por estado; topes de depósito y de fecha.

**Dónde queda cada falta:** sección 7. **Después de abrir:** invitaciones con confirmación de los invitados, plano de mesas, mesa de regalos, página de la boda y seguro del evento vendido por un tercero.

## 4. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **The Knot** | Una lista de proveedores por fiesta, con su estado, y pedir precio desde ahí ([gestionar](https://helpcenter.theknot.com/hc/en-us/articles/9638993310100-How-do-I-manage-my-vendors), [contactar](https://helpcenter.theknot.com/hc/en-us/articles/360042684572-How-do-I-contact-a-vendor)) | FI-6 |
| **GigSalad** | Depósito y saldo dentro de la app, política de cancelación que elige cada proveedor, y pagarle al proveedor después del evento ([pagos](https://help.gigsalad.com/article/138-how-clients-pay-deposits-balances), [política](https://help.gigsalad.com/article/120-selecting-a-cancellation-policy), [garantía](https://help.gigsalad.com/article/76-worry-free-guarantee)) | FI-1a, FI-5 |
| **Peerspace** (salones) | Un rato para arrepentirse, devolución completa si cancela el anfitrión, y extras dentro de la reserva ([política](https://peerspace.com/terms/cancellation-policy), [si cancela el anfitrión](https://support.peerspace.com/en/articles/10119173-what-do-i-do-if-a-host-cancels-my-booking)) | FI-1a, FI-3 |
| **HoneyBook** | Propuesta, acuerdo y pago en un solo paso, con recordatorios antes, el día y después de cada fecha de pago ([propuestas](https://honeybook.com/product/proposal-software), [recordatorios](https://honeybook.com/product/payment-reminders)) | FI-3, FI-5 |
| **Goodshuffle Pro e InflatableOffice** | Inventario por fecha que avisa cuando algo ya está rentado; inspección del inflable según su ficha en un directorio ([Goodshuffle](https://www.capterra.com/p/167364/Goodshuffle-Pro/), [InflatableOffice](https://capterra.com/p/135628/InflatableOffice/)) | FI-4 |

Son páginas leídas por el buscador, no abiertas enteras: **se abren y se comprueban al empezar el mandato que las usa; hasta entonces son referencia, no fundamento.** **Para la lluvia no se encontró una fuente:** la regla de abajo es propuesta nuestra. Lo que seguirá faltando:
invitaciones con respuesta, plano de mesas y una garantía con dinero de la plataforma. Lo que buscamos juntar: la quinceañera entera, chambelanes, mariachi, taquiza, vestido y limosina, en español y con un solo calendario.

## 5. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| El proveedor no llega (servicio, entrega de una renta, encargo que no está listo, salón cerrado u ocupado) | a los 15 minutos, «no ha llegado» le avisa y te da su teléfono; a los 60 (o antes, si él dice que no va) cancelas y **vuelve todo lo pagado**. Si marcó «ya llegué» dentro de la zona del lugar, no devuelve solo: decide el equipo. Se te enseña quién está libre hoy |
| Llega tarde o se va antes | lo dices al cerrar; si no se ponen de acuerdo, decide el equipo con lo escrito en el acuerdo |
| Viene otra persona | se avisa con su nombre antes de llegar; si no la aceptas y elegiste a alguien en concreto, cuenta como que no llegó |
| La fiesta se alarga | hora extra con el precio del acuerdo y tu OK en la pantalla. Sin OK, no se debe |
| Piden más dinero ese día | vale el precio acordado; «me piden más» abre la Ayuda en ese momento |
| Llegan más invitados que el cupo | el salón puede no dejar entrar a más de lo que permite su local; lo extra se cobra solo con el precio del acuerdo |
| Tú no estás o no abres | dos llamadas y 30 minutos de espera; después cuenta como cancelada por ti, con la política. En una renta, el viaje se cobra solo si lo aceptaste al rentar |
| Cancela el proveedor | vuelve todo, y se abre «busca otro» con la misma fecha y las mismas preguntas. A menos de 14 días, el equipo recibe el aviso. Cancelar varias confirmadas baja al negocio en la lista (decisión 8) |
| Cancela el cliente | la política del negocio, vista antes de pagar. Se puede arrepentir gratis en las 24 horas desde que el negocio confirma, si faltan más de 7 días. Si ya está dentro del plazo al pedir, la pantalla dice «este depósito no se devuelve si cancelas» |
| Cancelas la fiesta entera | «Mi fiesta» suma, negocio por negocio, lo que vuelve y lo que se pierde **antes** de confirmar |
| Cambio de fecha | uno por reserva, si se pide con el plazo del negocio y tiene libre la nueva; el depósito se mueve. **El plazo de cancelar se sigue contando con la fecha original:** un depósito que ya no volvía no vuelve por mover. Con varios proveedores, se ve quién puede y quién no antes de decidir |
| Lluvia (solo si dijiste «al aire libre») | hasta 24 horas antes, la pide el cliente y la acepta el negocio, o la pide el negocio: se mueve sin costo dentro de 12 meses, con la misma regla del plazo. Sin acuerdo, decide el equipo con el pronóstico oficial |
| Viento | el inflable no se monta por encima del límite que escribió el negocio, aunque el cliente insista: se mueve o vuelve lo de ese inflable |
| Alerta oficial del tiempo o cierre del lugar | se mueve o se devuelve (lo mira el abogado) |
| Más o menos invitados | se cambia hasta el plazo que puso el negocio; nunca por debajo de lo ya comprado, que se dice en el acuerdo |
| No aceptas el precio por escrito, o vence | la retención se suelta entera |
| «Otra hora» sin respuesta | vence sola y se suelta la retención, como hoy (FR:490) |
| Suspenden al negocio | nada nuevo; lo aceptado se cumple o se devuelve (DE), y el cliente puede cancelar sin costo |
| El negocio cierra | aviso el mismo día a todo el que tenga fecha y vuelve lo pagado. Si era el salón, el cliente cambia el lugar y sus otros proveedores ven el lugar nuevo |
| No pasa la parte que tocaba pagar | tres intentos y avisos en 5 días; el negocio puede soltar la fecha hasta 7 días antes, con su política. Si no la suelta, la fiesta sigue y queda «pendiente en persona» |
| El resto en persona no se paga | el negocio lo marca; la app no cobra sola: abre un caso |
| Se daña algo rentado, o el salón | fotos al entregar y al recoger; se reclama en 48 horas; **el equipo decide antes de que venza la retención de daños**. Si no llega a tiempo, se suelta y se sigue por la Ayuda |
| Las fotos o el video no llegan | la fecha de entrega va en el acuerdo; 14 días después de vencida se abre la Ayuda, hasta 12 meses después de la fiesta |
| Muere un familiar, hospital | «Pasó algo grave»: abre un caso con solo el motivo elegido, sin texto médico ni pruebas; el equipo pide al negocio mover la fecha |
| Doble reserva | la segunda se devuelve sola y cuenta como cancelada por el negocio |
| Reseña | solo de quien tuvo la fiesta o de quien se quedó esperando; no de quien canceló antes |

## 6. Las reglas que se fijan antes de construir

**Dinero.**
- El **precio acordado** es uno, con versiones: cada cambio lo propone uno y lo acepta el otro. Sin aceptar, vale el anterior. Un «desde» nunca es un precio acordado.
- **«Se cotiza»:** el depósito se retiene al aceptar el precio por escrito, no antes. **«Pedir a hasta 3»:** no se retiene nada hasta elegir; elegir a uno cierra a los otros dos en la misma operación.
- **Partes:** depósito al confirmar y hasta tres pagos más con fecha; el último, a más tardar 14 días antes. También se puede pagar el resto en persona: se anota quién dijo que pagó, y la app nunca afirma un pago que no vio.
- **Política a elegir** por el negocio, tres nombres y ninguna otra: Flexible (gratis hasta 7 días antes), Normal (30 días) y Firme (60 días). Dentro del plazo se pierde el depósito, nunca más que eso, **si la regla de su estado lo permite; sin regla cargada, rige Flexible**. Cambiar la política no toca lo ya pedido.
- **El depósito sirve al negocio para comprar: se le entrega al confirmar, como hoy. Lo demás pagado en la app se le entrega después de la fiesta** (decisión 2). Hoy todo cobro entra directo a la cuenta del negocio: tener quieto lo demás pide otra forma de cobrar. Stripe y el abogado lo
  confirman **antes de FI-3**. Si no se puede, ninguna parte que no sea el depósito se cobra antes de los días que se fijen (dato).
- **Una devolución sale del negocio.** Si su saldo no alcanza, queda como deuda suya contra sus próximos pagos, y el cliente cobra igual, con el tope de la decisión 3. El costo del procesador de una devolución por culpa del negocio se le descuenta a él.
- Disputa perdida: la paga el negocio que cobró, con las excepciones de EA-3. La comisión vuelve con cada devolución.
- Depósito de **daños** en rentas: retención aparte, en la semana de la renta, con el interruptor de DI. Se toma solo de la retención que aceptaste al rentar y nunca por encima de ella. No es el depósito de la fecha.
- Todos los plazos y topes de este plan son datos de Configuración; los que un estado limite, por estado.

**Por estado, siempre dato (DG).** Inspección de inflables y juegos, permiso de comida, licencia de licor, chofer de pasajeros, dron, pirotecnia, impuesto de renta y de servicio, tope del depósito. Las claves del catálogo y de la licencia son **la misma**, con un
guardián que lo mira. Lo que espera al abogado sigue apagado: pirotecnia y barra con el licor del anfitrión.

**Personas y datos.**
- La dirección de la fiesta la ve el negocio confirmado; quien solo cotiza ve el pueblo y la distancia. Cada proveedor confirmado ve el lugar y el horario, y nada más de los otros: ni quiénes son, ni precios, ni tu presupuesto.
- **No hay campo de nombre ni edad del festejado.** Lo que escribas en un encargo («Felicidades, Ana»), las medidas de un vestido y las fotos de una entrega son datos personales: los ve solo ese negocio y se cierran con la dirección.
- «Mi fiesta» es tuya: invitas a una cuenta con nombre, no con un enlace abierto; la invitación vence, ves quién entró y la quitas en un toque. Quien invites ve la lista; los montos, solo si tú lo dices.
- Personajes, animadores y fotógrafos van donde hay niños: nombre y foto de la persona adulta que va, y «No me siento seguro» (H-3). De chambelanes y damas menores no se publica nombre ni foto: se nombra a la persona adulta responsable.
- La hoja del día lleva solo lo necesario y la abre quien tenga ese permiso en el equipo.
- Todo entra en exportar y borrar la cuenta. El teléfono y la dirección se cierran 30 días después de la fiesta, salvo caso, reclamo o disputa abierta.

**Gratis y Pro.** Gratis: fechas (con el tope del mes), cotizar, cambios, política, hoja del día. También partes con fecha que pagas tú desde el aviso. Pro: sin tope, partes que se cobran solas, varios equipos y turnos, inventario por fecha con juegos y estadísticas. Una fiesta cuenta una vez, y el tope nunca corta una ya apartada.

## 7. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Se puede encender | Horas | % tokens |
|---|---|---|---|---|---|
| **FI-1a** | Dinero y salidas | D1, D2, D5, D6, S3, S4; política a elegir; «no ha llegado» y «el cliente no estaba»; devolución sin saldo; cancelar o cerrar una fiesta desde el equipo; exportar, borrar y cierre a 30 días; proveedores que cancelan mucho |  | 6 a 7 | 14 |
| **FI-1b** | Pedir sin trabas | S5, S7 a S9: invitados, lugar, calendario hasta donde reserva; plazo de respuesta con el horario del negocio; la hora de cada ciudad |  | 3 a 4 | 8 |
| **FI-2** | Alta y catálogo de verdad | S2, S10; opciones y preguntas del catálogo hasta la ficha; permisos por estado y seguro, con su pantalla en el Super Admin; quién va y «No me siento seguro»; entrar por tipo de fiesta, con sus fotos; el camino como dato | Música, animación y foto: **solo precio fijo, paquete y hora** | 9 a 10 | 21 |
| **FI-3** | Precio y cambios | D3, D4, S6: cotización, versiones, extras y hora extra, invitados, fecha y lluvia; el acuerdo en un papel que se guarda; topes de depósito y de fecha en el Super Admin | Lo «se cotiza»; organizadores; salones, con una fiesta por día y el resto en persona | 8 a 10 | 21 |
| **FI-4** | Renta para fiestas | S1: inventario por fecha, juegos, limpieza entre rentas, entrega, montaje y recogida por zona (S-7), fotos, daños, inspección y viento | Renta; inflables con su permiso | 9 a 11 | 23 |
| **FI-5** | Pagar por partes | partes con fecha, recordatorios, recibos, tarjeta que falla, entrega del dinero al negocio; rehace el cambio de fecha y de invitados cuando ya hay partes pagadas |  | 8 a 10 | 20 |
| **FI-6** | Mi fiesta | lista por tipo, presupuesto, calendario, proveedores juntos, compartir, cancelar entera; pedir a hasta 3 (S-6) |  | 8 a 10 | 20 |
| **FI-7** | Encargos y comida | piñatas, flores e invitaciones por encargo (S-10); pastel, taquiza, barra **sin alcohol** y meseros con lo de Comida | Decoración; dulces y comida | 5 a 6 | 12 |
| **FI-8** | Turnos y equipos | turnos de salón, bloquear por montaje, qué equipo va, hoja del día con su permiso; el lugar que cambia, visto por los demás proveedores |  | 5 a 6 | 13 |
| **FI-9** | Vestuario y traslado | vestidos y trajes: medidas, pruebas, recoger y devolver; chambelanes por ensayos; limosina con Transporte | Traslado, corte y vestuario | 4 a 5 | 10 |
| **FI-10** | Cierre | fiestas de este fin de semana con riesgo, comparación final, inglés, teléfono y computadora, las diez familias de punta a punta | las diez | 7 a 8 | 18 |

**Total: 72 a 87 horas y cerca del 180 % de los tokens de una semana.** Es una estimación hecha con lo que costaron S-1, S-2 y los mandatos de Hogar. FI-1a a FI-4 (87 %) dejan vender bien la mayoría de las familias. Cada mandato trae su pieza del panel, del Super Admin y de ayuda, sus capturas y una
sola subida. Dinero, permisos y datos los escribe Opus y los revisa otro modelo, de dos miradas; Sonnet, las pantallas.
**De qué depende:** el turno, de DQ: no empieza antes de cerrar los pares anteriores. FI-2 y FI-4, de «Reglas por estado» y sus interruptores. FI-3 y FI-5, de H-4a y H-4b; FI-5 pide además C-5b antes de cobrar dinero real. FI-7, de P-2, C-7c, C-8a y C-8b. FI-9, del viaje privado de Transporte. Lo que se
retrase pasa al final, y **sin Transporte Fiestas no cierra**.

**Lista de comprobaciones de lo sensible (cada una es una prueba):** dos personas, misma fecha y último cupo: gana una; también al mover de fecha · mover y confirmar a la vez · mover y cancelar no devuelve más que cancelar sin mover · dos rentas que piden las últimas 50 sillas: gana una; las de varios días
cuentan montaje y recogida, y un juego se aparta entero o nada · elegir a dos de los tres a la vez: gana uno y hay una sola retención · aceptar la versión 2 mientras llega la 3: se acepta la que se nombró o ninguna · «no llegó», «ya llegué», «terminó» y cancelar a la vez: gana uno y se devuelve una vez · no se
devuelve más de lo cobrado, sumando partes · sin saldo del negocio, el cliente cobra una vez y la deuda se anota una vez · una parte cobrada sola y a mano a la vez se cobra una vez; cancelar con una parte en vuelo la devuelve · cambiar invitados o precio con partes pagadas ajusta la diferencia una vez · cambiar la
política no toca lo ya pedido · el precio, el cupo y la distancia salen del servidor · el depósito de daños no pasa de su retención · la dirección no llega a quien solo cotiza · la hoja del día pide su permiso · quien entra a «Mi fiesta» por invitación no ve montos sin permiso, y nunca paga, cancela ni ve
direcciones, teléfonos o tarjetas · un inflable sin permiso vigente en su estado no se renta · negocio suspendido: nada nuevo, y lo aceptado se cumple o se devuelve.

### Ayuda y El Compa (ES/EN, en el mandato que la estrena)
Nuevas: «Mi proveedor no llegó», «Cambiar la fecha o la lluvia», «Pagar por partes», «Rentar mesas, carpas e inflables», «Mi fiesta», «Vestidos y trajes»; para el negocio «Tu política de cancelación», «Cotizar una fiesta», «Tus artículos por fecha» y «La hoja del día». Se
corrigen `pedir-la-fecha-de-tu-fiesta.md` y `calendario-y-deposito-fiestas.md`, que prometen el total por escrito, los extras y la regla del negocio. El Compa arma la lista de una quinceañera, dice qué falta y qué está libre ese día; pagar y cancelar los confirma siempre la persona.

## 8. Pendiente de antes, y dónde entra
LAUNCH: encender Fiestas y reglas por estado (2438) → FI-2 · textos fijos de la semilla (2461) → FI-2 · notas de dinero (1250 a 1273, 1414, 1439 a 1443) → FI-1a y FI-5 · devolver depósitos si el negocio se fue (2453) → FI-1a · El Compa y cancelar fiestas (390, DA-24) → FI-10 · abogado y
licencias (728, 1147) → antes de encender inflables. S-6, S-7 y S-10 del carril Servicios quedan absorbidos aquí en su parte de Fiestas. El catálogo dice 540 y el archivo trae 531: se concilia en FI-2.

**Las ocho dudas del catálogo siguen pendientes del fundador. Mientras, rige lo más conservador:** bartender y barra con licor, apagados hasta el abogado · algodón de azúcar, palomitas y raspados siguen pidiendo lo que piden hoy · pirotecnia y chispas frías, apagadas · toro mecánico, apagado hasta tener la regla
de su estado · la hora loca no reparte licor; Chambelanes sí ofrece damas · personajes con nombre genérico, nunca de marca · micheladas, solo en Comida y apagadas · bizcocho y taquiza por persona o por unidad, sin forma por libra.

**Cuáles cambian lo que ve el cliente:** siete de las ocho. Lo que **no encontrará** en Fiestas: bartender o barra con licor, fuegos artificiales y chispas frías, toro mecánico (hasta la regla de su estado) y barra de micheladas. Lo que **verá distinto:** la hora loca sin tragos y Chambelanes con damas, personajes
sin nombre de marca, y bizcocho y taquiza sin precio por libra. La del algodón de azúcar y las palomitas no la ve: es un papel que se le pide al negocio.

## 9. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | Si el proveedor no llega, ¿cuándo recupera el cliente su dinero? | A los 60 minutos, o en cuanto el negocio diga que no va: vuelve **todo**, sin importar la política. Si el negocio marcó que llegó, decide el equipo |
| 2 | ¿Cuándo recibe el negocio el dinero? | El depósito, al confirmar, como hoy. El resto pagado en la app, **dos días después de la fiesta**, si Stripe y el abogado lo permiten; si no, se cobra cerca de la fecha |
| 3 | Si el negocio ya gastó el depósito y toca devolverlo, ¿To'Latino lo adelanta al cliente? | Sí, con tope: hasta **$500 por reserva y $1,500 pendientes por negocio**, y se le descuenta de sus próximos pagos (cuentas abajo). Es dinero nuestro que ninguna decisión anterior cubre |
| 4 | ¿Qué comisión? | Se propone el mismo **8 %**, también sobre el resto si lo pagan en la app. Comida y barra, el **10 %** ya decidido |
| 5 | ¿Cómo se cancela? | Tres políticas para elegir (7, 30 o 60 días), nunca se pierde más que el depósito, y 24 horas para arrepentirse |
| 6 | ¿Cambio de fecha y lluvia? | Un cambio gratis por reserva; con lluvia al aire libre se mueve si se decide 24 horas antes. Mover no revive un depósito ya perdido |
| 7 | ¿To'Latino consigue y paga un reemplazo si el proveedor falla? | **No al abrir:** enseña quién está libre ese día (igual que DR) |
| 8 | ¿El negocio que cancela varias confirmadas baja en la lista? | Sí, y lo revisa el equipo antes de suspenderlo |
| 9 | ¿Qué es gratis y qué es Pro? | «Mi fiesta» y todo lo que protege al cliente, gratis. Pro: sin tope, cobro automático de partes, turnos, equipos e inventario con juegos |

**La decisión 3, con números.** ¿Cuadra con lo ya decidido? A medias. DR-4 dice que To'Latino no pone dinero para garantías, y aquí tampoco: esto no arregla la fiesta ni paga un reemplazo. EA-3 sí pone dinero nuestro cuando se pierde una disputa y el negocio no tiene saldo. Adelantar es **nuevo**: usa la misma
excepción antes de que haya disputa. Sin adelanto, el cliente puede ir a su banco, y si gana y el negocio sigue sin saldo pagamos lo mismo más el cargo del banco.
- **Reglas:** solo si falló o canceló el negocio, y solo el depósito pagado en la app. Lo que pase de $500 vuelve cuando se recupere del negocio, y se le dice al cliente. Desde que debe algo, el negocio no recibe depósitos nuevos por adelantado: se le entregan después de cada fiesta hasta saldar. Al llegar a $1,500, no toma
  fechas nuevas. Un tope del mes para toda la app ($2,000) avisa al equipo antes de seguir. Todo es dato de Configuración.
- **Ejemplo inventado, no medido** (200 depósitos al mes de $200; la comisión del 8 % de esos depósitos serían $3,200, antes del costo del banco):

| | Falla el negocio | Sin saldo | Adelantamos al mes | Se recupera | Nos cuesta al mes |
|---|---|---|---|---|---|
| Mes normal | 2 % (4 fiestas) | la mitad (2) | $400 | 70 % | **$120** |
| Mes malo | 5 % (10 fiestas) | 60 % (6) | $1,200 | 40 % | **$720** |

- **Si la respuesta es no:** la devolución espera a que el negocio tenga saldo, y la app se lo dice al cliente. Otra salida, sin dinero nuestro: no entregar ningún depósito hasta después de la fiesta; el negocio pierde el adelanto con el que compra.

Tomado por Claude, se puede cambiar: quinceañera, boda y bautizo como entrada principal; de chambelanes y damas menores no se publica nombre ni foto; el costo del procesador lo paga quien causó la devolución.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), los cuatro caminos y las diez familias probados, **una quinceañera completa armada de punta a punta en pantalla**, ninguna promesa sin quien la cumpla, y tu OK.

## 11. Para anotar (este carril no edita esos archivos)
- **PROGRESS:** plan de Fiestas escrito, en espera del OK. **DECISIONES:** las nueve y las ocho dudas del catálogo, cuando el fundador conteste.
- **LAUNCH, bloquea encender Fiestas:** reglas de permisos por estado; confirmar con Stripe cuánto tiempo se puede tener quieto el resto; el abogado, sobre tener dinero del cliente hasta después de la fiesta, perder el depósito, la lluvia, el viento y la alerta oficial; el
  contador, sobre el impuesto de la renta y del servicio, y si To'Latino debe recaudarlo.
