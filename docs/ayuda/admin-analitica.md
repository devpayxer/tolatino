# Super Admin: Analítica · Super Admin: Analytics

_Pantallas: ADM-ANALIT (`/admin/analitica`), teléfono y escritorio. Para el equipo de To'Latino (y El Compa como copiloto del equipo). Versión: 14 nov
2026. Audiencia: equipo. Tema: equipo._

## Qué hace
Muestra lo que pasa en la plataforma con **datos propios**: nada sale a Google, Meta ni a otra empresa. Período de 7, 30
o 90 días, solo de tus ciudades.
- **Resumen:** el embudo del directorio, contado en personas (cuenta o dispositivo): cuántas buscaron o abrieron una
  categoría → cuántas abrieron una ficha → cuántas tocaron Llamar, WhatsApp o Cómo llegar.
- **Gente y negocios:** vecinos con cuenta y nuevos del período, % activos (entraron en el período), negocios Pro y
  Free, % verificados, retención de las cuentas nuevas (vuelven el día 1, 7 y 30) y negocios por categoría.
- **Soporte y confianza:** vecinos con sanción activa, % de casos de las colas decididos dentro de su plazo, las colas
  abiertas con su plazo, **reportes por cada 1,000 operaciones** y los **casos de Soporte** del período.
- **Doctores y Profesionales · Mercados y Tiendas · Fiestas y Transporte:** solo cifras de cada grupo.
- **Noche:** mesas y VIP pedidas, **% confirmadas en 60 minutos**, % vencidas sin respuesta, **mesas no respetadas**
  (el local canceló una mesa ya confirmada o el cliente pidió ayuda porque no le respetaron la mesa o la lista), depósitos
  (cobrado, retenido, devuelto y lo que **se quedó con el local**), **% de la lista que entró** (de las noches ya cerradas),
  **veces que el cover subió después de publicado** esa misma noche (sale del historial «Esta noche», que nunca se borra),
  **% «la fila, como decía»** en las reseñas, ayudas **«cobraron más cover» por cada 100 noches** y **licencias de licor
  vencidas** (PLCB). Debajo, los motivos de ayuda de la noche.
- **Educación · Niños · Deporte:** inscripciones pedidas por rubro, **% confirmadas en 24 h**, % vencidas, **grupos que no
  abrieron**, **ocupación de los grupos**, matrículas (cobrado, retenido, devuelto y lo que **se quedó con el lugar**), gente en **lista
  de espera** y días en promedio, **bajas de membresía** pedidas y confirmadas en 72 h, % «cobraron el total» y «certificado prometido»
  en las reseñas, **ayudas por cada 100 inscripciones** y **guarderías con licencia DHS vigente**. Nunca datos de un niño ni de un inscrito.
- **Iglesias · Bienes Raíces · Autos:** solicitudes de visita (y **cuántas por propiedad**), pruebas de manejo y citas (y **cuántas
  por carro**), **% confirmadas a tiempo** (antes de que venciera su plazo de 4 horas hábiles; el servidor no deja confirmar después),
  % vencidas sin respuesta, **plantones** («No vino»), **días hasta rentar**, **hasta vender una casa** y **hasta vender un carro**,
  **propiedades y carros a la vista hoy por ciudad**, **% «el total fue el que vi»** en las reseñas («Para mudarte» y «En la puerta»),
  **ayudas por cada 100 visitas**, **anuncios pausados por posible estafa** (en el período, en pausa hoy y sancionados), **textos frenados**
  por la lista de vivienda justa, declaraciones de **mayores de 62 por revisar**, en Iglesias las **fechas y catecismo pedidos** y **%
  respondidas en 48 h**, y **licencias** de las tres (vigentes, por vencer en 14 días, vencidas y en revisión). Debajo, los motivos de ayuda.
  **Nunca personas por religión** (ni la denominación ni quién va a qué iglesia) **ni datos de crédito** (la app no los pide ni los guarda).
- **Búsquedas sin oferta:** lo que buscaron y no había (pidieron aviso), con enlace a Catálogo.
- **Dinero, Hogar y Auto y Reportes:** ver abajo.
- **Exportar:** Negocios, Historial y Búsquedas sin oferta en CSV (abre en Excel o Sheets). Permiso analit · exportar;
  cada descarga queda en la auditoría.

