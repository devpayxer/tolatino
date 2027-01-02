# Comida · motor de la ayuda, la devolución al momento y pasar a recoger (1 ene 2027; NA, NG, NN, EA)

Solo servidor y base; las pantallas van después. Todo nace apagado, por ciudad, y con los interruptores apagados lo de hoy queda igual. Migraciones 1513 a 1519.
**Costo estimado: 15 % de los tokens de la semana** (C-3 entero se calculó en 22 %) y unas 8 a 10 horas en serie. Estado de cada regla: **D** decidida, **P** propuesta, **T** técnica.

## Lo que ya existe (leído en el código; rutas desde `apps/web/lib/`)
| Pieza | Ya está | Falta |
|---|---|---|
| Ayuda | Una por pedido, un motivo, platos por nombre, plazo y paso al equipo (`ayuda.ts:22-145`; 0031, 0598) | Qué pasó, cuántos y foto por plato |
| Devolver | Anotar y luego Stripe, con llave fija y barrido; la comisión vuelve en proporción (`cobros.ts:1179`, `:1278`, `:1388`) | Que la pida el servidor solo |
| Tope del cobro | Duda, disputa, banco y lo que queda (`cobro-queda.ts:12-26`; `refunds_tope`, 0617) | Nada |
| Cuenta del plato | Impuesto y cupón (`pedir.ts:779-782`, `dinero-comun.ts:45`) | Repartirla por plato |
| Costo para el negocio | Lo que salió y la comisión que volvió (`VOLVIO`, `cobros.ts:2044`) | Nada |
| Pagarle al negocio | Transferencia con llave y reintentos (`drive-dinero.ts:335-400`) | La del reclamo ganado |
| Colas | Caso, plazo y nadie decide lo suyo (`colas.ts`, `su-persona.ts`, `caso_partes`, 1377) | Dos colas nuevas |
| Cancelar | Candados cobros → pedido (`pedido-cancelar.ts`) | Pasar a recoger |
| Cierre del día | «Devuelto» en una línea (`cierre-dia.ts:71-121`) | «Al momento» aparte |

## Comparado (BU)
- **DoorDash:** el resultado trae monto, destino y fecha; la tienda tiene 14 días para reclamar. Se toma. No se toman las 24 horas del cliente ni explicar el «no».
- **Instacart:** el plato queda en $0 en el recibo, y ofrece otra salida antes de cancelar. Se toma. **Walmart y 7-Eleven:** cuántos y qué pasó por artículo, con el monto antes de enviar. **Grubhub:** «¿Se resolvió?». (Capturas de `referencia/recorridos-comida.md`, 4, 4b y 5.)

## Tablas
| Migración | Qué |
|---|---|
| 1513 | `help_request_items`: solicitud, línea del pedido, cantidad, qué pasó, cuál, nota, foto y monto. `help_requests`: `solved`, `solved_at`. Interruptores `comida.ayuda_por_plato`, `comida.devolver_al_momento`, `comida.pasar_a_recoger`, y los valores de Configuración |
| 1514 | `instant_refunds`: una por solicitud; cobro, devolución, persona, tarjeta (huella), monto, plazo de reclamo ya fijado y estado. `instant_blocks`: a quién se le quitó, quién y por qué |
| 1515 | `refund_claims` (uno por devolución) y `refund_claim_payouts` (lo que se le manda al negocio, solo inserción) |
| 1516 | `health_reports`, aparte de la ayuda. Colas `reclamo` y `salud`, con su plazo, en `caso_partes` |
| 1517 | `pickup_switches`: una por pedido, con el envío y la propina que ya no se pagan. Los montos del pedido no se tocan: la base los congela (0434) |
| 1518, 1519 | Reserva para lo que salga de la revisión |

**Quién lee cada una (RLS):** platos de la ayuda: quien pidió, el negocio y el equipo. Devolución al momento y bloqueos: solo equipo y sistema; el negocio lee lo suyo por una función que no trae la huella, el límite ni la causa. Reclamo y su pago: negocio, equipo y sistema, **nunca el cliente**. Salud: quien la mandó, el equipo y el sistema, **nunca el negocio**. Ninguna entra en la lectura de informes. Todas se declaran en `rls.json` y `mapa-de-datos.json`.

