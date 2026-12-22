# Catálogo de Servicios Profesionales por subcategoría — aprobada (22 dic 2026)

> **Aprobada por el fundador (22 dic: «Apruebo las 9», a la pregunta «¿Apruebas las 9 listas que faltan, dejando apagado lo que necesita abogado?»).** La condición es parte de la aprobación: lo que necesita abogado queda apagado y aparte; desde el mismo día, separado en tres grupos (permiso, abogado, normal): `carga/tres-grupos.md`. Las decisiones del final siguen abiertas y rige lo más conservador. Nada de esto está cargado todavía en la base ni en el código. Es el bloque 3 de `categorias-por-subcategoria.md` (decisión CT) para `NEG-PRO`: el perfil de cada una de sus 60 subcategorías y **509 servicios sugeridos sin precio** (el negocio activa el que ofrece y le pone su precio). Mismo formato que las listas de Comida, Mercados, Tiendas, Venta de Autos, Bienes Raíces y Belleza; modelo de servicios: Servicios de Auto (`auto-por-subcategoria.md`). Se carga cuando la base del catálogo esté abierta a cualquier categoría (bloque 2).

## Qué se aprueba aquí

1. **Las familias y el botón** de cada subcategoría (tabla de abajo).
2. **La lista de servicios sugeridos** de cada subcategoría: nombre en español e inglés, qué es, cómo se cobra, duración típica, opciones y preguntas. Sin precios.
3. **Las decisiones** de la sección final.

Se aprueba con «Aprobar lista», o con los cambios por id (por ejemplo: «NEG-PRO-01: quitar X, añadir Y»). Lo aprobado se convierte en el archivo de carga del catálogo sin volver a redactarlo.

## Familias

| Familia | Subcategorías | Sugeridos | Botón principal |
|---|---|---|---|
| Inmigración y consulado | 3 | 34 | Pedir cita (2), Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (1) |
| Abogados y fianzas | 11 | 85 | Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (10), Llamar (1) |
| Notaría, apostilla y traducción | 4 | 40 | Pedir cotización (3), Cómo llegar (1) |
| Impuestos, contabilidad y empresa | 8 | 70 | Pedir cita (6), Pedir cotización (2) |
| Seguros, dinero y crédito | 11 | 87 | Pedir cotización (4), Cómo llegar (3), Pedir cita (2), Pedir precalificación (2) |
| Diseño, imprenta y mercadeo | 8 | 71 | Pedir cotización |
| Reparación y soporte técnico | 3 | 34 | Reservar cita (2), Pedir visita (1) |
| Servicios para empresas y transporte | 7 | 48 | Pedir cita (4), Pedir cotización (3) |
| Arquitectura, ingeniería y diseño | 4 | 33 | Pedir cotización |
| Oficiante | 1 | 7 | Pedir cita |

## Comparado con (regla 4)

- Thumbtack: el cliente describe el trabajo con preguntas guiadas y recibe introducciones de varios profesionales (confirmado en su página hoy; el cobro por contacto viene de reseñas de terceros, sin confirmar). De ahí: botón Pedir cotización en diseño, imprenta, seguros y obra, pocas preguntas por servicio y el flujo pedir a hasta 3.
- Angi Pro: el profesional administra sus categorías en Services Offered y algunas tareas exigen licencia o seguro antes de recibir solicitudes (confirmado hoy en su ayuda). De ahí: catálogo por subcategoría que el negocio activa con un toque y la marca licencia que bloquea publicar sin licencia verificada.
- Avvo: el cliente elige área de práctica y ciudad y ve perfiles con reseñas y licencia; perfil básico gratis (confirmado hoy; el precio de su consulta telefónica es viejo y no se usa). De ahí: botón Pedir consulta para abogados, licencia visible y áreas de práctica como subcategorías.
- H&R Block y Jackson Hewitt: ITIN como servicio aparte de la declaración, para ti, cónyuge y dependientes, con aviso de que el ITIN no da estatus ni permiso de trabajo (confirmado hoy en H&R Block; Jackson Hewitt solo una guía general). De ahí: ITIN separado, grupo personas, insignia CAA solo verificada y el aviso fijo.
- LegalZoom y Fiverr: paquetes escalonados por trámite o encargo (LLC en LegalZoom por reseñas de terceros, sin abrir su sitio; Fiverr Básico, Estándar y Premium confirmado hoy en su ayuda). De ahí: grupo nivel Básico, Estándar, Completo sin precio de la plataforma, solo en diseño, web y formación de empresa.
- Reglas oficiales (pa.gov, USCIS, FTC, IRS) vistas solo en resultados del buscador; pa.gov e irs.gov no se pudieron abrir. Confirmado: en PA quien no es abogado no se anuncia como notario ni da consejo de inmigración; solo abogados y acreditados representan ante USCIS. Sin confirmar: texto exacto del aviso de notario, licencias de cambio de cheques, préstamos, reparación de crédito y fianzas en PA.

## Cómo leer cada lista

- **Cobro:** Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · Por hora (hora; ya en código; horas estimadas) · Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) · Sin cita (walk; ya en código; mostrador) · Se cotiza (cotiza; ya en código; total por escrito) · Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · Por unidad (unid; nuevo para Pro; por página, documento o pieza) · Diagnóstico (diag; nuevo para Pro; solo 46, 47, 48). «Min» es la duración típica de la cita; el negocio la cambia.
- **Elige:** opciones que el cliente escoge al reservar (una de cada grupo). **Pregunta:** lo que el negocio necesita saber antes de la cita.
- **Marcas:** Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred), Plan por mes (svc_attrs.mes), Se hace donde tú estás, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo).
- El orden de cada lista es el orden en pantalla: lo más pedido primero. Los extras van al final.

### Grupos de opciones

| Opción | In English | Qué se elige | Usos |
|---|---|---|---|
| Para quién | For whom | Una persona/One person; Pareja/Couple; Familia de 3 o 4/Family of 3 or 4; Familia de 5 o más/Family of 5 or more | 16 |
| Largo del documento | Document length | 1 página/1 page; 2 a 5 páginas/2 to 5 pages; 6 a 10 páginas/6 to 10 pages; Más de 10 páginas/More than 10 pages | 5 |
| Entrega | Turnaround | Normal/Standard; Urgente/Rush; Mismo día/Same day | 27 |
| Idioma | Language | Español a inglés/Spanish to English; Inglés a español/English to Spanish; Portugués a inglés/Portuguese to English; Otro idioma/Other language | 10 |
| Tipo de ingresos | Income type | Solo W-2/W-2 only; W-2 y 1099/W-2 and 1099; Negocio propio/Self-employed; Con propiedad de renta/With rental property | 2 |
| Años | Years | 1 año/1 year; 2 años/2 years; 3 años o más/3 years or more | 5 |
| Paquete | Package | Básico/Basic; Estándar/Standard; Completo/Complete | 16 |
| Tamaño del negocio | Business size | Solo yo/Just me; 2 a 10 empleados/2 to 10 employees; 11 a 50 empleados/11 to 50 employees; Más de 50/More than 50 | 23 |
| Equipo | Device | iPhone/iPhone; Samsung/Samsung; Otro Android/Other Android; Tableta/Tablet | 14 |
| Computadora | Computer | Laptop/Laptop; Computadora de escritorio/Desktop; Mac/Mac | 9 |
| Cantidad | Quantity | 12 piezas/12 pieces; 24 piezas/24 pieces; 50 piezas/50 pieces; 100 piezas/100 pieces | 12 |
| Tiraje | Print run | 250, 500, 1000, 2500 | 2 |
| Duración | Duration | 2 horas/2 hours; 4 horas/4 hours; 6 horas/6 hours; 8 horas/8 hours | 7 |
| Para quién es el trámite | Who the procedure is for | Un adulto, Un menor de edad | 4 |
| Número de firmas | Number of signatures | Una firma, 2 a 4 firmas, 5 o más firmas | 6 |
| Cantidad de documentos | Number of documents | 1 documento, 2 o 3 documentos, 4 o más documentos | 8 |
| Plazo | Timeline | Normal, Urgente | 19 |
| Tiempo de interpretación | Interpreting time | Hasta 1 hora, 2 horas, 4 horas, Más de 4 horas | 1 |
| Acuerdo entre las partes | Agreement between the parties | Ya hay acuerdo, Aún no hay acuerdo | 6 |
| Tipo de propiedad | Property type | Casa de una familia, Casa de 2 a 4 unidades, Condominio o townhouse, Terreno | 6 |
| Tiempo de asesoría | Advice time | 1 hora, 2 horas, 3 horas | 1 |
| Tipo de contrato | Contract type | Renta de vivienda, Trabajo | 1 |
| Para quién | For whom | Una persona, Pareja | 7 |
| Tipo de licencia | License type | Licencia normal, Licencia comercial (CDL) | 3 |
| Hijos menores | Minor children | Sin hijos menores, Con hijos menores | 1 |
| Dependientes | Dependents | Un dependiente, 2 dependientes, 3 o más dependientes | 1 |
| Cantidad de formularios | Number of forms | 1 a 5 formularios, 6 a 20 formularios, Más de 20 formularios | 2 |
| Tipo de cobertura | Coverage type | Mínima de Pensilvania, Completa | 1 |
| Conductores en la póliza | Drivers on the policy | Un conductor, 2 conductores, 3 o más conductores | 2 |
| Tipo de vivienda | Home type | Apartamento, Casa, Cuarto en casa compartida | 1 |
| Plazo del seguro | Policy term | 10 años, 20 años, 30 años | 1 |
| País de destino | Destination country | República Dominicana, México, Centroamérica, Sudamérica, Otro país | 4 |
| Lados impresos | Printed sides | Un lado, Dos lados | 2 |
| Lugares del diseño | Design placements | En un lugar, En dos lugares, En tres lugares | 4 |
| Redes sociales | Social networks | Una red, Dos redes, Tres redes | 2 |
| Cantidad de fotos | Number of photos | 10 fotos, 20 fotos, 30 fotos, 50 fotos | 4 |
| Cantidad de publicaciones | Number of posts | 8 publicaciones, 12 publicaciones, 20 publicaciones | 1 |
| Calidad de la pieza | Part quality | Genérica, Original | 2 |
| Turno | Shift | Día, Tarde y noche, Madrugada | 2 |
| Cuántos guardias | Number of guards | Uno, Dos, Tres o más | 2 |
| Puestos por cubrir | Positions to fill | 1 puesto, 2 a 5 puestos, Más de 5 puestos | 5 |
| Camiones | Trucks | 1 camión, 2 a 5 camiones, 6 a 10 camiones, Más de 10 camiones | 9 |
| Distancia | Distance | Misma ciudad, Ciudad cercana, Más lejos | 5 |
| Tipo de laptop | Laptop type | Laptop con Windows, MacBook, Chromebook | 4 |
| Tamaño de la obra | Project size | Hasta 500 pies cuadrados, De 500 a 1500 pies cuadrados, De 1500 a 3000 pies cuadrados, Más de 3000 pies cuadrados | 13 |
| Pisos | Floors | Un piso, Dos pisos, Tres pisos | 3 |
| Tipo de propiedad | Property type | Casa de una familia, Dúplex o casa adosada, Edificio de varias unidades, Local comercial | 4 |
| Tamaño del terreno | Lot size | Lote de ciudad, Hasta un acre, Más de un acre | 5 |
| Cuántos espacios | How many rooms | Una habitación, Dos habitaciones, Tres o más habitaciones | 3 |
| Idioma de la ceremonia | Ceremony language | Español, Inglés, Bilingüe | 6 |
| Invitados | Guests | Hasta 20, De 21 a 50, De 51 a 100, Más de 100 | 1 |
| Lugar de la ceremonia | Ceremony location | En tu casa, En un salón o restaurante, Al aire libre, En la oficina del oficiante | 5 |

## Familia · Inmigración y consulado

### NEG-PRO-01 · Abogado de inmigración / Immigration attorney

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón porque con un abogado el cliente pide una consulta; precio fijo por trámite y se cotiza lo de corte y asilo, que no tiene precio antes de ver el caso._
**Sensible:** Solo un abogado con licencia da consejo o representa ante USCIS o la corte; sin licencia verificada no se publica. Ningún servicio promete resultado y las preguntas no piden estatus, número A ni número de caso.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de inmigración | Immigration consultation | Primera reunión con abogado para revisar tu situación y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta con abogado |
| 2 | Revisión de tus documentos | Review of your documents | Revisión por abogado de los papeles que traes, para ver qué falta antes de presentar un trámite. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Trámites de USCIS** | **USCIS filings** | | | |
| 3 | Ciudadanía (N-400) | Citizenship (N-400) | Preparación y envío de tu solicitud de ciudadanía N-400 por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién; ¿Ya tienes fecha para la entrevista o el examen? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: ciudadanía americana, naturalización |
| 4 | Renovación de green card (I-90) | Green card renewal (I-90) | Preparación y envío de tu solicitud I-90 por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién; ¿Tu tarjeta ya venció o está por vencer? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: renovar residencia, tarjeta verde |
| 5 | Petición familiar (I-130) | Family petition (I-130) | Preparación y envío de la petición I-130 para un familiar por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: pedir a un familiar |
| 6 | Permiso de trabajo (I-765) | Work permit (I-765) | Preparación y envío de tu solicitud I-765 por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: permiso de trabajo, EAD |
| 7 | Ajuste de estatus a residente (I-485) | Adjustment of status (I-485) | Preparación y envío de tu solicitud I-485 por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: residencia por matrimonio |
| 8 | Remoción de condiciones de residencia (I-751) | Removal of conditions on residence (I-751) | Preparación y envío de tu solicitud I-751 por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Cuándo vence tu residencia condicional? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 9 | Perdón provisional (I-601A) | Provisional waiver (I-601A) | Preparación y envío de tu solicitud I-601A por abogado; el formulario es gratis en uscis.gov y la tarifa de USCIS va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: perdón, waiver |
| 10 | Respuesta a una solicitud de evidencia (RFE) | Response to a request for evidence (RFE) | Revisión de la carta de USCIS y preparación de tu respuesta por abogado dentro del plazo que marca la carta. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Qué fecha límite trae la carta? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 11 | Preparación para la entrevista de USCIS | USCIS interview preparation | Repaso con abogado de las preguntas y los papeles que llevarás a tu entrevista en USCIS. | Por hora (hora; ya en código; horas estimadas) · 60 | ¿Qué fecha tiene tu entrevista? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Corte y asilo** | **Court and asylum** | | | |
| 12 | Defensa en corte de inmigración | Immigration court defense | Representación de abogado en tu caso ante la corte de inmigración, desde la primera audiencia. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya tienes fecha de audiencia? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: deportación |
| 13 | Asilo | Asylum | Preparación de tu solicitud de asilo y representación de abogado; el formulario es gratis en uscis.gov y la tarifa va aparte. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Tienes alguna fecha límite o audiencia cerca? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |

Dudas para el fundador:
- ¿Se agregan DACA y TPS, aunque sus reglas cambian seguido?

### NEG-PRO-02 · Ayuda con documentos de inmigración / Immigration document help

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), De qué idioma a cuál (opcional)
**Datos del negocio:** atiende espanol, acreditado doj, sin cita, fin de semana, entrega mismo dia
**Quien atiende:** Asistente de documentos / Document assistant
_Cita porque casi todo empieza revisando papeles; solo trabajo de oficina con lo que el cliente dicta, nunca consejo ni representación (sin acreditado DOJ)._
**Sensible:** Quien no es abogado ni representante acreditado por el DOJ no da consejo ni representa ante USCIS: solo llena formularios con lo que tú dictas, fotos, copias y acompañamiento, con aviso de que no es asesoría legal. Los nombres dicen Llenado del formulario, nunca Renovación, Ciudadanía ni Asilo a secas.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Formularios** | **Forms** | | | |
| 1 | Llenado del formulario I-90 con tus datos | Filling out Form I-90 with your details | Llenado del formulario I-90 con los datos que tú dictas; el formulario es gratis en uscis.gov, la tarifa va aparte y no es asesoría legal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: renovar residencia |
| 2 | Llenado del formulario N-400 con tus datos | Filling out Form N-400 with your details | Llenado del formulario N-400 con los datos que tú dictas; el formulario es gratis en uscis.gov, la tarifa va aparte y no es asesoría legal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: ciudadanía |
| 3 | Llenado del formulario I-765 con tus datos | Filling out Form I-765 with your details | Llenado del formulario I-765 con los datos que tú dictas; el formulario es gratis en uscis.gov, la tarifa va aparte y no es asesoría legal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: permiso de trabajo |
| 4 | Llenado del formulario I-130 con tus datos | Filling out Form I-130 with your details | Llenado del formulario I-130 con los datos que tú dictas; el formulario es gratis en uscis.gov, la tarifa va aparte y no es asesoría legal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Documentos y fotos** | **Documents and photos** | | | |
| 5 | Repaso de papeles antes de enviar | Paperwork check before mailing | Repaso de que tus copias estén completas, legibles y firmadas antes de enviarlas, sin opinión legal sobre tu caso. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 20 | _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 6 | Fotos tamaño pasaporte | Passport-size photos | Fotos tomadas en el local con el fondo y el tamaño que piden los trámites de pasaporte y de USCIS. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 10 | Elige para quién; ¿Las fotos son para pasaporte, green card u otro trámite? · _Aviso fijo: No es asesoría legal_ · también: fotos de pasaporte |
| 7 | Traducción certificada | Certified translation | Traducción de tu documento con certificado de exactitud firmado por el traductor, sin prometer que cada oficina la acepte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige largo del documento; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 8 | Copias y escaneo de documentos | Document copies and scanning | Copias y escaneo de tus papeles para guardarlos o anexarlos a tu trámite, por página. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | _Aviso fijo: No es asesoría legal_ |
| | **Apoyo** | **Support** | | | |
| 9 | Acompañamiento a la cita de huellas | Biometrics appointment accompaniment | Compañía y ayuda con el idioma el día de tu cita de huellas en el centro de USCIS, sin representarte ni dar consejo legal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 120 | ¿Qué fecha tiene tu cita de huellas? · _Aviso fijo: No es asesoría legal_ · también: huellas biométricas |

Dudas para el fundador:
- ¿Un negocio con representante acreditado del DOJ lleva una lista aparte con trámites de representación?

### NEG-PRO-03 · Trámites de consulado y pasaporte / Consulate & passport help

**Botón:** Pedir cita (también Cómo llegar)
**Se le pide al cliente:** País del documento, del consulado o del envío, Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** atiende espanol, sin cita, fin de semana, notary pa, traductor ata, entrega mismo dia
**Quien atiende:** Gestor de trámites / Procedures specialist
_Cita porque casi todo requiere ver los papeles y sacar turno en el consulado; la tarifa del gobierno va aparte y nunca pasa por To'Latino._
**Sensible:** Solo ayuda con trámites y papeles, no es asesoría legal ni de inmigración; sin pedir foto ni copia de pasaporte, matrícula ni documento de identidad en la app. La notarización exige comisión vigente de Pensilvania.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Orientación** | **Guidance** | | | |
| 1 | Consulta de trámites | Procedures consultation | Conversación para orientarte sobre qué papeles necesitas y por dónde empezar un trámite de consulado, pasaporte o actas. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 20 | _Aviso fijo: No es asesoría legal, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Pasaporte e identificación** | **Passport and ID** | | | |
| 2 | Renovación de pasaporte | Passport renewal | Ayuda con la cita, el formulario y los papeles para renovar tu pasaporte; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige para quién es el trámite · _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 3 | Pasaporte por primera vez | First-time passport | Ayuda con la cita, el formulario y los papeles para sacar un pasaporte por primera vez; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige para quién es el trámite · _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: pasaporte para niños |
| 4 | Cita en el consulado | Consulate appointment | Solicitud de tu cita en línea en el consulado de tu país y repaso de los papeles que debes llevar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 20 | ¿En qué consulado necesitas la cita? · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 5 | Matrícula consular | Consular ID card | Ayuda con la cita y los papeles para sacar o renovar tu matrícula consular; la tarifa del consulado va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige para quién es el trámite · _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: matrícula |
| 6 | Fotos tamaño pasaporte | Passport-size photos | Fotos tomadas en el local con el fondo y el tamaño que piden los trámites de pasaporte y de USCIS. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 10 | Elige para quién; ¿Las fotos son para pasaporte, green card u otro trámite? · _Aviso fijo: No es asesoría legal_ · también: fotos de pasaporte |
| 7 | Renovación de cédula o DNI | ID card renewal (cédula or DNI) | Ayuda con la cita y los papeles para renovar la cédula o el documento de identidad de tu país; la tarifa va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige para quién es el trámite · _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Actas y documentos** | **Records and documents** | | | |
| 8 | Acta de nacimiento o de matrimonio | Birth or marriage certificate | Solicitud del acta de tu país o de Puerto Rico ante el registro civil o el consulado; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: acta de Puerto Rico, acta inextensa |
| 9 | Inscripción de nacimiento en el consulado | Birth registration at the consulate | Ayuda con los papeles para inscribir en el consulado el nacimiento de tu hijo o hija nacidos en Estados Unidos; la tarifa va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: doble nacionalidad |
| 10 | Apostilla del estado de PA | Pennsylvania apostille | Gestión de la apostilla del Departamento de Estado de Pensilvania para usar tus documentos en otro país; la tarifa va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Aviso fijo: No es asesoría legal, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: apostillar |
| 11 | Traducción certificada | Certified translation | Traducción de tu documento con certificado de exactitud firmado por el traductor, sin prometer que cada oficina la acepte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige largo del documento; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 12 | Notarización de firma | Signature notarization | Notarización de tu firma ante un notary public con comisión en Pensilvania; llevas tu identificación con foto vigente. | Sin cita (walk; ya en código; mostrador) | Elige número de firmas · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |

## Familia · Abogados y fianzas

