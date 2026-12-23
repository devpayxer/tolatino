# Mayoreo en el Super Admin · Wholesale in Super Admin

_Pantallas: Transacciones (pestaña Mayoreo), Configuración › Negocios, Planes › Comisiones, Planes › Mayoristas por confirmar, el 360° del negocio (Dinero) y los interruptores por ciudad. Versión: 22 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué es
El control de los pedidos al por mayor (`mercados.mayoreo`, por ciudad).

## Cómo se usa
- **Transacciones › Mayoreo**: cada pedido dice «Pedido al por mayor»; arriba, lo cobrado por entregar, el cobro pendiente, lo que falta por contestar y lo atrasado.
- **Configuración › Negocios**: tope con tarjeta, horas para contestar, días hacia adelante y horas para cancelar gratis.
- **Planes › Comisiones**: la comisión «Pedidos al por mayor» (nace en 5 %). Se cambia como las demás, con 30 días de aviso. Solo la pagan los mayoristas confirmados;
  los demás pagan en esos pedidos lo mismo que en sus pedidos de Mercados.
- **Planes › Mayoristas por confirmar**: los que ya venden por caja y esperan. La fila abre su 360° › **Dinero**, donde se confirma o se quita la confirmación, con motivo.
  Hace falta el permiso para cambiar comisiones, y nadie decide sobre su propio negocio.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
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
Transactions has a **Wholesale** tab with live numbers. Settings › Businesses holds the card limit, reply hours, days ahead and free-cancel hours. Plans › Fees holds the
«Wholesale orders» fee (starts at 5%), frozen on each order. Only confirmed wholesalers pay it; the rest pay their Market fee on those orders. Plans › **Wholesalers to
confirm** lists those waiting; each row opens the business 360° › **Money**, where you confirm or remove the confirmation with a reason (it needs the permission to change
fees, and never on your own business). Past orders never change. If the business leaves the Wholesaler category, the confirmation stops applying.
