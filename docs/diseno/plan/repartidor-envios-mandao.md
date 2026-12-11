# Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic) — plan del bloque 9w

> **Estado: PLAN, sin construir.** Nada de lo que sigue existe en el código todavía. Manda `docs/DECISIONES.md` AZ; este documento dice cómo se
> construye, en qué orden y cómo se comprueba. Fuente del diseño: canvas «To'Latino Repartidor» (`entrega/cambios.md`, estado DISEÑADO, 3 dic):
> **R-001**, la app del repartidor (`Repartidor-App.dc.html`, `Main.dc.html`), y **R-002**, Mandao conectado (`Mandao.dc.html`,
> `Mandao-App.dc.html`, `Envio-Link.dc.html`, `Tarifas-Admin.dc.html`). Reglas del fundador en R-002: **sin «Cómpramelo»; la distancia la limita
> el alcance del delivery (precio por milla); el cargo lo ajusta el admin.** El diseño se leyó como dato: lo que el prototipo simula y AZ no
> decide está marcado como duda (§10).
> Los precios de terceros de §7 son de lista y de memoria, **sin verificar hoy**: se confirman el día del paquete.

## 0. En una página

**Qué entra antes de abrir (AZ):**
1. **Repartidor independiente de To'Latino.** La misma app del Repartidor recibe de los negocios donde la persona es fija (le paga el negocio lo
   acordado) y de To'Latino como independiente (por entrega + por milla; las tarifas las programa el Super Admin). Puede ser las dos cosas y
   prende o apaga de quién recibe. La propina es 100 % suya.
2. **Envíos.** Cualquier negocio (también el que no hace delivery: sastre, zapatero, celulares, floristería, lavandería) manda algo a un cliente,
   lo recoge, o hace ida y vuelta.
3. **Mandao.** De persona a persona: mandar algo, que te traigan algo o de una persona a otra; con vuelta si hace falta y fijo cada semana.
   Paga quien lo pide.
4. **Llamar** con número oculto (Telnyx), solo con el pedido activo. Nadie ve el número del otro.
5. **Papeles del independiente:** licencia, seguro del carro y verificación de antecedentes (servicio pagado nuevo).
6. **Si nadie lo toma:** se avisa y se devuelve el dinero. Sin Uber Direct.
   > **BN (11 dic):** DoorDash Drive entra como respaldo del repartidor del negocio; el independiente, Envíos y Mandao pasan a la segunda etapa, apagados. Ver docs/diseno/plan/doordash-drive.md.

**Qué hay hoy:** solo el repartidor del negocio (`delivery_drivers.business_id` obligatorio; el negocio le paga fuera de la app), con oferta de
cuenta regresiva, códigos de recogida y del cliente, prueba de entrega con foto privada, mensajes fijos, ubicación en vivo, modo sin conexión,
sanciones y Super Admin › Repartidores (0035, 0144, 0177; `lib/repartidor*.ts`, `lib/ruta.ts`).

**Qué falta, todo:** el independiente, las tarifas, la cotización, el libro y el saldo, los pagos al banco y «Cobrar ahora», Envíos, Mandao,
documentos con vencimiento, antecedentes, invitación con términos, «Ganaste», ganancias por semana y por negocio, la llamada y la lista de la bolsa.

**Lo que tiene diseño y lo que no:** tienen diseño la app del repartidor (R-001) y, desde R-002, la app de quien pide un Mandao (teléfono y
computadora), el link de la otra persona (sirve para Mandao **y** para el cliente de un Envío de negocio) y Super Admin › Tarifas. **No tiene
diseño entregado el panel del negocio** (crear y seguir Envíos, invitación con términos, «si no hay repartidor») ni el alta del independiente:
no se inventan (regla 7). El servidor y la base se construyen completos sin ellas; esas pantallas esperan su diseño (§6.4).

**Cuatro cosas que pueden mover la fecha de apertura**, por orden de riesgo: (1) el abogado sobre la figura del independiente y el seguro (§3.9);
(2) la credencial del servicio de antecedentes, que tarda días y exige a la empresa (§7.2); (3) los diseños del panel y del alta; (4) Stripe
con transferencias a personas e Instant Payouts habilitados en la cuenta real.

---

## 1. Alcance y vara

### 1.1 Contra quién se mide cada pieza
| Pieza | Líder | Lo que el líder hace y aquí es obligatorio | Dónde To'Latino debe ganar |
|---|---|---|---|
| App del independiente | DoorDash Dasher | La oferta dice cuánto paga, cuántas millas y a dónde antes de aceptar; cuenta regresiva; desglose al terminar; pago semanal gratis y cobro al momento con cargo; documentos con aviso antes de vencer | Fijo e independiente en una sola app; el pago garantizado se ve con sus líneas (entrega, millas, mínimo); la propina aparte y entera; todo en español |
| Envíos del negocio | Uber Direct, DoorDash Drive | Cotización antes de confirmar; seguimiento por link sin instalar nada; prueba de entrega; devolución al origen si no se entrega | Recoger e ida y vuelta (taller, lavandería), que Uber Direct no resuelve bien; el cliente pone su dirección, su hora y paga desde el link; sin contrato ni API |
| Mandao | Uber Connect, Roadie | Precio cerrado antes de pedir; lista de prohibidos aceptada; valor máximo declarado; código al recibir; foto al recoger | Ida y vuelta en un solo pedido (el táper vuelve); fijo cada semana; la otra persona no necesita cuenta |
| Llamada | Uber, DoorDash | Número oculto en los dos sentidos; solo durante el pedido | Igual; sin grabar |
| Pagos al repartidor | DoorDash (Fast Pay), Uber (Instant Pay) | Saldo claro, historial por viaje, banco por Stripe, formulario de impuestos | Saldo que siempre cuadra con un libro que nadie edita; la propina nunca se mezcla |

### 1.2 Lo que NO se hace en este bloque
- **Uber Direct, DoorDash Drive o cualquier flota externa** (AZ; DA-02 sigue después de abrir). El prototipo trae `fallback: 'uber'`: no se construye.
  > **BN (11 dic):** DoorDash Drive entra como respaldo del repartidor del negocio; el independiente, Envíos y Mandao pasan a la segunda etapa, apagados. Ver docs/diseno/plan/doordash-drive.md.
- **Lotes** (dos pedidos en una ruta): DA de fase 9, sigue fuera. Un repartidor lleva un tramo a la vez.
- **Pago del fijo por To'Latino** (`payer: 'tl'` del prototipo): AZ dice que al fijo le paga el negocio. Queda como duda §10 #1.
- **Efectivo en Envíos y Mandao:** solo tarjeta. (El pedido de comida con pago en el local sigue como está, solo con repartidor del negocio.)
- **«Cómpramelo»** (que el repartidor compre algo por ti): no (regla del fundador en R-002).
- **Más allá de la distancia máxima de la tarifa** (`maxMi`, 8 millas en el prototipo; la ajusta el Super Admin): no se ofrece. El asistente lo
  dice antes de pagar («Muy lejos para un Mandao · 38 mi (hasta 8 mi)»).
- **Apple Pay y Google Pay:** el prototipo los enseña al pagar; siguen después de abrir (DA-22). Duda §10 #6.
- **Alcohol, tabaco, medicinas con receta, armas, dinero, animales y personas** por independiente: no (§3.8). Lo confirma el abogado.
- **Bonos por racha, niveles y gamificación del repartidor:** no están en R-001.
- **Chat libre:** el prototipo trae «Llamar» y «Chat» con el repartidor en el seguimiento y en el link. El chat se construye sobre lo de 0144
  (`delivery_messages`): frases fijas y texto corto **en los dos sentidos**, sin teléfonos ni enlaces (el filtro ya existe), solo con el tramo
  activo. Sin fotos ni audios.
- **Grabar o transcribir llamadas:** nunca (Pennsylvania exige el consentimiento de todas las partes).

---

## 2. Modelo de datos

Convenciones de PLAN §4: `snake_case`, dinero en centavos enteros, `timestamptz`, `city_id` en toda tabla, estados y nunca `delete`, derivados
con trigger y nunca editables, paginación por cursor `(created_at, id)`. Migraciones desde la **0268**, idempotentes; las aplicadas no se tocan.
Los nombres son propuesta: el bloque que escribe cada migración los cierra leyendo el código que la usa.

### 2.1 El repartidor como persona, y sus fuentes
- **`driver_profiles`** (una fila por persona; PK `user_id`): `city_id`, nombre visible, foto, vehículo (`kind`, marca, modelo, año, color,
  placa), bolsa térmica, **`indep_status`** (`none · applying · review · active · paused · suspended · ended`), `indep_receiving` (el interruptor
  «Pedidos independientes»), `online`, `online_at`, última posición (`geography(Point)`, **un solo punto**, sin historial, se borra al
  desconectarse) y `last_offer_at` (equidad). Índices: GIST parcial sobre la posición `where online`, btree `(city_id, indep_status)`.