### NEG-PRO-04 · Abogado general / General attorney

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón porque con un abogado el cliente pide una consulta; hora y precio fijo para lo que se mide y cotización para disputas. Da para 7 servicios._
**Sensible:** Todo servicio lleva licencia de abogado. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta legal | Legal consultation | Primera reunión con abogado para revisar tu situación y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Tienes una fecha o plazo cercano? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta con abogado |
| 2 | Asesoría por hora | Hourly legal advice | Tiempo con abogado para resolver varias dudas legales en una sola reunión, cobrado por hora. | Por hora (hora; ya en código; horas estimadas) · 60 | Elige tiempo de asesoría · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ · también: abogado por hora |
| | **Contratos y cartas** | **Contracts and letters** | | | |
| 3 | Revisión de contrato de renta o trabajo | Review of a lease or job contract | Lectura del contrato que te piden firmar para explicarte qué dice y qué puntos conviene aclarar. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige tipo de contrato; Elige entrega; ¿Cuántas páginas tiene más o menos el contrato? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: revisar contrato |
| 4 | Carta legal | Legal letter | Carta escrita y firmada por abogado a otra persona o empresa para reclamar o pedir algo por escrito. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige entrega; ¿A quién va dirigida la carta, una persona o una empresa? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: carta de abogado, carta de demanda |
| | **Disputas** | **Disputes** | | | |
| 5 | Demanda en corte menor | Small claims filing | Preparación y presentación de tu reclamo en la corte de reclamos menores; la tarifa de la corte va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Ya hablaste con la otra parte para resolverlo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: small claims, reclamo menor |
| 6 | Defensa en caso de desalojo | Eviction defense | Representación del inquilino que recibió un aviso o una citación de desalojo ante el juez de distrito. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Te llegó un aviso del dueño o una citación de la corte? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: desalojo, eviction |
| 7 | Reclamo de salario no pagado | Unpaid wages claim | Reclamo por escrito o ante el Departamento de Trabajo para cobrar horas o pagos que tu empleador te debe. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Desde cuándo te deben el pago? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: wage claim |

### NEG-PRO-05 · Derecho familiar / Family law

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; precio fijo en lo que tiene pasos conocidos y cotización donde hay desacuerdo. El divorcio vive en su propia subcategoría._
**Sensible:** Todo servicio lleva licencia de abogado. Sin preguntas por nombres ni edades de menores. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de derecho familiar | Family law consultation | Primera reunión con abogado para revisar tu situación familiar y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Tienes una audiencia o fecha de corte cercana? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta de familia |
| | **Pensión y custodia** | **Support and custody** | | | |
| 2 | Pensión alimenticia | Child support | Solicitud o defensa de una orden de pensión alimenticia ante la corte de familia. | Se cotiza (cotiza; ya en código; total por escrito) | Elige acuerdo entre las partes; ¿La otra parte vive en Pensilvania? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: manutención, child support |
| 3 | Custodia y visitas | Custody and visitation | Trámite para pedir, defender o fijar por escrito la custodia y el calendario de visitas. | Se cotiza (cotiza; ya en código; total por escrito) | Elige acuerdo entre las partes; ¿Los hijos viven en Pensilvania desde hace 6 meses o más? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: custody, visitas de los hijos |
| 4 | Modificación de pensión alimenticia | Child support modification | Petición para cambiar el monto o las condiciones de una orden de pensión que ya tienes. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué cambió desde que se dictó la orden? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cambiar la pensión |
| 5 | Modificación de custodia | Custody modification | Petición para cambiar la custodia o el calendario de visitas de una orden vigente. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué cambió desde que se dictó la orden? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cambiar la custodia |
| 6 | Mediación familiar | Family mediation | Sesión guiada entre las dos partes para llegar a un acuerdo sobre hijos, pensión o bienes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 90 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: mediación |
| | **Otros trámites** | **Other family matters** | | | |
| 7 | Orden de protección | Protection order | Solicitud o defensa de una orden de protección (PFA) y representación en la audiencia ante el juez. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Quieres pedir la orden o te notificaron una en tu contra? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: PFA, restraining order |
| 8 | Reconocimiento de paternidad | Paternity case | Trámite para establecer la paternidad legal de un hijo ante la corte o por acuerdo firmado. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige acuerdo entre las partes · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: paternidad |
| 9 | Adopción | Adoption | Trámite de adopción ante la corte, incluida la de los hijos de tu pareja. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: adopción de hijastros, stepparent adoption |

### NEG-PRO-06 · Divorcio y custodia / Divorce & custody

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; el divorcio de mutuo acuerdo tiene precio fijo y el que tiene desacuerdos se cotiza. Da para 8 servicios._
**Sensible:** Todo servicio lleva licencia de abogado. Sin preguntas por nombres ni edades de menores ni por el estatus migratorio. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de divorcio | Divorce consultation | Primera reunión con abogado para revisar tu situación y explicarte cómo es el proceso de divorcio. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Desde cuándo viven separados? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta con abogado de divorcio |
| | **Divorcio** | **Divorce** | | | |
| 2 | Divorcio de mutuo acuerdo | Uncontested divorce | Trámite de divorcio cuando los dos están de acuerdo, desde la petición hasta el decreto de la corte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige hijos menores; ¿Los dos están de acuerdo en divorciarse y en cómo dividir todo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: divorcio sin pelea, divorcio rápido |
| 3 | Divorcio con desacuerdos | Contested divorce | Representación en el divorcio cuando hay desacuerdo sobre hijos, bienes o pensión. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya hay una demanda o una citación de divorcio? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: divorcio contencioso |
| 4 | Regreso a tu apellido anterior | Return to your former last name | Aviso ante la corte del divorcio para volver a usar tu apellido anterior; la tarifa de la corte va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cambio de apellido después del divorcio |
| | **Hijos y bienes** | **Children and property** | | | |
| 5 | Custodia y visitas | Custody and visitation | Trámite para pedir, defender o fijar por escrito la custodia y el calendario de visitas. | Se cotiza (cotiza; ya en código; total por escrito) | Elige acuerdo entre las partes; ¿Los hijos viven en Pensilvania desde hace 6 meses o más? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: custody, visitas de los hijos |
| 6 | Pensión alimenticia | Child support | Solicitud o defensa de una orden de pensión alimenticia ante la corte de familia. | Se cotiza (cotiza; ya en código; total por escrito) | Elige acuerdo entre las partes; ¿La otra parte vive en Pensilvania? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: manutención, child support |
| 7 | División de bienes y deudas | Division of property and debts | Negociación o reclamo ante la corte para repartir la casa, los vehículos, las cuentas y las deudas. | Se cotiza (cotiza; ya en código; total por escrito) | Elige acuerdo entre las partes · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: repartir bienes |
| 8 | Acuerdo de separación por escrito | Separation agreement | Redacción de un acuerdo firmado sobre hijos, bienes y gastos para la pareja que se separa. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: acuerdo de separación, marital settlement agreement |

### NEG-PRO-07 · Defensa penal / Criminal defense

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito, atiende 24h
**Quien atiende:** Abogado / Attorney
_Consulta como botón; los casos penales no tienen precio antes de ver el caso, así que casi todo se cotiza y solo el sellado tiene precio fijo._
**Sensible:** Todo servicio lleva licencia de abogado. Nunca se pregunta qué cargo ni qué antecedentes tienes. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta confidencial | Confidential consultation | Primera reunión privada con abogado para revisar tu caso y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿La consulta es para ti o para un familiar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta penal |
| 2 | Efecto migratorio de un caso penal | Immigration impact of a criminal case | Revisión por abogado de cómo un cargo o un acuerdo con la fiscalía puede afectar un trámite de inmigración. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: crimmigration, consecuencias migratorias |
| | **Cargos** | **Charges** | | | |
| 3 | Delito menor (misdemeanor) | Misdemeanor defense | Defensa en un caso penal clasificado como delito menor, desde el cargo hasta la resolución. | Se cotiza (cotiza; ya en código; total por escrito) | ¿El caso está en Pensilvania o en otro estado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: delito menor |
| 4 | Delito mayor (felony) | Felony defense | Defensa en un caso penal clasificado como delito mayor, desde el cargo hasta la resolución. | Se cotiza (cotiza; ya en código; total por escrito) | ¿El caso está en Pensilvania o en otro estado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: delito grave, felony |
| 5 | Programa ARD | ARD program | Solicitud de ingreso al programa de rehabilitación acelerada (ARD) de Pensilvania y seguimiento. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: ARD, rehabilitación acelerada |
| | **Audiencias** | **Hearings** | | | |
| 6 | Audiencia de fianza | Bail hearing | Representación ante el juez para pedir que se fije una fianza o se reduzca la que ya existe. | Se cotiza (cotiza; ya en código; total por escrito) | ¿La persona sigue detenida? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: bail hearing |
| 7 | Audiencia preliminar | Preliminary hearing | Representación en la audiencia donde el juez decide si hay pruebas suficientes para seguir el caso. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuándo es tu audiencia? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: preliminary hearing |
| 8 | Violación de probatoria o libertad condicional | Probation or parole violation | Defensa cuando te acusan de no cumplir las condiciones de tu probatoria o libertad condicional. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: probation, parole |
| | **Después del caso** | **After the case** | | | |
| 9 | Sellado de antecedentes | Record sealing | Petición a la corte para sellar o eliminar un antecedente de tu registro; la tarifa de la corte va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: expungement, borrar antecedentes |

### NEG-PRO-08 · Multas de tránsito y DUI / Traffic tickets & DUI

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; muchas multas tienen precio fijo o desde, y el DUI y la licencia suspendida se cotizan. Es de las más pedidas._
**Sensible:** Todo servicio lleva licencia de abogado. Nunca se pregunta qué cargo ni qué antecedentes tienes. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Revisión de tu multa | Review of your ticket | Lectura de tu multa para decirte qué opciones tienes y cuánto tiempo te queda para responder. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 15 | ¿La multa es de Pensilvania o de otro estado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ · también: revisar multa |
| 2 | Consulta por multa o DUI | Ticket or DUI consultation | Reunión con abogado para revisar tu caso de tránsito y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta de tránsito |
| | **Multas** | **Tickets** | | | |
| 3 | Multa de tránsito | Traffic ticket | Representación ante la corte del distrito para responder a tu multa de tránsito. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de licencia; ¿Cuántas multas te dieron en esa parada? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: ticket, infracción |
| 4 | Exceso de velocidad | Speeding ticket | Defensa de una multa por exceso de velocidad ante la corte del distrito, con revisión de los puntos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de licencia · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: speeding |
| | **Licencia** | **License** | | | |
| 5 | Manejo sin licencia | Driving without a license | Defensa de una multa o cargo por manejar sin licencia ante la corte del distrito. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: sin licencia |
| 6 | Licencia suspendida | Suspended license | Defensa de un cargo por manejar con la licencia suspendida y orientación para recuperarla. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: licencia suspendida |
| 7 | Restablecimiento de licencia | License reinstatement | Trámite ante PennDOT para pedir que te devuelvan la licencia una vez cumplidos los requisitos. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: recuperar la licencia |
| 8 | Licencia ocupacional limitada | Occupational limited license | Petición a PennDOT para manejar al trabajo o a la escuela durante una suspensión; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Qué fecha tiene la carta de suspensión de PennDOT? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: OLL, licencia para ir al trabajo |
| 9 | Apelación de suspensión de licencia | License suspension appeal | Apelación ante la corte del condado cuando PennDOT te suspende la licencia; el plazo para apelar es corto. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué fecha tiene la carta de PennDOT? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: apelar suspensión de PennDOT |
| | **DUI** | **DUI** | | | |
| 10 | DUI primera vez | First-time DUI | Defensa de un cargo de manejar bajo los efectos del alcohol o de drogas, sin antecedentes previos. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de licencia · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: DUI, manejar tomado |

### NEG-PRO-09 · Accidentes y lesiones / Personal injury & accidents

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito, atiende 24h
**Quien atiende:** Abogado / Attorney
_Consulta como botón; la revisión inicial va sin costo y los casos son porcentaje solo si hay resultado, por escrito. Nunca se cobra en la app._
**Sensible:** Honorario contingente por escrito (pct): los gastos del caso pueden cobrarse aparte; el texto de la ficha se revisa con un abogado antes de abrir. Sin preguntas por lesiones ni diagnóstico. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta por lesión | Injury consultation | Revisión inicial de tu caso por abogado para decirte si hay un reclamo posible y qué sigue. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Hace cuánto ocurrió el accidente? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ · también: consulta de accidente |
| | **Accidentes** | **Accidents** | | | |
| 2 | Accidente de auto | Car accident | Reclamo por los daños de un accidente de auto contra la aseguradora de la otra persona; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Ya hablaste con alguna aseguradora? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: choque, accidente de carro |
| 3 | Caída o resbalón | Slip and fall | Reclamo cuando te caes por un piso mojado o en mal estado en un negocio o propiedad; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Hace cuánto ocurrió la caída? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: slip and fall |
| 4 | Mordida de perro | Dog bite | Reclamo al dueño del perro o a su seguro por una mordida; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Hace cuánto ocurrió el incidente? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: mordedura de perro |
| 5 | Accidente de peatón o bicicleta | Pedestrian or bicycle accident | Reclamo cuando te atropellan caminando o en bicicleta; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Se levantó un reporte de la policía? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: atropello |
| 6 | Accidente de camión | Truck accident | Reclamo por un accidente con camión o vehículo comercial, que suele incluir a la empresa; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Se levantó un reporte de la policía? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: accidente de tráiler |
| | **Reclamos** | **Claims** | | | |
| 7 | Revisión de la oferta de la aseguradora | Insurance settlement offer review | Análisis por abogado de la oferta que te hizo la aseguradora antes de que firmes nada. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Ya te mandaron la oferta por escrito? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: oferta de seguro |
| 8 | Reclamo por muerte de un familiar | Wrongful death claim | Reclamo a favor de la familia cuando un accidente causa la muerte de un ser querido; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: muerte por negligencia |

### NEG-PRO-10 · Compensación laboral / Workers' comp

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; revisión inicial sin costo y honorario por porcentaje por escrito. Da para 5 servicios porque el trámite es corto._
**Sensible:** Honorario contingente por escrito (pct): los gastos del caso pueden cobrarse aparte; revisar el texto con un abogado antes de abrir. Sin preguntas por lesiones ni diagnóstico. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta por accidente de trabajo | Work injury consultation | Revisión inicial de tu caso por abogado para decirte si puedes reclamar y qué pasos siguen. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Ya avisaste a tu empleador del accidente? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ · también: consulta laboral |
| | **Reclamos** | **Claims** | | | |
| 2 | Reclamo de compensación laboral | Workers comp claim | Presentación y seguimiento de tu reclamo por un accidente o enfermedad del trabajo; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Sigues trabajando para el mismo empleador? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: workers comp, accidente en el trabajo |
| 3 | Reclamo negado: apelación | Denied claim appeal | Apelación ante el juez de compensación cuando la aseguradora negó tu reclamo; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Cuándo recibiste la carta de negación? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: me negaron el reclamo |
| 4 | Audiencia ante el juez de compensación | Compensation judge hearing | Representación en la audiencia donde el juez revisa tu reclamo; honorario por porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Ya tienes fecha de audiencia? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: audiencia laboral |
| 5 | Revisión de un acuerdo de compensación | Review of a comp settlement | Análisis por abogado del acuerdo que te ofrece la aseguradora antes de que lo firmes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Ya tienes la oferta por escrito? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: acuerdo de compensación |

### NEG-PRO-11 · Bancarrota / Bankruptcy

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; los dos capítulos tienen precio fijo y las demandas de deuda se cotizan. Da para 7 servicios._
**Sensible:** Todo servicio lleva licencia de abogado. Sin preguntas por cifras de deudas ni ingresos. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de bancarrota | Bankruptcy consultation | Primera reunión con abogado para revisar tu situación de deudas y explicarte tus opciones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Te están cobrando o demandando por alguna deuda? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta de deudas |
| | **Bancarrota** | **Bankruptcy** | | | |
| 2 | Bancarrota Capítulo 7 | Chapter 7 bankruptcy | Preparación y presentación de tu caso de Capítulo 7 ante la corte federal; la tarifa de la corte va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: capítulo 7 |
| 3 | Bancarrota Capítulo 13 | Chapter 13 bankruptcy | Preparación y presentación de tu caso de Capítulo 13 con un plan de pagos; la tarifa de la corte va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: capítulo 13, plan de pagos |
| 4 | Curso de crédito requerido | Required credit course | Curso obligatorio con una agencia aprobada, antes y después de presentar tu bancarrota. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | _También por video o teléfono (svc_attrs.rem)_ · también: curso de bancarrota |
| 5 | Reunión con el síndico | 341 meeting of creditors | Preparación y acompañamiento a la reunión obligatoria con el síndico de tu caso de bancarrota. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | ¿Ya tienes fecha para la reunión con el síndico? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: 341 meeting |
| | **Deudas** | **Debts** | | | |
| 6 | Respuesta a una demanda por deuda | Response to a debt lawsuit | Respuesta escrita y defensa cuando un cobrador o acreedor te demanda por una deuda. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: me demandaron por una deuda |
| 7 | Defensa de ejecución hipotecaria | Foreclosure defense | Defensa ante una demanda de ejecución hipotecaria y revisión de opciones con el banco. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya te llegó la demanda o solo cartas del banco? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: foreclosure, me van a quitar la casa |

Dudas para el fundador:
- ¿El curso de crédito lo da el despacho o una agencia aparte? Si es aparte, se quita.

### NEG-PRO-12 · Abogado de bienes raíces / Real estate attorney

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; el cierre y la escritura tienen precio fijo o desde según la propiedad. Los nombres coinciden con Bienes Raíces._
**Sensible:** Todo servicio lleva licencia de abogado. Sin preguntas por ingresos ni datos de préstamo. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de bienes raíces | Real estate consultation | Primera reunión con abogado para revisar tu compra, venta o disputa de una propiedad. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Ya firmaste algún contrato sobre la propiedad? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: abogado de casas |
| | **Compra y venta** | **Buying and selling** | | | |
| 2 | Cierre de compra de casa | Home purchase closing | Representación del comprador en el cierre: revisión de documentos, título y firma de la escritura. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de propiedad; ¿Tienes fecha de cierre? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: closing |
| 3 | Cierre de venta de casa | Home sale closing | Representación del vendedor en el cierre: revisión de documentos, pago de hipoteca y entrega de la escritura. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de propiedad; ¿Tienes fecha de cierre? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: vender mi casa |
| 4 | Cierre de refinanciamiento | Refinance closing | Representación en el cierre de un refinanciamiento: revisión de papeles y firma de los documentos del préstamo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de propiedad · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: refinanciar casa |
| 5 | Revisión de contrato de compra o venta | Review of a purchase or sale contract | Lectura del contrato de compraventa para explicarte los plazos y las condiciones antes de firmar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige tipo de propiedad; ¿Cuándo vence el plazo para firmar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: revisar contrato de casa |
| | **Títulos y rentas** | **Titles and leases** | | | |
| 6 | Escritura y traspaso | Deed and transfer | Preparación y registro de la escritura para pasar una propiedad a tu nombre o al de otra persona. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tipo de propiedad · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: transferir propiedad, deed |
| 7 | Búsqueda de título | Title search | Revisión de los registros públicos para ver quién es el dueño de la propiedad y si tiene gravámenes o deudas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tipo de propiedad · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: title search |
| 8 | Revisión de contrato de renta de local | Commercial lease review | Lectura del contrato de renta de un local para negocio para explicarte qué dice antes de firmarlo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Cuándo vence el plazo para firmar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: renta de local |
| 9 | Desalojo de un inquilino | Tenant eviction | Trámite ante el juez de distrito para recuperar tu propiedad cuando un inquilino no paga o incumple. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya entregaste un aviso por escrito al inquilino? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: eviction, sacar un inquilino |

### NEG-PRO-13 · Testamentos y sucesiones / Wills & estate

**Botón:** Pedir consulta / Book a consultation (abogados 01, 04 a 13; abre el mismo trámite que hoy Elegir hora) (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy), Oficina, video o teléfono (opcional), Para cuántas personas (sin nombres ni edades) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** licencia abogado, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Abogado / Attorney
_Consulta como botón; testamento, poderes y tutor tienen precio fijo y la sucesión se cotiza según los bienes. Da para 8 servicios._
**Sensible:** Todo servicio lleva licencia de abogado. Sin preguntas por bienes en cifras ni por datos de salud. Ningún servicio promete resultado; la ficha dice que nadie te garantiza uno. Las preguntas no piden estatus, números de caso ni datos de identidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de testamentos | Wills consultation | Primera reunión con abogado para revisar cómo dejar en orden tus bienes y tus decisiones. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Ya tienes un testamento hecho? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: consulta de herencia |
| | **Testamentos y poderes** | **Wills and powers** | | | |
| 2 | Testamento sencillo | Simple will | Redacción de tu testamento para dejar tus bienes a quien tú elijas, firmado ante testigos. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: hacer testamento, last will |
| 3 | Actualización de testamento | Will update | Cambios a un testamento que ya tienes, como nuevos herederos o una nueva persona de confianza. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige para quién; ¿El testamento que tienes se hizo en Pensilvania? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cambiar testamento |
| 4 | Poder notarial y directivas médicas | Power of attorney and health directives | Documentos para que alguien de confianza maneje tus asuntos o decida por ti si no puedes hacerlo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: poder, living will |
| 5 | Fideicomiso familiar | Family trust | Creación de un fideicomiso para que tus bienes pasen a tu familia según tus instrucciones. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: living trust |
| 6 | Designación de tutor para tus hijos | Standby guardian designation | Documento para nombrar a la persona que cuida de tus hijos si tú no puedes hacerlo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: tutor de los niños, standby guardian |
| | **Sucesiones** | **Estates** | | | |
| 7 | Sucesión de un familiar fallecido | Estate of a deceased relative | Trámite ante el registro de testamentos para administrar y repartir los bienes de quien falleció. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Hay un testamento de la persona fallecida? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: probate, herencia |
| 8 | Sucesión de un familiar en otro país | Estate with property abroad | Orientación para coordinar la herencia cuando el familiar fallecido tenía bienes en el país de origen. | Se cotiza (cotiza; ya en código; total por escrito) | ¿En qué país están los bienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: herencia en otro país |

### NEG-PRO-14 · Fianzas / Bail bonds

