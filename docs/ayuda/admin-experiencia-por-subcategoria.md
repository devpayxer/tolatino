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

## Revisar una categoría cargada y apagada
La lista de una categoría se carga **apagada**: ningún negocio ni cliente ve nada nuevo, y el equipo la revisa entera aquí antes de encenderla. Hoy están así:

| Categoría | Familias | Subcategorías con experiencia | Sugeridos | Apagados por permiso | Apagados hasta que los revise un abogado |
|---|---|---|---|---|---|
| Hogar | 10 | 58 | 586 | 7 | 0 |
| Belleza | 9 | 33 | 396 | 13 | 63 |
| Fiestas | 10 | 56 | 540 | 5 | 9 |
| Iglesias | 9 | 43 | 360 | 0 | 4 |

En **Fiestas** además hay 3 subcategorías enteras en permiso: Brincolines e inflables (inspección de inflables), Fotografía con dron (certificado de piloto de
dron FAA) y Limosina y party bus (permiso de transporte de pasajeros). Empieza a pedirse **al encender la categoría**: lo que un
negocio ya tenía publicado ahí sigue; lo que publique después no sale sin ese permiso verificado. Las 45 **visitas** de Fiestas solo se venden cuando el
negocio las marca «Gratis» o les pone precio.

En **Belleza** hay 5 subcategorías enteras que revisa un abogado (la 22, 31, 33, 36 y 40 de la lista) y una que pide permiso entera (la 35, maquillaje permanente). Las cinco se quedan apagadas aunque se encienda la categoría,
cada una con su motivo.

1. En Catálogo abre la categoría. La nota **Cargada y apagada** lo dice; debajo están sus **Familias** y, en **Sugeridos apagados**, los que no se pueden encender
   todavía, cada uno con el permiso que pide y el motivo.
2. En la lista de subcategorías, cada una dice cuántos servicios sugeridos tiene, cuántos apagados y su familia. Abre **Experiencia y servicios** para ver cómo se
   comporta y sus sugeridos en orden, con su sección.
3. Toca **Ver** en un sugerido para leerlo entero: qué es, cómo se cobra, cuánto dura, las preguntas al cliente, sus opciones, cómo lo buscan, sus marcas y su aviso.
4. Cuando esté bien, un Admin la enciende con el interruptor. Apagada se revisa; se edita al encenderla.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| La categoría no tiene ninguna familia encendida | No enciende: «Para encenderla hace falta al menos una familia encendida.» |
| Tiene familias pero ningún perfil | No enciende: «Para encenderla hace falta al menos una subcategoría con su experiencia (perfil) que esté encendida.» |
| Sus perfiles están solo en subcategorías quitadas o fusionadas | No enciende, con el mismo mensaje: un perfil en una subcategoría que no se ve no cuenta. |
| Tiene familia y perfil | Enciende. La auditoría guarda antes y después, las familias, los perfiles, los negocios de la categoría y cuántos tienen servicios del catálogo. |
| La apagas | Se apaga aunque haya negocios con servicios del catálogo. **Nada se borra**: perfiles, sugeridos y lo que cada negocio creó se quedan, y la página vuelve a lo de antes. Lo que salió del catálogo y sigue **sin precio** tampoco sale ni se reserva con la categoría apagada. La auditoría guarda el conteo. |
| La categoría está cargada y apagada | Todo sigue igual para sus negocios y clientes: ficha, lista, Buscar, panel y «Publica tu negocio». Solo el equipo la ve. |
| La enciendes | Cambian el botón de la tarjeta en la lista, los chips de familia, las especialidades de la ficha, los sugeridos del panel, «Publica tu negocio» (deja su lista con precios de ejemplo) y Buscar encuentra por sus otros nombres lo que un negocio agregue de los sugeridos. **No cambian** los servicios que ya tiene cada negocio, sus precios, sus citas, sus urgencias ni sus cotizaciones. |
| La categoría tiene **subcategorías que piden permiso** | Salen en su lista, con qué permiso piden y en qué estados se puede comprobar. Con la categoría apagada no se pide a nadie; empieza al encenderla, y la hoja avisa de cuántas quedan sin regla en ningún estado. |
| La categoría tiene **subcategorías que revisa un abogado** | Salen en la misma lista (**SUBCATEGORÍAS CON CONTROL**) con su motivo. Al encender la categoría se quedan fuera: ningún negocio las agrega, ni sus sugeridos, y lo nuevo no sale ni se reserva. Lo publicado antes sigue. |
| Un sugerido dice **Pide permiso** | Se enciende solo si su permiso tiene una regla de algún estado (Catálogo › Permisos por estado, `admin-permisos-por-estado`). Encendido, solo lo ofrece quien tiene el permiso verificado y vigente. |
| Un sugerido dice **Lo revisa un abogado** | Está apagado hasta que se revise. |
| Un negocio publica algo en una subcategoría que pide permiso entera (Fiestas) | No sale en su página, en la lista ni en Buscar, y no se reserva, hasta que tenga ese permiso verificado. Lo publicado antes sigue (sin plazo mientras el fundador no ponga uno). |
| Iglesias: un sugerido gratis o con donativo | Se agrega sin precio y sin vender; sale cuando el negocio lo marca «Gratis» o pone el donativo. |
| Un sugerido trae opciones (por ejemplo, tamaño de la casa) | Se guardan en la lista y se ven en **Ver**. No se copian al servicio del negocio hasta que él pueda ponerle precio a cada una. |
| Tu rol edita el catálogo pero no tiene cat/encender | Dice «Tu rol no enciende el catálogo ni cambia el tipo de negocio: lo hace un Admin.» El servidor lo rechaza igual si se intenta por otro lado. |
| Dos personas tocan la misma categoría a la vez | La categoría se bloquea mientras se comprueba: la segunda ve el estado ya cambiado. |

