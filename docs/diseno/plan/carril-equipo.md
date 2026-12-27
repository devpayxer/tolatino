# Equipo del negocio y sus avisos (plan de una página, 23 dic)

Rama `claude/carril-equipo`. Migraciones 1240-1259, letras JM-JO. Leído sobre 73d51a1. Costo: 2 a 3 días, cerca del 8 % de los tokens de la semana.

Comparado con: **Square** (permisos por puesto, que se ajustan uno por uno; cada persona elige sus avisos) y **Fresha** (niveles de permiso por persona; cada cita tiene a alguien del equipo, y antes de sacar a alguien hay que resolver
sus citas). Se toma: puesto con partes ya marcadas y ajuste por parte; aviso a quien atiende y a quien lleva el negocio; ver lo pendiente de una persona antes de quitarla.

## E-1 · S-68 (1240)
Quién es del equipo hoy y con qué partes se contesta en un solo sitio de la base (`equipo_hoy`), y todo lo demás lo usa. Guardián `equipoUnaSolaPuerta` con su «al revés». Puerta la aplica Pendientes.

## E-2 · «Qué puede hacer» (1241)
| Regla | Cómo |
|---|---|
| 1 | Partes: Tu página, Hoy y pedidos, Mensajes, Lo que vendes, Entrega, Eventos. Aparte y con aviso: Cobros y plan, y **Equipo** (parte nueva `team`: hoy va dentro de Tu página) |
| 2 | Al invitar se elige un puesto (Recepción, Profesional, Cajero, Portero, Encargado, Sin panel) con sus partes marcadas; cada una se cambia y dice qué verá y qué no. El puesto no se guarda: se guardan las partes |
| 3 | Cambia permisos el dueño o quien tiene Equipo. Quien no es dueño solo da o quita partes que él tiene, no toca las suyas, y no cambia ni quita a quien tiene una parte que a él le falta. Al dueño nadie se las cambia |
| 4 | Lo decide el servidor, con la fila bloqueada; auditoría con antes y después en la misma transacción; aviso a la persona; vale en su próxima pantalla y en la que tiene abierta |
| 5 | Activo y sin partes: «Falta decir qué puede hacer», al dueño y a la persona. Super Admin: las partes de cada quien, solo para ver |
| 6 | La invitación lleva las partes; valen al aceptar, y ahí se vuelve a mirar que quien invitó pueda darlas. La regla 3 vale también para invitar, reenviar, cancelar, aceptar a quien pide entrar, editar, ocultar y quitar |
| 7 | El servidor solo acepta partes de una lista cerrada, sin «all» («Encargado» se guarda como partes sueltas). La migración no reparte `team` a nadie |
| 8 | `team` sin `page` abre Equipo (y es su primera pantalla si no tiene otra). `page` sin `team` ve lo público del equipo, sin teléfonos ni ficha. Las licencias por persona siguen en Tu página |
| 9 | Si el negocio cambia de dueño, el nuevo dice qué puede hacer cada quien |

