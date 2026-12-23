# Mercados y Bodegas, completa — plan del 23 dic (decisión DQ)

**Propuesta para el OK del fundador; no se construye nada hasta entonces.** Sale de leer el código de las tres puntas en `main` (204bd036) y en la rama de Productos (`claude/carril-comercio`, b2dd8052, que ya trae A-2), y de los planes
que Mercados hereda. **Recorrido en pantalla el 23 dic** (base local, build de `main`, teléfono y computadora, ES/EN): lo que se vio quedó como estaba escrito o se corrigió aquí, y lo nuevo va marcado **[V]**. Lo que no se pudo ver sigue **[L]**: el catálogo encendido, los topes de 200 productos y 30 líneas, el cupo por franja y la pausa, «hay menos», un mercado que cierra o se queda sin repartidor, el alcohol y P-3. Rutas desde `apps/web/`. Las líneas citadas son de `main`: en la rama de Productos `lib/mercado.ts` está corrido unas 12 a 14 líneas.
**Este documento no cambia código.** El código de Mercados es del carril Productos. Los mandatos sí tocan `lib/mercado.ts`, `lib/merc-publico.ts` y sus pantallas: los construye la sesión de Productos, o esta con el archivo cedido, siempre
detrás de P-3 y en serie (CF). `lib/pedir.ts` y `lib/cobros.ts` solo se tocan donde un mandato lo diga. Lo de datos personales y seguridad que no deba ser público va al documento privado, no aquí.

## En corto

- Mercados tiene 30 subcategorías en 5 familias y 397 sugeridos aprobados. Están cargadas y **apagadas** 27 subcategorías (361 sugeridos). Las 3 que necesitan abogado entero esperan su control (LAUNCH 2449 y 2460).
- El pedido central ya existe de punta a punta y es lo más fuerte de la categoría:
  - se retiene el estimado más el 10 % de lo que va por peso;
  - se pesa con foto de la balanza y se cobra lo real; el resto se libera;
  - si algo no hay, se quita o se propone un sustituto con el OK del cliente;
  - el cliente ve cada línea pesada, cambiada o quitada, con su monto y su foto (`app/(app)/mercado/[num]/MercadoEstado.tsx:134-160`).
- Lo heredado ya resuelve mucho:
  - A-1: «no se entregó» y «no me llegó», una sola vez para todos.
  - A-2: el panel suena, y la pausa y «Cerrar por hoy» se respetan al pedir.
  - P-1: corte, punto y nota por línea.
  - La porción C: impuesto por artículo.
  - CA-5 y CA-2b: sugeridos por subcategoría y la fila de familias.
  - P-3: mayoreo, mercado de agricultores y el cargo de servicio que baja (DF). Terminada, espera turno.
- No está al nivel de Instacart en cinco cosas:
  1. Con DoorDash encendido, **ningún domicilio con tarjeta pasa**.
  2. La preferencia de sustitución del cliente no la respeta el servidor.
  3. Las cantidades son fijas (1, 2, 3, 5 o 10 lb).
  4. No hay buscador dentro del mercado, y el catálogo se corta en 200 productos; en el panel, en 60.
  5. El negocio no tiene lista para preparar el pedido; solo tiene el tablero.
