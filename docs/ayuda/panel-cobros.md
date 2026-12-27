# Panel › Cobros: lo que cobras con tarjeta y tu pago al banco · Payouts: card payments and your bank payout

_Pantallas: **Panel › Cobros y plan › Cobros con tarjeta** y **Cobros y plan › Tu plan**; el aviso «Tu banco pide confirmar el cobro de Pro» y su página
`/pago/verificar?pi=…`. Solo el dueño o quien maneja Cobros. Versión: 23 dic 2026. Audiencia: negocio. Tema: panel._

## Qué hace
- **Quién puede conectar su cuenta:** todo negocio que cobre algo por la app: pedidos, citas, inscripciones, fiestas, noches, viajes, rentas, trabajos con
  depósito, apartados o boletos. Si nada de lo que tienes encendido se cobra en la app, ves «Tu plan». La cuenta la conecta el dueño o quien maneja Cobros;
  te lo recordamos al publicar («Lo que sigue») y en Hoy.
- **Cambiar banco:** solo el dueño. Tócalo en Cobros: te mandamos un código a tu teléfono, lo escribes y se abre tu cuenta en Stripe, donde pones el banco nuevo.
  Te avisamos además en la app y, si tu correo está verificado, por correo. Quien maneja Cobros en tu equipo ve la cuenta, sin poder tocar el banco.
- **Depósito sin cuenta:** puedes ponerlo igual. Queda guardado y el panel dice **«Esperando tu cuenta de cobro»**: tus clientes no lo ven ni se les cobra. Al
  activarse tu cuenta, rige solo.
- **Tarjeta en la app (tiendas y mercados):** con la cuenta lista, enciende este interruptor en Cobros para que te paguen con tarjeta al pedir o apartar.
- **Tu comisión:** Cobros dice la de cada cosa que cobras en la app. Lo que te pagan en persona no paga comisión.
- **Tu dinero llega los martes.** Stripe paga a tu banco cada martes lo que cobraste con tarjeta de lunes a domingo, menos la comisión, lo devuelto y el cargo de servicio de tus clientes (que es de To'Latino); si aplica, también los viajes que cubres o los de DoorDash, y lo pendiente de semanas anteriores. Tu
  cuenta de cobro nace con ese calendario; si To'Latino pausa tus pagos (con su motivo), al reanudar vuelven al martes.
- **Cobros** muestra lo de la semana (cobrado, comisión, devuelto, lo que te llega el martes) y cada cobro con su estado y, si la hay, su disputa.
- **Disputas:** si un cliente reclama un cobro con su banco, te avisamos y To'Latino responde con la evidencia del pedido (recibo, conversación y
  línea de tiempo). Te avisamos cuando el banco decide. Si To'Latino acepta devolver el cobro, lo ves en Cobros con la etiqueta DEVUELTO.
- **Tu plan Pro y la verificación del banco (3-D Secure):** si al renovar Pro tu banco pide confirmar que eres tú, te llega el aviso **«Tu banco pide
  confirmar el cobro de Pro»** con un enlace. Ábrelo, toca **Confirmar con mi banco** y confirma en la ventana de tu banco: el cobro queda hecho y tu Pro
  sigue. Mientras tanto sigues con Pro; si no confirmas, el siguiente intento sale solo (como un cobro fallido: 3 intentos en 7 días).

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| Un cliente estaba reservando cuando se activó tu cuenta | No se le cobra sin avisar: la app le dice que ahora se pide un pago con tarjeta y él decide. |
| Tu cuenta deja de estar activa | El depósito vuelve a esperar y se reserva sin él. Lo ya cobrado no cambia. |
| Confirmas tarde y otro intento ya cobró | El enlace viejo ya no sirve: nunca se cobra dos veces. |
| Tu banco rechaza la confirmación | No se cobra; el siguiente intento sale solo y te avisamos. |
| Rentas sillas y una cita trae depósito | Ese dinero es de quien renta la silla: no suma en tu semana. En la lista ves su fila, con de quién es, y al tocarla se abre la cita. |
| Otra persona abre tu enlace | No existe para ella: solo quien paga lo confirma. |
| El negocio cambia de dueño | Cada dueño tiene su propia cuenta. La del anterior deja de recibir cobros nuevos; lo que se cobró en su tiempo, sus devoluciones y los boletos vendidos en su tiempo siguen con ella. El dueño nuevo conecta la suya en Cobros: hasta entonces el negocio sigue a la vista y no cobra con tarjeta. |
| Te llega «Se abrió el cambio de banco» y no fuiste tú | Escríbele a Soporte enseguida: To'Latino puede pausar tus pagos al banco mientras se revisa. |
| Un pago al banco falla (cuenta cerrada) | To'Latino recibe la alerta y te escribe; el dinero no se pierde. |
| To'Latino pausa tus pagos al banco | Sigues vendiendo todo con tarjeta (pedidos, citas, boletos, inscripciones, noches, planes, rentas); tus clientes no notan nada. Lo cobrado se queda en tu cuenta de Stripe y te llega el primer martes después de reanudar. |

