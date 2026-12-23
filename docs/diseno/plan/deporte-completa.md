# Vida Activa y Deporte, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GR).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`.
Las letras sueltas (DE, DG, DH, DI, DL, EA) son decisiones de `docs/DECISIONES.md`; S-9 es el mandato de paquetes del carril Servicios.

## En corto

- Deporte tiene 43 subcategorías en 9 familias y 411 servicios sugeridos, aprobados y **sin cargar**. Inscribirse a una temporada por equipo con depósito y dejar constancia de «cancelar mi membresía» ya existen en el código.
- Lo demás, no: no hay cancha por hora, ni pase para entrar al gimnasio, ni calendario de partidos ni tabla. Y un gimnasio que en el alta contesta «con contrato» sale en su página como **«sin contrato»**.
- Usa el motor de Cursos: grupos, clases de cada semana, mensualidad, paquetes y espera se arreglan y construyen en `cursos-completa.md` (Cu-1a a Cu-4). Aquí no se cuentan.
- Lo nuevo de verdad son dos piezas: **la cancha por hora** (sirve también a Vida Nocturna y a los salones de Bienes Raíces) y **la liga**.
- Se termina en siete mandatos, en serie. Las membresías con contrato quedan construidas y apagadas hasta el abogado (DH).

## 1. Lo que está mal hoy (va primero)

**Heredado de Cursos:** la clase mensual que se cierra sola (S1), el alta que no llega al motor (S2), una fecha a la vez (S3) y la espera que no ofrece (S10).

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | **«Con contrato» sale como «Sin contrato: cancelas cuando quieras».** La respuesta del alta (y la cuota y el pase de día) se queda en un dato que la ficha no lee [C] **[visto]** | `lib/onb/datos.ts:350-377`; `lib/deporte.ts:32`; `lib/deporte-comun.ts:29` |
| D2 | La cuota de inscripción del gimnasio está en la ficha, pero no en la revisión ni en «Tu inscripción», donde además se dice «Solo se cobra lo que ves aquí» [L] **[visto]** | `lib/inscripciones.ts:278-282`; `app/(app)/insc/[num]/InscEstado.tsx:144` |
| D3 | La mensualidad no se cobra ni se registra [C]. La ayuda ya lo admite | `docs/ayuda/membresias-y-liga.md:36` |
| D4 | «Gratis si calificas», texto de guarderías, puede salir en Deporte si un servicio queda en $0 [L]. Al guardar no se admite, así que el alcance es dudoso | `app/(app)/n/[id]/Insc.tsx:32` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **No se puede reservar una cancha:** «por hora» exige que el lugar abra un grupo para ese día [C] **[visto]** | `lib/inscripciones.ts:222-224` |
| S2 | «Se inscriben hasta el…» de la liga solo se enseña; después de esa fecha se sigue pudiendo [L] | `lib/inscripciones.ts` no lee `league_until` |
| S3 | «Cancelar mi membresía» deja constancia y queda firme a las 72 h, pero en la Ayuda lo que uno marca («quiero cancelar mi membresía») es una etiqueta que no hace nada [L] | `lib/ayuda-cita.ts:60,90` |
| S4 | No hay cómo congelar una membresía por lesión o viaje [L] | no existe |
| S5 | La edad mínima de un servicio (18 o 21) se guarda y nadie la exige en Deporte. **Bloquea encender** [L] | `docs/LAUNCH-CHECKLIST.md:2441` |

### Promesas que nadie cumple
- **[visto]** «Quien no tiene equipo se inscribe solo y tú lo pones en uno» (`app/panel/Deporte.tsx:79`): la inscripción por equipo exige nombre de equipo (`lib/inscripciones.ts:209-210`) y **el jugador suelto no existe** [C].
- «Boliche, golf, clubes, tiro y nutrición van por contacto»: si tienen un servicio, sale «Inscribirme» (`app/panel/Deporte.tsx:19`; `lib/inscripciones-publico.ts:71`) [C].
- **[visto]** «Lo que cuesta cancelar… por escrito antes de firmar» (`Insc.tsx:93`): no hay acuerdo que firmar [C].
- **[visto]** «Guardería · 5 a 8 PM» del gimnasio, hora fija que nadie puede cambiar (`app/panel/Deporte.tsx:45`) [L]. Además es cuidado de niños y nadie pregunta por su licencia (sección 5).
- **[visto]** Una liga dice que el resto se paga «en la escuela el primer día» (`Inscribirme.tsx:200,216`) [L].

