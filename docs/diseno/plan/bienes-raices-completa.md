# Bienes Raíces, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GT).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`.
Las letras sueltas (CZ, DE, DG, DH, DI) son decisiones de `docs/DECISIONES.md`. HUD es el departamento federal de vivienda; FTC, la comisión federal de comercio.

## En corto

- Bienes Raíces tiene 45 subcategorías en 8 familias y 315 servicios sugeridos, aprobados y **sin cargar** (ninguno tiene todavía su forma de cobro). Publicar una propiedad, verla con «Para mudarte», pedir visita, confirmar, reseña y ayuda están hechos en el código.
- Lo peor de hoy: lo que el dueño elige al darse de alta **no crea ninguna propiedad**; quien pide precalificación u oferta espera una llamada que el negocio **no puede hacer**; los anuncios no caducan; y «Buscar casa» mezcla apartamentos con cocinas por hora.
- **La ley de vivienda justa manda sobre el diseño:** ni un texto, ni un filtro, ni una alerta, ni El Compa pueden escoger o descartar a alguien por quién es. Va en el segundo mandato, antes de crecer.
- Lo que falta frente a Zillow: mapa, búsquedas guardadas con aviso, comparar, casa abierta, solicitud de renta.
- La app **no cobra** renta, depósito ni solicitud, y así sigue. Se termina en diez mandatos, en serie.

## 1. Lo que está mal hoy (va primero)

### Dinero y cuentas
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | La cuota estimada de una casa usa 6.75 % a 30 años y 2.5 % al año de impuesto y seguro, **igual en todo el país y sin decirle al cliente la tasa ni el plazo** [C] **[visto]** | `lib/inmuebles.ts:39-46`; `lib/inmuebles-comun.ts:100` |
| D2 | No suma el seguro hipotecario (con enganche menor del 20 %) ni la cuota de la asociación de vecinos: **sale baja** [C] | `lib/inmuebles.ts:42-46` |
| D3 | Una casa móvil y un edificio usan el mismo préstamo que una casa [L] | `lib/inmuebles-comun.ts:44` |
| D4 | Si cambia la tasa, las cuotas guardadas no se rehacen [L] | `barrerInm`, final de `lib/inmuebles.ts` |
| D5 | El tope del depósito (2 meses) y el de la solicitud ($100) son fijos para todos los estados, y también para locales y bodegas [C]. Choca con DG | `lib/inmuebles.ts:152-153` |
| D6 | «Para mudarte» admite un solo «otro pago»: no caben último mes y depósito de mascota, y aun así dice «Nada fuera de lo publicado» [L] | `lib/inmuebles.ts:154-159`; `app/(app)/n/[id]/Inmueble.tsx:149` |
| D7 | Bajar la renta desde la herramienta no vuelve a revisar el «otro pago» [L] | `lib/inmuebles.ts:334-337` |
| D8 | Un servicio en $0 sale «Gratis · sin compromiso», aunque el inspector solo quiso decir «se cotiza» [L]. Choca con CZ | `Inmueble.tsx:55,83` |
| D9 | **«Buscar casa» en renta mezcla** apartamentos, locales, parqueos, cocina por hora y salón por fecha, todos «/mes» y del más barato al más caro: la cocina de $25 la hora sale primera [C] **[visto]** | `lib/inventario-buscar.ts:18-24`; `app/(app)/buscar/inventario/Inventario.tsx:36` |
| D10 | Buscar enseña propiedades que su dueño quitó de la venta; la ficha no [C] **corregido: baja de gravedad.** Buscar no mira «a la venta» y la ficha sí, pero el botón que lo apaga excluye rentas y ventas (`app/panel/acciones-servicios.ts:174`): no se encontró cómo llegar ahí desde una pantalla. Aun así se igualan las dos consultas | `lib/inventario-buscar.ts:21` |
| D11 | Apagar «mascotas» o «sin seguro social» en la herramienta borra lo puesto en cada vivienda, sin poder volver [L] **[visto]** | `lib/inmuebles.ts:310-315` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **El alta pide propiedades con precio y no crea ninguna** [C] **[visto]** | `app/(app)/publica/acciones.ts:199-200`; `lib/inmuebles.ts:203-214` |
| S2 | **Precalificación y oferta:** al cliente, «te llaman al teléfono de tu cuenta»; al negocio, «llamas al teléfono de su cuenta»; pero el panel no trae ese teléfono y el negocio no puede empezar un chat [C] **[visto]** | `app/(app)/n/[id]/ver/Visita.tsx:126`; `app/panel/Visitas.tsx:97`; `lib/visitas-inm.ts:617-622` |
| S3 | **Los anuncios no caducan.** Una renta de hace un año sigue «Disponible» [L] | `lib/inmuebles.ts:254`; `barrerInm` |
| S4 | Con un negocio de plan gratis la hoja no se abre: el cliente no ve todas las fotos ni los datos, y el desglose le sale solo al ir a pedir la visita [C] **[visto]** | `Inmueble.tsx:37,94`; `Visita.tsx:82` |
| S5 | Inspección, avalúo y título no se pueden pedir: «Pedir cotización» solo llama [L] | `lib/visitas-inm.ts:109,115` |
| S6 | La oferta por tu casa solo pide día y hora: ni dirección, ni tipo, ni estado, ni fotos [C] **[visto]** | `lib/visitas-inm-comun.ts:14-24` |
| S7 | Si el negocio compra en efectivo, **todos** sus servicios piden «oferta» [L] | `lib/visitas-inm.ts:114` |
| S8 | Una casa en venta se guarda sin horas de visita y «Pedir visita» acaba en «llama al lugar» [L] **[visto]** | `lib/inmuebles.ts:184`; `Visita.tsx:114-119` |
| S9 | Una visita confirmada no se puede mover, de ningún lado [C] **[visto]** | `lib/visitas-cambio.ts:32` |
| S10 | El negocio marca «No vino» al cliente; si el que falta es el agente, queda solo la Ayuda [L] | `lib/visitas-inm.ts:428-439` |
| S11 | De la propiedad 21 en adelante, Buscar las enseña y la ficha no [L] | `lib/inmuebles-publico.ts:36,60` |

