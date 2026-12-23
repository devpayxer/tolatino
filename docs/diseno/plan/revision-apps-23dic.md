# Revisión de las apps Negocios, Puerta y Repartidor, en teléfono · 23 dic 2026

Hecha sobre la app del commit 73d51a16, en local, con datos de ejemplo y cobros simulados. Cinco ayudantes la recorrieron y otros intentaron tumbar cada punto. La sesión que juntó el informe leyó además en el código la causa de los graves, salvo la del alcohol (repartidor2-1).
**86 puntos: 5 graves, 45 importantes y 36 menores.** Más los cinco que salieron al comprobar, y la lista de App Store y Google Play. Lo que no está aquí se entregó aparte.

**Cómo leerlo.** «Pantalla» = se repitió en un navegador con el rótulo de cada app; «código» = solo leído. **Nada se probó en un teléfono real ni en la app instalada:** la cámara, los avisos y la ubicación fueron simulados. Parte de los datos se puso por SQL. Los `.cjs` y `.png` son de la carpeta de prueba, que no se guarda. Donde «Pasa» y «Comprobado» no coincidan, vale lo comprobado.

## Por dónde empezar
| Orden | Qué | Quién lo lleva |
|---|---|---|
| 1 | **La coma decimal** (dueno-1): «6,75» se vende a $675, la propina «2,50» queda en $100. Lista de campos: [coma-decimal-23dic.md](coma-decimal-23dic.md) | Super Admin |
| 2 | **Efectivo que se pierde** (repartidor-2) y avisar al quitar un pedido (repartidor-1) | Pendientes, con Comida 2 (REP-1) |
| 3 | **«Nadie abre»** y el interruptor de llamadas (abajo) | Pendientes, por confirmar |
| 4 | **Cámara de Repartidor en iPhone** (T1): probarla en uno | Pendientes |
| 5 | **Doble toque en «Aceptar»** y nota de alergia (dueno-11) | Comida 2 |
| 6 | **Quitar a alguien del equipo** (equipo-1) y avisos con las partes del panel (equipo-2, LAUNCH 2279) | Equipo y avisos |
| 7 | Repartidor del negocio: repartidor2-6, 8 y 9; menores repartidor-14 y repartidor2-7 | Pendientes |
| 8 | Puerta: puerta-2, 3, 5, 6, 7 y 8 | Pendientes |
| Al encender el alcohol | **repartidor2-1**: se cobra una comida que vuelve a la tienda; repartidor2-3, 4 y 15 | Comida 2, por confirmar |
| Al encender DoorDash | **repartidor2-2**: pide sola otro viaje para una comida ya recogida; repartidor2-18 | Comida 2, por confirmar |
| Al encender independientes y Mandaos | repartidor-1, 3, 5 a 9, 11 a 13 y 15; repartidor2-10 a 14, 16, 17 y 19 | Pendientes, lista aparte |

## Salieron al comprobar
- **grave · Propina con coma.** «2,50» en «Otro» queda en $100: el total pasó de $22.03 a $119.53 y así se retuvo. El cliente ve el total antes de pagar. `app/(app)/n/[id]/pagar/Pagar.tsx:536` y `:138`. Pantalla.
- **grave · Precio del boleto.** Falla también con punto: «15.50» queda en $500. `app/panel/EventosPanel.tsx:56-57`. Visto en el campo; guardarlo, solo leído.
- **importante · Doble toque en «Aceptar».** La lista sube y el segundo toque acepta otro pedido: 10 de 10 con toques entre 135 y 230 ms. Con uno solo en espera deja un error falso. `app/panel/Pedidos.tsx:65`: los botones de la lista no se apagan al guardar. Pantalla.
- **importante · Devolver con coma.** «0,05» devolvió $5. El botón dice el monto. `app/panel/Pedidos.tsx:354`. Pantalla.
- **frena abrir la entrega · «Nadie abre» no se podrá completar el primer día.** LAUNCH 2473 pide encender `reparto.llamada_oculta`, pero la migración 0410 lo cuenta como segunda etapa y la base no deja encenderlo con la etapa 1. O sale de esa lista, o «Nadie abre» necesita otra prueba. Código.

## Preguntas para el fundador
| Pregunta | Recomendación | Estado |
|---|---|---|
| La propina en efectivo del repartidor del negocio, ¿la entrega o se queda con ella? (repartidor-10) | Que se la quede y entregue el resto. Cambiaría BA (2) | La lleva la coordinadora |
| Si el alcohol no se puede entregar, ¿la comida se le deja al cliente o vuelve a la tienda? (repartidor2-1) | Que se la dejen, porque se le cobra; al repartidor, solo el alcohol de vuelta | Nueva, antes de encender el alcohol |
| ¿Independientes a pie o en bici? (repartidor-8) | Solo carro o moto, como el plan | Segunda etapa |
| ¿Cómo se ofrece Pro en la app Negocios de iPhone? (T3) | Seguir sin venderlo en la app y corregir las notas al revisor. Que el abogado confirme el camino antes de enviarla | Sin preguntar |
| La pausa de 2.6 s de Puerta (puerta-4) | Dejarla | Decidido: se queda |

## Tiendas: lo que Apple y Google piden y hoy falta

