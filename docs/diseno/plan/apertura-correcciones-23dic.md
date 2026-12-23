# Correcciones a la primera entrega (abogado y contador)

Salen de comparar los textos con el código del commit 204bd036. Falta un punto del abogado, que va por mensaje.

## Abogado

### 1 · falso · abogado-1-es.txt y abogado-1-en.txt, pregunta 13

- **Dice:** «Alcohol (apagado) y tatuajes, perforaciones y maquillaje permanente piden confirmar la edad.» / «Alcohol (off) and tattoos, piercings and permanent makeup ask people to confirm their age.»
- **En realidad:** Solo se marca apagado el alcohol. La confirmación de edad de tatuajes, perforaciones y maquillaje permanente también está apagada: vale 0 mientras la categoría esté apagada, y Belleza está apagada. Hoy se reserva un tatuaje sin que la app pregunte la edad.
- **Evidencia:** apps/web/lib/catalogo-sub.ts:209-222 (une con categories y exige k.catalog_on; el comentario dice «Categoría apagada: 0»); packages/db/migrations/0601_catalogo_belleza_v1.sql:5 («Entra APAGADA»); packages/db/migrations/0603_belleza_edad_y_marcas.sql:4 («Belleza sigue apagada»). Solo se encienden NEG-AUTO (packages/db/migrations/0519_catalogo_abierto_base.sql:40) y NEG-HOGAR en pruebas (infra/pruebas/contenido.sql:39).
- **ES:** La Comunidad pide declarar 18 años o más. Alcohol, y tatuajes, perforaciones y maquillaje permanente, pedirán confirmar la edad: las dos cosas están construidas y apagadas. En la renta de vehículos, el negocio revisa la licencia y los 21 años al entregar. El resto no pregunta la edad.
- **EN:** The Community asks people to declare they are 18 or older. Alcohol, and tattoos, piercings and permanent makeup, will ask people to confirm their age: both are built and off. For vehicle rental, the business checks the license and age 21 at pickup. The rest does not ask for age.

### 2 · impreciso · abogado-1-es.txt y abogado-1-en.txt, pregunta 17

