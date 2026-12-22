# Productos · Mandato P-2: encargos con anticipación y personalización (plan del 22 dic; DB)

> **Revisado antes de construir por otro modelo (22 dic): 15 cambios, 7 bloqueaban.** Donde choque con el texto de abajo, manda «Los cambios de la revisión». Migraciones **0543-0554**.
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

## Los cambios de la revisión (mandan)
1. **Plazo de respuesta:** `respond_by = min(24 h, prep_from)`. La primera fecha ofrecida es anticipación + el plazo de respuesta, así el negocio nunca contesta con la preparación encima.
2. **Tiendas no reusa `como: 'pagado'`** (6 días de retención, plazo de respuesta y captura son otros): `como: 'encargo'`, con sus ramas de aceptar, cobrar, devolver y reparar.
3. **Cancelar un encargo ya aceptado** (cliente, dentro del plazo): función propia con candado, devolución anotada en la misma transacción, llave `ccx-<op>`; si al soltar resulta
   «cobrada», se devuelve todo. El barrido busca encargos cancelados y cobrados sin devolver.
4. **Etapas y fecha:** aceptar deja `stage = 'accepted'`; pasa a `preparing` en `prep_from` (barrido). Los futuros no salen «En cocina»; toda etiqueta, aviso y pantalla lleva la fecha;
   «Listo» desde `prep_from` y «Entregado» desde el día, decididos por el servidor.
5. **Existencias:** un encargo no descuenta el inventario de hoy ni lo devuelve al cancelar o vencer.
6. **Paquetes:** la cantidad son paquetes («docena»), con precio por paquete y mínimo en paquetes. No hay regla de múltiplo.
7. **Cuenta borrada con un encargo vivo:** el texto y la foto esperan a que termine (como la 0493); después se borran.
8. **Captura rechazada al aceptar:** un «no» definitivo no deja el encargo aceptado: se dice al negocio y al cliente, y vuelve a pedirse otra tarjeta. Sin respuesta: «cobro pendiente».
9. **Dinero cobrado antes de entregar:** tope de 30 días de fábrica (techo 60, Configuración); el Super Admin ve «cobrado por entregar» y los encargos vivos de un negocio que se suspende.
10. **Disponibilidad por el día elegido** (agotado, horario, días especiales, 24 horas). «Cerrar por hoy», la pausa y el último pedido no bloquean un encargo.
11. **Solo para recoger** en P-2; la entrega es **P-2b**, justo detrás y antes de P-3 (abajo). La base ya guarda el modo.
12. **Piñatas y florerías de Fiestas** (NEG-FIESTA) no tienen productos con pedido: van en el carril Servicios, que abre con Fiestas y usa este motor (abajo). Las de Tiendas entran aquí.
13. **Foto:** el permiso de línea existe (`fotos-privadas.ts:137`); falta cortar el acceso del negocio 30 días después de terminar y comprobar que la foto es de quien la sube.
14. Los pendientes de encargo se cuentan aparte de los del día; nunca se aceptan solos; sin alcohol; «Volver a pedir» exige personalizar otra vez; recibo al cobrar; disputa con la fecha prometida.
15. **Recortes:** la parte que se cobra al aceptar es un dato fijo en 100 (check), sin pantalla; campos de texto y foto, máximo 2 por producto; Analítica solo separa encargos; efectivo apagado de fábrica.

**Datos:** `operations.kind` sigue igual ('order' y 'hold'). Tablas nuevas con RLS: `item_encargo`, `encargo_settings`, `operation_encargos` (fecha, prep_from, cancel_until, cobro_pct),
`operation_line_encargo` (campo, texto, media_id). Flag por ciudad `productos.encargos`. **Vuelta atrás:** la app anterior enseñaría «En cocina» un encargo futuro: antes, apagar el flag y dejar terminar los vivos.

**Piezas (en serie salvo que se diga):** 1 base y motor `lib/encargos.ts` (Opus) → 2 Comida, servidor (Opus) → 3 pantallas de Comida, panel y equipo (Sonnet) a la vez que 4 Tiendas, servidor (Opus) → 5 pantallas de Tiendas (Sonnet).

## P-2b: entrega de encargos (después de P-2, antes de P-3)
Con el repartidor propio del negocio y el respaldo que ya existe. Su plan se revisa aparte antes de construir; lo que ya se sabe:
- **Dirección:** la de la persona, comprobada contra la zona del negocio **al elegirla**, no al pagar; se puede cambiar hasta `cancel_until`.
- **Hora prometida:** franja del día elegido, sumando el viaje; la preparación termina antes. La oferta al repartidor sale el mismo día, no al aceptar.
- **Cargo de envío:** se ve antes de pagar y se cobra con el total al aceptar; si el negocio no puede entregar, se devuelve entero.
- **Llegó dañado o no llegó:** foto en la ayuda del pedido el mismo día; el negocio repone o devuelve, y si no contesta decide el equipo. Quién paga (negocio, repartidor o respaldo) sale de la prueba de entrega.
- **Respaldo:** qué servicio lleva un pastel o flores sin dañarlos se comprueba antes de permitirlo; lo que no se pueda, solo con repartidor propio.

## Punto de unión con otras categorías
`lib/encargos.ts` recibe negocio y líneas y no nombra ninguna categoría. Para usarlo desde Fiestas (carril Servicios) hacen falta: productos con precio en esa categoría, su fila en
`item_encargo` y `encargo_settings`, la llamada al motor desde su flujo de pedido y las pantallas compartidas de P-2. Nada se copia.

## No entra
Cotizar un pastel sin precio (P-5); DoorDash para encargos; anticipo parcial (decisión DB: se cobra todo al aceptar);
archivos PDF o vector; número de invitados y presupuesto (subcategoría 44, P-5).

## Punto de unión con Auto
El editor del producto vive en `acciones-menu.ts`, que cambia CA-7. Los campos de encargo se guardan en una acción propia y una tabla propia
(`item_encargo`), y la entrada en el editor se pone cuando CA-7 esté en main.

## Costo
2.5 a 3 días y unos 20 % de los tokens de la semana (estimado, no medido).
