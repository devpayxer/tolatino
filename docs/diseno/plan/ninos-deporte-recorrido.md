# Niños y Deporte — recorrido en pantalla con el pedido completo (23 dic)

**Qué es:** lo que se vio al recorrer Niños y Deporte de punta a punta: cliente, negocio y su equipo, y Super Admin, en teléfono y computadora, en ES y EN. Se probó con cobro, cambio de grupo, cancelación y devolución.
- **Contra qué se midió:** las reglas de `fase4-edu-ninos-deporte.md`: §1c (líneas fijas), §3 (dinero y datos de los niños) y §4 (bloques 4ea a 4eg).
- **Dónde corrió:** base local con el build de `main` 204bd036.
- **Qué no es:** no cambia código ni el plan de la fase 4.
- **Rutas:** desde `apps/web/`.

**Lo que se dejó fuera:**
- **Lo privado:** cuatro puntos de dinero, permisos y datos de los niños se mandaron por privado a la coordinadora. Aquí no se describen. Hay que arreglarlos antes de abrir.
- **Lo que no se pudo ver:** se dice al final.

## En corto
- **El dinero de una inscripción funciona** en el camino normal, mirado en la pantalla y en `payments`:
  - retener la matrícula, cobrar al confirmar;
  - otro grupo: «Aceptar» cobra y «No me sirve» libera;
  - no hay cupo o nadie contesta: se libera;
  - el cliente cancela antes de empezar: devolución exacta; después, se queda la matrícula;
  - el grupo no abre: devolución a todos, con motivo obligatorio;
  - el precio queda copiado; nada se cobra en mes, semana, clase u hora;
  - la primera clase gratis sale una sola vez.
- **Los datos de los niños cumplen §3:**
  - se pide lo justo y no lo prohibido;
  - va cifrado y solo lo ven el padre o la madre y el panel;
  - el Super Admin no lo ve;
  - los avisos no llevan el nombre ni la nota;
  - se borra a los 30 días.
- **Lo que falla**, aparte de lo privado:
  - lo que la pantalla dice del dinero después de cancelar o devolver;
  - la cuota de inscripción de Deporte, que no se ve al firmar;
  - las líneas fijas de §1c, que solo salen en la ficha;
  - la concordancia del español («la depósito», «Elige el temporada»);
  - textos de cita y de membresía donde no tocan;
  - el panel en inglés.

## 1. Lo que funciona como dice el plan (visto)
| Regla | Visto |
|---|---|
| §3 Al enviar | matrícula retenida en pantalla y en la base (I-4101: held 2000); el cupo se aparta |
| §3 `reply_h` | 24 h, y nunca después del inicio menos 12 h (I-4126) |
| §3 La confirman | se cobra (captured 2000; comisión del 8 %); el cliente y el panel dicen «cobrada» |
| §3 Otro grupo | «Aceptar» cobra y mueve el cupo (I-4106); «No me sirve» libera (I-4107) |
| §3 No hay cupo y sin respuesta | se libera completo (I-4110, I-4111) |
| §3 Cancela el cliente | antes de empezar, devolución exacta (I-4101); después, se queda la matrícula y se dice antes (I-4106) |
| §3 El grupo no abre | sin motivo el botón está apagado; con motivo, lo cobrado se devuelve y lo retenido se libera (I-4116, I-4119) |
| §3 El negocio cancela una | motivo obligatorio; se devuelve todo; el cliente ve el motivo (I-4125) |
| §3 Precio cerrado | cambiar el precio y la matrícula no toca lo ya enviado |
| §6 #3 Plan por escrito | 3 pagos que suman el resto, con casilla; nada a la tarjeta |
| §3 mes, semana, clase, hora | $0 en la app y sin tarjeta; la primera clase gratis una sola vez |
| §3 Datos del niño | se pide nombre, edad y nota; nunca fecha de nacimiento, foto, alergias, medicinas, Medicaid ni la lista de quién recoge. Va con «No escribas datos médicos aquí», cifrado, con `purge_at`, sin nombre en los avisos, y el Super Admin no lo ve |
| §1c Licencia | con la licencia vencida, el chip, el filtro y la ficha caen |
| CCIS y Head Start | «Gratis si calificas»; no se piden ingresos ni número de caso |
| Lista de espera | llenar, anotarse, ofrecer e inscribir; los cupos por edad nunca quedan en negativo |
| Membresía | contrato y lo que cuesta salirse antes de firmar; «Cancelar mi membresía» deja la fecha en la base |
| Ligas | por equipo y por jugador, con tarjeta |
| Reseñas | verificadas; las de Niños sin fotos |
| Super Admin | Transacciones con «devuelto» y «liberado» y su causa, sin datos del niño; cola de Ayuda con «Resolver y devolver»; 360; analítica |
| Revisión CAT-1 | en computadora, el servicio elegido queda en la tarjeta de la derecha |

## 2. Lo que falla

