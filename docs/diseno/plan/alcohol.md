# Plan del bloque «alcohol» (9al) — decisión BQ

> Estado: **plan, nada construido**. Escrito el 13 dic 2026 sobre la rama de trabajo, leyendo el repo sin tocarlo.
> Manda `docs/DECISIONES.md` (BQ, BO, BR, BU, BG, AH). Este documento va a `docs/diseno/plan/alcohol.md`.
> Todo lo que aquí dice «[verificar]» o «pregunta al abogado» **no está comprobado**: son valores de fábrica
> configurables, nunca reglas escritas en el código. **Nada de este bloque se enciende en producción sin la
> respuesta del abogado** (BQ) y sin el OK del fundador.

---

## 0. En una página

- **Qué cambia.** Hoy la app no vende nada de 21+: la base lo impide (`items_edad_en_tienda`, migración 0064),
  el pedido del mercado lo filtra (`age_min = 0` en `lib/mercado.ts` L94, L154 y L723), Noche no tiene carta
  (`KINDS_NOCHE`), los eventos rechazan extras de alcohol (`evt_extras_ok`, 0106) y DoorDash nunca lo lleva
  (`drive_prohibido`, 0424). BQ abre **una sola puerta**: un negocio con licencia del PLCB **verificada y vigente**
  puede vender alcohol por la app. To'Latino no vende ni distribuye: es la plataforma y el cobro sale a nombre del
  negocio.
- **Cómo.** Una sola decisión en la base, `alcohol_puede_vender(...)`, que todos preguntan (carrito, pago, panel,
  despacho, entrega) y que la base vuelve a exigir con disparadores. Cinco candados: licencia · edad al pagar ·
  ID en la mano · quién lo lleva · horas, límites y direcciones.
- **Lo que se conserva tal cual:** tabaco y vape siguen «solo en la tienda»; las ofertas, cupones y EBT nunca
  tocan alcohol; los extras de eventos siguen sin alcohol; el independiente y Mandao nunca llevan alcohol; la
  app **no guarda imagen de ninguna identificación**.
- **Guardián.** `alcoholNoSeVende` no se quita: pasa a `alcoholSoloConLicencia`, que conserva todo lo que sigue
  prohibido y añade 13 afirmaciones nuevas (§9). Cada una con su «al revés».
- **Reparto (regla 14).** 12 encargos en 4 olas, máximo 4 en paralelo. Opus escribe licencia, edad, dinero,
  decisión, entrega y Noche; Sonnet las pantallas siguiendo patrón; Haiku documentos; Fable orquesta, es el único
  dueño de `guardianes/run.mjs` y revisa todo lo sensible (un modelo distinto del que lo escribió).
- **Choques que se dicen antes de actuar** (§12): el triaje de apertura (BG) no tiene a BQ; la regla «nunca
  papeles» y los guardianes `sinFechaDeNacimiento` / `sinImagenDeID`; la regla 7 (no hay diseño de estas
  pantallas en el prototipo); BO #10 («Drive sin alcohol»).

---

## 1. Alcance

### 1.1 Lo que BQ pide (condiciones 1–5) y cómo se cumple

| # | Condición de BQ | Cómo se cumple (resumen) | Sección |
|---|---|---|---|
| 1 | Solo vende quien tenga licencia del PLCB **verificada** y vigente; vencida = se apaga sola | `alcohol_licenses` con `expires_on` obligatorio; `alcohol_licencia_vigente()` compara la fecha en cada consulta (no depende de un barrido); verificación del equipo en la cola «Licencias» contra el registro público del PLCB | §3.1, §4.1 |
| 2 | 21+ al pagar con fecha de nacimiento e **ID revisado en la puerta**; sin ID o persona tomada = no se entrega y vuelve | Fecha de nacimiento al pagar (el servidor calcula; se guarda el resultado, §3.3); paso «Revisar identificación» obligatorio antes de «Entregado»; seis resultados que cierran como devuelto | §4.2, §4.3, §4.4 |
| 3 | Lo lleva solo quien puede: Drive donde lo apruebe, Uber Direct con verificación, repartidor del negocio con RAMP | `alcohol_quien_lleva()`; bandera por negocio que solo enciende el Super Admin para Drive; `driver_alcohol_certs` para RAMP; independiente y Mandao nunca | §4.6 |
| 4 | Horas, límites por licencia y direcciones prohibidas de PA en el servidor | `alcohol_rules` (versionada, solo inserción) y `alcohol_no_delivery_areas` (PostGIS); la base lo exige al insertar la línea | §3.2, §4.5 |
| 5 | Noche: botellas y tragos por la app solo con la misma licencia | Dos servicios nuevos de Noche (`botella`, `trago`) que solo existen con licencia vigente; consumo en el local, ID en la mesa o la barra | §6 |

Además (BQ, texto): el cobro de esos pedidos sale **a nombre del negocio** (`on_behalf_of`, §5) y el guardián
se cambia por uno más estricto (§9).

### 1.2 Lo que entra en este bloque (sandbox)

1. Mercados y Restaurantes con licencia: alcohol **para recoger** (ID en el mostrador).
2. Mercados y Restaurantes con licencia: alcohol **a domicilio con el repartidor del propio negocio** (RAMP).
3. Noche con licencia: **botella con la mesa** (pre-pedido atado a una reserva de mesa o VIP confirmada).
4. El triángulo completo de 1–3 (panel, Super Admin, cliente, repartidor), ayuda ES/EN, guardián, al revés, e2e.
5. Las preguntas al abogado y al contador escritas en `docs/legal/` y el paquete del fundador.

### 1.3 Lo que NO entra hasta que conteste el abogado

- **Nada en producción.** Ni la bandera, ni la migración que levanta el candado (§4.8), ni un negocio piloto.
- **Licor fuerte (destilados) para llevar o a domicilio.** De fábrica `licor` = 0 en todo tipo de licencia
  [verificar: en PA lo vende el estado]. La columna existe; el límite es 0.