### Comunidad
Pestaña **Comunidad** (7 · 30 · 90 días; días locales de cada ciudad): **publicaciones** y **comentarios**, **% de preguntas resueltas** (con
«Me sirvió»), **tiempo a la primera respuesta** (promedio, de otra persona), **reportes por cada 1,000 publicaciones**, **apelaciones
levantadas** (de las decididas), **monedas emitidas** (bienvenida y premios) y **canjeadas** (y las devueltas por códigos vencidos),
**canjes** y **canjes por negocio**, **vecinos activos por rango** (publicaron, comentaron o votaron) y **por ciudad**. Solo cifras: sale
de vistas por ciudad y día que no tienen personas; nunca quién publicó, votó o canjeó. Lo de la cuenta oficial no cuenta como publicación
de vecinos. **Las cifras se ponen al día cada 10 minutos** (un resumen por ciudad y día que el sistema rehace solo para los últimos 40 días; lo
que pasó hace más tiempo ya no cambia): algo que se publicó hace un momento puede tardar hasta 10 minutos en sumarse. Los **vecinos activos por rango** de 7, 30 y 90 días
se ponen al día **cada hora** (con muchos vecinos es la cuenta más pesada); otro período se calcula al abrirlo.

## Qué se cuenta y qué no
| Se guarda | No se guarda |
|---|---|
| El evento (ver categoría, ver ficha, buscar, contactar, entrar, registrarse, publicar negocio, recomendar, reclamar, reportar foto, pedir aviso), la cuenta o el dispositivo, la ciudad y datos del evento (p. ej. cuántos resultados tuvo una búsqueda) | Nombre, teléfono, correo, IP ni lo que la persona escribe en un formulario |
| Un día activo por cuenta y por dispositivo | Robots y buscadores (no cuentan) |

El dispositivo es un número al azar en una cookie que solo lee el servidor de To'Latino; si la persona borra las
cookies, cuenta como dispositivo nuevo.

**Los plazos de esta página** (cuántos días antes de su revisión vuelve una licencia a la cola) son los de hoy: To'Latino los fija en su Configuración y la pantalla siempre dice el que vale en ese momento.

## Preguntas frecuentes
**¿Por qué la retención dice que todavía no hay datos?** Hacen falta cuentas nuevas con al menos 1, 7 o 30 días de edad.

**¿Por qué «el cover subió» cuenta solo subidas?** Bajar el cover en la noche es a favor del cliente. Cada subida queda
con su hora en el historial del local (Negocios 360° › Esta noche) y a los que estaban en la lista les llega el aviso.

**¿«Mesas no respetadas» es lo mismo que la cola?** Es el total del período. La cola «Mesas no respetadas» se abre sola
cuando un mismo local llega a 3 en 30 noches.

**¿Por qué Iglesias no se separa por denominación?** Porque Analítica cuenta lo que pasa en la app, no lo que cree la gente. Ninguna
cifra dice cuántas personas van a una iglesia católica, evangélica o de otra fe (guardián `analiticaSinCreencias`).

**¿«Confirmadas a tiempo» de dónde sale?** De las visitas y pruebas que el negocio confirmó: el servidor solo deja confirmar antes de que
venza el plazo (4 horas hábiles, nunca después de la hora − 1 h); las que vencieron se cuentan aparte.

**¿Una licencia «vencida» pierde el sello sola?** No: «vencida» aquí es que pasó su fecha de revisión. Vuelve a Colas › Licencias con
prioridad y una persona la mira en el registro oficial; el sello cambia cuando decide.

**¿Dónde están vendido, comisión y operaciones?** En la pestaña **Dinero**; los rangos y lo de la comunidad, en **Comunidad**.

**¿Por qué una cifra no cambió al momento?** Dinero, Eventos, El Compa y Soporte, la retención y la Comunidad se ponen al día cada 10 minutos. Los **activos por rango** de la Comunidad (7, 30 y 90 días) se ponen al día **cada hora**; otro período se calcula en el momento.

## Eventos
- **De ver a ir:** vistas de eventos, guardados, RSVP (y personas), órdenes de boletos, boletos y cortesías, lista de espera y cuántos compraron.
  El «% de las vistas» sale solo cuando tiene sentido (las vistas se cuentan desde que existe la ficha).
