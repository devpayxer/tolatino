# Plan · Servicios de Auto (NEG-AUTO) por subcategoría — 18 dic 2026 (aprobado por el fundador, decisión CR)

Sustituye, para Auto, el patrón único de taller de `fase4-hogar-auto.md`: el motor de cita y estimado se conserva y pasa a ser una de las 10 familias. La fuente del catálogo es `packages/db/catalogo/auto.json`.

## Lo que existe hoy (comprobado)
- 40 subcategorías NEG-AUTO-01..40 en `subcategories` (solo etiqueta: id, nombre, orden). 29 negocios demo, 142 servicios, 0 operaciones, 0 vehículos.
- Motor de taller completo y genérico: cita + depósito + estimado línea por línea + extras + pre-estimado con fotos (lib/citas-flujo.ts, solicitudes.ts, oficios*.ts, panel/Oficios.tsx). Compartido con Hogar.
- Servicios = `items` module 'svc' con svc_kind (fijo, desde, cotiza, diag, lav, goma, insp, grua) y svc_attrs. Sin vínculo servicio↔subcategoría.
- Hogar ya tiene emergencia «el primero que acepta» (mode em) y presupuesto a 3 negocios (mode pq) en lib/solicitudes.ts: reusables para Auto.
- Nada cambia por subcategoría en página, ficha, panel, admin, cuenta, pruebas ni ayuda. Plantillas de servicios: 2 listas fijas por regex en lib/onb/datos.ts.
- Fallos vistos: onb de Auto con «Barbería Don Fello»; NEG-AUTO-38 «deshuesadero» en minúscula; la cita no guarda el vehículo (det.veh) — por comprobar; compatibilidad solo validada en pantalla; Mi cuenta sin «Mis vehículos» ni progreso del taller.

## Arquitectura
El flujo cuelga del SERVICIO: servicio → plantilla → subcategoría → familia de experiencia. Un negocio con 3 subcategorías mezcla familias sin problema.
- `subcategory_profiles`: familia, botón, qué pide al cliente, formas de cobrar permitidas, filtros que aplican, datos del negocio (certificaciones, vehículos que atiende, zona, 24/7).
- `service_templates`: servicios sugeridos por subcategoría (ES/EN, forma de cobrar, duración, preguntas).
- `items.subcategory_id` + `items.template_id`.

## 10 familias (40 subcategorías)
1. Taller con cita y estimado: 1,4,5,6,7,8,9,10,11,12,29,31,32
2. Servicio rápido de precio fijo: 3,15,36,40
3. A domicilio: 2,24
4. Cotización con fotos: 16,17,18,21,25,26,27,28
5. Cristales: 19
6. Estética y lavado: 20,22,23
7. Llantas y rines: 13,14
8. Urgencias en carretera: 33,34,35
9. Repuestos y yonke: 37,38
10. Flotas y traslado: 30,39

## Mandatos
A. Base y catálogo (migración 0484, perfiles de las 40, ~400 servicios plantilla, Admin › Catálogo por subcategoría, Panel › servicios sugeridos, datos demo con operaciones).
B. Página pública por subcategoría (categoría: «Qué necesitas», filtros y botón por familia; ficha: servicios por subcategoría, formulario por servicio).
C. Flujos que faltan (a domicilio, urgencias con despacho, cotización a 3 talleres, llantas por medida, repuestos/yonke, flotas/traslado; arreglos de vehículo en la cita).
D. Cuenta del usuario (Mis vehículos, progreso del taller, Mis solicitudes, historial por vehículo, recordatorios).
E. Cierre del triángulo (analítica y colas por subcategoría, ayuda ES/EN, guardianes, pruebas por familia, plantilla del onboarding).

