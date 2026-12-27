# Super Admin › Eventos y boletos › Modo puerta · Door mode audit

_Pantallas: **Super Admin › Eventos y boletos › Modo puerta** (`/admin/eventos/puerta`, y `?fecha=` para una puerta), la **Auditoría de la puerta** de una fecha
(`/admin/eventos/puerta/auditoria?fecha=`) y **Buscar boleto → la ficha del boleto** (ESCANEOS EN LA PUERTA). Permiso: Eventos (ver); exportar pide Eventos
(exportar). Solo las ciudades de tu equipo. Escritorio y teléfono. Versión: 10 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Solo lectura**, para revisar un «me cobraron y no entré» o un problema en la puerta. Nadie vende en la puerta.
- **AHORA**: las puertas del día (2 horas antes de las puertas hasta 2 horas después del final) con adentro, faltan, rechazados, repetidos y
  cuántas puertas abiertas. **ÚLTIMOS 7 DÍAS**: las fechas que tuvieron escaneos. «Ninguna puerta abierta ahora» si no hay.
- **Una fecha**: **ADENTRO · FALTAN · RECHAZADOS · REPETIDOS** (repetidos = ya habían entrado), **POR PUERTA**, **SESIONES DE PORTERO** (quién, en
  qué puerta, desde qué hora, cuántos dejó entrar y cuántos rechazó; los del equipo del negocio dicen «equipo del negocio»), **ÚLTIMOS EN LA
  PUERTA** (resultado, puerta y hora) e **INCIDENCIAS**. Se pone al día cada 10 segundos.
- **La ficha de un boleto** suma **ESCANEOS EN LA PUERTA**: cada vez que pasó por la puerta, con el resultado (VÁLIDO, YA ENTRÓ, QR ANULADO…), la
  puerta, quién lo escaneó, la fecha y la hora, y si entró **a mano** con su motivo. Sirve de evidencia en una disputa.
- **Auditoría y exportar** (el botón de arriba en una fecha): las cifras (ENTRARON, RECHAZADOS, REPETIDOS con cuántos fueron sin conexión, SIN CONEXIÓN, A MANO con
  motivo, INCIDENCIAS con cuántas se escalaron), las **sesiones de portero** (cada una es un teléfono: abierta, cerrada, revocada o CUENTA SIN ACCESO: esa cuenta no puede entrar ahora, con su reloj), **ESCANEOS · N** uno
  por uno (**hora del servidor con segundos**, persona con nombre corto, boleto con los últimos 4 del código, resultado, puerta, portero y **cómo y por qué**: a mano con su
  motivo; sin conexión con cuándo subió y cómo quedó; un repetido con su primera entrada), con filtros con su cifra (Todos · Rechazados y repetidos · A mano · Sin conexión ·
  Salidas) y por puerta, y páginas por cursor, y **LO QUE HIZO EL NEGOCIO EN LA PUERTA** (cambios de aforo y reglas, porteros invitados, códigos reenviados o revocados,
  lo que escaló), con quién y por qué.
- **Exportar CSV** (cinco: lista de asistencia, cierre de la noche, todos los escaneos, sesiones de portero y lo que hizo el negocio): pide el permiso
  **Eventos (exportar)** (el rol Admin lo tiene; Ciudad y los demás no) y un **motivo**. Cada exportación queda en el registro de exportaciones y en la
  auditoría del equipo con tu nombre, el motivo y cuántas filas. Los archivos **no llevan teléfonos ni correos**: solo nombre corto y los últimos 4 del código.
  Si el archivo llega al tope de 50,000 filas, la pantalla lo avisa («el archivo llegó al tope…») y el archivo trae las primeras 50,000.
- Ningún dato de la puerta trae teléfonos completos ni montos.