**Botón:** Llamar (también Cómo llegar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia fianzas, atiende 24h, atiende espanol, a domicilio, sin cita
**Quien atiende:** Agente de fianzas / Bail agent
_Llamar como botón porque una fianza se pide con urgencia, a cualquier hora; la prima es porcentaje fijado por la ley y nunca se cobra en la app. Da para 5 servicios._
**Sensible:** Fianza solo con licencia de fianzas verificada; la prima la fija la ley y la aseguradora (pct, sin cifra). La fianza de inmigración toca el estatus: sin preguntas de estatus ni de cargos.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Fianzas** | **Bail bonds** | | | |
| 1 | Fianza estatal | State bail bond | Fianza para que una persona detenida por un caso estatal espere el juicio en libertad; la prima es un porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿En qué condado está detenida la persona? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: fianza, bail bond |
| 2 | Cotización de fianza | Bail bond quote | Llamada para explicarte cómo funciona la fianza y qué papeles hacen falta, sin compromiso. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 10 | ¿Ya un juez fijó la fianza? · también: cuánto cuesta una fianza |
| 3 | Fianza federal | Federal bail bond | Fianza para una persona detenida por un caso federal, sujeta a las reglas del tribunal federal. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿En qué condado o centro está detenida la persona? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: fianza federal |
| 4 | Fianza de inmigración | Immigration bond | Fianza para una persona detenida por inmigración mientras sigue su caso; la prima es un porcentaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿En qué centro está detenida la persona? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: fianza de ICE, bond de inmigración |
| | **Pagos** | **Payments** | | | |
| 5 | Plan de pagos de la prima | Premium payment plan | Acuerdo por escrito para pagar la prima de la fianza en partes; sujeto a la aprobación del agente. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: pagar la fianza en partes |

Dudas para el fundador:
- ¿La fianza federal se ofrece en Hazleton y Allentown, o solo la estatal y la de inmigración?

## Familia · Notaría, apostilla y traducción

### NEG-PRO-15 · Notario público / Notary public

**Botón:** Cómo llegar (también Pedir cita)
**Se le pide al cliente:** Tipo de documento (acta, diploma, contrato), nunca el documento (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Dirección (a domicilio, terreno o evento) (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** notary pa, atiende espanol, sin cita, a domicilio, fin de semana
**Quien atiende:** Notary public / Notary public
_Cómo llegar porque casi todo es de mostrador y sin cita; la cita queda para la notarización a domicilio y el cierre. Solo actos notariales sobre documentos que el cliente ya trae._
**Sensible:** En Pensilvania quien no es abogado no puede anunciarse como notario ni notario público, ni dar consejo legal o de inmigración, ni redactar documentos legales. Todos los servicios son actos notariales con comisión vigente y aviso de que no es asesoría legal. Toca decisión del fundador el nombre ES de la subcategoría.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **En el local** | **At the office** | | | |
| 1 | Notarización de firma | Signature notarization | Notarización de tu firma ante un notary public con comisión en Pensilvania; llevas tu identificación con foto vigente. | Sin cita (walk; ya en código; mostrador) | Elige número de firmas · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 2 | Declaración jurada (affidavit) | Affidavit | Juramento ante el notary public y notarización de una declaración que ya traes escrita, sin redactarla ni dar consejo. | Sin cita (walk; ya en código; mostrador) | Elige número de firmas · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: affidavit |
| 3 | Notarización de un poder que ya traes | Notarization of a power of attorney you bring | Notarización de tu firma en un poder ya redactado; el notary public no lo redacta ni te dice si te conviene. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: poder notarial |
| 4 | Notarización de permiso de viaje de un menor | Notarization of a minor's travel consent | Notarización de las firmas en una carta de permiso de viaje de un menor que ya traes escrita, sin redactarla. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: permiso de viaje |
| 5 | Notarización de traspaso de vehículo | Vehicle transfer notarization | Notarización de las firmas en el título y los papeles de traspaso de un vehículo ante PennDOT. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: título del carro |
| 6 | Notarización de documentos del cierre | Notarization of closing documents | Certificación de las firmas en los documentos de una compra, venta o refinanciamiento por un notary public. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 7 | Notarización de documentos para el consulado | Notarization of documents for a consulate | Notarización de tu firma en papeles que vas a presentar en el consulado de tu país o en el extranjero. | Sin cita (walk; ya en código; mostrador) | Elige número de firmas; ¿A qué país van los documentos? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 8 | Copia certificada de un documento | Certified copy of a document | Certificación de que la copia de tu documento es fiel al original; no aplica a actas ni registros públicos. | Sin cita (walk; ya en código; mostrador) | Elige cantidad de documentos · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **A domicilio** | **Mobile** | | | |
| 9 | Notarización a domicilio | Mobile notarization | Notarización donde estés, en tu casa, trabajo u hospital, con cita previa; el cargo por distancia se suma aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige número de firmas; ¿En qué dirección y a qué hora te queda mejor? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Se hace donde tú estás, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: notary a domicilio |
| | **Extras** | **Add-ons** | | | |
| 10 | Cargo por distancia | Distance charge | Complemento para la notarización a domicilio fuera de la zona habitual del negocio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | _Se hace donde tú estás_ |
| 11 | Notarización fuera de horario | After-hours notarization | Complemento para notarizar fuera del horario normal del negocio, de noche o en fin de semana. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal_ |

Dudas para el fundador:
- El nombre Notario público choca con la ley de PA para quien no es abogado: ¿se llama Notary public o Notarización de documentos?

### NEG-PRO-16 · Apostilla y legalización / Apostille & document legalization

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de documento (acta, diploma, contrato), nunca el documento, País del documento, del consulado o del envío, Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** atiende espanol, notary pa, entrega mismo dia, presupuesto escrito, traductor ata
**Quien atiende:** Gestor de documentos / Document specialist
_Cotizar porque el costo depende del documento y de cuántos son; la tarifa del gobierno va aparte y no es asesoría legal._
**Sensible:** Apostillar y legalizar es un trámite, no asesoría legal (no_legal); no se promete que una oficina o país acepte el documento y la tarifa del gobierno nunca pasa por To'Latino.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Apostilla** | **Apostille** | | | |
| 1 | Apostilla del estado de PA | Pennsylvania apostille | Gestión de la apostilla del Departamento de Estado de Pensilvania para usar tus documentos en otro país; la tarifa va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: apostillar |
| 2 | Apostilla de acta de nacimiento o matrimonio | Birth or marriage certificate apostille | Gestión de la apostilla de un acta de Pensilvania para usarla fuera de Estados Unidos; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| 3 | Apostilla de diploma y certificado de notas | Diploma and transcript apostille | Gestión de la apostilla de tu diploma o certificado de notas, con la notarización previa que pida la escuela. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| 4 | Apostilla de antecedentes penales | Police record check apostille | Gestión de la apostilla del reporte de antecedentes de la Policía Estatal de Pensilvania; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| 5 | Apostilla de documentos de otro estado | Out-of-state apostille | Gestión de la apostilla de documentos emitidos en otro estado, como Nueva York o Nueva Jersey; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| 6 | Apostilla federal (FBI y otros) | Federal apostille (FBI and others) | Gestión de la apostilla federal para reportes del FBI y otros documentos federales; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; Elige plazo · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| | **Legalización y apoyo** | **Legalization and support** | | | |
| 7 | Legalización consular | Consular legalization | Trámite para que el consulado de tu país legalice un documento que no entra en el convenio de apostilla; la tarifa va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de documentos; ¿Qué consulado tiene que legalizar el documento? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ |
| 8 | Notarización de firma | Signature notarization | Notarización de tu firma ante un notary public con comisión en Pensilvania; llevas tu identificación con foto vigente. | Sin cita (walk; ya en código; mostrador) | Elige número de firmas · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 9 | Traducción certificada | Certified translation | Traducción de tu documento con certificado de exactitud firmado por el traductor, sin prometer que cada oficina la acepte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige largo del documento; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |

### NEG-PRO-17 · Traducción e interpretación / Translation & interpretation

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** De qué idioma a cuál, Tipo de documento (acta, diploma, contrato), nunca el documento (opcional), Cuántas páginas (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), País del documento, del consulado o del envío (opcional)
**Datos del negocio:** atiende espanol, traductor ata, entrega mismo dia, video telefono, presupuesto escrito, fin de semana
**Quien atiende:** Traductor / Translator
_Cotizar porque el costo cambia con el idioma, las páginas y la urgencia; traducir no es asesoría legal._
**Sensible:** Traducir no es asesoría (no_legal); certificada significa con certificado de exactitud del traductor y no se promete que una oficina la acepte.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Traducción de documentos** | **Document translation** | | | |
| 1 | Traducción certificada | Certified translation | Traducción de tu documento con certificado de exactitud firmado por el traductor, sin prometer que cada oficina la acepte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige largo del documento; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 2 | Traducción de acta de nacimiento o matrimonio | Birth or marriage certificate translation | Traducción de tu acta de nacimiento o de matrimonio con sus sellos y notas, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 3 | Traducción por página | Translation by the page | Traducción sencilla de tus documentos de un idioma a otro, por página y con el formato del original. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 4 | Traducción de carta o contrato | Letter or contract translation | Traducción de una carta, un contrato o un aviso para que entiendas qué dice, sin explicar su efecto legal. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige largo del documento; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 5 | Traducción de antecedentes penales | Police record translation | Traducción de tu certificado de antecedentes penales para un trámite, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 6 | Traducción de diploma y certificado de notas | Diploma and transcript translation | Traducción de tu diploma y de tu certificado de notas, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 7 | Traducción de licencia de conducir | Driver's license translation | Traducción de tu licencia de conducir de otro país, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Interpretación** | **Interpreting** | | | |
| 8 | Interpretación en una cita | Interpreting at an appointment | Intérprete que te acompaña en una cita de escuela, oficina, trabajo o médica para traducir en el momento. | Por hora (hora; ya en código; horas estimadas) · 60 | Elige tiempo de interpretación; ¿Qué tipo de cita es y a qué hora? · _Aviso fijo: No es asesoría legal_ |
| 9 | Interpretación por teléfono | Phone interpreting | Intérprete por llamada para hablar con una oficina, escuela o negocio mientras tú estás en la línea. | Por hora (hora; ya en código; horas estimadas) · 30 | _Aviso fijo: No es asesoría legal, También por video o teléfono (svc_attrs.rem)_ |

Dudas para el fundador:
- ¿Se excluye la interpretación en corte y en el hospital, que deben dar gratis con intérprete certificado?

### NEG-PRO-18 · Traducción certificada / Certified document translation

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** De qué idioma a cuál, Tipo de documento (acta, diploma, contrato), nunca el documento, Cuántas páginas (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), País del documento, del consulado o del envío (opcional)
**Datos del negocio:** traductor ata, atiende espanol, entrega mismo dia, presupuesto escrito, fin de semana
**Quien atiende:** Traductor / Translator
_Cotizar porque el costo cambia con el idioma, las páginas y la urgencia; certificada es con certificado de exactitud del traductor, sin prometer que una oficina la acepte._
**Sensible:** Traducir no es asesoría legal (no_legal); no se promete que una oficina acepte la traducción. Si el negocio la firma como ATA, necesita esa certificación verificada.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Por documento** | **By document** | | | |
| 1 | Traducción certificada por página | Certified translation by the page | Traducción de tus documentos por página y con el formato del original, con certificado de exactitud del traductor. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | Elige idioma; Elige entrega; ¿Para qué trámite la necesitas: inmigración, escuela u otro? · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 2 | Traducción de acta de nacimiento o matrimonio | Birth or marriage certificate translation | Traducción de tu acta de nacimiento o de matrimonio con sus sellos y notas, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 3 | Traducción de antecedentes penales | Police record translation | Traducción de tu certificado de antecedentes penales para un trámite, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 4 | Traducción de diploma y certificado de notas | Diploma and transcript translation | Traducción de tu diploma y de tu certificado de notas, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 5 | Traducción de acta de divorcio o defunción | Divorce or death certificate translation | Traducción de un acta de divorcio o de defunción, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 6 | Traducción de documentos de corte | Court document translation | Traducción de sentencias, citaciones y otros documentos de corte, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige idioma; Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 7 | Traducción de récord de vacunas | Vaccination record translation | Traducción de la tarjeta o cartilla de vacunas de otro país para la escuela, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cartilla de vacunación |
| 8 | Traducción de licencia de conducir | Driver's license translation | Traducción de tu licencia de conducir de otro país, con certificado de exactitud del traductor. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige entrega · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Paquetes** | **Packages** | | | |
| 9 | Paquete de inmigración | Immigration package | Traducción en un solo pedido de los documentos que suelen pedir los trámites de inmigración, con certificado de exactitud. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; Elige entrega; ¿Qué documentos van en tu paquete: actas, antecedentes, diplomas? · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: traducciones para USCIS |
| | **Extras** | **Add-ons** | | | |
| 10 | Copia adicional del certificado | Extra copy of the certificate | Complemento con una copia más de la traducción y de su certificado de exactitud firmado. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Aviso fijo: No es asesoría legal_ |
| 11 | Notarización del certificado del traductor | Notarization of the translator certificate | Complemento con la firma del traductor en su certificado notarizada ante un notary public. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal_ |

## Familia · Impuestos, contabilidad y empresa

### NEG-PRO-19 · Contador / Accountant

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional), Tipo de negocio y cuántos empleados (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** cpa, ptin, enrolled agent, atiende espanol, video telefono, todo el ano, planes mensuales, presupuesto escrito
**Quien atiende:** Contador / Accountant
_Cita, porque el contador atiende por reunión; mezcla honorario fijo, plan mensual y horas, y se cotizan los años atrasados que no tienen precio antes de ver los papeles._
**Sensible:** Toda declaración firmada lleva licencia (PTIN) y la representación ante el IRS pide credencial vigente; nunca se promete reembolso ni monto, y no se piden Seguro Social, ITIN ni ingresos en cifras.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta con el contador | Consultation with the accountant | Primera reunión para revisar tu situación de impuestos o de contabilidad y explicarte los pasos. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Es para impuestos personales o de tu negocio? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: asesoría contable |
| | **Impuestos** | **Taxes** | | | |
| 2 | Declaración personal 1040 | Personal tax return (1040) | Preparación y presentación de tu declaración personal de impuestos federales, con tus papeles del año. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige tipo de ingresos; ¿Tuviste otros ingresos además de tu trabajo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes personales |
| 3 | Declaración de negocio propio | Self-employed tax return | Preparación de tu declaración cuando tienes un negocio propio, con sus ingresos y gastos incluidos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tamaño del negocio; ¿Llevas tus libros o traes los recibos sueltos? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes de negocio |
| 4 | Declaración de corporación o sociedad | Corporate or partnership tax return | Preparación de la declaración de tu LLC, corporación o sociedad con los libros del año. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 120 | Elige tamaño del negocio; ¿Tu empresa es LLC, corporación S o sociedad? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes de corporación |
| 5 | Pagos estimados trimestrales | Quarterly estimated payments | Cálculo y preparación de los pagos de impuestos que haces cada trimestre como trabajador independiente. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Cuándo hiciste tu último pago trimestral? · también: taxes trimestrales |
| 6 | Años atrasados | Prior-year tax returns | Preparación de declaraciones de años anteriores que no presentaste, año por año y con tus papeles. | Se cotiza (cotiza; ya en código; total por escrito) | Elige años; ¿Qué años te faltan por presentar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: declaración atrasada |
| | **Contabilidad** | **Accounting** | | | |
| 7 | Contabilidad mensual | Monthly bookkeeping | Registro mensual de ingresos y gastos de tu negocio, con reporte al cierre de cada mes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Plan por mes (svc_attrs.mes)_ · también: libros |
| 8 | Formularios W-2 y 1099 | W-2 and 1099 forms | Preparación y envío de los formularios W-2 de tus empleados y 1099 de tus contratistas al cierre del año. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige cantidad de formularios · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: w2 1099 |
| 9 | Cierre contable de fin de año | Year-end accounting close | Revisión y cierre de los libros de tu negocio al terminar el año, listos para tu declaración. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tamaño del negocio; ¿Quién llevó tus libros durante el año? · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cierre de año |
| | **Representación** | **Representation** | | | |
| 10 | Representación ante el IRS | IRS representation | Representación ante el IRS en una revisión, cobro o carta, por horas y con tu autorización por escrito. | Por hora (hora; ya en código; horas estimadas) · 60 | ¿Recibiste una carta del IRS y de qué fecha es? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: auditoría |

Dudas para el fundador:
- ¿La representación ante el IRS se publica solo con CPA, enrolled agent o abogado verificado, y no con PTIN solo?

### NEG-PRO-20 · Preparación de impuestos / Tax preparation

**Botón:** Pedir cita (también Cómo llegar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional), Para cuántas personas (sin nombres ni edades) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** ptin, caa irs, enrolled agent, atiende espanol, sin cita, fin de semana, todo el ano, video telefono
**Quien atiende:** Preparador de impuestos / Tax preparer
_Cita y Cómo llegar, porque la gente va a la oficina con sus papeles; precio fijo en lo sencillo, desde en lo que cambia con los ingresos y se cotizan los años atrasados._
**Sensible:** Toda declaración lleva licencia (PTIN); se nombra el ITIN solo con su aviso, nunca se promete reembolso ni monto y no se ofrece préstamo sobre el reembolso.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Declaraciones** | **Tax returns** | | | |
| 1 | Declaración sencilla (W-2) | Simple tax return (W-2) | Preparación de tu declaración de impuestos cuando solo tienes ingresos de empleo con formulario W-2. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Declaras por tu cuenta o junto con tu pareja? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes |
| 2 | Declaración con dependientes | Tax return with dependents | Preparación de tu declaración con dependientes, para revisar los créditos y la forma de declarar que te corresponden. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige dependientes; ¿Cuántos dependientes vas a declarar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes con hijos |
| 3 | Declaración por cuenta propia (1099) | Self-employed return (1099) | Preparación de tu declaración si trabajas por tu cuenta y recibes formularios 1099 o te pagan directo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 75 | Elige tipo de ingresos; ¿Llevas un registro de tus ingresos y gastos? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: trabajador independiente |
| 4 | Declaración con ITIN | Tax return with an ITIN | Preparación de tu declaración de impuestos con ITIN; el ITIN no da permiso de trabajo ni estatus migratorio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige para quién; ¿Declaras por tu cuenta o junto con tu pareja? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: taxes con itin |
| 5 | Declaración de negocio propio | Self-employed tax return | Preparación de tu declaración cuando tienes un negocio propio, con sus ingresos y gastos incluidos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tamaño del negocio; ¿Llevas tus libros o traes los recibos sueltos? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes de negocio |
| 6 | Declaración con propiedad de renta | Tax return with rental property | Preparación de tu declaración con los ingresos y gastos de una propiedad que rentas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | ¿Cuántas propiedades rentas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes de renta |
| | **Atrasados y correcciones** | **Past-due and corrections** | | | |
| 7 | Años atrasados | Prior-year tax returns | Preparación de declaraciones de años anteriores que no presentaste, año por año y con tus papeles. | Se cotiza (cotiza; ya en código; total por escrito) | Elige años; ¿Qué años te faltan por presentar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: declaración atrasada |
| 8 | Enmienda (1040-X) | Amended return (1040-X) | Corrección de una declaración que ya presentaste, para cambiar datos o agregar lo que faltó. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige años; ¿De qué años son las declaraciones que quieres corregir? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: corregir taxes |
| 9 | Respuesta a una carta del IRS | Response to an IRS letter | Revisión de la carta que recibiste del IRS y preparación de la respuesta por escrito. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | ¿De qué fecha es la carta y tiene fecha límite? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: carta del IRS |
| 10 | Extensión de plazo (4868) | Filing extension (4868) | Presentación de la extensión para declarar después de la fecha límite; la extensión no da más plazo para pagar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 20 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: extensión |
| | **Consultas** | **Consultations** | | | |
| 11 | Consulta de impuestos | Tax consultation | Reunión para resolver tus dudas de impuestos antes de declarar o después de recibir una carta. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Es la primera vez que declaras en Estados Unidos? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: asesoría de taxes |
| | **Extras** | **Add-ons** | | | |
| 12 | Declaración de otro estado o de Puerto Rico | Out-of-state or Puerto Rico return | Declaración adicional de otro estado o planilla de Puerto Rico cuando trabajaste o viviste fuera de Pensilvania en el año. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 | ¿Dónde trabajaste o viviste fuera de Pensilvania? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: taxes de otro estado, planilla de Hacienda |
| 13 | Declaración local de Pensilvania (EIT) | Pennsylvania local earned income tax (EIT) | Declaración del impuesto local sobre ingresos de tu municipio en Pensilvania, junto con tu declaración. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 20 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: impuesto local |

Dudas para el fundador:
- ¿Se incluye Pago a plazos con el IRS, o queda fuera por tocar deudas?

### NEG-PRO-21 · Solicitud de ITIN / ITIN application

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional), Para cuántas personas (sin nombres ni edades) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional), País del documento, del consulado o del envío (opcional)
**Datos del negocio:** caa irs, ptin, atiende espanol, video telefono, fin de semana, todo el ano
**Quien atiende:** Agente de ITIN / ITIN agent
_Cita, porque el ITIN se tramita con los documentos en mano; cinco a ocho sugeridos alcanzan, porque es un solo trámite con sus variantes._
**Sensible:** Solo con agente certificador del IRS (CAA) verificado se publica la solicitud con verificación de documentos; todo servicio dice que el ITIN no da permiso de trabajo ni estatus migratorio; nunca se pide el número de ITIN ni el estatus.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Solicitud y renovación** | **Application and renewal** | | | |
| 1 | Solicitud de ITIN | ITIN application | Solicitud de ITIN con el W-7 y revisión de tus documentos por agente certificador; el ITIN no da permiso de trabajo ni estatus migratorio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | ¿Es la primera vez que pides un ITIN? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: itin nuevo |
| 2 | Renovación de ITIN | ITIN renewal | Renovación de tu ITIN cuando venció o no lo usaste; el ITIN no da permiso de trabajo ni estatus migratorio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige para quién; ¿Ya recibiste la carta del IRS de renovación? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: itin vencido |
| 3 | ITIN para cónyuge o hijos | ITIN for spouse or children | Solicitud de ITIN para tu familia junto con tu declaración; el ITIN no da permiso de trabajo ni estatus migratorio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 75 | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: itin familia |
| | **Papeles y declaración** | **Papers and tax return** | | | |
| 4 | Declaración con ITIN | Tax return with an ITIN | Preparación de tu declaración de impuestos con ITIN; el ITIN no da permiso de trabajo ni estatus migratorio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige para quién; ¿Declaras por tu cuenta o junto con tu pareja? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: taxes con itin |
| 5 | Revisión de documentos para el ITIN | ITIN document review | Revisión de los documentos para tu solicitud y de qué falta antes de enviarla; el ITIN no da permiso de trabajo ni estatus migratorio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | _Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: papeles itin |
| 6 | Paquete de ITIN para enviar por correo | ITIN package for mailing | Preparación del paquete del W-7 para que tú lo envíes al IRS por correo; el ITIN no da permiso de trabajo ni estatus migratorio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Lleva lista de documentos para traer (se muestra cuando exista el flujo), Aviso fijo: No es asesoría legal_ · también: itin por correo |
| | **Consultas** | **Consultations** | | | |
| 7 | Consulta sobre el ITIN | ITIN consultation | Reunión para explicarte para qué sirve el ITIN y qué pasos sigues; el ITIN no da permiso de trabajo ni estatus migratorio. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Necesitas el ITIN para declarar impuestos? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred), Aviso fijo: No es asesoría legal_ · también: itin informacion |

Dudas para el fundador:
- ¿Se publica el paquete del W-7 por correo en negocios sin agente certificador (CAA), o el ITIN solo con CAA verificado?