## Reglas (cada una es una prueba)
| # | Regla | |
|---|---|---|
| **A1** | Cada plato se pide por su línea, con qué pasó y cuántos: nunca más de los que pidió menos los ya devueltos. Lo devuelto antes sin decir el plato lo topa el cobro. Foto obligatoria en «es otro», «frío o mal hecho» y «dañado» | D |
| A2 | El monto lo calcula el servidor: plato con sus opciones, menos su parte del cupón, más su impuesto, con las funciones de `pedir.ts`, el impuesto que guardó cada línea y la regla del alcohol. Los centavos se reparten en orden fijo: todos los platos juntos suman exacto lo pagado por platos. Envío, propina y cargos no entran | T |
| A3 | «Le falta algo» y «tamaño equivocado» no llevan monto: lo pone el negocio | D |
| A4 | `reason` e `items` de hoy se siguen llenando: el panel actual no cambia | T |
| **B1** | Al momento solo si se cumple todo: tarjeta cobrada, pedido entregado o recogido hace 7 días o menos, platos enteros, una foto por plato y hasta $15 con impuesto. En «no llegó», la foto es de lo que sí llegó | D; 7 días, el de hoy |
| B2 | Hasta 2 cada 30 días por persona; sus cuentas unidas cuentan como una. La misma tarjeta en otra cuenta también cuenta | D; tarjeta, P |
| B3 | Cuenta la que está en camino; la que el banco no aceptó no gasta cupo | P |
| B4 | Si ya hubo otra devolución de ese cobro, o hay una en camino, en duda o en disputa: contesta el negocio | P |
| B5 | Tampoco al momento: pedido de quien es dueño o del equipo de ese negocio, persona suspendida o a la que se le quitó, encargo, Fogón, semana, mayoreo, alcohol, o entrega de DoorDash sin cuenta cerrada | P |
| B6 | La foto es de quien pide, subida para esta ayuda, sin usar antes (tampoco la misma imagen) y no retenida en revisión. Si no, contesta el negocio | P |
| B7 | La respuesta al cliente solo dice «al momento» o «contesta el negocio», con el mismo texto sea cual sea la causa. Antes de enviar no se promete. La causa queda solo para el equipo | D |
| B8 | La paga el negocio con la devolución de siempre: su parte sale de la cuenta que cobró y la comisión vuelve en proporción | D |
| B9 | Tope, veces, días, plazo de reclamo e interruptor en Configuración, con auditoría. Un cambio vale para las nuevas | D |
| B10 | La solicitud queda contestada por el sistema en la misma transacción (abierta, el barrido la pasaría al equipo). Hecha la devolución, suma lo devuelto; fallida, aunque sea días después, vuelve a abrirse para el negocio con plazo nuevo. El negocio recibe un aviso con lo que le cuesta y hasta cuándo puede reclamar | P |
| **C1** | Un reclamo por devolución, hasta 14 días desde que se devolvió, con motivo. Solo quien devuelve dinero hoy: el dueño (permiso de Cobros) | D; quién, el de hoy |
| C2 | Decide una persona del equipo que puede aprobar dinero, de esa ciudad, y nunca sobre lo suyo ni su negocio. Siempre contesta al negocio | D |
| C3 | Tres salidas: la paga el negocio, la pone To'Latino o fue DoorDash. En las dos últimas el negocio recibe **lo que de verdad le costó**, una sola vez y por transferencia nueva: lo que salió menos la comisión que volvió, y con DoorDash la parte que se le cobró aparte. Si no salió de su saldo, $0. Nunca se le cobra al cliente | D |
| C4 | Se paga una sola vez, solo si la devolución se hizo, y espera si el cobro tiene una disputa abierta | T |
| C5 | Si fue DoorDash, lo que puso To'Latino queda además anotado como gasto que se le pide a DoorDash | P |
| C6 | El cliente no ve nada del reclamo: ni aviso, ni recibo, ni ayuda, ni los pasos del pedido. La exportación de sus datos tampoco lo trae; la del negocio sí | D; exportación, P |
| **S1** | Alergia, malestar o algo en la comida va directo a una persona, primero en la cola, con o sin otra ayuda abierta. Dice que ante una emergencia se llame al 911 | D; 911, P |
| S2 | El negocio no la ve ni recibe aviso: la base no se la enseña. La leen quien la mandó y el equipo de esa cola, con motivo y constancia, y nunca sobre lo suyo o su negocio. Entra en exportar y borrar la cuenta | D; lecturas, P |
| S3 | Nunca se resuelve sola ni con dinero automático | D |
| **E1** | Pasar a recoger: pedido de comida a domicilio, sin repartidor, sin salir, sin DoorDash pedido ni un reparto de DoorDash ya fijado, y con el negocio aceptando recoger y abierto a esa hora | D; hora, P |
| E2 | Al confirmar se mira todo otra vez, con el pedido bloqueado. Las ofertas a repartidores se cierran ahí mismo, y aceptar una exige que siga siendo a domicilio | D |
| E3 | Vuelven el envío y la propina. Sin cobrar: baja lo retenido. Cobrado: devolución con llave fija. En efectivo: se cobra menos, si el negocio acepta efectivo al recoger. El pedido guarda sus montos; cobro, recibo, panel y cierre restan lo que dice `pickup_switches` | D; cómo, T |
| E4 | El cliente sigue pagando el cargo de servicio. Si el monto cambió desde lo que vio, no pasa nada y se le enseña el nuevo. Una sola vez, sin vuelta a domicilio | P |
| E5 | El negocio recibe aviso y deja de tener la dirección: sale del pedido, no solo de la pantalla. El código de entrega se anula y se recoge como cualquier pedido | D; dirección, P |
| E6 | No si lleva alcohol, es encargo, o el cobro está en duda o en disputa | P |
| **F1** | «¿Se resolvió?»: sí o no, una vez, solo quien pidió. «No» lo pasa al equipo por el camino de hoy | D |
| F2 | El recibo da por plato lo devuelto y lo que quedó pagando. Lo devuelto sin decir de qué plato sale en su propio renglón | D |
| F3 | «Devuelto al momento» sale aparte en el cierre; el total no cambia. Lo que To'Latino le repone al negocio va en otro renglón, el día en que se paga | D; lo repuesto, P |