## Decisiones del fundador (18 dic)
1. Diseño: las pantallas del panel y del admin se componen con el sistema de diseño y se cierran con capturas; el canvas solo si cambia la ficha.
2. Grúa, auxilio y cerrajero: despacho dentro de la app (motor de emergencias de Hogar), no solo «Llamar».
3. Cotización a hasta 3 talleres en Auto (carrocería, pintura y similares).
4. La lista de servicios se revisó antes de cargarla: aprobada (428 servicios, 40 subcategorías). Sin precios: el negocio pone el suyo.

BU: RepairPal, YourMechanic, Jiffy Lube, Valvoline, Safelite, Caliber, Spiffy, Discount Tire, Urgently/Honk, Yelp, Openbay (4 confirmadas en web hoy; el resto se verifica con captura antes de citarlo como base).

## Mandato B · La página pública (plan del 19 dic)
La ficha conserva su diseño (decisión del fundador): solo cambian la página de categoría y la pestaña de servicios, con las piezas que ya existen.

Piezas y orden:
- **B0 · servidor y datos (Opus):** familias en el contexto de la categoría; «desde» real de los servicios y botón de la subcategoría principal por tarjeta; `oficiosPublico` con subcategoría, plantilla, botón, especialidades y `esp`; una sola fuente de compatibilidad (marcas y tipos); filtros derivados de `esp`; migración 0486 (filtros «Sala de espera» y «Qué atiende», sinónimos de búsqueda como «polarizado»).
- **B1 · página de categoría (Sonnet):** fila «Qué necesitas» con las 10 familias (salen de la base), píldoras de la tarjeta desde servicios reales y `esp`, filtros que no aplican escondidos al elegir una familia, botón de Patrocinados por familia.
- **B2 · ficha › servicios (Sonnet):** servicios agrupados por especialidad cuando hay más de una, botón de cada servicio según su familia (con la lógica de hoy como respaldo), datos de la especialidad en las notas, rótulo del equipo.
- **B3 · reserva por servicio (Opus el servidor, Sonnet la pantalla):** el paso «Tu carro» pide lo que dice el perfil de la subcategoría (vehículo, placa o VIN opcional, fotos, qué le pasa, seguro) y hace las preguntas de la plantilla; las respuestas se guardan en la cita y se ven en el panel, en Mi cuenta y en la vista de solo lectura del equipo. La ubicación del cliente queda para el mandato C (a domicilio y urgencias).
- **Datos de ejemplo (Sonnet):** `esp` en los negocios de ejemplo y respuestas en las citas de ejemplo.
- Una ronda de revisión por otro modelo, verificación completa y una subida.

Iconos de la fila: se reusan los que ya están compilados (provisionales, como otros nueve); si el fundador quiere propios, van por Creattie.
Comparado (BU): Yelp y Thumbtack (fila de necesidades y «Request a quote» o «Book» según el negocio), RepairPal (precio «desde» por servicio), Fresha y Perfil de Negocio de Google (servicios agrupados por categoría), YourMechanic y Safelite (preguntas por servicio, placa o VIN).
Costo estimado: 1.5 a 2 días.

## Mandato C · Los flujos que faltan (plan del 19 dic)
Se parte en dos, cada uno con su verificación y su subida.

### C-1 · Lo que va con la ubicación del cliente
Decisiones (lo más seguro y reversible; el fundador las puede cambiar):
- **Dinero en las urgencias:** como Hogar: no se retiene tarjeta al pedir ni al aceptar; se paga al negocio al terminar, al precio que puso a ese servicio. Sin precio por milla en este mandato; el remolque largo sigue por cotización. Una urgencia nunca entra al flujo de estimado ni de extras.
- **Quién recibe el despacho:** negocios de Auto activos, Pro, con 24/7, con ubicación, de la misma ciudad, con un servicio de grúa vivo que atienda ese tipo y cuya zona cubra el punto. Los demás siguen con «Llamar».
- **Ubicación del carro:** los candidatos ven la zona aproximada y las millas; el punto exacto, la referencia y el destino, solo el que acepta; el equipo en solo lectura no los ve.

