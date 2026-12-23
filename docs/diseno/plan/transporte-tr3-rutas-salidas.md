# TR-3 · Rutas con salidas (23 dic, decisión GN)

Sale de `transporte-completa.md`, secciones 1 (S6), 3, 5, 6 y 7. Las diez decisiones no cambian. Se apoya en el motor de salidas de hoy (`lib/transporte.ts`, `lib/viajes.ts`, `lib/viajes-cambios.ts`,
`lib/viajes-salidas.ts`) y en el horario especial del negocio (`negocio_dia_cerrado`). **Transporte sigue apagada.**

## Con quién se comparó (BU)
Por buscador: desde aquí esas páginas no abren enteras. Es referencia, no fundamento.
- **FlixBus:** se cancela todo o solo una parte del viaje hasta 15 minutos antes, y vuelve como vale ([ayuda](https://support.flixbus.com/global/en/changing-or-cancelling-a-booking)); se quita o se corrige a un pasajero desde la reserva
  ([mi reserva](https://flixbus.com/service/change-cancel-a-booking)). Se toma: cancelar una parte y corregir el nombre desde el teléfono. **No se toma el vale:** aquí vuelve el dinero.
- **Greyhound:** se cambia o se cancela hasta 15 minutos antes, y los extras vuelven enteros ([cancelar](https://www.greyhound.com/manage-my-booking/cancellation-policy), [cambios](https://www.greyhound.com/help-and-info/travel-dilemmas/ticket-refunds-exchanges)).
  Se toma: cambiar de salida sin llamar.
- **Pases, OurBus y Amtrak:** al cancelar un viaje a tiempo, el uso vuelve al pase ([OurBus](https://www.ourbus.com/cancellationpolicy)); diez viajes con fecha de vencimiento, y cada uno se confirma antes
  ([Amtrak](https://www.amtrak.com/rider/about-multi-ride-passes)). Se toma: el pase aparta asiento en cada viaje y el uso vuelve.
- **Sin comprobar:** cómo cobran cancelar solo la vuelta, y los pases de Peter Pan y Trailways.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Cada ruta dice qué días sale. Si el negocio no los marca, los días en que abre. Un feriado, unas vacaciones o un cierre temporal no venden. Lo dice **una** función de la base, y la leen la ficha, la búsqueda, el panel y la reserva |
| 2 | Cerrar un día no borra lo ya vendido: la salida sigue en el panel con sus pasajeros, no vende más, y el negocio ve que tiene que decidir |
| 3 | Paradas: hasta 6 por ruta, con su lugar y sus minutos desde la salida. El cliente elige dónde sube; el chofer ve la lista por parada. El precio es el mismo |
| 4 | Cupo mínimo: el negocio pone cuántos y con cuántas horas decide, y se dice antes de reservar. Hasta entonces se retiene y no se cobra. Al llegar al mínimo, o si el negocio dice «Sale igual», se confirman. Si no, a la hora dicha se cancela sola y vuelve todo |
| 5 | Decidir el mínimo mientras entra una reserva: gana uno, y nadie queda retenido en una salida cancelada |
| 6 | Ida y vuelta: dos viajes unidos, cada uno con su retención y su política. Se apartan los dos o ninguno. Cancelar la vuelta no toca la ida. Con Free cuentan como una reserva |
| 7 | Cambiar de salida: a otra de la misma ruta, sin costo hasta 24 horas antes, sin esperar al negocio. El asiento viejo se suelta solo cuando el nuevo quedó tomado. No sirve para escapar de la política: el plazo que cuenta es el de la primera salida o el de la nueva, el que venza antes |
| 8 | Cancelar una parte de los asientos: la misma política, solo sobre esa parte, y siempre queda al menos un adulto. El dinero lo calcula el servidor y se devuelve una vez |
| 9 | Quién viaja: un nombre, que se cambia gratis hasta que sale. Lo ven el negocio y el chofer, y se borra con lo demás |
| 10 | Recordatorio el día antes y 2 horas antes, a la hora de la ciudad de donde sale, una vez cada uno, solo si sigue confirmado |
| 11 | Pase: varios viajes pagados por adelantado, con vencimiento escrito antes de pagar. Cada viaje aparta su asiento y gasta un uso; cancelado a tiempo, o si falla el negocio, el uso vuelve. Un uso no se gasta dos veces desde dos teléfonos. **Sin regla de su estado no se vende** (DL-1) |
| 12 | Silla de ruedas o animal de servicio: se dice al reservar y no cuesta más. Un menor no viaja solo. Si la opera otra empresa, su nombre sale antes de pagar |
| 13 | «Pedir otra vez» en un viaje terminado abre la reserva con la misma ruta y las mismas personas, al precio de hoy |
| 14 | Super Admin: las salidas de hoy y mañana con riesgo (sin mínimo, sin chofer, atrasadas, o en un día que el negocio cerró) |

## Piezas, en serie
1. **Días, feriados y paradas:** 0880; una función para saber si sale ese día. Reglas 1 a 3.
2. **Mínimo y recordatorio:** 0881. Reglas 4, 5 y 10. Dinero: guardián y «al revés».
3. **Ida y vuelta, cambiar y cancelar parte, quién viaja:** 0882. Reglas 6 a 9 y 12. Dinero: guardián y «al revés».
4. **Pases:** 0883, apagados hasta que su estado tenga regla. Regla 11. Dinero: guardián y «al revés».
5. **Pedir otra vez, Super Admin, ayuda ES/EN y capturas.** Reglas 13 y 14.

Un negocio con paradas en dos ciudades se encuentra desde las dos: se ve en la pieza 1 si cabe en el filtro de la categoría; si no, queda anotado para TR-11.
Costo del plan: 8 a 9 horas y 19 % de los tokens de una semana.
