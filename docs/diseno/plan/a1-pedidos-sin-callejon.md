# A-1 · Pedidos sin callejón (Comida completa, decisión EA)

Costo estimado: 6 a 8 horas, 15 % de los tokens de una semana. Todo pedido aceptado de Comida, Mercados y Tiendas con envío tiene salida: se cancela, se cierra como «no se entregó» o el cliente dice «no me llegó».

## Qué hay hoy
- **Mercados:** tras aceptar nadie cancela (`mercado.ts` › `cancelarMercado` y «rechazar» exigen `pending`; `pedido-cancelar.ts` solo mira `order`).
- **Comida:** el negocio cancela hasta que se recoge; en camino no hay cierre. **Encargos:** ya lo tienen (`encargo-no-entregado.ts`, DD).
- **Tiendas con envío:** en camino no hay salida para nadie.

## Diseño
- **Un solo motor:** `encargo-no-entregado.ts` admite los tres tipos, con regla «encargo» (igual que hoy) o «normal». Cierra en `cancelled` con su motivo, nunca en `done`.
- **Candados, siempre en este orden:** `payments` por id → `operations` → releer estado → anotar la devolución → commit → pasarela.
- **Mercados tiene dos retenciones** (`full` y `extra`): al cerrar se sueltan las dos. Cobrar mira el estado bajo candado; el barrido devuelve lo cobrado de un pedido cancelado, salvo «nadie abrió».
- **«Nadie abre» lo comprueba el servidor:** del repartidor asignado, 5 minutos desde que llegó, dos llamadas y una foto (nota del evento, nunca prueba de entrega). Cierra el negocio, con permiso de pedidos y de cobros.
- **Comparación (BU):** DoorDash y Uber Eats, como en EA; sus tiempos exactos se comprueban antes de citarlos en la ayuda.

## Reglas
| # | Caso | Quién | Dinero | Prueba |
|---|---|---|---|---|
| 1 | Mercado aceptado, sin salir | negocio (pedidos y cobros) | retenido: se sueltan las dos; cobrado: vuelve todo | a |
| 2 | Lo mismo (y Comida) | equipo, con permiso de aprobar y en su ciudad | igual | b |
| 3 | Con DoorDash vivo | nadie hasta cancelar el viaje | nada | c |
| 4 | En camino o recogido | nadie cancela: es «no se entregó» | 5 a 7 | d |
| 5 | Nadie abre, Comida normal, con las tres pruebas | negocio | no vuelve nada (EA-1) | e; falta una = no |
| 6 | Nadie abre, encargo | negocio | como DD | `prd2b-entrega` |
| 7 | No pudimos llevarlo (los tres) | negocio | vuelve todo | f |
| 8 | Lo lleva DoorDash | nadie desde aquí | rige BO | g |
| 9 | Alcohol, nadie | repartidor, camino de hoy | CA-F2 | h |
| 10 | «No me llegó», en camino pasado el plazo | cliente | nada solo; responde el negocio y, si no, el equipo | i |
| 11 | «No me llegó», marcado entregado | cliente, 7 días | igual | j |
| 12 | Cerrado como no entregado | cliente, 7 días | hasta lo que queda cobrado | k |
| 13 | Con disputa abierta | nadie | nada | l |
| 14 | Demasiado tiempo en camino | aviso al negocio y después alerta al equipo | nada | m |

**Carreras** (`a1-carreras.cjs`): entregado contra no se entregó · cancelar contra «Recogí» · cancelar contra «Está bien, cobrar» · doble toque · negocio y equipo a la vez · «Devolver dinero» a la vez · proceso muerto tras el commit.

## Piezas, en serie
1. Migraciones 0560 (índice) y 0561 (avisos y tipo de alerta). 2. Mercados a prueba de carreras. 3. Cancelar: negocio y equipo. 4. Motor único. 5. «No me llegó». 6. Alarma «en camino». 7. Pantallas del panel y del repartidor. 8. Página y Super Admin. 9. Guardián `pedidoSinCallejon`, «al revés», ayuda ES/EN y capturas. Las seis primeras y el guardián, Opus; las demás, Sonnet.

## Tomado por Claude, lo más seguro y reversible (para el fundador, al cierre)
1. Mercados, «nadie abre»: vuelve todo menos envío y propina (la regla de DD). Tiendas: sin «nadie abre»; solo «no se pudo entregar», con todo de vuelta.
2. Sin las tres pruebas en la app (repartidor de fuera, llamada desde otro teléfono), el negocio no retiene el dinero: solo «no pudimos llevarlo».
3. Plazos: Comida y Mercados, aviso a 1 hora, equipo a 3, «no me llegó» desde 1. Tiendas, el máximo de su rango de días más 2, y más 7 al equipo.
4. Ni lo de Mercados ni «no pudimos» cuentan en la tasa de cancelación.
5. Las existencias no vuelven solas tras «no se entregó».
6. Alcohol: «no pudimos» se permite, con todo de vuelta.

## Estado (23 dic)
- **Hechas:** 1 (avisos e índices, 0560 a 0564), 2 (Mercados sin carreras), 3 (cancelar: negocio y equipo; «Cancelar en DoorDash y el pedido» ya cancela el pedido), 4 (motor único y «Nadie abre»), 5 («no me llegó»), 6 (alarma), 7 (panel y repartidor) y 8 (cliente y Super Admin).
- **Faltan:** recompilar y repetir `a1-ui-cliente` y `a1-ui-panel`; la ayuda de Mercados y Tiendas con pago retenido todavía dice «pagado en el local» y ofrece «Que me devuelvan»; `pcx9bx` roja en la base de trabajo (repetir en base limpia); 9 (guardián `pedidoSinCallejon`, ayuda y capturas); la revisión de otro modelo; las pruebas nuevas en base recién sembrada; las de navegador (`pcx9bx`, `pan9dd6`, `adm9dd8`) y `alrevesDriveAdmin`.
- **Antes de abrir:** las dos llamadas de «nadie abre» solo constan con la llamada de número oculto encendida (`reparto.llamada_oculta`). Apagada, solo queda «no pudimos llevarlo», con todo de vuelta.