- **Alcohol por DoorDash Drive.** Se construye la tubería apagada (ola 4) pero no se enciende: exige la adenda
  de alcohol de Drive firmada por el fundador y la respuesta del abogado sobre terceros (§11 #3).
- **Uber Direct** (BR): su plan no está escrito; aquí solo queda el hueco en `alcohol_quien_lleva()`.
- **Extras de alcohol en eventos con boleto** (fase 6): siguen prohibidos; `evt_extras_ok` no se toca.
- **Tragos por copa para llevar, «cocteles para llevar»** [verificar si PA lo permite hoy].
- **Envío de vino por paquetería, suscripciones, regalos a otra persona.**
- **Tabaco y vape:** fuera de BQ. Siguen «solo en la tienda».

### 1.4 Qué BLOQUEA la apertura y qué va a `DESPUES-DE-ABRIR.md` (propuesta; el triaje es del fundador)

| Pieza | Propuesta | Por qué |
|---|---|---|
| 9al-0: choques resueltos, preguntas al abogado enviadas, candado de producción | **BLOQUEA** | Sin esto no hay base legal ni freno; es barato y no depende de nadie |
| Licencia verificada con vencimiento, edad al pagar, pickup con ID, dinero `on_behalf_of`, guardián nuevo (olas 1–2, parte pickup) | **BLOQUEA solo si el fundador quiere abrir con alcohol** (decisión F1) | BQ manda construirlo en el sandbox; la app puede abrir con la bandera apagada |
| Entrega con repartidor propio + RAMP + vuelta sin ID | Igual que la fila anterior (F1) | Es la parte más delicada; si F1 = «abrir solo con pickup», pasa a DESPUES |
| Noche: botella con la mesa | **DESPUES** (recomendado) | Noche ya funciona sin vender; es la pieza con menos referencia en el diseño |
| Alcohol por Drive, Uber Direct | **DESPUES** | Depende de terceros (adenda, BR) |
| Escaneo del código de barras del ID, cargo de reposición, tragos por copa, eventos | **DESPUES** | Mejoras sobre un flujo que ya cumple |

**Choque que se dice (regla 6, BG):** «hasta abrir solo se construye lo que el triaje marca BLOQUEA» y BQ
(11 dic, posterior al triaje del 7 dic) manda construir alcohol en el sandbox «tras DoorDash». Las dos no
caben a la vez: hace falta que el fundador diga si el núcleo de BQ entra al triaje como BLOQUEA (F1).

---

## 2. Con quién se comparó (regla 4, BU)

Fuentes públicas consultadas el 13 dic 2026 (páginas de ayuda; no se leyó ningún contrato). Lo que no se pudo
confirmar se dice.

| Tema | DoorDash | Uber Eats | Instacart | Drizly (cerrado en 2024, referencia) | Qué toma To'Latino |
|---|---|---|---|---|---|
| Edad al pedir | 21+; aviso de que habrá ID en la entrega | 21+; aviso de ID | 21+; ID con fecha de nacimiento en la entrega | — | Fecha de nacimiento al pagar + aviso «ten tu identificación en la mano» antes de pagar |
| ID en la puerta | El Dasher revisa el ID físicamente **y** escanea el frente («verificación doble») | Escaneo del ID en la app del repartidor; si no lee, captura manual de los datos; el nombre debe coincidir con el del pedido | El shopper escanea el frente o el reverso; captura manual donde se permite | — | Revisión en persona + el repartidor **teclea** la fecha de nacimiento y el vencimiento del ID; el servidor calcula. Sin escaneo en la v1 (DESPUES). Nombre del ID = nombre del pedido |
| Sin ID, menor, tomado | No se entrega; el Dasher lo devuelve a la tienda; su ayuda a repartidores dice que **no hay reembolso** | Botones «No Valid ID?» / «Intoxicated» → viaje de vuelta a la tienda; el cliente paga el viaje completo, vuelta incluida | El alcohol se **devuelve a la tienda y se reembolsa**; pueden cobrarse igual la entrega, el depósito de envase y la propina | Cargo de reposición de $20 por pedido no completado | Vuelve a la tienda. Dinero: §4.4 (propuesta: se reembolsa el alcohol que volvió, no la entrega ni el cargo de servicio; cargo de reposición configurable, de fábrica $0) |
| Dejar en la puerta | Nunca; entrega en mano | Nunca | Nunca; no se deja sin atender | — | Un pedido con alcohol no ofrece «dejar en la puerta» |
| Persona tomada | No se entrega | No se entrega («Intoxicated») | No se entrega a quien se ve tomado | — | Resultado `tomado`; el repartidor no discute, la app le da el texto |
| Repartidor | No pierde calificación por negarse | Se le paga el viaje completo y no baja su calificación si devuelve | — | — | El repartidor del negocio no carga con nada por negarse; queda registrado a su favor |
| Vendedor | La tienda con licencia; DoorDash exige prueba de licencia para dar de alta alcohol | La tienda | La tienda; cargo de servicio aparte en pedidos con alcohol | La licorería; Drizly no vendía | El negocio es el vendedor de registro (`on_behalf_of`); To'Latino exige licencia verificada |
| Drive / API | `order_contains: {alcohol: true}`, `action_if_undeliverable: "return_to_pickup"`, `contactless_dropoff: false`; adenda de alcohol firmada; consentimiento del cliente para que DoorDash procese su ID | Uber Direct: **no encontré su documentación de alcohol** | — | — | Los tres campos de Drive y el consentimiento, en la tubería apagada (§4.6) |

Fuentes: [DoorDash · cómo se verifica la edad](https://help.doordash.com/consumers/s/article/How-is-my-age-verified-for-alcohol-orders?language=en_US) ·
[DoorDash · guía de entrega de alcohol para Dashers](https://help.doordash.com/dashers/s/article/Delivering-Alcohol-Guidelines?language=en_US) ·
[DoorDash · verificación doble](https://about.doordash.com/en-us/news/raising-the-bar-for-our-alcohol-ordering-safeguards) ·
[DoorDash Drive · deliver alcohol](https://developer.doordash.com/docs/drive/how_to/deliver_alcohol) ·
[DoorDash · vender alcohol](https://merchants.doordash.com/en-us/blog/selling-alcohol-on-doordash) ·
[Uber · delivering alcohol (CA)](https://www.uber.com/ca/en/deliver/basics/making-deliveries/delivering-alcohol/) ·
[Uber · delivering alcohol (IE)](https://www.uber.com/ie/en/deliver/basics/making-deliveries/delivering-alcohol) ·
[Uber · alcohol delivery (US)](https://www.uber.com/us/en/blog/alcohol-delivery/) ·
[Instacart · ordering alcohol](https://instacart.com/help/section/360007902831/360039166852) ·
[Instacart Connect · alcohol compliance](https://docs.instacart.com/connect/fulfillment_guide/concepts/compliance/alcohol_compliance/) ·
[Stripe · merchant of record](https://docs.stripe.com/connect/merchant-of-record) ·
[Stripe · destination charges](https://docs.stripe.com/connect/destination-charges).

**No confirmado en las fuentes:** la política de reembolso al cliente de DoorDash para un pedido de alcohol no
entregado (solo la página para repartidores, de otra región); el cargo de $20 de Drizly sale de un resultado
de búsqueda, no de su página; las páginas de Uber consultadas son de varios países y la regla cambia por región;
Gopuff no se consultó (vende con licencias propias: no es el modelo de To'Latino).

### 2.1 Pennsylvania (PLCB) — lo encontrado y lo dudoso

Fuentes: [PLCB · Transporters for Hire](https://www.pa.gov/agencies/lcb/licensing/resources-for-licensees/transporters-for-hire) ·
[PLCB · RAMP](https://www.pa.gov/en/agencies/lcb/alcohol-education-training/ramp.html) ·
[PLCB · RAMP training](https://www.pa.gov/agencies/lcb/alcohol-education-training/ramp/ramp-training.html) ·
[PLCB · FAQ de cocteles listos (RTDC)](https://lcb.pa.gov/Legal/Documents/Legal%20FAQs%20for%20RTDC.pdf) ·
[PLCB · avisos (Advisory Notices)](https://www.pa.gov/agencies/lcb/laws-compliance-regulations/advisory-notices) ·
[40 Pa. Code § 9.11](https://regulations.justia.com/states/pennsylvania/title-40/part-i/chapter-9/subchapter-a/vehicles/section-9-11) ·
[WHYY · entrega de cerveza](https://whyy.org/articles/with-new-rule-pennsylvania-consumers-can-have-beer-delivered-to-their-door) ·
[PR Newswire · guía de entrega de cerveza del PLCB](https://prnewswire.com/news-releases/pennsylvania-liquor-control-board-issues-guidelines-regarding-beer-delivery-300049274.html).

| Regla | Lo que dicen las fuentes | Certeza | Valor de fábrica en `alcohol_rules` |
|---|---|---|---|
| Cerveza para llevar | Hasta 192 oz por transacción en licencias de restaurante, hotel y similares | Media (PLCB, vigente) | `cerveza_ml_max` = 5678 (192 oz) |
| Vino para llevar | Con permiso ampliado de vino; el límite de 3 L aparece citado pero la fuente salió cortada | **Baja** | `vino_ml_max` = 3000 **solo** si la licencia marca `permiso_vino`; si no, 0 |
| Cocteles listos (RTDC) | Hasta 192 oz, aparte de la cerveza; para llevar hasta las 11 PM; domingo con permiso dominical | Media | `rtd_ml_max` = 5678 solo con `permiso_rtd`; corte 23:00 |
| Licor fuerte | No apareció permitido para licencias de restaurante | **Baja** | `licor_ml_max` = 0 |
| Entrega de cerveza por el propio negocio | Opinión del PLCB de 2014 y aviso 22 de 2015: el negocio necesita además licencia de **transportista por contrato**; solo cerveza; 192 oz; el pago se hace antes (tarjeta, en línea o por teléfono), nunca al entregar; se revisa el ID de quien recibe **y se guarda constancia**; vehículo rotulado | Media, **pero de 2014–2015** | `exige_transportista` = true; `solo_tarjeta` = true; `entrega_clases` = {cerveza} |
| Entrega por un tercero (DoorDash, Uber) | 40 Pa. Code § 9.11: transportar alcohol por contrato exige licencia de transportista, salvo excepción | **Baja** (no sé qué licencia tienen DoorDash o Uber en PA) | Drive apagado |
| Horas de venta | No las devolvió ninguna fuente | **Sin dato** | De fábrica lo más estrecho: 9:00–23:00 lunes a sábado, domingo cerrado salvo `permiso_domingo` (11:00–23:00). **Inventado como tope prudente, no como regla de PA** |
| RAMP | Es voluntario para el local salvo casos; el personal contratado desde el 8 ago 2016 debe tener la capacitación de servidor/vendedor en 6 meses | Media | `exige_ramp` = true para quien entrega; vigencia de la constancia: la fecha que diga el documento |
| Municipios «secos» y otras direcciones | No se buscó a fondo | **Sin dato** | Tabla vacía + regla «fuera de Pennsylvania, nunca» |

Todo lo de certeza baja o sin dato está en §11 como pregunta al abogado. La tabla de reglas es editable en el
Super Admin con motivo y auditoría, para que la respuesta del abogado se aplique sin desplegar.

---

## 3. Modelo de datos (migraciones desde 0438)

Convenciones del repo que se siguen (vistas en 0017, 0272, 0421–0437): `begin; set local lock_timeout`,
solo expandir, `city_id` en todo, restricciones `not valid` + `validate` en sentencia aparte, tablas de reglas
versionadas de solo inserción con quién y motivo (3 a 200), nada se borra (estados), cabecera con «compatible»
y «volver atrás». Lo sensible lo escribe Opus y lo revisa otro modelo.

**Números reservados** (un dueño por archivo; si otro bloque toma un número antes, se recorre toda la serie):

| Migración | Encargo | Contenido |
|---|---|---|
| `0438_alcohol_licencias.sql` | 9al-1 | Licencia con vencimiento, tipos, eventos |
| `0439_alcohol_articulos_reglas.sql` | 9al-1 | Artículo, reglas por tipo de licencia, direcciones prohibidas |
| `0440_alcohol_edad_id.sql` | 9al-2 | Declaración de edad y revisión de ID |
| `0441_alcohol_dinero.sql` | 9al-3 | `on_behalf_of` en pagos y simulador |
| `0442_alcohol_venta.sql` | 9al-5 | LA decisión, disparadores, banderas, candado de producción |
| `0443_alcohol_entrega.sql` | 9al-6 | RAMP, quién lleva, la vuelta sin ID |
| `0444_alcohol_avisos_colas.sql` | 9al-7 | Plantillas de avisos, colas, llaves de Configuración |
| `0445_alcohol_noche.sql` | 9al-10 | Servicios `botella` y `trago` |
| `0446_alcohol_drive.sql` | 9al-12 | Bandera por negocio para Drive (apagada) |
| semilla `00NN_alcohol.sql` | 9al-11 | Datos de ejemplo, **solo pruebas** (regla 13) |

### 3.1 Licencia (0438)

Lo que existe: `licenses` (0008, 0017: `status` review · valid · expired · not_found · revoked · withdrawn,
`next_review`, `checked_at/by`, `city_id`), `license_kinds` (catálogo, **una categoría por clave**), la clave
`pa_plcb` solo para `NEG-NOCHE` (0081) como sello que «no bloquea nada», el barrido `barrerLicencias`
(`lib/licencias.ts`) que manda a la cola `lic` lo que vence. Hoy **nadie marca vencida una licencia sin mirar**:
por eso el sello no sirve para BQ y la vigencia para vender vive aparte.

- `license_kinds`: columna `alcohol boolean not null default false`. `pa_plcb` pasa a `true`. Claves nuevas con
  el mismo texto y registro: `pa_plcb_food` (`NEG-FOOD`) y `pa_plcb_merc` (`NEG-MERC`). Se corrige el texto
  `cannot` de `pa_plcb` («To'Latino no vende alcohol…») por uno cierto con BQ [texto: lo decide el fundador en
  la captura].
- **`alcohol_license_types`** (catálogo, sin `city_id`: es del estado): `key` (`R` restaurante, `H` hotel,
  `E` solo cerveza, `D` distribuidor, `G` cervecería, `LK` bodega de vino limitada, `otro`), `state` (`PA`),
  `title jsonb`, `sort`, `status` (`active` · `retired`). [verificar la lista de tipos con el abogado; se
  siembran solo R, H y E.]
- **`alcohol_licenses`** (una por licencia de alcohol; 1:1 con `licenses`):
  `license_id bigint primary key references licenses`, `business_id`, `city_id`, `state text not null check (state = 'PA')`,
  `type_key references alcohol_license_types`, `lid text` (número LID del PLCB, formato validado),
  `expires_on date not null`, `permiso_vino boolean`, `permiso_rtd boolean`, `permiso_domingo boolean`,
  `transportista boolean`, `transportista_expires_on date`, `doc_key text` (documento del negocio, privado, en
  `privado/docs/`, como los papeles del repartidor; **nunca una identificación personal**),
  `verified_at`, `verified_by`, `verified_how text check (verified_how in ('registro_plcb'))`,
  `created_at`, `updated_at`. Índices: `(business_id)`, `(city_id, expires_on)`, parcial
  `(expires_on) where expires_on is not null` para el barrido.
- **`alcohol_license_events`** (solo inserción, disparador `*_inmutable` como `night_posts`): `license_id`,
  `city_id`, `kind` (`enviada` · `verificada` · `rechazada` · `vencida` · `renovada` · `revocada` ·
  `permiso_cambio`), `actor`, `actor_id`, `reason`, `snapshot jsonb`, `at`.
- **`alcohol_licencia_vigente(p_business text, p_at timestamptz default now()) returns bigint`** (`stable`): la
  licencia del **negocio** (`member_id is null`) cuyo `licenses.status = 'valid'`, `license_kinds.alcohol`,
  `alcohol_licenses.expires_on >= hoy_en_ciudad(city_id)` y `verified_at is not null`. Devuelve su id o null.
  **Aquí está «se apaga sola»:** es una comparación de fechas en cada consulta, no un estado que alguien cambia.
- Derivado (nunca editable): `business_stats_cache.alcohol_ok boolean`, recalculado por `licencias_refrescar` y
  por el barrido; solo para pintar la etiqueta en tarjetas y filtros. **Ninguna regla de venta lo lee** (el
  guardián lo afirma).
- Semilla del sandbox: las `pa_plcb` de la semilla 0023 quedan como sello; no tienen fila en `alcohol_licenses`,
  así que no venden hasta que la semilla nueva las complete.

### 3.2 Artículo, reglas y direcciones (0439)

- `items` (ya tiene `age_min` 0/21, `in_store_only`, `restricted`):
  - `alcohol_class text check (alcohol_class in ('cerveza', 'vino', 'rtd', 'licor'))`,
    `alcohol_ml integer check (alcohol_ml between 30 and 60000)` (contenido de **una unidad vendida**, para sumar
    contra el límite), `alcohol_abv numeric(4,1)` (opcional, informativo).
  - Coherencia: `(alcohol_class is null) = (alcohol_ml is null)`; `alcohol_class is not null` implica
    `restricted = 'alcohol'` y `age_min = 21`.
  - Se **reemplaza** `items_edad_en_tienda` (0064) por
    `check (age_min = 0 or in_store_only or alcohol_class is not null)`: tabaco, vape y un alcohol sin clasificar
    siguen atados a la tienda. Que un artículo clasificado se pueda **vender** lo decide `alcohol_puede_vender`,
    no la restricción.
  - `ebt` nunca con `alcohol_class` (check).
- **`alcohol_rules`** (versionada, solo inserción, por estado y tipo de licencia; como `drive_city_rules`):
  `id`, `state`, `type_key`, `hours jsonb` (por día de la semana: minuto de apertura y de corte, o cerrado),
  `hours_domingo jsonb` (aplica con `permiso_domingo`), `cerveza_ml_max`, `vino_ml_max`, `rtd_ml_max`,
  `licor_ml_max`, `entrega_clases text[]`, `exige_transportista boolean`, `exige_ramp boolean`,
  `solo_tarjeta boolean`, `un_pedido_activo boolean` (un pedido con alcohol vivo por persona y negocio),
  `verificado_por_abogado boolean not null default false`, `created_by`, `reason`, `created_at`.
  `alcohol_regla(state, type_key)` = la última. Los valores de fábrica son los de §2.1 y nacen con
  `verificado_por_abogado = false`.
- **`alcohol_no_delivery_areas`**: `id`, `city_id` (null = todo el estado), `kind` (`municipio_seco` · `campus` ·
  `local_con_licencia` · `otro`), `name`, `geom geography(MultiPolygon, 4326)` con índice **GIST**, `zips text[]`
  con **GIN**, `reason`, `status` (`active` · `retired`), `created_by`, `created_at`, `retired_by`, `retired_at`.
  Nada se borra. `alcohol_direccion_prohibida(geo, zip, state)` devuelve el motivo o null; fuera de `PA` o sin
  ubicación exacta (`user_addresses.geo_quality <> 'numero'`) = prohibida.
- Impuesto: sin columna nueva; el alcohol usa `tax_rules` por ciudad y sección como todo producto. La tasa
  correcta la confirma el contador (§11 #14).

### 3.3 Edad e identificación (0440)

**Principio (privacidad):** se guarda **lo mínimo que prueba que se preguntó**: el resultado, no el documento.
Ni imagen del ID, ni número del ID, ni la fecha de nacimiento como columna. Así `sinFechaDeNacimiento` y
`sinImagenDeID` siguen intactos, sin excepción. (Si el abogado dice que PA exige conservar más, es decisión F3
del fundador y un cambio de guardián a la vista, no a escondidas.)

- **`age_attestations`** (solo inserción): `id`, `user_id`, `city_id`, `min_age smallint check (min_age = 21)`,
  `result text check (result in ('ok', 'menor'))`, `declared_at`, `context` (`checkout` · `cuenta`),
  `operation_id` (null hasta que hay pedido), `terms_version` (la versión del texto que aceptó: «Confirmo que
  la fecha es la mía y que tengo 21 años o más»). Índice `(user_id, declared_at desc)`.
  `edad_21_vigente(user_id)` = hay un `ok` más reciente que cualquier `menor` y dentro de
  `alcohol_edad_recordar_dias` (Configuración; de fábrica 180). Un `menor` bloquea volver a declarar durante
  `alcohol_edad_espera_horas` (de fábrica 24) y abre un caso en la cola `alc` si después declara otra fecha.
- **`alcohol_id_checks`** (solo inserción; la constancia que pide el PLCB [verificar qué debe contener]):
  `id`, `operation_id`, `city_id`, `business_id`, `where_at` (`puerta` · `mostrador` · `mesa`),
  `by_kind` (`repartidor` · `equipo` · `drive` · `uber`), `by_user_id`, `ext_ref` (id de la entrega del
  proveedor), `result text check (result in ('ok', 'sin_id', 'menor', 'id_vencida', 'no_coincide', 'tomado', 'se_nego', 'no_esta'))`,
  `id_kind` (`licencia` · `id_estatal` · `pasaporte` · `militar` · `otro`), `id_state text` (dos letras, opcional),
  `id_expiry_ok boolean`, `age_ok boolean`, `name_ok boolean`, `sober_ok boolean`, `geo geography(Point)`,
  `at timestamptz`. Índices `(operation_id)`, `(city_id, at desc)`, `(by_user_id, at desc)`.
  La fecha que teclea quien revisa viaja al servidor, se compara y **se descarta**: solo queda `age_ok`.
- `operations`: `alcohol boolean not null default false` (congelado al crear: el pedido trae alguna línea con
  `alcohol_class`), `alcohol_license_id bigint`, `alcohol_rule_id bigint` (la licencia y la regla con que se
  vendió: no retroactivo, como `limits_rule_id` en Drive), `alcohol_ml jsonb` (suma por clase). Índice parcial
  `(city_id, created_at desc) where alcohol`.
- `operation_lines`: `alcohol_class`, `alcohol_ml` copiados al insertar (lo que se pidió es lo que va, aunque
  el artículo cambie después).

### 3.4 Dinero (0441)

- `payments.on_behalf_of text` (la cuenta conectada del negocio cuando el cobro salió a su nombre; null en
  todo lo demás). `sim_intents.on_behalf_of text` para que el simulador lo ensaye igual.
- `payments_alcohol_obo` (disparador): un pago de una operación con `alcohol = true` exige
  `on_behalf_of = ` la cuenta del negocio; una sin alcohol exige null (no se cambia quién es el vendedor de lo
  demás sin decisión).

### 3.5 Entrega (0443)

- **`driver_alcohol_certs`** (constancia RAMP de quien entrega): `id`, `user_id`, `business_id`, `city_id`,
  `kind` (`ramp_servidor`), `object_key` (privado), `expires_on date not null`, `status` (`review` · `approved` ·
  `rejected` · `expired` · `withdrawn`), `reject_code`, `reviewed_by`, `reviewed_at`, `created_at`.
  Único parcial `(user_id, business_id, kind) where status in ('review', 'approved')`. Sigue el patrón de
  `driver_documents` (0272) pero **no** usa esa tabla: aquella es del independiente (9w, apagado) y sus tipos
  son licencia, seguro y registro del carro.
- `delivery_drivers`: sin columna nueva; `repartidor_puede_alcohol(user_id, business_id)` = constancia
  `approved` y vigente (+ mayor de 21 [verificar], §11 #9).
- `business_alcohol_rules` (versionada, solo inserción, por negocio): `vende boolean` (el negocio lo enciende),
  `pickup boolean`, `entrega_equipo boolean`, `drive_ok boolean` (**solo lo escribe el Super Admin**; el
  disparador rechaza cualquier otro actor), `uber_ok boolean` (igual; sin uso hasta BR), `created_by`, `reason`.
- `drive_closures` / cierre del dinero: el motivo nuevo `sin_id` (§4.4). [No comprobé la lista de cierres que
  acepta la base; lo confirma el encargo 9al-6 leyendo 0423 y 0432.]

### 3.6 Avisos, colas y llaves (0444)

- `notif_templates`: `alc_edad_no`, `alc_id_recordatorio` (al salir el pedido: «ten tu identificación»),
  `alc_devuelto` (cliente), `biz_alc_devuelto`, `biz_alc_licencia_30/7/1`, `biz_alc_licencia_vencida`,
  `biz_alc_ramp_vence`, `rep_alc_ramp_vence`. Guardián existente `avisoConPlantilla`.
- `queue_items.queue`: clave nueva `alc` (menor que reintenta, ID rechazado repetido en un negocio, repartidor
  con muchos `ok` en segundos, negocio que vende con licencia a punto de vencer). La licencia y la constancia
  RAMP entran por la cola `lic` que ya existe. Guardián existente `colaConVista`.
- `config_keys` / `platform_config`: `alcohol_edad_recordar_dias`, `alcohol_edad_espera_horas`,
  `alcohol_reposicion_cents` (0), `alcohol_lic_aviso_dias` (30), `alcohol_comision_pct` y
  `alcohol_servicio` (§5.3). `feature_flags`: `alcohol.venta`, `alcohol.entrega`, `alcohol.noche`,
  `alcohol.drive`, por ciudad con `flag_en_ciudad` (0410), todas apagadas de fábrica.

### 3.7 Lo que no se guarda nunca

Imagen o número de una identificación; fecha de nacimiento; estado migratorio; el consumo de alcohol de una
persona como dato de perfil o de publicidad (los pedidos con alcohol no alimentan recomendaciones ni
campañas). La exportación «mis datos» incluye sus `age_attestations` y los `alcohol_id_checks` de sus pedidos;
la cuenta borrada los conserva sin identidad el tiempo que diga el abogado (§11 #12).

---

## 4. Reglas del servidor

El cliente solo muestra. Cada regla vive en la base (función + disparador) y el servidor la pregunta antes
para dar el mensaje; la pantalla nunca decide.

### 4.1 Licencia verificada y vigente

1. El negocio sube número LID, tipo, vencimiento y foto del documento en Tu página › Licencias (`source = 'panel'`,
   `status = 'review'`). No vende.
2. Entra a la cola `lic` con plazo de 72 h (el que ya tiene). Una persona del equipo abre el registro público
   del PLCB (enlace de `license_kinds.registry_url`), compara nombre, dirección, tipo, estado y vencimiento, y
   marca permisos (vino, RTD, domingo, transportista). Queda `verified_how = 'registro_plcb'` y un evento.
   **Paso doble** (el patrón de `apps/web/app/admin/dos-pasos`): quien verifica no puede ser dueño ni equipo
   del negocio (guardián existente de 0260, «el equipo no actúa sobre su negocio»).
3. `alcohol_licencia_vigente()` decide. Al pasar `expires_on`: deja de vender en ese minuto, sin intervención.
   El barrido (cada minuto, `lib/barrido.ts`) solo hace lo visible: avisos a 30, 7 y 1 día, evento `vencida`,
   refresco del derivado y vuelta a la cola. Si el barrido se cae, **la venta igual se apaga**.
4. Pedidos vivos cuando vence: los ya pagados y aún no entregados se entregan o no según diga el abogado
   (§11 #2); de fábrica lo más estricto: **no se entregan**, vuelven al panel y se devuelve el alcohol al cliente.
5. Revocada, retirada o «no aparece»: igual que vencida, al instante.

### 4.2 Edad al pagar

- Con alcohol en el carrito, el pago exige `edad_21_vigente(user)`. Si no, la pantalla pide la fecha de
  nacimiento; `declararEdad(userId, fecha, contexto)` (nueva, `lib/alcohol-edad.ts`) calcula con la fecha de hoy
  **en la ciudad** (`hoy_en_ciudad`), inserta el resultado y olvida la fecha.
- `menor` → el pedido no se crea, el alcohol sale del carrito y el resto se puede pedir. Sin sermón.
- La declaración es de la **persona que recibe**: antes de pagar se dice «Quien reciba debe ser la persona del
  pedido, tener 21 o más y mostrar su identificación. Si no, el pedido vuelve.» (texto a aprobar).
- La base lo repite: `operations_alcohol_edad` rechaza insertar una operación con `alcohol = true` sin
  declaración vigente del `user_id`.

### 4.3 Identificación en la mano, con resultado registrado

- **Para recoger:** el panel no deja marcar «Lo recogió» sin `revisarId(...)` con resultado `ok`
  (`where_at = 'mostrador'`, `by_kind = 'equipo'`). Es el «Revisé la ID» que fase4-mercados §Preguntas #4 dejó
  dicho y nunca se construyó (no hay código con `id_checked_by`).
- **A domicilio, repartidor del negocio:** `pasoRepartidor(…, "entregado")` (`lib/repartidor.ts` L218) exige,
  en la misma transacción, una fila `alcohol_id_checks` con `result = 'ok'` de **ese** repartidor para **ese**
  pedido, de los últimos N minutos y a menos de X metros de la dirección (los dos en Configuración). El código
  de entrega del cliente que ya existe se pide igual: son dos pruebas distintas.
- Qué teclea quien revisa: tipo de ID, fecha de nacimiento del ID, fecha de vencimiento, y tres
  confirmaciones (la foto es de la persona · el nombre es el del pedido · no se ve tomada). El servidor
  calcula `age_ok` e `id_expiry_ok`; cualquier «no» da el resultado que corresponde y **no hay botón para
  saltarlo**.
- La base: `operations_alcohol_entregado` rechaza pasar a entregado/recogido una operación con alcohol sin su
  revisión `ok`. Vale para todo camino (panel, repartidor, Drive, barrido, Super Admin).
- Nunca «dejar en la puerta»: `DeliveryPrefs` no ofrece esa opción si el carrito tiene alcohol, y el servidor
  la rechaza.

### 4.4 Sin ID = no se entrega y vuelve; quién paga qué

Resultados que no entregan: `sin_id`, `menor`, `id_vencida`, `no_coincide`, `tomado`, `se_nego`, `no_esta`.

**Flujo (repartidor propio):** resultado → el pedido pasa a «de vuelta» → el repartidor lo lleva al negocio →
el negocio confirma «Volvió a la tienda» (y qué volvió) → se cierra con `status_detail = 'devuelto'`, nunca
«Entregado». Es el mismo cierre que ya hace `devueltoPorDoorDash` (`lib/mercado.ts` L268): rastro en
`operation_events`, aviso al cliente y al negocio (`merc_devuelto`, `biz_merc_devuelto`, 0437) y cobro de lo
real con `liquidarMercado`. La función nueva `devueltoSinId(opId, checkId)` reusa ese camino; no se duplica.

**Flujo (Drive, cuando se encienda):** `action_if_undeliverable: "return_to_pickup"` → la entrega llega como
`returned` → `cerrarSiFalta` → `devueltoPorDoorDash`, como hoy.

**Dinero.** Lo ya decidido (BO #4, plan Drive §4.8, `drive-dinero-calculo.ts` cierre `culpa_cliente`): al
cliente no se le devuelve el pedido ni la entrega; la vuelta la pone To'Latino los primeros 60 días con
DoorDash en la ciudad (`drive_vuelta_absorbe`) y después el negocio. Eso se pensó para comida, que no se
recupera. El alcohol cerrado **sí vuelve al estante**. Propuesta (decisión F2):

| Concepto | Quién paga con alcohol devuelto por falta de ID | Igual a BO #4 |
|---|---|---|
| Líneas de alcohol que volvieron cerradas | **Se devuelven al cliente** (menos `alcohol_reposicion_cents`, de fábrica $0) | No: cambia, como Instacart |
| Comida y demás líneas del mismo pedido | Se cobran (no se recuperan) | Sí |
| Cargo de entrega, cargo de servicio (BO #1), pedido pequeño (BO #2) | Se cobran | Sí |
| Propina | Íntegra a quien hizo el viaje | Sí |
| Costo de la vuelta con Drive (60 % de la tarifa, §4.8) | To'Latino los primeros 60 días; después el negocio | Sí |
| Comisión de To'Latino sobre el alcohol devuelto | No se cobra (no hubo venta) | — |

Ejemplo: 1 pollo $14 + 1 six-pack $12, entrega $4.99, servicio $2.08, propina $3. Sin ID: se devuelven $12
(y su impuesto); se cobran $14 + impuesto + $4.99 + $2.08 + $3. Si el fundador prefiere la regla de DoorDash
(no se devuelve nada), es un valor: `alcohol_devuelve_lineas = false`.

Implementación: el cierre `culpa_cliente` gana un dato, `devuelveLineas` (centavos de alcohol que volvieron),
que entra como devolución parcial al cliente con cargo a la parte del negocio (el negocio recupera el
producto). Lo escribe Opus dentro de `planDeCierre` en `drive-dinero-calculo.ts` y lo revisa otro modelo; el
guardián `devolverCoincide` debe seguir en verde.

**Repetición:** tres devoluciones por ID en 90 días de una misma cuenta abren caso en la cola `alc` y el
Super Admin puede quitarle el alcohol a esa cuenta (estado, con motivo y apelación: `ocultarAvisaYApela`).

### 4.5 Horas, límites y direcciones

`alcohol_puede_vender` evalúa, en orden, y devuelve el primer motivo (`{motivo, es, en, dato}`):

1. `produccion` — el candado (§4.8).
2. `apagado` — `flag_en_ciudad('alcohol.venta', ciudad)`.
3. `licencia` — `alcohol_licencia_vigente(negocio)` es null.
4. `negocio` — `business_alcohol_rules.vende` apagado o categoría que no es Restaurantes, Mercados o Noche.
5. `articulo` — una línea con `restricted = 'alcohol'` sin `alcohol_class`/`alcohol_ml`, o de una clase con
   límite 0 para esa licencia (licor; vino sin `permiso_vino`; RTD sin `permiso_rtd`).
6. `limite` — la suma por clase del carrito supera el máximo de la regla.
7. `hora` — ahora (y, en un pedido programado, también la hora de entrega) cae fuera de las horas de la regla
   para ese día, en la zona horaria de la ciudad. Se vuelve a evaluar al despachar: un pedido pagado a las
   22:50 que saldría después del corte no sale [verificar si lo que cuenta es la hora del pago o de la entrega,
   §11 #6; de fábrica las dos].
8. `pago` — con `solo_tarjeta`, el pedido no puede ser en efectivo ni «pago en la tienda».
9. `edad` — sin declaración vigente.
10. `modo` — pickup o entrega no encendidos por el negocio; con entrega, `alcohol_quien_lleva` no encuentra a nadie.
11. `direccion` — `alcohol_direccion_prohibida(...)`.
12. `activo` — con `un_pedido_activo`, ya hay otro pedido con alcohol vivo de esa persona en ese negocio.

La función es **una** y la usan: `opcionesMercado` y `menuPublico` (para pintar «21+» y si se puede pedir),
`crearPedido` (`lib/pedir.ts` L299), `crearPedidoMercado` (`lib/mercado.ts` L115), el despacho, el panel y el
Super Admin. Los tres filtros `age_min = 0` de `lib/mercado.ts` pasan a
`(i.age_min = 0 or alcohol_vendible(i.id, …))`. La base lo repite con `operation_lines_alcohol` al insertar.

**Lo que sigue prohibido sobre alcohol, sin cambio:** ofertas (`oferta_precio`, 0178; guardián en
`run.mjs` L10471–10475), cupones y puntos [no comprobé que cupones lo excluya: el encargo 9al-5 lo revisa y, si
no, lo añade], EBT, artículo gratis, sustitución por otro alcohol sin el OK del cliente, y aparecer en
Novedades o campañas.

### 4.6 Quién puede llevarlo

`alcohol_quien_lleva(negocio, pedido)` devuelve el primero que cumple, o nadie:

| Quién | Condición | Estado en este bloque |
|---|---|---|
| Repartidor del negocio (`delivery_drivers`) | `repartidor_puede_alcohol` (RAMP aprobada y vigente) y, con `exige_transportista`, `alcohol_licenses.transportista` vigente; solo las clases de `entrega_clases` | Se construye (sandbox) |
| DoorDash Drive | `flag alcohol.drive` en la ciudad **y** adenda de alcohol registrada en Integraciones **y** `business_alcohol_rules.drive_ok` (solo Super Admin) **y** consentimiento del cliente para que DoorDash procese su ID | Tubería apagada (9al-12) |
| Uber Direct | `uber_ok` + verificación de ID de Uber (BR) | Hueco; su plan no existe |
| Repartidor independiente, Mandao, Envíos (9w) | **Nunca** (`reparto-prohibidos` conserva alcohol) | Sin cambio |

Si nadie puede: el checkout ofrece solo pickup con el motivo («Este pedido lleva cerveza: solo para recoger»),
el patrón de `soloPickupDrive` (`lib/drive-despacho.ts` L129).

**Drive, en concreto** (0424 lo dejó escrito: «cuando llegue BQ será una migración propia con su guardián, no
un cambio de esta función»): `drive_prohibido` **no se toca**. Se añade `drive_prohibido_bq(...)`, que la
envuelve: devuelve lo mismo salvo cuando el único motivo es `articulo/alcohol`, todas las líneas restringidas
son alcohol clasificado y se cumplen las cuatro condiciones de la tabla. `drive_deliveries_prohibidos` y
`driveSePuede` pasan a preguntar a la envoltura. `drive-proveedor.ts` manda `order_contains: {alcohol: true}`,
`action_if_undeliverable: "return_to_pickup"` y `contactless_dropoff: false` (L261–262 ya arman los dos
últimos campos desde parámetros). Esto obliga a ajustar afirmaciones de `driveNoLlevaProhibidos`: se dice en
§9.3 y es decisión del fundador (AM: ninguno se afloja sin él).

### 4.7 Auditoría y seguridad

- Cada escritura del equipo o del negocio sobre licencia, reglas, direcciones, constancias y banderas deja su
  renglón en `audit_entries` (guardianes `auditoriaLegible`, `accionesConAcceso`).
- RLS: `alcohol_id_checks` y `age_attestations` las lee la persona dueña (las suyas), el negocio (las de sus
  pedidos, sin `geo`) y el equipo con permiso; `driver_alcohol_certs` como `driver_documents` (E5/BM: `qAcceso`).
  Documentos por URL firmada de vida corta (`lib/entrega-privada.ts`), nunca por `/medios/`.
- Abuso: límite de intentos de `declararEdad` y de `revisarId` (el patrón de `entrega_codigo_intentos`);
  un repartidor no puede registrar `ok` lejos de la dirección; el dueño no puede revisar el ID de su propio
  pedido como cliente.
- Velocidad (regla 5): `alcohol_puede_vender` es una función `stable` sobre índices; presupuesto ≤ 5 ms por
  carrito; sin N+1 (una llamada por carrito, no por línea).

### 4.8 Candado de producción

`alcohol_puede_vender` devuelve `produccion` si el entorno es producción y no existe la fila
`platform_config('alcohol.abogado_ok')`. Esa fila **solo la inserta una migración fechada que cite la letra de
la decisión** del fundador tras la respuesta del abogado; ninguna pantalla la escribe. El guardián afirma que
ninguna migración la inserta todavía y que ninguna acción del servidor la toca. Es el patrón del candado del
simulador (`simuladorAislado`). La semilla de alcohol tampoco corre en producción (regla 13).

---

## 5. Stripe: `on_behalf_of` en pedidos con alcohol

### 5.1 Cómo se cobra hoy (comprobado en `apps/web/lib/pagos/pasarela.ts`)

- **Cargo con destino:** `pasarela.retener` (L196) crea el PaymentIntent en la cuenta de la plataforma con
  `capture_method: "manual"`, `application_fee_amount` y `transfer_data: { destination }` (L229); `cobrarFuera`
  igual (L481). **No hay `on_behalf_of` en ningún lado**: hoy el vendedor de registro es To'Latino.
- Las cuentas de negocio son Express con `card_payments` y `transfers` pedidas (L580): ya tienen lo que
  `on_behalf_of` necesita [verificar que `card_payments` esté `active` en la cuenta al cobrar].
- Pedidos: `retenerPedido` (`lib/cobros.ts` L61) → `pasarela.retener`; mercado suma el extra del peso
  (`lib/mercado.ts` L534) y la renovación de la retención (`lib/renovar-retencion.ts` L89).

### 5.2 Qué cambia

- `InRetener` gana `aNombreDe?: string`. Con valor, el PaymentIntent lleva `on_behalf_of: <cuenta del negocio>`
  **además** de `transfer_data.destination` (la misma cuenta) y `application_fee_amount`. Según la
  documentación de Stripe, así la cuenta conectada es el vendedor de registro: su nombre sale en el estado de
  cuenta del cliente y el cargo se liquida como suyo. El dinero sigue el mismo camino de hoy.
- **Quién decide:** no el llamador. `retenerPedido` lee `operations.alcohol` y pasa `aNombreDe`; la base lo
  exige en `payments` (§3.4). Toda retención posterior del mismo pedido (extra por peso, renovación, cobro
  fuera de sesión) hereda el valor de la primera: un pedido no cambia de vendedor a mitad.
- **Carrito mixto** (comida + cerveza): un solo cargo, todo a nombre del negocio. El negocio ya es quien vende
  la comida; lo que cambia es el nombre en el estado de cuenta.
- **Convive con lo actual:** todo pedido sin alcohol sigue idéntico (sin `on_behalf_of`). Extender
  `on_behalf_of` a todo es otra decisión, con efecto en contracargos y en el nombre que ve el cliente; no es
  de este bloque.
- Devoluciones, disputas, liberación, captura parcial: mismas llamadas sobre el mismo PaymentIntent. Con
  `on_behalf_of` la disputa es del negocio como vendedor, pero Stripe sigue haciendo responsable a la
  plataforma de saldos negativos [verificar con el contador y en el panel de Stripe]; `disputaResponder` no
  cambia.
- El recobro de Drive al negocio (plan Drive §4.5) y el cargo de servicio de BO no cambian de mecánica.
- **Simulador:** `sim_intents.on_behalf_of`; el contrato (`scripts/contrato-stripe`) suma el campo y lo
  compara con la especificación. Sin esto el guardián `simuladorAislado` no puede afirmar nada.
- **Recibo:** un pedido con alcohol dice «Vendido por {negocio} · Licencia PLCB #…» y, aparte, los cargos de
  To'Latino (servicio, entrega) con su nombre.

### 5.3 Lo que queda como pregunta (no se decide aquí)

- ¿Puede To'Latino cobrar una **comisión porcentual** (10 %) y el **cargo de servicio** (8 %) sobre la parte
  de alcohol sin que se entienda que participa en la venta o en la licencia? Mientras conteste el abogado,
  las dos cosas son configurables aparte para alcohol: `alcohol_comision_pct` (de fábrica igual que el resto)
  y `alcohol_servicio` (`igual` · `sin_alcohol` = el 8 % se calcula sin las líneas de alcohol · `fijo`).
  Recomendación prudente para el sandbox: dejarlas iguales y cambiarlas con la respuesta (F4).
- ¿Basta `on_behalf_of` para que To'Latino no sea vendedor ante el PLCB? Es la pregunta de BQ.

---

## 6. Noche: botellas y tragos solo con la misma licencia

Hoy (comprobado): `KINDS_NOCHE = ["cover","lista","mesa","vip","evento","fecha"]` (`lib/servicios.ts` L115); el
alta de Noche no ofrece Menú, Tienda ni Pedidos (`lib/onb/datos.ts`); el consumo mínimo de la mesa se paga en
el local; la licencia `pa_plcb` es sello.

- **Qué se abre:** dos servicios nuevos, `botella` y `trago`, que el panel solo deja crear y el público solo
  ve si `alcohol_licencia_vigente(negocio)` y `flag alcohol.noche`. Siempre **consumo en el local**: no hay
  para llevar ni entrega desde Noche.
- **v1 (en este bloque):** `botella` como complemento de una reserva de `mesa` o `vip` **confirmada**
  (`lib/noche-reservas.ts`): se elige al reservar o después, se retiene con la misma tarjeta a nombre del
  negocio y se cobra cuando el local marca «Servida». Antes de servir, el panel exige `revisarId`
  (`where_at = 'mesa'`) de **quien hizo la reserva**; sin ID no se sirve y se libera la retención de la botella
  (no hubo venta; el depósito de la mesa sigue su regla de hoy).
- **`trago`** (pedir a la barra desde la mesa): la tabla y la regla quedan, la pantalla va a DESPUES.
- **Edad del local:** un local 18+ (`min_age = 18`) puede vender botella solo a quien declaró 21+ y pasó ID;
  el aviso de pulsera de hoy se conserva.
- **Límites:** los de consumo en el local no son los de «para llevar»; `alcohol_rules` lleva un juego aparte
  (`en_local jsonb`) [verificar: horas de servicio y reglas de descuento/«happy hour» de PA, §11 #10]. De
  fábrica: sin descuentos, sin «barra libre», sin paquetes por precio fijo.
- **Vencimiento de la licencia:** con la licencia vencida, `botella` y `trago` desaparecen de la ficha y las
  botellas ya reservadas se liberan con aviso; la mesa sigue.
- **La puerta** (lista y mesas, `lib/puerta*.ts` es de eventos; la de Noche vive en `NocheReservas`): el
  resultado «sin identificación» que ya existe (cola `noid`) no cambia.

---

## 7. El triángulo, pantalla por pantalla (regla 8)

**Aviso (regla 7):** ninguna de estas pantallas está en el prototipo `tolatino-master+` (comprobado solo por
los planes de fase 4 y 6, que dicen «no está en el diseño»; no hice grep de la memoria del diseño para cada
una). Todo se compone con piezas que ya existen; lo que falta se **pregunta** antes de construir (§7.5). Cada
pantalla: componer → captura real en teléfono y escritorio → OK → conectar.

Piezas: los nombres son los de `packages/ui/src/ds/catalogo.ts` (132) y los bloques del panel
(`packages/ui/src/panel/Bloques.tsx`: `note`, `field`, `rows`, `kv`, `tabs`, `acts`, `lock`, `step`, `timeline`,
`kpis`, `chips`, `hours`, `photos`, `group`, `head`, `empty`).

### 7.1 Panel del negocio

| Pantalla | Qué hace | Piezas | Archivo (existente) |
|---|---|---|---|
| Tu página › Licencias › Licencia de licor | Número LID, tipo, vencimiento, permisos, foto del documento; estado real (en revisión · verificada hasta el … · vence en N días · vencida); «Renovar» | `head`, `field`, `photos`, `kv`, `note` (tono aviso/peligro), `timeline` | Donde hoy vive Licencias de 4h-3 / 4na [no comprobé el archivo] |
| Lo que vendes › un artículo › «Alcohol» | Clase, contenido de la unidad, grado; con licencia no vigente, `lock` con el motivo | `group`, `field`, `chips`, `lock`, `note` | `apps/web/app/panel/Menu.tsx`, `MercadoPanel.tsx` (junto a «¿DoorDash lo puede llevar?» de 9dd-4) |
| Pedidos › Entrega › «Alcohol» | Vender alcohol sí/no; para recoger; con mi equipo; estado de DoorDash (solo lectura: «lo enciende To'Latino»); horas y límites de **su** licencia en solo lectura | `group`, `field`, `kv`, `hours`, `note` | `apps/web/app/panel/Entrega.tsx` (`entregaBloques`, `entregaMercado`) |
| Pedidos › un pedido con alcohol | Etiqueta «21+»; «Revisar identificación» antes de «Lo recogió»; con entrega: quién lo lleva y si tiene RAMP; «Volvió a la tienda» con lo que volvió | `Tag`, `step`, `acts`, `kv`, `timeline`, `ReasonConfirm` | `Pedidos.tsx`, `MercadoPanel.tsx`, `acciones-pedidos.ts`, `acciones-mercado.ts` |
| Equipo › Repartidores › constancia RAMP | Subir constancia y vencimiento por repartidor; estado; aviso de vencimiento | `rows`, `photos`, `field`, `note` | `apps/web/app/panel/Equipo.tsx`, `acciones-repartidores.ts` |
| Noche › Servicios › Botellas | Crear `botella` (nombre, contenido, precio); solo con licencia; «Servida» con ID | `rows`, `field`, `lock`, `step` | `Noche.tsx`, `NocheReservas.tsx`, `acciones-noche.ts` |
| Cobros | Los pedidos con alcohol dicen «cobrado a tu nombre»; devoluciones por ID | `kv`, `rows`, `note` | `Cobros.tsx` |

### 7.2 Super Admin

| Pantalla | Qué hace | Piezas | Archivo (existente) |
|---|---|---|---|
| Colas › Licencias (tipo alcohol) | Verificar contra el registro del PLCB, permisos, vencimiento; paso doble; rechazar con motivo | `QueueCard`, `AdminRow`, `ReasonConfirm`, `AuditLog` | `Colas.tsx`, `acciones-colas.ts` |
| Colas › Alcohol (`alc`) | Menor que reintenta, devoluciones repetidas, revisiones sospechosas, licencia por vencer con ventas | `QueueCard`, `DenseTable` | `Colas.tsx` |
| Negocio 360 › Lo que vende › Alcohol | Licencia, reglas del negocio, `drive_ok` / `uber_ok`, pausar la venta de alcohol de ese negocio con motivo | `AdminList`, `AdminNote`, `AuditRow`, `ReasonConfirm` | `N360.tsx`, `N360Oper.tsx`, `acciones-negocios.ts` |
| Catálogo › Alcohol › Reglas | `alcohol_rules` por tipo de licencia: horas, límites, clases que se entregan, banderas; cada cambio es versión nueva con motivo; marca «confirmado por el abogado» | `DenseTable`, `AdminNote`, `AuditLog`, `Pager` | `Catalogo.tsx` (junto a Licencias), como `Prohibidos.tsx` |
| Catálogo › Alcohol › Direcciones prohibidas | Alta y retiro de zonas (códigos postales o polígono) | `DenseTable`, `RadiusMap` [ver §7.5], `ReasonConfirm` | Nuevo módulo en `Catalogo.tsx` |
| Sistema › Interruptores | `alcohol.venta`, `.entrega`, `.noche`, `.drive` por ciudad; el candado de producción se ve y **no** se toca | `AdminList`, `AdminNote` | `SistemaFlags.tsx` |
| Transacciones › filtro «con alcohol» | Pedido, licencia con que se vendió, revisión de ID y su resultado, a nombre de quién salió el cobro | `DenseTable`, `AuditLog`, `ReceiptCard` | `Transacciones.tsx`, `lib/admin-tx.ts` |
| Repartidores › constancias RAMP | Aprobar o rechazar; lista de las que vencen | `DenseTable`, `QueueCard` | `PapelesVencen.tsx`, `Repartidores.tsx` |
| Usuario 360 | Declaraciones de edad (resultado y fecha, nunca la fecha de nacimiento), devoluciones por ID, quitar alcohol a la cuenta | `AdminList`, `AuditLog` | `U360.tsx` |
| Integraciones › DoorDash | Adenda de alcohol: registrada sí/no, fecha (apagado) | `AdminNote`, `AdminList` | `Integraciones.tsx`, `DriveAdmin.tsx` |
| Analítica | Pedidos con alcohol, % devueltos por ID, licencias por vencer (ya cuenta `pa_plcb` vencidas, `lib/admin-analitica.ts` L218) | `KpiRow`, `BarChart` | `Analitica.tsx` |

### 7.3 Cliente (web y app To'Latino)

| Pantalla | Qué hace | Piezas |
|---|---|---|
| Ficha del negocio y catálogo | Artículo con «21+»; línea «Vendido por {negocio} con licencia del PLCB»; fuera de horas: «Se vende de 9 AM a 11 PM» y no se puede añadir | `MenuItemRow`, `MenuTile`, `Tag`, `InfoCard` |
| Carrito | Suma por clase contra el límite («Máximo 2 six-packs por pedido»); sin «dejar en la puerta» | `CartLine`, `QtyStepper`, `OrderBar`, `DeliveryPrefs`, `InfoCard` |
| Pago › «Confirma tu edad» | Fecha de nacimiento, casilla «soy quien recibe», aviso del ID y de la vuelta | `StepHeader`, **campo de fecha [falta, §7.5]**, `OptionCard`, `UnderstoodBar`, `PaymentSummary` |
| Pago › solo para recoger | «Este pedido lleva cerveza: solo para recoger» | `InfoCard` (patrón de 9dd-4) |
| Tu pedido | Recordatorio «ten tu identificación»; estados «de vuelta a la tienda» y «devuelto» con lo que se cobró y lo que se devolvió | `OrderTracker`, `ReceiptCard`, `TotalBar`, `HelpReasonList` |
| Noche › reservar mesa › botella | Añadir botella; aviso de ID; qué pasa sin ID | `AddOnRow`, `DepositNote`, `DepositOutcomes`, `PaymentSummary` |
| Página de la licencia | Ya existe (`licenciaPagina`); suma vencimiento y «vende por la app» | `InfoCard` |
| Mi cuenta › Privacidad | Qué se guarda de la edad (resultado y fecha de la declaración), borrar | `CompleteAccount`, `InfoCard` |

[No comprobé las rutas de `apps/web/app/(app)` de cada una; el encargo las localiza antes de tocar.]

### 7.4 Repartidor (y mostrador)

| Pantalla | Qué hace | Piezas | Archivo |
|---|---|---|---|
| Oferta y pedido | Etiqueta «21+ · revisa identificación»; si su constancia no está vigente no recibe pedidos con alcohol y ve por qué | `Tag`, `InfoCard` | `apps/web/app/repartidor/Repartidor.tsx`, `turno-bloques.ts` |
| «Llegué» › Revisar identificación | Tipo de ID, fecha de nacimiento, vencimiento, tres confirmaciones; resultado claro («Puedes entregar» / «No entregues») | `StepHeader`, `OptionGroup`, **campo de fecha [falta]**, `UnderstoodBar`, `ReasonConfirm` | `Repartidor.tsx`, `acciones.ts`, `lib/repartidor.ts` |
| No se puede entregar | Motivo (los 7), texto que decirle al cliente, «Volver a la tienda» con navegación | `HelpReasonList`, `ReasonConfirm`, `OrderTracker` | La hoja de problemas (`PROBLEMAS`, L310) suma los motivos de alcohol |
| Mi cuenta › constancia RAMP | Estado y vencimiento (la sube el negocio) | `InfoCard` | `cuenta-bloques.ts` |
| Sin conexión | La revisión de ID **no** se puede hacer sin señal (no se entrega alcohol sin servidor) | pantalla de `sin-conexion` existente | — |

La app **Puerta** (eventos) no cambia: en eventos no se vende alcohol.

### 7.5 Piezas que faltan (se preguntan antes de construir)

1. **Campo de fecha de nacimiento** (cliente y repartidor): no hay `DateField` en el catálogo; `DateStrip` y
   `TimeSlots` son para elegir día y hora de un servicio. Propuesta a preguntar: tres `SelectBox` (mes, día,
   año) o el `field` del panel con tipo fecha.
2. **Etiqueta «21+»**: probablemente `Tag` con un tono que ya exista; confirmar cuál.
3. **Editor de zona en mapa** (direcciones prohibidas): `RadiusMap` es radio, no polígono. v1 con códigos
   postales (sin mapa) evita la pieza nueva.
4. **Escáner de ID**: no existe y no se pide en la v1.
5. Textos legales del pago (edad, vuelta, vendedor): los aprueba el fundador en la captura y el abogado.

### 7.6 Las tres puntas, comprobadas al cierre

| Opción | Panel | Página / cliente | Super Admin |
|---|---|---|---|
| Licencia | La sube y ve su estado | Sello con vencimiento | La verifica, la revoca |
| Artículo con alcohol | Lo clasifica | Lo ve con «21+», lo pide o no según la regla | Lo ve en 360, puede pausarlo |
| Vender / recoger / entrega | Lo enciende | Ve los modos que hay | Pausa por negocio, bandera por ciudad |
| Reglas (horas, límites) | Las ve | Ve el motivo cuando no puede | Las edita con versión |
| Revisión de ID | La hace (mostrador) | Sabe que se la pedirán, ve el resultado | La audita |
| Devuelto sin ID | Confirma la vuelta | Ve qué se cobró y qué se devolvió | Cola y transacción |
| RAMP | La sube | — (no aplica: es interno) | La aprueba |
| Botella (Noche) | La crea y la sirve | La añade a su mesa | La ve y la pausa |

Casos límite del cierre: licencia que vence con un pedido en camino; cambio de regla con carritos abiertos
(no retroactivo: el pedido pagado guarda su regla); negocio que apaga alcohol con pedidos vivos; repartidor
cuya constancia vence a mitad de turno; cliente que cambia la dirección a una zona prohibida después de pagar;
dos pestañas pagando el mismo carrito; cuenta borrada con pedido vivo; cambio de horario de verano en el corte.

---

## 8. Ayuda para El Compa (regla 9), ES/EN

En `docs/ayuda/` con el formato de las existentes (qué hace, cómo se usa, qué pasa en cada caso, FAQ):

| Archivo | Para quién | Nota |
|---|---|---|
| `alcohol-pedir.md` | Cliente | Edad, ID, quién recibe, horas, límites, por qué solo para recoger |
| `alcohol-sin-identificacion.md` | Cliente | Qué pasa si no hay ID, qué se cobra y qué se devuelve |
| `panel-alcohol-licencia.md` | Negocio | Subir, verificación, vencimiento, renovación |
| `panel-alcohol-vender.md` | Negocio | Clasificar artículos, modos, horas y límites, cobro a su nombre |
| `panel-alcohol-entrega-y-ramp.md` | Negocio | Constancia, revisión en mostrador, la vuelta |
| `repartidor-alcohol.md` | Repartidor | Cómo revisar, qué decir, cuándo no entregar |
| `noche-botellas.md` | Cliente y negocio | Botella con la mesa |
| `admin-alcohol.md` | Equipo | Colas, reglas, direcciones, interruptores, candado |
| Se **reescriben**: `ebt-y-edad.md`, `licencia-de-licor.md`, `noche-en-la-ficha.md`, `lista-y-mesa-de-noche.md` | — | Hoy dicen «la app no vende alcohol» |

El Compa nunca da consejo legal ni dice que algo «es legal»: remite a la licencia del negocio y a las reglas
que ve en pantalla. No se publica ninguna ayuda hasta que la función pase a producción.

---

## 9. Guardianes

### 9.1 `alcoholSoloConLicencia` reemplaza a `alcoholNoSeVende` (más estricto)

`alcoholNoSeVende` (`guardianes/run.mjs` L2043–2072) afirma hoy: (a) `KINDS_NOCHE` es exactamente seis tipos;
(b) el alta de Noche no ofrece Menú, Tienda ni Pedidos; (c) los extras de eventos son cuatro tipos y la lista
`ALCOHOL` de `lib/evt-comun.ts` es la misma que `evt_extras_ok` en la base; (d) `normalizar` rechaza un extra de
alcohol antes de guardar; (e) el editor de eventos no sugiere botellas.

El nuevo **conserva (b), (c), (d) y (e) literalmente**, cambia (a) y añade:

| # | Afirma | Dónde mira |
|---|---|---|
| 1 | (a') `KINDS_NOCHE` son los seis de antes más `botella` y `trago`, **y** crear o publicar uno de esos dos pasa por `alcohol_licencia_vigente` en el servidor y en la base | `lib/servicios.ts`, 0445 |
| 2 | La última definición de `alcohol_licencia_vigente` exige `status = 'valid'`, `license_kinds.alcohol`, `member_id is null`, `verified_at is not null` y `expires_on >= hoy_en_ciudad(...)`; no lee `lic_valid`, `alcohol_ok` ni ningún derivado | migraciones (`ultimaFn`) |
| 3 | La última `alcohol_puede_vender` evalúa los 12 motivos de §4.5 y el primero es el candado de producción; no tiene parámetro ni interruptor que salte un motivo | migraciones |
| 4 | Ninguna migración inserta `alcohol.abogado_ok`; ninguna acción del servidor ni pantalla lo escribe | migraciones, `apps/web` |
| 5 | Existen y están activos los disparadores `operation_lines_alcohol`, `operations_alcohol_edad`, `operations_alcohol_entregado`, `payments_alcohol_obo` y ninguna migración posterior los quita | migraciones |
| 6 | `crearPedido` y `crearPedidoMercado` llaman a la decisión **antes** de retener; los tres filtros de `lib/mercado.ts` son `age_min = 0 or alcohol_vendible(...)` y no hay otro camino que inserte líneas | `lib/pedir.ts`, `lib/mercado.ts` |
| 7 | Tabaco y vape: `items_edad_en_tienda` nuevo sigue atando a la tienda todo `age_min > 0` sin `alcohol_class`; ningún artículo con `restricted` distinto de `alcohol` es vendible por esta vía | 0439 |
| 8 | `pasoRepartidor("entregado")` y «Lo recogió» exigen la revisión `ok` en la misma transacción; no existe acción que inserte un `alcohol_id_checks` con `ok` sin los cuatro booleanos en verdadero | `lib/repartidor.ts`, `lib/mercado.ts`, `lib/alcohol-id.ts` |
| 9 | `retenerPedido`, el extra por peso y la renovación pasan `aNombreDe` cuando la operación tiene alcohol; `pasarela.retener` lo manda como `on_behalf_of` y el simulador lo guarda | `lib/cobros.ts`, `lib/pagos/pasarela.ts`, `lib/renovar-retencion.ts` |
| 10 | `alcohol_quien_lleva`: el independiente y Mandao nunca; Drive solo por `drive_prohibido_bq` con las cuatro condiciones; `business_alcohol_rules.drive_ok` solo lo escribe el equipo; `drive-proveedor.ts` manda `order_contains.alcohol`, `return_to_pickup` y sin contacto en falso cuando hay alcohol | 0443, 0446, `lib/drive-*.ts` |
| 11 | Sin promociones: `oferta_precio`, `guardarNovedad`, `itemsNovedad` siguen excluyendo 21+ (hoy L10471–10475); cupones y EBT nunca sobre una línea con `alcohol_class` | migraciones, `lib/novedades.ts` |
| 12 | Privacidad: ninguna tabla de 0438–0446 tiene columna de fecha de nacimiento, número o imagen de ID; `declararEdad` y `revisarId` no escriben la fecha en base, registro ni aviso; `sinFechaDeNacimiento` y `sinImagenDeID` no cambian | migraciones, `lib/alcohol-*.ts` |
| 13 | `alcohol_rules`, `business_alcohol_rules`, `alcohol_license_events`, `age_attestations`, `alcohol_id_checks` son de solo inserción (disparador `*_inmutable`) | migraciones |

**Por qué es más estricto:** todo lo que el viejo prohibía y BQ no abrió sigue prohibido con el mismo texto;
lo que BQ abrió pasa de «prohibido por lista» a «permitido solo si se cumplen 12 condiciones comprobadas en
la base». No hay ningún camino que hoy falle y mañana pase sin licencia.

### 9.2 Al revés (`pruebas/alreves/alrevesAlcohol*.cjs`, repartidos en `pruebas/reparto-alreves.json`)

Mismo formato que `alrevesDriveProhibidos.cjs`: cada caso rompe una pieza y exige que el guardián (o la base)
lo cace. Mínimo:

`alrevesAlcoholLicencia.cjs` — quitar `expires_on >=` · aceptar `status = 'review'` · leer el derivado ·
aceptar licencia de una persona del equipo · quitar `verified_at`.
`alrevesAlcoholVenta.cjs` — quitar cada uno de los 12 motivos (12 casos) · saltar la decisión en
`crearPedido` · volver un filtro de mercado a «sin condición» · soltar un disparador · insertar el candado.
`alrevesAlcoholEdadId.cjs` — entregar sin revisión · aceptar revisión de otro repartidor · aceptar `ok` con
`age_ok = false` · guardar la fecha · permitir «dejar en la puerta».
`alrevesAlcoholDinero.cjs` — retener sin `aNombreDe` · renovar sin heredarlo · `on_behalf_of` en un pedido sin
alcohol · devolver el alcohol dos veces en la vuelta.
`alrevesAlcoholLleva.cjs` — independiente con alcohol · Drive sin bandera del negocio · negocio escribiendo
`drive_ok` · sin RAMP · constancia vencida.
`alrevesAlcoholNoche.cjs` — crear `botella` sin licencia · servir sin ID · oferta sobre alcohol.

Regla AG: los al revés y los guardianes no se repiten nunca; uno rojo es rojo.

### 9.3 Guardianes existentes que se tocan (decisión del fundador, AM)

| Guardián | Cambio | Sentido |
|---|---|---|
| `alcoholNoSeVende` | Renombrado y ampliado (§9.1) | Más estricto (BQ lo manda) |
| `driveNoLlevaProhibidos` | Las afirmaciones sobre el disparador y `driveSePuede` pasan a `drive_prohibido_bq`; la de «`drive_prohibido` no depende de un interruptor» **se queda** | Igual de estricto para todo lo demás; alcohol pasa de «nunca» a «solo con 4 condiciones». **Solo en 9al-12** |
| `sinFechaDeNacimiento`, `sinImagenDeID` | **Ninguno** | — |
| `licenciasVuelvenTodas` | Suma las claves de alcohol nuevas | Más cobertura |
| `avisoConPlantilla`, `colaConVista`, `auditoriaLegible`, `accionesConAcceso`, `simuladorAislado`, `devolverCoincide`, `dineroDelServidor` | Deben pasar sin cambio con lo nuevo | — |

---

## 10. Pruebas de punta a punta por caso límite

Archivos `pruebas/e2e/alc9al*.cjs`, en `pruebas/reparto.json`. Todo contra simuladores (pasarela, Drive).

**Licencia** — sin licencia: el artículo no se puede añadir · en revisión: igual · verificada: se puede ·
vence a medianoche de la ciudad con el reloj movido: a las 23:59 vende, a las 00:00 no, **sin correr el
barrido** · revocada con carrito abierto: el pago falla con motivo · licencia de Noche no sirve a otro
negocio del mismo dueño · renovación: vuelve a vender sin tocar artículos.

**Edad** — fecha de 20 años y 364 días: no · 21 hoy: sí (zona de la ciudad, no UTC) · 29 de febrero ·
`menor` y reintento con otra fecha: bloqueado y caso en cola · declaración vencida: se vuelve a pedir · el
resto del carrito se puede pedir sin el alcohol.

**Horas y límites** — un minuto antes y después del corte · domingo sin y con permiso · 192 oz exactas y una
lata más · vino sin permiso · licor siempre 0 · cambio de regla con carrito abierto y con pedido pagado ·
pedido programado dentro de horas que se despacharía fuera · cambio de horario.

**Dirección** — dentro de zona prohibida · fuera del estado · ubicación sin número exacto · cambio de
dirección tras pagar.

**Para recoger** — «Lo recogió» sin revisión: rechazado por la acción **y** por la base · revisión `menor`:
se cierra como no entregado y se devuelve el alcohol · otro miembro del equipo revisa: vale · el dueño como
cliente de su propio negocio: no puede revisarse.

**Entrega propia** — repartidor sin RAMP no recibe la oferta · constancia que vence a mitad de turno ·
entrega con `ok` · cada uno de los 7 resultados negativos → vuelve → «Volvió a la tienda» → cierre `devuelto`
con los montos de §4.4 al centavo · doble toque en «Entregado» · revisión hecha lejos de la dirección ·
sin señal · el proceso cae entre registrar el resultado y cerrar (el patrón de `dlv9dd10`): el barrido lo
termina una sola vez.

**Dinero** — PaymentIntent con `on_behalf_of` en el simulador y en el contrato · carrito mixto · extra por
peso hereda · renovación de retención hereda · devolución parcial del alcohol y conciliación del día
cuadrada · disputa · pedido sin alcohol sin `on_behalf_of` · efectivo rechazado.

**Noche** — botella sin licencia: no existe · botella con mesa confirmada · mesa cancelada libera la botella ·
servir sin ID: rechazado · licencia vence antes de la noche.

**Seguridad (RLS)** — otro negocio no ve revisiones ni constancias · el cliente no ve `geo` del repartidor ·
documento solo por URL firmada · el negocio no puede escribir `drive_ok`.

**Velocidad** — `alcohol_puede_vender` con 50 líneas dentro del presupuesto; catálogo de mercado sin N+1
(guardián de consultas existente, `pruebas/consultas-*.json`).

**Visual y accesibilidad** — las pantallas nuevas en los 9 dispositivos (el campo de fecha con lector de
pantalla y teclado numérico).

---

## 11. Preguntas al abogado (y al contador)

Van a `docs/legal/para-el-abogado.md` como A-67 en adelante (ES/EN, formato «La pregunta · Qué hace hoy
To'Latino · Qué asumimos · Qué cambiaría»), enlazadas con A-40 (licor y Noche) y A-66 (alcohol y Drive), que
ya existen. Ninguna se da por contestada aquí.

1. **Plataforma, no vendedor.** ¿Puede To'Latino, sin licencia, ofrecer la app por la que un negocio con
   licencia vende alcohol, con el cobro a nombre del negocio (`on_behalf_of`)? ¿Qué debe decir el contrato con
   el negocio y los Términos? ¿Hace falta algún registro o permiso de To'Latino ante el PLCB?
2. **Comisión.** ¿Puede To'Latino cobrar un porcentaje de la venta de alcohol (10 %) y un cargo de servicio al
   cliente calculado sobre el alcohol (8 %), o eso es un interés en la licencia? ¿Debe ser una tarifa fija?
3. **Entrega por terceros.** ¿Puede un repartidor de DoorDash o de Uber llevar cerveza o vino de un negocio
   con licencia en PA? ¿Con qué licencia (transportista por contrato) y de quién?
4. **Entrega por el propio negocio.** ¿Sigue exigiéndose la licencia de transportista por contrato y el
   vehículo rotulado (opinión de 2014, aviso 22 de 2015)? ¿Qué clases puede entregar cada tipo de licencia
   (cerveza, vino con permiso ampliado, cocteles listos)? ¿El repartidor puede usar su carro personal?
5. **Tipos de licencia y cantidades.** Tabla completa por tipo (R, H, E, D, cervecería, bodega limitada): qué
   vende para llevar, cuánto por transacción, y si varios pedidos seguidos de la misma persona cuentan como uno.
6. **Horas.** Horas de venta para llevar y para entrega por día, domingo, feriados y día de elecciones; ¿cuenta
   la hora del pago o la de la entrega?
7. **Dónde ocurre la venta.** ¿El pago en línea antes de entregar basta para que la venta ocurra en el local?
   ¿Efectivo al entregar queda prohibido? Si la licencia vence entre el pago y la entrega, ¿se puede entregar?
8. **Identificación.** ¿Qué documentos valen? ¿Qué constancia hay que guardar de la revisión y por cuánto
   tiempo? ¿Hace falta escáner, copia o una declaración de edad firmada para que el negocio esté protegido?
   Nuestra propuesta guarda el resultado y no la imagen: ¿alcanza? ¿Debe recibir la misma persona que pidió?
9. **Quién entrega.** ¿Edad mínima del repartidor? ¿RAMP servidor/vendedor es obligatoria para quien entrega?
   ¿Cuánto dura la constancia?
10. **Noche.** Botella prepagada por la app y servida en la mesa: ¿algún límite? Reglas de descuentos, barra
    libre y precio mínimo; locales 18+.
11. **Direcciones.** Municipios secos, campus, otros locales con licencia, hoteles, lugares públicos: ¿dónde no
    se puede entregar? ¿Hay registro oficial que podamos cargar?
12. **Responsabilidad ante un menor o una persona tomada** (pregunta de BQ): ¿quién responde —negocio,
    repartidor, To'Latino— y qué seguro o cláusula hace falta? ¿Cuánto tiempo conservar las constancias
    tras borrar la cuenta?
13. **Sin ID: el cobro.** ¿Se puede cobrar al cliente el alcohol que no se le entregó, o un cargo de
    reposición? ¿O hay que devolverlo siempre?
14. **(Contador) Impuestos.** Tasa de venta sobre cerveza, vino y cocteles listos por ciudad; quién remite con
    `on_behalf_of`; efecto en el 1099-K del negocio; impuesto local a bebidas si lo hay.
15. **Publicidad.** ¿Puede la app mostrar alcohol en buscador, portada o avisos? (De fábrica: no se promociona.)
16. **Tiendas de apps.** Con venta de alcohol, ¿cambia algo de la clasificación 17+ ya prevista (fase 8 §6 #20)?
    [Esto lo comprueba Claude en las políticas de Apple y Google antes de 9al-8; no es del abogado.]

---

## 12. Choques con lo que ya está escrito (se resuelven en 9al-0, con el fundador)

| Documento o regla | Dice | Con BQ |
|---|---|---|
| CLAUDE.md regla 6 + BG | Hasta abrir solo se construye lo que el triaje marca BLOQUEA | BQ manda construir alcohol en el sandbox: **F1** |
| `modelo-datos.md` regla 12 «Nunca papeles»; `sinFechaDeNacimiento`; `sinImagenDeID`; fase4-noche L205 | La app no pide fecha de nacimiento ni guarda ID | BQ pide fecha de nacimiento: este plan la **pide y no la guarda**; los guardianes no se tocan. Si el abogado exige más: **F3** |
| CLAUDE.md regla 7 | Nunca se inventa UI | No hay diseño de estas pantallas: se componen con piezas existentes y se preguntan las que faltan (§7.5) |
| BO #10, plan Drive §5, `drive_prohibido` (0424), `drive-despacho.ts` L188 «Un pedido con alcohol nunca va por DoorDash» | Drive sin alcohol | BQ (3) lo abre «donde lo apruebe»: queda apagado y aparte (9al-12) |
| fase4-mercados §Edad y Preguntas #4; 0064 | 21+ nunca envío, nunca tarjeta, solo en la tienda | Se invierte para alcohol con licencia: **solo** tarjeta. Tabaco y vape siguen igual |
| fase4-noche §3, L66, L414; `licencia-de-licor.md`; `license_kinds.pa_plcb.cannot` | «To'Latino no vende alcohol»; licencia = sello | La licencia pasa a habilitar; los textos se reescriben |
| fase6-eventos §6 #4 | Extras sin alcohol | **No cambia** |
| `repartidor-envios-mandao.md` L65, L260 | El independiente no lleva alcohol | **No cambia** |
| `para-el-abogado.md` A-40 y A-66 | Asumen que no se vende | Se actualizan «Qué hace hoy» y se enlazan a A-67+ |
| `lib/licencias.ts` «nadie la marca vencida sin mirar» | La vigencia es una decisión humana | Para vender alcohol la vigencia es la fecha; el sello conserva su regla |

---

## 13. Reparto en encargos (regla 14)

**Reglas del reparto:** máximo 4 a la vez; cada encargo con su base local y su puerto; un solo dueño por
archivo; `guardianes/run.mjs`, `pruebas/reparto.json` y `pruebas/reparto-alreves.json` son **solo de Fable**
(cada encargo entrega su fragmento de guardián y su `.cjs` en archivos propios y Fable los integra). Lo que
vuelve no se da por bueno: Fable corre tipos, guardianes, al revés y las pruebas de lo tocado (regla 10). Lo
sensible lo revisa un modelo distinto del que lo escribió. Todo sube por la revisión rápida del CI (AF, AV):
es dinero, permisos, datos personales y migraciones. Cada encargo repite en su reporte con quién se comparó
(BU, §2).

### Ola 0 — antes de construir

**9al-0 · Decisiones, choques y preguntas — Fable (documentos: Haiku)**
- Pide: llevar F1–F6 (§14) al fundador; escribir A-67+ en `docs/legal/para-el-abogado.md` y la pregunta 14 en
  `para-el-contador.md`; anotar los choques de §12 en `docs/REVISION.md`; línea en `docs/PROGRESS.md`; preguntar
  las piezas de §7.5.
- Toca: `docs/**`. No toca: código, migraciones, guardianes.
- Se comprueba: guardianes de documentos en verde; el fundador contestó F1 (sin F1 no arranca la ola 1).

### Ola 1 — cimientos (4 en paralelo)

**9al-1 · Licencia, artículo, reglas, direcciones — Opus (revisa Fable)**
- Toca: `0438_alcohol_licencias.sql`, `0439_alcohol_articulos_reglas.sql`, nuevos `apps/web/lib/alcohol-licencia.ts`,
  `alcohol-reglas.ts`, `alcohol-comun.ts` (tipos y textos de motivos); `apps/web/lib/licencias.ts` (barrido: avisos
  y evento `vencida`). No toca: `mercado.ts`, `pedir.ts`, pagos, pantallas, `run.mjs`.
- Se comprueba: `alreves` de licencia (5 casos) rojos uno a uno; e2e «Licencia» con el reloj movido y el
  barrido detenido; migración corre sobre base vacía y sobre la del sandbox, dos veces (idempotente).

**9al-2 · Edad y revisión de ID (datos y servidor, sin pantallas) — Opus (revisa Fable)**
- Toca: `0440_alcohol_edad_id.sql`, nuevos `apps/web/lib/alcohol-edad.ts` (`declararEdad`, `edad21Vigente`) y
  `alcohol-id.ts` (`revisarId`, `revisionDe`). No toca: `repartidor.ts`, `mercado.ts`, `vecinos.ts`, `comunidad.ts`.
- Se comprueba: `sinFechaDeNacimiento` y `sinImagenDeID` en verde **sin cambiar una línea**; prueba que busca
  la fecha tecleada en la base, los registros y los avisos después de declarar (no aparece); RLS.

**9al-3 · Dinero: `on_behalf_of` — Opus (revisa Fable)**
- Toca: `0441_alcohol_dinero.sql`, `apps/web/lib/pagos/pasarela.ts` (`InRetener`, `retener`, `cobrarFuera`,
  simulador), `apps/web/lib/cobros.ts` (`retenerPedido`, `registrarRetencion`), `apps/web/lib/renovar-retencion.ts`,
  `scripts/contrato-stripe`. No toca: `mercado.ts` (la llamada del extra por peso la conecta 9al-5),
  `drive-dinero*.ts`.
- Se comprueba: contrato de Stripe en verde con el campo; e2e de dinero sin alcohol **idéntico byte a byte**
  en lo que manda (regresión); `alrevesAlcoholDinero` (los dos primeros casos); conciliación del día cuadrada.

**9al-4 · Componer las pantallas sin conectar — Sonnet (revisa Fable)**
- Pide: las pantallas de §7.1–§7.4 con datos fijos de la semilla, captura teléfono y escritorio de cada una,
  lista de textos ES/EN para aprobar.
- Toca: componentes nuevos bajo `apps/web/app/**` en archivos **nuevos** (`AlcoholPanel.tsx`, `EdadPago.tsx`,
  `RevisarId.tsx`, `AlcoholAdmin.tsx`); cadenas en el CMS. No toca: `lib/**`, migraciones, los `.tsx` existentes
  (se enchufan en la ola 2).
- Se comprueba: capturas reales; guardianes de textos, contraste y sistema de diseño; cero piezas inventadas
  (lo que falte se detiene y se pregunta).

### Ola 2 — la decisión y la venta (depende de la ola 1; 4 en paralelo)

**9al-5 · LA decisión y el pago — Opus (revisa Fable)**
- Toca: `0442_alcohol_venta.sql` (`alcohol_puede_vender`, `alcohol_vendible`, disparadores, banderas, candado),
  `apps/web/lib/mercado.ts` (`opcionesMercado`, `crearPedidoMercado`, L94/L154/L723, extra por peso),
  `apps/web/lib/pedir.ts` (`menuPublico`, `crearPedido`), `apps/web/lib/merc-publico.ts`. No toca:
  `repartidor.ts`, `drive-*.ts`, pagos.
- Se comprueba: `alrevesAlcoholVenta` completo; e2e «Edad», «Horas y límites», «Dirección»; todos los e2e de
  mercado y pedidos existentes en verde (`merc4o`, `merc4p`, `merc9n`, `sqldin9b-mercado`); velocidad.

**9al-6 · Entrega propia, RAMP y la vuelta sin ID — Opus (revisa Fable)**
- Toca: `0443_alcohol_entrega.sql`, `apps/web/lib/repartidor.ts` (`pasoRepartidor`, `PROBLEMAS`, `misEntregas`),
  nuevo `apps/web/lib/alcohol-entrega.ts` (`devueltoSinId`, `quienLlevaAlcohol`, constancias),
  `apps/web/lib/drive-dinero-calculo.ts` (dato `devuelveLineas` del cierre), `apps/web/lib/repartidor-ofertas.ts`
  (no ofrecer sin RAMP). No toca: `mercado.ts` (lo tiene 9al-5: `devueltoSinId` llama a `liquidarMercado` sin
  editarlo; si hace falta tocarlo, espera a que 9al-5 cierre), `drive-despacho.ts`.
- Se comprueba: `alrevesAlcoholEdadId` y `alrevesAlcoholLleva`; e2e «Entrega propia» con los 7 resultados y los
  montos al centavo; `devolverCoincide` y los al revés de Drive (`alrevesDriveDinero`) en verde sin cambio.

**9al-7 · Panel del negocio y Super Admin conectados — Sonnet (revisa Opus: son permisos)**
- Toca: `0444_alcohol_avisos_colas.sql` (**la escribe Opus**, es migración), `apps/web/app/panel/Entrega.tsx`,
  `Menu.tsx`, `MercadoPanel.tsx`, `Pedidos.tsx`, `Equipo.tsx`, `Cobros.tsx` y sus `acciones-*.ts`;
  `apps/web/app/admin/Colas.tsx`, `N360*.tsx`, `Catalogo.tsx`, `SistemaFlags.tsx`, `Transacciones.tsx`,
  `PapelesVencen.tsx`, `U360.tsx`, `Analitica.tsx` y sus `acciones-*.ts`; `apps/web/lib/admin-tx.ts`,
  `admin-negocios.ts`, `colas.ts`. No toca: `lib/alcohol-*.ts` (solo los llama), migraciones 0438–0443.
- Se comprueba: e2e «Para recoger» y «Seguridad (RLS)»; `accionesConAcceso`, `auditoriaLegible`, `colaConVista`;
  capturas reales conectadas, teléfono y escritorio.

**9al-8 · Cliente y repartidor conectados — Sonnet (revisa Fable)**
- Toca: las rutas de pedir y pagar de `apps/web/app/(app)`, la de «Tu pedido», `apps/web/app/repartidor/Repartidor.tsx`,
  `acciones.ts`, `turno-bloques.ts`, `cuenta-bloques.ts`; plantillas de aviso (texto). No toca: `lib/**` de
  dinero y decisión.
- Se comprueba: recorrido completo en navegador real (pedir → edad → pagar → entregar / devolver) con captura
  de cada estado; accesibilidad del campo de fecha; «dejar en la puerta» no aparece con alcohol.

### Ola 3 — guardián, Noche, ayuda (3 en paralelo + Fable)

**9al-9 · Guardián `alcoholSoloConLicencia`, al revés y reparto — Fable**
- Toca: `guardianes/run.mjs` (renombrar y ampliar; `licenciasVuelvenTodas`), `pruebas/alreves/alrevesAlcohol*.cjs`
  (integra los fragmentos), `pruebas/reparto.json`, `pruebas/reparto-alreves.json`, `docs/DECISIONES.md` (la
  línea del cambio de guardián). Va **solo** y se ve correr entero en la rama antes de `main` (AM).
- Se comprueba: cada al revés rojo por el motivo esperado y verde al deshacer; la confirmación del push sigue
  en ~20 min (12 partes).

**9al-10 · Noche: botella con la mesa — Opus (revisa Fable)**
- Toca: `0445_alcohol_noche.sql`, `apps/web/lib/servicios.ts` (`KINDS_NOCHE` y validación),
  `apps/web/lib/noche-reservas.ts`, `noche.ts`, `noche-publico.ts`, `apps/web/app/panel/Noche.tsx`,
  `NocheReservas.tsx`, `acciones-noche.ts`. No toca: `evt*.ts`, `lib/onb/datos.ts`, 0106.
- Se comprueba: `alrevesAlcoholNoche`; e2e «Noche»; `alreves9tnoche`, `altfin-noche`, `evt6noche` en verde.
- **Solo si F5 = sí**; si no, va entero a DESPUES.

**9al-11 · Ayuda ES/EN, semilla y documentos — Haiku (formato) con Sonnet (contenido); revisa Fable**
- Toca: `docs/ayuda/*.md` (§8), la semilla de alcohol (solo pruebas), `docs/HERRAMIENTAS.md`, `docs/PROGRESS.md`,
  `docs/LAUNCH-CHECKLIST.md`, `docs/DESPUES-DE-ABRIR.md`, `docs/REVISION.md` («qué mirar y en qué condiciones»),
  los planes viejos con su nota de BQ (§12). No toca: código.
- Se comprueba: guardianes de ayuda y textos; El Compa contesta las FAQ en el sandbox sin decir «es legal».

### Ola 4 — apagado, después (uno solo)

**9al-12 · Alcohol por DoorDash Drive (tubería apagada) — Opus (revisa Fable)**
- Toca: `0446_alcohol_drive.sql` (`drive_prohibido_bq`, disparador), `apps/web/lib/drive-despacho.ts`
  (`driveSePuede`, textos `alcohol`), `drive-proveedor.ts` (payload y simulador), `drive-clases.ts`,
  `apps/web/app/admin/Integraciones.tsx`, `DriveAdmin.tsx`; ajuste de `driveNoLlevaProhibidos` (Fable).
- Se comprueba: simulador de Drive con `return_to_pickup`; `alrevesDriveProhibidos` (11 casos) sigue rojo donde
  debe; con la bandera apagada el comportamiento es **idéntico** al de hoy.
- **No arranca** sin la respuesta del abogado a la pregunta 3 y sin F6.

**Cierre (Fable):** triángulo de §7.6 con casos límite; revisión de seguridad del bloque; capturas al
fundador con «qué mirar»; confirmación completa en el siguiente hito. El reporte dice qué hizo cada modelo.

---

## 14. Decisiones que necesita el fundador

Mientras no conteste, se construye lo más seguro y reversible (AB) y se anota en REVISION. Recomendación entre
paréntesis.

- **F1 · ¿El núcleo de BQ entra al triaje como BLOQUEA?** (Recomiendo: construir pickup + entrega propia en el
  sandbox ya, como manda BQ, y abrir con la bandera apagada si el abogado no ha contestado. Noche, Drive y
  Uber, después de abrir.)
- **F2 · Sin ID, ¿qué se cobra?** (Recomiendo: se devuelve el alcohol que volvió cerrado; se cobran comida,
  entrega, servicio y propina; cargo de reposición $0. Es lo de Instacart y lo más defendible; se puede
  endurecer con un valor.)
- **F3 · ¿Se guarda la fecha de nacimiento?** (Recomiendo: **no**; se pide, se calcula y se guarda solo el
  resultado. Mantiene «nunca papeles» y los guardianes intactos. Si el abogado pide conservar más, se decide
  entonces.)
- **F4 · Comisión y cargo de servicio sobre el alcohol** mientras contesta el abogado. (Recomiendo: iguales
  que el resto en el sandbox; el valor queda separado para cambiarlo sin desplegar.)
- **F5 · ¿Noche (botella con la mesa) en este bloque o después de abrir?** (Recomiendo: después.)
- **F6 · Adenda de alcohol de DoorDash Drive:** pedirla y firmarla es un paso del fundador en persona (va al
  paquete del teléfono, junto al Paquete BN). (Recomiendo: pedirla ya para conocer sus condiciones; no
  encender.)
- **F7 · Guardianes que cambian** (§9.3): `alcoholNoSeVende` → `alcoholSoloConLicencia` (ya decidido en BQ) y,
  en 9al-12, el ajuste de `driveNoLlevaProhibidos` (necesita su OK por AM).
- **F8 · Piezas y textos** (§7.5): el campo de fecha y los textos legales del pago, sobre la captura.

---

## 15. Lo que no comprobé (para no darlo por hecho)

- No levanté base ni servidor; nada de este plan se ejecutó. Los números de línea son de la rama de trabajo
  el 13 dic y se mueven.
- No leí completos `lib/pedir.ts`, `lib/cobros.ts`, `lib/drive-dinero.ts` ni las migraciones 0421–0437; de
  ellas conozco las cabeceras, las firmas exportadas y lo citado. En particular **no comprobé**: cómo entra el
  cargo de servicio de BO en `application_fee_amount`; la lista de cierres que acepta la base para Drive; si
  los cupones ya excluyen artículos de 21+; el archivo exacto del panel donde vive «Tu página › Licencias»;
  las rutas de cliente bajo `apps/web/app/(app)`; la estructura de `delivery_drivers`.
- No hice grep de `docs/diseno/referencia/memoria-del-diseno.md` pantalla por pantalla; que «no hay diseño»
  sale de los planes de fase 4 y 6.
- De PA solo está confirmado en fuentes del PLCB lo marcado «Media» en §2.1; las horas de fábrica son un tope
  prudente **inventado**, no una regla. El tipo de licencias, el permiso de vino y sus 3 L, la vigencia de la
  constancia RAMP y la edad del repartidor no están confirmados.
- No encontré la documentación de alcohol de Uber Direct ni leí la adenda de alcohol de DoorDash Drive (solo
  su página pública de desarrolladores, por resumen de búsqueda).
- El comportamiento de `on_behalf_of` (nombre en el estado de cuenta, comisiones de Stripe, disputas) sale de
  la documentación de Stripe por resumen; hay que verlo en modo de prueba antes de afirmarlo en la ayuda.
