# CA-7a · Porción C: Comida, Mercados y Tiendas (plan del 22 dic)

> Sigue a `ca7a.md` (C1 a C3). Las tres se cargan **apagadas**. Listas aprobadas: 811, 397 y 685 sugeridos (60, 30 y 52 subcategorías). Migraciones 0570-0579.
> **Comparado (regla 4):** Instacart (edad y EBT por artículo, «solo en la tienda»), DoorDash (grupos de opciones con precio que pone el comercio; edad al pedir y al entregar),
> Square y Shopify (categoría de impuesto por artículo, tasa por lugar), Toast (alérgenos como dato). Se confirma en la web al diseñar cada pantalla.

## Lo que hay hoy (leído el 22 dic)
- `service_templates` ya admite `menu` y `shop`, unidad y `shop_kind`. El alta y «Agregar sugerido» (`lib/onb/alta-catalogo.ts` :125 y :249) crean la fila a $0 y sin vender, pero no copian edad, EBT, «solo en la tienda» ni alérgenos.
- El generador ignora sin avisar `clase_impuesto`, `marcas_porcion_c` y `forma_lista`. Le faltan 6 clases de permiso y no admite una subcategoría entera en «abogado».
- `tasa_articulo` (0540) mira solo exento o tasa de la ciudad, con dos decimales; `operation_lines.tax_pct` es `numeric(5,2)`. El error `sin_tasa` lo atienden apartados; `pedir.ts` y `mercado.ts` no.
- El editor (`acciones-menu.ts`) escribe siempre impuesto 0 o 6 (:80) y unidad `lb` o `u` (:114, :127): guardar un plato por persona lo vuelve por unidad.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Una subcategoría entera en «abogado»: nadie la agrega, y lo ligado a ella o a sus sugeridos no sale ni se pide. El control vive en una **tabla propia** (`subcategory_controls`), no en el perfil: 22, 31, 33, 35, 36 y 40 de Belleza y las 6 de estas listas no tienen perfil. Lo publicado antes sigue como en P3 (`control_at` también para abogado). Fusionar o separar no lo quita. Lo escrito a mano solo se frena si todas las subcategorías del negocio están controladas, igual que hoy; por palabras llega con P9 |
| 2 | El generador falla ante cualquier clave que no conozca: nada se pierde en silencio. Las migraciones ya servidas se siguen reproduciendo al byte |
| 3 | Un sugerido con 21+ nace con 21+ y «solo en la tienda». La base no deja bajarlos por debajo de su plantilla, y un campo que no llega (pestaña o app antigua) conserva lo guardado. Tabaco: siempre 21+, solo en la tienda, sin apartar ni encargar en línea |
| 4 | Un sugerido de alcohol no se agrega por el alta ni por la lista: lo crea una acción nueva del editor de alcohol, con una clase, sus mililitros y la licencia vigente, y conserva su plantilla. Las barras de evento (varias clases, sin mililitros) quedan apagadas con su motivo. Pedirlo en línea sigue como hoy |
| 5 | EBT solo donde la base lo permite (sin edad, sin alcohol). La marca informa; no se cobra con EBT |
| 6 | Alérgenos y marcas de la lista **se sugieren en el editor** y no llegan solos al artículo: la ficha no dice nada hasta que el dueño los marca (22 dic). Lo que él marca sale como «Puede contener», en ES y EN |
| 7 | La unidad se conserva al editar; duplicar copia todo (`shop_kind`, EBT, talla, clase, marcas, unidad), y la dicen ficha, carrito, recibo y panel. Por libra en Comida: cantidad entera, sin pesaje |
| 8 | Las opciones de la lista NO se copian solas (una talla grande saldría al precio de la chica): el editor las ofrece con un toque y el dueño pone el precio de cada una. Las tallas sí se copian (no cambian el precio); el nombre de talla pasa de 8 a 16 letras |
| 9 | Formas de la lista: bandeja, caja y «desde» entran como producto normal; medida y cita ya son `serv` (se ven, no se piden en línea); «cotiza» (15 de Comida) entra apagada con su motivo en una columna propia que además impide encenderla (`control` sigue normal y su check no admite motivo); ropa por libra (2) pasa a `serv` con unidad `u` y «por libra» en el nombre |
| 10 | Impuesto. Sin clase: como hoy. Exento: 0. Con clase: regla vigente de la ciudad, si no la del estado, si no `sin_tasa`. De plantilla `menu` o `shop` sin clase efectiva: `sin_tasa`. Nunca una tasa supuesta |
| 11 | La clase efectiva es la del artículo o, si no tiene, la de su plantilla. En los 262 en duda la clase queda nula y la propuesta va aparte (`tax_class_guess`); no se pueden vender; al decidirla en el Super Admin, se puede |
| 12 | Un artículo sin tasa no tumba la carta: se ve sin botón de compra y el panel dice por qué. Una tasa nula nunca cuenta como 0: cada camino lo rechaza con mensaje claro (pedir, mercado, sustituto, apartado en línea y en caja, encargo) |
| 13 | Tres decimales de punta a punta: con 8.875 %, enseñado = cobrado = recibo, en comida, mercado, apartado, encargo y devolución. Cuenta en enteros, sin cambiar dónde se redondea hoy |
| 13b | Mercado compara lo visto con lo que va a cobrar, como ya hacen comida, apartados y encargos (la app antigua, sin el campo, sigue) |
| 14 | A lo ya publicado no se le pone clase: la elige el dueño en su panel. Cambiar una regla no toca lo ya cobrado |
| 15 | El Super Admin ve y programa las reglas (estado o ciudad, clase, tasa, desde cuándo), con motivo, permiso y auditoría; la tabla solo inserta |
| 16 | Cargar dos veces no duplica; apagadas, nada cambia para clientes ni negocios (prueba «sin cambios» por categoría) |
| 17 | `catalog_age_ready` recibe cada categoría solo cuando sus reglas 3 y 4 tengan prueba en verde |