- **TELÉFONOS DE LA PUERTA** (en Modo puerta): los revocados y los que esperan permiso en tus ciudades. Lo normal es que lo decida el negocio. Aquí se
  decide cuando nadie allí puede, como el dueño que perdió su único teléfono y no tiene llave de acceso. Pide permiso para aprobar en Eventos y un motivo:
  escribe **cómo comprobaste quién es**. Queda en la auditoría.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| El dueño perdió su único teléfono y no puede permitirse el nuevo | Llama al teléfono del negocio, no al que te dé la persona; pide un dato que solo sepa el dueño; y toca **Permitir** en el teléfono que espera, con el motivo. |
| Ese negocio, o ese teléfono, es tuyo | No puedes decidirlo: lo decide otra persona del equipo. |
| Un cliente dice que pagó y no lo dejaron entrar | Busca el boleto: en ESCANEOS ves si se escaneó, con qué resultado, en qué puerta y quién. Sin escaneos, nunca llegó a la puerta. |
| Un boleto aparece YA ENTRÓ dos veces | El primero entró; los demás fueron intentos con el mismo QR (fotos o capturas). Revisa las puertas y las horas. |
| Una entrada «a mano» | Dice el motivo (no trajo el QR, el QR no se lee…) y el portero que la marcó. |
| La fecha es de una ciudad que no es tuya | No sale. |
| Un boleto entró dos veces sin señal | En ESCANEOS: VÁLIDO en una puerta y REPETIDO · SIN CONEXIÓN en la otra; gana el primero por la hora (corregida). |
| Quieres un CSV y tu rol no exporta | La pantalla dice «Tu rol no puede exportar»; pide el permiso a un Admin. Nada se descarga. |
| La fecha es de un negocio tuyo (eres dueño o de su equipo) | No se descarga: «Esa fecha es de un negocio tuyo: la exporta otra persona del equipo». |
| Exportas sin escribir el motivo | No se descarga: el motivo es obligatorio y queda en la auditoría. |
| El archivo llega al tope de filas | Se descarga con las primeras 50,000 y sale el aviso; filtra por fecha o puerta para ver el resto. |

## Preguntas frecuentes
- **¿Puedo marcar una entrada desde aquí?** No: es solo lectura. La puerta la marca el portero o el negocio.
- **¿Las exportaciones llevan el teléfono del cliente?** No. Ni teléfonos ni correos ni montos; solo nombre corto y los últimos 4 del código del boleto.
- **¿Quién ve que exporté?** El equipo: queda tu nombre, el motivo, la fecha y el número de filas en la auditoría. El negocio no lo ve.
- **¿Cuánto se guardan los escaneos?** Quedan en la auditoría (solo inserción, no se borran ni se cambian).
- **¿Y las entradas sin conexión?** Salen marcadas **SIN CONEXIÓN**, con la hora del teléfono corregida, cuándo llegaron y si el reloj estaba
  desviado. Si dos puertas dejaron entrar el mismo boleto sin señal, una queda **REPETIDO** («decidido otra vez al subir otra puerta») y hay una
  incidencia. Las sesiones de portero dicen cuántos escaneos subieron sin conexión y si el teléfono se revocó.

## English

### What it does
- **Read-only**, to review an «I was charged and did not get in» or a problem at the door. Nobody sells at the door.
- **NOW**: today's doors (from 2 hours before doors open until 2 hours after the end) with inside, to come, rejected, repeated and how many doors
  are open. **LAST 7 DAYS**: the dates that had scans. «No door open now» if there are none.
