# Revisión de Autos en pantalla (taller, llantas, grúa, piezas, flotas, a domicilio) · 23 dic 2026

Hecha sobre la app del commit 204bd036, lo que hoy está servido, en local, con datos de ejemplo y cobros simulados. Tres ayudantes la recorrieron y otros tres intentaron refutar cada punto.
**62 puntos: 3 graves, 30 importantes y 29 menores.** Uno quedó refutado y no está aquí. Lo que no está en esta lista se entregó aparte. No repite los 13 de «Auto» de la revisión de Hogar ni lo del plazo del negocio.
No es una revisión de permisos. VISTO = en pantalla; VISTO CON DATOS PUESTOS = con parte puesta por SQL; LEÍDO = solo en el código. Los números C-, E-, P-, Q- y los archivos `.cjs` y `.png` son de la base y la carpeta de prueba, que no se guardan: los pasos bastan para repetirlo. Ocho capturas, en [revision-autos-23dic.jpg](revision-autos-23dic.jpg).

## Por dónde empezar
1. **Cotizaciones, en un mismo arreglo:** campo-1 y campo-14 (sin los dos, el cliente no llega a la cita), y campo-8 y dinero-7 (el total que dice después).
2. **Urgencias, en un mismo arreglo:** campo-2, campo-3, campo-5, campo-6, campo-7, verif-campo-1, mesa-6 y mesa-8.
3. **El estimado abierto en el teléfono:** dinero-2 y dinero-3 salen de la misma línea.
4. **Precios que no son:** mesa-2 (llantas), verif-mesa-1 (precio ya puesto) y dinero-1 («Aprobado» sin aprobar).

## Preguntas para el fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | En una urgencia se prometen 60 minutos y «No llegó» se puede marcar a las 2 horas. ¿Cuándo? (campo-4) | A los 15 minutos de pasar la hora prometida |
| 2 | El cliente no llega al taller: ¿el depósito se queda con el taller, como dice la reserva? (dinero-4) | Sí, con un botón «No llegó» y un plazo para que el cliente lo dispute |
| 3 | Si al llegar la grúa el trabajo es otro, ¿puede proponer otro precio? (campo-15) | Sí, y solo vale si el cliente lo aprueba en la app |

## Pasa también en Hogar
- **Visto, con datos puestos:** dinero-1, dinero-2 y dinero-3.
- **Leído en el código:** campo-1 (28 subcategorías con el catálogo encendido), campo-7, campo-8, dinero-5, dinero-7, dinero-9, verif-campo-1, verif-dinero-2 y mesa-6, y varios menores: lo dice cada punto.

## Sin probar
Depósito y tarjeta en una cita nacida de una cotización · una autopista con las calles reales (campo-13) · marcar «No llegó» y «Terminé» en una urgencia por segunda vez · campo-1 con botones en las otras 8 subcategorías · cerrar un caso de Ayuda desde el Super Admin · colas de licencias y estafa · renovar una retención a los 7 días · «No me atendieron» sin respuesta · el botón «Ya lo hice» de un recordatorio · el panel de una cita en inglés y en computadora.

## Lo que está bien
Los cobros, retenciones, devoluciones y comisiones revisados cuadran con el libro y con la pasarela simulada · cambiar la franja a domicilio, de punta a punta · la Ayuda con la cita hasta que llega al equipo · el recordatorio y el historial que nacen al entregar · cotizar, pieza, flota, traslado y urgencia en inglés y en computadora.

## Graves (3)

### campo-1 · Quien elige una cotización de carrocería, pintura, traslado o flota no puede reservarla: el botón lo devuelve a «Cotizar»
- **Pasos:** 1) Pide a hasta 3 (o un pre-estimado con fotos) un servicio de Hojalatería (16), Flotas (30) o Traslado (39). 2) El negocio responde con un rango. 3) En /pre/Q-… toca «Reservar con este» (o en /pre/P-… «Reservar con este pre-estimado»).
- **Pasa:** Se abre la hoja del servicio con «Se cotiza · ¿Quieres comparar? · Pedir a hasta 3 · TOTAL Se cotiza · Cotizar». No hay «Reservar». «Cotizar» abre otro formulario en blanco («Pre-estimado con fotos… TE FALTA»). Da vueltas y nunca llega a la cita.
- **Debía:** Ir a «Tu carro → día y hora» con la cotización elegida.
- **Dónde:** `apps/web/app/(app)/n/[id]/Oficios.tsx:93` (`cotizarSolo = acc === "cotizar"` no mira `pre`, aunque `modoDe` lo recibe y las llantas sí lo miran en la 101) y `:292`. Por la tabla de perfiles, el botón «cotizar» lo tienen 16, 17, 18, 19, 21, 25, 26, 27, 28, 30 y 39.
- **Arreglo propuesto:** Con `pre` de ese servicio, `modoDe` no aplica `cotizarSolo` y la hoja reserva. Mejor: «Reservar con este» va directo a `/n/…/visita?s=…&pre=…`. La prueba debe tocar el botón y llegar a la cita.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO, solo con botones, desde «Reservar con este (pre-estimado)». Hojalatería (P-2129, P-2131) y Traslado (Q-2130, Q-2132), en teléfono y en computadora; Pintura (P-2134) en teléfono. Guiones 02 y 03; capturas c1-tel16-hoja, c1-tel39-hoja, c1-pc16-hoja, c1-pc39-hoja.
  - **Texto:** la dirección trae `&pre=P-2129` y la hoja dice «Se cotiza · … · ¿Quieres comparar? · Pedir a hasta 3 · TOTAL Se cotiza · Cotizar». «Cotizar» abre `/preestimado?s=1120`, sin `pre`, con el formulario vacío.
  - **Dónde:** `app/(app)/n/[id]/Oficios.tsx:85` (accionDe) y `:93` (cotizarSolo no mira `pre`); empuja a /preestimado la rama `if (cotizarSolo)` de `go`. Entradas: `pre/[num]/SolicitudAuto.tsx:76` y `Solicitud.tsx:84`.
  - **Alcance exacto:** 11 subcategorías de Auto (16, 17, 18, 19, 21, 25–28, 30, 39), y en ellas solo los servicios «desde» y «se cotiza» (`PRE_K`, oficios-texto.ts:53). Los de precio fijo se reservan bien.
  - **Hogar:** hoy no le pasa, porque su catálogo está apagado (`categories.catalog_on = f`) y sus servicios nacen sin subcategoría. El mismo código le pegaría a 28 subcategorías de Hogar con botón «cotizar» el día que se encienda (LEÍDO; el intento en pantalla, guion 05, no dio servicios). Arreglar antes de encenderlo.

### campo-2 · La urgencia toma el precio del servicio de grúa más barato: el remolque de $120 se pide y se cita a $45 como «Paso de corriente»
- **Pasos:** 1) Negocio nuevo con Grúas y Auxilio, 24 h, precios: Remolque local $120, plataforma $160, paso de corriente $45, llanta $65, gasolina $55. No marcar «Qué urgencias atiendes» (así nace). 2) En la ficha, «Remolque local $120 · Pedir ahora». 3) Pedir Remolque. 4) El negocio acepta.
- **Pasa:** «Puede ir 1 negocio Pro 24/7 · SALIDA $45». El panel dice «Remolque · TU SALIDA $45». La cita dice «SERVICIO Paso de corriente · TOTAL $45». Con Ponchadura pasa igual: $45 y «Paso de corriente» en vez de $65.
- **Debía:** El precio y el nombre del servicio que hace ese trabajo. La pantalla promete «al precio de salida que ves antes de pedir».
- **Dónde:** `apps/web/lib/solicitudes.ts:1163-1166`: sin claves «u:» cualquier servicio de grúa vale para cualquier tipo y gana `i.price_cents`. El alta deja `sym` vacío, y `app/panel/Oficios.tsx:203` dice «Si no marcas ninguna, recibes las de tus especialidades», que suena a que está bien así.
- **Arreglo propuesto:** Que cada plantilla de grúa nazca con su tipo (remolque → u:grua, paso de corriente → u:corriente…) y rellenar los ya creados. Sin tipo, elegir solo dentro de la subcategoría del servicio y nunca «el más barato de todos».
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO. Negocio del alta real, Pro y 24 h de nacimiento, sin más SQL que el punto. Guion 04; capturas c2-panel, c2-panel-cita, c2-cita.
  - **Texto:** ficha «Remolque local | $120 | Pedir ahora» → panel «Remolque | TU SALIDA $45» → «Llega en unos 60 min. Salida $45» → cita «SERVICIO Paso de corriente · TOTAL $45».
  - **Dónde:** `lib/solicitudes.ts:1163-1166`. El precio pasa a la cita en el `insert` de `emergenciaAceptar`.
  - **¿Decisión?** La ayuda sí quiso «si no marcas ninguna, recibes las de tus especialidades» (panel-urgencias-de-auto.md). Eso decide QUÉ urgencias llegan, no el precio: la misma ayuda promete «tu salida (el precio que pusiste a ese servicio)».
  - **Salida que ya existe:** si el dueño marca el tipo en su servicio, el orden de la 1166 lo elige bien. Nadie se lo dice.

### campo-3 · Si la grúa cancela o no llega, a la persona varada se le ofrece «Buscar otra hora» en el mismo negocio que la dejó
- **Pasos:** 1) Pedir remolque; un negocio acepta. 2a) El negocio cancela en camino, o 2b) no llega y el cliente marca «No llegó».
- **Pasa:** «El negocio canceló tu cita. «Se me ponchó la grúa». No se cobró nada.» o «Nadie llegó». El único botón grande es «Buscar otra hora», que abre la ficha de ese mismo negocio; «Llamar» también lo llama a él. No hay «Pedir ayuda otra vez», ni la lista «Llama directo», ni la línea del 911. El otro negocio que podía ir no se vuelve a enterar. /pre/E-… sigue en «ACEPTÓ · VA EN CAMINO… Llega en unos 60 min» (eso es hogar-negocio-4; en Autos pasa también si cancela el cliente, si no llegan y con el trabajo ya terminado).
- **Debía:** Volver a buscar con el mismo lugar, vehículo y destino, sin el que canceló, y la lista para llamar, como cuando nadie acepta.
- **Dónde:** `apps/web/app/(app)/cita/[num]/Estado.tsx:365`; `app/(app)/pre/[num]/Solicitud.tsx:69` (`taken` = en camino, sin mirar la cita).
- **Arreglo propuesto:** En una cita nacida de una urgencia, cambiar ese botón por «Pedir ayuda otra vez» (reenvía a los demás) y mostrar «Llama directo» y el 911. El aviso «El negocio canceló tu cita» debe llevar ahí.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO, cancelando con botones en el panel (C-4872). Guion 07; capturas c3-cita, c3-pre, c3-otra.
  - **Texto:** «El negocio canceló tu cita | «Se me ponchó la grúa». No se cobró nada.», botones «Buscar otra hora / Llamar / Mensaje»; no aparece el 911. «Buscar otra hora» lleva a `/n/verif-grua-7561?tab=svc`, el mismo negocio. /pre/E-2137 sigue en «ACEPTÓ · VA EN CAMINO … Llega en unos 60 min».
  - **Conocido:** lo de /pre es hogar-negocio-4. Lo nuevo es la salida desde la cita.
  - **Dónde:** `cita/[num]/Estado.tsx:229` (`otra`) y `:365`.
  - «No llegó» en una urgencia no lo repetí; en una cita a domicilio normal sí (abajo) y da la misma pantalla y el mismo botón.