**Fuentes.** Apple, leído hoy en su web: [reglas de revisión](https://developer.apple.com/app-store/review/guidelines/), [borrar la cuenta](https://developer.apple.com/support/offering-account-deletion-in-your-app/), [requisitos próximos](https://developer.apple.com/news/upcoming-requirements/) y [permiso de la cámara](https://developer.apple.com/documentation/bundleresources/information-property-list/nscamerausagedescription).
Google, leído: [nivel de API](https://developer.android.com/google/play/requirements/target-sdk) y [servicios en primer plano](https://developer.android.com/about/versions/14/changes/fgs-types-required). **SIN CONFIRMAR:** el Centro de ayuda de Play está bloqueado en este entorno; lo de Google marcado así sale de extractos del buscador, no de la página.
Todo lo de la app está LEÍDO en el código (73d51a16). Nada se probó en un teléfono real.

### Falta
| # | Gravedad | App | Qué pide | Qué hay hoy | Arreglo |
|---|---|---|---|---|---|
| T1 | grave | Repartidor (iPhone) | Apple: la cámara exige su texto de permiso (`NSCameraUsageDescription`) | La prueba de entrega abre la cámara (`Repartidor.tsx:724`, `capture="environment"`) y subir un papel acepta imágenes (`:726`), pero `ios/Targets/ToLatinoRepartidor/Info.plist` no lo declara, porque `apps.json` dice cámara: no. Hay informes, incluido el [registro de WebKit](https://bugs.webkit.org/show_bug.cgi?id=236981), de que tocar «Tomar foto» así **cierra la app**. Falta verlo en un iPhone | Cámara: sí en `apps.json`, con su texto ES/EN, y cambiar `permisosMinimos`, que hoy exige lo contrario. En arreglo (Pendientes) |
| T2 | importante | Repartidor | Apple 5.1.1(ii): el texto dice completo para qué se usa el dato. Google pide lo mismo (SIN CONFIRMAR) | El permiso dice «solo mientras tienes una entrega activa». Al que tiene perfil de independiente se le toma todo el tiempo que está **en línea**, con o sin viaje (`Repartidor.tsx:206-213`) | Nombrar los dos casos en el permiso y en las notas para el revisor. En arreglo (Pendientes) |
| T3 | importante | Negocios | Apple 3.1.1: lo que desbloquea funciones se vende con su compra integrada, salvo excepción | Nos apoyamos en la **3.1.3(f)** para mostrar Pro sin venderlo. Esa excepción solo nombra telefonía por internet, almacenamiento en la nube, correo y alojamiento web: un panel de negocio no está. La 3.1.3(b) permite usar lo comprado en la web **si también se vende en la app**. En EE. UU. sí se permite enlazar a la compra en la web (3.1.1(a)) | Decisión del fundador, arriba. Corregir las notas al revisor, que citan la 3.1.3(f) |
| T4 | importante | Las que usan El Compa | Apple 5.1.2(i): decir que se comparten datos con una IA de terceros y **pedir permiso explícito antes** | El Compa avisa que es una IA y enlaza «Qué ve y quién lo lee». No pide permiso, y el proveedor solo se nombra en las páginas legales | Una vez, antes del primer mensaje: «Tu texto lo procesa Anthropic. ¿Seguimos?», con «Con una persona» como salida |
| T5 | importante | Las que usan El Compa | Google: reportar una respuesta de IA sin salir de la app (SIN CONFIRMAR) | No hay botón en la respuesta; solo «Con una persona» y Soporte | «Reportar esta respuesta» en cada respuesta de IA |
| T6 | menor | To'Latino | Apple 5.1.1(ii) | El permiso de cámara nombra reseña, publicación y Soporte. También se usa en citas, presupuestos, emergencias, mandaos, mensajes, perfil y al publicar un negocio | Texto general: «para agregar una foto a lo que pides, publicas o escribes» |
| T7 | menor | Negocios, Repartidor | Los avisos urgentes atraviesan el modo Concentración | El servidor manda `time-sensitive` (`lib/push/apns.ts:83`) y las notas lo prometen, pero no se encontró el derecho correspondiente en `project.yml`. Su página de Apple no se pudo leer: SIN CONFIRMAR | Agregarlo y verlo en un iPhone, o quitar la promesa |
| T8 | por ver | Repartidor | Reportar y bloquear donde dos personas se escriben (Apple 1.2; Google SIN CONFIRMAR) | El repartidor y el cliente se escriben, y no se encontró bloquear ni reportar en su pantalla | Verlo al recorrer Repartidor; al menos «Reportar» |

### Está
- **Borrar la cuenta:** en las cuatro apps, con dirección web, 30 días para arrepentirse y purga hecha (9d). Apple acepta que tarde si se dice cuánto; pide además confirmar cuando quede borrada, y hay un aviso para eso (`lib/datos/purgar.ts:96`).
- **Entrar con Apple:** no hace falta; la cuenta es propia (4.8).
- **Pagos de pedidos, citas y boletos:** tarjeta, bien (3.1.3(e)).
- **Reportar, bloquear y filtrar:** Mensajes del panel los tiene.
- **Sin anuncios ni rastreo:** no hace falta el permiso de rastreo.
- **Android 16 (API 36):** es lo que Google exige desde el 31 de agosto de 2026, y es lo que hay.
- **Cuentas para el revisor:** construidas, sin SMS y sin poder pagar.

### Ya anotado en LAUNCH, y sin eso no se puede enviar
- Cuentas de revisión de producción, y dar a la cuenta de Puerta **un evento abierto y un QR de muestra** (Apple pide el código QR).
- Textos legales revisados por el abogado y dirección pública de privacidad.
- Cuenta de **organización** en las dos tiendas. Con una personal, Google pide 12 probadores durante 14 días (SIN CONFIRMAR).
- Video y declaración del servicio de ubicación de Repartidor (SIN CONFIRMAR).
- Confirmar que se compila con Xcode 26, obligatorio desde el 28 de abril: el CI usa `macos-latest` sin fijar versión.
- Preguntas de edad con la escala nueva.

## Negocios: el dueño · 19 puntos

### Graves (1)

#### dueno-1 · El precio con coma se guarda 100 veces más caro: «6,75» queda en $675, a la venta y sin aviso
- **Pasos:** 1. Más › Lo que vendes › Menú › Flan. 2. En PRECIO, borrar y teclear 6,75. 3. Guardar.
- **Pasa:** «Guardado · ya se ve en tu página». El menú del cliente dice «Flan $675»; en la base, 67500 centavos.
- **Debía:** leer la coma como punto, o no dejar guardar.
- **Dónde:** apps/web/app/panel/Menu.tsx:341 y acciones-menu.ts:100. El mismo borrado de la coma está [LEÍDO] en Servicios.tsx:216 y 247, Oficios.tsx:22, Solicitudes.tsx:17, Estimado.tsx:17, Citas.tsx:354 y 411, Pedidos.tsx:354 (devolver), EventosPanel.tsx:57, EventoPrivado.tsx:20, MercadoPanel.tsx:141 y otros.
- **Arreglo propuesto:** un solo lector de dinero para todo el panel, que acepte «6,75» y «6.75», y pedir confirmación si el precio sube 10 veces o más.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · grave
  | Se teclea | Queda en el campo | Se guarda | Aviso |
  |---|---|---|---|
  | 6,75 | 675 | $675 | «Guardado · ya se ve en tu página» |
  | 6.75 | 6.75 | $6.75 | igual |
  | 1,200 | 1200 | $1,200 | igual (bien) |
  | 1,200.50 | 1200.50 | $1,200.50 | igual (bien) |
  | 1.200 | 1.200 | **$1.20** | igual |
  | 25,00 | 2500 | $2,500 | igual |
  | 125,00 | 12500 | no guarda; sigue el precio de antes | pasa de $10,000 |
  - El servidor lo acepta (acciones-menu.ts:100-102): solo frena más de $10,000. La coma desaparece a la vista en el campo; ese es el único indicio.
  - Arreglo: vale lo de un solo lector, pero hay que quitar el borrado en la pantalla; un lector estricto solo en el servidor no lo caza. Confirmar si sube 10 veces ayuda, pero no cubre un plato nuevo.
  - Parte ya anotada: LAUNCH 2278 («los precios del menú con parseo suelto», por el signo) y ADM-10 (conocidos-revision.md:323, solo Configuración). La coma en precios es nueva. Lista entera: coma.md.

### Importantes (10)

#### dueno-2 · Confirmo «Borrar mi cuenta» y la app me deja en el panel, abierto, sin decir que el borrado quedó pedido
- **Pasos:** 1. Dueña única con un pedido aceptado. 2. Más › Mi cuenta y ajustes › Borrar mi cuenta › Seguir › Mandarme el código. 3. Código y Borrar mi cuenta.
- **Pasa:** cae en «Tu página», «ABIERTO · HASTA 11:59 PM», sin mensaje. El borrado sí quedó pedido (22 de enero). Solo se ve entrando otra vez a Borrar mi cuenta; ni Hoy ni Ajustes lo dicen.
- **Debía:** «Tu cuenta se borra el 22 de enero», con «Cancelar el borrado», y un aviso fijo en el panel.
- **Dónde:** apps/web/app/(app)/cuenta/ajustes/borrar/Borrar.tsx, confirmar(): va a /cuenta, que en Negocios se convierte en /panel (lib/app-nativa-comun.ts, destinoEnApp).
- **Ya anotado, no lo cuento:** el paso 2 no nombra al negocio y el negocio sigue recibiendo pedidos (entró el 1102). DE regla 4 dice que deja de recibir ese día; faltan la subida 2 y sus pantallas (LAUNCH 2452 y 2454, BLOQUEA ABRIR).
- **Arreglo propuesto:** al confirmar, quedarse en /cuenta/ajustes/borrar, que ya pinta la fecha y el botón de cancelar.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  Cae en «Tu página» sin una palabra; Hoy no lo dice y Ajustes sigue con «Tienes 30 días para arrepentirte». Con llave de acceso pasa igual (Borrar.tsx, conFirma). El arreglo funciona si cubre los dos caminos. LAUNCH 2454 anota «pantallas… del borrado de cuenta» en general, no esto.

#### dueno-3 · En un pedido para recoger no hay forma de contactar al cliente: ni llamar ni escribir
- **Pasos:** 1. Llega un pedido Pickup. 2. Aceptarlo. 3. Abrir su detalle.
- **Pasa:** solo «Devolver dinero», «Listo para recoger» y «Cancelar pedido». El delivery trae «Llamar»; la cita, «Escribirle».
- **Debía:** poder escribirle: va tarde, falta algo, no aparece.
- **Dónde:** apps/web/lib/pedidos.ts:336 (telCliente solo en delivery); Pedidos.tsx no tiene «Escribirle».
- **Arreglo propuesto:** «Escribirle» en todo pedido aceptado, que abra su conversación.
- **Comprobado por otro ayudante:** CORREGIDO (repetido en pantalla) · importante
  Cierto que el detalle no trae contacto. Matices: esconder el teléfono en recoger es a propósito (lib/pedidos.ts:335) y, si el cliente escribe primero («Escribir al negocio»), se le contesta en Mensajes. Lo que falta es poder empezar. La ayuda promete algo imposible: «rechaza el pedido o llama al cliente» (docs/ayuda/panel-pedidos.md:50). El arreglo («Escribirle») respeta la regla del teléfono.

#### dueno-4 · «Escribirle» en una cita lleva a la lista general; si el cliente nunca escribió, dice «Sin mensajes»
- **Pasos:** 1. Hoy › Cita #C-4835 › Escribirle.
- **Pasa:** «Sin mensajes. Cuando un cliente te escriba, sale aquí.» No hay dónde escribir.
- **Debía:** abrir la conversación con ese cliente, aunque sea la primera.
- **Dónde:** apps/web/app/panel/Citas.tsx:309 y 364. EventoPrivado.tsx:237 sí abre el hilo cuando existe.
- **Arreglo propuesto:** abrir o crear el hilo de esa cita, como en eventos privados.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  Escribirle lleva a /mensajes, la lista general (Citas.tsx:309 y 364). El arreglo exige crear el hilo: EventoPrivado.tsx:237 solo abre uno que ya existe; si no, también cae en la lista.

#### dueno-5 · Dentro de Negocios no hay dónde ver ni ajustar los avisos: la campana no hace nada o te saca de la app
- **Pasos:** 1. Hoy › campana. 2. Más › Mi cuenta y ajustes › campana (marca «10»). 3. Ahí mismo, «Avisos». 4. «Pagos».
- **Pasa:** en Hoy, la campana no cambia nada. Las otras tres abren «OTRA APP · Esto se abre en To'Latino».
- **Debía:** abrir la lista de avisos del negocio; un aviso que se quitó sin leer no se encuentra después.
- **Dónde:** Panel.tsx:302 (la campana va a Hoy); apps/mobile/apps.json, «comun» (faltan /avisos y /cuenta/avisos); Ajustes.tsx (Avisos y Pagos).
- **Arreglo propuesto:** lista de avisos dentro del panel, y /avisos y /cuenta/avisos comunes a las cuatro apps.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  En Hoy la campana no cambia nada; en Más lleva a Hoy; Avisos, Pagos y la campana de Ajustes dan «OTRA APP». Ojo con el arreglo: `comun` de apps.json también arma el filtro nativo (generar.mjs:51), así que pide versión nueva de las apps, no solo servidor. La lista dentro del panel no.

#### dueno-6 · Piden permiso de avisos a quien aún no tiene negocio y, con «Ahora no», no lo vuelven a ofrecer cuando ya lo tiene
- **Pasos:** 1. Entrar por primera vez sin negocio. 2. Sale «¿Te avisamos al momento cuando llegue un pedido…?». 3. Ahora no. 4. Entrar a un negocio y abrir la app.
- **Pasa:** la hoja no vuelve. Queda un interruptor en Más › Tus apps («Apagados…»).
- **Debía:** preguntarlo cuando ya hay negocio, y recordarlo en Hoy mientras estén apagados. Con el panel en vivo apagado (panel.en_vivo), el aviso es la forma de enterarse antes de que el pedido venza a los 10 minutos.
- **Dónde:** apps/web/app/panel/layout.tsx:17; apps/web/app/_cascara/HojaPermiso.tsx (useAvisos, marcarHoja).
- **Arreglo propuesto:** no montar la hoja sin negocio, y una franja en Hoy mientras los avisos estén apagados.
- **Comprobado por otro ayudante:** CONFIRMADO (sin negocio, en pantalla; que no vuelve, con datos puestos) · importante
  Preguntar una sola vez es a propósito (HojaPermiso.tsx; ayuda/avisos-en-tu-telefono.md:20). Lo que falla es gastarla con quien no tiene negocio. El arreglo respeta esa regla.

#### dueno-7 · «Rechazar» un pedido es un solo toque, pegado a «Aceptar», sin confirmar, sin motivo y sin deshacer
- **Pasos:** 1. Hoy, pedido nuevo. 2. Tocar Rechazar.
- **Pasa:** «Ana ya ve que no se pudo.» El cliente lee «No pudieron tomar tu pedido», sin motivo. En citas, «No puedo» también es un toque.
- **Debía:** motivo y confirmación, como ya hace «Cancelar pedido»; un dedo mal puesto pierde la venta.
- **Dónde:** apps/web/app/panel/Pedidos.tsx:47, 65 y 294; Citas.tsx:78.
- **Arreglo propuesto:** al tocar Rechazar, los mismos motivos de cancelar; el toque en el motivo confirma.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  Un toque en la lista y el pedido 1106 quedó rechazado. No hay decisión que lo pida así; ayuda/panel-pedidos.md:17 solo lo describe.

#### dueno-8 · La app siempre abre en «Tu página» del primer negocio, no en Hoy ni en el último que usaste, y nada dice que el otro tiene algo esperando
- **Pasos:** 1. Dueña de fonda y salón. 2. Cambiar al salón. 3. Cerrar y abrir. 4. Con 3 citas por confirmar en el salón, abrir «Tus negocios» desde la fonda.
- **Pasa:** abre la fonda, en «Tu página» (vistas y consejos). Cambiar de negocio también lleva a «Tu página». La hoja dice solo «Salon Rosa · Pro».
- **Debía:** abrir en Hoy del último negocio usado, y ver «3 esperan» junto al otro.
- **Dónde:** apps/web/app/panel/page.tsx (redirect a /panel/{id}); lib/panel.ts:89 (orden por fecha de creación); Panel.tsx:275-280.
- **Arreglo propuesto:** recordar el último negocio, entrar a /hoy si vende, y poner el número de pendientes en la hoja.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  Abre la fonda en «Tu página»; con una cita esperando en el salón, la hoja dice solo «Salon Vera · Free». El orden es por fecha de creación (lib/panel.ts:89).

#### dueno-10 · Pausar pedidos está escondido, y el atajo «Mucho trabajo y último pedido» abre los platos en vez de los horarios
- **Pasos:** 1. Más › Lo que vendes › Pedidos en línea › Mucho trabajo y último pedido.
- **Pasa:** abre Menú en PLATOS. Hay que deslizar las pestañas hasta HORARIOS (no se ve entera) para hallar «Pausar pedidos en línea».
- **Debía:** abrir en HORARIOS; mejor, pausar desde Hoy junto a «Cerrar por hoy».
- **Dónde:** apps/web/app/panel/Pedidos.tsx:498 (pone mv: "hrs" y luego navega: la pestaña elegida se pierde).
- **Arreglo propuesto:** pasar la pestaña en la dirección y agregar «Pausar» en Acciones rápidas de Hoy.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  El atajo abre PLATOS. Que Hoy no lo diga ya es comida-negocio-7.

#### dueno-11 · La nota del cliente («soy alérgica al maní») no sale en la tarjeta donde se acepta
- **Pasos:** 1. Pedido con nota. 2. Mirar Hoy.
- **Pasa:** «Pedido #1096 · Ana V. · 3 artículos · ahora · $34.98 · Aceptar · Rechazar». Ni la nota, ni los platos, ni cuánto falta para que venza.
- **Debía:** ver los platos y que trae nota antes de aceptar.
- **Dónde:** apps/web/app/panel/Pedidos.tsx:58-67 (reqRow).
- **Arreglo propuesto:** línea con los platos, etiqueta NOTA y la hora límite.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · importante
  La tarjeta dice «Luis C. · 1 artículo · ahora»; la nota «Soy alergica al mani» solo sale en el detalle.

#### dueno-13 · Dentro de la app quedan dos anuncios de la prueba de Pro
- **Pasos:** 1. Sin negocio: Mi cuenta y ajustes. 2. Con negocio Free: Más › Eventos.
- **Pasa:** «¿Tienes negocio? PRO 30 DÍAS GRATIS · SIN TARJETA» (lleva a /publica) y «la prueba de 30 días no pide tarjeta» (sin botón).
- **Debía:** nada que ofrezca Pro (fase8-apps.md:416). «Cobros y plan» sí está limpio: estado, sin precio ni botón.
- **Dónde:** apps/web/app/(app)/cuenta/ajustes/Ajustes.tsx:40; panel/EventosPanel.tsx:73; [LEÍDO] acciones-eventos.ts:32 dice «Empieza la prueba de 30 días en Cobros y plan». El guardián sinCompraDigitalEnApp solo busca botones y caminos dentro del panel.
- **Arreglo propuesto:** dentro de la app, «Publica tu negocio · es gratis» y «Eventos es parte de Pro».
- **Comprobado por otro ayudante:** CONFIRMADO (leído en código) · importante
  Ajustes.tsx:40, EventosPanel.tsx:73 y acciones-eventos.ts:32. Choca con fase8-apps.md:416. Son textos: no vi un botón de compra. También lo repite ayuda/panel-eventos-crear.md:4.

### Menores (8)

#### dueno-9 · Con la cámara negada, el lector de cupones habla de otra app y de otra tarea
- **Pasos:** 1. Tu página › Cupones por monedas › Escanear cupón › Continuar, sin cámara.
- **Pasa:** «Permite la cámara para To’Latino Puerta en los Ajustes del teléfono. Mientras, busca a cada persona por nombre o código.»
- **Debía:** «…para To'Latino Negocios», con «Abrir Ajustes» y «escribe el código del cupón».
- **Dónde:** apps/web/app/(puerta)/puerta/Escaner.tsx:119, usado por panel/EscanearCupon.tsx.
- **Arreglo propuesto:** que Escaner reciba el nombre de la app y la salida de emergencia, y botón a Ajustes.
- **Comprobado por otro ayudante:** CORREGIDO (repetido en pantalla) · baja a menor
  Nombra a Puerta y habla de boletos: cierto. Pero «Abrir Ajustes» YA existe con el permiso negado (Escaner.tsx:121); sin cámara disponible sale «Probar otra vez». Y el campo del código está detrás, al tocar «Listo». Queda cambiar el nombre y la frase.

#### dueno-12 · El aviso de una cita dice «Responde en 30 minutos» y la pantalla dice que vence a las 2 horas
- **Pasos:** 1. Un cliente pide cita a las 5:33 PM. 2. Leer el aviso y abrirlo.
- **Pasa:** aviso: «Responde en 30 minutos.» Pantalla: «Si no respondes antes de las 7:33 PM, vence.»
- **Debía:** un solo plazo.
- **Dónde:** apps/web/lib/citas.ts:485 (usa resp, 30 min) y :424 (vence con exp, 2 h).
- **Arreglo propuesto:** «Responde antes de las 7:33 PM» en el aviso.
- **Comprobado por otro ayudante:** CORREGIDO (aviso en pantalla; plazo, leído) · baja a menor
  No son dos cifras del mismo plazo: 30 min es lo que el negocio promete tardar (servicios-citas.md:21) y 2 h es cuándo vence. Al cliente se le explican los dos (Booking.tsx:198). Al negocio el aviso solo le dice uno, y confunde. Arreglo mejor: «Prometiste contestar en 30 min; vence a las 7:33 PM», sin quitar el primero.

#### dueno-14 · Tras una devolución parcial, la comisión no cuadra por un centavo en la misma pantalla
- **Pasos:** pedido de $16.53, devolver $4.50, abrir Cobros.
- **Pasa:** arriba «COMISIÓN −$1.05»; en el pedido, «comisión $1.06». Era el único cobro.
- **Debía:** la misma cifra. **Dónde:** apps/web/app/panel/Cobros.tsx:53 y la fila del cobro.
- **Comprobado por otro ayudante:** CORREGIDO (cuenta rehecha desde el libro y en pantalla) · menor
  Cobro 1095: $16.53, comisión total 261 (negocio 145 + servicio 116), devuelto 450, queda 1203.
  - Arriba: 261×1203/1653 = 189.95 → 189; servicio 116×1203/1653 = 84.42 → 84; 189 − 84 = **$1.05**.
  - En la fila: 145×1203/1653 = 105.53 → redondea a **$1.06**.
  La causa no es solo el redondeo: arriba se cortan dos cifras y se restan. Puede salir al revés: en mi pedido 1105 (devuelto $5), arriba $1.02 y en la fila $1.01. Arreglo: por cada cobro, redondear el total y el servicio, sacar la comisión como resta y sumar esas filas arriba (también «TE LLEGA» y arrastreDeViajes, lib/cobros.ts). No se puede comprobar aquí qué centavo devuelve Stripe: los cobros son simulados.

#### dueno-15 · «Encender la tarjeta en Pedidos» sigue saliendo con la tarjeta ya encendida
- **Pasos:** Cobros con la tarjeta encendida. **Pasa:** el botón sigue. **Debía:** «Ver la tarjeta en Pedidos» o nada.
- **Dónde:** Cobros.tsx:47. **Arreglo propuesto:** mirar si ya está encendida.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · menor

#### dueno-16 · «Reportar a To’Latino» se envía con un toque, sin preguntar qué pasó
- **Pasos:** Mensajes › conversación › Reportar a To’Latino. **Pasa:** «Gracias. To’Latino lo revisa en 48 horas.» Está pegado a «Bloquear».
- **Debía:** motivo y confirmar. **Dónde:** MensajesPanel.tsx:118 (motivo fijo «otro»). **Arreglo propuesto:** la hoja de motivos que ya usa el cliente.
- **Comprobado por otro ayudante:** CONFIRMADO (leído en código) · menor
  MensajesPanel.tsx:118, motivo fijo «otro», sin confirmar.

#### dueno-17 · El teléfono del cliente en una cita sale «+15705556694» y no se puede tocar para llamar
- **Pasos:** confirmar una cita y abrirla. **Pasa:** número sin formato, sin botón. **Debía:** «(570) 555-6694» y Llamar.
- **Dónde:** Citas.tsx:185. **Arreglo propuesto:** el botón Llamar del delivery.
- **Comprobado por otro ayudante:** CONFIRMADO (repetido en pantalla) · menor
  «+15705558676», sin Llamar. Ya hay `telefonoBonito` (lib/panel.ts).

#### dueno-18 · La hora de la pausa sale del reloj del aparato, no del negocio
- **Pasos:** pausar 30 min y abrir Pedidos en línea con un teléfono en otra zona horaria.
- **Pasa:** «En pausa hasta 11:02 PM»; Menú dice bien «6:02 PM». Con el teléfono en hora de Hazleton sale bien, pero la página da el error 418 de React al cargar.
- **Debía:** la hora de la ciudad del negocio. **Dónde:** Pedidos.tsx:491 (toLocaleTimeString sin zona; Menu.tsx usa horaLocal).
- **Comprobado por otro ayudante:** CORREGIDO (leído en código) · menor
  La línea es Pedidos.tsx:491 y la causa es la dicha. No repetí la zona horaria ni el error 418.

#### dueno-19 · «Patrocinio · Sal en Patrocinados de tu categoría» lleva a una pantalla sin nada que hacer
- **Pasos:** Tu página › Patrocinio. **Pasa:** «Sin patrocinio ahora. Tu negocio sale en su lugar de siempre…». No averigüé si está vacía por ser la app o por estar apagado en la ciudad.
- **Debía:** no invitar si aquí no se puede. **Dónde:** panel/Patrocinio.tsx y la fila en Panel.tsx.
- **Comprobado por otro ayudante:** CORREGIDO (leído en código) · menor
  Resuelta la duda: está vacía a propósito por ser la app (ayuda/patrocinados.md:65; Patrocinio.tsx). Sobra la invitación de la fila (Patrocinio.tsx:56), solo dentro de la app; en la web debe seguir.

## Negocios: los empleados · 18 puntos

### Importantes (8)

#### equipo-1 · Quitar a una empleada deja sus citas confirmadas a su nombre, sin avisar a nadie, y se pueden confirmar más con ella
- **Pasos:** 1) Salón con Estela, con una cita confirmada mañana y otra pendiente. 2) Dueña: Tu página › Equipo › Estela › Quitar del equipo › Sí. 3) Abrir Hoy y la cita. 4) Confirmar la pendiente. 5) Clienta: abrir su cita.
- **Pasa:** Antes de quitar: «Estela sale de tu página y de tu equipo.» Después, la clienta sigue viendo «Cita confirmada · Jueves 24 dic a las 10:00 AM con Estela Ríos». La pendiente sigue «con Estela» y, al confirmarla: «Clara ya ve su cita confirmada.»
- **Debía:** Decir «Estela tiene 2 citas por venir» y pedir qué hacer con cada una (pasarla, proponer otra hora o cancelar) antes de quitarla; no confirmar con quien ya no está.
- **Dónde:** apps/web/app/panel/acciones-equipo.ts:132-152 (equipoQuitar no mira operations); app/panel/Equipo.tsx:189
- **Arreglo propuesto:** Contar las citas por venir en la pregunta de quitar, con «Pasarlas a…». En Hoy, marcar «ya no está en tu equipo» y pedir otra persona al confirmar.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · grave → **importante**. Pasa hoy, también con una empleada sin partes: la pregunta de quitar no menciona las citas, la pendiente se confirma («Nelly ya ve su cita confirmada») y la clienta lee «con Lidia Soto» en las dos. Baja porque nadie queda tirado: la cita sigue en Hoy de la dueña y «Pasarla» sigue ofreciendo a otra persona después de quitarla. El arreglo sirve; en un negocio Free solo puede pasarse a la dueña. DECISIONES DE (22 dic) no cubre este caso.

