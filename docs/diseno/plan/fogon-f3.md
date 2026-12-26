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

## Esperan el visto bueno (segunda tanda)
Venta programada, cerrada y carrito vencido con su dibujo; el código en la pantalla de siempre; cancelar la venta, avisar a todos y pedido a mano desde el panel; el cuadro del código. Hasta entonces, esos estados se dicen con piezas que ya existen, en una línea.

## Pruebas
`pruebas/e2e/fogon-f3.cjs` (servidor: hora puesta, dos sesiones, hechas, equipo, avisos) y `pruebas/e2e/fogon-f3-ui.cjs` (navegador: dos sesiones a la vez sobre la última pieza y la última hora, reloj, comprar entero, prender uno entero, cocinar, entregar).