- **Dinero de boletos:** bruto (cobrado: boletos, mesa y extras, cargos incluidos), comisión (regla «bol») y devuelto.
- **En la puerta · fechas que ya pasaron:** asistencia (entraron / tenían boleto), no vinieron, RSVP que llegaron, incidencias por cada 1,000
  entradas (de esas mismas fechas).
- **Evento privado:** pedidas, con propuesta, sin respuesta, aceptadas, depósitos, canceladas a tiempo · tarde · por el restaurante.
- **Por formato, por ciudad y por organizador** (un negocio, no una persona).
- **Sin personas:** solo cifras por ciudad, día local y formato (tablas por ciudad y día que rehace el sistema cada 10 minutos); nunca quién compró, fue o entró. Guardián `analiticaSinPersonas`.

**English:** **Events** analytics: from views to going (views, saves, RSVPs, ticket orders, comps, waitlist conversions), ticket money (gross, fee,
refunded), at the door for past dates (attendance, no-shows, RSVPs that arrived, incidents per 1,000 entries), private events (requested, quoted,
accepted, deposits, cancelled on time / late / by the restaurant), by format, city and organizer. Only figures by city, local day and format: never people.

## El Compa y Soporte
La pestaña **El Compa y Soporte** (7, 30 o 90 días) sale de dos vistas sin personas, por ciudad, día, nivel, canal y tema:
- **El Compa:** conversaciones (con IA y con reglas fijas), resolvió solo (y acciones confirmadas), a una persona (y al dueño), **gasto de IA**
  (y cuántas veces no llamó por el tope, apagado o el límite), **espera de la IA** (promedio del período y el p95 del peor día: los percentiles de
  cada día no se suman), a reglas (lenta, error, rechazo o salida que no pasó el verificador), **no supo** y **marcadas**. Barras **POR QUÉ PASÓ A
  UNA PERSONA** y filas **DÓNDE CONTESTA** (vecinos, panel, respuestas automáticas, copiloto) y **POR DÓNDE ESCRIBEN**.
- **Soporte:** casos (desde El Compa, de negocios, prioridad alta), **plazo cumplido** (primera respuesta dentro de las horas hábiles del plazo
  vigente del caso), fuera de plazo, **1.ª respuesta** (promedio y p90 del peor día), **¿Se resolvió?** (sí/no) y **POR TEMA** y **POR CIUDAD**.
- Nunca quién habló con El Compa ni quién abrió un caso: ni nombres, ni teléfonos, ni números CP- o TK-, ni el texto. Para una conversación o un
  caso, El Compa › Conversaciones o Soporte (con su permiso; la lectura del hilo queda anotada).

## Dinero
La pestaña **Dinero** (7 · 30 · 90 días; días de cada ciudad) sale de las cifras diarias que el sistema rehace solo (cada 10 minutos los últimos 40
días y toda la historia una vez al día, de madrugada):
- **Vendido en línea** (lo cobrado con tarjeta en la app), **comisión** de To'Latino, **operaciones cobradas**, **devoluciones** (% y monto) y
  **ticket promedio** (vendido ÷ operaciones), cada uno contra el período anterior.
- La **comisión** de esta pestaña es la de lo vendido ese día, con los cargos al cliente y **antes** de lo devuelto. La que queda después de devolver está en Ingresos, en Transacciones y en la ficha del negocio: por eso no son la misma cifra.
- **No llegaron:** de las citas, mesas, noches y visitas cuya hora ya pasó, cuántas terminaron en «no llegó».
- **Vendido por semana · 8 semanas:** lo cobrado menos lo devuelto; la última barra es la semana en curso.
- **Ticket promedio por tipo** y **por tipo de operación** (pedido, cita, mesa, boletos, evento privado…).
- **Pro:** **MRR** (lo que pagan cada mes los negocios Pro; el plan anual cuenta su doceava parte), **Pro pagando**, **conversión a Pro** (de las pruebas
  que terminaron en el período, cuántas pasaron a pagar), **en prueba**, las que pasaron a Free y lo cobrado de Pro, con el embudo **prueba Pro →
  dejaron su tarjeta → primer cobro**.
