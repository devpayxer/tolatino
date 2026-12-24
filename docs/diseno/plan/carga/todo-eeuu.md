# Todo Estados Unidos: lo que queda de una sola zona en las 16 listas (22 dic)

Regla DG del fundador: «esto es un proyecto para todo estados unidos, no solo para PA». Barrido de la clase entera (ciudades, estados, agencias de un estado, leyes, impuestos, tiendas o marcas concretas) en las 16 listas, con su inglés. Buscó Sonnet y repasó Opus con su propio barrido. Lo federal (IRS, FAA, OSHA, HUD, FMCSA, EPA) vale.

## Ya cambiado (commit aparte, se puede revertir)

- **Transporte:** 43 servicios nombraban ciudades, aeropuertos o tiendas (Hazleton, Nueva York, JFK, Walmart, Copart…). 19 cambian a un nombre genérico y 24 se unen a otro; sugeridos 252 → 228. El destino o el aeropuerto lo pone el negocio; la distinción real queda (ruta a otro estado o a otra ciudad del mismo; aeropuerto más cercano, internacional u otro, como opción). Tabla antes → después al final de `catalogo-transporte.md`; lo anterior queda en `fuera.antes` y `fuera.unidos`.
- **Licencia de licor:** el dato del negocio `licencia_plcb` (agencia de licor de un estado) pasa a `licencia_licor`, con el estado como dato, en Noche (20), Comida (3), Fiestas (2) y Mercados (2).

### Nombres de marca o empresa y reglas de un estado (22 dic, segunda pasada)

Nombre visible genérico; la marca queda solo como alias de búsqueda. En una lista ya cargada (Hogar, Auto, Fiestas, Iglesias) la clave del sugerido no cambia nunca, solo el nombre y los alias: cambiarla lo duplicaría al recargar. Los productos reales (Inca Kola, salsa Búfalo, leche Nido) se quedan: nombran lo que la gente busca. «Marketplace» del seguro médico es el mercado oficial (ACA) y se queda descrito.

| Lista | Sub | Antes (ES / EN) | Después (ES / EN) | Nota |
|---|---|---|---|---|
| Hogar | NEG-HOGAR-41 | Limpieza de Airbnb o renta corta / Airbnb or short-term rental cleaning | Limpieza entre huéspedes / Cleaning between guests | la marca queda como alias de búsqueda |
| Profesionales | NEG-PRO-27 | Seguro para conductores de Uber y Lyft / Insurance for Uber and Lyft drivers | Seguro para manejar con apps de viajes / Rideshare driver insurance | la marca queda como alias de búsqueda |
| Transporte | NEG-TRANS-18 | Recoger y llevar una compra (descripción): «en una tienda o en Marketplace» / «at a store or on Marketplace» | «en una tienda o a un vendedor particular» / «at a store or from a private seller» | Marketplace queda como alias |
| Noche | NEG-NOCHE-21 | Todo sin alcohol porque en PA no se vende después de las 2:00 | Sin alcohol después de la hora de cierre de cada estado; sin regla cargada, sin alcohol | la regla de PA queda en fuera.normas |

### Claves de datos del negocio (22 dic, tercera pasada)

Cada clave se buscó antes en el código y en `packages/db/migrations` (main, la rama de Auto y la del carril Servicios). Las que no aparecen se renombran aquí, con el estado como dato que pone el negocio; las que aparecen se quedan y van al carril dueño. Las de `license_kinds` (licencias concretas de un estado) se quedan.

| Antes | Después | Qué es (ES / EN) | Veces |
|---|---|---|---|
| `autorizaciones_pa` | `antecedentes_menores` | Verificación de antecedentes para trabajar con menores / Background checks to work with children | 11 |
| `licencia_pa_funeraria` | `licencia_director_funerario` | Licencia de director funerario / Funeral director license | 5 |
| `licencia_pde` | `licencia_escuela_estatal` | Licencia estatal de escuela / State school license | 3 |
| `licencia_manejo_pde` | `licencia_escuela_manejo` | Licencia de escuela de manejo / Driving school license | 1 |
| `dietista_licencia_pa` | `dietista_con_licencia` | Dietista con licencia / Licensed dietitian | 1 |
| `licencia_dhs` | `licencia_cuidado_infantil` | Licencia estatal de cuidado infantil / State child care license | 7 |
| `keystone_stars` | `calificacion_estatal_calidad` | Calificación estatal de calidad / State quality rating | 4 |
| `acepta_ccw` | `acepta_subsidio_cuidado` | Acepta subsidio de cuidado infantil / Accepts child care subsidy | 6 |
| `antecedentes_pa` | `antecedentes_personal` | Antecedentes del personal revisados / Staff background checks | 6 |
| `notary_pa` | `notario_comisionado` | Comisión de notario vigente / Current notary commission | 3 |
| `arquitecto_pa` | `arquitecto_con_licencia` | Arquitecto con licencia / Licensed architect | 1 |
| `licencia_agencia_pa` | `licencia_agencia` | Licencia de agencia del estado / State agency license | 4 |
| `acepta_matp` | `acepta_transporte_medicaid` | Acepta transporte médico pagado por Medicaid / Accepts Medicaid-paid medical rides | 1 |
| `licencia_pa_dealer` | `licencia_dealer` | Licencia de dealer / Dealer license | 32 |
| `inspeccion_pa` | `estacion_inspeccion_estatal` | Estación oficial de inspección / Official inspection station | 10 |
| `messenger_penndot` | `gestor_vehicular` | Gestoría autorizada de títulos y placas / Authorized title and tag service | 3 |