- **`delivery_drivers` cambia (migración nueva):** `business_id` pasa a admitir nulo y nace `kind` (`fixed · independent`) con
  `check ((kind = 'independent') = (business_id is null))` y un índice único parcial «un independiente activo por persona». Así ofertas, pruebas,
  incidencias y sanciones (que apuntan a `delivery_drivers.id`) valen para los dos sin duplicar tablas. Se suma `receiving boolean` (el
  interruptor por negocio de la hoja «Recibir pedidos de»). `online` de cada fila queda **derivado** de `driver_profiles.online and receiving`
  por trigger: el código actual sigue leyendo lo mismo.
- **Riesgo que este cambio abre (clase):** toda consulta, política y función que hoy da por hecho «un repartidor tiene negocio». Antes de la
  migración se listan todas (guardián `repartidorSinNegocioSupuesto`, §8) y cada una decide qué hace con `business_id is null`.
- **`driver_terms`** (solo inserción; los términos del fijo): `driver_id`, `business_id`, `city_id`, turno (texto corto), `pay_per_delivery_cents`,
  `pay_period` (`weekly · biweekly · monthly`), `payer` (`business`; el valor `tolatino` no existe hasta que se decida §10 #1), `proposed_by`,
  `accepted_at`, `ended_at`. Cambiar los términos es una fila nueva que el repartidor acepta; la anterior queda con fecha de fin.
  La invitación de 0035 (código de 6 caracteres) se mantiene; ahora lleva sus términos y el repartidor los ve antes de aceptar o rechazar.

### 2.2 Papeles del independiente
- **`driver_documents`** (solo inserción; una fila por archivo subido): `user_id`, `city_id`, `kind` (`license · insurance`), archivo en el
  almacén **privado** (nunca URL pública; se sirve firmada y solo al dueño y al equipo con permiso), `expires_on`, `status`
  (`pending · approved · rejected · expired · purged`), `reviewed_by`, motivo. Lo vigente por tipo es una **vista** (`driver_documents_now`).
  Del documento se guarda la fecha de vencimiento y nada más en texto: ni número de licencia ni de póliza.
- **Vencimientos (barrido central):** aviso a 30, 7 y 1 día; el día que vence, `indep_status = paused` con el motivo y la app lo dice
  («Tu seguro venció: súbelo para volver a recibir»). El prototipo ya enseña «VENCE PRONTO». La base, no la pantalla, es la que deja de ofrecer.
- **Retención:** el archivo se purga (estado `purged`, el objeto se borra del almacén) 90 días después de ser reemplazado o de cerrar la cuenta;
  la fila queda. Plazo a confirmar con el abogado.
- **`driver_background_checks`** (una fila por verificación): `user_id`, `city_id`, proveedor, id del candidato y del reporte **en el proveedor**,
  paquete, `status` (`invited · pending · clear · consider · adverse_pending · adverse_final · expired · cancelled`), `disclosure_version`,
  `consent_at`, `completed_at`, `renew_due`. **`driver_background_events`** (solo inserción, idempotente por id del evento, como `stripe_events`).
  **No se guarda** el SSN, la fecha de nacimiento ni el contenido del reporte: los pide y los guarda el proveedor en su página. De aquí solo sale
  un estado.
- **Regla en la base:** `indep_status = active` exige licencia y seguro aprobados y vigentes, antecedentes `clear` y cuenta de pagos habilitada.
  Lo comprueba una función que usa el despacho (`driver_puede_recibir_indep`), no la pantalla.

### 2.3 Tarifas y cotización
- **`delivery_rates`** (versionada, solo inserción; el mismo patrón de `fee_rules`: vale la última con `effective_from <= now()` por ciudad).
  Campos de `rates` del prototipo: por entrega, por milla, por minuto (con interruptor), mínimo garantizado, hora pico, zona, mal tiempo, lo
  que paga el cliente (`fee`, millas incluidas, extra por milla), radio máximo, segundos para aceptar, cargo de Envíos, cargo de Mandao, y los
  nuevos de este plan: cargo y reglas de «Cobrar ahora» y minutos de búsqueda antes de devolver. Más **`created_by` y `reason` obligatorio**:
  la bitácora del prototipo («Por milla $0.70 → $0.75 · Subió la gasolina») es la tabla misma, y cada cambio va también a `audit_entries`.
- **`delivery_rate_zones`** (polígonos PostGIS con su extra, GIST) y **`delivery_rate_peaks`** (ventanas por día de la semana), versionadas igual.
  «Mal tiempo» es un interruptor manual del Super Admin por ciudad, con hora de fin obligatoria.
- **`delivery_quotes`** (solo inserción): `leg_id`, `city_id`, `rate_id`, millas (**ruta del servidor**, OSRM propio; nunca lo que diga el
  teléfono), minutos, líneas (`jsonb`: entrega, millas, minutos, pico, zona, mal tiempo, «para llegar al mínimo»), `driver_pay_cents`,
  `customer_price_cents`, `platform_fee_cents`, `expires_at`. **La cotización guardada manda:** lo que se cobra y lo que se paga sale de esta
  fila, nunca se recalcula después. Una tarifa nueva no cambia una cotización ya hecha. (9w-1, revisión 2) El origen del repartidor se comprueba al
  cotizar (< 100 m de su último punto en la base) y **no se guarda**: queda `driver_user` con los metros. Una cotización que nunca fue tramo pierde
  recogida y entrega a los `ubic_retener_dias` (barrido «cotizaciones», una vez; los montos quedan). Una tarifa nueva no empieza antes que una ya
  programada.

### 2.4 Envíos y Mandao: una operación con tramos
- **`operations.kind`** suma `shipment` (Envío) y `mandao`. Siguen valiendo recibos, ayuda, soporte, disputas y conciliación sin tocarlos.
- **`shipments`** (1:1 con la operación): `city_id`, `requested_by`, `business_id` (nulo en Mandao), `type` (Envíos: `deliver · collect · round`;
  Mandao, como en R-002: `send` «Mandar algo» · `fetch` «Que me traigan algo» · `between` «De una persona a otra»), **`back`** («Que traigan
  algo de vuelta · se cobra la vuelta»: crea el tramo 2), qué es (texto corto), categoría (comida casera, llaves, documentos, ropa, regalo,
  otro), tamaño (`envelope · bag · box · large`, «grande» = hasta 25 lb), marcas
  (`hanger · fragile · no_fold · signature`), valor declarado, `when_mode` (`asap · later · counterpart`), ventana, **`payer`**
  (`business · counterpart · requester`), `address_by` (`requester · counterpart`), el cobro del negocio que viaja en el link (`charge_cents` y su
  rótulo: «Arreglo $18»), la aceptación de la lista de prohibidos con su versión, la foto de lo que se manda (obligatoria cuando se recoge en
  casa de quien pide; privada), y `recurrence_id`. «De una persona a otra» exige que el origen tenga dirección guardada.
- **`shipment_parties`**: la otra persona (nombre, teléfono E.164, dirección, apto, notas, `user_id` si tiene cuenta). **Datos personales:**
  solo los ven quien pidió (lo que él mismo escribió), el equipo con permiso y, la dirección, el repartidor que aceptó ese tramo. El teléfono
  no sale del servidor hacia nadie más (§5).
- **`delivery_legs`** (el tramo; la unidad del despacho): `operation_id`, `seq` (1 o 2), `city_id`, punto de recogida y de entrega
  (`geography`, GIST), `status` (`scheduled · waiting_counterpart · searching · offered · accepted · at_pickup · picked_up · at_dropoff ·
  delivered · returning · returned · no_driver · cancelled`), `driver_id`, `quote_id`, modo de entrega (`hand · door`), marcas de tiempo. Único
  `(operation_id, seq)`. Índices: `(city_id, status)`, `(driver_id, status) where driver_id is not null`, parcial sobre `searching`.
  **Ida y vuelta:** el tramo 2 nace `scheduled` y se abre solo cuando toca (Mandao: al entregar el 1; Envío: cuando el negocio marca «Ya está
  listo»). Puede tomarlo otro repartidor.
- **`delivery_leg_events`** (solo inserción): cada cambio de estado con quién, cuándo en el servidor, cuándo en el teléfono (modo sin conexión)
  y el punto. Es la línea de tiempo que ven el panel, el link y el Super Admin, y la evidencia de una disputa. La lista de la bolsa («3 de 3»)
  se guarda aquí al recoger.
- **Códigos por tramo:** `delivery_codes` hoy es uno por operación. Nace **`delivery_leg_codes`** (`leg_id`, código de quien recibe, intentos,
  bloqueo). Igual que hoy: el repartidor escribe el código que le dicen y **nunca lo recibe del servidor**. Como en R-002: **al recoger** en una
  casa, el repartidor **enseña el número** del Mandao o del Envío («Entrégale solo si coincide») y toma la foto; **al entregar**, quien recibe
  le dice **su código** (lo ve en su app o en su link). En un Envío hacia el negocio, el código lo da el negocio en el mostrador (`bizCode`).
- **`delivery_proofs`** suma `leg_id`: foto al recoger (obligatoria en Envíos y Mandao: es lo que prueba en qué estado salió) y foto en la
  puerta o código al entregar. Siguen privadas y solo inserción.
- **Pedidos de comida y mercado que caen a independientes:** reciben su tramo (uno) al entrar al despacho nuevo. `operations.driver_id` queda
  como **derivado** del tramo por trigger para que lo de 0035/0144/0177 siga leyendo igual. *Decisión de arquitectura que cierra 9w-4 leyendo
  `lib/repartidor-ofertas.ts` y `repartidor-auto.ts`: mi recomendación es un solo despacho por tramos para todo delivery nuevo y no dos caminos.*
- **`delivery_offers`** suma `leg_id`, `audience` (`fixed · independent`) y `round`; el único «una abierta por operación» pasa a ser por tramo.
- **`shipment_links`** (el link de la otra persona): hash del token (el token nunca se guarda), `operation_id`, `role`, `expires_at`,
  huella del primer dispositivo que lo abre, `acted_at` (la acción es de un solo uso), `revoked_at`, contador de aperturas.
- **`mandao_recurrences`** (fijo cada semana): quien pide, plantilla del pedido, día y ventana, forma de pago guardada, `status`
  (`active · paused · ended`), próxima fecha. Solo nace de un Mandao **programado** («Repetir cada semana · cada domingo · 12–2 PM»); se quita
  desde «Tus Mandaos». El barrido crea la operación y hace el cobro retenido la víspera; si la tarjeta falla, avisa y no se manda.
- **`mandao_contacts`** («tu gente», privada de cada persona): nombre, cómo le dices («Mami»), WhatsApp, dirección guardada (o ninguna: «pone su
  dirección en el link»). Un contacto nuevo se crea con nombre y WhatsApp en el paso 2 del asistente. Nadie más la ve; no se cruza con cuentas.

### 2.5 Dinero del repartidor
- **`driver_stripe_accounts`** (PK `user_id`): la cuenta Express de la persona; mismos campos que `stripe_accounts` (estado, requisitos como
  claves, últimos 4 del banco, pausa del Super Admin con motivo). Stripe pide el SSN o ITIN y el banco en su página: To'Latino no los ve.
- **`driver_ledger`** (**solo inserción**; el libro): `user_id`, `city_id`, `kind` (`delivery_pay · tip · adjustment · return_pay ·
  cashout_fee · payout · payout_failed · clawback`), `amount_cents` con signo, `leg_id`, `payment_id`, `payout_id`, `idempotency_key` única,
  nota, `created_by`. Una corrección es un asiento nuevo que cita el anterior; nada se edita.
- **Saldo = suma del libro.** `driver_balances` es caché por trigger, nunca una columna que alguien escriba. La conciliación de 0141 se extiende:
  libro ↔ transferencias y pagos de Stripe, por día.
- **`driver_payouts`**: `user_id`, `city_id`, `kind` (`weekly · instant`), monto, cargo, ids de Stripe, `status`
  (`created · in_transit · paid · failed · reversed`), clave de idempotencia única (`weekly:<user>:<semana ISO>`).
- **`masked_calls`** (§5.1): intento, tramo, rol que llama, estado, duración y costo. Sin números y sin audio.

### 2.6 Regla 12, comprobada por tabla
`city_id` en todas · GIST en posición, recogida, entrega y zonas · listas (viajes, asientos, pagos, envíos del negocio, colas del admin) por
cursor · la pantalla de Ganancias lee agregados por día y por fuente desde una vista materializada por trigger, no suma viajes en cada carga ·
sin N+1 en la lista de envíos ni en el 360° del repartidor · nada se borra (los archivos de documentos se purgan dejando la fila) · RLS en cada
tabla nueva, con su prueba al revés.

---

## 3. Dinero

### 3.1 Quién cobra y quién paga
| Caso | Paga | Cobra el repartidor | Se queda To'Latino |
|---|---|---|---|
| Pedido de comida o mercado con **fijo** | El cliente (como hoy: el envío y la propina van al negocio) | Lo acordado, del negocio, fuera de la app. La app le **muestra** cada propina (§10 #1) | Su comisión de siempre |
| Pedido de comida o mercado con **independiente** | El cliente paga el **cargo de delivery de la tarifa** (base + millas extra) y, según Tarifas, un **cargo de servicio** del pedido (10 %, mínimo $1.50 en el prototipo) (§10 #2) | La cotización (entrega + millas + extras, con mínimo) + 100 % de la propina | Lo que queda: delivery + servicio − pago al repartidor. Puede ser negativo: el simulador de Tarifas lo dice («TO'LATINO PIERDE») |
| **Envío** | El negocio o el cliente desde el link (`payer`) | Cotización por tramo + propina | El cargo de Envíos por tramo (`envFee`, $1.99 en el prototipo) |
| **Mandao** | Quien lo pide, al pedir | Cotización por tramo + propina | El cargo de Mandao por tramo (`mandaoFee`, $2.49) |

Precio de un tramo de Envío o Mandao = pago al repartidor (cotización) + cargo de To'Latino. Con vuelta = dos tramos («El mismo viaje de
regreso»). La pantalla de pago de R-002 lo enseña así: «Viaje · 0.9 mi», «Cargo de To'Latino», «Vuelta», «Propina», «Total».
**Dos cosas que Tarifas (R-002) deja abiertas y este plan no decide solo (§10 #2):** (a) el «Cargo de servicio · del pedido · es lo de To'Latino»
está bajo «Lo que paga el cliente»: ¿es un cargo nuevo al cliente, además de la comisión del 10 % que ya paga el negocio, o es esa misma
comisión?; (b) al pagar, el cliente todavía no sabe si lo lleva un fijo del negocio o un independiente: ¿qué cargo de delivery ve?
**Detalles de la tarifa que R-002 fija:** las millas cuentan **todo el viaje** (hasta la recogida y hasta la entrega); los minutos, desde que
recoge; hora pico 11 AM–2 PM y 5–8 PM; «Propina · 100 % del repartidor» aparece bloqueada: no es un campo.

### 3.2 Cómo se mueve en Stripe
- Hoy: cargo «destino» al negocio con `application_fee`. Con independiente hace falta mandar dinero a **dos** partes. Diseño propuesto:
  **cargos y transferencias separadas** para Envíos, Mandao y para el envío + propina de los pedidos de negocios que aceptan independientes
  (el cargo es de To'Latino; se transfiere al negocio lo suyo y al repartidor lo suyo, atados por `transfer_group`). El resto de pedidos sigue
  como está. *El cambio de tipo de cargo lo decide y lo escribe Opus en 9w-2 con la cuenta de prueba; es la pieza más delicada del bloque.*
- To'Latino pasa a ser quien responde ante Stripe por esos cargos (devoluciones y disputas salen de su saldo). El abogado y el contador lo
  confirman (§3.9).

### 3.3 Cuándo se retiene y cuándo se cobra
- **Un cobro por tramo** (Stripe solo deja capturar una vez por cobro): se **retiene** al pedir y se **cobra** cuando el repartidor marca
  «Recogí» con su foto. Si el tramo no ocurre, se **libera**: el cliente no ve un cargo y una devolución, ve que no se le cobró.
- En ida y vuelta de Mandao los dos tramos se retienen al pedir. En un Envío de ida y vuelta, el tramo 2 se retiene cuando el negocio marca «Ya
  está listo» (pueden pasar días y una retención dura unos 7).
- Programado a más de 6 días y fijo cada semana: la forma de pago se guarda al pedir y la retención se hace la víspera.
- El cobro del negocio que viaja en el link (`charge`) es un pago aparte al negocio, por el camino de siempre.
- La **propina** va en su propio cobro (`payments.kind = 'tip'`, ya existe): al pedir (Mandao) o al calificar (Envíos, `tipLater`).

### 3.4 Propina 100 % del repartidor
Asiento `tip` propio, por el monto exacto de su cobro; ninguna comisión ni cargo la toca; no cuenta para llegar al mínimo garantizado (el mínimo
se calcula sin ella, como en el prototipo). El costo de la tarjeta de la propina lo absorbe To'Latino. Guardián `propinaIntegra`.

### 3.5 Saldo, pago semanal y «Cobrar ahora»
- El asiento nace al **entregar** (no al aceptar). El saldo es de independientes; lo del fijo es del negocio y la app solo lo informa.
- **Semanal, gratis:** cada lunes el barrido transfiere el saldo a la cuenta Express y Stripe lo manda al banco. Idempotente por semana.
- **«Cobrar ahora»:** pago instantáneo de Stripe a tarjeta de débito o banco compatible. El prototipo cobra **$0.50 fijos**; Stripe le cobra a la
  plataforma cerca del 1 % del monto: con saldos de más de $50 el cargo fijo pierde dinero. Cargo configurable en la tarifa (fijo + porcentaje),
  saldo mínimo y tope de veces al día (§10 #4). Nunca deja el saldo negativo: la base lo impide con el libro, no la pantalla.
- **Retención por riesgo:** el Super Admin puede pausar los pagos de una persona con motivo (igual que a un negocio). Lo de un tramo en disputa
  abierta no sale por «Cobrar ahora» hasta que se resuelva.
- **Pago fallido** (banco cerrado): asiento `payout_failed` que devuelve el monto al saldo, aviso y Stripe pide el banco de nuevo.

### 3.6 Si nadie lo toma, y si ya salió
- **Nadie lo toma:** tras los minutos de búsqueda de la tarifa (§4.4), el tramo pasa a `no_driver`, se **libera** la retención (o se devuelve si
  ya estaba cobrada), se avisa a quien pidió y a la otra persona, y se ofrece «Intentar de nuevo» o programarlo. Guardián `sinRepartidorSinCobro`.
- **Pedido de un negocio:** vuelve al panel («Nadie lo tomó: entrégalo tú, cámbialo a recoger o cancélalo»); si se cancela, devolución completa.
- **Vuelta que nadie toma** (tramo 2): se libera solo ese tramo; el tramo 1 ya entregado se queda cobrado.
- **Ya recogido y no hay quien reciba:** 5 minutos de espera con intentos registrados (mensaje y llamada), luego **vuelve al origen**. El
  repartidor cobra la ida y la vuelta (`return_pay`); lo paga quien pidió, sin cargo de To'Latino en la vuelta. Si tampoco hay nadie en el
  origen, caso a soporte (cola «entrega») con la foto.
- **Cancelar (como en R-002):** gratis mientras espera, está programado o busca repartidor («te devolvemos $X», «No se te cobró nada»). Con
  repartidor ya en camino: «Cancelar · $3», que van **enteros al repartidor** (campo nuevo de la tarifa, $3 de fábrica). Después de recoger no
  se cancela: es el caso de arriba.

### 3.7 Disputas y reclamos
- Evidencia que el sistema ya junta: cotización aceptada, línea de tiempo con puntos, foto al recoger, código o foto al entregar, aceptación de
  prohibidos. El expediente de `DisputasTx` se arma solo con eso.
- El contracargo de un Envío o Mandao lo absorbe To'Latino. Al repartidor **no** se le descuenta salvo fraude comprobado por una persona del
  equipo, con asiento `clawback`, motivo y derecho a responder. Nunca automático.
- «Llegó dañado» o «no llegó»: caso de ayuda de la operación (ya existe), con tope de responsabilidad igual al valor declarado (§3.8).

### 3.8 Prohibidos y valor declarado
Quien pide marca «Acepto» en el paso 3 antes de pagar, con versión guardada. La lista de R-002: **dinero en efectivo, armas o municiones,
drogas, medicinas controladas, alcohol o cigarrillos, animales, y más de 25 lb o que no quepa en un carro.** El abogado dirá si se suma algo
(tarjetas de regalo, joyas, documentos de identidad, materiales peligrosos). «Documentos» sí es una categoría del diseño: papeles sí, identidad
lo decide el abogado. **Valor declarado máximo:** el diseño no lo trae; propuesta $100 (Uber Connect usa ese orden; Roadie incluye $500 de
protección), §10 #7. El repartidor puede negarse a recoger algo prohibido o abierto y cobra lo de una cancelación. La farmacia del prototipo
de Envíos (recetas) queda **fuera** hasta que el abogado responda.

### 3.9 Lo que deben confirmar el abogado y el contador (se suma al Paquete 9-2)
**Abogado de Pennsylvania:**
1. **Figura del independiente** (contratista o empleado) con el producto tal como queda: acepta o rechaza libremente, sin horario, sin
   exclusividad, ve el pago antes de aceptar, no se le sanciona por rechazar. Seguro de desempleo y compensación laboral de PA.
2. **Seguro:** la póliza personal suele excluir el reparto. ¿Qué cobertura debe tener To'Latino (responsabilidad por autos ajenos, accidente
   ocupacional) y qué debe exigir y decir a la persona? (§10 #5)
3. **Antecedentes (FCRA y ley de PA):** texto del aviso por separado, consentimiento, proceso de decisión adversa, qué antecedentes pueden
   pesar y cuánto tiempo atrás.
4. **Autorización para trabajar e identidad fiscal:** qué puede y qué no puede preguntar To'Latino a un contratista; SSN e ITIN.
5. **Propinas:** que la del fijo pase por el negocio (§10 #1) frente a las reglas de propinas.
6. **Envíos y Mandao:** términos, prohibidos, tope de responsabilidad, valor declarado, abandono de lo no entregado, alcohol (PLCB) y
   medicinas (Junta de Farmacia, HIPAA).
7. **Llamadas:** no se graban; ¿hace falta aviso? Números de la otra persona guardados sin que ella tenga cuenta (aviso de privacidad, TCPA
   para el WhatsApp o SMS del link).
8. **Dinero:** To'Latino como dueño del cargo en transferencias separadas; ¿sigue fuera de la figura de transmisor de dinero?
9. **Ubicación** del repartidor conectado sin pedido (un punto, sin historial): texto de privacidad y de las tiendas.

**Contador:**
1. **Formularios:** Stripe Connect Express puede **generar, entregar y presentar** el 1099 de cada cuenta (tiene costo por formulario) y muestra
   al repartidor su formulario. Stripe **no decide** cuál toca (1099-NEC por servicio al independiente frente a 1099-K), **no reporta** lo que el
   negocio le paga al fijo fuera de la app (eso es del negocio) y no resuelve por sí solo la presentación estatal de PA.
2. **Umbrales vigentes** para el año fiscal 2026 (cambiaron con la ley federal de 2025: el contador da la cifra; no se escribe una en el código
   sin su respuesta) y si la propina entra en el monto reportado.
3. **Ingreso de To'Latino** en cada caso (¿el cargo, o el total del tramo?) e impuesto de ventas de PA sobre el servicio de entrega.
4. **Retención de respaldo** si falta el número fiscal: Stripe la maneja o no.

---

## 4. Despacho (todo en el servidor)

1. **Quién puede recibir.** Fijo: activo en ese negocio, conectado, con `receiving`, sin tramo en curso y sin sanción vigente. Independiente:
   `driver_puede_recibir_indep` (§2.2), conectado, con `indep_receiving`, sin tramo en curso, dentro del radio de la tarifa.
2. **Primero los fijos** (pedido de un negocio con equipo): como hoy, manual o automático con la regla del negocio (`free · turns · near`) y su
   espera (45 s en el prototipo). Si nadie puede: según `fallback` del negocio, a **independientes** o **espera** a que uno se libere. El valor
   `uber` no existe.
3. **Independientes, de uno en uno.** Candidatos ordenados por tiempo real de llegada a la recogida (OSRM) y, con llegadas parecidas, por
   **equidad**: quien lleva más sin recibir oferta (`last_offer_at`). Cada oferta dura los segundos de la tarifa (**40**), vence **en el
   servidor** (el teléfono solo dibuja el anillo) y quien rechaza o deja vencer no vuelve a verla. Rechazar **no sanciona** ni baja en la fila
   (ayuda a la figura de contratista, §3.9); tres ofertas vencidas seguidas desconectan con aviso («¿Sigues ahí?»), como hace el líder.
4. **Hasta cuándo.** Si la ronda se agota, se abre a los tres más cercanos a la vez (el primero que acepta se la lleva; a los otros «Ese pedido
   ya no está») y se repite hasta los minutos de búsqueda de la tarifa (propuesta 15). Después, §3.6.
5. **Un solo dueño.** Aceptar es una sola sentencia con candado sobre el tramo; el índice único parcial impide dos aceptados. La prueba al revés
   lanza cincuenta aceptaciones a la vez y exige una.
6. **Reasignación.** El repartidor puede soltar el tramo **antes** de recoger (con motivo; queda en su historial y cuenta para sanciones si se
   repite): vuelve a `searching` sin él. **Después** de recoger no se suelta: solo problema → soporte. El negocio y el Super Admin pueden quitar
   y reasignar, con auditoría.
7. **Ida y vuelta.** El tramo 2 es una búsqueda nueva con su cotización (ya pagada). Se ofrece primero a quien hizo el 1 si sigue conectado y
   libre; si no, a cualquiera.
8. **Programados.** Ventanas de dos horas. La búsqueda empieza **20 minutos antes** (R-002: «Buscamos repartidor 20 minutos antes»; ajustable);
   la otra persona recibe el recordatorio. «Ahora» promete «un repartidor llega en unos 15 min»: ese texto sale de la llegada real estimada.
9. **Posición.** Conectado y sin pedido: el teléfono manda un punto cada tanto; se guarda **solo el último**. Con tramo activo sigue lo de
   `lib/ruta-vivo.ts`. Punto viejo (más de 2 minutos) = no es candidato.
10. **Sin conexión.** Los pasos del repartidor se encolan como hoy y se aplican en orden con la hora del teléfono; el servidor rechaza los que
    ya no valen (tramo reasignado) y la app lo dice. Aceptar una oferta **exige** conexión.

---

## 5. Seguridad y privacidad

### 5.1 Llamada con número oculto (Telnyx)
- **Cómo:** un número de To'Latino. La persona toca «Llamar» → el servidor comprueba **en ese momento** que es parte de un tramo activo
  (aceptado y sin entregar) y guarda un **intento** de 60 segundos (`masked_calls`). La app marca el número de To'Latino; Telnyx avisa al
  servidor, que reconoce a quien llama por su teléfono verificado, encuentra el intento y **puentea** con la otra parte mostrando el número de
  To'Latino. Sin intento vigente: una grabación corta («No tienes un pedido activo») y cuelga.
- **Quién con quién:** repartidor ↔ quien recibe, repartidor ↔ quien entrega (negocio o persona), y en Mandao con quien lo pidió. Vale desde
  «Aceptado» hasta «Entregado» y nada más (el prototipo original hablaba de unos minutos después: AZ dice «solo con el pedido activo»).
- **Lo que nunca pasa:** el número de nadie viaja a un teléfono, a un registro de la app ni a un aviso; no se graba; el registro guarda duración
  y costo. Límite de llamadas por tramo y por persona; tope mensual de gasto en el guardián de Costos.
- **Sin Telnyx o con el interruptor apagado:** el botón no aparece y quedan los mensajes de la app. Nunca se cae al número real.
- **Cambia §6 #20 de fase 9** (hoy «Llamar» es solo al negocio). El botón «Llamar al negocio» actual, que marca el teléfono público del
  negocio, se queda.

### 5.2 Nada de teléfonos ni direcciones de más
- Los DTO del repartidor, del link y del panel son **listas blancas**. La oferta muestra zona y distancia («Alter St · 1.4 mi»); la dirección
  completa llega al aceptar y se retira al entregar. El historial del repartidor guarda la calle, no el número ni el apto.
- Al repartidor, el nombre de la otra persona se le muestra corto («María G.»); a quien recibe, el del repartidor también («Luis M.»), con
  su carro y su calificación.
- En Mandao, si la dirección la pone la otra persona en el link, quien pidió ve «pone su dirección» hasta que confirma. Después el prototipo
  se la enseña; **propongo que no** (ve solo la calle, sin número ni apto) y lo anoto en REVISION: es la dirección de otra persona.

### 5.3 El link de la otra persona
- Token de 128 bits al azar; en la base, solo su hash. Vence 24 horas después de entregar o a los 7 días sin uso. Se **ata al primer
  dispositivo** que lo abre: reenviado a otro teléfono, no abre. La **acción** (poner dirección y hora, pagar) vale **una vez**; después el
  link solo sigue el pedido.
- Muestra (como `Envio-Link.dc.html`): quién lo manda (el nombre que esa persona tiene en su cuenta, o el negocio), qué es, la ventana, el
  mapa, **su** código o el aviso «el repartidor te enseña el código», el repartidor con nombre corto y carro **solo** con el tramo activo, la
  foto de la recogida, «Llamar» oculto y «Chat». No muestra teléfonos, la dirección del otro, ni el precio si no le toca pagar.
- **Dos usos del mismo link:** *Mandao* (confirma dirección y hora si se lo dejaron; no paga; no califica; al final invita a bajar la app) y
  *cliente de un Envío de negocio* (confirma dirección y hora, «dejar en la puerta», **paga** el trabajo del negocio y el envío si le toca,
  sigue el envío, califica y deja propina). Quien pide también puede «Compartir» un link que solo sigue, sin acción.
- `noindex`, sin `referrer`, límite de intentos por IP y por token, y revocable por quien pidió y por el Super Admin.
- Llega por WhatsApp o SMS: son mensajes pagados (PLAN §8) y cuentan en Costos. La otra persona puede decir «no me escriban más» (STOP).

### 5.4 Fotos y documentos
Privados siempre: fotos de recogida y de entrega, licencia y seguro. URL firmada de vida corta, solo a quien le toca; nunca en un aviso ni en
un correo. La revisión automática de fotos públicas (AJ) no aplica; la de documentos la hace una persona del equipo.

### 5.5 Antecedentes (FCRA)
1. **Aviso por separado** (una pantalla que solo dice eso, ES/EN) y **consentimiento** con fecha y versión, antes de pedir nada.
2. Los datos sensibles se escriben **en la página del proveedor**, no en To'Latino.
3. Resultado `clear`: sigue. Resultado `consider`: lo decide una persona del equipo, nunca una regla.
4. **Decisión adversa en dos pasos:** aviso previo con copia del reporte y el resumen de derechos, espera (propuesta 7 días hábiles) para que
   la persona lo dispute, y aviso final con los datos del proveedor. El proveedor recomendado manda las cartas; To'Latino guarda las fechas.
5. Renovación anual (propuesta) con nuevo consentimiento. Solo el rol de Confianza ve el estado; nadie ve el contenido fuera del proveedor.

### 5.6 Lo demás
RLS por tabla (el repartidor ve lo suyo; el negocio, sus envíos y sus fijos, nunca lo que un fijo gana en otro negocio o como independiente) ·
cada acción de dinero es idempotente · webhooks de Telnyx y del proveedor de antecedentes con firma verificada y reintento seguro · límites de
intentos en códigos (5 por tramo, luego soporte) · revisión de seguridad de un modelo distinto al que escribió (regla 14).

---

## 6. Espejo y triángulo

### 6.1 App del Repartidor (con diseño: R-001)
Inicio (desconectado, buscando, zonas con extra) · hoja «Recibir pedidos de» · oferta de fijo, de independiente, de Envío y de Mandao (con
«IDA Y VUELTA · 1 DE 2») · ir a recoger · en el negocio o en la casa (lista «Revisa la bolsa» / «Revisa lo que llevas», foto al recoger) · ir a
entregar · entregar en mano con código o en la puerta con foto · «Entregado» con el desglose · Ganancias (hoy, semana, por día, por negocio,
saldo, «Cobrar ahora», viajes) · Cuenta (dónde trabajo, invitación con términos, unirme con código, vehículo, documentos, cobros, impuestos,
ajustes) · hojas de problema y de seguridad. **Nota:** R-001 dice «todavía no está en el estilo nuevo»; se construye con `packages/ui` tal como
está hoy y se anota en REVISION.

**Le falta diseño dentro de la propia app** (el prototipo solo enseña el resultado): el **alta del independiente** (subir licencia y seguro,
aviso y consentimiento de antecedentes, conectar el banco, estados «en revisión / rechazado / vencido»), «Unirme a un negocio» con el código,
el detalle de un documento y la pantalla de Impuestos.

### 6.2 Cliente (app To'Latino) — con diseño desde R-002
- **Mandao · inicio** (`Mandao-App.dc.html`; teléfono y computadora): los tres tipos, **El Compa** («Mándale el sancocho a abuela y que traigan
  el táper»), «tu gente» con «Agregar», y «Tus Mandaos» (en curso, cada semana con «Quitar», anteriores).
- **Asistente de 5 pasos:** tipo → quién (tu gente o contacto nuevo; dirección guardada, «que la ponga ella» por link, u otra; distancia y
  precio del viaje, o «muy lejos») → qué (categoría, texto, tamaño, foto si sale de tu casa, «Acepto» con la lista de prohibidos) → cuándo
  (ahora, programar día y ventana, «que escoja la hora»; «que traigan algo de vuelta»; «repetir cada semana») → revisa y paga (desglose,
  propina No / $2 / $3 / $5, tarjeta).
- **Seguimiento:** estado, mapa, «IDA · 1 DE 2», el código («TU CÓDIGO» o «EL REPARTIDOR TE ENSEÑA»), el repartidor con Llamar y Chat, pasos,
  foto de la recogida, reenviar link, compartir, cancelar, calificar con propina, «Repetir este Mandao».
- **El Compa aquí solo prellena** el asistente: nunca paga ni confirma. En el sandbox corre con reglas o simulador (como hoy); su gasto entra
  en el tope de El Compa.
- **El link** (`Envio-Link.dc.html`): §5.3. Sirve para Mandao y para el cliente de un Envío de negocio.
- **Sin diseño:** «Llamar» y «Chat» en el seguimiento del **pedido de comida** que ya existe (se propone con una pieza del sistema, con captura).

### 6.3 Panel del negocio
**Envíos** (nuevo: llevar, recoger, ida y vuelta; clientes; cotización; quién paga; cobrar por el link; «Ya está listo»; historial) ·
**Entrega › Repartidores**: invitar **con términos** (turno, pago por entrega, cada cuánto), cambiar términos, quitar · **Entrega › Si no hay
repartidor**: independientes o esperar, con lo que cuesta · **Pedidos**: «Mandar a independientes», estado de la búsqueda, «Nadie lo tomó» ·
**Cobros**: lo que costaron los independientes. **Sin diseño entregado** (el canvas original los tiene como C-009, C-010 y C-012, congelados).
Revisado en R-002: `Mandao-App` es solo de personas y `Envio-Link` cubre al **cliente** del Envío, no al negocio. La lógica del negocio sí está
simulada (`TLEnvios`: crear, reenviar link, «mandar ahora», «Ya está listo», cancelar; seis tipos de negocio con sus palabras), y con ella se
construye y se prueba el servidor; la pantalla espera.

### 6.4 Lo que espera diseño (no se inventa, regla 7)
| Pantalla | Dueño | Estado | Mientras tanto |
|---|---|---|---|
| App del repartidor: turno, oferta, pedido, ganancias, cuenta | Repartidor | **Con diseño (R-001)** | Se construye (9w-7, 9w-8) |
| Pedir Mandao, tu gente, seguimiento, cada semana (teléfono y computadora) | Cliente | **Con diseño (R-002)** | Se construye (9w-11) |
| Link de la otra persona (Mandao y cliente de Envíos) | Sin cuenta | **Con diseño (R-002)** | Se construye (9w-11) |
| Super Admin › Tarifas | Admin | **Con diseño (R-002)** | Se construye (9w-9) |
| Alta del independiente, documentos, antecedentes, banco, impuestos | Repartidor | Sin diseño | Servidor y base completos; se prueba por API |
| Envíos del panel; invitación con términos; «si no hay repartidor» | Panel | Sin diseño entregado | Igual |
| «Llamar» y «Chat» en el seguimiento del pedido de comida | Cliente | Sin diseño | Piezas del sistema en una pantalla que ya existe: se propone con captura |
| Campos de Tarifas que R-002 no trae («Cobrar ahora», cancelación, minutos de búsqueda, valor declarado) | Admin | Sin diseño | Van a Configuración › Reparto con las piezas de siempre; la pantalla diseñada no se toca |

Cuando llega un diseño, su bloque (9w-10 y el alta de 9w-8) se abre. Si la apertura llega antes que un diseño, esa función queda **apagada por
su interruptor** y la línea va a LAUNCH: no se abre con una pantalla inventada. **Consecuencia:** sin el panel de Envíos, **Mandao puede abrir y
Envíos no**; por eso cada uno tiene su interruptor.

### 6.5 Super Admin (se compone con las piezas del admin que ya existen; captura → OK)
- **Repartidores › Tarifas** por ciudad — **con diseño** (`Tarifas-Admin.dc.html`, teléfono y computadora): cinco tarjetas (lo que gana el
  independiente; extras; lo que paga el cliente; Envíos y Mandaos; límites: distancia máxima y tiempo para aceptar), pasos de − / +, punto en lo
  cambiado, **simulador de un viaje** (millas, pedido, extras: lo que gana el repartidor, lo que paga el cliente y «TO'LATINO GANA / PIERDE»),
  «N cambios sin guardar» → revisar → **motivo obligatorio** → «Tarifa guardada · ya la ven los repartidores», e Historial. Ciudad sin abrir:
  no se edita.
- **Colas › Repartidores**: verificación (documentos, antecedentes en `consider`, decisión adversa con su reloj), documentos por vencer.
- **Repartidor 360°** (ya existe; crece): fuentes, documentos, antecedentes (solo estado), libro, saldo, pagos, pausar pagos, sanciones.
- **Dinero › Pagos a repartidores**: corrida del lunes, instantáneos, fallidos, conciliación libro ↔ Stripe.
- **Operación en vivo**: tramos buscando, sin repartidor, devueltos; reasignar, cancelar con devolución.
- **Envíos y Mandao**: lista, detalle con línea de tiempo y evidencia, disputas, prohibidos (texto y versión), topes.
- **Configuración**: interruptores por ciudad (`independientes`, `envios`, `mandao`, `llamada_oculta`, `cobrar_ahora`), todos **apagados de
  fábrica**, también en producción.

### 6.6 Triángulo (lo que se comprueba al cerrar)
Cada opción del panel (aceptar independientes, términos del fijo, Envíos) se ve en la app del repartidor y en la del cliente, y el Super Admin
la controla o la apaga por ciudad. Cada estado del tramo se ve igual en las cuatro puntas (repartidor, quien pide, la otra persona, admin).

---

## 7. Terceros

### 7.1 Telnyx Voice (llamada oculta)
Misma cuenta del SMS (Paquete 9-1.2). Hace falta: activar voz, un número local (570), una aplicación de voz con el webhook de To'Latino, y
registrar la identidad del número para que no salga como «posible spam». Costo de lista: del orden de $1 al mes por número y **centavos por
llamada** (dos tramos por llamada). Es **servicio pagado nuevo**: ya está en PLAN §8 por AZ. En el sandbox corre contra un simulador propio.

### 7.2 Verificación de antecedentes
| Servicio | API y flujo | Precio de lista (sin verificar hoy) | Para To'Latino |
|---|---|---|---|
| **Checkr** | La más madura: invitación con página propia del candidato (el SSN nunca pasa por nosotros), webhooks, historial de manejo, decisión adversa automatizada | Del orden de $30 a $55 por persona según paquete, más el historial de manejo (cargo del estado) | **Recomendado** |
| Yardstik | Hecho para plataformas de reparto, API parecida | A cotizar; suele pedir volumen | Segunda opción si Checkr no aprueba la cuenta |
| Certn | API moderna | Parecido o algo menor | Menos cobertura de condados de EE. UU. |
| Sterling / First Advantage / HireRight | Empresariales | Contrato y mínimos | No para este tamaño |
| Stripe Identity | Solo valida identidad y documento | Del orden de $1.50 | **No es** una verificación de antecedentes; puede sumar después |

**Recomendación: Checkr**, paquete con búsqueda criminal nacional y de condado, registro de ofensores e **historial de manejo**. Razones: el
dato sensible vive en su página, trae resuelto el proceso de FCRA y es lo que usan los líderes. **Orden para no pagar de más:** primero
documentos aprobados y banco conectado; la verificación se pide al final. **Aviso:** abrir la cuenta exige acreditar a la empresa (días, a
veces una revisión), y el servicio pide SSN al candidato (§10 #3).

### 7.3 Stripe Connect Express
Ya está (negocios). Se suma: cuentas de **personas**, transferencias separadas, **Instant Payouts** y formularios 1099. Costos de lista para la
plataforma: una cuota mensual por cuenta activa, un cargo por pago al banco y cerca del 1 % en los instantáneos; el formulario 1099 tiene costo
por unidad. Se confirman en el panel de Stripe. Entra al guardián de Costos.

### 7.4 Paquete de pasos del fundador («Paquete AZ», para el teléfono; se pide al empezar 9w-0)
1. **Telnyx:** activar voz y comprar el número (dos toques; Claude configura el resto por API).
2. **Checkr:** crear la cuenta, firmar el propósito permitido y pasar la acreditación; la clave va al formulario seguro del entorno.
3. **Stripe:** activar Instant Payouts y formularios de impuestos; actualizar el perfil de la plataforma («pagamos a repartidores»).
4. **Abogado y contador:** reenviar las preguntas nuevas de §3.9 (Claude las suma a `docs/legal/`, bloque 9w-12).
5. **Seguro:** pedir una cotización a un corredor (§10 #5).
6. **Apple y Google:** nada que firmar; Claude actualiza la declaración de ubicación y de datos del Repartidor (8-3) y se revisa con el OK.
7. **Diseños:** las pantallas de §6.4.

---

## 8. Bloques, en orden

Reglas del bloque: todo en el sandbox, cada interruptor apagado de fábrica; lo sensible sube con la revisión rápida del CI en verde (AF, AV);
un bloque de migración va solo; quien escribe no se revisa a sí mismo (regla 14): **lo de Opus lo revisa Fable, lo de Sonnet lo revisa Fable
con guardianes, tipos y pruebas corridos por él**. «Hecho» = lo que dice su última línea, visto correr, con captura si hay pantalla.

| # | Bloque | Modelo / esfuerzo | Depende de |
|---|---|---|---|
| 9w-0 | Documentos, LAUNCH y preguntas legales | Haiku / bajo (el guardián: Opus) | — |
| 9w-1 | Base: persona, fuentes, términos, tarifas, cotización | Opus / alto | 9w-0 |
| 9w-2 | Dinero: libro, saldo, cuentas, cargos separados, pagos | Opus / alto | 9w-1 |
| 9w-3 | Base: tramos, Envíos, Mandao, códigos, link | Opus / alto | 9w-1 |
| 9w-4 | Despacho por tramos | Opus / alto | 9w-1, 9w-3 |
| 9w-5 | Documentos y antecedentes | Opus / alto | 9w-1, Paquete AZ #2 |
| 9w-6 | Llamada oculta | Opus / medio | 9w-3, Paquete AZ #1 |
| 9w-7 | App del Repartidor: turno, oferta, pedido, «Entregado» | Sonnet / medio | 9w-4 |
| 9w-8 | App del Repartidor: Ganancias y Cuenta | Sonnet / medio | 9w-2, 9w-5 |
| 9w-9 | Super Admin: Tarifas (con diseño) y lo demás | Sonnet / medio (lo que mueve dinero: Opus) | 9w-1, 9w-2, 9w-4, 9w-5 |
| 9w-10 | Panel del negocio | Sonnet / medio | **diseño**, 9w-3, 9w-4 |
| 9w-11 | Cliente: Mandao, link y seguimiento (con diseño) | Sonnet / medio | 9w-2, 9w-3, 9w-4, 9w-6 |
| 9w-12 | Cierre: triángulo, legales, ayuda, confirmación | Fable | todos |

En paralelo (hasta 4 encargos, cada uno con su base y su puerto): tras 9w-1, van juntos 9w-2 y 9w-3; tras ellos, 9w-4, 9w-5 y 9w-6; las
pantallas 9w-7, 9w-8, 9w-11 y Tarifas (9w-9) a la vez, siempre **después** de los datos y el dinero de Opus. Un solo dueño por archivo: `lib/repartidor-ofertas.ts` es de 9w-4 y de nadie más mientras dure.

### 9w-0 · Documentos, LAUNCH y preguntas legales — Haiku / bajo (el guardián lo toca Opus)
**Qué:** `launchConDestino` hoy solo admite destinos `9b…9v`: se amplía a `9w` (cambio de guardián = sensible, va solo y se ve correr entero).
La línea de LAUNCH «Repartidores de To'Latino» (DA-03) y la de la llamada vuelven a pendientes con destino `9w-N`. Una línea por cada pieza de
este plan. Las preguntas de §3.9 entran a `docs/legal/para-el-abogado.md` y `para-el-contador.md` (ES/EN) y a `PAQUETE-TERCEROS.md`.
**No toca:** código de la app. **Hecho:** guardianes sin fallos; cada pieza de §0 tiene su línea con destino.

### 9w-1 · Base: persona, fuentes, términos, tarifas, cotización — Opus / alto
**Qué:** §2.1 y §2.3. `driver_profiles`, `delivery_drivers` con `kind` y `business_id` nulo, `driver_terms`, tarifas versionadas, zonas, picos,
`delivery_quotes` y la función de cotización (SQL o servidor, una sola), con la ruta de OSRM. Semilla solo de pruebas (tarifa de Hazleton del
prototipo). **No toca:** pantallas.
**Guardianes:** `repartidorSinNegocioSupuesto` (ninguna consulta ni política asume `business_id` no nulo en `delivery_drivers`) ·
`tarifaSoloInsercion` y `tarifaConMotivo` · `cotizacionManda` (ningún cobro ni asiento calcula un monto: lo lee de la cotización) ·
`millasDelServidor` (la distancia nunca viene del cliente).
**Al revés:** `alrevesTarifas` (editar o borrar una tarifa falla; una tarifa nueva no mueve una cotización hecha; el mínimo se aplica sin la
propina; un fijo no ve los términos de otro; un independiente no aparece en el equipo de ningún negocio).
**Hecho:** la cotización del servidor da, centavo a centavo, los mismos números que `quote()` del prototipo en una tabla de 20 casos.

### 9w-2 · Dinero — Opus / alto
**Qué:** §2.5 y §3. Libro, saldo derivado, cuentas Express de personas, cargos y transferencias separadas con el simulador (`sim_intents` crece),
retener / cobrar / liberar por tramo, propina, pago del lunes, «Cobrar ahora», fallidos, pausa, conciliación. **No toca:** el camino de cobro
de los pedidos que no usan independientes.
**Guardianes:** `libroRepartidorSoloInsercion` · `saldoEsElLibro` (no existe una columna de saldo escribible) · `propinaIntegra` ·
`pagoRepartidorUnaVez` (idempotencia por semana y por asiento) · `cobrarAhoraNoSobregira` · `sinRepartidorSinCobro` · el guardián de Dinero
suma libro ↔ Stripe · Costos suma Connect.
**Al revés:** `alrevesLibro` (doble webhook, doble toque en «Cobrar ahora», dos barridos del lunes a la vez, cobrar con disputa abierta, saldo
de otro, asiento sin tramo, propina con comisión, devolución después de pagar al repartidor).
**Hecho:** una semana simulada con 200 tramos cuadra a cero entre cobros, libro, transferencias y pagos; revisado por Fable.

### 9w-3 · Base: tramos, Envíos, Mandao, códigos, link — Opus / alto
**Qué:** §2.4: `operations.kind`, `shipments`, `shipment_parties`, `delivery_legs`, eventos, códigos por tramo, pruebas por tramo,
`shipment_links`, `mandao_recurrences`, prohibidos y valor declarado en el servidor, RLS. **No toca:** el despacho. **Lo deja 9w-1:** atar la
cotización al tramo es la única escritura de `delivery_quotes` (`leg_id`, una vez); la retención de las atadas (9w-12) tendrá que tocar
`delivery_quotes_antes` con su migración.
**Guardianes:** `tramoConEstadoValido` (la máquina de estados vive en la base) · `telefonoNuncaSale` (ningún DTO ni aviso lleva un teléfono de
`shipment_parties` o de un usuario) · `linkSoloHash`, `linkVence`, `linkUnaAccion` · `envioConProhibidosAceptados` · `fotoDeEnvioPrivada`.
**Al revés:** `alrevesEnvios` (abrir el link vencido, en otro dispositivo, dos veces la acción; leer el envío de otro negocio; ver la dirección
antes de aceptar; adivinar el código: bloqueo al quinto; cerrar un tramo sin prueba; valor declarado por encima del tope).
**Hecho:** los seis tipos (llevar, recoger, ida y vuelta; mandar, traer, entre dos personas; con y sin vuelta) recorren todos sus estados por API con sus cobros.

### 9w-4 · Despacho por tramos — Opus / alto
**Qué:** §4. Candidatos, orden, rondas, vencimiento en el servidor, un solo dueño, reasignar, tramo 2, programados, posición del conectado,
«nadie lo toma». Decide si lo de 0144 se muda a tramos (recomendado) y deja `operations.driver_id` derivado. Quita todo rastro de `uber`.
**Guardianes:** `tramoUnSoloDueno` · `ofertaVenceEnServidor` · `independienteConPapeles` (el despacho solo llama a `driver_puede_recibir_indep`) ·
`sinFlotaExterna` · `posicionSinHistorial` · `rechazarNoSanciona`.
**Al revés:** `alrevesDespacho` (50 aceptaciones a la vez; aceptar vencida; aceptar con seguro vencido; aceptar la de otro; soltar después de
recoger; tramo 2 antes del 1; reloj del teléfono adelantado; sin conexión con tramo ya reasignado).
**Hecho:** punta a punta con tres repartidores simulados (fijo, independiente, los dos) y la búsqueda que se agota y devuelve.

### 9w-5 · Documentos y antecedentes — Opus / alto
**Qué:** §2.2 y §5.5: subida privada, revisión, vencimientos, pausa automática, integración del proveedor con simulador, webhooks firmados,
decisión adversa con su reloj, purga. **Necesita:** Paquete AZ #2 para lo real; el simulador alcanza para construir.
**Guardianes:** `documentoVencidoNoRecibe` · `antecedentesSinDatoSensible` (ninguna columna ni registro guarda SSN, nacimiento o reporte) ·
`consentimientoAntesDePedir` · `adversaEnDosPasos` · `documentoNuncaPublico`.
**Al revés:** `alrevesPapeles` (activar sin consentimiento; `consider` aprobado por regla; saltar la espera; leer el documento de otro; URL
firmada vencida; webhook repetido o sin firma).
**Hecho:** una persona simulada pasa de «solicitando» a «activa», vence su seguro, se pausa sola y vuelve al subir el nuevo.

### 9w-6 · Llamada oculta — Opus / medio
**Qué:** §5.1 con simulador de Telnyx; interruptor; Costos. **Guardianes:** `llamadaSoloConTramoActivo` · `llamadaSinNumeros` ·
`llamadaSinGrabar` · `nuncaAlNumeroReal`. **Al revés:** `alrevesLlamada` (llamar tras entregar; con el intento de otro; sin intento; número
desconocido; ráfaga). **Hecho:** llamada real de prueba entre dos teléfonos en el sandbox cuando llegue el Paquete AZ #1; antes, el simulador.

### 9w-7 · App del Repartidor: turno, oferta, pedido, «Entregado» — Sonnet / medio
**Qué:** las pantallas de R-001 de `offline` a `done` y sus hojas, sobre `Repartidor.tsx` y lo que ya existe; ES/EN; 9 estados; sin conexión.
**No toca:** servidor de dinero ni migraciones. **Guardianes:** los de textos, 44 px, visual y accesibilidad ya existentes; `ofertaDiceCuantoPaga`
(toda oferta muestra pago, millas y zona antes de aceptar). **Pruebas:** e2e `dlv9w7` por los 13 momentos del tablero `Main.dc.html`.
**Hecho:** captura real de los 13 momentos en teléfono contra el tablero; en computadora no aplica (la app es solo teléfono) y se dice.

### 9w-8 · App del Repartidor: Ganancias y Cuenta — Sonnet / medio
**Qué:** Ganancias (hoy, semana, por negocio, saldo, «Cobrar ahora», viajes) y Cuenta (dónde trabajo, invitación con términos, documentos,
cobros). El alta del independiente y lo demás sin diseño (§6.1) **espera**. **Pruebas:** e2e `dlv9w8`. **Hecho:** capturas; el saldo en pantalla
es el del libro en tres escenarios (sin viajes, con pago en tránsito, con pago fallido).

### 9w-9 · Super Admin — Sonnet / medio (tarifas y pagos: Opus revisa)
**Qué:** **Tarifas** según `Tarifas-Admin.dc.html` (puede empezar al cerrar 9w-1) y el resto de §6.5 con piezas del admin existentes.
**Guardianes:** triángulo (cada interruptor y cada tarifa tiene su efecto probado) · `adminDineroConMotivo` · `simuladorEsLaCotizacion` (el
simulador de Tarifas llama a la misma función que cotiza de verdad: no hay una segunda cuenta en el cliente).
**Hecho:** captura en computadora y en teléfono contra el tablero; cambiar la tarifa cambia la siguiente cotización y no las anteriores.
**Lo que deja 9w-1 para aquí:** (1) una hora pico que cruza la medianoche (p. ej. 10 PM–2 AM) hoy no cabe: la base exige `ends > starts`; la
pantalla la parte en dos ventanas (10 PM–12 AM del día y 12–2 AM del día siguiente) o se cambia la regla con su migración; (2) la pantalla pide
`ultimaTarifa` al abrir y se la pasa a `nuevaTarifa` (si otra persona cambió la tarifa entretanto, no se pisa: pide volver a abrirla);
(3) el estado del «mal tiempo» se lee con `mal_tiempo_en` (la decisión más nueva que cubre el momento), el mismo que usa la cotización;
(4) si el formulario enseña un ejemplo calculado con los montos que se están editando, su archivo se añade a `FORMULARIOS` del guardián
`cotizacionManda` (hoy vacía), con su porqué; nombrar o mostrar los montos ya está permitido; (5) con una tarifa programada, la pantalla ofrece
cambiar «a partir de» su fecha (`nuevaTarifa` rechaza empezar antes, con el mensaje ES/EN).

### 9w-10 · Panel del negocio — Sonnet / medio · **espera diseño**
**Qué:** §6.3. **Hecho:** capturas en teléfono y computadora; un Envío de ida y vuelta completo desde el panel.

### 9w-11 · Cliente: Mandao, link y seguimiento — Sonnet / medio · con diseño (R-002)
**Qué:** §6.2 y §5.3: inicio de Mandao, asistente de 5 pasos, «tu gente», seguimiento, cada semana, calificar y propina, el link en sus dos
usos, y El Compa que prellena. Teléfono y computadora (`narrow`). ES/EN; 9 estados. **No toca:** cobros, despacho ni migraciones (los llama).
**Guardianes:** `mandaoPrecioDelServidor` (la pantalla no calcula ni el viaje ni el total: enseña la cotización) · `mandaoLejosNoSePide` (el
servidor rechaza lo que pasa de la distancia máxima, no solo la pantalla) · `compaSoloPrellena` · `linkSinSesion` (el link no deja nada en una
cuenta ni lee de ella) · textos, 44 px, visual y accesibilidad.
**Al revés:** `alrevesMandaoCliente` (pagar un precio viejo tras un cambio de tarifa; pedir sin «Acepto»; «entre» con el mismo origen y destino
o sin dirección de origen; repetir cada semana uno que no está programado; cancelar gratis con repartidor en camino; calificar dos veces; ver
el Mandao de otra persona).
**Pruebas:** e2e `mdo9w11` con los tres teléfonos de `Mandao.dc.html` (quien pide, el link, el repartidor) viendo lo mismo al momento.
**Hecho:** capturas en teléfono y computadora contra los tableros; un Mandao con vuelta entre dos teléfonos reales, uno sin cuenta.

### 9w-12 · Cierre — Fable
Triángulo en las cuatro puntas · casos límite de §3.6 · revisión de seguridad de todo lo de dinero, permisos y datos personales · respuestas del
abogado y del contador aplicadas · `docs/ayuda/` ES/EN: `repartidor-independiente`, `repartidor-ganancias-y-pagos`, `repartidor-documentos`,
`envios-del-negocio`, `mandao`, `link-de-entrega`, `llamar-sin-ver-el-numero`, `admin-tarifas-de-reparto`, `admin-pagos-a-repartidores`, y las
que cambian (`repartidor`, `panel-entrega`, `admin-repartidores`) · declaración de datos de las tiendas · lista de REVISION para el fundador ·
retención de las `delivery_quotes` atadas a un tramo (siguen la del tramo; las que nunca fueron tramo ya las purga 9w-1: `cotizacion_purgar` desde el barrido, a los `ubic_retener_dias`, vacía recogida y entrega una vez; el origen del repartidor no se guarda nunca). Ojo: purgar las atadas exige tocar el trigger `delivery_quotes_antes` (hoy solo deja atar el tramo y la purga de las que nunca fueron tramo), con su migración, su caso al revés y el guardián tarifaSoloInsercion al día · confirmación completa. **Hecho:** LAUNCH sin líneas `9w` pendientes, o cada una apagada por su interruptor con la decisión del fundador.

---

## 9. Choques con documentos existentes (resueltos en este mismo cambio)

| Documento | Decía | Queda |
|---|---|---|
| `docs/DECISIONES.md` B | «To'Latino Repartidor (repartidor del negocio)» | Nota en B que remite a AZ; fila AZ añadida |
| `docs/PLAN.md` §8 y §9 | Lista cerrada sin voz ni antecedentes | Suma la voz de Telnyx y la verificación de antecedentes (AZ); §9 suma las dos cuentas |
| `docs/diseno/plan/apps-delivery-checkin.md` | «Nunca se pide licencia»; «Entrega To' Latino» para v1.1; Uber/DoorDash como método | Notas AZ en el estado, §1.0, §1.2, Parte 3 y la duda de la licencia (resuelta) |
| `docs/diseno/plan/CLAUDE-plan.md` | «Repartidores: nunca se pide licencia» | Vale para el fijo; el independiente sí (AZ). «Nunca papeles» de negocios y vecinos no cambia |
| `docs/diseno/plan/fase9-apertura.md` §3.9, §6 #20 y su tabla | Repartidores de To'Latino y llamada oculta fuera de la apertura | Notas AZ: entran antes de abrir; Uber Direct sigue fuera |
| `docs/DESPUES-DE-ABRIR.md` DA-03 y párrafo final | «Más adelante» | Nota AZ. La línea vuelve a LAUNCH en 9w-0 (hace falta ampliar el guardián; no se toca aquí) |
| `docs/diseno/entrega/solo-prototipo.md` | Número oculto «(Twilio)» que dura unos minutos después de entregar | Telnyx y solo con el pedido activo (AZ) |

**No se tocó y por qué:** `docs/LAUNCH-CHECKLIST.md` (sus destinos los valida un guardián que hoy no admite `9w`: es código, va en 9w-0) ·
`docs/legal/*` y `PAQUETE-TERCEROS.md` (sus líneas están atadas a LAUNCH: 9w-0) · `docs/ayuda/*` (documentan lo que existe; cambian al construir) ·
`modelo-datos.md` (se actualiza con cada migración, no antes).

---

## 10. Dudas para el fundador (las que cambian el producto), con mi recomendación

1. **La propina del fijo.** AZ dice que es 100 % del repartidor, pero hoy la propina con tarjeta de un pedido con fijo va al negocio, que le
   paga fuera de la app. **Recomiendo:** si el fijo tiene su banco conectado, su propina le llega directo por To'Latino; si no, sigue yendo al
   negocio y los dos la ven marcada como suya. El «pago del fijo por To'Latino» del prototipo queda para después de abrir.
2. **Lo que paga el cliente cuando lo lleva un independiente.** Tarifas (R-002) pone un cargo de delivery y un «cargo de servicio» del 10 %.
   Dos preguntas: (a) ¿ese 10 % es un cargo **nuevo al cliente**, además del 10 % que ya paga el negocio? **Recomiendo que no:** que sea la
   comisión de siempre, para no cobrar dos veces y no quedar más caros que el líder. (b) Al pagar no se sabe quién lo llevará. **Recomiendo:**
   el negocio elige en su panel «lo lleva mi equipo» (el cliente paga el envío del negocio; si un día cae a independientes, la diferencia la
   cubre el negocio, que la ve antes) o «lo lleva To'Latino» (el cliente paga el cargo de la tarifa).
3. **Quién puede ser independiente y quién paga sus antecedentes.** **Recomiendo:** paga To'Latino, al final del alta (con documentos y
   banco ya aprobados, para no pagar por quien no llega). Solo con carro o moto en la apertura (el diseño pide licencia y seguro del carro);
   bici y a pie, solo como fijo de un negocio, sin papeles, como hoy. El servicio y Stripe piden número fiscal: quien no lo tenga no puede ser
   independiente, pero sí fijo. Esto pesa en nuestra comunidad: lo confirma el abogado antes de escribir un solo texto.
4. **«Cobrar ahora» a $0.50.** Con saldos de más de $50 To'Latino pierde en cada cobro. **Recomiendo:** $0.50 hasta $50 y 1 % por encima,
   saldo mínimo de $5 y hasta dos veces al día; todo ajustable en Tarifas.
5. **Seguro.** La póliza personal del repartidor casi nunca cubre repartir. **Recomiendo:** pedir cotización antes de abrir y decidir con el
   abogado; es un costo mensual nuevo que hoy no está en PLAN §8. Sin esa respuesta no encendería independientes en producción.
6. **Apple Pay.** El pago de Mandao y del link enseña «Visa» y «Apple Pay». Apple Pay y Google Pay están hoy para después de abrir (DA-22).
   **Recomiendo:** abrir con tarjeta guardada y dejar Apple Pay donde está; si lo quieres antes, es un bloque aparte de pagos.
7. **Valor de lo que se manda.** La distancia ya la decidiste (la tarifa). Falta el tope de valor: el diseño no lo trae. **Recomiendo:** hasta
   $100 declarados, sin seguro, dicho en el paso 3; y las recetas de farmacia de Envíos fuera hasta que responda el abogado.
8. **Cuánto se busca y qué pasa si nadie recibe.** **Recomiendo:** 15 minutos de búsqueda y se devuelve; si ya se recogió y nadie recibe, 5
   minutos y vuelve al origen, con la vuelta pagada al repartidor por quien lo pidió.

**Decisiones menores que tomé y van a REVISION** (no detienen nada): el chat con el repartidor es de texto corto y sin teléfonos; quien pide no
ve el número de casa que la otra persona puso en el link; los campos de tarifa que el diseño no trae van a Configuración › Reparto; la app del
repartidor se construye con el sistema actual aunque R-001 diga que no está en el estilo nuevo.