Piezas:
- **Base y lugar (Opus):** migración 0488 (dirección, referencia y punto en columnas propias de `service_requests` y `operations`, que el borrado de cuenta anula; los checks de `service_requests` aceptan una urgencia de Auto con punto y un pre-estimado sin vehículo cuando el perfil no lo pide; plantillas de aviso de Auto a domicilio; topes `sol_em_dia` y `sol_em_max_neg`), mapa de datos, y `lib/lugar-auto.ts` como única puerta del lugar (`lugarDe`, `lugarCita`).
- **A domicilio (Opus):** una sola fuente, el servicio (`svc_attrs.w = 'dom'`; el perfil `ask.ubic` manda en el panel). `enviarVisita` y `pedirPre` validan dirección propia, con coordenadas y dentro de la zona; franja de 2 h como Hogar; nada de dirección en `details` ni en `form`.
- **Pasos de la cita (Sonnet):** «en camino», «llegué» y «no había nadie» para la cita que va a donde está el cliente; «recibido» solo para la de taller; avisos y textos de Auto a domicilio.
- **Urgencias con despacho (Opus):** el motor de emergencias con el rubro por parámetro (tipos `u:` de Auto: remolque, ponchadura, sin gasolina, paso de corriente, abrir el carro), candado por persona, tope por día, menos negocios avisados, y la misma regla de zona aproximada para todos los candidatos.
- **Pantallas (Sonnet)**, **ayuda para El Compa**, guardianes, una ronda de revisión por otro modelo, verificación completa y una subida.

Comparado (BU): Urgently y Honk (despacho con punto, tiempo estimado y precio antes de aceptar), AAA (tipos de auxilio), YourMechanic y Spiffy (a domicilio con dirección, franja y «en camino»), Safelite (taller o domicilio).
Costo estimado: 1.5 a 2 días.

### C-2 · Cotizar, piezas, llantas y flotas (plan del 19 dic)
Las 15 subcategorías que hoy terminan en «Llamar» o en un formulario que no es el suyo: cotiza (16, 17, 18, 21, 25, 26, 27, 28) y cristales (19); piezas (37, 38); llantas (13, 14); flota (30, 39). Se parte en dos, cada uno con su verificación y su subida.

**C-2a · Cotizar a hasta 3 y preguntar por una pieza** (un solo motor: el de «presupuesto a hasta 3» de Hogar, con el rubro por parámetro)
- **Base y reglas (Opus):** migración (la regla del lugar admite una cotización de Auto que va al taller, sin casa ni punto; la respuesta de una pieza con su forma validada: precio, condición nueva / usada / reconstruida, garantía en días, «la tengo» / «la consigo en N días» / «no la tengo»; llaves de Configuración: cuántos negocios reciben una cotización y cuántas puede tener abiertas una persona). Una sola regla de qué servicio admite «Pedir a hasta 3» (por la forma de cobrar del servicio y el perfil de su subcategoría), que leen el servidor, la página y la ficha.
- **Cotizar un trabajo (Opus):** candidatos por la subcategoría del SERVICIO (no la del negocio), misma ciudad y zona, Pro (más el negocio de la ficha aunque sea Free), cotizaciones no pausadas y vehículo compatible con lo que el taller atiende; se manda lo que el perfil pide (vehículo, respuestas, fotos, «va por seguro»); placa y VIN solo si el perfil los pide y solo al negocio cuyo aviso sigue vivo; una abierta por servicio; al elegir una respuesta se reserva con ese rango y las demás se cierran con su aviso.
- **Preguntar por una pieza (Opus):** el mismo motor con el formulario de la pieza (qué pieza, número de parte si lo sabe, lado o posición, VIN opcional, fotos); la respuesta lleva precio exacto, condición y garantía; con «la tengo» el cliente la aparta (el taller se la guarda 48 h y se paga en caja, como la tienda de Auto de hoy; sin pago en línea).
- **Pantallas del cliente (Sonnet):** el formulario de cotización de Auto, la comparación de respuestas (precio, qué incluye, cuánto tarda, garantía, millas) con «Reservar con este», el formulario y las respuestas de una pieza, y las entradas en la ficha («Pedir a hasta 3», «Preguntar por una pieza»). Con las piezas del sistema de diseño y capturas de teléfono y escritorio.
- **Panel del negocio (Sonnet):** responder una cotización de Auto (sin «visita para medir») y una pieza, y la lista de las ya respondidas con su estado (vista, elegida, vencida), que hoy desaparecen al contestar.
- **Ayuda, guardianes con su «al revés», una ronda de revisión por otro modelo, verificación y una subida.**

