# Pedir cita en un taller o un servicio del hogar · Booking for auto shops and home services

_Pantallas: la ficha › **Servicios** (hoja del servicio, **Tu vehículo**, **Tu casa**) y el Booking (`/n/{negocio}/visita`: APP-NEG-AUTO-BOOKING y
APP-NEG-HOGAR-BOOKING). Versión: 24 dic 2026. Audiencia: vecino. Tema: citas._

## Qué hace
- **Tu vehículo (Auto):** marca, modelo, año, millaje y tipo (carro, SUV o pickup, van, moto, camión o diésel). Se guarda
  en tu cuenta y la ficha te dice al momento si ese taller **trabaja con tu vehículo** («Trabajan con tu CR-V» o «Este
  taller no trabaja con Honda»). El lavado sale con el precio de tu tamaño.
- **Tu casa (Hogar):** una de tus direcciones (Mi cuenta › Direcciones) con el tipo de casa, si eres dueño o inquilino,
  cuartos, baños, año (aviso de plomo en casas de antes de 1978), mascotas, calefacción, calentador y cómo entrar. La ficha
  te dice si **llegan hasta tu casa** (millas) y si trabajan con inquilinos.
- **La hoja del servicio:** precio, qué incluye y qué no, tu vehículo o tu casa, las opciones, «¿esperas o lo dejas?»,
  extras y el depósito si el negocio lo pide. Si el servicio se cobra **por llanta**, **por sensor** o **por eje**, también te pregunta cuántas (ver **La cantidad**). La grúa y las emergencias tienen su propio pedido (ver `emergencia-24-7.md`) y los planes
  se empiezan desde su hoja (ver `planes-del-hogar.md`); «solo sin cita» te lleva a Cómo llegar.
- **El Booking (3 pasos):**
  - Auto: **Tu carro** (luces encendidas, qué le pasa, fotos) → **Día y hora** → **Revisa y envía** (cómo se cobra:
    hoy el depósito o nada, antes de tocar el carro el estimado, al recogerlo lo final; «Guárdame las piezas viejas»).
  - Hogar: **Tu casa** (¿dónde es?, qué pasa, fotos) → **Franja de llegada** de 2 horas y si vas a estar en casa o cómo
    entrar → **Revisa y envía** (si alquilas, «Tengo el permiso de mi landlord» es obligatorio).
  - Es una solicitud: el negocio confirma (o confirma al instante si lo tiene encendido). El depósito se retiene al
    enviar y se cobra cuando el negocio confirma (se descuenta del total); si no confirman, se libera.

- **La cantidad:** en un servicio por llanta, por sensor o por eje sale **¿CUÁNTAS LLANTAS?** (o **¿CUÁNTOS SENSORES?**, o **¿CUÁNTOS EJES?**) con un selector de uno en uno
  (**Uno menos** y **Uno más**). Parte de 4 en llantas y sensores y de 1 en ejes; el tope es 6 llantas, 6 sensores o 3 ejes. Debajo ves la cuenta, por
  ejemplo «4 × $25 = $100». El total es (precio + opciones) × cantidad; los extras se suman una sola vez. El depósito, si lo hay, se calcula sobre ese
  total. La visita sin cargo de una garantía tiene su propia pantalla: lo que cubre ya está puesto y solo eliges cuándo (ver `ayuda-con-la-visita.md`). La cantidad queda en la cita: en **Revisa y envía**
  («CANTIDAD»), en la cita que ves después («4 llantas»), en el panel del negocio y en los registros de To'Latino.
- **¿Cuánto mide? (Hogar, por medida):** si el servicio se cobra por pie², por cuarto o por salida de aire, escribes la medida y ves la cuenta. Si el negocio tiene un mínimo y tu
  medida da menos, pagas el mínimo y la cuenta lo dice. Si no la sabes, toca **No sé la medida**: reservas con el mínimo y el negocio mide y te manda el precio antes de seguir.
