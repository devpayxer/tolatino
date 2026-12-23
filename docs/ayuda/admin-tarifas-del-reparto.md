# Super Admin › Repartidores › Tarifas · Delivery rates

_Pantallas: Super Admin › Repartidores › Tarifas (y el 360° de un repartidor, bloque Dinero). Permiso: ver con «Planes: ver»; cambiar, anular y el mal tiempo con «Planes: aprobar»; pausar pagos con «Transacciones: aprobar». Versión: 4 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Cinco tarjetas por ciudad**: lo que gana el independiente (por entrega, por milla, por minuto y el mínimo), los extras (hora pico, zona y mal tiempo), lo que paga el cliente (cargo de delivery, millas incluidas, milla extra y cargo de servicio), envíos y Mandaos, y los límites (distancia máxima y tiempo para aceptar). Cada valor se mueve con − / +; un punto marca lo que cambió.
- **El simulador** cotiza un viaje de ejemplo con los valores que estás editando y termina en **TO'LATINO GANA** o **TO'LATINO PIERDE**. No hace su propia cuenta: llama a la misma función de la base con la que se cotiza de verdad.
- **Guardar** pide revisar los cambios y un **motivo** (de 3 a 200 letras). Queda una versión nueva de la tarifa y una línea en la auditoría; el mensaje dice «Tarifa guardada · ya la ven los repartidores».
- **Historial**: cada versión, quién la guardó, cuándo y por qué.
- **Mal tiempo**: se prende por 1 a 24 horas, con motivo; se apaga igual.
- **Quién paga el viaje del independiente** (el cliente, el negocio, o el negocio hasta un monto) ya se puede elegir, pero se aplica cuando los pedidos de comida y del mercado los lleven repartidores independientes. Hoy no se cobra ni se resta nada.
- **Pausar o reanudar pagos** de un repartidor (Repartidor 360° › Dinero), con motivo.

## Qué pasa en cada caso
- **Una tarifa nueva no mueve lo ya cotizado**: las cotizaciones hechas se quedan como se ofrecieron; la siguiente usa la nueva.
- **Dos personas cambian a la vez**: la segunda ve «volver a abrirla» y no pisa lo de la primera.
- **Tarifa programada**: entra a su hora; se puede anular antes con motivo. Los cambios nuevos empiezan cuando entra.
- **Hora pico que cruza la medianoche** (por ejemplo 10 pm a 2 am): se guarda en dos ventanas y se muestra como una.
- **Ciudad que no está abierta** (`soon` u `off`): se ve, no se edita. En `beta` sí se edita.
- **Tu propia cuenta** de repartidor, o una que se juntó con la tuya: no la pausas; lo decide otra persona del equipo.

## Cancelar, buscar, «Cobrar ahora» y lo que no se manda
- **Dos tarjetas más en Tarifas.** «Cancelar, buscar y el precio que se muestra»: el cargo por cancelar con el repartidor en camino, los minutos de búsqueda y cuánto dura el precio que se le mostró a la persona. «Cobrar ahora»: el cargo fijo, el umbral, el cargo después del umbral, el mínimo para cobrar y las veces al día. Se cambian como el resto (− / +, «Revisar y guardar», motivo, «Guardar»): cada cambio es una tarifa nueva con su límite, su motivo y su auditoría. Los montos de «Cobrar ahora» piden además «Transacciones: aprobar».
- **Lo que no se manda** (pestaña junto a Tarifas, «Repartidores › Lo que no se manda»): la lista que quien pide un Envío o un Mandao tiene que aceptar y lo más que puede declarar de valor. Un cambio es una versión nueva con su motivo; no se edita ni se borra una anterior. Quien pida después acepta la lista nueva. El valor declarado puede bajar, nunca pasar de $100 (el techo que fijó el abogado). Se mira con «Planes: ver»; se cambia con «Planes: aprobar» y un rol de todas las ciudades.

