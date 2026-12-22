# CA-7a · Marcas y reglas para cargar y encender categorías (plan del 22 dic; CZ, DG, DH)

> Sigue a `catalogo-abierto.md` (la base, servida en c842e045). Datos: `docs/diseno/plan/carga/*.json` de la sesión de Catálogo. Migraciones después de las del contrato
> de formas de cobro, hasta la 0539. **Comparado (regla 4):** Thumbtack y Angi (licencia por oficio y estado; lo declarado y lo verificado se ven distinto), Fresha
> (grupos de opciones y secciones que vienen en la plantilla), Instacart y DoorDash (edad por artículo comprobada al pedir y al entregar; EBT por artículo), Toast (clase
> de impuesto por artículo, tasa por lugar; alérgenos como dato). Se confirma en la web al diseñar cada pantalla.

## Se entrega en dos partes
Seis categorías no esperan formas de cobro. Tres no llevan alcohol, EBT ni impuesto por clase: van primero.

| Parte | Categorías | Sugeridos que entran |
|---|---|---|
| **1** | Hogar (primera), Fiestas, Iglesias | 586 · 539 · 356 |
| **2** | Comida, Mercados, Tiendas | 809 · 361 · 655 |

## Parte 1
1. **La plantilla lleva todo lo que trae la lista.** `service_templates` gana: `control` (`normal`, `permiso`, `abogado`), `license_need` (clase de permiso), `section` {es,en}, `opts` (grupos de
   opciones, con la MISMA forma de `items.svc_opts` y su mismo tope), `alias` text[] (Buscar), `marks` text[] (marcas informativas de una lista cerrada) y `notice` {es,en}. Al agregar un sugerido, la fila hereda
   opciones, sección y marcas; el control NO se copia: se lee siempre de la plantilla (así, cambiarlo en el Super Admin vale para todos al momento).
2. **«Abogado» = apagado.** El generador lo escribe con `status = 'off'` y `control = 'abogado'`. Encenderlo pide `cat:encender`, motivo y auditoría. Lo que estaba en `apagado_abogado` se carga así,
   no se omite: el fundador ve la lista completa en el Super Admin.
3. **«Permiso» lo decide el servidor.** Clases generales y regla por estado:
   - `license_kinds` deja de ser de una sola categoría: `license_kind_categories (kind, category_id)`. Las `pa_*` que existen se quedan con su clave (hay licencias vivas) y se ligan a su clase general.
   - `license_rules (license_class, scope 'US' | estado, kind, status)`: qué licencia concreta cumple esa clase en ese estado. Sin fila para el estado del negocio = no se cumple = apagado (DG).
   - `licenses.expires_on` (nulo = sin fecha declarada). Una función `permiso_vigente(negocio, clase)` (stable) compara estado, `valid` y fecha en cada consulta, como `alcohol_licencia_vigente`. El estado es el de la ciudad del negocio.
   - Se aplica en UN predicado común, junto a `CON_PRECIO_CATALOGO` en `visible-publico.ts`, que ya leen ficha, categoría, Buscar y los motores de reserva, y en las acciones del panel y del alta. Al vencer se oculta solo.
     El dueño lo ve en su panel: «Falta tu permiso», qué permiso y a dónde subirlo. Una cita ya confirmada no se cancela.
   - Subcategoría entera en permiso (3 en Fiestas): misma regla para todos sus servicios, también los escritos a mano.
4. **«Gratis» explícito (CZ).** `items.is_free boolean` (falso de fábrica), que solo pone el negocio con su interruptor «Es gratis» en el editor. `is_free` exige precio 0; con él, la ficha y Buscar dicen «Gratis» y se reserva a $0. Ni el
   alta, ni una plantilla, ni un lote pueden ponerlo. La regla «sin precio no se vende» suma esa única excepción, en el código, en `perfil_fuerza` y en el disparador.
5. **Lo escrito a mano.** Cola de revisión por palabras con el motor de vivienda justa: listas por grupo en la base, ES y EN. Lo que coincide con «abogado» o «permiso» se guarda, no sale y abre caso en Colas; el dueño lo sabe. Límite que se
   le dijo al fundador: una lista de palabras no lo caza todo.