#### equipo-2 · Los avisos de pedidos y citas llegan solo al dueño: ni la encargada, ni la caja, ni la estilista se enteran, aunque la app les promete que sí
- **Pasos:** 1) Encargada con todo y estilista con Hoy. 2) La clienta cancela su cita con la estilista. 3) Mirar los avisos de cada una. 4) Abrir Más como cajero y como encargada.
- **Pasa:** Solo a Dora le llega «Clara canceló Servicio CN del 26/12». A todos Más les dice «Una solicitud nueva tiene minutos para contestarse: enciéndelos para enterarte al momento», y a la encargada «LO QUE TE AVISAMOS · Un pedido nuevo…». Mensajes sí está dirigido a quien lleva esa parte.
- **Debía:** Avisar a quien tiene la parte (pedidos y citas a «Hoy y pedidos»; la cita, además, a quien la atiende).
- **Dónde:** apps/web/lib/avisos.ts:213-218 (kind = 'owner'); textos en app/panel/Panel.tsx:954-972; pedido nuevo en app/(app)/n/[id]/acciones-pedido.ts:26; lo que sí hace Mensajes, en lib/mensajes.ts:225
- **Arreglo propuesto:** Que avisarNegocio reciba la parte y mande a dueño + quienes la tienen, como ya hace avisarEquipo. Mientras tanto, no prometerlo en Más.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla la cita, código el pedido) · grave → **importante hoy; grave CON PERM**. Cita cancelada por la clienta: aviso solo a la dueña, ninguno a la empleada que la atendía. El pedido nuevo usa la misma función (acciones-pedido.ts:26, avisos.ts:213). Hoy solo el dueño puede contestar, así que nadie pierde un pedido por esto; lo falso hoy es la promesa de Más, que ve cualquier invitado. Dato: la ayuda (panel-equipo-acceso-por-parte.md) dice que «Lo que te avisamos» lo ve solo el dueño y el código lo enseña también a quien tiene todo.

#### equipo-3 · Quien solo lleva el menú, la entrega o los cobros queda encerrado en su pantalla: sin barra, sin Más, sin salir de la cuenta
- **Pasos:** 1) Empleado con una sola parte: Lo que vendes, Entrega o Cobros. 2) Abrir la app. 3) Buscar cómo llegar a Más, Ayuda o cerrar sesión.
- **Pasa:** No hay barra abajo. En Entrega lo único que navega es el nombre del negocio, que abre «Tus negocios» con un solo negocio.
- **Debía:** Dos botones: su parte y Más, como ya tiene quien lleva Mensajes o Eventos.
- **Dónde:** apps/web/app/panel/Panel.tsx:266-268 (la barra no incluye Entrega ni Cobros, y Lo que vendes solo si el negocio no vende) y :387 (se esconde con un solo botón)
- **Arreglo propuesto:** Agregar esas secciones a la barra cuando la persona no tiene otra.
- **Comprobado por otro ayudante:** CONFIRMADO con Entrega (pantalla); Cobros y Lo que vendes en código (Panel.tsx:266-268 y :387) · **importante, CON PERM**. Sin barra. /mas sí abre si se escribe a mano. Contradice la ayuda («Más… los tiene todo el equipo»).

#### equipo-4 · Recién aceptada, la empleada no puede hacer nada de su trabajo y nadie se lo explica, ni a ella ni al dueño
- **Pasos:** 1) Dueña invita a Carla como Cajera. 2) Carla acepta desde el enlace. 3) Carla abre la app Negocios.
- **Pasa:** Al aceptar: «Ya eres parte del equipo de Fogón Equipo», con «Ver la página del negocio» e «Ir a mi cuenta»; nada de la app Negocios. En la app cae en Más: El Compa, avisos, ayuda. El dueño ve «Cajera · En turno».
- **Debía:** Decirle dónde trabaja y, si no tiene partes, «Dora todavía no te dio acceso»; al dueño, «Carla no ve nada del panel todavía».
- **Dónde:** apps/web/app/e/[code]/AceptarEquipo.tsx (rama `hecho`); lib/equipo-invitacion.ts:68-71; app/panel/Panel.tsx (Más)
- **Arreglo propuesto:** Texto honesto en las tres pantallas ya; las partes, con LAUNCH 2279. En la práctica hoy: caja, hostess y cocina no ven pedidos; recepción no ve mensajes; estilista no ve sus citas; menú, eventos, entrega, cobros y encargada, tampoco lo suyo.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla: la empleada cae en Más; código: la pantalla de aceptar) · **importante**, pasa hoy. Que entra sin partes está en LAUNCH 2279 y en la ayuda (panel-equipo-acceso-por-parte.md:17); que ninguna pantalla lo diga es nuevo.

#### equipo-5 · A quien quitan mientras trabaja le sale una pantalla sin ningún botón
- **Pasos:** 1) Cajero en Hoy. 2) La dueña lo quita. 3) El cajero toca «Aceptar».
- **Pasa:** «SIN ACCESO · Sin acceso a esta área · Pídele acceso al dueño del negocio.» y nada más.
- **Debía:** «Ya no estás en el equipo de Fogón Equipo», con un botón a sus otros negocios o a su cuenta.
- **Dónde:** apps/web/app/panel/[id]/[[...r]]/page.tsx:107-113
- **Arreglo propuesto:** Un botón a /panel, y texto propio para quien ya no es del equipo.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**, y pasa hoy también sin partes: 0 cosas que tocar. Al reabrir la app sale bien.

#### equipo-8 · Cualquiera con Hoy cierra el negocio entero con un toque, sin pregunta, y a la dueña le dice que lo cerró ella
- **Pasos:** 1) Cocina, en Hoy, toca «Cerrar por hoy». 2) La dueña abre Hoy.
- **Pasa:** A cocina: «Cerrado por hoy. Tu página lo dice.» A la dueña: «Cerraste por hoy: … no recibes pedidos ni citas», sin nombre; 0 avisos.
- **Debía:** Una confirmación y, para la dueña, «Cocina cerró por hoy a las 5:31 PM» con aviso.
- **Dónde:** apps/web/app/panel/Panel.tsx:631 y :663-664; app/panel/acciones.ts:39-49 (quién fue queda solo en la auditoría)
- **Arreglo propuesto:** Preguntar antes, guardar quién y mostrarlo.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante, CON PERM** en lo del empleado; para la dueña sola, cerrar sin pregunta es menor. La dueña lee «Cerraste por hoy», 0 avisos. Parte ya anotada: comida-completa.md:39 (S11, no pregunta por los pedidos vivos).

#### equipo-9 · La estilista no tiene «mis citas»: ve y mueve las de todas, y el historial no dice quién lo hizo
- **Pasos:** 1) Estela abre la cita de Nadia y se la pasa. 2) La dueña abre esa cita.
- **Pasa:** Estela tiene «Pasarla · Proponer otra hora · Cancelar cita» en la cita de Nadia. La dueña lee «Ahora atiende Estela Ríos (antes, Nadia Paz)», sin autor. En pedidos sí sale «Aceptado por Cajero».
- **Debía:** Entrar a sus propias citas, con las demás aparte, y el nombre de quien cambió cada cosa.
- **Dónde:** apps/web/lib/citas-panel.ts:41-48 (sin filtro por persona) y :122 (no lee el autor, que sí se guarda); comparar lib/pedidos.ts:302
- **Arreglo propuesto:** Leer el autor como en pedidos y poner un filtro «Mías». Si una estilista puede tocar lo ajeno se decide con LAUNCH 2279.
- **Comprobado por otro ayudante:** CONFIRMADO · importante cuando existan las partes del panel (LAUNCH 2279). Hoy ningún empleado tiene Hoy.

#### equipo-10 · Una empleada no puede irse por su cuenta, y si borra su cuenta el dueño no se entera
- **Pasos:** 1) Empleada: buscar en Más y en Ajustes cómo salir del equipo. 2) Con la cuenta en borrado, la dueña abre Equipo.
- **Pasa:** No hay «Salir del equipo» en el panel. La dueña sigue viendo «Nadia Paz · Estilista · En turno».
- **Debía:** «Salir del equipo» con confirmación, y aviso al dueño en los dos casos. Repartidor y Puerta ya dejan salir.
- **Dónde:** Ninguna acción escribe removed_reason = 'left' antes de la purga; lib/perfil.ts:158-168 no avisa al negocio; packages/db/mapa-de-datos.json:134 la saca al final de los 30 días
- **Arreglo propuesto:** Agregar la salida y el aviso, con lo mismo del punto 1 para sus citas.
- **Comprobado por otro ayudante:** CONFIRMADO (código: nada escribe 'left' antes de la purga; borrarCuenta no avisa al negocio; Puerta sí deja salir) · **importante**, pasa hoy. La salida del Repartidor no la comprobé.

### Menores (10)

#### equipo-6 · Hoy saluda a todo el equipo con el nombre de la dueña
- **Pasos:** 1) Entrar como cajero, cocina, estilista o encargada. 2) Mirar Hoy.
- **Pasa:** «Buenas tardes, Dora» a cada uno.
- **Debía:** El nombre de quien entró. En un teléfono compartido, ese saludo es lo que dice con qué cuenta se está trabajando.
- **Dónde:** apps/web/app/panel/Panel.tsx:635 (usa d.owner)
- **Arreglo propuesto:** Usar el nombre de la persona que entró.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · importante → **menor, CON PERM**. «Buenas tardes, Berta» a Raúl.

#### equipo-7 · El enlace de la invitación no abre en la app Negocios, que es justo donde se le dice a la empleada que lo abra
- **Pasos:** 1) App Negocios sin negocio: leer «Entrar al equipo de un negocio». 2) Abrir /e/{código} en esa app.
- **Pasa:** Primero «Abre el enlace de la invitación que te mandó el negocio». Al abrirlo: «OTRA APP · Esto se abre en To'Latino».
- **Debía:** Aceptar dentro de Negocios y quedar en el panel.
- **Dónde:** apps/mobile/apps.json:58 (alcance solo /panel) y :7; app/panel/SinNegocio.tsx
- **Arreglo propuesto:** Sumar /e a lo que abre Negocios y, al aceptar, llevar al panel.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · importante → **menor**. La pantalla «OTRA APP» sale, pero trae «Abrir», que lleva a To'Latino o al navegador: no es un callejón. En un teléfono el enlace llega por SMS y Negocios no declara /e, así que lo normal es que ni pase por ahí. Lo que cuesta de verdad es que al aceptar nada la lleve a la app Negocios (equipo-4). Sumar /e al alcance toca apps.json y las apps ya compiladas; alcanza con el texto y un botón al aceptar.

#### equipo-11 · Quien aceptó sin foto ni palabras ya no puede ponerlas nunca
- **Pasos:** 1) Aceptar la invitación sin foto. 2) Buscar dónde agregarla. 3) La dueña abre su ficha.
- **Pasa:** La dueña lee «LO PONE CAJERO · Su foto y sus palabras · Todavía no escribe nada.»
- **Debía:** Una pantalla «Mi perfil en el equipo» para la empleada.
- **Dónde:** Solo dos sitios escriben la foto y la bio: lib/equipo-invitacion.ts:68-71 (al aceptar) y app/panel/acciones-equipo.ts:176-190 (solo el dueño, la suya)
- **Arreglo propuesto:** Abrir en Más una pantalla con los mismos campos de la invitación.
- **Comprobado por otro ayudante:** CONFIRMADO (código: equipoGuardar solo toca foto y palabras del dueño; lo demás, solo al aceptar) · importante → **menor**.

#### equipo-12 · La invitación vencida se ve igual que una viva
- **Pasos:** 1) Dejar vencer una invitación. 2) Dueña: Equipo.
- **Pasa:** «INVITACIONES SIN ACEPTAR · Carla Ruiz · Enviada hoy · SMS», sin decir que venció; en la ficha, «A los 7 días».
- **Debía:** «VENCIDA» con «Reenviar».
- **Dónde:** apps/web/app/panel/Equipo.tsx:60 y :99
- **Arreglo propuesto:** Mandar la fecha de vencimiento a la pantalla y marcarla.
- **Comprobado por otro ayudante:** CONFIRMADO (código, Equipo.tsx:99) · **menor**. «Reenviar» ya está en la ficha; falta la etiqueta.

