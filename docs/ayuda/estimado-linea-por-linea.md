# El estimado línea por línea · The line-by-line estimate

_Pantallas: **Tu cita** (`/cita/{número}`) para el cliente; Panel › Hoy › el detalle de la cita para el taller o el servicio del hogar. Versión: 6 nov
2026. Audiencia: vecino. Tema: citas._

## Qué hace
En un taller (diagnóstico, «desde», se cotiza) o en un servicio del hogar (visita, presupuesto, por hora, por medida), el
negocio revisa y te manda el **estimado** (en Hogar se llama **precio completo**). **Nada se hace ni se cobra sin tu OK.**

- **Cada línea** dice qué es, **por qué** hace falta (lo que se midió o se vio), la pieza o el material con su precio, la mano
  de obra (horas × la tarifa del negocio), el impuesto y una foto. Viene agrupada en **necesario ahora**, **recomendado
  pronto** y **puede esperar**. Lo necesario viene marcado; tú marcas o desmarcas lo que quieras.
- **Apruebas línea por línea.** Si el negocio cobra con tarjeta en la app, se **retiene** en tu tarjeta solo lo que
  apruebas; si no, pagas en el negocio al terminar.
- **El diagnóstico o la visita se descuenta siempre** que apruebas algún arreglo del estimado. Los extras que sumaste al
  reservar no se descuentan. Si no apruebas nada, pagas lo que reservaste.
- **Algo más:** si mientras trabajan encuentran otra cosa, **paran** y te preguntan con foto y precio. Si dices que no, no
  se hace ni se cobra. Si dices que sí, se retiene aparte.
- **Lo final nunca sube:** si una pieza sale más barata, el negocio baja el precio de esa línea y se libera la diferencia. Te
  avisamos con el total de antes y el de ahora.
- **Al recogerlo** (en el taller) o **al terminar** (en casa y a domicilio) ves lo aprobado, el depósito, lo que falta pagar y la garantía. Si hay dinero retenido, el
  botón dice cuánto se cobra («Ya lo recogí · se cobran $210»): se cobra lo final menos el depósito y se libera el resto. Te
  llega el aviso «Pagado». Si no hay nada retenido, tocas «Ya lo recogí» o «Todo bien» y le pagas al negocio.
- **El total final:** al terminar, tu cita guarda el total de verdad: lo reservado que cuenta, lo aprobado y lo extra, menos el
  descuento, con lo final. Ya no dice «Desde».
- **Tu recibo dice cómo pagaste** lo que fue en persona: efectivo, tarjeta u otra forma, **según el negocio**.

### Para el negocio (panel)
- Con el carro recibido (o ya en la casa), toca **Armar el estimado** (o «Armar el precio completo»). Empieza con una
  **plantilla** (frenos, motor, plomería, panel…) o **agrega una línea** a mano: qué tan urgente, qué es, por qué, la pieza
  y su precio, las horas de mano de obra y la foto. **Lo necesario ahora va con foto** (el cliente la ve).
- El total que ves mientras armas es para mirar; los montos los calcula To'Latino al mandarlo (mano de obra = horas × tu
  tarifa de Tu herramienta; impuesto solo sobre piezas o materiales, con la tasa de tu ciudad).
- Si nunca tocaste tu tarifa, vale la de fábrica: **$95 la hora**, la misma que ves en Tu herramienta.
- **El diagnóstico o la visita se descuenta siempre** que el cliente aprueba un arreglo del estimado; no se apaga.
- Mientras el cliente no responde puedes **mandar una versión nueva** (las fotos se conservan). Cuando ya respondió, lo
  nuevo va como **Encontré algo más**.
- **Lo final:** antes de entregar puedes bajar el precio de una línea aprobada; nunca subirlo. Si borras un monto o lo escribes mal
  («89..5»), no se guarda ninguno: te dice qué corregir. Para no cobrar una línea, pon 0. Al bajar el total, el cliente recibe un aviso.
- **Al cerrar:** si hay dinero retenido, el botón dice cuánto se cobra a la tarjeta. Si te pagan en persona, marca **cómo te
  pagó**: efectivo, tarjeta en el local, otra forma o todavía no me pagó. To'Latino no cobra nada con eso.
