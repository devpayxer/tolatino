# Productos · Mandato P-3: mayoreo y mercado de agricultores (plan del 22 dic; DC)

> NEG-MERC-17 Mayorista y NEG-MERC-18 Mercado de agricultores. Migraciones **0557-0560**. Va después de P-2b. Es sensible (dinero, permisos, datos
> personales, migraciones): otro modelo revisa este plan antes de construir. Lo legal que falta por confirmar queda apagado, no supuesto.

## Los cambios de la revisión (mandan sobre lo de abajo)
**Fuera de P-3:** la compra exenta para reventa (a LAUNCH, 9b, con su diseño en la historia de este archivo): se cobra el impuesto a todos y la factura lo separa. También la caja que se pesa,
cambiar la fecha de un pedido aceptado (se cancela y se pide otra vez), cheque y transferencia, y pagar en efectivo al recibir en casa.

### Mayoreo
- **M1. Se cobra al aceptar**, como los encargos (DB): se retiene al enviar, el mayorista contesta en 4 h, y al aceptar se cobra todo. No hay retenciones de días que puedan caducar. Se reusa el motor
  de encargos (`lib/encargos-ciclo.ts`: cobro, tarjeta rechazada, reintento, barrido) ampliándolo a `market_order`; no se escribe otro ciclo de cobro.
- **M2. «Tengo menos» solo al contestar:** el mayorista baja cantidades y el cliente ve el nuevo total y decide; sin su OK, vence y se suelta. El precio del escalón visto se conserva. Las cajas que no
  hay no vuelven al inventario; si después se cancela, vuelve solo lo que quedó en el pedido. La base impide que suban cantidad o total. Tras aceptar, lo que falte es devolución parcial.
- **M3. Cancelar un aceptado:** el cliente, gratis hasta 24 h antes de la franja (o hasta que empiece a armarse); el negocio, siempre, con devolución completa. Una sola llave por pedido, inventario de vuelta.
- **M4. Comisión:** columna propia congelada en la operación al crearla, leída por retener, cobrar, devolver y los reportes. No depende de `fee_rules` cuando la ciudad tiene regla de márgenes.
- **M5. Marca en la base:** `operations.mayoreo` (falso de fábrica). Un disparador rechaza: líneas de un artículo con `item_mayoreo` en un pedido sin la marca; alcohol o tabaco en uno con ella; y cualquier
  repartidor, oferta o DoorDash en uno con ella. Así, con la app anterior o con el interruptor apagado, la caja no se vende como artículo suelto: simplemente no se puede pedir.
- **M6. Entrega:** la lleva el mayorista por su cuenta («Salió», «Entregado», a mano). No entra en asignar, ofertas, automático ni despacho, tampoco con los repartidores de su equipo.
- **M7. Pago:** con tarjeta (hasta el tope, medido sobre lo que se retiene), o al recoger en el local, en efectivo o tarjeta de su caja. Con entrega, solo tarjeta. Lo pagado en el local nunca sale como cobrado por To'Latino.
- **M8. Inventario:** en mayoreo solo existencias fijas; «cantidad por día» no se ofrece. Panel y avisos dicen siempre el día, no solo la hora.
- **M9. Datos:** `compradores` y `operation_comprador` llevan su regla en `mapa-de-datos.json` (borrar, exportar, fusionar). Al borrar la cuenta se va el perfil; la factura conserva solo lo que ya conserva un pedido.

### Mercado de agricultores
- **A1. Tablas propias, no `market_order` ni `items`:** `puestos`, `puesto_productos`, `puesto_apartados` y `puesto_apartado_lineas`. Un apartado de $0 no toca pedidos, cobros, recompensas de promotores, reseñas verificadas,
  cupos, franjas, analítica de ventas, ofertas ni «lo más pedido», y la app anterior ni lo ve. Sale en Mis pedidos como su propia sección.
- **A2. Estados:** pendiente, aceptado, recogido, no recogido, cancelado (cliente, puesto o mercado, con motivo), vencido. El cliente cancela hasta el corte. Tope de 3 pendientes por persona, propio.
- **A3. Vendedor:** invitación atada a su teléfono, como la del repartidor (`lib/repartidor.ts:43`): un uso, 7 días. El reenvío a otro teléfono no entra. RLS por puesto; permiso de foto solo para su puesto. Si borra la cuenta, pierde
  el acceso y el puesto queda en manos del mercado.
