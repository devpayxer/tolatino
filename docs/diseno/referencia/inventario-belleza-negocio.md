# Inventario: panel del negocio de Belleza contra Fresha y Booksy Biz (NJ, 1 ene 2027)

> Recorridos ya anotados: `recorridos-belleza.md` §4, 6 y 6b (se citan como «rec»). Plan: `../plan/belleza-completa.md` y `belleza-cierre.md`.
> **Cómo se vio:** Fresha = panel web en Mobbin, visto (enlaces F*) o, si dice «resumen», leído por resumen del buscador. Booksy Biz **no está en Mobbin** (solo su app de clientas):
> todo lo de Booksy es **por resumen del buscador**, no visto. «no hallado» = no lo encontré, no que no exista. Mobbin da una muestra: no recorrí todas sus páginas.
> **Estados:** TENEMOS · A MEDIAS · EN PLAN (pieza B-n) · FALTA (no lo encontré en el código ni en el plan) · DECIDIDO NO · DESPUÉS.
> **Rutas:** P = `apps/web/app/panel/`, L = `apps/web/lib/`. TENEMOS significa que existe en el código; no se probó en navegador con un salón (Belleza sigue apagada).

## Enlaces
**Fresha, Mobbin** (`https://mobbin.com/flows/<id>`): F1 alta `9f71c12d-7568-4c9f-b8b6-6b5028daee9a` · F2 negocio y sucursales `d52be29e-ab1f-43b7-b39d-64ce1115a76c` · F3 perfil público `2246ab8a-c605-47ff-ac30-45c2e3fb3d17` · F4 reserva en línea `5e8ddee6-df16-40f3-ab6d-f80a0e1b0a63` · F5 servicio `f58ba52d-61df-443c-b3b1-053657a4fec0` · F6 categoría `29a0d164-646b-4c94-9d1b-743792b445bc` · F7 paquetes `f19ce0c1-e262-4d3c-9a3a-d216820aba06` · F8 catálogo y existencias `9eb5e0b4-1e30-4162-87b1-95eb33d9f3b0` · F9 equipo y turnos `112a3bbb-c583-43c7-bb63-f600be95d1f8` · F10 comisiones `41374951-6860-481e-8767-f2139ab40d42` · F11 pagos al equipo `0e7d31a6-dfb1-4550-9314-b91b1ac2b658` · F12 horas trabajadas `dcd7ff3b-c73f-4afc-b628-3da1c7e42551` · F13 agenda `7df9c1e2-cfd5-4c9f-84eb-718683ff8ed3` · F14 menú de la cita `7983b376-99f7-4eb8-903f-8770dceda588` · F15 ajustes de agenda `f8ae82f5-895f-4772-8f97-dc9e936b20d6` · F16 lista de espera `6dc1c998-6fee-4118-a0c3-7525d6ba40a5` · F17 clientas `99f40d02-2ff4-4b80-bd1a-c4094a4aa53a` · F18 importar `013f8be3-7f9c-4707-9917-f23bed03afa0` · F19 avisos automáticos `d74c2a6e-061d-4f1b-807a-4d707d6144ca` · F20 ofertas `78db1793-5987-4efe-9c6e-d6e3c4e5d3ce` · F21 envíos masivos `61828606-a937-40b6-bb8d-9779f978b5dd` · F22 caja y ventas `587a5657-baa6-45d5-8690-bc3ecff47165` · F23 reportes `5c845fd8-7eb0-4768-b68d-6bcd9c1618cf` · F24 extras `20a0cf1f-3c7d-4a7f-9c1f-fb9823dd05b4`.
Pantallas sueltas (`https://mobbin.com/screens/<id>`): F25 vales `164fc35e-0d5d-4e2b-921b-2be5dcf26840` · F26 propinas sugeridas `ffb8015b-1379-44ad-bf12-5b5f98b6ba83` · F27 depósito al reservar `fe0f1875-da25-4c6b-bb46-8e93925fd182`.
**Fresha, ayuda** (resumen; `https://www.fresha.com/help-center/knowledge-base/…`): FA1 `clients/55-record-client-patch-tests` · FA2 `clients/53-record-an-allergy` · FA3 `clients/346-block-clients-from-booking` · FA4 `clients/57-merge-client-profiles` · FA5 `clients/101243-import-your-existing-client-list` · FA6 `team/100687-create-permission-roles` · FA7 `team/102346-prepare-a-pay-run` · FA8 `wallets/119-set-up-automatic-payouts`.
**Booksy** (resumen; S = `https://support.booksy.com/hc/`, B = `https://biz.booksy.com/`): K1 S`en-us/articles/16535746638226` recursos · K2 S`en-us/articles/16538245194002` combos · K3 S`en-gb/articles/21028092250258` ajustes del servicio · K4 B`blog/how-to-use-processing-time-to-get-more-business` · K5 S`en-ie/articles/16535688940946` permisos · K6 S`en-us/articles/16536020166546` horas y ausencias · K7 S`en-us/articles/16536054878354` alta de personal · K8 B`features/team-management` · K9 S`en-gb/articles/16487431553810` depósito y cargo · K10 B`features/no-show-protection` · K11 B`features/client-management` · K12 S`en-gb/articles/16484532911890` importar · K13 S`en-ie/articles/29381179959314` devolución · K14 S`en-us/articles/25549382709394` cartera · K15 B`features/payments-links` · K16 B`features/marketing-tools` · K17 B`blog/booksy-gift-cards-packages-and-memberships` · K18 B`features` · K19 S`en-us/articles/20912224292882` Google · K20 B`blog/ultimate-guide-salon-booth-rental` · K21 S`en-gb/articles/16463469277714` lista de espera · K22 B`blog/creating-a-recurring-booking-is-easy-with-booksy`.