### Vivienda justa, lo que falta
- La revisión de palabras prohibidas cubre hoy el texto de la propiedad, y no todavía los servicios, la página ni las respuestas [C] (`lib/inmuebles.ts:186` es su único uso).
- El negocio cancela una visita con un motivo escrito a mano, que llega a la persona sin esa revisión [C] (`lib/visitas-inm.ts:400-403`).

### Promesas que nadie cumple
- **[visto]** «Mayores de 62: To'Latino lo revisa antes de que salga»: **sale antes** [C] (`app/panel/Inmuebles.tsx:115`; `lib/inventario-buscar.ts:21` no lo mira).
- **[visto]** «Tu página dice la dirección»: nunca la dice, y así debe ser; lo que está mal es la frase [C] (`app/panel/Inmuebles.tsx:170`; `lib/inmuebles-publico.ts:16-18`).
- **[visto]** «Licencia de agente de Pennsylvania. La revisamos antes del sello», ya marcada en sí: no abre ninguna revisión [C] (`lib/onb/datos.ts:379`).
- **[visto]** «Aceptan ITIN, pasaporte o carta del trabajo»: lo dice la página cuando el dueño solo marcó «sin seguro social» [C] (`lib/inmuebles-publico.ts:101`).
- «Es gratis», «No preguntan tu estatus», en todo negocio de derechos: texto fijo que nadie confirmó [C] (`lib/inmuebles-publico.ts:123-125`).
- «El negocio ya tiene tu teléfono por la visita» (`docs/ayuda/privacidad-de-tus-datos-en-visitas.md:40`): no lo ve (S2) [L].
- Una visita que nadie marcó pasa a «hecha» a las 24 horas y pide reseña, sin saber si ocurrió [L] (`lib/visitas-inm.ts:539-544`).

**Textos de un solo estado [C]:** la orden de la corte para sacar a un inquilino «en Pennsylvania», la ayuda para el enganche «en Pennsylvania», los costos de cierre «de 3 a 5 %» y la licencia del alta (`lib/inmuebles-publico.ts:112,119,124`; `lib/onb/datos.ts:379`). Las licencias de agente y de avalúo que se reconocen son las de allá, y algunos servicios sugeridos nombran programas de Pensilvania (PHFA): pasan a dato por estado antes de cargarse.

