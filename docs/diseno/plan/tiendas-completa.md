# Tiendas, completa — plan del 23 dic (decisión DQ)

**Propuesta para el OK del fundador; no se construye nada hasta entonces.** Sale de leer el código de las tres puntas en `main` (204bd036) y en la rama de Productos (`claude/carril-comercio`, que en Tiendas solo cambia textos de dinero), y los planes que Tiendas hereda.
**Recorrido en pantalla el 23 dic** (base local, build de `main`, teléfono y computadora, ES/EN): lo de las secciones 1, 2 y 4 que se vio quedó como estaba escrito o se corrigió aquí; lo marcado **[V]** salió del recorrido. Lo que no se pudo ver sigue **[L]**: la renta en una tienda, un negocio suspendido, el sonido de A-2, los informes y D4. Rutas desde `apps/web/`; las líneas son de `main`.
**Este documento no cambia código.** El código de Tiendas es del carril Productos (`lib/apartados.ts`, `lib/layaway.ts`, `lib/apartados-encargo.ts`, `lib/retail.ts` y sus pantallas). Los mandatos los construye esa sesión, o esta con el archivo cedido, en serie (CF).
Lo de seguridad que no deba ser público va al documento privado.

## En corto

- Tiendas tiene 52 subcategorías en 8 familias y 685 sugeridos aprobados. Están cargadas y **apagadas** (`0578`).
  - Entran apagados 31 sugeridos: 30 de abogado, que son los de 3 subcategorías enteras (empeño, consignación y renta de herramienta: 18, 19 y 44, con su control ya en la base, `0570`), y 1 de permiso (la bicicleta usada).
  - **131 productos tienen la clase de impuesto en duda:** no se venden hasta que el contador la decida (porción C).
- El camino central existe:
  - apartar con talla, de 24 a 72 horas, gratis;
  - pagar en línea para recoger, con código (P-1);
  - envío hecho por la tienda;
  - renta con depósito;
  - plan de pagos (layaway);
  - encargos con fecha, foto y campos propios (P-2);
  - Ayuda con «que me devuelvan»; «Devolver» del Super Admin; reseña verificada; analítica.
- **El plan de pagos no está apagado.** Cualquier tienda con tarjeta lo enciende desde su panel (`lib/layaway.ts:29-32`). Le falta el interruptor por estado y ciudad (DI, LAUNCH 2423, bloquea abrir), que construye el carril País (su paquete E).
- Lo heredado ya resuelve mucho:
  - A-1: «no se pudo entregar» y «no me llegó» en lo que se envía;
  - A-2: los apartados suenan en el panel;
  - P-1, P-2, la porción C y CA-5;
  - el plan de Mercados (FK): buscador, catálogo paginado y carga en lote.
- No está al nivel de Shopify ni de Etsy en seis cosas:
  1. **«Agotado» no hace nada:** un producto agotado se sigue apartando.
  2. **No hay cambios ni devoluciones con la regla de la tienda:** la tienda guarda sus días y el cliente nunca los ve.
  3. La talla es una sola lista: no hay talla por color.
  4. No hay buscador dentro de la tienda, el catálogo se corta en 120 y cada producto enseña una foto.
  5. La tienda no puede soltar un apartado confirmado.
  6. No hay pedido a la medida con prueba para aprobar.
