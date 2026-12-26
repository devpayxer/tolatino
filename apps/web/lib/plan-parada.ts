/* 26 dic (dinero; sale de JP: «si el negocio no va, no se cobra») · La visita «parada» de un plan con registro por mes: su hora ya había pasado y nadie la había marcado cuando el plan se paró
   porque su servicio no estaba (oculto por seguridad), el negocio dejó de dar servicio o no tenía cuenta de cobro, o la persona pidió borrar su cuenta. Que pasara la hora no basta para cobrar ese mes cuando el plan vuelve: se cobra cuando queda hecha: el negocio la marca, o el cliente dice que sí se hizo y el
   negocio calla (la pregunta de KC, lib/cita-silencio.ts); si nadie contesta en su plazo, el mes se cierra sin cobro. Lo dado y marcado, y el cobro normal del día de la visita, no cambian.
   details.parada guarda la hora que tenía al pararse: si la visita se mueve, deja de contar. La pone plan-meses › pararSinMarcar. Guardián planUnMesUnPago. */
export const PARADA_SQL = (a: string): string => `coalesce(${a}.details->>'parada' = extract(epoch from ${a}.scheduled_at)::bigint::text and ${a}.status in ('pending', 'confirmed', 'change_proposed', 'expired')
  and coalesce(${a}.status_detail, '') in ('', 'road', 'sinmarcar'), false)`;
/* Lo que se cobra del plan si se dice que esa visita se hizo (centavos), para decirlo antes de contestar. null: no es una parada, o su mes ya no se cobra. También con el «sí» del cliente ya dicho.
   Al panel va 0: dice que se cobra, sin el monto, porque la abre también quien no ve el dinero (citas-panel). */
export const PLAN_PARADO_SQL = (a: string): string => `(select s.price_cents from operations pl join plan_subscriptions s on s.operation_id = pl.id join cities pc on pc.id = s.city_id join plan_months pm on pm.plan_id = s.id and pm.state = 'open'
     where pl.kind = 'plan' and pl.number = ${a}.details->>'plan' and ${a}.details->>'parada' = extract(epoch from ${a}.scheduled_at)::bigint::text and pm.month = plan_mes_de_visita(${a}.details, ${a}.scheduled_at, pc.timezone))`;
