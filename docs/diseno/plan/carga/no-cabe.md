# Estado con el generador de CA-7a (22 dic, rama claude/keen-mccarthy-tnz3yq, e6a9e06)

Se completaron los datos que pide cada forma de cobro (attrs), el inglés de opciones, motivos y permisos (`en/<categoría>.json`, para `scripts/catalogo/en/`) y los grupos de opciones en pares es/en. Propuso Sonnet y repasó Opus. No cambia qué sugeridos hay ni su grupo.

| Lista | Con el generador de CA-7a | Qué falta |
|---|---|---|
| Fiestas, Iglesias, Noche, Transporte, Cursos, Deporte, Niños, Profesionales, Doctores, Hogar | pasa (salida 0) | los 34 nombres de permiso en PERMISO_ETIQ |
| Comida, Mercados, Tiendas | pasa con un arreglo de una línea en el generador | el generador trata un producto (sin kind) como si tuviera forma de Iglesias |
| Belleza, Venta de Autos, Bienes Raíces | no | su categoría aún no tiene formas de cobro en esa rama; las carga el carril Servicios |

Lo que se movió para que el generador lo acepte, sin perder el dato:
- Marcas que el generador deja para la porción C (alcohol por clase, EBT, tienda, tabaco, privado, solo contacto): van en `fuera.marcas_porcion_c`; el alcohol y el tabaco quedan con 21+.
- La forma original de la lista (`fuera.forma`) pasa a `fuera.forma_lista` fuera de Iglesias.
- 11 servicios con abogado cuya forma es de otra categoría (FAFSA en Cursos, renta por fecha en Niños, 3 de Profesionales) pasan a `fuera.servicios_sin_forma` con su control: no entran en la carga.
- Lo apagado de una subcategoría entera lleva el control de la subcategoría en cada servicio.
- Las claves de permiso con nombre de un estado se cambiaron: pa_inflables pasa a inspeccion_inflables y pa_plcb_food a licor; la clave original queda en license_kind.
- Transporte: los 13 grupos de opciones vuelven a tener todas sus opciones (al pasar la lista a tabla solo había quedado la primera).
- Motivos que sonaban a nota interna (decían «el fundador», «igual que en la 28»…) se reescribieron sobrios; el original queda en `porque_interno`.

Pendiente, choca con la regla de todo Estados Unidos (no se tocó porque cambia nombres aprobados):
- Transporte: 111 menciones de una zona en nombres y claves de servicios (Hazleton, Allentown, Nueva York, aeropuertos).
- Noche: `licencia_plcb` (la agencia de licor de PA) en datos del negocio, 20 veces.

# Lo que las listas tienen y el formato de carga todavía no admite (22 dic 2026)


> **Actualización del 22 dic:** lo «apagado por abogado» se reemplazó por los tres grupos del fundador (permiso, abogado, normal) en las 16 listas; los conteos vigentes están en `carga/tres-grupos.md`. Las columnas de «apagados» de abajo son las del primer corte.

> Para quien amplía la base del catálogo (`scripts/catalogo/generar.mjs` y `apps/web/lib/catalogo-kinds.ts`, rama `claude/keen-mccarthy-tnz3yq`, 339ace8). Medido por script sobre los datos de las listas, sin redactar nada. Nada se recortó ni se inventó: en los archivos convertidos, lo que no cabe va en el campo `fuera` de cada sugerido, de cada subcategoría y del archivo.

## Estado con la base servida (22 dic, c842e04 en main, pruebas y sandbox)

Las 16 pasan `generar.mjs --fuente … --sql` del validador servido (0 errores). Ese validador solo admite platos (menú) en Comida y productos en Mercados y Tiendas, así que los **56 productos de Belleza (48) y Doctores (8)** pasaron a `fuera.productos_sin_panel` de su subcategoría, completos: **producto en una categoría que hoy no vende productos**; decide el carril Servicios.

