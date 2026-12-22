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

## Lista de comprobaciones (cada regla es una prueba)
| # | Regla |
|---|---|
| 1 | Sin permiso, vencido, revocado, de otro estado, o estado sin regla: no sale en ficha, categoría ni Buscar, y no se reserva ni con el enlace directo |
| 2 | Con permiso verificado sale; al pasar la fecha se oculta sin que nadie haga nada; la cita confirmada sigue |
| 3 | «Abogado» se carga apagado; encenderlo pide `cat:encender` y motivo |
| 4 | $0 sin `is_free` no sale; con `is_free` sale con «Gratis» y se reserva; nadie más que el negocio lo pone |
| 5 | El control se lee de la plantilla: cambiarlo afecta a los servicios ya agregados |
| 6 | Encender Hogar no oculta ni cambia nada de los negocios que ya estaban |
| 7 | Un artículo 21+ no se puede bajar de edad desde el panel ni pedir sin el control de edad |
| 8 | Un estado sin regla de impuesto no cobra una tasa inventada; el recibo dice la que se aplicó |
| 9 | Cargar dos veces no duplica; lo corregido en el Super Admin no lo pisa la recarga |

## Piezas y modelos
Parte 1: **R1** base y motor de permisos (Opus) → **R2** predicado común, panel, alta y Gratis (Opus) → **R3** Super Admin (controles, permisos por estado, cola) y ficha (Opus: permisos) → **R4** generador y carga de Hogar, Fiestas e Iglesias (Sonnet).
Parte 2: **R5** edad, alcohol, alérgenos y unidad (Opus) ∥ **R6** impuesto por clase (Opus, dinero) → **R7** carga de Comida, Mercados y Tiendas (Sonnet). Revisión de dos miradas al final de cada parte.
**Costo:** parte 1, 1,5 a 2 días; parte 2, 1,5 a 2 días.

## No entra
Formas de cobro nuevas (CA-7b, por carriles), cobrar con EBT, los cinco interruptores de DI y el barrido de textos de PA (mandato «Reglas por estado»).
