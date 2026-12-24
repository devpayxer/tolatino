# Plan Pro · Pro plan

_Pantallas: Panel › Cobros y plan › **Tu plan** (`/panel/{negocio}/cobros/plan`), los avisos de la prueba en Tu página y Hoy, y cada «Ver Pro» del
panel. Versión: 23 dic 2026. Audiencia: vecino. Tema: negocios._

## Qué hace
- Al publicar el negocio empieza la **prueba Pro de 30 días** (60 con el código HZL30): todo Pro, sin tarjeta.
- En **Tu plan** ves cuántos días quedan y qué pasa el día 30. Puedes:
  - **Seguir con Pro**: eliges o agregas tu tarjeta (queda guardada). **Hoy no se cobra**: el primer cobro es el día 30.
    Mensual **$14.99** o anual **$149.90** (2 meses gratis).
  - **No seguir con Pro**: el día 30 la página pasa a **Free**. Nada se borra: lo Pro se duerme y vuelve igual.
- Avisos: el día 20 (lo que pasó en tu prueba), el **día 25** (mensaje) y el último día.
- Con **Pro**: ves el próximo cobro y la tarjeta; **Cambiar tarjeta** o **Pasar a Free** (sigues con Pro hasta el fin del
  mes ya pagado). Recibos de cada cobro.
