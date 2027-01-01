# Comida · parte 4: pedir y cocinar mejor, y cierre (30 dic 2026; MH, KZ, EA)

Lista cerrada: resto de C-7a, C-7b, C-4b, piezas 9 y 10 de C-6, y C-12. Fuera: alcohol y DoorDash. Migraciones 1500 a 1519. Todo nace apagado, con interruptor por ciudad. Costo: cerca del 50 % de los tokens de una semana (cifra de KZ).
Reglas, dinero, permisos, acciones, avisos, Super Admin y pruebas van primero; las pantallas esperan el dibujo «Limpio» y el OK del fundador.

## Lo que ya existe (leído en el código, sin recorrerlo; rutas desde `apps/web/`)
| Pieza | Ya está | Falta |
|---|---|---|
| Otro día | Próxima apertura, topes por día y por media hora (`lib/apertura.ts:26`, 1390) | Nada |
| Propina | A domicilio: 15, 18, 20 % u otra (`lib/pedir.ts:749`) | Al recoger; después de entregado |
| Repetir | Copia las líneas al carrito desde el detalle (`Pedido.tsx:272`, `lib/pedidos.ts:616`); en Mi cuenta solo abre el menú (`cuenta/pedidos/Pedidos.tsx:84`) | Un toque desde la lista, diciendo qué cambió |
| Otra persona | No existe | Todo |
| Envío | Un radio y un precio (`delivery_settings`, 0023); una sola regla de zona (`lib/zona-llega.ts`) | Precio por distancia |
| Carteras | El cobro ya acepta cualquier método de Stripe sin salir de la app (`lib/pagos/pasarela.ts:329`); todo pide una tarjeta guardada | Apple Pay, Google Pay y Cash App |
| Ticket | Hojas del Fogón y de turnos (`app/panel/Fogon.tsx:167`) | El de un pedido normal |
| Estaciones | No existen | Todo |
| Tope por franja | Otro día (1390) y paradas del camión (1433) | Los pedidos de hoy |
| Cierre del día | «Cerrar por hoy» con los pedidos vivos (`lib/cerrar-hoy.ts`) | El resumen del día |
| Combos y libras | Base, editor, hoja y función del precio (`lib/combos.ts`, `lib/linea-menu.ts`, 0853, 0854). La petición de alergia ya va con el pedido | **Cobrarlos:** hoy están frenados (`lib/pedir.ts:261`) |
| Informes | Lo más pedido en 30 días (`lib/menu-ventas.ts`) | Por hora, día y canal |
| Clientes | Lista con búsqueda (`app/panel/Pedidos.tsx:572`) | Cuánto y cada cuánto pide, y notas |