## 1. Alta y página
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 1 | Alta guiada: tipo, equipo, dirección o a domicilio | F1 | no hallado | A MEDIAS | `L/onb/datos.ts:140`; plan C2 | aplicar «rentan silla / a comisión» (B-0, B-1) |
| 2 | Lista de tareas para terminar de montar | F1 | no hallado | TENEMOS | `P/Panel.tsx:817` | — |
| 3 | Verificar negocio y licencias | no hallado | no hallado | A MEDIAS | `P/Licencias.tsx:175` | licencia por persona en Belleza (B-2); reglas de permiso (LAUNCH) |
| 4 | Página del salón: fotos, portada, sobre nosotros | F3 | K18 | TENEMOS | `P/Panel.tsx:132-133` | — |
| 5 | Horario, feriados, vacaciones, temporada | F15 | K6 | TENEMOS | `P/Panel.tsx:996,1066`; `L/dias-especiales.ts` | — |
| 6 | Trabajos por persona, antes y después | no hallado | K16 | EN PLAN B-7 | plan §6 | todo |
| 7 | Enlace para compartir la página | F4 | K18 | TENEMOS | `P/Panel.tsx:804` | — |
| 8 | Botón «Reservar» en Instagram y en Google | F4 | K19 | FALTA | no encontré | enlace directo a reservar, guía de Instagram y Google |
| 9 | Código QR del local para reservar | F3 | no hallado | FALTA | no encontré | QR descargable |
| 10 | Varias sucursales en una cuenta | F2 | no hallado | A MEDIAS | `P/Panel.tsx:373` (cambiar de negocio) | agenda, equipo y clientas compartidas |