| Categoría | Entran | de ellos con permiso | de ellos normales | No caben: sin forma de cobro | No caben: producto sin panel | Abogado (apagados) | Total |
|---|---|---|---|---|---|---|---|
| Comida y Bebidas | 809 | 117 | 0 | 0 | 0 | 2 | 811 |
| Mercados y Bodegas | 361 | 28 | 4 | 0 | 0 | 36 | 397 |
| Tiendas | 655 | 1 | 16 | 0 | 0 | 30 | 685 |
| Servicios del Hogar | 586 | 7 | 3 | 0 | 0 | 0 | 586 |
| Fiestas y Celebraciones | 539 | 31 | 5 | 0 | 0 | 1 | 540 |
| Transporte | 169 | 0 | 0 | 69 | 0 | 14 | 252 |
| Vida Nocturna | 157 | 0 | 0 | 9 | 0 | 41 | 207 |
| Venta de Autos | 0 | 0 | 0 | 223 | 0 | 86 | 309 |
| Bienes Raíces | 0 | 0 | 0 | 283 | 0 | 32 | 315 |
| Belleza y Salud | 0 | 0 | 0 | 374 | 48 | 59 | 481 |
| Doctores y Medicina | 415 | 21 | 0 | 106 | 8 | 53 | 582 |
| Servicios Profesionales | 237 | 9 | 0 | 180 | 0 | 92 | 509 |
| Cursos y Educación | 350 | 15 | 0 | 60 | 0 | 3 | 413 |
| Niños | 170 | 9 | 0 | 122 | 0 | 7 | 299 |
| Vida Activa y Deporte | 221 | 0 | 0 | 163 | 0 | 27 | 411 |
| Iglesias y Religión | 356 | 0 | 1 | 0 | 0 | 4 | 360 |
| **Total** | **5025** | **238** | **29** | **1589** | **56** | **487** | **7157** |

De los 292 con permiso y los 30 normales de `tres-grupos.md`, los que no aparecen aquí como «entran» están entre los que no caben (su forma de cobro aún no existe en la base); llevan su `control` igual y lo conservan cuando entren.

## Las tres aprobadas, ya convertidas

| Lista | Archivo | Subcategorías | Sugeridos | Validación |
|---|---|---|---|---|
| Comida y Bebidas | `carga/comida.json` | 60 | 811 | `generar.mjs --fuente … --sql`: 0 errores, todo entra |
| Mercados y Bodegas | `carga/mercados.json` | 30 | 397 | `generar.mjs --fuente … --sql`: 0 errores, todo entra |
| Tiendas | `carga/tiendas.json` | 52 | 685 | `generar.mjs --fuente … --sql`: 0 errores, todo entra |

Cómo se cargaron los botones (el botón original queda en `fuera.boton`): ordenar, encargar, apartar y rentar → `pedir`; reservar mesa y pedir cita → `reservar`; cómo llegar y ver dónde está hoy → `llamar`. Lo que se le pide al cliente: foto → `fotos`, dirección → `ubic`; lo demás, en `fuera.pide`. `kinds` y `biz_fields` vacíos (la regla de hoy fuera de Auto).