**C-2b · Llantas por medida y cantidad, flotas y traslado**
- **Llantas (Opus el cálculo, Sonnet las pantallas):** en un servicio «por llanta» el Booking pide cuántas (1 a 6) y la medida (sale de Mis vehículos y se guarda ahí); el total lo calcula el servidor (precio × cantidad) y el depósito va sobre ese total; el negocio ve cantidad y medida en la cita. Las llantas nuevas o usadas, cuyo precio depende de la medida, entran por «Preguntar precio» (la solicitud de pieza con medida y cantidad) y se reserva con la respuesta.
- **Traslado de vehículos (39):** recogida y entrega con «Dónde está tu carro» dos veces, fecha deseada, si enciende y rueda; cotización a hasta 3; al elegir, la cita lleva los dos lugares en sus columnas (la misma puerta del lugar del C-1).
- **Mantenimiento de flotas (30):** cotización con cuántos vehículos, de qué tipo y cada cuánto; sin cuentas de empresa ni facturación (queda fuera).
- **Ayuda, guardianes, revisión, verificación y una subida.**

Decisiones (lo más seguro y reversible; el fundador las puede cambiar): (1) reciben una cotización los negocios Pro y el de la ficha aunque sea Free, como en Hogar; (2) una pieza se aparta y se paga en caja, sin pago en línea; (3) en llantas el precio por cantidad se calcula al reservar, y el de llantas nuevas se pregunta antes; (4) flotas es solo cotización; (5) el traslado no lleva precio por milla.
Comparado (BU): RepairPal y Openbay (cotizar una reparación a varios talleres, comparar precio y garantía, y reservar), Thumbtack (hasta tres profesionales responden), car-part.com, LKQ y eBay Motors (pieza por año, marca, modelo o VIN, con condición y garantía), AutoZone (apartar y recoger en tienda), Discount Tire, Tire Rack y Costco (medida o vehículo, cantidad, y cita de instalación), uShip y Montway (traslado con origen, destino, fecha y si rueda; varias cotizaciones), YourMechanic Fleet y Fleetio (flotas: cuántos vehículos y servicio recurrente).
Costo estimado: C-2a 1.5 a 2 días; C-2b 1 a 1.5 días.

#### C-2a · plan definitivo (19 dic; aprobado por el fundador y revisado por otro modelo antes de construir)
Manda sobre el resumen de arriba donde difieran.
Comparado (BU): RepairPal y Openbay (cotizar una reparación a varios talleres, comparar precio y garantía, reservar), Thumbtack (hasta 3 responden),
car-part.com, LKQ y eBay Motors (pieza por vehículo o VIN, condición y garantía), AutoZone (apartar y recoger en tienda).

##### 1. Dos flujos, un motor (apps/web/lib/solicitudes.ts; tablas service_requests y request_targets)
- **Cotizar un trabajo**: modo `pq` con rubro `auto` (hoy `pq` es solo Hogar). Número Q-.
- **Preguntar por una pieza**: modo NUEVO `pz`, rubro `auto`, número con prefijo propio `Z-`. Va a hasta 3 negocios de piezas.
- El motor de Hogar no cambia de comportamiento, salvo la regla 3 (el detalle se cierra a los destinos que ya no están vivos), que vale para todos los rubros.

