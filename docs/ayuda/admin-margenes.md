# Super Admin › Márgenes · Margins

_Pantallas: Super Admin › Planes › **Márgenes** (`/admin/planes?tab=mar`) y Super Admin › Transacciones. Permiso: ver con «Planes: ver»; cambiar con el permiso de dinero («Planes: aprobar» y «Transacciones: aprobar»), en una ciudad de tu rol, abierta o en beta. Versión: 11 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Un solo lugar, **por ciudad**, para los márgenes de To'Latino en pedidos de comida y del mercado:
  - **Comisión al negocio** (de fábrica 10 %; de 0 a 30 %).
  - **Cargo de servicio al cliente**: porcentaje (8 %; de 0 a 15 %), **mínimo** ($0.99) y **máximo** ($4.99). El mínimo no puede pasar del máximo.
  - **Pedido pequeño**: el **umbral** ($12: se cobra si lo que se paga por los productos, el subtotal menos el cupón, es menor) y el **monto** ($2).
  - El **tope de DoorDash que cubre el negocio** no está aquí: el máximo por ciudad se cambia en Repartidores › DoorDash y cada negocio elige el suyo en su panel, en Entrega › DoorDash (de fábrica $5, o el máximo de su ciudad si es menor).
- El cargo de servicio y el pedido pequeño se cobran **solo con tarjeta** y van enteros a To'Latino. Todo se escribe con dos decimales como mucho; «-5», «5.001» o letras se rechazan.

## Cómo se usa
1. Elige la ciudad. Arriba ves **lo que rige ahora** y desde cuándo.
2. Cambia los valores y pulsa **Calcular el ejemplo**: el servidor calcula un pedido de **$21.19** con tarjeta (comisión + cargo de servicio − lo que cobra Stripe = lo que queda para To'Latino).
3. **Guardar** pide un **motivo** (de 3 a 200 letras). Queda en la auditoría y en la **historia** de la ciudad (quién, cuándo, por qué y desde cuándo rige).

## Qué pasa en cada caso
- **Solo cambia el cargo de servicio o el pedido pequeño:** rige desde ese momento para los **pedidos nuevos**. Los pedidos ya hechos conservan lo suyo.
- **Cambia la comisión:** se programa a **30 días**. La app les manda sola el aviso a los negocios de esa ciudad a los que les toca (los activos que cobran con tarjeta en la app y venden comida o del mercado, o ya vendieron pedidos), con la comisión de antes, la nueva y la fecha en que rige. Mientras hay un cambio programado no entra otro: se **anula** primero (con motivo) y se hace el nuevo.
- **Lo que ya rige no se anula ni se edita:** se cambia con otra regla. Nada se borra.
- **Otra persona cambió la ciudad mientras editabas:** no se pisa; vuelve a abrirla.
- **El cliente tenía la pantalla abierta con los montos de antes:** su pedido no se envía; se le pide revisar el total.

## Dónde se ve lo cobrado
- **Transacciones:** cada pedido con tarjeta dice su cargo de servicio (en Mercados y al por mayor, ya cobrado, el que de verdad se cobró: baja si el cliente recibió menos y nunca sube), y la tarjeta de comisión de 90 días suma aparte el cargo de servicio de los clientes. La comisión del negocio se cuenta sin el cargo de servicio.
- **Devoluciones:** una devolución total devuelve también el cargo de servicio; una parcial, en proporción (Stripe devuelve la parte del cobro de To'Latino en la misma proporción).

## Preguntas frecuentes
- **¿Hay segunda firma?** Hoy no para los márgenes: basta el permiso de dinero con su motivo.
- **¿Y «Cargo de servicio» en Tarifas del reparto?** Es otra cosa: la parte de To'Latino en la cotización del repartidor independiente.

## English

### What it does
- One place, **per city**, for To'Latino's margins on food and market orders:
  - **Business commission** (default 10%; 0 to 30%).
  - **Customer service fee**: percentage (8%; 0 to 15%), **minimum** ($0.99) and **maximum** ($4.99). The minimum can't be over the maximum.
  - **Small order**: the **threshold** ($12: charged if what is paid for the items, the subtotal minus any coupon, is below it) and the **amount** ($2).
  - The **DoorDash cap the business covers** is not here: the per-city maximum is changed in Drivers › DoorDash and each business picks its own in its dashboard, under Delivery › DoorDash (default $5, or its city's maximum if that is lower).
- The service fee and the small order fee are charged **only by card** and go entirely to To'Latino. Everything takes at most two decimals; "-5", "5.001" or letters are rejected.

### How to use it
1. Pick the city. At the top you see **what applies now** and since when.
2. Change the values and press **Calculate the example**: the server calculates a **$21.19** card order (commission + service fee − what Stripe charges = what's left for To'Latino).
3. **Save** asks for a **reason** (3 to 200 characters). It goes into the audit log and the city's **history** (who, when, why and since when it applies).

### What happens in each case
- **Only the service fee or the small order changes:** it applies from that moment to **new orders**. Orders already placed keep theirs.
- **The commission changes:** it is scheduled **30 days** out. The app sends the notice by itself to the businesses in that city it affects (active ones that charge by card in the app and sell food or market items, or already sold orders), with the old commission, the new one and the date it applies. While a change is scheduled no other gets in: **cancel** it first (with a reason) and make the new one.
- **What already applies isn't canceled or edited:** it is changed with another rule. Nothing is deleted.
- **Someone else changed the city while you edited:** it isn't overwritten; open it again.
- **The customer had the screen open with the old amounts:** their order isn't sent; they are asked to check the total.

### Where to see what was charged
- **Transactions:** each card order shows its service fee (for market and wholesale orders already charged, the one actually charged: it goes down if the customer got less and never goes up), and the 90-day commission card adds the customers' service fee separately. The business commission is counted without the service fee.
- **Refunds:** a full refund also returns the service fee; a partial one, in proportion (Stripe returns To'Latino's part of the charge in the same proportion).

### Frequently asked questions
- **Is there a second signature?** Not for margins today: the money permission with its reason is enough.
- **And "Service fee" in delivery Rates?** That's something else: To'Latino's part of the independent driver's quote.
