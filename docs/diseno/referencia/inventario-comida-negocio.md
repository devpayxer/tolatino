# Inventario: panel del negocio en DoorDash y Uber Eats, contra el nuestro

1 ene 2027. Fuentes: ayuda oficial **por resumen del buscador** (las páginas no se abren desde aquí: dominio fuera de la red). Algunas son de otros países: los plazos se confirman en la de EE. UU.
Mobbin no trae los paneles de DoorDash ni Uber Eats (solo las apps de clientes); se miró Square (pedidos en línea, impresión, tope de pedidos). Rutas desde `apps/web/`.
«No encontré» no quiere decir que no exista. «TENEMOS» = está en el código; no se recorrió en pantalla. «EN PLAN» = dibujado o en plan, sin construir.

## 1. Alta y configuración

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 1 | Registrar el negocio (datos, dirección, menú inicial) | [sí][d-alta] | [sí][u-alta] | TENEMOS | `app/(app)/publica/Publica.tsx:1-6`, `lib/onb/datos.ts:150-168` | El plan anotaba que el menú del alta nace vacío (S1, C-2): no comprobé si sigue |
| 2 | Sugeridos y permisos por especialidad de cocina | no hallado | no hallado | EN PLAN | comida-completa C-2 | Alta por especialidad |
| 3 | Verificar identidad del negocio y documentos | [EIN, dueño][d-alta] | [licencia][u-alta] | TENEMOS | `app/panel/acciones.ts:312` (sello), `:352` (licencias) | Super Admin: Catálogo de permisos y colas |
| 4 | Conectar el banco | [sí][d-banco] | [sí][u-pagos] | A MEDIAS | `app/panel/acciones-cobros.ts:35`, `Cobros.tsx:145-160` | Flujo hecho; falta la cuenta real de Stripe (regla 3 y BJ) |
| 5 | Horario semanal | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `app/panel/acciones.ts:158` | – |
| 6 | Feriados, vacaciones y horas especiales | [sí][d-menu] | [sí][u-feriado] | TENEMOS | `app/panel/Panel.tsx:1037`; `acciones.ts:208,225` | – |
| 7 | Revisar la tienda antes de publicar y salir en vivo | [sí][d-alta] | [sí][u-alta] | A MEDIAS | `Pedidos.tsx:685` («así lo ve el cliente») | No encontré una lista única «te falta para vender» ni un pedido de prueba |
| 8 | Tableta propia de pedidos | [sí][d-tablet] | [sí][u-pantalla] | DECIDIDO NO/DESPUÉS | regla 3; app Negocios | Se usa el teléfono o tableta del negocio |

## 2. Menú

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 9 | Crear y editar platos, secciones y orden | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `app/panel/acciones-menu.ts:96,377` | – |
| 10 | Modificadores (grupos obligatorios, máximo) | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `acciones-menu.ts:439,494` | Opción dentro de opción: ver fila siguiente |
| 11 | Combos, opciones en dos pasos, libras | no hallado | [combos][u-tienda] | A MEDIAS | `lib/combos.ts` (plan parte-4: cobro frenado / motor apagado) | Conectar pantalla de cobro y encender |
| 12 | Fotos de platos | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `acciones-menu.ts:96`; revisión automática (AJ) | – |
| 13 | Leer la carta desde una foto | [asistente de menú][d-menu] | no hallado | A MEDIAS | `Menu.tsx:331`, `acciones-carta.ts:21`, `lib/carta-foto.ts` | No comprobé que lea de verdad con el modelo real |
| 14 | Cambios en lote y duplicar | [sí][d-menu] | no hallado | TENEMOS | `acciones-menu.ts:292,325` | – |
| 15 | Horario por menú o sección | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `acciones-menu.ts:377` (`avail`) | Varios menús completos: después (comida-completa §2) |
| 16 | Precios (confirmar cambios) | [sí][d-menu] | [sí][u-tienda] | TENEMOS | `acciones-menu.ts:96` (`confirmado`) | – |
| 17 | Impuesto por plato y por estado | no hallado | [ajustes fiscales][u-pagos] | A MEDIAS | `Menu.tsx:403` | Envío/servicio/propina, fuente única e informe: C-5 (BLOQUEA abrir) |
| 18 | Alérgenos y dieta | no hallado | no hallado | TENEMOS | `Menu.tsx:476` (`dietaBloques`), `AlergiaPanel.tsx` | Super Admin: fuera de alcance aquí |
| 19 | Marcar alcohol y quién lo puede vender | [etiqueta][d-menu] | [por zona][u-alcohol] | A MEDIAS | `app/panel/AlcoholPanel.tsx`, BQ/CA | Apagado hasta el abogado (C-13) |
| 20 | Destacar platos populares | [sí][d-menu] | no hallado | TENEMOS | `Menu.tsx:482` (fijar en Populares) | – |

