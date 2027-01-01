globalThis.IDI = 'es'; const EN = {}, FR = [], memoT = new Map(), yaEn = new Set(); const ya = (x) => { yaEn.add(x); return x; };
function tr(x) { if (globalThis.IDI !== 'en' || typeof x !== 'string' || !/[a-záéíóúñ]{2}/i.test(x)) return x; const c = x.trim(); if (yaEn.has(c)) return x; if (memoT.has(x)) return memoT.get(x); let r = EN[c]; if (r === undefined) for (const [re, f] of FR) { const m = re.exec(c); if (m) { r = f(...m.slice(1).map((z) => (z === c ? z : tr(z)))); break; } } if (r === undefined) { (globalThis.FALTA ??= new Set()).add(c); r = c; } r = x.replace(c, () => r); memoT.set(x, r); return r; }
/* igual en los dos idiomas: nombres de personas, platos y direcciones */
for (const x of 'Miguel|María|Carmen|Luis|Yudelka|Family combo|Altagracia R.|Altagracia Reyes|Carmen D.|Carmen Díaz|José|José P.|José Peralta|Juan Peña|Luis T.|Luis Tavárez|María G.|María Guzmán|Miguel S.|Miguel Santana|Milagros T.|Rosa|Rosa M.|Rosa Mercado|Yoel Abreu|Yokasta|Yudelka M.|Yudelka Mota|Altagracia|Ana R.|Ana Belliard|Manuel Ortiz|Sabor Dominicano|Chivo guisado|Flan de leche|La bandera|Maduros|Mofongo|Morir soñando|Pescado frito|Pica pollo|Tostones|Tres leches|DoorDash|Delivery|General|English|Español|Ticket|Error|Free|Pro|58 W Diamond Ave|930 Peace St|701 N Wyoming St, Apt 2|214 E Broad St'.split('|')) EN[x] = x;
const PARES = `A qué hora empieza tu día|When your day starts
Envío por distancia|Delivery by distance
Estaciones y sus platos|Stations and their items
listos|ready
preparando|preparing
en camino|on the way
Combo familiar|Family combo
Abierto|Open
Acompañantes|Sides
Agotado hoy|Sold out today
Agregar|Add
Agregar función|Add a feature
Agregar plato|Add item
Agregar tramo|Add a range
Alergia: maní. Que no toque nada.|Allergy: peanuts. No contact with anything.
Apagado|Off
Aparte|Listed apart
Ayer|Yesterday
Ayuda|Help
Bebidas|Drinks
Bien crujiente|Extra crispy
Sin cilantro, por favor|No cilantro, please
Busca por el nombre, como sale en el pedido.|Search by name, as it shows on the order.
Buscar a alguien que no está|Search for someone who isn’t there
Buscar por nombre|Search by name
Buscar y ordenar|Search and sort
Cada estación ve solo sus platos y marca lo que terminó. Sin Pro, la cocina sigue viendo los pedidos enteros.|Each station sees only its items and marks what’s done. Without Pro, the kitchen still sees whole orders.
Cada plato va a una, y cada una ve solo lo suyo. Lo que no tiene estación va a General.|Each item goes to one, and each one sees only its own. Items without a station go to General.
Cada uno con su precio y su mínimo|Each with its own price and minimum
Cambiar|Change
Cambiar el nombre|Rename
Cambiar la foto|Change photo
Cambiar un tramo|Change a range
Cancelado|Canceled
Cancelar pedido|Cancel order
Cargo de To’Latino|To’Latino fee
Cargos|Fees
Cerrar|Close
Cierre del día|End of day
Clientes|Customers
Cobrado|Charged
Cobrar en efectivo|Collect in cash
Cobrar según la distancia|Charge by distance
Cobros|Payments
Cocina|Kitchen
Comida|Food
Comida: lo que usa el negocio|Food: what the business uses
Comisión|Commission
Comisión que vuelve|Commission returned
Como lo hace hoy: empieza con los suyos|As it works today: starts with their own
Como lo tienes hoy, apagado|As you have it today, off
Comparado con los 7 de antes|Compared with the 7 before
Con pollo, aguacate|With chicken, avocado
Con tarjeta|By card
Con un nombre que ya existe: error|With a name already in use: error
Con un tope puesto de antes: se puede quitar|With a limit set earlier: it can be removed
Crea tu primera estación|Create your first station
Crear estaciones|Create stations
Cualquier fecha de antes|Any earlier date
Cuando aceptes un pedido, sale aquí.|When you accept an order, it shows here.
Cuando cierres un pedido, sale aquí.|When you complete an order, it shows here.
Cuando entregues tu primer pedido, sale aquí.|When you complete your first order, it shows here.
Cuando entre un plato suyo, sale aquí.|When one of its items comes in, it shows here.
Cuando se acaba|When it runs out
Cuándo y cómo te compran|When and how people order
Cuánto suma|Extra cost
Cómo te compran|How people order
De qué estación sale|Which station makes it
De tu equipo, disponible|From your team, available
De tu equipo, no está trabajando|From your team, not working
De tu equipo. Para recoger da el código 4821.|From your team. Pickup code 4821.
Delivery con propina, pagado con tarjeta|Delivery with a tip, paid by card
Descripción|Description
Descuentos|Discounts
Desde el pedido|From the order
Desde el plato|From the item
Deshacer|Undo
Devuelto|Refunded
Dibujo para aprobar|Drawing to approve
Dice cuánto cobrar|Says how much to collect
Disponible|Available
DoorDash de respaldo|DoorDash as backup
Día|Day
Dónde sale|Where it shows
El cierre del día sí lo tiene|End of day is still included
El cierre, con dueño nuevo|End of day, with a new owner
El domingo no abres|You’re closed on Sunday
El sábado, con todo|Saturday, with everything
Empezar de nuevo|Start over
En Menú, Cocina|In Menu, Kitchen
En camino|On the way
En efectivo|In cash
En el local|At the restaurant
En total|Total
Encargos|Advance orders
Entre pedidos|Between orders
Entregado|Delivered
Equipo|Team
Error: hasta 300 letras|Error: up to 300 characters
Error: toca «Hecho» en el primero|Error: tap “Done” on the first one
Es para otra persona|It’s for someone else
Escoge uno para que salga a tiempo.|Pick one so it leaves on time.
Escoges a la persona dentro de cada pedido.|You pick the person inside each order.
Escribir|Message
Escribirle|Message
Estaciones|Stations
Esto viene con Pro|This comes with Pro
Está listo|It’s ready
Extra de queso|Extra cheese
Falta quien lo lleve|Needs a driver
Fritura|Fryer
Fritura ve solo lo suyo|Fryer sees only its own
Fríos|Cold
Guisos|Stews
Gratis|Free
Guardar|Save
Guardar nota|Save note
Ha gastado|Spent
Hasta 5 tramos, en línea recta desde tu local.|Up to 5 ranges, in a straight line from your restaurant.
Hasta dónde llegas|How far you deliver
Hasta que lo prenda|Until I turn it on
Hecho|Done
Hoy|Today
Hoy, todavía abierto|Today, still open
Imprimir|Print
Impuesto|Tax
Informes|Reports
Inicio|Home
La bolsa lleva el nombre de quien la recibe|The bag carries the recipient’s name
La ficha con su nota|The profile with its note
La hoja de la bolsa|The bag sheet
La hoja de la cocina|The kitchen sheet
La hora en que te hicieron el pedido.|The time the order was placed.
La lista|The list
La nota va hasta 300 letras.|The note goes up to 300 characters.
La que más dinero enseña|The one that shows the most money
La ve tu equipo. Tu cliente no la ve en tu página, pero sale en el archivo de sus datos si lo pide.|Your team sees it. Your customer doesn’t see it on your page, but it’s in their data file if they ask for it.
Le gusta sin sal|Likes it without salt
Listos|Ready
Lleva el nombre de quien lo recibe, sin teléfono ni dirección.|Shows the recipient’s name, without phone or address.
Lo abierto no suma hasta que lo entregas.|Open orders don’t count until you complete them.
Lo que cobras por llevarlo|Your delivery fee
Lo que falta por entregar va aparte|What’s still open is listed apart
Lo que más pide|Orders most
Lo que pide, cada cuánto y cuánto gasta|What they order, how often and how much they spend
Lo que saca tu cocina en ese rato. Cuando se llena, tu cliente ve la primera hora con sitio antes de pagar.|What your kitchen can make in that time. When it’s full, your customer sees the first open time before paying.
Lo que se ve en Free|What Free shows
Lo que tiene contigo ahora|Open with you now
Lo que tiene que haber en la caja y lo que te entrega cada repartidor.|What should be in the register and what each driver hands you.
Lo que ve Manuel, de cocina|What Manuel, from the kitchen, sees
Lo que vendes antes de esa hora cuenta en la noche anterior.|Sales before that time count for the night before.
Lo que ya aceptaste no se mueve.|Orders you already accepted don’t move.
Los cinco tramos|All five ranges
Los platos que no tienen estación|Items without a station
Mensajes|Messages
Menú|Menu
Mi equipo reparte|My team delivers
Mi página|My page
Millas, precio y mínimo|Miles, price and minimum
Mira a qué hora, qué día y cómo te compran. El cierre del día lo tienes siempre.|See what time, what day and how people order. End of day is always included.
Más|More
Más gastado|Top spend
Más pedidos|Most orders
Más reciente|Most recent
Nada|None
Nada en la cocina|Nothing in the kitchen
Negocio con dueño nuevo|Business with a new owner
No caben más|No room for more
No está trabajando|Not working
No hay nada en la cocina|Nothing in the kitchen
No hay ventas en estas fechas|No sales on these dates
No lo recogieron y quedó pagado|Not picked up, stayed paid
Los dos montos no suman en lo vendido: ya están en lo cobrado con tarjeta.|Both amounts are left out of sales: they’re already in what was charged by card.
Nombre|Name
Nota para tu equipo|Note for your team
Nueva estación|New station
Nuevo tramo|New range
Nuevos|New
Ocho pantallas nuevas sobre tu panel aprobado. Toca una para verla; adentro todo se puede tocar.|Eight new screens on your approved dashboard. Tap one to see it; everything inside can be tapped.
Opciones que escoge el cliente|Options the customer picks
Opción|Option
Otro día|Another day
Paga en efectivo|Pays in cash
Pagado con tarjeta|Paid by card
Pagó con tarjeta|Paid by card
Pantalla final|Final screen
Pantalla por estación y tope cada 15 minutos.|Station screens and a limit every 15 minutes.
Para la bolsa|For the bag
Para la cocina|For the kitchen
Pedido mínimo|Minimum order
Pedidos|Orders
Pedidos cancelados|Canceled orders
Pedidos que no aceptaste|Orders you didn’t accept
Plancha|Grill
Platos|Items
Poner|Add
Poner el tope|Set the limit
Poner tope|Set limit
Por día|By day
Por día de la semana|By weekday
Por ejemplo, Fritura o Fríos. Mientras tanto, todo sale junto.|For example, Fryer or Cold. Until then, everything shows together.
Por hora|By hour
Por pedidos y por platos|By orders and by items
Postres|Desserts
Precio|Price
Preparando|Preparing
Propina|Tip
Propinas|Tips
Propinas que dejaron después|Tips left later
Puedes poner uno o los dos. Con los dos, cuenta el que se llene primero. Vacío es sin tope.|Set one or both. With both, whichever fills first counts. Empty means no limit.
Quitar|Remove
Quitar de mi página|Remove from my page
Quitar estación|Remove station
Quitar este tramo|Remove this range
Quitar una estación|Remove a station
Qué día vendes más|Which day you sell the most
Recoger|Pickup
Recoger o delivery|Pickup or delivery
Repartidor de To’Latino|To’Latino driver
Repartir los platos|Assign the items
Reseñas|Reviews
Salen los días desde que el negocio es tuyo.|Shows the days since the business became yours.
Salen los que te han comprado desde que el negocio es tuyo. Los de antes, con sus notas, no salen.|Shows people who ordered since the business became yours. Earlier ones, and their notes, don’t show.
Se canceló mientras lo hacían|Canceled while it was being made
Se paga en efectivo|Paid in cash
Si mi equipo no puede|If my team can’t
Si nadie de tu equipo lo toma en 3 minutos, lo lleva DoorDash.|If no one on your team takes it in 3 minutes, DoorDash delivers it.
Solo entrega tu equipo.|Only your team delivers.
Cada pedido lo lleva DoorDash. Tu equipo no reparte.|DoorDash delivers every order. Your team doesn’t.
Siempre|Always
Sin Pro|Without Pro
Sin clientes ni cobros|No customers or payments
Sin clientes todavía|No customers yet
Sin estaciones|No stations
Sin estaciones todavía|No stations yet
Sin nombre, teléfono ni precios.|No name, phone or prices.
Sin platos todavía|No items yet
Sin tope|No limit
Sin ventas|No sales
Solo sus días|Only their days
Sus platos pasan a General|Its items move to General
Sus últimos pedidos|Latest orders
Te queda|You keep
Toca los platos que salen de aquí.|Tap the items made here.
Todavía no está en tu ciudad|Not in your city yet
Todavía no tienes clientes|No customers yet
Todo|All
Todo sale junto|Everything shows together
Todo sale junto porque no tienes estaciones.|Everything shows together because you have no stations.
Todos los pedidos y lo que falta de cada uno|Every order and what’s left on each
Todos tus platos tienen estación|All your items have a station
Tope cada 15 minutos|Limit every 15 minutes
Tope puesto|Limit set
Trabajando ahora|Working now
Tramo más corto que el anterior|Range shorter than the one before
Tres tramos|Three ranges
Tu dinero|Your money
Tu día sigue abierto. Esto cambia con cada pedido.|Your day is still open. This changes with each order.
Tu plan|Your plan
Un combo, una alergia, sin nombre ni precios|A combo, an allergy, no name or prices
Un día sin ventas|A day without sales
Un negocio que empieza|A business just starting
Un número que no vale|A number that doesn’t work
Un solo precio|A single price
Una estación|One station
Una nota muy larga|A note that’s too long
Uno o los dos|One or both
Vacía|Empty
Vacío|Empty
Vendido|Sold
Ver Pro|See Pro
Ver el cierre|See end of day
Ver el cierre de hoy|See today’s end of day
Ver el ticket|See the ticket
Ver la lista|See the list
Ver otro día|See another day
Volver|Back
Volver a To'Latino|Back to To'Latino
Ya tienes los 5 tramos.|You have all 5 ranges.
Ya tienes una estación con ese nombre.|You already have a station with that name.
El nombre va de 2 a 24 letras.|The name goes from 2 to 24 characters.
Hasta 8 estaciones.|Up to 8 stations.
Ese pedido ya no está en la cocina.|That order is no longer in the kitchen.
«Ver el ticket», junto a «Escribirle»|“See the ticket”, next to “Message”
¿Hasta cuántas millas?|Up to how many miles?
Aquí se abre la ventana de imprimir|The print window opens here
Ahora escoge sus platos|Now pick its items
Guardado|Saved
Guardado. Ya sale en tu página|Saved. It’s on your page
Guardado. Tu cliente ya ve el precio nuevo|Saved. Your customer sees the new price
Nota guardada|Note saved
Quitaste la nota|Note removed
Quitaste ese tramo|Range removed
Tope guardado. Cuenta para los pedidos nuevos|Limit saved. It counts for new orders
Un solo precio para toda tu zona|A single price for your whole area
Agrega otro tramo para cobrar distinto|Add another range to charge differently
Escoge un día hasta hoy.|Pick a day up to today.
Todavía no lo usas|Not using it yet
Te espera|Waiting for you
Aceptar|Accept
Contestar|Reply
Escoger|Choose
Está listo|It’s ready
Ya salió|It left
No puedo|I can’t
Abrir|Open
Listo|Ready
Buenas tardes, Pedro|Good afternoon, Pedro
Reservaciones|Reservations
Fogón|Fogón
Te piden mesa y tú confirmas.|People ask for a table and you confirm.
Vende por fecha: pasteles, bandejas y comida de fin de semana.|Sell by date: cakes, trays and weekend food.
Estás al día. No hay nada esperando.|You’re all caught up. Nothing is waiting.
¿Hasta qué hora están abiertos hoy?|How late are you open today?
¿En cuánto está listo?|How soon will it be ready?
No hay nada pendiente|Nothing pending
Cuando alguien pida, sale aquí y suena tu teléfono.|When someone orders, it shows here and your phone rings.
Sale cuando lo aceptes|Shows when you accept it
Terminado|Completed
Esconder terminados|Hide completed
Cancelar y devolver|Cancel and refund
Decir que no|Say no
Escoge por qué.|Pick a reason.
Se acabó un producto|We ran out of an item
La cocina no da abasto|The kitchen can’t keep up
No hay quien lo entregue|No one to deliver it
Cierre imprevisto|Unexpected closing
Cobro por cobro|Payment by payment
El cliente pagó|The customer paid
Cargo de To’Latino al cliente|To’Latino fee to the customer
Llega a tu banco mañana, martes. Cuenta que termina en 4417.|Reaches your bank tomorrow, Tuesday. Account ending in 4417.
Hoy, pedido|Today, order
El sábado|Saturday
El viernes|Friday
Te quedan 12 días de Pro gratis|12 days of free Pro left
El 9 de enero pasas a Free, si no sigues con Pro. Nada se borra.|On January 9 you move to Free unless you stay on Pro. Nothing is deleted.
Seguir con Pro, $14.99 al mes|Stay on Pro, $14.99 a month
Sigues con Pro|You’re staying on Pro
El primer cobro es de $14.99, el 9 de enero, a tu Visa 4242.|The first charge is $14.99, on January 9, to your Visa 4242.
Mejor no seguir|Don’t continue
Listo. Hoy no se cobra nada|Done. Nothing is charged today
No se te va a cobrar|You won’t be charged
Lo que se ve de tu menú|What shows of your menu
Ventas por la app al mes|App sales per month
Sin límite|No limit
No|No
Sí|Yes
Novedades|News
Vacantes|Jobs
El Compa contesta por ti|El Compa replies for you
Estaciones de cocina|Kitchen stations
Responder|Reply
Muy bueno. Solo tardó un poquito.|Very good. It just took a little longer.
Siempre me atienden bien y todo sale a tiempo.|Always great service and everything is on time.
Cuando estás cerrado, con lo que dice tu página.|When you’re closed, using what your page says.
Escribe un mensaje|Write a message
Mensaje|Message
Enviar|Send
Ya casi está listo.|It’s almost ready.
Perfecto, voy en camino.|Perfect, on my way.
Arroz, habichuelas, carne guisada y ensalada.|Rice, beans, stewed beef and salad.
Cuarto de pollo frito con tostones.|Quarter fried chicken with tostones.
Con arroz blanco y tostones.|With white rice and tostones.
Plátano majado con ajo y chicharrón.|Mashed plantain with garlic and pork cracklings.
Chillo entero con tostones y ensalada.|Whole snapper with tostones and salad.
Jugo de naranja con leche, bien frío.|Orange juice with milk, served very cold.
2 pica pollo, tostones y 2 morir soñando.|2 pica pollo, tostones and 2 morir soñando.
Sin costo|No cost
Con res|With beef
Con pollo|With chicken
Aguacate|Avocado
¿Estás recibiendo?|Are you taking orders?
Te entran pedidos y citas|Orders and bookings come in
Pausa de 15 min|15 min pause
Pausa de 30 min|30 min pause
Vuelve sola|Resumes by itself
Cerrado por hoy|Closed for today
Vuelves mañana a tu hora|Back tomorrow at your usual time`;
for (const l of PARES.split('\n')) { const i = l.indexOf('|'); EN[l.slice(0, i)] = l.slice(i + 1); }
/* los títulos de la lista, con su número */
const TITULOS = { Ticket: 'Ticket', Cocina: 'Kitchen', 'Estaciones y sus platos': 'Stations and their items', 'Tope cada 15 minutos': 'Limit every 15 minutes', 'Envío por distancia': 'Delivery by distance', 'Cierre del día': 'End of day', Informes: 'Reports', Clientes: 'Customers' };
const igual = (...a) => a[0];
FR.push(
  [/^(\d+)\. (.+)$/, (n, t) => `${n}. ${TITULOS[Object.keys(TITULOS).find((k) => EN[k] === t || k === t)] || t}`],
  [/^(\d+ (?:AM|PM))$/, igual], [/^((?:\$[\d,.]+|Free) .*(?:minimum|delivery).*)$/, igual], [/^(\$[\d,.]+, \d+ orders?)$/, igual], [/^(\d+ orders?(?: or .*|,.*)?)$/, igual], [/^(\d+ items?)$/, igual], [/^(.+: (?:done|not yet))$/, igual], [/^(.+, in (?:Fryer|Stews|Cold|[A-Z].*))$/, igual], [/^(In \d+ min)$/, igual], [/^((?:Pickup|Delivery), \d.*)$/, igual],
  [/^7 días, por hora$/, () => '7 days, by hour'], [/^30 días, por día de la semana$/, () => '30 days, by weekday'], [/^90 días, recoger o delivery$/, () => '90 days, pickup or delivery'],
  [/^(\d+) días$/, (n) => `${n} days`], [/^(\d+) millas$/, (n) => `${n} miles`], [/^(\d+) platos?$/, (n) => `${n} item${n === '1' ? '' : 's'}`],
  [/^(\d+) en tu página(?:, (\d+) agotados?)?$/, (a, b) => `${a} on your page${b ? `, ${b} sold out` : ''}`],
  [/^Recoger, (.+)$/, (h) => `Pickup, ${h}`], [/^(Sabor Dominicano\. #\d+)$/, igual], [/^Listo en (\d+) min$/, (n) => `Ready in ${n} min`], [/^Contesta en (.+)$/, (n) => `Reply within ${n}`],
  [/^Escribirle a (.+)$/, (n) => `Message ${n}`], [/^Ver terminados hoy \((\d+)\)$/, (n) => `See completed today (${n})`], [/^Cuesta \$9\.75\. El cliente ya pagó (\S+), tú pones (\S+)\.$/, (a, b) => `Costs $9.75. The customer already paid ${a}, you add ${b}.`],
  [/^Tu cliente ve: hasta (\d+) millas, (?:(\$[\d.]+) de delivery|delivery gratis), pedido mínimo (\$[\d.]+)\.$/, (m, a, b) => `Your customer sees: up to ${m} miles, ${a ? a + ' delivery' : 'free delivery'}, ${b} minimum order.`],
  [/^Tramo (\d): tiene que llegar más lejos que el anterior\.$/, (n) => `Range ${n}: it has to reach farther than the one before.`], [/^Tramo (\d): las millas van de 0\.1 a 10\.$/, (n) => `Range ${n}: miles go from 0.1 to 10.`], [/^Tramo (\d): lo que cobras por llevarlo va de \$0 a \$15\.$/, (n) => `Range ${n}: your delivery fee goes from $0 to $15.`], [/^Tramo (\d): el pedido mínimo va de \$0 a \$500\.$/, (n) => `Range ${n}: the minimum order goes from $0 to $500.`],
  [/^Los pedidos cada 15 minutos van de 1 a 200\.$/, () => 'Orders every 15 minutes go from 1 to 200.'], [/^Los platos cada 15 minutos van de 1 a 1000\.$/, () => 'Items every 15 minutes go from 1 to 1000.'],
  [/^(.+): terminado$/, (n) => `${n}: completed`], [/^(.+): (preparando|listos|en camino)$/, (n, p) => `${n}: ${({ preparando: 'preparing', listos: 'ready', 'en camino': 'on the way' })[p] || p}`], [/^(.+) ya lo ve en su app$/, (n) => `${n} sees it in their app`], [/^¿Quién le lleva a (.+)\?$/, (n) => `Who’s delivering to ${n}?`],
  [/^(\d+) ventas hoy\. El lunes pasado a esta hora llevabas (.+)\.$/, (a, b) => `${a} sales today. Last Monday at this time you had ${b}.`], [/^Esta semana llevas (.+)\. Eso llega el martes 5 de enero\.$/, (a) => `This week you have ${a}. That arrives Tuesday, January 5.`],
  [/^(\d) de 5$/, (n) => `${n} of 5`], [/^(\d+ .+?), (\d+ .+)$/, (a, b) => `${a}, ${b}`], [/^(\d+) Combo familiar$/, (n) => `${n} Family combo`], [/^(\d+ (?:La bandera|Pica pollo|Chivo guisado|Mofongo|Pescado frito|Tostones|Maduros|Morir soñando|Tres leches|Flan de leche))$/, igual], [/^(.+)\. (Delivery, .+|Recoger, .+)\.$/, (a, b) => `${a}. ${b}.`], [/^(\+?[−$\d].*)$/, igual],
);