## Preguntas frecuentes
**¿De dónde salen los perfiles?** De la lista de la categoría que aprueba el fundador (el archivo del catálogo) y de **Experiencia y servicios** de cada subcategoría, una vez encendida.
**¿Por qué hay sugeridos apagados en una lista nueva?** Porque la ley de algunos estados pide una licencia para ese trabajo. En Hogar son 7: fertilización de césped, limpieza de piscina verde, retiro de electrodomésticos viejos y cuatro de cámaras y timbre con video.
**Si se vuelve a cargar la lista, ¿se pierde lo que corregí?** No. La carga solo agrega lo que falta: lo que cambiaste o apagaste se queda.
**¿Y los presupuestos gratis?** Los pone cada negocio: en una visita o un presupuesto de Hogar enciende **Gratis** y sale con esa palabra. A $0 sin esa marca no sale, y ni el alta ni un sugerido la ponen solos.
**¿Por qué un plan encendido no se le sugiere a ningún negocio?** Porque no es de una vez al mes. Al abrirlo, **CADA CUÁNTO** dice su frecuencia y «todavía no se ofrece». En Hogar son 16 de 19: cada semana, cada dos semanas, varias veces por semana, cada tres meses, dos veces al año o por nevada. Tampoco salen en la página ni se contratan.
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

### Review a category that is loaded and off
A category’s list is loaded **off**: no business or customer sees anything new, and the team reviews all of it here before turning it on. These are
loaded and off today:

| Category | Families | Subcategories with experience | Suggestions | Off: needs a permit | Off: needs a lawyer’s review |
|---|---|---|---|---|---|
| Home | 10 | 58 | 586 | 7 | 0 |
| Beauty | 9 | 33 | 396 | 13 | 63 |
| Parties | 10 | 56 | 540 | 5 | 9 |
| Churches | 9 | 43 | 360 | 0 | 4 |

In **Parties**, 3 whole subcategories also need a permit: Bounce house & inflatables (inflatable inspection), Drone photography (FAA remote pilot
certificate) and Limo & party bus (passenger transportation permit). It starts applying **when the category is turned on**: what a
business had already published there stays; what it publishes later does not show without that verified permit. The 45 Parties **visits** only sell once
the business marks them “Free” or sets a price.

In **Beauty**, 5 whole subcategories are under legal review (22, 31, 33, 36 and 40 on the list) and one needs a permit as a whole (35, permanent makeup). Those five stay off even when the category is on, each
with its reason.

1. In Catalog open the category. The **Loaded and off** note says so; below it are its **Families** and, under **Suggestions that are off**, the ones that can’t be
   turned on yet, each with the permit it needs and the reason.
