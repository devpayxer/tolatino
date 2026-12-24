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
/* Lo que queda de un cobro por devolver. UNA sola cuenta para la pantalla del panel, la hoja y lo que se anota. (Cuando exista la función compartida de la base, cambia solo esta línea.) */
export const QUEDA_COBRO = `greatest(0, p.amount_cents - ${DEVUELTO_COBRO})`;
/* Lo que se resolvió por fuera de Stripe (a mano, por el equipo o por el banco) ya le llegó. */
export const POR_FUERA = `coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'failed' and (r.manual_at is not null or r.outside_at is not null or r.chargeback_at is not null)), 0)`;
/* 24 dic · Stripe dice que volvió más de lo que tenemos hecho, y hay una devolución nuestra ya mandada que cabe en esa diferencia: no se sabe si es esa (el aviso de Stripe llegó antes que
   nuestro cierre: contarla otra vez dejaría corta a la persona) o una hecha desde el panel de Stripe (no contarla devolvería de más). No hay duda si no se ha mandado, si no cabe, si se
   resolvió a mano (ese dinero fue por fuera) o si Stripe ya lo devolvió todo. Dura hasta que se cierre la que va en camino: el barrido, con su misma llave. */
export const DEVUELTO_EN_DUDA = `(p.refunded_cents > ${HECHAS} and p.refunded_cents < p.amount_cents and exists (select 1 from refunds r
              where r.payment_id = p.id and r.status = 'pending' and r.sent_at is not null and r.manual_at is null and r.amount_cents <= p.refunded_cents - ${HECHAS}))`;
/* 24 dic · La frase de una devolución del equipo (operation_events 'team_refund') guarda SOLO lo que se hizo. Si la compra sigue valiendo se mira al leer: el evento pudo cancelarse o el boleto usarse
   después. `hoy`: "vale" (un boleto válido de un día que no pasó ni se canceló) · "queda" (la orden sigue en pie) · null. Espera p = payments y r = refunds. */
export const NOTA_EQUIPO = `(select v.note || jsonb_build_object('hoy', (select case when not exists (select 1 from event_dates d join events e on e.id = d.event_id
                 where d.id = (b.details->>'event_date_id')::bigint and d.status <> 'cancelled' and e.status <> 'cancelled') then null
                 when exists (select 1 from tickets t where t.operation_id = b.id and t.status = 'valid' and exists (select 1 from unnest(bol_fechas_validas(t.id)) f(id) join event_dates z on z.id = f.id where z.ends_at > now())) then 'vale'
                 else 'queda' end from operations b where b.number = v.note->>'buena' and b.kind = 'tickets' and b.status = 'confirmed' and b.user_id = p.user_id))
                 from operation_events v where v.operation_id = p.operation_id and v.kind = 'team_refund' and v.note->>'devolucion' = coalesce(r.retry_of, r.id)::text order by v.id limit 1)`;
export type NotaEquipo = { es: string; en: string; modo: "repetido" | "normal" | "cortesia"; buena: string | null; hoy: "vale" | "queda" | null };
export function decirEquipo(x: NotaEquipo): { es: string; en: string } {
  const con = (es: string, en: string) => ({ es: `${x.es} ${es}`, en: `${x.en} ${en}` });
  if (x.modo === "cortesia") return x.hoy === "vale" ? con("El boleto sigue valiendo y al organizador no se le descuenta nada.", "The ticket stays valid and nothing is taken from the organizer.") : con("Al organizador no se le descuenta nada.", "Nothing is taken from the organizer.");
  if (x.modo !== "repetido" || !x.hoy) return { es: x.es, en: x.en };
  return x.hoy === "vale" ? con(`La compra ${x.buena} sigue valiendo y el organizador conserva lo de ella.`, `Purchase ${x.buena} stays valid and the organizer keeps its money.`) : con(`El organizador conserva lo de la compra ${x.buena}.`, `The organizer keeps the money from purchase ${x.buena}.`);
}