- Lo roto va en **una subida propia, antes** (MER-0), detrás de P-3. Después vienen once mandatos chicos, en serie. Los cinco primeros dejan bien el pedido de todos los días.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Con DoorDash Drive encendido en un mercado, **todo domicilio con tarjeta se rechaza** con «El cargo de entrega cambió». El servidor exige la regla de Drive que vio la persona y su aceptación de los avisos. Las opciones del pedido no entregan ni la regla ni el cargo de Drive, y la pantalla calcula el envío con la tarifa del mercado. Así que arreglar solo la regla daría «El precio cambió». LAUNCH 2297 | `lib/mercado.ts:93-101` (sin Drive), `:237`, `:250`, `:252`; `app/(app)/n/[id]/mercado/PedidoMercado.tsx:67` |
| D2 | El Super Admin no tiene «Devolver» para el mercado en Transacciones, ni una parte ni un pedido ya entregado. Solo tiene «Cancelar pedido», que devuelve todo si no ha salido. Lo demás va por la cola de Ayuda o por la respuesta del negocio | `app/admin/Transacciones.tsx:56`, `:240`; `app/admin/acciones-colas.ts:748`; `lib/ayuda-cita.ts:469-507` |
| D3 | La ayuda dice «a ti nunca se te suma nada», pero con tarjeta se suman el cargo de servicio y el de pedido pequeño. Tampoco pone el cargo de servicio en lo que se retiene | `docs/ayuda/pedido-del-mercado.md:52`, `:18`; `lib/mercado.ts:253-254` |
| D4 | No hay propina. El pedido la manda en 0 y no la guarda, tampoco con el repartidor del negocio, al que BA da la propina directa. Y el cierre de «nadie abre» ya lee `tip_cents` | `lib/mercado.ts:257`, `:279-282`, `:465` |
| D5 | **[V]** El servidor deja pedir a un mercado Gratis hasta su tope del mes, también con tarjeta, entrando por `/n/<id>/mercado`. La página de un Gratis no tiene pestañas ni «Ordenar»: enseña una muestra de Productos con «Cómo llegar» y dice «Pagas en el local» y «envío hoy $X», así que promete envío y niega el pago en la app que el servidor acepta. El tope además cuenta todo pedido creado, también los vencidos y rechazados | `lib/mercado.ts:183`, `:282`; `lib/merc-publico.ts:60` (`mercRecibe` en Productos); la ficha servida es `app/(app)/n/[id]/FichaNueva.tsx` (no `Ficha.tsx`); `lib/pedir.ts:196-199` |
| D6 | Con la ley de DF el cargo de servicio no queda congelado. En `main` se cobra entero con cualquier venta, y con todo «no hay» en un domicilio el envío sí entra. Lo arregla P-3, que ya lo trae. **[V]** Con todo «no hay» en un domicilio, el pedido no se cierra ni ofrece cancelarse gratis: el cliente solo ve «Está bien, cobrar» el envío, y el mercado puede marcar «Va en camino» y «Entregado» sin nada que llevar | `lib/mercado.ts:372-373` |
| D7 | **[V]** «Está bien, cobrar» puede cobrar más de lo que vio el cliente. Detalle por privado | `lib/mercado.ts` |
| D8 | **[V]** Mi cuenta › Pedidos enseña el estimado y no lo cobrado: un domicilio con todo «no hay» y $4.99 cobrados sale como «$32.50» | `lib/mi-cuenta.ts:31` (`o.total_cents`) |
| D9 | **[V]** Transacciones › Mercado calcula «liberado» como lo retenido en el primer cobro menos todo lo cobrado neto: una devolución de $5 sale como «liberado $5.00», y con el cobro extra del «OK por más» sale «liberado $-12.14». No hay «devuelto» aparte | `app/admin/Transacciones.tsx:54`; `lib/admin-tx.ts:121`, `:152` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | La pantalla «Pedidos en línea» del mercado sale vacía, solo con el título: sus ajustes se arman solo para comida | `app/panel/[id]/[[...r]]/page.tsx:157`; `app/panel/Pedidos.tsx:483-486` |
| S2 | El editor de productos ofrece «Máximo por pedido», canales (recoger o domicilio) y horario por producto. El pedido del mercado no lee ninguno de los tres | `app/panel/Menu.tsx:~416-430`; `lib/mercado.ts` |
| S3 | El mercado no tiene bloque de DoorDash en Entrega: no lo puede encender ni apagar desde su panel (LAUNCH 2299) | `app/panel/Entrega.tsx:96-107` |
| S4 | El negocio elige el sustituto entre los **12 primeros productos**, sin buscador | `app/panel/MercadoPanel.tsx:153-155` |
| S5 | La preferencia del cliente («llámame», «uno parecido, con mi OK», «no lo cambies») la guarda el pedido, pero solo la respeta la pantalla del panel. El servidor deja proponer un sustituto a quien dijo «no» | `lib/mercado.ts:285` la guarda; `:1039-1071` no la mira; `MercadoPanel.tsx:153` |
| S6 | El sustituto no descuenta existencias (LAUNCH 2431), y no se puede marcar «no hay» sobre él | `lib/mercado.ts:1045` |
| S7 | **[V]** «Volver a pedir» abre la pestaña Productos del mercado (la ficha servida traduce `?tab=menu`), pero no llena el carrito (LAUNCH 2431) | `app/(app)/cuenta/pedidos/Pedidos.tsx:62`; `FichaNueva.tsx:222` |
| S8 | Un pedido aceptado no lo cancela el cliente, y no vence solo: si el mercado lo deja en «preparando», solo sale si el mercado o el equipo lo cancelan. A-1 avisa a la hora y lo pasa al equipo a las 3 | `lib/puede-cancelar.ts:24`; `lib/pedido-cancelar.ts:36-52`; `a1-pedidos-sin-callejon.md:43` |
| S9 | La herramienta del mercado en el panel solo lista 60 productos: desde ahí no se puede marcar «se acabó hoy» ni cambiar el precio por libra a los demás | `lib/retail.ts:25`; `app/panel/Retail.tsx:53-55` |
| S11 | **[V]** Con el catálogo de Mercados apagado, los alérgenos que el dueño marcó en un producto propio no salen, y nada dice que hay que preguntar | `lib/merc-publico.ts:50` |
| S12 | **[V]** La marca EBT es una casilla suelta del producto: en los datos de ejemplo sale en limpieza, desechables y mascotas, y la app la muestra | `items.ebt` |
| S13 | **[V]** Un mercado con envío encendido y sin cuenta de cobros anuncia envío y «Pago: tarjeta», pero a domicilio no se puede pagar («Enviar» apagado). Un mercado sin nada que pedir (todo 21+ en la tienda) ofrece «Ordenar» y abre un pedido vacío | `PedidoMercado.tsx` |
| S14 | **[V]** Un pickup en «listo» que nadie recoge no tiene regla: queda retenido y abierto, como S8 | `lib/mercado.ts:645-666` |
| S10 | Si el cliente no contesta el «OK por más», el pedido no puede pasar a «listo», y no hay plazo | `lib/mercado.ts:960-961` |

### Promesas que nadie cumple
- **«Lo que va por peso se pesa delante de ti».** Sale aunque el mercado tenga apagada la balanza de frente, y también en un pedido a domicilio, que solo trae la foto.
  - Dónde: la ficha (`app/(app)/n/[id]/Mercado.tsx:69`), el pedido (`PedidoMercado.tsx:192`), la ayuda y las reglas con candado del panel (`app/panel/Retail.tsx:52-58`).
  - Debe decir «se pesa con foto de la balanza» cuando no se está delante.
