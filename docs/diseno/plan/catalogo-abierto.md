# Catálogo abierto · la base del catálogo por subcategoría para cualquier categoría (plan del 21 dic; CT, CX)

> Bloque 2 de `categorias-por-subcategoria.md`. Hoy el motor de Auto (perfiles, servicios sugeridos, familias, botón por servicio) está cerrado a
> `NEG-AUTO` en 10 sitios (`docs/mapas/catalogo-por-subcategoria.md` §7). Este mandato lo abre para que el bloque 3 (las listas de las 16 categorías,
> que aprueba el fundador) sea **solo datos**: un archivo `packages/db/catalogo/<categoría>.json` por categoría, sin tocar código.
> Migraciones desde la **0519**. **Comparado (regla 4):** Fresha y Vagaro (al dar de alta un salón, el menú de servicios sale de plantillas por tipo de
> negocio, con duración y sin precio impuesto), Square y Toast (alta por tipo de negocio con artículos sugeridos y su unidad: por pieza, por libra),
> Thumbtack (cada categoría con sus servicios y sus preguntas al cliente) y Yelp (atributos propios por categoría, editados por el equipo, no por
> nombre). Se toma: plantillas por tipo, el precio siempre del negocio, unidad correcta por producto, preguntas por servicio y el tipo como dato del
> catálogo, nunca deducido del nombre.

## Hoy (mapa del 21 dic, con el barrido de solo lectura)
- **Cerrado a Auto:** `CATEGORIAS_CON_EXPERIENCIA = ["NEG-AUTO"]`; `FAMILIAS` fijas (10 de Auto) en el código y en el check de `subcategory_profiles.family`;
  `KINDS` solo de Auto y Hogar; el generador lee solo `auto.json`; `perfilSub` de la lista de categoría solo para `NEG-AUTO`; el guardián
  `catalogoPorSubcategoria` nombra rutas y listas de Auto.
- **El «tipo de negocio» se deduce del NOMBRE de la subcategoría** en 9 mapas (`proKind`, `KS` de Noche, `KS_INM`, `KS_FE`, `KS_EDU`, `KS` de
  Transporte, `KS_AUTOS`, `KS_DEP`, `KS_NINOS`) más `LUGAR_SQL` (por id, en SQL). Renombrar una subcategoría en el Super Admin cambia su flujo sin
  aviso. Cinco tablas tienen `kind_override`; solo Noche lo deja cambiar en el Super Admin.
- **Alta («Publica tu negocio»):** fuera de Auto, los artículos se guardan solo como JSON en `businesses.category_attrs.items` (nadie los convierte en
  filas de `items`); los sugeridos salen de listas fijas de `lib/onb/datos.ts` elegidas por expresión regular sobre el nombre (`FLOW[cat].pick`).
- **Plantillas:** `service_templates` solo describe servicios (`svc_kind`); no hay plantilla de producto (unidad, por libra, talla).

## Qué se construye
1. **CA-1 Base (0519-0521).** (a) `categories.catalog_on` (experiencia por subcategoría encendida; nace encendida solo en `NEG-AUTO`) reemplaza
   `CATEGORIAS_CON_EXPERIENCIA`. (b) `catalog_families (category_id, key, sort, name {es,en}, status)`: las familias por categoría; se cargan las 10
   de Auto; el check fijo de `family` se cambia por un disparador que exige una familia encendida de la categoría de esa subcategoría. (c) `catalog_kinds
   (category_id, key, sort, name {es,en})` y `subcategories.kind`: el tipo de negocio es un dato de la subcategoría, validado por disparador contra
   los tipos de su categoría; la migración lo llena con los mismos valores que dan hoy los 9 mapas (generado por script desde los mapas, no a mano).
   (d) `service_templates` gana `module` (`svc`, `menu`, `shop`), `unit` y `shop_kind` con los mismos checks de `items`; `svc_kind` solo en `svc`.
   (e) `KINDS` por categoría (formas de cobrar que acepta cada motor: oficios, citas, Salud y Pro, Fiestas, Transporte, Noche, inscripciones, Fe)
   en `lib/catalogo-kinds.ts`, la única lista; el perfil y la plantilla se validan contra la de su categoría.
2. **CA-2 Motor general.** `lib/catalogo-sub.ts` y `-comun.ts` sin nada de Auto en lo común (`familiasDe(cat)` de la base; lo de vehículo queda en
   un archivo de Auto); `generar.mjs <categoría>` lee cualquier `packages/db/catalogo/<categoría>.json` (servicios y productos); `perfilSub` y el botón por
   servicio para toda categoría con `catalog_on`; el guardián `catalogoPorSubcategoria` deja de nombrar Auto y exige lo mismo para todas.
