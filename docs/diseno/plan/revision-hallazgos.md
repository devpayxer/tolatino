# Revisión en pantalla: hallazgos

_Carril Revisión, 23 dic 2026, sobre `main` 204bd03, en una base local recién sembrada. No incluye nada de seguridad: eso va aparte. Las capturas quedan en la máquina de la revisión, salvo las que alguien pide (`revision-capturas/`)._

«Comprobación» la hizo otro modelo intentando refutar el hallazgo. Lo que no la lleva está sin comprobar.

## Eventos (primera parte)

### EVT-1 · La orden abre su carrusel «Muéstralo en la puerta» con un boleto ya TRANSFERIDO (tarjeta sin QR); el que sí entra queda fuera de pantalla · se nota

Dónde: /eventos/orden/B-9403, teléfono, ES, vecino 5705550122. Pasos: 1) comprar 2 generales + mesa VIP; 2) transferir un general y que lo reciban; 3) (opcional) cancelar el otro general; 4) volver a la orden. Se ve: «MUÉSTRALO EN LA PUERTA · SUBE EL BRILLO 1/3» y la primera tarjeta es «Entrada general · A TU NOMBRE · TRANSFERIDO», en blanco; la mesa VIP válida es la 3.ª. Debería verse: primero (o solo) los boletos válidos; los transferidos/devueltos al final o aparte, sin «A TU NOMBRE». Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:20-35,124 (orden de la lista, lib/boletos.ts:648). Repetido: dos cargas de la orden (con transferido+válidos y luego transferido+devuelto+válido).

**Comprobación:** Comprobado: captura y Orden.tsx:135 pinta todos los boletos sin envío, en el orden de la lista.

### EVT-2 · El recibo dice «DEVUELTO» aunque solo se devolvió una parte ($11.82 de $87) · menor

Dónde: /eventos/orden/B-9403 › Recibo, teléfono, ES, vecino 5705550122. Pasos: comprar 2 generales + mesa ($87); cancelar un solo general; abrir Recibo. Se ve: sello «DEVUELTO» en el recibo (la mesa sigue válida, total pagado $75.18). Debería verse: «PAGADO» o «DEVUELTO EN PARTE». Código: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:166 (status = o.devuelto ? "DEVUELTO"). Repetido: dos aperturas de la orden/recibo.

**Comprobación:** Comprobado en Orden.tsx:166: cualquier devolución, aunque sea parcial, pone «DEVUELTO».

### EVT-3 · Con los boletos de $15 AGOTADOS, la ficha sigue diciendo «Desde $15 · cargos incluidos» (solo queda la mesa de $40) · menor

Dónde: /eventos/rev-fiesta-de-prueba-14?fecha=29, teléfono, ES, vecino 5705550872. Pasos: 1) agotar el único tipo de boleto dejando mesas libres; 2) abrir la ficha. Se ve: «Entrada general · AGOTADO · $15» y abajo/fijo «Desde $15 · CARGOS INCLUIDOS · Boletos». Debería verse: el precio más bajo que de verdad se puede comprar (mesa $40) o «Quedan mesas». Repetido: dos cargas de la ficha.

**Comprobación:** Comprobado: FichaEvento.tsx:136 toma el mínimo de todos los boletos, también los agotados.

### EVT-4 · Apartado vencido: al tocar Pagar el botón se apaga y el porqué sale arriba, fuera de la pantalla · se nota

Dónde: /eventos/pagar/{apartado}, teléfono, ES, vecino 5705550433. Pasos: 1) apartar los 2 últimos generales; 2) dejar vencer el apartado (adelanté expires_at por SQL solo de MI apartado + barrido) y que otra persona los compre/aparte; 3) bajar al final y tocar «Pagar $30». Se ve: el botón queda gris y nada cambia en pantalla (la página no sube); arriba, fuera de vista, «YA NO ESTÁN GUARDADOS · Se acabaron mientras pagabas. No se cobró nada. · Volver a elegir». Debería verse: subir a ese aviso o ponerlo junto al botón (como sí hace la tarjeta rechazada). Repetido: dos veces (generales con otra persona apartándolos; mesa con su existencia agotada). Código: apps/web/app/(app)/eventos/pagar/[apartado]/Pagar.tsx:60 (aviso arriba, sin scroll).

**Comprobación:** Comprobado: captura; Pagar.tsx:111 oculta el aviso junto al botón cuando `fin` es verdadero.

### EVT-5 · El panel se contradice: «VENDIDO 3 de 4» arriba y «Entrada general · $15 · 4 vendidos · AGOTADO» abajo (la 4.ª es una cortesía, que no se vende) · menor

Dónde: /panel/la-terraza-night/eventos?det=evt:14, teléfono, ES, 5705550366. Pasos: vender 3 generales de 4 y dar 1 cortesía. Se ve: VENDIDO «3 de 4», lista «3 de 4 boletos vendidos», BOLETOS «4 vendidos». Debería verse: «3 vendidos · 1 cortesía». Repetido: dos aperturas de la ficha del panel. Código probable: apps/web/app/panel/EventosPanel.tsx (bloque BOLETOS, sold_n de ticket_stock incluye cortesías).

**Comprobación:** Comprobado en parte: arriba cuenta solo pagados y abajo usa los vendidos del inventario, que incluyen la cortesía.

### EVT-6 · En inglés, el aviso de cambio de fecha dice las fechas en español («New date: mié 30 dic · 10 PM (was mar 29 dic · 10 PM)») · se nota

Dónde: /eventos/orden/B-9405, teléfono, EN, vecino 5705550871. Pasos: comprar en inglés; el organizador cambia la fecha; abrir la orden en EN. Se ve: frase en inglés con «mié», «mar», «dic». Debería verse: «Wed Dec 30» (como el resto de la orden). Código: apps/web/lib/evt-cambios.ts:564 (diaCorto(..., true) fijo en español). Repetido: dos cargas de la orden en EN.

**Comprobación:** Comprobado en evt-cambios.ts:564: `diaCorto(…, true)` fija el español.

### EVT-7 · Orden con TODOS los boletos devueltos sigue diciendo «¡Listo, vas!», «Muéstralo en la puerta 0/1», paso «Muestra tu QR» y «Tus boletos valen igual» · se nota

Dónde: /eventos/orden/B-9406 y B-9403, teléfono, ES, vecinos 5705550872 y 5705550122. Pasos: comprar; cancelar todo (o «Devolución total» tras cambio de fecha); volver a la orden. Se ve: título «¡Listo, vas!», sección del QR con «0/1», línea de pasos «Día del evento · Muestra tu QR», Calendario/Cómo llegar, y la frase «Tus boletos valen igual, o te devolvemos todo» bajo «PEDISTE LA DEVOLUCIÓN TOTAL». Debería verse: «Boletos devueltos», sin QR ni pasos (como hace la orden de evento cancelado, ayuda «si-cambia-o-se-cancela»). Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx (solo trata «cancelada», no «sin boletos válidos»). Repetido: dos órdenes distintas.

**Comprobación:** Comprobado: captura; Orden.tsx solo distingue cobro caído y evento cancelado.

### EVT-8 · Admin › ficha del evento: COMISIÓN $13.86 arriba y «comisión $8.18» en «Dinero por fecha» (y en el panel del organizador) para el mismo evento ya cancelado · se nota

Dónde: /admin/eventos/14 (computadora, ES, 5705550199) contra /panel/la-terraza-night/eventos?det=evt:14. Pasos: 3 órdenes ($157), cancelaciones del comprador, una devolución total por cambio de fecha y el organizador cancela. Se ve: BRUTO $157 · COMISIÓN $13.86 · DEVUELTOS $148.82; en la misma página «bruto $157.00 · comisión $8.18 · devuelto $148.82»; la retenida de verdad es $8.18 (157 − 148.82). Con $157 − $13.86 − $148.82 no cuadra (negativo). Debería verse: la misma comisión (la que de verdad quedó) en las tres puntas. Además arriba «BRUTO ... menos devuelto» en la lista de Eventos y «BRUTO $157» sin restar en la ficha. Repetido: dos cargas. Código probable: apps/web/lib/admin (suma de fee_cents de todas las órdenes sin restar lo devuelto).

**Comprobación:** Comprobado en boletos-admin.ts:123: suma `fee_cents` entero, sin restar la parte devuelta.

### EVT-9 · Panel tras cancelar el evento: «BRUTO $8.18 · EXTRAS $20 · DESCUENTOS −$3 · COMISIÓN −$8.18 · TE LLEGA $0»: extras y descuentos ya devueltos siguen sumando y el desglose no cuadra · menor

Dónde: mismo panel, teléfono, ES, 5705550366. Debería verse: extras/descuentos en $0 (o netos) como ya hacen mesas ($0) y boletos (0). Repetido: dos cargas. Extra: la cortesía que tenía teléfono pasa a decir «sin teléfono: la puerta la busca por nombre · QUITADA».

**Comprobación:** Visto en la captura del panel; el código no se siguió.

### EVT-10 · Plurales rotos en avisos de dinero: «1 boleto de la orden B-9403 se cancelaron», «1 órdenes devueltas», «1 pidieron devolución», «0 se quedan» · menor

Dónde: aviso al organizador (evt_devolucion), admin ficha («CANCELADO · Mal tiempo · 1 órdenes devueltas»), panel («1 pidieron devolución · 2 sin responder»). Repetido: textos de dos pantallas/avisos.

**Comprobación:** Comprobado: EventosAdmin.tsx:199 y acciones-eventos.ts:84 escriben el plural fijo.

### EVT-11 · La tarjeta que el banco rechazó queda guardada como PREDETERMINADA y sale preseleccionada en la siguiente compra (la buena no) · se nota

Dónde: pago de boletos, teléfono, ES, 5705550122. Pasos: 1) sin tarjetas, agregar 4000…0002 («Guardar para la próxima» encendido) y Pagar → rechazada; 2) agregar 4242 y pagar bien; 3) empezar otra compra. Se ve: «Visa ·· 0002 · Se cobra ahora»; en «Cambiar»: 0002 «Predeterminada». Debería verse: la que sí funcionó (no guardar como predeterminada una rechazada). Repetido: preseleccionada en dos compras posteriores distintas. Código probable: apps/web/lib (guardado de tarjeta del cobro; es común a todos los módulos).

**Comprobación:** Comprobado y acotado: la regla es que la última que pagó quede predeterminada (docs/ayuda/pagar-con-tarjeta.md:56; la aplica `registrarRetencion`, cobros.ts:134). boletos.ts:526 inserta su propio cobro y no la aplica. En la base, tras dos compras con la 4242, sigue predeterminada la 0002. layaway, planes, rentas y estimados tampoco la aplican (solo leído en el código).

## Eventos (segunda parte)

Sin probar: atrás desde la orden, escaneo con cámara y quitar a un portero.

### EVT-12 · Seguridad · S-63

### EVT-13 · Puerta › Incidencias: el «código del boleto» que no coincide (o solo los 4 dígitos, lo único que ve el portero) se descarta en silencio y dice «Listo» · menor

Dónde: /puerta/s/2 › Más › Incidencias, portero 5705550710, teléfono, EN. Pasos: 1) escribir «ZZZZ» (o «2446») en TICKET CODE; 2) «Tell the organizer». Se ve: «Done: the organizer knows.» y la incidencia queda sin boleto (ticket_id vacío); en la puerta y en Buscar solo se muestran los últimos 4 («··2446»), y el campo exige TL-XXX-NNNN entero. Debería verse: aceptar los 4 o avisar «No encontramos ese código». Código: apps/web/lib/puerta.ts:464-467. Repetido: con «ZZZZ» y con «2446» (ambas sin boleto).

**Comprobación:** Comprobado en puerta.ts:464-468: lo que no cumple el formato entero queda en null y se guarda igual, con «ok».

### EVT-14 · Las incidencias y el saludo del portero dicen «Vecino» aunque el organizador lo invitó como «Lucho Prueba» · menor

Dónde: /puerta y /panel/la-terraza-night/eventos?det=door:15@30, teléfono. Pasos: invitar a un teléfono sin nombre en su cuenta como «Lucho Prueba»; entra y reporta una incidencia. Se ve: «Hi, Vecino»; el organizador lee «Guy arguing at the door · Vecino · Main» mientras «POR PORTERO» dice «Lucho Prueba». Debería verse: el nombre que puso el organizador. Captura: texto del panel. Código: apps/web/lib/puerta.ts:473 (users.first_name). Repetido: dos incidencias.

**Comprobación:** Comprobado en código que el nombre sale de `users.first_name`, no de la invitación.

### EVT-15 · Sesión vencida con la hoja «Agregar tarjeta» abierta: «Sign in to save your card.» sin botón ni salto para entrar · menor

Dónde: /eventos/pagar/{apartado} › Add card, computadora, EN, 5705550299. Pasos: 1) apartar y llegar a pagar; 2) se vence la sesión (borré la cookie); 3) Add card, llenar y «Use this card». Se ve: el texto rojo «Sign in to save your card.» dentro de la hoja; no hay cómo entrar desde ahí (hay que cerrar y recargar, y entonces sí manda a /entrar?volver= y regresa con el apartado vivo). Debería verse: mandar a entrar y volver, como hace «Pay $15». Repetido: dos veces seguidas en el mismo apartado.

**Comprobación:** Comprobado en parte: el texto sale de pago/acciones.ts:18, que no manda a entrar. En pantalla solo lo vio quien lo encontró.

### EVT-16 · El recibo en inglés trae el encabezado «MOVIMIENTOS» en español · se nota

Dónde: /eventos/orden/B-9410 › Receipt, computadora, EN, 5705550299 (el mismo componente sirve los recibos de otros módulos). Pasos: comprar en inglés; abrir Receipt. Se ve: «MOVIMIENTOS / Charged …». Debería verse: «ACTIVITY». Código: packages/ui/src/ds/order/DeliveryPrefs.js:897 (texto fijo en ReceiptCard). Repetido: dos aperturas del recibo.

**Comprobación:** Comprobado: DeliveryPrefs.js:897, texto fijo.

### EVT-17 · La ayuda de pago de una orden de boletos usa textos de citas: «Volver a la cita» y «revisamos la ficha, lo que viste al pedir y tus fotos» · se nota

Dónde: /eventos/orden/B-9410/ayuda tras enviar (solicitud H-5001), computadora, EN y ES, 5705550299. Pasos: orden › Ayuda con esta orden › (El Compa) A payment problem › enviar. Se ve: enlace superior «Back to the appointment» (vuelve a la orden de boletos) y «We do not wait for the business: we check the listing, what you saw when you asked and your photos.» Debería verse: «Volver a mi orden» y que se revisa la orden y el cobro (docs/ayuda/ayuda-con-la-orden-de-boletos). Código: apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:157 (v.a sin distinguir rub evt). Repetido: al enviar y al recargar.

**Comprobación:** Comprobado en AyudaCita.tsx:157: el enlace no distingue la orden de boletos. La segunda frase no se siguió en el código.

### EVT-18 · Super Admin › Ayuda de boletos › «Resolver y devolver»: las plantillas son de citas («te dan otra cita», «el servicio fue el publicado») y en español para un cliente en inglés · menor

Dónde: /admin/colas?caso=25 (H-5001), computadora, ES, 5705550199. Pasos: abrir el caso de la orden de boletos › Resolver y devolver. Se ve: «Revisamos la cita y tus fotos: tienes razón…», «…te dan otra cita para arreglarlo sin cargo», «Revisamos la cita: el servicio fue el publicado». Debería verse: plantillas de boletos (cobro, orden). Repetido: al abrir la hoja dos veces.

**Comprobación:** Comprobado en apps/web/app/admin/Colas.tsx:400: una sola lista de plantillas, de citas.

### EVT-19 · «Cancel my tickets» en inglés muestra los nombres de los boletos en español («Entrada general») si el idioma se cambió con el botón EN de arriba · menor

Dónde: /eventos/orden/B-9411 › Help with this order › Cancel my tickets, teléfono, EN (cookie), 5705550433. Pasos: con la cuenta en español y la app en inglés (botón EN de la cabecera, que solo guarda la cookie), abrir la hoja. Se ve: «Entrada general · TL-V23-5843» mientras la orden dice «General admission». Debería verse: «General admission». Código: apps/web/app/(app)/eventos/acciones-despues.ts:34 (usa u.lang, no el idioma de la interfaz; acciones.ts:9 cambiarIdioma no toca users.lang). Repetido: dos aperturas de la hoja.

**Comprobación:** Comprobado en acciones-despues.ts:34 (`u.lang`).

### EVT-20 · La lista de espera deja anotarse con un grupo mayor que todo el cupo (3 en una fecha de 2 boletos): queda «#1» y nunca le llega · menor

Dónde: /eventos/rev-serie-semanal-16?fecha=31, teléfono, EN, 5705550811. Pasos: tipo con 2 boletos agotados; anotarse «3»; anotar a otros con «1»; cancelar un boleto. Se ve: «On the list · #1»; la oferta salta al #2 y la persona del 3 sigue «#1» para siempre (el selector llega hasta 10). Debería verse: tope = cupo del evento o aviso de que no habrá tantos. Repetido: dos liberaciones (cancelación y oferta vencida) saltaron a #1.

**Comprobación:** Comprobado en apps/web/lib/espera.ts:107-108: el tope sale de los límites por persona y por orden, no del cupo.

### EVT-21 · Panel: justo después de cancelar UNA fecha de la serie, la ficha muestra la siguiente fecha con los datos de la cancelada: «vie 25 dic · 0 de 2 vendidos · SIN VENTA · $0» (en realidad 2 de 2 vendidos) · se nota

Dónde: /panel/la-terraza-night/eventos?det=evt:16@32, computadora, ES, 5705550366. Pasos: serie con ventas el 25 dic y el 1 ene; elegir 1 ene › Cancelar una fecha › Solo el vie 1 ene. Se ve: desaparece el chip 1 ene, el título pasa a «vie 25 dic» pero VENDIDO 0 de 2, ÓRDENES 0, «SIN VENTA»; la URL sigue en @32. Debería verse: la fecha 25 dic con sus cifras (2 de 2, Vendiendo), como al entrar sin @32. Repetido: tras cancelar + recargar, y abriendo de nuevo la URL @32. Código probable: apps/web/app/panel/EventosPanel.tsx (la fecha elegida ya no está en la lista y el título cae a la primera, las cifras no).

**Comprobación:** Comprobado en la captura: a la izquierda «2 de 2 boletos vendidos», a la derecha la misma fecha con «0 de 2 · SIN VENTA». La causa en el código no se siguió.

### EVT-22 · Orden de un evento cancelado, en inglés: el motivo sale en español («El artista no puede venir. We refunded $10…») · se nota

Dónde: /eventos/orden/B-9413, teléfono, EN, 5705550433. Pasos: comprar; el organizador cancela la fecha con un motivo de la lista; abrir la orden en inglés. Se ve: la tarjeta «This event was cancelled by the organizer / El artista no puede venir. We refunded…». Debería verse: «The artist cannot come». Código: apps/web/lib/evt-cambios.ts:564 (MOTIVOS_CX[...].es fijo). Repetido: pantalla vista + código; es la misma línea para todos los motivos.

**Comprobación:** Comprobado en evt-cambios.ts:564 (`.es` fijo). Es la misma función que EVT-6: arreglar juntos.

### EVT-23 · «My tickets & RSVPs · 1 ticket · 1 RSVP» lleva a una pantalla que no muestra ningún RSVP · se nota

Dónde: /eventos › My tickets & RSVPs → /cuenta/boletos, teléfono, EN, 5705550433. Pasos: apuntarse a «Latin karaoke»; tocar la tarjeta. Se ve: solo los boletos (REV Serie); el RSVP no está en ninguna pestaña. Debería verse: el RSVP listado (docs/ayuda/rsvp-gratis: «Tus RSVP están… en Mis boletos y RSVP»). Repetido: dos entradas con RSVP activo (una tras cancelarlo y volver a hacerlo).

**Comprobación:** Comprobado: /cuenta/boletos no lee RSVP, y docs/ayuda/rsvp-gratis.md:16 promete que están ahí.

### EVT-24 · Mi cuenta › Boletos sigue diciendo «2 tickets» de una orden con uno ya devuelto · menor

Dónde: /cuenta/boletos, teléfono, EN, 5705550433, orden B-9411 (1 devuelto + 1 válido; /eventos dice «1 ticket»). Debería verse: «1 ticket». Repetido: dos visitas.

**Comprobación:** Comprobado en MisBoletos.tsx:38: cuenta todos los de la orden; de los transferidos avisa, de los devueltos no.

### EVT-25 · «Atrás» desde pagar con los últimos boletos: la app le dice a la misma persona AGOTADO y le ofrece la lista de espera (su propio apartado) · se nota

Dónde: /eventos/pagar/{apartado} → atrás, teléfono, ES, 5705550812 (y EN computadora 5705550299, «ONLY 15 LEFT» en vez de 16). Pasos: 1) fecha con 2 boletos; elegir 2 › Continuar; 2) tocar atrás. Se ve: «Entrada general · AGOTADO», contador en 0, sin enlace para volver al pago; en la ficha «Se agotó. Anótate…» durante los 8 min del apartado. Debería verse: los boletos suyos ya elegidos (o «Tienes 2 apartados · Volver a pagar»). Repetido: atrás, y recargando la ficha después.

**Comprobación:** Comprobado en la captura: AGOTADO, sin camino de vuelta al pago.

**Para decidir (no se cuenta):** cuando el equipo devuelve un cobro por «me cobraron dos veces», el dinero sale del pago del organizador, el boleto sigue valiendo y la hoja del Super Admin no lo dice. Solo visto en pantalla.

### EVT-26 · El cupo de un evento en el panel solo sube y baja de 10 en 10 y no se puede escribir: no hay forma de poner 25 ni 15 lugares · menor

Dónde: /panel/la-terraza-night/eventos › Crear (Comunitario) › Gratis · RSVP › Cupo, teléfono, ES, 5705550366. Pasos: tocar «+» en Cupo. Se ve: «Sin límite» → «10 personas» → 20…; el número no es un campo. «Publica tu evento» (/eventos/publicar) sí deja escribir el número, así que un cupo de 15 puesto allí se vuelve 5 o 25 al tocar el panel. Debería verse: campo numérico (Eventbrite deja escribir la capacidad). Código: apps/web/app/panel/EventosPanel.tsx:425 (onM/onP ±10). Repetido: dos aperturas del editor y código.

**Comprobación:** No se siguió en el código; quien lo encontró cita EventosPanel.tsx:425.

### EVT-27 · Con un lugar libre dice «QUEDAN 1 LUGARES» / «1 SPOTS LEFT» / «Only 1 spots left», y el selector sigue ofreciendo 2 a 6 personas · menor

Dónde: /eventos/adm2-ultimos-dos-lugares-17 (cupo 2), teléfono ES y computadora EN, vecinos 5705550122/155/299. Pasos: un vecino hace RSVP de 1; otro abre la ficha y elige 2. Se ve: «QUEDAN 1 LUGARES», «1 SPOTS LEFT», aviso «Only 1 spots left. Lower the number…». Debería verse: «Queda 1 lugar» / «1 spot left» y los números que no caben apagados (Eventbrite limita la cantidad). Lo que sí está bien: dos RSVP a la vez por el último lugar (con doble toque) → entra uno, el otro ve «Cupo lleno», nunca pasa de 2. Código: apps/web/lib/rsvp.ts:25 y FichaEvento.tsx (rótulo QUEDAN N). Repetido: dos sesiones distintas.

**Comprobación:** Solo visto en pantalla.

### EVT-28 · Seguridad · S-61

### EVT-29 · Varios días: al pagar un boleto de un día (o el pase) la cabecera dice la fecha del ÚLTIMO día («SÁB 2 ENE · 12 PM» comprando «Jue 31 dic») · se nota

Dónde: /eventos/pagar/{apartado}, teléfono ES (5705550122, boleto del jueves) y computadora EN (5705550299, boleto del viernes y pase). Se ve: «ADM2 Feria de tres dias · SÁB 2 ENE · 12 PM» sobre un boleto de otro día. Debería verse: el rango «JUE 31 DIC – SÁB 2 ENE» (como la orden y la elección de boletos) o el día del boleto. Código: apps/web/lib/boletos.ts (datos del apartado: fecha = event_date_id ancla). Repetido: tres apartados distintos.

**Comprobación:** Comprobado en el código: la cabecera toma la fecha del último día.

### EVT-30 · Código agotado al pulsar Continuar: la pantalla sigue diciendo «CÓDIGO APLICADO · −$10» y «TOTAL $10» junto a «ya se usó todas las veces» · menor

Dónde: /eventos/{slug}/boletos, teléfono, ES, vecino. Pasos: 1. Dos vecinos aplican el código UNICO (1 uso). 2. Los dos tocan Continuar a la vez (uno gana). 3. El otro, tocar Continuar otra vez. Se ve: a la vez «CÓDIGO APLICADO · −$10», «Ese código ya se usó todas las veces.» y TOTAL $10; Continuar nunca avanza hasta que borre a mano el código (el aviso no lo dice). Debería verse: se quita el descuento, el total vuelve a $20 y se dice que continúe sin código. Código probable: la pantalla de boletos (apps/web/app/(app)/eventos/[slug]/boletos) no limpia el código aplicado cuando el apartado lo rechaza. Repetido: en la carrera y al tocar Continuar de nuevo.

**Comprobación:** Solo visto en pantalla.

## Comunidad y Mi cuenta

### CTA-1 · Quien elige «English» al registrarse queda en español al terminar (app y avisos) · se nota