## Importantes (30)

### campo-4 · En una urgencia prometen llegar en 60 min, pero «No llegó» solo se puede marcar a las 2 horas
- **Pasos:** Pedir y que acepten a las 4:41 PM.
- **Pasa:** «Llega en unos 60 min», y en la cita «Si nadie llega, podrás marcarlo desde las 6:41 PM.» No explica qué hacer mientras tanto, aunque «Cancelar cita» es gratis.
- **Debía:** Con alguien en la carretera, un margen corto después de la hora prometida, y decirle que puede cancelar gratis y pedir a otro.
- **Dónde:** `apps/web/lib/citas-salidas.ts:33-39` (fin de franja + `cita_nollego_min`).
- **Arreglo propuesto:** Un plazo propio para urgencias (por ejemplo 15 min) y la salida a la vista desde el principio.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO: aceptada a las 5:01 PM con «Llega en unos 60 min», y la cita dice «Si nadie llega, podrás marcarlo desde las 7:01 PM». Captura c2-cita.
  - **Dónde:** `lib/citas-salidas.ts:35-39`. DR (2) fija 60 min tras la franja para Hogar; no hay decisión para una urgencia. Es pregunta para el fundador. «Cancelar cita» sí está a la vista, sin decir que es gratis.

### campo-5 · La hora de llegada de la grúa sale de tres maneras en la misma cita
- **Pasos:** Aceptar una urgencia a las 4:53 PM con llegada en 60 min.
- **Pasa:** El cliente lee «Llega dentro de tu franja de 4 PM–5 PM» y más abajo «4:53 PM – 6:53 PM». El negocio, en la misma clase de cita, ve una franja de una hora («4:41 PM – 5:41 PM»). Lo prometido era 5:53 PM.
- **Debía:** Una sola hora: «Llega a eso de las 5:53 PM».
- **Dónde:** `Estado.tsx` (`hl()` corta los minutos y se usa en `win`; la fila CUÁNDO suma `c.dur` = 120); `solicitudes.ts` (inserta `duration_min` 120 y `win` = ahora + llegada).
- **Arreglo propuesto:** En citas con `emer`, mostrar la hora de aceptación + llegada, con minutos, en los dos lados.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO en C-4869: «Llega dentro de tu franja de 5 PM–6 PM», «CUÁNDO 5:01 PM – 7:01 PM», panel «5:01 PM – 6:01 PM». Capturas c2-cita y c2-panel-cita.
  - **Dónde:** `Estado.tsx:102` y `:107` (hl/win), `:175` (CUÁNDO con `c.dur`); `duration_min` 120 fijo en el `insert` de `emergenciaAceptar` (solicitudes.ts).

### campo-6 · Una sola grúa puede aceptar varias urgencias a la vez y a todos les promete 60 minutos
- **Pasos:** Negocio con una sola persona. Dos clientes piden. Aceptar las dos seguidas.
- **Pasa:** Las dos quedan «VA EN CAMINO · Llega en unos 60 min», con 2 segundos de diferencia. El panel no avisa «ya vas a otra».
- **Debía:** Avisar y pedir otra hora de llegada, o no dejar aceptar más urgencias que gente en el equipo.
- **Dónde:** `apps/web/lib/solicitudes.ts:1332-1375` (no mira otras citas en `road`).
- **Arreglo propuesto:** Al aceptar con otra en camino: «Ya vas a C-…; ¿en cuánto llegas a esta?», y usar esa hora con el cliente.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO tocando «Aceptar · salgo ahora» dos veces: E-2137 y E-2138, las dos «Llega en unos 60 min». La segunda pantalla no avisa. Guion 06.
  - **Dónde:** `lib/solicitudes.ts`, `emergenciaAceptar` (sin mirar otras en `road`). Se agrava con verif-campo-1.

### campo-7 · «No había nadie» se puede marcar en el mismo segundo en que se acepta la urgencia, sin haber llegado
- **Pasos:** Aceptar la urgencia y marcar «No había nadie» sin marcar «Llegué» (los dos botones salen juntos).
- **Pasa:** La cita se cierra. El cliente, que sigue esperando, lee «llegó a donde está tu carro y no encontró a nadie» y debajo «¿Cómo te quedó? Toca las estrellas», con «Volver a reservar» y «$95 al terminar la visita».
- **Debía:** Pedir «Llegué» y unos minutos de espera antes; al cliente, «Estoy aquí» o «Pedir ayuda otra vez», sin preguntar cómo quedó.
- **Dónde:** `apps/web/lib/citas-flujo.ts:402-412` (solo mira que la franja empezó; en una urgencia empieza al aceptar).
- **Arreglo propuesto:** Exigir «Llegué» y una espera corta; quitar estrellas y cobro de ese final.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO: un solo toque en «No había nadie», recién aceptada, sin confirmación, cierra la cita (`done|noshow`). Guion 04, captura c7-cita. Texto: «llegó a donde está tu carro y no encontró a nadie» + «¿Cómo te quedó? Toca las estrellas» + «DINERO … $45» + «Volver a reservar».
  - **Cambia:** «solo desde que empieza la franja» está escrito en la ayuda, así que en citas con hora es a propósito. El fallo es de la urgencia, cuya franja empieza al aceptar, y de la pantalla final. Suma: no pide confirmar.
  - **Dónde:** `lib/citas-flujo.ts:402-410`; las estrellas, `Estado.tsx`, bloque «Cita · calificar».

### campo-8 · Elegiste una cotización de $250 y la cita dice «TOTAL $90»
- **Pasos:** Traslado respondido a $250 cerrados y flota a $900–$1,200; el servicio tiene puesto «suele ser $90–$270». Reservar con cada una (abriendo `/visita?…&pre=` a mano, por campo-1).
- **Pasa:** El primer paso dice «Con tu traslado Q-2116: $250–$250», el resumen «PRECIO Se cotiza», y la cita, para el cliente y para el negocio, «TOTAL $90 · DINERO $90 al terminar la visita». La flota de $900–$1,200 también dice «TOTAL $90».
- **Debía:** El precio de la respuesta elegida, o «Se cotiza», en todas partes.
- **Dónde:** la cita guarda 9000 en `operations.total_cents`, el mínimo del catálogo, y la cotización solo en `details.pre`; se crea en `apps/web/lib/visitas.ts` (inserción de la línea 300) y se pinta en `Estado.tsx`, fila TOTAL.
- **Arreglo propuesto:** Mostrar el precio de la cotización hasta que haya estimado, y arreglarlo en el mismo mandato que campo-1.
- **Comprobado por otro ayudante (con cambios):**
  - **Respuesta a la pregunta:** sí, una reserva normal llega a ese total en cuanto se arregle el 1; y ya llega HOY, solo con botones, en las subcategorías que se reservan. Mecánico general, «Cambio de pastillas de freno» (desde $90), respondido a $300–$400: «Reservar» → cita C-4866 «TOTAL $90 · DINERO $90». Guion 03, capturas c8-paso1, c8-paso3, c8-cita, c8-panel.
  - **Cambia (a):** el panel del negocio SÍ dice «Reservó con el pre-estimado P-2133: $300–$400», aunque arriba ponga «TOTAL $90». Quien no lo ve es el cliente.
  - **Cambia (b), más amplio:** el último paso dice «Desde $90» y la cita «$90» a secas. Pasa en todo servicio «desde» de Auto y Hogar, con o sin cotización: `details.desde` solo lo escribe `lib/citas.ts:415` (Belleza), nunca `lib/visitas.ts:286-296`, y es lo que lee la fila TOTAL (`Estado.tsx:179`).
  - Traslado a $250 cerrados y flota a $900–$1,200: «TOTAL $90» (C-4884 y C-4885, guion 09; reserva abierta a mano por campo-1).
  - **Dónde:** `lib/visitas.ts:299-307` (total = mínimo del catálogo).
  - **Por comprobar al arreglar:** el depósito también se calcula sobre ese mínimo (`depositoDe(pol, s, calc.cents…)`), LEÍDO.

### campo-9 · La cita que nace de una flota no dice cuántos vehículos, de qué tipo ni cada cuánto
- **Pasos:** Flota de 12 vans, cada mes; reservar; abrir la cita en el panel.
- **Pasa:** El negocio ve «Plan de mantenimiento de flota · 10:00 AM – 10:30 AM · TOTAL $90» y la nota. Ni 12, ni vans, ni cada mes. Son 30 minutos de agenda para 12 vehículos, y al cliente le dice «Lo dejas y te avisan».
- **Debía:** «12 vehículos · Vans · Cada mes» en la cita de los dos lados.
- **Dónde:** `apps/web/lib/visitas.ts` (details sin `flota`); el panel y `Estado.tsx` no lo leen de la solicitud.
- **Arreglo propuesto:** Leer la flota de la solicitud ligada y mostrarla; que el negocio ponga la duración al confirmar.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO en C-4885 (reserva abierta a mano): panel sin 12, ni Vans, ni Cada mes, 10:00–10:30 AM. Captura c9-panel-30.
  - **Cambia:** el panel sí nombra la solicitud y el precio («Reservó con el presupuesto Q-2142: $900–$1,200»), y los datos siguen en la solicitud, que sale en «Respondidas». La cita no los muestra ni enlaza.
  - **Dónde:** `lib/visitas.ts:286-296` (det sin `flota`).

### campo-10 · La cita del traslado pierde «no rueda» y la fecha pedida, y al cliente no le enseña a dónde lo llevan
- **Pasos:** Pedir traslado para el 30 de diciembre con ¿RUEDA? No; reservar; mirar la cita en los dos lados.
- **Pasa:** El calendario deja escoger el 25 sin avisar que habías pedido el 30. El transportista ve recoger, entregar y recorrido, pero no «¿RUEDA? No» ni «¿ENCIENDE?», de lo que depende el camión que lleva. El cliente ve solo «DÓNDE 100 Calle de Prueba», sin la entrega. En el remolque de urgencia tampoco ve el destino que escribió, ni puede cambiarlo.
- **Debía:** Los dos lugares, si rueda y si enciende en la cita, y el calendario abierto en la fecha deseada.
- **Dónde:** `Estado.tsx` (fila DÓNDE solo usa `c.lugar.texto`); `n/[id]/visita/page.tsx:63` (pasa los lugares, no la fecha); details sin `tr`.
- **Arreglo propuesto:** Añadir esas filas a la cita y preseleccionar la fecha.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO en C-4884 (reserva abierta a mano). El panel tiene recoger, entregar y recorrido, pero no rueda, enciende ni fecha pedida. El cliente ve solo «DÓNDE 100 Calle de Prueba», sin la entrega. El calendario dejó el 25 habiendo pedido el 30, sin avisar. En la urgencia el cliente tampoco ve el destino en la cita (c2-cita); sí en /pre/E-….
  - **Dónde:** `Estado.tsx:179`; `n/[id]/visita/page.tsx:63`.