3. **CA-3 El tipo sale de la base.** Los 9 mapas por nombre se reemplazan por `subcategories.kind` (con `kind_override` del negocio delante, como hoy).
   El servidor lo lee en la misma consulta que ya trae la subcategoría (sin N+1) y lo pasa a las pantallas que hoy lo calculan en el cliente. Una
   prueba compara, para cada subcategoría viva, el tipo de la base con el que daba el mapa (iguales). El Super Admin: el tipo de cada subcategoría en
   Catálogo y el «tipo forzado» del negocio en la ficha 360 para las 9 categorías (hoy solo Noche), con motivo y auditoría.
4. **CA-4 Super Admin › Catálogo.** Por categoría: interruptor «Experiencia por subcategoría» (solo con al menos una familia y un perfil; con motivo),
   familias (agregar, renombrar, ordenar, apagar; nada se borra), tipos (lista) y el editor de perfiles y plantillas de hoy para cualquier categoría
   encendida, con plantillas de producto (unidad, por libra, talla). Permiso `cat/editar`, auditoría, motivo.
5. **CA-5 Alta, panel y página para cualquier categoría encendida.** «Publica tu negocio» toma los sugeridos de las plantillas (como Auto) y crea
   filas reales en `items` (servicios por el validador de su motor; productos `menu`/`shop` con su unidad), sin precio y sin venderse hasta que el
   dueño lo pone; «Sugeridos para tu negocio» del panel igual; la ficha y la lista usan el botón del perfil. Las categorías apagadas siguen como hoy
   (listas de `datos.ts`, JSON): nada cambia para ellas hasta que el bloque 3 cargue su lista y se encienda.
6. **CA-6 Pruebas y ayuda.** Una categoría de prueba encendida con su archivo (`pruebas/catalogo/prueba.json`: familias, tipos, 3 perfiles, servicios y
   productos) recorre las tres puntas; `cat-tipos-igual` (tipo de la base = mapa de hoy); ayuda ES/EN del admin («Experiencia por subcategoría»,
   «Familias y tipos», «Plantillas de producto»).

## Lista de comprobaciones (cada regla es una prueba)
| # | Regla | Dónde |
|---|---|---|
| 1 | Un perfil solo usa una familia encendida de su categoría; una plantilla solo formas de cobrar de su categoría | disparador + e2e admin + `alrevesCatalogoAbierto` |
| 2 | El tipo de cada subcategoría viva es el mismo que daba el mapa por nombre (antes de borrar los mapas) | `cat-tipos-igual` |
| 3 | Renombrar una subcategoría no cambia su tipo ni su flujo | e2e admin |
| 4 | Encender una categoría exige familias y perfiles; apagarla no borra nada y la página vuelve a lo de antes | e2e admin |
| 5 | El alta de una categoría encendida crea filas en `items` sin precio y sin venderse; las apagadas siguen igual | e2e alta + `altaConServicios` (ampliado) |
| 6 | Cada acción del catálogo pide `cat/editar`, motivo y deja auditoría; el equipo no actúa sobre su propio negocio | `catalogoPorSubcategoria`, `equipoNoActuaSobreSuNegocio` |
| 7 | Auto sigue igual (sus 10 familias, sus pruebas por familia en verde) | `auto-familias` |

## Piezas, orden y modelos
En serie CA-1 → CA-2 → (CA-3 ∥ CA-4) → CA-5 → CA-6 (CA-3 y CA-4 tocan archivos distintos). CA-1 y CA-2: Opus (migraciones, motor y guardián).
CA-3, CA-4 y CA-5: Sonnet sobre el patrón de Auto, con su prueba; CA-5 toca el alta (datos del negocio): Opus. Revisión de dos miradas (permisos y
datos; migraciones y carreras) en una ronda al final; el plan, antes de construir.

## Costo
1,5 a 2 días; ~12 % de los tokens de la semana.

## No entra (va al bloque 3 o 4)
Las listas de las 16 categorías (datos, las aprueba el fundador), los flujos compartidos (a domicilio, pedir a hasta 3, documentos antes de la cita,
despacho) y las preguntas nuevas al cliente fuera de las de hoy (`ask`): el vocabulario se abre cuando llegue su flujo.

