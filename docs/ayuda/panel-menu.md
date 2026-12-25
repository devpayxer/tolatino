# Panel: Lo que vendes › Menú · Dashboard: What you sell › Menu

_Pantallas: `/panel/{negocio}/vendes` y `/panel/{negocio}/vendes/menu` (Panel negocio v2 · DASH-MODULOS y Menú), teléfono y escritorio. Comida y
Bebidas. Lo que ve el cliente y cómo pide: `docs/ayuda/pedir-comida.md`. Versión: 6 nov 2026. Audiencia: negocio. Tema: panel._

## Qué hace
El dueño (o quien tenga acceso a «Lo que vendes») arma su carta:
- **Platos:** buscar, filtrar (todos, agotados, solo catálogo, para completar), interruptor de disponible en cada plato
  («Agotado hoy · vuelve mañana» o «Hasta que lo active»), ordenar dentro de la categoría y **Seleccionar** varios para
  agotar hoy, activar, mover de categoría, cambiar el precio (+5 %, +10 %, +$0.50, +$1, −$1; redondea a $0.25), dónde se
  pide (delivery y recoger, solo recoger, solo catálogo) o quitar.
- **Categorías:** en el orden del menú, mostrar u ocultar (sus platos no se borran), horario propio (p. ej. Almuerzo
  11 AM–4 PM), quitar (sus platos pasan a otra).
- **Opciones:** grupos reutilizables (Elige la carne, Tamaño, Agrégale): obligatorio u opcional, hasta cuántas, cuánto
  suma cada opción, en qué platos se usa, agotar una opción.
- **Inventario:** lo agotado ahora (platos y opciones), lo que se cuenta («cuenta del día» que vuelve cada mañana a las
  6 AM, o «cantidad en stock»), − / + y al llegar a 0 se agota solo, y el aviso de pocos.
- **Horarios:** pausar pedidos en línea (15 min, 30 min, 1 hora, resto del día), tiempo extra de cocina, último pedido
  antes de cerrar y lo que tiene horario propio. En un mercado vale igual: con la pausa puesta o con «Cerrar por hoy» no entra ningún pedido (tampoco
  para mañana) y el cliente lo lee antes de enviar; el tiempo extra corre la primera hora que se le ofrece.
- **Cada plato:** vista previa «Así se ve en tu menú», hasta 5 fotos (subir o elegir de la galería), nombre y
  descripción en español e inglés, categoría, precio, impuesto (con la tasa de tu ciudad o exento; si tu categoría ya tiene sugeridos, eliges **qué es** y sale su tasa), opciones,
  disponibilidad, inventario, máximo por pedido, delivery / pickup, alergias y dieta (qué lleva, qué no lleva
  y qué no has dicho), tiempo extra de cocina y «Fijar en Populares». Duplicar o quitar.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| «Agotado hoy» | Vuelve solo a las 6 AM del día siguiente. «Hasta el viernes»: el viernes a las 6 AM. «Hasta que lo actives»: hasta que lo actives. |
| Cuenta del día llega a 0 | Se agota solo; a las 6 AM vuelve a su número. |
| Lo que suma una opción pasa de $1,000 o es menos de $0 | No se guarda y te dice el límite. |
| Quitar un plato o una categoría | No se borra: deja de salir. Los pedidos ya hechos conservan su copia. |
| To’Latino oculta un plato o pausa el Menú o los pedidos | El dueño ve el aviso con el motivo arriba del menú y la etiqueta «OCULTO POR TO’LATINO» en el plato. |
| Free | Se ven 5 platos en la página y hasta 10 pedidos en línea al mes. |
| Sin acceso a «Lo que vendes» | «Sin acceso a esta área». |
| El Menú tiene platos y está encendido | El módulo dice «EN TU PÁGINA»: la pestaña Menú sale en tu página (Pro) o 5 platos en el Resumen (Free). |
| Llega un pedido | Sale en **Hoy · Esperan tu respuesta** con el número, quién, cuántos artículos, total y «antes de las X». Lo aceptas o lo rechazas desde ahí (ver `panel-pedidos.md`); si nadie contesta en 10 min, queda SIN RESPUESTA y no se cobra nada. |
| Un pedido descuenta inventario | La cuenta del día o el stock bajan al enviar el pedido; en 0 el plato se agota solo. |

