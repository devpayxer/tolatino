# Pendientes para abrir: los 592 de LAUNCH, clasificados

_23 dic 2026, carril Pendientes, sobre `main` 204bd03. Cada línea se clasificó contra el código. Este documento **no marca** nada en LAUNCH: lo propone. «L» es la línea de `docs/LAUNCH-CHECKLIST.md` en ese commit._

## Conteo

| Clase | Cuántas |
|---|---|
| Ya hecha | 38 |
| Bloquea abrir | 26 |
| Puede esperar | 311 |
| Depende de alguien | 217 |
| **Total** | **592** |

**Qué tan firme es:** las «hecha» y «bloquea» se comprobaron una segunda vez, abriendo la línea citada, salvo las de seguridad, cuyo detalle no está en el repo. En «espera» y «depende», la cita dice dónde vive lo pendiente; no prueba cada punto del texto. Nada de esto se probó en pantalla.

## Lo que de verdad bloquea abrir

### En código

| LAUNCH | Qué falta | Dueño |
|---|---|---|
| L478, L591 | Android sale sin avisos: el CI de las tiendas no escribe la configuración de Firebase de cada app. | este carril |
| L581 | Android no se puede subir: nadie crea la llave de subida; el CI firma con una desechable. | este carril |
| L738 | Un video de negocio de 100 a 120 MB se acepta en pantalla y, por el tope de Cloudflare, no debería llegar. El mismo tope alcanza a los archivos de las tiendas. Deducido del código, sin reproducir. | este carril |
| L694 | La página de acceso anticipado promete la insignia Fundadores en la ficha y la ficha no la pinta. La página está apagada: se diseña la insignia o se quita la frase antes de encenderla. | fundador (diseño) y este carril |
| L2423 | Interruptor por estado y ciudad de renta con depósito, financiamiento, mesas con depósito, citas por video y apartado (DI). | sin dueño: propongo «Reglas por estado» |
| L2424, L2464 | Citas por video: se ofrecen y no hay sala, enlace ni llamada. | Servicios (sala de video) |
| L2450 | La visita de un plan nace y se cobra aunque el negocio esté en cierre temporal. | Auto y Hogar (H-5) |
| L2451 | Suspender un negocio no detiene los pagos que se le hacen (DE). | Productos («lo vivo», subida 2) |
| L2453 | Los depósitos de fiestas, noche, inscripciones y citas no vuelven solos si el negocio se fue. | Productos («lo vivo», subida 2) |
| L2454 | Pantallas del Super Admin y del borrado de cuenta para lo que está en curso, y encender `operaciones.partes_vivas`. | Productos («lo vivo», subida 2) |
| L2455 | La visita pagada de un plan no vuelve sola a las 48 h (EB). | Productos («lo vivo», subida 2; EB) |
| L2465 | La disputa perdida no se le descuenta al negocio (EA). | Productos (C-5b) |
| L593, L737, L2243, L2246, L2248, L2249, L2250, L2251, L2265, L2404, L2411, L2414 | 12 restos de seguridad que la decisión CE pide cerrar antes de abrir. | quien tenga el documento privado |

### De fuera (sin esto tampoco se abre)

- **Telnyx** (cuenta, 10DLC y llave): sin SMS nadie entra con su teléfono en producción.
- **Stripe** con llave de prueba y después la real: ningún cobro, devolución ni disputa se ha visto contra Stripe de verdad.
- **Amazon SES** con su dominio: recibos y avisos por correo.
- **Abogado:** Términos, Privacidad, IA y DMCA (con agente designado, que tiene costo), protocolos de cuidado de niños y de contenido grave, y qué acto cuenta como aceptar los Términos.
- **Contador:** tasas de impuesto por clase y por estado.
- **Anthropic:** llave y retención; la calidad de El Compa solo se midió con simulador.
- **Producción:** aprobar servidores, dominio y Cloudflare; el ensayo completo en máquinas no ha corrido.
- **Apple, Google y Firebase:** cuentas y llaves, solo para las cuatro apps.
- **Fundador:** las decisiones de seguridad de S-24.

## Fallos reales que no bloquean

| LAUNCH | Qué se ve | Área |
|---|---|---|
| L1958 | 300 líneas literales solo en español en 32 archivos de `lib` que importa el Super Admin; no todas se ven | admin |
| L2190 | El fijo en «Devuelto» ve «Ganaste» lo acordado por entrega. | repartidor |
| L2313 | Conversión es pedidos/vistas sin tope: puede pasar de 100 %. | admin |
| L2399 | El panel dice «Booking» en español; quedan checks not valid e íconos. | panel |
| L2407 | La ficha promete «si no, $X» y la app no lo cobra; el panel pide cargo de visita. | citas |
| L2445 | El menú muestra «Pickup» en español. | tiendas |
| L2469 | El despacho de Hogar no excluye cerrados temporalmente ni negocios idos. | citas |

## Lo que construye este carril

1. **Apps listas para las tiendas:** Firebase de cada app desde el llavero, llave de subida de Android creada por el primer job, enlaces de las apps (`apple-app-site-association` y `assetlinks.json`; L564, L589) y el tope de 100 MB. Se prueba con los simuladores; el último paso real espera las cuentas.
2. **Super Admin, Comunidad y Mi cuenta:** mensajes en inglés (L1958, L2236), conversión imposible (L2313), «Gamification» y roles (L2285), orden de los tickets (L1591), «útil» de la cuenta fusionada (L1502), lo que el vecino ocultó (L2390) y bajar un archivo sin señal (L1238). Cada una se confirma en el código antes de tocarla.

## Para otros dueños

- **Auto y Hogar:** L2450 (bloquea), L2407 y L2469 (fallos), L2399 («Booking» en español).
- **Productos:** L2451, L2453, L2454, L2455 y L2465 (bloquean), L2445 («Pickup» en español).
- **Servicios:** L2424 y L2464 (bloquean).
- **Sin dueño claro:** L2423, los cinco interruptores de DI. Toca rentas, autos, noche, citas y apartados.

## Cambios que propongo en LAUNCH

Marcar como hechas (la prueba, al lado):

- [ ] L21 · Rescatado y causa arreglada (28 nov); el sandbox vuelve a servir lo nuevo. — `docs/incidentes/sandbox-no-se-actualiza.md:15; docs/PROGRESS.md:8`
- [ ] L46 · Pestaña Staff y «Ver equipo» existen. — `apps/web/app/(app)/n/[id]/FichaNueva.tsx:212; apps/web/app/(app)/n/[id]/FichaNueva.tsx:330`
- [ ] L108 · Llamada desde tramos y pedidos y mensaje en la app ya están. — `apps/web/app/repartidor/Repartidor.tsx:348; apps/web/app/repartidor/Repartidor.tsx:356`
- [ ] L114 · Los cuatro puntos hechos; dm9t está en el reparto del CI, con almacén. — `pruebas/reparto.json:215; pruebas/e2e/dm9t.cjs:17`
- [ ] L662 · El despliegue de producción indexa docs/legal sin semilla. — `infra/produccion/deploy.sh:254; infra/comun/`
- [ ] L668 · Producción corre el indexador de cadenas. — `infra/produccion/deploy.sh:254; infra/comun/`
- [ ] L683 · La captura del Inicio del admin se aprobó de nuevo el 22 dic (22e33969). — `pruebas/visual/admin-hoy (commit 22e3396)`
- [ ] L716 · La captura del Inicio del admin se aprobó de nuevo el 22 dic (22e33969). — `pruebas/visual/admin-hoy (commit 22e3396)`
- [ ] L1039 · Estado, Pedir revisión, cifras en Auto-moderación y reporte diario, y ayuda ya existen — `apps/web/app/(app)/cuenta/moderacion/Moderacion.tsx:28`
- [ ] L1170 · Sin efecto: la página de categoría nueva ya no usa fotos de mosaico — `apps/web/app/admin/Catalogo.tsx:258`
- [ ] L1175 · Sin efecto: la página de categoría ya no lleva portada propia — `apps/web/lib/categoria.ts:48`
- [ ] L1180 · Sin efecto: se retiraron portada y mosaicos de la página de categoría — `apps/web/app/admin/Catalogo.tsx:258`
- [ ] L1182 · Check validado en 0335; la carrera de dos Admin queda sin efecto al no ofrecerse la portada — `apps/web/app/admin/Catalogo.tsx:258`
- [ ] L1184 · Sin efecto: ya no hay sección de portada en el Catálogo — `apps/web/app/admin/Catalogo.tsx:258`
- [ ] L1207 · En escritorio el nombre ya sale al pegarse las pestañas — `apps/web/app/(app)/n/[id]/FichaNueva.tsx:605`
- [ ] L1211 · Sin efecto: el sitio de vista previa se retiró (decisión AQ) — `infra/pruebas/deploy.sh:279`
- [ ] L1212 · Sin efecto: la vista previa se retiró del repo — `infra/pruebas/deploy.sh:279`
- [ ] L1220 · anfNot y anfAO ya tienen parte y duración — `pruebas/reparto.json:561`
- [ ] L1225 · Sin efecto: la vista previa con next dev se retiró — `infra/pruebas/deploy.sh:275`
- [ ] L1465 · Reparto rebalanceado el 5 dic, después de lo pedido — `pruebas/reparto.json:3`
- [ ] L1526 · Uniones por llave medidas y corregidas, con guardián llaveSinTexto — `packages/db/migrations/0252_llaves_desde_texto.sql:7`
- [ ] L1814 · El caso de disco ya inyecta los contenedores parados — `scripts/ci/subir.mjs:4473`
- [ ] L1828 · Restos hechos (guardián y «Me hago cargo») o documentados. — `apps/web/lib/dinero-alertas.ts:471`
- [ ] L1852 · Consultas espaciadas y verificación viva ya no alerta; tarjeta y cancelar resueltos — `apps/web/lib/cobro-fuera.ts:322`
- [ ] L1895 · El fallo del plan y de la renta se aplica una sola vez, con guardián falloUnaVez — `packages/db/migrations/0249_plan_fallo_una_vez_y_sin_cuenta.sql:4`
- [ ] L1978 · La herramienta aplica las migraciones pendientes antes de probar — `scripts/ci/subir.mjs:1973`
- [ ] L1992 · Llamar con número oculto está en la app del repartidor — `apps/web/app/repartidor/Repartidor.tsx:348`
- [ ] L1996 · Llamar desde el link con límite por IP (guardián linkTopePorConexion) — `apps/web/app/envio/[token]/acciones.ts:63`
- [ ] L2063 · Probado con documentos vencidos de verdad; el guardián independienteConPapeles exige requisitos — `pruebas/alreves/alrevesDespacho.cjs:197`
- [ ] L2230 · Hecho; solo revisar la huella al subir de versión. — `scripts/ci/instalar-age.sh:5`
- [ ] L2287 · Acción con dos firmas construida. — `apps/web/app/admin/DriveAdmin.tsx:235`
- [ ] L2301 · El panel ya muestra la pausa de DoorDash. — `apps/web/app/panel/Entrega.tsx:30`
- [ ] L2312 · Respaldo por mirror.gcr.io con huella. — `pruebas/servir/imagen.sh:36`
- [ ] L2328 · Cancelar «con pedido» ya cancela el pedido (A-1). — `apps/web/app/admin/acciones-drive.ts:75`
- [ ] L2331 · La prueba de comportamiento ya existe en dlv9dd4. — `pruebas/e2e/dlv9dd4.cjs:415`
- [ ] L2405 · La parte visible en el repo está (0581). Confirmar con el documento privado antes de marcarla. — `packages/db/migrations/0581_operations_entrada_idx.sql:9`
- [ ] L2408 · Decidido y construido: lo que sobra vuelve al cliente. — `apps/web/app/panel/Oficios.tsx:343`
- [ ] L2409 · El cierre cobra primero el depósito retenido o espera. — `apps/web/lib/cita-cierre.ts:38`

Unir duplicadas: L591 con L478, y L2464 con L2424.

## Las 592, una por una

Clase: H hecha · B bloquea · E espera · D depende. «F» = fallo visible hoy.


### To'Latino v2

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 6 | E | admin |  | Nombra clases y ciudades sin tasa; falta contar artículos que esperan cada una. | apps/web/app/admin/Planes.tsx:189 |

### Infraestructura

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 10 | D | infra | fundador (día de apertura) | Borrar proyecto de Vercel tras apuntar tolatino.com; no hay vercel.json en el repo. | docs/apertura/triaje-7dic.tsv:3 |
| 15 | D | infra | día de producción | Sin código que mirar (proyectos externos de la v1; el repo v2 no usa Supabase). | no comprobado |
| 17 | D | infra | fundador (aprobar servidor) | Creación por script lista; falta aprobar y encender. | scripts/produccion/maquinas.sh:4 |

### Infraestructura del sandbox

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 21 | H | infra |  | Rescatado y causa arreglada (28 nov); el sandbox vuelve a servir lo nuevo. | docs/incidentes/sandbox-no-se-actualiza.md:15; docs/PROGRESS.md:8 |

### Cuenta (bloque 3b, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 24 | D | avisos | proveedor Telnyx y 10DLC | El envío por SMS ya está en código; falta cuenta y llaves. | apps/web/lib/cuenta.ts:104 |
| 27 | D | mi-cuenta | fundador (probar en iPhone) | Llaves de acceso configuradas para el dominio; falta probarlas. | infra/pruebas/docker-compose.yml:70 |

### Super Admin (bloque 3c, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 31 | D | admin | fundador (día de apertura) | Sellar el código de arranque del primer Admin de producción. | scripts/produccion/arranque-admin.mjs |
| 33 | E | panel |  | Quedan «foto a tu lista» con El Compa (no se ofrece) y revisar precios típicos. | apps/web/app/(app)/publica/PasosDE.tsx:3 |