Dónde: /entrar, teléfono y computadora, EN, vecino nuevo (5705558803 y 5705558804). Pasos: 1 Abrir /entrar sin idioma guardado 2 tocar «English» en IDIOMA 3 registrarse y hacer los 5 pasos (todo en inglés) 4 «Go to Community» / «Go to My account». Se ve: la app entera en español (ES en el encabezado) y users.lang='es', así que los avisos y textos que le manden salen en español. Debería verse: todo en inglés (regla 7: ES/EN; el selector es de la cuenta). Código probable: apps/web/app/entrar/Entrar.tsx:253 (`onClick={() => setLang(k)}` solo cambia estado local: ni cookie tl_lang ni users.lang; lib/cuenta.ts:162 crea el usuario sin lang). Repetido: dos teléfonos nuevos desde cero, móvil y escritorio.
Además (mismo origen): tras elegir English en Mi cuenta › Ajustes (users.lang='en'), al entrar en otro dispositivo la app sale en español: el idioma de la cuenta no se pone al entrar (api/cuenta/verificar no fija tl_lang).

**Comprobación:** Comprobado: Entrar.tsx:253 solo cambia el estado de la pantalla; la cookie del idioma solo la escriben el botón ES/EN y Mi cuenta, nunca el registro ni la entrada.

### CTA-2 · Borrar mi cuenta no avisa que el negocio queda sin dueño (y termina Pro), ni que se quitan publicaciones, mensajes y monedas · frena abrir (amplía L2454)

Dónde: /cuenta/ajustes/borrar, paso 2 de 3, teléfono y computadora, ES, dueño de negocio 5705550133 (Sabor Dominicano, es owner_user_id) y vecinos 5705550122 (con un boleto vigente) y 5705550211. Pasos: 1 Ajustes › Borrar mi cuenta 2 «Seguir». Se ve: cuatro filas fijas iguales para todos (perfil/direcciones/guardados; reseñas y comentarios; solicitudes de empleo; pedidos y reservaciones). Nada de su negocio, de publicaciones ni mensajes de la Comunidad, de monedas, ni de lo que tiene en curso (boleto vigente, pedido). Debería verse: según la ayuda borrar-mi-cuenta: «si eres el único dueño, el negocio queda sin dueño» y su Pro termina; publicaciones y mensajes se quitan; lo en curso no se corta (Uber/DoorDash lo dicen antes de borrar). Código probable: apps/web/app/(app)/cuenta/ajustes/borrar/Borrar.tsx (paso 2: filas estáticas; page.tsx no consulta nada de la persona). Repetido: tres cuentas, mismas filas. No se confirmó ningún borrado en esas cuentas.

**Comprobación:** Comprobado: las cuatro filas de Borrar.tsx son fijas. Toca la regla 4 de la decisión DE (el dueño único puede irse, el negocio deja de recibir ese día y se ofrece pasarlo a otra persona). LAUNCH L2454 ya tiene anotadas, como «bloquea abrir», las pantallas del borrado para lo que está en curso; lo nuevo aquí es lo del negocio, las publicaciones, los mensajes y las monedas.

### CTA-3 · Entrar durante los 30 días cancela el borrado sin decirlo · menor

Dónde: /entrar → volver, teléfono, EN, vecino 5705558811 (Nora). Pasos: 1 pedir el borrado 2 salir 3 entrar con el código. Se ve: aterriza en la página pedida sin ningún aviso; delete_at queda vacío. Debería verse: «Cancelamos el borrado: tu cuenta sigue activa» (Facebook/Instagram lo dicen). Código probable: apps/web/app/api/cuenta/verificar (cancela en silencio). Repetido: una vez por UI; comprobar en base.

**Comprobación:** Visto una sola vez en pantalla. La ayuda dice que entrar cancela el borrado; lo que falta es decirlo.

### CTA-4 · Si falla la señal al entrar, el botón queda muerto y no dice nada · se nota

Dónde: /entrar, teléfono y computadora, ES/EN, cualquier número (5705558820, 5705558821). Pasos: 1 escribir el teléfono 2 sin red, tocar «Enviarme el código» (o «Verificar» con el código puesto) 3 recuperar la red. Se ve: ningún mensaje; «Enviarme el código»/«Verificar» (y «Usar mi llave») quedan apagados para siempre; solo recargar (y en «Verificar» se pierde el paso). Debería verse: «No se pudo. Revisa tu conexión.» y el botón vivo, como en Publicar. Código probable: apps/web/app/entrar/Entrar.tsx:38-41 (`enviar` sin catch) y 108-125, 126-134 (`setOcupado(false)` nunca corre; error «Failed to fetch» sin manejar). Mismo `enviar` en «Continuar» del nombre (comprobado: queda apagado) y en apelar. Repetido: dos veces en «Enviar código» (ES y EN) y una en «Verificar».

**Comprobación:** Comprobado: `enviar` (Entrar.tsx:38) no atrapa el fallo de red y `setOcupado(false)` va después, así que nunca corre.

### CTA-5 · «1 GUARDADAS» en Direcciones · menor

Dónde: /cuenta/direcciones, teléfono, ES, vecino nuevo. Pasos: guardar una sola dirección. Se ve: «1 GUARDADAS · PARA TUS PEDIDOS». Debería: «1 GUARDADA». Repetido: tras el alta y tras borrar la segunda. Código probable: apps/web/app/(app)/cuenta/direcciones (subtítulo sin singular).

**Comprobación:** Comprobado: Direcciones.tsx:34; el mismo plural fijo está en Inicio.tsx:87.

### COM-1 · Lo escrito en «Publicar» se pierde sin aviso al tocar Atrás · se nota

Dónde: /comunidad/nuevo, teléfono, ES, vecino nuevo 5705558801. Pasos: 1 Comunidad › «¿Qué pasa en tu cuadra?» 2 escribir 60+ letras 3 flecha «Volver» de la pantalla (o atrás del navegador) 4 entrar otra vez a Publicar. Se ve: la caja vacía; no preguntó nada ni guardó borrador. Debería verse: «¿Descartar lo escrito?» o el borrador de vuelta (Facebook, Reddit y Nextdoor lo hacen; regla 4). Código probable: apps/web/app/(app)/comunidad/nuevo/Nuevo.tsx (estado solo en memoria; sin sessionStorage ni confirmación). Repetido: con atrás del navegador y con «Volver»; las dos vacías.
Además (mismo origen): con la sesión vencida, «Publicar» manda a Entrar y al volver la caja está vacía y el tipo cambió de «Publicación» a «Pregunta» (Nuevo.tsx: `volver` es "/comunidad/nuevo" sin ?k= y no guarda el texto).

**Comprobación:** Comprobado: Nuevo.tsx no guarda borrador ni pregunta, y al vencer la sesión vuelve a /comunidad/nuevo sin el tipo ni el texto (línea 89).

### COM-2 · «1 FOLLOWERS» en inglés en Mi perfil · menor

Dónde: /comunidad/v/yo, computadora, EN, vecino 5705558802. Pasos: 1 tener 1 seguidor 2 abrir Mi perfil. Se ve: «1 FOLLOWING · 1 FOLLOWERS». Debería: «1 follower». Código probable: apps/web/app/(app)/comunidad/v/[id] (subtítulo de «Following and followers»). Repetido: leído en la pantalla, fijo por plantilla.

**Comprobación:** Visto en pantalla; el código no se siguió.

### COM-3 · Bienvenida en inglés: las zonas de «Neighbors who help most» salen en español · menor

Dónde: /entrar paso 5, computadora, EN, vecino nuevo 5705558802. Pasos: bienvenida en inglés hasta las reglas. Se ve: «CENTRO DE HAZLETON · HAZLETON, PA» (en el muro la misma zona sale «Downtown Hazleton»). Código: apps/web/lib/vecinos.ts:312 llama sugeridos(userId, ciudad, 4) sin `es` (por omisión true). Repetido: visto en pantalla una vez y confirmado en el código (siempre pasa).

**Comprobación:** Comprobado: vecinos.ts:312 no pasa el idioma.

### COM-10 · Reportar un MENSAJE entre vecinos o a una PERSONA: se decide el caso y a quien reportó no le llega nada, aunque la app promete «te avisamos» · se nota

Dónde: /comunidad/mensajes/{id} y /comunidad/v/{id} (teléfono, ES) → /admin/colas?cola=chat y ?cola=repUsr (computadora, admin 5705550199). Pasos: 1. Vecino nuevo A reporta la conversación con B («Acoso») y reporta a B desde su perfil. 2. El equipo: en Mensajes reportados toma, «Ocultar» el mensaje y «Resuelto»; en Reportes de usuario toma y «Sin acción». 3. Mirar la campana de A. Se ve: content_reports queda actioned / dismissed y NO hay ninguna notificación para A (ni campana ni nada). B sí recibe «Ocultamos tu mensaje». Debería verse: «Revisamos tu reporte» con el resultado (docs/ayuda/comunidad-reportar-y-apelar.md «Cuando decidimos, te llega…»; la hoja dice «Si rompe las reglas, se quita para todos y te avisamos»). Con publicaciones y comentarios sí se avisa (com_rep_ok / com_rep_no). Código probable: apps/web/app/admin/acciones-colas.ts ~897-945 (chatOcultarMensaje/decidirChat) y apps/web/app/admin/acciones-confianza.ts ~140-146 (decidirRepUsr): no llaman avisarMuchos como la línea 96. Repetido: dos casos distintos (mensaje ocultado; persona «Sin acción»), sin aviso en ninguno.

**Comprobación:** Visto en pantalla en dos casos. En la decisión de un mensaje solo se ve el aviso a quien lo escribió.

## Tarjetas, apelaciones y encuestas

### TAR-1 · Una tarjeta ya QUITADA se puede seguir cobrando desde una pantalla de pago abierta · se nota

Dónde: /eventos/pagar/{apartado} + /cuenta/pagos (dos pestañas), teléfono, ES, vecino 5705550611. Pasos: 1) llegar a pagar con «Visa ·· 4242» preseleccionada 2) en otra pestaña, Mi cuenta › Pagos › Quitar 4242 (confirmar) 3) volver a la primera y «Pagar $15». Se ve: cobra y entrega boletos (payments 142 y 143 captured con la tarjeta removed, órdenes B-9415 y B-9416); el recibo/movimientos dicen VISA ·· 4242. Debería verse: «Esa tarjeta ya no está: elige otra», sin cobro (la ayuda pagar-con-tarjeta: «Deja de salir al pagar»). OJO: medido con el simulador; con Stripe la tarjeta se desliga (detach) y probablemente Stripe la rechace con un mensaje de «tu banco», no verificado. Código: apps/web/lib/boletos.ts:419-470. Repetido: dos compras.

**Comprobación:** Comprobado en código: `pagarBoletos` no vuelve a mirar que la tarjeta siga guardada; Pro, Patrocinio y Mandao sí lo hacen antes de cobrar. Con Stripe de verdad no está probado.

### TAR-3 · Apelación ACEPTADA: el aviso «Tenías razón» lleva a «No encontramos este aviso» · se nota

Dónde: /avisos (campana) › «Revisamos tu apelación» → /cuenta/moderacion?k=…&id=…, teléfono, ES, vecino 5705550612. Pasos: 1) el equipo oculta una publicación o sanciona 2) apelar 3) otra persona del equipo «Levantar» 4) tocar el aviso. Se ve: «No encontramos este aviso · Puede que ya se vea otra vez o que la sanción ya terminó.» (en la lista «Apelaciones decididas» sí sale, pero sin poder abrirla). También pasa con el aviso viejo «Recibiste una sanción». Debería verse: la apelación con «Tenías razón: lo devolvimos.» (la pantalla ya tiene ese estado y nunca se alcanza) y «Ver dónde estaba». Código: apps/web/lib/apelaciones.ts:90-119 (FILAS solo trae hidden / lifted_at is null; lo aceptado desaparece de avisoDe). Repetido: tres apelaciones aceptadas (AP-106 y AP-107 sanciones, AP-108 publicación).

**Comprobación:** Comprobado en apelaciones.ts: la lista solo trae lo que sigue oculto y las sanciones sin levantar, así que lo aceptado deja de existir para el aviso.

### TAR-4 · En inglés, el motivo de plantilla del equipo sale en español («We hid your post: Venta, spam o cadena») · se nota

Dónde: /cuenta/moderacion (lista, ficha y «Decided appeals»), computadora, EN, vecino 5705550612. Pasos: el equipo oculta/decide con una plantilla; abrir los avisos en inglés. Se ve: motivo y respuesta de plantilla en español («Venta, spam o cadena», «Tenía razón: no rompe las reglas», «El contexto lo justifica»). Debería verse: la plantilla en el idioma de la persona (regla 7; las plantillas son fijas). Código probable: apps/web/lib/apelaciones.ts (hidden_reason/decision_reason se guardan como texto en español). Repetido: lista y dos fichas/filas en EN.

**Comprobación:** Comprobado: las plantillas tienen los dos idiomas en admin/ColasComunidad.tsx:23, pero se guarda un solo texto.

### TAR-5 · Encuesta con un voto dice «1 VOTOS» («1 VOTES» en inglés) · menor

Dónde: /comunidad/p/{id} y tarjetas del muro, teléfono, ES, vecino 5705550611. Pasos: encuesta sin votos, votar. Se ve: «1 VOTOS · CIERRA EN 24 H · TU VOTO NO SE CAMBIA». Debería verse: «1 VOTO». Código: apps/web/app/(app)/comunidad/Tarjeta.tsx:114 (sin singular). Repetido: tras votar y en una segunda carga.

**Comprobación:** Comprobado en Tarjeta.tsx:114.

### TAR-6 · Mi cuenta › Vecinos: al cambiar de pestaña, «Bloqueados y silenciados» sale vacía aunque haya gente · se nota

Dónde: /cuenta/vecinos, teléfono, ES, vecino 5705550611. Pasos: 1) silenciar a un vecino (menú de su publicación) 2) Mi cuenta › Vecinos 3) tocar la pestaña «Bloqueados y silenciados». Se ve: «No has bloqueado ni silenciado a nadie» (no se puede deshacer). Recargando /cuenta/vecinos?l=bloqueados sí sale «Altagracia N. · SILENCIADO · Quitar silencio». Debería verse: la lista al tocar la pestaña. Igual cabe en «Seguidores»/«Siguiendo» (muestran la lista de la pestaña anterior). Código: apps/web/app/(app)/cuenta/vecinos/Vecinos.tsx:22 (`useState(d?.items)` no se resincroniza al cambiar ?l=; falta key={l} o efecto). Repetido: dos veces por la pestaña (con 3 s de espera); dos cargas directas sí la muestran.

**Comprobación:** Comprobado: la página pinta el mismo componente sin `key`, y `useState(d?.items)` no se renueva al cambiar de pestaña.

## Super Admin

Sin recorrer todavía: aprobar a un repartidor independiente (en la base local no hay solicitudes), aprobar una campaña con una segunda persona, el patrocinio de un evento, zona horaria, radio y asistente de una ciudad, y fusionar categorías con negocios dentro.

### ADM-1 · La cola «Eventos a revisar» trae 8 casos que no se pueden decidir ni cerrar (sandbox recién sembrado) · menor

Dónde: /admin/colas?caso=N, teléfono, ES, admin. Pasos: 1 Colas 2 abrir «Taller gratis: inglés…» (o cualquiera de los 7 ya en vivo, o «Festival del Sancocho») 3 «Tomar». Se ve: «Es un evento nuevo.», ESTADO PUBLICADO, y ningún botón de Aprobar / Pedir cambios / No aprobar; el caso se queda abierto para siempre y cuenta en «10 eventos a revisar». Debería verse: el caso cerrado al aprobarse el evento. Es dato de la semilla (0050 pasa los eventos a «live»/«changes» y no cierra su queue_item), pero es lo que el fundador ve en Colas del sandbox.Código: infra/pruebas/semilla/0050_duenos_base_nueva.sql:53-70. Repetido: SQL (queue_items abiertos con events.status live/changes: ids 1,2,4,5,6,7,8,10) y en pantalla con el caso 7.

**Comprobación:** Comprobado en 0050_duenos_base_nueva.sql: aprueba los eventos y no cierra sus casos. Es de los datos de ejemplo en una base nueva; el propio archivo dice que en el sandbox de siempre esos eventos ya estaban en vivo, así que puede que allí no se vea.

### ADM-2 · Aviso de auto-ocultar con doble punto («…la revisa.. Puedes apelar.») · menor

Dónde: /avisos del autor, teléfono, ES (EN igual por plantilla), vecino 5705556602. Pasos: 1 publicar 2 cinco vecinos distintos la reportan 3 el autor abre Notificaciones. Se ve: «…quedó oculta mientras la revisamos: Varios vecinos la reportaron. Queda oculta mientras una persona de To'Latino la revisa.. Puedes apelar.» (y repite dos veces «oculta mientras la revisamos»). Debería: un solo punto y sin repetir.Código: packages/db/migrations/0100_moderacion_apelaciones.sql:204 ({motivo}. ) + apps/web/lib/moderacion.ts:268 (MOTIVO_AUTO ya termina en punto). Repetido: plantilla fija + texto leído en pantalla.

**Comprobación:** Comprobado en moderacion.ts:267: el motivo ya termina en punto. Le pasa también al aviso de apelación rechazada si el motivo termina en punto.

### ADM-3 · Usuario 360° dice «ÚLTIMA VEZ: nunca» de alguien que está usando la app · se nota

Dónde: /admin/usuarios/{id}, teléfono, ES, admin. Pasos: 1 cuenta nueva 5705556602 entra con SMS, publica y lee avisos 2 abrir su 360° minutos después. Se ve: ÚLTIMA VEZ «nunca» (users.last_seen_at vacío; su sesión sí tiene actividad de hace 1 min). Debería: hace un momento. Además la lista ordena y filtra («activos 7 d», «sin entrar 30 d+») por esa columna: quien entra una vez y sigue con la sesión abierta semanas cuenta como inactivo (users.last_seen_at solo se escribe al volver a iniciar sesión).Código: apps/web/lib/cuenta.ts:162-165 (el insert no lo pone) y :283 (la actividad solo toca sessions). Repetido: 396→404 usuarios, solo 24 con valor (SQL); las 5 cuentas 570555661x igual en nulo.

**Comprobación:** Comprobado en código: `users.last_seen_at` solo se escribe al entrar con el código (cuenta.ts:163). Va más allá del Super Admin: el grupo «inactivos» de las campañas (crecimiento/campanas.ts:41) y comunidad-inicio.ts:32 usan la misma columna.

### ADM-4 · «Levantar» una sanción desde Usuarios 360° no avisa a la persona y deja su apelación abierta; luego otro puede «Mantener» lo ya levantado · se nota

Dónde: /admin/usuarios/{id} › Levantar, y /admin/colas (Apelaciones), teléfono, ES; admins 5705550199 y 5705556601; vecinos 5705556602 y 5705556612. Pasos: 1 Sancionar › Suspender 14 días 2 la persona apela desde Entrar (AP-103) 3 Levantar en el 360° 4 la persona entra y mira Notificaciones 5 el otro admin abre Colas › AP-103 › Mantener. Se ve: en 4 solo «Recibiste una sanción» y «Recibimos tu apelación, respondemos en 72 h» — nada dice que ya se levantó; la apelación sigue abierta en la cola con «levantada» en su historial y botones Levantar/Mantener; al «Mantener», la persona recibe «Se mantiene la decisión (AP-103): … Esta revisión es final» y Avisos de moderación dice «SE MANTIENE», con la cuenta ya activa. Debería: aviso de sanción levantada y la apelación cerrada sola como levantada (como hace ocultar/mostrar contenido: «los casos abiertos se cierran»).Código probable: acción «levantar» de usuarios (apps/web/lib/admin-usuarios.ts) no toca appeals/queue_items ni notifica. Repetido: dos veces (AP-103 y AP-104: appeals.status «open», queue_item open tras levantar).

**Comprobación:** Comprobado en apps/web/app/admin/acciones-usuarios.ts:101-110: levanta la sanción y no toca la apelación, ni su caso, ni avisa.

### ADM-5 · Caso escalado y ya asignado sigue diciendo «sin asignar hasta que lo tomen» · menor

Dónde: /admin/soporte?caso=TK-5212, teléfono, ES, soporte 5705550677. Pasos: 1 Tomar 2 responder 3 Pasar a Finanzas 4 Resolver 5 el vecino contesta «No» (reabre). Se ve: cinta «Pasado a Finanzas: prioridad alta, sin asignar hasta que lo tomen.» con el caso asignado a Dayana (en Colas sale «Dayana»), y no vuelve a Finanzas. Debería: la cinta sin «sin asignar» si ya tiene dueño (o el reabierto sin asignar para Finanzas).Código: apps/web/app/admin/SoporteAdmin.tsx:195 (la cinta depende solo de k.escalado). Repetido: visto en pantalla + SQL (queue_item open, assigned_to Dayana) y el código lo muestra siempre.

**Comprobación:** Comprobado en SoporteAdmin.tsx:195: el texto depende solo de que esté escalado.

### ADM-6 · Guardar sin señal en el Super Admin tumba toda la pantalla («Application error: a client-side exception…», en inglés) y se pierde lo escrito · frena abrir

Dónde: /admin/soporte (Enviar), /admin/usuarios/{id} (Agregar nota; Sancionar › Confirmar), teléfono, ES, admin y soporte. Pasos: 1 escribir 2 quedarse sin señal 3 tocar Enviar/Confirmar. Se ve: pantalla en blanco con «Application error: a client-side exception has occurred while loading localhost (see the browser console…)»; al volver la señal no se recupera sola, hay que recargar y lo escrito se perdió. El fundador trabaja desde el teléfono: basta un corte de señal. Debería: aviso «Sin conexión, no se guardó» con el texto intacto.Código: los `run()` de acciones sin try/catch (app/admin/SoporteAdmin.tsx:85, Colas.tsx:144, Catalogo.tsx:108, PuertaIncidencias.tsx:54…) y no hay error.tsx/global-error.tsx en apps/web/app. Repetido: tres veces (responder caso, nota interna, sanción).

**Comprobación:** Comprobado: captura con la pantalla en blanco, y ninguna de las 25 acciones de admin que usan `start(async…)` atrapa el error en esa línea. No hay error.tsx ni global-error.tsx en toda la app, así que cualquier fallo sin atrapar acaba igual, también fuera del Super Admin.

### ADM-7 · Un negocio oculto, suspendido o cerrado por el equipo (y cualquier enlace malo) da «404 This page could not be found.» en inglés al vecino en español · se nota

Dónde: /n/barberia-el-primo, teléfono, ES, sin sesión (tras Ocultar, Suspender o Cerrar desde el 360°). Pasos: 1 Negocios › 360° › Ocultar (o Suspender / Cerrar) con motivo 2 abrir su enlace. Se ve: la cabecera y «404 · This page could not be found.», sin explicación ni botón para volver. Debería: en español/inglés según la persona, «Este negocio ya no está en To'Latino» con Explorar (Yelp/DoorDash lo hacen; regla 7: ES/EN en toda cadena).Código: no hay not-found.tsx en apps/web/app; apps/web/app/(app)/n/[id]/page.tsx:94 notFound(). Repetido: Ocultar, Suspender y Cerrar, los tres. Restaurar devuelve la página bien.

**Comprobación:** Comprobado: no hay ningún not-found.tsx en apps/web/app.

### ADM-8 · Transacciones muestra «cupón null −$3.00» en boletos pagados con código de descuento · se nota

Dónde: /admin/transacciones (también la ficha/exportación probablemente), teléfono, ES, admin. Pasos: 1 comprar boletos con un código de Eventos 2 abrir Transacciones. Se ve: «cupón null −$3.00 · Marisol Prueba · … $87.00» (orden B-9403). Debería: el código usado («cupón REVDIEZ») o «descuento».Código: apps/web/lib/admin-tx.ts:116 toma el código solo de business_posts.coupon_code (o.coupon_post_id); un descuento de boletos (discount_codes) no tiene esa publicación; app/admin/Transacciones.tsx:211 lo interpola. Repetido: revisa() lo marcó en la página y el texto de la fila; la orden B-9403 la creó el recorrido de Eventos.

**Comprobación:** Comprobado en admin-tx.ts:116: solo mira el cupón de publicaciones, no el código de descuento.

### ADM-9 · Hoja «Devolver dinero» en el teléfono: el monto sale ARRIBA del título, con contador «5/8» y teclado de letras · menor

Dónde: /admin/transacciones › Devolver, teléfono, ES. Pasos: 1 tocar «Devolver» en un pedido con tarjeta. Se ve: primero un campo «MONTO EN DÓLARES · 5/8» ya lleno con todo lo que queda, y debajo «Confirmar · Devolver dinero · pedido #1092»; el campo abre el teclado completo (inputmode="text"). Debería: título primero, el monto debajo, sin contador de letras y teclado decimal (regla 4: DoorDash/Stripe). La validación del monto sí está bien (0, -5, más de lo cobrado, 5.001, «abc», «5,5» se rechazan).Código probable: hoja de confirmar del admin (campo extra antes de la hoja) en app/admin/Transacciones.tsx. Repetido: dos aperturas, igual.

**Comprobación:** Solo visto en pantalla. La misma hoja la usan Colas, Repartidor 360° y Reparto.

### ADM-10 · Configuración: la coma se borra («12,5» guarda 125, «1,5» guarda 15) y el dinero se teclea en centavos · se nota

Dónde: /admin/sistema/configuracion, teléfono, ES, admin. Pasos: 1 tocar «Editar una publicación · 30 min» 2 escribir 12,5 (o 1,5) 3 Guardar. Se ve: la hoja se cierra sin decir nada y queda «125 min» (15 min con 1,5); con 12.5 en cambio dice «Escribe un número entero». Lo mismo en los valores de dinero, que además se piden en centavos («VALOR NUEVO (CENTAVOS)»: $15 = 1500, así que escribir 50 para «$50» deja $0.50 y «15,5» deja $1.55, en todas las ciudades). Debería: rechazar la coma (como Devolver) y pedir dinero en dólares.Código: apps/web/lib/config.ts:229 (`replace(/[,\s]/g, "")`). Repetido: 12,5→125 y 1,5→15 (devuelto a 30 las dos veces).

