# Carril HORARIOS: Cursos, Niños, Deporte, Noche e Iglesias (plan, 22 dic 2026)

> **Qué es.** El plan para encender en estas cinco categorías los servicios sugeridos que hoy no caben porque su forma de cobro no existe en el
> motor, y los seis flujos con horario que nombró el barrido (`categorias-por-subcategoria.md`): cancha por hora, sala o mesa por tiempo,
> tutoría uno a uno, visita a la guardería, turno de despensa y aviso de velorio o novenario.
> **Cuándo.** Se construye cuando el **contrato de formas de cobro** esté en `main`. Ese contrato es una **PROPUESTA** de la sesión de Auto
> (22 dic, rama `claude/keen-mccarthy-tnz3yq`, sin revisar del todo): un archivo por categoría en `apps/web/lib/cobro/` (`edu`, `ninos`,
> `deporte`, `noche`, `fe`), la tabla `charge_kinds` y el guardián `formaConMotor`. Si cambia, este plan se ajusta en sus pasos (a) a (d).
> También espera a CA-7a (`catalogo-abierto.md`:136-147): «Gratis» explícito (CZ), los tres grupos (DH) y la licencia por estado (DG).
> **Cuánto destraba: 354 sugeridos** (Cursos 60, Niños 122, Deporte 163, Noche 9). Iglesias no necesita formas nuevas, solo sus dos flujos.
> Base de las rutas: `main` en c842e04 (copia de solo lectura). `lib` = `apps/web/lib`, `mig` = `packages/db/migrations`.

## Reglas fijas del fundador que este plan aplica

1. **Todo Estados Unidos (DG).** Lo que cambia por estado es un dato. Ningún texto ni regla nueva nombra a Pensilvania. Un estado sin su regla
   cargada deja lo regulado apagado.
2. **Tres grupos (DH, `carga/tres-grupos.md`).** PERMISO sale solo con el permiso verificado del estado del negocio. ABOGADO, apagado. NORMAL,
   encendido con su aviso. Lo de este carril: Niños 08 y 09 enteras (licencia de cuidado infantil del estado), el inflable de Niños 26 (permiso),
   15 de Cursos (permiso), y en abogado la hookah (Noche 12 entera), las mesas VIP con botella, las membresías largas de Deporte y los planes
   funerarios por adelantado. Ningún mandato de aquí enciende algo de ABOGADO.
3. Los sugeridos van **sin precio**: el negocio pone el suyo; sin precio (y sin la marca «Gratis») no sale ni se reserva (0521, 0522, CZ).
4. Solo piezas de `packages/ui`, ES/EN en cada cadena, sin emoji.
5. **Nada de lo que ya funciona se rompe** (ver «Lo que no se toca»).

## Lo que ya existe (comprobado en el código)

