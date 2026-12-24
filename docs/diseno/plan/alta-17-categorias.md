# El alta de las 17 categorías: qué se pregunta y a dónde llega

23 dic 2026. «Antes» sale de dar de alta por la pantalla un negocio de cada categoría con el código de `204bd03` y mirar su página (Auto se leyó en el
código). «Ahora» lo comprueba `pruebas/e2e/alta-respuestas.cjs`, que hace las 17 altas y mira base, página y cola. Los destinos salen de
`apps/web/lib/onb/destinos.ts`; una pregunta sin destino no pasa el guardián `altaConDestino`.

**En todas:** ninguna pregunta viene contestada (salvo la zona de Hogar, 10 millas, que decide su carril) y en «Lo que vendes» nada viene marcado ni con precio.
Antes, lo marcado no creaba ningún artículo (0 filas en 16 de 17); ahora cada cosa marcada es un artículo de su panel, y sin precio queda oculta.
En Auto (y en cada categoría cuando se encienda su catálogo) los servicios sugeridos sí vienen marcados: nacen ocultos y sin precio, así que no se publican.

## NEG-AUTO · Auto

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Cómo trabajas? | `businesses.operation` | Dirección o zona | Tu página › Dirección | Zona | Negocio 360 › Operación | Ya llegaba |
| ¿Cuántas bahías tienes? | `trade_settings.bays` | — | Tu herramienta | — | Negocio 360 › Operación | Ya llegaba, pero venía contestada con 2 |
| LO QUE TIENES | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | Filtros | Negocio 360 › Operación | Ya llegaba |

Lo que vendes: Ya creaba servicios reales → igual.

## NEG-BELL · Belleza

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Cómo trabajan en {w}? | `businesses.svc_model` | Equipo | Equipo | — | Negocio 360 › Operación | Ya llegaba |
| ¿CÓMO LLEGAN TUS CLIENTES? | `businesses.filter_values` | Horario › Lo que tiene | Tu página › Características | Filtro Sin cita o Con cita | Negocio 360 › Operación | Solo como etiqueta, y venía contestada |

Ya no se pregunta: ¿Cuántas sillas?

## NEG-FOOD · Comida

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ELIGE UNA O VARIAS | `delivery_settings.pickup` | Hoy: cómo te compran | Entrega y pickup | Filtros Pickup, Delivery y Catering | Negocio 360 › Operación | Venía marcada |
| Aceptar reservaciones | `businesses.modules_on` | Reservar mesa | Reservaciones | Filtro Reservas | Negocio 360 › Operación | Ya llegaba |
| Te pagan en efectivo al entregar | `delivery_settings.pay_cash_delivery` | Al ordenar: efectivo al entregar | Entrega y pickup | — | Negocio 360 › Operación | No se preguntaba: el delivery no recibía pedidos |
| Costo del delivery | `delivery_settings.fee_cents` | Hoy: costo del delivery | Entrega y pickup | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

Ya no se pregunta: ¿Cuántas mesas?

## NEG-HOGAR · Hogar

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| MILLAS DESDE HAZLETON | `businesses.service_radius_mi` | Zona que cubre | Tu herramienta | Distancia | Negocio 360 › Operación | Ya llegaba |
| Emergencias 24 horas | `trade_settings.h24` | Emergencias 24 horas | Tu herramienta | Filtro 24 horas | Negocio 360 › Operación | Solo como etiqueta: Emergencias 24 horas quedaba apagado |
| LO QUE TIENES | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Ya llegaba |

## NEG-NOCHE · Noche

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| Cover en la puerta | `noche_settings.cover_cents` | Cover | Esta noche | Filtros Con cover o Sin cover | Negocio 360 › Operación | Dijo $10 y la página decía «Sin publicar» |
| EDAD MÍNIMA | `noche_settings.min_age` | Edad | Esta noche | Filtros 18+ y 21+ | Negocio 360 › Operación | Dijo 18+ y la página decía 21+ |
| Lista de invitados | `noche_settings.list_on` | Lista de invitados | Esta noche | Filtro Lista | Negocio 360 › Operación | La lista no se encendía |
| Reservas mesas o VIP | `businesses.modules_on` | Reservar mesa | Reservaciones | — | Negocio 360 › Operación | Preguntaba el número de mesas, que no iba a ningún lado |
| LO QUE HAY | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Ya llegaba |

