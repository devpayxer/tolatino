# Comida: conectar el panel, tanda 2 y 1b negocio (2 ene 2027). Espera el sí

Dibujos `comida-pantallas/tanda-2` (43 casos) y `tanda-1b/negocio` (10). Solo con `panel.limpio`; el panel de hoy no cambia. ES/EN, teléfono y computadora. Comparación (BU): la de los dibujos (Toast, Square, DoorDash). Rutas bajo `apps/web`.

**Comprobado:** el motor de Comida 4 existe con sus interruptores `comida.*` apagados, y `app/panel/acciones-comida.ts` no lo llama ninguna pantalla. Con un interruptor apagado, su pantalla no sale.

## A. El motor lo da: falta pantalla (y lo dicho)
| Casos | Lo alimenta | Falta |
|---|---|---|
| ticket (5) | `lib/cocina-estaciones.ts:131` | leerlo desde el pedido, las dos hojas, ventana de imprimir |
| cocina (8) | `lib/cocina-estaciones.ts:54`, `:76`; `acciones-comida.ts:69` | pantalla en Pedidos. «Hecho» es por estación y pedido |
| estaciones (6) | `cocina-estaciones.ts:97`, `:111`, `:116`; `acciones-comida.ts:53-67` | Menú › Cocina y la estación dentro del plato |
| tope (3) | `lib/tope-franja.ts:59`, `:66`; `acciones-comida.ts:47` | pantalla |
| envío (5) | `lib/tramos-panel.ts:9`, `:15`; `acciones-comida.ts:27` | en Delivery (`app/panel/Entrega.tsx`) |
| cierre (5, con cierre-dueño) | `lib/cierre-dia.ts:54`, `:95`; `acciones-comida.ts:77` | en Cobros. **`cierreDe` no mira permiso**: quien la llame exige Cobros (`pay`) |
| informes (5) | `lib/cierre-dia.ts:108` | igual: Cobros y Pro |
| clientes (6) | `lib/clientes-comida.ts:32`, `:43`, `:55`; `acciones-comida.ts:83` | lista y ficha; «María G» → «María G.»; decir que empezó con dueño nuevo (`comida_dueno_desde`, 1511) |
| instr, instr-mal | `app/panel/Entrega.tsx:55`, `acciones-pedidos.ts:235` (`pickup_note`) | texto del dibujo; **rechazar teléfonos y enlaces** (hoy no lo hace; `lib/mensajes.ts:37` detecta teléfonos) |

## B. Permiso «Clientes» (sensible: Opus, revisión, guardián y «al revés»)
Hoy clientes y notas los abre quien lleva «Hoy y pedidos» (`lib/clientes-comida.ts:18`; RLS y disparador de 1508). **Migración 1524:** parte `cli` (dueño, o a quien se la dé), función `atiende_clientes`, y con ella la lectura, la nota y sus reglas; en Equipo sale solo si `comida.clientes` está prendido. Apagado, nada cambia para nadie. Ningún puesto la trae marcada. La sección «Clientes» de hoy (las solicitudes, `app/panel/Pedidos.tsx:579`) sigue igual, con `ord`, en todas las categorías (LV).

## C. Depende de la otra sesión (su B2 y B4, todavía sin construir)
- viene, llego, llego-antes, lista, sin-aviso: minutos de quien recoge (B2). El panel recibe minutos y «llegó», nunca el punto. Su motor queda apagado hasta que esto esté.
- calif, calif-equipo, calif-nuevo: estrellas de quien reparte (B4).

Hoy no existe nada de las dos. Necesito de esa sesión la función de lectura del panel para cada una (nombre, qué devuelve, quién puede). Pantallas al final, sobre su rama. Si su motor no llega, estos 8 casos quedan fuera y se dice.

## Orden y costo (estimado por comparación, sin medir)
| | | Días | % semana |
|---|---|---|---|
| 1 | Permiso `cli` y Clientes | 0,5 | 6 |
| 2 | Cocina, estaciones, tope, ticket | 0,8 | 8 |
| 3 | Tramos, instrucciones, cierre, informes | 0,6 | 6 |
| 4 | Quién viene y calificaciones | 0,3 | 3 |
| 5 | Verificación, revisión, ayuda y artifact | 0,4 | 4 |
| | **Total** | **~2,6** | **~27** |

Las piezas son clases del dibujo que ya están en `packages/ui/src/limpio.css`. Lo que no tenga bloque en `PanelBloques` (tarjeta de cocina, cifra grande, cuentas, barra quieta) se añade ahí como bloque, copiado del dibujo; ninguna pieza de diseño nueva. Migraciones: 1524 (permiso); 1525 a 1527 sin uso previsto.

## Fuera
Ayuda (1c), mesa, eventos, 1d. «Gratis desde» (no está en el dibujo; se conserva donde está hoy).