## Dinero y carreras
- **Orden de candados, el que ya usa el código:** con la solicitud ya creada, solicitud → cobros → pedido. Al crearla, persona → tarjeta → cobros → pedido → solicitud nueva (`pedirAyuda` se reordena). Se relee todo, se anota, se guarda y solo entonces se llama a Stripe, con llave fija por solicitud, por reclamo y por pedido. La llave nueva se enseña a las tres funciones que cierran y dan por fallida una devolución (`cobros.ts:1315`, `:1458`, `:1464`).
- **El pago del reclamo** tiene intención y resultados aparte. Stripe olvida la llave a las 24 h: pasadas 20, se busca la transferencia antes de repetirla, como hace Drive.
- **El negocio acepta (se cobra) mientras el cliente pasa a recoger:** la captura lee el monto antes de llamar a Stripe (`cobros.ts:205`). Si cobró el total viejo, la diferencia vuelve sola con la llave de ese cambio, al anotar la captura o en el barrido.
- **Dos toques, o dos teléfonos:** el segundo encuentra la misma solicitud y recibe el mismo resultado. Dos pedidos a la vez de la misma persona: el candado de persona deja pasar solo los que quepan en el límite.
- **Negocio sin saldo:** el cliente recibe igual; su cuenta queda en negativo y se recupera como hoy, con la alerta que ya existe (`saldo-conectadas.ts`). No cambia el camino ni se le dice al cliente.
- **Stripe no contesta:** queda «en camino» y el barrido la termina con la misma llave. **Dice que no, o falla días después:** pasa al negocio con plazo nuevo; si ya se pagó un reclamo, alerta al equipo; no se le descuenta solo.
- **Cancelar y reclamar a la vez:** quien llega segundo relee. Un pedido cancelado no abre devolución al momento, y uno con ayuda por platos ya está entregado y no se cancela. Cancelar y pasar a recoger: gana el primero.
- **Un repartidor acepta mientras el cliente pasa a recoger:** los dos bloquean el pedido. Si aceptó antes, no cambia nada y se le dice; si no, su oferta ya está cerrada.
- **El negocio devuelve a mano mientras entra la del momento:** mismo candado del cobro. La segunda ve lo que queda y nunca se pasa del cobro.
- **Cuentas unidas:** se cuenta por la cuenta que queda y unir espera el mismo candado. Lo ya hecho se suma; ni unir ni borrar la cuenta quita el límite o un bloqueo (queda la huella de la tarjeta).
- **Negocio vendido:** la devolución sale de la cuenta que cobró ese pedido y ahí vuelve lo del reclamo. Platos, fotos, avisos y reclamos miran de quién era el pedido (`operacion_de_dueno_anterior`, 1475): quien compró no ve ni reclama lo anterior; quien vendió lo pide por Soporte y lo abre el equipo.
- **Disputa del banco por lo mismo:** abierta antes, no hay devolución al momento. Abierta después, rige lo de hoy (la pone To'Latino, BJ) y la devolución va como prueba. El pago del reclamo espera a que cierre.
- **Apagar el interruptor:** no hay nuevas; las hechas se terminan, se reclaman y se deciden.

## Abuso
Límite por persona y por tarjeta (B2), fotos sin repetir (B6) y nadie en su propio negocio (B5). El caso enseña el historial del cliente, del negocio y de quien llevó el pedido. El equipo puede quitarle a alguien la devolución al momento, con motivo y auditoría: sigue teniendo la ayuda normal. Del lado del negocio, el caso enseña cuántos reclamos ha ganado, para ver si se repite con el mismo cliente.

## Cruce con C-5b (no se construye aquí)
C-5b cobrará al negocio la disputa perdida «menos lo ya devuelto». Queda una función por pedido con lo devuelto al momento y lo que puso To'Latino. C-5b la usará con dos reglas: lo devuelto al momento se resta, y un plato cuyo reclamo ganó el negocio no se le cobra otra vez.

## Se reusa y se descarta
- **Se reusa:** los dos pasos de devolver, `refunds_tope`, `bajarLoRetenido`, las colas, el envío de dinero de Drive, el plazo de la ayuda y el aviso de devolución.
- **Se descarta:** crédito en vez de dinero (NN). Devolver sin tocar al negocio cuando gana (`keep_transfer`): la base solo lo deja tras un reverso de DoorDash, y además el dinero ya salió. Guardar la salud como un motivo más: el negocio lee esa tabla y solo cabe una por pedido. Cambiar el total de un pedido ya cobrado: se ve como devolución, igual que las demás.

## Piezas, en serie
1. Ayuda por plato y su monto (A, F2). 2. Al momento (B, F1). 3. Reclamo y pago al negocio (C). 4. Salud (S). 5. Pasar a recoger (E). 6. Cierre, Configuración, textos ES y EN, `docs/ayuda/` y mapa de datos (F3, B9). Cada una con sus pruebas; un guardián con su «al revés» para el dinero al momento, otro para el reclamo, otro para salud y otro para pasar a recoger. Revisión de otro modelo en una ronda, con dos miradas.

## Revisión
Leído por un ayudante de otro modelo, en una ronda y dos miradas: 14 puntos, todos atendidos aquí. Cambió el plan en los montos congelados del pedido, la carrera con la captura, quién lee cada tabla, la devolución fallida y el costo con DoorDash. Nada se ha construido ni probado.

## Por confirmar con quien organiza (si no hay respuesta, va lo escrito)
1. El límite cuenta también por tarjeta (B2).
2. Con otra devolución anterior del mismo pedido, contesta siempre el negocio (B4).
3. Salud va en tabla aparte y el negocio no se entera por la app; si hay que avisarle, lo hace una persona del equipo (S2).
4. Un pedido que ya nació con el reparto de DoorDash fijado no puede pasar a recoger (E1). Deja fuera a los negocios que usan DoorDash de respaldo; abrirlo es otra pieza.
5. En una devolución parcial, la comisión y el cargo de servicio salen de To'Latino en proporción (DF). Al pasar a recoger un pedido ya cobrado, eso le cuesta a To'Latino una parte de los dos, aunque solo vuelvan envío y propina; sin cobrar, no. Se acepta la diferencia.
