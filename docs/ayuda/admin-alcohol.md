# Super Admin: alcohol · Super Admin: alcohol

_Pantallas: ADM-COLAS (`/admin/colas`: colas **Licencias** y **Alcohol**, `/admin/colas/licencias-licor`), Negocios 360° › **Alcohol**, Usuarios
360° › **Alcohol**, Catálogo › **Alcohol** (reglas y direcciones sin alcohol), Sistema › Interruptores (grupo **Alcohol**), Sistema ›
Configuración (**Alcohol · edad, identificación y cobro**), Analítica › **Alcohol**, Transacciones › Con alcohol. Teléfono y escritorio.
Para el equipo de To'Latino. Versión: 14 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
La venta de alcohol la decide siempre **la base de datos**, con una sola pregunta que hacen el carrito, el pago, el panel y el despacho, y
que se repite al confirmar el pedido. Devuelve el **primer motivo** por el que no se puede, en este orden: candado de producción, ciudad
apagada, licencia, negocio, artículo, límite, hora, pago, edad, modo, dirección y pedido activo. Ningún interruptor ni pantalla salta un
motivo. El equipo no vende nada: **verifica licencias, fija reglas, pausa y revisa casos**, siempre con motivo y con auditoría.

### Licencias de licor (cola Licencias · dos personas)
- El negocio envía su licencia desde el panel; llega a la cola **Licencias** (plazo de 72 horas, Configuración › Colas).
- **Paso 1 de 2:** una persona abre el registro del PLCB (**Abrir el registro del PLCB**) y compara el **LID, el nombre y el vencimiento**.
  Registra el **tipo según el registro**, el **vencimiento**, los **permisos** (vino, bebidas listas, domingo, licencia de transportista con
  su vencimiento) y una nota de lo que comparó (3 a 300 letras). Toca **Guardar paso 1**.
- **Paso 2 de 2:** **otra** persona del equipo lo confirma (**Confirmar · paso 2 de 2**). El paso 1 vale **72 horas**; si la licencia cambia
  en medio (número, documento o un envío nuevo), el paso 1 se cancela solo y hay que repetirlo. Se puede **Cancelar el paso 1** con motivo.
- **No puedes** verificar ni confirmar una licencia de **tu propio negocio** ni de una cuenta que se juntó con la tuya.
- **No se pudo verificar:** una persona, con motivo (no aparece en el registro, el documento no se lee, está vencida, el nombre no coincide).
  El negocio ve el motivo y puede enviarla otra vez; mientras tanto no vende.
- **Revocar** (desde Negocios 360° › Alcohol): la licencia deja de valer y todo su alcohol se pausa; motivos: el PLCB la canceló, se
  verificó por error o el negocio cambió de dueño. Quien revoca decide con el permiso de la cola Licencias.
- **Licencias de licor por vencer:** `/admin/colas/licencias-licor` y Analítica › Alcohol. El negocio recibe avisos a 30, 7 y 1 día; al
  vencer, su alcohol se pausa solo.

### Cola Alcohol (casos de cuentas)
- El sistema abre un caso por persona cuando: **declaró menos de 21 y volvió a declarar**, **la identificación en la mano era de menos de 21**,
  **no se entregó porque la persona estaba tomada** o hubo **tres pedidos sin una revisión de identificación en regla en 90 días**.
  Plazo de 24 horas (Configuración › Colas). La ven Admin, Ciudad manager, Verificador, Soporte y Lectura; decide quien tiene la
  aprobación de colas.
- En el caso ves las **declaraciones de edad** (solo «ok» o «menor», nunca la fecha) y las **revisiones de identificación** (sin datos de
  la identificación) de esa persona.
- Decides: **Cerrar sin acción** (con motivo) o **Quitar alcohol y avisar** (necesita el permiso de retirar cuentas): motivos
  devoluciones repetidas por falta de identificación, declaró 21 o más siendo menor, pidió para un menor u orden legal (**sin apelación**).
