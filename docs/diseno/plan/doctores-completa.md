# Doctores y Medicina (Salud), completa — plan del 23 dic (carril Planes, decisión DQ)

**No se construye hasta el OK del fundador.** Sale de leer el código de las tres puntas (main 204bd03). Lo marcado **[V]** se vio además en la app local el 23 dic, en teléfono,
español y con el catálogo encendido; lo demás está leído, no visto. Faltan por recorrer el alta a domicilio, el Super Admin, la ayuda, los cierres, el inglés y la computadora: se hace antes de DO-1. Rutas desde `apps/web/`. Los puntos de datos y permisos van en el documento privado, en su propia subida (DO-0), exigida antes de encender.

## En corto

- Salud tiene 60 subcategorías y 582 servicios sugeridos en 10 familias, aprobados en su división (DH) y **sin cargar**: 53 esperan al abogado y 51 piden permiso. Todo el video espera al abogado.
- Existe un buen camino para el consultorio: ficha con el precio según tu seguro, cita en tres pasos, «no aceptan tu seguro» con salida, intérprete, nota cifrada, recordatorios neutros y ayuda. **Las citas no se pagan en la app.**
- Cuatro problemas de fondo. **Uno:** el consultorio nuevo nace sin nada que reservar y pierde los seguros que marcó. **Dos:** la app promete precios («$0», «Gratis») que nadie comprobó. **Tres:** no se sabe quién es el paciente cuando es un hijo.
  **Cuatro:** la farmacia, el veterinario, la agencia de cuidado y el transporte médico usan la pantalla de un médico.
- Se termina en nueve mandatos en serie, más la subida privada, que va **antes que todo**. Se enciende por familia.

## 0. Datos de salud: primero esto

**La regla de fondo: To'Latino guarda lo mínimo para reservar.** El nombre del servicio y el motivo ya son datos de salud y se tratan como tales. No es consultorio y no guarda historia clínica.

| Dato | Se guarda | Quién lo ve | Hasta cuándo |
|---|---|---|---|
| Servicio y hora | sí | tú y quien atiende citas en ese consultorio | con la cita; al borrar la cuenta se borra el nombre del servicio (regla nueva: hoy la ayuda dice que la cita queda sin tu nombre ni tu teléfono) |
| Nombre del paciente, si no eres tú | cifrado (decisión 3) | igual | 30 días después de terminar |
| Edad | solo «menor» o «adulto». Fecha de nacimiento, nunca | igual | igual |
| «Mi familia» | solo si la creas tú: un nombre y tu relación | tú | hasta que lo quitas; vacío de fábrica |
| Seguro, tuyo o del niño | tipo, plan y 4 últimos | tú; el consultorio, mientras la cita está viva | en la cita queda «con seguro» o «sin seguro» |
| Motivo, nota y respuestas de la reserva | opción de una lista y nota cifrada | quien atiende citas | 30 días; con una Ayuda abierta, al cerrarla |
| Dirección, horas de cuidado, silla de ruedas, origen y destino | cifrado | la agencia o el chofer elegidos | 30 días |
| Lista de espera, lugar apartado, «no llegó» | sí | tú y ese consultorio | el día; «no llegó», 6 meses |
| Mensajes con el consultorio | sí, con el aviso «No escribas aquí síntomas ni resultados» | los dos | 12 meses (decisión 8) |
| Foto de una cuenta en la Ayuda | privada | tú, el consultorio y quien lleva el caso | 90 días |
| Hechos de una reseña | «tenía seguro», «se lo aceptaron» | públicos solo como conteo | con la reseña |
| Compra o renta de farmacia, óptica y equipo | como en Tiendas; en el recibo del banco sale el negocio, no el artículo | tú y el negocio | lo que pida la ley de impuestos |
| Diagnóstico, medicinas, resultados, órdenes, tarjeta del seguro | **no se piden ni se suben** | — | — |
| Tu mascota | nombre, especie, peso, vacunas | tú y la clínica | no es dato de salud de una persona |