### Comida y Bebidas

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 497 | opciones que el cliente elige | NEG-FOOD-01 Pollo guisado con arroz |
| 282 | marca «lac» | NEG-FOOD-01 Flan |
| 164 | marca «hue» | NEG-FOOD-01 Flan |
| 101 | también se dice (sinónimos) | NEG-FOOD-01 Pernil con arroz y habichuelas |
| 73 | marca «encargo» | NEG-FOOD-01 Pasteles en hoja (3) |
| 60 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-FOOD-01 8 |
| 60 | secciones del menú o del pasillo | NEG-FOOD-01 |
| 59 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-FOOD-01 alergias, fecha |
| 57 | botón propio (ordenar, encargar, apartar, rentar, reservar mesa, cómo llegar, ver dónde está hoy) | NEG-FOOD-01 ordenar→pedir |
| 50 | forma «bandeja» sin equivalente (se carga como u) | NEG-FOOD-01 Bandeja para 20 personas |
| 41 | segundo botón | NEG-FOOD-01 encargar |
| 36 | marca «veg» | NEG-FOOD-03 Plan semanal vegetariano |
| 33 | marca «pica» | NEG-FOOD-02 Rabo encendido |
| 33 | marca «mar» | NEG-FOOD-10 Pescado frito |
| 15 | forma «cotiza» sin equivalente (se carga como u) | NEG-FOOD-04 Cumpleaños con chef en casa |
| 14 | plato por persona (el editor del menú guarda siempre «u») | NEG-FOOD-04 Cena privada en casa |
| 14 | forma «desde» sin equivalente (se carga como u) | NEG-FOOD-42 Rosca de reyes |
| 13 | aviso sensible de la subcategoría | NEG-FOOD-01 |
| 13 | marca «nuez» | NEG-FOOD-09 Pollo en mole poblano |
| 11 | plato por lb (el editor del menú guarda siempre «u») | NEG-FOOD-02 Pernil asado |
| 10 | marca «sg» | NEG-FOOD-09 Guacamole con totopos |
| 7 | marca «21+» | NEG-FOOD-20 Copa de vino malbec |
| 6 | plato por semana (el editor del menú guarda siempre «u») | NEG-FOOD-03 Plan semanal de almuerzos |
| 4 | plato por hora (el editor del menú guarda siempre «u») | NEG-FOOD-04 Chef por hora |
| 4 | marca «alcohol:vino» | NEG-FOOD-20 Copa de vino malbec |
| 3 | marca «alcohol:licor» | NEG-FOOD-52 Barra de cócteles para evento |
| 3 | marca «alcohol:cerveza» | NEG-FOOD-52 Barra de cerveza y vino |

### Mercados y Bodegas

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 259 | marca «ebt» | NEG-MERC-01 Plátano verde |
| 127 | también se dice (sinónimos) | NEG-MERC-01 Habichuelas rojas |
| 109 | opciones que el cliente elige | NEG-MERC-01 Plátano verde |
| 94 | marca «frio» | NEG-MERC-01 Huevos (docena) |
| 34 | marca «tienda» | NEG-MERC-23 Cajetilla de cigarros |
| 30 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-MERC-01 8 |
| 30 | secciones del menú o del pasillo | NEG-MERC-01 |
| 29 | botón propio (ordenar, encargar, apartar, rentar, reservar mesa, cómo llegar, ver dónde está hoy) | NEG-MERC-01 ordenar→pedir |
| 28 | marca «21+» | NEG-MERC-21 Cerveza dominicana |
| 26 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-MERC-01 sustitucion, nota_linea, punto |
| 25 | segundo botón | NEG-MERC-01 llegar |
| 25 | marca «tabaco» | NEG-MERC-23 Cajetilla de cigarros |
| 14 | forma «caja» sin equivalente (se carga como u/unid) | NEG-MERC-17 Saco de arroz 50 lb |
| 13 | marca «alcohol:cerveza» | NEG-MERC-21 Cerveza dominicana |
| 11 | marca «alcohol:vino» | NEG-MERC-21 Vino tinto |
| 9 | servicio en la tienda en Mercados (el editor de Mercados no acepta «serv») | NEG-MERC-29 Envío de dinero |
| 6 | aviso sensible de la subcategoría | NEG-MERC-21 |
| 4 | marca «alcohol:rtd» | NEG-MERC-21 Seltzer con alcohol |
| 3 | marca «encargo» | NEG-MERC-08 Bandeja para 20 personas |