### Alta (dinero dicho mal o promesa rota)
| # | Qué | Dónde |
|---|---|---|
| ND-1 | **Una inscripción cancelada, rechazada o vencida sigue mostrando lo que «queda por pagar»** («El resto $90 en la escuela el primer día», el plan «Pago 1, 2 y 3»). Tras una devolución del equipo en una inscripción viva, «El resto» no cambia ni se explica | `app/(app)/insc/[num]/InscEstado.tsx:81`, `:126` |
| ND-2 | **La cuota de inscripción de Deporte no se ve al firmar.** La ficha dice «Inscripción $30 · una vez», pero «Revisa y envía» dice $95 al mes, «HOY PAGAS $0» y «Solo se cobra lo que ves aquí». No se copia en la inscripción ni sale en `/insc` ni en el panel. Va contra §1c («la cuota es la que ves») | `lib/inscripciones.ts:278-279` (copia `contract_m` y `cancel_fee_cents`, no `signup_cents`) |
| ND-3 | **Las líneas fijas de §1c solo salen en la ficha:** faltan en la hoja del servicio, en los 3 pasos, en «Revisa y envía», en el estado y en el buscador. Además, karate, natación, fútbol, música, lactancia, terapias y campamento llevan la línea de guardería («Toda guardería muestra su licencia del estado») | `app/(app)/n/[id]/Insc.tsx:30` |
| ND-4 | **Mi cuenta › Citas y reservas solo lista la inscripción viva, sin monto.** Las canceladas, devueltas o vencidas no salen («0 pasadas»). Cuenta › Pagos sí las dice bien | Mi cuenta |
| ND-5 | **Revisión POR-2:** quitar la tarjeta que tiene una retención viva no avisa: «Lo que ya pagaste no cambia». Al confirmar, se cobra igual (captured 2000, I-4124). Es normal cobrar después en una tarjeta autorizada; lo que falla es lo que se dice. Toca a todas las categorías | `app/(app)/pago/acciones.ts:49-66`; `app/(app)/cuenta/pagos/Pagos.tsx:20` |
| ND-6 | **Revisión CAT-2:** el grupo se cancela y se devuelve, y la página abierta sigue en «CONFIRMADA · $30 COBRADA» hasta recargar (I-4116) | `InscEstado.tsx` |
| ND-7 | **La guardería por semana usa el trámite de membresía de gimnasio:** dice «Cancelar mi membresía», «Pediste la baja» y manda el aviso «Membresía cancelada». El cupo no vuelve hasta que el lugar confirma o pasan 72 h | `InscEstado.tsx`; avisos `insc_*` |
| ND-8 | **El campo «Escuela · solo si los recogen ahí» sale en todo programa de Niños**, no solo en after school, y el servidor lo guarda en cualquier tipo | `app/(app)/n/[id]/inscribirme/Inscribirme.tsx:129`; `lib/ninos-privado.ts:34` |

### Media
- **Ayuda de una inscripción:**
  - ofrece «Cancelar mi membresía» en una liga;
  - dice «Total: $20 · en la app $20» en una inscripción de $60;
  - pone un ejemplo de barbería («pedí un fade bajo»);
  - con el depósito retenido en una cancelada, solo da el motivo «Otra cosa».
- **Textos de cita en la Ayuda:**
  - el cliente lee «To'Latino revisa la cita»;
  - el Super Admin ve «cita I-…» y plantillas de cita;
  - la devolución queda con el motivo «Ayuda con la cita»;
  - la reseña dice «VERIFICADA · CON CITA».
- **Concordancia y nombres del dinero:**
  - «la depósito no se devuelve», «Tu depósito está retenida», «DEPÓSITO · COBRADA», «Elige el temporada», «Elige el sesión»;
  - «TEMPORADA» para una membresía o una clase suelta, y «SESIÓN» para una clase mensual;
  - el cliente lee «inscripción» o «depósito» donde el panel dice «matrícula»;
  - en una liga se dice «escuela» («Se queda con la escuela»; en inglés, «Kept by the school»).
- **Lo que la propuesta de «otro grupo» afirma:** «Ese grupo ya no está libre», aunque el pedido tuviera cupo. Debe decir «El lugar te propone otro grupo» (`InscEstado.tsx:61`).
- **El panel no cuadra consigo mismo:**
  - Hoy dice «Nada pendiente» y debajo «INSCRIPCIONES QUE ESPERAN TU RESPUESTA · 1»;
  - cancelar un grupo cuenta «(1 personas)» cuando hay 2 (la pendiente no cuenta) y no enseña el resultado de las devoluciones;
  - el grupo cancelado desaparece sin historial.
- **Cuidado (guardería y cuidado en casa):**
  - la hoja enseña horarios con «8 cupos» propios mientras la ficha dice «Quedan 2 cupos», y al inscribirse solo se elige la edad;
  - ya confirmada, sigue diciendo «Empiezas cuando te confirmen».