### NEG-PRO-22 · Contabilidad y libros / Bookkeeping

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional)
**Datos del negocio:** cpa, planes mensuales, presupuesto escrito, atiende espanol, video telefono, todo el ano
**Quien atiende:** Contador / Bookkeeper
_Cotizar, porque el trabajo depende del tamaño del negocio; los planes mensuales llevan la marca mensual y se cotiza la limpieza de libros atrasados._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Planes mensuales** | **Monthly plans** | | | |
| 1 | Contabilidad mensual | Monthly bookkeeping | Registro mensual de ingresos y gastos de tu negocio, con reporte al cierre de cada mes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Plan por mes (svc_attrs.mes)_ · también: libros |
| 2 | Conciliación de cuentas | Account reconciliation | Comparación mensual de los movimientos de tu banco y tarjeta con tus libros para corregir diferencias. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Plan por mes (svc_attrs.mes)_ · también: conciliación bancaria |
| 3 | Facturación y cobros | Invoicing and collections | Envío de tus facturas y seguimiento de lo que tus clientes te deben, cada mes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Plan por mes (svc_attrs.mes)_ · también: facturas |
| | **Configuración y limpieza** | **Setup and cleanup** | | | |
| 4 | Configuración de QuickBooks | QuickBooks setup | Instalación de QuickBooks para tu negocio, con tus cuentas, categorías y conexión al banco. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige paquete; ¿Ya usas algún programa de contabilidad? · también: quickbooks |
| 5 | Actualización de libros atrasados | Catch-up bookkeeping | Registro de los meses que quedaron sin anotar para dejar tus libros al día. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuántos meses tienes sin registrar? · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: libros atrasados |
| 6 | Revisión inicial de tus libros | Initial review of your books | Revisión de cómo llevas tus libros hoy para darte una cotización por escrito del trabajo que hace falta. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | _También por video o teléfono (svc_attrs.rem)_ · también: cotización |
| | **Reportes e impuestos** | **Reports and taxes** | | | |
| 7 | Reporte de ganancias y pérdidas | Profit and loss report | Reporte de lo que tu negocio ganó y gastó en el periodo que elijas, explicado en simple. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | también: estado de resultados |
| 8 | Declaración de impuesto de ventas | Sales tax return | Preparación y presentación de tu declaración de impuesto de ventas de Pensilvania cuando tu negocio vende productos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | ¿Cada cuánto presentas la declaración de ventas? · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: sales tax |
| | **Capacitación** | **Training** | | | |
| 9 | Capacitación en QuickBooks | QuickBooks training | Sesión para que aprendas a usar QuickBooks con los datos de tu propio negocio. | Por hora (hora; ya en código; horas estimadas) · 60 | _También por video o teléfono (svc_attrs.rem)_ · también: clases de quickbooks |

### NEG-PRO-23 · Nómina / Payroll

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional)
**Datos del negocio:** planes mensuales, presupuesto escrito, atiende espanol, video telefono, todo el ano, cpa
**Quien atiende:** Especialista en nómina / Payroll specialist
_Cotizar y plan mensual, porque el precio depende de cuántos empleados pagas; se dan pocos sugeridos porque es un solo trámite con sus formularios._
**Sensible:** Nómina toca datos de empleados: las preguntas no piden Seguro Social, sueldos en cifras ni nombres de empleados.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Nómina** | **Payroll** | | | |
| 1 | Nómina semanal o quincenal | Weekly or biweekly payroll | Cálculo de la nómina de tus empleados cada semana o cada dos semanas, con sus recibos de pago. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio; ¿Pagas cada semana o cada dos semanas? · _Plan por mes (svc_attrs.mes)_ · también: payroll |
| | **Impuestos y formularios** | **Taxes and forms** | | | |
| 2 | Declaración trimestral de impuestos de nómina | Quarterly payroll tax return | Preparación y presentación de las declaraciones trimestrales de impuestos de nómina de tu negocio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: 941 |
| 3 | Formularios W-2 y 1099 | W-2 and 1099 forms | Preparación y envío de los formularios W-2 de tus empleados y 1099 de tus contratistas al cierre del año. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige cantidad de formularios · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: w2 1099 |
| 4 | Cierre de nómina de fin de año | Year-end payroll close | Revisión y cierre de la nómina del año, con los totales listos para los formularios W-2. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige tamaño del negocio · también: cierre de año |
| | **Configuración** | **Setup** | | | |
| 5 | Configuración del sistema de nómina | Payroll system setup | Instalación de tu sistema de nómina con tus empleados, tipos de pago y cuentas del negocio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tamaño del negocio; ¿Ya pagas nómina con otro sistema? · también: configurar payroll |
| 6 | Alta de un empleado nuevo | New employee setup | Registro de un empleado nuevo en tu nómina, con los formularios de impuestos que se llenan al contratar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: nuevo empleado |
| 7 | Revisión de tu nómina actual | Review of your current payroll | Revisión de cómo pagas hoy a tus empleados para darte una cotización por escrito. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | _También por video o teléfono (svc_attrs.rem)_ · también: cotización |

Dudas para el fundador:
- ¿La nómina incluye pagar a los empleados con fondos del negocio, o solo calcular y declarar?

### NEG-PRO-24 · Formación de empresa y LLC / Business formation & LLC

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional)
**Datos del negocio:** atiende espanol, video telefono, presupuesto escrito, fin de semana, entrega mismo dia, todo el ano
**Quien atiende:** Asesor de empresas / Business advisor
_Cita, porque se llenan los datos del negocio en la reunión; precio fijo por trámite y la tarifa del estado va aparte. Sin acuerdo operativo, porque redactar documentos legales es de un abogado._
**Sensible:** Es trámite de oficina, no asesoría legal: lleva el aviso No es asesoría legal; no se redactan documentos legales ni se recomienda el tipo de empresa como consejo legal.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Abrir tu empresa** | **Starting your company** | | | |
| 1 | Formación de LLC en Pensilvania | LLC formation in Pennsylvania | Llenado y presentación del registro de tu LLC ante el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige paquete; Elige entrega; ¿A qué se va a dedicar tu negocio? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: formación de LLC |
| 2 | Número de empleador (EIN) | Employer ID number (EIN) | Solicitud de tu número de empleador ante el IRS, que no cobra por darlo, para abrir cuenta o contratar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Tu negocio ya está registrado como LLC? · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: ein |
| 3 | Registro de nombre comercial | Fictitious name registration | Registro del nombre con el que tu negocio atiende al público ante el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Qué nombre quieres usar para tu negocio? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: nombre del negocio |
| | **Después de abrir** | **After opening** | | | |
| 4 | Informe anual de la LLC | LLC annual report | Presentación del informe anual de tu LLC ante el estado de Pensilvania; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 20 | _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: annual report |
| 5 | Agente registrado por un año | Registered agent for one year | Servicio de agente registrado de tu empresa en Pensilvania por un año, con aviso de lo que llegue. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Aviso fijo: No es asesoría legal_ · también: registered agent |
| 6 | Cambio de datos de tu LLC | LLC information change | Presentación del cambio de dirección o de datos de tu LLC ante el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Qué dato de tu LLC cambió? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cambio de dirección |
| 7 | Cierre de una LLC | Closing an LLC | Presentación de la disolución de tu LLC ante el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cerrar empresa |
| | **Consultas** | **Consultations** | | | |
| 8 | Consulta para abrir tu negocio | Consultation to start your business | Reunión para ver tu idea, los pasos para abrir y qué registros hacen falta en Pensilvania. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Ya tienes local o vas a empezar desde casa? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred), Aviso fijo: No es asesoría legal_ · también: empezar negocio |

Dudas para el fundador:
- ¿Se ofrece Acuerdo operativo de la LLC como plantilla, o queda fuera porque redactarlo es práctica legal?

### NEG-PRO-25 · Licencias y permisos / Licenses & permits

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Dirección (a domicilio, terreno o evento) (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, video telefono, fin de semana, entrega mismo dia
**Quien atiende:** Gestor de licencias / License specialist
_Cita, porque se llenan los formularios con los datos del dueño; la tarifa de la ciudad o del estado va aparte con la marca gobierno._
**Sensible:** Es trámite de oficina, no asesoría legal: lleva el aviso No es asesoría legal; la tarifa del gobierno nunca pasa por To'Latino y no se asegura que la ciudad apruebe el permiso.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Licencias del negocio** | **Business licenses** | | | |
| 1 | Licencia de negocio de la ciudad | City business license | Llenado y presentación de la solicitud de licencia de tu negocio ante tu ciudad; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿En qué ciudad o municipio está tu negocio? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: license de negocio |
| 2 | Licencia de impuesto de ventas de Pensilvania | Pennsylvania sales tax license | Solicitud de tu licencia estatal para cobrar impuesto de ventas a tus clientes, con los datos de tu negocio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Qué vas a vender en tu negocio? · _Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: sales tax license |
| 3 | Registro de nombre comercial | Fictitious name registration | Registro del nombre con el que tu negocio atiende al público ante el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Qué nombre quieres usar para tu negocio? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: nombre del negocio |
| 4 | Renovación de licencia del negocio | Business license renewal | Renovación de la licencia de tu negocio antes de que venza, con la tarifa del gobierno aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 30 | ¿Cuándo vence tu licencia actual? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: renovar licencia |
| | **Permisos del local** | **Location permits** | | | |
| 5 | Permiso de ocupación del local | Certificate of occupancy | Solicitud del permiso de ocupación para abrir tu local ante la ciudad; la tarifa del gobierno va aparte. | Se cotiza (cotiza; ya en código; total por escrito) | _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: occupancy |
| 6 | Licencia de comida para restaurante o food truck | Food license for a restaurant or food truck | Solicitud de la licencia de alimentos de tu restaurante o food truck ante el condado o el estado; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿En qué condado está tu negocio? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: licencia de salud |
| 7 | Permiso de rótulo | Sign permit | Solicitud del permiso de la ciudad para colocar el rótulo de tu negocio; la tarifa del gobierno va aparte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | ¿El rótulo va en la pared o en un poste? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: permiso de letrero |
| 8 | Permiso de vendedor ambulante | Street vendor permit | Solicitud del permiso de la ciudad para vender en la calle o en eventos; la tarifa del gobierno va aparte. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Qué vas a vender y dónde? · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Aviso fijo: No es asesoría legal, Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: vendedor ambulante |
| | **Primer paso** | **First step** | | | |
| 9 | Lista de permisos que necesita tu negocio | List of permits your business needs | Revisión de tu tipo de negocio para decirte qué licencias y permisos pide tu ciudad. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | _También por video o teléfono (svc_attrs.rem), Aviso fijo: No es asesoría legal_ · también: qué permisos necesito |

### NEG-PRO-26 · Consultoría de negocios / Business consulting

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional)
**Datos del negocio:** atiende espanol, video telefono, presupuesto escrito, fin de semana, planes mensuales
**Quien atiende:** Consultor / Consultant
_Cita, porque se empieza con una conversación sobre el negocio; siete sugeridos alcanzan, y lo que no tiene precio antes de ver el negocio se cotiza._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta para tu negocio | Business consultation | Primera reunión para entender tu negocio, lo que quieres lograr y por dónde empezar. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Tu negocio ya abrió o es una idea? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ · también: asesoría de negocios |
| 2 | Asesoría de negocio por hora | Business advice by the hour | Sesión de trabajo por horas para resolver un tema puntual de tu negocio. | Por hora (hora; ya en código; horas estimadas) · 60 | ¿Qué tema quieres trabajar? · _También por video o teléfono (svc_attrs.rem)_ · también: consultoría por hora |
| | **Planes y números** | **Plans and numbers** | | | |
| 3 | Plan de negocio | Business plan | Plan de negocio escrito con tu idea, tus clientes, tus costos y tus metas. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Para qué necesitas el plan? · también: business plan |
| 4 | Proyección de flujo de caja | Cash flow projection | Cálculo mes por mes de lo que entra y sale de tu negocio para planear los próximos meses. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige años · también: flujo de efectivo |
| 5 | Análisis de costos y precios | Cost and pricing analysis | Revisión de tus costos para ver si los precios que cobras dejan ganancia. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | ¿Vendes productos, servicios o las dos cosas? · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: cuánto cobrar |
| 6 | Paquete para un préstamo de negocio | Business loan package | Preparación de los papeles de tu negocio para presentarlos a un banco o prestamista. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Para qué quieres el préstamo? · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: préstamo para negocio |
| 7 | Estudio de mercado local | Local market study | Estudio de tus clientes y competidores en tu ciudad para decidir dónde y cómo vender. | Se cotiza (cotiza; ya en código; total por escrito) | ¿En qué ciudad quieres vender? · también: competencia |

## Familia · Seguros, dinero y crédito

### NEG-PRO-27 · Seguros de auto / Insurance agent – auto

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Año, marca y modelo (seguro de auto) (opcional), Qué quieres asegurar (auto, casa, renta, vida, negocio), sin datos médicos (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** licencia seguros, agente independiente, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Agente de seguros / Insurance agent
_Cotizar, porque el precio de una póliza no existe hasta comparar compañías; la primera cotización lleva las dos opciones de cobertura y el número de conductores._
**Sensible:** Todo servicio lleva licencia de seguros; no se piden licencia de conducir, fecha de nacimiento ni historial de multas en la app, y no se promete un precio ni la aprobación.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Cotizaciones** | **Quotes** | | | |
| 1 | Cotización de seguro de auto | Auto insurance quote | Cotización de una póliza de seguro de auto con un agente con licencia, comparando coberturas y deducibles. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de cobertura; Elige conductores en la póliza; ¿Tienes seguro de auto hoy? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: seguro de carro |
| 2 | Comparar cotizaciones de seguro | Compare insurance quotes | Cita para ver varias cotizaciones de seguro de auto lado a lado, con cobertura, deducible y condiciones de cada una. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Traes la cotización o la póliza que ya tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |
| 3 | Cobertura completa para carro financiado | Full coverage for a financed car | Explicación de la cobertura que el prestamista suele pedir en un carro financiado y cómo se arma la póliza. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Qué prestamista financia el carro? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Seguro para tu primer carro | Insurance for your first car | Orientación para armar la primera póliza de seguro de auto: qué cubre cada parte y cuál es la cobertura mínima en PA. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Ya elegiste el carro que vas a comprar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Seguro para conductores de Uber y Lyft | Insurance for Uber and Lyft drivers | Cotización de la cobertura que se suma a tu póliza de auto cuando manejas con una aplicación de viajes. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Con qué aplicación manejas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | GAP | GAP coverage | Cobertura de la diferencia entre lo que se debe del préstamo y el valor del carro en una pérdida total; no es obligatoria para comprar. | Se cotiza (cotiza; ya en código; total por escrito) | ¿El carro se financia con el dealer o con otro prestamista? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Trámites y revisión** | **Paperwork and review** | | | |
| 7 | Certificado SR-22 | SR-22 certificate | Trámite del certificado SR-22 que la aseguradora presenta cuando otro estado te lo pide tras una suspensión. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya tienes una póliza de seguro vigente? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: SR22 |
| 8 | Comprobante de seguro para entregar el carro | Proof of insurance for delivery | Ayuda para obtener el comprobante de seguro que se entrega al dealer antes de llevarte el carro. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 20 | ¿Cuándo piensas recoger el carro? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 9 | Cambio de carro en tu póliza | Change of car on your policy | Se agrega el carro nuevo a tu póliza y se quita el anterior, con la cobertura al día. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya tienes el carro nuevo o todavía lo estás buscando? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 10 | Revisión de tu póliza actual | Review of your current policy | Lectura de la póliza de seguro que ya tienes para explicar coberturas, deducibles y lo que no incluye. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Traes la póliza o la página de coberturas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |

Dudas para el fundador:
- ¿Se deja el SR-22, que Pensilvania no pide pero otros estados sí?
- ¿Se permite anunciar seguro de auto sin Seguro Social, o se deja a cada compañía?

### NEG-PRO-28 · Seguros de casa y renta / Insurance agent – home & renters

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Qué quieres asegurar (auto, casa, renta, vida, negocio), sin datos médicos (opcional), Dirección (a domicilio, terreno o evento) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia seguros, agente independiente, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Agente de seguros / Insurance agent
_Cotizar, porque cada póliza se arma con la casa y las pertenencias; los comprobantes para el arrendador o el cierre no llevan precio y son gratis._
**Sensible:** Todo servicio lleva licencia de seguros; no se promete precio, aprobación de la póliza ni pago de un reclamo.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Cotizaciones** | **Quotes** | | | |
| 1 | Seguro de renta (renters) | Renters insurance | Cotización de un seguro que cubre tus pertenencias y tu responsabilidad cuando rentas casa o apartamento. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de vivienda; ¿Para cuándo necesitas la póliza? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: seguro de inquilino |
| 2 | Seguro de casa | Homeowners insurance | Cotización de un seguro para tu casa que cubre la estructura, tus pertenencias y la responsabilidad civil. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Ya tienes la casa o estás por comprarla? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 3 | Seguro de condominio | Condo insurance | Cotización de un seguro para el interior de tu condominio y tus pertenencias, junto al seguro del edificio. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Seguro para propiedad de renta | Landlord insurance | Cotización de un seguro para una casa o apartamento que rentas a otras personas, con cobertura de la propiedad y responsabilidad. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuántas unidades tiene la propiedad? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Seguro de inundación | Flood insurance | Cotización de un seguro contra daños por inundación, que una póliza de casa estándar no incluye. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Trámites y revisión** | **Paperwork and review** | | | |
| 6 | Comprobante de seguro de renta para tu arrendador | Renters insurance proof for your landlord | Se prepara el certificado de tu seguro de renta para entregarlo a tu arrendador o a la administración del edificio. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 7 | Comprobante de seguro de casa para el cierre | Home insurance proof for closing | Se prepara el comprobante de la póliza de casa que pide el prestamista antes del cierre de compra. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) | ¿Cuál es la fecha del cierre? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 8 | Revisión de tu póliza de casa | Review of your home policy | Lectura de tu póliza de casa o de renta para explicar coberturas, deducibles y lo que no incluye. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Traes la póliza o la página de coberturas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |

### NEG-PRO-29 · Seguros de vida y salud / Insurance agent – life & health

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Qué quieres asegurar (auto, casa, renta, vida, negocio), sin datos médicos (opcional), Para cuántas personas (sin nombres ni edades) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia seguros, agente independiente, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Agente de seguros / Insurance agent
_Cotizar, porque la prima de vida y salud depende de cada persona; Medicare y el mercado van como orientación sin costo de un agente con licencia._
**Sensible:** Licencia de seguros en todo; nunca se piden datos de salud, diagnósticos, medicinas ni fecha de nacimiento en la app, y Medicare y ACA son solo orientación.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Vida** | **Life** | | | |
| 1 | Seguro de vida a término | Term life insurance | Cotización de un seguro de vida por un plazo de años, con los beneficiarios que tú escojas. | Se cotiza (cotiza; ya en código; total por escrito) | Elige plazo del seguro; ¿Es para ti, para tu pareja o para los dos? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 2 | Seguro de gastos finales | Final expense insurance | Cotización de un seguro de vida de monto pequeño para cubrir el funeral y otros gastos finales. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Es para ti o para un familiar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: seguro de funeral |
| 3 | Seguro de vida permanente | Whole life insurance | Cotización de un seguro de vida que dura toda la vida y acumula valor en efectivo. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: vida entera |
| 4 | Revisión de tu seguro de vida actual | Review of your current life insurance | Lectura de tu póliza de vida actual para revisar la cobertura y los beneficiarios, y ver si necesita cambios. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |
| | **Salud y Medicare** | **Health and Medicare** | | | |
| 5 | Plan de salud del mercado (ACA) | Marketplace health plan (ACA) | Orientación para comparar los planes de Pennie, el mercado de salud de Pensilvania, e inscribirte en el periodo que toca. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 45 | Elige para quién; ¿Cuándo termina tu cobertura actual, si tienes una? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ · también: Obamacare, Pennie |
| 6 | Orientación sobre Medicare | Medicare guidance | Explicación de las partes de Medicare y de los planes disponibles, para que elijas con calma. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 45 | ¿Es para ti o para un familiar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |
| 7 | Inscripción en periodo especial | Special enrollment | Ayuda para inscribirte en un plan de salud fuera de la inscripción abierta, por ejemplo tras perder la cobertura del trabajo. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 45 | Elige para quién; ¿Cuándo pasó el cambio que te permite inscribirte? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 8 | Seguro dental y de visión | Dental and vision insurance | Cotización de un plan dental y de visión, solo o junto con tu plan de salud. | Se cotiza (cotiza; ya en código; total por escrito) | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |

Dudas para el fundador:
- ¿Se agrega seguro de repatriación de restos, que muchas agencias venden, o queda en gastos finales?
- ¿Se exige al agente la certificación anual de Medicare y el registro del mercado ACA, además de la licencia?

### NEG-PRO-30 · Seguros comerciales / Commercial & business insurance

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Qué quieres asegurar (auto, casa, renta, vida, negocio), sin datos médicos (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia seguros, agente independiente, atiende espanol, video telefono, presupuesto escrito, entrega mismo dia
**Quien atiende:** Agente de seguros / Insurance agent
_Cotizar, porque toda póliza de negocio se cotiza con el tipo de negocio y el tamaño; el certificado se pide mucho y por eso va aparte._
**Sensible:** Licencia de seguros en todo; sin precio ni aprobación prometida y sin pedir ingresos del negocio en cifras.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Pólizas** | **Policies** | | | |
| 1 | Responsabilidad civil general | General liability insurance | Cotización de un seguro que cubre reclamos de terceros por lesiones o daños causados por tu negocio. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio; ¿Qué tipo de negocio tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 2 | Seguro de compensación laboral | Workers compensation insurance | Cotización del seguro que cubre a tus empleados si se lastiman en el trabajo. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio; ¿Qué tipo de negocio tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: workers comp |
| 3 | Paquete de seguro para negocio (BOP) | Business owners policy (BOP) | Cotización de un paquete que junta responsabilidad civil y propiedad del negocio en una sola póliza. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Seguro de auto comercial | Commercial auto insurance | Cotización de seguro para los carros y camionetas que usas en tu negocio. | Se cotiza (cotiza; ya en código; total por escrito) | Elige conductores en la póliza; ¿Cuántos vehículos usas en el negocio? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Seguro para contratistas | Contractor insurance | Cotización de cobertura para contratistas y oficios, con responsabilidad civil y certificados para los trabajos. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio; ¿Qué oficio haces? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | Seguro para restaurante | Restaurant insurance | Cotización de cobertura para restaurantes, cafeterías y puestos de comida, con propiedad y responsabilidad civil. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 7 | Seguro de propiedad comercial | Commercial property insurance | Cotización de un seguro para el local, el equipo y el inventario de tu negocio. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Rentas el local o es tuyo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Certificados y revisión** | **Certificates and review** | | | |
| 8 | Certificado de seguro (COI) | Certificate of insurance (COI) | Se prepara el certificado de la póliza que tienes con la agencia para el cliente, propietario o contratista que lo pide. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) | ¿A quién hay que listar en el certificado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 9 | Revisión de las pólizas de tu negocio | Review of your business policies | Lectura de tus pólizas actuales para explicar coberturas y deducibles, y ver qué le falta a tu negocio. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |

