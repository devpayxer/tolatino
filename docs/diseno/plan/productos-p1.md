# Productos · Mandato P-1: pagar en línea para recoger, y corte y punto por línea (plan del 22 dic; DA)

> Tiendas y Mercados y Bodegas. Migraciones **0540-0549**. Ningún archivo de la lista de Auto («Catálogo abierto»).
> **Comparado (BU):**
> - **Target** (Order Pickup): recoge quien enseña su código en la app; plazo a la vista. Se toma: el código en la pantalla del pedido y el plazo visible.
> - **Best Buy** (reservar y recoger): se cobra al recoger; si no pasas, se cancela y no se cobra; identificación con foto si hace falta. Se toma: ese
>   mismo orden (retener hoy, cobrar al entregar, soltar si no pasa) y la identificación como salida cuando no hay código.
> - **Instacart** (preferencia de grosor + nota por producto): lo elegido va escrito en la línea que prepara la tienda. Se toma: opciones por producto,
>   nota corta por línea y las dos cosas a la vista de quien corta.

## Hoy
- **Tiendas:** apartar para recoger no cobra nada (`lib/apartados.ts`, rama de recoger: `pay_mode 'local'`); el envío y el layaway sí retienen tarjeta.
- **Mercados:** el pedido lee UN solo grupo obligatorio por producto y una sola opción (`MercLineaIn.o`); no suma el precio de la opción ni acepta nota
  por producto. Comida ya lo hace completo (`lib/pedir.ts`: `ch`, `k`, `nota`): se sigue ese patrón.

## Qué se construye
### A · Pagar en línea para recoger (Tiendas)
1. **Cliente.** En «Cuándo pasas», si la tienda lo ofrece: «¿Cuándo pagas?» → **Al recoger, en la tienda** (como hoy, $0 hoy) o **Ahora, con tarjeta**.
   Con tarjeta: hoy se retiene; se cobra cuando la tienda entrega. Si la tienda no lo tiene, el cliente cancela o vence, se suelta solo. Mismo
   total que en la tienda, sin cargo extra (igual que el envío de Tiendas). No se combina con layaway ni con envío.
2. **Código de recogida.** Al confirmar la tienda, nace un código de 4 cifras que solo ve el cliente en su apartado.
3. **Negocio.** Panel › Tallas y apartados: interruptor «Cobrar en línea lo que recogen» (pide tener los pagos con tarjeta encendidos). En el
   apartado: etiqueta «Pagado en línea», qué falta para entregar, y «Lo recogió» pide el código. Cinco fallos, o cliente sin código: «Revisé su
   identificación», que queda con quién lo hizo y se le avisa al cliente.
4. **Cobro al entregar** (servidor): en la transacción con candado, código correcto → `stage 'picked_up'` (ya no se cancela ni vence) → captura
   idempotente (`cobrarApartado`, comisión `apt` solo sobre artículos) → `done`. Rechazo definitivo de la captura: vuelve a confirmado con
   `pay_mode 'local'` y el panel dice «cóbralo en caja» antes de entregar. Sin respuesta de la pasarela: queda hecho, el barrido reintenta
   (`repararApartados` incluye `picked_up`) y, si acaba en rechazo, alerta al equipo como en el envío.
5. **Super Admin.** Interruptor por ciudad `tiendas.pago_recoger` (Sistema › Flags; encendido en el sandbox, apagado en una base de producción);
   Transacciones muestra «Pagado en línea · recoge» y su estado; Analítica de Tiendas parte los apartados entre pagados en línea y en caja; la
   ficha 360 dice si la tienda lo ofrece. Apagar el interruptor no toca lo ya retenido: solo deja de ofrecerse.
### B · Corte y punto por línea (Mercados y Bodegas)
6. **Cliente.** La hoja del producto muestra TODOS sus grupos (Corte, Grosor, Limpieza, Adobado…), obligatorios u opcionales, uno o varios según
   `max_pick`, con su precio si lo tiene, y «Nota para el mostrador» (≤ 200, para los productos con opciones o por libra). Dos cortes del
   mismo producto son dos líneas. Se ve en carrito, revisión y estado del pedido.
7. **Servidor.** Relee grupos y opciones de la base y compara etiquetas (`k`): opción apagada o cambiada = «cambió, elígela otra vez», nunca otro
   corte en silencio. El precio de las opciones se suma por unidad o por libra y entra en estimado, retención y pesaje. `options` guarda etiquetas y
   centavos del momento. El carrito y el cuerpo viejos (`o`) se aceptan un ciclo.