- **Clases de hoy:** una clase o cita de hoy con hora futura no se puede pedir: el paso 2 no la lista y el barrido la marca «empezó» desde la medianoche (`lib/inscripciones.ts:84-90`, `:757`). Un pase de un día de mañana temprano se ofrece y solo al enviar dice que es muy pronto.
- **Membresías en el panel:**
  - el detalle no enseña el contrato ni lo que cuesta salirse que firmó ese cliente, ni siquiera al confirmar la baja;
  - «Cuidan a los niños durante la clase» se guarda y filtra, pero la ficha no lo dice.
- **Permisos del panel:** en un negocio que solo inscribe, el empleado con «Hoy y pedidos» no llega a Hoy ni a Inscripciones. El resto del permiso va por privado.
- **Super Admin:**
  - una inscripción confirmada que empieza en junio sale «EN CURSO»;
  - la fecha sale cruda («2027-06-06»);
  - una terminada sale a la vez «TERMINADO» y «en curso»;
  - no hay línea de tiempo.
- **Super Admin en inglés:** «What it sells» de Niños y Deporte queda en español («MEMBRESÍAS Y CONTRATO», «Licencia del DHS verificada», «Quedan 3 cupos»…) y enseña el código interno «type clase / gym / liga».
- **Revisión, «Clientes» vacío:** con inscripciones pendientes, «Clients» dice «No bookings yet».
- **Ficha Pro a 1360 px:** el bloque «¿Desde qué edad? / Próximo grupo» y el título «Clases» salen dos veces. La galería de 3 fotos deja dos cuadros vacíos.
- **Revisión ADM-6 y POR-1, sin señal:**
  - en el panel, «Mensualidad +», «12 meses», «Confirmar la cancelación» y «Sí, cancelar y devolver a todos» no hacen nada y no dicen nada;
  - en el cliente, «Inscribirme» desde la hoja lleva a la página de error del navegador;
  - enviar y cancelar sí dicen «Revisa tu conexión».

### Baja
- **Plurales:** «1 inscritos», «1 cupos libres», «1 reseñas», «1 FOTOS», «1 open groups».
- **Erratas:** «PARA para su hijo o hija»; en inglés el cliente sin nombre sale como «Cliente».
- **Mensajes que no tocan:**
  - la guardería por semana dice «La matrícula se cobra al confirmar», aunque no tiene matrícula;
  - cancelar un grupo sin nada cobrado habla de «devolver a todos»;
  - un servicio sin grupos dice «Todavía no hay grupos con fecha» y enseguida «No hay cupo ahora».
- **Nombres de botón:** «Inscribirme» para rentar una cancha por hora; el pase de un día sale como «$8/clase».
- **Panel que no cuadra:** la herramienta dice «1 already enrolled» (es una solicitud) y el tablero, «0 enrolled».
- **Negocios a domicilio:** muestran «— MI» en la distancia.
- **Por confirmar:** Aventura Pocono (a 6.5 mi) no sale en `/c/deporte`; puede ser el radio de 5 mi.

## 3. Lo que no se pudo ver
- **Avisos neutros de Terapias y Lactancia:** el código usa «una inscripción» si el tipo es terapia o familia (`lib/inscripciones.ts:63`, `:363`). No se comprobó que lactancia caiga en «familia».
- **La comisión devuelta en proporción:** el Super Admin la descuenta, pero `refunds` no tiene columnas de comisión para cuadrarla.
- **Las fotos públicas de un negocio de Niños por la cola Medios.**
- **El vencimiento del plazo para pedir Ayuda.**

## 4. Datos de ejemplo
- **Sin cuenta de cobros en la semilla:** Liga Latina, Softbol, Liga Infantil, Natación y Karate no la traen, así que no ofrecen tarjeta. Para probar se les puso una simulada en la base local.
- **Cuidado en casa:** Doña Carmen viene sin la marca de «trabaja desde casa». Ver lo privado.

## Cómo se hizo
- **Recorridos:** cinco con Sonnet, cada uno con sus negocios y su teléfono de prueba:
  1. dinero de un curso con matrícula (Liga Infantil, Natación);
  2. datos de los niños y cuidado (Doña Carmen, Nana Maritza, Head Start);
  3. membresías y clases (Hierro CrossFit, Cuerpo en Balance);
  4. ligas, Ayuda y reseñas (Liga Latina, Softbol, Karate Kids);
  5. todo lo demás en ES y EN.
- **Crítico:** uno con Opus reprodujo en pantalla lo de dinero y lo de datos de los niños, lo confirmó en el código y resolvió una contradicción entre recorridos: la escuela sale en todo Niños.
- **Puntos de Revisión incluidos:** CAT-1, CAT-2, ADM-6, POR-1 y POR-2.
- **Lo privado:** quien orquesta confirmó en el código los tres primeros puntos y se mandaron por privado a la coordinadora.
- **Capturas:** quedaron en la máquina de la sesión. La base local guarda las inscripciones I-4101 a I-4130 como prueba.