## 2. Servicios
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 11 | Crear, editar, ocultar, ordenar servicios | F5; rec §6 N3 | K3 | TENEMOS | `P/acciones-servicios.ts:85,237,286,294` | — |
| 12 | Categorías propias | F6 | no hallado | TENEMOS | `P/Servicios.tsx:238` | — |
| 13 | Extras y variantes con precio y tiempo | F5 | K3 | TENEMOS | `P/acciones-servicios.ts:85` (3 grupos) | — |
| 14 | Precio fijo, «desde», consulta, gratis | F5 | K3 | TENEMOS | `P/acciones-servicios.ts:85` | — |
| 15 | Precio y duración por persona | F5 | K3 | A MEDIAS | `P/acciones-servicios.ts:85` (solo precio) | duración por persona |
| 16 | Combos: varios servicios en una cita | F5 | K2 | EN PLAN B-4 | plan §3 | todo |
| 17 | Tiempo de limpieza entre citas | F5 | K3 | TENEMOS | `P/Servicios.tsx:245` (0 a 15 min) | — |
| 18 | Tiempo de proceso (tinte que reposa) | F5 | K4 | EN PLAN B-4 | plan §3 | todo |
| 19 | Salas, sillas de lavado o aparatos | F5, F15 | K1 | FALTA | no encontré | recurso que la cita ocupa |
| 20 | Edad mínima y servicios para menores | no hallado | no hallado | A MEDIAS | plan C6 | adolescentes (B-4) |
| 21 | Indicaciones de antes y después, «vuelve a reservar» | rec §6 N11 | no hallado | FALTA | no encontré | texto por servicio que sale en los avisos |

## 3. Equipo
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 22 | Invitar, editar y sacar personal | F9 | K7 | TENEMOS | `P/acciones-equipo.ts:67,267,305` | — |
| 23 | Perfil de cada persona | F9 | K7 | TENEMOS | `P/acciones-equipo.ts:305` | — |
| 24 | Turno semanal por persona | F9; rec §6 N7-N8 | K6 | TENEMOS | `P/acciones-equipo.ts:305` | — |
| 25 | Día libre, vacaciones, ausencia de una persona | rec §6 N9 | K6 | EN PLAN B-3 | plan C3 | todo |
| 26 | Permisos por persona | FA6 | K5 | TENEMOS | `L/equipo-partes.ts`; `P/acciones-equipo.ts:189` | puestos propios de salón (B-2) |
| 27 | «Mi agenda» de quien solo atiende | FA6 | K5 | TENEMOS | `P/MisCitas.tsx:20` | día y semana (B-3) |
| 28 | Silla rentada: alta por el dueño | resumen: no hallado | K20 | A MEDIAS | `P/acciones-equipo.ts:29,71` | Belleza no puede invitar a quien renta (D1, B-1) |
| 29 | Silla rentada: su agenda, precio, horario y cuenta | no hallado | K20 | A MEDIAS | `P/Servicios.tsx:565`; plan C1, C5 | «Mi silla» (B-2) |
| 30 | Comisiones por persona y su cálculo | F10 | K8 | A MEDIAS | `P/acciones-servicios.ts:318` (solo guarda el %) | la cuenta por persona (B-6) |
| 31 | Propinas repartidas al equipo | F11, F26 | no hallado | EN PLAN B-6 | plan D5 | todo |
| 32 | Pagar al equipo y cobrar la renta desde la app | F11, FA7 | K8 | DECIDIDO NO (al abrir) | plan §8 preg. 2, FF | — |
| 33 | Horas trabajadas (marcar entrada y salida) | F12 | no hallado | FALTA | no encontré; plan: sin nómina | decidir: después de abrir |

