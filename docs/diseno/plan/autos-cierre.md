# Autos: cierre

Lista cerrada: los 14 puntos que frenan abrir (AUT-1, 2, 3, 33, 34, 42, 43, 48, 49, 50, 60, 61, 62 y 88), los 39 que se notan (AUT-4 a 19, 35 a 38, 44, 45, 51 a 53, 63, 64, 71, 72, 74 a 79 y 83 a 86) y AUT-90. Son 54 puntos: **53 hechos y falta 1 (AUT-19)**. Revisado contra el código en 2ab4f91b5. «Hecho» quiere decir que el código ya no tiene el fallo; no se corrió ninguna prueba para esta tabla. Subida: servida = en main (598ddd5fa); citas + Belleza = c59521840, sin servir; A1 = 2ab4f91b5, sin servir; A2 = la siguiente.

## Frenan abrir (14 de 14)

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-1 | «12,50» en el estimado se cobraba como $1,250 | Hecho | b6f205bad | numero-ambiguo (el lector común) y guardián montoVacio | servida | no |
| AUT-2 | El depósito perdía el punto: «25.00» eran $250 | Hecho | b6f205bad | citas-deposito-guardar, numero-ambiguo, guardián montoVacio | servida | no |
| AUT-3 | Estimado que llega con la cita abierta: rechazaba todo | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí, 24 dic, antes de servirse |
| AUT-33 | Con depósito cobrado decía que nada se había cobrado | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí, 24 dic, antes de servirse |
| AUT-34 | Tras «No había nadie» pedía pago y reseña | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | sí, 24 dic, antes de servirse |
| AUT-42 | Diagnóstico «gratis con el arreglo»: nunca se cobraba | Hecho | 130ea0ad1 | visita-minimo (caso 10) | citas + Belleza | no |
| AUT-43 | Prometía retener depósito sin cuenta de cobro | Hecho | 02c726edb | cobros-para-todos y su guardián | servida | no |
| AUT-48 | El negocio debía llamar y no tenía teléfono | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | no |
| AUT-49 | Se guardaba un precio distinto del que vio | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | no |
| AUT-50 | Un GAP de $495 decía «Gratis» | Hecho | 591eaad78 | visitas-lo-que-vio | A1 | no |
| AUT-60 | Avisos del panel que abrían «No encontramos esta página» | Hecho | 691fdea23 | avisos-abren | servida | no |
| AUT-61 | Apagar Citas dejaba la cita viva sin entrada | Hecho | 10721c541 | cierre-con-citas-ui, nada-suelto | citas + Belleza | no |
| AUT-62 | Taller sin punto en el mapa: todo «fuera de zona» | Hecho | 1e5a7772f | domicilio-sin-punto | citas + Belleza | no |
| AUT-88 | El equipo no podía devolver una cita sin depósito | Hecho | 972216460 | tx-devolver-queda, guardián devolverDiceLoQueQueda | citas + Belleza | no |