**Comprobación:** Comprobado en config.ts:229: quita comas y espacios antes de leer el número.

### ADM-11 · Sesión vencida a media acción en el Super Admin: manda a Entrar sin volver y se pierde lo escrito · menor

Dónde: /admin/soporte (Enviar) y /admin/usuarios/{id} (Agregar nota), teléfono, ES. Pasos: 1 escribir 2 la sesión vence 3 Enviar/Guardar 4 entrar con el código. Se ve: /entrar sin «volver»; tras entrar cae en /cuenta (no en el caso) y el texto ya no está. Debería: volver al caso (las pantallas del vecino usan ?volver=) y conservar el texto.Código probable: la guardia de las acciones del admin redirige a "/entrar" a secas. Repetido: dos veces (respuesta de soporte y nota de usuario).

**Comprobación:** Comprobado en apps/web/lib/admin.ts:71 y admin/layout.tsx:22: van a /entrar sin «volver».

### ADM-12 · El historial de auditoría muestra «[object Object]» en los cambios de Inicio por ciudad y de reglas de la Puerta · se nota

Dónde: /admin (Últimas acciones), /admin/sistema (Auditoría), teléfono y computadora, ES y EN, admin. Pasos: 1 Textos › Home por ciudad › poner un aviso › Guardar 2 mirar el Inicio del admin. Se ve: «aviso: [object Object] · bloques: [object Object],[object Object],… → aviso: null · bloques: [object Object]…»; en puerta.reglas «caps: [object Object]». No se sabe qué cambió (CLAUDE.md regla 12, «antes → después»). Debería: el texto del aviso y el orden/estado de los bloques.Código probable: el que arma «antes → después» del historial (componente AuditLog / su adaptador en app/admin) convierte objetos anidados con String(). Repetido: dos guardados de Home por ciudad y las reglas de la Puerta.

**Comprobación:** Comprobado: admin/sistema/Auditoria.tsx:12 pega los objetos de dentro como texto.

### ADM-13 · «Tomar siguiente» de la barra lateral sale en español con el admin en inglés · menor

Dónde: cualquier /admin, computadora, EN (cuenta 5705550199, navegador en inglés). Se ve: botón «Tomar siguiente» sobre «Operate / Home / Queues»; el de Colas sí dice «Take next».Código: apps/web/app/admin/ui.tsx:82 (AdminNav sin takeNextLabel; el componente trae «Tomar siguiente» por omisión, packages/ui/src/ds/admin/AdminBar.js:332). Repetido: en Inicio y en Colas. No está en ingles.md.

**Comprobación:** Comprobado en admin/ui.tsx:82.

### ADM-14 · Usuarios: tras «Atrás» la caja de búsqueda conserva el texto anterior y la lista muestra otra cosa · menor

Dónde: /admin/usuarios, computadora (EN), admin. Pasos: 1 buscar «Lucía» Enter 2 buscar «Héctor» Enter 3 Atrás del navegador. Se ve: lista de Lucía (URL ?q=Lucía) con «Héctor» escrito en la caja. Debería: la caja igual a la búsqueda que se muestra.Código probable: apps/web/app/admin (lista de usuarios: estado local de la caja no sigue a ?q=). Repetido: con «5556603»/«zzzzqq» y con Lucía/Héctor.

**Comprobación:** Comprobado en admin/Usuarios.tsx:37: la caja guarda la primera búsqueda y no se renueva.

### ADM-15 · Evento de varios días sin aforo por día (0 = sin límite): la ficha del admin dice «Aforo del día · quedan 0 · AGOTADO · 0 / 0» con la venta abierta · se nota

Dónde: /admin/eventos/18, computadora, ES, admin. Pasos: 1 crear evento «Varios días» con boletos y dejar «Aforo por día» en «Sin límite» 2 aprobarlo 3 abrir su ficha, cualquier día. Se ve: CUPOS «Aforo del día · quedan 0 · AGOTADO · 0 / 0» (+ «Ajustar cupo») y los boletos a la venta. Debería verse: «Sin límite» (como en el panel; regla del editor «0 = sin límite»). Código: apps/web/lib/evt-admin.ts:54 (fila 'dia' con capacity 0 pasa tal cual) y el componente de cupos. Repetido: jue 31 y vie 1, y tras recargar.

**Comprobación:** Comprobado: evt-admin.ts:54 pasa el aforo tal cual, y la base define 0 como «sin límite».

### ADM-16 · Tras pedir una FUSIÓN, la ficha del usuario dice «Pedido de borrado en Cambios sensibles (#CS-101)» · se nota

Dónde: /admin/usuarios/{id} de la cuenta que se va, computadora, ES, 5705550199. Pasos: Privacidad › Fusionar con otra cuenta › teléfono + motivo › Enviar. Se ve arriba: «Pedido de borrado en Cambios sensibles (#CS-101): lo aplica otra persona del equipo.» Debería verse: «Pedido de fusión…» (un equipo puede creer que se va a borrar la cuenta, o rechazar la fusión). Código: apps/web/app/admin/U360.tsx:128-134 (la nota dice «borrado» para cualquier cambio sensible pendiente). Repetido: al enviar y al volver a abrir la ficha.

**Comprobación:** Comprobado en U360.tsx:132-135: el texto dice «borrado» para cualquier cambio pendiente.

### ADM-17 · Fusionar cuentas: los boletos pagados de un evento FUTURO se quedan en la cuenta que ya no puede entrar; la persona ve el cobro y la orden «¡Listo, vas!» sin boleto («0/0») · frena abrir

Dónde: fusión 5705550610 → 5705550611 (#CS-101; pide Ana, aplica un segundo Admin dado de alta por Sistema › Equipo). Pasos: 1 cuenta vieja compra «Vie 1 ene» ($10, B-9419) 2 pedir y aplicar la fusión 3 entrar con la cuenta que queda. Se ve: Mi cuenta › Pagos «Cobrado B-9419 −$10»; Boletos no lo trae; /eventos/orden/B-9419 dice «¡Listo, vas!», «MUÉSTRALO EN LA PUERTA 0/0», sin QR, y aun ofrece cancelar/cambiar. La vieja quedó sin teléfono y con la sesión cerrada: nadie puede abrir ese QR. La tarjeta guardada (4242, activa) y el RSVP (sigue ocupando lugar) también se quedan. Se movieron bien: orden y cobro, guardado, publicación. Debería verse: los boletos vivos pasan con su orden (o la fusión se frena mientras los haya). Nota: docs/ayuda/admin-privacidad.md:34 dice que boletos/monedas quedan en la fusionada: es lo escrito, pero deja a la persona sin lo que pagó; no hay decisión en DECISIONES que lo pida. Código: apps/web/lib/datos/fusionar.ts (tickets no se mueven) y Orden.tsx (0 boletos propios no se trata). Repetido: orden abierta dos veces (directa y desde Pagos) + SQL (tickets.holder_user_id = cuenta fusionada).

**Comprobación:** Comprobado: fusionar.ts mueve la orden y no los boletos, y docs/ayuda/admin-privacidad.md lo describe así («boletos… queda en la fusionada»). No hay una decisión que lo pida en DECISIONES. Falta decidir: pasar los boletos vivos con su orden, o frenar la fusión mientras los haya.

### ADM-18 · Quien aprueba la fusión no ve a qué cuenta va (dos «Vecino Prueba», sin teléfono ni enlace) ni qué se queda atrás · se nota

Dónde: /admin/colas?cola=cambio&caso=53, computadora y teléfono, ES, segundo admin. Se ve: «AFECTA A: Esta cuenta pasa a la de Vecino Prueba» (la de origen también se llama «Vecino Prueba»); la confirmación dice solo «Todo lo que se mueve pasa a la otra cuenta y esta ya no entra»; no lista boletos vivos, monedas ni tarjetas que se quedan. Es irreversible. Debería verse: teléfono/ciudad/alta y enlace de las dos cuentas, y el resumen «se mueve / se queda». Repetido: dos admins, dos cargas. Código: apps/web/lib/admin-colas.ts (ficha del cambio «fusion»).

**Comprobación:** Solo visto en pantalla.

### ADM-19 · Conciliación: un día SIN CORRER dice «Este día todavía no se concilió» y debajo «Stripe y nuestro libro dicen lo mismo.» · se nota

Dónde: /admin/planes?tab=ing, computadora, ES (admin 0199). Pasos: 1. CONCILIACIÓN DIARIA. 2. Tocar «sáb, 19 de dic» (o «vie, 18 de dic»), que dice SIN CORRER. Se ve: título «Este día todavía no se concilió» con el texto «Stripe y nuestro libro dicen lo mismo.» (nunca se compararon). Debería verse: que no se ha comparado / que se puede conciliar; no afirmar que cuadra (es el guardián del dinero). Código: apps/web/app/admin/Planes.tsx:93 (el `s` solo distingue «fallo»). Repetido: 19 dic y, tras recargar, 18 dic.

**Comprobación:** Comprobado en admin/Planes.tsx:93: el texto solo cambia cuando la corrida falló.

### ADM-30 · Con el Super Admin en inglés, el horario y el plazo de Soporte salen en español («lunes a viernes, de 9 AM a 6 PM», «Due mañana antes de las 4:21 PM») · se nota

Dónde: /admin/soporte y ficha de un caso, computadora, EN, admin. Pasos: 1 navegador en EN 2 Soporte 3 abrir un caso nuevo. Se ve: «Deadline: team hours (lunes a viernes, de 9 AM a 6 PM).» y en la ficha DEADLINE «Due mañana antes de las 4:21 PM». Debería verse: «Monday to Friday…», «Due tomorrow before…». Código: apps/web/app/admin/soporte/page.tsx:29 (horarioEquipo(h, true) fijo en español) y el plazoDicho del mismo archivo. Repetido: lista (dos cargas) y ficha TK-5213. No está en ingles.md.

**Comprobación:** Comprobado en soporte/page.tsx:29: el horario se pide siempre en español.

### ADM-31 · «Nuevo sinónimo»: lo que hay que escribir va en el único campo, rotulado «MOTIVO» («Queda en la auditoría con tu nombre») · se nota

Dónde: /admin/catalogo?tab=syn › Agregar sinónimo, computadora, EN (igual ES por código), admin. Se ve: título «New synonym», instrucción «Write: word → synonym1, synonym2» y un solo campo «REASON» con texto fantasma «It stays in the audit log under your name.»; el motivo que queda en la auditoría es fijo «Agregado desde Catálogo» (también en inglés). Debería verse: campo «SINÓNIMO» (palabra → sinónimos) y, si se pide, el motivo aparte (como «Agregar subcategoría»). Código: apps/web/app/admin/Catalogo.tsx:347 (nota:"interna" reutiliza el campo de motivo) y acciones-catalogo.ts:354 (reason fijo). Repetido: dos aperturas de la hoja, una palabra creada y luego apagada.

**Comprobación:** Visto en pantalla; el código citado reutiliza el campo del motivo.

### ADM-32 · Campaña con una fecha que no existe («2026-02-30 10:00», «2026-13-45 99:00») tumba el Super Admin: «Application error: a server-side exception» y se pierde todo lo escrito · se nota

Dónde: /admin/crecimiento?t=camp, computadora, EN, admin. Pasos: 1 llenar nombre, títulos y textos 2 WHEN «2026-02-30 10:00» 3 Schedule › motivo › Schedule. Se ve: pantalla en blanco con «Application error… Digest», HTTP 500; no se crea nada. Debería verse: «Esa fecha no existe» en el formulario (el campo es de texto libre; lo demás sí da mensaje: enlace externo, formato). Código: apps/web/lib/crecimiento/campanas.ts:76-83 (solo revisa el patrón y la base hace $2::timestamp sin atrapar). Repetido: 13-45 y 02-30, dos cargas. Misma clase en Destacados › Pin an event: FROM «2026-12-32» → misma pantalla de error (lib/crecimiento/destacados.ts).

**Comprobación:** Comprobado en campanas.ts:76-83: solo mira la forma de la fecha, y la base falla al convertirla. En Destacados, visto en pantalla en dos recorridos distintos.

### ADM-33 · La fecha de apertura de la landing acepta fechas pasadas o que no existen y las publica: «Opens on January 1, 2020»; con 2027-02-30 la landing dice «March 2» y el admin «2027-02-30» · se nota

Dónde: /admin/crecimiento?t=lista → /acceso (público), computadora admin EN y teléfono público EN, admin. Pasos: 1 escribir 2020-01-01 (o 2027-02-30) 2 Show the date › motivo › Save 3 abrir /acceso. Se ve: «OPENS ON JANUARY 1, 2020»; con 02-30, «OPENS ON MARCH 2, 2027» y en el admin «Opens on 2027-02-30». Debería verse: rechazar fecha pasada o inexistente y enseñar en la hoja cómo quedará antes de publicar. Código: apps/web/lib/crecimiento/lista.ts (guardar fecha: solo patrón). Repetido: 02-30 dos veces y una fecha pasada. La fecha quedó OCULTA como estaba.

**Comprobación:** Visto en pantalla dos veces con fecha inexistente y una con fecha pasada.

### ADM-34 · Crecimiento: «Atrás» desde la confirmación (o cuando el servidor la rechaza) borra todo el formulario · se nota

Dónde: /admin/crecimiento?t=camp (igual enlaces y promotores por código), computadora, EN, admin. Pasos: 1 llenar la campaña (quién, nombre, dos títulos, dos textos, hora) 2 Schedule › motivo › Schedule con algo mal (p. ej. enlace «https://…»: «The link is a To'Latino path…») 3 Back para corregir. Se ve: los 7 campos vacíos y el público vuelto a «Neighbors» (3 personas). Debería verse: el formulario como estaba (la macro de Soporte sí lo conserva). Código: apps/web/app/admin/Crecimiento.tsx:57-59 (`if (conf) return …` desmonta Campanas/Enlaces y su estado local). Repetido: dos veces (enlace externo y fecha mal) y en Featured › Pin an event (las fechas vuelven a las de fábrica). La confirmación tampoco resume a quién, cuándo ni el texto que se va a mandar.

**Comprobación:** Visto en pantalla dos veces.

### ADM-35 · Super Admin en inglés: listas enteras en español (categorías del Catálogo, descripciones de Comisiones/Impuestos/Flags, matriz de permisos y roles) · se nota

Dónde: computadora, EN, admin. Lista por sección: Catalog › Categories: los 17 nombres y sus líneas fijas («Comida y Bebidas», «Servicios del Hogar»…), aunque la ficha sí dice «Shops & Stores»; Businesses: etiquetas de categoría como «Servicios del Hogar · No owner on To’Latino»; Plans › Fees: «Comisión inicial (Super Admin › Planes)», «Fase 4 · planes recurrentes»; Plans › Taxes: «Tasa general del estado… Por confirmar con el contador»; System › Flags: descripciones («Apps · las cuentas de revisión…», «El Compa · app y web»); System › Team: roles «CIUDAD MANAGER», «SOPORTE», «FINANZAS» y en la matriz «VER/EDITAR/APROBAR», «Inicio, Colas, Usuarios…»; System › Settings: «…“The team is available lunes a viernes, de 9 AM a 6 PM”» (ver ADM-30). Código: apps/web/app/admin/Catalogo.tsx:37 (la lista solo recibe `es` y `line` en español); el resto son textos de la base sin inglés. Repetido: dos cargas de cada una. (No incluye lo ya en ING-1/ING-2/ADM-13 ni nombres/textos que escribió la gente.) También: Growth › Promoters «1 businesses brought».

**Comprobación:** Solo visto en pantalla.

### ADM-36 · Comisiones muestra claves internas como título: «evp», «insc», «noche» · se nota

Dónde: /admin/planes?tab=fees, computadora, ES y EN, admin. Pasos: 1 Planes › Comisiones. Se ve: tres tarjetas tituladas «evp», «insc» y «noche» (8 %, 8 %, 5 % + $1) con «Schedule change»: es donde se cambia dinero. Debería verse: «Evento privado», «Inscripciones», «Mesas de noche». Código: apps/web/app/admin/Planes.tsx:41 (KIND no trae evp, insc ni noche). Repetido: en inglés y en español.

**Comprobación:** Comprobado en Planes.tsx:41: esas tres claves no tienen nombre.

### ADM-37 · Ajustar puntos a alguien sin ciudad solo dice «It could not be adjusted.» (con monedas sí dice «La persona no tiene ciudad») · menor

Dónde: /admin/usuarios/{id} › Community › Points and coins › Adjust points, computadora, EN, admin; cuenta nueva sin ciudad. Pasos: Add › 20 › motivo › Apply. Se ve: «It could not be adjusted.» sin decir por qué. Debería verse: «La persona no tiene ciudad». Código: apps/web/app/admin/acciones-gam.ts:171 (falta el caso /ciudad/ que sí tiene la línea 247). Repetido: dos intentos (50 y 20 puntos).

**Comprobación:** Comprobado en acciones-gam.ts:172: el caso «sin ciudad» cae en el mensaje general.

### ADM-20 · Un cambio sensible pedido por error no se puede retirar: quien lo pidió no tiene «Retirar» ni «Rechazar», ni tomando el caso · menor

Dónde: /admin/negocios/barberia-4022 → Colas › Cambios sensibles, computadora, ES, admin. Pasos: 1 «Transferir dueño» (CS-102) 2 «Cambiar categoría» 3 Ver en Colas, «Tomar». Se ve: «Lo pediste tú: lo aplica otra persona del equipo» y solo «Asignar a otra persona»; el botón del 360 desaparece, así que un teléfono mal escrito no se corrige. Con un equipo de una persona queda para siempre. Debería verse: «Retirar mi pedido». Código probable: apps/web/app/admin/Colas.tsx:287,313 (acts vacío con c.mio), acciones-colas.ts:573. Repetido: con los dos tipos de pedido. No probé el rechazo por otra persona.

**Comprobación:** Visto en pantalla con dos tipos de pedido; acciones-colas.ts:573 solo deja aplicarlo a otra persona.

### ADM-40 · Una comisión programada mal (por tipo) no se puede anular: la corrección entra 30 días DESPUÉS y la mala rige entretanto · se nota

Dónde: /admin/planes?tab=fees, computadora, ES, admin. Pasos: 1. «Programar cambio» en Rentas (probado con la misma tasa, 6 %, para no alterar nada). 2. Mirar la fila PROGRAMADO. Se ve: la fila programada no tiene ningún botón (ni Anular ni Retirar), y «Programar cambio» siempre cuenta 30 días desde hoy. Si hoy se programa 30 % por error y se corrige en 10 días, el 30 % se cobra desde el día 30 hasta el 40. Los negocios ya reciben además el aviso de la tasa mala. Debería verse: anular lo programado con motivo, como en Márgenes (docs/DECISIONES: «se anula primero»). Código: apps/web/app/admin/Planes.tsx:177 y acciones-planes.ts:65-84 (no hay acción de anular), lib/cobros.ts:18. Repetido: fila sin botones tras programar y tras recargar; confirmado en el código. Quedó en la base: fee_rules id 14 (renta 6 %, = vigente, desde 22 ene 2027): sin efecto.

**Comprobación:** Visto en pantalla dos veces; la acción de anular no la busqué en todo el código.

### ADM-41 · Costo en monedas de un cupón: «90.5» se guarda como 905 y «-100» como 100, sin aviso · menor

Dónde: /admin/gamificacion?tab=cup, «Aprobar» y «Cambiar costo», computadora, ES. Pasos: 1. Cambiar costo de un cupón. 2. Escribir 90.5 → Guardar. Se ve: queda en 905 (los vecinos pagan 10 veces más). Al aprobar, «100.5» (el campo de 4 letras lo corta) pasó como 100; el servidor quita todo lo que no sea dígito (un «-100» daría 100). Debería verse: «solo números enteros», como en Comisiones (misma clase que ADM-10). Código: apps/web/app/admin/acciones-gam.ts:262 (costoOk). Repetido: al aprobar (100.5→100) y al cambiar costo (90.5→905).

**Comprobación:** Comprobado en acciones-gam.ts:262: se quita todo lo que no sea dígito.

### ADM-43 · Regla de apertura de una ciudad: «-5» queda 5 y «1.5» queda 15, y la confirmación no dice qué se va a guardar · menor

Dónde: /admin/ciudades/scr › REGLA DE APERTURA › Cambiar, computadora, ES. Pasos: 1. Negocios listos «-5», lista de espera «1.5», Comida vacío. 2. Guardar la regla → motivo → Guardar. Se ve: los campos quitan el signo y el punto al teclear; la hoja solo dice «Cambiar la regla de apertura»; quedó «0 / 5» negocios y «20 %» (lista 15). Debería verse: rechazar, o mostrar antes/después en la confirmación (misma clase que ADM-10). Código probable: apps/web/app/admin/ciudades (campos) y lib/ciudades/apertura.ts:341. Repetido: el recorte al teclear se vio al escribir y en la cifra guardada. Se devolvió a 30/300/1.

**Comprobación:** Visto en pantalla una vez, al escribir y en lo guardado.

### ADM-50 · Patrocinio: tras un rechazo, cambiar a una tarjeta BUENA sigue diciendo «Tu banco la rechazó» hasta salir de la pantalla · frena abrir

Dónde: /panel/{negocio}/cobros/patrocinio › Revisar y pagar, teléfono, ES, dueño. Pasos: 1. Continuar · $15. 2. Cambiar › tarjeta 4000…0002 › Pagar → «Tu banco la rechazó. Prueba con otra tarjeta.» 3. Cambiar › 4242 › Pagar. Se ve: con la 4242 responde otra vez «Tu banco la rechazó» (el aviso dura poco y abajo; la persona cree que sus dos tarjetas fallan). Recargar o volver a «Continuar» y pagar con la misma 4242 sí pasa. Debería verse: la segunda tarjeta se cobra (la app misma pide probar con otra). Código probable: apps/web/app/panel/Patrocinio.tsx:197-230 (patClave se crea en «Continuar» y no se renueva tras un rechazo ni al cambiar de tarjeta) + apps/web/lib/patrocinio.ts comprarPatrocinio (idem = pat-negocio-{negocio}-{clave}: Stripe devuelve el mismo resultado para la misma llave). Revisar PatrocinioEvento.tsx (mismo patrón, no probado). Repetido: dos veces desde cero (misma clave en las dos llamadas, respuesta «rechazada» con pm …4242); con clave nueva la 4242 pasó.

**Comprobación:** Comprobado: la llave se crea al tocar «Continuar» (Patrocinio.tsx) y el cobro se identifica con ella (patrocinio.ts:646), así que un rechazo se repite aunque cambie la tarjeta.
- **También en el patrocinio de eventos** (visto dos veces desde cero, 23 dic): tras la tarjeta rechazada, la 4242 recibe la misma respuesta con la misma clave (`PatrocinioEvento.tsx`, `lib/patrocinio-evento.ts:160`). Lo arregla Alta.

## Buscador, inglés y Centro de ayuda

Comprobados sobre lo servido y en el código por quien los encontró; falta la segunda mirada de otro modelo.

### BUS-1 · Buscar «vacantes» (ES) o «jobs» (EN) dice «No encontramos…» y justo debajo enseña las vacantes · se nota

/buscar?q=vacantes y /buscar?q=jobs, sin sesión, ES y EN. Se ve «No encontramos «vacantes» en Hazleton… Revisa cómo lo escribiste» + «Avísame cuando haya», y debajo «Empleos · 3 VACANTES». «trabajo», «empleo» y «job» sí van bien. Debería: con empleos encontrados, no decir que no hay nada. Código: apps/web/app/(app)/buscar/ y apps/web/lib/buscar.ts (el vacío solo mira negocios, platos y eventos). Repetido dos veces por consulta.

### BUS-2 · Buscar «ebt» dice que no hay ninguno, y 16 mercados de Hazleton lo tienen puesto · se nota

/buscar?q=ebt, ES. «No encontramos «ebt» en Hazleton». La base tiene 16 mercados activos con el filtro «ebt» marcado (businesses.filter_values); «medicaid», que también es un filtro, sí encuentra 27. Código: el documento de búsqueda (search_doc) no lleva EBT y no hay sinónimo. Se arregla con el documento o con un sinónimo de tipo filtro.

### BUS-3 · «church» trae 86 negocios: control de plagas, gomeras y salones, porque están en Church St · se nota

/buscar?q=church, ES y EN. Las iglesias salen primero, pero dice «86 BUSINESSES» y de la página 3 en adelante son negocios con la dirección N/S Church St (Keratina Express, Gomera La 22, Plagas Fuera). Le pasa a cualquier palabra que sea nombre de calle. Código: apps/web/lib/buscar.ts y el search_doc, que incluye la dirección con el mismo derecho que el nombre.

### ING-1 · El Buscador del Super Admin sale entero en español con la app en inglés · se nota

/admin/buscar (⌘K). Títulos, caja, vacío y grupos literales. Código: apps/web/app/admin/Buscar.tsx:25-30 (sin E2). No está en L1958, que habla de lib.

### ING-2 · Eventos › Puerta del Super Admin mezcla español e inglés · se nota

/admin/eventos/puerta y su detalle: «Ninguna puerta abierta ahora», KPIs, tablas, etiquetas ABIERTA/CERRADA. Código: apps/web/app/admin/PuertaAdmin.tsx:25-49.

### ING-3 · Colas de Eventos: «Evento · … · nuevo · nada se publica antes» en español · menor

/admin/colas (12 de las filas). Código: apps/web/lib/admin-colas.ts:171. Cae en la familia de L1958.

### ING-4 · El título de la pestaña del navegador sale en español con la app en inglés · menor

Casi todas las pantallas de cliente: «Mi cuenta · To'Latino», «Tu cita…», «Publica tu negocio…». Código: metadata fija en ~118 page.tsx; usar generateMetadata con idioma(), como ya hacen 20.

### AYU-1 · El Centro de ayuda público enseña notas internas a los vecinos · se nota

El detalle lo tiene la sesión Catálogo. Debería: texto para personas; lo del equipo, en artículos con audiencia de equipo.

## Sin señal, tarjetas con cobros futuros y portada

### POR-1 · Sin señal, borrar dirección, quitar seguro y enviar mensaje al negocio tumban la página («Application error: a client-side exception…», en inglés) y se pierde lo escrito · frena abrir

Dónde: cliente, teléfono, ES, vecino de prueba 5705558711. Pasos: abrir la pantalla, escribir, cortar la red, tocar el botón. Misma causa que ADM-6 (la acción sin catch y no hay ningún error.tsx/global-error.tsx en apps/web/app).
SE CAEN (2 veces cada una): 
- Mensaje al negocio /cuenta/mensajes/sabor-dominicano «Enviar»: se pierde el mensaje. Chat.tsx:64.
- Quitar seguro /cuenta/seguros «Quitar»: pantalla caída. Seguros.tsx (onYes sin catch).
- Borrar dirección /cuenta/direcciones/{id} «Borrar»: pantalla caída. Editor.tsx:39.
NO SE CAEN:
- Guardar dirección (Editor.tsx:31), guardar seguro, guardar vehículo: avisan «No se pudo guardar. Revisa tu conexión.» y conservan lo escrito.
- Quitar vehículo: avisa «No se pudo quitar. Recarga la página.» (recargar sin red no ayuda).
- Guardar millaje: no se cae y conserva el número, pero dice «Revisa el millaje.» (culpa al dato; es la red). Vehiculos.tsx:47.
- Panel: marcar feriado y contestar mensaje: «Sin conexión. No se guardó nada: lo que escribiste sigue aquí.» (bien).
- Puerta: entrar al equipo con código: «No se pudo. Revisa tu señal.», conserva el código (bien).
- Repartidor: «Desconectarme»: «No se pudo. Revisa tu señal.» (bien).
Debería verse: el mismo aviso que ya usa el panel, con lo escrito en su sitio; y un error.tsx en español/inglés como red de seguridad. Repetido: las tres caídas, dos veces cada una desde cero.
Código probable además (mismo patrón, no probado): cuenta/direcciones/Direcciones.tsx y mandao/Mandao.tsx (varias de sus 13 acciones sin catch).

**Comprobación:** Comprobado en código el mensaje (Chat.tsx:64) y borrar dirección (Editor.tsx:39): sin atrapar el error. Quitar seguro, visto en pantalla. Es la misma clase que ADM-6.

### POR-2 · Quitar la tarjeta de la que depende un plan del hogar o una renta apartada no avisa nada; la app la sigue mostrando como la que va a cobrar y la cobra igual · frena abrir

Dónde: /cuenta/pagos, /plan/PL-6100, /renta/T-8100, teléfono, ES, vecino 5705558711, negocio hermanos-diaz (5705550233). Pasos: 1 empezar el plan «Mantenimiento de la casa» ($149/mes) con Visa 4242 2 apartar «Culebra de drenaje» con la misma 3 Mi cuenta › Pagos › Quitar (la hoja dice «Deja de salir al pagar. Lo que ya pagaste con ella no cambia») 4 llega el día del cobro (adelanté por SQL next_charge_on/next_visit_on de MI plan y corrí el barrido) 5 el negocio toca «La recogió». Se ve: ningún aviso al quitar; el plan sigue diciendo «$149 cada mes en tu VISA ·· 4242» y la renta «TARJETA VISA ·· 4242»; se cobraron $149 (plan) y $25 + $50 retenidos (renta) a la tarjeta en estado «removed», sin avisar de eso a nadie. Debería verse: al quitar, decir qué cobros dependen de ella y pedir otra (como ya hace con Pro, pago/acciones.ts:49-57), o al menos no cobrarla y avisar a las dos partes. OJO: medido con el simulador; con Stripe la tarjeta se desliga (detach) y lo esperable es que el cobro falle y la app diga «tu banco rechazó el cobro» (plan en pausa al tercero; renta sin poder entregarse en el mostrador). No verificado con Stripe. Código: apps/web/app/(app)/pago/acciones.ts:49-62 (solo mira subscriptions); apps/web/lib/planes.ts:~345-360 (cobra s.payment_method sin mirar payment_methods.status); apps/web/lib/rentas.ts (igual). El patrocinio sí lo mira (lib/patrocinio.ts:981-991, «la tarjeta ya no está guardada»). Repetido: dos cobros distintos (plan y renta).

**Comprobación:** Comprobado en código: `quitarTarjeta` solo mira las suscripciones de Pro; planes.ts:342 y cobro-fuera.ts:226-234 cobran la tarjeta anotada en el plan sin mirar si sigue guardada. En la captura, el plan sigue diciendo «$149 cada mes en tu VISA ·· 4242». Con Stripe de verdad no está probado: allí lo esperable es que el cobro falle, y nadie avisó antes.

### POR-3 · Buscar una palabra larga sin resultados desborda la pantalla y corta el título · menor

Dónde: /buscar?q=supercalifragilisticoespialidosobarberiaquisqueya, teléfono (484 px en 390) y computadora (100 letras: 1604 en 1280), ES, sin sesión. Se ve: el «No encontramos «…»» se sale por los dos lados. Debería: partir la palabra o recortarla con puntos. Código probable: título del estado vacío en apps/web/app/(app)/buscar/ (falta overflow-wrap:anywhere). Repetido: dos palabras distintas, teléfono y computadora.

**Comprobación:** Solo visto en pantalla.

**Amplía lo ya anotado, en las apelaciones de eventos:**
- TAR-3 pasa también al organizador: tras levantar su bloqueo, el aviso lleva a «No encontramos este aviso».
- ADM-4 pasa también con organizadores: «Permitir publicar» levanta el bloqueo y deja la apelación abierta (evt-revision.ts:125 no la toca). Visto una vez y comprobado en el código.
- Con la apelación ya enviada, el panel del organizador seguía mostrando «Apelar». Visto una sola vez, sin comprobar.

### POR-4 · «Guardar» un negocio sin sesión: pide entrar, vuelve a la ficha y NO queda guardado (sin aviso) · se nota

Dónde: /n/barberia-el-primo, teléfono, ES, sin sesión → 5705550614. Pasos: tocar el corazón «Guardar» › entrar con el código (cuenta nueva y, la 2.ª vez, ya existente). Se ve: vuelve a /n/barberia-el-primo con el corazón vacío; favorites = 0. Debería verse: guardado al volver (Yelp y DoorDash completan la acción tras el login). Código probable: el botón manda a /entrar?volver=/n/… sin llevar la acción pendiente (ficha del negocio). Repetido: dos veces desde sin sesión.

**Comprobación:** Visto dos veces en pantalla; el código no se siguió.

## Licencias, cobros y viajes

### POR-5 · Seguridad · S-58

### POR-7 · Un negocio que no es de Comida (ni organiza eventos) NO puede conectar su cuenta de cobro: la pestaña «Cobros con tarjeta» está muerta · frena abrir

Dónde: /panel/{id}/cobros, teléfono (barberia-0727, 5705550727) y computadora (guarderia-revisora, 5705550771), ES. Pasos: 1. Cobros y plan. 2. Tocar «Cobros con tarjeta» (o abrir /panel/{id}/cobros directo). Se ve: se queda/regresa a «Tu plan»; nunca aparece «Cobra con tarjeta en la app» ni el botón para conectar el banco. Con eso no se puede activar depósito de citas (POR-6), y el aviso de evento privado «conecta Cobros con tarjeta» (EventoPrivado.tsx:61) manda al mismo callejón (no probado). Debería verse: la pantalla para conectar Stripe en toda categoría que cobra en la app (citas, visitas, noches, fiestas, inscripciones; panel-cobros.md: «citas, boletos, inscripciones, noches, planes, rentas»).  Código: apps/web/app/panel/[id]/[[...r]]/page.tsx:144-145 (`ruta.sub = "plan"` salvo NEG-FOOD u organizador). Repetido: dos negocios de categorías distintas, tocando la pestaña y por dirección directa. Los negocios de ejemplo no lo muestran si ya nacen con cuenta.

**Comprobación:** Comprobado en panel/[id]/[[...r]]/page.tsx:144-145: manda a «Tu plan» a todo lo que no sea Comida ni organice eventos.

### POR-6 · Sin Cobros activados, el panel deja poner depósito y dice «Así lo ve el cliente: … Depósito $5», pero la página dice «DEPÓSITO · No pide» · se nota

Dónde: /panel/barberia-0727/vendes/citas y /n/barberia-0727, teléfono, ES, negocio recién publicado (5705550727) sin cuenta de cobro. Pasos: 1. Lo que vendes › Citas › Depósito $5 (se guarda). 2. Abrir la página como vecino. Se ve: el panel promete «se retiene al enviar la solicitud» y «Así lo ve el cliente: … Depósito $5», sin ningún aviso; al vecino no se le pide nada. El dueño cree que está protegido contra quien no llega. Debería verse: «Activa Cobros para que el depósito se pida» (con botón) y el resumen diciendo lo que de verdad ve el cliente. Código: apps/web/lib/citas.ts:121 (`dep: cuenta ? dep : 0`) contra la pantalla de reglas de Citas, que no mira la cuenta. Repetido: recargando las dos pantallas.

**Comprobación:** Visto en pantalla. El código citado apaga el depósito si no hay cuenta de cobro. Va con POR-7.

### POR-8 · «No llegó» en una cita: al cliente no le llega aviso y ve «Cita terminada · El depósito de $5 se descontó del total» + «¿Cómo te quedó?» (reseña verificada) · frena abrir

Dónde: /cita/C-4838 (teléfono y computadora, ES, vecino 5705550155); negocio barberia-0727. Pasos: 1. Cita con depósito $5, el negocio confirma (se cobran $5). 2. Pasada la hora (adelanté scheduled_at de MI cita con SQL; a la barbería de prueba le puse una cuenta simulada en stripe_accounts porque no hay forma de conectarla, ver POR-7). 3. El negocio toca «No llegó». Se ve: el negocio: «No llegó · el depósito de $5 se queda». El cliente: «Cita terminada … El depósito de $5 se descontó del total», «DINERO · Depósito pagado · se descuenta del total», «en el local … Desde $15», «¿Cómo te quedó? … reseña verificada», y la historia «Tu cita HOY 3:16 PM» como hecha. Ningún aviso (notifications: solo cita_ok_dep). Debería verse: «No llegaste · el depósito se quedó con el negocio», con Ayuda para reclamar, sin pedir reseña verificada ni cobro en el local; y un aviso. (Las visitas a domicilio sí tienen ese estado: «No había nadie».)  Código: apps/web/app/(app)/cita/[num]/Estado.tsx:124 (el estado de plantón solo existe para `aDom`); apps/web/lib/citas-flujo.ts:425-427 (no manda aviso). Repetido: teléfono desde el aviso y computadora en sesión nueva.

**Comprobación:** Comprobado: citas-flujo.ts:425-428 no manda aviso en ese paso, y Estado.tsx:124 solo tiene la pantalla de «No había nadie» para las visitas a domicilio.

### POR-10 · «No llegó» en las demás categorías: nunca avisa al cliente, y en la cita de salud le dice «Cita terminada · Pagaste en la consulta» y le pide reseña verificada · frena abrir

Dónde: /cita, /vis, /noche (teléfono, ES), vecino nuevo 5705554001. Amplía POR-8 (barbería). Pasos: reservar, el negocio confirma, pasa la hora (adelanté por SQL solo mis reservas) y toca «No llegó / No vino / No llegaron».

| Categoría | Qué ve el cliente | Aviso | Reseña verificada | Depósito |
|---|---|---|---|---|
| Salud (C-4844 y repetición) | «Cita terminada · Pagaste en la consulta» (falso: no fue) | ninguno | SÍ, «¿Cómo te quedó?» | sin depósito |
| Prueba de manejo (D-8103) | «NO FUISTE · marcó que no fuiste · No hay multa» (bien) | ninguno | no | no hay |
| Visita de inmueble (D-8104) | igual, bien | ninguno | no | no hay |
| Noche (N-7107) | «NO LLEGASTE · El depósito de $50 se quedó con el local» (dice la verdad) | ninguno | no | se queda |
| Taller (cita en el local) | no existe «No llegó»: el panel solo ofrece «Recibí el carro» y el servidor rechaza «nollego» en auto | — | — | — |
| Renta | no existe «No la recogió»; solo «Cancelar el apartado» | — | — | — |

Debería verse: aviso en las cuatro (con cómo reclamar); en salud, «No asististe», sin «Pagaste» ni reseña. Código probable: apps/web/lib/citas-flujo.ts:420-428 (nollego sin `despues`), lib/visitas-inm.ts:437 (aviso solo en «paso»), lib/noche-reservas.ts:447-448 (sin aviso).

**Comprobación:** Visto en pantalla. En citas ya se comprobó que ese paso no manda aviso (POR-8); en noche tampoco sale en el código citado.

### CAT-24 · Seguridad · S-62

## Las demás categorías, en inglés y computadora (en curso)

### CAT-1 · En computadora, tocar un servicio de la lista no lo elige: solo se reservan los 2 de la tarjeta de la derecha · frena abrir

Dónde: /n/barberia-el-primo, computadora 1280, EN, vecino 5705550155. Pasos: 1) abrir la ficha; 2) en «Services» tocar «Fade» (o «Cut + beard», «Kids cut», «Classic shave»); 3) o tocar «See 6» en «Booking» y después el servicio. Se ve: la fila solo se rodea de negro; «Booking» sigue en «Choose a service», total «—» y «Continue» apagado. «See 6» solo baja a la misma lista: 4 de 6 servicios no se pueden reservar. Debería verse: el servicio tocado, elegido en la tarjeta. Captura: revision-capturas/cat-1.png. Código: apps/web/app/(app)/n/[id]/FichaNueva.tsx:321. Repetido: dos cargas desde cero.

