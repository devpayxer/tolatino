import "server-only";
/* 23 dic (Seguridad · S-61) · El primer día de UN boleto: de él se cuentan los plazos para cancelarlo, transferirlo y cambiarle el nombre. En un evento de varios días la orden vive en el
   último (evt_ancla), así que la fecha de la orden no sirve: el boleto del jueves cierra contando desde el jueves y el pase desde su primer día (bol_fechas_validas, que ya deja fuera un
   día cancelado). La MISMA expresión en la hoja, en la orden y donde se decide. Espera t = tickets y d = la fecha de su orden. Guardián boletosDineroJusto. */
export const INICIO_BOLETO = `(select coalesce(min(z.starts_at), d.starts_at) from unnest(bol_fechas_validas(t.id)) f(id) join event_dates z on z.id = f.id)`;
/* Seguridad · S-95 · Lo que ya volvió de UN cobro de boletos (alias p = payments) lo dice la única cuenta de la base (0612, lib/cobro-queda.ts). La MISMA en lo que enseña la hoja del
   equipo y en lo que se anota al devolver. En duda (una nuestra que Stripe pudo hacer ya, o una resuelta a mano sin confirmar) nadie decide con ella: se espera. */
export const DEVUELTO_COBRO = `cobro_devuelto(p.id)`;
export const DEVUELTO_EN_DUDA = `(cobro_en_duda(p.id) is not null)`;
/* Una persona del equipo sí puede con la resuelta a mano (ya miró Stripe): su tope es el de la base, y solo la que va en camino la hace esperar. */
export const QUEDA_EQUIPO = `cobro_tope_equipo(p.id)`;
export const EN_CAMINO = `(cobro_en_duda(p.id) is not distinct from 'camino')`;
/* 24 dic · Lo que queda de un cobro para la persona cuando no lo decide el equipo (la cuenta de la base, con lo del banco dentro). */
export const QUEDA_COBRO = `cobro_queda(p.id)`;
/* Seguridad · S-123 · El banco y un cobro (espera p = payments). Abierta: se espera, sin plazo (también la que todavía no se unió a su cobro). Cerrada: cuenta lo que el banco dio de verdad. */
export const EN_EL_BANCO = `exists (select 1 from disputes w where w.status in ('needs_response', 'under_review') and (w.payment_id = p.id or (w.payment_id is null and (w.operation_id = p.operation_id or (w.leg_charge_id is null and w.payment_intent = p.stripe_payment_intent)))))`;
export const DEL_BANCO = `least(p.amount_cents, coalesce((select sum(w.amount_cents) from disputes w where w.payment_id = p.id and w.status in ('lost', 'accepted')), 0))`;
/* Lo que falta después de lo devuelto y de lo del banco. Vale igual si cobro_queda ya descuenta lo del banco: nunca se resta dos veces. */
export const RESTO_COBRO = `greatest(0, least(${QUEDA_COBRO}, p.amount_cents - ${DEVUELTO_COBRO} - ${DEL_BANCO}))`;
/* Lo que se resolvió por fuera de Stripe (a mano o por el equipo) ya le llegó. Lo del banco no va aquí: lo cuenta la base. */
export const POR_FUERA = `coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'failed' and (r.manual_at is not null or r.outside_at is not null)), 0)`;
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
