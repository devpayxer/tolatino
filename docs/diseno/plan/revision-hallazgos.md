# Revisión en pantalla: hallazgos

_Carril Revisión, 23 dic 2026, sobre `main` 204bd03, en una base local recién sembrada. No incluye nada de seguridad: eso va aparte. Las capturas quedan en la máquina de la revisión._

«Comprobación» la hizo otro modelo intentando refutar el hallazgo. Lo que no la lleva está sin comprobar.

## Eventos (primera parte)

### EVT-1 · La orden abre su carrusel «Muéstralo en la puerta» con un boleto ya TRANSFERIDO (tarjeta sin QR); el que sí entra queda fuera de pantalla · se nota

Dónde: /eventos/orden/B-9403, teléfono, ES, vecino 5705550122. Pasos: 1) comprar 2 generales + mesa VIP; 2) transferir un general y que lo reciban; 3) (opcional) cancelar el otro general; 4) volver a la orden. Se ve: «MUÉSTRALO EN LA PUERTA · SUBE EL BRILLO 1/3» y la primera tarjeta es «Entrada general · A TU NOMBRE · TRANSFERIDO», en blanco; la mesa VIP válida es la 3.ª. Debería verse: primero (o solo) los boletos válidos; los transferidos/devueltos al final o aparte, sin «A TU NOMBRE». Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:20-35,124 (orden de la lista, lib/boletos.ts:648). Repetido: dos cargas de la orden (con transferido+válidos y luego transferido+devuelto+válido).

**Comprobación:** Comprobado: captura y Orden.tsx:135 pinta todos los boletos sin envío, en el orden de la lista.

### EVT-2 · El recibo dice «DEVUELTO» aunque solo se devolvió una parte ($11.82 de $87) · menor

Dónde: /eventos/orden/B-9403 › Recibo, teléfono, ES, vecino 5705550122. Pasos: comprar 2 generales + mesa ($87); cancelar un solo general; abrir Recibo. Se ve: sello «DEVUELTO» en el recibo (la mesa sigue válida, total pagado $75.18). Debería verse: «PAGADO» o «DEVUELTO EN PARTE». Código: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx:166 (status = o.devuelto ? "DEVUELTO"). Repetido: dos aperturas de la orden/recibo.

**Comprobación:** Comprobado en Orden.tsx:166: cualquier devolución, aunque sea parcial, pone «DEVUELTO».

### EVT-3 · Con los boletos de $15 AGOTADOS, la ficha sigue diciendo «Desde $15 · cargos incluidos» (solo queda la mesa de $40) · menor

Dónde: /eventos/rev-fiesta-de-prueba-14?fecha=29, teléfono, ES, vecino 5705550872. Pasos: 1) agotar el único tipo de boleto dejando mesas libres; 2) abrir la ficha. Se ve: «Entrada general · AGOTADO · $15» y abajo/fijo «Desde $15 · CARGOS INCLUIDOS · Boletos». Debería verse: el precio más bajo que de verdad se puede comprar (mesa $40) o «Quedan mesas». Repetido: dos cargas de la ficha.

**Comprobación:** Comprobado: FichaEvento.tsx:136 toma el mínimo de todos los boletos, también los agotados.

### EVT-4 · Apartado vencido: al tocar Pagar el botón se apaga y el porqué sale arriba, fuera de la pantalla · se nota

Dónde: /eventos/pagar/{apartado}, teléfono, ES, vecino 5705550433. Pasos: 1) apartar los 2 últimos generales; 2) dejar vencer el apartado (adelanté expires_at por SQL solo de MI apartado + barrido) y que otra persona los compre/aparte; 3) bajar al final y tocar «Pagar $30». Se ve: el botón queda gris y nada cambia en pantalla (la página no sube); arriba, fuera de vista, «YA NO ESTÁN GUARDADOS · Se acabaron mientras pagabas. No se cobró nada. · Volver a elegir». Debería verse: subir a ese aviso o ponerlo junto al botón (como sí hace la tarjeta rechazada). Repetido: dos veces (generales con otra persona apartándolos; mesa con su existencia agotada). Código: apps/web/app/(app)/eventos/pagar/[apartado]/Pagar.tsx:60 (aviso arriba, sin scroll).

**Comprobación:** Comprobado: captura; Pagar.tsx:111 oculta el aviso junto al botón cuando `fin` es verdadero.

### EVT-5 · El panel se contradice: «VENDIDO 3 de 4» arriba y «Entrada general · $15 · 4 vendidos · AGOTADO» abajo (la 4.ª es una cortesía, que no se vende) · menor

Dónde: /panel/la-terraza-night/eventos?det=evt:14, teléfono, ES, 5705550366. Pasos: vender 3 generales de 4 y dar 1 cortesía. Se ve: VENDIDO «3 de 4», lista «3 de 4 boletos vendidos», BOLETOS «4 vendidos». Debería verse: «3 vendidos · 1 cortesía». Repetido: dos aperturas de la ficha del panel. Código probable: apps/web/app/panel/EventosPanel.tsx (bloque BOLETOS, sold_n de ticket_stock incluye cortesías).

**Comprobación:** Comprobado en parte: arriba cuenta solo pagados y abajo usa los vendidos del inventario, que incluyen la cortesía.

### EVT-6 · En inglés, el aviso de cambio de fecha dice las fechas en español («New date: mié 30 dic · 10 PM (was mar 29 dic · 10 PM)») · se nota

