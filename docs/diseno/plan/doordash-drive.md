# DoorDash Drive de respaldo (decisión BN, 11 dic) — plan del bloque 9dd

> **Estado: PLAN, sin construir.** Manda `docs/DECISIONES.md` BN (que cambia AZ en dos puntos). Este documento dice qué se construye, cómo, en
> qué orden y cómo se comprueba. Nada de lo que sigue existe todavía en el código, salvo lo que se cita con su archivo y se **reusa**.
> **Fuentes de la API:** §2 se reescribió en 9dd-1 (11 dic) leyendo la referencia **oficial** (`developer.doordash.com`, especificación OpenAPI
> 2.1.59, guías y términos Drive v2; lista en «Fuentes»). Lo que cambió respecto del borrador va marcado **[cambió]**. No se pudieron leer: la
> «Refunds Matrix» (enlace a un documento privado de Google) ni las páginas de `help.doordash.com` (Drive Addendum, artículos prohibidos), que
> la red del entorno no permite; lo que dependa de ellas sigue **[verificar]**.
> Nombre del bloque: **9dd** (DoorDash Drive). Las líneas de LAUNCH llevan destino `9dd-N` (el guardián `launchConDestino` se amplía en 9dd-0).

---

## 0. En una página

**Qué cambia (BN):**
1. Un pedido de comida o de mercado con delivery lo lleva **el repartidor del negocio** (lo de hoy: 0035, 0144, `lib/repartidor-ofertas.ts › ofrecer`).
2. Si el negocio **no tiene repartidor propio disponible** (no tiene equipo, nadie está en línea, o nadie aceptó la oferta a tiempo) **o el negocio
   eligió «Lo lleva DoorDash»**, el pedido lo lleva **DoorDash Drive** por su API directa: cotizar, aceptar, seguir por webhooks, entregar.
3. El **repartidor independiente de To'Latino, Envíos y Mandao** quedan **apagados con su interruptor** hasta la segunda etapa. No se borran, no se
   desarman, no reciben trabajo nuevo; lo terminado sube y sus pruebas siguen corriendo en el CI.
4. **El costo de la entrega** lo reparte el negocio en su panel (cargo fijo al cliente y el negocio cubre la diferencia, o gratis/rebajado desde un
   monto), dentro de los límites que pone el Super Admin por ciudad. **El precio siempre lo pone el servidor** y queda congelado.
5. **To'Latino es el cliente de DoorDash** (una sola cuenta de Drive, la de Tolatino LLC). DoorDash le factura a To'Latino; To'Latino lo recupera del
   pedido: lo que paga el cliente por la entrega + lo que cubre el negocio, descontado **del mismo pedido** en Stripe Connect.

**Qué hay hoy que sirve (se reusa, no se duplica):**
- `delivery_settings.who` (`team · external`) y `external_app` (`doordash · uber_eats · other`): hoy «app externa» es **manual** (el negocio pide el
  repartidor en otra app, pega el enlace en `details.tracking` y marca «Va en camino» / «Entregado»). Drive conectado es otra cosa y no lo pisa.
- `delivery_settings.fallback` (`independent · wait`, 0271) y el guardián `sinFlotaExterna`: se amplían con `drive` (§6).
- El patrón de **quién paga el viaje** de 0312–0313 (`delivery_payer_rules` versionada, reparto **congelado** en `operation_trip_splits`,
  `business_trip_ledger` solo inserción, `devolverViaje`, `viajesDeLaSemana`, `arrastreDeViajes`): Drive usa la misma idea con sus tablas (§8).
- El patrón de **terceros con simulador y candado** (`lib/voz-proveedor.ts`, `lib/antecedentes-proveedor.ts`, `scripts/proveedores-sim/sim.cjs`,
  `lib/origen-pruebas.ts`, `infra/comun/secretos.json` con «prohibida», el llavero del Super Admin `lib/llaves-proveedores.ts`).
- La pasarela única de Stripe (`lib/pagos/pasarela.ts`: retener, `cobrar(pi, centavos, comision)` con `application_fee_amount`, devoluciones,
  reversos) y la conciliación (`lib/conciliacion.ts`, `admin/acciones-conciliacion.ts`).
- El seguimiento del cliente ya enseña «Lo entrega DoorDash · sigue el envío» con el enlace externo (`lib/pedir.ts`, `det.ext`, `det.tracking`).

**Lo que no hay y este plan construye:** el adaptador de Drive (servidor), su simulador, sus webhooks, la decisión «¿quién lo lleva?» en el
servidor, el reparto del costo por negocio con límites del admin, el libro de Drive, el recobro al negocio por Stripe, la conciliación diaria contra
DoorDash, el bloqueo de lo que Drive no lleva, el espejo en panel / cliente / Super Admin, y el apagado formal de la segunda etapa.

**Lo que puede mover la fecha de apertura**, por riesgo: (1) la cuenta de Drive **de producción** (DoorDash revisa la integración antes de dar
llaves de producción: Drive está en **acceso limitado** —primero se pide el acceso—, luego solicitud de producción, demo por Zoom de
30–60 min y respuesta «en 5–10 días» según su FAQ; §10); (2) que el abogado y el contador confirmen §4.10 (To'Latino como
comprador de la entrega y revendedor al negocio); (3) dos piezas de diseño que faltan (§1.5).

---

## 1. Cuándo entra Drive y qué ve cada quien (espejo y triángulo, regla 8)

### 1.1 La vara
| Pieza | Líder | Lo que el líder hace y aquí es obligatorio |
|---|---|---|
| Entrega por Drive desde el pedido propio | **Toast Delivery Services**, **Square Online**, **Olo Dispatch** (los tres usan Drive por detrás) | El restaurante decide si usa su equipo o la flota; fija cuánto paga el cliente; la cotización sale antes de confirmar; el cliente sigue al Dasher en el enlace; el restaurante ve el costo por pedido y en su liquidación; los reembolsos de la flota llegan solos |
| Respaldo automático | **Olo Dispatch** (cascada de proveedores), **Toast** | Si el equipo propio no está, la flota entra sin que el restaurante lo pida, con su regla y su tope |
| Seguimiento | DoorDash Drive (página de seguimiento de DoorDash) | Enlace sin instalar nada, Dasher con nombre y carro, hora estimada, prueba de entrega |

Donde To'Latino gana: un solo panel para equipo propio y Drive; el cliente nunca ve un precio distinto por quién lo lleva; todo en español; el negocio
ve **antes de aceptar** cuánto le costaría si cae a Drive.

### 1.2 La regla en el servidor (una función, nunca la pantalla)
`quienLleva(pedido)` en `lib/drive-despacho.ts` (nuevo), llamada por el despacho actual. Orden:
1. Interruptor de ciudad `reparto.drive` apagado → como hoy (equipo, o «nadie lo tomó» vuelve al panel). Nunca Drive.
2. `delivery_settings.who = 'external'` (app externa **manual**) → como hoy. Drive no se mete.
3. `delivery_settings.drive_mode` del negocio:
   - `off` → como hoy.
   - `always` («Lo lleva DoorDash siempre»): al aceptar el pedido (comida) o al marcar «Está listo» (mercado, `listoParaRepartoSql`), Drive.
   - `fallback` («DoorDash si mi equipo no puede», **de fábrica cuando el interruptor de ciudad se enciende y el negocio activa Drive**): primero la
     oferta al equipo (0144, `rep_auto_intentos`, `oferta_seg`). Si el negocio **no tiene ningún repartidor activo**, o **nadie está en línea**, o
     **nadie aceptó** al agotarse las ofertas → Drive. El negocio puede además tocar «Mandar con DoorDash» en un pedido concreto (acción manual).
4. Antes de pedir a Drive, el **filtro de lo que Drive no lleva** (§5) y el **tope del negocio** (§4.4). Si no pasa, el pedido vuelve al panel con
   «Nadie lo tomó: entrégalo tú, cámbialo a recoger o cancélalo» (lo que ya existe), nunca se manda a Drive.
5. `delivery_settings.fallback` (0271) suma el valor `drive`. `independent` queda en la lista pero **sin efecto** mientras `reparto.independientes`
   esté apagado (ya es así: `flag_en_ciudad` lo corta), y el panel no lo ofrece (§7).

### 1.3 Qué ve el negocio (panel)
| Dónde | Qué | Estado del diseño |
|---|---|---|
| **Entrega › Quién entrega** (`app/panel/Entrega.tsx`) | Chips «Mi equipo» / «Una app externa» (lo de hoy) **+** bloque nuevo «DoorDash de respaldo»: apagado · si mi equipo no puede · siempre | Piezas existentes (`group`, `chips`, `note`) |
| **Entrega › Lo que paga el cliente con DoorDash** | Cargo al cliente (fijo), «gratis desde» (monto), «rebajado desde» (monto + cargo), tope que cubre el negocio por pedido, y una línea calculada **por el servidor**: «Un viaje de 2 mi cuesta hoy unos $8.00: el cliente paga $3.00, tú cubres $5.00» | `field`, `chips`, `kv`, `note`. El ejemplo lo calcula el servidor (guardián `drivePrecioDelServidor`) |
| **Pedidos › detalle** (`app/panel/Pedidos.tsx`) | «Lo lleva DoorDash» con estado en vivo (buscando Dasher, Dasher asignado con nombre corto, recogiendo, en camino, entregado, devuelto, cancelado), hora estimada de llegada al local, enlace de seguimiento, costo del viaje y lo que cubre, botón «Cancelar DoorDash» (con lo que cuesta cancelar según el estado) | `timeline`, `kv`, `acts`, `note` |
| **Pedidos › lista** | Etiqueta «DoorDash» en la fila | `Tag` |
| **Pedidos › antes de aceptar** | «Si lo lleva DoorDash: ~$8.00, cubres hasta $5.00» (de la cotización de prueba hecha al pedir, §2.3) | `note` |
| **Cobros › la semana** | Línea propia «Entregas DoorDash: N viajes, cubriste $X, te devolvimos $Y» (como `viajesDeLaSemana`) y el detalle por pedido | `rows`, `kv` |
| **Ayuda** | `docs/ayuda/panel-doordash-respaldo` | — |

### 1.4 Qué ve el cliente
- **Al pagar:** el **mismo** cargo de entrega que el negocio configuró, venga quien venga a llevarlo (no sabe todavía quién lo lleva; así lo hace
  Toast). Si la dirección está fuera de la cobertura de DoorDash **y** el negocio no tiene equipo: «Este negocio no llega a tu dirección. Pide
  pickup» (el mensaje de zona de hoy). La propina **se elige aquí, antes de pagar**, igual que hoy (15/18/20 % u otra); el texto dice «100 % para quien te lo lleva» (con Drive
  es requisito del descuento de DoorDash y no hay propina después, §4.6).
- **En el seguimiento** (`app/(app)/pedido/[num]`): «Lo lleva DoorDash» + nombre corto del Dasher y su carro (si DoorDash lo da) + hora estimada +
  botón «Seguir en el mapa» (el `tracking_url` de DoorDash, abre fuera) + pasos de la línea de tiempo + foto de entrega si DoorDash la manda
  (`dropoff_verification_image_url`, confirmado). Sin teléfono del Dasher: el contacto es por la página de DoorDash.