##### 2. Qué servicio admite cada flujo (UNA sola regla, en un archivo sin dependencias de servidor, que leen el servidor, la página y la ficha)
- «Pedir a hasta 3» (pq Auto): servicio de un negocio NEG-AUTO con svc_kind `cotiza`, cuyo perfil de subcategoría (subcategory_profiles del `items.subcategory_id`) tiene cta `cotizar`; el negocio no tiene pausado el módulo `cot`; el interruptor global `sol_pq_auto` está encendido.
- «Preguntar por una pieza» (pz): servicio cuyo perfil tiene cta `piezas` (NEG-AUTO-37 y 38); interruptor global `sol_pz` encendido; módulo `cot` no pausado. Si el negocio tiene Tienda, la ficha ofrece las dos cosas: ver la tienda y preguntar por una pieza.
- Hogar sigue igual (svc_kind `pres`).

##### 3. Quién ve qué (tabla que el código debe cumplir tal cual)
| Dato | Taller con el aviso vivo (destino `sent` o ya respondido y la solicitud sigue abierta) | Taller elegido (ya hay cita o apartado) | Taller no elegido / vencido / cancelado | Equipo (Super Admin) |
|---|---|---|---|---|
| Nombre | nombre e inicial del apellido | lo de la cita o el apartado | solo «Cerrada», número y fecha | nombre e inicial |
| Teléfono, dirección, zona o punto de la persona | nunca | lo que ya da la cita o el apartado | nunca | nunca desde aquí |
| Vehículo (marca, modelo, año, motor) | sí | sí | no | sí |
| Placa y VIN | solo si el perfil los pide | sí | no | no |
| Respuestas, nota, «va por seguro» | sí | sí | no | sí (para moderar) |
| Fotos | sí | sí | no | sí (para moderar) |
- El detalle del panel (solicitudPanel) entrega form, respuestas, fotos, placa y VIN SOLO con el destino vivo; un destino cerrado, vencido o cancelado ve el estado, el número, la fecha y su propia respuesta, nada de la persona. Vale para Hogar también (misma función).
- Las millas que ve el CLIENTE en la comparación salen del punto público del negocio (`businesses.geo_publico`) y de un lugar guardado del cliente (su casa o dirección predeterminada) si tiene; si no tiene, no se muestran millas y la zona es «misma ciudad». Ningún lugar del cliente llega al taller antes de elegir. La cotización de Auto «va al taller»: no guarda casa, dirección ni punto (address_text, address_geom, home_id vacíos).
- En el formulario, junto a las fotos: «Que no se vea la placa en las fotos.» / «Make sure the plate isn't visible in the photos.»

##### 4. Topes, candado y doble toque (todo en el servidor, dentro de la transacción)
- Candado por persona al pedir (pg_advisory_xact_lock como el de emergencias en pedirEm) para pq y pz.
- Una abierta por servicio y persona (si ya hay una `sent`/`answered` del mismo servicio, devuelve esa).
- Llaves de Configuración (cfg_int; con su fila, su mínimo y máximo en la base y su texto ES/EN en el Super Admin):
  `sol_pq_n` (a cuántos negocios va: de fábrica 3, mínimo 1, MÁXIMO 3, también para pz), `sol_pq_abiertas` (cuántas puede tener abiertas una persona: 3),
  `sol_pq_dia` (cuántas puede pedir una persona al día: 5), `sol_pq_max_neg` (cuántas recibe un negocio al día: 20; el que llegó a su tope no sale de candidato),
  `sol_pz_h` (plazo de respuesta de una pieza: 24 h), `sol_pz_vale_h` (cuánto vale el precio de una pieza y cuánto se guarda apartada: 48 h).
  Interruptores globales `sol_pq_auto` y `sol_pz` (de fábrica encendidos en pruebas; el Super Admin los apaga).