### campo-11 · Llantas «ya instaladas» que solo se pueden «recoger»: nadie aparta la hora de instalarlas
- **Pasos:** «Preguntar precio» de 4 llantas 225/65R17; responden $120 por llanta; «Apartar con este».
- **Pasa:** Promete «4 llantas = $480 instaladas», y después «la recoges en el negocio y pagas en caja», «HORA EN QUE PASAS», «Recoger en tienda». La agenda del negocio queda en 0; el panel dice «Recoge en la tienda».
- **Debía:** Si el precio incluye instalar, dar una cita de instalación con las llantas apartadas, o decir claro que la hora de instalación se acuerda aparte.
- **Dónde:** `app/(app)/pre/[num]/apartar/ApartarPieza.tsx`; `apps/web/lib/apartados.ts:346`.
- **Arreglo propuesto:** Tras «La tengo», reservar la instalación con ese precio.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO: «4 llantas = $480 instaladas» → «HORA EN QUE PASAS», «Recoger en tienda», y el panel «Recoge en la tienda · paga en la caja». Guion 10; capturas c11-apartar, c11-apartado, c11-panel.
  - **¿Decisión?** C-2b decidió usar el apartado (auto-c2b.md:32-33) y el precio «por llanta instalada». No encontré que nadie decidiera qué pasa con la hora de instalar.

### campo-12 · Si el elegido cancela, no tiene la pieza o se vence el apartado, tu solicitud se queda en «RESERVASTE» o «LA APARTASTE» y las otras respuestas ya no sirven
- **Pasos:** 1) Elegir entre dos llantas; el elegido toca «No lo tengo». 2) Elegir un traslado y cancelar la cita. 3) Dejar pasar las 48 h de una pieza.
- **Pasa:** /pre sigue en «LA APARTASTE · Los otros se cerraron. La recoges en el negocio» (o «RESERVASTE»). El segundo negocio, con precio vigente hasta el viernes, dice «Cerrado». Solo hay «Ver tu apartado» o «Ver tu cita»: hay que empezar de cero.
- **Debía:** Decir qué pasó y volver a ofrecer las respuestas que siguen vigentes, o «Pedir otra vez».
- **Dónde:** `app/(app)/pre/[num]/SolicitudAuto.tsx` (`s.st === "used"` manda sin mirar la cita o el apartado). Es la misma clase que hogar-negocio-4, en Q- y Z-.
- **Arreglo propuesto:** El estado de /pre sale también de la cita o el apartado ligado; al caerse, reabrir los destinos con precio vigente.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO en llantas (Z-2144 sigue en «LA APARTASTE», el otro «Cerrado») y, nuevo, en un pre-estimado normal P-2133: cancelada la solicitud, sigue «RESERVASTE · Tu cita lleva este pre-estimado», con solo «Ver tu cita». Guiones 08 y 10; capturas c12-ll, c12-pre.
  - **Cambia:** pasa también en P-, que es otra pantalla: `pre/[num]/Solicitud.tsx`, además de `SolicitudAuto.tsx:46`. El estado `used` se escribe en `lib/solicitudes.ts:607` y `lib/apartados.ts:419`. No repetí el traslado ni las 48 h. `Solicitud.tsx` es la pantalla de Hogar también (LEÍDO).

### campo-13 · En una autopista sin dirección cerca no se puede pedir la grúa
- **Pasos:** /emergencia › Otra dirección › «Usar mi ubicación», lejos de una casa o calle.
- **Pasa:** «No encontramos una dirección donde estás. Escríbela arriba.» La pantalla exige «CALLE Y NÚMERO» y código postal: la ubicación del teléfono se descarta aunque se tenga.
- **Debía:** Aceptar el punto del teléfono solo («I-81 norte, milla 143» como referencia), como Uber, AAA o Honk.
- **Dónde:** `apps/web/app/_dir/DireccionCampo.tsx:54` (sin dirección, `nada`); función `dir_inversa` (corta a 40 m de un número y 150 m de una calle); `apps/web/lib/lugar-auto.ts:76` (exige número y código postal).
- **Arreglo propuesto:** En la emergencia, permitir «Mi ubicación en el mapa» con referencia obligatoria.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO el mensaje con la ubicación simulada: «No encontramos una dirección donde estás. Escríbela arriba.»; y escribir «I-81 norte milla 143», 18201 da «Esa dirección no existe». Guiones 13 y 15, captura c13. La base local está vacía de calles y códigos postales (0 y 0): prueba el camino, no la autopista real.
  - **Cambia:** la duda del punto se resuelve leyendo. Las calles se cargan de TIGER ADDRFEAT, tramos con rango de números (infra/direcciones/generar.sh:5 y 95): una autopista no debería estar. El riesgo es otro: a menos de 150 m de una calle vecina, la app puede proponer esa calle.
  - **Cambia:** `lugar-auto.ts:76` pide un dígito, no un número de casa: «I-81» lo cumple. Lo que lo frena es `puntoFinal` (`lib/direcciones.ts:56-70`), que no halla la calle.
  - Falta verlo en el sandbox, con datos reales.

### campo-14 · Reservar con un pre-estimado de carrocería vuelve a exigir una foto, aunque dice «Tus fotos ya van en la cita»
- **Pasos:** Pre-estimado de Reparación de choque con foto; respondido; abrir la reserva con él.
- **Pasa:** «Con tu pre-estimado P-2122: $600–$900. Tus fotos ya van en la cita.» y abajo «FOTOS · AL MENOS UNA… AGREGA AL MENOS UNA FOTO». También vuelve a preguntar si va por seguro, ya contestado.
- **Debía:** Contar las fotos y respuestas que ya mandó.
- **Dónde:** `app/(app)/n/[id]/visita/Visita.tsx` (la falta de foto no mira `pre`).
- **Arreglo propuesto:** Con `pre` con fotos, la foto pasa a opcional y las respuestas llegan puestas.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO: «Tus fotos ya van en la cita.» y «FOTOS · AL MENOS UNA», con «Continuar» apagado y «AGREGA AL MENOS UNA FOTO». Guion 08, captura c14 (abierta a mano).
  - **Cambia:** el servidor también la exige, sin mirar `pre`: `lib/visitas.ts:198`. Hay que arreglar los dos lados (`Visita.tsx:105` y `:237`). Va en el mismo mandato que campo-1. En servicios con fotos opcionales no estorba (Mecánico, visto).

### campo-16 · En una flota nadie dice si el precio es por vehículo, por visita o por todo
- **Pasos:** Flota de 12 vans cada mes; responder; comparar.
- **Pasa:** El panel pide «DESDE» y «HASTA»; el cliente compara «$900–$1,200» con «$800–$2,000» sin saber de qué es cada uno.
- **Debía:** «Por vehículo» o «por toda la visita», obligatorio al responder.
- **Dónde:** `app/panel/Solicitudes.tsx` (formulario de respuesta con `f.flota`).
- **Arreglo propuesto:** Dos opciones junto al precio y mostrarlas en la comparación.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO: panel «DESDE · DÓLARES / HASTA · DÓLARES» sin decir de qué, y el cliente compara «$900–$1,200» con «$800–$2,000». Guiones 08 y 09; capturas c16-panel, c17-fl. Hoy solo cabe escribirlo en el mensaje libre.

### verif-campo-1 · La urgencia de grúa se queda siempre con quien la acepta: «Pasarla» y «Proponer otra hora» salen y nunca funcionan
- **Pasos:** 1) Taller con un empleado (invitado y aceptado). 2) El dueño acepta una urgencia. 3) En la cita toca «Pasarla» o «Proponer otra hora».
- **Pasa:** «Ya marcaste que vas en camino.», sin haberlo marcado. El cliente ve «CON» el dueño aunque vaya otro. Una grúa con choferes no puede decir quién va.
- **Debía:** Elegir quién va al aceptar, o poder pasarla en camino. El servidor mismo dice «Una urgencia no cambia de hora: pásala a otra persona o cancélala».
- **Dónde:** `lib/solicitudes.ts`, `emergenciaAceptar` (nace `confirmed`/`road`, con el dueño); `lib/citas-negocio.ts:114`, `:248-249`; botones en `app/panel/Citas.tsx:131-132`.
- **Prueba:** VISTO, guiones 06 y 11 (la invitación, por la acción del servidor; aceptarla y pasar la cita, con botones); capturas em-proponer y t-em-pasar. Hogar usa la misma función (LEÍDO).
- **Arreglo propuesto:** Dejar pasar una urgencia en camino y esconder «Proponer otra hora» en ella.
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### verif-campo-2 · Con una sola respuesta con precio, la cotización se titula «Hay que verlo»
- **Pasos:** Pedir un traslado a un negocio (o que solo uno conteste con precio); responde $250.
- **Pasa:** «YA RESPONDIERON TODOS · Hay que verlo» en grande, y debajo «$250–$250 · Reservar con este». En inglés, «EVERYONE REPLIED · Needs a look». Con 1 respuesta de 3, el título queda vacío (LEÍDO).
- **Debía:** «$250» o «Desde $250».
- **Dónde:** `SolicitudAuto.tsx:48-49`: `best` solo existe con más de una respuesta y el título sale de él. En piezas da «1 la consigue» aunque la tenga.
- **Prueba:** VISTO en teléfono y en computadora (Q-2132), guiones 14 y 15, capturas una-resp y en-pre.
- **Arreglo propuesto:** Calcular el precio más bajo con una o más respuestas y dejar «más de una» solo para la etiqueta «EL MÁS BAJO».
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### dinero-1 · Un trabajo «Se cotiza» o «Desde» se marca «Listo» sin estimado y el cliente lee «APROBADO $600» que nunca aprobó
- **Pasos:** 1. Reservar «Cambio de clutch» (Se cotiza, rango $600–1200). 2. El taller confirma y toca «Recibí el carro». 3. Toca «Listo para recoger», que ya sale ahí, sin mandar estimado.
- **Pasa:** Cliente: «Le pagas $600 al negocio al recogerlo» · «APROBADO $600» · «LE PAGAS AL NEGOCIO $600». Panel: «¿CÓMO TE PAGÓ? $600» junto a «Nada se hace ni se cobra sin su OK». La cita se cierra con total_cents 60000. Con «Desde $180» y depósito: «APROBADO $180», «LE PAGAS AL NEGOCIO $150».
- **Debía:** No dejar marcar listo sin un estimado contestado, como ya pasa con «Empezar» y con la medida sin confirmar.
- **Dónde:** apps/web/lib/citas-flujo.ts:388-392 (solo frena `sinMedida`); el botón, apps/web/app/panel/Citas.tsx:273.
- **Arreglo propuesto:** En `listo`, el mismo freno `conEstimado(rubro, k)` que tiene `empezar`. Si el taller no va a hacer nada, que cierre sin cobrar el trabajo.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4868 (se cotiza) y C-4870 (desde), solo botones (v1.cjs; d1-cotiza-cli.png, d1-cotiza-panel.png).
  - **El botón se ve:** en «EN EL TALLER» el panel ofrece «Armar el estimado / Listo para recoger». No es solo la acción.
  - **La app no cobra nada:** payments vacío en las dos. Le dice al cliente «APROBADO $600 · LE PAGAS AL NEGOCIO $600» y «To'Latino no los cobra». La cita cierra con total 60000 y, si el taller marca efectivo, «Pagado al negocio $600».
  - **Gravedad:** la app no cobra de más, pero afirma una aprobación que no existió y contradice «Nada se cobra sin tu OK». Queda al borde de grave.
  - **Dónde:** botón, app/panel/Citas.tsx:273; freno, lib/citas-flujo.ts:388-391 (solo `sinMedida`).
  - **El arreglo propuesto hay que cambiarlo:** `conEstimado` incluye `diag`, `visita` y `pres` (lib/estimados.ts:42). Un diagnóstico sin nada que arreglar sí debe poder cerrarse en $89. El freno va solo donde el estimado reemplaza el precio: Auto `desde` y `cotiza`; Hogar `hora` y `area`.
  - **Hogar: sí.** VISTO CON DATOS PUESTOS, C-4882 (por hora $95): «Terminé» → «APROBADO $95 · LE PAGAS AL NEGOCIO $95».