## NEG-MERC · Mercados

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ADEMÁS DE LA TIENDA | `delivery_settings.pickup` | Hoy: pickup y entrega | Tu herramienta | Filtros Pickup y Envío | Negocio 360 › Operación | Venía marcada |
| Te pagan en efectivo al entregar | `delivery_settings.pay_cash_delivery` | Al ordenar: efectivo al entregar | Entrega y pickup | — | Negocio 360 › Operación | No se preguntaba: la entrega no recibía pedidos |
| Costo de la entrega | `delivery_settings.fee_cents` | Hoy: envío | Tu herramienta | — | Negocio 360 › Operación | Dijo $4 y la página decía $3.99 |
| Pedido mínimo | `delivery_settings.min_order_cents` | Al ordenar: pedido mínimo | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Aceptas EBT / SNAP | `retail_settings.ebt` | Hoy: pago | Tu herramienta | Filtro EBT | Negocio 360 › Operación | Venía contestada; solo filtro |
| Vendes por libra | `retail_settings.weighs_front` | ¿Lo pesan delante de ti? | Tu herramienta | Tarjeta del negocio | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

## NEG-FIESTA · Fiestas

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Cómo apartan una fecha contigo? | `businesses.category_attrs` | Lo que vende: renta, salón o servicio | Lo que vendes | — | Negocio 360 › Operación | Ya llegaba |
| Depósito para apartar la fecha | `fiesta_settings.deposit_cents` | Depósito para apartar | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| ¿HASTA DÓNDE LLEVAS? | `businesses.service_radius_mi` | Zona que cubre | Tu página › Dirección | Distancia | Negocio 360 › Operación | Ya llegaba |
| Montaje incluido | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Venía contestada |

## NEG-SALUD · Doctores

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| MARCA LOS QUE ACEPTAS | `health_settings.insurers` | Seguros que acepta | Tu herramienta | Filtro por seguro | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Consulta sin seguro | `health_settings.cash_cents` | Consulta sin seguro | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel; de fábrica $85 |
| Telemedicina | `health_settings.tele` | Por video | Tu herramienta | Filtro Telemedicina | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Atiendes niños | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Venía contestada |

## NEG-PRO · Profesionales

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| MARCA LAS TUYAS | `licenses.status` | ¿Puede hacerlo por ley? | Licencias | Sello, solo ya verificada | Colas › Licencias | Entraba en la cola, pero la página no decía que faltaba revisarla |
| Primera consulta gratis | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Venía contestada |
| Por video o teléfono | `businesses.amenities` | Horario › Lo que tiene | Tu página › Características | — | Negocio 360 › Operación | Venía contestada |

## NEG-TIENDA · Tiendas

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| Apartas 48 horas | `businesses.modules_on` | Apartar | Tu herramienta | Filtro Apartado | Negocio 360 › Operación | Venía contestada |
| Haces envíos | `delivery_settings.ship` | Envío | Tu herramienta | Filtro Envío | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Costo del envío | `delivery_settings.ship_fee_cents` | Costo del envío | Tu herramienta | — | Negocio 360 › Operación | No se preguntaba |
| DÍAS PARA DEVOLVER | `retail_settings.returns_days` | Cambios y devoluciones | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

Ya no se pregunta: Layaway (el plan se pone en el panel)

## NEG-TRANS · Transporte

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Qué haces? | `businesses.category_attrs` | Lo que ofrece | Lo que vendes | — | Negocio 360 › Operación | Ya llegaba |
| 24 horas | `businesses.filter_values` | Horario › Lo que tiene | Tu página › Características | Filtro 24 horas | Negocio 360 › Operación | Solo como etiqueta |
| Asiento de niño | `trans_settings.child_seat` | Asiento de niño | Tu herramienta | Filtro Asiento de niño | Negocio 360 › Operación | Solo como etiqueta |