- **A4. Contestar:** el puesto acepta, dice que no hay o cancela con un motivo de lista. No hay chat con el puesto; el mensaje va al mercado, con el canal que ya existe.
- **A5. «Unas 3 lb»** es texto del producto (peso aproximado), sin cálculo ni promesa de precio final.

## Con quién se comparó (BU)
Fuentes leídas por el buscador el 22 dic, no página por página; lo que no se pudo comprobar se dice.

| Quién | Qué hace | Se toma | No se toma |
|---|---|---|---|
| **Restaurant Depot** ([preguntas](https://restaurantdepot.com/customer-service/faq's), [beneficios](https://restaurantdepot.com/membership/member-benefits)) | Solo negocios, con permiso de reventa o exención; sin compra mínima; en línea se recoge lo ya armado | El comprador se identifica como negocio una vez; recoger armado | Membresía propia; precio en línea distinto al de la tienda |
| **Instacart Business** ([exención](https://company.instacart.com/updates/getting-started-with-tax-exemption-and-team-member-accounts-on-instacart-business)) | Un certificado por estado; avisa antes de vencer; estado sin soporte = se cobra el impuesto | Exactamente eso, con el estado como dato | Cuentas con varios compradores |
| **Faire** ([tamaño de caja](https://www.faire.com/support/articles/35169424923291), [certificado](https://www.faire.com/support/articles/360016203651), [comisión](https://www.faire.com/support/articles/360015893392)) | Se vende por caja con mínimo en dinero; quien compra para usar y no revender paga impuesto | Caja, mínimo del pedido, «para revender» por línea | Mínimo distinto en la primera compra |
| **Costco Business** ([reventa](https://www.costcobusinessdelivery.com/f/-/resale/)) | Señala lo que viene empacado por unidad para revender | El dato «se vende suelto» en la caja | Membresía. Su mínimo y su cargo en EE. UU. no se pudieron confirmar |
| **USDA, directorio de mercados** ([directorio](https://www.ams.usda.gov/node/5021)) | Lugar, horario, productos y formas de pago; lo declara el propio mercado | Esos datos, y la fecha en que el mercado los confirmó | Importar su lista (LAUNCH) |
| **WhatsGood** ([ejemplo de un mercado](https://patch.com/new-york/parkslope/park-slope-farmers-market-now-taking-orders)) | Se pide antes de un corte y se recoge el día de mercado; cada vendedor arma lo suyo | Corte, día de mercado, recoger por puesto | Pagar por adelantado (fuentes de 2020-21; hoy sin confirmar) |
| **Farmish** ([cómo funciona](https://getfarmish.com/local-food-guide)) | Conecta con la granja; recogida y pago, directo con quien vende | Se paga en el puesto | Contacto suelto sin apartado |
| **GrubMarket** ([software](https://www.grubmarket.com/hello/software/index.html)) | Mayoreo con varias unidades de medida y precios por cliente | Un producto con más de una unidad: la caja y lo que trae | Precio por cliente (LAUNCH) |
| **Instacart y DoorDash** (el cargo de servicio; tomado de la decisión DF, no se leyó su página) | El cargo se recalcula sobre el total final del pedido | El cargo sobre lo que de verdad se recibe, con la regla del pedido | Que pueda subir: aquí nunca pasa del que la persona vio |

## Hoy
- El pedido de Mercados vende por libra, unidad o plato y solo cantidades fijas: `lib/mercado.ts:57`, comprobadas en `:186`; la pantalla repite la lista (`n/[id]/Mercado.tsx:27`).
- Solo hoy y mañana (`lib/mercado.ts:61-87`); 10 min para aceptar (`:255`); el mínimo solo rige con envío (`:204`). Una línea guarda hasta 99 (`0023_pedidos.sql:84`).
- El peso real con foto, el 10 % de margen y pedir OK si pasa lo retenido ya existen (`lib/mercado.ts:196`, `:233`; `0065_pedidos_mercado.sql:7-15`).
- **Impuesto:** `tasa_articulo(artículo, ciudad)`: exento o la tasa de la ciudad (`0540_tiendas_pago_recoger.sql:24-31`), y se guarda en la línea (`lib/mercado.ts:265`). No hay comprador exento.
- **Comisión:** la regla de márgenes de la ciudad y, si no hay, `fee_rules` (`lib/cobros.ts:26-32`): 10 % en Mercados (`0064_mercados_tiendas.sql`, al final). El cargo de servicio tiene mínimo y máximo (`lib/margenes-calculo.ts:10-14`).
- **Agricultores:** horario, días especiales y temporada existen (`lib/dias-especiales.ts:14-24`), pero la ficha no enseña la temporada (`lib/ficha.ts:137`). EBT y efectivo son del mercado entero
  (`0064:40-41`). **No existe el puesto.** `business_links` solo une sucursales o el mismo dueño (`0008_negocios.sql:106-117`): no sirve para un vendedor.

## Decisiones
### Mayoreo
1. **Mismo pedido, otra rama.** Sigue siendo `market_order` con el motor de Mercados. Se activa con «Vendo al por mayor», solo en negocios con NEG-MERC-17. El botón es **Ordenar**; el
   catálogo decía Cotizar: con precio y escalones a la vista no hace falta. «¿Necesitas más?» abre el mensaje al negocio; la cotización formal es P-5.
2. **La caja es el producto.** `price_cents` es el precio de UNA caja. Al lado, `item_mayoreo`: empaque (caja, saco, bulto, cubeta, paleta), cuántas trae y de qué (24 latas, 50 lb), si las
   unidades se venden sueltas, mínimo de cajas y escalones. Se lee: «Caja de 24 · $18.00 · $0.75 por lata». El precio por unidad se calcula, nunca se escribe.
3. **Escalones:** hasta 4 («desde 5 cajas, $17»). Más cajas nunca suben el precio. El escalón vale para **todas** las cajas del producto, sumando sus líneas. Con una oferta en vivo rige el
   menor de los dos; no se suman. La hoja dice «con 2 más pagas $17 cada una».
4. **Mínimo del pedido** en dinero, para recoger y para entrega, sobre los artículos sin impuesto. La barra dice cuánto falta.
5. **Quién compra:** «Todos» o «Solo negocios», lo elige el mayorista (de fábrica, Todos). El precio lo ven todos. Con «Solo negocios» se piden los datos del negocio una vez y el mayorista los ve
   antes de aceptar. To'Latino **no** dice «verificado» de un comprador: dice «datos dados por el comprador».
6. **Fecha y respuesta:** de hoy a 5 días, con el horario y los días especiales del mayorista. Contesta en 4 h o hasta 2 h antes de la franja, lo que llegue primero (ajustable en Configuración).
   Ninguna retención pasa de 6 días.
7. **Cobro:** el de Mercados. Se retiene al enviar y se cobra lo real al terminar. **Tope con tarjeta** por pedido, $5,000 de fábrica (Configuración): por encima, se paga al recibir. «Al recoger
   o recibir» admite efectivo, cheque o transferencia, los que marque el mayorista; To'Latino no los cobra ni los da por cobrados. Es el único caso de Mercados con entrega sin tarjeta.
8. (Fuera: la caja que se pesa.)
9. **«Tengo menos»:** el mayorista baja la cantidad de una línea aceptada; el cliente conserva el precio del escalón que vio. Quitar y sustituir siguen igual.
10. **Entrega** con el equipo del mayorista, en su zona y dentro de su estado. Nunca se ofrece a repartidores ni a DoorDash: una paleta no cabe en un carro. Recoger, siempre que la dé.
11. **Factura** por pedido: número, vendedor, comprador (nombre, dirección, su número de orden), cajas, unidades, precio, impuesto por línea, forma de pago y lo devuelto. Pantalla y PDF con
    `lib/pdf-simple.ts`. Los datos se copian al pedir: cambiar el perfil no cambia una factura. No lleva número fiscal del comprador.
12. **Comisión propia** (`mayor`), congelada en el pedido. Nace igual a la de Mercados: nada cambia hasta que el fundador decida (pregunta 1).

### Mercado de agricultores
16. **El puesto es parte del mercado, no un negocio.** Tabla corta `puestos`: mercado, nombre, número o lugar, qué vende, foto, días que viene, formas de pago. Sus productos son `items` del mercado
    con `sell = false`: el pedido normal ya los rechaza (`lib/mercado.ts:175`, `:184`) y la ficha ya los enseña (`lib/merc-publico.ts:48`). Así no se exige a un agricultor abrir una página. Si ya
    tiene una en To'Latino, él mismo la enlaza («Ver su página»).
17. **Quién lo maneja:** el mercado crea el puesto e invita al vendedor con un enlace. El vendedor abre **Mi puesto** (`/puesto/[id]`), fuera del panel: su lista, sus precios, sus apartados y nada
    más. Si no acepta la invitación, lo lleva el mercado. No hay parte nueva en el equipo del panel.
18. **«Esta semana»** caduca solo: cada producto lleva «lo hay hasta» el próximo día de mercado. Pasado ese día baja a «Suele traer». Un toque, «Lo mismo que la semana pasada», lo renueva.
19. **La ficha:** próximo día con su hora, días de la semana, temporada con sus fechas, puestos, esta semana, cómo pagar y Cómo llegar. Fuera de temporada: «Vuelve el 3 de mayo».
20. **Apartar en el puesto:** para el próximo día de mercado, un puesto por apartado, hasta el corte (12 h antes de abrir, ajustable). **$0 en la app**; se paga en el puesto. Contesta el puesto,
    hasta 24 h y nunca después de abrir. Es un `market_order` con `pay_mode 'local'` y su fila en `operation_puesto`, así sale en Mis pedidos y en Transacciones sin nada nuevo.
    Tope por producto y día, opcional. No recogido al cerrar: termina sin cobro.
21. **SNAP y vales** (WIC FMNP y de personas mayores): datos de solo lectura, del mercado y de cada puesto, porque el estado
    [autoriza agricultores, mercados o puestos por separado](https://www.fns.usda.gov/fmnp/wic-farmers-market-nutrition-program). «Lo dice el mercado · confirmado el 3 de mayo. Pregunta antes
    de pagar.» La app no los cobra, no calcula saldos ni dice qué producto cubren los vales. Sin confirmar en 12 meses, deja de salir.
22. **Lluvia:** «Hoy no abrimos» (el mercado) o «No voy» (el puesto) cancela los apartados de ese día y avisa a cada persona. Si el día se cierra desde Horarios, lo hace el barrido.

## Casos límite
| Caso | Mayoreo | Puesto |
|---|---|---|
| Cambia el precio | La línea lleva el precio visto; si no coincide, «cambió, revísalo». Enviado, no cambia | Igual; se guarda el precio del apartado |
| Se agota | «Tengo menos», sustituir con OK o quitar | «Ya no traigo»: avisa a quien lo apartó |
| Cierra por lluvia | Cerrar el día no cancela solo: el panel lista los pedidos y el mayorista propone otra fecha dentro del plazo o cancela con devolución | Decisión 22 |
| Devolución | La ayuda del pedido con foto; parcial o total, con su impuesto; sale en la factura | Directo con el puesto: la app no cobró |
| Por peso | Decisión 8 | «unas 3 lb · se pesa y se paga allá», sin foto ni retención |
| Se apaga el interruptor | Lo vivo termina; solo deja de ofrecerse | Igual |

## Tres extremos
- **Página:** ficha del mayorista (caja, unidad, escalones, mínimo, quién compra) y del mercado (decisión 19); pedido, estado y factura; Mis datos de negocio en la cuenta.
- **Panel:** Tu herramienta › «Vendo al por mayor» (mínimo, quién compra, formas de pago) y «Caja y escalones» por producto; pedidos con el comprador. Mercado: Puestos, invitar, cerrar el día.
- **Super Admin:** interruptores por ciudad `mercados.mayoreo` y `mercados.puestos` (encendidos en pruebas, apagados en una base de producción); tope, plazos y corte en Configuración; comisión en Planes;
  Transacciones filtra mayoreo y puestos; ocultar un puesto o un producto con motivo; Analítica los separa del pedido normal.
- **Ayuda ES/EN:** `comprar-al-por-mayor.md`, `vender-al-por-mayor.md`, `mercado-de-agricultores.md`, `mi-puesto.md`, `admin-mayoreo-y-puestos.md`; se ponen al día `ficha-mercado.md` y `ebt-y-edad.md`.

## Lista de comprobaciones (cada fila es una prueba)
| # | Regla | Tipo |
|---|---|---|
| 1 | Precio, escalón, mínimo y total salen de la base; el precio visto que no coincide se rechaza | dinero |
| 2 | Escalón: justo en el límite, uno menos, dos líneas del mismo producto; con oferta rige el menor | dinero |
| 3 | La base rechaza escalones desordenados, que suban de precio, o más de 4 | dinero |
| 4 | Cantidad entera de 1 a 99 y desde el mínimo de cajas; en un negocio sin mayoreo siguen las cantidades de hoy | dinero |
| 5 | Mínimo del pedido en recoger y en entrega, sin contar impuesto ni envío | dinero |
| 6 | «Tengo menos» baja cantidad, impuesto y comisión; conserva el escalón; nunca sube el total; lo que no hay no vuelve al inventario | dinero |
| 6b | DF · El cargo de servicio es el menor entre el que vio y la cuenta sobre lo que recibe (regla del pedido, mínimo y tope); nunca sube; el de pedido pequeño no aparece; si falta todo, nada; lo que falta después de cobrar no lo mueve | dinero |
| 7 | Comprador, factura y «aceptado» contra «cancelar» o «vencer»: un solo final, un solo cobro, una sola devolución | dinero |
| 8 | Sobre el tope no hay tarjeta aunque la pida el teléfono; la retención más larga es ≤ 6 días | dinero |
| 9 | Pago al recibir: sin comisión, sin cargo de servicio, y nunca aparece como cobrado por To'Latino | dinero |
| 10 | Comisión `mayor` congelada: cambiarla después no toca un pedido hecho ni el resto de Mercados | dinero |
| 11 | Dos a la vez por las últimas cajas: entra uno. Aceptar contra vencer o cancelar: un solo final | carrera |
| 12 | Devolución parcial: artículo e impuesto de esa línea, una sola vez, y la factura lo dice | dinero |
| 16 | Datos del comprador: solo él y el mayorista del pedido; al borrar la cuenta se borra el perfil; lo que exija guardar una factura, según la regla de retención que ya existe | datos |
| 17 | «Solo negocios» se comprueba en el servidor; sin perfil no hay pedido | permiso |
| 18 | Mayoreo nunca aparece en ofertas a repartidores ni en DoorDash; dirección en otro estado: solo recoger | permiso |
| 19 | El vendedor solo lee y cambia su puesto: ni otro puesto, ni el panel, ni los pedidos del mercado | permiso |
| 20 | Invitación: un uso, con vencimiento; quitar al vendedor corta su acceso al momento | permiso |
| 21 | Un apartado de puesto nunca crea filas en `operations` ni en `payments`, ni cuenta en recompensas, reseñas verificadas o ventas | dinero |
| 22 | Tope por producto y día con candado; dos a la vez por lo último, entra uno | carrera |
| 23 | Fecha: solo el próximo día de mercado, en temporada y antes del corte, con el reloj del mercado (medianoche, cambio de hora) | regla |
| 24 | Cerrar el día cancela y avisa una sola vez, por el botón o por el barrido | carrera |
| 25 | «Esta semana» caduca sin que nadie toque nada; SNAP y vales sin confirmar en 12 meses no salen | regla |
| 26 | Del cliente, el puesto ve nombre, lo apartado y el mensaje de la app; no su teléfono | datos |
| 27 | Alcohol y tabaco: ni en mayoreo ni en puestos | regla |
| 28 | La vista de solo lectura del equipo no cambia nada; los carritos y pedidos de antes siguen valiendo | permiso |

Guardianes nuevos, con su «al revés», en `guardianes/fragmentos/productos-p3.mjs`: `mayoreoPrecioDeLaBase` (1-5), `puestoSoloSuyo` (19), `puestoSinCobro` (21).

## Piezas
| Pieza | Modelo | Archivos |
|---|---|---|
| **1. Mayoreo, servidor** | Opus | `0557_mayoreo.sql` (`item_mayoreo`, `mayoreo_settings`, `compradores`, `operation_comprador`, comisión, interruptor, avisos); `lib/mayoreo-comun.ts`, `lib/mayoreo.ts`; ramas en `lib/mercado.ts`, `lib/cobros.ts`, `lib/reparto-comun.ts`; `panel/acciones-mayoreo.ts` |
| **2. Mayoreo, pantallas** | Sonnet | `n/[id]/Mercado.tsx`, `n/[id]/mercado/PedidoMercado.tsx`, `mercado/[num]/` y su factura, `panel/Retail.tsx`, `panel/MercadoPanel.tsx`, `panel/Mayoreo.tsx`, admin, ayuda |
| **3. Puestos, servidor** | Opus | `0558_puestos.sql` (`puestos`, `puesto_items`, `operation_puesto`, invitación, RLS, interruptor, avisos); `lib/puestos-comun.ts`, `lib/puestos.ts`; vista en `lib/mercado.ts`; `lib/barrido.ts` |
| **4. Puestos, pantallas** | Sonnet | `n/[id]/Puestos.tsx` y su entrada en la ficha, `puesto/[id]/`, `panel/Puestos.tsx`, admin, ayuda |

- **Orden:** 1 → 3 en serie; la 2 corre junto a la 3, sin compartir archivos, y la 4 al final. Migraciones 0557 (mayoreo) y 0558 (puestos); 0559-0560 quedan para la revisión.
- Pantallas compuestas con lo que hay en `packages/ui`. Escalones, puesto y factura van primero en captura (teléfono y computadora); si falta una pieza del sistema, se pregunta.
- **Cierre:** una ronda de dos miradas (permisos y datos; dinero y carreras), la verificación completa una vez, UNA subida y hasta 5 capturas.

## Puntos de unión con Auto y Catálogo (no se tocan aquí)
- `acciones-menu.ts`: «Caja y escalones» se guarda con acción propia; la entrada en el editor se añade cuando su pieza esté en `main`. Mientras, vive en Tu herramienta.
- `tasa_articulo`: Auto la amplía con la clase del artículo; aquí solo se llama. La exención se decide aparte y no la redefine.
- Perfil de NEG-MERC-17 y 18 en `lib/catalogo-*` y `tipo-negocio*`: botón Ordenar y Apartar, y «por caja, saco o bulto». `panel.ts`: enlace a Mi puesto para quien también tiene negocio.

## Costo
3,5 días y unos 20 % de los tokens de la semana, estimado por tamaño frente a P-2, no medido: mayoreo 2, puestos 1,5.
## No entra
- **Crédito a 30 o 60 días, débito bancario (ACH), precio por cliente, listas de compra repetida:** son otro producto de dinero; a LAUNCH.
- **Cobrar en línea en el puesto:** el dinero sería de cada agricultor, y cada uno necesitaría su cuenta de cobro. Quien la quiera abre su página de Mercados.
- **Cobrar SNAP o vales en la app:** exige autorización federal y del estado. **Entregar desde el mercado de agricultores**, mapa de puestos, dos temporadas al año (hoy solo cabe una: `panel/acciones.ts:231`).
- **Comprobar solo el certificado** con cada estado y **entregar en otro estado:** cambian el impuesto; esperan al contador. **Cotización formal:** P-5.

## Preguntas para el fundador
1. **¿Qué comisión paga el mayorista?** Hoy sería el 10 %. En un pedido de $1,500 con tarjeta son $150; el procesamiento cuesta unos $44 (a 2.9 % + $0.30, tarifa por confirmar). **Recomiendo 5 %:** paga $75 y quedan unos
   $36 contando el cargo de servicio. Con 3 % quedan unos $6. Faire cobra 15 %. *Mientras:* 10 %, se cambia en Planes sin tocar código.
2. **¿El mayorista vende también a cualquier persona?** **Recomiendo que lo elija cada mayorista**, y que nazca en «Todos»: vende más y no pide papeles. *Mientras:* así.
3. **¿Apartar en un puesto pide plan Pro al mercado?** Los pedidos de Mercados hoy lo piden (`lib/merc-publico.ts:58`). **Recomiendo que sea gratis para los mercados de agricultores:** no pasa dinero
   por la app y trae gente cada semana. *Mientras:* pide Pro, como los demás; es un ajuste de Configuración.