- **Si falla:** «DoorDash no pudo entregarlo» con lo que pasa (devuelto al negocio, reembolso o no según §4.8) y «Ayuda con este pedido» (lo de hoy).
- **Aviso honesto (privacidad):** al pagar, una línea corta «Si lo lleva DoorDash, recibe tu nombre, teléfono y dirección solo para entregarlo» y la
  entrada en Privacidad (§6.6 `tercerosDeclarados`).

### 1.5 Qué ve el Super Admin
- **Configuración › Interruptores** (`admin/SistemaFlags.tsx`): `reparto.drive` por ciudad (apagado de fábrica, también en producción).
- **Repartidores › DoorDash** (nuevo, con piezas del admin): por ciudad, **límites** versionados con motivo (§4.3): cargo mínimo al cliente, tope que
  un negocio puede cubrir por pedido, monto máximo del pedido, distancia máxima, categorías bloqueadas, cuántos minutos se espera al equipo antes de
  Drive; historial; estado de la conexión («Probar», como los demás proveedores).
- **Operación en vivo** (`admin/acciones-reparto-vivo.ts`): pedidos con Drive por estado; «Cancelar en DoorDash» y «Volver a pedir Dasher» con
  motivo y auditoría.
- **Negocio 360 › Dinero** (`N360Dinero.tsx`): costo de Drive por pedido, cubierto, recobrado, pendiente.
- **Dinero › DoorDash**: libro de Drive, recobros, créditos/reembolsos de DoorDash, **conciliación diaria** con sus diferencias, factura semanal.
- **Pausar Drive a un negocio** (motivo obligatorio): por abuso, por saldo negativo, por disputas.

### 1.6 Piezas del sistema de diseño y lo que hay que preguntar (regla 7)
Se compone con lo que ya existe: bloques del panel (`group`, `chips`, `field`, `note`, `kv`, `timeline`, `rows`, `acts`, `kpis`), `Tag`, `Button`,
`InfoCard`, `PaymentSummary`, `DeliveryPrefs`, `AdminBar` y las tablas del admin. **Se pregunta al fundador antes de construir** (captura → OK):
1. **El logo/la marca de DoorDash** en el seguimiento del cliente: ¿texto «DoorDash» sin logo (recomendado, no hay pieza ni permiso de marca) o
   pedir el kit de marca de DoorDash?
2. **La tarjeta de seguimiento «Lo lleva DoorDash»** en el pedido del cliente: hoy existe la de «app externa» con enlace; ¿basta con ella + la línea
   de tiempo (recomendado) o hace falta una pieza nueva con el Dasher y su carro?
3. **El ejemplo de costo** en Entrega (una fila `kv` calculada): ¿así, o una mini-tabla con 1, 3 y 5 millas?
Ninguna pantalla se conecta sin su captura en teléfono y computadora y el OK.

### 1.7 Cocinas de casa (decisión BP, 11 dic)
El fundador pidió que **todos los negocios usen la entrega disponible**, también quien cocina en casa. Cinco puntos:
1. **El código no filtra DoorDash por tipo de cocina.** `driveSePuede(pedido)` (§1.2, §5) no mira si el negocio cocina en casa; esa condición no es un motivo de rechazo.
2. **El negocio acepta en los términos que cumple las leyes de comida de su estado**, al activar la entrega. El texto de esa línea lo revisa el abogado (A-70).
3. **Interruptor del Super Admin «DoorDash para cocinas de casa»** (`reparto.drive_cocinas_casa`, por ciudad), **encendido de fábrica**. Si DoorDash o el abogado dicen que no, se apaga y esos negocios pasan a la siguiente entrega disponible: su repartidor; independientes y Mandao en la segunda etapa (§7).
4. **El negocio declara si cocina en casa** (dato del alta, con la pregunta «¿cocinas en casa?»; nunca las palabras «informal» ni «sin papeles»). Solo sirve para el interruptor y para los términos; no cambia cómo se ve el negocio en la página.
5. **Primera pregunta de la demo con DoorDash** (§10, paso 6): «¿aceptan vendedores de comida hecha en casa?». Al abogado, la ley de Pennsylvania (registro de la casa con el Departamento de Agricultura; comida con carne o que pide frío) y la línea de los términos (A-70).

Choque dicho al fundador antes de actuar: en Pennsylvania la comida con carne o que pide frío normalmente exige una cocina con licencia, y DoorDash puede no aceptarlo. Por eso el interruptor, y por eso nada se enciende en producción antes de la fase 9. Aparte, también el 11 dic: preguntar a DoorDash y al abogado si Drive sirve para **Mandao** (mandados entre personas, A-71); Mandao sigue en la segunda etapa (BN).

---

## 2. La API de Drive (v2) — todo en el servidor

> **Leída el 11 dic en la referencia oficial** (9dd-1): especificación OpenAPI 2.1.59 de `developer.doordash.com/en-US/api/drive` y las guías
> enlazadas en «Fuentes». Lo que cambió respecto del borrador va marcado **[cambió]**; lo que la documentación no dice queda **[no lo dice la doc]**.

### 2.1 Autenticación (confirmado)
- Credenciales del portal de desarrolladores: **`developer_id`**, **`key_id`**, **`signing_secret`** (base64url). Se firma un **JWT HS256** con el
  secreto **decodificado de base64url**; cabecera `{ alg: "HS256", typ: "JWT", "dd-ver": "DD-JWT-V1" }`; cuerpo `{ aud: "doordash", iss:
  developer_id, kid: key_id, iat, exp }`. `exp` **como mucho 30 min** después de `iat` (los ejemplos usan 5 min; el adaptador usa 5 min) e `iat`
  no puede ir en el futuro. Se manda como `Authorization: Bearer <jwt>`. Un JWT por proceso, renovado antes de vencer; nunca se registra.
- El portal **no vuelve a enseñar** el `signing_secret` después de crearlo: si se pierde, se crea otra llave (el fundador la pega en el llavero).
- **Dónde viven:** `DOORDASH_DEVELOPER_ID`, `DOORDASH_KEY_ID`, `DOORDASH_SIGNING_SECRET`, `DOORDASH_WEBHOOK_AUTH` en `infra/comun/secretos.json`
  con origen «sellado» y «llavero» (tipos `doordash_developer_id`, `doordash_key_id`, `doordash_signing_secret`, `doordash_webhook_auth`; el
  fundador las pega en Super Admin › Sistema › Integraciones › Proveedores; el valor nunca pasa por Claude ni por el chat). `DOORDASH_API_BASE` es
  «prohibida» (solo la dirección del simulador en pruebas, por `origenDePruebas`). Guardianes que lo vigilan: `secretoConDueno`,
  `llavesFueraDelRepo`, `llaveProveedorUnSoloLector`, `llaveProveedorSinFuga`, `proveedoresSimuladorAislado` y el nuevo `driveSimuladorAislado`.
- **Sandbox y producción usan la misma base** (`https://openapi.doordash.com`); lo que decide el entorno es **la llave** (llave de sandbox o de
  producción, creadas por separado en el portal). Dos juegos: sandbox en el llavero de pruebas, producción solo en el de producción. **[cambió]**