8. **Negocio.** Mercado del panel: cada línea con sus opciones y la nota destacadas al preparar y al pesar; el sustituto hereda la nota, no las
   opciones. Grupos: el editor de opciones que ya existe, abierto también para productos del mercado (hoy ya lo usa el menú).
9. **Super Admin.** El detalle de la transacción muestra opciones y precio de cada línea; la nota no (texto libre del cliente). Los grupos
   por subcategoría los trae el catálogo (otra sesión); aquí solo el motor.

## Lista de comprobaciones (cada regla es una prueba)
| # | Regla | Dónde |
|---|---|---|
| 1 | El servidor decide si se ofrece: tienda, su interruptor, tarjeta encendida y ciudad encendida; mandar `pago` sin eso se rechaza | e2e `prd1-pagar` |
| 2 | El total sale de la base; el cliente no manda importes; se retiene al enviar y no hay captura antes de `picked_up` | e2e + guardián `apartadoPagado` + al revés |
| 3 | «Lo recogió» de un pagado exige código o identificación; el código no sale nunca en datos, avisos ni registro del negocio ni del equipo | e2e + guardián + al revés |
| 4 | Cinco fallos cierran el código; se cuentan con candado y no se deshacen al fallar | e2e |
| 5 | Dos toques a la vez, o recoger contra cancelar o vencer: una sola captura y un solo final | e2e (carreras) |
| 6 | No, cancelar, vencer o «no lo tengo» sueltan la retención; quitar un artículo o cambiar talla nunca captura más de lo retenido | e2e |
| 7 | Captura rechazada: pasa a caja, no queda como cobrada; sin respuesta: el barrido la termina una sola vez | e2e con simulador |
| 8 | Tarjeta que pide verificación (3-D Secure): no llega a la tienda hasta que pasa | e2e |
| 9 | Retención más larga posible ≤ 6 días (días ofrecidos + horas de apartado): se comprueba en el servidor, contando la autorización de ~7 días de la red | prueba de función + guardián |
| 10 | Solo quien tiene la parte de órdenes del panel entrega; la vista de solo lectura del equipo no puede | e2e |
| 11 | Todos los grupos obligatorios elegidos, sin pasar de `max_pick`, opción encendida y misma etiqueta | e2e `prd1-corte` |
| 12 | El precio de la opción entra en línea, estimado, retención y pesaje, nunca por encima de lo retenido | e2e + guardián `opcionesMercado` + al revés |
| 13 | La nota: ≤ 200, sin teléfonos ni enlaces como en Comida; se borra con la cuenta; no sale al equipo ni al repartidor | e2e + guardianes que ya existen |
| 14 | El carrito y los pedidos de antes se siguen viendo y pidiendo | e2e |
| 15 | ES/EN en todo; teléfono y computadora | guardianes de textos + capturas |

## Piezas, orden y modelos
- **A1 servidor** (Opus): `0540` (columna `retail_settings.pay_pickup`, flag, código por disparador), `0541` (avisos «listo» y «recogido»),
  `lib/apartados.ts`, `lib/retail*.ts`, acciones de apartar y panel; guardián `guardianes/fragmentos/productos-p1.mjs` y al revés.
- **B1 servidor** (Opus: es dinero): `lib/mercado.ts`, `lib/merc-publico.ts`, acciones; su guardián va en `guardianes/fragmentos/productos-p1-corte.mjs`.
- **A2 pantallas** (Sonnet, tras A1): Apartar, ApartadoEstado, panel Apartados y Retail, Transacciones y Analítica.
- **B2 pantallas** (Sonnet, tras B1): Mercado, PedidoMercado, MercadoEstado, MercadoPanel.
- A y B en paralelo: no comparten archivos ni tablas. **Ayuda** ES/EN: `apartar-productos.md` y la del mercado, con cada pantalla.
- Cierre: revisión de dos miradas (permisos y datos; dinero y carreras), verificación una vez, UNA subida, hasta 5 capturas.

## No entra
Filtro «paga en línea» del buscador (archivos de Auto: punto de unión en LAUNCH); que otra persona recoja con nombre propio (el código sirve a
quien lo lleve); recogida en el carro (LAUNCH); opciones en Tiendas distintas de talla y color (P-2).

## Costo
2 días y unos 15 % de los tokens de la semana. Es una estimación por tamaño frente a los mandatos de Auto, no una medida.