### Panel del negocio · base (bloque 1h, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 46 | H | panel |  | Pestaña Staff y «Ver equipo» existen. | apps/web/app/(app)/n/[id]/FichaNueva.tsx:212; apps/web/app/(app)/n/[id]/FichaNueva.tsx:330 |

### Super Admin · Negocios y Colas (bloque 1i, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 50 | D | panel | proveedor SMS | «Teléfono verificado» sale bajo la persona dueña; verificar otro número del negocio no existe. | apps/web/lib/ficha.ts:295 |

### Licencia (bloque 1k, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 54 | E | panel | fundador (diseño) | Licencias por persona se guardan, pero no hay «quién tiene licencia»; sin diseño. | apps/web/lib/licencias.ts:23 |

### Recuperar negocio y semillas (bloque 1j, 5 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 57 | D | panel | proveedor SMS | Código del reclamo por SMS listo; sin proveedor responde que use documento. | apps/web/lib/cuenta.ts:355 |

### Catálogo (bloque 1m, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 65 | D | catalogo | fundador (OK) | Solo el Menú corta en free_items; Servicios y Tienda no. | apps/web/lib/pedir.ts:264 |
| 67 | E | catalogo | fundador (diseño) | Categoría apagada da 404; falta estado «todavía no está en tu ciudad». | apps/web/app/(app)/c/[slug]/page.tsx:32 |

### Analítica propia (bloque 1n, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 70 | E | admin |  | Sin código: no hay rrweb ni Web Vitals en apps/web. | no comprobado |

### Entrega y delivery (bloque 2f, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 80 | E | repartidor |  | DoorDash Drive en construcción y apagado. | apps/web/lib/drive-admin.ts:9 |

### Notificaciones (bloque 2j, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 95 | D | avisos | proveedor Telnyx | Llaves de producción y 10DLC; el código y el reintento existen. | apps/web/lib/avisos.ts:11 |

### Pagos con tarjeta (bloque 2d, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 100 | D | cobro | fundador/Stripe | Con clave usa Stripe; sin clave, producción apagada. Falta cuenta. | apps/web/lib/pagos/pasarela.ts:24 |

### Repartidor (bloque 2l, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 106 | D | apps | cuentas de tiendas | Ruta nativa hecha; falta firmar y publicar la app. | apps/mobile/plugins/tl-ruta/android/com/tolatino/plugins/TLRutaServicio.java:108 |
| 108 | H | repartidor |  | Llamada desde tramos y pedidos y mensaje en la app ya están. | apps/web/app/repartidor/Repartidor.tsx:348; apps/web/app/repartidor/Repartidor.tsx:356 |
| 109 | E | repartidor |  | Línea paraguas de independientes; se cierra con sus piezas (2a etapa). | apps/web/lib/admin-reparto-9w.ts:167 |

### Plan Pro (bloque 2m, 6 nov 2026)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 112 | D | cobro | contador | El recibo de Pro por correo ya sale; falta decidir impuesto. | apps/web/lib/suscripcion.ts:298 |
| 114 | H | mi-cuenta |  | Los cuatro puntos hechos; dm9t está en el reparto del CI, con almacén. | pruebas/reparto.json:215; pruebas/e2e/dm9t.cjs:17 |
| 131 | D | avisos | proveedor Amazon SES | Envío SES y entrada SNS listos; faltan cuenta, DNS, reloj de reintentos y resumen semanal. | apps/web/lib/correo/ses.ts:39 |
| 136 | D | legal | contador | Tasa ya es dato (tax_rules); falta confirmar la regla. | packages/db/migrations/0051_estimados.sql:19; docs/legal/para-el-abogado.md:250 |
| 139 | D | legal | abogado | Tope de un tercio ya es dato del servidor; falta confirmación legal HIC. | packages/db/migrations/0536_gratis_en_todos_los_motores.sql:84; docs/legal/para-el-abogado.md:250 |

### Fase 4 · 4d (estimado y dinero de Auto y Hogar)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 144 | D | citas | fundador | Motor de plantillas listo; falta aprobar las líneas de producción. | apps/web/lib/estimados.ts:561; packages/db/migrations/0051_estimados.sql:103 |
| 146 | D | legal | contador | parts_bp y labor_bp separados; falta validar con contador. | packages/db/migrations/0051_estimados.sql:19 |

### Fase 4 · 4f (planes)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 149 | E | citas |  | Frecuencia semanal existe; el resto de planes va en el mandato H-5. | packages/db/migrations/0592_planes_con_su_frecuencia.sql:26 |

### Fase 4 · 4f-3 (apartar productos)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 154 | D | avisos | proveedor Telnyx | El aviso ya marca cuándo lleva SMS; falta la llave. | apps/web/lib/apartados.ts:884 |

### Fase 4 · 4g-3

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 163 | D | legal | abogado | El documento del abogado describe que hoy no se cobra a profesionales en la app. | docs/legal/para-el-abogado.md:306 |
| 164 | D | legal | abogado | Consulta HIPAA escrita para el abogado; el código ya minimiza datos. | docs/legal/para-el-abogado.md:394 |

### Fase 4 · 4m (Doctores y Profesionales: reseñas y ayuda)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 167 | D | legal | revisor de salud | Lista corta en código; falta que alguien de salud la amplíe. | apps/web/lib/resenas-filtro.ts:5; docs/legal/para-el-abogado.md:408 |
| 169 | E | fotos | proveedor (ensayo) | El ensayo ya mide el borrado de Garage; falta correrlo. | scripts/produccion/ensayo.sh:140 |

### Fase 4 · 4p (pedido del mercado)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 172 | D | legal | abogado | Transacciones muestra el plan; faltan leyes por estado y cola de cancelaciones disputadas. | apps/web/lib/admin-tx.ts:141; docs/legal/para-el-abogado.md:264 |
| 177 | D | legal | abogado | El sello sale solo con licencia verificada; falta revisión legal. | apps/web/app/(app)/n/[id]/Noche.tsx:219; docs/legal/para-el-abogado.md:612 |
| 179 | D | legal | abogado | Aviso de ChildLine puesto; falta confirmar número y deberes. | apps/web/app/(app)/cita/[num]/ayuda/AyudaCita.tsx:165; docs/legal/para-el-abogado.md:438 |
| 182 | D | legal | abogado | Cola de cuidado con SLA de 4 h; falta protocolo escrito. | apps/web/lib/colas.ts:25; docs/legal/para-el-abogado.md:452 |
| 185 | D | legal | abogado | Sellos en código; falta verificar textos y registros. | packages/db/migrations/0091_iglesias_horarios.sql:77; docs/legal/para-el-abogado.md:626 |
| 188 | D | legal | abogado | Filtro listo y editable; falta revisión de frases. | apps/web/lib/vivienda-justa.ts:20; docs/legal/para-el-abogado.md:468 |
| 191 | D | legal | abogado | Servidor topa depósito a 2 meses y solicitud a $100. | apps/web/lib/inmuebles.ts:152; apps/web/lib/inmuebles.ts:153; docs/legal/para-el-abogado.md:496 |
| 193 | D | legal | abogado | Constantes fijas en código; falta revisión y quién las actualiza. | apps/web/lib/inmuebles.ts:39; docs/legal/para-el-abogado.md:510 |
| 195 | D | legal | abogado | Sellos cargados; falta verificar emisores. | packages/db/migrations/0092_inmuebles_propiedades.sql:138; docs/legal/para-el-abogado.md:524 |
| 198 | D | legal | abogado/contador | Tope es dato de Configuración; falta verificar el valor del año. | apps/web/lib/autos.ts:31; docs/legal/para-el-abogado.md:568 |
| 202 | D | legal | abogado | Texto de garantía y aviso de Buyers Guide puestos. | apps/web/lib/autos-comun.ts:78; docs/legal/para-el-abogado.md:540 |
| 204 | D | legal | abogado | Pago de ejemplo completo y «estimado»; falta revisión. | apps/web/lib/autos-comun.ts:92; docs/legal/para-el-abogado.md:554 |
| 207 | D | legal | abogado | Sellos cargados; falta verificar emisores. | packages/db/migrations/0093_autos_inventario.sql:168; docs/legal/para-el-abogado.md:582 |
| 210 | D | legal | abogado | El pie ya se pinta; falta confirmar texto y logo HUD. | apps/web/app/(app)/n/[id]/ver/Visita.tsx:29; docs/legal/para-el-abogado.md:468 |
| 212 | D | avisos | proveedor SMS | Avisos con SMS listos; falta proveedor y ver el texto en teléfono. | apps/web/lib/avisos.ts:11 |
| 214 | D | legal | abogado | En casa solo si el dealer la ofrece; no se comprueba el área. | apps/web/lib/visitas-inm.ts:213; docs/legal/para-el-abogado.md:596 |
| 217 | E | citas |  | Umbral 3 en 30 días; revisar con datos reales. | apps/web/lib/visitas-inm.ts:438 |
| 221 | D | legal | abogado | Cola funciona; falta protocolo escrito. | apps/web/lib/admin-colas.ts:97; docs/legal/para-el-abogado.md:482 |
| 224 | D | legal | abogado | Preguntas redactadas; NCMEC y acoso sin protocolo aprobado. | docs/legal/para-el-abogado.md:150; docs/legal/para-el-abogado.md:178 |
| 226 | D | fotos | fundador | El muro funciona sin foto; el fundador elige una si quiere. | apps/web/app/entrar/Entrar.tsx:453 |
| 227 | E | comunidad |  | La carga ya mide «votar»; falta medir en la máquina de producción. | scripts/carga/comunidad-1m.mjs:123 |
| 229 | D | legal | abogado | 18+ declarado en código; falta revisión de Términos y Privacidad. | apps/web/app/entrar/Entrar.tsx:453; docs/legal/para-el-abogado.md:120 |
| 231 | D | legal | abogado y fundador (agente DMCA) | La página DMCA dice pendiente; falta agente designado y formulario. | docs/legal/us/dmca.es.md:19; docs/legal/para-el-abogado.md:164 |
| 234 | D | legal | abogado | Se usa NudeNet; falta confirmar licencia de pesos. | services/moderacion-img/app.py:20; docs/legal/para-el-abogado.md:744 |
| 236 | D | comunidad | fundador y vecinos | Lista semilla cargada; falta revisarla por ciudad. | packages/db/migrations/0100_moderacion_apelaciones.sql:59 |
| 238 | E | infra | proveedor (ensayo) | Topes de memoria puestos; falta medir en el ensayo. | infra/produccion/compose-app-fijos.yml:28 |
| 243 | D | fotos | fundador (juego de fotos aprobado) | Umbral configurable; nunca probado con desnudez real. | apps/web/lib/moderacion-img.ts:21 |
| 245 | D | legal | abogado | Hoy un Admin oculta y preserva a mano; falta protocolo. | docs/legal/para-el-abogado.md:178 |
| 247 | E | avisos |  | Barrido por novedad a todos los seguidores; repartir y medir a gran escala. | apps/web/lib/hoy.ts:146 |
| 249 | E | admin | fundador | Cuenta oficial lee su foto; no vi dónde subirla en Contenido. | apps/web/lib/comunidad.ts:88 |
| 251 | D | legal | abogado | La app dice «sin valor en dinero»; los Términos aún no mencionan monedas. | apps/web/app/admin/Gamificacion.tsx:6; docs/legal/us/terminos.es.md; docs/legal/para-el-abogado.md:278 |
| 254 | E | infra |  | El despliegue baja y enciende el traductor; falta medir tiempos y memoria. | infra/pruebas/deploy.sh:260 |
| 258 | E | comunidad |  | El motor guarda cada traducción; no hay comparación de 200 textos. | apps/web/lib/traduccion.ts:102 |
| 260 | D | legal | abogado | La app avisa «traducción automática»; falta revisión de licencias. | apps/web/app/(app)/Traducir.tsx:46; docs/legal/para-el-abogado.md:730 |
| 263 | D | infra | día de producción | Límite por IP vivo en sandbox; falta en producción. | infra/produccion/cloudflare/reglas.json:14 |

### Fase 6 · 6c (boletos, mesas, extras y códigos)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 275 | D | puerta | fundador (iPhone real) | Ya guarda todos los próximos; falta probar en iPhone. | apps/web/app/(app)/cuenta/boletos/MisBoletos.tsx:23 |
| 281 | D | legal | abogado | Preguntas redactadas; falta respuesta. | docs/legal/para-el-abogado.md:236; docs/legal/para-el-abogado.md:336; docs/legal/para-el-abogado.md:364 |

### Fase 6 · 6d (después de comprar: transferir, cancelar, cortesías, lista de espera, ayuda B

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 286 | D | avisos | proveedor Telnyx | Los envíos a teléfono ya están; salen con la llave. | apps/web/lib/boletos-despues.ts:99; apps/web/lib/boletos-despues.ts:661 |
| 293 | D | legal | abogado | Falta revisar cancelación y transferencia. | docs/legal/para-el-abogado.md:322; docs/legal/para-el-abogado.md:336 |

### Fase 6 · 6e (cambios del evento y dinero del organizador)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 300 | D | cobro | Stripe (llave de prueba) | Comisión real ya se lee; falta verla en modo prueba. | apps/web/lib/pagos/pasarela.ts:708 |
| 302 | E | ci |  | El caso está arreglado; falta barrer los demás al revés. | pruebas/alreves/alrevesMandaoCliente.cjs:219 |
| 303 | D | cobro | Stripe (llave de prueba) | Código asume disponible sin source_transaction; comprobar con Stripe. | apps/web/lib/pagos/pasarela.ts:175 |
| 304 | E | cobro |  | Transfiere el lunes; mirar margen de domingo tras abrir. | apps/web/lib/evt-liquidacion.ts:14 |
| 306 | D | legal | abogado | Falta revisión de 1099-K y políticas del organizador. | docs/legal/para-el-abogado.md:236; docs/legal/para-el-abogado.md:350 |