#### equipo-13 · Con Free, Tu página dice «10 en tu página» y dentro de Equipo dice «1 persona en tu página»
- **Pasos:** 1) Negocio Free con equipo. 2) Tu página › fila Equipo. 3) Abrirla.
- **Pasa:** «Equipo · 10 en tu página» y luego «1 persona en tu página · FREE · 1 PERSONA».
- **Debía:** El mismo número.
- **Dónde:** apps/web/app/panel/Panel.tsx:586-587
- **Arreglo propuesto:** «10 en tu equipo · 1 en tu página».
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. «2 en tu página» y dentro «1 persona en tu página».

#### equipo-14 · Super Admin: «Cuentas con acceso al panel» enseña solo a la dueña aunque ocho empleados entran
- **Pasos:** 1) Negocio 360° › Equipo, con ocho empleados con acceso.
- **Pasa:** «CUENTAS CON ACCESO AL PANEL · Dora Prueba · DUEÑO». Los demás salen abajo, en «STAFF»; solo el botón «Quitar acceso» delata quién entra.
- **Debía:** Todos los que entran, con sus partes.
- **Dónde:** apps/web/app/admin/N360.tsx:366-369; lib/admin-negocios.ts:185 (solo sí o no)
- **Arreglo propuesto:** Listar a todos los que tienen acceso.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor, CON PERM**.

#### equipo-15 · El SMS que se le enseña al dueño no es el que sale
- **Pasos:** 1) Equipo › Invitar. 2) Comparar con la plantilla del aviso.
- **Pasa:** Pantalla: «Dora te invitó al equipo de Fogón Equipo en To’Latino…». Plantilla: «Fogón Equipo te invitó a su equipo en To'Latino como Cajera…».
- **Debía:** El texto que de verdad llega.
- **Dónde:** apps/web/app/panel/Equipo.tsx:84; plantilla equipo_invitado (notif_templates)
- **Arreglo propuesto:** Armar la vista previa desde la plantilla.
- **Comprobado por otro ayudante:** CONFIRMADO (código y plantilla en la base) · **menor**. La plantilla nombra al negocio y el rol, no a la dueña.

#### equipo-16 · La conversación sigue diciendo «LO LLEVA MECHE» después de quitar a Meche
- **Pasos:** 1) Meche contesta un mensaje y queda a cargo. 2) La dueña la quita. 3) Abrir Mensajes.
- **Pasa:** «Clara P · Consulta general · AHORA · LO LLEVA MECHE»
- **Debía:** Que quede sin nadie a cargo.
- **Dónde:** apps/web/app/panel/acciones-equipo.ts:132-152 (no toca chat_threads)
- **Arreglo propuesto:** Soltar sus conversaciones al quitarla.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor, CON PERM**.

#### equipo-17 · Quien trabaja en dos negocios vuelve siempre al más viejo, no al último que usó
- **Pasos:** 1) Encargada de un negocio y cajera de otro. 2) Cambiar al segundo. 3) Cerrar y abrir la app.
- **Pasa:** Abre otra vez el primero.
- **Debía:** Abrir el último usado: evita aceptar o cerrar en el negocio equivocado.
- **Dónde:** apps/web/lib/panel.ts:81-90 (orden por dueño y fecha de creación); app/panel/page.tsx
- **Arreglo propuesto:** Recordar el último negocio en ese teléfono.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. Pasa hoy a un dueño con dos negocios (código, misNegocios).

#### equipo-18 · El teléfono del cliente sale crudo en la cita
- **Pasos:** 1) Abrir el detalle de una cita en el panel.
- **Pasa:** «TELÉFONO +15705550001»
- **Debía:** «(570) 555-0001», y que al tocarlo llame.
- **Dónde:** apps/web/app/panel/Citas.tsx:185
- **Arreglo propuesto:** Usar telefonoBonito y un enlace de llamada.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. «+1570…», sin enlace de llamada.

## Puerta · 16 puntos

### Importantes (7)

#### puerta-1 · Cerrar sesión borra sin avisar los escaneos por subir: esa gente no cuenta y su QR vuelve a entrar
- **Pasos:** 1) Abrir la puerta y quedarse sin señal. 2) Escanear 2 boletos (VÁLIDO, «2 POR SUBIR»). 3) Cerrar la app. 4) Con señal, abrir /puerta. 5) Mi cuenta y ajustes › Cerrar sesión › Cerrar sesión.
- **Pasa:** la hoja solo dice «¿Cerrar sesión? Para volver a entrar te pedimos tu teléfono.» Después: 0 escaneos en la base y los boletos siguen «valid». Al escanear otra vez el mismo QR: «VÁLIDO · Zoila V.».
- **Debía:** subir la cola antes de salir; si no hay señal, decir «Tienes 2 escaneos sin subir: se perderían» y no salir sin confirmarlo.
- **Dónde:** app/(app)/cuenta/ajustes/Ajustes.tsx:27 (olvidarSinConexion y después salir); lib/nativo/almacen.ts:168. Leído: cuenta/Inicio.tsx:99 y cuenta/Marco.tsx:127 abren la misma hoja.
- **Arreglo propuesto:** antes de olvidarTodo, contar la cola de tl-puerta e intentar subirla (soltarSesion); si queda algo, avisar con el número y pedir confirmación.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad: grave → **importante**. Repetido con 3 boletos: la hoja no avisa, 0 en la base, los 3 siguen «valid» y el mismo QR vuelve a dar VÁLIDO. Baja porque hace falta cerrar la app con cola, no volver a entrar a esa puerta y salir de la cuenta; si se arregla puerta-8, casi desaparece. Añadido: salir SIN señal borra la cola y NI SIQUIERA cierra la sesión (se queda en Ajustes, sin mensaje; base 0). El arreglo sirve (soltarSesion ya existe), pero hay que borrar solo después de que /salir conteste. olvidarTodo borra también la cola del Repartidor: avisar a esa sesión. Ayuda puerta-sin-conexion.md, fila «Sales de tu cuenta»: dice que se borra todo, no que se pierde lo no subido.

#### puerta-2 · El mismo QR sigue delante de la cámara y a los 3.6 s sale «YA ENTRÓ» en rojo a quien acaba de entrar
- **Pasos:** 1) Escanear un boleto válido. 2) Dejar el teléfono del invitado delante de la cámara unos 4 segundos.
- **Pasa:** 0.1 s «VÁLIDO», 2.7 s vuelve la cámara, 3.6 s «YA ENTRÓ · Entró por Puerta Principal a las 5:31 PM · HACE 0 min · No lo dejes pasar otra vez», con botón «Reportar boleto duplicado». Suma 1 a RECHAZADOS y a repetidos cada vez.
- **Debía:** no volver a leer el mismo QR mientras siga a la vista.
- **Dónde:** P/Escaner.tsx:35 (solo 3500 ms desde la primera lectura) con P/Escanear.tsx:87 (vuelve a la cámara a los 2600 ms).
- **Arreglo propuesto:** renovar la marca de tiempo cada vez que se vea el mismo QR (solo se acepta otra vez tras ~2 s sin verlo) y no tratar como repetido el mismo boleto, misma puerta, a los pocos segundos.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**. 3 de 3 con lector simulado (VÁLIDO, cámara a los 2.6 s, YA ENTRÓ a los ~3.5 s) y también con el lector de verdad de la app (jsQR leyendo un video con el QR pintado): verde a 1.0 s, rojo a 4.5 s. Pesa más de lo dicho: tres «ya entró» del mismo boleto en 10 min abren una incidencia urgente a To'Latino (REVISION, «Para decidir (10 dic)», sección La Puerta completa). Arreglo CORREGIDO: «aceptar otra vez tras ~2 s sin verlo» fallaría, porque durante el verde la cámara no lee 2.6 s; hay que seguir leyendo durante el verde o usar una ventana mayor de 2.6 s renovada en cada lectura.

#### puerta-3 · Con señal mala, cada persona espera 6 segundos aunque el teléfono tenga la lista
- **Pasos:** 1) Puerta abierta, «EN LÍNEA». 2) El servidor no contesta los escaneos (red que se queda colgada). 3) Escanear dos boletos.
- **Pasa:** 6142 ms y 6128 ms hasta el veredicto. Entre uno y otro la cabecera sigue en «EN LÍNEA · 2 POR SUBIR», así que el segundo vuelve a esperar. Con la red cortada del todo tarda unos 160 ms.
- **Debía:** el plan §8 pide «veredicto en < 300 ms con la lista en el teléfono».
- **Dónde:** P/Escanear.tsx:35 (corte a 6000 ms) y mandarOLocal en el mismo archivo: al fallar no marca «sin conexión».
- **Arreglo propuesto:** esperar ~1 s y decidir con la lista (el mismo id evita contar doble); tras el primer fallo, pasar a sin conexión hasta que la puesta al día conteste.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · **importante**. Cierto el tope de 6 s (6175, 6109, 6056 ms). No es «cada persona»: con TODO el servidor colgado la app pasa sola a SIN CONEXIÓN a los ~12 s y desde ahí tarda 130-170 ms; pagan 2 o 3 personas por bajón. Su prueba colgaba solo la ruta de escanear. Lo que sí sufre cada persona es la señal lenta sin corte: respuesta en 2.5 s = 2646 ms por persona, siempre EN LÍNEA, con la lista en el teléfono (plan puerta-flujo-completo.md:233 pide < 300 ms). El arreglo (~1 s y decidir con la lista) sirve para los dos casos; el servidor deduplica por id.

#### puerta-5 · Al salir uno de un grupo, la app saca al grupo entero sin preguntar cuántos
- **Pasos:** 1) Evento con reentrada. 2) Entra un boleto de 5 (3 y luego 2). 3) Tocar ENTRADAS para pasar a SALIDAS y escanear ese QR porque salen 2.
- **Pasa:** «SALIÓ · SALEN 5», sin pregunta. ADENTRO baja 5 aunque 3 sigan en el local, y con el freno de aforo entra gente de más.
- **Debía:** preguntar cuántos salen, como al entrar («entran ahora»).
- **Dónde:** P/Escanear.tsx:91 (`previo: dir === "in"`); lib/puerta.ts, escanearQR; en la base, puerta_entrada saca a todos los de adentro si no llega el número.
- **Arreglo propuesto:** la misma pantalla de grupo también en salidas, con «Salen N».
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**. Grupo de 4: «SALIÓ · SALEN 4» sin preguntar, ADENTRO de 5 a 1. El arreglo debe tocar también sin-conexion/local.ts, decidir(), que sin número saca a todos.

#### puerta-6 · Quien salió sigue como «ADENTRO» en Buscar y en Lista, y no hay cómo dejarlo volver sin su QR
- **Pasos:** 1) Reentrada encendida; entra Marta y se escanea su salida. 2) Vuelve sin batería. 3) Buscarla por los últimos 4.
- **Pasa:** «Marta R. · General · ··6577 · ADENTRO», sin ningún botón. El filtro «Adentro · 17» también la lista.
- **Debía:** «SALIÓ» con «Dejar volver».
- **Dónde:** P/Puerta.tsx:144 (usa entraron, no adentro); lib/puerta.ts, filas(), filtro «adentro» (entered_n > 0).
- **Arreglo propuesto:** usar inside_n para la etiqueta y el filtro, y ofrecer la vuelta a mano con motivo.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**. Quien salió sale «ADENTRO», sin botón; el filtro Adentro lo lista (y su cifra decía 0 con dos filas). La base sí admite volver a entrar a mano (código, puerta_entrada).

#### puerta-7 · Sin señal, la entrada a mano no recuerda pedir ID en un evento 21+ y mete a los grupos de uno en uno
- **Pasos:** 1) Evento 21+ con «Pedir ID». 2) Sin señal, Buscar › Dejar entrar. 3) Lo mismo con un boleto de 4.
- **Pasa:** «ENTRADA A MANO · SIN CONEXIÓN · Wendy C. · ¿POR QUÉ ENTRA SIN ESCANEAR?», sin nada de la edad. Con el de 4: «entraron 1 de 4» y hay que repetir Dejar entrar, motivo y Entró por cada uno.
- **Debía:** lo mismo que con señal: la nota «Pide ID: 21+» y «¿Cuántos entran ahora?».
- **Dónde:** P/sin-conexion/SinSenal.tsx:76-78 (siempre manda 1). Leído: el modo puerta del panel tampoco lo pide a mano y mete al grupo entero (app/panel/EventosPuerta.tsx, entrar).
- **Arreglo propuesto:** usar la misma pantalla manualB de Puerta.tsx en los tres sitios.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**. Con señal: «Pide ID: 21+. Si no lo muestra, no entra.»; sin señal, nada. Grupo de 3: entra de uno en uno. Modo puerta del panel: confirmado en código (EventosPuerta.tsx:133-143, manda todos los que faltan y sin nota de edad).

#### puerta-8 · Si la app se cierra con escaneos por subir, al reabrirla el inicio no lo dice ni los sube
- **Pasos:** 1) Escanear sin señal. 2) Cerrar la app. 3) Volver a abrir /puerta con señal y quedarse ahí.
- **Pasa:** a los 18 s la cola sigue en 1 y la pantalla no lo menciona; solo sale «SIGUES EN LA PUERTA … ABIERTA». Sube únicamente si se entra a esa puerta. Si no se entra antes del final + 6 h, lo guardado se borra.
- **Debía:** subir sola o avisar «1 escaneo por subir».
- **Dónde:** P/Inicio.tsx:26 (limpiarSesiones solo sube las puertas que ya no están abiertas).
- **Arreglo propuesto:** subir también la cola de las puertas abiertas y poner «N por subir» en su fila.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **importante**. 17 s en el inicio con señal: cola 3, sin mención. El arreglo sirve: soltarSesion borra la lista al terminar; para una puerta abierta hay que subir sin borrar.

### Menores (9)

#### puerta-4 · El ritmo: la app para la cámara ~2.6 s después de cada «VÁLIDO»; con 300 personas son unos 13 minutos solo de pausa
- **Pasos:** escanear boletos sencillos seguidos sin tocar nada; después, tocando «Siguiente».
- **Pasa:** sin tocar, 6 personas en 15.0 s (2.5 s por persona, 0 toques). Tocando «Siguiente», 3 en 0.9 s (1 toque). El veredicto en sí tarda 0.12 a 0.6 s.
- **Debía:** poder leer al siguiente mientras se ve el verde.
- **Dónde:** P/Escanear.tsx:87 y :91 (no lee nada mientras haya veredicto).
- **Toques por persona (contados en pantalla):** boleto sencillo 0; edad mínima 1; grupo entero 1, más 1 por cada persona que falte; a mano por nombre 4 más escribir (Buscar, Dejar entrar, motivo, Entró).
- **Arreglo propuesto:** dejar el verde 3 s, pero con la cámara leyendo; un QR distinto lo reemplaza. Necesita puerta-2 primero.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · importante → **menor, decisión del fundador**. El tiempo es de la app: 8 seguidos, verde de 2600 ms exactos y 100-134 ms de cámara a veredicto. Pero está aprobado y documentado (plan :45, ayuda puerta-escanear.md:18), se salta con «Siguiente» y coincide con el rato en que se acerca la siguiente persona: los «13 minutos» no se suman enteros. La pantalla dice 3 s y son 2.6.

