# Autos: cierre

> **Cerrada el 25 dic (KV) sobre 4c290b3e8.** Los cuatro arreglos de la 10 se sirvieron el 26 dic (e15e5b9d8, 916 migraciones): 303631117, 12a8e80fd, 4cdaddc44 y 61dc771df, comprobado por el código servido, no en pantalla. Quedan, fuera de la lista: que el fundador pruebe «Llamar» en su iPhone (servido en la 9, 7b4031770) y, antes de abrir, repetir el recorrido con Stripe de verdad. Lo nuevo va a `docs/LAUNCH-CHECKLIST.md`, salvo un fallo de verdad.

Lista cerrada: los 14 puntos que frenan abrir (AUT-1, 2, 3, 33, 34, 42, 43, 48, 49, 50, 60, 61, 62 y 88), los 39 que se notan (AUT-4 a 19, 35 a 38, 44, 45, 51 a 53, 63, 64, 71, 72, 74 a 79 y 83 a 86) y AUT-90. Son 54 puntos: **54 hechos** (AUT-19, el último, en A2). Revisado contra el código en 2ab4f91b5. «Hecho» quiere decir que el código ya no tiene el fallo; no se corrió ninguna prueba para esta tabla. Subida: servida = en main (598ddd5fa); citas + Belleza = c59521840, sin servir; A1 = 2ab4f91b5, sin servir; A2 = la siguiente.

**A1 y A2, servidas el 25 dic** (22915a42b, 753 migraciones; 390e25d42, 761 migraciones). En las tablas, «sin servir» quiere decir cómo estaba cada subida cuando se escribió la fila.

**Recorrido en pantalla, 24 dic, en una copia limpia de 3f1b7aabc** (cliente, negocio y Super Admin; español e inglés; cobros simulados, comprobados en la base): 48 vistos bien, 4 con fallo (AUT-50, 74, 77 y 83) y 2 que faltan (AUT-19 y 53). AUT-50 se arregló después en A1 (681ee972d) y lo vio Auto; los otros tres van en A2 y se repasan entonces. También se vio lo que el informe dejó en «No se probó»: revisión antes de comprar, inspección y emisiones con cobro y cancelación; «Hay que verlo» y «Preguntar algo»; negocio solo a domicilio recién dado de alta y su «No puedo»; pieza cerrada desde Super Admin; flotas y traslado en inglés; sin señal; fotos de un carro; tope del cargo por documentos; dos devoluciones a la vez. Sigue sin probarse: Stripe de verdad, la disputa del banco y «No llegó» en la revisión antes de comprar y la inspección. La columna dice el número, el aparato y el idioma con que se vio cada punto.

**Repaso sobre A2, 24 y 25 dic, en pantalla** (d3aff0849; los tres últimos restos, de AUT-16, 19 y 50, en af5b56dbe): los 54 puntos quedan vistos bien. También el depósito al guardar «Citas», en Auto y en Hogar. Seguridad · S-133, vista en pantalla el 25 dic sobre A2 (af5b56dbe + b8bfb02f2), en Auto y en Hogar: bien. **Autos pasa**, con cobros simulados; con Stripe de verdad se repite antes de abrir (LAUNCH).

**Recorrido sobre el paquete 7, 25 dic, en una copia limpia de 4770ceb8e** (base recién sembrada, 872 migraciones; cobros simulados, comprobados en la base; entonces sin servir): 53 de los 54 puntos vistos bien en pantalla. AUT-18 no se pudo provocar a esa hora de la mañana: se vio editando las horas de una cita propia, y su prueba (urgencia-otra) pasa. Lo que se escribe antes de que la página despierte llega a la solicitud de una pieza y a una reserva. Pruebas: 58 de 59 pasan (autos-segunda, con su arreglo e2519ece2: escogía un taller sin servicios); la que queda es de Mercados (alta-respuestas) y no toca Autos.

