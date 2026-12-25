# Mapa · Catálogo por subcategoría

**¿Vienes a agregar una forma de cobro? Ve a la §8.**

Mapa del 20 dic (commit 458a61bf), al día con la 0519 (catálogo abierto, CA-1a, 21 dic). Si el código cambió, manda el código: actualiza este mapa en el mismo commit.

## 1. Tablas (base local, `pg_constraint`)
| Pieza | Nace en | Contenido hoy |
|---|---|---|
| `subcategory_profiles` | `0484_catalogo_por_subcategoria.sql:24` | PK `subcategory_id` (FK `subcategories`), `family`, `cta`, `kinds text[]`, `ask jsonb`, `biz_fields text[]`, `staff_label jsonb`, `updated_at/by`. 40 filas, todas `NEG-AUTO-*` |
| `service_templates` | `0484…:48` | `id`, `subcategory_id`, `key`, `sort`, `name`, `descr`, `svc_kind`, `duration_min`, `attrs`, `questions`, `coordina`, `status`, `updated_*`; único `(subcategory_id, key)`. 428 filas. Sin columna de precio |
| `items.subcategory_id`, `items.template_id` | `0484…:80-81` | Columnas nulas; FK `items_subcategory_fk` e `items_template_fk` (`not valid`, :84-87) |
| `categories.catalog_on` | `0519_catalogo_abierto_base.sql` §1 | boolean, por defecto false; true solo en `NEG-AUTO`. Experiencia por subcategoría encendida (el código todavía lee `CATEGORIAS_CON_EXPERIENCIA`: lo cambia CA-2) |
| `catalog_families` | `0519…` §2 | PK `(category_id, key)`, `key ~ '^[a-z0-9_]{2,40}$'`, `sort`, `name {es,en}` (check como `staff_label`), `status` on/off, `updated_at/by` (mapa de datos: equipo). 10 filas de `NEG-AUTO` (nombres de `FAMILIA_PUB`, orden de `AUTO_FAMILIAS`). Nada se borra (disparador) |
| `subcategory_merges.item_ids` | `0484…:95` | Fusionar/separar (`catalogo_fusionar`, `catalogo_separar`, :104-154) mueven `items.subcategory_id` |
| `businesses.subcategory_ids`, `businesses.category_attrs` (`->'esp'`) | previas | Las lee `lib/oficios.ts` (esp) y las consultas de categoría; 0486 solo agrega filtros y sinónimos de Auto |

Otras migraciones del motor (solo Auto): 0485 carga de contenido; 0486 `filter_options` y `synonyms` de NEG-AUTO; 0487 placa/VIN/respuestas (`user_vehicles`, `operations`, `service_requests`; tope `octet_length(customer_answers::text) <= 8000`); 0488 dirección del carro; 0494 modos `pq`/`pz` y lugar «al taller».

Checks vigentes (consulta `pg_get_constraintdef`):
| Columna | Valores permitidos | ¿Cerrado a Auto? |
|---|---|---|
| `family` | sin check desde la 0519: disparador `subcategory_profiles_familia` (insert / update of family, subcategory_id) exige una fila de `catalog_families` encendida de la categoría de la subcategoría; toma la familia `for share` y después la subcategoría `for share` | No (las familias son datos por categoría) |
| `cta` | reservar, cotizar, pedir, llamar, piezas | No (genéricos; «piezas» es de Auto) |
| `kinds` / `svc_kind` | **desde la 0525–0527, sin check:** filas de `charge_kinds` (§8): llave foránea en `items` y `service_templates`; disparador `charge_kinds_del_catalogo` en `service_templates` y `subcategory_profiles` (existe y `en_catalogo`; 23514). Hoy, 35 formas (fijo, desde, cotiza, diag, lav, goma, insp, grua, visita, hora, area, pres, emer, plan, cons, tele, walk, free, proc, pct, pack, unid, asiento, priv, caja, cover, lista, mesa, vip, evento, fecha, curso, mes, semana, clase); más renta, venta y auto, que solo entran en `items` (`en_catalogo = false`); `kinds` admite vacío (perfil solo de productos) y nunca un NULL; `svc_kind` nulo solo si `module` no es `svc` | No: ya incluye las de otros rubros |
| `service_templates.module` / `unit` / `shop_kind` (0519) | `module` svc, menu, shop (por defecto svc); `unit` los de `items.unit` (0022: u, lb, hora, dia, semana, mes, persona); `shop_kind` los de `items.shop_kind` (0064: peso, unid, plato, talla, plan, serv). Checks `service_templates_module_ok`, `_unit_ok`, `_shop_kind_ok`, `_kind_modulo` (`svc_kind` no nulo ⇔ `module = 'svc'`), `_producto` (unit y shop_kind nulos en svc; shop_kind solo en shop; peso ⇔ lb) | No |
| `ask` | solo claves veh, vin, fotos, ubic (req/opt/no), sintomas, seguro (booleanos) | Sí en las claves (vocabulario de vehículo) |
| `biz_fields` | ≤ 20, cada clave `^[a-z0-9_]{2,40}$` (la lista de claves vive en el servidor, ESP) | No en la base |
| `staff_label` | nulo u objeto `{es,en}`, es 2–40, en ≤ 40 | No |
| `attrs` | claves rng, sz, days, w, walk, per, cred, alt, free, mh, u, min, sur, fr, cls, sym, inc, no, x | No |
| `questions` | arreglo ≤ 3 de objetos con `es` | No |
| `status` | on, off | No |
Ningún check de estas tablas nombra `NEG-AUTO` (consulta `pg_get_constraintdef ilike '%NEG-AUTO%'`: 0 filas).

