# Mayoreo en el Super Admin · Wholesale in Super Admin

_Pantallas: Transacciones (pestaña Mayoreo), Configuración › Negocios, Planes › Comisiones, Planes › Mayoristas por confirmar, el 360° del negocio (Dinero) y los interruptores por ciudad. Versión: 24 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué es
El control de los pedidos al por mayor (`mercados.mayoreo`, por ciudad).

## Cómo se usa
- **Transacciones › Mayoreo**: cada pedido dice «Pedido al por mayor»; arriba, lo cobrado por entregar, el cobro pendiente, lo que falta por contestar y lo atrasado.
- **Cancelar uno aceptado**: Transacciones › el pedido › **Cancelar pedido**, con motivo. Hace falta el permiso de dinero y que sea de tus ciudades; nunca uno tuyo ni de tu negocio.
- **Configuración › Negocios**: tope con tarjeta, horas para contestar, días hacia adelante, horas para cancelar gratis, y cuántos pedidos sin recoger (y en cuántos días) hacen que el mayorista reciba el aviso antes de aceptar (3 en 90).
- **Planes › Comisiones**: la comisión «Pedidos al por mayor» (nace en 5 %). Se cambia como las demás, con 30 días de aviso. Solo la pagan los mayoristas confirmados;
  los demás pagan en esos pedidos lo mismo que en sus pedidos de Mercados.
- **Planes › Mayoristas por confirmar**: los que ya venden por caja y esperan. La fila abre su 360° › **Dinero**, donde se confirma o se quita la confirmación, con motivo.
  Hace falta el permiso para cambiar comisiones, y nadie decide sobre su propio negocio.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Cancelas uno aceptado | Vuelve todo lo cobrado y las cajas regresan al inventario. El cliente y el negocio reciben el aviso con el motivo. Si se paga en el local, no hay dinero que devolver. |
| Un pedido aceptado pasa su hora sin armarse | Lleva el mismo reloj que un encargo con fecha (Configuración › Avisos y canales): avisa, a las 3 horas sale en la lista del equipo y a las 24 se cancela solo con todo de vuelta. |
| Está armado y nadie lo recoge | Se avisa a los dos, al cliente y al mayorista. Se cierra a la hora que se les dijo y **vuelve todo**, con las cajas al inventario. Con una ayuda abierta o una disputa no se cierra solo. |
| El mayorista está suspendido o ya no está | Se cancela igual, desde Transacciones. |
| Una entrega salió y no se pudo hacer | También se cancela desde Transacciones, mientras no esté marcada entregada. No hay un botón aparte de «no se pudo entregar». |
| Ya se entregó | Ya no se cancela: se devuelve desde Transacciones. |
| La tarjeta de un pedido que ya no va no se pudo soltar | Se intenta sola hasta que se suelte; mientras tanto sale en la lista de dinero por revisar. |
| Se apaga el interruptor | Lo vivo termina; solo deja de ofrecerse. |
| Un negocio deja de estar activo con pedidos vivos | Sale un aviso en Transacciones: atiéndelos a mano. |
| Cambia la comisión | No toca los pedidos ya hechos: cada uno congela la suya al crearse. |
| Confirmas a un mayorista | Sus pedidos al por mayor nuevos pagan la comisión «Pedidos al por mayor». Recibe un aviso. |
| Quitas la confirmación | Sigue vendiendo por caja; los pedidos nuevos vuelven a la comisión de Mercados. Recibe el aviso con tu motivo y sale de la lista de espera. |
| El negocio deja la categoría Mayorista | La confirmación deja de valer sola. Si vuelve, hay que confirmarlo otra vez. |

## Preguntas
- **¿Qué miro para confirmar?** Que venda de verdad al por mayor: su licencia o registro, su local y sus precios por caja.
- **¿Se ve el comprador?** Solo él y el mayorista del pedido.

---

## English

### What it is
Controls for wholesale orders (`mercados.mayoreo`, per city).

### How to use it
Transactions has a **Wholesale** tab with live numbers. To cancel an accepted order, open it there and tap **Cancel order** with a reason (it needs the money permission, in your
cities, never your own or your business's): everything charged goes back, the cases return to stock and both sides are told. It also works when the wholesaler is suspended or gone, and
for a delivery that left and could not be made; there is no separate “could not deliver” button. Once delivered, refund instead. A card hold that could not be released is retried on its own. An accepted order whose time passes follows the same clock as a dated
order: notice, team list at 3 hours, automatic cancellation at 24 hours with a full refund. The times are in Settings › Notices and channels. One that is packed and never picked up (both sides are told first) is also refunded in full and the cases go back to stock. Settings › Businesses holds the card limit, reply hours, days ahead, free-cancel hours, and how many uncollected orders (and over how many days) make the wholesaler see a warning before accepting (3 in 90). Plans › Fees holds the
«Wholesale orders» fee (starts at 5%), frozen on each order. Only confirmed wholesalers pay it; the rest pay their Market fee on those orders. Plans › **Wholesalers to
confirm** lists those waiting; each row opens the business 360° › **Money**, where you confirm or remove the confirmation with a reason (it needs the permission to change
fees, and never on your own business). Past orders never change. If the business leaves the Wholesaler category, the confirmation stops applying.