- **Dinero por estado:** de los cobros creados en el período, cuánto está cobrado, retenido, liberado o devuelto.
- **Conciliación con Stripe** (cada noche se compara lo cobrado aquí contra lo que dice Stripe): cuántos días del período cuadraron, cuántos tuvieron diferencias (y cuántas siguen sin dueño, con su monto; tocar la cifra abre Planes, donde se toman) y cuántos no corrieron o fallaron. Es de toda la plataforma, porque Stripe no sabe de ciudades: solo la ve quien ve todas las ciudades. El reporte diario lleva la del día anterior.
- Solo cifras por ciudad, día y tipo: nunca quién pagó.

## Gente: retención por cohorte y embudos
- **Retención por cohorte:** los vecinos que se registraron cada semana (de lunes a domingo, hora de su ciudad) y, de los que ya tienen la edad, cuántos
  volvieron **el día 1, 7 y 30**. «—» quiere decir que esa semana todavía no tiene la edad. Las cuentas de prueba no cuentan.
- **Embudo de vecinos nuevos:** se registraron → buscaron o abrieron una ficha → contactaron o pidieron → volvieron otro día.
- **Embudo de Publica tu negocio, paso a paso:** de los borradores que empezaron en el período, cuántos llegaron a cada paso (tipo de negocio, lo que
  hacen, lo que venden y sus precios, dónde y cuándo, revisar y publicar) y cuántos publicaron.

## Resumen: de buscar a aceptado, semillas y vistas
- **Embudo de buscar a aceptado:** buscaron o abrieron una categoría → abrieron una ficha → contactaron → enviaron un pedido o una cita → el negocio
  aceptó (personas distintas). Los cobros de un plan ya contratado no cuentan como un pedido nuevo.
- **Vistas de fichas** y **sin repetidos** (una vez por persona o teléfono y día; el sistema guarda solo una huella que cambia cada día y la suelta a
  los 2 días). Los robots y la gente del propio negocio no cuentan.
- **«Reclamar» en una semilla:** cuántas veces tocaron Reclamar en un negocio que un vecino recomendó y que todavía no reclamó su página, en cuántas semillas,
  las reclamadas del período y **las semillas que más tocan** (para salir a buscarlas). El contacto que dejó quien lo recomendó solo lo ve el equipo, en su caso de
  Recomendaciones.

## Búsquedas sin resultado
En **Búsquedas sin oferta**, además de los avisos pedidos, sale lo que se **buscó y no encontró nada** en 30 días, en personas distintas. Solo lo que
buscaron **2 o más personas** (la búsqueda de una sola persona puede ser un nombre y no sale). Todas las búsquedas sin cuenta cuentan como una sola
persona.

## Hogar y Auto
Pre-estimados y presupuestos **que terminan en cita**, emergencias atendidas y **tiempo de respuesta a una emergencia**, **% que llegó en la franja**
(Hogar: «Llegué» antes de que termine la franja de 2 horas), clientes que no llegaron, citas de Auto y, de los trabajos terminados con estimado,
**aprobado contra cobrado** (nunca se cobra más de lo aprobado; si lo aprobado costó menos que la visita, los dos cuentan la visita, que es lo mínimo) y los extras que el cliente aprobó. Nunca la casa, el carro ni quién pidió.

## Reportes
- **Reportes programados:** con permiso de exportar, cada pestaña (Resumen, Dinero, Gente y negocios, Búsquedas sin resultado, Eventos, El Compa y
  Soporte, Negocios) se programa **cada día, cada lunes o el día 1**, a las 8:00 AM de Hazleton, a tu correo y en tu idioma, con las cifras de tus
  ciudades (los últimos 7 días; el mensual, 30). Se pausa con el mismo interruptor; nunca se borra. Cada cambio queda en la auditoría. Si dejas el equipo
  o pierdes el permiso de Analítica, deja de salir. Sin correo en tu cuenta, no sale.
- **Reporte diario al fundador:** ver el artículo «Reporte diario». Lo ven los Admins; **Mándamelo ahora** te manda el de hoy a tu correo y como aviso.

