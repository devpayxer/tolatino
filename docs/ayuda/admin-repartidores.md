# Super Admin: Repartidores · Super Admin: Drivers

_Pantallas: ADM-DLV (`/admin/repartidores`, `/admin/repartidores/{persona}`), Colas › «Incidencias de entrega». Teléfono y escritorio. Para el
equipo de To'Latino. Versión: 5 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **La lista:** cada persona que reparte para un negocio (por persona: una puede repartir para varios), con sus equipos, ciudad, entregas y
  problemas de 30 días, incidencias abiertas y si tiene sanción. Busca por nombre o teléfono; filtros «En línea ahora», «Con incidencias» y
  «Con sanción»; «Ver más» sigue la lista. El teléfono sale entero solo si tu rol tiene «Usuarios: ver»; si no, sale enmascarado (por ejemplo
  (570) 5••-••44), en la lista y en el 360°.
- **El 360°:** equipos (y por qué salió de uno), cifras de 30 días (entregas, en curso, con prueba, problemas, ofertas y aceptadas), las
  últimas entregas con su prueba (foto, código o el negocio) y «Ver foto», las incidencias y las sanciones.
- **Independientes de To'Latino en el 360°:** su equipo sale como **To'Latino · independiente** (con su vehículo). Con permiso de Transacciones ves el
  bloque de **dinero**: **Saldo**, **Disponible**, **Retenido**, **Pagos** y los **últimos movimientos del libro**, con **Ajuste al saldo**,
  **Reclamo al repartidor** (de un tramo cobrado) y **Pausar los pagos** (cada uno con motivo y auditoría; mira `admin-pagos-a-repartidores.md`). Con
  Confianza › ver ves el estado de su **verificación de antecedentes** (solo estado y fechas) y desde ahí decides en Confianza › Antecedentes.
- **Incidencias:** un accidente que reporta el repartidor, el código del cliente que falla varias veces, o la que abre el equipo. Salen aquí y
  en Colas («Incidencias de entrega», con su plazo de Configuración › Colas). Se resuelven con motivo.
- **Sanciones:** aviso, suspensión (de 1 a 90 días: no se pone en línea ni recibe ofertas) y baneo (sale de todos sus equipos; lo que tenía
  asignado vuelve al negocio). Le llega el motivo por mensaje.

## Cómo se usa
- **Resolver:** en la incidencia, «Resolver» › una plantilla o tu texto › «Resolver».
- **Sancionar:** en el 360°, «Sancionar» › Aviso, Suspender, Suspender por seguridad o fraude, o Banear › los días si suspendes › el motivo › «Sancionar».
- **Sus pagos:** el baneo y la suspensión por seguridad o fraude los pasan a revisión, 7 días como máximo (mira `admin-pagos-a-repartidores.md`). Una suspensión por otra cosa no los toca. Si quien
  levanta la sanción también decide pagos, la revisión se cierra con ella; si no, sigue en las alertas del dinero.