## Cambios de la revisión del plan (21 dic; otro modelo, dos miradas: 8 bloqueaban, todos entran)
1. **Sin precio no se vende, en toda categoría encendida** (bloqueaba): `AUTO_CON_PRECIO`, `SERVICIOS_CONTADOS`, `perfil_fuerza` (0509), `acciones-servicios.ts`
   (`servicioGuardar`, `servicioVisible`), `acciones-oficios.ts` y `oficios.ts` pasan de «NEG-AUTO» a «subcategoría de una categoría con `catalog_on`»; el
   guardián `servicioSinPrecioOculto` se generaliza con un caso por motor.
2. **Productos sin precio** (bloqueaba): `PLATO_VIVO` y `PRODUCTO_MERCADO_VIVO` no miran `sell`; un disparador sobre `items` impide `status = 'live'` con
   precio 0 cuando `template_id` no es nulo (el servidor decide), y los predicados lo repiten.
3. **La vista `subcategorias_vivas`** (`select s.*`, 0020) no ve una columna nueva: la 0519 la rehace con la columna al final y una prueba lo comprueba.
4. **Desempate por negocio** (bloqueaba): con varias subcategorías, hoy unos mapas toman la primera del negocio y otros la primera del mapa; `subcategories.business_type`
   lleva un `rank` por categoría que reproduce el orden de hoy, y la prueba compara **por negocio** sobre las combinaciones reales, no solo por subcategoría.
   `LUGAR_SQL` (Comida, por id y `operation`) queda fuera: no es una subcategoría.
5. **El relleno cubre `off` y `merged`**, empareja por categoría y nombre, escribe explícito el valor por defecto de cada mapa y deja la lista de lo que no
   empareja en el repositorio para revisión; `business_type` nulo solo mientras la categoría no tiene tipos (disparador); sin tocar `updated_at`.
6. **Mover una subcategoría** a otra categoría se rechaza si tiene perfil, plantillas o servicios ligados; el disparador de `subcategories` corre también con
   `update of category_id`; «Agregar subcategoría» pide el tipo cuando la categoría los tiene.
7. **Orden único de bloqueos:** categoría → familias/tipos → subcategoría → perfil → plantilla. Encender bloquea la categoría (`for update`) y comprueba
   familias y perfiles dentro; perfil y plantilla leen `catalog_on` con `for share`; apagar una familia o un tipo en uso se rechaza (cuenta perfiles,
   subcategorías y tipos forzados); apagar una categoría con servicios vivos se permite, auditado con el conteo de negocios.
8. **Permiso propio** (bloqueaba): encender o apagar una categoría y cambiar el tipo de una subcategoría piden `cat/encender` (Admin), con antes y después,
   motivo y conteo de negocios en la auditoría. El tipo del negocio se calcula al leer (sin copiarlo a `businesses`).
9. Los tipos se siembran por migración (el admin renombra, ordena y apaga; no inventa claves: los checks de `kind_override` siguen valiendo); el tipo
   forzado del negocio se valida contra los de su categoría, avisa al dueño y entra en `equipoNoActuaSobreSuNegocio`.
10. Perfiles solo de producto: `kinds` admite vacío y `svc_kind` nulo cuando `module` no es `svc`; columnas nuevas `not valid` y luego `validate`.
11. `ask` y `biz_fields` por categoría: fuera de Auto, sin placa, VIN ni datos de taller hasta que llegue su flujo.
12. Nombres: `business_type` (tipo de negocio) frente a `kinds` (formas de cobrar); `catalog_business_types` con `status`.
13. La referencia del tipo de hoy (por subcategoría y por combinación de negocio) se congela en `pruebas/catalogo/tipos-referencia.json`, generada por el
    mismo script que escribe el relleno, y sobrevive al quitar los mapas.
14. La 0519 en una transacción: siembra las 10 familias de Auto, verifica con `do $$` que todo perfil tiene la suya, crea el disparador y al final suelta el
    check; `lock_timeout` de 5 s. Primero migración, después código.
15. El guardián detecta perfiles con familia apagada o inexistente; las claves de familia y tipo con check `^[a-z0-9_]{2,40}$`.
16. El alta lee `catalog_on` con `for share`, acepta solo plantillas de la base y encendidas, con el tope por subcategoría; `altaConServicios` con un caso
    por motor (`svc`, `menu`, `shop`): cero filas visibles y cero a la venta tras el alta.
17. La categoría de prueba la crea solo el montaje de las pruebas (nunca una migración); el generador numera fuera de las reservadas; `on conflict do
    nothing` no corrige lo ya cargado: anotado en el mapa.
