# CIT-3 · Cerrar un día (o cambiar el horario) con citas dentro

Estado: plan, 24 dic. Se construye cuando el plazo del negocio (0596–0598) y las salidas de citas estén en la misma rama. Migraciones: 0612 en adelante.

## Qué pasa hoy
Marcar un feriado, poner vacaciones, un día distinto, la temporada, el horario de la semana o «Cerrar por hoy» guarda y dice «Listo». Quien ya tenía cita, mesa o
visita ese día no se entera, y el negocio tampoco sabe que las tiene.

## Con quién se comparó (BU)
- **Fresha**: el día cerrado bloquea las reservas nuevas; las que ya existen se quedan hasta que alguien las mueve a mano (su centro de ayuda, leído por el
  resumen de la búsqueda: la página no abre desde aquí). Se toma: nada se cancela solo. No se encontró que liste antes de guardar.
- **Booksy**: deja poner días libres y cambiar el horario; su ayuda pública no dice qué pasa con las citas que ya existían.
- Lo que pide el mandato (la lista antes de guardar, resolver una o todas y la tarea que queda) va más allá de lo que se pudo comprobar en las dos.

## Cómo se decide qué quedó dentro
Una reserva **quedó fuera del horario** si sigue viva (pendiente, con otra hora propuesta o confirmada), es futura, no ha empezado y su hora de inicio cae en un
rato en que el negocio está cerrado. Se **calcula**, no se guarda: `lib/fuera-de-horario.ts`, con `lib/dias-especiales.ts`, el horario de la semana (y el de su
módulo, si lo tiene) y los cierres de reservaciones. Así da igual por dónde se cerró: panel, equipo, El Compa, feriado o el equipo de To'Latino.
- `chocan(c, negocio, cambio?)`: con `cambio`, la vista previa (como quedaría si se guarda); sin él, la tarea de Hoy. Una sola consulta por negocio, con tope y «y N más».
- La vista previa cuenta solo lo que ese cambio **agrega**: lo que ya estaba fuera no se vuelve a preguntar.

## Pantallas
1. **Antes de guardar** (feriado, vacaciones, día distinto, temporada, semana, «Cerrar por hoy», y los cierres de reservaciones): «Ese día tienes 3 citas y 2 solicitudes», la lista (hora,
   nombre corto, servicio o personas, y el depósito si lo hay) y tres salidas: **Resolverlas ahora** · **Guardar y resolver después** · **No cerrar**. Sin reservas dentro, guarda como hoy.
2. **Resolver**: cada fila con «Proponer otra hora», «Cancelar y avisar» y «La atiendo igual»; arriba, «Cancelar todas y avisar» con confirmación y el total que vuelve.
   Proponer otra hora es una por una: la hora la elige el negocio.
3. **Hoy**: «Tienes 5 reservas en días que cierras», hasta que no quede ninguna.
4. **La persona**: los avisos de siempre (otra hora propuesta, cancelada por el negocio con lo que vuelve). Si solo cambió el plazo de su solicitud, un aviso con la fecha límite nueva.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Nada se cancela ni se mueve solo: guardar el cierre no toca ninguna reserva. |
| 2 | El servidor compara: si al guardar hay reservas que la pantalla no mostró (entró una en ese momento), no guarda y devuelve la lista nueva. |
| 3 | Cancelar usa la función de cada motor (`cancelarCitaNegocio`, `cancelarVisita` y la de mesas) y devuelve completo, por culpa del negocio. Ningún dinero se mueve desde aquí. |
| 4 | Una solicitud pendiente se contesta con el «no se puede» de su motor, no como cancelación; lo retenido se suelta. |
| 5 | «Todas» va una por una: la que falla se queda en la lista con su motivo; las demás siguen. Repetir el toque no repite avisos ni devoluciones. |
| 6 | Sin el permiso de Cobros, las que tienen depósito no se cancelan y se dice; las demás sí. |
| 7 | Con un reclamo abierto («No me atendieron») no se propone ni se mueve nada. |
| 8 | Proponer otra hora no libera la tarea hasta que la persona acepte, o si la rechaza sigue ahí. |
| 9 | «La atiendo igual» la saca de la tarea y queda en la auditoría; si la reserva cambia de hora, se vuelve a calcular. |
| 10 | El plazo alargado avisa una vez por fecha nueva, solo si cambió 30 minutos o más, y con el aviso neutro del negocio delicado. |
| 11 | Quien solo ve su agenda no ve nombres de citas ajenas en la lista. |
| 12 | Quitar el cierre vacía la tarea sin avisar a nadie. |

## Piezas, en serie
1. `lib/fuera-de-horario.ts` (leer y comparar) y su prueba. — Opus
2. Mesas: el negocio hoy no puede cancelar una confirmada ni proponerle hora (`rsvPaso` solo lo hace con pendientes): se agregan las dos salidas, con las reglas de citas. — Opus
3. Resolver una y resolver todas, y el aviso del plazo alargado (migración: plantilla y marca de avisado). — Opus
4. Las pantallas y la tarea de Hoy, con piezas de `packages/ui`. — Sonnet
5. Guardián «ningún cierre se guarda sin mirar lo que hay dentro» y su «al revés»; `docs/ayuda/panel-horario.md`; el espejo en el Super Admin (ficha del negocio: cuántas tiene sin resolver).

**Fuera de este mandato** (a la lista de encendido de su motor): Noche, Fiestas, Viajes, Inscripciones, pedidos programados, apartados y rentas.
**Costo estimado:** 1 a 1,5 días de trabajo y cerca del 4 % de los tokens de la semana.