Dónde: /eventos/orden/B-9405, teléfono, EN, vecino 5705550871. Pasos: comprar en inglés; el organizador cambia la fecha; abrir la orden en EN. Se ve: frase en inglés con «mié», «mar», «dic». Debería verse: «Wed Dec 30» (como el resto de la orden). Código: apps/web/lib/evt-cambios.ts:564 (diaCorto(..., true) fijo en español). Repetido: dos cargas de la orden en EN.

**Comprobación:** Comprobado en evt-cambios.ts:564: `diaCorto(…, true)` fija el español.

### EVT-7 · Orden con TODOS los boletos devueltos sigue diciendo «¡Listo, vas!», «Muéstralo en la puerta 0/1», paso «Muestra tu QR» y «Tus boletos valen igual» · se nota

Dónde: /eventos/orden/B-9406 y B-9403, teléfono, ES, vecinos 5705550872 y 5705550122. Pasos: comprar; cancelar todo (o «Devolución total» tras cambio de fecha); volver a la orden. Se ve: título «¡Listo, vas!», sección del QR con «0/1», línea de pasos «Día del evento · Muestra tu QR», Calendario/Cómo llegar, y la frase «Tus boletos valen igual, o te devolvemos todo» bajo «PEDISTE LA DEVOLUCIÓN TOTAL». Debería verse: «Boletos devueltos», sin QR ni pasos (como hace la orden de evento cancelado, ayuda «si-cambia-o-se-cancela»). Código probable: apps/web/app/(app)/eventos/orden/[num]/Orden.tsx (solo trata «cancelada», no «sin boletos válidos»). Repetido: dos órdenes distintas.

**Comprobación:** Comprobado: captura; Orden.tsx solo distingue cobro caído y evento cancelado.

### EVT-8 · Admin › ficha del evento: COMISIÓN $13.86 arriba y «comisión $8.18» en «Dinero por fecha» (y en el panel del organizador) para el mismo evento ya cancelado · se nota

Dónde: /admin/eventos/14 (computadora, ES, 5705550199) contra /panel/la-terraza-night/eventos?det=evt:14. Pasos: 3 órdenes ($157), cancelaciones del comprador, una devolución total por cambio de fecha y el organizador cancela. Se ve: BRUTO $157 · COMISIÓN $13.86 · DEVUELTOS $148.82; en la misma página «bruto $157.00 · comisión $8.18 · devuelto $148.82»; la retenida de verdad es $8.18 (157 − 148.82). Con $157 − $13.86 − $148.82 no cuadra (negativo). Debería verse: la misma comisión (la que de verdad quedó) en las tres puntas. Además arriba «BRUTO ... menos devuelto» en la lista de Eventos y «BRUTO $157» sin restar en la ficha. Repetido: dos cargas. Código probable: apps/web/lib/admin (suma de fee_cents de todas las órdenes sin restar lo devuelto).

**Comprobación:** Comprobado en boletos-admin.ts:123: suma `fee_cents` entero, sin restar la parte devuelta.

### EVT-9 · Panel tras cancelar el evento: «BRUTO $8.18 · EXTRAS $20 · DESCUENTOS −$3 · COMISIÓN −$8.18 · TE LLEGA $0»: extras y descuentos ya devueltos siguen sumando y el desglose no cuadra · menor

Dónde: mismo panel, teléfono, ES, 5705550366. Debería verse: extras/descuentos en $0 (o netos) como ya hacen mesas ($0) y boletos (0). Repetido: dos cargas. Extra: la cortesía que tenía teléfono pasa a decir «sin teléfono: la puerta la busca por nombre · QUITADA».

**Comprobación:** Visto en la captura del panel; el código no se siguió.

### EVT-10 · Plurales rotos en avisos de dinero: «1 boleto de la orden B-9403 se cancelaron», «1 órdenes devueltas», «1 pidieron devolución», «0 se quedan» · menor

Dónde: aviso al organizador (evt_devolucion), admin ficha («CANCELADO · Mal tiempo · 1 órdenes devueltas»), panel («1 pidieron devolución · 2 sin responder»). Repetido: textos de dos pantallas/avisos.

**Comprobación:** Comprobado: EventosAdmin.tsx:199 y acciones-eventos.ts:84 escriben el plural fijo.

### EVT-11 · La tarjeta que el banco rechazó queda guardada como PREDETERMINADA y sale preseleccionada en la siguiente compra (la buena no) · se nota

Dónde: pago de boletos, teléfono, ES, 5705550122. Pasos: 1) sin tarjetas, agregar 4000…0002 («Guardar para la próxima» encendido) y Pagar → rechazada; 2) agregar 4242 y pagar bien; 3) empezar otra compra. Se ve: «Visa ·· 0002 · Se cobra ahora»; en «Cambiar»: 0002 «Predeterminada». Debería verse: la que sí funcionó (no guardar como predeterminada una rechazada). Repetido: preseleccionada en dos compras posteriores distintas. Código probable: apps/web/lib (guardado de tarjeta del cobro; es común a todos los módulos).

**Comprobación:** Comprobado y acotado: la regla es que la última que pagó quede predeterminada (docs/ayuda/pagar-con-tarjeta.md:56; la aplica `registrarRetencion`, cobros.ts:134). boletos.ts:526 inserta su propio cobro y no la aplica. En la base, tras dos compras con la 4242, sigue predeterminada la 0002. layaway, planes, rentas y estimados tampoco la aplican (solo leído en el código).