### Tiendas

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 410 | opciones que el cliente elige | NEG-TIENDA-01 Jeans de tiro alto |
| 188 | también se dice (sinónimos) | NEG-TIENDA-01 Faja colombiana |
| 79 | marca «tienda» | NEG-TIENDA-04 Ajustes del vestido |
| 54 | marca «encargo» | NEG-TIENDA-04 Vestido de quince a la medida |
| 53 | marca «entrega» | NEG-TIENDA-18 Juego de sala 3 piezas |
| 52 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-TIENDA-01 6 |
| 52 | secciones del menú o del pasillo | NEG-TIENDA-01 |
| 51 | segundo botón | NEG-TIENDA-01 llegar |
| 49 | botón propio (ordenar, encargar, apartar, rentar, reservar mesa, cómo llegar, ver dónde está hoy) | NEG-TIENDA-01 apartar→pedir |
| 37 | forma «medida» sin equivalente (se carga como u/serv) | NEG-TIENDA-04 Vestido de quince a la medida |
| 35 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-TIENDA-01 talla |
| 34 | marca «usado» | NEG-TIENDA-17 Jeans de mujer |
| 14 | forma «renta» sin equivalente (se carga como dia) | NEG-TIENDA-44 Martillo demoledor |
| 12 | marca «instalacion» | NEG-TIENDA-20 Entrega y armado |
| 10 | forma «cita» sin equivalente (se carga como u/serv) | NEG-TIENDA-04 Prueba de vestido |
| 10 | aviso sensible de la subcategoría | NEG-TIENDA-17 |
| 9 | marca «talla» | NEG-TIENDA-04 Vestido de quince |
| 2 | por libra en Tiendas (el editor de Tiendas no acepta «peso») | NEG-TIENDA-12 Ropa lavada y doblada |

## Servicios del Hogar, aprobada el 22 dic («ok hogar») y ya convertida

`carga/hogar.json`: 58 subcategorías y 586 servicios; `generar.mjs --fuente … --sql`: 0 errores, todo entra (todas sus formas de cobrar están en `KINDS.hogar`). El botón «Pedir ayuda ahora» (urgencia 24/7) se carga como `pedir`.

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 244 | marca «hic» | NEG-HOGAR-01 Arreglos por hora |
| 241 | opciones que el cliente elige | NEG-HOGAR-01 Montaje de TV |
| 197 | también se dice (sinónimos) | NEG-HOGAR-01 Arreglos por hora |
| 111 | marca «licencia» | NEG-HOGAR-01 Cambio de grifo de cocina o baño |
| 83 | marca «permiso» | NEG-HOGAR-02 Línea de gas para estufa o secadora |
| 76 | marca «plomo» | NEG-HOGAR-01 Arreglos por hora |
| 58 | segundo botón | NEG-HOGAR-01 cotizar |
| 58 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-HOGAR-01 area, ano_casa, tenencia, acceso |
| 58 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-HOGAR-01 |
| 36 | marca «gas» | NEG-HOGAR-02 Línea de gas para estufa o secadora |
| 27 | marca «temporada» | NEG-HOGAR-23 Retiro de hielo del techo (ice dam) |
| 23 | extra que se suma a otro servicio | NEG-HOGAR-13 Manchas y olores de mascotas |
| 12 | marca «en_local» | NEG-HOGAR-09 Mueble de madera a medida |
| 10 | marca «pesticida» | NEG-HOGAR-40 Control de cucarachas |
| 1 | botón propio | NEG-HOGAR-52 urgente→pedir |

## Fiestas y Celebraciones, aprobada el 22 dic y ya convertida

`carga/fiestas.json`: 56 subcategorías; se cargan 540 servicios. `generar.mjs --fuente … --sql`: 0 errores.

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 213 | opciones que el cliente elige | NEG-FIESTA-01 Planeación del evento a tu medida |
| 193 | también se dice (sinónimos) | NEG-FIESTA-01 Planeación del evento a tu medida |
| 127 | marca «montaje» | NEG-FIESTA-01 Montaje y desmontaje |
| 119 | marca «entrega» | NEG-FIESTA-03 Arco de ceremonia |
| 95 | extra que se suma a otro servicio | NEG-FIESTA-01 Hora extra |
| 61 | marca «licencia» | NEG-FIESTA-05 Fiesta con brincolín y piñata |
| 56 | segundo botón | NEG-FIESTA-01 visita |
| 56 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-FIESTA-01 fecha, invitados, evento, lugar, presupuesto |
| 56 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-FIESTA-01 |
| 43 | botón propio | NEG-FIESTA-04 fecha→reservar |
| 35 | marca «adulto» | NEG-FIESTA-05 Fiesta con brincolín y piñata |
| 30 | marca «exterior» | NEG-FIESTA-08 Montaje de patio completo |
| 8 | marca «alcohol» | NEG-FIESTA-25 Bartender · 4 horas |


