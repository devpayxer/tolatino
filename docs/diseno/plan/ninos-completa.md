# Niños, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GQ).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`.
Las letras sueltas (DE, DG, DH, EA) son decisiones de `docs/DECISIONES.md`; «lo vivo» es el mandato que termina o devuelve lo que un negocio deja a medias.

## En corto

- Niños tiene 35 subcategorías en 8 familias y 299 servicios sugeridos, aprobados y **sin cargar**. Pedir cupo por edad, confirmar, lista de espera, cancelar, reseña y ayuda están hechos en el código.
- **Primero, los datos de los menores** (mandato Ni-1): va **antes que todo**, también antes que los arreglos de Cursos; depende solo de S-36. Lo que ya está bien es bastante: nombre de pila, edad o grado y una nota, cifrados, con cada vista anotada y borrados a los 30 días.
- Le falta lo que un padre usa de verdad: visitar la guardería antes de decidir, saber cuándo se abre un cupo de la edad de su hijo, pagar la semana y saber quién lo recogió.
- Usa el motor de Cursos. Sus arreglos (grupos por semana que se cierran solos, espera que no ofrece, alta que no llega, mensualidad, retiro) van en `cursos-completa.md`, Cu-1a, Cu-1b, Cu-2, Cu-4 y Cu-5, antes que Ni-2 en adelante. No se cuentan dos veces.
- Se termina en siete mandatos, en serie.

## 1. Lo que está mal hoy (va primero)

**Heredado de Cursos, y aquí duele más:** el after school y el campamento por semana se cierran solos al día siguiente de empezar (S1 de Cursos) · lo que el dueño elige en el alta, licencia y edades incluidas, no llega al motor (S2) · nadie ofrece el cupo que se libera (S10).

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Una guardería tiene **dos precios por semana**: el de su herramienta (sale en la tarjeta y la ficha) y el del servicio (el que se copia al pedir cupo). Nada los iguala [L] **[visto]** | `lib/ninos.ts:71-74,120`; `app/(app)/n/[id]/Insc.tsx:117`; `lib/inscripciones.ts:280` |
| D2 | La semana no se puede pagar en la app ni queda registro de lo pagado [C] | `lib/inscripciones.ts:255-257` |
| D3 | «Gratis si calificas» (el texto de Head Start) sale en cualquier servicio en $0 que no se marcó gratis [C] **[visto]** | `app/(app)/n/[id]/Insc.tsx:32,117`; `lib/ninos.ts:129` |
| D4 | Un campamento de seis semanas hay que pedirlo seis veces; no hay precio por hermanos ni por pagar antes [L] | motor de inscripciones |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **No se puede pedir una visita a la guardería.** El alta promete «Cupos y visitas» [L] **[visto]** | `lib/onb/datos.ts:53`; no existe la función |
| S2 | La lista de espera no guarda la edad del niño ni para cuándo se necesita: el lugar ofrece a ciegas [L] | `lib/inscripciones.ts:682` |
| S3 | Con el **grado** en vez de la edad no se comprueba que el cupo sea para ese niño. En un programa con grupos no se compara la edad con las del lugar [C] **[visto]** | `lib/inscripciones.ts:234` |
| S4 | Una guardería que no cargó sus edades acepta solicitudes sin cupo ni grupo [C] | `lib/inscripciones.ts:215-236` |
| S5 | El lugar no puede proponer otra edad, solo otro grupo [L] | `lib/inscripciones.ts:432-440` |
| S6 | Fiesta infantil, foto, corte, terapia y renta de cuna salen todas con el botón «Inscribir» o sin forma de pedirse [L] | `lib/ninos.ts`; el motor solo tiene curso, mes, semana, clase y hora |
| S7 | El campamento por semana que ya terminó sigue «Activo» hasta que alguien lo cancele [C] | `lib/inscripciones.ts:770` |