Cada cambio queda en la auditoría.

**El techo de Free** (los 10 pedidos, citas o solicitudes en línea al mes) es el de hoy: To'Latino lo fija en su Configuración y la pantalla siempre dice el que vale en ese momento.

## Preguntas frecuentes
**¿Escribo los centavos con punto o con coma?** Como quieras: «12.50» y «12,50» son $12.50, y debajo sale «Se lee $12.50». Si escribes «1.250», te pregunta si es 1.25 o 1,250.

**¿Por qué me pide confirmar un precio?** Porque cambia diez veces o más (de $12.75 a $127.50, por ejemplo): te enseña el antes y el después. Toca **Sí, guardar** o **Corregir**.

**¿Qué pongo en «Alergias y dieta»?** De cada alérgeno dices si el plato lo lleva o no lo lleva. Lo que no toques sale en tu página como «el negocio no lo ha dicho»: nunca lo ponemos como «no lleva» por ti. Marca «no lleva» solo si estás seguro, también de lo que se cocina al lado.

**¿Y si el alérgeno viene en una opción?** Ábrela en **Opciones** y dilo ahí, en «Alergias y dieta de esta opción». Cuando el cliente la elige, su hoja le avisa.

**¿Puedo no atender peticiones de alergia?** Sí. Cuando veas **Peticiones de alergia** en Horarios, elige **No las atiendo**: al pagar, el cliente lee que no las atiendes y que te llame. Si no tocas nada, las atiendes.

**¿Por qué no me deja guardar?** Porque algo se contradice, por ejemplo un plato vegano que lleva lácteos. El aviso dice qué corregir.

**¿Puedo vender un combo?** Los combos y la lectura del menú por foto se encienden por etapas: si no ves la fila **Combo** en Más ajustes del plato, todavía no está. Cuando esté (plan Pro), abres un plato, tocas **Volverlo un combo** y armas sus partes: qué platos se eligen, cuántos y cuánto suma cada uno. Cada parte usa su propio inventario.

**¿Pueden pasar mi menú de una foto?** Cuando veas **Leer tu menú de una foto** en Platos, mandas de 1 a 6 fotos y sale un borrador que tú revisas. Nada sale en tu página hasta que lo publiques, y nunca adivina alergias: esas las dices tú.

**¿Qué pasa con las fotos cuando escondo algo?** Si escondes un artículo o tu negocio deja de verse, sus fotos dejan de ser públicas en unos minutos: la foto deja de verse también en los pedidos de quien ya lo compró. Tú las sigues viendo en tu panel. Al volver a mostrarlo, vuelven solas.

**¿Cambiar un precio cambia los pedidos que ya tengo?** No. Cada pedido guarda el precio con el que se hizo.

**¿Me llega el SMS de «quedan pocos»?** La preferencia queda guardada; el SMS llega con las notificaciones.

**¿Hay un botón para traducir el menú?** No: escribe el inglés tú o déjalo vacío (en inglés se ve el español).

## English

### What it does
The owner (or whoever has access to «What you sell») builds their menu:
- **Items:** search, filter (all, sold out, catalog only, to complete), an available switch on each item («Sold out today · back tomorrow» or
  «Until I turn it on»), reorder within the category, and **Select** several to sell out today, turn on, move to a category, change the price (+5 %,
  +10 %, +$0.50, +$1, −$1; rounds to $0.25), where it is ordered (delivery and pickup, pickup only, catalog only) or remove.
- **Categories:** in menu order, show or hide (their items are not deleted), their own hours (e.g. Lunch 11 AM–4 PM), remove (their items move to
  another).
- **Options:** reusable groups (Choose the meat, Size, Add-ons): required or optional, up to how many, how much each option adds, which items use
  it, sell out an option.
- **Stock:** what is sold out now (items and options), what is counted («daily count» that comes back every morning at 6 AM, or «stock quantity»),
  − / + and at 0 it sells out by itself, and the low-stock notice.
