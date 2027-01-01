# Comida · inventario de procesos del CLIENTE (DoorDash y Uber Eats frente a lo nuestro)

Hecho el 1 ene 2027 (decisión NI). Mobbin iOS y el buscador sobre la ayuda oficial. Los recorridos paso a paso ya vistos están en `recorridos-comida.md` («rec §n») y no se repiten. Se copia el proceso, nunca la marca, los textos ni las imágenes (NF).

**Cómo leer.** «[v]» = pantallas vistas en Mobbin; «[b]» = por resumen del buscador, no visto; «no visto» = no apareció en lo buscado (no quiere decir que no exista).
Estados: **TENEMOS** · **A MEDIAS** · **PLAN** (dibujado o en plan; incluye motor hecho, apagado y sin pantalla) · **FALTA** (no lo encontré en código ni en planes) · **NO** (decidido no, o para después).

**Totales (118 procesos):** TENEMOS 54 · A MEDIAS 16 · PLAN 13 · FALTA 24 · NO 11.
Varias pantallas de TENEMOS son las del dibujo nuevo (interruptor `cliente.limpio`, encendido en el sandbox y apagado en producción). Lo que depende de un interruptor no se probó encendido: aquí se miró el código, no el navegador.
Rutas: `A/` = `apps/web/app/(app)/`, `L/` = `apps/web/lib/`, `E/` = `apps/web/app/entrar/`. Planes: `c3` = `comida-parte-3.md`, `c4` = `comida-parte-4.md`.