#### puerta-9 · Con la hora del teléfono 12 h adelantada, reabrir la app sin señal borra la lista y los escaneos por subir
- **Pasos:** 1) Teléfono con AM/PM cambiado (+12 h). 2) Abrir la puerta, perder la señal, escanear un boleto. 3) Reabrir la app sin señal.
- **Pasa:** «No hay puertas guardadas»; la cola pasa de 1 a 0. Al volver la señal: ADENTRO 0 y nada en la base.
- **Debía:** la ayuda promete «El reloj del teléfono está mal: se corrige al subir».
- **Dónde:** P/sin-conexion/local.ts:119 y :128 (compara el vencimiento con Date.now() del teléfono y borra también la cola). Leído: decidir() usa el mismo reloj para «LA PUERTA YA CERRÓ».
- **Arreglo propuesto:** guardar el desfase con el servidor al bajar la lista y usar la hora corregida; no borrar nunca una cola sin intentar subirla.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · importante → **menor**. Se borra, y también al reabrir CON señal (no solo sin ella). Solo ocurre si el reloj va adelantado más que «lo que falta para el final + 6 h»: con +12 h y evento que acaba en 3 h se pierde; si acaba en 8 h, no; con +1 h, no. Pide un reloj puesto a mano. Contradice la ayuda (puerta-sin-conexion.md, «El reloj del teléfono está mal»). El arreglo sirve, pero la fila sin cifrar guarda vence y emitido, no la hora de recibido: hay que añadirla para que sesionesGuardadas corrija.

#### puerta-10 · Sin señal, tocar BUSCAR abre otra pantalla en Escanear: hay que tocar BUSCAR otra vez
- **Pasos:** sin señal, desde la cámara, tocar BUSCAR.
- **Pasa:** carga /puerta/sin-conexion con la cámara, no el buscador; desaparecen Lista, Mesas y Más.
- **Debía:** abrir directamente el buscador.
- **Dónde:** P/Puerta.tsx:58; public/puerta/sw.js:52 (pierde ?t=buscar); P/sin-conexion/SinSenal.tsx:58.
- **Arreglo propuesto:** pasar la pestaña en la dirección y respetarla.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. Queda en /puerta/sin-conexion?s=… con la cámara; hay que tocar BUSCAR otra vez.

#### puerta-11 · Sin señal, ADENTRO y FALTAN se quedan quietos y no lo dicen
- **Pasos:** sin señal, dejar entrar a 8 personas (4 boletos sencillos y uno de 4).
- **Pasa:** «ADENTRO 2 de 165 · FALTAN 18» durante todo el corte, junto a «7 POR SUBIR» (cuenta escaneos, no personas).
- **Debía:** sumar lo de este teléfono o decir «al 5:33 PM».
- **Dónde:** P/Puerta.tsx:363; P/Escanear.tsx, Cifras.
- **Arreglo propuesto:** «2 + 8 en este teléfono» mientras no haya señal.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. ADENTRO 1, FALTAN 4 con «4 POR SUBIR».

#### puerta-12 · «TU PUERTA · Dejaste entrar» solo cuenta desde la última vez que abrió la puerta
- **Pasos:** dejar entrar gente, volver a abrir la misma puerta y mirar Cierre.
- **Pasa:** Luis lee «Dejaste entrar 6»; por la Principal entraron 22, todos con él (2 + 14 + 6 en tres aperturas). Equipo y el panel («CADA PUERTA ES UN TELÉFONO») lo repiten como teléfonos distintos.
- **Debía:** sumar lo de esa persona en esa puerta durante la noche.
- **Dónde:** lib/puerta-app.ts:68; P/Puerta.tsx:283; lib/puerta.ts, equipo().
- **Arreglo propuesto:** agrupar por persona y puerta.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. «Dejaste entrar 1» cuando esa persona dejó entrar 6.

#### puerta-13 · La incidencia escalada dice «responde antes de 5:35 PM» a las 5:35 PM: el plazo es mañana
- **Pasos:** subir un repetido sin conexión y mirar Eventos › Puerta › En vivo.
- **Pasa:** «Con To’Latino: Nueva · responde antes de 5:35 PM», creada a las 5:35 PM. El plazo configurado es de 24 h.
- **Debía:** «antes de mañana, 5:35 PM».
- **Dónde:** lib/puerta-panel.ts:67 (solo HH24:MI); app/panel/PuertaPestanas.tsx:162.
- **Arreglo propuesto:** añadir el día cuando no sea hoy.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla y base) · **menor**. A las 5:48 PM dice «responde antes de 5:48 PM»; el plazo guardado es el 24 a las 17:48.

#### puerta-14 · Una invitación vencida sigue como «INVITADO · vence 23 dic» en el panel
- **Pasos:** dejar vencer el código y abrir los porteros del evento.
- **Pasa:** «Código N7G2M9 · vence 23 dic · INVITADO». Al portero sí se le dice «Ese código venció. Pídele al negocio uno nuevo.»
- **Debía:** «VENCIDO» junto a «Mandar el código otra vez» (que sí crea uno nuevo y funciona).
- **Dónde:** app/panel/EventosPuerta.tsx:50.
- **Arreglo propuesto:** comparar la fecha y cambiar la etiqueta.
- **Comprobado por otro ayudante:** CONFIRMADO (código, EventosPuerta.tsx:50) · **menor**. No lo repetí en pantalla: mi negocio no era Pro y la ficha no abre.

#### puerta-15 · El dueño que escanea desde el panel no puede trabajar sin señal, y no se le dice que la app Puerta sí
- **Pasos:** Eventos › Puerta › Empezar a escanear › Escanear boleto; cortar la señal y escanear.
- **Pasa:** «SIN SEÑAL · Sin señal: no se marcó. Toca «Reintentar» cuando vuelva la señal.»
- **Debía:** seguir con la lista, o avisar antes de empezar que para eso está «Abrir en To’Latino Puerta».
- **Dónde:** app/panel/EventosPuerta.tsx, PuertaCamaraPanel (usa Escanear sin `local`).
- **Arreglo propuesto:** que el botón principal abra la app Puerta, o ponerlo como salida en ese aviso.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · **menor**. El dueño sin señal lee «no se marcó», cierto; pero «Abrir en To'Latino Puerta» sí está justo debajo de «Escanear boleto». Falta decir por qué usarla.

#### puerta-16 · Al revocarle el teléfono, el portero no sabe que perdió escaneos ni cuántos
- **Pasos:** escanear sin señal, revocar desde el panel, volver la señal.
- **Pasa:** «La puerta se cerró, ya pasó la hora del evento o el negocio te quitó de sus porteros… Los escaneos que ya habían subido siguen contando.» La cola se borró.
- **Debía:** decir que fue el negocio y «1 escaneo no se subió». Que no cuente es lo decidido (REVISION 2759); falta decirlo.
- **Dónde:** P/Marco.tsx, SinAcceso; P/sin-conexion/usePuertaLocal.ts, olvidar.
- **Arreglo propuesto:** pasar el motivo y el número a esa pantalla.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · **menor**. Mismo texto genérico, cola borrada sin decirlo. Que no cuente ya está decidido (ayuda puerta-sin-conexion.md:44).

## Repartidor · 15 puntos

### Graves (2)

#### repartidor-2 · Sin señal marca «Cobré $21.37 · Entregado», el negocio le quita el pedido y el cobro desaparece sin decir nada
- **Pasos:** 1. Fijo con pedido en efectivo, en «Llegué». 2. Sin señal, tocar «Cobré $21.37 · Entregado»: «Sin señal: 1 paso espera enviarse. Se envían solos al volver la señal.» 3. El negocio le quita el pedido. 4. Vuelve la señal.
- **Pasa:** El pedido y el aviso desaparecen, sin ningún mensaje. En el servidor sigue «en camino», sin repartidor y sin efectivo cobrado; el repartidor tiene los $21.37 y Efectivo no los cuenta.
- **Debía:** Decir que no se pudo registrar y por qué, y dejar constancia del cobro para el negocio.
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:177-200` (enviarCola): en un pedido, un «no» del servidor que no sea falta de sesión se descarta sin mensaje; en un viaje sí se dice.
- **Arreglo propuesto:** No descartar en silencio: mostrar el motivo y, si había efectivo, guardarlo como cobro por aclarar en el panel.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: grave, hoy
  - Repetido con $26.08: 20 s mirando la pantalla después de volver la señal, ni un mensaje.
  - **Dónde queda el efectivo:** en ningún lado. El pedido sigue «en camino», sin repartidor y con `cash_collected_cents` vacío; no entra en «Efectivo de hoy» del negocio ni en el de él.
  - **Lo que ve el negocio:** «El repartidor llegó · Sin repartidor · Carmen», y «Efectivo al entregar».
  - **Peor de lo escrito:** si lo asigna a otro, a ese le sale «Cobrar $26.08 en efectivo»: se le puede cobrar dos veces al cliente. Si el negocio marca «Entregado», queda hecho a nombre del segundo y sin efectivo registrado.
  - **También VISTO** con «No se pudo entregar»: mismo silencio, y el pedido queda cancelado. (Con «cancelar» no puede pasar: ya recogido no se cancela, `pedido-cancelar.ts`.)
  - Pide una coincidencia (sin señal y que se lo quiten), pero van juntas: se lo quitan porque no contesta.
  - **Arreglo:** mostrar el motivo es poco (`Repartidor.tsx:193` ya lo recibe). El «cobro por aclarar» no existe: hay que crearlo en el servidor.

#### repartidor-3 · La fecha de vencimiento exige guiones y pide el teclado de números
- **Pasos:** 1. Independiente › Empezar › Licencia. 2. Elegir la foto. 3. Escribir la fecha con números: 20290131.
- **Pasa:** Queda «20290131», «Subir documento» sigue gris y nada dice qué falta. Solo se enciende con «2029-01-31».
- **Debía:** Poner los guiones sola o abrir el selector de fecha. El teclado numérico del iPhone no trae guion, así que ahí no podría subir ningún papel ni terminar el alta.
- **Dónde:** `apps/web/app/repartidor/alta-bloques.ts:138` (`im: "numeric"`, sin guiones automáticos) y el botón que exige `AAAA-MM-DD`, justo debajo.
- **Arreglo propuesto:** Tres casillas (mes, día, año) o guiones automáticos, y decir qué falta.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla; teclado sin ver) · gravedad final: grave al encender independientes, si el iPhone lo confirma; si no, importante
  - **Qué hace el campo:** es de texto, con `inputmode=numeric`. Solo deja números y guiones, no pone ninguno y BORRA las barras: «01/31/2029» queda «01312029». Probé seis formas y solo «2029-01-31» enciende el botón.
  - El formato sí está escrito en la etiqueta (AAAA-MM-DD); lo que falta es decir por qué el botón sigue gris.
  - **Sin iPhone no se puede saber:** qué teclado sale de verdad y si ofrece el guion. Por lo que sé, ese modo abre el de solo números, sin guion; pegar una fecha con guiones sí funcionaría. En Android depende del teclado.
  - **Arreglo mejor que el propuesto:** ya existe `fechaTecleada` / `fechaIso` (`lib/admin-alcohol-comun.ts:93-94`): MM/DD/AAAA con barras solas, usado en la revisión de identificación del mismo Repartidor (`alcohol-bloques.ts:50-51`). Poner guiones solos sobre AAAA-MM-DD fallaría: «01312029» daría «0131-20-29», enciende el botón y el servidor lo rechaza.
  - REVISION 5005 explica el campo de texto (no hay selector de fecha), no este bloqueo.

### Importantes (11)

#### repartidor-1 · Cancelan el viaje y la pantalla del repartidor sigue mandándolo a recoger
- **Pasos:** 1. El repartidor acepta y deja abierta la pantalla del viaje. 2. Quien pidió el Mandao (o el negocio, en un pedido) cancela. 3. Mirar la pantalla sin tocar nada.
- **Pasa:** Mandao: a los 90 segundos sigue «1 · RECOGER · MANDAO MD-1004 … Llegué al lugar», y en la base no hay ningún aviso de cancelación para el independiente. Pedido del negocio: a los 40 segundos sigue igual; al tocar sale «Este pedido ya no está activo.» y los botones «Voy por el pedido» y «Recogí, voy en camino» se quedan. Al fijo sí se le crea el aviso «Pedido cancelado».
- **Debía:** Decirlo en segundos en la pantalla («Lo cancelaron. No vayas», y si le toca un cargo, cuánto) y volver a Inicio; y mandar aviso también al independiente.
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:221-226` (solo se refresca buscando: `buscando = enLinea && !viaje && !p`); `apps/web/lib/mandao-cliente.ts:1283` (cancelarMandao).
- **Arreglo propuesto:** Refrescar también con un viaje o pedido abierto, y avisar al repartidor en toda cancelación.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante hoy; grave al encender Mandaos
  - **Cuánto tarda:** no se entera sola. Pedido del negocio: 75 s igual. Mandao: 60 s igual (dos cancelaciones). Por código no hay refresco periódico con un viaje o pedido abierto (`Repartidor.tsx:221`), así que dura hasta que toque algo, cambie de pestaña o reabra.
  - **Si toca, pedido del negocio:** «Este pedido ya no está activo.» y la pantalla se queda con el mismo botón, las veces que toque. Al ir a Inicio, el pedido ya no está.
  - **Si toca, Mandao sin llegar:** vuelve a Inicio con «Ese viaje ya terminó.»
  - **Si toca, Mandao ya en el lugar (peor):** al tomar la foto dice «Este viaje ya no es tuyo o este paso no lleva foto.» y sigue en «Revisa lo que llevas», con «Recogí» apagado. Ganó $3 por la cancelación y nadie se lo dice (`i1-cargo-toca.png`).
  - **Lo que faltaba en el punto:** si el negocio le QUITA el pedido, tampoco el fijo recibe aviso (visto: solo `drv_assigned`; `app/panel/acciones-repartidores.ts:93-99`). Solo le llega al cancelar (`drv_ord_cx`).
  - **Por qué baja hoy:** el negocio solo cancela antes de recoger, y ahí sí se manda el aviso. Pierde un viaje hasta la tienda.
  - **Arreglo:** refrescar solo no basta, porque la pantalla saltaría a Inicio sin explicación. Hace falta el mensaje, y aviso también al quitar y al cancelar un Mandao (`mandao-cliente.ts:1283` no avisa).

#### repartidor-4 · Cerrar sesión borra los pasos por subir, sin avisar (ya en arreglo; así queda hoy)
- **Pasos:** 1. Sin señal, «Cobré $21.37 · Entregado». 2. Antes de que suba, Cuenta › Ajustes › Cerrar sesión.
- **Pasa:** La hoja dice solo «¿Cerrar sesión? Para volver a entrar te pedimos tu teléfono.» El paso se pierde. En el servidor el pedido sigue «en camino» y sin efectivo cobrado. **Si se toca sin señal, es peor:** se borra lo pendiente, la sesión NO se cierra («Failed to fetch») y la pantalla no dice nada.
- **Debía:** Avisar «Tienes 1 paso por subir», subirlo primero y no borrar nada si no se pudo cerrar la sesión.
- **Dónde:** `apps/web/lib/nativo/almacen.ts:168`; `cuenta/ajustes/Ajustes.tsx:27`, `cuenta/Inicio.tsx:26` y `cuenta/Marco.tsx:101` (borran antes de llamar al servidor).
- **Arreglo propuesto:** Cerrar primero en el servidor y borrar después, con aviso si hay cola.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, hoy
  - Repetido con dos pestañas y sin señal: la hoja no avisa, sale «Failed to fetch», la sesión sigue abierta y el paso se borró. Con señal otra vez, 19 s después el pedido seguía «en camino» y sin efectivo.
  - El caso con señal débil no lo repetí; el código es el mismo.
  - Rutas correctas: `app/(app)/cuenta/ajustes/Ajustes.tsx`, `Inicio.tsx`, `Marco.tsx`.
  - **Arreglo:** el orden solo no basta. Si se cierra la sesión con la cola llena, se pierde igual: primero enviar o avisar.