- **¿Cuántas horas? (Hogar, por hora):** eliges las horas con **Uno menos** y **Uno más**, desde el mínimo del negocio hasta 10. Ves la cuenta y tu visita aparta ese tiempo.
- En los dos es un estimado: lo final se aprueba en tu casa.
- **Con una cotización:** el total es lo que te cotizaron, no el precio publicado. Un solo precio es el total; un rango se ve como rango. El depósito se calcula sobre eso y nunca lo pasa.
- **«Desde» y «Se cotiza» (Auto):** no son un total. Tu cita dice «Desde» o el rango, y el taller te manda el precio para que lo apruebes antes de terminar.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Sin sesión | Puedes ver servicios y horas; para guardar tu vehículo o casa y enviar, entras. |
| El taller no trabaja con tu vehículo | La hoja lo dice y no deja seguir. |
| Tu casa queda fuera de su zona | «Tu casa queda a X mi: llegan hasta Y mi»; no deja seguir. |
| Tu casa no quedó ubicada en el mapa | «No pudimos ubicar tu casa. Revisa la dirección; si está bien, *el negocio* te confirma si llega». Tu visita sale como solicitud aunque ese negocio confirme al instante, y el depósito se retiene sin cobrarse hasta que acepte. Si la calle no se encuentra vale el centro de tu código postal: esto solo sale cuando tampoco lo reconocemos. |
| El negocio (Hogar) todavía no puso su ubicación | «*El negocio* te confirma si llega a tu casa». Tu visita sale como solicitud aunque ese negocio confirme al instante, y el depósito se retiene sin cobrarse hasta que acepte. |
| Eres inquilino y el negocio solo trabaja con dueños | No deja seguir. |
| Eliges «No: dejo cómo entrar» y no escribes cómo | No se envía: escribe cómo entrar, o elige «Sí, estaré en casa». |
| Alguien tomó la hora mientras enviabas | «Esa hora ya no está libre»: vuelves a elegir. |
| Tarjeta rechazada | No se crea la cita ni se cobra nada. |
| Aún no tienes tarjeta y piden depósito | La fila dice «Agregar tarjeta» y el botón de abajo dice **Agregar tarjeta** (no queda apagado): te abre la hoja para agregarla. Con tarjetas guardadas dice **Elegir tarjeta**. Al elegirla vuelve a su rótulo de siempre. |
| Revisas y envías con depósito (el negocio confirma a mano) | En la barra de abajo el rótulo dice **HOY SE RETIENE**: el depósito se aparta de tu tarjeta al enviar y se cobra cuando el negocio confirma. Si confirma al instante, dice **HOY PAGAS**. |
| La ley del estado pone un máximo al depósito de un trabajo de Hogar | Solo se retiene hasta ese máximo; ves el monto antes de reservar. |
| Ya tienes 4 citas esperando respuesta en el mismo negocio, o 6 en total | No se puede pedir otra: espera a que te contesten, cancela una o llama al negocio. Las que ya vencieron no cuentan. |
| Ya tienes 8 citas por delante en el mismo negocio, o 12 en total | Cancela una que no necesites o llama al negocio para pedir más. Las que llevan depósito no cuentan. |
| Enviaste 8 solicitudes al mismo negocio en 24 horas, o 15 en total | Vuelve a intentarlo más tarde o llama al negocio. Cuentan también las que cancelaste. |
| Ya usaste tu parte de las solicitudes en línea del mes de ese negocio | Para pedir otra, llama al negocio. |
| Reservas la visita sin cargo de una garantía | No cuenta para esos límites. |
| Quieres más del tope de la cantidad | El selector se detiene en el tope (6 llantas, 6 sensores o 3 ejes). |
| Tu medida pasa del tope (20,000 pie², 20 cuartos o 60 salidas) o el total pasa de $20,000 | No se reserva así: pide un presupuesto. |
| El negocio tiene las cotizaciones en pausa y el servicio «Se cotiza» | No se reserva en línea: el botón es para llamar. Si ya tienes su respuesta y sigue vigente, sí reservas con ella. |
| El negocio cambió el precio mientras reservabas | No se envía ni se retiene nada: «El precio cambió», y ves el nuevo. |
| Tu depósito es mayor que lo que apruebas al final | Lo que sobre vuelve a tu tarjeta al cerrar la cita (ver `tu-cita.md`). |