## Transporte, aprobada el 22 dic y ya convertida

`carga/transporte.json`: 30 subcategorías; se cargan 179 servicios; 73 quedan en `fuera.servicios_sin_forma` de su subcategoría porque su forma de cobro no está en la lista de la base para esta categoría (no se cambió por otra para no cambiar su flujo). `generar.mjs --fuente … --sql`: 0 errores.

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 160 | marca «licencia» | NEG-TRANS-01 Viaje dentro de Hazleton |
| 116 | opciones que el cliente elige | NEG-TRANS-01 Viaje dentro de Hazleton |
| 38 | extra que se suma a otro servicio | NEG-TRANS-01 Parada adicional |
| 36 | marca «cruza_estado» | NEG-TRANS-02 A JFK |
| 30 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-TRANS-01 origen, destino, fecha, pasajeros |
| 30 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-TRANS-01 |
| 29 | segundo botón | NEG-TRANS-01 llamar |
| 26 | forma «fijo» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-01 Espera adicional (15 min) |
| 17 | forma «fecha» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-25 Auto compacto |
| 13 | forma «unid» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-01 Parada adicional |
| 8 | marca «menores» | NEG-TRANS-08 Ruta escolar mensual |
| 8 | marca «despacho» | NEG-TRANS-10 Conductor designado: tú y tu carro |
| 8 | botón propio | NEG-TRANS-13 enviar→pedir |
| 7 | forma «grua» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-23 Remolque local |
| 6 | forma «semana» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-06 Pase semanal |
| 3 | forma «mes» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-06 Pase mensual |
| 3 | marca «opcional» | NEG-TRANS-25 Protección por daños |
| 1 | marca «accesible» | NEG-TRANS-09 Traslado con silla de ruedas (rampa) |
| 1 | forma «visita» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-TRANS-24 Visita para estimado de mudanza |


## Vida Nocturna, aprobada el 22 dic y ya convertida

`carga/noche.json`: 25 subcategorías; se cargan 197 servicios; 10 quedan en `fuera.servicios_sin_forma` de su subcategoría porque su forma de cobro no está en la lista de la base para esta categoría (no se cambió por otra para no cambiar su flujo). `generar.mjs --fuente … --sql`: 0 errores.

| Veces | Qué no cabe | Ejemplo |
|---|---|---|
| 130 | opciones que el cliente elige | NEG-NOCHE-01 Mesa para el grupo |
| 105 | marca «consumo_minimo» | NEG-NOCHE-01 Mesa para el grupo |
| 25 | botón propio | NEG-NOCHE-01 llegar→llamar |
| 25 | segundo botón | NEG-NOCHE-01 mesa |
| 25 | lo que se le pide al cliente fuera de fotos y ubicación | NEG-NOCHE-01 personas, noche, hora_llegada, ocasion, edad_ok, fecha_evento, invitados, tipo_evento, presupuesto |
| 25 | datos del negocio (biz_fields vacío fuera de Auto) | NEG-NOCHE-01 |
| 21 | también se dice (sinónimos) | NEG-NOCHE-01 Mesa de cumpleaños |
| 21 | marca «privado» | NEG-NOCHE-04 Sofá privado para 6 |
| 19 | marca «edad21» | NEG-NOCHE-04 Mesa VIP con botella |
| 10 | marca «licencia» | NEG-NOCHE-04 Mesa VIP con botella |
| 10 | forma «hora» fuera de las de la categoría: el servicio queda en «fuera.servicios_sin_forma», no se carga | NEG-NOCHE-11 Sala pequeña (por hora) |
| 6 | marca «sin_alcohol» | NEG-NOCHE-21 Entrada general |
| 3 | marca «b2b» | NEG-NOCHE-22 Promoción de tu local |

## Las 9 aprobadas el 22 dic («Apruebo las 9», con lo que necesita abogado apagado), ya convertidas