### Fase 6 · 6g (la Puerta en línea)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 320 | D | puerta | fundador (teléfonos reales) | Cámara y linterna con respaldo en código; falta probar. | apps/web/app/(puerta)/puerta/Escaner.tsx:50 |
| 328 | D | avisos | proveedor Telnyx | Invitación ya envía; sale con la llave. | apps/web/lib/puerta-equipo.ts:72 |

### Fase 6 · 6h (la Puerta sin conexión)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 333 | D | puerta | fundador (teléfonos reales) | Sin conexión con respaldo Ed25519; falta probar. | apps/web/app/(puerta)/puerta/sin-conexion/local.ts:7 |
| 336 | E | puerta |  | Límite de Safari; la app de tiendas lo evita. | apps/web/app/(app)/cuenta/boletos/MisBoletos.tsx:23 |
| 339 | E | puerta |  | Falta volver a medir subida de 500 y validación en teléfono. | scripts/carga/eventos-1m.mjs:5 |

### Fase 6 · 6i (evento privado)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 345 | D | legal | contador | 6 % como dato; validar impuesto local y decoración. | packages/db/migrations/0114_evento_privado.sql:55 |
| 347 | D | cobro | Stripe (dinero real) | Débito automático y vigilancia listos; falta verlo real. | apps/web/lib/saldo-conectadas.ts:13; packages/db/migrations/0321_stripe_costo_saldo_calendario.sql:9 |
| 350 | D | avisos | proveedor Telnyx | Avisos listos; SMS con la llave. | apps/web/lib/evento-privado.ts:230 |
| 352 | D | legal | abogado | Términos incorporan la política mostrada; falta revisión. | docs/legal/us/terminos.es.md:41; docs/legal/para-el-abogado.md:378 |
| 356 | D | eventos | fundador | Sin cobro adicional hoy (la diferencia se paga en el local); decidir. | apps/web/lib/evento-privado.ts:230 |

### Fase 7 · 7c (el motor de El Compa)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 370 | D | compa | fundador (cuenta Anthropic) | El cliente real está listo; falta llave. | apps/web/lib/compa/modelo-claude.ts:33 |
| 373 | D | compa | proveedor Anthropic | Privacidad lo marca pendiente; pedir retención cero. | docs/legal/us/privacidad.es.md:62 |
| 374 | D | compa | fundador (llave Anthropic) | Formato sin probar contra la API real. | apps/web/lib/compa/modelo-claude.ts:50 |
| 376 | D | compa | fundador (llave Anthropic) | Batería lista; falta correrla con llave. | scripts/compa/bateria/motor.mjs:43 |
| 381 | D | compa | día de producción | Candado en código; encender en producción. | apps/web/lib/compa/interruptores.ts:24 |
| 383 | D | legal | abogado | Aviso de IA en borrador; falta revisión. | docs/legal/us/ia.es.md:26; docs/legal/para-el-abogado.md:686 |

### Fase 7 · 7e (El Compa en el panel)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 394 | D | compa | fundador (llave Anthropic) | La batería ya trae casos de panel; correr con modelo real. | scripts/compa/bateria/revision.mjs:170 |

### Fase 7 · 7f (respuestas automáticas de El Compa y «Sugerir respuesta»)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 399 | D | compa | fundador (llave Anthropic) | Calidad con modelo real sin medir. | scripts/compa/bateria/revision.mjs:129 |
| 403 | E | ci |  | msg2p ya apaga El Compa; matriz se cierra con «anchos» en verde. | pruebas/e2e/msg2p.cjs:19; .github/workflows/ci.yml:722 |
| 406 | D | legal | abogado | Falta revisión de respuestas automáticas. | docs/legal/para-el-abogado.md:700 |

### Fase 7 · 7g (el copiloto del equipo)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 410 | D | compa | fundador (llave Anthropic) | El revisor ya entiende el copiloto; calidad sin medir. | scripts/compa/bateria/revision.mjs:14 |
| 414 | D | legal | abogado | Falta revisión de notas internas procesadas por IA. | docs/legal/para-el-abogado.md:714 |

### Fase 7 · 7h (El Compa por WhatsApp y SMS con enlace)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 421 | D | compa | fundador (cuentas Telnyx y Meta) | El compose ya pasa las llaves; faltan cuentas. | infra/produccion/compose-app.yml:48 |
| 425 | D | infra | llaves Telnyx/Meta | Hosts definidos en código; abrir salida con llaves. | apps/web/lib/compa/canales-proveedor.ts:155 |
| 426 | D | compa | día de producción | Interruptor de canal existe; pausar SMS en producción. | apps/web/lib/compa/interruptores.ts:79 |
| 428 | D | compa | cuentas Telnyx/Meta | El Compa contesta STOP; apagar la del proveedor. | apps/web/lib/compa/canales.ts:43 |
| 430 | E | panel | fundador (diseño) | No hay bandeja SMS en Mensajes; no encender SMS a negocios. | apps/web/app/panel/MensajesPanel.tsx |
| 433 | D | legal | abogado | STOP en Términos; falta revisión TCPA. | docs/legal/us/terminos.es.md:72; docs/legal/para-el-abogado.md:656 |

### Fase 7 · 7i (Super Admin completo de El Compa y Soporte; cierre de la Fase 7)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 437 | D | compa | fundador (llave Anthropic) | Batería real y velocidad sin correr. | scripts/compa/bateria/motor.mjs:43 |

### Fase 8 → Fase 9 (del plan de las apps, 11 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 442 | D | apps | fundador (Apple/Google/Firebase) | Sabor producción previsto; AASA y assetlinks aún no se sirven. | apps/mobile/scripts/generar.mjs:21 |
| 443 | D | legal | abogado | Textos en borrador con huecos. | docs/legal/us/terminos.es.md:14; docs/legal/para-el-abogado.md:50 |
| 444 | D | apps | fundador y cuentas de tiendas | Envíos públicos bloqueados por interruptor hasta el OK. | apps/web/lib/tiendas/tuberia.ts:25 |
| 445 | D | apps | cuentas de tiendas y Stripe | Sin código: no hay Apple/Google Pay nativo ni banner en apps/web. | no comprobado |
| 447 | D | apps | día del envío | Sin código: es releer reglas externas el día del envío. | no comprobado |

### Fase 8 · 8a (las cuatro cáscaras, el puente, las islas y el llavero; 11 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 450 | E | apps |  | Reflexión presente; revisar al subir Capacitor. | apps/mobile/android/app/src/main/java/com/tolatino/cascara/MainActivity.java:91 |
| 452 | D | apps | fundador (iPhone real) | Señal honesta hecha; falta probar modo avión en iPhone. | apps/web/lib/nativo/senal.ts:2 |
| 458 | E | apps |  | Sin XCUITest en el job de iOS. | .github/workflows/cascaras.yml |
| 460 | E | apps |  | No hay nat8a completo en pruebas ni CI; el dominio ya existe. | .github/workflows/cascaras.yml |
| 463 | E | apps |  | App-Bound Domains sigue apagado. | apps/mobile/scripts/generar.mjs:73; apps/mobile/ios/Targets/ToLatino/capacitor.config.json:23 |
| 465 | E | apps |  | Sigue copiando todo _next/static. | apps/mobile/scripts/islas.mjs:25 |
| 468 | E | apps |  | Sin código: no existe exclusión web=1 ni AASA servido. | no comprobado |
| 470 | E | apps |  | Sin código: no hay medición del arranque de las apps. | no comprobado |

### Fase 8 · 8c (avisos push propios: Web Push, APNs y FCM; push primero, SMS de respaldo; 11 

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 473 | D | avisos | fundador (iPhone) | El sandbox ya tiene dominio https; probar Web Push. | infra/pruebas/docker-compose.yml:70 |
| 475 | D | avisos | cuentas Apple y Firebase | Clientes APNs/FCM listos contra simulador. | apps/web/lib/push/fcm.ts:39 |
| 478 | B | apps |  | El CI no escribe firebase.xml: la app Android no tendría avisos push. | .github/workflows/tiendas.yml; apps/mobile/scripts/generar.mjs:202 |
| 481 | D | apps | cuenta Apple (primer build firmado) | Sigue development; verificar al exportar a TestFlight. | apps/mobile/ios/project.yml:61 |
| 483 | D | avisos | proveedor Telnyx | SMS de respaldo listo en código. | apps/web/lib/avisos.ts:122 |
| 485 | D | avisos | fundador (navegadores reales) | Probar Web Push en Chrome y Safari reales. | infra/pruebas/docker-compose.yml:70 |

### Fase 8 · 8f (programa beta, «Reportar un problema», errores y cierres propios, Sistema › A

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 490 | D | apps | cuenta Apple | Invita con rol DEVELOPER, sin verificar con Apple. | apps/web/lib/tiendas/asc.ts:61 |
| 493 | E | apps | cuenta Apple | Solo está en el contrato; lib no trae la retroalimentación. | scripts/contrato-tiendas/asc.json:72 |
| 495 | D | apps | fundador | Se agrega en Play Console; decidir Grupo de Google. | apps/web/lib/tiendas/paquete.ts:101 |
| 497 | D | apps | llaves de tiendas | Subida de APK lista; hoy es APK de prueba. | apps/web/lib/tiendas/apk-prueba.ts:4; apps/web/lib/tiendas/tuberia.ts:206 |
| 500 | E | apps |  | Guarda símbolos; no simboliza. | apps/web/lib/tiendas/tuberia.ts:211 |
| 503 | D | apps | fundador (teléfonos reales) | Nativo escrito; probar en dispositivos. | apps/mobile/plugins/tl-reporte/android/com/tolatino/plugins/TLReporteBeta.java:56 |
| 506 | D | apps | fundador (consola de tiendas) | Manifiesto ya declara cierres; falta declararlo en las tiendas. | apps/mobile/inventario-datos.json:249 |
| 508 | E | apps |  | Sin código: no hay pausa de lanzamiento por fases por API. | no comprobado |

### Fase 8 · 8e (lo nativo de cada app: la ruta del Repartidor, la Puerta, el boleto, comparti

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 513 | D | repartidor | fundador (teléfonos reales) | Servicio en primer plano hecho; probar. | apps/mobile/plugins/tl-ruta/android/com/tolatino/plugins/TLRutaServicio.java:108 |
| 516 | D | repartidor | fundador (teléfono) | Sandbox https; falta verlo en el teléfono. | infra/pruebas/docker-compose.yml:70 |
| 518 | D | repartidor | fundador (Android real) | Pide permiso de avisos; probar si se niega. | apps/mobile/plugins/tl-ruta/android/com/tolatino/plugins/TLRutaPlugin.java:34 |
| 520 | D | puerta | fundador (iPhone real) | Linterna nativa escrita; probar. | apps/mobile/plugins/tl-pantalla/ios-camara/TLPantallaPlugin+Linterna.swift:13 |
| 522 | D | puerta | fundador (teléfonos reales) | Fijar pantalla escrito; probar. | apps/mobile/plugins/tl-pantalla/android/com/tolatino/plugins/TLPantallaPlugin.java:58 |
| 524 | E | repartidor |  | Carga existe; medir ritmo en infraestructura real. | .github/workflows/carga.yml:3 |
| 525 | E | apps |  | Sin código: son capturas a rehacer en el sandbox. | no comprobado |
| 527 | D | apps | fundador (consola de tiendas) | Ubicación ya declarada; faltan Play y video. | apps/mobile/inventario-datos.json:69 |

### Fase 8 · 8g (el boleto en Apple Wallet y Google Wallet; 11 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 533 | D | apps | fundador (iPhone) y certificado | El pase lleva webServiceURL; probar con certificado real. | apps/web/lib/pases/apple.ts:67 |
| 537 | D | apps | cuenta Apple | Firma lista; falta el certificado. | apps/web/lib/pases/apple.ts:67 |
| 540 | D | apps | certificado real | Verificar intermedio y avisos con certificado real. | apps/web/lib/pases/apple.ts:67 |
| 546 | D | apps | cuenta Google Wallet | Botones listos; falta cuenta de emisor. | apps/web/app/(app)/cuenta/boletos/[codigo]/Wallet.tsx:31 |
| 549 | D | apps | fundador (licencia de arte) | Botones marcados provisionales. | apps/web/app/(app)/cuenta/boletos/[codigo]/Wallet.tsx:31 |
| 554 | D | apps | cuenta Apple (TestFlight) | Enlace firmado para la app; probar. | apps/web/app/(app)/cuenta/boletos/acciones-wallet.ts:17 |
| 557 | D | avisos | APNs real | Medición pendiente de APNs real. | apps/web/lib/pases/apple.ts:67 |

### Fase 8 · 8d (entrar con Face ID o huella: llaves de acceso; 11 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 561 | D | mi-cuenta | fundador (iPhone) | Orígenes configurados; probar Face ID. | infra/pruebas/docker-compose.yml:71 |
| 564 | E | apps | cuentas de tiendas | Llaves en las apps apagadas; faltan AASA y assetlinks. | apps/mobile/apps.json:31 |
| 570 | D | mi-cuenta | día de apertura | Lista corta en código; revisarla ese día. | apps/web/lib/llaves/llaves.ts:38 |