Lo que salió, sin que ninguno cobre mal (en LAUNCH): antes del estimado, la cita y el panel de un taller que cobra con tarjeta dicen que el resto se paga en el local (no es AUT-38, que era la pantalla del estimado y está bien); y un trabajo empezado puede quedar sin nadie que lo tome si sale del equipo la única persona marcada en ese servicio.

**El 7, servido el 25 dic a las 19:40 UTC** (4c290b3e8, 872 migraciones). Frente a befd7012e, donde pasó todo Autos, solo cambian tres archivos de prueba: la app es la misma.

**Repaso sobre el 7 definitivo, 25 dic, en copia limpia de befd7012e** (cobros simulados; entonces sin servir): se repitió lo que cambió desde 4770ceb8e. El trabajo empezado que se queda sin nadie se vio en pantalla, terminado y cancelado, con su dinero comprobado en la base. AUT-18 se vio en pantalla con la ciudad puesta en las 11 PM: la persona y la grúa leen «11:29 PM – 12:59 AM», en teléfono y computadora, en español. Corrieron 65 pruebas y cayeron dos, las dos por la propia prueba: cotizado-vale (cae solo por la mañana de Hazleton) y auto-e3-textos (tomaba a una persona ya quitada del equipo; corregida, pasa).

**Pendiente conocido al cerrar el 7:** en Safari, en el panel de una cita a domicilio, «No pude entrar» › «Llamar» recarga la página y se pierde lo escrito; la llamada queda registrada. Venía de antes. Arreglado en la 9, verde en el Safari del CI (iPhone SE y iPad); se cierra al servirse.

**Autos sobre la 9, 25 dic, en copia limpia de c5cea9eba** (sin servir): 80 pruebas, 79 verdes. La roja, equipo-avisos, no es de Autos y ya está corregida en 5bd1f3b5b. Dinero y candados, igual que en el 7. Lo que cambió después (82fd89290 y 5bd1f3b5b) se construyó y se probó aparte: bien.

**La fecha de «Presupuestos» en WebKit** (traslado, página dormida, 25 dic): tecleada y como la deja un selector, la página la reconoce al despertar. Se probó con WebKitGTK, que no es un iPhone. **Falta verla en un iPhone de verdad**, puesta con su selector.

## Frenan abrir (14 de 14)

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-1 | «12,50» en el estimado se cobraba como $1,250 | Hecho | b6f205bad | numero-ambiguo (el lector común) y guardián montoVacio | servida | sí · C-4831, teléfono ES |
| AUT-2 | El depósito perdía el punto: «25.00» eran $250 | Hecho | b6f205bad | citas-deposito-guardar, numero-ambiguo, guardián montoVacio | servida | sí · panel, teléfono ES |
| AUT-3 | Estimado que llega con la cita abierta: rechazaba todo | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4831 y C-4833, teléfono ES y computadora EN |
| AUT-33 | Con depósito cobrado decía que nada se había cobrado | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4835, computadora EN |
| AUT-34 | Tras «No había nadie» pedía pago y reseña | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4838 y C-4839, teléfono ES y computadora EN |
| AUT-42 | Diagnóstico «gratis con el arreglo»: nunca se cobraba | Hecho | 130ea0ad1 | visita-minimo (caso 10) | citas + Belleza | sí · C-4831 (rechaza, $95) y C-4833 (aprueba, $0), teléfono ES y computadora EN |
| AUT-43 | Prometía retener depósito sin cuenta de cobro | Hecho | 02c726edb | cobros-para-todos y su guardián | servida | sí · C-4840, teléfono ES |
| AUT-48 | El negocio debía llamar y no tenía teléfono | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | sí · D-8101 y D-8102, teléfono ES y computadora EN |
| AUT-49 | Se guardaba un precio distinto del que vio | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | sí · D-8103, teléfono ES |
| AUT-50 | Un GAP de $495 decía «Gratis» | Hecho | 591eaad78 | visitas-lo-que-vio | A1 | sí, en A2 · D-8104, D-8105, D-8109, D-8111 y D-8112, teléfono ES y computadora EN |
| AUT-60 | Avisos del panel que abrían «No encontramos esta página» | Hecho | 691fdea23 | avisos-abren | servida | sí · teléfono ES; reseña y equipo con avisos reales, el resto con el aviso puesto a mano |
| AUT-61 | Apagar Citas dejaba la cita viva sin entrada | Hecho | 10721c541 | cierre-con-citas-ui, nada-suelto | citas + Belleza | sí · C-4832, teléfono ES |
| AUT-62 | Taller sin punto en el mapa: todo «fuera de zona» | Hecho | 1e5a7772f | domicilio-sin-punto | citas + Belleza | sí · C-4834, teléfono ES y computadora EN |
| AUT-88 | El equipo no podía devolver una cita sin depósito | Hecho | 972216460 | tx-devolver-queda, guardián devolverDiceLoQueQueda | citas + Belleza | sí · C-4835, computadora ES |