- **Levantar:** en la sanción vigente, «Levantar» › el motivo.
- **Abrir una incidencia:** «Abrir incidencia» › el número de pedido (0 si no es de un pedido) › qué pasó.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Una incidencia de una entrega tuya (eres el repartidor) o de un negocio tuyo (eres su dueño, estás en su equipo con algo del panel en tus manos (pedidos, menú, mensajes, página, pagos, eventos o reparto), o lo es una cuenta que To'Latino juntó con la tuya) | No se resuelve: «Esa entrega es tuya (…)» o «Este negocio es tuyo (…): la resuelve otra persona del equipo.» En Incidencias y en el 360° del repartidor, esa incidencia sale sin «Resolver» y un aviso con candado lo dice. |
| Tu rol es Soporte | Ves y resuelves incidencias; no sancionas. |
| Tu rol es Moderador | Ves y sancionas (sin banear). |
| Banear | Solo un Admin. Levantar un baneo lo hace otra persona (no quien lo puso). Para volver a repartir, el negocio lo invita de nuevo. |
| Tu propia cuenta de repartidor (o una que To'Latino juntó con la tuya) | Su 360° dice «Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.» y no ofrece sancionar ni levantar. |
| Suspender a quien está en una entrega | Puede terminarla; no recibe nuevas. |
| Ver la foto de una entrega | Se abre en su ruta privada y queda en la auditoría. |
| Una persona de otra ciudad | Si tu rol tiene ciudades, no la ves. |

## Términos con su negocio (fijos)
- En el 360° de un repartidor fijo, **Términos con su negocio** lista lo que su negocio acordó con él (vigente, propuesta, rechazada o terminada: el turno, lo que paga por entrega y cada cuánto). Es solo lectura, con «Repartidores: ver» y «Transacciones: ver». Lo acordado se paga fuera de la app: To'Latino no lo cobra ni lo paga.
- Quien lo decide es el negocio y la persona; el equipo no lo cambia desde aquí.

## Preguntas frecuentes
**¿Vemos el código del cliente?** No. Nadie del equipo lo necesita: la prueba dice si se usó.

**¿Esto es para repartidores de To'Latino?** Esta lista es de las personas que reparten para un negocio (fijos). Los independientes de To'Latino se ven en Transacciones › Envíos y Mandao, en Colas › Repartidores (papeles) y en Confianza › Antecedentes. Mira `admin-reparto-envios-papeles.md`.

## La pausa de un independiente y su verificación
- **Por qué está en pausa** (el 360° lo muestra). Si su alta de independiente está en pausa, dice por qué. Que la pausa sea por su **verificación de antecedentes**
  solo lo ve quien tiene **Confianza › ver**; para los demás, esa pausa y la de un documento salen igual: «En pausa por sus papeles» (no se deduce
  cuál fue). Quien tiene Confianza ve también qué documento falta.
- **Retirar una verificación** (todavía sin botón en el Super Admin: el servidor ya lo permite, pero hoy no se puede hacer desde una pantalla). Solo con **Confianza › aprobar**, de una persona de tu ciudad, nunca la
  tuya (ni la de una cuenta que se juntó con la tuya) y con motivo; queda «cancelada» y en la auditoría. Para volver a recibir viajes como
  independiente necesita otra verificación.

## Pedidos del mercado
Las entregas de los **envíos del mercado** (M-…) salen igual en Repartidores (lista, 360° «Últimas entregas», incidencias) y en
**Transacciones** (pestaña Mercado: el repartidor que lo lleva o llevó y **Ver recorrido**, con motivo que queda en la auditoría).

## En la puerta: «Nadie en el origen» y la distancia de los pasos
- **«Nadie en el origen».** Si nadie recibió en la entrega ni de vuelta en el lugar de recogida, el repartidor lo deja en la puerta con la foto y
  el viaje queda **Devuelto**. Se abre una incidencia en Colas («Incidencias de entrega», prioridad alta) con la foto de la devolución en el
  360°. El dinero no cambia solo: lo de la vuelta se cobró como en cualquier «Devuelto»; llama a quien lo pidió y decide (un ajuste o una
  devolución se hacen como siempre, con motivo). Si ese envío ya tenía una incidencia abierta («otro»), se usa la misma: su nota se suma y, si
  estaba en la cola con prioridad normal, **sube a alta**. La prioridad de un caso en la cola nunca baja sola.
- **Configuración › Repartidor.** **Viaje · distancia para «Llegué» y «Nadie recibe»** (200 m; de 50 a 1000), **Viaje · cuán reciente es la
  ubicación de un paso** (120 s; de 30 a 600) y **Viaje · mensajes del repartidor por viaje** (6; de 1 a 20). Aplican al independiente; el fijo
  de un negocio todavía no manda su punto.

## Cobros en efectivo por decidir
**Repartidores › Cobros por decidir** (también desde la cola de entregas y la alerta): efectivo que un repartidor dijo que cobró y subió tarde. **Por decidir**, **Por devolver** (dinero que vuelve al cliente) y **Decididos**. Decidir pide editar Repartidores y aprobar Transacciones; queda en la auditoría. El equipo decide los de alcohol sin identificación revisada y aquellos con los que el repartidor no está de acuerdo. Nadie decide lo suyo ni lo de un negocio suyo. Una incidencia con un cobro abierto no se «resuelve»: se decide el cobro.

## English

### What it does
- **The list:** each person who delivers for a business (by person: one can deliver for several), with their teams, city, 30-day deliveries and
  problems, open incidents and whether they have a sanction. Search by name or phone; filters «Online now», «With incidents» and «With
  sanction»; «See more» continues the list. The phone number shows in full only if your role has «Users: view»; otherwise it is masked (for example
  (570) 5••-••44), in the list and in the 360°.
- **The 360°:** teams (and why they left one), 30-day figures (deliveries, active, with proof, problems, offers and accepted), the latest
  deliveries with their proof (photo, code or the business) and «See photo», incidents and sanctions.
- **To'Latino independents in the 360°:** their team shows as **To'Latino · independent** (with their vehicle). With the Transactions permission you see the
  **money** block: **Balance**, **Available**, **Held**, **Payouts** and the **latest ledger entries**, with **Balance adjustment**, **Clawback from the
  driver** (from a charged leg) and **Pause payouts** (each with a reason and audit; see `admin-pagos-a-repartidores.md`). With Trust › view you see the
  status of their **background check** (status and dates only) and from there you decide in Trust › Background checks.
- **Incidents:** an accident the driver reports, a customer code that fails several times, or one the team opens. They show here and in Queues
  («Delivery incidents», with its deadline from Configuration › Queues). They are resolved with a reason.
- **Sanctions:** warning, suspension (1 to 90 days: cannot go online or get offers) and ban (leaves all teams; what was assigned goes back to the
  business). They get the reason by message.

### How to use it
- **Resolve:** on the incident, «Resolve» › a template or your text › «Resolve».
- **Sanction:** in the 360°, «Sanction» › Warning, Suspend, Suspend for safety or fraud, or Ban › the days if you suspend › the reason › «Sanction».
- **Their payouts:** a ban and a suspension for safety or fraud put them under review, 7 days at most (see `admin-pagos-a-repartidores.md`). A suspension for anything else does not touch them. If
  whoever lifts the sanction also decides payouts, the review closes with it; if not, it stays in the money alerts.
- **Lift:** on the active sanction, «Lift» › the reason.
- **Open an incident:** «Open incident» › the order number (0 if not about an order) › what happened.

### What happens in each case
| Case | What happens |
|---|---|
| An incident on a delivery of yours (you're the driver) or of a business of yours (you're its owner, you're on its team with part of the dashboard in your hands (orders, menu, messages, page, payouts, events or delivery), or an account To'Latino merged with yours is) | It isn't resolved: «That delivery is yours (…)» or «This business is yours (…): another team member resolves it.» In Incidents and in the driver's 360°, that incident shows without «Resolve» and a lock notice says so. |
| Your role is Support | You see and resolve incidents; you do not sanction. |
| Your role is Moderator | You see and sanction (no bans). |
| Ban | Only an Admin. Lifting a ban is done by someone else (not who placed it). To deliver again, the business invites them again. |
| Your own driver account (or one To'Latino merged into yours) | Its 360° says «That driver account is yours, or was merged with yours: another team member decides it.» and offers no sanction or lift. |
| Suspending someone mid-delivery | They can finish it; they get no new ones. |
| Seeing a delivery photo | It opens on its private route and is audited. |
| A person in another city | If your role has cities, you do not see them. |

### Terms with their business (dedicated drivers)
- In a dedicated driver's 360°, **Terms with their business** lists what their business agreed with them (current, proposed, declined or ended: the shift, what is paid per delivery and how often). It is read-only, with “Drivers: view” and “Transactions: view”. What was agreed is paid outside the app: To'Latino neither charges nor pays it.
- The business and the person decide it; the team does not change it from here.

### FAQ
**Do we see the customer's code?** No. Nobody on the team needs it: the proof says whether it was used.

**Is this for To'Latino drivers?** This list is of the people who deliver for a business (fixed). To'Latino independents are seen in Transactions › Deliveries and Mandao, in Queues › Drivers (papers) and in Trust › Background checks. See `admin-reparto-envios-papeles.md`.

### An independent's pause and their check
- **Why they are paused** (the 360° shows it). If their independent sign-up is paused, it says why. That the pause is for their **background check**
  is only seen by whoever has **Trust › view**; for everyone else, that pause and one for a document show the same: «Paused for their paperwork»
  (you cannot tell which one it was). Whoever has Trust also sees which document is missing.
- **Withdrawing a check** (no button in the Super Admin yet: the server already allows it, but today it cannot be done from a screen). Only with **Trust › approve**, for a person in your city, never your own (nor
  one from an account merged with yours) and with a reason; it becomes «cancelled» and goes into the audit log. To get trips as an independent
  again they need a new check.

### Market orders
Deliveries of **market orders** (M-…) show the same way in Drivers (list, 360° "Latest deliveries", incidents) and in **Transactions** (Market
tab: the driver who carries or carried it and **See route**, with a reason that goes into the audit log).

### At the door: "No one at the pickup" and step distance
- **"No one at the pickup".** If no one received it at the drop-off nor back at the pickup place, the driver leaves it at the door with the
  photo and the trip is **Returned**. An incident opens in Queues ("Delivery incidents", high priority) with the return photo in the 360°.
  The money does not change on its own: the return was charged as in any "Returned"; call the requester and decide (an adjustment or a refund
  is done as usual, with a reason). If that delivery already had an open incident ("other"), the same one is used: its note is added and, if it
  was in the queue with normal priority, it **goes up to high**. A queue case's priority never goes down on its own.
- **Settings › Driver.** **Trip · distance for «I'm here» and «No one is there»** (200 m; 50 to 1000), **Trip · how recent a step's location
  must be** (120 s; 30 to 600) and **Trip · driver messages per trip** (6; 1 to 20). They apply to independents; a business's own driver does
  not send their point yet.

### Cash payments to decide
**Drivers › Payments to decide** (also from the delivery queue and the alert): cash a driver said they collected that came in late. **To decide**, **To give back** (money going back to the customer) and **Decided**. Deciding needs edit on Drivers and approve on Transactions; it goes to the audit log. The team decides alcohol orders with no ID check and those the driver disagrees with. Nobody decides their own or their own business's. An incident with an open payment is not "resolved": the payment is decided.