### Promesas que nadie cumple
- **[visto]** «Solo recogen personas autorizadas, con identificación», como regla que no se apaga: **no hay ninguna función detrás** (`app/panel/Ninos.tsx:77,95`; `Insc.tsx:92`) [L].
- **[visto]** «Trae una identificación el primer día», también para un niño de 3 años (`InscEstado.tsx:60`) [L].
- **[visto]** «Horario extendido · 6 AM a 6 PM», escrito fijo: el lugar no lo puede cambiar (`app/panel/Ninos.tsx:71`) [L].
- «Este grupo… (llega con las inscripciones)»: ya llegaron (`lib/edu.ts:147`) [C].

**Textos de un solo estado:** «licencia del estado de PA (DHS)» en la ficha [C] (`Insc.tsx`), el nombre del subsidio (CCIS), «Sí, de Pennsylvania (DHS)» en el alta (`lib/onb/datos.ts:326`; DHS es su departamento de servicios humanos), ChildLine 1-800-932-0313 en la ayuda, y un solo tipo de licencia en el
motor (`lib/ninos.ts:28`). En otro estado una guardería **no puede** tener su licencia reconocida [C].

**Lo que está bien y no se toca:** nunca se pide fecha de nacimiento, foto ni salud; el nombre del niño no sale en avisos ni en reseñas; las reseñas no llevan fotos; El Compa no lee nada de Niños; «No cuidaron bien a mi niño» va directo a To'Latino.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **La guardería contesta «Sí, de Pennsylvania (DHS)» en el alta y su página publica «No tiene licencia del estado».** No entra nada en la cola de licencias y no cambia después. Mientras no se revise, debe decir «Licencia por verificar». Va en **Ni-2**, y es lo primero de la categoría que ve un dueño (`lib/ninos.ts:28`; `lib/ninos-comun.ts:50`).
- D1 se ve en la misma página: subí el precio en la herramienta y la ficha enseña «$235/semana» y «$240 la semana»; al pedir cupo se copia $235.
- S3, enviado y aceptado: un niño de **octavo grado** en el cupo de 2 años de una guardería de 2 a 5 (y ocupó el único cupo), y uno de **2 años** en un campamento de 6 a 13.
- El grupo semanal del after school se cerró al día siguiente de empezar (adelantando la fecha en la base local) y la página lo siguió ofreciendo, ya sin fecha.
- «Cita para WIC» pide los datos de un niño y dice «$0 LA CLASE»; «Elige el sesión» en el campamento. Van en **Ni-2**.
- El alta marca tres programas con precio de fábrica y no guarda ninguno.

## 2. Pantalla por pantalla

### Cliente (el padre, la madre o el tutor)
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría y buscar | filtros de subsidio, comidas, turno de noche | la tarjeta dice las edades | **filtrar por la edad de mi hijo**, por fecha de inicio y por zona de trabajo o casa; las 8 familias |
| Ficha | licencia, cupos por edad, precio, comidas | dos precios (D1) | cuántos niños por adulto (lo dice el negocio), tipo de licencia, calidad del estado, enlace al registro público |
| Pedir visita | | | día y hora, con una lista corta de qué mirar |
| Pedir cupo | por edad | sin fecha en que se necesita | horario que necesito, hermanos, varias semanas a la vez |
| Lista de espera | posición | a ciegas (S2) | edad, fecha y qué hacer si me ofrecen; salirme |
| Mis hijos | | se escribe todo cada vez | nombre de pila y edad guardados, si el padre quiere |
| El día | | | entró, salió, quién lo recogió (decisión 3) |
| Pagos | matrícula | | semana o mes en la app, recibo anual para los impuestos |
| Ayuda | motivo directo a To'Latino | | antes de empezar |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas | no llegan al motor | licencia por tipo y estado, edades, horario real |
| Cupos | por edad | un cupo suelto | cupos que se abren en una fecha («3 en septiembre»), por días de la semana |
| Visitas | | | horas de visita, confirmar, marcar que vinieron |
| Inscritos | lista con datos cifrados | | hermanos, tutor que recoge, mensaje a las familias |
| Entrada y salida | | | pantalla del día, en tableta o teléfono |
| Cobros | | | semana o mes, atrasos, parte que paga el subsidio |

