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

### C-2 · Cotizar y piezas (después)
Cotización a hasta 3 talleres en Auto, «preguntar por una pieza», llantas por medida y cantidad, flotas.