- **Dice:** «Solo hay cookies propias… No hay publicidad ni seguimiento de otras empresas.» / «There are only first-party cookies.»
- **En realidad:** Son ocho cookies propias, eso es correcto, pero falta decir que al pagar con tarjeta el navegador carga el formulario de Stripe, que ve el navegador y la dirección de internet. La propia página de Cookies tiene en blanco qué cookies guarda Stripe ahí, y es justo lo que el abogado necesita para contestar sobre el aviso.
- **Evidencia:** apps/web/app/(app)/pago/MetodoPago.tsx:51 (carga https://js.stripe.com/v3/); apps/web/lib/csp.ts:14 y :19; docs/legal/us/cookies.es.md:30-31 («[pendiente: qué cookies guarda Stripe en la pantalla de pagar…]»).
- **ES:** To’Latino solo pone cookies propias. Una anota de qué código QR llegó la persona. No hay publicidad ni seguimiento publicitario. Al pagar con tarjeta, el navegador carga el formulario de Stripe, que puede guardar cookies suyas; falta confirmar cuáles.
- **EN:** To’Latino sets only first-party cookies. One records which QR code the person came from. There is no advertising or ad tracking. When paying by card, the browser loads Stripe’s form, which may set its own cookies; we have yet to confirm which.

### 3 · impreciso · abogado-1-es.txt y abogado-1-en.txt, pregunta 1

- **Dice:** «De 10 PM a 7 AM solo salen los críticos.» / la frase equivalente en inglés
- **En realidad:** El silencio nocturno tiene dos excepciones más: el aviso «Nueva solicitud» al negocio, que va por mensaje de texto, sale también de noche, y una persona puede apagar sus horas de silencio.
- **Evidencia:** apps/web/lib/avisos.ts:74 (quiet = r.grp !== "crit" && tpl !== "biz_req" && r.silencio && r.prefs?.quiet !== false); packages/db/migrations/0032_avisos.sql:50 (biz_req es del grupo «biz», con mensaje de texto encendido).
- **ES:** De 10 PM a 7 AM solo salen los críticos y el aviso de solicitud nueva a un negocio, salvo que la persona apague ese silencio.
- **EN:** From 10 PM to 7 AM only critical messages and the new-request notice to a business go out, unless the person turns those quiet hours off.

### 4 · impreciso · abogado-1-en.txt, pregunta 1 (b)

- **Dice:** ES «(b) avisos de lo suyo» / EN «(b) notices about their own orders»
- **En realidad:** El inglés cambia el sentido: lo reduce a pedidos. El español y el adjunto A cubren pedidos, citas, reservaciones, boletos y cuenta. Un abogado que lea el inglés daría un texto más corto del que hace falta.
- **Evidencia:** abogado-1-es.txt, pregunta 1 (b), y adjunto A, «Casilla opcional para los avisos» (pedidos, citas, reservaciones, boletos y cuenta).
- **ES:** (b) avisos de lo suyo (pedidos, citas, reservaciones, boletos y cuenta)
- **EN:** (b) notices about their own activity (orders, appointments, reservations, tickets and account)

### 5 · impreciso · abogado-1-es.txt y abogado-1-en.txt, pregunta 5

- **Dice:** «(b) To’Latino puede devolver hasta $20 al cliente a cargo del negocio, que tiene 14 días para reclamar» y «El fundador aprobó las tres reglas».
- **En realidad:** El fundador aprobó la (b) con condiciones que faltan: solo si falta algo o llegó mal, con foto, hasta dos veces al mes por persona, nunca en efectivo, y sin cobrarle al negocio lo que sea culpa de DoorDash. A la (a) le falta que se descuenta lo ya devuelto y que To’Latino paga el cargo del banco. Tal como está, se pregunta por una regla más dura que la aprobada.
- **Evidencia:** docs/DECISIONES.md:149 (EA, puntos 2 y 3).
- **ES:** (a) La disputa perdida la paga el negocio de sus próximos pagos, menos lo ya devuelto, salvo que sea culpa de To’Latino o de DoorDash, la entrega esté probada o el negocio no tenga saldo; el cargo del banco lo paga To’Latino. (b) Si falta algo o llegó mal, y con foto, To’Latino puede devolver hasta $20 al cliente, dos veces al mes como máximo y nunca en efectivo, a cargo del negocio, que tiene 14 días para reclamar; lo que es culpa de DoorDash no lo paga el negocio.
- **EN:** (a) The business pays a lost dispute out of its next payouts, minus anything already refunded, unless it is To’Latino’s or DoorDash’s fault, delivery is proven or the business has no balance; To’Latino pays the bank’s fee. (b) If something is missing or arrived wrong, and with a photo, To’Latino may refund the customer up to $20, at most twice a month and never in cash, at the business’s expense; the business has 14 days to object and does not pay for what is DoorDash’s fault.

### 6 · impreciso · abogado-1-es.txt y abogado-1-en.txt, pregunta 10

- **Dice:** ES «Cinco reportes en 24 horas, de cuentas con más de 3 días, ocultan solos…», justo después de «La Comunidad es un muro por ciudad, con reseñas y mensajes». EN «hide a post automatically».
- **En realidad:** Ese ocultado automático solo vale para publicaciones y comentarios. Una reseña o un mensaje reportado no se oculta así: espera a una persona. El español no dice qué se oculta y se lee como si valiera para todo; el inglés dice solo «post» y deja fuera los comentarios.
- **Evidencia:** apps/web/lib/moderacion.ts:258 y :269-289 (autoOcultar solo admite com_post y com_comment).
- **ES:** Hoy: Reportar, ocultar con aviso y apelar una vez. Cinco reportes en 24 horas, de personas distintas con cuentas de más de 3 días, ocultan solos una publicación o un comentario (los vecinos de más rango cuentan por 3) mientras una persona revisa. Las reseñas y los mensajes no se ocultan solos.
- **EN:** Today: Report, hide with notice, and one appeal. Five reports within 24 hours, from different people with accounts more than 3 days old, automatically hide a post or a comment (top-ranked neighbors count as 3) while a person reviews it. Reviews and messages are not hidden automatically.

### 7 · impreciso · abogado-1-es.txt y abogado-1-en.txt, pregunta 12

- **Dice:** «Las que se mandan al pedir ayuda en Salud y Profesionales se borran 90 días después de cerrarse el caso» / «Those sent when asking for help in Health and Professionals…»
- **En realidad:** El plazo de 90 días cubre más: también la ayuda de Niños, Iglesias, Bienes Raíces y Autos, y la foto de lo que llegó mal en un encargo.
- **Evidencia:** apps/web/lib/ayuda-cita.ts:613-620 (Salud, Pro, Niños, Iglesias, Bienes Raíces y Autos; sp_fotos_ayuda_dias, 90 por defecto; P-2b, encargos).
- **ES:** Las que se mandan al pedir ayuda en Salud, Profesionales, Niños, Iglesias, Bienes Raíces y Autos, y por un encargo que llegó mal, se borran 90 días después de cerrarse el caso; las de citas, solicitudes y viajes no tienen plazo.
- **EN:** Those sent when asking for help in Health, Professionals, Children, Churches, Real Estate and Autos, and about a pre-order that arrived wrong, are deleted 90 days after the case closes; those in appointments, requests and trips have no limit.

### 8 · impreciso · abogado-1-es.txt y abogado-1-en.txt, adjunto C (Términos)

- **Dice:** «Hoy funciona en Hazleton, Pennsylvania; otras ciudades se abren después.» / «Today it works in Hazleton, Pennsylvania; other cities open later.»
- **En realidad:** Contradice la primera página del mismo documento: abrirá con cinco ciudades y todavía no está abierta. El adjunto B avisa de sus correcciones; el C no avisa de ninguna. El borrador del repositorio (docs/legal/us/terminos.es.md:11 y terminos.en.md:11) tiene la misma frase vieja.
- **Evidencia:** docs/DECISIONES.md:31 (decisión X, cinco ciudades de lanzamiento); primera página de abogado-1-es.txt y abogado-1-en.txt, línea 3.
- **ES:** Añadir bajo «Adjunto C. Términos»: «Una corrección nuestra a este borrador: To’Latino todavía no está abierta y abrirá con cinco ciudades (Hazleton, Allentown, Wilkes-Barre, Scranton y Reading), no solo en Hazleton.»
- **EN:** Add under “Attachment C. Terms”: “One correction of ours to this draft: To’Latino is not open yet and will open in five cities (Hazleton, Allentown, Wilkes-Barre, Scranton and Reading), not only in Hazleton.”

### 9 · impreciso · abogado-1-es.txt y abogado-1-en.txt, adjunto C (Términos)

- **Dice:** Lista el alcohol como ejemplo de lo que To’Latino «no permite vender en la app», y dice «No pedimos tu fecha de nacimiento».
- **En realidad:** Es verdad mientras el alcohol esté apagado, pero la venta de alcohol está construida y pide la fecha de nacimiento, como dice la pregunta 13. El abogado verá una contradicción entre la pregunta y el adjunto sin que nadie se la explique.
- **Evidencia:** docs/legal/us/terminos.es.md:23 y :62; apps/web/lib/alcohol-venta.ts:95-108 (pide la fecha de nacimiento para alcohol).
- **ES:** Añadir a la nota del adjunto C: «El alcohol está construido y apagado. Si se enciende, cambiarán dos frases: la que lo pone como ejemplo de lo que no se vende y la que dice que no pedimos la fecha de nacimiento.»
- **EN:** Add to the note in attachment C: “Alcohol is built and off. If it is turned on, two sentences will change: the one that gives it as an example of what cannot be sold and the one that says we do not ask for a date of birth.”

### 10 · impreciso · abogado-1-es.txt y abogado-1-en.txt, adjunto B (Privacidad)

- **Dice:** «La lista completa, dato por dato, está abajo en «Los datos que usamos y para qué»» y «Más abajo, cada dato y lo que pasa con él al borrar tu cuenta…» / «The full list, item by item, is below…»
- **En realidad:** Esas tablas las arma la app y no están en el documento que se manda. El abogado no podrá encontrarlas y nadie se lo avisa.
- **Evidencia:** abogado-1-es.txt:153 y :170, abogado-1-en.txt:170; el texto es igual a docs/legal/us/privacidad.es.md y privacidad.en.md, que tampoco traen las tablas.
- **ES:** Adjuntar las dos listas o añadir bajo «Adjunto B. Privacidad»: «Las listas «Los datos que usamos y para qué» y «Qué pasa con cada dato al borrar tu cuenta» las arma la app y no van en este documento; se las mandamos si las quiere.»
- **EN:** Attach both lists or add under “Attachment B. Privacy”: “The lists ‘The data we use and why’ and what happens to each piece of data when an account is deleted are generated by the app and are not in this document; we can send them if you want them.”

### 11 · forma · abogado-1-en.txt, adjuntos B y C (líneas 152, 225, 235 y 297); también la misma línea en abogado-1-es.txt

- **Dice:** «Clave: privacidad. Jurisdicción: us. Idioma: en. Fecha del texto: 14 dic 2026. Estado del texto: BORRADOR — pendiente de revisión legal.»
- **En realidad:** La versión en inglés deja cuatro veces esta línea en español. Además «Clave», «Jurisdicción: us-pa» e «Idioma» son datos internos del archivo que no le sirven al abogado, en ninguno de los dos idiomas.
- **Evidencia:** abogado-1-en.txt:152, :225, :235 y :297; viene de docs/legal/us/privacidad.en.md:3 y de los otros tres archivos en inglés.
- **ES:** Borrador del 14 de diciembre de 2026, pendiente de revisión legal. (En los otros tres textos: 14 de noviembre de 2026.)
- **EN:** Draft of December 14, 2026, pending legal review. (In the other three texts: November 14, 2026.)

## Contador

### 12 · falso · contador-1-es.txt y contador-1-en.txt, pregunta 3, «Hoy»

- **Dice:** El cargo de servicio está apagado. / The service fee is off.
- **En realidad:** Está construido y activo por defecto en todo pedido de comida o de mercado pagado con tarjeta. Sin regla propia de la ciudad, la base aplica 8 % con mínimo $0.99 y máximo $4.99, y $2 si el pedido baja de $12. No hay interruptor: el servidor lo suma siempre y la base rechaza un pedido con tarjeta que no lo traiga exacto. Solo valdría 0 si alguien cargó una regla de ciudad con 0 %; ninguna migración ni semilla lo hace. Según la definición de la primera página («Apagado» = nadie puede usarlo) la frase es falsa.
- **Evidencia:** packages/db/migrations/0415_margenes_cargo_servicio.sql:59-71 (valores de fábrica 800/99/499/1200/200) y :166-181 (la base lo exige con tarjeta); apps/web/lib/pedir.ts:585-592; apps/web/lib/mercado.ts:247-253; docs/DECISIONES.md:93 (BO); docs/REVISION.md:7493 (se ve al pagar en el sandbox).
- **ES:** El cargo de servicio y el de pedido pequeño (menos de $12) están construidos y en pruebas, solo en pedidos con tarjeta.
- **EN:** The service fee and the small-order fee (orders under $12) are built and in testing, only on card orders.

### 13 · falso · contador-1-es.txt y contador-1-en.txt, pregunta 3, «Según la respuesta»

- **Dice:** Cambiamos la regla de cada cargo. Es un dato con fecha. / We change the rule for each charge. It is a dated data value.
- **En realidad:** No existe una regla de impuesto para el envío, el cargo de servicio, el de pedido pequeño ni la propina. Lo que es dato con fecha es la tasa por clase de artículo (6 clases fijas) y la de piezas y mano de obra por ciudad y categoría. El impuesto del pedido se calcula solo sobre las líneas de artículos, así que gravar otro cargo exige construirlo. Además, la frase inglesa «It is a dated data value» no se entiende.
- **Evidencia:** packages/db/migrations/0572_impuesto_por_clase.sql:24 (clases permitidas, ninguna de envío ni cargos); apps/web/lib/pedir.ts:543-546 (impuesto solo de las líneas) y :592 (el total suma envío, propina y cargos sin impuesto); packages/db/migrations/0166_impuestos_admin.sql (solo parts_bp y labor_bp).
- **ES:** La tasa de cada clase de artículo se cambia como un dato, con fecha. Si el envío, un cargo o la propina pagan impuesto, lo construimos antes de cobrar.
- **EN:** The rate for each item class is changed as data, with an effective date. If delivery, a fee or the tip is taxable, we build that before charging.

### 14 · falso · contador-1-es.txt y contador-1-en.txt, pregunta 4, «Según la respuesta»

- **Dice:** Marcamos cada clase como confirmada y se pueden vender los 262. / We mark each class as confirmed and the 262 can be sold.
- **En realidad:** 42 de los 262 siguen apagados por otra razón aunque se decida su impuesto: 28 esperan revisión de un abogado (14 rentas de herramienta, 9 servicios de dinero, ruda, eucalipto, artículos empeñados, bartender y ayudante de barra por hora), 7 piden licencia de licor y 7 se cotizan y la app todavía no cotiza comida. Otros 101 son servicios de mostrador («serv»), marcados solo en la tienda: se ven, pero no se piden en línea. Contando los apagados que también son «serv», hay 102 en total.
- **Evidencia:** packages/db/migrations/0576_catalogo_comida_v1.sql:216-217, 237-241, 246-249, 483, 567, 861, 868, 871; 0577_catalogo_mercados_v1.sql:397-398, 452-460; 0578_catalogo_tiendas_v1.sql:756-770 (status 'off' con control 'abogado' o 'permiso', o con motivo de espera); docs/diseno/plan/ca7a-c.md regla 9 («serv»: se ven, no se piden en línea).
- **ES:** Marcamos cada clase como confirmada y el impuesto deja de frenar los 262. De ellos, 42 siguen apagados por otra razón: una licencia, la revisión del abogado o una función que falta.
- **EN:** We mark each class as confirmed and tax no longer blocks the 262. Of those, 42 stay off for another reason: a license, the attorney's review or a missing feature.

### 15 · impreciso · contador-1-es.txt y contador-1-en.txt, pregunta 6, «Hoy»

- **Dice:** Hoy To’Latino paga las disputas perdidas. Está aprobado, sin construir, descontarlas de los próximos pagos del negocio. / Today To’Latino pays lost disputes. Deducting them from the business’s next payouts is approved but not built.
- **En realidad:** Es cierto para pedidos, citas y compras, pero no para boletos: ahí la disputa perdida ya se resta hoy del pago al organizador (o de su siguiente liquidación), y To’Latino solo pone el cargo del banco. Además, lo aprobado tiene excepciones que el texto omite: To’Latino seguirá pagando el cargo del banco, las que sean culpa suya o de DoorDash, las que tengan la entrega probada y las de un negocio sin saldo.
- **Evidencia:** apps/web/lib/evt-liquidacion.ts:15 y :24-25; packages/db/migrations/0266_martes_espera_devolucion_fallida.sql:181 y siguientes (evt_liq_calc resta «disputed»); docs/REVISION.md:2447-2451; docs/DECISIONES.md:149 (EA, punto 3); docs/diseno/plan/comida-completa.md:227 («Boletos sigue como está»).
- **ES:** Hoy To’Latino paga las disputas perdidas, salvo en boletos, donde se restan del pago al organizador. Está aprobado, sin construir, descontarlas de los próximos pagos del negocio, con excepciones: To’Latino pagará el cargo del banco, las que sean culpa suya o de DoorDash, las que tengan la entrega probada y las de un negocio sin saldo.
- **EN:** Today To’Latino pays lost disputes, except for event tickets, where they are deducted from the organizer’s payout. Deducting them from the business’s next payouts is approved but not built, with exceptions: To’Latino will pay the bank fee, those that are its own or DoorDash’s fault, those with proven delivery and those of a business with no balance.

### 16 · impreciso · contador-1-es.txt y contador-1-en.txt, pregunta 7, introducción

- **Dice:** paga al organizador el martes siguiente, menos 5 % + $1. / pays the organizer the following Tuesday, minus 5% + $1.
- **En realidad:** El $1 es por cada boleto, no por evento ni por pago; los extras llevan solo el porcentaje. El martes es el siguiente a que termina la fecha del evento. Tal como está, parece $1 por pago, y eso cambia el ingreso que el contador registraría.
- **Evidencia:** apps/web/lib/boletos.ts:27 («5 % + $1 por boleto») y :524 (extras sin el fijo); apps/web/lib/cobros.ts:20 (fixed_cents * n); packages/db/migrations/0034_pagos.sql:39 ('bol', 500, 100); apps/web/lib/evt-liquidacion.ts:13-14; docs/REVISION.md:2452.
- **ES:** To’Latino cobra el boleto, guarda el dinero y paga al organizador el martes siguiente a la fecha del evento, menos 5 % + $1 por boleto.
- **EN:** To’Latino charges for the ticket, holds the money and pays the organizer the Tuesday after the event date, minus 5% + $1 per ticket.

### 17 · impreciso · contador-1-es.txt, pregunta 7, «Hoy»

- **Dice:** Si se cancela, se devuelve todo y To’Latino absorbe el costo de la tarjeta.
- **En realidad:** Eso pasa cuando se cancela el evento o la fecha. Si quien cancela es el comprador, pierde el cargo de servicio. El español no dice quién cancela; el inglés sí («If an event is canceled»), así que las dos versiones no dicen lo mismo.
- **Evidencia:** apps/web/lib/evt-cambios.ts:17-20 (cancelación del evento: 100 % y To’Latino absorbe la tarjeta); docs/REVISION.md:2101 y :2347 (cancelación del comprador: menos el cargo de servicio).
- **ES:** Si se cancela el evento, se devuelve todo y To’Latino absorbe el costo de la tarjeta.
- **EN:** If an event is canceled, everything is refunded and To’Latino absorbs the card cost.

### 18 · forma · contador-1-es.txt y contador-1-en.txt, pregunta 4

- **Dice:** los 262 productos dudosos (...), que van en lista aparte / sent as a separate list
- **En realidad:** La lista va en el mismo documento, en el «Adjunto». No hay otro archivo, y el contador podría esperar o pedir uno.
- **Evidencia:** contador-1-es.txt, sección «Adjunto. Clases de impuesto y productos dudosos» (contiene los 262); la primera página habla de «sus correcciones al adjunto».
- **ES:** ¿Qué clase toca a los 262 productos dudosos (98 de comida, 33 de mercados y 131 de tiendas), que van en el adjunto?
- **EN:** Which class applies to the 262 doubtful products (98 food, 33 markets, 131 stores), listed in the attachment?

### 19 · forma · contador-1-en.txt, adjunto, grupos 1, 3, 11 y 36

- **Dice:** Pernil asado, roast pork shoulder, Chicharrón, fried pork belly chunks... / Ice, 10 lb bag, Ice, 20 lb bag... / Shirt, laundered and pressed, Pants... / Dryer, by the minute
- **En realidad:** En inglés, 15 nombres llevan una coma dentro y la lista también se separa con comas. Parecen más productos de los que hay: en el grupo 1 se leen 13 donde dice 7; en el 3, 11 donde dice 6; en el 11, 6 donde dice 5; en el 36, 93 donde dice 90. En español no pasa.
- **Evidencia:** Nombres en inglés de packages/db/migrations/0576_catalogo_comida_v1.sql y 0578_catalogo_tiendas_v1.sql, contados contra contador-1-en.txt.
- **ES:** Sin cambio obligatorio; por igualdad, separar también con punto y coma.
- **EN:** Separate the products with semicolons in every group, for example: Pernil asado, roast pork shoulder; Chicharrón, fried pork belly chunks; Beef barbacoa.