`antecedentes_personal` ya existe con ese mismo sentido en Hogar: Niños la reusa. `inspeccion_pa` pasa a `estacion_inspeccion_estatal` y no a `inspeccion_estatal`, que ya es la clave de un servicio de Auto.

Se quedan (aparecen en el código o en la base; van al carril dueño):

| Clave | Dónde aparece | Veces en las listas | Propuesta para el dueño |
|---|---|---|---|
| `registro_hic_pa` | `packages/db/catalogo/hogar.json` (la copia cargada de Hogar) | 34 | `registro_contratista`, cambiando las dos copias a la vez |
| `puc_mudanzas` | `packages/db/catalogo/hogar.json` | 1 | `permiso_mudanzas` |
| `pa_puc` | `apps/web/lib/transporte-comun.ts`, migración 0074 (license_kinds) | 13 | se queda: es una licencia de ese estado |
| `act_menores` | `apps/web/lib/transporte-comun.ts`, migración 0074 | 1 | `antecedentes_menores`, en el código |
| `pa_inflables` | migración 0070 (license_kinds), semilla de demos | 3 | se queda: es una licencia de ese estado |
| `puc` | migración 0074 (license_kinds) | 1 | se queda: es una licencia de ese estado |

## Lo que queda: 1,313 menciones (198 se ven, 1,115 internas)

### Se ven (198): casi todas son claves de datos del negocio

| Lista | Clave o texto | Veces | Propuesta |
|---|---|---|---|
| Hogar | `registro_hic_pa` | 34 | `registro_contratista` (registro de contratista del estado) |
| Venta de Autos | `licencia_pa_dealer`, `inspeccion_pa`, `messenger_penndot` | 45 | `licencia_dealer`, `inspeccion_estatal`, `servicio_de_placas` |
| Transporte | `pa_puc` y marcas «cruza de estado» y «licencia» | 16 | `permiso_estatal_transporte`; «Va a otro estado» |
| Niños | `licencia_dhs`, `acepta_ccw`, `antecedentes_pa`, `keystone_stars` | 23 | `licencia_cuidado_infantil`, `acepta_subsidio`, `antecedentes_menores`, `calificacion_calidad` |
| Fiestas | `autorizaciones_pa`, `pa_inflables`, `puc` y dos textos de marca | 17 | `antecedentes_menores`, `inspeccion_inflables`, `permiso_transporte` |
| Iglesias | `licencia_pa_funeraria` | 5 | `licencia_director_funerario` |
| Cursos, Deporte, Profesionales, Doctores | `licencia_pde`, `dietista_licencia_pa`, `notary_pa`, `arquitecto_pa`, `licencia_agencia_pa` | 17 | la misma clave sin el estado |
| Varias | nombres de marca o empresa: «Airbnb», «Uber y Lyft», salsa «Búfalo», «Inca Kola», alias «leche Nido», «Marketplace» | 12 | «renta corta», «apps de viajes», «picante clásica»… (Inca Kola y Nido son productos, no tiendas: duda) |

**Por qué no se cambiaron:** las claves de datos del negocio son campos que ya existen o existirán en el código y en la base (Hogar ya está cargada con `registro_hic_pa`). Cambiarlas aquí sin cambiar el código dejaría la lista distinta de la app. Es una tarea para quien construye cada motor (Auto y Hogar, carril Servicios), con su migración. Los nombres de marca o empresa son pocos y cambian nombres aprobados: van en la próxima pasada si el fundador está de acuerdo.

### Internas (1,115): se quedan, y está bien

Son las reglas por estado en `fuera.normas` (`{"estado":"PA", …}`), las claves de permiso originales guardadas aparte (`license_kind`), las notas para el equipo (`sensible`, `dudas`, `nota_perfil`) y los textos originales (`porque_interno`, `fuera.antes`). Nadie fuera del equipo las ve, y nombrar el estado es justo lo correcto: es una regla de ese estado, y cada estado nuevo suma las suyas. Por lista: Belleza 121, Doctores 116, Venta de Autos 114, Deporte 113, Transporte 103, Hogar 97, Profesionales 90, Comida 86, Cursos 69, Fiestas 51, Inmuebles 51, Mercados 37, Niños 31, Iglesias 22, Noche 10, Tiendas 4.

### Reglas de un estado metidas en los datos (para quien construye cada motor)

- Noche (NEG-NOCHE-21, after-hours): ya es regla por estado (tabla de arriba); la marca sin_alcohol se queda mientras no haya regla del estado cargada.
- Hogar aplica a todo el país el tope de depósito y la marca de registro de contratista de un estado.
- El código ya verifica las licencias de alcohol contra el registro de un estado (`apps/web/lib/alcohol-licencia.ts`); fuera de este barrido.

Detalle mención por mención (campo, texto, propuesta): en el scratchpad de la sesión de Catálogo; se sube si alguien lo pide.
