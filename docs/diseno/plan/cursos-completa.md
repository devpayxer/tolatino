# Cursos y Educación, completa — plan del 23 dic (decisión DQ)

**No se construye hasta el OK del fundador.** Sale de **leer** el código (commit `204bd03`), no de recorrer la app: nada de aquí se vio en pantalla.
**[C]** = la línea la leyó un ayudante y la volvió a leer quien escribe este plan. **[L]** = la leyó solo el ayudante. Lo primero del mandato Cu-1a es reproducir S1 en el sandbox. Rutas desde `apps/web/`.
Las letras sueltas (DE, DG, DH, DI, DL, DR, EA, EB) son decisiones de `docs/DECISIONES.md`; H-3 y H-5, mandatos de Hogar; S-9, el mandato de paquetes del carril Servicios.

## En corto

- Cursos tiene 48 subcategorías en 10 familias y 413 servicios sugeridos, aprobados y **sin cargar**. Un curso con fecha de inicio, matrícula, cupo, confirmación, devolución, reseña y ayuda está hecho de punta a punta en el código.
- Lo que no sirve hoy es todo lo demás: la clase mensual se cierra sola al día siguiente de empezar, una clase que se repite cada semana hay que abrirla fecha por fecha, y el tutor de una hora no tiene agenda.
- El motor («grupo con cupo») es el mismo de **Niños** y **Deporte**. Aquí se arregla y se completa una sola vez; los otros dos planes lo heredan y no lo cuentan.
- Se termina en ocho mandatos, en serie. El primero, las cuentas y los grupos que se cierran; el último, el cierre, como en Hogar.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Al confirmar se avisa «Se cobró la matrícula de $X» sin mirar si el cobro salió. Si falla, solo se entera el equipo: ni el alumno ni la escuela [C] | `lib/inscripciones.ts:459`. Al aceptar otro grupo tampoco se mira (`:534`), aunque ahí no se afirma que se cobró |
| D2 | Si la matrícula sube mientras la persona llena el formulario, se retiene la nueva. Solo se detecta el paso de gratis a pago o al revés [C] | `lib/inscripciones.ts:200` |
| D3 | Cancelar después de empezar pierde **toda** la matrícula, el primer día o el último [C]. Muchos estados obligan a las escuelas privadas a devolver en los primeros días y luego en proporción (sección 5) | `lib/inscripciones.ts:493-497` |
| D4 | Si la que cancela es la escuela, siempre se pide devolver todo, aunque el curso vaya por la mitad; no hay término medio [L] | `lib/inscripciones.ts:567-586` |
| D5 | El plan de pagos es un acuerdo escrito y nada más: la escuela marca «pagó» y no puede desmarcar; nadie recuerda una cuota ni avisa un atraso [L] | `lib/inscripciones.ts:662-671` |
| D6 | El plan va cada 30 días desde el inicio y no mira cuánto dura el curso: uno de 4 semanas en 12 pagos termina de pagarse 11 meses después [L] | `lib/inscripciones.ts:93-106` |
| D7 | Mes, semana y clase suelta no se pueden pagar en la app, ni queda registro de lo pagado en el lugar, ni recibo [C]. Fue la opción prudente de la fase 4, no un olvido | `lib/inscripciones.ts:255-257` |
| D8 | `total_cents` guarda el precio completo del curso aunque por la app solo pase la matrícula. Hay que comprobar qué sumas lo usan [L] | `lib/inscripciones.ts:280-285` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **Un grupo por mes o por semana dura un día.** Se guarda sin fecha de fin; el barrido lo pasa a «empezó» el día de inicio y a «terminado» al siguiente. Desde ahí la gente se inscribe sin grupo y **sin tope de cupo** [C] | `lib/edu.ts:136`; `lib/inscripciones.ts:215-226,757,773` |
| S2 | **Lo que el dueño elige en el alta no llega al motor:** sus servicios quedan en un dato que solo se cuenta, y tiene que volver a crearlos en el panel [C]. El alta ofrece además formas que el motor no tiene («fijo», «desde») [C] | `app/(app)/publica/acciones.ts:199-200`; `lib/onb/datos.ts:311-317` |
| S3 | Una clase que se repite («todos los lunes») hay que abrirla fecha por fecha: la clase suelta termina el mismo día que empieza, aunque el formulario pide días de la semana [C] | `lib/edu.ts:136` |
| S4 | Tutoría, manejo y música de una hora: si la escuela no abrió un grupo de ese día, «todavía no hay grupos con fecha» [C] | `lib/inscripciones.ts:222-224` |
| S5 | La escuela no puede mover a un inscrito a otro grupo, ni retirar el grupo que propuso, ni cancelar mientras espera respuesta (hasta 48 h) [L] | `lib/inscripciones.ts:408,577` |
| S6 | No puede corregir la fecha, la hora, el nombre ni el enlace de un grupo abierto [L] | `lib/edu.ts:64,143-151` |
| S7 | «El grupo no abre» deja de poderse decir el mismo día de inicio: hay que cancelar uno por uno [L] | `lib/inscripciones.ts:598,757` |
| S8 | El alumno no puede cambiar de grupo ni de fecha: cancela y empieza de nuevo [L] | `lib/inscripciones.ts:465` |
| S9 | No hay Ayuda para una inscripción confirmada que aún no empieza, ni botón de calificar en una clase mensual viva [L] | `app/(app)/insc/[num]/InscEstado.tsx:140-141` |
| S10 | **Lista de espera:** si alguien cancela, nadie ofrece el cupo solo; la persona no puede salirse ni verla en su cuenta; una oferta vencida la saca sin avisar [L] | `lib/inscripciones.ts:382-385,777-785`; `inscribirme/acciones.ts:23` |
| S11 | El plazo para responder no lo cambia nadie: cada lugar guarda 24 h y ese dato gana sobre Configuración [L] | `lib/inscripciones.ts:55` |
| S12 | Máximo 40 cupos por grupo, aunque la base admite 120, y no hay dónde decir cuántos inscritos tiene por fuera [C] | `lib/edu.ts:128` |
| S13 | Una escuela con plan gratis no recibe ninguna inscripción ni lista de espera por la app [C]. La fase 4 decía hasta 10 al mes sin dinero, como en Iglesias (decisión 7) | `lib/inscripciones.ts:203-204,680` |

