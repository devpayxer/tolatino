# Panel nuevo · «¿En cuánto está listo?» al aceptar

Pieza de servidor del panel nuevo. El modelo aprobado (LS, LT, MK) la dibuja en el pedido nuevo: 15, 25 o 40 minutos. Va en su propio commit y no frena el paquete 21.
Se ve solo con `panel.limpio`. No mueve dinero.

**Comparado con (BU):** DoorDash Merchant (al confirmar, el local pone el tiempo de preparación) y Uber Eats Manager (tiempo de preparación en el pedido, y el cliente ve la hora nueva). Se toma: tiempos fijos
de un toque, uno ya marcado, y el cliente ve la hora desde que se acepta.

## Reglas
| # | Regla | Prueba |
|---|---|---|
| 1 | `pedidoPaso(…, "aceptar")` recibe `min` opcional. Vale solo 15, 25 o 40. Otro valor (0, -5, 20, 1000, texto, decimal) se rechaza y el pedido sigue sin aceptar | valor inventado |
| 2 | Sin `min` (Inicio, el panel de hoy, el cliente que aprueba un cambio de alergia, una pantalla vieja), aceptar hace exactamente lo de hoy | fila igual antes y después |
| 3 | Con `min`, la hora de estar listo es **ahora + min**, con el reloj de la base, en la misma transacción y con el mismo candado que ya toma `cambiarPaso` | hora y etapa |
| 4 | Con otro paso que no sea aceptar, `min` se rechaza | |
| 5 | Solo pedidos de Comida para hoy, lo antes posible. Programado, encargo, parada, comida por semana, Fogón: ya tienen su hora, `min` se rechaza y la pantalla no enseña los botones. Con una petición de alergia tampoco se enseñan | uno de cada clase |
| 6 | La llegada de un delivery (`details.eta`) se mueve lo mismo que la hora de estar listo, como en «Más minutos» | delivery |
| 7 | La **primera promesa** (`promised_at`, 0704) no se toca: la cuida la base. La tardanza, la cancelación por tarde y la puntualidad de las reseñas se siguen contando desde lo que el cliente vio al pedir. Escoger 40 no le quita nada al cliente | promesa intacta |
| 8 | La diferencia queda en `extra_min`, que ya suma la última hora dicha (`VIGENTE_SQL`). Así «Más minutos» sigue con su tope de 60 en total desde lo primero que se dijo: escoger más tiempo al aceptar gasta de ese tope. Si la diferencia pasa del tope, se rechaza | 40 y después +30, +30 |
| 9 | Escoger menos tiempo del calculado deja `extra_min` en negativo: hace falta que la base lo permita (hoy 0 a 60). Migración 1461: de -60 a 60. «Más minutos» y la página del cliente solo hablan de minutos de más si son mayores que cero | 15 con 25 calculados |
| 10 | Dos toques a la vez, o dos personas con tiempos distintos: gana el primero; el segundo lee «Este pedido ya cambió» y no mueve la hora. Un cobro, un aviso | carrera |
| 11 | El aviso `ord_ok` y la página del cliente leen `ready_at` después de guardar: dicen la hora escogida. Ningún aviso de más | texto del aviso |
| 12 | DoorDash y el repartidor automático leen `ready_at` al pedir el viaje: reciben la hora escogida como `pickup_time`. Un viaje no se pide antes de aceptar, así que no hay ninguno que corregir | DoorDash simulado |
| 13 | Queda en el historial del pedido (`accepted`, con la nota «Listo en 25 min») y en la auditoría de `pedido.aceptar` | |
| 14 | Permiso: el mismo de aceptar («Hoy y pedidos»); la vista del equipo no acepta | ya lo cubre `pedidoPaso` |

## Pantalla
- Entre «Contesta en» y las líneas: «¿En cuánto está listo?» con 15, 25 y 40 min. Entra marcado el más cercano al tiempo que falta hoy, y «Aceptar» manda el que se ve marcado.
- **Si al pedido le faltan más de 45 minutos** (un negocio que prepara en 60 o 90), marcar 40 prometería de menos sin que nadie lo haya escogido. Ahí sale primero, marcado, un cuarto botón con su tiempo
  («90 min») que no manda `min`: se acepta como hoy. Es lo único que el modelo no dibuja.
- Si falta poco o ya pasó la hora calculada, queda marcado 15.

## Archivos
`packages/db/migrations/1461_*`, `apps/web/lib/pedidos.ts` (`cambiarPaso`), `apps/web/app/panel/acciones-pedidos.ts` (`pedidoPaso`), `apps/web/lib/pedido-minutos.ts` y `-comun.ts` (los tiempos y la cuenta en un
solo sitio), `apps/web/app/panel/limpio/Pedidos.tsx`. Guardián en `cocina-viva` con su «al revés». Vuelta atrás: el código de antes no manda `min`; los negativos que queden los lee igual.