- La persona recibe «Tu cuenta ya no puede pedir alcohol» con el motivo; lo demás de su cuenta sigue igual. Para devolverle el alcohol
  (Usuarios 360° › Alcohol): revisado, se pausó por error o la apelación se aceptó.
- No decides casos de tu propia cuenta ni de una que se juntó con la tuya.

### Pausas
- **Artículo:** Negocios 360° › Alcohol › el artículo › pausar. Motivos: el contenido no coincide con la etiqueta, queja de un cliente o
  producto retirado.
- **Negocio:** pausa todo su alcohol. Motivos: queja de un cliente, revisión en curso de la licencia o pedido del PLCB.
- **Cuenta:** quitar el alcohol a una persona (arriba).
- Cada pausa pide una explicación para el negocio o la persona (3 a 300 letras), queda en la auditoría y llega como aviso. El negocio ve
  un aviso rojo con el motivo. Reanudar también pide motivo. Quien tiene el permiso de editar negocios pausa; no puedes pausar un negocio tuyo.

### Reglas y direcciones sin alcohol (Catálogo › Alcohol · dos personas)
- **Reglas vigentes por tipo de licencia (Pennsylvania):** horas por día (y el domingo con permiso), límite por clase en oz, qué clases se
  entregan, si exige licencia de transportista, si exige constancia RAMP, **solo con tarjeta** y **un pedido a la vez**. Cada versión es
  nueva y **solo se agrega**: nada se sobrescribe y un pedido ya pagado conserva la regla con la que se vendió.
- Los valores de fábrica **no están confirmados por el abogado** y la pantalla lo dice (**SIN CONFIRMAR** o **CONFIRMADA**). Ninguna regla se
  enciende en producción sin esa confirmación.
- **Nueva versión:** parte de la vigente, con motivo (3 a 200 letras) y la marca de confirmada por el abogado. Solo la propone el equipo de
  **todas las ciudades**. Otra persona la confirma con **Revisé el antes y el después** y una nota de lo que revisó.
- **Direcciones sin alcohol:** zonas por códigos postales de 5 números (municipio sin venta de alcohol, escuela o universidad, otro local
  con licencia u otra), de una ciudad o de todas. Se **ponen** y se **retiran** (nunca se borran), con motivo, también en dos pasos. Una
  dirección fuera de Pennsylvania, sin el número exacto o dentro de una zona activa no recibe alcohol.
- Una propuesta espera **72 horas** a la segunda persona; pasado ese plazo hay que proponerla otra vez.

### Interruptores y candado de producción
- Sistema › Interruptores, grupo **Alcohol**, **por ciudad y apagados de fábrica** (también en el sandbox): **Venta de alcohol**
  (recoger, con licencia vigente y edad declarada) y **Entrega de alcohol** (a domicilio con identificación en la puerta). Hay otros dos
  interruptores en el grupo (bebidas de bares y discotecas, y alcohol por DoorDash Drive) que no venden alcohol hoy.
- **Candado de producción:** en producción **no se vende alcohol** mientras no exista la clave `alcohol.abogado_ok`. Solo la pone una
  migración fechada que cite la decisión del fundador después de la respuesta del abogado. La app, Configuración y el Super Admin **no la
  pueden escribir, cambiar ni borrar**. Mientras el candado esté puesto, encender un interruptor no vende nada en producción: el motivo que
  ve el cliente es «La venta de alcohol todavía no está disponible».
- **Quién puede llevar:** la base solo acepta al repartidor **del propio negocio** con una constancia RAMP aprobada y vigente. DoorDash
  Drive, Uber, el repartidor independiente, Mandao y Envíos no llevan alcohol. Las constancias se revisan en
  **Repartidores › Constancias RAMP** (aprobar, rechazar con motivo o revocar; «Ver» abre el archivo con un enlace de 5 minutos que queda en la
  auditoría). Nadie revisa la constancia de su propio negocio ni la suya. Sin una aprobada, el pedido con alcohol es solo para recoger.
- **Confirmar la vuelta:** el cierre de un pedido que volvió a la tienda lo hace el equipo del negocio; el dinero lo termina un barrido y, si
  a los 7 días no terminó, abre una alerta de dinero («refund_stuck») que sigue el equipo.

