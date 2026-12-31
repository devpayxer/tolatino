/* 24 dic · Lo que el equipo puede devolver desde Transacciones, Colas › Ayuda y Soporte: los mismos cobros y la misma cuenta que pone el tope al anotar la
   devolución (cobros › devolverOperacion y anotarDevolucionOperacion). Aquí solo se lee: el dinero sale siempre por esas dos. Guardián devolverDiceLoQueQueda. */
/* Los cobros que «Devolver» alcanza según el tipo de operación. */
export const COBROS_TX: Record<string, string[]> = { order: ["full"], hold: ["full"], trip: ["full"], appointment: ["deposit", "estimate", "extra", "visit"], party: ["deposit"], night: ["deposit"], enrollment: ["deposit"], private_event: ["deposit", "balance", "tip"] /* C-8a · el resto y la propina de un evento con comida; el del local solo tiene depósito */, plan: ["plan"], rental: ["rental"], dine_in: ["full"] /* C-11b · lo que alguien pagó en su mesa */, table: ["full"] /* C-11a · la garantía de una mesa */ };
/* Lo que una persona del equipo puede devolver de UN cobro (alias p), con la cuenta de la base (lib/cobro-queda): el que está en disputa, nada. */
export const QUEDA_COBRO = `case when p.status in ('captured', 'partially_refunded') and not cobro_en_disputa(p.id) then cobro_tope_equipo(p.id) else 0 end`;
/* De una cita (alias o): la suma de todos sus cobros, los de COBROS_TX.appointment (los compara el guardián). */
const DE_CITA = `from payments p where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra', 'visit') and p.status in ('captured', 'partially_refunded')`;
/* Los cobros (alias p) que pudo devolver el caso de una cita: los suyos y, si es la visita de un plan (S-111), los del plan. La llave dice de qué caso es. */
export const DE_ESTE_CASO = (op: string) => `(p.operation_id = ${op} or p.operation_id = (select l.id from operations v join operations l on l.number = v.details->>'plan' and l.kind = 'plan' where v.id = ${op} and v.kind = 'appointment'))`;
/* 24 dic · Lo que ya se devolvió por UN caso de Colas (alias h, con el caso en $3): salido, sin las rechazadas; y si falta por hacer algo (una rechazada y nada en camino), lo mismo que mira decidirSop. */
export const YA_DEL_CASO = `(select jsonb_build_object('salido', coalesce(sum(r.amount_cents) filter (where r.status <> 'failed'), 0), 'sigue', coalesce(bool_or(r.status = 'failed') and not bool_or(r.status = 'pending' and r.manual_at is null) and not bool_or(r.idem_key = 'sop-q' || $3::text), false))
  from refunds r join payments p on p.id = r.payment_id where ${DE_ESTE_CASO("o.id")} and split_part(r.idem_key, '~fallida-', 1) in ('sop-q' || $3::text, 'sop-q' || $3::text || '-p' || p.id::text))`;
export const QUEDA_CITA = `(select sum(${QUEDA_COBRO}) ${DE_CITA})`;
/* Lo que el banco hace con ellos: 'disputa' = no queda nada que devolver por una disputa abierta; 'parte' = uno en disputa y otro que sí; 'devuelto' = ya devolvió algo. */
export const BANCO_CITA = `(select case when bool_or(cobro_en_disputa(p.id)) then case when sum(${QUEDA_COBRO}) > 0 then 'parte' else 'disputa' end when sum(cobro_al_banco(p.id)) > 0 then 'devuelto' end ${DE_CITA})`;