- **«Acepta EBT / SNAP en la tienda y en pickup».** Se lee como si se pagara EBT en la app; se paga en la caja, al recoger (`Mercado.tsx:73`).
- **La ayuda del retenido no lleva el cargo de servicio** (D3).

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Categoría | fila de las 5 familias (sale al encender el catálogo; `lib/categoria-vista.ts:199`, `:219-220`), filtros rápidos «pesa», «EBT» y «envío» (`:140`), «Abierto ahora» con el horario real (`lib/categoria.ts:131`) | | comprobarlo encendido |
| Ficha | secciones, «Lo más pedido», notas de la balanza, EBT y edad, riel de pickup y envío (`Mercado.tsx:66-75`) | catálogo cortado en 200 (`lib/mercado.ts:112`, `lib/merc-publico.ts:53`) | **buscador dentro del mercado**; pasillos largos, paginados por cursor |
| Producto | forma (libra, unidad, plato), opciones, corte, punto y nota (P-1) | cantidades fijas (`lib/mercado.ts:60`) | cantidad libre: de ¼ en ¼ lb y por unidad; «aprox. 2.5 lb, unas 6 piezas»; preferencia de sustitución por producto |
| Carrito | uno a la vez, en el aparato, hasta 30 líneas (`:141-143`) | | aviso cuando un producto se cae; la preferencia de cada línea a la vista |
| Cuándo | hoy y mañana, franjas con cupo; respeta la pausa (A-2) | | |
| Pago | tarjeta con retención, o «pagar en el mercado» (efectivo o EBT), solo al recoger | | propina (D4); carteras (C-7b) |
| Seguimiento y recibo | pasos, mapa, foto, código; cada línea pedida y pesada, cambiada o quitada, con su monto y la foto; estimado, real, retenido, cobrado y liberado (`MercadoEstado.tsx:134-160`) | lo devuelto después no sale en el pedido | versión para guardar o imprimir (después de abrir) |
| Sustitución | proponer uno; 10 minutos para contestar | | elegir otro de la lista; «llámame» de verdad (llamada oculta, LAUNCH 2473); cantidad parcial («hay 2 de 3») |
| Ayuda | 8 motivos (4 con foto), hasta 7 días; contesta el negocio y después el equipo (`lib/ayuda-cita.ts:41-86`) | siempre espera respuesta. **[V]** El cliente no elige línea ni monto: el monto lo pone el negocio, y si acepta con menos, el cliente solo ve «Entendido», sin pedir revisión. Un pedido aceptado en «Preparando» no ofrece Ayuda aunque la franja haya pasado. Habla de «la cita» | devolución al momento en lo claro (decisión 3) |
| Reseña y Mi cuenta | reseña al terminar; lista de pedidos | volver a pedir (S7) | |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | los pasos comunes; con el catálogo encendido, sugeridos por subcategoría (`lib/onb/alta-catalogo.ts:16-20`) | | botón y permiso por subcategoría; encendido por familia |
| Productos | editor con fotos, precio, impuesto, libra o unidad, EBT, 21+, «solo en la tienda», opciones y existencias (`app/panel/Menu.tsx:315-430`); sugeridos para activar y poner precio (`Menu.tsx:189`, `app/panel/SugeridosCat.tsx`, CA-5) | lo que el pedido no lee (S2) | **subir y cambiar precios en lote** (hoja de cálculo) |
| Pedidos | tablero en Hoy, refresco y sonido (A-2) | | **lista para preparar**: por sección, cada línea con «encontrado», «hay menos» o «no hay», y el peso con su foto; minutos por pedido (C-4a) |
| Sustituir | proponer uno de 12 (S4) | | buscador; sugeridos de la misma sección y de precio parecido |
| Balanza y pedidos | pickup, envío, mínimo, cupo, sustitución de fábrica, EBT, efectivo, balanza de frente (`app/panel/Retail.tsx:37-59`) | 60 productos (S9) | lo frío: cómo se empaca y si se deja en la puerta |
| Pedidos en línea | | vacío (S1) | sus ajustes de verdad |
| Entrega | equipo propio, alcohol | sin DoorDash (S3) | |
| Informes | | | ventas por producto, «no hay» por producto y ajustes de peso (Pro) |

### Repartidor
- **Existe [L]:** se asigna en «listo» y prueba de entrega, con foto o código (`lib/repartidor.ts:99`, `:190`, `:277`). En Mercados el envío es solo con tarjeta (`lib/mercado.ts:155`): no hay efectivo al entregar. **[V]** No hay instrucciones de entrega («dejar en la puerta»): la nota general la ve el panel, no el repartidor. Revisa la ID del alcohol en la puerta (`:288-291`), construido y apagado.
- **Falta:**
  - la marca de **frío** y de «en la puerta», en la oferta y en la entrega;
  - lo de C-3: espera guiada si no abren, y soltar el pedido.

### Super Admin
- **Existe [L]:**
  - pestaña Mercado en Transacciones: estimado, retenido, cobrado y liberado por línea, y «Cancelar pedido» (`app/admin/Transacciones.tsx:50-54`, `:218-247`);
  - el 360, con la herramienta en lectura (`app/admin/N360.tsx:259-291`);
  - analítica (`lib/admin-analitica.ts:118-149`).
- **Falta:**
  - «Devolver» (D2);
  - colas de «sin contestar» y de «preparando demasiado»;
  - tasa de «no hay» y de ajustes de peso por mercado;
  - ver y corregir la clase de impuesto y la marca EBT de un producto;
  - mayoreo y puestos (P-3).

### Dónde queda cada «falta»
| Va en | Qué |
|---|---|
| MER-1 | familias y «Abierto ahora», comprobados encendidos; botón y permiso por subcategoría |
| MER-2 | preferencia por línea, elegir otro, «hay menos», buscador del sustituto |
| MER-3a | buscador, catálogo paginado (200 y 60), S2, volver a pedir lleno, aviso de producto caído |
| MER-3b | cantidad libre, propina, lo devuelto después en el pedido |
| MER-4 | frío de punta a punta, devolución al momento |
| MER-5 | lista para preparar, precios en lote, ticket |
| MER-9 | colas, tasas, «Devolver», impuesto y EBT por producto |
| MER-10 | informes del mercado |

