# Super Admin: Camión y ambulante · Super Admin: Food trucks

_Pantallas: Negocios 360° › Lo que vende y Sistema › Interruptores. Computadora y teléfono.
Versión: 27 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Interruptor por ciudad:** `comida.camion`. Apagado, no se publican paradas ni se pide para ellas; los pedidos ya hechos siguen su curso.
- **Irse antes, por ciudad:** `comida.camion_irse`, aparte y apagado. Encendido, un camión puede irse con pedidos por recoger: se devuelve todo a quien no le toca todavía o lleva menos de 30 minutos tarde. En la parada queda «Se fue antes de la hora publicada».
- **Negocios 360° › Lo que vende:** sus paradas, cuántos pedidos tiene cada una y si su permiso está al día. Se puede pausar en ese negocio.
- **Una parada:** estado, horas, pedidos, cobrado y lo que ha pasado (publicada, se le preguntó, tarde, llegó, cerró).
- **Cancelar y devolver:** pide motivo, avisa al negocio y a cada persona, y queda en el registro. No se puede deshacer.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Quieres ver quién pidió | No se enseña aquí. Abre el pedido por su número. |
| Preguntan por dónde anduvo el camión | No se guarda. Solo la parada publicada y la hora de llegada. |
| El camión no llegó | La devolución sale sola al terminar la parada. |
| El negocio es tuyo, o hay un pedido tuyo en esa parada | Lo hace otra persona del equipo. |
| Un cobro está en disputa | Ese pedido no se devuelve por aquí: lo decide el banco. |

## English
- **Per-city switch:** `comida.camion`. Off: no stops are published or ordered for; existing orders continue.
- **Leaving early, per city:** `comida.camion_irse`, separate and off. On: a truck can leave with orders left; anyone not yet due or less than 30 minutes late is fully refunded, and the stop shows “It left before the published time”.
- **Business 360° › What it sells:** its stops, orders on each and whether its permit is current. It can be paused for that business.
- **A stop:** status, hours, orders, amount charged and its history. **Cancel and refund** needs a reason, tells everyone and is logged. It can't be undone.
- The team doesn't see who ordered here, and no route is ever stored. A truck that never arrives is refunded on its own when the stop ends.
