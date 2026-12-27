# Relevo · Carril COMIDA 2 (24 dic 2026)

Rama `claude/carril-comida2`. Migraciones usadas: 0850 a 0869 y 1280 a 1285 (sigue la 1286). Plan de cada parte: `c6-menu-y-alergias.md` y `c11a-fila-y-garantia.md`.

## Hecho
| Pieza | Qué queda | Prueba |
|---|---|---|
| C-6, piezas 1 a 8 | Alérgenos, buscador y filtros, opciones dentro de opciones, combos, libras, alergia con el pedido y carta por foto. Todo lo que cambia el precio, apagado | `c6-*` |
| C-11a | Mesas: cancelar sin callejón, fila de espera y tarjeta en garantía (apagada hasta el sí del abogado) | `c11-*` |
| S-89 | Pedido, encargo o mayoreo que nunca queda listo o nadie recoge | `c6-tarde*` |
| Repartidores | Pasar un pedido que ya salió; el día del encargo en la oferta, el pedido y el aviso cuando no es hoy | `repartidor-pase-*`, `prd2b-entrega` |
| S-82 | Las salidas del cobro en los pedidos | `pedido-salida` |
| COM-11, 14, 15, 16, 17, 18, 20, 21, 23 y 24 | Arreglados, con prueba | `pedido-salida*`, `c11-mesa-base`, `c6-vendido-base` |
| Rechazar | Pide motivo y confirma en todo el panel y en Cocina; en el teléfono la pregunta queda a la vista | `pedido-salida-ui` |

COM-19 lo hizo Super Admin y COM-22, Arreglos.

## No construido
- **C-6, pieza 9:** enganchar combos, libras y opciones con cantidad al carrito, el pago, el tablero y «Volver a pedir». Hasta entonces `menu_completo` se queda apagado.
- **C-6, pieza 10:** su gestión en Super Admin, la ayuda ES/EN de lo enganchado, las capturas y la revisión final. `carta_foto` se queda apagada hasta entonces.

## Huecos conocidos (ninguno frena abrir)
1. Un pedido en efectivo rechazado o vencido pierde su aviso si el servidor se cae justo antes de mandarlo. El pedido sí queda cerrado y no hay dinero de por medio.
2. Una tarjeta recién rechazada deja de salir primero solo al pagar comida; en las demás pantallas de pago puede seguir saliendo primero.
3. La tasa de cancelación del negocio solo cuenta pedidos de comida.
4. Una sola solicitud de ayuda por pedido.
5. El filtro «Vegetariano» no trae lo marcado solo como vegano.
6. Carta por foto: lo corregido se pierde al recargar, y dos fotos de la misma página repiten platos.
7. `c6-dieta-ui` falla en iPad (vista de computadora, WebKit): causa sin encontrar.

## Al retomar
- Un «al revés» cambia archivos del árbol mientras corre: no a la vez que otra prueba en el mismo worktree.
- El limpiador de `limpia.sh correr` restaura la base entre pruebas: nada en paralelo contra ella.