Venta de Autos, Bienes Raíces, Belleza, Doctores, Profesionales, Cursos, Niños, Deporte e Iglesias, convertidas por script y validadas con `generar.mjs --fuente … --sql` de la rama de la base (6e7ee7f): 0 errores en las 9. «Sin forma» = su forma de cobrar no está en la lista de la base para su categoría (se conservan en `fuera.servicios_sin_forma`, sin cambiarles la forma). «Apagado» = necesita abogado (`apagado_abogado`, tabla en `carga/tres-grupos.md`).

| Lista | Archivo | Perfiles que entran | Sugeridos que entran | Sin forma de cobro | Apagados por abogado | Total de la lista |
|---|---|---|---|---|---|---|
| Venta de Autos | `carga/dealer.json` | 33 | 0 | 219 | 90 | 309 |
| Bienes Raíces | `carga/inmuebles.json` | 41 | 0 | 283 | 32 | 315 |
| Belleza y Salud | `carga/belleza.json` | 34 | 48 | 361 | 72 | 481 |
| Doctores y Medicina | `carga/doctores.json` | 51 | 402 | 76 | 104 | 582 |
| Servicios Profesionales | `carga/profesionales.json` | 49 | 228 | 180 | 101 | 509 |
| Cursos y Educación | `carga/cursos.json` | 48 | 335 | 60 | 18 | 413 |
| Niños | `carga/ninos.json` | 33 | 161 | 114 | 24 | 299 |
| Vida Activa y Deporte | `carga/deporte.json` | 43 | 221 | 163 | 27 | 411 |
| Iglesias y Religión | `carga/iglesias.json` | 43 | 355 | 0 | 5 | 360 |

Notas de la conversión:
- Venta de Autos, Bienes Raíces y Belleza no tienen formas de servicio en `catalogo-kinds.ts`: entran sus perfiles, y de Belleza también los 48 productos de tienda (vitaminas, productos naturales, belleza). Sus servicios esperan su forma de cobro.
- Doctores: sus «por unidad» (lentes de contacto, equipo médico, baterías) van como producto de tienda.
- Iglesias: «gratis» y «donativo» se cargan como `clase` y el total de la funeraria como `fijo` (la equivalencia de `KINDS_FE`); la forma original queda en `fuera.forma`. La decisión CZ de la base (un servicio gratis dice «Gratis» solo si el negocio lo marca) aplica al cargarlos.
- Dos familias tenían más de 40 letras en español; van cortas en `es` y el nombre completo en `fuera.nombre_completo`: Cursos «Inglés, ciudadanía y adultos» y Niños «Después de clases, campamentos y tutoría».
- Profesionales 02 (ayuda con documentos de inmigración) va apagada entera.

### Lo que estas 9 tienen y el formato no admite (medido antes de convertir)