- Un servicio con estimado **no se puede empezar** sin el OK del cliente.

## Qué pasa en cada caso
| Caso | Qué pasa |
|---|---|
| El cliente aprueba unas líneas y otras no | Solo se hacen y se cobran las aprobadas. |
| El cliente no aprueba nada | La cita pasa a «Listo para recoger»; paga solo el diagnóstico o la visita. |
| Un estimado viejo quedó sin tarifa por hora | «Algo más» no acepta horas ahí: el negocio pone la mano de obra con su precio. |
| El banco rechaza la tarjeta al aprobar | No se aprueba nada; el cliente elige otra tarjeta y vuelve a aprobar. |
| El negocio no cobra con tarjeta en la app | No se retiene nada; el total se paga en el negocio. El panel dice cuánto cobrar. |
| Cierras sin marcar cómo te pagó, o cierra el cliente | La cita terminada te lo vuelve a preguntar. Hasta entonces, el recibo del cliente dice que todavía no lo anotaste. |
| Marcaste «Todavía no me pagó» | Puedes cambiarlo una vez, cuando te pague. Lo demás se guarda una vez y no se cambia. |
| La pieza salió más barata | El negocio baja lo final; se cobra menos y se libera la diferencia. |
| El trabajo dura más de 7 días | La retención se renueva sola con la misma tarjeta. Si el banco no deja, ese monto se paga en el negocio y les avisamos a los dos. |
| Stripe no contesta al renovar la retención | No se suelta lo retenido ni se avisa nada mientras se averigua: se reintenta y después se le pregunta a Stripe. Si la renovación no salió y no fue tu banco, el aviso dice «no se pudo renovar» (no «tu banco no dejó»); ese monto se paga en el negocio. |
| Al no poder renovarla, Stripe no suelta la retención vieja o ya la había cobrado | Ya no cuenta para la cita, pero no se da por soltada hasta que Stripe la suelta (el barrido la sigue soltando y el equipo de To'Latino tiene el aviso). Si Stripe ya la había cobrado, el aviso lo dice con lo que se cobró y al negocio le pide no cobrarlo en el local hasta que To'Latino lo revise; nunca «Pagas eso en el negocio» de lo ya cobrado. |
| La cita se cancela con algo retenido | Lo retenido se libera. |
| Algo salió mal después | **Ayuda con la cita** desde Tu cita. |

## Preguntas frecuentes
**El recibo dice que pagué de otra forma. ¿Qué hago?** Ese dato lo pone el negocio, no To'Latino. Escríbele, o toca
**Ayuda con la cita**.

**¿Me pueden cobrar más de lo que aprobé?** No. Lo final puede bajar, nunca subir, y To'Latino lo verifica.

**¿Qué es «retenido»?** El banco aparta ese dinero en tu tarjeta sin cobrarlo. Al final se cobra solo lo aprobado y el
resto se libera (puede tardar unos días en verse según tu banco).

**¿Por qué el impuesto es solo sobre las piezas?** Porque la mano de obra de reparación no lo lleva y las piezas y
los materiales sí. La tasa es la de la ciudad del negocio y sale en cada línea.

## English

### What it does
At a shop (diagnosis, «from», quoted) or in a home service (visit, estimate, hourly, by measure), the business reviews and sends you the
**estimate** (in Home it is called **full price**). **Nothing is done or charged without your OK.**

- **Each line** says what it is, **why** it is needed (what was measured or seen), the part or material with its price, the labor (hours × the
  business's rate), the tax and a photo. It comes grouped as **needed now**, **recommended soon** and **can wait**. What is needed comes
  checked; you check or uncheck whatever you want.
- **You approve line by line.** If the business charges by card in the app, only what you approve is **held** on your card; otherwise you pay at
  the business when it is done.
- **The diagnosis or visit is always deducted** when you approve some repair on the estimate. Extras you added when booking are not deducted. If
  you approve nothing, you pay what you booked.
- **Something else:** if they find something else while working, they **stop** and ask you with a photo and a price. If you say no, it is not
  done or charged. If you say yes, it is held separately.
- **The final amount never goes up:** if a part turns out cheaper, the business lowers that line's price and the difference is released.
  We let you know with the total before and now.
- **At pickup** (at the shop) or **when it is done** (at home or on-site) you see what was approved, the deposit, what is left to pay and the warranty. If money is held, the button says
  how much is charged («I picked it up · charge $210»): the final amount minus the deposit is charged and the rest is released. You get the «Paid»
  notice. If nothing is held, you tap «I picked it up» or «All good» and pay the business.
- **The final total:** when it is done, your booking keeps the real total: what counts from the booking, what you approved and the extras, minus
  the credit, at the final amount. It no longer says «From».
- **Your receipt says how you paid** in person: cash, card or another way, **according to the business**.

#### For the business (dashboard)
- With the car received (or already at the home), tap **Build the estimate** (or «Build the full price»). Start with a **template** (brakes,
  engine, plumbing, panel…) or **add a line** by hand: how urgent, what it is, why, the part and its price, the labor hours and the photo.
  **What is needed now goes with a photo** (the customer sees it).
- The total you see while building is for reference; the amounts are calculated by To'Latino when it is sent (labor = hours × your rate from Your
  tool; tax only on parts or materials, at your city's rate).
- If you never changed your rate, the default applies: **$95 an hour**, the same one you see in Your tool.
- **The diagnosis or visit is always deducted** when the customer approves a repair on the estimate; it can't be turned off.
- While the customer hasn't replied you can **send a new version** (photos are kept). Once they have replied, what is new goes as **Found
  something else**.
- **The final amount:** before handing over you can lower the price of an approved line; never raise it. If you clear an amount or
  mistype it (“89..5”), none are saved: it tells you what to fix. To not charge for a line, enter 0. When the total goes down, the customer gets a notice.
- **When closing:** if money is held, the button says how much is charged to the card. If they pay you in person, mark **how they paid**: cash,
  card in person, another way or not paid yet. To'Latino does not charge anything with that.
- A service with an estimate **cannot be started** without the customer's OK.

### What happens in each case
| Case | What happens |
|---|---|
| The customer approves some lines and not others | Only the approved ones are done and charged. |
| The customer approves nothing | The booking goes to «Ready for pickup»; they pay only the diagnosis or the visit. |
| An old estimate was left with no hourly rate | «Something else» doesn't take hours there: the business enters the labor with its price. |
| The bank declines the card when approving | Nothing is approved; the customer chooses another card and approves again. |
| The business doesn't charge by card in the app | Nothing is held; the total is paid at the business. The dashboard says how much to charge. |
| You close without marking how they paid, or the customer closes | The finished booking asks you again. Until then, the customer's receipt says you have not noted it. |
| You marked «Not paid yet» | You can change it once, when they pay. Everything else is saved once and does not change. |
| The part turned out cheaper | The business lowers the final amount; less is charged and the difference is released. |
| The job lasts more than 7 days | The hold renews by itself with the same card. If the bank won't allow it, that amount is paid at the business and we notify both. |
| Stripe does not answer when renewing the hold | What is held is not released and nothing is sent while it is checked: it is retried and then Stripe is asked. If the renewal did not go through and it was not your bank, the notice says «it could not be renewed» (not «your bank did not allow it»); that amount is paid at the business. |
| When it cannot be renewed, Stripe does not release the old hold or had already charged it | It no longer counts for the booking, but it is not treated as released until Stripe releases it (the sweep keeps releasing it and the To'Latino team has the alert). If Stripe had already charged it, the notice says so with what was charged and asks the business not to collect it in person until To'Latino reviews it; never «You pay that at the business» for what was already charged. |
| The booking is canceled with something held | What is held is released. |
| Something went wrong afterward | **Appointment help** from Your appointment. |

### FAQ
**The receipt says I paid another way. What do I do?** The business enters that, not To'Latino. Message them, or tap **Appointment help**.

**Can they charge me more than I approved?** No. The final amount can go down, never up, and To'Latino verifies it.

**What is «held»?** The bank sets that money aside on your card without charging it. At the end only what was approved is charged and the rest is
released (it may take a few days to show depending on your bank).

**Why is the tax only on the parts?** Because repair labor doesn't carry it and parts and materials do. The rate is the one for the business's
city and it shows on each line.
