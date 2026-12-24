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

## E-4 · Quitar, suspender, cambiar permiso, irse (1243-1244)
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