**Comprobación:** Comprobado: captura, y `pick` (línea 321) llama siempre a `abrirReserva`, la hoja del teléfono; en computadora toca `elegirDesk({ svc: id })` (línea 158), como el botón del equipo en la 663. Solo probado en esta barbería; el código es común a las fichas con esa tarjeta de cita.

### CAT-2 · Si el negocio cancela mientras el cliente mira su cita, la pantalla sigue diciendo «Booking confirmed» y el aviso queda arriba, fuera de la vista · se nota

Dónde: /cita/C-4831, computadora, EN. Cliente 5705550155, dueño 5705550166 (Panel › Clients › la cita). Pasos: 1) cliente confirma cita y baja hasta «Cancel booking»; 2) cliente y dueño abren su confirmación de cancelar y aceptan a la vez (gana el negocio); 3) el cliente vuelve a tocar «Cancel booking» › «Yes, cancel». Se ve: la hoja se cierra y no pasa nada a la vista; sigue «Booking confirmed», con «Running late», «Change time» y «Cancel booking». El mensaje «This booking already changed. Refresh the screen.» está arriba del todo, fuera de la pantalla. Solo al recargar aparece «The business cancelled your booking» con el motivo. Debería verse: la pantalla se actualiza sola a cancelada (con el motivo) en vez de pedirle a la persona que recargue algo que no ve. Código probable: apps/web/lib/citas-negocio.ts:32 y lib/citas-flujo.ts:309 (mensaje YA); la pantalla de la cita no hace router.refresh() al recibirlo. Repetido: los dos intentos de cancelar (a la vez y después) dieron lo mismo.

También (fiestas, con dinero): el dueño cancela F-5101 («Yes, cancel and refund») mientras el cliente tiene abierta su confirmación; al aceptar, el cliente ve «This party already changed. Refresh the screen.» arriba (fuera de la vista) y la pantalla sigue en «DATE CONFIRMED · The date is yours · $500 CHARGED», cuando ya está cancelada y devuelta (operations: cancelled|business|refunded). Código probable: apps/web/app/(app)/fiesta/[num]/FiestaEstado.tsx (no refresca al recibir «ya cambió»).

**Comprobación:** Comprobado en Fiestas: FiestaEstado.tsx:34 solo enseña el mensaje, no refresca. En la cita se vio en pantalla; el código de esa parte no se siguió.

### CAT-3 · En el panel en inglés, el historial de la cita pone las fechas día/mes («4:45 PM · 23/12») · menor

Dónde: /panel/barberia-el-primo/clientes?det=cita:C-4831, computadora, EN, dueño 5705550166. Pasos: 1) abrir una cita en Clients; 2) mirar «History». Se ve: «Booking requested · 4:45 PM · 23/12», «Cancelled by the business… 23/12». Debería verse: «12/23» o «Dec 23» (el resto de la pantalla usa «Tomorrow Dec 24»). Código probable: apps/web/lib/citas-panel.ts:111,113,122 (to_char 'FMDD/FMMM' sin mirar el idioma). Repetido: antes y después de cancelar (recarga). También: en la misma lista se mezclan los dos formatos — «You proposed 12/24 at 10:30 AM» y debajo «4:47 PM · 23/12» (cita C-4833, clínica, dueño 5705550244).

**Comprobación:** Comprobado en citas-panel.ts:111, 113 y 122: día/mes fijo.

### CAT-4 · «Clients» del panel dice «No bookings yet» con una prueba de manejo pendiente · se nota

Dónde: /panel/autos-el-cibao/clientes, computadora, EN, dueño 5705550444. Pasos: 1) un vecino pide prueba de manejo (D-8101); 2) el dueño abre Clients. Se ve: «Every booking request, in one place. Each opens its detail.» y debajo «No bookings yet · When someone books from your page, it shows up here.» En «Today» la misma solicitud sale en «Awaiting you · 1» con «Confirm». Debería verse: la solicitud en Clients, o que Clients diga que las pruebas de manejo están en What you sell › Test drives (así lo dice docs/ayuda/panel-visitas.md) en vez de «en un solo lugar». Código probable: apps/web/lib/citas-panel.ts:56 (Clients solo cuenta kind='appointment'; la visita es kind='visit'). Repetido: dos cargas, antes y después de pasar por Today.

**Comprobación:** Visto en pantalla dos veces. La causa en el código no se siguió.

### CAT-5 · En inglés, «You asked to move it to sat 26 · 10:00 AM» (día en minúscula y sin mes) · menor

Dónde: /cita/C-4835?cambio=1, computadora, EN, cliente 5705550155 (taller). Pasos: 1) cita confirmada en el taller; 2) «Change time» › sábado › «Request the change». Se ve: «You asked to move it to sat 26 · 10:00 AM. This time stays yours until…». El panel dice «Sat Dec 26». Debería verse: «Sat, Dec 26». Código probable: apps/web/app/(app)/cita/[num]/ (frase «You asked to move it to», día corto en minúscula). Repetido: tras recargar la cita seguía igual hasta que el taller aceptó.

**Comprobación:** Solo visto en pantalla.

### CAT-6 · En «Today», «Awaiting you 0 · Nothing pending» con un apartado esperando respuesta justo debajo · menor

Dónde: /panel/boutique-yaritza/hoy, computadora, EN, dueño 5705550299. Pasos: 1) un vecino aparta una prenda (A-9501); 2) el dueño abre Today. Se ve: «AWAITING YOU 0», «Nothing pending · We alert you the moment something arrives», y debajo «HOLDS · 1 TO CONFIRM … CONFIRM STOCK» (vence en 20 h). En el supermercado un pedido pendiente sí cuenta («Awaiting you 1»). Debería verse: el apartado cuenta en «Awaiting you» y no dice «Nothing pending». Código probable: apps/web/app/panel (Hoy): el contador no suma kind='hold'. Repetido: al abrir Today y al abrir el detalle del apartado.

**Comprobación:** Solo visto en pantalla.

### CAT-7 · Pedido del mercado cancelado antes de aceptarse: los pasos salen como «Preparing ✓ Weighed ✓» · se nota

Dónde: /mercado/M-6101, computadora, EN y ES (mismo código), cliente 5705550155. Pasos: 1) pedir en el supermercado y enviar; 2) antes de que el mercado acepte, tocar «Cancel order» (cancela al primer toque, sin preguntar); 3) mirar el seguimiento. Se ve: «You cancelled your order» y al lado la línea de pasos con «Sent», «Preparing» y «Weighed» en verde. El mercado nunca aceptó ni pesó. En el panel, el mismo pedido cancelado dice «REAL TOTAL $26.89» sin haberse pesado. Debería verse: sin línea de pasos (como cuando cancela el mercado) o solo «Sent» › «Cancelled»; sin «real total». Y confirmar antes de cancelar, como en apartados y citas. Código probable: apps/web/app/(app)/mercado/[num]/MercadoEstado.tsx:87-89 (con status 'cancelled' cae en "done") y :195 (solo oculta los pasos si hay `cierre`). Repetido: justo al cancelar y tras recargar.

**Comprobación:** Comprobado: MercadoEstado.tsx:87-89 da por hechos los pasos si el pedido no está pendiente; :167 cancela al primer toque; panel/MercadoPanel.tsx:119 pone «REAL TOTAL» sin mirar si se pesó.

### CAT-8 · Abogados: la línea del servicio repite las etiquetas («% ONLY IF YOU WIN · OF WHAT YOU WIN · ONLY IF YOU WIN · IF NOT, $0») y el precio sale «33 %» · menor

Dónde: /n/ferreira-injury-law, computadora, EN. Pasos: abrir la ficha y mirar «Services». Se ve: «Car accident case · % ONLY IF YOU WIN · OF WHAT YOU WIN · ONLY IF YOU WIN · IF NOT, $0 · 33 %»; en la consulta, «CONSULTATION … FREE CONSULTATION». Debería verse: cada idea una vez («ONLY IF YOU WIN · IF NOT, $0») y «33%». Código probable: apps/web/app/(app)/n/[id]/Servicios.tsx (arma meta juntando tipo de precio y nota). Repetido: en el resumen y en la pestaña Services, dos cargas.

**Comprobación:** Solo visto en pantalla.

### CAT-9 · Seguridad · S-59

### CAT-10 · En el teléfono, «Atrás» en el paso 2 de «Request the date» (fiesta) sale del formulario y se pierde todo · se nota

Dónde: /n/salon-imperial/fiesta?s=654, teléfono, EN, vecino 5705550122. Pasos: 1) elegir evento e invitados › «Continue»; 2) en «2 / 3» elegir día y hora; 3) botón Atrás del teléfono/navegador. Se ve: no vuelve al paso 1: sale del formulario (a la pantalla anterior) y al regresar está en «1 / 3» vacío. Debería verse: Atrás vuelve al paso anterior con lo escrito (como la flecha de arriba). Código probable: apps/web/app/(app)/n/[id]/fiesta/ (el paso es estado local, sin historial). Repetido: dos veces (con y sin recargar la ficha antes).

**Comprobación:** Solo visto en pantalla, en fiesta y en mesa de noche.

### CAT-11 · «Add another address» en el envío de caja no regresa al formulario: «Back» va a Mi cuenta y se pierde todo lo escrito · se nota

Dónde: /n/envios-quisqueya-cargo/viaje?s=736, computadora, EN, vecino 5705550155. Pasos: 1) escribir los datos del destinatario; 2) «Add another address»; 3) guardar una dirección (o no); 4) «Back» en Addresses. Se ve: se llega a /cuenta/direcciones?volver=%2Fn%2F…%2Fviaje%3Fs%3D736, pero «Back» lleva a /cuenta. Volviendo al envío, el destinatario está vacío. Debería verse: regresar al envío con lo escrito (la pantalla misma dice «?volver= regresa a donde estaba»). Código probable: apps/web/app/(app)/cuenta/direcciones/page.tsx:22 y [id]/page.tsx:22: la expresión /^\/[a-z0-9/_-]*$/ rechaza el «?s=736» y deja volver=null. Mismo patrón en fiesta/Booking.tsx:176 (manda pathname+search). Repetido: dos veces (con y sin guardar dirección).

**Comprobación:** Visto en pantalla dos veces; la causa la cita quien lo encontró.

### CAT-12 · Envío de caja: en el panel «Another time» no hace nada (botón muerto) · se nota

Dónde: /panel/envios-quisqueya-cargo/hoy?det=viaje:V-9101, teléfono y computadora, EN (mismo código en ES), dueño 5705550333. Pasos: 1) un vecino manda una caja (V-9101); 2) el dueño abre la solicitud; 3) tocar «Another time». Se ve: nada: no salen horas, ni aviso, ni error. Solo quedan «Confirm» o «No room». Debería verse: elegir otra hora de recogida (docs/ayuda/enviar-una-caja-y-pedir-una-mudanza.md: «Caja: Confirmar · Otra hora · No hay cupo»). Código probable: apps/web/app/panel/ViajesPanel.tsx:123 pinta el botón para todo lo que no es «cotiza», pero las opciones solo salen con x.k === "priv" o "asiento"; falta "caja". Repetido: teléfono y computadora, cargas separadas.

**Comprobación:** Comprobado en ViajesPanel.tsx:123-126: el botón solo enseña opciones para el viaje privado y el asiento.

### CAT-13 · En el panel en inglés, las solicitudes de viaje salen con fecha día/mes («Fri 25/12») · menor

Dónde: /panel/envios-quisqueya-cargo/hoy (lista y detalle), EN, dueño 5705550333. Pasos: abrir Today con V-9101. Se ve: «V-9101 · Fri 25/12 · 5:00 AM» (la línea de tiempo de abajo sí dice «Dec 23»). Debería verse: «Fri Dec 25». Misma familia que CAT-3, otra pantalla. Código probable: la función dia(ymd, es) que usa apps/web/app/panel/ViajesPanel.tsx. Repetido: lista y detalle, teléfono y computadora.

**Comprobación:** Solo visto en pantalla.

### CAT-14 · La ficha de noche en inglés dice «Tomorrow thursday» y «1 reviews on To'Latino» · menor