- Con **Free**: «Tu contenido Pro está guardado» → **Volver a Pro** se cobra ese día (no hay segunda prueba).
- **Tu día de cobro:** Pro se cobra el mismo día del mes siguiente, a la misma hora (la de tu ciudad), contando desde el día en que empezó tu
  primer período pagado: el día en que terminó tu prueba, o el día en que volviste a Pro. Si ese mes no tiene ese día, se cobra su último día y el mes
  siguiente vuelve a tu día: si empezaste un 31, se cobra el 31 de enero, el 28 de febrero (29 en año bisiesto), el 31 de marzo, el 30 de
  abril… Nunca se salta un mes. El anual, el mismo día cada año (si empezaste un 29 de febrero, el 28 en los años que no lo tienen). El
  cambio de horario no mueve la hora. Lo ves en **Tu plan** como «Próximo cobro».

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Llega el día 30 con tarjeta | Se cobra $14.99 (o el año) y sigues con Pro. Te llega «Cobro de Pro». |
| Empezaste un 29, 30 o 31 | En los meses que no tienen ese día se cobra el último día del mes; el mes siguiente vuelve a tu día (31 ene → 28 feb → 31 mar). |
| Un cobro se reintenta (el banco lo rechazó y luego pasa) | Tu día de cobro no cambia: el período sigue empezando el día que tocaba. |
| Pasas a Free y vuelves a Pro | Tu nuevo día de cobro es el día en que volviste. |
| Llega el día 30 sin tarjeta o decidiste no seguir | Pasa a Free. Te llega «Tu página pasó a Free». Nada se borra. |
| El cobro falla | Intento 1 de 3 (aviso); se reintenta a los 3 y 7 días. Al tercero, Free. Cambiar la tarjeta lo vuelve a intentar ya. |
| Cambias la tarjeta con el cobro fallido | Se intenta cobrar ya con la nueva y la pantalla dice lo que pasó de verdad: «ya tienes Pro» solo si se cobró; si el banco la rechaza, lo dice (y cuenta el intento; si era el último, tu página pasa a Free, nada se borra); si tu banco pide confirmar, te llega el aviso con el enlace; si el cobro se está procesando en ese momento, lo verás en Tu plan en unos minutos. |
| Pasas a Free con Pro pagado | Sigues con Pro hasta el fin del período; luego Free. Puedes deshacerlo antes. |
| Tienes un video de presentación aprobado y pasas a Free | Antes de bajar, **Tu plan** te lo dice: tu video deja de verse en tu página. Queda guardado, lo sigues viendo en tu panel y vuelve solo cuando recuperes Pro. |
| Volver a Pro con una tarjeta rechazada | No cambia nada: sigue Free y te dice por qué. |
| Pro de cortesía (To'Latino) | Sin cobro hasta la fecha; luego Free. |
| Recargar o tocar dos veces | Nunca se cobra dos veces el mismo período. |
| Stripe no contesta al cobrar | El cobro queda **en camino** («no lo repitas») y se termina solo en unos minutos con el mismo intento: nunca se cobra dos veces. No cuenta como cobro fallido. Si en un día no hay respuesta, To'Latino lo revisa en Stripe y no se te cobra otra vez. |
| Toca renovar y el negocio está suspendido, cerrado del todo, unido a otro o sin dueño | No se cobra: la página pasa a Free. Nada se borra. |
| Se está borrando la cuenta de quien paga y queda otro dueño | No se le cobra: cuenta como un cobro que no pasó y el dueño recibe el aviso para poner otra tarjeta. |
| Quieres volver a Pro o cambiar la tarjeta mientras la página no recibe por una de esas razones | No se puede y no se cobra nada; la pantalla lo dice. |
| La página está oculta, en borrador o cerrada unos días | El Pro se sigue cobrando como siempre. |
| Hay un cobro que ya iba en camino | Se termina con el mismo intento; nunca dos veces. |

## Preguntas frecuentes
**¿Se borra algo al pasar a Free?** No. Lo Pro (galería, equipo, módulos Pro) se duerme y vuelve igual.
**¿Quién puede cambiar el plan?** Solo el dueño (Cobros y plan toca dinero).
**¿Puedo comprar Pro desde la app To'Latino Negocios?** No: en la app ves el estado de tu plan (Pro, prueba o Free, y hasta cuándo); Pro se compra y se
cambia en el panel de la web, con tu misma cuenta.

## Volver a Pro y tu banco
Si al **Volver a Pro** (desde Free, en Cobros y plan › Tu plan) tu banco pide confirmar el pago (3-D Secure), se abre ahí mismo la
hoja **«Tu banco pide confirmar»**: confírmalo y Pro queda activo con ese único cobro (no se cobra otra vez). Si la cierras, no se
cobra y puedes volver a intentarlo. En la renovación de cada mes, si el banco pide confirmar, te llega el aviso con el enlace a la
misma hoja.

**¿Se me cobra dos veces si confirmo después?** No: el cobro confirmado es el que deja Pro activo.

## Pruebas (equipo)
<!-- solo-equipo -->
| Caso | Qué pasa |
|---|---|
| Sandbox | Los cobros van contra el simulador: 4242… aprueba, 0002 rechaza. |

## English

### What it does
- When you publish the business, the **30-day Pro trial** starts (60 with the code HZL30): all of Pro, no card.
- In **Your plan** you see how many days are left and what happens on day 30. You can:
  - **Keep Pro**: you pick or add your card (it is saved). **Nothing is charged today**: the first charge is on day 30. Monthly **$14.99** or
    yearly **$149.90** (2 months free).
  - **Don't keep Pro**: on day 30 the page moves to **Free**. Nothing is deleted: the Pro content goes to sleep and comes back the same.
- Notices: on day 20 (what happened during your trial), on **day 25** (message) and on the last day.
- With **Pro**: you see the next charge and the card; **Change card** or **Switch to Free** (you keep Pro until the end of the month already
  paid). Receipts for each charge.
- With **Free**: "Your Pro content is saved" → **Back to Pro** is charged that day (there is no second trial).
- **Your charge day:** Pro is charged on the same day of the next month, at the same time (your city's), counting from the day your first
  paid period started: the day your trial ended, or the day you came back to Pro. If that month does not have that day, it is charged on its last
  day and the next month goes back to your day: if you started on the 31st, you are charged on January 31, February 28 (29 in a leap year),
  March 31, April 30… A month is never skipped. Yearly, the same day each year (if you started on February 29, the 28th in years without it).
  Daylight saving time does not move the hour. You see it in **Your plan** as "Next charge."

### What happens in each case
| Case | What happens |
|---|---|
| Day 30 arrives with a card | $14.99 (or the year) is charged and you keep Pro. You get "Pro charge." |
| You started on the 29th, 30th or 31st | In months without that day you are charged on the last day of the month; the next month goes back to your day (Jan 31 → Feb 28 → Mar 31). |
| A charge is retried (the bank declined it and then it goes through) | Your charge day does not change: the period still starts on the day it was due. |
| You switch to Free and come back to Pro | Your new charge day is the day you came back. |
| Day 30 arrives with no card or you decided not to keep it | It moves to Free. You get "Your page moved to Free." Nothing is deleted. |
| The charge fails | Attempt 1 of 3 (notice); it is retried after 3 and 7 days. On the third, Free. Changing the card retries it right away. |
| You change the card while the charge has failed | It tries to charge the new card right away and the screen says what really happened: «you have Pro» only if it was charged; if the bank declines, it says so (and the attempt counts; if it was the last one, your page switches to Free, nothing is deleted); if your bank asks to confirm, you get the notice with the link; if the charge is being processed right then, you will see it in Your plan in a few minutes. |
| You switch to Free with Pro paid | You keep Pro until the end of the period; then Free. You can undo it before then. |
| You have an approved intro video and switch to Free | Before you switch, **Your plan** tells you: your video stops showing on your page. It stays saved, you still see it in your dashboard, and it comes back on its own when you get Pro again. |
| Back to Pro with a declined card | Nothing changes: it stays Free and it tells you why. |
| Courtesy Pro (To'Latino) | No charge until the date; then Free. |
| Reloading or tapping twice | The same period is never charged twice. |
| Stripe does not answer the charge | The charge is **on its way** («do not repeat it») and finishes by itself in a few minutes with the same attempt: you are never charged twice. It does not count as a failed charge. If there is no answer within a day, To'Latino checks it in Stripe and you are not charged again. |
| A renewal is due and the business is suspended, closed for good, merged or without an owner | Nothing is charged: the page moves to Free. Nothing is deleted. |
| The payer's account is being deleted and there is another owner | The payer is not charged: it counts as a charge that did not go through and the owner gets the notice to add another card. |
| You want to go back to Pro or change the card while the page takes nothing for one of those reasons | It does not let you and nothing is charged; the screen says so. |
| The page is hidden, in draft or closed for a few days | Pro keeps being charged as usual. |
| A charge was already on its way | It finishes with the same attempt; never twice. |

### FAQ
**Is anything deleted when I switch to Free?** No. The Pro content (gallery, team, Pro modules) goes to sleep and comes back the same.
**Who can change the plan?** Only the owner (Payouts and plan involves money).
**Can I buy Pro from the To'Latino Negocios app?** No: in the app you see your plan's status (Pro, trial or Free, and until when); Pro is bought and
changed in the web dashboard, with the same account.

### Back to Pro and your bank
If, when you go **Back to Pro** (from Free, in Payouts and plan › Your plan), your bank asks you to confirm the payment (3D Secure), the sheet
**"Your bank asks you to confirm"** opens right there: confirm it and Pro becomes active with that single charge (you are not charged again). If
you close it, nothing is charged and you can try again. On each month's renewal, if the bank asks for confirmation, you get the notice with the
link to the same sheet.

**Am I charged twice if I confirm later?** No: the confirmed charge is the one that leaves Pro active.

### Testing (team)
<!-- solo-equipo -->
| Case | What happens |
|---|---|
| Sandbox | Charges go against the simulator: 4242… approves, 0002 declines. |