- **Hours:** pause online orders (15 min, 30 min, 1 hour, rest of the day), extra kitchen time, last order before closing and whatever has its own
  hours. In a market it works the same: while paused or after “Close for today” no order comes in (not even for
  tomorrow) and the client reads it before sending; extra time moves the first time offered.
- **Each item:** a «This is how it looks on your menu» preview, up to 5 photos (upload or pick from the gallery), name and description in Spanish
  and English, category, price, tax (your city’s rate or exempt; once your category has suggestions, you choose **what it is** and its rate shows), options, availability, stock, maximum per order, delivery / pickup, allergies and diet
  (what it contains, what it is free of and what you haven't said), extra kitchen time and «Pin to Popular». Duplicate or
  remove.

### What happens in each case
| Case | What happens |
|---|---|
| «Sold out today» | It comes back by itself at 6 AM the next day. «Until Friday»: Friday at 6 AM. «Until you turn it on»: until you turn it on. |
| The daily count reaches 0 | It sells out by itself; at 6 AM it goes back to its number. |
| What an option adds is over $1,000 or under $0 | It is not saved and tells you the limit. |
| Remove an item or a category | It isn't deleted: it stops showing. Orders already placed keep their copy. |
| To'Latino hides an item or pauses the Menu or orders | The owner sees the notice with the reason above the menu and the label «HIDDEN BY TO'LATINO» on the item. |
| Free | 5 items show on the page and up to 10 online orders a month. |
| No access to «What you sell» | «No access to this area». |
| The Menu has items and is on | The module says «ON YOUR PAGE»: the Menu tab shows on your page (Pro) or 5 items in the Overview (Free). |
| An order arrives | It shows in **Today · Awaiting you** with the number, who, how many items, total and «before X». You accept or decline it from there (see `panel-pedidos.md`); if nobody answers in 10 min, it becomes NO ANSWER and nothing is charged. |
| An order deducts stock | The daily count or the stock goes down when the order is sent; at 0 the item sells out by itself. |

Every change is recorded in the audit.

**The Free ceiling** (the 10 orders, appointments or requests online a month) is today's: To'Latino sets it in its Settings and the screen always
shows the one in force at that moment.

### FAQ
**Do I type cents with a point or a comma?** Either way: “12.50” and “12,50” are $12.50, and “Reads as $12.50” shows below. If you type “1.250”, it asks whether it is 1.25 or 1,250.

**Why does it ask me to confirm a price?** Because it changes ten times or more (from $12.75 to $127.50, for example): it shows the before and after. Tap **Yes, save** or **Fix it**.

**What do I put in “Allergies and diet”?** For each allergen you say whether the item contains it or is free of it. What you leave untouched shows on your page as “the business hasn't said”: we never mark it as free of it for you. Mark “free of” only if you are sure, including what is cooked next to it.

**What if the allergen comes in an option?** Open it in **Options** and say it there, under “Allergies and diet of this option”. When the customer picks it, their sheet warns them.

**Can I choose not to take allergy requests?** Yes. When you see **Allergy requests** in Hours, choose **I don’t take them**: at checkout the client reads that you don’t take them and to call you. If you change nothing, you take them.

**Why can't I save?** Because something contradicts itself, for example a vegan item that contains dairy. The notice says what to fix.

**Can I sell a combo?** Combos and reading your menu from a photo are turned on in stages: if you don't see the **Combo** row in the dish's More settings, it isn't available yet. Once it is (Pro plan), open a dish, tap **Turn it into a combo** and build its parts: which dishes can be picked, how many and what each one adds. Each part uses its own stock.

**Can you copy my menu from a photo?** When you see **Read your menu from a photo** in Items, send 1 to 6 photos and you get a draft to check. Nothing shows on your page until you publish it, and it never guesses allergies: you say those yourself.

**What happens to the photos when I hide something?** If you hide an item or your business stops showing, its photos stop being public within minutes: the photo also stops showing in the orders of people who already bought it. You still see them in your panel. Show it again and they come back on their own.

**Does changing a price change the orders I already have?** No. Each order keeps the price it was made with.

**Do I get the «running low» SMS?** The preference is saved; the SMS arrives with notifications.

**Is there a button to translate the menu?** No: write the English yourself or leave it empty (in English the Spanish shows).
