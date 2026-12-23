# Iglesias y Religión, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GV).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`;
`INS` = `lib/inscripciones.ts`; `FP` = `lib/fe-publico.ts`; `Fe.tsx` está en `app/(app)/n/[id]/`.
Las letras sueltas (DE, DG, DH) son decisiones de `docs/DECISIONES.md`; Ni- y Cu- son mandatos de Niños y de Cursos; S-36, un trabajo de seguridad que ya lleva la sesión Pendientes.

## En corto

- Iglesias tiene 43 subcategorías en 9 familias y 360 servicios sugeridos, **ya cargados y apagados** (migración 0539). Horarios, próxima misa, ayuda gratis, «Pedir fecha» y catecismo con cupo están hechos en el código.
- **La app no cobra nada aquí y así sigue:** ni donativo, ni diezmo, ni enlace para dar. La base lo impide.
- Lo peor de hoy: la página dice pedir la boda con seis meses y el calendario da 60 días; la oficina «confirma la hora» y no hay dónde ponerla; «Hay ayuda hoy» sale con la despensa cerrada; un rosario de $15 sale como «donativo»; y la página contesta por la iglesia cosas que nadie le preguntó.
- Se construye lo que falta de verdad: **turno para la despensa sin papeles**, aviso de velorio, horarios por fecha especial, enlace a la transmisión y precios de la funeraria.
- Se termina en ocho mandatos, en serie. Es la categoría más barata.

## 1. Lo que está mal hoy (va primero)

### Lo que se dice del dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | **Tienda religiosa:** solo admite gratis, donativo o curso. El rosario de $15 sale «DONATIVO SUGERIDO · si no puedes, no se cobra», mientras la ficha dice «El precio de aquí es el de la caja» [C] **[visto]** | `lib/servicios.ts:58-71`; `Fe.tsx:29,35,37` |
| D2 | **Funeraria:** solo entra un total de $500 a $30,000. Una urna o un certificado de $20 no se pueden publicar [C] **[visto]** | `lib/servicios.ts:72` |
| D3 | Consejería dice «No. Es gratis» aunque el lugar haya puesto un donativo [C] | `FP:117`; `Fe.tsx:50` |
| D4 | La funeraria dice «Nada se agrega después» y, en la misma página, «Lo que va aparte se dice antes de firmar» [L] **[visto]** | `lib/fe-comun.ts:43`; `Fe.tsx:47,58` |
| D5 | «Hasta 12 pagos» es un texto fijo que promete plazos; falta el abogado [L] **[visto]** | `Fe.tsx:30`; `FP:122` |
| D6 | Lo sugerido para tienda y botánica se cargó con precio fijo, y el servidor solo acepta esa forma en una funeraria: no se puede activar [L] | migración 0539; `lib/servicios.ts:71` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **Boda o quinceañera:** la página dice «seis meses» y el calendario llega a 60 días [C] **[visto]** | `FP:115`; `INS:113,221` |
| S2 | **Sin hora:** eliges mañana, tarde o noche; la oficina «te confirma el día y la hora», pero solo puede confirmar. Y el aviso dice una hora que nadie fijó: 9 AM, 2 PM o 6 PM según la franja [C] **[visto]** | `INS:277,457` |
| S3 | La oficina solo puede proponer una de las primeras 21 fechas [C] | `INS:898` |
| S4 | **«Hay ayuda hoy»** sale abra o no abra ese día [C] **[visto]** | `Fe.tsx:53` |
| S5 | Una iglesia con despensa no puede decir días, horas, papeles ni «se acabó» [C] **[visto]** | `lib/fe.ts:117`; `app/panel/Fe.tsx:35-46` |
| S6 | La ayuda se abre solo con una solicitud ya pasada: a quien le cobraron en la despensa sin haber pedido nada no le sirve [L] | `lib/ayuda-cita.ts:187,237` |
| S7 | Una fecha confirmada nadie la mueve [L] | `INS:408,516,577` |
| S8 | Venció la otra fecha y la pantalla dice «La cancelaste tú» [L] | `app/(app)/insc/[num]/InscEstado.tsx:65` |
| S9 | Al día siguiente todo pasa solo a «terminado» y pide reseña, haya ocurrido o no [C] | `INS:766-771` |
| S10 | Horarios sin Semana Santa ni Navidad, y sin hora de fin [L] | `lib/fe.ts:57-138` |