| Motor | Dónde | Qué hace hoy |
|---|---|---|
| Formas por categoría | `lib/catalogo-kinds.ts`:21-33 | `KINDS_CAT`: Cursos, Niños y Deporte comparten `KINDS_INSC` (`lib/inscripciones-comun.ts`:10: curso, mes, semana, clase, hora); Iglesias `KINDS_FE` (:21) |
| Validador de inscripciones | `lib/servicios.ts`:77 `limpiarInsc` | Niños acepta $0 salvo en curso (:85); cancha `hora` con `per_field` solo en Deporte (:108) |
| Validador de Noche | `lib/servicios.ts`:117 `limpiarNoche` | La mesa admite `hr: true` (precio por hora, :137); con `hr` el depósito no tiene tope contra el precio |
| Validador de Iglesias | `lib/servicios.ts`:49 `limpiarFe` | gratis y donativo como `clase`, funeraria como `fijo` |
| Inscripciones | `lib/inscripciones.ts` | `SVC_SQL`:64; tope de Free en Iglesias `topeFe`:110; `pideFe`:120 deja fuera lo gratis; «Pedir fecha» `modoFecha`:212; matrícula con comisión `insc`:258 |
| Grupos con cupo | `mig/0085`:24 `class_groups`; `lib/edu.ts`:113 `abrirGrupo` | Un grupo por fecha, abierto a mano; sin persona (sin agenda por tutor) |
| Lista de espera por edad | `mig/0088` (`waitlist_entries` con `band_id`) | Existe; no se muestra en la ficha |
| Cancha por hora | `lib/deporte.ts`:27 y :35 (`cancha`); `app/(app)/n/[id]/Insc.tsx`:43 «POR LA CANCHA» | Se reserva solo si el dueño abre cada hora como grupo |
| Reserva de Noche | `lib/noche-reservas.ts`:121 `reservarNoche` | Noche y hora de llegada, personas, depósito retenido, código de puerta; candado por negocio, noche y tipo (:134); cupo por noche entera (:90); duración fija 60 (:183) |
| Citas con agenda por persona | `lib/citas.ts`: `contexto`:66 (por defecto BELL, AUTO, HOGAR), `puede`:138, `huecos`:231, `enviarCita`:314 | Ya lo reusan Doctores y Profesionales (`lib/citas-salud.ts`:34-36) |
| Ficha que pide citas | `app/(app)/n/[id]/page.tsx`:101 | Solo llama `citasPublica` para NEG-BELL |
| Visitas con día y hora | `lib/visitas-inm.ts`:49 | Solo NEG-INMUEBLE y NEG-DEALER; `kind 'visit'`, $0, tope de 5 pendientes (:208) |
| Cuidado infantil | `lib/ninos.ts`:28 y :37 | Recibe solicitudes solo con licencia vigente, **leída con la clave fija `pa_dhs_childcare`** (choca con DG; lo resuelve CA-7a) |
| Despensa | `lib/fe.ts`:14 y :119 (`out_today_on`, «Se acabó por hoy»); `fe_settings.freq` | Sin reserva: «llegas a la hora» |
| Eventos de fe | `mig/0106`:28 y :88 (formatos `fe` y `comunidad` para NEG-FE) | Entrada libre o RSVP, fecha, lugar, revisión antes de publicar |
| Servicio ligado a un evento | `lib/servicios.ts`:146 (`event_id`); `lib/visible-publico.ts`:70 | Solo en Noche |
| Cotización y pedir precio | `lib/solicitudes.ts`:111 (Auto y Hogar); `lib/fiestas-reservas.ts`:76 (solo NEG-FIESTA) | Cerrados a otras categorías |
| Rentas | `lib/rentas.ts`:54-59 (módulo `renta`) | Deporte no tiene el módulo; la renta con depósito va tras interruptor (DI) |
| Estado de cada ciudad | `mig/0002`:7 `cities.state` | Existe; `license_kinds` (`mig/0017`:7) no tiene estado |
| Tipos de operación | `mig/0270`:50-51 `operations_kind_check` | Incluye `appointment`, `enrollment`, `visit`, `table`, `night`, `tickets`, `rental` |

## Lo que no se toca

- **Auto, Hogar y Belleza**: `citas.ts` se abre a más categorías por parámetro (como ya hace `citas-salud.ts`); el valor por defecto de
  `contexto` y lo que ven Belleza, Auto y Hogar no cambian.
- **Guardián `alcoholNoSeVende`** (`guardianes/run.mjs`:2056-2061): fija las seis formas de Noche (cover, evento, fecha, lista, mesa, vip) y
  `alcohol-final.mjs` guarda su huella. Este carril **no añade formas a Noche**: las 9 «por hora» entran como `mesa` con `hr`.
- La matrícula del curso y su comisión `insc`; la «primera clase gratis» `g1` (90 días); el plan de pagos solo en Cursos.
- `lib/ninos-privado.ts` (datos del niño cifrados) y su purga; `topeFe` y el disparador `items_fe_sin_deposito`.
- La reserva de mesa de Noche tal como está (una mesa por noche) para quien no active franjas; el depósito de mesa sigue tras el interruptor DI.
- Lo que ya se sirve en las cinco fichas: un servicio cargado hoy se sigue viendo y pidiendo igual.

## Mandatos, en orden (primero lo que enciende más servicios)

Resumen: **9 mandatos, 354 sugeridos, unos 19 días de construcción**. Cada mandato se verifica una vez (regla 16).