- Idempotencia: índice ÚNICO parcial sobre (user_id, (form->>'clave')) en service_requests donde la clave existe, creado CONCURRENTLY en su propia migración
  (forma exacta de la 0492). El servidor trata el choque del índice como «ya existe: devuelve esa».
- Las carreras entre dos respuestas, o entre responder y elegir, ya las resuelve el motor con `for update`: se conserva y se prueba.
- La lista de respondidas del panel sale SOLO de las filas de destino de ese negocio.

##### 5. Cotizar un trabajo (pq Auto)
- Candidatos: NEG-AUTO activo, misma ciudad, con un servicio vivo `cotiza` de la MISMA subcategoría del servicio de origen (items.subcategory_id, no la del negocio),
  Pro (más el de la ficha aunque sea Free), `cot` no pausado, bajo su tope del día, y vehículo compatible con lo que el taller atiende (la misma regla que ya usa
  el pre-estimado / la cita de Auto para marcas y tipos). Orden: el de la ficha, luego cercanía (si hay lugar del cliente), luego nombre; hasta 12.
- Se manda lo que el PERFIL pide (ask): vehículo (suyo()), respuestas del servicio (respuestasDe → customer_answers), fotos (req/opt/no; hasta 6), «va por seguro»,
  nota (10–500, sin teléfonos); placa y VIN solo si el perfil los pide (pidePlacaVin → customer_plate / customer_vin). Sin áreas, medidas ni «visita para medir».
- El taller responde como hoy: rango (`rng`), «hay que verlo» (`see`) o «no lo hacemos» (`no`), con qué incluye, días y garantía (texto corto) si el motor ya lo trae.
- El cliente compara (precio, qué incluye, cuánto tarda, millas) y «Reservar con este» lleva al Booking de Auto con `?pre=Q-…` (usarPre/ligarCita ya cierran a los demás con su aviso).

##### 6. Preguntar por una pieza (pz)
- Formulario: vehículo (según el perfil), qué pieza (texto 3–80), número de parte (opcional, 40), lado o posición (opcional, lista cerrada: izquierdo, derecho,
  delantero, trasero, no aplica), VIN opcional (validado; va en la columna customer_vin, NUNCA en form), fotos opcionales de la pieza (hasta 4), nota opcional (300).
  Todos los textos libres pasan el filtro de teléfonos (TEL) y sus topes de largo.
- Respuesta del negocio (estado del destino y `reply` validados en el servidor Y en la base): `ten` («la tengo»), `con` («la consigo en N días», N 1–60) o `no`
  («no la tengo»). Con `ten` y `con`: precio exacto en centavos (> 0, ≤ $50,000), condición `nueva` | `usada` | `recon`, garantía en días (0–3650), nota (300, sin teléfonos).
- El precio vale `sol_pz_vale_h` desde la respuesta (valid_until). 
- «Apartar con este»: SOLO el servidor lee el precio de la respuesta; crea un apartado con el motor que ya existe (apps/web/lib/apartados.ts: se recoge en el
  negocio, se paga en caja, sin pago en línea, el negocio confirma / propone cambio / dice que no) con una línea de la pieza (nombre de la solicitud, precio de la
  respuesta) y la hora de recogida que elige el cliente (con `con`, no antes de hoy + N días); la solicitud queda `used` y ligada (operation_id), y los demás
  destinos se cierran con su aviso, igual que al reservar un pq.
- request_targets.reply es dato del negocio: no se purga.

##### 7. Borrado de cuenta y mapa de datos
- Claves nuevas de service_requests.form con texto de la persona (pieza, parte, lado, y cualquier otra de texto libre que se añada) entran en la regla «quita:» de
  service_requests.form en packages/db/mapa-de-datos.json; el VIN, en su columna (ya se anula). El apartado de una pieza es una operación: lo que guarde de la
  persona sigue las reglas de operations / operation_lines que ya existen (compruébalo; lo que falte, a su regla).