## Las cifras al día y la base de análisis
Eventos, El Compa y Soporte, Dinero, la retención y la Comunidad salen de **tablas de cifras que solo escribe el sistema** (nadie del equipo las puede
cambiar; la base lo impide). Se ponen al día cada 10 minutos (los últimos 40 días) y una vez al día con toda la historia: algo que pasó hace un momento
puede tardar hasta 10 minutos en sumarse. En producción, Analítica lee de una **base de análisis** (una copia de solo lectura): una consulta pesada nunca
frena un pedido.

## English

### What it does
It shows what happens on the platform with **first-party data**: nothing goes to Google, Meta or any other company. A period of 7, 30 or 90 days,
only for your cities.
- **Overview:** the directory funnel, counted in people (account or device): how many searched or opened a category → how many opened a business
  page → how many tapped Call, WhatsApp or Directions.
- **People and businesses:** neighbors with an account and new ones in the period, % active (they came in during the period), Pro and Free
  businesses, % verified, retention of new accounts (they come back on day 1, 7 and 30) and businesses by category.
- **Support and trust:** neighbors with an active sanction, % of queue cases decided within their deadline, the open queues with their deadline,
  **reports per 1,000 transactions** and the period's **Support cases**.
- **Doctors and Professionals · Markets and Stores · Parties and Transport:** figures only, for each group.
- **Night:** tables and VIP requested, **% confirmed within 60 minutes**, % expired without a reply, **tables not honored** (the venue cancelled
  a table that was already confirmed, or the customer asked for help because their table or list spot was not honored), deposits (charged, held,
  refunded and what the **venue kept**), **% of the guest list that got in** (for nights already closed), **times the cover went up after it was
  posted** that same night (from the "Tonight" history, which is never deleted), **% "the line was as posted"** in reviews, **"charged more
  cover"** help requests **per 100 nights** and **expired liquor licenses** (PLCB). Below, the night's help reasons.
- **Education · Kids · Sports:** enrollments requested by category, **% confirmed in 24 hours**, % expired, **groups that did not open**, **group
  occupancy**, tuition (charged, held, refunded and what the **venue kept**), people on the **waitlist** and average days, **membership
  cancellations** requested and confirmed in 72 hours, % "charged the full amount" and "promised certificate" in reviews, **help requests per 100
  enrollments** and **daycares with a current DHS license**. Never data about a child or an enrolled person.
- **Churches · Real Estate · Cars:** viewing requests (and **how many per property**), test drives and appointments (and **how many per car**),
  **% confirmed on time** (before their 4 business-hour deadline expired; the server does not allow confirming after that), % expired without a
  reply, **no-shows** ("No-show"), **days to rent**, **to sell a house** and **to sell a car**, **properties and cars live today by city**, **% "the
  total was what I saw"** in reviews ("To move in" and "Out the door"), **help requests per 100 visits**, **listings paused for a possible scam**
  (in the period, paused today and sanctioned), **texts blocked** by the fair housing list, **over-62 declarations to review**, in Churches the
  **dates and catechism requested** and **% answered within 48 hours**, and the **licenses** of the three (current, due within 14 days, expired and
  in review). Below, the help reasons. **Never people by religion** (neither the denomination nor who goes to which church) **nor credit data**
  (the app does not ask for it or keep it).
- **Searches with no listings:** what was searched for and was not there (they asked for a notice), with a link to Catalog.
- **Money, Home and Auto, and Reports:** see below.
- **Export:** Businesses, History and Searches with no listings as CSV (opens in Excel or Sheets). Analytics export permission; every download is
  recorded in the audit log.