## Qué pasa si… (lo nuevo)
- **Dos personas cambian la lista a la vez:** la segunda ve «Alguien cambió esta lista» y la abre de nuevo; nada se pisa.
- **Subes el valor declarado de $100:** no se guarda; la base lo impone igual.
- **Bajas el valor a $50 y alguien declara $60:** no pasa; el aviso le dice «hasta $50».
- **Hay Mandaos de «cada semana»:** con la lista nueva terminan en su próxima vuelta (la persona recibe el aviso y lo pide otra vez aceptando la lista nueva). Lo que ya se pidió no cambia.
- **«Cobrar ahora» daría pérdida** (decisión BJ): no se guarda. Cada pago al momento le cuesta a To'Latino lo mismo que cuenta Costos › Connect: el cargo por pago (Configuración › Dinero, «Costo de Connect · por pago al banco», 25 ¢ de fábrica) más el porcentaje de Stripe («Costo de Connect · pago al momento», 1.5 %) con un mínimo de $0.50. El cargo fijo tiene que cubrir ese costo en el umbral (con $50: 25 ¢ + 75 ¢ = al menos $1) y el cargo después del umbral, ese costo desde el primer centavo encima (con $50: al menos 2 %). El mensaje dice el mínimo de cada uno; la base lo exige igual. Si el mínimo no cabe en la tarifa, cambia el umbral o pon «Veces al día» en 0 (sin «Cobrar ahora» no hay costo). De fábrica: $1 hasta $50 y 2 % encima. Si alguien quiere subir uno de esos costos en Configuración y alguna tarifa vigente o programada quedaría con pérdida, no se guarda: el mensaje dice qué ciudades subir primero (todas las que quedarían con pérdida) y con cuánto. Tampoco se anula una tarifa programada si al anularla vuelve a mandar otra programada para la misma hora que daría pérdida (pasa, por ejemplo, con una tarifa que subió el sistema al piso: la copia tapa a la original): el mensaje dice el mínimo; deja esa tarifa o programa antes una nueva para esa hora.

## Horas pico, zonas, programar y apagar el mal tiempo (W4)
- **Ventanas de hora pico**: en la fila «Hora pico» toca **Ventanas**: eliges los días, escribes desde y hasta en 24 h (17:00) y puedes agregar o quitar ventanas (hasta 20). Una que cruza la medianoche se guarda partida y se ve unida.
- **Zonas con su propio extra**: en «Zona» toca **Zonas**: nombre, extra en dólares y el contorno como líneas «lat, lng» (3 puntos o más; hasta 8 zonas). No hay mapa todavía.
- **Programar**: al revisar, «Programarla» pide fecha y hora **de la ciudad** (2026-12-20 14:30). No puede ser pasada ni a más de 90 días; la base lo juzga con su propio reloj, no con el de tu equipo. «Desde ahora» la aplica al guardar.
- **Apagar el mal tiempo** siempre se puede, aunque la ciudad no esté abierta (prenderlo sí exige ciudad abierta). Apagarlo cuando ya está apagado no escribe nada.
- **Lo que se rechaza con su mensaje**: más de 20 ventanas, más de 8 zonas o más de 200 puntos por zona (no se recorta en silencio); una zona que se cruza a sí misma («Una zona no es válida»); una fecha que no existe o se repite en el cambio de horario (02:30 del salto de primavera, 01:30 del cambio de otoño).

## Preguntas frecuentes
- **¿Por qué no cambió una oferta que ya estaba en camino?** Porque se paga como se ofreció.
- **¿Puedo simular sin guardar?** Sí; el simulador no cambia nada.

## English

### What it does
- **Five cards per city**: what the independent earns (per delivery, per mile, per minute and the minimum), extras (peak hours, zone and bad weather), what the customer pays (delivery fee, included miles, extra mile and service fee), shipments and Mandaos, and limits (maximum distance and time to accept). Each value moves with − / +; a dot marks what changed.
- **The simulator** quotes a sample trip with the values you are editing and ends in **TO'LATINO WINS** or **TO'LATINO LOSES**. It does no math of its own: it calls the same database function that quotes for real.
- **Saving** asks you to review the changes and give a **reason** (3 to 200 characters). A new version of the rate is stored, with an audit entry; the message says "Rate saved · drivers see it now".
- **History**: every version, who saved it, when and why.
- **Bad weather**: on for 1 to 24 hours, with a reason; off the same way.
- **Who pays for the independent's trip** (the customer, the business, or the business up to an amount) can already be chosen, but it applies once food and market orders are carried by independent drivers. Today nothing is charged or deducted.
- **Pause or resume payouts** for a driver (Driver 360° › Money), with a reason.