Dónde: /n/la-terraza-night, teléfono, EN. Pasos: abrir la ficha. Se ve: la pestaña «Tomorrow thursday» (día en minúscula; la sección sí dice «Tomorrow Thursday») y en opiniones «1 reviews on To'Latino». Debería verse: «Tomorrow Thursday» y «1 review on To'Latino». Código probable: apps/web/app/(app)/n/[id]/Noche.tsx:65 (la pestaña pasa a minúsculas) y Resenas.tsx:325 (plural fijo; en ES «1 reseñas»). Repetido: dos cargas (antes y después de volver del formulario).

**Comprobación:** Comprobado en Resenas.tsx:325 (plural fijo). La pestaña, solo en pantalla.

### CAT-15 · «Awaiting you 0 · Nothing pending» con una inscripción esperando respuesta, y la fecha repetida «Starts Jan 10 · starts Jan 10» · menor

Dónde: /panel/ingles-para-todos/hoy, teléfono, EN, dueño 5705550377 (misma familia que CAT-6). Pasos: 1) un vecino pide inscripción (I-4101); 2) el dueño abre Today y el detalle. Se ve: «AWAITING YOU 0 · Nothing pending» y debajo «ENROLLMENTS AWAITING YOUR REPLY · 1» (vence en 24 h). En lista y detalle: «Starts Jan 10 · starts Jan 10». Debería verse: el contador en 1, y la fecha una vez. Código probable: contador de Hoy en apps/web/app/panel (no suma inscripciones); el renglón del grupo en el panel de inscripciones concatena el nombre del grupo («Starts Jan 10») y la fecha de inicio. Repetido: lista y detalle, dos cargas (también computadora al confirmar).

**Comprobación:** Solo visto en pantalla.

### CAT-16 · Seguridad · S-50

### CAT-17 · Renta: un apartado CANCELADO sin cobro sale en el panel como «RENT $89 · charged» · se nota

Dónde: /panel/renta-camionetas-hzl/hoy?det=renta:T-8101, computadora, EN (mismo código en ES: «cobrada»), dueño 5705550355. Pasos: 1) un vecino aparta la Cargo van (sin cobro); 2) el dueño toca «Cancel the hold» (o la cancela el vecino); 3) mirar el detalle. Se ve: «RENTAL · CANCELLED … RENT $89 · charged» y abajo «The hold was cancelled. Nothing was charged.» Además «DEPOSIT $300 · at pickup». Debería verse: «Not charged». El dueño puede creer que tiene $89 cobrados (o que debe devolverlos). Código probable: apps/web/app/panel/Rentas.tsx:45: todo estado distinto de «held» dice «cobrada». Repetido: justo al cancelar y con carga directa del detalle.

**Comprobación:** Comprobado en Rentas.tsx:45: todo lo que no está apartado dice «cobrada».

### CAT-18 · La pantalla de la renta llama «TOOL» a una camioneta · menor

Dónde: /renta/T-8101, teléfono, EN, 5705550155 (renta-camionetas-hzl). Se ve: «YOUR RENTAL · TOOL · Cargo van». Debería verse: «VEHICLE» o «ITEM».

**Comprobación:** Solo visto en pantalla.

### CAT-19 · Bautizo para un niño de 1 año: «Mateo · 1 yrs» y en el panel «1 years» · menor

Dónde: /n/parroquia-santa-maria/inscribirme?svc=869 (teléfono, resumen «3 / 3») y /panel/parroquia-santa-maria/hoy?det=insc:I-4103 (computadora), EN. Pasos: «Ask for a date» en Baptism › For my child › edad «1 year» › resumen; el dueño abre la solicitud. Se ve: «FOR Mateo · 1 yrs»; panel «AGE OR GRADE 1 years». Debería verse: «1 yr» / «1 year» (ES: «1 año»). Código probable: resumen de app/(app)/n/[id]/inscribirme y el detalle en app/panel/Inscripciones.tsx (plural fijo). Repetido: resumen y panel.

**Comprobación:** Solo visto en pantalla.

**Amplía lo ya anotado:**
- Añadido a CAT-10 (noche, teléfono, EN, 5705550299): mismo comportamiento en /n/la-terraza-night/noche (mesa VIP, «3 / 3»): Atrás sale a la ficha y Adelante vuelve a «1 / 3» vacío (ocasión, noche y hora perdidas).
- Nota a CAT-2 (no es nuevo) · La misma pantalla congelada pasa en la mesa de noche, con depósito /noche/N-7101, teléfono, EN, 5705550299: el local cancela y devuelve ($100) con el cliente en «Cancel the booking?»; al tocar «Yes, cancel» sale «This booking already changed. Refresh the screen.» y la pantalla sigue en «TABLE CONFIRMED · Door code 6842 · $100 CHARGED». Código probable: apps/web/app/(app)/noche/[num]/ (sin router.refresh()).
- Nota a CAT-2 (no es nuevo) · Igual en renta: /renta/T-8101 (teléfono) con «No longer needed?» abierto mientras el dueño cancela: al aceptar sale el aviso y la pantalla sigue en «ON HOLD · Pick it up tomorrow» hasta recargar.
- Añadido a CAT-8 (misma familia, /n/tecnofix-hazleton, EN): los servicios dicen «WALK-IN · WALK-IN» y «FLAT PRICE · 120 MIN · FLAT PRICE».
- Añadido a CAT-15: la parroquia igual («AWAITING YOU 0 · Nothing pending» con «ENROLLMENTS AWAITING YOUR REPLY · 1», y «Talk · Fri Jan 1 · starts Jan 1»).

### CAT-20 · Total por escrito: si la oficina manda una versión nueva mientras el cliente mira, sale «Review it» pero la pantalla sigue con el precio VIEJO y «Accept» falla una y otra vez · se nota

Dónde: /cita/C-4837 (tecnofix-hazleton), teléfono, EN (mismo código en ES), cliente 5705550433, dueño 5705550277. Pasos: 1) oficina manda el total ($69); 2) con la cita abierta en el cliente, la oficina manda otro ($150); 3) el cliente toca «Accept and hire». Se ve: «The office sent a new version of the total. Review it.» y debajo sigue «Your total: $69 · V1 · Accept and hire». Volver a tocar da lo mismo; solo al recargar aparece la versión nueva. Debería verse: la pantalla se actualiza sola con el total nuevo. (Familia de CAT-2, pero aquí se le pide «revisar» algo que no se muestra.) Código probable: apps/web/app/(app)/cita/[num]/Estado.tsx:282 (refrescar(router) solo si r.ok; con error solo setError). Igual en :284. Repetido: V1→V2 y V2→V3.

**Comprobación:** Comprobado en Estado.tsx:282 y 284: con error solo se pinta el mensaje; la pantalla se refresca únicamente si salió bien.

### CAT-21 · Reparación de celulares (TecnoFix) usa el texto de oficina de trámites: «papeles de tu caso», «tarifa del gobierno», «A-numbers», «Case finished» · se nota

Dónde: /n/tecnofix-hazleton/tramite?s=481, /cita/C-4837, panel del dueño; EN (mismo código en ES), 5705550433 / 5705550277. Pasos: 1) «Booking» en «Slow computer or virus» $69; 2) enviar; 3) la oficina confirma, «Consultation done» y manda el total. Se ve: título «Your case», «HOW DO YOU WANT THE CONSULTATION?», «Do not write case numbers, A-numbers», «Bring your ID and the papers for your case», «GOVERNMENT FEE · the client pays it to the agency», «you pay the office; the government fee, the agency», «Your case is with Edwin», «Case help», «Case finished», «No one guarantees a result». Debería verse: para un técnico (la ficha ya distingue `v.legal` en Pro.tsx:172), texto de reparación/trabajo: equipo, taller, sin gobierno ni A-numbers. Código probable: app/(app)/n/[id]/tramite/Tramite.tsx:79,134; app/(app)/cita/[num]/Estado.tsx:143,285; app/panel/Citas.tsx:324 (ninguno mira v.legal). Repetido: en la reserva, en la cita y en el panel.

**Comprobación:** Comprobado en Tramite.tsx:87 y Estado.tsx:285: esos textos salen sin mirar qué oficio es. Los demás, solo vistos en pantalla.

### CAT-22 · Seguros e impuestos: la ficha ofrece «Booking», la persona elige cómo y escribe su nota y en «2 / 3» sale «No times to book online. Call the office.» sin botón para llamar · menor

Dónde: /n/seguros-el-cibao/tramite?s=471 y /n/rosario-tax-itin/tramite (fichas sin reclamar de la semilla), teléfono, EN, 5705550155. Pasos: ficha › «Booking» › elegir «By phone / At the office» › Continue. Se ve: callejón sin salida, «Continue» apagado, ningún enlace tel: en esa pantalla (hay que volver atrás hasta «Contact»). Debería verse: desde la ficha, «Call» en vez de «Booking» cuando no hay ningún horario; o un botón para llamar ahí mismo. Código probable: app/(app)/n/[id]/tramite/Tramite.tsx:102. Ojo: en producción las fichas sin reclamar no deberían traer servicios (decisión I); vale para cualquier oficina sin horario. Repetido: dos negocios.

**Comprobación:** Visto en pantalla; el texto está en Tramite.tsx:102.

### CAT-23 · Transporte sin cobros conectados: la ficha y la hoja prometen «se retiene en tu tarjeta / se cobra al confirmar / se devuelve», y el paso 3 dice «You pay the business · Nothing is charged in the app» · se nota

Dónde: /n/taxi-latino-hzl y /viaje?s=746, teléfono, EN (mismo código en ES), 5705550155. Pasos: 1) «Book» en «Within Hazleton $8» (la hoja: «Held on your card when you book and charged once they confirm…»; ficha: «PAYMENT By card on confirmation · refunded if it does not run»); 2) seguir hasta «3 / 3». Se ve: no pide tarjeta: «You pay the business». La solicitud queda pay_mode=local. Debería verse: un solo cuento sobre el dinero, según cobre o no en la app. Código probable: app/(app)/n/[id]/Viaje.tsx:101-103 (no mira si hay cuenta de cobro, enApp en lib/viajes*.ts:104) y la fila «PAYMENT» de la ficha. Repetido: hoja y ficha frente al paso 3, dos cargas (antes y tras fallar sin conexión).

**Comprobación:** Solo visto en pantalla; la causa la cita quien lo encontró.

### CAT-25 · Envíos de cajas y mudanzas hablan de viajes de pasajeros: «2 maletas incluidas», «El precio del viaje…», «Choferes» · menor

Dónde: /n/envios-quisqueya-cargo y /n/mudanzas-el-primo, computadora ES y teléfono EN («LUGGAGE · 2 bags included»). Pasos: abrir la ficha y bajar a los datos bajo Servicios. Se ve: fila «EQUIPAJE · 2 maletas incluidas» en un negocio que solo manda cajas y barriles / hace mudanzas; «el precio del viaje es cerrado». Debería verse: sin equipaje cuando no hay viajes de personas; «el precio del envío/la mudanza». Código probable: apps/web/app/(app)/n/[id]/Viaje.tsx (filas PRECIO/EQUIPAJE para todo Transporte). Repetido: dos negocios, dos idiomas.

**Comprobación:** Comprobado en Viaje.tsx:146: la fila de equipaje depende solo de que haya un número de maletas, no de que haya asientos.

### CAT-26 · Inscripción mensual recién enviada: la línea de pasos ya termina en «Cancelada» · menor

Dónde: /insc/I-4104 (ingles-para-todos, «Inglés nivel 1» $80/mes), computadora, ES (EN igual: «Cancelled»), 5705550155. Pasos: inscribirse en un curso mensual y mirar el seguimiento. Se ve: «PENDIENTE» y los pasos «Enviada · Confirmada · Activa · Cancelada»: parece que el destino de la inscripción es cancelarse. Debería verse: terminar en «Activa» y mostrar «Cancelada» solo cuando pase. Código probable: apps/web/lib/inscripciones.ts:837 (memb → último paso «Cancelada» siempre). Repetido: al enviar y por código para todo mes/semana.

**Comprobación:** Solo visto en pantalla; la causa la cita quien lo encontró.

### Amplía lo ya anotado (segunda tanda)

- **CAT-10 (Atrás pierde lo escrito):** pasa también en profesionales, belleza, salud, inmuebles y autos: en todos los formularios por pasos que se probaron en teléfono. En la hoja de reserva de la barbería, Atrás sale de la ficha entera.
- **CAT-3 y CAT-13 (fechas día/mes en inglés):** también en el total por escrito: «VALID UNTIL 22/1/2027».

## Repaso del Paquete 4 (24 dic, copia local de `646627e7d`, teléfono ES y computadora EN)

- **Cerradas:** Seguridad · S-39, Seguridad · S-40 (menos «Posible estafa», que se repite con S-46), BUS-1, BUS-2, BUS-3 y POR-3.
- **S-48:** pasa en pedidos de menú para recoger con pago en el local; las demás compras esperan sus ramas. **S-62:** sigue abierta, espera sus ramas.
- **Mi casa:** pasan equipos, «Lo hice yo» y recordatorios. Sin probar: el historial de un trabajo pedido por la app con su garantía.
- **Nueva:** Seguridad · S-93.

### CAT-27 · Una visita CANCELADA sigue diciendo «La dirección exacta te llega cuando confirman la visita» · menor · Bienes raíces y Autos

Dónde: /vis/D-8101 (teléfono, ES) y /vis/D-8102 (computadora, EN: «The exact address arrives once the visit is confirmed»). Pasos: pedir una visita a una propiedad, que se cancele porque el anuncio ya no está, y abrirla. Se ve: «CANCELADA · Ya no está disponible» y, más abajo, la promesa de la dirección. Se espera: sin esa línea cuando la visita ya no va.

**Comprobación:** Visto en pantalla en las dos visitas.

## Plazo de una cita, topes y vencimiento (24 dic, copia local de `8374bb4de`, teléfono ES y computadora EN)

Pasa: el plazo con el local cerrado, justo antes de abrir, con feriado y con 48 h; los topes con varias pestañas y dos negocios a la vez; cancelar y volver a pedir; el depósito se suelta una sola vez. El fin de semana y el cambio de hora se comprobaron con la función de la base y fechas fijas, no en pantalla. Sin probar: el cupo de un negocio Free, las citas por delante, 15 en total, Doctores y Profesionales.

### CIT-1 · Hogar y Auto no pueden guardar nada en «Lo que vendes › Citas» con «Más depósito en trabajos grandes» apagado · frena abrir

Dónde: `/panel/{negocio}/vendes/citas`. Pasos: cambiar cualquier opción (el plazo, por ejemplo) y tocar «Guardar». Se ve: «Di desde qué precio es un trabajo grande» y no se guarda nada. Se espera: que guarde. Causa: `Oficios.tsx:359` manda `big: null`, y en `acciones-oficios.ts:208` `cent(null)` da 0; la línea 212 lo rechaza.

**Comprobación:** Visto en tres negocios. Otro modelo intentó refutarlo: cierto.

### CIT-2 · Una solicitud vence sin respuesta y el negocio no recibe ningún aviso · se nota

Dónde: `citas-flujo.ts:228-237`. Pasa también cuando vence la otra hora que propuso el negocio. Se espera: aviso a las dos partes, como en mesas y evento privado.

**Comprobación:** Visto en cinco citas de Hogar y barbería. Otro modelo intentó refutarlo: cierto.

### CIT-3 · El negocio cierra un día con solicitudes pendientes y la app no se lo advierte · se nota

Dónde: `/panel/{negocio}/pagina/hor`. Se ve: «Listo: ese día sale cerrado». Se espera: que diga cuántas tiene ese día. La ayuda ya acepta que lo pedido no se cancele solo (`panel-horario.md:33`). Además, si el plazo se alarga por ese cambio, el cliente solo lo ve al abrir su cita.

**Comprobación:** Visto con dos feriados. Otro modelo lo confirmó en el código.

### CIT-4 · Al vencer, el cliente recibe «Liberamos $50 retenidos» y también «Te devolvemos $50 del depósito», aunque nunca se cobró · menor

**Comprobación:** Visto en cinco citas.

## Repaso de S-88 en la rama de Hogar 2 (24 dic, copia local de `d875936a9`, teléfono ES y computadora EN)

Pasa: la visita sin nadie en casa se repone una vez al mes sin otro cobro, la que cancela el negocio lleva la fecha nueva y el aviso de plan empezado lleva el nombre del negocio. También con dos personas actuando a la vez. Los cuatro de abajo los intentó refutar otro modelo leyendo el código: ciertos.

### HOG-1 · «Resolver y poner otra visita» no sale en Colas para la visita de un plan · se nota

Dónde: `/admin/colas`, ayuda con una cita. Se ve: solo «Resolver con un mensaje». Se espera: el botón que promete `docs/ayuda/admin-soporte.md:114`. Causa: está en el bloque de pedidos (`Colas.tsx:459`); el de citas (desde la 370) no lo tiene.

### HOG-2 · Al responder la ayuda de una visita de plan, el negocio lee «No pagó nada en la app» · se nota

Dónde: `panel/Citas.tsx:404`; en Colas, «Nada: pagó en el local» (`Colas.tsx:381`). Se espera: que diga que la paga el plan y que aceptar pone otra visita.

### HOG-3 · Tras cambiar la hora de la próxima visita, el plan enseña dos horas · se nota

Dónde: `/plan/{número}`. Se ve: arriba «7 AM–9 AM» y en la lista «10 AM–12 PM». Causa: `PlanEstado.tsx:46` usa la franja fija del plan.

### HOG-4 · El motivo «Sí estaba en casa» aparece después como «Otra cosa» · menor

Dónde: `AyudaCita.tsx:124`. Lo ven así el cliente, el negocio y el equipo.

### HOG-5 · El cliente cancela a tiempo una visita de su plan ya cobrada y la app dice «No se cobró nada» · frena abrir

Dónde: «Cancelar cita» en `/cita/{número}` de una visita de plan. Con la visita normal del mes: al abrir el plan vuelve a crearse sola, confirmada, el mismo día y a la misma hora, sin aviso a nadie. Con la que repone a otra ya pagada: se pierde sin decirlo antes. Decidido el 24 dic (KG): quien cancela a tiempo no pierde lo pagado; escoge otro día o lo usa el mes siguiente. Causa de que vuelva: `planes.ts:169-170` solo lo impide si canceló el negocio o fue «No llegó».

**Comprobación:** Visto dos veces con la que repone y una con la normal; otro modelo llegó a lo mismo leyendo el código. Se repite al arreglarse, con los dos casos.

### HOG-6 · Saltar o pausar con la visita ya cobrada y después cancelar el plan: se pagó el mes y no queda visita · frena abrir

Dónde: `/plan/{número}`, con el cobro del mes hecho y su visita todavía por venir. Pasos: «Saltar la próxima» o «Pausar un mes» (se hacen al tocar, sin confirmar) y después «Cancelar el plan». Se ve: $149 cobrados, nada devuelto, cero visitas y ningún aviso del dinero, aunque la hoja dice «si tienes una visita pagada, sigue en pie». Si no se cancela, no se pierde: el cobro siguiente se corre un mes. Causa: `planes.ts:996` quita la visita pagada y `:213-224` solo la reconoce si la visita y el cobro son del mismo mes. Se espera (KG): lo pagado no se pierde.

**Comprobación:** Una vez con «Saltar» (teléfono, ES) y otra con «Pausar» (computadora, EN). El cobro se adelantó a mano; por el código, los dos días pueden separarse solos hasta seis. Otro modelo intentó refutarlo: cierto.

### HOG-7 · Tras «Pausar un mes», el plan dice que vuelve el día de la visita que acaba de quitar · se nota

Se ve: «Vuelve el lunes 28 dic» y esa visita en la lista, cuando ya está cancelada y el plan vuelve el 25 de enero. Sigue igual al recargar. Causa: en pausa, la lista de `planes.ts` (`f = siguienteVisita(hoy…)`) cuenta desde hoy y no desde la próxima visita guardada.

**Comprobación:** Visto dos veces en computadora, EN.

### Repetición de HOG-1 a HOG-4 sobre `5d3840844`: arreglados

Copia local limpia, en español: negocio y cliente en teléfono, Colas en computadora. Cancelar una visita ya pagada (la normal y la que repone) ahora dice «Ya la pagaste» y no la quita. HOG-5 sigue abierto hasta que se pueda escoger otro día o usarla el mes siguiente.

## Pantallas del panel que guardan (24 dic, copia local de `8374bb4de`, teléfono ES)

En siete negocios de Hogar, Autos, Belleza y Comida se cambió cada interruptor, opción y campo, se guardó, se recargó y se comparó. Aparte de CIT-1, que bloquea todos los cambios de Citas, salieron estos dos. No cubre: crear cosas nuevas (cupones, novedades, vacantes), categorías y grupos del menú, más de un artículo de cada tipo, la computadora ni el inglés.

### GUA-1 · Autos a domicilio: dice «Guardado · el cliente ya lo ve así» y no guarda lo elegido en «El cliente» · se nota

Dónde: `/panel/{negocio}/vendes/servicios?det=of:{id}`. Pasos: elegir «Lo deja», guardar, recargar. Se ve: sigue «Vas donde está el carro». Causa: `lib/oficios.ts:132` lo fuerza si la especialidad exige domicilio, y `Oficios.tsx:216` ofrece las cuatro opciones.

**Comprobación:** Visto en tres servicios y repetido a mano. Otro modelo intentó refutarlo: cierto.

### GUA-2 · Hogar: borrar «Suele salir desde» en un presupuesto borra también «Hasta» sin avisar · menor

Causa: `lib/oficios.ts:186` y `Oficios.tsx:244` solo guardan el rango si están los dos.

**Comprobación:** Visto en dos negocios. Otro modelo intentó refutarlo: cierto.

## S-89 repetido, más mesas confirmadas y fila de hoy (24 dic, copia local limpia de `300de379a`)

Pasa: pedido del día olvidado en la cocina (con y sin repartidor asignado), otra hora, cancelar y cierre solo con todo devuelto una vez; pedido y encargo que nadie recoge, dicho antes de pagar; mayoreo, con las cajas de vuelta; mesa confirmada (otra hora, cancelar, «No llegaron», «Sí fuimos») y fila de hoy. Cliente en teléfono ES y computadora EN; panel en ES. El reloj se adelantó en la base. No se probó: DoorDash, alcohol ni el panel en inglés. Otro modelo intentó refutar leyendo el código los fallos de abajo.

### COM-11 · Tras aceptar otra hora, el pedido con entrega sigue enseñando la llegada de antes · se nota

Se ve: «Tu pedido saldría a las 5:00 AM» y, debajo, «Entregado 4:12–4:27 AM»; el panel dice lo mismo en PROMETIDO. El número grande «AHORA PARA 5:00 AM» es la salida, no la llegada. Causa: `details.eta` se escribe al pedir (`pedir.ts:667`) y no se recalcula.