- **One date**: **INSIDE · TO COME · REJECTED · REPEATED** (repeated = had already come in), **BY DOOR**, **DOOR STAFF SESSIONS** (who, at which
  door, since what time, how many they let in and how many they rejected; the business team's say «business team»), **LATEST AT THE DOOR**
  (result, door and time) and **INCIDENTS**. It refreshes every 10 seconds.
- **A ticket's page** adds **DOOR SCANS**: every time it went through the door, with the result (VALID, ALREADY IN, QR VOIDED…), the door, who
  scanned it, the date and time, and whether it came in **by hand** with its reason. It serves as evidence in a dispute.
- **Audit and export** (the button at the top of a date): the figures (CAME IN, REJECTED, REPEATED with how many were offline, OFFLINE, BY HAND with a reason,
  INCIDENTS with how many were escalated), the **door sessions** (each one is a phone: open, closed, revoked or ACCOUNT BLOCKED: that account cannot sign in right now, with its clock), **SCANS · N** one by one (**server time
  with seconds**, person with a short name, ticket with the last 4 of the code, result, door, door staff and **how and why**: by hand with its reason; offline with when it
  uploaded and how it ended; a repeat with its first entry), with filters with their count (All · Rejected and repeated · By hand · Offline · Exits) and by door, and cursor
  pages, and **WHAT THE BUSINESS DID AT THE DOOR** (capacity and rule changes, door staff invited, codes resent or revoked, what it escalated), with who and why.
- **Export CSV** (five: attendance list, night close-out, every scan, door sessions and what the business did): needs the **Events (export)**
  permission (the Admin role has it; City and the others do not) and a **reason**. Every export is kept in the export log and in the team audit
  with your name, the reason and how many rows. The files **carry no phones or emails**: only a short name and the last 4 of the code. If the file
  reaches the 50,000-row limit, the screen says so («the file reached the limit…») and the file carries the first 50,000.
- No door data carries full phone numbers or amounts.

- **DOOR PHONES** (in Door mode): the revoked ones and the ones waiting in your cities. Normally the business decides. It is decided here when nobody there
  can, such as the owner who lost their only phone and has no passkey. It needs permission to approve in Events and a reason: write **how you checked who
  they are**. It stays in the audit log.

### What happens in each case
| Case | What happens |
|---|---|
| The owner lost their only phone and cannot allow the new one | Call the business's phone, not one the person gives you; ask for something only the owner knows; and tap **Allow** on the waiting phone, with the reason. |
| That business, or that phone, is yours | You cannot decide it: someone else on the team does. |
| A customer says they paid and were not let in | Look up the ticket: in SCANS you see whether it was scanned, with what result, at which door and by whom. With no scans, it never reached the door. |
| A ticket shows ALREADY IN twice | The first one got in; the others were attempts with the same QR (photos or screenshots). Check the doors and the times. |
| An entry «by hand» | It shows the reason (did not bring the QR, the QR does not read…) and the door staff member who marked it. |
| The date is in a city that is not yours | It does not show. |
| A ticket got in twice with no signal | In SCANS: VALID at one door and REPEATED · OFFLINE at the other; the first one wins by time (corrected). |
| You want a CSV and your role cannot export | The screen says «Your role cannot export»; ask an Admin for the permission. Nothing is downloaded. |
| The date belongs to a business of yours (you own it or are on its team) | Nothing is downloaded: «That date belongs to a business of yours: another team member exports it». |
| You export without writing the reason | It does not download: the reason is required and goes in the audit. |
| The file reaches the row limit | It downloads with the first 50,000 and the notice shows; filter by date or door to see the rest. |

### FAQ
- **Can I mark an entry from here?** No: it is read-only. The door staff member or the business marks it at the door.
- **Do the exports carry the customer's phone?** No. No phones, no emails, no amounts; only a short name and the last 4 of the ticket code.
- **Who sees that I exported?** The team: your name, the reason, the date and the number of rows stay in the audit. The business does not see it.
- **How long are scans kept?** They stay in the audit (insert-only, never deleted or changed).
- **What about offline entries?** They show marked **OFFLINE**, with the phone's corrected time, when they arrived and whether the clock was off.
  If two doors let the same ticket in without signal, one stays **REPEATED** («decided again when another door uploaded») and there is an
  incident. Door staff sessions show how many scans were uploaded offline and whether the phone was revoked.