| # | Mandato | Sugeridos | Días | Construye |
|---|---|---|---|---|
| H1 | Agenda por persona (incluye tutoría uno a uno) | 120 | 3 | Opus servidor + Sonnet pantallas |
| H2 | «Gratis» en inscripciones | 62 | 1 | Opus servidor + Sonnet pantallas |
| H3 | Paquetes y pases de sesiones | 56 | 3 | Opus |
| H4 | Pedir precio (cotiza y desde) | 53 | 2 | Opus servidor + Sonnet pantallas |
| H5 | Cuidado por día (Niños) | 28 | 2 | Opus |
| H6 | Entradas y renta en el local (Deporte) | 26 | 1.5 | Sonnet; Opus si hay depósito |
| H7 | Reserva por tiempo: cancha por hora y sala o mesa | 9 | 3 | Opus |
| H8 | Visita a la guardería | 0 (flujo) | 1 | Opus servidor + Sonnet pantallas |
| H9 | Iglesias: turno de despensa y aviso de velorio | 0 (flujos) | 2.5 | Opus |

Los conteos son por forma, tal como los da la carga. Dentro de una forma, Catálogo reclasifica a una forma ya existente lo que no encaja
(p. ej. una «clínica de un día» de Deporte `fijo` pasa a `clase` con fecha; «Calcetines antideslizantes» de Niños `fijo` pasa a extra): no es
una forma nueva y se anota en la carga, sin borrar nada.

### H1 · Agenda por persona (Cursos, Niños, Deporte)
- **Objetivo:** reservar hora con una persona (tutor, entrenador, terapeuta, barbero de niños) y no con un grupo. Es el flujo de tutoría.
- **Formas:** Cursos `cons` 23; Niños `fijo` 28 y `cons` 17; Deporte `fijo` 48 y `cons` 4. **120 sugeridos** (hasta: de los `fijo`, las entradas de juego, clínicas, árbitros y cargos no son citas; ver «Reclasificación»).
- **Motor:** `lib/citas.ts` (`huecos`:231, `enviarCita`:314, depósito `cita`), reusado como Doctores (`citas-salud.ts`:34). Construir:
  `contexto` con NEG-EDU, NEG-NINOS y NEG-DEPORTE por parámetro; filtro de servicios por `svc_kind` (no `SERVICIO_BELLEZA`, `visible-publico.ts`:50,
  que traería los cursos); la ficha llama a citas también para estas tres (`page.tsx`:101); módulo «Citas» y «quién lo hace» en sus paneles;
  `duration_min` desde la plantilla; un tutor no puede tener a la vez una cita y un grupo a la misma hora (hoy no se cruzan).
- **Contrato:** `lib/cobro/edu.ts`, `ninos.ts`, `deporte.ts` añaden `cons` y `fijo` con motor `citas`. Las claves ya existen (`KINDS_SP`,
  `servicios.ts`:22): sin migración de claves.
- **Archivos y tablas:** `lib/citas.ts`, `lib/citas-panel.ts`, `lib/visible-publico.ts`, `app/(app)/n/[id]/page.tsx`, los editores del panel
  de las tres; `staff_services`, `operations` (`appointment`). Migración solo si el módulo `citas` necesita permiso por categoría (no comprobado).
  Cambia el default de `fase4-edu-ninos-deporte.md` §6 #16 («sin agenda por persona»): el flujo «tutoría con agenda por tutor» ya está en la
  lista aprobada (CT), así que se anota en DECISIONES y no se re-pregunta.
- **Free:** se mantiene la regla de inscripciones de estas tres (solo Pro, `inscripciones.ts`:197), aunque `citas.ts` `puede`:138 deje pasar a
  Free con tope. Es lo más reversible.
- **Menores:** si el servicio es para un menor, reserva el padre o tutor con la misma declaración de inscripciones; nombre del niño en
  `ninos-privado`, nunca en avisos ni reseñas. Hoy `citas.ts` no pide esa declaración y guarda nombre y edad de «para mi hijo» en los detalles
  de la operación (:389): en estas tres hay que cambiarlo, sin tocar Belleza, Auto y Hogar.