- Lo roto va en **una subida propia, antes** (TIE-0). Después vienen nueve mandatos chicos, en serie. Los cuatro primeros dejan bien el apartado y la compra de todos los días.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | «El precio que ves es el que pagas en la caja», y lo que se paga en la caja lleva impuesto que la app no suma. La rama de Productos ya cambió el texto en el apartado y la ayuda (A-2, regla 12): falta comprobarlo después de unir, en todos sus sitios | `app/(app)/n/[id]/Tienda.tsx:75`, `:216`; `apartar/Apartar.tsx:133`; `apartado/[num]/ApartadoEstado.tsx:57`; `lib/onb/cadenas.ts:71`; los textos del CMS; `docs/ayuda/apartar-productos.md:8`, `:99` |
| D2 | **[V]** La Ayuda con formulario se abre solo después de «Lo recogió» (y en lo enviado, también si no llega o se cerró sin entregarse, A-1), hasta 7 días. «No guardaron mi apartado» solo se puede elegir ya recogido; con el apartado confirmado, vencido, sin respuesta, «no lo tienen» o cancelado, El Compa ofrece «Algo no está bien» y contesta «cuando la cita ya pasó»: un callejón. «Que me devuelvan» sale también en un apartado gratis (lo pagado en la caja lo devuelve la tienda allí). El cliente no elige línea ni monto. Falta: devolver con la regla de la tienda | `lib/ayuda-cita.ts:42`, `:83`, `:112`, `:181`, `:461-463`; `ApartadoEstado.tsx:194-196`, `:232` |
| D3 | El plan de pagos se cobra en la app **sin impuesto**: el abono y las cuotas salen del total sin tasa, mientras «pagado para recoger» y el envío sí la llevan. Lo decide el contador | `lib/apartados.ts:265`, `:320` |
| D4 | Latente: `layaway.repararPlanes` soltaría el abono de un plan en «cambio propuesto». Hoy no se llega a ese estado (`lib/apartados.ts:688`), pero la reparación no lo protege (LAUNCH 819) | `lib/layaway.ts:348` |
| D5 | **[V]** **«Devolver» del Super Admin falla en todo apartado:** el botón sale y el servidor contesta «Ese pedido no existe»; el patrón del número no admite «A-». Hoy el equipo no puede devolver un apartado; solo la tienda por la Ayuda. El diálogo, además, trae plantillas de comida | `app/admin/acciones-tx.ts:34` |
| D6 | **[V]** **El detalle de un plan de pagos en el panel está roto:** «PASA undefined NaN undefined · 12 AM», «Recoge en la tienda · paga en la caja» y el total «en la caja», aun con el plan pagado entero en la app. La tienda podría cobrarlo otra vez | `app/panel/Apartados.tsx:50` (lee día y hora, que un plan no tiene) |
| D7 | **[V]** Tras «No se pudo entregar», con el dinero devuelto, el panel sigue diciendo «PAGO: Cobrado». Un apartado pagado en la caja y recogido le dice al cliente «Pagaste $…», una cifra sin impuesto que la app no cobró. Un plan cancelado sigue enseñando cuotas «POR PAGAR» y «ATRASADO», y no dice cuánto volvió a la tarjeta | `app/panel/Apartados.tsx`; `ApartadoEstado.tsx` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **«Agotado» no lo lee ni el apartado ni el encargo.** El editor dice «se ve atenuado y no se puede pedir», pero la tienda solo mira existencias, y lo que no lleva la cuenta sale con 99 | `app/panel/Menu.tsx:413`; `lib/apartados.ts:70-80`, `:75`; `lib/apartados-encargo.ts` |
| S2 | Lo de 21+ y «solo en la tienda» **desaparece** de la página, aunque el editor promete que «sale en tu página con su precio, pero no se pide ni se aparta» | `Menu.tsx:389-390`; `lib/visible-publico.ts` (`ARTICULO_TIENDA_VIVO`) |
| S3 | El editor ofrece «Cuenta del día», «Máximo por pedido», horario, grupos de opciones, canales y fotos 2 a 5. El apartado no lee ninguno: la cuenta del día sale como 99, el máximo es 3 fijo y solo enseña la primera foto | `Menu.tsx:396-430`; `lib/apartados.ts:50`, `:71`, `:75`, `:254` |
| S4 | **La tienda no puede soltar un apartado confirmado**, ni para recoger ni por enviar (solo tiene «Lo recogió» o «Enviado»). El equipo de To'Latino tampoco: «Cancelar pedido» es solo de pedidos | `app/panel/Apartados.tsx:88-123`; `lib/admin-tx.ts:143-144` |
| S5 | Los días de cambio se guardan (de 0 a 90) y el panel promete «Sale en tu página»; ninguna pantalla del cliente los enseña | `app/panel/Retail.tsx:78-79`; `app/panel/acciones-retail.ts:101`; `lib/retail.ts:44` |
| S6 | **[V]** Con el plan de pagos apagado, **o si la tienda deja de cobrar con tarjeta** aunque el plan siga encendido, lo que se vende «en plan» desaparece y no se puede comprar de ninguna forma: el servidor no deja apartarlo sin plan. Una tienda toda en plan queda con Productos vacío y sin explicación, y un carrito guardado falla al final pidiendo aceptar un acuerdo que no existe | `Tienda.tsx:137`, `:151`; `lib/apartados.ts:221`, `:258-260` |
| S7 | **[V]** La tienda ve 40 apartados (uno confirmado y pagado quedó fuera), y los terminados un día. En Mi cuenta › Pedidos salen 20 apartados activos y ningún terminado; el historial está solo en Citas y reservas › Pasadas, con un tope de 30 compartido con planes, rentas, inscripciones y visitas, ordenado por lo más nuevo: lo abierto puede dejarlo en cero. La portada dice «Tu semana está libre» con un apartado mañana. Sin «ver más» | `lib/apartados.ts:521-529`, `:537-550`; `lib/mi-cuenta.ts:249` |
| S8 | **[V]** Un encargo cobrado y un plan terminado de pagar que nadie recoge no vencen nunca, y no hay regla para su dinero | `lib/apartados.ts:303`, `:860`; `lib/apartados-encargo.ts:22` |
| S9 | **[V]** **El carrito, al añadir la línea 11, borra la primera sin avisar**, y la barra sigue diciendo «10 artículos». Las tallas que quedaron en 0 siguen en el carrito y en el total, sin marca | `Tienda.tsx:57` (`.slice(-10)`) |
| S10 | **[V]** Un «Servicio en la tienda» (ruedo de pantalón) se aparta como mercancía («EN EXISTENCIA», «¿Cuántos?», 48 horas) y se puede pedir por envío | `Tienda.tsx`; `lib/apartados.ts` |
| S11 | **[V]** En una tienda no hay agenda ni tope por día de encargos: `/panel/<tienda>/encargos` manda a Hoy, porque solo se deja a Comida. El encargo se ve solo en Hoy › Apartados | `app/panel/[id]/[[...r]]/page.tsx:155` |
| S12 | **[V]** El editor de un producto de tienda enseña cosas de Comida: «Delivery», «¿DoorDash lo puede llevar?», alergias, «Tiempo extra de cocina» y «porciones». Escribir 23 tallas guarda 20 y dice «Guardado», sin aviso. Duplicar publica la copia al momento | `Menu.tsx` |

### Promesas que nadie cumple
- **«El precio que ves es el que pagas en la caja»** (D1).
- **«Agotado: se ve atenuado y no se puede pedir»** (S1).
- **Lo de 21+ y «solo en la tienda» «sale con su precio»** (S2).
- **«Cambios con el recibo… Sale en tu página»** (S5).
- **«CAMBIOS Y DEVOLUCIONES» se pregunta en la reseña** (`app/(app)/n/[id]/resena/Escribir.tsx:125`), y el cliente no sabe la regla.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría | filtros de Tiendas; familias al encender el catálogo (CA-2b) | | comprobarlo encendido |
| Ficha | cuadrícula y lista, «Lo más pedido», guardar (`Tienda.tsx:39`, `:105-156`, `:222`); renta con depósito (`/n/[id]/rentar`) | 120 productos (`lib/apartados.ts:78`); las secciones llegan y no se usan | **buscador**, secciones, catálogo paginado por cursor |
| Producto | hoja con talla, «quedan N», de 1 a 3 (`Tienda.tsx:191-214`) | una foto | galería; **talla por color**; «se compra en la tienda» para 21+ y «solo en la tienda» (S2); la regla de cambios a la vista |
| Carrito | por tienda, en el aparato, 10 líneas (`Tienda.tsx:30`) | | aviso cuando un producto se cae |
| Apartar | qué, cuándo y revisar; hoy, mañana o pasado (`apartar/Apartar.tsx:106-133`) | | recordatorio antes de vencer |
| Pagar para recoger | tarjeta, código de 4 cifras o identificación (P-1; `lib/apartados.ts:90-98`, `:297-301`) | interruptor `tiendas.pago_recoger`, encendido solo en pruebas | carteras (C-7b) |
| Envío | la tienda envía, con costo, gratis desde un monto, días y un enlace de rastreo opcional (`Apartar.tsx:176-192`; `lib/apartados.ts:732-735`) | el rastreo es un enlace libre: nadie lo puede comprobar | transportista y número; entrega local por zonas |
| Plan de pagos | abono, calendario, pagar la cuota (`ApartadoEstado.tsx:98-100`, `:154`, `:209-217`) | sin impuesto (D3); sin interruptor (DI) | |
| Encargo | fecha, campos, foto, se paga al aceptar (P-2) | | **a la medida**: boceto, precio de la tienda, prueba para aprobar (TIE-5) |
| Cita y por libra | | | subcategorías con «Pedir cita» (04, 05, 11, 46) y lavandería por libra: comprobar o construir (TIE-1b) |
| Estado | cómo llegar, cancelar, quitar lo que falta, aceptar otra talla, pagar la cuota (`ApartadoEstado.tsx:153-161`) | | soltar desde la tienda (S4); cambios |
| Cambios y devoluciones | por la Ayuda, por monto, 7 días (D2) | | con la regla de la tienda, por línea (TIE-2) |
| Reseña y Mi cuenta | reseña verificada; lista y detalle, dentro de «Citas» | sin «ver más» ni historial en Pedidos (S7) | volver a apartar lo mismo |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | los pasos comunes; sugeridos por subcategoría (CA-5, `app/panel/SugeridosCat.tsx`) | | botón y permiso por subcategoría; encendido por familia; «Cotizar» (10, 48, 50) va por TIE-5 |
| Productos | editor compartido con el menú: unidad, talla, plan o servicio; hasta 20 tallas; 21+ y «solo en la tienda» (`Menu.tsx:374-390`; `acciones-menu.ts:130-144`); duplicar y agotar en lote (`Menu.tsx:211`, `:453`) | lo que el apartado no lee (S1, S3) | **talla por color con existencia por combinación**; subir y cambiar en lote |
| Existencias | por talla, de una en una (`acciones-retail.ts`, `tallaExistencia`; `lib/retail.ts:29-37`) | las tallas nuevas empiezan en 0 | poner la cantidad de una vez |
| Tallas y apartados | horas, plan, días de cambio, efectivo, envío, pagar para recoger (`app/panel/Retail.tsx`) | días de cambio que nadie ve (S5) | la regla completa: días, venta final por producto, cambio de talla |
| Apartados | confirmar, falta uno, otra talla, no lo tengo, recogido, enviado, plan (`app/panel/Apartados.tsx:62-123`); cancelar un encargo o un plan (`acciones-apartados.ts:22`); suena (A-2) | 40 a la vista (S7) | soltar un confirmado (S4); recibir un cambio o una devolución |
| Encargos | el encargo por producto, con días de anticipación; se ve en Hoy › Apartados | | agenda y tope por día (S11); a la medida, con prueba |
| Informes | | | lo más apartado, lo que no se recoge, faltó la talla (Pro) |

