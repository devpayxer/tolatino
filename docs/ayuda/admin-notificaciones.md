# Super Admin: Notificaciones · Super Admin: Notifications

_Pantallas: **Super Admin › Notificaciones** (`/admin/notificaciones`) con sus pestañas **Plantillas**, **Envíos**, **Push**, **SMS y WhatsApp**,
**Plantillas de WhatsApp**, **Correos** y **Reglas**. Ver: Notificaciones · ver. Editar una plantilla, mandar una plantilla de WhatsApp a Meta y simular su
respuesta en el sandbox: Notificaciones · editar. Las cifras son de las ciudades de quien mira. Escritorio y teléfono; «SMS y WhatsApp» y «Plantillas de
WhatsApp» en español y en inglés (el selector de idioma del admin). Versión: 14 nov 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Plantillas:** cada aviso con su texto en español y en inglés, editable con motivo (queda en la auditoría). Solo deja usar las variables que la plantilla ya
  tenía. **Primer mensaje a un negocio por WhatsApp o SMS** (Doctores, Iglesias, Profesionales y los de un servicio delicado) no se guarda sin el 911 y el 988; cada cuántos días se repite está
  en Configuración › El Compa. En los avisos de una cita por contestar se ve y se edita el texto que sale, con hasta cuándo contesta el negocio (`{vence}`); cambiar «Push» o «Abre en» no
  toca el texto. **El código para entrar** (`cuenta_codigo`) también se edita aquí, pero siempre tiene que llevar `{codigo}`; al final del SMS To'Latino agrega la línea
  que el teléfono reconoce para llenar el código solo (esa no se edita).
- **Envíos:** cada aviso con su tipo, a quién, la hora y si salió por SMS y por push. Lo que dice el aviso no se enseña; de quien no tiene nombre, solo los
  últimos 2 números de su teléfono.
- **SMS y WhatsApp:** la **entrega** de cada SMS, que sale por **un solo camino** (avisos, el código para entrar, los SMS a números sin cuenta y El Compa por
  SMS): enviado, **entregado** (lo confirma el operador por el aviso firmado de Telnyx), **en reintento**, **falló** o **sin proveedor**, con sus intentos. Sin
  teléfonos: solo los últimos 4. También la entrega de WhatsApp (los avisos firmados de Meta) y el **tope global de remitentes** con sus alertas.
- **Plantillas de WhatsApp:** las de To'Latino para escribir primero por WhatsApp (el código, tus boletos, tu cita confirmada y «te respondió Soporte», en
  español y en inglés) con su **estado en Meta**: borrador, en revisión en Meta, aprobada, rechazada (con el motivo de Meta), pausada o deshabilitada.
  **Mandar a Meta** pide el motivo; la respuesta de Meta llega sola, firmada.
- **Correos:** cada correo de la bandeja (recibos, confirmar el correo, Soporte, el resumen semanal, campañas) con su tipo, la hora y su estado. El asunto y lo que dice no se enseñan.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| El proveedor no acepta un SMS o el operador no lo entrega | Se reintenta con espera creciente (2, 4, 8 min de fábrica) hasta el tope de intentos (3). Lo permanente (el número pidió STOP, número inválido) no se reintenta. |
| El SMS lleva un código para entrar y el código vence antes del próximo intento | No se reintenta: queda «falló». La persona pide otro. |
| Llega el aviso de entrega de un intento VIEJO | No cambia nada: solo el último intento decide. |
| Más de 60 números distintos escriben en un minuto (WhatsApp y SMS) | A los que pasan el tope no se les contesta en ese minuto; a los Admins les llega «Muchos números escriben a la vez» (una vez cada 10 minutos). STOP siempre se respeta. El tope está en Sistema › Configuración › Avisos y canales. |
| Alguien escribe STOP | Se anota la baja siempre, aunque escriba a un número que no está en la lista, y vale para todos los números de To'Latino. Desde ahí no sale ningún SMS a ese teléfono, salvo dos: el código que la persona pide para entrar o para su cuenta (hasta 5 al día) y una sola confirmación de ese STOP. Quién la manda se elige en Sistema › Configuración › Avisos y canales: de fábrica, Telnyx (tiene que estar encendida en su cuenta) y nosotros ninguna; si pones la nuestra, apaga la de Telnyx. Un segundo STOP no se confirma. Vale la hora de cada mensaje, no el orden en que se procesa; con la misma hora o sin hora, gana STOP. Si la baja no se puede leer, el SMS espera en la cola. Un STOP o START sin una hora que se pueda leer les deja una alerta a los Admins (una cada 10 minutos, solo con los últimos cuatro del teléfono). El tope de códigos al día entre todos los que los piden está en Configuración › Avisos y canales (12 de fábrica). En Notificaciones queda «baja» y en la entrega de SMS «PIDIÓ STOP»: no cuenta como fallido. Un START a ese mismo número, o al de To'Latino, la quita. |
| Una plantilla de WhatsApp está en revisión | Su texto no cambia hasta que Meta conteste. Rechazada, se corrige y se manda otra vez. |
| Sandbox | Ningún SMS sale a un teléfono: el simulador contesta como Telnyx (570-555-0911 falla una vez, 570-555-0912 es inválido, 570-555-0913 no contesta una vez). Las plantillas de WhatsApp van al simulador de Meta y su respuesta se simula aquí («Simular: aprobada / rechazada»). |
| Producción sin las cuentas de Telnyx y Meta | Los SMS quedan «sin proveedor» y salen cuando lleguen las llaves; «Mandar a Meta» dice que falta la cuenta. |

