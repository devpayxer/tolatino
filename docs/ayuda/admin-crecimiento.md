# Super Admin: Crecimiento · Super Admin: Growth

_Pantallas: **Super Admin › Crecimiento** (`/admin/crecimiento`) con sus pestañas **Semilla**, **Promotores**, **Campañas**, **Destacados**, **Patrocinios**, **Enlaces y QR** y
**Lista de espera**, y el PDF para imprimir de cada enlace (`/admin/crecimiento/volante/{código}`). Ver: Crecimiento · ver. Crear y retirar enlaces,
campañas, destacados y promotores: Crecimiento · editar. Aprobar una campaña grande y mostrar la fecha en la landing: Crecimiento · aprobar. Las cifras son
de las ciudades de quien mira. Terminar un patrocinio: Crecimiento · editar. Escritorio y teléfono. Versión: 30 nov 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Arriba**: negocios (y los de esta semana), la lista de espera (y los negocios apartados), los promotores con código vivo, los escaneos de los
  últimos 30 días y los destacados fijados. Se filtra por ciudad.
- **Semilla**: los negocios que recomendaron los vecinos y no están (con «Ir a la cola»), lo que los vecinos buscan y no existe (a reclutar) y las
  semillas creadas (sin reclamar, reclamadas o quitadas).
- **Promotores**: cada código (el de la campaña de Fundadores, HZL30, y el de cada promotor) con sus días de prueba, los negocios que trajo, los que
  calificaron y lo pendiente de pagar. **«Nombrar promotor»**: el teléfono de una persona con cuenta y su ciudad; se le crea su código y le llega un
  aviso. El negocio que se publica con su código recibe esos días de prueba y queda como **traído**; cuando llega a los pedidos o citas de
  Configuración, **califica** y se anota su recompensa. **El pago a la Wallet llega con el dinero real**: hasta entonces se ve «pendiente de pago».
  Su propio negocio, o uno de su mismo teléfono, no cuenta (queda «rechazado»).
- **Campañas**: un mensaje a un **segmento** (vecinos o dueños de negocios de una ciudad; sin entrar desde 30, 60 o 90 días; categoría, plan y cuántos ítems tiene a la venta —5, 10, 20 o 50 o más; p. ej. «Free con 10+ ítems»— para
  dueños) por un **canal** (en la app, push, SMS o correo), en español y en inglés, ahora o a una hora. Antes de programarla ves a cuántas personas llega.
- **Destacados**: dos grupos. **Negocios**: la vitrina de Negocios › Destacados rota sola cada día entre los Pro abiertos con foto. Aquí **fijas** uno
  arriba o lo **quitas** de la rotación por unos días, con motivo; ves la vitrina de hoy tal como la ve el vecino. **Eventos**: **fijas** un evento
  publicado de la ciudad arriba de la página de Eventos («Destacados en {ciudad}»; también sale primero en la lista de su día) **desde** un día
  (vacío o hoy = ahora) **hasta** el último día que sale (30 días como máximo; si el evento termina antes, hasta su último día), con motivo. Ves lo
  que sale hoy y la lista de los fijados: **VIVO**, **PROGRAMADO** (empieza después), **NO SALE** (el evento se canceló, se ocultó o pasó: deja de
  salir solo y no ocupa puesto), **TERMINÓ** o **RETIRADO**, con **«Retirar»**. Fijados a la vez por ciudad: lo de Configuración › Crecimiento
  (4 de fábrica). Es **editorial y sin cobro**: no es Patrocinado (lo que paga el organizador). El organizador ve en su panel que su evento está
  destacado. También se destaca desde la ficha del evento (Super Admin › Eventos › el evento › **Destacar en Eventos**, desde hoy).
- **Patrocinios**: dos grupos. **Negocios**: lo que los negocios compran desde su panel (Cobros y plan › Patrocinio) para salir en la fila
  «Patrocinados» de la página de su categoría. **Eventos**: lo que los organizadores compran desde Panel › Eventos › el evento › Patrocinar para
  salir arriba de la página de Eventos de su ciudad (1 semana, 1 mes o hasta el evento; el de un evento cancelado o que ya pasó termina solo; las
  cifras son vistas, entraron y boletos; el de un evento oculto, en revisión o con Eventos apagado sale **EN PAUSA** y al volver se alarga lo que
  duró la pausa). Cada uno con su estado (activo, reservado, terminado, cancelado, EN PAUSA), las fechas, lo pagado, **lo devuelto**, si se renueva
  solo y sus cifras (vistas, entraron, pedidos). Filtro por estado y por ciudad. **«Terminar»** con motivo: deja de salir al momento, el negocio
  recibe el aviso con el motivo y queda en la auditoría. **«Devolver lo que no se usó · $X»** viene marcado (o «No devolver»): la base calcula los
  días enteros sin usar (una reserva que no empezó, todo) y la devolución va a su tarjeta por la pasarela, una sola vez, con su fila en el libro y
  en la auditoría; si Stripe no responde, el barrido la reintenta. Los puestos por categoría y ciudad y los precios de
  1 semana y 1 mes se cambian en Sistema › Configuración › Crecimiento; lo ya pagado no cambia.