- **Casos límite:** el tutor tiene grupo a esa hora; el negocio es Free (no reserva, ver «Free»); el
  servicio es «en línea» (dirección y enlace solo tras confirmar); cancelación dentro del plazo; el tutor se da de baja con citas futuras;
  dos personas toman el último hueco a la vez.
- **BU:** Wyzant [W]: tarjeta en archivo, cobra tras la clase, cancelación del tutor (24 h común). Calendly [W]: márgenes antes y después,
  pago antes de confirmar. Varsity [W]: 24 h para cambiar. Tomamos: agenda por persona con márgenes y antelación mínima, una sola regla de
  cancelación que el sistema aplica, reprogramar sin costo dentro del plazo.
- **Costo:** 3 días.

### H2 · «Gratis» en inscripciones
- **Objetivo:** clase de prueba, evaluación de nivel, Head Start, grupo de apoyo y salida de grupo salen con la palabra «Gratis» y se apartan sin tarjeta.
- **Formas:** Cursos `free` 26, Niños `free` 14, Deporte `free` 22. **62 sugeridos.**
- **Motor:** inscripciones (`clase` u `hora` con grupo y cupo). La marca «Gratis» la construye CA-7a (CZ); aquí el validador (`limpiarInsc`:85
  hoy pide $1 en Cursos y Deporte), `CON_PRECIO_CATALOGO` (`visible-publico.ts`:35) y el texto de la tarjeta (`Insc.tsx`) la aceptan.
  No sustituye a `g1` (primera clase gratis sobre un servicio pagado): conviven.
- **Contrato:** añadir `free` a los tres archivos; la clave ya existe (`KINDS_SP` salud).
- **Archivos:** `lib/servicios.ts`, `lib/inscripciones.ts`, `lib/visible-publico.ts`, `Insc.tsx`. Sin migración propia.
- **Casos límite:** $0 sin la marca sigue sin salir; un curso nunca es gratis por error (`curso` exige precio); la misma persona aparta la prueba
  dos veces; un negocio Free (no aparta en línea en estas tres, `inscripciones.ts`:197); «Primera visita para conocernos» de Niños 06 y 07 va por H8 y no por inscripción.
- **BU [M]:** Mindbody y ClassPass ofrecen clase de prueba a $0 con cupo y una vez por persona. Tomamos: cupo real, una por persona y negocio.
- **Costo:** 1 día.

### H3 · Paquetes y pases de sesiones
- **Objetivo:** comprar 5, 8 o 10 sesiones o entradas y gastarlas una a una, viendo el saldo.
- **Formas:** Cursos `pack` 11, Niños `pack` 15, Deporte `pack` 30. **56 sugeridos.**
- **Motor:** no existe. Construir un motor de saldo de sesiones **compartido con el carril de Servicios** (Belleza pide lo mismo: «paquetes y
  membresías»): una compra con N usos, vencimiento, cada uso como fila de solo inserción, reembolso de lo no usado. Si Servicios lo construye
  antes, aquí solo se conecta (1 día). La clave `pack` existe (`KINDS_FIESTA`, `servicios.ts`:182).
- **Tablas:** dos nuevas (compra y usos), migración «la siguiente libre». `operations` con un tipo nuevo o `plan` (a decidir al planear).
- **Casos límite:** se vence con sesiones sin usar; el negocio cierra; doble uso en dos dispositivos a la vez; reembolso parcial; un «paquete de
  cumpleaños» no es saldo (va a H4). Vigencia máxima y caducidad son un dato por estado (DG): estado sin regla = no se vende; un paquete
  largo cae en la ley de contratos de gimnasio de su estado (abogado).
- **BU [M]:** Mindbody (paquetes con vencimiento, se descuentan al reservar) y Fresha (paquetes de servicios con saldo visible). Tomamos:
  saldo visible en la reserva, vencimiento dicho antes de pagar, uso descontado por el servidor.
- **Costo:** 3 días (1 si se reusa el de Servicios). **Espera la decisión 1.**