### Promesas que nadie cumple
- «El enlace llega solo a los inscritos»: el enlace de la clase en línea se guarda y **ninguna pantalla ni aviso lo entrega** [C] (`lib/edu.ts:28,138` son las únicas líneas que lo nombran).
- «Si se abre uno, te lo ofrecemos»: depende de que la escuela lo toque (S10) [L].
- «To'Latino revisa el certificado oficial con tus licencias»: la escuela lo marca con un toque y nadie lo revisa (`docs/ayuda/grupos-y-cupos.md:42`) [L].
- «Lleno · no sale en tu página»: sí sale, como lleno (`app/panel/Edu.tsx:64`) [L].
- Si no contestaste a tiempo otro grupo, la pantalla dice «La cancelaste tú» (`InscEstado.tsx:65`) [L]. «Terminó · entregué el certificado» sale también donde no hay certificado [L].

**Textos de un solo estado o de otra categoría:** «Licencia de PA» en el curso de barbería (`lib/onb/datos.ts:317`), «Certificado HHA de Pennsylvania» en el panel (`app/panel/Servicios.tsx:306-309`), la hora de Nueva York fija (`InscEstado.tsx:23`, `app/panel/Inscripciones.tsx:104,157`), y
«la escuela» en guarderías y ligas (`Inscribirme.tsx:200,216`) [L].

**Lo que está bien y no se toca:** retiene al enviar y cobra al confirmar; suelta la retención en cada camino que falla; no vende de más en un grupo abierto; devuelve si el grupo no abre; el doble envío no duplica; los avisos distinguen «devuelto»,
«en camino» y «no salió».

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría y buscar | filtros, tarjeta | | las 10 familias; buscar por lo que uno quiere («sacar la licencia de camión», «aprender inglés») |
| Ficha | cursos, precio, semanas, horas, grupos y cupos | certificado, sin decir quién lo respalda | requisitos, qué aprenderás, quién enseña, temario, primera clase gratis a la vista |
| Horario semanal | | grupos sueltos por fecha | la semana del lugar, con cupo por clase |
| Reservar hora con un tutor | | | agenda, política de cancelar, enlace de video |
| Inscribirme | tres pasos, para mí, para mi hijo o para otra persona | lista de espera | monto confirmado, regla de retiro antes de pagar |
| Mi curso | estado, cancelar, ayuda | clase mensual sin «calificar» | enlace de la clase, próximas clases, materiales, cuotas con su fecha, constancia, cambiar de grupo |
| Mi cuenta | la inscripción | | lista de espera, pagos y recibos, clases que me quedan en el paquete |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas y servicios | nada llega al motor (S2) | por especialidad: licencia de la escuela, modalidad, edades |
| Hoy | confirmar, otro grupo, no hay cupo | se entera al recargar | sonido y refresco (pieza de Comida A-2) |
| Cursos y grupos | crear curso y grupo, cupos | editar solo cupos | editar todo, repetir cada semana, duplicar el grupo del mes pasado, clase cancelada un día (feriado) |
| Agenda del tutor | | | la de Citas |
| Lista del grupo | inscritos | | asistencia, mensaje a todo el grupo, imprimir |
| Cobros | matrícula | «pagó» sin deshacer | cuotas, mensualidades, atrasos |
| Constancia | marcar entregada | | hacerla en la app, con número para comprobarla |

