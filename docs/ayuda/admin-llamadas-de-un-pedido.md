# Super Admin › Transacciones › Ver llamadas de un pedido · View a delivery order's calls

_Pantallas: Super Admin › Transacciones (fila de un pedido de comida o de mercado con llamadas). Permiso: «Transacciones: ver». Solo ciudades de tu rol. Versión: 10 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Muestra las llamadas ocultas entre el repartidor y el cliente de un pedido: **quién llamó a quién** (por su papel), cuándo, cómo terminó, cuánto duró y cuánto costó.
- Es el mismo espejo que ya existía para las llamadas de un Envío. Solo lectura: no hay nada que cambiar.
- **Nunca** salen números de teléfono, huellas ni PIN.

## Cómo se usa
- En Transacciones, los pedidos de comida o de mercado que tienen llamadas traen la acción **Ver llamadas**. Los que no tienen, no la traen.
- Se ven las más viejas primero, hasta 100.

## Qué pasa en cada caso
- **Sin el permiso de ver transacciones:** no se ve la acción ni se puede pedir.
- **Pedido de otra ciudad:** «Ese pedido no existe o no es de tus ciudades».
- **Llamada que no se completó** (sin respuesta, PIN equivocado, vencida): sale con su estado y motivo, duración 0.
- **Llamadas apagadas** por el interruptor del reparto: lo ya ocurrido se sigue viendo.

## Preguntas frecuentes
- **¿Puedo ver el número del cliente?** No. La llamada es oculta a propósito.
- **¿Puedo escuchar la grabación?** No se graba.

## English

### What it does
- Shows the hidden calls between a food or market order's driver and customer: **who called whom** (by role), when, how it ended, how long it lasted and what it cost.
- The same mirror that already existed for a Delivery's calls. Read-only: nothing to change.
- Phone numbers, hashes and PINs are **never** shown.

### How to use it
- In Transactions, food or market orders that have calls carry a **View calls** action. Orders without calls do not.
- Oldest first, up to 100.

### What happens in each case
- **No permission to view transactions:** the action is not shown and cannot be requested.
- **An order in another city:** "That order doesn't exist or isn't in your cities".
- **A call that did not complete** (no answer, wrong PIN, expired): shown with its status and reason, duration 0.
- **Calls turned off** by the delivery switch: what already happened stays visible.

### FAQ
- **Can I see the customer's number?** No. The call is hidden on purpose.
- **Can I hear a recording?** Calls are not recorded.
