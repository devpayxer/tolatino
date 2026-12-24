# FI-1a de Fiestas · P5: devolver aunque al negocio no le alcance (plan de una página)
Decisión GO, 3. **Es un plan: nada de esto está construido.** Reglas en `fiestas-fi1a.md` (P5). Se abre cuando estén en `main` P-3 y «lo vivo» 2 de Productos, que tocan `lib/cobros.ts`.
Comparado con (de memoria de su ayuda pública; se vuelve a leer antes de construir): Airbnb devuelve al huésped cuando cancela el anfitrión y se lo cobra al anfitrión de sus pagos siguientes; Peerspace, igual con el espacio.
De las dos se toma: el cliente no espera a que el negocio tenga saldo, y la deuda es del negocio, con su cuenta a la vista.

## Cuándo y cuánto
| Regla | Cómo |
|---|---|
| 1 | Solo si falló o canceló el negocio: `cancel_reason` `negocio` o `no_llego`. Cancelar a tiempo, «no estaba» o «sin culpa de nadie» no adelantan: siguen como hoy (alerta al equipo) |
| 2 | Solo el depósito, y solo si Stripe dijo que no por saldo. «Sin respuesta» no es un no: la devolución sigue en camino y adelantar pagaría dos veces |
| 3 | Adelanto = lo menor de: lo que falta por devolver; $500 por reserva; lo que quede de $1,500 pendientes por negocio. Los tres números, en Configuración |
| 4 | Lo que pase del tope queda anotado y se manda cuando el negocio tenga saldo. Al cliente se le dicen los dos montos: el que ya va y el que falta |
| 5 | Al pasar de $2,000 adelantados en el mes, un aviso al equipo de dinero, uno por mes. No frena nada |

## Cómo se mueve el dinero
1. La devolución normal falla por saldo: queda `failed`, como hoy.
2. En una transacción: candado del negocio (`adelanto:<negocio>`), se mira otra vez lo devuelto y lo pendiente, se escribe el asiento y la devolución nueva con `keep_transfer` y llave `fad-<número>`. La paga To'Latino; la transferencia del negocio no se toca.
3. Se manda después de guardar. Si el proceso se corta, el barrido la termina con su misma llave.
4. Se recupera revirtiendo **la transferencia de ese mismo depósito** cuando el negocio tenga saldo: nunca la de otro cliente, que se quedaría sin su devolución. Cada recobro es otra fila.
5. Si al fallar el adelanto Stripe dice que no, el asiento se compensa con otro asiento: el libro no se corrige.

## La base
- `negocio_adelantos` (solo inserción): negocio, ciudad, operación, motivo (`adelanto_devolucion` o `disputa`, para Productos), monto, llave de origen única. `negocio_adelanto_cobros`: lo recuperado. Lo pendiente se calcula, no se guarda.
- `refunds_conserva_drive` hoy solo deja `keep_transfer` después de un recobro de DoorDash. Se le suma un caso: que exista el asiento de ese cobro, de ese monto, en la misma transacción. Lo demás, igual.
- RLS desde el primer día: el negocio ve lo suyo; el equipo, con permiso de dinero; el cliente, nada de la deuda.

## Pantallas
- Cliente: «Te devolvimos $500. Faltan $300: salen en cuanto se cobren al negocio.» Nunca una fecha que no se sabe.
- Panel › Dinero: lo que debe, de qué fiesta, y lo recuperado. Super Admin › Dinero: lista, total del mes y topes.

## Reparto
Productos: el enganche «sin saldo» en `ejecutarDevolucionPago`. Fiestas: `lib/adelanto-devolucion.ts`, la migración, el caso «sin saldo» del simulador, las pantallas y la ayuda.

## Comprobaciones (cada una, una prueba)
Sin saldo con $300, $500 y $800 · dos fallos del mismo negocio a la vez no pasan de $1,500 · el mismo fallo dos veces adelanta una · sin respuesta no adelanta · cancela el cliente, no adelanta · se corta antes de mandar · se recupera en dos partes ·
nunca se revierte la transferencia de otra reserva · una disputa del mismo cobro no paga dos veces · otro negocio no lo ve. Guardián con su «al revés» y revisión de dos miradas.

## Falta saber antes de escribirlo
En el modo de prueba de Stripe: qué código da una devolución con la cuenta del negocio en cero, y si revertir la transferencia de un cobro ya devuelto por la plataforma se acepta. Si no se acepta, el paso 4 cambia. Costo: 1 a 1.5 días.

## Acordado con Productos (24 dic; donde choque con lo de arriba, manda esto)
1. **Enganche:** Productos lo pone en `fallarDevolucionPago` (por ahí pasan todos los «no»), después de guardar `failed` y solo con el código de falta de saldo. Llama a `adelantarSinSaldo({ devolucion, pago, operacion, codigo }): Promise<{ adelantado, falta } | null>`; null = no toca. Llamarla dos veces adelanta una.
2. **Nunca sale más que lo pagado:** la original queda `failed` y el equipo puede repetirla o marcarla resuelta a mano. Prueba: adelanto de $500 en vuelo y alguien repite la de $800; en total, como mucho $800.
3. **La alerta al equipo se mantiene** mientras falte algo por devolver, y si el adelanto falla.
4. **Candados:** `adelanto:<negocio>` → `payments` → `operations`. No se invierte: el cierre de una disputa toma el cobro primero.
5. **Disputas (C-5b) usan el mismo libro:** cada asiento lleva `payment_id`, `motivo` se puede ampliar y los topes de $500 y $1,500 son del motivo de Fiestas, no de la tabla. Una sola pantalla de deuda.
6. **Negocio que se fue:** lo que no se recupera se enseña al equipo de dinero como pérdida, no como pendiente para siempre.
7. **Las dudas de Stripe se resuelven antes de escribir la migración:** pueden cambiar la tabla de lo recuperado.

Productos avisa con su commit cuando P-3 y «lo vivo» 2 estén en `main`.