### Repartidor
- **Hoy no hay:** la tienda envía por su cuenta, sin repartidor de To'Latino.
- **Con TIE-6,** el equipo de la tienda entrega con el reparto de Comida:
  - ve nombre e inicial, dirección y franja;
  - nunca el teléfono, el precio, las notas ni las fotos;
  - entrega en la mano, con el código del cliente o una foto.

### Super Admin
- **Existe [L]:**
  - analítica de apartados, enviados y «faltó la talla» (`app/admin/Analitica.tsx:185-187`), y de encargos (`:498`);
  - transacciones con talla, forma de pago y plan (`lib/admin-tx.ts:122-141`);
  - **el botón «Devolver» de un apartado cobrado con tarjeta** (`app/admin/Transacciones.tsx:56`; `acciones-tx.ts:47`, la clase de cobro `full`, con monto total o parcial), con rol de dinero, motivo, auditoría y nunca sobre su propio negocio. **[V] Hoy falla en todo apartado (D5)**;
  - productos con edad y «solo en la tienda» (`lib/admin-negocios.ts:203`);
  - interruptores por ciudad (`0540:20`, `0543:192-194`).
- **Falta:**
  - colas de devoluciones y cambios, de apartados pagados que no se recogen, de encargos y planes sin recoger (S8), y de tiendas con mucho «no lo tengo»;
  - «Cancelar» o soltar un apartado (S4);
  - «Devolver» para el plan de pagos, que hoy solo devuelve el cobro `full`;
  - ver y corregir la regla de cambios, la venta final, las variantes, las zonas y los pedidos a la medida de una tienda;
  - interruptor por ciudad de cambios, a la medida y entrega local;
  - plazos y topes en Configuración.

### Dónde queda cada «falta»
| Va en | Qué |
|---|---|
| TIE-0 | S1 a S4, S6 y S8 |
| TIE-1 | familias, botón y permiso por subcategoría, encendidos |
| TIE-1b | cita y por libra |
| TIE-2 | cambios y devoluciones por línea; Ayuda en el momento; devolución al momento en lo enviado; el rastreo con transportista y número |
| TIE-3 | buscador, secciones, catálogo paginado, galería, aviso de producto caído, «ver más», recordatorio, volver a apartar |
| TIE-4 | talla por color, existencias y carga en lote |
| TIE-5 | a la medida, con prueba; «Cotizar» |
| TIE-6 | entrega local por zonas; entrega de los encargos |
| TIE-8 | colas, informes, controles y topes del Super Admin |