### H4 · Pedir precio (cotiza y desde)
- **Objetivo:** fiestas de cumpleaños, árbitros, torneos, shows, inflables y traducciones: el cliente pide, el negocio responde con el total.
- **Formas:** Deporte `cotiza` 33, Niños `desde` 20. **53 sugeridos.**
- **Motor:** `lib/solicitudes.ts` (hoy rubros auto y hogar, :111) abierto a Deporte y Niños, con el «pedir a hasta 3» transversal si ya
  existe. Lo de Auto y Hogar no cambia. «Desde» = precio mínimo visible + total por escrito. El cargo por distancia es un extra, no un servicio.
- **Archivos y tablas:** `lib/solicitudes.ts`, `service_requests` (su `rubro` solo admite auto y hogar, `mig/0052`:14: migración «la
  siguiente libre»), pantallas de pedir y responder.
- **Casos límite:** respuesta vencida; el negocio no responde; el inflable sin permiso verificado en su estado no sale (PERMISO); el cliente
  acepta y paga depósito (si se cobra, dinero: dos miradas); fiesta con menores (sin datos del niño en la solicitud).
- **BU [M]:** Thumbtack y The Knot: el cliente describe el evento, recibe precios por escrito y elige. Tomamos: formulario corto, total por escrito, vencimiento.
- **Costo:** 2 días.

### H5 · Cuidado por día (Niños)
- **Objetivo:** apartar un día suelto de cuidado (día sin escuela, noche suelta, fin de semana) con cupo por edad.
- **Formas:** Niños `fecha` 28. **28 sugeridos.** De ellos, unos 16 son días de cuidado; 6 de
  ellos (Niños 08 y 09) son PERMISO (licencia de cuidado infantil del estado); 4 de Niños 31 (cuna, silla alta, corral, columpio) son renta por
  fechas y van a `rentas.ts`; los 8 restantes (clínicas, talleres, torneo) van a `clase`. La nana de reemplazo (Niños 07) no se reserva en la
  app (`ninos.ts`:37: niñera y nana nunca).
- **Motor:** las bandas de edad de `lib/ninos.ts` hoy valen solo para semana y mes; construir el cupo por banda **por día**. La licencia la lee la
  regla por estado de CA-7a, no la clave fija de `ninos.ts`:28.
- **Tablas:** una nueva para el cupo por día y banda (migración «la siguiente libre»), o `class_groups`, que ya tiene `band_id` (`mig/0085`:28) (decidir al planear).
- **Casos límite:** sin licencia verificada en su estado no recibe (`ninos.ts`:37); la licencia vence con días apartados (se avisa, no se cobra);
  el día se llena mientras el padre llena el formulario; el niño cumple años y cambia de banda; la guardería cierra ese día.
- **BU:** Brightwheel [W] (filtro por edad, fecha de inicio y horario) y Winnie [W] (centros publican cupos). Tomamos: cupo por edad visible y
  pedir lo mínimo del niño.
- **Costo:** 2 días.

### H6 · Entradas y renta en el local (Deporte)
- **Objetivo:** entradas de espectador, charreada o carrera como evento con boleto; renta de raqueta, guantes o patines.
- **Formas:** Deporte `evento` 12 y `unid` 14. **26 sugeridos.**
- **Motor:** `evento` = un evento de Eventos con boletos, enlazado como en Noche (`servicios.ts`:146, `visible-publico.ts`:70). `unid` = renta
  por unidad pagada en el local (precio y cantidad, sin depósito); la renta con depósito usa `rentas.ts` y queda tras el interruptor DI.
- **Archivos:** `lib/servicios.ts`, `lib/visible-publico.ts`, editor de Deporte. Sin migración prevista.
- **Casos límite:** el evento enlazado se cancela o se vence (el servicio deja de salir); boletos agotados; renta sin existencias; el negocio
  activa depósito (pasa a DI y a dos miradas).
- **BU [M]:** Eventbrite (boleto con cupo por fecha) y Playtomic (renta de raqueta como extra de la reserva). Tomamos: el boleto vive en Eventos; la renta, como extra.
- **Costo:** 1.5 días.

