import "server-only";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";

/* 23 dic (Hogar H-1b; «Tu dinero» de docs/diseno/plan/plazo-del-negocio.md) · Lo que pagó el cliente en una cita cerrada de Auto o de Hogar, en una sola cuenta: la leen su cita, el panel, el
   aviso de entrega y Transacciones. Solo dice lo que ya pasó: no cobra ni devuelve nada, y las pantallas no suman (lib/pago-local.ts pone las palabras).
     pagado    = depósito + estimado y extras cobrados − lo devuelto o por devolver + lo pagado en persona (según el negocio)
     porPagar  = lo que falta por pagarle al negocio en persona, si no dijo que ya le pagaron, y lo que su tarjeta ya no dejó cobrar
     enCamino  = lo que se está cobrando ahora mismo de lo retenido
   pagado + enCamino + porPagar = el total final, salvo que después de cerrar la Ayuda o el banco devolvieran algo.
   Nulo si no aplica: abierta, sin terminar («No había nadie»), u otra categoría. Prueba: pruebas/e2e/cita-pago-total.cjs. */
export type ReciboCita = {
  pagado: number; porPagar: number; enCamino: number;
  noCobrado: number;  // de lo que falta, lo que se intentó cobrar a su tarjeta y ya no se puede (la retención venció o el banco la soltó)
  deposito: number; tarjeta: number; persona: number; // de dónde salió: lo cobrado del depósito, lo cobrado del estimado y los extras, y lo de en persona
  mostrador?: "cash" | "card" | "other" | null; // 24 dic · cómo le pagaron lo que anotó antes de cerrar
  mostradorN: number;  // de lo de en persona, lo que se anotó con su monto (antes de cerrar, o por partes)
  sueltoNo: number;    // de noCobrado, lo que ya se paga en persona y nadie anotó todavía
  volvio: number; porVolver: number;                  // lo que ya volvió a su tarjeta y lo que falta por volver
  plan: boolean;      // la visita va incluida en su plan mensual
};
const COB = `p.status in ('captured', 'partially_refunded', 'refunded')`;
/* La retención ya no existe para la tarjeta: la soltó el banco (venció) o el intento quedó cancelado. Con otro motivo se sigue intentando sola. */
const MUERTA = `(p.status in ('released', 'failed') or p.failure_code in ${CAPTURA_TERMINAL_SQL})`;
const PROPIA = `(r.idem_key like 'dsb-' || o.id::text || '-p%' or exists (select 1 from help_requests h where h.operation_id = o.id and r.idem_key like 'ayr-' || h.id::text || '-p%'))`;
/* Las citas de esas numeraciones que llevan esta cuenta (una fila por cita). Quien llama declara quién pide: los cobros tienen RLS. Lo perdido en una disputa se resta igual que en
   lib/deposito-sobra.ts (PERDIDO): la prueba comprueba que es el mismo texto. */
export const RECIBOS_SQL = `select o.number as num, (
  select json_build_object('pagado', greatest(0, y.dep + y.tar - y.vol - y.falta) + y.per, 'porPagar', y.loc - y.per + y.viva_no, 'enCamino', y.cam, 'noCobrado', least(y.solto_no, y.loc - y.per) + y.viva_no, 'sueltoNo', least(y.solto_no, y.loc - y.per), 'mostradorN', least(y.loc, o.counter_cents),
           'deposito', y.dep, 'tarjeta', y.tar, 'persona', y.per, 'mostrador', o.counter_how, 'volvio', y.vol, 'porVolver', y.falta, 'plan', o.details ? 'plan')
    from (select x.*, case when o.local_paid in ('cash', 'card', 'other') then x.loc else least(x.loc, o.counter_cents) end as per from (
      select coalesce(sum(p.amount_cents) filter (where p.kind = 'deposit' and ${COB}), 0)::int as dep, coalesce(sum(p.amount_cents) filter (where p.kind <> 'deposit' and ${COB}), 0)::int as tar,
             (coalesce(sum(p.refunded_cents) filter (where ${COB}), 0) + coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and d.status in ('lost', 'accepted')), 0)::int)::int as vol,
             coalesce(sum(p.capture_target_cents) filter (where p.kind <> 'deposit' and p.status = 'held' and not coalesce(${MUERTA}, false)), 0)::int as cam,
             coalesce(sum(p.capture_target_cents) filter (where p.kind <> 'deposit' and p.status = 'held' and ${MUERTA}), 0)::int as viva_no,
             greatest(0, coalesce(sum(p.capture_target_cents) filter (where p.kind <> 'deposit' and p.status <> 'held' and ${MUERTA}), 0) - coalesce((o.details->>'ptj')::int, 0))::int as solto_no,
             (greatest(0, coalesce(o.surplus_cents, 0) + coalesce((select sum(h.agreed_due_cents) from help_requests h where h.operation_id = o.id and h.agreed_state = 'applied'), 0) - coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and d.status in ('lost', 'accepted')), 0)::int
                - coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id where q.operation_id = o.id and r.status = 'done' and ${PROPIA}), 0))
              + coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id where q.operation_id = o.id and r.status = 'pending' and not ${PROPIA}), 0))::int as falta,
             coalesce(cita_en_persona(o.id), 0) as loc
        from payments p where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra')) x) y) as r
   from operations o where o.number = any($1::text[]) and o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'done' and o.details->>'rubro' in ('auto', 'hogar')`;
export type FilaRecibo = { num: string; r: ReciboCita };
