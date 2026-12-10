# Super Admin: SMS de promoción · Super Admin: Promotional texts

_Pantallas: **Super Admin › Sistema › Configuración › Avisos y canales › «SMS de promoción»** (`/admin/sistema/configuracion`), **Crecimiento ›
Campañas** (`/admin/crecimiento?t=camp`) y **Notificaciones › Envíos** (`/admin/notificaciones`). Cambiar el valor: Configuración · editar, con
motivo. Escritorio y teléfono, en español y en inglés. Versión: 10 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- Un solo interruptor decide si salen los **SMS de promoción**: **0 = apagados** (así viene de fábrica) · **1 = salen**.
- Con el interruptor **apagado**, ningún SMS de promoción sale, aunque la persona haya encendido «Novedades de To'Latino». Se cortan en el único
  camino por donde salen todos los SMS: no se ponen en la cola y lo que ya estaba en la cola tampoco sale.
- Son de promoción: las **campañas de Crecimiento por SMS**, la invitación a **publicar** un negocio que alguien recomendó, la invitación a
  **reclamar** la página de un negocio, **«¿Cómo estuvo tu pedido?»** (pedir reseña) y los **recordatorios de la prueba Pro** (quedan 10 días,
  termina el día…, último día).
- **Siguen saliendo siempre** los SMS que la persona necesita: el código para entrar y los dos pasos, lo de su pedido, cita, boleto, reserva, envío,
  Mandao, la invitación a la puerta y lo crítico (cancelaciones, cambios de fecha u hora).
- **Push, campana y correo no cambian:** la promoción sigue llegando a la campana, por push a quien lo tiene encendido y por correo.

## Cómo se usa
1. Sistema › Configuración › Avisos y canales › **SMS de promoción**.
2. Escribe **1** para encenderlos o **0** para apagarlos, elige o escribe el **motivo** y **Guardar**. Queda en la auditoría con antes → después.
3. El cambio aplica en segundos a todas las ciudades.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Interruptor apagado y una campaña por SMS | La campaña sale, pero solo queda en la **campana** de quien encendió Novedades; ningún SMS. Al elegir el canal SMS, Crecimiento › Campañas lo avisa. Para llegar al teléfono, usa **Push**. |
| Interruptor apagado y un SMS de promoción que ya estaba en la cola | No sale: queda «falló» con el motivo «promo_apagado» en Notificaciones › SMS y WhatsApp, sin gastar un intento. |
| El aviso de una promoción cortada | En Notificaciones › Envíos dice **SMS DE PROMOCIÓN APAGADO**; cuenta entre los frenados. |
| Interruptor encendido | La promoción por SMS sale solo a quien encendió «Novedades de To'Latino» (y, a un número sin cuenta, con «responde STOP»), nunca de 10 PM a 7 AM y con su tope por persona. |
| Mi cuenta › Avisos de la persona | Con el interruptor apagado, «Novedades de To'Latino» dice **SIN SMS**: no se le promete un texto que no va a salir. |
| El código para entrar o el aviso de un pedido | Sale siempre, con el interruptor como esté. |

## Preguntas frecuentes
**¿Por qué viene apagado?** Lo decidió el fundador para la apertura: ningún SMS de promoción.
**¿Se pierde la promoción?** No: queda en la campana y, si la persona tiene avisos encendidos, le llega por push.
**¿Puedo encenderlo solo para una ciudad?** No: es uno para todas.
**Encendí el interruptor: ¿salen las promociones que se cortaron antes?** No. Lo cortado no se vuelve a mandar.

## English

_Screens: **Super Admin › System › Configuration › Notifications and channels › «Promotional texts»** (`/admin/sistema/configuracion`),
**Growth › Campaigns** (`/admin/crecimiento?t=camp`) and **Notifications › Sends** (`/admin/notificaciones`). Changing the value: Configuration · edit,
with a reason. Desktop and phone, in Spanish and English._

### What it does
- One switch decides whether **promotional texts** go out: **0 = off** (the default) · **1 = sent**.
- With the switch **off**, no promotional text goes out, even if the person turned on «To'Latino updates». They are cut on the single path every
  text goes through: they are not queued, and what was already in the queue does not go out either.
- Promotional: **Growth campaigns by text**, the invitation to **publish** a business someone recommended, the invitation to **claim** a business
  page, **«How was your order?»** (asking for a review) and the **Pro trial reminders** (10 days left, it ends on…, last day).
- **These always go out:** the sign-in code and two-step codes, anything about their order, appointment, ticket, booking, delivery, Mandao, the
  door invitation and what is critical (cancellations, date or time changes).
- **Push, bell and email do not change:** the promotion still reaches the bell, push for people who have it on, and email.

### How to use it
1. System › Configuration › Notifications and channels › **Promotional texts**.
2. Type **1** to turn them on or **0** to turn them off, pick or write the **reason** and **Save**. It goes to the audit log with before → after.
3. The change applies to every city within seconds.

### What happens in each case
| Case | What happens |
|---|---|
| Switch off and a campaign by text | The campaign goes out, but only stays in the **bell** of people who turned on Updates; no text. When you pick the SMS channel, Growth › Campaigns says so. To reach their phone, use **Push**. |
| Switch off and a promotional text already in the queue | It does not go out: it stays «failed» with the reason «promo_apagado» in Notifications › SMS and WhatsApp, without using an attempt. |
| The notice of a cut promotion | Notifications › Sends shows **PROMO TEXT OFF**; it counts among the held ones. |
| Switch on | Promotional texts go out only to people who turned on «To'Latino updates» (and, to a number without an account, with «reply STOP»), never from 10 PM to 7 AM and with their per-person limit. |
| The person's My account › Notifications | With the switch off, «To'Latino updates» says **NO TEXTS**: nobody is promised a text that will not go out. |
| The sign-in code or an order notice | Always goes out, whatever the switch says. |

### FAQ
**Why is it off by default?** The founder decided it for the opening: no promotional texts.

**Is the promotion lost?** No: it stays in the bell and, if the person has notifications on, reaches them by push.

**Can I turn it on for one city only?** No: it is one for every city.

**I turned the switch on: do the promotions that were cut go out now?** No. What was cut is not sent again.