## Preguntas frecuentes
**¿Me cobran el precio completo al reservar?** No: hoy solo el depósito (si lo pide); lo demás al terminar.
**¿Quién ve mi dirección?** Solo el negocio de tu visita, y solo mientras está confirmada. Antes de confirmar ve la zona y las millas; cuando la visita
termina o se cancela, ya no la ve.
**¿Y lo que escribí para entrar?** Lo ve ese negocio con la visita confirmada, y solo si elegiste que no vas a estar. Se borra de la cita unos 30 días
después de que termina.
**¿Puedo tener varios carros o casas?** Sí, hasta 10; eliges cuál usar en la hoja.
**¿Cuántas llantas puedo pedir?** Hasta 6 (sensores, hasta 6; ejes, hasta 3).

## Ajustes del equipo
<!-- solo-equipo -->
La cantidad también sale en las Transacciones del Super Admin.

## English

### What it does
- **Your vehicle (Auto):** make, model, year, mileage and type (car, SUV or pickup, van, motorcycle, truck or diesel). It is saved in your account and the
  listing tells you right away whether that shop **works on your vehicle** («They work on your CR-V» or «This shop does not work on Honda»). The car wash shows
  the price for your size.
- **Your home (Home):** one of your addresses (My account › Addresses) with the type of home, whether you are an owner or a renter, rooms, bathrooms, year
  (lead warning for homes built before 1978), pets, heating, water heater and how to get in. The listing tells you whether they **reach your home** (miles)
  and whether they work with renters.
- **The service sheet:** price, what is included and what is not, your vehicle or your home, the options, «Wait or drop off?», extras and the deposit if the
  business asks for one. If the service is charged **per tire**, **per sensor** or **per axle**, it also asks how many (see **The quantity**). Towing and emergencies have their own request (see `emergencia-24-7.md`) and plans are started from their sheet (see
  `planes-del-hogar.md`); «Walk-in only» takes you to Directions.
