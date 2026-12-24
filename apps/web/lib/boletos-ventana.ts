import "server-only";
/* 23 dic (Seguridad · S-61) · El primer día de UN boleto: de él se cuentan los plazos para cancelarlo, transferirlo y cambiarle el nombre. En un evento de varios días la orden vive en el
   último (evt_ancla), así que la fecha de la orden no sirve: el boleto del jueves cierra contando desde el jueves y el pase desde su primer día (bol_fechas_validas, que ya deja fuera un
   día cancelado). La MISMA expresión en la hoja, en la orden y donde se decide. Espera t = tickets y d = la fecha de su orden. Guardián boletosDineroJusto. */
export const INICIO_BOLETO = `(select coalesce(min(z.starts_at), d.starts_at) from unnest(bol_fechas_validas(t.id)) f(id) join event_dates z on z.id = f.id)`;
/* 23 dic · Lo que ya volvió de UN cobro de boletos (alias p = payments): lo que diga Stripe o nuestro libro, lo mayor (una devolución hecha desde el panel de Stripe no tiene fila en
   refunds), más lo que va en camino. Lo que queda por devolver es lo cobrado menos esto. La MISMA cuenta en lo que enseña la hoja del equipo y en lo que se anota al devolver.
   24 dic · Es exacta salvo cuando DEVUELTO_EN_DUDA: entonces nadie decide con ella (ni se recorta ni se devuelve de más); se espera a que Stripe confirme la que va en camino. */
const HECHAS = `coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'done'), 0)`;
export const DEVUELTO_COBRO = `(greatest(p.refunded_cents, ${HECHAS})
              + coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0))::int`;
/* 24 dic · Stripe dice que volvió más de lo que tenemos hecho, y hay una devolución nuestra ya mandada que cabe en esa diferencia: no se sabe si es esa (el aviso de Stripe llegó antes que
   nuestro cierre: contarla otra vez dejaría corta a la persona) o una hecha desde el panel de Stripe (no contarla devolvería de más). No hay duda si no se ha mandado, si no cabe, si se
   resolvió a mano (ese dinero fue por fuera) o si Stripe ya lo devolvió todo. Dura hasta que se cierre la que va en camino: el barrido, con su misma llave. */
export const DEVUELTO_EN_DUDA = `(p.refunded_cents > ${HECHAS} and p.refunded_cents < p.amount_cents and exists (select 1 from refunds r
              where r.payment_id = p.id and r.status = 'pending' and r.sent_at is not null and r.manual_at is null and r.amount_cents <= p.refunded_cents - ${HECHAS}))`;