**Después de abrir** (el fundador puede subir cualquiera):
- venta en el mostrador sobre la misma existencia;
- código de barras;
- cuotas con un tercero (Affirm o Klarna);
- conexión con Shopify o Square;
- seguro de envío;
- rastreo leído del transportista.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Shopify** | Existencia por variante, con hasta tres opciones, editable en lote o con hoja de cálculo ([variantes](https://shopify.dev/changelog/the-product-variant-limit-is-now-2048-for-all-merchants), [CSV](https://help.shopify.com/en/manual/inventory-and-locations/setup/inventory-csv)) | TIE-4, con dos opciones |
| **Shopify** | Recoger en la tienda con «listo para recoger», instrucciones del local y «recogido» marcado por el personal ([recoger](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/order-management/local-pickup-for-online-orders)) | ya existe; el recordatorio, en TIE-3 |
| **Shopify** | Reglas de devolución de la tienda (ventana, «venta final», cargo de reposición); el cliente pide desde su cuenta y la tienda aprueba o rechaza ([reglas](https://help.shopify.com/en/manual/fulfillment/managing-orders/returns/return-rules), [autoservicio](https://help.shopify.com/en/manual/fulfillment/managing-orders/returns/self-serve-returns/management)) | TIE-2, sin cargo de reposición (decisión 1) |
| **Shopify** | Entrega local por zonas, por radio o código postal, con mínimo y tarifa ([entrega local](https://help.shopify.com/en/manual/fulfillment/setup/delivery-methods/local-delivery)) | TIE-6 |
| **Etsy** | La política de devolución se ve en cada producto, de 7 a 90 días ([políticas](https://help.etsy.com/hc/en-us/articles/7869401615255-How-do-I-Set-Return-Policies-on-My-Listings-)) | TIE-2 |
| **Etsy** | Pedido personalizado: el vendedor contesta con su precio y su plazo ([a la medida](https://help.etsy.com/hc/en-in/articles/115015440167-How-to-Request-a-Personalised-or-Custom-Item)) | TIE-5, con prueba para aprobar |
| **Etsy** | Lo perdido en el envío: el vendedor queda cubierto si el rastreo muestra entregado a la dirección del recibo ([protección](https://www.etsy.com/uk/help/article/364)) | decisión 3 |
| **Etsy** | Tiempo de preparación por producto con fecha límite de envío ([preparación](https://help.etsy.com/hc/en-us/articles/115015588087-How-to-Set-Processing-Times-and-Ship-By-Dates)) | TIE-5 y el envío de hoy (6 días) |

- **Límite de la comparación.** La red no dejó abrir las páginas de Shopify ni de Etsy: todo sale del buscador del 23 dic, y hay que confirmar las cifras antes de fijar reglas.
- **Lo que no se encontró:** qué hace Shopify con lo pagado y no recogido, un anticipo nativo, ni la aprobación de una prueba.
- **Lo que tendremos y ellas no juntan:**
  - apartar gratis;
  - que el cliente pida el cambio de talla (Shopify no deja);
  - la prueba para aprobar;
  - renta, encargo y apartado en la misma página;
  - español primero.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| La tienda no contesta | vence 30 minutos antes de la hora de recoger (como hoy, `lib/apartados.ts:311`); en envío y plan, a las 4 horas; suena y se repite (A-2) |
| No tiene la talla | **[V]** «Falta esa talla»: la tienda ofrece otra talla con existencia, al mismo precio (cualquiera, no solo la de al lado); el cliente la acepta, la quita o cancela, en 24 horas. La talla que faltó queda en 0 (como hoy) |
| Se le dañó o lo vendió ya confirmado | la tienda lo suelta con un motivo y el cliente recibe aviso. Lo que pasa con el dinero depende de cómo se pagó:<ul><li>**retenido** (pagado para recoger, o envío sin salir): se libera todo;</li><li>**plan de pagos:** vuelve todo lo abonado, **sin el cargo de cancelación**; lo de la app a la tarjeta y lo de la tienda, en la tienda;</li><li>**encargo:** el «cancelar» de P-2, que devuelve todo;</li><li>**envío ya salido:** no se suelta; es «no se pudo entregar» (A-1).</li></ul>Cuenta en su tasa de «no lo tengo» |
| Se agotó mientras apartaban | la base no deja apartar más de lo que hay (`:236-255`); «agotado» también lo cierra (S1) |
| No lo recogió, apartado gratis | vence, vuelve a la existencia y no pasa nada más (como hoy) |
| No lo recogió y pagó en línea | se libera todo al vencer, sin cargo: ya lo hace el código (`:860-866`). La regla de las veces seguidas está en la decisión 4 |
| Encargo cobrado o plan terminado, y nadie lo recoge | avisos el día y a los 3 días. La tienda lo guarda los días que diga (dato, 30 de fábrica); después va a la cola del equipo, que decide con la tienda. Nada se devuelve solo ni se cobra más (S8) |
| Llega y no le guardaron el apartado | Ayuda en el momento, con su número: si pagó, se libera o se devuelve todo, y cuenta para la tienda. Con ese reclamo abierto, el apartado solo se entrega con el código, no con identificación |
| Cambio de talla | siempre al precio que pagó: no se cobra ni se devuelve nada. La talla nueva se reserva cuando la tienda acepta; la vieja vuelve a la existencia cuando la tienda la recibe. Solo hay diferencia si TIE-4 da precio por combinación:<ul><li>si la nueva cuesta menos, vuelve la diferencia con su impuesto y la comisión en proporción;</li><li>si cuesta más, el cliente la paga en la app, presente, viendo el total nuevo: nunca se cobra sola;</li><li>si pagó en la caja, la diferencia va en la caja</li></ul> |
| Devolución | dentro de los días de la tienda, salvo «venta final». Los días cuentan desde «Lo recogió»; en lo enviado, desde «Entregado» o, si la tienda no lo marcó, desde el último día de su rango.<ul><li>Lo pagado en línea vuelve a la tarjeta cuando la tienda lo recibe; lo pagado en la caja lo devuelve la tienda allí.</li><li>Vuelven la línea y su impuesto. El envío vuelve solo si vuelve todo y la causa es de la tienda; el envío de regreso lo paga el cliente.</li><li>La existencia no vuelve sola: la pone la tienda al recibirlo.</li><li>Si la tienda no contesta en 24 horas, entra el equipo (como la Ayuda)</li></ul> |
| Lo enviado no llegó | A-1: desde el último día del rango más 2, y el equipo a los 7. Con rastreo, decisión 3 |
| Llegó dañado o no es lo que pidió | devolución al momento según la decisión 2, o devolución normal |
| Entrega local y nadie abre | con las tres pruebas de A-1 (5 minutos, dos llamadas y foto, con la llamada oculta), vuelve todo menos la tarifa de entrega, que es la regla de DD. Sin ellas es «no se pudo entregar», y vuelve todo. Cambia A-1 solo para la entrega local (decisión 6) |
| A la medida: no le gusta la prueba | la cambia la tienda las veces que diga su regla; la cancelación sigue la decisión 5. Si el cliente no contesta la prueba en los días que diga la tienda (dato), la tienda puede cerrar el pedido y el equipo decide sobre lo pagado |
| A la medida: la tienda no llega a la fecha | el cliente cancela y vuelve todo |
| Plan de pagos | 4r: el atraso de 14 días cancela según el acuerdo aceptado |
| 21+ y «solo en la tienda» | sale con su precio y «se compra en la tienda»; nunca se aparta ni se envía (S2) |
| Cambia el precio con el apartado hecho | rige el que vio: queda escrito en las líneas al enviarlo (0434 no lo protege: es solo de pedidos). TIE-2 prueba que ningún camino lo recalcula |
| Negocio suspendido o permiso vencido | DE y DH: termina o devuelve lo aceptado; el plan de pagos se pausa y no cobra |

## 5. Las reglas que se fijan antes de construir

### Dinero (lo que será al terminar)
| | Paga | Comisión | Cargo de servicio | Si el cliente cancela |
|---|---|---|---|---|
| Apartar | nada en la app; en la caja | 0 | no | gratis, siempre |
| Pagar en línea para recoger | se retiene al apartar y se cobra al entregar, con código o identificación (P-1) | 6 % (`fee_rules 'apt'`) | no, como hoy | gratis hasta recogerlo |
| Envío | tarjeta, con el envío y el impuesto | 6 %, solo sobre los artículos | no | gratis hasta que sale |
| Entrega local | tarjeta; se retiene al apartar y se cobra al entregar con el código | 6 %, solo sobre los artículos; la tarifa es de la tienda | no | gratis hasta que sale |
| Plan de pagos | abono y cuotas (4r); el impuesto, decisión del contador (D3) | 6 % de lo pagado en la app; 0 de lo pagado en la tienda | no | según el acuerdo |
| Encargo | todo al aceptar (P-2, DB) | 6 % | no | gratis hasta que empieza la preparación |
| A la medida | decisión 5 | 6 % | no | decisión 5 |

- **Comisión:** sobre los artículos, sin envío ni impuesto (`lib/apartados.ts:907-922`). Vuelve en proporción al devolver.
- **Cargo de servicio:** Tiendas no lo cobra hoy (BO lo puso en Comida y Mercados) y este plan no lo añade.
- **Impuesto:** una sola fuente, la porción C, con tres decimales.
- **Tope de la devolución, doble:**
  - por línea: lo que pagó esa línea con su impuesto, menos lo ya devuelto de ella;
  - por apartado: lo cobrado menos lo devuelto.
  - Toda devolución de Tiendas, también la de Transacciones, anota su línea; la que no la tenga se reparte entre las líneas en proporción.
  - Una devolución parcial de una línea no cierra el resto de esa línea.
- **Disputas (EA-3, C-5b):** las paga la tienda que cobró, menos lo devuelto.
  - To'Latino pone el cargo del banco y paga las que sean culpa suya y las de entrega probada.
  - **Entrega probada es solo la hecha con el código del cliente.** Lo entregado con identificación es palabra de la tienda: su disputa perdida la paga la tienda.
  - Hasta C-5b rige BJ.
- **Guardianes (regla 6).** Cada función nueva de dinero, permisos o datos nace con su guardián y su «al revés»:
  - agotado, 21+ y «solo en la tienda» nunca se apartan ni se envían;
  - soltar, devolver y aceptar un cambio piden el permiso en el servidor;
  - la devolución respeta su tope por línea;
  - lo hecho a la medida cobra según su etapa;
  - los datos nuevos están en el mapa de datos.

### Carreras (cada una es una prueba)
- **Soltar contra entregar:** toma los candados en el orden de la entrega (cobro, después apartado). Compite también con el barrido de vencidos, con «cancelar» del cliente y con la vuelta a la caja.
- **El reclamo «no me guardaron» contra «Lo recogió» con identificación.**
- **Pedir un cambio contra una devolución** de la misma línea.
- **El cambio contra otra persona** que aparta la última unidad de esa talla.
- **La tienda, el equipo y la devolución al momento a la vez:** gana una sola, con la llave del caso.
- **Devolver o cambiar con el cobro de la entrega pendiente:** espera al cobro; si sigue retenido, se cobra menos en vez de devolver.
- **Devolver contra la vuelta a la caja:** lo pagado en la caja no se devuelve en la app.
- **La cuota del plan contra soltar o cancelar.**
- **El proceso muere después de guardar:** el barrido termina la devolución, una sola vez.
- **El doble toque en cada botón.**

### Por estado, siempre dato (DG)
Todo lo que cambia por estado es una regla en la base; sin regla, queda apagado. Ningún texto nombra un estado. Entra en esto:
- **el plan de pagos** (leyes de layaway, LAUNCH 172; el interruptor de DI);
- **el impuesto de cada clase de ropa** (LAUNCH 2462) y el del plan de pagos (D3);
- **el envío a otro estado:** hoy sale sin impuesto (DA). Antes de abrir de verdad se carga la regla del estado de destino; sin regla, no se ofrece el envío a ese estado;
- **la segunda mano** (LAUNCH 2482);
- **empeño y consignación** (abogado).

### Personas y datos
- **El apartado sigue la regla de datos de los encargos** (P-2b).
- **Toda tabla o columna nueva** (cambios, devoluciones, pruebas, medidas, zonas) entra en `packages/db/mapa-de-datos.json`, en «Tus datos» y en borrar la cuenta, con su guardián.
- **El código de recoger** nunca llega al panel (`Apartados.tsx:103`, como hoy).
- **La dirección de envío** la ve la tienda solo con el apartado confirmado; después, ni ella ni el equipo (`lib/apartados.ts:517`, como hoy).
  - Para un reclamo de «no llegó» la compara el equipo, con el caso abierto y dejando constancia: ese acceso no existe hoy y se construye en TIE-2.
  - El dato no se borra mientras el reclamo o la disputa estén abiertos.
- **Las fotos de un pedido a la medida** (referencia, boceto, prueba) siguen la regla de P-2:
  - las ven quien encargó y la tienda, hasta 30 días después de terminar; el equipo nunca (`lib/fotos-privadas.ts:120`);
  - que el equipo las vea con un caso abierto sería un permiso nuevo, con migración, guardián, constancia y revisión de otro modelo. Este plan no lo pide.
- **Las fotos de una devolución** las ven el cliente, la tienda y el equipo con caso, y no se purgan mientras haya reclamo o disputa.
- **La regla de «dos veces sin pasar»** (decisión 4) guarda solo la cuenta, por 30 días.
- **La nota** no lleva teléfonos (`:212`, como hoy).

### Permisos del equipo
- **Con «Hoy y pedidos»:**
  - confirmar, falta una, otra talla y no lo tengo;
  - listo, recogido, enviado y entregado;
  - anotar el pago en la tienda;
  - soltar un confirmado sin pago y aceptar un cambio sin diferencia.
- **Con el dueño, todo el panel, o «Hoy y pedidos» y además «Cobros»** (como hoy, `acciones-apartados.ts:22`; `acciones-citas.ts:120`):
  - cancelar un plan o un encargo cobrado;
  - cerrar un envío no entregado;
  - soltar un confirmado pagado;
  - aceptar o rechazar una devolución, y devolver desde la Ayuda;
  - aceptar un cambio con diferencia.
- **Con «Lo que vendes»:** la venta final por producto y las zonas de entrega.
- **Solo el dueño o todo el panel:** la regla de cambios, y el precio y la parte que se cobra antes en lo hecho a la medida.
- **Super Admin:** la regla de Transacciones que ya existe.
- **Todo esto lo comprueba el servidor.**

### Gratis y Pro
| Función | Gratis | Pro |
|---|---|---|
| Apartar, pagar para recoger, envío, cambios y devoluciones | sí | sí |
| Talla por color, existencias | sí | sí |
| Subir en lote, informes, entrega local, a la medida | no | sí |
| Plan de pagos | como hoy, con su interruptor (DI) | |

Lo que ve la página de una tienda Gratis se decide con LAUNCH 65, que ya pide el OK. El tope nunca corta un apartado ya hecho.

## 6. Lo que se construye, en orden (en serie, CF)

**Heredado, no se cuenta aquí:**
- A-1, A-2, P-1, P-2, la porción C, CA-5 y el control de subcategoría (`0570`);
- 4r, el plan de pagos, ya construido;
- **el interruptor del plan de pagos y de la renta (DI):** lo construye el carril País en su paquete E. TIE-7 solo lo comprueba.

**De Comida y Mercados se reusa, y Tiendas repite sus pruebas:**
- C-3: lo que llega mal, la devolución al momento y el reparto;
- C-5: el impuesto que falta;
- C-5b: las disputas;
- C-7b: las carteras;
- C-7c: el precio que pone el negocio y su aprobación. El depósito, el resto y la prueba no existen en C-7c: son de TIE-5;
- MER-3a: el buscador y el catálogo paginado, la misma pieza;
- MER-5: la carga en lote, la misma pieza.

Si la pieza no está servida, el mandato de Tiendas espera o cambia de sitio: no se construye dos veces. **La devolución al momento cuenta dos al mes por persona, sumando todas las categorías** (EA-2; FK, decisión 3 de Mercados).

| | Mandato | Qué deja hecho | Necesita | Se puede encender | Horas | % tokens |
|---|---|---|---|---|---|---|
| **TIE-0** | Lo roto (subida propia) | <ul><li>S1: «agotado» cierra el apartado y el encargo</li><li>S2: 21+ y «solo en la tienda» salen con su precio</li><li>S3</li><li>S4: soltar un confirmado, con su guardián y su «al revés»</li><li>S6: con el plan apagado, se vende por unidad o «se compra en la tienda»</li><li>S8</li><li>S9: el carrito no deja añadir la línea 11 y dice por qué</li><li>S10: el servicio en la tienda no se aparta como mercancía</li><li>S12: el editor de tienda sin lo de Comida, y avisa del tope de tallas</li><li>D1 en todos sus sitios</li><li>D5: «Devolver» admite los apartados, con su guardián y su «al revés»</li><li>D6 y D7: lo que dicen el panel y el cliente del dinero de un plan, de lo devuelto y de lo pagado en la caja</li><li>D4: la reparación trata «cambio propuesto» como vivo</li><li>las promesas</li></ul> | | | 8 a 9 | 18 |
| **TIE-1** | Encender por familia | <ul><li>alta, sugeridos y familias comprobados encendidos</li><li>botón y permiso por subcategoría</li><li>el control de 18, 19 y 44, comprobado (marcar 2449 y 2460, que son la misma)</li><li>los 131 en duda, contados por familia antes de encender</li><li>la licencia de segunda mano (2482)</li></ul> | porción C | Ropa y calzado, regalos | 3 a 4 | 8 |
| **TIE-1b** | Cita y por libra | <ul><li>«Pedir cita» en las 4 subcategorías que la traen, con el motor de citas (sastrería, estética canina y las demás)</li><li>lavandería por libra, con el peso de Mercados</li><li>las vacunas se revisan en la tienda, sin guardar el carnet (decisión 7)</li></ul> | | esas subcategorías | 4 a 5 | 9 |
| **TIE-2** | Cambios y devoluciones | <ul><li>sobre la solicitud de Ayuda que ya existe, no un motor nuevo: «talla» y «cambio» pasan a ser cambio y devolución, con línea obligatoria</li><li>el plazo es el de la regla copiada al apartado</li><li>una solicitud por línea</li><li>la regla de la tienda a la vista</li><li>Ayuda en el momento (D2)</li><li>devolución al momento en lo enviado (decisión 2)</li><li>rastreo con transportista y número; firma al recibir que la tienda puede exigir, sugerida desde un monto</li><li>el acceso del equipo a la dirección con caso abierto</li><li>sus carreras</li></ul> | C-3 | | 10 a 12 | 24 |
| **TIE-3** | Buscar y apartar mejor | <ul><li>buscador, secciones y catálogo paginado (MER-3a)</li><li>galería</li><li>aviso de producto caído</li><li>«ver más» (S7)</li><li>recordatorio antes de vencer</li><li>volver a apartar</li><li>filtro «paga en línea» y «Ya llegué» (2431)</li></ul> | MER-3a | | 4 a 5 | 10 |
| **TIE-4** | Talla y color | <ul><li>dos opciones con existencia, y precio si se quiere, por combinación</li><li>poner la cantidad de una vez</li><li>carga en lote (MER-5)</li></ul> | MER-5 | | 7 a 9 | 17 |
| **TIE-5** | A la medida | <ul><li>boceto o foto, precio de la tienda, prueba para aprobar y cancelación por etapa (decisión 5)</li><li>«Cotizar» de 10, 48 y 50</li><li>quinceañera, joyería, grabado, uniformes</li><li>sobre P-2 y C-7c</li></ul> | C-7c | a la medida | 8 a 10 | 19 |
| **TIE-6** | Entrega local | <ul><li>zonas por radio o código postal, con mínimo y tarifa</li><li>el equipo de la tienda, con código al recibir, sobre el reparto de Comida</li><li>«nadie abre»</li><li>la entrega de los encargos con fecha y de lo hecho a la medida, con las reglas de P-2b (DD: franja de una hora, solo tarjeta, código o foto, «no me llegó» hasta 7 días)</li></ul> | C-3 | | 6 a 7 | 14 |
| **TIE-7** | Lo que necesita abogado | <ul><li>empeño, renta de herramienta, consignación, plan de pagos y renta, comprobados con el interruptor de DI cuando exista</li><li>el impuesto del plan (D3) según el contador; sin respuesta, el plan no se enciende fuera del sandbox</li></ul> | paquete E de País | apagadas | 3 a 4 | 7 |
| **TIE-8** | Super Admin y cierre | <ul><li>colas, controles, interruptores y topes del Super Admin (sección 2)</li><li>el gasto en disputas de envío a la vista, con su aviso al pasar de $500 al mes por ciudad (decisión 3)</li><li>«Devolver» para el plan de pagos</li><li>informes de la tienda</li><li>triángulo, comparación final, capturas en teléfono y computadora</li><li>una prueba por familia, El Compa</li></ul> | | las 8 | 9 a 11 | 21 |

- **Total: 62 a 76 horas y cerca del 147 % de los tokens de una semana** (sin TIE-0, 54 a 67 horas y 129 %). Es menos que Mercados (154 %) porque el apartado, el pago para recoger, el envío y el plan ya existen, y el buscador y la carga en lote salen de Mercados.
- **Cómo se estimó:** las horas salen de lo que tardaron P-1 y P-2; el porcentaje es una estimación.
- **Lo primero:** TIE-0 a TIE-3 (con TIE-1b) son el 69 % de los tokens de una semana y dejan bien el apartado y la compra de todos los días.
- **Lo sensible** (TIE-0, TIE-2, TIE-4, TIE-5, TIE-6, TIE-7 y TIE-8) lo escribe un modelo y lo revisa otro, de dos miradas.
- **Cada mandato** sale en una subida, con sus capturas, su ayuda ES/EN y las acciones de El Compa.
- **Migraciones:** del rango de Productos.

### Ayuda de El Compa (regla 9)
| Mandato | Documento | Qué contesta El Compa |
|---|---|---|
| TIE-0 | `apartar-productos.md` (agotado, soltar, precio en la caja); `panel-equipo-acceso-por-parte.md` | «¿Por qué no puedo apartarlo?» |
| TIE-1, TIE-1b | `productos-mercados-tiendas.md` | para el dueño: «¿Cómo activo mis productos?» |
| TIE-2 | `cambios-y-devoluciones.md` nuevo; `privacidad.md`; `panel-equipo-acceso-por-parte.md` | «¿Puedo cambiar la talla?», «¿Cuántos días tengo?» (lee la regla de esa tienda) |
| TIE-3 | `apartar-productos.md` | «¿Cuánto tiempo me lo guardan?» |
| TIE-4 | `tu-herramienta-mercados-tiendas.md` | para el dueño: «¿Cómo pongo talla y color?» |
| TIE-5 | `encargos-de-tiendas.md`; `privacidad.md` | «¿Me devuelven lo que pagué?» |
| TIE-6 | `envio-de-tiendas.md` nuevo | «¿Me lo traen?», «No me llegó» |
| TIE-7 | `plan-de-pagos-layaway.md` | nunca promete un plan que no esté encendido |
| TIE-8 | `tu-herramienta-mercados-tiendas.md`; `admin-*` del equipo (no es de El Compa) | «¿Qué me dicen los informes?» |

## 7. Pendiente de antes, y dónde entra

**De LAUNCH.** Los números son los de `main`; los marcados «(Productos)» son de la LAUNCH de `claude/carril-comercio`.
| Entrada | Qué es | Va en |
|---|---|---|
| 819 | el abono que la reparación soltaría | TIE-0 |
| 65 | lo que ve una tienda Gratis | TIE-1, con su OK |
| 154 | el SMS del apartado | con las cuentas reales |
| 172 | leyes de layaway por estado | TIE-7 |
| 1149, 2462 | exentos y tasas de la ropa, con el contador | porción C y C-5 |
| 2423 | DI, el interruptor del plan de pagos y de la renta | paquete E de País; bloquea abrir |
| 2431 | el impuesto del envío y las exenciones | C-5 |
| 2431 | filtro «paga en línea» y «Ya llegué» | TIE-3 |
| 2449, 2460 | las 3 subcategorías de abogado (son la misma entrada) | TIE-1 |
| 2473 (Productos) | la llamada oculta para «nadie abre» en envío y entrega local | con las cuentas reales; bloquea abrir |
| 2482 (Productos) | la licencia de segunda mano sin regla | TIE-1; bloquea encender |
| 2478 y 2465 (Productos) | lo perdido por disputa sigue diciendo «PAGADO» | C-5b; bloquea abrir |
| 2476 (Productos) | la zona horaria fija en apartados y panel | TIE-0 o antes de otra zona |
| 2454, 2455 (Productos) | lo que está en curso al suspender | DE; bloquea abrir |

**Dudas del catálogo** (`catalogo-tiendas.md:1636-1643` y las de cada subcategoría). Rige lo más conservador hasta que se pida otra cosa:
- empeño, solo como directorio;
- lo usado, solo donde la lista lo marca, con su aviso;
- telas por unidad, con la yarda en el nombre;
- en autopartes, el vehículo se escribe en la nota;
- vestidos y trajes sin renta;
- estética canina, solo con lo que trae la lista, y las vacunas se revisan en la tienda;
- sin marcas en el nombre;
- santería: se nombra el producto, nunca lo que promete;
- sin propano ni químicos;
- sin armas ni animales vivos («Lo sensible» de la lista);
- las dudas de cada subcategoría quedan como está la lista.

**Preguntas abiertas de la fase 4** (`fase4-mercados-tiendas.md:407-450`) que este plan contesta:
- la #10, el envío exige tarjeta: sí, como hoy;
- la #12, la devolución de lo pagado en la caja: la hace la tienda allí;
- la #14, servicios sin reserva: TIE-1b.

## 8. Decisiones del fundador (mi recomendación en cada una)
| # | Pregunta | Recomiendo |
|---|---|---|
| 1 | Cambios y devoluciones: ¿quién pone la regla? | **La tienda**, con sus días (de 0 a 90, como hoy), «venta final» por producto y «acepto cambio de talla». Se ve en cada producto y antes de apartar o pagar, y se copia al apartado. **Sin cargo de reposición.** To'Latino no obliga a aceptar devoluciones, pero una tienda con 0 días lo dice antes |
| 2 | ¿Devolución al momento en Tiendas? | **Solo en lo enviado** («llegó dañado», «no es lo que pedí»), y solo cuando la línea entera, con su impuesto, cabe en $20: se devuelve completa. Con foto, y dos al mes por persona sumando todas las categorías (EA-2, FK). Va a cargo de la tienda, que tiene 14 días para reclamarla. Si pasa de $20, va a la devolución normal. Nunca en lo recogido (se revisa en el mostrador) ni en lo pagado en la caja; con una disputa abierta, nada |
| 3 | El envío dice «entregado» y el cliente dice que no llegó: ¿quién paga? | **Con rastreo comprobable** (transportista y número que el equipo abre, y que dice entregado con fecha en el código postal del apartado), la tienda no paga y el caso va al equipo. Si el cliente lo disputa y se pierde, **lo paga To'Latino** (EA-3, entrega probada), sin tope que lo pase a la tienda. Lo acompañan, como datos de Configuración: aviso al equipo cuando el gasto del mes pase de $500 en una ciudad, el gasto a la vista en el Super Admin y una revisión con datos reales a los 3 meses de abrir. En lo caro, la tienda puede exigir firma al recibir, y la app se lo sugiere desde un monto (dato). Ejemplo de lo que costaría, debajo de esta tabla. Un enlace que no se puede comprobar cuenta como sin rastreo. **Sin rastreo,** contesta la tienda y, si no, el equipo devuelve a su cargo. Esto cambia A-1 (nada vuelve solo) solo en Tiendas |
| 4 | Pagó en línea para recoger, o apartó gratis, y no vino | **Se libera todo al vencer, sin cargo** (ya lo hace el código). Lo nuevo: con dos «no pasó» en 30 días en esa tienda, esa persona no aparta allí por 30 días. Cuentan los gratis y los pagados, y no cuentan los que venció o soltó la tienda. No es la regla de Mercados: en Tiendas nada se echa a perder |
| 5 | A la medida (quinceañera, joyería, grabado): ¿cómo se cobra? | **Cambia DB:** hoy se cobra el 100 % al aceptar, y el anticipo parcial quedó fuera de P-2. Recomiendo: una parte al aprobar el precio, la que diga la tienda, hasta el 50 %, y el resto al aprobar la prueba. Las dos las paga el cliente presente: nada se cobra solo. Antes de aprobar la prueba, si cancela, vuelve todo; después, no. Si el resto no pasa, el pedido espera 48 horas y se cancela, devolviendo lo pagado. **Si no lo apruebas,** se cobra entero al aprobar el precio, como el pastel de Comida (C-7c), y la prueba solo se aprueba o se corrige |
| 6 | ¿Entrega local con el equipo de la tienda antes de abrir? | **Sí, solo para Pro**, con zonas, mínimo, tarifa y código al recibir, sobre el reparto de Comida y sin DoorDash. Si nadie abre, vuelve todo menos la tarifa, con las tres pruebas (la regla de DD). Cambia A-1, que hoy deja a Tiendas sin «nadie abre». DD dejó los encargos de Tiendas «en recoger hasta su propio mandato»: es este |
| 7 | ¿Cita y lavandería por libra antes de abrir? | **Sí** (TIE-1b, 4 a 5 horas): reusan el motor de citas y el peso de Mercados. Si no, esas subcategorías salen con «Llamar» y «Cómo llegar», y se anota en DESPUÉS-DE-ABRIR |

**Ejemplo de la decisión 3. TODO ES INVENTADO:** no hay datos reales de envíos ni de disputas; solo da el orden de magnitud.
- **Supuestos, por ciudad y por mes:** 150 tiendas envían; 1 200 envíos de $45 con impuesto; el 1 % reclama «no llegó» con rastreo que dice entregado (12); 1 de cada 3 va a su banco (4 disputas); To'Latino pierde la mitad (2); el banco cobra $15 por disputa y no lo devuelve aunque se gane.
- **Costo:** 2 × $45 + 4 × $15 = **unos $150 al mes por ciudad**, unos $750 con 5 ciudades. La comisión de esos envíos (6 % de unos $42) da unos $3 000 al mes por ciudad: el costo es un 5 % de ella.
- **Peor caso:** 3 % reclama y la mitad disputa: 36 reclamos, 18 disputas, 9 perdidas: 9 × $45 + 18 × $15 = **$675 al mes por ciudad**, unos $3 400 con 5 ciudades.
- **Lo que mueve el número:** el robo de paquetes en el barrio y que lo caro vaya con firma.

El impuesto no es pregunta para ti: va al contador (porción C, C-5 y el del plan de pagos). El plan de pagos, el empeño, la consignación y la renta de herramienta van al abogado (DI).

## 9. Cuándo está terminada
Se cumple todo esto, y tú das el OK:
- los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`);
- las ocho familias, probadas de punta a punta (lo del abogado, apagado con su interruptor);
- ninguna promesa sin quien la cumpla.

## Cómo se hizo
- **Recorrido en pantalla (23 dic):** cinco recorridos con Sonnet (lo roto de TIE-0; el apartado gratis; pagar para recoger y envío; encargos y plan de pagos; todas las pantallas en ES y EN) y un crítico con Opus que cubrió lo que faltaba, resolvió dos choques y reprodujo dos correcciones y dos hallazgos nuevos. Opus comprobó en el código D5, D6 y S9. Ninguna de las siete decisiones cambió. Lo nuevo de textos (concordancias, español en inglés, la 404 en inglés) se pasó al carril Tiendas.
- **Sonnet**, tres ayudantes:
  - leyeron el código y los planes;
  - compararon con Shopify y Etsy en la web, sin poder abrir sus páginas: todo es resultado del buscador.
- **Opus:** redactó y comprobó en el código las líneas principales: S1, S2, S4, S5, el plan de pagos sin interruptor, «Devolver», 0434 y la comisión.
- **Revisión de otros modelos, una ronda de tres miradas:**
  - Sonnet: las líneas y los hechos;
  - Fable: el dinero y las carreras;
  - Sonnet: los permisos, los datos y los huecos.
- **Qué cambió con la revisión:** 44 hallazgos, aplicados todos. Lo que más cambió:
  1. el plan de pagos no estaba apagado, como decía el borrador;
  2. «Devolver» ya existía (el recorrido vio después que falla en todo apartado: D5);
  3. la devolución al momento solo entra si la línea cabe en $20;
  4. el rastreo tiene que poder comprobarse;
  5. lo que se cobra antes en lo hecho a la medida cambia DB, y se dice;
  6. las fotos siguen la regla de P-2;
  7. la lista completa de permisos;
  8. la cita y la lavandería por libra, que no tenían mandato.

## Ideas del fundador para Tiendas y productos (1 ene 2027)

El fundador mandó tres capturas de una tienda de ropa dentro de DoorDash «para cuando estemos trabajando productos, tiendas, y esas cosas». Son ideas, no pantallas aprobadas: se dibujan antes con el estilo «Limpio», sin su marca ni sus anuncios (MJ, BU), y con la cabecera fija (MX).

**La tienda**
- Arriba, portada, logo y nombre; debajo, si te llega o no («Muy lejos», con «Cambiar» la dirección), los minutos y lo que cuesta el envío.
- Un buscador solo de esa tienda, que al bajar se queda pegado arriba, junto a la flecha.
- Las secciones como dibujos que se deslizan (blusas, vestidos, hombre).
- Cada sección, una fila que se desliza, con su flecha para verla entera.

**La tarjeta del producto**
- Foto sobre fondo gris claro, con «+» encima para agregarlo sin entrar.
- Precio grande; si cambia según la opción, de cuánto a cuánto («$33 a $48»).
- Si quedan muchos, y los colores como puntos, con «+1 color», o cuántas tallas hay.

**La hoja del producto**
- Varias fotos que se pasan con el dedo; guardar y compartir.
- El color como muestra de la tela, con el nombre del que escogiste; lo mismo la talla y otras opciones (el cuello).
- Lo que no hay con ese color se ve apagado, con el borde a rayas, sin esconderlo.
- Abajo, siempre a la vista, la cantidad y «Agregar».

**Contra lo que hay en este plan:** el buscador, las secciones y la galería son TIE-3; la talla por color, TIE-4. Nuevo: muchos o pocos a la vista en la tarjeta, colores como puntos, precio de cuánto a cuánto, opciones además de talla y color, y «no te llega» en la propia tienda. Una tienda puede no llevar la cuenta de lo que tiene: entonces no se dice cuántos quedan.