### Fase 8 · 8h (la tubería de las tiendas; 11 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 574 | E | apps |  | El dominio https existe; lanzar «Tiendas» y ver la lectura. | scripts/tiendas/ci.mjs:39 |
| 577 | D | apps | fundador (cuentas de tiendas) | Pantalla para subir llaves lista. | apps/web/app/admin/Integraciones.tsx:30 |
| 581 | B | apps |  | No se crea la llave de subida Android; firma desechable y no sube. | .github/workflows/tiendas.yml:186; scripts/tiendas/ci.mjs:83 |
| 584 | D | apps | cuentas de tiendas | Subida escrita; primer intento real pendiente. | .github/workflows/tiendas.yml:315 |
| 587 | E | apps |  | Cierres nativos sin simbolizar. | apps/web/lib/tiendas/tuberia.ts:211 |
| 589 | E | apps |  | Huella de Google sin usar en assetlinks ni llaves. | apps/web/lib/tiendas/play.ts:84 |
| 591 | B | apps |  | Misma pieza que L478. | .github/workflows/tiendas.yml; apps/mobile/scripts/generar.mjs:202 |
| 593 | B | seguridad |  | Resto de seguridad (CE). Detalle en privado. | sin comprobar aquí |
| 594 | E | apps |  | Sin builds reales que medir frente a 100 MB. | infra/produccion/nginx-produccion.conf:143 |
| 595 | D | apps | fundador (OK de tiendas) | Interruptor app.tiendas.publico bloquea hasta fase 9. | apps/web/lib/tiendas/tuberia.ts:35 |

### Fase 8 · 8i (fichas, capturas, privacidad, reglas de las tiendas, cuentas de revisión, «Lo

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 599 | D | apps | cuentas de tiendas | «Subir como borrador» listo. | apps/web/lib/tiendas/fichas.ts:101 |
| 601 | E | apps |  | Job de capturas existe; rehacer con fotos. | .github/workflows/tiendas.yml:13 |
| 604 | E | apps |  | Capturas con navegador, no con simulador. | scripts/tiendas/capturas.mjs:100 |
| 606 | D | apps | día del envío | Releer tamaños pedidos. | scripts/tiendas/capturas.mjs:100 |
| 607 | D | apps | fundador | La subida existe; no se manda sola. | apps/web/lib/tiendas/play.ts:122 |
| 610 | D | apps | fundador | Pantalla Declaraciones lista para copiar. | apps/web/app/admin/SistemaAppsTiendas.tsx:9 |
| 611 | D | apps | día del envío | Revisar clasificación por edad. | apps/mobile/tiendas/declaraciones.json |
| 613 | D | apps | fundador (OK, producción) | Mecanismo listo; crear cuentas y códigos. | apps/web/lib/tiendas/revision.ts:8 |
| 616 | D | apps | fundador (producción) | Invitar portero de revisión ese día. | apps/web/lib/tiendas/revision.ts:8 |
| 618 | E | apps |  | Fichas sin Face ID, correcto mientras esté apagado. | apps/mobile/tiendas/fichas.json |
| 619 | D | legal | fundador (día del envío) | Releer reglas de compras externas. | docs/legal/para-el-abogado.md:292 |
| 621 | E | apps |  | tracks.update no manda notas de versión. | apps/web/lib/tiendas/play.ts:66 |
| 624 | E | admin |  | La pantalla dice que llegan con enlaces universales. | apps/web/app/admin/Analitica.tsx:449 |

### Fase 9 · 9b-2 (la tubería en el CI; 13 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 631 | E | ci |  | Trabajo anchos existe; falta la primera corrida verde. | .github/workflows/ci.yml:722 |
| 635 | D | ci | fundador (cerrar diseño) | Mecanismo «aprobar» listo. | .github/workflows/ci.yml:27 |
| 638 | E | apps |  | EXPLAIN hecho; falta XCUITest. | scripts/carga/lib/comun.mjs:3 |

### Fase 9 · 9b-3 (la escala 1M y los topes compartidos; 13 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 642 | E | infra | día de producción | Repetir carga en máquina del tamaño contratado. | .github/workflows/carga.yml:3 |

### Fase 9 · 9e

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 652 | D | legal | abogado | Borradores; la base no deja publicar sin abogado fuera del sandbox. | guardianes/run.mjs:14353; docs/legal/us/terminos.es.md:14 |
| 657 | D | legal | fundador (agente DMCA) | Página dice pendiente; registrar agente. | docs/legal/us/dmca.es.md:19 |
| 659 | D | legal | abogado | El registro no anota aceptación; decidir qué acto obliga. | apps/web/app/entrar/Entrar.tsx:328; docs/legal/para-el-abogado.md:78 |
| 662 | H | legal |  | El despliegue de producción indexa docs/legal sin semilla. | infra/produccion/deploy.sh:254; infra/comun/ |

### Fase 9 · 9f

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 666 | D | admin | fundador (OK de capturas) | Interruptor web.pie_todas apagado. | apps/web/lib/cms-home.ts:48 |
| 668 | H | admin |  | Producción corre el indexador de cadenas. | infra/produccion/deploy.sh:254; infra/comun/ |

### Fase 9 · 9g

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 672 | E | admin | abogado | Sin grabación de sesiones; decisión legal. | docs/legal/para-el-abogado.md:134 |
| 675 | D | panel | fundador | Hecho tras interruptor apagado. | apps/web/lib/panel.ts:173; packages/db/migrations/0146_panel.sql:100 |

### Fase 9 · 9j

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 679 | E | mi-cuenta |  | Sigue «Salir y entrar con mi llave»; hay camino. | apps/web/app/admin/dos-pasos/DosPasos.tsx:61 |

### Fase 9 · 9h

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 683 | H | ci |  | La captura del Inicio del admin se aprobó de nuevo el 22 dic (22e33969). | pruebas/visual/admin-hoy (commit 22e3396) |
| 685 | D | avisos | proveedor Telnyx | El SMS que promete la landing sale con Telnyx, antes de publicarla. | apps/web/lib/textos-acceso.ts |
| 687 | E | cobro |  | Recompensa queda anotada; no hay pago a Wallet. | apps/web/lib/crecimiento/promotores.ts:51 |
| 689 | E | ci |  | evt9t pasa; falta mirar sus capturas. | pruebas/reparto.json:461 |
| 694 | B | panel | fundador (diseño de insignia) | La landing promete insignia Fundadores y la ficha no la pinta. | apps/web/lib/textos-acceso.ts:70; apps/web/app/acceso/Landing.tsx:232 |
| 696 | D | admin | fundador (OK-1) | Interruptor growth.landing apagado. | apps/web/app/acceso/datos.ts:22 |
| 698 | D | apps | app pública | Sin código: no hay apple-itunes-app en la web. | no comprobado |

### Fase 9 · 9k

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 701 | E | cobro |  | Solo ventana de despliegue; decidir al desplegar. | apps/web/lib/rentas.ts:363 |
| 707 | D | cobro | Stripe (llaves) | Comparación lista; correr con llave. | scripts/contrato-stripe/modo-prueba.cjs:48 |
| 710 | D | cobro | fundador (Stripe Connect) | Calendario fijado en código; apagar cambios e instantáneos en panel. | apps/web/lib/pagos/pasarela.ts:177 |
| 711 | D | cobro | Stripe (llave de prueba) | Pruebas 3DS escritas; correr. | scripts/contrato-stripe/modo-prueba.cjs:70 |

### Fase 9 · 9i

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 716 | H | ci |  | La captura del Inicio del admin se aprobó de nuevo el 22 dic (22e33969). | pruebas/visual/admin-hoy (commit 22e3396) |
| 718 | D | admin | fundador | El asistente exige Ciudad manager. | apps/web/lib/ciudades/apertura.ts:104 |
| 720 | D | admin | equipo local | Gestión de barrios lista; confirmar en el lugar. | apps/web/app/admin/Ciudades.tsx:241 |
| 722 | D | legal | contador | Impuesto editable por ciudad; confirmar. | apps/web/lib/ciudades/admin.ts:52 |
| 724 | D | admin | fundador (producción) | Botón «Pasar a beta» listo. | apps/web/app/admin/Ciudades.tsx:209 |
| 727 | D | admin | fundador (OK-3) | Asistente y «Abrir igual» listos. | apps/web/app/admin/Ciudades.tsx:197 |

### Fase 9 · 9o

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 732 | D | infra | fundador (aprobar proveedor y costo) | Ensayo escrito; no ha corrido. | .github/workflows/ensayo.yml:6 |
| 733 | D | infra | fundador | Scripts listos; faltan proveedor, token, almacén y dominio. | scripts/produccion/sellar.sh:8 |
| 734 | D | infra | proveedor producción | Cloudflare de producción con su token. | infra/produccion/cloudflare/reglas.json:14 |
| 737 | B | seguridad |  | Resto de seguridad (CE). Detalle en privado. | infra/produccion/cloudflare/reglas.json |
| 738 | B F | panel |  | Video de 100-120 MB lo corta Cloudflare; la app acepta 120 y dice «prueba otra vez». | apps/web/app/api/negocio/video/route.ts:25; apps/web/app/panel/Panel.tsx:729 |
| 739 | E | infra |  | El manual no cuenta la llave del origen tras reconstruir. | docs/incidentes/sandbox-no-se-actualiza.md |
| 740 | E | infra |  | No hay SMS crítico independiente de la app. | infra/produccion/base/Dockerfile |
| 741 | D | infra | proveedor (producción en acceso anticipado) | Reconstrucción por script; sin ensayar en base y réplica. | scripts/produccion/maquinas.sh:6 |
| 743 | E | infra |  | Sin código: no hay flujo de vía urgente en workflows ni scripts; queda el normal. | no comprobado |

### Fase 9 · 9l

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 750 | D | avisos | proveedores Telnyx/Meta/SES | Variables pasadas; faltan llaves y prueba. | infra/produccion/compose-app.yml:50 |
| 753 | D | avisos | Meta | Falta cuenta para mandar las plantillas. | infra/produccion/compose-app.yml:55 |
| 754 | D | avisos | cuenta Telnyx | Códigos fijados; confirmar con la cuenta. | apps/web/lib/compa/canales-proveedor.ts:140 |
| 756 | D | avisos | Telnyx/Meta | STOP propio respetado; apagar el del proveedor. | apps/web/lib/avisos.ts:45 |

### Fase 9 · 9m

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 759 | E | infra |  | Producción genera todo EE. UU.; faltan URLs de OpenAddresses y disco. | infra/produccion/deploy.sh:235; infra/direcciones/fuentes-oa.txt |
| 763 | E | infra |  | El mapa sigue siendo solo Pensilvania. | infra/produccion/deploy.sh:222 |
| 766 | E | infra |  | El despliegue carga TIGER y NHTSA; falta comprobar el resultado servido. | infra/pruebas/deploy.sh:268; infra/pruebas/deploy.sh:271 |

### C-005 → C-008

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 778 | D | panel | fundador (diseño) | Free sigue con la ficha anterior, que funciona. | apps/web/app/(app)/n/[id]/page.tsx:246 |

### C-002

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 780 | D | catalogo | fundador | Contenido: fila «Tipo de lugar» en Catálogo. | apps/web/lib/categoria-comida.ts:30 |
| 782 | E | ci |  | Solo falta comparación visual de la página de categoría. | pruebas/visual/pantallas.json |

### C-003

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 791 | D | eventos | fundador | Muestra solo la cifra; decidir permiso de caras. | apps/web/app/(app)/eventos/comun.tsx:65 |
| 793 | D | cobro | Stripe (llave) | Contrato de devoluciones listo para correr. | scripts/contrato-stripe/modo-prueba.cjs:48 |
| 800 | E | ci |  | Eventos ya tiene entrada visual; revisar su comparación. | pruebas/visual/pantallas.json:50 |
| 807 | D | panel | fundador (iPad real) | Probar arrastre del pin en iPad. | apps/web/app/_dir/MapaPin.tsx:40 |

### Confirmación del 20 nov (44734711575)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 815 | D | fotos | fundador (iPhone real) | Registro y reintento puestos; falta causa. | apps/web/lib/subida.ts:35 |
| 819 | E | cobro |  | Bucles en ayudantes y medidas; layaway en change_proposed no es alcanzable. | apps/web/lib/apartados.ts:688; apps/web/lib/cobros.ts:524 |
| 875 | D | cobro | fundador (cuenta Stripe real) | Código y prueba de metadata listos; falta correrla con la cuenta real y suscribir el webhook | scripts/contrato-stripe/modo-prueba.cjs:47 |
| 880 | D | cobro | fundador | «Ninguno» ya existe; quedan decisiones de plazos y avisos, hoy retiene y alerta | apps/web/lib/revision-pasarela.ts:115 |
| 888 | D | legal | fundador | Decidir si el motivo de quitar a un miembro sale en su archivo; hoy sale | packages/db/mapa-de-datos.json:485 |
| 907 | E | ci |  | Consultas sin prueba (Super Admin), consultas armadas al correr y hojas que nadie abre | pruebas/consultas-no-ejecutadas.txt:1 |
| 986 | E | infra |  | Migrar antes ya está; falta ver el registro de la base sin errores y ensayo 9o | infra/produccion/deploy.sh:251 |
| 1001 | E | ci |  | El trabajo de anchos existe; falta verlo en verde y arreglar dlv2f4 y push8c | .github/workflows/ci.yml:50 |
| 1006 | E | ci |  | push8c ya espera al service worker; push8c y rev9u sin confirmar en varias corridas | pruebas/e2e/push8c.cjs:151 |
| 1013 | E | eventos |  | La prueba sigue igual, sin causa hallada; mirar si se repite | pruebas/e2e/evt9t.cjs:99 |

### Fotos a la medida (decisión AI, 20 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1018 | E | fotos |  | Variantes solo WebP; faltan AVIF, color dominante y variantes del póster | apps/web/lib/fotos-variantes.ts:81 |

### Fotos a la medida

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1023 | E | fotos |  | Sin WebP la respuesta va private; queda el borde de Cloudflare para navegadores viejos | infra/pruebas/nginx-pruebas.conf:76 |

