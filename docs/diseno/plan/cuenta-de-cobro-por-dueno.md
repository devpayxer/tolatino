# Una cuenta de cobro por dueño (decisión VIII, 24 dic)

**Con quién se comparó (BU).** Square y DoorDash: al vender un negocio, el dueño nuevo da su identidad y su banco en una cuenta nueva; lo cobrado antes se le paga al anterior. Se toma
eso mismo: nunca se reutiliza la cuenta de otra persona ni se mezcla su dinero.

## La regla
| Qué | De quién es |
|---|---|
| Cobros nuevos | De la cuenta viva. Sin ella, el negocio sigue a la vista y no cobra con tarjeta (como quien nunca conectó). |
| Lo ya cobrado o retenido, sus devoluciones, disputas y renovaciones | De la cuenta que lo cobró (`payments.cuenta_cobro`: la pone la base y no cambia). |
| Lo que falta de una cita, el extra de un pedido, los días tarde de una renta, lo que devuelve DoorDash | De la cuenta del primer cobro de esa operación. |
| Boletos (los cobra la plataforma y se liquidan después) | Del dueño que había cuando se vendió cada uno (KB, punto 3): una fecha puede tener dos liquidaciones, cada una con su deuda. La regla es `negocio_dueno_al` (1147); las liquidaciones las parte la pieza de eventos. |
| Lo que ve el dueño nuevo | En Cobros, DoorDash de la semana, viajes y el archivo del negocio, solo lo suyo (`operacion_de_dueno_anterior`). |
| Cambiar banco | Solo el dueño, decidido en el servidor: código a su teléfono y aviso por la campana, la app y el correo. Quien maneja Cobros lo ve apagado. «Conectar» no abre una cuenta que ya recibe. (Square y DoorDash: el banco lo cambia el titular con un código y avisan por correo.) |
| Los pagos al banco | Cada uno ve los suyos; el equipo ve todos y puede pausar también la cuenta anterior. |
| La pausa del equipo | Cambiar de dueño no la quita: la cuenta nueva nace en pausa. |
| El primer dueño vuelve | Vuelve su cuenta; si el equipo tenía los pagos en pausa, siguen en pausa. |

## Dónde
- La base lo hace sola al cambiar `businesses.owner_user_id` (1144): transferencia, reclamo o fusión, sin llamar a nada. La cuenta anterior queda en `stripe_accounts_past`.
- `lib/cuenta-cobro-dueno.ts`: la clave de la cuenta nueva (con la de antes Stripe devolvería la vieja) y la cuenta de una operación.
- Guardián `cuentaDelDuenoNuevo`, su «al revés» y `pruebas/e2e/cuenta-dueno-nuevo.cjs`.
- `lib/banco-cobro.ts` (cambiar banco): guardián `bancoSoloDueno`, su «al revés» y `pruebas/e2e/cambiar-banco.cjs`. El cliente a mitad de la verificación de su banco: `pruebas/e2e/verificacion-cambio-dueno.cjs`.

## Decisiones tomadas (reversibles)
- La primera cuenta después de un cambio la conecta el dueño nuevo, no quien ya manejaba Cobros.
- El dueño nuevo ve los pedidos y citas de antes (son del negocio), pero en Cobros y en los pagos de eventos solo lo que le llega a él.
- Si quien vendió los boletos nunca conectó su cuenta, lo de sus boletos espera retenido y lo resuelve el equipo.
- Si la cuenta que cobró ya no puede cobrar, lo que falte se arregla en el local: nunca se pasa a la otra cuenta.
- Un periodo de plan que ya estaba anotado al cambiar de dueño se termina con la cuenta con la que se anotó.
- Los planes del cliente siguen con el dueño nuevo cuando conecta la suya; mientras tanto esperan sin cobrar.
- La primera conexión de un negocio que no cambió de dueño la sigue pudiendo hacer quien maneja Cobros (decisión IV); cambiar el banco después, solo el dueño.