### What happens in each case
- **A new rate does not move earlier quotes**: quotes already made stay as offered; the next one uses the new rate.
- **Two people change it at once**: the second is asked to reopen it and does not overwrite the first.
- **Scheduled rate**: starts at its time; it can be canceled before with a reason. New changes start when it does.
- **Peak hour crossing midnight** (say 10 pm to 2 am): stored as two windows and shown as one.
- **A city that is not open** (`soon` or `off`): visible, not editable. `beta` is editable.
- **Your own** driver account, or one merged with yours: you cannot pause it; another team member decides.

### Cancelling, searching, “Cash out now” and what is not sent
- **Two more cards in Rates.** “Cancel, search and the price shown”: the fee for cancelling with the driver on the way, the search minutes and how long the price shown to the person lasts. “Cash out now”: the flat fee, the threshold, the fee after the threshold, the minimum to cash out and the times per day. They change like the rest (− / +, “Review and save”, reason, “Save”): every change is a new rate with its limit, reason and audit trail. The “Cash out now” amounts also need “Transactions: approve”.
- **What is not sent** (a tab next to Rates, “Drivers › What is not sent”): the list that whoever requests a Delivery or an Errand must accept, and the most they can declare as value. A change is a new version with its reason; an earlier one is never edited or deleted. Whoever requests next accepts the new list. The declared value can go down, never above $100 (the ceiling the lawyer set). View with “Plans: view”; change with “Plans: approve” and a role for all cities.

### What happens if… (new)
- **Two people change the list at once:** the second sees “Someone changed this list” and opens it again; nothing is overwritten.
- **You raise the declared value above $100:** it is not saved; the database enforces it too.
- **You lower the value to $50 and someone declares $60:** it does not go through; the message says “up to $50”.
- **There are “every week” errands:** with the new list they end at their next run (the person gets a notice and requests it again, accepting the new list). What was already requested does not change.
- **“Cash out now” would lose money** (decision BJ): it is not saved. Each instant payout costs To'Latino what Costs › Connect counts: the per-payout fee (Settings › Money, “Connect cost · per bank payout”, 25¢ by default) plus Stripe's percentage (“Connect cost · instant payout”, 1.5%) with a $0.50 minimum. The flat fee must cover that cost at the threshold (with $50: 25¢ + 75¢ = at least $1) and the fee past the threshold must cover it from the first cent above (with $50: at least 2%). The message says the minimum for each; the database enforces it too. If the minimum does not fit in the rate, change the threshold or set “Times per day” to 0 (no “Cash out now”, no cost). By default: $1 up to $50 and 2% above it. If someone tries to raise one of those costs in Settings and a current or scheduled rate would lose money, it is not saved: the message says which cities to raise first (all that would lose money) and by how much. A scheduled rate is not canceled either if canceling it brings back another rate scheduled for the same time that would lose money (this happens, for example, with a rate the system raised to the floor: the copy covers the original): the message says the minimum; keep that rate or first schedule a new one for that time.

### FAQ
- **Why did an offer already on its way not change?** It is paid as it was offered.
- **Can I simulate without saving?** Yes; the simulator changes nothing.

### Peak windows, zones, scheduling and turning bad weather off (W4)
- **Peak windows**: tap **Windows** on the Peak row: pick days, type from/to in 24 h, add or remove windows (up to 20). A window crossing midnight is stored split and shown joined.
- **Zones with their own extra**: tap **Zones**: name, extra in dollars and the outline as "lat, lng" lines (3 points or more; up to 8 zones). There is no map yet.
- **Schedule**: when reviewing, "Schedule it" asks for the city's local date and time (2026-12-20 14:30). Not in the past, not beyond 90 days; the database judges it with its own clock.
- **Rejected with a message**: more than 20 windows, 8 zones or 200 points per zone (nothing is silently trimmed); a self-crossing zone ("A zone is not valid"); a time that does not exist or repeats at the daylight-saving change.
- **Turning bad weather off** is always possible, even if the city is not open (turning it on still needs an open city).

