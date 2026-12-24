# Una cuenta de cobro por dueño (decisión VIII, 24 dic)

**Con quién se comparó (BU).** Square y DoorDash: al vender un negocio, el dueño nuevo da su identidad y su banco en una cuenta nueva; lo cobrado antes se le paga al anterior. Se toma
eso mismo: nunca se reutiliza la cuenta de otra persona ni se mezcla su dinero.

## La regla
| Qué | De quién es |
|---|---|
| Cobros nuevos | De la cuenta viva. Sin ella, el negocio sigue a la vista y no cobra con tarjeta (como quien nunca conectó). |
| Lo ya cobrado o retenido, sus devoluciones, disputas y renovaciones | De la cuenta que lo cobró (`payments.cuenta_cobro`: la pone la base y no cambia). |
| Lo que falta de una cita, el extra de un pedido, los días tarde de una renta, lo que devuelve DoorDash | De la cuenta del primer cobro de esa operación. |
| Boletos (los cobra la plataforma y se liquidan después) | Del dueño que había cuando terminó la fecha. Su deuda y su confianza, también. |
| Los pagos al banco | Cada uno ve los suyos; el equipo ve todos y puede pausar también la cuenta anterior. |
| La pausa del equipo | Cambiar de dueño no la quita: la cuenta nueva nace en pausa. |
| El primer dueño vuelve | Vuelve su cuenta; si el equipo tenía los pagos en pausa, siguen en pausa. |

## Dónde
- La base lo hace sola al cambiar `businesses.owner_user_id` (1144): transferencia, reclamo o fusión, sin llamar a nada. La cuenta anterior queda en `stripe_accounts_past`.
- `lib/cuenta-cobro-dueno.ts`: la clave de la cuenta nueva (con la de antes Stripe devolvería la vieja) y la cuenta de una operación.
- Guardián `cuentaDelDuenoNuevo`, su «al revés» y `pruebas/e2e/cuenta-dueno-nuevo.cjs`.

## Decisiones tomadas (reversibles)
- La primera cuenta después de un cambio la conecta el dueño nuevo, no quien ya manejaba Cobros.
- El dueño nuevo ve los pedidos y citas de antes (son del negocio), pero en Cobros y en los pagos de eventos solo lo que le llega a él.
- Si quien era el dueño cuando terminó la fecha nunca conectó su cuenta, lo de sus boletos espera retenido y lo resuelve el equipo.
- Si la cuenta que cobró ya no puede cobrar, lo que falte se arregla en el local: nunca se pasa a la otra cuenta.
- Un periodo de plan que ya estaba anotado al cambiar de dueño se termina con la cuenta con la que se anotó.
- Los planes del cliente siguen con el dueño nuevo cuando conecta la suya; mientras tanto esperan sin cobrar.
- Los boletos de una fecha por venir son del dueño nuevo: él da el evento.