Ya no se pregunta: ¿Cuántos asientos? (van en cada viaje)

## NEG-EDU · Cursos

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ELIGE UNA O VARIAS | `insc_settings.how_presencial` | Cómo | Tu herramienta | Filtros Presencial, En línea e Híbrido | Negocio 360 › Operación | Solo como etiqueta, y venía marcada |

Ya no se pregunta: Certificado y plan de pago (son de cada curso)

## NEG-NINOS · Niños

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Tienes licencia del estado? | `licenses.status` | ¿Tiene licencia? | Cupos y licencia | — | Colas › Licencias | Dijo que sí y la página decía «No tiene licencia del estado»; no entraba en la cola |
| EDADES | `insc_settings.age_min` | Edades | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Aceptas subsidio (CCIS) | `insc_settings.ccis` | Subsidio | Tu herramienta | Filtro Subsidio | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Comidas incluidas | `insc_settings.meals` | Comidas | Tu herramienta | Filtro Comidas | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

## NEG-DEPORTE · Deporte

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Cómo se inscriben? | `insc_settings.contract_m` | ¿Hay contrato? | Tu herramienta | Filtro Sin contrato | Negocio 360 › Operación | Dijo que hay contrato y la página decía «Sin contrato» |
| Cancelar antes de tiempo cuesta | `insc_settings.cancel_fee_cents` | ¿Hay contrato? | Tu herramienta | — | Negocio 360 › Operación | No se preguntaba |
| Cuota al mes | `items.price_cents` | Precio al mes | Lo que vendes | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Pase de un día | `items.price_cents` | Pase de un día | Lo que vendes | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Primera clase gratis | `items.svc_attrs` | Primera clase gratis | Tu herramienta | Filtro Primera gratis | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Cuidan a los niños | `insc_settings.childcare` | Cuidan a los niños | Tu herramienta | Filtro Guardería | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

## NEG-FE · Iglesias

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| MARCA TUS HORARIOS | `worship_times.start_min` | Próxima misa o culto | Horarios | Hoy en el barrio | Negocio 360 › Operación | Se perdían las misas: «Pregunta en la oficina» |
| AYUDA GRATIS QUE DAS | `fe_settings.help` | Ayuda gratis | Tu herramienta | Filtros de ayuda | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| IDIOMA DE TUS SERVICIOS | `fe_settings.bil` | Idioma | Tu herramienta | Filtros Bilingüe y En español | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

## NEG-INMUEBLE · Inmuebles

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ACEPTAS | `inm_settings.itin` | Requisitos | Tu herramienta | Filtros ITIN, Section 8 y Mascotas | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Licencia de agente de Pennsylvania | `licenses.status` | Licencia, ya verificada | Licencias | Sello, solo ya verificada | Colas › Licencias | Dijo que tiene y no quedaba licencia ni cola |

Ya no se pregunta: Tipo de negocio

Lo que vendes: Publicaba 5 propiedades inventadas → ahora no pide lista: se suben desde el panel.

## NEG-DEALER · Venta de autos

| Pregunta | Se guarda en | Página | Panel | Buscador | Super Admin | Antes |
|---|---|---|---|---|---|---|
| ¿Financias? | `dealer_settings.fin` | Con ITIN y financiamiento | Tu herramienta | Filtro ITIN | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Aceptas trade-in | `dealer_settings.trade` | Trade-in | Tu herramienta | Filtro Trade-in | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Das garantía | `dealer_settings.warranty_default` | Garantía | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |
| Cargo del dealer | `dealer_settings.doc_fee_cents` | ¿Cuánto pago en total? | Tu herramienta | — | Negocio 360 › Operación | Se quedaba en el alta: ni página ni panel |

Lo que vendes: Publicaba 4 carros inventados → ahora no pide lista: se suben desde el panel.
