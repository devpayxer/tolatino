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
| 1 | Una subcategoría entera en «abogado» se carga con su control: nadie la agrega, y lo suyo no sale ni se pide. Sirve también para las 5 de Belleza y las 25 de las otras listas; la 35 de Belleza lleva permiso. Lo ya publicado sigue como en P3 |
| 2 | El generador falla ante cualquier clave que no conozca: nada se pierde en silencio |
| 3 | Un sugerido con 21+ nace con 21+ y «solo en la tienda», y el dueño no los baja. Tabaco: siempre 21+, solo en la tienda, sin apartar ni encargar en línea |
| 4 | Un sugerido de alcohol no se agrega por el alta ni por la lista: se crea en el editor de alcohol, con sus mililitros y la licencia vigente. Pedirlo en línea sigue como hoy |
| 5 | EBT solo donde la base lo permite (sin edad, sin alcohol). La marca informa; no se cobra con EBT |
| 6 | Alérgenos y marcas de la lista llegan al artículo; la ficha dice «Puede contener», en ES y EN |
| 7 | La unidad se conserva al editar, y la dicen ficha, carrito, recibo y panel. Por libra en Comida: cantidad entera, sin pesaje |
| 8 | Las opciones de la lista NO se copian solas (una talla grande saldría al precio de la chica): el editor las ofrece con un toque y el dueño pone el precio de cada una. Las tallas sí se copian (no cambian el precio); el nombre de talla pasa de 8 a 16 letras |
| 9 | Formas de la lista: bandeja, caja y «desde» entran como producto normal; medida y cita ya son `serv` (se ven, no se piden en línea); «cotiza» (15 de Comida) entra apagada con su motivo; ropa por libra (2) pasa a `serv` |
| 10 | Impuesto. Sin clase: como hoy. Exento: 0. Con clase: regla vigente de la ciudad, si no la del estado, si no `sin_tasa`. Nunca una tasa supuesta |
| 11 | La clase efectiva es la del artículo o, si no tiene, la de su plantilla. Un artículo de plantilla de `menu` o `shop` sin clase efectiva (262 en duda) no se puede vender; al decidirla en el Super Admin, se puede |
| 12 | Un artículo sin tasa no tumba la carta: se ve sin botón de compra y el panel dice por qué. Al enviar, mensaje claro, nunca un error |
| 13 | Tres decimales de punta a punta: con 8.875 %, enseñado = cobrado = recibo, en comida, mercado, apartado, encargo y devolución. Cuenta en enteros, sin cambiar dónde se redondea hoy |
| 14 | A lo ya publicado no se le pone clase: la elige el dueño en su panel. Cambiar una regla no toca lo ya cobrado |
| 15 | El Super Admin ve y programa las reglas (estado o ciudad, clase, tasa, desde cuándo), con motivo, permiso y auditoría; la tabla solo inserta |
| 16 | Cargar dos veces no duplica; apagadas, nada cambia para clientes ni negocios (prueba «sin cambios» por categoría) |
| 17 | `catalog_age_ready` recibe cada categoría solo cuando sus reglas 3 y 4 tengan prueba en verde |

## Piezas
| Pieza | Qué | Archivos | Modelo |
|---|---|---|---|
| **C-0** | 0570: control «abogado» en subcategoría (con el control de las 5 de Belleza y el permiso de la 35), columnas de plantilla (`ebt`, `in_store_only`, `alcohol_class`, `tax_class`, duda) y `items.tax_class`; tabaco = 21 + tienda; talla de 16. Generador (reglas 1, 2, 9), 6 clases de permiso, listas y su inglés | migración, `generar.mjs`, `marcas/*`, `catalogo-sub-comun.ts`, guardián | Opus |
| **C-b** | 0572: `tax_rules` por clase con reglas de estado para las ciudades de hoy, `tasa_articulo` (misma firma) y su versión que no lanza, 3 decimales en la línea; una sola cuenta entera; `sin_tasa` atendido | migración, `dinero-comun.ts`, `pedir.ts`, `mercado.ts`, `apartados.ts`, `alcohol-entrega.ts`, cuentas de pantalla | Opus |
| **C-a** | Copia a la fila (3 a 6, 8), unidad (7), alcohol desde sugerido (4), selector de clase en el editor | `alta-catalogo.ts`, `acciones-menu.ts`, `Menu.tsx`, `MenuCliente.tsx`, `acciones-alcohol.ts`, `AlcoholPanel.tsx` | Opus |
| **C-c** | Carga apagada de las tres (0576-0578), 0579 edad lista, Super Admin de reglas de impuesto (15), pruebas, ayuda ES/EN | contenido, `admin-impuestos.ts`, `docs/ayuda` | Sonnet; la pantalla de reglas, Opus |

**Orden:** C-0 → C-b (cuando P-2b de Productos esté en `main`: los dos tocan `pedir.ts` y `mercado.ts`) y C-a (no comparten archivos; `acciones-menu.ts` es solo de C-a) → C-c. Revisión de dos miradas al final, UNA subida.
La parte de C-0 que controla subcategorías enteras de «abogado» **bloquea encender Belleza**. **Costo:** 1,5 a 2 días; entre 8 y 12 % de los tokens de la semana.

## Decidido por Claude, lo más seguro y reversible (el fundador puede cambiarlo)
Las reglas 8, 9, 11 y 12. Envío de Tiendas a otro estado: sigue sin cobrar impuesto, como hoy (ya anotado para el contador). Las tasas por clase de los estados de lanzamiento se siembran con su fuente oficial y las confirma un contador antes de abrir.

## No entra
Cobrar con EBT, pesar platos, cotizar comida (espera su forma), renta de equipos de Tiendas (abogado), pedir tabaco en línea.