Dudas para el fundador:
- ¿Se publica el seguro de licor para restaurantes y bares en este catálogo?

### NEG-PRO-31 · Envío de dinero y remesas / Money transfer & remittances

**Botón:** Cómo llegar (también Llamar)
**Se le pide al cliente:** País del documento, del consulado o del envío (opcional)
**Datos del negocio:** transmisor licencia, transmisores, atiende espanol, sin cita, fin de semana, entrega mismo dia
**Quien atiende:** Agente / Agent
_Cómo llegar, porque el envío se hace en el mostrador sin cita; todo es sin cita y el negocio publica sus tarifas cuando exista ese flujo._
**Sensible:** Licencia de transmisor de dinero o agente de un transmisor con licencia antes de publicar; sin tarifas ni tipo de cambio en el catálogo y sin pedir quién recibe ni cuánto envías.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Envíos** | **Transfers** | | | |
| 1 | Envío de dinero sin cita | Walk-in money transfer | Envío de dinero a otro país en el mostrador, sin cita, con comprobante al momento. | Sin cita (walk; ya en código; mostrador) | Elige país de destino · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: remesa |
| 2 | Cobro de dinero recibido | Money transfer pickup | Pago en el mostrador de un envío de dinero que te mandaron, con el código que te dieron. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 3 | Envío a cuenta de banco | Transfer to a bank account | Envío de dinero para depositarlo en una cuenta de banco en otro país, con comprobante al momento. | Sin cita (walk; ya en código; mostrador) | Elige país de destino · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Envío con entrega a domicilio | Home delivery transfer | Envío de dinero que se entrega en la casa de quien lo recibe, en los países donde el servicio está disponible. | Sin cita (walk; ya en código; mostrador) | Elige país de destino · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Giros y recargas** | **Money orders and top-ups** | | | |
| 5 | Giro postal (money order) | Money order | Giro postal para pagar una cuenta o mandar dinero, comprado en el mostrador. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | Recarga de celular internacional | International phone top-up | Recarga de saldo al celular de un familiar en otro país, hecha en el mostrador. | Sin cita (walk; ya en código; mostrador) | Elige país de destino |
| | **Después del envío** | **After sending** | | | |
| 7 | Seguimiento de un envío | Transfer tracking | Consulta del estado de un envío de dinero que ya hiciste, con tu comprobante. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) | ¿Cuándo hiciste el envío? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 8 | Cancelación o corrección de un envío | Transfer cancellation or correction | Cambio de los datos de un envío o solicitud de cancelación, mientras la compañía lo permita. | Sin cita (walk; ya en código; mostrador) | ¿Cuándo hiciste el envío? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |

### NEG-PRO-32 · Cambio de cheques / Check cashing

**Botón:** Cómo llegar (también Llamar)
**Datos del negocio:** licencia cambio cheques, atiende espanol, sin cita, fin de semana, entrega mismo dia
**Quien atiende:** Cajero / Teller
_Cómo llegar, porque todo se hace en el mostrador; cada tipo de cheque lleva su porcentaje por escrito, que nunca se cobra en la app._
**Sensible:** Licencia de cambio de cheques antes de publicar; sin tarifas en el catálogo y sin pedir cuentas de banco ni el monto del cheque.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Cheques** | **Checks** | | | |
| 1 | Cambio de cheque de nómina | Payroll check cashing | Cambio de tu cheque de nómina por efectivo en el mostrador, con tu identificación. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: cheque del trabajo |
| 2 | Cambio de cheque del gobierno | Government check cashing | Cambio en efectivo de cheques de beneficios, de pensión o de otras oficinas del gobierno. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: cheque de beneficios |
| 3 | Cambio de cheque de reembolso de impuestos | Tax refund check cashing | Cambio en efectivo del cheque de reembolso de impuestos, con tu identificación. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: refund |
| 4 | Cambio de cheque personal o de empresa | Personal or business check cashing | Cambio en efectivo de un cheque personal o de una empresa, revisado en el mostrador. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Cambio de cheque de caja o giro postal | Cashier check or money order cashing | Cambio en efectivo de un cheque de caja o de un giro postal, revisado en el mostrador. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Giros** | **Money orders** | | | |
| 6 | Giro postal (money order) | Money order | Giro postal para pagar una cuenta o mandar dinero, comprado en el mostrador. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |

### NEG-PRO-33 · Pago de servicios / Bill payment services

**Botón:** Cómo llegar (también Llamar)
**Datos del negocio:** transmisor licencia, atiende espanol, sin cita, fin de semana, entrega mismo dia
**Quien atiende:** Cajero / Teller
_Cómo llegar, porque se paga en el mostrador sin cita; la lista es corta y sin relleno, y cada negocio activa solo las compañías con las que trabaja._
**Sensible:** Cobrar facturas para otros se hace con licencia de transmisor; sin tarifas en el catálogo y sin pedir números de cuenta ni de tarjeta en la app.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Facturas** | **Bills** | | | |
| 1 | Pago de luz, gas o agua | Utility bill payment | Pago en el mostrador de tu factura de luz, gas o agua, con el recibo que te dan al momento. | Sin cita (walk; ya en código; mostrador) | ¿Con qué compañía es la factura? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: pago de utilities |
| 2 | Pago de teléfono, internet o cable | Phone, internet or cable bill payment | Pago en el mostrador de tu factura de teléfono, internet o cable, con comprobante. | Sin cita (walk; ya en código; mostrador) | ¿Con qué compañía es la factura? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 3 | Pago de tarjeta o de préstamo | Credit card or loan payment | Pago en el mostrador de la cuenta de tu tarjeta de crédito o de un préstamo, con comprobante. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Pago de la cuota del seguro | Insurance premium payment | Pago en el mostrador de la cuota de tu seguro de auto, casa o vida, con comprobante. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Giros y recargas** | **Money orders and top-ups** | | | |
| 5 | Recarga de celular | Phone top-up | Recarga de saldo a un celular prepago, hecha en el mostrador. | Sin cita (walk; ya en código; mostrador) | ¿De qué compañía es el celular? |
| 6 | Giro postal (money order) | Money order | Giro postal para pagar una cuenta o mandar dinero, comprado en el mostrador. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Pagos al municipio** | **Municipal payments** | | | |
| 7 | Pago de cuentas del municipio | Municipal bill payment | Pago en el mostrador de una cuenta del municipio, como agua, basura o impuesto de propiedad. | Sin cita (walk; ya en código; mostrador) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Aviso fijo: No es asesoría legal_ |

Dudas para el fundador:
- ¿Se deja el pago de cuentas del municipio, que no todas las oficinas aceptan por terceros?

### NEG-PRO-34 · Asesor financiero / Financial advisor

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Oficina, video o teléfono (opcional), Para cuántas personas (sin nombres ni edades) (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional)
**Datos del negocio:** licencia asesor, atiende espanol, video telefono, fin de semana, planes mensuales, presupuesto escrito
**Quien atiende:** Asesor financiero / Financial advisor
_Cita, porque el asesor trabaja por reunión; con 7 servicios, sin relleno de productos de inversión que no se ofrecen en una cita._
**Sensible:** Asesorar sobre inversiones pide registro de asesor o corredor; sin promesas de ganancia ni rendimiento y sin pedir ingresos, deudas ni cuentas en cifras.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta con el asesor financiero | Consultation with the financial advisor | Primera reunión para revisar tus metas de dinero y explicarte los pasos para empezar a planear. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Cuál es tu meta principal: retiro, casa, estudios u otra? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| | **Retiro y ahorro** | **Retirement and savings** | | | |
| 2 | Plan de retiro | Retirement plan | Plan de ahorro para tu retiro, con las cuentas y los pasos que van con tu situación y tus metas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige para quién · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |
| 3 | Presupuesto y ahorro familiar | Family budget and savings | Armado de un presupuesto mensual y de una meta de ahorro para tu familia, por escrito. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige para quién · _También por video o teléfono (svc_attrs.rem)_ |
| 4 | Apertura de cuenta de retiro individual (IRA) | IRA opening | Apertura de una cuenta de retiro individual (IRA) y explicación de cómo funciona. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Ahorro para la universidad (529) | College savings (529) | Plan de ahorro para los estudios de tus hijos, con las cuentas de educación que existen. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Deudas e inversiones** | **Debt and investments** | | | |
| 6 | Plan para pagar deudas | Debt payoff plan | Orden de pagos y pasos para salir de tus deudas poco a poco, con un plan por escrito. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | _También por video o teléfono (svc_attrs.rem)_ |
| 7 | Revisión de tus inversiones | Investment review | Revisión de tus cuentas e inversiones actuales para ver si siguen de acuerdo con tus metas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem)_ |

Dudas para el fundador:
- ¿Qué registro se exige para retiro, IRA y 529: asesor registrado (SEC o estado) o Series 65 o 7?
- ¿El seguro de vida se permite aquí o queda solo en Seguros?

### NEG-PRO-35 · Reparación de crédito / Credit repair

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Oficina, video o teléfono (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional)
**Datos del negocio:** atiende espanol, video telefono, fin de semana, presupuesto escrito, planes mensuales
**Quien atiende:** Especialista en crédito / Credit specialist
_Cita, porque se empieza revisando el reporte contigo; 7 servicios, ninguno promete borrar nada y nada se cobra antes de hacer el trabajo (CROA)._
**Sensible:** Nunca cobrar por adelantado ni prometer borrar lo que es correcto; las descripciones dicen que puedes disputar tú mismo sin costo (ley federal CROA) y no se piden números de cuenta ni Seguro Social.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Revisión y plan** | **Review and plan** | | | |
| 1 | Revisión de tu reporte de crédito | Credit report review | Lectura de tu reporte de crédito para encontrar errores y explicar qué pesa en tu historial. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Ya tienes tu reporte o necesitas pedirlo? · _También por video o teléfono (svc_attrs.rem), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 2 | Plan para mejorar el crédito | Credit improvement plan | Revisión del reporte de crédito y plan de pasos para prepararse antes de pedir un préstamo. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | _También por video o teléfono (svc_attrs.rem)_ |
| 3 | Construir crédito desde cero | Build credit from scratch | Plan de pasos para empezar tu historial de crédito, como tarjeta asegurada y pagos a tiempo. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | _También por video o teléfono (svc_attrs.rem)_ |
| | **Disputas y protección** | **Disputes and protection** | | | |
| 4 | Disputa de errores en tu reporte | Credit report error dispute | Preparación de las cartas para disputar errores de tu reporte; tú también puedes disputar sin costo, según la ley federal CROA. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 |  |
| 5 | Cartas a cobradores | Letters to collectors | Cartas para pedir a un cobrador que compruebe una deuda y para responder sus avisos; puedes escribirlas tú sin costo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 |  |
| 6 | Carta de buena voluntad | Goodwill letter | Carta para pedir a un acreedor que quite una marca de pago tardío de tu reporte, sin promesa de resultado. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 |  |
| 7 | Congelamiento del reporte de crédito | Credit freeze | Ayuda para congelar o descongelar tu reporte en las tres agencias de crédito, un trámite que por ley no tiene costo. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 20 | _También por video o teléfono (svc_attrs.rem)_ |

Dudas para el fundador:
- ¿Se exige contrato por escrito con 3 días para cancelar (CROA) y el registro de Pensilvania antes de publicar?
- ¿Se permite anunciar la carta de buena voluntad, que depende de que el acreedor acepte?

### NEG-PRO-36 · Préstamos / Loans & lending

**Botón:** Pedir precalificación (también Llamar)
**Se le pide al cliente:** Oficina, video o teléfono (opcional), Tipo de negocio y cuántos empleados (opcional)
**Datos del negocio:** licencia prestamos, nmls, atiende espanol, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Oficial de préstamos / Loan officer
_Pedir precalificación, porque el primer paso de un préstamo es ver si se puede; todo sujeto a aprobación y sin tasas en el catálogo._
**Sensible:** Sujeto a aprobación en todo; sin tasas ni montos, sin prometer elegibilidad y con licencia de prestamista; no se piden ingresos, deudas ni números de cuenta en la app.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Precalificación** | **Pre-qualification** | | | |
| 1 | Precalificación de préstamo personal | Personal loan pre-qualification | Primer paso para ver qué préstamo personal podrías pedir, sujeto a aprobación del prestamista. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Para qué necesitas el préstamo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 2 | Precalificación de préstamo con ITIN | ITIN loan pre-qualification | Primer paso para ver opciones de préstamo personal o de negocio con ITIN, sujeto a aprobación del prestamista. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Para qué necesitas el préstamo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Opciones de préstamo** | **Loan options** | | | |
| 3 | Préstamo de auto | Auto loan | Revisión de opciones para financiar un carro con un prestamista, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿El carro es nuevo o usado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Préstamo para tu negocio | Business loan | Revisión de opciones de préstamo para abrir, equipar o hacer crecer tu negocio, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Qué tipo de negocio tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Refinanciar un préstamo | Loan refinance | Revisión de opciones para cambiar las condiciones de un préstamo que ya tienes, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Qué tipo de préstamo quieres refinanciar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | Consolidación de deudas | Debt consolidation | Revisión de opciones para juntar varias deudas en un solo préstamo, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 7 | Comparar prestamistas | Compare lenders | Comparación de prestamistas y de sus opciones para que elijas con calma, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Preparación** | **Preparation** | | | |
| 8 | Revisión de documentos | Document review | Revisión de la lista de documentos que suele pedir un prestamista o un programa para la solicitud. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 |  |

Dudas para el fundador:
- ¿Qué licencia de Pensilvania se exige para prestar: NMLS, licencia de préstamos al consumidor o ambas?
- ¿Se dejan fuera los préstamos de día de pago y de título de carro?

### NEG-PRO-37 · Broker hipotecario / Mortgage broker

**Botón:** Pedir precalificación (también Pedir cita)
**Se le pide al cliente:** Oficina, video o teléfono (opcional), Dirección (a domicilio, terreno o evento) (opcional)
**Datos del negocio:** nmls, atiende espanol, acepta itin, video telefono, fin de semana, presupuesto escrito
**Quien atiende:** Oficial de préstamos / Loan officer
_Pedir precalificación, igual que en Bienes Raíces 23, con los mismos nombres; cubre precalificación, carta, preaprobación, refinanciamiento y preparación._
**Sensible:** Hipotecas: sujeto a aprobación, sin tasas ni cifras, sin prometer elegibilidad y con NMLS verificado; no se piden ingresos, deudas ni Seguro Social en la app.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Precalificación** | **Pre-qualification** | | | |
| 1 | Precalificación hipotecaria | Mortgage pre-qualification | Revisión inicial del caso para estimar qué préstamo se podría pedir, sujeto a aprobación. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿En qué zona o ciudad buscas casa?; ¿Qué precio de casa estás buscando? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 2 | Precalificación con ITIN | ITIN pre-qualification | Primer paso para ver opciones de préstamo con ITIN, sujeto a aprobación del prestamista. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿En qué zona o ciudad buscas casa?; ¿Qué precio de casa estás buscando? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 3 | Carta de precalificación | Pre-qualification letter | Carta del prestamista que acompaña la oferta de compra, sujeta a aprobación. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Qué precio de casa estás buscando? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Preaprobación hipotecaria | Mortgage pre-approval | Revisión del crédito y los documentos con el prestamista para una carta de preaprobación, sujeta a aprobación final. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Opciones de préstamo** | **Loan options** | | | |
| 5 | Comparar prestamistas | Compare lenders | Comparación de prestamistas y de sus opciones para que elijas con calma, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Qué precio de casa estás buscando? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | Refinanciar tu hipoteca | Mortgage refinance | Revisión de opciones para refinanciar la hipoteca que ya tienes, sujeto a aprobación. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Tu hipoteca actual es FHA, convencional u otra? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ · también: refi |
| 7 | Explicación de tipos de préstamo | Loan types explained | Explicación general de préstamos como FHA, convencional, VA y USDA y en qué se diferencian. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 |  |
| 8 | Estimado de costos de cierre | Closing cost estimate | Estimado por escrito de los gastos que se pagan al cerrar la compra o la venta de una propiedad. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Cuál es la dirección de la propiedad, si ya la tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| | **Preparación** | **Preparation** | | | |
| 9 | Plan para mejorar el crédito | Credit improvement plan | Revisión del reporte de crédito y plan de pasos para prepararse antes de pedir un préstamo. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 |  |

Dudas para el fundador:
- ¿Se exige NMLS verificado para toda la subcategoría, ya que precalificar es parte de originar un préstamo?

## Familia · Diseño, imprenta y mercadeo