### Super Admin
Existe: ficha 360 en solo lectura, transacciones con devolución, colas «Grupos que no abrieron» y «No me dejan cancelar», analítica y plazos. A medias: los plazos no mandan sobre el lugar (S11). Falta: revisar la licencia de la escuela y el sello
«oficial», ver y cambiar la regla de retiro de cada estado, y las mensualidades que fallan.

**No recorrido, y se prueba en su mandato:** todo. En particular inglés, computadora, cobro que falla y dos personas por el último cupo.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Outschool** | La regla de devolución se dice antes de pagar y se devuelve en proporción a lo que falta ([política](https://support.outschool.com/en/articles/4626920-refund-policies)) | Cu-5 |
| **Wyzant** | La hora se cobra **después** de darla, y cada tutor enseña su regla de cancelar ([pagos](https://support.wyzant.com/hc/en-us/articles/208804826-Student-Payment-Policies)) | Cu-3 |
| **Preply** | Mover o cancelar gratis hasta 12 horas antes; si la primera clase no convence, otro tutor ([cancelar](https://help.preply.com/en/articles/4179413-lesson-cancellation-policy-for-students), [cambio](https://help.preply.com/en/articles/4182743-how-to-request-a-free-tutor-replacement-after-your-trial)) | Cu-3 (mover); el cambio pagado por la plataforma, no |
| **ClassPass** | Clase por clase con cupo y plazo de 12 horas para soltarla ([regla](https://help.classpass.com/hc/en-us/articles/207942743)) | Cu-4 |
| **Mindbody** | La lista de espera entra sola cuando alguien cancela (lo cuenta una fuente de terceros, no su ayuda) | Cu-1b |

Son páginas leídas por el buscador, no abiertas enteras. Lo que seguirá faltando frente a ellas: aula de video propia (se usa el enlace de la escuela), cursos grabados y garantía de satisfacción pagada por To'Latino. Lo que tendremos y ellas no
juntan: la escuela del barrio y la clase particular en el mismo sitio, en español, con la licencia del estado a la vista.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Cancela antes de empezar | como hoy: vuelve todo |
| Se retira después de empezar | la regla de su estado; si el estado no manda otra cosa, la de la escuela, nunca peor que la nuestra (decisión 2) |
| Cancela la escuela a mitad | vuelve lo no dado, en proporción a las clases (cómo se cuenta, en la sección 5); si no se ponen de acuerdo, decide el equipo |
| El grupo no se llena | la escuela pone un mínimo y una fecha: si no se llega, se avisa y vuelve todo, o la persona acepta otro grupo |
| El profesor falta un día | la clase se cancela o se mueve con aviso a todos; en un curso se repone, en una clase suelta vuelve su pago |
| El tutor no llega | a los 15 minutos se puede reclamar; no se cobra o vuelve |
| El alumno no llega | clase de una hora: la regla del tutor, dicha antes; curso: nada que hacer, sigue inscrito |
| Se llenó mientras pagaba | no se retiene nada; se ofrece otro grupo o la espera |
| La clase se dio y la tarjeta no pasa | tres intentos y aviso; mientras no se pague, no reserva otra con nadie de esa escuela. No se le cobra a la escuela ni la pone To'Latino |
| Nadie marcó la clase | se da por hecha y se cobra a las 24 h, avisando al alumno al terminar la hora, con «No se dio» a la vista; si lo toca, no se cobra hasta aclararlo |
| La mensualidad no pasa | tres intentos, aviso y pausa: no pierde su lugar en 7 días; nunca se cobra atrasado sin avisar |
| Sube el precio del mes | aviso 30 días antes; si no acepta, termina al cerrar el mes pagado |
| Pierde la licencia la escuela | no recibe inscritos nuevos en lo que la pide; a los inscritos se les avisa y pueden retirarse |
| La escuela se va o la suspenden | DE: se paran mensualidades y cuotas ese día; termina lo empezado o devuelve lo no dado. Una clase ya pagada que nadie marca vuelve sola a las 48 h (EB) |
| El alumno disputa el cobro con su banco | EA: si la escuela pierde, la paga ella, menos lo ya devuelto; la asistencia y la regla aceptada van como prueba |
| Feriado o nieve | la escuela marca el día cerrado y sale en «Mi curso» |

## 5. Las reglas que se fijan antes de construir

### Dinero (lo que será al terminar)
| Forma | Cuándo se cobra | Si se cancela |
|---|---|---|
| Matrícula de un curso | se retiene al enviar, se cobra al confirmar (como hoy) | antes de empezar, toda; después, la regla de retiro |
| Resto del curso | en la escuela, o en la app en un solo pago o en cuotas (decisión 1) | en proporción |
| Hora con un tutor | se guarda la tarjeta y se cobra al darse la clase | gratis hasta el plazo del tutor (12 h de fábrica); después, lo que diga, dicho antes y nunca más que la clase |
| Clase suelta | al reservar | gratis hasta el plazo; si la cancela la escuela, vuelve toda |
| Mes o semana | al empezar cada periodo, con la tarjeta guardada | se cancela en la app y vale desde el periodo siguiente |
| Paquete de clases | al comprarlo (DL, pieza S-9 de Servicios) | vuelve lo no usado, con la regla de su estado; un estado sin regla los deja apagados |

- **Comisión:** la de hoy, 8 % (`insc`), sobre lo que pasa por la app, con la devolución en proporción. Sin cargo de servicio al alumno. Lo pagado en la escuela no lleva comisión.
- **Cómo se cuenta «en proporción»:** sobre todo lo pagado del curso, matrícula incluida, por clases dadas entre clases totales. La app devuelve solo lo que cobró ella; lo pagado en la escuela lo devuelve la escuela, con el monto escrito en «Mi curso» y Ayuda si no lo hace.
- **El monto que vio es el que se cobra:** si cambió, se le enseña el nuevo y vuelve a aceptar.
- **Cuotas:** nunca más largas que el curso, sin intereses, con fecha y monto por escrito. En un curso largo la ley de crédito puede aplicar aunque no haya interés: va al abogado y nace **apagado**, con el interruptor por estado (DI).
- **Impuesto:** hoy la línea va en cero. Si alguna clase lo lleva en algún estado lo dice el contador, y es un dato (DG).

### Por estado, siempre dato (DG)
- **Retiro de una escuela privada de oficio.** Ejemplos encontrados, por confirmar con el abogado: Minnesota, 5 días hábiles para arrepentirse ([regla](https://ohe.mn.gov/sites/default/files/2025-04/LicensedPrivateCareerSchoolStatutoryRefundPolicy.pdf));
  Nueva York, 7 días ([guía](https://acces.nysed.gov/bpss/refund-policy-guidelines)); Oregón, tabla propia ([regla](https://regulations.justia.com/states/oregon/chapter-715/division-45/section-715-045-0036)). **La de Pensilvania, donde abrimos, no la
  encontramos: va como dato «sin confirmar» y en la lista del abogado, la primera.** Un estado sin su regla cargada: la escuela de oficio regulada no cobra matrícula en la app; lo no regulado (baile, inglés, tutoría) sigue con la regla nuestra.
- **Qué curso pide licencia de la escuela**, horas que exige cada licencia (barbería, uñas, estética, bienes raíces) y su enlace para comprobarla.
- **Lo que ya está repartido (DH):** con permiso, uñas, corredor, seguros, notario, OSHA, ServSafe, asistente de enfermería y el taller de comprador de casa; con abogado, cuidador en casa (HHA) y ayuda con la FAFSA. Lo demás, normal.

### «Oficial» se gana, no se marca
«Certificado», «licencia» u «oficial» salen solo con la licencia de la escuela verificada para su estado. Sin ella la app dice «constancia» y «preparación para el examen». Nunca se promete empleo, salario, aprobar ni una nota. Ciudadanía: nunca asesoría
legal, ni se pide estatus, número A ni de caso. FAFSA: se dice que es gratis y nunca se pide su clave ni el seguro social.

### Personas y datos
- Un alumno menor sigue la regla de Niños (`ninos-completa.md`, sección 5): lo inscribe su tutor y sus datos van cifrados y con fecha de borrado.
- La lista de asistencia la ven la escuela y el alumno; el equipo, solo con un caso abierto. La app no guarda calificaciones ni comentarios sobre el alumno. Entra en exportar y en borrar la cuenta.
- El enlace de la clase en línea lo ve solo quien está confirmado, desde un día antes. Una clase por video con un menor la reserva y la abre su madre, padre o
  encargado desde su cuenta; la app no graba nada. Quien da clases a menores declara sus antecedentes con fecha; se enseñan como «declarados», nunca «verificados».
- La constancia pública enseña nombre e inicial, curso y fecha, y solo a quien tiene su número. La de un menor no tiene página pública: se descarga desde la cuenta de quien lo inscribió.

### Gratis y Pro
| Función | Gratis | Pro |
|---|---|---|
| Publicar cursos y grupos | sí | sí |
| Recibir inscripciones y lista de espera (hoy, solo Pro) | hasta 10 al mes, sin dinero, si dices que sí a la decisión 7 | sin tope |
| Enlace en línea, avisos al grupo, asistencia | sí, a quien esté inscrito | sí |
| Cobrar en la app, agenda de tutores, paquetes, mensualidades | no | sí, como hoy |
| Constancia con número | no | sí |

El tope nunca corta a un alumno ya inscrito.

## 6. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **Cu-1a** | Cuentas y grupos vivos | reproducir y arreglar S1, con reparación de los grupos que ya se cerraron solos (quien entró sin grupo pasa al suyo; si no cabe, la escuela decide y nadie pierde su sitio); D1, D2, D4, D8; el tope de cupo vale siempre | 4 a 5 | 10 |
| **Cu-1b** | Salidas y promesas | S5 a S13: editar, mover, cambiar de grupo, «no abre» el mismo día, ayuda antes de empezar, la espera ofrece sola y en orden; el enlace en línea llega; sonido y refresco (pieza de Comida); mínimo del grupo y su fecha; cada promesa se cumple o se quita | 7 a 9 | 17 |
| **Cu-2** | Alta y catálogo | S2; cargar los 413 sugeridos con las formas que faltan (gratis, consulta, paquete), familias, botón y permiso; textos sin estado; requisitos, qué aprenderás, quién enseña y temario; buscar por lo que uno quiere | 7 a 9 | 18 |
| **Cu-3** | Hora con un tutor | S4: la agenda de Citas para tutoría, música, manejo y coaching, en el lugar, en casa o en línea; cobro al darse la clase, con «no llegó» y «no se dio»; paquetes, ampliando a Cursos la pieza S-9, que hoy se planeó para Belleza y Doctores | 8 a 10 | 20 |
| **Cu-4** | Clases de cada semana y mensualidad | S3 y D7: horario semanal que abre sus fechas solo; reservar una clase; mes y semana cobrados en la app con la pieza de planes de H-5, separando el cobro de la visita; duplicar grupo; feriado o clase cancelada; pausa, falla, aviso de cambio de precio | 8 a 10 | 20 |
| **Cu-5** | Retiro y cuotas | D3, D5, D6: regla de retiro por estado, con pantalla en el Super Admin; resto del curso en la app y registro de lo pagado allá; cuotas con fecha, recordatorio y atraso (**apagadas** hasta el abogado); recibos | 6 a 8 | 15 |
| **Cu-6** | Lo oficial y Mi curso | licencia de la escuela y sello revisado; constancia con número; próximas clases, materiales, asistencia, lista para imprimir y mensaje al grupo; en Mi cuenta, espera, pagos y clases que quedan | 8 a 10 | 20 |
| **Cu-7** | Cierre | alta por especialidad de punta a punta, «qué falta para vender», triángulo completo, ayuda ES/EN, comparación final, las 10 familias, capturas en teléfono y computadora | 6 a 8 | 16 |

**Total: 54 a 69 horas y cerca del 136 % de los tokens de una semana.** El porcentaje es una estimación hecha con lo que costaron los mandatos de Hogar. Cu-1a, Cu-1b y Cu-4 (47 % de una semana) sirven también a Niños y Deporte, que no los vuelven a contar.

**Comprobaciones de dinero (cada una es una prueba):** (1) dos personas por el último cupo, entra una; (2) el monto que cambió no se cobra sin aceptarlo; (3) confirmar con un cobro que falla no dice «se cobró»; (4) cancelar dos veces no devuelve dos veces; (5) la
comisión vuelve en proporción; (6) cobrar el mes dos veces el mismo día cobra una; (7) cancelar mientras se cobra termina en una sola cosa; (8) una oferta de la espera y una inscripción a la vez no pasan del cupo; (9) un estado sin regla no cobra matrícula de una escuela regulada; (10) «no se dio» y el cobro a la vez terminan en una sola cosa; (11) suspender la escuela para el siguiente cobro.

**Choque con un guardián, dicho antes de tocarlo:** `soloMatriculaEnLaApp` (`guardianes/run.mjs`) prohíbe hoy cobrar en inscripciones algo que no sea la matrícula de un curso, y el catálogo dice lo mismo en «Lo sensible». Con el sí a la decisión 1 no se quita: se cambia por
uno más estricto (cada forma cobra solo lo suyo, en su momento, con el monto aceptado y una sola vez), con su «al revés». Sin ese sí, Cu-3, Cu-4 y Cu-5 salen sin cobro en la app.

**Depende de otros carriles:** H-5 (planes) antes de Cu-4; S-9 (paquetes) antes de Cu-3, o Cu-3 sale sin paquetes; el plazo según el horario del negocio llega solo con `plazo_negocio`; migraciones, las de Horarios (0630 a 0659).

## 7. Pendiente de antes, y dónde entra
Recordatorio de cuotas (DA-05) → vuelve de «después de abrir» a Cu-5 · depósitos de inscripciones si el negocio se fue (LAUNCH 2453) → lo construye «lo vivo»; Cu-1a lo prueba aquí · cómo carga el Super Admin un curso sugerido (LAUNCH 2440) → Cu-2 ·
textos fijos de fecha en la semilla (LAUNCH 2461) → Cu-2 · citas por video y su interruptor (DI) → Cu-3.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** «oficial» solo verificado · la ayuda con la FAFSA, apagada hasta el abogado · taller de comprador de casa, solo con aprobación de HUD · HiSET e INEA no se agregan todavía ·
microblading no se agrega · horario, modalidad y nivel los pone el grupo · la clase de cocina se cobra por hora · RAMP e ICC no se agregan.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | Hoy la app solo cobra la matrícula. ¿Que también pueda cobrar la mensualidad, la clase y el resto del curso? | **Sí, si la escuela lo activa.** Pagar allá sigue siendo posible. Cambia lo prudente de la fase 4 |
| 2 | Quien se retira después de empezar hoy pierde toda la matrícula. ¿Qué regla ponemos donde el estado no manda otra? | **Primera semana, vuelve todo menos la primera clase; hasta la mitad, en proporción; después, nada.** La escuela puede ser más generosa, nunca menos |
| 3 | ¿Cuándo se cobra la hora de un tutor? | **Al darse la clase**, con la tarjeta guardada (como Wyzant) |
| 4 | ¿Cuotas de un curso largo cobradas solas? | Sí, construidas y **apagadas** hasta el abogado |
| 5 | ¿El sello «oficial» solo con licencia revisada por nosotros? | **Sí.** Mientras tanto dice «preparación» y «constancia» |
| 6 | ¿Qué comisión? | El **8 %** de hoy, también en mensualidades, clases y horas |
| 7 | Hoy una escuela con plan gratis no recibe inscripciones por la app. ¿La dejamos? (vale también para Niños y Deporte) | **Sí, hasta 10 al mes y sin cobrar en la app**, como ya hacen Iglesias y Noche |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben `inscribirse`, `grupos-y-cupos`, `panel-inscripciones` y la parte de cursos de `educacion-ninos-deporte-en-la-ficha`. Nuevas: reservar una hora con un tutor · mi clase en línea (dónde está el enlace) · mi mensualidad: cobrar, pausar, cancelar ·
retirarme de un curso y cuánto vuelve · constancia y certificado, la diferencia · lista de espera. El Compa contesta con la regla guardada en **esa** inscripción, nunca con una general, y no lee datos de un menor.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 10 familias probadas de punta a punta, ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Cursos listo; motor compartido con Niños y Deporte. `catalogo-indice.md` dice «pendiente» en listas que ya se aprobaron el 22 dic.
- **DECISIONES:** las siete de arriba, cuando se contesten; la 1 cambia el guardián `soloMatriculaEnLaApp` y fase4-edu §6 #3 y #4, la 2 cambia la regla «después: la matrícula no se devuelve».
- **LAUNCH:** S1 (grupo mensual que se cierra solo) como **bloqueo para encender** Cursos, Niños y Deporte; reglas de retiro por estado con el abogado, **Pensilvania primero**; cuotas de curso largo y ley de crédito con el abogado; impuesto de clases con el contador.