Disparadores de la 0519 (todos `check_violation`, 23514; prueba `pruebas/e2e/cat-abierto-base.cjs`):
| Disparador | Tabla y momento | Regla |
|---|---|---|
| `subcategory_profiles_familia` | `subcategory_profiles` before insert / update of family, subcategory_id | familia encendida de la categoría de la subcategoría |
| `catalog_families_en_uso` | `catalog_families` before update of status, key, category_id / delete | apagar (o cambiar clave o categoría de) una familia que nombra un perfil se rechaza; borrar, siempre |
| `subcategories_mover_ligada` | `subcategories` before update of category_id | no se mueve si tiene perfil, plantillas o `items.subcategory_id` (`acciones-catalogo.ts` `subMover` ya lo impedía solo para el perfil) |
| `items_plantilla_sin_precio` | `items` before insert / update of status, sell, price_cents, template_id, module, removed_at, `when template_id is not null and module in ('menu','shop')` | un plato o producto de plantilla sin quitar no puede quedar `status = 'live'` y `sell` con `price_cents <= 0` (se rechaza, no se corrige). No usa `status = 'hidden'` (eso es «lo ocultó To'Latino»). `PLATO_VIVO` y `PRODUCTO_MERCADO_VIVO` lo repiten (CA-2a: `not (template_id is not null and price_cents <= 0)`, en toda categoría) |
Orden de bloqueos (cambio 7 de la revisión): categoría → familia → subcategoría → perfil → plantilla.

**22 dic (0532–0534, CA-7a porción P, decisiones DG y DH): el control.**
- `license_rules (license_class, scope 'US'|estado, kind, status)`: qué licencia cumple una clase (`service_templates.license_need`). Hoy solo `licor` en PA; sin fila para el estado ni para 'US' = no se cumple. `license_kind_categories`: una licencia en varias categorías (la mantiene un disparador desde `license_kinds`). `licenses.expires_on`: la pone el equipo al verificar (`status = 'valid'` y `checked_at` nuevo en la misma escritura); cambiar el número la borra.
- `permiso_vigente(negocio, clase, momento default now(), estado default null) → boolean`: licencia del negocio (`member_id` nulo), `valid`, sin vencer en la fecha de su ciudad, del estado del negocio. `licor` lo decide `alcohol_licencia_vigente`.
- `articulo_permitido(negocio, plantilla, subcategoría, creado) → boolean` (0533): plantilla de permiso = `permiso_vigente`; de abogado = encendida; `subcategorias_controladas` (0570): permiso con su `license_need`, o abogado, que no lo cumple ninguna licencia (lo publicado antes de `control_at` sigue hasta `control_grace_until`, nulo = sin plazo); sin subcategoría en un negocio con todas las suyas en permiso, las de él.
- `CONTROL_OK(i)` (`lib/visible-publico.ts`) es el cortocircuito (`plantillas_con_control()`, `subcategorias_en_permiso()` y `negocio_en_permiso(negocio)`, en plpgsql para no cargar el plan de las listas) y va en las cinco definiciones de «lo que se ve» y en cada lector directo; `NOVEDAD_CONTROL_OK(p)` (`novedad_permitida(artículo)`), en las novedades ligadas a un artículo. Un lector nuevo de `items` sin él pone rojo `controlEnTodoLector`.
- Encender: el disparador `service_templates_encender` (permiso, solo con regla para su clase; abogado, solo una persona del equipo). `plantillaControl` cambia el control con `cat:encender`, motivo y auditoría.
- **C-0a (0570) · El control de una subcategoría entera** vive solo en `subcategory_controls` (`control` permiso|abogado, `license_need`, `reason` ES/EN, `control_at` que pone la base, `control_grace_until`); sin fila = normal. Las columnas de `subcategory_profiles` (0533) quedaron sin leer ni escribir. Se decide con la vista `subcategorias_controladas` (categoría encendida); `subcategorias_piden_permiso` es su parte de permiso, y `subcategorias_en_permiso()`, `negocio_en_permiso` y `negocios_en_permiso()` son las que tienen CUALQUIER control. Última definición en la 0570: `articulo_permitido`, `control_empieza`, `subcategorias_en_permiso`, `subcategory_merges_control`, `subcategory_profiles_control` y `subcategory_controls_fecha`.
- Abogado: nadie la agrega (`SIN_ABOGADO` y `sinAbogado`, `lib/catalogo-sub.ts`: Publica, alta, sugeridos del panel, `oficioGuardar`, especialidades del equipo). `subControl` (`app/admin/acciones-permisos.ts`) es la única que lo pone o lo quita. Lo ya pedido sigue su curso: al proponer otra hora, salida o grupo, el artículo de ESA operación se lee con `(CONTROL_OK or DE_LA_OPERACION)` (`lib/visible-publico.ts`; citas con `ESTA_EN_LA_CITA`, Noche, inscripciones, visitas de inmuebles y autos, y `salidasDe` para Viajes); Fiestas y los viajes privados no lo releen. Prueba: `control-subcategoria`.
- `items_origen_fijo` (0534): plantilla y subcategoría de un artículo no se quitan ni se cambian una vez puestas; solo `catalogo_fusionar` y `catalogo_separar`.
- Pruebas: `control-permisos-base` (servidor, lector por lector) y `control-permisos` (pantalla).

**22 dic (0531, decisión CZ):** segunda excepción a «sin precio no se vende»: `items.is_free`, la marca «Gratis» que pone el dueño (hoy solo Hogar, visita y presupuesto: `puedeGratis` en `oficios-texto.ts`). La escribe solo `oficioGuardar`; un precio la apaga (disparador `items_gratis_sin_precio`); `depositoDe` da 0. La leen `CON_PRECIO_CATALOGO`, `perfil_fuerza` y `tienePrecio` (6.º parámetro). La porción P la extiende.

**22 dic (0524), manda sobre el párrafo que sigue:** `CON_PRECIO_CATALOGO` y `perfil_fuerza` ya no llaman a `catalogo_encendido`: la regla es price_cents > 0 (o diagnóstico con `alt`) en todo servicio con `subcategory_id` o `template_id`. `SERVICIOS_CONTADOS` y `perfil_fuerza` cuentan filas si el negocio tiene alguna del catálogo, o si su categoría tiene `catalog_families`. `tienePrecio(cat, …)`. Módulos de producto: `lib/modulos-editor.ts`. Tipo de negocios: `lib/tipo-cambio.ts` y `subcategories.business_type_prev`.

**Sin precio no se vende (CA-2a, `0521_precio_en_toda_categoria.sql`):** `catalogo_encendido(sub, tpl)` (sql, stable) dice si la categoría de la subcategoría de un artículo (o la de su plantilla) tiene `catalog_on`; lee la tabla `subcategories` (no la vista) por llave primaria. La usan `CON_PRECIO_CATALOGO` (antes `AUTO_CON_PRECIO`, `lib/visible-publico.ts`; dentro de `SERVICIO_VIVO` y de `visitas.ts` servicio()), `SERVICIOS_CONTADOS` y `perfil_fuerza` (por `catalog_on` de la categoría del negocio), `servicioGuardar`/`servicioVisible` (`acciones-servicios.ts`), `oficioGuardar` (`acciones-oficios.ts`) y `oficiosPanel` («Pon el precio»). Guardián `servicioSinPrecioOculto`; prueba `pruebas/e2e/cat-abierto-precio.cjs`. Ojo al encender otra categoría: `tienePrecio` (`lib/oficios.ts`) trata como «sin precio» las formas que hoy valen $0 a propósito (visita gratis de Hogar, `free`, gratis de Iglesias).

**Cargas con `on conflict do nothing`** (la siembra de familias de la 0519 y las del generador, 0485/0502): solo insertan lo que falta; **no corrigen lo ya cargado** (un nombre, un orden o un estado distinto en la base se queda). Para corregir, una migración con `update` explícito.

## 2. Fuente y guardián
- Fuente: `packages/db/catalogo/<categoría>.json` (hoy solo `auto.json`). Forma: `{categoria:"NEG-X", version, familias?:[{key, es, en}], subcategorias:[{id, nombre, familia, cta, kinds[], ask{}, biz_fields[], equipo{es,en}, servicios:[{key, es, en, desc{es,en}, kind, dur, attrs{}, preguntas[{es,en}], coordina?} | {key, es, en, desc, module:"menu"|"shop", unit, shop_kind?}]}]}`.
- Generador (CA-2b): `scripts/catalogo/generar.mjs [nombre] [--revisar]` o `--fuente <ruta.json> --sql` (solo SQL a la salida, sin migración: lo usan las pruebas). Lo que acepta cada categoría: las formas, cargando `lib/cobro/*.ts` (`scripts/catalogo/cobro.mjs`, sin regex); lo demás, de `lib/catalogo-kinds.ts` (`askDe`, `bizDe`, `kindsMinDe`); módulos y subcategorías, de `packages/db/seeds/catalogo.sql`; familias válidas = las del JSON + las ya cargadas por migraciones (Auto: 0519). Numera con `siguienteMigracion` de `scripts/estado.mjs` (salta las reservadas). `auto.json` genera la 0502 al byte (comprobado por `cat-abierto-motor`).
- **`on conflict do nothing` no corrige lo ya cargado** (familias, perfiles, plantillas): un nombre o una regla cambiados en el JSON no llegan a una base que ya tiene la fila; la corrección va en una migración aparte, escrita a mano, con su vuelta atrás.
- Guardián `catalogoPorSubcategoria` (`guardianes/run.mjs:3109`; CA-2b: no nombra categorías; `abrir()` lee `catalog_on` y las familias `for share` en el orden categoría → familias → subcategoría; perfil/agregar/editar no siguen con la experiencia apagada; `validarPerfil` contra familias, kinds, ask y biz de la categoría; `validarPlantilla` contra módulos; lo común sin nada de Auto; `CATEGORIAS_CON_EXPERIENCIA` prohibida) fija además: sin precio en la plantilla; `status` on/off sin borrar; `hacer()` exige permiso `cat/editar` y transacción; cada acción de `acciones-catalogo-sub.ts` audita y pide motivo; `validarPerfil(KINDS[rubro]…)` y `validarPlantilla(p.kinds…)` en el servidor; `acciones-oficios.ts` liga solo a subcategorías del negocio, formas de cobrar del perfil, plantilla encendida y precio; `CATEGORIAS_CON_EXPERIENCIA` presente en `perfilGuardar` y `plantillaAgregar`; `server-only` en `catalogo-sub.ts`; y corre `generar.mjs <rubro> --revisar` por cada JSON de `packages/db/catalogo/`.
- Guardián hermano `reservaPorServicio` (`run.mjs:3152`): ask/preguntas/placa/VIN de la reserva.
- **Del problema al oficio (Hogar, 0754):** `packages/taxonomy/problemas-hogar.json` → `scripts/catalogo/generar-problemas.mjs <NNNN>` (`--revisar`) → `search_problem_words` y `search_problems`; las lee `apps/web/lib/buscar-problema.ts` (Buscar y sus sugerencias). Prueba `hogar-buscar-problema`.

## 3. Servidor
`apps/web/lib/catalogo-sub.ts` (150 líneas, `server-only`):
| Export | Qué hace |
|---|---|
| `CTAS`, `Familia = string`, `FamiliaCat` | CA-2b: sin lista fija de familias |
| `familiasDe(cat, soloEncendidas)` | familias de `catalog_families` en su orden, una consulta (llave primaria) |
| `Familia, Cta, Pide, Ask, Perfil, Plantilla` | tipos |
| `perfilesDe(subIds)`:28 | perfiles por subcategoría, una consulta |
| `plantillasDe(subIds, soloEncendidas)`:38 | plantillas, una consulta |
| `validarPerfil(r, p)` | CA-2b: `r = reglasDe(cat) + familias encendidas`; familia, cta, kinds (mín. 1 solo en Auto), ask (claves fuera de su categoría solo si «no se pide», y no se guardan), biz, equipo |
| `wPlantilla(ubic, w)`:85 | coherencia lugar/`ask.ubic`; textos «a donde está el carro» (Auto) |
| `validarPlantilla({kinds, modulos}, p)` | CA-2b: servicio (`k` del perfil) o producto `menu`/`shop` (unit, shop_kind; sin k, dur, attrs ni preguntas); `UNIDADES`, `SHOP_KINDS` |
| `askServicio(negocio, svc)`:124 | `{ask, preguntas}` leídos de `items`→`subcategory_profiles`/`service_templates`; null sin perfil |
| `pidePlacaVin`:120, `respuestasDe`:139, `RESPUESTAS_MAX_BYTES`:123, `vehiculoTexto`:7 | reserva: placa/VIN, respuestas (≤ 3, sin teléfonos), texto de vehículo (**Auto**) |

CA-2b: `apps/web/lib/catalogo-kinds.ts` (`server-only`): `KINDS_CAT` (sale de `lib/cobro/indice.ts`, 22 dic; §8), `kindsDe`, `askDe` (fuera de Auto: fotos, ubic), `bizDe` (fuera de Auto: ninguno), `kindsMinDe`, `reglasDe`, `modulosDe(cat, main_module, allowed_modules)`.
CA-2b: lo de la tabla de abajo marcado como vehículo (MARCAS, TIPOS_VEH, vehiculoTexto, ESP…, FAMILIA_PUB, VEH_COMPAT, ESP_FILTRO, VEH_FILTRO, PQ_ETIQ) vive ahora en `apps/web/lib/catalogo-auto-comun.ts` (mismos nombres); `CATEGORIAS_CON_EXPERIENCIA` ya no existe (`categories.catalog_on`). En `catalogo-sub-comun.ts` quedan KIND_ETIQ, DONDE_ETIQ, CTA_ETIQ, ASK_ETIQ (rótulos de todas las claves de 0484) y ctaPatrocinado.

`apps/web/lib/catalogo-sub-comun.ts` (antes de CA-2b, 105 líneas, cliente y servidor):
| Export | Línea | ¿Fijo de Auto? |
|---|---|---|
| `CATEGORIAS_CON_EXPERIENCIA` | 8 | `["NEG-AUTO"]` |
| `KIND_ETIQ`, `kindEtiqueta` | 11,16 | 14 formas con rótulo (no las 35 del check) |
| `DONDE_ETIQ` | 19 | genérico (w) |
| `MARCAS`, `MARCAS_TALLER` | 25,29 | marcas de vehículo |
| `vehiculoTexto` | 32 | vehículo |
| `TIPOS_VEH`, `TIPOS_VEH_IDS` | 36-38 | vehículo |
| `ESP`, `ESP_PUB`, `espPublica`, `ESP_GUARDA`, `espEtiqueta`, `TIPO_ETIQ` | 43-67 | 13 claves de `biz_fields`: todas de taller/vehículo |
| `FAMILIA_PUB`, `familiaPub` | 71-76 | 10 familias de Auto |
| `CTA_ETIQ`, `ctaEtiqueta` | 78 | «piezas» es de Auto |
| `VEH_COMPAT`, `ESP_FILTRO`, `VEH_FILTRO` | 86-90 | vehículo / filtros de NEG-AUTO |
| `ASK_ETIQ` | 93 | veh, vin, fotos, ubic, sintomas, seguro |
| `ctaPatrocinado` | 100 | regla de botón del patrocinado |

Importan `catalogo-sub` o `-comun` (25 archivos): `lib/{admin-catalogo,admin-cotizaciones,categoria-vista,categoria,citas-panel,citas,oficios-publico,oficios,solicitudes,visitas}.ts`; `app/admin/{CatalogoSub.tsx,acciones-catalogo-sub.ts}`; `app/panel/{Oficios.tsx,acciones-oficios.ts}`; `app/(app)/c/[slug]/CategoriaVista.tsx`; `app/(app)/n/[id]/{Oficios.tsx, pieza/{Pieza,page}, preestimado/{PreEstimado,page}, presupuestos/{PresupuestosAuto,page}, visita/{Visita,page}}`.
Lectores de `askServicio`: `lib/solicitudes.ts:114,777,887`, `lib/visitas.ts:128`, las 4 `page.tsx` de `n/[id]`. Lectores de `perfilesDe`/`plantillasDe`: `lib/oficios.ts:82-84`, `lib/admin-catalogo.ts:220`, `acciones-catalogo-sub.ts:62,92,127,164`, `acciones-oficios.ts:79,84,122,152`.

## 4. Las tres puntas
**(a) Super Admin › Catálogo** (`app/admin/Catalogo.tsx:16` importa `SubFicha`; `app/admin/CatalogoSub.tsx:51`): rótulos `FAM`:29, `CTA`:30, `KIND`:31, `PIDE`:32; `conExp`:62 = `CATEGORIAS_CON_EXPERIENCIA.includes(cat)`. Datos: `lib/admin-catalogo.ts:215-225` (`kinds = KINDS[rubroDe(cat)]`, `[]` si no es auto/hogar). Acciones `app/admin/acciones-catalogo-sub.ts`: `perfilGuardar`:49 (familia, botón, formas, ask, datos del negocio, equipo), `plantillaAgregar`:82, `plantillaEditar`:114, `plantillaEstado`:149, `plantillaMover`:177; todas con motivo, auditoría y permiso.
**(b) Panel del negocio**: datos `oficiosPanel` (`lib/oficios.ts:53`; perfiles y sugeridas :82-84). «Sugeridos para tu negocio» = `app/panel/Oficios.tsx:102` (crea el servicio con `oficioGuardar`, `acciones-oficios.ts:43`; valida subcategoría propia y kind del perfil :79-84). «Datos de tu especialidad» = `Oficios.tsx:278` → `especialidadGuardar` (`acciones-oficios.ts:146`; valida contra `ESP`, `MARCAS_TALLER`, `TIPOS_VEH_IDS`; escribe `category_attrs.esp` y recalcula filtros, `oficios.ts:170-195`). Otras: `herramientaGuardar`:117, `citasOficioGuardar`:180.
**(c) Página pública**: ficha `app/(app)/n/[id]/Oficios.tsx`: `accionDe`:85 (cta del perfil → reservar/cotizar/piezas/llamar), `ctaEtiqueta`:109-111; `lib/oficios-publico.ts:62-64` trae `sp.cta` y `sp.ask` por servicio. Lista de categoría: `lib/categoria.ts:215` arma `perfilSub {cta, familia, cita}` (solo si `cat = 'NEG-AUTO'`); `CategoriaVista.tsx:76` usa `ctaPatrocinado`; `lib/categoria-vista.ts:175-183` fila «Qué necesitas» con `AUTO_FAMILIAS` y `familiaPub`. Pantallas que leen `ask`: `visita/Visita.tsx:59-110`, `pieza/Pieza.tsx:39`, `preestimado/PreEstimado.tsx:41-134`, `presupuestos/PresupuestosAuto.tsx`; servidor `visitas.ts:128`, `solicitudes.ts:114,777,887`.

## 5. «Tipo de negocio» deducido hoy fuera de los perfiles (apps/web/lib)
| Mapa | Archivo:línea | Clave | Tipos |
|---|---|---|---|
| `proKind` + `PK` | salud-pro-comun.ts:8,11 | rango del id `NEG-PRO-NN` | 6 (9 rangos) |
| `KS` | noche.ts:16 | nombre ES de la subcategoría | 14 (23 pares) |
| `KS_INM` | inmuebles-comun.ts:14 | nombre | 8 (45 pares) |
| `KS_FE` | fe-comun.ts:11 | nombre | 9 (43 pares) |
| `KS_EDU` | inscripciones-publico.ts:27 | nombre | 3 (12 pares) |
| `KS` | transporte.ts:14 | nombre | 12 (29 pares) |
| `KS_AUTOS` | autos-comun.ts:14 | nombre | 15 (39 pares) |
| `KS_DEP`, `kindDepDe` | deporte-comun.ts:8,17 | nombre (+ override) | 11 (46 pares) |
| `KS_NINOS`, `KINDS_NINOS`, `kindNinosDe` | ninos-comun.ts:8,14,16 | nombre (+ override) | 10 (26 pares) |
| `LUGAR_SQL` | categoria.ts:95 | ids `NEG-FOOD-01/06/07/42/49`, `operation` | 5 (truck, casa, cafe, panaderia, restaurante) |
Otros comparados por texto: `fe-comun.ts:59`, `fe-publico.ts:66,135`, `fe.ts:40`, `inmuebles-comun.ts:81`, `autos.ts:395`. `merc-publico.ts` no deduce tipo por subcategoría (usa `items.shop_kind`).

## 6. Pruebas y guardianes
- Guardianes: `catalogoPorSubcategoria` (run.mjs:3109), `reservaPorServicio` (:3152); «al revés» `pruebas/alreves/alrevesCatalogoSub.cjs` (reparto-alreves.json: parte 2) y `alrevesReservaServicio.cjs`.
- e2e (`pruebas/e2e/`): `adm-auto-cat`, `of-auto-sug`, `cat-auto-fam`, `vi-auto-ask`, `vi-auto-pantalla`, `c2a-admin`, `c2a-panel`, `c2a-pieza`, `c2a-cotizar`, `c2a-cliente-pieza`, `c2a-cliente-cot` (todos `.cjs`).

## 7. Sitios cerrados a Auto dentro del motor
**CA-2b (21 dic):** abiertos 1, 3, 5, 7, 9 y 10 (lo común sin Auto; `acciones-catalogo-sub.ts` con `abrir()` y `catalog_on`; `admin-catalogo.ts` `kinds = kindsDe(cat)`, `catalogOn`, `familias`, `askOk`, `bizOk`; `categoria.ts` `perfilSub` y `CategoriaVista.tsx` para toda categoría con `catalog_on`; `categoria-vista.ts` fila «Qué necesitas» desde `catalog_families` para toda categoría encendida —íconos `ac-*` solo Auto—). **Quedan cerrados a propósito** (motor de oficios, solo Auto y Hogar; abrirlos abriría esos flujos a otras categorías): 2 (`oficios.ts`), 4 (`acciones-oficios.ts`: su `hacer()` rechaza otras categorías y `oficioGuardar` ya no usa `rubroDe(cat)!`), 6 (`oficios-publico.ts`, `visitas.ts`, `solicitudes.ts`, con comentario) y 8. Prueba: `pruebas/e2e/cat-abierto-motor.cjs` (categoría de prueba NEG-SALUD encendida en la transacción con `pruebas/catalogo/prueba.json`).

1. `lib/catalogo-sub-comun.ts:8` `CATEGORIAS_CON_EXPERIENCIA = ["NEG-AUTO"]` (lo leen `acciones-catalogo-sub.ts:57,91` y `CatalogoSub.tsx:62`).
2. `lib/oficios.ts:13-16` `Rubro = "auto"|"hogar"` y `KINDS` (auto 8, hogar 7); `:45` `rubroDe`; `:110`, `:122`, `:130` ramas `rubro === "auto"`.
3. `lib/admin-catalogo.ts:220,225` (`kinds` vacío fuera de auto/hogar); `acciones-catalogo-sub.ts:60` `KINDS[rubro]`.
4. `app/panel/acciones-oficios.ts:83` (`cat === "NEG-AUTO"`, w por perfil), `:119` (`auto`), `:185` (`K` de citas de Auto).
5. `lib/categoria.ts:213,215` (`perfilSub` solo `NEG-AUTO`); `CategoriaVista.tsx:76`; `categoria-vista.ts:175-187` (`AUTO_FAMILIAS`, `catorce("NEG-AUTO"…)`).
6. `lib/oficios-publico.ts:56,58` (`category_id in ('NEG-AUTO','NEG-HOGAR')`, rubro auto/hogar); `lib/visitas.ts:57,61`; `lib/solicitudes.ts:111,562,600,610,796,905`.
7. `catalogo-sub-comun.ts`: `FAMILIA_PUB`:71, `CTA_ETIQ`:78, `ESP`:43, `MARCAS`:25, `TIPOS_VEH`:36, `VEH_COMPAT`/`ESP_FILTRO`/`VEH_FILTRO`:86-90, `ASK_ETIQ`:93; `catalogo-sub.ts:13` `FAMILIAS`.
8. Base: claves de `ask` (0484:34). (El check `family` de 0484:26 salió en la 0519: ahora son filas de `catalog_families`.)
9. Fuente: `scripts/catalogo/generar.mjs:23` (rubro por defecto `auto`) y `:32-34` (lee `KINDS.<rubro>`); solo existe `packages/db/catalogo/auto.json`.
10. Guardián `run.mjs:3110` (rutas fijas, `KINDS[rubro]`, `CATEGORIAS_CON_EXPERIENCIA`).

## 8. Cómo agrega un carril una forma de cobro (contrato del 22 dic, 0525–0527)
Una forma (`svc_kind`) se declara en UN sitio: `apps/web/lib/cobro/<categoría>.ts` (auto, hogar, bell, salud, pro, fiesta, trans, noche, edu, ninos, deporte, fe, dealer, inmueble), con
`kinds` (las claves), `motor` (`ruta#función` del validador que la guarda) y `etiquetas` (el nombre ES/EN de las que TRAE; una que ya nombra otro archivo no se repite). De ahí leen
`catalogo-kinds.ts`, las constantes de los validadores (`KINDS`, `KINDS_SP`, `KINDS_FIESTA`, `KINDS_TRANS`, `KINDS_NOCHE`, `KINDS_INSC_RUB`, `KINDS_FE`), `KIND_ETIQ` y el generador. En la
base, la lista es la tabla `charge_kinds` (solo por migraciones; una clave no se borra ni cambia).

Los pasos, en orden:
1. **Base:** en una migración del rango del carril, con número MENOR que la de su contenido (si no, la llave rechaza las plantillas):
   `insert into charge_kinds (key, name) values ('silla', '{"es": "Por silla", "en": "Per chair"}') on conflict (key) do nothing;` Nunca se rehace un check. La clave: `^[a-z][a-z0-9_]{1,19}$`.
   Si dos carriles quieren la misma clave con otro sentido, usan claves distintas: el nombre es uno para toda la app.
2. **Declararla:** `lib/cobro/<categoría>.ts`: la clave en `kinds` y su nombre en `etiquetas` (el mismo del insert). Belleza, Venta de Autos y Bienes Raíces: además su `motor` (firma
   `(k, cents, a)` y resultado `{ ok, k, a, cents }`, y el guardián lo prueba sin tocarlo). Renta, venta y auto existen con `en_catalogo = false`: para ofrecerlas, `update charge_kinds set en_catalogo = true where key = '…';`.
3. **Su regla de precio** en el validador del motor (`limpiarSP`, `limpiarFiesta`…). Ojo: `limpiarSP` y `limpiarInsc` aceptan con reglas genéricas cualquier clave de su lista.
4. **Su muestra** en `pruebas/cobro/<categoría>.json`: `va` (una que se guarda), `cero` (qué pasa a $0: `no`, `si`, `siempre` o `aparte`; salvo `no`, con `por`), `mal` (las que se rechazan) y,
   si el motor recibe otra palabra o guarda otro precio, `entrada` y `da`.
5. **Panel y alta:** el editor (`app/panel/Servicios.tsx` u `Oficios.tsx`; `acciones-servicios.ts`), sus `attrs` (tipo `AttrsSP`/`Attrs`; lo que el validador exige y un sugerido tiene que traer, en `pide` de `lib/cobro/<categoría>.ts`: ver «Los datos de una plantilla») y
   `lib/onb/alta-catalogo.ts` (`verMotor`, `formaCobrable`: solo si el motor es nuevo). Educación, Niños y Deporte: además su nombre y su «por» en `FORMA` de `lib/inscripciones-comun.ts` («Por día» / «al día»;
   de ahí la dicen el editor, la herramienta y la tarjeta; sin él los tipos no pasan). Declararla no la pone en el panel.
6. **Que se vea, se pida y no salga a $0:** los sitios de su categoría que repiten la lista entera (tabla de abajo; el guardián se pone rojo en cada uno hasta que la dicen), `CON_PRECIO_CATALOGO`, `tienePrecio` (`lib/oficios.ts`), la ficha, `KIND_L` de `app/admin/N360.tsx` (solo si el Super Admin la dice distinto: el nombre ya sale de `etiquetas`), y `items_price_cents_check` si pasa de $100,000.
7. **Prueba** de la forma de punta a punta en su carril. Guardianes: `formaConMotor` (pasos 1 a 4; al revés `alrevesFormaConMotor`, que no depende de qué formas hay) y `catalogoPorSubcategoria`; base y cargador, `cobro-contrato`.

**Los sitios que repiten la lista ENTERA, atados a su categoría** (`=trans` en `LEGITIMAS`): al sumar una forma en `lib/cobro`, `formaConMotor` falla en cada uno hasta que la dice.
| Categoría | Sitios |
|---|---|
| Educación, Niños, Deporte | `CURSO_INSC` (`lib/visible-publico.ts`: la ficha y Buscar), `FORMA` (`lib/inscripciones-comun.ts`), `KE` (`app/panel/Servicios.tsx`: basta en el bloque de tu rubro). `lib/edu.ts` (Grupos y cupos) y `lib/inscripciones.ts` (inscribirse) NO se tocan: leen `KINDS_INSC` |
| Transporte | `servicio()` de `lib/viajes.ts` **y antes su cuenta en `calcularViaje`** (una forma que no conoce la cobra como vehículo completo; por eso esa lista sigue escrita: una nueva no se reserva hasta decirla), `KT`, `Transacciones.tsx` |
| Noche · Fiestas | `SERVICIO_NOCHE` (`lib/visible-publico.ts`) y `KN` · `KF` |
| Doctores · Profesionales | `KL` y `meta` de `n/[id]/Salud.tsx` · `KL` y `meta` de `n/[id]/Pro.tsx` |
| Auto y Hogar | `formas` (`app/panel/Oficios.tsx`) (la de Iglesias, `formas` de `lib/cobro/fe.ts`, la leen el alta y el generador) |

Y tres subconjuntos que el guardián no ata y hay que mirar: `inscripciones.ts` (`'curso', 'clase', 'hora'`: las que el barrido da por terminadas solas), `resenas.ts` (`'mes', 'semana'`: las que siguen cada mes) y
`transporte.ts` (`asiento, priv, cotiza`: lo que cuenta como «viaje» en Buscar).

**Una lista escrita a mano en otro sitio es un fallo, se llame como se llame** (regla 5: arreglos, claves de un objeto con cualquier valor, tipos, interfaces, `enum`, `switch`, `in (…)` de SQL, textos y expresiones
regulares de todo `apps/web` y `scripts/catalogo`). No ve: una cadena de `k === "a" || k === "b"`, ni un objeto de solo dos formas con valores leídos al correr (`{ dia: x.d, hora: x.h }` son datos). Lo que sí se queda
donde está va en `LEGITIMAS` de `guardianes/fragmentos/forma-con-motor.mjs` con su motivo, con la categoría si es su lista entera (`=trans`) y con cuántas veces aparece si es más de una (` x2`). Una clave que ya es palabra de otra cosa («dia», «persona») puede señalar una lista ajena: se anota ahí, en «no son formas de cobro», con `=` a secas.

**Lo que el contrato NO separa: cuatro archivos que tocan los dos carriles, cada uno SOLO en su función.** No se reordena ni se «limpia» lo de al lado; lo común (`AttrsSP`, imports) se agrega al final de lo suyo, sin rehacerlo.
- `lib/servicios.ts`: el validador de tu motor (`limpiarSP` Doctores y Profesionales, `limpiarFiesta`, `limpiarTrans`, `limpiarNoche`, `limpiarInsc` Educación, Niños y Deporte, `limpiarFe`; Belleza, uno nuevo) y tus claves de `AttrsSP`.
- `app/panel/Servicios.tsx`: dentro de `servicioDetalle`, el bloque de tu rubro (`KF` Fiestas, `KT` Transporte, `KN` Noche, `KE` Educación, Niños y Deporte, `KL` Doctores y Profesionales); en la lista, `filaNoche` y `filaFe`.
- `app/panel/acciones-servicios.ts`: en `servicioGuardar`, solo la rama de tu rubro (la línea que llama a tu validador y lo suyo de abajo).
- `lib/visible-publico.ts`: el filtro de tu categoría (`SERVICIO_BELLEZA`, `CURSO_INSC`, `SERVICIO_NOCHE`). `SERVICIO_VIVO` y `CON_PRECIO_CATALOGO` son de todos: no se tocan sin avisar.
En serie y con dueño: `onb/alta-catalogo.ts` y `guardianes/run.mjs`. Cada carril, su rango de migraciones.

**Los dos checks que NO se rehacen sin avisar a quien orquesta:** `items_price_cents_check` (vigente: 0093) y `service_templates_attrs_check` (vigente: 0535). Un check se rehace entero: el último que lo rehace borra lo
que el otro carril agregó, y ninguna prueba del primero lo ve si no corren juntos. Los cambia UNA sola migración, con lo de los dos carriles, partiendo de la definición vigente en la base (`pg_get_constraintdef`), no de la del archivo.

**Los datos de una plantilla (`service_templates.attrs`, 0535).** UNA lista: `CLAVES_ATTRS` de `apps/web/lib/attrs-plantilla.ts`, con la regla de cada clave (`malAttrs`). De ahí leen el tipo (`AttrsPlantilla`), el
Super Admin (`validarPlantilla`), el alta y el generador; la base la repite en dos checks: `service_templates_attrs_check` (las claves) y `service_templates_attrs_valores` (los valores). Si se separan caen
`catalogoPorSubcategoria` y `plantilla-datos`.
- **Sumar una clave:** en `attrs-plantilla.ts` (tipo, lista, regla) y en una migración con la forma de la 0535: `nuevas text[] := array['…'];`, que PARTE de `pg_get_constraintdef` y no pierde lo de otro carril; el valor, en un check propio.
- **Lo que exige cada motor** está en `pide` de `lib/cobro/<categoría>.ts` (`formaConMotor` lo compara con el validador real quitándole a la muestra un dato cada vez). Sin eso el generador rechaza la lista y el alta y el panel no lo sugieren:

| Categoría | Forma: datos que tiene que traer |
|---|---|
| Educación · Niños y Deporte | curso: `sem horas dep plan_n` · curso: `sem dep` (Deporte: además `team`, por equipo o por jugador; si falta, el motor guarda «por jugador») |
| Noche | mesa y VIP: `pax dep` · lista: `until` (minutos desde las 12 PM, en horas enteras: 660 = 11 PM) |
| Transporte | asiento: `sal` (horas 0–23) `pax to` · vehículo completo: `pax` |
| Fiestas | por unidad: `u` {es, en} de 2 a 20 letras |
| Iglesias | toda plantilla: su forma (`fuera.forma`: gratis, don, tot; «curso» la pone el generador) → `service_templates.form`; curso: además `sem` |

- `dep` y `plan_n` van en **0**: el depósito, la matrícula y los pagos son dinero y un sugerido no lo trae; el motor los pide escritos. El negocio los pone con su precio.
- `u` tiene dos formas y la manda `svc_kind`: por unidad (Fiestas), un texto {es, en}; en las demás, la clave de Hogar (`pie2`, `cuarto`, `salida`). `Attrs`, el tipo de Auto y Hogar, no cambió.
- **Iglesias:** gratis y donativo se guardan las dos como «clase», así que sin forma no se adivina: no se sugiere. Las cuatro se crean a $0, sin vender y sin marcar «Gratis»: salen cuando el negocio pone el donativo o el precio, o la marca.
- El editor del Super Admin conserva estos datos al editar, pero todavía no los pide: un sugerido nuevo de estas formas entra por la lista (LAUNCH-CHECKLIST).
**Agregar una marca (`service_templates.marks`, 0535).** La lista es la tabla `catalog_marks` (como `charge_kinds`): ya no hay un check que rehacer, y dos carriles no se pisan.
1. En la migración del carril: `insert into catalog_marks (key, name) values ('clave', '{"es":"…","en":"…"}') on conflict (key) do nothing;` (nombres de 2 a 40; la app no la escribe y una clave no se borra).
2. La misma clave y el mismo nombre en `apps/web/lib/marcas/<categoría>.ts` (`nombres`), o en `comunes.ts` si varias la usan con el MISMO significado. De ahí sale `MARCA_ETIQ`. Las ata `marcasDelCatalogo`.
3. Si la lista usa una palabra que en otra categoría quiere decir otra cosa (`privado`, `entrega`, `menores`, `certificado`), la marca lleva otra clave y la palabra va en `palabras`: la lista no se toca.
- **Una marca informa; no obliga.** Lo que la app tiene que hacer cumplir no es una marca (`lib/marcas/reglas.ts`): alcohol, tabaco, EBT y «solo en la tienda» van en `fuera.marcas_porcion_c`, a su columna (abajo); `solo_contacto`
  (Deporte) y `privado` (Salud: reseña sin perfil público), hasta decidir quién los hace cumplir.
- **La edad** (`18+`, `21+`, `edad21`) la pasa el generador a `service_templates.age_min` (0, 18 o 21). Quien la exige es la única puerta de edad, `edadMinima(negocio, items)` (carril Servicios), que sumará esta
  columna: no se construye otra ni se copia a la fila. Mientras el motor de una categoría no la exija, la base no deja juntos un sugerido encendido con edad y esa categoría encendida (`catalogo_edad_en_espera`);
  cargarla apagada sí se puede. Cuando la exija, su carril suma `insert into catalog_age_ready (category_id) values ('NEG-…') on conflict do nothing;` y su prueba en `EXIGEN` (guardián `marcasDelCatalogo`).

**Un plato o producto sugerido (0571, porción C).** `service_templates` lleva `ebt`, `in_store_only`, `restricted`, `alcohol_class` (las palabras de `items`), `tax_class` (en duda, nula y la propuesta en `tax_class_guess`)
y `hold_reason` (por qué entra apagado con control normal; con él, la base no lo enciende). La fila con `template_id` de un producto no baja de su plantilla (`items_de_su_plantilla`: corrige, no rechaza).
- **La lista:** `clase_impuesto` es obligatoria; `fuera.marcas_porcion_c` y `fuera.forma_lista` las explica la cabecera de `generar.mjs`. Un grupo de opciones guarda `ob` (obligatorio) y `talla` (es la talla del artículo).
- **Una clave nueva en una lista** se carga o entra en `scripts/catalogo/claves.mjs` con el motivo de ignorarla: si no, el generador para.
- **Una subcategoría entera** en permiso o abogado va a `subcategory_controls` (0570). Comida, Mercados y Tiendas tienen apartadas las migraciones 0576 a 0578.
- Prueba: `plantilla-producto`. Guardianes: `marcasDelCatalogo` (6) y `catalogoPorSubcategoria`.

**Noche** no suma formas sin el fundador (F5): `alcoholNoSeVende` y `alcoholFinal` fijan las seis de `lib/cobro/noche.ts`.

## 9. Opciones con precio y secciones (23 dic, Hogar H-2, pieza 4)
- **Reglas:** `lib/opciones-svc.ts`. `opcionesDeBelleza` recorta y salta (como siempre); `opcionesDeOficio` (Auto y Hogar) rechaza: hasta 3 grupos, 2 a 5 opciones, precio como texto por `leerDinero` (−$2,000 a +$10,000). `svc_opts` lo escriben solo `servicioGuardar` y `oficioGuardar`; `opts` ausente en la petición = se conservan.
- **Editor común:** `app/panel/opciones-editor.ts`; lo usan `Servicios.tsx` (pasos de $5) y `Oficios.tsx` («Igual», «Suma», «Resta» y la caja de dinero). Las de la plantilla salen aparte, sin precio, desde `plantillasDe` (`opts`, `sec`).
- **Lo que vio el cliente:** `visto.o` (`nombresElegidos`) en `n/[id]/visita/Visita.tsx`; `enviarVisita` lo compara antes de retener. «Reservar otra vez»: `eleccionVigente` en `lib/citas.ts`.
- **Secciones:** en Hogar, `insertarFilas` (`lib/onb/alta-catalogo.ts`) crea una por `service_templates.section`; en las demás, una por subcategoría.
- Guardián `opcionesConPrecio`; pruebas `hogar-opciones` y `hogar-opciones-ui`.