### dinero-2 · Si el taller manda otro estimado con la página abierta, el cliente ya no puede aprobar ni rechazar hasta recargar
- **Pasos:** 1. El cliente tiene abierta la cita con el estimado y una línea marcada. 2. El taller manda la versión nueva. 3. La página se refresca sola y enseña la nueva. 4. El cliente marca y toca el botón.
- **Pasa:** Siempre «El estimado cambió. Revísalo otra vez.», aunque ya lo revisó. Repetir no sirve; «No hacer arreglos» tampoco pasa.
- **Debía:** Aprobar lo que se ve en pantalla.
- **Dónde:** apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx:29 (`sel` guarda las líneas de la versión vieja y las manda en :131).
- **Arreglo propuesto:** Reiniciar `sel` cuando cambia el id o la versión del estimado (`key` en el componente). Resuelve también dinero-3.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4874 (v2.cjs, d2-error.png). Dos intentos de «Aprobar» y uno de «No hacer arreglos»: siempre «El estimado cambió. Revísalo otra vez.» Nada se retiene.
  - **Qué cambia:** hay salida sin recargar. El enlace «Solo el diagnóstico…» / «No aprobar nada por ahora» vacía la lista vieja; después «No hacer arreglos» pasó (VISTO) y volver a marcar y aprobar también debe pasar (LEÍDO). Nadie lo adivinaría. Solo ocurre si había algo marcado de la versión vieja.
  - **Dónde:** EstimadoCliente.tsx:29 (`sel`) y lib/estimados.ts, `decidirEstimado` («El estimado cambió»).
  - **Hogar: sí.** VISTO CON DATOS PUESTOS, C-4883. Tras recargar, aprobó bien.

### dinero-3 · Si el estimado llega con la página abierta, lo «Necesario ahora» sale sin marcar y el botón negro es «No hacer arreglos»
- **Pasos:** 1. El carro está en el taller y el cliente tiene la cita abierta. 2. Llega el estimado y la página se refresca sola (cada 15 s).
- **Pasa:** Nada marcado, «Arreglos aprobados $0», «SE RETIENE AL APROBAR $89», botón «No hacer arreglos». Al recargar sale marcado y «Aprobar 1 arreglo · $354.50». Tocarlo es definitivo: no hay confirmación ni vuelta atrás.
- **Debía:** Verse igual con o sin recargar.
- **Dónde:** EstimadoCliente.tsx:29.
- **Arreglo propuesto:** El de dinero-2, y una confirmación corta antes de «No hacer arreglos».
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO, C-4871 (v1.cjs, d3-abierta.png). Abierta: sin marcar, «Arreglos aprobados $0», botón «No hacer arreglos». Recargada: marcada, «Aprobar 1 arreglo · $179.80».
  - **Dónde:** EstimadoCliente.tsx:29. **Hogar: sí** (C-4883, botón «No hacer nada»).

### dinero-4 · El cliente no llega al taller y el taller no tiene cómo decirlo: solo puede cancelar, y así devuelve el depósito
- **Pasos:** 1. Cita confirmada con depósito de $30 cobrado. 2. Pasa la hora y el cliente no llega. 3. Abrir la cita en el panel.
- **Pasa:** Solo hay «Recibí el carro», «Pasarla», «Proponer otra hora» y «Cancelar cita» (devuelve los $30). Si no toca nada, a los días se cierra «SIN MARCAR» y el depósito se queda con el taller, sin que nadie se lo explique antes. El cliente lee «Taller … no marcó cómo terminó» y «Depósito cobrado · Escríbenos en Soporte».
- **Debía:** La reserva promete «Cancelas después o no llegas · Se queda con [taller]»; el taller debe poder marcar «No llegó».
- **Dónde:** apps/web/app/panel/Citas.tsx:261-273 (con auto en el taller no se ofrece), apps/web/lib/citas-flujo.ts:417. La promesa: app/(app)/n/[id]/visita/Visita.tsx:314.
- **Arreglo propuesto:** «No llegó» para el carro que va al taller, tras la tolerancia, con el mismo final que en Belleza.
- **Comprobado por otro ayudante (tal cual):**
  - **Lo que dice la reserva, literal:** «TU DEPÓSITO DE $30 … Cancelas hasta 2 h antes | Te devolvemos $30 | Cancelas después o no llegas | Se queda con Taller Verif 54605» (Visita.tsx:314).
  - **Lo que puede hacer el taller, 50 min tarde (C-4877):** «Recibí el carro», «Escribirle», «Pasarla», «Proponer otra hora», «Cancelar cita». Cancelar avisa «Se pide la devolución de $30 al cliente».
  - **Si no toca nada:** a las 48 h pasa a «SIN MARCAR» y los $30 siguen cobrados (payments captured, 0 devoluciones). La promesa se cumple en dinero, pero el cliente lee «Taller … no marcó cómo terminó» y «Depósito cobrado · Escríbenos en Soporte».
  - **Contraste:** en Belleza el panel sí dice «Si no llega, el depósito de … se queda contigo» (Citas.tsx:348). En Autos no lo dice nadie.
  - **Decisión:** citas-dinero-salidas.md:28 rechaza en Auto el «no llegó» de Belleza para que haya un solo cierre; no trata el caso del cliente que no llega al taller.
  - **Dónde:** app/panel/Citas.tsx:264; lib/citas-flujo.ts, línea «Un solo cierre».
  - **Hogar: no.** VISTO: ofrece «No había nadie».

### dinero-5 · Tras una devolución parcial por la Ayuda, la cita sigue diciendo «COBRADO $313.90» en los dos lados
- **Pasos:** 1. Cita cerrada: $30 de depósito + $313.90 del estimado. 2. El cliente pide $50 en Ayuda y el taller acepta. 3. Volver a la cita.
- **Pasa:** Cliente: «COBRADO $313.90 · Se cobró a tu tarjeta en la app.» Panel: «COBRADO $313.90». En el libro ya hay $50 devueltos (payments.refunded 5000, refunds 5000 done, sim_refunds 5000). Solo lo dicen el aviso y la página de Ayuda.
- **Debía:** Una línea «Devuelto a tu tarjeta −$50» en la cita y en el panel.
- **Dónde:** apps/web/lib/estimados.ts:120 (suma `amount` sin `refunded`), app/panel/Estimado.tsx:39.
- **Arreglo propuesto:** Sacar `devuelto` en la misma cuenta y pintarlo en las dos pantallas.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4880: cobrado $409.10, devueltos $50 (payments.refunded 5000, refunds y sim_refunds 5000). Cliente y panel: «COBRADO $409.10».
  - **Qué cambia:** (a) el panel sí lo dice en HISTORIAL («Devolución de $50»), así que no es cierto que solo salga en el aviso y la Ayuda; (b) con la devolución ENTERA es peor (C-4889, ver «Lo que quedó sin ver»): devueltos $181.50 y sigue «COBRADO $151.50 · Se cobró a tu tarjeta en la app».
  - **Dónde:** lib/estimados.ts:120; app/panel/Estimado.tsx, fila «COBRADO». **Hogar: sí, LEÍDO** (mi intento de devolver ahí no entró: usé un motivo que Hogar no tiene).

### dinero-7 · Antes de enviar dice «Se cotiza» o «Desde $180»; después dice «TOTAL $600» o «TOTAL $180»
- **Pasos:** Reservar un servicio «Se cotiza» o «Desde» y mirar la cita y el panel.
- **Pasa:** Cliente «TOTAL $600 … en el local · Efectivo o tarjeta»; panel «TOTAL $600». Ninguno dice «desde» ni «se cotiza».
- **Debía:** Seguir diciendo «Desde $180» o «Se cotiza» hasta que haya estimado.
- **Dónde:** apps/web/lib/visitas.ts no guarda `details.desde`; lib/citas.ts:590 y lib/citas-panel.ts:142 lo leen.
- **Arreglo propuesto:** Guardar la forma del precio al reservar y usarla en las dos vistas.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO, C-4868 «TOTAL $600» y C-4870 «TOTAL $180» en cliente y panel, sin «desde». lib/visitas.ts:291 guarda `k` pero no `desde`; citas.ts:590 y citas-panel.ts:142 leen `desde`.
  - **Hogar: sí, LEÍDO** (`hora`, `area`). Vecino de dinero-5 de hogar.md (total del panel); conviene arreglarlos juntos.

### dinero-9 · «No aprobar nada por ahora» suena a dejarlo para después, pero lo que sigue es cerrar sin arreglos
- **Pasos:** 1. Estimado de un «Desde» con depósito. 2. Tocar «No aprobar nada por ahora.» 3. Queda el botón «No hacer arreglos»; tocarlo.
- **Pasa:** El enlace solo desmarca. El botón cierra el estimado: «Listo para recoger», todo «NO APROBADA». Ya no se puede aprobar nada: el taller no puede mandar otro estimado («Esta cita ya cambió.») ni «algo más» («se pide mientras trabajas»).
- **Debía:** Decir que es definitivo, y dejar que el taller mande otro si el cliente cambia de idea. Igual con diagnóstico: «Solo el diagnóstico: pago $89 y lo dejo así.» tampoco paga ni cierra, solo desmarca.
- **Dónde:** EstimadoCliente.tsx:131-135; lib/estimados.ts (`decidirEstimado`).
- **Arreglo propuesto:** Cambiar el texto a «Quitar todo» y confirmar: «El taller no hará nada y podrás recoger tu carro».
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4876 (v2.cjs). El enlace solo desmarca; «No hacer arreglos» cierra el estimado y pasa a «Listo para recoger». Otro estimado: «Esta cita ya cambió.» El panel solo deja «Lo entregué».
  - **Ya conocido en parte:** el nombre del botón es hogar-cliente-7 (Auto 13). Lo nuevo es el enlace «por ahora» y que no haya vuelta atrás. **Hogar: sí, LEÍDO.**