## Se notan (38 de 39)

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-4 | Carro nuevo decía «inspección: Sí» solo, aun salvage | Hecho | 6b4b1b588 | sqlsq2-autos | A1 | no |
| AUT-5 | Cambiar la garantía cambiaba la de todos los carros | Hecho | a6a6de57f | autos4ic | A1 | no |
| AUT-6 | «Vendido» cancelaba pruebas de manejo sin preguntar | Hecho | a6a6de57f | sin prueba propia | A1 | no |
| AUT-7 | Sin señal decía «Ya estaba al día» | Hecho | 3d32d1f6c | sin prueba propia | citas + Belleza | no |
| AUT-8 | La ayuda prometía reiniciar el recordatorio al anotar | Hecho | 066d8c91a | sin prueba propia | citas + Belleza | no |
| AUT-9 | Los carros escritos en el alta no llegaban | Hecho (el alta ya no los pide: van en el panel) | 1a1253f14 | alta-respuestas (dealer) | servida | no |
| AUT-10 | Depósito sobre el tope decía «Guardado» y quedaba $0 | Hecho | 7a0d1b811 | citas-deposito-guardar | servida | no |
| AUT-11 | «Estimado aprobado» antes de que el cliente aprobara | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | no |
| AUT-12 | No se podía agregar un carro anterior a 2000 | Hecho | 066d8c91a | veh-mios-ui | citas + Belleza | no |
| AUT-13 | Apartado caído: «Ya apartaste» y ofertas cerradas | Hecho | 9df37e5e3 | autos-segunda (la reapertura) | A1 | no |
| AUT-14 | Con una respuesta el titular no decía precio | Hecho | 066d8c91a | sin prueba propia | citas + Belleza | no |
| AUT-15 | «No puedo» del taller gastaba la cotización | Hecho | 9df37e5e3 | autos-segunda | A1 | no |
| AUT-16 | La cotización de un carro servía para otro | Hecho | 9df37e5e3 | autos-segunda | A1 | no |
| AUT-17 | Cotización vencida sin respuestas no avisaba | Hecho | 9df37e5e3 | sin prueba propia en Auto (hogar-hasta-3 lo cubre en Hogar) | A1 | no |
| AUT-18 | Urgencia de medianoche terminaba antes de lo prometido | Hecho | 4c0d1d997 | urgencia-otra | citas + Belleza | no |
| AUT-19 | El taller no puede marcar que no trajo el carro | **FALTA** (solo existe «No se hizo», que revisa el equipo) | | sin prueba propia | A2 | no |
| AUT-35 | Estimado sin contestar: la cita decía TOTAL $0 | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | no |
| AUT-36 | Seguridad · S-107 | Hecho | 2fe7e7df0 | cotizado-vale y su guardián | A1 | no |
| AUT-37 | «No había nadie» se quedaba el depósito de un toque | Hecho | 78421d871 | no-pude-entrar-ui, guardián noLlegoSeContesta | A1 | no |
| AUT-38 | Diagnóstico: «pagas en el taller» y va a tarjeta | Hecho | b79b836fb | tu-dinero-cita, visita-minimo | citas + Belleza | no |
| AUT-44 | La medida de las gomas se adivinaba y guardaba | Hecho | 066d8c91a | veh-mios-ui, veh-mios | citas + Belleza | no |
| AUT-45 | Carro que no circula ofrecía prueba de manejo | Hecho | 591eaad78 | visitas-lo-que-vio y su guardián | A1 | no |
| AUT-51 | «Otra hora»: decía que la hora no estaba libre | Hecho | 591eaad78 | sin prueba propia del texto | A1 | no |
| AUT-52 | Un salvage salía igual que uno limpio al buscar | Hecho | 591eaad78 | visitas-lo-que-vio | A1 | no |
| AUT-53 | No se cambia la hora de una prueba de manejo | Hecho | 21ad4edba | visita-cambiar-hora, guardián y «al revés» de visitas | A2 | sí, 24 dic, antes de servirse |
| AUT-63 | La vista previa del alta decía «desde d 2026» | Hecho | 7180cfff1 | sin prueba propia | servida | no |
| AUT-64 | En la vista previa un servicio sin precio salía «$0» | Hecho | 1a1253f14 | sin prueba propia | servida | no |
| AUT-71 | «Cancelada» llevaba la hora de la confirmación | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | no |
| AUT-72 | «Listo aprox.» solo ofrecía hoy y tres días | Hecho | 9df37e5e3 | taller-progreso (solo el tope del servidor) | A1 | no |
| AUT-74 | La franja de auxilio salía sin minutos | Hecho | 144ecd7b0 | sin prueba propia | citas + Belleza | no |
| AUT-75 | Un remolque llegaba como cambio de goma | Hecho | 9df37e5e3 | autos-segunda | A1 | no |
| AUT-76 | Los extras parecían cobrarse dos veces | Hecho | 9df37e5e3 | sin prueba propia | A1 | no |
| AUT-77 | Traslado con textos de taller y sin destino | Hecho | 9df37e5e3 | traslado-ui (destino; sin prueba de origen igual a destino) | A1 | no |
| AUT-78 | La cita no se refrescaba antes de recibir el carro | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | no |
| AUT-79 | Nombraba una sola tarjeta con dos retenciones | Hecho | 144ecd7b0 | tu-dinero-cita | citas + Belleza | no |
| AUT-83 | «Vendido hoy $0» con citas cobradas | Hecho | 3e124ee25 | c6-vendido-base | citas + Belleza | no |
| AUT-84 | Seguridad · S-107 | Hecho | 2fe7e7df0 | cotizado-vale y su guardián | A1 | no |
| AUT-85 | Cierre temporal con citas no avisaba | Hecho | 10721c541 | fuera-de-horario, cierre-con-citas-ui | citas + Belleza | no |
| AUT-86 | Alta a domicilio: el botón pedía marcar un día | Hecho | 3015aa225 | alta-hogar-base (en Hogar; mismo botón) | servida | no |

## AUT-90

| Punto | Qué era | Estado | Commit | Prueba | Subida | Visto en pantalla |
|---|---|---|---|---|---|---|
| AUT-90 | «No había nadie» pregunta antes y deja «Me equivoqué» | Hecho | 4fbe71ea6 | no-pude-entrar-ui, cita-si-fui, guardián noLlegoSeContesta | A1 | no |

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
