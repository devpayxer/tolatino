# F-3 · Las pantallas del Fogón (plan de una página)

Conecta los dibujos con el visto bueno del fundador al motor de F-2 (`fogon-f2.md`). **En construcción desde el 26 dic.** Migraciones 1415 a 1429. Todo sigue detrás de `comida.fogon`, apagado.

**Comparado (BU):** DoorDash y Uber Eats (elegir hora dentro del pago, horas llenas apagadas, el código al recoger), Eventbrite (reloj de la compra a la vista, lista de espera por producto) y Square Online y Toast (cupo por producto,
agenda y preparación por fecha). De Hotplate, qué hace cada pantalla; nunca cómo se ve.

## Qué se conecta
| Pantalla | Dónde | Lee | Hace |
|---|---|---|---|
| Pieza de la ficha | `n/[id]`, encima del menú | `fogonDeFicha` | abre la venta |
| La venta y su carrito | `/venta/[enlace]` | `ventaVista`, `cestaFogon` | `guardarCesta`, `esperarProducto`, `dejarDeEsperar` |
| Pago, pasos 1 y 2 | `/venta/[enlace]/pagar` | `pagoFogon` | `elegirHora`, `cuentaDelPago`, `pagarVenta` |
| Confirmado | `/pedido/[num]` | `fogonDePedido` | `cambiarHoraPedido`; cancelar, por la pantalla de siempre |
| Lista y los tres pasos | `/panel/[id]/fogon`, `/fogon/nuevo` | `fogonPanel`, `platosParaFogon`, `ventaGuardada` | `fogonGuardar`, `fogonPrender` |
| Qué cocinar | `/panel/[id]/fogon/[venta]/cocinar` | `cocinarFogon` | `fogonHechas` |
| Quién recoge | `/panel/[id]/fogon/[venta]/recoge` | `recogeFogon` | `pedidoPaso` «entregado», con código o identificación |
| Cambiar la venta | `/panel/[id]/fogon/[venta]/cambiar` | `cambiarDatos` | `fogonCantidades`, `fogonAbierta` |
| Qué pasó (su día ya pasó) | `/recoge`, `/cancelar` y el detalle en Hoy | `recogeFogon`, `cancelarDatos`, `fogonDelPedido` | `fogonEntregado`, `pedidoNoRecogido`, `pedidoCancelar` |
| Super Admin · Transacciones | «Cerrar pedido» | `admin-tx` | `cerrarPedidoEquipo` |
| Super Admin | Negocios 360° › Lo que vende; Configuración; Planes › Impuestos | `ventasFogonAdmin`, `impuestoQuien` | `cancelarVentaEquipo`, pausar «fogon», `ponerImpuestoQuien` |

## Reglas
1. **La hora la elige la persona.** El carrito guarda la cantidad desde el primer toque, y una cantidad guardada necesita una hora: el servidor la pone donde haya más lugar y la marca (`hora_puesta`). Con esa marca no se paga: primero elige.
2. **El reloj** lo lleva el servidor. La pantalla recibe los segundos que faltan y los cuenta con el reloj monótono del teléfono: cambiar la hora del teléfono no lo mueve. Al volver a la pestaña lo vuelve a pedir.
3. **«Lleno» y «Agotado»** se deciden al tocar, no al pintar. Si otra persona se adelantó, la pantalla lo dice y se pone al día sin perder lo demás.
4. **La dirección** de una cocina en casa no está en ninguna respuesta antes de confirmar. Después, solo en el pedido.
5. **Avísame de los próximos Fogones** nace sin marcar y se quita en el mismo sitio. Un aviso por venta, al abrir; las privadas no avisan.
6. **Hechas** suma sobre lo que haya: dos personas marcando a la vez no se pisan. Nunca pasa de lo pedido.
7. **Entregar** pide el código o, desde la hora elegida, la identificación: el cuadro de Tiendas.
8. **Cancelar desde el Super Admin** pide el permiso de dinero, la ciudad del rol y motivo; nadie cancela una venta de su negocio ni una con un pedido suyo.
9. **Quién le paga el impuesto al estado** es un dato por estado (1415). El cambio rige desde ese momento y no toca lo ya vendido.
10. **Cambiar una venta prendida** (27 dic): se cambia la cantidad total, nunca por debajo de lo vendido y apartado (lo impide la base); al subir, la lista de espera recibe su oferta en la misma transacción. «Agotado» no toca la cantidad. «Cerrar los pedidos ya» se confirma y se puede deshacer hasta la fecha de cierre. Comparado con Shopify (lo comprometido, aparte de lo disponible), Square y Toast (agotado de un toque).
11. **Lo ya decidido no detiene el pago** (1418): una ayuda contestada lo detiene 24 horas; una devolución que el equipo resolvió a mano, no.
12. **Cancelar una venta avisa siempre:** si el proceso se corta entre cancelar y avisar, el barrido lo termina con la misma marca, una vez.
13. **Pasó su día y nadie lo marcó** (1419): desde el día siguiente, quien tiene «Hoy y pedidos» y «Cobros» dice qué pasó: «Se lo entregué», «No lo recogió» o devolver. Las dos primeras no devuelven nada; quien pidió recibe el aviso y tiene 7 días para pedir ayuda. En su día sigue haciendo falta el código. Con una ayuda abierta o una disputa del banco no se cierra. El equipo hace lo mismo desde Transacciones, con el permiso de dinero, su ciudad y motivo; nunca lo suyo. Comparado con Uber Eats y DoorDash (el negocio o soporte cierran lo que nadie recogió y el cliente puede reclamar) y Square (marcar cumplido un pedido atrasado). Los de a domicilio los marca el negocio en Hoy, como siempre. Uno de una venta cancelada que todavía se está devolviendo no se puede cerrar: vuelve.
14. **Cancelar una venta de varios días** no devuelve solo lo de días que ya pasaron: primero se dice qué pasó con cada uno (también los de a domicilio; lo que está en disputa no detiene). La pantalla dice cuánto vuelve y de qué días. Si cancela el equipo, vuelve todo lo que siga sin marcar.
15. **Hablar y pedir ayuda:** el pedido confirmado y el día de recoger traen «Escribir al negocio» y dicen dónde sale la ayuda si algo va mal.

## Segunda tanda (visto bueno del fundador, 26 dic)
Venta programada, cerrada y carrito vencido; el código para recoger; cancelar la venta, avisar a quienes pidieron, pedido a mano y el cuadro del código. Conectadas.
**Cobros** enseña «Pagos del Fogón» con el mismo patrón que «Pagos de eventos»: lo que falta por recibir y por qué, y lo ya transferido.

## Pruebas
Servidor, con el usuario de la base que usa la app: `fogon-f3.cjs` y `fogon-f3-avisar.cjs`. Navegador: `fogon-f3-ui.cjs` (cliente: última pieza y última hora con dos sesiones, reloj, comprar entero, enlace a mano), `fogon-f3-panel.cjs` (negocio: prender, repetir, cocinar, entregar, cobros, avisar, cancelar, permisos) y `fogon-f3-admin.cjs` (Super Admin).