### Promesas que nadie comprobó
Son respuestas fijas que salen solas, sin que el lugar las dijera [L]: «¿Visitan el hospital o la cárcel? Sí» (`FP:125`) · «¿Es privado? Sí. Lo que hablas se queda ahí» (`FP:117`; un consejero puede estar obligado a reportar algunas cosas) · la escuela bíblica «durante el servicio», cuando solo marcó que hay niños, y si no lo marcó, «Los niños se quedan con sus papás» (`FP:102`) · «Para bautizos y bodas te piden
registrarte» (`FP:107`) · «¿Puedo ayudar como voluntario? Sí» y «La ayuda es para cualquiera» (`FP:128-129`) · «Te piden una identificación con tu nombre» (`FP:126`) · «Nadie pregunta tu estatus», en misas y cultos (`FP:101`).

**Textos de un solo estado o país [L]:** repatriación solo a República Dominicana (`Fe.tsx:52`; `FP:121,148`); licencia de funeraria solo de Pensilvania; y el alta le pregunta «misas o cultos» a una despensa y a una tienda (`lib/onb/datos.ts:358-380`).

**Lo que está bien y no se toca:** cancelar siempre es gratis; los datos de un niño van cifrados; «Me pidieron dinero por la ayuda» va directo al equipo y pausa las fechas; la reseña no lleva fotos; El Compa no lee estas solicitudes.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **El alta promete «Salen arriba en tu página» y se pierden los horarios:** la parroquia marcó domingo 10 AM y miércoles 7 PM, y su página dice «PRÓXIMA MISA: Pregunta en la oficina». Como horas de oficina sí quedaron, así que sale «Cerrado» fuera de la misa. Los dos horarios y «Grupo de jóvenes» venían marcados de fábrica. Va en **Ig-1**.
- **Sale «IDIOMA: Inglés»** porque no marcó «Servicios bilingües». Sin respuesta no se dice idioma, y el alta lo pregunta. Va en **Ig-1**.
- D1: el rosario de $15 sale además con el botón **«Pedir fecha»**.
- S1: la boda pide «seis meses de preparación» y se puede pedir del 25 de diciembre al 21 de febrero.
- S2: la oficina confirmó sin poner hora; el aviso dijo «9 AM» y la página del cliente, «En la mañana».
- S4: con el miércoles marcado como cerrado, la despensa dice a la vez «Cerrado · abre mañana» y «Hay ayuda hoy».
- Un evento de «Culto, vigilia o retiro» propone $15 de inscripción de fábrica (leído, migración 0106:69): pasa a gratis en **Ig-1**.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría | próxima misa, idioma, despensa, transporte | «sin papeles» con la frase contraria | «abierto hoy» de verdad, 9 familias |
| Ficha de iglesia | horarios, ficha por tipo | respuestas inventadas | fechas especiales, transmisión, grupos con «Quiero ir» |
| Pedir fecha | día y franja | 60 días, sin hora | hora exacta, qué llevar, charla antes, moverla |
| Ayuda (comida, ropa) | «Ve directo» | «hoy» no es hoy | **turno**, cada cuánto se puede volver |
| Funeraria | total, 24 horas, llamar | un solo país | lista de precios con fecha, piezas, países |
| Aviso de velorio | | | la página, para compartir |
| Tienda religiosa | contacto | precio como donativo | precio de caja (apartar, después de abrir) |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas | las mismas para todos | las de su familia |
| Horarios | hasta 21 | | por fecha, hora de fin, enlace en vivo |
| Hoy | por responder | sin hora | poner hora, mover, «se dio / no se dio», sonido y refresco |
| Despensa | se acabó hoy | solo lugares de ayuda | también iglesias; turnos y su lista |
| Funeraria | total, plan | | lista de precios, avisos de velorio |

### Super Admin
Existe: cola «Posible estafa», analítica y plazo de respuesta. Falta: avisos de velorio por revisar, licencia de funeraria por estado, y turnos en la vista del negocio **sin nombres**.

