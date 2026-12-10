# Super Admin › Eventos y boletos › Incidencias de puerta · Door incidents

_Pantallas: **Super Admin › Eventos y boletos › Incidencias de puerta** (`/admin/eventos/puerta/incidencias`, y `?id=` para una incidencia). Permiso: ver con
«Eventos»; cambiar el estado, escribir y resolver con «Eventos: aprobar» (Admin y Ciudad). Solo las ciudades de tu equipo (y la que eliges en el selector de
arriba). Escritorio y teléfono. Versión: 10 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Aquí llega lo que **un negocio escaló a To'Latino** desde su puerta y lo que **el sistema marcó solo** (un boleto que entró dos veces sin conexión, intentos
  en serie con el mismo código). Las de las **cinco ciudades** salen juntas, **la que vence antes primero**. El plazo es de 24 horas; **seguridad, 4 horas**.
- Arriba: **ABIERTAS**, **VENCIDAS**, **SIN TOMAR** y **RESUELTAS · 7 DÍAS** (con la mediana de lo que tardaron). Debajo, los filtros por estado, cada uno con su
  cifra: Abiertas · Nuevas · En revisión · Esperando al negocio · Resueltas (las de los últimos 7 días; las viejas siguen en la auditoría de su fecha); y por **tipo**:
  Todas · Seguridad · Duplicado o reventa · Sin conexión · Devolución · Edad. La lista va por páginas (Anterior / Siguiente).
- Cada tarjeta dice el tipo y lo que escribió quien la abrió, el negocio, la ciudad y el evento, quién la escaló, su plazo (vence en… o vencido hace…) y quién la tiene. En computadora, al tocar una
  se abre **al lado**; en teléfono, a pantalla completa.
- **Una incidencia**: el estado (**Nueva → En revisión → Esperando al negocio → Resuelta**), de dónde viene, **lo que pasó** en orden (quién la abrió, quién la escaló y
  con qué motivo, cada cambio de estado, cada mensaje), los **escaneos del boleto** relacionados y un acceso a la auditoría de esa fecha.
- **Nota interna · solo el equipo**: lo que escribes ahí lo ve y lo escribe únicamente el equipo de To'Latino. **El negocio nunca la ve**, ni en su panel ni en un
  aviso. Se guarda con **Guardar nota** y aparece en la línea de tiempo marcada «solo el equipo».
- **Escribir al negocio**: el negocio ve tu mensaje en su incidencia y puede contestar. Queda en la línea de tiempo.
- **Tomarla** (quedas como dueño y pasa a En revisión) o **Pasar a otra persona** del equipo, con motivo. Solo salen (y la base solo acepta) personas que deciden
  incidencias (el permiso de Eventos para aprobar), que tienen la ciudad de esa incidencia y que **no son de ese negocio**. Si la incidencia es de un negocio tuyo, la
  ves pero la decide otra persona del equipo.
- **Resolver con motivo**: pide el motivo (3 letras como mínimo) y la deja **Resuelta**. **Resuelta es final**: no se reabre ni cambia más, y los botones
  desaparecen. Cada cambio de estado pide motivo y queda en la auditoría con tu nombre.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Un negocio escala una incidencia | Sale en la cola como **Nueva**, con su plazo (4 h si es de seguridad, y prioridad ALTA; 24 h el resto). |
| El plazo se pasa | La tarjeta sale en rojo «VENCIDO hace…» y cuenta en VENCIDAS. |
| Dos personas la quieren | La tiene quien la tomó; la otra la ve con su nombre. Se puede pasar a otra persona con motivo. |
| La pasas a alguien de otra ciudad, sin permiso para decidir o del mismo negocio | No se puede: «Esa persona no puede tenerla». Lo revisa la base, no solo la pantalla. |
| Es de un negocio tuyo | La ves con el aviso «es de un negocio tuyo», sin botones: ni la tomas, ni la resuelves, ni le escribes. |
| Escribes una nota interna | La ves tú y el equipo. El negocio no la ve, ni quien del equipo sea también de ese negocio. |
| Escribes al negocio | Lo ve el negocio en su incidencia; si contesta, su respuesta sale en la línea de tiempo. |
| La resuelves | Pide motivo; queda **Resuelta** y ya no cambia. Si hay algo nuevo, se habla con el negocio por otro caso. |
| La incidencia es de una ciudad que no ves | No sale (ni por su número). |
| Tu rol solo ve | Ves la cola y el detalle; no hay botones para cambiar nada. |