**¿Cuadra con lo que hoy promete la ayuda?** Los 30 días de la nota, sí: es el plazo de `cita-con-doctores.md:16` y `privacidad-de-datos-de-salud.md:14`; el nombre del paciente y el motivo siguen el mismo reloj, y DO-0 lo deja con su prueba. Con «Borrar mi cuenta» se vacía todo a los 30 días de gracia, y lo de una cita
sin terminar cuando termine, con tope de 90 (`borrar-mi-cuenta.md:21`): el plazo más corto gana siempre. **Los 12 meses de los mensajes no cuadran:** hoy no se borran hasta que borras tu cuenta y la ayuda dice «Nada se borra» (`mensajes.md:21`). Si se aprueba la decisión 8, el borrado y la ayuda cambian juntos en DO-3, se avisa al
paciente y al consultorio 30 días antes, y una conversación reportada o con una Ayuda abierta espera a que se cierre.

La receta de lentes y el plan dental se construyen apagados y suman su fila aquí antes de encender.

**Las diez reglas.** Varias ya se cumplen y tienen guardián (`pushPrivadoSinTexto`, `privacidadSalud`, `compaSinDatosSensibles`, `sinFechaDeNacimiento`, `vidrioRoto`). DO-0 deja las diez con el suyo y su «al revés».
1. Ningún aviso que salga de la app lleva datos de la cita. Tampoco qué traer ni cómo prepararse: eso se lee dentro.
2. El Compa no trabaja con datos de Salud.
3. El equipo ve lo necesario para resolver, con motivo y registro.
4. Atender citas de Salud es un permiso propio de cada persona del negocio.
5. Nada de Salud entra en publicidad, recomendaciones, audiencias ni medición con terceros.
6. Ninguna zona ni aviso por ubicación alrededor de un consultorio.
7. Las estadísticas son conteos; con menos de cinco casos se dice «menos de 5».
8. Reseñas sin diagnóstico ni medicinas y con nombre corto; el consultorio contesta sin confirmar que esa persona fue paciente.
9. Exportar trae todo lo tuyo, y borrar la cuenta cumple esta tabla fila por fila.
10. Dato nuevo de Salud = fila nueva en esta tabla, o el guardián no deja subir.