## 3. Pedidos en vivo

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 21 | Pantalla se actualiza sola y suena | [suena][d-tablet] | [alerta][u-pedidos] | A MEDIAS | `app/panel/EnVivo.tsx:1-6,231` | Nace apagado (`panel.en_vivo`): encender (LAUNCH, condición para abrir) |
| 22 | Aviso al teléfono y avisos por tipo | [sí][d-app] | no hallado | TENEMOS | `acciones.ts:184`, `Panel.tsx:147` | – |
| 23 | Llamada automática si nadie contesta | [soporte llama][d-cancel] | no hallado | EN PLAN | comida-completa §4 y C-4a; no la encontré en el código | Hoy solo el equipo ve «sin contestar» (`admin/Transacciones.tsx:219`) |
| 24 | Aceptar / rechazar con motivo | [aceptar][d-pedidos] | [sí][u-pedidos] | TENEMOS | `Pedidos.tsx:83,106` | – |
| 25 | Aceptar solo (automático) | [sí][d-pedidos] | no hallado | TENEMOS | `acciones-pedidos.ts:200` (`auto`) | – |
| 26 | Pedido grande: lo decide una persona | no hallado | no hallado | TENEMOS | `Entrega.tsx:73` | – |
| 27 | Tiempo de preparación base | [sí][d-pedidos] | [sí][u-pedidos] | TENEMOS | `Pedidos.tsx:668` | – |
| 28 | Minutos por pedido / avisar retraso | [POS o tableta][d-pedidos] | [+5 a 30][u-delay] | TENEMOS | `Cocina.tsx:43`, `acciones-pedidos.ts:69` | – |
| 29 | Modo ocupado | [sí][d-estado] | [Busy Mode][u-pedidos] | TENEMOS | `acciones-menu.ts:528` (`busy`), `Pedidos.tsx:666` | – |
| 30 | Pausar pedidos por un rato | [sí][d-estado] | [sí][u-pedidos] | TENEMOS | `acciones-menu.ts:528` (`pause`), `Pedidos.tsx:152` | – |
| 31 | Cerrar por hoy y decidir los pedidos vivos | [sí][d-estado] | no hallado | TENEMOS | `acciones.ts:46`, `acciones-cierre.ts:52`, `Cocina.tsx` | – |
| 32 | Pausa automática si no contesta o la tableta cae | [5 min sin señal][d-tablet] | [pedidos sin aceptar][u-autopausa] | FALTA | no lo encontré en `lib` ni migraciones | Pausar solo tras varios vencidos o sin panel abierto, y avisar |
| 33 | Aviso de «sin conexión» en la pantalla | [guía][d-tablet] | [sí][u-pantalla] | TENEMOS | `EnVivo.tsx:84-121` (dice y refresca cada 15 s) | Va con el interruptor en vivo |
| 34 | Pedidos programados / para otro día | [sí][d-pedidos] | [sí][u-sched] | TENEMOS | `Apertura.tsx:1-8`, `acciones-apertura.ts:14` | – |
| 35 | Tope de pedidos por cada 15 minutos | no hallado | no hallado | A MEDIAS | `acciones-comida.ts:47`; parte-4 T1 | Motor sin pantalla |
| 36 | Ticket impreso e impresión automática | no hallado | [sí][u-print] | EN PLAN | parte-4 pantalla 6; no hay `window.print` en `app/panel` | Pantalla del ticket; probar impresora |
| 37 | Cocina por estación y pantalla final | [vía POS][d-pedidos] | no hallado | A MEDIAS | `acciones-comida.ts:53-69` | Motor sin pantalla (crear estaciones, marcar hecho) |
| 38 | Petición de alergia en el pedido | no hallado | [nota][u-pedidos] | TENEMOS | `Pedidos.tsx:312-318` | – |