## 4. Agenda
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 34 | Agenda día y semana por persona, con colores | F13; rec §6 N1 | K18 | EN PLAN B-3 | hoy hay lista: `L/citas-panel.ts:87` | la rejilla |
| 35 | Lista de citas con filtros y búsqueda | F23 | no hallado | TENEMOS | `P/Citas.tsx:819` | — |
| 36 | Confirmar al instante o a mano | F15 | K3 | TENEMOS | `P/acciones-servicios.ts:345,389` | — |
| 37 | Ofrecer otra hora o pasarla a otra persona | F14 | no hallado | TENEMOS | `P/acciones-citas.ts:152,158` | — |
| 38 | Mover una cita ya confirmada (y arrastrando) | F13 | no hallado | A MEDIAS | `P/acciones-citas.ts:158` (propone hora) | mover directo y arrastrar en la rejilla (B-3) |
| 39 | Apuntar una cita (teléfono, mensaje) | rec §6 N2 | K18 | EN PLAN B-3 | plan C3 | todo |
| 40 | Bloquear horas | rec §6 N4 | K6 | EN PLAN B-3 | plan C3 | todo |
| 41 | Sin cita y fila en vivo | F2 (origen «walk-in») | no hallado | EN PLAN B-3 | plan §8 preg. 4 | todo; falta fuente de cómo lo hacen |
| 42 | Cita que se repite | F14 | K22 | EN PLAN B-4 | plan §3 | todo |
| 43 | Cita de grupo | F14 | no hallado | EN PLAN B-4 | plan §3 (2 a 4) | todo |
| 44 | Estados: llegó, en atención, lista | F14 | no hallado | TENEMOS | `P/MisCitas.tsx:33` | — |
| 45 | No llegó, con deshacer | rec §6 N6 | no hallado | TENEMOS | `P/Citas.tsx:137`; `L/cita-no-llego.ts` | — |
| 46 | Cancelar con motivo y aviso | F14 | K18 | TENEMOS | `P/acciones-citas.ts:172`; `P/Citas.tsx:319` | motivos fijos para reportes |
| 47 | Lista de espera | F16 | K21 | EN PLAN B-4 | plan §3 | todo, con su vista en el panel |
| 48 | Reservar con meses de anticipación | F15 | no hallado | EN PLAN B-4 | `L/citas.ts:62` (14 días) | hasta 6 meses |
| 49 | Elegir si la clienta escoge persona y cierre del día | F15 | K3 | TENEMOS | `P/acciones-servicios.ts:345` | — |

## 5. Clientas, reglas y formularios
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 50 | Regla de cancelar gratis (horas) | F15, F27 | K9 | TENEMOS | `P/acciones-servicios.ts:345,389` | — |
| 51 | Depósito | F27 | K9 | A MEDIAS | `P/Servicios.tsx:547` (montos fijos) | por servicio, en $ o % con tope (B-1) |
| 52 | Tarjeta guardada y cargo por faltar | F27 | K9, K10 | EN PLAN B-6 | plan §8 preg. 3 | todo |
| 53 | Perdonar el depósito a clientas de confianza | no hallado | K10 | EN PLAN B-5 | plan §6 | todo |
| 54 | Ficha: historial, notas, alertas | F17; rec §6b | K11 | EN PLAN B-5 | plan §6 | todo |
| 55 | Fórmulas de color y fotos de la clienta | no hallado (rec §6b) | K11 | EN PLAN B-5 | plan §6 | todo |
| 56 | Alergias y prueba de alergia | FA1, FA2 | no hallado | EN PLAN B-5 | plan §5 | todo |
| 57 | Formularios y consentimiento firmados | F15 | K11 | FALTA | B-5 cubre salud; S-11 documentos sin detalle | plantillas, firma y envío antes de la cita |
| 58 | Bloquear clienta | FA3 | K10 | A MEDIAS | `P/MensajesPanel.tsx:140` (solo mensajes) | que no pueda reservar (B-5) |
| 59 | Importar clientas de otro programa | F18, FA5 | K12 | FALTA | no encontré | archivo, con permiso de cada quien para avisarle |
| 60 | Unir clientas repetidas | FA4 | no hallado | FALTA | no encontré | hará falta cuando haya citas a mano (B-3) |
| 61 | Exportar clientas y datos | F23 | no hallado | TENEMOS | `P/[id]/exportar/Exportar.tsx` | solo nombre e inicial, a propósito |
| 62 | Segmentos (nuevas, que no vuelven) | F17 | K11 | FALTA | no encontré | filtros en la ficha |