### verif-dinero-2 · Si el taller no contesta la Ayuda en 24 horas, le decimos que fue por «posible estafa»
- **Pasos:** 1. El cliente pide $30 por «Sigue el mismo problema». 2. Pasan 25 h sin respuesta (hora movida por SQL) y corre el barrido.
- **Pasa:** Panel: «Fue directo a To'Latino (posible estafa): lo revisamos con prioridad.» Cliente: «Lo revisa To'Latino directamente · No esperamos al negocio». No sale aviso para ninguno. El Super Admin sí lo ve bien: «El negocio no respondió en 24 horas», devolvible $30.
- **Debía:** «No respondiste en 24 horas: ahora lo revisa To'Latino.» Al cliente, «El negocio no contestó a tiempo». Y avisar a los dos.
- **Dónde:** lib/ayuda-cita.ts:125 (`directa` = escaló el sistema y no hay respuesta: junta los motivos directos con los vencidos); textos en app/panel/Citas.tsx:419 y AyudaCita.tsx:208. Sin aviso: lib/ayuda.ts, `escalarVencidas`.
- **Prueba:** VISTO en C-4896 / H-5011 (v6.cjs, v8.cjs; esc-panel.png, esc-cli.png, admin-caso.png).
- **Hogar y las demás citas con Ayuda: sí, LEÍDO.**
- **Arreglo propuesto:** Que `directa` mire el motivo y no quién escaló, y un aviso a cada lado al vencer.
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### verif-dinero-3 · Un carro «Listo» que nadie marca entregado se queda así, con el dinero retenido y sin recordatorio
- **Pasos:** Aprobar $307, marcar listo, y no tocar nada (6 días, fechas movidas por SQL).
- **Pasa:** Sigue «Listo para recoger», $277 retenidos, sin aviso nuevo a nadie. Si el cliente ya se llevó el carro y nadie tocó, el taller no cobra.
- **Es a propósito en parte:** citas-salidas.ts (comentario de LISTA) dice que el carro en el taller no se cierra solo. Falta el recordatorio. La retención se renueva a las 164 h mientras siga confirmada (LEÍDO).
- **Dónde:** lib/citas-salidas.ts, `LISTA` y `preguntarSiTermino` (las dos solo a domicilio).
- **Prueba:** VISTO CON DATOS PUESTOS, C-4895 (v7.cjs, olvidada-panel.png). **Hogar: no**, se cierra a las 48 h.
- **Arreglo propuesto:** Sin cerrarla, preguntar una vez al taller y al cliente: «¿Ya recogieron el carro?».
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### mesa-1 · La grúa marca «Atiendes las 24 horas», el panel promete que sale en su página, y la página no lo dice en ninguna parte
- **Pasos:** 1. Alta por /publica de «Grúas», marcar «Atiendes las 24 horas». 2. Poner precio a «Remolque local». 3. Abrir la ficha (Resumen, Servicios, Horario) y /c/auto › Grúa y auxilio.
- **Pasa:** Ficha: «Abierto · hasta 6 PM», tarjeta «HOY · MIÉRCOLES 23 DIC | —», horario «LUN 8 AM – 6 PM … DOM Cerrado». Nada de 24 horas. El panel dice: «Sale en tu página como atención las 24 horas». En la categoría hay grúas con «Nuevo · Cerrado» y a la vez «Atiende 24/7» (Grúas El Primo, Auxilio Móvil Rivera, datos de ejemplo).
- **Debía:** «Abierto 24 horas» (o «Urgencias 24/7») en la ficha y la tarjeta; nunca «Cerrado» junto a «Atiende 24/7». El alta no debería dar a una grúa 24 h un horario 8–6 sin avisar.
- **Dónde:** apps/web/app/(app)/n/[id]/Oficios.tsx:161-164 (el riel de Auto solo tiene GARANTÍA, MISMO DÍA, DEPÓSITO; EMERGENCIAS solo sale en Hogar); apps/web/app/(app)/c/[slug]/CategoriaVista.tsx:224-225
- **Arreglo propuesto:** Si h24, poner «Urgencias 24/7» en el riel/cabecera de Auto y que la tarjeta diga «Urgencias 24/7» en vez de «Cerrado».
- **Comprobado por otro ayudante (con cambios):**
  - Grúa nueva con 24 h, en Pro: la ficha dice «Cerrado · abre mañana 8 AM» y «HOY · MIÉRCOLES 23 DIC | —»; ningún «24» en Resumen ni en Servicios. En Free, igual («Abierto hasta las 6 PM»). m1-f-cerrado.png, free-ficha.png.
  - Qué cambia: (a) no es «en ninguna parte»: la tarjeta de la categoría sí pone «Atiende 24/7» a una grúa real (no solo a los datos de ejemplo), junto a «Cerrado · abre mañana 8 AM» (m1-grupo.png), y Buscar › «24 horas» la encuentra. Falta en la FICHA. (b) No deja a nadie tirado: la ficha cerrada sigue ofreciendo «Pedir ahora» y la urgencia no mira el horario. Por eso baja.
  - Dónde: app/(app)/n/[id]/Oficios.tsx:161-164 (riel de Auto sin h24; Hogar sí, :166-168); app/(app)/c/[slug]/CategoriaVista.tsx:225. El horario «Cerrado» de la foto lo puse por SQL (8-9 AM) para no esperar a las 6 PM; el estado se alcanza solo cada noche.

### mesa-2 · La hoja del servicio dice TOTAL $45 y al reservar son $180 (se cobra «por goma», 4 de fábrica)
- **Pasos:** 1. Servicio de precio cerrado, «EL PRECIO ES: Por goma», $45. 2. Ficha › Servicios › abrir el servicio: «TOTAL $45 · Reservar». 3. Reservar y seguir.
- **Pasa:** «TOTAL $180» desde el paso «Tu carro»/«Día y hora»; la cita queda «… · 4 llantas · 215/55R17 · $180». La ficha, la barra «Desde $45» y la hoja nunca dicen cuántas.
- **Debía:** La hoja dice «$45 por llanta · 4 llantas = $180» (es la familia Llantas entera y «por eje»/«por sensor»).
- **Dónde:** apps/web/lib/oficios-texto.ts:150 (cantidadInicial = 4) y el cálculo de `total` de la hoja en apps/web/app/(app)/n/[id]/Oficios.tsx (~línea 262-266), que solo multiplica las unidades «no sé»
- **Arreglo propuesto:** Calcular el total de la hoja con la misma cantidad inicial que la reserva, o no mostrar TOTAL sino «c/u».
- **Comprobado por otro ayudante (con cambios):**
  - Pasa con los SUGERIDOS de Llantas, sin tocar «por goma»: «Montaje y balanceo» y «Reparación de ponchadura» nacen `svc_kind goma`. Con $25: ficha «$25», hoja «$25 … TOTAL $25 · Reservar» (m2-hoja-1107.png), y al reservar «¿CUÁNTAS LLANTAS? 4 × $25 = $100 · TOTAL $100». Cita real C-4867: «4 llantas · 215/60R16 · $100».
  - Peor de lo dicho: una ponchadura también parte de 4 llantas, cuando lo normal es una. Y en los sugeridos ni la ficha ni la hoja dicen «por goma» (solo lo escribe cuando hay `per`, lib/oficios-texto.ts:31).
  - Alcance corregido: goma y sensor (4); «por eje» NO (parte de 1, lib/oficios-texto.ts:150). Solo Auto. «Llantas nuevas instaladas» no: dice «Pregunta el precio». No es cobro oculto: la reserva enseña la cuenta y se puede bajar a 1.
  - Dónde: lib/oficios-texto.ts:150 y :31; Oficios.tsx:271-274 (total de la hoja).

### mesa-5 · El panel dice «garantía 12 meses · mismo día antes de las 2 PM» cuando el dueño no eligió ninguna y la página no las muestra
- **Pasos:** 1. Alta de una grúa (no pregunta garantía). 2. Panel › Lo que vendes. 3. Entrar a «Taller y estimados». 4. Ver la ficha.
- **Pasa:** «Taller y estimados | $95/h · garantía 12 meses · mismo día antes de las 2 PM»; dentro no hay ningún chip marcado; la ficha dice «—». Al mecánico, que eligió 24 meses, le inventa «antes de las 2 PM».
- **Debía:** «Sin garantía puesta · sin hora de mismo día».
- **Dónde:** apps/web/app/panel/Oficios.tsx:58 (`t.warrM ?? 12`, `t.cut ?? 14`)
- **Arreglo propuesto:** Sin valor, decir que no está puesto.
- **Comprobado por otro ayudante (tal cual):**
  - En los dos talleres que miré (llantera y grúa): «$95/h · garantía 12 meses · mismo día antes de las 2 PM», con garantía y hora vacías en la base. También en inglés. app/panel/Oficios.tsx:58.
  - Más: el 360 del Super Admin dice lo cierto del mismo negocio («Garantía — meses»): el dueño y el equipo ven cosas distintas.

### mesa-6 · La urgencia le promete al cliente «LLEGA EN ~60 MIN», un número que el taller nunca eligió ni puede cambiar
- **Pasos:** 1. Grúa nueva con 24 h y precio. 2. Cliente: /emergencia?r=auto, Remolque, Pedir ayuda.
- **Pasa:** «Grua Mesa 24 7918 | ESPERANDO · SALIDA $95 · LLEGA EN ~60 MIN». No hay control de ese tiempo en alta ni panel.
- **Debía:** Que lo ponga el taller (o al aceptar), o no prometerlo.
- **Dónde:** apps/web/lib/solicitudes.ts:1160 (`coalesce(emergency_eta_min, 60)`); apps/web/lib/oficios.ts:250-263 (la herramienta no guarda eta)
- **Arreglo propuesto:** Pedir «¿En cuánto llegas?» al aceptar o en la herramienta.
- **Comprobado por otro ayudante (con cambios):**
  - E-2128: «ESPERANDO · SALIDA $95 · LLEGA EN ~60 MIN». Al dueño, antes de aceptar, no se le dice que se prometieron 60 minutos.
  - Alcance: Auto y Hogar (el mismo 60 en los dos): lib/solicitudes.ts:1160 y :1174; app/(app)/pre/[num]/Solicitud.tsx:72 y :132. `herramientaAplicar` (lib/oficios.ts:245-266) no lo guarda. El diseño de la fase 4 sí lo preveía como dato del negocio (docs/diseno/plan/fase4-hogar-auto.md:77).
  - Nuevo al lado: al dueño le dice «Se mandó a varios negocios 24/7» cuando se mandó a uno.

### mesa-8 · Cuando un cliente llama por su grúa, el equipo no puede encontrar la urgencia
- **Pasos:** 1. Crear E-2121. 2. Super Admin › Buscar «E-2121». 3. Buscar el teléfono del cliente › Usuario 360. 4. Colas › Urgencias de Auto.
- **Pasa:** Buscar: «Nada con «E-2121» en tus ciudades». Usuario 360: «1 CITAS» como cifra, sin número ni enlace, y nada de la urgencia. La cola la enseña con ciudad, tipo y negocios, sin persona (decisión de privacidad), sin ningún botón.
- **Debía:** El buscador abre E-… y el 360 de la persona lista sus citas y urgencias con número; desde ahí se puede cerrar o cancelar.
- **Dónde:** Super Admin › Buscar y Usuario 360 (no revisé el código)
- **Arreglo propuesto:** Que Buscar acepte números de solicitud y que el 360 liste operaciones y solicitudes. No mostrar el lugar.
- **Comprobado por otro ayudante (con cambios):**
  - Buscar no encuentra E-2128, Q-2139, P-2140 ni Z-2136; sí C-4867. lib/admin-buscar.ts:49-53 solo mira `operations`. Vale también para Hogar.
  - 360 de la persona: ni en Resumen ni en «Actividad» hay lista, solo «CITAS · 90 D 1» (app/admin/U360.tsx:329).
  - Cambia: hay cola «Cotizaciones y piezas» donde Q y Z salen con su número; se llega recorriéndola. Los P- (pre-estimados) no salen en ninguna: lib/admin-cotizaciones.ts:62 pide solo pq, pz y tr. No abrí el detalle de una urgencia en la cola: lo de «sin ningún botón» no lo confirmo.