### Revisión automática de las fotos públicas

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1029 | D | legal | fundador | No hay plazo ni purga de rechazadas; falta decisión y después código | apps/web/lib/almacen-huerfanas.ts:23 |
| 1032 | E | fotos |  | Sin cambio en restaurar copias por texto (0200); caso raro | apps/web/lib/fotos-revision.ts:316 |
| 1036 | D | fotos | fundador | Reportar foto solo acepta fotos de galería de negocio; decidir reseñas, eventos, menú, perfil | apps/web/app/(app)/acciones.ts:73 |
| 1039 | H | fotos |  | Estado, Pedir revisión, cifras en Auto-moderación y reporte diario, y ayuda ya existen | apps/web/app/(app)/cuenta/moderacion/Moderacion.tsx:28 |
| 1044 | E | compa |  | Sigue usando el modelo cotidiano de El Compa | apps/web/lib/fotos-segunda-opinion.ts:65 |
| 1046 | D | fotos | fundador | Confirmar la excepción de la segunda opinión dentro de la subida | guardianes/run.mjs:8320 |

### Fotos a la medida

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1051 | E | fotos |  | Purga del borde hecha; falta contar en la base que el barrido terminó | apps/web/lib/borde.ts:61 |
| 1055 | D | fotos | fundador | La ruta exige caso abierto; abrir en solo lectura pide decisión y código | apps/web/lib/fotos-privadas.ts:184 |
| 1059 | D | legal | fundador | El borrado de una privada existe; faltan plazo y purga por operación | apps/web/lib/fotos-privadas.ts:97 |
| 1062 | E | catalogo |  | Huecos se calculan por negocio; no hay consulta en lote para tarjetas | apps/web/lib/citas.ts:302 |
| 1070 | E | ci |  | Restos de la tanda 1 del CI por ver y tres listados sin -z | guardianes/run.mjs:12992 |
| 1077 | E | ci |  | Falta segunda pasada local y revisar la inestabilidad de compa7g | pruebas/e2e/compa7g.cjs:22 |
| 1083 | E | ci |  | compa7d sigue como dinámico; dirigidas con pocas pruebas abren carriles vacíos, no medido | pruebas/reparto.json:4 |
| 1093 | E | infra |  | Ver tramos del despliegue, app se recrea siempre, com5g inestable y restos de infra | infra/pruebas/deploy.sh:144 |
| 1105 | E | ci | fundador | Detalle en privado. | scripts/ci/subir.mjs:41 |
| 1113 | D | mi-cuenta | fundador | Equipo y content-length hechos; las filas por parte en memoria esperan decisión | apps/web/app/admin/acciones-usuarios.ts:233 |
| 1118 | D | otra | fundador (iPhone real) | Solo falta verlo en un iPhone real | packages/db/migrations/0211_toque_unico_y_soporte_sin_persona.sql:2 |
| 1126 | D | infra | fundador | migrar.sh ya admite índices concurrently; faltan decisión y medida en frío | packages/db/migrar.sh:21 |
| 1131 | D | fotos | fundador | El servidor dice «Una de las fotos ya no está», sin cuál; falta copy | apps/web/app/(app)/publica/acciones.ts:174 |
| 1133 | D | fotos | fundador | Decidir turnos, OK del texto, probar 503 en Safari | packages/db/migrations/0212_fotos_tope_config.sql:3 |

### Abogado y contador: las dos listas (23 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1144 | D | legal | abogado y contador | Preguntas enviables listas; no hay respuestas que aplicar | docs/legal/para-el-abogado.md:3 |
| 1145 | D | legal | fundador (envío al abogado) | Borradores en el repo; solo falta mandarlos | docs/legal/us/privacidad.es.md:1 |
| 1147 | D | legal | abogado | Bloqueo sin autorización existe; falta validar la lista por tipo | apps/web/lib/viajes.ts:157 |
| 1149 | D | legal | contador | Tasa por producto lista (sin tasa no se pide); falta criterio del contador | apps/web/lib/mercado.ts:109 |
| 1151 | D | legal | abogado y proveedores | Retención de Anthropic sigue «pendiente»; el guardián impide afirmarla | docs/legal/terceros.json:27 |
| 1154 | D | legal | abogado | La pantalla dice «no se comparte con terceros»; falta confirmación | apps/web/app/admin/SistemaAppsTiendas.tsx:138 |
| 1156 | D | fotos | fundador | Sigue pidiendo segunda opinión con sin_servicio o apagada | apps/web/lib/fotos-decision.ts:67 |
| 1158 | D | compa | llave del modelo real | El verificador está listo; falta medir con modelo real | apps/web/lib/compa/verificar.ts:161 |
| 1164 | D | infra | fundador (cuenta Telnyx) | Primera llave de Telnyx en producción por sobre sellado; sin ella nadie entra | infra/produccion/compose-app.yml:48 |
| 1168 | D | panel | fundador | Campo oculto construido; falta el OK | packages/ui/src/panel/Bloques.tsx:390 |
| 1170 | H | catalogo |  | Sin efecto: la página de categoría nueva ya no usa fotos de mosaico | apps/web/app/admin/Catalogo.tsx:258 |
| 1172 | D | legal | abogado | Confirmar licencia de las fotos de Pexels o cambiarlas | packages/taxonomy/fotos-paginas.json:2 |
| 1175 | H | catalogo |  | Sin efecto: la página de categoría ya no lleva portada propia | apps/web/lib/categoria.ts:48 |
| 1177 | E | compa |  | Las reglas aceptan «hoy» pero nadie lo pasa; falta ver servido | apps/web/lib/compa/modelo-reglas.ts:200 |
| 1180 | H | catalogo |  | Sin efecto: se retiraron portada y mosaicos de la página de categoría | apps/web/app/admin/Catalogo.tsx:258 |
| 1182 | H | catalogo |  | Check validado en 0335; la carrera de dos Admin queda sin efecto al no ofrecerse la portada | apps/web/app/admin/Catalogo.tsx:258 |
| 1184 | H | catalogo |  | Sin efecto: ya no hay sección de portada en el Catálogo | apps/web/app/admin/Catalogo.tsx:258 |
| 1186 | D | avisos | cuenta real de Meta | Solo 401 cuenta como llave rechazada; falta probar con Meta real | apps/web/lib/compa/canales-proveedor.ts:274 |
| 1188 | D | admin | servidor real y llaves | La lectura de pasos existe; en sandbox usa simulador, falta servidor real | apps/web/lib/reporte-diario.ts:83 |
| 1190 | D | avisos | cuenta AWS SES | Envío y lectura firmados escritos; falta cuenta SES real | apps/web/lib/correo/ses.ts:63 |
| 1192 | D | compa | llave del modelo real | La dirección solo cambia en origen de pruebas; falta correr batería real | apps/web/lib/compa/modelo-claude.ts:23 |
| 1194 | E | cobro |  | Cobro por intención listo; el anual no se ha visto servido | apps/web/lib/suscripcion.ts:106 |

### Cabecera y pestañas nuevas de la ficha Pro (23 nov, pedido y aprobado por el fundador)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1199 | D | otra | fundador (iPhone real) | Código listo; falta verlo en iPhone real | apps/web/app/(app)/n/[id]/FichaNueva.tsx:492 |
| 1201 | D | catalogo | fundador | La ficha Free sigue con tres celdas; falta decisión | apps/web/app/(app)/n/[id]/Ficha.tsx:443 |

### Ficha Pro en el teléfono: nombre pegado, pestañas solo de lado, categorías debajo (23 nov,

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1207 | H | otra |  | En escritorio el nombre ya sale al pegarse las pestañas | apps/web/app/(app)/n/[id]/FichaNueva.tsx:605 |
| 1208 | D | otra | fundador (iPhone real) | Tira lista; falta arrastre en iPhone real | apps/web/app/(app)/n/[id]/FichaNueva.tsx:508 |

### Vista previa y despliegue más corto (23 nov, aprobado por el fundador; hecho por Opus, rev

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1211 | H | admin |  | Sin efecto: el sitio de vista previa se retiró (decisión AQ) | infra/pruebas/deploy.sh:279 |
| 1212 | H | infra |  | Sin efecto: la vista previa se retiró del repo | infra/pruebas/deploy.sh:279 |

### Anfitriones del barrio (decisión AO, 23 nov; hecho por Opus, revisado por Fable)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1215 | E | comunidad |  | Lector de fuentes listo; faltan cargar y verificar fuentes, función apagada | apps/web/lib/anfitriones-fuentes.ts:115 |
| 1217 | E | comunidad |  | pedirReal existe, sin probar contra un medio real | apps/web/lib/noticias-lector.ts:61 |
| 1218 | E | comunidad |  | Lista cerrada de alojadores incluye medium.com; revisar términos antes de encender | apps/web/lib/noticias-comun.ts:101 |
| 1220 | H | ci |  | anfNot y anfAO ya tienen parte y duración | pruebas/reparto.json:561 |
| 1221 | D | comunidad | fundador | No hay avatares ilustrados; falta elegirlos y código | apps/web/lib/anfitriones-comun.ts:12 |
| 1222 | D | comunidad | llave del modelo real | Simulador en pruebas; falta ver respuestas con llave real | apps/web/lib/anfitriones.ts:12 |
| 1223 | D | comunidad | fundador | Un solo límite de publicaciones; no hay límite propio de voces | apps/web/lib/moderacion-comun.ts:58 |
| 1224 | D | comunidad | fundador | Lógica lista y apagada; falta decidir encendido desde la semilla | apps/web/lib/anfitriones.ts:21 |
| 1225 | H | infra |  | Sin efecto: la vista previa con next dev se retiró | infra/pruebas/deploy.sh:275 |
| 1228 | E | otra |  | Flechas solo con ratón; falta verlas en Safari y tableta | packages/ui/src/core/PestanasFicha.tsx:53 |
| 1229 | E | infra |  | El paso de limpieza sigue; verlo en el registro y retirarlo | infra/pruebas/deploy.sh:295 |
| 1231 | D | otra | fundador (iPhone real) | Campo puente hecho; falta iPhone real y app | apps/web/app/(app)/buscar/teclado.tsx:3 |
| 1234 | E | ci |  | Las pruebas fijan su ancho; falta verlas en WebKit | pruebas/e2e/fic9cab.cjs:60 |
| 1238 | E | mi-cuenta |  | Sin escuchar la vuelta de señal: deja de mirar a los 120 s; no pierde el archivo | apps/web/lib/bajar-post.ts:18 |
| 1242 | E | ci |  | El guardián solo cubre el mecanismo y tres pruebas | guardianes/run.mjs:25101 |
| 1244 | E | ci |  | Instantánea y vuelta automáticas; un ajuste aún espera la rama, sin camino propio | scripts/ci/subir.mjs:2467 |
| 1247 | E | admin |  | Siguen textos {es,en} compartidos y plantillas sueltas fuera del catálogo | apps/web/lib/colas.ts:9 |
| 1249 | E | cobro |  | Cancelar a tiempo lo ya cobrado dice «cobrada» y alerta; devolución a mano | apps/web/lib/cobros.ts:1130 |

### Repaso corto tras una roja (decisión AU, 24 nov)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1465 | H | ci |  | Reparto rebalanceado el 5 dic, después de lo pedido | pruebas/reparto.json:3 |
| 1466 | E | mi-cuenta |  | La medida existe con presupuesto de escala 0,2; falta correr a escala 1 | scripts/carga/apps-1m.mjs:104 |
| 1481 | E | mi-cuenta |  | Bloqueos se copian y la sanción frena; desbloquear después no quita la copia | apps/web/lib/datos/fusionar.ts:223 |
| 1492 | D | mi-cuenta | fundador | La reseña se queda por conflicto y su pedido pasa; falta decidir la regla | apps/web/lib/datos/fusionar.ts:117 |
| 1497 | D | mi-cuenta | fundador (diseño) | Lo que se queda no se gestiona desde Mi cuenta: no hay pantalla | apps/web/lib/datos/fusionar.ts:80 |
| 1502 | E | mi-cuenta |  | Quitar «útil» borra solo la fila propia; la de la fusionada sigue | apps/web/lib/resenas.ts:666 |
| 1526 | H | admin |  | Uniones por llave medidas y corregidas, con guardián llaveSinTexto | packages/db/migrations/0252_llaves_desde_texto.sql:7 |
| 1582 | E | ci |  | Restos de la guardia de referencias: git del runner y temporales | guardianes/run.mjs:22898 |
| 1591 | E | admin |  | Ticket sin caso da plazo nulo y ordena primero en su nivel; solo Super Admin | apps/web/lib/admin-colas.ts:123 |
| 1612 | E | admin |  | Ids primero hecho; quedan cuentas lentas y medir con 1M | guardianes/run.mjs:23618 |
| 1631 | E | mi-cuenta |  | Purga de persona entera sin medir ni presupuesto | apps/web/lib/datos/purgar.ts:400 |
| 1645 | E | mi-cuenta |  | La app nueva frena lo nuevo; filas viejas y fragilidad de com5b siguen | apps/web/lib/vecinos.ts:95 |
| 1679 | E | admin |  | Candados en orden hechos; quedan fusión en medio y medir en CI | apps/web/lib/puntos.ts:101 |
| 1741 | E | admin |  | Siguen dos reglas esSuNegocio y la consulta de compa7d toma cualquier visita | apps/web/lib/comunidad.ts:313 |
| 1814 | H | ci |  | El caso de disco ya inyecta los contenedores parados | scripts/ci/subir.mjs:4473 |
| 1818 | E | infra |  | overrides no cubre glob ni minimatch | package.json:22 |
| 1823 | E | admin |  | Carrera al Reabrir: aSuNombre se lee fuera de la transacción; no mueve dinero | apps/web/lib/dinero-alertas.ts:470 |
| 1828 | H | admin |  | Restos hechos (guardián y «Me hago cargo») o documentados. | apps/web/lib/dinero-alertas.ts:471 |
| 1845 | E | ci |  | Condición de pasada sin cambio; no reproducido | apps/web/lib/almacen-huerfanas.ts:163 |
| 1852 | H | cobro |  | Consultas espaciadas y verificación viva ya no alerta; tarjeta y cancelar resueltos | apps/web/lib/cobro-fuera.ts:322 |
| 1853 | E | fotos |  | El EXPLAIN con índices ya es comprobación fija; queda límite del oráculo | scripts/carga/fotos-memoria-comparar.mjs:257 |
| 1854 | D | fotos | fundador | Copia de revisión se saca sola; faltan restos de moverAPrivada y botón manual | apps/web/lib/almacen-huerfanas.ts:58 |
| 1879 | D | cobro | fundador | Servidor impide cambiar tarjeta mientras espera al banco; pausar lo cierra. Falta decisión | apps/web/lib/planes.ts:714 |
| 1885 | E | cobro |  | Ventana de despliegue de patrocinio 3-D Secure; mirar en 9q | apps/web/lib/cobro-fuera.ts:430 |
| 1891 | D | cobro | fundador | La vitrina exige ends_at futuro: no sale mientras espera; decisión tomada, revisable | apps/web/lib/patrocinio.ts:776 |
| 1895 | H | cobro |  | El fallo del plan y de la renta se aplica una sola vez, con guardián falloUnaVez | packages/db/migrations/0249_plan_fallo_una_vez_y_sin_cuenta.sql:4 |
| 1917 | E | cobro |  | Alerta duplicada ya con candado; sin alerta si la plataforma está apagada | apps/web/lib/planes.ts:550 |
| 1948 | E | cobro |  | El equipo solo ve el aviso fallido a las 24 h; falta señal antes | apps/web/lib/cobro-fuera.ts:206 |
| 1957 | E | ci |  | Prueba arreglada; no hay guardián de la clase | pruebas/e2e/com5c.cjs:24 |
| 1958 | E F | admin |  | 300 líneas literales solo en español en 32 archivos de `lib` que importa el Super Admin; no todas se ven | apps/web/lib/soporte-equipo.ts:246 |
| 1959 | E | mi-cuenta |  | Menores sin cambio: candado dentro de la función y nota de ayuda | packages/db/migrations/0264_fusion_una_persona_una_vez.sql:309 |
| 1960 | E | ci |  | Sigue esperando la base y tocando enseguida | pruebas/e2e/svc4h2.cjs:28 |
| 1969 | E | ci |  | Artefactos sin número de intento en el nombre | .github/workflows/ci.yml:453 |