### Configuración › Alcohol · edad, identificación y cobro
Valores de fábrica, editables con motivo: declaración de edad vale **180 días** (30 a 365); espera tras declarar menos de 21, **24 horas**;
declaraciones al día, **5**; revisiones de identificación por pedido, **5**; minutos que vale una revisión en regla, **15**; distancia
máxima de la revisión a la dirección, **200 m**; cargo por reponer lo devuelto, **$0**; minutos para cerrar la vuelta sin el aviso del
repartidor, **45**; **% de la comisión de la ciudad** y **% de las líneas con alcohol** para el cargo de servicio, **100** cada uno; y el
plazo de la cola Alcohol, **24 horas**.

## Cómo se usa
- **Verificar una licencia:** Colas › Licencias › el caso › compara con el registro › tipo, vencimiento, permisos y nota › **Guardar paso 1**.
  Otra persona: el mismo caso › **Confirmar · paso 2 de 2**.
- **Pausar:** Negocios 360° › **Alcohol** › pausar el negocio o un artículo › motivo › explicación para el negocio › confirmar.
- **Quitar o devolver el alcohol a una cuenta:** Usuarios 360° › **Alcohol** (o el caso de la cola) › motivo › **Quitar alcohol y avisar**.
- **Cambiar una regla o una zona:** Catálogo › **Alcohol** › **Nueva versión** (o agregar/retirar zona) › motivo › guardar; otra persona
  lo confirma en **Esperan a otra persona**.
- **Ver cifras:** Analítica › Alcohol (pedidos de 7 y 30 días, los que no se entregaron por la identificación, licencias por vencer y
  vencidas, casos abiertos, por ciudad). Solo cifras: el detalle de un pedido está en Transacciones › Con alcohol.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Una sola persona hace los dos pasos | No se puede: la base no deja que confirme quien propuso. |
| Pasan 72 horas entre el paso 1 y el 2 | El paso 1 vence: hay que hacerlo otra vez. |
| El negocio cambia el número o envía de nuevo | El paso 1 se cancela solo. |
| Una licencia vence | El alcohol del negocio se pausa solo; la renovación enviada no corta la venta hasta su fecha. |
| Revocas una licencia | Todo el alcohol del negocio se pausa y recibe el aviso con el motivo. |
| Una cuenta repite los mismos hechos | Se abre un caso en la cola Alcohol (uno abierto por persona). |
| Quitas el alcohol por orden legal | Sin apelación; el aviso lo dice. |
| Una regla cambia | Los pedidos ya pagados conservan la que los vendió. |
| El interruptor está encendido pero hay candado | En producción no se vende: motivo «todavía no está disponible». |
| Tu rol solo ve la cola | No ves los botones de decidir. |

## FAQ
- **¿Le decimos a alguien que algo «es legal»?** No. El Compa y el equipo remiten a la licencia verificada del negocio y a las reglas que se
  ven en pantalla; lo legal lo responde el abogado.
- **¿Podemos saltar un motivo para un caso especial?** No. No hay parámetro ni interruptor que salte un motivo de la decisión de venta.
- **¿Se guarda la fecha de nacimiento o una foto de una identificación?** Nunca. Solo «ok» o «menor» de la edad y el resultado de cada revisión
  con su hora y quién la hizo.
- **¿Quién puede cambiar una regla?** El equipo de todas las ciudades, con motivo y con una segunda persona.
- **¿Dónde veo qué hizo cada persona del equipo?** En la auditoría del negocio o de la cuenta (Negocios 360° y Usuarios 360°, Historial).

## English

### What it does
Alcohol sales are always decided by **the database**, with a single question asked by the cart, checkout, the dashboard and dispatch, and
repeated when the order is confirmed. It returns the **first reason** it cannot be sold, in this order: production lock, city off, license,
business, item, limit, hour, payment, age, mode, address and active order. No switch or screen skips a reason. The team sells nothing: it
**verifies licenses, sets rules, pauses and reviews cases**, always with a reason and an audit trail.