6. **Buscar y secciones.** Los alias alimentan Buscar por la plantilla (sin copiarlos a cada fila). Las secciones de la plantilla crean la sección del negocio solo si agrega algo de ella.
7. **Cargar y encender Hogar.** Migración de contenido con el generador (solo inserta). Hogar se carga APAGADA; el fundador la ve en el Super Admin y da el OK; se enciende con el interruptor, no con una migración. Después Fiestas e Iglesias
   (en Iglesias, 292 servicios traen «gratis» o donativo: se cargan sin marcarlos gratis; lo marca cada iglesia).
   - Los negocios de Hogar que ya tienen servicios sin subcategoría siguen igual: encender no les oculta nada.

## Parte 2
8. **Edad y alcohol.** La plantilla lleva `age_min` y `alcohol_class`; la fila los hereda y no se pueden bajar desde el panel. Mercados y Comida usan el motor de alcohol que existe (licencia, edad, horario). Tabaco y vape: solo en la tienda, 21+. Barra móvil (Comida 52) espera a su permiso.
9. **Alérgenos** (lácteos, huevo, nueces, mariscos): dato del artículo, heredado y editable por el negocio; en la ficha del plato dicen «Puede contener», nunca «libre de».
10. **EBT, solo en la tienda, frío y «por encargo»** en Mercados y Tiendas. EBT no cambia el cobro en esta parte: se muestra lo que el artículo admite; cobrar con EBT es otro mandato.
11. **Unidad del plato** (`lb`, `persona`): `acciones-menu.ts` deja de escribir siempre «u»; ficha, carrito, recibo y panel la dicen.
12. **Impuesto por clase.** `items.tax_class` (ropa, comida preparada, comida para la casa, bebida azucarada, general, exento) y `tax_class_rules (scope estado | ciudad, class, rate_bp)`. CA-7a redefine `tasa_articulo(bigint, text)` (la usan pedir, mercado y apartados
    desde la 0540): clase del artículo + regla de la ciudad o el estado; sin regla cargada, la venta con impuesto se rechaza con mensaje claro, no se inventa 0 ni 6. Lo ya cobrado guarda su tasa. `tax_pct` queda para lo viejo hasta que todo tenga clase.

## Cambios de la revisión del plan (22 dic; dos miradas, 23 cambios, 16 bloqueaban: todos entran y mandan sobre lo de arriba)
**Orden nuevo: tres porciones.**

### Porción H · Hogar (primera en encenderse; no espera al motor de permisos)
`hogar.json` no trae gratis, abogado ni alcohol; 7 de 586 piden permiso.
- H1. `service_templates` gana `control`, `license_need`, `section`, `alias`, `marks` y `notice`. Los 7 de permiso entran `status = 'off'` hasta que exista el motor (porción P). Las opciones (`grupos`) NO se heredan todavía: en Hogar cada grupo es obligatorio al
  reservar y sin precio por opción el cliente elegiría «4 cuartos» pagando lo de uno; se guardan en la plantilla y se activan cuando el panel de oficios las sepa editar con su precio.
- H2. **Cargada apagada = invisible para negocios y clientes.** Hoy `oficiosPanel` enseña sugeridos en cuanto hay perfiles, y la ficha las especialidades y el rótulo del equipo, sin mirar `catalog_on`: los tres pasan a mirarlo. Con la categoría apagada el Super Admin sí
  deja VER todo (familias, perfiles, sugeridos y los apagados con su motivo) para que el fundador la apruebe.
- H3. Generador: `control`, estado apagado, sección, alias, marcas, aviso, `forma` y `apagado_abogado` en los dos sitios donde viene (arriba y dentro de `subcategoria.fuera`). La recarga solo inserta: endurecer algo después va como UPDATE en su migración, sin pisar lo que
  editó el Super Admin (`updated_by`).
- H4. Lo que SÍ cambia al encender Hogar, y se prueba: el botón de la tarjeta en la lista, los chips de familia, los sugeridos del panel, el alta (deja de usar los precios de `datos.ts`). Lo que NO cambia: servicios, precios, citas, urgencias y cotizaciones de los negocios que
  ya están. Prueba con todos los de Hogar de la semilla, antes y después.