### Repartidor independiente, Envíos y Mandao (decisión AZ, 3 dic)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 1977 | E | ci |  | El cerrojo sigue caducando a los 10 minutos sin renovarse | scripts/ci/subir.mjs:2583 |
| 1978 | H | ci |  | La herramienta aplica las migraciones pendientes antes de probar | scripts/ci/subir.mjs:1973 |
| 1979 | E | repartidor |  | Independiente: segunda etapa apagada; base y pantallas en su mayor parte | apps/web/app/repartidor/alta-bloques.ts:9 |
| 1983 | E | repartidor | fundador (Stripe) | Dinero del independiente construido con simulador; lo real espera Stripe | packages/db/migrations/0269_repartidor_dinero.sql:82 |
| 1987 | E | repartidor |  | Envíos apagado; falta Nuevo envío con precio y cobro | apps/web/app/panel/Envios.tsx:31 |
| 1992 | H | repartidor |  | Llamar con número oculto está en la app del repartidor | apps/web/app/repartidor/Repartidor.tsx:348 |
| 1996 | H | repartidor |  | Llamar desde el link con límite por IP (guardián linkTopePorConexion) | apps/web/app/envio/[token]/acciones.ts:63 |
| 2000 | E | repartidor | fundador | El servidor ya edita on y beta; solo falta la decisión | apps/web/lib/reparto-tarifas.ts:211 |
| 2002 | E | repartidor | fundador | Acepta piso en cero; margen negativo sin confirmación extra pendiente de decisión | apps/web/lib/reparto-tarifas.ts:30 |
| 2004 | E | repartidor | cuenta Telnyx | Webhook y llave telnyx_voz_app listos; falta la cuenta real | apps/web/app/api/llamada/telnyx/route.ts:8 |
| 2010 | E | repartidor | cuenta Telnyx | Perfil de salida solo EE. UU. en la cuenta; el servidor ya filtra | guardianes/run.mjs:36728 |
| 2014 | E | repartidor | proveedor de antecedentes | Falta el servicio real de antecedentes; independientes apagados | packages/db/migrations/0272_repartidor_papeles.sql:71 |
| 2019 | E | repartidor | fundador (Checkr) | En producción queda apagado; falta el adaptador de Checkr | apps/web/lib/antecedentes-proveedor.ts:14 |
| 2024 | E | repartidor | fundador (diseño) | Subida de documentos ya en pantalla; faltan piezas sin diseño del alta | apps/web/app/repartidor/Repartidor.tsx:449 |
| 2032 | E | legal | abogado | Función cuenta lunes a viernes; feriados faltan si el abogado lo pide | packages/db/migrations/0272_repartidor_papeles.sql:59 |
| 2034 | E | ci |  | Lee variantes del almacén local; verlo en la dirigida del CI | pruebas/e2e/sub9t2.cjs:85 |
| 2035 | E | legal | abogado y contador | Preguntas 9w escritas; sin respuestas no se encienden independientes | docs/legal/para-el-abogado.md:788 |
| 2038 | E | panel | fundador (aprobar capturas) | Pantallas compuestas sin diseño entregado; función apagada | apps/web/app/panel/envios-bloques.ts:9 |
| 2041 | E | repartidor |  | Cobro por tramo hecho; falta cobrar el trabajo del negocio al crear el envío | apps/web/app/panel/Envios.tsx:31 |
| 2044 | E | repartidor |  | Falta Mandao y Nuevo envío con fotos; apagado | apps/web/app/panel/Envios.tsx:31 |
| 2047 | E | repartidor | fundador | A mano existe para devoluciones; falta el del pago al repartidor | apps/web/lib/repartidor-dinero.ts:510 |
| 2053 | E | repartidor | fundador | La oferta de comida sigue sin tramo, solo equipo del negocio | apps/web/lib/repartidor-ofertas.ts:71 |
| 2060 | E | repartidor | fundador (Stripe) | Simulador marca instantáneo; falta Stripe real | apps/web/lib/repartidor-dinero.ts:90 |
| 2063 | H | repartidor |  | Probado con documentos vencidos de verdad; el guardián independienteConPapeles exige requisitos | pruebas/alreves/alrevesDespacho.cjs:197 |
| 2068 | E | avisos |  | «env_buscando» y «env_nadie» solo van a quien pidió y al negocio; la otra persona no recibe. | apps/web/lib/repartidor-ofertas.ts:657 |
| 2072 | E | repartidor |  | Reasignar sin destino un tramo buscando u ofrecido sigue contestando «hecho». | apps/web/lib/repartidor-ofertas.ts:475 |
| 2075 | E | panel |  | Solo el equipo deja auditoría al reasignar; el negocio no. | apps/web/lib/repartidor-ofertas.ts:508 |
| 2077 | E | repartidor |  | Sin aviso diferido al vencer la oferta: la ronda siguiente espera al barrido. Falta medir y decidir. | apps/web/lib/repartidor-ofertas.ts:656 |
| 2079 | E | repartidor |  | El disparador sigue abriendo la vuelta sin mirar retención. | packages/db/migrations/0271_despacho_tramos.sql:734 |
| 2082 | E | repartidor |  | Falta exigir en soporte mover el tramo al cerrar la incidencia. | apps/web/lib/repartidor-tramo.ts:150 |
| 2085 | E | repartidor |  | Mandao programado sin retención recibe el mismo aviso de agotado. | apps/web/lib/repartidor-ofertas.ts:664 |
| 2088 | E | avisos |  | El aviso sale después de soltar; sin aviso pendiente en la base. | apps/web/lib/repartidor-ofertas.ts:664 |
| 2091 | D | repartidor | fundador | Lado del código hecho; queda el paso de la cuenta de Telnyx (línea L2094). | docs/LAUNCH-CHECKLIST.md:2094 |
| 2094 | D | repartidor | fundador | Código de voz listo contra simulador; faltan cinco pasos en la cuenta Telnyx. | apps/web/lib/compa/canales-proveedor.ts:196 |
| 2096 | E | ci |  | Los dos casos dudosos ya corregidos; quedan huecos de guardianes y resumen del arnés. | apps/web/lib/reservas.ts:262 |
| 2103 | D | repartidor | proveedor | Botón, aviso y simulador listos; falta escribir el adaptador real cuando haya proveedor. | apps/web/app/admin/Repartidor360.tsx:126 |
| 2106 | E | admin |  | «Retirar» hecho; faltan reintentar pago fallido y elegir repartidor destino. | apps/web/app/admin/Reparto9w.tsx:358 |
| 2111 | D | cobro | fundador | Nuestro lado listo (código y prueba); faltan llaves de Stripe de prueba para correrla. | scripts/contrato-stripe/modo-prueba.cjs:95 |
| 2115 | E | repartidor |  | Sin mapa, chat, «en la puerta», pago por link ni entrada desde inicio. | apps/web/app/(app)/mandao/Mandao.tsx:205 |
| 2119 | D | repartidor | fundador | Nuestro lado listo (el link se ata con POST); falta probar en teléfonos reales. | apps/web/lib/mandao-cliente.ts:18 |
| 2122 | E | apps |  | Usa el glifo de repetir; falta la pieza en el sistema de diseño. | apps/web/app/(app)/mandao/Mandao.tsx:205 |