#### repartidor-5 · La oferta y el «Ganaste» esconden la propina del Mandao
- **Pasos:** 1. Pedir un Mandao con $5 de propina. 2. Ver la oferta. 3. Entregarlo.
- **Pasa:** Oferta y aviso: «GANAS $5.25». Al terminar: «Ganaste $5.25». Ganancias: $10.25. En un pedido de negocio sí sale: «$6.50 + $3 de propina».
- **Debía:** «$5.25 + $5 de propina» en la oferta, en el aviso y al terminar. Así aceptaría viajes que hoy rechaza por verlos a la mitad. (De lo que sé, Dasher y Uber muestran un total que ya cuenta propina.)
- **Dónde:** `apps/web/lib/repartidor-ofertas.ts:381,390,422` (PAGO_SQL sin propina); `apps/web/app/repartidor/turno-bloques.ts:43,233-238`.
- **Arreglo propuesto:** Sumar la propina con su nombre en los tres lugares.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Mandao con $3 de propina: oferta y aviso dicen «$5.33»; durante el viaje no se nombra; al terminar, «Ganaste $5.33» aun recargando. En el libro, $5.33 + $3, y Ganancias $8.33. El dinero está bien; el texto no.
  - El plan pide enseñarla: «la propina aparte y entera» (`repartidor-envios-mandao.md:49`). No hay decisión de esconderla.
  - «Hoy rechaza viajes por esto» es una suposición, no algo visto.
  - **Arreglo:** funciona con dos cuidados. En ida y vuelta la propina va solo en el primer tramo (`mandao-cliente.ts:431`). Y se cobra justo después de «Entregado»: si el banco la rechaza, no llega.

#### repartidor-6 · En «Sin conexión» el independiente pierde la dirección del viaje en curso
- **Pasos:** 1. Aceptar un viaje. 2. Abrir la pantalla sin conexión (lo que sale si la app se abre sin señal).
- **Pasa:** «No hay entregas guardadas · Abre el Repartidor una vez con señal y tus entregas de hoy quedan en este teléfono.» Lo había abierto con señal y lleva un viaje.
- **Debía:** Mostrar el viaje con su dirección y el mapa, como con los pedidos del negocio.
- **Dónde:** `apps/web/app/repartidor/sin-conexion/local.ts` (guardarTurno solo guarda pedidos) y `sin-conexion/SinSenalRep.tsx`.
- **Arreglo propuesto:** Guardar también el viaje activo.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Repetido con un viaje aceptado: «No hay entregas guardadas». `guardarTurno` solo recibe pedidos (`sin-conexion/local.ts`).
  - Solo pasa si la app se abre sin señal; si ya estaba abierta, el viaje sigue en pantalla.
  - **Arreglo:** correcto; hay que borrar el viaje guardado al terminar.

#### repartidor-7 · Con un viaje en curso, Pedidos dice «Sin entregas activas» e Inicio cuenta 0
- **Pasos:** 1. Independiente con un viaje aceptado: tocar Pedidos. 2. Entregarlo y volver a Inicio y a Pedidos.
- **Pasa:** Pedidos: «Sin entregas activas · Ponte en línea en Inicio.», estando conectado y con viaje. Después: «ENTREGAS HOY 0 · PROPINAS $0 · EFECTIVO $0 se entrega al negocio», mientras Ganancias dice «1 viaje · propinas $5».
- **Debía:** Listar el viaje y contar lo de hoy igual que Ganancias. Al independiente sin negocio, no hablarle de efectivo «del negocio».
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:646` (cuentas de hoy) y `:657` (Pedidos).
- **Arreglo propuesto:** Usar para las tres pantallas la misma cuenta que Ganancias.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Repetido: con viaje, «Sin entregas activas · Ponte en línea en Inicio.» Ya entregado, Inicio dice 0 y $0, y Ganancias «1 viaje · propinas $3». Inicio sí muestra el viaje mientras dura.
  - La cuenta del Super Admin sale de `lib/repartidor-admin.ts:56,164` (solo pedidos): LEÍDO.
  - **Arreglo:** sumar pedidos y viajes, para quien es fijo e independiente a la vez.

#### repartidor-8 · Se puede dar de alta como independiente «A pie» o en «Bici», contra el plan, y pide seguro y registro
- **Pasos:** 1. Empezar › Bici › Guardar. 2. Ver los pasos.
- **Pasa:** Acepta Bici y pide «Seguro del vehículo» y «Registro del vehículo … con el que repartes». Quien reparte en bici no los tiene. Subiendo cualquier papel que el equipo apruebe, queda activo «en bici».
- **Debía:** El plan recomienda «Solo con carro o moto en la apertura; bici y a pie, solo como fijo de un negocio, sin papeles».
- **Dónde:** `apps/web/app/repartidor/alta-bloques.ts` (bloquesVehiculo); `apps/web/lib/repartidor-papeles.ts:302` (acepta pie y bici); plan `docs/diseno/plan/repartidor-envios-mandao.md:652-653`.
- **Arreglo propuesto:** Quitar esas dos opciones del alta del independiente y mandar a «Unirme a un negocio con un código».
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Repetido con «A pie»: guarda el perfil y pide seguro y registro del vehículo.
  - **Hay papeles que se contradicen.** A favor: «Solo con carro o moto» es la recomendación del plan (`:651-653`) y BA la adoptó («las otras cuatro… siguen la recomendación del plan», DECISIONES 79). En contra: el fundador aprobó las pantallas el 9 dic (BI, DECISIONES 87), con «Tu vehículo» en la galería, y la ayuda anuncia «a pie, bici…» (`repartidor-documentos.md:72`).
  - **Arreglo:** sirve, quitándolo también en el servidor (`repartidor-papeles.ts:302`) y en la ayuda. Conviene que lo confirme el fundador.

#### repartidor-9 · La licencia pide «las dos caras», pero solo deja subir una foto
- **Pasos:** 1. Alta › Licencia. 2. Elegir una foto.
- **Pasa:** «Si es una licencia, las dos caras», con un solo archivo y el botón «Cambiar». Luego la pueden rechazar con «Falta una parte del documento. Sube las dos caras o todas las páginas.»
- **Debía:** Pedir frente y reverso, cada uno con su foto.
- **Dónde:** `apps/web/app/repartidor/alta-bloques.ts:22,137`.
- **Arreglo propuesto:** Dos espacios de foto en la licencia.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante, 2.ª etapa
  - Visto: pide «las dos caras» y el selector acepta un solo archivo (`multiple=false`). El equipo puede rechazarla por «Falta una parte del documento».
  - Hay salida: un PDF o una foto con las dos caras. Pocos lo harán en el teléfono.
  - **El arreglo es más grande de lo escrito:** la base guarda UN archivo por papel (`driver_documents.object_key`, y uno pendiente por tipo). Dos espacios en pantalla no bastan: hay que unir las fotos al subir o cambiar la tabla.

#### repartidor-10 · En efectivo, le dicen que entregue todo al negocio, su propina incluida
- **Pasos:** 1. Pedido en efectivo de $21.37 con $3 de propina. 2. Cobrar y entregar.
- **Pasa:** «Lo que cobras lo entregas al negocio al cerrar.» Inicio: «PROPINAS $3» y «EFECTIVO $21.37 se entrega al negocio». Panel: «EFECTIVO DE HOY · LO ENTREGAN AL CERRAR · Fito Reyes $21.37». Nadie dice qué pasa con sus $3.
- **Debía:** Decir cuánto entrega y cuánto es suyo, igual en la app y en el panel.
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:600,646`; `apps/web/lib/repartidor.ts:36,216`; `apps/web/app/panel/Entrega.tsx:142-144`.
- **Arreglo propuesto:** «Entregas $18.37 · tu propina $3», o «el negocio te devuelve $3», según decida el fundador.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante, hoy
  - Repetido con $26.08 y $4 de propina: «Lo que cobras lo entregas al negocio al cerrar.», Inicio «PROPINAS» y «EFECTIVO … se entrega al negocio», y el panel el total entero, sin nombrar la propina en esa línea.
  - **Sí hay decisión:** BA (2), DECISIONES 79: la propina del fijo sin banco va «al negocio, marcada como suya»; el plan `:195` dice lo mismo. Que lo entregue todo es lo decidido. Lo que falta es la marca.
  - **Arreglo que cumple BA sin preguntar:** «Entregas $26.08; $4 es tu propina: te la paga el negocio», y en el panel «$26.08 · $4 es propina de Saul». «Entregas $22.08 y te quedas $4» cambia BA: eso lo decide el fundador (BA no nombra el efectivo).