- **Modo** (como `modoVoz()`): `drive` (las tres llaves de la API) · `apagado` (falta alguna). En pruebas el adaptador habla con el simulador del CI
  por `DOORDASH_API_BASE`; en producción `TOLATINO_DRIVE_SIMULADOR=1` lanza error y `DOORDASH_API_BASE` no se lee. **[cambió]** El modo
  `simulador` *dentro* de la app (tabla `sim_drive` + «Avanzar entrega» para el sandbox sin cuenta) pasa a **9dd-3** (necesita migración y pantalla);
  con la cuenta de sandbox de DoorDash (Paquete §10 #1) el sandbox usa el **Delivery Simulator del portal**, que es lo oficial.
- **«Probar» en Integraciones:** `GET /drive/v2/deliveries/<id que no existe>` firmado: `404 unknown_delivery_id` = la llave sirve; `401` =
  rechazada; `403` = sin permiso. No crea nada ni cuesta. El secreto del webhook no se prueba con una llamada (lo prueba DoorDash al mandar).

### 2.2 Llamadas (base `https://openapi.doordash.com`, confirmadas)
| Paso | Llamada | Qué se manda / qué vuelve |
|---|---|---|
| Cotizar | `POST /drive/v2/quotes` | Obligatorios: `external_delivery_id` (patrón `[a-zA-Z0-9-._~]+`) y `dropoff_address`. Para restaurantes la guía de requisitos pide además `dropoff_address_components` y `dropoff_contact_given_name`; `pickup_*` (dirección, nombre, teléfono, instrucciones), `dropoff_phone_number`, `order_value`, `tip`, `pickup_time` **o** `dropoff_time`, `items` (recomendado), `action_if_undeliverable`, `contactless_dropoff`, `dropoff_contact_send_notifications` (por defecto **true**: DoorDash manda SMS al cliente), `locale` (`es-US` existe). Vuelve `delivery_status: "quote"`, `fee` (centavos), `fee_components[]` (suman `fee`), `tax` y `tax_components`, `currency`, `pickup_time_estimated`, `dropoff_time_estimated`, `tracking_url`, `support_reference`. **No trae `expires_at`** **[cambió]**: la validez es fija, **5 minutos** desde que se pidió (lo guarda el servidor al recibirla). Errores: 400 · 401 · 403 · **409** (id repetido) · **422** `invalid_delivery_parameters` con motivo `distance_too_long` · `pickup_address_not_in_coverage` · `delivery_address_not_in_coverage` · `outside_of_delivery_time` · 500 |
| Aceptar | `POST /drive/v2/quotes/{external_delivery_id}/accept` | Se pueden mandar `tip` y `dropoff_phone_number` (la especificación admite además `order_value`, teléfonos, instrucciones, nombres, `contactless_dropoff`, `action_if_undeliverable` e `items`). Pasados 5 min da error. **Aceptar dos veces da 409 `duplicate_delivery_id`; no devuelve la misma entrega** **[cambió]**: un 409 al aceptar se resuelve con `GET` del mismo id, nunca con otro intento |
| Crear directo | `POST /drive/v2/deliveries` | Sin cotización previa. No se usa (se recotiza siempre) |
| Leer | `GET /drive/v2/deliveries/{external_delivery_id}` | Estado, `fee`, `tip`, `tracking_url`, `support_reference`, `dasher_name` («John D.»), vehículo, horas estimadas y reales, `cancellation_reason`, `dropoff_verification_image_url`. 404 `unknown_delivery_id` si no existe |
| Cambiar | `PATCH /drive/v2/deliveries/{external_delivery_id}` | `tip` y otros campos **solo mientras se pueda**: responde 409/`UpdateNotAllowedError` con `delivery_picked_up`, `delivery_completed`, `delivery_cancelled`, `delivery_abandoned`, `delivery_creation_in_progress` o `update_window_closed`. **La propina no se puede subir después de entregar** **[cambió]** (§4.6) |
| Cancelar | `PUT /drive/v2/deliveries/{external_delivery_id}/cancel` | Cuerpo opcional `{ reason_code, should_create_return_delivery }`. **No se puede cancelar por API una vez asignado el Dasher** **[cambió]**: 409 `cancel_not_allowed` con `cancellation_window_closed`, `delivery_picked_up`, `delivery_completed`, `delivery_cancelled`, `delivery_abandoned`, `delivery_creation_in_progress` o `duplicate_request`. Después solo por el Merchant Portal o soporte de DoorDash (855-973-1040). Lo que cobra DoorDash al cancelar **[no lo dice la doc]**: lo fija la «Refunds Matrix» de los términos (no publicada; se pide al abrir la cuenta, §11) |
| Negocios y tiendas | `/developer/v1/businesses`, `/developer/v1/businesses/{id}/stores` | **[cambió]** La guía de requisitos lo pide **obligatorio para organizaciones con más de un local**: To'Latino (muchos negocios) debe dar de alta cada negocio como *store* y mandar `pickup_external_business_id` + `pickup_external_store_id`. Se suma a 9dd-3 (alta del negocio al activar Drive) y a §11 #8 |
| Otras | `POST /drive/v2/serviceability`, autocompletar dirección | Cobertura sin cotizar; útil al pedir (9dd-3) |

**Estados de la entrega** (enum de la API, confirmados): `quote · created · confirmed · enroute_to_pickup · arrived_at_pickup · picked_up ·
enroute_to_dropoff · arrived_at_dropoff · delivered · enroute_to_return · arrived_at_return · returned · cancelled`. **[cambió]** Una entrega
**puede volver a `created`** si el Dasher se desasigna antes de recoger: la máquina de estados admite ese único retroceso (`confirmed`,
`enroute_to_pickup` o `arrived_at_pickup` → `created`). `cancellation_reason` de la API: `cancelled_by_creator`, `failed_to_process_payment`,
`failed_to_assign_and_refunded`, `failed_to_pickup`, `failed_to_deliver`, `failed_to_return`; los webhooks traen una lista más larga
(`no_available_dashers`, `store_closed`, `too_late`, `cancel_by_dispatch`, `fraudulent_order`, …). Uno desconocido se guarda tal cual.

**Preguntas para la demo con DoorDash (A-72, nuevas; sin respuesta todavía):**
1. Cancelar una cotización nunca aceptada: ¿404 `unknown_delivery_id` o 409?
2. GET de una cotización sin aceptar: ¿`quote` o 404?
3. Cancelar una que ya está cancelada: ¿200 o 409, con `reason`?
4. ¿Algún 404 de la pasarela trae `code` `unknown_delivery_id`?
5. ¿Qué contesta un GET con llave válida de otra cuenta?
6. ¿Qué contesta una llave válida de otra cuenta: 404, 401 o 403?

### 2.3 Cuándo se cotiza
1. **Al pedir (checkout), cotización de prueba** si el negocio tiene Drive (`fallback` o `always`): confirma cobertura y da el costo estimado. No
   se acepta (no cuesta). Sirve para: (a) decirle al cliente «no llega» si DoorDash no cubre y el negocio no tiene equipo; (b) congelar en el pedido
   **el reparto estimado**. El `external_delivery_id` de prueba es distinto del real (`tl-q-<pedido>-<n>`). (Alternativa sin cotización:
   `POST /drive/v2/serviceability`, decide 9dd-3.)
2. **Al despachar, cotización real + aceptar** en la misma acción del servidor, con `external_delivery_id = tl-<ciudad>-<pedido>-<intento>` y la
   **propina que el cliente dejó al pagar** en `tip` (§4.6). Si el precio nuevo pasa el tope del negocio (§4.4), no se acepta: vuelve al panel.
3. Una cotización de más de 5 min **nunca** se acepta (el servidor cuenta desde que la recibió, con margen de 30 s); se recotiza (máx. 2 veces por
   intento; luego, panel).

### 2.4 Webhooks (confirmado, con cambios)
- Endpoint `POST /api/doordash/webhook` (ruta nueva, 9dd-3), HTTPS, cuerpo con tope (`lib/cuerpo-con-tope.ts`). Un endpoint por entorno del
  portal (Sandbox y Producción; el de Producción solo tras el acceso de producción).
- **DoorDash no firma el cuerpo (no hay HMAC):** se elige **Basic Auth** —DoorDash manda en `Authorization` **exactamente** el texto que uno
  escribe en el portal— u **OAuth** (client id, secret, URL del token y scope). Confirmado. Se usa **Basic Auth** con un valor largo al azar que
  genera el servidor (`DOORDASH_WEBHOOK_AUTH`, llavero). La regla de To'Latino es **más estricta que «webhook firmado»**:
  1. Se compara el encabezado completo con `DOORDASH_WEBHOOK_AUTH` **en tiempo constante**; sin llave o distinto → 401 y nada se lee.
  2. **El webhook nunca mueve dinero ni estado por sí solo:** es un aviso. El servidor lee el `external_delivery_id` (lista blanca), comprueba que
     existe en `drive_deliveries`, y **vuelve a pedir el estado a la API** (`GET`, con el JWT). Lo que mueve el pedido y el libro es la respuesta de
     la API. Una repetición o un cuerpo falso no hace nada.
  3. Se guarda el evento en `drive_events` (solo inserción) con `idem_key` = sha256(`external_delivery_id|event_name|created_at`): DoorDash manda
     cada evento **hasta 3 veces** (si no recibe 200) y **sin id propio** (confirmado). Un repetido se ignora.
  4. Llegan **desordenados**: el estado solo avanza por la máquina de la base, con el único retroceso que la API admite (→ `created`, §2.2).
  5. Respuesta 200 rápida (el trabajo pesado va al barrido). Los webhooks de **reembolso** existen pero **piden aprobación de DoorDash** y la API de
     reembolsos está **obsoleta**: los reembolsos se piden por soporte o correo dentro de 14 días **[cambió]** (§4.9).
- **Eventos que se atienden** (lista oficial de Drive): `DASHER_CONFIRMED`, `DASHER_CONFIRMED_PICKUP_ARRIVAL`, `DASHER_PICKED_UP`,
  `DASHER_CONFIRMED_DROPOFF_ARRIVAL`, `DASHER_DROPPED_OFF`, `DELIVERY_CANCELLED`; vuelta: `DELIVERY_RETURN_INITIALIZED`,
  `DASHER_CONFIRMED_RETURN_ARRIVAL`, `DELIVERY_RETURNED` (y `DELIVERY_CANCELLED` con `failed_to_return`); `DELIVERY_BATCHED`. Ubicación
  (`dasher_enroute_to_pickup/dropoff/return`, cada 30 s) **solo si se pide a DoorDash; no se pide**. **[cambió]** `DELIVERY_ATTEMPTED` y
  `DASHER_ENROUTE_TO_RETURN` **no son de Drive** (son de Parcel) y salen de la lista. Uno desconocido se guarda y no mueve nada.
- Campos útiles del cuerpo: `created_at`, `event_name`, `external_delivery_id`, `dasher_name`, vehículo, `tracking_url`, `support_reference`,
  `fee`, `tip`, `dropoff_verification_image_url`, `cancellation_reason`. La lectura es en lista blanca (el adaptador ya la trae: `leerWebhookDrive`).
- **Red de seguridad:** el barrido (cada minuto) lee de la API las entregas activas sin evento en 5 min.

### 2.5 Idempotencia, reintentos y límites (confirmado, con cifras)
- **`external_delivery_id` único por intento**, formado por el servidor. DoorDash responde **409** si se repite al cotizar, crear o aceptar: el
  adaptador lo trata como «ya existe» y hace `GET` del mismo id (nunca un id nuevo a ciegas). Guardián `driveIdempotente` (9dd-3).
- Antes de llamar, se escribe la fila `drive_deliveries` en `requesting` en su propia transacción; si el proceso cae, el barrido pregunta por ese
  id antes de reintentar.
- **Reintentos (patrón oficial):** 4xx **no** se reintenta (salvo 429); 429 → esperar ≥ 1 s; 5xx o red → espera exponencial con jitter, **3
  intentos entre 1 y 5 s**, nunca más de un reintento inmediato. Con el mismo id. Forma del error: `{ code, message, field_errors[] }`. Algunos
  errores llegan **después**, como estado (p. ej. `failed_to_process_payment`).
- **Límite: ~300 llamadas por 60 s** por cuenta (FAQ oficial). Una prueba de carga contra DoorDash se avisa a su soporte **3 días antes** (si no,
  pueden apagar la llave): el CI nunca prueba carga contra DoorDash, solo contra el simulador. El adaptador abre un circuito de 60 s ante un 429 o
  3 fallos 5xx seguidos y el despacho usa el camino de siempre (panel).
- Tiempo de espera por llamada: 8 s (AbortSignal).
- **Interruptor de emergencia:** apagar `reparto.drive` corta todo lo nuevo al instante; lo que ya está en DoorDash sigue hasta terminar.

### 2.6 Lo que los términos (Drive v2) y la guía de requisitos añaden (nuevo; va al abogado, §4.10)
- **Derecho de preferencia:** solo se ofrece una entrega a otro proveedor si la API dice que DoorDash no puede. Choca con la segunda etapa
  «independientes antes que Drive» (§7): lo decide el abogado/fundador antes de encender la segunda etapa.
- Los negocios deben aceptar los **Merchant Terms of Service** de DoorDash (por nuestros términos con ellos).
- Negocio y cliente deben **consentir** las notificaciones de DoorDash y del Dasher antes de pedir (TCPA): una línea en el checkout (9dd-7).
- **Seguros** exigidos a To'Latino: responsabilidad general $1M, umbrella $2M, Tech E&O/Cyber $3M, con DoorDash como asegurado adicional.
- DoorDash no puede usar los datos recibidos para marketing. Plazo 6 meses con renovación automática. Sin marca DoorDash en entregas de otra flota.
- La app debe enseñar al cliente `tracking_url`, estado, hora estimada, número de pedido y teléfono del negocio (si los SMS de DoorDash están
  apagados), y al negocio `support_reference`, `external_delivery_id`, horas e items. Flujo de cancelación visible. **Demo por Zoom** (30–60 min)
  antes del acceso de producción.
- **Reporting API** (`POST /dataexchange/v1/reports`: `DRIVE_INVOICE_TRANSACTIONS`, `DRIVE_OPS_DELIVERIES`, `DRIVE_SALES`) con acceso por ticket;
  la factura queda final el día hábil 1 del mes siguiente. Es la fuente de la conciliación (§4.9).

---

## 3. Simulador propio y su candado

- **`lib/drive-proveedor.ts`** — el **único** archivo que habla con Drive (como `voz-proveedor.ts`): JWT, llamadas, lectura en lista blanca de
  respuestas y webhooks, `modoDrive(): "drive" | "simulador" | "apagado"`. **CANDADO:** `ENTORNO === "produccion"` sin llaves → `apagado`; en
  producción el simulador no existe (`throw` si `TOLATINO_DRIVE_SIMULADOR=1`).
- **Simulador de pruebas:** se suma Drive a `scripts/proveedores-sim/sim.cjs` (escucha solo en 127.0.0.1, no lee el entorno, registra solo huellas)
  con puerto `provDoordash` en `pruebas/lib/puertos.cjs`, y `DOORDASH_API_BASE=http://127.0.0.1:$P_PROVDOORDASH` en `pruebas/servir/servir.sh`.
  **Hecho en 9dd-1**, imitando la API leída: valida el JWT HS256 (cabecera `dd-ver`, `aud`, `iss`, `kid`, `exp` ≤ 30 min, secreto en base64url),
  cotiza con la tarifa pública (**$9.75 hasta 5 mi + $0.75 por milla hasta 15; −$2.75 si la cuenta tiene la propina confirmada**, §4.6), vence
  cotizaciones a los 5 min (reloj que la prueba adelanta), da **409 al aceptar dos veces**, no deja cancelar después de `confirmed` (409
  `cancel_not_allowed`), no deja subir la propina después de recoger, avanza estados (incluido el retroceso a `created`) y **dispara webhooks** con
  el `Authorization` de prueba, **repetidos y desordenados** a pedido. Escenarios por dirección mágica: «sin cobertura» (422), «muy lejos» (422),
  «429», «500 dos veces y luego bien». Faltan para 9dd-3 (cuando exista el despacho que los usa): «sin Dasher», «devuelto», «retorno fallido»,
  «precio sube al recotizar».
- **Para el sandbox del servidor** (`tolatino-pruebas-1`), mientras no haya cuenta de Drive (**pasa a 9dd-3**: necesita migración y pantalla): el
  adaptador en modo `simulador` corre **dentro** de la app con una tabla `sim_drive` (como `sim_intents`) y un «Avanzar entrega» en Super Admin › DoorDash (solo sandbox) para que el fundador vea el
  flujo en el teléfono. Con la cuenta **sandbox de DoorDash** (Paquete §10 #1), el sandbox pasa a `drive` contra el sandbox real de DoorDash
  (que simula Dashers) y el simulador queda solo para el CI.
- **Guardián `driveSimuladorAislado`** (hecho en 9dd-1 con (2)–(5) y su al revés `alrevesDriveSimulador`; (1) llega con `sim_drive` en 9dd-3):
  (1) solo `lib/drive-proveedor.ts` toca `sim_drive`; (2) el candado de producción está;
  (3) `DOORDASH_API_BASE` es «prohibida» en `secretos.json` y solo se lee por `origenDePruebas`; (4) nada fuera de `pruebas/` y `scripts/` nombra
  `proveedores-sim`; (5) ningún `fetch` a `openapi.doordash.com` fuera de `drive-proveedor.ts`. Se suma a `proveedoresSimuladorAislado` y
  `simuladorDeDinero` (la tabla del simulador entra en su lista).

---

## 4. Dinero (lo más importante) — Opus escribe, otro modelo revisa (regla 14)

### 4.1 Quién paga a DoorDash
- **To'Latino** (Tolatino LLC) es el cliente de Drive: DoorDash le cobra por entrega aceptada (tarifa + propina + lo que corresponda) con su forma de
  pago del portal. **[cambió]** Términos v2: DoorDash **cobra la tarjeta del portal al crear cada entrega** (si la tarjeta falla, rechaza la
  entrega) o, **si DoorDash lo habilita**, factura **mensual** (entregas + propinas) con pago a 14 días; la página de precios dice que Drive se
  factura mensualmente al correo de facturas que se da al pedir producción. Recomendado: pedir factura mensual. Banco de la plataforma: Novo (BJ).
- To'Latino **lo recupera del pedido**, nunca de una cuenta aparte del negocio: el pedido ya es un cargo «destino» con `application_fee`
  (`lib/cobros.ts › retenerPedido/cobrarOperacion`). Por eso **no hace falta una cuenta de DoorDash por negocio** (duda §11 #8).

### 4.2 Cómo se reparte el costo (configurable por el negocio, con límites del admin)
**En el panel (por negocio, columnas nuevas de `delivery_settings`, o tabla versionada `business_drive_rules`, §8):**
- `drive_mode`: `off · fallback · always`.
- **Lo que paga el cliente** — una de:
  - `fixed`: cargo fijo (de fábrica, el mismo `fee_cents` del delivery del negocio: el cliente no ve diferencia entre equipo y Drive).
  - `free_over`: gratis desde un monto del pedido (el `free_over_cents` de hoy) y el fijo por debajo.
  - `reduced_over`: rebajado desde un monto (cargo menor desde X).
  - `full`: el cliente paga el costo real de Drive (cotizado al pedir y congelado; si al despachar sube, la diferencia la cubre el negocio).
- **Tope que cubre el negocio por pedido** (`drive_business_cap_cents`): si lo que le tocaría cubrir pasa el tope, no se manda a Drive (§4.4).
**En el Super Admin (por ciudad, versionado, solo inserción, con motivo — patrón `delivery_payer_rules`):**
- cargo mínimo al cliente con Drive (p. ej. $0, para permitir «gratis»), tope máximo que un negocio puede elegir cubrir ($0–$15), monto mínimo de
  pedido para Drive, valor máximo del pedido (§5), distancia máxima, minutos de espera al equipo antes de Drive, y el **cargo de servicio Drive**
  (§4.11) — de fábrica **$0**.
**Regla en la base:** el panel no puede guardar fuera de los límites vigentes de su ciudad (check en la función que guarda, no en la pantalla).

### 4.3 El precio lo pone el servidor y queda congelado
- Lo que paga el cliente por la entrega se calcula **al pedir** en `lib/pedir.ts` (donde hoy se calcula `envio`), con la regla del negocio vigente
  y, en modo `full`, la cotización de prueba de Drive. Queda en `operations.delivery_cents` (como hoy) **y** en `operation_drive_splits` (nuevo,
  solo inserción): regla usada, cotización de prueba, costo estimado, lo que paga el cliente, lo que cubriría el negocio. Ninguna entrada del
  teléfono trae montos (`dineroDelServidor` ya lo vigila en `pedir.ts`; se amplía a las acciones nuevas).
- **El cliente nunca paga más de lo que vio**, pase lo que pase después con DoorDash. Las variaciones son entre DoorDash, To'Latino y el negocio.

### 4.4 Al despachar: cotización real, tope y aceptar
1. Cotización real. **Costo real** `C = fee + tax` **[cambió]**: `fee` ya trae sus componentes (`fee_components[]` suman `fee`: distancia,
   cargo regulatorio —$2 en los estados que lo tienen, CA hoy—, pedido pequeño…) y `tax` viene aparte. La tarifa pública: **$9.75 hasta 5 mi +
   $0.75 por milla hasta 15**, menos **$2.75** con la propina confirmada (§4.6).
2. Lo que cubre el negocio `N = C − cliente` (puede ser 0 o negativo: si el cliente paga más de lo que cuesta —modo fijo alto— el sobrante es del
   negocio, se le suma en el mismo pedido; así lo hace Toast [verificar]).
3. Si `N > tope del negocio` → **no se acepta**; el pedido vuelve al panel: «DoorDash cuesta $X (tú cubres $Y, tu tope es $Z): ¿lo mandas igual,
   lo llevas tú, o lo cambias a recoger?». «Mandar igual» es un toque del negocio que deja asiento con su usuario (la cotización se rehace si venció).
4. Se acepta con la **propina** del pedido (§4.6). Se escribe el libro (§4.9) en la misma transacción que marca el pedido «lo lleva DoorDash».

### 4.5 Recobrar al negocio en Stripe Connect
Hoy el pedido con tarjeta se **retiene** al pedir y se **cobra** al aceptar (`cobrarOperacion`, con `application_fee_amount = comisión`). Drive
puede decidirse **después** de cobrar (fallback). Por eso, **un solo camino**, sea `always` o `fallback`:
- Al aceptar la cotización de Drive, To'Latino **revierte parte de la transferencia del pedido** al negocio (Transfer Reversal sobre la
  transferencia del cargo destino) por `R = cliente_entrega + N + propina` (todo lo de la entrega que hoy llegaba al negocio dentro del cargo, más lo
  que cubre). Idempotente por `drive-rev-<pedido>-<intento>`. Queda en `drive_recoveries` (solo inserción).
- Si `always` y el pedido aún no se cobró, la alternativa más limpia es subir `application_fee_amount` en la captura por `R` (sin reverso). Opus
  decide en 9dd-2 **una** de las dos con la cuenta de prueba de Stripe y deja el guardián `driveRecobroUnCamino`; mi recomendación: reverso siempre
  (un solo camino, sirve igual para `fallback`, y Stripe lo deja ver por pedido en el panel del negocio).
- **Saldo del negocio insuficiente** (ya se pagó al banco): el reverso deja saldo negativo en su cuenta Express; Stripe lo cubre de la plataforma
  y lo descuenta de lo siguiente (BJ: la plataforma asume saldos negativos). Se anota como `arrastre` (el de 0313) y el negocio lo ve en Cobros. Con
  arrastre por encima de un tope (Super Admin), **se pausa Drive a ese negocio** con aviso. [verificar con Stripe: reversos sobre transferencias de
  cargos destino ya pagadas].
- **Efectivo:** un pedido con pago en efectivo al entregar **nunca** va por Drive (`pay_cash_delivery` ya se apaga con app externa; aquí igual). En
  efectivo al recoger no hay entrega. Drive solo con tarjeta.

### 4.6 Propina 100 % al Dasher — **se pide al pagar** [cambió en 9dd-1]
- **Lo que dice la documentación oficial** (pricing, guía de propinas y términos v2 §2.3 «Tips»): si la app **deja al cliente dar propina** y pasa
  **el 100 %** a DoorDash por el campo `tip`, **y DoorDash lo confirma** (lo revisan en la demo de producción, o por soporte si ya se está en
  vivo), la tarifa baja **$2.75 por entrega**: **$9.75 → $7.00** hasta 5 millas (y $2.75 menos también pasadas las 5: el descuento es sobre la
  tarifa base de cada entrega, no solo las cortas). Condiciones: (a) hay que **mandar la propina real y el subtotal del pedido** (`tip` y
  `order_value`); (b) DoorDash **cobra las propinas** a To'Latino; (c) si se deja de ofrecer, **aviso por escrito 30 días antes**. **El descuento
  es de la cuenta (una vez confirmada), no de cada pedido**: la doc no dice que un pedido con propina $0 pierda el descuento [verificar con
  DoorDash en la demo]. La guía dice expresamente que la propina **se pide en el checkout, al pagar**.
- **Por eso:** la propina para el Dasher se ofrece **antes de pagar, en el checkout**, en todo pedido con delivery de un negocio con Drive
  (no se sabe al pagar si lo llevará el equipo o DoorDash: es la misma propina para quien lo lleve, como hoy). Si lo lleva DoorDash, va
  **entera** en `tip` al cotizar/aceptar. To'Latino la recobra en `R` y la paga a DoorDash; ninguna comisión la toca; el costo de la tarjeta sobre
  la propina lo absorbe To'Latino (como en 9w). Guardián `drivePropinaIntegra`.
- **Propina después de entregar: no existe con Drive.** `PATCH` no deja tocar `tip` después de recoger (`delivery_picked_up`,
  `delivery_completed`, `update_window_closed`). En pedidos que lleva DoorDash la pantalla de calificar **no ofrece propina** (nunca se cobra una
  propina que no llegue al Dasher). Antes de recoger sí se puede cambiar por `PATCH` (no se ofrece en la apertura).
- Si el pedido cae a Drive **después** de que la propina se iba a dar al repartidor del negocio, va a Drive: el repartidor que no lo llevó no la
  recibe.

### 4.7 Cancelaciones: quién paga según el estado
| Quién cancela | Estado en DoorDash | DoorDash cobra | Quién lo absorbe | El cliente |
|---|---|---|---|---|
| Cliente (solo mientras el negocio no aceptó: regla de hoy) | No se pidió aún | Nada | — | Se le suelta la retención |
| Negocio («no tengo eso», cierre) | Antes de Dasher asignado (`created`) | Se cancela por API (`PUT …/cancel`). Lo que cobra: Refunds Matrix [verificar, no publicada] | — | Devolución completa (lo de hoy) |
| Negocio | Dasher asignado o en camino | **[cambió]** La API **no deja cancelar** (409 `cancel_not_allowed`): solo por el Merchant Portal o soporte de DoorDash, por el equipo de To'Latino (cola de soporte); cobra la entrega completa [verificar en la matrix] | **El negocio** (ya está en `R`; no se le devuelve) | Devolución completa |
| To'Latino (admin, fraude, error nuestro) | Cualquiera | Lo que cobre | **To'Latino** (asiento `absorbed`) | Devolución completa |
| DoorDash (sin Dasher, `cancellation_reason` suyo) | — | Nada | — | Se intenta **una vez más** (nuevo intento) si quedan minutos de la ventana; si no, vuelve al panel «Nadie lo tomó» y, si el negocio cancela, devolución completa; a `N` y propina se les hace el reverso del reverso (se devuelven al negocio) |
| Cliente después de que el negocio aceptó | — | — | No se permite desde la app (como hoy); va a Ayuda | Según Ayuda |

### 4.8 Entrega fallida o devuelta
- **[cambió]** Términos v2: la vuelta cuesta **60 % de la tarifa** de esa entrega y **los perecederos no se devuelven**; sin
  `action_if_undeliverable`, el Dasher desecha el pedido. Para comida (Restaurantes) se manda `action_if_undeliverable = dispose` (no se paga una
  vuelta de comida que no se puede revender); `return_to_pickup` solo para Mercados no perecederos (lo decide 9dd-3 por categoría).
- **Culpa del cliente** (no contesta tras los intentos registrados por DoorDash, dirección mal): no se le devuelve la comida ni la entrega (como el
  líder); el costo de la vuelta lo absorbe **To'Latino** de su reserva de riesgo (duda §11 #4; alternativa: el negocio). Evidencia: los eventos de
  DoorDash con hora.
- **Culpa del Dasher o de DoorDash** (no llegó, dañado, faltó algo): se devuelve al cliente lo que diga Ayuda (camino de siempre,
  `devolverOperacion`), **sin esperar a DoorDash**; To'Latino reclama a DoorDash por su soporte (`support_reference`) y lo que DoorDash acredite
  entra al libro como `credit`. Al negocio se le devuelve lo que cubrió de esa entrega si DoorDash la acredita entera.
- `DELIVERY_CANCELLED` con `failed_to_return` (se perdió en la vuelta): caso a soporte (cola «entrega»), reclamo a DoorDash por el valor del pedido
  (`order_value`); al negocio se le paga su comida cuando DoorDash acredite (o To'Latino lo adelanta: duda §11 #5).

### 4.9 Libro (solo inserción) y conciliación diaria
- **`drive_ledger`** (solo inserción, nada se edita; una corrección es un asiento nuevo que cita al anterior): `city_id`, `business_id`,
  `operation_id`, `delivery_id`, `kind` (`fee` costo de la entrega · `tip` · `cancel_fee` · `return_fee` · `adjustment` · `credit` reembolso de
  DoorDash · `absorbed` lo que pone To'Latino · `invoice_payment` pago a DoorDash), `amount_cents` con signo, `idem_key` única, `source`
  (`api · webhook · report · staff`), `created_by`, nota.
- **`drive_recoveries`**: cada reverso/devolución con el negocio (id de Stripe, monto, estado). **Saldo con DoorDash = suma del libro**; con cada
  negocio = suma de recobros; ninguna columna escribible de saldo (guardián `driveLibroSoloInsercion`, como `saldoEsElLibro`).
- **Conciliación diaria** (barrido, como la de 0141 y la de Stripe): (1) libro ↔ reporte/factura de DoorDash por `external_delivery_id` (por API de
  reportes —**existe**: Reporting API `DRIVE_INVOICE_TRANSACTIONS`, acceso por ticket, §2.6—; mientras no la den, CSV del portal que el equipo sube
  en Dinero › DoorDash); los reembolsos se piden por soporte dentro de **14 días** (la API de reembolsos está obsoleta); (2) libro ↔ reversos de Stripe; (3) cada pedido
  entregado por Drive tiene exactamente un `fee`, una `tip` y un recobro. Las diferencias abren una alerta en Dinero (como `dinero-alertas.ts`) y no
  se «arreglan» solas: un asiento `adjustment` con motivo y quién.
- **Disputas (contracargos):** el cliente disputa con su banco → camino de `disputas.ts` de siempre; la evidencia suma los eventos de DoorDash y la
  foto/verificación de entrega. Si se pierde, lo absorbe la plataforma (BJ). DoorDash no entra en la disputa de la tarjeta.

### 4.10 Lo que confirman el abogado y el contador (se suma a `docs/legal/para-el-abogado.md` y `para-el-contador.md`, ES/EN)
**Abogado:** (1) To'Latino compra la entrega a DoorDash y la «revende» al negocio dentro del pedido: términos del negocio (anexo de Drive), aviso
de que la entrega la hace un tercero, responsabilidad por daño/pérdida; (2) compartir nombre, teléfono y dirección del cliente con DoorDash: texto
de Privacidad y si DoorDash puede mandarle SMS al cliente (TCPA); (3) alcohol (PLCB) y lo prohibido; (4) quién responde ante el cliente si el
Dasher falla; (5) el contrato de Drive (Merchant Terms + Drive Addendum) firmado por Tolatino LLC; (6) que To'Latino siga fuera de la figura de
transmisor de dinero con los reversos.
**Contador:** (1) ingreso de To'Latino: ¿el total de la entrega (bruto, con DoorDash como gasto) o solo el neto?; (2) impuesto de ventas de PA sobre
el cargo de entrega y sobre un cargo de servicio (§4.11); (3) 1099-K/1099-NEC: nada nuevo para el Dasher (lo maneja DoorDash), ¿y para el negocio?;
(4) la factura de DoorDash y su deducción.

### 4.11 El cargo de servicio al cliente — DECIDIDO (BO, 11 dic)
**Decisión del fundador:** 8 % del subtotal, mínimo $0.99, máximo $4.99, solo con tarjeta; $2 de pedido pequeño si el subtotal es menor de $12; sigue el 10 % de comisión al negocio. Todo por ciudad en el Super Admin y calculado en el servidor. El análisis de abajo queda como historia (recomendaba (a); el fundador eligió cobrar).

**Hoy no hay cargo de servicio al cliente.** Lo fijó BA (3 dic): el «10 % de servicio» de Tarifas **es la comisión que paga el negocio**, y la
comisión se cobra solo sobre pagos con tarjeta (`fee_rules` `ped` = 10 %, `lib/cobros.ts › comision`). El costo de Stripe (2.9 % + $0.30) lo absorbe
To'Latino de su comisión (BJ).

**Ejemplo:** pedido de **$21.19** de comida (subtotal), impuesto de PA 6 % = **$1.27**, cargo de entrega del negocio al cliente **$3.00** (el de
fábrica de `delivery_settings.fee_cents`), DoorDash Drive cuesta **$8.00**, sin propina (la propina pasa entera; solo le cuesta a To'Latino ~2.9 %
de ella en Stripe, $0.09 por cada $3). Comisión 10 % = **$2.12**. Stripe = 2.9 % del total + $0.30.

| Opción | El cliente paga | Stripe | **Le queda a To'Latino** | El negocio cubre de Drive | Al negocio le queda de la comida (de $21.19) |
|---|---|---|---|---|---|
| Referencia: pickup con tarjeta (sin entrega) | $22.46 | $0.95 | **$1.17** | — | $19.07 (90 %) |
| Referencia: delivery con su equipo (hoy) | $25.46 | $1.04 | **$1.08** | — (paga a su repartidor) | $19.07 + $3.00 de entrega |
| **(a) Sin cargo de servicio** | $25.46 | $1.04 | **$1.08** (2.12 + 3.00 + 5.00 − 8.00 − 1.04) | **$5.00** | $14.07 (66 %) |
| (a′) Igual, pero el negocio pasa todo al cliente (modo `full`: $8.00) | $30.46 | $1.18 | **$0.94** | $0 | $19.07 (90 %) |
| **(b1) Cargo de servicio $1.50 solo con Drive, aplicado a Drive** | $26.96 | $1.08 | **$1.04** | **$3.50** | $15.57 (73 %) |
| **(b2) Cargo de servicio $1.50 solo con Drive, se lo queda To'Latino** | $26.96 | $1.08 | **$2.54** | **$5.00** | $14.07 (66 %) |
| **(c) Cargo de servicio 5 % en todos los pedidos ($1.06), se lo queda To'Latino** — en el pedido con Drive | $26.52 | $1.07 | **$2.11** | **$5.00** | $14.07 (66 %) |
| (c) — el mismo cargo en un pedido de pickup | $23.52 | $0.98 | **$2.20** (antes $1.17) | — | $19.07 (90 %) |

Lectura: **con (a) To'Latino no pierde** en un pedido con Drive: gana lo mismo que con el equipo del negocio ($1.08), porque el costo de Drive lo
cubren cliente y negocio y el recobro sale del mismo pedido. Lo que sí pone To'Latino en (a) es el **riesgo**: cancelaciones que DoorDash cobra y no
se recobran, vueltas por culpa del cliente (§4.8), disputas perdidas, y ~2.9 % de Stripe sobre lo que el cliente paga de entrega. Si 3 de cada 100
entregas acaban en una pérdida de $8, son ~$0.24 por pedido con Drive: el margen lo aguanta. El que sufre en (a) es el **negocio** pequeño
(cubre $5 de $21: su costo efectivo sube de 10 % a 34 %); por eso el panel le deja pasar parte o todo al cliente (a′).

**Lo que hacen los grandes** [cifras de memoria, verificar antes de mostrarlas al fundador como dato]:
| Quién | Al negocio | Al cliente | Con flota |
|---|---|---|---|
| **DoorDash Marketplace** | Comisión 15 / 25 / 30 % (Basic / Plus / Premier) | Cargo de servicio ~10–15 % (con mínimo), cargo de entrega y de pedido pequeño | Su propia flota |
| **ChowNow** | Suscripción mensual, **sin comisión** | El restaurante fija el cargo de entrega; en su app de pedidos hay un cargo pequeño al comensal [verificar] | DoorDash Drive / Uber Direct; el restaurante cubre la diferencia |
| **Slice** (pizzerías) | Cargo fijo por pedido (~$2.25) | Cargo de servicio al cliente (~$1–2.50) [verificar] | Sobre todo el repartidor de la pizzería |
| **Toast** (Online Ordering + Delivery Services) | Software + procesamiento, **sin comisión** por pedido en línea; paga cada entrega de la flota | El restaurante fija el cargo de entrega; en la app Toast Takeout/Local hay un cargo de servicio al comensal [verificar] | DoorDash Drive por detrás |
Patrón: **quien no le cobra comisión al restaurante le cobra al cliente**; quien cobra comisión al restaurante y además al cliente es DoorDash
Marketplace, el más caro. To'Latino ya cobra comisión al negocio: un cargo de servicio en todos los pedidos (c) es cobrar dos veces (lo que BA evitó)
y deja a To'Latino al nivel de precio del que queremos ganar.

**Recomendación: (a) para abrir**, con el negocio decidiendo cuánto pasa al cliente (a′ disponible) y con el **cargo de servicio Drive construido
como límite del Super Admin por ciudad, de fábrica en $0** (apagado). Si los datos de las primeras semanas muestran negocios que apagan Drive por
el costo, se enciende **(b1)** —pequeño, solo en pedidos con Drive, y **aplicado a Drive** (baja lo que cubre el negocio), no como ganancia— sin
tocar código. **(b2) y (c) no**, antes de abrir: cobran dos veces y rompen el «más barato que el líder». Va a las preguntas (§11 #1).

---

## 5. Lo que DoorDash no lleva, y cómo se bloquea antes de cotizar

- **Lista** [verificar en el addendum de Drive y las políticas de artículos prohibidos de DoorDash]: alcohol (solo con habilitación aparte y
  verificación de edad: **no** en la apertura), tabaco y vapeadores, medicinas con receta, cannabis/CBD, armas y municiones, materiales peligrosos,
  dinero, tarjetas de regalo de alto valor, animales vivos, artículos de más de cierto peso/tamaño, y pedidos por encima de un **valor máximo**
  (`order_value` alto: tope en el Super Admin, de fábrica $300 [verificar el de DoorDash]).
- **Cómo se bloquea (servidor, antes de cotizar):**
  1. Por **categoría del negocio** (taxonomía de 17 categorías): solo Restaurantes y Mercados pueden activar Drive; licorerías, farmacias,
     tabaquerías no ven la opción (lista en la regla del admin, por ciudad).
  2. Por **artículo**: el menú y el catálogo del mercado suman una marca `restricted` (alcohol, tabaco, receta) —el mercado ya marca edad para
     alcohol/tabaco si existe [verificar en el catálogo]—; un pedido que trae un artículo marcado **nunca** va a Drive; si el negocio no tiene equipo,
     el checkout ofrece solo pickup para ese pedido («Este pedido lleva cerveza: solo para recoger»).
  3. Por **valor** y **distancia**: los límites del admin.
  4. La función `driveSePuede(pedido)` devuelve el motivo; la usan el checkout, el despacho y el panel (una sola). Guardián `driveNoLlevaProhibidos`
     con su al revés (un pedido con un artículo marcado, con valor alto o de una licorería no llega a `drive-proveedor.ts`).
- **Las cocinas de casa no entran en lo prohibido (BP, §1.7).** Las gobierna el interruptor `reparto.drive_cocinas_casa`, por ciudad, encendido de fábrica; no una categoría bloqueada ni una marca `restricted`.

---

## 6. Guardianes

### 6.1 `sinFlotaExterna` se ajusta, no se quita
Nuevo texto: **«La única flota de afuera es DoorDash Drive, por su adaptador (`lib/drive-proveedor.ts`), solo como respaldo del pedido de un
negocio (o por elección del negocio), y nunca para un tramo (Envíos, Mandao)».** Cambios:
1. `delivery_settings.fallback` admite exactamente `drive,independent,wait` (hoy `independent,wait`).
2. Las listas de `delivery_offers.audience` y `.phase` **no cambian** (Drive no es una oferta a repartidores).
3. La regex `FLOTA` sigue prohibiendo `uber direct`, `roadie`, `lyft`, `shipt`, `onfleet`, etc. en **todo** el despacho; `doordash[_ ]?drive`
   queda permitido **solo** en `lib/drive-proveedor.ts`, `lib/drive-despacho.ts`, `lib/drive-dinero.ts` y las migraciones `drive_*`, y prohibido en
   las funciones de tramos (`despacho_*`, `tramo_*`, `delivery_legs_*`), en `reparto-envios.ts`, `repartidor-ofertas.ts`, `mandao-*`.
4. Solo `drive-proveedor.ts` hace `fetch` a DoorDash; `repartidor-ofertas.ts` sigue sin red.
5. Ninguna tabla de tramos (`delivery_legs`) apunta a una entrega de Drive.
Es un cambio de guardián (sensible): va **solo**, se ve correr entero en la rama, y lo revisa un modelo distinto (AM, regla 14).

### 6.2 Guardianes nuevos (cada uno con su «al revés» en `pruebas/alreves/alrevesDrive*.cjs`)
| Guardián | Qué vigila | Al revés (debe fallar) |
|---|---|---|
| `driveAdaptadorUnico` | Solo `drive-proveedor.ts` llama a DoorDash y lee sus llaves | Un `fetch` a openapi.doordash.com desde otro archivo |
| `driveWebhookConLlave` | Comparación en tiempo constante del `Authorization`; sin llave nada entra; el webhook no mueve estado ni dinero sin el `GET` a la API | Webhook sin encabezado, con uno parecido, repetido 3 veces, desordenado, con un estado «delivered» falso que la API no confirma |
| `driveIdempotente` | `external_delivery_id` único por intento; fila escrita antes de llamar; reintento con el mismo id | Doble toque «Mandar con DoorDash», dos barridos a la vez, caída a mitad de llamada → una sola entrega y un solo cobro |
| `drivePrecioDelServidor` | Ningún monto de Drive viene del teléfono ni del panel; el ejemplo del panel lo calcula el servidor; el cliente paga lo congelado | Mandar `delivery_cents` desde el cliente; cambiar la regla del negocio y ver que un pedido hecho no cambia |
| `driveCotizacionVigente` | Nunca se acepta una cotización vencida; se recotiza; tope del negocio respetado | Aceptar a los 5 min 1 s; precio que sube por encima del tope |
| `driveSimuladorAislado` | §3 | Simulador en producción; `DOORDASH_API_BASE` en producción |
| `driveDatosMinimos` | Lo que sale a DoorDash es **lista blanca**: nombre y apellido corto del cliente, su teléfono, su dirección y apto, instrucciones de entrega; del negocio, nombre, dirección y teléfono público; `order_value`. **Nunca**: correo, id de usuario, historial, notas del pedido ajenas a la entrega, nombres de platos (salvo que el fundador lo decida, §11 #7) | Sumar `email` o `user_id` al cuerpo de la cotización |
| `driveLibroSoloInsercion` | `drive_ledger`, `drive_events`, `drive_recoveries`, `operation_drive_splits` sin update/delete; sin saldo escribible | `update drive_ledger`; un saldo guardado |
| `drivePropinaIntegra` | La propina del pedido va entera al campo `tip` y no entra en la comisión | Comisión sobre la propina; propina que no llega a `tip` |
| `driveRecobroUnCamino` | El recobro al negocio va por un solo camino (reverso) e idempotente | Dos reversos del mismo pedido; recobro sin entrega aceptada |
| `driveNoLlevaProhibidos` | §5 | Pedido con alcohol a Drive |
| `driveConciliado` | El barrido de conciliación existe y cada entrega `delivered` tiene `fee`, `tip` y recobro | Entrega entregada sin recobro |
| `segundaEtapaApagada` | §7 | Una migración o semilla que enciende `reparto.independientes`, `reparto.mandao` o `reparto.envios` |
| `tercerosDeclarados` (existente) | DoorDash entra a `docs/legal/terceros.json` (qué recibe) y a Privacidad ES/EN | — (ya tiene su al revés) |

---

## 7. Apagar el independiente y Mandao (segunda etapa)

**Interruptores que ya existen (todos apagados de fábrica y se quedan así):** `reparto.independientes` (0272), `reparto.envios` y `reparto.mandao`
(0270), `reparto.llamada_oculta` (0273), `reparto.chat_cliente` (0315), `repartidor.cobrar_ahora` (0269). `flag_en_ciudad` ya los corta en la base
(el despacho no ofrece a independientes sin `reparto.independientes`). **No hace falta un interruptor nuevo para apagarlos**; sí uno para Drive
(`reparto.drive`, por ciudad) y **un candado de etapa**:
- `platform_config.reparto_etapa` = `1` (nuevo; se cambia solo por migración con la decisión del fundador). Con etapa 1, el Super Admin enseña esos
  seis interruptores como **«Segunda etapa»** sin poder encenderlos (la acción del admin lo rechaza en el servidor, no solo la pantalla), y en
  producción no existen encendidos. Guardián `segundaEtapaApagada` (ninguna migración ni semilla los enciende; la acción los rechaza con etapa 1).
  En el **sandbox** el equipo puede encenderlos para probar (`ENTORNO=pruebas`), como hoy.

**Qué se esconde (con etapa 1, aunque alguien escriba la ruta):**
| Dónde | Ruta / pieza | Cómo |
|---|---|---|
| Cliente | `/mandao` (`app/(app)/mandao`), entrada de Mandao en Inicio y en El Compa (`mandao-compa.ts`) | Con el interruptor apagado la ruta responde «Pronto» (`PantallaPronto`), no el asistente |
| Sin cuenta | `/envio/...` y `/e/...` (links de Envíos y Mandao) | Link de una operación que no existe no se crea; uno viejo de pruebas no abre en producción |
| Panel | Envíos (`envios-panel.ts`), «Si no hay repartidor › Independientes», «Mandar a independientes» | No aparecen; `fallback = independent` se rechaza al guardar con etapa 1 |
| Repartidor | Alta del independiente (`alta-bloques.ts`), hoja «Recibir pedidos de · To'Latino», Ganancias de independiente, «Cobrar ahora» | La app enseña solo lo del fijo (lo de hoy) |
| Super Admin | Tarifas, Pagos a repartidores, colas de antecedentes, Envíos y Mandao | Visibles en solo lectura con la etiqueta «Segunda etapa» (para no perderlas de vista), sin acciones de dinero |
| Avisos y barridos | Barridos de Mandao, recurrencias, antecedentes, pagos del lunes a independientes | Corren y no encuentran nada (ya filtran por interruptor); no se quitan del cron |

**Qué se mantiene probado en CI aunque esté apagado:** todas las pruebas e2e y al revés de 9w (`dlv9w*`, `mdo9w*`, `env9w3`, `alrevesDespacho`,
`alrevesLibro`, `alrevesTramos`, `alrevesMandaoCliente`, `alrevesPapeles`, `alrevesLlamada`, etc.) siguen en `pruebas/reparto.json` y corren con los
interruptores **encendidos en su base de prueba** (como hoy). Todos los guardianes de 9w siguen (ninguno se afloja: regla 6). Se suma una prueba
`etapa1` que comprueba lo contrario con la base «como producción»: con etapa 1 nada de eso se ve ni se puede encender.

**Cómo se enciende en la segunda etapa:** decisión del fundador → migración que pone `reparto_etapa = 2` → el admin puede encender por ciudad →
seguir lo que queda de LAUNCH con destino `9w-*` (abogado y seguro del independiente, BA #4; Checkr real; diseños del panel de Envíos). Con
independientes encendidos, el orden del respaldo pasa a ser **equipo → independientes de To'Latino → DoorDash Drive** (Drive queda como último
recurso), con `fallback` en una lista ordenada por negocio.

---

## 8. Datos (regla 12)

**Migraciones: rango propuesto `0420–0429`.** Comprobado hoy (11 dic) en `packages/db/migrations` de esta rama y de todas las ramas locales y
worktrees: la más alta aplicada es 0392; 0396–0397 las usa `encargo-op1`; 0405–0409 están reservadas para COD; **0410–0429 libres**. Se usa
**0420** en adelante para dejar 0410–0419 a quien venga detrás de COD. Se vuelve a comprobar al escribir la primera (otra rama puede haberlas tomado).

| Migración | Qué |
|---|---|
| 0420 `llavero_doordash` | **[cambió en 9dd-1]** Hecha: amplía `store_secrets_kind_check` con los cuatro tipos de DoorDash del llavero (`doordash_developer_id`, `doordash_key_id`, `doordash_signing_secret`, `doordash_webhook_auth`). Sin ella el llavero no acepta las llaves. Las de abajo corren un número. |
| 0421 `drive_base` | Interruptor `reparto.drive` (apagado, por ciudad), `platform_config.reparto_etapa = 1`, `delivery_settings.fallback` suma `drive`, columnas de `delivery_settings` (`drive_mode`, `drive_customer_mode`, `drive_customer_fee_cents`, `drive_over_cents`, `drive_reduced_fee_cents`, `drive_business_cap_cents`) con checks, o tabla versionada `business_drive_rules` (recomendada: solo inserción, quién y cuándo, como `delivery_payer_rules`), `drive_city_rules` (límites del admin, versionada, motivo 3–200), config keys de Configuración › Repartidor |
| 0422 `drive_entregas` | `drive_deliveries` (una fila por intento): `id`, `city_id`, `business_id`, `operation_id`, `attempt`, `external_delivery_id` **único**, `status` (lista cerrada §2.2 + `requesting`, `quote_rejected`), cotización (`quote_fee_cents`, `quote_expires_at`), `fee_cents`, `tip_cents`, `tracking_url`, `support_reference`, Dasher (nombre corto, vehículo; **sin teléfono**), horas estimadas y reales, `cancel_reason`, `created_by`, marcas de tiempo. Único parcial: **un intento activo por pedido**. `drive_delivery_mover` (máquina de estados en la base; nunca retrocede). `drive_events` (solo inserción; `idem_key` única = sha256; `event_name`, `external_delivery_id`, `received_at`, cuerpo en lista blanca) |
| 0423 `drive_dinero` | `operation_drive_splits` (congelado al pedir; solo inserción), `drive_ledger`, `drive_recoveries`, triggers de solo inserción y sin truncate (patrón `reparto_solo_insercion`), vistas de saldo derivadas |
| 0424 `drive_prohibidos` | Marca `restricted` en artículos del menú/mercado (si no existe), lista de categorías por ciudad, `driveSePuede` en SQL si se decide en la base |
| 0425 `drive_conciliacion` | `drive_reconciliations` (por día y ciudad: diferencias, estado `open · explained · closed`, quién) y la carga del reporte de DoorDash (`drive_report_rows`, solo inserción) |
| 0426 `drive_indices` | Índices sobre tablas grandes con `create index concurrently` por la vía cerrada de `migrar.sh` (BM #1) |
**Índices:** `drive_deliveries (city_id, status) where status not in ('delivered','returned','cancelled')` (lo activo, para el barrido),
`(operation_id)`, `(business_id, created_at desc)` (panel, por cursor), `(external_delivery_id)` único; `drive_ledger (business_id, created_at
desc)`, `(delivery_id)`, `idem_key` único; `drive_events (external_delivery_id, received_at)`; GIN no aplica. **Nada se borra:** estados. **RLS**
(BM #4: solo tablas delicadas): `drive_deliveries` lleva nombre corto y Dasher → rol de la app con mínimo privilegio; la dirección y el teléfono
del cliente **no se copian** a tablas de Drive (se leen del pedido al llamar). **Retención:** `drive_events` purga el cuerpo a los
`ubic_retener_dias` (queda la fila). Paginación por cursor `(created_at, id)` en panel y admin; sin N+1 (el detalle del pedido trae su entrega en
una consulta). `city_id` en todas.

---

## 9. Bloques, en orden

Reglas: todo en el sandbox; interruptores apagados de fábrica; lo sensible sube con la revisión rápida del CI en verde (AF, AV); una migración va
sola; quien escribe no se revisa a sí mismo (regla 14); el CI/guardián de `sinFlotaExterna` va solo y se ve correr entero.

| # | Bloque | Modelo / esfuerzo | Depende de | Pruebas e2e | Al revés | BLOQUEA apertura |
|---|---|---|---|---|---|---|
| 9dd-0 | Documentos: BN en PLAN §8 y §9, notas en `repartidor-envios-mandao.md` §1.2 y `apps-delivery-checkin.md`, DA-02 a LAUNCH con destino `9dd`, `launchConDestino` admite `9dd`, preguntas a `docs/legal/`, `terceros.json` + Privacidad ES/EN | Haiku / bajo (el guardián: Opus) | — | — | `alrevesTercerosLegales` (existente) | **Sí** |
| 9dd-1 | Leer la referencia oficial de Drive v2 → ajustar §2; adaptador `drive-proveedor.ts` + simulador en `proveedores-sim` (tarifa con y sin descuento de propina) + llaves en `secretos.json`/llavero (migración de tipos del llavero) + «Probar» en Integraciones | **Opus / alto** | 9dd-0 | `prov9v` suma DoorDash | `alrevesllaves` suma DoorDash; `alrevesDriveSimulador` | **Sí** |
| 9dd-2 | Migraciones 0421–0423 + dinero: reglas, reparto congelado, libro, recobro por Stripe (decidir reverso vs. `application_fee`), propina, cancelaciones | **Opus / alto** (revisa Fable) | 9dd-1 | `din9dd2`: los 9 casos de §4.7–§4.8 con sus montos exactos | `alrevesDriveDinero` (doble reverso, propina con comisión, cliente paga distinto a lo visto, regla nueva mueve pedido viejo) | **Sí** |
| 9dd-3 | Despacho: `quienLleva`, cotizar/aceptar/cancelar (cancelar tras asignar = soporte, §4.7), webhooks, barrido de rescate, reintentos, circuito, alta del negocio como *store* (Business/Store API, §2.2), `dispose` para comida (§4.8), `sim_drive` + «Avanzar entrega» del sandbox, `sinFlotaExterna` ajustado (va solo); el despacho mira `reparto.drive_cocinas_casa` y, si está apagado y el negocio es cocina de casa, pasa a la siguiente entrega disponible (BP) | **Opus / alto** | 9dd-2 | `dlv9dd3`: equipo acepta / nadie en línea → Drive / nadie acepta → Drive / sin cobertura → panel / tope superado → panel | `alrevesDriveWebhook` (sin llave, repetido ×3, desordenado, estado falso), `alrevesDriveIdem` (50 «Mandar» a la vez → 1) | **Sí** |
| 9dd-4 | Prohibidos y límites (0424) | Opus / medio | 9dd-3 | `dlv9dd4` | `alrevesDriveProhibidos` | **Sí** |
| 9dd-5 | Segunda etapa: `reparto_etapa`, rechazo en las acciones, rutas a «Pronto», guardián `segundaEtapaApagada`, prueba `etapa1` | Sonnet / medio (el guardián: Opus) | 9dd-0 | `etapa1` | `alrevesSegundaEtapa` | **Sí** |
| 9dd-6 | Panel: Entrega (DoorDash de respaldo, lo que paga el cliente, ejemplo del servidor), Pedidos (estado, cancelar), Cobros (línea DoorDash); el alta del negocio declara «cocino en casa» y acepta la línea de cumplimiento de leyes de comida (BP) | Sonnet / medio | 9dd-3, **OK de §1.6** | `pan9dd6` con capturas teléfono y computadora | — (BH: pantalla) | **Sí** |
| 9dd-7 | Cliente: checkout (mismo cargo, aviso de privacidad y consentimiento de avisos de DoorDash, «no llega», **propina al Dasher antes de pagar**, §4.6), seguimiento «Lo lleva DoorDash» (`tracking_url`, estado, hora, número de pedido), **sin propina posterior** en pedidos con Drive | Sonnet / medio | 9dd-3, **OK de §1.6** | `ped9dd7` | — | **Sí** |
| 9dd-8 | Super Admin: DoorDash (límites versionados, «Probar»), operación en vivo, N360 dinero, Dinero › DoorDash, pausar Drive a un negocio; interruptor «DoorDash para cocinas de casa» (BP) | Sonnet / medio (lo que mueve dinero: Opus revisa) | 9dd-2, 9dd-3 | `adm9dd8` | `alrevesDriveAdmin` (cambiar límite sin motivo, otra ciudad) | **Sí** |
| 9dd-9 | Conciliación diaria (0425) y alertas | Opus / medio | 9dd-2 | `din9dd9`: una semana simulada con 200 entregas cuadra a cero | `alrevesDriveConciliacion` | **Sí** |
| 9dd-10 | Cierre: triángulo en las tres puntas, casos límite, demo de la propina en el checkout para el descuento de $2.75 (§4.6), `docs/ayuda/` ES/EN (`doordash-respaldo`, `panel-doordash-respaldo`, `admin-doordash`, cambios en `panel-entrega` y `pedido-delivery`), REVISION, confirmación completa, prueba contra el **sandbox real de DoorDash** con la cuenta del Paquete #1; guion de la demo con DoorDash, con las dos preguntas nuevas del §10 (BP) | Fable | todos | Corrida completa | Todos | **Sí** |
| 9dd-11 | Índices concurrentes (0426) | Opus / bajo | 9dd-2 | — | — | No (antes de cargar volumen) |

**En paralelo:** 9dd-0 y 9dd-5 a la vez; 9dd-1 solo; 9dd-2 y 9dd-4 después de 9dd-1; 9dd-3 después de 9dd-2; 9dd-6, 9dd-7 y 9dd-8 a la vez tras 9dd-3;
9dd-9 tras 9dd-2. Un solo dueño por archivo: `drive-proveedor.ts` es de 9dd-1/9dd-3; `lib/pedir.ts` de 9dd-2 mientras dure.
**BLOQUEA para abrir:** todo salvo 9dd-11 (BN decide que se abre con Drive de respaldo: sin él vuelve el «nadie lo tomó» que BN quiere evitar).

---

## 10. Paquete de pasos del fundador («Paquete BN», para el teléfono; nunca por chat)

Reescrito en 9dd-1 con los pasos oficiales del portal (guías «Get started», «Create and manage credentials», «Webhooks», «Get production
access»). Las llaves solo se pegan en el formulario seguro del llavero; nunca en el chat ni en un correo.

**A. Sandbox (para construir y probar; no manda Dashers ni cobra)**
1. En el teléfono, abrir `developer.doordash.com` → *Sign up* con el correo de Tolatino LLC → confirmar el correo.
2. Drive está en **acceso limitado**: en el portal, pestaña *Integrations* → **Drive** → mandar la solicitud de acceso (nombre de la empresa,
   web, qué se entrega: comida de restaurantes y mercado, sin alcohol). DoorDash responde por correo.
3. Con el acceso: *Credentials* → **Create access key** → nombre «To'Latino sandbox», entorno **Sandbox** → se abre una ventana con
   `developer_id`, `key_id` y `signing_secret`. **Sin cerrar esa ventana** (el secreto no se vuelve a ver), abrir en otra pestaña Super Admin ›
   Sistema › Integraciones › Proveedores › **DoorDash**, pegar las tres en sus casillas y tocar **Probar**: debe decir «Sirve». Si se cerró la
   ventana antes de pegar, se borra esa llave y se crea otra.
4. Webhook del sandbox (cuando exista la ruta, 9dd-3; Claude avisa): en Super Admin › Integraciones › DoorDash, **Generar** el secreto del
   webhook (lo genera el servidor; se copia una vez). En el portal: *Webhooks* → **+** en **Sandbox** → URL `https://<sandbox>/api/doordash/webhook`
   → autenticación **Basic Auth** → pegar ese valor → *Configure Endpoint*.
Tiempo estimado: 10 minutos (más la espera de la aprobación del acceso).

**B. Producción (solo cuando 9dd-10 pase y el abogado dé el OK a los términos)**
5. En el portal, **Request Production Access**: confirmar los datos del negocio (Tolatino LLC), poner la **forma de pago** (tarjeta de la empresa;
   pedir factura mensual) y el **correo de facturas**, leer y marcar la aceptación de los **términos de Drive** (los revisa antes el abogado, §4.10).
6. DoorDash manda un correo para agendar la **demo por Zoom (30–60 min)**: se comparte la pantalla y se hace una entrega de prueba de punta a punta
   (registros de la API, pantallas del cliente y del negocio, qué se entrega, plan de lanzamiento). **En la demo se enseña la propina al pagar**
   para que confirmen el descuento de $2.75 (§4.6). Claude prepara el guion y la entrega de prueba; el fundador comparte la pantalla.
   **Dos preguntas más para DoorDash (BP, §1.7):** «¿aceptan vendedores de comida hecha en casa (registro de PA)?» (la primera) y «¿se puede usar
   Drive para mandados entre personas (Mandao), con qué límites?». Lo que respondan se anota y se pasa al abogado (A-70, A-71).
7. Con la aprobación (correo): *Credentials* → **Create access key** → entorno **Production** → pegar las tres en el llavero de **producción**
   (Super Admin de producción, solo cuando se encienda la fase 9) → **Probar**.
8. Webhook de producción: igual que el #4, con **+** en **Production** y la URL de producción.
9. Pedir por soporte el acceso a la **Reporting API** (conciliación, §4.9) y, si hace falta, la factura mensual.
10. **Abogado y contador:** reenviar §4.10 (ya está en `docs/legal/`).
11. **Stripe:** nada nuevo si los reversos de transferencias ya funcionan (se comprueba en 9dd-2 en modo prueba).

---

## 11. Preguntas para el fundador (cada una con mi recomendación)

1. **Cargo de servicio al cliente (§4.11).** **Recomiendo (a): sin cargo de servicio para abrir**; el negocio decide cuánto del costo pasa al
   cliente; el cargo de servicio queda construido y en $0 en el Super Admin, para encender (b1) —pequeño, solo con Drive y aplicado a Drive— si los
   datos lo piden. No (b2) ni (c).
2. **Cargo de entrega al cliente igual con equipo y con Drive.** **Recomiendo sí** (el cliente no sabe quién lo lleva al pagar; así lo hace Toast); el
   negocio cubre la diferencia hasta su tope.
3. **Modo de fábrica cuando un negocio activa Drive.** **Recomiendo «DoorDash si mi equipo no puede»** con 3 minutos de espera al equipo; «siempre»
   lo elige el negocio.
4. **La vuelta (entrega devuelta por culpa del cliente).** **Recomiendo** que el cliente no recupere comida ni entrega y que el costo de la vuelta lo
   absorba To'Latino en la apertura (pocas, y no castigar al negocio por algo que no hizo); revisar a los 60 días.
5. **Pedido perdido por el Dasher.** **Recomiendo** devolver al cliente de inmediato y pagar al negocio su comida sin esperar el crédito de
   DoorDash (To'Latino adelanta y reclama).
6. **Tope que un negocio puede cubrir por pedido.** **Recomiendo** hasta $15 en el Super Admin, de fábrica $8 por negocio.
7. **¿Mandamos a DoorDash los nombres de los platos?** Ayuda al Dasher a revisar la bolsa. **Recomiendo no** en la apertura (menos datos de más):
   solo «N artículos» y el número del pedido.
8. **Una cuenta de Drive (To'Latino) y no una por negocio.** **Recomiendo una sola**: el negocio no firma nada con DoorDash, To'Latino recupera del
   pedido; es lo que hacen Toast y Olo con su contrato. Lo confirma el abogado (§4.10 #1).
9. **Uber Direct como segunda flota.** BN lo deja para después. **Recomiendo** no tocarlo hasta tener 60 días de datos de Drive.
10. **Categorías con Drive en la apertura.** **Recomiendo** solo Restaurantes y Mercados (sin alcohol ni tabaco); farmacias y licorerías, no.

---

## 12. Choques con documentos existentes (se resuelven en 9dd-0, no aquí)
| Documento | Dice | Queda |
|---|---|---|
| `repartidor-envios-mandao.md` §0 #6 y §1.2 | «Sin Uber Direct»; «DoorDash Drive o cualquier flota externa: no» | Nota BN: Drive entra como respaldo del pedido de un negocio; Uber Direct sigue fuera; independiente, Envíos y Mandao a la segunda etapa |
| `apps-delivery-checkin.md` §1.0 y §1.5 | Plataforma externa manual «hasta que exista API» | Nota BN: Drive por API; DoorDash/Uber Eats manual (`who = external`) sigue igual |
| `PLAN.md` §8 | Lista sin Drive | Suma «DoorDash Drive (cobro por entrega, ≈ $7–$10, lo recupera del pedido)» |
| `PLAN.md` §9 | Sin cuenta de DoorDash | Suma la cuenta de desarrollador y la de producción de Drive |
| `DESPUES-DE-ABRIR.md` DA-02 | «Decisión del fundador» | Resuelta por BN para Drive; Uber Direct sigue en DA-02 |
| Guardián `sinFlotaExterna` | Ninguna flota | §6.1 |

---

## Fuentes consultadas
**Oficiales, leídas el 11 dic en 9dd-1** (todas respondieron 200; base `https://developer.doordash.com/en-US/docs/drive/`):
- [Drive API reference (OpenAPI 2.1.59)](https://developer.doordash.com/en-US/api/drive) · [JWTs (how-to)](https://developer.doordash.com/en-US/docs/drive/how_to/JWTs) · [JWTs (reference)](https://developer.doordash.com/en-US/docs/drive/reference/JWTs) · [Credentials](https://developer.doordash.com/en-US/docs/drive/how_to/manage_credentials)
- [Quotes](https://developer.doordash.com/en-US/docs/drive/how_to/quote_deliveries) · [Tips](https://developer.doordash.com/en-US/docs/drive/how_to/deliveries_with_tips) · [Pricing & payment](https://developer.doordash.com/en-US/docs/drive/overview/pricing_payment) · [Return to pickup](https://developer.doordash.com/en-US/docs/drive/how_to/return_to_pickup) · [Schedule](https://developer.doordash.com/en-US/docs/drive/how_to/schedule_deliveries) · [Pickup/dropoff info](https://developer.doordash.com/en-US/docs/drive/how_to/pickup_dropoff_info) · [Item details](https://developer.doordash.com/en-US/docs/drive/how_to/include_item_details)
- [Webhooks (how-to)](https://developer.doordash.com/en-US/docs/drive/how_to/webhooks) · [Webhooks (reference)](https://developer.doordash.com/en-US/docs/drive/reference/webhooks) · [Refund webhooks](https://developer.doordash.com/en-US/docs/drive/reference/webhooks-refunds) · [Refunds](https://developer.doordash.com/en-US/docs/drive/how_to/request_refunds_api) · [Delivery statuses](https://developer.doordash.com/en-US/docs/drive/reference/delivery_statuses)
- [Errors](https://developer.doordash.com/en-US/docs/drive/reference/errors) · [Retry pattern](https://developer.doordash.com/en-US/docs/drive/reference/retry_pattern) · [FAQ (límite ~300/60 s)](https://developer.doordash.com/en-US/docs/drive/overview/faqs) · [Delivery Simulator](https://developer.doordash.com/en-US/docs/drive/how_to/use_delivery_simulator) · [Production access](https://developer.doordash.com/en-US/docs/drive/how_to/get_production_access)
- [Integration requirements](https://developer.doordash.com/en-US/docs/drive/overview/integration_requirements) · [Build for restaurants](https://developer.doordash.com/en-US/docs/drive/how_to/build_for_restaurants) · [SMS](https://developer.doordash.com/en-US/docs/drive/how_to/configure_sms) · [Reporting](https://developer.doordash.com/en-US/docs/drive/reporting) · [Términos Drive v2](https://developer.doordash.com/terms/v2/2/)
**No leídas:** la «Refunds Matrix» (enlace a un documento privado de Google) y `help.doordash.com` (Drive Addendum, artículos prohibidos): la
red del entorno no las permite. **Anteriores (búsqueda web, borrador):** Hookdeck (verificación y reintentos de webhooks de Drive), Toast
Delivery Services Billing FAQ.