### verif-mesa-1 · Al crear un servicio propio, el panel de Auto trae el precio ya puesto ($50, o de $500 a $900) y se publica si el dueño no lo nota
- **Pasos:** 1. Panel › Servicios › Agregar. 2. «Se cotiza después de verlo». 3. Escribir solo el nombre («Radiador usado») y Agregar.
- **Pasa:** Se publica al momento: «Radiador usado | 1 H · ESPERAS · SUELE SER $500–$900». Con precio cerrado, la vista previa arranca en «$50». La misma pantalla dice «El precio es solo tuyo: no te sugerimos ninguno».
- **Debía:** Campos vacíos, como en Hogar (rango) y en los sugeridos.
- **Dónde:** app/panel/Oficios.tsx:150-151 (`rng: auto ? ["500", "900"] : ["", ""]`; `sz` 20/25/30 en lavado)
- **Prueba:** VISTO el rango, publicado de verdad (v13.cjs, n1-rango.png, m9-nuevo.png); VISTO el $50 solo en la vista previa; el lavado, LEÍDO.
- **Arreglo propuesto:** Vaciar los valores de partida; «Para guardar falta: el precio».
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### verif-mesa-2 · «Lo hice yo» no reinicia el recordatorio, aunque la ayuda dice que sí
- **Pasos:** 1. Un taller entrega un cambio de aceite: nace «EL 23 JUN 2027 O A LAS 66,000 MI». 2. Mis vehículos › el carro › Anotar lo que hice: «Cambio de aceite y filtro», 62,000 mi, Guardar.
- **Pasa:** «Anotado en el historial.» El recordatorio sigue en 66,000 mi y el millaje del carro en 61,000. Avisará antes de tiempo.
- **Debía:** docs/ayuda/auto-recordatorios.md:13: «Si anotas un servicio con Lo hice yo, el ciclo se reinicia».
- **Dónde:** lib/vehiculos.ts:303-317 (`agregarServicio` solo inserta la nota; no toca recordatorio ni odómetro)
- **Prueba:** VISTO (v7.cjs, veh-rec.png). El botón «Ya lo hice» del propio recordatorio no lo probé.
- **Arreglo propuesto:** Al guardar, preguntar «¿Reinicio tu recordatorio de aceite?», o corregir la ayuda y mandar a «Ya lo hice».
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

## Menores (29)

### campo-15 · Al negocio de grúa se le dice «si algo cambia, le preguntas primero», pero no tiene con qué cambiar el precio
- **Pasos:** Urgencia aceptada → «Llegué» → «Terminé».
- **Pasa:** El panel repite «Precio completo antes de empezar; si algo cambia, le preguntas primero», y solo ofrece Empezar, Terminé, Listo aprox. y Escribirle. Al cerrar pregunta «¿CÓMO TE PAGÓ? $95», sin otra cifra. Si el remolque fue más lejos, la app guarda y enseña $95.
- **Debía:** O una forma de proponer otro precio que el cliente apruebe, o decir la verdad: «El precio es la salida que vio el cliente».
- **Dónde:** `app/panel/Citas.tsx`. La ayuda dice «No hay estimados ni extras en la app» para urgencias: es así a propósito; lo que está mal es el texto del panel.
- **Arreglo propuesto:** Ahora, corregir el texto. Preguntar al fundador si la urgencia debe permitir «algo más» con el OK del cliente.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO el texto en la urgencia: «Precio completo antes de empezar; si algo cambia, le preguntas primero. Cobras el resto al terminar.» (c2-panel-cita). `app/panel/Citas.tsx:291`.
  - **Cambia la gravedad:** que no haya extras en la urgencia es a propósito (auto-auxilio-en-carretera.md: «No hay estimados ni extras en la app»). Queda un texto equivocado. Si la urgencia debe permitir «algo más» es pregunta para el fundador. No llegué hasta «Terminé».

### campo-17 · «El más bajo» premia un «Hay que verlo» y un rango sobre un precio cerrado
- **Pasos:** Comparar $250 cerrado con $200–$300, y $900–$1,200 con «Hay que verlo» $800–$2,000.
- **Pasa:** «EL MÁS BAJO» sale en $200–$300 y en «Hay que verlo». El precio cerrado se ve «$250–$250».
- **Debía:** «$250 · precio cerrado», y «el más bajo» solo entre precios comparables.
- **Dónde:** `SolicitudAuto.tsx` (`best` por `reply.lo`; `rng`).
- **Arreglo propuesto:** Si desde = hasta, un solo número; sacar «Hay que verlo» de la comparación.
- **Comprobado por otro ayudante (tal cual):**
  - **Prueba:** VISTO: «EL MÁS BAJO» en $200–$300 frente a «$250–$250», y en «Hay que verlo». Capturas c17-tr, c17-fl. `SolicitudAuto.tsx:47-49` y `:125`. El panel además le dice al transportista que el mismo número arriba y abajo «es precio cerrado», y al cliente no se le enseña así. La misma línea causa verif-campo-2.

### campo-18 · Textos que no dicen la verdad después de pedir
- **Pasos:** Los de los guiones 02, 06, 20, 21 y 22.
- **Pasa:** (a) Si el cliente cancela antes de que acepten, el negocio no recibe aviso, ve «Se cerró sin que nadie la tomara» y al aceptar lee «Pasaron los 15 minutos». (b) El que perdió la urgencia ve «Ver la visita» debajo de «Ya la tomó otro negocio». (c) Al apartar se promete «El negocio confirma, propone otra hora o te dice que no»: el panel solo tiene «Lo tengo» y «No lo tengo». (d) «No lo tenías: esos artículos quedaron en 0 en tu Tienda» cuando era una pieza preguntada. (e) Un apartado vencido sigue diciendo «EN LA CAJA $85. El precio que ves es el que pagas». (f) Al terminar un remolque: «terminó el servicio donde estaba tu Civic», sin decir a dónde lo llevó.
- **Debía:** Cada texto, lo que de verdad pasó.
- **Dónde:** `solicitudes.ts:1346-1349`; `ApartarPieza.tsx:74`; `app/panel/Apartados.tsx`; `Estado.tsx` (`ready`).
- **Arreglo propuesto:** Corregirlos en una tanda.
- **Comprobado por otro ayudante (con cambios):**
  - (a) VISTO: tras cancelar el cliente, «Se cerró sin que nadie la tomara», «Pasaron los 15 minutos» y ningún aviso (E-2141). (c) VISTO: el panel solo tiene «Lo tengo · guárdalo» y «No lo tengo». (d) VISTO: «esos artículos quedaron en 0 en tu Tienda», con llantas preguntadas.
  - (b), (e) y (f): LEÍDO (`app/panel/Solicitudes.tsx:242-243`, `apartado/[num]/ApartadoEstado.tsx:57`, `Estado.tsx:115`). (e) la vi también en un apartado rechazado: «El precio que ves es el que pagas en la caja» debajo de «NO LO TIENEN».

### campo-19 · Llantas y piezas: preguntas repetidas, una medida imposible pasa y singulares mal
- **Pasos:** Abrir «Preguntar precio» de llantas; escribir 995/99R99 y enviar.
- **Pasa:** Tras MEDIDA y CUÁNTAS LLANTAS vuelve a preguntar «¿CUÁNTAS LLANTAS NECESITA?» y «¿MEDIDA DE LA LLANTA, SI LA SABE?»; en piezas, «¿QUÉ PIEZA BUSCA?». La 995/99R99 se envía al negocio. «LA CONSIGUE EN 1 DÍAS». Con una sola respuesta «LA TIENE $85», el título dice «1 la consigue». El panel dice «vale unas horas» y son 48.
- **Debía:** Una sola vez cada pregunta, medidas dentro de lo que existe, y «Desde $85».
- **Dónde:** preguntas `ask` de las plantillas de 13 y 38; `normalizarMedida` en `lib/oficios-texto.ts`; `SolicitudAuto.tsx` (`H.all` y `p.dias`); `app/panel/Solicitudes.tsx`.
- **Arreglo propuesto:** Quitar esas preguntas de este camino, poner rangos a la medida y arreglar los singulares.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO: preguntas repetidas, 995/99R99 aceptada y enviada, «LA CONSIGUE EN 1 DÍAS» y, en el panel, «en 1 días». Capturas c19-form, c19-comparar. `lib/oficios-texto.ts:116-127`.
  - «Vale unas horas» no es falso (48 h), solo vago (`Solicitudes.tsx:181`). El título con una sola respuesta es verif-campo-2.

### campo-20 · A domicilio, los avisos dicen una hora exacta cuando la cita es una franja
- **Pasos:** Reservar a domicilio 8 AM–10 AM y confirmar.
- **Pasa:** «confirmó tu cita: 25/12 a las 8:00 AM.» La cita dice «llega entre 8 AM–10 AM».
- **Debía:** «25/12, llega entre 8 y 10 AM».
- **Dónde:** `apps/web/lib/citas-flujo.ts` (`datos()` da `hora` = inicio; plantillas `cita_ok` y `biz_cita`).
- **Arreglo propuesto:** Si la cita va a donde está el cliente, poner la franja.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO en cinco avisos, no en dos: cita_ok, biz_cita, cita_pasada, biz_cita_chg y cita_chg_ok («tu cita es el 26/12 a las 10:00 AM», con franja 10–12). Guiones 11 y 12. `lib/citas-flujo.ts:63-96`. Por código, también Hogar.

### campo-21 · El taller no puede pedir otra foto dentro de la solicitud
- **Pasos:** Responder un pre-estimado de choque necesitando una foto más.
- **Pasa:** Solo hay «Mandar un rango», «Hay que verlo» y «No lo hacemos». Para pedir la foto hay que dar un precio y escribirlo en el mensaje; después no se puede corregir («Esta solicitud ya cambió»). El cliente no tiene dónde agregar la foto, solo «Preguntar algo».
- **Debía:** «Pedir más fotos», sin cerrar la solicitud.
- **Dónde:** `app/panel/Solicitudes.tsx` (opciones de respuesta); `Solicitud.tsx`.
- **Arreglo propuesto:** Una cuarta opción que avisa al cliente y le abre las fotos.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO: solo hay tres respuestas. **Cambia:** el chat de «Preguntar algo» sí acepta fotos (`cuenta/mensajes/[negocio]/Chat.tsx:8-9`, LEÍDO): hay por dónde mandarla, pero sale solo después de responder y la foto no entra en la solicitud.

# Lo nuevo

### verif-campo-3 · Textos de taller en el traslado y de piezas en las llantas
- **Pasa:** En el traslado, las fotos piden «La pieza, la luz del tablero o donde suena» y el pie dice «el estimado final sale al ver el vehículo», aunque el transportista dé precio cerrado. En el pre-estimado de choque, la misma frase y «CÓDIGO DEL ESCÁNER». En llantas, «Mandas la pregunta a 2 negocios de piezas».
- **Dónde:** `presupuestos/PresupuestosAuto.tsx:166`, `preestimado/PreEstimado.tsx:141`, pantalla de `pieza`. Para flota ya se corrigió (LAUNCH 2419, punto 8); faltó el traslado.
- **Prueba:** VISTO, guiones 10 y 14.
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla.