2. In the subcategory list, each one says how many suggested services it has, how many are off and its family. Open **Experience and services** to see how it
   behaves and its suggestions in order, with their section.
3. Tap **View** on a suggestion to read all of it: what it is, how it is charged, how long it takes, the questions for the customer, its options, how people search for it, its marks and its notice.
4. When it looks right, an Admin turns it on with the switch. While off it is reviewed; it is edited once it is on.

### What happens in each case
| Case | What happens |
|---|---|
| The category has no family that is on | It doesn’t turn on: “Turning it on needs at least one family that is on.” |
| It has families but no profile | It doesn’t turn on: “Turning it on needs at least one subcategory with its experience (profile) that is on.” |
| Its profiles are only in removed or merged subcategories | It doesn’t turn on, with the same message: a profile in a subcategory nobody sees doesn’t count. |
| It has a family and a profile | It turns on. The audit log keeps before and after, families, profiles, the category’s businesses and how many have catalog services. |
| You turn it off | It turns off even if businesses have catalog services. **Nothing is deleted**: profiles, suggestions and what each business created stay, and the page goes back to how it was. What came from the catalog and still has **no price** does not show and cannot be booked while the category is off either. The audit log keeps the count. |
| The category is loaded and off | Everything stays the same for its businesses and customers: listing, category list, Search, panel and “List your business”. Only the team sees it. |
| You turn it on | These change: the card’s button in the list, the family chips, the specialties on the listing, the panel’s suggestions, “List your business” (it drops its list with sample prices), and Search finds by its other names whatever a business adds from the suggestions. These **don’t change**: the services each business already has, their prices, appointments, emergencies and quotes. |
| The category has **subcategories that need a permit** | They are listed with the permit they need and the states where it can be checked. While the category is off nobody is asked; it starts when you turn it on, and the sheet warns how many have no rule in any state. |
| The category has **subcategories under legal review** | They are in the same list (**SUBCATEGORIES WITH A CONTROL**) with their reason. When you turn the category on they stay out: no business can add them or their suggestions, and anything new doesn’t show and can’t be booked. What was listed before stays. |
| A suggestion says **Needs a permit** | It turns on only if its permit has a rule for some state (Catalog › Permits by state, `admin-permisos-por-estado`). Once on, only those with the permit verified and current can offer it. |
| A suggestion says **Under legal review** | It is off until it is reviewed. |
| A business publishes something in a subcategory that needs a permit as a whole (Parties) | It does not show on its page, in the list or in Search, and can’t be booked, until that permit is verified. What was published before stays (no deadline until the founder sets one). |
| Churches: a free or donation suggestion | It is added with no price and not for sale; it shows once the business marks it “Free” or sets the donation. |
| A suggestion has options (for example, home size) | They are saved in the list and show in **View**. They aren’t copied to the business’s service until the business can price each one. |
| Your role edits the catalog but lacks cat/encender | It says “Your role can’t turn the catalog on or change the business type: an Admin does it.” The server rejects it anyway if tried another way. |
| Two people touch the same category at once | The category is locked while it is checked: the second one sees the state already changed. |

### FAQ
**Where do profiles come from?** From the category list the founder approves (the catalog file) and from each subcategory’s **Experience and services**, once it is on.
**Why are some suggestions off in a new list?** Because some states require a license for that work. Home has 7: lawn fertilizing, green pool cleaning, old appliance removal and four about cameras and video doorbells.
**If the list is loaded again, do I lose what I corrected?** No. Loading only adds what is missing: what you changed or turned off stays.
**What about free estimates?** Each business sets them: on a Home visit or estimate it turns on **Free** and it shows with that word. At $0 without that mark it doesn’t show, and neither signup nor a suggestion sets it on its own.
**Why is a plan that is on not suggested to any business?** Because it is not once a month. When you open it, **HOW OFTEN** gives its frequency and “not offered yet”. In Home that is 16 of 19: weekly, every two weeks, several times a week, every three months, twice a year or per snowfall. They do not show on the page or get signed up either.
**Does turning it off delete anything?** No. It can be turned on again and everything stays as it was.
**Who can grant cat/encender?** Today only the Admin role has it.