##### 8. Tres puntas
- **Ficha y cliente:** entradas «Pedir a hasta 3» y «Preguntar por una pieza»; formulario de cotización de Auto; comparación con «Reservar con este»; formulario
  de la pieza; respuestas de la pieza con «Apartar con este». Piezas del sistema de diseño (packages/ui); nunca UI inventada; ES/EN; sin emoji.
- **Panel del negocio:** responder una cotización de Auto (sin «visita para medir» ni áreas) y una pieza; lista «Respondidas» con su estado (vista, elegida,
  vencida, cerrada), paginada por cursor (answered_at, id) con su índice.
- **Super Admin:** lista para moderar cotizaciones y piezas por ciudad (cursor), los dos interruptores globales y los topes en Configuración.
- La lista «Mis cotizaciones» en la cuenta del usuario es del mandato D (se anota; aquí la puerta es el aviso y /pre/[num]).

##### 9. Guardianes (los escribe quien orquesta al integrar; cada pieza reporta la línea exacta y su mutación)
cotizaAutoSinLugar · detalleSoloDestinoVivo · pqTopesYUnaAbierta · pqHastaTres · piezaRespuestaForma · purgaDentroDeJson (ampliado) · pidePlacaVin (ampliado al pq de Auto).

##### 10. Orden (en serie lo que toca el mismo motor)
1 Base y reglas (0494 y 0495) → 2 Cotizar un trabajo → 3 Preguntar por una pieza → [4 Pantallas del cliente ∥ 5 Panel ∥ 6 Super Admin] → revisión de una ronda →
guardianes, «al revés», ayuda, verificación y UNA subida. C-2b empieza después de servir C-2a.

#### Cierre corto de Auto (decisión CT, 20 dic: «necesitamos adelantar»)
El C-2b completo salió en 9 piezas y 2,5 a 3 días (el plan y su revisión, 14 hallazgos, quedaron fuera del repo; lo recortado está en DESPUES DA-29 a DA-31). Se cierra Auto con UN mandato de menos de un día, una verificación y una subida:
- **Cantidad en los servicios «por llanta», «por sensor» y «por eje» (Opus el servidor, Sonnet la pantalla).** Hoy el Booking cobra una unidad. Una sola regla (`unidadDe` en `lib/oficios-texto.ts`: goma 1 a 6, sensor 1 a 6, eje 1 a 3; sin unidad, la cantidad es 1). `calcularVisita` valida la cantidad ADENTRO (entero y dentro del tope; si no, no calcula) y cobra (precio + opciones) × cantidad con los extras una vez; la duración no se multiplica. El depósito va sobre ese total; la línea de la cita lleva la cantidad y el precio unitario. La cantidad se ve en la cita del cliente, en el panel y en el Super Admin. Con garantía (sin cargo) la cantidad es 1. Nace con su guardián `llantaPorCantidad` y su «al revés». Comparado: Discount Tire y Costco Tire (cantidad con 4 por defecto y precio por llanta instalada).
- **Las plantillas de traslado (39) y de flotas (30) dejan de pedir la dirección en texto libre (Opus, migración 0496).** La pregunta se reemplaza EN SU SITIO (las respuestas van por posición) por una que pide solo ciudades; el formulario de cotizar avisa «No escribas direcciones: se piden al reservar». La fuente `packages/db/catalogo/auto.json` queda igual que la base.
- **Panel (Sonnet):** «Respondidas» muestra 5 y el resto detrás de «Ver más»; el aviso de «Pon el precio exacto» sale al intentar mandar.
- **Cuenta del usuario (mandato D, reducido; Sonnet):** «Mis cotizaciones» en Mi cuenta (pre-estimados, cotizaciones, piezas y urgencias de la persona, con su estado y el enlace a `/pre/{número}`), por cursor.
- **Cierre de las tres puntas (mandato E, reducido):** la lista de comprobación de ficha, panel y Super Admin de las 40 subcategorías con lo que hay; lo que falte va a LAUNCH.
Costo estimado: menos de un día; ~5 % de los tokens de la semana.

