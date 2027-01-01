# Recorridos de tiendas, súper y productos (1 ene 2027, NF)

Lo visto en Mobbin (iOS): es una muestra de pantallas, no las apps enteras. Se copian proceso, orden y estructura; nunca logos, fotos, marca ni textos literales. El aspecto sigue siendo «Limpio» (MJ, MK). Los dibujos de tienda ya aprobados (MA) no se rehacen solos: la diferencia se le enseña al fundador. Manda `docs/diseno/plan/tiendas-completa.md` (FL). **CAMBIA REGLA** = se pregunta antes. Los textos entre comillas son traducción de lo visto, no copia.

## 1. Tienda, pasillos, buscar y filtrar
Mejor: **Instacart** ([pasillos](https://mobbin.com/flows/e3ddef45-2689-4a2e-8186-121e77fdaf3a?tab=screens), [categoría](https://mobbin.com/flows/8ca8a355-0a2d-40e0-a112-ef6a2e999455?tab=screens)).

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Tienda | atrás, logo, buscador; entrega, recoger o en tienda y hora / filas por sección con «+» / carrito flotante y pestañas Tienda, Pasillos, Comprar otra vez, Ofertas | «+» en la tarjeta | el carrito sube y dice cuánto falta para el envío gratis |
| 2 | Pasillos | buscador / rejilla de 4 con dibujo y nombre; primero «Comprar otra vez» y ofertas / carrito | tocar un pasillo | abre la categoría |
| 3 | Categoría | atrás, buscador; pestañas de subcategoría / secciones en fila con «Ver más», icono de filtro / carrito | «+» | agrega sin salir |
| 4 | Subcategoría | pestañas y, debajo, fichas más finas (Todo, Bayas…) / filas por ficha / carrito | ficha | filtra la lista |
| 5 | Buscar | [sugerencias al escribir (Target)](https://mobbin.com/screens/fffeb95a-2213-4944-84ad-09aa4559362f) / [resultados en lista con filtros en fichas (Walmart)](https://mobbin.com/screens/8ca63859-b86b-4878-bfc6-4a3a2d378d33): tienda, rápido, precio | «Agregar» | sigue en la lista |

- **Segunda (Walmart, Target):** cada tarjeta dice cómo llega y cuándo (recoger desde las 9) y tiene corazón.
- **Copiar:** modo y hora arriba de la tienda; tres niveles (pasillo, subcategoría, ficha); «+» en la tarjeta; barra de carrito con lo que falta (solo donde haya envío gratis).
- **No copiar:** anuncios pagados metidos entre productos, cupones y membresías: no hay nada de eso en el plan. «Compraron 999 ayer»: no lo tenemos contado.
- **No visto:** la hoja completa de filtrar y ordenar; buscar dentro de una tienda de ropa.

## 2. Producto: fotos, talla, color, peso, existencias, reseñas
Mejor para ropa: **SHEIN** ([ficha](https://mobbin.com/screens/e1a0c78a-1139-4d3f-93e9-bcc97a7391f2), [reseñas](https://mobbin.com/screens/e27e8ba8-af6b-49b8-93cd-9f7a945c1d73), [foto con colores](https://mobbin.com/screens/e1a5a6e1-83f9-4be8-b9cf-9fbe21552493), [foto de cliente](https://mobbin.com/screens/f925d414-4043-41d7-8f97-4dce6ab7e7de)).

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Ficha | atrás, carrito, compartir; pestañas Producto, Reseñas, Parecidos / precio, nombre, nota; color en miniaturas con su nombre; tallas en botones; guía de tallas; aviso «queda poco»; envío y devolución / tienda, corazón, agregar | Agregar al carrito | pide talla si falta |
| 2 | Foto grande | cerrar, «1/6» / foto; abajo color elegido, cuántos quedan y puntos de color / agregar | Agregar | cambia de color sin salir |
| 3 | Reseñas | nota y total / barra «chica, justa, grande»; cada reseña con color y talla / agregar | Ver todas | lista |
| 4 | Foto de un cliente | «1/30» / foto, estrellas, color y talla, si le quedó / útil y agregar | Agregar | |

- **Segunda (Instacart):** [peso y tamaño](https://mobbin.com/flows/bb094df5-13d5-4fec-a477-2fdad2c6f359?tab=screens): tamaños como tarjetas con precio por unidad y apagados si no hay; lo que va por peso dice «aprox.», precio por libra y «final según el peso»; abajo cantidad y «En el carrito».
- **Devolución en la ficha:** [Amazon](https://mobbin.com/flows/93310485-901d-421a-b9b0-68f1c724df03?tab=screens) abre una hoja con plazo, reembolso y dónde dejarlo; [Etsy](https://mobbin.com/screens/f96ab92b-978d-4926-ac18-28d873d1b749) pone juntos fecha estimada, envío y «no acepta devoluciones».
- **Copiar:** color con nombre, talla debajo, lo agotado apagado y visible (idea del fundador); hoja de «envío y devolución» con la regla de la tienda (TIE-2); color y talla dentro de cada reseña; «le quedó chica, justa, grande» (nuevo: pedir OK y costo).
- **No copiar:** precios tachados, cuentas regresivas, «se agota hoy» (urgencia; «quedan N» solo si la tienda lleva la cuenta); fotos de caras de clientes sin decisión de fotos de reseña.
- **No visto:** ficha de ropa de DoorDash o Target con talla y color; precio «de tanto a tanto».

## 3. Carrito, «si no hay», pagar, envío o recoger
Mejor: **Instacart** para «si no hay» ([cambiar](https://mobbin.com/flows/bb094df5-13d5-4fec-a477-2fdad2c6f359?tab=screens), [buscar reemplazo](https://mobbin.com/flows/fed4bc84-2ae0-4c53-9fc8-578c230a23f6?tab=screens)); **Walmart** para pagar ([carrito](https://mobbin.com/flows/8f118124-8731-4d91-99a5-ebac499f393e?tab=screens), [compra](https://mobbin.com/flows/696e9cd7-a4f8-4f78-8b04-9a575757a145?tab=screens)).

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Hoja «si no hay» (desde la ficha) | el producto / tres opciones: uno que yo elija (hasta 3, con lupa), el más parecido, que me devuelvan / guardar | Guardar | aviso «guardado»; se ve en la ficha y en el carrito |
| 2 | Elegir reemplazo | buscador / rejilla con casillas y contador «1 de 3» | Listo | vuelve a la hoja |
| 3 | Carrito (Walmart) | título y n.º / tres cajas Envío, Recoger, Entrega con disponibilidad; bloque del modo con fecha, «pide en las próximas X h» y dirección; cada línea con días de devolución, quitar, guardar para después, cantidad / total estimado | Continuar a pagar | revisar |
| 4 | Revisar (entrega) | modo / franja, persona, dirección, instrucciones (en la puerta o en persona), artículos, preferencia de reemplazo / total | Hacer pedido $X | confirmado |
| 5 | Confirmado | buscador / marca, número, total, correo / seguir comprando | Seguir comprando | queda en Pedidos |

- **Segunda (Instacart):** el [carrito](https://mobbin.com/flows/8f708f60-6c74-4b74-a2f2-637255d73da0?tab=screens) repite «si no hay» por línea y enlaza la garantía; con mínimo, el botón sale apagado diciendo cuánto falta ([pantalla](https://mobbin.com/screens/fb728455-acfe-4d3d-b56b-fe1ebeb1ecb1)); un carrito por tienda ([lista](https://mobbin.com/screens/f1d11581-ce26-4797-9d32-ffc8bdb83a66)). [Target](https://mobbin.com/screens/f8454051-082c-4f81-b3f3-ffa43a9c6816) pone la barra del mínimo sobre el botón.
- **Copiar:** los modos como cajas al inicio del carrito, con la que no hay apagada ([ficha Walmart](https://mobbin.com/screens/f3a213b3-2d8f-4c49-81b5-6b07382edc69)); preferencia por línea; botón con el total.
- **CAMBIA REGLA:** elegir el reemplazo de antemano y que se aplique solo choca con la sección 4 del plan (la tienda ofrece otra talla y el cliente la acepta en 24 h). Se puede copiar guardando la preferencia como sugerencia a la tienda, que el cliente igual acepta.
- **No copiar:** cargo de servicio (Tiendas no lo cobra); suscripción, regalo, ofertas en el carrito.
- **No visto:** pantalla de elegir tarjeta y de elegir hora para recoger.

## 4. Seguimiento
Mejor: **Instacart** ([pedido completo](https://mobbin.com/flows/cdee8fc1-805c-4399-af66-678743cce40d?tab=screens), [chat](https://mobbin.com/flows/b885171d-2845-4a39-ba54-60aecaf1e356?tab=screens)).

| Nº | Estado | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Confirmado | cerrar, Ayuda; franja y barra de 4 pasos / dirección y pago, «agregar, cambiar o ver artículos», preferencia de reemplazo / seguir comprando | Ver artículos | puede agregar hasta que empiecen |
| 2 | Comprando | «llega entre…» / «1 de 2 recogidos»; tarjeta del comprador con chat | chat | |
| 3 | Propone cambio | [chat](https://mobbin.com/flows/b885171d-2845-4a39-ba54-60aecaf1e356?tab=screens): foto y mensajes traducidos / respuestas de un toque: está bien, hay otras, mejor devuélveme | responder | aviso «ya pagó, no más cambios» |
| 4 | En camino | mapa / mensaje, barra, dirección, comprador / recibo | chat | |
| 5 | Entregado | hora / calificar, propina, «volver a pedir estos» | Calificar | |
| 6 | Cancelar | Ayuda: reprogramar, centro, cancelar / motivos en lista | Enviar | |

- **Paquete:** [Amazon](https://mobbin.com/flows/f2c47e92-7220-4569-9af0-4075e6bab764?tab=screens) usa Pedido, Enviado, En reparto, Entregado, con «cancelar» e instrucciones bajo la barra; [Shop](https://mobbin.com/screens/ebdc2cd9-72a1-44fe-ab1d-f1d08082fc92) lista pedidos con barra y «llega antes del…»; [Walmart](https://mobbin.com/screens/3e7555c4-1801-4429-8722-6c25c1f2c0ec) al cancelar dice que no se cobra y que se soltó la retención.
- **Segunda (DoorDash):** [foto de lo recogido](https://mobbin.com/screens/0ac21626-ab7a-4ce9-8ab7-808d064cdb45); un pedido [cancelado](https://mobbin.com/flows/95e8930f-ec25-46eb-9fdc-67e94a23e0f4?tab=screens) dice por qué, cuánto vuelve y en cuántos días.
- **Copiar:** barra de 4 pasos con frase y hora; contador de recogidos; cambio con respuestas de un toque y foto; al cancelar, decir el dinero en la misma pantalla (arregla D6 y D7).
- **CAMBIA REGLA:** agregar artículos a un apartado ya enviado (hoy las líneas y precios quedan fijos). Propina y mapa en vivo no son de Tiendas (envío por la tienda; entrega local en TIE-6). Chat libre: no está en el plan; nunca mostrar teléfonos.
- **No visto:** aprobación de reemplazo en Uber Eats o DoorDash; «listo para recoger» de Target con código; rastreo de Shop con el paso a paso del transportista.

## 5. Devolver o pedir ayuda
Mejor como entrada: **DoorDash** ([pestaña Devoluciones](https://mobbin.com/screens/d1f556ff-a7b5-4865-9775-35c0b33635a5)); para problemas: **Etsy** ([lista de casos](https://mobbin.com/screens/f86f6781-04f7-4aab-932f-8e01d0fb00a2)).

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Pedidos › Devoluciones | filtros Todo, Devoluciones… / tres pasos explicados: elegir del recibo, dejar en la tienda, reembolso al recibirlo | (filas informativas) | elegir pedido |
| 2 | Historial ([Walmart](https://mobbin.com/screens/3e7555c4-1801-4429-8722-6c25c1f2c0ec)) | barra de estado, fotos / «iniciar devolución» bajo cada pedido entregado | Iniciar devolución | no visto |
| 3 | Problema (Etsy) | casos: no llegó, llegó dañado, no es lo esperado, cambiar el pedido, otro / escribir al vendedor | elegir caso | el vendedor tiene 48 h; luego la plataforma puede devolver |
| 4 | Resultado (DoorDash) | [hecho](https://mobbin.com/flows/95e8930f-ec25-46eb-9fdc-67e94a23e0f4?tab=screens): motivo, monto, crédito y plazo | Ver detalle | |

- **Segunda (Instacart):** [garantía](https://mobbin.com/flows/8f708f60-6c74-4b74-a2f2-637255d73da0?tab=screens) con los casos cubiertos, visible antes de pagar.
- **Copiar:** «Devolver» en cada pedido entregado y los tres pasos antes de empezar; casos con nombre claro; plazo de la tienda a la vista (nuestras 24 h antes de que entre el equipo); estado con dinero y días.
- **CAMBIA REGLA:** reembolso rápido o garantía amplia (Amazon, Instacart) va más allá de FL 2 (solo envíos, línea de $20 o menos, dos al mes). Crédito en la app de regalo: no existe. Dejar en cualquier sucursal: aquí es la misma tienda.
- **No visto (no hallado):** el recorrido de devolución por dentro (elegir artículo, motivo, foto, método, código QR) en Amazon, Walmart, DoorDash, SHEIN; reporte de faltante en Instacart.

## 6. Volver a comprar, listas y favoritos
Mejor: **Target** ([volver a pedir](https://mobbin.com/screens/f0728b43-beb5-4185-b7aa-a1480eeffec9)).

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Volver a pedir | recoger, carro o entrega y tienda / «3 disponibles», casillas y cantidad / agregar | «Agregar 3 al carrito» | carrito |
| 2 | Entradas | [Walmart: historial y «Volver a pedir» en la cuenta](https://mobbin.com/screens/fcc9212c-4b18-4a36-856a-6f60e7493125); [DoorDash: Recibo y Repetir en cada pedido](https://mobbin.com/flows/0a228007-d372-46ea-97a0-3207901fd027?tab=screens) | Repetir | |
| 3 | Lista ([Instacart](https://mobbin.com/flows/83805663-d3c2-47f5-8e05-0e767f3e1a1f?tab=screens)) | modos planear o comprar / escribir un nombre abre productos; total estimado | agregar | |

- **Segunda (Uber Eats):** [Mi lista](https://mobbin.com/screens/fc743cd9-f927-4860-82c7-a6348228de5e) por tienda, «agregar todo al carrito · $X» y aviso de lo que no hay.
- **Copiar:** repetir con casillas, solo lo disponible, con precio de hoy (TIE-3 «volver a apartar»); respetar el tope de 10 líneas avisando (S9).
- **No copiar:** listas con nombre y cupones: no están en el plan (nuevo, con OK). Corazón en tarjeta: ya hay «guardar».
- **No visto:** pantalla de favoritos de productos de Amazon, Etsy o SHEIN.

## 7. Lado del negocio (Shopify)
[Variantes](https://mobbin.com/screens/f647a325-0678-4dda-a11e-3da65ba2fc7a) · [producto](https://mobbin.com/screens/f8f0f9a9-62e3-4729-9eb8-ae750918e069) · [despachar](https://mobbin.com/flows/e112bcce-d4e5-44a5-bfa0-12fb24d229e1?tab=screens) · [devolver dinero y reglas](https://mobbin.com/flows/dd9d1b8b-ad3b-4ce2-97e4-9bcda6cbc799?tab=screens)

| Nº | Pantalla | Arriba / medio / abajo | Botón principal | Después |
|---|---|---|---|---|
| 1 | Producto | cancelar, nombre, guardar / publicación, Variantes, Existencias con −/+, envío | Guardar | |
| 2 | Agregar opción | buscar / lista de opciones hechas (color, talla, tela) y «crear la mía» | elegir | el producto dice «3 variantes» y «300 disponibles» |
| 3 | Pedido | «Sin despachar (2)» / líneas con variante y cantidad / pago | Marcar despachado o crear guía | |
| 4 | Despachar | dirección / cantidad por línea (parcial), número de guía con escáner, transportista, avisar al cliente | Marcar despachado; imprimir hoja | queda «Despachado» con enlace de rastreo |
| 5 | [Devolver dinero](https://mobbin.com/flows/83590505-4f2c-4cc9-b0cd-984cb9a749de?tab=screens) | motivo interno / resumen, método original, monto y máximo disponible, avisar | «Devolver $X» | |
| 6 | Reglas de devolución | ajustes › políticas / plazo 14, 30, 90, sin límite u otro; quién paga el regreso; cargo de reposición; venta final por colección o producto | Guardar | solo vale para compras nuevas |

- **Segunda (Square):** no hallado (solo salió su app de citas).
- **Copiar:** opciones sugeridas y propia (TIE-4, dos opciones); guía y transportista al marcar enviado (TIE-2); monto con «máximo disponible» (tope doble); venta final por producto; «la regla vale para lo nuevo» (se copia al apartado); hoja para imprimir (nuevo).
- **CAMBIA REGLA:** cargo de reposición (FL 1: ninguno); plazo «sin límite» (es de 0 a 90); envío de regreso gratis o fijo (lo paga el cliente).
- **No copiar:** interruptor «avisar al cliente»: aquí el aviso siempre sale. Canales, SEO, análisis de fraude: sobran.
- **No visto (no hallado):** tabla con precio y existencia por combinación; edición en lote; lista de recoger artículo por artículo; aprobar o rechazar una devolución pedida; zonas de entrega.

## Lo primero a llevar al plan
1. Cajas Envío, Recoger, Entrega al inicio del carrito y de la tienda (TIE-3, TIE-6).
2. Ficha: color con nombre, talla, lo agotado apagado, hoja de devolución de la tienda (TIE-2, TIE-4).
3. «Si no hay» por línea como preferencia, sin cambio automático.
4. Barra de 4 pasos, contador de recogidos, cambio con respuestas de un toque.
5. «Devolver» en el historial, con los tres pasos explicados.
6. Enviado con guía y transportista; devolución con máximo disponible.

## 5b. La devolución por dentro (Walmart, visto después)
Pedido → «Iniciar devolución» → artículo y motivo (dañado, vencido, falta, mala calidad), nota opcional → revisar con monto por partes y a dónde vuelve → confirmado: dinero en camino y si hay que regresar el artículo ([ver](https://mobbin.com/flows/de9e4f96-1ace-4ba9-94cd-39383fe3a125)). **Copiar** el orden y el monto antes de enviar; las reglas son las nuestras (FL).
Panel: Etsy abre con «lo urgente» (pedidos atrasados, para enviar hoy, mensajes) antes que las cifras ([ver](https://mobbin.com/screens/eae6c5dc-be47-4eba-95d3-fc23402e92c9)).