**Lo que está bien y no se toca:** la dirección exacta llega solo al confirmar; el precio se copia al pedir; al rentarse o venderse se cancelan las visitas y se avisa; «me cobraron por ver» pausa el anuncio; los sellos salen solo con licencia revisada; nunca se piden seguro social, ingresos ni crédito.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **El alta le pone al agente cinco propiedades inventadas, ya marcadas,** con calle y precio («Apartamento 2 recámaras · N Wyoming St», $1,100), y no guarda ninguna. Al construir S1 se quitan las de fábrica: si no, se publicarían casas que no existen. Va en **Br-5**, con S1.
- D9: una cocina creada a «$25/hora» sale en Buscar casa **la primera y como «$25/mes»**; bodegas y parqueos salen antes que los apartamentos.
- D11: de cinco viviendas, dos aceptaban mascotas; tras prender y apagar «Aceptas mascotas» no la acepta ninguna, y no hay cómo volver.
- S2: ni pendiente ni confirmada enseña el panel el teléfono; el único botón que queda es «Cancelar». Al confirmar una **llamada**, el aviso dice «le llegó el aviso con la dirección».
- S8: una casa en venta se guarda sin horas y dice «Guardado · ya se ve en tu página»; al cliente le sale «Llama al lugar». Las de ejemplo sí tienen horas.
- Un solo toque en «Rentada», sin confirmar, cancela las visitas, también las confirmadas. Pide confirmación en **Br-3**.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría | enlace a Buscar casa | | las 8 familias |
| Buscar | renta o venta, recámaras, precio máximo | todo mezclado (D9) | tipo, baños, mascotas, voucher, fecha, **mapa**, orden, guardar y avisar |
| Ficha de la propiedad | fotos, para mudarte, cuota, papeles, aviso de estafa | no en plan gratis (S4) | tour o video, plano, casa abierta, edificio con varias unidades, «publicado hace…», historial de precio |
| Cuota | un número | sin explicar | mover enganche, tasa y plazo, con todo lo que suma |
| Pedir visita | día y hora | venta sin horas | moverla, por video, casa abierta |
| Precalificación y oferta | hora de llamada | nadie puede llamar (S2) | datos de la casa y oferta por escrito que vence |
| Solicitud de renta | | | (decisión 1) |
| Mi búsqueda | visitas en Mi cuenta | | casas guardadas, comparar, búsquedas con aviso |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas | no crea nada (S1) | primera propiedad de verdad, licencia por estado |
| Propiedades | 23 tipos, 8 fotos, precio, horas | mismos campos para un terreno y un apartamento | campos por tipo; edificio y unidades; copiar anuncio; renovar |
| Visitas | por responder y hechas | | agenda por propiedad, con horas y resultado |
| Hoy | visitas por responder | sin teléfono | llamar desde la app, sonido y refresco |
| Agente | | | su perfil, su licencia y sus propiedades |

### Super Admin
Existe: 360 con ocultar y confirmar 62+, cola y lista de vivienda justa, analítica. Falta: topes por estado, licencia por estado, anuncios repetidos, anuncios sin renovar, tasa de referencia con fecha y fuente, interruptor de renta con depósito (DI).

