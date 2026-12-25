# Intentos con tarjeta (ADM-50, decisión VII, 24 dic)

**Qué pasaba.** En Patrocinio, si el banco rechazaba la primera tarjeta, la segunda también salía rechazada hasta salir de la pantalla: la llave del cobro
era la misma y Stripe repite durante un día lo que contestó a una llave. En los demás motores la llave ya llevaba la tarjeta, pero volver a probar **la
misma** (ya con fondos) repetía el «no», o la pantalla estrenaba clave tras cualquier fallo.

**Con quién se comparó (BU).** DoorDash y Uber: tras un rechazo se cambia la tarjeta en la misma hoja y se vuelve a tocar «Pagar»; nunca se rehace el pedido.
Stripe: una llave por intento, la misma llave solo para repetir por un corte. De las primeras se toma no salir de la pantalla; de Stripe, la regla de llaves.

## La regla (una función: `lib/pagos/intento-tarjeta.ts`, dentro de `retener` y `retenerPlataforma`)
| Qué pasó con el intento | El siguiente toque |
|---|---|
| El banco dijo que no | Intento nuevo, llave nueva (`-r1`, `-r2`…), con la misma tarjeta o con otra |
| Doble toque, o se cortó la red | El mismo: misma llave y mismos datos; Stripe contesta lo que ya hizo |
| El banco pide confirmar (3-D Secure) | El mismo cobro, hasta que confirme, rechace o venza |
| Se retuvo y se soltó (la reserva no se guardó) | Intento nuevo |
| El banco confirmó y ahora va otra tarjeta, otro monto u otra pregunta de «Algo más» | Lo confirmado se suelta y es otro intento; lo que se anota retenido es lo que el banco autorizó |
| No contestó y ahora va otra tarjeta, otro monto, u otro día | Se pregunta a Stripe por el dato del intento: rechazado → sigue; retenido → se suelta y sigue; no se sabe → «espera un par de minutos», sin cobrar |

Cada intento queda en `card_attempts` (1143): llave, pago, número de intento, tarjeta (solo su id), monto y cómo terminó. Nada se borra.

## Dónde aplica
Patrocinio de negocio y de evento, pedidos, mercado, apartados, layaway, boletos, y los depósitos de citas, visitas, viajes, fiestas, noche, inscripciones, eventos
privados, mudanzas y estimados. En las pantallas de reserva la clave ya no cambia tras un fallo: dice de qué pago es, y de los intentos lleva la cuenta el servidor.
**No aplica** a lo que se cobra sin la persona delante (Pro, planes, rentas, renovaciones, tramos): ya lleva su intención anotada y su propia cuenta de intentos.

## Cómo se comprueba
Guardián `intentoConTarjeta` y su «al revés»; `pruebas/e2e/intento-nuevo.cjs` (la regla contra un Stripe que recuerda sus llaves, el simulador, y las dos pantallas).
Costo: medio día.