## 6. Cobrar
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 63 | Precio final al cerrar y corregirlo | F22; rec §4 | no hallado | TENEMOS | `L/cita-cierre.ts:28,46` | que la clienta acepte un aumento (D4, B-6) |
| 64 | Cobrar el resto con tarjeta o enlace | F22; rec §4 | K15 | A MEDIAS | `P/acciones-citas.ts:88` (solo anota) | cobro en la app (B-6) |
| 65 | Dividir en varios medios de pago | F22 | no hallado | FALTA | no encontré | anotar dos medios |
| 66 | Propina al cobrar | F26 | no hallado | EN PLAN B-6 | plan D5 | todo |
| 67 | Devolución total o parcial desde la cita | F22 | K13 | A MEDIAS | `P/acciones-citas.ts:172,185` (al cancelar o por Ayuda) | parcial por iniciativa del negocio; no la encontré |
| 68 | Recibo de la cita | F15 | K13 | EN PLAN B-6 | `L/cita-recibo.ts` es de Auto y Hogar | recibo de Belleza |
| 69 | Cierre del día y cuenta por persona | F22 | K8 | EN PLAN B-6 | plan §6 | todo |
| 70 | Caja: abrir, cerrar, entradas y salidas de efectivo | F22 | no hallado | FALTA | no encontré | decidir si entra en B-6 |
| 71 | Lector de tarjetas en el local | F15 | K18 | DECIDIDO NO (al abrir) | plan §3, «seguirá faltando» | — |
| 72 | Vender productos y llevar existencias | F8 | K18 | EN PLAN B-9 | plan §6 | venderlos en la cita |
| 73 | Proveedores, pedidos y conteos | F8 | no hallado | FALTA | no encontré; plan: sin inventario por sucursal | después de abrir (decidir) |