18. CA-2 y CA-5 nombran `oficioGuardar` (`rubroDe(cat)!`), `oficios-publico.ts`, `visitas.ts` y `solicitudes.ts` (filtros `NEG-AUTO`/`NEG-HOGAR`), con una
    prueba de la categoría de prueba por cada uno.

**Costo revisado:** 2 a 2,5 días; ~15 % de los tokens de la semana.

## Antes de encender otra categoría (bloque 3; lo dejó anotado CA-2a)
- `tienePrecio` (lib/oficios.ts) trata como «sin precio» la visita gratis de Hogar, lo gratis de Iglesias y la forma `free`: decidir por categoría qué formas
  pueden valer $0 antes de encenderla (si no, su servicio gratis no saldría).
- Platos y productos de plantilla a $0 no salen en ninguna categoría (disparador de la 0519 y PLATO_VIVO / PRODUCTO_MERCADO_VIVO): hoy no hay ninguno.
- **Arreglos de la revisión (22 dic, 0524):** «sin precio no se vende» ya no mira `catalog_on` (vale para todo artículo con subcategoría o plantilla) y `tienePrecio`
  recibe la categoría (rango y tamaños, solo Auto). Platos y productos solo donde el panel los sabe editar: `apps/web/lib/modulos-editor.ts` (Comida, Mercados, Tiendas);
  los sugeridos de producto de las demás categorías esperan a que su panel tenga editor. Cambiar el tipo de negocios activos pide `cat:encender` en toda acción
  del Catálogo y los pone en la cola del barrido (`apps/web/lib/tipo-cambio.ts`).
- **CA-7 · El formato completo, antes de cargar contenido (22 dic; lo midió la sesión de Catálogo en `docs/diseno/plan/carga/no-cabe.md` de su rama).** No retrasa la
  subida de la base. Nada de contenido se carga ni se enciende sin esto:
  1. **Edad y alcohol (bloquea):** los sugeridos con marca «21+», «alcohol:*» o tabaco (Comida, Mercados, Tiendas) entrarían como un producto cualquiera. La
     plantilla lleva `age_min` y `alcohol_class` y la fila de `items` los hereda; hasta entonces esos sugeridos NO se cargan. Guardián: ninguno sin su marca.
  2. **Alérgenos (bloquea en Comida):** lácteos, nueces, mariscos y huevo se conservan en la plantilla y en el artículo; no se pierden en silencio.
  3. EBT, «solo en la tienda» y frío en Mercados (EBT cambia cómo se paga: revisión de dinero).
  4. Formas de cobrar: 83 servicios sin forma (73 de Transporte: precio fijo, por fecha, por unidad, grúa, pase por semana o por mes; 10 de Noche: sala por hora).
     Solo con el motor que las cobra; si no lo hay, el sugerido espera.
  5. Unidad de los platos: `acciones-menu.ts` guarda siempre «u»; «por libra» y «por persona» se pierden al editar y el cliente no lo ve (35 platos).
  6. Opciones que elige el cliente, secciones, sinónimos para Buscar, botones propios y lo que se le pide al cliente.
  7. **Sugerido apagado:** la base ya lo admite (`service_templates.status = 'off'`); falta que el generador lo lea del JSON. Lo pide la condición del fundador al aprobar
     las 9 listas que faltaban (22 dic, «Apruebo las 9», dicho en la sesión que organiza el trabajo): **lo que necesita abogado no se carga encendido**
     (`carga/necesita-abogado.md`). Guardián: lo de ese archivo entra apagado, y encenderlo en el Super Admin pide motivo.
  8. **«Gratis» explícito (decisión CZ):** el negocio marca el servicio como gratis y sale con esa palabra; $0 o vacío sin la marca sigue sin salir ni reservarse. Toca
     `CON_PRECIO_CATALOGO`, `catalogo_encendido()`, `perfil_fuerza`, `tienePrecio`, el editor del panel y la ficha. El guardián `servicioSinPrecioOculto` no se
     afloja: exige la marca (caso al revés: $0 sin marca, y marca puesta por el alta o por una plantilla sin que el negocio la elija).

### CA-7, partida en dos (22 dic, con los conteos de Catálogo: 1,539 de 7,157 sugeridos sin forma de cobro)
- **CA-7a · Marcas y reglas (va primero; sin esto no se carga nada):** edad y alcohol, alérgenos, EBT, «Gratis» explícito (CZ), sugerido apagado (lo de abogado), unidad de
  los platos, opciones y secciones; **licencia por estado** (hoy hay unas 15 claves `pa_…`) y **clase de impuesto del artículo** (ropa, comida preparada, comida para la
  casa, general…) con la tasa de la ciudad o el estado (DG): hoy `acciones-menu.ts:79` solo guarda 0 o 6, el editor lo ofrece así (`Menu.tsx:343`) y `Oficios.tsx:268`
  dice «6 % de PA». Un solo lugar calcula la tasa: `tasa_articulo(p_item bigint, p_city text) returns numeric` (en %, `stable`). Productos crea la mínima en la
  0540 si no existe; CA-7a la redefine con la misma firma. Lo ya cobrado guarda su tasa y no cambia. Dinero: revisión de dos miradas.
