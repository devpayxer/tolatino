# Comida C-4a · Cocina viva (plan de una página)
24 dic. Decisión EA; reglas en `comida-completa.md` §4. **Es un plan: nada de esto está construido.** Migraciones 0703 a 0709. Va encima de P-3, que toca los mismos archivos.
**Comparado con:** DoorDash (minutos de cinco en cinco, «se acabó» con reemplazo o devolución, llamada si nadie contesta) y Uber Eats (motivo al rechazar, el cliente cancela gratis si va muy tarde). De Toast, que un pedido grande lo decide
una persona. Se toma lo mismo, con una diferencia: aquí el cambio de un plato nunca le cuesta más al cliente.

## Reglas (cada una es una prueba)
| # | Qué | Regla |
|---|---|---|
| 1 | Más minutos | De +5 a +30 por toque, hasta +60 en total, mientras no esté listo. Mueve la hora de estar listo y la de entrega, y avisa al cliente una vez por cambio. Se guarda la **primera** promesa: las reglas de tardanza se cuentan desde ella, para que añadir minutos no quite el derecho a cancelar |
| 2 | Muy tarde | Pasados 30 minutos (dato) de la primera promesa, si no salió ni se entregó, el cliente cancela gratis y se le devuelve todo. En recoger: si no está «listo». Un pedido listo a tiempo que nadie recoge no entra. La pantalla lo ofrece sola |
| 3 | Se acabó un plato | Con el pedido aceptado y sin salir. El negocio lo quita o propone otro. El cliente tiene 5 minutos (dato): acepta, prefiere quitarlo o cancela todo gratis. Sin respuesta, se quita. El plato queda agotado en el menú si el negocio lo marca |
| 4 | El cambio nunca cuesta más | El reemplazo vale lo mismo o menos: si es más caro, lo cobra al precio del que se acabó. No puede ser alcohol ni algo con permiso o edad, y enseña sus alérgenos o «el negocio no lo ha dicho» |
| 5 | Lo que se devuelve | Del plato: su precio con sus opciones, menos su parte del cupón, más su impuesto. El cargo de servicio se recalcula y puede bajar, nunca subir (DF); no nace el cargo de pedido pequeño ni se aplica otra vez el mínimo. La comisión vuelve en proporción. La propina no cambia. Nunca más de lo cobrado menos lo devuelto |
| 6 | Efectivo | No hay devolución: baja lo que paga al recibir, y lo ven el cliente, el negocio y quien entrega |
| 7 | Si se quita todo | Es una cancelación del negocio, con su devolución entera, no un pedido de $0 |
| 8 | Motivo al rechazar | Obligatorio, de una lista: se acabó algo, muy ocupados, vamos a cerrar, no llegamos a esa dirección, otro. El cliente lee el motivo; «otro» no lleva texto libre |
| 9 | Cerrar por hoy | Con pedidos vivos, primero los enseña: terminarlos (lo normal) o cancelar cada uno con su motivo. Los programados para hoy también. Los de otro día y los encargos no se tocan |
| 10 | Pedido grande | Se pueden pedir hasta 100 de un plato (hoy 20). «Aceptar solo» no acepta si hay más de 20 de uno o si el subtotal pasa del monto que pone el negocio ($150 si no lo cambia). Un solo punto decide (`pedir.ts`, `auto`) |
| 11 | Nadie contesta | A los 5 minutos, una llamada, una sola vez, si el negocio dio su permiso y su número. Dice «tienes un pedido nuevo en To'Latino» y nada del cliente. Nace apagada por ciudad, con el tope de gasto de las llamadas |
| 12 | Cola del equipo | «Sin contestar ahora»: pedidos de Comida y Mercados con más de 3 minutos esperando, por ciudad, con el teléfono del negocio y cuánto falta para vencer |
| 13 | Costo de envío | En el panel, cualquier valor de $0 a $15 con el campo común de dinero (hoy solo 0, 2, 3, 4 y 5) |

## Dinero y carreras
- Candados: `pedido:<negocio>` → `persona:` → `payments` por id → `operations` → releer → anotar la devolución y la línea en la **misma** transacción → guardar → pasarela. Llave `falta-<línea>`.
- Se cruzan y gana uno: proponer y marcar «listo»; contestar y vencer; quitar y cancelar todo; quitar dos platos a la vez; muy tarde y salir a entregar; sumar minutos y cancelar.
- Con DoorDash pedido: los minutos se mandan a DoorDash; si dice que no, no se cambia nada. Muy tarde con el viaje ya pedido: rige lo de hoy (lo paga el negocio si la demora fue suya).
- Tarjeta: el total cobrado no se reescribe; se devuelve. Recibo, informes, impuesto y nota de compra leen la línea quitada y la devolución. Falta algo (ayuda) no puede devolver otra vez un plato quitado.
- Lo aceptado por el cliente es el total que vio (S-48): la propuesta lleva cuánto se le devuelve y el servidor lo compara.

## Piezas
1. **K1 · Sin dinero:** 1, 8, 9, 10, 12 y 13. 2. **K2 · Dinero:** 2 a 7. 3. **K3 · La llamada:** 11, con el simulador; se enciende por ciudad.
Tres puntas en cada una: cliente, panel y Super Admin; ayuda ES/EN; avisos por la app y por el teléfono como los de hoy. Mercados toma 1, 9 y 12 en la misma pieza; su «se acabó» ya existe.
Guardianes, con su «al revés»: el plato quitado devuelve por una sola puerta, la primera promesa no se reescribe y «aceptar solo» se decide en un sitio.
**Costo:** 7 a 9 horas y 17 % de los tokens de la semana.