## Preguntas frecuentes
- **¿El negocio ve mi nota interna?** No. Ve el estado y los mensajes que le escribes a él. La nota interna es solo del equipo.
- **¿Puedo reabrir una resuelta?** No: resuelta es final. Por eso pide motivo antes.
- **¿Por qué no sale una incidencia que un portero reportó?** Solo salen las que el negocio **escaló** o el sistema marcó solo; las demás las cierra el negocio.
- **¿Dónde veo los escaneos del boleto?** En el detalle (BOLETOS Y ESCANEOS RELACIONADOS) y, completos, en la auditoría de esa fecha.

## English

### What it does
- This is where **what a business escalated to To'Latino** from its door and **what the system flagged by itself** (a ticket that got in twice offline, repeated
  tries with the same code) arrive. The ones from all **five cities** show together, **the one due soonest first**. The deadline is 24 hours; **security, 4 hours**.
- At the top: **OPEN**, **OVERDUE**, **UNASSIGNED** and **RESOLVED · 7 DAYS** (with the median time it took). Below, the kind filters (All · Security · Duplicate or resale ·
  Offline · Refund · Age) and the status filters, each with its count (Resolved shows the last 7 days; older ones stay in that date's audit): Open · New · In review · Waiting on the business ·
  Resolved. The list is paged (Previous / Next).
- Each card shows the kind and what the person who opened it wrote, the business, the city and the event, who escalated it, its deadline (due in… or overdue by…) and who has it. On a computer, tapping
  one opens it **beside** the list; on a phone, full screen.
- **One incident**: the status (**New → In review → Waiting on the business → Resolved**), where it comes from, **what happened** in order (who opened it, who escalated it
  and why, every status change, every message), the ticket's related **scans** and a link to that date's audit.
- **Internal note · team only**: what you write there is seen and written only by the To'Latino team. **The business never sees it**, not in its dashboard and
  not in a notice. Save it with **Save note**; it shows in the timeline marked «team only».
- **Message the business**: the business sees your message on its incident and can reply. It stays in the timeline.
- **Take it** (you become the owner and it goes to In review) or **Hand to someone else** on the team, with a reason. Only people who decide incidents (the Events approve
  permission), cover that incident's city and **are not part of that business** are listed (and the database only accepts them). If the incident is about a business of yours,
  you see it but another team member decides it.
- **Resolve with a reason**: asks for the reason (3 letters at least) and leaves it **Resolved**. **Resolved is final**: it does not reopen or change anymore, and the
  buttons disappear. Every status change asks for a reason and is audited under your name.

### What happens in each case
| Case | What happens |
|---|---|
| A business escalates an incident | It shows in the queue as **New**, with its deadline (4 h for security, with HIGH priority; 24 h for the rest). |
| The deadline passes | The card turns red «OVERDUE by…» and counts in OVERDUE. |
| Two people want it | Whoever took it has it; the other sees their name. It can be handed to someone else with a reason. |
| You hand it to someone from another city, without the permission to decide, or from that business | It is not allowed: «That person cannot take it». The database checks it, not just the screen. |
| It is about a business of yours | You see it with the «business of yours» note and no buttons: you cannot take, resolve or write on it. |
| You write an internal note | You and the team see it. The business does not, nor does a team member who also belongs to that business. |
| You write to the business | The business sees it on its incident; if it replies, the reply shows in the timeline. |
| You resolve it | It asks for a reason; it becomes **Resolved** and does not change again. If something new comes up, talk to the business in a new case. |
| The incident is in a city you do not see | It does not show (not even by its number). |
| Your role is view-only | You see the queue and the detail; there are no buttons to change anything. |

### FAQ
- **Does the business see my internal note?** No. It sees the status and the messages you write to it. The internal note is team only.
- **Can I reopen a resolved one?** No: resolved is final. That is why it asks for a reason first.
- **Why does an incident a door staff member reported not show?** Only the ones the business **escalated** or the system flagged by itself show; the business closes the rest.
- **Where do I see the ticket's scans?** In the detail (RELATED TICKETS AND SCANS) and, in full, in that date's audit.