### H7 · Reserva por tiempo: cancha por hora (Deporte) y sala o mesa por tiempo (Noche)
- **Objetivo:** elegir día, recurso (cancha 1, sala A) y de 1 a N horas, con confirmación al instante y sin solapes.
- **Formas:** Noche: las 9 «por hora» (karaoke, billar, bar de juegos: Noche 11, 13 y 14) entran como `mesa` con `hr` (no forma nueva, por el
  guardián). Deporte: `hora` ya existe. **9 sugeridos** + los servicios de cancha ya cargados, que pasan a reservarse de verdad.
- **Motor:** un núcleo común de franjas: recursos, horario semanal que genera huecos, duración, y una restricción de exclusión por rango de tiempo
  (GIST) que hace imposible el solape en la base. Lo usan inscripciones (cancha) y `noche-reservas.ts` (sala); Noche conserva su candado
  (:134), su código de puerta y su edad. Hookah no entra (ABOGADO, y la app no vende hookah).
- **Pantalla:** se compone con piezas de `packages/ui`; no vi una de calendario o rejilla por recurso: si falta, se pregunta antes (regla 7).
- **Tablas:** recursos, horario y reservas por rango (migración «la siguiente libre»). La duración deja de ser fija en 60 (`noche-reservas.ts`:183).
- **Casos límite:** dos personas eligen la misma franja; la reserva cruza la medianoche (Noche); el local cierra antes de que termine el bloque;
  el negocio cambia el horario con reservas futuras; cancelación dentro del plazo; tolerancia de llegada (15 min por defecto).
- **BU:** CourtReserve [W] (plazo de cancelación por tipo de cancha, aprobación opcional), Playtomic [W] (plazo visible al reservar), Rec.us [W]
  (límite por día y semana), Lucky Strike [W] (corre desde la hora reservada, 15 min de tolerancia), SevenRooms [W] (depósito que se abona a la
  cuenta). Tomamos: rejilla día y recurso con total antes de pagar, apartado corto mientras se paga, límite por persona, el negocio elige
  sin pago, depósito o prepago; pago dividido, después.
- **Costo:** 3 días.

### H8 · Visita a la guardería (Niños)
- **Objetivo:** pedir una visita con día y hora; ver la lista de espera por edad sin prometer lugar.
- **Formas:** ninguna (la visita es $0). Flujo.
- **Motor:** `lib/visitas-inm.ts` abierto a NEG-NINOS (hoy :49) sin pedir un ítem; no pasa por inscripciones (obliga datos del niño).
  `waitlist_entries` (`mig/0088`) se muestra en la ficha.
- **Archivos:** `lib/visitas-inm.ts`, ficha y panel de Niños, avisos. Sin migración prevista (`visit` ya es tipo de operación, `mig/0270`:51).
- **Casos límite:** la guardería sin licencia verificada en su estado no recibe visitas; el padre pide dos visitas al mismo centro; el centro
  propone otra hora; la lista de espera se mueve (estados: solicitado, visita, en lista, cupo ofrecido con vencimiento, inscrito, retirado).
- **BU:** Brightwheel [W] (visitas con confirmación y recordatorio, estados de consulta a inscrito) y Winnie [W] (estar en lista no inscribe).
  Tomamos: pedir solo el adulto, contacto y edad del niño; decir claro que la lista no garantiza cupo; sin cuota de lista.
- **Costo:** 1 día.

### H9 · Iglesias: turno de despensa y aviso de velorio o novenario
- **Formas:** ninguna. Dos flujos.
- **Turno de despensa:** franjas con cupo que pone la iglesia, turno con código (sin nombre a la vista), tope por persona según `fe_settings.freq`,
  «Se acabó por hoy» (`fe.ts`:119) anula los turnos del día con aviso, lista del día en el panel, purga corta. Nunca cobra ni cuenta en el tope
  Free (`topeFe`). Tipo de operación nuevo en `operations_kind_check` (`mig/0270`:50) o reuso de `enrollment` (decidir al planear).
- **Aviso de velorio o novenario:** formato nuevo de Eventos para NEG-FE (`mig/0106`:28 y :88) sin boletos ni promoción; novenario = serie de 9
  fechas (`event_dates`); revisión antes de publicar; caduca solo; se retira fácil; bloque en la ficha y en Hoy. Migración «la siguiente libre».