**No recorrido, y se prueba en su mandato:** D3, D6, S3, S6 a S10, el catecismo con grupos, qué preguntas salen en una mezquita o una sinagoga, y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Plentiful** | Turno para la despensa desde el teléfono, por app o mensaje y en varios idiomas ([despensas](https://www.plentiful.org/pantries)) | Ig-6 |
| **Church Center** | Inscribirse a un evento o grupo de la iglesia en un paso ([cómo](https://help.planningcenter.com/en/register-for-an-event.html)) | Ig-5 |
| **Ever Loved** | Aviso de funeral con fecha, hora y lugar para compartir ([avisos](https://everloved.com/funeral-announcements/)) | Ig-7, sin su recaudación |
| **MassTimes** | Horarios por idioma y la **fecha en que se actualizaron**, a la vista ([quiénes son](https://masstimes.org/components/about/about.html)) | Ig-4 |
| **Legacy.com** | El aviso lo escribe la funeraria o el periódico, con foto y datos del servicio ([publicar](https://www.legacy.com/place-an-obituary/seattle)) | Ig-7 |
| **Regla de funerarias** (Comisión Federal de Comercio) | Lista de precios por escrito; compras solo lo que quieres ([guía](https://ftc.gov/business-guidance/resources/complying-funeral-rule)) | Ig-2 |

Son páginas leídas por el buscador, no abiertas enteras. Lo que seguirá faltando frente a ellas: dar dinero desde la app ([Tithe.ly](https://get.tithe.ly/compare/planning-center-alternative) lo hace), transmisión propia, directorio de miembros y sermones guardados. Lo que tendremos y ellas no juntan: todas las iglesias, despensas y
funerarias del pueblo en un solo lugar, en español, y ayuda sin que nadie pregunte tus papeles.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Llegas y la despensa está cerrada | «hoy» sale del horario, de la fecha especial y del «se acabó»; al cambiar, se avisa a quien sacó turno con su cuenta |
| Se acabó la comida con turnos dados | aviso al momento, y eliges primero para el próximo día que abra |
| No fuiste a tu turno | nada: sin castigo ni marca. El turno se libera a los 20 minutos |
| Sin teléfono o sin cuenta | se atiende igual, o el lugar lo apunta allí con un apodo; **el turno nunca es obligatorio** y la página lo dice |
| Alguien quiere ocupar muchos turnos | uno a la vez por cuenta con teléfono verificado |
| Te pidieron papeles o dinero | botón en la ficha del lugar, aunque no hayas pedido nada antes, con cuenta y una vez por lugar cada 30 días. Va al equipo y **no pausa nada hasta que alguien lo mire**; con una solicitud tuya, pausa como hoy |
| La oficina no contesta tu fecha | vence y avisa; se ofrecen otras iglesias que sí contestan |
| Hay que mover la boda | cualquiera propone, el otro acepta; la fecha vieja se guarda hasta entonces |
| La iglesia cancela una boda confirmada | motivo obligatorio, aviso al momento, y el equipo ayuda a buscar otra si faltan menos de 60 días |
| Alguien en crisis pide consejería | la línea 988 y el 911 antes que el formulario, como hoy |
| Aviso de velorio falso, o la familia no lo quería | lo publica solo la funeraria o la iglesia, y queda guardado qué familiar dio permiso y cuándo. «Quitar este aviso» está en la misma página, sin cuenta: se esconde al momento y el equipo lo revisa después |
| Cambia o se cancela el velorio | se cambia las veces que haga falta y avisa a quien lo guardó |
| El lugar se va de To'Latino | DE: fechas y turnos se avisan; el aviso, neutro donde toca |

## 5. Las reglas que se fijan antes de construir

### Dinero
- La app **no cobra ni recibe** nada en Iglesias, tampoco por enlace. El donativo es sugerido y dice «si no puedes, no se cobra». Los sacramentos no tienen precio.
- **Precio de caja** solo en tienda religiosa y botánica, y **piezas** solo en funeraria: se pagan allá. Es una forma nueva, sin depósito, que ninguna otra familia puede usar.
- La funeraria enseña su lista de precios con fecha. La regla federal la exige en persona y por teléfono; enseñarla en la app es decisión nuestra (decisión 4). «Hasta 12 pagos», y los planes de funeral o cremación por adelantado, **apagados hasta el abogado** (DH).
- Recibir donaciones dentro de la app tiene su propia ley en algunos estados ([California](https://www.dwt.com/insights/2024/06/california-ab-488-charitable-funds-rules-in-effect)): otra razón para no hacerlo al abrir.

### Lo que la página dice
Una respuesta sale **solo si el lugar la contestó** en el alta o en su página. Lo no contestado no se inventa: «Pregúntales». «Sin papeles» y «piden identificación» no pueden salir juntos. «Es privado» dice también cuándo no puede serlo.

### Datos: religión, necesidad y papeles
1. Ir a una iglesia, pedir ayuda o consejo dice mucho de una persona. En la pantalla bloqueada, en los correos y en los archivos va siempre el texto neutro.
2. Todo lo de religión y necesidad lleva el nivel más alto de protección. Esas reglas las construye S-36; Ig-1 depende de ese trabajo y no lo repite.
3. **Turno de despensa:** un apodo y para cuántas personas, unido a tu cuenta solo para avisarte. Sin apellido, documento, dirección, ingresos, estatus ni motivo; el lugar no puede añadir preguntas ni ve tu teléfono.
   Vive en su propia tabla y se borra a los **7 días** del turno, con sus avisos. «Puedes volver desde el día 14» es solo una fecha que ves tú, y se borra ese día. La lista la abre quien el lugar autorice, solo la de hoy, y queda anotado. Al
   imprimir dice «destrúyela al terminar». To'Latino ve cuántos turnos hubo, nunca de quién. El aviso dice «Tu turno es a las 10»: ni comida ni lugar. Si un programa exige papeles, lo hace el lugar, allá, y la página lo dice antes.
4. Nunca se entrega a nadie una lista de quién pidió ayuda; si una autoridad la pide, contesta To'Latino por el camino legal, y casi no habrá qué entregar.
5. Al borrar la cuenta (DE): los turnos, los grupos y lo que nadie aceptó se van ese día; una boda o un bautizo ya confirmado sigue y se borra al terminar, con el tope de 90 días.
6. Menores: rigen las reglas de `ninos-completa.md`; en el catecismo, la quinceañera y el grupo de jóvenes inscribe un adulto.
7. **Aviso de velorio:** nombre, foto opcional, fecha, hora y lugar. Nunca la causa. Si es en una casa (un novenario), sale la zona y «pregunta a la familia», no la dirección. Si quien murió es menor, solo el nombre de pila y sin foto; tampoco se
   nombra a otros menores. No sale en buscadores salvo que la familia diga que sí; a los 30 días se cierra y se borran la foto y los datos.

### Permisos y orden
- Licencia de funeraria **de su estado**, verificada, para vender servicios funerarios (DG, DH). Ayuda migratoria: orientación, nunca «arreglar papeles»; llenar formularios, apagado hasta el abogado, igual que la ayuda con la renta o la luz.
- Todas las religiones con el mismo trato y su propio vocabulario. Nada se ordena ni se recomienda por la fe de la persona, y no hay lugares pagados arriba.
- Botánica: se nombra el producto, nunca lo que promete.

### Gratis y Pro
Como hoy: hasta 10 solicitudes al mes gratis. **Turnos de despensa, fechas especiales y avisos de velorio: gratis y sin tope**; a quien reparte comida no se le cobra.

## 6. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **Ig-1** | Promesas y datos | las reglas de lo que la página dice y las siete de datos; D3 a D5; S4, S5, S6 y S8 | 6 a 7 | 14 |
| **Ig-2** | Precios de verdad | D1, D2, D6: precio de caja y piezas; lista de precios con fecha; países de repatriación, con días | 4 a 5 | 10 |
| **Ig-3** | Alta y catálogo | los 360 ya cargados: que lleguen al panel sus marcas (sin papeles, no es consejo legal, no es terapia) y sus botones; preguntas por familia; licencia por estado | 4 a 5 | 10 |
| **Ig-4** | Horarios | S10: por fecha, hora de fin, «actualizado el…», enlace a la transmisión (sin reproductor propio); «abierto hoy» | 4 a 5 | 10 |
| **Ig-5** | Fechas y grupos | S1 a S3, S7, S9: hasta 6 y 18 meses, hora exacta, qué llevar, charla, mover, «se dio»; grupos con «Quiero ir»; sonido y refresco | 6 a 7 | 14 |
| **Ig-6** | Turno de despensa | cupos por hora, cada cuánto, lista para imprimir o tableta, se acabó, sin cuenta si hace falta | 7 a 8 | 16 |
| **Ig-7** | Aviso de velorio | velorio, misa, novenario y memorial; compartir, guardar, mapa; permiso de la familia; revisión y quitar | 6 a 7 | 14 |
| **Ig-8** | Cierre | alta de punta a punta, triángulo, ayuda ES/EN, comparación final, las 9 familias, capturas en teléfono y computadora | 5 a 6 | 12 |

**Total: 42 a 50 horas y cerca del 100 % de los tokens de una semana.** El porcentaje es una estimación.

**Comprobaciones que son una prueba cada una:** (1) ninguna ruta de Iglesias crea un cobro; (2) el precio de caja no entra en una misa ni en una despensa; (3) las reglas de datos de la sección 5, en cada puerta; (4) el turno se borra a los 7 días y al borrar la cuenta; (5) dos por el último turno, entra uno, y nadie tiene dos; (6) una respuesta no contestada no
sale; (7) la hora del aviso es la que puso la oficina, en la zona del lugar; (8) un velorio lo publica solo quien puede y desaparece al quitarlo; (9) una boda a 17 meses se puede pedir y se recuerda.

**Guardián que cambia, dicho antes:** `ayudaGratisIglesia` admite hoy solo gratis, donativo, curso y total de funeraria. Ig-2 lo sustituye por uno más estricto, con su «al revés»: el precio de caja existe **solo** en tienda y botánica, y las piezas **solo** en funeraria, siempre con depósito en cero; la forma nueva entra también en `lib/cobro/fe.ts` (`formaConMotor`). El resto sigue igual: ningún texto de
Iglesias dice que se cobra sin negarlo, y el aviso neutro no se toca aquí.

**Depende de:** S-36 (Ig-1), Ni-1 y Cu-1a para el catecismo; migraciones 1020–1039.

## 7. Pendiente de antes, y dónde entra
Sellos y ley de funerarias, ayuda migratoria y «hasta 12 pagos» (LAUNCH 185) → el dato en Ig-3; la ley, el abogado · permisos por estado (LAUNCH 2438) → Ig-3.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** servicios funerarios y funeraria siguen como dos · estudio bíblico personal y bautismo solo si el lugar los activa · botánica: velas, imágenes y hierbas nombradas sin prometer; artículos de santería, si el negocio los escribe, con el mismo trato · las fiestas
patronales, como fecha especial y evento, no como servicio · la Virgen de la Providencia se escribe a mano por ahora · un consejero con licencia va en Salud · ayuda con la renta o la luz, apagada.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Donaciones, diezmo u ofrenda en la app, o un enlace para dar? | **No al abrir.** Tiene su propia ley en algunos estados y mezcla dinero con ayuda |
| 2 | ¿Turno de despensa en la app? Sería el primer dato de necesidad que guardamos | **Sí,** con apodo, sin papeles, nunca obligatorio, borrado a los 7 días y sin que To'Latino vea de quién es |
| 3 | ¿Con cuánta antelación se pide una fecha? | **Bautizo, 6 meses; boda y quinceañera, 18** |
| 4 | ¿Una funeraria tiene que enseñar su lista de precios? | **Sí para salir con «precio claro»;** sin lista aparece, con «pregunta el precio» |
| 5 | ¿Quién publica un aviso de velorio? | **Solo la funeraria o la iglesia,** con permiso de la familia. Las personas, después de abrir |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben las páginas de Iglesias que ya existen en `docs/ayuda/`. Nuevas: sacar turno en la despensa · me pidieron papeles o dinero por la ayuda · pedir fecha para un bautizo o una boda · qué debe decirme una funeraria · publicar un velorio · quién ve lo que pido. El Compa no opina de religión, no recomienda una fe, no da consejo
legal ni de inmigración, y ante una crisis pone el 988 y el 911 primero.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 9 familias probadas de punta a punta (menos lo que espera al abogado), ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Iglesias listo. Con él, las 17 categorías tienen plan o dueño.
- **DECISIONES:** las cinco de arriba, cuando se contesten.
- **LAUNCH:** Ig-1 (respuestas inventadas) como **bloqueo para encender** Iglesias.
- `catalogo-indice.md` dice todavía «pendiente» en listas aprobadas el 22 dic («Apruebo las 9», `catalogo-abierto.md:130`): actualizarlo.