- **Enlaces y QR**: un enlace corto `tolatino.com/q/{código}` con su QR para la calle, un volante, una iglesia, un negocio, redes o prensa. Lleva siempre a
  una página de To'Latino (la landing, Publica tu negocio, el Inicio, Eventos u otra ruta), deja la ciudad del enlace puesta y cuenta cada escaneo
  **sin guardar quién**. **«PDF carta»** y **«PDF media carta»** bajan el volante o el cartel para imprimir (el nombre, la frase de la landing, el QR y la
  dirección corta). **«Escaneos»** muestra los de cada día de los últimos 30 y cuántos fueron desde el teléfono, el escritorio o la app.
- **Lista de espera**: la lista de la landing por ciudad, por código postal, los negocios apartados por cómo trabajan y lo que piden de fuera («Pide tu
  ciudad»). **No se ven teléfonos ni nombres.** Abajo, la **fecha de apertura en la landing**: oculta de fábrica; se muestra con la fecha y un motivo.

## Cómo se usa
1. Entra a **Super Admin › Crecimiento** y elige la pestaña y la ciudad.
2. **Crear un enlace**: escribe dónde va, elige el tipo, la ciudad y a dónde lleva, toca «Crear el enlace» y escribe el motivo. Baja el PDF y mándalo
   a imprimir.
3. **Campaña**: escribe el nombre, elige el tipo, la ciudad, a quién, el canal, los dos títulos y los dos textos, el enlace (opcional) y la hora (vacío =
   ahora). «Programar la campaña» y el motivo.
4. **Fijar o quitar un destacado**: busca el negocio por su nombre y toca «Fijar» o «Quitar», con el motivo. **Un evento**: en EVENTOS, escribe desde
   y hasta (AAAA-MM-DD), busca el evento por su nombre, toca «Fijar» y escribe el motivo.
