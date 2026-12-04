# Super Admin › Repartidores › Tarifas · Delivery rates

_Pantallas: Super Admin › Repartidores › Tarifas (y el 360° de un repartidor, bloque Dinero). Permiso: ver con «Planes: ver»; cambiar, anular y el mal tiempo con «Planes: aprobar»; pausar pagos con «Transacciones: aprobar». Versión: 4 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cinco tarjetas por ciudad**: lo que cobra el viaje, el tiempo, la hora pico y la zona, el mal tiempo, el cargo del cliente y lo que gana el repartidor. Cada valor se mueve con − / +; un punto marca lo que cambió.
- **El simulador** cotiza un viaje de ejemplo con los valores que estás editando y termina en **TO'LATINO GANA** o **TO'LATINO PIERDE**. No hace su propia cuenta: llama a la misma función de la base con la que se cotiza de verdad.
- **Guardar** pide revisar los cambios y un **motivo** (de 3 a 200 letras). Queda una versión nueva de la tarifa y una línea en la auditoría; el mensaje dice «Tarifa guardada · ya la ven los repartidores».
- **Historial**: cada versión, quién la guardó, cuándo y por qué.
- **Mal tiempo**: se prende por 1 a 24 horas, con motivo; se apaga igual.
- **Pausar o reanudar pagos** de un repartidor (Repartidor 360° › Dinero), con motivo.

## Qué pasa en cada caso
- **Una tarifa nueva no mueve lo ya cotizado**: las cotizaciones hechas se quedan como se ofrecieron; la siguiente usa la nueva.
- **Dos personas cambian a la vez**: la segunda ve «volver a abrirla» y no pisa lo de la primera.
- **Tarifa programada**: entra a su hora; se puede anular antes con motivo. Los cambios nuevos empiezan cuando entra.
- **Hora pico que cruza la medianoche** (por ejemplo 10 pm a 2 am): se guarda en dos ventanas y se muestra como una.
- **Ciudad que no está abierta** (`soon` u `off`): se ve, no se edita. En `beta` sí se edita.
- **Tu propia cuenta** de repartidor, o una que se juntó con la tuya: no la pausas; lo decide otra persona del equipo.

## Preguntas frecuentes
- **¿Por qué no cambió una oferta que ya estaba en camino?** Porque se paga como se ofreció.
- **¿Puedo simular sin guardar?** Sí; el simulador no cambia nada.

## English

### What it does
- **Five cards per city**: trip price, time, peak hour and zone, bad weather, the customer's fee and what the driver earns. Each value moves with − / +; a dot marks what changed.
- **The simulator** quotes a sample trip with the values you are editing and ends in **TO'LATINO WINS** or **TO'LATINO LOSES**. It does no math of its own: it calls the same database function that quotes for real.
- **Saving** asks you to review the changes and give a **reason** (3 to 200 characters). A new version of the rate is stored, with an audit entry; the message says "Rate saved · drivers already see it".
- **History**: every version, who saved it, when and why.
- **Bad weather**: on for 1 to 24 hours, with a reason; off the same way.
- **Pause or resume payouts** for a driver (Driver 360° › Money), with a reason.

### What happens in each case
- **A new rate does not move earlier quotes**: quotes already made stay as offered; the next one uses the new rate.
- **Two people change it at once**: the second is asked to reopen it and does not overwrite the first.
- **Scheduled rate**: starts at its time; it can be canceled before with a reason. New changes start when it does.
- **Peak hour crossing midnight** (say 10 pm to 2 am): stored as two windows and shown as one.
- **A city that is not open** (`soon` or `off`): visible, not editable. `beta` is editable.
- **Your own** driver account, or one merged with yours: you cannot pause it; another team member decides.

### FAQ
- **Why did an offer already on its way not change?** It is paid as it was offered.
- **Can I simulate without saving?** Yes; the simulator changes nothing.