## 1. Entrar

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 1 | Registrarse con teléfono y código | [v](https://mobbin.com/flows/93a2dc56-e638-40be-824a-5f8bdd1a8054) | [v](https://mobbin.com/flows/938480a5-17c5-4e7b-9555-03f99cb50100) | TENEMOS | E/Entrar.tsx:210 | — |
| 2 | Entrar sin contraseña (Face ID, llave) | no visto | [v](https://mobbin.com/flows/fc0ae994-a0eb-4f9e-aa28-376fda4ba4f2) | TENEMOS | E/Entrar.tsx:100 | — |
| 3 | Entrar con Apple o Google | [v](https://mobbin.com/flows/93a2dc56-e638-40be-824a-5f8bdd1a8054) | [v](https://mobbin.com/flows/093bddb2-c6df-434e-86bc-dd52e3feb909) | NO | E (teléfono y llaves) | — |
| 4 | Mirar sin cuenta | [v](https://mobbin.com/flows/93a2dc56-e638-40be-824a-5f8bdd1a8054) | no visto | TENEMOS | E/Entrar.tsx:6 (quien viene de un pedido solo da el nombre) | Comprobar en navegador hasta dónde se llega sin cuenta |
| 5 | Recuperar la cuenta | [v](https://mobbin.com/flows/c5047871-7dd1-48a9-847c-fcbc189f864a) | [v](https://mobbin.com/flows/bc59891b-9ca7-4474-951e-1d26103510b2) | A MEDIAS | `app/(app)/cuenta/perfil/Perfil.tsx:64`; `L/correo/index.ts:98` | El correo se guarda y se confirma; no encontré el camino para recuperar en `E/` |
| 6 | Pedir permiso para textos de ofertas | [v](https://mobbin.com/flows/93a2dc56-e638-40be-824a-5f8bdd1a8054) | no visto | NO | A/cuenta/avisos/Avisos.tsx:153 («nunca publicidad») | — |

## 2. Descubrir

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 7 | Poner la dirección (buscar, mi ubicación, pin) | [v](https://mobbin.com/flows/ffb876bc-a44b-4132-972f-0fd6c7fc2834) | [v](https://mobbin.com/flows/938480a5-17c5-4e7b-9555-03f99cb50100) | TENEMOS | A/cuenta/limpio/DirCampo.tsx:17 | — |
| 8 | Varias direcciones, Casa o Trabajo, instrucciones | [v](https://mobbin.com/flows/84c8992b-e43b-44c8-98e9-98fe7af3ddcc) | [v](https://mobbin.com/flows/f94344e5-efe8-4699-a3a8-232da25d0a7e) | TENEMOS | A/cuenta/direcciones/[id]/Editor.tsx:51 | — |
| 9 | Tipo de vivienda, código del portón, nombre del edificio | [v](https://mobbin.com/flows/efad86a8-f222-43a8-a178-3105138fbc2e) | no visto | A MEDIAS | Editor.tsx:60 (apartamento y nota libre) | Campo propio de código de entrada; aviso si falta el apartamento (MW) |
| 10 | Saber si llega a mi casa | no visto | [v](https://mobbin.com/flows/09c8b482-4f95-4486-8825-ef5ecfd22f27) | TENEMOS | L/zona-llega.ts:5 | — |
| 11 | Inicio con cocinas, destacados y «lo tuyo de antes» | [v](https://mobbin.com/flows/7b6c2a87-8890-4d65-9cb3-62def823b547) | [v](https://mobbin.com/flows/51594d03-af0a-4a93-bfaf-4e7bbc877b0d) | A MEDIAS | A/c/[slug]/Comida.tsx:223 (accesos); L/otro-dia.ts | No encontré fila «tus pedidos anteriores» ni «vistos hace poco» en Comida |
| 12 | Buscar negocio o plato, con sugerencias y voz | [v](https://mobbin.com/flows/abdd6b10-c807-440c-8f1e-b67ee5db7fa0) | [v](https://mobbin.com/flows/e7ab42f1-5356-49cd-b5d4-2c31b181fdd9) | TENEMOS | A/buscar/Buscar.tsx:2 | — |
| 13 | Ordenar y filtrar (abierto, cerca, estrellas, precio) | [v](https://mobbin.com/flows/b163f1cc-6645-4e02-abb8-5147532568bb) | [v](https://mobbin.com/flows/6d9ae72d-56eb-478c-8dbd-4d7ebfb2dd05) | TENEMOS | A/c/[slug]/Comida.tsx:134-149 (abierto, oferta, estrellas, precio, distancia, envío) | En Buscar solo ordena (L/textos.ts:17); «más rápido» no lo vi |
| 14 | Filtrar por dieta y alérgenos | no visto | [v](https://mobbin.com/flows/24ce4da8-1df2-439a-840a-75fb4563c74a) | TENEMOS | A/buscar/Buscar.tsx:290 | — |
| 15 | Mapa para recoger cerca | no visto | [v](https://mobbin.com/flows/70972007-4d9e-496f-a8b1-382aaa7cdb91) | A MEDIAS | apps/web/app/mapa (general); A/camiones/Camiones.tsx | Mapa de «recoger cerca» dentro de Comida no lo encontré |
| 16 | Página del restaurante: horario, envío, reseñas, fotos | [v](https://mobbin.com/flows/84eca36d-b076-41f3-a1e9-f501f3192203) | [v](https://mobbin.com/flows/d2950ef8-8843-4b5b-8536-e3352e111793) | TENEMOS | A/n/[id]/limpio/FichaLimpia.tsx:141 | — |
| 17 | Compartir el restaurante | [v](https://mobbin.com/flows/64ee54f1-ed65-4623-8daa-d7b7fb4d0d55) | no visto | TENEMOS | FichaLimpia.tsx:141 | — |
| 18 | Buscar dentro del menú | [v](https://mobbin.com/flows/64ee54f1-ed65-4623-8daa-d7b7fb4d0d55) (lupa) | [v](https://mobbin.com/flows/d2950ef8-8843-4b5b-8536-e3352e111793) (lupa) | TENEMOS | L/busca-menu.ts:8 | — |
| 19 | «Lo más pedido» del restaurante | [v](https://mobbin.com/flows/84eca36d-b076-41f3-a1e9-f501f3192203) | [v](https://mobbin.com/flows/d2950ef8-8843-4b5b-8536-e3352e111793) | TENEMOS | L/menu-ventas.ts:18; A/n/[id]/MenuCliente.tsx:308 («Populares») | — |
| 113 | Cambiar de sucursal desde la página | no visto | [v](https://mobbin.com/flows/e046fae3-162d-4beb-8cd4-84775fb2cfef) | TENEMOS | A/n/[id]/limpio/Partes.tsx:50-53; L/ficha.ts:319 (pestaña «Relacionados», «Ver sucursal») | Solo entre sucursales que los dos confirmaron |

## 3. Pedir

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 20 | Hoja del plato: obligatorias, extras, cantidad, nota | rec §1 | rec §1 | TENEMOS | A/n/[id]/MenuCliente.tsx:70; L/nota-linea.ts | — |
| 21 | Qué hacer si un plato se acabó | rec §1 | [b](https://help.uber.com/en/ubereats/stores/article/replacements?nodeId=0743f065-4f39-48dd-b771-cbb77c88f0df) (en tiendas) | FALTA | No en Pagar ni en la hoja; Mercados sí: A/n/[id]/mercado/PedidoMercado.tsx:204 | Llevar a Comida la preferencia de Mercados (llamar, parecido con mi OK, quitar) |
| 22 | Combos y comida por libra | no visto | no visto | PLAN | c4 (motor apagado; L/pedir.ts lo frena) | Pantallas |
| 23 | Avisar una alergia | no visto | no visto | TENEMOS | A/n/[id]/pagar/limpio/Vista.tsx:110 | — |
| 24 | Carrito que se guarda | rec §1 | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | TENEMOS | A/n/[id]/MenuCliente.tsx:45 (en el teléfono, uno por negocio) | — |
| 25 | Ver todos mis carritos y pasarlos a otro aparato | no visto | [v](https://mobbin.com/flows/51594d03-af0a-4a93-bfaf-4e7bbc877b0d) («Baskets») | NO | comida-completa.md §2 (después de abrir) | — |
| 26 | Mínimo de pedido, envío gratis, cargo pequeño | no visto | no visto | TENEMOS | MenuCliente.tsx:70 | — |
| 27 | Delivery o recoger | rec §3 | rec §3 | TENEMOS | pagar/limpio/Vista.tsx:87 | — |
| 28 | Lo antes posible o a una hora de hoy | [v](https://mobbin.com/flows/f00ce25d-fa09-4693-990e-e2d1fcd289ac) | [v](https://mobbin.com/flows/0a32edf0-4053-4dc7-97e3-a1439e5750b7) | TENEMOS | L/pedir.ts:233; Vista.tsx:78 | — |
| 29 | Programar para otro día | [v](https://mobbin.com/flows/b163f1cc-6645-4e02-abb8-5147532568bb) | [v](https://mobbin.com/flows/c9f7edd1-c1b9-425e-ac91-8a5c10bf0929) | PLAN | L/apertura.ts:26 (`comida.proxima_apertura`); MV (horas «Lleno») | Conectar y encender |
| 30 | Envío prioritario pagando más | [v](https://mobbin.com/flows/f00ce25d-fa09-4693-990e-e2d1fcd289ac) | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | FALTA | — | Poco valor con repartidor del negocio |
| 31 | Dejar en la puerta o en la mano, y nota | [v](https://mobbin.com/flows/efad86a8-f222-43a8-a178-3105138fbc2e) | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | TENEMOS | pagar/limpio/Vista.tsx:151 y 154 | — |
| 32 | Foto del lugar de entrega en la instrucción | no visto | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | FALTA | — | Foto opcional de la puerta |
| 33 | Pedido para otra persona | [v](https://mobbin.com/flows/87e19046-c64c-45f2-9f2d-9b60cb445521) | [v](https://mobbin.com/flows/d9b29bdd-b4cb-4b9c-8e4a-5599eede88fd) | PLAN | L/recibe-otra.ts; c4 O1/O2; MV | Pantalla |
| 34 | Regalo: tarjeta digital, mensaje, video | [v](https://mobbin.com/flows/87e19046-c64c-45f2-9f2d-9b60cb445521) | [v](https://mobbin.com/flows/d9b29bdd-b4cb-4b9c-8e4a-5599eede88fd) | FALTA | — | Solo la parte de adorno; ver nº 33 |
| 35 | Pedido en grupo (invitar, límite, cada quien agrega) | rec §6c | rec §6c | NO | comida-completa.md §2 | — |
| 36 | Agregar de otra tienda sin otro envío | [v](https://mobbin.com/flows/efad86a8-f222-43a8-a178-3105138fbc2e) | no visto | NO | comida-completa.md §2 (dos pedidos en un viaje) | — |
| 37 | Pedir en la mesa con código QR | no visto | no visto | PLAN | c3; DECISIONES ND (apagado) | Pantallas y cambio de motor |
| 38 | Catering para un evento | rec §7 | rec §7 | PLAN | L/catering.ts; c3 (apagado) | Pantallas |
| 39 | Reservar mesa | rec §6a | rec §6a | TENEMOS | A/n/[id]/reservar/page.tsx; L/mesa-espera.ts | No lo probé en pantalla |
| 112 | Acompañantes «se piden juntos» en la hoja del plato o el carrito | no visto | [v](https://mobbin.com/flows/c9a6a136-6d68-470e-9c91-8794d1e195f2) | FALTA | no encontrado en código ni en planes (hay «Agregar algo más», que vuelve al menú: pagar/limpio/Vista.tsx:109) | Sugerir bebida o postre del mismo negocio |

## 4. Pagar

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 40 | Tarjeta: guardar, quitar, cambiar al pagar | [v](https://mobbin.com/flows/830fd435-02ae-4687-b7d8-f1f0eea4577e) | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | TENEMOS | A/cuenta/pagos/Pagos.tsx:37 | — |
| 41 | Apple Pay, Google Pay, Cash App | [v](https://mobbin.com/flows/830fd435-02ae-4687-b7d8-f1f0eea4577e) | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | PLAN | L/pagos/carteras.ts:16; BT; c4 W1/W2 | Pantalla y encender |
| 42 | PayPal, Venmo, Klarna, tarjeta de salud o SNAP | [v](https://mobbin.com/flows/830fd435-02ae-4687-b7d8-f1f0eea4577e) | [v](https://mobbin.com/flows/093bddb2-c6df-434e-86bc-dd52e3feb909) | NO | BT (PayPal/Venmo después); EBT se paga en caja (Mercados) | — |
| 43 | Efectivo | no visto | no visto | TENEMOS | pagar/limpio/Vista.tsx:119 | — |
| 44 | Desglose de cargos y qué son | rec §1 | [v](https://mobbin.com/flows/4997f6c8-d37e-43f0-9d42-5908c636ea90) | TENEMOS | pagar/limpio/Vista.tsx:138 | — |
| 45 | Propina al pagar (entrega) | rec §1 | rec §1 | TENEMOS | pagar/limpio/Vista.tsx:123 | — |
| 46 | Propina al recoger y propina después | rec §2 | no visto | PLAN | L/pedir.ts:810; L/propina-despues.ts; c4 P1-P5; MV, MZ | Pantallas |
| 47 | Escribir un código de descuento | [v](https://mobbin.com/flows/f00ce25d-fa09-4693-990e-e2d1fcd289ac) | [v](https://mobbin.com/flows/287aca14-7f4b-481b-9fab-f755fbaa3837) | TENEMOS | pagar/limpio/Vista.tsx:120 | — |
| 48 | Lista «mis promociones» con vencimiento | [v](https://mobbin.com/flows/f00ce25d-fa09-4693-990e-e2d1fcd289ac) | [v](https://mobbin.com/flows/d425b91f-2b01-4b0f-82e9-bdf3ab7a391d) | A MEDIAS | A/comunidad/acciones.ts:204 (cupones de la ciudad y «mis cupones») | Verlos desde Comida y al pagar |
| 49 | Crédito o saldo en la app, tarjetas de regalo | [v](https://mobbin.com/flows/17493657-d026-40df-8457-d17466d7f403) | [v](https://mobbin.com/flows/723348b2-6f91-4c60-84a2-97d2255dfde9) | NO | DA-22; ideas-grandes-apps-comida.md («no crédito en vez de dinero») | — |
| 50 | Membresía (envío gratis al mes) | [v](https://mobbin.com/flows/b55c7168-23d5-47f0-a1f4-c157d7f52c31) | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) | NO | comida-completa.md §2 | — |
| 51 | Puntos o premios | [v](https://mobbin.com/flows/7b6c2a87-8890-4d65-9cb3-62def823b547) | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) | TENEMOS | L/monedas.ts:8 (monedas sin valor en dinero, se canjean por cupones) | — |
| 52 | Alcohol: edad al pagar e identificación al recibir | [b](https://help.doordash.com/en-us/consumers/article/how-is-my-age-verified-for-alcohol-orders) | [v](https://mobbin.com/flows/e7ab42f1-5356-49cd-b5d4-2c31b181fdd9) (pestaña) | PLAN | pagar/limpio/Vista.tsx:112; L/alcohol-pedido.ts (apagado; abogado) | Encender |
| 53 | Perfil de trabajo y recibos de gastos | [v](https://mobbin.com/flows/0a8af389-75ef-4cb5-a7a3-f054843141fc) | [v](https://mobbin.com/flows/48565624-f3a1-41b9-9fc0-42b4fa3f7ff3) | FALTA | — | Poco valor al abrir |
| 54 | Cuenta para la familia o adolescentes | [v](https://mobbin.com/flows/7b6c2a87-8890-4d65-9cb3-62def823b547) («Family») | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) | FALTA | — | Poco valor al abrir |
| 55 | Segundos para arrepentirse al enviar | no visto | [v](https://mobbin.com/flows/0a32edf0-4053-4dc7-97e3-a1439e5750b7) | FALTA | pagar/limpio/Vista.tsx:46 (envía de una) | Cuenta atrás con «Volver» |

## 5. Esperar

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 56 | Estado por pasos y mapa en vivo | rec §2 | rec §2 | TENEMOS | A/pedido/[num]/limpio/Vista.tsx:63 | Rediseño con hoja, «A tiempo» y foto de bolsa (MW) |
| 57 | Avisos al teléfono por cada cambio | rec §2 | rec §2 | TENEMOS | L/avisos.ts; A/cuenta/avisos/Avisos.tsx:80 | No probé cada aviso |
| 58 | Pedido en la pantalla bloqueada | rec §2 | rec §2 | PLAN | NH | Apps iPhone y Android |
| 59 | Aviso de retraso y decidir | rec §2 | [b](https://help.uber.com/en/ubereats/restaurants/article/my-order-is-taking-longer-than-expected?nodeId=eec94190-9897-481c-8f4b-dfaa1c0e47ca) | TENEMOS | pedido/[num]/limpio/Vista.tsx:99; L/pedido-tarde.ts | — |
| 60 | Escribir o llamar al repartidor sin dar el número | rec §2 | [b](https://help.uber.com/en/ubereats/stores/article/contact-the-delivery-person?nodeId=84854032-f414-4250-aca5-791ecec9c2f1) | TENEMOS | pedido/[num]/limpio/Vista.tsx:108; Contacto.tsx | — |
| 61 | Escribir o llamar al restaurante | no visto | [b](https://help.uber.com/en/ubereats/restaurants/article/change-items-in-my-order?nodeId=4d53949b-fafd-42a5-b5ec-52889b6a19c7) | TENEMOS | pedido/[num]/limpio/Vista.tsx:77-78 | — |
| 62 | Código (PIN) para recibir | no visto | [v](https://mobbin.com/flows/0a32edf0-4053-4dc7-97e3-a1439e5750b7) | TENEMOS | pedido/[num]/limpio/Vista.tsx:107 | Con DoorDash Drive no sale |
| 63 | Compartir el seguimiento con alguien | no visto | rec §2 | A MEDIAS | L/drive-cliente.ts:13 (enlace de seguimiento de DoorDash) | Con el repartidor del negocio no hay enlace para compartir |
| 64 | Cambiar dirección o instrucciones ya enviado | [b](https://help.doordash.com/en-us/consumers/article/how-do-i-change-my-delivery-address) | [v](https://mobbin.com/flows/c58fe891-5350-4d38-9c76-d66fce3503cb) (instrucciones); [v](https://mobbin.com/flows/2382f75a-5e08-4a25-9e71-ef362e7a2b19) (dirección; versión vieja) | FALTA | — | Nota al repartidor ya va por chat; dirección no |
| 65 | Cambiar platos antes de que cocinen | [b](https://help.doordash.com/en-us/consumers/article/how-do-i-cancel-my-order) (cancelar y repetir) | [b](https://help.uber.com/en/ubereats/restaurants/article/change-items-in-my-order?nodeId=4d53949b-fafd-42a5-b5ec-52889b6a19c7) | NO | comida-completa.md §2 | — |
| 66 | Aceptar un cambio que propone el restaurante | no visto | [b](https://help.uber.com/en/ubereats/stores/article/replacements?nodeId=0743f065-4f39-48dd-b771-cbb77c88f0df) | A MEDIAS | pedido/[num]/Pedido.tsx:57 (solo por alergia) | Cambio por plato agotado |
| 67 | Cancelar antes de que acepten | [b](https://help.doordash.com/en-us/consumers/article/how-do-i-cancel-my-order) | [b](https://help.uber.com/en/ubereats/restaurants/article/what-is-the-uber-eats-cancellation-policy-?nodeId=78c4c326-15ba-4d6a-9fd2-d8724f525477) | TENEMOS | A/pedido/[num]/cancelar/Cancelar.tsx:2 | — |
| 68 | Ofrecer «pásalo a recoger» antes de cancelar | [v](https://mobbin.com/flows/efad86a8-f222-43a8-a178-3105138fbc2e) («Switch to pickup») | no visto | PLAN | NG | Dibujo, motor y pantalla |
| 114 | Ver qué datos míos ve el repartidor | no visto | [v](https://mobbin.com/flows/9618b8c1-a6ec-46e6-ae05-472b11203dae) | A MEDIAS | A/pedido/[num]/limpio/Contacto.tsx:31 («No ve tu teléfono») | Una hoja que diga qué ve y qué no |
| 117 | Subir la propina con el pedido en curso | no visto | [v](https://mobbin.com/flows/9afdddee-ee0e-4895-b793-54dabedf6b15) | PLAN | L/propina-despues.ts:18-20 (solo entregado o recogido); c4 P2 | «Cambiar propina» en el seguimiento |

## 6. Recibir

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 69 | Foto de la entrega | rec §2 | no visto | TENEMOS | pedido/[num]/limpio/Vista.tsx:112-113 | — |
| 70 | Recoger: código, cómo llegar | rec §3 | rec §3 | TENEMOS | pedido/[num]/limpio/Vista.tsx:106 y 116 | — |
| 71 | Recoger: «voy en camino», «ya llegué», «lo recogí» | rec §3 | no visto | PLAN | MZ | Dibujo aprobado y pantalla |
| 72 | Nadie abre la puerta | no visto | no visto | A MEDIAS | `L/nadie-abre.ts:21-71`; `app/repartidor/nadie-bloques.ts`; LAUNCH 2581 | Hecho (reloj 5 min, 2 llamadas, foto, cierra el negocio), pero las llamadas están apagadas (`reparto.llamada_oculta`): hoy no se completa. Falta Telnyx |

## 7. Después

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 73 | Ayuda del pedido: faltó, equivocado, frío, dañado, no llegó | rec §4 | rec §4 | TENEMOS | A/pedido/[num]/ayuda/Ayuda.tsx:35 | Foto solo en encargos; rediseño «¿Se resolvió?» (MZ) |
| 74 | Devolución al instante en casos pequeños | rec §4 | no visto | PLAN | NA, EA (2) | Motor y pantalla; es dinero |
| 75 | Recibo en pantalla y por correo | [v](https://mobbin.com/flows/0a228007-d372-46ea-97a0-3207901fd027) | [b](https://help.uber.com/ubereats/restaurants/article/i-want-to-update-email-text-or-push-notification-settings?nodeId=d9e41737-5f0a-4a19-926f-7451724d8fe5) | TENEMOS | pedido/[num]/limpio/Vista.tsx:76; L/correo/recibos.ts:24 | — |
| 76 | Calificar al restaurante con foto | rec §2 | no visto | TENEMOS | A/n/[id]/resena/Escribir.tsx:3; Vista.tsx:124 | — |
| 77 | Calificar al repartidor aparte, con motivos privados | rec §2 | [b](https://www.uber.com/ie/en/legal/ratings-and-reviews/) | PLAN | MW, MZ; ideas-grandes-apps-comida.md | Dibujo y motor |
| 78 | Historial de pedidos con filtros | [v](https://mobbin.com/flows/0a228007-d372-46ea-97a0-3207901fd027) | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) | TENEMOS | A/cuenta/pedidos/Pedidos.tsx:2 | — |
| 79 | Repetir en un toque, diciendo qué cambió | [v](https://mobbin.com/flows/0a228007-d372-46ea-97a0-3207901fd027) | no visto | A MEDIAS | Pedido.tsx:289 copia líneas; Pedidos.tsx:89 solo abre el menú; motor L/repetir-pedido.ts | Conectar (MV) |
| 80 | Favoritos de restaurantes y platos | [v](https://mobbin.com/flows/7b6c2a87-8890-4d65-9cb3-62def823b547) | [v](https://mobbin.com/flows/09c8b482-4f95-4486-8825-ef5ecfd22f27) | TENEMOS | A/cuenta/guardados/Guardados.tsx:3; A/n/[id]/Corazon.tsx:17 | — |
| 81 | Listas propias de favoritos | no visto | no visto | FALTA | no vistas en ninguna | No vale la pena |
| 111 | Calificar cada plato (pulgar y etiquetas) y subir foto del plato | no visto | [v](https://mobbin.com/flows/9876ee25-b26b-4e3f-a9e2-19f940a10229) | A MEDIAS | A/n/[id]/resena/EscribirL.tsx («¿Qué recomiendas?» marca platos; fotos de la reseña) | Sin pulgar abajo, etiquetas por plato ni foto atada al plato |

## 8. Cuenta

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 82 | Perfil: nombre, teléfono, correo | [v](https://mobbin.com/flows/b8e35527-1600-4bfc-939b-92d12c946ec0) | [v](https://mobbin.com/flows/4c1bfa70-0e06-4515-9c7e-51a4a1d58cd2) | TENEMOS | A/cuenta/perfil/Perfil.tsx; A/cuenta/perfil/telefono/Telefono.tsx | — |
| 83 | Avisos por tipo y horas de silencio | [v](https://mobbin.com/flows/0a8af389-75ef-4cb5-a7a3-f054843141fc) | [v](https://mobbin.com/flows/fc0ae994-a0eb-4f9e-aa28-376fda4ba4f2) | TENEMOS | A/cuenta/avisos/Avisos.tsx:128 | — |
| 84 | Privacidad, sesiones abiertas, llaves | [v](https://mobbin.com/flows/4462526e-0f3e-4941-ad16-608901f8abdc) | [v](https://mobbin.com/flows/fc0ae994-a0eb-4f9e-aa28-376fda4ba4f2) | TENEMOS | A/cuenta/ajustes/privacidad/Privacidad.tsx:73 y 89 | — |
| 85 | Bajar mis datos | [v](https://mobbin.com/flows/b8e35527-1600-4bfc-939b-92d12c946ec0) | no visto | TENEMOS | privacidad/datos/Datos.tsx:23 | — |
| 86 | Borrar la cuenta | [v](https://mobbin.com/flows/c5047871-7dd1-48a9-847c-fcbc189f864a) | no visto | TENEMOS | A/cuenta/ajustes/Ajustes.tsx:50; ajustes/borrar | — |
| 87 | Idioma y letra grande; accesibilidad | no visto | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) («Accessibility») | TENEMOS | Ajustes.tsx:28; A/accesibilidad/page.tsx | — |
| 88 | Modo oscuro | [v](https://mobbin.com/flows/0a8af389-75ef-4cb5-a7a3-f054843141fc) | no visto | FALTA | grep sin resultado | Gusto, no proceso |
| 89 | Órdenes por voz del teléfono (atajos) | no visto | [v](https://mobbin.com/flows/fc0ae994-a0eb-4f9e-aa28-376fda4ba4f2) | FALTA | solo hay voz en Buscar | No vale la pena al abrir |
| 90 | Invitar amigos | [v](https://mobbin.com/flows/7b6c2a87-8890-4d65-9cb3-62def823b547) | [v](https://mobbin.com/flows/d425b91f-2b01-4b0f-82e9-bdf3ab7a391d) | TENEMOS | A/cuenta/invitar/Invitar.tsx:11 (sin premio en dinero) | — |
| 91 | Centro de ayuda y chat de soporte | rec §4 | rec §4 | TENEMOS | A/ayuda/page.tsx; A/soporte/page.tsx; MD | — |
| 92 | Asistente que recomienda qué pedir | [v](https://mobbin.com/flows/fbac2ed1-3926-4f1e-ab28-a8d8b6156fa4) | no visto | A MEDIAS | `L/compa/contexto-negocio.ts:26`; `L/compa/modelo-reglas.ts:392` | Contesta del menú y precios de un negocio; no recomienda qué pedir |
| 93 | Anuncios y «patrocinado» en resultados y seguimiento | [v](https://mobbin.com/flows/b163f1cc-6645-4e02-abb8-5147532568bb) | [v](https://mobbin.com/flows/e7ab42f1-5356-49cd-b5d4-2c31b181fdd9) | NO | ideas-grandes-apps-comida.md (no en el pedido); destacados en listas: A/c/[slug]/Patrocinados.tsx | — |
| 94 | Devoluciones de paquetes y mensajería | [v](https://mobbin.com/flows/0a228007-d372-46ea-97a0-3207901fd027) | [v](https://mobbin.com/flows/ad349f75-e05b-4f40-a485-ee2f7dbfb23f) | NO | Envíos y Mandao, segunda etapa (BN) | — |
| 115 | Avisar que soy sordo u oigo poco, y cómo prefiero que me contacten | no visto | [v](https://mobbin.com/flows/d6f1eea2-4e05-4035-b955-520bedd7bfce) | FALTA | no encontrado | Marca en el perfil que el repartidor ve («escribir, no llamar») |
| 116 | Verificar mi identidad (documento y selfie) | no visto | [v](https://mobbin.com/flows/b2bd276b-05e2-42e2-b2da-177f99f01211) | FALTA | no encontrado (solo cobros del negocio) | Poco valor al abrir; dato muy sensible |
| 118 | Vincular programas de socios (millas, puntos de hotel) | no visto | [v](https://mobbin.com/flows/b806abf5-1630-4f40-ab0a-15374a060ff5) | FALTA | no encontrado | No vale la pena |

## 9. Segunda pasada (recorridos completos)

| nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 95 | Traducir el chat del pedido | [v](https://mobbin.com/flows/c9ad32f1-4857-4a09-8713-848d825ce0c2) | [v](https://mobbin.com/flows/239058da-98ef-40a5-819d-578e0c4b0386) | A MEDIAS | `A/cuenta/mensajes/[negocio]/Chat.tsx:11` | Con el negocio sí; con el repartidor no (`A/pedido/[num]/limpio/Contacto.tsx`) |
| 96 | Cambiar la forma de pago con el pedido en curso | no visto | [v](https://mobbin.com/flows/5e1230df-8b95-4cc1-a3e9-790553e3f78c) | FALTA | no encontré en `A/pedido/` | Botón «Cambiar» en el seguimiento |
| 97 | El restaurante no contesta: vence sin cobro y se ofrecen otros | no visto | no visto | A MEDIAS | `A/pedido/[num]/Pedido.tsx:128-131` | Vence y lo dice; no encontré que ofrezca parecidos (c3) |
| 98 | El negocio cancela o no puede: motivo y devolución | [v](https://mobbin.com/flows/de8f229b-d888-4e62-b69e-851a727e96bd) | no visto | TENEMOS | `A/pedido/[num]/Pedido.tsx:131`; `L/encargo-no-entregado.ts` (cabecera) | Sin crédito extra ni «rehacer gratis» |
| 99 | Ver quién lleva (foto, vehículo, nota) | no visto | [v](https://mobbin.com/flows/024a8be5-6db3-4cbe-8cc7-3a2c458943c9) | A MEDIAS | `A/pedido/[num]/limpio/Vista.tsx:68` | Sale el nombre; foto, vehículo y nota no los comprobé |
| 100 | Votar «útil» una reseña | [v](https://mobbin.com/flows/c90c69ed-c322-4c9e-8a17-ad79c5cd8156) | no visto | TENEMOS | `A/n/[id]/Resenas.tsx:156` | — |
| 101 | Búsquedas recientes | no visto | [v](https://mobbin.com/flows/52ac7424-2f24-40d0-94df-6413f17bd420) | TENEMOS | `A/buscar/usar-recientes.ts:1-7` | Solo en ese navegador |
| 102 | Foto de perfil | no visto | [v](https://mobbin.com/flows/3445de80-4afe-475a-9bbd-fe2306fa2427) | TENEMOS | `A/cuenta/perfil/Perfil.tsx:2-8` | — |
| 103 | Pedido que se repite cada semana | no visto | [v](https://mobbin.com/flows/4750a3f5-0b48-417c-8407-08009a6e08f7) | FALTA | no encontré en comida (solo envíos: `L/mandao-cliente.ts:633`) | Programar la repetición |
| 104 | Escanear la tarjeta con la cámara | [v](https://mobbin.com/flows/96528251-83b6-4bde-bb23-60979a0ef309) | [v](https://mobbin.com/flows/7bc7d160-4e93-4fa2-96b5-9bd3e11022cf) | FALTA | no encontré | Botón al agregar tarjeta |
| 105 | Elegir gustos al registrarse | no visto | [v](https://mobbin.com/flows/17cfa5e9-dfe8-496d-a4b8-ef92fb9e6636) | FALTA | no encontré | Cocinas favoritas |
| 106 | Calorías por plato | no visto | [v](https://mobbin.com/flows/177464d4-adc2-418b-bcec-4eca4abfe36e) | FALTA | no encontré | Dato del menú (cadenas grandes) |
| 107 | Videos de comida para descubrir | [v](https://mobbin.com/flows/f3f2317c-8f0c-4273-8a4e-386b20d67d6f) | [v](https://mobbin.com/flows/13e30fe4-54bb-4e49-97b9-5b9bd4f2db13) | A MEDIAS | `A/c/[slug]/Patrocinados.tsx:4-5` | Video en tarjetas patrocinadas; no hay un recorrido de videos |
| 108 | Verificación en 2 pasos (app de códigos) | no visto | [v](https://mobbin.com/flows/5629459c-6cdd-40b8-8501-016aeeccc6b8) | FALTA | solo equipo: `L/equipo/dos-pasos.ts`; cliente: llave (nº 2) | Para el cliente |
| 109 | Cambiar entre varias cuentas en el mismo teléfono | [v](https://mobbin.com/flows/fb9b6773-3dc3-4c73-9e59-d9777fe953e5) | [v](https://mobbin.com/flows/e44e71e2-4985-4be7-a4a9-2510bdd24fde) | FALTA | no encontré | Poco valor |
| 110 | Pedir «lo de siempre» por mensaje de texto | visto en su inicio | no visto | FALTA | no encontré | Poco valor |

**Para Mercados y Tiendas** (aparte, no cuentan arriba): lista de compras y «agregar todo» (Uber; no encontré) · pasillos (tenemos: `A/n/[id]/limpio/PestMercado.tsx:2`) · ficha con ingredientes (no encontré) · elegir madurez (DoorDash; no encontré) · pedir un producto que no está (DoorDash; no encontré) · «se compran juntos» y parecidos (no encontré) · enlazar la cuenta de puntos de la tienda (Uber; no encontré) · cambiar si se acabó (`A/n/[id]/mercado/PedidoMercado.tsx:204`) · armar el carrito con un asistente (ambas; no comprobado).

## FALTA y A MEDIAS, por orden de valor para abrir

| Orden | nº | Qué | Tamaño | Toca |
|---|---|---|---|---|
| 1 | 72 | «Nadie abre»: encender las llamadas (bloquea abrir, LAUNCH 2581) | medio | dinero, datos personales |
| 2 | 21, 66 | Qué hacer si se acaba un plato, y aceptar el cambio | grande | dinero |
| 3 | 79 | Repetir en un toque (motor listo) | chico | — |
| 4 | 9 | Código del portón y aviso de apartamento | chico | datos personales |
| 5 | 64 | Cambiar instrucciones o dirección ya enviado | medio | dinero, permisos, datos personales |
| 6 | 63 | Compartir el seguimiento también con el repartidor del negocio | medio | datos personales, permisos |
| 7 | 55 | Segundos para arrepentirse antes de enviar | chico | dinero |
| 8 | 48 | Ofertas y cupones que puedo usar, a la vista en Comida | chico | dinero |
| 9 | 11 | «Pedidos anteriores» y «vistos hace poco» en Comida | chico | datos personales |
| 10 | 15 | Mapa de recoger cerca | medio | datos personales (ubicación) |
| 11 | 32 | Foto de la puerta en la instrucción | medio | datos personales |
| 12 | 92 | El Compa recomienda qué pedir | grande | datos personales |
| 13 | 30, 34, 53, 54, 81, 88, 89 | Prioritario, adorno de regalo, trabajo, familia, listas, oscuro, voz | medio a grande | dinero o permisos según el caso |
| 14 | 5 | Recuperar la cuenta con el correo | medio | permisos, datos personales |
| 15 | 96, 97, 95, 99 | Cambiar tarjeta en curso; ofrecer otros si no contestan; traducir chat del repartidor; ficha del repartidor | chico a medio | dinero (96), datos personales |
| 16 | 103 a 110 | Repetir por semana, escanear tarjeta, gustos, calorías, videos, 2 pasos, cuentas, texto | chico a medio | según el caso |
| 17 | 112 | Acompañantes «se piden juntos» | medio | — |
| 18 | 117 | Subir la propina con el pedido en curso | medio | dinero |
| 19 | 111 | Calificar cada plato | medio | datos personales |
| 20 | 114, 115 | Qué ve el repartidor de mí; «escribir, no llamar» por sordera | chico | datos personales (115: sensible) |

**Ya en plan, falta pantalla o encender** (no son huecos nuevos, pero sin ellos no hay paridad): 22, 29, 33, 37, 38, 41, 46, 52, 58, 68, 71, 74, 77. Orden sugerido: 41, 46, 29, 74, 33, 71, 68, 77.

## Decidido no (o después)

- 3 Apple o Google para entrar: el acceso es teléfono, llaves y correo (E). · 6 publicidad por avisos.
- 25, 35, 36, 65, 50: carritos entre aparatos, grupo, dos tiendas en un viaje, cambiar antes de cocinar, membresía (comida-completa.md §2).
- 42 PayPal, Venmo (BT: si los piden). · 49 crédito o tarjetas de regalo (DA-22 e ideas de comida). · 93 anuncios dentro del pedido. · 94 envíos, segunda etapa (BN).
- Si alguno se quiere reabrir por NI («que no falte uno solo»), se le enseña al fundador junto, con recomendación.

## Lo que no se pudo comprobar

- Ninguna pantalla nuestra se abrió en navegador; TENEMOS = código leído en el punto citado.
- Cancelar un pedido de comida en DoorDash o Uber Eats, y su calificación del repartidor en Uber: no vistos en Mobbin.
- Familia, adolescentes, accesibilidad y trabajo en DoorDash: el buscador no devolvió ayuda útil.
- Súper y tiendas: solo se miró la sustitución; su inventario va con Mercados y Tiendas.

## Recorridos vistos en Mobbin (segunda pasada)
- DoorDash: 157 recorridos distintos de la versión actual, hasta la página 16 (de 10 en 10): agotada. En la 16 empieza una versión vieja, que no recorrí.
- Uber Eats: 150 recorridos distintos en las páginas 1 a 15 (de 10 en 10), versión actual **agotada**; al final de la 15 ya salen algunos de la versión vieja, y la 16 es toda vieja (10 más), donde paré.