### dinero-6 · El taller acepta devolver $60, solo salen $30 y al taller nadie se lo dice
- **Pasos:** 1. Servicio de $60: $30 de depósito en la app y $30 en el local. 2. El cliente pide $60 en Ayuda. 3. El taller toca «Tiene razón», deja el monto vacío (el campo sugiere «60.00») y envía.
- **Pasa:** Al taller: «Respuesta enviada. Lucía la ve en To'Latino.» y «Aceptaste: “Te devuelvo los 60 completos.”», sin monto. Al cliente: «ACEPTÓ · Te devolvemos $30», debajo de «Te devuelvo los 60 completos». Nadie dice que los otros $30 se arreglan en el local.
- **Debía:** Sugerir $30 (el tope que la nota de arriba ya dice), avisar si se recorta y decirles a los dos cuánto queda por arreglar en el local.
- **Dónde:** apps/web/lib/ayuda-cita.ts:463 (`Math.min(maxi, …)` recorta callado; «Proponer otra cosa» sí avisa cuando se pasa del tope).
- **Arreglo propuesto:** Limitar la sugerencia al tope y mostrar en los dos lados «$30 a su tarjeta; lo pagado en el local se arregla en el local».
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4879 por pantalla (v3.cjs; d6-form.png, d6-panel.png, d6-cli.png). El campo sugiere «60.00».
  - **Qué salió de la pasarela:** $30, una sola devolución (sim_refunds 1|3000). help_requests: pidió 6000, ofrecido 3000, devuelto 3000.
  - **¿Puede alguien devolver el resto?** Por la app, nadie: no queda nada cobrado. Los otros $30 fueron en efectivo y solo los devuelve el taller en persona. La solicitud queda respondida y al cliente solo le sale «Entendido».
  - **Qué cambia:** no es verdad que nadie lo diga. Justo encima del campo el taller lee «A su tarjeta puedes devolver hasta $30 … Lo pagado en el local se arregla en el local». Falta decir el recorte al enviar («Aceptaste: …», sin monto) y decírselo al cliente. El texto «los 60 completos» lo escribió quien probaba.
  - **Dónde:** lib/ayuda-cita.ts:463; sugerencia, app/panel/Citas.tsx (`sugerido`). **Hogar: sí, LEÍDO.**

### dinero-8 · «Lo final» con un campo vacío se guarda como $0 sin preguntar
- **Pasos:** 1. Trabajo con dos líneas aprobadas. 2. «Lo final (si algo salió más barato)». 3. Borrar un monto y tocar «Guardar lo final».
- **Pasa:** «Lo final quedó guardado.» y la línea queda «$0 ($95.20)». Al cerrar, el taller no la cobraría. Se puede corregir hasta cerrar.
- **Debía:** Pedir un monto, o confirmar el $0.
- **Dónde:** apps/web/app/panel/Estimado.tsx, `loFinal` (110-125): el vacío pasa por `cents("")`.
- **Arreglo propuesto:** Apagar «Guardar» con un campo vacío y confirmar cuando se escriba 0.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4880 (v3.cjs, d8.png): campo vacío → «Lo final quedó guardado.» y final_cents = 0.
  - **Por qué baja:** hay que borrar el monto y guardar, se ve «$0 ($95.20)» y se corrige hasta cerrar (lo corregí y cobró completo).
  - **Dónde:** app/panel/Estimado.tsx, `loFinal` + `cents("")`. **Hogar: sí, LEÍDO** (misma función).

### dinero-10 · El camino dice «Estimado aprobado» con hora cuando solo lo mandaron
- **Pasos:** Mandar un estimado y mirar la cita sin contestar.
- **Pasa:** «ESTIMADO LISTO · TU OK» arriba y «Estimado aprobado 4:46 PM» abajo. En inglés, «Estimate approved 4:55 PM».
- **Debía:** «Esperando tu OK» hasta que conteste.
- **Dónde:** app/(app)/cita/[num]/Estado.tsx:160 (LB).
- **Arreglo propuesto:** Rótulo según si el estimado está enviado o contestado.
- **Comprobado por otro ayudante (tal cual):**
  - C-4876: «ESTIMADO LISTO · TU OK» y abajo «Estimado aprobado 5:03 PM» sin contestar. Estado.tsx:160. **Hogar: sí, LEÍDO** («Precio aprobado»).

### dinero-11 · «Algo más» no enseña el impuesto: las partes no suman
- **Pasos:** El taller manda «algo más» con pieza y mano de obra.
- **Pasa:** «Manguera $45 · Mano de obra 0.5 h × $95 = $47.50» y pide $95.20. Faltan los $2.70 de impuesto; salen después de decidir.
- **Debía:** La línea «Impuesto $2.70», como en el estimado.
- **Dónde:** EstimadoCliente.tsx, bloque de «algo más» (`xt`).
- **Arreglo propuesto:** Usar el mismo desglose que las líneas del estimado.
- **Comprobado por otro ayudante (tal cual):**
  - C-4880: «$95.20 · Manguera $45 · Mano de obra 0.5 h × $95 = $47.50», sin los $2.70. EstimadoCliente.tsx, bloque `xt`. **Hogar: sí, LEÍDO.**

### dinero-12 · «Algo más» propone la tarjeta predeterminada y no la que ya tiene la retención
- **Pasos:** 1. Aprobar el estimado cambiando a la Visa 4242. 2. El taller pide «algo más».
- **Pasa:** Sale marcada la 9995, que el banco ya había rechazado en esa cita.
- **Debía:** Salir la 4242.
- **Dónde:** EstimadoCliente.tsx (estado inicial de `tarjeta`).
- **Arreglo propuesto:** Empezar con la tarjeta del último cobro de la cita.
- **Comprobado por otro ayudante (tal cual):**
  - EstimadoCliente.tsx:30: empieza con la tarjeta predeterminada, sin mirar la retención viva. Solo al volver a abrir la página. No lo repetí en pantalla. **Hogar: sí, LEÍDO.**

### dinero-13 · Rebaja acordada: el panel cobra $151.50 y sus números dan $176.50
- **Pasos:** 1. Acordar $25 menos en la Ayuda con el carro en el taller. 2. Marcar listo.
- **Pasa:** Panel: «APROBADO $206.50 · DEPÓSITO −$30 · RETENIDO $176.50» y botón «se cobran $151.50»; la rebaja solo se lee más abajo, en la Ayuda. Cliente: «LO FINAL $181.50» y, al cerrar, «Lo final salió $25 más barato», sin decir que fue la rebaja acordada.
- **Debía:** Una línea «Rebaja acordada −$25» en los dos lados.
- **Dónde:** app/panel/Estimado.tsx:32-42; EstimadoCliente.tsx:146.
- **Arreglo propuesto:** Pintar la rebaja como fila propia.
- **Comprobado por otro ayudante (con cambios):**
  - **Prueba:** VISTO, C-4889. Panel: «APROBADO $206.50 · DEPÓSITO −$30 · RETENIDO $176.50» y botón «se cobran $151.50». El cobro es correcto (15150).
  - **Qué cambia:** es la misma familia que dinero-6 de hogar.md (la cuenta no cuadra al bajar el precio), por otra puerta: la rebaja acordada en la Ayuda. Se arregla con aquel. **Hogar: sí, LEÍDO.**

### dinero-14 · Al entregar, el aviso dice «lo pagas en el negocio» aunque ya pagó o no debe nada
- **Pasos:** Entregar una cita de $0 (nada aprobado), o una donde el taller marcó «Efectivo».
- **Pasa:** «Tu carro está entregado … Cita C-4851: lo pagas en el negocio.» con total $0, y lo mismo en C-4856 ya pagada en efectivo.
- **Debía:** Decir «no debes nada» o «ya pagaste».
- **Dónde:** apps/web/lib/citas-flujo.ts:141 (texto fijo).
- **Arreglo propuesto:** Elegir el texto según lo que falta por pagar y si ya se anotó el pago.
- **Comprobado por otro ayudante (tal cual):**
  - C-4876 (total $0) y C-4879 (efectivo ya anotado): «te entregó tu carro … lo pagas en el negocio.» lib/citas-flujo.ts:141. **Hogar: no** (VISTO: no sale ese aviso).

### dinero-15 · El millaje que anota el taller no se ve en esa cita
- **Pasos:** 1. Recibir el carro anotando 91,234. 2. Mirar la cita en el panel.
- **Pasa:** Sigue diciendo «2016 Honda Civic · 84,000 mi». El texto del campo promete «Queda en la cita».
- **Debía:** «Entró con 91,234 mi».
- **Dónde:** apps/web/lib/citas-flujo.ts:371 guarda `details.mi_in` y ninguna pantalla lo lee (grep en apps/web).
- **Arreglo propuesto:** Mostrar `mi_in` en la ficha de la cita.
- **Comprobado por otro ayudante (tal cual):**
  - C-4880: details.mi_in = 91234; el panel sigue en «2016 Honda Civic» sin millas. Solo lo escribe citas-flujo.ts:371; nadie lo lee. La cita siguiente sí sale con 91,234. **Hogar: no aplica.**

### dinero-16 · Antes de contestar el estimado de un «Desde», ya sale «TOTAL $0» y «Vuelve a tu tarjeta $30»
- **Pasos:** Cita «Desde $180» con depósito; el taller manda el estimado; no contestar.
- **Pasa:** «TOTAL $0» y «Depósito pagado −$30 · Vuelve a tu tarjeta $30», como si ya hubiera dicho que no.
- **Debía:** «Por aprobar», sin prometer la devolución todavía.
- **Dónde:** apps/web/lib/estimados.ts (la cuenta con 0 aprobado); EstimadoCliente.tsx, «Tu dinero».
- **Arreglo propuesto:** No pintar «vuelve» ni total mientras el estimado esté sin contestar.
- **Comprobado por otro ayudante (tal cual):**
  - C-4876, sin depósito: «TOTAL $0» antes de contestar. La parte «Vuelve a tu tarjeta $30» no la repetí; la cuenta de lib/estimados.ts (`vuelve`, línea 135) la da igual. **Hogar:** solo `hora` y `area`, LEÍDO. Con visita no pasa (VISTO, C-4883).

### dinero-17 · Diagnóstico de precio cerrado: abajo dice «Desde $89»
- **Pasos:** Reservar el diagnóstico de $89.
- **Pasa:** «PRECIO $89», pero la barra y el resumen dicen «DESDE $89».
- **Debía:** «$89» en los tres.
- **Dónde:** app/(app)/n/[id]/visita/Visita.tsx:102 y :304 (`desdeK` incluye `diag`).
- **Arreglo propuesto:** Sacar `diag` del rótulo «Desde».
- **Comprobado por otro ayudante (tal cual):**
  - Paso 3 de C-4877: «PRECIO … $89 | Desde | $89». Visita.tsx:102, 304 y 350. Sacar `diag` solo de los rótulos de 304 y 350: `desdeK` también decide las fotos y el texto «Te llega el estimado…», que sí le tocan. **Hogar: sí, LEÍDO** (`visita`).

### dinero-18 · La misma devolución dice dos plazos
- **Pasos:** Cancelar a tiempo una cita con depósito cobrado.
- **Pasa:** Arriba «3 a 5 días hábiles»; en DINERO «1 a 5 días hábiles».
- **Debía:** Un solo plazo.
- **Dónde:** app/(app)/cita/[num]/Estado.tsx, encabezado y bloque DINERO.
- **Arreglo propuesto:** Una sola frase compartida.
- **Comprobado por otro ayudante (tal cual):**
  - Estado.tsx:71 «3 a 5 días hábiles» y :214 «1 a 5 días hábiles». El aviso dice 3 a 5. **Hogar y las demás citas con depósito: sí, LEÍDO.**