**Después de abrir** (el fundador puede subir cualquiera):
- compradores propios que recorren la tienda;
- catálogo que llega desde la caja del mercado;
- código de barras;
- lista de compra guardada o compartida;
- membresía;
- EBT en línea (decisión 1);
- recibo para guardar o imprimir.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Instacart** | Preferencia por producto: «lo parecido», «este otro» elegido por el cliente o «no lo cambies, devuélvelo». Aprobar, rechazar o pedir otro con un toque ([reemplazos](https://docs.instacart.com/storefront/learn_about_your_storefront/cart_and_checkout/replacements)) | MER-2 |
| **Instacart** | Cada línea se marca encontrada, también en cantidad parcial, y el reemplazo sale del catálogo de la tienda ([API de la tienda](https://docs.instacart.com/connect/api/sandbox/shoppers/update_shopper_order_item)) | MER-2, MER-5 |
| **Instacart** | Por peso: se retiene más que el estimado y se cobra lo entregado, con el ajuste dicho ([cobros](https://instacart.com/help/section/360007797992)) | ya existe; el margen por línea, en MER-3b |
| **Instacart** | Devolución propia, total o parcial, hasta lo pagado y con plazo corto ([garantía](https://instacart.com/help/article/quality-guarantee-terms)) | MER-4, con la decisión 3 |
| **Uber Eats** | El cliente puede rechazar o pedir otro hasta que la tienda marca «listo»; disponibilidad por producto completa, parcial o agotada ([tiendas](https://developer.uber.com/docs/eats/guides/retail-order-fulfillment)) | MER-2 |
| **Uber Eats** | Lo que falta lo devuelve la plataforma en nombre del comercio y lo descuenta de su pago; el comercio puede reclamar ([errores](https://merchants.ubereats.com/us/en/order-errors/)) | MER-4 (como la decisión 2 de Comida) |
| **Uber Eats** | Cargo de servicio que baja cuanto más grande es la canasta ([costos](https://www.uber.com/us/en/blog/grocery-delivery-cost/)) | no se toma: BO y DF ya fijan el cargo |
| **Instacart y Uber Eats** | EBT SNAP en línea, con otra tarjeta para envío, cargos y propina ([Instacart](https://instacart.com/help/section/360013745771/360047747651), [Uber Eats](https://about.ubereats.com/us/en/how-it-works/snap-ebt/)) | decisión 1: después de abrir |

- **Límite de la comparación.** La red de la sesión no dejó abrir las páginas: todo sale de los resultados del buscador del 23 dic.
- **Lo que no se encontró:**
  - el plazo de Instacart para contestar un reemplazo;
  - qué pasa si no se contesta;
  - su tope por peso.
- **Al terminar seguirá faltando frente a ellas** lo de «Después de abrir».
- **Lo que tendremos y ellas no juntan:**
  - español primero;
  - la foto de la balanza en cada línea;
  - el corte, el punto y la nota del carnicero;
  - bodega, carnicería y mayorista en la misma página.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| El mercado no contesta | suena y se repite (A-2); a los 10 minutos **con el local abierto** vence (A-2, regla 15), no se cobra y se ofrecen otros parecidos |
| No hay un producto | el servidor respeta la preferencia de esa línea: «no lo cambies» → se quita y no se cobra; «uno parecido, con mi OK» o «este otro» → se propone; «llámame» → el mercado escribe o llama con número oculto (cuando exista) y propone, y el cliente contesta con un toque. Sin respuesta en 10 minutos, se quita (decisión 2) |
| Hay menos de lo pedido | por unidad baja la cantidad y se cobra lo que hay; por peso es pesar menos, y por debajo de la mitad de lo pedido se trata como «no hay», con la preferencia. Lo que falta sigue la preferencia |
| El sustituto cuesta más | se dice antes, con su precio. Si con él se pasa lo retenido, OK por la diferencia o no se cambia. Nunca se cobra más sin un toque del cliente |
| Pesó de más | **cada línea por peso tiene su margen:** hasta 10 % más de lo pedido se cobra sin preguntar; por encima, esa línea pide el OK del cliente o «cortar menos», aunque el total quepa en lo retenido. Lo que liberan las líneas quitadas no paga el sobrepeso de otra. Nunca más de lo retenido; más de 3 veces lo pedido, la base no lo deja (`0065`) |
| «Está bien, cobrar» | manda el total que vio la persona; si cambió, no cobra y enseña el nuevo. Volver a pesar o marcar «hay menos» después de mandar el peso devuelve el pedido a «preparando» |
| El cliente no contesta el peso | recordatorio a los 10 minutos; al entregar se cobra lo real, dentro del margen de cada línea y nunca más de lo retenido (`lib/mercado.ts:659-665`) |
| No contesta el «OK por más» | a los 10 minutos cuenta como «no, que corten» (S10) |
| No quedó nada | el pedido se cierra como «El mercado no puede» y se suelta todo: producto, envío, cargos y propina (P-3, DF) |
| El mercado cierra de golpe | antes de cerrar decide cada pedido vivo: lo termina o lo cancela y se devuelve (C-4a) |
| Lo frío | se marca en la línea y sale en la lista de preparar y en la oferta del repartidor; va en su bolsa. A domicilio se da en la mano; en la puerta, solo si el cliente lo pidió al pedir (decisión 5) |
| Nadie abre | con el repartidor del mercado, A-1 aplica la regla de los encargos (DD): vuelve todo menos el envío y la propina, con las tres pruebas (5 minutos, dos llamadas y foto), y solo con la llamada oculta encendida. Sin ella, es «no pudimos llevarlo» y vuelve todo. Con DoorDash rige BO: si lo devuelve a la tienda por culpa del cliente, se cobra lo real (`lib/mercado.ts:331-333`). Ver la decisión 7 |
| No lo recogió | decisión 8 |
| «No me llegó» o «llegó mal» | A-1 y la Ayuda de hoy; devolución al momento según la decisión 3 |
| «Venía en mal estado» o «me hizo daño» | motivo propio: 911 si es grave; va directo al equipo y no se cierra con dinero; el equipo puede pausar el producto o el mercado (como Comida) |
| Alcohol sin ID | no se entrega y vuelve a la tienda (CA); construido y apagado hasta el abogado |
| Tabaco y vape | solo en la tienda; nunca pedido ni envío (`lib/mercado.ts:192`, `:203`; `0571`) |
| EBT al recoger y no alcanza | se paga el resto en la caja; la app nunca dice el saldo de la persona |
| Cambia el precio con el pedido hecho | rige el precio que vio (`0434`) |
| Se queda sin repartidor | DoorDash si el mercado lo encendió (con D1 arreglado). Si no, el cliente elige recoger, y se le devuelve el envío, o cancelar sin costo |
| Negocio suspendido o permiso vencido | DE y DH: termina o devuelve lo aceptado, y no recibe nada nuevo |

## 5. Las reglas que se fijan antes de construir

### Dinero (lo que será al terminar)
| | Paga | Comisión | Cargo de servicio | Propina | Si el cliente cancela |
|---|---|---|---|---|---|
| Recoger con tarjeta | retiene el estimado + 10 % de lo que va por peso; cobra lo real | 10 % | sí (BO, DF) | opcional, para el mercado (decisión 4) | gratis hasta que lo aceptan; aceptado, gratis mientras no hayan empezado a prepararlo (ninguna línea marcada ni pesada) |
| Recoger y pagar en el mercado | efectivo o EBT en la caja; $0 en la app | 0 | no | en la caja | igual |
| Entrega propia | tarjeta, como recoger | 10 % | sí | BA: directa al repartidor si conectó su banco; si no, al mercado, marcada como suya | igual |
| DoorDash | tarjeta | 10 % | sí | al pedir | igual; el viaje ya pedido, como en Comida |
| Mayoreo | P-3: con tarjeta hasta el tope ($5,000), se retiene al enviar y se cobra al aceptar. Por encima, o si lo elige, al recoger o recibir: $0 en la app | propia (`mayor`), nace igual; 0 pagando en el local | solo con tarjeta | no | P-3 (M3) |
| Puesto de agricultores | P-3: $0 en la app | 0 | no | no | hasta el corte |

- **Comisión:** la regla de Márgenes de la ciudad, congelada en el pedido; si no hay, `fee_rules 'merc'` (`lib/mercado.ts:399`). Va sobre lo capturado, sin impuesto, envío ni propina.
- **Cargo de servicio (BO, DF):** el menor entre el que la persona vio y la misma cuenta sobre lo que recibe, con la regla congelada del pedido. Nunca sube, y el de pedido pequeño no aparece si no lo tenía. Una vez cobrado no se recalcula:
  - en una devolución parcial vuelven la parte del producto y su impuesto;
  - el cargo vuelve entero solo si vuelve todo.
- **Propina:**
  - Es un monto fijo que la persona ve al pedir, no un porcentaje que se mueva con el peso.
  - Va dentro de lo retenido y se cobra al cerrar.
  - No entra en la comisión, en el cargo de servicio ni en la cuenta del «OK por más».
  - Si no quedó nada o el pedido no llegó, vuelve entera. Una devolución parcial no la toca. Con «nadie abre» se queda (A-1).
  - Después de entregado, solo con el equipo propio. Pagando en el mercado, va en la caja.
- **Una sola fuente del impuesto:** la porción C (`tasa_articulo`). Sin tasa no se vende, tampoco como sustituto (`noHay`). Si el envío lleva impuesto lo dice el estado, en C-5.
- **Disputas (EA-3, C-5b):**
  - Las paga el mercado que cobró, menos lo ya devuelto, de sus próximos pagos.
  - To'Latino pone el cargo del banco y paga las que sean culpa suya o de DoorDash, las de entrega probada (código o foto) y las de un mercado sin saldo.
  - Hasta que C-5b esté servida rige BJ.
  - La foto de la balanza va como prueba.
- **Qué cuenta para el tope Gratis** (decisión 6): solo los pedidos que el mercado aceptó. Los apartados de un puesto no gastan el tope del mercado (P-3).

### Carreras (cada una es una prueba)
- **La respuesta al sustituto contra su vencimiento:** gana una, con el candado del pedido. El vencimiento hace las mismas comprobaciones que el «sí» (`decidirSustituto`): alcohol, tasa, existencias y pedido sin aprobar. Hoy vencer es un cambio suelto, sin candado (`lib/mercado.ts:656-657`).
- **«Hay menos» contra pesar y contra «Está bien, cobrar»:** después de aprobado, nada cambia.
- **Cancelar contra cobrar:** como en A-1.
- **El doble toque en cada botón.**
- **La devolución al momento contra las demás devoluciones** (la del negocio, la de Transacciones y «no me llegó»): una sola vez por línea.

### Por estado, siempre dato (DG)
Todo lo que cambia por estado es una regla en la base; sin regla, queda apagado. Ningún texto nombra un estado. Entra en esto:
- edad, alcohol, tabaco y envío de alcohol;
- qué cubre el EBT, y si lo pagado con EBT lleva impuesto (pregunta al contador);
- el impuesto de cada clase y el del envío;
- la licencia de servicios de dinero.

### EBT
To'Latino **no procesa EBT** antes de abrir (decisión 1). Lo que sí se hace:
- **La marca EBT de cada producto** la decide la clase de impuesto (porción C, regla 5). Nunca va en lo caliente o listo para comer, alcohol, tabaco, limpieza, mascotas ni botánica.
- **La ficha y el carrito dicen** «Puedes pagar hasta unos $X con EBT en la caja, al recoger; el total exacto te lo dan allí»:
  - la cifra suma solo lo marcado, sin impuesto;
  - lo que va por peso entra con su estimado.
- **Nunca se guarda** un número de tarjeta EBT, ni se pregunta el saldo, ni que alguien pagó con EBT: el pedido dice «en el mercado».

### Alérgenos
Los platos y lo preparado del mercado usan las tres marcas de C-6. Mientras no estén declaradas, la ficha y El Compa dicen que hay que preguntar al mercado.

### Personas y datos
- **El pedido sigue la regla de datos de los encargos** (P-2b). Todo entra en exportar y borrar la cuenta, con su guardián.
- **La foto de la balanza:**
  - La ven el cliente, el mercado y el equipo si hay caso.
  - Es prueba de un cobro: no se purga al borrar la cuenta de quien pesó mientras el pedido esté vivo o dentro del plazo de reclamo y disputa (el plazo es un dato). Después, sí.
  - Si sale en la descarga del cliente se fija en MER-3b, con guardián.
- **La ID del alcohol** nunca se fotografía, y no se guarda ni su número ni la fecha de nacimiento.
  - Queda el registro que ya existe (`alcohol_id_checks`, `0440`): resultado, tipo de documento, estado emisor, comprobaciones, quién, cuándo y, a domicilio, dónde.
  - Sale en «Tus datos» sin la ubicación. MER-7 lo reusa en el mostrador y en la puerta; no crea otro.
- **Lo que ve el repartidor:** nombre e inicial, dirección, franja, frío, «en la puerta» y si lleva alcohol.
  - Nunca el teléfono (`lib/repartidor.ts:167`), las notas por línea ni la foto de la balanza.
  - A DoorDash solo va la nota de la dirección.
- **El equipo de To'Latino**, al mirar el panel, no ve las notas del cliente (como hoy).
- **La nota por línea** («para mi mamá, sin sal») no sale en la reseña ni en un aviso.
- **El comprador de mayoreo y el vendedor de un puesto** siguen P-3 (M9 y A3).

### Permisos del equipo
- **Con «Hoy y pedidos»:** aceptar, rechazar, pesar, marcar «no hay» y «hay menos», proponer sustituto, mandar el peso, listo, en camino y entregado.
- **Cancelar un aceptado o cerrar un «no se entregó»:** el dueño, quien tiene todo el panel, o quien tiene «Hoy y pedidos» y además «Cobros» (A-1, como hoy: `app/panel/acciones-mercado.ts:30`, `:37`). Con un viaje de DoorDash vivo, solo el dueño o todo el panel.
- **Devolver desde el negocio:** el dueño o quien tiene «Cobros». En Mercados, hoy solo por la respuesta de Ayuda.
  - El empleado sin «Cobros» no devuelve. Si C-3 trae un tope para él, rige ese.
- **Super Admin** (D2, MER-9): la regla de Transacciones.
  - Lo hace el rol que aprueba dinero, con motivo escrito y auditoría, y nunca sobre su propio negocio.
  - Solo sobre lo cobrado menos lo ya devuelto. Lo retenido no se devuelve: se libera al cerrar el pedido.
- **Todo esto lo comprueba el servidor**, nunca solo la pantalla (S5 es justo eso).

### Gratis y Pro
| Función | Gratis | Pro |
|---|---|---|
| Pedido, peso con foto, sustitución, frío, edad, EBT en la caja | sí, con el tope de pedidos aceptados al mes | sin tope |
| Refresco y sonido, lista para preparar | sí: sin esto un pedido se pierde | sí |
| Subir precios en lote, informes, DoorDash | no | sí |
| Mayoreo y puestos | P-3 | P-3 |

El tope nunca corta un pedido ya empezado.

## 6. Lo que se construye, en orden (en serie, CF)

**Heredado, no se cuenta aquí:**
- A-1 y A-2 (servidas o por servirse en Productos), P-1, la porción C y CA-5;
- **P-3, que entra antes de MER-0**: trae DF y el cierre del pedido vacío, y toca las mismas funciones (`totales`, `liquidarMercado`, `noHay`).

**De Comida se reusa, y Mercados repite sus pruebas:**
- C-3: la entrega que sale mal y la propina;
- C-4a: cocina viva, con minutos, cerrar de golpe y llamada;
- C-4b: el ticket;
- C-5: el impuesto que falta;
- C-5b: las disputas;
- C-7b: las carteras;
- C-13: el alcohol, apagado.

Mercados no rehace ninguna. Si Comida no ha servido la pieza que un mandato necesita, ese mandato espera o cambia de sitio; no se construye dos veces.

| | Mandato | Qué deja hecho | Necesita | Se puede encender | Horas | % tokens |
|---|---|---|---|---|---|---|
| **MER-0** | Lo roto (subida propia) | <ul><li>D1: el servidor da la regla y el cargo de Drive con las opciones; la pantalla los muestra, pide los avisos y los manda</li><li>D3, D5</li><li>S1, S3</li><li>D6 con todo «no hay»: se cierra sin cobro, como dice DF</li><li>D7: «Está bien, cobrar» con el total visto, y volver a pesar devuelve el pedido a «preparando» (era MER-3b), con su guardián y su «al revés»</li><li>D8 y D9: lo cobrado en Mi cuenta, y «liberado» y «devuelto» bien en Transacciones</li><li>S11: los alérgenos del dueño a la vista</li><li>S12: EBT atada a la clase de impuesto y los datos de ejemplo corregidos</li><li>S13</li><li>las promesas en todas sus pantallas</li><li>«Recoger» por «Pickup» (2445)</li><li>LAUNCH 2271, 2341 y 2273</li><li>lo del documento privado</li><li>prueba de punta a punta con domicilio y tarjeta</li></ul> | P-3 | | 9 a 11 | 21 |
| **MER-1** | Encender por familia | <ul><li>alta, sugeridos y familias comprobados con el catálogo encendido</li><li>botón y permiso por subcategoría</li><li>encendido por familia</li><li>las 3 subcategorías de abogado (2449 y 2460)</li></ul> | | Bodega y abarrotes | 3 a 4 | 8 |
| **MER-2** | Sustituir como Instacart | <ul><li>preferencia por línea respetada en el servidor (S5)</li><li>«este otro» elegido por el cliente</li><li>buscador y sugeridos para el negocio (S4)</li><li>«hay menos»; pedir otro</li><li>el sustituto descuenta existencias (S6)</li><li>vencimiento con candado</li><li>decisión 2</li><li>los textos con candado de Retail y de la ayuda, si cambian</li></ul> | P-3 | | 8 a 10 | 19 |
| **MER-3a** | Buscar y pedir | <ul><li>buscador en el mercado</li><li>catálogo paginado en la ficha y en el panel (S9)</li><li>S2</li><li>volver a pedir con el carrito lleno</li><li>aviso de producto caído</li></ul> | P-3 | | 5 a 6 | 12 |
| **MER-3b** | Cantidad, peso y propina | <ul><li>cantidad libre</li><li>margen por línea</li><li>«OK por más» con plazo (S10)</li><li>propina (D4, decisión 4)</li><li>lo devuelto después en el pedido</li><li>la foto como prueba en «borrar cuenta»</li></ul> | P-3, C-3 | Frescos al peso y al corte | 5 a 6 | 12 |
| **MER-4** | Lo que llega mal | <ul><li>lo frío de punta a punta</li><li>devolución al momento (decisión 3) con sus carreras</li><li>«venía en mal estado»</li><li>decisiones 7 y 8</li></ul> | C-3, C-4a | | 6 a 8 | 14 |
| **MER-5** | Preparar el pedido | <ul><li>lista para preparar por sección: encontrado, menos o no hay, con el peso y su foto en la misma pantalla</li><li>ticket impreso</li><li>subir y cambiar precios en lote</li></ul> | C-4b (si no está, el ticket sale de aquí) | | 8 a 10 | 19 |
| **MER-6** | EBT en la caja | <ul><li>«hasta unos $X con EBT» en la ficha y el carrito</li><li>marca por clase</li><li>por escrito, lo que pediría el EBT en línea</li></ul> | porción C | | 2 a 3 | 5 |
| **MER-7** | Edad y alcohol | <ul><li>lo de Mercados en C-13: cerveza y vino con la revisión de ID que ya existe</li><li>la edad del sugerido exigida (2441)</li><li>la licencia del barril (2481)</li><li>errores crudos (2379)</li><li>**apagado hasta el abogado**</li></ul> | C-13 | 21+, apagada | 4 a 5 | 10 |
| **MER-8** | Servicios en la tienda | <ul><li>NEG-MERC-29 y la botánica: «servicio en la tienda» en Mercados, solo información, sin tarifas ni tipo de cambio</li><li>los 9 de dinero apagados hasta el abogado</li></ul> | | Botánica | 3 a 4 | 7 |
| **MER-9** | Super Admin | <ul><li>«Devolver» (D2) con su regla</li><li>colas de «sin contestar» y «preparando demasiado»</li><li>tasa de «no hay» y de ajustes de peso</li><li>clase de impuesto y EBT por producto</li><li>mayoreo y puestos</li></ul> | | | 6 a 7 | 14 |
| **MER-10** | Cierre | <ul><li>informes del mercado</li><li>triángulo completo y comparación final</li><li>capturas en teléfono y computadora</li><li>una prueba por familia</li><li>El Compa</li></ul> | | las 5 | 7 a 8 | 17 |

- **Total: 66 a 82 horas y cerca del 158 % de los tokens de una semana** (sin MER-0, 57 a 71 horas y 137 %). Es la mitad que Comida (315 %): el pedido, el peso y la sustitución ya existen, y lo de la entrega se hereda.
- **Cómo se estimó:** las horas salen de lo que tardaron P-1 a P-3; el porcentaje es una estimación.
- **Lo primero:** MER-0 a MER-3b son el 46 % del plan y dejan bien el pedido de todos los días.
- **Lo sensible** (MER-0, MER-2, MER-3b, MER-4, MER-5, MER-6, MER-7 y MER-9) lo escribe un modelo y lo revisa otro, de dos miradas.
- **Cada mandato** sale en una subida, con sus capturas, su ayuda ES/EN y las acciones de El Compa.
- **Migraciones:** del rango de Productos; las asigna su sesión.

### Ayuda de El Compa (regla 9)
| Mandato | Documento | Qué contesta El Compa |
|---|---|---|
| MER-0 | `pedido-del-mercado.md` corregido (cargos, retenido, balanza) | «¿Por qué se retiene más de lo que cuesta?» |
| MER-1 | `ficha-mercado.md`, `productos-mercados-tiendas.md` | para el dueño: «¿Cómo activo mis productos?» |
| MER-2 | `sustituciones-mercado.md`, nuevo | «¿Qué pasa si no hay?», «Cambiar lo que elegí si no hay» |
| MER-3a, MER-3b | `pedido-del-mercado.md`, `propina.md` nuevo | «¿Por qué me cobraron distinto?» (lee el pedido, con la foto de la balanza) |
| MER-4 | `ayuda-con-el-pedido-y-la-compra.md`, `mercado-frio.md` nuevo | «Llegó caliente lo congelado», «Falta algo» |
| MER-5 | `panel-preparar-pedido.md` nuevo, `productos-mercados-tiendas.md` | para el dueño: «¿Cómo marco que hay menos?» |
| MER-6 | `ebt-y-edad.md` | «¿Aceptan EBT?»: dice solo lo marcado, y que se paga en la caja |
| MER-7, MER-8 | `ebt-y-edad.md`, `ficha-mercado.md` | nunca promete alcohol ni servicios de dinero que no estén encendidos |
| MER-9 | `admin-*` del equipo (no es de El Compa) | |
| MER-10 | `tu-herramienta-mercados-tiendas.md` | «¿Qué me dicen los informes?» |

## 7. Pendiente de antes, y dónde entra

**De LAUNCH:**
| Entrada | Qué es | Va en |
|---|---|---|
| 2297, 2299 | DoorDash en el pedido y en Entrega | MER-0 |
| 2271, 2341, 2273 | el viaje antes del cobro, el devuelto por DoorDash, sus avisos y terceros; sin ellos DoorDash no se enciende en un mercado | MER-0 |
| 2338 (1) | el tope de Márgenes | antes de encender DoorDash |
| 2445 | «Pickup» por «Recoger» | MER-0 |
| 2431 | el sustituto sin existencias y volver a pedir | MER-2 y MER-3a |
| 2431 | el impuesto del envío | C-5 |
| 2441, 2481, 2379 | edad del sugerido, licencia del barril, errores crudos | MER-7 |
| 2345-2379 | alcohol | MER-7 |
| 2449, 2460 | las 3 subcategorías de abogado | MER-1 |
| 2473 | la llamada oculta para «llámame» y «nadie abre» | con las cuentas reales; mientras, el mensaje |
| 2474 | el programado con el local cerrado | Productos, ya en curso |
| 1149, 2462 | exentos y tasas, con el contador | porción C y C-5 |

**Dudas del catálogo** (`catalogo-mercados.md:950-959`). Rige lo más conservador hasta que se pida otra cosa:
- licor fuerte, solo donde el estado lo permite y con licencia;
- cerveza en la bodega, solo en su subcategoría hasta MER-7;
- EBT solo al recoger;
- vape y narguile: no se sugieren desechables ni sabores, y lo demás va solo en la tienda;
- barril, como encargo y apagado;
- servicios de dinero, con licencia y abogado;
- mayorista: lo decide P-3. Abarrotes vende sacos y cajas por unidad, y el mayoreo con mínimos es solo de la subcategoría Mayorista;
- Caribe hispano: se pueden sumar productos haitianos y jamaiquinos sin quitar nada.

## 8. Decisiones del fundador (mi recomendación en cada una)
| # | Pregunta | Recomiendo |
|---|---|---|
| 1 | ¿EBT SNAP en la app antes de abrir? Hace falta que cada mercado tenga autorización del USDA para vender en línea, un procesador aprobado (Forage publica 3.5 % + $0.30 por cobro) y pruebas con el gobierno. El envío, el cargo y la propina se pagan con otra tarjeta | **No antes de abrir.** Se paga en la caja al recoger, y la app dice cuánto cubre más o menos. Es un servicio pagado nuevo (PLAN §8): se pide después de abrir, cuando haya mercados que ya lo tengan en persona |
| 2 | El cliente no contesta el sustituto en 10 minutos: ¿se queda o se quita? | **Se quita, como hoy.** La opción «Uno parecido, con mi OK» no cambia de sentido. Se suma una opción nueva, que no viene de fábrica: «Uno parecido, sin preguntarme». Con ella, el sustituto se queda solo si se cumplen tres cosas, y si falla una se quita: (a) su línea, con impuesto, no pasa de la pedida; (b) no es por libra ni 21+, y tiene tasa y existencias; (c) el total sigue dentro de lo retenido. El pedido dice «sin tu respuesta» |
| 3 | ¿Devolución al momento si falta algo o llegó mal, como en Comida? | **Sí, como Comida (EA-2):** con foto, hasta $20 y dos al mes por persona, **sumando todas las categorías**. Va a cargo del mercado, que tiene 14 días para reclamarla. Nunca en pedidos pagados en la caja, y la culpa de DoorDash no la paga el mercado. Se devuelve por línea, hasta lo que pagó esa línea con su impuesto, una sola vez sea cual sea el camino. Si el pedido aún está retenido, se cobra menos en vez de devolver. Con una disputa abierta, nada. El peso queda fuera si quedó dentro de su margen |
| 4 | ¿Propina en Mercados? | **Sí, como Comida:** a domicilio, directa al repartidor (BA); al recoger, opcional para el mercado; con DoorDash, al pedir |
| 5 | Lo frío a domicilio: ¿se deja en la puerta? | **Solo si el cliente lo pidió al pedir.** Si no, en la mano; sin nadie, como «nadie abre» |
| 6 | Un mercado Gratis: ¿recibe pedidos? | **Sí, hasta su tope del mes**, como Comida, contando solo los pedidos que aceptó. La página deja de esconderle la pestaña y «Ordenar» |
| 7 | Nadie abre, y el pedido lleva carne cortada o algo frío: ¿se devuelve? Hoy, con el repartidor del mercado, sí, menos envío y propina (A-1). En Comida (EA-1) y con DoorDash, no | **Lo cortado, pesado o frío no vuelve; lo demás sí**, menos el envío y la propina. Con las tres pruebas de siempre |
| 8 | Nadie lo recoge | **Avisos:** uno a la hora de la franja y otro al cierre. **Con tarjeta:** al cierre del día siguiente se cobra lo cortado, pesado o frío, y se suelta lo demás. **Pagando en la caja:** no se cobra nada; tras dos veces en 30 días, esa persona solo pide con tarjeta en ese mercado |

El impuesto no es pregunta para ti: va al contador (porción C y C-5).

## 9. Cuándo está terminada
Se cumple todo esto, y tú das el OK:
- los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`);
- las cinco familias, probadas de punta a punta (21+ y los servicios de dinero, apagados hasta el abogado);
- ninguna promesa sin quien la cumpla.

## Cómo se hizo
- **Recorrido en pantalla (23 dic):** cinco recorridos con Sonnet (dinero; el pedido con peso y sustituto; domicilio y repartidor; Ayuda y Super Admin; todas las pantallas en ES y EN) y un crítico con Opus que reprodujo lo grave y lo comprobó en el código. Opus confirmó en el código D7, D8 y D9. Ninguna de las ocho decisiones cambió; cuatro cosas de dinero y salud pasaron a MER-0. Lo de textos se pasó a Productos.
- **Sonnet**, tres ayudantes:
  - leyeron el código y los planes;
  - compararon en la web, aunque la red no dejó abrir páginas: todo es resultado del buscador.
- **Opus:** redactó y comprobó en el código las líneas principales.
- **Revisión de otros modelos, una ronda de tres miradas:**
  - Sonnet: las líneas y los hechos;
  - Fable: el dinero y las carreras;
  - Sonnet: los permisos, los datos y los huecos.
- **Qué cambió con la revisión:** 42 hallazgos. Se aplicaron todos, salvo uno de seguridad que va al documento privado. Las cinco cosas que más cambiaron:
  1. la decisión 2;
  2. el margen por línea en el peso;
  3. el cargo de servicio según DF;
  4. el permiso para cancelar, que no se afloja;
  5. lo que ya existía: el detalle de cada línea, la fila de familias, el filtro EBT y los sugeridos.