### Confirmación programada del 3 dic (47199074230)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2128 | E | ci |  | Las pruebas siguen poniendo su propio route(); falta guardián. | pruebas/e2e/app8a.cjs:327 |
| 2132 | E | ci |  | Sin despachador keep-alive común (grep de keepAlive y setGlobalDispatcher sin resultados). | pruebas/lib/entorno.cjs:1 |
| 2136 | E | ci |  | Los casos vistos se arreglaron; falta revisar la clase. | pruebas/e2e/com5d.cjs:259 |
| 2142 | E | ci |  | vis() sigue devolviendo null sin esperar; cientos de usos. | pruebas/lib/auto-familia.cjs:23 |
| 2146 | E | ci |  | Las esperas networkidle siguen; solo si vuelve a caer. | pruebas/e2e/fich8i.cjs:81 |
| 2149 | E | repartidor |  | Sin mapa, anillo, teclado ni conmutador: se usan piezas existentes. | apps/web/app/repartidor/turno-bloques.ts:41 |
| 2153 | D | panel | fundador | El código no inventa monto; falta decidir si el panel lo exige. | apps/web/app/repartidor/turno-bloques.ts:25 |
| 2157 | D | cobro | fundador | Captura, vuelta y cuadre hechos; el reclamo ya se muestra; falta decidir el parcial. | apps/web/lib/repartidor-ganancias.ts:126 |
| 2165 | D | cobro | fundador | Propina retenida con alerta; falta decidir a quién va. | apps/web/lib/repartidor-dinero.ts:1335 |
| 2173 | E | repartidor |  | Sin versión de turno en la pantalla ni filtro por next-action en la prueba. | apps/web/app/repartidor/Repartidor.tsx:10 |
| 2177 | E | ci |  | leeUltima sigue reconociendo solo nombres literales. | guardianes/run.mjs:30879 |
| 2184 | E | repartidor |  | «Conectar» solo sale con razón sin_cuenta; faltan las dos pruebas. | apps/web/app/repartidor/cuenta-bloques.ts:55 |
| 2187 | E | repartidor |  | El pago del fijo sigue leyéndose de los términos vigentes. | apps/web/app/repartidor/turno.ts:100 |
| 2190 | E F | repartidor |  | El fijo en «Devuelto» ve «Ganaste» lo acordado por entrega. | apps/web/app/repartidor/turno.ts:102 |
| 2193 | E | repartidor |  | Alta con textos borrador y sin piezas propias; flujo de 2ª etapa apagada. | apps/web/app/repartidor/alta-bloques.ts:255 |
| 2196 | E | cobro |  | La vuelta solo se cobra en Mandao; Envíos de negocio no. | apps/web/lib/repartidor-dinero.ts:1430 |
| 2197 | E | panel |  | El panel quita los botones sin función; fotos, costo por milla y avisos faltan. | apps/web/app/panel/Envios.tsx:31 |
| 2198 | E | panel |  | La auditoría va en transacción aparte. | apps/web/app/panel/acciones-repartidores.ts:114 |
| 2199 | E | panel |  | Cobros no lee costo de Envíos; hay una fila en Envíos con lo de 30 días. | apps/web/app/panel/Cobros.tsx:1 |
| 2202 | E | repartidor |  | La geocerca del fijo sigue sin decidir. | apps/web/lib/repartidor-tramo.ts:35 |
| 2203 | E | avisos |  | El mensaje fijo llega a quien tiene la app; decisión anotada. | apps/web/lib/repartidor-tramo.ts:9 |
| 2204 | E | ci |  | Contrato Stripe solo en CI; la llave se valida en la migración. | packages/db/migrations/0278_dinero_repartidor_cierre.sql:32 |
| 2207 | E | ci |  | El corredor sigue sin excluir pruebas que deshacen la base. | pruebas/correr.mjs:15 |
| 2219 | E | repartidor |  | Textos hechos; la negativa en la vuelta no existe, a propósito. | apps/web/app/repartidor/turno-bloques.ts:167 |
| 2220 | E | repartidor |  | El pago al que se niega se decide a mano desde la incidencia. | apps/web/lib/repartidor-tramo.ts:112 |
| 2221 | E | ci |  | El archivo existe y está en el reparto del CI; no comprobé su corrida completa. | pruebas/alreves/alreves9w9c.cjs:1 |
| 2223 | E | repartidor |  | No hay drop de las funciones viejas en ninguna migración. | packages/db/migrations/0273_llamada_oculta.sql:7 |
| 2224 | D | repartidor | proveedor | Nuestro lado listo contra simulador; falta probar con Telnyx real. | apps/web/lib/compa/canales-proveedor.ts:210 |
| 2225 | E | admin |  | Filtro «repartidor» sin ese sujeto; lo decide el producto. | apps/web/lib/dinero-alertas.ts:10 |
| 2226 | E | admin |  | Botón construido; falta prueba servida que lo pulse. | apps/web/app/admin/Transacciones.tsx:234 |
| 2227 | E | admin |  | Horas y fecha siguen como texto; sin mapa de zona. | apps/web/app/admin/Tarifas.tsx:201 |
| 2228 | E | repartidor |  | Repite L2173: sin versión de turno ni filtro por next-action. | apps/web/app/repartidor/Repartidor.tsx:10 |
| 2229 | E | ci |  | El guardián no prohíbe un segundo insert en otra función. | guardianes/run.mjs:37748 |
| 2230 | H | ci |  | Hecho; solo revisar la huella al subir de versión. | scripts/ci/instalar-age.sh:5 |
| 2231 | E | ci |  | La única prueba usa un pedido mínimo insertado. | pruebas/e2e/lla9w12p1.cjs:1 |
| 2232 | E | admin |  | Techo de propina e intentos fijos en código. | apps/web/lib/mandao-cliente.ts:37 |
| 2233 | E | cobro |  | Sin mensaje propio para refund ya guardado. | apps/web/lib/revision-pasarela.ts:499 |
| 2234 | E | admin |  | La devolución de tramo sigue resolviéndose por refund_stuck. | apps/web/lib/mandao-barrido.ts:69 |
| 2235 | E | cobro |  | No hallé marca propia para devoluciones hermanas. | apps/web/lib/repartidor-dinero.ts:450 |
| 2236 | E | admin |  | El valor por omisión sigue en español. | apps/web/app/admin/ui.tsx:145 |
| 2237 | E | cobro |  | Ningún flujo llama congelarViaje; independientes en 2ª etapa. | apps/web/lib/reparto-paga.ts:95 |
| 2241 | E | infra |  | Sigue entrando como tolatino. | .github/workflows/tiendas.yml:379 |
| 2243 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | packages/db/migrations/0474_cuenta_cobro_sin_pausa.sql:15 |
| 2245 | D | legal | abogado | Texto publicado dice 90 días; falta confirmarlo en la página de Telnyx. | docs/legal/terceros.json:58 |
| 2246 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | pruebas/e2e/renta4f.cjs:7 |
| 2248 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | packages/db/migrations/0440_alcohol_edad_id.sql:282 |
| 2249 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | apps/web/lib/reportes.ts:111 |
| 2250 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | pruebas/correr.mjs:85 |
| 2251 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | sin comprobar aquí |
| 2253 | E | ci |  | base.sh solo agrega llaves ausentes, no vacías. | pruebas/servir/base.sh:91 |
| 2256 | E | panel |  | «Nuevo envío», términos del fijo y varios avisos siguen sin conectar; sin botones muertos. | apps/web/app/panel/Envios.tsx:31 |
| 2258 | E | ci |  | La prueba depende de datos de otras corridas. | pruebas/e2e/barr9t9b.cjs:571 |
| 2259 | D | cobro | día de producción | Botón listo; se toca en producción con llave live. | apps/web/lib/pagos/stripe-avisos.ts:1 |
| 2260 | D | cobro | fundador | Script listo; faltan llave de prueba y salida a Stripe. | scripts/contrato-stripe/correr.sh:4 |
| 2262 | E | avisos |  | Decisión antes de encender el interruptor de SMS, hoy apagado. | docs/LAUNCH-CHECKLIST.md:2262 |
| 2263 | E | apps |  | La señal solo mira onLine; portal cautivo y router sin cubrir. | apps/web/lib/nativo/senal.ts:17 |
| 2264 | E | eventos |  | La ayuda ya existe; quedan chips y semilla de cola. | docs/ayuda/eventos-buscar-y-ver.md:1 |
| 2265 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | apps/web/app/repartidor/alta-bloques.ts:183 |
| 2266 | E | repartidor |  | Etapa 2 con candado; activar independiente no crea delivery_drivers. | guardianes/run.mjs:32842 |
| 2267 | E | repartidor |  | Huecos solo al cambiar de etapa; hoy es 1. | packages/db/migrations/0410_reparto_etapa.sql:5 |
| 2269 | E | pedidos |  | DoorDash apagado; pendientes de despacho antes de encenderlo. | apps/web/lib/drive-proveedor.ts:15 |
| 2271 | E | infra |  | Falta /api/doordash/webhook en sin_desafio antes de encender Drive. | infra/produccion/cloudflare/reglas.json:13 |
| 2272 | E | admin |  | Hay panel DoorDash; faltan pantallas de soporte y deuda. | apps/web/app/admin/DriveAdmin.tsx:153 |
| 2273 | E | pedidos |  | Se envían instrucciones a DoorDash y terceros.json no las nombra; Drive apagado. | apps/web/lib/drive-proveedor.ts:258 |
| 2274 | E | pedidos |  | Verificación externa de documentos de DoorDash pendiente. | apps/web/lib/drive-despacho.ts:165 |
| 2275 | E | pedidos |  | Ayuda creada; falta confirmar la propina en la demo. | docs/ayuda/doordash-respaldo.md:1 |
| 2276 | D | legal | abogado y contador | Preguntas ya escritas para el abogado; DoorDash apagado. | docs/legal/para-el-abogado.md:3 |
| 2277 | E | pedidos |  | El mercado ya compara precio visto; quedan aviso de anulación, InfoSheet y contador. | apps/web/lib/mercado.ts:257 |
| 2278 | E | admin |  | Comisión ya estricta; el precio de menú quita el signo menos. | apps/web/app/panel/Menu.tsx:341 |
| 2279 | E | panel |  | Invitar no asigna partes del panel y no hay UI; el dueño no puede darlas. | apps/web/app/panel/acciones-equipo.ts:65 |
| 2280 | E | repartidor |  | Riesgos latentes y pruebas inestables. | apps/web/lib/avisos.ts:93 |
| 2281 | E | admin |  | Filtro existe; falta aviso al equipo y e2e. | apps/web/lib/admin-reparto-9w.ts:46 |
| 2282 | E | comunidad |  | Filtros de teléfono incompletos en solicitudes y planes. | apps/web/lib/texto-datos.ts:1 |
| 2283 | E | ci |  | La prueba sigue dejando su usuario; clase sin guardián. | pruebas/e2e/pta9d.cjs:38 |
| 2284 | E | repartidor |  | Mandao 2ª etapa: menores de QA; «Cubrimos hasta $100» ya no está. | apps/web/app/(app)/mandao/tipos.ts:54 |
| 2285 | E | admin |  | «Gamification» sigue en español; roleName usa solo es. | packages/db/migrations/0007_equipo.sql:65 |
| 2286 | E | ci |  | Rebalanceo pendiente de medidas reales. | pruebas/reparto-alreves.json:227 |
| 2287 | H | admin |  | Acción con dos firmas construida. | apps/web/app/admin/DriveAdmin.tsx:235 |
| 2288 | D | admin | proveedor (DoorDash) | Carga lista con nombres variantes; falta un archivo real. | apps/web/lib/drive-conciliacion-calculo.ts:32 |

### DoorDash (9dd)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2297 | E | mercado |  | Con Drive encendido el mercado con tarjeta se rechazaría; hoy apagado. | apps/web/lib/mercado.ts:250 |
| 2298 | E | pedidos |  | No hallé foto de entrega de DoorDash; texto TCPA al abogado. | apps/web/lib/drive-despacho.ts:1 |
| 2299 | E | cobro |  | Mercado sin bloque DoorDash; texto de leyes pendiente de abogado. | apps/web/app/panel/Entrega.tsx:19 |
| 2300 | D | cobro | fundador | Recobro construido; falta confirmarlo en Stripe de prueba (llaves). | apps/web/lib/drive-dinero.ts:294 |
| 2301 | H | panel |  | El panel ya muestra la pausa de DoorDash. | apps/web/app/panel/Entrega.tsx:30 |
| 2302 | E | pedidos |  | Aceptado; queda rastro y barrido. | apps/web/lib/drive-liberar.ts:147 |
| 2303 | E | pedidos |  | Carrera estrecha entre pausa y aceptar; el pedido termina. | apps/web/lib/drive-despacho.ts:451 |

### Panel (9dd-6)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2307 | E | panel |  | Cancelar aceptado ya existe; queda la cuenta de «Te llega» con DoorDash. | apps/web/app/panel/Pedidos.tsx:437 |
| 2308 | E | panel |  | Menores de cancelar entrega DoorDash. | apps/web/lib/drive-staff.ts:73 |

### CI

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2312 | H | ci |  | Respaldo por mirror.gcr.io con huella. | pruebas/servir/imagen.sh:36 |
| 2313 | E F | admin |  | Conversión es pedidos/vistas sin tope: puede pasar de 100 %. | apps/web/lib/admin-negocio-oper.ts:78 |

### Hoy

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2317 | E | pedidos |  | Índice hecho; falta medir, tabla de escritorio y e2e. | packages/db/migrations/0431_pedidos_vivos_idx.sql:13 |
| 2318 | E | pedidos |  | pedidosLista no escapa % _; búsqueda por apellido igual. | apps/web/lib/pedidos.ts:218 |
| 2319 | E | ci |  | Guardián esquivable; sin guardián de pedidoNegocio. | guardianes/run.mjs:13768 |
| 2320 | E | cobro |  | Hay alerta; falta definir deuda o cobro automático. | apps/web/lib/drive-dinero.ts:257 |
| 2321 | E | admin |  | «Resolver a mano» sale solo si la alerta es aMano; no para devolución fallida. | apps/web/app/admin/Planes.tsx:120 |
| 2322 | E | cobro |  | El reintento por el total sigue contestando «Puedes devolver hasta». | apps/web/lib/cobros.ts:1357 |
| 2323 | E | cobro |  | «Te llega» resta reversos aunque fallen; solo con DoorDash encendido. | apps/web/lib/cobros.ts:1469 |
| 2324 | E | cobro |  | Candado de la entrega, no del cobro; Drive apagado. | apps/web/lib/drive-dinero.ts:193 |
| 2325 | E | cobro |  | Llave por pedido: el segundo reverso se descarta. | apps/web/lib/drive-dinero.ts:224 |
| 2326 | E | cobro |  | Parte huérfana solo cuenta refund_share; revisar antes de encender Drive. | apps/web/lib/cobros.ts:1190 |
| 2327 | E | cobro |  | En otros flujos la fallida se renombra; en Drive no lo confirmé. | apps/web/lib/cobros.ts:272 |
| 2328 | H | admin |  | Cancelar «con pedido» ya cancela el pedido (A-1). | apps/web/app/admin/acciones-drive.ts:75 |
| 2329 | D | admin | fundador | Umbral en un solo lugar; falta decidir valor y si pausa. | apps/web/lib/cancelaciones-umbral.ts:3 |
| 2330 | D | cobro | fundador | Hoy lo absorbe To'Latino; decidir si se cobra al negocio. | apps/web/lib/drive-dinero.ts:206 |
| 2331 | H | ci |  | La prueba de comportamiento ya existe en dlv9dd4. | pruebas/e2e/dlv9dd4.cjs:415 |
| 2332 | E | infra |  | La validación sigue en la misma migración. | packages/db/migrations/0424_drive_prohibidos.sql:43 |
| 2333 | E | cobro |  | Conservador; revisar con datos reales. | apps/web/lib/drive-conciliacion.ts:98 |
| 2334 | E | cobro |  | Menores: doble retención breve, bucle con JS viejo, tope 200. | apps/web/app/(app)/n/[id]/pagar/Pagar.tsx:241 |
| 2335 | E | admin |  | Cruce teórico de candados; el try lo absorbe. | apps/web/lib/drive-despacho.ts:747 |
| 2336 | E | ci |  | Huecos del guardián anotados. | guardianes/run.mjs:13210 |
| 2337 | E | admin |  | La hoja no nombra la fila; lista fija de pantallas. | apps/web/app/admin/SistemaDespliegues.tsx:60 |
| 2338 | E | pedidos |  | Campo muerto ya quitado; quedan e2e de DoorDash y botón de avanzar. | apps/web/app/admin/Margenes.tsx:4 |
| 2339 | E | ci |  | Anchuras de la regla anotadas. | guardianes/run.mjs:13396 |
| 2340 | E | ci |  | Siguen esperas descartadas en e2e. | guardianes/run.mjs:13396 |
| 2341 | E | mercado |  | Evento y avisos siguen fuera de una transacción; Drive apagado. | apps/web/lib/mercado.ts:340 |