5. **Nombrar promotor**: su teléfono (tiene que tener cuenta) y su ciudad. Tu propio teléfono (o el de una cuenta que To'Latino juntó con la tuya) no:
   «Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: como promotor te nombra otra persona del equipo.» (el código da recompensas).
6. Todo se **retira** con motivo; nada se borra y todo queda en la auditoría.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Destacar, quitar de la lista o retirar el destacado de un negocio tuyo o de un evento de tu negocio (eres su dueño, estás en su equipo con algo del panel en tus manos (pedidos, menú, mensajes, página, pagos, eventos o reparto), o lo es una cuenta que To'Latino juntó con la tuya) | No se puede: «Este negocio es tuyo (…)» o «Este evento es de un negocio tuyo (…): lo hace otra persona del equipo.» La base también lo impide. En Destacados, lo de tu negocio (en la vitrina, en la lista de fijados o al buscar un negocio o un evento) sale sin «Fijar», «Quitar» ni «Retirar», y un aviso con candado lo dice. |
| Terminar el patrocinio de un negocio tuyo o de un evento suyo, o el de un evento de otro negocio que pagó tu negocio (lo no usado volvería a tu negocio), con o sin «devolver» | No se puede: «Este patrocinio es de un negocio tuyo (…): lo termina otra persona del equipo.» En Patrocinios, el de tu negocio sale sin «Terminar» y un aviso con candado lo dice. |
| Una campaña llega a más personas de las de Configuración (1 000 de fábrica) | Queda «por aprobar». La aprueba **otra** persona del equipo; quien la creó no puede. |
| Es de noche en la ciudad (10 PM a 7 AM) | La campaña espera y sale a las 7 AM. |
| Una persona ya recibió las campañas de la semana (2 de fábrica) | Queda «en tope» y esa campaña no le llega. Por SMS, el tope es por mes (1). |
| Una persona no encendió «Novedades de To'Latino» | No está en el segmento: nunca le llega una campaña. |
| Correo sin verificar | Queda «sin correo»; no le llega. |
| Retiras una campaña que ya está saliendo | No sale más; lo que ya salió queda en el historial. |
| Hay 6 destacados fijados en la ciudad | No deja fijar otro hasta que se retire uno (se cambia en Configuración › Crecimiento). |
| Ya hay 4 eventos fijados en esas fechas | «Ya hay 4 eventos fijados en esas fechas»: retira uno o elige otras fechas. Cuenta el peor momento del rango. |
| Un evento fijado se cancela, se oculta o pasa | Deja de salir solo (NO SALE) y libera su puesto; si vuelve a verse antes de que termine, vuelve a salir. |
| El evento ya está fijado | No deja fijarlo otra vez: retira el que tiene. |
| El evento ya sale en Patrocinados | No se repite en Destacados; sigue fijado y vuelve a salir ahí cuando termine el patrocinio. |
| El destino de un enlace no es una página de To'Latino | No se crea. Nunca lleva a otra página. |
| Retiras un enlace | El QR impreso ya no cuenta y lleva al Inicio. |
| Un robot (la vista previa de WhatsApp, un buscador) abre el enlace | No cuenta como escaneo. |
| Tu rol no tiene Crecimiento | No entras; tampoco bajas el PDF. |

## Preguntas frecuentes
- **¿Por qué no veo los teléfonos de la lista?** Porque no hace falta: el día que abre la zona, el aviso sale solo. La lista solo guarda el código postal,
  la zona y lo que dijo cada quien de su negocio.
- **¿Las campañas mandan publicidad de negocios?** No: son avisos de To'Latino (lanzamiento, reclutar negocios, avisos). Solo a quien los encendió.
- **¿Cuándo se paga a un promotor?** Cuando entre el dinero real a la plataforma; mientras, queda anotado lo pendiente.
- **¿Puedo editar una campaña o un enlace?** No: se retira y se crea otro. Así el historial dice siempre qué salió.

## English
### What it does
- **Top**: businesses (and this week's), the waitlist (and businesses held), promoters with a live code, scans in the last 30 days and pinned featured
  businesses. Filter by city.
- **Seed**: businesses neighbors recommended that are not listed (with "Go to the queue"), what neighbors search for and does not exist (to recruit)
  and the seeds created (unclaimed, claimed or removed).
- **Promoters**: each code (the Founders campaign code, HZL30, and each promoter's) with its trial days, the businesses it brought, those that
  qualified and what is pending payout. **"Name a promoter"**: the phone of a person with an account and their city; their code is created and they get a
  notice. A business that lists with the code gets those trial days and counts as **brought**; when it reaches the orders or bookings set in
  Configuration, it **qualifies** and its reward is recorded. **The Wallet payout comes with real money**: until then it shows "pending payout". Their own
  business, or one from the same phone, does not count (it is "rejected").
- **Campaigns**: a message to a **segment** (neighbors or business owners in a city; inactive for 30, 60 or 90 days; category, plan and how many items they have for sale —5, 10, 20 or 50 or more; e.g. «Free with 10+ items»— for owners) on a
  **channel** (in the app, push, SMS or email), in Spanish and English, now or at a set time. Before scheduling you see how many people it reaches.
- **Featured**: two groups. **Businesses**: the Businesses › Featured showcase rotates on its own every day among open Pro businesses with a photo. Here
  you **pin** one at the top or **remove** one from the rotation for a few days, with a reason; you see today's showcase as neighbors see it. **Events**:
  you **pin** a live event of the city at the top of the Events page («Featured in {city}»; it also shows first in its day's list) **from** a day
  (empty or today = now) **until** the last day it shows (30 days at most; if the event ends earlier, until its last day), with a reason. You see what
  shows today and the list of pinned events: **LIVE**, **SCHEDULED** (starts later), **NOT SHOWING** (the event was cancelled, hidden or is over: it
  stops showing on its own and does not take a slot), **ENDED** or **RETIRED**, with **«Retire»**. Pinned at once per city: what is set in
  Configuration › Growth (4 by default). It is **editorial and free**: it is not Sponsored (what the organizer pays for). The organizer sees on their
  dashboard that their event is featured. You can also feature from the event page (Super Admin › Events › the event › **Feature on Events**, from today).
- **Sponsorships**: two groups. **Businesses**: what businesses buy from their dashboard (Payouts and plan › Sponsorship) to show in the «Sponsored»
  row of their category page. **Events**: what organizers buy from Dashboard › Events › the event › Sponsor to show at the top of their city's
  Events page (1 week, 1 month or until the event; one for a cancelled or finished event ends on its own; the numbers are views, visits and
  tickets; one for an event that is hidden, under review or with Events turned off shows **PAUSED** and, when it is back, is extended by however
  long the pause lasted). Each one with its status (active, booked, ended, canceled, PAUSED), the dates, what was paid, **what was refunded**,
  whether it auto-renews and its numbers (views, visits, orders). Filter by status and by city. **«End»** with a reason: it stops showing right
  away, the business gets the notice with the reason and it goes in the audit trail. **«Refund the unused part · $X»** comes checked (or «Do not
  refund»): the database calculates the whole unused days (a booking that has not started, all of it) and the refund goes to their card through
  the payment gateway, only once, with its row in the ledger and in the audit trail; if Stripe does not answer, the sweep retries it. Slots per category and city and the 1-week and
  1-month prices are changed in System › Settings › Growth; what was already paid does not change.
- **Links & QR**: a short link `tolatino.com/q/{code}` with its QR for the street, a flyer, a church, a business, social media or press. It always goes to a
  To'Latino page (the landing, List your business, the Home, Events or another path), sets the link's city and counts each scan **without storing who**.
  **"PDF letter"** and **"PDF half letter"** download the flyer or poster to print (the name, the landing line, the QR and the short address).
  **"Scans"** shows each day of the last 30 and how many came from a phone, a desktop or the app.
- **Waitlist**: the landing list by city, by ZIP code, the businesses held by how they work and what is asked from outside ("Ask for your city").
  **No phones or names are shown.** At the bottom, the **opening date on the landing**: hidden by default; shown with the date and a reason.

### How to use it
1. Go to **Super Admin › Growth** and pick the tab and the city.
2. **Create a link**: write where it goes, pick the type, the city and the destination, tap "Create the link" and write the reason. Download the PDF and send
   it to print.
3. **Campaign**: write the name, pick the type, the city, who, the channel, both titles and both texts, the link (optional) and the time (empty = now).
   "Schedule the campaign" and the reason.
4. **Pin or remove a featured business**: search the business by name and tap "Pin" or "Remove", with the reason. **An event**: in EVENTS, write from
   and until (YYYY-MM-DD), search the event by name, tap «Pin» and write the reason.
5. **Name a promoter**: their phone (they must have an account) and their city. Not your own phone (or one from an account To'Latino merged into yours):
   «That phone belongs to your account, or one merged with yours: another team member names you as a promoter.» (the code earns rewards).
6. Everything is **retired** with a reason; nothing is deleted and everything stays in the audit trail.

### What happens in each case
| Case | What happens |
|---|---|
| Featuring, removing from the list or retiring the pin of a business of yours or an event of your business (you're its owner, you're on its team with part of the dashboard in your hands (orders, menu, messages, page, payouts, events or delivery), or an account To'Latino merged with yours is) | Not allowed: «This business is yours (…)» or «This event is from a business of yours (…): another team member does it.» The database also blocks it. In Featured, anything from your business (in the showcase, the pinned list or when searching for a business or an event) shows without «Pin», «Remove» or «Retire», and a lock notice says so. |
| Ending the sponsorship of a business of yours or one of its events, or that of another business's event that your business paid for (the unused part would go back to your business), with or without «refund» | Not allowed: «This sponsorship is for a business of yours (…): another team member ends it.» In Sponsorships, yours shows without «End» and a lock notice says so. |
| A campaign reaches more people than set in Configuration (1,000 by default) | It stays "needs approval". **Another** team member approves it; whoever created it cannot. |
| It is night in the city (10 PM to 7 AM) | The campaign waits and goes out at 7 AM. |
| A person already got this week's campaigns (2 by default) | They are "at limit" and this campaign does not reach them. By SMS, the limit is per month (1). |
| A person did not turn on "To'Latino updates" | They are not in the segment: a campaign never reaches them. |
| Unverified email | It shows "no email"; it does not reach them. |
| You retire a campaign that is already going out | Nothing more goes out; what already went out stays in the history. |
| There are 6 pinned in the city | It does not let you pin another until one is retired (changed in Configuration › Growth). |
| There are already 4 events pinned on those dates | «There are already 4 events pinned on those dates»: retire one or pick other dates. The worst moment of the range counts. |
| A pinned event is cancelled, hidden or over | It stops showing on its own (NOT SHOWING) and frees its slot; if it shows again before the end, it is back. |
| The event is already pinned | It does not let you pin it again: retire the one it has. |
| The event already shows in Sponsored | It is not repeated in Featured; it stays pinned and shows there again when the sponsorship ends. |
| A link's destination is not a To'Latino page | It is not created. It never goes to another site. |
| You retire a link | The printed QR stops counting and goes to the Home. |
| A robot (the WhatsApp preview, a search engine) opens the link | It does not count as a scan. |
| Your role has no Growth access | You cannot enter or download the PDF. |

### FAQ
- **Why can't I see the phones on the list?** Because it is not needed: the day the area opens, the notice goes out on its own. The list only keeps the
  ZIP code, the area and what each person said about their business.
- **Do campaigns send business ads?** No: they are To'Latino notices (launch, recruiting businesses, notices). Only to people who turned them on.
- **When is a promoter paid?** When real money comes into the platform; meanwhile, what is pending stays recorded.
- **Can I edit a campaign or a link?** No: retire it and create another. That way the history always says what went out.