**Comprobación:** Visto dos veces (#1096 EN, #1099 ES). Cierto.

### COM-12 · La página de un pedido listo no dice hasta cuándo se guarda · se nota

Pasada esa hora se pierde lo pagado con tarjeta, y solo lo dice el aviso. En mayoreo falta también la hora, pero ahí sí se devuelve. Causa: `tardeDelCliente` (`pedido-tarde.ts:45`) no cubre el pedido listo; `MayoreoEstado.tsx:47`.

**Comprobación:** Visto en el pedido del día (ES), el encargo y el mayoreo (EN). Cierto.

### COM-13 · Al cerrar por hoy se pierde quien ya tiene su mesa lista y dijo «Voy» · se nota

El código quiere darle 30 minutos (`fila-hoy.ts`, `barrerFila`), pero «Cerrar por hoy» marca el día entero como cerrado y sale en menos de un minuto. Además, el botón cierra al primer toque sin decir cuántos esperan, y pasado ese minuto «Abrir de nuevo» no los devuelve. «Quitar» tampoco pregunta, ni siquiera a quien dijo «Voy».

**Comprobación:** «Voy» y cerrar, visto una vez, y el código lo explica; cerrar con gente esperando, visto en teléfono y computadora. Cierto.

### COM-14 · Una mesa puede decir «Terminada» a una hora que todavía no llega · menor

Pasa al corregir «No llegaron» con «Sí vinieron» antes de que acabe la mesa. Causa: `reserva/[num]/Estado.tsx:75` pinta hora más duración, no la hora real.

**Comprobación:** Visto una vez; el código lo explica. Cierto.

### COM-15 · Tres textos de avisos de mesa · menor

«Nuevo reservación de…»; «Responde en 10 minutos» cuando son 30 (`acciones-reserva.ts:55`); y «En tu reservación hay otras mesas» cuando puede no haber ninguna (`0866_mesa_sin_callejon.sql:10`).

**Comprobación:** Vistos una vez; el código lo explica. Cierto.

## Eventos, paquete 1, repetido (24 dic, copia local limpia de `03120cfa3`)

Pasa: EVT-8, EVT-11, EVT-29, Seguridad · S-61, Seguridad · S-63, «me cobraron dos veces» (compra repetida, devolución normal y cortesía; montos malos y hoja vieja incluidos) y cancelar el evento: a cada persona le vuelve lo que faltaba y el organizador queda en $0. No se probó: dos cobros dentro de la misma orden, transferir en varios días ni EVT-27. Siguen igual EVT-7, EVT-16, EVT-17 y EVT-19 (no eran de este paquete). De EVT-16: hoy esa pieza la usan solo la orden de boletos y un diseño. De EVT-17: la misma pantalla sirve la ayuda de los demás módulos, así que el texto sale en todos en computadora.

### EVT-31 · Al cancelar el evento, la hoja promete devolver más de lo que vuelve · menor

Dónde: panel › evento › Cancelar evento. Si alguien canceló antes por su cuenta, la hoja suma también su cargo de servicio, que no se devuelve: decía $96.75 y volvieron $95. El dinero está bien. Causa: `evt-cambios.ts:517-519` suma el cobro de todas las órdenes, tengan o no boletos vivos.

**Comprobación:** Visto una vez; el código lo explica. Cierto.

### EVT-32 · «El boleto sigue valiendo» en una orden cuyo evento se canceló · menor

Dónde: `/eventos/orden/B-…`. Pasos: el equipo da una cortesía y después el organizador cancela. Se ve «Evento cancelado», el boleto DEVUELTO y, arriba, «El boleto sigue valiendo». La frase se guarda al dar la cortesía (`boletos-devolucion-equipo.ts:118`) y se pinta sin mirar el estado de hoy; por el código, también en DEVOLUCIONES del panel.

**Comprobación:** Visto una vez en la orden (EN); el código lo explica. Cierto.

### EVT-33 · La puerta en inglés dice «DOOR PRINCIPAL» al escanear y «DOOR MAIN» en lo demás · menor

Causa: `Escanear.tsx:177` (y `:125`) pinta el nombre guardado sin traducir.

**Comprobación:** Visto dos veces. Cierto.

## S-82 en citas, repetido (24 dic, copia local limpia de `62d1c578e`)

Pasa en la barbería (depósito de $10): solicitud vencida, «No puedo», otra hora no aceptada y otra hora vencida. Lo cobrado vuelve completo y una vez, lo retenido se suelta, y con una disputa abierta se espera. CIT-2 y CIT-4 quedan arreglados ahí. No se probó: Auto, Hogar, Doctores, varios cobros ni que Stripe rechace la devolución.

### CIT-5 · Con una disputa, la cita manda a Soporte aunque el dinero vuelve solo · se nota

El aviso dice «cuando la cierre, te devolvemos solos lo que falte»; la página dice «El depósito de $10 sigue cobrado: escríbenos en Soporte». Si el banco ya le devolvió el dinero, la página sigue diciendo lo mismo. Causa: `citaVista` (`lib/citas.ts:574-600`) no mira disputas; `Estado.tsx:80`, `:234` y `:382`.

**Comprobación:** Con la disputa abierta, visto dos veces (ES y EN); ya cerrada, una. Otro modelo intentó refutarlo: cierto.

### CIT-6 · La misma devolución dice «3 a 5 días hábiles» y «1 a 5 días hábiles» en la misma página · menor

Causa: `Estado.tsx:79` y `:231`. La ayuda dice 3 a 5.

**Comprobación:** Visto en cuatro citas. Cierto.

## S-86, rentas que se devuelven tarde, repetido (24 dic, copia local limpia de `de9ca4afc`)

Pasa: en 14 rentas (teléfono ES, computadora EN) no se vio ningún cobro doble ni de más. Se probó «Ya la devolví» con foto, la cuenta aceptada, discutida y sin respuesta (el recordatorio no sale de noche), los días que no coinciden, el daño aceptado, discutido y sin respuesta, «No me la han devuelto», el negocio que no contesta en 48 horas, el perdón, la retención perdida, una disputa abierta, sin depósito con tarjeta rechazada y con confirmación del banco, un vehículo con millas, el doble toque, y el negocio y el equipo a la vez. Los plazos se adelantaron en la base. No se probó: la renovación semanal de la retención, un vehículo con depósito, ni que el banco no confirme.

### REN-1 · El negocio dice «No me la han devuelto» y el cliente ya no puede decir que la devolvió · frena abrir

Pasos: renta pasada de día; el negocio toca «No me la han devuelto» antes de que el cliente diga nada. La página del cliente dice «El negocio dice que no se la has devuelto» y ya no tiene «Ya la devolví»: solo Llamar, Ayuda y Mensaje. Pierde dónde poner su foto justo cuando la necesita. Causa: `RentaEstado.tsx:163` (`!r.revisa`); el servidor (`rentaVolvi`) sí la aceptaría.

**Comprobación:** Visto dos veces (ES y EN). Cierto. La gravedad la decidió la coordinación.

### REN-2 · Si la tarjeta falla al cobrar los días tarde, el negocio no se entera · se nota

Pasos: renta sin depósito, tarjeta rechazada, el cliente acepta la cuenta. El último aviso del negocio es «aceptó los días tarde ($89)». Su renta dice «no se cobró nada por la app», sin el monto ni que se arregla en el local. El cliente sí recibe el aviso. Causa: `falloRenta` (`lib/rentas.ts:991-996`) avisa al negocio solo si falló la confirmación del banco.

**Comprobación:** Visto dos veces. Cierto.

### REN-3 · «se cobraron $50 más» cuando los $50 son del depósito · se nota

El cliente lee «El depósito se usó completo. Llegó 3 días tarde: se cobraron $50 más», que suena a $100. Se cobraron $50. Causa: `RentaEstado.tsx:82` no mira si hay depósito.

**Comprobación:** Visto en cuatro rentas (ES y EN). Cierto.

### REN-4 · Una herramienta que no volvió dice «DEVUELTA · Gracias» · se nota

El equipo cierra con «No volvió». El cliente ve «DEVUELTA · Gracias» encima de «la herramienta no volvió», y un aviso «Devuelta» que dice que se descontó «por los días tarde». Causa: `RentaEstado.tsx:116` y el título fijo de `renta_devuelta`.

**Comprobación:** Visto dos veces (ES y EN). Cierto.

### REN-5 · «Un día más» cobra y la renta sigue pasada de día · se nota

Pasos: el 24, con la renta vencida el 21, tocar «Un día más». Cobra $40 y contesta «Listo: la devuelves el martes 22 de dic», con «SE PASÓ EL DÍA» debajo. Nada avisa antes. El día pagado sí resta uno de los tarde. Causa: `RentaEstado.tsx:125` suma un día a la fecha vencida.

**Comprobación:** Visto dos veces (ES y EN). Cierto.

### REN-6 · Al decir «No estoy de acuerdo» desaparece lo que se discute · se nota

El cliente deja de ver el monto, la foto y la nota del daño mientras el equipo decide, y no se le pide ninguna razón. Si el caso llega al equipo por silencio, sí los sigue viendo. Causa: `RentaEstado.tsx:165` y `:179`.

**Comprobación:** Visto dos veces con el daño y una con los días tarde. Cierto.

### REN-7 · «La diferencia ($20) la decide To'Latino» y nadie la decide · se nota

Pasos: los dos dicen días distintos y además hay un daño que llena el tope. El panel promete que el equipo decide la diferencia; al mandar queda en $0 y no va a nadie. Otra vez prometió $30 y salieron $25. Causa: `Rentas.tsx:91` y `:123` no restan el daño; `lib/rentas.ts:1333` sí.

**Comprobación:** Visto dos veces. Cierto.

### REN-8 · Una renta sin depósito habla del depósito · se nota

«Cómo se cobra» dice «se libera el depósito» y «la milla de más se descuenta del depósito». Al volver con 850 millas de más, el panel pide al negocio «Descuéntalas del depósito» ($297.50) y no hay botón ni depósito. Causa: `Rentar.tsx:54` y `:63`, `Rentas.tsx:114`. El negocio sí puede poner depósito $0.

**Comprobación:** El formulario, visto dos veces (ES y EN); el panel, una. Cierto.

### REN-9 · El caso no dice que hay una disputa del banco · se nota

Con una disputa abierta, la cuenta va al equipo en vez de cobrarse sola. En «Rentas por decidir» solo se lee «No contestó». Causa: `lib/admin-colas.ts:457-469` no consulta las disputas.

**Comprobación:** Visto una vez; el código lo explica. Cierto.

### REN-10 · Con la retención perdida, el panel dice que no se cobró y que se cobrará · menor

«No se descontó nada» y, debajo, «aprobado, $55. Se cobra cuando todo quede resuelto». Causa: `Rentas.tsx:144` y `:159`.

**Comprobación:** Visto una vez; el código lo explica. Cierto.

### Seguridad · S-98

## Paquete 5, repaso (24 dic, copia local limpia de `f0e929c0c`, teléfono ES y computadora EN)

**Pasa:** quien cocina en casa (la calle no sale en la página ni al pagar, aparece al aceptar, otra persona no la ve y se vuelve a esconder un día después de recoger); filtro halal, del panel a la lista; seguro en la cita del consultorio (lo aceptan, no lo aceptan, sin seguro, no atienden sin seguro; elegir otro no cambia el principal); Mi cuenta › Pagos (todos los estados, y cada fila abre su pantalla en pedido, cita, mesa, boletos y evento privado); «no cobra en la app»; Free con el tope del mes gastado («pide llamando»); a quién le llega la propina; transferir boletos (a quien tiene cuenta, a quien no, a tu propio número, otra persona con el enlace, deshacer).

**Arreglados y repetidos:** ADM-1, 3, 6, 7, 8, 9, 12, 13, 14, TAR-1, TAR-6, CTA-4 y CAT-2. TAR-5 solo visto en el código. ADM-11 y CAT-5 no se repitieron.

**Sigue igual:** ADM-10. «12,5» guarda 125 y «1,5» guarda 15 en Super Admin › Configuración (`apps/web/lib/config.ts:232`); en el paquete solo entró la pieza común.

**No se probó:** El Compa contestando la dirección de quien cocina en casa, movimientos de mercado, renta, viaje, noche, plan y Mandao en Pagos, y la transferencia que vence sola.

### COM-19 · Un precio escrito con coma se publica cien veces más caro: «12,50» sale a $1,250 · frena abrir

Dónde: Panel › Menú › un plato, teléfono, ES. Pasos: 1) en PRECIO escribir «12,50»; 2) Guardar. Se ve: el campo se come la coma y queda «1250»; dice «Guardado · ya se ve en tu página» y la página lo vende a $1,250. Debería verse: $12.50. Un teclado de teléfono en español puede ofrecer solo la coma para los decimales. Código: `apps/web/app/panel/Menu.tsx:351` y `app/panel/acciones-menu.ts:103`. El mismo filtro está, visto solo en el código, en `app/panel/`: `Oficios.tsx:23`, `Solicitudes.tsx:17`, `EventosPanel.tsx:57`, `EventoPrivado.tsx:21`, `Estimado.tsx:17`, `Autos.tsx:79` e `Inmuebles.tsx:85`, en la propina «Otro» de `n/[id]/pagar/Pagar.tsx:536` y en `app/admin/acciones-catalogo.ts:471`. Misma clase que ADM-10. Repetido: dos platos (12,50 → $1,250; 9,99 → $999).

**Comprobación:** Comprobado: lo encontró el otro modelo en el código y se repitió en pantalla y en la base.

### COM-18 · «Vendido hoy» cuenta pedidos que todavía están en cocina · se nota

Dónde: Panel › Hoy, teléfono, ES. Pasos: 1) anotar «Vendido hoy» ($32); 2) aceptar un pedido de $8.48. Se ve: sube a $41 al aceptar, sin entregarlo; también cuenta uno que va en camino. La ayuda (`panel-pedidos.md:32`) dice que cuenta al entregarse. Suma por el día en que se pidió, así que uno pedido ayer y entregado hoy no entra. Código: `apps/web/lib/pedidos.ts` (columna `vendido`, cerca de la línea 175). La cuenta correcta ya existe, `vendidoHoy` en `lib/cobros.ts:1560`, pero ninguna pantalla la usa.

**Comprobación:** Visto en pantalla y contra la base ($40.82 = 4 pedidos, 2 sin terminar). Sin otro modelo.

### COM-17 · Al pagar a quien cocina en casa, el texto sale roto y «Cómo llegar» lleva a un punto aproximado sin decirlo · se nota

Dónde: /n/{negocio}/pagar, teléfono ES y computadora EN, negocio que trabaja desde casa. Se ve: «Recoges en La dirección se ve al confirmar» («Pick up at The address shows once confirmed») y, al lado, «Cómo llegar», que abre el mapa en un punto redondeado. Debería verse: «La dirección se ve al confirmar», sin ese botón o con «zona aproximada». Código: `apps/web/app/(app)/n/[id]/pagar/Pagar.tsx:459-463`; el mismo texto en `pedido/[num]/Pedido.tsx:76`. Repetido: ES y EN.

**Comprobación:** Comprobado en el código.

### COM-16 · En español sigue «Pickup» en la tarjeta de Hoy · menor

Dónde: página del negocio, teléfono, ES. Se ve: «Pickup o para comer aquí», con «RECOGER» justo debajo. Código: `apps/web/lib/ficha.ts:154`. Los del menú y el panel ya están anotados en LAUNCH.

**Comprobación:** Comprobado: el barrido figura como hecho y este no está anotado.

### EVT-34 · Pagar boletos: si la tarjeta falla, parece que el botón no hizo nada · se nota

Dónde: /eventos/pagar/{apartado}, teléfono, ES. Pasos: 1) sin bajar la página, tocar «Pagar $13.50» con una tarjeta rechazada (0002) o una que ya se quitó. Se ve: la pantalla queda igual; el aviso está unos 300 px por debajo de lo visible. Debería verse: el aviso junto al botón, o subir la página como hace Comida. Código: `apps/web/app/(app)/eventos/pagar/[apartado]/Pagar.tsx:49-60` y `:115`. Repetido: tres veces, con las dos causas. El mismo orden se ve en el código, sin probarlo en pantalla, en los formularios de `n/[id]/`: cita, viaje, consulta, noche, inscribirme, apartar, fiesta, ver, tramite y visita.

**Comprobación:** Comprobado en el código; la posición se midió en pantalla.

### DOC-1 · Un consultorio que solo atiende con seguro dice en grande «HOY · No atienden» · se nota

Dónde: /n/dental-sonrisa, teléfono ES y computadora EN («TODAY · Not seen»), con «sin seguro» apagado. Se ve: «No atienden» como título del día, con punto verde y el botón de cita activo: parece cerrado. Debería verse: «Solo con seguro». Código: `apps/web/app/(app)/n/[id]/Salud.tsx:61` y `:65`, y `FichaNueva.tsx:179-180`. No pasa si hay espera o es solo sin cita.

**Comprobación:** Comprobado en el código.

### DOC-2 · «Agregar otro seguro» en la cita hay que tocarlo dos veces · menor

Dónde: /n/{consultorio}/consulta, teléfono, ES, con un seguro ya guardado. Se ve: el botón abre una hoja con el mismo seguro y otro «Agregar otro seguro»; solo el segundo abre el formulario. Debería abrirlo directo.

**Comprobación:** Sin comprobar por otro modelo; repetido dos veces.

## Cierre de Comida (24 dic, copia local de `f0e929c0c`, teléfono ES y computadora EN)

**Frena abrir (2, los dos con arreglo en marcha):** COM-19 (precio con coma ×100; lo lleva Super Admin en toda la app) y COM-20 (pedido que nadie contesta, sin aviso; arreglado en `claude/carril-comida2`, sin integrar).

**Se nota (4):** COM-17, COM-18 (conectado en `claude/carril-comida2`, sin integrar), COM-21 y COM-22.

**Menor (3):** COM-16, COM-23 y COM-24.

Es lo nuevo sobre `f0e929c0c`. COM-1 a COM-15 están más arriba; COM-11 a COM-15 siguen sin repetirse, porque sus arreglos no están en esta copia.

**Pasa:** entrega con tarjeta, propina y repartidor del equipo; panel en inglés en computadora; doble toque (un solo pedido); devolver en partes, con tope; cancelar antes de aceptar, rechazar y vencer; tarjeta rechazada (el aviso se ve); precio que cambia con la pantalla abierta (avisa y vuelve a preguntar); último plato entre dos personas (entra uno); cerrar por hoy con un cliente pagando; cupón de seguidores (quien no sigue, código que no existe, impuesto sobre lo rebajado, mínimo, uno por persona, agotado y vuelta del uso al cancelar); encargo en inglés (crear, elegir día y hora, aceptar y cobrar, cancelar con devolución); reseña (20 letras, teléfono frenado, una por pedido, respuesta del negocio); el Super Admin encuentra el pedido por su número.

**No se probó:** alcohol y respaldo de DoorDash (apagados de fábrica en todas las ciudades), las respuestas de El Compa con el modelo real (aquí es simulado; en el código no da la calle de quien cocina en casa) y la respuesta a una reseña con «Quiero arreglarlo» encendido.

**Visto una vez, no se cuenta:** el aviso del panel sigue pidiendo «Actualiza la pantalla» cuando la página ya se actualizó.

**Para decidir (no se cuenta):** «Rechazar» un pedido actúa al primer toque, sin confirmar ni pedir motivo, y no se puede deshacer.

### COM-20 · Si el negocio no contesta un pedido, al cliente no se le dice · frena abrir

Pasos: 1) enviar un pedido del día; 2) dejar pasar los 10 minutos. Se ve: con «Pagas en el local» no llega ningún aviso; con tarjeta solo «Liberamos $15.96 retenidos de #1102», sin decir que nadie contestó. La persona puede ir a recoger comida que no existe. Debería verse: «{negocio} no contestó tu pedido» y qué pasó con su dinero. Código: `apps/web/lib/pedidos.ts:62-64` avisa solo en los encargos. Mercados sí avisa. En `claude/carril-comida2` ya se avisa siempre (`ord_exp`); falta repetirlo en pantalla.

**Comprobación:** Repetido (una vez en el local, dos con tarjeta). Confirmado por otro modelo en el código.

### COM-21 · Al cancelar un pedido, la cuenta no suma · se nota

Dónde: /pedido/{número}/cancelar, teléfono ES y computadora EN. Se ve: Subtotal $11, Impuestos $0.66 y «Se libera $14.65». Con cupón: $19, $0.96 y $18.24. Faltan el cargo de servicio, el de pedido pequeño, el envío, la propina y el cupón. El dinero devuelto es correcto; falla la explicación. Código: `apps/web/app/(app)/pedido/[num]/cancelar/Cancelar.tsx:83-94`: esas líneas solo salen en un encargo, y el cupón en ninguno.

**Comprobación:** Repetido tres veces. Confirmado por otro modelo; envío, propina y cupón en encargos, solo en el código.

### COM-22 · Cuando el negocio responde una reseña, quien la escribió no se entera · se nota

Dónde: Panel › Tu página › Reseñas › «Publicar respuesta»; vale para todas las categorías. Se ve: la respuesta sale en la página, pero no hay aviso. La hoja ofrece «Quiero arreglarlo» y cuenta con que la persona la vea y pueda cambiar su reseña. Código: `apps/web/lib/resenas.ts:769-802` y `app/panel/acciones-resenas.ts:25-42`. `docs/archivo/LAUNCH-cerradas.md:264` lo da por hecho.

**Comprobación:** Repetido dos veces contra la base. Confirmado por otro modelo; con «Quiero arreglarlo», solo en el código.

### COM-23 · La pantalla de cancelar abre bajada y tapa la pregunta · menor

Dónde: /pedido/{número}/cancelar, teléfono, ES, llegando desde el pedido. Se ve: «¿Cancelar el pedido?» queda debajo de la barra de arriba. En computadora no pasa. `Pedido.tsx:42` sube la página al abrir; `Cancelar.tsx` no.

**Comprobación:** Repetido dos veces. El otro modelo confirma que falta subir la página; la causa exacta de los 61 px no se midió.

### COM-24 · Una tarjeta que el banco rechaza queda guardada y puede quedar elegida · menor

Dónde: pagar un pedido con una tarjeta nueva que se rechaza (0002). Se ve: sigue guardada y elegida para el siguiente intento. Código: `apps/web/app/(app)/pago/MetodoPago.tsx:155-156` la guarda antes de cobrar.

**Comprobación:** Visto una vez. En parte según el otro modelo: solo queda predeterminada si es la primera, y se corrige cuando otra paga. Con el Stripe real quizá falle ya al guardar.

## Cierre por categoría (24 dic)

El detalle de cada categoría está en su informe. Aquí solo va si pasa su cierre y por qué. Los fallos de seguridad y de dinero que se pueda aprovechar van aparte.

| Categoría | ¿Pasa? | Frena abrir | Se nota | Menor | Informe |
|---|---|---|---|---|---|
| Comida | Vistos arreglados los que frenaban. **Repetida sobre lo servido, c7d9df4d3 (mismo commit, en copia): sí**. **La 6b, 07dfc41a8 (mismo commit, en copia): sí a COM-27…36**; **La 8, f1d61d168 (mismo commit, en copia): el recorrido entero, nada frena** (`comida-cierre.md`, sección 11); COM-37 y 38 no pasan en el sandbox; menores COM-39 a COM-43; falta el vistazo del fundador | COM-19, COM-20 | 4 | 3 | arriba, «Cierre de Comida»; recorrido entero sobre 0c3b54ade y COM-27 a COM-36, vistos arreglados sobre 8d50b219e (sin servir), en `comida-cierre.md` |
| Comida · Fogón (parte 1) | Sí, por parte de la revisión: recorrido entero sobre 8e93b0e40, en copia. FOG-1 a FOG-5 arreglados, vistos en 2fa156bd8. Falta el vistazo del fundador | Ninguno | 0 del Fogón; 1 del pastel a la medida (PAS-1) | 3 nuevos | `fogon-cierre-revision.md`, sección 5 |
| Belleza | Vistos arreglados los que frenaban; falta el vistazo del fundador | BEL-1 a BEL-7 | 21 | 15 | `revision-belleza.md`, `claude/carril-ninos-deporte` a335716bd |
| Autos | Vistos arreglados los que frenaban; falta el vistazo del fundador | AUT-1, 2, 3, 33, 34, 42, 43, 48, 49, 50, 60, 61, 62 y 88 | 39 | 35 | `revision-autos.md`, `claude/carril-transporte` d14a3c373 |
| Hogar | Sí, por parte de la revisión: recorrida entera sobre 360332e57, mismo código que el servido (a85006102), en copia. Falta el vistazo del fundador | Ninguno pendiente | 25 | 21 (nuevos: HGR-61 a HGR-64) | `hogar-cierre-revision.md`, sección 6 |

### Lo que frena, uno por uno

Una categoría no pasa hasta que todos los suyos digan «Sí» en la última columna. «Sí» quiere decir que esta revisión lo repitió en pantalla sobre la versión arreglada.

| Fallo | Qué es | Dueño | Commit | Subida | Visto arreglado |
|---|---|---|---|---|---|
| COM-19 | Un precio con coma se guarda por cien | Super Admin | 129e7e7ca | Paquete 6 | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| COM-20 | Pedido sin contestar: al cliente no se le avisa | Comida 2 | a3c8d753e | Paquete 6 | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| BEL-1 | El recordatorio dice «mañana» para una cita de hoy | Servicios | 902ccd2ca | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-2 | La cita sale con otra persona | Servicios | 902ccd2ca | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-3 | Al cambiar la hora se pierden la persona y la nota | Servicios | 902ccd2ca | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-4 | A domicilio, la cita no pide la dirección | Servicios | 66ca56bdc | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-5 | Quitar a alguien del equipo deja vivas sus citas | Servicios, pieza «citas sueltas» | a5dd6df8b | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-6 | Cerrar un día con citas no avisa (con CIT-3 y AUT-85) | Servicios, pieza «citas sueltas» | 902ccd2ca | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| BEL-7 | El alta con la categoría apagada pierde los servicios | Niños y Deporte (lo arregló Alta) | 1a1253f14 | Paquete 5b | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| POR-10 | «No llegó» en las demás citas: no avisa al cliente y le dice «Cita terminada» | Servicios | En el 5b | Paquete 5b | Salud, sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador. Noche, por código |
| HGR-3 | La visita sin cargo aceptada no se puede reservar | Auto y Hogar; en planes, Hogar 2 | af1be8179, efa1cc316, e4633c78b, 3f9ad933a | Servido (a85006102) | La emergencia y el servicio retirado, sí. La del plan se vio en copia sobre 4a9ea0b19; en lo servido, solo por su prueba en el CI |
| HGR-59 | Un plan de meses fijos no se puede contratar casi medio año | Hogar 2 | 4a9ea0b19 | Servido (a85006102) | Sí: mismo commit que el servido, en copia limpia; falta el vistazo del fundador |
| HGR-1, 2, 34, 35, 36, 37 y 41 | Dinero, en privado | Repartidos por la coordinación | — | — | No |
| AUT-1 | Una pieza de «12,50» se cobra a $1,250 | Super Admin | 129e7e7ca | Paquete 6 | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| AUT-2 | Depósito «25.00» guardado como $250 | Super Admin | 129e7e7ca | Paquete 6 | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| AUT-3 | El botón principal rechaza todo el estimado | Auto y Hogar | 76d1b9020 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| AUT-33 | «No se ha cobrado nada» con el depósito cobrado | Auto y Hogar | 76d1b9020 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| AUT-34 | Tras «No había nadie», textos de una visita hecha | Auto y Hogar | 76d1b9020 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| AUT-42 | Los $95 del diagnóstico no se cobran nunca | Auto y Hogar | 76d1b9020 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| AUT-43 | Promete retener un depósito sin Cobros activados | Auto y Hogar | a036d0923 | Paquete 5b | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| AUT-48 | El concesionario debe llamar y no tiene el teléfono | Bienes raíces y Autos | 0e45a17a8 | Autos A1 | Sí: mismo commit que el servido, 22915a42b, en copia limpia; falta el vistazo del fundador |
| AUT-49 | Se guarda el precio nuevo y dice «es lo que viste» | Bienes raíces y Autos | 0e45a17a8 | Autos A1 | Sí: mismo commit que el servido, 22915a42b, en copia limpia; falta el vistazo del fundador |
| AUT-50 | Un GAP de $495 dice «Gratis» | Bienes raíces y Autos | 0e45a17a8 | Autos A1 | Sí: mismo commit que el servido, 22915a42b, en copia limpia; falta el vistazo del fundador |
| AUT-60 | Avisos que abren una página que no existe | Arreglos cortos | 691fdea23 | Paquete 6 | Sí: mismo commit que el servido, 598ddd5fa, en copia limpia; falta el vistazo del fundador |
| AUT-61 | Apagar Citas con una cita viva quita Hoy | Servicios, pieza «citas sueltas» | a5dd6df8b | Con Servicios | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| AUT-62 | Taller a domicilio sin punto en el mapa | Auto y Hogar | 76d1b9020 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |
| HOG-5 | Cancelar a tiempo la visita ya cobrada de un plan | Hogar 2 | 799688336, b815a49f3, effe7f15d | Servido (a85006102) | Lo vio Hogar 2; la revisión, solo por su prueba en el CI |
| HOG-6 | Saltar o pausar y cancelar el plan hacía perder la visita pagada | Hogar 2 | dff9c7878 | Servido (a85006102) | Sí, en copia; en lo servido, con su prueba `plan-visita-repuesta` |
| AUT-88 y HGR-42 | El equipo no puede devolver una cita cobrada sin depósito (cuenta en Autos y en Hogar) | Iglesias y Noche | 972216460 | Con Integración | Sí: mismo commit que el servido, 576ed3d8e, en copia limpia; falta el vistazo del fundador |