| Lista | Sugeridos | Formas que la base acepta hoy | Formas de la lista fuera de esas (sugeridos) | Opciones | Marcas | Sinónimos | Extras | Botones propios | Lo que se pide fuera de fotos y ubicación (más usado) |
|---|---|---|---|---|---|---|---|---|---|
| Venta de Autos | 309 | ninguna (solo productos) | gratis 108, cons 73, desde 45, cotiza 41, fijo 20, insp 19, diag 3 | 57 | 94 | 0 | 3 | inventario 24, cita 5, precalificar 3, oferta 2 | tu_carro 34, vehiculo_interes 33, fecha 33, presupuesto 25, vin 10 |
| Bienes Raíces | 315 | ninguna (solo productos) | cons 93, gratis 92, desde 47, mes 27, fijo 18, cotiza 16, insp 9, fecha 9, hora 4 | 33 | 165 | 10 | 12 | inventario 22, cita 12, precalificar 3, oferta 1 | fecha 45, propiedad 33, presupuesto 20, tamano 16, horas 3 |
| Belleza y Salud | 481 | ninguna (solo productos) | fijo 204, desde 125, extra 63, unid 48, cons 18, cotiza 13, pack 9, hora 1 | 165 | 158 | 85 | 63 | apartar 3 | alergias 16, contraindicaciones 14, fecha_evento 6, tipo_cabello 6, largo_cabello 6 |
| Doctores y Medicina | 582 | cons, tele, walk, free, proc | desde 38, cotiza 26, visita 16, hora 16, unid 8, pack 6, mes 5 | 88 | 346 | 479 | 15 | llegar 5, visita 3, cita 1 | idioma 56, seguro 52, para_quien 51, motivo 45, documento 42 |
| Servicios Profesionales | 509 | cons, fijo, hora, pct, walk, cotiza | desde 158, free 37, unid 6, diag 3 | 246 | 415 | 270 | 17 | cita 15, consulta 11, llegar 4, precalificar 2, visita 1 | fecha_limite 34, situacion 28, modo 22, negocio 18, personas 12 |
| Cursos y Educación | 413 | curso, mes, semana, clase, hora | free 26, cons 25, pack 11 | 128 | 364 | 17 | 2 | inscribir 41, sesion 5, cita 2 | horario 46, meta 30, nivel 29, modalidad 29, experiencia 21 |
| Niños | 299 | curso, mes, semana, clase, hora | fecha 31, fijo 28, desde 20, cons 20, pack 15, free 14 | 220 | 137 | 6 | 18 | inscribir 15, cupo 6, cita 6, llegar 2, apartar 1 | fecha 35, nota 35, edades 32, ninos 29, horario 13 |
| Vida Activa y Deporte | 411 | curso, mes, semana, clase, hora | fijo 48, cotiza 33, pack 30, free 22, unid 14, evento 12, cons 4 | 162 | 208 | 20 | 17 | inscribir 21, llegar 8, clase_prueba 4, cancha 2, apartar 2, cita 1 | para_quien 34, categoria_edad 28, nivel 27, fecha 21, jugadores 18 |
| ~~Servicios del Hogar~~ (aprobada y convertida arriba) | 586 | visita, fijo, hora, area, pres, emer, plan | ninguna | 241 | 389 | 197 | 23 | urgente 1 | tenencia 48, acceso 42, tamano 26, area 24, medidas 23 |
| ~~Fiestas y Celebraciones~~ (aprobada y convertida arriba) | 540 | pack, hora, unid, fijo, visita, cotiza | ninguna | 213 | 232 | 193 | 95 | fecha 40, apartar 2, cita 1 | fecha 56, invitados 45, evento 40, lugar 39, hora 39 |
| ~~Transporte~~ (aprobada y convertida arriba) | 252 | asiento, priv, caja, cotiza | fijo 26, fecha 17, unid 13, grua 7, semana 6, mes 3, visita 1 | 116 | 173 | 0 | 38 | enviar 5, rentar 3 | fecha 29, destino 24, origen 22, pasajeros 11, medidas 11 |
| ~~Vida Nocturna~~ (aprobada y convertida arriba) | 207 | cover, lista, mesa, vip, evento, fecha | hora 10 | 130 | 129 | 21 | 0 | lista_mesas 9, llegar 7, boletos 3, fecha 3, mesa 3 | personas 22, noche 22, hora_llegada 22, ocasion 22, edad_ok 22 |
| Iglesias y Religión | 360 | clase, fijo, curso | gratis 200, don 48, tot 48 | 128 | 253 | 112 | 9 | horarios 20, ayuda 6, info 5, fecha 4, cita 3, llamar_ahora 2, inscribir 1 | mensaje 43, fecha 41, idioma 37, personas 32, edad 20 |

Notas:
- Venta de Autos, Bienes Raíces y Belleza no tienen hoy formas de servicio en `catalogo-kinds.ts`: sus 1,105 servicios no caben como servicio hasta que su motor entre ahí.
- Iglesias: «gratis» y «donativo» (`don`) se guardan hoy como `clase` y el total de la funeraria (`tot`) como `fijo` (comentario de `KINDS_FE`); con esa equivalencia sus formas sí caben.
- Todas las subcategorías traen datos del negocio (`biz_fields`), que fuera de Auto hoy van vacíos.
- Ninguna lista pasa de 3 preguntas por servicio.