### NEG-PRO-38 · Diseño web / Web design

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Tu logo o arte (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, planes mensuales, video telefono, portafolio, bilingue es en
**Quien atiende:** Diseñador web / Web designer
_Cotizar y Llamar, porque un sitio no tiene precio hasta saber cuántas páginas y qué funciones lleva; desde con el grupo Paquete (qué incluye cada nivel lo escribe el negocio) y mensual en el mantenimiento._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Sitios** | **Websites** | | | |
| 1 | Sitio de 5 páginas | 5-page website | Diseño de un sitio web de cinco páginas con tu logo, tus fotos y tus datos de contacto, visible en teléfono y computadora. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Ya tienes logo y fotos de tu negocio? · _También por video o teléfono (svc_attrs.rem)_ · también: página web, pagina de internet |
| 2 | Sitio de una página | One-page website | Página única con lo esencial de tu negocio: qué ofreces, dónde estás, tu horario y cómo contactarte. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Qué quieres que tus clientes hagan en tu página? · _También por video o teléfono (svc_attrs.rem)_ · también: landing, pagina sencilla |
| 3 | Sitio en español e inglés | Bilingual website | Sitio web con todo el contenido en español y en inglés, para clientes de los dos idiomas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Cuántas páginas necesitas? · _También por video o teléfono (svc_attrs.rem)_ · también: sitio bilingue |
| 4 | Rediseño de sitio existente | Website redesign | Renovación del diseño de tu sitio actual para que se vea bien en el teléfono y sea más fácil de usar. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuál es la dirección de tu sitio actual? · _También por video o teléfono (svc_attrs.rem)_ · también: mejorar mi pagina |
| | **Tienda y reservas** | **Store and booking** | | | |
| 5 | Tienda en línea | Online store | Tienda en internet con catálogo, carrito de compras y cobro con tarjeta para vender tus productos. | Se cotiza (cotiza; ya en código; total por escrito) | Elige paquete; ¿Cuántos productos piensas vender? · _También por video o teléfono (svc_attrs.rem)_ · también: tienda virtual, ecommerce |
| 6 | Sitio con reservas de citas | Website with online booking | Sitio con calendario para que tus clientes pidan cita en línea, con aviso a tu teléfono por cada reserva. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Cuántas personas atienden en tu negocio? · _También por video o teléfono (svc_attrs.rem)_ · también: citas en linea, reservas |
| | **Dominio y mantenimiento** | **Domain and upkeep** | | | |
| 7 | Dominio y correo del negocio | Business domain and email | Registro del nombre de tu sitio y creación de correos con ese nombre, listos para usar en tu teléfono. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige años; ¿Qué nombre te gustaría para tu sitio? · _También por video o teléfono (svc_attrs.rem)_ · también: dominio, correo profesional |
| 8 | Mantenimiento de sitio mensual | Monthly website upkeep | Plan mensual para cambiar textos, fotos y precios de tu sitio, y mantenerlo al día y funcionando. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Cuántos cambios al mes calculas que necesitas? · _Plan por mes (svc_attrs.mes), También por video o teléfono (svc_attrs.rem)_ · también: actualizar mi pagina |
| | **Consultas** | **Consultations** | | | |
| 9 | Revisión inicial de tu sitio o idea | Initial review of your site or idea | Conversación para escuchar lo que necesitas y explicarte qué tipo de sitio le sirve a tu negocio. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Qué quieres lograr con tu sitio? · _También por video o teléfono (svc_attrs.rem)_ · también: cotizacion gratis |

### NEG-PRO-39 · Diseño gráfico y logotipos / Graphic design & logo

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Tu logo o arte (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, entrega mismo dia, video telefono, portafolio, bilingue es en
**Quien atiende:** Diseñador gráfico / Graphic designer
_Cotizar y Llamar, porque el precio depende de cuántas ideas y cambios quieres; desde en logos y marca, fijo en piezas sencillas._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Marca** | **Brand** | | | |
| 1 | Logotipo | Logo design | Diseño de un logotipo nuevo para tu negocio, con archivos listos para usar en impresos, rótulos y redes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Qué tipo de negocio tienes y qué colores te gustan? · _También por video o teléfono (svc_attrs.rem)_ · también: logo |
| 2 | Identidad de marca completa | Complete brand identity | Logotipo, colores, letras y guía de uso para que tu negocio se vea igual en rótulos, redes e impresos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Tu negocio es nuevo o ya tiene logo? · _También por video o teléfono (svc_attrs.rem)_ · también: branding, imagen de marca |
| 3 | Rediseño de logotipo | Logo redesign | Renovación de tu logotipo actual, conservando lo que ya te reconocen y mejorando lo que no se ve bien. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Puedes enviar el logo que usas ahora? · _También por video o teléfono (svc_attrs.rem)_ · también: mejorar logo |
| 4 | Vectorizado de tu logotipo | Logo vectorizing | Redibujo de tu logo en archivo vectorial para imprimirlo en cualquier tamaño, rótulo o prenda sin perder calidad. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿En qué formato tienes tu logo ahora? · _También por video o teléfono (svc_attrs.rem)_ · también: vector, logo para bordado |
| | **Piezas impresas** | **Print pieces** | | | |
| 5 | Diseño de volante | Flyer design | Diseño de un volante con tu oferta, tu logo y tus datos, listo para imprimir o para compartir en redes. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige entrega; ¿Qué quieres anunciar en el volante? · _También por video o teléfono (svc_attrs.rem)_ · también: flyer, folleto |
| 6 | Diseño de tarjeta de presentación | Business card design | Diseño del frente y el reverso de tu tarjeta de presentación con tu logo y tus datos de contacto. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Qué datos van en la tarjeta? · _También por video o teléfono (svc_attrs.rem)_ · también: tarjeta |
| 7 | Diseño de menú | Menu design | Diseño del menú de tu restaurante o food truck con tus platos, tus fotos y tu logo, listo para imprimir. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Cuántos platos o productos lleva el menú? · _También por video o teléfono (svc_attrs.rem)_ · también: menu restaurante |
| 8 | Diseño de rótulo o banner | Sign or banner design | Diseño del arte de tu rótulo, lona o banner con las medidas que necesitas para imprimir. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Qué medidas tiene el rótulo? · _También por video o teléfono (svc_attrs.rem)_ · también: arte para lona |
| | **Eventos** | **Events** | | | |
| 9 | Diseño de invitación de evento | Event invitation design | Diseño de invitación digital o impresa para quinceañera, bautizo, boda, cumpleaños o evento de tu negocio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige entrega; ¿Qué fecha tiene el evento? · _También por video o teléfono (svc_attrs.rem)_ · también: invitacion quince, tarjeta de boda |
| | **Extras** | **Add-ons** | | | |
| 10 | Ronda de cambios adicional | Additional round of changes | Una ronda más de cambios sobre el diseño que ya estás trabajando con el negocio. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _También por video o teléfono (svc_attrs.rem)_ · también: mas cambios |

### NEG-PRO-40 · Imprenta y rótulos / Printing & signs

**Botón:** Pedir cotización (también Cómo llegar)
**Se le pide al cliente:** Tu logo o arte (opcional), Piezas o unidades (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Dirección (a domicilio, terreno o evento) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, entrega mismo dia, sin cita, impresion propia, diseno incluido, a domicilio
**Quien atiende:** Impresor / Print specialist
_Cotizar y Cómo llegar, porque la gente trae su arte al local; desde donde el precio cambia con el tiraje (tarjetas y volantes sin número en el nombre: el tiraje se elige en el grupo) y se cotiza el rótulo hasta medirlo._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Impresos** | **Printing** | | | |
| 1 | Tarjetas de presentación | Business cards | Impresión de tarjetas de presentación con tu arte listo o con diseño del taller, en el tiraje que elijas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tiraje; Elige lados impresos; ¿Ya tienes el diseño listo para imprimir? · también: tarjetas |
| 2 | Volantes | Flyers | Impresión de volantes a color para anunciar tu negocio, en el tamaño y el tiraje que elijas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tiraje; Elige lados impresos; ¿De qué tamaño quieres el volante? · también: flyers, hojas volantes |
| 3 | Copias e impresiones | Copies and prints | Copias e impresiones en blanco y negro o a color en el mostrador, sin cita. | Sin cita (walk; ya en código; mostrador) | también: fotocopias, xerox |
| 4 | Talonarios de facturas | Invoice books | Talonarios de facturas, recibos u órdenes de trabajo con copia y numeración, con el nombre de tu negocio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Cuántas copias lleva cada hoja? · también: facturas, recibos, libretas con copia |
| 5 | Menús impresos | Printed menus | Impresión de menús en papel o laminados para tu restaurante, food truck o evento. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Los quieres laminados? · también: menu laminado |
| 6 | Invitaciones impresas | Printed invitations | Impresión de invitaciones para quinceañera, bautizo, boda o cumpleaños, en el papel que elijas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Para qué fecha las necesitas? · también: invitaciones quince |
| | **Lonas y rótulos** | **Banners and signs** | | | |
| 7 | Lona o banner | Vinyl banner | Banner de lona impreso a color con ojales, listo para colgar en tu local, evento o cerca. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Qué medidas necesitas?; ¿Para cuándo la necesitas? · también: lona, pendon, banner |
| 8 | Rótulo exterior | Outdoor sign | Letrero para la fachada de tu negocio, con medición, fabricación y diseño según tu local. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuál es la dirección del local donde va el rótulo?; ¿Tienes fotos de la fachada? · _Se hace donde tú estás_ · también: letrero, anuncio del local |
| | **Calcomanías y vinil** | **Decals and vinyl** | | | |
| 9 | Calcomanías y stickers | Decals and stickers | Calcomanías cortadas a la forma de tu logo o diseño, para productos, empaques, carros o vitrinas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Van adentro o afuera, y en qué superficie? · también: stickers, etiquetas |
| 10 | Rotulación de vehículo | Vehicle lettering | Letras y logo en vinil para tu carro, camioneta o van de trabajo, con diseño y colocación. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué vehículo es: marca, modelo y año?; ¿Tienes fotos del vehículo? · también: letras para camioneta |
| 11 | Imanes para carro | Car magnets | Imanes con tu logo y teléfono para las puertas de tu carro o camioneta de trabajo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿De qué medida quieres los imanes? · también: letrero magnetico |
| 12 | Vinil para vitrina o ventana | Window vinyl | Vinil con tu nombre, horario y servicios para la vitrina o las ventanas de tu local. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué medidas tiene el vidrio? · también: letras en vidrio |
| | **Extras** | **Add-ons** | | | |
| 13 | Instalación de rótulo o banner | Sign or banner installation | Colocación de tu rótulo, lona o banner en tu local, con escalera o equipo según la altura. | Se cotiza (cotiza; ya en código; total por escrito) | ¿A qué altura y en qué pared va? · _Se hace donde tú estás_ · también: colocar letrero |

### NEG-PRO-41 · Bordado y serigrafía / Embroidery & screen printing

**Botón:** Pedir cotización (también Cómo llegar)
**Se le pide al cliente:** Tu logo o arte (opcional), Piezas o unidades (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, taller propio, diseno incluido, entrega mismo dia, sin cita
**Quien atiende:** Bordador / Embroiderer
_Cotizar y Cómo llegar, porque la gente trae sus prendas o las escoge en el taller; desde por la cantidad y por pieza en el bordado suelto._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Uniformes y equipos** | **Uniforms and teams** | | | |
| 1 | Uniformes bordados | Embroidered uniforms | Camisas o chaquetas de trabajo con el logo y el nombre de tu negocio bordados, para todo tu equipo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; Elige lugares del diseño; ¿Tienes tu logo en archivo digital?; ¿Traes las prendas o las consigue el taller? · también: uniformes con logo |
| | **Estampado** | **Printing on garments** | | | |
| 2 | Camisetas serigrafiadas | Screen-printed T-shirts | Camisetas estampadas con tu diseño por serigrafía, para tu negocio, equipo, iglesia o familia. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; Elige lugares del diseño; ¿Cuántos colores lleva tu diseño? · también: playeras estampadas, franelas |
| 3 | Camisetas para familia o grupo | Matching group T-shirts | Camisetas iguales con tu diseño para una reunión familiar, torneo, viaje, quinceañera o grupo de la iglesia. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Para qué fecha las necesitas? · también: camisetas familiares, playeras para familia |
| 4 | Camiseta con foto | T-shirt with photo | Camiseta con una foto a todo color en sublimación o DTF, para cumpleaños, recuerdos o eventos familiares. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Para qué fecha la necesitas? · también: playera con foto, camiseta en memoria |
| 5 | Estampado en vinil térmico | Heat-press vinyl printing | Letras, números o diseños en vinil aplicados con plancha térmica sobre camisetas, sudaderas o bolsas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Qué texto o números llevan las prendas? · también: vinil, nombres y numeros |
| 6 | Sudaderas estampadas | Printed hoodies | Sudaderas con capucha estampadas con tu logo o diseño, para equipos, grupos y negocios. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; Elige lugares del diseño; ¿Traes las sudaderas o las consigue el taller? · también: hoodies |
| | **Bordado** | **Embroidery** | | | |
| 7 | Gorras bordadas | Embroidered caps | Gorras con tu logo o nombre bordado al frente, para tu equipo, negocio o evento. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿Traes las gorras o las consigue el taller? · también: cachuchas con logo |
| 8 | Bordado en prenda que traes | Embroidery on your own garment | Bordado de un nombre o diseño en una prenda tuya, como chaqueta, bata, camisa o mochila. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | Elige lugares del diseño; ¿Qué prenda es y qué quieres bordar? · también: bordar nombre, bordado suelto |
| 9 | Parches bordados | Embroidered patches | Parches con tu logo o diseño bordados para coser o planchar sobre uniformes, chaquetas y gorras. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad; ¿De qué tamaño los quieres? · también: parches |
| | **Extras** | **Add-ons** | | | |
| 10 | Digitalización de logo para bordado | Logo digitizing for embroidery | Conversión de tu logo en archivo de puntadas para que la máquina lo borde bien en cada prenda. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿En qué formato tienes tu logo? · también: digitalizar logo, puntadas |

Dudas para el fundador:
- ¿Bordado y serigrafía convive con Camisetas personalizadas de Tiendas (NEG-TIENDA-10), o el taller va solo en una?

### NEG-PRO-42 · Mercadeo y redes sociales / Marketing & social media

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Tu logo o arte (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, planes mensuales, video telefono, portafolio, bilingue es en
**Quien atiende:** Especialista en mercadeo / Marketing specialist
_Cotizar y Llamar, porque el plan depende del negocio y de cuánto quiere publicar; mensual en el manejo de redes y desde en los paquetes._
**Sensible:** Las reseñas solo se piden a clientes reales: nada de reseñas compradas, falsas ni pedidas solo a clientes contentos (regla de la FTC sobre reseñas).

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Redes sociales** | **Social media** | | | |
| 1 | Manejo de redes mensual | Monthly social media management | Plan mensual para publicar, responder mensajes y cuidar tus redes, de modo que tu negocio se vea activo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige redes sociales; Elige paquete; ¿En qué redes está tu negocio hoy? · _Plan por mes (svc_attrs.mes), También por video o teléfono (svc_attrs.rem)_ · también: manejar facebook e instagram |
| 2 | Creación de perfiles en redes | Social media profile setup | Creación de tus páginas de Facebook, Instagram o TikTok con foto, descripción y primeras publicaciones. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige redes sociales; ¿Tienes logo y fotos para el perfil? · _También por video o teléfono (svc_attrs.rem)_ · también: abrir pagina de facebook |
| 3 | Paquete de publicaciones | Post package | Publicaciones diseñadas con textos y fotos para tus redes, listas para compartir cada semana. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de publicaciones; ¿De qué quieres que hablen tus publicaciones? · _También por video o teléfono (svc_attrs.rem)_ · también: posts, contenido |
| | **Presencia en línea** | **Online presence** | | | |
| 4 | Perfil de Google Business | Google Business profile | Creación o arreglo de tu perfil en Google con horario, fotos y servicios para que tus datos salgan completos en el mapa. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Tu negocio ya aparece en Google? · _También por video o teléfono (svc_attrs.rem)_ · también: google maps, aparecer en google |
| 5 | Manejo de reseñas mensual | Monthly review management | Plan mensual para pedir reseñas a tus clientes reales y contestarlas en Google y Facebook. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Dónde tienes reseñas hoy? · _Plan por mes (svc_attrs.mes), También por video o teléfono (svc_attrs.rem)_ · también: opiniones de clientes |
| | **Anuncios y estrategia** | **Ads and strategy** | | | |
| 6 | Campaña de anuncios en redes | Social media ad campaign | Preparación y manejo de anuncios en Facebook e Instagram para llegar a clientes de tu ciudad. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué quieres promocionar con los anuncios? · _También por video o teléfono (svc_attrs.rem)_ · también: publicidad en facebook |
| 7 | Plan de mercadeo | Marketing plan | Plan por escrito con las acciones que más le convienen a tu negocio para conseguir clientes nuevos. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Quiénes son tus clientes principales? · _También por video o teléfono (svc_attrs.rem)_ · también: estrategia, publicidad |
| | **Consultas** | **Consultations** | | | |
| 8 | Revisión inicial de tu presencia en línea | Initial review of your online presence | Revisión de tus redes, tu perfil de Google y tu sitio, con recomendaciones para mejorar. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Cuáles son tus redes o tu sitio? · _También por video o teléfono (svc_attrs.rem)_ · también: cotizacion gratis |

### NEG-PRO-43 · Fotografía comercial / Commercial photography

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Fecha de la ceremonia, evento o sesión (opcional), Dirección (a domicilio, terreno o evento) (opcional), Piezas o unidades (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional)
**Datos del negocio:** atiende espanol, a domicilio, presupuesto escrito, fin de semana, estudio propio, portafolio, entrega mismo dia
**Quien atiende:** Fotógrafo / Photographer
_Cotizar y Llamar, porque el precio cambia con cuántas fotos y dónde se toman; por hora en eventos y desde en las sesiones. Las fotos de casas van en Fotografía inmobiliaria de Bienes Raíces._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Productos y comida** | **Products and food** | | | |
| 1 | Fotos de productos | Product photos | Fotos de tus productos con fondo limpio y buena luz para tu tienda en línea, catálogo o redes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de fotos; ¿Qué productos son y qué tamaño tienen? · también: fotos para tienda en linea |
| 2 | Fotos de comida y menú | Food and menu photos | Fotos de tus platos para el menú, las redes y las aplicaciones de entrega, en tu local o en estudio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de fotos; ¿Cuántos platos quieres fotografiar? · _Se hace donde tú estás_ · también: fotos de restaurante |
| | **Negocio y redes** | **Business and social media** | | | |
| 3 | Retratos profesionales | Professional headshots | Fotos de rostro para tu perfil, tu sitio o tu tarjeta, con fondo limpio y retoque básico. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Para qué las vas a usar? · también: fotos de perfil |
| 4 | Fotos del local | Business location photos | Fotos del interior y el exterior de tu negocio para Google, tu sitio y tus redes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de fotos; ¿Cuál es la dirección del local? · _Se hace donde tú estás_ · también: fotos del negocio |
| 5 | Sesión de fotos para redes | Social media photo session | Sesión con varias fotos y cambios de escena para llenar tus redes de contenido propio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cantidad de fotos; ¿Qué quieres mostrar en tus redes? · _Se hace donde tú estás_ · también: contenido para instagram |
| 6 | Fotos del equipo de trabajo | Team photos | Foto de grupo y fotos individuales de tu equipo con el uniforme, para tu sitio y tus redes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Cuántas personas son en el equipo? · _Se hace donde tú estás_ · también: fotos de empleados |
| | **Eventos** | **Events** | | | |
| 7 | Cobertura fotográfica de evento | Event photo coverage | Fotografía de una inauguración, evento de tu negocio o actividad de tu iglesia u organización, por horas. | Por hora (hora; ya en código; horas estimadas) | Elige duración; ¿Qué fecha y dónde es el evento? · _Se hace donde tú estás_ · también: fotos de inauguracion |
| | **Extras** | **Add-ons** | | | |
| 8 | Edición adicional de fotos | Additional photo editing | Retoque extra de una foto, como quitar fondo, ajustar colores o limpiar detalles. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | _También por video o teléfono (svc_attrs.rem)_ · también: retocar foto |

### NEG-PRO-44 · Producción de video / Video production

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Fecha de la ceremonia, evento o sesión (opcional), Dirección (a domicilio, terreno o evento) (opcional)
**Datos del negocio:** atiende espanol, a domicilio, presupuesto escrito, fin de semana, portafolio, bilingue es en
**Quien atiende:** Videógrafo / Videographer
_Cotizar y Llamar, porque el precio depende del guion, la grabación y la edición; por hora en eventos._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Videos del negocio** | **Business videos** | | | |
| 1 | Video promocional de 60 segundos | 60-second promo video | Video de un minuto con guion, grabación y edición para presentar tu negocio, tus servicios o una oferta. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige paquete; ¿Qué quieres mostrar o vender en el video? · _Se hace donde tú estás_ · también: comercial, anuncio en video |
| 2 | Video de recorrido de tu negocio | Business tour video | Video que muestra tu local por dentro y por fuera, tus productos y tu equipo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Cuál es la dirección del local? · _Se hace donde tú estás_ · también: tour del local |
| 3 | Video de testimonio de cliente | Customer testimonial video | Grabación y edición de un cliente real contando su experiencia con tu negocio, con su permiso. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Ya tienes clientes que quieran salir en el video? · _Se hace donde tú estás_ · también: testimonio, resena en video |
| | **Redes sociales** | **Social media** | | | |
| 4 | Videos cortos para redes | Short videos for social media | Videos verticales de pocos segundos, con música y textos, para reels, TikTok e historias. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Cuántos videos necesitas y para qué redes? · _Se hace donde tú estás_ · también: reels, tiktok |
| | **Eventos** | **Events** | | | |
| 5 | Cobertura en video de evento | Event video coverage | Grabación de un evento de tu negocio o de tu comunidad por las horas que elijas, con video editado. | Por hora (hora; ya en código; horas estimadas) | Elige duración; ¿Qué fecha y dónde es el evento? · _Se hace donde tú estás_ · también: filmar evento, video de fiesta |
| | **Edición** | **Editing** | | | |
| 6 | Edición de tu video | Editing of your video | Edición de un video que ya grabaste, con cortes, música, textos y buen sonido. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Cuánto dura el video que tienes? · _También por video o teléfono (svc_attrs.rem)_ · también: editar video |
| | **Extras** | **Add-ons** | | | |
| 7 | Subtítulos en español e inglés | Spanish and English subtitles | Subtítulos en los dos idiomas sobre un video para que lo entienda más gente, también sin sonido. | Por unidad (unid; nuevo para Pro; por página, documento o pieza) | ¿Cuánto dura el video? · _También por video o teléfono (svc_attrs.rem)_ · también: subtitular video |

### NEG-PRO-45 · Desarrollo de software y apps / Software & app development

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Tu logo o arte (opcional)
**Datos del negocio:** atiende espanol, video telefono, presupuesto escrito, planes mensuales, portafolio, bilingue es en
**Quien atiende:** Desarrollador / Developer
_Cotizar y Llamar, porque el precio depende de lo que haga el programa; son pocos sugeridos porque casi todo se cotiza a la medida._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Aplicaciones** | **Apps** | | | |
| 1 | Aplicación móvil | Mobile app | Desarrollo de una aplicación para iPhone y Android hecha a la medida de tu negocio. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué debe poder hacer tu aplicación? · _También por video o teléfono (svc_attrs.rem)_ · también: app, aplicacion para celular |
| 2 | Aplicación web a la medida | Custom web application | Programa que se usa desde el navegador para manejar tus pedidos, clientes o tareas. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué tarea quieres automatizar? · _También por video o teléfono (svc_attrs.rem)_ · también: sistema web, programa a la medida |
| | **Sistemas para negocios** | **Business systems** | | | |
| 3 | Sistema de reservas o citas | Booking or appointment system | Sistema para que tus clientes reserven en línea y tú veas tu agenda desde el teléfono. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuántas personas atienden en tu negocio? · _También por video o teléfono (svc_attrs.rem)_ · también: agenda en linea |
| 4 | Sistema de inventario y ventas | Inventory and sales system | Sistema para llevar tu inventario, tus ventas y tus reportes diarios en un solo lugar. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Qué tipo de productos vendes? · _También por video o teléfono (svc_attrs.rem)_ · también: punto de venta, control de inventario |
| | **Soporte y consultas** | **Support and consultations** | | | |
| 5 | Mantenimiento de aplicación mensual | Monthly app maintenance | Plan mensual para corregir fallas, actualizar y hacer pequeños cambios en tu aplicación o sistema. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿Qué sistema o aplicación tienes ahora? · _Plan por mes (svc_attrs.mes), También por video o teléfono (svc_attrs.rem)_ · también: soporte de app |
| 6 | Revisión de tu idea de aplicación | Review of your app idea | Conversación para escuchar tu idea y decirte qué se puede hacer y cómo empezar, sin compromiso. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Cuál es tu idea en una frase? · _También por video o teléfono (svc_attrs.rem)_ · también: cotizacion gratis |

## Familia · Reparación y soporte técnico

### NEG-PRO-46 · Soporte técnico / IT support

**Botón:** Pedir visita (también Llamar)
**Se le pide al cliente:** Marca y modelo del equipo (opcional), Qué le pasa, Dirección (a domicilio, terreno o evento) (opcional)
**Datos del negocio:** a domicilio, video telefono, atiende espanol, presupuesto escrito, planes mensuales, fin de semana
**Quien atiende:** Técnico / Technician
_El técnico va a donde estás, por eso el botón es visita; el diagnóstico y las instalaciones llevan su forma propia._
**Sensible:** Soporte remoto solo con tu permiso y tú mirando la pantalla; en la app nunca se pide el PIN ni la contraseña del equipo.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Ayuda inmediata** | **Quick help** | | | |
| 1 | Soporte remoto | Remote support | Ayuda por internet en tu pantalla, con tu permiso y mientras tú miras lo que se hace. | Por hora (hora; ya en código; horas estimadas) · 30 | ¿Tu equipo enciende y tiene internet? · _También por video o teléfono (svc_attrs.rem)_ |
| 2 | Visita de soporte técnico a domicilio | On-site tech support visit | Visita a tu casa o negocio para resolver problemas de computadoras, internet e impresoras. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige computadora · _Se hace donde tú estás_ |
| 3 | Diagnóstico del equipo | Device diagnosis | Revisión del equipo para encontrar qué le pasa y qué cuesta arreglarlo. | Diagnóstico (diag; nuevo para Pro; solo 46, 47, 48) · 30 | Elige computadora; ¿Qué marca y modelo es tu equipo? |
| 4 | Limpieza de virus y lentitud | Virus removal and slowdown fix | Eliminación de virus y programas no deseados, y ajustes para que la computadora vuelva a andar ligera. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige computadora · _También por video o teléfono (svc_attrs.rem)_ |
| | **Instalaciones** | **Setups** | | | |
| 5 | Configuración de red y Wi-Fi | Network and Wi-Fi setup | Instalación y ajuste del módem, el router y el Wi-Fi para que llegue a toda tu casa o negocio. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | ¿Cuántos cuartos o pisos tiene el lugar? · _Se hace donde tú estás_ |
| 6 | Configuración de computadora nueva | New computer setup | Preparación de tu computadora nueva con tus cuentas, programas y archivos pasados del equipo anterior. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige computadora · _Se hace donde tú estás_ |
| 7 | Instalación de impresora | Printer installation | Conexión de tu impresora a la computadora, el celular y el Wi-Fi, con una página de prueba. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | ¿Qué marca y modelo es tu equipo? · _Se hace donde tú estás_ |
| 8 | Respaldo de archivos en la nube | Cloud backup setup | Copia de tus fotos y documentos a la nube para que no los pierdas si el equipo falla. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige computadora · _También por video o teléfono (svc_attrs.rem)_ |
| | **Planes mensuales** | **Monthly plans** | | | |
| 9 | Soporte técnico mensual para tu negocio | Monthly IT support for your business | Plan por mes con ayuda remota, revisión de equipos y atención cuando algo falla. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio; ¿Cuántas computadoras usa tu negocio? · _Plan por mes (svc_attrs.mes), Se hace donde tú estás_ |

### NEG-PRO-47 · Reparación de computadoras / Computer repair

**Botón:** Reservar cita (también Cómo llegar)
**Se le pide al cliente:** Marca y modelo del equipo, Qué le pasa, Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional)
**Datos del negocio:** garantia reparacion, presupuesto escrito, entrega mismo dia, sin cita, atiende espanol, a domicilio
**Quien atiende:** Técnico / Technician
_Se reserva hora para dejar la computadora en el local; el diagnóstico va primero y la reparación se cotiza desde._
**Sensible:** Nunca se pide el PIN ni la contraseña de la computadora en la app; los datos del cliente se respetan y se cuida su privacidad.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Diagnóstico y reparación** | **Diagnosis and repair** | | | |
| 1 | Diagnóstico de computadora | Computer diagnosis | Revisión de tu computadora para saber qué falla y qué cuesta arreglarla. | Diagnóstico (diag; nuevo para Pro; solo 46, 47, 48) · 30 | Elige computadora; ¿La computadora enciende? |
| 2 | Cambio de pantalla de laptop | Laptop screen replacement | Cambio de la pantalla rota o con rayas de tu laptop. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tipo de laptop |
| 3 | Cambio de batería de laptop | Laptop battery replacement | Cambio de la batería de tu laptop cuando ya no carga o se apaga rápido. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige tipo de laptop |
| 4 | Cambio de teclado de laptop | Laptop keyboard replacement | Cambio del teclado de tu laptop cuando hay teclas que no responden o se mojó. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige tipo de laptop |
| 5 | Puerto de carga de laptop | Laptop charging port repair | Reparación o cambio del puerto de carga de tu laptop cuando el cargador no hace contacto. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige tipo de laptop |
| | **Programas y datos** | **Software and data** | | | |
| 6 | Limpieza de virus y lentitud | Virus removal and slowdown fix | Eliminación de virus y programas no deseados, y ajustes para que la computadora vuelva a andar ligera. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige computadora |
| 7 | Instalación de Windows | Windows installation | Instalación limpia de Windows cuando la computadora no arranca o tiene errores del sistema. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 120 | ¿Quieres guardar tus archivos antes? · también: Formatear la computadora |
| 8 | Recuperación de datos | Data recovery | Intento de rescatar fotos y documentos de un disco dañado o que no abre. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 120 | ¿La computadora todavía enciende? |
| 9 | Transferencia de datos a computadora nueva | Data transfer to a new computer | Paso de tus archivos, fotos y programas de la computadora vieja a la nueva. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 90 |  |
| | **Mejoras** | **Upgrades** | | | |
| 10 | Cambio a disco sólido (SSD) | SSD upgrade | Cambio del disco duro por uno de estado sólido, con copia de tu sistema y tus archivos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige computadora |
| 11 | Limpieza interna y cambio de pasta térmica | Internal cleaning and thermal paste | Limpieza del polvo y los ventiladores y cambio de pasta térmica cuando la computadora se calienta. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige computadora |

### NEG-PRO-48 · Reparación de celulares / Phone & tablet repair

**Botón:** Reservar cita (también Cómo llegar)
**Se le pide al cliente:** Marca y modelo del equipo, Qué le pasa, Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional)
**Datos del negocio:** sin cita, entrega mismo dia, garantia reparacion, presupuesto escrito, atiende espanol, fin de semana
**Quien atiende:** Técnico / Technician
_Se reserva hora para el celular; el diagnóstico va primero y cada reparación se cotiza desde por modelo._
**Sensible:** Nunca se pide el PIN, el código ni la contraseña del celular en la app; el desbloqueo es solo de la compañía telefónica y no se quita la cuenta de iCloud o Google de un celular ajeno.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Pantallas y baterías** | **Screens and batteries** | | | |
| 1 | Cambio de pantalla | Screen replacement | Cambio de la pantalla rota, con manchas o que no responde al tacto. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige equipo; Elige calidad de la pieza |
| 2 | Cambio de batería | Battery replacement | Cambio de la batería cuando el celular se apaga solo o se descarga muy rápido. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 30 | Elige equipo; Elige calidad de la pieza |
| 3 | Cambio de cristal trasero | Back glass replacement | Cambio de la tapa de cristal de atrás cuando está rota o con grietas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige equipo |
| | **Otras fallas** | **Other repairs** | | | |
| 4 | Puerto de carga | Charging port repair | Limpieza o cambio del puerto cuando el cargador no entra bien o no carga. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige equipo |
| 5 | Diagnóstico de celular | Phone diagnosis | Revisión del celular para encontrar qué falla y qué cuesta arreglarlo. | Diagnóstico (diag; nuevo para Pro; solo 46, 47, 48) · 15 | Elige equipo; ¿El celular enciende? |
| 6 | Daño por agua | Water damage repair | Limpieza interna y revisión de un celular que se mojó, antes de que se dañe más. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige equipo; ¿Hace cuánto se mojó el celular? |
| 7 | Reparación de cámara | Camera repair | Cambio de la cámara delantera o trasera cuando sale borrosa, negra o no abre. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige equipo |
| 8 | Reparación de bocina o micrófono | Speaker or microphone repair | Arreglo de la bocina o del micrófono cuando no se oye o no te escuchan en las llamadas. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 40 | Elige equipo |
| 9 | Reparación de botones | Button repair | Arreglo de los botones de volumen, encendido o inicio que no responden. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 40 | Elige equipo |
| 10 | Reparación de sistema y actualización | Software repair and update | Reinstalación o actualización del sistema cuando el celular se queda en el logo o se reinicia solo. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige equipo |
| | **Datos y desbloqueo** | **Data and unlocking** | | | |
| 11 | Desbloqueo | Carrier unlock | Desbloqueo del celular para que funcione con otra compañía, cuando la tuya lo permite. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige equipo; ¿De qué compañía es el celular? · también: Liberar celular |
| 12 | Transferencia de datos a celular nuevo | Data transfer to a new phone | Paso de tus contactos, fotos y mensajes del celular viejo al nuevo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige equipo |
| 13 | Recuperación de datos del celular | Phone data recovery | Intento de rescatar fotos y contactos de un celular que no enciende o está dañado. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige equipo; ¿El celular todavía enciende? |
| | **Extras** | **Add-ons** | | | |
| 14 | Protector de pantalla puesto | Screen protector installation | Colocación de un protector de pantalla sin burbujas al momento de la reparación. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 10 | Elige equipo · también: Mica |

## Familia · Servicios para empresas y transporte

### NEG-PRO-49 · Agencia de empleo / Staffing & employment agency

**Botón:** Pedir cita (también Cómo llegar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Piezas o unidades (opcional)
**Datos del negocio:** atiende espanol, sin cita, pago semanal, fin de semana, presupuesto escrito
**Quien atiende:** Reclutador / Recruiter
_Con cita porque el candidato o la empresa se reúnen con el reclutador; todo lo de quien busca trabajo va sin costo y lo de empresas se cotiza._
**Sensible:** El registro de quien busca trabajo no se cobra; sin preferencias por edad, sexo u origen al ofrecer o cubrir un puesto.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Para quien busca trabajo** | **For job seekers** | | | |
| 1 | Registro para buscar trabajo | Job seeker registration | Registro de tu experiencia, el trabajo que buscas y tu horario para recibir avisos de vacantes. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 | ¿Qué tipo de trabajo buscas?; ¿En qué turno puedes trabajar? |
| 2 | Revisión de tu currículum | Resume review | Revisión y arreglo de tu currículum para que se entienda tu experiencia. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 30 |  |
| 3 | Preparación para entrevista de trabajo | Job interview preparation | Práctica de las preguntas más comunes de una entrevista, en español o en inglés. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 45 | ¿En qué idioma será la entrevista? |
| | **Para empresas** | **For employers** | | | |
| 4 | Personal temporal | Temporary staffing | Trabajadores por días o semanas para cubrir picos de producción, almacén o limpieza. | Se cotiza (cotiza; ya en código; total por escrito) | Elige puestos por cubrir; ¿Qué tipo de trabajo es y en qué turno? |
| 5 | Personal temporal a permanente | Temp-to-hire staffing | Trabajadores que empiezan por la agencia y pueden pasar a tu nómina después de un tiempo de prueba. | Se cotiza (cotiza; ya en código; total por escrito) | Elige puestos por cubrir; ¿Qué puesto necesitas cubrir? |
| 6 | Contratación directa de personal | Direct hire placement | Búsqueda y selección de personal para que se quede como empleado de tu empresa. | Se cotiza (cotiza; ya en código; total por escrito) | Elige puestos por cubrir; ¿Qué puesto necesitas cubrir? |
| 7 | Personal por temporada | Seasonal staffing | Trabajadores para temporadas de más trabajo, como almacenes en fin de año o campo en verano. | Se cotiza (cotiza; ya en código; total por escrito) | Elige puestos por cubrir; ¿En qué fechas necesitas al personal? |

Dudas para el fundador:
- ¿Dejamos todo lo de quien busca trabajo sin costo, también el currículum y la entrevista?

### NEG-PRO-50 · Recursos humanos y cumplimiento / HR & compliance

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados, Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** atiende espanol, video telefono, presupuesto escrito, planes mensuales, a domicilio
**Quien atiende:** Consultor / Consultant
_Se pide cotización porque el trabajo cambia con el tamaño del negocio; la consulta abre la conversación._
**Sensible:** Orientación de recursos humanos, no asesoría legal; en temas de leyes se remite a un abogado; los papeles de los empleados (I-9) nunca se suben a la app.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de recursos humanos | HR consultation | Primera reunión para entender tu negocio y qué necesitas en contratación y reglas internas. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | _También por video o teléfono (svc_attrs.rem)_ |
| | **Documentos y cumplimiento** | **Documents and compliance** | | | |
| 2 | Revisión de formularios I-9 | I-9 forms review | Revisión de los formularios I-9 de tu personal para ver que estén completos y archivados. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige tamaño del negocio · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 3 | Manual del empleado | Employee handbook | Manual escrito con las reglas, horarios y beneficios de tu negocio, en español e inglés. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio |
| 4 | Descripciones de puesto | Job descriptions | Descripción escrita de cada puesto de tu negocio con tareas, horario y requisitos. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige puestos por cubrir |
| 5 | Revisión de cumplimiento laboral | Labor compliance review | Revisión de carteles, expedientes y prácticas de tu negocio frente a las reglas laborales. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del negocio |
| | **Capacitación** | **Training** | | | |
| 6 | Capacitación para tu equipo | Team training | Sesión para tu personal sobre trato en el trabajo, seguridad o reglas de la empresa. | Se cotiza (cotiza; ya en código; total por escrito) · 120 | Elige tamaño del negocio; ¿Qué tema quieres que se cubra? · _Se hace donde tú estás_ |
| | **Planes mensuales** | **Monthly plans** | | | |
| 7 | Recursos humanos mensual | Monthly HR support | Plan por mes con ayuda en contrataciones, expedientes y dudas de personal. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige tamaño del negocio · _Plan por mes (svc_attrs.mes), También por video o teléfono (svc_attrs.rem)_ |

### NEG-PRO-51 · Seguridad privada / Security guard services

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento), Fecha de la ceremonia, evento o sesión (opcional), Tipo de negocio y cuántos empleados (opcional)
**Datos del negocio:** licencia seguridad, atiende 24h, a domicilio, atiende espanol, presupuesto escrito, fin de semana
**Quien atiende:** Guardia / Guard
_Se pide cotización porque el precio depende de horas, guardias y lugar; el guardia va al sitio._
**Sensible:** Todo servicio de guardia requiere licencia de seguridad vigente en Pensilvania y el guardia armado además la certificación Act 235; sin licencia verificada no se publica.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Guardia** | **Guards** | | | |
| 1 | Guardia por hora | Hourly security guard | Guardia uniformado en tu local, obra u oficina por las horas que necesites. | Por hora (hora; ya en código; horas estimadas) | Elige duración; Elige turno; ¿Qué lugar necesitas vigilar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 2 | Guardia armado | Armed security guard | Guardia con licencia para portar arma que vigila tu local, obra o valores por las horas acordadas. | Por hora (hora; ya en código; horas estimadas) | Elige duración · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| | **Eventos y patrullaje** | **Events and patrol** | | | |
| 3 | Seguridad para eventos | Event security | Guardias para controlar la entrada y el orden en fiestas, bailes y conciertos. | Por hora (hora; ya en código; horas estimadas) | Elige duración; Elige cuántos guardias; ¿Cuántas personas esperas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 4 | Seguridad en la puerta de bar o discoteca | Bar and nightclub door security | Guardias en la entrada de tu bar o discoteca para revisar identificaciones y mantener el orden. | Por hora (hora; ya en código; horas estimadas) | Elige duración; Elige cuántos guardias · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 5 | Patrullaje en vehículo | Mobile patrol | Rondas en vehículo por tu estacionamiento, edificio u obra durante el turno acordado. | Por hora (hora; ya en código; horas estimadas) | Elige turno · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| | **Revisión** | **Assessment** | | | |
| 6 | Revisión de seguridad de tu local | Business security assessment | Visita para revisar entradas, luces y puntos débiles de tu negocio y recomendar qué hacer. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) · 45 | ¿Qué tipo de negocio es? · _Se hace donde tú estás_ |

Dudas para el fundador:
- ¿Publicamos el guardia armado solo con la certificación Act 235 verificada?

### NEG-PRO-52 · Investigador privado / Private investigator

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Oficina, video o teléfono (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** licencia investigador, video telefono, atiende espanol, a domicilio, presupuesto escrito
**Quien atiende:** Investigador / Investigator
_Con cita porque primero se habla del caso con el investigador; las investigaciones se cotizan._
**Sensible:** Todo servicio exige licencia de investigador vigente; sin licencia verificada no se publica; la verificación para empleo o renta va con permiso de la persona (FCRA); nada de búsquedas ilegales ni acoso. La localización y la vigilancia solo con un fin legal declarado; nunca para ubicar a alguien por su estatus migratorio ni a quien se protege de un agresor.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta con investigador | Investigator consultation | Primera reunión para contarle qué necesitas y saber si se puede investigar y cómo. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Qué necesitas averiguar, en pocas palabras? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| | **Investigaciones** | **Investigations** | | | |
| 2 | Entrega de citatorios | Process serving | Entrega en mano de citatorios y papeles de corte a la persona indicada, con constancia escrita. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige entrega; ¿En qué ciudad vive la persona? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 3 | Localización de una persona | Skip tracing | Búsqueda en registros públicos de una persona para un fin legal, como entregarle papeles de corte. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuál es la última ciudad donde vivió la persona? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 4 | Verificación de antecedentes | Background check | Revisión de registros públicos de una persona, con su permiso, para contratación, renta u otro fin legal. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige entrega · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 5 | Vigilancia | Surveillance | Observación discreta y dentro de la ley de una persona o lugar por las horas acordadas, con informe. | Por hora (hora; ya en código; horas estimadas) | Elige duración; ¿En qué ciudad sería la vigilancia? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 6 | Investigación de un accidente o reclamo | Accident or claim investigation | Recopilación de fotos, testigos y datos de un accidente o reclamo para tu caso o tu aseguradora. | Se cotiza (cotiza; ya en código; total por escrito) | ¿Cuándo ocurrió el hecho? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |
| 7 | Investigación de robo en tu negocio | Business theft investigation | Investigación de faltantes o robo interno en tu negocio, con informe escrito de lo encontrado. | Se cotiza (cotiza; ya en código; total por escrito) | _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |

Dudas para el fundador:
- ¿Dejamos vigilancia y localización de personas en el catálogo o fuera por su riesgo?

### NEG-PRO-53 · Mensajería / Courier & document delivery

**Botón:** Pedir cotización (también Llamar)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento), Piezas o unidades (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** entrega mismo dia, a domicilio, atiende espanol, presupuesto escrito, fin de semana, planes mensuales
**Quien atiende:** Mensajero / Courier
_Se cotiza porque el precio cambia con la distancia y la urgencia; la entrega de documentos pide direcciones._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Entregas** | **Deliveries** | | | |
| 1 | Entrega local el mismo día | Local same-day delivery | Recogida de un sobre o paquete y entrega en la misma ciudad el mismo día. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige distancia · _Se hace donde tú estás_ |
| 2 | Entrega de documentos | Document delivery | Traslado de documentos entre oficinas, bufetes, bancos o casas, con entrega en mano. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige distancia; Elige entrega · _Se hace donde tú estás_ |
| 3 | Entrega de paquetes | Package delivery | Entrega de paquetes pequeños o medianos de tu negocio a tus clientes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige distancia · _Se hace donde tú estás_ |
| | **Rutas y recibos** | **Routes and receipts** | | | |
| 4 | Entrega de documentos a la corte o al condado | Court and county document filing | Entrega de tus papeles en la corte, el condado o una oficina del gobierno, con el recibo de vuelta. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige distancia; ¿A qué oficina hay que llevarlos? · _Se hace donde tú estás_ |
| 5 | Ruta de entregas recurrente | Recurring delivery route | Entregas programadas cada día o cada semana para tu negocio, con una ruta fija. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige distancia; ¿Cuántas paradas tiene la ruta? · _Plan por mes (svc_attrs.mes), Se hace donde tú estás_ |
| | **Extras** | **Add-ons** | | | |
| 6 | Entrega con firma de recibido | Signature confirmation | Entrega con firma de la persona que recibe y constancia por escrito. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Se hace donde tú estás_ |

### NEG-PRO-54 · Despacho de camiones / Truck dispatch

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Piezas o unidades (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** atiende espanol, video telefono, presupuesto escrito, planes mensuales, fin de semana, atiende 24h
**Quien atiende:** Despachador / Dispatcher
_Con cita porque el dueño de camión primero habla del tipo de carga y la zona; el despacho por carga es porcentaje y nunca se cobra en la app._
**Sensible:** Quien consigue cargas para otro puede necesitar autoridad de corredor (FMCSA); se revisa antes de publicar.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Despacho** | **Dispatch** | | | |
| 1 | Consulta de despacho | Dispatch consultation | Primera reunión para ver tu camión, tus zonas y cómo te ayudaría un despachador. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Qué tipo de camión o remolque tienes? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| 2 | Despacho por carga | Dispatch per load | Búsqueda y coordinación de cada carga para tu camión, con el despachador pendiente del viaje. | Porcentaje (pct; ya en código; solo 09, 10, 14, 32, 54; nunca se cobra en la app) | ¿Por qué zonas quieres trabajar? |
| | **Planes mensuales** | **Monthly plans** | | | |
| 3 | Despacho mensual | Monthly dispatch | Plan por mes con despachador dedicado para tu camión o tu flota pequeña. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige camiones · _Plan por mes (svc_attrs.mes)_ |
| | **Papeles y rutas** | **Paperwork and routes** | | | |
| 4 | Alta con brokers y paquete del transportista | Broker setup and carrier packets | Llenado y envío del paquete de tu compañía a los brokers para que te puedan dar cargas. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 5 | Facturación y papeleo de cargas | Load invoicing and paperwork | Facturas, recibos de entrega y papeles de cada carga para cobrar a tiempo. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige camiones · _Plan por mes (svc_attrs.mes)_ |
| 6 | Planeación de rutas y paradas | Route and stop planning | Ruta con paradas de descanso, combustible y entrega para tu viaje. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | ¿De dónde a dónde es el viaje? |

Dudas para el fundador:
- ¿Pedimos autoridad de broker (FMCSA) a todo despachador antes de publicar?

### NEG-PRO-55 · Cumplimiento CDL y DOT / CDL & DOT compliance

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Tipo de negocio y cuántos empleados (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** atiende espanol, video telefono, sin cita, presupuesto escrito, planes mensuales, todo el ano
**Quien atiende:** Asesor / Compliance advisor
_Con cita porque el trámite se revisa con el dueño del camión; las tarifas del gobierno van aparte._
**Sensible:** Orientación de trámites de transporte, no asesoría legal; las tarifas del gobierno nunca pasan por To'Latino.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de cumplimiento DOT | DOT compliance consultation | Primera reunión para ver qué registros y papeles necesita tu camión o tu negocio de transporte. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 30 | ¿Cuántos camiones o conductores tienes? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| | **Registros del gobierno** | **Government registrations** | | | |
| 2 | Alta de autoridad MC y DOT | MC authority and DOT setup | Trámite del número DOT y de la autoridad de transporte para empezar a operar. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 3 | Registro UCR e IFTA | UCR and IFTA registration | Registro anual del UCR y del permiso de combustible IFTA de tu camión. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige camiones · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 4 | Placas IRP (apportioned) | IRP apportioned plates | Trámite del registro IRP y las placas para que tu camión trabaje en varios estados. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 90 | Elige camiones · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov), Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 5 | Actualización del registro DOT (MCS-150) | DOT biennial update (MCS-150) | Actualización cada dos años del registro DOT de tu empresa con camiones, conductores y millas. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige camiones · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| | **Programas y archivos** | **Programs and files** | | | |
| 6 | Programa de drogas y alcohol | Drug and alcohol program | Inscripción en el programa de pruebas al azar que exige el DOT, con registro en el Clearinghouse. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige camiones · _Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 7 | Archivo de calificación del conductor | Driver qualification file | Armado del archivo de cada conductor con los papeles que pide el DOT. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige camiones · _Lleva lista de documentos para traer (se muestra cuando exista el flujo)_ |
| 8 | Preparación para auditoría DOT | DOT audit preparation | Revisión de tus archivos y registros antes de una auditoría del DOT para que no falte nada. | Se cotiza (cotiza; ya en código; total por escrito) | Elige camiones; ¿Ya recibiste aviso de auditoría? |
| 9 | Cumplimiento mensual para tu flota | Monthly fleet compliance | Plan por mes para mantener al día registros, archivos y vencimientos de tu flota. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) | Elige camiones · _Plan por mes (svc_attrs.mes)_ |

Dudas para el fundador:
- ¿Añadimos el formulario 2290 del camión aquí o solo en Impuestos, por el PTIN?

## Familia · Arquitectura, ingeniería y diseño

### NEG-PRO-56 · Arquitectura / Architecture

**Botón:** Pedir cotización (también Pedir visita)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional)
**Datos del negocio:** arquitecto pa, atiende espanol, presupuesto escrito, a domicilio, video telefono, fin de semana
**Quien atiende:** Arquitecto / Architect
_Cotizar con visita: el precio de unos planos depende del tamaño y del proyecto, por eso casi todo se cotiza; la consulta sí tiene forma propia._
**Sensible:** Planos sellados solo con arquitecto con licencia de Pensilvania verificada; la tarifa del permiso del municipio va aparte y no pasa por To'Latino; ningún servicio promete que el permiso sea aprobado.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Consultas** | **Consultations** | | | |
| 1 | Consulta de arquitectura | Architecture consultation | Reunión para revisar tu idea, tu propiedad y los pasos para llegar a los planos y al permiso. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Qué quieres construir o cambiar? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| | **Planos** | **Plans** | | | |
| 2 | Planos para permiso de remodelación | Remodeling permit plans | Planos del proyecto con medidas y detalles para presentar la solicitud de permiso en tu municipio. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de propiedad; Elige tamaño de la obra; Elige plazo; ¿Qué parte de la casa vas a remodelar?; ¿Ya tienes fotos o medidas del espacio? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 3 | Planos de sótano terminado | Finished basement plans | Planos para convertir tu sótano en espacio habitable, con salidas, cuartos y detalles para el permiso. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; Elige plazo; ¿Qué quieres hacer en el sótano? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 4 | Planos de ampliación o segundo piso | Addition or second-floor plans | Planos para agregar cuartos o un piso a tu casa, con la estructura y los detalles que pide el permiso. | Se cotiza (cotiza; ya en código; total por escrito) | Elige pisos; Elige tamaño de la obra; Elige plazo; ¿Cuántos cuartos nuevos quieres agregar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 5 | Planos de local comercial | Commercial space plans | Planos para abrir o remodelar tu negocio: distribución, baños, salidas y detalles para el permiso del local. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; Elige plazo; ¿Qué tipo de negocio vas a abrir?; ¿Ya tienes el local alquilado o comprado? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 6 | Planos de vivienda nueva | New home plans | Planos completos para construir una casa nueva en tu terreno, con distribución, cortes y detalles de obra. | Se cotiza (cotiza; ya en código; total por escrito) | Elige pisos; Elige tamaño de la obra; ¿Ya tienes el terreno? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 7 | Planos de deck o porche | Deck or porch plans | Planos de un deck, porche o terraza con medidas, soportes y los detalles que pide el permiso. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño de la obra; Elige plazo; ¿Es nuevo o vas a cambiar uno que ya tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 8 | Planos del estado actual | As-built drawings | Medición de tu casa o local y dibujo de cómo está hoy, para remodelar o presentar un trámite. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño de la obra; ¿Para qué necesitas los planos? · _Se hace donde tú estás_ |
| | **Extras** | **Add-ons** | | | |
| 9 | Ajustes por comentarios del municipio | Revisions for municipal comments | Cambios a tus planos cuando el municipio pide correcciones antes de dar el permiso. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | ¿Tienes la carta con los comentarios del municipio? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica_ |

### NEG-PRO-57 · Ingeniería / Engineering

**Botón:** Pedir cotización (también Pedir visita)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Qué le pasa (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional)
**Datos del negocio:** ingeniero pe, atiende espanol, presupuesto escrito, a domicilio, video telefono
**Quien atiende:** Ingeniero / Engineer
_Cotizar con visita: el ingeniero necesita ver la estructura antes de dar un total; la consulta es la única con precio propio._
**Sensible:** Cálculos y planos sellados solo con ingeniero PE con licencia verificada; la tarifa del permiso va aparte; ningún informe promete que la estructura sea segura ni que el permiso salga.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Inspección** | **Inspection** | | | |
| 1 | Inspección estructural | Structural inspection | Visita de un ingeniero para revisar cimiento, paredes y vigas de tu casa o local, con informe por escrito. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de propiedad; ¿Qué notas: grietas, hundimiento o humedad?; ¿Puedes mandar fotos de lo que ves? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 2 | Informe estructural para compra de casa | Structural report for a home purchase | Revisión de la estructura de una casa que piensas comprar, con informe por escrito para decidir con más datos. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de propiedad; Elige plazo; ¿Ya tienes el informe del inspector de casas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 3 | Evaluación de daños | Damage assessment | Revisión de una estructura dañada por agua, fuego o un impacto, con informe por escrito para tu aseguradora o tu obra. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tipo de propiedad; ¿Qué le pasó a la estructura? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 4 | Revisión de deck o porche | Deck or porch review | Revisión de un deck o porche nuevo o existente, con carta del ingeniero sobre su estructura y sus soportes. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño de la obra; ¿Es un deck nuevo o uno que ya tienes? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| | **Planos y cálculos** | **Plans and calculations** | | | |
| 5 | Cálculo para quitar una pared de carga | Load-bearing wall removal calculation | Cálculo de la viga y los apoyos para abrir una pared que sostiene la casa, con planos para el permiso. | Se cotiza (cotiza; ya en código; total por escrito) | Elige pisos; Elige plazo; ¿Qué pared quieres quitar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 6 | Planos estructurales para permiso | Structural plans for permit | Planos de la estructura de tu ampliación o remodelación, firmados para presentarlos en tu municipio. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; Elige plazo; ¿Ya tienes los planos del arquitecto? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| 7 | Planos de muro de contención | Retaining wall plans | Diseño y planos de un muro que sostiene tierra en tu terreno, con los detalles que pide el permiso. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; ¿Qué altura aproximada tiene el desnivel? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| | **Consultas** | **Consultations** | | | |
| 8 | Consulta de ingeniería | Engineering consultation | Reunión para explicar tu problema o proyecto y saber qué estudio o plano necesita tu obra. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 45 | ¿Qué necesitas resolver? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |

### NEG-PRO-58 · Topografía / Surveying

**Botón:** Pedir cotización (también Pedir visita)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tipo de documento (acta, diploma, contrato), nunca el documento (opcional)
**Datos del negocio:** topografo pls, atiende espanol, a domicilio, presupuesto escrito
**Quien atiende:** Topógrafo / Surveyor
_Cotizar con visita: el precio depende del tamaño y del estado del terreno. Son 7 sugeridos porque la topografía tiene pocos servicios distintos._
**Sensible:** Planos y certificados sellados solo con topógrafo con licencia de Pensilvania verificada; la tarifa de presentación en el municipio va aparte.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Levantamientos** | **Surveys** | | | |
| 1 | Levantamiento de linderos | Boundary survey | Medición de los límites de tu terreno con plano firmado y estacas en las esquinas. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del terreno; Elige plazo; ¿Ya tienes la escritura o un plano anterior del terreno?; ¿Hay cerca, árboles o maleza en los límites? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 2 | Plano de ubicación para hipoteca | Mortgage location survey | Plano que muestra tu casa dentro del terreno, el que suele pedir el banco al comprar o refinanciar. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño del terreno; Elige plazo; ¿Hasta qué fecha lo necesitas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 3 | Marcado de linderos para cerca | Property line staking for a fence | Estacas en los límites de tu terreno para saber por dónde puedes poner una cerca. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño del terreno; ¿Qué lado del terreno quieres cercar? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 4 | Plano topográfico | Topographic survey | Plano con las alturas y los desniveles de tu terreno, para diseñar una obra, un drenaje o un muro. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del terreno; Elige plazo; ¿Para qué obra lo necesitas? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| 5 | División de terreno | Lot subdivision | Plano para dividir tu terreno en dos o más lotes, listo para presentarlo en tu municipio. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño del terreno; ¿En cuántos lotes quieres dividirlo? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Más tarifa del gobierno, aparte y nunca por To'Latino (svc_attrs.gov)_ |
| | **Certificados** | **Certificates** | | | |
| 6 | Certificado de elevación | Elevation certificate | Documento con la altura de tu casa respecto a la zona de inundación, que piden algunas aseguradoras. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige plazo; ¿Tu aseguradora o tu banco te lo pidió? · _Solo con licencia verificada (clave en datos_negocio); sin ella no se publica, Se hace donde tú estás_ |
| | **Cotización** | **Quote** | | | |
| 7 | Cotización de levantamiento | Survey quote | Revisión de tu terreno y de lo que necesitas para decirte qué levantamiento te conviene y cuánto tomaría. | Gratis (free; hoy se resuelve como cons en cero; cotización, revisión inicial, diagnóstico por teléfono) | ¿Qué trámite o compra vas a hacer con el terreno? |

### NEG-PRO-59 · Diseño de interiores / Interior design

**Botón:** Pedir cotización (también Pedir visita)
**Se le pide al cliente:** Dirección (a domicilio, terreno o evento) (opcional), Fotos del local, obra, terreno, arte o aparato (nunca de documentos de identidad) (opcional), Fecha de la audiencia, cita o vencimiento (solo la fecha) (opcional), Tu situación: primera vez, ya tienes caso, recibiste una carta, tienes una fecha (SITUACION de hoy) (opcional)
**Datos del negocio:** atiende espanol, presupuesto escrito, a domicilio, video telefono, fin de semana
**Quien atiende:** Diseñador / Designer
_Cotizar con visita: el diseño depende del espacio y de lo que quieres cambiar; la ambientación para vender usa el mismo nombre que Bienes Raíces._

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Diseño** | **Design** | | | |
| 1 | Diseño de una habitación | Single room design | Diseño de un cuarto con distribución, colores, muebles y luces, con un plano y una lista de compras. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cuántos espacios; Elige paquete; ¿Qué cuarto quieres diseñar?; ¿Puedes mandar fotos y medidas del cuarto? |
| 2 | Diseño de cocina | Kitchen design | Diseño de tu cocina con distribución, gabinetes, acabados y plano para el contratista. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; Elige paquete; ¿Vas a cambiar la distribución o solo los acabados? |
| 3 | Diseño de baño | Bathroom design | Diseño de tu baño con distribución, azulejos, accesorios y plano para el contratista. | Se cotiza (cotiza; ya en código; total por escrito) | Elige paquete; ¿Vas a cambiar la distribución o solo los acabados? |
| 4 | Selección de colores y acabados | Color and finish selection | Elección de pintura, pisos, azulejos y acabados que combinen entre sí en tu casa. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cuántos espacios; ¿Qué estilo te gusta? |
| 5 | Distribución de muebles | Furniture layout | Plano de dónde va cada mueble en tu sala, comedor o cuarto, con medidas y recomendaciones. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige cuántos espacios; ¿Tienes los muebles o vas a comprarlos? |
| 6 | Diseño de local comercial | Commercial space design | Diseño del interior de tu tienda, restaurante, salón u oficina, con distribución, acabados y luces. | Se cotiza (cotiza; ya en código; total por escrito) | Elige tamaño de la obra; Elige paquete; ¿Qué tipo de negocio es?; ¿Ya tienes el local? |
| 7 | Ambientación completa | Full home staging | Ambientación de todos los cuartos de la casa con muebles y decoración mientras está a la venta. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) | Elige tamaño de la obra; ¿Cuándo vas a poner la casa a la venta? |
| | **Consultas** | **Consultations** | | | |
| 8 | Consulta de diseño | Design consultation | Reunión para hablar de tu espacio, tu estilo y lo que quieres cambiar, con ideas para empezar. | Consulta (cons; ya en KINDS_SP.pro; precio del negocio o cero = Gratis; con marca credito se descuenta si lo contratas) · 60 | ¿Qué espacio quieres cambiar? · _También por video o teléfono (svc_attrs.rem), Se descuenta si lo contratas; solo en cons (svc_attrs.cred)_ |
| | **Extras** | **Add-ons** | | | |
| 9 | Visita de medición | Measuring visit | Visita a tu casa o local para tomar medidas y fotos del espacio antes de diseñar. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | ¿Cuántos cuartos hay que medir? · _Se hace donde tú estás_ |

## Familia · Oficiante

### NEG-PRO-60 · Oficiante de bodas y eventos / Wedding & event officiant

**Botón:** Pedir cita (también Llamar)
**Se le pide al cliente:** Fecha de la ceremonia, evento o sesión, Dirección (a domicilio, terreno o evento) (opcional), Para cuántas personas (sin nombres ni edades) (opcional)
**Datos del negocio:** oficiante ordenado, atiende espanol, fin de semana, a domicilio, video telefono
**Quien atiende:** Oficiante / Officiant
_Pedir cita: se aparta la fecha de la ceremonia; el precio depende de la ceremonia y del lugar, por eso es desde. Son 7 sugeridos: el oficiante ofrece pocas ceremonias distintas._
**Sensible:** El oficiante no tramita la licencia de matrimonio (es del condado) ni promete que la ceremonia valga sin ella; neutral en religión: ninguna descripción dice si es religiosa o no.

| # | Servicio | In English | Qué es | Cobro · min | Elige, pregunta y marcas |
|---|---|---|---|---|---|
| | **Ceremonias** | **Ceremonies** | | | |
| 1 | Ceremonia sencilla | Simple ceremony | Ceremonia corta de matrimonio con votos y anillos; la licencia de matrimonio la tramitas tú en el condado. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige idioma de la ceremonia; Elige lugar de la ceremonia; ¿Ya tienes la licencia de matrimonio del condado? |
| 2 | Ceremonia personalizada | Custom ceremony | Ceremonia escrita a tu medida, con tu historia, lecturas y rituales como el lazo, las arras o la vela de unidad. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige idioma de la ceremonia; Elige lugar de la ceremonia; Elige invitados; ¿Ya tienes la licencia de matrimonio del condado?; ¿Quieres incluir algún ritual o tradición de tu familia? |
| 3 | Renovación de votos | Vow renewal | Ceremonia para renovar los votos con tu pareja, con palabras nuevas, anillos y familia presente. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige idioma de la ceremonia; Elige lugar de la ceremonia; ¿Cuántos años de matrimonio celebras? |
| | **Otras ceremonias** | **Other ceremonies** | | | |
| 4 | Ceremonia de quinceañera | Quinceañera ceremony | Ceremonia para celebrar los quince años con palabras para la familia y tradiciones como la corona o el cambio de zapatos. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 45 | Elige idioma de la ceremonia; Elige lugar de la ceremonia; ¿Qué tradiciones quieres incluir en la ceremonia? · también: quince años, misa de quince |
| 5 | Ceremonia de despedida | Memorial ceremony | Ceremonia para despedir a un ser querido, con palabras, lecturas y recuerdos de la familia. | Desde (desde; nuevo para Pro; reparación, imprenta, apostilla, acta) · 60 | Elige idioma de la ceremonia; ¿Será en una funeraria, en una casa o en otro lugar? |
| | **Extras** | **Add-ons** | | | |
| 6 | Ensayo de la ceremonia | Ceremony rehearsal | Ensayo con la pareja y quienes participan para repasar el orden, las entradas y los tiempos de la ceremonia. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 60 | Elige lugar de la ceremonia; ¿Cuántas personas van a participar en el ensayo? |
| 7 | Redacción de tus votos | Vow writing help | Ayuda para escribir tus votos o los de tu pareja, a partir de tu historia y de lo que quieres decir. | Precio fijo (fijo; ya en código; con marca gobierno la tarifa del gobierno aparte; con mensual es plan por mes) · 45 | Elige idioma de la ceremonia |

Dudas para el fundador:
- En Pensilvania algunos condados no aceptan la ordenación por internet: ¿se exige oficiante_ordenado verificado para publicar las bodas?

## Decisiones abiertas (la lista ya aplica lo más conservador)

1. Notaría (15): ¿la subcategoría se llama Notary public o Notarización de documentos? En Pensilvania, quien no es abogado no puede anunciarse como notario público.
2. Inmigración: ¿se agregan DACA y TPS en 01, y una lista aparte con representación para quien tiene acreditado del DOJ en 02?
3. ITIN (21): ¿se publica el paquete W-7 por correo en negocios sin agente certificador (CAA), o el ITIN solo con CAA verificado?
4. Penal y lesiones (07, 09, 10): ¿un abogado revisa antes de abrir el texto del porcentaje (si no ganas, los gastos del caso pueden cobrarse igual) y el del efecto migratorio?
5. Seguro de auto (27): ¿se anuncia la póliza sin Seguro Social o con licencia de otro país, y se deja el SR-22, que Pensilvania no pide?
6. Licencias de dinero (31 a 37): ¿qué se exige antes de publicar? Por ejemplo NMLS, licencia de préstamos al consumidor, registro de reparación de crédito (CROA) o registro de asesor para IRA y 529.
7. Riesgo (14, 52, 54): ¿se publican la fianza federal, la vigilancia y la localización de personas, y se pide autoridad de broker (FMCSA) a todo despachador?
8. Oficiante (60): ¿se exige oficiante_ordenado verificado para publicar bodas, si hay condados que no aceptan la ordenación por internet?

## Lo que esta lista necesita de la base (bloque 2; aquí no se toca nada)

- Perfil por subcategoría para las 60 de NEG-PRO en subcategory_profiles y service_templates (hoy solo hay 40 filas de Auto); reemplaza el tipo deducido por número en salud-pro-comun.ts y el pick por nombre del onboarding (4 listas).
- Ampliar KINDS_SP.pro con free, desde, unid y diag (hoy solo cons, fijo, hora, pct, walk, cotiza) y sus checks en limpiarSP; las marcas gobierno, remoto, credito y mensual ya existen como gov, rem, cred y mes en svc_attrs.
- Claves nuevas en license_kinds: fianzas, cambio de cheques, transmisor de dinero, investigador, seguridad, ingeniero, topógrafo y enrolled agent; y el panel y Super Admin de Quién tiene licencia (sin diseño, LAUNCH-CHECKLIST 52), porque la marca licencia bloquea publicar.
- Mostrar svc_opts (grupos) en la ficha Pro: el motor los guarda pero pro-publico.ts no los lee; sin eso los grupos de esta lista no se ven.
- Flujos del bloque 5 que esta lista necesita: pedir cotización a hasta 3 profesionales (compartido con Auto y Hogar), lista de documentos del trámite antes de la consulta sin subir documentos de identidad, y tarifa y tipo de cambio del día publicados por el negocio en remesas y cheques.
- Botón propio consulta (Pedir consulta) en el vocabulario de botones y aviso fijo por marca no_legal en la hoja del servicio.

## Diseño (regla 7: nada se construye sin su diseño)

Aprobar esta lista no cambia ninguna pantalla. Todo lo que la lista habilita y se ve en pantalla sigue este camino, pieza por pieza: comparar con al menos dos apps líderes (regla 4); componer con las piezas del sistema de diseño (`packages/ui`), y si falta una pieza se pregunta; captura real en teléfono y en computadora con «qué mirar»; OK del fundador; solo entonces se conecta. La ficha del negocio no cambia de diseño sin «LISTO PARA CÓDIGO» en el lienzo.

| Pieza | Dónde se ve | Diseño | Comparar con |
|---|---|---|---|
| Botón Pedir consulta y precios de las formas nuevas (free, desde, unid, diag) en la hoja del servicio | Ficha del negocio Pro /n/[id] | Existe la hoja (Pro.tsx); falta la variante del botón y el texto de precio de las cuatro formas | Avvo, Thumbtack |
| Pedir cotización a hasta 3 profesionales | Ficha y lista de la subcategoría (diseño, imprenta, seguros, obra) | Falta | Thumbtack, Angi |
| Lista de documentos del trámite antes de la consulta | Trámite de consulta /n/[id]/tramite | Falta | H&R Block, LegalZoom |
| Insignias de licencia por tipo y Quién tiene licencia | Ficha, panel del negocio y Super Admin | Existe la licencia en la ficha; falta panel y admin (LAUNCH-CHECKLIST 52) | Avvo, Angi |
| Aviso fijo por marca (no es asesoría legal, notario no es abogado, ITIN no da estatus, sujeto a aprobación) | Hoja del servicio y ficha | Existe para lo legal (Nadie te garantiza un resultado); falta por subcategoría | Avvo, LegalZoom |
| Tarifa y tipo de cambio del día | Ficha de 31 y 32 | Falta | Remitly, Western Union |
| Grupos de opciones en la ficha Pro (paquete, páginas, equipo, entrega) | Hoja del servicio | Falta: svc_opts existen en el motor y la ficha Pro no los muestra | Fiverr, Thumbtack |
| Catálogo de sugeridos para activar con un toque | Panel del negocio, servicios | Existe para Auto; falta el perfil de Pro | Angi Pro, Thumbtack |
| Reserva de reparación con modelo y falla | Ficha de 47 y 48 | Falta | uBreakiFix, Thumbtack |

La columna «Comparar con» es la propuesta de con quién medirse; cada pantalla se confirma en la web el día que se diseña. «Existe» y «Falta» salen de la lectura del código del 21 dic, no de abrir cada pantalla.

## Lo sensible

- Práctica no autorizada del derecho: en 01 y en lo legal de 02 todo lleva licencia (abogado o acreditado DOJ); sin acreditado, 02 solo ofrece trabajo de oficina con nombres Llenado del formulario y aviso No es asesoría legal; asilo y defensa en corte solo en 01; toda descripción de formulario dice que los formularios de USCIS se bajan gratis.
- Notaría en PA (15 y la notarización de 03): quien no es abogado no se anuncia como notario ni notario público ni redacta documentos; solo actos notariales con licencia. El nombre ES de la subcategoría 15 (Notario público) choca con la ley de PA y lo decide el fundador.
- Datos personales: nunca SSN, número de ITIN, número A, número de caso o recibo, estatus migratorio, copia de documentos, cargos penales, datos médicos, PIN, cuentas ni datos de menores; la nota de la consulta sigue cifrada y se borra a los 30 días como hoy.
- Dinero: nada de Pro se cobra en la app; la tarifa del gobierno nunca pasa por To'Latino; pct solo en 09, 10, 14, 32 y 54; el texto de la ficha si no ganas $0 en lesiones debe revisarse con un abogado porque los gastos del caso pueden cobrarse igual.
- Licencias financieras: seguros con licencia de productor, remesas con licencia de transmisor o agente, cambio de cheques con su licencia, hipotecas con NMLS; préstamos e hipotecas sujeto a aprobación sin tasas; reparación de crédito sin cobro por adelantado ni promesa de borrar lo correcto (CROA).
- Otros: el ITIN no da permiso de trabajo ni estatus; soporte remoto solo con permiso y sin contraseñas; registro de candidato no se cobra y sin preferencias por edad, sexo u origen; despacho de camiones puede necesitar autoridad de broker; el oficiante no tramita la licencia de matrimonio.

## Cómo se hizo

- Opus: el plan de la categoría (familias, botones, formas, vocabulario y lo sensible), la revisión de cada trozo (una ronda, con lo sensible primero) y el cierre de coherencia. Sonnet: lectura del código y de los planes, comparación en la web y redacción de cada trozo. Las reglas comunes y el formato son los de las listas anteriores.
- Comprobado por script sobre la lista entera: todas las subcategorías de la taxonomía, una vez cada una; sin precios, símbolos de dinero ni tasas; sin duplicados; cada servicio con su forma de cobro, su sección, una descripción de una oración, preguntas en español e inglés y grupos de opciones de 2 a 5; trato de tú.
- No comprobado: las listas no se han contrastado con negocios reales de la zona ni con un abogado. La comparación con otras apps salió de búsquedas del 21 dic; varias páginas no se pudieron abrir enteras.