#### Community
**Community** tab (7 · 30 · 90 days; each city's local days): **posts** and **comments**, **% of questions solved** (with "Helped me"), **time to
first reply** (average, from another person), **reports per 1,000 posts**, **appeals lifted** (of those decided), **coins issued** (welcome and
rewards) and **redeemed** (and those returned for expired codes), **redemptions** and **redemptions per business**, **active neighbors by rank**
(they posted, commented or voted) and **by city**. Figures only: it comes from views by city and day that have no people; never who posted, voted
or redeemed. What the official account does does not count as neighbor posts. **The numbers are refreshed every 10 minutes** (a summary per city
and day that the system rebuilds by itself for the last 40 days; what happened longer ago no longer changes): something posted a moment ago can
take up to 10 minutes to be added. **Active neighbors by rank** for 7, 30 and 90 days are refreshed **every hour** (with many neighbors it
is the heaviest count); any other period is calculated when you open it.

### What is counted and what is not
| Kept | Not kept |
|---|---|
| The event (view category, view business page, search, contact, sign in, sign up, list a business, recommend, claim, report photo, ask for a notice), the account or device, the city and event data (e.g. how many results a search had) | Name, phone, email, IP or what the person types in a form |
| One active day per account and per device | Robots and search engines (they do not count) |

The device is a random number in a cookie that only To'Latino's server reads; if the person clears their cookies, they count as a new device.

**The deadlines on this page** (how many days before its review a license goes back to the queue) are today's: To'Latino sets them in its
Configuration and the screen always shows the one in force at that moment.

### FAQ
**Why does retention say there is no data yet?** You need new accounts that are at least 1, 7 or 30 days old.

**Why does "the cover went up" count only increases?** Lowering the cover on the night is in the customer's favor. Each increase is recorded with
its time in the venue's history (Businesses 360° › Tonight) and the people on the list get the notice.

**Is "Tables not honored" the same as the queue?** It is the total for the period. The "Tables not honored" queue opens by itself when the same
venue reaches 3 in 30 nights.

**Why are Churches not split by denomination?** Because Analytics counts what happens in the app, not what people believe. No figure says how many
people go to a Catholic, evangelical or other church (guardian `analiticaSinCreencias`).

**Where does "Confirmed on time" come from?** From the visits and test drives the business confirmed: the server only allows confirming before the
deadline expires (4 business hours, never later than the time minus 1 hour); those that expired are counted separately.

**Does an "expired" license lose its seal by itself?** No: "expired" here means its review date has passed. It goes back to Queues › Licenses with
priority and a person checks it in the official registry; the seal changes when they decide.

**Where are sold, commission and transactions?** In the **Money** tab; the ranks and community numbers are in **Community**.

**Why did a number not change right away?** Money, Events, El Compa and Support, retention and Community are refreshed every 10 minutes. Community **active members by rank** (7, 30 and 90 days) are refreshed **every hour**; any other period is calculated on the spot.

### Events
- **From viewing to going:** event views, saves, RSVPs (and people), ticket orders, tickets and comps, waitlist and how many bought. The "% of views"
  shows only when it makes sense (views are counted from when the listing exists).
- **Ticket money:** gross (charged: tickets, table and extras, fees included), commission ("tickets" rule) and refunded.
- **At the door · dates that already passed:** attendance (came in / had a ticket), no-shows, RSVPs that arrived, incidents per 1,000 entries (for
  those same dates).
- **Private event:** requested, with a quote, no reply, accepted, deposits, cancelled on time · late · by the restaurant.
- **By format, by city and by organizer** (a business, not a person).
- **No people:** figures only by city, local day and format (tables by city and day that the system rebuilds every 10 minutes); never who bought,
  went or came in. Guardian `analiticaSinPersonas`.

### El Compa and Support
The **El Compa and Support** tab (7, 30 or 90 days) comes from two views without people, by city, day, level, channel and topic:
- **El Compa:** conversations (with AI and with fixed rules), solved alone (and confirmed actions), to a person (and to the owner), **AI spend**
  (and how many times it did not call because of the cap, being off or the limit), **AI wait** (period average and the worst day's p95: each day's
  percentiles are not added up), to rules (slow, error, refusal or an output that did not pass the checker), **didn't know** and **flagged**. Bars
  **WHY IT WENT TO A PERSON** and rows **WHERE IT ANSWERS** (neighbors, dashboard, automatic replies, copilot) and **WHERE THEY WRITE FROM**.
- **Support:** cases (from El Compa, from businesses, high priority), **deadline met** (first reply within the business hours of the case's
  current deadline), past deadline, **first reply** (average and the worst day's p90), **Was it solved?** (yes/no) and **BY TOPIC** and **BY CITY**.
- Never who talked to El Compa or who opened a case: no names, no phones, no CP- or TK- numbers, no text. For a conversation or a case, go to El
  Compa › Conversations or Support (with your permission; reading the thread is recorded).

### Money
The **Money** tab (7 · 30 · 90 days; each city's days) comes from daily figures that the system rebuilds by itself (every 10 minutes for the last 40
days and the whole history once a day, overnight):
- **Sold online** (what was charged by card in the app), To'Latino's **commission**, **paid transactions**, **refunds** (% and amount) and **average
  ticket** (sold ÷ transactions), each against the previous period.
- The **commission** in this tab is the one on what was sold that day, customer charges included and **before** refunds. What remains after refunds is in Revenue, in Transactions and on the business page: that is why the numbers differ.
- **Did not show:** of the bookings, tables, nights and visits whose time has already passed, how many ended as "no-show".
- **Sold per week · 8 weeks:** what was charged minus what was refunded; the last bar is the current week.
- **Average ticket by type** and **by transaction type** (order, booking, table, tickets, private event…).
- **Pro:** **MRR** (what Pro businesses pay each month; a yearly plan counts one twelfth), **paying Pro**, **Pro conversion** (of the trials that
  ended in the period, how many started paying), **on trial**, those that moved to Free and what was charged for Pro, with the funnel **Pro trial →
  left their card → first charge**.
- **Money by status:** of the charges created in the period, how much is charged, held, released or refunded.
- **Stripe reconciliation** (every night what was charged here is compared with what Stripe says): how many days of the period matched, how many had
  differences (and how many are still unowned, with the amount; tapping it opens Plans, where they are taken) and how many did not run or failed. It
  covers the whole platform, since Stripe does not know about cities: only someone who sees all cities sees it. The daily report carries the previous day's.
- Figures only by city, day and type: never who paid.

### People: retention by cohort and funnels
- **Retention by cohort:** the neighbors who signed up each week (Monday to Sunday, their city's time) and, of those old enough, how many came back
  on **day 1, 7 and 30**. "—" means that week is not old enough yet. Test accounts do not count.
- **New neighbors funnel:** signed up → searched or opened a business page → contacted or ordered → came back another day.
- **List your business funnel, step by step:** of the drafts started in the period, how many reached each step (type of business, what they do,
  what they sell and its prices, where and when, review and publish) and how many published.

### Overview: from search to accepted, seeds and views
- **Funnel from search to accepted:** searched or opened a category → opened a business page → contacted → sent an order or a booking → the
  business accepted (distinct people). Charges for a plan already signed do not count as a new order.
- **Business page views** and **unique** (once per person or phone per day; the system keeps only a fingerprint that changes every day and drops
  it after 2 days). Robots and the business's own people do not count.
- **"Call" on a seed:** how many times people tapped Call on a business that a neighbor recommended and that has not yet claimed its page, in how
  many seeds, the ones claimed in the period and **the seeds that get called most** (to go out and find them).

### Searches with no results
In **Searches with no listings**, besides the notices requested, it shows what was **searched for and nothing was found** in 30 days, in distinct
people. Only what **2 or more people** searched for (a single person's search can be a name and does not show). All searches without an account
count as a single person.

### Home and Auto
Pre-estimates and quotes **that end in a booking**, emergencies handled and **emergency response time**, **% that arrived in the window** (Home:
"Arrived" before the 2-hour window ends), customers who did not show, Auto bookings and, of finished jobs with an estimate, **approved against
charged** (more than what was approved is never charged; if what was approved cost less than the visit, both count the visit, which is the minimum) and the extras the customer approved. Never the house, the car or who asked.

### Reports
- **Scheduled reports:** with export permission, each tab (Overview, Money, People and businesses, Searches with no results, Events, El Compa and
  Support, Businesses) can be scheduled **every day, every Monday or on the first of the month**, at 8:00 AM Hazleton time, to your email and in your language,
  with the figures of your cities (the last 7 days; the monthly one, 30). It is paused with the same switch; it is never deleted. Every change is
  recorded in the audit log. If you leave the team or lose the Analytics permission, it stops going out. With no email on your account, it does not go out.
- **Daily report to the founder:** see the article "Daily report". Admins see it; **Send it to me now** sends you today's to your email and as a notice.

### Up-to-date figures and the analytics database
Events, El Compa and Support, Money, retention and Community come from **figure tables that only the system writes** (nobody on the team can change
them; the database prevents it). They are refreshed every 10 minutes (the last 40 days) and once a day with the whole history: something that
happened a moment ago can take up to 10 minutes to be added. In production, Analytics reads from an **analytics database** (a read-only copy): a
heavy query never slows down an order.