- **Casos límite:** la despensa se agota con turnos dados; la misma familia pide dos turnos en la semana; la iglesia atiende también sin turno;
  el aviso lo publica alguien que no es de la familia; el velorio es en una casa; un aviso falso con colecta.
- **BU:** PantrySoft [W] (plantillas de franjas con cupo y reglas de frecuencia), Link2Feed [W] (reserva con número de cliente), OrderAhead
  [W] (gratis, la despensa agenda); Legacy [W] (verifica con la familia o la funeraria, servicio privado) y Tribute Technology [W] (eventos con
  tipo, lugar y hora). Tomamos: siempre gratis, pedir solo nombre, teléfono y tamaño del hogar; aviso con varios eventos y revisión; sin donaciones.
- **Costo:** 2.5 días (despensa 1.5, velorio 1).

## Lo sensible (una prueba por regla; revisión de dos miradas por otro modelo, una ronda por mandato)

**H1 · Citas en Cursos, Niños y Deporte (dinero y menores)**
1. Un negocio de otra categoría no puede reservar ni ver citas de estas tres (`contexto` por categoría).
2. El depósito `cita` se retiene, se libera o se cobra según la política aceptada; nunca más que el precio.
3. Dos reservas del mismo hueco a la vez: una gana, la otra recibe «ese hueco ya no está».
4. Un tutor no queda con cita y grupo a la misma hora.
5. Servicio para menor sin declaración del padre o tutor = rechazado por el servidor.
6. El nombre del niño no aparece en avisos, reseñas, Compa ni en la vista del Super Admin fuera de lo ya permitido.
7. La agenda de un miembro del equipo solo la ven él y el dueño.

**H2 · Gratis**
1. $0 sin la marca «Gratis» no sale ni se reserva. 2. La marca no se puede poner a un `curso`. 3. Apartar gratis no pide tarjeta ni crea retención.
4. Quitar la marca con reservas vivas no las cobra.

**H3 · Paquetes (dinero)**
1. El saldo nunca baja de cero. 2. Cada uso es una fila de solo inserción; el saldo es derivado. 3. Dos usos simultáneos del último: uno falla.
4. Vencido no se usa. 5. El reembolso de lo no usado sigue la regla aceptada al comprar. 6. El cobro pasa por la retención existente y su comisión;
nada se cobra dos veces. 7. Estado sin regla de caducidad cargada = no se vende; más vigencia que la permitida, sin abogado no se ofrece.

**H4 · Pedir precio**
1. El cliente solo ve sus solicitudes; el negocio solo las suyas. 2. El inflable sin permiso verificado en el estado no se puede pedir.
3. Un depósito al aceptar sigue la retención existente. 4. Sin datos del niño en la solicitud.

**H5 · Cuidado por día (menores y permisos)**
1. Sin licencia verificada y vigente del estado del negocio: no sale ni recibe. 2. Estado sin regla cargada: apagado. 3. Licencia vencida:
deja de recibir sola. 4. Cupo por banda y día nunca negativo. 5. Datos del niño solo en `ninos-privado`, con su purga.

**H6 · Entradas y renta (dinero)**
1. El boleto sale solo con evento vivo del mismo negocio; el cupo no se sobrevende. 2. La renta pagada en el local no crea retención ni pide
tarjeta. 3. Ningún depósito de renta con el interruptor DI apagado. 4. El precio y el total los pone el servidor.

**H7 · Reserva por tiempo (dinero y concurrencia)**
1. La base rechaza dos reservas que se solapan en el mismo recurso. 2. El apartado mientras se paga vence solo. 3. Depósito ≤ precio total del
bloque, comprobado al reservar (hoy con `hr` no hay tope, `servicios.ts`:140); lo ya guardado se sigue viendo. 4. Cargo por no presentarse solo con política aceptada y confirmado por el negocio, con registro.
5. Noche: edad del local con casilla, nunca fecha de nacimiento; depósito de mesa tras el interruptor DI. 6. El límite por persona lo aplica el servidor.
7. Cada negocio ve y mueve solo sus recursos y reservas.