## Preguntas frecuentes
**¿Por qué un SMS dice «entregado» y otro solo «enviado»?** «Enviado» = el proveedor lo aceptó; «entregado» = el operador del teléfono confirmó que llegó.
**¿Dónde cambio cuántas veces se reintenta?** Sistema › Configuración › Avisos y canales (intentos y la espera del primer reintento).
**¿Puedo ver el teléfono de un SMS?** No: aquí solo los últimos 4. La persona y su historial están en Usuarios 360°.

## Avisos reservados
En Envíos y Correos, un aviso reservado dice «Reservado» en vez del nombre de su plantilla. Ves a quién, cuándo y si llegó.

## English

_Screens: **Super Admin › Notifications** (`/admin/notifications`) with its tabs **Templates**, **Sends**, **Push**, **SMS and WhatsApp**,
**WhatsApp templates**, **Emails** and **Rules**. View: Notifications · view. Edit a template, send a WhatsApp template to Meta and simulate its
answer in the sandbox: Notifications · edit. The numbers are for the cities of whoever is looking. Desktop and phone; «SMS and WhatsApp» and
«WhatsApp templates» in Spanish and English (the admin language selector)._

### What it does
- **Templates:** every notification with its text in Spanish and English, editable with a reason (it goes to the audit log). It only lets you use
  the variables the template already had. **First message to a business by WhatsApp or SMS** (Doctors, Churches, Professionals and the ones with a sensitive service) is not saved without 911 and 988; how
  many days until it repeats is in Configuration › El Compa. For the notices about a booking to answer you see and edit the text that goes out, with how long the
  business has to reply (`{vence}`); changing «Push» or «Opens in» does not touch the text. **The sign-in code** (`cuenta_codigo`) is also edited here, but it must always carry `{codigo}`; at the
  end of the SMS To'Latino adds the line the phone recognizes to fill in the code on its own (that one is not editable).
- **Sends:** each notification with its type, who it went to, the time and whether it went out by SMS and push. What the notification says is not shown; for
  someone without a name, only the last 2 digits of their phone.
- **SMS and WhatsApp:** the **delivery** of every SMS, which goes out through **one path** (notifications, the sign-in code, SMS to numbers
  without an account and El Compa by SMS): sent, **delivered** (confirmed by the carrier through Telnyx's signed notice), **retrying**,
  **failed** or **no provider**, with its attempts. No phone numbers: only the last 4. Also the delivery of WhatsApp (Meta's signed notices) and
  the **global sender cap** with its alerts.
- **WhatsApp templates:** To'Latino's templates to write first on WhatsApp (the code, your tickets, your confirmed appointment and «Support
  replied you», in Spanish and English) with their **status at Meta**: draft, in review at Meta, approved, rejected (with Meta's reason), paused
  or disabled. **Send to Meta** asks for a reason; Meta's answer arrives on its own, signed.
- **Emails:** every email in the outbox (receipts, confirm the email, Support, the weekly summary, campaigns) with its type, time and status. The subject and what it says are not shown.

### What happens in each case
| Case | What happens |
|---|---|
| The provider does not accept an SMS or the carrier does not deliver it | It is retried with growing waits (2, 4, 8 minutes by default) up to the attempt cap (3). Permanent failures (the number asked for STOP, invalid number) are not retried. |
| The SMS carries a sign-in code and the code expires before the next attempt | It is not retried: it stays «failed». The person asks for another. |
| The delivery notice of an OLD attempt arrives | Nothing changes: only the last attempt decides. |
| More than 60 different numbers text in one minute (WhatsApp and SMS) | Those over the cap get no reply that minute; Admins get «Many numbers are texting at once» (once every 10 minutes). STOP is always honored. The cap is in System › Configuration › Notifications and channels. |
| Someone texts STOP | The opt-out is always recorded, even if they text a number that is not on the list, and it applies to every To'Latino number. From then on no SMS goes out to that phone, except two: the code the person asks for to sign in or for their account (up to 5 a day) and a single confirmation of that STOP. Who sends it is chosen in System › Configuration › Notifications and channels: by default Telnyx (it must be turned on in its account) and we send none; if you choose ours, turn Telnyx's off. A second STOP is not confirmed. Each message's time counts, not the order it is processed in; with the same time or no time, STOP wins. If the opt-out can't be read, the SMS waits in the queue. A STOP or START with no readable time leaves the Admins an alert (one every 10 minutes, only the phone's last four). The daily cap on codes across everyone asking is in Configuration › Notifications and channels (12 by default). Notifications shows it as opted out and SMS delivery as «OPTED OUT»: it does not count as failed. A START to that same number, or to To'Latino's, lifts it. |
| A WhatsApp template is in review | Its text does not change until Meta answers. If rejected, it is fixed and sent again. |
| Sandbox | No SMS goes out to a phone: the simulator answers like Telnyx (570-555-0911 fails once, 570-555-0912 is invalid, 570-555-0913 does not answer once). WhatsApp templates go to the Meta simulator and its answer is simulated here («Simulate: approved / rejected»). |
| Production without the Telnyx and Meta accounts | SMS stay «no provider» and go out when the keys arrive; «Send to Meta» says the account is missing. |

### FAQ
**Why does one SMS say «delivered» and another only «sent»?** «Sent» = the provider accepted it; «delivered» = the phone's carrier confirmed it arrived.

**Where do I change how many times it is retried?** System › Configuration › Notifications and channels (attempts and the wait before the first retry).

**Can I see the phone number of an SMS?** No: here only the last 4. The person and their history are in Users 360°.

### Private notices
In Sends and Emails, a private notice says “Private” instead of its template name. You see who, when and whether it arrived.