**No recorrido, y se prueba en su mandato:** D2 a D8, S3, S5, S7, S10, S11, el agente con licencia revisada y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Zillow** | Búsqueda guardada con aviso de lo nuevo y de baja de precio ([buscar](https://zillowgroup.com/news/how-to-search-zillow)); visita en persona o por video ([visitas](https://www.zillow.com/rent/apartment-tour/)) | Br-4, Br-3 |
| **Redfin** | Aviso a los minutos de salir algo que encaja con lo que guardaste, y cuando baja el precio o hay casa abierta en una favorita ([casas abiertas](https://support.redfin.com/hc/en-us/articles/360001432252-Open-House-Schedule), [pedir visita](https://support.redfin.com/hc/en-us/articles/360001432232-Scheduling-a-Tour)) | Br-4, Br-7 |
| **Apartments.com** | Guardar la búsqueda desde los resultados ([cómo](https://renterhelp.apartments.com/article/752-how-can-i-maximize-the-search-on-apartments-com)); una solicitud para hasta 10 casas en 30 días ([guía](https://www.apartments.com/blog/the-most-important-aspects-of-your-apartment-search)) | Br-4, Br-8 |
| **Zillow, solicitud** | Una sola solicitud que sirve para varias casas durante 30 días ([cómo](https://www.zillow.com/rental-manager/rental-applications-faq)). El reporte de crédito, no | Br-8 |
| **Meta, lo que no se copia** | Tuvo que cambiar cómo enseñaba anuncios de vivienda por acuerdo con el gobierno ([resumen](https://advertisinglaw.fkks.com/post/102i5b5/meta-reaches-settlement-regarding-housing-ads)) | Br-2: aquí nadie elige a quién se le enseña una casa |
| **La FTC, sobre estafas** | Casi 65,000 reportes de estafas de renta y $65 millones perdidos desde 2020 ([datos](https://ftc.gov/news-events/data-visualizations/data-spotlight/2025/12/rental-scams-hit-home-65-million-reported-losses)) | Br-6 |

Son páginas leídas por el buscador, no abiertas enteras; la cifra de la FTC se vuelve a mirar en su página antes de usarla en un texto. Lo que seguirá faltando frente a ellas: todas las casas del país, el valor estimado de tu casa, recorrido en 3D propio, reporte de crédito y pago de la renta. Lo que tendremos y ellas no: el costo **completo** para
mudarte, en español, si aceptan ITIN o voucher dicho por el dueño, y nadie cobra por ver.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Piden dinero antes de ver | «Me cobraron por ver» pausa el anuncio al momento, como hoy; quien ya tenía visita recibe aviso |
| La casa no existe o no es de quien la anuncia | la foto o dirección repetida frena el anuncio hasta revisarlo; se avisa a todos los que pidieron visita |
| Ya se rentó y sigue publicada | se renueva cada 30 días la renta y cada 60 la venta; sin renovar, se esconde sola. «Ya no está» del cliente lo pregunta al dueño |
| El agente no llegó | «No llegó» desde los 15 minutos: abre nueva hora sin esperar respuesta; tres en 30 días, caso |
| Cambió el precio después de la visita | manda la copia de lo que vio; Ayuda |
| Dos personas quieren la misma | el dueño decide con los criterios que publicó antes; la app enseña la fecha de cada solicitud. Donde la ley manda respetar el orden de llegada (dato por estado o ciudad), manda el orden |
| Lo rechazaron | el dueño elige un motivo cerrado (ya se rentó, no cumple un criterio publicado y cuál). Si el dueño usó un reporte, debe decírselo ([FTC](https://ftc.gov/business-guidance/resources/using-consumer-reports-what-landlords-need-know)); la pantalla explica qué puede pedir |
| Cree que lo discriminaron | botón propio, siempre a la vista: qué es, cómo reportarlo al gobierno (HUD) y a To'Latino. No se avisa al negocio quién reportó |
| Piden más depósito que el del anuncio | «Pidieron más»: pausa, como hoy |
| La oferta por la casa vence | tiene fecha; después no compromete a nadie |
| Dicen «ya se rentó» y no es verdad | elegirlo marca la casa como rentada para todos. Si vuelve a publicarse antes de 30 días, va a revisión |
| El negocio se va | se quitan los anuncios; lo pedido sin contestar se cancela y se avisa; la visita ya confirmada se cumple (DE). Si es por fraude, se cancela todo |

## 5. Las reglas que se fijan antes de construir

### Vivienda justa (manda sobre todo lo demás)
1. **Ningún texto** prefiere ni excluye por raza, color, religión, origen, sexo, discapacidad, hijos o familia, ni por lo que añada cada estado (edad, estado civil, de dónde viene el ingreso, orientación, estatus). La lista de cada estado es un dato. «Acepta voucher», «se habla español» y «sin escalones» sí.
2. **Se revisa todo lo que el negocio escribe:** propiedad, servicios, texto de su página, respuestas fijas, ofertas, publicaciones, respuestas a reseñas y los anuncios de cuartos en Comunidad; también los 315 sugeridos antes de cargarlos; en los dos idiomas. Además de la frase exacta, variantes; lo dudoso va a la cola, no se bloquea a ciegas. Una frase nueva **vuelve a revisar lo ya publicado**.
3. **La app no escoge por ti.** No hay filtro por «ambiente», «seguridad» o «tipo de gente», ni datos de quién vive en una zona. Los avisos salen de lo que tú guardaste, nunca de tu idioma, tu nombre, tu país o tus grupos. **El dueño no elige a quién se le enseña** ni se promociona una casa por público. El Compa no opina de barrios.
4. **Al negocio no se le dice** nada de quien pide visita salvo nombre de pila y teléfono si lo autoriza. No se le ofrece rechazar **ni cancelar** con motivo libre: solo «ya se rentó» (y se marca rentada para todos), «otra hora» o «no puedo ese día». La nota
   libre del cliente se quita en Bienes Raíces: ahí caben hijos, país o voucher. Un negocio que repite «no puedo», deja vencer solicitudes o marca «No vino» muy por encima de lo normal va a revisión.
5. **Voucher:** la regla cambia por estado, condado o ciudad ([lista](https://prrac.org/appendixb/)). Donde está prohibido rechazarlo, todas las casas lo aceptan: no hay «no», ni marca, ni filtro que esconda a las demás. Donde no hay regla cargada, no se publica un «no». El filtro de **mascotas** aclara que un animal de servicio o de
   apoyo no es una mascota, y nunca se cobra por él en «Para mudarte».
6. La única excepción es la vivienda para mayores (62 o más; la de 55, con el abogado), **revisada antes de salir**. Rentar un cuarto en tu propia casa **no** permite un anuncio que excluya: la excepción federal no cubre los anuncios ([resumen](https://jdsupra.com/legalnews/what-is-the-mrs-murphy-exception-to-the-27419)). Compartir casa solo con
   personas del mismo sexo, apagado hasta el abogado.
7. Existe guía de HUD de 2024 sobre anuncios de vivienda en plataformas ([copia](https://www.naacpldf.org/wp-content/uploads/FHEO_Guidance_on_Advertising_through_Digital_Platforms-4-29-24.pdf)); si sigue vigente en 2026 no lo confirmamos: al abogado (A-30). La app la cumple igual.

### Por estado, siempre dato (DG)
Tope del depósito y de la solicitud (hay estados que la limitan a su costo o la prohíben: [resumen](https://www.nclc.org/wp-content/uploads/2025/05/202511_What-States-Can-Do_Tenant-Screening.pdf), fuente secundaria), desalojo, voucher, licencias y registro, y vivienda para mayores. Sin regla cargada: se publica la vivienda con su
depósito tal como lo pone el dueño, se dice «revisa el tope de tu estado», y no hay solicitud ni cuota de solicitud en la app. El tope nunca se aplica a locales ni bodegas.

### Licencias (rige DH)
El reparto de DH dejó a Bienes Raíces con 32 servicios de abogado y **ninguno de permiso**: los de agente, hipoteca, título y avalúo saldrían sin comprobar. Este plan los pasa a «permiso» (decisiones 2 y 3). **Condición: esos servicios no se cargan antes de que Br-2 tenga su permiso puesto.**

| Quién | Regla |
|---|---|
| Agentes y corredores (01 a 04) y quien vende o renta casas ajenas | sin licencia verificada en su estado no publican (decisión 2) |
| Dueño que renta o vende lo suyo | publica, dice que es suyo y lo confirma (Br-6) |
| Hipotecas (22 a 24) | número federal del registro de prestamistas (NMLS) verificado; sin él, no salen |
| Título y avalúo | licencia verificada; inspección, donde su estado la pida |
| Derechos del inquilino, desalojo, ejecución y compra en efectivo (30, 31, 33, 34), y contratos de renta y de opción a compra | **apagados hasta el abogado** |

### Dinero
La app no toca renta, depósito, solicitud ni enganche. Lo único que se cobra en ella son servicios con precio (foto, ambientación, limpieza de salida) con la pieza de Citas, y espacios por hora con la de canchas (De-3), con su comisión de siempre. La **cuota estimada** enseña siempre tasa, plazo, enganche y qué suma; el cliente la
mueve; la tasa de referencia lleva fecha y fuente y caduca: vencida, no hay cuota. Publicidad de crédito: al abogado (A-33). Nunca sale en tarjetas ni en Buscar.

### Personas y datos
- El teléfono del cliente se comparte solo cuando pide que lo llamen, para **esa** solicitud, y se tapa al cerrarla. Mejor aún: llamada por la app, sin enseñar el número.
- La oferta por tu casa lleva tu dirección: la ven solo quienes tú eliges, y se borra a los 30 días de vencer, o a los 30 de pedirla si nadie contesta.
- La solicitud de renta (si se aprueba) no pide seguro social, número de ITIN, estatus, ingresos exactos, hijos, estado civil ni documentos. La persona la guarda y la manda **casa por casa**; en cada una ve quién la abrió y la retira cuando quiera; se borra a los 60 días. Tampoco pide de dónde viene el ingreso. El dueño publica **antes** sus criterios, iguales para todos; sin criterios no hay solicitud.
- **Con un reporte de discriminación abierto no se borra nada de esa operación** hasta cerrarlo; el plazo general de guarda lo dice el abogado.
- No se construye una lista de «interesados» con notas del dueño sobre las personas: es donde nace la selección por quién eres.
- Búsquedas guardadas y casas vistas son privadas, entran en exportar y borrar, y no se venden ni se usan para anuncios.

### Gratis y Pro
Todo anuncio, gratis o Pro, abre su hoja entera con el desglose y el aviso contra estafas. Gratis: 5 propiedades y 10 solicitudes al mes, como hoy. Pro: sin tope, edificio con unidades, agenda por propiedad. **Pagar no sube una casa en Buscar.**

## 6. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **Br-1** | Cuentas y promesas | D1 a D8, D10, D11; la cuota que se mueve y se explica; cada promesa se cumple o se quita; «gratis» solo si lo marca | 6 a 7 | 14 |
| **Br-2** | Vivienda justa y estados | las siete reglas, con motivos cerrados y todas las puertas de texto; el permiso de agente, hipoteca, título y avalúo; topes, voucher, desalojo y mayores como dato; botón «creo que me discriminaron»; revisar lo ya publicado; señales de rechazo repetido | 8 a 10 | 20 |
| **Br-3** | Salidas | S2 a S4, S7 a S11: llamar desde la app, caducar y renovar, mover la visita, «no llegó», por video, agenda por propiedad; sonido y refresco. **Pieza común** con Venta de Autos | 7 a 9 | 18 |
| **Br-4** | Buscar de verdad | D9; mapa por zona (nunca la dirección), filtros, guardar, comparar, búsquedas con aviso y baja de precio. **Pieza común** con Venta de Autos | 9 a 11 | 22 |
| **Br-5** | Alta, catálogo y licencias | S1; los 315 con su forma, familias y botón; licencia por estado que **sí** bloquea; perfil del agente; lo del abogado, apagado | 8 a 10 | 20 |
| **Br-6** | Contra la estafa | «es mía» o «la represento», foto y dirección repetidas, precio muy por debajo de su zona, avisos a quien ya preguntó | 5 a 6 | 12 |
| **Br-7** | El anuncio completo | campos por tipo (terreno, casa móvil, local, edificio con unidades, cuarto), tour o video, plano, casa abierta, historial de precio, copiar anuncio | 7 a 9 | 18 |
| **Br-8** | Solicitud de renta | criterios publicados antes, corta, sin datos delicados, guardada y mandada casa por casa, motivos cerrados, con quién la abrió; por estado | 6 a 8 | 15 |
| **Br-9** | Oferta y servicios | S5, S6: oferta por tu casa con sus datos y por escrito (**apagada**, familia 33); inspección, avalúo, foto y título con cita; cocina y salón por hora con De-3; conectar el interruptor de renta con depósito, que hace País | 7 a 9 | 18 |
| **Br-10** | Cierre | alta de punta a punta, triángulo, ayuda ES/EN, comparación final, las 8 familias, capturas en teléfono y computadora | 6 a 7 | 14 |

**Total: 69 a 86 horas y cerca del 171 % de los tokens de una semana.** El porcentaje es una estimación. Sin solicitud de renta (decisión 1): 63 a 78 horas y 156 %.

**Comprobaciones que son una prueba cada una:** (1) una frase prohibida no entra por ninguna puerta, en ninguno de los dos idiomas; (2) una casa de mayores no sale sin revisar; (3) la dirección no sale en ficha, mapa, buscar ni respuesta de la app; (4) dos avisos de la misma casa no salen dos veces; (5) la que caducó no recibe visitas; (6) sin licencia
verificada no se publica lo que la pide; (7) el teléfono compartido se cierra con la solicitud; (8) otro negocio no abre una solicitud; (9) el orden de Buscar es el mismo para dos personas distintas con los mismos filtros; (10) «ya se rentó» quita la casa para todos; (11) donde el voucher es obligatorio, ningún filtro esconde una casa por eso; (12) un reporte abierto detiene el borrado.

**Depende de:** De-3 para los espacios por hora; las llamadas de verdad, cuando estén las cuentas; migraciones de Inventario (0660 a 0689).

## 7. Pendiente de antes, y dónde entra
Lista y pie de vivienda justa, protocolo de la cola (A-30, A-31) → el texto, el abogado; el motor, Br-2 · depósito y solicitud por estado (A-32) → Br-2 · cuota estimada (A-33) → Br-1 · sellos de licencia (A-34) → Br-5 · interruptor de renta con depósito (LAUNCH 2423) → lo hace País; se conecta en Br-9, **bloquea abrir** ·
subcategorías de abogado apagables enteras (LAUNCH 2449) → antes de Br-5 · la pausa de «Posible estafa» se queda como está (DA-07); Br-6 le añade avisar a quien ya tenía visita.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** ejecución hipotecaria, todo gratis cuando se encienda · compraventa a plazos con el dueño, no · ceder contratos, no · se cambia la ayuda de renta de emergencia por orientación hacia programas vivos · escritura entre familiares, no se agrega · grupos
de inversión (45), solo directorio y sin prometer ganancia. **Renta por noche (18):** solo contacto; no competimos con Airbnb al abrir.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Solicitud de renta en la app? | **Sí, corta y sin reporte de crédito.** Nunca seguro social ni papeles por la app |
| 2 | ¿Un agente sin licencia verificada puede publicar? Hoy sí | **No.** El dueño de su propia casa sí, diciendo que es suya |
| 3 | ¿Y un prestamista sin su número federal? | **No** |
| 4 | ¿Cada cuánto caduca un anuncio? | Renta, **30 días**; venta, **60**. Se renueva con un toque |
| 5 | ¿Se puede pagar para salir primero en Buscar casa? | **No.** Es lo que mantiene limpia la vivienda justa y la confianza |
| 6 | ¿Cobrar la renta o el depósito en la app? | **No al abrir.** Es otro negocio, con sus leyes en cada estado |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben `propiedades-y-visitas`, `vivienda-justa`, `pedir-visita-y-prueba-de-manejo`, `privacidad-de-tus-datos-en-visitas` y `licencias-inmuebles-y-autos`. Nuevas: cuánto necesito para mudarme · cómo reconocer una estafa de renta · guardar una búsqueda · mover mi visita · mi solicitud de renta · qué hago si creo que me discriminaron · rentar con ITIN o sin
crédito. El Compa **nunca** dice si un barrio es bueno, seguro o «de latinos», no adivina si te van a aprobar y no da consejo legal: explica y manda a la ayuda gratuita de su estado.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 8 familias probadas de punta a punta (menos lo que espera al abogado), ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Bienes Raíces listo; Br-3 y Br-4 son piezas comunes con Venta de Autos y se cuentan aquí.
- **DECISIONES:** las seis de arriba, cuando se contesten; la 2 y la 3 cierran las preguntas 1 y 2 de `catalogo-bienes-raices.md` y cambian el reparto de DH (0 en permiso).
- **LAUNCH:** Br-2 como **bloqueo para encender** Bienes Raíces · vigencia de la guía federal de 2024 y motivos protegidos por estado, con el abogado · fuente y dueño de la tasa de referencia.