- H6 (revisión, 22 dic). **«Gratis» de Hogar se adelanta de P7** (0531, `items.is_free`): sin él, encender Hogar dejaba sin publicar 247 de sus 586 sugeridos (visitas y presupuestos). Solo visita y presupuesto de Hogar ligados al catálogo; lo marca el dueño, nunca un $0 (CZ).
  Comparado: Thumbtack y Angi (el profesional declara «presupuesto gratis» y sale como etiqueta y filtro). P7 lo extiende a las demás categorías y motores sobre esta misma columna.
- H5. Alias en Buscar: rama aparte (UNION) con índice GIN sobre la plantilla e índice por `template_id`; nunca un OR que anule el índice de hoy. Medido con EXPLAIN.

### Porción P · Permisos, Gratis, lo escrito a mano, Fiestas e Iglesias
- P1. **El control va en un predicado propio, no dentro de `CON_PRECIO_CATALOGO`,** y se aplica en cada lector: PLATO_VIVO, PRODUCTO_MERCADO_VIVO, ARTICULO_TIENDA_VIVO, SERVICIO_VIVO, SERVICIO_BELLEZA; `solicitudes.ts` (pre-estimado, presupuesto, candidatos, grúa, urgencia); visitas
  también con `conPre`; autos, inmuebles, rentas, ofertas ligadas a un artículo y el contexto de El Compa. Un guardián lista los lectores y cae si aparece uno nuevo sin él. Cortocircuito: sin plantilla o con control `normal` no llama a la función.
- P2. **Nadie se quita el control:** el servidor no deja quitar ni cambiar `template_id` ni `subcategory_id` de una fila que ya los tiene (hoy `oficioGuardar` acepta `null` del cliente); duplicar copia plantilla, subcategoría, edad, tienda y alcohol; cambiar el nombre vuelve a la revisión por palabras.
- P3. Subcategoría entera en permiso (Fiestas 3, Comida 10, Mercados 2): el control vive en `subcategory_profiles`. Un artículo sin subcategoría se evalúa por las del negocio: si TODAS las suyas están en permiso, se exige; si tiene alguna normal, no. **Lo ya publicado no se oculta al cargar:** esos
  negocios reciben aviso y plazo para subir su permiso; el fundador decide el plazo antes de encender Comida.
- P4. `permiso_vigente` exige licencia del negocio (`member_id` nulo), delega en `alcohol_licencia_vigente` para licor y compara `expires_on`, que solo pone el equipo al verificar y se borra si cambia el número. Servicio a domicilio en otro estado: cuenta también el estado del cliente; sin regla, no se reserva.
- P5. «Tus licencias» en el panel y el alta para toda categoría con algo en permiso (hoy solo 4 la tienen). Claves de hasta 24 caracteres y con guion bajo en las dos expresiones. `license_kinds.category_id` se queda mientras alguien lo lea.
- P6. «Abogado»: encender la plantilla o cambiar su control pide `cat:encender`. Oculto = control abogado Y plantilla apagada; un apagado normal no oculta lo que un negocio ya creó.
- P7. **«Gratis»:** solo en servicios. Con `is_free` el depósito es 0 en TODOS los motores (hoy `depositoDe` devuelve el depósito entero si el precio es 0, y Noche retiene sin mirar el precio); se rechazan precio por persona, opciones y extras con precio y «desde». Un precio mayor que 0 lo apaga en la misma escritura.
  Los siete validadores y `servicioGuardar` lo aceptan.
- P8. Iglesias: la plantilla guarda la `forma` (gratis, donativo, total, curso). Hoy 246 de sus 356 no se sugerirían ni se crearían nunca. Donativo se crea sin vender hasta tener monto; gratis se crea sin marcar.
- P9. Lo escrito a mano: cada palabra lleva su clase de permiso; con el permiso vigente no abre caso; aprobar en Colas deja constancia para no reabrirlo; la coincidencia queda en el artículo para ocultarlo al vencer.
- P10. Fiestas, resuelto por Catálogo (c78adb4): los 8 de bartender y barra con el licor del cliente van en «abogado». **Las 45 visitas de Fiestas** (`kind` visita) hoy quedan a $0 a la fuerza (`servicios.ts:203`) y `formaCobrable` las descarta: entran con P7, como sugeridos que el negocio marca «Gratis».