## Piezas
| Pieza | Qué | Archivos | Modelo |
|---|---|---|---|
| **C-0** | 0570: `subcategory_controls` y todo lo que hoy lee el control del perfil (vista, disparador, `control_empieza`, fusión de la 0537), con las 5 de Belleza en abogado y la 35 en permiso, columnas de plantilla (`ebt`, `in_store_only`, `alcohol_class`, `tax_class`, duda) y `items.tax_class`; tabaco = 21 + tienda; talla de 16. Generador (reglas 1, 2, 9), 6 clases de permiso, listas y su inglés | migración, `generar.mjs`, `marcas/*`, `catalogo-sub-comun.ts`, guardián | Opus |
| **C-b** | 0572: tabla nueva `tax_class_rules` (no toca `tax_rules`) con reglas de estado para las ciudades de hoy, `tasa_articulo` (misma firma) y su versión que no lanza, la regla guarda `numeric(6,3)` y la línea pasa a `numeric` sin precisión con un check de 3 decimales (sin reescribir la tabla); una sola cuenta entera; `sin_tasa` atendido | migración, `dinero-comun.ts`, `pedir.ts`, `mercado.ts`, `apartados.ts`, `alcohol-entrega.ts`, cuentas de pantalla | Opus |
| **C-a** | Copia a la fila (3 a 6, 8), unidad (7), alcohol desde sugerido (4), selector de clase en el editor | `alta-catalogo.ts`, `acciones-menu.ts`, `Menu.tsx`, `MenuCliente.tsx`, `acciones-alcohol.ts`, `AlcoholPanel.tsx` | Opus |
| **C-c** | Carga apagada de las tres (0576-0578), 0579 edad lista, Super Admin de reglas de impuesto (15), pruebas, ayuda ES/EN | contenido, `admin-impuestos.ts`, `docs/ayuda` | Sonnet; la pantalla de reglas, Opus |

**Orden:** C-0 → C-a (cuando P-2b de Productos esté en `main`) → C-b (en serie detrás de P-3 de Productos, acordado el 22 dic: comparten `pedir.ts`, `mercado.ts` y `encargos*`; incluye la cuenta de `mayoreo.ts` y `mayoreo-factura.ts`) → C-c. La 0572 y la pantalla de reglas del Super Admin se adelantan sin servirse. Revisión de dos miradas al final, UNA subida.
La parte de C-0 que controla subcategorías enteras de «abogado» **bloquea encender Belleza**. **Costo:** 1,5 a 2 días; entre 8 y 12 % de los tokens de la semana.

## Decidido por Claude, lo más seguro y reversible (el fundador puede cambiarlo)
Las reglas 8, 9, 11 y 12. Envío de Tiendas a otro estado: sigue sin cobrar impuesto, como hoy (ya anotado para el contador). Las tasas por clase de los estados de lanzamiento se siembran con su fuente oficial y las confirma un contador antes de abrir.

## No entra
Cobrar con EBT, pesar platos, cotizar comida (espera su forma), renta de equipos de Tiendas (abogado), pedir tabaco en línea, y el **evento privado** de Comida: cobra su menú con la tasa de `tax_rules` y sigue igual (anotado en LAUNCH).

**Revisado antes de construir (22 dic, otro modelo, dos miradas):** 12 hallazgos, los 12 incorporados arriba. El contenido usa a mano 0576-0578 (el generador daría el siguiente libre).
