# Super Admin: Encargos con fecha · Special orders by date

_Pantallas: Super Admin › Transacciones (pestaña **Encargos**), Analítica › Dinero, Configuración › Negocios y Sistema › Interruptores. Teléfono y escritorio.
Versión: 22 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Interruptor por ciudad** `productos.encargos` (Sistema › Interruptores). Apagarlo solo deja de ofrecerlos: los encargos vivos siguen su curso.
- **Valores** en Configuración › Negocios: anticipación mínima y máxima, hasta cuántos días adelante y horas para contestar (nunca más de 24).
- **Transacciones › Encargos:** cada uno con su fecha; arriba, **cobrado por entregar**, cobro pendiente, por contestar y atrasados, y los encargos vivos de un
  negocio que ya no está activo.
- **Analítica › Dinero:** los encargos aparte (ya van dentro de Pedidos): enviados, aceptados, entregados, no se dieron y anticipación promedio.

El equipo **nunca** ve el texto ni la foto que pidió el cliente. La foto de un encargo que **llegó mal** sale en Colas › Ayuda con pedidos mientras el caso está abierto; verla queda en la auditoría.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Se suspende un negocio con encargos vivos | Salen en Transacciones › Encargos para atenderlos a mano: avisar al cliente o devolver. |
| Se apaga el interruptor | No entran nuevos; los vivos se aceptan, entregan y cancelan igual. |
| Atrasados | Su día ya pasó y siguen aceptados: hablar con el negocio. |
| Recoger o entrega | La lista de Transacciones lo dice junto a la fecha. La entrega la hace el equipo del negocio (nunca DoorDash) y un encargo no se repone para hoy: se devuelve o se acuerda. |

## Preguntas frecuentes
**¿Cuándo se cobra?** Al aceptar, el total. Antes, solo está retenido.

## English

### What it does
- **Per-city switch** `productos.encargos` (System › Switches). Turning it off only stops offering them: live special orders carry on.
- **Values** in Settings › Businesses: minimum and maximum notice, how many days ahead, and hours to reply (never over 24).
- **Transactions › Special orders:** each with its date; on top, **charged, not handed over**, charge pending, awaiting reply and overdue, plus live special orders of
  a business that is no longer active.
- **Analytics › Money:** special orders shown apart (already inside Orders): sent, accepted, handed over, did not happen and average notice.

The team **never** sees the text or photo the client asked for. The photo of an order that **arrived wrong** shows in Queues › Order help while the case is open; viewing it is logged.

### What happens in each case
| Case | What happens |
|---|---|
| A business with live special orders is suspended | They show in Transactions › Special orders to handle by hand: tell the client or refund. |
| The switch is turned off | No new ones; live ones are accepted, handed over and cancelled as usual. |
| Overdue | Their day passed and they are still accepted: talk to the business. |
| Pickup or delivery | The Transactions list says it next to the date. Delivery is done by the business’s team (never DoorDash), and a special order is not replaced for today: it is refunded or settled. |

### FAQ
**When is it charged?** On acceptance, the full total. Before that it is only held.