- **The Booking (3 steps):**
  - Auto: **Your car** (warning lights on, what is wrong, photos) → **Day and time** → **Review and send** (how it is charged: today the deposit or nothing,
    the estimate before touching the car, the final amount at pickup; «Keep my old parts»).
  - Home: **Your home** (where is it?, what is happening, photos) → **Arrival window** of 2 hours and whether you will be home or how to get in → **Review and
    send** (if you rent, «I have my landlord's permission» is required).
  - It is a request: the business confirms (or confirms instantly if it has that on). The deposit is held when you send and charged when the business confirms
    (it is deducted from the total); if they do not confirm, it is released.

- **The quantity:** on a per-tire, per-sensor or per-axle service, **HOW MANY TIRES?** (or **HOW MANY SENSORS?**, or **HOW MANY AXLES?**) shows with a one-by-one selector (**One less**
  and **One more**). It starts at 4 for tires and sensors and at 1 for axles; the limit is 6 tires, 6 sensors or 3 axles. Below it you see the math, for
  example «4 × $25 = $100». The total is (price + options) × quantity; extras are added once. The deposit, if there is one, is worked out on that total.
  The free visit of a warranty has its own screen: what it covers is already set and you only pick when (see `ayuda-con-la-visita.md`). The quantity stays on the appointment: in **Review and
  send** («QUANTITY»), in the appointment you see afterwards («4 tires»), in the business dashboard and in To'Latino's records.
- **How big is it? (Home, by size):** if the service is charged per square foot, per room or per air vent, you type the size and see the math. If the business has a minimum and your size
  comes to less, you pay the minimum and the math says so. If you do not know it, tap **I don't know**: you book with the minimum, and the business measures and sends you the price before going on.
- **How many hours? (Home, by the hour):** you choose the hours with **One less** and **One more**, from the business's minimum up to 10. You see the math and your visit holds that time.
- Both are an estimate: you approve the final price at home.
- **With a quote:** the total is what you were quoted, not the posted price. A single price is the total; a range shows as a range. The deposit is worked out on that and never goes over it.
- **«From» and «Quoted» (Auto):** they are not a total. Your booking says «From» or the range, and the shop sends you the price to approve before finishing.

### What happens in each case
| Case | What happens |
|---|---|
| No session | You can see services and times; to save your vehicle or home and to send, you sign in. |
| The shop does not work on your vehicle | The sheet says so and does not let you continue. |
| Your home is outside their area | «Your home is X mi away: they reach up to Y mi»; it does not let you continue. |
| Your home was not located on the map | «We could not locate your home. Check the address; if it is right, *the business* will confirm if they reach you». Your visit goes out as a request even if that business confirms instantly, and the deposit is held, not charged, until they accept. If the street is not found, the center of your ZIP code counts: this only shows when we do not recognize the ZIP code either. |
| The business (Home) has not set its location yet | «*The business* will confirm if they reach your home». Your visit goes out as a request even if that business confirms instantly, and the deposit is held, not charged, until they accept. |
| You are a renter and the business only works with owners | It does not let you continue. |
| You choose «No: I leave access instructions» and do not write how | It is not sent: write how to get in, or choose «Yes, I will be home». |
| Someone took the time while you were sending | «That time is no longer free»: you choose again. |
| Card declined | The appointment is not created and nothing is charged. |
| You have no card yet and a deposit is asked | The row says «Add a card» and the button below says **Add card** (it is not greyed out): it opens the sheet to add one. With saved cards it says **Choose card**. Once chosen it goes back to its usual label. |
| You review and send with a deposit (the business confirms by hand) | The bottom bar says **HELD TODAY**: the deposit is held on your card when you send and charged when the business confirms. If it confirms instantly, it says **TODAY YOU PAY**. |
| State law caps the deposit on a home job | Only up to that maximum is held; you see the amount before booking. |
| You already have 4 bookings waiting for a reply from the same business, or 6 in total | You can't request another: wait for an answer, cancel one or call the business. Expired ones don't count. |
| You already have 8 bookings coming up with the same business, or 12 in total | Cancel one you don't need or call the business to ask for more. Those with a deposit don't count. |
| You sent 8 requests to the same business in 24 hours, or 15 in total | Try again later or call the business. The ones you cancelled count too. |
| You already used your share of that business's online requests for the month | To ask for another, call the business. |
| You book the free visit of a warranty | It does not count toward those limits. |
| You want more than the quantity limit | The selector stops at the limit (6 tires, 6 sensors or 3 axles). |
| Your size is over the limit (20,000 sq ft, 20 rooms or 60 vents) or the total is over $20,000 | It cannot be booked like this: ask for a quote. |
| The business has quotes on pause and the service is «Quoted» | It cannot be booked online: the button is to call. If you already have their answer and it is still good, you can book with it. |
| The business changed the price while you were booking | Nothing is sent or held: «The price changed», and you see the new one. |
| Your deposit is more than what you approve in the end | What is left goes back to your card when the booking closes (see `tu-cita.md`). |

### FAQ
**Do they charge me the full price when I book?** No: today only the deposit (if it asks for one); the rest when it is done.
**Who sees my address?** Only the business of your visit, and only while it is confirmed. Before confirming it sees the area and the miles; when the visit
ends or is canceled, it no longer sees it.
**And what I wrote about getting in?** That business sees it once the visit is confirmed, and only if you chose that you will not be there. It is deleted
from the appointment about 30 days after it ends.
**Can I have several cars or homes?** Yes, up to 10; you choose which one to use on the sheet.
**How many tires can I ask for?** Up to 6 (sensors, up to 6; axles, up to 3).

### Team settings
<!-- solo-equipo -->
The quantity also shows in the Super Admin Transactions.