**Lo que está bien y no se toca:** la base no deja poner penalidad sin contrato; el contrato y lo que cuesta salirse se copian en la inscripción; To'Latino nunca cobra esa penalidad; si la liga no abre, el depósito vuelve entero.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **D1, publicado de verdad:** elegí «Con contrato» en el alta y la página dice «CONTRATO: No · Sin contrato: cancelas cuando quieras». La cuota de $35 y el pase de $10 que puso el dueño tampoco salen: «Pregunta el precio».
- D2: con $5 de inscripción, la ficha lo dice; la revisión, el total ($25 al mes) y «Tu inscripción» no, y debajo pone «Solo se cobra lo que ves aquí».
- La cuota mensual se cierra sola al día siguiente de empezar el grupo (adelantando la fecha en la base local); la ficha la sigue ofreciendo a $40/mes.
- S1: «Cancha por hora» ofrece un solo turno, el que el lugar abrió (sáb 10 AM), y hay que «elegir temporada».
- Con «Aceptas jugadores sueltos» prendido, la página lo anuncia y la inscripción sigue exigiendo nombre de equipo.
- Textos mal armados: «Elige el temporada», «la depósito no se devuelve», «Matrícula de $100 y el resto en la escuela». Van en **De-1**.
- El panel dice que el depósito «se retiene al inscribirse» y el cliente ve «HOY PAGAS $0» (negocio de ejemplo, sin cuenta de cobro): se comprueba con cobro prendido.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría y buscar | filtros | | las 9 familias; «cancha libre hoy a las 7» |
| Ficha del gimnasio | precio, contrato, cuota | contrato equivocado (D1) | cuánto pago el primer mes en total, qué incluye, horas llenas, pase de un día |
| Clase | grupos | una fecha a la vez | la semana (Cu-4), primera clase gratis con su botón «Clase de prueba» |
| Cancha | | | huecos por hora, luz y extras, partir el pago |
| Liga | por equipo, con depósito | | jugador suelto, equipo y su plantel, pago por jugador, partidos, resultados, tabla |
| Entrenador | | por grupo | su agenda (Cu-3), en el gimnasio o en casa |
| Mi membresía | constancia de baja | | pase con QR, próximo cobro, congelar, cancelar en dos toques |
| Entrada del día (boliche, alberca, trampolín) | | | «Cómo llegar» con precio y horario; boleto si el lugar lo vende |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | preguntas | no llegan (D1) | por especialidad |
| Tu herramienta | membresía, contrato, liga | horas fijas | precio por hora y por cancha, hora pico, cierres |
| Agenda de canchas | | | por cancha, con lo reservado por teléfono y lo de la liga |
| Entrada | | | leer el pase, ver si está al día, aforo |
| Liga | grupo con cupo | | equipos, calendario hecho solo, árbitros, resultados, lluvia, sanciones |
| Socios | lista | | al día, atrasados, congelados |

### Super Admin
Existe: cola «No me dejan cancelar» (48 h), ficha 360, transacciones, analítica. Falta: reglas de contrato por estado, el interruptor de membresías con contrato, negocios que venden membresía sin registro donde se pide, y ligas con dinero cobrado que no juegan.