**H8 · Visita a la guardería**
1. No se pide nombre ni documentos del niño (a lo sumo edad o mes de nacimiento). 2. Sin licencia verificada del estado: sin botón.
3. La edad no sale en avisos ni en el Super Admin fuera de la operación.

**H9 · Despensa y velorio (datos sensibles: religión, necesidad, fallecido)**
1. El turno no pide documentos, SSN ni estatus migratorio. 2. Sin notas libres sobre la familia. 3. Aviso neutro (sin «despensa» en el texto del
aviso). 4. Fuera de analítica, reseñas y Compa. 5. Purga corta del turno. 6. Nada se cobra (el disparador `items_fe_sin_deposito` sigue).
7. No cuenta en el tope Free. 8. Un aviso de velorio no sale sin revisión. 9. La dirección de una casa solo la ve quien la familia autoriza.
10. Sin donaciones ni enlaces de pago en el aviso.

## Decisiones del fundador

1. **Paquetes de sesiones: ¿se cobran en la app?** Es la misma pregunta de `carril-servicios.md` (S-11): una sola respuesta y un solo motor.
   Recomiendo cobrarlos en la app con la retención existente, caducidad y reembolso de lo no usado como dato por estado (sin regla, no se
   vende; 90 días como tope donde haya regla y lo permita), y lo de más vigencia al paquete del abogado.
2. **Cancha y sala: ¿se paga en la app?** Recomiendo que el negocio elija por recurso (sin pago, depósito o prepago), con «sin pago» por
   defecto; la mesa de Noche sigue tras el interruptor DI.
3. **Aviso de velorio: ¿quién publica?** Recomiendo solo la funeraria o la iglesia del directorio, con la familia declarada, y sin
   condolencias ni donaciones en la primera versión.

Ya decidido, no se pregunta (lista aprobada, CT): la tutoría con agenda por persona (H1) y el turno de despensa (H9). Del turno se toma el
valor seguro: opcional, lo enciende la iglesia; sin él sigue «llegas a la hora» (se anota en DECISIONES y REVISION porque toca
`fase4-iglesias` §6 #4).

## Riesgos y lo que no se comprobó

- **El contrato es propuesta.** Su guardián `formaConMotor` prohíbe listas de formas fuera de `lib/cobro/`, pero `alcoholNoSeVende` lee
  `KINDS_NOCHE` en `servicios.ts`. Si el contrato no lo resuelve, Noche choca: avisar a la sesión de Auto antes de que se una a `main`.
- **Licencia por estado:** `ninos.ts`:28 lee `pa_dhs_childcare` fija y `license_kinds` no tiene estado. H5 y H8 dependen de que CA-7a lo cambie.
- **Conteos:** la rama de Catálogo da Cursos `cons` 25, Niños `fecha` 31 y `cons` 20, Noche `hora` 10; este plan usa 23, 28, 17 y 9 (la carga
  vigente en `carga/*.json`). La diferencia puede ser lo de abogado o permiso; no se cruzó.
- **Reclasificación dentro de una forma:** unos 11 de Niños `fijo` y alrededor de una docena de Deporte `fijo` no son citas (entradas, clínicas, talleres, árbitros, cargos);
  el número exacto se fija al cargar.
- **No leído:** los editores del panel (`Edu.tsx`, `Deporte.tsx`, `Ninos.tsx`, `Noche.tsx`), `lib/citas-panel.ts` (alcance por persona),
  `scripts/catalogo/generar.mjs` (si acepta `pax`, `tables`, `hr`, `per_field` y la duración: el check de atributos de `mig/0484` parece
  acotado a oficios), y si Eventos exige Pro o admite una serie de 9 días.
- **Solape con el carril de Servicios:** citas y paquetes también los toca Belleza. Un solo dueño a la vez de `citas.ts`: en serie (CF).
- **BU:** la red bloqueó abrir las páginas. [W] = solo extracto del buscador; [M] = de memoria. H2, H3, H4 y H6 se apoyan en [M].
- Nada se ejecutó; los días son estimaciones y se miden al cerrar cada mandato.