#### Liquor licenses (Licenses queue · two people)
- The business sends its license from the dashboard; it lands in the **Licenses** queue (72-hour deadline, Configuration › Queues).
- **Step 1 of 2:** one person opens the PLCB registry (**Open the PLCB registry**) and compares the **LID, name and expiration**. They record the
  **type per registry**, the **expiration**, the **permits** (wine, ready-to-drink, Sunday, transporter license with its expiration) and a note
  of what they compared (3 to 300 characters). Tap **Save step 1**.
- **Step 2 of 2:** **another** team member confirms it (**Confirm · step 2 of 2**). Step 1 is valid for **72 hours**; if the license changes in
  between (number, document or a new submission), step 1 cancels itself and must be repeated. You can **Cancel step 1** with a reason.
- You **cannot** verify or confirm a license from **your own business** or an account merged with yours.
- **Could not verify:** one person, with a reason (not in the registry, unreadable document, expired, name does not match). The business sees the
  reason and can send it again; meanwhile it does not sell.
- **Revoke** (from Business 360° › Alcohol): the license stops counting and all its alcohol is paused; reasons: the PLCB cancelled it, verified
  by mistake or the business changed owner. Whoever revokes decides with the Licenses queue permission.
- **Liquor licenses expiring:** `/admin/colas/licencias-licor` and Analytics › Alcohol. The business gets notices at 30, 7 and 1 day; when it
  expires, its alcohol pauses on its own.

#### Alcohol queue (account cases)
- The system opens one case per person when they: **stated under 21 and stated again**, **showed an ID under 21 in hand**, **were not handed
  the order because they were intoxicated** or had **three orders without a passing ID check in 90 days**. 24-hour deadline (Configuration ›
  Queues). Admin, City manager, Verifier, Support and Read-only see it; whoever has queue approval decides.
- In the case you see the person's **age statements** (only "ok" or "under", never the date) and **ID checks** (no ID data).
- You decide: **Close with no action** (with a reason) or **Remove alcohol and notify** (needs the permission to remove accounts): reasons
  repeated returns for no ID, stated 21+ while under 21, ordered for a minor or legal order (**no appeal**).
- The person receives "Your account can no longer order alcohol" with the reason; everything else on the account stays the same. To give the
  alcohol back (Users 360° › Alcohol): reviewed, paused by mistake or the appeal was accepted.
- You do not decide cases on your own account or one merged with yours.

#### Pauses
- **Item:** Business 360° › Alcohol › the item › pause. Reasons: content does not match the label, customer complaint or recalled product.
- **Business:** pauses all its alcohol. Reasons: customer complaint, license under review or PLCB request.
- **Account:** remove alcohol from a person (above).
- Each pause needs an explanation for the business or person (3 to 300 characters), goes in the audit log and arrives as a notice. The
  business sees a red notice with the reason. Resuming also needs a reason. Whoever has the permission to edit businesses pauses; you cannot
  pause your own business.

#### Rules and no-alcohol addresses (Catalog › Alcohol · two people)
- **Current rules by license type (Pennsylvania):** hours per day (and Sunday with a permit), limit per class in oz, which classes are
  delivered, whether a transporter license is required, whether a RAMP certificate is required, **card only** and **one order at a time**.
  Each version is new and **append only**: nothing is overwritten and an order already paid keeps the rule it was sold under.
- Default values are **not confirmed by the lawyer** and the screen says so (**UNCONFIRMED** or **CONFIRMED**). No rule goes live in production
  without that confirmation.
- **New version:** starts from the current one, with a reason (3 to 200 characters) and the lawyer-confirmed mark. Only the team for **all
  cities** proposes it. Another person confirms it with **I reviewed the before and after** and a note of what they reviewed.
- **No-alcohol addresses:** areas by 5-digit ZIP codes (dry municipality, school or campus, another licensed venue or other), for one city or
  all. They are **added** and **retired** (never deleted), with a reason, also in two steps. An address outside Pennsylvania, without the exact
  number or inside an active area does not receive alcohol.
- A proposal waits **72 hours** for the second person; after that it must be proposed again.