## Se notan (39 de 39)

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-4 | Carro nuevo decía «inspección: Sí» solo, aun salvage | Hecho | 6b4b1b588 | sqlsq2-autos | A1 | sí · carro 1023, teléfono ES |
| AUT-5 | Cambiar la garantía cambiaba la de todos los carros | Hecho | a6a6de57f | autos4ic | A1 | sí · teléfono ES |
| AUT-6 | «Vendido» cancelaba pruebas de manejo sin preguntar | Hecho | a6a6de57f | sin prueba propia | A1 | sí · D-8103, teléfono ES |
| AUT-7 | Sin señal decía «Ya estaba al día» | Hecho | 3d32d1f6c | sin prueba propia | citas + Belleza | sí · teléfono ES |
| AUT-8 | La ayuda prometía reiniciar el recordatorio al anotar | Hecho | 066d8c91a | sin prueba propia | citas + Belleza | sí · teléfono ES |
| AUT-9 | Los carros escritos en el alta no llegaban | Hecho (el alta ya no los pide: van en el panel) | 1a1253f14 | alta-respuestas (dealer) | servida | sí · computadora EN |
| AUT-10 | Depósito sobre el tope decía «Guardado» y quedaba $0 | Hecho | 7a0d1b811 | citas-deposito-guardar | servida | sí · panel, teléfono ES |
| AUT-11 | «Estimado aprobado» antes de que el cliente aprobara | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4831 y C-4833, teléfono ES y computadora EN |
| AUT-12 | No se podía agregar un carro anterior a 2000 | Hecho | 066d8c91a | veh-mios-ui | citas + Belleza | sí · teléfono ES |
| AUT-13 | Apartado caído: «Ya apartaste» y ofertas cerradas | Hecho | 9df37e5e3 | autos-segunda (la reapertura) | A1 | sí · Z-2114, teléfono ES |
| AUT-14 | Con una respuesta el titular no decía precio | Hecho | 066d8c91a | sin prueba propia | citas + Belleza | sí · Q-2112, computadora EN |
| AUT-15 | «No puedo» del taller gastaba la cotización | Hecho | 9df37e5e3 | autos-segunda | A1 | sí · Q-2115, teléfono ES y computadora EN |
| AUT-16 | La cotización de un carro servía para otro | Hecho | 9df37e5e3 | autos-segunda | A1 | sí, en A2 · C-4896 y C-4899, teléfono ES y computadora EN: la hoja y la reserva dejan fijo el carro cotizado |
| AUT-17 | Cotización vencida sin respuestas no avisaba | Hecho | 9df37e5e3 | sin prueba propia en Auto (hogar-hasta-3 lo cubre en Hogar) | A1 | sí · Q-2107, Z-2108 y Q-2109, teléfono ES |
| AUT-18 | Urgencia de medianoche terminaba antes de lo prometido | Hecho | 4c0d1d997 | urgencia-otra | citas + Belleza | sí, en A2 · E-2126 y C-4900, teléfono ES: aceptada 11:35 PM; cliente, panel y aviso dicen 12:35 AM |
| AUT-19 | El taller no puede marcar que no trajo el carro | Hecho: «No llegó» en el taller, con pregunta, plazo para «Sí fui», «Me equivoqué» y el depósito detenido | 0c34d0815 | taller-no-llego, cita-silencio, guardián noLlegoSeContesta | A2 | sí, en A2 · C-4877, 4878, 4880 a 4886, 4888, 4894, 4895, 4901 y 4902, teléfono ES y computadora EN: el depósito se mueve una sola vez |
| AUT-35 | Estimado sin contestar: la cita decía TOTAL $0 | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4831 y C-4833, teléfono ES y computadora EN |
| AUT-36 | Seguridad · S-107 | Hecho | 2fe7e7df0 | cotizado-vale y su guardián | A1 | sí · C-4835 y C-4852, teléfono ES y computadora EN |
| AUT-37 | «No había nadie» se quedaba el depósito de un toque | Hecho | 78421d871 | no-pude-entrar-ui, guardián noLlegoSeContesta | A1 | sí · C-4838 y C-4839, teléfono ES |
| AUT-38 | Diagnóstico: «pagas en el taller» y va a tarjeta | Hecho | b79b836fb | tu-dinero-cita, visita-minimo | citas + Belleza | sí · C-4831 y C-4833, teléfono ES y computadora EN |
| AUT-44 | La medida de las gomas se adivinaba y guardaba | Hecho | 066d8c91a | veh-mios-ui, veh-mios | citas + Belleza | sí · teléfono ES |
| AUT-45 | Carro que no circula ofrecía prueba de manejo | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | sí · carros 1023 y 975, computadora EN |
| AUT-51 | «Otra hora»: decía que la hora no estaba libre | Hecho | 591eaad78 | sin prueba propia del texto | A1 | sí · D-8103, teléfono ES |
| AUT-52 | Un salvage salía igual que uno limpio al buscar | Hecho | 591eaad78 | visitas-lo-que-vio | A1 | sí · computadora EN |
| AUT-53 | No se cambia la hora de una prueba de manejo | Hecho | 21ad4edba | visita-cambiar-hora, guardián y «al revés» de visitas | A2 | sí, en A2 · D-8106 a D-8110, teléfono ES y computadora EN |
| AUT-63 | La vista previa del alta decía «desde d 2026» | Hecho | 7180cfff1 | sin prueba propia | servida | sí · teléfono ES y computadora EN |
| AUT-64 | En la vista previa un servicio sin precio salía «$0» | Hecho | 1a1253f14 | sin prueba propia | servida | sí · teléfono ES |
| AUT-71 | «Cancelada» llevaba la hora de la confirmación | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4840 y C-4842, teléfono ES y computadora EN |
| AUT-72 | «Listo aprox.» solo ofrecía hoy y tres días | Hecho | 9df37e5e3 | taller-progreso (solo el tope del servidor) | A1 | sí · C-4832, teléfono ES |
| AUT-74 | La franja de auxilio salía sin minutos | Hecho | 144ecd7b0 | sin prueba propia | citas + Belleza | sí, en A2 · C-4890 y C-4891, teléfono ES y computadora EN |
| AUT-75 | Un remolque llegaba como cambio de goma | Hecho | 9df37e5e3 | autos-segunda | A1 | sí · E-2111, computadora EN |
| AUT-75, segunda parte | Con los sugeridos del catálogo sin marcar, salía el servicio de grúa más barato aunque fuera otro. Cada sugerido dice ya para qué urgencia es (1375) y varios sin marcar no se adivinan | Hecho | 4878fa564 a 063f781f9 | autos-segunda, auto-fam-urgencia, guardián salidaQueVio | A2 | sí, el panel · Grúas El Primo, teléfono y computadora ES |
| AUT-76 | Los extras parecían cobrarse dos veces | Hecho | 9df37e5e3 | sin prueba propia | A1 | sí · C-4840, teléfono ES |
| AUT-77 | Traslado con textos de taller y sin destino | Hecho | 9df37e5e3 | traslado-ui (destino; sin prueba de origen igual a destino) | A1 | sí, en A2 · C-4896 y C-4899, teléfono ES y computadora EN |
| AUT-78 | La cita no se refrescaba antes de recibir el carro | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4835, computadora EN |
| AUT-79 | Nombraba una sola tarjeta con dos retenciones | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí · C-4835, computadora EN |
| AUT-83 | «Vendido hoy $0» con citas cobradas | Hecho | 3e124ee25 | c6-vendido-base | citas + Belleza | sí, en A2 · C-4879 y C-4887, y Hogar C-4889, teléfono ES y computadora EN: cuadra con lo cobrado |
| AUT-84 | Seguridad · S-107 | Hecho | 2fe7e7df0 | cotizado-vale y su guardián | A1 | sí · quisqueya, teléfono ES |
| AUT-85 | Cierre temporal con citas no avisaba | Hecho | 10721c541 | fuera-de-horario, cierre-con-citas-ui | citas + Belleza | sí · C-4836, teléfono ES y computadora EN |
| AUT-86 | Alta a domicilio: el botón pedía marcar un día | Hecho | 3015aa225 | alta-hogar-base (en Hogar; mismo botón) | servida | sí · teléfono ES |