### mesa-3 · La medida de llanta se guarda sola al elegir el modelo, no se ve ni se puede corregir en «Editar vehículo», y le llega al taller
- **Pasos:** 1. Mi cuenta › Mis vehículos › Agregar: Toyota, Camry, 2020, Guardar. 2. Ver la tarjeta. 3. Editar. 4. Reservar un servicio por llanta.
- **Pasa:** «CARRO · GOMAS 215/55R17» (Accord: 225/50R17) sin que nadie la escribiera. El formulario tiene MARCA, MODELO, AÑO, MILLAJE, TIPO, PLACA, VIN: no hay medida. La cita dice «4 llantas · 215/55R17».
- **Debía:** No inventarla (depende de la versión), o mostrarla como sugerida y editable. La ayuda dice «medida de llantas… opcional» al agregar y el campo no existe.
- **Dónde:** apps/web/app/(app)/n/[id]/Oficios.tsx:37-41 (tabla de modelos) y :462 aprox. (`setF({ ...f, model: n, sz, tire })`); docs/ayuda/auto-mis-vehiculos.md:14
- **Arreglo propuesto:** Campo «Medida de llantas · opcional» en el formulario, sin rellenar (o marcado «sugerida, confírmala»).
- **Comprobado por otro ayudante (tal cual):**
  - Nissan › Altima › 2019 › Guardar: el formulario no enseña ninguna medida y la lista dice «CARRO · GOMAS 215/60R16»; llega a la cita y al panel del taller. m3-form.png.
  - Baja: en la reserva el campo se ve y se cambia, y el precio no depende de la medida. Solo marcas y modelos de la tabla (Oficios.tsx:37-45). La ayuda sí promete un campo que no existe (docs/ayuda/auto-mis-vehiculos.md:14).

### mesa-4 · Con dos teléfonos abiertos, guardar en el segundo borra placa y millaje que puso el primero, y dice «Vehículo guardado»
- **Pasos:** 1. Misma persona en dos sesiones, las dos en Mis vehículos › Editar el Civic. 2. A: placa AAA1111, millaje 52000, Guardar. 3. B (abierta antes): cambia solo el modelo a Accord, Guardar.
- **Pasa:** Base: antes «Civic|52000|AAA1111», después «Accord|(vacío)|(vacío)» y aparece medida 225/50R17. B: «Vehículo guardado.»
- **Debía:** Guardar solo lo que cambió, o avisar «Se cambió en otro teléfono».
- **Dónde:** apps/web/lib/vehiculos.ts:93-106 (editar pisa todos los campos, sin versión)
- **Arreglo propuesto:** Mandar updated_at y rechazar si cambió.
- **Comprobado por otro ayudante (tal cual):**
  - Dos sesiones reales: A guarda placa VRF2222; B, abierta antes, cambia solo el año: queda «2018|Altima|(sin placa)» y dice «Vehículo guardado». lib/vehiculos.ts:104-105.
  - Baja: exige tener la misma edición abierta en dos aparatos; se pierde un dato opcional que la persona vuelve a escribir.

### mesa-7 · A las 4:46 PM las tarjetas siguen diciendo «Listo hoy · antes de las 2 PM»
- **Pasos:** 1. /c/auto después de la hora límite (ES y EN).
- **Pasa:** «Listo hoy · antes de las 2 PM» / «Same day · before 2 PM» en casi todas; el filtro «Listo el mismo día» devuelve 28.
- **Debía:** Pasada la hora (o cerrado), no decir «hoy»: «Mismo día si lo dejas antes de las 2 PM».
- **Dónde:** apps/web/app/(app)/c/[slug]/CategoriaVista.tsx:224 (no mira la hora)
- **Arreglo propuesto:** Cambiar el texto a la condición, o comparar con la hora de la ciudad.
- **Comprobado por otro ayudante (tal cual):**
  - A las 4:5x PM, en verde: «Listo hoy · antes de las 2 PM». CategoriaVista.tsx:224, sin mirar la hora. m1-grupo.png.
  - Alcance: Hogar tiene la misma frase («Llega hoy · antes de las…», :207, LEÍDO). Baja: la condición está escrita al lado. Muchas de esas tarjetas son datos de ejemplo, pero la regla es de la app.

### mesa-9 · El «se cotiza» de un yonke no sale sin inventar un rango de precio
- **Pasos:** 1. Alta de Deshuesadero. 2. Panel › «Motor usado» (se cotiza). 3. Escribir solo «Hasta» o nada.
- **Pasa:** «SUELE SALIR DESDE $ / HASTA $»; Guardar apagado con uno solo; lo que no tiene rango sigue oculto («Muestra un servicio que se cotiza · Así te llegan las solicitudes»). Además pide «DURA 1 h» y «EL CLIENTE: Lo deja» a una pieza, y la ficha dice «1 H · LO DEJAS».
- **Debía:** Una pieza «se cotiza» se publica sin rango, sin duración ni «lo dejas».
- **Dónde:** apps/web/app/panel/Oficios.tsx (editor, caso cotiza); apps/web/lib/oficios.ts
- **Arreglo propuesto:** Rango opcional en repuestos; quitar duración y entrega.
- **Comprobado por otro ayudante (con cambios):**
  - El rango es obligatorio a propósito (lib/oficios.ts:163 y :207, app/panel/Oficios.tsx:253): regla de producto por ajustar, no un fallo. Para una pieza sí estorba: «1 H · LO DEJAS · SUELE SER $300–$900» (m9.png, m9-hoja.png). No busqué si el fundador lo decidió más allá de DECISIONES, LAUNCH y los planes de Auto: ahí no aparece.
  - Lo grave de verdad de esta pantalla es otra cosa: ver verif-mesa-1.

### mesa-10 · La vista previa del alta dice «En To'Latino desde d 2026» (en inglés «since e 2026»)
- **Pasos:** 1. /publica hasta el paso 5.
- **Pasa:** «En To'Latino desde d 2026».  - **Debía:** «desde dic 2026».
- **Dónde:** apps/web/app/(app)/publica/vista.ts:33 y :42 (`mes` es texto y se usa `mes[0]`/`mes[1]`). Vale para todas las categorías.
- **Arreglo propuesto:** `MESES(true)[m]` / `MESES(false)[m]`.
- **Comprobado por otro ayudante (tal cual):**
  - app/(app)/publica/vista.ts:33 (`mes` es texto) y :42 (`mes[0]`). Todas las categorías. No repetí el alta en pantalla.

### mesa-11 · Textos de taller donde no hay taller
- **Pasos:** Abrir fichas de grúa, lavado a domicilio y yonke, y reservar el lavado.
- **Pasa:** «El taller te da el estimado antes de tocar el carro» (grúa de precio fijo, lavado, yonke); «¿QUÉ CARRO ES? va con tu cita y tu estimado»; en el lavado «El mecánico va a donde está»; en el yonke «Manda fotos y… te da un rango antes de reservar».
- **Debía:** Frase por familia.  - **Dónde:** apps/web/app/(app)/n/[id]/Oficios.tsx:152 y el paso de lugar de la visita
- **Arreglo propuesto:** Texto según familia.
- **Comprobado por otro ayudante (tal cual):**
  - Grúa y yonke: «El taller te da el estimado antes de tocar el carro» (Oficios.tsx:152). Lavado: «El mecánico va a donde está» (app/_dir/LugarCarro.tsx:108; ese es el archivo). m11-lava.png.

### mesa-12 · El alta pregunta cosas de taller a una grúa o yonke y da por hecho «Tengo taller»
- **Pasos:** Alta de Grúas y de Deshuesadero, paso 2.
- **Pasa:** «¿Cómo te llamas?…» paso 2: «Tengo taller» ya marcado, «¿Cuántas bahías tienes? 2»; la grúa queda «op: local», con dirección pública y «PAGO En el local»; el lavado a domicilio sale con zona 10 mi preseleccionada y «PAGO En el local».
- **Debía:** Grúa: a domicilio y 24 h como partida; sin bahías.
- **Dónde:** apps/web/app/(app)/publica (paso C1)
- **Arreglo propuesto:** Valores de partida por familia.
- **Comprobado por otro ayudante (tal cual):**
  - lib/onb/datos.ts:120 (`def: 'taller'`) y :121 (bahías, 2), para toda la categoría.

### mesa-13 · Botón «Booking» en negocios que solo se llaman
- **Pasos:** /buscar?q=grua o yonke › «Booking» en la tarjeta.
- **Pasa:** Lleva a la ficha, donde el único botón es «Llamar»/«Pedir ahora»; la barra de la ficha también dice «Booking». Buscar además titula «Platos y servicios» en Autos.
- **Debía:** «Llamar» / «Pedir ayuda».
- **Arreglo propuesto:** Rótulo según lo que se puede hacer.
- **Comprobado por otro ayudante (tal cual):**
  - /buscar?q=grua: «Booking» en la tarjeta de una grúa abierta; en la ficha, la barra fija también, aunque el servicio es «Pedir ahora» (Pro) o «Llamar» (Free). Oficios.tsx:578 y :591. m13.png.

### mesa-14 · Cifras y estados del equipo y del panel que no cuadran
- **Pasos:** Panel › Tu página con 3 servicios; 360 › Lo que vende; Super Admin › Transacciones con una cita confirmada para pasado mañana.
- **Pasa:** «Agrega 3 o más servicios» teniendo 3 (cuenta solo los visibles, no lo dice); 360: «$0.00 · apagado por el dueño» en servicios a los que nunca se puso precio; Transacciones: la cita del viernes dice «EN CURSO».
- **Debía:** «Pon precio a 2», «sin precio», «Confirmada».
- **Arreglo propuesto:** Ajustar rótulos. (Sin fecha en la fila y sin poder cerrar la cita ya están en Hogar, admin-avisos-6/7.)
- **Comprobado por otro ayudante (con cambios):**
  - «Agrega 3 o más servicios» con 3 guardados y 1 visible: lib/panel-reglas.ts:16 (cuenta los visibles con precio, a propósito: lib/panel.ts:189). Falta decirlo.
  - «EN CURSO» en una cita confirmada para el viernes: lib/admin-tx.ts:27; todas las categorías con citas.
  - «$0.00 · apagado por el dueño»: app/admin/N360.tsx:340 (LEÍDO; mis servicios ya tenían precio).

### verif-mesa-3 · La tarjeta «HOY» de la ficha enseña la garantía, y sin garantía dice «—» con punto verde, aun cerrado
- **Pasos:** Abrir la ficha Pro de un taller sin garantía puesta. **Pasa:** «HOY · MIÉRCOLES 23 DIC | —». **Debía:** el horario de hoy, como en la ficha Free («Abierto hasta las 6 PM»).
- **Dónde:** app/(app)/n/[id]/FichaNueva.tsx:171-172 y :177 (usa el primer dato del riel, que en Auto es GARANTÍA)
- **Prueba:** VISTO en dos grúas (m1-f-cerrado.png) + LEÍDO. **Arreglo propuesto:** abierto/cerrado de hoy como título.
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla y releído en el código por la sesión que juntó el informe.

### verif-mesa-4 · En inglés, el historial de la cita en el panel pone las fechas al revés («23/12»)
- **Pasa:** «Booking requested | 5:03 PM · 23/12». El aviso sí dice «12/25». **Debía:** 12/23.
- **Dónde:** se pinta en app/panel/Citas.tsx:250 (`t.at`); no localicé dónde se arma el texto. **Prueba:** VISTO (v8.cjs, v10.cjs, ay-dueno.png).
- **Comprobado:** lo encontró quien comprobaba; visto en pantalla, falta localizar en el código dónde se arma la fecha.
