# S-89 en mayoreo · El pedido por caja aceptado que pasa su hora

Condición para encender el mayoreo. Es el mismo reloj del pedido y el encargo (`s89-pedido-que-no-queda-listo.md`), sobre `M-…`. Migración 1280 (solo dos valores de Configuración): usa `operation_delays`, los plazos `encargo_*` y
`sinrecoger_*` y los avisos de 0864. Costo estimado: 1 día, 5 % de los tokens de una semana.

## Con quién se comparó (BU)
- **DoorDash y Uber Eats:** lo que tarda demasiado se cancela y vuelve todo; el negocio puede avisar de otra hora. Se toma, igual que en comida.
- **Walmart e Instacart, pedidos para recoger:** lo que nadie recoge se cancela y se devuelve, porque la mercancía vuelve al estante. Se toma: aquí las cajas no se cocinaron.

## Reglas
| # | Regla | Dónde |
|---|---|---|
| 1 | Aceptado y sin armar a su hora (con entrega, sin salir al final de su franja): aviso al mayorista en ese momento; al cliente a los `encargo_tarde_min`, y desde ahí lo puede cancelar con todo de vuelta | `SIN_LISTO_SQL`, `CLIENTE_CANCELA_SQL` |
| 2 | El mayorista propone otra hora de una lista calculada, dos veces como mucho; el cliente la acepta (la que vio), espera o cancela | `proponerHora`, `aceptarHora`, `seguirEsperando` |
| 3 | Sin noticias: el equipo lo ve a los `encargo_tarde_equipo_min` y se cancela solo a las `encargo_tarde_auto_h`, nunca sin haber avisado antes al mayorista | `SE_CANCELA_SOLO_SQL` |
| 4 | Cancela una sola función: cobro por id, pedido, estado y reloj releídos con la fila tomada, cajas al inventario, devolución anotada, commit, pasarela | `cancelarMayoreoTarde` |
| 5 | Vuelve todo, una vez, con la llave de los encargos | `ccx-<pedido>` |
| 6 | Armado y nadie lo recoge: se recuerda igual, se le avisa también al mayorista (por si ya se lo llevaron y no lo marcó: sin ese aviso no se cierra) y se guarda hasta el cierre del siguiente día que abre; el mayorista puede dar más tiempo. Después se cancela, **las cajas vuelven al inventario y se devuelve todo** | `cerrarNoRecogido` (mayoreo) |
| 7 | Con una disputa no se cierra solo: lo ve el equipo | `cancelarMayoreoTarde` |
| 8 | Ya en camino no es de este reloj | `SIN_LISTO_SQL` |
| 9 | Lo que se paga en el local: no hay nada que devolver y los avisos no hablan de dinero | `vuelve` |
| 10 | Quien dejó sin recoger 3 pedidos al por mayor en 90 días (Configuración): lo lee antes de enviar otro, y el mayorista lo ve y tiene que decir que lo sabe para «Aceptar» u ofrecer «Tengo menos». Solo el número, sin decir de qué mayorista | `sinRecogerAntes` |
| 11 | El mayorista lee que lo que nadie recoge se devuelve completo antes de encender «Vendo al por mayor»; el servidor lo exige y queda en la auditoría | `mayoreoGuardarAjustes` |

## Decidido (24 dic)
- Lo que nadie recogió en mayoreo se devuelve completo (en comida, no: la comida ya se hizo).
- Las reglas 10 y 11. Todo pedido al por mayor ya nace esperando al mayorista: la regla 10 añade que decida sabiéndolo. Se cuenta entre todos los mayoristas.
