# Experiencia por subcategoría de una categoría · Experience by subcategory of a category

_Pantallas: Super Admin › Catálogo › una categoría › **EXPERIENCIA POR SUBCATEGORÍA** (`/admin/catalogo?c={categoría}`), teléfono y escritorio. Versión: 22 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
Cada categoría tiene un interruptor **Experiencia por subcategoría**. Encendida, cada subcategoría con su experiencia (perfil) usa su propio botón, sus
formas de cobrar y sus sugeridos, en la página, en el panel y en «Publica tu negocio», y lo que sale de un sugerido no se vende sin precio. Apagada, la
categoría se comporta como siempre. La fila dice si está encendida, cuántas familias encendidas tiene y cuántos perfiles las usan.

Encenderla o apagarla pide el permiso **cat/encender**, que solo tiene el rol Admin (es más fuerte que editar el catálogo: cambia el flujo de negocios
que ya publicaron).

## Cómo se usa
1. En Catálogo, abre la categoría y baja a **EXPERIENCIA POR SUBCATEGORÍA**.
2. Toca el interruptor. La hoja dice a cuántos negocios de la categoría afecta.
3. Escribe el motivo y toca **Encender** (o **Apagar**). Queda en el historial de la categoría.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| La categoría no tiene ninguna familia encendida | No enciende: «Para encenderla hace falta al menos una familia encendida.» |
| Tiene familias pero ningún perfil | No enciende: «Para encenderla hace falta al menos una subcategoría con su experiencia (perfil) que esté encendida.» |
| Sus perfiles están solo en subcategorías quitadas o fusionadas | No enciende, con el mismo mensaje: un perfil en una subcategoría que no se ve no cuenta. |
| Tiene familia y perfil | Enciende. La auditoría guarda antes y después, las familias, los perfiles, los negocios de la categoría y cuántos tienen servicios del catálogo. |
| La apagas | Se apaga aunque haya negocios con servicios del catálogo. **Nada se borra**: perfiles, sugeridos y lo que cada negocio creó se quedan, y la página vuelve a lo de antes. Lo que salió del catálogo y sigue **sin precio** tampoco sale ni se reserva con la categoría apagada. La auditoría guarda el conteo. |
| Tu rol edita el catálogo pero no tiene cat/encender | Dice «Tu rol no enciende el catálogo ni cambia el tipo de negocio: lo hace un Admin.» El servidor lo rechaza igual si se intenta por otro lado. |
| Dos personas tocan la misma categoría a la vez | La categoría se bloquea mientras se comprueba: la segunda ve el estado ya cambiado. |

## Preguntas frecuentes
**¿De dónde salen los perfiles?** De la lista de la categoría que aprueba el fundador (el archivo del catálogo) y de **Experiencia y servicios** de cada subcategoría, una vez encendida.
**¿Apagar borra algo?** No. Se puede volver a encender y todo sigue como estaba.
**¿Quién puede dar cat/encender?** Hoy solo lo tiene el rol Admin.

## English

### What it does
Each category has an **Experience by subcategory** switch. When on, each subcategory with its experience (profile) uses its own button, ways to charge
and suggestions on the page, in the panel and in “List your business”, and anything that comes from a suggestion doesn’t sell without a price. When
off, the category behaves as always. The row says whether it is on, how many families are on and how many profiles use them.

Turning it on or off needs the **cat/encender** permission, which only the Admin role has (it is stronger than editing the catalog: it changes the flow
of businesses already listed).

### How to use it
1. In Catalog, open the category and scroll to **EXPERIENCE BY SUBCATEGORY**.
2. Tap the switch. The sheet says how many businesses in the category it affects.
3. Write the reason and tap **Turn on** (or **Turn off**). It stays in the category’s history.

### What happens in each case
| Case | What happens |
|---|---|
| The category has no family that is on | It doesn’t turn on: “Turning it on needs at least one family that is on.” |
| It has families but no profile | It doesn’t turn on: “Turning it on needs at least one subcategory with its experience (profile) that is on.” |
| Its profiles are only in removed or merged subcategories | It doesn’t turn on, with the same message: a profile in a subcategory nobody sees doesn’t count. |
| It has a family and a profile | It turns on. The audit log keeps before and after, families, profiles, the category’s businesses and how many have catalog services. |
| You turn it off | It turns off even if businesses have catalog services. **Nothing is deleted**: profiles, suggestions and what each business created stay, and the page goes back to how it was. What came from the catalog and still has **no price** does not show and cannot be booked while the category is off either. The audit log keeps the count. |
| Your role edits the catalog but lacks cat/encender | It says “Your role can’t turn the catalog on or change the business type: an Admin does it.” The server rejects it anyway if tried another way. |
| Two people touch the same category at once | The category is locked while it is checked: the second one sees the state already changed. |

### FAQ
**Where do profiles come from?** From the category list the founder approves (the catalog file) and from each subcategory’s **Experience and services**, once it is on.
**Does turning it off delete anything?** No. It can be turned on again and everything stays as it was.
**Who can grant cat/encender?** Today only the Admin role has it.