## 4. Entrega y recogida

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 39 | Marcar listo | [sí][d-pedidos] | [Ready][u-pedidos] | TENEMOS | `Pedidos.tsx:83`, `acciones-pedidos.ts:40` | – |
| 40 | Entregar al repartidor con código | [recoge por fila][d-pedidos] | [sí][u-pedidos] | TENEMOS | `Pedidos.tsx:452` | – |
| 41 | Entregar al cliente que recoge (código) | [tipo Pickup][d-tablet] | no hallado | TENEMOS | `Pedidos.tsx:92`, `PedidoTarde.tsx:35-42` (no recogido) | – |
| 42 | «Ya llegué» del cliente al recoger | no hallado | no hallado | EN PLAN | comida-completa C-7a; no lo encontré | Botón del cliente y aviso en cocina |
| 43 | Reparto propio: zona, costo, mínimo, gratis desde | [self-delivery][d-precio] | [radio y zonas][u-radio] | TENEMOS | `Entrega.tsx:58-66` | – |
| 44 | Precio por distancia o varias zonas | no hallado | [tramos][u-radio] | A MEDIAS | `acciones-comida.ts:27`; parte-4 Z1 | Motor sin pantalla |
| 45 | Zonas dibujadas o por código postal | no hallado | [KML, ZIP][u-radio] | FALTA | no lo encontré | Baja prioridad: círculo y tramos bastan |
| 46 | Repartidores propios y cuadrar efectivo | no hallado | [tu personal][u-radio] | TENEMOS | `Entrega.tsx:147-174` | – |
| 47 | Repartidor de la plataforma como respaldo | [red Dashers][d-precio] | [cambiar pedido][u-staff] | A MEDIAS | `acciones-drive.ts:28`, `Entrega.tsx:187-215` | DoorDash Drive apagado, con pendientes 9dd en LAUNCH |
| 48 | Seguimiento y prueba de entrega | [sí][d-pedidos] | no hallado | TENEMOS | `acciones-pedidos.ts:163`, `Pedidos.tsx:458-464` | – |
| 49 | Nadie abre: reloj, llamadas, foto | no hallado | [reloj][u-pedidos] | A MEDIAS | `lib/nadie-abre.ts` (reloj, 2 llamadas, foto, cierre) | Encender las llamadas (Telnyx; BLOQUEA abrir) |