## Los cambios de la revisión (22 dic, otro modelo, dos miradas; mandan sobre el texto de arriba)
1. **Pasar a caja suelta antes la tarjeta.** Rechazo definitivo → `soltarRetencion`; «cobrada» = queda pagado en línea; «retenida» = el barrido solo
   suelta. `repararApartados` nunca captura un apartado con `pay_mode 'local'`.
2. **`cobrarApartado` dice qué pasó:** `cobrado` / `ya` / `rechazado` / `sin_respuesta`. Solo `rechazado` (código terminal o un «no» claro) pasa a caja,
   releyendo `payments` con candado.
3. **La alerta al equipo se construye** (`cobrar:<cobro>` en `cobrarApartado`, para códigos terminales) y `repararApartados` excluye lo que ya es
   terminal, como `repararPagos`. Vale también para el envío de Tiendas.
4. **Orden al entregar:** la misma transacción con candado pone `status 'done'` + `stage 'picked_up'` (nada lo cancela ni lo vence) y después se
   captura. La vuelta a caja es un `update` condicionado desde ese estado exacto, y el panel lo dice en la respuesta del mismo toque.
5. **Marca propia:** `details.como = 'pagado'`. El layaway también es `app` + `pickup`: nunca se distingue por esas dos columnas.
6. **El precio visto manda:** el cuerpo nuevo lleva los centavos vistos de cada opción; si difieren, «cambió, elígela otra vez». El `o` viejo solo se
   acepta si la opción cuesta 0.
7. **Existencias por artículo, no por línea:** se suma la cantidad de todas las líneas del mismo producto antes de comparar y se resta una vez.
8. **La nota por línea estrena su filtro** de teléfonos y enlaces (Comida no lo tiene; se deja en una función común y Comida la adopta en P-2).
9. **El código vive en `delivery_codes`** (`cliente`, `intentos`), por el disparador ampliado a apartados pagados; se lee solo en la vista del
   cliente, nunca en `leerApartado`, que comparte el panel.
10. **«Revisé su identificación»** solo desde la hora de recogida elegida (lo decide el servidor); el evento guarda si fue código o identificación.
11. **Textos «pagas en la caja»** que se ramifican: plantilla `apt_ok`, evento de `lib/apartados.ts`, panel `Apartados.tsx`, `cuenta/pedidos/Pedidos.tsx`,
    `Apartar.tsx`, `Tienda.tsx`, `ApartadoEstado.tsx`, `Retail.tsx`. Y un aviso al cliente cuando el cobro falla y pasa a caja.
12. **Impuesto:** pagando en línea se suma el impuesto de cada artículo (`tax_pct`), como en Mercado, en su propia línea antes de retener; al quitar o
    cambiar un artículo se recalcula. En caja sigue como hoy. El envío de Tiendas hereda la misma cuenta. La comisión, solo sobre artículos.
13. **Transacciones:** el detalle por línea es una consulta nueva (opciones y centavos, sin `instructions`).
14. **`acciones-menu.ts` no se toca:** lo cambia Auto en su pieza CA-7 (unidad, opciones, 21+). P-1 usa el editor de grupos tal como está, que ya
    asigna grupos a productos del mercado. Punto de unión: vender por libra depende de que CA-7 deje de guardar siempre «u».
15. **Precisión del impuesto (12):** sale del `tax_pct` de cada línea (ropa y calzado de diario, exentos; el editor ya lo ofrece así), con el
    desglose a la vista antes de pagar y el total visto comprobado. Lo ya apartado o enviado no cambia de total. **El cargo de envío va sin impuesto**,
    como en Comida: 61 Pa. Code 54.1 dice que el envío que cobra el vendedor sigue a la venta (gravado si el artículo lo está). Comida, Mercados y
    Tiendas lo tienen igual, así que va a LAUNCH como un solo punto para el contador, no se arregla solo aquí.
16. **Todo EE. UU., nada fijo de PA** (regla del fundador, 22 dic; manda sobre 12 y 15): la tasa sale de un solo lugar, `tasa_articulo(artículo, ciudad)`,
    y la línea guarda la aplicada. P-1 crea la versión mínima (exento, o la tasa de la ciudad) solo si no existe; CA-7 de Auto la redefine con la clase
    del artículo y la regla del estado. Apartados, Mercado y Pedir la usan. El impuesto sobre el cargo de envío va a LAUNCH como regla **por estado**.