#### repartidor-11 · «Problema», a mitad de un viaje, abre «Algo no funciona en la app»
- **Pasos:** 1. En un viaje, tocar «Problema».
- **Pasa:** «Reportar un problema · Algo no funciona en la app: cuéntanos qué pasó.» No nombra el viaje ni ofrece accidente, paquete dañado o dirección mala, y la caja no trae el número del Mandao.
- **Debía:** Ayuda de ese viaje, con su número puesto y las opciones de la calle.
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:510`.
- **Arreglo propuesto:** Llevar a Ayuda con el viaje adjunto y una lista corta de motivos.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Repetido: abre `/soporte/reportar`, «Algo no funciona en la app», sin el número del Mandao.
  - Pesa más de lo escrito: con el código bloqueado, la propia pantalla le manda tocar «Problema» para que el equipo lo abra (`turno-bloques.ts`, «at_dropoff»), y el reporte sale sin decir qué viaje es.
  - En un pedido del negocio está bien: «Reportar un problema» trae motivos y le llega al negocio.

#### repartidor-12 · Hace la vuelta, la tarjeta no pasa y nadie se lo dice
- **Pasos:** 1. Nadie abre › Enviar mensaje › esperar 5 min › «Nadie recibe: llevarlo de vuelta». 2. La tarjeta de quien pidió rechaza. 3. «Devuelto».
- **Pasa:** «Ganaste $5.25 · Ya está en tu saldo de Ganancias.» La vuelta ($5.25) quedó rechazada y no hay ni una palabra de ella en esa pantalla ni en Ganancias. Al equipo sí le llega la alerta.
- **Debía:** «Tu vuelta ($5.25) está por confirmar: el equipo lo revisa.»
- **Dónde:** `apps/web/app/repartidor/turno-bloques.ts:232-240`; `apps/web/lib/mandao-barrido.ts` (retenerVuelta, solo alerta al equipo).
- **Arreglo propuesto:** Mostrar la vuelta como «Por confirmar» y avisar cuando se resuelva.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla, con tarjeta de rechazo puesta) · gravedad final: importante, 2.ª etapa
  - Repetido: «Ganaste $5.33 · Ya está en tu saldo de Ganancias.» La vuelta quedó `return|failed|533|card_declined`. Ni la pantalla, ni Ganancias, ni Movimientos, ni un aviso la nombran. Los $5.33 de la ida sí están.
  - Que no se pague sola es a propósito: una persona decide el ajuste (`repartidor-ganancias-y-pagos.md:80`, nota solo para el equipo). Que no se le diga al repartidor no está anotado.
  - **Arreglo:** funciona si no promete el pago: «Tu vuelta ($5.33) no se pudo cobrar: el equipo lo revisa». Hoy `miViaje` solo suma el libro; hay que darle también el cobro fallido.

#### repartidor-13 · Apaga todos los lugares y la app sigue «Buscando pedidos»
- **Pasos:** 1. Conectado como independiente, apagar «Pedidos independientes».
- **Pasa:** «Buscando pedidos · Te avisamos en cuanto llegue uno», con «RECIBIR PEDIDOS DE · 0/1». Entró un Mandao cerca y no le llegó.
- **Debía:** Decir «No recibes pedidos: prende un lugar», como ya hace estando desconectado.
- **Dónde:** `apps/web/app/repartidor/turno-bloques.ts:65`; `apps/web/app/repartidor/turno.ts:51-60`.
- **Arreglo propuesto:** Cambiar el título cuando no hay ningún lugar prendido.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante, 2.ª etapa; no afecta al fijo
  - Independiente: repetido, «Buscando pedidos» con «0/1», y un Mandao cerca se quedó buscando.
  - **El fijo NO tiene este fallo:** al apagar su único lugar pasa a «Desconectado» con «Prende al menos un lugar de donde recibir pedidos.» (VISTO, `i13-fijo.png`). Solo podría pasarle si además tiene perfil de independiente (LEÍDO).
  - **Arreglo:** correcto y chico: `bloquesTurno` ya calcula `hay`.

### Menores (2)

#### repartidor-14 · Sin señal, «Recogí» se puede tocar varias veces y la pantalla no avanza
- **Pasos:** 1. Sin señal, tocar «Recogí, voy en camino» dos veces.
- **Pasa:** «Sin señal: 2 pasos esperan enviarse.» El botón sigue ahí y el paso sigue en «AHORA»; hasta que vuelva la señal no se puede marcar «Llegué».
- **Debía:** Marcarlo como guardado y ofrecer el paso siguiente.
- **Dónde:** `apps/web/app/repartidor/Repartidor.tsx:236-240`.
- **Arreglo propuesto:** No repetir el mismo paso en la cola y pintar el avance.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: menor, hoy
  - Repetido con «Llegué»: dos toques, «2 pasos esperan enviarse», y un solo «llegó» en el servidor.
  - **Arreglo:** correcto.

#### repartidor-15 · Inicio manda a «Cuenta», pero la pestaña se llama «Perfil», y no dice que le rechazaron un papel
- **Pasos:** 1. Independiente a medio trámite, con la licencia rechazada: abrir la app.
- **Pasa:** «Todavía no recibes pedidos de ningún lugar. Entra a un negocio con un código o termina tu alta en Cuenta.» Las pestañas son Inicio, Pedidos, Ganancias y Perfil. El rechazo solo se ve en Perfil › Documentos; ahí el título aún dice «Estamos revisando tus papeles».
- **Debía:** «Tu licencia fue rechazada: súbela otra vez», con botón, en Inicio.
- **Dónde:** `apps/web/app/repartidor/turno-bloques.ts:69`; título en `alta-bloques.ts`.
- **Arreglo propuesto:** Decir en Inicio el paso que falta, con su botón.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: menor, 2.ª etapa
  - Repetido con la licencia rechazada: Inicio dice «termina tu alta en Cuenta» y no nombra el rechazo.
  - Matices: sí se le manda el aviso «Revisamos tu licencia de conducir». Y con un solo papel subido, Documentos sí lo dice arriba en rojo; el título «Estamos revisando tus papeles» sale cuando ya subió los tres (LEÍDO, rama «review» de `bloquesAlta`).
  - **Arreglo:** correcto; poner el rechazo también en esa rama.

## Repartidor: alcohol, casos raros, pagos y alta vista desde el equipo · 18 puntos

### Graves (2)

#### repartidor2-1 · Si el alcohol no se puede entregar, cobran la comida y a nadie le dicen que la entregue [1.ª, con alcohol encendido]
**Pasos** 1. Luis pide 2 cervezas y un flan ($33.91). 2. Raúl llega y anota que está ebrio (o que no tiene identificación). 3. Vuelve y el negocio marca que el alcohol volvió.
**Pasa** Al repartidor: «No se entrega. Vuelve a la tienda con el pedido». Al cliente: «el alcohol vuelve a la tienda. Lo demás de tu pedido sigue su curso». Cierre: devueltos $21.18, cobrados $12.73 (flan, envío, propina y servicio). El pedido queda «Entregado 6:18 PM» en el panel y «Entregado HECHO» en la app, con el flan devuelto a la tienda.
**Debía** Decir al repartidor que deje la comida y se lleve solo el alcohol, o no cobrar la comida si vuelve. DECISIONES CA (F2, `docs/DECISIONES.md:105`) cobra la comida porque se entrega.
**Dónde** `apps/web/app/repartidor/alcohol-bloques.ts` (nota de vuelta) · `apps/web/lib/alcohol-entrega.ts:170-198`
**Prueba** VISTO, dos veces (b4.cjs, b5.cjs) · h1-rep, h2-cliente, h5-panel-fin, h6-cliente-fin, h7-rep-fin
**Arreglo propuesto** Tras la revisión que no pasa: «Entrega la comida y llévate solo el alcohol», con su prueba de entrega. Si la comida tampoco se dejó, que el cierre lo pregunte y la devuelva.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: grave al encender el alcohol (hoy apagado)
  - **Repetido** con 3 cervezas y 4 flanes, $61.69, «No tiene identificación» (`c1.cjs`).
  - **Al repartidor, sobre la comida: nada.** «No entregues el alcohol» › botón «Volver a la tienda con el pedido» › «No se entrega. Vuelve a la tienda con el pedido: el negocio ya lo sabe.» Desaparecen «Entregado» y la prueba de entrega (`a7-vuelve.png`).
  - **Dinero:** devueltos $31.77 (cerveza $29.97 + impuesto $1.80); cobrados $29.92 (flan $18, impuesto $1.08, envío $3, propina $4, servicio $3.84).
  - **Cliente:** primero «el alcohol vuelve a la tienda. Lo demás de tu pedido sigue su curso» (falso); al cerrar, «DEVUELTO · te devolvemos $31.77. Se cobró lo demás». Nadie le dice que la comida no llega.
  - **Negocio:** aviso «lo trae de vuelta»; al cerrar, arriba «Entregado 6:41 PM», «devuelto en parte». Al repartidor, «Entregado HECHO».
  - **Lo que corrijo:** CA (`docs/DECISIONES.md:105`) no dice que se cobra «porque se entrega». Dice que se cobra. El plan da otra razón: «se cobran (no se recuperan)» y el repartidor «lo lleva al negocio» (`docs/diseno/plan/alcohol.md`, §4.4). La ayuda del repartidor también dice volver con el pedido. Cobrar está decidido; que la comida se entregue o vuelva no lo decidió nadie con claridad.
  - «Entregado» en un pedido devuelto ya está anotado (LAUNCH 2372).
  - **Arreglo:** sirve, pero hace falta primero la decisión del fundador, y luego cambiar pantalla, texto al cliente, cierre y ayuda a la vez. «Entregado» hoy exige la revisión en regla (`Repartidor.tsx:573`): entregar solo la comida pide un paso nuevo en el servidor.

#### repartidor2-2 · DoorDash cancela con la comida ya recogida y la app pide otro viaje para una comida que no está [DD]
**Pasos** 1. Negocio con «DoorDash si mi equipo no puede». 2. DoorDash acepta y recoge. 3. DoorDash cancela. 4. Pasa el barrido de cada minuto.
**Pasa** La entrega 3 queda «cancelada tras recoger» para que la resuelva el equipo, y el barrido crea la entrega 4 con otro costo de $9.75. El panel dice «Todavía no hay Dasher»; el cliente sigue viendo «En camino · Lo lleva DoorDash · Ya hay quien lo lleve». Ni al cliente ni a la dueña les llegó aviso.
**Debía** No pedir otro viaje solo. El código dice «lo resuelve el equipo, nunca solo» (`drive-despacho.ts`, rama `cancelled` con `recogido`).
**Dónde** `apps/web/lib/drive-despacho.ts`, `barridoDrive` paso 4: solo descarta las que canceló el negocio, no las canceladas después de recoger. `mandarDrive` (211-232) tampoco lo mira.
**Prueba** VISTO con el simulador, reloj del pedido adelantado, una vez, y confirmado en el código (dd3.cjs) · z-panel, z-cli
**Arreglo propuesto** Que el barrido y `mandarDrive` no manden nada solos si hay una entrega recogida o en soporte. Decir al cliente y al negocio qué pasó.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: grave al encender DoorDash (hoy apagado)
  - **Repetido** con $34.15 y todos los pasos en orden: aceptado › asignado › va al negocio › llegó › recogió › va al cliente › cancelado (`c6.cjs`). La entrega 1 pasa a soporte; en el siguiente barrido nace la 2, otros $9.75 + $3.50 de propina.
  - **¿Es posible de verdad?** Según nuestro código, sí: la base deja pasar a «cancelado» desde cualquier paso vivo (`0422`) y hay una rama escrita para eso. Según el plan, DoorDash da los motivos `failed_to_deliver` y `failed_to_return` (`doordash-drive.md:173`). Si la comida que se desecha termina «cancelled» o «delivered» sigue sin verificar (LAUNCH 2274): si es «cancelled», pasaría en cada comida que nadie recibe. El simulador acepta cualquier salto, así que no prueba lo que hace DoorDash.
  - **Qué ven:** hasta el barrido (1 min), el cliente lee «NO SE ENTREGÓ · DoorDash no pudo entregarlo. To'Latino lo está revisando» y el negocio «Cancelado por DoorDash». Eso le faltó al punto. Después vuelve a «En camino · Ya hay quien lo lleve» y «Todavía sin Dasher». Avisos: ninguno a nadie.
  - **¿Se cobra dos veces?** Al cliente no: un cobro de $34.15. DoorDash a To'Latino, sí: el libro queda con dos viajes, $26.50. Al negocio se le recobró uno ($13.25) al entregarse el segundo. El primero queda abierto; por código (`drive-dinero-calculo.ts`), si el equipo lo cierra como «perdido» o «culpa del cliente» se le cobra también al negocio, y «perdido» además devuelve todo al cliente. No hallé pantalla que haga ese cierre (`cerrarDriveStaff` no se llama desde ninguna).
  - **Qué lo frena:** el tope de 3 intentos por pedido, que el segundo viaje siga vivo, apagar DoorDash, o que el negocio cancele la entrega. Nada mira que ya se recogió.
  - **Otra forma, peor (VISTO):** si no se alcanza a leer «recogió» y la primera lectura ya es «va al cliente», `picked_up_at` queda vacío. Al cancelar, el código cree que fue antes de recoger: manda otro viaje en el acto, sin soporte, y da por devueltos los $13.25 de DoorDash.
  - **Arreglo:** correcto, con dos añadidos: frenar también `respaldoDrive` (pasa por `mandarDrive`) y contar como recogida todo paso desde «recogió» en adelante, no solo ese. El botón a mano del equipo debe seguir, avisando.

### Importantes (9)

#### repartidor2-3 · Tras una revisión que no pasa, si sale de la pantalla pierde «Volver a la tienda» [1.ª, con alcohol encendido]
**Pasos** 1. Anota una fecha de menor de edad. 2. Sale del pedido y vuelve a entrar.
**Pasa** Le pide la revisión otra vez. Si la repite: «Este pedido ya no admite otra revisión: el alcohol vuelve a la tienda…», sin botón. Queda con el viaje ocupado y el negocio no puede cerrarlo hasta 45 min después. Solo salió anotando «No tiene identificación», y a la dueña le llega ese motivo, que no es el cierto.
**Debía** Enseñar el resultado guardado y el botón de volver.
**Dónde** `apps/web/app/repartidor/Repartidor.tsx` (`rev.res` solo vive en memoria)
**Prueba** VISTO (b2.cjs con menor, b3.cjs) · e5-otra-menor, f1-nosepudo-alcohol
**Arreglo propuesto** Que el servidor mande el resultado de la revisión con el pedido y la pantalla arranque de ahí.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante al encender el alcohol
  - **Cierto:** al salir y volver pide la revisión otra vez y se pierde el botón. El negocio espera 45 min (visto en su panel).
  - **No es cierto que no haya salida:** si anota LO MISMO, el botón vuelve. Visto con «No tiene identificación» y con la misma fecha de menor. «Ya no admite otra revisión» sale solo si después de un «menor» intenta una que pasaría.
  - El motivo equivocado a la dueña solo llega si anota otra cosa: visto, menor de edad y luego «no tiene identificación».
  - **Arreglo:** correcto.

#### repartidor2-6 · Si el repartidor tiene un accidente en camino, el negocio no puede pasar el pedido a otro [1.ª]
**Pasos** 1. Fito recoge. 2. El negocio abre el pedido.
**Pasa** Solo hay «Devolver dinero», «Entregado» y «No se pudo entregar». El servidor sí acepta el cambio: al llamarlo directamente, a Fito se le borra el pedido con la comida en la mano, a Raúl le sale «Recogido HECHO» sin decir quién la tiene, y el mensaje que escribió Fito pasa a decir «Raul: No encuentro la dirección».
**Debía** Poder pasarlo en camino, diciendo a Raúl dónde está Fito, y que cada mensaje conserve su autor.
**Dónde** `apps/web/app/panel/Pedidos.tsx:313-322` («Cambiar» solo si no va en camino)
**Prueba** La falta del botón, VISTO; lo de después, VISTO llamando la acción sin botón (a2.cjs, a3.cjs) · c1-panel-tras-cambio, b11-fito-inicio, b12-raul
**Arreglo propuesto** «Pasar a otro repartidor» en camino, con el punto de encuentro y aviso a los dos. Hasta entonces, que el servidor lo rechace.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla; el cambio, llamando la acción) · gravedad final: importante, hoy
  - Repetido: con el accidente reportado, el panel solo da «Devolver dinero», «Entregado» y «No se pudo entregar». El aviso del accidente sí llega a la dueña y al equipo.
  - El servidor sí lo cambia: al nuevo le sale «Recogido HECHO», al anterior se le va, y el mensaje de Dario pasa a decir «Beto: No encuentro la dirección…».
  - **Salida de hoy:** entregarlo ella misma y marcar «Entregado».
  - **Arreglo:** el botón, bien. Rechazarlo en el servidor mientras tanto, solo para el que asigna a otro: quitar al repartidor en camino es a propósito (`lib/repartidor.ts:80-81`).

#### repartidor2-8 · Pide al cliente contestar en «el chat del pedido», que el primer día no existe [1.ª]
**Pasos** 1. El repartidor toca «No encuentro la dirección». 2. El cliente abre el pedido.
**Pasa** «No encuentro la dirección. ¿Me das una referencia en el chat del pedido?», y solo hay «Escribir al negocio» y «Llamar al negocio».
**Debía** Decir algo que el cliente pueda hacer.
**Dónde** `apps/web/lib/repartidor-ofertas.ts:190`
**Prueba** VISTO con `reparto.chat_cliente` apagado (b1.cjs)
**Arreglo propuesto** Con el chat apagado: «Escribe o llama a {negocio} y dale una referencia».
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, hoy
  - Repetido con el chat apagado, como sale de fábrica: el texto sale en el pedido y en el aviso, y solo hay «Escribir al negocio» y «Llamar al negocio».
  - El inglés dice «in the order», no «chat».
  - **Arreglo:** correcto. El texto debe depender de `reparto.chat_cliente` en la ciudad.

#### repartidor2-9 · Cierran un «Nadie abre» y no le dicen qué hacer con la comida [1.ª]
**Pasos** 1. Fito completa «Nadie abre». 2. El negocio lo cierra sin devolución.
**Pasa** «se canceló. Ya no tienes que llevarlo». Tiene la comida y nadie le dice si la devuelve. Ganancias marca 0 entregas aunque hizo el viaje.
**Debía** Decir qué hacer con la comida y contar el viaje si se le paga por entrega.
**Dónde** `apps/web/lib/repartidor.ts:400-405` (solo cuenta `done`)
**Prueba** VISTO con la llamada simulada y el reloj adelantado (c2.cjs) · j7-fito-tras-cierre, j9-gan. Que el primer día no se pueda completar ya está en LAUNCH 2473.
**Arreglo propuesto** «Nadie lo recibió. Devuélvelo a {negocio}», y contarlo como viaje hecho.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: importante, hoy
  - **Repetido** completo (llamada simulada, reloj atrasado): «El pedido #1102 se canceló. Ya no tienes que llevarlo.», 0 entregas.
  - **También el primer día:** con «No pudimos llevarlo», que es lo único que se puede cerrar hoy, le llega el mismo texto (VISTO).
  - **Lo que corrijo:** la ayuda sí lo dice («Llévalo de vuelta o haz lo que te diga el negocio», `docs/ayuda/repartidor.md`); la app no. La propina sí se le anota ($2.50); lo que falta es contar el viaje.
  - **Arreglo:** el texto, bien, y para los dos cierres. No fijar «devuélvelo»: que lo elija el negocio al cerrar. Contar el viaje pide decidir si el acordado por entrega se paga ahí.
  - **Dato para LAUNCH 2473:** la base no deja encender `reparto.llamada_oculta` en la primera etapa («es de la segunda etapa del reparto»), y esa línea cuenta con encenderlo para abrir.

#### repartidor2-10 · El chat del cliente enseña «puerta» y la hora de Londres [2.ª]
**Pasos** 1. El repartidor manda la frase «Estoy en la puerta, ¿me abres?». 2. El cliente abre el chat.
**Pasa** El mensaje sale como «puerta», a las 23:19 cuando son las 6:19 PM.
**Debía** La frase entera y la hora local.
**Dónde** `apps/web/lib/chat-cliente.ts:27-28` (solo conoce las frases del cliente; si no, pone la clave) · `apps/web/app/_llamada/ContactoRepartidor.tsx:12` (corta la hora UTC)
**Prueba** VISTO · j1-cli-chat
**Arreglo propuesto** Usar también las frases del repartidor y dar la hora de la ciudad.
- **Comprobado por otro ayudante:** CONFIRMADO (pantalla) · gravedad final: importante, 2.ª etapa
  - Repetido: el chat enseña «direccion · 23:44» y «puerta · 23:47» a las 6:47 PM. En la misma pantalla, arriba, la frase sale bien.
  - **Arreglo:** correcto; la hora, con la zona de la ciudad.

#### repartidor2-11 · Le avisan de una decisión adversa y la app dice «no hace falta que hagas nada» y «hasta el Invalid Date» [2.ª]
**Pasos** 1. Los antecedentes vuelven con algo por revisar. 2. El equipo manda el aviso previo. 3. La persona abre Documentos.
**Pasa** Arriba: «Estamos revisando tus papeles… Mientras tanto no hace falta que hagas nada». El paso 4: «Está en curso con el servicio de verificación». Dentro: «Tienes hasta el Invalid Date para disputarlo… Texto pendiente del abogado.»
**Debía** Decir desde la primera pantalla que hay un plazo para disputar, y su fecha.
**Dónde** `apps/web/app/repartidor/alta-bloques.ts:16` y `:208` (a una fecha con hora le añade otra) · `:30` (la decisión final también sale «EN REVISIÓN»; esto último, LEÍDO)
**Prueba** VISTO (p5e.cjs) · o5-ines-adversa, o5b-detalle
**Arreglo propuesto** Pasar solo el día a `fechaDia`, dar a estos dos estados su propio encabezado y quitar la nota del abogado antes de abrir.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: importante, 2.ª etapa
  - `espera` llega con hora y `fechaDia` le pega otra: corrí esa misma fórmula y da «Invalid Date». «Texto pendiente del abogado» está escrito en `alta-bloques.ts:208`. Los dos estados adversos dicen «EN REVISIÓN» también en `cuenta-bloques.ts:187`.
  - **Matiz:** el aviso le dice que revise su correo, donde van el informe y sus derechos.
  - **Arreglo:** correcto. Cortar el día en la zona de la ciudad, no los 10 primeros caracteres en UTC. El texto legal espera al abogado.

#### repartidor2-12 · El equipo no puede abrir la ficha de quien solicita ni rechazar la solicitud [2.ª]
**Pasos** 1. Inés manda su solicitud. 2. El equipo la busca en Super Admin › Repartidores.
**Pasa** No sale en la lista y su ficha da 404. Solo se ven sus papeles sueltos en Colas. Se puede rechazar un papel o decidir los antecedentes, no la solicitud entera: ante un fraude habría que rechazar papel por papel, y puede volver a subirlos.
**Debía** Una ficha con sus datos, papeles y cuenta, y «Rechazar la solicitud» con motivo y aviso.
**Dónde** `apps/web/lib/repartidor-admin.ts:43` y `:151` (ambas parten de `delivery_drivers`, que el solicitante no tiene; al activarse tampoco, LAUNCH 2266)
**Prueba** Lista y ficha, VISTO (p5b.cjs) · k3-admin-repartidores. Que no exista «rechazar la solicitud»: LEÍDO, y no sale en las pantallas vistas.
**Arreglo propuesto** Que lista y ficha partan también de `driver_profiles`, con esa acción.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: importante, 2.ª etapa
  - Lista y ficha parten de `delivery_drivers` (`repartidor-admin.ts:50` y `:155`), que el solicitante no tiene. No hallé ninguna acción para rechazar la solicitud entera.
  - Va con LAUNCH 2266, que ya bloquea la segunda etapa.
  - **Arreglo:** correcto.

#### repartidor2-13 · Un papel aprobado por error no se puede desaprobar [2.ª]
**Pasos** 1. El equipo aprueba la licencia. 2. Se da cuenta de que no era buena e intenta rechazarla.
**Pasa** Sale de la cola al aprobarla. Llamando a la acción directamente contesta «Eso ya cambió. Vuelve a abrirlo.». La base activa sola a la persona cuando completa lo demás.
**Debía** Poder retirar una aprobación con motivo y pedir el papel de nuevo.
**Dónde** `apps/web/lib/repartidor-papeles.ts:205` (`revisarDocumento`)
**Prueba** VISTO llamando la acción (p5d.cjs)
**Arreglo propuesto** «Retirar aprobación» en la ficha, con motivo, aviso y pausa.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: importante, 2.ª etapa
  - Lo impiden dos sitios: `repartidor-papeles.ts:217` y la base, que de «aprobado» solo deja pasar a vencido, reemplazado o purgado.
  - **Salida parcial:** sancionar a la persona desde su ficha, cuando la tenga.
  - **Arreglo:** correcto, pero necesita una migración, no solo el botón.

#### repartidor2-14 · El banco devuelve el pago, le dicen «Revisa tu cuenta» y la cuenta dice «Lista» [2.ª]
**Pasos** 1. Inés cobra ahora. 2. El banco lo devuelve por cuenta cerrada. 3. Toca «Revisar».
**Pasa** Ganancias: «Tu pago de $6.40 no llegó a tu banco. El dinero volvió a tu saldo. Revisa tu cuenta de pagos.» Cobros: «CUENTA Lista · BANCO •••• 6789 · PAGO DEL LUNES Activo · COBRAR AHORA Disponible», sin una palabra del fallo. Puede volver a cobrar a la misma cuenta cerrada. El aviso dice «lo mandamos otra vez», y la semana que falló no se vuelve a intentar: queda para el lunes siguiente.
**Debía** Decir en Cobros que ese banco devolvió el pago, por qué, y pedir otro.
**Dónde** `apps/web/app/repartidor/cuenta-bloques.ts:219` · `apps/web/lib/repartidor-dinero.ts:924` (`pagarSemana` salta a quien ya tiene pago de esa semana, fallido o no)
**Prueba** VISTO; el fallo se puso con `simResultadoPago` (m2.cjs) · v3-tras-fallo, v4-pagos
**Arreglo propuesto** Enseñar el fallo y su causa en Cobros, con «Cambiar mi banco» primero, y decir cuándo se reintenta.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: importante, 2.ª etapa
  - Cobros no recibe el pago fallido (`cuenta-bloques.ts:212-225`). El semanal se salta a quien ya tiene uno de esa semana, fallido o no, y la base lo repite. El aviso y la ayuda dicen «se manda otra vez», sin decir cuándo.
  - **Matiz:** «Cambiar mi banco o mi tarjeta» ya está en Cobros.
  - **Arreglo:** correcto.

### Menores (7)

#### repartidor2-4 · Pide comprobar que el nombre coincide, pero solo enseña «Luis V.» [1.ª, con alcohol encendido]
**Pasos** 1. Llega con un pedido con alcohol. 2. Abre la revisión.
**Pasa** «El nombre coincide con el pedido», y en toda la pantalla el cliente es «Luis V.».
**Debía** Dar el nombre completo en ese paso, o no pedir algo que no puede comprobar.
**Dónde** `apps/web/app/repartidor/alcohol-bloques.ts`
**Prueba** VISTO · d3-form
**Arreglo propuesto** Enseñar el apellido completo solo en la revisión y solo a quien lleva el pedido.
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: menor al encender el alcohol
  - **Cierto:** pide «El nombre coincide con el pedido» y solo enseña «Hugo S.».
  - **Es a propósito:** «El teléfono y el nombre completo de la otra persona no salen nunca: así se protege» (`docs/ayuda/repartidor-turno-y-ofertas.md:68`). Con nombre e inicial sí puede comparar algo.
  - **Arreglo:** el propuesto choca con esa regla; es decisión del fundador. Sin tocarla: «El nombre y la inicial coinciden: Hugo S.».

#### repartidor2-7 · El negocio puede ofrecer un pedido a quien ya lleva otro, y no se puede aceptar [1.ª]
**Pasos** 1. Fito lleva un viaje. 2. El negocio toca «Ofrecer».
**Pasa** La oferta le tapa Inicio 60 s. Al aceptar: «Ya llevas un viaje. Termínalo primero.», y la oferta sigue ahí. El negocio cree que está ofrecido. «Asignar» sí avisa al negocio.
**Debía** No ofrecérselo, o avisar al negocio como hace «Asignar».
**Dónde** `apps/web/lib/repartidor-ofertas.ts:29-64`
**Prueba** VISTO (a1.cjs, a2.cjs) · b1-oferta-con-viaje
**Arreglo propuesto** Dejar fuera a los ocupados y no contarlos en «Ofrecido a N».
- **Comprobado por otro ayudante:** CORREGIDO (pantalla) · gravedad final: menor, hoy
  - **Cierto:** con uno solo en línea y ocupado, «Ofrecido a 1 repartidor en línea»; al aceptar, «Ya llevas un viaje. Termínalo primero.» y la oferta sigue.
  - **Lo que faltaba:** el panel sí avisa antes: «Ciro Luna · en línea · 1 en curso». La oferta vence en 60 s y entonces se avisa al negocio (LEÍDO, `repartidor-ofertas.ts:181`); puede asignar a otro.
  - **Arreglo:** correcto, con `repartidor_ocupado`, la misma pregunta que ya usa «Asignar».

#### repartidor2-15 · Hasta tocar «Llegué» no avisa de que hay que pedir identificación [1.ª, con alcohol encendido]
**Pasos** 1. Abre un pedido con cerveza antes de llegar.
**Pasa** Solo se ve «2 × Cerveza 12 oz» en la lista. Al llegar salen a la vez la revisión, «Prueba de entrega» y un «Entregado» apagado.
**Debía** Avisarlo desde que lo acepta, como dice la ayuda.
**Dónde** `apps/web/app/repartidor/Repartidor.tsx:513-635`
**Prueba** VISTO
**Arreglo propuesto** Una nota arriba: «Lleva alcohol: pide identificación. Si no se puede entregar, vuelve a la tienda».
- **Comprobado por otro ayudante:** CONFIRMADO (código, y visto de paso) · gravedad final: menor al encender el alcohol
  - Antes de «Llegué» solo sale «3 × Cerveza 12 oz» (`Repartidor.tsx:574`). La ayuda dice que el detalle avisa.
  - **Arreglo:** correcto; quitar de la nota «vuelve a la tienda» hasta decidir el punto 1.

#### repartidor2-16 · Con la cuenta restringida, Ganancias dice «Conecta tu cuenta», que ya conectó [2.ª]
**Pasos** 1. Stripe pide un dato más. 2. Inés abre Ganancias.
**Pasa** «Conecta tu cuenta de pagos para cobrar. Conectar». Cobros sí lo dice bien: «Falta información · Terminar de conectar mi cuenta».
**Debía** «A tu cuenta de pagos le falta información.»
**Dónde** `apps/web/lib/repartidor-ganancias.ts:168`
**Prueba** VISTO CON DATOS PUESTOS: el estado se puso por SQL (m3.cjs) · w1-gan, w2-cobros
**Arreglo propuesto** Un texto propio para la cuenta restringida.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: menor, 2.ª etapa
  - La base contesta `sin_cuenta` a toda cuenta que no esté lista, también la restringida, y ese es el texto (`repartidor-ganancias.ts:168`).
  - **Arreglo:** correcto; basta con leer el estado de la cuenta.

#### repartidor2-17 · El pago del lunes no hace lo que dice su texto, y el aviso de fallo se queda [2.ª]
**Pasos** 1. Inés gana $7.40 hoy. 2. Corre el pago semanal.
**Pasa** El texto dice «lo disponible de la semana pasada», y paga todo el saldo, lo de hoy incluido. Además, con los $7.40 ya en camino sigue arriba «Tu pago de $6.40 no llegó… El dinero volvió a tu saldo», con saldo $0.
**Debía** Decir «todo lo disponible», y quitar el aviso cuando el dinero ya salió otra vez.
**Dónde** `apps/web/app/repartidor/cuenta-bloques.ts:44` · `apps/web/lib/repartidor-dinero.ts:924`
**Prueba** VISTO, forzando el pago en miércoles con la opción que usan las pruebas (m2.cjs) · v5-lunes
**Arreglo propuesto** Cambiar el texto y esconder el fallo si hay un pago posterior.
- **Comprobado por otro ayudante:** CONFIRMADO (código) · gravedad final: menor, 2.ª etapa
  - La base pone el monto con lo disponible en ese momento, a propósito (0278). El texto está en `cuenta-bloques.ts:59`, no en la 44, y lo repiten dos ayudas (`repartidor-ganancias-y-pagos.md:16`, `repartidor-independiente.md:52`).
  - El aviso de fallo se queda mientras el pago nuevo va en camino y se quita cuando llega al banco (`repartidor-ganancias.ts:57-59`).
  - **Arreglo:** correcto, con las dos ayudas.

#### repartidor2-18 · El cliente lee «Ya hay quien lo lleve» cuando todavía no hay nadie [DD]
**Pasos** 1. DoorDash acepta el viaje sin asignar persona. 2. Cliente y negocio abren el pedido.
**Pasa** Al cliente: «Ya hay quien lo lleve». Al negocio, a la vez: «Todavía no hay Dasher».
**Debía** «DoorDash está buscando a alguien.»
**Dónde** `apps/web/app/(app)/pedido/[num]/Pedido.tsx:180`
**Prueba** VISTO (dd2.cjs) · y2-cli, y2-panel
**Arreglo propuesto** Dejar esa frase para cuando haya una persona asignada.
- **Comprobado por otro ayudante:** CONFIRMADO (código, y visto de paso) · gravedad final: menor al encender DoorDash
  - `Pedido.tsx:180` lo dice siempre que no haya nombre de Dasher. Visto a la vez que «Todavía sin Dasher» en el panel.
  - **Arreglo:** correcto.

#### repartidor2-19 · El alta sigue sin marca, modelo, color ni placa [2.ª]
**Pasos** 1. En «Tu vehículo», poner solo el nombre y «Auto».
**Pasa** El botón «Guardar y seguir» solo pide nombre y vehículo, y el servidor guarda la placa vacía. El equipo tiene un motivo «El nombre o el vehículo no coinciden con tu cuenta», y no tendría con qué comparar.
**Debía** Pedir al menos la placa, la marca y el modelo si es de motor.
**Dónde** `apps/web/app/repartidor/alta-bloques.ts:118` · `apps/web/lib/repartidor-papeles.ts:296-320`
**Prueba** LEÍDO
**Arreglo propuesto** Hacerlos obligatorios en la pantalla y en el servidor para auto, moto y camioneta.
- **Comprobado por otro ayudante:** CORREGIDO (código) · gravedad final: menor, 2.ª etapa
  - **Título equivocado:** los campos de marca, modelo, color y placa SÍ están en el alta; lo que falta es exigirlos (`alta-bloques.ts:118`; el servidor guarda vacío).
  - **Arreglo:** correcto. Los perfiles ya creados quedarían incompletos: pedirlos al volver a entrar.

## Lo que está bien
- **Negocios:** el aviso abre el pedido exacto; sin señal no se guarda nada a medias y se dice; delivery con tarjeta y con efectivo hasta «Entregado»; agotado, cerrar y reabrir; seis tipos de empleado contra 11 acciones, y todo lo ajeno se negó en el servidor.
- **Puerta:** los veredictos con y sin señal; el mismo boleto en dos teléfonos sin señal cuenta una vez y deja incidencia; quitar a un portero cierra su pantalla en medio segundo; las cifras cuadran entre la app, el panel y el Super Admin.
- **Repartidor:** el libro, Ganancias y el Super Admin cuadran al centavo; el Mandao entero; un pago que falla devuelve el dinero completo; no se activa a nadie sin papeles, cuenta y antecedentes.

## Sin probar
- Teléfonos reales: cámara, poca luz, avisos que suenan, ubicación con la app cerrada, teclado del iPhone, botón atrás de Android.
- **Negocios:** «Otra hora», pasar una cita, «No llegó» y depósitos; horario semanal; eventos por dentro como empleado; el aviso de pedido nuevo a un empleado.
- **Puerta:** RSVP, lista de la noche, dos puertas a la vez con señal, «Cerrar mi puerta», entregas de mesa.
- **Repartidor:** el pago del lunes en su día, la decisión adversa final, dos independientes por un mismo viaje, DoorDash hasta el final.

## Para anotar en LAUNCH (lo hace su dueño)
- Probar en un iPhone real, antes de enviar Repartidor: foto de entrega, foto de un papel y fecha de vencimiento.
- Antes de enviar Puerta a revisión: evento abierto y QR de muestra para el revisor.
- Los avisos a empleados (equipo-2) se cierran junto con las partes del panel (LAUNCH 2279), no después.
