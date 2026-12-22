# Productos · Mandato P-2: encargos con anticipación y personalización (BORRADOR del 22 dic; DB)

> Borrador: pasa por la revisión de otro modelo antes de construirse, y arranca cuando P-1 esté cerrado. Migraciones **0545-0554**.
> **Comparado (BU):**
> - **Publix** (pasteles en línea): 24 horas de anticipación, mensaje de hasta 50 letras, se cancela hasta 24 h antes, el pago se cobra al enviar.
> - **Square Online** (pedidos con anticipación): días mínimos, hasta cuántos días adelante, tope de pedidos por ventana.
> - **Etsy** (personalización): cada producto define sus campos (texto con tope, lista, archivo) y cuáles son obligatorios.

## Hoy
- **Comida:** el pedido programado es solo para hoy (`lib/pedir.ts:160-172`); no hay fecha, anticipación en días, mínimo ni múltiplo, texto ni foto por línea.
- **Cobro:** el total se retiene al enviar y se cobra al aceptar. Sirve igual para un encargo a semanas: no queda ninguna retención larga.
- **Fotos del cliente:** existe el motor privado (`lib/fotos-privadas.ts`); falta el permiso para la línea de un pedido.
- **Tiendas:** el apartado ofrece 3 días. El mercado ya tiene cupo por franja (`slot_cap`): es el patrón del cupo por día.

## Qué se construye
1. **Producto «por encargo»** (Comida; Tiendas con precio fijo): días de anticipación (1-60), se vende de a cuántos (1, 6, 12, 24) y mínimo, y hasta 4
   campos: texto (tope de letras), foto de referencia; cada uno obligatorio u opcional. Sabor, relleno, porciones y pisos son grupos de opciones.
2. **Cliente:** el producto dice «Por encargo · 2 días antes»; la hoja pide los campos; al pagar elige día y hora entre los que se puede (horario, días
   cerrados, anticipación más larga del carrito, tope de días adelante, cupo del día). Un carrito con encargo sale completo para esa fecha.
3. **Cobro:** el total se retiene al enviar y se cobra al aceptar; el negocio tiene 24 h para contestar. **Cancelar:** gratis y con devolución completa
   hasta que empieza la anticipación; después solo lo cancela el negocio, con devolución (BX). El plazo se ve antes de pagar.
   **La parte que se cobra al aceptar es un dato** (ajuste de plataforma, 100 % de fábrica), no código fijo (decisión DB). Si no contesta a tiempo, vence y se suelta la tarjeta.
   En efectivo al recoger, solo si el negocio lo acepta para encargos.
4. **Negocio:** en el producto, «Por encargo»; en ajustes, cupo por día, tope de días y efectivo sí o no; **agenda de encargos** por fecha con lo que hay que
   hacer, texto y foto; recordatorio el día en que empieza la anticipación.
5. **Super Admin:** interruptor por ciudad; piso y techo de anticipación en Configuración; Transacciones filtra encargos con su fecha; Analítica los separa.
6. **Tiendas:** el mismo encargo sobre el apartado pagado en línea de P-1, con el cobro al confirmar (no al recoger): grabados, piñatas, flores, regalos.
7. **De P-1:** Comida adopta el filtro común de la nota por línea.

## Lista de comprobaciones
| # | Regla |
|---|---|
| 1 | El servidor calcula las fechas posibles; una fecha fuera de anticipación, cerrada, sin cupo o más allá del tope se rechaza |
| 2 | Cupo por día con candado: dos a la vez por el último lugar, entra uno |
| 3 | Cantidad: mínimo y múltiplo los decide la base |
| 4 | La foto la ve solo quien encargó y ese negocio mientras el encargo vive; revisión automática; se borra con la cuenta |
| 5 | Texto: tope, sin teléfonos ni enlaces; se borra con la cuenta; no sale en avisos ni al equipo |
| 6 | Cancelar dentro del plazo devuelve todo una sola vez; fuera del plazo el cliente no puede; carrera con aceptar |
| 7 | Ninguna retención pasa de 7 días: el plazo para contestar es ≤ 24 h |
| 8 | Lo que hoy lee «programado = hoy» (panel, despacho, DoorDash, avisos, vencer) no se dispara antes de su día |
| 9 | Cambio de hora y medianoche con el reloj del negocio |

## Todo EE. UU.
Lo que cambia por estado (impuesto, comida hecha en casa, alcohol en postres) va como dato por estado; un estado sin regla cargada deja lo regulado
apagado. Vale también para P-3 (mayoreo, mercado de agricultores), P-4 (camión, suscripción) y P-5.

## No entra
Cotizar un pastel sin precio (P-5); DoorDash para encargos; anticipo parcial (decisión DB: se cobra todo al aceptar);
archivos PDF o vector; número de invitados y presupuesto (subcategoría 44, P-5).

## Punto de unión con Auto
El editor del producto vive en `acciones-menu.ts`, que cambia CA-7. Los campos de encargo se guardan en una acción propia y una tabla propia
(`item_encargo`), y la entrada en el editor se pone cuando CA-7 esté en main.

## Costo
2.5 a 3 días y unos 20 % de los tokens de la semana (estimado, no medido).