## AUT-90

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-90 | «No había nadie» pregunta antes y deja «Me equivoqué» | Hecho | 4fbe71ea6 | no-pude-entrar-ui, cita-si-fui, guardián noLlegoSeContesta | A1 | sí · C-4838 y C-4839, teléfono ES y computadora EN |

**Menores hechos:** AUT-20 a 28 (27 con Venta de Autos), 29 (menos la ficha del concesionario), 31, 32, 39 a 41, 46, 47, 54, 56 a 58, 65 a 70, 73, 80 (quedó cubierto por HGR-21, en citas + Belleza), 81, 82 y 87. De esta línea solo se comprobaron en el código 23, 27 y 80; el resto viene de la lista anterior.

**Menores que quedan:** AUT-29 (la ficha del concesionario), AUT-30 (en parte, según el relevo de Venta de Autos; sin comprobar aquí), AUT-55 (el enlace de un carro oculto sigue dando «no está») y AUT-59 (la oferta por tu carro no pide los datos del carro).

## Lo que encontró el recorrido final (24 dic, sobre A1)

| Punto | Qué quedaba | Estado | Prueba | Subida |
|---|---|---|---|---|
| AUT-50 | Un servicio sin precio decía «Gratis» al ver cómo se paga, y la grúa ofrecía «Pedir oferta» | Hecho | visitas-lo-que-vio | A1 |
| AUT-83 | «Vendido hoy» salía en $0 en Hoy fuera de Comida | Hecho | cita-pago-total (en pantalla) | A2 |
| (dinero) | Guardar «Citas» en el panel podía cambiar en silencio en qué servicios se pide el depósito | Hecho | citas-deposito-guardar | A2 |
| AUT-77 | «Esperas en el taller» debajo de la hora de un traslado | Hecho | se mira en pantalla | A2 |
| AUT-74 | «CUÁNDO» daba dos horas de más en una urgencia | Hecho | urgencia-ui | A2 |
| AUT-16 | Con una cotización, «Cambiar» dejaba elegir otro carro y la cita salía con el cotizado | Hecho | autos-segunda | A2 |
| AUT-18 | Cerca de medianoche, «CUÁNDO» y la franja decían 11:59 PM aunque se prometió para después de las 12 | Hecho | urgencia-otra (a las 11 PM) | A2 |