**Belleza, revisada sobre `595a70022`** (`claude/carril-servicios`), no sobre `f0e929c0c`. No se probó: la cola de licencias de Belleza, encender la categoría desde el Super Admin, el alta de una silla rentada desde cero, el tope de 10 citas de Free en pantalla, el archivo del calendario, aparatos reales y cambiar de idioma a mitad de una reserva.

**Hogar, revisada sobre `main` f0e929c0c**; los planes, la garantía y Mi casa, sobre `claude/carril-hogar2` e0a5e9493. HOG-6 y HOG-7 siguen igual. HOG-5 cambió: la visita pagada ya no se deja cancelar, pero tampoco pasar al mes siguiente. No se probó: licencias de punta a punta, Hogar encendida, trabajo por etapas, renta de herramienta, varios casos de planes, los filtros, el Super Admin en inglés, ni Stripe, SMS y correo reales. HGR-20 y HGR-33 solo se leyeron en el código.

**Autos, revisada sobre `main` f0e929c0c.** No se probó: Stripe real y la disputa del banco, ningún arreglo ya servido, las fotos de un carro, bajar el tope de documentos desde el Super Admin, la revisión antes de comprar, la reinspección y las emisiones, «Hay que verlo» y «Preguntar algo», reservar en un taller solo a domicilio recién dado de alta, cerrar una pieza con motivo, dos devoluciones a la vez, sin señal fuera de cotizar, y traslado y flotas completos en inglés.

**Decidido (24 dic):** AUT-45, un carro que no puede circular legalmente no ofrece prueba de manejo en ningún sitio, solo «Verlo en el lote». AUT-53, «Cambiar hora» entra antes de abrir, detrás de lo que frena.

**Repetidos entre informes:** HGR-7 es BEL-1; HGR-47 es AUT-63; AUT-68 es COM-22; AUT-80 es HGR-21; AUT-83 y HGR-15 tienen la misma causa que COM-18; AUT-85 va con BEL-6.

**Clases que salen de Belleza y alcanzan a otras categorías con citas:** BEL-1 (el recordatorio dice «mañana» para una cita de hoy), BEL-6 (cerrar un día no avisa a quien ya tiene cita), BEL-7 (el alta con la categoría apagada pierde sus servicios), y BEL-8, 9, 15, 17, 26 y 34.

## Repetido sobre `main` 7a0d1b811 (24 dic, copia local limpia)

**CIT-1, arreglado:** «Citas» guarda en un taller y en un negocio del hogar con «Más depósito en trabajos grandes» apagado; en el taller, también encendido y al apagarlo otra vez.

**AUT-2, sigue y ahora pasa siempre · frena abrir:** «25.00» en DEPÓSITO se guarda como $250 y dice «Guardado» (visto en los dos negocios). Llevado hasta el cobro: una visita de $0 retuvo $250 y los cobró al confirmar. «5.00» queda en $500 y «12,50» en $125. Código: `apps/web/app/panel/Oficios.tsx:343` y `:351-353`. Lo lleva Super Admin con COM-19.

## Repetido sobre el Paquete 5b (24 dic, copia local de 6e17a2421)

**AUT-43, arreglado:** en un negocio con depósito puesto y sin Cobros activados, la reserva dice «Hoy $0, no se cobra nada» y ya no pide tarjeta. Visto en `splash-car-wash` (C-4831 y C-4832) y en `plomeria-rodriguez` (C-4833 y C-4834), en teléfono ES y computadora EN. La ficha dice «Depósito: No pide». La versión anterior, con los mismos pasos, prometía retener $25 y $40. Con Cobros activados el depósito sigue igual: retenido al pedir y cobrado al confirmar (C-4835).

**Teléfono del cliente en una cita, arreglado:** se ve al confirmar y a las 2 h de terminar; a las 49 h el panel dice «Ya no se ve: escríbele por Mensajes». Con una cancelada, igual: se ve a las 47 h y no a las 49 h (C-4831 y C-4832). Las horas se adelantaron en la base local.

**Publicar dice qué falta, arreglado:** con un borrador viejo de Auto y otro de Belleza, en inglés y computadora, el aviso nombra las preguntas y lleva a ese paso.

**AUT-63 y HGR-47, arreglados:** la vista previa del alta dice «En To'Latino desde dic 2026» y «On To'Latino since Dec 2026». AUT-69 sigue: en inglés sale «EN TO'LATINO».

**Cancelar cuesta lo que se vio (S-62), arreglado en citas y en evento privado:** con la hoja abierta en «es gratis», venció el plazo; al tocar «Sí, cancelar» no se canceló nada, la hoja enseñó el costo nuevo y volvió a preguntar. Aceptado, el depósito se queda y lo dicen la pantalla y los avisos (C-4836, $50; EP-4104, $214.12). El evento privado a tiempo, en inglés y computadora, devuelve los $214.12 y lo dice.

**Precio del salón al pasar de sillas a empleados, arreglado:** su prueba de pantalla, 42 comprobaciones en ES y EN, pasa en esta copia.

### FIE-1 · Si vence el plazo con la hoja abierta, cancelar una fiesta se queda sin salida hasta recargar · se nota

Dónde: `/fiesta/F-…` › Cancelar la fecha, teléfono ES y computadora EN. Pasos: 1) la hoja dice «es gratis»; 2) vence el plazo; 3) «Sí, cancelar». Se ve: no cancela, y eso está bien, pero la hoja se cierra, el error sale arriba, fuera de la vista en el teléfono, y al abrirla otra vez sigue diciendo «es gratis». Debería enseñar el costo nuevo y volver a preguntar, como en citas. Código: `apps/web/app/(app)/fiesta/[num]/FiestaEstado.tsx:30`.

**Comprobación:** visto en F-5103 y F-5106, dos veces en cada una; confirmado en el código. Arreglado en `claude/carril-fiestas` (84566f1d2), servido con la 7.

### FIE-2 · Un negocio de fiestas sin Cobros dice «No pide» depósito y, al lado, que se retiene · se nota

Dónde: ficha de `dj-el-cibaeno`, teléfono ES y computadora EN. Código: textos fijos en `apps/web/app/(app)/n/[id]/Fiesta.tsx:247`, `:249`, `:250` y `:254`.

**Comprobación:** visto dos veces; confirmado en el código. Misma clase que AUT-43. Arreglado en `claude/carril-pais` (8bbad7222), servido con la 7 y repetido.

De Fiestas FI-1a pasa lo demás que se miró: la política antes de la tarjeta, cancelar a tiempo, arrepentirse, cancelar tarde y conservar la política de lo ya pedido (F-5101 a F-5106). No se probaron el día de la fiesta ni lo que hace el equipo.

## Repetido sobre 129e7e7ca (24 dic, copia local limpia: la coma, con el Paquete 5b dentro)

**COM-19, arreglado:** en el menú, «12,50» y «12.50» guardan $12.50, «9,99» guarda $9.99 y la página enseña $12.50. El campo dice «Se lee $12.50» antes de guardar. «1.250» no deja guardar y pregunta si es 1.25 o 1,250. Un precio que cambia diez veces o más pide confirmarlo.

**AUT-2, arreglado:** en el depósito, «25», «25.00» y «25,00» guardan $25, y «5.00» guarda $5. «12,50» y «1.250» no dejan guardar y lo explican. En «trabajo grande», «1,250.00» y «150.00» guardan $1,250 y $150. Llevado al cobro en `hermanos-diaz-multiservicios` (C-4831): retuvo y cobró $25.

**AUT-1, arreglado:** en el estimado, una pieza de «12,50» sale a $12.50 más $0.75 de impuesto. Repetido hasta el cobro en un taller (C-4832, cobró $13.25) y en Hogar (C-4831: de los $25 de depósito volvieron $11.75).

**BEL-7 y HGR-44, arreglados:** alta de una barbería (teléfono ES) y de una plomería (computadora EN) con el catálogo de su categoría apagado. Lo que tiene precio sale en la ficha y se puede reservar; lo que no, queda en el panel con «Pon el precio». Los negocios dados de alta antes no se rellenan solos: `scripts/alta/que-les-falta.sql` los lista.

**HGR-45, arreglado:** un negocio de Hogar que va a domicilio ya no se publica sin su punto en el mapa: vuelve a la dirección y dice qué revisar. En esta copia no hay mapa cargado, así que el punto se puso a mano para terminar el alta.

**POR-10, arreglado en Salud:** C-4833 en `centro-medico-quisqueya`, teléfono ES. El cliente recibe «Marcaron que no llegaste a tu cita…», su página dice «No llegaste» y no le pide reseña. En Noche el aviso está en el código (`lib/noche-reservas.ts:465`), sin repetirlo en pantalla. Queda, y ya no frena: en la visita de un inmueble y la prueba de manejo la página lo dice bien, pero no llega aviso (`lib/visitas-inm.ts:451`).

## Rentas que se devuelven tarde, repetidas (24 dic, copia local limpia de `8ba28fe96`)

**REN-1 a REN-10, arreglados.** Teléfono ES y computadora EN, rentas T-8100 a T-8106.

- El negocio dice «No me la han devuelto» y el cliente conserva «Ya la devolví», con su foto (REN-1). Después el negocio marca que volvió y el cliente calla: no se cobra nada y decide el equipo. Igual si el cliente habla primero.
- «Está bien», con doble toque, cobra $50 una sola vez, y lo dice claro: «$50 salieron del depósito» (REN-3).
- «No volvió» dice «Cerrada · No volvió» y no «Gracias» (REN-4). «Un día más» no se ofrece con la renta tarde (REN-5).
- Al decir «No estoy de acuerdo» siguen a la vista el monto y la nota del daño (REN-6). Con el daño en el tope, el panel dice que los $30 de diferencia no se cobran en la app (REN-7).
- Sin depósito, el formulario no habla de depósito (REN-8). Si la tarjeta falla, el negocio recibe el aviso con el monto (REN-2).
- El caso del equipo avisa de la disputa del banco (REN-9). Con la retención perdida, el panel dice que no se cobró y que lo revisa el equipo (REN-10).

No se repitió: contestar los dos a la vez.

## Prueba `panel-guarda`, ampliada (24 dic)

Ahora abre también las hojas de cada pantalla, publica de verdad un cupón, una novedad y una vacante, y puede correr en computadora (`COMPU=1`) o buscar textos en español con el panel en inglés (`EN=1`). Barbería: 13 pantallas, 4 hojas y 141 cambios. Plomería: 16, 3 y 165. En el restaurante se cortó a los 220 cambios: entero pasa de una hora. No cubre rellenar las hojas de alta, subir fotos ni avisar a seguidores.

### GUA-3 · Corregir el título de una novedad «sin fecha» le pone vencimiento a 24 horas · se nota

Dónde: Panel › Tu página › Novedades › Editar. Pasos: abrir una novedad en vivo sin fecha de fin, cambiar solo el título y Guardar. Se ve: desde ese momento vence en 24 horas y sale como recién publicada. Debería conservar su fecha. Código: `apps/web/app/panel/NovedadesPanel.tsx`, `ends: "24h"` fijo al editar.

**Comprobación:** visto en tres novedades y en la base.

### GUA-4 · Un cupón cuyo único uso se devolvió deja editar y al guardar dice que ya se usó · menor

Código: `apps/web/lib/novedades.ts:219` cuenta solo los usados; al guardar se cuentan todos.

**Comprobación:** visto una vez; el código lo explica.

### GUA-5 · En inglés, la vista previa de un plato nuevo dice «Agregar» · menor

Código: `packages/ui/src/ds/menu/MenuItemRow.js:137` tiene el inglés, pero no le llega el idioma.

**Comprobación:** visto dos veces.

## Mercados, repetido (24 dic, copia local limpia de `c4ea53a59`)

**Sigue igual: CAT-7.** Pedidos M-6101 (computadora EN) y M-6104 (teléfono ES), cancelados antes de que el mercado aceptara:

- La línea de pasos marca en verde «Enviado», «Preparando» y «Preparado», también al recargar.
- «Cancelar pedido» cancela al primer toque, sin preguntar.
- Sí cambió: el panel ya no dice «Total real», dice «Total $29.13», y enseña que se liberó lo retenido.

**Visto bien.** Con su prueba `mer0b-ui` (40 comprobaciones, 0 fallos) y mirando las capturas:

- Si algo pesó más, dice hasta qué hora contestar; si no contesta, no se cobra más y el mercado lo corrige.
- El plan Gratis con el mes lleno no deja ordenar ni agregar, y lo dice. En la misma página siguen «pide llamando» y «envío hoy $4.99».
- Super Admin › Transacciones enseña «Pedidos sin cerrar», y el 360° dice cómo cobra y pesa.

## Comida, repetida (24 dic, copia local limpia de `0a377b55d`)

**Arreglados: COM-11 a COM-18, COM-20, COM-21, COM-23 y COM-24.** Pedidos 1096 a 1102 y mesa R-9320, en teléfono ES y computadora EN.

- **COM-20 (frenaba):** si el negocio no contesta, a la persona le llega «no contestó a tiempo tu pedido» y qué pasó con su dinero. Visto con tarjeta (se soltaron $18.39) y en efectivo.
- **COM-11:** al aceptar otra hora, la llegada se mueve con ella (9:05, llega 9:20–9:35), en el pedido y en el panel.
- **COM-12:** el pedido listo dice hasta cuándo se guarda y qué pasa después. Visto en el pedido del día; encargo y mayoreo no se repitieron.
- **COM-13:** «Quitar» y «Cerrar por hoy» preguntan. A quien dijo «Voy» se le guarda media hora; los demás salen y reciben aviso.
- **COM-14, 15:** «Terminada» lleva la hora real; el aviso dice «Nueva reservación» y su plazo de 30 minutos. El texto de «otras mesas» no se repitió.
- **COM-18:** «Vendido hoy» sigue en $0 al aceptar y sube al entregar.
- **COM-21, 23:** la cuenta al cancelar suma $18.39 justos, con envío, propina y cargos, y la pantalla abre arriba.
- **COM-24:** una tarjeta rechazada lo dice y ya no queda elegida; sigue guardada en la lista.
- **COM-16, 17 y «Rechazar»:** COM-16 en pantalla; COM-17 y «Rechazar» con la prueba `pedido-salida-ui` (14 de 14) y sus capturas.
- Panel en inglés: diez pantallas, sin textos de la app en español (búsqueda por palabras).

**Faltan:** COM-19 (visto en otra copia) y COM-22 (de Arreglos cortos), que no están en esta.

### COM-25 · Al pagar se ofrece «Efectivo» aunque el negocio lo tenga apagado, y al enviar se rechaza · se nota

Dónde: /n/{negocio}/pagar, teléfono ES y computadora EN. Pasos: con tarjeta encendida y el efectivo apagado (al entregar o al recoger), elegir «Efectivo al recibir» o «Pagas en el local» y enviar. Se ve: «Este negocio no cobra en efectivo al entregar. Paga con tarjeta.» Debería verse: esa opción no sale. Código: `apps/web/app/(app)/n/[id]/pagar/Pagar.tsx:580` pone las dos siempre que haya tarjeta; el servidor sí mira la opción (`lib/pedir.ts`, `formaDePago`). También está en `main`.

**Comprobación:** visto dos veces, una por cada forma, y el código lo explica.

### COM-26 · La hora que el negocio propone puede llegarle al cliente cinco minutos más tarde · se nota

Dónde: Panel › Hoy › un pedido que va tarde › «Proponer otra hora». Se ve: el botón dice «Proponer las 9:00 AM» y al tocarlo queda «Propusiste las 9:05 AM», que es también lo que recibe el cliente. Pasa si entre abrir la lista y tocar cambia el tramo de cinco minutos. Código: `apps/web/lib/pedido-tarde.ts`, `horasQuePuede` vuelve a calcular la hora desde ahora; el panel manda los minutos y no la hora que se vio.

**Comprobación:** visto dos veces (pedidos 1101 y 1102), y el código lo explica.

## Repetido sobre la unión `e5dd659c1` (24 dic, copia local limpia: los paquetes 5b y 6 juntos)

Es lo que se va a subir. **Arreglados aquí:**

- **COM-19, AUT-1 y AUT-2 (la coma):** menú, pieza y depósito guardan lo que se escribe: «12,50» es $12.50, «25,00» es $25 y «1.250» pregunta. La cita C-4832 retuvo $25 al pedirla y los cobró al confirmarla.
- **COM-22:** el negocio responde una reseña y a quien la escribió le llega el aviso, que abre su reseña; editar la respuesta no avisa otra vez. Con la prueba `resena-respuesta-aviso` (20 comprobaciones).
- **AUT-60:** los avisos abren su pantalla. La prueba `avisos-abren` cae en dos enlaces de «puestos», pero no es un fallo de la app: usa un restaurante, y esos enlaces solo existen en un mercado de agricultores. En `mercado-agricultores-hzl` los dos abren bien.
- **AUT-43:** un negocio sin Cobros activados no pide ni promete depósito en su reserva.
- **BEL-7:** barbería nueva, teléfono ES: lo que tiene precio sale en su página; lo que no, queda en el panel con «Pon el precio».
- **POR-10, en Salud:** la cita C-4833 dice «Marcaron que no llegaste», avisa y no pide reseña.
- **FIE-1:** si vence el plazo con la hoja abierta no cancela, dice a la vista «Cancelar ahora cuesta $500.00» y al reabrir la hoja sale el costo nuevo (F-5101 ES, F-5102 EN).

**No vienen en la unión:** FIE-2, REN-1 a REN-10, CAT-7 y lo de Mercados, DOC-1 y 2, HOG-6 y 7, GUA-2 y AUT-48 a 50.

## Repetido sobre Servicios `902ccd2ca` (24 dic, copia local limpia)

**Arreglados** (teléfono ES y computadora EN):

- **BEL-1:** el recordatorio dice «es hoy a las 3:00 PM» para una cita de hoy, y «mañana» para una de mañana.
- **BEL-2:** si quitan a la persona elegida antes de enviar, no se pide la cita: «Esa persona ya no recibe citas. Elige otra».
- **BEL-3:** al cambiar la hora se guardan la persona y la nota nuevas. La página lo dice mientras el negocio contesta, y al aceptar queda así (C-4831 y C-4832).
- **BEL-6 y CIT-3:** al cerrar un feriado, y con «Cerrar por hoy», sale «Tienes 2 citas en ese horario», con cada una. Con «Guardar y resolver después», Hoy lo recuerda. «La atiendo igual» y «Proponer otra hora» avisan al cliente. «Cancelar y avisar» no se probó.
- **CIT-5:** con la disputa abierta, la cita dice que el banco la está revisando; perdida, que el banco ya devolvió el dinero.
- **CIT-6:** la cita y el aviso dicen «3 a 5 días hábiles».
- **Seguridad · S-95 y Seguridad · S-98:** repetidos; el resultado va aparte.

**Siguen igual en este commit:** BEL-5 (quitar a alguien no dice que tiene una cita, que queda confirmada a su nombre), BEL-9 y BEL-10. **Sin mirar aquí:** BEL-4, AUT-61 y AUT-85.

## Repetido sobre Comida 2 `22081b8f5` (24 dic, copia local limpia)

Va en la subida siguiente al Paquete 6. **Arreglados:**

- **COM-25:** al pagar, «Efectivo» sale solo donde el negocio lo tiene encendido. Vistas las cuatro combinaciones, al recoger y a domicilio, en teléfono ES y computadora EN. La prueba `pedido-salida-ui` pasa entera.
- **COM-26:** lista abierta a las 9:50 y «Proponer las 10:10 AM» tocado a las 9:55:03, ya en otro tramo: al cliente le llegan las 10:10 (pedido 1095). Visto una vez en pantalla.

## Repetido sobre Servicios `aed5612e6` (24 dic, copia local limpia)

- **BEL-4, arreglado** (teléfono ES y computadora EN). Quien solo va a domicilio pide la dirección y sin ella no se envía. Una fuera de su zona sale apagada, con «Fuera de la zona». Sin su radio, la página dice «Escríbele» y Hoy le recuerda ponerlo. El negocio ve «Zona aproximada · 1 mi» antes de confirmar, la dirección completa después, y deja de verla si se cancela (C-4831). Quien tiene local y también va a domicilio deja elegir; ese caso se vio hasta «Continuar», sin enviar.
- **BEL-5, a medias:** está la parte del servidor y faltan las pantallas. Con una cita viva (C-4832) ya no quita a la persona, pero vuelve a la lista sin decir nada. AUT-61 y AUT-85 van en la misma pieza y no se miraron.

## Repetido sobre Hogar 2 `dff9c7878` (24 dic, copia local limpia)

**Arreglados** (teléfono ES y computadora EN, salvo lo que se dice):

- **HOG-6:** con el mes cobrado, «Saltar la próxima» y «Pausar un mes» dejan en pie la visita pagada y quitan la siguiente. En pausa, la pantalla y el aviso lo dicen. Al cancelar el plan, la visita pagada sigue confirmada (planes 6100 y 6101).
- **S-88:** arreglado.
- **HGR-4:** a los 20 días de terminado el trabajo, la Ayuda dice «Under warranty until December 4, 2027», deja pedir que vuelvan sin cargo y se envía (H-5006). El negocio lee «Caso por garantía». Sin garantía sigue el plazo de 7 días. La pantalla se vio en computadora EN; el teléfono, con su prueba `garantia-se-reclama`, que pasa entera.
- **HGR-5:** al revisar el trabajo dice «Warranty · 12 months», la que puso el negocio en «Confianza y garantía» (C-4855, computadora EN).
- **GUA-2:** al borrar solo «Suele salir desde», «Hasta» se queda y no deja guardar hasta completar los dos o vaciarlos. El aviso lo dice dos veces en la misma frase: un detalle (solo en teléfono ES).

**Faltan, en su segunda entrega:** HOG-5, HOG-7, S-111 y HGR-6, 16 a 19, 31 y 32. En esta copia, HGR-6 sigue: «No se cobró nada» en una visita de plan ya cobrada (C-4831).

## Repetido sobre Servicios `50e124936` (24 dic, copia local limpia)

No es el commit final de Servicios. Teléfono ES y computadora EN, salvo lo que se dice.

- **BEL-5, arreglado:** al quitar a alguien con citas se abre la lista de las que quedan por decidir y la persona aparece como «Saliendo: faltan 2 citas». Se vio pasar una a otra persona, rechazar una solicitud y cancelar todas; a cada cliente le llega su aviso. Al quedar cero, la persona sale del equipo. Una solicitud suya ya no se puede confirmar sin pasarla antes.
- **AUT-61, arreglado:** al apagar Citas con una viva se pregunta qué hacer con ella. Hoy y Clientes siguen, también para el empleado que solo ve Hoy (esto último, solo en teléfono ES).
- **AUT-85, arreglado:** unas vacaciones (teléfono ES) y un cierre temporal del equipo (Super Admin, computadora ES) enseñan las citas de esos días. De dos citas a la misma hora, la que quedó con «La atiendo igual» recibe «es mañana» y la que está sin decidir no.
- **BEL-10, arreglado:** «No llegó» pregunta antes y se puede deshacer; al cliente le llega que fue un error (teléfono ES, el panel).
- **BEL-9, arreglado:** quien fue marcado sin haber depósito ya puede contestar «Sí fui», y el negocio le responde. Con depósito, los $10 volvieron cuando el negocio le dio la razón (C-4852).
- **POR-10, en pruebas de manejo:** al marcar «No vino» llega el aviso (D-8101 y D-8102). En visitas de inmuebles no se miró.
- **S-104:** arreglado.

### BEL-44 · El negocio acepta que sí fuiste y tu cita sigue diciendo que no llegaste · se nota

Dónde: `/cita/{número}`, después de «Sí fui» y de «Sí, sí llegó». Se ve, en rojo: «Marcaron que no llegaste… Si no fue así, pide ayuda aquí abajo», aunque la solicitud ya dice «Aceptaron que sí fuiste». Con depósito dice además «No se cobró nada», cuando se cobró y se devolvió. Se espera: que la cita diga lo que se resolvió.

**Comprobación:** Visto dos veces: sin depósito (computadora EN, C-4837) y con depósito (teléfono ES, C-4852). Sigue igual al cerrar la solicitud.

**Textos menores:** al resolver la última, la hoja cambia su título a «Reservas en días que cierras» aunque venga de quitar a alguien o de apagar Citas. Con «Aprobar citas al instante» encendido se sigue leyendo «Apagado: tú confirmas cada una». El aviso de la prueba de manejo manda a la Ayuda para decir que sí fuiste, y la Ayuda no tiene ese motivo; la página dice «escríbele por Mensaje».

## Repetido sobre Bienes raíces y Autos `0e45a17a8` (24 dic, copia local limpia)

Cliente en teléfono ES y computadora EN; el panel, en teléfono ES. La base recién sembrada no trae horas de visita ni de prueba: se pusieron a mano.

