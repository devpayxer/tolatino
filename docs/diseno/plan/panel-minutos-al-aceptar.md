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
| 3 | Con `min`, la hora de estar listo es **ahora + min, hasta un minuto más y nunca menos**: la diferencia es una sola, en minutos enteros y hacia arriba, y se suma a la hora de estar listo y a la de llegada. En la misma transacción y con el candado de `cambiarPaso` | hora y etapa |
| 4 | Con otro paso que no sea aceptar, `min` se rechaza | |
| 5 | Solo pedidos de Comida para hoy, lo antes posible. Lo decide el servidor: con `scheduled_at`, con fila en `operation_encargos`, con petición de alergia por contestar o por el camino del cliente, `min` se rechaza y la pantalla no enseña los botones | uno de cada |
| 6 | La llegada de un delivery (`details.eta`) se mueve lo mismo, sin horas negativas pasada la medianoche | delivery a las 00:05 |
| 7 | La **primera promesa** (`promised_at`) no se toca. Escoger menos no adelanta nada de lo que se cuenta desde ella: ir tarde, cancelar, cancelarse sola. Escoger más corre la última hora dicha, igual que «Más minutos» | 15 con 25 calculados |
| 8 | Lo de más queda en `extra_min`, con el tope de «Más minutos» (`pedido_extra_max_min`). Hacia abajo, no más de 30 minutos menos de lo calculado (decisión del 31 dic). Lo que no cabe se rechaza con su mensaje y no se enseña; si no vale ninguno, no sale la pregunta | 90, 60, 50 y 44 calculados; lo que pasa del tope |
| 9 | Lo de menos **no** va en `extra_min` (se queda en 0; sin migración): se anota en `details.listo_antes` y solo se resta a la hora que «Más minutos» dice; si esa hora ya pasó, los minutos que se pidan cuentan desde ahora. Un número negativo habría adelantado la cancelación automática (lo vio Revisión). «Más minutos» gasta primero lo adelantado y solo lo que sobra cuenta como de más. Lo que el negocio pide después de aceptar se cuenta aparte (`details.pidio_min`): aceptar no le dice al cliente «pidió más minutos» | 15 y después +5; 15 sobre 25 y +10; aceptar sin tocar nada |
| 10 | Dos toques a la vez, o dos personas con tiempos distintos: gana el primero; el segundo lee «Este pedido ya cambió» y no mueve la hora. Un cobro, un aviso | carrera |
| 11 | El aviso `ord_ok` y la página del cliente leen `ready_at` después de guardar: dicen la hora escogida. Ningún aviso de más | texto del aviso |
| 12 | DoorDash y el repartidor automático leen `ready_at` al pedir el viaje: reciben la hora escogida como `pickup_time`. Un viaje no se pide antes de aceptar, así que no hay ninguno que corregir | DoorDash simulado |
| 13 | Queda en la auditoría de `pedido.aceptar` (`listo_en`) | auditoría |
| 14 | Permiso: el mismo de aceptar («Hoy y pedidos»); la vista del equipo no acepta | ya lo cubre `pedidoPaso` |

## Pantalla
- Entre «Contesta en» y las líneas: «¿En cuánto está listo?» con 15, 25 y 40 min. Entra marcado el más cercano al tiempo que falta hoy, y «Aceptar» manda el que se ve marcado.
- **Si al pedido le faltan más de 45 minutos** (un negocio que prepara en 60 o 90), marcar 40 prometería de menos sin que nadie lo haya escogido. Ahí sale primero, marcado, un cuarto botón con su tiempo
  («90 min») que no manda `min`: se acepta como hoy. Es lo único que el modelo no dibuja.
- Si falta poco o ya pasó la hora calculada, queda marcado 15.

## Archivos
`apps/web/lib/pedidos.ts` (`cambiarPaso`), `apps/web/app/panel/acciones-pedidos.ts` (`pedidoPaso`), `apps/web/lib/pedido-minutos.ts` y `-comun.ts` (los tiempos y la cuenta en un
solo sitio), `apps/web/app/panel/limpio/Pedidos.tsx`. Sin migración ni guardián nuevo (función nueva que no toca dinero ni permisos, CD-2): su prueba es `pruebas/e2e/c4a-aceptar-min.cjs`, y la pantalla, en `panel-menu-limpio`. Vuelta atrás: el código de antes no manda `min` y lee igual los pedidos ya aceptados.
