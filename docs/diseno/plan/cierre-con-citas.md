# CIT-3 · Cerrar un día (o cambiar el horario) con citas dentro

Estado: plan revisado por otro modelo el 24 dic (10 hallazgos, todos dentro). Se construye cuando el plazo del negocio (0596–0598) y las salidas de citas estén en la misma rama. Migraciones: 0612 en adelante.

## Qué pasa hoy
Marcar un feriado, poner vacaciones, un día distinto, la temporada, el horario de la semana o «Cerrar por hoy» guarda y dice «Listo». Quien ya tenía cita, mesa o
visita ese día no se entera, y el negocio tampoco sabe que las tiene.

## Con quién se comparó (BU)
- **Fresha**: el día cerrado bloquea las reservas nuevas; las que ya existen se quedan hasta que alguien las mueve a mano (su centro de ayuda, leído por el
  resumen de la búsqueda: la página no abre desde aquí). Se toma: nada se cancela solo. No se encontró que liste antes de guardar.
- **Booksy**: deja poner días libres y cambiar el horario; su ayuda pública no dice qué pasa con las citas que ya existían.
- Lo que pide el mandato (la lista antes de guardar, resolver una o todas y la tarea que queda) va más allá de lo que se pudo comprobar en las dos.

## Cómo se decide qué quedó dentro
Una reserva **quedó fuera del horario** si sigue viva (pendiente, con otra hora propuesta o confirmada), es futura, no ha empezado y ya no cabe en el horario.
Se **calcula** en `lib/fuera-de-horario.ts` y «cabe» lo contesta **la misma cuenta con la que cada motor ofrece horas**, no una nueva:
| Motor | Cabe si… |
|---|---|
| Citas | entera (inicio y fin) en las horas de su persona: las del negocio, o las propias si no sigue las del negocio. Un tramo que pasa de medianoche es del día anterior. |
| Mesas | su turno y su área están abiertos ese día, con lo que dura la mesa y sin un cierre de reservaciones encima. |
| Visitas | la hora libre cae dentro del horario. Las de cupo (grupo con fecha) no dependen del horario: solo quedan fuera en un día **cerrado** entero, y al cerrar ese cupo deja de ofrecerse. |

Se mira la hora de la reserva y también la que está **propuesta** o pedida por la persona.
- `chocan(c, negocio, cambio?)`: con `cambio`, la vista previa; sin él, la tarea de Hoy. La vista previa cuenta solo lo que el cambio **agrega**.

## Quién escribe el horario
| Dónde | Vista previa | Tarea |
|---|---|---|
| Feriado, vacaciones, día distinto, temporada, semana, «Cerrar por hoy» | sí | sí |
| Quitar un día especial (si tenía horas más largas o abría un día cerrado) | sí | sí |
| Reservaciones: cierres y ajustes (días, turnos, áreas) | sí | sí |
| Horario propio de una persona del equipo | sí | sí |
| Cierre temporal puesto por To'Latino | el equipo ve cuántas hay | sí, y aviso al negocio |
| Dar de baja a una persona | no: ya tiene su flujo (pasar la cita a otra) | no |

## Pantallas
1. **Antes de guardar:** «Ese día tienes 3 citas y 2 solicitudes», la lista (hora, nombre corto, servicio o personas, depósito) y tres salidas: **Resolverlas ahora** ·
   **Guardar y resolver después** · **No cerrar**. Sin reservas dentro, guarda como hoy.
2. **Resolver:** cada fila con «Proponer otra hora», «Cancelar y avisar» y «La atiendo igual»; arriba, «Cancelar todas y avisar» con confirmación y el total que vuelve.
   Las que esperan respuesta dicen «No puedo» en vez de «Cancelar». Si no queda hora que ofrecer, se dice y queda solo cancelar.
3. **Hoy:** «Tienes 5 reservas en días que cierras», hasta que no quede ninguna.
4. **La persona:** los avisos de siempre. Si solo cambió el plazo de su solicitud, un aviso con la fecha límite nueva.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Nada se cancela ni se mueve solo: guardar el cierre no toca ninguna reserva. |
| 2 | La comparación va dentro de la transacción que guarda, con los candados de citas, mesas y visitas siempre en ese orden. La pantalla manda la huella de **todas** las que contó, no solo de las que se ven; si no coincide, no guarda y devuelve la lista nueva. |
| 3 | Cancelar una confirmada usa la función de su motor y devuelve completo, por culpa del negocio. Ningún dinero se mueve desde aquí. |
| 4 | Una que espera respuesta se contesta con «No puedo»; lo retenido se suelta. No pide el permiso de Cobros, como hoy. La que espera al paciente por su seguro también tiene salida. |
| 5 | «Todas» va una por una: la que falla se queda en la lista con su motivo; las demás siguen. Repetir el toque no repite avisos ni devoluciones. |
| 6 | Sin el permiso de Cobros, las **confirmadas** con depósito no se cancelan y se dice; las demás sí. |
| 7 | Con un reclamo abierto no se propone ni se mueve nada. |
| 8 | Proponer otra hora la deja en la tarea como «esperando respuesta» hasta que la persona acepte; si la rechaza, vuelve a pedir una salida. |
| 9 | «La atiendo igual» se guarda atada a esa hora y a ese cierre: si cambia la hora, o llega otro cierre, se vuelve a preguntar. Queda en la auditoría. La persona recibe el aviso de que su reserva sigue en pie; una solicitud, el de confirmada. Con otra hora propuesta, primero se retira. |
| 10 | Al aceptar una hora (la persona o el negocio; cita, mesa o visita) se vuelve a mirar el horario: una hora que ya se cerró no se acepta y se ofrece otra. |
| 11 | La visita de un plan que se repone salta también los días de la semana que cierra, no solo los especiales; al cancelar se dice qué fecha queda. |
| 12 | Permisos: la lista y sus botones piden el de pedidos y citas. Quien solo edita la página ve el **número** y «Guardar y resolver después». Quien solo ve su agenda, solo las suyas. En un negocio delicado, sin el servicio. |
| 13 | El plazo alargado (solo citas) avisa una vez por fecha nueva, si cambió 30 minutos o más. Lo encuentra el barrido comparando con el último plazo dicho, así cubre a todo el que escribe el horario. No avisa de una solicitud que quedó fuera del horario: esa espera la salida del negocio. |

## Piezas, en serie
1. `lib/fuera-de-horario.ts`: una prueba por cada fila de las dos tablas de arriba. — Opus
2. Reglas 10 y 11: valen también sin CIT-3 y van primero en la subida. — Opus
3. Las salidas que faltan. **Mesas:** cancelar una confirmada y proponer día y hora que elige el negocio (hoy solo busca cerca de la misma hora y no guarda el día).
   **Visitas:** proponer otra hora en una confirmada, y retirar o decir «no se puede» con una propuesta abierta. **Citas:** que el negocio elija la hora también en una pendiente. — Opus
4. Migración 0614 (último plazo dicho, «La atiendo igual», plantillas), resolver una o todas y el aviso del plazo. — Opus
5. Las pantallas y la tarea de Hoy, con piezas de `packages/ui`. — Sonnet
6. Guardián «nadie escribe el horario sin mirar lo que hay dentro» (lista cerrada de escritores) y su «al revés»; `docs/ayuda/panel-horario.md`; el espejo en el Super Admin.

**Fuera de este mandato** (a la lista de encendido de su motor): Noche, Fiestas, Viajes, Inscripciones, pedidos programados, apartados y rentas.
**Costo estimado:** 2 días de trabajo y cerca del 6 % de los tokens de la semana (subió con las salidas que les faltan a mesas y visitas).