## E-3 · Los avisos del negocio (1242)
| Regla | Cómo |
|---|---|
| 1 | Una sola función decide a quién (`avisos_equipo`), y la usan `avisarNegocio`, Mensajes y El Compa. Cada plantilla dice qué parte pide (`notif_templates.biz_parte`); **sin parte = solo el dueño** (plan, sanciones, licencias, disputas, transferencias, textos libres de To'Latino). La parte es la que abre el enlace del aviso, lleve monto o no: Hoy → `ord`, Mensajes → `msg`, empleos y existencias → `cat`, reseñas y cupones → `page`, boletos y puerta → `evt`, equipo → `team`, depósitos del negocio → `pay` |
| 2 | Al dueño siempre. Lo que espera respuesta (solicitud, cambio pedido): todo el que tiene la parte, y la persona asignada. Lo ya confirmado de alguien (cita, trabajo, conversación): el dueño y esa persona; si no puede recibirlo, todo el que tiene la parte. Quien renta un espacio, solo lo suyo |
| 3 | Cada quien apaga sus grupos (`member_notif_prefs`). Lo que el negocio tenía apagado se copia a cada dueño; nadie apaga lo de otro. Lo que hoy no se apaga sigue sin apagarse |
| 4 | Fuera de su turno queda en la campana sin sonar (ni push ni SMS), salvo que encienda «También fuera de mi turno». El turno es su horario o el del negocio. El dueño no tiene turno |
| 5 | SMS de respaldo: al dueño, como hoy, y a la persona asignada. A los demás, app y push. Así el gasto no se multiplica por el tamaño del equipo |
| 6 | El aviso guarda de qué persona del equipo es (`notifications.member_id`). Al leer la campana, al mandar el push y al soltar el SMS se vuelve a mirar: si ya no está o perdió la parte, no se ve, no cuenta y no sale. Caminos: campana, contador, en vivo, abrir el aviso, encolar y mandar el push, respaldo por SMS, SMS en cola que se reintenta, y la descarga de datos de la persona. Los que insertan por su cuenta (Mensajes, El Compa) pasan por la función |
| 7 | `unaVez` sigue siendo por persona: un reintento no repite. «Correo»: hoy no hay avisos por correo; no se promete en ningún texto |

## E-4 · Quitar, suspender, cambiar permiso, irse (1245)
| Regla | Cómo |
|---|---|
| 1 | Antes de quitar: cuántas citas por venir, trabajos empezados, conversaciones y clientes tiene, y tres salidas: pasarlas a otra persona, dejarlas «por asignar», cancelarlas con aviso |
| 2 | Pasar usa las reglas de `pasarCita` (hace el servicio, está libre, licencia). La que no se puede pasar queda por asignar y se dice cuántas. «Asignar» es una operación propia: vale para toda cita viva sin persona (también pendiente o lejana) y no gasta los cambios permitidos |
| 2b | «Viva» = pendiente, con cambio propuesto o confirmada sin terminar. Un trabajo ya empezado se cierra primero o se pasa; lo terminado conserva a quien lo hizo |
| 2c | Una cita por asignar sigue ocupando: cuenta como un lugar menos de «Cualquiera» en su hora. Quitar a alguien no vuelve a vender una hora vendida |
| 3 | Cancelar usa `cancelarCitaNegocio`: devuelve todo y pide «ord», y «pay» si hay dinero. Las pendientes salen por «No puedo» (suelta la retención). El lote mira el resultado de cada devolución: si una no sale, la persona no se quita todavía y se dice cuál |
| 4 | Con depósito en la cuenta de una silla rentada: se cancela con devolución antes de quitar a la persona; si la devolución no sale, no se la quita y se dice. Por las vías sin pantalla (reclamo, unión, cuenta borrada) queda anotada la persona anterior y el barrido cancela y devuelve; nunca se pasa a otra persona una cita cobrada por la silla |
| 5 | En la base: ninguna cita viva ni conversación queda a nombre de quien pasó a `removed`, venga de donde venga (dueño, reclamo, fusión, cuenta borrada). Disparador que las deja por asignar y lo anota |
| 6 | Al cliente se le avisa una vez si cambia quien lo atiende; en Doctores, versión neutra. El aviso sale de lo anotado, así que ninguna vía se lo salta |
| 7 | No se confirma, ni se mueve, ni acepta un cambio de hora una cita sin persona o con quien ya no está; al quitar se cierran sus propuestas abiertas. Quitar toma el candado de las reservas del negocio (`cita:`) antes que la fila, y la base rechaza poner a alguien que no está activo en una cita viva |
| 8 | «Salir de este equipo», en Más: todo queda por asignar y el dueño lo sabe. El dueño no puede salirse |
| 9 | Suspendido por To'Latino, o sin «Hoy y pedidos»: sigue en el equipo; el dueño ve lo que tiene y las mismas tres salidas |
| 10 | Al salir: su panel abierto se cierra en el momento, sus push de ese negocio que estén en cola no salen. Su cuenta y sus otros negocios siguen igual |
| 11 | Ser repartidor propio es aparte: al quitar o salir se dice si también reparte para el negocio, con el enlace a Repartidores |

## E-5 · Un día de cada empleado
Recepción, Profesional, Cajero, Repartidor, Portero, Encargado, sin partes; teléfono y computadora. Entran los puntos 3 a 6, 8, 11 a 13 y 15 a 18 de la lista de Planes 2 que se confirmen.

## Comprobaciones (cada una es una prueba)
1. Cita, pedido, solicitud, viaje, inscripción, noche y mensaje: a quién le llega con dueño, encargado, «ord», «msg», sin partes, suspendido y quitado. 2. Asignada: a esa persona y al dueño, no a otra con «ord». 3. Apagar uno no apaga a
otro. 4. Fuera de turno: campana sí, push y SMS no; con el interruptor, sí. 5. Push en cola y persona quitada: no sale. 6. Quitar la parte esconde lo ya recibido. 7. Dinero del negocio, disputas y sanciones: solo el dueño. 8. Dar una parte que no se tiene,
cambiarse la suya, tocar al dueño, por la función del servidor: no. 9. Dos a la vez quitando y pasando: nada queda a su nombre. 10. Reclamo y cuenta borrada: igual. 11. Cancelar en lote: cada devolución una vez, aunque se repita.
12. El cliente recibe un solo aviso. 13. Panel abierto de quien se quitó: cerrado en segundos. 14. ES y EN. 15. Reservar y quitar a la vez: la cita no nace a nombre de quien se fue. 16. Quitar no abre horas ya vendidas. 17. Recepción se entera de una cita nueva
que pide respuesta. 18. Una devolución que falla: la persona sigue y se dice.

Revisión: este plan, por otro modelo antes de construir (23 dic: 13 hallazgos, todos recogidos arriba); el código, una ronda de dos miradas (permisos y datos; dinero y carreras).

## E-6 · «Mis citas»: cada quien ve y mueve solo lo suyo (24 dic)
**Comparado con:** Fresha (nivel «Basic»: la persona ve su propia agenda, sin precios ni la de los demás; el teléfono del cliente se da aparte) y Square Appointments (permiso «ver solo su calendario», y el de «ver los
datos del cliente» separado). Se toma: parte propia en el puesto, su agenda por día y los datos del cliente recortados. Nosotros además: la dirección solo con la cita confirmada, y se apaga sola a los 7 días.

**La parte `own` («Mis citas»).** Va en `business_members.panel_access`, como las demás. «Profesional» pasa a ser `["own"]` donde el negocio da citas (Belleza, Auto, Hogar, Doctores, Profesionales). Quien hoy tiene `ord` lo
conserva: nadie cambia lo que puede hacer sin que el dueño lo diga. Con `ord` o `all`, `own` sobra y no se guarda. «Sin panel» no ve citas. Donde el cliente es reservado, `own` sí se puede dar (solo ve lo suyo); `ord` como
único puesto sigue esperando igual que hoy.

**La regla, una sola: `lib/citas-quien.ts`.** `quienCita(c, negocio, persona, { mid })` → `"todo"` (`ord` o `all`, por `equipo_hoy_puede`), `"mia"` (tiene `own` hoy y `mid` es una fila activa de ese negocio con su mismo `user_id`),
`"renta"` (igual, silla rentada, solo con el interruptor `citas.mi_silla`, apagado) o `null`. `citaPaso` la pregunta DENTRO de la transacción, con el candado del negocio y la cita leída con `for update`; `actorId` vacío es el sistema.

| Regla | Prueba |
|---|---|
| 1. Ve solo las citas suyas de ese negocio; el número de otra da «no existe», no «no puedes» | por la pantalla y por la acción |
| 2. Ve: día, hora, duración, servicio, nombre corto, nota, vehículo y lo que pidió. Nunca precio, depósito, pago, ayuda ni historial de dinero | la respuesta del servidor no trae esas llaves |
| 3. Dirección, entrada y teléfono: solo confirmada y viva (hasta que se cierra) | antes, durante y después |
| 4. Terminadas: 7 días, sin dirección, teléfono, nota ni fotos. Pendientes, propuestas, rechazadas y canceladas: no salen | por estado |
| 5. En Doctores y Profesionales: ni motivo, ni nota, ni situación, ni seguro (el permiso para leerlos es la pieza siguiente) | la respuesta no los trae |
| 6. Marca: `llego` (Belleza, Doctores, Profesionales), `camino`, `llegue`, `empezar`, `listo`, `nadie` (Auto y Hogar, con las reglas de siempre). Nada más | cada paso no permitido, por la acción |
| 7. «No había nadie» se queda el depósito: avisa a quien lleva «Hoy y pedidos» y al dueño, con quién lo marcó | aviso y auditoría |
| 8. Perder el puesto, salir del equipo o que le pasen la cita a otra persona mientras toca: ese paso no entra | carrera con dos conexiones |
| 9. Todo paso queda en la auditoría con su persona | fila de `audit_entries` |
| 10. Avisos, una vez cada uno: cita nueva confirmada, cambió la hora, ya no es tuya. Solo día, hora y servicio; en Doctores y Profesionales, sin servicio. Nunca a quien tiene `ord` (ya recibe los del negocio) | cada caso, y dos barridos seguidos |

**Avisos.** Un disparador en `operations` (al cambiar estado, persona u hora de una cita) deja la cita en una cola si la persona de antes o la de ahora tiene `own`. El barrido de cada minuto compara con lo último que se le dijo a esa
persona y avisa la diferencia. Así ningún camino que mueve citas tiene que acordarse. Si alguien pierde `own`, no se le avisa nada más.

**Pantalla.** Sección «Mis citas» del panel (`/panel/{negocio}/citas`), en la barra solo con `own` y sin `ord`; el que solo tiene `own` aterriza ahí. Por día: hoy, mañana, después, y «Terminadas». Detalle con sus botones.
La ven igual teléfono y computadora. El Super Admin ve la parte en Equipo como las demás.

**Archivos.** Migración 1250 (cola, lo ya dicho, 3 plantillas de la persona y 1 del negocio, `own` en `biz_parte`); `lib/citas-quien.ts`, `lib/equipo-partes.ts`, `lib/equipo-permisos.ts`, `lib/panel.ts`, `lib/citas-flujo.ts` (solo `citaPaso`), `lib/barrido.ts`;
`app/panel/MisCitas.tsx`, `acciones-mias.ts`, la ruta y la barra. Guardián `misCitasSoloLoMio` y su «al revés»; `pruebas/e2e/mis-citas.cjs`; ayuda ES/EN.
**No entra:** la foto privada (la regla es de Auto), «Mi silla» (Servicios), el motivo del paciente (pieza siguiente). **Costo:** medio día, ~3 % de la semana.

### E-6 · Lo que quedó decidido al revisar (24 dic, antes de subir)
- **«Hoy y pedidos» contiene «Mis citas».** Nunca se guardan juntas, y quien lleva Hoy y Equipo puede dar Mis citas (`cubre`, `sinRepetir`).
- **Cerrar una cita se mira antes de cobrar.** Quien solo tiene las suyas no cierra, y así no se cobra nada antes de decirle que no.
- **«Ya llegó», desde una hora antes.** «Recibí el carro», aceptar, mover, cancelar, el estimado y el cierre siguen con quien lleva Hoy y pedidos.
- **Qué sale en la ficha:** solo la lista escrita en `lib/citas-quien.ts`. Ni precios, ni placa o VIN, ni respuestas libres, ni fotos. En Doctores, abogados y Niños, tampoco la nota ni lo que pidió.
- **Teléfono, dirección y entrada, solo con la cita abierta.** Las terminadas quedan 7 días sin eso.
- **Los avisos salen de la base** (disparador y cola de la 1250). Llevan día, hora y servicio, nunca al cliente. «No había nadie» se apunta en la misma transacción y el dueño se entera aunque el envío falle.
- **Quien ya era Profesional sigue con Hoy y pedidos** hasta que el dueño lo cambie; la migración no da «Mis citas» a nadie.
- **La silla rentada no entra.** La agrega Servicios en su pieza, en `citas-quien-regla.ts`.
- **La pantalla se lee sola cada 15 s** y al volver a ella; no usa el canal en vivo de Hoy.
- **Durante el despliegue**, la app anterior no sabe guardar a alguien con «Mis citas»: lo rechaza y no cambia nada. Dura lo que tarda en cambiar la app.


### «Ver motivo y nota del paciente» (24 dic)
- **Clave `pac`**, solo en Doctores (`NEG-SALUD`), apagada de fábrica. Se suma a `ord`; sin `ord` no se guarda. El dueño la tiene siempre y solo la da quien la tiene.
- **Al salir de Doctores se apaga sola**, y queda en la auditoría.
- **No se ofrece todavía** (`PACIENTE_LISTO` en `lib/equipo-partes.ts`): se enciende en el mismo cambio en que la ficha de la cita la lea con `leePaciente` y apunte cada lectura. Un guardián exige las dos cosas juntas.
  La lectura, la pantalla y el registro son de Doctores, y con ellas entra su línea en la ayuda.
- **Comparación (ayuda pública, 24 dic).** [Fresha](https://www.fresha.com/help-center/knowledge-base/team/100687-create-permission-roles) da por separado el calendario (el suyo o el de todos) y los datos del cliente (completos o solo el nombre); aquí se separa además lo que el paciente escribió.
  De sus notas no dice si un permiso las tapa.

### 14 y 17 · Quién entra al panel y a cuál negocio (24 dic)
- **El panel abre el último negocio usado** (`business_members.panel_visto_at`, 1251), también desde otro aparato. Solo elige entre los que `equipo_hoy` abre; la primera vez, el propio antes que donde es del equipo.
- **Se apunta al abrir el panel o cambiar de sección** (`/api/panel/abierto`), como mucho una vez por minuto en el mismo negocio. Un panel encendido que se lee solo no cuenta. La vista de solo lectura del Super Admin no lo mueve.
- **«Cuentas con acceso al panel»** (Super Admin › Negocio › Equipo) lista al dueño y a cada persona con partes: cuáles y cuándo entró. Quitar y devolver el acceso siguen abajo, en Staff.
- **Los avisos de aforo y de ajuste de un evento** van a Eventos de ese negocio, y «Quitar acceso», a Equipo. Antes llevaban a otro negocio o a una pantalla que no existe.
- **Comparación (ayuda pública, 24 dic).** [Square](https://squareup.com/help/us/en/article/8713-switch-between-square-accounts-in-square-dashboard) y [Fresha](https://www.fresha.com/help-center/knowledge-base/workspace-settings/101696-switch-between-workspaces) cambian de negocio desde arriba con una sola cuenta: se toma igual.
  Ninguna dice que recuerde el último negocio usado, ni se encontró cómo enseña la última entrada: esas dos partes son nuestras.

## Relevo (24 dic)
Hecho: E-1 a E-6 (1240-1250, 1252), el último negocio y las cuentas con acceso en el 360° (1251), la cuenta de cobro y los boletos por dueño (1247), los porteros al cambiar de dueño (1248), Profesional al cambiar de categoría (1249) y el permiso `pac`, apagado y sin ofrecer.
Falta, y va a LAUNCH:
- **El freno de cambio de dueño con cuenta de cobro se queda** (`cobraPorLaApp`). Para quitarlo falta, todo en el mismo commit: la lista «Lo que A ya cobró y B va a cumplir», que los dos aceptan y se recalcula al cambiar; el aviso a quien vende con los eventos que ya tienen boletos y «si el nuevo los cancela, se devuelve de ese dinero»; decidir de quién es lo retenido antes del cambio y cobrado después (hoy va a la cuenta de A); y que la pausa «traspaso» deje de tratar la cuenta como del negocio. La base ya reparte por dueño (1144, 1247).
- S-71, segunda capa: hecha. Los tres caminos que cambian el dueño toman los candados en el mismo orden, y uno nuevo no pasa el guardián `equipoNadieSeSubeSolo`.
- **Con Doctores:** `PACIENTE_LISTO` pasa a `true` en el mismo commit que la lectura en `citas-panel.ts`, su registro en la auditoría y la línea de ayuda (el guardián pide las dos cosas juntas).
- **Porteros en Free:** hecho. Eventos sigue con candado, y ahí mismo se ven y se quitan.
- Los cambios de dueño de antes de la 1248 no cerraron porteros: revisar a mano los que haya.
