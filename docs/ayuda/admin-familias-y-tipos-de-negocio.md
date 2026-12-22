# Familias y tipos de negocio de una categoría · Families and business types of a category

_Pantallas: Super Admin › Catálogo › una categoría › **FAMILIAS** y **TIPOS DE NEGOCIO** (`/admin/catalogo?c={categoría}`), teléfono y escritorio. Versión: 22 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Familias:** las formas de atender de una categoría (en Auto: Mecánica, Servicio rápido, A domicilio…). Cada experiencia (perfil) de una
  subcategoría elige una familia encendida de su categoría. Aquí se agregan, se renombran, se ordenan y se apagan. Cada fila dice su clave y cuántos
  perfiles la usan. **Nada se borra.**
- **Tipos de negocio:** deciden el flujo de cada negocio (qué se le pide, cómo se reserva), por ejemplo en Noche: Discoteca, Salsa y bachata, Bar…
  Vienen cargados con la base; aquí se renombran, se ordenan y se apagan. **No se inventan claves**: las claves son las que entienden los flujos.
  Cada fila dice cuántas subcategorías lo tienen, cuántos negocios lo tienen forzado y si es el **por defecto** (el que toma un negocio cuando
  ninguna de sus subcategorías tiene uno propio).
- **El tipo de cada subcategoría:** en la lista de subcategorías, **Tipo de negocio** (solo Admin, permiso cat/encender). La subcategoría muestra su
  tipo junto a su nombre. **Agregar subcategoría** pide el tipo cuando la categoría tiene tipos (viene marcado el por defecto).

Agregar, renombrar, ordenar y apagar piden editar el catálogo; cambiar el tipo de una subcategoría pide cat/encender. Todo pide motivo y queda en la auditoría.

## Cómo se usa
1. **Agregar familia:** escribe el nombre en español y, después de «/», en inglés (2 a 40 letras cada uno). La clave sale del nombre en español
   (minúsculas, números y «_») y no cambia al renombrar.
2. **Renombrar** (familia o tipo): el mismo formato «Nombre / Name». La clave y el flujo no cambian.
3. **Subir** y **Bajar** cambian el orden en el que se ofrecen.
4. El interruptor de cada fila la apaga o la enciende.
5. **Tipo de negocio** de una subcategoría: elige uno de los tipos encendidos, escribe el motivo y toca **Cambiar el tipo**.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Agregas una familia con un nombre que ya existe | «Ya hay una familia con ese nombre en esta categoría (si está apagada, enciéndela).» |
| Dos personas agregan a la vez una familia con el mismo nombre | Entra una sola; la otra recibe el mismo aviso de arriba. |
| Alguien apaga un tipo justo mientras otra persona se lo pone a una subcategoría | No se guarda: «El tipo «…» no está encendido en esta categoría (lo acaban de apagar): elige otro.» Los avisos de la base salen en tu idioma. |
| Apagas una familia que usa algún perfil | No se apaga: «No se puede apagar: la usan N perfiles. Cámbialos de familia primero.» La base también lo impide. |
| Apagas el tipo por defecto | No se apaga: «Es el tipo por defecto de la categoría: no se apaga.» |
| Apagas un tipo que tienen subcategorías o negocios con el tipo forzado | No se apaga y dice cuántos lo tienen. |
| Cambias el tipo de una subcategoría | Los negocios que la tienen y no tienen el tipo forzado siguen el nuevo al momento. La auditoría guarda antes, después y cuántos negocios cambian de flujo. |
| Renombras una subcategoría | Su tipo no cambia (el tipo es un dato, no sale del nombre). |
| Tu rol no tiene cat/encender | No ves **Tipo de negocio**; el servidor lo rechaza igual. |

## Preguntas frecuentes
**¿Puedo crear un tipo nuevo?** No desde aquí: un tipo nuevo necesita su flujo. Se agrega con la base cuando llega ese flujo.
**¿Qué es el tipo forzado?** El que el equipo fija a un negocio en su ficha, por encima del de sus subcategorías.
**¿Se pueden borrar?** No. Se apagan y se vuelven a encender.

## English

### What it does
- **Families:** the ways a category serves (in Auto: Mechanic, Quick service, Mobile service…). Each subcategory’s experience (profile) picks a
  family that is on in its category. Here they are added, renamed, reordered and turned off. Each row shows its key and how many profiles use it.
  **Nothing is deleted.**
- **Business types:** they decide each business’s flow (what it asks, how booking works), e.g. in Nightlife: Nightclub, Salsa and bachata, Bar…
  They come loaded with the database; here they are renamed, reordered and turned off. **Keys are not invented**: they are the ones the flows know.
  Each row shows how many subcategories have it, how many businesses have it forced and whether it is the **default** (what a business takes when
  none of its subcategories has its own).
- **Each subcategory’s type:** in the subcategory list, **Business type** (Admin only, cat/encender permission). The subcategory shows its type
  next to its name. **Add subcategory** asks for the type when the category has types (the default comes selected).

Adding, renaming, reordering and turning off need catalog editing; changing a subcategory’s type needs cat/encender. Everything asks for a reason and
stays in the audit log.

### How to use it
1. **Add family:** write the name in Spanish and, after “/”, in English (2 to 40 letters each). The key comes from the Spanish name (lowercase,
   digits and “_”) and doesn’t change when renamed.
2. **Rename** (family or type): the same “Nombre / Name” format. The key and the flow don’t change.
3. **Up** and **Down** change the order they are offered in.
4. Each row’s switch turns it off or on.
5. A subcategory’s **Business type**: pick one of the types that are on, write the reason and tap **Change the type**.

### What happens in each case
| Case | What happens |
|---|---|
| You add a family with a name that already exists | “There is already a family with that name in this category (if it is off, turn it on).” |
| Two people add a family with the same name at once | Only one is added; the other gets the same notice as above. |
| Someone turns a type off right while someone else gives it to a subcategory | It isn’t saved: “The type “…” isn’t on in this category (it was just turned off): pick another one.” Database notices come in your language. |
| You turn off a family a profile uses | It stays on: “It can’t be turned off: N profiles use it. Move them to another family first.” The database also prevents it. |
| You turn off the default type | It stays on: “It is the category’s default type: it can’t be turned off.” |
| You turn off a type that subcategories or businesses with a forced type have | It stays on and says how many have it. |
| You change a subcategory’s type | Businesses that have it and no forced type follow the new one right away. The audit log keeps before, after and how many businesses change flow. |
| You rename a subcategory | Its type doesn’t change (the type is data, not taken from the name). |
| Your role lacks cat/encender | You don’t see **Business type**; the server rejects it anyway. |

### FAQ
**Can I create a new type?** Not from here: a new type needs its flow. It is added with the database when that flow arrives.
**What is a forced type?** The one the team sets on a business in its listing, above its subcategories’ type.
**Can they be deleted?** No. They are turned off and on again.