**No recorrido, y se prueba en su mandato:** S2 (después de la fecha límite), S3, S4, S5, D4, boliche o golf con un servicio puesto, y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Playtomic** | Cancha por hora con sus huecos, cada jugador paga su parte y hay un plazo para completarla ([partir el pago](https://playerhelp.playtomic.com/hc/en-gb/articles/19832089052561-How-to-split-the-payment-of-a-reservation), [cancelar](https://playerhelp.playtomic.com/hc/en-gb/articles/19831672824465)) | De-3 |
| **ClassPass** | Soltar la clase gratis hasta 12 horas antes, y qué cuesta después, dicho antes ([regla](https://help.classpass.com/hc/en-us/articles/207942743)) | Cu-4 |
| **TeamSnap** | Inscripción de jugadores y cuotas por persona; sus acuerdos firmados en línea, no: aquí la renuncia se firma en el lugar ([inscripción](https://www.teamsnap.com/for-business/features/online-registration-bis)) | De-6 |
| **LeagueApps** | Un solo sitio para la liga: inscripción, pagos, calendario ([clubes](https://leagueapps.com/clubs)) | De-6 |

Son páginas leídas por el buscador, no abiertas enteras. Lo que seguirá faltando frente a ellas: nivel del jugador y partidos entre desconocidos, estadísticas por jugador, conexión con torniquetes y seguro de accidentes. Lo que tendremos y ellas no juntan: la liga del domingo, el
gimnasio y la clase de zumba del barrio en el mismo sitio y en español.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Se arrepiente de la membresía | los días de su estado, siempre visibles; vuelve todo lo pagado |
| Se muda, se lesiona o se muere el socio | lo que mande su estado; si no manda nada, el negocio lo dice antes de inscribir. En la app: pedir la baja con motivo |
| El gimnasio no deja cancelar | la constancia de la app vale desde que se pidió; no se cobra otro mes; caso al equipo |
| El gimnasio cierra | decisión DE: se corta el cobro y vuelve lo no usado del mes |
| Llueve | el lugar marca la cancha cerrada: vuelve todo o se mueve, a elección del jugador. En la liga, el partido se reprograma con aviso a los dos equipos |
| Uno de los jugadores no paga su parte | el que reservó decide antes: la paga él, o la reserva se cae sin cobrar a nadie |
| La cancha está ocupada al llegar | «No me la dieron», desde la hora y hasta 30 minutos después: el lugar tiene 10 minutos para arreglarlo o decir que sí jugaste. Si calla, vuelve todo; si lo niega, decide el equipo. Tres veces, caso contra el lugar |
| El equipo se retira | antes de empezar, vuelve el depósito; después, la regla de la liga, dicha antes |
| Un jugador se va o no paga su cuota | hasta la fecha tope de la liga, el capitán lo cambia o el equipo cubre; si no se completa, el equipo no entra y vuelve lo pagado por todos |
| Nadie coloca al jugador suelto | a la fecha de inicio vuelve todo, solo |
| Un socio o un equipo disputa el cobro | EA: si el lugar pierde, lo paga él, menos lo ya devuelto; las entradas y la regla aceptada van como prueba |
| El equipo no se presenta | el organizador marca el resultado por ausencia; nada de dinero |
| Se pelean por un resultado | manda el organizador; To'Latino no arbitra partidos |
| La liga se cancela a mitad | vuelve lo cobrado en la app en proporción a los partidos no jugados; lo pagado allá lo devuelve el organizador y queda escrito cuánto |
| Se lesiona alguien | 911 a la vista. La app no pregunta la lesión ni guarda nada de salud |

## 5. Las reglas que se fijan antes de construir

### Membresías con contrato: por estado, y apagadas hasta el abogado (DH, DG)
- **Con contrato** es toda la que obliga más de un mes o cobra por salirse. Las 27 que la división aprobada manda al abogado siguen apagadas; la mes a mes, sin contrato, puede salir donde esa división la dejó normal
  (en boxeo, jiu-jitsu, karate, lucha, taekwondo, natación, academias y centro recreativo no: ahí también la mensual espera al abogado). El servidor aplica lo mismo a lo que el negocio **escribe a mano**: una mensualidad en esas subcategorías queda apagada.
- **Hoy ya se puede inscribir alguien con contrato en el sandbox.** Se apaga con el interruptor desde De-4. A quien se inscribió viendo «Sin contrato» se le respeta eso: sale cuando quiera y sin costo.
- Lo que cambia por estado, con ejemplos **por confirmar**: Nueva York, 3 días hábiles para arrepentirse y devolución en 10 días hábiles ([ley](https://www.nysenate.gov/legislation/laws/GBS/624)); Massachusetts ([ley](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXV/Chapter93/Section81))
  y Virginia ([ley](https://law.lis.virginia.gov/vacode/title59.1/section59.1-297/)) tienen la suya; varios estados piden registro o fianza del gimnasio.
- La regla federal de «cancelar tan fácil como contratar» fue anulada en julio de 2025 y la FTC reabrió el tema en 2026; cerca de treinta estados tienen la suya. **La app se porta como si rigiera en todos:** se cancela aquí, en dos toques.
- La penalidad se enseña antes de inscribirse y To'Latino nunca la cobra. Congelar es gratis en la app; si el gimnasio cobra algo, lo dice.

### Dinero
| Forma | Cuándo se cobra | Comisión | Si se cancela |
|---|---|---|---|
| Mensualidad sin contrato | cada mes, con la pieza de Cu-4 | 8 % (`insc`) | vale desde el mes siguiente |
| Pase de un día, clase suelta | al comprar | 8 % | hasta el plazo del lugar |
| Paquete de clases | al comprar (DL); un estado sin regla lo deja apagado | 8 % | vuelve lo no usado, con la regla de su estado |
| Cancha | al reservar, entera o por partes | 8 % | gratis hasta el plazo que pone el lugar (obligatorio al configurar; se sugiere 24 h); después, lo que diga |
| Equipo | depósito del capitán al confirmar; el resto lo paga él o cada jugador su cuota, con su propio sí, antes de la fecha tope de la liga; lo pagado allá no lleva comisión | 8 % de lo que pasa por la app | sección 4 |
| Jugador suelto | al confirmarlo la liga | 8 % | vuelve todo hasta la fecha tope, o si nadie lo coloca |
| Árbitro | en la cancha, fuera de la app | – | – |

Cuota de inscripción: siempre en el total del primer pago. **Partir el pago:** quien reserva guarda su tarjeta y aparta la hora hasta 2 horas, y nunca más tarde que el plazo de cancelar gratis. Cada amigo acepta su parte. Cuando están todos se retiene a cada uno; solo si
**todas** las retenciones salen se cobra. Si falta alguien al vencer, manda lo que quien reservó eligió al principio: pagar él lo que falta, o soltar la hora sin cobrar a nadie. Una persona tiene una sola hora apartada así a la vez.

### Lo que no se vende
Campo de tiro y cacería: directorio y contacto, nada más, y el servidor lo impide. Nutrición deportiva: orientación, sin dieta para una enfermedad ni promesas de peso, y sin pedir peso ni medidas. Boliche, golf o charreada no ofrecen alcohol aquí. Paintball, go-karts, patineta, patinaje, escalada, equitación, rodeo y sparring: la renuncia
se firma en el lugar y la app lo avisa antes.

### Personas y datos
- Un jugador menor sigue las reglas de Niños (`ninos-completa.md`, sección 5). La tabla y el calendario públicos enseñan **equipos**, nunca nombres de menores; de adultos, nombre e inicial si aceptan.
- El plantel de adultos lo ven el capitán y el organizador. En un equipo de menores el capitán es un adulto y ve solo cuántos hay y quién falta por pagar; los nombres, solo el organizador, y cada familia el suyo. El teléfono de un jugador, solo el organizador.
- El QR del socio cambia solo y no lleva su nombre. Las entradas al gimnasio se guardan 90 días, y 30 las de un menor: dicen cuándo no estás en casa.
- Antecedentes de entrenadores de menores: declarados con fecha, nunca «verificados». Sin esa declaración vigente **no se inscribe a menores en ningún estado**; donde además hay una regla estatal, se aplica.
- «Cuidan a los niños» en un gimnasio es cuidado infantil: se anuncia solo si el lugar dice bajo qué licencia o exención de su estado lo hace; sin regla cargada, no sale.
- Todo entra en exportar y en borrar la cuenta.

### Gratis y Pro
Hoy un lugar con plan gratis no recibe inscripciones por la app; con el sí a la decisión 7 de Cursos, hasta 10 al mes, sin dinero. Publicar, cancelar, congelar y ver el calendario: gratis. Cobrar en la app, canchas, pase con QR y pagos por jugador: Pro. El tope nunca corta una temporada ni una membresía ya empezada.

## 6. Los mandatos, en orden (en serie, CF; después de Cu-1a, Cu-1b y Cu-2)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **De-1** | Contratos y promesas | D1 (con reparación de los que ya salieron mal), D2, D4, S2, S3; cada promesa se cumple o se quita; solo contacto de verdad donde toca | 4 a 5 | 10 |
| **De-2** | Alta y catálogo | cargar los 411, familias, botones propios, marcas (contrato, por equipo, renuncia, solo contacto); S5, la edad; textos sin estado | 7 a 9 | 18 |
| **De-3** | Cancha por hora | S1 con el motor de Mesas (un recurso con huecos): duración, hora pico, extras, lo reservado por teléfono, lluvia, «no me la dieron», partir el pago; buscar «cancha libre hoy». **Pieza común** con billar, karaoke y salones | 9 a 11 | 22 |
| **De-4** | Reglas por estado | la tabla de contratos en el Super Admin, su interruptor, registro del gimnasio, antecedentes para menores, cuidado de niños del gimnasio; apagar los contratos de hoy | 4 a 5 | 10 |
| **De-5** | Mi membresía | D3 y S4 sobre Cu-4: pase con QR y entrada, aforo, pase de un día, socios al día y atrasados, primer mes en total, congelar, cancelar; contrato con sus días por estado, **construido y apagado** | 7 a 9 | 18 |
| **De-6** | Liga completa | equipos y plantel, jugador suelto, pago por jugador, calendario hecho solo, resultados, ausencias y sanciones, tabla, lluvia y avisos; cola de ligas que cobraron y no juegan | 11 a 13 | 26 |
| **De-7** | Cierre | alta por especialidad, triángulo, ayuda ES/EN, comparación final, las 9 familias, capturas en teléfono y computadora | 6 a 8 | 15 |

**Total: 48 a 60 horas y cerca del 119 % de los tokens de una semana.** El porcentaje es una estimación. **No se hacen antes de abrir:** horas llenas del gimnasio, «clase cerca ahora», árbitros dentro de la liga y boleto de entrada del día (el lugar que lo quiera usa Eventos).

**Comprobaciones que son una prueba cada una:** (1) dos personas por la misma cancha y hora, entra una; (2) una reserva por teléfono y una por la app a la vez, entra una; (3) partir el pago no cobra a nadie si no se completa; (4) una tarjeta que falla en el grupo no deja cobrados a los demás;
(5) una membresía con contrato no se vende en un estado sin regla ni con el interruptor apagado; (6) pedir la baja y el cobro del mes a la vez termina en una sola cosa; (7) un QR copiado o viejo no abre; (8) campo de tiro no acepta nada por ninguna puerta; (9) el nombre de un
menor no sale en una tabla pública.

**Depende de:** Cu-1a a Cu-4 y Ni-1 (datos de menores); S-9 para los paquetes; `edadMinima` del carril Servicios para S5; migraciones de Horarios (0630 a 0659).

## 7. Pendiente de antes, y dónde entra
Edad de los sugeridos (LAUNCH 2441) → De-2 · marca «solo contacto» sin quien la cumpla (LAUNCH 2443) → De-1 · depósitos si el negocio se fue (LAUNCH 2453) → «lo vivo», probado en De-6 · textos fijos de la semilla (LAUNCH 2461) → De-2.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** la marca «contrato» va en toda membresía que obligue más de un mes · se dice «Jugador suelto» · «baile fitness» y «ciclismo bajo techo», sin marcas ajenas · paintball, airsoft y go-karts: la edad la fija el lugar, nunca
menos que la de su estado · nutrición, como orientación · no se sugieren cacería guiada ni coleadero · el torneo de dominó no se agrega. El programa después de la escuela está con el abogado (DH).

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Se cobra en la app la mensualidad del gimnasio **sin** contrato? | **Sí, si el gimnasio lo activa** (la misma respuesta que en Cursos) |
| 2 | ¿Y la membresía con contrato? | Construida y **apagada** hasta el abogado, estado por estado |
| 3 | Partir el pago de la cancha entre amigos | **Sí:** se cobra a todos a la vez o a nadie |
| 4 | ¿La liga completa antes de abrir? Es el mandato más caro (26 %) | **Sí.** Es de lo que más usa la comunidad los domingos y nadie se lo da en español |
| 5 | ¿Partidos abiertos entre desconocidos («falta uno»)? | **Después de abrir.** Trae seguridad entre extraños |

## 9. Ayuda de El Compa (ES/EN)
Se reescribe `membresias-y-liga` y la parte de deporte de `educacion-ninos-deporte-en-la-ficha`. Nuevas: reservar una cancha y partir el pago · mi pase para entrar · congelar o cancelar mi membresía · contrato: cuántos días tengo para arrepentirme (el dato de su estado, o «pregunta
al gimnasio» si no está cargado) · jugar sin equipo · mi liga: partidos, lluvia y tabla. El Compa no da consejo de salud, de dieta ni legal.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 9 familias probadas de punta a punta, ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Deporte listo; De-3 (cancha por hora) es la pieza que espera Vida Nocturna (`noche-completa.md`) y la que usan los salones de Bienes Raíces.
- **DECISIONES:** las cinco de arriba, cuando se contesten; la 1 cambia fase4-edu §6 #4.
- **LAUNCH:** D1 (contrato mal dicho) como **bloqueo para encender** Deporte · reglas de contrato por estado con el abogado · interruptor de membresías con contrato, junto a los de DI.