### Alcohol (9al)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2345 | E | admin |  | Vence la RAMP, pero sin avisos de vencimiento; alcohol apagado. | apps/web/lib/alcohol-ramp.ts:166 |
| 2347 | E | panel |  | cobrado30 sigue sumando totales de pedidos done, incluidos devueltos. | apps/web/lib/panel-alcohol.ts:51 |
| 2349 | E | catalogo |  | Solo excluye Tiendas; alcohol apagado. | packages/db/migrations/0178_ofertas_productos.sql:18 |
| 2354 | E | repartidor |  | La base acepta versión sin alcohol; 9w apagado. | packages/db/migrations/0270_envios_mandao_tramos.sql:9 |
| 2356 | E | mercado |  | Capturas y rechazos sin ver; alcohol apagado. | apps/web/lib/alcohol-venta.ts:81 |
| 2358 | E | mercado |  | Sigue role=checkbox; falta la pieza. | apps/web/app/(app)/pago/EdadAlcohol.tsx:7 |
| 2360 | E | pedidos |  | La pantalla pinta el código si el servidor lo manda; no lo oculta al devolver. | apps/web/app/(app)/mercado/[num]/MercadoEstado.tsx:96 |
| 2361 | E | panel |  | Listas con tope, sin cursor. | apps/web/lib/panel-alcohol.ts:38 |
| 2363 | E | panel |  | Se anuncia apelable sin flujo; alcohol apagado. | apps/web/app/admin/U360Alcohol.tsx:26 |
| 2364 | E | pedidos |  | La entrega sigue leyendo la dirección viva. | packages/db/migrations/0443_alcohol_entrega.sql:310 |
| 2367 | E | cobro |  | Diferencia posible de 1 centavo; alcohol apagado. | apps/web/lib/pedir.ts:58 |
| 2369 | E | catalogo |  | Sin migración posterior que alinee el predicado. | packages/db/migrations/0178_ofertas_productos.sql:9 |
| 2371 | E | pedidos |  | Medición pendiente en servidor real. | apps/web/lib/alcohol-venta.ts:81 |
| 2372 | E | pedidos |  | Lecturas de done sin mirar «devuelto»; alcohol apagado. | apps/web/lib/panel-alcohol.ts:51 |
| 2375 | E | cobro |  | Comisión devuelta en proporción. | apps/web/lib/pagos/pasarela.ts:604 |
| 2377 | E | avisos |  | Dos avisos posibles si la pasarela falla; alcohol apagado. | apps/web/lib/alcohol-entrega.ts:184 |
| 2379 | E | pedidos |  | El tpl ya se usa; quedan errores crudos en mercado y DoorDash. | apps/web/app/repartidor/acciones.ts:79 |

### 16 dic · Negocios › Inicio (decisión CI)

| L | Clase | Área | De quién | Qué queda | Dónde |
|---|---|---|---|---|---|
| 2384 | E | infra |  | Sigue not valid sin validate posterior. | packages/db/migrations/0475_eventos_especiales.sql:17 |
| 2385 | E | admin |  | El pie no pinta tiendas ni redes; falta campo en Super Admin. | apps/web/app/(app)/_legal/PieWeb.tsx:1 |
| 2386 | E | otra |  | Enlaces omitidos hasta que existan las páginas. | apps/web/app/(app)/_legal/PieWeb.tsx:1 |
| 2387 | E | infra |  | /api/salud ya informa mapa; no pude consultar el sandbox desde aquí. | apps/web/app/api/salud/route.ts:115 |
| 2388 | D | eventos | fundador | El panel de eventos existe; faltan los flyers reales. | apps/web/app/panel/EventosPanel.tsx:1 |
| 2389 | E | admin |  | No hallé edición de especiales en el admin. | packages/db/migrations/0475_eventos_especiales.sql:7 |
| 2390 | E | comunidad |  | Preferencia propia no aplicada a la respuesta destacada. | apps/web/lib/comunidad-hilo.ts:15 |
| 2391 | E | ci |  | Inestable una vez. | pruebas/e2e/leg9e.cjs:5 |
| 2392 | E | infra |  | Demos de un día quedan sin mover a propósito. | infra/pruebas/vivo.sql:1 |
| 2393 | E | catalogo |  | Sin controles para walkin, finde y otros en el panel. | apps/web/app/panel/Fiestas.tsx:32 |
| 2394 | E | catalogo |  | Sigue paginación numerada. | apps/web/lib/categoria.ts:32 |
| 2395 | E | comunidad |  | El aviso «e» no lleva conteo. | apps/web/lib/comunidad-vivo.ts:65 |
| 2396 | E | avisos |  | Sin candado por grupo; un solo canal. | packages/db/migrations/0483_avisos_comunidad_agrupados.sql:54 |
| 2397 | E | ci |  | Inestable de CI; vigilar. | pruebas/e2e/disp9b.cjs:15 |
| 2398 | E | legal |  | Quedan fusiones masivas, analítica por subcategoría y aviso de ahumado (abogado). | packages/db/migrations/0484_catalogo_por_subcategoria.sql:12 |
| 2399 | E F | panel |  | El panel dice «Booking» en español; quedan checks not valid e íconos. | apps/web/app/panel/Oficios.tsx:72 |
| 2400 | E | citas |  | Menores C-1: catálogo json, plan de cuenta borrada, admin de urgencias. | packages/db/migrations/0488_auto_ubicacion.sql:1 |
| 2403 | D | otra | fundador | Decisiones del fundador del bloque S-24; la línea pide cerrarlas antes de abrir. Detalle en privado. | docs/PROGRESS.md:67 |
| 2404 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | sin comprobar aquí |
| 2405 | H | citas |  | La parte visible en el repo está (0581). Confirmar con el documento privado antes de marcarla. | packages/db/migrations/0581_operations_entrada_idx.sql:9 |
| 2406 | E | ci |  | El flujo imprime avisos pero no falla por ellos. | .github/workflows/estado-sandbox.yml:75 |
| 2407 | E F | citas |  | La ficha promete «si no, $X» y la app no lo cobra; el panel pide cargo de visita. | apps/web/lib/oficios-texto.ts:35 |
| 2408 | H | citas |  | Decidido y construido: lo que sobra vuelve al cliente. | apps/web/app/panel/Oficios.tsx:343 |
| 2409 | H | cobro |  | El cierre cobra primero el depósito retenido o espera. | apps/web/lib/cita-cierre.ts:38 |
| 2410 | E | citas |  | Menores de escritorio, prueba del pin y otras reservas. | apps/web/app/(app)/n/[id]/visita/Visita.tsx:157 |
| 2411 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | guardianes/run.mjs:4014 |
| 2412 | E | citas |  | Validez fija de 7 días y otros menores. | apps/web/lib/solicitudes.ts:221 |
| 2413 | E | ci |  | Guardianes de texto sin repasar por clase. | guardianes/run.mjs:41 |
| 2414 | B | seguridad |  | Resto de seguridad: la decisión CE pide cerrarlo antes de abrir. Detalle en el documento privado. | pruebas/servir/limpia.sh:1 |
| 2418 | E | citas |  | Limpiezas por patrón sin barrer y detalles de pantalla. | pruebas/e2e/inm4ib.cjs:31 |
| 2419 | E | citas |  | Verlo servido; lo demás queda fuera del mandato. | apps/web/app/panel/Citas.tsx:206 |
| 2420 | E | apps |  | Urgencias fijas; botones del aviso sin probar en teléfono. | apps/web/lib/recordatorios-veh.ts:31 |
| 2421 | E | catalogo |  | Nombre distinto entre base y json; vista de urgencia pendiente. | packages/db/catalogo/auto.json:8498 |
| 2422 | E | catalogo |  | Profesionales sin tipo forzado y marcado sin lotes. | packages/db/migrations/0091_iglesias_horarios.sql:38 |
| 2423 | B | admin |  | No hay claves en feature_flags para renta, financiamiento, VIP, video ni apartado. | packages/db/migrations/0555_partes_vivas.sql:20 |
| 2424 | B | citas |  | Se ofrece video sin enlace ni llamada; textos ya honestos. | apps/web/app/(app)/n/[id]/consulta/Consulta.tsx:169 |
| 2425 | E | catalogo |  | Salud no está en CATS_PROXIMA; textos fijos en semilla. | apps/web/lib/proxima-hora.ts:12 |
| 2426 | E | ci |  | Inestable sin causa. | pruebas/e2e/mdo9w11.cjs:1 |
| 2427 | E | ci |  | Barrido de .first() pendiente. | pruebas/e2e/cat020.cjs:17 |
| 2428 | E | cobro |  | Sin Apple/Google Pay; CI sin modo Stripe; pieza fuera de packages/ui. | apps/web/app/(app)/pago/ResumenPago.tsx:1 |
| 2431 | E | tiendas |  | Impuesto de envío por estado, zona horaria fija y «Ya llegué» pendientes. | apps/web/app/panel/MercadoPanel.tsx:118 |
| 2432 | E | infra |  | Duración del corte sin medir. | infra/pruebas/deploy.sh:422 |
| 2433 | E | ci |  | Sigue leyendo el commit del registro, no de /api/salud. | scripts/ci/subir.mjs:1590 |
| 2434 | E | ci |  | Tres inestables sin causa. | pruebas/e2e/evt022.cjs:1 |
| 2435 | E | catalogo |  | Pendientes de Hogar por subcategoría. | packages/db/migrations/0592_planes_con_su_frecuencia.sql:54 |
| 2436 | E | catalogo |  | Edad ya exigida en Belleza; quedan permisos, abogado y controles. | packages/db/migrations/0603_belleza_edad_y_marcas.sql:5 |
| 2437 | D | legal | abogado | Hoy exige permiso (lo estricto); falta la decisión del abogado. | packages/db/migrations/0602_catalogo_profesionales_v1.sql:82 |
| 2438 | E | catalogo |  | Fiestas e Iglesias apagadas; faltan reglas por estado y documentos. | apps/web/lib/licencias.ts:1 |
| 2440 | E | admin |  | El editor no pide los datos de varios motores. | apps/web/app/admin/CatalogoSub.tsx:82 |
| 2441 | E | catalogo |  | La base impide encender sin exigir edad. | packages/db/migrations/0535_plantilla_lleva_lo_que_pide_su_motor.sql:178 |
| 2442 | E | cobro |  | Usa la tasa única de comida; importa antes de otro estado. | apps/web/lib/evento-privado.ts:762 |
| 2443 | E | catalogo |  | El generador las rechaza; sin construir. | apps/web/lib/marcas/reglas.ts:10 |
| 2444 | E | otra |  | Rendimiento; no lo medí (sin base). | apps/web/lib/buscar.ts:9 |
| 2445 | E F | tiendas |  | El menú muestra «Pickup» en español. | apps/web/app/(app)/n/[id]/MenuCliente.tsx:415 |
| 2446 | E | infra |  | Procedimiento escrito; solo aplica al volver atrás. | packages/db/migrations/0552_encargos_entrega.sql:10 |
| 2447 | E | ci |  | Sin cache: gradle. | .github/workflows/tiendas.yml:170 |
| 2448 | E | legal |  | Claves y registro atados a un estado; alcohol apagado. | apps/web/lib/alcohol-licencia.ts:115 |
| 2449 | E | catalogo |  | Mecanismo hecho; faltan listas sin cargar y conteo en sandbox. | packages/db/migrations/0570_control_de_subcategoria.sql:2 |
| 2450 | B | citas |  | crearVisita no mira cierre temporal: la visita nace y se cobra. | apps/web/lib/planes.ts:148 |
| 2451 | B | cobro |  | Regla DE ya decidida: suspender un negocio no detiene sus pagos; hoy el equipo lo hace a mano. Faltan también las sillas. | apps/web/app/admin/acciones-negocios.ts:125 |
| 2452 | E | pedidos |  | Cancelar lo pendiente sin construir; hoy vence solo. | docs/REVISION.md:7700 |
| 2453 | B | cobro |  | Depósitos de fiestas, noche, inscripciones y citas no vuelven solos. | apps/web/lib/negocio-se-fue.ts:10 |
| 2454 | B | admin |  | Faltan pantallas; partes_vivas sigue apagado: la base no frena lo nuevo. | packages/db/migrations/0555_partes_vivas.sql:9 |
| 2455 | B | cobro |  | Solo devuelve si el cliente cancela; la regla de 48 h no existe. | apps/web/lib/planes.ts:652 |
| 2456 | E | citas |  | El texto no dice que puede cancelar y recuperar. | apps/web/lib/planes.ts:544 |
| 2457 | E | apps |  | Solo la primera página en iPad. | apps/web/app/_ancho/Ancho.tsx:15 |
| 2458 | E | citas |  | El plan parado por el negocio reanuda solo, sin mirar el borrado pedido. | apps/web/lib/planes.ts:213 |
| 2460 | E | catalogo |  | Repite L2449: mecanismo hecho; faltan listas y conteo. | packages/db/migrations/0570_control_de_subcategoria.sql:2 |
| 2461 | E | catalogo |  | Textos fijos en datos de ejemplo. | infra/pruebas/semilla/0001_negocios.sql:4 |
| 2462 | D | legal | contador | Tasas cargadas y funcionando; el contador confirma antes de cobrar de verdad. | packages/db/migrations/0575_impuesto_por_clase_pa.sql:1 |
| 2463 | E | cobro |  | Check sin validar; ciudades a dos decimales. | packages/db/migrations/0585_tasa_de_la_linea.sql:16 |
| 2464 | B | citas |  | Misma pieza que L2424 (cita por video sin sala). | apps/web/app/(app)/cita/[num]/Estado.tsx:132 |
| 2465 | B | cobro |  | Disputa perdida solo marca el pago; no se descuenta al negocio (C-5b). | apps/web/lib/disputas.ts:138 |
| 2466 | E | catalogo |  | Cierre de tres puntas por categoría, proceso pendiente. | docs/diseno/plan/categorias-por-subcategoria.md:1 |
| 2467 | E | ci |  | Las de catálogo siguen escribiendo en docs/capturas. | pruebas/e2e/belleza-catalogo.cjs:7 |
| 2469 | E F | citas |  | El despacho de Hogar no excluye cerrados temporalmente ni negocios idos. | apps/web/lib/solicitudes.ts:1180 |
| 2470 | E | ci |  | Espera ampliada; vigilar. | pruebas/e2e/noc4d.cjs:49 |
| 2471 | E | ci |  | Inestables sin causa. | pruebas/e2e/auto-fam-llantas.cjs:1 |
| 2472 | E | ci |  | Cuentan datos de otras pruebas. | pruebas/e2e/din9paga.cjs:1 |