- **CA-7a, tres grupos (DH):** cada sugerido trae `permiso`, `abogado` o `normal`, el tipo de permiso y si la regla es federal o de un estado (lo clasifica Catálogo). El
  servidor lo resuelve con el permiso **verificado y vigente** del negocio en su estado, en la misma regla que decide qué se ve (`visible-publico.ts` y la base), no en la
  pantalla. Pruebas: sin permiso, vencido, de otro estado y estado sin regla = no sale ni se reserva ni se pide; al vencer, se oculta solo.
- **Contrato de formas de cobro (previo a CA-7b):** pasan de `catalogo-kinds.ts` y el check de la base a una tabla por categoría, para que cada carril agregue filas en su
  propia migración sin chocar; con su guardián. CA-7b la hace cada carril en su motor.
- **CA-7b · Formas de cobro que faltan:** Belleza (361), Bienes Raíces (283), Venta de Autos (219), Profesionales (180), Deporte (163), Niños (114), Doctores (76), Transporte
  (73), Cursos (60) y Noche (10). Solo donde un motor las cobra de verdad.
- **Se enciende por categoría**, cuando la suya esté completa; no se espera a las 16.
- **Lo que ya entrega Catálogo para CA-7a** (rama `claude/sweet-hamilton-691dvp`, c6b8dcd, `docs/diseno/plan/carga/`): 5,081 de 7,157 sugeridos listos para cargar; 487 en
  «abogado» (no se cargan), 292 en «permiso» y 30 «normal» con aviso; el resto espera su forma de cobro. Cada uno trae `control` (grupo, porqué, permiso, reglas por
  `ambito` US o `estado`). Faltan **31 clases de licencia** en `license_kinds` (`carga/tres-grupos.md`), y las que existen son casi todas `pa_*`: pasan a clase general + regla
  por estado. `fmc_oti` ya existe: no crear otra. Las claves internas que nombran PA no se muestran nunca. Los 48 productos de Belleza y los 8 de Doctores (NEG-SALUD-15, 16, 50 y 51) esperan su editor.
- **Lo escrito a mano y lo ya servido (por resolver en el plan de CA-7a):** quitar un sugerido no impide que el negocio escriba ese servicio. (1) Subcategoría entera en
  «abogado» o «permiso»: se cumple en el servidor en el alta, el panel, la ficha, Buscar y la reserva. (2) Servicio suelto escrito a mano: cola de revisión por
  palabras, como en vivienda justa; el plan dice su límite (una lista de palabras no lo caza todo) y así se le cuenta al fundador. (3) Lo que YA está servido y cae en
  «abogado» (renta de herramienta, financiamiento y compra a plazos, mesas con depósito, citas por video) NO se apaga por esta clasificación: se lista con lo que
  pasaría y lo decide el fundador.
- **Mapa de CA-7a (22 dic, lectura del código; se afina al planear):** (1) `license_kinds` es una clave por categoría y sin estado; `licenses` no tiene fecha de vencimiento
  (solo la de alcohol) ni estado (sale de la ciudad): DH pide clase general, regla por estado y vencimiento comparado en cada consulta, como `alcohol_licencia_vigente`.
  (2) `age_min` solo admite 0 o 21; las reservas de servicios no lo leen. (3) Impuesto: `cities.tax_rate`, `items.tax_pct` y `tax_rules` no se hablan; la tasa se toma de
  la fila al pedir. (4) Formas de cobro: la lista vive en el check de `items` (rehecho ya 7 veces), el de 0484, `catalogo-kinds.ts` y cada validador → **tabla por categoría
  con el motor que la cobra**; el servidor rechaza una forma sin motor (contrato previo a los carriles). (5) Fijos de PA que deciden o cobran: tasa 6, siembras de 600 bp
  para toda ciudad, salario mínimo 7.25, estado por defecto «PA» en legal, aseguradoras solo de PA → mandato «Reglas por estado». Los interruptores de
  renta con depósito, financiamiento, depósito de mesa y cita por video van en «Reglas por estado» (DI), no aquí.