### Porción C · Comida, Mercados y Tiendas
> **El detalle, las reglas y las piezas mandan en `ca7a-c.md` (22 dic).**

- C1. Alcohol: la base exige clase, mililitros, `restricted` y 21 juntos; heredar solo clase y edad haría fallar el alta entera. El sugerido de alcohol se crea en el editor de alcohol, donde el dueño pone los ml. Tabaco: 21 y solo en la tienda. EBT, tienda y edad van en sus columnas, no en marcas.
- C2. Opciones de platos y productos: `option_groups` e `item_variants`, no `svc_opts` (hay grupos de hasta 9 tallas).
- C3. **Impuesto:** la redefinición de `tasa_articulo` va DESPUÉS de la 0540 (número acordado con Productos), porque en una base nueva corren por orden. Regla exacta: sin clase, `items.tax_pct` como hoy (nada se rompe); con clase, la regla de la ciudad o el estado, y sin regla se rechaza. Un producto de plantilla
  sin clase no se vende (hoy tomaría 6 %). Las listas ya traen `clase_impuesto` en sus 1,893 productos (c78adb4), con 262 en duda (`clase_impuesto_duda`): los dudosos se cargan sin venderse hasta decidirlos o verlos un contador. La tasa se guarda con tres decimales (hay ciudades con 8.875 %). Se siembran las ciudades de lanzamiento en la misma migración. **Acordado con Productos (22 dic):** su 0540 crea `tasa_articulo` solo si no existe y redondea a dos decimales; esta la redefine en el rango **0570-0579** (reservado), con la MISMA firma y el error con hint
  `sin_tasa` (lo leen pedir, mercado y apartados), y en la misma migración que amplía `operation_lines.tax_pct`: si la función da tres decimales y la columna guarda dos, el total cobrado no sería el enseñado. Prueba: enseñado = cobrado = recibo, con 8.875 %.

## Lista de comprobaciones (cada regla es una prueba)
| # | Regla |
|---|---|
| 1 | Sin permiso, vencido, revocado, de otro estado, o estado sin regla: no sale en ficha, categoría ni Buscar, y no se reserva ni con el enlace directo |
| 2 | Con permiso verificado sale; al pasar la fecha se oculta sin que nadie haga nada; la cita confirmada sigue |
| 3 | «Abogado» se carga apagado; encenderlo pide `cat:encender` y motivo |
| 4 | $0 sin `is_free` no sale; con `is_free` sale con «Gratis» y se reserva; nadie más que el negocio lo pone |
| 5 | El control se lee de la plantilla: cambiarlo afecta a los servicios ya agregados |
| 6 | Hogar cargada y apagada: nada cambia para negocios ni clientes. Encendida: solo cambia lo de H4 |
| 7 | Un artículo 21+ no se puede bajar de edad desde el panel ni pedir sin el control de edad |
| 8 | Un estado sin regla de impuesto no cobra una tasa inventada; el recibo dice la que se aplicó |
| 9 | Cargar dos veces no duplica; lo corregido en el Super Admin no lo pisa la recarga |

## Piezas y modelos
**H:** H-a base, generador y puertas de `catalog_on` (Opus) → H-b Super Admin para ver la categoría apagada, carga y pruebas (Opus) → subida → el fundador la ve → se enciende. **P:** P-a base y predicado (Opus) → P-b Gratis y validadores (Opus) ∥ P-c licencias y Super Admin (Opus) → P-d carga de Fiestas e Iglesias (Sonnet).
**C:** C-a edad, alcohol, alérgenos, unidad y opciones (Opus) ∥ C-b impuesto (Opus) → C-c carga (Sonnet). Revisión de dos miradas al final de cada porción. H empieza cuando se junte el contrato de formas de cobro (los dos tocan `generar.mjs`).
**Costo:** H, medio día a un día; P, 1,5 a 2 días; C, 1,5 a 2 días.

## No entra
Formas de cobro nuevas (CA-7b, por carriles), cobrar con EBT, los cinco interruptores de DI y el barrido de textos de PA (mandato «Reglas por estado»).