- **AUT-48, arreglado:** el teléfono del cliente y «Llamar» salen en el panel al confirmar, no antes. Visto en precalificación (D-8101 y D-8102), oferta por tu carro (D-8107) y precalificación con ITIN de Bienes Raíces (D-8108).
- **AUT-49, arreglado:** si el precio cambia con la hoja abierta, no se envía, lo dice y enseña el nuevo; al volver a enviar se guarda ese. Visto al subir ($13,163 → $14,223), al bajar ($7,863 → $7,333) y en dos rentas, en una con la renta y en otra con el depósito.
- **AUT-50, arreglado:** el GAP dice «La llamada · Gratis» y «Precio · $495», y la garantía extendida, $1,295.

## Repetido sobre Servicios `a5dd6df8b`, su commit final (24 dic, copia local limpia)

- **BEL-44, arreglado:** la cita dice «Quedó que sí fuiste» y lo que pasó con el dinero. Con depósito, «Te devolvimos $10 a tu tarjeta» (C-4833, teléfono ES); sin depósito, «Nothing was charged» (C-4832, computadora EN).
- **Los textos menores, arreglados:** la hoja mantiene «Reservas por decidir», el interruptor dice «Encendido: se confirman solas» y el aviso de la prueba de manejo manda a Mensaje.
- **BEL-5 y AUT-61, repetidos:** siguen bien, ahora también pasando una solicitud a otra persona.
- **Cancelar una cita con el cobro en disputa:** el panel dice que no se devuelve nada hasta que cierre el banco, y al cliente se le avisa igual. Al cerrarla, visto en tres citas de $10: ganada, vuelven $10; perdida entera, no se devuelve dos veces; perdida por $4, vuelven los otros $6. El cierre del banco se puso en la base, no llegó por Stripe.
- **Pasan enteras:** `cita-sin-perder`, `nada-suelto`, `belleza-domicilio`, `belleza-sin-cambios` y `cita-si-fui`.

## Repetido sobre el dinero de citas de Hogar y Auto, `d2041b088` (24 dic, copia local limpia)

Incluye `35ad729fc`. Equipo en computadora y teléfono; clientes en teléfono ES y computadora EN.

- **AUT-88 y HGR-42, arreglados.** En Transacciones, una cita con dos cobros y sin depósito ($1,325 y $139.80) trae «Devolver» y propone los $1,464.80. Se devolvieron $1,400 y después los $64.80 que quedaban; entonces el botón desaparece. La cola de ayuda y Soporte proponen también todo lo cobrado ($159, no solo los $50 de depósito). Al cliente la cita le dice lo que pagó y lo que volvió.
- **HGR-10, arreglado:** la emergencia cancelada dice quién la canceló, que ya no va nadie, y ofrece pedir otra (E-2131 en ES y EN, E-2132 y E-2134).
- **HGR-20, arreglado:** si el elegido dice «No puedo», la cita ofrece «Elegir otro presupuesto» y el otro sigue con su precio (Q-2150, C-4992).
- **Pasan enteras:** `tx-devolver-queda`, `solicitud-cerrada`, `solicitud-cerrada-ui`, `urgencia-precio`, `urgencia-precio-ui`, `visita-sin-cargo`, `hogar-visita-vista` y `cita-cuenta`.
- **Sin repetir por mí en pantalla:** HGR-14, 21, 22, 26, 40 y 41.

### SOP-1 · Soporte dice «ya se devolvieron $2,000» cuando no salió nada, y no deja devolver · se nota (nuevo)

Super Admin › Soporte › un caso con operación › «Resolver y devolver». Se escribe un monto mayor que lo que queda: «Puedes devolver hasta $1,464.80». Se corrige a $300 y contesta «Con este envío ya se devolvieron $2,000. No se devolvió nada más: actualiza la pantalla antes de hacer otra». No salió ningún dinero, y actualizar no lo arregla: esa persona del equipo ya no puede devolver desde ese caso, ni entrando en otro navegador. Debería decir el tope y aceptar el monto corregido.

Repetido en dos citas (TK-90001 en teléfono, TK-90002 en computadora) y en un pedido (TK-90003). La cola de ayuda y Transacciones sí aceptan el monto corregido, así que hay otro camino. El intento queda como fallido y el barrido no lo paga. Código: `lib/soporte-equipo.ts`, la comparación de monto (`fila.amount !== cents`) va antes de mirar si la fila falló, y la llave sigue abierta tras el «no». Llegó en `3ed35a7fc`; no está en `main`.

## Repetido sobre los arreglos de Auto y Hogar, `9440bf3a6` (24 dic, copia local limpia)

Reservas hechas en la app; estimados, llegadas y cierres, desde el panel en teléfono ES. La hora de las citas se adelantó en la base; los 15 minutos de espera de «No había nadie» fueron reales.

- **AUT-3, arreglado:** con la cita abierta, el estimado llega con lo necesario marcado y el botón dice «Aprobar». Las versiones 2 y 3 llegaron sin recargar, avisan del cambio y la 3 se aprobó (C-4839, computadora EN).
- **AUT-33, arreglado:** con $20 de depósito dice «Your $20 deposit is already paid: it comes off what you approve». Al no querer el arreglo de un diagnóstico de $60, se retienen los $40 que faltan (C-4841).
- **AUT-34, arreglado:** tras «No había nadie», la cita dice que nadie estaba y que el depósito se queda; ya no hay total por pagar ni reseña (C-4842).
- **AUT-42, arreglado:** los $95 se dicen en la ficha, la reserva, el panel y el botón «Pagar solo el diagnóstico · $95», y se cobran al entregar (C-4840, teléfono ES).
- **AUT-62, arreglado:** sin su punto en el mapa, la página dice «Todavía no atiende a domicilio» y ofrece «Llamar»; en Servicios, el dueño lee qué le falta y el botón lo lleva a ponerlo.
- **Pasan enteras:** `tu-dinero-cita`, `domicilio-sin-punto`, `visita-minimo`, `estimado-baja` y `cierre-con-ayuda`.

### AUT-90 · A domicilio, «No había nadie» se queda con el depósito al primer toque, sin preguntar ni poder deshacerlo · se nota (nuevo)

Panel › la cita, después de «Llegué» y los 15 minutos de espera. Un toque cierra la cita, el depósito de $20 se queda con el negocio y al cliente le llega «No te encontraron». Después solo queda «Escribirle». Está justo debajo de «Terminé». Debería preguntar antes, como ya hacen «No llegó» y el otro «No había nadie» desde BEL-10. Visto una vez en pantalla (C-4842) y confirmado en el código: `app/panel/Citas.tsx:458` manda el paso directo en vez de abrir la pregunta. Por el código, en Hogar sale el mismo botón; no lo he visto en pantalla. El cliente puede pedir ayuda desde su cita.

**Arreglado (25 dic):** ahora pregunta antes y dice qué pasa con el depósito, en Autos y en Hogar. Visto con `no-pude-entrar-ui` (103 comprobaciones; teléfono y computadora, ES y EN) en una copia de `claude/carril-hogar2`, que lleva ese arreglo. Repetido el mismo día sobre el commit servido, c7d9df4d3, en copia: en verde.

## Repetido sobre lo servido, `598ddd5fa` (24 dic: los paquetes 5b y 6)

**Cómo se miró.** El sandbox ya sirve este commit (lo dice `/api/salud`), pero sus páginas piden un inicio de sesión que esta sesión no tiene. Se repitió el **mismo commit en copia limpia**, en teléfono ES y computadora EN. Por decisión de la coordinación eso vale como «visto arreglado», y antes de dar por lista una categoría la mira el fundador en su teléfono.

**Comida · lo que frenaba:**

- **COM-19:** «12,50» y «12.50» guardan $12.50 y «9,99», $9.99. «1.250» pregunta y no guarda; un precio diez veces mayor pide confirmarlo. La página enseña $12.50.
- **COM-20:** al vencer el plazo, a la persona le llega «no contestó a tiempo tu pedido». Visto pagando en el local (1095), en efectivo con entrega (1096) y con tarjeta: se soltaron los $8.29 retenidos (1115).

**Comida · lo demás, arreglado:** COM-11 (1100), 12 y 18 (1098), 13, 14 (R-9320), 15 en «Nueva reservación» y su plazo, 16, 21 y 23 (1101), 24, el panel en inglés y «Rechazar» con motivo y confirmación (1102). COM-17 y COM-22, con sus pruebas. En el Super Admin, Transacciones enseña bien un pedido cobrado, uno rechazado con su motivo y su dinero liberado, y uno vencido. Pasan enteras `pedido-salida`, `pedido-salida-ui`, `resena-respuesta-aviso` y `fila-hoy-ui`.

**No vienen en esta subida:** COM-25 y COM-26 siguen igual.

**Los demás del 5b y el 6, arreglados:** AUT-1 (una pieza de «12,50» se cobra $12.50, C-4833), AUT-2 (depósito), AUT-43 (sin Cobros no se pide depósito), AUT-60 (`avisos-abren`, entera), BEL-7 (barbería nueva), POR-10 en Salud (C-4832) y FIE-1 (F-5103 ES y F-5104 EN).

**Sobre una base que viene de la versión anterior.** Se sembró con `7a0d1b811` (530 migraciones) y se subió a 670, como hizo el servidor. Ninguna operación ni pago anterior cambió de estado o de monto. COM-19 y COM-20 pasan igual, y un pedido con tarjeta llega de punta a punta (1096). Se abren bien un pedido, dos mesas y cuatro eventos privados que ya existían, y también Hoy y Transacciones. Los datos son de la semilla, no de la app anterior en uso.

**Lo que solo se puede ver en el sandbox:** el mapa de un pedido en camino (en la copia no hay mapas), las fotos servidas por nginx, los avisos al teléfono y la velocidad con Cloudflare delante.

## Repetido sobre `8896f236d` (24 dic, copia local limpia): SOP-1

**SOP-1 arreglado.** Va para la subida 8; no viajó en la 7 (repetido sobre `4c290b3e8`, el 25 dic: sigue igual que antes). En Soporte se escribe $2,000, dice el tope, se corrige y sale solo el monto corregido:

- Cita de un cobro, teléfono, en la misma hoja: $30 (C-4829).
- Pedido, computadora, en la misma hoja: $5 (1001).
- Cita de dos cobros, computadora: $130 en la misma hoja, completo entre los dos cobros (C-4823), y $50 tras recargar (C-4828).

En Transacciones, si la pasarela rechaza y se corrige el monto en la misma hoja, también sale: $130 de dos cobros en computadora (C-4820) y $40 en teléfono (C-4801). `tx-devolver-queda` y `sop7b` pasan enteras. Las citas son de la semilla, con sus cobros ajustados en la base para tener uno o dos.

## Mercados y rentas, sobre `9b057a77e` (24 dic, copia local limpia)

Va para la subida 7; en el sandbox todavía no está.

- **CAT-7 arreglado.** «Cancelar pedido» pregunta antes de cancelar. Al cancelar antes de que acepten, ya no salen pasos en verde: dice que se canceló y que se soltaron los $29.13. Visto en teléfono ES (M-6114) y computadora EN (M-6115).
- **Pedido del que no queda nada (M-6116):** se quitaron los dos productos y se mandó. Se cierra, suelta los $15.59 y lo dicen el panel, el aviso y la pantalla del cliente.
- **Envío encendido sin punto en el mapa:** la pantalla del pedido dice «Este mercado todavía no hace envíos por la app», ES y EN.
- **Con sus pruebas, enteras:** `mer0-dinero`, `mer0b-servidor`, `renta-devuelve` y `devolver-con-disputa`.

**No mirado en pantalla:** la cola de Ayuda con dos cobros (se mira en el commit unido a citas y Belleza, donde ese trozo cambia), los días tarde de una renta, la cuota ya pagada de un apartado, los minutos de más y la foto de «no había nadie».

## Ayuda con dos cobros, sobre `51fc6a69e` (24 dic, copia local limpia)

Unión de Mercados y rentas con citas y Belleza; va para la subida 7. Colas › Ayuda, con operaciones armadas en la base: un cobro de $30 y otro de $8. Los pedidos de comida solo tienen un cobro en la app; el segundo se puso para probar.

- **No sale dinero de más.** 138 carreras con cuatro o cinco envíos a la vez (Colas, Soporte y Transacciones) en pedido, mercado y cita, y 72 con dos personas en el mismo caso: ningún cobro pasó de lo cobrado, y lo anotado cuadró con la pasarela.
- **La cifra que ofrece la ficha se acepta** en los tres; en mercado y citas, también con uno de los cobros en disputa. Si hay otra devolución en camino, pide esperar. En pantalla: mercado, $30 «de un cobro; otros $8, desde Transacciones» (teléfono ES y computadora EN); cita, $38 y se aceptaron $35 repartidos (computadora EN).

### MER-60 · Mercado: al escribir de más, dice «hasta $8» cuando se pueden $30 · se nota (nuevo)

Ficha: «Hasta $30.00». Se escribe $35 y contesta «Puedes devolver hasta $8». Con el de $8 en disputa contesta que no se devuelve nada, y sí salen los $30. No sale dinero equivocado. Repetido en teléfono ES y computadora EN. Código: `app/admin/acciones-colas.ts`, el `order by` que elige el cobro cae en el más nuevo si ninguno alcanza; debería caer en el que más tiene.

**Visto arreglado en copia, `080bcd130` (24 dic).** Teléfono ES y computadora EN, con y sin el de $8 en disputa: $35 contesta «Puedes devolver hasta $30» y no sale nada; $30 sale entero, del cobro de $30. Servido con la 7: ver «Repetido sobre la 7».

### MER-61 · Dos personas del equipo deciden a la vez: dice «Stripe no pudo con el resto» y sí salió todo · menor (nuevo)

«Se devolvieron $38.00 de $38.00; Stripe no pudo con el resto». En una cita de dos cobros les puede salir a las dos y el caso queda abierto; repetir el mismo monto lo cierra sin devolver otra vez. Código: `lib/cobros.ts`, `ejecutarDevolucionPago` contesta que Stripe la rechazó cuando otra persona la terminó entre medias.

### MER-62 · Pedido de comida con algo ya devuelto por el caso: ofrece el resto y no lo acepta · menor (nuevo)

Con $5 ya devueltos por ese caso, la ficha ofrece lo que queda y al mandarlo contesta que se resuelva con $5. Mercado y citas ya lo dicen antes; falta igualar el pedido (`lib/admin-colas.ts`, `ya`).


## Mercados: un cobro ya revisado y el pedido se cierra después, sobre `62b9bc164`

Con los archivos reales y la base propia, sin pantalla: las dos versiones (`6a65c7423` y `62b9bc164`) con los mismos 42 cierres, 60 carreras de cierre, barridos y equipo a la vez, y disputas perdidas antes y después de cerrar. Ningún cobro devolvió más de lo cobrado. Sin cobro revisado, los 42 cierres salen iguales al centavo y con las mismas palabras. Su prueba `mercado-no-puede`: 54 de 54, y 12 vueltas más del bloque «nadie abrió» sin una roja. Tres cosas por arreglar:

### MER-63 · «Nadie abrió»: tocar la alerta vieja después de cerrar devuelve solo lo que el equipo iba a decidir · frena (nuevo)

Cobro de $22 revisado, se cierra por «nadie abrió» y no vuelve, como debe. Si el equipo escribe cualquier nota en la alerta vieja («Me hago cargo», «Reabrir», o «Reabrir» y «Resuelta»), la siguiente vuelta del barrido devuelve $19, y la alerta nueva sigue abierta pidiendo decidir. Si ya se devolvió por fuera, la persona cobra dos veces. Al cancelar el negocio pasa con las dos primeras ($22). Código: `lib/salida-tienda.ts:31`, el `max(n.at)`; debe mirar la última nota de antes del cierre.

### MER-64 · Pedido vencido en una tanda larga: el cliente no recibe el aviso de que venció · frena (nuevo)

Si el barrido de las deudas llega antes que el aviso, el que paga en el mercado no recibe nada (antes de este cambio sí). Con tarjeta recibe solo el del dinero. Código: `lib/mercado.ts:897`: la deuda se escribe también sin cobros, `decir` la da por dicha sin mandar nada y `voyADecirlo` contesta que ya se dijo.

### MER-65 · El banco devuelve una parte después de cerrar: la página resta esa parte dos veces · se nota (nuevo)

Cobro de $22 en revisión y el banco devuelve $5: quedan $17 y la página dice $12. Con $15: quedan $7 y dice «No se cobró nada» o que los $22 van en camino. No se mueve dinero. Código: `lib/mercado.ts:760`, `803` y `820`: `cobro_queda` ya trae restado lo del banco.

**MER-63, 64 y 65: vistos arreglados en copia, `023cd3d45` (25 dic).** Base nueva. Servidos con la 7: ver «Repetido sobre la 7».
- MER-63: 18 combinaciones de nota posterior y barrido, ninguna devuelve sola; la alerta nueva sigue abierta. Sin pantalla.
- MER-64: en una tanda larga, el que paga en el mercado recibe el aviso de vencido, una vez. Con tarjeta, solo el del dinero. Sin pantalla.
- MER-65: página del pedido en teléfono ES y computadora EN: con $5 del banco dice $17, con $15 dice $7.
- Se mantiene: 60 carreras sin nada de más y los 42 cierres sin cobro revisado, iguales. `mercado-no-puede` 167, `salidas-tienda` 258, `purga-devolucion` 55, `fusion-dinero` 32, sin rojas.
- Al borrar la cuenta, un cobro en revisión retiene el teléfono hasta que el equipo cierra su alerta, y no retiene el de otra persona.

## Repetido sobre lo servido, `576ed3d8e` (24 dic en Hazleton, copia limpia con base nueva)

Mismo commit que el sandbox, en copia: no se abrió el sandbox. Teléfono ES y computadora EN, salvo lo que se dice. Reservas, estimados y respuestas, hechos en la app; la hora de algunas citas se adelantó en la base. La espera de «No había nadie» fue real.

**Belleza: los 6 que quedaban, arreglados**

- **BEL-1:** «es hoy a las 8:15 PM» para una de hoy y «es mañana a las 11:00 AM» para una de mañana (teléfono ES).
- **BEL-2:** si quitan a la persona elegida antes de enviar, no nace la cita: «Esa persona ya no recibe citas. Elige otra» (teléfono ES).
- **BEL-3:** al cambiar la hora siguen la persona y la nota, mientras contestan y después de aceptar (C-4836, teléfono ES).
- **BEL-4:** pide la dirección y no deja seguir sin ella; el negocio ve «1 mi» y la dirección completa solo al confirmar (C-4983). Fuera de su zona no se puede elegir (computadora EN).
- **BEL-5:** al quitar a alguien se abren sus citas por decidir. Una se pasó a otra persona y otra se rechazó; cada cliente se enteró y la persona salió del equipo al quedar cero.
- **BEL-6, con CIT-3 y AUT-85:** al cerrar Navidad salen las citas de ese día. La que no se había decidido no recibió recordatorio; la de «La atiendo igual», sí. «Cancelar y avisar» llega al cliente con el motivo (C-4967): era lo que faltaba probar.

**Autos, arreglados:**

- **AUT-3:** lo necesario llega marcado y el botón aprueba. Si el taller manda otra versión mientras la persona aprueba, no se retiene nada: enseña la nueva y pide mirarla ($212 a $265, C-4984, computadora EN).
- **AUT-33:** «Your $20 deposit is already paid»; al no querer el arreglo se retienen los $40 que faltan (C-4986, computadora EN).
- **AUT-34:** dice que no había nadie y que el depósito se queda, sin total por pagar ni reseña (C-4987, computadora EN).
- **AUT-42:** los $95 se dicen antes, se retienen al elegir solo el diagnóstico y se cobran al entregar (C-4985, teléfono ES).
- **AUT-61:** al apagar Citas salen las 2 vivas, y Hoy sigue, también para el empleado (teléfono ES).
- **AUT-62:** sin punto en el mapa, «Todavía no atiende a domicilio» y «Llamar»; el dueño lee qué le falta.

**AUT-88 y HGR-42, arreglados:** de los $95 sin depósito se devolvieron $14 (computadora) y los $81 que quedaban (teléfono); el cliente lo lee en su cita. En Hogar, $100 de $203.75 (C-4950, cita de una prueba, computadora ES).

**Pruebas automáticas:** 19 archivos de citas, equipo, domicilio y devoluciones en verde, sin ninguna roja.

### BEL-45 · En una cita a domicilio, el negocio lee «Cobras en el local $25» · se nota

Dónde: la cita confirmada en el panel (C-4983, teléfono ES). El cliente sí lee que paga al terminar la visita. `app/panel/Citas.tsx:527`. Visto 1 vez.

### BEL-46 · Un barbero que solo va a domicilio, con Citas apagado, dice «Sin cita: llegas y esperas turno» · se nota

Dónde: Servicios de su página (`fade-factory`, teléfono ES). No hay local al que llegar. Visto 1 vez, con el negocio cambiado a «solo a domicilio» en la base.

### AUT-91 · Transacciones sigue diciendo «comisión $7.60» con todo devuelto · se nota

Dónde: Super Admin, una cita sin depósito devuelta entera (C-4985). El negocio sí lee bien su cuenta: ahí ya no hay comisión. Visto en computadora y teléfono, ES.

### Belleza · qué mirar en el teléfono (para el fundador)

1. Reserva en una barbería, elige a alguien y escribe una nota. Ya confirmada, toca «Cambiar hora»: tienen que seguir la persona y la nota.
2. Reserva a domicilio: no deja seguir sin la dirección.
3. En el panel, quita del equipo a alguien con citas: se abre la lista para decidir cada una.
4. En Horario, marca cerrado un feriado con citas: sale cada cita, con «La atiendo igual» o «Cancelar y avisar».
5. Apaga Citas con una cita viva: Hoy sigue y la cita se puede atender.

## Repetido sobre lo servido, `22915a42b` (25 dic, copia local limpia, 753 migraciones)

Cliente en teléfono ES y computadora EN; el panel, en teléfono ES. Las horas de prueba de manejo se pusieron a mano, porque la semilla no trae.

- **AUT-48, arreglado:** antes de confirmar dice «su número sale cuando confirmas»; al confirmar salen el teléfono y «Llamar». Visto en el GAP (D-8101), la garantía (D-8102), la oferta por tu carro (D-8105) y la precalificación con ITIN (D-8106). [Captura](revision-capturas/aut-48-telefono.png)
- **AUT-49, arreglado:** si el precio cambia con la hoja abierta, no se envía, lo dice y enseña el nuevo; al enviar otra vez se guarda ese. Visto al subir ($13,163 → $14,223, D-8103) y al bajar ($7,863 → $7,333, D-8104). Las rentas no se repitieron enteras aquí. [Captura](revision-capturas/aut-49-precio.png)
- **AUT-50, arreglado:** «La llamada · Gratis» y «Precio · $495» en el GAP; $1,295 en la garantía; la grúa dice «Pregunta el precio». [Garantía](revision-capturas/aut-50-garantia.png) · [GAP en computadora](revision-capturas/aut-50-gap-computadora.png)

Con estos tres, los 14 que frenaban Autos están vistos arreglados. Los otros 11 se vieron sobre lo servido antes (598ddd5fa y 576ed3d8e) y no se repitieron aquí.

### Autos · qué mirar en el teléfono

1. Un concesionario, un carro, «Prueba de manejo»: el precio en la puerta es el mismo en la ficha y al revisar.
2. Primer Carro, GAP: la llamada dice «Gratis» y el precio, $495.
3. En su panel, esa solicitud: sin teléfono antes de confirmar; con teléfono y «Llamar» después.
4. Un taller manda un estimado: el cliente lo abre, elige arreglos y el botón dice lo mismo que se retiene.
5. Un diagnóstico sin aprobar ningún arreglo: al cerrar, se paga solo el diagnóstico.

## Repetido sobre la 7, `4c290b3e8` (25 dic, mismo commit, en copia)

Mismo commit que el sandbox, en copia con base nueva: no se abrió el sandbox. Teléfono ES y computadora EN. Los pedidos, los cobros y la parte que devuelve el banco se pusieron en la base; lo demás se hizo en la app.

**Arreglados:**

- **CAT-7:** «Cancelar» pregunta antes, y al confirmar el pedido sale cancelado, sin la línea de pasos y con «No se cobró nada». En el panel ya no dice «Total real».
- **MER-60:** con un cobro de $30 y otro de $8, $35 contesta «Puedes devolver hasta $30» y $30 sale entero, del cobro de $30.
- **MER-65:** nadie abrió y el cobro de $22 está en revisión: con $5 devueltos por el banco dice $17, y con $15 dice $7.
- **MER-63 y MER-64:** sin pantalla. `mercado-no-puede` 167, `salidas-tienda` 258, `purga-devolucion` 55 y `fusion-dinero` 32, sin rojas.
- **DOC-1:** un consultorio que solo atiende con seguro dice «Solo con seguro».
- **DOC-2:** «Agregar otro seguro» abre el formulario al primer toque.
- **FIE-2:** `dj-el-cibaeno`, sin Cobros, dice «No pide» y «sin depósito»; ya no habla de retener.
- **FIE-1 y REN-1 a REN-10:** ya vistos en pantalla antes; aquí, sus pruebas (`fi1a-*`, `renta4f`, `renta-devuelve`, `s70-renta`), sin rojas.

**Sigue sin servir: SOP-1.** Se escribe $2,000, dice el tope, y al corregir a $20 contesta que «ya se devolvieron $2,000» y no sale nada, en ES y EN. Su arreglo (`8896f236d`) está en `19a8acf86`, la 8. Mientras tanto, la cola de ayuda sí acepta el monto corregido.

**SOP-1, arreglado en lo servido (la 8, `f1d61d168`, mismo commit, en copia; 26 dic).** ES y EN: con $2,000 dice «Puedes devolver hasta $30»; al corregir a $20 salen $20 y así queda escrito.

GUA-2, HOG-6 y HOG-7 van con Hogar 2.