### Super Admin
Existe: cola «Cuidado de niños» (4 horas), licencias, analítica, ficha 360 sin datos del niño. A medias: un solo tipo de licencia. Falta: tipos de licencia por estado con su registro, teléfono de reporte por estado, antecedentes declarados con su fecha, y
quién miró datos de un menor y por qué, en una lista.

**No recorrido, y se prueba en su mandato:** S4 (guardería sin edades), S2 y S5 (lista de espera), S7, el borrado de cuenta de un padre tabla por tabla y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Winnie** | Cada guardería enseña edad, horario, fecha de inicio, cupos y licencia; la espera va por salón, no una sola fila ([esperas](https://winnie.com/resources/how-daycare-waitlists-work)) | Ni-2, Ni-3 |
| **Winnie** | Visita antes de decidir, con lista de qué preguntar ([lista](https://winnie.com/resources/checklist-for-touring-a-daycare)) | Ni-3 |
| **Brightwheel** | Entrada y salida con QR o código, firma y personas autorizadas ([cómo](https://help.mybrightwheel.com/en/articles/942374-student-check-in-overview), [tutor](https://help.mybrightwheel.com/en/articles/8640348-check-in-students-as-a-guardian)) | Ni-5 |
| **Care.com, lo que no se copia** | La FTC le cobró $8.5 millones: anunciaba más trabajos y mejor paga de lo real, y cancelar era difícil ([FTC](https://www.ftc.gov/news-events/news/press-releases/2024/08/ftc-takes-action-against-carecom-deceiving-caregivers-about-wages-availability-jobs-its-site)) | Ni-6: niñera sin promesas de antecedentes |

Son páginas leídas por el buscador, no abiertas enteras. Lo que seguirá faltando frente a ellas: fotos y diario del niño durante el día (no se hace, a propósito), cámara en vivo, revisión de antecedentes hecha por nosotros y pago del subsidio dentro de la app.
Lo que tendremos y ellas no juntan: español primero, precio a la vista, y del cupo a la fiesta de cumpleaños en el mismo sitio.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Alguien no autorizado viene a recoger | el lugar decide y llama al tutor; la app enseña solo los autorizados de ese niño. Botón con el 911 a la vista |
| Papás separados | los datos los ve solo quien inscribió. Con Ni-5 puede además nombrar quién recoge; esa persona no ve la inscripción, ni la exporta, ni la borra. Un papel de un juez se enseña en el lugar. La app **no** decide custodia ni guarda ese papel |
| Un niño corre peligro | 911 y el teléfono de reporte de **su estado**; el caso entra directo a To'Latino, en 4 horas, sin avisar al lugar |
| La licencia vence o la quitan | deja de recibir familias nuevas ese mismo día; a las inscritas se les avisa; lo ya pagado se cumple o vuelve, y **no se cobra otra semana** hasta que la licencia esté al día |
| El lugar cierra un día | aviso a todas las familias; si la semana se pagó en la app, vuelve ese día según lo que el lugar dijo antes de cobrar |
| El niño se enferma | la regla del lugar, escrita antes de inscribirse. La app no pregunta qué tiene |
| Recoge tarde | el cargo del lugar se enseña antes de inscribirse; la app no lo cobra |
| Se ofrece un cupo y nadie contesta | 48 h y pasa a la siguiente familia; la primera vuelve al final si quiere, no desaparece |
| La visita: no fue el padre, o no había nadie | como en las visitas de casas; tres plantones de un lugar abren caso |
| Cumple años y ya no cabe en su salón | aviso al padre y al lugar 60 días antes, solo si el padre guardó la edad |
| Se retira después de empezar | la semana empezada no vuelve, las siguientes sí. Donde el estado manda otra cosa, manda el estado (Cu-5) |
| La familia disputa el cobro | EA, como en Cursos |
| El campamento no se llena | vuelve todo, o la familia elige otra semana |
| El padre borra su cuenta | lo terminado o no aceptado se borra en ese momento, no a los 30 días. Lo que sigue en curso, según DE: se conserva hasta que termine, con su tope de 90 días, y se borra entonces |

## 5. Las reglas que se fijan antes de construir

### Los datos de un menor (mandan sobre todo lo demás)
1. **Solo lo mínimo:** nombre de pila, edad o grado, horario y una nota corta (y, solo si se aprueba la decisión 3, el nombre de pila de quien recoge). Nunca apellido, nacimiento, foto, escuela si no hace falta, salud, alergias, medicinas, seguro, ingresos ni estatus. Las alergias y las medicinas se dicen en el lugar, en papel.
2. **Quién lo da:** un adulto con cuenta que declara ser madre, padre o tutor. Queda guardado qué texto aceptó, su versión y cuándo, como ya se hace con el plan de pagos.
3. **Un menor nunca tiene cuenta por aquí.** Lo de un menor va siempre por este mismo camino, en todas las categorías con clases.
4. **Quién lo ve:** quien lo escribió y las personas del lugar que lo necesitan para ese día. El equipo de To'Latino, solo con un caso abierto y un motivo. Cada vista queda anotada.
5. **Cuándo se va:** 30 días después de terminar. Una inscripción que nadie termina se pregunta cada 90 días («¿sigue viniendo?») y se cierra sola si nadie contesta en 30.
6. **Dónde no sale nunca:** avisos, correos, SMS, pantalla bloqueada, reseñas, analítica, archivos que descarga el negocio, El Compa.
7. **El padre puede pedir su copia y borrarla.** Hoy su archivo no trae los datos del niño: se añade.
8. **La ley federal de datos de menores (COPPA)** cambió y rige completa desde el 22 de abril de 2026 ([regla](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)). Protege lo que da un niño; si cubre lo que da
   su padre no lo resolvimos: pregunta A-27 al abogado.
9. **Rigen en todos los motores, no solo en inscripciones:** el corte, la foto, la terapia, la fiesta y la renta de cunas pasan por Citas, Salud, Fiestas y Rentas, y ahí la edad o los días de nacido de un niño son el mismo dato, cifrado y con la misma fecha de borrado.
10. Todo lo de esta lista lleva guardián y su «al revés».

### Entrada y salida (solo si se aprueba la decisión 3)
Se guarda qué día y hora entró y salió, y quién recogió: 30 días, o lo que la licencia de su estado obligue (dato, con el abogado). En una tableta sin internet se ve solo la lista de **hoy**, cifrada y con su PIN; caduca esa noche y se borra. Sin conexión, el código no basta: el lugar llama al
tutor. Quitar a un autorizado vale al instante con conexión, y la tableta dice cuándo se puso al día por última vez.

### Cuidado con licencia
- **Licencia vigente para su estado = recibe solicitudes, visitas y pagos.** Sin ella, publica y se le llama; la ficha lo dice. Rige también en cuidado en casa. El cuidado de noche o de fin de semana y el de después de la escuela son más estrictos: por la división aprobada (DH), **sin licencia verificada no se ofrecen**. El servidor lo decide en cada paso.
- Los tipos de licencia, su registro, el nombre del subsidio, la calidad (Keystone STARS en Pensilvania), cuántos niños por adulto y el teléfono para reportar son **datos por estado** (DG). Un estado sin su regla cargada: nada de cuidado recibe solicitudes.
- La ficha nunca dice «cuidado seguro». Los antecedentes son siempre «declarados por el lugar», con su fecha, nunca «verificados».
- En un cuidado en casa la dirección exacta sale solo a la familia confirmada o con visita confirmada.

### Dinero
| Forma | Cuándo se cobra | Si se cancela |
|---|---|---|
| Apartar el cupo (matrícula) | al confirmar el lugar | antes de empezar, vuelve, salvo lo que el lugar dijo que no devuelve y hasta un tope (decisión 2; en campamento manda su fila) |
| Semana o mes | al empezar, con la pieza de Cu-4 | se avisa con el plazo del lugar, máximo dos semanas |
| Con subsidio | solo la parte de la familia; la del estado no pasa por aquí. El lugar escribe ese monto al confirmar, la familia lo acepta y hasta entonces no se cobra nada; cambiarlo pide otro sí | igual |
| Campamento | una matrícula y después cada semana | hasta 14 días antes, vuelve todo; después, lo que diga el lugar, dicho antes y nunca más de una semana de precio |
| Fiesta infantil | la pieza de Fiestas | la suya |
| Visita | nunca se cobra | |

Comisión del 8 % (`insc`) sobre lo que pasa por la app, con la devolución en proporción; sin cargo a la familia. El recibo anual lleva lo pagado y los datos del lugar; el número fiscal lo pone el lugar y lo ve solo esa familia.

### Lo que ya está repartido (DH)
Con permiso: cuidado de noche y de fin de semana, cuidado después de la escuela, e inflables. Con abogado: lactancia por video, renta de sillas de carro, acompañar a la reunión escolar, orientación y curso para familias de acogida. Terapias: reglas de Salud, aviso neutro, sin nombre de diagnóstico.

### Gratis y Pro
Hoy un lugar con plan gratis no recibe solicitudes por la app; con el sí a la decisión 7 de Cursos, hasta 10 al mes entre cupos, visitas y espera. Publicar y avisar a las familias: gratis. Cobrar la semana, varias semanas y hermanos: Pro. **La seguridad nunca es de pago:** entrada y salida, si se construye, es gratis para todos.

## 6. Los mandatos, en orden (en serie; Ni-1 primero de todo, los demás después de Cu-1a, Cu-1b y Cu-2)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **Ni-1** | Datos y permiso | las diez reglas de arriba, con sus guardianes; en el Super Admin, quién miró datos de un menor y por qué; S3, S4, S7; lo de S-36 no se repite: se comprueba que quedó; exportar y borrar comprobado tabla por tabla | 4 a 5 | 10 |
| **Ni-2** | Alta, catálogo y estados | cargar los 299 con sus formas, familias y botón; licencia, subsidio, teléfono de reporte y horario como dato; niños por adulto, calidad y enlace al registro en la ficha; antecedentes declarados con fecha; D1, D3 y las promesas; filtro por edad, fecha de inicio y zona | 7 a 9 | 18 |
| **Ni-3** | Visita y cupo | S1 con el motor de visitas de casas; cupo con fecha y horario; espera por edad y fecha; S2, S5; mis hijos guardados; aviso del cumpleaños; mensaje a las familias | 7 a 8 | 16 |
| **Ni-4** | La semana y el campamento | D2 sobre Cu-4, con subsidio y recibo anual; D4: varias semanas, hermanos, pagar antes; mínimo de niños; día cerrado y su devolución | 5 a 7 | 13 |
| **Ni-5** | Entrada y salida | las reglas de la sección 5: la pantalla del día, código que cambia, quién recoge, aviso al padre, lista por si no hay internet; revisión de seguridad de dos miradas | 8 a 10 | 20 |
| **Ni-6** | Lo que no es cuidado | S6: fiestas con Fiestas, foto y corte con Citas, terapias con las citas de Salud, cunas y coches con Rentas, a domicilio con su zona y dirección; las diez reglas en cada uno; niñera por contacto | 7 a 9 | 17 |
| **Ni-7** | Cierre | alta de punta a punta, triángulo, ayuda ES/EN, comparación final, las 8 familias, capturas en teléfono y computadora | 6 a 7 | 14 |

**Total: 44 a 55 horas y cerca del 108 % de los tokens de una semana.** El porcentaje es una estimación. Si la decisión 3 es «no», sale Ni-5 y quedan 36 a 45 horas y el 88 %.

**Comprobaciones que son una prueba cada una:** (1) la regla de licencia de la sección 5, en cada puerta; (2) la fecha de la licencia, en la zona horaria del lugar; (3) otro negocio, otra familia y el equipo sin caso no leen al niño; (4) el dato se
borra a los 30 días y al borrar la cuenta; (5) nada del niño en ningún aviso; (6) las reglas de menores valen igual en cada categoría con clases; (7) dos familias por el último cupo, entra una; (8) la semana no se cobra dos veces; (9) un código de recogida viejo o de otro niño no sirve; (10) quitar a
un autorizado vale al instante; (11) la edad de un niño en una cita o una renta se borra igual; (12) sin el monto aceptado no se cobra a una familia con subsidio.

**Depende de:** Cu-1a, Cu-1b, Cu-2, Cu-4 y Cu-5 de Cursos (Ni-1, solo de S-36, que lo lleva la sesión Pendientes); motor de Fiestas y Rentas como están; migraciones de Horarios (0630 a 0659).

## 7. Pendiente de antes, y dónde entra
ChildLine y obligación de reportar, protocolo de Soporte (LAUNCH 179 y A-28, A-29) → **bloquean abrir**; el dato por estado, en Ni-2; el protocolo, el abogado · tope de edad (A-27) → Ni-1 · permisos por estado sin cargar (LAUNCH 2438) → Ni-2 · depósitos si el negocio se
fue (LAUNCH 2453) → «lo vivo», probado en Ni-4 · edad de los sugeridos (LAUNCH 2441) → no toca a Niños.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** el cuidado de noche se acepta en casa y en centro, siempre con su licencia · no se rentan sillas de carro usadas · ayudar con WIC, SNAP o Medicaid va siempre gratis · ABA no se agrega · cuatro, güira, tambora y bomba no llevan fila propia: caben en Música y Baile.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Se puede pagar la semana de la guardería en la app? | **Sí, si el lugar lo activa y tiene licencia vigente** |
| 2 | Si una familia aparta el cupo y se arrepiente antes de empezar, ¿vuelve todo? | **Sí en las primeras 72 horas.** Después el lugar puede quedarse hasta una semana de precio, si lo dijo antes. Cambia lo de hoy (vuelve siempre) solo en cuidado |
| 3 | ¿Construimos la entrada y salida con quién recoge? En la fase 4 se dejó fuera para no guardar la lista de autorizados | **Sí, con lo mínimo:** nombre de pila de quien recoge y un código que cambia, sin foto ni documento; se borra a los 30 días, o cuando lo permita la licencia de su estado. Si prefieres no guardar nada, se quita la frase «solo recogen autorizados». Cambia lo que dicen la fase 4 y «Lo sensible» del catálogo (nunca personas autorizadas) |
| 4 | Niñeras: ¿solo contacto o también reservar? | **Solo contacto al abrir.** Reservar una persona para que se quede con tu hijo pide antecedentes revisados por nosotros |
| 5 | ¿Fotos del niño durante el día? | **No.** Es lo que más piden los padres y lo que más daño hace si se filtra |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben `cuidado-de-ninos`, `cupos-y-licencia`, `licencia-de-guarderia` y `privacidad-de-datos-de-ninos`. Nuevas: visitar una guardería y qué mirar · la lista de espera por edad · pagar la semana y el subsidio · campamento por semanas · quién puede recoger a mi hijo · qué
hacer si sospecho maltrato (911 y el teléfono de su estado; El Compa no opina ni pregunta detalles). El Compa sigue **sin leer** inscripciones de Niños: explica y lleva a la pantalla.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 8 familias probadas de punta a punta, Ni-1 revisado por dos miradas, ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Niños listo; Ni-1 va detrás de S-36; el resto, detrás de Cu-1a, Cu-1b y Cu-2.
- **DECISIONES:** las cinco de arriba, cuando se contesten; la 3 cambia fase4-edu §3 y §6 #6, y «Lo sensible» de `catalogo-ninos.md`.
- **LAUNCH:** Ni-1 como **bloqueo para encender** Niños · tipos de licencia y teléfono de reporte por estado · recibo anual, con el contador · si COPPA cubre lo que da el padre, con el abogado (se suma a A-27).