## Preguntas frecuentes
**¿Por qué mis clientes no ven el depósito que puse?** Porque falta conectar tu cuenta de cobro. Tócala en Cobros › «Conectar con Stripe».
**¿Por qué no se cobran mis inscripciones, mesas, viajes, boletos o eventos privados?** Esos cobros en la app van con Pro. Con Free, tu ajuste se guarda y espera.
**Vendí mi negocio. ¿Pierdo lo que cobré?** No. Te sigue llegando a tu banco. Entra a Stripe con tu correo para verlo: el panel del negocio ya no es tuyo.
**Compré un negocio. ¿Puedo usar la cuenta del dueño anterior?** No. La cuenta va con los datos y el banco de una persona: conecta la tuya en Cobros. Un depósito que ya estaba
puesto espera y rige solo cuando tu cuenta esté lista.
**¿Por qué no puedo tocar «Cambiar banco»?** Porque no eres el dueño del negocio. El dueño lo cambia desde su cuenta, con el código que le llega a su teléfono.
**¿Por qué el martes?** Es el día fijo de pago de To'Latino para todos los negocios.
**¿Dónde veo cuándo llega?** En Cobros, «te llega el martes».

## Pruebas (equipo)
<!-- solo-equipo -->
| Caso | Qué pasa |
|---|---|
| Sandbox | La tarjeta 4000 0027 6000 3184 siempre pide confirmar; el «banco» de pruebas contesta en la hoja. |

## English

### What it does
- **Who can connect an account:** any business that charges something in the app: orders, appointments, enrollments, parties, nights, trips, rentals, jobs
  with a deposit, holds or tickets. If nothing you have turned on is charged in the app, you see «Your plan». The owner or whoever handles Payouts connects
  it; we remind you when you publish («What’s next») and in Today.
- **Change bank:** only the owner. Tap it in Payouts: we text a code to your phone, you type it and your Stripe account opens, where you set the new bank. We also
  notify you in the app and, if your email is verified, by email. Whoever handles Payouts on your team sees the account but cannot touch the bank.
- **Deposit without an account:** you can still set it. It is saved and the panel says **«Waiting for your payout account»**: your customers do not see it and
  are not charged. Once your account is active, it applies on its own.
- **Card in the app (stores and markets):** once the account is ready, turn on this switch in Payouts so customers can pay by card when they order or hold.
- **Your commission:** Payouts shows the one for each thing you charge in the app. What you are paid in person has no commission.
- **Your money arrives on Tuesdays.** Stripe pays your bank every Tuesday what you charged by card from Monday to Sunday, minus the commission, what was refunded and your customers' service fee (which is To'Latino's); where it applies, also the trips you cover or DoorDash trips, and anything owing from earlier weeks. Your payout account is created with that calendar; if To'Latino pauses your payouts (with its reason), when they resume they go back to Tuesday.
- **Card payouts** shows the week (charged, commission, refunded, what reaches you on Tuesday) and each charge with its status and, if there is one, its dispute.
- **Disputes:** if a customer disputes a charge with their bank, we notify you and To'Latino responds with the order's evidence (receipt, conversation and
  timeline). We notify you when the bank decides. If To'Latino accepts refunding the charge, you see it in Payouts with the label REFUNDED.
- **Your Pro plan and the bank verification (3D Secure):** if your bank asks you to confirm it is you when Pro renews, you get the notice **«Your bank asks you
  to confirm the Pro charge»** with a link. Open it, tap **Confirm with my bank** and confirm in your bank's window: the charge is done and your Pro continues.
  Meanwhile you keep Pro; if you do not confirm, the next attempt goes out on its own (like a failed charge: 3 attempts in 7 days).

### What happens in each case
| Case | What happens |
|---|---|
| A customer was booking when your account became active | They are not charged without notice: the app says a card payment is now required and they decide. |
| Your account stops being active | The deposit waits again and people book without it. What was already charged does not change. |
| You confirm late and another attempt already charged | The old link no longer works: you are never charged twice. |
| Your bank rejects the confirmation | Nothing is charged; the next attempt goes out on its own and we notify you. |
| You rent out chairs and a booking has a deposit | That money belongs to whoever rents the chair: it does not count in your week. The list shows its row and whose it is, and tapping it opens the booking. |
| Someone else opens your link | It does not exist for them: only whoever pays confirms it. |
| The business changes owners | Each owner has their own account. The previous owner's stops receiving new charges; what was charged in their time, its refunds and the tickets sold in their time stay with it. The new owner connects theirs in Payouts: until then the business stays visible and does not take cards. |
| You get «The bank change was opened» and it was not you | Write to Support right away: To'Latino can pause your bank payouts while it is reviewed. |
| A bank payout fails (closed account) | To'Latino gets the alert and writes to you; the money is not lost. |
| To'Latino pauses your bank payouts | You keep selling everything by card (orders, appointments, tickets, enrollments, nights, plans, rentals); your customers notice nothing. What you charge stays in your Stripe account and reaches you the first Tuesday after they resume. |

### FAQ
**Why don't my customers see the deposit I set?** Your payout account is not connected yet. Go to Payouts › «Connect with Stripe».
**Why aren't my enrollments, tables, trips, tickets or private events being charged?** Charging for those in the app comes with Pro. On Free, your setting is saved and waits.
**I sold my business. Do I lose what I charged?** No. It keeps reaching your bank. Sign in to Stripe with your email to see it: the business panel is no longer yours.
**I bought a business. Can I use the previous owner's account?** No. The account carries one person's details and bank: connect yours in Payouts. A deposit that was already
set waits and applies on its own once your account is ready.
**Why can't I tap «Change bank»?** Because you are not the business owner. The owner changes it from their account, with the code sent to their phone.
**Why Tuesday?** It is To'Latino's fixed payout day for all businesses.
**Where do I see when it arrives?** In Card payouts, «it reaches you on Tuesday».

### Testing (team)
<!-- solo-equipo -->
| Case | What happens |
|---|---|
| Sandbox | The card 4000 0027 6000 3184 always asks for confirmation; the test «bank» answers in the sheet. |