## 7. Crecer
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 74 | Paquetes de sesiones | F7 | K17 | EN PLAN B-8 | plan §6 | todo |
| 75 | Membresías y tarjetas de regalo | F22, F25 | K17 | DESPUÉS | FF; plan §8 preg. 7 | — |
| 76 | Puntos de fidelidad propios del salón | F17 | K18 | FALTA | no encontré (las monedas son de To'Latino) | decidir |
| 77 | Cupones y códigos | F20 | K16 | TENEMOS | `P/CuponesPanel.tsx:31`; `P/NovedadesPanel.tsx:16` | aplicar al reservar una cita: sin comprobar |
| 78 | Horas flojas y ofertas de última hora | F20 | K16 | EN PLAN B-8 | plan §6 | todo |
| 79 | Mensajes a muchas clientas | F21 | K16 | A MEDIAS | `P/NovedadesPanel.tsx:90` (avisar a seguidores) | escoger a quién |
| 80 | Recordatorios de cita | F19 | K18 | TENEMOS | `L/barrido.ts:343` | que el negocio escoja cuándo |
| 81 | «Ya te toca», cumpleaños y recuperar clientas | F19 | K16 | A MEDIAS | `ya te toca` en B-7; nada en código | cumpleaños y recuperar: sin pieza |
| 82 | Responder reseñas | F17 | no hallado | TENEMOS | `P/ResenasPanel.tsx:50,79` (Pro) | — |
| 83 | Pedir reseña después de la cita | F24 | K18 | FALTA | solo en pedidos: `P/Pedidos.tsx:379` | pedirla en la cita; reseña por persona (B-7) |
| 84 | Mensajes con la clienta y respuesta automática | F19 | no hallado | TENEMOS | `P/MensajesPanel.tsx:110-112` | — |
| 85 | Anuncios y más visibilidad pagada | F24 | K16 | FALTA | no encontré | decidir |

## 8. Reportes, pagos y ayuda
| nº | proceso | Fresha | Booksy | nuestro estado | prueba | qué falta |
|---|---|---|---|---|---|---|
| 86 | Pagos al banco | FA8 | K14 | TENEMOS | `P/Cobros.tsx:88-96` (Stripe; en pruebas, simulador) | — |
| 87 | Comisiones de la plataforma, a la vista | F11 | K14 | TENEMOS | `P/Cobros.tsx:101-118` | — |
| 88 | Impuestos y cargos por servicio en la venta | F15 | no hallado | FALTA | no encontré en citas | decidir |
| 89 | Resumen de ventas del día | F22 | K18 | A MEDIAS | `P/limpio/Inicio.tsx:55` | no comprobé que sume citas; por medio de pago (B-6) |
| 90 | Reportes: ventas, citas, faltas, equipo, clientas | F23 | K18 | FALTA | `P/Actividad.tsx` es solo Auto | reportes básicos de salón |
| 91 | Ayuda dentro del panel | F1 | no hallado | TENEMOS | `P/Panel.tsx:1228` | ayuda de Belleza completa (B-10) |

## FALTA y A MEDIAS, por orden de valor para abrir
Tamaño: C chico, M medio, G grande (a ojo). Toca: D dinero, P permisos, DP datos personales.
| orden | nº | qué | tam. | toca | dónde va |
|---|---|---|---|---|---|
| 1 | 28, 1 | Invitar a quien renta su silla y que el alta aplique lo escogido | M | D, P | B-0, B-1 |
| 2 | 29 | «Mi silla»: quien renta maneja lo suyo | G | D, P, DP | B-2 |
| 3 | 51 | Depósito por servicio, $ o % | M | D | B-1 |
| 4 | 58 | Bloquear que alguien reserve | C | P, DP | B-5 |
| 5 | 38 | Mover cita confirmada | M | — | B-3 |
| 6 | 64 | Cobrar el resto en la app | G | D | B-6 |
| 7 | 67 | Devolución parcial desde la cita | M | D | sumar a B-6 |
| 8 | 83 | Pedir reseña tras la cita | C | DP | sin pieza: sumar a B-7 o B-3 |
| 9 | 8, 9 | Enlace directo a reservar, Instagram, Google y QR | C | — | sin pieza: sumar a B-7 |
| 10 | 57 | Formularios y consentimiento | M | DP | sin pieza clara: sumar a B-5 |
| 11 | 90, 89 | Reportes de salón | M | D, P | sin pieza: sumar a B-6 |
| 12 | 30 | Cuenta de comisiones por persona | M | D, P | B-6 |
| 13 | 19 | Salas y aparatos que la cita ocupa | M | — | sin pieza: sumar a B-4 |
| 14 | 21 | Indicaciones de antes y después por servicio | C | — | sin pieza: sumar a B-4 |
| 15 | 15 | Duración por persona | C | — | sin pieza: sumar a B-4 |
| 16 | 59, 60 | Importar y unir clientas | M | DP, P | sin pieza: sumar a B-5 |
| 17 | 79, 62, 81 | Envíos a grupos, segmentos, recuperar clientas | M | DP | sin pieza: después de B-5 |
| 18 | 65, 70 | Dos medios de pago y caja de efectivo | M | D | sin pieza: decidir con B-6 |
| 19 | 20 | Adolescentes | C | DP | B-4 |
| 20 | 3 | Licencia por persona | M | P, DP | B-2 |
| 21 | 10 | Sucursales con equipo y clientas compartidas | G | P, DP | sin pieza: decidir |
| 22 | 33, 73, 76, 85, 88 | Horas trabajadas, proveedores, puntos, anuncios, impuestos | M-G | D | sin decisión: preguntar si van a después de abrir |

## Decidido no, o después
- Cobrar la renta de la silla y repartir comisiones o sueldos (32): no al abrir (plan §8 preg. 2, FF).
- Lector de tarjetas en el local (71): fuera al abrir (plan §3).
- Membresías mensuales y tarjetas de regalo (75): después de abrir (FF, plan §8 preg. 7).
- Nómina e inventario por sucursal: el plan §3 dice que seguirán faltando; no tienen letra propia en `DECISIONES.md`.

## Lo que no se pudo ver
Panel de Booksy Biz (nada visto); silla rentada en Fresha; fila sin cita en las dos; cargo por faltar y ajustes de cancelar en el panel de Fresha; crear paquetes paso a paso; cierre del día.
