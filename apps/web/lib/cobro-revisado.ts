/* 24 dic (S-82) · Qué cobros resolvió ya el equipo en sus alertas. Solo trozos fijos de SQL, sin nada más que importar: los usan mercado.ts y devolucion-sola.ts, y sql9u comprueba cada consulta entera. */
/* Una alerta de esos sujetos que el EQUIPO resolvió: manda su última nota. notas: solo las de antes de un momento (ANTES_DE_SQL). Una abierta, reabierta o cerrada sola no cuenta. */
export const SUJETO_RESUELTO_SQL = (sujetos: string, notas = "") => `exists (select 1 from money_alerts a where a.kind in ('refund_stuck', 'hold_stuck') and a.subject_id in (${sujetos})
  and (select n.action from money_alert_notes n where n.alert_id = a.id${notas} order by n.at desc, n.id desc limit 1) in ('resuelta', 'resuelta_a_mano'))`;
/* Como estaba en ese momento: lo que alguien anote después en esa alerta (la toma, la reabre, la resuelve otra vez) no cambia lo que ya se había decidido. */
export const ANTES_DE_SQL = (momento: string) => ` and n.at < ${momento}`;
/* Un cobro del mercado, en las alertas (alias o y p). */
export const SUJETOS_MERCADO = `'cancelacion:mcx-' || o.id || '-p' || p.id, 'cobrada:' || p.id, 'suelta:' || p.stripe_payment_intent`;
/* Cuándo se cerró un pedido del mercado (alias o): cancelado, su hora; rechazado o vencido, la de su evento o, si se cortó antes de anotarlo, la de su deuda. */
const CIERRE_MERCADO_SQL = `coalesce(o.cancelled_at, (select min(e.at) from operation_events e where e.operation_id = o.id and e.kind in ('declined', 'expired')), (select min(d.created_at) from refund_dues d where d.operation_id = o.id))`;
/* 24 dic · El equipo lo resolvió con el pedido VIVO y después se cerró (alias o y p): no vuelve solo (podría pagarse dos veces), y nunca en silencio (devolucion-sola › anotar abre una alerta nueva). */
export const REVISADO_ANTES_SQL = SUJETO_RESUELTO_SQL(SUJETOS_MERCADO, ANTES_DE_SQL(CIERRE_MERCADO_SQL));