**Qué ley nos toca (lo contesta el abogado, no este plan).** Si la app trabaja para el paciente, normalmente no es parte de la ley HIPAA; si recibe datos **por cuenta del consultorio**, puede ser su «asociado de negocio» y necesitar un contrato firmado
([HHS, apps de salud](https://www.hhs.gov/hipaa/for-professionals/special-topics/health-apps/), [HHS y FTC](https://www.hhs.gov/hipaa/for-professionals/special-topics/HIPAA-ftc-act/index.html)). Como una reserva tiene de las dos cosas, se construye como si
las dos aplicaran. Fuera de HIPAA pueden aplicarnos la regla federal de avisar una filtración ([FTC](https://www.ftc.gov/business-guidance/resources/health-breach-notification-rule-basics-business)) y leyes de estado como la de Washington, que pide permiso aparte
para datos de salud y prohíbe zonas alrededor de un consultorio ([RCW 19.373](https://lawfilesext.leg.wa.gov/Law/RCWPDF/RCW%20%2019%20%20TITLE/RCW%20%2019%20.373%20%20CHAPTER/RCW%20%2019%20.373%20%20COMBINEDCHAPTER.pdf)). **Se diseña con el criterio más estricto que conozcamos**; lo confirma el abogado, y lo que cambia por estado es dato.

## 1. Lo que está mal hoy (va primero)

### Precios que la app promete sin saber
| # | Qué pasa | Dónde |
|---|---|---|
| D1 [V] | «$0 con tu seguro, no pagas esta consulta», con Medicaid o CHIP, en **cualquier** servicio, también un blanqueamiento de $300 a precio fijo; la cita se guarda en $0 | `lib/salud-compat.ts:37`; `lib/citas-salud.ts:119` |
| D2 [V] | «Gratis · SIN SEGURO» para quien tiene un seguro que el consultorio no acepta, en un servicio que solo es gratis con seguro, si el consultorio no atiende sin seguro | `lib/salud-compat.ts:40-41` |
| D3 [V] | El precio sin seguro que el consultorio escribió al publicar se pierde y sale «$85», un número de fábrica | `lib/onb/datos.ts:248`; `lib/salud-pro.ts:27-29` |
| D4 [V] | «Cancelar es gratis hasta 24 horas antes», escrito a mano. En Salud no se cobra nunca y nadie lee la política del consultorio | `Consulta.tsx:169` |
| D5 [V] | Un servicio sin cita al que nadie puso precio sale «Gratis», contra CZ | `lib/salud-compat.ts:35` |

### Callejones y confusiones
| # | Qué pasa | Dónde |
|---|---|---|
| S1 [V] | El consultorio publica con servicios y precios, y **no se le puede pedir cita**: su lista se guarda donde nadie la lee. El panel dice «Aún no tienes servicios» y la ficha solo deja contactar | `publica/acciones.ts:199-200`; `lib/salud-publico.ts:52`; `lib/visible-publico.ts:65-70`; `app/panel/Servicios.tsx:97` |
| S2 [V] | Los seguros que marcó al publicar tampoco llegan: su ficha dice que no acepta ninguno | `lib/salud-pro.ts:27-29` |
| S3 [V en parte] | «No atendemos sin seguro» solo frena a quien dice «no tengo»; con un seguro que no aceptan, entra | `lib/citas-salud.ts:111`; `lib/citas-flujo.ts:509-520` |
| S4 [V] | Si el consultorio confirma solo, la cita queda confirmada sin que nadie revise el seguro, y ya no puede decir «no lo aceptamos» | `lib/citas-salud.ts:119`; `Consulta.tsx:170`; `lib/citas-flujo.ts:313` |
| S5 [V] | La cita de un hijo llega a nombre de la madre o el padre; el nombre del niño va, si acaso, en una nota opcional | `lib/citas-panel.ts:30`; `Consulta.tsx:97,106` |
| S6 | «Voy a domicilio» no pregunta la dirección; «DÓNDE» enseña la del consultorio | `Consulta.tsx:135`; `lib/citas-salud.ts:121-132` |
| S7 | Video sin enlace (LAUNCH 2424, bloquea abrir), y un aviso de «empieza en 10 minutos» que nadie manda | `Consulta.tsx:135,169`; migración 0058:25 |
| S8 [V] | Para cambiar la hora hay que cancelar y pedir otra | `Estado.tsx:251` |
| S9 [V] | La farmacia no tiene dónde subir su licencia: en Salud solo existen las de personas | `lib/panel.ts:184` |
| **S10 [V]** | **Con un seguro guardado no se puede elegir otro, ni «No tengo seguro».** Se toca y la marca vuelve sola al principal: una madre con Medicaid no puede pedir para un hijo que tiene CHIP | `consulta/Consulta.tsx:46`; `Salud.tsx:39-41` |
| S11 [V] | El consultorio llegó a su tope de citas del mes y la ficha sigue ofreciendo la cita. La persona hace los tres pasos y solo al enviar lee «no recibe más citas en línea», sin botón de llamar ni otro consultorio | `free_ops_cap` |
| S12 [V] | El alta trae Medicaid y Medicare ya marcados y no sugiere ningún servicio en medicina general, dental ni farmacia | alta de Salud |

### Promesas que nadie cumple
«Intérprete gratis, por teléfono o en persona», y «es tu derecho», aunque el consultorio lo tenga apagado (`Consulta.tsx:117,129,162`) · «Llega 15 minutos antes con tu tarjeta del seguro», también para un video y a quien no tiene seguro (migración 0058:24) · la espera de
una clínica sin cita, escrita a mano por el negocio y sin decir hace cuánto · «No atiendo sin seguro».

**Palabras de médico para quien no lo es:** el veterinario pregunta por tu seguro médico y si la cita es «para tu hijo», y avisa del dolor de pecho; la farmacia y el equipo médico, igual (`Consulta.tsx:86,95`; `Salud.tsx:50`).
**Pensilvania en una app de todo el país:** aseguradoras, planes de Medicaid, juntas de licencias y ejemplos del alta (`lib/citas-salud.ts:108`; `lib/mis-seguros.ts:14`; `lib/onb/datos.ts:236`; migración 0057).

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar y categoría | filtros de seguro, sin seguro, idioma, video | un solo botón para todos | entrar por lo que necesitas («examen para el trabajo», «vacunas de la escuela», «limpieza dental»); las diez familias |
| Ficha | precio con tu seguro, quién atiende, espera, 911 | «$0» y «Gratis» sin comprobar | licencia con estado y fecha; qué traer; atiende sin papeles de seguro, según ingresos |
| Pedir cita | tres pasos, hijo u otra persona, motivo, intérprete | paciente sin nombre | nombre del paciente, qué traer, reservar otra vez, lista de espera |
| Clínica sin cita | espera y cómo llegar | espera a mano | «voy para allá»: apartar un lugar, sin que sea una cita |
| En tu casa | | «voy a domicilio» sin dirección | dirección, zona, horas por semana, quién va |
| Traslado médico | | cita sin origen ni destino | recogida, destino, silla de ruedas, regreso |
| Farmacia, óptica, equipo | ficha y mensajes | flujo de médico | productos, apartar, medidas, renta por mes |
| Tu mascota | | flujo humano | nombre, especie, peso, vacunas al día |
| Tu cita | estados, voy tarde, cancelar, ayuda | | cambiar la hora, qué traer, lo que falta; si el consultorio llegó a su tope del mes, su teléfono y otros tres |
| Mi cuenta | Mis seguros, citas | | «Mi familia»: a quién le pides citas, borrable en un toque |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | horario, seguros, precio, licencias por persona | lo marcado se pierde | por especialidad; licencia **del negocio** (farmacia, laboratorio, agencia) |
| Servicios | consulta, video, sin cita, gratis con seguro, precio fijo | sin sugeridos | las siete formas que faltan (S-3); decir **qué seguro cubre qué** |
| Seguros e idiomas | lista, sin seguro, intérprete, espera | solo aseguradoras de un estado | las de su estado, con «confirmar cobertura» |
| Citas | confirmar, otra hora, no aceptamos tu seguro, pasar, cancelar | sin nombre del paciente | paciente, qué trajo, «no llegó», cita de seguimiento |
| Sin cita | espera a mano | | fila de hoy: quién viene, llamar al siguiente |
| Equipo | licencia por persona, en cola | | el permiso «atender citas» por persona (de fábrica, el dueño y quien ya confirmaba citas); qué pasa al vencer una licencia |

### Super Admin
Existe: catálogo de seguros, cola de licencias, analítica por conteos y ayudas. A medias: seguros solo de Pensilvania (`lib/admin-catalogo.ts:226`). Falta: seguros y programas por estado, reglas de licencia de Salud por estado (hoy ninguna), el interruptor de
video (DI), la vista del registro de accesos, lista de espera y faltas por consultorio en conteos, y qué consultorios dicen «$0» sin haberlo declarado.

**Dónde queda cada falta:** sección 6. **Después de abrir:** admisión completa en la app, comprobar la cobertura con la aseguradora en el momento, resultados, recetas y resurtido, conexión con el sistema del consultorio.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Zocdoc** | Elegir el seguro antes de ver horas; recordatorios escalonados antes de la cita (los nuestros, neutros); cancelar o cambiar desde la cita ([admisión](https://www.zocdoc.com/about/intake/), [formularios](https://www.zocdoc.com/patient-help/en/articles/8724711-how-do-i-fill-out-my-intake-forms-online), [cambiar](https://www.zocdoc.com/patient-help/en/articles/8724732-how-do-i-reschedule-or-cancel-my-appointment)) | DO-3, **sin** sus formularios médicos (decisión 2) |
| **Zocdoc** | Video: enlace en la confirmación y en el recordatorio, sin cuenta ni descarga, no se graba, o lo manda el proveedor ([servicio](https://www.zocdoc.com/provider-help/en/articles/8712831-what-is-zocdoc-video-service)) | PR-6 de Profesionales |
| **Solv** (sin cita) | Apartar un lugar diciendo claro que no es una hora garantizada, y el precio sin seguro a la vista ([precio](https://solvhealth.com/clearprice), [ejemplo](https://www.solvhealth.com/carespot-urgent-care-st--augustine-fl-0rDvOp)) | DO-4 |
| **Honor** (cuidado en casa) | Contratar por horas a la semana y pedir que vuelva la misma persona ([según un directorio](https://www.caring.com/senior-care/in-home-care/honor-home-care/)) | DO-5 |
| **1-800 Contacts** | Receta comprobada antes de vender lentes (ya comparado en `carril-servicios.md`, S-5) | DO-6, apagado |

Son páginas leídas por el buscador, no abiertas enteras. **Faltan comparaciones:** la segunda de sin cita, cuidado en casa y óptica, y las dos de farmacia, laboratorio, dental,
traslado médico y veterinario. Se hacen al empezar su mandato y, sin ellas, no se construye. Lo que seguirá faltando al terminar: admisión digital, cobertura comprobada al
momento, video propio, resultados y recetas. Lo que tendremos y ellas no juntan: español primero, precio sin seguro siempre a la vista, y consultorio, farmacia, cuidado en casa y traslado en el mismo sitio, sin guardar tu historia médica.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Emergencia | la ficha, la cita, el buscador y El Compa enseñan el 911 y, en crisis emocional, el 988. No diagnostican ni dicen «no es grave» |
| No aceptan tu seguro | te lo dicen antes de confirmar, siempre, también si el consultorio confirma solo: eliges pagar el precio sin seguro, otro consultorio o cancelar |
| Te cobran distinto | la app enseña lo que el consultorio declaró, con su fecha. La Ayuda junta los hechos y no decide cobertura. Sin seguro, en consultorios y clínicas hay derecho a un estimado por escrito si lo pides o si la cita es con al menos 3 días hábiles, y una cuenta que lo pase por $400 o más se puede disputar ([CMS](https://www.cms.gov/medical-bill-rights/know-your-rights/no-insurance)): la app lo dice y lleva ahí |
| Cita de un menor | al abrir solo piden citas las personas adultas. Quién puede dar permiso lo decide el consultorio con la ley de su estado. Dos tutores del mismo niño: cada uno ve solo lo que pidió. Un servicio confidencial de adolescentes se pide por teléfono |
| Alguien mayor pide que otro le haga la cita | «para otra persona», con su nombre y la casilla «tengo su permiso». Los avisos van solo a quien reservó |
| No llegas | «no llegó», después de la tolerancia. No hay cobro. A la tercera en un consultorio, este puede pedir que llames. No se marca a la persona en toda la app |
| El doctor falta | el consultorio pasa la cita a otra persona **con licencia vigente**, propone hora o cancela. Tú decides si aceptas a otra persona |
| La licencia vence | desde ese día no recibe citas nuevas con esa persona; las ya hechas se avisan y se pueden cambiar gratis |
| Consultorio suspendido o cerrado | no recibe citas nuevas; las confirmadas se cumplen (DE), salvo suspensión por licencia o por seguridad del paciente: se cancelan (decisión 6, con su detalle abajo) |
| Borras tu cuenta con una cita viva | la cita **no se corta**, como hoy promete la ayuda: tu nota se vacía al cumplirse los 30 días de gracia, y el nombre del paciente y del servicio salen cuando la cita termina, con tope de 90 días |
| Lugar apartado y la clínica se llena | se avisa y se puede soltar; nunca se promete una hora |
| La cuidadora no llega | a los 30 minutos sales a la agencia por teléfono y se abre la Ayuda; si la persona depende de ese cuidado, el aviso es urgente en el panel |
| El traslado no llega | la misma regla que Transporte, con el teléfono del consultorio de destino a la mano |
| Mascota en emergencia | clínicas que dicen abrir 24 horas, con su teléfono, sin pasar por el 911 |
| Teléfono compartido en la familia | avisos neutros, y «Ocultar citas de Salud de la pantalla de inicio» |

**Si el equipo suspende un consultorio por su licencia o por seguridad (decisión 6), en este orden:**
1. **Quien va hoy o dijo que va en camino, primero:** aviso al momento y, si en 10 minutos no lo abrió, el equipo llama. En cuidado en casa y traslados se avisa igual a la agencia, para que nadie salga; si alguien depende de esa visita, el equipo llama sin esperar.
2. **El aviso no dice el motivo ni el servicio.** Fuera de la app: «Tu cita del jueves cambió. Ábrela para ver qué sigue». Dentro: «Este consultorio no puede atenderte ese día. No es por algo que hiciste», tres opciones cerca que acepten tu seguro, y Ayuda. No se dice «sin licencia» ni «suspendido».
3. **Lo pagado.** La cita no se pagó en la app: no hay nada que devolver. Un producto o equipo pagado y sin entregar se devuelve entero. La renta en curso no se corta si la persona necesita el equipo: se decide con ella, y su depósito vuelve al devolverlo. Lo que pagaste en el consultorio
   se le reclama al consultorio: la Ayuda guarda los hechos y dice dónde quejarse en tu estado.
4. La persona no queda con «no llegó» ni con una cancelación. Si el equipo levanta la suspensión, la cita no revive sola: se ofrece pedirla otra vez.

## 5. Las reglas que se fijan antes de construir

**Dinero.** Ninguna cita, visita ni traslado de Salud se cobra en la app, ni depósito, ni tarjeta guardada, ni multa por no llegar, y así sigue. **No hay comisión ni pago por paciente:** pagar por traer pacientes de Medicaid o Medicare puede ser delito federal. La oficina federal que lo vigila
ya opinó sobre un directorio de citas en línea, y su respuesta solo protege a quien la pidió ([OIG 19-04](https://oig.hhs.gov/compliance/advisory-opinions/19-04)). Queda la suscripción Pro de precio fijo, **sin tope de citas en el plan gratis de Salud** mientras tanto: hoy son 10 al mes, y
quitar un tope pagando puede parecerse a pagar por pacientes. Un anuncio se cobra por tiempo, nunca por cita, y no ofrece regalos por reservar. Los productos y la renta de equipo se pagan como en Tiendas, **sin comisión** hasta que conteste el abogado, y la renta con depósito lleva el interruptor de DI.
**Qué modelo es seguro lo dice el abogado antes de encender.**

**Precio según tu seguro.** El consultorio declara, servicio por servicio, qué cubre cada seguro. Lo declarado se dice «normalmente sin costo con Medicaid; lo confirma el consultorio». Sin declarar: «pregunta tu copago» y el precio sin seguro. **La app nunca calcula un
$0.** «Gratis» rige como en CZ: solo si el negocio lo marca, y con quién.

**Por estado, siempre dato (DG).** Aseguradoras y nombres de Medicaid · qué licencia pide cada profesión y cada agencia, y dónde se comprueba · edad para pedir ciertas citas sin los padres · dónde quejarse · interruptor de video. Estado sin regla: el oficio con permiso no aparece.

**Licencias (rige DH).** Dos niveles: la persona (médico, dentista, enfermera, terapeuta, nutrición, veterinario) y el negocio (farmacia, laboratorio, agencia de casa, hospicio, transporte médico, ambulancia). «Verificada», «declarada» o «sin declarar», con estado y fecha; la
vencida nunca se enseña como verificada. Faltan clases: veterinario, podología, audiología, óptica, examen DOT y todas las del negocio.

**Lo que no se ofrece al abrir:** salud mental y adicciones de la subcategoría 38, la 40, telemedicina (57), venta con receta y sueros o tratamientos que la división dejó al abogado. Quien los busca ve el teléfono de los que existen, sin reserva.

**Gratis y Pro.** Gratis: citas, seguros, idiomas (también el aviso «habla español», que hoy es de Pro), lista de espera, avisos y todo lo que protege al paciente. Pro: fila de hoy con pantalla (**un número, nunca un nombre**), equipo con agendas y estadísticas por conteos. El Compa no
ofrece respuestas automáticas en Salud (DO-0).

## 6. Los mandatos, en orden (en serie, CF)

**Antes que todo: DO-0**, la subida del documento privado y las diez reglas de la sección 0 con sus guardianes. Es una sola para Salud y Profesionales: 7 a 9 horas, 18 %, contada una vez. Dos miradas. Bloquea encender cualquier familia.

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **DO-1** | Precios y promesas | **S10 primero**; D1 a D5, S3, S4, S11; intérprete y recordatorios; la licencia con su fecha: la vencida no recibe citas nuevas | 6 a 7 | 14 |
| **DO-2** | Catálogo y alta | cargar las 10 familias y las siete formas que faltan (S-3); S1, S2, S9 y S12; palabras según el tipo de negocio; qué cubre cada seguro; aseguradoras y licencias por estado, de persona y de negocio, **con su pantalla en el Super Admin**; buscar por necesidad | 11 a 13 | 27 |
| **DO-3** | La cita completa | S5 y S8; nombre del paciente y «Mi familia»; el permiso «atender citas»; qué traer; cambiar la hora; cita de seguimiento; lista de espera; «no llegó»; ocultar en el inicio; el plazo de los mensajes, si se aprueba; la suspensión por seguridad (sección 4) | 7 a 9 | 18 |
| **DO-4** | Sin cita y pruebas | apartar un lugar, fila de hoy, espera con su hora; laboratorio, imagen y vacunas: preparación, dentro de la app; examen DOT | 5 a 6 | 12 |
| **DO-7** | Dental, terapias y estética | estimado por fases, se paga allá; sesiones: cuántas van; estética, solo lo que la división dejó en normal | 4 a 5 | 10 |
| **DO-8** | Veterinario | la mascota, sus vacunas y recordatorios; urgencia de 24 horas; su propia reserva | 5 a 6 | 12 |
| **DO-5** | En casa y traslados | S6: S-7 y S-6 en Salud: dirección, zona, horas por semana, hasta 3 agencias, quién va, «No me siento seguro»; el traslado con el motor de Transporte, sin su cobro | 7 a 9 | 18 |
| **DO-6** | Farmacia, óptica y equipo | productos (S-5) con su impuesto; suplementos con aviso; equipo por mes (S-4); la receta, apagada | 6 a 8 | 16 |
| **DO-9** | Cierre | lo que quede del Super Admin, comparación final, inglés, teléfono y computadora, las diez familias de punta a punta | 7 a 9 | 18 |

| Familia | La completa | Se enciende con |
|---|---|---|
| Atención primaria y sin cita | DO-3; sin cita y DOT, DO-4 | DO-3 y DO-4 |
| Mujer, embarazo y fertilidad · Especialistas | DO-3 | DO-3 |
| Vista y audición | DO-3; lentes y audífonos, DO-6 | DO-3 (examen) y DO-6 |
| Dental · Terapias, nutrición y estética | DO-7 | DO-7; nutrición, con licencia |
| Vacunas, laboratorio, imagen y farmacia | DO-4 y DO-6 | DO-4 y DO-6 |
| Veterinario | DO-8 | DO-8 |
| Cuidado en casa y transporte | DO-5 | DO-5, con permiso verificado; enfermería (53) no trae sugeridos: se hace su lista antes |
| Salud mental | DO-3, con su aviso del 988 | DO-9; 38, 40 y todo el video, **cuando conteste el abogado** |

**Total: 58 a 72 horas y cerca del 145 % de los tokens de una semana; con DO-0, 65 a 81 horas y el 163 %.** El video (S7) lo hace PR-6 de Profesionales; si Doctores fuera antes, se mueve aquí (3 a 4 horas, 8 %).
**De qué depende:** DO-2, del filtro por permiso (CA-7a) y de «Reglas por estado». DO-5 espera a Transporte y a H-2; DO-6, a Tiendas: por eso van al final. **Si esas categorías no están, Doctores no cierra**, y conviene ponerlo después de ellas en el orden de DQ. Opus escribe lo de datos, permisos y dinero y
lo revisa otro modelo; Sonnet, las pantallas. Una subida por mandato, con capturas y ayuda. («DO» es el nombre del mandato, no una letra de DECISIONES.)

**Lista de comprobaciones de lo sensible (cada una es una prueba):** las diez reglas de la sección 0 · ninguna cita, visita ni traslado de Salud crea un cobro, una retención ni una comisión por ninguna vía · sin declaración del consultorio no sale $0 ni «Gratis» · con licencia vencida, o sin regla del estado, no entra
una cita nueva · pasar la cita a alguien sin licencia vigente se rechaza · cada fila de la tabla se borra en su plazo · la dirección solo la ve la agencia elegida. **Carreras, donde gana una y la otra recibe «ya cambió»:** dos personas y el último lugar, o el mismo hueco de la lista de espera · cambiar la hora a la vez que el
consultorio la pasa, la propone o alguien la cancela · «no aceptamos tu seguro» a la vez que cancelas · confirmar cuando la licencia vence en ese momento · «no llegó» a la vez que «voy tarde» · soltar el lugar a la vez que llaman al siguiente · dos envíos a la vez no pasan el tope de solicitudes.

### Ayuda y El Compa (ES/EN, en el mandato que la estrena)
Nuevas: «Pedir cita para un hijo», «Clínica sin cita», «Sin seguro: tu estimado por escrito», «Cuidado en casa», «Traslado médico», «Farmacia y equipo», «Tu mascota»; para el negocio «Abrir tu consultorio», «Qué cubre cada seguro» y «La fila de hoy». `privacidad-de-datos-de-salud.md` se revisa
en la subida de DO-0. El Compa busca consultorios por oficio, idioma, seguro y precio; no opina de síntomas, medicinas ni cobertura, y ante una urgencia da el 911 o el 988.

## 7. Pendiente de antes, y dónde entra
LAUNCH: HIPAA y abogado (164) → DO-0 y antes de encender · términos de reseñas (167 y 168) → DO-0 · video (2424) y su interruptor (2423) → PR-6 · espera fija de la semilla (2425) → DO-4 · edad mínima (2441) → DO-2 · marca «privado» del catálogo (2443) → DO-0 ·
purga de fotos (1060) → DO-0. Abogado: A-25 y A-26. S-3, S-5, S-6, S-7, S-9 y S-11 del carril Servicios quedan absorbidos aquí en su parte de Salud.

**Las ocho dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** el examen de inmigración (I-693) no se agrega · el veterinario sigue en Salud · pérdida de peso y sueros, solo la consulta y sin nombrar medicinas · planificación familiar, como está ·
laboratorio sin orden y ADN, no se sugieren · nutrición, solo con licencia · agencias y traslados, cada uno con el permiso de su estado, y camilla solo con ambulancia · paliativos y hospicio siguen juntos, y «acepta casos del trabajo» entra como dato del negocio.

## 8. Decisiones del fundador
Ya decidido, no se pregunta: en Salud las citas se pagan en la oficina (DL) · licencia vencida, se oculta (DH) · el video espera al abogado y tiene interruptor (DH, DI) · «Gratis», solo si el negocio lo marca (CZ).

| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Salud va sin comisión, sin pago por paciente y **sin tope de citas** en el plan gratis? | **Sí**, hasta que conteste el abogado. Tampoco comisión en farmacia, equipo ni traslado médico |
| 2 | ¿El paciente llena formularios médicos o sube documentos, como en Zocdoc? | **No al abrir.** Ve qué traer. Guardar historia médica pide contratos, auditoría y otro nivel de seguridad |
| 3 | ¿Se guarda el nombre del paciente cuando es un hijo u otra persona? El catálogo aprobado dice «sin nombre ni edad del menor» | **El nombre sí**, cifrado y 30 días: sin él, el consultorio no sabe quién viene. La edad no, solo «menor» o «adulto» |
| 4 | ¿«Mi familia» guarda nombres para no escribirlos cada vez? | Sí, solo si la persona la crea, y se quita en un toque |
| 5 | ¿Quién dice «$0 con tu seguro»? | Solo el consultorio, por servicio, y con «lo confirma el consultorio». La app deja de calcularlo |
| 6 | Un consultorio suspendido por su licencia o por seguridad, ¿cumple las citas ya hechas, como dice DE? | **No:** se cancelan, se avisa primero a quien va hoy, sin decir el motivo, y se ofrecen otros. Lo pagado en la app y no entregado vuelve entero (sección 4) |
| 7 | ¿El examen médico de inmigración (I-693) entra en la lista? | No al abrir; un consultorio autorizado puede decirlo en su descripción |
| 8 | ¿Cuánto se guardan los mensajes con un consultorio? | 12 meses desde el último. Es una promesa nueva: hoy duran hasta que borras tu cuenta |

## 9. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las diez reglas de datos con su guardián en verde, las diez familias probadas de punta a punta, la respuesta del abogado sobre HIPAA y la suscripción, y tu OK.

## 10. Para anotar (este carril no edita esos archivos)
- **PROGRESS:** plan de Doctores escrito, en espera del OK. **DECISIONES:** las ocho, cuando el fundador conteste; las dudas del catálogo, a REVISION como «lo más conservador, se puede cambiar».
- **LAUNCH, bloquea encender Salud:** DO-0; el abogado: ¿somos asociado de negocio del consultorio?, ¿hace falta contrato con cada uno?, ¿un tope de citas en el plan gratis es pagar por paciente?, ¿la suscripción, los anuncios por tiempo y la
  venta de equipo son seguros con Medicaid y Medicare?, ¿basta «tengo su permiso» al reservar por otra persona adulta?, ¿qué permiso aparte pide cada estado para datos de salud?
- **Orden propuesto:** DO-0 antes de encender **cualquier** familia de Salud o Profesionales, aunque el resto del plan espere su turno.