## Comparado (BU)
- **DoorDash:** regalar un pedido, con el teléfono de quien recibe para poder encontrarlo ([ayuda](https://help.doordash.com/en-us/consumers/article/gifting-faq)). Se toma, sin mandarle mensajes.
- **Uber Eats:** repetir desde la lista y propina después de entregar. Es lo conocido de la app; no se encontró una página suya que lo confirme.
- **Toast:** cada plato va a su estación y una pantalla final los junta ([estaciones](https://doc.toasttab.com/doc/platformguide/adminRoutingToPrepStations.html), [final](https://doc.toasttab.com/doc/platformguide/adminUsingExpo.html)). Se toma. El tope por 15 minutos viene del plan EA.
- **Square:** el cierre sigue el día del negocio (puede empezar a las 6 AM) y no cuenta lo abierto ([cierre](https://squareup.com/help/us/en/article/6594-end-of-day-reporting-with-square-for-restaurants)). Se toma.

## Reglas (cada una es una prueba)
| # | Regla | Estado |
|---|---|---|
| P1 | Propina al recoger: opcional, con tarjeta, sin nada marcado de entrada. Es del negocio. Mismos porcentajes de hoy | Decidido (EA); sin marcar, propuesta |
| P2 | Propina después: solo entregado o recogido, pagado con tarjeta y sin DoorDash. Una por pedido, de $1 a $100, hasta 7 días | EA; los topes, propuesta |
| P3 | Sin comisión ni cargo de servicio sobre la propina; el costo del banco lo pone To'Latino (BJ) | Decidido |
| P4 | La de una entrega se marca para el repartidor que la llevó (BA). En efectivo sigue JR | Decidido |
| P5 | Si se devuelve el pedido entero, vuelve también la propina de después | Propuesta |
| R1 | Repetir usa precios y platos de hoy y dice qué cambió o ya no está. Nunca cobra solo: lleva a pagar | Propuesta |
| O1 | Otra persona: nombre, teléfono y nota corta. Los ven quien pidió, el negocio y el repartidor de ese pedido. El recibo y los avisos van a quien pagó | Propuesta |
| O2 | A la otra persona no se le escribe. Sus datos se borran a los 30 días de cerrado, y entran en exportar y borrar la cuenta | Por decidir; recomendado así |
| Z1 | Hasta 5 tramos de millas, cada uno con su envío y su mínimo; valores libres. Sin tramos, todo sigue igual | EA; 5, propuesta |
| Z2 | La distancia es la de hoy, en línea recta, medida por el servidor. Más allá del último tramo no llega. «Gratis desde» sigue valiendo | Propuesta |
| W1 | Las carteras usan el mismo cobro: retener al pedir y cobrar al aceptar. Cash App se retiene 7 días: lo que pueda esperar más no la ofrece | BT; límite de Stripe |
| W2 | Una cartera sirve para ese pago y no queda guardada. Cada una con su interruptor. Producción espera la cuenta real y registrar el dominio | Propuesta |
| E1 | Cada plato va a una estación; sin estación, a «General». El pedido está listo cuando lo dice una persona, no solo porque acabaron todas | Propuesta |
| E2 | La cocina ve platos, notas y alergia; nunca teléfono, dirección ni dinero | Propuesta |
| T1 | Tope de pedidos o de platos cada 15 minutos. Lleno: el cliente ve la primera hora con sitio; nunca se rechaza después de pagar. Con candado | EA |
| T2 | Lo que ya está aceptado no se mueve al cambiar el tope | Propuesta |
| D1 | El cierre sale de los pedidos, no se escribe a mano: vendido, impuesto, propinas, efectivo por entregar, comisión y devuelto. Lo que siga abierto se dice aparte | Técnica |
| D2 | El día empieza a la hora del negocio (de fábrica, 4 AM). Una devolución posterior cuenta en su propio día | Propuesta |
| C1 | El precio de un combo o de unas libras sale solo de `lib/linea-menu.ts`; el pedido guarda las partes. Iguales al centavo en pantalla y servidor | Decidido (C-6, 7) |
| C2 | Cada parte descuenta su inventario y vuelve una vez si el pedido no sigue. Apagar el interruptor no toca los pedidos hechos | Decidido (C-6, 10) |
| I1 | Informes, estaciones, tope y combos son de Pro. El ticket impreso, no | Decidido (EA) |
| N1 | Notas: solo quien lleva Clientes. El cliente no la ve en su página, sí en su exportación | Panel nuevo |
| N2 | Un cliente se ve con sus pedidos en ese negocio, nunca con los de otro | Técnica |
| $1 | Comisión 10 % y cargo de siempre (LB) | Decidido |

## Casos límite
La última hora libre la piden dos a la vez · el tramo cambia entre ver y pagar («el precio cambió») · una parte del combo se agota mientras se paga · el negocio deja Pro con un combo en el carrito · la propina de después sin respuesta del banco: no se cobra dos veces ·
propina de un repartidor que ya no trabaja allí · repetir un encargo, un Fogón o una semana: va a su propia pantalla · cambio de hora y horario que cruza la medianoche en topes, cierre e informes · quien paga borra su cuenta con un pedido vivo para otra persona ·
la cartera se cierra a mitad: no hay pedido ni dinero retenido · estación borrada con platos dentro: pasan a «General».

## Pantallas que faltan (las dibuja la sesión principal)
**Cliente:** (1) pagar: propina al recoger, «Es para otra persona», envío según distancia, carteras; (2) pedido: propina después; (3) Mis pedidos: repetir, con lo que cambió; (4) elegir hora: horas llenas; (5) recibo: combo con sus partes, libras y propina.
**Negocio:** (6) ticket; (7) Cocina por estación y pantalla final; (8) crear estaciones y repartir platos; (9) tope por franja; (10) tramos de envío; (11) cierre del día; (12) informes; (13) ficha del cliente con su nota.
**Super Admin:** (14) ajustes de pedidos y entrega de un negocio; (15) interruptores y topes; (16) Transacciones: propina de después y cartera usada.

## Piezas, en serie
1. Combos y libras en el cobro (1500). 2. Propinas (1501, 1503). 3. Otra persona y repetir (1502). 4. Tramos de envío (1504). 5. Estaciones, ticket y tope (1505, 1506). 6. Cierre, informes y notas (1507, 1508). 7. Carteras (1509). 8. Super Admin (1510), ayuda ES/EN y revisión de dos miradas.
Guardianes, cada uno con su «al revés»: comboCobradoCompleto, propinaUnaVez, recibePrivado, envioPorDistancia, cocinaSinDatos, carteraSinPedidoSuelto, notaClientePrivada. El tope sin pasarse lo cierra la base (1506) y lo prueba c4b-franja-base.

## Cómo quedó (31 dic)
El motor está construido, probado y apagado: 1500 a 1510. Pantallas: ninguna; el fundador no aprueba diseño nuevo por ahora. Lo cambiable:
- **Cierre (D1, D2):** lo cobrado por la app cuenta el día en que el pedido se cerró, también si se canceló con el cobro hecho. Lo devuelto cuenta el día en que volvió, o el del cierre si volvió antes.
- **Pastel a la medida (Z1):** la distancia cambia el envío. El mínimo es el más bajo de los tramos, porque el precio lo puso el negocio.
- **Propina de después:** no es «el cobro» del pedido. Soporte y Colas no la eligen para devolver, y devolverla deja el pedido como pagado. Se devuelve entera, desde Transacciones.
- **Cash App:** apagada. Stripe la admite con reparto al negocio; falta probar la comisión con la cuenta real. Solo pedidos de hoy y sin alcohol.
- **Al conectar pantallas:** pagar manda `pago.cartera` con la que se usó; al volver de Cash App se reenvía el mismo pedido con la misma clave; una cartera no se ofrece para guardar.