#### Switches and the production lock
- System › Switches, **Alcohol** group, **per city and off by default** (also in the sandbox): **Alcohol sales** (pickup, with a current license and
  declared age) and **Alcohol delivery** (to the door with ID checked). Two more switches are in the group (drinks from bars and clubs, and
  alcohol through DoorDash Drive) that do not sell alcohol today.
- **Production lock:** in production **no alcohol is sold** unless the `alcohol.abogado_ok` key exists. Only a dated migration citing the
  founder's decision after the lawyer's answer sets it. The app, Configuration and Super Admin **cannot write, change or delete it**. While
  the lock is on, turning a switch on sells nothing in production: the reason the customer sees is "Alcohol sales are not available yet".
- **Who can carry:** the database only accepts a driver **of the business itself** with an approved, current RAMP certificate. DoorDash Drive,
  Uber, independent drivers, Mandao and Shipments do not carry alcohol. Certificates are reviewed in
  **Drivers › RAMP certificates** (approve, reject with a reason, or revoke; “See” opens the file with a 5-minute link recorded in the audit
  log). Nobody reviews a certificate of their own business or their own. Without an approved one, an alcohol order is pickup only.
- **Confirming the return:** closing an order that went back to the store is done by the business's team; the money is finished by a sweep
  and, if it is not done after 7 days, it opens a money alert ("refund_stuck") the team follows.

#### Configuration › Alcohol · age, ID and charges
Default values, editable with a reason: the age statement lasts **180 days** (30 to 365); wait after stating under 21, **24 hours**; statements
per day, **5**; ID checks per order, **5**; minutes a passing check is valid, **15**; maximum distance from the check to the address, **200 m**;
restocking fee on returns, **$0**; minutes to close the return without the driver's notice, **45**; **% of the city commission** and **% of
the alcohol lines** for the service charge, **100** each; and the Alcohol queue deadline, **24 hours**.

### How to use it
- **Verify a license:** Queues › Licenses › the case › compare with the registry › type, expiration, permits and note › **Save step 1**. Another
  person: the same case › **Confirm · step 2 of 2**.
- **Pause:** Business 360° › **Alcohol** › pause the business or an item › reason › explanation for the business › confirm.
- **Remove or give back alcohol on an account:** Users 360° › **Alcohol** (or the queue case) › reason › **Remove alcohol and notify**.
- **Change a rule or an area:** Catalog › **Alcohol** › **New version** (or add/retire an area) › reason › save; another person confirms it
  under **Waiting for another person**.
- **See figures:** Analytics › Alcohol (7- and 30-day orders, those not handed over for ID, licenses expiring and expired, open cases, by
  city). Figures only: an order's detail is in Transactions › With alcohol.

### What happens in each case
| Case | What happens |
|---|---|
| One person does both steps | Not possible: the database does not let the proposer confirm. |
| 72 hours pass between step 1 and 2 | Step 1 expires: it must be done again. |
| The business changes the number or sends again | Step 1 cancels itself. |
| A license expires | The business's alcohol pauses on its own; a sent renewal does not cut sales before its date. |
| You revoke a license | All the business's alcohol pauses and it gets the notice with the reason. |
| An account repeats the same facts | A case opens in the Alcohol queue (one open per person). |
| You remove alcohol for a legal order | No appeal; the notice says so. |
| A rule changes | Orders already paid keep the rule that sold them. |
| The switch is on but the lock is set | In production nothing sells: reason "not available yet". |
| Your role only views the queue | You do not see the decision buttons. |

### FAQ
- **Do we tell anyone that something "is legal"?** No. El Compa and the team point to the business's verified license and to the rules on
  screen; legal questions are answered by the lawyer.
- **Can we skip a reason for a special case?** No. No parameter or switch skips a reason in the sales decision.
- **Is a date of birth or a photo of an ID kept?** Never. Only "ok" or "under" for age and the result of each check with its time and who did it.
- **Who can change a rule?** The all-cities team, with a reason and a second person.
- **Where do I see what each team member did?** In the business's or account's audit log (Business 360° and Users 360°, History).