## 5. Problemas y dinero

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 50 | Plato agotado (hoy o hasta activarlo) | [horas/día][d-agot] | [en pedido vivo][u-print] | TENEMOS | `Menu.tsx:174-177`, `acciones-menu.ts:232` | – |
| 51 | Agotar una opción | [sí][d-menu] | no hallado | TENEMOS | `acciones-menu.ts:494` | – |
| 52 | Sustituir o quitar un plato ya aceptado | no hallado | [cambiar pedido][u-sust] | A MEDIAS | `acciones-pedidos.ts:78` solo para alergia | Proponer cambio por «se me acabó», con devolución parcial |
| 53 | Cancelar un pedido aceptado | [tableta][d-cancel] | [con motivo][u-print] | TENEMOS | `acciones-pedidos.ts:90` (BX) | Super Admin: Transacciones |
| 54 | Aviso de tasa de cancelaciones | [<1,1 %][d-cal] | no hallado | TENEMOS | `Pedidos.tsx:156-161` (BZ) | Super Admin: lo revisa |
| 55 | Marcar «no se pudo entregar» | no hallado | no hallado | TENEMOS | `acciones-pedidos.ts:145` | – |
| 56 | Contestar un reclamo del cliente | no hallado | [reembolsos][u-err] | TENEMOS | `acciones-pedidos.ts:268,278`, `Pedidos.tsx:250` | – |
| 57 | Devolver dinero (parte o todo) | no hallado | no hallado | TENEMOS | `Pedidos.tsx:474-490`, `acciones-pedidos.ts:291` | Super Admin: firmas y transacciones |
| 58 | Devolución al momento por falta o error | [cargo por error][d-disp] | [ajuste][u-err] | EN PLAN | comida-completa C-3, decisión 2 de EA | Hoy el cliente espera respuesta |
| 59 | Disputar un cargo de error (14 o 30 días) | [14 días][d-disp] | [30 días][u-err] | EN PLAN | EA 2: 14 días para reclamar | No hay devolución automática que disputar todavía |
| 60 | Disputa del banco (contracargo) | no hallado | [con pruebas][u-err] | A MEDIAS | `Cobros.tsx:141` (la responde To'Latino) | C-5b: la paga el negocio, aviso y pruebas (BLOQUEA abrir) |
| 61 | Reseñas: responder, editar, pedir revisión | [sí][d-resena] | [7 días][u-resena] | TENEMOS | `ResenasPanel.tsx:66-90`, `acciones-resenas.ts:24-43` | Responder es de Pro |
| 62 | Oferta de arreglo o respuesta automática a reseñas | no hallado | [código y auto][u-resena] | A MEDIAS | `ResenasPanel.tsx:70` (propuesta para arreglarlo) | Sin código de descuento ni respuestas automáticas |

## 6. Crecer

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 63 | Descuentos propios (2x1, % , envío gratis) | [promociones][d-crecer] | [ofertas][u-ofertas] | A MEDIAS | cupones por monedas (`acciones-cupones.ts:25`); «gratis desde» (`Entrega.tsx:63`) | No encontré 2x1 ni % con tope de gasto en Comida |
| 64 | Anuncios pagados dentro de la app | [Sponsored][d-crecer] | [presupuesto][u-ofertas] | A MEDIAS | `app/panel/Patrocinio.tsx:1-8` | Solo puesto por semana/mes en categoría; no en menú ni por clic |
| 65 | Rendimiento de anuncios y promos | [sí][d-crecer] | [sí][u-ofertas] | A MEDIAS | `Patrocinio.tsx` (vistas, entraron, pedidos) | Cupones sin informe |
| 66 | Lista de clientes y detalle | [sí][d-crecer] | [sí][u-leal] | TENEMOS | `Pedidos.tsx:579-605` | – |
| 67 | Cuánto y cada cuánto pide; notas | no hallado | no hallado | A MEDIAS | `acciones-comida.ts:83`, `lib/clientes-comida.ts` | Motor sin pantalla |
| 68 | Fidelidad (puntos o premios) | [sí][d-crecer] | [Uber One][u-leal] | FALTA | no encontré fidelidad propia del negocio | La «membresía» de comida-completa §2 (después) es otra cosa: decidir |
| 69 | Escribir o avisar a clientes (correo, texto) | [sí][d-crecer] | no hallado | A MEDIAS | `NovedadesPanel.tsx`, `MensajesPanel.tsx` (no abiertos) | No comprobé alcance; campañas a clientes pasados: no las encontré |
| 70 | Pedir directo desde su web o redes, y QR | [Commerce Platform][d-comm] | [Webshop][u-web] | A MEDIAS | `lib/crecimiento/volante.ts` (volante QR), ficha propia | Falta botón/enlace «Pedir» para pegar en su web e Instagram |
| 71 | Pedir en la mesa con QR | no hallado | no hallado | A MEDIAS | `lib/mesa-qr-panel.ts`; parte-3 | Motor sin pantalla |
| 72 | Catering y pedidos grandes con propuesta | no hallado | no hallado | A MEDIAS | `lib/catering-panel.ts`; parte-3 | Motor sin pantalla; apagado |

## 7. Reportes y pagos

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 73 | Lo que te queda por pedido y la comisión | [sí][d-precio] | [sí][u-err] | TENEMOS | `Pedidos.tsx:365`, `Cobros.tsx:122-130` | – |
| 74 | Próximo pago y desglose semanal | [Financials][d-pago] | [semanal/diario][u-pagos] | TENEMOS | `Cobros.tsx:98-138` | Super Admin: Liquidaciones |
| 75 | Estados de cuenta e informes descargables | [mensual][d-pago] | [CSV][u-pagos] | A MEDIAS | `app/panel/[id]/exportar/Exportar.tsx`, `lib/datos/exportar.ts:249` | Solo el dueño y todo junto; falta estado mensual por fechas |
| 76 | Forma de impuestos anual (1099-K) | [sí][d-1099] | [perfil fiscal][u-pagos] | A MEDIAS | `app/repartidor/alta-bloques.ts:250` (solo dice del repartidor: lo da Stripe) | Confirmar con contador y enseñar dónde está |
| 77 | Informes de ventas por plato | [sí][d-cal] | [Insights][u-ofertas] | TENEMOS | `Menu.tsx:484` (últimos 30 días) | – |
| 78 | Ventas por hora, día y canal | [sí][d-cal] | [sí][u-ofertas] | A MEDIAS | `lib/cierre-dia.ts:10-16` (migración 1507) | Motor sin pantalla |
| 79 | Cierre del día | no hallado | no hallado | A MEDIAS | `lib/cierre-dia.ts:10-16`, `acciones-comida.ts:77` | Motor sin pantalla |
| 80 | Calidad: errores, espera, cancelaciones, caídas | [Operations Quality][d-cal] | [sí][u-err] | A MEDIAS | solo cancelaciones (`Pedidos.tsx:156`) | Falta panel de errores, minutos reales de cocina y caídas |

## 8. Equipo, sucursales, ayuda

| Nº | Proceso | DoorDash | Uber Eats | Estado | Prueba | Qué falta |
|---|---|---|---|---|---|---|
| 81 | Invitar personas y darles permisos | [roles][d-roles] | [roles][u-users] | TENEMOS | `acciones-equipo.ts:67,189`, `lib/equipo-permisos.ts` | Devolver hasta un tope sin ser dueño: C-3 |
| 82 | Cambiar de sucursal con un mismo usuario | [sí][d-multi] | [Stores][u-users] | TENEMOS | `Panel.tsx:368-374` | – |
| 83 | Gestionar varias sucursales a la vez (menú, horario, informes) | [por grupo][d-roles] | [por local][u-ofertas] | FALTA | no lo encontré | Copiar menú entre locales y ver juntos |
| 84 | Ayuda y soporte del negocio | [sí][d-tablet] | [sí][u-pedidos] | TENEMOS | `CompaPanel.tsx:24` → `/soporte?negocio=` | Super Admin: Soporte; El Compa |
| 85 | Camión: dónde está hoy | no hallado | no hallado | TENEMOS | `app/panel/Camion.tsx:1-5` | Comparado con el plan C-9; apagado |
| 86 | Comida por semana y venta con fecha | no hallado | no hallado | TENEMOS | `app/panel/Semana.tsx:1-5`, `Fogon.tsx:1-5`, `Encargos.tsx:1-6` | Más que las grandes; solo vi la cabecera |

## FALTA y A MEDIAS, por orden de valor para abrir

| # | Qué | Tamaño | Toca | Nota |
|---|---|---|---|---|
| 1 | Encender el panel en vivo en producción (sin eso el pedido no suena) | chico | no | LAUNCH 9b |
| 2 | Entrega que sale mal: nadie abre, devolución al momento con foto y reclamo del negocio (C-3) | grande | dinero y datos | BLOQUEA abrir |
| 3 | Impuesto que falta y quién lo entrega (C-5) | medio | dinero | BLOQUEA; contador |
| 4 | Disputa del banco: la paga el negocio, con aviso y pruebas (C-5b) | medio | dinero | BLOQUEA abrir |
| 5 | Ticket impreso e impresión en la cocina | chico | no | – |
| 6 | Sustituir o quitar un plato aceptado («se me acabó») | medio | dinero | – |
| 7 | Pausa automática si no contestan o el panel está cerrado, y llamada al negocio | medio | no (llamada: consentimiento) | – |
| 8 | Pantallas de los motores ya hechos: cierre del día, informes por hora, tope por franja, tramos de envío, estaciones, notas de cliente | grande | dinero y datos | – |
| 9 | Estado de cuenta mensual descargable y forma de impuestos | medio | dinero y datos | – |
| 10 | Descuentos propios del negocio (%, 2x1, envío gratis con tope) | grande | dinero | – |
| 11 | Fidelidad propia del negocio (premio al que repite) | medio | dinero | decidir |
| 12 | Botón o enlace «Pedir» para su web y redes | chico | no | – |
| 13 | Combos y libras cobrando; catering y QR de mesa con pantalla | grande | dinero | fuera de lo diario |
| 14 | Lista «te falta para vender» y pedido de prueba en el alta | chico | no | – |
| 15 | Calidad de la tienda (errores, minutos reales, caídas) y reseñas con código | medio | datos | – |
| 16 | Rendimiento de promos y anuncios; campañas a clientes pasados | medio | datos | – |
| 17 | Varias sucursales juntas y copiar menú | grande | permisos | – |
| 18 | «Ya llegué» y zonas dibujadas | chico | datos | – |

## Decidido no, o después

- Tableta propia entregada por la plataforma: no; se usa el aparato del negocio (regla 3).
- Conectar con la caja del restaurante (Toast, Square, Clover): no antes de abrir (EA 8).
- Varios menús completos, plano del salón, dos pedidos en un viaje, pedido en grupo, membresía: después (comida-completa §2).
- Uber Direct como segundo respaldo: en lista, después de DoorDash (BR). DoorDash Drive: BN.
- Repartidor independiente de To'Latino y Mandao: segunda etapa (BN).

[d-alta]: https://help.doordash.com/en-us/merchants/article/sign-up-for-doordash
[d-banco]: https://help.doordash.com/en-au/merchants/article/bank-account
[d-menu]: https://help.doordash.com/en-us/merchants/article/add-menu-items
[d-tablet]: https://help.doordash.com/en-us/merchants/article/how-do-i-troubleshoot-my-tablet
[d-app]: https://help.doordash.com/en-us/merchants/article/business-manager-app
[d-cancel]: https://help.doordash.com/en-us/merchants/article/what-if-i-cannot-fulfill-an-order
[d-pedidos]: https://help.doordash.com/en-ca/merchants/article/fulfill-orders
[d-estado]: https://help.doordash.com/en-ca/merchants/article/what-is-my-store-status
[d-agot]: https://help.doordash.com/en-us/merchants/article/business-manager-app
[d-precio]: https://merchants.doordash.com/en-us/pricing
[d-disp]: https://help.doordash.com/en-us/merchants/article/what-are-order-error-adjustments
[d-cal]: https://help.doordash.com/en-us/merchants/article/merchant-portal-operations-quality
[d-resena]: https://merchants.doordash.com/en-ca/learning-center/navigation
[d-crecer]: https://merchants.doordash.com/en-us/products/commerce-platform
[d-comm]: https://about.doordash.com/en-us/news/introducing-the-doordash-commerce-platform-for-merchants
[d-pago]: https://merchants.doordash.com/en-au/learning-center/payout-and-monthly-statement
[d-1099]: https://help.doordash.com/es-us/merchants/article/1099-k-1099-nec-forms
[d-roles]: https://help.doordash.com/en-us/advertising/article/user-roles-and-permissions
[d-multi]: https://help.doordash.com/en-us/merchants/article/why-don-t-i-see-all-of-my-stores-on-the-portal
[u-alta]: https://merchants.ubereats.com/services/delivery-pickup
[u-pagos]: https://merchants.ubereats.com/pl/en/resources/learning-center/earnings-and-invoices
[u-tienda]: https://merchants.ubereats.com/us/en/academy/storefront/
[u-feriado]: https://www.uber.com/en-GB/blog/holiday-hours-setup-uem
[u-pantalla]: https://merchants.ubereats.com/no/en/resources/learning-center/equipment
[u-pedidos]: https://merchants.ubereats.com/ca/en/academy/orders/
[u-delay]: https://help.uber.com/h/64ca9a31-7dfd-45c1-91a2-f871a2d0d2b3
[u-autopausa]: https://www.uber.com/nz/en/blog/automatic-pausing-for-merchants
[u-sched]: https://merchants.ubereats.com/services/delivery-pickup
[u-print]: https://merchants.ubereats.com/au/en/academy/order-edits/
[u-sust]: https://developer.uber.com/docs/eats/guides/order-integration
[u-radio]: https://www.uber.com/gb/en/blog/manage-delivery-settings/
[u-staff]: https://merchants.ubereats.com/gb/en/resources/learning-center/delivery-staff
[u-alcohol]: https://support.itsacheckmate.com/hc/en-us/articles/38617249944347
[u-err]: https://merchants.ubereats.com/us/en/academy/order-errors/
[u-resena]: https://www.uber.com/en-GB/blog/your-guide-to-messenger-and-customer-reviews-via-uber-eats-manager
[u-ofertas]: https://merchants.ubereats.com/us/en/technology/grow-your-store/promotions/
[u-leal]: https://www.uber.com/us/en/blog/5-ways-to-build-customer-loyalty-delivery-and-pickup/
[u-web]: https://merchants.ubereats.com/nl/en/faq
[u-users]: https://tb-static.uber.com/prod/udam-assets/5f8c9934-5c4f-59f9-91a6-b547901af8c4.pdf
